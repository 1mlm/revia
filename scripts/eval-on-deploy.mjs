// Runs eval MATCH-01 during a production build on Vercel, where the AI key already lives, and stores the 5 runs
// for the status board. Runs only while the board has no MATCH-01 result, so it does not spend the free quota
// on every deploy. A failure here never blocks the deploy.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@libsql/client';

async function main() {
  if (process.env.VERCEL_ENV !== 'production') return;
  if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) return console.log('[eval] no AI key, skipped');
  const client = createClient({ url: process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL, authToken: process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN });
  const have = await client.execute("SELECT count(*) n FROM eval_runs WHERE eval_name LIKE 'MATCH-01%'");
  if (Number(have.rows[0].n) > 0) return console.log('[eval] MATCH-01 already on the board, skipped');
  execSync('npx vitest run -c vitest.eval.config.ts', { stdio: 'inherit', env: { ...process.env, GITHUB_SHA: process.env.VERCEL_GIT_COMMIT_SHA || '' } });
  const out = JSON.parse(readFileSync('evals/results/latest.json', 'utf8'));
  console.log(`[eval] RESULT_JSON ${JSON.stringify(out)}`);
  if (out.results.every(r => r.detail.startsWith('error:'))) return console.log('[eval] every run errored, nothing stored');
  const batchId = `${Date.now()}-${out.commit}`, at = Date.now();
  await client.batch(out.results.map(r => ({ sql: 'INSERT INTO eval_runs (batch_id,eval_name,run,passed,detail,model,"commit",at) VALUES (?,?,?,?,?,?,?,?)',
    args: [batchId, 'MATCH-01 · notify only when confident', r.run, r.passed ? 1 : 0, r.detail, out.model, out.commit, at] })), 'write');
  console.log(`[eval] stored ${out.passCount} / ${out.runs} on the board`);
}
main().catch(e => console.log(`[eval] skipped: ${e.message}`));
