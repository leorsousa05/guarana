import { fmtTs } from '../lib/format.ts';

interface OperationRun {
  status: string;
  errors: number;
}

interface OperationEvent {
  type: string;
  ts: number;
  status?: string;
  ok?: boolean;
}

interface OperationSummary {
  runs?: OperationRun[];
}

interface PulseSignal {
  label: string;
  timestamp: number;
  error: boolean;
}

interface OperationPulseProjection {
  observedSessions: number;
  activeSessions: number;
  errorSignals: number;
  signals: PulseSignal[];
}

interface OperationPulseProps {
  summary?: OperationSummary | null;
  summaryError?: unknown;
  summaryLoading?: boolean;
  events?: OperationEvent[] | null;
  eventsError?: unknown;
  eventsLoading?: boolean;
}

const ACTIVE_STATUSES: ReadonlySet<string> = new Set(['busy', 'running']);
const EVENT_LABELS: Readonly<Record<string, string>> = Object.freeze({
  tool: 'Tool call',
  session: 'Session',
  workflow: 'Workflow',
  todo: 'Todo',
  'advisor-dispatch': 'Advisor dispatch',
  'advisor-execution': 'Advisor execution',
  'memory-injected': 'Memory injected',
  'memory-session': 'Memory session',
  tokens: 'Token usage',
  'telemetry-error': 'Telemetry error',
  'memory-error': 'Memory error',
  'orchestrator-error': 'Orchestrator error',
  error: 'Error',
});
const ERROR_EVENT_TYPES: ReadonlySet<string> = new Set(['telemetry-error', 'memory-error', 'orchestrator-error', 'error']);

const STATE_CLASS = 'my-[0.15rem] text-[0.65rem] leading-[1.35] [overflow-wrap:anywhere]';
const STATS_CLASS = [
  'grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[0.2rem_0.45rem] m-0',
  '[&>div]:min-w-0',
  '[&_dt]:text-ink [&_dt]:font-mono [&_dt]:text-[0.58rem] [&_dt]:leading-[normal] [&_dt]:[overflow-wrap:anywhere] [&_dt]:opacity-[0.68]',
  '[&_dd]:m-0 [&_dd]:font-mono [&_dd]:font-[600] [&_dd]:text-[1rem] [&_dd]:leading-[1.2] [&_dd]:tabular-nums',
].join(' ');
const METER_CLASS = 'block h-[0.34rem] min-w-0 mt-[0.3rem] border border-[color:var(--rule)] bg-canvas';
const METER_FILL_CLASS = 'block h-full bg-healthy';
const EMPTY_METER_CLASS = `${METER_CLASS} [&>span]:w-0`;

function safeTimestamp(value: number): number | null {
  return Number.isFinite(value) && Number.isFinite(new Date(value).getTime()) ? value : null;
}

function isErrorSignal(event: OperationEvent): boolean {
  return ERROR_EVENT_TYPES.has(event.type)
    || event.status === 'error'
    || (event.type === 'tool' && event.ok === false);
}

export function projectOperationPulse(
  summary: OperationSummary | null | undefined,
  events: OperationEvent[] | null | undefined,
): OperationPulseProjection {
  const runs = Array.isArray(summary?.runs)
    ? summary.runs.filter((run) => run && typeof run === 'object' && !Array.isArray(run))
    : [];
  const signals = (Array.isArray(events) ? events : [])
    .filter((event) => event && typeof event === 'object' && !Array.isArray(event)
      && Object.hasOwn(EVENT_LABELS, event.type) && safeTimestamp(event.ts) !== null)
    .map((event, index) => ({
      label: EVENT_LABELS[event.type],
      timestamp: event.ts,
      error: isErrorSignal(event),
      index,
    }))
    .sort((a, b) => b.timestamp - a.timestamp || a.index - b.index)
    .slice(0, 3)
    .map(({ label, timestamp, error }) => ({ label, timestamp, error }));

  return {
    observedSessions: runs.length,
    activeSessions: runs.filter((run) => ACTIVE_STATUSES.has(run.status)).length,
    errorSignals: runs.reduce((total, run) => total
      + (Number.isSafeInteger(run.errors) && run.errors >= 0 ? run.errors : 0), 0),
    signals,
  };
}

export function OperationPulse({
  summary,
  summaryError,
  summaryLoading,
  events,
  eventsError,
  eventsLoading,
}: OperationPulseProps) {
  const summaryReady = !summaryError && !summaryLoading && Array.isArray(summary?.runs);
  const pulse = projectOperationPulse(summary, events);

  return (
    <section className="min-w-0 mb-3 border-t-2 border-t-ink border-b border-b-[color:var(--hairline)] pt-[0.4rem] pb-[0.5rem]" aria-labelledby="operation-pulse-title">
      <header className="flex items-baseline justify-between gap-[0.4rem_1rem] mb-[0.35rem]">
        <h2 id="operation-pulse-title" className="m-0 font-display font-[650] text-[0.75rem] leading-[normal]">Operational pulse</h2>
        <span className="text-ink font-mono text-[0.58rem] leading-[normal] opacity-[0.65]">Observed telemetry</span>
      </header>
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-[0.3rem_1rem] min-w-0">
        <div className="min-w-0" role="group" aria-label="Session aggregates">
          {summaryError || (!summaryLoading && summary && !Array.isArray(summary.runs)) ? (
            <p className={STATE_CLASS} role="alert">Session summary unavailable.</p>
          ) : !summaryReady ? (
            <p className={STATE_CLASS} role="status">Loading session summary…</p>
          ) : (
            <>
              <dl className={STATS_CLASS}>
                <div><dt>Observed</dt><dd>{pulse.observedSessions}</dd></div>
                <div><dt>Active</dt><dd>{pulse.activeSessions}</dd></div>
                <div><dt>Error signals</dt><dd>{pulse.errorSignals}</dd></div>
              </dl>
              {pulse.observedSessions > 0 ? (
                <div
                  className={METER_CLASS}
                  role="meter"
                  aria-label="Active sessions among observed sessions"
                  aria-valuemin={0}
                  aria-valuemax={pulse.observedSessions}
                  aria-valuenow={pulse.activeSessions}
                  aria-valuetext={`${pulse.activeSessions} active of ${pulse.observedSessions} observed sessions`}
                >
                  <span
                    className={METER_FILL_CLASS}
                    style={{ width: `${(pulse.activeSessions / pulse.observedSessions) * 100}%` }}
                    aria-hidden="true"
                  />
                </div>
              ) : (
                <div className={EMPTY_METER_CLASS} role="img"
                  aria-label="No observed sessions; 0 active of 0 observed sessions">
                  <span className={METER_FILL_CLASS} aria-hidden="true" />
                </div>
              )}
            </>
          )}
        </div>
        <div className="min-w-0" role="group" aria-label="Latest telemetry signals">
          <h3 className="m-0 mb-[0.15rem] font-display font-[600] text-[0.65rem] leading-[normal]">Latest signals</h3>
          {summaryError || (!summaryLoading && summary && !Array.isArray(summary.runs)) ? (
            <p className={STATE_CLASS} role="status">Recent signals unavailable.</p>
          ) : !summaryReady ? (
            <p className={STATE_CLASS} role="status">Waiting for session telemetry…</p>
          ) : eventsError ? (
            <p className={STATE_CLASS} role="alert">Recent signals unavailable.</p>
          ) : eventsLoading ? (
            <p className={STATE_CLASS} role="status">Loading recent signals…</p>
          ) : pulse.signals.length ? (
            <ol className="list-none m-0 p-0 border-t border-[color:var(--hairline)]">
              {pulse.signals.map((signal, index) => (
                <li key={`${signal.timestamp}-${signal.label}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-[0.15rem_0.55rem] min-w-0 border-b border-[color:var(--hairline)] py-[0.12rem] text-[0.62rem]">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{signal.label}{signal.error && <span className="text-critical font-[600]"> · error signal</span>}</span>
                  <time className="text-ink font-mono text-[0.55rem] leading-[normal] tabular-nums opacity-[0.7]" dateTime={new Date(signal.timestamp).toISOString()}>{fmtTs(signal.timestamp)}</time>
                </li>
              ))}
            </ol>
          ) : (
            <p className={STATE_CLASS} role="status">No recent signals observed.</p>
          )}
        </div>
      </div>
    </section>
  );
}
