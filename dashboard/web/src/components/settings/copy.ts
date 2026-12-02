import type { PreferenceEstimate, PreferenceStatus, SettingsScope } from './types.ts';

export function sourceLabel(source: string): string {
  return source === 'project' ? 'Project' : source === 'global' ? 'Global' : 'Default';
}

export function editingCopy(scope: SettingsScope): string {
  return scope === 'global'
    ? 'Editing Global affects every project unless that project has its own override.'
    : 'Editing Project changes this checkout only. Unset fields inherit Global, then the built-in default.';
}

export function webValueLabel(field: string, value: string | number | boolean): string | number | boolean {
  if (field === 'theme') return value === 'dark' ? 'Dark' : 'Light';
  if (field === 'startPage') return value === 'now' ? 'Activity' : value === 'agent-memory' ? 'Agent + Memory' : `${String(value).charAt(0).toUpperCase()}${String(value).slice(1)}`;
  if (field === 'intervalSeconds') return `${value} seconds`;
  if (field === 'open') return value ? 'enabled' : 'disabled';
  return value;
}

export function preferenceEstimateStatus(data: PreferenceEstimate | null | undefined, error: unknown): PreferenceStatus {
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
