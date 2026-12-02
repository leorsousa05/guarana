import { Stamp } from '../common.tsx';
import { excerpt } from './text.ts';
import type { OpenText, SpecsTracker } from './types.ts';

export function Roadmap({ tracker, onOpenText }: { tracker: SpecsTracker; onOpenText: OpenText }) {
  const statuses = ['BLOCKED', 'NEXT', 'DONE'] as const;
  const hasItems = statuses.some((status) => tracker[status]?.length);
  return (
    <section className="spec-roadmap" aria-labelledby="spec-roadmap-title">
      <header className="spec-section-head">
        <div>
          <p className="spec-kicker">Priority and next actions</p>
          <h3 id="spec-roadmap-title">Roadmap</h3>
        </div>
      </header>
      {hasItems ? statuses.map((status) => {
        const items = tracker[status] || [];
        if (!items.length) return null;
        const itemList = (
          <ul>
            {items.map((item, index) => (
              <li key={`${status}-${index}`}>
                <p className="spec-text-preview" title={excerpt(item, 500)}>{excerpt(item)}</p>
                <button type="button" className="spec-read-button" onClick={() => onOpenText(`Roadmap — ${status.toLowerCase()}`, item)}>Read</button>
              </li>
            ))}
          </ul>
        );
        const heading = (
          <h4><Stamp word={status} /><span>{status === 'BLOCKED' ? 'Blocked' : status === 'NEXT' ? 'Next' : 'Done'}</span><span className="spec-roadmap-count">{items.length}</span></h4>
        );
        return (
          <section key={status} className={`spec-roadmap-group spec-roadmap-group--${status.toLowerCase()}`} aria-label={`${status} roadmap items`}>
            {status === 'DONE' && items.length > 3 ? (
              <details className="spec-roadmap-collapsible">
                <summary><Stamp word={status} /><span>Done</span><span className="spec-roadmap-count">{items.length}</span><span className="spec-roadmap-hint">Show completed items</span></summary>
                {itemList}
              </details>
            ) : <>{heading}{itemList}</>}
          </section>
        );
      }) : <p className="spec-roadmap-empty">No roadmap items recorded.</p>}
    </section>
  );
}
