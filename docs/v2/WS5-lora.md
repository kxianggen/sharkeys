# WS5 — LoRA fine-tuning experiment (side track)

## Paste this to start (Claude Code for the data and scoring scripts; Google Colab for training; branch `v2-ws5-lora`)

> You're working on Sharkeys v2, workstream WS5. Read `docs/v2/00-plan.md` and `docs/v2/WS5-lora.md`. Start in plan mode and wait for my approval. The WS0 TEST set must never appear in the training data; prove it with an overlap check. Write the Colab notebook with plain-English comments on every cell. When you finish, fill in "Report back", then walk me through the Learn card in plain words.

## Why

In the FYP Q&A you were asked whether you fine-tuned the model. The goal here is to understand when fine-tuning is worth it, and to answer with a measured result. It won't be shipped to production.

## The question

Can a small open model, fine-tuned with LoRA, do Sharkeys' intent extraction (turning a message into the structured requirements JSON) as well as gpt-4.1-mini? And at what speed and cost?

**Four contenders:**
1. The keyword baseline (already exists)
2. gpt-4.1-mini with the current prompt
3. A small Qwen model with no fine-tuning (prompt only)
4. The same Qwen model plus a LoRA adapter

**Metrics, all on the frozen WS0 TEST set:**
- valid-JSON rate
- field accuracy (per field and overall)
- latency
- cost per 1,000 requests (API price vs. GPU time)
- training time

## Subtasks

1. **Training data (distillation).**
   - Generate 600–1,000 new messages from the persona pack, using a different random seed and new phrasings.
   - Check none overlap with TEST, for both exact and near-duplicate matches.
   - A bigger "teacher" model (gpt-4.1) labels them in the exact JSON schema, and zod validates the labels.
   - Jayson spot-checks 40, and bad ones are dropped.
2. **Split:** 90% for training, 10% for validation.
3. **Colab notebook with Unsloth.**
   - Load a small Qwen model. Start at about 2B, and try 4B if there's time.
   - Add a LoRA adapter and train for 1–3 epochs on the free T4 GPU.
   - Save only the adapter, to Google Drive.
   - Claude writes the notebook; Jayson runs it.
4. **Evaluate all four contenders** with the same scorer (reuse the WS0 scorer; export TEST into the notebook).
5. **Results.** A table plus one paragraph that makes a decision: "Would I ship this? Why or why not?" Cover cost, accuracy, hosting and maintenance.
6. **Stretch:** run the adapter locally with Ollama and plug it into Sharkeys behind a feature flag, for a demo.

## Watch-outs

- **Leakage is the biggest risk.** If TEST examples are in the training data, the results mean nothing.
- **Free Colab sessions disconnect,** so save checkpoints to Drive.
- **Use the same chat template at inference as in training.** Unsloth's docs list a mismatch as the most common reason a model performs worse after export.
- **Tiny models often break JSON,** so measure the valid-JSON rate separately.
- **Don't over-train.** Watch the validation loss: if it starts rising, stop.

## Needs approval

Any paid GPU (for example Colab Pro); the teacher labelling. Labelling 600–1,000 messages with gpt-4.1 will probably need an OpenAI top-up, so estimate the cost and ask first. A cheaper fallback is to label with gpt-4.1-mini and spot-check more.

## Learn card

**Flow:** personas → new messages → big model labels them → check for overlap with TEST → train a LoRA adapter on Colab → score all four contenders on TEST → decide.

- **Prompting vs. RAG vs. fine-tuning:** prompting changes the instructions; RAG changes what the model can look up; fine-tuning changes the model itself.
- **LoRA:** instead of changing all of a model's billions of numbers, you train a small add-on (a few million numbers) that sits beside the model. It's cheap, the file is small, and you can swap it in and out.
- **Distillation:** a big model teaches a small one by labelling examples for it.
- **Overfitting:** the model memorises its training examples and fails on new ones. Validation loss is how you catch it.
- **When fine-tuning is worth it:** one narrow task, high volume, where cost or speed matters and better prompting can't fix the output format.

**Interview questions to practise:**
- "Did you fine-tune?" Answer with: "Yes, as an experiment: [numbers]. I decided X because Y."
- "What's LoRA, in one sentence?"
- "How did you avoid cheating?"

**What actually happened (filled in 6 Dec 2026):** personas → Claude wrote 825 new messages and their labels in-session (no API; budget USD 0) → overlap check against TEST and DEV dropped 23 → Jayson spot-checked 30, all OK → LoRA trained **locally on the RTX 3070** (not Colab) in 16 min → five contenders scored on the 48 TEST search rows → decision: a tie, not shipped.

**Answers, with the real numbers:**
- *"Did you fine-tune?"* "Yes, as an experiment. A 2-billion-parameter Qwen model with a LoRA adapter, trained in 16 minutes on my own GPU, matched gpt-4o-mini on intent extraction: 94.1% of stated fields on a frozen 48-message test set, the same score. It answered in about 0.46 s instead of ~1.6 s, and it costs nothing per call. I didn't ship it: at my traffic the API costs cents, and hosting a GPU around the clock, plus retraining whenever the schema changes, costs more than it saves."
- *"What's LoRA?"* "You freeze the big model and train a small add-on beside each layer. Here that was 16.8 million numbers, 0.75% of the model, in a 67 MB file you can switch on or off."
- *"How did you avoid cheating?"* "The 100 test messages were frozen by hash before I started, and the training notebook never loads them. A CI test proves no training message is a copy or near-copy of a test message: it compares word overlap and 3-letter-chunk overlap, and it dropped 23 close calls. I chose the settings on a separate validation set and scored the test set once per model at the end."
- *Why the untrained model was worse:* it filled in fields the customer never mentioned on 33% of them. Training mostly taught it restraint: that rate fell to 1.4%, and "every field right" rose from 12.5% to 87.5% of rows.
- *Validation loss:* it fell from 0.043 to 0.004 and flattened without turning up, so there was no overfitting. It is far lower than anything on TEST, though, because I wrote both the training and the validation messages. Only the independent TEST set tells you how the model does on new text.

## Report back (session fills this in)

_6 Dec 2026 · branch `v2-ws5-lora` · budget used: **USD 0** (no OpenAI calls) · everything ran locally on Windows, RTX 3070 8 GB / 16 GB RAM._

### (a) Results: five contenders, 48 TEST search rows

Source: `eval/v2/results/2026-12-06-v2-ws5-lora-contenders-2.md`, generated by `scripts/v2/ws5/score-contenders.ts` with the WS0 scoring rules. The first file of the day (`…-contenders.md`) is the same run without the 9B column; it is kept because results files are never overwritten.

| metric | Keyword | gpt-4o-mini (cited) | Qwen3.5-2B prompt only | **Qwen3.5-2B + LoRA** | Qwen3.5-9B (Q4) prompt only |
|---|---|---|---|---|---|
| **accuracy on stated fields** (68) | 86.8% | 94.1% | 86.8% | **94.1%** | 92.6% |
| layout / budget / sound | 87.5 / 94.4 / 80.0 | 100 / 100 / 100 | 81.3 / 94.4 / 80.0 | 87.5 / 100 / 90.0 | 93.8 / 100 / 90.0 |
| colour / useCase / connection | 100 / 63.6 / 100 | 100 / 63.6 / 100 | 75.0 / 90.9 / 100 | 100 / 90.9 / 100 | 100 / 72.7 / 100 |
| field filled that the message didn't state | 1.4% | 2.7% | **33.2%** | 1.4% | 3.2% |
| all 288 fields, including unstated | 95.8% | 96.5% | 71.5% | **97.6%** | 95.8% |
| rows with every field right (48) | 79.2% | 81.3% | 12.5% | **87.5%** | 75.0% |
| valid JSON / passes the production zod schema | — | 100% / 100% (forced by the API) | 100% / 97.9% | 100% / 100% | 100% / 100% |
| reply time p50 / p95 | <1 ms | ~1,596 / 2,220 ms* | 1,136 / 1,396 ms | **464 / 539 ms** | 2,370 / 2,986 ms |
| cost per 1,000 requests | 0 | ~USD 0.16 (gpt-4.1-mini ~0.44) | ~USD 0.008 electricity | ~USD 0.003 electricity | ~USD 0.016 electricity |
| training time | — | — | — | 16.2 min | — |

**How to read it:**
- **It's a tie with gpt-4o-mini, not a win.** The two models score the same on stated fields, 64 of 68. On "every field right" the difference is 42 against 39 rows of 48, which is within noise on an exam this small.
- **The gpt-4o-mini numbers are cited, not re-run.** They come from `eval/v2/results/2026-11-27-v2-ws0-foundation.md` (WS0 code, raw message), because the budget was USD 0. The TEST rows are unchanged, frozen by hash, and the keyword baseline reproduced 86.8% today on both `2bbfe78` and `v2` head. The brief's gpt-4.1-mini was **not measured**.
- **\*The gpt reply time is the FYP benchmark** (`evidence/figures-manifest.md` F22: n=20, macOS, live API, including the network). It is not a same-run measurement.
- **The local reply times are one request at a time** on the RTX 3070, at temperature 0, with the model already loaded. All local runs were on the same machine, the same day, with the same script.
- **API cost** uses about 832 input and 64 output tokens per request (counted with the Qwen tokenizer, so it's an estimate) at list prices.
- **Local cost** is electricity only (220 W at USD 0.11/kWh). It does not include the GPU itself or a server to host it.
- **The two model sizes use different quantisation.** The 2B models are 8-bit (Q8_0, both converted the same way from Hugging Face weights). The 9B is 4-bit (Unsloth's Q4_K_M), so that it fits in 8 GB. It does fit: 5.3 GB, 100% on the GPU.

### (b) Dataset and overlap check

- **Authoring:** 825 messages, written by Claude in this session, about 55 per persona from `eval/v2/personas.json`. There were no API calls. This replaces the brief's "gpt-4.1 teacher", so the "teacher" in this distillation is Claude.
- **Labels:** each message has the 6 scored fields (plus switch technology and beginner flag) under the WS0 label rules. Code expands them into the full production schema (`scripts/v2/ws5/lib/training-row.ts`), and zod validates every target.
- **Overlap check** against all 120 TEST and DEV rows (`eval/v2/ws5/overlap-report.md`):
  - **0 exact matches.**
  - **23 near-duplicates dropped.** All were close to TEST rows, with word Jaccard ≥ 0.5 or character-3-gram Jaccard ≥ 0.6.
  - The closest pair kept scores 0.51 against the 0.6 limit.
  - `tests/v2/ws5-leakage.test.ts` re-runs the check in CI.
- **Kept:** 802 rows, split 90/10 per persona with a fixed seed: **723 train, 79 val**.
- **Spot check:** Jayson reviewed 30 random rows (`eval/v2/ws5/spot-check.md`) and passed **all 30**. None were dropped.
- **Disclosure:**
  - Early in the session, a broken filter showed me the text of 2 TEST rows (m001, m002). Neither was used as a model; the overlap check covers them.
  - Apart from that, I never read TEST or DEV message text. TEST is read only by the TypeScript scoring scripts, never by the training notebook.

### (c) Training: time and settings

`ml/ws5/train_lora.ipynb` (plain-English comment on every cell); summary in `eval/v2/ws5/training/qwen35-2b-lora-run.json`; loss curve `…-loss.png`.

| setting | value |
|---|---|
| Base model | `unsloth/Qwen3.5-2B` (a vision-language model; only the language side is trained) |
| Precision | bf16 LoRA (not 4-bit), Unsloth 2026.12.3, native Windows, PyTorch 2.11 cu128 |
| LoRA | rank 16, alpha 16, dropout 0, on attention and MLP: **16.8 M trainable numbers (0.75%)**, adapter 67 MB (sha256 recorded) |
| Training | learning rate 2e-4, linear schedule, 10 warm-up steps, AdamW 8-bit, 8 examples per update, 3 epochs = 273 steps |
| Loss | measured only on the JSON answer; thinking off |
| Validation | checked every 20 steps; best checkpoint kept; early-stop patience 3 (it never triggered) |
| **Training time** | **16.2 min**, peak GPU memory 5.23 GB |
| Validation loss | 0.043 → **0.0044**, flat at the end, no rise |
| On the 79 val rows | 100% valid JSON, 99.2% of fields right |
| Export | merged → GGUF Q8_0 (llama.cpp converter) → Ollama with a hand-written template identical to training (`ml/ws5/Modelfile.template`). Checked on 10 val rows: Ollama gave the notebook's answers (valid JSON 10/10, identical answer 9/10) |

### (d) Decision: would I ship this?

**No, not now. But the experiment answers the Q&A question with real numbers.**
- **Accuracy:** a 2B model with a 67 MB LoRA adapter matched gpt-4o-mini on intent extraction (94.1% of stated fields, a tie on 48 rows). It also answered about 3× faster on a desktop GPU.
- **Cost:** the API costs about USD 0.16 per 1,000 requests, which is cents a month at Sharkeys' traffic.
- **Hosting:** the live site runs on Vercel, which can't run a GPU model. Shipping the small model means renting a GPU server around the clock and keeping it patched and monitored. That costs far more than it would save.
- **Maintenance:** the adapter learned my label conventions and today's schema. Every schema change (a new colour, a connection field) means new training data, retraining, re-export and re-scoring, where with gpt you would just edit the prompt.
- **Speed:** intent extraction isn't the slow part of a Sharkeys reply. The Keybot reply is, so a 1-second gain here barely changes what the user feels.
- **When I'd revisit it:** if traffic grew enough that API cost mattered, if requests had to stay on our own hardware (privacy, offline use), or if prompting couldn't fix the output format. Those are the conditions where fine-tuning pays off.
- **What the result teaches:** most of the gain came from teaching the small model restraint and our label conventions, not new knowledge. Fine-tuning the 2B also beat a 4× larger model that wasn't fine-tuned (Qwen3.5-9B: 92.6%, 5× slower).

### (e) Known limits

1. **useCase: the production prompt and the WS0 labels disagree. Follow-up for Meg's prompt (WS1 area), as a request to HQ.**
   - The production "structured" intent prompt (`src/lib/ai/prompts.ts`, rule 1) maps typing, coding and programming to `"office"`.
   - The WS0 labels keep `typing` and `programming` as separate values, and the schema has both.
   - So gpt-4o-mini (and the keyword baseline) score 63.6% on useCase, while the LoRA model learned the label rules from its training data and scores 90.9%. Part of that gap is the conflict, not skill.
   - The untrained Qwen models (90.9% and 72.7%) follow the prompt less closely.
   - Suggested fix: change rule 1 so typing → `"typing"` and coding/programming → `"programming"`, then re-measure with `scripts/v2/scorecard.ts --llm-intent`, which is a paid run. Not done here, because `src/lib/ai/` belongs to WS1.
2. **Small exam.** 48 search rows and 68 stated fields, with 5–18 per field. One row is about 2 points of "every field right".
3. **gpt-4o-mini is cited, not re-run, and gpt-4.1-mini was not measured** (budget USD 0). The gpt reply time is from the FYP benchmark, not a same-machine run.
4. **Only one author wrote the training data:** Claude, who also wrote the WS0 messy set. Training and TEST share that author's style, even though the overlap check found no copies. Real-customer messages could score lower.
5. **The comparison is uneven by design:** the local models get the JSON keys in the prompt, and gpt gets them through structured output.
6. **The stretch goal (feature-flagged local demo) was not built.** It would touch `src/lib/ai/` (WS1's area).

### (f) Open questions for HQ

1. Should the useCase prompt conflict (limit 1) go on WS1's list, with one paid `--llm-intent` re-measure (about USD 0.05) after the fix?
2. Do you want a same-day gpt-4.1-mini column (48 rows, about USD 0.02) before the README "v2" section, so its intent number isn't only cited?
3. The local files: about 24 GB in `C:\ml\sharkeys-ws5\`, made up of the venv 5.5 GB, model cache 4.3 GB, merged model 4.5 GB, GGUFs 9.8 GB and checkpoints 0.2 GB. On top of that, Ollama keeps its own ~10 GB copy of the 3 models. Keep them for an interview demo, or delete them?
