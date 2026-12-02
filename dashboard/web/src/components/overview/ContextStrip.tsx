import { parseGoal } from '../NowPanel.tsx';
import type { ProjectState, Workflow } from './types.ts';

const WORKFLOW_PHASES = new Set<string | undefined>(['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed']);
const STATUS_CLASS = 'min-w-0 [overflow-wrap:anywhere] text-[0.72rem]';
const FIELDS_CLASS = 'min-w-0 m-0 grid grid-cols-[minmax(5rem,0.45fr)_minmax(8rem,0.8fr)_minmax(12rem,1.75fr)] gap-[0.25rem_1rem] [&>div]:min-w-0 [&_dt]:opacity-[0.6] [&_dt]:text-[0.62rem] [&_dt]:uppercase [&_dt]:tracking-[0.06em] [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere] [&_dd]:text-[0.72rem] [&_dd]:leading-[1.35] [@media(max-width:840px)]:grid-cols-[minmax(0,0.55fr)_minmax(0,0.8fr)_minmax(0,1.65fr)] [@media(max-width:840px)]:gap-[0.2rem_0.45rem] [@media(max-width:840px)]:[&_dd]:text-[0.64rem] [@media(max-width:420px)]:grid-cols-[minmax(3rem,0.45fr)_minmax(0,0.8fr)_minmax(0,1.45fr)] [@media(max-width:420px)]:[&_dt]:text-[0.56rem] [@media(max-width:420px)]:[&_dd]:text-[0.61rem]';

interface ContextStripProps { workflow?: Workflow | null; workflowLoading?: boolean; workflowError?: unknown; state?: ProjectState | null }

export function ContextStrip({ workflow, workflowLoading, workflowError, state }: ContextStripProps) {
  const phase = WORKFLOW_PHASES.has(workflow?.state) ? workflow?.state : null;
  const task = workflow?.activeTask || null;
  const goal = workflow?.goal || parseGoal(state?.projectState);
  const unavailable = Boolean(workflowError);
  return (
    <header className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-[0.45rem_1rem] min-w-0 border-t-2 border-t-ink border-b border-b-[color:var(--hairline)] pt-[0.45rem] pb-[0.55rem] [@media(max-width:840px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:840px)]:gap-[0.2rem]" aria-label="Current workflow context">
      <span className="m-0 font-display font-[650] text-[0.76rem] leading-[normal] tracking-[0.06em] uppercase">Current workflow</span>
      {unavailable ? (
        <span className={STATUS_CLASS} role="status">Workflow context unavailable.</span>
      ) : workflowLoading || !workflow ? (
        <span className={STATUS_CLASS} role="status">Loading workflow context…</span>
      ) : (
        <dl className={FIELDS_CLASS}>
          <div><dt>phase</dt><dd>{phase || 'not recorded'}</dd></div>
          <div><dt>task</dt><dd title={task || undefined}>{task || 'No active task recorded.'}</dd></div>
          <div><dt>goal</dt><dd title={goal || undefined}>{goal || 'No goal recorded.'}</dd></div>
        </dl>
      )}
    </header>
  );
}
