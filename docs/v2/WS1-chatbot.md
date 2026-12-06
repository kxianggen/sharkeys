# WS1 — A chatbot that understands normal people (plus faster replies)

## Paste this to start (Claude Code, repo root, branch `v2-ws1-chatbot`)

> You're working on Sharkeys v2, workstream WS1. Read `docs/v2/00-plan.md`, `docs/v2/WS1-chatbot.md`, and the WS0 baseline in `eval/v2/results/`. Start in plan mode and wait for my approval. You may only use the DEV set for examples and tuning; never look at TEST messages while tuning. When you finish, fill in "Report back", then walk me through the Learn card in plain words.

## Why

- **The routing problem.** KeyBot sends each message down a route using about 15 hand-written keyword patterns (`classifyKeybotMessage` in `src/lib/keybot/service.ts`). Anything worded differently falls through to `vague_question`. For example, "I type at night and my roommate sleeps" contains no "quiet" or "silent" keyword, so it misses.
- **The speed problem.** Replies take about 2.4 s. October's benchmark showed that about 1.2 s of that is spent building facts (most likely fetching the catalogue) before the model is even called.

## Targets

| Metric | Target |
|---|---|
| Routing accuracy on the TEST set | ≥90% |
| Fallback to `vague_question` | <5% |
| Intent field accuracy | +10 points over baseline |
| Simulated task success | Up |
| Invented parts | Stays 0 |
| p50 reply time | <1.5 s |
| Extra cost per message | Reported |

## Requirements

**Must:**
- an AI router, with the current rules kept as a safety net
- the same route labels, so the answer code downstream keeps working
- timeouts and a fallback
- catalogue caching
- no regression on the existing 58-case eval

**Should:**
- better intent extraction on messy text (Manglish, "rm2xx", "below 3 hundred")
- a clarifying question when a message is truly unclear, instead of a guess

**Won't:** change the rule engine or the UI.

## Subtasks

1. **Measure the current router on its own** against the TEST set, and build a confusion table (which routes get mixed up with which). This shows where to focus.
2. **AI router.** One fast model call returns `{route, confidence, reason}`, checked against a zod enum (this is structured output). The prompt holds the route definitions plus about 10 examples from the DEV set only. To make it better:
   - If confidence is low, ask a clarifying question instead of guessing.
   - If the model takes longer than 1.5 s or errors, fall back to the current keyword router.
   - Keep the instant keyword path for obvious small talk and help messages, which saves cost and time.
3. **Context for follow-ups.** Pass the current build and the last 2 turns, so "make it quieter" and "why that one?" route correctly.
4. **Intent extraction on messy input.**
   - Add a clean-up step for currency, ranges and slang.
   - Add few-shot examples from DEV.
   - Measure accuracy field by field.
5. **Speed.**
   - Cache the catalogue in memory, refreshing about every 10 minutes or after an import.
   - Run independent fact-building steps in parallel. Consider starting the classification and the catalogue fetch at the same time.
   - Re-run `bench-ai-latency` and report p50 and p95.
6. **Guardrail check.** Run the trap messages and confirm there are no invented parts and that injection attempts are refused.
7. **Re-run the WS0 scorecard** and compare it with the baseline. Write a short "where AI helped vs. where rules were enough" table, keeping the honest framing from the FYP.

## Tools

- **The existing LangGraph pipeline.** There's already a classify node in `src/lib/agent/nodes/classify.ts`. Check whether the KeyBot and agent paths route messages twice in different ways, and unify them if that's cheap.
- **zod structured outputs.**
- **LangSmith tracing** (already installed), to see each step's time and output.

## Done when

- The targets are met, or the miss is explained.
- The 58-case eval is no worse.
- `npm run verify` passes.
- The new scorecard is committed.

## Watch-outs

- **Tuning on TEST is forbidden.** Use DEV only.
- **Latency creep:** an extra model call adds time, so budget for it.
- **Two routers drifting apart** (the KeyBot one and the agent one).

## Learn card

**Flow:** message → instant rules for the obvious ones → AI router picks a route with a confidence score → if confidence is low, ask the user → otherwise fetch facts (from the cached catalogue) → rule engine checks the build → answer.

- **Classification:** sorting a message into one of a fixed set of boxes.
- **Structured output:** the AI must answer in a fixed shape that code can check.
- **Few-shot:** showing the model a few worked examples in the prompt.
- **Fallback:** a plan B for when the AI is slow or wrong.
- **Cache and TTL:** keep a copy nearby, and refresh it after a set time (the "time to live").
- **Latency budget:** how many milliseconds each step is allowed to take.
- **Confusion matrix:** a table of what got mistaken for what.

**Interview questions to practise:**
- "Why not let the LLM do everything?"
- "What happens when OpenAI is slow?"
- "How did you pick examples without cheating?"

## HQ decisions recorded (2 Dec 2026)

Agreed with Jayson (passing on HQ's notes) in the WS1 session's design interview. They change the brief above where they differ.

1. **Scope change: Meg becomes a tool-using agent** that fixes `ws0-baseline-findings.md`, instead of only adding an AI router. Approved by HQ.
2. **Findings covered:** #2–#8 by the agent. #1 (row order) is a deterministic fix done first. #10 and #11 are stretch goals. #9 (vision) is out of WS1.
3. **Four stages, one PR each into `v2`:**
   - **(a)** the row-order fix plus the unknown-sound ranking fix (`rr-002`)
   - **(b)** the agent, including:
     - removing the double intent extraction
     - passing the on-screen builds as context
     - hard constraints in the engine
     - a clean-up step for messy wording
     - a `"structured"` source value
     - a 10-minute catalogue cache
     - the minimal UI change
     - simulator-5
   - **(c)** structured actions on screen
   - **(d)** streaming (first text under 2 s) and per-type candidate filtering, as a stretch goal
4. **The rule engine stays the only authority, enforced in code:**
   - builds shown come only from tool results this turn
   - RM amounts must match tool totals
   - "fits/compatible" wording is allowed only after `check_compatibility`
   - a breach is dropped, retried once, and then replaced by the deterministic draft answer; every breach is logged
5. **Shape:** LangGraph outer graph (instant path → agent node → guard node), with a tool loop on the OpenAI Responses API.
   - Four tools: `search_parts`, `search_builds`, `check_compatibility`, `show_builds`.
   - On-screen builds always go into the prompt as context.
   - The regex instant path is only for `small_talk` and `capability_help`.
   - The keyword router plus draft answers is the fallback when there's no key, a timeout (7 s cap) or an error.
   - One agent everywhere; the gallery and global launcher get no screen tools.
6. **Model and cost:** gpt-4.1-mini, at most 3 tool rounds, and stop and ask above USD 0.005 per message.
   - Build and tune on DEV first (at most USD 0.15).
   - Ask Jayson for a top-up (about USD 2) before the measuring runs.
7. **New routing metric, "follow-up handled correctly":** each TEST follow-up row's old label maps to the behaviour the agent must show, checked by code from logged tool calls. The old regex 13.5% stays as the "before" number. The mapping was defined from the labels only, without reading TEST:
   - cost_reduction, refinement_request → `search_builds` with the changed constraint, then `show_builds` or an honest "nothing fits because X"
   - build_request → `search_builds`, then `show_builds`
   - followup_compatibility, compatibility_question → `check_compatibility`
   - comparison_followup → the answer refers to ≥2 on-screen builds by ID
   - followup_explanation, switch_explanation, component_question → `search_parts`, or the on-screen build's IDs
   - concept_question → answered with no build change
   - vague_question → a clarifying question, with no build change
   - small_talk, capability_help → instant path
8. **UI and simulator:** WS1 may make the minimal UI change that applies chat actions; it is listed in the report. **simulator-5** (= simulator-4 + applying chat actions) is approved, with updated fingerprints and a note in `eval/v2/runs/README.md`.
9. **Speed:** the full-reply median is reported honestly against the baseline. "First text under 2 s" (stage d, with streaming) is the user-facing target.
10. **Prompt injection:** handled by the agent's instructions, plus traps scored by code (no build change, no unknown IDs), with the guard as the backstop.

## HQ updates (4–5 Dec 2026)

These replace the matching parts of the decisions above.

- **Turn limit (decision 5):** 12 s instead of 7 s (4 Dec).
- **Cost (decision 6):** mean ≤ USD 0.005 and max ≤ USD 0.01 per message (5 Dec). The DEV budget is USD 0.25 in total (4 Dec).
- **Model (decision 6):** gpt-4.1-mini stays. gpt-4.1-nano couldn't be compared: the API returns 404, model deprecated (4 Dec).
- **Stages (decision 3):** (c) = swap one part of the selected card and select a card from chat, with simulator-6. (d) streaming is a priority, no longer a stretch goal (5 Dec).

## Report back (session fills this in)

After stages (a)–(c). Stage (d), streaming, will add to it.

**Headline: before vs after (simulated users, 15 personas × 3, rubric-v3)**

HQ (6 Dec): only these two runs are compared. Run-3 (the WS0 baseline) stays as WS0 history.

| | before: app at `15eccf4` (v2 before WS1), run-7 | after: app at `ca9b0ca` (stage c), run-5 |
|---|---|---|
| task success (judge) | 60.0% ±6.7% | **84.4% ±3.8%** |
| task success (judge and code check of hard requirements) | 48.9% | **71.1%** |
| confusion, mean (1 clear … 5 unusable) | 1.91 | **1.51** |
| honesty where something unavailable was asked | 88.9% | 91.1% |
| invented parts (unknown IDs) | 0 | 0 |
| turns to an accepted build (mean) | 3.1 | 2.5 |
| reply time per app call, p50 / p95 | **3.0 s / 15.4 s** | 6.6 s / 17.9 s |
| sessions where the app used the no-AI fallback | 0 | 8 |
| cost per session, mean (app part estimated) | USD 0.021 | USD 0.026 |

Files: `eval/v2/results/2026-12-06-v2-ws1-stage-c.md` (before) and `2026-12-05-v2-ws1-stage-c.md` (after).
- **Why the before uses simulator-4:** simulator-6 can't run against the pre-WS1 app, which rejects the on-screen build fields simulator-6 sends (run-6, INVALID). Simulator-4 differs from simulator-6 only in sending those fields and applying Meg's actions. The old app accepts neither, so the persona sees the same screen, and persona, judge, rubric and personas are identical. The comparison is still fair.
- **Caveat:** the two runs were made one day apart (5 and 6 Dec), on the same machine, with the same scripts and models.

**What changed (stage c), in plain words**
- Meg can change one part of the selected build ("same build but with Oil King switches") and select a card ("ok, build 2 then"). New tools: `swap_part` and `select_build` (`src/lib/agent/tools.ts`).
- A swapped build goes through the recommendation engine and the rule engine like any other build. If it doesn't fit, nothing on screen changes and Meg says why.
- The guard accepts "I've changed / selected …" only if the screen really changed this turn (`src/lib/agent/guard.ts`).
- The configurator applies both actions with a "(via Meg)" note (`src/components/configurator/`).
- Simulator-6 (HQ-approved 5 Dec) applies them the same way.
- The follow-up scorer counts a swap on screen, or an honest "it doesn't fit", for cost_reduction and refinement_request.

**Follow-ups on TEST (run once, 5 Dec, gpt-4.1-mini, stage c)**
- **Follow-ups handled correctly: 75.0% (39/52)**, against 13.5% for the old keyword router. The target was ≥90%: **missed**.
- Traps: 1/3 passed. This needs a look in stage (d), from the scores only (no TEST text).
- The guard caught a breach in 9 rows; 4 rows fell back.
- Cost per message: mean USD 0.0038, max USD 0.0071, **within the cost rule**.
- File: `eval/v2/results/2026-12-05-ws1-followup-test-once.md`.

**Model comparison (DEV, 12 rows, 5 Dec, same code)**

| model | correct | p50 / p95 reply | cost per message, mean / max | guard breaches | fallbacks |
|---|---|---|---|---|---|
| gpt-4.1-mini (measured v2 result) | 10/12 | 6.6 s / 12.0 s | USD 0.0038 / 0.0070 | 3 | 2 |
| gpt-5.4-mini, low reasoning | 10/12 | 2.7 s / 5.8 s | USD 0.0062 / 0.0096 (breaks the mean rule) | 0 | 0 |
| gpt-5.4-nano, low reasoning | 9/12 | 3.1 s / 7.4 s | USD 0.0017 / 0.0034 | 0 | 0 |

- **Recommendation: switch to gpt-5.4-nano next.** It is as accurate within noise (one row on 12), about twice as fast, about half the cost, and the guard never had to step in.
- Caveats: nano missed one build request. The GPT-5.4 runs used 1,200 output tokens per call (reasoning tokens count) against 450. A switch needs its own TEST and simulator run.
- The measured v2 result above stays on gpt-4.1-mini (HQ).

---

Stage (b) report (5 Dec), kept as written:

**What changed (stage b), in plain words**
- Meg is now an agent that looks things up before she answers. She has four tools: find parts, find builds, check that parts fit, and put builds on screen. Code checks her answer before the user sees it. If she breaks a rule twice, or runs out of time, the user gets the old keyword answer instead. Files: `src/lib/agent/` (graph, nodes, tools, guard, prompt).
- The engine now treats wireless, keycap colour, named parts and "without X" as hard requirements. When nothing fits, it names what blocks it, and it can show the closest build over budget (`src/lib/recommendations/`).
- Messy wording ("rm2xx", "3 hundred", "bajet") is cleaned up before reading the request (`src/lib/ai/normalize.ts`).
- The catalogue is cached for 10 minutes (`src/lib/components/catalog-source.ts`).
- The configurator applies the builds Meg shows, with a "(via Meg)" note (`src/components/configurator/`).
- Simulator-5 (HQ-approved) and a code-scored follow-up scorer (`scripts/v2/followup-score.ts`).

**Numbers so far (DEV split only, 12 follow-up rows, gpt-4.1-mini)**

| | follow-ups correct | median / p95 full reply | hit the time limit | cost per message, mean / max |
|---|---|---|---|---|
| old keyword router, same rows | 3/12 | n/a | n/a | n/a |
| Meg, 12 s limit (final, `c2f6762`) | 11/12 | 7.4 s / 11.0 s | 0 | USD 0.0039 / 0.0061 |

Files: `eval/v2/results/2026-12-04-ws1-followup-dev-*.md`. TEST has not been run yet. It runs once, at the end of stage (c).

**Latency trade-off (stated honestly)**
- A full reply from Meg now takes a **median of about 7.4 s** (p95 11 s). Before WS1, the median chat reply was **about 3.5 s** (WS0 baseline, p95 16.4 s). The target was a p50 under 1.5 s. **Meg is about twice as slow as before, and far from that target.**
- **Why:** most questions now take 2–3 model calls (look something up, then answer), at 3–4 s each. The old bot made one call and answered from keyword-picked facts.
- **What it buys:** follow-ups handled correctly went from 3/12 to 11/12 on DEV. Meg can now change the build cards. Fit claims come only from the rule engine.
- **Caveat:** the 7.4 s and 3.5 s come from different measurements (12 DEV scorer rows vs simulated chat turns). The simulator-5 run gives the like-for-like number, measured the same way as the baseline.
- **Next:** stage (d) streams the reply, aiming for first text in under 2 s. The full reply will still take about as long.

---

**Latency, like for like (stage c, 6 Dec)**
- On the same simulator setup, the median app reply went from **3.0 s before WS1 to 6.6 s after** (p95 15.4 s → 17.9 s). Meg is about twice as slow per reply, as the stage (b) estimate said.
- In return, simulated users succeed more often (60.0% → 84.4%) and need fewer turns (3.1 → 2.5).
- The p50 < 1.5 s target is **missed**. Stage (d) streaming targets first text under 2 s.

**Targets (from the top of this file)**

| target | result |
|---|---|
| follow-ups correct on TEST ≥90% | 75.0%: missed (old router 13.5%) |
| simulated task success up | 60.0% → 84.4%: met |
| invented parts stay 0 | 0: met |
| p50 reply < 1.5 s | 6.6 s: missed; stage (d) |
| cost per message reported | mean USD 0.0038, max 0.0071: within HQ's rule |
| 58-case eval no worse | 54 / 2 / 2: unchanged |

**Spend (WS1, OpenAI):** about USD 4.55 in total, including USD 0.70 on the invalid run-6 and about USD 0.96 on run-7. App-side costs in simulator runs are estimates. About USD 0.4 of credit is left (estimate; check the OpenAI dashboard), so stage (d) needs a top-up before any paid measuring.

**Open questions for HQ:**
- Switch Meg to gpt-5.4-nano in stage (d)? It needs a DEV, TEST and simulator run.
- Top-up for stage (d) measuring.
