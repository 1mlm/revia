# Deploying REVIA (free tiers)

You end up with: **GitHub** (code and pipeline) → **Render** (hosted app) + **Turso** (database) + **Cloudflare R2** (photos and voice notes) + **Gemini free tier** (AI). Set aside about an hour, once. Some of these sign-ups may ask for a card even on a free plan: check when you sign up.

## 1. Repository
1. Create a **public** GitHub repository and push this folder:
   `git remote add origin https://github.com/<you>/revia.git && git push -u origin main`
2. Open **Actions** and check that the CI/CD run is green. The deploy job is skipped until step 5 is done.

## 2. AI: Gemini free tier
1. Go to aistudio.google.com, sign in with a Google account, open **Get API key** and create a key (for a new project).
2. In AI Studio, open the **rate limits / usage** view for that project. Note which Flash and Flash-Lite models are free and their per-minute and per-day limits. Google shows these per project and does not publish them as fixed numbers.
3. Copy the exact id of one free model (for example a `gemini-…-flash-lite`). That is your `GEMINI_MODEL`. Check that `gemini-embedding-001` is also listed as free.
4. Test it locally first: put `GEMINI_API_KEY` and `GEMINI_MODEL` in `.env`, then run `npm run dev` and log one item with a photo.
5. **Demo data only:** free-tier inputs may be used by Google and read by human reviewers. Upload test items only.

## 3. Database: Turso (libSQL, works with the code as it is)
1. Sign up at turso.tech and create a database named `revia`.
2. Copy the database URL (`libsql://revia-<you>.turso.io`) and create an auth token.
3. The app runs its migrations and loads the reference data by itself on every start (`prestart`).

## 4. File storage: Cloudflare R2 (S3-compatible, private)
1. In Cloudflare, go to **R2 → Create bucket** and name it `revia-uploads`. Leave public access **off**.
2. Go to **R2 → Manage API tokens** and create a token with Object Read & Write on that bucket.
3. Note the endpoint `https://<account-id>.r2.cloudflarestorage.com`, the access key ID and the secret.

## 5. Hosting: Render
1. In Render, go to **New → Blueprint** and pick the repository. Render reads `render.yaml`.
2. Fill in the environment variables:
   - `DATABASE_URL` and `DATABASE_AUTH_TOKEN` from Turso
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` from R2
   - `GEMINI_API_KEY`. `AI_PROVIDER=gemini` is preset. Check that `GEMINI_MODEL` is the free model id from step 2 and change it if needed. Leave `OPENAI_API_KEY` empty.
   - `DEMO_MODE=1` (preset) shows the "demo data only" banner. `AI_DAILY_LIMIT_PER_USER` and `AI_DAILY_LIMIT_TOTAL` cap AI use. Lower them if your free daily quota is small.
   - `STAFF_INVITE_CODE`, `ADMIN_INVITE_CODE`, `METRICS_TOKEN` and `CRON_SECRET`: long random strings
   - `CONTACT_EMAIL`
3. In the service settings, copy the **Deploy Hook** URL. **Auto-Deploy** must stay **off**, so that only a green pipeline deploys.
4. Open `https://<service>.onrender.com/api/health`. It should show `"ok":true`.

Render's free tier sleeps after about 15 minutes without traffic, and the first request then takes about a minute. Open the app once before a demo.

## 6. Pipeline secrets
In **GitHub → Settings → Secrets and variables → Actions**, add:
- **Secrets:** `RENDER_DEPLOY_HOOK_URL`, `GEMINI_API_KEY`, `METRICS_TOKEN` (same value as on Render), `CRON_SECRET` (same value as on Render)
- **Variables:** `APP_URL` = `https://<service>.onrender.com`, `AI_PROVIDER` = `gemini`, `GEMINI_MODEL` = the same model id as on Render

Before these exist, CI still runs and stays green: the deploy job is skipped with a notice, and the daily job does nothing.

Push to `main`. The pipeline tests, builds, deploys and waits for the new commit to show on `/api/health`.

## 7. Eval and status board
1. Open **Actions → Eval (5 runs) → Run workflow**. It makes 30 grading calls about 4.5 s apart, so it takes about 3 minutes. The run summary shows the 5-run table, and that page is the eval link for Canvas. If runs fail with "AI busy", raise the `EVAL_PAUSE_MS` variable (for example to `8000`) and run it again. Don't run the eval right before your demo: it uses about 30 requests of the free quota.
2. Open `https://<service>.onrender.com/status`. The agent KPI now shows the result, and the error rate fills in as people use the app.
3. Optional: add a free UptimeRobot monitor on `/api/health`.

## Before submitting
Open every link (app, `/status`, repository, pipeline run, eval run, Figma) in a **private window**. If something asks you to log in there, the graders will hit the same wall.
