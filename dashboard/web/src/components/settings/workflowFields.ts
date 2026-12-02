import type { ChangeEvent } from 'react';
import { copySettings } from './documents.ts';
import {
  LEARNING_REVIEW_AUTO_ACCEPT_FIELD,
  MEMORY_AUTO_INJECT_FIELD,
  PREFERENCE_BUDGET_FIELD,
  PREFERENCE_BUDGET_PRESETS,
} from './constants.ts';
import type { CheckboxChangeEvent, SettingsDocument, SettingsScope, Updater } from './types.ts';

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

export function workflowMemoryAutoInjectValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): boolean {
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

export function workflowLearningReviewValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): boolean {
  if (Object.hasOwn(draft?.learningReview || {}, LEARNING_REVIEW_AUTO_ACCEPT_FIELD)) return draft.learningReview.autoAccept;
  if (scope === 'project' && Object.hasOwn(global?.learningReview || {}, LEARNING_REVIEW_AUTO_ACCEPT_FIELD)) return global.learningReview.autoAccept;
  return false;
}

export function workflowValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument, name: string): boolean {
  if (Object.hasOwn(draft?.[name] || {}, 'enabled')) return draft[name].enabled;
  if (scope === 'project' && Object.hasOwn(global?.[name] || {}, 'enabled')) return global[name].enabled;
  return true;
}

export function workflowBudgetValue(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument): number | '' {
  if (Object.hasOwn(draft?.memory || {}, PREFERENCE_BUDGET_FIELD)) return draft.memory[PREFERENCE_BUDGET_FIELD];
  if (scope === 'project' && Object.hasOwn(global?.memory || {}, PREFERENCE_BUDGET_FIELD)) {
    return global.memory[PREFERENCE_BUDGET_FIELD];
  }
  return '';
}

export function workflowBudgetOptions(value: number | ''): Array<[number | '', string]> {
  const options = [...PREFERENCE_BUDGET_PRESETS];
  if (Number.isInteger(value) && !options.some(([preset]) => preset === value)) {
    options.push([value, `Custom (${value})`]);
  }
  return options;
}
