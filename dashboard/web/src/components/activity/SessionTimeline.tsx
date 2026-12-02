import { ActivityEvents } from './ActivityEvents.tsx';
import { eventsForSession } from './telemetryEvents.ts';
import type { TelemetryEvent } from './types.ts';

// Shared with the OpenCode worker detail, which renders the same observed-timeline block.
export const TIMELINE_SECTION_CLASS = 'min-w-0';
export const TIMELINE_HEADING_CLASS = 'mt-[0.75rem] mb-[0.25rem] font-display font-[650] text-[0.76rem] leading-[normal]';

export function SessionTimeline({ sessionID, events }: { sessionID: string; events: TelemetryEvent[] | undefined }) {
  const filtered = eventsForSession(events, sessionID);
  return (
    <section className={TIMELINE_SECTION_CLASS} aria-label={`Activity timeline for ${sessionID}`}>
      <h4 className={TIMELINE_HEADING_CLASS}>Observed timeline</h4>
      <ActivityEvents data={{ events: filtered }} />
    </section>
  );
}
