import type { PollState } from '../../hooks/usePoll.ts';
import { ActivityEvents } from './ActivityEvents.tsx';
import type { EventsPayload } from './types.ts';

export function RecentActivity({ state }: { state: PollState<EventsPayload> }) {
  return (
    <section className="activity-ledger activity-recent" aria-label="Recent activity">
      <h2 className="section-title">Recent activity</h2>
      {state.error && <p className="activity-error" role="alert">Unable to load telemetry events.</p>}
      {!state.data && !state.error && <p className="loading" role="status">Loading live telemetry…</p>}
      {state.data && <ActivityEvents data={state.data} />}
    </section>
  );
}
