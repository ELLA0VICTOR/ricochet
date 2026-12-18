import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadAdapter, type Step } from '../src/adapter-schema';
import { assertBundledStore } from '../src/fixture-scope';
import { applyRemovals, minimizeRecorded, replayCap } from '../src/minimize';

const duplicate = { verdict: 'FAIL', observed: 2, expected: 1 } as const;

test('only removes recorded non-triggers and requires three matching failures', async () => {
  const { adapter } = await loadAdapter('adapters/store-checkout-padded.json');
  const recorded = new Set(['preview', 'qty-up', 'open', 'submit', 'wait', 'retry', 'wait2']);
  let acceptedChecks = 0;
  const result = await minimizeRecorded({
    adapter, scenario: 'lost-ack', recorded, initial: duplicate,
    replay: async candidate => {
      if (candidate.steps.every(step => step.id !== 'preview')) return { verdict: 'UNVERIFIED', observed: null, expected: 1 };
      if (candidate.steps.every(step => step.id !== 'qty-up')) {
        if (candidate.steps.length === adapter.steps.length - 1 && candidate.retry.length === adapter.retry.length) {
          acceptedChecks++;
          return duplicate;
        }
      }
      return { verdict: 'PASS', observed: 1, expected: 1 };
    },
  });
  assert.deepEqual(result.removed, ['qty-up']);
  assert.equal(acceptedChecks, 3);
  assert.ok(result.retained.includes('retry'));
  assert.ok(!result.retained.includes('qty-back')); // not recorded
  assert.throws(() => applyRemovals(adapter, 'lost-ack', ['submit']), /trigger/);
  assert.throws(() => applyRemovals(adapter, 'lost-ack', ['submit2']), /inactive/);
  assert.throws(() => applyRemovals(adapter, 'lost-ack', ['retry']), /trigger/);
});

test('mixed, unverified, or a different saved count never replaces the original failure', async () => {
  const { adapter } = await loadAdapter('adapters/store-checkout.json');
  let replay = 0;
  const result = await minimizeRecorded({
    adapter, scenario: 'lost-ack', initial: duplicate, recorded: new Set(['wait']),
    replay: async () => ++replay === 3 ? { ...duplicate, observed: 3 } : duplicate,
  });
  assert.equal(result.replays, 3);
  assert.deepEqual(result.removed, []);
  assert.throws(() => applyRemovals(adapter, 'lost-ack', ['retry']), /trigger/); // implicit in section 6
});

test('stops at 30 replays and distinguishes reaching the cap from completing the search', async () => {
  const { adapter } = await loadAdapter('adapters/store-checkout.json');
  const padding: Step[] = Array.from({ length: 11 }, (_, index) => ({ id: `pad-${index}`, action: 'wait', ms: 0 }));
  const result = await minimizeRecorded({
    adapter: { ...adapter, steps: [...padding, ...adapter.steps] },
    scenario: 'lost-ack', initial: duplicate, recorded: new Set(padding.map(step => step.id)),
    replay: async () => ({ verdict: 'PASS', observed: 1, expected: 1 }),
  });
  assert.equal(result.replays, replayCap);
  assert.equal(result.completed, false);
  assert.equal(result.removed.length, 0);
});

test('fixture minimization rejects adapters for a different local app and non-failing runs', async () => {
  const source = await loadAdapter('adapters/store-checkout.json');
  assert.doesNotThrow(() => assertBundledStore(source));
  assert.throws(() => assertBundledStore({ ...source, adapter: { ...source.adapter, baseURL: 'http://127.0.0.1:4300' } }), /bundled store/);
  await assert.rejects(minimizeRecorded({
    adapter: source.adapter, scenario: 'lost-ack', initial: { ...duplicate, verdict: 'PASS' },
    recorded: new Set(), replay: async () => duplicate,
  }), /verified FAIL/);
});
