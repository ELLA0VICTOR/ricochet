import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { adapterSchema, appURL, loadAdapter, render, renderHeaders, renderJSON } from '../src/adapter-schema';
import { readCount } from '../src/observer';
import { summarizeRuns, type Execution } from '../src/runner';
import { operationRegex } from '../src/scenarios';

const path = resolve('adapters/store-checkout.json');

test('loads the store adapter and expands the run ID without evaluating strings', async () => {
  const { adapter } = await loadAdapter(path);
  assert.equal(adapter.steps.length, 3);
  assert.equal(adapter.intentAgain[1].triggersOperation, true);
  assert.equal(render(adapter.observer!.url, 'case-1'), '/__test/orders?customer=case-1');
  assert.equal(appURL(adapter.baseURL, adapter.observer!.url, 'case-1'),
    'http://localhost:4100/__test/orders?customer=case-1');
  assert.equal(readCount({ orders: [{ id: 1 }, { id: 2 }] }, 'orders.length'), 2);
  assert.equal(readCount({ rows: [{ total: 4 }] }, 'rows.0.total'), 4);
  assert.throws(() => readCount({}, 'constructor.name'), /not found/);
  assert.throws(() => readCount({ orders: { length: '2' } }, 'orders.length'), /integer/);
  assert.throws(() => appURL(adapter.baseURL, '//example.test', 'case-1'), /local origin/);
  assert.ok(operationRegex('/api/orders').test('/api/orders'));
  assert.ok(!operationRegex('/api/orders').test('/api/orders/extra'));
  assert.ok(operationRegex('/api/articles/*/comments').test('/api/articles/example/comments'));
});

test('bad adapters fail with field-level errors; a missing observer is allowed', async () => {
  const { adapter } = await loadAdapter(path);
  const bad = adapterSchema.safeParse({
    ...adapter,
    baseURL: 'https://example.test',
    operation: { method: 'POST', urlPattern: '//example.test' },
    observer: { method: 'POST', url: '/obs?bad={{bad name}}', count: 'orders[0] + 5' },
  });
  assert.ok(!bad.success);
  for (const name of ['baseURL', 'operation.urlPattern', 'observer.method', 'observer.url',
    'observer.count']) {
    assert.ok(bad.error.issues.some(issue => issue.path.join('.') === name), name);
  }
  const ambiguous = adapterSchema.safeParse({ ...adapter, retry: [{ id: 'open', action: 'waitFor' }] });
  assert.ok(!ambiguous.success);
  for (const name of ['retry.0.id', 'retry.0']) {
    assert.ok(ambiguous.error.issues.some(issue => issue.path.join('.') === name), name);
  }
  assert.ok(adapterSchema.safeParse({ ...adapter, observer: undefined }).success);
  await assert.rejects(loadAdapter('package.json'), /Bad adapter "package.json":\n {2}- baseURL:/);
});

test('Conduit adapters validate captured reset variables, headers, filters, equals and reload', async () => {
  const { adapter: comment } = await loadAdapter('adapters/conduit-comment.json');
  const { adapter: favorite } = await loadAdapter('adapters/conduit-favorite.json');
  const { adapter: article } = await loadAdapter('adapters/conduit-article.json');
  const vars = { runId: 'rc-test', token: 'synthetic-token', slug: 'seed-slug' };
  assert.deepEqual(comment.reset[0].capture, { token: 'user.token' });
  assert.equal((renderJSON(comment.reset[0].body, vars) as { user: { username: string } }).user.username, 'rc-test');
  assert.equal(renderHeaders(comment.reset[1].headers, vars).Authorization, 'Token synthetic-token');
  assert.equal(render(comment.observer!.url, vars), '/api/articles/seed-slug/comments?limit=100');
  assert.equal(comment.observer!.filter!.contains, '{{runId}}');
  assert.equal(favorite.observer!.equals!['article.favorited'], true);
  assert.equal(article.retry[0].action, 'reload');
  assert.equal(article.observer!.filter!.equals!['author.username'], '{{runId}}');
  assert.throws(() => render('{{missing}}', vars), /Unknown template variable/);
  assert.throws(() => appURL(comment.baseURL, '//example.test/{{slug}}', vars), /local origin/);
});

test('mixed verified results are flaky and an unverified run is not a lost-ack result', () => {
  const row = (verdict: Execution['verdict'], observed: Execution['observed']) => ({ verdict, observed }) as Execution;
  assert.deepEqual(summarizeRuns([row('UNVERIFIED', null), row('PASS', 1), row('FAIL', 2)]),
    { verdict: 'FLAKY', counts: [null, 1, 2] });
  assert.equal(summarizeRuns([row('UNVERIFIED', null), row('FAIL', 2)]).verdict, 'FAIL');
  assert.equal(summarizeRuns([row('UNVERIFIED', null)]).verdict, 'UNVERIFIED');
});
