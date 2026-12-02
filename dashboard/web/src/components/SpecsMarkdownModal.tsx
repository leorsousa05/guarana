import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { ErrorBanner } from './common.tsx';
import { Markdown } from '../lib/markdown.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';

type FocusableElement = HTMLElement & { disabled?: boolean };

interface SpecsDocumentIdentity {
  title: string;
  text?: string | null;
  path?: string | null;
}

interface SpecsMarkdownModalProps extends SpecsDocumentIdentity {
  onClose: () => void;
  onOpenFile?: (path: string) => void;
  canOpen?: (path: string) => boolean;
}

const focusables = (root: HTMLElement | null): FocusableElement[] =>
  root
    ? [...root.querySelectorAll<FocusableElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled)
    : [];

const useFocusLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const MODAL_BACKDROP_CLASS = 'fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(30,23,16,0.42)]';
const SPECS_MODAL_CLASS =
  'relative flex flex-col w-[min(900px,94vw)] max-w-[900px] max-h-[88vh] overscroll-contain bg-[color:var(--aril)] border border-ink shadow-[6px_6px_0_rgba(30,23,16,0.2)] [@media(max-width:375px)]:w-full [@media(max-width:375px)]:max-h-[75vh]';
const SPECS_MODAL_HEAD_CLASS = 'flex items-start justify-between gap-4 border-b border-[color:var(--hairline)] pt-[0.8rem] px-4 pb-[0.65rem]';
const SPECS_MODAL_TITLE_CLASS = 'm-0 font-display font-semibold text-[1rem] leading-[normal] [overflow-wrap:anywhere]';
const MODAL_CLOSE_CLASS =
  'm-0 flex-none self-end border border-ink bg-transparent px-[0.6rem] py-[0.2rem] font-display text-[0.72rem] uppercase tracking-[0.06em] text-ink cursor-pointer hover:bg-ink hover:text-[color:var(--aril)]';
const SPECS_MODAL_BODY_CLASS = 'flex-1 min-h-0 max-h-none overflow-y-auto overscroll-contain pt-[0.8rem] px-4 pb-4';

type ScheduleFocusRestore = (
  opener?: HTMLElement | null,
  schedule?: (callback: () => void) => void,
) => void;

// Typed through the const annotation so the default callback is contextually typed.
export const scheduleFocusRestore: ScheduleFocusRestore = (opener, schedule = (callback) => requestAnimationFrame(callback)) => {
  schedule(() => {
    if (opener?.isConnected) opener.focus?.();
  });
};

export function SpecsMarkdownModal({ title, text, path, onClose, onOpenFile, canOpen }: SpecsMarkdownModalProps) {
  const projectFetch = useProjectFetch();
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const originalTriggerRef = useRef(null) as MutableRefObject<HTMLElement | null>;
  const originalTriggerCapturedRef = useRef(false);
  const displayedDocumentRef = useRef<SpecsDocumentIdentity>({ title, text, path });
  const [content, setContent] = useState<string | null>(text ?? null);
  const [error, setError] = useState<string | null>(null);

  useFocusLayoutEffect(() => {
    if (!originalTriggerCapturedRef.current) {
      originalTriggerRef.current = document.activeElement as HTMLElement | null;
      originalTriggerCapturedRef.current = true;
    }
    (closeRef.current || boxRef.current)?.focus();
  }, []);

  useFocusLayoutEffect(() => {
    const previous = displayedDocumentRef.current;
    if (previous.title !== title || previous.text !== text || previous.path !== path) {
      (closeRef.current || boxRef.current)?.focus();
    }
    displayedDocumentRef.current = { title, text, path };
  }, [title, text, path]);

  useEffect(() => {
    if (text != null) {
      setContent(text);
      setError(null);
      return undefined;
    }
    if (!path) return undefined;
    let cancelled = false;
    setContent(null);
    setError(null);
    projectFetch(`/api/specs/file?path=${encodeURIComponent(path)}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        const markdown = await response.text();
        if (!cancelled) setContent(markdown);
      })
      .catch((cause) => {
        if (!cancelled) setError(String(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [path, text, projectFetch]);

  const handleClose = () => {
    const opener = originalTriggerRef.current;
    onClose();
    scheduleFocusRestore(opener);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleClose();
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
    <div className={MODAL_BACKDROP_CLASS} onClick={handleClose}>
      <div
        ref={boxRef}
        className={SPECS_MODAL_CLASS}
        role="dialog"
        aria-modal="true"
        aria-labelledby="specs-modal-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <header className={SPECS_MODAL_HEAD_CLASS}>
          <h2 id="specs-modal-title" className={SPECS_MODAL_TITLE_CLASS}>{title}</h2>
          <button ref={closeRef} type="button" className={MODAL_CLOSE_CLASS} onClick={handleClose}>close</button>
        </header>
        <div className={SPECS_MODAL_BODY_CLASS}>
          {error ? <ErrorBanner text={`Unable to load document: ${error}`} /> : null}
          {content === null && !error ? <p className="opacity-60" role="status">loading document…</p> : null}
          {content !== null ? <Markdown text={content} onOpenFile={onOpenFile} canOpen={canOpen} /> : null}
        </div>
      </div>
    </div>
  );
}
