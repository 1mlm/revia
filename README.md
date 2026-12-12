# REVIA: lost and found for Morocco

*What's lost in Morocco finds its way home.* CSC 4307 Agile Software Engineering · Al Akhawayn University · team **The VibeCoders**.

## Demo accounts

The hosted app runs in demo mode with made-up data already loaded. On the [sign-in page](https://revia-aui.vercel.app/login), tap an account under **Try a demo account**, or type the username and password.

**Password for all of them:** `revia-demo-2026`

| Username | Who | What you find there |
|---|---|---|
| `revia.owner` | Mehdi, lost things | reports searching, waiting for proof, verified, paid (with a handover code) and returned |
| `revia.finder` | Salma, found things | 14 logged items, chat messages, karma |
| `revia.staff` | Point staff, AUI Campus Security | items to check in, sealed details, one handover to release |
| `revia.venue` | ONCF venue manager | station dashboard: custody, returns, revenue |

**Things to try**

- **Prove it** (as owner): open report `LR-DEMO-WALLET` and describe *a green sticker with a white cedar tree, and a small gold snap on the card pocket*. `LR-DEMO-EARBUDS` is a second one: *a green stripe and a small green dot under it*.
- **Release an item** (as staff): *Point desk*, type the code `482913`.

Accounts are reset on every deploy. There is no demo admin account on a public link. Please use test items only.

## What it does

REVIA is a private, map-based lost and found app for Morocco, piloted at AUI and on ONCF train stations.

- **Snap & Seal:** a finder photographs an item. The AI describes it and seals two private details that only the owner would know. The item is never shown publicly.
- **Trace:** the owner reports a loss by voice note (Darija, French, Arabic or English) or by text, with their city, trip route or a map pin. The **matching agent** searches the REVIA Points along that route. It widens the search to the region on day 3 and to all of Morocco on day 7.
- **Prove it:** a strong match (score of 0.80 or more) is unlocked only when the claimant describes the sealed details. The AI grader must match 2 of 2.
- **Chat and handover:** masked, moderated chat, then a handover with a one-time code or QR that staff scan. Payment stays in escrow until that scan.

| Member | Name |
|---|---|
| 1 | Mohammed Malik Lahlou |
| 2 | Imane Chnigar |
| 3 | Youssef Bourmaya |
| 4 | Aicha Labyad |
| 5 | Walid ElAdli |
| 6 | Ahmed Al hilal |

## Submission links

| # | Link | Where it comes from |
|---|---|---|
| 1 | Figma prototype: https://www.figma.com/design/0ShKjWwSO0mxmlE8mpduYz | Figma → Share → "Anyone with the link can view" |
| 2 | Public repository: https://github.com/1mlm/revia | GitHub |
| 3 | Hosted app: https://revia-aui.vercel.app | Vercel (production, deployed by the pipeline) |
| 4 | Latest green pipeline run: https://github.com/1mlm/revia/actions/workflows/ci.yml?query=branch%3Amain | Actions → CI/CD → latest run on `main` → "Unit tests" report (41 tests) |
| 5 | 5-run eval result: [evals/results/latest.md](evals/results/latest.md) and https://revia-aui.vercel.app/status | the 5 runs with every decision, and the pass count on the board |
| 6 | Monitoring board: https://revia-aui.vercel.app/status | public, no login needed |
| 7 | Notes for testing | [docs/TESTING.md](docs/TESTING.md): test accounts, sample inputs, scenarios |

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
| Unit tests | `npm test` | 41 tests. 39 each check one deterministic function: fees and splits, match scores, widening levels, distances, ONCF routing, chat moderation rules, code checks, upload checks, the Gemini schema converter, provider choice, retry backoff, the daily-cap day key, the KPI exclusions and the pay-after-check-in rule. 2 more load the demo data and check the matching agent agrees with it | nothing |
| Eval | `npm run eval` | **MATCH-01** run 5 times: criterion 1 of card 5 ("notify only when confident") from our *Evals for our agent stories* deliverable, on its typical test case. The report is read by the real AI, then scored against three found items. A run passes only if the real item scores at least 0.80 and leads the next best by at least 0.10. Prints `N / 5` and writes `evals/results/latest.md`. Known gap: the current scorer does not yet enforce that 0.10 lead when notifying, and does not yet meet the deliverable's edge and don't-know cases | an AI key |

```bash
npm test                                   # 41 tests (also run in CI on every push)
GEMINI_API_KEY=<GEMINI_API_KEY> GEMINI_MODEL=<free-model-id> npm run eval   # MATCH-01 × 5
```

The eval prints one line per run with the score of each candidate, then `Result: N / 5 runs passed`, and writes the same table to `evals/results/latest.md`. Report the number exactly as printed. An AI call that fails marks that run as failed, with the reason, and the eval carries on. The eval reports a score and does not fail the build when the score is low. The score goes to the status board.

## The pipeline

| Where | When it runs | What it does |
|---|---|---|
| `ci.yml` · **CI/CD** (GitHub Actions) | every push and pull request | `npm ci` → typecheck → 41 tests (a JUnit report is attached to the run) → `next build`. On `main`, the **deploy** job then waits until the production app's `/api/health` reports this commit, so the run turns green only once the new version is live. |
| **Vercel** (Git integration) | every push to `main` | Before building, Vercel's Ignored Build Step ([scripts/vercel-wait-for-ci.mjs](scripts/vercel-wait-for-ci.mjs)) waits for this commit's **Typecheck, unit tests, build** check on GitHub and **skips the deploy unless it passed**. The build itself runs `npm test`, applies the database migrations, then `next build`, and Vercel promotes it to production. No manual step. |
| `eval.yml` · **Eval (5 runs)** (GitHub Actions) | manually (Actions → Eval (5 runs) → Run workflow) | runs MATCH-01 × 5 against the real Gemini model, writes the table to the run summary, commits and uploads the results and posts them to the status board. It authenticates to the board with GitHub's OIDC token, so no board secret is stored. |
| Vercel Cron (`vercel.json`) | every day 03:41 UTC | calls `/api/cron`: re-runs matching for every searching report (day 3 and day 7 widening), releases courier escrows after 48 h, deletes expired live locations and old metrics |

There are no keys in the code or in the repository. Runtime secrets (`GEMINI_API_KEY`, `SESSION_SECRET`, invite codes, `CRON_SECRET`, and the Turso URL and token set by the Vercel Marketplace integration) live in **Vercel → Project → Environment Variables**. GitHub needs a single secret, `GEMINI_API_KEY`, and only for the eval workflow.

Setup steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

## Monitoring: two KPIs

The board is public at **`/status`**. It needs no login and shows aggregates only.

| KPI | What it measures | What would worry us |
|---|---|---|
| **API error rate** (technical, last 24 h) | the share of API requests that end in a server error (HTTP 5xx), logged by every API route. Expected "AI unavailable" answers (`AI_BUSY`, `AI_LIMIT`, `AI_NOT_CONFIGURED`) are not counted | above **2%** (more than 1 request in 50) |
| **Match notification eval pass rate** (agent) | out of 5 runs of MATCH-01, how many times the matching agent scored the real item at least 0.80 with a lead of at least 0.10 over the next best candidate | below **4 / 5**, because a missed match leaves the owner waiting and a wrong one sends them after someone else's item |

`/api/health` returns the database and AI status and the deployed commit; the pipeline uses it to confirm each deploy.

**Hosting:** Vercel (Hobby, region `cdg1` Paris) with a Turso database (free Starter plan, `dub1` Ireland) connected through the Vercel Marketplace. With `STORAGE_DRIVER=db`, photos (resized in the browser to ≤1600 px) and voice notes are stored in Turso too, so no extra storage account is needed. Vercel does not sleep, so there is no cold start for graders.

## Project structure

```
src/app/            pages (Next.js 16 App Router) and src/app/api/* route handlers
shadcn/             UI primitives and theme, taken from malik-kit
src/lib/ai/         OpenAI / Gemini provider layer: vision, speech-to-text, JSON outputs, embeddings
src/lib/matching.ts matching agent (scores, thresholds, widening)
src/lib/geo.ts      distances, ONCF rail routing, OSRM road routes, place names
src/lib/handover.ts escrow state machine, codes, release, Karma, payouts
src/lib/metrics.ts  request logging and the two KPIs
src/db/             Drizzle schema · drizzle/ migrations · data/morocco.json reference data
tests/unit/         unit tests (Vitest) · evals/ the 5-run eval
.github/workflows/  CI/CD and eval · vercel.json deploy gate, build command, daily cron
docs/               DEPLOY.md (setup), TESTING.md (notes for graders)
```

### Rules the code enforces
- No public list or map of found items. Claimants see "Candidate A" and scores only until Prove it passes.
- Sealed details are kept server-side. Only staff at the custody point and admins can read them.
- ID cards, passports and bank cards are free, never shown, and routed to the authorities.
- An item marked as stolen costs 0 MAD, pays the finder nothing and gets an anti-fraud flag. Three failed proofs flag the account.
- A person must scan the owner's one-time code before any release. Live location is kept only during the 30-minute window.

## Before submitting on Canvas

- [ ] Team names filled in above, and the Figma link set to "Anyone with the link can view"
- [ ] The latest CI/CD run on `main` is green and its "Unit tests" report shows 41 passed
- [ ] The eval was run on GitHub with the real Gemini key, and the score is copied **exactly as reported** (even if it is below 4 / 5)
- [ ] `/status` shows both KPIs, and `/api/health` shows `"ok":true` and the latest commit
- [ ] The demo accounts listed above sign in on the hosted app, and their password is in the Canvas notes
- [ ] No keys or passwords in the code: `git grep -nE "AIza[0-9A-Za-z_-]{30}|sk-[A-Za-z0-9_-]{20}|eyJhbGci"` returns nothing (Google keys, OpenAI keys, tokens such as Turso’s)
- [ ] **Every link opened in a private / incognito window**: Figma, repository, hosted app, pipeline run, eval run, status board. If it asks you to log in there, the graders will hit the same wall.
- [ ] The hosted app opened once shortly before grading (the free host sleeps when idle)

## What is still simulated

| Part | Status |
|---|---|
| Payments / escrow | sandbox provider: no real money moves until a payment institution licensed by Bank Al-Maghrib is connected (`paymentProvider` in `src/lib/handover.ts`) |
| Courier and transfer prices | formula estimates (`src/lib/fees.ts`) |
| Point opening hours | assumptions for the pilot; admins can edit them |
| Maps, routes, Safe Spot places | live OpenStreetMap, OSRM and Overpass; if those can't be reached, the app shows an approximate straight line |
