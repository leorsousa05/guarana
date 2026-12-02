import { useEffect, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';
import {
  AGENT_LIST_CLASS,
  AGENT_ROW_BUTTON_CLASS,
  AGENT_ROW_DETAIL_CLASS,
  AGENT_ROW_NAME_CLASS,
  AGENT_ROW_SELECTED_CLASS,
  AGENT_ROW_STATUS_CLASS,
} from './activity/AgentSessionTree.tsx';
import { activityStatusColorClass } from './activity/classes.ts';

export interface CompletedSubagentRow {
  sessionID: string;
  agent: string;
  status: string;
  activity: string;
  started: string;
  elapsed: string;
  terminalTime: string;
  selected?: boolean;
}

export interface CompletedSubagentsModalProps {
  rows: CompletedSubagentRow[] | null | undefined;
  totalCount: number;
  triggerRef?: RefObject<HTMLElement | null>;
  onSelectSession: (sessionID: string) => void;
  onClose: () => void;
}

const focusables = (root: HTMLElement | null): HTMLElement[] => root
  ? [...root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !('disabled' in el && el.disabled))
  : [];

const useFocusLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function restoreFocus(trigger: HTMLElement | null | undefined) {
  if (!trigger) return;
  requestAnimationFrame(() => {
    if (trigger.isConnected) trigger.focus();
  });
}

export function CompletedSubagentsModal({ rows, totalCount, triggerRef, onSelectSession, onClose }: CompletedSubagentsModalProps) {
  const boxRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const recentRows = (Array.isArray(rows) ? rows : []).slice(0, 20);

  useFocusLayoutEffect(() => {
    (closeRef.current || boxRef.current)?.focus();
  }, []);

  const close = () => {
    const trigger = triggerRef?.current;
    onClose();
    restoreFocus(trigger);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables(boxRef.current);
    if (!items.length) {
      event.preventDefault();
      boxRef.current?.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || !boxRef.current?.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !boxRef.current?.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  };

  return <div className="fixed inset-0 bg-[rgba(30,23,16,0.42)] flex items-center justify-center z-[60]" onClick={(event) => {
    if (event.target === event.currentTarget) close();
  }}>
    <section
      id="completed-subagents-dialog"
      ref={boxRef}
      className="relative flex flex-col bg-[color:var(--aril)] border border-ink max-w-[760px] w-[min(760px,94vw)] max-h-[88vh] shadow-[6px_6px_0_rgba(30,23,16,0.2)] overscroll-contain [@media(max-width:375px)]:w-full [@media(max-width:375px)]:max-h-[75vh]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="completed-subagents-title"
      aria-describedby="completed-subagents-description"
      tabIndex={-1}
      onKeyDown={onKeyDown}
    >
      <header className="flex items-start justify-between gap-4 border-b border-[color:var(--hairline)] pt-[0.8rem] px-4 pb-[0.65rem]">
        <div>
          <h2 id="completed-subagents-title" className="m-0 font-display font-semibold text-[1rem] leading-[normal] [overflow-wrap:anywhere]">Completed subagent history</h2>
          <p id="completed-subagents-description" className="mt-[0.25rem] mb-0 text-[0.72rem] opacity-75">{totalCount} completed or terminal subagents, newest observed first.</p>
        </div>
        <button ref={closeRef} type="button" className="self-end flex-none border border-ink bg-transparent text-ink py-[0.2rem] px-[0.6rem] font-display text-[0.72rem] uppercase tracking-[0.06em] cursor-pointer [&:hover]:bg-ink [&:hover]:text-[color:var(--aril)]" onClick={close}>close</button>
      </header>
      <div className="flex-1 min-h-0 max-h-none overflow-y-auto overscroll-contain pt-[0.8rem] px-4 pb-4">
        {totalCount > recentRows.length && <p className="mt-[0.2rem] mb-[0.45rem] text-[0.68rem] opacity-75">Showing the 20 most recently observed.</p>}
        {!recentRows.length && <p role="status">No completed subagents observed.</p>}
        {!!recentRows.length && <ul className={AGENT_LIST_CLASS} aria-label="Completed subagents">
          {recentRows.map((row) => <li key={row.sessionID} className="min-w-0">
            <button
              type="button"
              className={`${AGENT_ROW_BUTTON_CLASS}${row.selected ? ` ${AGENT_ROW_SELECTED_CLASS}` : ''}`}
              aria-pressed={row.selected}
              onClick={() => {
                onSelectSession(row.sessionID);
                close();
              }}
            >
              <span className={AGENT_ROW_NAME_CLASS}>{row.agent} · <code>{row.sessionID}</code></span>
              <span className={`${activityStatusColorClass(row.status)} ${AGENT_ROW_STATUS_CLASS}`}>{row.status}</span>
              <span className={AGENT_ROW_DETAIL_CLASS}>{row.activity}</span>
              <span className={AGENT_ROW_DETAIL_CLASS}>Started · {row.started} · elapsed {row.elapsed}</span>
              <span className={AGENT_ROW_DETAIL_CLASS}>{row.terminalTime}</span>
            </button>
          </li>)}
        </ul>}
      </div>
    </section>
  </div>;
}
