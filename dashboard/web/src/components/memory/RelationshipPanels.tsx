import { fmtTs } from '../../lib/format.ts';
import { GRAPH_ACTION_CLASS, GRAPH_MUTED_CLASS, RELATION_LABEL, TYPE_CLASS, memoryScopeClass } from './memoryGraphModel.ts';
import type { MemoryGraphEdge, MemoryGraphNode, RelationshipCandidate } from './memoryGraphTypes.ts';

const SUGGESTION_LIST_CLASS = 'max-h-[19rem] overflow-y-auto overscroll-contain mt-[0.45rem] mb-0 mx-0 p-0 list-none border-t border-[color:var(--hairline)]';
const SUGGESTION_ROW_CLASS = 'flex items-start justify-between gap-[0.6rem] border-b border-[color:var(--hairline)] py-[0.45rem] [@media(max-width:520px)]:flex-col [&>div]:min-w-0 [&>div]:[overflow-wrap:anywhere] [&_strong]:ml-[0.4rem] [&_strong]:text-[0.8rem] [&_p]:mt-[0.15rem] [&_p]:mb-0 [&_p]:text-[0.75rem]';
const SUGGESTION_SCORE_CLASS = 'block mt-[0.1rem] text-ink font-mono text-[0.65rem] leading-[normal] opacity-[0.68]';
const CONFIRMATION_CLASS = 'my-[0.55rem] border-l-2 border-l-[color:var(--amber)] py-[0.35rem] px-[0.55rem] [&_p]:m-0 [&_p]:mb-[0.4rem] [&_p]:text-[0.8rem] [&_p]:[overflow-wrap:anywhere]';

export function MemoryRelationshipSuggestions({ candidates, onChoose }: { candidates: RelationshipCandidate[] | null | undefined; onChoose: (id: string) => void }) {
  if (!candidates?.length) return <p className={GRAPH_MUTED_CLASS}>No unlinked text matches found.</p>;
  return (
    <ol className={SUGGESTION_LIST_CLASS} aria-label="Local text-match candidates">
      {candidates.map((candidate) => (
        <li key={candidate.id} className={SUGGESTION_ROW_CLASS}>
          <div>
            <span className={memoryScopeClass(candidate.scope)}>{candidate.scope}</span>{' '}
            <span className={TYPE_CLASS(candidate.type)}>{candidate.type}</span>
            <strong>{candidate.intent || candidate.memoryId}</strong>
            <span className={SUGGESTION_SCORE_CLASS}>score {typeof candidate.score === 'number' ? candidate.score.toFixed(3) : '—'}</span>
            {candidate.summary && <p>{candidate.summary}</p>}
          </div>
          <button type="button" className={GRAPH_ACTION_CLASS} onClick={() => onChoose(candidate.id)}>Use this match</button>
        </li>
      ))}
    </ol>
  );
}

export function MemoryCreateConfirmation({ source, target, rel, onConfirm, onCancel, disabled = false }: { source: MemoryGraphNode | null | undefined; target: MemoryGraphNode | null | undefined; rel: string | null | undefined; onConfirm: () => void; onCancel: () => void; disabled?: boolean }) {
  if (!source || !target || !rel) return null;
  return (
    <div className={CONFIRMATION_CLASS} role="group" aria-label="Confirm relationship save">
      <p>Save this project link? <strong>{source.intent || source.memoryId}</strong> {RELATION_LABEL[rel]} <strong>{target.intent || target.memoryId}</strong>.</p>
      <button type="button" className={GRAPH_ACTION_CLASS} onClick={onConfirm} disabled={disabled}>Confirm and save link</button>{' '}
      <button type="button" className={GRAPH_ACTION_CLASS} onClick={onCancel} disabled={disabled}>Keep editing</button>
    </div>
  );
}

export function MemoryDeleteConfirmation({ edge, source, target, onConfirm, onCancel, disabled = false }: { edge: MemoryGraphEdge | null | undefined; source: MemoryGraphNode | null | undefined; target: MemoryGraphNode | null | undefined; onConfirm: () => void; onCancel: () => void; disabled?: boolean }) {
  if (!edge) return null;
  return (
    <div className={CONFIRMATION_CLASS} role="group" aria-label="Confirm relationship removal">
      <p>
        Remove this project link? <strong>{source?.intent || edge.memoryFrom}</strong> {RELATION_LABEL[edge.rel]}{' '}
        <strong>{target?.intent || edge.memoryTo}</strong> · {fmtTs(edge.ts)}. It will not be possible to restore it from this screen.
      </p>
      <button type="button" className={GRAPH_ACTION_CLASS} onClick={onConfirm} disabled={disabled}>Confirm removal</button>{' '}
      <button type="button" className={GRAPH_ACTION_CLASS} onClick={onCancel} disabled={disabled}>Keep link</button>
    </div>
  );
}
