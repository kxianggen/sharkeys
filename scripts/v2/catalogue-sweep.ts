#!/usr/bin/env tsx
/**
 * v2 wrap-up: catalogue sweep, free and offline.
 *
 * Checks every possible six-part combination with the rule engine (the same
 * call as scripts/sweep-selectivity.ts) and prices every valid build with the
 * production price function (estimateBuildPrice, switches x estimated count).
 * Runs on both the frozen 60-part FYP catalogue and the full v2 catalogue, so
 * the frozen column reproduces the FYP figures (585,200 → 3,250, cheapest
 * RM281) and shows the method is the same.
 *
 * Also counts valid builds that use a part whose vendor page was gone at the
 * last price check (metadata.availability = "unavailable", set by
 * src/data/catalog.ts). The app does not filter these parts out yet.
 *
 * Writes eval/v2/results/<date>-catalogue-sweep.md (never overwritten).
 * Usage: npx tsx --tsconfig tsconfig.json scripts/v2/catalogue-sweep.ts
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { frozenCatalog, fullCatalog } from "@/data/catalog";
import { estimateBuildPrice } from "@/lib/recommendations/service";
import { validateBuildCompatibility } from "@/lib/rules/compatibility";
import type { KeyboardComponent } from "@/lib/types";

const CATEGORIES = ["case", "pcb", "plate", "switch", "keycap", "stabilizer"] as const;

type SweepResult = {
  parts: number;
  perCategory: Record<string, number>;
  combinations: number;
  valid: number;
  validUsingUnavailablePart: number;
  unavailableParts: string[];
  cheapest: number;
  cheapestIds: string[];
  validUnder300: number;
  seconds: number;
};

function sweep(catalog: readonly KeyboardComponent[]): SweepResult {
  const started = performance.now();
  const by = Object.fromEntries(
    CATEGORIES.map((category) => [category, catalog.filter((c) => c.category === category)]),
  ) as Record<(typeof CATEGORIES)[number], KeyboardComponent[]>;
  const isUnavailable = (c: KeyboardComponent) => c.metadata?.availability === "unavailable";

  let combinations = 0;
  let valid = 0;
  let validUsingUnavailablePart = 0;
  let validUnder300 = 0;
  let cheapest = Infinity;
  let cheapestIds: string[] = [];

  for (const keyboardCase of by.case)
    for (const pcb of by.pcb)
      for (const plate of by.plate)
        for (const switchPart of by.switch)
          for (const keycap of by.keycap)
            for (const stabilizer of by.stabilizer) {
              combinations++;
              const parts = [keyboardCase, pcb, plate, switchPart, keycap, stabilizer];
              const result = validateBuildCompatibility(
                {
                  componentIds: {
                    case: keyboardCase.id,
                    pcb: pcb.id,
                    plate: plate.id,
                    switch: switchPart.id,
                    keycap: keycap.id,
                    stabilizer: stabilizer.id,
                  },
                },
                parts,
              );
              if (result.errors.length > 0) continue;
              valid++;
              if (parts.some(isUnavailable)) validUsingUnavailablePart++;
              const price = estimateBuildPrice({
                case: keyboardCase,
                pcb,
                plate,
                switch: switchPart,
                keycap,
                stabilizer,
              } as Parameters<typeof estimateBuildPrice>[0])?.amount;
              if (price === undefined) continue;
              if (price < 300) validUnder300++;
              if (price < cheapest) {
                cheapest = price;
                cheapestIds = parts.map((c) => c.id);
              }
            }

  return {
    parts: catalog.length,
    perCategory: Object.fromEntries(CATEGORIES.map((c) => [c, by[c].length])),
    combinations,
    valid,
    validUsingUnavailablePart,
    unavailableParts: catalog.filter(isUnavailable).map((c) => c.id),
    cheapest,
    cheapestIds,
    validUnder300,
    seconds: Math.round((performance.now() - started) / 100) / 10,
  };
}

const fmt = (n: number) => n.toLocaleString("en-US");
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;

function main() {
  const frozen = sweep(frozenCatalog);
  const full = sweep(fullCatalog);
  const rows: [string, (r: SweepResult) => string][] = [
    ["parts", (r) => fmt(r.parts)],
    ["per category (case / pcb / plate / switch / keycap / stabiliser)", (r) => CATEGORIES.map((c) => r.perCategory[c]).join(" / ")],
    ["possible six-part combinations", (r) => fmt(r.combinations)],
    ["valid builds (rule engine)", (r) => `**${fmt(r.valid)}**`],
    ["cheapest valid build", (r) => `RM${r.cheapest.toFixed(2)}`],
    ["valid builds under RM300", (r) => fmt(r.validUnder300)],
    ["parts whose vendor page was gone at the last price check", (r) => fmt(r.unavailableParts.length)],
    ["valid builds that use one of those parts", (r) => `${fmt(r.validUsingUnavailablePart)} (${pct(r.validUsingUnavailablePart, r.valid)})`],
    ["time to check every combination", (r) => `${r.seconds} s`],
  ];

  const date = new Date().toISOString().slice(0, 10);
  const lines = [
    `# Catalogue sweep · ${date}`,
    "",
    "Generated by `scripts/v2/catalogue-sweep.ts` (offline, free). Do not edit by hand; re-run the script for new numbers (new file).",
    "",
    "| | frozen FYP catalogue | full v2 catalogue |",
    "|---|---|---|",
    ...rows.map(([label, value]) => `| ${label} | ${value(frozen)} | ${value(full)} |`),
    "",
    `- Cheapest full-catalogue build: ${full.cheapestIds.map((id) => `\`${id}\``).join(", ")}.`,
    `- Parts whose vendor page was gone: ${full.unavailableParts.map((id) => `\`${id}\``).join(", ") || "none"}. They are marked unavailable in \`src/data/catalog.ts\`, but recommendations do not filter them out yet.`,
    "- Prices are parts subtotals at the listed MYR price (switches × the estimated switch count), excluding shipping.",
    "- The frozen column should match the FYP figures (585,200 combinations, 3,250 valid, cheapest RM281).",
    "",
  ];

  const dir = "eval/v2/results";
  mkdirSync(dir, { recursive: true });
  let file = join(dir, `${date}-catalogue-sweep.md`);
  for (let i = 2; existsSync(file); i++) file = join(dir, `${date}-catalogue-sweep-${i}.md`);
  writeFileSync(file, lines.join("\n"));
  console.log(lines.join("\n"));
  console.log(`Wrote ${file}`);
}

main();
