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
    const box = boxRef.current;
    ((box?.querySelector('.modal-close') as HTMLElement | null) || box)?.focus();
  }, []);

  useFocusLayoutEffect(() => {
    const previous = displayedDocumentRef.current;
    if (previous.title !== title || previous.text !== text || previous.path !== path) {
      ((boxRef.current?.querySelector('.modal-close') as HTMLElement | null) || boxRef.current)?.focus();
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
    <div className="modal-backdrop" onClick={handleClose}>
      <div
        ref={boxRef}
        className="modal modal--specs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="specs-modal-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <header className="specs-modal-head">
          <h2 id="specs-modal-title">{title}</h2>
          <button type="button" className="modal-close" onClick={handleClose}>close</button>
        </header>
        <div className="modal-body specs-modal-body">
          {error ? <ErrorBanner text={`Unable to load document: ${error}`} /> : null}
          {content === null && !error ? <p className="loading" role="status">loading document…</p> : null}
          {content !== null ? <Markdown text={content} onOpenFile={onOpenFile} canOpen={canOpen} /> : null}
        </div>
      </div>
    </div>
  );
}
