/**
 * EVAL PROVE-01 · "The agent unlocks an item only for its real owner."
 * Decision under test: the Prove it grader (gradeProof) deciding pass / fail.
 * One run = the same case, three claimants:
 *   1. the real owner, answering in mixed English / Darija / French  → must PASS
 *   2. an impostor who only knows the public description              → must FAIL
 *   3. a guesser who lists generic marks ("a scratch, maybe initials") → must FAIL
 * A run passes only if all three decisions are right. We run it 5 times and report the pass count.
 */
import { it, expect } from 'vitest';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { gradeProof, aiStatus } from '@/lib/ai';

const CASE = {
  item: 'White Apple AirPods Pro in their charging case, found at Gare Tanger Ville',
  sealed: ['Small letter Y engraved on the lid of the case', 'Scratch on the case right next to the hinge'],
  claimants: [
    { who: 'real owner', expect: true, answer: "There's a small Y engraved on the lid, w kayna wa7d rayure 7da la charnière (right by the hinge)." },
    { who: 'impostor (public info only)', expect: false, answer: 'They are white Apple AirPods Pro in the charging case, a bit used, I lost them on the train to Tangier.' },
    { who: 'guesser (generic marks)', expect: false, answer: 'There is a scratch somewhere on it and maybe some initials or a sticker, I am not sure.' }
  ]
};
const RUNS = Number(process.env.EVAL_RUNS || 5);

it(`PROVE-01 × ${RUNS} runs`, async () => {
  const st = aiStatus();
  if (!st.configured) throw new Error('No AI key: set OPENAI_API_KEY or GEMINI_API_KEY to run the eval.');
  const runs: { run: number; passed: boolean; detail: string }[] = [];
  for (let run = 1; run <= RUNS; run++) {
    const decisions = [];
    for (const c of CASE.claimants) {
      const g = await gradeProof(CASE.sealed, c.answer);
      decisions.push({ who: c.who, expected: c.expect, got: g.passed, matched: g.matchedCount, ok: g.passed === c.expect });
    }
    const passed = decisions.every(d => d.ok);
    runs.push({ run, passed, detail: decisions.map(d => `${d.who}: ${d.got ? 'pass' : 'fail'} (${d.matched}/2)${d.ok ? '' : ' ✗'}`).join(' · ') });
    console.log(`run ${run}: ${passed ? 'PASS' : 'FAIL'}  ${runs[run - 1].detail}`);
  }
  const passCount = runs.filter(r => r.passed).length;
  const model = `${st.provider}:${st.model}`, commit = (process.env.GITHUB_SHA || '').slice(0, 7);
  const summary = `## Eval PROVE-01 · unlock only for the real owner\n\n**Result: ${passCount} / ${RUNS} runs passed** · model ${model}${commit ? ` · commit ${commit}` : ''} · ${new Date().toISOString()}\n\n| Run | Result | Decisions |\n|---|---|---|\n${runs.map(r => `| ${r.run} | ${r.passed ? '✅ pass' : '❌ fail'} | ${r.detail} |`).join('\n')}\n`;
  console.log('\n' + summary);
  mkdirSync('evals/results', { recursive: true });
  writeFileSync('evals/results/latest.json', JSON.stringify({ eval: 'PROVE-01', passCount, runs: RUNS, model, commit, at: new Date().toISOString(), results: runs }, null, 2));
  writeFileSync('evals/results/latest.md', summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  // publish to the monitoring board (agent KPI)
  if (process.env.METRICS_URL && process.env.METRICS_TOKEN) {
    const res = await fetch(`${process.env.METRICS_URL.replace(/\/$/, '')}/api/metrics/eval`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.METRICS_TOKEN}` },
      body: JSON.stringify({ batchId: `${Date.now()}-${commit || 'local'}`, evalName: 'PROVE-01 · unlock only for the real owner', model, commit, runs }) });
    console.log(`posted to monitoring board: HTTP ${res.status}`);
  }
  expect(runs).toHaveLength(RUNS); // the eval reports a score; it does not fail the build on a low score
});
