import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { scenarios } from '../src/scenarios';
import { expectedCounts, expectedVerdict, startStore, stopStore } from './store-process';

function node(args: string[]) {
  const result = spawnSync(process.execPath, args, {
    windowsHide: true, encoding: 'utf8', timeout: 120_000,
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) throw result.error;
  return { code: result.status, output: stripVTControlCharacters(result.stdout ?? '') };
}

async function main() {
  const mode = process.argv[2];
  if (mode !== 'buggy' && mode !== 'fixed') throw new Error('Use npm run ci:store -- buggy|fixed');
  const store = await startStore(mode);
  try {
    const scan = node(['bin/ricochet.cjs', 'scan', '--adapter', 'adapters/store-checkout.json']);
    assert.equal(scan.code, 0, 'Scan must complete with verified results');
    for (const scenario of scenarios) {
      const verdict = expectedVerdict(mode, scenario);
      const count = expectedCounts[mode][scenario];
      assert.ok(scan.output.includes(`${scenario}: ${verdict} (expected ${scenario === 'intent-twice' ? 2 : 1}, observed ${count})`),
        `Unexpected scan result for ${mode} ${scenario}`);
    }

    const specs = [
      ['store-checkout-lost-ack.spec.ts', 'lost-ack'],
      ['store-checkout-intent-twice.spec.ts', 'intent-twice'],
      ['store-checkout-padded-lost-ack.spec.ts', 'lost-ack'],
    ] as const;
    for (const [file, scenario] of specs) {
      const run = node([require.resolve('@playwright/test/cli'), 'test', `exported/${file}`, '--reporter=list']);
      const verdict = expectedVerdict(mode, scenario);
      const fail = verdict === 'FAIL';
      const count = expectedCounts[mode][scenario];
      assert.equal(run.code, fail ? 1 : 0, `Unexpected Playwright exit for ${file}`);
      assert.match(run.output, fail ? /1 failed\b/ : /1 passed\b/);
      assert.ok(run.output.includes(`Saved results: ${count}`), `Missing saved count ${count} for ${file}`);
      if (scenario === 'lost-ack') assert.match(run.output, /Commit observed before abort: true \(orders=1\)/);
      if (fail) {
        // A timeout, missing hook, unmatched test, or import failure is not expected red.
        assert.match(run.output, /Expected:\s*1\s+Received:\s*2/);
        console.log(`EXPECTED FAIL: ${file} found two saved orders on the buggy fixture`);
      }
    }
    console.log(`CI fixture checks passed: ${mode}`);
  } finally {
    await stopStore(store);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
