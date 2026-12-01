import { usePoll } from '../hooks/usePoll.ts';
import { fmtTime } from '../lib/format.ts';
import { Stamp } from './common.tsx';
import { TICKER_KIND, type TickerEvent } from './Ticker.tsx';

// Ticker events always carry a kind; TICKER_KIND is indexed by it.
type StreamEvent = TickerEvent & { type: string };

interface TelemetryEventsResponse {
  events: StreamEvent[];
}

interface EventStreamProps {
  sessionID: string;
}

export function EventStream({ sessionID }: EventStreamProps) {
  const { data } = usePoll<TelemetryEventsResponse>(`/api/telemetry/events?session=${encodeURIComponent(sessionID)}`);
  if (!data) return <p className="loading" role="status">loading events…</p>;
  return (
    <div className="events">
      <h3 className="sub-title">event stream — {sessionID}</h3>
      <ul>
        {data.events.map((ev, i) => (
          <li key={i}>
            <span className="ev-ts">{fmtTime(ev.ts)}</span>
            <span className={`ev-kind ev-kind--${ev.type}`}>{TICKER_KIND[ev.type] || ev.type}</span>
            <span className="ev-body">
              {ev.tool && <>{ev.tool} </>}
              {ev.status && <Stamp word={ev.status} />}
              {ev.ok === false && <Stamp word="fail" />}
              {ev.error && <span className="err"> ({ev.error}) </span>}
              {typeof ev.tokens === 'number' && <> tokens={ev.tokens}</>}
              {typeof ev.count === 'number' && <> count={ev.count}</>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
