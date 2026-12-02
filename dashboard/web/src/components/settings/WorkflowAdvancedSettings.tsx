import { sourceLabel } from './copy.ts';
import { MEMORY_RECALL_FIELDS, MEMORY_RECALL_TRIGGERS, MEMORY_RECALL_TRIGGER_LABELS } from './constants.ts';
import { clearRecallField, recallCheckboxUpdate, setRecallField } from './recallFields.ts';
import {
  SETTINGS_CLEAR_CLASS,
  SETTINGS_CONTROL_CLASS,
  SETTINGS_FIELDS_CLASS,
  SETTINGS_FIELD_CLASS,
  SETTINGS_ROW_CLASS,
  SETTINGS_SCOPE_NOTE_CLASS,
  SETTINGS_SOURCE_CLASS,
  SETTINGS_TOGGLE_CLASS,
} from './ScopePicker.tsx';
import type { SetSettingsDraft, SettingsDocument, SettingsScope, SettingsScopeResponse } from './types.ts';

interface WorkflowAdvancedSettingsProps {
  scope: SettingsScope;
  draft: SettingsDocument;
  onDraftChange: SetSettingsDraft;
  workflow: SettingsScopeResponse;
  saving: boolean;
  onClearProjectOverride: (next: SettingsDocument) => void;
}

export function WorkflowAdvancedSettings({
  scope,
  draft,
  onDraftChange,
  workflow,
  saving,
  onClearProjectOverride,
}: WorkflowAdvancedSettingsProps) {
  return (
    <details>
      <summary>Advanced settings</summary>
      <fieldset className={SETTINGS_FIELDS_CLASS} disabled={saving}>
        {MEMORY_RECALL_FIELDS.map(([field, label, kind, fallback]) => {
          const id = `settings-workflow-memory-recall-${field}`;
          const configured = Object.hasOwn(draft?.memory?.recall || {}, field)
            ? draft.memory.recall[field]
            : scope === 'project' && Object.hasOwn(workflow.global?.memory?.recall || {}, field)
              ? workflow.global.memory.recall[field] : fallback;
          const effective = workflow.effective?.memory?.recall?.[field] ?? fallback;
          const source = workflow.sources?.memory?.recall?.[field] || 'default';
          const canClear = scope === 'project' && Object.hasOwn(draft?.memory?.recall || {}, field);
          return <div className={SETTINGS_ROW_CLASS} key={id}>
            <label className={kind === 'checkbox' ? SETTINGS_TOGGLE_CLASS : SETTINGS_CONTROL_CLASS} htmlFor={id}>
              <span>{label}</span>
              {kind === 'checkbox'
                ? <input id={id} type="checkbox" checked={configured} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(recallCheckboxUpdate(field, event))} />
                : kind === 'select'
                  ? <select id={id} className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)]`} value={configured} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange((current) => setRecallField(current, field, event.currentTarget.value))}>{fallback === 'lexical' ? [['lexical', 'By words'], ['semantic', 'By meaning'], ['hybrid', 'Combined']].map(([value, label]) => <option key={value} value={value}>{label}</option>) : fallback === 'ollama' ? [['ollama', 'On this computer'], ['openai-compatible', 'External service']].map(([value, label]) => <option key={value} value={value}>{label}</option>) : <option value="rrf">Rank by position</option>}</select>
                  : kind === 'text'
                    ? <input id={id} type="text" value={configured} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange((current) => setRecallField(current, field, event.currentTarget.value))} />
                    : <input id={id} type="number" className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)] justify-self-end`} min={field === 'minRelevance' || field === 'minSimilarity' ? '0' : '1'} max={field === 'minRelevance' || field === 'minSimilarity' ? '1' : undefined} step={field === 'minRelevance' || field === 'minSimilarity' ? '0.01' : '1'} value={configured} aria-describedby={`${id}-source`} onChange={(event) => {
                      const number = Number(event.currentTarget.value);
                      if (Number.isFinite(number) && number >= 0 && (field === 'minRelevance' || field === 'minSimilarity' ? number <= 1 : Number.isSafeInteger(number) && number > 0)) onDraftChange((current) => setRecallField(current, field, number));
                    }} />}
            </label>
            <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>Effective for selected project: {field === 'enabled' ? (effective ? 'enabled' : 'disabled') : effective} · Source: {sourceLabel(source)}</p>
            {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label={`Clear project override for ${label}`} onClick={() => onClearProjectOverride(clearRecallField(draft, field))}>Clear project override</button>}
          </div>;
        })}
        {(() => {
          const memory = scope === 'global' ? draft?.memory || {} : workflow.global?.memory || {};
          const authorized = memory.remoteEmbeddingsAuthorized ?? false;
          const endpoint = memory.embeddingEndpoint ?? '';
          return <>
            <div className={SETTINGS_ROW_CLASS}>
              <p className={SETTINGS_SCOPE_NOTE_CLASS}>External search sends project information to the configured address. Permission and address are managed in Global settings.</p>
            </div>
            {scope === 'global' ? <>
              <div className={SETTINGS_ROW_CLASS}><label className={SETTINGS_TOGGLE_CLASS} htmlFor="settings-workflow-remote-authorized"><span>Allow external search</span><input id="settings-workflow-remote-authorized" type="checkbox" checked={authorized} onChange={(event) => onDraftChange((current) => ({ ...current, memory: { ...(current.memory || {}), remoteEmbeddingsAuthorized: event.currentTarget.checked } }))} /></label></div>
              <div className={SETTINGS_ROW_CLASS}><label className={SETTINGS_CONTROL_CLASS} htmlFor="settings-workflow-embedding-endpoint"><span>Search service address</span><input id="settings-workflow-embedding-endpoint" type="url" value={endpoint} onChange={(event) => onDraftChange((current) => ({ ...current, memory: { ...(current.memory || {}), embeddingEndpoint: event.currentTarget.value } }))} /></label></div>
            </> : <p className={SETTINGS_SCOPE_NOTE_CLASS}>These settings are managed in Global settings and cannot be changed for this project.</p>}
          </>;
        })()}
        {MEMORY_RECALL_TRIGGERS.map((trigger) => {
          const field = `triggers.${trigger}`;
          const id = `settings-workflow-memory-recall-${field.replace('.', '-')}`;
          const configured = Object.hasOwn(draft?.memory?.recall?.triggers || {}, trigger)
            ? draft.memory.recall.triggers[trigger]
            : scope === 'project' && Object.hasOwn(workflow.global?.memory?.recall?.triggers || {}, trigger)
              ? workflow.global.memory.recall.triggers[trigger] : true;
          const effective = workflow.effective?.memory?.recall?.triggers?.[trigger] ?? true;
          const source = workflow.sources?.memory?.recall?.triggers?.[trigger] || 'default';
          const canClear = scope === 'project' && Object.hasOwn(draft?.memory?.recall?.triggers || {}, trigger);
          const label = MEMORY_RECALL_TRIGGER_LABELS[trigger];
          return <div className={SETTINGS_ROW_CLASS} key={id}>
            <label className={SETTINGS_TOGGLE_CLASS} htmlFor={id}><span>{label}</span>
              <input id={id} type="checkbox" checked={configured} aria-describedby={`${id}-source`} onChange={(event) => onDraftChange(recallCheckboxUpdate(field, event))} />
            </label>
            <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>Effective for selected project: {effective ? 'enabled' : 'disabled'} · Source: {sourceLabel(source)}</p>
            {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label={`Clear project override for ${label}`} onClick={() => onClearProjectOverride(clearRecallField(draft, field))}>Clear project override</button>}
          </div>;
        })}
      </fieldset>
    </details>
  );
}
