#!/usr/bin/env tsx
/**
 * WS5 results table (free, offline): scores every contender on the 48 TEST
 * search rows with the WS0 scoring rules and writes
 * eval/v2/results/<date>-v2-ws5-lora-contenders.md (never overwritten).
 *
 * Contenders:
 *  - keyword baseline: run live, offline, on this commit;
 *  - gpt-4o-mini: CITED from the WS0 rubric-v1 scorecard (budget USD 0, no new
 *    API call). Its numbers are copied below with their source file;
 *  - each local model: eval/v2/ws5/predictions/<label>-test.jsonl, written by
 *    run-ollama.ts.
 *
 * Usage:
 *   npx tsx --tsconfig tsconfig.json scripts/v2/ws5/score-contenders.ts \
 *     --contender "Qwen3.5-2B, prompt only=qwen35-2b-base" --contender "Qwen3.5-2B + LoRA=qwen35-2b-lora"
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

delete process.env.OPENAI_API_KEY; // keyword path only; never call the API here

const { values: args } = parseArgs({
  options: {
    contender: { type: "string", multiple: true, default: [] },
    // Local electricity, for the "cost per 1,000" column: GPU board power while
    // generating, and the price per kWh (Malaysian domestic tariff ~RM0.50 ≈ USD 0.11).
    watts: { type: "string", default: "220" },
    "usd-per-kwh": { type: "string", default: "0.11" },
  },
});

/** WS0 rubric-v1 scorecard, LLM extractor column (gpt-4o-mini), TEST split, 48 search rows. */
const GPT_4O_MINI_WS0 = {
  source: "eval/v2/results/2026-11-27-v2-ws0-foundation.md",
  stated: 0.941, layout: 1.0, budgetRM: 1.0, soundProfile: 1.0, colour: 1.0, useCase: 0.636, connection: 1.0,
  falseAdd: 0.027, overall: 0.965, rowsAllOk: 0.813,
};
/** FYP benchmark of the live intent call (not a same-run measurement). */
const GPT_LATENCY_FYP = { p50: 1596, p95: 2220, source: "evidence/figures-manifest.md F22 (n=20, macOS, live API)" };
/** USD per 1M tokens: OpenAI list prices (gpt-4.1-mini also in scripts/v2/lib/pricing.ts). */
const API_PRICES = { "gpt-4o-mini": { input: 0.15, output: 0.6 }, "gpt-4.1-mini": { input: 0.4, output: 1.6 } };

type Prediction = {
  id: string; raw: string; ms: number; promptTokens: number | null; outputTokens: number | null;
  /** API contenders only (run-openai.ts). */
  cachedTokens?: number; source?: string;
};
const isApi = (label: string) => label.startsWith("gpt-");

async function main() {
  const { extractKeyboardIntent } = await import("@/lib/ai");
  const { loadMessySet } = await import("../lib/messy-set");
  const { pct, ratio, percentile, mean } = await import("../lib/stats");
  const { scoreIntent, parseReply, FIELDS } = await import("./lib/intent-score");
  const { PRICES_PER_MTOK } = await import("../lib/pricing");

  const rows = loadMessySet().filter((r) => r.split === "test" && r.entryPoint === "search");
  const watts = Number(args.watts);
  const usdPerKwh = Number(args["usd-per-kwh"]);

  // Keyword baseline, live.
  const kwAnswers = new Map();
  for (const r of rows) kwAnswers.set(r.id, (await extractKeyboardIntent({ message: r.text })).intent);
  const kw = scoreIntent(rows, kwAnswers);

  type Col = {
    name: string;
    stated: string; fields: Record<string, string>; falseAdd: string; overall: string; rowsAllOk: string;
    strict: string; usable: string; schema: string; p50: string; p95: string; cost: string; training: string;
  };
  const cols: Col[] = [];
  const fieldPct = (s: ReturnType<typeof scoreIntent>) =>
    Object.fromEntries(FIELDS.map((f) => [f, pct(ratio(s.tally[f].statedOk, s.tally[f].statedN))]));

  cols.push({
    name: "Keyword baseline (live, this commit)",
    stated: pct(kw.stated), fields: fieldPct(kw), falseAdd: pct(kw.falseAdd), overall: pct(kw.overall),
    rowsAllOk: pct(ratio(kw.rowsAllOk, kw.rows)), strict: "n/a (code)", usable: "n/a", schema: "100% (code)",
    p50: "<1 ms", p95: "<1 ms", cost: "USD 0", training: "none",
  });

  // Token sizes for the cited gpt-4o-mini cost: measured from a live API
  // contender when there is one (same production request), otherwise taken
  // from the local runs (Qwen tokenizer, so only an estimate).
  let estIn: number | null = null, estOut: number | null = null;
  let tokenSource = "counted by the Qwen tokenizer on the WS5 prompt, so an estimate";
  const local: Array<{ name: string; preds: Prediction[] }> = [];
  for (const spec of args.contender ?? []) {
    const [name, label] = spec.split("=");
    const file = join("eval/v2/ws5/predictions", `${label}-test.jsonl`);
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    const preds = readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l) as Prediction);
    local.push({ name, preds });
    if (isApi(label)) {
      estIn = mean(preds.map((p) => p.promptTokens ?? 0));
      estOut = mean(preds.map((p) => p.outputTokens ?? 0));
      tokenSource = `measured by the OpenAI API on the live ${label} run (same production request)`;
    }
  }
  if (estIn === null && local.length) {
    const lora = local.find((l) => l.name.includes("LoRA")) ?? local[0];
    estIn = mean(local[0].preds.map((p) => p.promptTokens ?? 0));
    estOut = mean(lora.preds.map((p) => p.outputTokens ?? 0));
  }

  const apiCost = (m: keyof typeof API_PRICES) =>
    estIn !== null && estOut !== null
      ? (1000 * (estIn * API_PRICES[m].input + estOut * API_PRICES[m].output)) / 1e6
      : null;
  const c4o = apiCost("gpt-4o-mini");
  const c41 = apiCost("gpt-4.1-mini");
  cols.push({
    name: "gpt-4o-mini (cited, WS0)",
    stated: pct(GPT_4O_MINI_WS0.stated),
    fields: Object.fromEntries(FIELDS.map((f) => [f, pct(GPT_4O_MINI_WS0[f])])),
    falseAdd: pct(GPT_4O_MINI_WS0.falseAdd), overall: pct(GPT_4O_MINI_WS0.overall), rowsAllOk: pct(GPT_4O_MINI_WS0.rowsAllOk),
    strict: "100% (forced by API)", usable: "100%", schema: "100% (forced by API)",
    p50: `~${GPT_LATENCY_FYP.p50} ms*`, p95: `~${GPT_LATENCY_FYP.p95} ms*`,
    cost:
      c4o === null
        ? "n/a"
        : `~USD ${c4o.toFixed(3)}` +
          (local.some((l) => l.name.startsWith("gpt-4.1")) ? "" : ` (gpt-4.1-mini: ~USD ${c41!.toFixed(3)})`),
    training: "none",
  });

  const trainingTime = (label: string) => {
    const run = join("eval/v2/ws5/training", `${label}-run.json`);
    if (!existsSync(run)) return "none";
    const j = JSON.parse(readFileSync(run, "utf8")) as { train_seconds: number; epochs_run: number };
    return `${(j.train_seconds / 60).toFixed(1)} min (${j.epochs_run} epochs, RTX 3070)`;
  };

  for (const { name, preds } of local) {
    const answers = new Map(preds.map((p) => [p.id, parseReply(p.raw)]));
    const s = scoreIntent(rows, answers);
    const ms = preds.map((p) => p.ms);
    const kwhPer1k = (watts * (mean(ms)! / 1000) * 1000) / 3_600_000;
    const label = (args.contender ?? []).find((c) => c.startsWith(name + "="))!.split("=")[1];
    if (isApi(label)) {
      // Live API contender: parsed by the production code, so JSON validity is
      // forced by structured output. Cost from the measured tokens.
      const p = PRICES_PER_MTOK[label.replace(/-raw$/, "") as keyof typeof PRICES_PER_MTOK];
      const per = preds.map((x) => {
        const cached = x.cachedTokens ?? 0;
        return ((x.promptTokens! - cached) * p.input + cached * p.cachedInput + x.outputTokens! * p.output) / 1e6;
      });
      const fallbacks = preds.filter((x) => x.source !== "openai").length;
      cols.push({
        name, stated: pct(s.stated), fields: fieldPct(s), falseAdd: pct(s.falseAdd), overall: pct(s.overall),
        rowsAllOk: pct(ratio(s.rowsAllOk, s.rows)), strict: "100% (forced by API)", usable: "100%",
        schema: `100% (forced by API)${fallbacks ? `; ${fallbacks} fell back to keywords` : ""}`,
        p50: `${percentile(ms, 50)} ms`, p95: `${percentile(ms, 95)} ms`,
        cost: `USD ${(1000 * mean(per)!).toFixed(3)} (measured)`, training: "none",
      });
      continue;
    }
    cols.push({
      name, stated: pct(s.stated), fields: fieldPct(s), falseAdd: pct(s.falseAdd), overall: pct(s.overall),
      rowsAllOk: pct(ratio(s.rowsAllOk, s.rows)), strict: pct(s.strictJsonRate), usable: pct(s.usableJsonRate),
      schema: pct(s.schemaValidRate), p50: `${percentile(ms, 50)} ms`, p95: `${percentile(ms, 95)} ms`,
      cost: `USD 0 API; electricity ~USD ${(kwhPer1k * usdPerKwh).toFixed(4)}`,
      training: trainingTime(label),
    });
  }

  const branch = execSync("git rev-parse --abbrev-ref HEAD").toString().trim();
  const sha = execSync("git rev-parse --short HEAD").toString().trim();
  const date = new Date().toISOString().slice(0, 10);
  const line = (label: string, get: (c: Col) => string) => `| ${label} | ${cols.map(get).join(" | ")} |`;
  const out = [
    `# WS5 contenders: intent extraction on the TEST search rows · ${date} · \`${branch}\` @ ${sha}`,
    "",
    "Generated by `scripts/v2/ws5/score-contenders.ts`. Do not edit by hand; re-run the script for new numbers (new file).",
    "",
    `${rows.length} TEST search rows, scored with the WS0 rules (\`scripts/v2/ws5/lib/intent-score.ts\`, checked to give the same numbers as \`scripts/v2/scorecard.ts\`). A reply that isn't usable JSON matching the production schema counts as wrong on every field.`,
    "",
    `| metric | ${cols.map((c) => c.name).join(" | ")} |`,
    `|---|${cols.map(() => "---").join("|")}|`,
    line("**intent accuracy on stated fields** (headline)", (c) => `**${c.stated}**`),
    ...FIELDS.map((f) => line(`&nbsp;&nbsp;${f} (${kw.tally[f].statedN})`, (c) => c.fields[f])),
    line("something added to an unstated field", (c) => c.falseAdd),
    line("all fields incl. unstated", (c) => c.overall),
    line("rows with every field right", (c) => c.rowsAllOk),
    line("strict JSON (reply is only JSON)", (c) => c.strict),
    line("usable JSON (after trimming fences/text)", (c) => c.usable),
    line("passes the production zod schema", (c) => c.schema),
    line("reply time p50", (c) => c.p50),
    line("reply time p95", (c) => c.p95),
    line("cost per 1,000 requests", (c) => c.cost),
    line("training time", (c) => c.training),
    "",
    "**Read with care**",
    "",
    `- gpt-4o-mini numbers are **cited, not re-run**, from ${GPT_4O_MINI_WS0.source}, 27 Nov, WS0 code, raw message. Its JSON rates are 100% because OpenAI's structured output forces the schema.`,
    `- \\* gpt-4o-mini reply time is the FYP benchmark of the same call, ${GPT_LATENCY_FYP.source}, **not a same-run, same-machine measurement**. Local times are this run on an RTX 3070, model already loaded, temperature 0, one request at a time. A live gpt-4.1-mini column, if present, was timed from this machine on the same day and includes the network round trip to OpenAI.`,
    "- gpt-4.1-mini columns (if present) are LIVE, run by `scripts/v2/ws5/run-openai.ts` through the production `extractKeyboardIntent` (same prompt, structured output). \"Production path\" includes WS1's wording clean-up, which changes 2 of the 48 TEST rows (m003, m035); \"raw message\" re-sends those 2 rows uncleaned, matching how gpt-4o-mini (WS0) and the Qwen models were run.",
    `- API cost uses ~${estIn?.toFixed(0)} input and ~${estOut?.toFixed(0)} output tokens per request (${tokenSource}) at list prices (USD per 1M tokens: gpt-4o-mini 0.15 / 0.60, gpt-4.1-mini 0.40 / 1.60). Local cost counts only electricity (${watts} W at USD ${usdPerKwh}/kWh), not buying or renting the GPU.`,
    "- Every local model gets the raw message and the same system prompt (`eval/v2/ws5/system-prompt.txt`: the production \"structured\" prompt plus the JSON keys). No forced-JSON mode.",
    "- useCase: the WS0 labels and the production prompt disagree (the prompt maps typing/coding to \"office\"; the labels keep typing and programming). The LoRA model learned the label rules from its training data, so part of any useCase gain is that, not general skill.",
    "- 48 rows is a small exam: one row is about 2 points of \"rows with every field right\", and each stated field has 5–18 examples.",
    "",
  ];
  let file = join("eval/v2/results", `${date}-v2-ws5-lora-contenders.md`);
  for (let i = 2; existsSync(file); i++) file = join("eval/v2/results", `${date}-v2-ws5-lora-contenders-${i}.md`);
  writeFileSync(file, out.join("\n"));
  console.log(`Wrote ${file}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
