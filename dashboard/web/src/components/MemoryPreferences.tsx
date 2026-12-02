import { useEffect, useState, type ReactNode } from 'react';
import { fmtTs, type Timestamp } from '../lib/format.ts';
import { EmptyState, ErrorBanner, handleTabKeyDown } from './common.tsx';
import { MemoryGraph } from './MemoryGraph.tsx';
import { MemoryInjections } from './MemoryInjections.tsx';

type PreferenceFilters = { query?: string; category?: string; status?: string };
type MemoryPreference = {
  id?: string | number;
  intent?: string;
  category?: string;
  status?: string;
  priority?: string;
  summary?: string;
  tags?: string[];
  ts?: Timestamp;
};
type MemoryPreferenceGroup = [string, MemoryPreference[]];
type MemoryGraphData = { nodes: unknown[]; edges: unknown[] };
type MemoryPreferencesProps = { tab?: string; setTab?: (tab: string) => void };

export const MEMORY_PREFERENCE_CATEGORIES = ['agent_behavior', 'workflow', 'communication', 'general'];
const PREFERENCE_TABS = [
  ['library', 'Preference library'],
  ['graph', 'Preference graph'],
  ['injection-history', 'Injection history'],
];
const noop: (tab: string) => void = () => {};

const WORKSPACE_HEADING_CLASS = 'm-0 mb-[0.65rem] border-b border-[color:var(--hairline)] pb-[0.55rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[1.02rem] [&_h3]:leading-[normal] [&_p]:max-w-[48rem] [&_p]:mt-[0.2rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:text-[0.74rem] [&_p]:opacity-[0.72]';
const LOCAL_TABS_CLASS = 'flex flex-wrap gap-[0.1rem_0.65rem] m-0 mb-[0.9rem] border-b border-[color:var(--hairline)]';
const LOCAL_TAB_CLASS = 'min-w-0 border-0 border-b-2 border-b-transparent mb-[-1px] pt-[0.38rem] px-[0.25rem] pb-[0.48rem] bg-transparent text-ink [font:0.69rem_var(--mono)] text-left cursor-pointer hover:border-b-ink focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const LOCAL_TAB_ACTIVE_CLASS = 'min-w-0 border-0 border-b-2 border-b-[color:var(--global-accent)] mb-[-1px] pt-[0.38rem] px-[0.25rem] pb-[0.48rem] bg-transparent text-[color:var(--global-accent)] [font:0.69rem_var(--mono)] text-left cursor-pointer hover:border-b-ink focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 focus-visible:z-[1]';
const PANEL_HEADING_CLASS = 'm-0 mb-[0.8rem] border-b border-[color:var(--hairline)] pb-[0.55rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[1.12rem] [&_h3]:leading-[normal] [&_h3]:tracking-[-0.02em] [&_h4]:m-0 [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[1.12rem] [&_h4]:leading-[normal] [&_h4]:tracking-[-0.02em] [&_p]:max-w-[46rem] [&_p]:mt-[0.2rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:text-[0.76rem] [&_p]:opacity-[0.74]';
const FILTERS_CLASS = 'flex flex-wrap items-end gap-[0.55rem_0.8rem] min-w-0 m-0 mb-[0.8rem] border-b border-[color:var(--hairline)] p-0 pb-[0.7rem] [&_label]:grid [&_label]:flex-[1_1_11rem] [&_label]:min-w-0 [&_label]:gap-[0.2rem] [&_label]:text-[color:var(--global-accent)] [&_label]:[font:0.66rem_var(--mono)] [&_input]:w-full [&_input]:min-w-0 [&_input]:max-w-full [&_input]:border [&_input]:border-[color:var(--global-accent)] [&_input]:rounded-none [&_input]:py-[0.3rem] [&_input]:px-[0.4rem] [&_input]:bg-transparent [&_input]:text-ink [&_input]:[font:0.72rem_var(--mono)] [&_select]:w-full [&_select]:min-w-0 [&_select]:max-w-full [&_select]:border [&_select]:border-[color:var(--global-accent)] [&_select]:rounded-none [&_select]:py-[0.3rem] [&_select]:px-[0.4rem] [&_select]:bg-transparent [&_select]:text-ink [&_select]:[font:0.72rem_var(--mono)] [&_input:focus-visible]:[outline:2px_solid_var(--guarana)] [&_input:focus-visible]:outline-offset-2 [&_input:focus-visible]:z-[1] [&_select:focus-visible]:[outline:2px_solid_var(--guarana)] [&_select:focus-visible]:outline-offset-2 [&_select:focus-visible]:z-[1]';
const GROUP_CLASS = 'min-w-0 mt-4 mb-0 mx-0';
const GROUP_HEADING_CLASS = 'flex flex-wrap items-baseline justify-between gap-[0.25rem_1rem] border-b border-[color:var(--global-accent)] pt-[0.2rem] px-[0.25rem] pb-[0.4rem] text-[color:var(--global-accent)] [&_h5]:m-0 [&_h5]:font-display [&_h5]:font-[600] [&_h5]:text-[0.83rem] [&_h5]:leading-[normal] [&_h5]:capitalize [&>span]:font-mono [&>span]:text-[0.63rem] [&>span]:leading-[normal]';
const PREFERENCE_LIST_CLASS = 'list-none min-w-0 m-0 p-0 border-t border-[color:var(--hairline)] [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)]';
const ENTRY_CLASS = 'min-w-0 py-[0.68rem] px-[0.35rem]';
const ENTRY_HEADING_CLASS = 'flex flex-wrap items-baseline justify-between gap-[0.25rem_0.8rem] [&_h6]:min-w-0 [&_h6]:m-0 [&_h6]:[overflow-wrap:anywhere] [&_h6]:font-display [&_h6]:font-[600] [&_h6]:text-[0.94rem] [&_h6]:leading-[1.35]';
const META_CLASS = 'flex flex-wrap gap-[0.25rem_0.85rem] mt-[0.35rem] mx-0 mb-0 text-[color:var(--global-accent)] font-mono text-[0.63rem] leading-[normal] [&>div]:inline-flex [&>div]:flex-wrap [&>div]:gap-[0.25rem] [&>div]:min-w-0 [&_dt]:uppercase [&_dt]:opacity-[0.65] [&_dd]:m-0 [&_dd]:[overflow-wrap:anywhere]';
const SUMMARY_CLASS = 'mt-[0.45rem] mb-0 mx-0 [overflow-wrap:anywhere] whitespace-pre-wrap [font:0.72rem/1.55_var(--mono)]';
const TAGS_CLASS = 'mt-[0.35rem] mb-0 mx-0 text-[color:var(--global-accent)] font-mono text-[0.62rem] leading-[normal] [overflow-wrap:anywhere] [&>span]:uppercase [&>span]:opacity-[0.65]';


// MemoryInjections is an untyped or loosely typed module; this adapter declares the props this file passes.
const GlobalMemoryInjections = MemoryInjections as unknown as (props: { scope: string }) => ReactNode;

export function memoryPreferencesUrl({ query = '', category = '', status = 'active' }: PreferenceFilters = {}): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (category) params.set('category', category);
  params.set('status', status);
  return `/api/memory/preferences?${params.toString()}`;
}

export async function loadMemoryPreferences(filters: PreferenceFilters, request: typeof fetch = (...args) => globalThis.fetch(...args)): Promise<MemoryPreference[]> {
  const response = await request(memoryPreferencesUrl(filters));
  const result = await response.json();
  if (!response.ok || result?.error) throw new Error(result?.error || `${response.status} ${response.statusText}`);
  return Array.isArray(result?.preferences) ? result.preferences : [];
}

export async function loadMemoryPreferenceGraph(request: typeof fetch = (...args) => globalThis.fetch(...args)): Promise<MemoryGraphData> {
  const response = await request('/api/memory/graph?scope=global', { method: 'GET' });
  const result = await response.json();
  if (!response.ok || result?.error) throw new Error(result?.error || `${response.status} ${response.statusText}`);
  return {
    nodes: Array.isArray(result?.nodes) ? result.nodes : [],
    edges: Array.isArray(result?.edges) ? result.edges : [],
  };
}

export function groupMemoryPreferences(preferences: MemoryPreference[] | null | undefined): MemoryPreferenceGroup[] {
  const groups = new Map(MEMORY_PREFERENCE_CATEGORIES.map((category): MemoryPreferenceGroup => [category, []]));
  for (const preference of Array.isArray(preferences) ? preferences : []) {
    const category = preference.category && MEMORY_PREFERENCE_CATEGORIES.includes(preference.category) ? preference.category : 'general';
    groups.get(category)?.push({ ...preference, category });
  }
  return [...groups].filter(([, entries]) => entries.length > 0);
}

export function MemoryPreferenceRecords({ preferences }: { preferences: MemoryPreference[] | null }) {
  const groups = groupMemoryPreferences(preferences);
  if (!groups.length) return <EmptyState copy="No global preferences match these filters." hint="Change the text, category, or status to browse the confirmed preference library." />;
  return (
    <div className="min-w-0">
      {groups.map(([category, entries]) => (
        <section key={category} className={GROUP_CLASS} aria-labelledby={`memory-preference-category-${category}`}>
          <header className={GROUP_HEADING_CLASS}>
            <h5 id={`memory-preference-category-${category}`}>{category.replaceAll('_', ' ')}</h5>
            <span>{entries.length} {entries.length === 1 ? 'preference' : 'preferences'}</span>
          </header>
          <ol className={PREFERENCE_LIST_CLASS}>
            {entries.map((preference) => {
              const timestamp = preference.ts == null ? null : new Date(preference.ts);
              const dateTime = timestamp && Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : undefined;
              const tags = Array.isArray(preference.tags) ? preference.tags : [];
              const status = preference.status === 'superseded' ? 'superseded' : 'active';
              return (
                <li key={preference.id}>
                  <article className={ENTRY_CLASS}>
                    <header className={ENTRY_HEADING_CLASS}>
                      <h6>{preference.intent || 'Untitled preference'}</h6>
                      <span className={`memory-preference-status memory-preference-status--${status}`}>{status}</span>
                    </header>
                    <dl className={META_CLASS}>
                      <div><dt>scope</dt><dd>Global</dd></div>
                      <div><dt>category</dt><dd>{category.replaceAll('_', ' ')}</dd></div>
                      {preference.priority && <div><dt>priority</dt><dd>{preference.priority}</dd></div>}
                      <div><dt>timestamp</dt><dd><time dateTime={dateTime}>{fmtTs(preference.ts)}</time></dd></div>
                    </dl>
                    {preference.summary && <p className={SUMMARY_CLASS}>{preference.summary}</p>}
                    {tags.length > 0 && <p className={TAGS_CLASS}><span>tags</span> {tags.join(', ')}</p>}
                  </article>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function MemoryPreferences({ tab = 'library', setTab = noop }: MemoryPreferencesProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('active');
  const [preferences, setPreferences] = useState<MemoryPreference[] | null>(null);
  const [graph, setGraph] = useState<MemoryGraphData | null>(null);
  const [graphSelected, setGraphSelected] = useState<string | null>(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== 'library') return undefined;
    let current = true;
    setLoading(true);
    setError(null);
    setPreferences(null);
    loadMemoryPreferences({ query, category, status })
      .then((entries) => { if (current) setPreferences(entries); })
      .catch((failure) => { if (current) setError(String(failure)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query, category, status, tab]);

  useEffect(() => {
    if (tab !== 'graph') return undefined;
    let current = true;
    setGraphLoading(true);
    setGraphError(null);
    setGraph(null);
    loadMemoryPreferenceGraph()
      .then((result) => { if (current) setGraph(result); })
      .catch((failure) => { if (current) setGraphError(String(failure)); })
      .finally(() => { if (current) setGraphLoading(false); });
    return () => { current = false; };
  }, [tab]);

  return (
    <section className="min-w-0 [&>[role=tabpanel]]:min-w-0" aria-label="User preferences">
      <header className={WORKSPACE_HEADING_CLASS}>
        <h3>User preferences</h3>
        <p>Confirmed global preferences, read-only and independent of the selected project.</p>
      </header>

      <div className={LOCAL_TABS_CLASS} role="tablist" aria-label="User preferences sections" onKeyDown={(event) => handleTabKeyDown(event, PREFERENCE_TABS.map(([id]) => id), setTab)}>
        {PREFERENCE_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`memory-preferences-tab-${id}`}
            data-tab-id={id}
            aria-controls={`memory-preferences-panel-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            className={tab === id ? LOCAL_TAB_ACTIVE_CLASS : LOCAL_TAB_CLASS}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {PREFERENCE_TABS.map(([id]) => <div key={id} id={`memory-preferences-panel-${id}`} role="tabpanel" aria-labelledby={`memory-preferences-tab-${id}`} tabIndex={0} hidden={tab !== id}>
        {id === 'library' && tab === id && <>
          <header className={PANEL_HEADING_CLASS}>
            <h4>Global preference library</h4>
            <p>Browse confirmed user preferences grouped by category. The library is read-only; active preferences are shown first, and superseded records remain inspectable.</p>
          </header>
          <div className={FILTERS_CLASS} role="group" aria-label="Filter global preferences">
            <label>Text
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="search preference text or tags" aria-label="Search global preferences" />
            </label>
            <label>Category
              <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter preferences by category">
                <option value="">all categories</option>
                {MEMORY_PREFERENCE_CATEGORIES.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
              </select>
            </label>
            <label>Status
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter preferences by status">
                <option value="active">active</option>
                <option value="superseded">superseded</option>
                <option value="all">all statuses</option>
              </select>
            </label>
          </div>
          {loading && <p className="loading" role="status">loading global preferences…</p>}
          {error && <ErrorBanner text={`Global preference library failed: ${error}`} />}
          {preferences && !error && <MemoryPreferenceRecords preferences={preferences} />}
        </>}

        {id === 'graph' && tab === id && <>
          <header className={PANEL_HEADING_CLASS}>
            <h4>Global preference graph</h4>
            <p>Explore confirmed global preferences and their relationships. This graph is read-only and independent of the selected project.</p>
          </header>
          {graphLoading && <p className="loading" role="status">loading global preference graph…</p>}
          {graphError && <ErrorBanner text={`Global preference graph failed: ${graphError}`} />}
          {graph && !graphError && <MemoryGraph
            nodes={graph.nodes}
            edges={graph.edges}
            selected={graphSelected}
            onSelect={setGraphSelected}
            globalPreferencesOnly
          />}
        </>}

        {id === 'injection-history' && tab === id && <>
          <header className={PANEL_HEADING_CLASS}>
            <h4>Global preference injection history</h4>
            <p>Historical assistant context containing only confirmed global user preferences.</p>
          </header>
          <GlobalMemoryInjections scope="global" />
        </>}
      </div>)}
    </section>
  );
}
