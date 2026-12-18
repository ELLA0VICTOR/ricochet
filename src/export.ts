import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import type { Adapter, Step } from './adapter-schema';
import { loadRunAdapter, readExecution } from './execution';
import { assertBundledStore } from './fixture-scope';
import { applyRemovals } from './minimize';
import { writeRunReport } from './report';
import type { Execution } from './runner';
import { operationRegex, type Scenario } from './scenarios';

const quote = (value: unknown): string => JSON.stringify(value) ?? 'null';
type ExportRun = Pick<Execution, 'runId' | 'date' | 'scenario' | 'holdMs' | 'maxRetries'>;
const descriptions: Record<Scenario, string> = {
  baseline: 'ordinary flow must create the expected number of saved results',
  'lost-ack': 'lost confirmation + retry must preserve the expected saved result count',
  'slow-ack': 'a retry during a slow acknowledgement must preserve the expected count',
  'intent-twice': 'two deliberate actions must create the expected number of saved results',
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
      switch (step.action) {
        case 'goto': add(indent, `await page.goto(localURL(${quote(step.url)}), { waitUntil: 'domcontentloaded' });`); break;
        case 'reload': add(indent, "await page.reload({ waitUntil: 'domcontentloaded' });"); break;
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
        case 'fill': {
          const locator = `page.locator(expand(${quote(step.selector)}))`;
          if (!duringHold) add(indent, `await ${locator}.fill(expand(${quote(step.value)}));`);
          else {
            const name = `retryField${index}`;
            add(indent, `const ${name} = ${locator};`,
              `if (held && await ${name}.isVisible() && await ${name}.isEditable() && held) {`,
              `  await ${name}.fill(expand(${quote(step.value)}), { timeout: 500 });`,
              '}');
          }
          break;
        }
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
    '// Start the local app before running; browser traffic is restricted to loopback.',
    "import { test, expect, type Request } from '@playwright/test';", '',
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
    'const variables: Record<string, string> = { runId };',
    'const expand = (value: string) => value.replace(/\\{\\{([A-Za-z_][\\w-]*)\\}\\}/g, (_, key: string) => {',
    "  if (!Object.hasOwn(variables, key)) throw new Error(`Unknown template variable {{${key}}}`);",
    '  return variables[key];',
    '});',
    'const expandJSON = (value: unknown): unknown => {',
    '  if (typeof value === "string") return expand(value);',
    '  if (Array.isArray(value)) return value.map(expandJSON);',
    '  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expandJSON(item)]));',
    '  return value;',
    '};',
    'const expandHeaders = (headers: Record<string, string>) => Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, expand(value)]));',
    'const localURL = (path: string) => {',
    '  const url = new URL(expand(path), origin);',
    "  if (url.origin !== origin) throw new Error('An adapter URL must stay on its local origin');",
    '  return url.href;',
    '};',
    'const readPath = (value: unknown, path: string): unknown => {',
    '  let current = value;',
    '  for (const key of path.split(".")) {',
    '    if (typeof current !== "object" || current === null || !Object.hasOwn(current, key)) throw new Error(`Missing JSON path ${path}`);',
    '    current = (current as Record<string, unknown>)[key];',
    '  }',
    '  return current;',
    '};',
    "await context.route('**/*', route => {",
    '  const req = route.request();',
    "  if (isLocal(new URL(req.url()))) return route.continue();",
    "  if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64') });",
    "  return route.abort('blockedbyclient');",
    '});',
    "await context.routeWebSocket('**/*', socket => {",
    "  if (isLocal(new URL(socket.url().replace(/^ws(s?):/, 'http$1:')))) socket.connectToServer();",
    '  else void socket.close();',
    '});', '');
  for (const reset of adapter.reset) {
    const headers = { ...(reset.headers ?? {}) };
    if (reset.body !== undefined && !Object.keys(headers).some(key => key.toLowerCase() === 'content-type')) {
      headers['Content-Type'] = 'application/json';
    }
    add(1, '{',
      `  const response = await request.fetch(localURL(${quote(reset.url)}), {`,
      `    method: ${quote(reset.method)},`,
      ...(Object.keys(headers).length ? [`    headers: expandHeaders(${quote(headers)}),`] : []),
      ...(reset.body === undefined ? [] : [`    data: JSON.stringify(expandJSON(${quote(reset.body)})),`]),
      '    maxRedirects: 0,',
      '    timeout: 10000,',
      '  });',
      '  expect(response).toBeOK();');
    if (reset.capture) {
      add(1, '  const body: unknown = await response.json();');
      for (const [name, path] of Object.entries(reset.capture)) {
        add(1, `  variables[${quote(name)}] = String(readPath(body, ${quote(path)}));`);
      }
    }
    add(1, '}');
  }
  add(1, 'const observe = async (): Promise<{ count: number; failedChecks: string[] }> => {',
    `  const response = await request.get(localURL(${quote(adapter.observer.url)}), {`,
    ...(adapter.observer.headers ? [`    headers: expandHeaders(${quote(adapter.observer.headers)}),`] : []),
    '    maxRedirects: 0,',
    '    timeout: 5000,',
    '  });',
    "  if (!response.ok()) throw new Error(`Observer returned HTTP ${response.status()}`);",
    '  const body: unknown = await response.json();');
  if (adapter.observer.filter) {
    add(1, '  let count: number;',
      `  const items = readPath(body, ${quote(adapter.observer.count)});`,
      '  if (!Array.isArray(items)) throw new Error("Observer filter path is not an array");',
      `  const needle = expand(${quote(adapter.observer.filter.contains)});`,
      '  count = items.filter(item => {',
      '    try {',
      `      const value = readPath(item, ${quote(adapter.observer.filter.path)});`,
      '      if (typeof value !== "string" || !value.includes(needle)) return false;',
      ...(adapter.observer.filter.equals
        ? [`      return Object.entries(${quote(adapter.observer.filter.equals)}).every(([path, expected]) => readPath(item, path) === expand(expected));`]
        : ['      return true;']),
      '    } catch { return false; }',
      '  }).length;');
  } else {
    add(1, `  const value = readPath(body, ${quote(adapter.observer.count)});`,
      '  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Invalid observer count");',
      '  const count: number = value;');
  }
  add(1, '  const failedChecks: string[] = [];');
  for (const [path, expected] of Object.entries(adapter.observer.equals ?? {})) {
    const expectedCode = typeof expected === 'string' ? `expand(${quote(expected)})` : JSON.stringify(expected);
    add(1, `  if (readPath(body, ${quote(path)}) !== ${expectedCode}) failedChecks.push(${quote(path)});`);
  }
  add(1, '  return { count, failedChecks };', '};');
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
  if (lost) add(1, 'const beforeResult = await observe();', 'const before = beforeResult.count;', 'let committed = false;');
  add(1, 'let failures = 0;', 'let settledCount = 0;', 'const settledRequests = new WeakSet<object>();',
    'const isOperationURL = (raw: string) => {',
    '  const url = new URL(raw);',
    '  return url.origin === origin && operation.test(url.pathname);',
    '};',
    'const settle = (req: Request) => {',
    `  if (req.method() === ${quote(adapter.operation.method)} && isOperationURL(req.url()) && !settledRequests.has(req)) {`,
    '    settledRequests.add(req);',
    '    settledCount++;',
    '  }',
    '};',
    "page.on('response', response => settle(response.request()));",
    "page.on('requestfailed', req => {",
    `  if (req.method() === ${quote(adapter.operation.method)} && isOperationURL(req.url())) failures++;`,
    '  settle(req);',
    '});',
    'const waitForSettled = async (target: number) => {',
    '  await expect.poll(() => settledCount, { timeout: 10000 }).toBeGreaterThanOrEqual(target);',
    '};');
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
    '  committed = after !== null && after.count > before;',
    '  console.log(`Commit observed before abort: ${committed} (saved=${after?.count ?? "unknown"})`);',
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
  add(1, 'await waitForSettled(seen || 1);');
  if (lost) {
    add(1, "expect(committed, 'commit must be observed before the reply is dropped').toBe(true);",
      `for (let attempt = 0; attempt < ${run.maxRetries}; attempt++) {`,
      '  const failuresBefore = failures;');
    emitSteps(adapter.retry, 2);
    add(2, 'await waitForSettled(seen || 1);');
    add(2, 'if (failures === failuresBefore) break;');
    add(1, '}');
  }
  if (slow) add(1, "expect(seen, 'expected the configured operation to be seen').toBeGreaterThan(0);",
    'await onDelivered.promise;');
  if (scenario === 'intent-twice') {
    emitSteps(adapter.intentAgain, 1);
    add(1, 'await waitForSettled(seen || 1);');
  }
  add(1, "expect(seen, 'expected the configured operation to be seen').toBeGreaterThan(0);",
    'const result = await observe();',
    'const count = result.count;',
    'console.log(`Saved results: ${count}`);',
    'expect(result.failedChecks).toEqual([]);',
    `expect(count).toBe(${expected});`);
  add(0, '});', '');
  return lines.join('\n');
}

export async function exportRun(runId: string, out: string, reportsDir = 'reports'): Promise<string> {
  const run = await readExecution(runId, reportsDir);
  if (run.verdict === 'UNVERIFIED' || run.observed === null) {
    throw new Error('Cannot export an unverified run; first obtain a verified observer result');
  }
  const source = await loadRunAdapter(run);
  if (run.minimization) assertBundledStore(source);
  const adapter = run.minimization ? applyRemovals(source.adapter, run.scenario, run.minimization.removed) : source.adapter;
  await mkdir(out, { recursive: true });
  const file = join(out, `${adapter.name}-${run.scenario}.spec.ts`);
  const exportPath = relative(process.cwd(), resolve(file)).replaceAll('\\', '/');
  await writeFile(file, renderSpec(adapter, run, exportPath));
  await writeRunReport({ ...run, exportPath }, reportsDir);
  return file;
}
