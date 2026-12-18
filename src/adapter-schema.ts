import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { z } from 'zod';

const nonempty = z.string().trim().min(1);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/i, 'Use only letters, numbers and hyphens');
const method = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const template = /\{\{[A-Za-z_][\w-]*\}\}/;
const path = z.string().refine(
  value => /^\/(?!\/)[^\r\n\\]*$/.test(value) && !/\{\{(?![A-Za-z_][\w-]*\}\})/.test(value),
  'Use a root-relative URL with no backslashes; templates must be {{name}}',
);
const stepBase = { id, triggersOperation: z.boolean().optional() };
const stepSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...stepBase, action: z.literal('goto'), url: path }),
  z.strictObject({ ...stepBase, action: z.literal('reload') }),
  z.strictObject({ ...stepBase, action: z.literal('click'), selector: nonempty }),
  z.strictObject({ ...stepBase, action: z.literal('fill'), selector: nonempty, value: z.string() }),
  z.strictObject({ ...stepBase, action: z.literal('press'), selector: nonempty, key: nonempty }),
  z.strictObject({ ...stepBase, action: z.literal('waitFor'), selector: nonempty.optional(), text: nonempty.optional() }),
  z.strictObject({ ...stepBase, action: z.literal('wait'), ms: z.number().int().min(0).max(60_000) }),
]);

export function isLoopbackURL(value: string): boolean {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol)
      && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      && !url.username && !url.password;
  } catch {
    return false;
  }
}

const countPath = z.string().regex(
  /^(?:[a-zA-Z_$][\w$]*|\d+)(?:\.(?:[a-zA-Z_$][\w$]*|\d+))*$/,
  'Use a dotted path such as orders.length',
);
const headerName = z.string().regex(/^[A-Za-z0-9-]+$/, 'Use an HTTP header name');
const headers = z.record(headerName, z.string());
const captureName = z.string().regex(/^[A-Za-z_][\w-]*$/, 'Use a template variable name');
const resetItem = z.strictObject({
  method,
  url: path,
  headers: headers.optional(),
  body: z.unknown().optional(),
  capture: z.record(captureName, countPath).optional(),
});
const filter = z.strictObject({
  path: countPath,
  contains: z.string(),
  equals: z.record(countPath, z.string()).optional(),
});
const observer = z.strictObject({
  method: z.literal('GET'),
  url: path,
  headers: headers.optional(),
  count: countPath,
  filter: filter.optional(),
  equals: z.record(countPath, z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

export const adapterSchema = z.strictObject({
  name: id,
  baseURL: z.string().refine(value => {
    if (!isLoopbackURL(value)) return false;
    const url = new URL(value);
    return url.pathname === '/' && !url.search && !url.hash;
  }, 'Use a local HTTP(S) origin such as http://localhost:4100'),
  invariant: nonempty.refine(value => !/[\r\n]/.test(value), 'Use a single-line invariant'),
  reset: z.array(resetItem),
  operation: z.strictObject({
    method,
    urlPattern: path.refine(value => !/[?#{}]/.test(value), 'Use a pathname or * glob; omit query and fragment'),
  }),
  steps: z.array(stepSchema).min(1),
  retry: z.array(stepSchema),
  observer: observer.optional(),
  expected: z.number().int().nonnegative(),
  intentAgain: z.array(stepSchema),
}).superRefine((adapter, ctx) => {
  const ids = new Set<string>();
  for (const phase of ['steps', 'retry', 'intentAgain'] as const) {
    adapter[phase].forEach((step, index) => {
      if (ids.has(step.id)) {
        ctx.addIssue({ code: 'custom', path: [phase, index, 'id'], message: `Duplicate step id "${step.id}"` });
      }
      ids.add(step.id);
      if (step.action === 'waitFor' && !step.text && !step.selector) {
        ctx.addIssue({ code: 'custom', path: [phase, index], message: 'waitFor needs selector, text, or both' });
      }
    });
  }
});

export type Adapter = z.infer<typeof adapterSchema>;
export type Step = z.infer<typeof stepSchema>;
export type AdapterSource = { adapter: Adapter; path: string; sha256: string };
export type TemplateVars = Record<string, string>;

export function render(value: string, vars: TemplateVars | string): string {
  const values: TemplateVars = typeof vars === 'string' ? { runId: vars } : vars;
  const result = value.replace(/\{\{([A-Za-z_][\w-]*)\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw new Error(`Unknown template variable {{${key}}}`);
    return values[key];
  });
  if (/\{\{[^{}]*\}\}/.test(result)) throw new Error(`Malformed template in "${value}"`);
  return result;
}

export function renderJSON(value: unknown, vars: TemplateVars): unknown {
  if (typeof value === 'string') return render(value, vars);
  if (Array.isArray(value)) return value.map(item => renderJSON(item, vars));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, renderJSON(item, vars)]));
  }
  return value;
}

export function renderHeaders(values: Record<string, string> | undefined, vars: TemplateVars): Record<string, string> {
  return Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [key, render(value, vars)]));
}

export function appURL(origin: string, path: string, vars: TemplateVars | string): string {
  const url = new URL(render(path, vars), origin);
  if (url.origin !== new URL(origin).origin || !isLoopbackURL(url.href)) {
    throw new Error('An adapter URL must stay on its local origin');
  }
  return url.href;
}

export async function loadAdapter(file: string): Promise<AdapterSource> {
  const absolute = resolve(file);
  let raw: string;
  let value: unknown;
  try {
    raw = await readFile(absolute, 'utf8');
    value = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (error) {
    const detail = error instanceof SyntaxError ? 'invalid JSON' : 'cannot read file';
    throw new Error(`Bad adapter "${file}": ${detail}`);
  }
  const result = adapterSchema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
    throw new Error(`Bad adapter "${file}":\n${issues.map(issue => `  - ${issue}`).join('\n')}`);
  }
  return {
    adapter: result.data,
    path: relative(process.cwd(), absolute),
    sha256: createHash('sha256').update(raw.replaceAll('\r\n', '\n')).digest('hex'),
  };
}
