import { ACTIVE_STATUSES } from './constants.ts';
import { activeRootFromTelemetry, latestAdvisorForRoot, mostRecentRootFromTelemetry } from './telemetry.ts';
import type { AdvisorHistoryData, LearningReviewData, Poll, TelemetrySummary, WorkersData } from './types.ts';
import { projectOverviewWorkers } from './workers.ts';

const PANEL_CLASS = 'flex flex-col min-w-0 min-h-0 border-t border-[color:var(--hairline)] pt-[0.4rem] pb-[0.25rem]';
const PANEL_HEAD_CLASS = 'flex items-baseline justify-between flex-none gap-2 mb-[0.28rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[650] [&_h2]:text-[0.76rem] [&_h2]:leading-[normal] [&_h2]:tracking-[0.06em] [&_h2]:uppercase [&>span]:text-ink [&>span]:opacity-[0.65] [&>span]:text-[0.64rem] [&>span]:whitespace-nowrap [@media(max-width:420px)]:[&_h2]:text-[0.68rem] [@media(max-width:420px)]:[&>span]:text-[0.57rem]';
const STATE_CLASS = 'my-[0.15rem] text-[0.7rem] leading-[1.4] [overflow-wrap:anywhere] [@media(max-width:420px)]:text-[0.63rem]';
const WORKER_LIST_CLASS = 'flex-[1_1_0] min-h-0 max-h-full overflow-y-auto overscroll-contain [scrollbar-width:thin] list-none m-0 p-0 border-t border-[color:var(--hairline)] [&>li]:grid [&>li]:grid-cols-[minmax(0,1fr)_auto] [&>li]:items-baseline [&>li]:gap-[0.1rem_0.5rem] [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)] [&>li]:py-[0.28rem] [&>li]:px-[0.15rem] [&>li]:text-[0.68rem] [@media(max-width:420px)]:[&>li]:py-[0.2rem] [@media(max-width:420px)]:[&>li]:px-[0.1rem]';
const WORKER_STATUS_CLASS = 'col-start-2 row-start-1 lowercase text-[color:var(--leaf)]';
const WORKER_STATUS_BUSY_CLASS = 'col-start-2 row-start-1 lowercase text-[color:var(--amber)]';
const LEARNING_REVIEW_LIST_CLASS = 'list-none m-0 p-0 overflow-auto text-[0.62rem] [&>li]:grid [&>li]:grid-cols-[auto_auto] [&>li]:justify-between [&>li]:gap-[0.12rem_0.4rem] [&>li]:border-t [&>li]:border-[color:var(--hairline)] [&>li]:py-[0.16rem] [&>li>small]:col-span-full [&>li>small]:opacity-[0.72] [&>li>small]:[overflow-wrap:anywhere]';

export function WorkersPanel({ state }: { state?: Poll<WorkersData> }) {
  const workers = projectOverviewWorkers(state);
  const count = state?.data?.runningCount as number;
  const available = !state?.error && state?.data?.available === true
    && Number.isSafeInteger(count) && count >= 0 && Array.isArray(state?.data?.workers);
  return (
    <section className={PANEL_CLASS} aria-labelledby="ov-workers-title">
      <header className={PANEL_HEAD_CLASS}>
        <h2 id="ov-workers-title">Active workers</h2>
        {available && Number.isSafeInteger(count) && <span>{count} observed</span>}
      </header>
      {state?.error || (state?.data && !available) ? (
        <p className={STATE_CLASS} role="status">Active worker status unavailable.</p>
      ) : !state?.data ? (
        <p className={STATE_CLASS} role="status">Loading active workers…</p>
      ) : workers.length ? (
        <ul className={WORKER_LIST_CLASS} aria-label="Observed active workers">
          {workers.map((worker) => <li key={worker.key}>
            <span className="min-w-0 font-[650] [overflow-wrap:anywhere]">{worker.agent}</span>
            <span className={worker.status === 'busy' ? WORKER_STATUS_BUSY_CLASS : WORKER_STATUS_CLASS}>{worker.status}</span>
            <code className="col-span-full justify-self-start text-[0.58rem] opacity-[0.7]" aria-label="Opaque worker reference">ref {worker.key.slice(0, 8)}…{worker.key.slice(-4)}</code>
          </li>)}
        </ul>
      ) : Number.isSafeInteger(count) && count > 0 ? (
        <p className={STATE_CLASS} role="status">{count} active {count === 1 ? 'worker' : 'workers'} reported; worker details unavailable.</p>
      ) : (
        <p className={STATE_CLASS} role="status">No active workers observed.</p>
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
    <section className={PANEL_CLASS} aria-labelledby="ov-advisor-title">
      <header className={PANEL_HEAD_CLASS}><h2 id="ov-advisor-title">Advisor runtime</h2></header>
      <p className={STATE_CLASS} role="status">{status}</p>
    </section>
  );
}

export function LearningReviewHistory({ state }: { state?: Poll<LearningReviewData> }) {
  const rows = Array.isArray(state?.data?.history) ? state.data.history.slice(0, 25) : [];
  return (
    <section className={PANEL_CLASS} aria-labelledby="ov-learning-review-title">
      <header className={PANEL_HEAD_CLASS}><h2 id="ov-learning-review-title">Learning review history</h2></header>
      {state?.error || state?.data?.error ? <p className={STATE_CLASS} role="status">Learning review history unavailable.</p>
        : !state?.data ? <p className={STATE_CLASS} role="status">Loading learning review history…</p>
          : !rows.length ? <p className={STATE_CLASS} role="status">No learning reviews recorded.</p>
            : <ol className={LEARNING_REVIEW_LIST_CLASS} aria-label="Recent learning reviews">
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
