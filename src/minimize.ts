import { type Adapter, type Step } from './adapter-schema';
import { loadRunAdapter, readExecution } from './execution';
import { assertBundledStore, localFixtureMode } from './fixture-scope';
import { writeRunReport } from './report';
import { chromium, runScenario, type Execution } from './runner';
import type { Scenario } from './scenarios';

export const replayCap = 30;
const checksPerRemoval = 3;
type Phase = 'steps' | 'retry' | 'intentAgain';
type Evidence = Pick<Execution, 'verdict' | 'observed' | 'expected'>;

function phases(scenario: Scenario): Phase[] {
  return scenario === 'intent-twice' ? ['steps', 'intentAgain']
    : scenario === 'lost-ack' || scenario === 'slow-ack' ? ['steps', 'retry'] : ['steps'];
}

function isTrigger(adapter: Adapter, step: Step) {
  if (step.triggersOperation) return true;
  if (step.action !== 'click' && step.action !== 'press') return false;
  // The original section 6 adapter does not mark its repeat click as a trigger.
  return [...adapter.steps, ...adapter.intentAgain].some(marked => marked.triggersOperation
    && marked.action === step.action && marked.selector === step.selector);
}

export function applyRemovals(adapter: Adapter, scenario: Scenario, removed: string[]): Adapter {
  const active = phases(scenario);
  const removable = new Set(active.flatMap(phase => adapter[phase])
    .filter(step => !isTrigger(adapter, step)).map(step => step.id));
  if (removed.some(id => !removable.has(id))) throw new Error('Removal included a trigger or an inactive step');
  const filtered = { ...adapter };
  for (const phase of active) filtered[phase] = adapter[phase].filter(step => !removed.includes(step.id));
  if (!filtered.steps.length) throw new Error('Minimization cannot remove every initial step');
  return filtered;
}

export async function minimizeRecorded<T extends Evidence>(options: {
  adapter: Adapter;
  scenario: Scenario;
  recorded: ReadonlySet<string>;
  initial: Evidence;
  replay: (candidate: Adapter) => Promise<T>;
  onAttempt?: (id: string, kept: boolean, checks: T[]) => void;
}) {
  const { adapter, scenario, initial, recorded, replay, onAttempt } = options;
  if (initial.verdict !== 'FAIL' || initial.observed === null || initial.observed === initial.expected) {
    throw new Error('Minimization requires a verified FAIL run');
  }
  const ordered = phases(scenario).flatMap(phase => adapter[phase]);
  const candidates = ordered.filter(step => recorded.has(step.id) && !isTrigger(adapter, step));
  const removed: string[] = [];
  let replays = 0;
  let best: T | undefined;
  let completed = true;
  const tried = new Set<string>();

  // Reconsider earlier rejected steps after a successful removal.
  search: while (true) {
    for (const step of candidates) {
      if (removed.includes(step.id)) continue;
      const attempt = [...removed, step.id];
      const key = JSON.stringify([...attempt].sort());
      if (tried.has(key)) continue;
      const candidate = applyRemovals(adapter, scenario, attempt);
      if (replays + checksPerRemoval > replayCap) {
        completed = false;
        break search;
      }
      tried.add(key);
      const checks: T[] = [];
      for (let i = 0; i < checksPerRemoval; i++) {
        checks.push(await replay(candidate));
        replays++;
      }
      const kept = checks.every(outcome => outcome.verdict === 'FAIL' && outcome.expected === initial.expected
        && outcome.observed === initial.observed);
      onAttempt?.(step.id, kept, checks);
      if (kept) {
        removed.push(step.id);
        best = checks[checks.length - 1];
        continue search;
      }
    }
    break;
  }
  const retained = ordered.filter(step => recorded.has(step.id) && !removed.includes(step.id)).map(step => step.id);
  return { best, removed, retained, replays, completed };
}

export async function minimizeRun(runId: string, reportsDir = 'reports'): Promise<Execution> {
  const initial = await readExecution(runId, reportsDir);
  if (initial.minimization) throw new Error('Minimize the original recorded run, not an already minimized result');
  if (initial.verdict !== 'FAIL' || initial.observed === null) throw new Error('Minimization requires a verified FAIL run');
  const source = await loadRunAdapter(initial);
  assertBundledStore(source);
  if (!await localFixtureMode()) throw new Error('Start the bundled store with TEST_HOOKS=1 before minimizing');
  const recorded = new Set(initial.timeline.flatMap(event => {
    if (event.kind !== 'step' && event.kind !== 'step-blocked') return [];
    const id = event.step?.match(/:\s+([\w-]+)\s+\(/)?.[1];
    return id ? [id] : [];
  }));
  const browser = await chromium.launch();
  try {
    const result = await minimizeRecorded({
      adapter: source.adapter, scenario: initial.scenario, recorded, initial,
      replay: adapter => runScenario(browser, { ...source, adapter }, initial.scenario, {
        reportsDir, holdMs: initial.holdMs, maxRetries: initial.maxRetries,
      }),
      onAttempt: (id, kept, checks) => console.log(
        `${kept ? 'Removed' : 'Kept'} ${id}: ${checks.map(run => `${run.verdict} (${run.observed ?? '—'})`).join(', ')}`,
      ),
    });
    const { best, ...metadata } = result;
    const run: Execution = { ...(best ?? initial), minimization: { sourceRunId: runId, ...metadata } };
    await writeRunReport(run, reportsDir);
    return run;
  } finally {
    await browser.close();
  }
}
