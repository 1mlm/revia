// Vercel "Ignored Build Step": deploy a commit only after GitHub Actions has tested it.
// Exit 1 = go on with the build, exit 0 = skip this deployment (Vercel's convention).
// Only main is deployed. The build command also runs the unit tests, so if GitHub cannot be reached
// the build still stops on a failing test.
const ref = process.env.VERCEL_GIT_COMMIT_REF, sha = process.env.VERCEL_GIT_COMMIT_SHA;
const repo = `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`;
const CHECK = 'Typecheck, unit tests, build';
if (ref !== 'main') { console.log(`Skipping ${ref}: only main is deployed.`); process.exit(0); }
if (!sha) { console.log('No commit SHA, building (tests run in the build).'); process.exit(1); }
const url = `https://api.github.com/repos/${repo}/commits/${sha}/check-runs?check_name=${encodeURIComponent(CHECK)}`;
for (let i = 0; i < 48; i++) {
  try {
    const r = await fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'revia-deploy-gate' } });
    if (!r.ok) { console.log(`GitHub answered ${r.status}; building, the build runs the unit tests itself.`); process.exit(1); }
    const run = (await r.json()).check_runs?.[0];
    if (run?.status === 'completed') {
      if (run.conclusion === 'success') { console.log(`CI passed for ${sha.slice(0, 7)}: deploying.`); process.exit(1); }
      console.log(`CI ${run.conclusion} for ${sha.slice(0, 7)}: not deploying.`); process.exit(0);
    }
    console.log(`Waiting for CI on ${sha.slice(0, 7)} (${run ? run.status : 'not started'})…`);
  } catch (e) { console.log(`Could not reach GitHub (${e.message}); building, the build runs the unit tests itself.`); process.exit(1); }
  await new Promise(r => setTimeout(r, 15000));
}
console.log('CI did not finish within 12 minutes: not deploying.'); process.exit(0);
