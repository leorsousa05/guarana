import type { Field, Role } from './types.ts';

export const ROLES: [Role, string][] = [
  ['primary', 'Primary'],
  ['advisor', 'Advisor'],
];
export const FIELDS: [Field, string][] = [
  ['provider', 'Provider'],
  ['model', 'Model ID'],
  ['variant', 'Variant (optional)'],
];

