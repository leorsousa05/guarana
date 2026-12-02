import type { Field, Role, Setter } from './types.ts';

export function updateCatalogSearch(event: { target?: { value?: unknown } } | undefined, role: Role, field: Field, setSearches: Setter<Partial<Record<Role, string>>>, setActive: Setter<Record<string, number | undefined>>) {
  const value = event?.target?.value;
  if (typeof value !== 'string') return;
  setSearches((state) => ({ ...state, [role]: value }));
  setActive((state) => ({ ...state, [`${role}-${field}`]: -1 }));
}

export type ComboboxAction = { activeIndex?: number; close?: boolean; select?: number };

export function comboboxKeyAction(key: string, activeIndex: number, count: number): ComboboxAction | null {
  if (key === 'ArrowDown') return { activeIndex: count ? (activeIndex + 1) % count : -1 };
  if (key === 'ArrowUp') return { activeIndex: count ? (activeIndex < 0 ? count - 1 : (activeIndex - 1 + count) % count) : -1 };
  if (key === 'Escape') return { close: true };
  if (key === 'Enter' && activeIndex >= 0 && activeIndex < count) return { select: activeIndex };
  return null;
}

export function optionId(role: Role, field: Field, index: number) {
  return `model-${role}-${field}-option-${index}`;
}

