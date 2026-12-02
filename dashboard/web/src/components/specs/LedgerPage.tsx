import { excerpt } from './text.ts';
import type { OpenText } from './types.ts';

// Shared Specs-screen styles. Exported so the Specs screen and its panels stay consistent.
export const SPEC_KICKER_CLASS = 'm-0 mb-[0.12rem] text-ink font-display font-medium text-[0.64rem] leading-[normal] tracking-[0.1em] uppercase opacity-[0.65]';
export const SPEC_SECTION_HEAD_CLASS = 'flex items-end justify-between gap-[0.55rem_1rem] pb-[0.5rem] border-b border-[color:var(--hairline)] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-semibold [&_h3]:text-[1rem] [&_h3]:leading-[normal] [&_h3]:tracking-[0.015em] [@media(max-width:460px)]:items-start';
export const SPEC_DECISION_HEAD_CLASS = 'flex items-end justify-between gap-[0.55rem_1rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-semibold [&_h3]:text-[1rem] [&_h3]:leading-[normal] [&_h3]:tracking-[0.015em] [@media(max-width:460px)]:items-start';
export const SPEC_READ_BUTTON_CLASS = 'border-0 bg-transparent text-[color:var(--guarana)] min-h-8 py-[0.2rem] px-0 font-display font-semibold text-[0.7rem] leading-[normal] underline underline-offset-[0.15em] whitespace-nowrap cursor-pointer hover:text-ink disabled:text-ink disabled:cursor-default disabled:opacity-[0.45]';
export const SPEC_TEXT_PREVIEW_CLASS = 'm-0 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden [overflow-wrap:anywhere] text-ink text-[0.8rem] leading-[1.5] opacity-[0.76]';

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
