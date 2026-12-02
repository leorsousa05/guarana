import type { ReactElement } from 'react';
import { fmtTs } from '../../lib/format.ts';
import { EVENT_LABELS } from './constants.ts';
import { safeToolName } from './privacy.ts';
import type { EventsPayload, TelemetryEvent } from './types.ts';

const ERROR_EVENT_TYPES = new Set(['telemetry-error', 'memory-error', 'orchestrator-error', 'error']);
const PAGE_SIZE = 12;
const MAX_EVENTS = 100;

export function ActivityEvents({ data }: { data: EventsPayload }) {
  const events = (data?.events || [])
    .filter((event) => EVENT_LABELS[event.type])
    .sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))
    .slice(-MAX_EVENTS).reverse();
  if (!events.length) return <p role="status">No recent telemetry events observed.</p>;
  const renderEvents = (items: TelemetryEvent[], offset = 0): ReactElement => (
    <ol className="activity-event-list">
      {items.map((event, index) => {
        const isTool = event.type === 'tool';
        const toolName = isTool ? safeToolName(event.tool) : null;
        const status = isTool || ERROR_EVENT_TYPES.has(event.type) ? (isTool && event.ok !== false ? 'ok' : 'error')
          : ['busy', 'running', 'idle', 'retry', 'error', 'completed', 'dispatched'].includes(event.status as string) ? event.status as string : 'observed';
        return (
          <li key={`${event.ts}-${index + offset}`}>
            <span className="activity-event-name">{EVENT_LABELS[event.type]}{toolName && <> · <code>{toolName}</code></>}</span>
            <span className={`activity-status activity-status--${status}`}>{status}</span>
            <time dateTime={typeof event.ts === 'number' ? new Date(event.ts).toISOString() : undefined}>{fmtTs(event.ts)}</time>
          </li>
        );
      })}
    </ol>
  );
  return <>
    {renderEvents(events.slice(0, PAGE_SIZE))}
    {events.length > PAGE_SIZE && <details className="activity-more">
      <summary>Show older events ({events.length - PAGE_SIZE})</summary>
      {renderEvents(events.slice(PAGE_SIZE), PAGE_SIZE)}
    </details>}
  </>;
}
