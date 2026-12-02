import { memoryScopeClass } from '../memory/memoryGraphModel.ts';
import { MEMORY_TYPES } from './constants.ts';
import { activeRootFromTelemetry } from './telemetry.ts';
import type { GraphData, GraphModel, InjectionEntry, InjectionsData, Poll, TelemetrySummary } from './types.ts';

const INJECTION_REASON_LABELS: Record<string, string> = {
  'session-start': 'session start',
  compacted: 'after context compacted',
  'new-memories': 'new memories became relevant',
};

const PANEL_CLASS = 'flex flex-col min-w-0 min-h-0 border-t border-[color:var(--hairline)] pt-[0.4rem] pb-[0.25rem] overflow-hidden [@media(max-width:840px)]:col-span-full';
const PANEL_HEAD_CLASS = 'flex items-baseline justify-between flex-none gap-2 mb-[0.28rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[650] [&_h2]:text-[0.76rem] [&_h2]:leading-[normal] [&_h2]:tracking-[0.06em] [&_h2]:uppercase [&>span]:text-ink [&>span]:opacity-[0.65] [&>span]:text-[0.64rem] [&>span]:whitespace-nowrap [@media(max-width:420px)]:[&_h2]:text-[0.68rem] [@media(max-width:420px)]:[&>span]:text-[0.57rem]';
const STATE_CLASS = 'my-[0.15rem] text-[0.7rem] leading-[1.4] [overflow-wrap:anywhere] [@media(max-width:420px)]:text-[0.63rem]';
const LIST_CLASS = 'flex-[1_1_0] min-h-0 max-h-full overflow-y-auto overscroll-contain [scrollbar-width:thin] list-none m-0 p-0 border-t border-[color:var(--hairline)] [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)]';
const RECORD_CLASS = 'grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-[0.08rem_0.45rem] w-full border-0 bg-transparent text-ink py-[0.2rem] px-[0.12rem] text-left [font:inherit] cursor-pointer disabled:cursor-not-allowed disabled:opacity-[0.65] focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-[-2px] [&:not(:disabled):hover_strong]:text-[color:var(--guarana)] [@media(max-width:420px)]:gap-[0.06rem_0.3rem] [@media(max-width:420px)]:py-[0.14rem] [@media(max-width:420px)]:px-[0.1rem]';
const RECORD_SCOPE_FALLBACK_CLASS = 'text-[0.55rem] leading-[1.2] uppercase';
const RECORD_TYPE_CLASS = 'text-[0.55rem] leading-[1.2] opacity-[0.68]';
const RECORD_INTENT_CLASS = 'min-w-0 [overflow-wrap:anywhere] text-[0.62rem] leading-[1.25]';
const RECORD_UNAVAILABLE_CLASS = 'col-span-full text-[0.55rem] leading-[1.2] opacity-[0.68]';

interface InjectionPanelProps {
  state?: Poll<InjectionsData>; summary?: TelemetrySummary | null; summaryError?: unknown; injection?: InjectionEntry | null;
  graphStates: Record<string, Poll<GraphData>>; models: Record<string, GraphModel>; selectedIds: Record<string, string | null>;
  onSelect: (scope: string, id: string) => void;
}

export function InjectionPanel({ state, summary, summaryError, injection, graphStates, models, selectedIds, onSelect }: InjectionPanelProps) {
  const root = activeRootFromTelemetry(summary);
  const memories = Array.isArray(injection?.memories) ? injection.memories : [];

  let message;
  if (summaryError) message = 'Active root unavailable because telemetry could not be loaded.';
  else if (!summary) message = 'Loading telemetry root…';
  else if (!root) message = 'No active root session observed.';
  else if (state?.error || state?.data?.error) message = 'Memory injection history unavailable.';
  else if (!state?.data) message = 'Loading active-root injection…';
  else if (!injection) message = 'No injection observed for the active root.';
  return (
    <section className={PANEL_CLASS} aria-labelledby="ov-injection-title">
      <header className={PANEL_HEAD_CLASS}><h2 id="ov-injection-title">Active-root injection</h2></header>
      {message ? <p className={STATE_CLASS} role="status">{message}</p> : (
        <>
          <p className={STATE_CLASS} role="status">
            {memories.length} {memories.length === 1 ? 'memory' : 'memories'} observed
            {injection?.reason ? ` · ${INJECTION_REASON_LABELS[injection.reason] || 'memory context'}` : ''}
            {Number.isFinite(injection?.ts) ? ` · ${new Date(injection?.ts ?? 0).toLocaleString()}` : ''}
          </p>
          {memories.length ? <ul className={LIST_CLASS} aria-label="Memories in the active-root injection">
            {memories.map((memory, index) => {
              const scope = ['project', 'global'].includes(memory?.scope) ? memory.scope : null;
              const type = MEMORY_TYPES.has(memory?.type) || memory?.type === 'unknown' ? memory.type : null;
              const intent = typeof memory?.intent === 'string' && memory.intent.trim() ? memory.intent : null;
              const graphId = scope && typeof memory?.id === 'string' ? `${scope}:${memory.id}` : null;
              const graphState = scope ? graphStates[scope] : null;
              const model = scope ? models[scope] : null;
              const selectedId = scope ? selectedIds[scope] : null;
              const nodesById = new Map((model?.nodes || []).map((node) => [node.id, node]));
              const graphError = Boolean(graphState?.error || graphState?.data?.error);
              const graphNode = !graphError && graphState?.data && graphId ? nodesById.get(graphId) : null;
              const graphUnavailable = !scope || !graphState
                ? 'Not available in graph.'
                : graphError
                ? 'Graph unavailable.'
                  : !graphState?.data ? 'Waiting for graph data.'
                    : !graphNode ? 'Not available in graph.' : null;
              const recordName = intent || 'Intent unavailable';
              const recordScope = scope || 'Scope unavailable';
              const recordType = type || 'Type unavailable';
              const accessibleName = `${recordScope} ${recordType}: ${recordName}`;
              return <li key={`${graphId || 'unqualified'}:${index}`}>
                <button type="button" className={RECORD_CLASS} disabled={!graphNode}
                  aria-label={`Select injected ${accessibleName}${graphUnavailable ? `; ${graphUnavailable}` : ''}`}
                  aria-pressed={Boolean(graphNode && selectedId === graphNode.id)}
                  onClick={() => graphNode && scope && onSelect(scope, graphNode.id)}>
                  <span className={scope ? `${memoryScopeClass(scope)} text-[0.55rem]! leading-[1.2]! uppercase` : RECORD_SCOPE_FALLBACK_CLASS}>{recordScope}</span>
                  <span className={RECORD_TYPE_CLASS}>{recordType}</span>
                  <strong className={RECORD_INTENT_CLASS}>{recordName}</strong>
                  {graphUnavailable && <span className={RECORD_UNAVAILABLE_CLASS}>{graphUnavailable}</span>}
                </button>
              </li>;
          })}
          </ul> : <p className={STATE_CLASS} role="status">No memories recorded in this injection.</p>}
        </>
      )}
    </section>
  );
}
