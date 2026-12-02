import { WEB_DEFAULTS, WEB_FIELDS } from './constants.ts';
import { clearScopedField, fieldValue, setScopedField } from './documents.ts';
import { editingCopy, sourceLabel, webValueLabel } from './copy.ts';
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
import type { Feedback, SetSettingsDraft, SettingsDocument, SettingsScope, SettingsScopeResponse } from './types.ts';

interface WebPreferencesProps {
  hidden: boolean;
  scope: SettingsScope;
  onScopeChange: (scope: SettingsScope) => void;
  draft: SettingsDocument;
  onDraftChange: SetSettingsDraft;
  settings: SettingsScopeResponse | null;
  loadError: string | null | undefined;
  saving: boolean;
  feedback: Feedback | null;
  onSave: () => void;
  onClearProjectOverride: (next: SettingsDocument) => void;
}

export function WebPreferences({
  hidden,
  scope,
  onScopeChange,
  draft,
  onDraftChange,
  settings,
  loadError,
  saving,
  feedback,
  onSave,
  onClearProjectOverride,
}: WebPreferencesProps) {
  return (
    <section
      id="settings-panel-dashboard"
      role="tabpanel"
      aria-labelledby="settings-tab-dashboard settings-web-title"
      tabIndex={0}
      hidden={hidden}
      className={SETTINGS_SECTION_CLASS}
    >
      <div className={SETTINGS_SECTION_HEAD_CLASS}>
        <div>
          <p className={SETTINGS_KICKER_CLASS}>Dashboard</p>
          <h3 id="settings-web-title">Web preferences</h3>
        </div>
        <ScopePicker name="Web preference scope" value={scope} onChange={onScopeChange} />
      </div>
      <p className={SETTINGS_SCOPE_NOTE_CLASS}>{editingCopy(scope)}</p>
      {settings ? (
        <fieldset className={SETTINGS_FIELDS_CLASS} disabled={saving}>
          <legend className={SETTINGS_LEGEND_CLASS}>Effective preferences</legend>
          {WEB_FIELDS.map(({ section, field, label, kind, options = [] }) => {
            const id = `settings-web-${section}-${field}`;
            const effective = settings.effective?.[section]?.[field] ?? WEB_DEFAULTS[section][field];
            const source = settings.sources?.[section]?.[field] || 'default';
            const value = fieldValue(scope, draft, settings.global, section, field, WEB_DEFAULTS[section][field]);
            const canClear = scope === 'project' && Object.hasOwn(draft?.[section] || {}, field);
            const update = (newValue: unknown) => onDraftChange((current) => setScopedField(current, section, field, newValue));
            return (
              <div className={SETTINGS_ROW_CLASS} key={`${section}.${field}`}>
                <label className={kind === 'checkbox' ? SETTINGS_TOGGLE_CLASS : SETTINGS_CONTROL_CLASS} htmlFor={id}>
                  <span>{label}</span>
                  {kind === 'select' ? (
                    <select id={id} className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)]`} value={value} aria-describedby={`${id}-source`} onChange={(event) => update(field === 'intervalSeconds' ? Number(event.currentTarget.value) : event.currentTarget.value)}>
                      {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
                    </select>
                  ) : kind === 'number' ? (
                    <input id={id} type="number" className={`${SETTINGS_FIELD_CLASS} w-[min(100%,15rem)] justify-self-end`} min="1" max="65535" step="1" value={value} aria-describedby={`${id}-source settings-server-note`} onChange={(event) => update(event.currentTarget.value === '' ? '' : Number(event.currentTarget.value))} />
                  ) : (
                    <input id={id} type="checkbox" checked={value} aria-describedby={`${id}-source settings-server-note`} onChange={(event) => update(event.currentTarget.checked)} />
                  )}
                </label>
                <p className={SETTINGS_SOURCE_CLASS} id={`${id}-source`}>
                  Effective: {webValueLabel(field, effective)} · Source: {sourceLabel(source)}
                </p>
                {canClear && <button className={SETTINGS_CLEAR_CLASS} type="button" aria-label={`Clear project override for ${label}`} onClick={() => onClearProjectOverride(clearScopedField(draft, section, field))}>Clear project override</button>}
              </div>
            );
          })}
        </fieldset>
      ) : (
        <p className={SETTINGS_FEEDBACK_CLASS} role={loadError ? 'alert' : 'status'}>
          {loadError ? `Unable to load web preferences: ${loadError}` : 'Loading web preferences…'}
        </p>
      )}
      <p className={SETTINGS_SCOPE_NOTE_CLASS} id="settings-server-note">Server port and auto-open changes apply on the next guarana web invocation.</p>
      {loadError && settings && <p className={`${SETTINGS_FEEDBACK_CLASS} ${SETTINGS_FEEDBACK_TONE.error}`} role="alert">Unable to refresh web preferences: {loadError}</p>}
      {feedback && <p className={`${SETTINGS_FEEDBACK_CLASS} ${SETTINGS_FEEDBACK_TONE[feedback.type] ?? ''}`} role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
      {settings && <button className={SETTINGS_SAVE_CLASS} type="button" disabled={saving} onClick={() => onSave()}>{saving ? 'Saving…' : `Save ${sourceLabel(scope)} web preferences`}</button>}
    </section>
  );
}
