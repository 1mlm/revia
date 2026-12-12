# REVIA: lost and found for Morocco

*What's lost in Morocco finds its way home.* CSC 4307 Agile Software Engineering · Al Akhawayn University · team **The VibeCoders**.

## What it does

REVIA is a private, map-based lost and found app for Morocco, piloted at AUI and on ONCF train stations.

- **Snap & Seal:** a finder photographs an item. The AI describes it and seals two private details that only the owner would know. The item is never shown publicly.
- **Trace:** the owner reports a loss by voice note (Darija, French, Arabic or English) or by text, with their city, trip route or a map pin. The **matching agent** searches the REVIA Points along that route. It widens the search to the region on day 3 and to all of Morocco on day 7.
- **Prove it:** a strong match (score of 0.80 or more) is unlocked only when the claimant describes the sealed details. The AI grader must match 2 of 2.
- **Chat and handover:** masked, moderated chat, then a handover with a one-time code or QR that staff scan. Payment stays in escrow until that scan.

| Member | Role |
|---|---|
| *(name)* | Platform, data & security (tech lead) |
| *(name)* | AI engineer |
| *(name)* | Matching agent & maps |
| *(name)* | Handover, payments & trust |
| *(name)* | Frontend, UX & quality |

**Links:** hosted app *(URL)* · status board *(URL)/status* · Figma prototype *(URL)* · pipeline *(GitHub Actions URL)*

## Run it locally

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev            # first run creates .env, the database and the reference data
```

Then open http://localhost:3000. To turn on photo analysis, voice notes and Prove it, add a free `GEMINI_API_KEY` from Google AI Studio to `.env` (`AI_PROVIDER=gemini` is the default) and restart. See [AI provider](#ai-provider-free-tier-demo-data-only) below. The staff and admin invite codes are in `.env` (`STAFF_INVITE_CODE`, `ADMIN_INVITE_CODE`).

The database starts with real reference data only: 30 cities, 18 ONCF stations and 6 REVIA Points. It contains no items and no users. Without an AI key the AI endpoints answer `503 AI_NOT_CONFIGURED`. They never return made-up output.

## AI provider: free tier, demo data only

We use **Google Gemini's free tier** (`AI_PROVIDER=gemini`). One model reads photos and audio and returns JSON, and `gemini-embedding-001` produces the embeddings. Set `GEMINI_MODEL` to the exact id of a Flash or Flash-Lite model that **Google AI Studio lists as free for your project**. Model names change often, and free limits are shown per project in AI Studio rather than published. The default is `gemini-3.5-flash-lite`.

> **Demo data only.** On the free tier, Google may use the inputs to improve its products, and human reviewers may read them. That conflicts with REVIA's privacy promise for real users. In this deployment, upload **only test items and test voice notes**: never real ID cards, real people's belongings or anyone's personal details. `DEMO_MODE=1` shows a banner saying so. A real launch would use a paid tier, where inputs are not used this way.

How the app copes with a free tier:
- **Retries:** a 429 or 503 from the provider is retried up to `AI_MAX_RETRIES` times (default 3). The wait follows the provider's retry hint, or doubles each time. A 429 caused by a used-up daily quota is not retried.
- **"AI busy" is not an outage:** when the provider is still rate-limited after the retries, the API answers `429 AI_BUSY`. Like `AI_NOT_CONFIGURED`, that answer is left out of the error-rate KPI.
- **Daily cap:** each AI-backed action counts toward `AI_DAILY_LIMIT_PER_USER` (default 40 per user per day) and `AI_DAILY_LIMIT_TOTAL` (default 600 for the whole app). The counts are stored in the database, so graders clicking around the public link cannot spend the whole quota.
- **AI is optional:** when the AI is busy, capped or missing, staff and finders can type item details and sealed details by hand. Owners can file a loss report by choosing the category, colour and brand themselves, and matching still runs on those fields. Chat moderation falls back to its rule layer. Prove it waits for the AI and never auto-passes.

## Tests and eval

| | Command | What it checks | Needs |
|---|---|---|---|
| Unit tests | `npm test` | 36 tests, each on one deterministic function: fees and splits, match scores, widening levels, distances, ONCF routing, chat moderation rules, code checks, upload checks, the Gemini schema converter, provider choice, retry backoff, the daily-cap day key and the KPI exclusions | nothing |
| Eval | `npm run eval` | **PROVE-01** run 5 times. Each run puts six claimants to the agent: the real owner in mixed English, in Darija only and in French (all must pass), plus an impostor, a guesser and someone who knows only 1 of the 2 details (all must fail). Prints `N / 5` and writes `evals/results/latest.md` | an AI key |

A run of the eval passes only if all six of that run's decisions are correct. Calls are spaced by `EVAL_PAUSE_MS` (default 4.5 s) to stay under free-tier per-minute limits. A call that still fails marks that run as failed, with the reason, and the eval carries on, so the 5 runs are always reported. The eval reports a score and does not fail the build when the score is low. The score goes to the status board.

## The pipeline

| Workflow | When it runs | What it does |
|---|---|---|
| `ci.yml` · **CI/CD** | every push and pull request | `npm ci` → typecheck → unit tests (a test report is attached to the run) → `next build`. On `main`, if all of that passes, the **deploy** job triggers the Render deploy hook. It then waits until `/api/health` reports the new commit. Until the hook and `APP_URL` are set, the deploy job is skipped with a notice instead of failing. |
| `eval.yml` · **Eval (5 runs)** | manually (Actions → Eval (5 runs) → Run workflow). A weekly schedule is in the file but commented out, to save free quota. | runs PROVE-01 × 5 with the real AI provider, writes the table to the run summary, uploads the results and posts them to the status board |
| `daily-jobs.yml` | every day | calls `/api/cron`, which re-runs matching for every searching report (day 3 and day 7 widening), releases courier escrows after 48 h, and deletes expired live locations and old metrics |

There are no keys in the code. Everything is set in **GitHub → Settings → Secrets and variables → Actions**:
- secrets: `RENDER_DEPLOY_HOOK_URL`, `GEMINI_API_KEY`, `METRICS_TOKEN`, `CRON_SECRET` (and `OPENAI_API_KEY` only if you switch to OpenAI)
- variables: `APP_URL`, `AI_PROVIDER` (= `gemini`), `GEMINI_MODEL` (the free model id from AI Studio)

Setup steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Monitoring: two KPIs

The board is public at **`/status`**. It needs no login and shows aggregates only.

| KPI | What it measures | What would worry us |
|---|---|---|
| **API error rate** (technical, last 24 h) | the share of API requests that end in a server error (HTTP 5xx), logged by every API route. Expected "AI unavailable" answers (`AI_BUSY`, `AI_LIMIT`, `AI_NOT_CONFIGURED`) are not counted | above **2%** (more than 1 request in 50) |
| **Prove it eval pass rate** (agent) | out of 5 runs of PROVE-01, how many times the agent got all six claimants right: it unlocked the item for the real owner in three languages and refused the impostor, the guesser and the half-knower | below **4 / 5**, because one wrong unlock hands an item to the wrong person |

`/api/health` returns the database and AI status and the deployed commit. You can point UptimeRobot or Better Stack at it.

## Project structure

```
src/app/            pages (Next.js App Router) and src/app/api/* route handlers
src/lib/ai/         OpenAI / Gemini provider layer: vision, speech-to-text, JSON outputs, embeddings
src/lib/matching.ts matching agent (scores, thresholds, widening)
src/lib/geo.ts      distances, ONCF rail routing, OSRM road routes, place names
src/lib/handover.ts escrow state machine, codes, release, Karma, payouts
src/lib/metrics.ts  request logging and the two KPIs
src/db/             Drizzle schema · drizzle/ migrations · data/morocco.json reference data
tests/unit/         unit tests (Vitest) · evals/ the 5-run eval
.github/workflows/  CI/CD, eval, daily jobs · render.yaml hosting blueprint
docs/               DEPLOY.md (setup), TESTING.md (notes for graders)
```

### Rules the code enforces
- No public list or map of found items. Claimants see "Candidate A" and scores only until Prove it passes.
- Sealed details are kept server-side. Only staff at the custody point and admins can read them.
- ID cards, passports and bank cards are free, never shown, and routed to the authorities.
- An item marked as stolen costs 0 MAD, pays the finder nothing and gets an anti-fraud flag. Three failed proofs flag the account.
- A person must scan the owner's one-time code before any release. Live location is kept only during the 30-minute window.

## What is still simulated

| Part | Status |
|---|---|
| Payments / escrow | sandbox provider: no real money moves until a payment institution licensed by Bank Al-Maghrib is connected (`paymentProvider` in `src/lib/handover.ts`) |
| Courier and transfer prices | formula estimates (`src/lib/fees.ts`) |
| Point opening hours | assumptions for the pilot; admins can edit them |
| Maps, routes, Safe Spot places | live OpenStreetMap, OSRM and Overpass; if those can't be reached, the app shows an approximate straight line |
