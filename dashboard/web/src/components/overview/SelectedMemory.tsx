import { memoryScopeClass } from '../memory/memoryGraphModel.ts';
import type { MemoryEdgeView, MemoryView } from './types.ts';

const STATE_CLASS = 'my-[0.15rem] text-[0.7rem] leading-[1.4] [overflow-wrap:anywhere] [@media(max-width:420px)]:text-[0.63rem]';
const DETAIL_CLASS = 'flex-[1_1_0] min-h-0 mt-[0.4rem] pt-[0.35rem] border-t border-[color:var(--hairline)] overflow-auto overscroll-contain [scrollbar-width:thin] [&_h3]:my-[0.25rem] [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[0.63rem] [&_h3]:leading-[normal] [&_h3]:uppercase [&_h3]:tracking-[0.05em]';
const TITLE_CLASS = 'flex flex-wrap items-baseline gap-[0.25rem_0.55rem] text-[0.68rem] [overflow-wrap:anywhere]';
const INJECTED_TAG_CLASS = 'text-[color:var(--amber)] font-mono font-[600] text-[0.58rem] leading-[normal] uppercase';
const NEIGHBOR_LIST_CLASS = 'list-none m-0 p-0 [&>li]:grid [&>li]:grid-cols-[minmax(0,1fr)] [&>li]:gap-[0.12rem] [&>li]:border-t [&>li]:border-[color:var(--hairline)] [&>li]:py-[0.25rem] [&>li]:text-[0.6rem] [&>li>span]:opacity-[0.68] [&_button]:justify-self-start [&_button]:max-w-full [&_button]:border-0 [&_button]:border-b [&_button]:border-b-[color:var(--hairline)] [&_button]:bg-transparent [&_button]:text-ink [&_button]:p-0 [&_button]:[font:inherit] [&_button]:text-left [&_button]:[overflow-wrap:anywhere] [&_button]:cursor-pointer [&_button:hover]:border-b-[color:var(--guarana)] [&_button:hover]:text-[color:var(--guarana)]';

export function SelectedMemory({ node, edges, nodesById, onSelect }: { node: (MemoryView & { injected: boolean }) | null; edges: MemoryEdgeView[]; nodesById: Map<string, MemoryView>; onSelect: (id: string) => void }) {
  if (!node) return <p className={STATE_CLASS} role="status">No confirmed memories available in this graph.</p>;
  const relations = edges.flatMap((edge) => {
    if (edge.from === node.id) return [{ edge, other: nodesById.get(edge.to) as MemoryView, direction: 'Outgoing' }];
    if (edge.to === node.id) return [{ edge, other: nodesById.get(edge.from) as MemoryView, direction: 'Incoming' }];
    return [];
  }).filter(({ other }) => Boolean(other));
  return (
    <section className={DETAIL_CLASS} aria-label="Selected memory details">
      <div className={TITLE_CLASS}>
        <span className={memoryScopeClass(node.scope)}>{node.scope}</span>
        <strong>{node.intent || node.memoryId}</strong>
        {node.injected && <span className={INJECTED_TAG_CLASS}>injected</span>}
      </div>
      <p className="mt-[0.18rem] mb-[0.35rem] text-[0.65rem] leading-[1.4] [overflow-wrap:anywhere]">{node.summary || 'No summary recorded.'}</p>
      <h3>Direct relationships</h3>
      {relations.length ? <ul className={NEIGHBOR_LIST_CLASS}>
        {relations.map(({ edge, other, direction }, index) => <li key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
          <span>{direction} · {edge.rel} · {edge.scope}</span>
          <button type="button" onClick={() => onSelect(other.id)} aria-label={`Select ${other.scope} neighbor ${other.intent || other.memoryId}`}>
            {other.intent || other.memoryId}
          </button>
        </li>)}
      </ul> : <p className={STATE_CLASS}>No direct relationships observed.</p>}
    </section>
  );
}
