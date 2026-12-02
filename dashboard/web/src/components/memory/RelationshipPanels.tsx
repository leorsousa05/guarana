import { fmtTs } from '../../lib/format.ts';
import { RELATION_LABEL, TYPE_CLASS } from './memoryGraphModel.ts';
import type { MemoryGraphEdge, MemoryGraphNode, RelationshipCandidate } from './memoryGraphTypes.ts';

export function MemoryRelationshipSuggestions({ candidates, onChoose }: { candidates: RelationshipCandidate[] | null | undefined; onChoose: (id: string) => void }) {
  if (!candidates?.length) return <p className="mem-graph-muted">No unlinked text matches found.</p>;
  return (
    <ol className="mem-suggestion-list" aria-label="Local text-match candidates">
      {candidates.map((candidate) => (
        <li key={candidate.id} className="mem-suggestion-row">
          <div>
            <span className={`memory-scope memory-scope--${candidate.scope}`}>{candidate.scope}</span>{' '}
            <span className={TYPE_CLASS(candidate.type)}>{candidate.type}</span>
            <strong>{candidate.intent || candidate.memoryId}</strong>
            <span className="mem-suggestion-score">score {typeof candidate.score === 'number' ? candidate.score.toFixed(3) : '—'}</span>
            {candidate.summary && <p>{candidate.summary}</p>}
          </div>
          <button type="button" className="mem-graph-action" onClick={() => onChoose(candidate.id)}>Use this match</button>
        </li>
      ))}
    </ol>
  );
}

export function MemoryCreateConfirmation({ source, target, rel, onConfirm, onCancel, disabled = false }: { source: MemoryGraphNode | null | undefined; target: MemoryGraphNode | null | undefined; rel: string | null | undefined; onConfirm: () => void; onCancel: () => void; disabled?: boolean }) {
  if (!source || !target || !rel) return null;
  return (
    <div className="mem-confirmation" role="group" aria-label="Confirm relationship save">
      <p>Save this project link? <strong>{source.intent || source.memoryId}</strong> {RELATION_LABEL[rel]} <strong>{target.intent || target.memoryId}</strong>.</p>
      <button type="button" className="mem-graph-action" onClick={onConfirm} disabled={disabled}>Confirm and save link</button>{' '}
      <button type="button" className="mem-graph-action" onClick={onCancel} disabled={disabled}>Keep editing</button>
    </div>
  );
}

export function MemoryDeleteConfirmation({ edge, source, target, onConfirm, onCancel, disabled = false }: { edge: MemoryGraphEdge | null | undefined; source: MemoryGraphNode | null | undefined; target: MemoryGraphNode | null | undefined; onConfirm: () => void; onCancel: () => void; disabled?: boolean }) {
  if (!edge) return null;
  return (
    <div className="mem-confirmation" role="group" aria-label="Confirm relationship removal">
      <p>
        Remove this project link? <strong>{source?.intent || edge.memoryFrom}</strong> {RELATION_LABEL[edge.rel]}{' '}
        <strong>{target?.intent || edge.memoryTo}</strong> · {fmtTs(edge.ts)}. It will not be possible to restore it from this screen.
      </p>
      <button type="button" className="mem-graph-action" onClick={onConfirm} disabled={disabled}>Confirm removal</button>{' '}
      <button type="button" className="mem-graph-action" onClick={onCancel} disabled={disabled}>Keep link</button>
    </div>
  );
}
