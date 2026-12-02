import { useState } from 'react';
import { fmtTs } from '../../lib/format.ts';
import type { DraftAction, MemoryDraft } from './memoryTypes.ts';
import { MEMORY_PROJECT_TYPES } from './memoryConstants.ts';
import { RESULT_LABEL_CLASS } from './memoryGraphModel.ts';

const LIST_CLASS = 'list-none min-w-0 m-0 p-0 border-t border-t-ink';
const ENTRY_CLASS = 'min-w-0 border-b border-[color:var(--hairline)] py-[0.7rem] px-[0.4rem] [&>article]:min-w-0';
const INTENT_CLASS = 'min-w-0 m-0 mb-[0.45rem] [overflow-wrap:anywhere] font-display font-[600] text-[1rem] leading-[1.35]';
const META_CLASS = 'flex flex-wrap gap-[0.35rem_1rem] min-w-0 m-0 text-ink font-mono text-[0.67rem] leading-[normal] [&>div]:flex [&>div]:flex-wrap [&>div]:gap-[0.3rem] [&>div]:min-w-0 [&_dt]:m-0 [&_dt]:uppercase [&_dt]:opacity-[0.62] [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere]';

export function MemoryDraftList({ drafts, onReview, reviewingId }: { drafts: MemoryDraft[] | null | undefined; onReview: (id: string, action: DraftAction, targetType?: string) => void; reviewingId: string | null }) {
  const [targetTypes, setTargetTypes] = useState<Record<string, string>>({});
  if (!drafts?.length) return null;
  return (
    <ol className={LIST_CLASS} aria-label="Project memory drafts">
      {drafts.map((draft) => {
        const timestamp = draft.ts == null ? null : new Date(draft.ts);
        const dateTime = timestamp && Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : undefined;
        const tags = Array.isArray(draft.tags) ? draft.tags : [];
        const draftName = draft.intent || 'untitled';
        const busy = reviewingId === draft.id;
        const targetType = targetTypes[draft.id] || '';
        return (
          <li key={draft.id} className={ENTRY_CLASS}>
            <article>
              <h4 className={INTENT_CLASS}><span className={RESULT_LABEL_CLASS}>intent</span>{draft.intent || 'Untitled draft'}</h4>
              <dl className={META_CLASS}>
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
