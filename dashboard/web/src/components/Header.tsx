import type { ReactNode } from 'react';
import { fmtAge } from '../lib/format.ts';

const LIVE_WINDOW_MS = 15000;

interface HeaderProps {
  lastEventTs: number | null;
  tickerTick: number;
  projectSelector: ReactNode;
}

const PILL = 'inline-flex items-center border bg-paper px-[0.5rem] py-[0.28rem] text-[0.68rem] leading-[1.35] uppercase tracking-[0.04em]';

export function Header({ lastEventTs, tickerTick, projectSelector }: HeaderProps) {
  // tickerTick forces re-render so the "age" text stays fresh
  void tickerTick;
  const live = lastEventTs != null && Date.now() - lastEventTs < LIVE_WINDOW_MS;
  return (
    <header className="mb-[1rem] flex flex-wrap items-end justify-between gap-[0.75rem_1.5rem] border-b border-rule pt-[0.2rem] pb-[0.85rem] min-[761px]:[main.app-main:has(#agent-memory-title)>&]:mb-[0.4rem] min-[761px]:[main.app-main:has(#agent-memory-title)>&]:pb-[0.45rem]">
      <div className="min-w-0">
        <p className="m-0 mb-[0.1rem] font-mono text-[0.62rem] leading-[normal] font-semibold tracking-[0.1em] uppercase text-critical">Current workspace</p>
        <h1 className="m-0 font-display text-[clamp(1.05rem,1.6vw,1.3rem)] leading-[1.15] font-[650] tracking-[-0.035em]">
          Project workspace
        </h1>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-[0.4rem_0.55rem] [@media(max-width:560px)]:w-full [@media(max-width:560px)]:justify-start">
        {projectSelector}
        <span className={`${PILL} ${live ? 'border-healthy text-healthy' : 'border-rule text-ink'}`}>
          last event {fmtAge(lastEventTs)}
        </span>
        <span className={`${PILL} border-rule text-ink`}>port {location.port || '(default)'}</span>
      </div>
    </header>
  );
}
