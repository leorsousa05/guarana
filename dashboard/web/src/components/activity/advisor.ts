import type { AdvisorConfig, AdvisorEntry, ModelsPayload, TelemetryRun } from './types.ts';

export function configuredAdvisor(settings: ModelsPayload | null | undefined): AdvisorConfig {
  return settings?.effective?.advisor || {};
}

export function latestAdvisorForRoot(history: AdvisorEntry[] | null | undefined, root: TelemetryRun | null | undefined): AdvisorEntry | null {
  return root
    ? (history || []).find((entry) => entry.parentSessionID === root.sessionID) || null
    : null;
}

export function advisorComparisons(observed: AdvisorEntry | null, configured: AdvisorConfig): string[] {
  if (!observed) return [];
  const comparisons: string[] = [];
  for (const [field, actual, expected] of [
    ['provider', observed.providerID, configured.provider],
    ['model', observed.modelID, configured.model],
    ['variant', observed.variant, configured.variant],
  ]) {
    if (actual && expected) comparisons.push(`${field}: ${actual === expected ? 'matches' : 'differs from'} configured`);
    else if (field === 'variant' && actual && !expected) comparisons.push('variant observed; configured setting uses the model default');
  }
  return comparisons;
}
