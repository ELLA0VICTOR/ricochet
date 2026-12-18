import type { APIRequestContext } from '@playwright/test';
import { appURL, type Adapter } from './adapter-schema';

export function readCount(body: unknown, path: string): number {
  let value = body;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) {
      throw new Error(`Observer count path "${path}" was not found`);
    }
    value = (value as Record<string, unknown>)[key];
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Observer count path "${path}" did not resolve to a non-negative integer`);
  }
  return value;
}

export function createObserver(request: APIRequestContext, adapter: Adapter, runId: string) {
  return async (): Promise<number | null> => {
    if (!adapter.observer) return null;
    const response = await request.get(appURL(adapter.baseURL, adapter.observer.url, runId), {
      maxRedirects: 0, timeout: 5_000,
    });
    try {
      if (!response.ok()) throw new Error(`Observer returned HTTP ${response.status()}`);
      return readCount(await response.json(), adapter.observer.count);
    } finally {
      await response.dispose();
    }
  };
}
