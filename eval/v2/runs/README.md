# Simulated-user runs (WS0)

Run names are run-1/2/3 so they never clash with the project's "v2". Each run folder holds `sessions.jsonl`, readable `transcripts/` and `run.json`. Don't edit run output; re-run instead.

| run | folder | personas × runs | simulator | rubric | status |
|---|---|---|---|---|---|
| smoke | `2026-11-27-smoke` | 1 × 1 (3 turns) | simulator-1 | rubric-v1 | pipeline check only |
| run-1 | `2026-11-27-pilot` | 5 × 1 | simulator-1 | rubric-v1 | pilot, used to measure cost |
| run-2 | `2026-11-27-baseline-simv2` | 15 × 1 | simulator-2 (recorded as `sim-v2`) | rubric-v1 | superseded, kept for the record |
| run-3 | `2026-11-27-baseline` | 15 × 1 | simulator-3 (recorded as `sim-v3`) | rubric-v1 | the baseline run (transcripts live here) → history results file `2026-11-27-v2-ws0-foundation.md` |
| run-3 re-judged | `2026-11-27-baseline-rubric-v2` | same sessions | simulator-3 | rubric-v2 | history: 66.7% agreement, below the bar |
| **run-3 re-judged** | `2026-11-27-baseline-rubric-v3` | same sessions | simulator-3 | **rubric-v3** | **canonical baseline** → `2026-11-27-v2-ws0-foundation-2.md` |
| run-4 | `2026-12-04-ws1-b-sim5` | 15 × 3 | simulator-5 | rubric-v3 | WS1 stage (b) after-run, app at `73a8329` → `results/2026-12-04-v2-ws1-stage-b-2.md` |
| run-5 | `2026-12-05-ws1-c-sim6` | 15 × 3 | simulator-6 (HQ-approved 5 Dec) | rubric-v3 | WS1 stage (c) after-run, app at `ca9b0ca` → `results/2026-12-05-v2-ws1-stage-c.md` |
| run-6 | `2026-12-05-ws1-before-sim6` | 15 × 3 | simulator-6 | rubric-v3 | **INVALID, do not use.** Meant as WS1's matching "before" (app at `15eccf4`), but the pre-WS1 app rejects the screen fields simulator-6 sends (`currentBuilds`, `canShowBuilds`): all 143 chat turns failed with "Invalid Keybot request". Kept for the record → `results/2026-12-05-v2-ws1-stage-c-2.md` |
| **run-7** | `2026-12-06-ws1-before-sim4` | 15 × 3 | simulator-4 | rubric-v3 | **WS1's official "before"** (HQ-approved 6 Dec), app at `15eccf4`, run from that commit. Simulator-4 because simulator-6 can't talk to this app (run-6). The two differ only in sending the on-screen builds and applying Meg's actions, and this app accepts neither, so the persona sees the same screen. The USD 0.95 cap stopped `simulate.ts` after all 45 sessions were saved, so there is no `run.json` (cost about USD 0.96). Compared with run-5 only → `results/2026-12-06-v2-ws1-stage-c.md` |

The re-judged folders hold only `sessions.jsonl` and `run.json`. The transcripts, app calls and code checks are copied unchanged from run-3; only the judge was re-run (`scripts/v2/rejudge.ts`).

The `run.json` files of run-2 and run-3 say `sim-v2` / `sim-v3`: they were written before the labels were renamed to simulator-2 / simulator-3. Their `gitSha` (4a9146a) is the last commit at run time; the simulator-2/3 changes were still uncommitted then and were committed right after.

## What changed between simulators, and why

- **simulator-1 → simulator-2** (after the pilot), so the persona sees what a real user sees:
  - After a search that finds builds, the reply is just the build cards, each with its first explanation line. Before, the persona was shown result-level text (e.g. "38400 candidate builds were filtered out") that the UI only displays when no build is found.
  - Meg's related parts are shown as the up-to-4 name chips the UI renders under her reply.
  - A persona can only accept a build that is on screen. In run-1, one persona "accepted" with nothing on screen.
  - Invented-part flags: dropped the generic word "mode" from the brand list; one flag per term per session.
  - Not changed, on purpose: the persona is not told that Meg's chat can't change the builds panel, because a real user isn't told either.
- **simulator-2 → simulator-3** (after reading run-2's transcripts): the screen summary lists all six parts of each build (case, PCB, plate, switches, keycaps, stabilizers), as the build card does. Run-2 showed only case, switches and keycaps, which misled at least one persona (p02 couldn't see the plate).
- **simulator-3 → simulator-4** (WS4, HQ-approved 2 Dec): adds one persona action, clicking a refine chip (Quieter / Cheaper / More premium / Different colour / Wireless / Smaller) under the selected build. A click goes through the UI's own `applyRefineChip` and `/api/recommendations/refine`, makes no AI call on the app side, and does nothing when no build is on screen or the chip is greyed out. Everything else (screen view, search, chat, photo, judge input) is the same as simulator-3.
  - One nuance: the persona's instructions describe the buttons from turn 1, even before a build is on screen, so a persona's wording or choices can shift slightly even in sessions where it never clicks.
  - The judge (rubric-v3) is unchanged.
- **simulator-4 → simulator-5** (WS1, HQ-approved 2 Dec): Meg can now change the builds from chat, so the simulator does what the configurator does with her reply.
  - Chat sends the builds on screen (`currentBuilds`, with the selected one marked) and `canShowBuilds: true`, as `buildKeybotRequestContext` does.
  - When the reply carries a `show_builds` action, the new builds replace the old ones, card 1 is selected, and the persona sees Meg's reply plus the same "(via Meg)" change line the UI shows. Before, `sendChat` always kept the builds unchanged.
  - Persona, personas, invented-parts check and judge (rubric-v3) are unchanged.

- **simulator-5 → simulator-6** (WS1 stage (c), HQ-approved 5 Dec): Meg can now also change one part of the selected build, or select a build, from chat.
  - A `replace_selected` action changes that one card in place, and it stays selected. A `select_build` action selects that card. Both work exactly as `useConfigurator.applyMegAction` does, with the same "(via Meg)" change line.
  - Persona, personas, invented-parts check and judge (rubric-v3) are unchanged.

## Which simulator a run must use (frozen, HQ)

| runs | simulator | rubric | how |
|---|---|---|---|
| "before": canonical run-3 and the **2 repeat baseline runs** | **simulator-3** | rubric-v3 | run `simulate.ts` from commit **`8bbd020`** (v2 before WS4), e.g. in a separate worktree, against the app at that commit |
| "after": WS4 measurements | simulator-4 | rubric-v3 | run from `v2`'s head before WS1 |
| "after": WS1 stage (b) measurements | simulator-5 | rubric-v3 | run from `v2`'s head (or `v2-ws1-stage-b` before it merged; the run records its commit) |
| "after": WS1 stage (c) onwards | **simulator-6** | rubric-v3 | run from `v2`'s head |

Compare "after" runs with the canonical baseline `results/2026-11-27-v2-ws0-foundation-2.md`. `tests/v2/frozen-eval.test.ts` pins simulator-6 + rubric-v3 on `v2`.
