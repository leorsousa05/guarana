import type { GraphModel, InjectionEntry, TelemetryRun } from './types.ts';

export interface OverviewSelection { epoch: string; id: string | null }

export function overviewSelectionEpoch(root: TelemetryRun | null | undefined, injection: InjectionEntry | null | undefined, scope: string): string {
  const references = (Array.isArray(injection?.memories) ? injection.memories : [])
    .map((memory) => memory?.scope === scope && typeof memory.id === 'string'
      ? `${memory.scope}:${memory.id}`
      : null);
  const scopedReferences = references.filter(Boolean);
  // Keep the root identity internal to selection state; it is never rendered into the DOM.
  return JSON.stringify([root?.sessionID || null, scopedReferences]);
}

export function defaultOverviewSelection(model: GraphModel): string | null {
  const available = new Set(model.nodes.map((node) => node.id));
  return [...model.injected].find((id) => available.has(id)) || model.nodes[0]?.id || null;
}

export function resolveOverviewSelection(model: GraphModel, selection: OverviewSelection | null | undefined, epoch: string): string | null {
  return selection?.epoch === epoch && model.nodes.some((node) => node.id === selection.id)
    ? selection.id
    : defaultOverviewSelection(model);
}

export function selectOverviewMemory(epoch: string, id: string | null): OverviewSelection {
  return { epoch, id };
}
