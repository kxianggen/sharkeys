# eval/v2/ws5: LoRA fine-tuning experiment (WS5)

Can a small open model, fine-tuned with LoRA, do Sharkeys' intent extraction as well as the API model? Side track, **not shipped**, not wired into the app. Report: the `v2` branch, `docs/v2/WS5-lora.md` (not on master). Results: `eval/v2/results/*-v2-ws5-lora-contenders*.md`.

| file | what | made by |
|---|---|---|
| `authored/pNN.jsonl` | ~55 hand-written messages per persona, with compact labels (6 scored fields + switch tech / beginner) | Claude, in session, no API |
| `train.jsonl`, `val.jsonl` | the kept rows, split 90/10 per persona (fixed seed), each with the full production-schema target | `scripts/v2/ws5/build-dataset.ts` |
| `overlap-report.md` | leakage check against all 120 TEST + DEV rows (frozen rows named by id only) | same |
| `spot-check.md` | 30 random rows for Jayson's review; rejected ids go in `rejected.json`. **Reviewed 6 Dec: all 30 OK**, none rejected | same |
| `system-prompt.txt` | the ONE system prompt for every Qwen contender, in training and at test time | `scripts/v2/ws5/export-prompt.ts` |
| `training/<run>-*.json/png` | loss log, loss curve, run summary (time, VRAM, settings, adapter sha256) | `ml/ws5/train_lora.ipynb` |
| `predictions/<label>-test.jsonl` | each model's raw reply, time and token counts on the 48 TEST search rows | `scripts/v2/ws5/run-ollama.ts` (local), `scripts/v2/ws5/run-openai.ts` (gpt-4.1-mini, PAID) |

## Rules

1. **TEST never enters training.** Training data is written from `personas.json` and the WS0 label rules only. `tests/v2/ws5-leakage.test.ts` re-checks in CI that no training row is an exact or near copy (word Jaccard ≥ 0.5 or character-3-gram Jaccard ≥ 0.6) of any TEST or DEV row. The notebook never loads the messy set; TEST is read only by the TypeScript scripts that score it.
2. **Same scorer as WS0.** `scripts/v2/ws5/lib/intent-score.ts` copies the scorecard's field mapping; `scripts/v2/ws5/keyword-score.ts` gives the same numbers as `scripts/v2/scorecard.ts` on the same commit (checked 6 Dec on `v2` head and on `2bbfe78`: 86.8%).
3. **Same prompt and template everywhere.** `system-prompt.txt` + `ml/ws5/Modelfile.template` (Qwen3.5's chat template, thinking off), identical in training and in Ollama.
4. **No numbers by hand.** Re-run the scripts; results files are never overwritten.

## Reproduce (Windows, RTX 3070, all free)

```bash
npx tsx --tsconfig tsconfig.json scripts/v2/ws5/build-dataset.ts     # data, overlap check, spot check
npx tsx --tsconfig tsconfig.json scripts/v2/ws5/export-prompt.ts     # system prompt
# training: venv in C:\ml\sharkeys-ws5 (torch cu128 + unsloth); run ml/ws5/train_lora.ipynb (~16 min)
# export:   python llama.cpp/convert_hf_to_gguf.py <merged dir> --outtype q8_0 --outfile <name>.gguf
#           ml/ws5/make-ollama-models.sh <ollama-name> <file.gguf>
npx tsx --tsconfig tsconfig.json scripts/v2/ws5/run-ollama.ts --model <ollama-name> --label <label>
npx tsx --tsconfig tsconfig.json scripts/v2/ws5/score-contenders.ts --contender "<name>=<label>" ...
```

Large files (venv, model cache, checkpoints, adapter, GGUFs) live in `C:\ml\sharkeys-ws5\`, outside OneDrive and git.
