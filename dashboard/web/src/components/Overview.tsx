import { useEffect, useMemo, useRef, useState } from 'react';
import { usePoll } from '../hooks/usePoll.ts';
import { parseGoal } from './NowPanel.tsx';
import { handleMemoryBubbleKeyDown, layoutMemoryBubbles, qualifyMemoryGraph, type QualifiedMemoryEdge, type QualifiedMemoryNode } from '../lib/memoryBubbleLayout.ts';

type Poll<T> = { data?: T | null; error?: string | null } | null | undefined;
interface TelemetryRun { sessionID?: string; parentSessionID?: string; status?: string; start?: number; end?: number }
interface TelemetrySummary { runs?: TelemetryRun[] }
interface AdvisorEntry { parentSessionID?: string; status: string }
interface AdvisorHistoryData { history?: AdvisorEntry[]; error?: string }
interface LearningReviewRow { ts: number; status: string; providerID?: string; modelID?: string; tokens: number; cost: number }
interface LearningReviewData { history?: LearningReviewRow[]; error?: string }
interface InjectedMemory { id?: string; scope: string; type: string; intent?: string }
interface InjectionEntry { sessionID?: string; ts?: number; reason?: string; memories?: InjectedMemory[] }
interface InjectionsData { injections?: InjectionEntry[]; error?: string }
interface GraphNode { id: string; scope: string; type: string; status?: string; intent?: string; memoryId?: string; summary?: string }
interface GraphEdge { from: string; to: string; rel: string; scope: string }
interface GraphData { nodes?: GraphNode[]; edges?: GraphEdge[]; error?: string }
interface Worker { key: string; agent: string; status: string }
interface WorkersData { available?: boolean; runningCount?: number; workers?: Worker[]; error?: string }
interface Workflow { state?: string; activeTask?: string | null; goal?: string | null }
interface ProjectState { projectState?: string | null }
type GraphModel = ReturnType<typeof overviewGraphModel>;
type MemoryView = QualifiedMemoryNode<GraphNode>;
type MemoryEdgeView = QualifiedMemoryEdge<GraphEdge>;

const ACTIVE_STATUSES = new Set<string | undefined>(['busy', 'running']);
const WORKFLOW_PHASES = new Set<string | undefined>(['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed']);
const SAFE_WORKER_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_AGENT = /^[A-Za-z0-9_-]{1,48}$/;
const SECRET_LIKE = /sk-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]+|api[_-]?key|token|password|secret|bearer/i;
const MEMORY_TYPES = new Set(['decision', 'bug', 'solution', 'refactor', 'preference', 'supernode', 'atom']);
const EMPTY_MEMORIES: InjectedMemory[] = [];
export const OVERVIEW_GRAPH_ENDPOINTS = {
  project: '/api/memory/graph?scope=project',
  global: '/api/memory/graph?scope=global',
};
const MEMORY_SCOPES = ['project', 'global'];
const INJECTION_REASON_LABELS: Record<string, string> = {
  'session-start': 'session start',
  compacted: 'after context compacted',
  'new-memories': 'new memories became relevant',
};

function latestActivity(run: TelemetryRun | null | undefined): number {
  return run?.end ?? run?.start ?? 0;
}

export function activeRootFromTelemetry(summary: TelemetrySummary | null | undefined): TelemetryRun | null {
  return (summary?.runs || [])
    .filter((run) => !run.parentSessionID && ACTIVE_STATUSES.has(run.status ?? ''))
    .reduce<TelemetryRun | null>((latest, run) => !latest || latestActivity(latest) < latestActivity(run) ? run : latest, null);
}

function mostRecentRootFromTelemetry(summary: TelemetrySummary | null | undefined): TelemetryRun | null {
  return (summary?.runs || [])
    .filter((run) => !run.parentSessionID)
    .reduce<TelemetryRun | null>((latest, run) => !latest || latestActivity(latest) < latestActivity(run) ? run : latest, null);
}

export function latestInjectionForRoot(injections: InjectionEntry[] | null | undefined, root: TelemetryRun | null | undefined): InjectionEntry | null {
  if (!root?.sessionID) return null;
  return (Array.isArray(injections) ? injections : [])
    .filter((entry) => entry?.sessionID === root.sessionID)
    .reduce<InjectionEntry | null>((latest, entry) => !latest || (entry.ts ?? 0) > (latest.ts ?? 0) ? entry : latest, null);
}

export function latestAdvisorForRoot(history: AdvisorEntry[] | null | undefined, root: TelemetryRun | null | undefined): AdvisorEntry | null {
  return root && Array.isArray(history)
    ? history.find((entry) => entry?.parentSessionID === root.sessionID) || null
    : null;
}

export function projectOverviewWorkers(state: Poll<WorkersData>): Worker[] {
  const data = state?.data;
  if (state?.error || data?.available !== true || !Array.isArray(data.workers)) return [];
  return data.workers.flatMap((worker) => {
    if (typeof worker?.key !== 'string' || !SAFE_WORKER_KEY.test(worker.key) || !ACTIVE_STATUSES.has(worker.status)
      || typeof worker.agent !== 'string' || !SAFE_AGENT.test(worker.agent) || SECRET_LIKE.test(worker.agent)) return [];
    return [{ key: worker.key, agent: worker.agent, status: worker.status }];
  });
}

export function overviewGraphModel(graphData: GraphData | null | undefined, scope: string, injectedMemories: InjectedMemory[] = []) {
  const safeNodes = (Array.isArray(graphData?.nodes) ? graphData.nodes : [])
    .filter((node) => node?.status === 'confirmed'
      && node.scope === scope
      && (scope !== 'global' || node.type === 'preference')
      && typeof node.id === 'string'
      && MEMORY_TYPES.has(node.type));
  const safeEdges = (Array.isArray(graphData?.edges) ? graphData.edges : [])
    .filter((edge) => edge?.scope === scope
      && typeof edge.from === 'string' && typeof edge.to === 'string'
      && typeof edge.rel === 'string');
  const qualified = qualifyMemoryGraph(safeNodes, safeEdges);
  const injected = new Set((Array.isArray(injectedMemories) ? injectedMemories : [])
    .filter((node) => node?.scope === scope && typeof node.id === 'string')
    .map((node) => `${node.scope}:${node.id}`));
  const nodeIds = new Set(qualified.nodes.map((node) => node.id));
  return {
    nodes: qualified.nodes,
    edges: qualified.edges.filter((edge) => qualified.nodes.some((node) => node.id === edge.from)
      && qualified.nodes.some((node) => node.id === edge.to)),
    injected: new Set([...injected].filter((id) => nodeIds.has(id))),
  };
}

export interface OverviewSelection { epoch: string; id: string | null }

export function overviewSelectionEpoch(root: TelemetryRun | null | undefined, injection: InjectionEntry | null | undefined, scope: string): string {
  const references = (Array.isArray(injection?.memories) ? injection.memories : [])
    .map((memory) => memory?.scope === scope && typeof memory.id === 'string'
      ? `${memory.scope}:${memory.id}`
      : null);
  const scopedReferences = references.filter(Boolean);
  // Keep the root identity internal to selection state; it is never rendered into the DOM.
  return JSON.stringify([root?.sessionID || null, scopedReferences]);
}

export function defaultOverviewSelection(model: GraphModel): string | null {
  const available = new Set(model.nodes.map((node) => node.id));
  return [...model.injected].find((id) => available.has(id)) || model.nodes[0]?.id || null;
}

export function resolveOverviewSelection(model: GraphModel, selection: OverviewSelection | null | undefined, epoch: string): string | null {
  return selection?.epoch === epoch && model.nodes.some((node) => node.id === selection.id)
    ? selection.id
    : defaultOverviewSelection(model);
}

export function selectOverviewMemory(epoch: string, id: string | null): OverviewSelection {
  return { epoch, id };
}

interface ContextStripProps { workflow?: Workflow | null; workflowLoading?: boolean; workflowError?: unknown; state?: ProjectState | null }

function ContextStrip({ workflow, workflowLoading, workflowError, state }: ContextStripProps) {
  const phase = WORKFLOW_PHASES.has(workflow?.state) ? workflow?.state : null;
  const task = workflow?.activeTask || null;
  const goal = workflow?.goal || parseGoal(state?.projectState);
  const unavailable = Boolean(workflowError);
  return (
    <header className="ov-context" aria-label="Current workflow context">
      <span className="ov-context-label">Current workflow</span>
      {unavailable ? (
        <span className="ov-context-status" role="status">Workflow context unavailable.</span>
      ) : workflowLoading || !workflow ? (
        <span className="ov-context-status" role="status">Loading workflow context…</span>
      ) : (
        <dl className="ov-context-fields">
          <div><dt>phase</dt><dd>{phase || 'not recorded'}</dd></div>
          <div><dt>task</dt><dd title={task || undefined}>{task || 'No active task recorded.'}</dd></div>
          <div><dt>goal</dt><dd title={goal || undefined}>{goal || 'No goal recorded.'}</dd></div>
        </dl>
      )}
    </header>
  );
}

function InnerLoop() {
  return (
    <section className="ov-inner-loop" aria-labelledby="ov-inner-loop-title">
      <header className="ov-inner-loop-head">
        <h2 id="ov-inner-loop-title">Guarana inner loop</h2>
        <p>A working model, not a live status.</p>
      </header>
      <ol className="ov-inner-loop-steps" aria-label="Four ordered stages of the Guarana inner loop">
        <li><h3>Perceive</h3><p>Take in context.</p></li>
        <li><h3>Think</h3><p>Make sense of it.</p></li>
        <li><h3>Act</h3><p>Carry out a choice.</p></li>
        <li><h3>Observe</h3><p>Check the result.</p></li>
      </ol>
    </section>
  );
}

function WorkersPanel({ state }: { state?: Poll<WorkersData> }) {
  const workers = projectOverviewWorkers(state);
  const count = state?.data?.runningCount as number;
  const available = !state?.error && state?.data?.available === true
    && Number.isSafeInteger(count) && count >= 0 && Array.isArray(state?.data?.workers);
  return (
    <section className="ov-panel ov-workers" aria-labelledby="ov-workers-title">
      <header className="ov-panel-head">
        <h2 id="ov-workers-title">Active workers</h2>
        {available && Number.isSafeInteger(count) && <span>{count} observed</span>}
      </header>
      {state?.error || (state?.data && !available) ? (
        <p className="ov-state" role="status">Active worker status unavailable.</p>
      ) : !state?.data ? (
        <p className="ov-state" role="status">Loading active workers…</p>
      ) : workers.length ? (
        <ul className="ov-worker-list" aria-label="Observed active workers">
          {workers.map((worker) => <li key={worker.key}>
            <span className="ov-worker-agent">{worker.agent}</span>
            <span className={`ov-worker-status ov-worker-status--${worker.status}`}>{worker.status}</span>
            <code className="ov-worker-ref" aria-label="Opaque worker reference">ref {worker.key.slice(0, 8)}…{worker.key.slice(-4)}</code>
          </li>)}
        </ul>
      ) : Number.isSafeInteger(count) && count > 0 ? (
        <p className="ov-state" role="status">{count} active {count === 1 ? 'worker' : 'workers'} reported; worker details unavailable.</p>
      ) : (
        <p className="ov-state" role="status">No active workers observed.</p>
      )}
    </section>
  );
}

interface AdvisorPanelProps { summary?: TelemetrySummary | null; summaryError?: unknown; summaryLoading?: boolean; history?: Poll<AdvisorHistoryData> }

function AdvisorPanel({ summary, summaryError, summaryLoading, history }: AdvisorPanelProps) {
  const root = activeRootFromTelemetry(summary) || mostRecentRootFromTelemetry(summary);
  const latest = latestAdvisorForRoot(history?.data?.history, root);
  const unavailable = Boolean(summaryError || history?.error || history?.data?.error);
  let status = 'Loading Advisor runtime…';
  if (unavailable) status = 'Advisor runtime unavailable.';
  else if (!history?.data) status = 'Loading Advisor runtime…';
  else if (summaryLoading && !summary) status = 'Loading telemetry root for Advisor runtime…';
  else if (!root) status = 'No root session observed for Advisor runtime.';
  else if (!latest) status = 'Advisor not observed in the latest root session.';
  else if (latest.status === 'running' && ACTIVE_STATUSES.has(root.status)) status = 'Running · observed in the active root.';
  else if (latest.status === 'running') status = 'Last observed running; no active root is observed.';
  else if (latest.status === 'dispatched') status = 'Dispatched · completion not observed.';
  else {
    const observedStatus = ['completed', 'error', 'failed', 'idle', 'cancelled', 'busy'].includes(latest.status)
      ? latest.status
      : 'status not reported';
    status = `Most recently observed · ${observedStatus}.`;
  }
  return (
    <section className="ov-panel ov-advisor" aria-labelledby="ov-advisor-title">
      <header className="ov-panel-head"><h2 id="ov-advisor-title">Advisor runtime</h2></header>
      <p className="ov-state" role="status">{status}</p>
    </section>
  );
}

function LearningReviewHistory({ state }: { state?: Poll<LearningReviewData> }) {
  const rows = Array.isArray(state?.data?.history) ? state.data.history.slice(0, 25) : [];
  return (
    <section className="ov-panel ov-learning-review" aria-labelledby="ov-learning-review-title">
      <header className="ov-panel-head"><h2 id="ov-learning-review-title">Learning review history</h2></header>
      {state?.error || state?.data?.error ? <p className="ov-state" role="status">Learning review history unavailable.</p>
        : !state?.data ? <p className="ov-state" role="status">Loading learning review history…</p>
          : !rows.length ? <p className="ov-state" role="status">No learning reviews recorded.</p>
            : <ol className="ov-learning-review-list" aria-label="Recent learning reviews">
              {rows.map((row, index) => {
                const ts = Number.isFinite(row?.ts) && Number.isFinite(new Date(row.ts).getTime()) ? row.ts : null;
                const status = ['success', 'proposal', 'no_change', 'unavailable', 'failure'].includes(row?.status) ? row.status.replaceAll('_', ' ') : 'unknown';
                const provider = typeof row?.providerID === 'string' && row.providerID.trim() ? row.providerID : null;
                const model = typeof row?.modelID === 'string' && row.modelID.trim() ? row.modelID : null;
                const tokens = Number.isFinite(row?.tokens) && row.tokens >= 0 ? row.tokens : null;
                const cost = Number.isFinite(row?.cost) && row.cost >= 0 ? row.cost : null;
                return <li key={`${ts ?? 'unknown'}-${index}`}>
                  <time dateTime={ts === null ? undefined : new Date(ts).toISOString()}>{ts === null ? 'Unknown time' : new Date(ts).toLocaleString()}</time>
                  <span>{status}</span>
                  <small>{provider || 'Unknown provider'} · {model || 'Unknown model'} · {tokens === null ? 'Unknown tokens' : `${tokens} tokens`} · {cost === null ? 'Unknown cost' : `${cost} cost`}</small>
                </li>;
              })}
            </ol>}
    </section>
  );
}

interface InjectionPanelProps {
  state?: Poll<InjectionsData>; summary?: TelemetrySummary | null; summaryError?: unknown; injection?: InjectionEntry | null;
  graphStates: Record<string, Poll<GraphData>>; models: Record<string, GraphModel>; selectedIds: Record<string, string | null>;
  onSelect: (scope: string, id: string) => void;
}

function InjectionPanel({ state, summary, summaryError, injection, graphStates, models, selectedIds, onSelect }: InjectionPanelProps) {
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

function SelectedMemory({ node, edges, nodesById, onSelect }: { node: (MemoryView & { injected: boolean }) | null; edges: MemoryEdgeView[]; nodesById: Map<string, MemoryView>; onSelect: (id: string) => void }) {
  if (!node) return <p className="ov-state" role="status">No confirmed memories available in this graph.</p>;
  const relations = edges.flatMap((edge) => {
    if (edge.from === node.id) return [{ edge, other: nodesById.get(edge.to) as MemoryView, direction: 'Outgoing' }];
    if (edge.to === node.id) return [{ edge, other: nodesById.get(edge.from) as MemoryView, direction: 'Incoming' }];
    return [];
  }).filter(({ other }) => Boolean(other));
  return (
    <section className="ov-memory-detail" aria-label="Selected memory details">
      <div className="ov-memory-title">
        <span className={`memory-scope memory-scope--${node.scope}`}>{node.scope}</span>
        <strong>{node.intent || node.memoryId}</strong>
        {node.injected && <span className="ov-injected-tag">injected</span>}
      </div>
      <p className="ov-memory-summary">{node.summary || 'No summary recorded.'}</p>
      <h3>Direct relationships</h3>
      {relations.length ? <ul className="ov-neighbor-list">
        {relations.map(({ edge, other, direction }, index) => <li key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
          <span>{direction} · {edge.rel} · {edge.scope}</span>
          <button type="button" onClick={() => onSelect(other.id)} aria-label={`Select ${other.scope} neighbor ${other.intent || other.memoryId}`}>
            {other.intent || other.memoryId}
          </button>
        </li>)}
      </ul> : <p className="ov-state">No direct relationships observed.</p>}
    </section>
  );
}

interface ReadOnlyMemoryGraphProps { scope: string; title: string; graphState?: Poll<GraphData>; model: GraphModel; selectedId: string | null; onSelect: (id: string) => void }

function ReadOnlyMemoryGraph({ scope, title, graphState, model, selectedId, onSelect }: ReadOnlyMemoryGraphProps) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'network' | 'neighborhood'>('network');
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const initialCenterApplied = useRef(false);
  const layout = useMemo(() => layoutMemoryBubbles(model.nodes, model.edges, selectedId, viewMode), [model, selectedId, viewMode]);
  const nodesById = useMemo(() => new Map(model.nodes.map((node) => [node.id, node])), [model.nodes]);
  const selectedNode = nodesById.get(selectedId as string);
  const positioned = new Map(layout.nodes.map((node) => [node.id, { ...node, injected: model.injected.has(node.id) }]));
  const graphError = Boolean(graphState?.error || graphState?.data?.error);
  const focusId = layout.nodes.some((node) => node.id === focusedId) ? focusedId : layout.selected;

  useEffect(() => {
    if (initialCenterApplied.current || graphError || !graphState?.data || !layout.nodes.length) return;
    const viewport = viewportRef.current as HTMLDivElement | null;
    const canvas = canvasRef.current as HTMLDivElement | null;
    if (!viewport || !canvas || !viewport.clientWidth || !viewport.clientHeight) return;

    viewport.scrollLeft = Math.max(0, (canvas.clientWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (canvas.clientHeight - viewport.clientHeight) / 2);
    initialCenterApplied.current = true;
  }, [graphError, graphState?.data, layout.nodes.length, layout.width, layout.height]);

  useEffect(() => {
    if (!focusedId || layout.nodes.some((node) => node.id === focusedId)) return;
    const activeElement = typeof document === 'undefined' ? null : document.activeElement;
    const focusWasInMap = activeElement?.closest?.('.ov-map-viewport') === viewportRef.current;
    setFocusedId(layout.selected);
    if (focusWasInMap && layout.selected) {
      [...((viewportRef.current as HTMLDivElement | null)?.querySelectorAll<HTMLButtonElement>('.ov-map-node') || [])]
        .find((candidate) => candidate.dataset.memoryId === layout.selected)?.focus();
    }
  }, [focusedId, layout.nodes, layout.selected]);

  return (
    <section className={`ov-panel ov-graph ov-graph--${scope}`} aria-labelledby={`ov-graph-title-${scope}`}>
      <header className="ov-panel-head">
        <h2 id={`ov-graph-title-${scope}`}>{title} <span className="ov-read-only">read-only</span></h2>
        {model.nodes.length > 0 && <span>{model.nodes.length} nodes · {model.edges.length} links</span>}
      </header>
      {graphError ? <p className="ov-state" role="status">Memory graph unavailable.</p>
        : !graphState?.data ? <p className="ov-state" role="status">Loading {scope} memory graph…</p>
          : !model.nodes.length ? <p className="ov-state" role="status">No confirmed {scope === 'global' ? 'preferences' : 'memories'} available.</p> : (
            <>
              <p className="ov-map-help">Select a node to inspect its summary and direct relationships. Injected nodes are marked in amber.</p>
              <div className="ov-map-modes" role="group" aria-label={`${title} graph view mode`}>
                {(['network', 'neighborhood'] as const).map((mode) => <button key={mode} type="button"
                  aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)}>
                  {mode === 'network' ? 'Network' : 'Neighborhood'}
                </button>)}
              </div>
              <div ref={viewportRef} className="ov-map-viewport" role="region" aria-label={`Read-only ${title.toLowerCase()} map; scroll within this region to navigate`} tabIndex={0}>
                <div ref={canvasRef} className="ov-map-canvas" style={{ width: layout.width, height: layout.height }}>
                  <svg className="ov-map-edges" width={layout.width} height={layout.height} aria-hidden="true" focusable="false">
                    <defs>
                      <marker id={`ov-map-arrow-${scope}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L7,3.5 L0,7 z" className={`ov-map-arrow--${scope}`} />
                      </marker>
                    </defs>
                    {layout.edges.map((edge, index) => {
                      const from = positioned.get(edge.from);
                      const to = positioned.get(edge.to);
                      if (!from || !to) return null;
                      if (edge.from === edge.to) {
                        return <g key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
                          <path className={`ov-map-edge ov-map-edge--${edge.scope}`}
                            d={`M ${from.x + 8} ${from.y - from.diameter / 2} C ${from.x + 52} ${from.y - from.diameter / 2 - 48}, ${from.x + 62} ${from.y - from.diameter / 2 + 12}, ${from.x + 16} ${from.y - from.diameter / 2 + 4}`}
                            markerEnd={`url(#ov-map-arrow-${scope})`} />
                          <text className={`ov-map-edge-label ov-map-edge-label--${scope}`}
                            x={from.x + 34} y={from.y - from.diameter / 2 - 34} textAnchor="middle">{edge.rel}</text>
                        </g>;
                      }
                      const dx = to.x - from.x;
                      const dy = to.y - from.y;
                      const distance = Math.hypot(dx, dy) || 1;
                      const start = from.diameter / 2;
                      const end = to.diameter / 2 + 3;
                      const x1 = from.x + dx / distance * start;
                      const y1 = from.y + dy / distance * start;
                      const x2 = to.x - dx / distance * end;
                      const y2 = to.y - dy / distance * end;
                      return <g key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
                        <line className={`ov-map-edge ov-map-edge--${edge.scope}`}
                          x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#ov-map-arrow-${scope})`} />
                        <text className={`ov-map-edge-label ov-map-edge-label--${scope}`}
                          x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 3} textAnchor="middle">{edge.rel}</text>
                      </g>;
                    })}
                  </svg>
                  {layout.nodes.map((node) => {
                    const isInjected = model.injected.has(node.id);
                    return <button key={node.id} type="button"
                      className={`ov-map-node ov-map-node--${node.scope}${node.focus ? ' ov-map-node--selected' : ''}${node.neighbor ? ' ov-map-node--neighbor' : ''}${isInjected ? ' ov-map-node--injected' : ''}`}
                      style={{ left: node.x - node.diameter / 2, top: node.y - node.diameter / 2, width: node.diameter, height: node.diameter }}
                       data-memory-id={node.id} data-scope={node.scope}
                       tabIndex={node.id === focusId ? 0 : -1} aria-pressed={node.id === selectedId}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}${isInjected ? ', injected into active root' : ''}`}
                      title={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                       onFocus={() => setFocusedId(node.id)} onClick={() => onSelect(node.id)}
                       onKeyDown={(event) => handleMemoryBubbleKeyDown(event, layout.nodes, node.id, onSelect, (id) => {
                        setFocusedId(id);
                        [...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.ov-map-node') || [])]
                          .find((candidate) => candidate.dataset.memoryId === id)?.focus();
                      })}>
                      <span className={`ov-map-node-core mem-type--${node.type}`} aria-hidden="true" />
                      <span className="ov-map-node-label">{node.intent || node.memoryId}</span>
                      {isInjected && <span className="ov-map-injected-mark" aria-hidden="true">●</span>}
                    </button>;
                  })}
                </div>
              </div>
              <SelectedMemory node={selectedNode ? { ...selectedNode, injected: model.injected.has(selectedNode.id) } : null}
                  edges={model.edges} nodesById={nodesById} onSelect={onSelect} />
            </>
          )}
    </section>
  );
}

export interface OverviewContentProps {
  summary?: TelemetrySummary | null; summaryError?: unknown; summaryLoading?: boolean; workflow?: Workflow | null; workflowLoading?: boolean;
  workflowError?: unknown; state?: ProjectState | null; workers?: Poll<WorkersData>; advisorHistory?: Poll<AdvisorHistoryData>;
  learningReviewHistory?: Poll<LearningReviewData>; injections?: Poll<InjectionsData>; projectGraph?: Poll<GraphData>; globalGraph?: Poll<GraphData>;
}

export function OverviewContent({ summary, summaryError, summaryLoading, workflow, workflowLoading, workflowError, state, workers, advisorHistory, learningReviewHistory, injections, projectGraph, globalGraph }: OverviewContentProps) {
  const root = activeRootFromTelemetry(summary);
  const injection = !injections?.error && !injections?.data?.error
    ? latestInjectionForRoot(injections?.data?.injections, root)
    : null;
  const injectedMemories = injection?.memories || EMPTY_MEMORIES;
  const graphStates: Record<string, Poll<GraphData>> = { project: projectGraph, global: globalGraph };
  const models: Record<string, GraphModel> = {
    project: useMemo(() => overviewGraphModel(projectGraph?.data || {}, 'project', injectedMemories), [projectGraph?.data, injectedMemories]),
    global: useMemo(() => overviewGraphModel(globalGraph?.data || {}, 'global', injectedMemories), [globalGraph?.data, injectedMemories]),
  };
  const epochs: Record<string, string> = {
    project: overviewSelectionEpoch(root, injection, 'project'),
    global: overviewSelectionEpoch(root, injection, 'global'),
  };
  const [selections, setSelections] = useState<Record<string, OverviewSelection | null>>({ project: null, global: null });
  const selectedIds = Object.fromEntries(MEMORY_SCOPES.map((scope) => [scope,
    resolveOverviewSelection(models[scope], selections[scope], epochs[scope])]));
  const onSelect = (scope: string, id: string) => {
    if (!MEMORY_SCOPES.includes(scope) || !models[scope].nodes.some((node) => node.id === id)) return;
    setSelections((current) => ({ ...current, [scope]: selectOverviewMemory(epochs[scope], id) }));
  };

  useEffect(() => {
    setSelections((current) => {
      let changed = false;
      const next = { ...current };
      for (const scope of MEMORY_SCOPES) {
        if (current[scope]?.epoch !== epochs[scope] || current[scope]?.id !== selectedIds[scope]) {
          next[scope] = selectOverviewMemory(epochs[scope], selectedIds[scope]);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [epochs.project, epochs.global, selectedIds.project, selectedIds.global]);

  return (
    <div className="ov" aria-label="Overview">
      <ContextStrip workflow={workflow} workflowLoading={workflowLoading} workflowError={workflowError} state={state} />
      <InnerLoop />
      <div className="ov-workbench">
        <div className="ov-operations">
          <WorkersPanel state={workers} />
          <AdvisorPanel summary={summary} summaryError={summaryError} summaryLoading={summaryLoading} history={advisorHistory} />
          <LearningReviewHistory state={learningReviewHistory} />
          <InjectionPanel state={injections} summary={summary} summaryError={summaryError} injection={injection}
            graphStates={graphStates} models={models} selectedIds={selectedIds} onSelect={onSelect} />
        </div>
        <div className="ov-graphs" role="group" aria-label="Scoped memory knowledge maps">
          <ReadOnlyMemoryGraph scope="project" title="Project knowledge" graphState={projectGraph} model={models.project}
            selectedId={selectedIds.project} onSelect={(id) => onSelect('project', id)} />
          <ReadOnlyMemoryGraph scope="global" title="User preferences" graphState={globalGraph} model={models.global}
            selectedId={selectedIds.global} onSelect={(id) => onSelect('global', id)} />
        </div>
      </div>
    </div>
  );
}

export function Overview({ summary, summaryError, summaryLoading, state, workflow, workflowError, workflowLoading }: Omit<OverviewContentProps, 'workers' | 'advisorHistory' | 'learningReviewHistory' | 'injections' | 'projectGraph' | 'globalGraph'>) {
  const workers = usePoll<WorkersData>('/api/opencode/active-subagents', 5000);
  const advisorHistory = usePoll<AdvisorHistoryData>('/api/telemetry/advisor-history?limit=40', 5000);
  const learningReviewHistory = usePoll<LearningReviewData>('/api/telemetry/learning-review-history?limit=25', 5000);
  const injections = usePoll<InjectionsData>('/api/memory/injections?limit=40', 5000);
  const projectGraph = usePoll<GraphData>(OVERVIEW_GRAPH_ENDPOINTS.project, 15000);
  const globalGraph = usePoll<GraphData>(OVERVIEW_GRAPH_ENDPOINTS.global, 15000);
  return <OverviewContent {...{ summary, summaryError, summaryLoading, state, workflow, workflowError, workflowLoading, workers, advisorHistory, learningReviewHistory, injections, projectGraph, globalGraph }} />;
}
