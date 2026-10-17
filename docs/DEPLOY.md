# Deploying REVIA (free tiers)

You end up with: **GitHub** (code and pipeline) → **Render** (hosted app) + **Turso** (database) + **Cloudflare R2** (photos and voice notes). Set aside about 45 minutes, once.

## 1. Repository
1. Create a **public** GitHub repository and push this folder:
   `git remote add origin https://github.com/<you>/revia.git && git push -u origin main`
2. Open **Actions** and check that the CI/CD run is green. The deploy job is skipped until step 5 is done.

## 2. Database: Turso (libSQL, works with the code as it is)
1. Sign up at turso.tech and create a database named `revia`.
2. Copy the database URL (`libsql://revia-<you>.turso.io`) and create an auth token.
3. The app runs its migrations and loads the reference data by itself on every start (`prestart`).

## 3. File storage: Cloudflare R2 (S3-compatible, private)
1. In Cloudflare, go to **R2 → Create bucket** and name it `revia-uploads`. Leave public access **off**.
2. Go to **R2 → Manage API tokens** and create a token with Object Read & Write on that bucket.
3. Note the endpoint `https://<account-id>.r2.cloudflarestorage.com`, the access key ID and the secret.

## 4. Hosting: Render
1. In Render, go to **New → Blueprint** and pick the repository. Render reads `render.yaml`.
2. Fill in the environment variables:
   - `DATABASE_URL` and `DATABASE_AUTH_TOKEN` from Turso
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` from R2
   - `OPENAI_API_KEY`
   - `STAFF_INVITE_CODE`, `ADMIN_INVITE_CODE`, `METRICS_TOKEN` and `CRON_SECRET`: long random strings
   - `CONTACT_EMAIL`
3. In the service settings, copy the **Deploy Hook** URL. **Auto-Deploy** must stay **off**, so that only a green pipeline deploys.
4. Open `https://<service>.onrender.com/api/health`. It should show `"ok":true`.

Render's free tier sleeps after about 15 minutes without traffic, and the first request then takes about a minute. Open the app once before a demo.

## 5. Pipeline secrets
In **GitHub → Settings → Secrets and variables → Actions**, add:
- **Secrets:** `RENDER_DEPLOY_HOOK_URL`, `OPENAI_API_KEY`, `METRICS_TOKEN` (same value as on Render), `CRON_SECRET` (same value as on Render)
- **Variables:** `APP_URL` = `https://<service>.onrender.com`

Push to `main`. The pipeline tests, builds, deploys and waits for the new commit to show on `/api/health`.

## 6. Eval and status board
1. Open **Actions → Eval (5 runs) → Run workflow**. The run summary shows the 5-run table. That page is the eval link for Canvas.
2. Open `https://<service>.onrender.com/status`. The agent KPI now shows the result, and the error rate fills in as people use the app.
3. Optional: add a free UptimeRobot monitor on `/api/health`.

## Before submitting
Open every link (app, `/status`, repository, pipeline run, eval run, Figma) in a **private window**. If something asks you to log in there, the graders will hit the same wall.
