import type { Timestamp } from '../../lib/format.ts';
import type { MemoryFilters, MemoryGraphEdge, MemoryGraphNode, RelationshipCandidate } from './memoryGraphTypes.ts';

export interface CreateRelationshipPayload {
  from: string;
  to: string;
  rel: string;
  scope: 'project';
}

export interface DeleteRelationshipPayload {
  from: string | undefined;
  to: string | undefined;
  rel: string;
  ts: Timestamp;
  scope: 'project';
}

// Legacy mem-type and memory-scope names are kept as test hooks; style.css styles them.
export const TYPE_CLASS = (t: string | undefined) => `mem-type mem-type--${t}`;
export const memoryScopeClass = (scope: string | null | undefined) => `memory-scope memory-scope--${scope}`;
export const GRAPH_MUTED_CLASS = 'mt-[0.25rem] mb-[0.45rem] text-ink text-[0.74rem] opacity-[0.74]';
export const GRAPH_EMPTY_CLASS = 'my-[0.55rem] border-t border-[color:var(--hairline)] py-[0.65rem] [overflow-wrap:anywhere] text-[0.82rem]';
export const RESULT_LABEL_CLASS = 'mem-result-label';
export const GRAPH_ACTION_CLASS = 'max-w-full border border-[color:var(--hairline)] rounded-none bg-transparent text-ink py-[0.24rem] px-2 [font:0.68rem_var(--display)] cursor-pointer [&:hover:not(:disabled)]:border-ink [&:hover:not(:disabled)]:bg-hover [&:disabled]:cursor-not-allowed [&:disabled]:opacity-[0.55]';

export const NODE_TYPES = ['decision', 'bug', 'solution', 'refactor', 'preference', 'supernode', 'atom'];
export const MEMORY_RELATIONS = ['caused-by', 'depends-on', 'supersedes', 'summarizes', 'fixes', 'relates-to'];

export const RELATION_LABEL: Record<string, string> = {
  'caused-by': 'was caused by',
  'depends-on': 'depends on',
  supersedes: 'supersedes',
  summarizes: 'summarizes',
  fixes: 'fixes',
  'relates-to': 'is related to',
};

export function filterMemoryGraph<N extends MemoryGraphNode, E extends MemoryGraphEdge>(nodes: N[], edges: E[], filters: MemoryFilters = {}): { nodes: N[]; edges: E[] } {
  const query = String(filters.query || '').trim().toLocaleLowerCase();
  const visibleNodes = nodes.filter((node) => {
    const scope = node.scope || 'project';
    if (filters.scope && filters.scope !== scope) return false;
    if (filters.type && filters.type !== node.type) return false;
    if (query && ![node.intent, node.summary, ...(node.tags || [])].join(' ').toLocaleLowerCase().includes(query)) return false;
    return true;
  });
  const ids = new Set(visibleNodes.map((node) => node.id));
  const visibleEdges = edges.filter((edge) =>
    (!filters.rel || edge.rel === filters.rel) && ids.has(edge.from) && ids.has(edge.to)
  );
  return { nodes: visibleNodes, edges: visibleEdges };
}

export function filterGlobalPreferenceGraph(nodes: MemoryGraphNode[] | null | undefined, edges: MemoryGraphEdge[] | null | undefined): { nodes: MemoryGraphNode[]; edges: MemoryGraphEdge[] } {
  const preferences = (Array.isArray(nodes) ? nodes : [])
    .filter((node) => node && node.scope === 'global' && node.type === 'preference');
  const ids = new Set(preferences.map((node) => node.id));
  const relationships = (Array.isArray(edges) ? edges : [])
    .filter((edge) => edge && edge.scope === 'global' && ids.has(edge.from) && ids.has(edge.to));
  return { nodes: preferences, edges: relationships };
}

export function resolveMemorySelection(visibleNodes: MemoryGraphNode[], selected: string | null): string | null {
  if (visibleNodes.some((node) => node.id === selected)) return selected;
  return visibleNodes[0]?.id ?? null;
}

export function relationshipSuggestions(
  selectedId: string | null,
  results: { id: string; score?: number; intent?: string; summary?: string }[] | null | undefined,
  edges: MemoryGraphEdge[],
  nodesById: Map<string, MemoryGraphNode>,
): RelationshipCandidate[] {
  const linked = new Set<string>();
  for (const edge of edges) {
    if (edge.from === selectedId) linked.add(edge.to);
    if (edge.to === selectedId) linked.add(edge.from);
  }
  const seen = new Set<string>();
  return (Array.isArray(results) ? results : []).flatMap((result) => {
    const id = `project:${result.id}`;
    const node = nodesById.get(id);
    if (!node || id === selectedId || linked.has(id) || seen.has(id)) return [];
    seen.add(id);
    return [{
      ...node,
      score: typeof result.score === 'number' ? result.score : null,
      intent: result.intent || node.intent || '',
      summary: result.summary || node.summary || '',
    }];
  });
}

export function createRelationshipPayload(source: MemoryGraphNode | null | undefined, target: MemoryGraphNode | null | undefined, rel: string): CreateRelationshipPayload | null {
  if (source?.scope !== 'project' || target?.scope !== 'project' || source.id === target.id || !MEMORY_RELATIONS.includes(rel)) return null;
  return { from: source.memoryId || source.id, to: target.memoryId || target.id, rel, scope: 'project' };
}

export function deleteRelationshipPayload(edge: MemoryGraphEdge | null | undefined): DeleteRelationshipPayload | null {
  if (edge?.scope !== 'project' || !Number.isFinite(edge.ts) || !MEMORY_RELATIONS.includes(edge.rel)) return null;
  return {
    from: edge.memoryFrom,
    to: edge.memoryTo,
    rel: edge.rel,
    ts: edge.ts,
    scope: 'project',
  };
}
