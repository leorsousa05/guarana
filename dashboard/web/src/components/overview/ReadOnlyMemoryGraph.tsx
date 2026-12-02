import { useEffect, useMemo, useRef, useState } from 'react';
import { handleMemoryBubbleKeyDown, layoutMemoryBubbles } from '../../lib/memoryBubbleLayout.ts';
import { TYPE_CLASS } from '../memory/memoryGraphModel.ts';
import { SelectedMemory } from './SelectedMemory.tsx';
import type { GraphData, GraphModel, Poll } from './types.ts';

const PANEL_CLASS = 'flex flex-col min-w-0 min-h-0 border-t border-[color:var(--hairline)] pt-[0.4rem] pb-[0.25rem] overflow-hidden';
const GRAPH_HEAD_CLASS = 'flex items-start! justify-between flex-none gap-2 mb-[0.28rem] [&_h2]:m-0 [&_h2]:font-display [&_h2]:font-[650] [&_h2]:text-[0.76rem] [&_h2]:leading-[normal] [&_h2]:tracking-[0.06em] [&_h2]:uppercase [&_h2]:min-w-0 [&_h2]:[overflow-wrap:anywhere] [&>span]:text-ink [&>span]:opacity-[0.65] [&>span]:text-[0.64rem] [&>span]:whitespace-normal! [&>span]:text-right [@media(max-width:420px)]:[&_h2]:text-[0.61rem]! [@media(max-width:420px)]:[&>span]:text-[0.57rem]';
const STATE_CLASS = 'my-[0.15rem] text-[0.7rem] leading-[1.4] [overflow-wrap:anywhere] [@media(max-width:420px)]:text-[0.63rem]';
const SCOPE_ACCENT_CLASS: Record<string, string> = {
  project: '[--ov-scope-accent:var(--leaf)]',
  global: '[--ov-scope-accent:var(--global-accent)]',
};
const HELP_CLASS = 'flex-none m-0 mb-[0.35rem] text-[0.65rem] leading-[1.35] opacity-[0.72] [@media(max-width:420px)]:text-[0.58rem]';
const MODES_CLASS = 'flex flex-none gap-0 m-0 mb-[0.35rem] border-b border-[color:var(--hairline)] [&_button]:border-0 [&_button]:border-b-2 [&_button]:border-b-transparent [&_button]:bg-transparent [&_button]:text-ink [&_button]:py-[0.18rem] [&_button]:px-[0.38rem] [&_button]:[font:0.57rem_var(--mono)] [&_button]:cursor-pointer [&_button[aria-pressed=true]]:border-b-[color:var(--ov-scope-accent)] [&_button[aria-pressed=true]]:text-[color:var(--ov-scope-accent)] [&_button:hover]:text-[color:var(--guarana)] [&_button:focus-visible]:[outline:2px_solid_var(--guarana)] [&_button:focus-visible]:outline-offset-[-2px] [@media(max-width:420px)]:[&_button]:py-[0.16rem] [@media(max-width:420px)]:[&_button]:px-[0.28rem] [@media(max-width:420px)]:[&_button]:text-[0.52rem]';
const VIEWPORT_CLASS = 'flex-[0_0_clamp(7rem,21vh,12rem)] min-w-0 min-h-0 h-[clamp(7rem,21vh,12rem)] max-h-none overflow-auto overscroll-contain [scrollbar-width:thin] border border-[color:var(--hairline)] [background:color-mix(in_srgb,var(--paper)_94%,var(--rule))] focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-2 [@media(max-width:840px)]:basis-[clamp(6rem,13vh,7.5rem)] [@media(max-width:840px)]:h-[clamp(6rem,13vh,7.5rem)] [@media(max-width:420px)]:basis-[clamp(5.8rem,12vh,6.5rem)] [@media(max-width:420px)]:h-[clamp(5.8rem,12vh,6.5rem)]';
const CANVAS_CLASS = 'relative flex-none';
const EDGES_SVG_CLASS = 'absolute inset-0 overflow-visible pointer-events-none';
const ARROW_CLASS: Record<string, string> = {
  project: 'fill-[color:var(--leaf)]',
  global: 'fill-[color:var(--global-accent)]',
};
const EDGE_CLASS = 'fill-none [stroke-width:1.5px] [stroke:var(--ov-scope-accent,var(--rule))]';
const GLOBAL_EDGE_CLASS = 'fill-none [stroke-width:1.5px] [stroke:var(--global-accent)] [stroke-dasharray:4_3]';
const EDGE_LABEL_CLASS = 'fill-ink [font:7px_var(--mono)] [paint-order:stroke] [stroke:var(--paper)] [stroke-width:3px] [stroke-linejoin:round]';
const NODE_CLASS = 'absolute grid place-items-center overflow-visible border-2 border-ink [border-radius:50%] bg-transparent text-ink p-[0.12rem] cursor-pointer text-center [font:0.48rem/1.1_var(--mono)] hover:z-[4] focus-visible:z-[4] focus-visible:[outline:3px_solid_var(--guarana)] focus-visible:outline-offset-[3px]';
const NODE_CORE_CLASS = 'absolute inset-[0.2rem] z-0 border border-[color:var(--mem-stroke,var(--hairline))] [border-radius:50%] bg-[color:var(--mem-fill,var(--paper))] opacity-[0.75]';
const NODE_LABEL_CLASS = 'relative z-[1] [display:-webkit-box] max-w-full max-h-[2.3em] overflow-hidden [overflow-wrap:anywhere] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]';
const INJECTED_MARK_CLASS = 'absolute top-[-0.25rem] right-[-0.2rem] text-[color:var(--amber)] text-[0.75rem] [text-shadow:0_0_2px_var(--paper)]';

// Legacy ov-map-* names stay as test hooks; the utilities after them carry the styling.
function edgeClass(scope: string): string {
  return `ov-map-edge ov-map-edge--${scope} ${scope === 'global' ? GLOBAL_EDGE_CLASS : EDGE_CLASS}`;
}

function nodeClass(node: { scope: string; focus?: boolean; neighbor?: boolean }, injected: boolean): string {
  const stacking = node.neighbor ? 'z-[2]' : node.focus ? 'z-[3]' : 'z-[1]';
  const scope = node.scope === 'global' ? 'border-dashed border-[color:var(--global-accent)]' : '';
  const selected = node.focus ? '[box-shadow:0_0_0_2px_var(--guarana)]' : '';
  const injectedOutline = injected ? '[outline:3px_solid_var(--amber)] outline-offset-2' : '';
  const hooks = [
    'ov-map-node',
    `ov-map-node--${node.scope}`,
    node.focus ? 'ov-map-node--selected' : '',
    node.neighbor ? 'ov-map-node--neighbor' : '',
    injected ? 'ov-map-node--injected' : '',
  ];
  return [...hooks, NODE_CLASS, stacking, scope, selected, injectedOutline].filter(Boolean).join(' ');
}

interface ReadOnlyMemoryGraphProps { scope: string; title: string; graphState?: Poll<GraphData>; model: GraphModel; selectedId: string | null; onSelect: (id: string) => void }

export function ReadOnlyMemoryGraph({ scope, title, graphState, model, selectedId, onSelect }: ReadOnlyMemoryGraphProps) {
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'network' | 'neighborhood'>('network');
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const initialCenterApplied = useRef(false);
  const layout = useMemo(() => layoutMemoryBubbles(model.nodes, model.edges, selectedId, viewMode), [model, selectedId, viewMode]);
  const nodesById = useMemo(() => new Map(model.nodes.map((node) => [node.id, node])), [model.nodes]);
  const selectedNode = nodesById.get(selectedId as string);
  const positioned = new Map(layout.nodes.map((node) => [node.id, { ...node, injected: model.injected.has(node.id) }]));
  const graphError = Boolean(graphState?.error || graphState?.data?.error);
  const focusId = layout.nodes.some((node) => node.id === focusedId) ? focusedId : layout.selected;

  useEffect(() => {
    if (initialCenterApplied.current || graphError || !graphState?.data || !layout.nodes.length) return;
    const viewport = viewportRef.current as HTMLDivElement | null;
    const canvas = canvasRef.current as HTMLDivElement | null;
    if (!viewport || !canvas || !viewport.clientWidth || !viewport.clientHeight) return;

    viewport.scrollLeft = Math.max(0, (canvas.clientWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (canvas.clientHeight - viewport.clientHeight) / 2);
    initialCenterApplied.current = true;
  }, [graphError, graphState?.data, layout.nodes.length, layout.width, layout.height]);

  useEffect(() => {
    if (!focusedId || layout.nodes.some((node) => node.id === focusedId)) return;
    const activeElement = typeof document === 'undefined' ? null : document.activeElement;
    const focusWasInMap = activeElement?.closest?.('[data-map-viewport]') === viewportRef.current;
    setFocusedId(layout.selected);
    if (focusWasInMap && layout.selected) {
      [...((viewportRef.current as HTMLDivElement | null)?.querySelectorAll<HTMLButtonElement>('[data-map-node]') || [])]
        .find((candidate) => candidate.dataset.memoryId === layout.selected)?.focus();
    }
  }, [focusedId, layout.nodes, layout.selected]);

  return (
    <section className={`${PANEL_CLASS} ${SCOPE_ACCENT_CLASS[scope] ?? ''}`} aria-labelledby={`ov-graph-title-${scope}`}>
      <header className={GRAPH_HEAD_CLASS}>
        <h2 id={`ov-graph-title-${scope}`}>{title} <span className="ov-read-only">read-only</span></h2>
        {model.nodes.length > 0 && <span>{model.nodes.length} nodes · {model.edges.length} links</span>}
      </header>
      {graphError ? <p className={STATE_CLASS} role="status">Memory graph unavailable.</p>
        : !graphState?.data ? <p className={STATE_CLASS} role="status">Loading {scope} memory graph…</p>
          : !model.nodes.length ? <p className={STATE_CLASS} role="status">No confirmed {scope === 'global' ? 'preferences' : 'memories'} available.</p> : (
            <>
              <p className={`ov-map-help ${HELP_CLASS}`}>Select a node to inspect its summary and direct relationships. Injected nodes are marked in amber.</p>
              <div className={`ov-map-modes ${MODES_CLASS}`} role="group" aria-label={`${title} graph view mode`}>
                {(['network', 'neighborhood'] as const).map((mode) => <button key={mode} type="button"
                  aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)}>
                  {mode === 'network' ? 'Network' : 'Neighborhood'}
                </button>)}
              </div>
              <div ref={viewportRef} className={`ov-map-viewport ${VIEWPORT_CLASS}`} data-map-viewport role="region" aria-label={`Read-only ${title.toLowerCase()} map; scroll within this region to navigate`} tabIndex={0}>
                <div ref={canvasRef} className={`ov-map-canvas ${CANVAS_CLASS}`} style={{ width: layout.width, height: layout.height }}>
                  <svg className={`ov-map-edges ${EDGES_SVG_CLASS}`} width={layout.width} height={layout.height} aria-hidden="true" focusable="false">
                    <defs>
                      <marker id={`ov-map-arrow-${scope}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L7,3.5 L0,7 z" className={`ov-map-arrow--${scope} ${ARROW_CLASS[scope] ?? ''}`} />
                      </marker>
                    </defs>
                    {layout.edges.map((edge, index) => {
                      const from = positioned.get(edge.from);
                      const to = positioned.get(edge.to);
                      if (!from || !to) return null;
                      if (edge.from === edge.to) {
                        return <g key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
                          <path className={edgeClass(edge.scope)}
                            d={`M ${from.x + 8} ${from.y - from.diameter / 2} C ${from.x + 52} ${from.y - from.diameter / 2 - 48}, ${from.x + 62} ${from.y - from.diameter / 2 + 12}, ${from.x + 16} ${from.y - from.diameter / 2 + 4}`}
                            markerEnd={`url(#ov-map-arrow-${scope})`} />
                          <text className={`ov-map-edge-label ov-map-edge-label--${scope} ${EDGE_LABEL_CLASS}`}
                            x={from.x + 34} y={from.y - from.diameter / 2 - 34} textAnchor="middle">{edge.rel}</text>
                        </g>;
                      }
                      const dx = to.x - from.x;
                      const dy = to.y - from.y;
                      const distance = Math.hypot(dx, dy) || 1;
                      const start = from.diameter / 2;
                      const end = to.diameter / 2 + 3;
                      const x1 = from.x + dx / distance * start;
                      const y1 = from.y + dy / distance * start;
                      const x2 = to.x - dx / distance * end;
                      const y2 = to.y - dy / distance * end;
                      return <g key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
                        <line className={edgeClass(edge.scope)}
                          x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#ov-map-arrow-${scope})`} />
                        <text className={`ov-map-edge-label ov-map-edge-label--${scope} ${EDGE_LABEL_CLASS}`}
                          x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 3} textAnchor="middle">{edge.rel}</text>
                      </g>;
                    })}
                  </svg>
                  {layout.nodes.map((node) => {
                    const isInjected = model.injected.has(node.id);
                    return <button key={node.id} type="button"
                      className={nodeClass(node, isInjected)} data-map-node
                      style={{ left: node.x - node.diameter / 2, top: node.y - node.diameter / 2, width: node.diameter, height: node.diameter }}
                       data-memory-id={node.id} data-scope={node.scope}
                       tabIndex={node.id === focusId ? 0 : -1} aria-pressed={node.id === selectedId}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}${isInjected ? ', injected into active root' : ''}`}
                      title={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                       onFocus={() => setFocusedId(node.id)} onClick={() => onSelect(node.id)}
                       onKeyDown={(event) => handleMemoryBubbleKeyDown(event, layout.nodes, node.id, onSelect, (id) => {
                        setFocusedId(id);
                        [...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[data-map-node]') || [])]
                          .find((candidate) => candidate.dataset.memoryId === id)?.focus();
                      })}>
                      <span className={`ov-map-node-core ${NODE_CORE_CLASS} ${TYPE_CLASS(node.type)}`} aria-hidden="true" />
                      <span className={`ov-map-node-label ${NODE_LABEL_CLASS}`}>{node.intent || node.memoryId}</span>
                      {isInjected && <span className={`ov-map-injected-mark ${INJECTED_MARK_CLASS}`} aria-hidden="true">●</span>}
                    </button>;
                  })}
                </div>
              </div>
              <SelectedMemory node={selectedNode ? { ...selectedNode, injected: model.injected.has(selectedNode.id) } : null}
                  edges={model.edges} nodesById={nodesById} onSelect={onSelect} />
            </>
          )}
    </section>
  );
}
