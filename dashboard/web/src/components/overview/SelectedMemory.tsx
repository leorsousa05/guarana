import type { MemoryEdgeView, MemoryView } from './types.ts';

export function SelectedMemory({ node, edges, nodesById, onSelect }: { node: (MemoryView & { injected: boolean }) | null; edges: MemoryEdgeView[]; nodesById: Map<string, MemoryView>; onSelect: (id: string) => void }) {
  if (!node) return <p className="ov-state" role="status">No confirmed memories available in this graph.</p>;
  const relations = edges.flatMap((edge) => {
    if (edge.from === node.id) return [{ edge, other: nodesById.get(edge.to) as MemoryView, direction: 'Outgoing' }];
    if (edge.to === node.id) return [{ edge, other: nodesById.get(edge.from) as MemoryView, direction: 'Incoming' }];
    return [];
  }).filter(({ other }) => Boolean(other));
  return (
    <section className="ov-memory-detail" aria-label="Selected memory details">
      <div className="ov-memory-title">
        <span className={`memory-scope memory-scope--${node.scope}`}>{node.scope}</span>
        <strong>{node.intent || node.memoryId}</strong>
        {node.injected && <span className="ov-injected-tag">injected</span>}
      </div>
      <p className="ov-memory-summary">{node.summary || 'No summary recorded.'}</p>
      <h3>Direct relationships</h3>
      {relations.length ? <ul className="ov-neighbor-list">
        {relations.map(({ edge, other, direction }, index) => <li key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
          <span>{direction} · {edge.rel} · {edge.scope}</span>
          <button type="button" onClick={() => onSelect(other.id)} aria-label={`Select ${other.scope} neighbor ${other.intent || other.memoryId}`}>
            {other.intent || other.memoryId}
          </button>
        </li>)}
      </ul> : <p className="ov-state">No direct relationships observed.</p>}
    </section>
  );
}
