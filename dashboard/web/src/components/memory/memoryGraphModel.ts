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

// Type tones set the palette per memory type (light, then dark via the theme attribute) and the
// --mem-fill / --mem-stroke variables read by the bubble core. Full class names stay literal so
// Tailwind can detect them.
// Full literal class names: Tailwind only generates utilities it can find in source text.
const TYPE_TONE_CLASS: Readonly<Record<string, string>> = {
  decision: 'border-[#315c8c] text-[#315c8c] [--mem-fill:#dce8f5] [--mem-stroke:#315c8c] [:root[data-theme=dark]_&]:border-[#9fc5f3] [:root[data-theme=dark]_&]:text-[#9fc5f3] [:root[data-theme=dark]_&]:[--mem-fill:#27394c] [:root[data-theme=dark]_&]:[--mem-stroke:#9fc5f3]',
  bug: 'border-[#9e1b1e] text-[#9e1b1e] [--mem-fill:#f5dddd] [--mem-stroke:#9e1b1e] [:root[data-theme=dark]_&]:border-[#ff8b82] [:root[data-theme=dark]_&]:text-[#ff8b82] [:root[data-theme=dark]_&]:[--mem-fill:#482b2b] [:root[data-theme=dark]_&]:[--mem-stroke:#ff8b82]',
  solution: 'border-[#315c35] text-[#315c35] [--mem-fill:#e0eddd] [--mem-stroke:#315c35] [:root[data-theme=dark]_&]:border-[#a7d49b] [:root[data-theme=dark]_&]:text-[#a7d49b] [:root[data-theme=dark]_&]:[--mem-fill:#293d2b] [:root[data-theme=dark]_&]:[--mem-stroke:#a7d49b]',
  refactor: 'border-[#875900] text-[#875900] [--mem-fill:#f7e8c9] [--mem-stroke:#875900] [:root[data-theme=dark]_&]:border-[#f0c36d] [:root[data-theme=dark]_&]:text-[#f0c36d] [:root[data-theme=dark]_&]:[--mem-fill:#46391f] [:root[data-theme=dark]_&]:[--mem-stroke:#f0c36d]',
  preference: 'border-[#006b68] text-[#006b68] [--mem-fill:#d6eeeb] [--mem-stroke:#006b68] [:root[data-theme=dark]_&]:border-[#70cfc2] [:root[data-theme=dark]_&]:text-[#70cfc2] [:root[data-theme=dark]_&]:[--mem-fill:#233f3c] [:root[data-theme=dark]_&]:[--mem-stroke:#70cfc2]',
  supernode: 'border-2! font-[700]! border-[#68428b] text-[#68428b] [--mem-fill:#eadff4] [--mem-stroke:#68428b] [:root[data-theme=dark]_&]:border-[#d1a8f2] [:root[data-theme=dark]_&]:text-[#d1a8f2] [:root[data-theme=dark]_&]:[--mem-fill:#3d2b4e] [:root[data-theme=dark]_&]:[--mem-stroke:#d1a8f2]',
  atom: 'border-[#52646c] text-[#52646c] [--mem-fill:#e0e8ea] [--mem-stroke:#52646c] [:root[data-theme=dark]_&]:border-[#b6c6cd] [:root[data-theme=dark]_&]:text-[#b6c6cd] [:root[data-theme=dark]_&]:[--mem-fill:#303b40] [:root[data-theme=dark]_&]:[--mem-stroke:#b6c6cd]',
};
const TYPE_BASE_CLASS = 'inline-block border px-[0.3em] text-[0.7rem] font-[600] uppercase tracking-[0.05em]';
const SCOPE_BASE_CLASS = 'text-ink [font:0.65rem_var(--mono)] uppercase opacity-[0.68]';
const SCOPE_TONE_CLASS: Readonly<Record<string, string>> = {
  project: 'text-[color:var(--leaf)] opacity-100',
  global: 'text-[color:var(--global-accent)] opacity-100',
};

/** Palette only, for bubble cores and other shapes that are not labelled type chips. */
export const TYPE_TONE = (t: string | undefined) => TYPE_TONE_CLASS[t ?? ''] ?? '';
export const TYPE_CLASS = (t: string | undefined) => `${TYPE_BASE_CLASS} ${TYPE_TONE(t)}`;
export const memoryScopeClass = (scope: string | null | undefined) => `${SCOPE_BASE_CLASS} ${SCOPE_TONE_CLASS[scope ?? ''] ?? ''}`;
export const GRAPH_MUTED_CLASS = 'mt-[0.25rem] mb-[0.45rem] text-ink text-[0.74rem] opacity-[0.74]';
export const GRAPH_EMPTY_CLASS = 'my-[0.55rem] border-t border-[color:var(--hairline)] py-[0.65rem] [overflow-wrap:anywhere] text-[0.82rem]';
export const RESULT_LABEL_CLASS = 'block mb-[0.1rem] text-ink [font:0.63rem_var(--mono)] uppercase tracking-[0.055em] opacity-[0.62]';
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
