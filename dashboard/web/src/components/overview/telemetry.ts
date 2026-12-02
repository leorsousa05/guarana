import { ACTIVE_STATUSES } from './constants.ts';
import type { AdvisorEntry, InjectionEntry, TelemetryRun, TelemetrySummary } from './types.ts';

function latestActivity(run: TelemetryRun | null | undefined): number {
  return run?.end ?? run?.start ?? 0;
}

export function activeRootFromTelemetry(summary: TelemetrySummary | null | undefined): TelemetryRun | null {
  return (summary?.runs || [])
    .filter((run) => !run.parentSessionID && ACTIVE_STATUSES.has(run.status ?? ''))
    .reduce<TelemetryRun | null>((latest, run) => !latest || latestActivity(latest) < latestActivity(run) ? run : latest, null);
}

export function mostRecentRootFromTelemetry(summary: TelemetrySummary | null | undefined): TelemetryRun | null {
  return (summary?.runs || [])
    .filter((run) => !run.parentSessionID)
    .reduce<TelemetryRun | null>((latest, run) => !latest || latestActivity(latest) < latestActivity(run) ? run : latest, null);
}

export function latestInjectionForRoot(injections: InjectionEntry[] | null | undefined, root: TelemetryRun | null | undefined): InjectionEntry | null {
  if (!root?.sessionID) return null;
  return (Array.isArray(injections) ? injections : [])
    .filter((entry) => entry?.sessionID === root.sessionID)
    .reduce<InjectionEntry | null>((latest, entry) => !latest || (entry.ts ?? 0) > (latest.ts ?? 0) ? entry : latest, null);
}

export function latestAdvisorForRoot(history: AdvisorEntry[] | null | undefined, root: TelemetryRun | null | undefined): AdvisorEntry | null {
  return root && Array.isArray(history)
    ? history.find((entry) => entry?.parentSessionID === root.sessionID) || null
    : null;
}
