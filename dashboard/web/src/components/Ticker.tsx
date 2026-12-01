import { useMemo } from 'react';

export const TICKER_KIND: Record<string, string> = {
  tool: '›tool',
  tokens: '›tokens',
  session: '›session',
  todo: '›todo',
};

export interface TickerEvent {
  type?: string;
  ts?: number;
  sessionID?: string;
  tool?: string;
  status?: string;
  ok?: boolean;
  error?: string;
  tokens?: number;
  count?: number;
}

const KIND_COLOR: Record<string, string> = {
  session: 'text-ink',
  tool: 'text-healthy',
  tokens: 'text-warning',
  todo: 'text-ink opacity-70',
};

export function tickerLine(ev: TickerEvent): string {
  const parts: string[] = [];
  if (ev.sessionID) parts.push(ev.sessionID);
  if (ev.tool) parts.push(ev.tool);
  if (ev.status) parts.push(ev.status);
  if (ev.ok === false) parts.push('FAILED');
  if (ev.error) parts.push(`(${ev.error})`);
  if (typeof ev.tokens === 'number') parts.push(`tokens=${ev.tokens}`);
  if (typeof ev.count === 'number') parts.push(`count=${ev.count}`);
  return parts.join(' ');
}

export function Ticker({ events }: { events: TickerEvent[] }) {
  const items = useMemo(
    () => [...events].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0)).slice(-40),
    [events]
  );
  if (items.length === 0) return null;
  const tape = items.map((ev, i) => {
    const isErr = ev.ok === false || ev.status === 'error';
    const kindColor = isErr ? 'text-critical' : (ev.type !== undefined && KIND_COLOR[ev.type]) || '';
    return (
      <span key={i} className={`px-4 border-r border-rule text-[0.8rem] ${isErr ? 'text-critical' : ''}`}>
        <b className={kindColor}>{(ev.type !== undefined && TICKER_KIND[ev.type]) || `›${ev.type}`}</b> {tickerLine(ev)}
      </span>
    );
  });
  return (
    <div className="fixed bottom-0 left-0 right-0 border-t border-b border-ink overflow-hidden whitespace-nowrap z-30" role="region" aria-label="Live telemetry ticker">
      <div className="inline-block py-[0.3rem] animate-ticker-scroll motion-reduce:animate-none">
        {tape}
        <span aria-hidden="true">{tape}</span>
      </div>
    </div>
  );
}
