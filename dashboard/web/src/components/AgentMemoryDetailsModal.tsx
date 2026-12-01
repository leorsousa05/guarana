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
  return <div className="agent-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="agent-details-modal" role="dialog" aria-modal="true" aria-labelledby="agent-details-title" ref={dialogRef}>
      <header><div><span className="agent-memory-kicker">OBSERVED DETAILS</span><h2 id="agent-details-title">{title}</h2></div>
        <button ref={closeRef} type="button" className="agent-modal-close" aria-label="Close details" onClick={onClose}>×</button></header>
      {node.kind === 'session' ? <>
        <p className="agent-inspector-type">{node.run.parentSessionID ? 'Child session' : 'Agent session'}</p>
        <dl><dt>Observed status</dt><dd>{status(node.run.status)}</dd><dt>Started</dt><dd>{timestamp(node.run.start)}</dd><dt>Last observed</dt><dd>{timestamp(node.run.end ?? node.run.start)}</dd></dl>
      </> : <>
        <p className="agent-inspector-type">{node.node.type || 'Memory'} · {node.node.scope || 'project'} · {node.injected ? 'Injected' : 'Stored in graph'}</p>
        <dl><dt>Created</dt><dd>{timestamp(node.node.ts)}</dd><dt>Tags</dt><dd>{Array.isArray(node.node.tags) ? node.node.tags.join(', ') || 'None recorded' : 'Unavailable'}</dd></dl>
        {MEMORY_TEXT_FIELDS.filter((field) => { const text = node.node[field]; return typeof text === 'string' && text.trim(); }).map((field) =>
          <p className="agent-memory-detail" key={field}><strong>{field === 'intent' ? 'Intent' : 'Summary'}</strong>{node.node[field]}</p>)}
      </>}
    </section>
  </div>;
}
