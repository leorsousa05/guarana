import { useEffect, useState } from 'react';
import { EmptyState } from './common.tsx';
import { fmtTs } from '../lib/format.ts';

type WorkflowState = 'idle' | 'planning' | 'building' | 'coding' | 'verifying' | 'debugging' | 'completed';

type NodeStatus = 'current' | 'passed' | 'upcoming';

type WorkflowHistoryEntry = {
  ts?: number | string;
  event: string;
  from: string;
  to: string;
  note?: string;
};

type ParallelTask = {
  id: string;
  mode: string;
  status: string;
  dependsOn: string[];
};

type ParallelRun = {
  status: string;
  updatedAt?: number;
  tasks: ParallelTask[];
};

type WorkflowData = {
  state?: WorkflowState;
  engine?: string;
  activeTask?: string;
  skill?: string;
  goal?: string;
  condition?: string;
  updatedAt?: number | string;
  history?: WorkflowHistoryEntry[];
  parallelRun?: ParallelRun | null;
};

const STATE_ORDER: WorkflowState[] = ['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed'];

// State machine for the workflow visualizer (mirrors orchestrator/state.js).
const TRANSITIONS: Partial<Record<WorkflowState, string>> = {
  planning: 'plan_complete',
  building: 'run_start',
  coding: 'code_complete',
  verifying: 'verify_pass',
  debugging: 'debug_complete',
};

const STATE_LABEL: Record<WorkflowState, string> = {
  idle: 'Idle',
  planning: 'Planning',
  building: 'Building',
  coding: 'Coding',
  verifying: 'Verifying',
  debugging: 'Debugging',
  completed: 'Completed',
};

// Tailwind class strings. Arbitrary values keep the measurements of the
// workflow styles they replaced; `leading-[normal]` is the line-height that
// the old `font` shorthands reset to (Tailwind's `leading-normal` is 1.5).
const CURRENT_LABEL_CLASS = 'm-0 font-display text-[0.7rem] font-semibold leading-[normal] tracking-[0.05em] uppercase opacity-65';
const PARALLEL_STATE_CLASS = 'm-0 text-[0.72rem] opacity-[0.72]';
const DETAIL_SUMMARY_CLASS = 'cursor-pointer [overflow-wrap:anywhere] line-clamp-2 group-open:block';
const HISTORY_NOTE_CLASS = `${DETAIL_SUMMARY_CLASS} opacity-75`;
const DL_LABEL_CLASS = 'm-0 font-display font-medium leading-[normal] uppercase tracking-[0.05em] opacity-65';
const NODE_TONE: Record<NodeStatus, { edge: string; text: string; index: string }> = {
  passed: {
    edge: 'border-t-[color:var(--leaf)]',
    text: 'text-[color:var(--leaf)]',
    index: 'text-[color:var(--leaf)]',
  },
  current: {
    edge: 'border-t-[color:var(--guarana)]',
    text: 'text-[color:var(--guarana)]',
    index: 'font-bold text-[color:var(--guarana)]',
  },
  upcoming: {
    edge: 'border-t-[color:var(--warning)]',
    text: 'text-[color:var(--warning)]',
    index: 'opacity-55',
  },
};
const PHASE_TONE: Record<NodeStatus, string> = {
  current: 'border-l-[color:var(--guarana)]',
  passed: 'border-l-[color:var(--leaf)]',
  upcoming: 'border-l-[color:var(--amber)]',
};

function activeIndex(state: WorkflowState) {
  const i = STATE_ORDER.indexOf(state);
  return i === -1 ? 0 : i;
}

function EdgeArrow({ state }: { state: WorkflowState }) {
  const ev = TRANSITIONS[state];
  if (!ev) return null;
  return <span className="flex items-baseline gap-[0.25rem] mt-[0.1rem] font-mono text-[0.6rem] leading-[1.4] text-ink opacity-65 [overflow-wrap:anywhere]"><span aria-hidden="true">→</span> {ev}</span>;
}

function WorkflowText({ text, className }: { text?: string; className?: string }) {
  if (!text) return '—';
  return <details className="group min-w-0">
    <summary className={className}>{text}</summary>
    <p className="m-0 mt-[0.35rem] [overflow-wrap:anywhere] whitespace-pre-wrap">{text}</p>
  </details>;
}

function ParallelSubtasks({ parallelRun }: { parallelRun: ParallelRun | null }) {
  const unavailable = parallelRun?.status === 'unavailable'
    || (parallelRun !== null && parallelRun !== undefined
      && (!Array.isArray(parallelRun.tasks) || typeof parallelRun.status !== 'string'));
  const updatedAt = parallelRun?.updatedAt;
  const updated = typeof updatedAt === 'number' && Number.isSafeInteger(updatedAt)
    ? new Date(updatedAt)
    : null;
  const updatedDateTime = updated && Number.isFinite(updated.getTime()) ? updated.toISOString() : null;

  return (
    <section className="min-w-0 mt-[clamp(1.2rem,3vw,2rem)] border-t border-t-ink pt-[0.7rem]" aria-label="Parallel subtasks">
      <header className="mb-[0.5rem] flex flex-wrap items-baseline justify-between gap-[0.35rem_1rem]">
        <div>
          <h3 className="m-0 font-display font-semibold text-[0.82rem] leading-[normal]">Parallel subtasks</h3>
          <p className={PARALLEL_STATE_CLASS}>Read-only · current workflow run</p>
        </div>
        {parallelRun && !unavailable && (
          <span className="font-mono text-[0.62rem] leading-[normal] uppercase tracking-[0.04em] text-ink">Read-only</span>
        )}
      </header>
      {!parallelRun && (
        <p className={PARALLEL_STATE_CLASS} role="status">No parallel DAG is bound to this workflow run.</p>
      )}
      {unavailable && (
        <p className={PARALLEL_STATE_CLASS} role="status">Parallel DAG status unavailable.</p>
      )}
      {parallelRun && !unavailable && (
        <>
          <dl className="m-0 mb-[0.5rem] grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0_0.85rem] tabular-nums [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)]" aria-label="Parallel run status">
            <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.4rem]">
              <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.62rem]`}>Run status</dt>
              <dd className="m-0 text-[0.75rem] [overflow-wrap:anywhere]"><span className="font-mono uppercase">{parallelRun.status}</span></dd>
            </div>
            <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.4rem]">
              <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.62rem]`}>Updated</dt>
              <dd className="m-0 text-[0.75rem] [overflow-wrap:anywhere]">{updatedDateTime ? <time dateTime={updatedDateTime}>{fmtTs(parallelRun.updatedAt)}</time> : 'Unavailable'}</dd>
            </div>
          </dl>
          {parallelRun.tasks.length > 0 ? (
            <ol className="m-0 grid list-none grid-cols-[repeat(2,minmax(0,1fr))] gap-[0_1rem] p-0 [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]" aria-label="Parallel tasks">
              {parallelRun.tasks.map((task) => (
                <li className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.55rem]" key={task.id}>
                  <article aria-labelledby={`wf-parallel-task-${task.id}`}>
                    <header className="flex flex-wrap items-baseline gap-[0.2rem_0.8rem]">
                      <h4 className="m-0 min-w-0 flex-[1_1_100%] font-display font-semibold text-[0.78rem] leading-[1.4] [overflow-wrap:anywhere]" id={`wf-parallel-task-${task.id}`}><code>{task.id}</code></h4>
                      <span className="font-mono text-[0.63rem] leading-[1.45] [overflow-wrap:anywhere]">Mode: {task.mode}</span>
                      <span className="font-mono text-[0.63rem] leading-[1.45] [overflow-wrap:anywhere]">Status: {task.status}</span>
                    </header>
                    <div className="mt-[0.4rem] grid grid-cols-[6.5rem_minmax(0,1fr)] gap-[0.25rem_0.6rem] border-t border-t-[color:var(--hairline)] pt-[0.35rem] [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)]">
                      <h5 className={`${DL_LABEL_CLASS} text-[0.62rem]`}>Dependencies</h5>
                      {task.dependsOn.length > 0 ? (
                        <ul className="m-0 flex min-w-0 list-none flex-wrap gap-[0.2rem_0.65rem] p-0 text-[0.7rem] [overflow-wrap:anywhere]" aria-label={`Dependencies of ${task.id}`}>
                          {task.dependsOn.map((dependency) => <li key={dependency}><code className="[overflow-wrap:anywhere]">{dependency}</code></li>)}
                        </ul>
                      ) : <p className="m-0 min-w-0 text-[0.7rem] [overflow-wrap:anywhere]">None</p>}
                    </div>
                  </article>
                </li>
              ))}
            </ol>
          ) : <p className={PARALLEL_STATE_CLASS} role="status">No subtasks are recorded for this run.</p>}
        </>
      )}
    </section>
  );
}

export function Workflow({ data }: { data?: WorkflowData }) {
  const state = data?.state || 'idle';
  const idx = activeIndex(state);
  const [selectedPhase, setSelectedPhase] = useState(state);
  useEffect(() => setSelectedPhase(state), [state]);
  const selectedIndex = activeIndex(selectedPhase);
  const phaseStatus = selectedPhase === state ? 'current' : selectedIndex < idx ? 'passed' : 'upcoming';
  const phaseHistory = (data?.history || [])
    .filter((entry) => entry.from === selectedPhase || entry.to === selectedPhase)
    .slice()
    .reverse();
  const parallelRun = data?.parallelRun;
  const parallelStatus = parallelRun?.status === 'unavailable'
    ? 'unavailable'
    : typeof parallelRun?.status === 'string'
      ? `${parallelRun.status} · ${Array.isArray(parallelRun.tasks) ? parallelRun.tasks.length : 0} subtasks`
      : 'no parallel run';
  return (
    <section className="min-w-0 **:min-w-0" aria-label="Workflow state machine">
      <h2 className="section-title">Workflow</h2>
      {data?.engine === 'not-found' ? (
        <EmptyState copy="Orchestrator core not deployed. Run: guarana plugin install --project" />
      ) : (
        <>
          <div className="mb-[1.2rem] grid grid-cols-[minmax(0,1fr)_minmax(10rem,0.38fr)] items-end gap-[1rem_2rem] border-t border-t-ink border-b border-b-[color:var(--hairline)] pt-[0.85rem] pb-[1rem] [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:480px)]:gap-[0.75rem]">
            <div className="min-w-0">
              <p className={`${CURRENT_LABEL_CLASS} mb-[0.2rem]`}>Active task</p>
              <p className="m-0 max-w-[76ch] font-display text-[clamp(1.05rem,2.25vw,1.5rem)] font-semibold leading-[1.35] tracking-[-0.02em] [overflow-wrap:anywhere]">{data?.activeTask || 'No active task'}</p>
            </div>
            <div className="min-w-0 border-l border-l-[color:var(--hairline)] pl-[1rem] [@media(max-width:480px)]:border-l-0 [@media(max-width:480px)]:border-t [@media(max-width:480px)]:border-t-[color:var(--hairline)] [@media(max-width:480px)]:p-[0.55rem_0_0]">
              <p className={`${CURRENT_LABEL_CLASS} mb-[0.2rem]`}>Current phase</p>
              <h3 className="m-0 text-[color:var(--guarana)] font-display font-bold text-[clamp(1.05rem,2vw,1.3rem)] leading-[1.3] [overflow-wrap:anywhere]">{STATE_LABEL[state]}</h3>
            </div>
          </div>
          <p className="-mt-[0.65rem] mb-[0.8rem] flex flex-wrap justify-between gap-[0.3rem_1rem] border-b border-b-[color:var(--hairline)] pb-[0.55rem] font-mono text-[0.64rem] text-ink opacity-[0.78]">
            <span>Selected phase: <strong className="font-semibold text-[color:var(--guarana)]">{STATE_LABEL[selectedPhase]}</strong> · {phaseHistory.length} related transitions</span>
            <span>Parallel run: <strong className="font-semibold text-[color:var(--guarana)]">{parallelStatus}</strong></span>
          </p>

          <ol className="m-0 mb-[clamp(1.25rem,3vw,2rem)] grid grid-cols-[repeat(7,minmax(0,1fr))] list-none p-0 [@media(max-width:840px)]:grid-cols-[repeat(4,minmax(0,1fr))] [@media(max-width:480px)]:grid-cols-[repeat(2,minmax(0,1fr))]" aria-label="Workflow phases">
            {STATE_ORDER.map((s, i) => {
              const status: NodeStatus = s === state ? 'current' : i < idx ? 'passed' : 'upcoming';
              const tone = NODE_TONE[status];
              return (
                <li
                  key={s}
                  className={`min-w-0 border-t-2 border-r border-b border-r-[color:var(--hairline)] border-b-[color:var(--hairline)] p-[0.45rem_0.45rem_0.5rem] first:border-l first:border-l-[color:var(--hairline)] ${tone.edge}`}
                >
                  <button
                    type="button"
                    className={`${s === selectedPhase ? 'underline decoration-ink underline-offset-[0.2em] ' : ''}grid w-full min-h-[4.5rem] cursor-pointer grid-cols-[2ch_minmax(0,1fr)] items-start gap-[0.25rem_0.4rem] border-0 bg-transparent py-[0.1rem] text-left text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guarana)] [@media(max-width:480px)]:min-h-[4rem]`}
                    aria-current={s === state ? 'step' : undefined}
                    aria-pressed={s === selectedPhase}
                    onClick={() => setSelectedPhase(s)}
                  >
                    <span className={`col-start-1 font-mono text-[0.64rem] leading-[normal] ${tone.index}`}>{i + 1}</span>
                    <span className="col-start-2 grid gap-[0.2rem]">
                      <span className={`font-display font-semibold text-[0.72rem] leading-[1.35] uppercase tracking-[0.035em] [overflow-wrap:anywhere] ${tone.text}`}>{STATE_LABEL[s]}</span>
                      <span className={`font-mono font-medium text-[0.62rem] leading-[1.35] uppercase tracking-[0.035em] ${tone.text}`}>
                        {s === state ? 'Current' : i < idx ? 'Passed' : 'Upcoming'}
                      </span>
                      <EdgeArrow state={s} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <section className="grid grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)] items-start gap-[clamp(1rem,3vw,2rem)] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]" aria-label="Workflow evidence">
            <div className="min-w-0">
              <section className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[0.5rem_1rem] border-t border-b border-t-[color:var(--hairline)] border-b-[color:var(--hairline)] border-l-[3px] px-[0.75rem] py-[0.6rem] [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)] ${PHASE_TONE[phaseStatus]}`} aria-live="polite" aria-label={`${STATE_LABEL[selectedPhase]} phase details`}>
                <div>
                  <p className={`${CURRENT_LABEL_CLASS} mb-[0.15rem]`}>{phaseStatus === 'current' ? 'Current phase' : phaseStatus === 'passed' ? 'Completed phase' : 'Upcoming phase'}</p>
                  <h3 className="m-0 font-display font-semibold text-[0.95rem] leading-[normal]">{STATE_LABEL[selectedPhase]}</h3>
                  <p className="m-0 mt-[0.25rem] text-[0.72rem] opacity-75">
                    {TRANSITIONS[selectedPhase]
                      ? `Advances on ${TRANSITIONS[selectedPhase]}.`
                      : selectedPhase === 'completed' ? 'This run is complete.' : 'Waiting for a task to begin.'}
                  </p>
                </div>
                <p className="m-0 mt-[0.25rem] text-right text-[0.72rem] tabular-nums opacity-75 [@media(max-width:480px)]:text-left">
                  {phaseHistory.length ? `${phaseHistory.length} related transition${phaseHistory.length === 1 ? '' : 's'}.` : 'No transition recorded for this phase yet.'}
                </p>
              </section>

              <section className="mt-[1rem] max-w-full border-t border-t-ink pt-[0.55rem]" aria-label={`${STATE_LABEL[selectedPhase]} transitions`}>
                <h3 className="m-0 mb-[0.45rem] font-display font-semibold text-[0.75rem] leading-[normal] uppercase tracking-[0.05em]">Transitions · {STATE_LABEL[selectedPhase]}</h3>
                <ul className="m-0 list-none p-0">
                  {phaseHistory.map((h, i) => (
                    <li key={`${h.ts || i}-${h.event}`} className="grid grid-cols-[minmax(0,0.9fr)_minmax(7rem,0.75fr)_minmax(0,1.4fr)_max-content] items-baseline gap-[0.4rem_0.65rem] border-t border-t-[color:var(--hairline)] py-[0.5rem] text-[0.76rem] [@media(max-width:840px)]:grid-cols-[minmax(0,1fr)_auto]">
                      <span className="inline-flex flex-wrap items-baseline gap-[0.2rem_0.35rem] text-[0.72rem] [overflow-wrap:anywhere]">
                        <span className="tabular-nums">{h.from}</span>
                        <span aria-hidden="true">→</span>
                        <span className="tabular-nums">{h.to}</span>
                      </span>
                      <code className="max-w-full text-[0.68rem] [overflow-wrap:anywhere]">{h.event}</code>
                      {h.note ? <WorkflowText className={HISTORY_NOTE_CLASS} text={h.note} /> : <span />}
                      {h.ts ? <time className="text-[0.68rem] opacity-60 [overflow-wrap:anywhere]" dateTime={new Date(h.ts).toISOString()}>{fmtTs(h.ts)}</time> : <span />}
                    </li>
                  ))}
                </ul>
                {phaseHistory.length === 0 && <p className="m-0 py-[0.5rem] text-[0.74rem] text-ink opacity-70">No recorded transitions for this phase.</p>}
              </section>
            </div>

            <aside className="min-w-0 border-l border-l-[color:var(--hairline)] pl-[clamp(0.8rem,2vw,1.3rem)] [@media(max-width:700px)]:border-l-0 [@media(max-width:700px)]:border-t [@media(max-width:700px)]:border-t-[color:var(--hairline)] [@media(max-width:700px)]:p-[0.85rem_0_0]" aria-label="Task metadata">
              <h3 className="m-0 mb-[0.5rem] font-display font-semibold text-[0.78rem] leading-[normal] uppercase tracking-[0.05em]">Task details</h3>
              <dl className="m-0 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0_0.85rem] tabular-nums [@media(max-width:480px)]:gap-[0_0.65rem]">
                <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.45rem]">
                  <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.63rem]`}>skill</dt>
                  <dd className="m-0 text-[0.78rem] leading-[1.45] [overflow-wrap:anywhere]">{data?.skill ? `guarana:${data.skill}` : '—'}</dd>
                </div>
                <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.45rem]">
                  <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.63rem]`}>goal</dt>
                  <dd className="m-0 text-[0.78rem] leading-[1.45] [overflow-wrap:anywhere]"><WorkflowText className={DETAIL_SUMMARY_CLASS} text={data?.goal} /></dd>
                </div>
                <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.45rem]">
                  <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.63rem]`}>condition</dt>
                  <dd className="m-0 text-[0.78rem] leading-[1.45] [overflow-wrap:anywhere]"><WorkflowText className={DETAIL_SUMMARY_CLASS} text={data?.condition} /></dd>
                </div>
                <div className="min-w-0 border-t border-t-[color:var(--hairline)] py-[0.45rem]">
                  <dt className={`${DL_LABEL_CLASS} mb-[0.12rem] text-[0.63rem]`}>updated</dt>
                  <dd className="m-0 text-[0.78rem] leading-[1.45] [overflow-wrap:anywhere]">{data?.updatedAt ? fmtTs(data.updatedAt) : '—'}</dd>
                </div>
              </dl>
            </aside>
          </section>
          <ParallelSubtasks parallelRun={data?.parallelRun ?? null} />
        </>
      )}
    </section>
  );
}
