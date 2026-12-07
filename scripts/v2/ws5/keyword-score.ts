#!/usr/bin/env tsx
/**
 * WS5 parity check (free, offline): scores the keyword extractor on the TEST
 * search rows with the WS5 scorer (scripts/v2/ws5/lib/intent-score.ts) and
 * prints the same rows as scripts/v2/scorecard.ts section A. Run both on the
 * same commit, same day: the intent lines must be identical.
 *
 * Usage: npx tsx --tsconfig tsconfig.json scripts/v2/ws5/keyword-score.ts
 */
import { parseArgs } from "node:util";

// Offline on purpose: the keyword path only runs without an API key.
delete process.env.OPENAI_API_KEY;

const { values: args } = parseArgs({ options: { split: { type: "string", default: "test" } } });

async function main() {
  const { extractKeyboardIntent } = await import("@/lib/ai");
  const { loadMessySet } = await import("../lib/messy-set");
  const { pct, ratio } = await import("../lib/stats");
  const { scoreIntent, FIELDS } = await import("./lib/intent-score");

  const rows = loadMessySet().filter((r) => r.split === args.split && r.entryPoint === "search");
  const answers = new Map();
  for (const r of rows) answers.set(r.id, (await extractKeyboardIntent({ message: r.text })).intent);
  const s = scoreIntent(rows, answers);

  console.log(`| **intent accuracy on stated fields** (headline; search rows) | ${s.statedN} fields | **${pct(s.stated)}** |`);
  for (const f of FIELDS) {
    console.log(`| ${f} | ${s.tally[f].statedN} | ${pct(ratio(s.tally[f].statedOk, s.tally[f].statedN))} |`);
  }
  console.log(`| intent: something added to an unstated field | ${s.unstatedN} fields | ${pct(s.falseAdd)} |`);
  console.log(`| intent field accuracy, all fields incl. unstated | ${s.rows * FIELDS.length} fields | ${pct(s.overall)} |`);
  console.log(`| search rows with every field right | ${s.rows} | ${pct(ratio(s.rowsAllOk, s.rows))} |`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
