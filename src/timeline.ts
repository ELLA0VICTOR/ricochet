export type EventKind =
  | 'reset' | 'observer-before' | 'request' | 'request-fetched' | 'commit-observed'
  | 'commit-not-observed' | 'reply-dropped' | 'reply-held' | 'reply-delivered'
  | 'step' | 'step-blocked' | 'step-failed' | 'observer-final' | 'note';

export type EventDetails = {
  step?: string;
  requestId?: string;
  count?: number;
  holdMs?: number;
  status?: number;
  screenshot?: string;
  note?: string;
};

export type TimelineEvent = EventDetails & { kind: EventKind; atMs: number };

// Callers pass only typed metadata; never persist request URLs, bodies, headers or exception dumps.
export class Timeline {
  readonly events: TimelineEvent[] = [];
  private readonly start = performance.now();

  add(kind: EventKind, details: EventDetails = {}): void {
    this.events.push({ atMs: Math.round(performance.now() - this.start), kind, ...details });
  }
}
