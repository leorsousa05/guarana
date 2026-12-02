import { ActivityEvents } from './ActivityEvents.tsx';
import { eventsForSession } from './telemetryEvents.ts';
import type { TelemetryEvent } from './types.ts';
import { TIMELINE_HEADING_CLASS, TIMELINE_SECTION_CLASS } from './classes.ts';

export function SessionTimeline({ sessionID, events }: { sessionID: string; events: TelemetryEvent[] | undefined }) {
  const filtered = eventsForSession(events, sessionID);
  return (
    <section className={TIMELINE_SECTION_CLASS} aria-label={`Activity timeline for ${sessionID}`}>
      <h4 className={TIMELINE_HEADING_CLASS}>Observed timeline</h4>
      <ActivityEvents data={{ events: filtered }} />
    </section>
  );
}
