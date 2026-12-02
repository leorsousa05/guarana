import type { PollState } from '../../hooks/usePoll.ts';
import { ActivityEvents } from './ActivityEvents.tsx';
import type { EventsPayload } from './types.ts';

export function RecentActivity({ state }: { state: PollState<EventsPayload> }) {
  return (
    <section className="min-w-0 border-t border-[color:var(--hairline)] pt-[0.8rem]" aria-label="Recent activity">
      <h2 className="font-display text-[1.05rem] font-bold uppercase tracking-[0.06em] mt-0 mb-[0.8rem] border-b border-[color:var(--hairline)] pb-[0.3rem]">Recent activity</h2>
      {state.error && <p className="text-[color:var(--guarana)]" role="alert">Unable to load telemetry events.</p>}
      {!state.data && !state.error && <p className="opacity-60" role="status">Loading live telemetry…</p>}
      {state.data && <ActivityEvents data={state.data} />}
    </section>
  );
}
