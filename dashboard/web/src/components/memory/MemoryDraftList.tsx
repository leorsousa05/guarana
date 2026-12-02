import { useState } from 'react';
import { fmtTs } from '../../lib/format.ts';
import type { DraftAction, MemoryDraft } from './memoryTypes.ts';
import { MEMORY_PROJECT_TYPES } from './memoryConstants.ts';

export function MemoryDraftList({ drafts, onReview, reviewingId }: { drafts: MemoryDraft[] | null | undefined; onReview: (id: string, action: DraftAction, targetType?: string) => void; reviewingId: string | null }) {
  const [targetTypes, setTargetTypes] = useState<Record<string, string>>({});
  if (!drafts?.length) return null;
  return (
    <ol className="memory-draft-list" aria-label="Project memory drafts">
      {drafts.map((draft) => {
        const timestamp = draft.ts == null ? null : new Date(draft.ts);
        const dateTime = timestamp && Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : undefined;
        const tags = Array.isArray(draft.tags) ? draft.tags : [];
        const draftName = draft.intent || 'untitled';
        const busy = reviewingId === draft.id;
        const targetType = targetTypes[draft.id] || '';
        return (
          <li key={draft.id} className="memory-draft-entry">
            <article>
              <h4 className="memory-draft-intent"><span className="mem-result-label">intent</span>{draft.intent || 'Untitled draft'}</h4>
              <dl className="memory-draft-meta">
                <div><dt>type</dt><dd>{draft.type || '—'}</dd></div>
                <div><dt>timestamp</dt><dd><time dateTime={dateTime}>{fmtTs(draft.ts)}</time></dd></div>
                <div><dt>tags</dt><dd>{tags.length ? tags.join(', ') : '—'}</dd></div>
              </dl>
              <div className="memory-draft-actions" role="group" aria-label={`Review ${draftName} draft`}>
                <label className="memory-draft-type-label">
                  Convert to project type
                  <select
                    value={targetType}
                    onChange={(event) => setTargetTypes((current) => ({ ...current, [draft.id]: event.target.value }))}
                    aria-label={`Convert ${draftName} draft to project type`}
                    aria-required="true"
                    disabled={Boolean(reviewingId)}
                  >
                    <option value="">Select type…</option>
                    {MEMORY_PROJECT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>
                <button type="button" disabled={Boolean(reviewingId) || !targetType} aria-busy={busy} aria-label={`Confirm draft: ${draftName}`} onClick={() => onReview(draft.id, 'confirm', targetType)}>
                  {busy ? 'Reviewing…' : 'Confirm'}
                </button>
                <button type="button" disabled={Boolean(reviewingId)} aria-busy={busy} aria-label={`Discard draft: ${draftName}`} onClick={() => onReview(draft.id, 'discard')}>
                  {busy ? 'Reviewing…' : 'Discard'}
                </button>
              </div>
            </article>
          </li>
        );
      })}
    </ol>
  );
}
