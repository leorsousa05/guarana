import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Activity, Brain, Clock3, Network, Search } from 'lucide-react';
import { usePoll } from '../hooks/usePoll.ts';
import type { PollState } from '../hooks/usePoll.ts';
import { AgentMemoryDetailsModal } from './AgentMemoryDetailsModal.tsx';
import { executionActivityIcon } from './agent-memory/icons.tsx';
import { ExecutionActivityFlow, ExecutionGraph, ExecutionManager } from './agent-memory/ExecutionGraph.tsx';
import {
  MemoryContextContent,
  MemoryRecallContent,
  RecentSessionHistory,
  SubagentGroups,
  WIDGET_ALERT_STATE_CLASS,
  WIDGET_SCROLL_CLASS,
  WIDGET_STATE_CLASS,
} from './agent-memory/MemoryPanels.tsx';
import { formatExecutionDuration, sessionDateTime, sessionLastObserved, succeededRunTimestamp, isExpiredUsedTool, isExpiredSucceededObservation, isExpiryEligibleEvent, parseObservedTimestamp } from './agent-memory/timeline.ts';
import { managerModelLabel, safeActivityType, safeInjectionReason, safeSkillLabel, safeToolLabel, safeWorkerRole, workerRoleIcon, workerRoleLabel } from './agent-memory/safety.ts';
import {
  observeAgentMemoryEvents,
  projectAgentMemoryMap,
  projectMemoryRecalls,
  projectObservedMemoryRelations,
  recallProviderLabel,
  visibleRecentRuns,
} from './agent-memory/memoryProjection.ts';
import {
  executionGraphState,
  projectExecutionGraph,
  projectExecutionScaffold,
  projectOperationalEvents,
  projectSessionInteractions,
  projectWorkerInteraction,
  operationalEventLabel,
} from './agent-memory/executionProjection.ts';
import { SUCCESSFUL_ACTIVITY_TTL_MS } from './agent-memory/constants.ts';
import type {
  ExecutionPayload,
  InjectionDetail,
  InjectionsPayload,
  MemoryGraphPayload,
  MemoryNodeMapNode,
  ObserveBaseline,
  RecallsPayload,
  SessionActivityEvent,
  SessionRun,
  WorkerSignature,
} from './agent-memory/types.ts';

// Utility strings sit beside the legacy hook names, which tests query and style.css still targets.
const KICKER_CLASS = 'text-[color:var(--am-amber-text)] font-mono text-[0.58rem] leading-[normal] tracking-[0.09em]';
const HEADING_CLASS = 'flex items-center justify-between gap-4 flex-none min-w-0 [@media(max-width:760px)]:flex-col [@media(max-width:760px)]:items-start [@media(max-width:760px)]:gap-[0.25rem]';
const HEADING_TEXT_CLASS = 'm-0 text-[color:var(--am-muted)] text-[0.76rem] text-right [@media(max-width:760px)]:text-left';
const LAYOUT_CLASS = "flex-1 grid grid-cols-[minmax(10rem,0.68fr)_minmax(0,2.7fr)_minmax(11rem,0.72fr)] grid-rows-[minmax(8rem,0.85fr)_minmax(0,1fr)_minmax(0,1.15fr)] [grid-template-areas:'subagents_execution_memory'_'recent_execution_memory'_'recent_execution_memory'] items-stretch gap-[0.55rem] min-w-0 min-h-0 [@media(max-width:760px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:760px)]:grid-rows-[auto] [@media(max-width:760px)]:[grid-template-areas:none] [@media(max-width:760px)]:gap-[0.6rem] [@media(max-width:760px)]:[&>*]:[grid-area:auto]";
const WIDGET_CLASS = 'flex flex-col min-w-0 min-h-0 overflow-hidden border border-[color:var(--am-line)] bg-[color:var(--am-panel)] [@media(max-width:760px)]:min-h-[8rem] [@media(max-width:760px)]:overflow-visible';
const WIDGET_HEADING_CLASS = 'flex items-center justify-between gap-[0.5rem] flex-none min-w-0 py-[0.5rem] px-[0.65rem] border-b border-[color:var(--am-line)] bg-[color:var(--am-panel-alt)]';
const EXECUTION_HEADING_CLASS = 'flex items-center justify-between gap-[0.5rem] flex-none min-w-0 py-[0.7rem] px-[0.8rem] border-b border-[color:var(--am-line)] bg-[color:var(--am-panel)]';
const WIDGET_TITLE_CLASS = 'flex items-center gap-[0.38rem] min-w-0 mt-[0.12rem]';
const WIDGET_TITLE_H2_CLASS = 'm-0 min-w-0 text-[0.9rem] leading-[1.2] [overflow-wrap:anywhere]';
const EXECUTION_TITLE_H2_CLASS = 'm-0 min-w-0 text-[1.05rem] leading-[1.2] [overflow-wrap:anywhere]';
const WIDGET_ICON_CLASS = 'text-[color:var(--am-green)] [flex:0_0_1.05rem] w-[1.05rem] h-[1.05rem] [stroke-width:1.8]';
const WIDGET_STATUS_CLASS = '[flex:0_1_auto] border-l border-[color:var(--am-line-strong)] pl-[0.35rem] text-[color:var(--am-secondary)] font-mono text-[0.58rem] leading-[1.25] text-right';
const EXECUTION_GRAPH_CLASS = 'flex flex-col gap-[0.35rem] flex-1 min-h-0 p-[0.65rem] overflow-hidden [@media(max-width:760px)]:[flex:none] [@media(max-width:760px)]:h-[20rem] [@media(max-width:760px)]:min-h-[20rem] [@media(max-width:760px)]:p-[0.55rem]';
const WIDGET_ACTION_CLASS = 'self-start mt-[0.15rem] mx-[0.55rem] mb-[0.5rem] py-[0.4rem] px-[0.55rem] text-[color:var(--am-text)] bg-[color:var(--am-panel-alt)] border border-[color:var(--am-green)] font-mono text-[0.66rem] leading-[normal] cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-2';

interface AgentMemoryProps {
  summary?: { runs?: SessionRun[] } | null;
  summaryError?: unknown;
  summaryLoading?: boolean;
  events?: SessionActivityEvent[];
  eventQueryKey?: string;
  eventsReady?: boolean;
}

export function AgentMemory({ summary, summaryError, summaryLoading, events = [], eventQueryKey = '', eventsReady = true }: AgentMemoryProps) {
  const activeAgents: PollState<ExecutionPayload> = usePoll('/api/opencode/active-subagents', 5000);
  const injections: PollState<InjectionsPayload> = usePoll('/api/memory/injections?limit=40', 5000);
  const memories: PollState<MemoryGraphPayload> = usePoll('/api/memory/graph?scope=project', 5000);
  const globalMemories: PollState<MemoryGraphPayload> = usePoll('/api/memory/graph?scope=global', 5000);
  const recalls: PollState<RecallsPayload> = usePoll('/api/memory/recalls', 5000);
  const [selected, setSelected] = useState<string | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [recentLimit, setRecentLimit] = useState(12);
  const eventHistory = useRef<ObserveBaseline | null>(null);
  const [newWorkerKeys, setNewWorkerKeys] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(() => Date.now());
  const runs = Array.isArray(summary?.runs) ? summary.runs : [];
  const execution = projectExecutionScaffold(activeAgents.data, activeAgents.error, newWorkerKeys, now);
  useEffect(() => {
    const timestamps = [
      ...runs.filter((run) => run?.status === 'succeeded').map((run) => succeededRunTimestamp(run, 'end')),
      ...(events || []).filter((event) => isExpiryEligibleEvent(event) && !isExpiredUsedTool(event, now)
        && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.recentRuns || []).filter((run) => run?.status === 'succeeded')
        .map((run) => succeededRunTimestamp(run, 'endedAt')),
      ...(activeAgents.data?.workers || []).flatMap((worker) => Array.isArray(worker.activity) ? worker.activity : [])
        .filter((event) => isExpiryEligibleEvent(event) && !isExpiredUsedTool(event, now)
          && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.flow || []).filter((event) => isExpiryEligibleEvent(event)
        && !isExpiredUsedTool(event, now) && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.logs || []).filter((event) => isExpiryEligibleEvent(event)
        && !isExpiredUsedTool(event, now) && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
    ];
    const nextExpiry = timestamps.map((value) => parseObservedTimestamp(value))
      .filter((timestamp): timestamp is number => timestamp !== null)
      .map((timestamp) => timestamp + SUCCESSFUL_ACTIVITY_TTL_MS)
      .filter((deadline) => deadline > now)
      .sort((a, b) => a - b)[0];
    if (nextExpiry === undefined) return undefined;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [runs, events, activeAgents.data, now]);
  const graphState = execution.state;
  const safeWorkers: WorkerSignature[] = execution.workers.flatMap((worker) => worker.activity
    ? [{ key: worker.key, event: worker.activity }]
    : []);
  const eventSignature = safeWorkers
    .map(({ key, event }) => `worker:${key}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`).join('|');
  useEffect(() => {
    if (summaryLoading || !activeAgents.data || !eventsReady) return;
    const changes = observeAgentMemoryEvents(eventHistory.current, eventSignature, true, [], safeWorkers, eventQueryKey);
    eventHistory.current = changes.baseline;
    if (!changes.workerKeys.length) return;
    setNewWorkerKeys(new Set(changes.workerKeys));
    const workerTimer = window.setTimeout(() => setNewWorkerKeys(new Set()), 1200);
    return () => window.clearTimeout(workerTimer);
  }, [eventSignature, eventQueryKey, summaryLoading, activeAgents.data, eventsReady]);
  const injectionRows = injections.data?.injections || [];
  const eventRows = recalls.data?.recalls || [];
  const recallEvents = projectMemoryRecalls(eventRows);
  const graphNodes = [...(memories.data?.nodes || []), ...(globalMemories.data?.nodes || [])];
  const graphEdges = [...(memories.data?.edges || []), ...(globalMemories.data?.edges || [])];
  const map = useMemo(() => projectAgentMemoryMap(runs, injectionRows, graphNodes, graphEdges, now), [runs, injectionRows, memories.data, globalMemories.data, now]);
  const mapNodes = map.nodes;
  const selectedNode = mapNodes.find((node) => `${node.kind}:${node.key}` === selected) || null;
  const recentRuns = visibleRecentRuns(map.recentRuns, recentLimit);
  const memoryItems = mapNodes.filter((node) => node.kind === 'memory');
  const memoryRelations = projectObservedMemoryRelations(graphNodes, map.memoryEdges);
  const injectionUnavailable = Boolean(injections.error || injections.data?.error);
  const projectMemoryUnavailable = Boolean(memories.error || memories.data?.error);
  const globalMemoryUnavailable = Boolean(globalMemories.error || globalMemories.data?.error);
  const memoryContextLoading = [injections, memories, globalMemories].some(({ data, error }) => !data && !error);
  const memoryContextUnavailable = injectionUnavailable || projectMemoryUnavailable || globalMemoryUnavailable;
  const injectionDetails: InjectionDetail[] = injectionRows.flatMap((entry) => (entry.memories || []).map((memory, index) => ({
    key: `${entry.id || entry.ts || 'injection'}:${memory.scope || 'project'}:${memory.id || index}`,
    id: memory.id,
    scope: memory.scope === 'global' ? 'global' : 'project',
    intent: typeof memory.intent === 'string' ? memory.intent : '',
    summary: typeof memory.summary === 'string' ? memory.summary : '',
    reason: safeInjectionReason(entry.reason),
  })));
  const selectMemory = (node: MemoryNodeMapNode, event: MouseEvent<HTMLButtonElement>) => {
    openerRef.current = event.currentTarget;
    setSelected(`memory:${node.key}`);
  };

  return <section className="agent-memory" aria-labelledby="agent-memory-title">
    <header className={`${HEADING_CLASS} agent-memory-heading`}>
      <div><p className={`${KICKER_CLASS} agent-memory-kicker`}>OPERATION / LIVE SYSTEM</p><h1 id="agent-memory-title" className="m-0 text-[1.35rem] leading-[1.15] tracking-[-0.04em]">Agent + Memory</h1></div>
      <p className={HEADING_TEXT_CLASS}>Observed worker activity, session history, and independent memory context.</p>
    </header>
    <div className={`${LAYOUT_CLASS} agent-memory-layout`}>
      <section className="agent-execution agent-widget" aria-labelledby="agent-execution-title">
        <header className={`${EXECUTION_HEADING_CLASS} agent-widget-heading`}>
          <div><span className={`${KICKER_CLASS} agent-memory-kicker`}>LIVE / OBSERVED LINKS</span><div className={`${WIDGET_TITLE_CLASS} agent-widget-title`}>
            <Activity className={`${WIDGET_ICON_CLASS} agent-widget-icon`} aria-hidden="true" focusable="false" />
            <h2 className={EXECUTION_TITLE_H2_CLASS} id="agent-execution-title">Execution graph</h2>
          </div></div>
          <span className={`${WIDGET_STATUS_CLASS} agent-widget-status`}>{graphState === 'unavailable' ? 'Unavailable' : graphState === 'loading' ? 'Loading' : `${execution.workers.length} active`}</span>
        </header>
        <div className={`${EXECUTION_GRAPH_CLASS} agent-execution-graph`}>
          <ExecutionGraph execution={execution} graphState={graphState} recalls={recallEvents} />
        </div>
        <ExecutionActivityFlow events={execution.flow} state={graphState} />
      </section>
      <section className={`${WIDGET_CLASS} [grid-area:subagents] agent-subagents agent-widget`} aria-labelledby="agent-subagents-title">
        <header className={`${WIDGET_HEADING_CLASS} agent-widget-heading`}>
          <div><span className={`${KICKER_CLASS} agent-memory-kicker`}>CURRENT WORK</span><div className={`${WIDGET_TITLE_CLASS} agent-widget-title`}>
            <Network className={`${WIDGET_ICON_CLASS} agent-widget-icon`} aria-hidden="true" focusable="false" />
            <h2 className={WIDGET_TITLE_H2_CLASS} id="agent-subagents-title">Subagents</h2>
          </div></div>
          <span className={`${WIDGET_STATUS_CLASS} agent-widget-status`}>{activeAgents.data?.available === false || activeAgents.error ? 'Unavailable' : !activeAgents.data ? 'Loading' : `${execution.workers.length} active`}</span>
        </header>
        {activeAgents.data?.available === false || activeAgents.error
          ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">Current subagent state could not be observed.</p>
          : !activeAgents.data
            ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">Loading current subagent state…</p>
            : !execution.workers.length
              ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">No active subagents reported.</p>
              : <div className={`${WIDGET_SCROLL_CLASS} agent-widget-scroll`} role="region" aria-label="Active subagents" tabIndex={0}>
                <SubagentGroups workers={execution.workers} recalls={recallEvents} />
              </div>}
      </section>
      <section className={`${WIDGET_CLASS} [grid-area:recent] agent-recent agent-widget`} aria-labelledby="agent-recent-title">
        <header className={`${WIDGET_HEADING_CLASS} agent-widget-heading`}>
          <div><span className={`${KICKER_CLASS} agent-memory-kicker`}>SESSION HISTORY</span><div className={`${WIDGET_TITLE_CLASS} agent-widget-title`}>
            <Clock3 className={`${WIDGET_ICON_CLASS} agent-widget-icon`} aria-hidden="true" focusable="false" />
            <h2 className={WIDGET_TITLE_H2_CLASS} id="agent-recent-title">Recent sessions</h2>
          </div></div>
          <span className={`${WIDGET_STATUS_CLASS} agent-widget-status`}>{summaryLoading ? 'Loading' : summaryError ? 'Unavailable' : `${map.recentRuns.length} observed`}</span>
        </header>
        {summaryLoading ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">Loading session history…</p>
          : summaryError ? <p className={`${WIDGET_ALERT_STATE_CLASS} agent-widget-state`} role="alert">Session history unavailable.</p>
            : !recentRuns.length ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">No recent sessions observed.</p>
              : <RecentSessionHistory runs={recentRuns} />}
        {!summaryLoading && !summaryError && recentLimit < map.recentRuns.length && <button className={`${WIDGET_ACTION_CLASS} agent-widget-action`} type="button" onClick={() => setRecentLimit((limit) => limit + 12)}>Show older sessions</button>}
      </section>
      <section className={`${WIDGET_CLASS} [grid-area:memory] agent-memory-column agent-widget`} aria-label="Memory context and recall">
        <div className={`${WIDGET_SCROLL_CLASS} agent-memory-column-scroll agent-widget-scroll`} role="region" aria-label="Memory context and recall details" tabIndex={0}>
          <section className="min-w-0 border-b border-[color:var(--am-line)] agent-memory-context" aria-labelledby="agent-memory-context-title">
            <header className={`${WIDGET_HEADING_CLASS} agent-widget-heading`}>
              <div><span className={`${KICKER_CLASS} agent-memory-kicker`}>OBSERVED GRAPH</span><div className={`${WIDGET_TITLE_CLASS} agent-widget-title`}>
                <Brain className={`${WIDGET_ICON_CLASS} agent-widget-icon`} aria-hidden="true" focusable="false" />
                <h2 className={WIDGET_TITLE_H2_CLASS} id="agent-memory-context-title">Memory context</h2>
              </div></div>
              <span className={`${WIDGET_STATUS_CLASS} agent-widget-status`}>{memoryItems.length} nodes</span>
            </header>
            <MemoryContextContent
              memoryItems={memoryItems}
              memoryRelations={memoryRelations}
              injectionDetails={injectionDetails}
              loading={memoryContextLoading}
              unavailable={memoryContextUnavailable}
              injectionUnavailable={injectionUnavailable}
              projectMemoryUnavailable={projectMemoryUnavailable}
              globalMemoryUnavailable={globalMemoryUnavailable}
              selected={selected}
              onSelect={selectMemory}
            />
          </section>
          <section className="min-w-0 [@media(max-width:760px)]:min-h-0 agent-recall" aria-labelledby="agent-recall-title">
            <header className={`${WIDGET_HEADING_CLASS} agent-widget-heading`}>
              <div><span className={`${KICKER_CLASS} agent-memory-kicker`}>INDEPENDENT HISTORY</span><div className={`${WIDGET_TITLE_CLASS} agent-widget-title`}>
                <Search className={`${WIDGET_ICON_CLASS} agent-widget-icon`} aria-hidden="true" focusable="false" />
                <h2 className={WIDGET_TITLE_H2_CLASS} id="agent-recall-title">Memory recall</h2>
              </div></div>
            </header>
            <div className="pb-[0.35rem] agent-recall-content">
              <MemoryRecallContent
                recalls={recallEvents}
                state={recalls.error || recalls.data?.error ? 'unavailable' : !recalls.data ? 'loading' : 'ready'}
              />
            </div>
          </section>
        </div>
      </section>
    </div>
    <AgentMemoryDetailsModal node={selectedNode} onClose={() => setSelected(null)} openerRef={openerRef} />
  </section>;
}

export {
  ExecutionActivityFlow,
  ExecutionGraph,
  ExecutionManager,
  MemoryContextContent,
  MemoryRecallContent,
  RecentSessionHistory,
  SubagentGroups,
  executionActivityIcon,
  executionGraphState,
  formatExecutionDuration,
  managerModelLabel,
  observeAgentMemoryEvents,
  operationalEventLabel,
  projectAgentMemoryMap,
  projectExecutionGraph,
  projectExecutionScaffold,
  projectMemoryRecalls,
  projectObservedMemoryRelations,
  projectOperationalEvents,
  projectSessionInteractions,
  projectWorkerInteraction,
  recallProviderLabel,
  safeActivityType,
  safeSkillLabel,
  safeToolLabel,
  safeWorkerRole,
  sessionDateTime,
  sessionLastObserved,
  visibleRecentRuns,
  workerRoleIcon,
  workerRoleLabel,
};
