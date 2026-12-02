import { useState } from 'react';
import { usePoll } from '../../hooks/usePoll.ts';
import type { PollState } from '../../hooks/usePoll.ts';
import { fmtDur, fmtTs } from '../../lib/format.ts';
import { Stamp } from '../common.tsx';
import { eventActivity, eventsForSession, latestEventForSession } from './telemetryEvents.ts';
import { safeAgentLabel } from './privacy.ts';
import { sessionLabel, terminalTimeLabel } from './sessionStatus.ts';
import { SessionMemoryHistory } from './SessionMemoryHistory.tsx';
import { SessionTimeline } from './SessionTimeline.tsx';
import type { EventsPayload, TelemetryRun } from './types.ts';

export function SessionDetail({ run }: { run: TelemetryRun }) {
  const [showMemory, setShowMemory] = useState(false);
  const eventState = usePoll(`/api/telemetry/events?session=${encodeURIComponent(run.sessionID)}&limit=100`, 5000) as PollState<EventsPayload>;
  const sessionEvents = eventsForSession(eventState.data?.events, run.sessionID);
  const latest = sessionEvents.length ? latestEventForSession(sessionEvents, run.sessionID) : null;

  return (
    <section className="activity-session-detail" aria-labelledby="activity-detail-title">
      <header className="activity-area-head">
        <h3 id="activity-detail-title">Selected session</h3>
        <Stamp word={run ? sessionLabel(run.status) : 'waiting'} />
      </header>
      <p className="activity-session-id"><code>{run.sessionID}</code></p>
      <p className="activity-observed-at">{terminalTimeLabel(run)}</p>
      <dl className="activity-meta-grid activity-detail-meta">
        <div><dt>agent</dt><dd>{safeAgentLabel(run.agent) || (run.parentSessionID ? 'Subagent' : 'Session')}</dd></div>
        <div><dt>started</dt><dd>{fmtTs(run.start)}</dd></div>
        <div><dt>elapsed</dt><dd>{fmtDur(run.durationMs)}</dd></div>
        <div><dt>tool calls</dt><dd>{run.toolCalls || 0}</dd></div>
      </dl>
      <p className="activity-current-observation"><strong>Latest observed activity</strong><span>{eventActivity(latest, run)}</span></p>
      {eventState.error && <p className="activity-error" role="alert">Unable to load this session&rsquo;s activity.</p>}
      {!eventState.data && !eventState.error && <p className="loading" role="status">Loading session activity…</p>}
      {eventState.data && <SessionTimeline sessionID={run.sessionID} events={eventState.data.events} />}
      <button type="button" className="activity-history-button" aria-expanded={showMemory} aria-controls="selected-memory-history" onClick={() => setShowMemory((shown) => !shown)}>
        {showMemory ? 'Hide injected memory history' : 'Injected memory history'}
      </button>
      <SessionMemoryHistory sessionID={run.sessionID} open={showMemory} />
    </section>
  );
}
