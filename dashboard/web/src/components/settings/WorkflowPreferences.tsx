import { WORKFLOW_FIELDS, LEARNING_REVIEW_AUTO_ACCEPT_FIELD, MEMORY_AUTO_INJECT_FIELD, PREFERENCE_BUDGET_FIELD } from './constants.ts';
import { clearScopedField, fieldValue, scopedFieldUpdate, setScopedField } from './documents.ts';
import { editingCopy, sourceLabel } from './copy.ts';
import { recallModeState, setRecallMode } from './recallFields.ts';
import {
  SETTINGS_CLEAR_CLASS,
  SETTINGS_CONTROL_CLASS,
  SETTINGS_FEEDBACK_CLASS,
  SETTINGS_FEEDBACK_TONE,
  SETTINGS_FIELDS_CLASS,
  SETTINGS_FIELD_CLASS,
  SETTINGS_KICKER_CLASS,
  SETTINGS_LEGEND_CLASS,
  SETTINGS_ROW_CLASS,
  SETTINGS_SAVE_CLASS,
  SETTINGS_SCOPE_NOTE_CLASS,
  SETTINGS_SECTION_CLASS,
  SETTINGS_SECTION_HEAD_CLASS,
  SETTINGS_SOURCE_CLASS,
  SETTINGS_TOGGLE_CLASS,
} from './classes.ts';
import { ScopePicker } from './ScopePicker.tsx';
import { WorkflowAdvancedSettings } from './WorkflowAdvancedSettings.tsx';
import {
  clearWorkflowBudgetField,
  clearWorkflowField,
  clearWorkflowLearningReviewAutoAccept,
  clearWorkflowMemoryAutoInject,
  workflowBudgetOptions,
  workflowBudgetUpdate,
  workflowBudgetValue,
  workflowFieldUpdate,
  workflowLearningReviewValue,
  workflowMemoryAutoInjectUpdate,
  workflowMemoryAutoInjectValue,
  workflowValue,
} from './workflowFields.ts';
import type { Feedback, PreferenceStatus, SetSettingsDraft, SettingsDocument, SettingsScope, SettingsScopeResponse } from './types.ts';

const SETTINGS_MODE_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0.6rem] my-[0.65rem] border-0 p-0 [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)]';
const SETTINGS_MODE_LEGEND_CLASS = 'col-span-full p-0 mb-[0.15rem] font-display font-semibold text-[0.76rem] leading-[normal]';
const MODE_CARD_BASE_CLASS = 'flex items-center gap-[0.65rem] min-h-[3.2rem] px-[0.8rem] py-[0.65rem] font-display font-semibold text-[0.78rem] leading-[normal] cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[color:var(--guarana)] [&_input]:flex-[0_0_auto] [&_input]:w-4 [&_input]:h-4 [&_input]:m-0 [&_input]:accent-[color:var(--global-accent)] [&_input:focus-visible]:outline-offset-[3px]!';

function modeCardClass(selected: boolean) {
  return `${MODE_CARD_BASE_CLASS} ${selected ? 'border border-[color:var(--global-accent)] bg-hover' : 'border border-rule bg-paper'}`;
}

interface WorkflowPreferencesProps {
  hidden: boolean;
  scope: SettingsScope;
  onScopeChange: (scope: SettingsScope) => void;
  draft: SettingsDocument;
  onDraftChange: SetSettingsDraft;
  workflow: SettingsScopeResponse | null;
  loadError: string | null | undefined;
  saving: boolean;
  feedback: Feedback | null;
  estimateLine: PreferenceStatus;
  onSave: () => void;
  onClearProjectOverride: (next: SettingsDocument) => void;
}

export function WorkflowPreferences({
  hidden,
  scope,
  onScopeChange,
  draft,
  onDraftChange,
  workflow,
  loadError,
  saving,
  feedback,
  estimateLine,
  onSave,
  onClearProjectOverride,
}: WorkflowPreferencesProps) {
  return (
    <section
      id="settings-panel-automation"
      role="tabpanel"
      aria-labelledby="settings-tab-automation settings-workflow-title"
      tabIndex={0}
      hidden={hidden}
      className={SETTINGS_SECTION_CLASS}
    >
      <div className={SETTINGS_SECTION_HEAD_CLASS}>
        <div>
          <p className={SETTINGS_KICKER_CLASS}>Automation</p>
          <h3 id="settings-workflow-title">Workflow preferences</h3>
        </div>
        <ScopePicker name="Workflow preference scope" value={scope} onChange={onScopeChange} />
      </div>
      <p className={SETTINGS_SCOPE_NOTE_CLASS}>{editingCopy(scope)}</p>
      {workflow ? (
        <fieldset className={SETTINGS_FIELDS_CLASS} disabled={saving}>
          <legend className={SETTINGS_LEGEND_CLASS}>Effective behavior</legend>
          {(() => {
            const { lexical, local, custom } = recallModeState(scope, draft, workflow.global, workflow.effective);
            const choose = (mode: string) => {
              const selected = setRecallMode(draft, mode);
              onDraftChange(selected);
            };
            return <div className={SETTINGS_ROW_CLASS}>
              <fieldset className={SETTINGS_MODE_CLASS}>
                <legend className={SETTINGS_MODE_LEGEND_CLASS}>How should information be found?</legend>
                <label className={modeCardClass(lexical)}><input type="radio" name="settings-memory-recall-mode" checked={lexical} onChange={() => choose('lexical')} /><span>Find by words</span></label>
                <label className={modeCardClass(local)}><input type="radio" name="settings-memory-recall-mode" checked={local} onChange={() => choose('local')} /><span>Find by meaning</span></label>
              </fieldset>
              {custom && <p className={SETTINGS_SCOPE_NOTE_CLASS} role="status">Custom settings are active. Choose an option above to change them.</p>}
            </div>;
          })()}
          {WORKFLOW_FIELDS.map(({ name, label }) => {
            const effective = workflow.effective?.[name]?.enabled !== false;
            const value = workflowValue(scope, draft, workflow.global, name);
            const source = workflow.sources?.[name] || 'default';
            const canClear = scope === 'project' && Object.hasOwn(draft?.[name] || {}, 'enabled');
            return (
              <div className={SETTINGS_ROW_CLASS} key={name}>
                <label className={SETTINGS_TOGGLE_CLASS} htmlFor={`settings-workflow-${name}`}>
                  <span>{label}</span>
                  <input
                    id={`settings-workflow-${name}`}
                    type="checkbox"
                    checked={value}
                    aria-describedby={`settings-workflow-source-${name}`}
                    onChange={(event) => onDraftChange(workflowFieldUpdate(name, event))}
                  />
                </label>
                <p className={SETTINGS_SOURCE_CLASS} id={`settings-workflow-source-${name}`}>
                  Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                </p>
                {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label={`Clear project override for ${label}`} onClick={() => onClearProjectOverride(clearWorkflowField(draft, name))}>Clear project override</button>}
              </div>
            );
          })}
          {(() => {
            const field = MEMORY_AUTO_INJECT_FIELD;
            const id = `settings-workflow-memory-${field}`;
            const effective = workflow.effective?.memory?.[field] !== false;
            const source = workflow.sources?.memory?.[field] || 'default';
            const value = workflowMemoryAutoInjectValue(scope, draft, workflow.global);
            const canClear = scope === 'project' && Object.hasOwn(draft?.memory || {}, field);
            return (
              <div className={SETTINGS_ROW_CLASS} key={id}>
                <label className={SETTINGS_TOGGLE_CLASS} htmlFor={id}>
                  <span>Automatically inject saved memory preferences</span>
                  <input
                    id={id}
                    type="checkbox"
                    checked={value}
                    aria-describedby={`${id}-source settings-workflow-memory-note`}
                    onChange={(event) => onDraftChange(workflowMemoryAutoInjectUpdate(event))}
                  />
                </label>
                <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>
                  Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                </p>
                {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label="Clear project override for automatic memory preference injection" onClick={() => onClearProjectOverride(clearWorkflowMemoryAutoInject(draft))}>Clear project override</button>}
              </div>
            );
          })()}
          {(() => {
            const section = 'learningReview';
            const field = 'enabled';
            const id = `settings-workflow-${section}-${field}`;
            const effective = workflow.effective?.[section]?.[field] === true;
            const source = workflow.sources?.[section]?.[field] || 'default';
            const value = fieldValue(scope, draft, workflow.global, section, field, false);
            const canClear = scope === 'project' && Object.hasOwn(draft?.[section] || {}, field);
            return <div className={SETTINGS_ROW_CLASS} key={id}>
              <label className={SETTINGS_TOGGLE_CLASS} htmlFor={id}><span>Enable post-task learning review</span>
                <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(scopedFieldUpdate(section, field, event))} />
              </label>
              <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
              {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label="Clear project override for learning review" onClick={() => onClearProjectOverride(clearScopedField(draft, section, field))}>Clear project override</button>}
            </div>;
          })()}
          {(['consultationPolicy', 'maxConsultationsPerTask']).map((field) => {
            const section = 'advisor';
            const id = `settings-workflow-${section}-${field}`;
            const fallback = field === 'consultationPolicy' ? 'recommended' : 3;
            const effective = workflow.effective?.[section]?.[field] ?? fallback;
            const source = workflow.sources?.[section]?.[field] || 'default';
            const value = fieldValue(scope, draft, workflow.global, section, field, fallback);
            const canClear = scope === 'project' && Object.hasOwn(draft?.[section] || {}, field);
            return <div className={SETTINGS_ROW_CLASS} key={id}>
              <label className={SETTINGS_CONTROL_CLASS} htmlFor={id}><span>{field === 'consultationPolicy' ? 'Advisor consultation policy' : 'Maximum Advisor consultations per task'}</span>
                {field === 'consultationPolicy'
                  ? <select id={id} className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)]`} value={value} onChange={(event) => onDraftChange(scopedFieldUpdate(section, field, event))}><option value="recommended">Recommended</option><option value="manual">Manual</option></select>
                  : <input id={id} type="number" className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)] justify-self-end`} min="1" step="1" value={value} onChange={(event) => {
                    const number = Number(event.currentTarget.value);
                    if (Number.isSafeInteger(number) && number > 0) onDraftChange((current) => setScopedField(current, section, field, number));
                  }} />}
              </label>
              <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>Effective for selected project: {effective} · Source: {sourceLabel(source)}</p>
              {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label={`Clear project override for ${field}`} onClick={() => onClearProjectOverride(clearScopedField(draft, section, field))}>Clear project override</button>}
            </div>;
          })}
          {(() => {
            const field = LEARNING_REVIEW_AUTO_ACCEPT_FIELD;
            const id = `settings-workflow-learning-review-${field}`;
            const effective = workflow.effective?.learningReview?.[field] === true;
            const source = workflow.sources?.learningReview?.[field] || 'default';
            const value = workflowLearningReviewValue(scope, draft, workflow.global);
            const canClear = scope === 'project' && Object.hasOwn(draft?.learningReview || {}, field);
            return <div className={SETTINGS_ROW_CLASS} key={id}>
              <label className={SETTINGS_TOGGLE_CLASS} htmlFor={id}><span>Automatically accept learning-review proposals</span>
                <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(scopedFieldUpdate('learningReview', field, event))} />
              </label>
              <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
              {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" onClick={() => onClearProjectOverride(clearWorkflowLearningReviewAutoAccept(draft))}>Clear project override</button>}
            </div>;
          })()}
          {(() => {
            const field = PREFERENCE_BUDGET_FIELD;
            const id = `settings-workflow-memory-${field}`;
            const effective = workflow.effective?.memory?.[field];
            const source = workflow.sources?.memory?.[field] || 'default';
            const value = workflowBudgetValue(scope, draft, workflow.global);
            const canClear = scope === 'project' && Object.hasOwn(draft?.memory || {}, field);
            return (
              <div className={SETTINGS_ROW_CLASS} key={id}>
                <label className={SETTINGS_CONTROL_CLASS} htmlFor={id}>
                  <span>Current-project + Global preference injection budget (tokens)</span>
                  <select
                    id={id}
                    className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)]`}
                    value={value}
                    aria-describedby={`${id}-source settings-workflow-budget-note`}
                    onChange={(event) => onDraftChange(workflowBudgetUpdate(event))}
                  >
                    {workflowBudgetOptions(value).map(([optionValue, optionLabel]) => (
                      <option key={optionValue === '' ? 'automatic' : optionValue} value={optionValue}>{optionLabel}</option>
                    ))}
                  </select>
                </label>
                <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>
                  Effective for selected project: {effective == null ? 'model context when available' : `${effective} tokens`} · Source: {sourceLabel(source)}
                </p>
                <p className={SETTINGS_SOURCE_CLASS} id={`${id}-estimate`} role={estimateLine.role}>
                  {estimateLine.text}
                </p>
                {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label="Clear project override for preference injection budget" onClick={() => onClearProjectOverride(clearWorkflowBudgetField(draft))}>Clear project override</button>}
              </div>
            );
          })()}
        </fieldset>
      ) : (
        <p className={SETTINGS_FEEDBACK_CLASS} role={loadError ? 'alert' : 'status'}>
          {loadError ? `Unable to load workflow preferences: ${loadError}` : 'Loading workflow preferences…'}
        </p>
      )}
      <p className={SETTINGS_SCOPE_NOTE_CLASS} id="settings-workflow-budget-note">
        Complete preference records are injected in trust and priority order when they fit the budget; records that do not fit are omitted without truncation. UTF-8 serialized byte length is compared with the token budget as an estimate, not exact tokenization or remaining conversation capacity. When unset, model context is used.
      </p>
      <p className={SETTINGS_SCOPE_NOTE_CLASS} id="settings-workflow-memory-note">
        When disabled, saved preferences are not automatically injected into the prompt. Explicit on-demand memory search remains available. Spec files are not automatically injected either; consult only relevant records when needed. This setting does not affect those on-demand reads.
      </p>
      {loadError && workflow && <p className={`${SETTINGS_FEEDBACK_CLASS} ${SETTINGS_FEEDBACK_TONE.error}`} role="alert">Unable to refresh workflow preferences: {loadError}</p>}
      {feedback && <p className={`${SETTINGS_FEEDBACK_CLASS} ${SETTINGS_FEEDBACK_TONE[feedback.type] ?? ''}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      {workflow && <button className={SETTINGS_SAVE_CLASS} type="button" disabled={saving} onClick={() => onSave()}>{saving ? 'Saving…' : `Save ${sourceLabel(scope)} workflow preferences`}</button>}
      {workflow && <WorkflowAdvancedSettings
        scope={scope}
        draft={draft}
        onDraftChange={onDraftChange}
        workflow={workflow}
        saving={saving}
        onClearProjectOverride={onClearProjectOverride}
      />}
    </section>
  );
}
