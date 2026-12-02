import { useEffect, useState, type FormEvent } from 'react';
import { usePoll, type PollState } from '../hooks/usePoll.ts';
import { useProjectFetch } from '../lib/projectApi.ts';
import { EmptyState, ErrorBanner, handleTabKeyDown } from './common.tsx';
import { MemoryGraph } from './MemoryGraph.tsx';
import { MemoryInjections } from './MemoryInjections.tsx';
import { MemoryPreferences } from './MemoryPreferences.tsx';
import { reviewMemoryDraft } from './memory/draftReview.ts';
import { MemoryDraftList } from './memory/MemoryDraftList.tsx';
import { MemorySearchForm, MemorySearchResults, memorySearchUrl } from './memory/MemorySearch.tsx';
import { MemorySummary, memorySummaryRows } from './memory/MemorySummary.tsx';
import { RecallObservability } from './memory/RecallObservability.tsx';
import { PROJECT_TABS, WORKSPACES } from './memory/memoryConstants.ts';
import type { DraftAction, GraphPayload, LearningProposalEntry, MemoryDraft, MemorySearchPayload, MemorySummaryData, RecallPayload } from './memory/memoryTypes.ts';

export { MEMORY_DRAFT_DISCARD_WARNING, MEMORY_PROJECT_TYPES } from './memory/memoryConstants.ts';
export { reviewMemoryDraft } from './memory/draftReview.ts';
export { MemoryDraftList } from './memory/MemoryDraftList.tsx';
export { MemorySummary, memorySummaryRows } from './memory/MemorySummary.tsx';
export { MemorySearchForm, MemorySearchResults, memorySearchUrl } from './memory/MemorySearch.tsx';
export { RecallObservability } from './memory/RecallObservability.tsx';

function ProjectKnowledge({ tab, setTab }: { tab: string; setTab: (tab: string) => void }) {
  const projectFetch = useProjectFetch();
  const summary = usePoll('/api/memory/summary?scope=project', 5000) as PollState<MemorySummaryData>;
  const recallData = usePoll('/api/memory/recalls', 5000) as PollState<RecallPayload>;
  const graph = usePoll('/api/memory/graph?scope=project', 5000) as PollState<GraphPayload>;
  const [sel, setSel] = useState<unknown>(null);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [results, setResults] = useState<MemorySearchPayload | null>(null);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<MemoryDraft[] | null>(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [draftNotice, setDraftNotice] = useState('');
  const [reviewingDraftId, setReviewingDraftId] = useState<string | null>(null);
  const [draftReload, setDraftReload] = useState(0);

  useEffect(() => {
    if (tab !== 'drafts') return undefined;
    let current = true;
    setDraftLoading(true);
    setDraftError(null);
    projectFetch('/api/memory/drafts')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || result?.error) throw new Error(result?.error || `${response.status} ${response.statusText}`);
        if (current) setDrafts(Array.isArray(result?.drafts) ? result.drafts : []);
      })
      .catch((error) => {
        if (current) setDraftError(String(error));
      })
      .finally(() => {
        if (current) setDraftLoading(false);
      });
    return () => { current = false; };
  }, [tab, projectFetch, draftReload]);

  const reviewDraft = async (id: string, action: DraftAction, targetType?: string) => {
    setReviewingDraftId(id);
    setDraftError(null);
    setDraftNotice('');
    try {
      const reviewed = await reviewMemoryDraft(id, action, projectFetch, targetType);
      if (reviewed) {
        setDraftNotice(action === 'confirm' ? 'Draft confirmed.' : 'Draft discarded.');
        setDraftReload((value) => value + 1);
      }
    } catch (error) {
      setDraftError(`Memory draft review failed: ${String(error)}`);
    } finally {
      setReviewingDraftId(null);
    }
  };

  const runSearch = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    setSearching(true);
    setErr(null);
    try {
      const res = await projectFetch(memorySearchUrl(q, type));
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      setResults(await res.json());
    } catch (ex) {
      setErr(String(ex));
      setResults(null);
    } finally {
      setSearching(false);
      setSearched(true);
    }
  };

  const sdata = summary.data;
  const hasGraph = graph.data && graph.data.nodes?.length > 0;

  return (
    <section className="mem-workspace-content" aria-label="Project knowledge">
      <header className="mem-workspace-heading">
        <h3>Project knowledge</h3>
        <p>Memory records belong to the selected project. Global user preferences live in their separate workspace.</p>
      </header>

      <div className="mem-local-tabs" role="tablist" aria-label="Project knowledge sections" onKeyDown={(event) => handleTabKeyDown(event, PROJECT_TABS.map(([id]) => id), setTab)}>
        {PROJECT_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`memory-project-tab-${id}`}
            data-tab-id={id}
            aria-controls={`memory-project-panel-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            className={`mem-local-tab${tab === id ? ' mem-local-tab--active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {PROJECT_TABS.map(([id]) => <div key={id} id={`memory-project-panel-${id}`} role="tabpanel" aria-labelledby={`memory-project-tab-${id}`} tabIndex={0} hidden={tab !== id}>
        {tab === 'approvals' && id === 'approvals' && <LearningApprovals />}
        {tab === 'overview' && id === 'overview' && <>
          {summary.error && <ErrorBanner text={summary.error} />}
          <header className="mem-panel-heading">
            <h4>Project memory overview</h4>
            <p>Counts include only confirmed and draft records in the selected project.</p>
          </header>
          {!summary.data && !summary.error && <p className="loading" role="status">loading project summary…</p>}
          {sdata && <MemorySummary data={sdata} />}
          <RecallObservability data={recallData.data} />
          {sdata && memorySummaryRows(sdata)[0]?.[1] === 0 && <EmptyState copy="No project memories are recorded for this project yet." />}
        </>}

        {tab === 'search' && id === 'search' && <div aria-live="polite">
          <header className="mem-panel-heading">
            <h4>Find confirmed project memory</h4>
            <p>Search confirmed records in this project only. Legacy project-scoped preferences, atoms, and supernodes remain searchable and are labelled; global user preferences are not included.</p>
          </header>
          <MemorySearchForm query={q} onQueryChange={setQ} type={type} onTypeChange={setType} onSubmit={runSearch} searching={searching} />
          {err && <ErrorBanner text={`Memory search failed: ${err}`} />}
          {results && results.error && <ErrorBanner text={results.error} />}
          {!searched && !searching && <EmptyState copy="Search confirmed memory in this project by text or type." />}
          {results && !results.error && results.results?.length === 0 && <EmptyState copy="No confirmed project matches." hint="try a different query" />}
          {results && !results.error && <MemorySearchResults results={results.results} />}
        </div>}

        {tab === 'graph' && id === 'graph' && <>
          {graph.error && <ErrorBanner text={graph.error} />}
          <header className="mem-panel-heading">
            <h4>Project memory graph</h4>
            <p>Explore confirmed relationships in this project only. User preferences are shown separately.</p>
          </header>
          {!graph.data && !graph.error && <p className="loading" role="status">loading project memory graph…</p>}
          {hasGraph ? <MemoryGraph nodes={graph.data?.nodes} edges={graph.data?.edges} selected={sel} onSelect={setSel as () => void} onChange={graph.refetch} projectOnly />
            : graph.data && graph.data.nodes?.length === 0 ? <EmptyState copy="No confirmed project memories in the graph yet. Save a project decision to get started." /> : null}
        </>}

        {tab === 'drafts' && id === 'drafts' && <>
          <header className="mem-panel-heading">
            <h4>Project memory drafts</h4>
            <p>Review pending drafts for this project. Draft details cannot be edited here.</p>
          </header>
          {draftLoading && <p className="loading" role="status">loading project drafts…</p>}
          {draftError && <ErrorBanner text={draftError} />}
          {draftNotice && <p className="memory-draft-notice" role="status" aria-live="polite">{draftNotice}</p>}
          {drafts && !draftLoading && drafts.length === 0 && <EmptyState copy="No project drafts to review." />}
          {drafts && <MemoryDraftList drafts={drafts} onReview={reviewDraft} reviewingId={reviewingDraftId} />}
        </>}

        {tab === 'legacy-injections' && id === 'legacy-injections' && <>
          <header className="mem-panel-heading">
            <h4>Legacy project injection history</h4>
            <p>This is only older project-context history. Project memories are not injected now.</p>
          </header>
          <MemoryInjections scope="project" historical />
        </>}
      </div>)}
    </section>
  );
}

export function LearningApprovals() {
  const projectFetch = useProjectFetch();
  const [proposals, setProposals] = useState<LearningProposalEntry[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let current = true;
    projectFetch('/api/memory/learning-review').then(async (response) => {
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || response.statusText);
      if (current) setProposals(result.proposals || []);
    }).catch((err) => { if (current) setError(String(err)); });
    return () => { current = false; };
  }, [projectFetch, reload]);
  const review = async (id: string, action: 'approve' | 'reject') => {
    setBusy(id); setError(''); setNotice('');
    try {
      const response = await projectFetch('/api/memory/learning-review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || response.statusText);
      setNotice(`Proposal ${action === 'approve' ? 'approved' : 'rejected'}.`);
      setReload((value) => value + 1);
    } catch (err) { setError(String(err)); } finally { setBusy(null); }
  };
  return <section className="learning-approvals" aria-label="Learning review approvals">
    <header className="learning-approvals-head">
      <div><h4>Learning review approvals</h4>
        <p>Inspect proposed project knowledge before it becomes part of this project.</p></div>
      <p className="learning-approvals-count" aria-live="polite"><strong>{proposals.length}</strong> pending</p>
    </header>
    {error && <ErrorBanner text={error} />}
    {notice && <p role="status">{notice}</p>}
    {!proposals.length && !error && <div className="learning-approvals-empty"><p className="learning-approvals-kicker">Queue clear</p><h5>No proposals awaiting review</h5><p>New learning-review proposals for this project will appear here.</p></div>}
    <ol className="learning-approval-list">{proposals.map((entry) => {
      const proposal = entry.proposal;
      const isMemory = proposal.action === 'save_memory';
      const title = isMemory ? proposal.memory.intent : proposal.skill.name;
      return <li key={entry.id}>
      <article className="learning-approval">
        <div className="learning-approval-copy">
          <div className="learning-approval-meta"><span>{isMemory ? `Memory · ${proposal.memory.type}` : `Skill · ${proposal.action === 'create_skill' ? 'create' : 'update'}`}</span><span className="learning-approval-status">Pending</span></div>
          <h5>{title}</h5>
          <p className="learning-approval-reason"><span>Reason</span>{proposal.reason}</p>
          <div className="learning-approval-summary"><span>{isMemory ? 'Summary' : 'Description'}</span><p>{isMemory ? proposal.memory.summary : proposal.skill.description || proposal.skill.content}</p></div>
          <details className="learning-approval-raw"><summary>Inspect full proposal data</summary><pre>{JSON.stringify(proposal, null, 2)}</pre></details>
        </div>
        <div className="learning-approval-actions" role="group" aria-label={`Review proposal: ${title}`}>
          <button type="button" disabled={Boolean(busy)} onClick={() => review(entry.id, 'approve')}>Approve</button>
          <button type="button" disabled={Boolean(busy)} onClick={() => review(entry.id, 'reject')}>Reject</button>
        </div>
      </article>
    </li>;
    })}</ol>
  </section>;
}

export function Memory() {
  const [workspace, setWorkspace] = useState('project');
  const [projectTab, setProjectTab] = useState('overview');
  const [preferencesTab, setPreferencesTab] = useState('library');

  return (
    <section id="memory" className="memory-page" aria-label="Memory">
      <h2 className="section-title">Memory</h2>
      <div className="mem-workspace-switch" role="tablist" aria-label="Memory workspaces" onKeyDown={(event) => handleTabKeyDown(event, WORKSPACES.map(([id]) => id), setWorkspace)}>
        {WORKSPACES.map(([id, label, description]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`memory-workspace-tab-${id}`}
            data-tab-id={id}
            aria-controls={`memory-workspace-panel-${id}`}
            aria-selected={workspace === id}
            tabIndex={workspace === id ? 0 : -1}
            className={`mem-workspace-tab${workspace === id ? ' mem-workspace-tab--active' : ''}`}
            onClick={() => setWorkspace(id)}
          >
            <span className="mem-workspace-tab-label">{label}</span>
            <span className="mem-workspace-tab-description">{description}</span>
            <span className={`mem-workspace-scope mem-workspace-scope--${id}`}>
              {id === 'project' ? 'Selected project' : 'Global · read-only'}
            </span>
          </button>
        ))}
      </div>

      {WORKSPACES.map(([id]) => <div key={id} id={`memory-workspace-panel-${id}`} role="tabpanel" aria-labelledby={`memory-workspace-tab-${id}`} tabIndex={0} hidden={workspace !== id}>
        {workspace === id && (id === 'project'
          ? <ProjectKnowledge tab={projectTab} setTab={setProjectTab} />
          : <MemoryPreferences tab={preferencesTab} setTab={setPreferencesTab} />)}
      </div>)}
    </section>
  );
}
