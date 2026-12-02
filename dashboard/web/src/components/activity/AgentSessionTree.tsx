import type { ReactElement } from 'react';
import { RUNNING_STATUSES } from './constants.ts';
import { fmtDur, fmtTs } from '../../lib/format.ts';
import { safeAgentLabel } from './privacy.ts';
import { sessionLabel, terminalTimeLabel } from './sessionStatus.ts';
import { eventActivity, latestEventForSession } from './telemetryEvents.ts';
import type { SessionNode, TelemetryEvent } from './types.ts';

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
  return <li className="activity-agent-node">
    <button
      type="button"
      className={`activity-agent-button${selectedSessionID === run.sessionID ? ' activity-agent-button--selected' : ''}`}
      aria-pressed={selectedSessionID === run.sessionID}
      onClick={() => onSelect(run.sessionID)}
    >
      <span className="activity-agent-name">{label || (run.parentSessionID ? 'Subagent' : 'Session')} · <code>{run.sessionID}</code></span>
      <span className={`activity-status activity-status--${active ? 'running' : sessionLabel(run.status)}`}>{sessionLabel(run.status)}</span>
      <span className="activity-agent-activity">{eventActivity(latest, run)}</span>
      <span className="activity-agent-time">Started · {fmtTs(run.start)} · elapsed {fmtDur(run.durationMs)}</span>
      <span className="activity-agent-time">{active ? `Last observed · ${fmtTs(run.end)}` : terminalTimeLabel(run)}</span>
    </button>
    {node.children.length > 0 && <ul>{node.children.map((child) => (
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
