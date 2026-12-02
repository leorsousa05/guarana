import { Stamp } from '../common.tsx';
import { excerpt } from './text.ts';
import { SPEC_KICKER_CLASS, SPEC_READ_BUTTON_CLASS, SPEC_SECTION_HEAD_CLASS, SPEC_TEXT_PREVIEW_CLASS } from './LedgerPage.tsx';
import type { OpenText, SpecsTracker } from './types.ts';

const COUNT_CLASS = 'text-ink font-mono font-medium text-[0.72rem] leading-[normal] tabular-nums opacity-[0.68]';
const LIST_CLASS = 'list-none m-0 p-0 border-t border-[color:var(--hairline)]';
const ITEM_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[0.5rem_1rem] py-[0.45rem] border-b border-b-[color:var(--hairline)] [@media(max-width:460px)]:grid-cols-[minmax(0,1fr)]';
const HEADING_CLASS = 'flex items-center gap-2 m-0 py-[0.3rem] font-display font-semibold text-[0.75rem] leading-[normal]';
const SUMMARY_CLASS = "flex items-center gap-2 min-h-8 py-[0.3rem] font-display font-semibold text-[0.75rem] leading-[normal] cursor-pointer list-none [&::-webkit-details-marker]:hidden before:content-['+'] before:text-[color:var(--guarana)] before:font-mono before:text-[0.8rem] [details[open]>&]:before:content-['−']";

export function Roadmap({ tracker, onOpenText }: { tracker: SpecsTracker; onOpenText: OpenText }) {
  const statuses = ['BLOCKED', 'NEXT', 'DONE'] as const;
  const hasItems = statuses.some((status) => tracker[status]?.length);
  return (
    <section className="spec-roadmap" aria-labelledby="spec-roadmap-title">
      <header className={SPEC_SECTION_HEAD_CLASS}>
        <div>
          <p className={SPEC_KICKER_CLASS}>Priority and next actions</p>
          <h3 id="spec-roadmap-title">Roadmap</h3>
        </div>
      </header>
      {hasItems ? statuses.map((status) => {
        const items = tracker[status] || [];
        if (!items.length) return null;
        const itemList = (
          <ul className={LIST_CLASS}>
            {items.map((item, index) => (
              <li className={ITEM_CLASS} key={`${status}-${index}`}>
                <p className={SPEC_TEXT_PREVIEW_CLASS} title={excerpt(item, 500)}>{excerpt(item)}</p>
                <button type="button" className="spec-read-button" onClick={() => onOpenText(`Roadmap — ${status.toLowerCase()}`, item)}>Read</button>
              </li>
            ))}
          </ul>
        );
        const heading = (
          <h4 className={HEADING_CLASS}><Stamp word={status} /><span>{status === 'BLOCKED' ? 'Blocked' : status === 'NEXT' ? 'Next' : 'Done'}</span><span className={COUNT_CLASS}>{items.length}</span></h4>
        );
        return (
          <section key={status} className={`mt-[0.65rem] spec-roadmap-group--${status.toLowerCase()}`} aria-label={`${status} roadmap items`}>
            {status === 'DONE' && items.length > 3 ? (
              <details className="spec-roadmap-collapsible">
                <summary className={SUMMARY_CLASS}><Stamp word={status} /><span>Done</span><span className={COUNT_CLASS}>{items.length}</span><span className="ml-auto font-mono text-[0.63rem] leading-[normal] opacity-[0.6]">Show completed items</span></summary>
                {itemList}
              </details>
            ) : <>{heading}{itemList}</>}
          </section>
        );
      }) : <p className="m-0 py-[0.45rem] text-ink text-[0.8rem] opacity-[0.7]">No roadmap items recorded.</p>}
    </section>
  );
}
