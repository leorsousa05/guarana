import type { SettingsScope } from './types.ts';

// Shared settings-form classes. The settings panels import these so the
// rows, fields, and notes look the same wherever they appear.
export const SETTINGS_SECTION_HEAD_CLASS = 'flex items-end justify-between gap-[0.65rem_1.5rem] mb-[0.35rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-semibold [&_h3]:text-[1.05rem] [&_h3]:leading-[normal] [&_h3]:tracking-[-0.02em] [@media(max-width:480px)]:flex-col [@media(max-width:480px)]:items-start [@media(max-width:480px)]:gap-[0.45rem]';
export const SETTINGS_KICKER_CLASS = 'm-0 mb-[0.12rem] text-[color:var(--guarana)] font-mono font-semibold text-[0.62rem] leading-[normal] tracking-[0.09em] uppercase';
export const SETTINGS_SCOPE_NOTE_CLASS = 'max-w-[72ch] mt-[0.15rem] mb-[0.55rem] text-[0.68rem] opacity-[0.75] [overflow-wrap:anywhere]';
export const SETTINGS_FIELDS_CLASS = 'm-0 border-0 p-0 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0_1.25rem] [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)] disabled:opacity-[0.68]';
export const SETTINGS_LEGEND_CLASS = 'p-0 mb-[0.2rem] font-display font-semibold text-[0.68rem] leading-[normal] uppercase tracking-[0.04em]';
export const SETTINGS_ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto] content-start gap-[0.15rem_0.65rem] min-w-0 border-t border-[color:var(--hairline)] py-[0.5rem] [@media(max-width:480px)]:gap-[0.15rem_0.55rem]';
export const SETTINGS_TOGGLE_CLASS = 'flex items-center justify-between gap-[0.6rem] min-w-0 font-display font-semibold text-[0.76rem] leading-[normal] cursor-pointer [&_span]:[overflow-wrap:anywhere] [&_input]:flex-[0_0_auto] [&_input]:w-4 [&_input]:h-4 [&_input]:accent-[color:var(--guarana)] [&_input:focus-visible]:outline-offset-[3px]!';
export const SETTINGS_CONTROL_CLASS = 'grid grid-cols-[minmax(0,1fr)_minmax(7rem,0.85fr)] items-center gap-[0.5rem] min-w-0 font-display font-semibold text-[0.76rem] leading-[normal] [@media(max-width:480px)]:grid-cols-[minmax(0,1fr)_minmax(7rem,0.9fr)] [&_span]:[overflow-wrap:anywhere]';
export const SETTINGS_FIELD_CLASS = 'min-w-0 min-h-[2.6rem] border border-[color:var(--hairline)] border-b-2 border-b-ink bg-[color:var(--aril)] text-ink px-[0.55rem] py-[0.45rem] font-mono text-[0.78rem] leading-[normal] focus-visible:outline-offset-[3px]!';
export const SETTINGS_SOURCE_CLASS = 'col-start-1 m-0 text-[0.64rem] [overflow-wrap:anywhere] opacity-[0.74]';
export const SETTINGS_CLEAR_CLASS = 'col-start-2 row-[1/span_2] self-center border-0 border-b border-ink bg-transparent py-[0.15rem] text-ink text-left font-display font-medium text-[0.65rem] leading-[normal] cursor-pointer enabled:hover:text-[color:var(--guarana)] enabled:hover:border-b-[color:var(--guarana)] focus-visible:outline-offset-[3px]!';
export const SETTINGS_FEEDBACK_CLASS = 'my-[0.45rem] text-[0.74rem] [overflow-wrap:anywhere]';
export const SETTINGS_FEEDBACK_TONE: Record<string, string> = {
  error: 'text-[color:var(--guarana)]',
  success: 'text-[color:var(--leaf)]',
};
export const SETTINGS_SAVE_CLASS = 'settings-save min-h-[2.4rem] border border-[color:var(--guarana)] bg-[color:var(--guarana)] text-[color:var(--aril)] px-[0.8rem] py-[0.4rem] font-display font-semibold text-[0.76rem] leading-[normal] cursor-pointer enabled:hover:bg-ink enabled:hover:border-ink disabled:cursor-wait disabled:opacity-[0.55] focus-visible:outline-offset-[3px]!';

interface ScopePickerProps {
  name: string;
  value: SettingsScope;
  onChange: (scope: SettingsScope) => void;
}

export function ScopePicker({ name, value, onChange }: ScopePickerProps) {
  return (
    <label className="settings-scope-picker flex items-center gap-[0.6rem] min-w-0 font-display font-semibold text-[0.72rem] leading-[normal]">
      <span>{name}</span>
      <select className={`${SETTINGS_FIELD_CLASS} w-[8.5rem]`} value={value} onChange={(event) => onChange(event.currentTarget.value as SettingsScope)}>
        <option value="project">Project</option>
        <option value="global">Global</option>
      </select>
    </label>
  );
}
