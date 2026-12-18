import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { localFixtureMode, type StoreMode } from '../src/fixture-scope';
import type { Scenario } from '../src/scenarios';

export const expectedCounts: Record<StoreMode, Record<Scenario, number>> = {
  buggy: { baseline: 1, 'lost-ack': 2, 'slow-ack': 1, 'intent-twice': 2 },
  fixed: { baseline: 1, 'lost-ack': 1, 'slow-ack': 1, 'intent-twice': 2 },
  naive: { baseline: 1, 'lost-ack': 1, 'slow-ack': 1, 'intent-twice': 1 },
};

export function expectedVerdict(mode: StoreMode, scenario: Scenario) {
  return expectedCounts[mode][scenario] === (scenario === 'intent-twice' ? 2 : 1) ? 'PASS' : 'FAIL';
}

export async function stopStore(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

export async function startStore(mode: StoreMode): Promise<ChildProcess> {
  if (await localFixtureMode()) throw new Error('Stop the store already listening on port 4100');
  const child = spawn(process.execPath, ['--import', 'tsx', 'fixtures/store/server.ts'], {
    env: { ...process.env, STORE_MODE: mode, TEST_HOOKS: '1' },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let error = '';
  child.stdout!.on('data', data => { output += String(data); });
  child.stderr!.on('data', data => { error += String(data); });
  child.on('error', err => { error += err.message; });
  try {
    for (let i = 0; i < 70; i++) {
      if (child.exitCode !== null || child.signalCode !== null || !child.pid) break;
      if (output.includes(`Ricochet store (${mode})`) && await localFixtureMode() === mode) return child;
      await delay(150);
    }
    throw new Error(`The ${mode} fixture did not start on port 4100${error ? `: ${error.trim()}` : ''}`);
  } catch (err) {
    await stopStore(child);
    throw err;
  }
}
