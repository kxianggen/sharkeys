# Scorecards

One file per scorecard run, never edited. The canonical WS0 baseline is marked below. **simulator-3 + rubric-v3 are frozen for the rest of v2 (HQ, 27 Nov):** every later run uses them, so its numbers compare with this baseline.

| file | what | status |
|---|---|---|
| `2026-11-27-v2-ws0-foundation.md` | run-3 judged with rubric-v1; includes the LLM intent column | history |
| `2026-11-27-v2-ws0-foundation-2.md` | run-3 re-judged with rubric-v3 (same transcripts) | **canonical WS0 baseline** |
| `2026-12-03-ws1-row-order-before.md` | WS1 stage (a): do results depend on catalogue row order? Before the fix (`scripts/v2/row-order-check.ts`, offline) | WS1 evidence |
| `2026-12-03-ws1-row-order-after.md` | The same script after the fix, same machine, same day | WS1 evidence |
| `2026-12-03-ws1-intent-dev-before.md` | WS1 stage (b): `scorecard.ts --split dev`, keyword intent before the messy-wording clean-up (offline) | WS1 tuning, DEV only |
| `2026-12-03-ws1-intent-dev-after.md` | The same script after the clean-up, same machine, same day (10 stated fields: a small sample) | WS1 tuning, DEV only |

Section A (messy TEST set) is identical in both files: the rubric only affects section C. The LLM intent column (94.1% on stated fields) is only in the first file.

rubric-v2 was also tried. It scored 66.7% agreement (below the 80% bar), so it has no results file; see `eval/v2/calibration/agreement-rubric-v2.md`.

## Release (v2 wrap-up)

| file | what |
|---|---|
| `2026-12-05-v2-ws1-stage-c.md` / `2026-12-06-v2-ws1-stage-c.md` | WS1 after / before (simulated users, 15 personas × 3); the README's v2 table |
| `2026-12-05-ws1-followup-test-once.md` | WS1 follow-ups on TEST, run once (75.0%) |
| `2026-12-06-ws1-followup-dev-stage-d-before.md` / `…-after.md` | streaming: time to first text (DEV) |
| `2026-12-06-v2-ws5-lora-contenders-3.md` | WS5 LoRA experiment, all contenders |
| `2026-12-12-catalogue-sweep.md` | every combination in the 60- and 106-part catalogues, checked by the rule engine (`scripts/v2/catalogue-sweep.ts`) |

Older results files cite briefs under `docs/v2/`. Those planning notes are kept on the `v2` branch as history and are not part of master.
