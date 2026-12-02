import { excerpt } from './text.ts';
import type { OpenText } from './types.ts';

export function LedgerPage({ title, text, onOpen }: { title: string; text?: string; onOpen: OpenText }) {
  return (
    <section className="spec-state-page" aria-labelledby={`spec-${title}`}>
      <div className="spec-state-copy">
        <h4 id={`spec-${title}`}>{title}</h4>
        <p className="spec-text-preview">{text === 'loading…' ? text : excerpt(text)}</p>
      </div>
      <button
        type="button"
        className="spec-read-button"
        disabled={!text || text === 'loading…'}
        onClick={() => onOpen(title, text || '(empty)')}
      >
        Read full text
      </button>
    </section>
  );
}
