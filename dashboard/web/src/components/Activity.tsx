import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { usePoll } from '../hooks/usePoll.ts';
import type { PollState } from '../hooks/usePoll.ts';
import { fmtDur, fmtTs } from '../lib/format.ts';
import { AdvisorHistoryModal } from './AdvisorHistoryModal.tsx';
import { CompletedSubagentsModal } from './CompletedSubagentsModal.tsx';
import { AdvisorPanel } from './activity/AdvisorPanel.tsx';
import { AgentSessionNode } from './activity/AgentSessionTree.tsx';
import { RecentActivity } from './activity/RecentActivity.tsx';
import { SessionDetail } from './activity/SessionDetail.tsx';
import { OpenCodeWorkerDetail } from './activity/OpenCodeWorkerDetail.tsx';
import { RUNNING_STATUSES, TERMINAL_STATUSES } from './activity/constants.ts';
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
    <section id="now" className="activity" aria-label="Activity" tabIndex={-1}>
      <header className="activity-page-head">
        <p className="activity-kicker">Live operations</p>
        <h2 className="section-title">Activity</h2>
        <p className="activity-description">A live view of observed workers, session state, and execution timelines.</p>
        <p className="activity-monitor-summary"><strong>{runningSubagents}</strong> running subagents · {runs.length} observed sessions</p>
      </header>
      <section className="activity-dispatch-focus" aria-label="Current root dispatch">
        <div className="activity-dispatch-root">
          <span>Current root session</span>
          {root
            ? <><strong>{sessionLabel(root.status)}</strong><code>{root.sessionID}</code></>
            : <strong>No root session observed</strong>}
        </div>
        <p><strong>{runningSubagents}</strong> active subagents reported · {runningChildren.length} active telemetry sessions observed</p>
      </section>
      <section className="activity-aggregates" aria-label="Observed aggregate totals">
        <strong>Aggregates · observed</strong><span>{runs.length} sessions</span><span>{runs.filter((run) => RUNNING_STATUSES.has(run.status)).length} busy/running</span><span>{totals.toolCalls} tool calls</span><span>{totals.errors} errors</span><span>{totals.tokens} tokens</span>
      </section>
      <section className="activity-live-workbench" aria-label="Live execution workbench">
        <div className="activity-live-roster">
          <section className="activity-sessions" aria-labelledby="activity-opencode-workers-title">
            <h3 id="activity-opencode-workers-title">OpenCode active workers</h3>
            {openCodeWorkers.length > 0 ? <ul className="activity-agent-list activity-opencode-worker-list">
              {openCodeWorkers.map((worker) => <li key={worker.key} className="activity-agent-node">
                <button
                  type="button"
                  className={`activity-agent-button activity-opencode-worker-button${selectedOpenCodeWorker?.key === worker.key ? ' activity-agent-button--selected' : ''}`}
                  aria-label={`Select OpenCode worker ${worker.agent}, ${worker.status}`}
                  aria-pressed={selectedOpenCodeWorker?.key === worker.key}
                  aria-controls="activity-opencode-worker-detail"
                  onClick={() => setSelectedOpenCodeKey(worker.key)}
                >
                  <span className="activity-agent-name">{worker.agent}</span>
                  <span className={`activity-status activity-status--${worker.status}`}>{worker.status}</span>
                  <span className="activity-agent-time">Created · {fmtTs(worker.createdAt)} · Updated · {fmtTs(worker.updatedAt)}</span>
                </button>
              </li>)}
            </ul> : <p className="activity-no-active" role="status">{openCodeDetailsAvailable ? 'No OpenCode worker details observed.' : 'OpenCode worker details unavailable.'}</p>}
          </section>
          <section className="activity-sessions" aria-labelledby="activity-all-sessions-title">
            <h3 id="activity-all-sessions-title">Agent sessions</h3>
            {showActiveDetails
              ? <ul className="activity-agent-list">{sessionTree.map((node) => (
                <AgentSessionNode
                  key={node.run.sessionID}
                  node={node}
                  selectedSessionID={selectedSessionID}
                  observedEvents={observedEvents}
                  onSelect={setSelectedSessionID}
                />
              ))}</ul>
              : <p className="activity-no-active" role="status">{runningSubagents === 0 ? 'No active subagents.' : 'No active telemetry sessions observed.'}</p>}
          </section>
          {runningSubagents > 0 && runningChildren.length === 0 && <p className="activity-no-active" role="status">
            OpenCode reports {runningSubagents} active subagent{runningSubagents === 1 ? '' : 's'}; telemetry details are not available.
          </p>}
          {completedChildren.length > 0 && <button
            ref={completedHistoryTriggerRef}
            type="button"
            className="activity-completed-history-button"
            aria-haspopup="dialog"
            aria-expanded={showCompletedHistory}
            aria-controls="completed-subagents-dialog"
            onClick={() => setShowCompletedHistory(true)}
          >Completed history · {completedChildren.length}</button>}
        </div>
        <section className="activity-live-details" aria-label="Selected worker and session details">
          {selectedOpenCodeWorker
            ? <OpenCodeWorkerDetail worker={selectedOpenCodeWorker} />
            : <p className="activity-no-active" role="status">Select an observed OpenCode worker to view its details.</p>}
          {showSelectedRunDetail
            ? <SessionDetail key={selectedSessionID} run={selectedRun as TelemetryRun} />
            : <p className="activity-no-active" role="status">Select an active or completed telemetry session to view its details.</p>}
        </section>
      </section>
      <div className="activity-supporting">
        <section className="activity-workflow-summary" aria-label="Workflow status">
          <h3>Workflow</h3>
          <p>Current phase · <strong>{workflowPhase}</strong></p>
        </section>
        <aside className="activity-signals" aria-label="Supporting signals">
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
