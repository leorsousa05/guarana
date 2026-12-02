import { qualifyMemoryGraph } from '../../lib/memoryBubbleLayout.ts';
import { MEMORY_TYPES } from './constants.ts';
import type { GraphData, GraphModel, InjectedMemory } from './types.ts';

export function overviewGraphModel(graphData: GraphData | null | undefined, scope: string, injectedMemories: InjectedMemory[] = []): GraphModel {
  const safeNodes = (Array.isArray(graphData?.nodes) ? graphData.nodes : [])
    .filter((node) => node?.status === 'confirmed'
      && node.scope === scope
      && (scope !== 'global' || node.type === 'preference')
      && typeof node.id === 'string'
      && MEMORY_TYPES.has(node.type));
  const safeEdges = (Array.isArray(graphData?.edges) ? graphData.edges : [])
    .filter((edge) => edge?.scope === scope
      && typeof edge.from === 'string' && typeof edge.to === 'string'
      && typeof edge.rel === 'string');
  const qualified = qualifyMemoryGraph(safeNodes, safeEdges);
  const injected = new Set((Array.isArray(injectedMemories) ? injectedMemories : [])
    .filter((node) => node?.scope === scope && typeof node.id === 'string')
    .map((node) => `${node.scope}:${node.id}`));
  const nodeIds = new Set(qualified.nodes.map((node) => node.id));
  return {
    nodes: qualified.nodes,
    edges: qualified.edges.filter((edge) => qualified.nodes.some((node) => node.id === edge.from)
      && qualified.nodes.some((node) => node.id === edge.to)),
    injected: new Set([...injected].filter((id) => nodeIds.has(id))),
  };
}
