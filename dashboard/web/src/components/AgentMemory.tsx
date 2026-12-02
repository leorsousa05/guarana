// @ts-nocheck
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Blocks,
  Brain,
  Bug,
  Clock3,
  Code2,
  Ellipsis,
  FileText,
  GitBranch,
  ListChecks,
  Network,
  Search,
  Sparkles,
  Sprout,
  Wrench,
} from 'lucide-react';
import { usePoll } from '../hooks/usePoll.ts';
import { AgentMemoryDetailsModal } from './AgentMemoryDetailsModal.tsx';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const timestamp = (value) => Number.isFinite(value) ? new Date(value).toLocaleString() : 'Unavailable';
const memoryKey = (node) => `${node.scope || 'project'}:${node.id}`;
const SESSION_STATUSES = new Set(['busy', 'running', 'created', 'idle', 'retry', 'error', 'succeeded', 'failed', 'interrupted', 'cancelled', 'completed', 'compacted']);
const sessionStatus = (value) => SESSION_STATUSES.has(value) ? value : 'Unavailable';
export const recallProviderLabel = (event) => event?.provider ? `Provider ${event.provider}` : 'Provider identity not reported';
const ACTIVE_STATUSES = new Set(['busy', 'running']);
const GRAPH_SESSION_STATUSES = new Set(['busy', 'running', 'idle', 'retry', 'error', 'failed', 'cancelled', 'completed', 'succeeded', 'interrupted', 'unavailable']);
const EXECUTION_OUTCOMES = new Set(['succeeded', 'failed', 'interrupted']);
const OPERATIONAL_EVENT_TYPES = new Set(['dispatch', 'execution']);
const OPERATIONAL_STATUSES = new Set(['running', 'used', 'error', 'completed', 'started', 'succeeded', 'failed', 'interrupted', 'observed']);
const OPERATIONAL_ROLES = new Set(['Code', 'Debug', 'Research', 'Specs', 'Verify', 'Build', 'Plan']);
const MIN_FIT_SCALE = 0.1;
const MIN_GRAPH_ZOOM = MIN_FIT_SCALE;
const MAX_GRAPH_ZOOM = 2.5;
const SUCCESSFUL_ACTIVITY_TTL_MS = 60_000;
const parseObservedTimestamp = (value) => {
  if (Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const isPastActivityTtl = (value, now) => {
  const observedAt = parseObservedTimestamp(value);
  return Number.isFinite(now) && observedAt !== null && now - observedAt >= SUCCESSFUL_ACTIVITY_TTL_MS;
};
const succeededRunTimestamp = (run, timestampField) => {
  const terminalTimestamp = run?.[timestampField];
  if (terminalTimestamp !== null && terminalTimestamp !== undefined) return terminalTimestamp;
  return run?.terminalTimestampInvalid === true ? null : run?.updatedAt;
};
const isExpiredSucceededRun = (run, now, timestampField = 'endedAt') => run?.status === 'succeeded'
  && isPastActivityTtl(succeededRunTimestamp(run, timestampField), now);
const isToolActivity = (event) => event && ['tool', 'tool-execution'].includes(event.type);
const SKILL_ACTIVITY_TYPES = new Set(['skill', 'skill-execution']);
const projectedToolExecutionStatus = (status) => status === 'running' || status === 'error' ? status : 'used';
const isObservedUsedTool = (event) => isToolActivity(event)
  && (event.type === 'tool-execution'
    ? projectedToolExecutionStatus(event.status) === 'used'
    : event.status === 'used' || event.status === 'completed');
const isExpiredUsedTool = (event, now) => isObservedUsedTool(event) && isPastActivityTtl(event.ts, now);
const isExpiredSucceededObservation = (event, now) => event?.status === 'succeeded'
  && !SKILL_ACTIVITY_TYPES.has(event.type) && isPastActivityTtl(event.ts, now);
const isExpiryEligibleEvent = (event) => isObservedUsedTool(event)
  || (event?.status === 'succeeded' && !SKILL_ACTIVITY_TYPES.has(event.type));
const sessionTime = (run) => {
  const value = run.end ?? run.start;
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(parsed) ? parsed : -Infinity;
};
export const sessionLastObserved = (run) => {
  const value = run.end ?? run.start;
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : 'Unavailable';
};
export const visibleRecentRuns = (runs, limit) => runs.slice(0, limit);
export const sessionDateTime = (run) => {
  const value = run.end ?? run.start;
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
};
const SAFE_INTERACTION_TYPES = new Set(['tool', 'tool-execution', 'skill-execution', 'session', 'workflow', 'todo', 'advisor-dispatch', 'advisor-execution', 'memory-injected', 'memory-session', 'tokens']);
const SAFE_INTERACTION_STATUSES = new Set(['busy', 'running', 'idle', 'retry', 'error', 'completed', 'used', 'started', 'succeeded', 'failed', 'interrupted', 'dispatched', 'ok', 'observed']);
const SAFE_SKILL_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const SAFE_INJECTION_REASONS = new Set(['session-start', 'compacted', 'new-memories']);
const SAFE_RECALL_TRIGGERS = new Set([
  'taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition',
  'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction',
]);
const SAFE_RECALL_WORKER_ROLES = new Set(['Code', 'Debug', 'Research', 'Specs', 'Verify', 'Build', 'Plan', 'Advisor']);
const SECRET_LIKE_ACTIVITY = /(token|password|secret|bearer|api[_-]?key)/i;
const safeToolName = (value) => typeof value === 'string' && value.length <= 40 && /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(value) && !SECRET_LIKE_ACTIVITY.test(value) ? value : null;
export const safeToolLabel = (value) => safeToolName(value) || 'Tool';
export const safeSkillLabel = (value) => typeof value === 'string' && SAFE_SKILL_ID.test(value) && !SECRET_LIKE_ACTIVITY.test(value) ? value : null;
const safeInjectionReason = (value) => SAFE_INJECTION_REASONS.has(value) ? value : null;
const safeRecallTrigger = (value) => {
  if (typeof value !== 'string') return null;
  const triggers = [...new Set(value.split(',').map((trigger) => trigger.trim())
    .filter((trigger) => SAFE_RECALL_TRIGGERS.has(trigger)))];
  return triggers.length ? triggers.join(', ') : null;
};
const safeRecallWorkerRole = (value) => SAFE_RECALL_WORKER_ROLES.has(value) ? value : null;
const safeProjectLabel = (value) => typeof value === 'string' && value.length <= 64
  && !/[\\/\u0000-\u001f]/.test(value) && !SECRET_LIKE_ACTIVITY.test(value) ? value : null;
const safeModelField = (value) => typeof value === 'string' && value.length <= 128
  && /^[A-Za-z0-9][A-Za-z0-9._:/+@~-]{0,127}$/.test(value) && !SECRET_LIKE_ACTIVITY.test(value) ? value : null;
export function managerModelLabel(model) {
  if (!model || typeof model !== 'object' || Array.isArray(model)) return 'Model not observed';
  const fields = [model.providerID, model.id, model.variant].map(safeModelField).filter(Boolean);
  return fields.length ? fields.join(' / ') : 'Model not observed';
}
export const safeActivityType = (value) => SAFE_INTERACTION_TYPES.has(value) ? value : 'Interaction';
export function formatExecutionDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return null;
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes < 60) return `${minutes}m ${String(remainder).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function projectOperationalEvents(events, now) {
  return (Array.isArray(events) ? events : []).flatMap((event) => {
    if (!event || !Number.isFinite(event.ts) || !OPERATIONAL_EVENT_TYPES.has(event.type)
      || !OPERATIONAL_ROLES.has(event.role) || !OPERATIONAL_STATUSES.has(event.status)) return [];
    if (isExpiredUsedTool(event, now) || isExpiredSucceededObservation(event, now)) return [];
    if (event.type === 'dispatch' && event.status === 'observed') {
      return [{ ts: event.ts, type: event.type, role: event.role, status: event.status }];
    }
    if (event.type === 'execution' && (EXECUTION_OUTCOMES.has(event.status) || event.status === 'started')) {
      return [{ ts: event.ts, type: event.type, role: event.role, status: event.status }];
    }
    return [];
  }).sort((a, b) => a.ts - b.ts);
}

export function operationalEventLabel(event) {
  if (event.type === 'dispatch') return `Manager called ${event.role}`;
  return `${event.role} · ${event.status}`;
}
export function projectSessionInteractions(events, runs, now) {
  const sessions = new Map((runs || []).filter((run) => run?.sessionID).map((run) => [run.sessionID, run]));
  return (events || []).filter((event) => event && sessions.has(event.sessionID)
      && SAFE_INTERACTION_TYPES.has(event.type) && Number.isFinite(event.ts))
    .flatMap((event) => {
      const skill = event.type === 'skill-execution' ? safeSkillLabel(event.skill) : null;
      if (event.type === 'skill-execution' && !skill) return [];
      const status = event.type === 'tool-execution'
        ? projectedToolExecutionStatus(event.status)
        : SAFE_INTERACTION_STATUSES.has(event.status) ? event.status : 'observed';
      if (isExpiredUsedTool({ ...event, status }, now)
        || isExpiredSucceededObservation({ ...event, status }, now)) return [];
      return [{
        sessionID: event.sessionID,
        agent: sessions.get(event.sessionID).parentSessionID ? 'Child session' : 'Agent session',
        ts: event.ts,
        type: safeActivityType(event.type),
        ...(event.type === 'tool' || event.type === 'tool-execution' ? { tool: safeToolLabel(event.tool) } : {}),
        ...(skill ? { skill } : {}),
        ...(event.type !== 'tool-execution' && typeof event.ok === 'boolean' ? { ok: event.ok } : {}),
        status,
      }];
    }).sort((a, b) => b.ts - a.ts);
}
export function projectWorkerInteraction(event, now) {
  if (!event || !SAFE_INTERACTION_TYPES.has(event.type) || !Number.isFinite(event.ts)) return null;
  const skill = event.type === 'skill-execution' ? safeSkillLabel(event.skill) : null;
  if (event.type === 'skill-execution' && !skill) return null;
  const status = event.type === 'tool-execution'
    ? projectedToolExecutionStatus(event.status)
    : SAFE_INTERACTION_STATUSES.has(event.status) ? event.status : 'observed';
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

const SAFE_WORKER_ROLE = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const SECRET_LIKE = /(token|password|secret|bearer|api[_-]?key)/i;
const WORKER_ROLE_ICONS = new Map([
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
const ROLE_SLOTS = [
  { id: 'code', label: 'Code', icon: 'code' },
  { id: 'debug', label: 'Debug', icon: 'debug' },
  { id: 'research', label: 'Research', icon: 'research' },
  { id: 'specs', label: 'Specs', icon: 'specs' },
  { id: 'verify', label: 'Verify', icon: 'verify' },
];
const ROLE_SLOT_BY_AGENT = new Map([
  ['worker-code', 'code'], ['code', 'code'],
  ['worker-debug', 'debug'], ['debug', 'debug'],
  ['worker-research', 'research'], ['research', 'research'],
  ['worker-specs', 'specs'], ['specs', 'specs'],
  ['worker-verify', 'verify'], ['verify_worker', 'verify'], ['verify', 'verify'],
]);
const ROLE_ICON_COMPONENTS = {
  code: Code2,
  debug: Bug,
  build: Blocks,
  verify: BadgeCheck,
  research: Search,
  plan: GitBranch,
  specs: FileText,
  generic: Network,
  manager: Sprout,
};
const ACTIVITY_ICON_COMPONENTS = {
  tool: Wrench,
  'tool-execution': Wrench,
  'skill-execution': Sparkles,
  workflow: GitBranch,
  session: Clock3,
  todo: ListChecks,
  'advisor-dispatch': Sparkles,
  'advisor-execution': Sparkles,
  'memory-injected': Brain,
  'memory-session': Brain,
  tokens: Ellipsis,
  interaction: Activity,
};
const ACTIVITY_ICON_NAMES = new Set(Object.keys(ACTIVITY_ICON_COMPONENTS));
export const safeWorkerRole = (value) => typeof value === 'string' && SAFE_WORKER_ROLE.test(value) && !SECRET_LIKE.test(value) ? value : 'Subagent';
export const workerRoleIcon = (value) => safeWorkerRole(value) === 'general' ? 'manager' : WORKER_ROLE_ICONS.get(safeWorkerRole(value)) || 'generic';
export const workerRoleLabel = (value) => safeWorkerRole(value) === 'general' ? 'Manager' : safeWorkerRole(value);
export const executionActivityIcon = (value) => ACTIVITY_ICON_NAMES.has(value) ? value : 'interaction';

export function executionGraphState(data, error) {
  if (error || !data || data.available !== true) return data ? 'unavailable' : error ? 'unavailable' : 'loading';
  return Array.isArray(data.workers) && data.workers.length ? 'active' : 'empty';
}

export function projectExecutionGraph(workers, highlightedKeys = new Set(), managers = [], managerEdges = [], recentRuns = [], now) {
  const activeNodes = (workers || []).map((worker) => ({ ...worker, recent: false }));
  const terminalNodes = (recentRuns || []).filter((worker) => EXECUTION_OUTCOMES.has(worker?.status)
      && !isExpiredSucceededRun(worker, now))
    .map((worker) => ({ ...worker, recent: true }));
  const nodes = [...activeNodes, ...terminalNodes].map((worker) => {
    const key = typeof worker?.key === 'string' && worker.key ? worker.key : null;
    const interactions = (Array.isArray(worker?.activity) ? worker.activity : [])
      .filter((event) => event?.type !== 'tool-execution' || safeToolName(event.tool))
      .map((event) => projectWorkerInteraction(event, now)).filter(Boolean).sort((a, b) => b.ts - a.ts);
    const skills = [...new Set(interactions
      .filter((event) => event.type === 'skill-execution' && event.skill)
      .map((event) => event.skill))];
    const startedAt = parseObservedTimestamp(worker.startedAt);
    const endedAt = parseObservedTimestamp(worker.endedAt);
    const durationMs = Number.isFinite(worker.durationMs) && worker.durationMs >= 0
      ? worker.durationMs
      : startedAt !== null && endedAt !== null && endedAt >= startedAt
        ? endedAt - startedAt
        : null;
    const role = safeWorkerRole(worker?.agent);
    return key ? {
      key,
      role,
      slot: ROLE_SLOT_BY_AGENT.get(role) || null,
      icon: workerRoleIcon(worker.agent),
      status: GRAPH_SESSION_STATUSES.has(worker.status) ? worker.status : null,
      recent: worker.recent,
      startedAt,
      endedAt,
      updatedAt: parseObservedTimestamp(worker.updatedAt),
      durationMs,
      activity: interactions[0] ? { ts: interactions[0].ts } : null,
      skills,
      highlighted: Boolean(interactions.length && highlightedKeys.has(key)),
    } : null;
  }).filter(Boolean);
  const safeManagers = (managers || []).flatMap((manager) => {
    const key = typeof manager?.key === 'string' && manager.key ? manager.key : null;
    if (!key) return [];
    const model = manager?.model && typeof manager.model === 'object' ? {
      ...(safeModelField(manager.model.id) ? { id: safeModelField(manager.model.id) } : {}),
      ...(safeModelField(manager.model.providerID) ? { providerID: safeModelField(manager.model.providerID) } : {}),
      ...(safeModelField(manager.model.variant) ? { variant: safeModelField(manager.model.variant) } : {}),
    } : null;
    return [{
      key,
      status: GRAPH_SESSION_STATUSES.has(manager.status) ? manager.status : 'unavailable',
      model: model && Object.keys(model).length ? model : null,
    }];
  });
  const managerKeys = new Set(safeManagers.map(({ key }) => key));
  const workerKeys = new Set(nodes.map(({ key }) => key));
  const safeManagerEdges = (Array.isArray(managerEdges) ? managerEdges : [])
    .filter((edge) => typeof edge?.from === 'string' && edge.from && typeof edge?.to === 'string' && edge.to
      && edge.from !== edge.to && managerKeys.has(edge.from) && workerKeys.has(edge.to))
    .map(({ from, to }) => ({ from, to }));
  const callsByManager = new Map();
  for (const edge of safeManagerEdges) {
    const worker = nodes.find(({ key }) => key === edge.to);
    if (!worker) continue;
    const roleLabel = worker.slot ? ROLE_SLOTS.find((slot) => slot.id === worker.slot).label : workerRoleLabel(worker.role);
    callsByManager.set(edge.from, [...(callsByManager.get(edge.from) || []), roleLabel]);
  }
  const roleSlots = ROLE_SLOTS.map((slot) => {
    const slotWorkers = nodes.filter((worker) => worker.slot === slot.id);
    const activeWorkers = slotWorkers.filter((worker) => !worker.recent && ACTIVE_STATUSES.has(worker.status));
    const latestRun = slotWorkers.filter((worker) => worker.recent)
      .sort((a, b) => (b.endedAt ?? b.updatedAt ?? -Infinity) - (a.endedAt ?? a.updatedAt ?? -Infinity))[0] || null;
    return {
      ...slot,
      workers: slotWorkers,
      activeWorkers,
      activeCount: activeWorkers.length,
      longestStartedAt: activeWorkers.length && activeWorkers.every((worker) => worker.startedAt !== null)
        ? Math.min(...activeWorkers.map((worker) => worker.startedAt))
        : null,
      latestRun,
      active: activeWorkers.length > 0,
      skills: [...new Set(slotWorkers.flatMap((worker) => worker.skills))],
    };
  });
  const edges = [];
  return {
    workers: activeNodes.map((worker) => nodes.find((node) => node.key === worker.key)).filter(Boolean),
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

export function projectExecutionScaffold(data, error, highlightedKeys = new Set(), now) {
  const state = executionGraphState(data, error);
  const available = state !== 'unavailable' && data?.available === true;
  const activeWorkers = available ? data.workers : [];
  const activeSlots = new Set(activeWorkers.filter((worker) => ACTIVE_STATUSES.has(worker.status))
    .map((worker) => ROLE_SLOT_BY_AGENT.get(safeWorkerRole(worker.agent))).filter(Boolean));
  const recentRuns = available ? (data.recentRuns || []).filter((run) =>
    !activeSlots.has(ROLE_SLOT_BY_AGENT.get(safeWorkerRole(run.agent))),
  ) : [];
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

export function projectMemoryRecalls(events) {
  return (Array.isArray(events) ? events : []).flatMap((event) => (
    event && typeof event === 'object' && !Array.isArray(event)
      ? [{
        workerRole: safeRecallWorkerRole(event.workerRole),
        trigger: safeRecallTrigger(event.event),
        ...['selected', 'injected', 'discarded'].reduce((counts, field) => (
          Number.isSafeInteger(event[field]) && event[field] >= 0
            ? { ...counts, [field]: event[field] }
            : counts
        ), {}),
      }]
      : []
  ));
}

function observedDuration(worker) {
  const elapsed = worker.durationMs ?? (
    ACTIVE_STATUSES.has(worker.status) && Number.isFinite(worker.startedAt)
      ? Date.now() - worker.startedAt
      : null
  );
  return formatExecutionDuration(elapsed);
}

export function SubagentGroups({ workers = [], recalls = [] }) {
  const groups = new Map();
  for (const worker of workers) {
    const slotId = ROLE_SLOT_BY_AGENT.get(worker.role);
    const role = slotId
      ? ROLE_SLOTS.find((slot) => slot.id === slotId).label
      : workerRoleLabel(worker.role);
    if (!groups.has(role)) groups.set(role, { role, icon: workerRoleIcon(worker.role), workers: [], skills: new Set() });
    const group = groups.get(role);
    group.workers.push(worker);
    for (const skill of worker.skills || []) group.skills.add(skill);
  }

  return <ul className="agent-subagent-list">{[...groups.values()].map((group) => {
    const RoleIcon = ROLE_ICON_COMPONENTS[group.icon] || ROLE_ICON_COMPONENTS.generic;
    const roleRecalls = recalls.filter((recall) => recall.workerRole === group.role);
    return <li className="agent-subagent-group" key={group.role}>
      <div className="agent-subagent-group-heading">
        <RoleIcon className={`agent-role-icon agent-role-icon--${group.icon}`} aria-hidden="true" focusable="false" />
        <h3>{group.role}</h3><small>{group.workers.length} observed</small>
      </div>
      <ul className="agent-subagent-observations">{group.workers.map((worker) => {
        const duration = observedDuration(worker);
        return <li className={`agent-subagent-observation${worker.highlighted ? ' has-new-event' : ''}`} key={worker.key}>
          <span><small>Status / outcome</small><strong>{worker.status || 'Status not reported'}</strong></span>
          {duration && <span className="agent-subagent-duration">
            <small>{ACTIVE_STATUSES.has(worker.status) ? 'Elapsed' : 'Duration'}</small><strong>{duration}</strong>
          </span>}
        </li>;
      })}</ul>
      {group.skills.size > 0 && <div className="agent-subagent-context">
        <span>Observed skills</span>
        <ul aria-label={`${group.role} observed skills`}>{[...group.skills].map((skill) => <li key={skill}>{skill}</li>)}</ul>
      </div>}
      {roleRecalls.length > 0 && <div className="agent-subagent-context">
        <span>Independent recall · role only</span>
        <ul aria-label={`${group.role} recall context`}>{roleRecalls.map((recall, index) => (
          <li key={`${recall.trigger || 'unknown'}:${index}`}>{recall.trigger || 'Trigger not reported'}</li>
        ))}</ul>
      </div>}
    </li>;
  })}</ul>;
}

export function RecentSessionHistory({ runs }) {
  return <div className="agent-widget-scroll" role="region" aria-label="Recent sessions" tabIndex={0}>
    <p className="agent-recent-guide">Outside busy/running · newest first</p>
    <ol className="agent-recent-list">{runs.map((run) => <li key={run.sessionID}>
      <div className="agent-recent-identity">
        <span><small>Reported role</small><strong>{run.agent ? workerRoleLabel(run.agent) : 'Observed session'}</strong></span>
        <span>Reported status · {sessionStatus(run.status)}</span>
      </div>
      <div className="agent-recent-time">
        <small>Last observed</small>
        <time dateTime={sessionDateTime(run)}>{sessionLastObserved(run)}</time>
      </div>
    </li>)}</ol>
  </div>;
}

export function MemoryContextContent({
  memoryItems, memoryRelations, injectionDetails, loading, unavailable,
  injectionUnavailable, projectMemoryUnavailable, globalMemoryUnavailable,
  selected, onSelect,
}) {
  const scopes = [
    { value: 'project', label: 'Project' },
    { value: 'global', label: 'Global' },
  ];
  const states = [
    { injected: true, label: 'Injected' },
    { injected: false, label: 'Stored' },
  ];

  return <div className="agent-memory-context-content">
    {injectionUnavailable && <p className="agent-widget-state" role="alert">Injection history unavailable.</p>}
    {projectMemoryUnavailable && <p className="agent-widget-state" role="alert">Project memory graph unavailable.</p>}
    {globalMemoryUnavailable && <p className="agent-widget-state" role="alert">Global memory graph unavailable.</p>}
    {loading ? <p className="agent-widget-state" role="status">Loading observed memory and injection context…</p> : <>
      {!memoryItems.length && <p className="agent-widget-state">{unavailable ? 'No memory nodes in available data.' : 'No observed memory nodes.'}</p>}
      {scopes.map((scope) => <section className="agent-memory-scope" aria-label={`${scope.label} memory`} key={scope.value}>
        <h3>{scope.label}</h3>
        {states.map((state) => {
          const nodes = memoryItems.filter((item) => (item.node.scope === 'global' ? 'global' : 'project') === scope.value
            && item.injected === state.injected);
          const recordCount = state.injected
            ? injectionDetails.filter((entry) => entry.scope === scope.value).length
            : null;
          const nodeCountLabel = `${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}`;
          const recordCountLabel = recordCount === null ? '' : `${recordCount} ${recordCount === 1 ? 'record' : 'records'}`;
          return <section className="agent-memory-group" aria-label={`${scope.label} · ${state.label}`} key={state.label}>
            <h4><span>{state.label}</span><small>{nodeCountLabel}{state.injected ? ` · ${recordCountLabel}` : ''}</small></h4>
            {!nodes.length ? <p className="agent-memory-empty">No {state.label.toLowerCase()} nodes observed.</p>
              : <ul className="agent-memory-list">{nodes.map((node) => {
                const key = `memory:${node.key}`;
                const details = injectionDetails.filter((injection) => injection.scope === scope.value && injection.id === node.node.id);
                const intent = typeof node.node.intent === 'string' && node.node.intent
                  ? node.node.intent
                  : details.find((entry) => entry.intent)?.intent;
                const summary = typeof node.node.summary === 'string' && node.node.summary
                  ? node.node.summary
                  : details.find((entry) => entry.summary)?.summary;
                const reasons = [...new Set(details.map((entry) => entry.reason).filter(Boolean))];
                return <li key={key}>
                  <button type="button" aria-label={`${memoryDescription(node.node)} memory · ${state.label.toLowerCase()}`} aria-pressed={selected === key} className={`agent-memory-item${selected === key ? ' is-selected' : ''}`} onClick={(event) => onSelect(node, event)}>
                    <span className="agent-memory-node-heading"><strong>{memoryDescription(node.node)}</strong><small>{state.label}</small></span>
                    <span className="agent-memory-node-content">
                      <span><b>Intent</b>{intent || 'Memory intent not reported'}</span>
                      <span><b>Summary</b>{summary || 'Memory summary not reported'}</span>
                      {node.injected && <span><b>Reason</b>{reasons.length ? reasons.join(', ') : 'Not reported'}</span>}
                    </span>
                  </button>
                </li>;
              })}</ul>}
          </section>;
        })}
      </section>)}
      <section className="agent-memory-relations" aria-label="Observed memory relationships">
        <h3>Observed relationships <span>{memoryRelations.length}</span></h3>
        {memoryRelations.length > 0
          ? <ul className="agent-relation-list">{memoryRelations.map((relation, index) => <li key={`${relation.from}-${relation.to}-${index}`}><span>{relation.from} <span aria-hidden="true">→</span> {relation.to}</span></li>)}</ul>
          : <p className="agent-memory-empty">No observed memory relationships.</p>}
      </section>
    </>}
  </div>;
}

export function MemoryRecallContent({ recalls, state }) {
  const groups = new Map();
  for (const recall of recalls || []) {
    const role = recall.workerRole || 'Role not reported';
    if (!groups.has(role)) groups.set(role, []);
    groups.get(role).push(recall);
  }

  if (state === 'unavailable') return <p className="agent-widget-state" role="alert">Recall history unavailable.</p>;
  if (state === 'loading') return <p className="agent-widget-state" role="status">Loading recall history…</p>;
  if (!groups.size) return <p className="agent-widget-state" role="status">No memory recall observed.</p>;

  return <div className="agent-recall-groups">
    <p className="agent-recall-note">Independent recall history · grouped by reported role, not session</p>
    {[...groups.entries()].map(([role, entries]) => <section className="agent-recall-group" aria-label={`${role} recall history`} key={role}>
      <h3>{role}</h3>
      <ul>{entries.map((recall, index) => <li key={`${recall.trigger || 'unknown'}:${index}`}>
        <strong>{recall.trigger || 'Trigger not reported'}</strong>
        <dl className="agent-recall-result">
          {['selected', 'injected', 'discarded'].map((field) => <div key={field}>
            <dt>{field[0].toUpperCase() + field.slice(1)}</dt><dd>{recall[field] ?? 'Not reported'}</dd>
          </div>)}
        </dl>
      </li>)}</ul>
    </section>)}
  </div>;
}

const memoryDescription = (node) => {
  const type = typeof node?.type === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,24}$/.test(node.type) && !SECRET_LIKE.test(node.type)
    ? node.type
    : 'Memory';
  const scope = node?.scope === 'global' ? 'Global' : 'Project';
  return `${scope} ${type}`;
};

export function projectObservedMemoryRelations(nodes, edges) {
  const observedNodes = nodes || [];
  return (edges || []).flatMap((edge) => {
    if (!edge?.from || !edge?.to) return [];
    const from = observedNodes.find((node) => node.id === edge.from && (!edge.scope || node.scope === edge.scope));
    const to = observedNodes.find((node) => node.id === edge.to && (!edge.scope || node.scope === edge.scope));
    return from && to ? [{ from: memoryDescription(from), to: memoryDescription(to) }] : [];
  });
}

export function observeAgentMemoryEvents(previous, eventSignature, eventsReady, events, workers, queryKey = '') {
  if (!eventsReady) return { baseline: previous, sessionKeys: [], workerKeys: [] };
  if (previous === null) return { baseline: { queryKey, signature: eventSignature }, sessionKeys: [], workerKeys: [] };
  const queryChanged = previous.queryKey !== queryKey;
  if (!queryChanged && previous.signature === eventSignature) return { baseline: previous, sessionKeys: [], workerKeys: [] };
  const oldEntries = new Set(previous.signature.split('|'));
  const workerKeys = workers.filter(({ key, event }) => !oldEntries.has(`worker:${key}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`)).map(({ key }) => key);
  return {
    baseline: { queryKey, signature: eventSignature },
    sessionKeys: queryChanged ? [] : events.filter((event) => !oldEntries.has(`session:${event.sessionID}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`)).map((event) => event.sessionID),
    workerKeys,
  };
}

export function projectAgentMemoryMap(runs, injectionRows, graphNodes, graphEdges, now) {
  const observedRuns = (runs || []).filter((run) => run.sessionID);
  const activeRuns = observedRuns.filter((run) => ACTIVE_STATUSES.has(run.status))
    .sort((a, b) => sessionTime(b) - sessionTime(a) || String(a.sessionID).localeCompare(String(b.sessionID)));
  const recentRuns = observedRuns.filter((run) => !ACTIVE_STATUSES.has(run.status)
      && !isExpiredSucceededRun(run, now, 'end'))
    .sort((a, b) => sessionTime(b) - sessionTime(a) || String(a.sessionID).localeCompare(String(b.sessionID)));
  const displayedRuns = activeRuns;
  const displayedSessionIds = new Set(displayedRuns.map((run) => run.sessionID));
  const byKey = new Map();
  for (const run of displayedRuns) byKey.set(`session:${run.sessionID}`, { kind: 'session', key: run.sessionID, run });
  const injected = new Set();
  for (const entry of injectionRows || []) for (const node of entry.memories || []) {
    if (node?.id) {
      const key = memoryKey(node);
      injected.add(key);
      byKey.set(`memory:${key}`, { kind: 'memory', key, node, injected: true });
    }
  }
  for (const node of graphNodes || []) if (node?.id) {
    const key = memoryKey(node);
    byKey.set(`memory:${key}`, { kind: 'memory', key, node, injected: injected.has(key) });
  }
  const injectionLinks = (injectionRows || []).flatMap((entry) => (entry.memories || []).filter((node) =>
    displayedSessionIds.has(entry.sessionID) && node?.id
  ).map((node) => ({ from: `session:${entry.sessionID}`, to: `memory:${memoryKey(node)}` })));
  const sessionLinks = displayedRuns.filter((run) => run.parentSessionID && displayedSessionIds.has(run.parentSessionID))
    .map((run) => ({ from: `session:${run.parentSessionID}`, to: `session:${run.sessionID}` }));
  return {
    nodes: [...byKey.values()],
    observedSessionCount: observedRuns.length,
    displayedSessionCount: displayedRuns.length,
    recentRuns,
    sessionLinks,
    injectionLinks,
    memoryEdges: (graphEdges || []).filter((edge) => edge?.from && edge?.to),
  };
}

export function AgentMemory({ summary, summaryError, summaryLoading, events = [], eventQueryKey = '', eventsReady = true }) {
  const activeAgents = usePoll('/api/opencode/active-subagents', 5000);
  const injections = usePoll('/api/memory/injections?limit=40', 5000);
  const memories = usePoll('/api/memory/graph?scope=project', 5000);
  const globalMemories = usePoll('/api/memory/graph?scope=global', 5000);
  const recalls = usePoll('/api/memory/recalls', 5000);
  const [selected, setSelected] = useState(null);
  const openerRef = useRef(null);
  const [recentLimit, setRecentLimit] = useState(12);
  const eventHistory = useRef(null);
  const [newWorkerKeys, setNewWorkerKeys] = useState(new Set());
  const [now, setNow] = useState(() => Date.now());
  const runs = Array.isArray(summary?.runs) ? summary.runs : [];
  const execution = projectExecutionScaffold(activeAgents.data, activeAgents.error, newWorkerKeys, now);
  useEffect(() => {
    const timestamps = [
      ...runs.filter((run) => run?.status === 'succeeded').map((run) => succeededRunTimestamp(run, 'end')),
      ...(events || []).filter((event) => isExpiryEligibleEvent(event) && !isExpiredUsedTool(event, now)
        && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.recentRuns || []).filter((run) => run?.status === 'succeeded')
        .map((run) => succeededRunTimestamp(run, 'endedAt')),
      ...(activeAgents.data?.workers || []).flatMap((worker) => Array.isArray(worker.activity) ? worker.activity : [])
        .filter((event) => isExpiryEligibleEvent(event) && !isExpiredUsedTool(event, now)
          && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.flow || []).filter((event) => isExpiryEligibleEvent(event)
        && !isExpiredUsedTool(event, now) && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
      ...(activeAgents.data?.logs || []).filter((event) => isExpiryEligibleEvent(event)
        && !isExpiredUsedTool(event, now) && !isExpiredSucceededObservation(event, now)).map((event) => event.ts),
    ];
    const nextExpiry = timestamps.map((value) => parseObservedTimestamp(value))
      .filter((timestamp) => timestamp !== null)
      .map((timestamp) => timestamp + SUCCESSFUL_ACTIVITY_TTL_MS)
      .filter((deadline) => deadline > now)
      .sort((a, b) => a - b)[0];
    if (nextExpiry === undefined) return undefined;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [runs, events, activeAgents.data, now]);
  const graphState = execution.state;
  const safeWorkers = execution.workers.filter((worker) => worker.activity)
    .map(({ key, activity: event }) => ({ key, event }));
  const eventSignature = safeWorkers
    .map(({ key, event }) => `worker:${key}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`).join('|');
  useEffect(() => {
    if (summaryLoading || !activeAgents.data || !eventsReady) return;
    const changes = observeAgentMemoryEvents(eventHistory.current, eventSignature, true, [], safeWorkers, eventQueryKey);
    eventHistory.current = changes.baseline;
    if (!changes.workerKeys.length) return;
    setNewWorkerKeys(new Set(changes.workerKeys));
    const workerTimer = window.setTimeout(() => setNewWorkerKeys(new Set()), 1200);
    return () => window.clearTimeout(workerTimer);
  }, [eventSignature, eventQueryKey, summaryLoading, activeAgents.data, eventsReady]);
  const injectionRows = injections.data?.injections || [];
  const eventRows = recalls.data?.recalls || [];
  const recallEvents = projectMemoryRecalls(eventRows);
  const graphNodes = [...(memories.data?.nodes || []), ...(globalMemories.data?.nodes || [])];
  const graphEdges = [...(memories.data?.edges || []), ...(globalMemories.data?.edges || [])];
  const map = useMemo(() => projectAgentMemoryMap(runs, injectionRows, graphNodes, graphEdges, now), [runs, injectionRows, memories.data, globalMemories.data, now]);
  const mapNodes = map.nodes;
  const selectedNode = mapNodes.find((node) => `${node.kind}:${node.key}` === selected) || null;
  const recentRuns = visibleRecentRuns(map.recentRuns, recentLimit);
  const memoryItems = mapNodes.filter((node) => node.kind === 'memory');
  const memoryRelations = projectObservedMemoryRelations(graphNodes, map.memoryEdges);
  const injectionUnavailable = Boolean(injections.error || injections.data?.error);
  const projectMemoryUnavailable = Boolean(memories.error || memories.data?.error);
  const globalMemoryUnavailable = Boolean(globalMemories.error || globalMemories.data?.error);
  const memoryContextLoading = [injections, memories, globalMemories].some(({ data, error }) => !data && !error);
  const memoryContextUnavailable = injectionUnavailable || projectMemoryUnavailable || globalMemoryUnavailable;
  const injectionDetails = injectionRows.flatMap((entry) => (entry.memories || []).map((memory, index) => ({
    key: `${entry.id || entry.ts || 'injection'}:${memory.scope || 'project'}:${memory.id || index}`,
    id: memory.id,
    scope: memory.scope === 'global' ? 'global' : 'project',
    intent: typeof memory.intent === 'string' ? memory.intent : '',
    summary: typeof memory.summary === 'string' ? memory.summary : '',
    reason: safeInjectionReason(entry.reason),
  })));
  const selectMemory = (node, event) => {
    openerRef.current = event.currentTarget;
    setSelected(`memory:${node.key}`);
  };

  return <section className="agent-memory" aria-labelledby="agent-memory-title">
    <header className="agent-memory-heading">
      <div><p className="agent-memory-kicker">OPERATION / LIVE SYSTEM</p><h1 id="agent-memory-title">Agent + Memory</h1></div>
      <p>Observed worker activity, session history, and independent memory context.</p>
    </header>
    <div className="agent-memory-layout">
      <section className="agent-execution agent-widget" aria-labelledby="agent-execution-title">
        <header className="agent-widget-heading">
          <div><span className="agent-memory-kicker">LIVE / OBSERVED LINKS</span><div className="agent-widget-title">
            <Activity className="agent-widget-icon" aria-hidden="true" focusable="false" />
            <h2 id="agent-execution-title">Execution graph</h2>
          </div></div>
          <span className="agent-widget-status">{graphState === 'unavailable' ? 'Unavailable' : graphState === 'loading' ? 'Loading' : `${execution.workers.length} active`}</span>
        </header>
        <div className="agent-execution-graph">
          <ExecutionGraph execution={execution} graphState={graphState} recalls={recallEvents} />
        </div>
        <ExecutionActivityFlow events={execution.flow} state={graphState} />
      </section>
      <section className="agent-subagents agent-widget" aria-labelledby="agent-subagents-title">
        <header className="agent-widget-heading">
          <div><span className="agent-memory-kicker">CURRENT WORK</span><div className="agent-widget-title">
            <Network className="agent-widget-icon" aria-hidden="true" focusable="false" />
            <h2 id="agent-subagents-title">Subagents</h2>
          </div></div>
          <span className="agent-widget-status">{activeAgents.data?.available === false || activeAgents.error ? 'Unavailable' : !activeAgents.data ? 'Loading' : `${execution.workers.length} active`}</span>
        </header>
        {activeAgents.data?.available === false || activeAgents.error
          ? <p className="agent-widget-state" role="status">Current subagent state could not be observed.</p>
          : !activeAgents.data
            ? <p className="agent-widget-state" role="status">Loading current subagent state…</p>
            : !execution.workers.length
              ? <p className="agent-widget-state" role="status">No active subagents reported.</p>
              : <div className="agent-widget-scroll" role="region" aria-label="Active subagents" tabIndex={0}>
                <SubagentGroups workers={execution.workers} recalls={recallEvents} />
              </div>}
      </section>
      <section className="agent-recent agent-widget" aria-labelledby="agent-recent-title">
        <header className="agent-widget-heading">
          <div><span className="agent-memory-kicker">SESSION HISTORY</span><div className="agent-widget-title">
            <Clock3 className="agent-widget-icon" aria-hidden="true" focusable="false" />
            <h2 id="agent-recent-title">Recent sessions</h2>
          </div></div>
          <span className="agent-widget-status">{summaryLoading ? 'Loading' : summaryError ? 'Unavailable' : `${map.recentRuns.length} observed`}</span>
        </header>
        {summaryLoading ? <p className="agent-widget-state" role="status">Loading session history…</p>
          : summaryError ? <p className="agent-widget-state" role="alert">Session history unavailable.</p>
            : !recentRuns.length ? <p className="agent-widget-state" role="status">No recent sessions observed.</p>
              : <RecentSessionHistory runs={recentRuns} />}
        {!summaryLoading && !summaryError && recentLimit < map.recentRuns.length && <button className="agent-widget-action" type="button" onClick={() => setRecentLimit((limit) => limit + 12)}>Show older sessions</button>}
      </section>
      <section className="agent-memory-column agent-widget" aria-label="Memory context and recall">
        <div className="agent-memory-column-scroll agent-widget-scroll" role="region" aria-label="Memory context and recall details" tabIndex={0}>
          <section className="agent-memory-context" aria-labelledby="agent-memory-context-title">
            <header className="agent-widget-heading">
              <div><span className="agent-memory-kicker">OBSERVED GRAPH</span><div className="agent-widget-title">
                <Brain className="agent-widget-icon" aria-hidden="true" focusable="false" />
                <h2 id="agent-memory-context-title">Memory context</h2>
              </div></div>
              <span className="agent-widget-status">{memoryItems.length} nodes</span>
            </header>
            <MemoryContextContent
              memoryItems={memoryItems}
              memoryRelations={memoryRelations}
              injectionDetails={injectionDetails}
              loading={memoryContextLoading}
              unavailable={memoryContextUnavailable}
              injectionUnavailable={injectionUnavailable}
              projectMemoryUnavailable={projectMemoryUnavailable}
              globalMemoryUnavailable={globalMemoryUnavailable}
              selected={selected}
              onSelect={selectMemory}
            />
          </section>
          <section className="agent-recall" aria-labelledby="agent-recall-title">
            <header className="agent-widget-heading">
              <div><span className="agent-memory-kicker">INDEPENDENT HISTORY</span><div className="agent-widget-title">
                <Search className="agent-widget-icon" aria-hidden="true" focusable="false" />
                <h2 id="agent-recall-title">Memory recall</h2>
              </div></div>
            </header>
            <div className="agent-recall-content">
              <MemoryRecallContent
                recalls={recallEvents}
                state={recalls.error || recalls.data?.error ? 'unavailable' : !recalls.data ? 'loading' : 'ready'}
              />
            </div>
          </section>
        </div>
      </section>
    </div>
    <AgentMemoryDetailsModal node={selectedNode} onClose={() => setSelected(null)} openerRef={openerRef} />
  </section>;
}

export function ExecutionGraph({ execution, graphState, recalls = [] }) {
  const scaffoldRef = useRef(null);
  const canvasRef = useRef(null);
  const panGesture = useRef(null);
  const managerRef = useRef(null);
  const roleTileRefs = useRef(new Map());
  const [managerLinks, setManagerLinks] = useState(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });
  const [now, setNow] = useState(() => Date.now());
  const hasTimedWorkers = execution.roleSlots.some((slot) => slot.activeWorkers.some((worker) => worker.startedAt !== null));
  const roleSignature = execution.roleSlots.map((slot) => `${slot.id}:${slot.workers.map(({ key }) => key).join(',')}:${slot.activeCount}:${slot.latestRun?.status || ''}:${slot.skills.join(',')}`).join('|');
  const managerEdgeSignature = execution.managerEdges.map(({ from, to }) => `${from}:${to}`).join('|');
  const managerSignature = `${execution.projectName || ''}:${execution.managers.map(({ status, model, calls }) =>
    `${status}:${managerModelLabel(model)}:${calls.join(',')}`,
  ).join('|')}`;
  const managerRoleIds = new Set(execution.managerEdges.flatMap(({ to }) => execution.roleSlots
    .filter((slot) => slot.workers.some((worker) => worker.key === to))
    .map((slot) => slot.id)));
  useEffect(() => {
    if (!hasTimedWorkers) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasTimedWorkers]);
  useIsomorphicLayoutEffect(() => {
    const scaffold = scaffoldRef.current;
    if (!scaffold) return undefined;

    const measureLinks = () => {
      const manager = managerRef.current;
      const scaffoldRect = scaffold.getBoundingClientRect();
      const managerRect = manager?.getBoundingClientRect();
      const managerPaths = [];
      if (manager && managerRect) for (const slot of execution.roleSlots) {
        if (!managerRoleIds.has(slot.id)) continue;
        const tile = roleTileRefs.current.get(slot.id);
        if (!tile) continue;
        const tileRect = tile.getBoundingClientRect();
        const startX = (managerRect.left + managerRect.width / 2 - scaffoldRect.left) / camera.scale;
        const startY = (managerRect.bottom - scaffoldRect.top) / camera.scale;
        const endX = (tileRect.left + tileRect.width / 2 - scaffoldRect.left) / camera.scale;
        const endY = (tileRect.top - scaffoldRect.top) / camera.scale;
        if (endY <= startY) continue;
        const curve = Math.min(36, (endY - startY) / 2);
        managerPaths.push({
          role: slot.id,
          d: `M ${startX} ${startY} C ${startX} ${startY + curve}, ${endX} ${endY - curve}, ${endX} ${endY}`,
        });
      }
      setManagerLinks(managerPaths.length ? {
        width: scaffoldRect.width / camera.scale,
        height: scaffoldRect.height / camera.scale,
        paths: managerPaths,
      } : null);
    };

    measureLinks();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measureLinks) : null;
    observer?.observe(scaffold);
    if (managerRef.current) observer?.observe(managerRef.current);
    for (const slot of execution.roleSlots) {
      const tile = roleTileRefs.current.get(slot.id);
      if (tile) observer?.observe(tile);
    }
    window.addEventListener('resize', measureLinks);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureLinks);
    };
  }, [roleSignature, managerEdgeSignature, managerSignature, camera.scale]);

  const zoomTo = (scale) => {
    const nextScale = Math.max(MIN_GRAPH_ZOOM, Math.min(MAX_GRAPH_ZOOM, scale));
    setCamera((current) => {
      const bounds = canvasRef.current?.getBoundingClientRect();
      const centerX = bounds ? bounds.width / 2 : 0;
      const centerY = bounds ? bounds.height / 2 : 0;
      const factor = nextScale / current.scale;
      return {
        scale: nextScale,
        x: centerX - (centerX - current.x) * factor,
        y: centerY - (centerY - current.y) * factor,
      };
    });
  };
  const resetView = () => setCamera({ x: 0, y: 0, scale: 1 });
  const fitView = () => {
    const canvas = canvasRef.current;
    const scaffold = scaffoldRef.current;
    if (!canvas || !scaffold || !canvas.offsetWidth || !canvas.offsetHeight
      || !scaffold.offsetWidth || !scaffold.offsetHeight) return;
    const scale = Math.max(MIN_FIT_SCALE, Math.min(
      MAX_GRAPH_ZOOM,
      canvas.offsetWidth / scaffold.offsetWidth,
      canvas.offsetHeight / scaffold.offsetHeight,
    ));
    setCamera({
      x: (canvas.offsetWidth - scaffold.offsetWidth * scale) / 2,
      y: (canvas.offsetHeight - scaffold.offsetHeight * scale) / 2,
      scale,
    });
  };
  const startPan = (event) => {
    if (event.button !== 0 || event.target.closest?.('button, a, input, select, textarea')) return;
    const pointerId = event.pointerId ?? 1;
    panGesture.current = {
      pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: camera.x,
      y: camera.y,
    };
    event.currentTarget.setPointerCapture?.(pointerId);
    event.preventDefault();
  };
  const movePan = (event) => {
    const gesture = panGesture.current;
    if (!gesture || gesture.pointerId !== (event.pointerId ?? 1)) return;
    setCamera((current) => ({
      ...current,
      x: gesture.x + event.clientX - gesture.pointerX,
      y: gesture.y + event.clientY - gesture.pointerY,
    }));
  };
  const stopPan = () => { panGesture.current = null; };
  const handleViewportKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '+' || event.key === '=') zoomTo(camera.scale * 1.2);
    else if (event.key === '-' || event.key === '_') zoomTo(camera.scale / 1.2);
    else if (event.key === '0' || event.key === 'Home') resetView();
    else if (event.key.startsWith('Arrow')) {
      const direction = {
        ArrowLeft: [1, 0], ArrowRight: [-1, 0],
        ArrowUp: [0, 1], ArrowDown: [0, -1],
      }[event.key];
      if (direction) setCamera((current) => ({
        ...current,
        x: current.x + direction[0] * 48,
        y: current.y + direction[1] * 48,
      }));
    } else return;
    event.preventDefault();
  };

  return <>
    <div className="agent-graph-controls" role="group" aria-label="Execution graph controls">
      <button type="button" aria-label="Zoom in" onClick={() => zoomTo(camera.scale * 1.2)}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => zoomTo(camera.scale / 1.2)}>−</button>
      <button type="button" aria-label="Fit graph" onClick={fitView}>Fit graph</button>
      <button type="button" aria-label="Reset graph view" onClick={resetView}>Reset view</button>
    </div>
    <p className="agent-graph-instructions" id="agent-graph-instructions">Drag to pan · +/− to zoom · Fit graph to inspect all roles · 0 to reset · arrow keys to pan</p>
    <div
      className="agent-execution-canvas"
      role="region"
      aria-label="Live execution graph"
      aria-describedby="agent-graph-instructions"
      tabIndex={0}
      ref={canvasRef}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={stopPan}
      onPointerCancel={stopPan}
      onLostPointerCapture={stopPan}
      onKeyDown={handleViewportKeyDown}
    >
      <div
        className="agent-execution-world"
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}
      >
        <div className="agent-execution-scaffold" ref={scaffoldRef}>
          {managerLinks?.paths.length > 0 && <svg
            className="agent-manager-links"
            viewBox={`0 0 ${managerLinks.width} ${managerLinks.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {managerLinks.paths.map((link) => <path key={link.role} data-role={link.role} d={link.d} />)}
          </svg>}
          <ExecutionManager
            managers={execution.managers}
            projectName={execution.projectName}
            managerRef={managerRef}
          />
          <div className="agent-execution-roles">
            {execution.roleSlots.map((slot) => {
              const RoleIcon = ROLE_ICON_COMPONENTS[slot.icon] || ROLE_ICON_COMPONENTS.generic;
              const terminalStatus = slot.latestRun?.status;
              const resultLabel = terminalStatus === 'succeeded'
                ? '✓ Succeeded'
                : terminalStatus ? `${terminalStatus[0].toUpperCase()}${terminalStatus.slice(1)}` : 'Inactive';
              const detail = slot.active
                ? (slot.longestStartedAt === null ? null : formatExecutionDuration(now - slot.longestStartedAt))
                : slot.latestRun ? formatExecutionDuration(slot.latestRun.durationMs) : null;
              const roleStatus = slot.active ? `${slot.activeCount} active` : resultLabel;
              const durationLabel = slot.active ? 'Elapsed' : 'Duration';
              const durationText = detail ? `${durationLabel} · ${detail}` : null;
              const terminalClass = !slot.active && terminalStatus ? ` is-${terminalStatus}` : '';
              const roleRecalls = recalls.filter((recall) => recall.workerRole === slot.label);
              return <section className="agent-role-slot" aria-label={`${slot.label} role slot`} key={slot.id}>
                <div
                  className={`agent-role-slot-tile${slot.active ? ' is-active' : ''}${terminalClass}`}
                  role="group"
                  aria-label={`${slot.label} role · ${slot.active ? `${slot.activeCount} active` : terminalStatus || 'inactive'}`}
                  aria-description={durationText ? `Status or outcome: ${roleStatus} · ${durationText}` : `Status or outcome: ${roleStatus}`}
                  ref={(element) => {
                    if (element) roleTileRefs.current.set(slot.id, element);
                    else roleTileRefs.current.delete(slot.id);
                  }}>
                  <div className="agent-role-slot-heading">
                    <RoleIcon className={`agent-role-icon agent-role-icon--${slot.icon}`} aria-hidden="true" focusable="false" />
                    <strong className="agent-role-slot-label">{slot.label}</strong>
                  </div>
                  <div className="agent-role-observation">
                    <span>Status / outcome</span>
                    <strong className="agent-role-slot-status">{roleStatus}</strong>
                  </div>
                  {durationText && <small className="agent-role-slot-detail">{durationText}</small>}
                  {slot.skills.length > 0 && <div className="agent-role-context">
                    <span>Observed skills</span>
                    <div className="agent-role-skill-badges" aria-label={`${slot.label} observed skills`}>
                      {slot.skills.map((skill) => <span className="agent-role-skill-badge" key={skill}>{skill}</span>)}
                    </div>
                  </div>}
                  {roleRecalls.length > 0 && <div className="agent-role-context">
                    <span>Independent recall · role only</span>
                    <div className="agent-role-recall-list">
                      {roleRecalls.map((recall, index) => <span className="agent-role-recall-badge" key={`${recall.trigger || 'unknown'}-${index}`}>
                        {recall.trigger || 'Trigger not reported'}
                      </span>)}
                    </div>
                  </div>}
                </div>
              </section>;
            })}
          </div>
        </div>
      </div>
    </div>
    {graphState === 'unavailable' && <p className="agent-widget-state" role="status">Current subagent state could not be observed.</p>}
    {graphState === 'loading' && <p className="agent-widget-state" role="status">Loading current subagent state…</p>}
    {graphState === 'empty' && <p className="agent-widget-state" role="status">No active subagents reported.</p>}
  </>;
}

export function ExecutionActivityFlow({ events, state }) {
  const rows = (events || []).slice(-8);
  return <section className="agent-live-flow" aria-label="Live activity flow">
    <h3>Live activity flow</h3>
    {state === 'loading' ? <p className="agent-widget-state" role="status">Loading observed activity…</p>
      : state === 'unavailable' ? <p className="agent-widget-state" role="status">Activity flow unavailable.</p>
        : !rows.length ? <p className="agent-widget-state" role="status">No safe live activity observed.</p>
          : <ol>{rows.map((event, index) => <li key={`${event.ts}:${event.type}:${event.role}:${index}`}>
            <span><strong>{operationalEventLabel(event)}</strong><small>{event.status}</small></span><time>{timestamp(event.ts)}</time>
          </li>)}</ol>}
  </section>;
}

export function ExecutionManager({ managers, projectName, managerRef }) {
  return <article className="agent-graph-manager" ref={managerRef}>
    <Sprout className="agent-manager-icon" aria-hidden="true" focusable="false" />
    <div>
      <strong>Manager</strong>
      <span>Project · {safeProjectLabel(projectName) || 'Project not observed'}</span>
      {(managers || []).length
        ? managers.map((manager, index) => <span key={`${index}-${manager.status}`}>
          Observed parent · {manager.status} · {manager.calls.length ? `Calling ${manager.calls.join(', ')}` : 'No worker calls observed'}
          <small>Model · {managerModelLabel(manager.model)}</small>
        </span>)
        : <span>Manager model not observed</span>}
    </div>
  </article>;
}
