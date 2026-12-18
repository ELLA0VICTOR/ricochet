import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect, request, type Browser, type Page } from '@playwright/test';
import { appURL, render, renderHeaders, renderJSON, type AdapterSource, type Step, type TemplateVars } from './adapter-schema';
import { createObserver, readPath } from './observer';
import {
  attachScenario, defaultHoldMs, defaultMaxRetries, escapeRegex, restrictContext, type Scenario,
} from './scenarios';
import { Timeline, type TimelineEvent } from './timeline';

export type Verdict = 'PASS' | 'FAIL' | 'FLAKY' | 'UNVERIFIED';
export type Minimization = {
  sourceRunId: string;
  removed: string[];
  retained: string[];
  replays: number;
  completed: boolean;
};
export type Execution = {
  version: 1;
  runId: string;
  date: string;
  adapter: { name: string; path: string; sha256: string };
  scenario: Scenario;
  invariant: string;
  expected: number;
  observed: number | null;
  verdict: Verdict;
  note?: string;
  holdMs: number;
  maxRetries: number;
  exportPath: string;
  minimization?: Minimization;
  observerChecks?: { path: string; ok: boolean }[];
  timeline: TimelineEvent[];
};

const uiTimeout = 10_000;
const newRunId = () => `rc-${randomUUID()}`;

type AttemptOptions = {
  holdMs?: number;
  maxRetries?: number;
  reportsDir?: string;
};

async function previousText(page: Page, step: Step | undefined, vars: TemplateVars): Promise<string> {
  if (step?.action !== 'waitFor' || !step.selector || step.text !== undefined) return '';
  const locator = page.locator(render(step.selector, vars));
  return await locator.isVisible() ? locator.innerText({ timeout: uiTimeout }) : '';
}

function nextWait(steps: Step[], index: number) {
  return steps.slice(index + 1).find(step => step.action !== 'wait');
}

export async function runScenario(
  browser: Browser, source: AdapterSource, scenario: Scenario, options: AttemptOptions = {},
): Promise<Execution> {
  const { adapter } = source;
  const reportsDir = options.reportsDir ?? 'reports';
  const holdMs = options.holdMs ?? defaultHoldMs;
  const maxRetries = options.maxRetries ?? defaultMaxRetries;
  const date = new Date().toISOString();
  const timeline = new Timeline();
  const expected = adapter.expected * (scenario === 'intent-twice' ? 2 : 1);
  const runId = newRunId();
  const vars: TemplateVars = { runId };
  const api = await request.newContext({ timeout: 10_000 });
  let observed: number | null = null;
  let note: string | undefined;
  let stage = 'reset';
  let screenshotIndex = 0;
  let context: Awaited<ReturnType<Browser['newContext']>> | undefined;
  let fault: Awaited<ReturnType<typeof attachScenario>> | undefined;
  let observer: ReturnType<typeof createObserver> | undefined;
  try {
    for (const [index, reset] of adapter.reset.entries()) {
      const headers = renderHeaders(reset.headers, vars);
      if (reset.body !== undefined && !Object.keys(headers).some(key => key.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
      const res = await api.fetch(appURL(adapter.baseURL, reset.url, vars), {
        method: reset.method, headers,
        ...(reset.body === undefined ? {} : { data: renderJSON(reset.body, vars) }),
        maxRedirects: 0,
      });
      try {
        timeline.add('reset', { status: res.status(), note: `Reset ${index + 1}` });
        if (!res.ok()) {
          note = `Reset ${index + 1} returned HTTP ${res.status()}`;
          throw new Error(note);
        }
        if (reset.capture) {
          const body: unknown = await res.json();
          for (const [name, path] of Object.entries(reset.capture)) {
            const value = readPath(body, path);
            if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
              throw new Error(`Reset ${index + 1} capture "${name}" is not a scalar`);
            }
            vars[name] = String(value);
          }
        }
      } finally {
        await res.dispose();
      }
    }
    const screens = join(reportsDir, runId, 'screens');
    await mkdir(screens, { recursive: true });
    observer = createObserver(api, adapter, vars);
    const observe = observer.observe;
    let before: number | null = null;
    if (scenario === 'lost-ack') {
      stage = 'initial observer';
      before = await observe().catch(() => null);
      if (before !== null) timeline.add('observer-before', { count: before });
    }

    stage = 'browser setup';
    context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await restrictContext(context);
    const page = await context.newPage();
    page.setDefaultTimeout(uiTimeout);
    page.setDefaultNavigationTimeout(30_000);
    fault = await attachScenario({ page, adapter, scenario, runId, before, observe, timeline, holdMs });
    const controller = fault;

    async function playSteps(
      steps: Step[], phase: string, duringHold = false, afterStep?: (step: Step) => Promise<void>,
    ) {
      let prior = '';
      for (const [index, step] of steps.entries()) {
        stage = `${phase} step ${step.id}`;
        const label = `${phase}: ${step.id} (${step.action})`;
        let outcome: 'step' | 'step-blocked' | 'step-failed' = 'step';
        let stepNote: string | undefined;
        const select = (value: string) => page.locator(render(value, vars));
        try {
          if (step.action !== 'wait' && step.action !== 'waitFor') {
            prior = await previousText(page, nextWait(steps, index), vars);
          }
          if (duringHold && !['waitFor', 'wait'].includes(step.action)) {
            // A user can press during the hold, but a disabled control must not queue
            // a Playwright click that lands only after the response is delivered.
            if (step.action === 'fill') {
              const field = select(step.selector);
              if (!controller.held || !await field.isVisible() || !await field.isEditable()) {
                outcome = 'step-blocked';
                stepNote = 'Retry field was not editable before delivery';
              } else {
                try {
                  await field.fill(render(step.value, vars), { timeout: 500 });
                } catch {
                  outcome = 'step-blocked';
                  stepNote = 'Retry field could not be filled before delivery';
                }
              }
              continue;
            }
            if (step.action !== 'click') {
              outcome = 'step-blocked';
              stepNote = 'Only an immediate click or fill can be attempted during a held reply';
              continue;
            }
            const button = select(step.selector);
            const ready = controller.held && await button.isVisible() && await button.isEnabled();
            if (!ready || !controller.held || !await button.evaluate(el => {
              if (!(el instanceof HTMLElement) || el.matches(':disabled') || el.closest('[aria-disabled=true]')) return false;
              el.click();
              return true;
            }, undefined, { timeout: 500 })) {
              outcome = 'step-blocked';
              stepNote = 'Retry could not click before delivery (control disabled, hidden, or hold ended)';
            }
            continue;
          }
          switch (step.action) {
            case 'goto': await page.goto(appURL(adapter.baseURL, step.url, vars), { waitUntil: 'domcontentloaded' }); break;
            case 'reload': await page.reload({ waitUntil: 'domcontentloaded' }); break;
            case 'click': await select(step.selector).click(); break;
            case 'fill': await select(step.selector).fill(render(step.value, vars)); break;
            case 'press': await select(step.selector).press(render(step.key, vars)); break;
            case 'wait': await delay(step.ms); break;
            case 'waitFor': {
              const text = step.text === undefined ? undefined : render(step.text, vars);
              const timeout = uiTimeout + (scenario === 'slow-ack' ? holdMs : 0);
              if (!step.selector) {
                await expect(page.getByText(text!, { exact: true })).toBeVisible({ timeout });
                break;
              }
              const locator = select(step.selector).filter({ visible: true });
              if (text !== undefined) {
                await expect(locator).toHaveText(text, { timeout, useInnerText: true });
              } else {
                // The section 6 JSON gives no literal text. Assert newly rendered,
                // non-empty text instead of accepting stale status visibility.
                const stale = prior ? `(?!${escapeRegex(prior)}$)` : '';
                await expect(locator).toHaveText(new RegExp(`^${stale}[\\s\\S]*\\S[\\s\\S]*$`), {
                  timeout, useInnerText: true,
                });
              }
              break;
            }
          }
        } catch (error) {
          outcome = 'step-failed';
          stepNote = 'Browser step did not complete';
          throw error;
        } finally {
          const screenshot = `screens/${String(++screenshotIndex).padStart(2, '0')}-${step.id}.png`;
          let saved = false;
          try {
            await page.screenshot({
              path: join(reportsDir, runId, screenshot), timeout: uiTimeout, animations: 'disabled',
              mask: [page.locator('input, textarea, [contenteditable=true]')],
            });
            saved = true;
          } catch {
            timeline.add('note', { step: label, note: 'Screenshot unavailable' });
          }
          timeline.add(outcome, { step: label, ...(saved && { screenshot }), ...(stepNote && { note: stepNote }) });
        }
        await afterStep?.(step);
      }
    }

    let triedSlow = false;
    await playSteps(adapter.steps, 'Steps', false, async step => {
      if (scenario !== 'slow-ack' || triedSlow || !step.triggersOperation) return;
      triedSlow = true;
      if (await controller.waitForHold()) await playSteps(adapter.retry, 'Slow retry', true);
    });
    if (controller.seen > 0) await controller.waitForSettled(controller.seen);

    if (scenario === 'lost-ack' && controller.commitObserved && !controller.routeFailed) {
      for (let i = 1; i <= maxRetries && adapter.retry.length; i++) {
        const failuresBefore = controller.failureCount;
        await playSteps(adapter.retry, `Retry ${i}`);
        if (controller.seen > 0) await controller.waitForSettled(controller.seen);
        // A non-2xx response is still a delivered reply (not another lost ack).
        if (controller.failureCount === failuresBefore) break;
      }
    } else if (scenario === 'intent-twice') {
      await playSteps(adapter.intentAgain, 'Second intent');
      if (controller.seen > 0) await controller.waitForSettled(controller.seen);
    }

    await controller.finishFault();
    stage = 'final observer';
    if (scenario === 'lost-ack' && !controller.commitObserved) note = 'Commit not observed before abort';
    else if (controller.routeFailed) note = 'Fault injection did not complete';
    else if (scenario === 'slow-ack' && (!controller.delivered || !triedSlow)) {
      note = 'Slow-ack needs a matched operation and a triggersOperation step';
    } else if (!controller.seen) note = 'The configured operation was not seen';
    else if (!adapter.observer) note = 'No observer configured';
    else {
      observed = await observe();
      if (observed !== null) timeline.add('observer-final', { count: observed });
      const failed = observer.checks().filter(check => !check.ok).map(check => check.path);
      if (failed.length) note = `Observer check failed: ${failed.join(', ')}`;
    }
  } catch {
    if (scenario === 'lost-ack' && fault && !fault.commitObserved) note = 'Commit not observed before abort';
    else note ??= `Run could not verify the invariant (${stage})`;
  } finally {
    await context?.close();
    await api.dispose();
  }

  if (note) timeline.add('note', { note });
  const observerChecks = observer?.checks();
  return {
    version: 1, runId, date, adapter: { name: adapter.name, path: source.path, sha256: source.sha256 },
    scenario, invariant: adapter.invariant, expected, observed, note, holdMs, maxRetries,
    verdict: observed === null ? 'UNVERIFIED' : observed === expected && !note?.startsWith('Observer check failed') ? 'PASS' : 'FAIL',
    exportPath: `exported/${adapter.name}-${scenario}.spec.ts`,
    ...(observerChecks?.length ? { observerChecks } : {}),
    timeline: timeline.events,
  };
}

export function summarizeRuns(runs: Execution[]): { verdict: Verdict; counts: (number | null)[] } {
  const pass = runs.some(run => run.verdict === 'PASS');
  const fail = runs.some(run => run.verdict === 'FAIL');
  return {
    verdict: pass && fail ? 'FLAKY' : fail ? 'FAIL' : pass ? 'PASS' : 'UNVERIFIED',
    counts: runs.map(run => run.observed),
  };
}

export { chromium };
