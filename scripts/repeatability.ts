import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadAdapter } from '../src/adapter-schema';
import { assertBundledStore, storeModes } from '../src/fixture-scope';
import { writeRunReport } from '../src/report';
import { chromium, runScenario, summarizeRuns, type Execution } from '../src/runner';
import { scenarios } from '../src/scenarios';
import { expectedCounts, expectedVerdict, startStore, stopStore } from './store-process';

const begin = '<!-- ricochet-repeat:begin -->';
const end = '<!-- ricochet-repeat:end -->';
const attempts = 10;

async function main() {
  const source = await loadAdapter('adapters/store-checkout.json');
  assertBundledStore(source);
  const stamp = new Date().toISOString();
  const reportsDir = join('reports', `repeat-${stamp.replace(/[:.]/g, '-')}`);
  const evidence: { mode: string; scenario: string; runs: Execution[] }[] = [];
  let unexpected = false;
  const browser = await chromium.launch();
  try {
    for (const mode of storeModes) {
      const store = await startStore(mode);
      try {
        for (const scenario of scenarios) {
          const runs: Execution[] = [];
          for (let i = 0; i < attempts; i++) {
            const run = await runScenario(browser, source, scenario, { reportsDir });
            await writeRunReport(run, reportsDir);
            runs.push(run);
            console.log(`${mode} ${scenario} ${i + 1}/${attempts}: ${run.verdict} (${run.observed ?? '—'}) ${run.runId}`);
            if (run.verdict !== expectedVerdict(mode, scenario) || run.observed !== expectedCounts[mode][scenario]) {
              unexpected = true;
            }
          }
          evidence.push({ mode, scenario, runs });
        }
      } finally {
        await stopStore(store);
      }
    }
  } finally {
    await browser.close();
  }
  const rows = evidence.map(({ mode, scenario, runs }) => {
    const { verdict, counts } = summarizeRuns(runs);
    const tally = (want: Execution['verdict']) => runs.filter(run => run.verdict === want).length;
    return `| \`${mode}\` | \`${scenario}\` | ${tally('PASS')}/${attempts} | ${tally('FAIL')}/${attempts} | ${tally('UNVERIFIED')}/${attempts} | ${verdict} | ${[...new Set(counts)].map(n => n ?? '—').join(', ')} |`;
  });
  const section = [
    begin, '## CP5: repeatability', '',
    `Measured from ${stamp} (UTC) using \`npm run repeat\` with the bundled fixture.`,
    'Every attempt reset the store and used a fresh run ID. No third-party fault attempts were run.', '',
    '| Store mode | Scenario | PASS | FAIL | UNVERIFIED | Aggregate | Observed order counts |',
    '| --- | --- | --- | --- | --- | --- | --- |', ...rows, '', end,
  ].join('\n');
  const old = (await readFile('RESULTS.md', 'utf8')).replaceAll('\r\n', '\n');
  const start = old.indexOf(begin);
  const finish = old.indexOf(end);
  if ((start === -1) !== (finish === -1) || (start !== -1 && finish < start)) {
    throw new Error('RESULTS.md has invalid repeatability markers');
  }
  const next = start === -1 ? `${old.trimEnd()}\n\n${section}\n` : old.slice(0, start) + section + old.slice(finish + end.length);
  await writeFile('RESULTS.md', next);
  await mkdir(reportsDir, { recursive: true });
  await writeFile(join(reportsDir, 'repeatability.json'), JSON.stringify(evidence.map(({ mode, scenario, runs }) => ({
    mode, scenario, ...summarizeRuns(runs),
    attempts: runs.map(run => ({ id: run.runId, verdict: run.verdict, observed: run.observed, note: run.note })),
  })), null, 2) + '\n');
  console.log(`Wrote ${evidence.reduce((sum, row) => sum + row.runs.length, 0)} attempts to RESULTS.md; run evidence: ${reportsDir}`);
  if (unexpected) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 2; });
