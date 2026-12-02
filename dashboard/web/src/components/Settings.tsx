import { useEffect, useState } from 'react';
import { Models } from './Models.tsx';
import { handleTabKeyDown } from './common.tsx';
import { useProjectFetch } from '../lib/projectApi.ts';
import { usePoll } from '../hooks/usePoll.ts';
import { SETTINGS_TABS } from './settings/constants.ts';
import { copySettings, putScopedSettings } from './settings/documents.ts';
import { preferenceEstimateStatus, sourceLabel } from './settings/copy.ts';
import { WebPreferences } from './settings/WebPreferences.tsx';
import { WorkflowPreferences } from './settings/WorkflowPreferences.tsx';
import type {
  Feedback,
  PreferenceEstimate,
  SettingsDocument,
  SettingsScope,
  SettingsScopeResponse,
} from './settings/types.ts';

const SETTINGS_TAB_BASE_CLASS = 'min-w-0 min-h-[2.75rem] border-0 border-b-2 mb-[-1px] bg-transparent px-[0.25rem] py-[0.45rem] font-display font-semibold text-[0.7rem] leading-[normal] text-center uppercase tracking-[0.06em] [overflow-wrap:anywhere] cursor-pointer hover:border-b-ink [@media(max-width:480px)]:text-[0.64rem] [@media(max-width:480px)]:tracking-[0.035em]';

// Active and inactive tabs set the same properties, so each state gets its own
// colors rather than overriding one with the other.
function settingsTabClass(active: boolean) {
  return `${SETTINGS_TAB_BASE_CLASS} ${active ? 'border-b-[color:var(--guarana)] text-[color:var(--guarana)]' : 'border-b-transparent text-ink'}`;
}

// Public surface: these helpers are re-exported so importers and tests keep their existing paths.
export {
  clearScopedField as clearWebField,
  putScopedSettings,
  scopedFieldUpdate,
  setScopedField as setWebField,
} from './settings/documents.ts';
export {
  clearRecallField,
  recallCheckboxUpdate,
  recallModeState,
  setRecallField,
  setRecallMode,
} from './settings/recallFields.ts';
export {
  clearWorkflowBudgetField,
  clearWorkflowField,
  clearWorkflowLearningReviewAutoAccept,
  clearWorkflowMemoryAutoInject,
  setWorkflowBudgetField,
  setWorkflowField,
  setWorkflowLearningReviewAutoAccept,
  setWorkflowMemoryAutoInject,
  workflowBudgetUpdate,
  workflowFieldUpdate,
  workflowMemoryAutoInjectUpdate,
} from './settings/workflowFields.ts';

interface SettingsProps {
  webSettings?: SettingsScopeResponse | null;
  webSettingsError?: string | null;
  onWebSettingsUpdated?: (settings: SettingsScopeResponse) => void;
  workflowSettings?: SettingsScopeResponse | null;
  workflowSettingsError?: string | null;
  refreshWorkflowSettings?: () => void;
}

function useLatestSettings<T>(current: T, incoming: T | null | undefined, setCurrent: (next: T) => void) {
  useEffect(() => {
    if (incoming && JSON.stringify(current) !== JSON.stringify(incoming)) setCurrent(incoming);
  }, [current, incoming, setCurrent]);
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
  const [webState, setWebState] = useState<SettingsScopeResponse | null>(webSettings || null);
  const [workflowState, setWorkflowState] = useState<SettingsScopeResponse | null>(workflowSettings || null);
  const [webScope, setWebScope] = useState<SettingsScope>('project');
  const [workflowScope, setWorkflowScope] = useState<SettingsScope>('project');
  const [webDraft, setWebDraft] = useState<SettingsDocument>(() => copySettings(webSettings?.project));
  const [workflowDraft, setWorkflowDraft] = useState<SettingsDocument>(() => copySettings(workflowSettings?.project));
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

  // Clearing a project override updates the draft and saves the project scope in one step.
  const clearWorkflowOverride = (next: SettingsDocument) => {
    setWorkflowDraft(next);
    saveWorkflow('project', next);
  };
  const clearWebOverride = (next: SettingsDocument) => {
    setWebDraft(next);
    saveWeb('project', next);
  };

  const settings = webState || webSettings;
  const workflow = workflowState || workflowSettings;
  return (
    <section className="w-full max-w-[76rem] min-w-0 [&_*]:min-w-0 [overflow-wrap:anywhere] [&_[role='tabpanel'][hidden]]:hidden" aria-label="Settings">
      <h2 className="font-display text-[1.05rem] font-bold uppercase tracking-[0.06em] mt-6 mb-[0.45rem] pb-[0.3rem] border-b border-[color:var(--hairline)]">Settings</h2>
      <p className="max-w-[68ch] mt-[-0.35rem] mb-[1.1rem] text-[0.76rem] opacity-[0.75]">Project model defaults, workflow automation, and dashboard preferences.</p>

      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[0.35rem] mb-[0.9rem] border-b border-ink [@media(max-width:480px)]:gap-[0.15rem]" role="tablist" aria-label="Settings sections" onKeyDown={(event) => handleTabKeyDown(event, SETTINGS_TABS.map(([id]) => id), setSettingsTab)}>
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
            className={settingsTabClass(settingsTab === id)}
            onClick={() => setSettingsTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="settings-panel-models" role="tabpanel" aria-labelledby="settings-tab-models" tabIndex={0} hidden={settingsTab !== 'models'}>
        <Models />
      </div>

      <WorkflowPreferences
        hidden={settingsTab !== 'automation'}
        scope={workflowScope}
        onScopeChange={setWorkflowScope}
        draft={workflowDraft}
        onDraftChange={setWorkflowDraft}
        workflow={workflow ?? null}
        loadError={workflowSettingsError}
        saving={workflowSaving}
        feedback={workflowFeedback}
        estimateLine={preferenceEstimateLine}
        onSave={() => saveWorkflow()}
        onClearProjectOverride={clearWorkflowOverride}
      />

      <WebPreferences
        hidden={settingsTab !== 'dashboard'}
        scope={webScope}
        onScopeChange={setWebScope}
        draft={webDraft}
        onDraftChange={setWebDraft}
        settings={settings ?? null}
        loadError={webSettingsError}
        saving={webSaving}
        feedback={webFeedback}
        onSave={() => saveWeb()}
        onClearProjectOverride={clearWebOverride}
      />
    </section>
  );
}
