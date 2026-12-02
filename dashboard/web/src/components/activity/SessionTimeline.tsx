import { ActivityEvents } from './ActivityEvents.tsx';
import { eventsForSession } from './telemetryEvents.ts';
import type { TelemetryEvent } from './types.ts';

export function SessionTimeline({ sessionID, events }: { sessionID: string; events: TelemetryEvent[] | undefined }) {
  const filtered = eventsForSession(events, sessionID);
  return (
    <section className="activity-session-timeline" aria-label={`Activity timeline for ${sessionID}`}>
      <h4>Observed timeline</h4>
      <ActivityEvents data={{ events: filtered }} />
    </section>
  );
}
