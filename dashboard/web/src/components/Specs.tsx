import { useEffect, useRef, useState } from 'react';
import { usePoll, type PollState } from '../hooks/usePoll.ts';
import { ErrorBanner, handleTabKeyDown } from './common.tsx';
import { MdLink } from '../lib/markdown.tsx';
import { Documents } from './Documents.tsx';
import { SpecsMarkdownModal } from './SpecsMarkdownModal.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';
import { SPEC_KICKER_CLASS, SPEC_SECTION_HEAD_CLASS } from './specs/classes.ts';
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

const SPEC_TRACKER_SUMMARY_CLASS = "flex items-center gap-[0.6rem_1rem] min-h-[3.5rem] py-[0.55rem] cursor-pointer list-none [&::-webkit-details-marker]:hidden before:content-['+'] before:text-[color:var(--guarana)] before:font-mono before:text-[0.9rem] before:leading-[normal] [details[open]>&]:before:content-['−']";

function specTabClass(on: boolean) {
  return `border-0 border-b-2 bg-transparent text-ink min-h-[2.6rem] py-[0.5rem] px-[0.1rem] font-display font-semibold text-[0.72rem] leading-[normal] uppercase tracking-[0.07em] cursor-pointer ${on ? 'border-b-[color:var(--guarana)]' : 'border-b-transparent'}`;
}

function Overview({ tracker, state, decisions, pending, resolving, resolution, onResolve, onOpen, onOpenText, onReadDecision }: OverviewProps) {
  return (
    <div className="grid gap-4 min-w-0 [&>*]:min-w-0">
      <TrackerStatusStrip tracker={tracker} />
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-[clamp(1rem,2.5vw,2rem)] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [&>section:only-child]:col-span-full">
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
      <section className="mt-0 border-t border-ink pt-[0.65rem]" aria-labelledby="spec-state-title">
        <header className={SPEC_SECTION_HEAD_CLASS}>
          <div>
            <p className={SPEC_KICKER_CLASS}>Working context</p>
            <h3 id="spec-state-title">Project state &amp; known issues</h3>
          </div>
        </header>
        <div className="min-w-0 mt-[0.4rem] grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0_1.25rem] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [&>section]:items-start [&>section]:border-b [&>section]:border-b-[color:var(--hairline)] [&>section]:py-[0.6rem]">
          <LedgerPage title="project-state.md" text={state ? state.projectState : 'loading…'} onOpen={onOpenText} />
          <LedgerPage title="known-issues.md" text={state ? state.knownIssues : 'loading…'} onOpen={onOpenText} />
        </div>
      </section>
      <section className="min-w-0" aria-label="Full implementation tracker">
        {!tracker ? null : tracker.schema === 'unknown' ? (
          <div className="mt-[0.65rem] border border-dashed border-ink py-[0.75em] px-[1em] text-[0.85rem] leading-[1.5] text-ink" role="note">
            {tracker.message || 'This project does not follow the Guarana spec schema; the tracker cannot be rendered here.'}
          </div>
        ) : (
          <details className="min-w-0 border-t border-ink">
            <summary className={SPEC_TRACKER_SUMMARY_CLASS}>
              <span className="block min-w-0">
                <span className={`${SPEC_KICKER_CLASS} mb-[0.08rem]!`}>Implementation register</span>
                <span className="block font-display font-semibold text-[1rem] leading-[normal]" id="spec-tracker-title">Implementation tracker</span>
              </span>
              <span className="ml-auto text-ink font-mono text-[0.7rem] leading-[normal] tabular-nums opacity-[0.65]">{Array.isArray(tracker.rows) ? tracker.rows.length : 0} entries</span>
            </summary>
            <div className="max-w-full overflow-x-auto [overscroll-behavior-inline:contain] mt-[0.4rem]" role="region" aria-label="Implementation tracker; scroll horizontally to see every field" tabIndex={0}>
              <table className="w-full min-w-[560px] mb-3 border-collapse tabular-nums [&_th]:border-b [&_th]:border-ink [&_th]:px-[0.6rem] [&_th]:py-[0.35rem] [&_th]:text-left [&_th]:font-display [&_th]:text-[0.75rem] [&_th]:uppercase [&_th]:tracking-[0.06em] [&_td]:border-b [&_td]:border-[color:var(--hairline)] [&_td]:px-[0.6rem] [&_td]:py-[0.4rem] [&_td]:text-left [&_td]:text-[0.85rem] [&_td]:[overflow-wrap:anywhere] [&_tbody_tr]:cursor-pointer [&_tbody_tr:hover]:bg-hover">
                <thead>
                  <tr><th scope="col">skill</th><th scope="col">status</th><th scope="col">proof</th><th scope="col">change</th></tr>
                </thead>
                <tbody>
                  {(Array.isArray(tracker.rows) ? tracker.rows : []).map((row, index) => (
                    <tr key={index}>
                      <td>{row.skill}</td>
                      <td><span className="inline-block max-w-full border border-[color:var(--hairline)] px-[0.3em] py-0 [overflow-wrap:anywhere]">{typeof row.status === 'string' ? row.status : '—'}</span></td>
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
    <section id="specs" className="min-w-0 [&_*]:min-w-0" aria-label="System of record">
      <header className="flex items-end justify-between gap-[0.6rem_1.5rem] m-0 mb-4 pb-[0.65rem] border-b border-[color:var(--hairline)] [@media(max-width:700px)]:flex-col [@media(max-width:700px)]:items-start">
        <div>
          <p className={SPEC_KICKER_CLASS}>Project ledger</p>
          <h2 className="m-0 border-0 p-0 font-display font-bold uppercase [font-size:clamp(1.2rem,2.5vw,1.55rem)] tracking-[0.015em]">System of record</h2>
        </div>
        <p className="max-w-[44ch] m-0 text-ink text-[0.78rem] leading-[1.5] opacity-[0.72]">Implementation evidence, priority, and working documents.</p>
      </header>

      <div className="flex gap-[1.1rem] m-0 mb-[0.8rem] border-b border-ink" role="tablist" aria-label="Specs views" onKeyDown={(event) => handleTabKeyDown(event, ['overview', 'documents'], setView as (id: string) => void)}>
        <button
          type="button" role="tab" id="spec-tab-overview" data-tab-id="overview"
          aria-controls="spec-panel-overview" aria-selected={view === 'overview'}
          tabIndex={view === 'overview' ? 0 : -1}
          className={specTabClass(view === 'overview')}
          onClick={() => setView('overview')}
        >Overview</button>
        <button
          type="button" role="tab" id="spec-tab-documents" data-tab-id="documents"
          aria-controls="spec-panel-documents" aria-selected={view === 'documents'}
          tabIndex={view === 'documents' ? 0 : -1}
          className={specTabClass(view === 'documents')}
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
          treeError ? <ErrorBanner text={treeError} /> : <p className="opacity-60" role="status">loading documents…</p>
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
