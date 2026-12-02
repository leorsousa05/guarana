import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { PollIntervalContext, usePoll } from './hooks/usePoll.ts';
import { addCurrentProject, ProjectIdContext, readSavedProjectId, removeRegisteredProject, resolveProjectSelection, saveProjectId } from './lib/projectApi.ts';
import type { ProjectsResponse } from './lib/projectApi.ts';
import { Header } from './components/Header.tsx';
import { ProjectSelector } from './components/ProjectSelector.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ERROR_BANNER_CLASS, ErrorBanner } from './components/common.tsx';
import { Activity, activitySessionIDs } from './components/Activity.tsx';
import type { TelemetrySummary } from './components/activity/types.ts';
import { Runs } from './components/Runs.tsx';
import { Specs } from './components/Specs.tsx';
import type { SpecsState, SpecsTracker } from './components/specs/types.ts';
import { Memory } from './components/Memory.tsx';
import { Workflow } from './components/Workflow.tsx';
import { Overview } from './components/Overview.tsx';
import { OperationPulse } from './components/OperationPulse.tsx';
import { Skills } from './components/Skills.tsx';
import { Settings } from './components/Settings.tsx';
import type { SettingsScopeResponse } from './components/settings/types.ts';
import { KnowledgeHome } from './components/KnowledgeHome.tsx';
import { AgentMemory } from './components/AgentMemory.tsx';
import type { SessionActivityEvent } from './components/agent-memory/types.ts';

const VIEWS = ['overview', 'operation', 'now', 'runs', 'knowledge', 'specs', 'workflow', 'agent-memory', 'memory', 'skills', 'settings'];

const WEB_SETTINGS_POLL_MS = 15000;
const DASHBOARD_POLL_MS = 5000;
const WORKFLOW_SETTINGS_POLL_MS = 15000;
const DEFAULT_REFRESH_SECONDS = 5;
const STALE_PROJECT_NOTICE = 'The saved project is no longer available. Showing the current project instead.';
const OPERATION_SHORTCUT_CLASS = 'inline-flex min-h-[2.75rem] items-center border-b border-[color:var(--hairline)] px-0 py-1 font-display text-[0.72rem] leading-[normal] font-semibold text-ink no-underline hover:border-[color:var(--guarana)] hover:text-[color:var(--guarana)] focus-visible:border-[color:var(--guarana)] focus-visible:text-[color:var(--guarana)]';

type WorkflowPayload = NonNullable<ComponentProps<typeof Workflow>['data']>;
type ProjectNotice = { type: 'error' | 'status'; text: string };
type ApiErrorBody = { error?: string };
type RecentEventsPayload = { events?: SessionActivityEvent[] };

// Read a valid deep link first, then use the saved start page when the URL has
// no recognized route. A malformed saved value falls back to Overview.
export function viewFromHash(startPage = 'overview'): string {
  const m = window.location.hash.match(/^#\/?([a-z-]+)$/);
  if (m && VIEWS.includes(m[1])) return m[1];
  return VIEWS.includes(startPage) ? startPage : 'overview';
}

export default function App() {
  const [projectList, setProjectList] = useState<ProjectsResponse | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null | undefined>(null);
  const [projectNotice, setProjectNotice] = useState<ProjectNotice | null>(null);
  const [projectBusy, setProjectBusy] = useState(false);

  const reloadProjects = useCallback(async (preferredId?: string | null, successText: string | null = null) => {
    const response = await fetch('/api/projects');
    const body = (await response.json()) as ProjectsResponse & ApiErrorBody;
    if (!response.ok) throw new Error(body?.error || `${response.status} ${response.statusText}`);
    const choice = resolveProjectSelection(body, preferredId);
    setProjectList(body);
    setSelectedProjectId(choice.projectId);
    if (choice.projectId) saveProjectId(choice.projectId);
    setProjectNotice(choice.stale
      ? { type: 'status', text: STALE_PROJECT_NOTICE }
      : successText ? { type: 'status', text: successText } : null);
    return choice.projectId;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/projects')
      .then(async (response) => {
        const body = (await response.json()) as ProjectsResponse & ApiErrorBody;
        if (!response.ok) throw new Error(body?.error || `${response.status} ${response.statusText}`);
        if (cancelled) return;
        const savedId = readSavedProjectId();
        const choice = resolveProjectSelection(body, savedId);
        setProjectList(body);
        setSelectedProjectId(choice.projectId);
        if (choice.projectId) saveProjectId(choice.projectId);
        if (choice.stale) setProjectNotice({ type: 'status', text: STALE_PROJECT_NOTICE });
      })
      .catch((error: Error) => {
        if (!cancelled) setProjectNotice({ type: 'error', text: `Unable to load projects: ${error.message}` });
      });
    return () => { cancelled = true; };
  }, []);

  const selectProject = (id: string) => {
    if (!(projectList as Required<ProjectsResponse> | null)?.projects.some((project) => project.id === id)) return;
    saveProjectId(id);
    setSelectedProjectId(id);
    setProjectNotice(null);
  };

  const addProject = async () => {
    setProjectBusy(true);
    try {
      const project = await addCurrentProject();
      await reloadProjects(project?.id, 'Current project added to the project list.');
    } catch (error) {
      setProjectNotice({ type: 'error', text: `Unable to add this project: ${(error as Error).message}` });
    } finally { setProjectBusy(false); }
  };

  const removeProject = async () => {
    if (!selectedProjectId || !window.confirm('Remove only this project’s registry entry? Project files and settings will remain untouched.')) return;
    setProjectBusy(true);
    try {
      await removeRegisteredProject(selectedProjectId);
      await reloadProjects(selectedProjectId, 'Project registry entry removed. Project files and settings were left untouched.');
    } catch (error) {
      setProjectNotice({ type: 'error', text: `Unable to remove this project: ${(error as Error).message}` });
    } finally { setProjectBusy(false); }
  };

  if (!projectList || !selectedProjectId) {
    return <main className="app-main"><p className={projectNotice?.type === 'error' ? ERROR_BANNER_CLASS : 'opacity-60'} role={projectNotice?.type === 'error' ? 'alert' : 'status'}>{projectNotice?.text || 'loading projects…'}</p></main>;
  }

  const projectSelector = (
    <ProjectSelector
      projects={projectList.projects as ComponentProps<typeof ProjectSelector>['projects']}
      selectedProjectId={selectedProjectId}
      notice={projectNotice}
      busy={projectBusy}
      onSelect={selectProject}
      onAdd={addProject}
      onRemove={removeProject}
    />
  );
  return (
    <ProjectIdContext.Provider value={selectedProjectId}>
      <ProjectDashboard
        key={selectedProjectId}
        projectSelector={projectSelector}
      />
    </ProjectIdContext.Provider>
  );
}

function ProjectDashboard({ projectSelector }: { projectSelector: ReactNode }) {
  const webSettingsPoll = usePoll<SettingsScopeResponse>('/api/web/settings', WEB_SETTINGS_POLL_MS);
  const [webSettings, setWebSettings] = useState<SettingsScopeResponse | null>(null);

  useEffect(() => {
    if (webSettingsPoll.data) setWebSettings(webSettingsPoll.data);
  }, [webSettingsPoll.data]);

  useEffect(() => {
    document.documentElement.dataset.theme = webSettings?.effective?.appearance?.theme || 'light';
  }, [webSettings]);

  const pollIntervalMs = (webSettings?.effective?.refresh?.intervalSeconds || DEFAULT_REFRESH_SECONDS) * 1000;
  return (
    <PollIntervalContext.Provider value={pollIntervalMs}>
      <Dashboard
        webSettings={webSettings}
        webSettingsError={webSettingsPoll.error}
        onWebSettingsUpdated={setWebSettings}
        pollIntervalMs={pollIntervalMs}
        projectSelector={projectSelector}
      />
    </PollIntervalContext.Provider>
  );
}

interface DashboardProps {
  webSettings: SettingsScopeResponse | null;
  webSettingsError: string | null;
  onWebSettingsUpdated: (settings: SettingsScopeResponse) => void;
  pollIntervalMs: number;
  projectSelector: ReactNode;
}

function Dashboard({ webSettings, webSettingsError, onWebSettingsUpdated, pollIntervalMs, projectSelector }: DashboardProps) {
  const summary = usePoll<TelemetrySummary>('/api/telemetry/summary', DASHBOARD_POLL_MS);
  const state = usePoll<SpecsState>('/api/specs/state', DASHBOARD_POLL_MS);
  const tracker = usePoll<SpecsTracker>('/api/specs/tracker', DASHBOARD_POLL_MS);
  const workflow = usePoll<WorkflowPayload>('/api/workflow/current', DASHBOARD_POLL_MS);
  const workflowSettings = usePoll<SettingsScopeResponse>('/api/workflow/settings', WORKFLOW_SETTINGS_POLL_MS);
  const [active, setActive] = useState<string>(() => viewFromHash());
  const startupApplied = useRef(false);
  const startPage = webSettings?.effective?.appearance?.startPage || 'overview';
  const startupReady = Boolean(webSettings);

  useEffect(() => {
    const onHash = () => setActive(viewFromHash(startPage));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [startPage]);

  useEffect(() => {
    if (!startupReady || startupApplied.current) return;
    const initialView = viewFromHash(startPage);
    setActive(initialView);
    if (window.location.hash && window.location.hash !== `#/${initialView}`) {
      window.history.replaceState(null, '', `#/${initialView}`);
    }
    startupApplied.current = true;
  }, [startupReady, startPage]);

  const selectView = (id: string) => {
    setActive(id);
    window.location.hash = `#/${id}`;
    const main = document.getElementById('main-content');
    if (main) main.focus();
  };

  // Fetch events for the ~5 most recent sessions and merge by ts.
  const recentIDs = summary.data ? activitySessionIDs(summary.data).join(',') : '';
  const recentEventsUrl = recentIDs
    ? `/api/telemetry/events?${recentIDs.split(',').map((id) => `session=${encodeURIComponent(id)}`).join('&')}`
    : null;
  const recentEvents = usePoll<RecentEventsPayload>(recentEventsUrl, pollIntervalMs);
  const mergedEvents = useMemo<SessionActivityEvent[]>(
    () => recentIDs
      ? [...(recentEvents.data?.events || [])].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))
      : [],
    [recentIDs, recentEvents.data]
  );

  const lastEventTs = mergedEvents.length ? mergedEvents[mergedEvents.length - 1].ts : null;
  return (
    <main id="main-content" tabIndex={-1} className="app-main">
      <a className="absolute -left-[9999px] top-0 z-[100] bg-ink px-4 py-2 text-[color:var(--aril)] focus-visible:left-0" href="#main-content">Skip to content</a>
      <Header lastEventTs={lastEventTs} tickerTick={mergedEvents.length} projectSelector={projectSelector} />
      {active === 'agent-memory' && <Sidebar active={active} onSelect={selectView} variant="topbar" />}
      <div className={`app-shell${active === 'agent-memory' ? ' app-shell--topbar' : ''}`}>
        {active !== 'agent-memory' && <Sidebar active={active} onSelect={selectView} />}
        <div className="app-content">
          {!['overview', 'operation', 'knowledge'].includes(active) && summary.error && <ErrorBanner text={summary.error} />}
          {!['overview', 'operation', 'knowledge'].includes(active) && !summary.data && !summary.error && <p className="loading" role="status">loading dashboard…</p>}
          {['overview', 'operation'].includes(active) && (
            <section aria-labelledby="operation-title">
              <header className="m-0 mb-[0.9rem] border-b border-[color:var(--hairline)] pb-3">
                <h1 id="operation-title" className="m-0 font-display text-[clamp(1.3rem,2.4vw,1.7rem)] font-[650] leading-[1.15] tracking-[-0.025em]">Operation</h1>
                <p className="m-0 mt-[0.35rem] max-w-[58ch] text-[0.8rem] opacity-75">Current project state and the signals around active work.</p>
                <nav className="mt-[0.65rem] flex flex-wrap gap-[0.3rem_1rem]" aria-label="Operation destinations">
                  {[
                    ['now', 'Activity'],
                    ['runs', 'Runs'],
                    ['workflow', 'Workflow'],
                  ].map(([route, label]) => (
                    <a key={route} className={OPERATION_SHORTCUT_CLASS} href={`#/${route}`} onClick={(event) => {
                      event.preventDefault();
                      selectView(route);
                    }}>{label}</a>
                  ))}
                </nav>
              </header>
              <OperationPulse
                summary={summary.data as ComponentProps<typeof OperationPulse>['summary']}
                summaryError={summary.error}
                summaryLoading={!summary.data && !summary.error}
                events={mergedEvents}
                eventsError={recentEventsUrl ? recentEvents.error : null}
                eventsLoading={Boolean(recentEventsUrl) && !recentEvents.data && !recentEvents.error}
              />
              <Overview
                summary={summary.data as ComponentProps<typeof Overview>['summary']}
                summaryError={summary.error}
                summaryLoading={!summary.data && !summary.error}
                state={state.data}
                workflow={workflow.data}
                workflowError={workflow.error}
                workflowLoading={!workflow.data && !workflow.error}
              />
            </section>
          )}
          {active === 'knowledge' && <KnowledgeHome onSelect={selectView} />}
          {active === 'now' && summary.data && (
            <Activity summary={summary.data} workflow={workflow.data} />
          )}
          {active === 'runs' && summary.data && (
            <Runs summary={summary.data as ComponentProps<typeof Runs>['summary']} mergedEvents={mergedEvents} />
          )}
          {active === 'specs' && <Specs tracker={tracker.data} state={state.data} />}
          {active === 'workflow' && <Workflow data={workflow.data as ComponentProps<typeof Workflow>['data']} />}
          {active === 'agent-memory' && <AgentMemory summary={summary.data as ComponentProps<typeof AgentMemory>['summary']} summaryError={summary.error} summaryLoading={!summary.data && !summary.error} events={mergedEvents} eventQueryKey={recentIDs} eventsReady={!recentIDs || Boolean(recentEvents.lastUpdated && summary.lastUpdated && recentEvents.lastUpdated >= summary.lastUpdated)} />}
          {active === 'memory' && <Memory />}
          {active === 'skills' && <Skills />}
          {active === 'settings' && (
            <Settings
              webSettings={webSettings}
              webSettingsError={webSettingsError}
              onWebSettingsUpdated={onWebSettingsUpdated}
              workflowSettings={workflowSettings.data}
              workflowSettingsError={workflowSettings.error}
              refreshWorkflowSettings={workflowSettings.refetch}
            />
          )}
        </div>
      </div>
    </main>
  );
}
