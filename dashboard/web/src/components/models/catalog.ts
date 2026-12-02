import type { CatalogEntry, CatalogState, Role, Setter } from './types.ts';

export function modelChoiceValue(entry: CatalogEntry) {
  return JSON.stringify([entry.provider.id, entry.model.id]);
}

export function validCatalogModels(models: unknown): CatalogEntry[] {
  if (!Array.isArray(models)) return [];
  return (models as CatalogEntry[]).filter((entry) => (
    typeof entry?.provider?.id === 'string' && typeof entry?.model?.id === 'string'
  ));
}

export function filterCatalogModels(models: unknown, query: string | undefined): CatalogEntry[] {
  const term = String(query || '').toLowerCase();
  return validCatalogModels(models).filter(({ provider, model }) => (
    `${provider.id} ${model.id} ${model.name || ''}`.toLowerCase().includes(term)
  ));
}

export function filterCatalogProviders(models: unknown, query: string | undefined): CatalogEntry['provider'][] {
  const term = String(query || '').toLowerCase();
  return [...new Map(validCatalogModels(models).map(({ provider }) => [provider.id, provider])).values()]
    .filter((provider) => `${provider.id} ${provider.name || ''}`.toLowerCase().includes(term));
}

export function catalogMessage(catalog: CatalogState | undefined, models: CatalogEntry[]) {
  if (catalog?.status === 'loading') return 'Loading connected OpenCode models. IDs remain editable below.';
  if (catalog?.status === 'error') return `${catalog.error || 'OpenCode catalog unavailable.'} Manual provider and model IDs remain available.`;
  if (models.length === 0) return 'No connected OpenCode models. Enter provider and model IDs manually.';
  const providers = [...new Set(models.map(({ provider }) => provider.id))];
  return `${providers.length} connected provider${providers.length === 1 ? '' : 's'}. Select a model to use its exact IDs.`;
}

export function catalogStateFromResponse(response: { ok: boolean }, body: { models?: unknown; error?: unknown } | undefined): CatalogState {
  if (!response.ok || body?.error || !Array.isArray(body?.models)) {
    return {
      status: 'error',
      models: [],
      error: typeof body?.error === 'string' ? body.error : '',
    };
  }
  const models = validCatalogModels(body.models);
  return { status: models.length ? 'ready' : 'empty', models, error: null };
}

export function retryModelCatalog(setCatalog: Setter<CatalogState>, setAttempt: Setter<number>) {
  setCatalog({ status: 'loading', models: [], error: null });
  setAttempt((attempt) => attempt + 1);
}

