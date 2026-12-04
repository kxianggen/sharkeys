#!/usr/bin/env tsx
/**
 * Row-order check (v2 WS1, stage a).
 *
 * Does the same catalogue, handed over in a different ROW ORDER, give the same
 * recommendations? The live site reads the catalogue from Supabase, whose row
 * order is not the seed order, so any difference here is a live bug.
 *
 * For each fixed intent it runs the structured-intent path
 * (generateRecommendationsFromIntent: no OpenAI call, no network) over the seed
 * order, its reverse and N seeded shuffles, on the frozen and the full
 * catalogue, and prints the top-3 build prices plus the sound profiles in the
 * switch candidate window.
 *
 * Free and deterministic. Usage:
 *   npx tsx --tsconfig tsconfig.json scripts/v2/row-order-check.ts [--label before] [--out]
 * --out writes eval/v2/results/<date>-ws1-row-order-<label>.md (never overwrites).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SHUFFLES = 5;

type Order = { name: string; parts: unknown[] };

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function shuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seededRandom(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function argValue(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  // Deterministic mode: no OpenAI, no Supabase.
  delete process.env.OPENAI_API_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  const { frozenCatalog, fullCatalog } = await import("@/data");
  const { generateRecommendationsFromIntent } = await import(
    "@/lib/recommendations/service"
  );
  const { prepareIntentMatches } = await import("@/lib/ai/intent-preparation");

  const intent = (overrides: Record<string, unknown>) => ({
    layout: null,
    budget: null,
    soundProfile: null,
    switchTechnology: null,
    beginnerFriendly: null,
    colour: null,
    useCase: "unknown",
    priorities: [],
    constraints: [],
    clarificationNeeded: false,
    clarificationQuestion: null,
    ...overrides,
  });

  const cases: { label: string; intent: ReturnType<typeof intent>; kitId?: string }[] = [
    { label: "65% under RM350", intent: intent({ layout: "65", budget: { amount: 350, currency: "MYR", label: null } }) },
    { label: "creamy 65% gaming", intent: intent({ layout: "65", soundProfile: "creamy", useCase: "gaming" }) },
    { label: "silent office", intent: intent({ soundProfile: "silent", useCase: "office" }) },
    { label: "75%, no budget", intent: intent({ layout: "75" }) },
    { label: "GMK67 kit, under RM400", intent: intent({ budget: { amount: 400, currency: "MYR", label: null } }), kitId: "gmk67" },
  ];

  const lines: string[] = [];
  const log = (line = "") => {
    lines.push(line);
    console.log(line);
  };

  const label = argValue("--label") ?? "run";
  const date = new Date().toISOString().slice(0, 10);
  log(`# WS1 row-order check: ${label} (${date})`);
  log();
  log("Script: `scripts/v2/row-order-check.ts`. Structured-intent path, deterministic, no network.");
  log(`Orders: seed, reversed, ${SHUFFLES} seeded shuffles. Cell = top-3 build prices (RM); NONE = no build.`);
  log("Switch window = sound profile of each switch candidate (none = no profile recorded).");

  let differingCases = 0;
  let totalCases = 0;

  for (const [catalogName, catalog] of [
    ["frozen", frozenCatalog],
    ["full", fullCatalog],
  ] as const) {
    const byId = new Map(catalog.map((part) => [part.id, part]));
    const orders: Order[] = [
      { name: "seed", parts: [...catalog] },
      { name: "reversed", parts: [...catalog].reverse() },
      ...Array.from({ length: SHUFFLES }, (_, i) => ({
        name: `shuffle${i + 1}`,
        parts: shuffle(catalog, i + 1),
      })),
    ];

    log();
    log(`## ${catalogName} catalogue (${catalog.length} parts)`);

    for (const testCase of cases) {
      log();
      log(`### ${testCase.label}`);
      log();
      log("| order | top-3 prices | build ids identical to seed | switch window |");
      log("|---|---|---|---|");

      let seedKey = "";
      let differs = false;

      for (const order of orders) {
        const parts = order.parts as typeof catalog;
        const result = await generateRecommendationsFromIntent(
          { intent: testCase.intent, source: "fallback_error", kitId: testCase.kitId } as never,
          { catalogComponents: parts },
        );
        const key = result.recommendations
          .map((build) => Object.values(build.componentIds).join("+"))
          .join(" | ");
        if (order.name === "seed") seedKey = key;
        const same = key === seedKey;
        if (!same) differs = true;

        const prices =
          result.recommendations.map((build) => build.estimatedPrice).join(", ") || "NONE";
        const window = prepareIntentMatches(testCase.intent as never, parts)
          .candidateComponentIds.switch.map((id) => byId.get(id)?.soundProfile ?? "none")
          .join("/");

        log(`| ${order.name} | ${prices} | ${same ? "yes" : "**no**"} | ${window} |`);
      }

      totalCases += 1;
      if (differs) differingCases += 1;
    }
  }

  log();
  log(`**Summary:** ${differingCases} of ${totalCases} intent × catalogue cases give different builds depending on row order.`);

  if (process.argv.includes("--out")) {
    const path = join("eval", "v2", "results", `${date}-ws1-row-order-${label}.md`);
    if (existsSync(path)) {
      throw new Error(`${path} exists; results files are never overwritten.`);
    }
    writeFileSync(path, `${lines.join("\n")}\n`);
    console.log(`\nWrote ${path}`);
  }

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
