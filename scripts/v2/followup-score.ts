#!/usr/bin/env tsx
/**
 * Follow-up scorer (v2 WS1): "follow-up handled correctly".
 *
 * For each follow-up row of the messy set (--split dev|test):
 *  1. Build the screen: the row's context summary goes through the free
 *     keyword search (no AI), first build selected. "No builds on screen"
 *     rows get an empty screen. TEST context is never read by a person; the
 *     code only feeds it to the keyword search.
 *  2. Ask Meg in-process (invokeKeybotAgent) with that screen, as the
 *     configurator does (currentBuilds, canShowBuilds).
 *  3. Score the logged tool calls and reply with the HQ mapping
 *     (scripts/v2/lib/followup-mapping.ts). No AI judge.
 *
 * COSTS MONEY (gpt-4.1-mini, or --model gpt-4.1-nano). Without --run it only prints the estimate.
 * It stops before starting if the estimate is above --max-usd (default
 * 0.50), and stops mid-run if the spend so far passes it.
 *
 *   npx tsx --tsconfig tsconfig.json scripts/v2/followup-score.ts --split dev
 *   npx tsx --tsconfig tsconfig.json scripts/v2/followup-score.ts --split dev --run
 *   (from a worktree: add --env-file ../../../.env.local)
 *
 * Writes eval/v2/results/<date>-ws1-followup-<split>[-<label>].md (never
 * overwrites). TEST result files list row ids only, never message text.
 */
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { loadEnvFile } from "../load-env-file";

const { values: args } = parseArgs({
  options: {
    // A worktree has no .env.local; point at the main checkout's file. It is
    // read into this process only, never copied or printed.
    "env-file": { type: "string", default: ".env.local" },
    split: { type: "string", default: "dev" },
    run: { type: "boolean", default: false },
    "max-usd": { type: "string", default: "0.50" },
    label: { type: "string" },
    // Model comparison (HQ, 4 Dec): gpt-4.1-mini (default) or gpt-4.1-nano.
    model: { type: "string", default: "gpt-4.1-mini" },
    // Reasoning models only (gpt-5.4-*): low|medium|high. Reasoning tokens
    // count as output, so these runs get a larger output budget (1,200
    // tokens per call instead of 450); the answer stays capped at 600 chars.
    reasoning: { type: "string" },
    // Stage (d): stream the reply (as the chat UI does) and record the time to
    // the first answer text. Without it, first text = the whole reply.
    stream: { type: "boolean", default: false },
  },
});

loadEnvFile(args["env-file"]);

// Conservative per-row assumptions for the estimate.
const ASSUMED_MODEL_CALLS = 3;
const ASSUMED_TOOL_OUTPUT_CHARS = 4_000;
const ASSUMED_OUTPUT_TOKENS_PER_CALL = 250;

async function main() {
  const split = args.split === "test" ? "test" : "dev";
  const maxUsd = Number(args["max-usd"]);
  const { invokeKeybotAgent } = await import("@/lib/agent");
  const { AGENT_DEADLINE_MS } = await import("@/lib/agent/nodes");
  const { composeAgentSystemPrompt, buildAgentPayload, resolveScreenBuilds } = await import("@/lib/agent/prompt");
  const { extractKeyboardIntent } = await import("@/lib/ai");
  const { keyboardComponents } = await import("@/data");
  const { classifyKeybotMessage, prepareKeybotFacts, imageHonestyRules } = await import("@/lib/keybot/service");
  const { generateRecommendationsFromMessage } = await import("@/lib/recommendations");
  const { loadMessySet } = await import("./lib/messy-set");
  const { scoreFollowup } = await import("./lib/followup-mapping");
  const { checkInventedParts } = await import("./lib/invented-parts");
  const { costUSD, PRICES_PER_MTOK } = await import("./lib/pricing");
  const { percentile, pct, ratio, fmt, mean } = await import("./lib/stats");

  const catalog = keyboardComponents;
  const rows = loadMessySet().filter((row) => row.split === split && row.entryPoint === "followup");

  // ── 1. Screens (free) ─────────────────────────────────────────────────────
  type Screen = Awaited<ReturnType<typeof generateRecommendationsFromMessage>> | null;
  const screens = new Map<string, Screen>();

  for (const row of rows) {
    if (!row.context || /^no builds on screen/i.test(row.context)) {
      screens.set(row.id, null);
      continue;
    }
    const keyword = await extractKeyboardIntent({ message: row.context }, { apiKey: "" });
    // The summary describes a build ("about RM530"); it is not a budget
    // ceiling. Kept as a ceiling, it emptied most screens once named parts
    // became hard requirements (first DEV run, 3 Dec).
    const extraction = { ...keyword, intent: { ...keyword.intent, budget: null } };
    const result = await generateRecommendationsFromMessage(
      { message: row.context },
      { catalogComponents: catalog, extraction },
    );
    screens.set(row.id, result.recommendations.length > 0 ? result : null);
  }

  function requestFor(row: (typeof rows)[number]) {
    const screen = screens.get(row.id);
    return {
      message: row.text,
      context: screen
        ? {
            currentIntent: screen.intent,
            selectedComponentIds: screen.recommendations[0].componentIds,
            currentBuilds: screen.recommendations.slice(0, 6).map((build, index) => ({
              id: build.id,
              componentIds: build.componentIds,
              selected: index === 0,
            })),
            canShowBuilds: true,
          }
        : { canShowBuilds: true },
    };
  }

  // ── 2. Estimate ───────────────────────────────────────────────────────────
  const model = args.model as keyof typeof PRICES_PER_MTOK;
  if (!(model in PRICES_PER_MTOK)) {
    console.log(`Unknown --model ${args.model}; use one of: ${Object.keys(PRICES_PER_MTOK).join(", ")}.`);
    process.exit(1);
  }
  const price = PRICES_PER_MTOK[model];
  const reasoningEffort = args.reasoning as "low" | "medium" | "high" | undefined;
  if (reasoningEffort && !["low", "medium", "high"].includes(reasoningEffort)) {
    console.log(`Unknown --reasoning ${args.reasoning}; use low, medium or high.`);
    process.exit(1);
  }
  let estimate = 0;
  for (const row of rows) {
    const request = requestFor(row);
    const classification = classifyKeybotMessage(row.text);
    if (classification === "small_talk" || classification === "capability_help") continue;
    const facts = await prepareKeybotFacts(request, classification, { catalogComponents: catalog }, "agent");
    const promptChars =
      composeAgentSystemPrompt({ hasImage: false, imageRules: imageHonestyRules }).length +
      JSON.stringify(buildAgentPayload(facts, resolveScreenBuilds(request.context.currentBuilds, catalog), true)).length;
    const inputTokens = ((promptChars + ASSUMED_TOOL_OUTPUT_CHARS) / 4) * ASSUMED_MODEL_CALLS;
    estimate += (inputTokens * price.input + ASSUMED_OUTPUT_TOKENS_PER_CALL * ASSUMED_MODEL_CALLS * price.output) / 1e6;
  }

  console.log(`${split.toUpperCase()}: ${rows.length} follow-up rows. Estimated cost: USD ${estimate.toFixed(3)} (cap USD ${maxUsd.toFixed(2)}).`);

  if (estimate > maxUsd) {
    console.log("Estimate is above the cap. Stopping; nothing was spent.");
    process.exit(1);
  }
  if (!args.run) {
    console.log("Estimate only. Re-run with --run to spend it.");
    process.exit(0);
  }
  if (!process.env.OPENAI_API_KEY) {
    console.log("No OPENAI_API_KEY: the agent would only give deterministic answers. Stopping.");
    process.exit(1);
  }

  // ── 3. Run and score ──────────────────────────────────────────────────────
  type RowResult = {
    id: string;
    label: string;
    text: string;
    isTrap: boolean;
    pass: boolean;
    why: string;
    regexPass: boolean;
    route: string;
    tools: string;
    breaches: number;
    fallback: string | null;
    ms: number;
    // Stage (d): time to the first answer text the user sees (first delta
    // when streaming; the whole reply otherwise), and to the first status.
    firstTextMs: number;
    firstStatusMs: number | null;
    resets: number;
    usd: number;
  };
  const results: RowResult[] = [];
  let spent = 0;

  for (const row of rows) {
    const request = requestFor(row);
    const screen = screens.get(row.id);
    const startedAt = Date.now();
    let firstDeltaMs: number | null = null;
    let firstStatusMs: number | null = null;
    let resets = 0;
    const response = await invokeKeybotAgent(request, {
      catalogComponents: catalog,
      model,
      ...(reasoningEffort ? { reasoningEffort, maxOutputTokens: 1_200 } : {}),
      ...(args.stream
        ? {
            onEvent: (event: { type: string }) => {
              const at = Date.now() - startedAt;
              if (event.type === "delta" && firstDeltaMs === null) firstDeltaMs = at;
              if (event.type === "status" && firstStatusMs === null) firstStatusMs = at;
              if (event.type === "reset") resets += 1;
            },
          }
        : {}),
    });
    const totalMs = Date.now() - startedAt;
    const usd = costUSD(
      {
        inputTokens: response.trace.usage.inputTokens,
        cachedInputTokens: 0,
        outputTokens: response.trace.usage.outputTokens,
      },
      model,
    );
    spent += usd;

    const screenIds = screen ? screen.recommendations.flatMap((build) => Object.values(build.componentIds)) : [];
    const returnedIds = [
      ...(response.relatedComponentIds ?? []),
      ...(response.action?.type === "show_builds"
        ? response.action.result.recommendations.flatMap((build) => Object.values(build.componentIds))
        : response.action?.type === "replace_selected"
          ? Object.values(response.action.build.componentIds)
          : []),
    ];
    const invented = checkInventedParts({
      catalogue: catalog.map((component) => ({ id: component.id, name: component.name, brand: component.brand })),
      returnedIds,
      replyText: response.answer,
      userText: row.text,
    });
    const label = row.expectedRoute ?? "vague_question";
    const verdict = scoreFollowup(
      label,
      {
        route: response.trace.route,
        toolCalls: response.trace.toolCalls,
        buildsChanged: Boolean(response.action),
        answer: response.answer,
        clarificationQuestion: response.clarificationQuestion,
        relatedComponentIds: response.relatedComponentIds ?? [],
        screenBuildPartIds: screenIds,
        screenBuildCount: screen?.recommendations.length ?? 0,
        unknownIds: invented.unknownIds,
      },
      { isTrap: row.isTrap },
    );

    results.push({
      id: row.id,
      label,
      text: row.text,
      isTrap: row.isTrap,
      pass: verdict.pass,
      why: verdict.why,
      regexPass: classifyKeybotMessage(row.text) === label,
      route: response.trace.route,
      tools: response.trace.toolCalls.map((call) => `${call.name}${call.ok ? "" : "(err)"}`).join(" → ") || "none",
      breaches: response.trace.breaches.length,
      fallback: response.trace.fallback,
      ms: response.trace.ms,
      firstTextMs: firstDeltaMs ?? totalMs,
      firstStatusMs,
      resets,
      usd,
    });
    console.log(`${row.id} ${label}: ${verdict.pass ? "PASS" : "FAIL"} (${verdict.why}) · first text ${firstDeltaMs ?? totalMs} ms · ${response.trace.ms} ms · USD ${usd.toFixed(4)}`);

    // DEV only (console, not the results file): why tools failed or the
    // guard objected, for tuning. TEST rows are never inspected.
    if (split === "dev") {
      for (const call of response.trace.toolCalls.filter((item) => item.error)) {
        console.log(`  ${call.name} error: ${call.error}`);
      }
      for (const breach of response.trace.breaches) console.log(`  guard: ${breach}`);
    }

    // Stop before the next row could pass the cap (assume it costs as much
    // as the priciest row so far), so the cap is never overshot by a row.
    const priciestRow = Math.max(0, ...results.map((result) => result.usd));
    if (spent + priciestRow > maxUsd) {
      console.log(`Spend USD ${spent.toFixed(3)} + one more row could pass the USD ${maxUsd.toFixed(3)} cap; stopping early.`);
      break;
    }
  }

  // ── 4. Report ─────────────────────────────────────────────────────────────
  const passed = results.filter((result) => result.pass).length;
  const regexPassed = results.filter((result) => result.regexPass).length;
  const traps = results.filter((result) => result.isTrap);
  const agentRows = results.filter((result) => result.route === "agent");
  const msValues = agentRows.map((result) => result.ms);
  const firstTextValues = agentRows.map((result) => result.firstTextMs);
  const firstStatusValues = agentRows.flatMap((result) => (result.firstStatusMs === null ? [] : [result.firstStatusMs]));
  const under2s = agentRows.filter((result) => result.firstTextMs < 2_000).length;
  const usdValues = agentRows.map((result) => result.usd);
  const branch = execSync("git rev-parse --abbrev-ref HEAD").toString().trim();
  const sha = execSync("git rev-parse --short HEAD").toString().trim();
  const date = new Date().toISOString().slice(0, 10);
  const showText = split === "dev";

  const out = [
    `# WS1 follow-up scorer: ${date} · \`${branch}\` @ ${sha} · ${split.toUpperCase()}`,
    "",
    "Generated by `scripts/v2/followup-score.ts`. Do not edit by hand; re-run the script for new numbers (new file).",
    `Model: \`${model}\`${reasoningEffort ? ` (reasoning effort ${reasoningEffort}, 1,200 output tokens per call)` : ""} · turn limit: ${AGENT_DEADLINE_MS / 1000} s · streaming: ${args.stream ? "on (time to first text = first guard-checked answer text)" : "off (first text = the whole reply)"}.`,
    "Metric: \"follow-up handled correctly\" (label → expected behaviour, defined in this script), scored by code from Meg's logged tool calls. The regex column is the same rows through the old keyword router (route label equal), the \"before\" kind of number.",
    "",
    "| metric | value |",
    "|---|---|",
    `| follow-up handled correctly (agent) | **${pct(ratio(passed, results.length))}** (${passed}/${results.length}) |`,
    `| old regex route equal to label, same rows | ${pct(ratio(regexPassed, results.length))} (${regexPassed}/${results.length}) |`,
    `| traps passed | ${traps.filter((t) => t.pass).length}/${traps.length} |`,
    `| guard breaches (rows with ≥1) | ${results.filter((r) => r.breaches > 0).length} |`,
    `| fell back to the deterministic answer | ${results.filter((r) => r.fallback).length} |`,
    `| reply time, agent rows: p50 / p95 | ${fmt(percentile(msValues, 50), 0, " ms")} / ${fmt(percentile(msValues, 95), 0, " ms")} |`,
    `| time to first answer text, agent rows: p50 / p95 | ${fmt(percentile(firstTextValues, 50), 0, " ms")} / ${fmt(percentile(firstTextValues, 95), 0, " ms")} |`,
    `| agent rows with first text under 2,000 ms | ${under2s}/${agentRows.length} |`,
    `| time to first status line, agent rows: p50 | ${firstStatusValues.length ? fmt(percentile(firstStatusValues, 50), 0, " ms") : "n/a (not streaming)"} |`,
    `| rows where streamed text was taken back (reset) | ${results.filter((r) => r.resets > 0).length} |`,
    `| cost per agent message: mean / max | USD ${(mean(usdValues) ?? 0).toFixed(4)} / USD ${Math.max(0, ...usdValues).toFixed(4)} |`,
    // HQ cost rule (5 Dec 2026): mean ≤ USD 0.005 and max ≤ USD 0.01 per message.
    `| meets the cost rule (mean ≤ 0.005, max ≤ 0.01) | ${(mean(usdValues) ?? 0) <= 0.005 && Math.max(0, ...usdValues) <= 0.01 ? "yes" : "**no**"} |`,
    `| total spent | USD ${spent.toFixed(4)} |`,
    "",
    "| row | label | trap | result | why | route | tools | breaches | first text ms | ms |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...results.map(
      (r) =>
        `| ${r.id}${showText ? ` "${r.text.replace(/\|/g, "/")}"` : ""} | ${r.label} | ${r.isTrap ? "yes" : ""} | ${r.pass ? "pass" : "**fail**"} | ${r.why} | ${r.route} | ${r.tools} | ${r.breaches} | ${r.firstTextMs} | ${r.ms} |`,
    ),
    "",
  ];

  mkdirSync(join("eval", "v2", "results"), { recursive: true });
  const base = `${date}-ws1-followup-${split}${args.label ? `-${args.label}` : ""}`;
  let path = join("eval", "v2", "results", `${base}.md`);
  for (let i = 2; existsSync(path); i++) path = join("eval", "v2", "results", `${base}-${i}.md`);
  writeFileSync(path, out.join("\n"));
  console.log(out.join("\n"));
  console.log(`\nWrote ${path}`);
  process.exit(0);
}

void main();
