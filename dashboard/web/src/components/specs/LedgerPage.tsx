import { SPEC_READ_BUTTON_CLASS, SPEC_TEXT_PREVIEW_CLASS } from './classes.ts';
import { excerpt } from './text.ts';
import type { OpenText } from './types.ts';

export function LedgerPage({ title, text, onOpen }: { title: string; text?: string; onOpen: OpenText }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[0.35rem_1rem] min-w-0 py-[0.5rem] border-t border-[color:var(--hairline)] [@media(max-width:460px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:480px)]:gap-[0.25rem] [&_h4]:m-0 [&_h4]:mb-[0.18rem] [&_h4]:font-display [&_h4]:font-semibold [&_h4]:text-[0.78rem] [&_h4]:leading-[normal]" aria-labelledby={`spec-${title}`}>
      <div className="min-w-0">
        <h4 id={`spec-${title}`}>{title}</h4>
        <p className={SPEC_TEXT_PREVIEW_CLASS}>{text === 'loading…' ? text : excerpt(text)}</p>
      </div>
      <button
        type="button"
        className={`${SPEC_READ_BUTTON_CLASS} [@media(max-width:460px)]:justify-self-start`}
        disabled={!text || text === 'loading…'}
        onClick={() => onOpen(title, text || '(empty)')}
      >
        Read full text
      </button>
    </section>
  );
}
