import type { ReactElement } from 'react';
import { fmtTs } from '../../lib/format.ts';
import { EVENT_LABELS } from './constants.ts';
import { safeToolName } from './privacy.ts';
import type { EventsPayload, TelemetryEvent } from './types.ts';

const ERROR_EVENT_TYPES = new Set(['telemetry-error', 'memory-error', 'orchestrator-error', 'error']);
const PAGE_SIZE = 12;
const MAX_EVENTS = 100;

// Shared with the agent-row and worker-detail status pills, which keep their activity-status--* colour hooks.
export const ACTIVITY_STATUS_TEXT_CLASS = 'text-[0.68rem] uppercase tracking-[0.04em]';
export const EVENT_LIST_CLASS = 'list-none p-0 m-0';
export const EVENT_ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-[0.6rem] border-b border-[color:var(--hairline)] py-[0.5rem] text-[0.76rem] [@media(max-width:375px)]:grid-cols-[minmax(0,1fr)_auto]';
export const EVENT_NAME_CLASS = 'min-w-0 [overflow-wrap:anywhere]';
export const EVENT_TIME_CLASS = 'opacity-70 [@media(max-width:375px)]:col-[1/-1]';

const MORE_CLASS = 'border-t border-[color:var(--hairline)] py-[0.65rem]';
const MORE_SUMMARY_CLASS = 'min-h-[2.4rem] flex items-center cursor-pointer font-display font-semibold text-[0.76rem] leading-[normal]';

export function ActivityEvents({ data }: { data: EventsPayload }) {
  const events = (data?.events || [])
    .filter((event) => EVENT_LABELS[event.type])
    .sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))
    .slice(-MAX_EVENTS).reverse();
  if (!events.length) return <p role="status">No recent telemetry events observed.</p>;
  const renderEvents = (items: TelemetryEvent[], offset = 0): ReactElement => (
    <ol className={EVENT_LIST_CLASS}>
      {items.map((event, index) => {
        const isTool = event.type === 'tool';
        const toolName = isTool ? safeToolName(event.tool) : null;
        const status = isTool || ERROR_EVENT_TYPES.has(event.type) ? (isTool && event.ok !== false ? 'ok' : 'error')
          : ['busy', 'running', 'idle', 'retry', 'error', 'completed', 'dispatched'].includes(event.status as string) ? event.status as string : 'observed';
        return (
          <li key={`${event.ts}-${index + offset}`} className={EVENT_ROW_CLASS}>
            <span className={EVENT_NAME_CLASS}>{EVENT_LABELS[event.type]}{toolName && <> · <code>{toolName}</code></>}</span>
            <span className={`activity-status--${status} ${ACTIVITY_STATUS_TEXT_CLASS}`}>{status}</span>
            <time className={EVENT_TIME_CLASS} dateTime={typeof event.ts === 'number' ? new Date(event.ts).toISOString() : undefined}>{fmtTs(event.ts)}</time>
          </li>
        );
      })}
    </ol>
  );
  return <>
    {renderEvents(events.slice(0, PAGE_SIZE))}
    {events.length > PAGE_SIZE && <details className={MORE_CLASS}>
      <summary className={MORE_SUMMARY_CLASS}>Show older events ({events.length - PAGE_SIZE})</summary>
      {renderEvents(events.slice(PAGE_SIZE), PAGE_SIZE)}
    </details>}
  </>;
}
