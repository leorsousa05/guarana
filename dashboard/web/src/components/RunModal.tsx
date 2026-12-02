import { useEffect, useRef, type KeyboardEvent } from 'react';
import { EventStream } from './EventStream.tsx';

interface RunModalProps {
  sessionID: string;
  onClose: () => void;
  trigger: HTMLElement | null;
}

const modalFocusables = (root: HTMLElement | null): HTMLElement[] =>
  root
    ? [...root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !(el as HTMLButtonElement).disabled
      )
    : [];

export function RunModal({ sessionID, onClose, trigger }: RunModalProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = boxRef.current;
    if (box) {
      const els = modalFocusables(box);
      (els[0] || box).focus();
    }
  }, []);
  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Tab') {
      const box = boxRef.current;
      if (!box) return;
      const els = modalFocusables(box);
      if (els.length === 0) {
        e.preventDefault();
        return;
      }
      const first = els[0];
      const last = els[els.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(30,23,16,0.42)]" onClick={onClose}>
      <div
        ref={boxRef}
        className="relative flex flex-col w-[min(760px,94vw)]! max-w-[760px]! max-h-[88vh]! overscroll-contain bg-[color:var(--aril)] border border-ink shadow-[6px_6px_0_rgba(30,23,16,0.2)]"
        role="dialog"
        aria-modal="true"
        aria-label={`Event stream for ${sessionID}`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKey}
      >
        <div className="flex items-center justify-between gap-[0.75rem] border-b border-ink px-4 py-[0.55rem]">
          <p className="m-0 text-ink font-display font-medium text-[0.66rem] leading-[normal] tracking-[0.1em] uppercase opacity-[0.68]">Session event record</p>
          <button type="button" className="mx-3 self-end border border-ink bg-transparent px-[0.6rem] py-[0.2rem] font-display text-[0.72rem] uppercase tracking-[0.06em] text-ink cursor-pointer hover:bg-ink hover:text-[color:var(--aril)]" onClick={onClose}>
            close
          </button>
        </div>
        <div className="min-h-0! max-h-[72vh]! overflow-y-auto overscroll-contain px-4 pb-4!">
          <EventStream sessionID={sessionID} />
        </div>
      </div>
    </div>
  );
}
