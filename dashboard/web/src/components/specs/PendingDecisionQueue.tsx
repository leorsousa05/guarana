import { ErrorBanner } from '../common.tsx';
import { excerpt } from './text.ts';
import type { DecisionRecord, ResolveDecision, Resolution } from './types.ts';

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
    <section className="spec-decision-queue" aria-labelledby="spec-decisions-title">
      <header className="spec-decision-head">
        <div>
          <p className="spec-kicker">Action queue</p>
          <h3 id="spec-decisions-title">Decisions needing you</h3>
        </div>
        {(decisions?.length ?? 0) > 0 && <span className="spec-decision-count">{decisions!.length} open</span>}
      </header>
      {error && <ErrorBanner text={`Unable to load pending decisions: ${error}`} />}
      {loading && !error && <p className="loading" role="status">loading pending decisions…</p>}
      {(decisions?.length ?? 0) > 0 && (
        <>
          <ul className="decisions-list">
            {decisions!.map((decision) => {
              const id = JSON.stringify([decision.file, decision.statement]);
              const saving = resolving === id;
              return (
                <li key={id}>
                  <div className="spec-decision-detail">
                    <p className="decisions-statement" title={decision.statement}>{excerpt(decision.statement, 170)}</p>
                    <span className="spec-decision-file">{decision.file}</span>
                  </div>
                  <span className="decisions-actions">
                    <button type="button" className="spec-read-button" onClick={() => onRead(decision.statement)}>Read</button>
                    <button
                      type="button"
                      className="decision-btn"
                      aria-label={`Accept decision: ${excerpt(decision.statement, 110)}`}
                      disabled={resolving !== null}
                      onClick={() => onResolve(decision.file, decision.statement, 'accepted')}
                    >
                      {saving ? 'Saving…' : 'Accept'}
                    </button>
                    <button
                      type="button"
                      className="decision-btn"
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
          <p className="spec-file-wide-note">
            Resolution is file-wide: resolving one item in a file can hide every pending decision in that file.
          </p>
        </>
      )}
      {decisions && decisions.length === 0 && !error && <p className="spec-queue-empty">No open decisions.</p>}
      {resolution && (
        <p className={`decision-feedback decision-feedback--${resolution.type}`} role={resolution.type === 'error' ? 'alert' : 'status'}>
          {resolution.text}
        </p>
      )}
    </section>
  );
}
