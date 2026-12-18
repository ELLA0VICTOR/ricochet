import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, test } from '@playwright/test';
import { loadAdapter } from '../src/adapter-schema';
import { writeRunReport } from '../src/report';
import { runScenario } from '../src/runner';
import { scenarios } from '../src/scenarios';

const matrix = {
  buggy: [1, 2, 1, 2], fixed: [1, 1, 1, 2], naive: [1, 1, 1, 1],
} as const;
type Mode = keyof typeof matrix;

async function startStore(mode: Mode): Promise<ChildProcess> {
  const child = spawn(process.execPath, ['--import', 'tsx', 'fixtures/store/server.ts'], {
    env: { ...process.env, STORE_MODE: mode, TEST_HOOKS: '1' },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
  try {
    await Promise.race([
      once(child.stdout!, 'data').then(([data]) => {
        if (!String(data).includes(`Ricochet store (${mode})`)) throw new Error('Unexpected fixture output');
      }),
      once(child, 'exit').then(() => { throw new Error(`Fixture failed to start: ${stderr}`); }),
      delay(10_000, null, { ref: false }).then(() => { throw new Error('Fixture did not start on port 4100'); }),
    ]);
    return child;
  } catch (error) {
    await stopStore(child);
    throw error;
  }
}

async function stopStore(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  const stopped = once(child, 'exit');
  child.kill();
  await stopped;
}

for (const [mode, counts] of Object.entries(matrix)) {
  test(`${mode}: full adapter-driven matrix`, async ({ browser }, info) => {
    test.setTimeout(60_000);
    const source = await loadAdapter('adapters/store-checkout.json');
    const store = await startStore(mode as Mode);
    const reportsDir = info.outputPath('reports');
    try {
      for (const [index, scenario] of scenarios.entries()) {
        const run = await runScenario(browser, source, scenario, { reportsDir });
        await writeRunReport(run, reportsDir);
        console.log(`${mode} ${scenario}: ${run.verdict}, ${run.observed} saved`);
        expect(run.observed, run.note).toBe(counts[index]);
        expect(run.verdict).toBe(counts[index] === run.expected ? 'PASS' : 'FAIL');

        const reactions = run.timeline.filter(event => ['request-fetched', 'commit-observed', 'reply-dropped'].includes(event.kind));
        if (scenario === 'lost-ack') {
          expect(reactions.map(event => event.kind)).toEqual(['request-fetched', 'commit-observed', 'reply-dropped']);
          expect(reactions[1].count).toBe(1);
          expect(new Set(reactions.map(event => event.requestId)).size).toBe(1);
        }
        if (scenario === 'slow-ack') {
          const held = run.timeline.find(event => event.kind === 'reply-held')!;
          const blocked = run.timeline.find(event => event.kind === 'step-blocked')!;
          const delivered = run.timeline.find(event => event.kind === 'reply-delivered')!;
          expect(held.atMs).toBeLessThanOrEqual(blocked.atMs);
          expect(blocked.atMs).toBeLessThan(delivered.atMs);
          expect(delivered.atMs - held.atMs).toBeGreaterThanOrEqual(3_950);
        }
        const detail = join(reportsDir, run.runId);
        const ui = run.timeline.filter(event => event.kind === 'step' || event.kind === 'step-blocked');
        expect(ui).toHaveLength(source.adapter.steps.length + (
          scenario === 'intent-twice' ? source.adapter.intentAgain.length :
            scenario === 'lost-ack' || scenario === 'slow-ack' ? source.adapter.retry.length : 0
        ));
        for (const event of ui) expect((await stat(join(detail, event.screenshot!))).size).toBeGreaterThan(0);
        const json = await readFile(join(detail, 'execution.json'), 'utf8');
        expect(json).not.toMatch(/"(cookie|authorization|headers|token|password)"\s*:/i);
        expect(json).not.toContain('?customer=');
        expect(await readFile(join(detail, 'index.html'), 'utf8')).toContain(run.verdict);
      }
    } finally {
      await stopStore(store);
    }
  });
}

test('lost acknowledgement without an observed commit is UNVERIFIED', async ({ browser }, info) => {
  const store = await startStore('buggy');
  try {
    const source = await loadAdapter('adapters/store-checkout.json');
    const observer = { ...source.adapter.observer!, url: '/__test/orders?customer=not-this-run' };
    const run = await runScenario(browser, { ...source, adapter: { ...source.adapter, observer } }, 'lost-ack', {
      reportsDir: info.outputPath('reports'),
    });
    expect(run.verdict).toBe('UNVERIFIED');
    expect(run.observed).toBeNull();
    expect(run.note).toMatch(/commit not observed/i);
    expect(run.timeline.map(item => item.kind)).toContain('commit-not-observed');
    expect(run.timeline.filter(item => item.kind === 'request')).toHaveLength(1);
  } finally {
    await stopStore(store);
  }
});
