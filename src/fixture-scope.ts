import { resolve } from 'node:path';
import type { AdapterSource, Step } from './adapter-schema';

export const storeOrigin = 'http://localhost:4100';
export const storeModes = ['buggy', 'fixed', 'naive'] as const;
export type StoreMode = typeof storeModes[number];

const fixtureNames = ['store-checkout', 'store-checkout-padded'];
const checkout = '/?customer={{runId}}';
const targets: Partial<Record<Step['action'], string[]>> = {
  click: ['[data-testid=place-order]', '[data-testid=buy-again]'],
  waitFor: ['[data-testid=status]'],
  fill: ['[data-testid=quantity-preview]'],
};

export function assertBundledStore({ adapter, path }: AdapterSource): void {
  if (!fixtureNames.includes(adapter.name) || resolve(path) !== resolve(`adapters/${adapter.name}.json`)
    || adapter.baseURL !== storeOrigin || adapter.operation.method !== 'POST' || adapter.operation.urlPattern !== '/api/orders'
    || adapter.reset.length !== 1 || adapter.reset[0].method !== 'POST' || adapter.reset[0].url !== '/__test/reset'
    || adapter.observer?.count !== 'orders.length' || adapter.observer.url !== '/__test/orders?customer={{runId}}') {
    throw new Error('This minimizer is limited to Ricochet’s bundled store fixture adapters');
  }
  for (const step of [...adapter.steps, ...adapter.retry, ...adapter.intentAgain]) {
    if (step.action === 'goto' && [checkout, `${checkout}&previewQuantity=1`].includes(step.url)) continue;
    if (step.action === 'wait') continue;
    if ('selector' in step && step.selector && targets[step.action]?.includes(step.selector)) continue;
    throw new Error(`Step "${step.id}" is outside the built-in store fixture flow`);
  }
}

export async function localFixtureMode(): Promise<StoreMode | null> {
  try {
    const response = await fetch(storeOrigin, { redirect: 'error', signal: AbortSignal.timeout(1_500) });
    if (!response.ok) return null;
    const html = await response.text();
    if (!html.includes('<title>Ricochet Fixture Store</title>')) return null;
    return storeModes.find(mode => html.includes(`data-mode="${mode}" data-test-hooks="1"`)) ?? null;
  } catch {
    return null;
  }
}
