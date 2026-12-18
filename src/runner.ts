import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect, request, type Browser, type Page } from '@playwright/test';
import { appURL, render, type AdapterSource, type Step } from './adapter-schema';
import { createObserver } from './observer';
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
  timeline: TimelineEvent[];
};

const uiTimeout = 6_000;
const newRunId = () => `rc-${randomUUID()}`;

type AttemptOptions = {
  holdMs?: number;
  maxRetries?: number;
  reportsDir?: string;
};

async function previousText(page: Page, step: Step | undefined, runId: string): Promise<string> {
  if (step?.action !== 'waitFor' || !step.selector || step.text !== undefined) return '';
  const locator = page.locator(render(step.selector, runId));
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
  const resetNeedsId = adapter.reset.some(item => item.url.includes('{{runId}}'));
  let runId = resetNeedsId ? newRunId() : '';
  const api = await request.newContext({ timeout: 10_000 });
  let observed: number | null = null;
  let note: string | undefined;
  let stage = 'reset';
  let screenshotIndex = 0;
  let context: Awaited<ReturnType<Browser['newContext']>> | undefined;
  let fault: Awaited<ReturnType<typeof attachScenario>> | undefined;
  try {
    for (const [index, reset] of adapter.reset.entries()) {
      const res = await api.fetch(appURL(adapter.baseURL, reset.url, runId), {
        method: reset.method, maxRedirects: 0,
      });
      try {
        timeline.add('reset', { status: res.status(), note: `Reset ${index + 1}` });
        if (!res.ok()) {
          note = `Reset ${index + 1} returned HTTP ${res.status()}`;
          throw new Error(note);
        }
      } finally {
        await res.dispose();
      }
    }
    runId ||= newRunId();
    const screens = join(reportsDir, runId, 'screens');
    await mkdir(screens, { recursive: true });
    const observe = createObserver(api, adapter, runId);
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
    page.setDefaultNavigationTimeout(10_000);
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
        const select = (value: string) => page.locator(render(value, runId));
        try {
          if (step.action !== 'wait' && step.action !== 'waitFor') {
            prior = await previousText(page, nextWait(steps, index), runId);
          }
          if (duringHold && !['waitFor', 'wait'].includes(step.action)) {
            // A user can press during the hold, but a disabled control must not queue
            // a Playwright click that lands only after the response is delivered.
            if (step.action !== 'click') {
              outcome = 'step-blocked';
              stepNote = 'Only an immediate click can be attempted during a held reply';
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
            case 'goto': await page.goto(appURL(adapter.baseURL, step.url, runId)); break;
            case 'click': await select(step.selector).click(); break;
            case 'fill': await select(step.selector).fill(render(step.value, runId)); break;
            case 'press': await select(step.selector).press(render(step.key, runId)); break;
            case 'wait': await delay(step.ms); break;
            case 'waitFor': {
              const text = step.text === undefined ? undefined : render(step.text, runId);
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

    if (scenario === 'lost-ack' && controller.commitObserved && !controller.routeFailed) {
      for (let i = 1; i <= maxRetries && adapter.retry.length; i++) {
        const failuresBefore = controller.failureCount;
        await playSteps(adapter.retry, `Retry ${i}`);
        // A non-2xx response is still a delivered reply (not another lost ack).
        if (controller.failureCount === failuresBefore) break;
      }
    } else if (scenario === 'intent-twice') {
      await playSteps(adapter.intentAgain, 'Second intent');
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
    }
  } catch {
    if (scenario === 'lost-ack' && fault && !fault.commitObserved) note = 'Commit not observed before abort';
    else note ??= `Run could not verify the invariant (${stage})`;
  } finally {
    await context?.close();
    await api.dispose();
  }

  runId ||= newRunId();
  if (note) timeline.add('note', { note });
  return {
    version: 1, runId, date, adapter: { name: adapter.name, path: source.path, sha256: source.sha256 },
    scenario, invariant: adapter.invariant, expected, observed, note, holdMs, maxRetries,
    verdict: observed === null ? 'UNVERIFIED' : observed === expected ? 'PASS' : 'FAIL',
    exportPath: `exported/${adapter.name}-${scenario}.spec.ts`,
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
