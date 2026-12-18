import type { APIRequestContext } from '@playwright/test';
import { appURL, render, renderHeaders, type Adapter, type TemplateVars } from './adapter-schema';

export function readPath(body: unknown, path: string): unknown {
  let value = body;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) {
      throw new Error(`JSON path "${path}" was not found`);
    }
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

export function readCount(body: unknown, path: string): number {
  const value = readPath(body, path);
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`JSON count path "${path}" did not resolve to a non-negative integer`);
  }
  return value;
}

export function createObserver(request: APIRequestContext, adapter: Adapter, vars: TemplateVars) {
  let lastChecks: { path: string; ok: boolean }[] = [];
  const observe = async (): Promise<number | null> => {
    if (!adapter.observer) return null;
    const spec = adapter.observer;
    const response = await request.get(appURL(adapter.baseURL, spec.url, vars), {
      headers: renderHeaders(spec.headers, vars),
      maxRedirects: 0, timeout: 5_000,
    });
    try {
      if (!response.ok()) throw new Error(`Observer returned HTTP ${response.status()}`);
      const body: unknown = await response.json();
      let count: number;
      if (spec.filter) {
        const items = readPath(body, spec.count);
        if (!Array.isArray(items)) throw new Error(`Observer filter path "${spec.count}" is not an array`);
        const needle = render(spec.filter.contains, vars);
        count = items.filter(item => {
          try {
            const value = readPath(item, spec.filter!.path);
            if (typeof value !== 'string' || !value.includes(needle)) return false;
            return Object.entries(spec.filter!.equals ?? {}).every(([path, expected]) =>
              readPath(item, path) === render(expected, vars));
          } catch {
            return false;
          }
        }).length;
      } else {
        count = readCount(body, spec.count);
      }
      lastChecks = Object.entries(spec.equals ?? {}).map(([path, expected]) => {
        try {
          const actual = readPath(body, path);
          return { path, ok: actual === (typeof expected === 'string' ? render(expected, vars) : expected) };
        } catch {
          return { path, ok: false };
        }
      });
      return count;
    } finally {
      await response.dispose();
    }
  };
  return { observe, checks: () => lastChecks };
}
