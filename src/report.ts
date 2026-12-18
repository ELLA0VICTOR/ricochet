import { mkdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { summarizeRuns, type Execution, type Verdict } from './runner';
import { scenarios, type Scenario } from './scenarios';
import type { EventKind, TimelineEvent } from './timeline';

const labels: Record<EventKind, string> = {
  reset: 'Reset', 'observer-before': 'Initial observer', request: 'Request',
  'request-fetched': 'Response fetched', 'commit-observed': 'Commit observed',
  'commit-not-observed': 'Commit not observed', 'reply-dropped': 'Reply dropped',
  'reply-held': 'Reply held', 'reply-delivered': 'Reply delivered', step: 'UI step',
  'step-blocked': 'UI step blocked', 'step-failed': 'UI step failed',
  'observer-final': 'Final observer', note: 'Note',
};
const css = `
:root { color-scheme: light; font: 16px/1.55 system-ui, sans-serif; background:#edf1f7; color:#162438 }
* { box-sizing:border-box } body { margin:0; padding:34px 24px } main { max-width:1160px; margin:auto }
a { color:#294a9d; text-underline-offset:3px } h1,h2,h3,p { margin:0 } h1 { font-size:clamp(2rem,4vw,3.2rem); line-height:1.12 }
h2 { font-size:1.4rem; margin-bottom:14px } header { margin-bottom:24px } .eyebrow { color:#435884; font-weight:800; letter-spacing:.13em; font-size:.83rem; text-transform:uppercase }
.meta { color:#526179; margin-top:6px } .card { background:white; border:1px solid #d4ddea; border-radius:16px; padding:22px 26px; margin-bottom:20px }
.badge { display:inline-block; font-weight:800; padding:3px 10px; border-radius:8px; letter-spacing:.03em }
.pass { background:#d9f3e2; color:#12542e } .fail { background:#ffe1e3; color:#842334 }
.flaky { background:#fff0c6; color:#694600 } .unverified { background:#e6ebf3; color:#3b4a64 }
.banner { margin-bottom:14px; font-size:1.4rem } .invariant { font-size:1.24rem; margin-bottom:12px }
.totals { display:flex; gap:26px; flex-wrap:wrap; margin:14px 0 } .totals strong { font-size:1.55rem; margin-left:5px }
code { overflow-wrap:anywhere } .timeline { list-style:none; margin:0 0 0 9px; padding:0 0 0 22px; border-left:2px solid #a5b7dd }
.timeline li { position:relative; padding:0 0 22px } .timeline li::before { content:""; position:absolute; left:-29px; top:.55em; height:12px; width:12px; border-radius:50%; background:#395da7 }
.timeline img { display:block; width:min(420px,100%); border:1px solid #d4ddea; border-radius:8px; margin-top:8px }
.clock { font-variant-numeric:tabular-nums; font-weight:700; color:#435884; margin-right:8px }
table { width:100%; border-collapse:collapse } th,td { padding:13px 12px; border-bottom:1px solid #d4ddea; text-align:left; vertical-align:top }
th { color:#435884 } tbody tr:last-child td { border:0 } .small { font-size:.88rem } .scroll { overflow:auto }
`;

function escape(value: unknown): string {
  const html: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => html[character]);
}

function htmlPath(path: string) {
  return path.replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/');
}

function page(title: string, body: string) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><style>${css}</style></head><body><main>${body}</main></body></html>\n`;
}

function badge(verdict: Verdict) {
  return `<span class="badge ${verdict.toLowerCase()}">${verdict}</span>`;
}

function event(event: TimelineEvent) {
  const image = event.screenshot ? htmlPath(event.screenshot) : null;
  const detail = [
    event.step && escape(event.step),
    event.requestId && `Request <code>${escape(event.requestId)}</code>`,
    event.count !== undefined && `Saved count: ${event.count}`,
    event.holdMs !== undefined && `Hold: ${event.holdMs} ms`,
    event.status !== undefined && `HTTP ${event.status}`,
    event.note && escape(event.note),
  ].filter(Boolean).join(' · ');
  return `<li><span class="clock">+${event.atMs} ms</span><strong>${labels[event.kind]}</strong>
${detail ? `<p class="meta">${detail}</p>` : ''}
${image ? `<a href="${image}"><img loading="lazy" src="${image}" alt="Screenshot after ${escape(event.step ?? 'step')}"></a>` : ''}</li>`;
}

export async function writeRunReport(run: Execution, reportsDir = 'reports') {
  const folder = join(reportsDir, run.runId);
  await mkdir(folder, { recursive: true });
  const source = htmlPath(relative(resolve(folder), resolve(run.exportPath)));
  const title = `${run.adapter.name} · ${run.scenario}`;
  const body = `<header><p class="eyebrow">Ricochet / Execution</p><h1>${escape(title)}</h1>
<p class="meta"><code>${escape(run.runId)}</code> · ${escape(run.date)}</p></header>
<section class="card"><div class="banner">${badge(run.verdict)}</div>
<p class="invariant">${escape(run.invariant)}</p>
${run.scenario === 'intent-twice' ? '<p>Negative control: both deliberate intents must count.</p>' : ''}
<div class="totals"><span>Expected <strong>${run.expected}</strong></span>
<span>Observed <strong>${run.observed ?? '—'}</strong></span></div>
${run.note ? `<p>${escape(run.note)}</p>` : ''}
${run.observerChecks?.length ? `<p class="meta">Observer checks: ${escape(run.observerChecks.map(check => `${check.path} ${check.ok ? 'matched' : 'did not match'}`).join(', '))}</p>` : ''}
${run.minimization ? `<p class="meta"><strong>${run.minimization.completed ? 'Minimal over the recorded steps' : 'Replay cap reached; not all remaining steps checked'}</strong>
· ${run.minimization.replays} replays · Removed: ${escape(run.minimization.removed.join(', ') || 'none')}
· Retained: ${escape(run.minimization.retained.join(', '))}</p>` : ''}
<p class="meta">Export path: <a href="${source}"><code>${escape(run.exportPath)}</code></a> · <a href="execution.json">Execution JSON</a></p></section>
<section class="card"><h2>Vertical timeline</h2><ol class="timeline">${run.timeline.map(event).join('\n')}</ol></section>`;
  await Promise.all([
    writeFile(join(folder, 'index.html'), page(title, body)),
    writeFile(join(folder, 'execution.json'), `${JSON.stringify(run, null, 2)}\n`),
  ]);
}

export async function writeScanReport(
  name: string, rows: Record<Scenario, Execution[]>, reportsDir = 'reports', caption = '',
) {
  const title = `${name} · scenario scan`;
  const body = `<header><p class="eyebrow">Ricochet / Scenario scan</p><h1>${escape(title)}</h1>
<p class="meta">${escape(caption || 'Counts come from saved application state, not the browser response.')}</p></header>
<section class="card scroll"><table><thead><tr><th>Scenario</th><th>Verdict</th><th>Expected</th><th>Observed</th><th>Run evidence</th></tr></thead>
<tbody>${scenarios.map(scenario => {
    const runs = rows[scenario];
    const { verdict, counts } = summarizeRuns(runs);
    const links = runs.map(run =>
      `<a href="${htmlPath(`${run.runId}/index.html`)}"><code>${escape(run.runId)}</code></a>${run.note ? ` (${escape(run.note)})` : ''}`,
    ).join('<br>');
    return `<tr><td><strong>${scenario}</strong></td><td>${badge(verdict)}</td><td>${runs[0]?.expected ?? '—'}</td>
<td>${counts.map(count => count ?? '—').join(', ')}</td><td class="small">${links || '—'}</td></tr>`;
  }).join('\n')}</tbody></table></section>`;
  await mkdir(reportsDir, { recursive: true });
  const file = join(reportsDir, `scan-${name}.html`);
  await writeFile(file, page(title, body));
  return file;
}
