import { parseArgs } from 'node:util';
import { loadAdapter } from './adapter-schema';
import { exportRun } from './export';
import { minimizeRun } from './minimize';
import { writeRunReport, writeScanReport } from './report';
import { chromium, runScenario, summarizeRuns, type Execution } from './runner';
import { defaultHoldMs, defaultMaxRetries, scenarios, type Scenario } from './scenarios';

const help = `Ricochet — verify saved results after uncertain browser replies

  ricochet run --adapter <file> --scenario <name>
  ricochet scan --adapter <file>
  ricochet minimize <runId>  (bundled store fixture)
  ricochet export <runId> --out exported/

Scenarios: ${scenarios.join(', ')}
Run/scan options: --runs <n> (default 1), --hold-ms <n> (default ${defaultHoldMs}),
                  --max-retries <n> (default ${defaultMaxRetries})`;

function integer(flag: string, value: string, min: number, max: number) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(n) || n < min || n > max) {
    throw new Error(`--${flag} must be an integer from ${min} to ${max}`);
  }
  return n;
}

async function main(args: string[]) {
  const [command, ...rest] = args;
  if (!command || command === '--help' || rest.includes('--help')) {
    console.log(help);
    return;
  }
  if (command === 'export') {
    const { values, positionals } = parseArgs({
      args: rest, options: { out: { type: 'string', default: 'exported' } }, allowPositionals: true,
    });
    if (positionals.length !== 1 || !values.out) throw new Error('Use ricochet export <runId> --out <directory>');
    console.log(await exportRun(positionals[0], values.out));
    return;
  }
  if (command === 'minimize') {
    if (rest.length !== 1) throw new Error('Use ricochet minimize <runId>');
    const run = await minimizeRun(rest[0]);
    const info = run.minimization!;
    console.log(info.completed ? 'Minimal over the recorded steps' : 'Replay cap reached; not all remaining steps checked');
    console.log(`Removed: ${info.removed.join(', ') || 'none'}; replays: ${info.replays}/30`);
    console.log(`Run: ${run.runId}`);
    return;
  }
  if (command !== 'run' && command !== 'scan') throw new Error(`Unknown command "${command}". Run ricochet --help.`);
  const { values } = parseArgs({
    args: rest,
    options: {
      adapter: { type: 'string' }, scenario: { type: 'string' },
      runs: { type: 'string', default: '1' },
      'hold-ms': { type: 'string', default: String(defaultHoldMs) },
      'max-retries': { type: 'string', default: String(defaultMaxRetries) },
    },
  });
  if (!values.adapter) throw new Error('--adapter <file> is required');
  if (command === 'run' && !scenarios.includes(values.scenario as Scenario)) {
    throw new Error(`--scenario must be one of: ${scenarios.join(', ')}`);
  }
  if (command === 'scan' && values.scenario) throw new Error('Scan always runs all scenarios');
  const amount = integer('runs', values.runs, 1, 20);
  const holdMs = integer('hold-ms', values['hold-ms'], 1, 30_000);
  const maxRetries = integer('max-retries', values['max-retries'], 1, 5);
  const adapter = await loadAdapter(values.adapter);
  const browser = await chromium.launch();
  const rows: Record<Scenario, Execution[]> = {
    baseline: [], 'lost-ack': [], 'slow-ack': [], 'intent-twice': [],
  };
  try {
    for (const scenario of command === 'scan' ? scenarios : [values.scenario as Scenario]) {
      for (let i = 0; i < amount; i++) {
        const result = await runScenario(browser, adapter, scenario, { holdMs, maxRetries });
        await writeRunReport(result);
        rows[scenario].push(result);
        console.log(`${scenario}: ${result.verdict} (expected ${result.expected}, observed ${result.observed ?? '—'}) ${result.runId}${result.note ? ` — ${result.note}` : ''}`);
      }
      if (amount > 1) {
        const aggregate = summarizeRuns(rows[scenario]);
        console.log(`${scenario} summary: ${aggregate.verdict} [${aggregate.counts.map(count => count ?? '—').join(', ')}]`);
      }
    }
  } finally {
    await browser.close();
  }
  if (command === 'scan') {
    console.log(await writeScanReport(adapter.adapter.name, rows));
    if (scenarios.some(scenario => summarizeRuns(rows[scenario]).verdict === 'UNVERIFIED')) process.exitCode = 2;
  } else {
    const verdict = summarizeRuns(rows[values.scenario as Scenario]).verdict;
    process.exitCode = verdict === 'PASS' ? 0 : verdict === 'FAIL' ? 1 : 2;
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(`Ricochet: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 2;
});
