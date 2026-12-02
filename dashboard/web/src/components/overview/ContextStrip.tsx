import { parseGoal } from '../NowPanel.tsx';
import type { ProjectState, Workflow } from './types.ts';

const WORKFLOW_PHASES = new Set<string | undefined>(['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed']);

interface ContextStripProps { workflow?: Workflow | null; workflowLoading?: boolean; workflowError?: unknown; state?: ProjectState | null }

export function ContextStrip({ workflow, workflowLoading, workflowError, state }: ContextStripProps) {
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
