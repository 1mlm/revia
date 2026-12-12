# Deploying REVIA (free tiers)

**GitHub** (code, CI) → **Vercel** (hosting, deploy gate, daily cron) + **Turso** (database and uploaded files, via the Vercel Marketplace) + **Google AI Studio** (Gemini free tier).

## How a change reaches production

1. Push to a branch and open a pull request. **CI/CD** runs typecheck, 39 unit tests and the build.
2. Merge to `main`. CI/CD runs again on the merge commit.
3. Vercel receives the push. Its Ignored Build Step (`scripts/vercel-wait-for-ci.mjs`) polls GitHub for this commit's **Typecheck, unit tests, build** check and only lets the build start if it passed. A failed or missing check skips the deploy.
4. The Vercel build runs `npm test`, the database migrations (`scripts/ensure-db.mjs`, idempotent) and `next build`, then promotes the deployment to production.
5. The **deploy** job of CI/CD waits until `https://revia-aui.vercel.app/api/health` reports the new commit.

## Environment variables

Never commit values. Runtime values are set in **Vercel → revia → Settings → Environment Variables**:

| Variable | Notes |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | set by the Turso Marketplace integration (`DATABASE_URL` / `DATABASE_AUTH_TOKEN` also work) |
| `STORAGE_DRIVER` | `db`: photos and voice notes in Turso |
| `AI_PROVIDER`, `GEMINI_MODEL`, `GEMINI_EMBED_MODEL` | `gemini`, `gemini-3.5-flash-lite`, `gemini-embedding-001` |
| `GEMINI_API_KEY` | from AI Studio (sensitive) |
| `SESSION_SECRET`, `STAFF_INVITE_CODE`, `ADMIN_INVITE_CODE` | long random values (sensitive) |
| `CRON_SECRET` | Vercel Cron sends it to `/api/cron` automatically |
| `DEMO_MODE` | `1`: shows the "demo data only" banner |
| `AI_DAILY_LIMIT_PER_USER`, `AI_DAILY_LIMIT_TOTAL` | 40 / 600, below the free quota |

GitHub → Settings → Secrets and variables → Actions needs only:
- secret `GEMINI_API_KEY`, for the eval workflow
- optional variable `APP_URL` (defaults to `https://revia-aui.vercel.app`)

The eval workflow posts to the status board with a GitHub OIDC token (`permissions: id-token: write`); the app accepts tokens issued for the `1mlm/revia` repository (`PIPELINE_REPOSITORY` overrides it).

## Setting it up from scratch

1. Create a public GitHub repository and push.
2. Vercel → New Project, without Git yet. Region `cdg1`, Node 22. Add the variables above.
3. Vercel Marketplace → **Turso Cloud** → Starter (free) → create a database and connect it to the project (Production and Preview).
4. Project → Settings → Git → connect the repository. `vercel.json` sets the gate, the build command and the cron.
5. Push to `main`. The first deploy creates the tables and loads the reference data.
6. Add the `GEMINI_API_KEY` secret in GitHub, then run **Actions → Eval (5 runs)**.

> **Demo data only.** On Gemini's free tier, Google may use inputs to improve its products and human reviewers may read them. Upload only test items and test voice notes.
