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

const PAGE_CLASS = 'min-w-0 [&>[role=tabpanel]]:min-w-0 motion-reduce:[&_*]:[scroll-behavior:auto] motion-reduce:[&_*]:[transition-duration:0.01ms!important] motion-reduce:[&_*]:[animation-duration:0.01ms!important] motion-reduce:[&_*::before]:[transition-duration:0.01ms!important] motion-reduce:[&_*::before]:[animation-duration:0.01ms!important] motion-reduce:[&_*::after]:[transition-duration:0.01ms!important] motion-reduce:[&_*::after]:[animation-duration:0.01ms!important]';
const SECTION_TITLE_CLASS = 'mt-6 mb-3 mx-0 border-b border-[color:var(--hairline)] pb-[0.3rem] font-display text-[1.05rem] font-[700] uppercase tracking-[0.06em]';
const WORKSPACE_SWITCH_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] m-0 mb-4 border-t-2 border-t-ink border-b border-b-ink';
const WORKSPACE_TAB_CLASS = 'grid content-start gap-[0.32rem] min-w-0 border-0 border-b-4 border-b-transparent pt-[0.75rem] px-[0.65rem] pb-[0.8rem] bg-transparent text-ink text-left cursor-pointer hover:bg-hover [&+&]:border-l [&+&]:border-l-[color:var(--hairline)] focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const WORKSPACE_TAB_ACTIVE_CLASS = 'grid content-start gap-[0.32rem] min-w-0 border-0 border-b-4 border-b-[color:var(--guarana)] [&:last-child]:border-b-[color:var(--global-accent)] pt-[0.75rem] px-[0.65rem] pb-[0.8rem] bg-transparent text-ink text-left cursor-pointer hover:bg-hover [&+&]:border-l [&+&]:border-l-[color:var(--hairline)] [&>span:first-child]:text-[color:var(--guarana)] [&:last-child>span:first-child]:text-[color:var(--global-accent)] focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const WORKSPACE_HEADING_CLASS = 'm-0 mb-[0.65rem] border-b border-[color:var(--hairline)] pb-[0.55rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[1.02rem] [&_h3]:leading-[normal] [&_p]:max-w-[48rem] [&_p]:mt-[0.2rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:text-[0.74rem] [&_p]:opacity-[0.72]';
const LOCAL_TABS_CLASS = 'flex flex-wrap gap-[0.1rem_0.65rem] m-0 mb-[0.9rem] border-b border-[color:var(--hairline)]';
const LOCAL_TAB_CLASS = 'min-w-0 border-0 border-b-2 border-b-transparent mb-[-1px] pt-[0.38rem] px-[0.25rem] pb-[0.48rem] bg-transparent text-ink [font:0.69rem_var(--mono)] text-left cursor-pointer hover:border-b-ink focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const LOCAL_TAB_ACTIVE_CLASS = 'min-w-0 border-0 border-b-2 border-b-[color:var(--guarana)] mb-[-1px] pt-[0.38rem] px-[0.25rem] pb-[0.48rem] bg-transparent text-[color:var(--guarana)] [font:0.69rem_var(--mono)] text-left cursor-pointer hover:border-b-ink focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const PANEL_HEADING_CLASS = 'm-0 mb-[0.8rem] border-b border-[color:var(--hairline)] pb-[0.55rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[1.12rem] [&_h3]:leading-[normal] [&_h3]:tracking-[-0.02em] [&_h4]:m-0 [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[1.12rem] [&_h4]:leading-[normal] [&_h4]:tracking-[-0.02em] [&_p]:max-w-[46rem] [&_p]:mt-[0.2rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:text-[0.76rem] [&_p]:opacity-[0.74]';

const DRAFT_NOTICE_CLASS = 'text-[color:var(--leaf)] font-mono text-[0.72rem] leading-[normal]';
const APPROVALS_CLASS = 'min-w-0';
const APPROVALS_HEAD_CLASS = 'flex items-start justify-between gap-[0.8rem] border-b-2 border-b-ink mb-[0.4rem] pt-[0.2rem] pb-[0.65rem] [&_h4]:my-[0.15rem] [&_h4]:font-display [&_h4]:font-[650] [&_h4]:text-[1.05rem] [&_h4]:leading-[normal] [&>div>p:last-child]:mt-[0.2rem] [&>div>p:last-child]:mb-0 [&>div>p:last-child]:text-[0.75rem]';
// Pinned exact by the test suite: styled by the legacy rule in style.css.
const APPROVALS_COUNT_CLASS = 'learning-approvals-count';
const APPROVALS_LIST_CLASS = 'list-none m-0 p-0 [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)]';
const APPROVAL_CLASS = 'min-w-0 grid grid-cols-[minmax(0,1fr)_9rem] gap-[1.2rem] border-l-[3px] border-l-[color:var(--guarana)] pt-4 pb-4 pl-[0.9rem] [&_:focus-visible]:[outline:2px_solid_var(--guarana)] [&_:focus-visible]:outline-offset-2 [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:700px)]:gap-[0.7rem]';
const APPROVAL_LABEL_CLASS = 'block mb-[0.12rem] text-ink opacity-[0.68] [font:0.62rem/1.4_var(--mono)]';
const APPROVAL_TEXT_CLASS = 'my-[0.4rem] text-[0.76rem] leading-[1.5] [overflow-wrap:anywhere]';
const APPROVAL_ACTIONS_CLASS = 'flex flex-col items-stretch gap-[0.45rem] [&_button]:min-h-[2.65rem] [&_button]:border [&_button]:border-ink [&_button]:bg-rail [&_button]:text-rail-ink [&_button]:py-[0.45rem] [&_button]:px-[0.7rem] [&_button]:[font:600_0.7rem_var(--display)] [&_button]:cursor-pointer [&_button:last-child]:bg-transparent [&_button:last-child]:text-ink [&_button:hover:not(:disabled)]:border-[color:var(--guarana)] [&_button:hover:not(:disabled)]:text-[color:var(--guarana)] [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-[0.55] [@media(max-width:700px)]:flex-row [@media(max-width:700px)]:flex-wrap [@media(max-width:700px)]:[&_button]:flex-[1_1_7rem]';
const EMPTY_APPROVALS_CLASS = 'mt-[0.8rem] py-[0.75rem] px-[0.9rem] border-l-[3px] border-l-[color:var(--leaf)] bg-canvas [&_h5]:my-[0.2rem] [&_h5]:font-display [&_h5]:font-[650] [&_h5]:text-[0.9rem] [&_h5]:leading-[normal] [&>p:last-child]:mt-[0.2rem] [&>p:last-child]:mb-0 [&>p:last-child]:text-[0.75rem]';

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
    <section className="min-w-0 [&>[role=tabpanel]]:min-w-0" aria-label="Project knowledge">
      <header className={WORKSPACE_HEADING_CLASS}>
        <h3>Project knowledge</h3>
        <p>Memory records belong to the selected project. Global user preferences live in their separate workspace.</p>
      </header>

      <div className={LOCAL_TABS_CLASS} role="tablist" aria-label="Project knowledge sections" onKeyDown={(event) => handleTabKeyDown(event, PROJECT_TABS.map(([id]) => id), setTab)}>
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
            className={tab === id ? LOCAL_TAB_ACTIVE_CLASS : LOCAL_TAB_CLASS}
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
          <header className={PANEL_HEADING_CLASS}>
            <h4>Project memory overview</h4>
            <p>Counts include only confirmed and draft records in the selected project.</p>
          </header>
          {!summary.data && !summary.error && <p className="loading" role="status">loading project summary…</p>}
          {sdata && <MemorySummary data={sdata} />}
          <RecallObservability data={recallData.data} />
          {sdata && memorySummaryRows(sdata)[0]?.[1] === 0 && <EmptyState copy="No project memories are recorded for this project yet." />}
        </>}

        {tab === 'search' && id === 'search' && <div aria-live="polite">
          <header className={PANEL_HEADING_CLASS}>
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
          <header className={PANEL_HEADING_CLASS}>
            <h4>Project memory graph</h4>
            <p>Explore confirmed relationships in this project only. User preferences are shown separately.</p>
          </header>
          {!graph.data && !graph.error && <p className="loading" role="status">loading project memory graph…</p>}
          {hasGraph ? <MemoryGraph nodes={graph.data?.nodes} edges={graph.data?.edges} selected={sel} onSelect={setSel as () => void} onChange={graph.refetch} projectOnly />
            : graph.data && graph.data.nodes?.length === 0 ? <EmptyState copy="No confirmed project memories in the graph yet. Save a project decision to get started." /> : null}
        </>}

        {tab === 'drafts' && id === 'drafts' && <>
          <header className={PANEL_HEADING_CLASS}>
            <h4>Project memory drafts</h4>
            <p>Review pending drafts for this project. Draft details cannot be edited here.</p>
          </header>
          {draftLoading && <p className="loading" role="status">loading project drafts…</p>}
          {draftError && <ErrorBanner text={draftError} />}
          {draftNotice && <p className={DRAFT_NOTICE_CLASS} role="status" aria-live="polite">{draftNotice}</p>}
          {drafts && !draftLoading && drafts.length === 0 && <EmptyState copy="No project drafts to review." />}
          {drafts && <MemoryDraftList drafts={drafts} onReview={reviewDraft} reviewingId={reviewingDraftId} />}
        </>}

        {tab === 'legacy-injections' && id === 'legacy-injections' && <>
          <header className={PANEL_HEADING_CLASS}>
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
  return <section className={APPROVALS_CLASS} aria-label="Learning review approvals">
    <header className={APPROVALS_HEAD_CLASS}>
      <div><h4>Learning review approvals</h4>
        <p>Inspect proposed project knowledge before it becomes part of this project.</p></div>
      <p className={APPROVALS_COUNT_CLASS} aria-live="polite"><strong>{proposals.length}</strong> pending</p>
    </header>
    {error && <ErrorBanner text={error} />}
    {notice && <p role="status">{notice}</p>}
    {!proposals.length && !error && <div className={EMPTY_APPROVALS_CLASS}><p className="text-ink opacity-[0.68] [font:0.62rem/1.4_var(--mono)]">Queue clear</p><h5>No proposals awaiting review</h5><p>New learning-review proposals for this project will appear here.</p></div>}
    <ol className={APPROVALS_LIST_CLASS}>{proposals.map((entry) => {
      const proposal = entry.proposal;
      const isMemory = proposal.action === 'save_memory';
      const title = isMemory ? proposal.memory.intent : proposal.skill.name;
      return <li key={entry.id}>
      <article className={APPROVAL_CLASS}>
        <div className="min-w-0">
          <div className="learning-approval-meta flex flex-wrap gap-[0.35rem_0.8rem] text-ink opacity-[0.68] [font:0.62rem/1.4_var(--mono)]"><span>{isMemory ? `Memory · ${proposal.memory.type}` : `Skill · ${proposal.action === 'create_skill' ? 'create' : 'update'}`}</span><span className="text-[color:var(--guarana)] font-[600]">Pending</span></div>
          <h5 className="mt-[0.35rem] mb-[0.65rem] font-display font-[650] text-[1rem] leading-[1.3] [overflow-wrap:anywhere]">{title}</h5>
          <p className={APPROVAL_TEXT_CLASS}><span className={APPROVAL_LABEL_CLASS}>Reason</span>{proposal.reason}</p>
          <div className={`learning-approval-summary ${APPROVAL_TEXT_CLASS} [&>p]:m-0 [&>p]:[overflow-wrap:anywhere]`}><span className={APPROVAL_LABEL_CLASS}>{isMemory ? 'Summary' : 'Description'}</span><p>{isMemory ? proposal.memory.summary : proposal.skill.description || proposal.skill.content}</p></div>
          <details className="learning-approval-raw"><summary>Inspect full proposal data</summary><pre>{JSON.stringify(proposal, null, 2)}</pre></details>
        </div>
        <div className={APPROVAL_ACTIONS_CLASS} role="group" aria-label={`Review proposal: ${title}`}>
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
    <section id="memory" className={PAGE_CLASS} aria-label="Memory">
      <h2 className={SECTION_TITLE_CLASS}>Memory</h2>
      <div className={WORKSPACE_SWITCH_CLASS} role="tablist" aria-label="Memory workspaces" onKeyDown={(event) => handleTabKeyDown(event, WORKSPACES.map(([id]) => id), setWorkspace)}>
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
            className={workspace === id ? WORKSPACE_TAB_ACTIVE_CLASS : WORKSPACE_TAB_CLASS}
            onClick={() => setWorkspace(id)}
          >
            <span className="mem-workspace-tab-label">{label}</span>
            <span className="max-w-[30rem] text-ink [font:0.66rem/1.45_var(--mono)] opacity-[0.72] [overflow-wrap:anywhere]">{description}</span>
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
