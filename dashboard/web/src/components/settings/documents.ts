import type { FieldChangeEvent, SettingsDocument, SettingsScope, SettingsScopeResponse, Updater } from './types.ts';

export function copySettings(settings: SettingsDocument | undefined): SettingsDocument {
  return Object.fromEntries(Object.entries(settings || {}).map(([key, value]) => [key, { ...value }]));
}

export function setScopedField(settings: SettingsDocument, section: string, field: string, value: unknown): SettingsDocument {
  return { ...settings, [section]: { ...(settings?.[section] || {}), [field]: value } };
}

export function clearScopedField(settings: SettingsDocument, section: string, field: string): SettingsDocument {
  const next = copySettings(settings);
  if (next[section]) {
    delete next[section][field];
    if (!Object.keys(next[section]).length) delete next[section];
  }
  return next;
}

export function fieldValue<T>(scope: SettingsScope, draft: SettingsDocument, global: SettingsDocument, section: string, field: string, fallback: T): T {
  if (Object.hasOwn(draft?.[section] || {}, field)) return draft[section][field];
  if (scope === 'project' && Object.hasOwn(global?.[section] || {}, field)) return global[section][field];
  return fallback;
}

export function scopedFieldUpdate(section: string, field: string, event: FieldChangeEvent): Updater {
  const { currentTarget } = event;
  const value = currentTarget.type === 'checkbox'
    ? (currentTarget as HTMLInputElement).checked
    : currentTarget.value;
  return (current) => setScopedField(current, section, field, value);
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
