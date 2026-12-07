#!/usr/bin/env tsx
/**
 * WS5: PAID. Runs the production intent extraction (extractKeyboardIntent,
 * same prompt, structured output) with gpt-4.1-mini on the 48 TEST search rows.
 * Saves each answer, its time and its measured token usage.
 *
 * Two passes, both written to eval/v2/ws5/predictions/:
 *  - <label>-test.jsonl: the production path as it is today, including WS1's
 *    wording clean-up before the call.
 *  - <label>-raw-test.jsonl: the same, but the model gets the RAW message, as
 *    the cited gpt-4o-mini and every Qwen contender did. Only the rows the
 *    clean-up actually changes are called again; for every other row the
 *    request is identical, so the production answer is reused.
 *
 * Cost guard: the price comes from measured tokens (scripts/v2/lib/pricing.ts).
 * Before each call the run stops if the spend so far plus the dearest call
 * seen so far would pass --cap (default USD 0.03).
 *
 * Needs OPENAI_API_KEY, loaded from the main checkout's .env.local (never printed).
 * Usage: npx tsx --tsconfig tsconfig.json scripts/v2/ws5/run-openai.ts --env <path to .env.local>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import type OpenAI from "openai";

import { loadEnvFile } from "../../load-env-file";

const { values: args } = parseArgs({
  options: {
    env: { type: "string", default: ".env.local" },
    model: { type: "string", default: "gpt-4.1-mini" },
    label: { type: "string", default: "gpt-4.1-mini" },
    cap: { type: "string", default: "0.03" },
  },
});

async function main() {
  loadEnvFile(args.env);
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not found");
  const { extractKeyboardIntent } = await import("@/lib/ai");
  const { normalizeMessyWording } = await import("@/lib/ai/normalize");
  const { createOpenAIClient } = await import("@/lib/openai");
  const { loadMessySet } = await import("../lib/messy-set");
  const { PRICES_PER_MTOK } = await import("../lib/pricing");

  const price = PRICES_PER_MTOK[args.model as keyof typeof PRICES_PER_MTOK];
  if (!price) throw new Error(`no price for ${args.model} in scripts/v2/lib/pricing.ts`);
  const cap = Number(args.cap);
  const real = createOpenAIClient(process.env.OPENAI_API_KEY);

  let spent = 0;
  let dearest = 0;
  let last = { input: 0, output: 0, cached: 0 };
  let rawOverride: string | null = null;

  // A thin wrapper around the real client: records token usage, and in the raw
  // pass swaps the cleaned message back to the raw one. Nothing else changes.
  const client = {
    responses: {
      parse: async (req: Parameters<OpenAI["responses"]["parse"]>[0]) => {
        if (rawOverride !== null && Array.isArray(req.input)) {
          req = {
            ...req,
            input: req.input.map((m) =>
              typeof m === "object" && m && "role" in m && m.role === "user" ? { ...m, content: rawOverride } : m,
            ),
          } as typeof req;
        }
        const res = await real.responses.parse(req);
        const u = res.usage;
        const cached = u?.input_tokens_details?.cached_tokens ?? 0;
        last = { input: u?.input_tokens ?? 0, output: u?.output_tokens ?? 0, cached };
        const cost =
          ((last.input - cached) * price.input + cached * price.cachedInput + last.output * price.output) / 1e6;
        spent += cost;
        dearest = Math.max(dearest, cost);
        return res;
      },
    },
  } as unknown as Pick<OpenAI, "responses">;

  const rows = loadMessySet().filter((r) => r.split === "test" && r.entryPoint === "search");
  const changed = new Set(rows.filter((r) => (normalizeMessyWording(r.text) || r.text) !== r.text).map((r) => r.id));
  const estimate = (rows.length + changed.size) * 0.0005;
  console.log(`${rows.length} rows + ${changed.size} raw re-runs, model ${args.model}, rough estimate ~USD ${estimate.toFixed(3)}, cap USD ${cap}`);

  async function call(text: string) {
    if (spent + Math.max(dearest, 0.0006) > cap) {
      throw new Error(`cost cap: spent USD ${spent.toFixed(4)}, next call could pass USD ${cap}. Stopped.`);
    }
    const started = performance.now();
    const result = await extractKeyboardIntent({ message: text }, { client, model: args.model, apiKey: process.env.OPENAI_API_KEY });
    return { result, ms: Math.round(performance.now() - started), usage: { ...last } };
  }

  const prod: string[] = [];
  const raw: string[] = [];
  for (const r of rows) {
    rawOverride = null;
    const p = await call(r.text);
    const line = (x: typeof p) =>
      JSON.stringify({
        id: r.id,
        raw: JSON.stringify(x.result.intent),
        source: x.result.source,
        ms: x.ms,
        promptTokens: x.usage.input,
        cachedTokens: x.usage.cached,
        outputTokens: x.usage.output,
      });
    prod.push(line(p));
    if (changed.has(r.id)) {
      rawOverride = r.text;
      raw.push(line(await call(r.text)));
    } else {
      raw.push(line(p));
    }
    process.stdout.write(".");
  }
  const dir = "eval/v2/ws5/predictions";
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${args.label}-test.jsonl`), prod.join("\n") + "\n");
  writeFileSync(join(dir, `${args.label}-raw-test.jsonl`), raw.join("\n") + "\n");
  console.log(`\nDone. Measured spend USD ${spent.toFixed(4)} (cap ${cap}). Rows changed by clean-up: ${[...changed].join(", ") || "none"}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
