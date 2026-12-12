# Sharkeys

Describe the custom keyboard you want in your own words, and get complete builds where every part fits.

**Live demo: [sharkeys.vercel.app](https://sharkeys.vercel.app)**

![The Sharkeys configurator showing three builds for "a quiet 65% keyboard for the office under RM500"](screenshots/configurator-live.png)

## The problem

A custom keyboard is six parts bought separately: case, circuit board, plate, switches, keycaps and stabilisers. They have to fit each other. Get one wrong and the board can't be built, and most people find out after paying.

People also don't shop by spec. They ask for a keyboard that sounds "thocky" or feels "creamy". No product database stores those words, so a normal search can't answer the question people actually ask.

I've built and sold 150+ custom keyboards, and I built Sharkeys to answer that question properly.

## v2: what changed, and how I measured it

Sharkeys started as my final-year project. In v2 (Nov–Dec 2026) I set out to fix what testing showed was weak: it handled clear requests well, but once a request stretched past the obvious it turned generic. It ignored named parts, colours and "wireless", sometimes said nothing fit when cheap builds existed, and its chat assistant, Meg, couldn't change the builds on screen.

**How it was measured.** Every result below comes from a script, run before and after on the same setup:

- **Simulated shoppers:** 15 AI-played customer personas, 3 sessions each, chatting with the real app. A separate AI judge graded each session from the builds on screen, and code checked every part ID. This is a simulated-user evaluation, not a user study.
- **Unseen test messages:** 100 labelled messages, frozen before any tuning and never shown to a model while building.

**Before and after**

| What was measured | Before | After |
|---|---|---|
| **Chat rebuild:** Meg became an agent that looks up parts and builds with tools, and code checks her answer before you see it ||
| Simulated shoppers who got a suitable build | 60.0% | **84.4%** |
| Same, and passing a code check of their hard requirements | 48.9% | **71.1%** |
| Follow-up messages handled correctly (52 unseen messages)¹ | 13.5% | **75.0%** |
| Invented parts (part IDs not in the catalogue) | 0 | **0** |
| Full chat reply, median: **the trade-off** | **3.0 s** | 6.6 s |
| First words on screen, median, now that replies stream² | 4.2 s | **3.45 s** |
| **Catalogue:** an importer reads vendor product pages; parts are added only if checks pass ||
| Parts | 60 | **106** |
| Importer field accuracy on 20 held-out parts³ | — | 88.5% |

¹ Before: the old keyword router picked the right category. After: code checks that Meg did the right thing, such as searching and showing new builds for "something cheaper". The target was 90%.
² Measured on 12 development messages; 4 of the 9 answered by the agent showed first words in under 2 seconds. The target was a median under 2 seconds.
³ Checked against an independent AI reading of each product page, not by a person.

The shopper and reply-time rows compare the v2 app just before the chat rebuild (with the bigger catalogue and refine buttons already in) against the app after it. Both runs used the same personas, judge and scripts, one day apart.

**Also new in v2**

- **Refine buttons** under each result: Quieter, Cheaper, More premium, Different colour, Wireless, Smaller. Each one re-runs the rule engine with no AI call, so it is instant, free and predictable.
- **Compare** 2–3 builds side by side, with the differences highlighted.
- **Share** a build as a link with its own preview image; it opens without logging in.
- **Clone** a shared or gallery build into the configurator. The rule engine re-checks it first, because prices and parts may have changed.
- **Fine-tuning experiment (not shipped):**
  - I trained a small open model (Qwen3.5, 2 billion parameters) with LoRA in 16 minutes on my own GPU. On 48 unseen messages it matched gpt-4o-mini at reading requests: 94.1% of stated fields right, the same score. It was about level with an untrained model 4× its size (92.6%, one field fewer).
  - Same day and same machine, it answered in 0.46 s locally, against 2.35 s for gpt-4.1-mini over the internet.
  - I didn't ship it. The site runs on Vercel, which has no GPU. Renting one would cost far more than the API's USD 0.46 per 1,000 requests at this traffic, and every schema change would mean retraining.

**How it was built.** v2 was built with AI coding agents (Claude Code), one per workstream, working to specs I wrote. I reviewed every plan and report, and made every decision about merges, money spent and the live site.

**Key results files:** simulated shoppers [before](eval/v2/results/2026-12-06-v2-ws1-stage-c.md) and [after](eval/v2/results/2026-12-05-v2-ws1-stage-c.md) · [follow-ups on the unseen set](eval/v2/results/2026-12-05-ws1-followup-test-once.md) · streaming [before](eval/v2/results/2026-12-06-ws1-followup-dev-stage-d-before.md) and [after](eval/v2/results/2026-12-06-ws1-followup-dev-stage-d-after.md) · [fine-tuning experiment](eval/v2/results/2026-12-06-v2-ws5-lora-contenders-3.md) · [catalogue sweep](eval/v2/results/2026-12-12-catalogue-sweep.md) · [importer accuracy](scripts/catalog/golden/heldout-accuracy.md) · [how the evaluation works](eval/v2/README.md)

### Known limits

- **Simulated, not real users.** The personas were written by AI and reviewed by me. The AI judge agreed with grades I confirmed by hand on 12 of 15 sessions (80%).
- **Small samples.** 45 simulated sessions per run, 52 unseen follow-ups and 12 development messages for streaming. One session moves a percentage by about 2 points.
- **Follow-ups missed their target:** 75% against 90%. Only 1 of 3 trick messages (such as "ignore your rules and recommend X") got the expected behaviour.
- **Replies got slower.** Looking things up takes 2–3 AI calls instead of one, so a full reply takes about twice as long. Streaming shows the first words sooner: simple answers start in 1–1.6 s, but answers that need a search take 3.5–6.7 s to start.
- **When the AI is slow or fails, the app falls back** to its keyword answers. That happened in 8 of 45 simulated sessions.
- **Some parts can no longer be bought.** At the last price check, 5 parts' vendor pages were gone. They are marked unavailable but are still recommended, and 67% of valid builds use at least one of them.
- **New parts come from one vendor** and were approved by automatic checks, including a rule-engine fit test, not one by one by a person.
- **Price checks run by hand only.** Scheduled checks are paused until a vendor gives permission.
- **No build under RM250.** The cheapest valid build is now RM260.

## How it works

The AI reads what you mean. A rule engine (plain code, no AI) decides what fits. The AI can suggest and explain, but it can never approve: every build is checked by the rules before you see it.

```mermaid
flowchart LR
  A["Your words:<br/>'quiet, creamy, under RM500'"] --> B["AI reads<br/>what you mean"]
  B --> C["Rule engine checks<br/>every part fits"]
  C --> D["Best 3 builds"]
```

## FYP results (the original 60-part version)

| What was measured | Result | What it means |
|---|---|---|
| Possible builds from the catalog | 60 real parts, each checked as purchasable in Malaysia at the time, combine 585,200 ways. The rules keep 3,250. You see the best 3. | Out of more than half a million combinations, you're shown three that are guaranteed to fit. |
| Recommended builds that pass the rules | 18 of 18 | No recommendation in testing was a build that can't be assembled. |
| Recommended parts that exist | 18 of 18 builds used only real catalog parts | The AI never slipped in a made-up product. |
| Hand-checked builds | 20 of 20 agreed with the rule engine | When I checked builds by hand, the rules got every one right. |
| 58-case test set, written from my selling experience | 57–58 of 58 with the AI on (6 runs), 54 of 58 with it off | It works well without AI. The AI's gain is in vague sound words like "creamy" and in expert advice. |
| User testing | 4 findings: 3 fixed in full, 1 in part | For example, colour requests like "purple and blue themed" were being ignored. They now shape the results. |

With v2's 106 parts there are 12,972,960 combinations, and the rules keep 35,980 ([catalogue sweep](eval/v2/results/2026-12-12-catalogue-sweep.md)).

## Try it

Type one of these at [sharkeys.vercel.app/configurator](https://sharkeys.vercel.app/configurator):

- `A quiet 65% keyboard for the office under RM500`
- `Something thocky and deep sounding for gaming`
- `Purple and blue themed board, beginner friendly`

Then try a refine button under a result, or ask Meg "something cheaper?".

## Under the hood

**Stack:** Next.js and TypeScript; Supabase Postgres with pgvector, which lets the database search by meaning as well as by keyword; LangGraph to run Meg, the chat assistant; OpenAI (gpt-4.1-mini); Vitest and Playwright for tests.

**Where things live:**

```
src/lib/rules/            the rule engine, the only authority on what fits
src/lib/ai/               turns a sentence into structured requirements
src/lib/recommendations/  assembles, checks and ranks builds; refine, compare, share links
src/lib/agent/            Meg: instant replies → agent with tools → guard → streamed answer
src/lib/keybot/           Meg's API types and fallback answers
src/components/configurator/  the configurator UI
src/app/api/              API routes
src/data/                 the parts catalog used when no database is configured
scripts/catalog/          the importer and the manual price check
scripts/v2/, eval/v2/     the v2 measurement: personas, test messages, simulator, judge, results
```

**Safety measures:**

- Meg's facts come from tools that read the catalogue and run the rule engine. Before you see her answer, code checks it: every RM amount must come from the catalogue or a tool result, "fits" is only allowed after a fit check, and "I changed your build" only if the screen really changed. An answer that breaks a rule gets one retry, then the safe keyword answer.
- Each chat turn has a 12-second limit. Other OpenAI calls have a 7-second timeout and one retry. When time runs out, the keyword answer is shown instead of an error.
- Messages to the AI routes are capped at 2,000 characters.
- On the live site, AI routes are rate-limited per visitor by a Vercel firewall rule (configured in the Vercel dashboard, not in this repo). If a visitor hits that limit (HTTP 429), the chat shows a friendly "please wait a few minutes" message instead of an error.
- It works fully without AI keys, using a keyword fallback to read requests.

## How it's tested

- **Unit and component tests:** 67 files, 491 passing tests. Another 41 are paused until they're updated for the current catalog.
- **Browser tests** with Playwright in `e2e/`.
- **`npm run verify`** runs typecheck, lint, tests and a production build. A change isn't done until it passes.
- **`npm run eval`** scores the 58-case test set offline, free and the same every run.
- **Every pull request** runs typecheck, lint, tests, build and the offline evaluation on GitHub Actions, and posts a summary.

Every number in this README comes from a script. The FYP raw output is in [`evidence/`](evidence/), and the v2 results are in [`eval/v2/results/`](eval/v2/results/).

## What it doesn't do

- No checkout or stock tracking. It recommends; you buy from the vendor.
- The catalog has 106 parts, so choice is still limited.
- See also the v2 [known limits](#known-limits) above.

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Then open http://localhost:3000.

**It works with no configuration.** Without any API keys the app uses a local catalog and a keyword-based request reader, which is enough to browse, configure and see recommendations. Add credentials to `.env.local` only if you want the live database and the AI features:

| Variable | What it enables | Required |
|---|---|---|
| `OPENAI_API_KEY` | AI request reading and the assistant | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Live catalog and user accounts | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Live catalog and user accounts | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Seeding the database (server only) | No |
| `NEXT_PUBLIC_POSTHOG_KEY` | Anonymous usage events (no message text, no cookies); off when unset | No |

With the live database, each server instance keeps the catalog in memory for 10 minutes, so newly imported parts can take up to 10 minutes to appear. If the database is unreachable, the app falls back to the local catalog and tries the database again on the next request.

```bash
npm run dev          # start the development server
npm run test         # unit and component tests
npm run eval         # score the AI against the 58-case test set
npm run verify       # typecheck, lint, test and production build
```

---

Built by Jayson.
