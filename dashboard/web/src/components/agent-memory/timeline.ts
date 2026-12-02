import { SKILL_ACTIVITY_TYPES, SUCCESSFUL_ACTIVITY_TTL_MS } from './constants.ts';
import { inSet, isFiniteNumber } from './guards.ts';
import type { ObservedEvent, SessionRun, TerminalRunTimes } from './types.ts';

export const timestamp = (value: unknown): string => isFiniteNumber(value) ? new Date(value).toLocaleString() : 'Unavailable';

const parseDateValue = (value: unknown): number => typeof value === 'number' ? value : Date.parse(String(value));

export function parseObservedTimestamp(value: unknown): number | null {
  if (isFiniteNumber(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const isPastActivityTtl = (value: unknown, now: number): boolean => {
  const observedAt = parseObservedTimestamp(value);
  return Number.isFinite(now) && observedAt !== null && now - observedAt >= SUCCESSFUL_ACTIVITY_TTL_MS;
};

export function succeededRunTimestamp(run: TerminalRunTimes | null | undefined, timestampField: 'end' | 'endedAt'): unknown {
  const terminalTimestamp = run?.[timestampField];
  if (terminalTimestamp !== null && terminalTimestamp !== undefined) return terminalTimestamp;
  return run?.terminalTimestampInvalid === true ? null : run?.updatedAt;
}

export const isExpiredSucceededRun = (run: TerminalRunTimes | null | undefined, now: number, timestampField: 'end' | 'endedAt' = 'endedAt'): boolean => run?.status === 'succeeded'
  && isPastActivityTtl(succeededRunTimestamp(run, timestampField), now);

const isToolActivity = (event: ObservedEvent | null | undefined) => event && ['tool', 'tool-execution'].includes(event.type);

export const projectedToolExecutionStatus = (status: string | undefined): string => status === 'running' || status === 'error' ? status : 'used';

const isObservedUsedTool = (event: ObservedEvent | null | undefined) => isToolActivity(event)
  && (event!.type === 'tool-execution'
    ? projectedToolExecutionStatus(event!.status) === 'used'
    : event!.status === 'used' || event!.status === 'completed');

export const isExpiredUsedTool = (event: ObservedEvent | null | undefined, now: number) => isObservedUsedTool(event) && isPastActivityTtl(event?.ts, now);

export const isExpiredSucceededObservation = (event: ObservedEvent | null | undefined, now: number) => event?.status === 'succeeded'
  && !inSet(SKILL_ACTIVITY_TYPES, event.type) && isPastActivityTtl(event.ts, now);

export const isExpiryEligibleEvent = (event: ObservedEvent | null | undefined) => isObservedUsedTool(event)
  || (event?.status === 'succeeded' && !inSet(SKILL_ACTIVITY_TYPES, event.type));

export function sessionTime(run: SessionRun): number {
  const parsed = parseDateValue(run.end ?? run.start);
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

export function sessionLastObserved(run: SessionRun): string {
  const parsed = parseDateValue(run.end ?? run.start);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : 'Unavailable';
}

export function sessionDateTime(run: SessionRun): string | undefined {
  const parsed = parseDateValue(run.end ?? run.start);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

export function formatExecutionDuration(milliseconds: unknown): string | null {
  if (!isFiniteNumber(milliseconds) || milliseconds < 0) return null;
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes < 60) return `${minutes}m ${String(remainder).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}
