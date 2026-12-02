import { useState } from 'react';
import { fmtTs } from '../../lib/format.ts';
import type { DraftAction, MemoryDraft } from './memoryTypes.ts';
import { MEMORY_PROJECT_TYPES } from './memoryConstants.ts';
import { RESULT_LABEL_CLASS } from './memoryGraphModel.ts';

const LIST_CLASS = 'list-none min-w-0 m-0 p-0 border-t border-t-ink';
const ENTRY_CLASS = 'min-w-0 border-b border-[color:var(--hairline)] py-[0.7rem] px-[0.4rem] [&>article]:min-w-0';
const INTENT_CLASS = 'min-w-0 m-0 mb-[0.45rem] [overflow-wrap:anywhere] font-display font-[600] text-[1rem] leading-[1.35]';
const META_CLASS = 'flex flex-wrap gap-[0.35rem_1rem] min-w-0 m-0 text-ink font-mono text-[0.67rem] leading-[normal] [&>div]:flex [&>div]:flex-wrap [&>div]:gap-[0.3rem] [&>div]:min-w-0 [&_dt]:m-0 [&_dt]:uppercase [&_dt]:opacity-[0.62] [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere]';
const DRAFT_ACTIONS_CLASS = 'flex flex-wrap gap-[0.4rem] mt-[0.65rem] [&_button]:border [&_button]:border-ink [&_button]:bg-transparent [&_button]:text-ink [&_button]:py-[0.2rem] [&_button]:px-[0.7rem] [&_button]:[font-family:var(--display)] [&_button]:text-[0.72rem] [&_button]:uppercase [&_button]:tracking-[0.06em] [&_button]:cursor-pointer [&_button:hover:not(:disabled)]:bg-hover [&_button:disabled]:cursor-wait [&_button:disabled]:opacity-[0.65] [&_button:focus-visible]:[outline:2px_solid_var(--guarana)] [&_button:focus-visible]:outline-offset-2 [&_select:focus-visible]:[outline:2px_solid_var(--guarana)] [&_select:focus-visible]:outline-offset-2';
const DRAFT_TYPE_LABEL_CLASS = 'flex flex-[1_1_15rem] items-center gap-[0.4rem] min-w-0 text-ink [font:0.67rem_var(--mono)] [@media(max-width:520px)]:basis-full [&_select]:flex-[1_1_8rem] [&_select]:min-w-0 [&_select]:max-w-full [&_select]:border [&_select]:border-ink [&_select]:bg-transparent [&_select]:text-ink [&_select]:py-[0.2rem] [&_select]:px-[0.4rem] [&_select]:[font:0.72rem_var(--display)]';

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
              <div className={DRAFT_ACTIONS_CLASS} role="group" aria-label={`Review ${draftName} draft`}>
                <label className={DRAFT_TYPE_LABEL_CLASS}>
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
