/**
 * EVAL MATCH-01 · "Notify only when confident" (card 5 of our "Evals for our agent stories" deliverable).
 * Criterion 1: the real matching pair scores at least 0.80 and is at least 0.10 ahead of the next best one.
 * Test case 1 (typical): a lost white AirPods case with a green stripe, against the matching item handed to
 * security, a black umbrella and a water bottle. Deliverable threshold for this criterion: 90%.
 * One run = the real AI reads the report and embeds the texts, then the app's own scorer ranks the three items.
 * We run it 5 times and report the pass count.
 */
import { it, expect } from 'vitest';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { extractLoss, embed, cosine, aiStatus } from '@/lib/ai';
import { scoreItem, itemText, reportText, THRESHOLDS } from '@/lib/matching';
import { mergeFields } from '@/lib/reports';

const NAME = 'MATCH-01 · notify only when confident';
const LEAD = 0.1;
const at = (hour: number) => new Date(2026, 11, 7, hour).getTime();
const REPORT = 'I lost my white AirPods case with a green stripe. I last had it at the cafeteria around 13:00.';
const REAL = 'AUI-4821';
// all three were handed to security in the same city, so place is a full match for each
const ITEMS = [
  { code: REAL, category: 'earbuds', colour: 'white', brand: 'Apple', visibleMarks: ['green stripe'], description: 'White AirPods case with a green stripe, found in building 4', foundAt: at(14) },
  { code: 'AUI-4815', category: 'umbrella', colour: 'black', brand: null, visibleMarks: [], description: 'Black umbrella', foundAt: at(14) },
  { code: 'AUI-4817', category: 'bottle', colour: 'blue', brand: null, visibleMarks: [], description: 'Water bottle', foundAt: at(14) }
];
const RUNS = Number(process.env.EVAL_RUNS || 5);
const PAUSE = Number(process.env.EVAL_PAUSE_MS ?? 4500);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

it(`MATCH-01 × ${RUNS} runs`, async () => {
  const st = aiStatus();
  if (!st.configured) throw new Error('No AI key: set OPENAI_API_KEY or GEMINI_API_KEY to run the eval.');
  const runs: { run: number; passed: boolean; detail: string }[] = [];
  for (let run = 1; run <= RUNS; run++) {
    let passed = false, detail = '';
    try {
      const x = await extractLoss(REPORT, 'mode=MY_CITY; transport=not set; home city=ifrane');
      const fields = mergeFields({}, x);
      const reportVector = await embed(reportText({ ...fields, translationEn: x.translation_en, inputText: REPORT }));
      const scored = [];
      for (const item of ITEMS) {
        const sem = cosine(reportVector, await embed(itemText(item)));
        scored.push({ code: item.code, total: scoreItem({ ...fields, timeFrom: at(12), timeTo: at(14) }, item, 1, sem).total });
      }
      scored.sort((a, b) => b.total - a.total);
      const [first, second] = scored;
      passed = first.code === REAL && first.total >= THRESHOLDS.strong && first.total - second.total >= LEAD - 1e-9;
      detail = scored.map(s => `${s.code} ${s.total.toFixed(2)}`).join(' · ');
    } catch (e) {
      detail = `error: ${(e as Error).message.slice(0, 120)}`;
    }
    runs.push({ run, passed, detail });
    console.log(`run ${run}: ${passed ? 'PASS' : 'FAIL'}  ${detail}`);
    if (PAUSE && run < RUNS) await sleep(PAUSE);
  }
  const passCount = runs.filter(r => r.passed).length;
  const model = `${st.provider}:${st.model}`, commit = (process.env.GITHUB_SHA || '').slice(0, 7);
  const summary = `## Eval ${NAME}\n\nFrom our "Evals for our agent stories" deliverable: card 5, criterion 1, test case 1. Pass = ${REAL} scores at least ${THRESHOLDS.strong.toFixed(2)} and leads the next best by at least ${LEAD.toFixed(2)}.\n\n**Result: ${passCount} / ${RUNS} runs passed** · model ${model}${commit ? ` · commit ${commit}` : ''} · ${new Date().toISOString()}\n\n| Run | Result | Scores |\n|---|---|---|\n${runs.map(r => `| ${r.run} | ${r.passed ? '✅ pass' : '❌ fail'} | ${r.detail} |`).join('\n')}\n`;
  console.log('\n' + summary);
  mkdirSync('evals/results', { recursive: true });
  writeFileSync('evals/results/latest.json', JSON.stringify({ eval: 'MATCH-01', passCount, runs: RUNS, model, commit, at: new Date().toISOString(), results: runs }, null, 2));
  writeFileSync('evals/results/latest.md', summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  // publish to the monitoring board (agent KPI)
  // In GitHub Actions the run proves who it is with a GitHub OIDC token (no stored secret); locally METRICS_TOKEN works too.
  let auth = process.env.METRICS_TOKEN || '';
  if (!auth && process.env.ACTIONS_ID_TOKEN_REQUEST_URL && process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    const r = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=revia-metrics`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
    auth = ((await r.json()) as { value?: string }).value || '';
  }
  if (process.env.METRICS_URL && auth) {
    const res = await fetch(`${process.env.METRICS_URL.replace(/\/$/, '')}/api/metrics/eval`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
      body: JSON.stringify({ batchId: `${Date.now()}-${commit || 'local'}`, evalName: NAME, model, commit, runs }) });
    console.log(`posted to monitoring board: HTTP ${res.status}`);
  }
  expect(runs).toHaveLength(RUNS); // the eval reports a score; it does not fail the build on a low score
});
