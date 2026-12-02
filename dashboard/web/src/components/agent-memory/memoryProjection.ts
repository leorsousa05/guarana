import { ACTIVE_STATUSES, SECRET_LIKE } from './constants.ts';
import { inSet, isRecord } from './guards.ts';
import { safeRecallTrigger, safeRecallWorkerRole } from './safety.ts';
import { isExpiredSucceededRun, sessionTime } from './timeline.ts';
import type {
  AgentMapNode,
  AgentMemoryMap,
  InjectionRow,
  MemoryEdge,
  MemoryNode,
  ObserveBaseline,
  ObserveResult,
  RecallCounts,
  RecallEvent,
  SessionActivityEvent,
  SessionRun,
  WorkerSignature,
} from './types.ts';

export const recallProviderLabel = (event: { provider?: string } | null | undefined): string => event?.provider
  ? `Provider ${event.provider}`
  : 'Provider identity not reported';

export const visibleRecentRuns = <T>(runs: T[], limit: number): T[] => runs.slice(0, limit);

export const memoryKey = (node: Pick<MemoryNode, 'id' | 'scope'>): string => `${node.scope || 'project'}:${node.id}`;

export function memoryDescription(node: MemoryNode | null | undefined): string {
  const type = typeof node?.type === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,24}$/.test(node.type) && !SECRET_LIKE.test(node.type)
    ? node.type
    : 'Memory';
  const scope = node?.scope === 'global' ? 'Global' : 'Project';
  return `${scope} ${type}`;
}

export function projectMemoryRecalls(events: unknown[] | null | undefined): RecallEvent[] {
  return (Array.isArray(events) ? events : []).flatMap((event): RecallEvent[] => (
    isRecord(event)
      ? [{
        workerRole: safeRecallWorkerRole(event.workerRole),
        trigger: safeRecallTrigger(event.event),
        ...['selected', 'injected', 'discarded'].reduce<RecallCounts>((counts, field) => {
          const value = event[field];
          return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
            ? { ...counts, [field]: value }
            : counts;
        }, {}),
      }]
      : []
  ));
}

export function projectObservedMemoryRelations(
  nodes: MemoryNode[] | null | undefined,
  edges: MemoryEdge[] | null | undefined,
): { from: string; to: string }[] {
  const observedNodes = nodes || [];
  return (edges || []).flatMap((edge) => {
    if (!edge?.from || !edge?.to) return [];
    const from = observedNodes.find((node) => node.id === edge.from && (!edge.scope || node.scope === edge.scope));
    const to = observedNodes.find((node) => node.id === edge.to && (!edge.scope || node.scope === edge.scope));
    return from && to ? [{ from: memoryDescription(from), to: memoryDescription(to) }] : [];
  });
}

export function observeAgentMemoryEvents(
  previous: ObserveBaseline | null,
  eventSignature: string,
  eventsReady: boolean,
  events: SessionActivityEvent[],
  workers: WorkerSignature[],
  queryKey = '',
): ObserveResult {
  if (!eventsReady) return { baseline: previous, sessionKeys: [], workerKeys: [] };
  if (previous === null) return { baseline: { queryKey, signature: eventSignature }, sessionKeys: [], workerKeys: [] };
  const queryChanged = previous.queryKey !== queryKey;
  if (!queryChanged && previous.signature === eventSignature) return { baseline: previous, sessionKeys: [], workerKeys: [] };
  const oldEntries = new Set(previous.signature.split('|'));
  const workerKeys = workers.filter(({ key, event }) => !oldEntries.has(`worker:${key}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`)).map(({ key }) => key);
  return {
    baseline: { queryKey, signature: eventSignature },
    sessionKeys: queryChanged ? [] : events.filter((event) => !oldEntries.has(`session:${event.sessionID}:${event.ts}:${event.type}:${event.tool || ''}:${event.ok}`)).map((event) => event.sessionID),
    workerKeys,
  };
}

const bySessionOrder = (a: SessionRun, b: SessionRun): number => sessionTime(b) - sessionTime(a) || String(a.sessionID).localeCompare(String(b.sessionID));

export function projectAgentMemoryMap(
  runs: SessionRun[] | null | undefined,
  injectionRows: InjectionRow[] | null | undefined,
  graphNodes: MemoryNode[] | null | undefined,
  graphEdges: MemoryEdge[] | null | undefined,
  now: number,
): AgentMemoryMap {
  const observedRuns = (runs || []).filter((run) => run.sessionID);
  const activeRuns = observedRuns.filter((run) => inSet(ACTIVE_STATUSES, run.status)).sort(bySessionOrder);
  const recentRuns = observedRuns.filter((run) => !inSet(ACTIVE_STATUSES, run.status)
      && !isExpiredSucceededRun(run, now, 'end'))
    .sort(bySessionOrder);
  const displayedRuns = activeRuns;
  const displayedSessionIds = new Set(displayedRuns.map((run) => run.sessionID));
  const byKey = new Map<string, AgentMapNode>();
  for (const run of displayedRuns) byKey.set(`session:${run.sessionID}`, { kind: 'session', key: run.sessionID, run });
  const injected = new Set<string>();
  for (const entry of injectionRows || []) for (const node of entry.memories || []) {
    if (node?.id) {
      const key = memoryKey(node);
      injected.add(key);
      byKey.set(`memory:${key}`, { kind: 'memory', key, node, injected: true });
    }
  }
  for (const node of graphNodes || []) if (node?.id) {
    const key = memoryKey(node);
    byKey.set(`memory:${key}`, { kind: 'memory', key, node, injected: injected.has(key) });
  }
  const injectionLinks = (injectionRows || []).flatMap((entry) => (entry.memories || []).filter((node) =>
    displayedSessionIds.has(entry.sessionID) && node?.id
  ).map((node) => ({ from: `session:${entry.sessionID}`, to: `memory:${memoryKey(node)}` })));
  const sessionLinks = displayedRuns.filter((run) => run.parentSessionID && displayedSessionIds.has(run.parentSessionID))
    .map((run) => ({ from: `session:${run.parentSessionID}`, to: `session:${run.sessionID}` }));
  return {
    nodes: [...byKey.values()],
    observedSessionCount: observedRuns.length,
    displayedSessionCount: displayedRuns.length,
    recentRuns,
    sessionLinks,
    injectionLinks,
    memoryEdges: (graphEdges || []).filter((edge) => edge?.from && edge?.to),
  };
}
