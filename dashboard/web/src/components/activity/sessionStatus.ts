import { RUNNING_STATUSES, TERMINAL_STATUSES } from './constants.ts';
import { fmtTs } from '../../lib/format.ts';
import type { TelemetryRun } from './types.ts';

export function sessionLabel(status: string): string {
  if (RUNNING_STATUSES.has(status)) return 'running';
  if (['created', 'idle', 'retry', 'error', 'failed', 'cancelled', 'completed', 'compacted'].includes(status)) return status;
  return 'latest';
}

export function terminalTimeLabel(run: TelemetryRun): string {
  const statusTs = Number.isFinite(run.statusTs) ? run.statusTs as number : null;
  if (statusTs !== null && TERMINAL_STATUSES.has(run.status)) {
    return `${run.status === 'completed' ? 'Completed' : 'Terminal status observed'} · ${fmtTs(statusTs)}`;
  }
  return `Last observed · ${fmtTs(Number.isFinite(run.end) ? run.end : null)}`;
}

export function selectedRunDetailIsRenderable(run: TelemetryRun | null | undefined, showActiveDetails: boolean): boolean {
  return Boolean(run && (showActiveDetails || TERMINAL_STATUSES.has(run.status)));
}
