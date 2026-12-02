import { useEffect, useRef, useState } from 'react';
import { usePoll, type PollState } from '../hooks/usePoll.ts';
import { ErrorBanner, handleTabKeyDown } from './common.tsx';
import { MdLink } from '../lib/markdown.tsx';
import { Documents } from './Documents.tsx';
import { SpecsMarkdownModal } from './SpecsMarkdownModal.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';
import { LedgerPage } from './specs/LedgerPage.tsx';
import { PendingDecisionQueue } from './specs/PendingDecisionQueue.tsx';
import { Roadmap } from './specs/Roadmap.tsx';
import { TrackerStatusStrip } from './specs/TrackerStatusStrip.tsx';
import { postDecisionResolution } from './specs/decisionApi.ts';
import { fallbackTitle, isDocPath } from './specs/documents.ts';
import { useSpecsDocuments } from './specs/useSpecsDocuments.ts';
import type {
  DecisionRecord,
  OpenText,
  PendingDecisionsResponse,
  ReaderState,
  Resolution,
  ResolveDecision,
  SpecsState,
  SpecsTracker,
  TabView,
} from './specs/types.ts';

export { LedgerPage, PendingDecisionQueue, Roadmap };
export { flattenDocumentPaths } from './specs/documents.ts';
export { postDecisionResolution } from './specs/decisionApi.ts';

interface OverviewProps {
  tracker: SpecsTracker | null;
  state: SpecsState | null;
  decisions: DecisionRecord[] | null;
  pending: PollState<PendingDecisionsResponse>;
  resolving: string | null;
  resolution: Resolution | null;
  onResolve: ResolveDecision;
  onOpen: (path: string) => void;
  onOpenText: OpenText;
  onReadDecision: (statement: string) => void;
}

function Overview({ tracker, state, decisions, pending, resolving, resolution, onResolve, onOpen, onOpenText, onReadDecision }: OverviewProps) {
  return (
    <div className="spec-overview">
      <TrackerStatusStrip tracker={tracker} />
      <div className="spec-priority-grid">
        <PendingDecisionQueue
          decisions={decisions}
          error={pending.error}
          loading={!pending.data && !pending.error}
          resolving={resolving}
          resolution={resolution}
          onRead={onReadDecision}
          onResolve={onResolve}
        />
        {tracker && tracker.schema !== 'unknown' && <Roadmap tracker={tracker} onOpenText={onOpenText} />}
      </div>
      <section className="spec-state spec-context" aria-labelledby="spec-state-title">
        <header className="spec-section-head">
          <div>
            <p className="spec-kicker">Working context</p>
            <h3 id="spec-state-title">Project state &amp; known issues</h3>
          </div>
        </header>
        <div className="spec-state-pages">
          <LedgerPage title="project-state.md" text={state ? state.projectState : 'loading…'} onOpen={onOpenText} />
          <LedgerPage title="known-issues.md" text={state ? state.knownIssues : 'loading…'} onOpen={onOpenText} />
        </div>
      </section>
      <section className="spec-register" aria-label="Full implementation tracker">
        {!tracker ? null : tracker.schema === 'unknown' ? (
          <div className="ledger-note" role="note">
            {tracker.message || 'This project does not follow the Guarana spec schema; the tracker cannot be rendered here.'}
          </div>
        ) : (
          <details className="spec-tracker-details">
            <summary className="spec-tracker-summary">
              <span className="spec-tracker-summary-copy">
                <span className="spec-kicker">Implementation register</span>
                <span className="spec-tracker-title" id="spec-tracker-title">Implementation tracker</span>
              </span>
              <span className="spec-tracker-entry-count">{Array.isArray(tracker.rows) ? tracker.rows.length : 0} entries</span>
            </summary>
            <div className="table-scroll spec-tracker-scroll" role="region" aria-label="Implementation tracker; scroll horizontally to see every field" tabIndex={0}>
              <table className="ledger spec-tracker-table">
                <thead>
                  <tr><th scope="col">skill</th><th scope="col">status</th><th scope="col">proof</th><th scope="col">change</th></tr>
                </thead>
                <tbody>
                  {(Array.isArray(tracker.rows) ? tracker.rows : []).map((row, index) => (
                    <tr key={index}>
                      <td>{row.skill}</td>
                      <td><span className="spec-tracker-raw-status">{typeof row.status === 'string' ? row.status : '—'}</span></td>
                      <td><MdLink text={row.proof} onOpenFile={onOpen} canOpen={isDocPath} /></td>
                      <td><MdLink text={row.change} onOpenFile={onOpen} canOpen={isDocPath} /></td>
                    </tr>
                  ))}
                  {(!Array.isArray(tracker.rows) || tracker.rows.length === 0) && <tr><td colSpan={4}>no tracker rows</td></tr>}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
    </div>
  );
}

export function Specs({ tracker, state }: { tracker: SpecsTracker | null; state: SpecsState | null }) {
  const projectFetch = useProjectFetch();
  const [view, setView] = useState<TabView>('overview');
  const [active, setActive] = useState<string | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [reader, setReader] = useState<ReaderState | null>(null);
  const focusDocumentsAfterClose = useRef(false);
  const pending = usePoll('/api/decisions/pending', 5000) as PollState<PendingDecisionsResponse>;
  const { tree, treeError, titles } = useSpecsDocuments(projectFetch);

  const resolveDecision: ResolveDecision = async (file, statement, outcome) => {
    const id = JSON.stringify([file, statement]);
    if (resolving) return;
    setResolving(id);
    setResolution(null);
    try {
      await postDecisionResolution(file, statement, outcome, projectFetch);
      setResolution({ type: 'success', text: `Decision ${outcome}.` });
    } catch (error) {
      setResolution({ type: 'error', text: `Unable to ${outcome} decision: ${(error as Error).message || error}` });
    } finally {
      setResolving(null);
      pending.refetch();
    }
  };

  // Typed by OpenText at its call sites; Specs.test.mjs pins this exact source line.
  // @ts-expect-error implicit parameter types are required by the pinned source text
  const openText = (title, text) => setReader({ title, text });
  const openDoc = (rel: string) => {
    if (view !== 'documents') focusDocumentsAfterClose.current = true;
    setActive(rel);
    setView('documents');
    setReader({ title: titles[rel] || fallbackTitle(rel), path: rel });
  };

  useEffect(() => {
    if (reader || !focusDocumentsAfterClose.current) return;
    focusDocumentsAfterClose.current = false;
    document.getElementById('spec-tab-documents')?.focus();
  }, [reader]);

  return (
    <section id="specs" className="specs-screen" aria-label="System of record">
      <header className="specs-page-head">
        <div>
          <p className="spec-kicker">Project ledger</p>
          <h2 className="section-title">System of record</h2>
        </div>
        <p>Implementation evidence, priority, and working documents.</p>
      </header>

      <div className="spec-tabs" role="tablist" aria-label="Specs views" onKeyDown={(event) => handleTabKeyDown(event, ['overview', 'documents'], setView as (id: string) => void)}>
        <button
          type="button" role="tab" id="spec-tab-overview" data-tab-id="overview"
          aria-controls="spec-panel-overview" aria-selected={view === 'overview'}
          tabIndex={view === 'overview' ? 0 : -1}
          className={view === 'overview' ? 'spec-tab spec-tab--on' : 'spec-tab'}
          onClick={() => setView('overview')}
        >Overview</button>
        <button
          type="button" role="tab" id="spec-tab-documents" data-tab-id="documents"
          aria-controls="spec-panel-documents" aria-selected={view === 'documents'}
          tabIndex={view === 'documents' ? 0 : -1}
          className={view === 'documents' ? 'spec-tab spec-tab--on' : 'spec-tab'}
          onClick={() => setView('documents')}
        >Documents</button>
      </div>

      <div id="spec-panel-overview" role="tabpanel" aria-labelledby="spec-tab-overview" tabIndex={0} hidden={view !== 'overview'}>
        <Overview
          tracker={tracker}
          state={state}
          decisions={pending.data?.decisions ?? null}
          pending={pending}
          resolving={resolving}
          resolution={resolution}
          onResolve={resolveDecision}
          onOpen={openDoc}
          onOpenText={openText}
          onReadDecision={(statement) => openText('Pending decision', statement)}
        />
      </div>
      <div id="spec-panel-documents" role="tabpanel" aria-labelledby="spec-tab-documents" tabIndex={0} hidden={view !== 'documents'}>
        {tree === null ? (
          treeError ? <ErrorBanner text={treeError} /> : <p className="loading" role="status">loading documents…</p>
        ) : (
          <Documents tree={tree} titles={titles} active={active} onOpen={openDoc} />
        )}
      </div>

      {reader && (
        <SpecsMarkdownModal
          title={reader.title}
          text={reader.text}
          path={reader.path}
          onClose={() => setReader(null)}
          onOpenFile={openDoc}
          canOpen={isDocPath}
        />
      )}
    </section>
  );
}
