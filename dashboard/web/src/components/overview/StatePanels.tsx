import { ACTIVE_STATUSES } from './constants.ts';
import { activeRootFromTelemetry, latestAdvisorForRoot, mostRecentRootFromTelemetry } from './telemetry.ts';
import type { AdvisorHistoryData, LearningReviewData, Poll, TelemetrySummary, WorkersData } from './types.ts';
import { projectOverviewWorkers } from './workers.ts';

export function WorkersPanel({ state }: { state?: Poll<WorkersData> }) {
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

export function AdvisorPanel({ summary, summaryError, summaryLoading, history }: AdvisorPanelProps) {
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

export function LearningReviewHistory({ state }: { state?: Poll<LearningReviewData> }) {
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
