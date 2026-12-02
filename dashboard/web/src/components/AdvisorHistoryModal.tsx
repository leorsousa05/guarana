import { useEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { fmtTs } from '../lib/format.ts';
import type { Timestamp } from '../lib/format.ts';
import { META_CELL_CLASS, META_LABEL_CLASS, META_VALUE_CLASS, activityStatusColorClass } from './activity/classes.ts';

type AdvisorHistoryRow = {
  ts?: Timestamp;
  status?: string;
  callID?: string;
  childSessionID?: string;
  parentSessionID?: string;
  reason?: string;
  providerID?: string;
  modelID?: string;
  variant?: string;
};

type AdvisorHistoryState = {
  data?: { history?: AdvisorHistoryRow[] } | null;
  error?: unknown;
};

type AdvisorHistoryModalProps = {
  state: AdvisorHistoryState;
  onClose: () => void;
};

const focusables = (root: HTMLElement | null): HTMLElement[] => root
  ? [...root.querySelectorAll<HTMLElement & { disabled?: boolean }>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled)
  : [];

export function AdvisorHistoryModal({ state, onClose }: AdvisorHistoryModalProps) {
  const boxRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    (closeRef.current || boxRef.current)?.focus();
    return () => previous?.focus?.();
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables(boxRef.current);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === boxRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="fixed inset-0 bg-[rgba(30,23,16,0.42)] flex items-center justify-center z-[60]" onClick={onClose}>
      <section
        ref={boxRef}
        className="relative bg-[color:var(--aril)] border border-ink max-w-[900px] w-[min(900px,94vw)] max-h-[88vh] flex flex-col shadow-[6px_6px_0_rgba(30,23,16,0.2)] overscroll-contain [@media(max-width:375px)]:w-full [@media(max-width:375px)]:max-h-[75vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="advisor-history-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[color:var(--hairline)] pt-[0.8rem] px-4 pb-[0.65rem]">
          <h2 id="advisor-history-title" className="m-0 font-display font-semibold text-[1rem] leading-[normal] [overflow-wrap:anywhere]">Advisor history</h2>
          <button ref={closeRef} type="button" className="self-end flex-none border border-ink bg-transparent text-ink py-[0.2rem] px-[0.6rem] font-display text-[0.72rem] uppercase tracking-[0.06em] cursor-pointer [&:hover]:bg-ink [&:hover]:text-[color:var(--aril)]" onClick={onClose}>close</button>
        </header>
        <div className="max-h-[65vh] overflow-y-auto overscroll-contain px-4">
          {state.error ? <p className="text-[color:var(--guarana)]" role="alert">Unable to load Advisor history.</p> : null}
          {!state.data && !state.error ? <p className="opacity-60" role="status">Loading Advisor history…</p> : null}
          {state.data && !state.data.history?.length ? <p role="status">No Advisor calls observed.</p> : null}
          {!!state.data?.history?.length && (
            <ol className="list-none p-0 m-0">
              {state.data.history.map((row, index) => (
                <li key={row.callID || row.childSessionID || `${row.ts}-${index}`} className="border-b border-[color:var(--hairline)] py-[0.8rem]">
                  <div className="flex justify-between items-baseline gap-[0.6rem] mb-[0.55rem]">
                    <time className="text-[0.76rem]" dateTime={row.ts ? new Date(row.ts).toISOString() : undefined}>{fmtTs(row.ts)}</time>
                    <span className={`${activityStatusColorClass(row.status)} text-[0.68rem] uppercase tracking-[0.04em]`}>{row.status}</span>
                  </div>
                  <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-[0.7rem_1.1rem] m-0 text-[0.78rem] tabular-nums">
                    <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>child</dt><dd className={META_VALUE_CLASS}>{row.childSessionID || 'not reported'}</dd></div>
                    <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>Why Advisor was called</dt><dd className={META_VALUE_CLASS}>{row.reason || 'Reason not recorded'}</dd></div>
                    {row.parentSessionID && <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>parent</dt><dd className={META_VALUE_CLASS}>{row.parentSessionID}</dd></div>}
                    {row.callID && <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>call</dt><dd className={META_VALUE_CLASS}>{row.callID}</dd></div>}
                    <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>observed model</dt><dd className={META_VALUE_CLASS}>{[row.providerID, row.modelID, row.variant].filter(Boolean).join(' / ') || 'not reported'}</dd></div>
                  </dl>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    </div>
  );
}
