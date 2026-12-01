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
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={boxRef}
        className="modal modal--run"
        role="dialog"
        aria-modal="true"
        aria-label={`Event stream for ${sessionID}`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKey}
      >
        <div className="run-modal-head">
          <p className="run-modal-label">Session event record</p>
          <button type="button" className="modal-close" onClick={onClose}>
            close
          </button>
        </div>
        <div className="modal-body">
          <EventStream sessionID={sessionID} />
        </div>
      </div>
    </div>
  );
}
