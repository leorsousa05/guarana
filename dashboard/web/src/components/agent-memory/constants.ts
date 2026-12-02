import type { RoleSlot, RoleSlotId } from './types.ts';

export const SUCCESSFUL_ACTIVITY_TTL_MS = 60_000;

export const ACTIVE_STATUSES: ReadonlySet<string> = new Set(['busy', 'running']);
export const SESSION_STATUSES: ReadonlySet<string> = new Set(['busy', 'running', 'created', 'idle', 'retry', 'error', 'succeeded', 'failed', 'interrupted', 'cancelled', 'completed', 'compacted']);
export const GRAPH_SESSION_STATUSES: ReadonlySet<string> = new Set(['busy', 'running', 'idle', 'retry', 'error', 'failed', 'cancelled', 'completed', 'succeeded', 'interrupted', 'unavailable']);
export const EXECUTION_OUTCOMES: ReadonlySet<string> = new Set(['succeeded', 'failed', 'interrupted']);
export const OPERATIONAL_EVENT_TYPES: ReadonlySet<string> = new Set(['dispatch', 'execution']);
export const OPERATIONAL_STATUSES: ReadonlySet<string> = new Set(['running', 'used', 'error', 'completed', 'started', 'succeeded', 'failed', 'interrupted', 'observed']);
export const OPERATIONAL_ROLES: ReadonlySet<string> = new Set(['Code', 'Debug', 'Research', 'Specs', 'Verify', 'Build', 'Plan']);
export const SKILL_ACTIVITY_TYPES: ReadonlySet<string> = new Set(['skill', 'skill-execution']);

export const SAFE_INTERACTION_TYPES: ReadonlySet<string> = new Set(['tool', 'tool-execution', 'skill-execution', 'session', 'workflow', 'todo', 'advisor-dispatch', 'advisor-execution', 'memory-injected', 'memory-session', 'tokens']);
export const SAFE_INTERACTION_STATUSES: ReadonlySet<string> = new Set(['busy', 'running', 'idle', 'retry', 'error', 'completed', 'used', 'started', 'succeeded', 'failed', 'interrupted', 'dispatched', 'ok', 'observed']);
export const SAFE_SKILL_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
export const SAFE_INJECTION_REASONS: ReadonlySet<string> = new Set(['session-start', 'compacted', 'new-memories']);
export const SAFE_RECALL_TRIGGERS: ReadonlySet<string> = new Set([
  'taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition',
  'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction',
]);
export const SAFE_RECALL_WORKER_ROLES: ReadonlySet<string> = new Set(['Code', 'Debug', 'Research', 'Specs', 'Verify', 'Build', 'Plan', 'Advisor']);
export const SECRET_LIKE = /(token|password|secret|bearer|api[_-]?key)/i;
export const SAFE_WORKER_ROLE = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;

export const WORKER_ROLE_ICONS: ReadonlyMap<string, string> = new Map([
  ['worker-code', 'code'],
  ['code', 'code'],
  ['worker-debug', 'debug'],
  ['debug', 'debug'],
  ['worker-build', 'build'],
  ['build', 'build'],
  ['worker-verify', 'verify'],
  ['verify_worker', 'verify'],
  ['verify', 'verify'],
  ['worker-research', 'research'],
  ['research', 'research'],
  ['worker-plan', 'plan'],
  ['worker-specs', 'specs'],
  ['specs', 'specs'],
]);

export const ROLE_SLOTS: readonly RoleSlot[] = [
  { id: 'code', label: 'Code', icon: 'code' },
  { id: 'debug', label: 'Debug', icon: 'debug' },
  { id: 'research', label: 'Research', icon: 'research' },
  { id: 'specs', label: 'Specs', icon: 'specs' },
  { id: 'verify', label: 'Verify', icon: 'verify' },
];

export const ROLE_SLOT_BY_AGENT: ReadonlyMap<string, RoleSlotId> = new Map<string, RoleSlotId>([
  ['worker-code', 'code'], ['code', 'code'],
  ['worker-debug', 'debug'], ['debug', 'debug'],
  ['worker-research', 'research'], ['research', 'research'],
  ['worker-specs', 'specs'], ['specs', 'specs'],
  ['worker-verify', 'verify'], ['verify_worker', 'verify'], ['verify', 'verify'],
]);
