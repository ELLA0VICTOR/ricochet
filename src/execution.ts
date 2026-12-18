import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { loadAdapter } from './adapter-schema';
import type { Execution } from './runner';
import { scenarios } from './scenarios';

const runIdSchema = z.string().regex(/^rc-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
const stepId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/i);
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
  minimization: z.object({
    sourceRunId: runIdSchema,
    removed: z.array(stepId), retained: z.array(stepId), replays: z.number().int().min(0).max(30),
    completed: z.boolean(),
  }).optional(),
  observerChecks: z.array(z.object({ path: z.string(), ok: z.boolean() })).optional(),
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

export async function readExecution(runId: string, reportsDir = 'reports'): Promise<Execution> {
  if (!runIdSchema.safeParse(runId).success) throw new Error('Use a Ricochet run ID (rc-<uuid>)');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(join(reportsDir, runId, 'execution.json'), 'utf8'));
  } catch {
    throw new Error(`No readable execution.json for run "${runId}"`);
  }
  const result = executionSchema.safeParse(parsed);
  if (!result.success || result.data.runId !== runId) throw new Error(`Invalid execution data for run "${runId}"`);
  return result.data;
}

export async function loadRunAdapter(run: Execution) {
  const source = await loadAdapter(run.adapter.path);
  if (source.adapter.name !== run.adapter.name || source.sha256 !== run.adapter.sha256) {
    throw new Error('The adapter changed since this run; rerun the scenario before exporting or minimizing');
  }
  return source;
}
