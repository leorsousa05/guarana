import {
  SAFE_INJECTION_REASONS,
  SAFE_INTERACTION_TYPES,
  SAFE_RECALL_TRIGGERS,
  SAFE_RECALL_WORKER_ROLES,
  SAFE_SKILL_ID,
  SAFE_WORKER_ROLE,
  SESSION_STATUSES,
  SECRET_LIKE,
  WORKER_ROLE_ICONS,
} from './constants.ts';
import { inSet, isRecord } from './guards.ts';

export function safeToolName(value: unknown): string | null {
  return typeof value === 'string' && value.length <= 40 && /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(value) && !SECRET_LIKE.test(value) ? value : null;
}

export const safeToolLabel = (value: unknown): string => safeToolName(value) || 'Tool';

export const safeSkillLabel = (value: unknown): string | null => typeof value === 'string' && SAFE_SKILL_ID.test(value) && !SECRET_LIKE.test(value) ? value : null;

export const safeInjectionReason = (value: unknown): string | null => inSet(SAFE_INJECTION_REASONS, value) ? value : null;

export const safeRecallTrigger = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const triggers = [...new Set(value.split(',').map((trigger) => trigger.trim())
    .filter((trigger) => inSet(SAFE_RECALL_TRIGGERS, trigger)))];
  return triggers.length ? triggers.join(', ') : null;
};

export const safeRecallWorkerRole = (value: unknown): string | null => inSet(SAFE_RECALL_WORKER_ROLES, value) ? value : null;

export const safeProjectLabel = (value: unknown): string | null => typeof value === 'string' && value.length <= 64
  && !/[\\/\u0000-\u001f]/.test(value) && !SECRET_LIKE.test(value) ? value : null;

export const safeModelField = (value: unknown): string | null => typeof value === 'string' && value.length <= 128
  && /^[A-Za-z0-9][A-Za-z0-9._:/+@~-]{0,127}$/.test(value) && !SECRET_LIKE.test(value) ? value : null;

export function managerModelLabel(model: unknown): string {
  if (!isRecord(model)) return 'Model not observed';
  const fields = [model.providerID, model.id, model.variant].map(safeModelField).filter(Boolean);
  return fields.length ? fields.join(' / ') : 'Model not observed';
}

export const safeActivityType = (value: unknown): string => inSet(SAFE_INTERACTION_TYPES, value) ? value : 'Interaction';

export const sessionStatus = (value: unknown): string => inSet(SESSION_STATUSES, value) ? value : 'Unavailable';

export const safeWorkerRole = (value: unknown): string => typeof value === 'string' && SAFE_WORKER_ROLE.test(value) && !SECRET_LIKE.test(value) ? value : 'Subagent';

export const workerRoleIcon = (value: unknown): string => safeWorkerRole(value) === 'general' ? 'manager' : WORKER_ROLE_ICONS.get(safeWorkerRole(value)) || 'generic';

export const workerRoleLabel = (value: unknown): string => safeWorkerRole(value) === 'general' ? 'Manager' : safeWorkerRole(value);
