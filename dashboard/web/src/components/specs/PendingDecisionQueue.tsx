import { ErrorBanner } from '../common.tsx';
import { excerpt } from './text.ts';
import { SPEC_DECISION_HEAD_CLASS, SPEC_KICKER_CLASS, SPEC_READ_BUTTON_CLASS } from './classes.ts';
import type { DecisionRecord, ResolveDecision, Resolution } from './types.ts';

const DECISION_BUTTON_CLASS = 'border border-[color:var(--hairline)] bg-transparent text-ink min-h-8 px-2 py-[0.25rem] font-display font-semibold text-[0.68rem] leading-[normal] tracking-[0.04em] uppercase cursor-pointer hover:border-ink hover:bg-hover disabled:cursor-wait disabled:opacity-[0.55]';
const NOTE_CLASS = 'm-0 mt-[0.4rem] text-ink text-[0.7rem] leading-[1.45] opacity-[0.7]';

interface PendingDecisionQueueProps {
  decisions: DecisionRecord[] | null | undefined;
  error: string | null;
  loading: boolean;
  resolving: string | null;
  resolution: Resolution | null;
  onRead: (statement: string) => void;
  onResolve: ResolveDecision;
}

export function PendingDecisionQueue({
  decisions,
  error,
  loading,
  resolving,
  resolution,
  onRead,
  onResolve,
}: PendingDecisionQueueProps) {
  return (
    <section className="m-0 min-w-0 border-t border-ink border-b border-[color:var(--hairline)] pt-[0.65rem] pb-[0.55rem]" aria-labelledby="spec-decisions-title">
      <header className={SPEC_DECISION_HEAD_CLASS}>
        <div>
          <p className={SPEC_KICKER_CLASS}>Action queue</p>
          <h3 id="spec-decisions-title">Decisions needing you</h3>
        </div>
        {(decisions?.length ?? 0) > 0 && <span className="text-ink font-mono font-medium text-[0.72rem] leading-[normal] tabular-nums opacity-[0.68]">{decisions!.length} open</span>}
      </header>
      {error && <ErrorBanner text={`Unable to load pending decisions: ${error}`} />}
      {loading && !error && <p className="opacity-60" role="status">loading pending decisions…</p>}
      {(decisions?.length ?? 0) > 0 && (
        <>
          <ul className="m-0 mt-[0.5rem] list-none p-0 border-t border-[color:var(--hairline)] [&>li]:grid [&>li]:grid-cols-[minmax(0,1fr)_auto] [&>li]:items-center [&>li]:gap-[0.55rem_1rem] [&>li]:py-[0.45rem] [&>li]:border-b [&>li]:border-b-[color:var(--hairline)] [@media(max-width:460px)]:[&>li]:grid-cols-[minmax(0,1fr)]">
            {decisions!.map((decision) => {
              const id = JSON.stringify([decision.file, decision.statement]);
              const saving = resolving === id;
              return (
                <li key={id}>
                  <div className="min-w-0">
                    <p className="m-0 text-[0.83rem] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden [overflow-wrap:anywhere]" title={decision.statement}>{excerpt(decision.statement, 170)}</p>
                    <span className="block mt-[0.15rem] text-ink font-mono text-[0.68rem] leading-[normal] [overflow-wrap:anywhere] opacity-[0.62]">{decision.file}</span>
                  </div>
                  <span className="flex items-center justify-end flex-wrap gap-[0.25rem_0.55rem] [@media(max-width:460px)]:justify-start">
                    <button type="button" className={SPEC_READ_BUTTON_CLASS} onClick={() => onRead(decision.statement)}>Read</button>
                    <button
                      type="button"
                      className={DECISION_BUTTON_CLASS}
                      aria-label={`Accept decision: ${excerpt(decision.statement, 110)}`}
                      disabled={resolving !== null}
                      onClick={() => onResolve(decision.file, decision.statement, 'accepted')}
                    >
                      {saving ? 'Saving…' : 'Accept'}
                    </button>
                    <button
                      type="button"
                      className={DECISION_BUTTON_CLASS}
                      aria-label={`Reject decision: ${excerpt(decision.statement, 110)}`}
                      disabled={resolving !== null}
                      onClick={() => onResolve(decision.file, decision.statement, 'rejected')}
                    >
                      {saving ? 'Saving…' : 'Reject'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className={NOTE_CLASS}>
            Resolution is file-wide: resolving one item in a file can hide every pending decision in that file.
          </p>
        </>
      )}
      {decisions && decisions.length === 0 && !error && <p className={NOTE_CLASS}>No open decisions.</p>}
      {resolution && (
        <p className={`m-0 mt-[0.45rem] text-[0.8rem] ${resolution.type === 'error' ? 'text-[color:var(--guarana)]' : resolution.type === 'success' ? 'text-[color:var(--leaf)]' : ''}`} role={resolution.type === 'error' ? 'alert' : 'status'}>
          {resolution.text}
        </p>
      )}
    </section>
  );
}
