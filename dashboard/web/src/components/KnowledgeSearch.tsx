import { useRef, useState, type FormEvent } from 'react';
import { memorySearchUrl } from './Memory.tsx';
import { loadMemoryPreferences } from './MemoryPreferences.tsx';
import { filterSkills } from './Skills.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';

type SourceId = 'tracker' | 'decisions' | 'documents' | 'memory' | 'preferences' | 'skills';
type SourceStatus = 'idle' | 'loading' | 'ready' | 'error';
type ProjectFetch = (input: string, options?: RequestInit) => Promise<Response>;
type PreferenceRecord = Awaited<ReturnType<typeof loadMemoryPreferences>>[number];
type SkillSummary = Parameters<typeof filterSkills>[0][number];

interface SourceGroup {
  id: SourceId;
  label: string;
  scope: string;
  route: string;
  action: string;
}

interface SearchResult {
  id: string;
  title: string;
  detail?: string;
  scope?: string;
}

interface SourceState {
  status: SourceStatus;
  results: SearchResult[];
  error?: string;
}

type SourceStates = Record<SourceId, SourceState>;
type SourceUpdate = (id: SourceId, state: SourceState) => void;
type SelectRoute = (route: string) => void;

const SEARCH_STATE_CLASS = 'mt-[0.55rem] mb-0 text-[0.7rem] [overflow-wrap:anywhere]';
const RESULTS_SCOPE_CLASS = 'flex-none font-mono font-[500] text-[0.58rem] leading-[normal] text-healthy uppercase';

interface TrackerRow {
  skill?: unknown;
  status?: unknown;
  proof?: unknown;
  change?: unknown;
}

interface DecisionRecord {
  statement?: unknown;
  file?: unknown;
}

interface MemoryRecord {
  id?: unknown;
  type?: unknown;
  intent?: unknown;
  summary?: unknown;
  tags?: unknown;
}

interface TrackerPayload {
  rows?: TrackerRow[];
}

interface DecisionsPayload {
  decisions?: DecisionRecord[];
}

interface TreePayload {
  files?: unknown[];
}

interface MemoryPayload {
  results?: MemoryRecord[];
}

interface SkillsPayload {
  global?: SkillSummary[];
  project?: SkillSummary[];
}

const SOURCE_GROUPS: SourceGroup[] = [
  { id: 'tracker', label: 'Specs · Project tracker', scope: 'Project', route: 'specs', action: 'Open Specs' },
  { id: 'decisions', label: 'Specs · Pending decisions', scope: 'Project', route: 'specs', action: 'Open Specs' },
  { id: 'documents', label: 'Specs · Documents', scope: 'Project', route: 'specs', action: 'Open Specs' },
  { id: 'memory', label: 'Project Memory', scope: 'Project', route: 'memory', action: 'Open Project Memory' },
  { id: 'preferences', label: 'User preferences', scope: 'Global', route: 'memory', action: 'Open User preferences' },
  { id: 'skills', label: 'Skills', scope: 'Global and Project', route: 'skills', action: 'Open Skills' },
];

function sourcesWithStatus(status: SourceStatus): SourceStates {
  return Object.fromEntries(
    SOURCE_GROUPS.map(({ id }): [SourceId, SourceState] => [id, { status, results: [] }]),
  ) as SourceStates;
}

const INITIAL_SOURCES = sourcesWithStatus('idle');

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function matches(query: string, ...values: unknown[]): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return false;
  return values.flat(Infinity).some((value) => text(value).toLocaleLowerCase().includes(needle));
}

function concise(value: unknown, limit = 190): string {
  const content = text(value).replace(/\s+/g, ' ').trim();
  return content.length > limit ? `${content.slice(0, limit).trimEnd()}…` : content;
}

function documentTitle(path: string): string {
  return path.split('/').pop()?.replace(/\.md$/i, '') || path;
}

function errorMessage(error: unknown): string {
  return (error as Error | null)?.message || String(error);
}

async function projectJson<T>(projectFetch: ProjectFetch, url: string): Promise<T> {
  const response = await projectFetch(url);
  const data = await response.json() as T & { error?: string };
  if (!response.ok || data?.error) throw new Error(data?.error || `${response.status} ${response.statusText}`);
  return data;
}

function trackerResults(data: TrackerPayload, query: string): SearchResult[] {
  if (!Array.isArray(data?.rows)) throw new Error('Invalid Specs tracker response.');
  return data.rows
    .filter((row) => matches(query, row?.skill, row?.status, row?.proof, row?.change))
    .map((row, index) => ({
      id: `tracker-${index}`,
      title: text(row?.skill) || 'Untitled tracker row',
      detail: concise([
        row?.status && `Status: ${row.status}`,
        row?.proof && `Proof: ${row.proof}`,
        row?.change && `Change: ${row.change}`,
      ].filter(Boolean).join(' · ')),
    }));
}

function decisionResults(data: DecisionsPayload, query: string): SearchResult[] {
  if (!Array.isArray(data?.decisions)) throw new Error('Invalid pending decisions response.');
  return data.decisions
    .filter((decision) => matches(query, decision?.statement, decision?.file))
    .map((decision, index) => ({
      id: `decision-${index}`,
      title: text(decision.statement) || 'Pending decision',
      detail: text(decision.file),
    }));
}

function documentResults(data: TreePayload, query: string): SearchResult[] {
  if (!Array.isArray(data?.files)) throw new Error('Invalid Specs tree response.');
  return data.files
    .filter((path): path is string => typeof path === 'string')
    .filter((path) => matches(query, documentTitle(path), path))
    .map((path) => ({ id: path, title: documentTitle(path), detail: path }));
}

function memoryResults(data: MemoryPayload, query: string): SearchResult[] {
  if (!Array.isArray(data?.results)) throw new Error('Invalid project memory search response.');
  return data.results
    .filter((record) => matches(query, record?.intent, record?.summary, record?.type, record?.tags))
    .map((record, index) => ({
      id: text(record?.id) || `memory-${index}`,
      title: text(record?.intent) || text(record?.type) || 'Untitled memory record',
      detail: concise([
        record?.type && `Type: ${record.type}`,
        record?.summary,
      ].filter(Boolean).join(' · ')),
    }));
}

function preferenceResults(records: PreferenceRecord[], query: string): SearchResult[] {
  return records
    .filter((record) => matches(query, record?.intent, record?.summary, record?.category, record?.tags))
    .map((record, index) => ({
      id: text(record?.id) || `preference-${index}`,
      title: text(record?.intent) || 'Untitled preference',
      detail: concise([
        record?.summary,
        record?.category && `Category: ${record.category}`,
        record?.status && `Status: ${record.status}`,
      ].filter(Boolean).join(' · ')),
    }));
}

function skillResults(data: SkillsPayload, query: string): SearchResult[] {
  if (!Array.isArray(data?.global) || !Array.isArray(data?.project)) {
    throw new Error('Invalid skills library response.');
  }
  return (['global', 'project'] as const).flatMap((scope) => filterSkills(data[scope] ?? [], query)
    .map((skill) => ({
      id: `${scope}:${skill.name}`,
      title: text(skill.name) || 'Untitled skill',
      detail: concise([skill.category, skill.description].filter(Boolean).join(' · ')),
      scope: scope === 'global' ? 'Global' : 'Project',
    })));
}

export async function runKnowledgeSearch(
  query: string,
  projectFetch: ProjectFetch,
  onSourceUpdate: SourceUpdate,
  preferencesLoader: typeof loadMemoryPreferences = loadMemoryPreferences,
): Promise<void> {
  const term = query.trim();
  const sources: [SourceId, () => Promise<SearchResult[]>][] = [
    ['tracker', async () => trackerResults(await projectJson<TrackerPayload>(projectFetch, '/api/specs/tracker'), term)],
    ['decisions', async () => decisionResults(await projectJson<DecisionsPayload>(projectFetch, '/api/decisions/pending'), term)],
    ['documents', async () => documentResults(await projectJson<TreePayload>(projectFetch, '/api/specs/tree'), term)],
    ['memory', async () => memoryResults(await projectJson<MemoryPayload>(projectFetch, memorySearchUrl(term)), term)],
    ['preferences', async () => preferenceResults(await preferencesLoader({ query: term, status: 'all' }), term)],
    ['skills', async () => skillResults(await projectJson<SkillsPayload>(projectFetch, '/api/skills'), term)],
  ];

  await Promise.all(sources.map(async ([id, load]) => {
    try {
      onSourceUpdate(id, { status: 'ready', results: await load() });
    } catch (error) {
      onSourceUpdate(id, { status: 'error', results: [], error: errorMessage(error) });
    }
  }));
}

function SourceResults({ source, state, query, onSelect }: {
  source: SourceGroup;
  state: SourceState;
  query: string;
  onSelect?: SelectRoute;
}) {
  const scopeFor = SOURCE_GROUPS.find(({ id }) => id === source.id)?.scope;
  return (
    <section className="min-w-0 border border-[color:var(--hairline)] bg-canvas p-[0.65rem]" aria-label={`${source.label} results`}>
      <header className="flex items-start justify-between gap-2 border-b border-[color:var(--hairline)] pb-[0.4rem] [&_h3]:min-w-0 [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[0.78rem] [&_h3]:leading-[1.35] [&_h3]:[overflow-wrap:anywhere]">
        <h3>{source.label}</h3>
        <span className={RESULTS_SCOPE_CLASS}>{scopeFor}</span>
      </header>
      {state.status === 'loading' && <p className={SEARCH_STATE_CLASS} role="status">Searching {source.label}…</p>}
      {state.status === 'error' && <p className={`${SEARCH_STATE_CLASS} text-critical`} role="alert">Unable to search {source.label}: {state.error}</p>}
      {state.status === 'ready' && state.results.length === 0 && (
        <p className={SEARCH_STATE_CLASS} role="status">No {source.label} results match “{query}”.</p>
      )}
      {state.status === 'ready' && state.results.length > 0 && (
        <ul className="list-none m-0 p-0 [&>li+li]:border-t [&>li+li]:border-[color:var(--hairline)]">
          {state.results.map((result) => (
            <li key={result.id}>
              <article className="min-w-0 py-[0.5rem] [&>a]:flex [&>a]:items-baseline [&>a]:justify-between [&>a]:gap-2 [&>a]:text-ink [&>a]:font-display [&>a]:font-[600] [&>a]:text-[0.74rem] [&>a]:leading-[1.35] [&>a]:[overflow-wrap:anywhere] [&>a]:decoration-[color:var(--hairline)] [&>a]:underline-offset-[0.18em] [&>a:hover]:text-[color:var(--guarana)] [&>a:focus-visible]:text-[color:var(--guarana)] [&>p]:mt-[0.25rem] [&>p]:mb-0 [&>p]:text-[0.68rem] [&>p]:opacity-[0.78] [&>p]:[overflow-wrap:anywhere]">
                {result.scope && <span className={RESULTS_SCOPE_CLASS}>{result.scope}</span>}
                <a
                  href={`#/${source.route}`}
                  aria-label={`${source.action}: ${result.title}`}
                  onClick={onSelect ? (event) => {
                    event.preventDefault();
                    onSelect(source.route);
                  } : undefined}
                >
                  <span>{result.title}</span>
                  <span className="flex-none font-mono font-[500] text-[0.56rem] leading-[normal] text-[color:var(--guarana)]">{source.action}</span>
                </a>
                {result.detail && <p>{result.detail}</p>}
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function KnowledgeResults({ sources, query, onSelect }: {
  sources: SourceStates;
  query: string;
  onSelect?: SelectRoute;
}) {
  return (
    <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0.65rem] [@media(max-width:520px)]:grid-cols-[minmax(0,1fr)]" aria-label={`Search results for ${query}`}>
      {SOURCE_GROUPS.map((source) => (
        <SourceResults key={source.id} source={source} state={sources[source.id]} query={query} onSelect={onSelect} />
      ))}
    </div>
  );
}

export function KnowledgeSearch({ onSelect }: { onSelect?: SelectRoute }) {
  const projectFetch = useProjectFetch();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [sources, setSources] = useState<SourceStates>(INITIAL_SOURCES);
  const [hasSearched, setHasSearched] = useState(false);
  const searchVersion = useRef(0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = query.trim();
    if (!term) return;
    const version = ++searchVersion.current;
    setSubmittedQuery(term);
    setHasSearched(true);
    setSources(sourcesWithStatus('loading'));
    void runKnowledgeSearch(term, projectFetch, (id, result) => {
      if (version === searchVersion.current) {
        setSources((current) => ({ ...current, [id]: result }));
      }
    });
  };

  return (
    <section className="min-w-0 mt-4 mb-[1.25rem]" aria-labelledby="knowledge-search-title">
      <header className="mb-[0.65rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[650] [&_h2]:text-[1rem] [&_h2]:leading-[1.3] [&_p]:max-w-[68ch] [&_p]:mt-[0.25rem] [&_p]:mb-0 [&_p]:text-[0.76rem] [&_p]:opacity-[0.76]">
        <h2 id="knowledge-search-title">Search knowledge</h2>
        <p>Search project records and documents alongside confirmed global preferences and skills. Reads happen only when submitted.</p>
      </header>
      <form className="grid gap-[0.35rem] mb-[0.8rem] [&>label]:font-mono [&>label]:font-[600] [&>label]:text-[0.7rem] [&>label]:leading-[normal] [&>div]:flex [&>div]:flex-wrap [&>div]:gap-[0.45rem] [&_input]:flex-[1_1_18rem] [&_input]:min-w-0 [&_input]:min-h-[2.65rem] [&_input]:border [&_input]:border-[color:var(--hairline)] [&_input]:bg-paper [&_input]:text-ink [&_input]:px-[0.7rem] [&_input]:py-[0.55rem] [&_button]:min-h-[2.65rem] [&_button]:border [&_button]:border-ink [&_button]:bg-rail [&_button]:text-rail-ink [&_button]:px-4 [&_button]:py-[0.45rem] [&_button]:font-mono [&_button]:font-[600] [&_button]:text-[0.72rem] [&_button]:leading-[normal] [&_button]:cursor-pointer [&_button:hover]:border-[color:var(--guarana)] [@media(max-width:520px)]:[&_input]:basis-full [@media(max-width:520px)]:[&_button]:w-full" onSubmit={submit}>
        <label htmlFor="knowledge-search-input">Search all knowledge sources</label>
        <div>
          <input
            id="knowledge-search-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Title, path, statement, or keyword"
            required
          />
          <button type="submit">Search</button>
        </div>
      </form>
      {hasSearched && <KnowledgeResults sources={sources} query={submittedQuery} onSelect={onSelect} />}
    </section>
  );
}
