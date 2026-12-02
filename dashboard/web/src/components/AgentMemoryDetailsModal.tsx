import { useEffect, useRef } from 'react';

type SessionRun = { sessionID?: string; parentSessionID?: string; status: string; start: number; end?: number | null };
type MemoryRecord = { type?: string; scope?: string; ts?: number; tags?: string[]; intent?: string; summary?: string };
type AgentSessionNode = { kind: 'session'; run: SessionRun };
type AgentMemoryNode = { kind: 'memory'; node: MemoryRecord; injected?: boolean };
export type AgentDetailsNode = AgentSessionNode | AgentMemoryNode;

export interface AgentMemoryDetailsModalProps {
  node: AgentDetailsNode | null;
  onClose: () => void;
  openerRef: { current: HTMLElement | null };
}

const MEMORY_TEXT_FIELDS = ['intent', 'summary'] as const;

const DETAIL_TERM_CLASS = 'text-[color:var(--am-muted)]';
const DETAIL_VALUE_CLASS = 'min-w-0 m-0 [overflow-wrap:anywhere]';
const DETAIL_LIST_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0.4rem_1rem] font-mono text-[0.75rem] leading-[1.5]';
const KICKER_CLASS = 'text-[color:var(--am-amber-text)] font-mono text-[0.58rem] leading-[normal] tracking-[0.09em]';
const INSPECTOR_TYPE_CLASS = 'text-[color:var(--am-green)] font-mono text-[0.72rem] leading-[normal]';

const timestamp = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? new Date(value).toLocaleString() : 'Unavailable';
const status = (value: string) => ['busy', 'running', 'created', 'idle', 'retry', 'error', 'failed', 'cancelled', 'completed', 'compacted'].includes(value) ? value : 'Unavailable';

export function AgentMemoryDetailsModal({ node, onClose, openerRef }: AgentMemoryDetailsModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current!;
      const items = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (!items.length) { event.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      openerRef.current?.focus();
    };
  }, [onClose, openerRef]);
  if (!node) return null;
  const title = node.kind === 'session' ? 'Observed session details' : 'Memory details';
  return <div className="fixed inset-0 z-[1000] grid place-items-center p-4 bg-[rgba(9,15,11,0.76)]" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="w-[min(38rem,100%)] max-h-[min(85dvh,48rem)] overflow-auto p-[1.1rem] text-[color:var(--am-text)] bg-[color:var(--am-panel)] border border-[color:var(--am-modal-line)] shadow-[0_1.5rem_5rem_rgba(0,0,0,0.45)]" role="dialog" aria-modal="true" aria-labelledby="agent-details-title" ref={dialogRef}>
      <header className="flex items-start justify-between gap-4 border-b border-[color:var(--am-line)] pb-[0.75rem]"><div><span className={KICKER_CLASS}>OBSERVED DETAILS</span><h2 id="agent-details-title" className="mt-[0.25rem] mb-0 text-[1.1rem]">{title}</h2></div>
        <button ref={closeRef} type="button" className="w-[2.5rem] h-[2.5rem] text-[color:var(--am-text)] bg-[color:var(--am-panel-alt)] border border-[color:var(--am-modal-line)] text-[1.3rem] cursor-pointer focus-visible:outline-3 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-2" aria-label="Close details" onClick={onClose}>×</button></header>
      {node.kind === 'session' ? <>
        <p className={INSPECTOR_TYPE_CLASS}>{node.run.parentSessionID ? 'Child session' : 'Agent session'}</p>
        <dl className={DETAIL_LIST_CLASS}><dt className={DETAIL_TERM_CLASS}>Observed status</dt><dd className={DETAIL_VALUE_CLASS}>{status(node.run.status)}</dd><dt className={DETAIL_TERM_CLASS}>Started</dt><dd className={DETAIL_VALUE_CLASS}>{timestamp(node.run.start)}</dd><dt className={DETAIL_TERM_CLASS}>Last observed</dt><dd className={DETAIL_VALUE_CLASS}>{timestamp(node.run.end ?? node.run.start)}</dd></dl>
      </> : <>
        <p className={INSPECTOR_TYPE_CLASS}>{node.node.type || 'Memory'} · {node.node.scope || 'project'} · {node.injected ? 'Injected' : 'Stored in graph'}</p>
        <dl className={DETAIL_LIST_CLASS}><dt className={DETAIL_TERM_CLASS}>Created</dt><dd className={DETAIL_VALUE_CLASS}>{timestamp(node.node.ts)}</dd><dt className={DETAIL_TERM_CLASS}>Tags</dt><dd className={DETAIL_VALUE_CLASS}>{Array.isArray(node.node.tags) ? node.node.tags.join(', ') || 'None recorded' : 'Unavailable'}</dd></dl>
        {MEMORY_TEXT_FIELDS.filter((field) => { const text = node.node[field]; return typeof text === 'string' && text.trim(); }).map((field) =>
          <p className="whitespace-pre-wrap leading-[1.5] [overflow-wrap:anywhere]" key={field}><strong className="block text-[color:var(--am-amber-text)] font-mono text-[0.68rem] leading-[normal] uppercase mb-[0.25rem]">{field === 'intent' ? 'Intent' : 'Summary'}</strong>{node.node[field]}</p>)}
      </>}
    </section>
  </div>;
}
