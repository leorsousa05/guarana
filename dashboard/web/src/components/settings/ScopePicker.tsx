import type { SettingsScope } from './types.ts';

interface ScopePickerProps {
  name: string;
  value: SettingsScope;
  onChange: (scope: SettingsScope) => void;
}

export function ScopePicker({ name, value, onChange }: ScopePickerProps) {
  return (
    <label className="settings-scope-picker">
      <span>{name}</span>
      <select value={value} onChange={(event) => onChange(event.currentTarget.value as SettingsScope)}>
        <option value="project">Project</option>
        <option value="global">Global</option>
      </select>
    </label>
  );
}
