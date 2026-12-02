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

// Detail-panel primitives shared with AdvisorPanel, OpenCodeWorkerDetail, and the advisor history modal.
export const AREA_HEAD_CLASS = 'flex items-center justify-between gap-[0.6rem] mb-[0.65rem]';
export const AREA_TITLE_CLASS = 'm-0 font-display font-bold text-[0.9rem] leading-[normal] uppercase tracking-[0.045em]';
export const META_GRID_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0.7rem_1.1rem] m-0 text-[0.78rem] tabular-nums';
export const META_CELL_CLASS = 'min-w-0';
export const META_LABEL_CLASS = 'mb-[0.12rem] text-ink opacity-[0.65] uppercase tracking-[0.045em] text-[0.65rem]';
export const META_VALUE_CLASS = 'm-0 [overflow-wrap:anywhere]';
export const HISTORY_BUTTON_CLASS = 'mt-[0.4rem] border border-ink bg-transparent text-ink py-[0.35rem] px-[0.65rem] [font:inherit] cursor-pointer [&:hover]:bg-hover';

export function SessionDetail({ run }: { run: TelemetryRun }) {
  const [showMemory, setShowMemory] = useState(false);
  const eventState = usePoll(`/api/telemetry/events?session=${encodeURIComponent(run.sessionID)}&limit=100`, 5000) as PollState<EventsPayload>;
  const sessionEvents = eventsForSession(eventState.data?.events, run.sessionID);
  const latest = sessionEvents.length ? latestEventForSession(sessionEvents, run.sessionID) : null;

  return (
    <section className="min-w-0 border-t border-[color:var(--hairline)] pt-[0.9rem]" aria-labelledby="activity-detail-title">
      <header className={AREA_HEAD_CLASS}>
        <h3 id="activity-detail-title" className={AREA_TITLE_CLASS}>Selected session</h3>
        <Stamp word={run ? sessionLabel(run.status) : 'waiting'} />
      </header>
      <p className="m-0 mb-[0.2rem] font-mono font-medium text-[clamp(1.08rem,2.3vw,1.65rem)] leading-[1.35] [overflow-wrap:anywhere]"><code className="[font:inherit]">{run.sessionID}</code></p>
      <p className="m-0 mb-[1.1rem] text-[0.72rem] opacity-75 tabular-nums">{terminalTimeLabel(run)}</p>
      <dl className={META_GRID_CLASS}>
        <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>agent</dt><dd className={META_VALUE_CLASS}>{safeAgentLabel(run.agent) || (run.parentSessionID ? 'Subagent' : 'Session')}</dd></div>
        <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>started</dt><dd className={META_VALUE_CLASS}>{fmtTs(run.start)}</dd></div>
        <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>elapsed</dt><dd className={META_VALUE_CLASS}>{fmtDur(run.durationMs)}</dd></div>
        <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>tool calls</dt><dd className={META_VALUE_CLASS}>{run.toolCalls || 0}</dd></div>
      </dl>
      <p className="flex flex-wrap justify-between gap-[0.4rem] border-y border-[color:var(--hairline)] py-[0.6rem] text-[0.74rem]"><strong className="text-[color:var(--guarana)]">Latest observed activity</strong><span>{eventActivity(latest, run)}</span></p>
      {eventState.error && <p className="text-[color:var(--guarana)]" role="alert">Unable to load this session&rsquo;s activity.</p>}
      {!eventState.data && !eventState.error && <p className="opacity-60" role="status">Loading session activity…</p>}
      {eventState.data && <SessionTimeline sessionID={run.sessionID} events={eventState.data.events} />}
      <button type="button" className={HISTORY_BUTTON_CLASS} aria-expanded={showMemory} aria-controls="selected-memory-history" onClick={() => setShowMemory((shown) => !shown)}>
        {showMemory ? 'Hide injected memory history' : 'Injected memory history'}
      </button>
      <SessionMemoryHistory sessionID={run.sessionID} open={showMemory} />
    </section>
  );
}
