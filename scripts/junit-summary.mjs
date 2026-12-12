// Writes the unit test results (JUnit XML from Vitest) as a table in the GitHub Actions run summary.
import { readFileSync, appendFileSync } from 'node:fs';
const xml = readFileSync(process.argv[2] || 'test-results.xml', 'utf8');
const cases = [...xml.matchAll(/<testcase[^>]*classname="([^"]*)"[^>]*name="([^"]*)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)]
  .map(m => ({ file: m[1], name: m[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<'), failed: /<failure|<error/.test(m[4] || '') }));
const passed = cases.filter(c => !c.failed).length;
const md = `## Unit tests: ${passed} / ${cases.length} passed\n\n| | Test | File |\n|---|---|---|\n${cases.map(c => `| ${c.failed ? '❌' : '✅'} | ${c.name} | \`${c.file}\` |`).join('\n')}\n`;
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md); else console.log(md);
// A notice annotation shows on the run page even to visitors who are not signed in to GitHub (logs and summaries do not).
const byFile = Object.entries(cases.reduce((a, c) => ((a[c.file] = a[c.file] || [0, 0]), a[c.file][0] += c.failed ? 0 : 1, a[c.file][1]++, a), {}))
  .map(([f, [p, t]]) => `${f.replace(/^tests\/unit\//, '')} ${p}/${t}`).join(' · ');
console.log(`::notice title=Unit tests: ${passed} / ${cases.length} passed::${byFile}`);
if (passed !== cases.length) process.exit(1);
