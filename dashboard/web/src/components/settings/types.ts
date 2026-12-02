import type { ChangeEvent, Dispatch, SetStateAction } from 'react';

// Settings JSON from the API. Nested shape varies by section, so it stays loosely typed.
export type SettingsDocument = Record<string, any>;
export type SettingsScope = 'project' | 'global';
export type Updater = (current: SettingsDocument) => SettingsDocument;
export type SetSettingsDraft = Dispatch<SetStateAction<SettingsDocument>>;
export type CheckboxChangeEvent = ChangeEvent<HTMLInputElement>;
export type FieldChangeEvent = ChangeEvent<HTMLInputElement | HTMLSelectElement>;
export type SelectOption = [string | number, string];
export type RecallKind = 'checkbox' | 'number' | 'decimal' | 'select' | 'text';
export type RecallFieldSpec = [string, string, RecallKind, string | number | boolean, SelectOption[]?];

export interface WebField {
  section: string;
  field: string;
  label: string;
  kind: 'select' | 'number' | 'checkbox';
  options?: SelectOption[];
}

export interface WorkflowToggle {
  name: string;
  label: string;
}

export interface SettingsScopeResponse {
  global: SettingsDocument;
  project?: SettingsDocument;
  effective?: SettingsDocument;
  sources?: SettingsDocument;
}

export interface Feedback {
  type: 'success' | 'error';
  text: string;
}

export interface PreferenceEstimate {
  candidateCount: number;
  serializedBytes: number;
}

export interface PreferenceStatus {
  text: string;
  role: 'alert' | 'status';
}

export interface RecallModeState {
  lexical: boolean;
  local: boolean;
  custom: boolean;
}
