import { setTimeout as sleep } from 'node:timers/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { isLoopbackURL, type Adapter } from './adapter-schema';
import type { Timeline } from './timeline';

export const scenarios = ['baseline', 'lost-ack', 'slow-ack', 'intent-twice'] as const;
export type Scenario = typeof scenarios[number];
export const defaultHoldMs = 4_000;
export const defaultMaxRetries = 2;

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function operationRegex(pattern: string): RegExp {
  return new RegExp(`^${pattern.split('*').map(escapeRegex).join('.*')}$`);
}

export async function restrictContext(context: BrowserContext) {
  await context.route('**/*', route => {
    const req = route.request();
    if (isLoopbackURL(req.url())) return route.continue();
    // Avoid broken-image retry loops without making an outbound request.
    if (req.resourceType() === 'image') {
      return route.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64') });
    }
    return route.abort('blockedbyclient');
  });
  await context.routeWebSocket('**/*', socket => {
    const localURL = socket.url().replace(/^ws(s?):/, 'http$1:');
    if (isLoopbackURL(localURL)) socket.connectToServer();
    else void socket.close();
  });
}

export async function attachScenario(options: {
  page: Page; adapter: Adapter; scenario: Scenario; runId: string;
  observe: () => Promise<number | null>; before: number | null; timeline: Timeline; holdMs: number;
}) {
  const { page, adapter, scenario, runId, observe, before, timeline, holdMs } = options;
  const pathname = operationRegex(adapter.operation.urlPattern);
  const origin = new URL(adapter.baseURL).origin;
  const routeMatch = (url: URL) => url.origin === origin && pathname.test(url.pathname);
  let failureCount = 0;
  let seen = 0;
  let commitObserved = false;
  let held = false;
  let routeFailed = false;
  let delivered = false;
  let settledCount = 0;
  const settledRequests = new WeakSet<object>();
  const onHeld = Promise.withResolvers<boolean>();
  const onFirstDone = Promise.withResolvers<void>();

  const isOperation = (req: { method(): string; url(): string }) =>
    req.method() === adapter.operation.method && routeMatch(new URL(req.url()));
  const settle = (req: { method(): string; url(): string }) => {
    if (isOperation(req) && !settledRequests.has(req)) {
      settledRequests.add(req);
      settledCount++;
    }
  };
  page.on('response', response => settle(response.request()));
  page.on('requestfailed', req => {
    if (isOperation(req)) failureCount++;
    settle(req);
  });
  await page.route(routeMatch, async route => {
    const req = route.request();
    if (req.method() !== adapter.operation.method) return route.continue();
    const first = ++seen === 1;
    const requestId = `${runId}-${seen}`;
    const headers = { ...req.headers(), 'x-ricochet-request-id': requestId };
    timeline.add('request', { requestId });
    if (!first || (scenario !== 'lost-ack' && scenario !== 'slow-ack')) return route.continue({ headers });

    try {
      const response = await route.fetch({ headers, maxRedirects: 0, timeout: 10_000 });
      timeline.add('request-fetched', { requestId, status: response.status() });
      if (scenario === 'lost-ack') {
        const after = await observe().catch(() => null);
        commitObserved = before !== null && after !== null && after > before;
        timeline.add(commitObserved ? 'commit-observed' : 'commit-not-observed', {
          requestId, ...(after === null ? {} : { count: after }),
        });
        await response.dispose();
        timeline.add('reply-dropped', { requestId });
        await route.abort('connectionreset');
      } else {
        held = true;
        timeline.add('reply-held', { requestId, holdMs });
        onHeld.resolve(true);
        await sleep(holdMs);
        held = false;
        await route.fulfill({ response });
        delivered = true;
        timeline.add('reply-delivered', { requestId, status: response.status() });
        await response.dispose();
      }
    } catch {
      held = false;
      routeFailed = true;
      onHeld.resolve(false);
      timeline.add('note', { requestId, note: 'Fault injection did not complete' });
      await route.abort('failed').catch(() => {});
    } finally {
      onFirstDone.resolve();
    }
  });

  return {
    get seen() { return seen; },
    get failureCount() { return failureCount; },
    get commitObserved() { return commitObserved; },
    get held() { return held; },
    get delivered() { return delivered; },
    get routeFailed() { return routeFailed; },
    get settledCount() { return settledCount; },
    async waitForSettled(target: number) {
      const deadline = Date.now() + 10_000;
      while (settledCount < target) {
        if (Date.now() > deadline) return false;
        await sleep(20);
      }
      return true;
    },
    async waitForHold() {
      const timeout = AbortSignal.timeout(8_000);
      return Promise.race([onHeld.promise, new Promise<false>(resolve =>
        timeout.addEventListener('abort', () => resolve(false), { once: true }))]);
    },
    async finishFault() {
      if (seen && (scenario === 'lost-ack' || scenario === 'slow-ack')) await onFirstDone.promise;
    },
  };
}
