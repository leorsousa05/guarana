import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { usePoll } from '../hooks/usePoll.ts';
import type { PollState } from '../hooks/usePoll.ts';
import { fmtDur, fmtTs } from '../lib/format.ts';
import { AdvisorHistoryModal } from './AdvisorHistoryModal.tsx';
import { CompletedSubagentsModal } from './CompletedSubagentsModal.tsx';
import { AdvisorPanel } from './activity/AdvisorPanel.tsx';
import {
  AGENT_LIST_CLASS,
  AGENT_ROW_BUTTON_CLASS,
  AGENT_ROW_DETAIL_CLASS,
  AGENT_ROW_NAME_CLASS,
  AGENT_ROW_SELECTED_CLASS,
  AGENT_ROW_STATUS_CLASS,
  AgentSessionNode,
} from './activity/AgentSessionTree.tsx';
import { RecentActivity } from './activity/RecentActivity.tsx';
import { SessionDetail } from './activity/SessionDetail.tsx';
import { OpenCodeWorkerDetail } from './activity/OpenCodeWorkerDetail.tsx';
import { RUNNING_STATUSES, TERMINAL_STATUSES } from './activity/constants.ts';
import { activityStatusColorClass } from './activity/classes.ts';
import { configuredAdvisor, latestAdvisorForRoot } from './activity/advisor.ts';
import { collectOpenCodeWorkers } from './activity/openCodeWorkers.ts';
import { safeAgentLabel } from './activity/privacy.ts';
import { activeSubagentTree, buildSessionTree, rootSessionFrom } from './activity/sessionTree.ts';
import { selectedRunDetailIsRenderable, sessionLabel, terminalTimeLabel } from './activity/sessionStatus.ts';
import { eventActivity, latestEventForSession } from './activity/telemetryEvents.ts';
import type {
  AdvisorHistoryPayload,
  EventsPayload,
  ModelsPayload,
  OpenCodePayload,
  OpenCodeWorker,
  TelemetryRun,
  TelemetrySummary,
  WorkflowInput,
} from './activity/types.ts';

export { rootSessionFrom, activitySessionIDs, buildSessionTree } from './activity/sessionTree.ts';
export { safeToolName } from './activity/privacy.ts';
export { eventsForSession, latestEventForSession } from './activity/telemetryEvents.ts';
export { selectedRunDetailIsRenderable, terminalTimeLabel } from './activity/sessionStatus.ts';
export { latestAdvisorForRoot } from './activity/advisor.ts';
export { RecentActivity } from './activity/RecentActivity.tsx';
export { AdvisorPanel } from './activity/AdvisorPanel.tsx';
export { SessionTimeline } from './activity/SessionTimeline.tsx';
export { SessionMemoryHistory } from './activity/SessionMemoryHistory.tsx';

const WORKFLOW_PHASES = new Set(['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed']);

const AGGREGATE_ITEM_CLASS = 'border-l border-[color:var(--hairline)] pl-[0.75rem] tabular-nums';
const NO_ACTIVE_CLASS = 'm-0 text-[0.76rem] opacity-75';
const SESSIONS_SECTION_CLASS = 'min-w-0 m-0';
const SESSIONS_HEADING_CLASS = 'mt-0 mb-[0.45rem] font-display font-bold text-[0.9rem] leading-[normal] uppercase';
const COMPLETED_HISTORY_BUTTON_CLASS = 'justify-self-start min-h-[2.4rem] border-0 border-t border-[color:var(--hairline)] bg-transparent text-ink py-[0.6rem] px-0 font-display font-semibold text-[0.76rem] leading-[normal] text-left cursor-pointer [&:hover]:text-[color:var(--guarana)] focus-visible:outline-2 focus-visible:outline-[color:var(--guarana)] focus-visible:outline-offset-2';

interface ActivityProps {
  summary: TelemetrySummary | null | undefined;
  workflow?: WorkflowInput | null;
}

interface ActivityContentProps {
  summary: TelemetrySummary | null | undefined;
  workflow?: WorkflowInput | null;
  openCodeState: PollState<OpenCodePayload> | null | undefined;
}

export function Activity({ summary, workflow }: ActivityProps) {
  const openCode = usePoll('/api/opencode/active-subagents', 5000) as PollState<OpenCodePayload>;
  return <ActivityContent summary={summary} workflow={workflow} openCodeState={openCode} />;
}

export function ActivityContent({ summary, workflow, openCodeState }: ActivityContentProps) {
  const root = rootSessionFrom(summary);
  const runs = [...(summary?.runs || [])];
  const runningChildren = runs.filter((run) => run.parentSessionID && RUNNING_STATUSES.has(run.status));
  const openCodeData = openCodeState?.data;
  const openCodeDetailsAvailable = !openCodeState?.error && openCodeData?.available === true;
  const authoritativeCount = !openCodeState?.error
    && openCodeData?.available === true
    && Number.isSafeInteger(openCodeData.runningCount)
    && (openCodeData.runningCount as number) >= 0
    ? openCodeData.runningCount as number
    : null;
  const runningSubagents = authoritativeCount ?? runningChildren.length;
  const showActiveDetails = runningSubagents > 0 && runningChildren.length > 0;
  const openCodeWorkers: OpenCodeWorker[] = collectOpenCodeWorkers(openCodeData?.workers);
  const completedChildren = runs.filter((run) => run.parentSessionID && TERMINAL_STATUSES.has(run.status));
  const recentCompletedChildren = [...completedChildren]
    .sort((a, b) => (b.statusTs ?? b.end ?? b.start ?? 0) - (a.statusTs ?? a.end ?? a.start ?? 0))
    .slice(0, 20);
  const sessionTree = activeSubagentTree(buildSessionTree(runs));
  const [selectedSessionID, setSelectedSessionID] = useState(() => runningChildren[0]?.sessionID || null);
  const [selectedOpenCodeKey, setSelectedOpenCodeKey] = useState(null) as [string | null, Dispatch<SetStateAction<string | null>>];
  const selectedOpenCodeWorker = openCodeWorkers.find((worker) => worker.key === selectedOpenCodeKey) || openCodeWorkers[0] || null;
  const selectedRun = runs.find((run) => run.sessionID === selectedSessionID) || null;
  const showSelectedRunDetail = selectedRunDetailIsRenderable(selectedRun, showActiveDetails);
  const events = usePoll('/api/telemetry/events?limit=200', 5000) as PollState<EventsPayload>;
  const history = usePoll('/api/telemetry/advisor-history?limit=40', 5000) as PollState<AdvisorHistoryPayload>;
  const settings = usePoll('/api/models', 15000) as PollState<ModelsPayload>;
  const [showHistory, setShowHistory] = useState(false);
  const latestAdvisor = latestAdvisorForRoot(history.data?.history, root);
  const advisorStatus = latestAdvisor?.status || (history.error ? 'unavailable' : history.data ? 'not-called' : 'loading');
  const configured = configuredAdvisor(settings.data);
  const workflowPhase = WORKFLOW_PHASES.has(workflow?.state as string) ? workflow?.state : 'idle';
  const totals = runs.reduce((sum, run) => ({ toolCalls: sum.toolCalls + (run.toolCalls || 0), tokens: sum.tokens + (run.tokens || 0), errors: sum.errors + (run.errors || 0) }), { toolCalls: 0, tokens: 0, errors: 0 });
  const observedEvents = events.data?.events || [];
  const [showCompletedHistory, setShowCompletedHistory] = useState(false);
  const completedHistoryTriggerRef = useRef<HTMLButtonElement>(null);
  const completedHistoryRows = recentCompletedChildren.map((run) => ({
    sessionID: run.sessionID,
    agent: safeAgentLabel(run.agent) || 'Subagent',
    status: sessionLabel(run.status),
    activity: eventActivity(latestEventForSession(observedEvents, run.sessionID), run),
    started: fmtTs(run.start),
    elapsed: fmtDur(run.durationMs),
    terminalTime: terminalTimeLabel(run),
    selected: selectedSessionID === run.sessionID,
  }));

  return (
    <section id="now" aria-label="Activity" tabIndex={-1}>
      <header className="mb-[clamp(1rem,2.8vw,1.75rem)] text-left">
        <p className="m-0 mb-[0.25rem] text-[color:var(--guarana)] font-mono font-semibold text-[0.68rem] leading-[normal] tracking-[0.09em] uppercase">Live operations</p>
        <h2 className="font-display text-[1.05rem] font-bold uppercase tracking-[0.06em] mt-[1.5rem] mb-0 border-b border-[color:var(--hairline)] pb-[0.3rem]">Activity</h2>
        <p className="max-w-[58ch] mt-[0.45rem] mb-0 text-[0.78rem] leading-[1.5] opacity-[0.78]">A live view of observed workers, session state, and execution timelines.</p>
        <p className="mt-[0.45rem] mb-0 text-[0.78rem] tabular-nums"><strong className="text-[color:var(--guarana)] font-mono font-bold text-[1.15rem] leading-[normal]">{runningSubagents}</strong> running subagents · {runs.length} observed sessions</p>
      </header>
      <section className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-center gap-[0.55rem_1.25rem] min-w-0 border-l-[3px] border-solid border-l-[color:var(--guarana)] bg-canvas py-[0.6rem] px-[0.75rem] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]" aria-label="Current root dispatch">
        <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-baseline gap-[0.25rem_0.65rem] min-w-0">
          <span className="text-ink font-mono text-[0.62rem] leading-[normal] uppercase opacity-[0.68]">Current root session</span>
          {root
            ? <><strong className="text-[color:var(--leaf)] font-display font-semibold text-[0.72rem] leading-[normal] uppercase">{sessionLabel(root.status)}</strong><code className="min-w-0 [overflow-wrap:anywhere] text-[0.65rem]">{root.sessionID}</code></>
            : <strong className="text-[color:var(--leaf)] font-display font-semibold text-[0.72rem] leading-[normal] uppercase">No root session observed</strong>}
        </div>
        <p className="m-0 text-[0.7rem] [overflow-wrap:anywhere]"><strong className="text-[color:var(--guarana)] font-mono font-bold text-[0.9rem] leading-[normal]">{runningSubagents}</strong> active subagents reported · {runningChildren.length} active telemetry sessions observed</p>
      </section>
      <section className="flex flex-wrap gap-[0.55rem_1rem] items-center border-y border-ink py-[0.75rem] mb-[1.25rem] text-[0.76rem]" aria-label="Observed aggregate totals">
        <strong className="text-[color:var(--guarana)] uppercase tracking-[0.06em]">Aggregates · observed</strong><span className={AGGREGATE_ITEM_CLASS}>{runs.length} sessions</span><span className={AGGREGATE_ITEM_CLASS}>{runs.filter((run) => RUNNING_STATUSES.has(run.status)).length} busy/running</span><span className={AGGREGATE_ITEM_CLASS}>{totals.toolCalls} tool calls</span><span className={AGGREGATE_ITEM_CLASS}>{totals.errors} errors</span><span className={AGGREGATE_ITEM_CLASS}>{totals.tokens} tokens</span>
      </section>
      <section className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-start gap-[clamp(1rem,2.8vw,2rem)] min-w-0 mt-[1.25rem] border-t border-ink pt-[1rem] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]" aria-label="Live execution workbench">
        <div className="min-w-0 grid content-start gap-4 border-r border-[color:var(--hairline)] pr-[clamp(0.8rem,2.3vw,1.4rem)] [@media(max-width:700px)]:border-r-0 [@media(max-width:700px)]:border-b [@media(max-width:700px)]:pt-0 [@media(max-width:700px)]:pr-0 [@media(max-width:700px)]:pb-4 [@media(max-width:700px)]:pl-0">
          <section className={SESSIONS_SECTION_CLASS} aria-labelledby="activity-opencode-workers-title">
            <h3 id="activity-opencode-workers-title" className={SESSIONS_HEADING_CLASS}>OpenCode active workers</h3>
            {openCodeWorkers.length > 0 ? <ul className={AGENT_LIST_CLASS}>
              {openCodeWorkers.map((worker) => <li key={worker.key} className="min-w-0">
                <button
                  type="button"
                  className={`${AGENT_ROW_BUTTON_CLASS}${selectedOpenCodeWorker?.key === worker.key ? ` ${AGENT_ROW_SELECTED_CLASS}` : ''}`}
                  aria-label={`Select OpenCode worker ${worker.agent}, ${worker.status}`}
                  aria-pressed={selectedOpenCodeWorker?.key === worker.key}
                  aria-controls="activity-opencode-worker-detail"
                  onClick={() => setSelectedOpenCodeKey(worker.key)}
                >
                  <span className={AGENT_ROW_NAME_CLASS}>{worker.agent}</span>
                  <span className={`${activityStatusColorClass(worker.status)} ${AGENT_ROW_STATUS_CLASS}`}>{worker.status}</span>
                  <span className={AGENT_ROW_DETAIL_CLASS}>Created · {fmtTs(worker.createdAt)} · Updated · {fmtTs(worker.updatedAt)}</span>
                </button>
              </li>)}
            </ul> : <p className={NO_ACTIVE_CLASS} role="status">{openCodeDetailsAvailable ? 'No OpenCode worker details observed.' : 'OpenCode worker details unavailable.'}</p>}
          </section>
          <section className={SESSIONS_SECTION_CLASS} aria-labelledby="activity-all-sessions-title">
            <h3 id="activity-all-sessions-title" className={SESSIONS_HEADING_CLASS}>Agent sessions</h3>
            {showActiveDetails
              ? <ul className={AGENT_LIST_CLASS}>{sessionTree.map((node) => (
                <AgentSessionNode
                  key={node.run.sessionID}
                  node={node}
                  selectedSessionID={selectedSessionID}
                  observedEvents={observedEvents}
                  onSelect={setSelectedSessionID}
                />
              ))}</ul>
              : <p className={NO_ACTIVE_CLASS} role="status">{runningSubagents === 0 ? 'No active subagents.' : 'No active telemetry sessions observed.'}</p>}
          </section>
          {runningSubagents > 0 && runningChildren.length === 0 && <p className={NO_ACTIVE_CLASS} role="status">
            OpenCode reports {runningSubagents} active subagent{runningSubagents === 1 ? '' : 's'}; telemetry details are not available.
          </p>}
          {completedChildren.length > 0 && <button
            ref={completedHistoryTriggerRef}
            type="button"
            className={COMPLETED_HISTORY_BUTTON_CLASS}
            aria-haspopup="dialog"
            aria-expanded={showCompletedHistory}
            aria-controls="completed-subagents-dialog"
            onClick={() => setShowCompletedHistory(true)}
          >Completed history · {completedChildren.length}</button>}
        </div>
        <section className="min-w-0 grid content-start gap-4" aria-label="Selected worker and session details">
          {selectedOpenCodeWorker
            ? <OpenCodeWorkerDetail worker={selectedOpenCodeWorker} />
            : <p className={NO_ACTIVE_CLASS} role="status">Select an observed OpenCode worker to view its details.</p>}
          {showSelectedRunDetail
            ? <SessionDetail key={selectedSessionID} run={selectedRun as TelemetryRun} />
            : <p className={NO_ACTIVE_CLASS} role="status">Select an active or completed telemetry session to view its details.</p>}
        </section>
      </section>
      <div className="grid grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] items-start gap-[clamp(1rem,2.8vw,2rem)] mt-[1.5rem] border-t border-ink pt-[1rem] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [&>*]:min-w-0">
        <section aria-label="Workflow status">
          <h3 className="m-0 mb-[0.5rem] font-display font-bold text-[0.86rem] leading-[normal] uppercase">Workflow</h3>
          <p className="m-0 text-[0.76rem]">Current phase · <strong className="text-[color:var(--guarana)] capitalize">{workflowPhase}</strong></p>
        </section>
        <aside className="grid gap-[1.4rem] content-start min-w-0 [overflow-wrap:anywhere]" aria-label="Supporting signals">
          <AdvisorPanel latestAdvisor={latestAdvisor} advisorStatus={advisorStatus} configured={configured} history={history} onShowHistory={() => setShowHistory(true)} />
          <RecentActivity state={events} />
        </aside>
      </div>
      {showHistory && <AdvisorHistoryModal state={history} onClose={() => setShowHistory(false)} />}
      {showCompletedHistory && <CompletedSubagentsModal
        rows={completedHistoryRows}
        totalCount={completedChildren.length}
        triggerRef={completedHistoryTriggerRef}
        onSelectSession={setSelectedSessionID}
        onClose={() => setShowCompletedHistory(false)}
      />}
    </section>
  );
}
