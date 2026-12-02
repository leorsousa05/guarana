import { copySettings } from './documents.ts';
import type { CheckboxChangeEvent, RecallModeState, SettingsDocument, SettingsScope, Updater } from './types.ts';

const TRIGGER_PREFIX = 'triggers.';

export function setRecallField(settings: SettingsDocument, field: string, value: unknown): SettingsDocument {
  const memory = { ...(settings?.memory || {}) };
  const recall = { ...(memory.recall || {}) };
  if (field.startsWith(TRIGGER_PREFIX)) {
    recall.triggers = { ...(recall.triggers || {}), [field.slice(TRIGGER_PREFIX.length)]: value };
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
  if (field.startsWith(TRIGGER_PREFIX)) {
    if (recall.triggers) {
      delete recall.triggers[field.slice(TRIGGER_PREFIX.length)];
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
