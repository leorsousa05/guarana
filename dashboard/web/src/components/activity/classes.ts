// Detail-panel primitives shared with AdvisorPanel, OpenCodeWorkerDetail, and the advisor history modal.
export const AREA_HEAD_CLASS = 'flex items-center justify-between gap-[0.6rem] mb-[0.65rem]';
export const AREA_TITLE_CLASS = 'm-0 font-display font-bold text-[0.9rem] leading-[normal] uppercase tracking-[0.045em]';
export const META_GRID_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[0.7rem_1.1rem] m-0 text-[0.78rem] tabular-nums';
export const META_CELL_CLASS = 'min-w-0';
export const META_LABEL_CLASS = 'mb-[0.12rem] text-ink opacity-[0.65] uppercase tracking-[0.045em] text-[0.65rem]';
export const META_VALUE_CLASS = 'm-0 [overflow-wrap:anywhere]';

// Shared with the agent-row and worker-detail status pills; their colour comes from activityStatusColorClass.
export const ACTIVITY_STATUS_TEXT_CLASS = 'text-[0.68rem] uppercase tracking-[0.04em]';

const STATUS_COLOR_CLASS_BY_STATUS = new Map<string, string>([
  ['running', 'text-[color:var(--leaf)]'],
  ['busy', 'text-[color:var(--leaf)]'],
  ['ok', 'text-[color:var(--leaf)]'],
  ['completed', 'text-[color:var(--leaf)]'],
  ['error', 'text-[color:var(--guarana)]'],
]);

// Keyed by a Map so unknown or prototype-named statuses fall back to the inherited colour.
export function activityStatusColorClass(status: string | null | undefined): string {
  return STATUS_COLOR_CLASS_BY_STATUS.get(status ?? '') ?? '';
}
export const EVENT_LIST_CLASS = 'list-none p-0 m-0';
export const EVENT_ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-[0.6rem] border-b border-[color:var(--hairline)] py-[0.5rem] text-[0.76rem] [@media(max-width:375px)]:grid-cols-[minmax(0,1fr)_auto]';
export const EVENT_NAME_CLASS = 'min-w-0 [overflow-wrap:anywhere]';
export const EVENT_TIME_CLASS = 'opacity-70 [@media(max-width:375px)]:col-[1/-1]';

// Shared with the OpenCode worker detail, which renders the same observed-timeline block.
export const TIMELINE_SECTION_CLASS = 'min-w-0';
export const TIMELINE_HEADING_CLASS = 'mt-[0.75rem] mb-[0.25rem] font-display font-[650] text-[0.76rem] leading-[normal]';
