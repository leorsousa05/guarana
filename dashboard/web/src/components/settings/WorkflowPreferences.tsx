import { WORKFLOW_FIELDS, LEARNING_REVIEW_AUTO_ACCEPT_FIELD, MEMORY_AUTO_INJECT_FIELD, PREFERENCE_BUDGET_FIELD } from './constants.ts';
import { clearScopedField, fieldValue, scopedFieldUpdate, setScopedField } from './documents.ts';
import { editingCopy, sourceLabel } from './copy.ts';
import { recallModeState, setRecallMode } from './recallFields.ts';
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
      className="settings-section"
    >
      <div className="settings-section-head">
        <div>
          <p className="settings-kicker">Automation</p>
          <h3 id="settings-workflow-title">Workflow preferences</h3>
        </div>
        <ScopePicker name="Workflow preference scope" value={scope} onChange={onScopeChange} />
      </div>
      <p className="settings-scope-copy">{editingCopy(scope)}</p>
      {workflow ? (
        <fieldset className="settings-fields" disabled={saving}>
          <legend className="settings-legend">Effective behavior</legend>
          {(() => {
            const { lexical, local, custom } = recallModeState(scope, draft, workflow.global, workflow.effective);
            const choose = (mode: string) => {
              const selected = setRecallMode(draft, mode);
              onDraftChange(selected);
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
            const value = workflowValue(scope, draft, workflow.global, name);
            const source = workflow.sources?.[name] || 'default';
            const canClear = scope === 'project' && Object.hasOwn(draft?.[name] || {}, 'enabled');
            return (
              <div className="settings-row" key={name}>
                <label className="settings-toggle" htmlFor={`settings-workflow-${name}`}>
                  <span>{label}</span>
                  <input
                    id={`settings-workflow-${name}`}
                    type="checkbox"
                    checked={value}
                    aria-describedby={`settings-workflow-source-${name}`}
                    onChange={(event) => onDraftChange(workflowFieldUpdate(name, event))}
                  />
                </label>
                <p className="settings-source" id={`settings-workflow-source-${name}`}>
                  Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                </p>
                {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${label}`} onClick={() => onClearProjectOverride(clearWorkflowField(draft, name))}>Clear project override</button>}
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
              <div className="settings-row" key={id}>
                <label className="settings-toggle" htmlFor={id}>
                  <span>Automatically inject saved memory preferences</span>
                  <input
                    id={id}
                    type="checkbox"
                    checked={value}
                    aria-describedby={`${id}-source settings-workflow-memory-note`}
                    onChange={(event) => onDraftChange(workflowMemoryAutoInjectUpdate(event))}
                  />
                </label>
                <p className="settings-source" id={`${id}-source`}>
                  Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}
                </p>
                {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for automatic memory preference injection" onClick={() => onClearProjectOverride(clearWorkflowMemoryAutoInject(draft))}>Clear project override</button>}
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
            return <div className="settings-row" key={id}>
              <label className="settings-toggle" htmlFor={id}><span>Enable post-task learning review</span>
                <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(scopedFieldUpdate(section, field, event))} />
              </label>
              <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
              {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for learning review" onClick={() => onClearProjectOverride(clearScopedField(draft, section, field))}>Clear project override</button>}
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
            return <div className="settings-row" key={id}>
              <label className="settings-control" htmlFor={id}><span>{field === 'consultationPolicy' ? 'Advisor consultation policy' : 'Maximum Advisor consultations per task'}</span>
                {field === 'consultationPolicy'
                  ? <select id={id} value={value} onChange={(event) => onDraftChange(scopedFieldUpdate(section, field, event))}><option value="recommended">Recommended</option><option value="manual">Manual</option></select>
                  : <input id={id} type="number" min="1" step="1" value={value} onChange={(event) => {
                    const number = Number(event.currentTarget.value);
                    if (Number.isSafeInteger(number) && number > 0) onDraftChange((current) => setScopedField(current, section, field, number));
                  }} />}
              </label>
              <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective} · Source: {sourceLabel(source)}</p>
              {canClear && <button className="settings-clear" type="button" aria-label={`Clear project override for ${field}`} onClick={() => onClearProjectOverride(clearScopedField(draft, section, field))}>Clear project override</button>}
            </div>;
          })}
          {(() => {
            const field = LEARNING_REVIEW_AUTO_ACCEPT_FIELD;
            const id = `settings-workflow-learning-review-${field}`;
            const effective = workflow.effective?.learningReview?.[field] === true;
            const source = workflow.sources?.learningReview?.[field] || 'default';
            const value = workflowLearningReviewValue(scope, draft, workflow.global);
            const canClear = scope === 'project' && Object.hasOwn(draft?.learningReview || {}, field);
            return <div className="settings-row" key={id}>
              <label className="settings-toggle" htmlFor={id}><span>Automatically accept learning-review proposals</span>
                <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(scopedFieldUpdate('learningReview', field, event))} />
              </label>
              <p className="settings-source" id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
              {canClear && <button className="settings-clear" type="button" onClick={() => onClearProjectOverride(clearWorkflowLearningReviewAutoAccept(draft))}>Clear project override</button>}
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
              <div className="settings-row" key={id}>
                <label className="settings-control" htmlFor={id}>
                  <span>Current-project + Global preference injection budget (tokens)</span>
                  <select
                    id={id}
                    value={value}
                    aria-describedby={`${id}-source settings-workflow-budget-note`}
                    onChange={(event) => onDraftChange(workflowBudgetUpdate(event))}
                  >
                    {workflowBudgetOptions(value).map(([optionValue, optionLabel]) => (
                      <option key={optionValue === '' ? 'automatic' : optionValue} value={optionValue}>{optionLabel}</option>
                    ))}
                  </select>
                </label>
                <p className="settings-source" id={`${id}-source`}>
                  Effective for selected project: {effective == null ? 'model context when available' : `${effective} tokens`} · Source: {sourceLabel(source)}
                </p>
                <p className="settings-source" id={`${id}-estimate`} role={estimateLine.role}>
                  {estimateLine.text}
                </p>
                {canClear && <button className="settings-clear" type="button" aria-label="Clear project override for preference injection budget" onClick={() => onClearProjectOverride(clearWorkflowBudgetField(draft))}>Clear project override</button>}
              </div>
            );
          })()}
        </fieldset>
      ) : (
        <p className="settings-loading" role={loadError ? 'alert' : 'status'}>
          {loadError ? `Unable to load workflow preferences: ${loadError}` : 'Loading workflow preferences…'}
        </p>
      )}
      <p className="settings-scope-note" id="settings-workflow-budget-note">
        Complete preference records are injected in trust and priority order when they fit the budget; records that do not fit are omitted without truncation. UTF-8 serialized byte length is compared with the token budget as an estimate, not exact tokenization or remaining conversation capacity. When unset, model context is used.
      </p>
      <p className="settings-scope-note" id="settings-workflow-memory-note">
        When disabled, saved preferences are not automatically injected into the prompt. Explicit on-demand memory search remains available. Spec files are not automatically injected either; consult only relevant records when needed. This setting does not affect those on-demand reads.
      </p>
      {loadError && workflow && <p className="settings-feedback settings-feedback--error" role="alert">Unable to refresh workflow preferences: {loadError}</p>}
      {feedback && <p className={`settings-feedback settings-feedback--${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      {workflow && <button className="settings-save" type="button" disabled={saving} onClick={() => onSave()}>{saving ? 'Saving…' : `Save ${sourceLabel(scope)} workflow preferences`}</button>}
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
