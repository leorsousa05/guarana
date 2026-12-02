import type { Field, Role } from './types.ts';

export const ROLES: [Role, string][] = [
  ['primary', 'Primary'],
  ['advisor', 'Advisor'],
];
// Shared title for the Models screen and its error state.
export const MODELS_TITLE_CLASS = 'font-display text-[1.05rem] font-bold uppercase tracking-[0.06em] mt-6 mb-1 pb-[0.3rem] border-b border-[color:var(--hairline)]';
export const FIELDS: [Field, string][] = [
  ['provider', 'Provider'],
  ['model', 'Model ID'],
  ['variant', 'Variant (optional)'],
];

