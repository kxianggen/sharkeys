#!/usr/bin/env tsx
/**
 * WS5 dataset builder (free, offline, deterministic).
 *
 * 1. Reads the hand-authored rows in eval/v2/ws5/authored/*.jsonl.
 * 2. Validates each one and expands it into the full production intent schema
 *    (zod must accept every target).
 * 3. Drops duplicates inside the training set.
 * 4. Leakage check against ALL frozen messy-set rows (TEST and DEV): drops any
 *    exact or near-duplicate (see lib/overlap.ts) and writes overlap-report.md.
 * 5. Drops rows Jayson rejected in the spot check (eval/v2/ws5/rejected.json).
 * 6. Splits 90% train / 10% val per persona with a fixed seed.
 * 7. Writes 30 random rows (fixed seed) to spot-check.md for review.
 *
 * Usage: npx tsx --tsconfig tsconfig.json scripts/v2/ws5/build-dataset.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { loadMessySet } from "../lib/messy-set";
import { closestFrozen, normaliseMessage, TRIGRAM_JACCARD_LIMIT, WORD_JACCARD_LIMIT } from "./lib/overlap";
import { authoredRowSchema, expandToIntent, PERSONA_IDS, scoredLabel, type AuthoredRow } from "./lib/training-row";

const DIR = "eval/v2/ws5";
const SEED = 20261206;
const VAL_SHARE = 0.1;
const SPOT_CHECK_N = 30;

/** Small seeded random generator (mulberry32), so every run gives the same split. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const fmtLabel = (r: AuthoredRow) => {
  const s = scoredLabel(r);
  return [
    `layout ${s.layout ?? "–"}`,
    `budget ${s.budgetRM ?? "–"}`,
    `sound ${s.soundProfile ?? "–"}`,
    `colour ${s.colour?.join("+") ?? "–"}`,
    `use ${s.useCase}`,
    `conn ${s.connection ?? "–"}`,
  ].join(" · ");
};

function main() {
  // 1–2. Read, validate, expand.
  const files = readdirSync(join(DIR, "authored")).filter((f) => f.endsWith(".jsonl")).sort();
  const authored: Array<{ id: string; row: AuthoredRow }> = [];
  for (const file of files) {
    readFileSync(join(DIR, "authored", file), "utf8")
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!line.trim()) return;
        try {
          const row = authoredRowSchema.parse(JSON.parse(line));
          expandToIntent(row); // throws if the production schema rejects it
          authored.push({ id: `${file.replace(".jsonl", "")}-${String(i + 1).padStart(2, "0")}`, row });
        } catch (error) {
          throw new Error(`${file} line ${i + 1}: ${(error as Error).message}`);
        }
      });
  }

  // 3. Duplicates inside the training set.
  const seen = new Set<string>();
  const dupes: string[] = [];
  const unique = authored.filter(({ id, row }) => {
    const key = normaliseMessage(row.t);
    if (seen.has(key)) { dupes.push(id); return false; }
    seen.add(key);
    return true;
  });

  // 4. Leakage check against every frozen row (TEST and DEV).
  const frozen = loadMessySet().map((r) => ({ id: r.id, split: r.split, text: r.text }));
  const pairs = closestFrozen(unique.map((u) => u.row.t), frozen);
  const flagged = unique.filter((_, i) => pairs[i].flagged);
  const clean = unique.filter((_, i) => !pairs[i].flagged);

  // 5. Spot-check rejections (empty until Jayson marks rows).
  const rejectedPath = join(DIR, "rejected.json");
  const rejected = new Set<string>(existsSync(rejectedPath) ? JSON.parse(readFileSync(rejectedPath, "utf8")) : []);
  const kept = clean.filter((u) => !rejected.has(u.id));

  // 6. Split per persona.
  const rand = rng(SEED);
  const train: typeof kept = [];
  const val: typeof kept = [];
  for (const p of Object.keys(PERSONA_IDS)) {
    const rows = shuffle(kept.filter((k) => k.row.p === p), rand);
    const nVal = Math.round(rows.length * VAL_SHARE);
    val.push(...rows.slice(0, nVal));
    train.push(...rows.slice(nVal));
  }
  const toLine = ({ id, row }: (typeof kept)[number]) =>
    JSON.stringify({
      id,
      personaId: PERSONA_IDS[row.p],
      text: row.t,
      label: scoredLabel(row),
      target: expandToIntent(row),
    });
  writeFileSync(join(DIR, "train.jsonl"), train.map(toLine).join("\n") + "\n");
  writeFileSync(join(DIR, "val.jsonl"), val.map(toLine).join("\n") + "\n");

  // Overlap report: frozen rows are named by id only, never quoted.
  const ranked = unique
    .map((u, i) => ({ id: u.id, pair: pairs[i] }))
    .sort((a, b) => Math.max(b.pair.word, b.pair.trigram) - Math.max(a.pair.word, a.pair.trigram));
  const row = (x: (typeof ranked)[number]) =>
    `| ${x.id} | ${x.pair.trainText.replace(/\|/g, "/")} | ${x.pair.frozenId} (${x.pair.frozenSplit}) | ${x.pair.exact ? "yes" : "no"} | ${x.pair.word.toFixed(2)} | ${x.pair.trigram.toFixed(2)} |`;
  const flaggedRanked = ranked.filter((x) => x.pair.flagged);
  const notFlagged = ranked.filter((x) => !x.pair.flagged);
  writeFileSync(
    join(DIR, "overlap-report.md"),
    [
      "# WS5 overlap check (training data vs frozen messy set)",
      "",
      "Generated by `scripts/v2/ws5/build-dataset.ts`. Do not edit by hand.",
      "",
      `Each training message is compared with all ${frozen.length} messy-set rows (TEST and DEV). Flagged if: identical after normalising, OR word Jaccard ≥ ${WORD_JACCARD_LIMIT}, OR character-3-gram Jaccard ≥ ${TRIGRAM_JACCARD_LIMIT}. Frozen rows are named by id only.`,
      "",
      "| step | rows |",
      "|---|---|",
      `| authored | ${authored.length} |`,
      `| duplicates inside the training set, dropped | ${dupes.length} |`,
      `| flagged as overlapping TEST/DEV, dropped | ${flagged.length} (exact: ${flaggedRanked.filter((x) => x.pair.exact).length}) |`,
      `| rejected in Jayson's spot check, dropped | ${clean.length - kept.length} |`,
      `| **kept** | **${kept.length}** (train ${train.length}, val ${val.length}) |`,
      `| exact or near-duplicate matches left in train + val | **0** |`,
      "",
      "## Dropped as overlapping",
      "",
      "| training row | training text | closest frozen row | exact | word J | 3-gram J |",
      "|---|---|---|---|---|---|",
      ...(flaggedRanked.length ? flaggedRanked.map(row) : ["| – | none | – | – | – | – |"]),
      "",
      "## Closest pairs among the rows kept (top 10)",
      "",
      "| training row | training text | closest frozen row | exact | word J | 3-gram J |",
      "|---|---|---|---|---|---|",
      ...notFlagged.slice(0, 10).map(row),
      "",
      ...(dupes.length ? ["Duplicates dropped: " + dupes.join(", "), ""] : []),
    ].join("\n"),
  );

  // 7. Spot check: 30 random kept rows, fixed seed, independent of the split.
  const spot = shuffle(clean, rng(SEED + 1)).slice(0, SPOT_CHECK_N).sort((a, b) => a.id.localeCompare(b.id));
  writeFileSync(
    join(DIR, "spot-check.md"),
    [
      "# WS5 spot check: 30 random training rows",
      "",
      "Generated by `scripts/v2/ws5/build-dataset.ts` (fixed seed). Mark any row whose label is wrong; it will be added to `rejected.json` and dropped.",
      "",
      "Label rules (WS0): a field is set only when the message states or clearly implies it (`–` = not stated). Budget = the maximum (the top of a range). Use case is `unknown` unless gaming / typing / office (any \"work\") / programming / travel is named, `mixed` if several. Sound: deep/thock → thocky; smooth/buttery/marbly → creamy; loud/clicky/crisp → clacky; quiet/no noise → silent. Colour words only (lilac/lavender → purple, cream → beige, colourful/rainbow → multi); materials and \"RGB\" are not colours. Connection: wireless/bluetooth/2.4g/tri-mode → wireless; \"wired\" only when said.",
      "",
      "| # | row | message | label | ok? |",
      "|---|---|---|---|---|",
      ...spot.map((s, i) => `| ${i + 1} | ${s.id} | ${s.row.t.replace(/\|/g, "/")} | ${fmtLabel(s.row)} | |`),
      "",
    ].join("\n"),
  );

  console.log(
    `authored ${authored.length}, dupes ${dupes.length}, overlap-flagged ${flagged.length}, rejected ${clean.length - kept.length}, kept ${kept.length} (train ${train.length}, val ${val.length})`,
  );
}

main();
