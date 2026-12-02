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

// Keyed by a Map, not a plain object, so unknown telemetry types cannot hit Object.prototype.
const KIND_CLASS_BY_TYPE = new Map<string, string>([
  ['tool', 'text-[color:var(--leaf)]'],
  ['tokens', 'text-[color:var(--amber)]'],
  ['session', 'text-ink'],
  ['todo', 'text-ink opacity-70'],
]);

export function EventStream({ sessionID }: EventStreamProps) {
  const { data } = usePoll<TelemetryEventsResponse>(`/api/telemetry/events?session=${encodeURIComponent(sessionID)}`);
  if (!data) return <p className="opacity-60" role="status">loading events…</p>;
  return (
    <div>
      {/* Margin-top matches the run modal's sub-title spacing, which used to come from the legacy .events scope. */}
      <h3 className="font-display text-[0.9rem] font-medium mt-[0.8rem] mb-[0.4rem]">event stream — {sessionID}</h3>
      <ul className="list-none m-0 pl-0 border-t border-[color:var(--hairline)]">
        {data.events.map((ev, i) => (
          <li key={i} className="flex gap-[0.75rem] py-[0.2rem] border-b border-[color:var(--hairline)] text-[0.85rem]">
            <span className="flex-none opacity-60">{fmtTime(ev.ts)}</span>
            <span className={`flex-none font-semibold ${KIND_CLASS_BY_TYPE.get(ev.type) ?? ''}`}>{TICKER_KIND[ev.type] || ev.type}</span>
            <span className="[overflow-wrap:anywhere]">
              {ev.tool && <>{ev.tool} </>}
              {ev.status && <Stamp word={ev.status} />}
              {ev.ok === false && <Stamp word="fail" />}
              {ev.error && <span className="text-[color:var(--guarana)]"> ({ev.error}) </span>}
              {typeof ev.tokens === 'number' && <> tokens={ev.tokens}</>}
              {typeof ev.count === 'number' && <> count={ev.count}</>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
