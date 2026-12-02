import { MEMORY_TYPES } from './constants.ts';
import { activeRootFromTelemetry } from './telemetry.ts';
import type { GraphData, GraphModel, InjectionEntry, InjectionsData, Poll, TelemetrySummary } from './types.ts';

const INJECTION_REASON_LABELS: Record<string, string> = {
  'session-start': 'session start',
  compacted: 'after context compacted',
  'new-memories': 'new memories became relevant',
};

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
    <section className="ov-panel ov-injection" aria-labelledby="ov-injection-title">
      <header className="ov-panel-head"><h2 id="ov-injection-title">Active-root injection</h2></header>
      {message ? <p className="ov-state" role="status">{message}</p> : (
        <>
          <p className="ov-state" role="status">
            {memories.length} {memories.length === 1 ? 'memory' : 'memories'} observed
            {injection?.reason ? ` · ${INJECTION_REASON_LABELS[injection.reason] || 'memory context'}` : ''}
            {Number.isFinite(injection?.ts) ? ` · ${new Date(injection?.ts ?? 0).toLocaleString()}` : ''}
          </p>
          {memories.length ? <ul className="ov-injection-list" aria-label="Memories in the active-root injection">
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
                <button type="button" className="ov-injection-record" disabled={!graphNode}
                  aria-label={`Select injected ${accessibleName}${graphUnavailable ? `; ${graphUnavailable}` : ''}`}
                  aria-pressed={Boolean(graphNode && selectedId === graphNode.id)}
                  onClick={() => graphNode && scope && onSelect(scope, graphNode.id)}>
                  <span className={`ov-injection-record-scope${scope ? ` memory-scope memory-scope--${scope}` : ''}`}>{recordScope}</span>
                  <span className="ov-injection-record-type">{recordType}</span>
                  <strong className="ov-injection-record-intent">{recordName}</strong>
                  {graphUnavailable && <span className="ov-injection-record-unavailable">{graphUnavailable}</span>}
                </button>
              </li>;
          })}
          </ul> : <p className="ov-state" role="status">No memories recorded in this injection.</p>}
        </>
      )}
    </section>
  );
}
