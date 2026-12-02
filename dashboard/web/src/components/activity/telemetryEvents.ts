import { EVENT_LABELS } from './constants.ts';
import { safeToolName } from './privacy.ts';
import type { TelemetryEvent, TelemetryRun } from './types.ts';

export function eventsForSession(events: TelemetryEvent[] | null | undefined, sessionID: string | undefined): TelemetryEvent[] {
  return (events || []).filter((event) => event.sessionID === sessionID && EVENT_LABELS[event.type]);
}

export function latestEventForSession(events: TelemetryEvent[] | null | undefined, sessionID: string | undefined): TelemetryEvent | null {
  return eventsForSession(events, sessionID)
    .reduce<TelemetryEvent | null>((latest, event) => !latest || (event.ts ?? 0) >= (latest.ts ?? 0) ? event : latest, null);
}

export function eventActivity(event: TelemetryEvent | null | undefined, run: TelemetryRun | null | undefined): string {
  if (!event || !EVENT_LABELS[event.type]) return run?.toolCalls ? `${run.toolCalls} observed tool calls` : 'No activity observed';
  if (event.type === 'tool') return `Tool · ${safeToolName(event.tool) || 'activity observed'}`;
  return `${EVENT_LABELS[event.type]} observed`;
}
