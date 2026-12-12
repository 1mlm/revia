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

Then open http://localhost:3000. To turn on photo analysis, voice notes and Prove it, add `OPENAI_API_KEY` (or `GEMINI_API_KEY` with `AI_PROVIDER=gemini`) to `.env` and restart. The staff and admin invite codes are in `.env` (`STAFF_INVITE_CODE`, `ADMIN_INVITE_CODE`).

The database starts with real reference data only: 30 cities, 18 ONCF stations and 6 REVIA Points. It contains no items and no users. Without an AI key the AI endpoints answer `503 AI_NOT_CONFIGURED`. They never return made-up output.

## Tests and eval

| | Command | What it checks | Needs |
|---|---|---|---|
| Unit tests | `npm test` | 27 tests, each on one deterministic function: fees and splits, match scores, widening levels, distances, ONCF routing, chat moderation rules, code checks, upload checks | nothing |
| Eval | `npm run eval` | **PROVE-01** run 5 times: the agent unlocks the item for the real owner, and refuses an impostor and a guesser. Prints `N / 5` and writes `evals/results/latest.md` | an AI key |

A run of the eval passes only if all three of that run's decisions are correct. The eval reports a score and does not fail the build when the score is low. The score goes to the status board.

## The pipeline

| Workflow | When it runs | What it does |
|---|---|---|
| `ci.yml` · **CI/CD** | every push and pull request | `npm ci` → typecheck → unit tests (a test report is attached to the run) → `next build`. On `main`, if all of that passes, the **deploy** job triggers the Render deploy hook. It then waits until `/api/health` reports the new commit. |
| `eval.yml` · **Eval (5 runs)** | manually (Run workflow), and every Monday | runs PROVE-01 × 5 with the real AI provider, writes the table to the run summary, uploads the results and posts them to the status board |
| `daily-jobs.yml` | every day | calls `/api/cron`, which re-runs matching for every searching report (day 3 and day 7 widening), releases courier escrows after 48 h, and deletes expired live locations and old metrics |

There are no keys in the code. Everything is set in **GitHub → Settings → Secrets and variables → Actions**:
- secrets: `RENDER_DEPLOY_HOOK_URL`, `OPENAI_API_KEY`, `METRICS_TOKEN`, `CRON_SECRET`
- variables: `APP_URL`

Setup steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Monitoring: two KPIs

The board is public at **`/status`**. It needs no login and shows aggregates only.

| KPI | What it measures | What would worry us |
|---|---|---|
| **API error rate** (technical, last 24 h) | the share of API requests that end in a server error (HTTP 5xx), logged by every API route | above **2%** (more than 1 request in 50) |
| **Prove it eval pass rate** (agent) | out of 5 runs of PROVE-01, how many times the agent unlocked the item for the real owner and refused both the impostor and the guesser | below **4 / 5**, because one wrong unlock hands an item to the wrong person |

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
