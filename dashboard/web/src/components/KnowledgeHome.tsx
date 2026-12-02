import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useProjectFetch } from '../lib/projectApi.ts';
import { loadMemoryPreferences } from './MemoryPreferences.tsx';
import { KnowledgeSearch } from './KnowledgeSearch.tsx';

type ProjectFetch = (input: string, options?: RequestInit) => Promise<Response>;
type SelectRoute = (route: string) => void;
type PreferenceRecord = Awaited<ReturnType<typeof loadMemoryPreferences>>[number];
type TrackerRow = { skill?: string; status?: string | null; proof?: string; change?: string };
type Decision = { statement?: string; file?: string };
type MemorySummary = {
  nodes: { total?: number; confirmed?: number; draft?: number; byScope?: { project?: number } };
};
type SkillSummary = { name: string };

type SourceData = {
  tracker: { rows: TrackerRow[] };
  decisions: { decisions: Decision[] };
  documents: { files: string[] };
  memory: MemorySummary;
  skills: { global: SkillSummary[]; project: SkillSummary[] };
  preferences: PreferenceRecord[];
};
type SourceId = keyof SourceData;
type ProjectSourceId = Exclude<SourceId, 'preferences'>;
type SourceState<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };
type KnowledgeSources = { [K in SourceId]: SourceState<SourceData[K]> };
type SourceUpdate = (id: SourceId, state: SourceState<unknown>) => void;

const RECORD_CLASS = 'min-w-0 border-t border-t-ink pt-[0.5rem] px-[0.1rem] pb-[0.65rem]';
const RECORD_TEXT_CLASS = 'my-[0.45rem] text-[0.67rem] leading-[1.4] [overflow-wrap:anywhere]';
const RECORD_NOTE_CLASS = `${RECORD_TEXT_CLASS} opacity-[0.7]`;
const SCOPE_CAPTION_CLASS = 'm-0 mb-[0.12rem] text-ink font-mono text-[0.56rem] leading-[normal] tracking-[0.04em] opacity-[0.68] uppercase';
const LEDGER_TOTAL_CLASS = 'my-[0.35rem] text-[0.72rem] [&_strong]:mr-[0.2rem] [&_strong]:font-mono [&_strong]:font-[650] [&_strong]:text-[1.1rem] [&_strong]:leading-[normal] [&_strong]:tabular-nums';
const LEDGER_META_CLASS = 'block mt-[0.15rem] text-ink font-mono text-[0.58rem] leading-[1.4] opacity-[0.72] [overflow-wrap:anywhere]';
const RECORD_LIST_CLASS = 'mt-[0.45rem] mb-[0.6rem] mx-0 p-0 list-none [&>li]:min-w-0 [&>li]:border-t [&>li]:border-[color:var(--hairline)] [&>li]:py-[0.38rem] [&>li]:text-[0.68rem] [&>li]:[overflow-wrap:anywhere] [&>li>strong]:block [&>li>strong]:font-[600] [&>li>p]:mt-[0.2rem] [&>li>p]:mb-0 [&>li>p]:opacity-[0.76]';
const PATH_LIST_CLASS = `${RECORD_LIST_CLASS} [&_code]:text-[0.61rem] [&_code]:leading-[1.4] [&_code]:font-mono [&_code]:[overflow-wrap:anywhere]`;
const STATUS_COUNTS_CLASS = 'flex flex-wrap gap-[0.3rem_0.7rem] mt-[0.35rem] mb-[0.6rem] mx-0 p-0 list-none [&>li]:flex [&>li]:gap-[0.35rem] [&>li]:items-baseline [&>li]:border-b [&>li]:border-[color:var(--hairline)] [&>li]:py-[0.15rem] [&>li]:px-[0.2rem] [&>li]:font-mono [&>li]:text-[0.62rem] [&>li]:leading-[normal] [&>li]:[overflow-wrap:anywhere] [&>li_strong]:tabular-nums';
const METRICS_CLASS = 'grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[0.35rem] mx-0 my-[0.55rem] [&>div]:min-w-0 [&>div]:border-l [&>div]:border-[color:var(--hairline)] [&>div]:pl-[0.4rem] [&_dt]:font-mono [&_dt]:text-[0.55rem] [&_dt]:leading-[normal] [&_dt]:[overflow-wrap:anywhere] [&_dt]:opacity-[0.7] [&_dd]:m-0 [&_dd]:mt-[0.12rem] [&_dd]:font-mono [&_dd]:font-[650] [&_dd]:text-[1rem] [&_dd]:leading-[normal] [&_dd]:tabular-nums';
const SKILL_SCOPE_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-[0.12rem_0.45rem] border-b border-[color:var(--hairline)] py-[0.35rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[0.72rem] [&_h3]:leading-[normal] [&_p]:mt-[0.12rem] [&_p]:mb-0 [&_p]:text-[0.61rem] [&_p]:opacity-[0.7] [&>strong]:font-mono [&>strong]:font-[650] [&>strong]:text-[1rem] [&>strong]:leading-[normal] [&>strong]:tabular-nums [&>ul]:col-span-full [&>ul]:mx-0 [&>ul]:mt-[0.2rem] [&>ul]:mb-0 [&>ul]:pl-4 [&>ul]:text-[0.64rem] [&>ul]:[overflow-wrap:anywhere]';

const PROJECT_SOURCE_LOADERS: { [K in ProjectSourceId]: (projectFetch: ProjectFetch) => Promise<SourceData[K]> } = {
  tracker: (projectFetch) => projectJson<SourceData['tracker']>(projectFetch, '/api/specs/tracker', (data) => Array.isArray(data?.rows)),
  decisions: (projectFetch) => projectJson<SourceData['decisions']>(projectFetch, '/api/decisions/pending', (data) => Array.isArray(data?.decisions)),
  documents: (projectFetch) => projectJson<SourceData['documents']>(projectFetch, '/api/specs/tree', (data) => Array.isArray(data?.files) && data.files.every((file) => typeof file === 'string')),
  memory: (projectFetch) => projectJson<SourceData['memory']>(projectFetch, '/api/memory/summary?scope=project', (data) => Boolean(data?.nodes && typeof data.nodes === 'object')),
  skills: (projectFetch) => projectJson<SourceData['skills']>(projectFetch, '/api/skills', (data) => Array.isArray(data?.global) && Array.isArray(data?.project)),
};

const PROJECT_SOURCE_IDS = Object.keys(PROJECT_SOURCE_LOADERS) as ProjectSourceId[];
const INITIAL_SOURCES = Object.fromEntries(
  [...PROJECT_SOURCE_IDS, 'preferences'].map((id) => [id, { status: 'loading' }]),
) as KnowledgeSources;

async function projectJson<T>(projectFetch: ProjectFetch, url: string, isValid: (data: T) => boolean): Promise<T> {
  const response = await projectFetch(url);
  const data = await response.json();
  if (!response.ok || data?.error || !isValid(data)) throw new Error('Invalid or unavailable response.');
  return data;
}

async function loadSource<T>(id: SourceId, load: () => Promise<T>, onUpdate: SourceUpdate): Promise<SourceState<T>> {
  let state: SourceState<T>;
  try {
    state = { status: 'ready', data: await load() };
  } catch {
    state = { status: 'error' };
  }
  onUpdate(id, state);
  return state;
}

export async function loadProjectKnowledgeSources(projectFetch: ProjectFetch, onUpdate: SourceUpdate = () => {}) {
  return Object.fromEntries(await Promise.all(PROJECT_SOURCE_IDS.map(async (id): Promise<[ProjectSourceId, SourceState<unknown>]> => [
    id,
    await loadSource<SourceData[ProjectSourceId]>(id, () => PROJECT_SOURCE_LOADERS[id](projectFetch), onUpdate),
  ])));
}

export async function loadGlobalPreferenceSource(
  onUpdate: SourceUpdate = () => {},
  preferencesLoader: typeof loadMemoryPreferences = loadMemoryPreferences,
) {
  return loadSource(
    'preferences',
    async () => {
      const preferences = await preferencesLoader({ status: 'active' });
      if (!Array.isArray(preferences)) throw new Error('Invalid preference response.');
      return preferences;
    },
    onUpdate,
  );
}

function routeLink(route: string, label: string, onSelect?: SelectRoute) {
  return (
    <a
      className="inline-flex items-center max-w-full min-h-8 mt-[0.15rem] border-b border-b-[color:var(--guarana)] py-[0.15rem] text-[color:var(--guarana)] font-mono font-[500] text-[0.61rem] leading-[1.3] no-underline [overflow-wrap:anywhere] hover:text-ink hover:border-b-ink focus-visible:text-ink focus-visible:border-b-ink"
      href={`#/${route}`}
      onClick={onSelect ? (event) => {
        event.preventDefault();
        onSelect(route);
      } : undefined}
    >
      {label}
    </a>
  );
}

function KnowledgeSource<T>({ id, title, scope, state, className = '', children }: {
  id: SourceId;
  title: string;
  scope: string;
  state: SourceState<T>;
  className?: string;
  children: (data: T) => ReactNode;
}) {
  return (
    <section
      className={[RECORD_CLASS, className].filter(Boolean).join(' ')}
      data-knowledge-source={id}
      aria-labelledby={`knowledge-${id}-title`}
    >
      <header className="flex items-start justify-between gap-[0.4rem_0.8rem] mb-[0.35rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[650] [&_h2]:text-[0.9rem] [&_h2]:leading-[1.25] [&_h2]:[overflow-wrap:anywhere]">
        <div>
          <p className={SCOPE_CAPTION_CLASS}>{scope}</p>
          <h2 id={`knowledge-${id}-title`}>{title}</h2>
        </div>
      </header>
      {state.status === 'loading' && <p className={RECORD_TEXT_CLASS} role="status">Loading {title.toLowerCase()}…</p>}
      {state.status === 'error' && (
        <p className={`${RECORD_TEXT_CLASS} text-critical`} role="alert">
          Unable to load {title.toLowerCase()}. Other knowledge sources remain available.
        </p>
      )}
      {state.status === 'ready' && children(state.data)}
    </section>
  );
}

function trackerStatus(row: TrackerRow) {
  return typeof row?.status === 'string' && row.status.trim() ? row.status.trim() : 'Unspecified';
}

function TrackerSnapshot({ data, onSelect }: { data: SourceData['tracker']; onSelect?: SelectRoute }) {
  const rows = data.rows;
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const status = trackerStatus(row);
    counts.set(status, (counts.get(status) || 0) + 1);
  });
  const visibleRows = rows.slice(0, 6);

  return (
    <>
      <p className={LEDGER_TOTAL_CLASS}><strong>{rows.length}</strong> tracked {rows.length === 1 ? 'entry' : 'entries'}</p>
      {counts.size > 0 && (
        <ul className={STATUS_COUNTS_CLASS} aria-label="Tracker rows by recorded status">
          {[...counts].map(([status, count]) => (
            <li key={status}><span>{status}</span><strong>{count}</strong></li>
          ))}
        </ul>
      )}
      {rows.length === 0 ? (
        <p className={RECORD_TEXT_CLASS} role="status">No tracker rows are recorded for this project.</p>
      ) : (
        <>
          <ul className={RECORD_LIST_CLASS} aria-label="Selected-project tracker entries">
            {visibleRows.map((row, index) => (
              <li key={`${row?.skill || 'tracker'}-${index}`}>
                <strong>{row?.skill || 'Tracker entry'}</strong>
                <span className={LEDGER_META_CLASS}>{trackerStatus(row)}</span>
                {(row?.proof || row?.change) && (
                  <p>{[row.proof && `Proof: ${row.proof}`, row.change && `Change: ${row.change}`].filter(Boolean).join(' · ')}</p>
                )}
              </li>
            ))}
          </ul>
          {rows.length > visibleRows.length && <p className={RECORD_NOTE_CLASS}>Showing {visibleRows.length} of {rows.length} tracker entries.</p>}
        </>
      )}
      {routeLink('specs', 'Open implementation tracker', onSelect)}
    </>
  );
}

function DecisionSnapshot({ data, onSelect }: { data: SourceData['decisions']; onSelect?: SelectRoute }) {
  const decisions = data.decisions;
  return (
    <>
      <p className={LEDGER_TOTAL_CLASS}><strong>{decisions.length}</strong> pending {decisions.length === 1 ? 'decision' : 'decisions'}</p>
      {decisions.length === 0 ? (
        <p className={RECORD_TEXT_CLASS} role="status">No pending decisions.</p>
      ) : (
        <ul className={RECORD_LIST_CLASS}>
          {decisions.slice(0, 5).map((decision, index) => (
            <li key={`${decision.file || 'decision'}-${index}`}>
              {decision.statement && <strong>{decision.statement}</strong>}
              {decision.file && <span className={LEDGER_META_CLASS}>{decision.file}</span>}
            </li>
          ))}
        </ul>
      )}
      {decisions.length > 5 && <p className={RECORD_NOTE_CLASS}>Showing 5 of {decisions.length} pending decisions.</p>}
      {routeLink('specs', 'Review pending decisions', onSelect)}
    </>
  );
}

function DocumentSnapshot({ data, onSelect }: { data: SourceData['documents']; onSelect?: SelectRoute }) {
  const files = data.files;
  return (
    <>
      <p className={LEDGER_TOTAL_CLASS}><strong>{files.length}</strong> {files.length === 1 ? 'document path' : 'document paths'}</p>
      {files.length === 0 ? (
        <p className={RECORD_TEXT_CLASS} role="status">No project document paths are available.</p>
      ) : (
        <>
          <ul className={PATH_LIST_CLASS} aria-label="Available project document paths">
            {files.slice(0, 6).map((file) => <li key={file}><code>{file}</code></li>)}
          </ul>
          {files.length > 6 && <p className={RECORD_NOTE_CLASS}>Showing 6 of {files.length} document paths.</p>}
        </>
      )}
      {routeLink('specs', 'Browse project documents', onSelect)}
    </>
  );
}

function ProjectMemorySnapshot({ data, onSelect }: { data: MemorySummary; onSelect?: SelectRoute }) {
  const metrics = [
    ['Project records', data.nodes.byScope?.project ?? data.nodes.total],
    ['Confirmed', data.nodes.confirmed],
    ['Drafts', data.nodes.draft],
  ].filter(([, value]) => typeof value === 'number' && Number.isFinite(value));
  const projectCount = data.nodes.byScope?.project ?? data.nodes.total;

  return (
    <>
      {metrics.length > 0 ? (
        <dl className={METRICS_CLASS} aria-label="Selected-project memory counts">
          {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      ) : (
        <p className={RECORD_TEXT_CLASS} role="status">No project memory counts are available.</p>
      )}
      {projectCount === 0 && <p className={RECORD_TEXT_CLASS} role="status">No project memories are recorded.</p>}
      {routeLink('memory', 'Open Project Memory', onSelect)}
    </>
  );
}

function SkillsSnapshot({ data, onSelect }: { data: SourceData['skills']; onSelect?: SelectRoute }) {
  return (
    <div className="grid gap-[0.2rem]">
      {([
        ['global', 'Global skills', 'Available across projects'],
        ['project', 'Project skills', 'Generated for the selected project'],
      ] as const).map(([scope, label, description]) => (
        <div className={SKILL_SCOPE_CLASS} key={scope}>
          <div><h3>{label}</h3><p>{description}</p></div>
          <strong>{data[scope].length}</strong>
          {data[scope].length > 0 && (
            <ul>
              {data[scope].slice(0, 4).map((skill) => <li key={skill.name}>{skill.name}</li>)}
            </ul>
          )}
          {data[scope].length === 0 && <p className={RECORD_TEXT_CLASS} role="status">No {label.toLowerCase()} are recorded.</p>}
        </div>
      ))}
      {routeLink('skills', 'Browse generated skills', onSelect)}
    </div>
  );
}

function PreferencesSnapshot({ preferences, onSelect }: { preferences: PreferenceRecord[]; onSelect?: SelectRoute }) {
  return (
    <>
      <p className={LEDGER_TOTAL_CLASS}><strong>{preferences.length}</strong> active global {preferences.length === 1 ? 'preference' : 'preferences'}</p>
      {preferences.length === 0 ? (
        <p className={RECORD_TEXT_CLASS} role="status">No active global preferences.</p>
      ) : (
        <ul className={RECORD_LIST_CLASS}>
          {preferences.slice(0, 3).map((preference, index) => (
            <li key={preference.id || `${preference.intent || 'preference'}-${index}`}>
              {preference.intent || 'Untitled preference'}
            </li>
          ))}
        </ul>
      )}
      {preferences.length > 3 && <p className={RECORD_NOTE_CLASS}>Showing 3 of {preferences.length} active preferences.</p>}
      {routeLink('memory', 'Open User preferences', onSelect)}
    </>
  );
}

export function KnowledgeAtAGlance({ sources = INITIAL_SOURCES, onSelect }: { sources?: KnowledgeSources; onSelect?: SelectRoute }) {
  return (
    <section className="grid grid-cols-[minmax(0,1.65fr)_minmax(13rem,0.8fr)] items-start gap-[0.8rem] my-[0.9rem] mb-[1.1rem] min-w-0 [@media(max-width:520px)]:grid-cols-[minmax(0,1fr)]" aria-label="Knowledge at a glance">
      <div className="min-w-0 grid grid-cols-[repeat(2,minmax(0,1fr))] content-start gap-[0.75rem] [@media(max-width:520px)]:grid-cols-[minmax(0,1fr)]">
        <KnowledgeSource id="tracker" title="Implementation tracker" scope="Selected project · Specs" state={sources.tracker} className="col-span-full border-t-2! bg-paper pt-[0.6rem]! px-[0.7rem]! pb-[0.7rem]! [@media(max-width:520px)]:col-auto">
          {(data) => <TrackerSnapshot data={data} onSelect={onSelect} />}
        </KnowledgeSource>
        <KnowledgeSource id="decisions" title="Pending decisions" scope="Selected project · Specs" state={sources.decisions}>
          {(data) => <DecisionSnapshot data={data} onSelect={onSelect} />}
        </KnowledgeSource>
        <KnowledgeSource id="documents" title="Document tree" scope="Selected project · Specs" state={sources.documents}>
          {(data) => <DocumentSnapshot data={data} onSelect={onSelect} />}
        </KnowledgeSource>
        <KnowledgeSource id="memory" title="Project Memory" scope="Selected project · Memory" state={sources.memory}>
          {(data) => <ProjectMemorySnapshot data={data} onSelect={onSelect} />}
        </KnowledgeSource>
      </div>
      <aside className="min-w-0 border-l-2 border-l-ink bg-canvas py-[0.6rem] px-[0.7rem] [@media(max-width:520px)]:border-t-2 [@media(max-width:520px)]:border-t-ink [@media(max-width:520px)]:border-l-0 [&>section]:border-t-[color:var(--hairline)]" aria-label="Global and project scope summaries">
        <p className="m-0 mb-[0.45rem] text-ink font-mono text-[0.56rem] leading-[normal] tracking-[0.04em] opacity-[0.68] uppercase">Scope ledger</p>
        <KnowledgeSource id="skills" title="Generated skills" scope="Global and selected project" state={sources.skills}>
          {(data) => <SkillsSnapshot data={data} onSelect={onSelect} />}
        </KnowledgeSource>
        <KnowledgeSource id="preferences" title="User preferences" scope="Global · read-only" state={sources.preferences}>
          {(data) => <PreferencesSnapshot preferences={data} onSelect={onSelect} />}
        </KnowledgeSource>
      </aside>
    </section>
  );
}

export function KnowledgeHome({ onSelect }: { onSelect?: SelectRoute }) {
  const projectFetch = useProjectFetch();
  const [sources, setSources] = useState(INITIAL_SOURCES);

  useEffect(() => {
    let current = true;
    setSources((previous) => ({
      ...previous,
      ...Object.fromEntries(PROJECT_SOURCE_IDS.map((id): [ProjectSourceId, { status: 'loading' }] => [id, { status: 'loading' }])),
    }));
    void loadProjectKnowledgeSources(projectFetch, (id, state) => {
      if (current) setSources((previous) => ({ ...previous, [id]: state }));
    });
    return () => { current = false; };
  }, [projectFetch]);

  useEffect(() => {
    let current = true;
    setSources((previous) => ({ ...previous, preferences: { status: 'loading' } }));
    void loadGlobalPreferenceSource((id, state) => {
      if (current) setSources((previous) => ({ ...previous, [id]: state }));
    });
    return () => { current = false; };
  }, []);

  return (
    <section className="min-w-0" aria-labelledby="knowledge-title">
      <header className="m-0 mb-[0.9rem] border-b border-[color:var(--hairline)] pb-[0.75rem] [&_h1]:m-0 [&_h1]:font-display [&_h1]:font-[650] [&_h1]:text-[clamp(1.3rem,2.4vw,1.7rem)] [&_h1]:leading-[1.15] [&_h1]:tracking-[-0.025em] [&>p]:m-0 [&>p]:mt-[0.35rem] [&>p]:max-w-[58ch] [&>p]:text-[0.8rem] [&>p]:opacity-[0.75]">
        <h1 id="knowledge-title">Knowledge</h1>
        <p>A working ledger for this project, with global preferences and reusable skills kept in their own scopes.</p>
      </header>
      <KnowledgeSearch onSelect={onSelect} />
      <KnowledgeAtAGlance sources={sources} onSelect={onSelect} />
    </section>
  );
}
