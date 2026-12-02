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

// Utility strings sit beside the legacy hook names, which tests query and style.css still targets.
export const WIDGET_STATE_CLASS = 'm-0 p-[0.65rem] text-[color:var(--am-secondary-strong)] text-[0.72rem]';
// Same spacing as WIDGET_STATE_CLASS, but no secondary colour: role="alert" takes --am-alert from its widget ancestor.
export const WIDGET_ALERT_STATE_CLASS = 'm-0 p-[0.65rem] text-[color:var(--am-alert)] text-[0.72rem]';
export const WIDGET_SCROLL_CLASS = 'flex-1 min-h-0 overflow-auto overscroll-contain [scrollbar-color:var(--am-scroll-thumb)_var(--am-scroll-track)] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-[-2px] [@media(max-width:760px)]:[flex:none] [@media(max-width:760px)]:max-h-none [@media(max-width:760px)]:overflow-visible';
const SUBAGENT_OBSERVATION_BASE = 'flex justify-between gap-[0.45rem] min-w-0 py-[0.28rem] px-[0.1rem]';
const SUBAGENT_OBSERVATION_CLASS = `${SUBAGENT_OBSERVATION_BASE} border-t border-[color:var(--am-line-subtle)]`;
// A new event replaces the top rule with a full pulsing border (.has-new-event in the legacy CSS).
const SUBAGENT_OBSERVATION_NEW_CLASS = `${SUBAGENT_OBSERVATION_BASE} border-2 border-[color:var(--am-amber)] [animation:agent-event-pulse_1.1s_ease-out_1]`;
const SUBAGENT_CONTEXT_CLASS = 'grid gap-[0.15rem] mt-[0.28rem] border-t border-[color:var(--am-line-subtle)] pt-[0.25rem]';
const SUBAGENT_CONTEXT_LABEL_CLASS = 'text-[color:var(--am-muted)] font-mono text-[0.53rem] leading-[1.25]';
const SUBAGENT_CONTEXT_LIST_CLASS = 'flex flex-wrap gap-[0.2rem] m-0 p-0 list-none';
const SUBAGENT_CONTEXT_ITEM_CLASS = 'border border-[color:var(--am-line-strong)] py-[0.1rem] px-[0.2rem] text-[color:var(--am-secondary)] bg-[color:var(--am-panel)] font-mono text-[0.53rem] leading-[1.25] [overflow-wrap:anywhere]';
const EMPTY_CLASS = 'mt-[0.12rem] mx-[0.2rem] mb-[0.25rem] text-[color:var(--am-muted)] text-[0.55rem]';
const MEMORY_ITEM_CLASS = 'grid gap-[0.22rem] w-full min-w-0 p-[0.35rem] text-[color:var(--am-text)] text-left bg-[color:var(--am-panel-alt)] border border-[color:var(--am-node-line)] font-display text-[0.59rem] leading-[1.35] cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-2';
const MEMORY_ITEM_SELECTED_CLASS = `${MEMORY_ITEM_CLASS} outline-2 outline-[color:var(--am-amber)] outline-offset-1`;
const MEMORY_NODE_CONTENT_CLASS = 'grid gap-[0.16rem] text-[color:var(--am-secondary)]';
const MEMORY_NODE_ROW_CLASS = 'grid grid-cols-[2.65rem_minmax(0,1fr)] gap-[0.25rem] [overflow-wrap:anywhere]';
const MEMORY_NODE_LABEL_CLASS = 'text-[color:var(--am-muted)] font-mono text-[0.53rem] leading-[1.4]';
const DETAIL_SMALL_CLASS = 'text-[color:var(--am-muted)] font-mono text-[0.53rem] leading-[1.2]';
const DETAIL_STRONG_CLASS = 'text-[color:var(--am-secondary)] font-mono font-semibold text-[0.58rem] leading-[1.25] [overflow-wrap:anywhere]';
const DETAIL_STRONG_BLOCK_CLASS = 'block text-[color:var(--am-secondary)] font-mono font-semibold text-[0.58rem] leading-[1.3] [overflow-wrap:anywhere]';
const GROUP_HEADING_SMALL_CLASS = 'ml-auto text-[color:var(--am-muted)] font-mono text-[0.55rem] leading-[normal]';
// Group-heading role icons keep their smaller size even at narrow widths (.agent-subagent-group-heading .agent-role-icon).
export const ROLE_GROUP_ICON_CLASS = 'text-[color:var(--am-green)] [flex:0_0_0.95rem] w-[0.95rem] h-[0.95rem] [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round]';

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

  return <ul className="grid gap-[0.45rem] m-0 p-[0.45rem] list-none agent-subagent-list">{[...groups.values()].map((group) => {
    const RoleIcon = ROLE_ICON_COMPONENTS[group.icon] || ROLE_ICON_COMPONENTS.generic;
    const roleRecalls = recalls.filter((recall) => recall.workerRole === group.role);
    return <li className="min-w-0 border-l-2 border-[color:var(--am-line-strong)] py-[0.35rem] px-[0.4rem] bg-[color:var(--am-panel-alt)] agent-subagent-group" key={group.role}>
      <div className="flex items-center gap-[0.35rem] min-w-0 agent-subagent-group-heading">
        <RoleIcon className={`${ROLE_GROUP_ICON_CLASS} agent-role-icon agent-role-icon--${group.icon}`} aria-hidden="true" focusable="false" />
        <h3 className="min-w-0 m-0 text-[color:var(--am-strong)] text-[0.72rem] leading-[1.2] [overflow-wrap:anywhere]">{group.role}</h3><small className={GROUP_HEADING_SMALL_CLASS}>{group.workers.length} observed</small>
      </div>
      <ul className="grid gap-[0.15rem] mt-[0.3rem] mb-0 p-0 list-none agent-subagent-observations">{group.workers.map((worker) => {
        const duration = observedDuration(worker);
        return <li className={`${worker.highlighted ? SUBAGENT_OBSERVATION_NEW_CLASS : SUBAGENT_OBSERVATION_CLASS} agent-subagent-observation${worker.highlighted ? ' has-new-event' : ''}`} key={worker.key}>
          <span className="grid gap-[0.08rem] min-w-0"><small className={DETAIL_SMALL_CLASS}>Status / outcome</small><strong className={DETAIL_STRONG_CLASS}>{worker.status || 'Status not reported'}</strong></span>
          {duration && <span className="grid gap-[0.08rem] min-w-0 text-right agent-subagent-duration">
            <small className={DETAIL_SMALL_CLASS}>{inSet(ACTIVE_STATUSES, worker.status) ? 'Elapsed' : 'Duration'}</small><strong className={DETAIL_STRONG_CLASS}>{duration}</strong>
          </span>}
        </li>;
      })}</ul>
      {group.skills.size > 0 && <div className={`${SUBAGENT_CONTEXT_CLASS} agent-subagent-context`}>
        <span className={SUBAGENT_CONTEXT_LABEL_CLASS}>Observed skills</span>
        <ul className={SUBAGENT_CONTEXT_LIST_CLASS} aria-label={`${group.role} observed skills`}>{[...group.skills].map((skill) => <li className={SUBAGENT_CONTEXT_ITEM_CLASS} key={skill}>{skill}</li>)}</ul>
      </div>}
      {roleRecalls.length > 0 && <div className={`${SUBAGENT_CONTEXT_CLASS} agent-subagent-context`}>
        <span className={SUBAGENT_CONTEXT_LABEL_CLASS}>Independent recall · role only</span>
        <ul className={SUBAGENT_CONTEXT_LIST_CLASS} aria-label={`${group.role} recall context`}>{roleRecalls.map((recall, index) => (
          <li className={SUBAGENT_CONTEXT_ITEM_CLASS} key={`${recall.trigger || 'unknown'}:${index}`}>{recall.trigger || 'Trigger not reported'}</li>
        ))}</ul>
      </div>}
    </li>;
  })}</ul>;
}

export function RecentSessionHistory({ runs }: { runs: SessionRun[] }) {
  return <div className={`${WIDGET_SCROLL_CLASS} agent-widget-scroll`} role="region" aria-label="Recent sessions" tabIndex={0}>
    <p className="m-0 border-b border-[color:var(--am-line-subtle)] py-[0.35rem] px-[0.5rem] text-[color:var(--am-muted)] font-mono text-[0.55rem] leading-[1.3] agent-recent-guide">Outside busy/running · newest first</p>
    <ol className="grid gap-[0.28rem] m-0 p-[0.45rem] list-none agent-recent-list">{runs.map((run) => <li className="grid gap-[0.3rem] border-l-2 border-[color:var(--am-line-strong)] pt-[0.35rem] pr-[0.4rem] pb-[0.35rem] pl-[0.5rem] text-[color:var(--am-recent-text)] bg-[color:var(--am-recent-bg)] font-mono text-[0.58rem] leading-[1.35]" key={run.sessionID}>
      <div className="grid gap-[0.1rem] min-w-0 agent-recent-identity">
        <span className="grid gap-[0.08rem] text-[color:var(--am-secondary)] [overflow-wrap:anywhere]"><small className={DETAIL_SMALL_CLASS}>Reported role</small><strong className="text-[color:var(--am-strong)] font-display font-semibold text-[0.68rem] leading-[1.25] [overflow-wrap:anywhere]">{run.agent ? workerRoleLabel(run.agent) : 'Observed session'}</strong></span>
        <span className="text-[color:var(--am-secondary)] [overflow-wrap:anywhere]">Reported status · {sessionStatus(run.status)}</span>
      </div>
      <div className="flex justify-between gap-[0.35rem] text-[color:var(--am-muted)] agent-recent-time">
        <small className="[font:inherit]">Last observed</small>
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

  return <div className="pb-[0.35rem] agent-memory-context-content">
    {injectionUnavailable && <p className={`${WIDGET_ALERT_STATE_CLASS} agent-widget-state`} role="alert">Injection history unavailable.</p>}
    {projectMemoryUnavailable && <p className={`${WIDGET_ALERT_STATE_CLASS} agent-widget-state`} role="alert">Project memory graph unavailable.</p>}
    {globalMemoryUnavailable && <p className={`${WIDGET_ALERT_STATE_CLASS} agent-widget-state`} role="alert">Global memory graph unavailable.</p>}
    {loading ? <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">Loading observed memory and injection context…</p> : <>
      {!memoryItems.length && <p className={`${WIDGET_STATE_CLASS} agent-widget-state`}>{unavailable ? 'No memory nodes in available data.' : 'No observed memory nodes.'}</p>}
      {scopes.map((scope) => <section className="mt-[0.2rem] mx-[0.35rem] mb-[0.45rem] border-b border-[color:var(--am-line-subtle)] pt-[0.1rem] pb-[0.3rem] agent-memory-scope" aria-label={`${scope.label} memory`} key={scope.value}>
        <h3 className="mt-[0.35rem] mx-[0.15rem] mb-[0.2rem] text-[color:var(--am-strong)] font-display font-semibold text-[0.72rem] leading-[1.2]">{scope.label}</h3>
        {states.map((state) => {
          const nodes = memoryItems.filter((item) => (item.node.scope === 'global' ? 'global' : 'project') === scope.value
            && item.injected === state.injected);
          const recordCount = state.injected
            ? injectionDetails.filter((entry) => entry.scope === scope.value).length
            : null;
          const nodeCountLabel = `${nodes.length} ${nodes.length === 1 ? 'node' : 'nodes'}`;
          const recordCountLabel = recordCount === null ? '' : `${recordCount} ${recordCount === 1 ? 'record' : 'records'}`;
          return <section className="my-[0.25rem] mx-[0.1rem] border-l-2 border-[color:var(--am-line-strong)] pl-[0.25rem] agent-memory-group" aria-label={`${scope.label} · ${state.label}`} key={state.label}>
            <h4 className="flex justify-between m-0 py-[0.12rem] px-[0.2rem] text-[color:var(--am-secondary)] font-mono font-semibold text-[0.56rem] leading-[1.3]"><span>{state.label}</span><small className="[font:inherit] text-[color:var(--am-muted)]">{nodeCountLabel}{state.injected ? ` · ${recordCountLabel}` : ''}</small></h4>
            {!nodes.length ? <p className={`${EMPTY_CLASS} agent-memory-empty`}>No {state.label.toLowerCase()} nodes observed.</p>
              : <ul className="grid gap-[0.25rem] m-0 pt-[0.15rem] pr-[0.2rem] pb-[0.25rem] pl-[0.2rem] list-none agent-memory-list">{nodes.map((node) => {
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
                  <button type="button" aria-label={`${memoryDescription(node.node)} memory · ${state.label.toLowerCase()}`} aria-pressed={selected === key} className={`${selected === key ? MEMORY_ITEM_SELECTED_CLASS : MEMORY_ITEM_CLASS} agent-memory-item${selected === key ? ' is-selected' : ''}`} onClick={(event) => onSelect(node, event)}>
                    <span className="flex justify-between items-baseline gap-[0.35rem] min-w-0 agent-memory-node-heading"><strong className="min-w-0 text-[color:var(--am-strong)] text-[0.62rem] [overflow-wrap:anywhere]">{memoryDescription(node.node)}</strong><small className="flex-none text-[color:var(--am-green)] font-mono text-[0.54rem] leading-[normal]">{state.label}</small></span>
                    <span className={`${MEMORY_NODE_CONTENT_CLASS} agent-memory-node-content`}>
                      <span className={MEMORY_NODE_ROW_CLASS}><b className={MEMORY_NODE_LABEL_CLASS}>Intent</b>{intent || 'Memory intent not reported'}</span>
                      <span className={MEMORY_NODE_ROW_CLASS}><b className={MEMORY_NODE_LABEL_CLASS}>Summary</b>{summary || 'Memory summary not reported'}</span>
                      {node.injected && <span className={MEMORY_NODE_ROW_CLASS}><b className={MEMORY_NODE_LABEL_CLASS}>Reason</b>{reasons.length ? reasons.join(', ') : 'Not reported'}</span>}
                    </span>
                  </button>
                </li>;
              })}</ul>}
          </section>;
        })}
      </section>)}
      <section className="mt-[0.45rem] mx-[0.35rem] mb-[0.3rem] border-t-2 border-[color:var(--am-line-strong)] pt-[0.35rem] px-[0.1rem] pb-0 agent-memory-relations" aria-label="Observed memory relationships">
        <h3 className="flex justify-between m-0 text-[color:var(--am-secondary)] font-mono font-semibold text-[0.58rem] leading-[1.3]">Observed relationships <span className="text-[color:var(--am-muted)]">{memoryRelations.length}</span></h3>
        {memoryRelations.length > 0
          ? <ul className="grid gap-[0.25rem] m-0 py-[0.25rem] px-0 list-none agent-relation-list">{memoryRelations.map((relation, index) => <li className="text-[color:var(--am-secondary-strong)] font-mono text-[0.58rem] leading-[1.4] [overflow-wrap:anywhere]" key={`${relation.from}-${relation.to}-${index}`}><span>{relation.from} <span aria-hidden="true">→</span> {relation.to}</span></li>)}</ul>
          : <p className={`${EMPTY_CLASS} agent-memory-empty`}>No observed memory relationships.</p>}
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

  if (state === 'unavailable') return <p className={`${WIDGET_ALERT_STATE_CLASS} agent-widget-state`} role="alert">Recall history unavailable.</p>;
  if (state === 'loading') return <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">Loading recall history…</p>;
  if (!groups.size) return <p className={`${WIDGET_STATE_CLASS} agent-widget-state`} role="status">No memory recall observed.</p>;

  return <div className="py-[0.2rem] px-[0.45rem] agent-recall-groups">
    <p className="mt-[0.25rem] mb-[0.4rem] text-[color:var(--am-muted)] font-mono text-[0.55rem] leading-[1.35] agent-recall-note">Independent recall history · grouped by reported role, not session</p>
    {[...groups.entries()].map(([role, entries]) => <section className="border-t border-[color:var(--am-line-subtle)] py-[0.3rem] px-[0.1rem] agent-recall-group" aria-label={`${role} recall history`} key={role}>
      <h3 className="mt-0 mb-[0.2rem] text-[color:var(--am-strong)] font-display font-semibold text-[0.66rem] leading-[1.25]">{role}</h3>
      <ul className="grid gap-[0.25rem] m-0 p-0 list-none">{entries.map((recall, index) => <li className="border-l-2 border-[color:var(--am-green)] py-[0.2rem] px-[0.25rem] bg-[color:var(--am-panel-alt)]" key={`${recall.trigger || 'unknown'}:${index}`}>
        <strong className={DETAIL_STRONG_BLOCK_CLASS}>{recall.trigger || 'Trigger not reported'}</strong>
        <dl className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[0.25rem] mt-[0.2rem] mb-0 font-mono text-[0.53rem] leading-[1.3] agent-recall-result">
          {RECALL_FIELDS.map((field) => <div className="grid gap-[0.05rem] min-w-0" key={field}>
            <dt className="text-[color:var(--am-muted)]">{field[0].toUpperCase() + field.slice(1)}</dt><dd className="min-w-0 m-0 text-[color:var(--am-secondary)] [overflow-wrap:anywhere]">{recall[field] ?? 'Not reported'}</dd>
          </div>)}
        </dl>
      </li>)}</ul>
    </section>)}
  </div>;
}
