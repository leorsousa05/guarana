import {
  ACTIVE_STATUSES,
  EXECUTION_OUTCOMES,
  GRAPH_SESSION_STATUSES,
  OPERATIONAL_EVENT_TYPES,
  OPERATIONAL_ROLES,
  OPERATIONAL_STATUSES,
  ROLE_SLOTS,
  ROLE_SLOT_BY_AGENT,
  SAFE_INTERACTION_STATUSES,
  SAFE_INTERACTION_TYPES,
} from './constants.ts';
import { inSet, isFiniteNumber, isTruthy } from './guards.ts';
import {
  safeActivityType,
  safeModelField,
  safeProjectLabel,
  safeSkillLabel,
  safeToolLabel,
  safeToolName,
  safeWorkerRole,
  workerRoleIcon,
  workerRoleLabel,
} from './safety.ts';
import {
  isExpiredSucceededObservation,
  isExpiredSucceededRun,
  isExpiredUsedTool,
  parseObservedTimestamp,
  projectedToolExecutionStatus,
} from './timeline.ts';
import type {
  ExecutionGraphProjection,
  ExecutionNode,
  ExecutionPayload,
  ExecutionScaffold,
  ExecutionWorkerInput,
  GraphState,
  ManagerEdge,
  ManagerInput,
  ManagerModelRecord,
  ObservedEvent,
  OperationalEvent,
  ProjectedManager,
  RoleSlotId,
  RoleSlotProjection,
  SafeManagerModel,
  SessionActivityEvent,
  SessionInteraction,
  SessionRun,
  WorkerInteraction,
} from './types.ts';

export function projectOperationalEvents(events: ObservedEvent[] | null | undefined, now: number): OperationalEvent[] {
  return (Array.isArray(events) ? events : []).flatMap((event) => {
    if (!event || !isFiniteNumber(event.ts) || !inSet(OPERATIONAL_EVENT_TYPES, event.type)
      || !inSet(OPERATIONAL_ROLES, event.role) || !inSet(OPERATIONAL_STATUSES, event.status)) return [];
    if (isExpiredUsedTool(event, now) || isExpiredSucceededObservation(event, now)) return [];
    if (event.type === 'dispatch' && event.status === 'observed') {
      return [{ ts: event.ts, type: event.type, role: event.role, status: event.status }];
    }
    if (event.type === 'execution' && (inSet(EXECUTION_OUTCOMES, event.status) || event.status === 'started')) {
      return [{ ts: event.ts, type: event.type, role: event.role, status: event.status }];
    }
    return [];
  }).sort((a, b) => a.ts - b.ts);
}

export function operationalEventLabel(event: Pick<OperationalEvent, 'type' | 'role' | 'status'>): string {
  if (event.type === 'dispatch') return `Manager called ${event.role}`;
  return `${event.role} · ${event.status}`;
}

const projectedStatus = (event: ObservedEvent): string => event.type === 'tool-execution'
  ? projectedToolExecutionStatus(event.status)
  : inSet(SAFE_INTERACTION_STATUSES, event.status) ? event.status : 'observed';

const projectedSkill = (event: ObservedEvent): string | null => event.type === 'skill-execution' ? safeSkillLabel(event.skill) : null;

export function projectSessionInteractions(
  events: SessionActivityEvent[] | null | undefined,
  runs: SessionRun[] | null | undefined,
  now: number,
): SessionInteraction[] {
  const sessions = new Map<string, SessionRun>((runs || []).filter((run) => run?.sessionID).map((run) => [run.sessionID as string, run]));
  return (events || []).filter((event) => event && sessions.has(event.sessionID)
      && SAFE_INTERACTION_TYPES.has(event.type) && Number.isFinite(event.ts))
    .flatMap((event) => {
      const skill = projectedSkill(event);
      if (event.type === 'skill-execution' && !skill) return [];
      const status = projectedStatus(event);
      if (isExpiredUsedTool({ ...event, status }, now)
        || isExpiredSucceededObservation({ ...event, status }, now)) return [];
      return [{
        sessionID: event.sessionID,
        agent: sessions.get(event.sessionID)!.parentSessionID ? 'Child session' : 'Agent session',
        ts: event.ts,
        type: safeActivityType(event.type),
        ...(event.type === 'tool' || event.type === 'tool-execution' ? { tool: safeToolLabel(event.tool) } : {}),
        ...(skill ? { skill } : {}),
        ...(event.type !== 'tool-execution' && typeof event.ok === 'boolean' ? { ok: event.ok } : {}),
        status,
      }];
    }).sort((a, b) => b.ts - a.ts);
}

export function projectWorkerInteraction(event: ObservedEvent | null | undefined, now: number): WorkerInteraction | null {
  if (!event || !inSet(SAFE_INTERACTION_TYPES, event.type) || !isFiniteNumber(event.ts)) return null;
  const skill = projectedSkill(event);
  if (event.type === 'skill-execution' && !skill) return null;
  const status = projectedStatus(event);
  if (isExpiredUsedTool({ ...event, status }, now)
    || isExpiredSucceededObservation({ ...event, status }, now)) return null;
  return {
    type: safeActivityType(event.type),
    ts: event.ts,
    status,
    ...(event.type === 'tool' || event.type === 'tool-execution' ? { tool: safeToolLabel(event.tool) } : {}),
    ...(skill ? { skill } : {}),
    ...(event.type !== 'tool-execution' && typeof event.ok === 'boolean' ? { ok: event.ok } : {}),
  };
}

export function executionGraphState(data: ExecutionPayload | null | undefined, error: unknown): GraphState {
  if (error || !data || data.available !== true) return data ? 'unavailable' : error ? 'unavailable' : 'loading';
  return Array.isArray(data.workers) && data.workers.length ? 'active' : 'empty';
}

const safeManagerModel = (model: ManagerModelRecord): SafeManagerModel => {
  const id = safeModelField(model.id);
  const providerID = safeModelField(model.providerID);
  const variant = safeModelField(model.variant);
  return { ...(id ? { id } : {}), ...(providerID ? { providerID } : {}), ...(variant ? { variant } : {}) };
};

const slotOf = (agent: unknown) => ROLE_SLOT_BY_AGENT.get(safeWorkerRole(agent));

const workerDuration = (worker: ExecutionWorkerInput, startedAt: number | null, endedAt: number | null): number | null => {
  if (isFiniteNumber(worker.durationMs) && worker.durationMs >= 0) return worker.durationMs;
  return startedAt !== null && endedAt !== null && endedAt >= startedAt ? endedAt - startedAt : null;
};

const projectWorkerNode = (worker: ExecutionWorkerInput & { recent: boolean }, highlightedKeys: ReadonlySet<string>, now: number): ExecutionNode | null => {
  const key = typeof worker?.key === 'string' && worker.key ? worker.key : null;
  const interactions = (Array.isArray(worker?.activity) ? worker.activity : [])
    .filter((event) => event?.type !== 'tool-execution' || safeToolName(event.tool))
    .map((event) => projectWorkerInteraction(event, now)).filter(isTruthy).sort((a, b) => b.ts - a.ts);
  const skills = [...new Set(interactions.flatMap((event) => event.type === 'skill-execution' && event.skill ? [event.skill] : []))];
  const startedAt = parseObservedTimestamp(worker.startedAt);
  const endedAt = parseObservedTimestamp(worker.endedAt);
  const role = safeWorkerRole(worker?.agent);
  return key ? {
    key,
    role,
    slot: ROLE_SLOT_BY_AGENT.get(role) || null,
    icon: workerRoleIcon(worker.agent),
    status: inSet(GRAPH_SESSION_STATUSES, worker.status) ? worker.status : null,
    recent: worker.recent,
    startedAt,
    endedAt,
    updatedAt: parseObservedTimestamp(worker.updatedAt),
    durationMs: workerDuration(worker, startedAt, endedAt),
    activity: interactions[0] ? { ts: interactions[0].ts } : null,
    skills,
    highlighted: Boolean(interactions.length && highlightedKeys.has(key)),
  } : null;
};

const projectManager = (manager: ManagerInput): ProjectedManager[] => {
  const key = typeof manager?.key === 'string' && manager.key ? manager.key : null;
  if (!key) return [];
  const model = manager?.model && typeof manager.model === 'object' ? safeManagerModel(manager.model) : null;
  return [{
    key,
    status: inSet(GRAPH_SESSION_STATUSES, manager.status) ? manager.status : 'unavailable',
    model: model && Object.keys(model).length ? model : null,
    calls: [],
  }];
};

const roleLabelFor = (slotId: RoleSlotId): string => ROLE_SLOTS.find((slot) => slot.id === slotId)!.label;

export function projectExecutionGraph(
  workers: ExecutionWorkerInput[] | null | undefined,
  highlightedKeys: ReadonlySet<string> = new Set(),
  managers: ManagerInput[] | null | undefined = [],
  managerEdges: ManagerEdge[] | null | undefined = [],
  recentRuns: ExecutionWorkerInput[] | null | undefined = [],
  now: number,
): ExecutionGraphProjection {
  const activeNodes = (workers || []).map((worker) => ({ ...worker, recent: false }));
  const terminalNodes = (recentRuns || []).filter((worker) => inSet(EXECUTION_OUTCOMES, worker?.status)
      && !isExpiredSucceededRun(worker, now))
    .map((worker) => ({ ...worker, recent: true }));
  const nodes = [...activeNodes, ...terminalNodes].map((worker) => projectWorkerNode(worker, highlightedKeys, now)).filter(isTruthy);
  const safeManagers = (managers || []).flatMap(projectManager);
  const managerKeys = new Set(safeManagers.map(({ key }) => key));
  const workerKeys = new Set(nodes.map(({ key }) => key));
  const safeManagerEdges = (Array.isArray(managerEdges) ? managerEdges : [])
    .flatMap((edge) => typeof edge?.from === 'string' && edge.from && typeof edge?.to === 'string' && edge.to
      && edge.from !== edge.to && managerKeys.has(edge.from) && workerKeys.has(edge.to)
      ? [{ from: edge.from, to: edge.to }]
      : []);
  const callsByManager = new Map<string, string[]>();
  for (const edge of safeManagerEdges) {
    const worker = nodes.find(({ key }) => key === edge.to);
    if (!worker) continue;
    const roleLabel = worker.slot ? roleLabelFor(worker.slot) : workerRoleLabel(worker.role);
    callsByManager.set(edge.from, [...(callsByManager.get(edge.from) || []), roleLabel]);
  }
  const roleSlots: RoleSlotProjection[] = ROLE_SLOTS.map((slot) => {
    const slotWorkers = nodes.filter((worker) => worker.slot === slot.id);
    const activeWorkers = slotWorkers.filter((worker) => !worker.recent && inSet(ACTIVE_STATUSES, worker.status));
    const latestRun = slotWorkers.filter((worker) => worker.recent)
      .sort((a, b) => (b.endedAt ?? b.updatedAt ?? -Infinity) - (a.endedAt ?? a.updatedAt ?? -Infinity))[0] || null;
    return {
      ...slot,
      workers: slotWorkers,
      activeWorkers,
      activeCount: activeWorkers.length,
      longestStartedAt: activeWorkers.length && activeWorkers.every((worker) => worker.startedAt !== null)
        ? Math.min(...activeWorkers.map((worker) => worker.startedAt ?? Infinity))
        : null,
      latestRun,
      active: activeWorkers.length > 0,
      skills: [...new Set(slotWorkers.flatMap((worker) => worker.skills))],
    };
  });
  const edges: never[] = [];
  return {
    workers: activeNodes.map((worker) => nodes.find((node) => node.key === worker.key)).filter(isTruthy),
    managers: safeManagers.map((manager) => ({
      ...manager,
      calls: callsByManager.get(manager.key) || [],
    })),
    managerEdges: safeManagerEdges,
    edges,
    roleSlots,
    otherWorkers: [],
  };
}

export function projectExecutionScaffold(
  data: ExecutionPayload | null | undefined,
  error: unknown,
  highlightedKeys: ReadonlySet<string> = new Set(),
  now: number,
): ExecutionScaffold {
  const state = executionGraphState(data, error);
  const available = state !== 'unavailable' && data?.available === true;
  const activeWorkers = available ? data.workers : [];
  const activeSlots = new Set(activeWorkers.filter((worker) => inSet(ACTIVE_STATUSES, worker.status))
    .flatMap((worker) => {
      const slot = slotOf(worker.agent);
      return slot ? [slot] : [];
    }));
  const recentRuns = available ? (data.recentRuns || []).filter((run) => {
    const slot = slotOf(run.agent);
    return !slot || !activeSlots.has(slot);
  }) : [];
  return {
    state,
    ...projectExecutionGraph(
      activeWorkers,
      highlightedKeys,
      available ? data.managers : [],
      available ? data.managerEdges : [],
      recentRuns,
      now,
    ),
    projectName: available ? safeProjectLabel(data.projectName) : null,
    flow: available ? projectOperationalEvents(data.flow, now) : [],
    logs: available ? projectOperationalEvents(data.logs, now).reverse() : [],
  };
}
