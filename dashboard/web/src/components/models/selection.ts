import { effectiveFieldValue } from './settings.ts';
import type { ChangeHandler, ModelsSettings, Project, Role, Setter } from './types.ts';

export function applyCatalogSelection(role: Role, value: string | undefined, onChange: ChangeHandler) {
  if (!value) return;
  try {
    const selection: unknown = JSON.parse(value);
    if (!Array.isArray(selection)) return;
    const [provider, model] = selection;
    if (typeof provider !== 'string' || typeof model !== 'string') return;
    onChange(role, 'provider', provider);
    onChange(role, 'model', model);
    onChange(role, 'variant', '');
  } catch {
    // Ignore malformed selection values; the editable ID fields remain available.
  }
}

export function applyProviderSelection(role: Role, provider: string | undefined, onChange: ChangeHandler) {
  if (typeof provider !== 'string') return;
  onChange(role, 'provider', provider);
  onChange(role, 'model', '');
  onChange(role, 'variant', '');
}

export function commitProviderSearchSelection(role: Role, provider: string | undefined, project: Partial<Project> | undefined, effective: ModelsSettings | undefined, setFieldValue: ChangeHandler, setSearches: Setter<Partial<Record<Role, string>>>, setProviderSearches: Setter<Partial<Record<Role, string>>>) {
  if (typeof provider !== 'string') return;
  const currentProvider = effectiveFieldValue(project, effective, role, 'provider');
  if (provider === currentProvider) setFieldValue(role, 'provider', provider);
  else applyProviderSelection(role, provider, setFieldValue);
  setSearches((state) => ({ ...state, [role]: '' }));
  setProviderSearches((state) => ({ ...state, [role]: provider }));
}

export function commitCatalogModelSelection(role: Role, provider: string | undefined, model: string | undefined, project: Partial<Project> | undefined, effective: ModelsSettings | undefined, setFieldValue: ChangeHandler, setProviderSearches: Setter<Partial<Record<Role, string>>>, setSearches: Setter<Partial<Record<Role, string>>>, onSelectModel: (role: Role, value: string) => void = () => {}) {
  if (typeof provider !== 'string' || typeof model !== 'string') return;
  const changed = provider !== effectiveFieldValue(project, effective, role, 'provider')
    || model !== effectiveFieldValue(project, effective, role, 'model');
  setFieldValue(role, 'provider', provider);
  setFieldValue(role, 'model', model);
  if (changed) setFieldValue(role, 'variant', '');
  setProviderSearches((state) => ({ ...state, [role]: provider }));
  setSearches((state) => ({ ...state, [role]: model }));
  onSelectModel(role, JSON.stringify([provider, model]));
}

export function commitManualModelId(role: Role, id: string | undefined, currentModel: string | undefined, setFieldValue: ChangeHandler, setSearches: Setter<Partial<Record<Role, string>>>) {
  if (typeof id !== 'string') return;
  const model = id.trim();
  if (!model) return;
  setFieldValue(role, 'model', model);
  if (model !== currentModel) setFieldValue(role, 'variant', '');
  setSearches((state) => ({ ...state, [role]: model }));
}

