import { ROLES } from './constants.ts';
import type { ModelsSettings, Role, Setter, VariantMap } from './types.ts';

export function loadConfiguredProjectVariants(project: ModelsSettings | undefined, requestVariants: (role: Role, provider: string, model: string) => void) {
  for (const [role] of ROLES) {
    const { provider, model } = project?.[role] || {};
    if (provider && model) requestVariants(role, provider, model);
  }
}

export async function fetchVariantSuggestions(provider: string, model: string, request: (url: string) => Promise<Response> = fetch): Promise<string[]> {
  const query = new URLSearchParams({ provider, model });
  const response = await request(`/api/models/variants?${query}`);
  const body = await response.json();
  const detail = typeof body?.error === 'string' ? body.error.trim().slice(0, 240) : '';
  if (!response.ok || detail || !Array.isArray(body?.variants)) {
    throw new Error(detail || 'Variant suggestions are unavailable. Enter a variant manually or leave it blank to use the model default.');
  }
  return body.variants.filter((value: unknown): value is string => typeof value === 'string');
}

export function createVariantLoader(setVariants: Setter<VariantMap>, fetchSuggestions: (provider: string, model: string) => Promise<string[]> = fetchVariantSuggestions) {
  const inFlight = new Map<Role, { key: string; request: object }>();
  const latestRequest = new Map<Role, object>();
  return async (role: Role, provider: string | undefined, model: string | undefined) => {
    if (!provider || !model) return;
    const key = JSON.stringify([provider, model]);
    if (inFlight.get(role)?.key === key) return;
    const request = {};
    inFlight.set(role, { key, request });
    latestRequest.set(role, request);
    setVariants((current) => ({ ...current, [role]: { provider, model, status: 'loading', values: [] } }));
    try {
      const values = await fetchSuggestions(provider, model);
      if (latestRequest.get(role) !== request) return;
      setVariants((current) => ({ ...current, [role]: { provider, model, status: 'ready', values } }));
    } catch (cause) {
      if (latestRequest.get(role) !== request) return;
      setVariants((current) => ({ ...current, [role]: {
        provider,
        model,
        status: 'error',
        values: [],
        error: typeof (cause as { message?: unknown })?.message === 'string' ? (cause as Error).message : '',
      } }));
    } finally {
      if (inFlight.get(role)?.request === request) inFlight.delete(role);
    }
  };
}

