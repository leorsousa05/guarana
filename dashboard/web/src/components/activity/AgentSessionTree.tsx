import type { ReactElement } from 'react';
import { RUNNING_STATUSES } from './constants.ts';
import { fmtDur, fmtTs } from '../../lib/format.ts';
import { safeAgentLabel } from './privacy.ts';
import { sessionLabel, terminalTimeLabel } from './sessionStatus.ts';
import { eventActivity, latestEventForSession } from './telemetryEvents.ts';
import type { SessionNode, TelemetryEvent } from './types.ts';
import { ACTIVITY_STATUS_TEXT_CLASS, activityStatusColorClass } from './classes.ts';

// Row-button pattern shared with the worker list and the completed-subagents modal.
export const AGENT_LIST_CLASS = 'list-none m-0 p-0 border-t border-ink';
export const AGENT_ROW_BUTTON_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-[0.22rem_0.6rem] w-full min-w-0 py-[0.65rem] px-[0.5rem] border-0 border-b border-[color:var(--hairline)] rounded-none bg-transparent text-ink text-left [font:inherit] cursor-pointer [&:hover]:bg-hover focus-visible:outline-2 focus-visible:outline-[color:var(--guarana)] focus-visible:outline-offset-2 [@media(max-width:375px)]:grid-cols-[minmax(0,1fr)]';
export const AGENT_ROW_SELECTED_CLASS = 'bg-hover';
export const AGENT_ROW_NAME_CLASS = 'min-w-0 [overflow-wrap:anywhere] text-[0.74rem] font-[650] [&_code]:font-mono [&_code]:font-normal [&_code]:text-[0.68rem] [&_code]:leading-[normal]';
export const AGENT_ROW_STATUS_CLASS = `${ACTIVITY_STATUS_TEXT_CLASS} [@media(max-width:375px)]:row-start-2`;
export const AGENT_ROW_DETAIL_CLASS = 'col-[1/-1] min-w-0 [overflow-wrap:anywhere] text-[0.68rem] opacity-75 [@media(max-width:375px)]:[grid-column:1]';

export interface AgentSessionNodeProps {
  node: SessionNode;
  ancestors?: Set<string>;
  selectedSessionID: string | null;
  observedEvents: TelemetryEvent[];
  onSelect: (sessionID: string) => void;
}

/** One selectable session row; recurses into children and stops at any cycle back to an ancestor. */
export function AgentSessionNode({ node, ancestors = new Set<string>(), selectedSessionID, observedEvents, onSelect }: AgentSessionNodeProps): ReactElement | null {
  const run = node.run;
  if (ancestors.has(run.sessionID)) return null;
  const nextAncestors = new Set(ancestors).add(run.sessionID);
  const active = RUNNING_STATUSES.has(run.status);
  const latest = latestEventForSession(observedEvents, run.sessionID);
  const label = safeAgentLabel(run.agent);
  const selected = selectedSessionID === run.sessionID;
  return <li className="min-w-0">
    <button
      type="button"
      className={`${AGENT_ROW_BUTTON_CLASS}${selected ? ` ${AGENT_ROW_SELECTED_CLASS}` : ''}`}
      aria-pressed={selected}
      onClick={() => onSelect(run.sessionID)}
    >
      <span className={AGENT_ROW_NAME_CLASS}>{label || (run.parentSessionID ? 'Subagent' : 'Session')} · <code>{run.sessionID}</code></span>
      <span className={`${activityStatusColorClass(active ? 'running' : sessionLabel(run.status))} ${AGENT_ROW_STATUS_CLASS}`}>{sessionLabel(run.status)}</span>
      <span className={AGENT_ROW_DETAIL_CLASS}>{eventActivity(latest, run)}</span>
      <span className={AGENT_ROW_DETAIL_CLASS}>Started · {fmtTs(run.start)} · elapsed {fmtDur(run.durationMs)}</span>
      <span className={AGENT_ROW_DETAIL_CLASS}>{active ? `Last observed · ${fmtTs(run.end)}` : terminalTimeLabel(run)}</span>
    </button>
    {node.children.length > 0 && <ul className="list-none m-0 p-0 ml-[0.55rem] border-l border-[color:var(--hairline)]">{node.children.map((child) => (
      <AgentSessionNode
        key={child.run.sessionID}
        node={child}
        ancestors={nextAncestors}
        selectedSessionID={selectedSessionID}
        observedEvents={observedEvents}
        onSelect={onSelect}
      />
    ))}</ul>}
  </li>;
}
