import type { MouseEvent } from 'react';
import { ACTIVE_STATUSES, ROLE_SLOTS, ROLE_SLOT_BY_AGENT } from './constants.ts';
import { ROLE_ICON_COMPONENTS } from './icons.tsx';
import { memoryDescription } from './memoryProjection.ts';
import { sessionStatus, workerRoleIcon, workerRoleLabel } from './safety.ts';
import { formatExecutionDuration, sessionDateTime, sessionLastObserved } from './timeline.ts';
import { inSet, isFiniteNumber } from './guards.ts';
import type {
  ExecutionNode,
  InjectionDetail,
  MemoryNodeMapNode,
  RecallEvent,
  RecallState,
  SessionRun,
} from './types.ts';

const RECALL_FIELDS = ['selected', 'injected', 'discarded'] as const;

const observedDuration = (worker: ExecutionNode): string | null => {
  const elapsed = worker.durationMs ?? (
    inSet(ACTIVE_STATUSES, worker.status) && isFiniteNumber(worker.startedAt)
      ? Date.now() - worker.startedAt
      : null
  );
  return formatExecutionDuration(elapsed);
};

interface SubagentGroup {
  role: string;
  icon: string;
  workers: ExecutionNode[];
  skills: Set<string>;
}

export function SubagentGroups({ workers = [], recalls = [] }: {
  workers?: ExecutionNode[];
  recalls?: RecallEvent[];
}) {
  const groups = new Map<string, SubagentGroup>();
  for (const worker of workers) {
    const slotId = ROLE_SLOT_BY_AGENT.get(worker.role);
    const role = slotId
      ? ROLE_SLOTS.find((slot) => slot.id === slotId)!.label
      : workerRoleLabel(worker.role);
    if (!groups.has(role)) groups.set(role, { role, icon: workerRoleIcon(worker.role), workers: [], skills: new Set() });
    const group = groups.get(role)!;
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
            <small>{inSet(ACTIVE_STATUSES, worker.status) ? 'Elapsed' : 'Duration'}</small><strong>{duration}</strong>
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

export function RecentSessionHistory({ runs }: { runs: SessionRun[] }) {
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
}: {
  memoryItems: MemoryNodeMapNode[];
  memoryRelations: { from: string; to: string }[];
  injectionDetails: InjectionDetail[];
  loading: boolean;
  unavailable: boolean;
  injectionUnavailable: boolean;
  projectMemoryUnavailable: boolean;
  globalMemoryUnavailable: boolean;
  selected: string | null;
  onSelect: (node: MemoryNodeMapNode, event: MouseEvent<HTMLButtonElement>) => void;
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

export function MemoryRecallContent({ recalls, state }: {
  recalls?: RecallEvent[] | null;
  state: RecallState;
}) {
  const groups = new Map<string, RecallEvent[]>();
  for (const recall of recalls || []) {
    const role = recall.workerRole || 'Role not reported';
    if (!groups.has(role)) groups.set(role, []);
    groups.get(role)!.push(recall);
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
          {RECALL_FIELDS.map((field) => <div key={field}>
            <dt>{field[0].toUpperCase() + field.slice(1)}</dt><dd>{recall[field] ?? 'Not reported'}</dd>
          </div>)}
        </dl>
      </li>)}</ul>
    </section>)}
  </div>;
}
