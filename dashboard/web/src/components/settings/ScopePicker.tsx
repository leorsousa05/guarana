import { SETTINGS_FIELD_CLASS } from './classes.ts';
import type { SettingsScope } from './types.ts';

interface ScopePickerProps {
  name: string;
  value: SettingsScope;
  onChange: (scope: SettingsScope) => void;
}

export function ScopePicker({ name, value, onChange }: ScopePickerProps) {
  return (
    <label className="flex items-center gap-[0.6rem] min-w-0 font-display font-semibold text-[0.72rem] leading-[normal] [@media(max-width:480px)]:w-full [@media(max-width:480px)]:justify-between">
      <span>{name}</span>
      <select className={`${SETTINGS_FIELD_CLASS} w-[8.5rem]`} value={value} onChange={(event) => onChange(event.currentTarget.value as SettingsScope)}>
        <option value="project">Project</option>
        <option value="global">Global</option>
      </select>
    </label>
  );
}
