import { useEffect, useState, type ChangeEvent } from 'react';
import { Models } from './Models.tsx';
import { handleTabKeyDown } from './common.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';
import { usePoll } from '../hooks/usePoll.ts';

// Settings JSON from the API. Nested shape varies by section, so it stays loosely typed.
type SettingsDocument = Record<string, any>;
type SettingsScope = 'project' | 'global';
type Updater = (current: SettingsDocument) => SettingsDocument;
type CheckboxChangeEvent = ChangeEvent<HTMLInputElement>;
type FieldChangeEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement>;
type SelectOption = [string | number, string];
type RecallKind = 'checkbox' | 'number' | 'decimal' | 'select' | 'text';
type RecallFieldSpec = [string, string, RecallKind, string | number | boolean, SelectOption[]?];
interface WebField {
  section: string;
  field: string;
  label: string;
  kind: 'select' | 'number' | 'checkbox';
  options?: SelectOption[];
}
interface SettingsScopeResponse {
  global: SettingsDocument;
  project?: SettingsDocument;
  effective?: SettingsDocument;
  sources?: SettingsDocument;
}
interface SettingsProps {
  webSettings?: SettingsScopeResponse | null;
  webSettingsError?: string | null;
  onWebSettingsUpdated?: (settings: SettingsScopeResponse) => void;
  workflowSettings?: SettingsScopeResponse | null;
  workflowSettingsError?: string | null;
  refreshWorkflowSettings?: () => void;
}
interface Feedback {
  type: 'success' | 'error';
  text: string;
}
interface PreferenceEstimate {
  candidateCount: number;
  serializedBytes: number;
}
interface PreferenceStatus {
  text: string;
  role: 'alert' | 'status';
}
interface RecallModeState {
  lexical: boolean;
  local: boolean;
  custom: boolean;
}

const SETTINGS_TABS = [
  ['models', 'Models'],
  ['automation', 'Automation'],
  ['dashboard', 'Dashboard'],
];
const WEB_DEFAULTS: SettingsDocument = {
  appearance: { theme: 'light', startPage: 'overview' },
  refresh: { intervalSeconds: 5 },
  server: { port: 4200, open: true },
};
const WEB_FIELDS: WebField[] = [
  { section: 'appearance', field: 'theme', label: 'Theme', kind: 'select', options: [['light', 'Light'], ['dark', 'Dark']] },
  { section: 'appearance', field: 'startPage', label: 'Start page', kind: 'select', options: [['overview', 'Overview'], ['now', 'Activity'], ['runs', 'Runs'], ['knowledge', 'Knowledge'], ['specs', 'Specs'], ['workflow', 'Workflow'], ['agent-memory', 'Agent + Memory'], ['memory', 'Memory'], ['skills', 'Skills'], ['settings', 'Settings']] },
  { section: 'refresh', field: 'intervalSeconds', label: 'Live refresh interval', kind: 'select', options: [[5, '5 seconds'], [15, '15 seconds'], [30, '30 seconds']] },
  { section: 'server', field: 'port', label: 'Server port', kind: 'number' },
  { section: 'server', field: 'open', label: 'Open dashboard on start', kind: 'checkbox' },
];
const WORKFLOW_FIELDS = [
  { name: 'specs', label: 'Specs + worker-specs' },
  { name: 'verify', label: 'Independent verification' },
];
const PREFERENCE_BUDGET_FIELD = 'preferenceInjectionBudgetTokens';
const MEMORY_AUTO_INJECT_FIELD = 'autoInject';
const MEMORY_RECALL_FIELDS: RecallFieldSpec[] = [
  ['enabled', 'Automatically find saved information', 'checkbox', true],
  ['maxMemoriesPerEvent', 'Results per event', 'number', 5],
  ['maxTokensPerInjection', 'Content limit per event', 'number', 1500],
  ['maxTokensPerTask', 'Content limit per task', 'number', 4000],
  ['minRelevance', 'Minimum relevance', 'number', 0.12],
  ['strategy', 'Search method', 'select', 'lexical', [['lexical', 'By words'], ['semantic', 'By meaning'], ['hybrid', 'Combined']]],
  ['embeddingProvider', 'Meaning search provider', 'select', 'ollama', [['ollama', 'On this computer'], ['openai-compatible', 'External service']]],
  ['embeddingModel', 'Meaning search model', 'text', 'bge-m3'],
  ['candidateLimit', 'Candidates to compare', 'number', 20],
  ['minSimilarity', 'Minimum match score', 'decimal', 0.65],
  ['fusion', 'Result ranking method', 'select', 'rrf', [['rrf', 'Rank by position']]],
  ['timeoutMs', 'Search time limit (milliseconds)', 'number', 500],
  ['batchSize', 'Items per batch', 'number', 8],
  ['concurrency', 'Concurrent searches', 'number', 1],
];
const MEMORY_RECALL_TRIGGERS = [
  'taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition',
  'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction',
];
const MEMORY_RECALL_TRIGGER_LABELS: Record<string, string> = {
  taskStart: 'At task start',
  taskResume: 'When a task resumes',
  fileAccess: 'When a file is read',
  toolError: 'After a tool error',
  workflowTransition: 'When a workflow step changes',
  workerDispatch: 'When a worker is assigned',
  implementationFailure: 'After an implementation failure',
  verificationFailure: 'After a verification failure',
  contextCompaction: 'When conversation history is shortened',
};
const LEARNING_REVIEW_AUTO_ACCEPT_FIELD = 'autoAccept';
const PREFERENCE_BUDGET_PRESETS: Array<[number | '', string]> = [
  ['', 'Automatic (unset)'],
  [8192, 'Less (8192)'],
  [32768, 'Medium (32768)'],
  [65536, 'More (65536)'],
];

function copySettings(settings: SettingsDocument | undefined): SettingsDocument {
  return Object.fromEntries(Object.entries(settings || {}).map(([key, value]) => [key, { ...value }]));
}

function useLatestSettings<T>(current: T, incoming: T | null | undefined, setCurrent: (next: T) => void) {
  useEffect(() => {
    if (incoming && JSON.stringify(current) !== JSON.stringify(incoming)) setCurrent(incoming);
  }, [current, incoming, setCurrent]);
}

export function setWebField(settings: SettingsDocument, section: string, field: string, value: unknown): SettingsDocument {
  return { ...settings, [section]: { ...(settings?.[section] || {}), [field]: value } };
}

export function clearWebField(settings: SettingsDocument, section: string, field: string): SettingsDocument {
  const next = copySettings(settings);
  if (next[section]) {
    delete next[section][field];
    if (!Object.keys(next[section]).length) delete next[section];
  }
  return next;
}

export function setWorkflowField(settings: SettingsDocument, name: string, enabled: boolean): SettingsDocument {
  return { ...settings, [name]: { ...(settings?.[name] || {}), enabled } };
}

export function workflowFieldUpdate(name: string, event: CheckboxChangeEvent): Updater {
  const enabled = event.currentTarget.checked;
  return (current) => setWorkflowField(current, name, enabled);
}

export function clearWorkflowField(settings: SettingsDocument, name: string): SettingsDocument {
  const next = copySettings(settings);
  delete next[name];
  return next;
}

export function setWorkflowBudgetField(settings: SettingsDocument, value: number | ''): SettingsDocument {
  const next = copySettings(settings);
  if (value === '') {
    if (next.memory) {
      delete next.memory[PREFERENCE_BUDGET_FIELD];
      if (!Object.keys(next.memory).length) delete next.memory;
    }
  } else {
    next.memory = { ...(next.memory || {}), [PREFERENCE_BUDGET_FIELD]: value };
  }
  return next;
}

export function workflowBudgetUpdate(event: ChangeEvent<HTMLSelectElement>): Updater {
  const value = event.currentTarget.value === '' ? '' : Number(event.currentTarget.value);
  return (current) => setWorkflowBudgetField(current, value);
}

export function clearWorkflowBudgetField(settings: SettingsDocument): SettingsDocument {
  return setWorkflowBudgetField(settings, '');
}

export function setWorkflowMemoryAutoInject(settings: SettingsDocument, enabled: boolean): SettingsDocument {
  return { ...settings, memory: { ...(settings?.memory || {}), [MEMORY_AUTO_INJECT_FIELD]: enabled } };
}

export function workflowMemoryAutoInjectUpdate(event: CheckboxChangeEvent): Updater {
  const enabled = event.currentTarget.checked;
  return (current) => setWorkflowMemoryAutoInject(current, enabled);
}

export function clearWorkflowMemoryAutoInject(settings: SettingsDocument): SettingsDocument {
  const next = copySettings(settings);
  if (next.memory) {
    delete next.memory[MEMORY_AUTO_INJECT_FIELD];
    if (!Object.keys(next.memory).length) delete next.memory;
  }
  return next;
}

function workflowMemoryAutoInjectValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): boolean {
  if (Object.hasOwn(draft?.memory || {}, MEMORY_AUTO_INJECT_FIELD)) return draft.memory[MEMORY_AUTO_INJECT_FIELD];
  if (scope === 'project' && Object.hasOwn(global?.memory || {}, MEMORY_AUTO_INJECT_FIELD)) return global.memory[MEMORY_AUTO_INJECT_FIELD];
  return true;
}

export function setWorkflowLearningReviewAutoAccept(settings: SettingsDocument, enabled: boolean): SettingsDocument {
  return { ...settings, learningReview: { ...(settings?.learningReview || {}), [LEARNING_REVIEW_AUTO_ACCEPT_FIELD]: enabled } };
}

export function clearWorkflowLearningReviewAutoAccept(settings: SettingsDocument): SettingsDocument {
  const next = copySettings(settings);
  if (next.learningReview) {
    delete next.learningReview[LEARNING_REVIEW_AUTO_ACCEPT_FIELD];
    if (!Object.keys(next.learningReview).length) delete next.learningReview;
  }
  return next;
}

function workflowLearningReviewValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): boolean {
  if (Object.hasOwn(draft?.learningReview || {}, LEARNING_REVIEW_AUTO_ACCEPT_FIELD)) return draft.learningReview.autoAccept;
  if (scope === 'project' && Object.hasOwn(global?.learningReview || {}, LEARNING_REVIEW_AUTO_ACCEPT_FIELD)) return global.learningReview.autoAccept;
  return false;
}

function setScopedField(settings: SettingsDocument, section: string, field: string, value: unknown): SettingsDocument {
  return { ...settings, [section]: { ...(settings?.[section] || {}), [field]: value } };
}

export function scopedFieldUpdate(section: string, field: string, event: FieldChangeEvent): Updater {
  const { currentTarget } = event;
  const value = currentTarget.type === 'checkbox'
    ? (currentTarget as HTMLInputElement).checked
    : currentTarget.value;
  return (current) => setScopedField(current, section, field, value);
}

function clearScopedField(settings: SettingsDocument, section: string, field: string): SettingsDocument {
  const next = copySettings(settings);
  if (next[section]) {
    delete next[section][field];
    if (!Object.keys(next[section]).length) delete next[section];
  }
  return next;
}

export function setRecallField(settings: SettingsDocument, field: string, value: unknown): SettingsDocument {
  const memory = { ...(settings?.memory || {}) };
  const recall = { ...(memory.recall || {}) };
  if (field.startsWith('triggers.')) {
    recall.triggers = { ...(recall.triggers || {}), [field.slice(9)]: value };
  } else {
    recall[field] = value;
  }
  memory.recall = recall;
  return { ...settings, memory };
}

export function setRecallMode(settings: SettingsDocument, mode: string): SettingsDocument {
  const next = setRecallField(settings, 'strategy', mode === 'lexical' ? 'lexical' : 'hybrid');
  return mode === 'lexical' ? next : setRecallField(next, 'embeddingProvider', 'ollama');
}

export function recallModeState(
  scope: SettingsScope,
  draft: SettingsDocument,
  global: SettingsDocument,
  effective: SettingsDocument | undefined,
): RecallModeState {
  const configured = (field: string, fallback: string) => {
    if (Object.hasOwn(draft?.memory?.recall || {}, field)) return draft.memory.recall[field];
    if (scope === 'project' && Object.hasOwn(global?.memory?.recall || {}, field)) return global.memory.recall[field];
    return effective?.memory?.recall?.[field] ?? fallback;
  };
  const strategy = configured('strategy', 'lexical');
  const provider = configured('embeddingProvider', 'ollama');
  const lexical = strategy === 'lexical';
  const local = strategy === 'hybrid' && provider === 'ollama';
  return { lexical, local, custom: !lexical && !local };
}

export function clearRecallField(settings: SettingsDocument, field: string): SettingsDocument {
  const next = copySettings(settings);
  if (next.memory?.recall) {
    next.memory.recall = { ...next.memory.recall };
    if (next.memory.recall.triggers) next.memory.recall.triggers = { ...next.memory.recall.triggers };
  }
  const recall = next.memory?.recall;
  if (!recall) return next;
  if (field.startsWith('triggers.')) {
    if (recall.triggers) {
      delete recall.triggers[field.slice(9)];
      if (!Object.keys(recall.triggers).length) delete recall.triggers;
    }
  } else delete recall[field];
  if (!Object.keys(recall).length) delete next.memory.recall;
  if (next.memory && !Object.keys(next.memory).length) delete next.memory;
  return next;
}

export function recallCheckboxUpdate(field: string, event: CheckboxChangeEvent): Updater {
  const checked = event.currentTarget.checked;
  return (current) => setRecallField(current, field, checked);
}

export async function putScopedSettings(
  endpoint: string,
  scope: SettingsScope,
  settings: SettingsDocument,
  request: (input: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<SettingsScopeResponse> {
  const response = await request(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope, settings }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body?.error || `${response.status} ${response.statusText}`);
  return body;
}

function sourceLabel(source: string): string {
  return source === 'project' ? 'Project' : source === 'global' ? 'Global' : 'Default';
}

function editingCopy(scope: SettingsScope): string {
  return scope === 'global'
    ? 'Editing Global affects every project unless that project has its own override.'
    : 'Editing Project changes this checkout only. Unset fields inherit Global, then the built-in default.';
}

function fieldValue<T>(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument, section: string, field: string, fallback: T): T {
  if (Object.hasOwn(draft?.[section] || {}, field)) return draft[section][field];
  if (scope === 'project' && Object.hasOwn(global?.[section] || {}, field)) return global[section][field];
  return fallback;
}

function workflowValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument, name: string): boolean {
  if (Object.hasOwn(draft?.[name] || {}, 'enabled')) return draft[name].enabled;
  if (scope === 'project' && Object.hasOwn(global?.[name] || {}, 'enabled')) return global[name].enabled;
  return true;
}

function workflowBudgetValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): number | '' {
  if (Object.hasOwn(draft?.memory || {}, PREFERENCE_BUDGET_FIELD)) return draft.memory[PREFERENCE_BUDGET_FIELD];
  if (scope === 'project' && Object.hasOwn(global?.memory || {}, PREFERENCE_BUDGET_FIELD)) {
    return global.memory[PREFERENCE_BUDGET_FIELD];
  }
  return '';
}

function workflowBudgetOptions(value: number | ''): Array<[number | '', string]> {
  const options = [...PREFERENCE_BUDGET_PRESETS];
  if (Number.isInteger(value) && !options.some(([preset]) => preset === value)) {
    options.push([value, `Custom (${value})`]);
  }
  return options;
}

function preferenceEstimateStatus(data: PreferenceEstimate | null | undefined, error: unknown): PreferenceStatus {
  if (error) return { text: 'Preference injection estimate is unavailable right now.', role: 'alert' };
  if (data && Number.isSafeInteger(data.candidateCount) && data.candidateCount >= 0
    && Number.isSafeInteger(data.serializedBytes) && data.serializedBytes >= 0) {
    return {
      text: `Full injectable current-project + Global candidate set (before budget fitting or session dedup): approximately ${data.serializedBytes.toLocaleString()} UTF-8 bytes across ${data.candidateCount.toLocaleString()} records (byte estimate; not exact model tokenization).`,
      role: 'status',
    };
  }
  if (data) return { text: 'Preference injection estimate is unavailable right now.', role: 'status' };
  return { text: 'Loading preference injection estimate…', role: 'status' };
}

function webValueLabel(field: string, value: string | number | boolean): string | number | boolean {
  if (field === 'theme') return value === 'dark' ? 'Dark' : 'Light';
  if (field === 'startPage') return value === 'now' ? 'Activity' : value === 'agent-memory' ? 'Agent + Memory' : `${String(value).charAt(0).toUpperCase()}${String(value).slice(1)}`;
  if (field === 'intervalSeconds') return `${value} seconds`;
  if (field === 'open') return value ? 'enabled' : 'disabled';
  return value;
}

function ScopePicker({ name, value, onChange }: { name: string; value: SettingsScope; onChange: (scope: SettingsScope) => void }) {
  return (
    <label className="settings-scope-picker">
      <span>{name}</span>
      <select value={value} onChange={(event) => onChange(event.currentTarget.value as SettingsScope)}>
        <option value="project">Project</option>
        <option value="global">Global</option>
      </select>
    </label>
  );
}

export function Settings({
  webSettings,
  webSettingsError,
  onWebSettingsUpdated,
  workflowSettings,
  workflowSettingsError,
  refreshWorkflowSettings,
}: SettingsProps) {
  const projectFetch = useProjectFetch();
  const preferenceEstimate = usePoll<PreferenceEstimate>('/api/memory/preference-estimate', 15000);
  const preferenceEstimateLine = preferenceEstimateStatus(preferenceEstimate.data, preferenceEstimate.error);
  const [webState, setWebState] = useState(webSettings || null);
  const [workflowState, setWorkflowState] = useState(workflowSettings || null);
  const [webScope, setWebScope] = useState<SettingsScope>('project');
  const [workflowScope, setWorkflowScope] = useState<SettingsScope>('project');
  const [webDraft, setWebDraft] = useState(() => copySettings(webSettings?.project));
  const [workflowDraft, setWorkflowDraft] = useState(() => copySettings(workflowSettings?.project));
  const [webSaving, setWebSaving] = useState(false);
  const [workflowSaving, setWorkflowSaving] = useState(false);
  const [webFeedback, setWebFeedback] = useState<Feedback | null>(null);
  const [workflowFeedback, setWorkflowFeedback] = useState<Feedback | null>(null);
  const [settingsTab, setSettingsTab] = useState('models');

  useLatestSettings(webState, webSettings, setWebState);
  useLatestSettings(workflowState, workflowSettings, setWorkflowState);
  useEffect(() => setWebDraft(copySettings(webState?.[webScope])), [webState, webScope]);
  useEffect(() => setWorkflowDraft(copySettings(workflowState?.[workflowScope])), [workflowState, workflowScope]);

  const saveWeb = async (scope: SettingsScope = webScope, next: SettingsDocument = webDraft) => {
    setWebSaving(true);
    setWebFeedback(null);
    try {
      const result = await putScopedSettings('/api/web/settings', scope, next, projectFetch);
      setWebState(result);
      onWebSettingsUpdated?.(result);
      setWebFeedback({ type: 'success', text: `${sourceLabel(scope)} web settings saved.` });
    } catch (error) {
      setWebFeedback({ type: 'error', text: `Unable to save web settings: ${(error as Error).message}` });
    } finally {
      setWebSaving(false);
    }
  };

  const saveWorkflow = async (scope: SettingsScope = workflowScope, next: SettingsDocument = workflowDraft) => {
    setWorkflowSaving(true);
    setWorkflowFeedback(null);
    try {
      const result = await putScopedSettings('/api/workflow/settings', scope, next, projectFetch);
      setWorkflowState(result);
      refreshWorkflowSettings?.();
      setWorkflowFeedback({ type: 'success', text: `${sourceLabel(scope)} workflow preferences saved.` });
    } catch (error) {
      setWorkflowFeedback({ type: 'error', text: `Unable to save workflow preferences: ${(error as Error).message}` });
    } finally {
      setWorkflowSaving(false);
    }
  };

  const settings = webState || webSettings;
  const workflow = workflowState || workflowSettings;
  return (
    <section className="settings-page" aria-label="Settings">
      <h2 className="section-title">Settings</h2>
      <p className="settings-intro">Project model defaults, workflow automation, and dashboard preferences.</p>

      <div className="settings-tabs" role="tablist" aria-label="Settings sections" onKeyDown={(event) => handleTabKeyDown(event, SETTINGS_TABS.map(([id]) => id), setSettingsTab)}>
        {SETTINGS_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            data-tab-id={id}
            aria-controls={`settings-panel-${id}`}
            aria-selected={settingsTab === id}
            tabIndex={settingsTab === id ? 0 : -1}
            className={`settings-tab${settingsTab === id ? ' settings-tab--active' : ''}`}
            onClick={() => setSettingsTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="settings-panel-models" role="tabpanel" aria-labelledby="settings-tab-models" tabIndex={0} hidden={settingsTab !== 'models'}>
        <Models />
      </div>

      <section
        id="settings-panel-automation"
        role="tabpanel"
        aria-labelledby="settings-tab-automation settings-workflow-title"
        tabIndex={0}
        hidden={settingsTab !== 'automation'}
        className="settings-section"
      >
        <div className="settings-section-head">
          <div>
            <p className="settings-kicker">Automation</p>
            <h3 id="settings-workflow-title">Workflow preferences</h3>
          </div>
          <ScopePicker name="Workflow preference scope" value={workflowScope} onChange={setWorkflowScope} />
        </div>
        <p className="settings-scope-copy">{editingCopy(workflowScope)}</p>
        {workflow ? (
          <fieldset className="settings-fields" disabled={workflowSaving}>
            <legend className="settings-legend">Effective behavior</legend>
            {(() => {
              const { lexical, local, custom } = recallModeState(workflowScope, workflowDraft, workflow.global, workflow.effective);
              const choose = (mode: string) => {
                const selected = setRecallMode(workflowDraft, mode);
                setWorkflowDraft(selected);
              };
              return <div className="settings-row">
                <fieldset className="settings-mode">
                  <legend>How should information be found?</legend>
                  <label className={`settings-mode-card${lexical ? ' settings-mode-card--selected' : ''}`}><input type="radio" name="settings-memory-recall-mode" checked={lexical} onChange={() => choose('lexical')} /><span>Find by words</span></label>
                  <label className={`settings-mode-card${local ? ' settings-mode-card--selected' : ''}`}><input type="radio" name="settings-memory-recall-mode" checked={local} onChange={() => choose('local')} /><span>Find by meaning</span></label>
                </fieldset>
                {custom && <p className="settings-scope-note" role="status">Custom settings are active. Choose an option above to change them.</p>}
              </div>;
            })()}
            {WORKFLOW_FIELDS.map(({ name, label }) => {
              const effective = workflow.effective?.[name]?.enabled !== false;
              const value = workflowValue(workflowScope, workflowDraft, workflow.global, name);
              const source = workflow.sources?.[name] || 'default';
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.[name] || {}, 'enabled');
              return (
                <div className="settings-row" key={name}>
                  <label className="settings-toggle" htmlFor={`settings-workflow-${name}`}>
                    <span>{label}</span>
                    <input
                      id={`settings-workflow-${name}`}
                      type="checkbox"
                      checked={value}
                      aria-describedby={`settings-workflow-source-${name}`}
                      onChange={(event) => setWorkflowDraft(workflowFieldUpdate(name, event))}
                    />
                  </label>
                  <p className="settings-source" id={`settings-workflow-source-${name}`}>
                    Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                  </p>
                  {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${label}`} onClick={() => {
                    const next = clearWorkflowField(workflowDraft, name);
                    setWorkflowDraft(next);
                    saveWorkflow('project', next);
                  }}>Clear project override</button>}
                </div>
              );
            })}
            {(() => {
              const field = MEMORY_AUTO_INJECT_FIELD;
              const id = `settings-workflow-memory-${field}`;
              const effective = workflow.effective?.memory?.[field] !== false;
              const source = workflow.sources?.memory?.[field] || 'default';
              const value = workflowMemoryAutoInjectValue(workflowScope, workflowDraft, workflow.global);
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.memory || {}, field);
              return (
                <div className="settings-row" key={id}>
                  <label className="settings-toggle" htmlFor={id}>
                    <span>Automatically inject saved memory preferences</span>
                    <input
                      id={id}
                      type="checkbox"
                      checked={value}
                      aria-describedby={`${id}-source settings-workflow-memory-note`}
                      onChange={(event) => setWorkflowDraft(workflowMemoryAutoInjectUpdate(event))}
                    />
                  </label>
                  <p className="settings-source" id={`${id}-source`}>
                    Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                  </p>
                  {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for automatic memory preference injection" onClick={() => {
                    const next = clearWorkflowMemoryAutoInject(workflowDraft);
                    setWorkflowDraft(next);
                    saveWorkflow('project', next);
                  }}>Clear project override</button>}
                </div>
              );
            })()}
            {(() => {
              const section = 'learningReview';
              const field = 'enabled';
              const id = `settings-workflow-${section}-${field}`;
              const effective = workflow.effective?.[section]?.[field] === true;
              const source = workflow.sources?.[section]?.[field] || 'default';
              const value = fieldValue(workflowScope, workflowDraft, workflow.global, section, field, false);
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.[section] || {}, field);
              return <div className="settings-row" key={id}>
                <label className="settings-toggle" htmlFor={id}><span>Enable post-task learning review</span>
                  <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft(scopedFieldUpdate(section, field, event))} />
                </label>
                <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
                {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for learning review" onClick={() => {
                  const next = clearScopedField(workflowDraft, section, field);
                  setWorkflowDraft(next); saveWorkflow('project', next);
                }}>Clear project override</button>}
              </div>;
            })()}
            {(['consultationPolicy', 'maxConsultationsPerTask']).map((field) => {
              const section = 'advisor';
              const id = `settings-workflow-${section}-${field}`;
              const fallback = field === 'consultationPolicy' ? 'recommended' : 3;
              const effective = workflow.effective?.[section]?.[field] ?? fallback;
              const source = workflow.sources?.[section]?.[field] || 'default';
              const value = fieldValue(workflowScope, workflowDraft, workflow.global, section, field, fallback);
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.[section] || {}, field);
              return <div className="settings-row" key={id}>
                <label className="settings-control" htmlFor={id}><span>{field === 'consultationPolicy' ? 'Advisor consultation policy' : 'Maximum Advisor consultations per task'}</span>
                  {field === 'consultationPolicy'
                    ? <select id={id} value={value} onChange={(event) => setWorkflowDraft(scopedFieldUpdate(section, field, event))}><option value="recommended">Recommended</option><option value="manual">Manual</option></select>
                    : <input id={id} type="number" min="1" step="1" value={value} onChange={(event) => {
                      const number = Number(event.currentTarget.value);
                      if (Number.isSafeInteger(number) && number > 0) setWorkflowDraft((current) => setScopedField(current, section, field, number));
                    }} />}
                </label>
                <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective} · Source: {sourceLabel(source)}</p>
                {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${field}`} onClick={() => {
                  const next = clearScopedField(workflowDraft, section, field);
                  setWorkflowDraft(next); saveWorkflow('project', next);
                }}>Clear project override</button>}
              </div>;
            })}
            {(() => {
              const field = LEARNING_REVIEW_AUTO_ACCEPT_FIELD;
              const id = `settings-workflow-learning-review-${field}`;
              const effective = workflow.effective?.learningReview?.[field] === true;
              const source = workflow.sources?.learningReview?.[field] || 'default';
              const value = workflowLearningReviewValue(workflowScope, workflowDraft, workflow.global);
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.learningReview || {}, field);
              return <div className="settings-row" key={id}>
                <label className="settings-toggle" htmlFor={id}><span>Automatically accept learning-review proposals</span>
                  <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft(scopedFieldUpdate('learningReview', field, event))} />
                </label>
                <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
                {canClear && <button className="settings-clear" type="button" onClick={() => {
                  const next = clearWorkflowLearningReviewAutoAccept(workflowDraft);
                  setWorkflowDraft(next); saveWorkflow('project', next);
                }}>Clear project override</button>}
              </div>;
            })()}
            {(() => {
              const field = PREFERENCE_BUDGET_FIELD;
              const id = `settings-workflow-memory-${field}`;
              const effective = workflow.effective?.memory?.[field];
              const source = workflow.sources?.memory?.[field] || 'default';
              const value = workflowBudgetValue(workflowScope, workflowDraft, workflow.global);
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.memory || {}, field);
              return (
                <div className="settings-row" key={id}>
                  <label className="settings-control" htmlFor={id}>
                    <span>Current-project + Global preference injection budget (tokens)</span>
                    <select
                      id={id}
                      value={value}
                      aria-describedby={`${id}-source settings-workflow-budget-note`}
                      onChange={(event) => setWorkflowDraft(workflowBudgetUpdate(event))}
                    >
                      {workflowBudgetOptions(value).map(([optionValue, optionLabel]) => (
                        <option key={optionValue === '' ? 'automatic' : optionValue} value={optionValue}>{optionLabel}</option>
                      ))}
                    </select>
                  </label>
                  <p className="settings-source" id={`${id}-source`}>
                    Effective for selected project: {effective == null ? 'model context when available' : `${effective} tokens`} · Source: {sourceLabel(source)}
                  </p>
                  <p className="settings-source" id={`${id}-estimate`} role={preferenceEstimateLine.role}>
                    {preferenceEstimateLine.text}
                  </p>
                  {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for preference injection budget" onClick={() => {
                    const next = clearWorkflowBudgetField(workflowDraft);
                    setWorkflowDraft(next);
                    saveWorkflow('project', next);
                  }}>Clear project override</button>}
                </div>
              );
            })()}
          </fieldset>
        ) : (
          <p className="settings-loading" role={workflowSettingsError ? 'alert' : 'status'}>
            {workflowSettingsError ? `Unable to load workflow preferences: ${workflowSettingsError}` : 'Loading workflow preferences…'}
          </p>
        )}
        <p className="settings-scope-note" id="settings-workflow-budget-note">
          Complete preference records are injected in trust and priority order when they fit the budget; records that do not fit are omitted without truncation. UTF-8 serialized byte length is compared with the token budget as an estimate, not exact tokenization or remaining conversation capacity. When unset, model context is used.
        </p>
        <p className="settings-scope-note" id="settings-workflow-memory-note">
          When disabled, saved preferences are not automatically injected into the prompt. Explicit on-demand memory search remains available. Spec files are not automatically injected either; consult only relevant records when needed. This setting does not affect those on-demand reads.
        </p>
        {workflowSettingsError && workflow && <p className="settings-feedback settings-feedback--error" role="alert">Unable to refresh workflow preferences: {workflowSettingsError}</p>}
        {workflowFeedback && <p className={`settings-feedback settings-feedback--${workflowFeedback.type}`} role={workflowFeedback.type === 'error' ? 'alert' : 'status'}>{workflowFeedback.text}</p>}
        {workflow && <button className="settings-save" type="button" disabled={workflowSaving} onClick={() => saveWorkflow()}>{workflowSaving ? 'Saving…' : `Save ${sourceLabel(workflowScope)} workflow preferences`}</button>}
        {workflow && <details>
          <summary>Advanced settings</summary>
          <fieldset className="settings-fields" disabled={workflowSaving}>
            {MEMORY_RECALL_FIELDS.map(([field, label, kind, fallback]) => {
              const id = `settings-workflow-memory-recall-${field}`;
              const configured = Object.hasOwn(workflowDraft?.memory?.recall || {}, field)
                ? workflowDraft.memory.recall[field]
                : workflowScope === 'project' && Object.hasOwn(workflow.global?.memory?.recall || {}, field)
                  ? workflow.global.memory.recall[field] : fallback;
              const effective = workflow.effective?.memory?.recall?.[field] ?? fallback;
              const source = workflow.sources?.memory?.recall?.[field] || 'default';
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.memory?.recall || {}, field);
              return <div className="settings-row" key={id}>
                <label className={kind === 'checkbox' ? 'settings-toggle' : 'settings-control'} htmlFor={id}>
                  <span>{label}</span>
                  {kind === 'checkbox'
                    ? <input id={id} type="checkbox" checked={configured} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft(recallCheckboxUpdate(field, event))} />
                    : kind === 'select'
                       ? <select id={id} value={configured} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft((current) => setRecallField(current, field, event.currentTarget.value))}>{fallback === 'lexical' ? [['lexical', 'By words'], ['semantic', 'By meaning'], ['hybrid', 'Combined']].map(([value, label]) => <option key={value} value={value}>{label}</option>) : fallback === 'ollama' ? [['ollama', 'On this computer'], ['openai-compatible', 'External service']].map(([value, label]) => <option key={value} value={value}>{label}</option>) : <option value="rrf">Rank by position</option>}</select>
                      : kind === 'text'
                        ? <input id={id} type="text" value={configured} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft((current) => setRecallField(current, field, event.currentTarget.value))} />
                        : <input id={id} type="number" min={field === 'minRelevance' || field === 'minSimilarity' ? '0' : '1'} max={field === 'minRelevance' || field === 'minSimilarity' ? '1' : undefined} step={field === 'minRelevance' || field === 'minSimilarity' ? '0.01' : '1'} value={configured} aria-describedby={`${id}-source`} onChange={(event) => {
                      const number = Number(event.currentTarget.value);
                      if (Number.isFinite(number) && number >= 0 && (field === 'minRelevance' || field === 'minSimilarity' ? number <= 1 : Number.isSafeInteger(number) && number > 0)) setWorkflowDraft((current) => setRecallField(current, field, number));
                    }} />}
                </label>
                <p className="settings-source" id={`${id}-source`}>Effective for selected project: {field === 'enabled' ? (effective ? 'enabled' : 'disabled') : effective} · Source: {sourceLabel(source)}</p>
                {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${label}`} onClick={() => {
                  const next = clearRecallField(workflowDraft, field);
                  setWorkflowDraft(next);
                  saveWorkflow('project', next);
                }}>Clear project override</button>}
              </div>;
            })}
            {(() => {
              const memory = workflowScope === 'global' ? workflowDraft?.memory || {} : workflow.global?.memory || {};
              const authorized = memory.remoteEmbeddingsAuthorized ?? false;
              const endpoint = memory.embeddingEndpoint ?? '';
              return <>
                <div className="settings-row">
                  <p className="settings-scope-note">External search sends project information to the configured address. Permission and address are managed in Global settings.</p>
                </div>
                {workflowScope === 'global' ? <>
                  <div className="settings-row"><label className="settings-toggle" htmlFor="settings-workflow-remote-authorized"><span>Allow external search</span><input id="settings-workflow-remote-authorized" type="checkbox" checked={authorized} onChange={(event) => setWorkflowDraft((current) => ({ ...current, memory: { ...(current.memory || {}), remoteEmbeddingsAuthorized: event.currentTarget.checked } }))} /></label></div>
                  <div className="settings-row"><label className="settings-control" htmlFor="settings-workflow-embedding-endpoint"><span>Search service address</span><input id="settings-workflow-embedding-endpoint" type="url" value={endpoint} onChange={(event) => setWorkflowDraft((current) => ({ ...current, memory: { ...(current.memory || {}), embeddingEndpoint: event.currentTarget.value } }))} /></label></div>
                </> : <p className="settings-scope-note">These settings are managed in Global settings and cannot be changed for this project.</p>}
              </>;
            })()}
            {MEMORY_RECALL_TRIGGERS.map((trigger) => {
              const field = `triggers.${trigger}`;
              const id = `settings-workflow-memory-recall-${field.replace('.', '-')}`;
              const configured = Object.hasOwn(workflowDraft?.memory?.recall?.triggers || {}, trigger)
                ? workflowDraft.memory.recall.triggers[trigger]
                : workflowScope === 'project' && Object.hasOwn(workflow.global?.memory?.recall?.triggers || {}, trigger)
                  ? workflow.global.memory.recall.triggers[trigger] : true;
              const effective = workflow.effective?.memory?.recall?.triggers?.[trigger] ?? true;
              const source = workflow.sources?.memory?.recall?.triggers?.[trigger] || 'default';
              const canClear = workflowScope === 'project' && Object.hasOwn(workflowDraft?.memory?.recall?.triggers || {}, trigger);
              const label = MEMORY_RECALL_TRIGGER_LABELS[trigger];
              return <div className="settings-row" key={id}>
                <label className="settings-toggle" htmlFor={id}><span>{label}</span>
                  <input id={id} type="checkbox" checked={configured} aria-describedby={`${id}-source`} onChange={(event) => setWorkflowDraft(recallCheckboxUpdate(field, event))} />
                </label>
                <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
                {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${label}`} onClick={() => {
                  const next = clearRecallField(workflowDraft, field);
                  setWorkflowDraft(next);
                  saveWorkflow('project', next);
                }}>Clear project override</button>}
              </div>;
            })}
          </fieldset>
        </details>}
      </section>

      <section
        id="settings-panel-dashboard"
        role="tabpanel"
        aria-labelledby="settings-tab-dashboard settings-web-title"
        tabIndex={0}
        hidden={settingsTab !== 'dashboard'}
        className="settings-section"
      >
        <div className="settings-section-head">
          <div>
            <p className="settings-kicker">Dashboard</p>
            <h3 id="settings-web-title">Web preferences</h3>
          </div>
          <ScopePicker name="Web preference scope" value={webScope} onChange={setWebScope} />
        </div>
        <p className="settings-scope-copy">{editingCopy(webScope)}</p>
        {settings ? (
          <fieldset className="settings-fields" disabled={webSaving}>
            <legend className="settings-legend">Effective preferences</legend>
            {WEB_FIELDS.map(({ section, field, label, kind, options = [] }) => {
              const id = `settings-web-${section}-${field}`;
              const effective = settings.effective?.[section]?.[field] ?? WEB_DEFAULTS[section][field];
              const source = settings.sources?.[section]?.[field] || 'default';
              const value = fieldValue(webScope, webDraft, settings.global, section, field, WEB_DEFAULTS[section][field]);
              const canClear = webScope === 'project' && Object.hasOwn(webDraft?.[section] || {}, field);
              const update = (newValue: unknown) => setWebDraft((current) => setWebField(current, section, field, newValue));
              return (
                <div className={`settings-row${kind === 'checkbox' ? ' settings-row--toggle' : ''}`} key={`${section}.${field}`}>
                  <label className={kind === 'checkbox' ? 'settings-toggle' : 'settings-control'} htmlFor={id}>
                    <span>{label}</span>
                    {kind === 'select' ? (
                      <select id={id} value={value} aria-describedby={`${id}-source`} onChange={(event) => update(field === 'intervalSeconds' ? Number(event.currentTarget.value) : event.currentTarget.value)}>
                        {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
                      </select>
                    ) : kind === 'number' ? (
                      <input id={id} type="number" min="1" max="65535" step="1" value={value} aria-describedby={`${id}-source settings-server-note`} onChange={(event) => update(event.currentTarget.value === '' ? '' : Number(event.currentTarget.value))} />
                    ) : (
                      <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source settings-server-note`} onChange={(event) => update(event.currentTarget.checked)} />
                    )}
                  </label>
                  <p className="settings-source" id={`${id}-source`}>
                    Effective: {webValueLabel(field, effective)} · Source: {sourceLabel(source)}
                  </p>
                  {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${label}`} onClick={() => {
                    const next = clearWebField(webDraft, section, field);
                    setWebDraft(next);
                    saveWeb('project', next);
                  }}>Clear project override</button>}
                </div>
              );
            })}
          </fieldset>
        ) : (
          <p className="settings-loading" role={webSettingsError ? 'alert' : 'status'}>
            {webSettingsError ? `Unable to load web preferences: ${webSettingsError}` : 'Loading web preferences…'}
          </p>
        )}
        <p className="settings-scope-note" id="settings-server-note">Server port and auto-open changes apply on the next guarana web invocation.</p>
        {webSettingsError && settings && <p className="settings-feedback settings-feedback--error" role="alert">Unable to refresh web preferences: {webSettingsError}</p>}
        {webFeedback && <p className={`settings-feedback settings-feedback--${webFeedback.type}`} role={webFeedback.type === 'error' ? 'alert' : 'status'}>{webFeedback.text}</p>}
        {settings && <button className="settings-save" type="button" disabled={webSaving} onClick={() => saveWeb()}>{webSaving ? 'Saving…' : `Save ${sourceLabel(webScope)} web preferences`}</button>}
      </section>
    </section>
  );
}
