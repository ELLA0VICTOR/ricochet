import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { z } from 'zod';
import { loadAdapter, type Adapter, type Step } from './adapter-schema';
import { writeRunReport } from './report';
import type { Execution } from './runner';
import { operationRegex, scenarios, type Scenario } from './scenarios';

const runIdSchema = z.string().regex(/^rc-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
const executionSchema = z.object({
  version: z.literal(1),
  runId: runIdSchema,
  date: z.iso.datetime(),
  adapter: z.object({ name: z.string(), path: z.string(), sha256: z.hash('sha256') }),
  scenario: z.enum(scenarios),
  invariant: z.string(),
  expected: z.number().int().nonnegative(),
  observed: z.number().int().nonnegative().nullable(),
  verdict: z.enum(['PASS', 'FAIL', 'FLAKY', 'UNVERIFIED']),
  note: z.string().optional(),
  holdMs: z.number().int().min(1).max(30_000),
  maxRetries: z.number().int().min(1).max(5),
  exportPath: z.string(),
  timeline: z.array(z.object({
    kind: z.enum(['reset', 'observer-before', 'request', 'request-fetched', 'commit-observed',
      'commit-not-observed', 'reply-dropped', 'reply-held', 'reply-delivered', 'step',
      'step-blocked', 'step-failed', 'observer-final', 'note']),
    atMs: z.number().int().nonnegative(),
    step: z.string().optional(),
    requestId: z.string().optional(),
    count: z.number().int().nonnegative().optional(),
    holdMs: z.number().int().optional(),
    status: z.number().int().optional(),
    screenshot: z.string().regex(/^screens\/[\w-]+\.png$/).optional(),
    note: z.string().optional(),
  })),
});

const quote = (value: string) => JSON.stringify(value);
type ExportRun = Pick<Execution, 'runId' | 'date' | 'scenario' | 'holdMs' | 'maxRetries'>;
const descriptions: Record<Scenario, string> = {
  baseline: 'ordinary checkout must create the expected number of saved results',
  'lost-ack': 'lost confirmation + retry must not create a second order',
  'slow-ack': 'a retry during a slow acknowledgement must preserve the expected count',
  'intent-twice': 'two separate purchase intents must create two saved orders',
};

export function renderSpec(adapter: Adapter, run: ExportRun, outputPath?: string): string {
  if (!adapter.observer) throw new Error('Cannot export a regression assertion without an observer');
  const scenario = run.scenario;
  const lost = scenario === 'lost-ack';
  const slow = scenario === 'slow-ack';
  const expected = adapter.expected * (scenario === 'intent-twice' ? 2 : 1);
  const filename = `${adapter.name}-${scenario}.spec.ts`;
  const runPath = outputPath ?? `exported/${filename}`;
  const argument = /^[\w./ -]+$/.test(runPath) && !runPath.startsWith('-')
    ? (runPath.includes(' ') ? quote(runPath) : runPath)
    : '<path-to-this-spec>';
  const scenarioSteps = scenario === 'intent-twice' ? adapter.intentAgain : lost || slow ? adapter.retry : [];
  const waitsForNewText = [...adapter.steps, ...scenarioSteps].some(step =>
    step.action === 'waitFor' && step.selector && step.text === undefined);
  const lines: string[] = [];
  const add = (indent: number, ...text: string[]) =>
    lines.push(...text.map(line => line ? `${'  '.repeat(indent)}${line}` : ''));

  function emitSteps(steps: Step[], indent: number, duringHold = false, afterTrigger?: () => void) {
    let inserted = false;
    add(indent, '{');
    indent++;
    if (waitsForNewText) add(indent, "let priorStatus = '';");
    for (const [index, step] of steps.entries()) {
      add(indent, `// ${step.id}: ${step.action}`);
      const next = steps.slice(index + 1).find(item => item.action !== 'wait');
      if (next?.action === 'waitFor' && next.selector && next.text === undefined
        && step.action !== 'wait' && step.action !== 'waitFor') {
        add(indent, `priorStatus = await visibleText(expand(${quote(next.selector)}));`);
      }
      if (duringHold && !['waitFor', 'wait'].includes(step.action) && step.action !== 'click') {
        add(indent, '// No immediate during-hold action for this step.');
        continue;
      }
      switch (step.action) {
        case 'goto': add(indent, `await page.goto(localURL(${quote(step.url)}));`); break;
        case 'click': {
          const locator = `page.locator(expand(${quote(step.selector)}))`;
          if (!duringHold) add(indent, `await ${locator}.click();`);
          else {
            const name = `retryControl${index}`;
            add(indent, `const ${name} = ${locator};`,
              `if (held && await ${name}.isVisible() && await ${name}.isEnabled() && held) {`,
              `  await ${name}.evaluate(el => {`,
              "    if (el instanceof HTMLElement && !el.matches(':disabled') && !el.closest('[aria-disabled=true]')) el.click();",
              '  }, undefined, { timeout: 500 });',
              '}');
          }
          break;
        }
        case 'fill': add(indent, `await page.locator(expand(${quote(step.selector)})).fill(expand(${quote(step.value)}));`); break;
        case 'press': add(indent, `await page.locator(expand(${quote(step.selector)})).press(expand(${quote(step.key)}));`); break;
        case 'wait': add(indent, `await new Promise<void>(resolve => setTimeout(resolve, ${step.ms}));`); break;
        case 'waitFor': {
          const timeout = slow ? 6_000 + run.holdMs : 6_000;
          if (!step.selector) {
            add(indent, `await expect(page.getByText(expand(${quote(step.text!)}), { exact: true })).toBeVisible({ timeout: ${timeout} });`);
          } else {
            const text = step.text === undefined ? 'freshText(priorStatus)' : `expand(${quote(step.text)})`;
            add(indent, `await expect(page.locator(expand(${quote(step.selector)})).filter({ visible: true })).toHaveText(${text}, { useInnerText: true, timeout: ${timeout} });`);
          }
          break;
        }
      }
      if (step.triggersOperation && afterTrigger && !inserted) {
        inserted = true;
        afterTrigger();
      }
    }
    add(indent - 1, '}');
  }

  add(0,
    `// Generated by Ricochet from run ${run.runId} (${scenario}), ${run.date.slice(0, 10)}.`,
    `// Invariant: ${adapter.invariant.replace(/[\r\n\u2028\u2029]/g, ' ')}`,
    `// Run: npx playwright test ${argument}`,
    `// Optional BASE_URL override: npx cross-env "BASE_URL=${new URL(adapter.baseURL).origin}" playwright test ${argument}`,
    "// Start the local app and enable its test hooks before running.",
    "import { test, expect } from '@playwright/test';", '',
    `const BASE = process.env.BASE_URL ?? ${quote(adapter.baseURL)};`,
    'const origin = new URL(BASE).origin;',
    'const isLocal = (url: URL) => [\'http:\', \'https:\'].includes(url.protocol)',
    '  && [\'localhost\', \'127.0.0.1\', \'[::1]\'].includes(url.hostname) && !url.username && !url.password;',
    "if (!isLocal(new URL(BASE))) throw new Error('BASE_URL must be a loopback HTTP(S) origin');",
    `const operation = new RegExp(${quote(operationRegex(adapter.operation.urlPattern).source)});`, '',
    "test.use({ serviceWorkers: 'block' });",
    `test(${quote(descriptions[scenario])}, async ({ page, request, context }) => {`);

  const budget = Math.max(30_000, 10_000 + (slow ? run.holdMs : 0)
    + (adapter.steps.length + scenarioSteps.length * (lost ? run.maxRetries : 1)) * 7_000);
  add(1, `test.setTimeout(${budget});`,
    "const runId = `rc-${crypto.randomUUID()}`;",
    "const expand = (value: string) => value.replaceAll('{{runId}}', runId);",
    'const localURL = (path: string) => {',
    '  const url = new URL(expand(path), origin);',
    "  if (url.origin !== origin) throw new Error('An adapter URL must stay on its local origin');",
    '  return url.href;',
    '};',
    "await context.route('**/*', route => isLocal(new URL(route.request().url()))",
    "  ? route.continue() : route.abort('blockedbyclient'));",
    "await context.routeWebSocket('**/*', socket => {",
    "  if (isLocal(new URL(socket.url().replace(/^ws(s?):/, 'http$1:')))) socket.connectToServer();",
    '  else void socket.close();',
    '});', '');
  for (const reset of adapter.reset) {
    const method = reset.method === 'POST' ? 'request.post' : 'request.fetch';
    const extra = reset.method === 'POST' ? '' : `method: ${quote(reset.method)}, `;
    add(1, `expect(await ${method}(localURL(${quote(reset.url)}), { ${extra}maxRedirects: 0, timeout: 10000 })).toBeOK();`);
  }
  add(1, 'const observe = async () => {',
    `  const response = await request.get(localURL(${quote(adapter.observer.url)}), { maxRedirects: 0, timeout: 5000 });`,
    "  if (!response.ok()) throw new Error(`Observer returned HTTP ${response.status()}`);",
    '  let value: unknown = await response.json();',
    `  for (const key of ${JSON.stringify(adapter.observer.count.split('.'))}) {`,
    "    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) throw new Error('Missing observer count path');",
    '    value = (value as Record<string, unknown>)[key];',
    '  }',
    "  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid observer count');",
    '  return value;',
    '};');
  if (waitsForNewText) {
    add(1, 'const visibleText = async (selector: string) => {',
      '  const locator = page.locator(selector);',
      "  return await locator.isVisible() ? locator.innerText({ timeout: 6000 }) : '';",
      '};',
      'const freshText = (previous: string) => {',
      String.raw`  const escaped = previous.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');`,
      String.raw`  return new RegExp('^' + (escaped ? '(?!' + escaped + '$)' : '') + '[\\s\\S]*\\S[\\s\\S]*$');`,
      '};');
  }
  if (lost) add(1, 'const before = await observe();', 'let committed = false;', 'let failures = 0;',
    "page.on('requestfailed', req => {",
    '  const url = new URL(req.url());',
    `  if (url.origin === origin && operation.test(url.pathname) && req.method() === ${quote(adapter.operation.method)}) failures++;`,
    '});');
  if (slow) add(1, 'let held = false;', 'let delivered = false;',
    'const onHeld = Promise.withResolvers<void>();', 'const onDelivered = Promise.withResolvers<void>();');
  add(1, 'let seen = 0;',
    'await page.route(url => url.origin === origin && operation.test(url.pathname), async route => {',
    '  const req = route.request();',
    `  if (req.method() !== ${quote(adapter.operation.method)}) return route.continue();`,
    "  const headers = { ...req.headers(), 'x-ricochet-request-id': `${runId}-${++seen}` };");
  if (lost) add(2, 'if (seen === 1) {',
    '  await route.fetch({ headers, maxRedirects: 0, timeout: 10000 });',
    '  const after = await observe().catch(() => null);',
    '  committed = after !== null && after > before;',
    '  console.log(`Commit observed before abort: ${committed} (orders=${after ?? "unknown"})`);',
    "  return route.abort('connectionreset');",
    '}');
  if (slow) add(2, 'if (seen === 1) {',
    '  const response = await route.fetch({ headers, maxRedirects: 0, timeout: 10000 });',
    '  held = true;',
    '  onHeld.resolve();',
    `  await new Promise<void>(resolve => setTimeout(resolve, ${run.holdMs}));`,
    '  held = false;',
    '  await route.fulfill({ response });',
    '  delivered = true;',
    '  onDelivered.resolve();',
    '  return;',
    '}');
  add(2, 'return route.continue({ headers });');
  add(1, '});', '');

  emitSteps(adapter.steps, 1, false, slow ? () => {
    add(2, 'await expect.poll(() => held || delivered, { timeout: 8000 }).toBe(true);',
      'await onHeld.promise;');
    emitSteps(adapter.retry, 2, true);
  } : undefined);
  if (lost) {
    add(1, "expect(committed, 'commit must be observed before the reply is dropped').toBe(true);",
      `for (let attempt = 0; attempt < ${run.maxRetries}; attempt++) {`,
      '  const failuresBefore = failures;');
    emitSteps(adapter.retry, 2);
    add(2, 'if (failures === failuresBefore) break;');
    add(1, '}');
  }
  if (slow) add(1, "expect(seen, 'expected the configured operation to be seen').toBeGreaterThan(0);",
    'await onDelivered.promise;');
  if (scenario === 'intent-twice') emitSteps(adapter.intentAgain, 1);
  add(1, "expect(seen, 'expected the configured operation to be seen').toBeGreaterThan(0);",
    'const count = await observe();',
    'console.log(`Saved results: ${count}`);',
    `expect(count).toBe(${expected});`);
  add(0, '});', '');
  return lines.join('\n');
}

export async function exportRun(runId: string, out: string, reportsDir = 'reports'): Promise<string> {
  if (!runIdSchema.safeParse(runId).success) throw new Error('Use a Ricochet run ID (rc-<uuid>)');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(join(reportsDir, runId, 'execution.json'), 'utf8'));
  } catch {
    throw new Error(`No readable execution.json for run "${runId}"`);
  }
  const result = executionSchema.safeParse(parsed);
  if (!result.success || result.data.runId !== runId) throw new Error(`Invalid execution data for run "${runId}"`);
  const run = result.data;
  if (run.verdict === 'UNVERIFIED' || run.observed === null) {
    throw new Error('Cannot export an unverified run; first obtain a verified observer result');
  }
  const source = await loadAdapter(run.adapter.path);
  if (source.adapter.name !== run.adapter.name || source.sha256 !== run.adapter.sha256) {
    throw new Error('The adapter changed since this run; rerun the scenario before exporting');
  }
  await mkdir(out, { recursive: true });
  const file = join(out, `${source.adapter.name}-${run.scenario}.spec.ts`);
  const exportPath = relative(process.cwd(), resolve(file)).replaceAll('\\', '/');
  await writeFile(file, renderSpec(source.adapter, run, exportPath));
  await writeRunReport({ ...run, exportPath }, reportsDir);
  return file;
}
