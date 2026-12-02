import { useEffect, useMemo, useRef, useState } from 'react';
import { handleMemoryBubbleKeyDown, layoutMemoryBubbles } from '../../lib/memoryBubbleLayout.ts';
import { SelectedMemory } from './SelectedMemory.tsx';
import type { GraphData, GraphModel, Poll } from './types.ts';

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
    const focusWasInMap = activeElement?.closest?.('.ov-map-viewport') === viewportRef.current;
    setFocusedId(layout.selected);
    if (focusWasInMap && layout.selected) {
      [...((viewportRef.current as HTMLDivElement | null)?.querySelectorAll<HTMLButtonElement>('.ov-map-node') || [])]
        .find((candidate) => candidate.dataset.memoryId === layout.selected)?.focus();
    }
  }, [focusedId, layout.nodes, layout.selected]);

  return (
    <section className={`ov-panel ov-graph ov-graph--${scope}`} aria-labelledby={`ov-graph-title-${scope}`}>
      <header className="ov-panel-head">
        <h2 id={`ov-graph-title-${scope}`}>{title} <span className="ov-read-only">read-only</span></h2>
        {model.nodes.length > 0 && <span>{model.nodes.length} nodes · {model.edges.length} links</span>}
      </header>
      {graphError ? <p className="ov-state" role="status">Memory graph unavailable.</p>
        : !graphState?.data ? <p className="ov-state" role="status">Loading {scope} memory graph…</p>
          : !model.nodes.length ? <p className="ov-state" role="status">No confirmed {scope === 'global' ? 'preferences' : 'memories'} available.</p> : (
            <>
              <p className="ov-map-help">Select a node to inspect its summary and direct relationships. Injected nodes are marked in amber.</p>
              <div className="ov-map-modes" role="group" aria-label={`${title} graph view mode`}>
                {(['network', 'neighborhood'] as const).map((mode) => <button key={mode} type="button"
                  aria-pressed={viewMode === mode} onClick={() => setViewMode(mode)}>
                  {mode === 'network' ? 'Network' : 'Neighborhood'}
                </button>)}
              </div>
              <div ref={viewportRef} className="ov-map-viewport" role="region" aria-label={`Read-only ${title.toLowerCase()} map; scroll within this region to navigate`} tabIndex={0}>
                <div ref={canvasRef} className="ov-map-canvas" style={{ width: layout.width, height: layout.height }}>
                  <svg className="ov-map-edges" width={layout.width} height={layout.height} aria-hidden="true" focusable="false">
                    <defs>
                      <marker id={`ov-map-arrow-${scope}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="strokeWidth">
                        <path d="M0,0 L7,3.5 L0,7 z" className={`ov-map-arrow--${scope}`} />
                      </marker>
                    </defs>
                    {layout.edges.map((edge, index) => {
                      const from = positioned.get(edge.from);
                      const to = positioned.get(edge.to);
                      if (!from || !to) return null;
                      if (edge.from === edge.to) {
                        return <g key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`}>
                          <path className={`ov-map-edge ov-map-edge--${edge.scope}`}
                            d={`M ${from.x + 8} ${from.y - from.diameter / 2} C ${from.x + 52} ${from.y - from.diameter / 2 - 48}, ${from.x + 62} ${from.y - from.diameter / 2 + 12}, ${from.x + 16} ${from.y - from.diameter / 2 + 4}`}
                            markerEnd={`url(#ov-map-arrow-${scope})`} />
                          <text className={`ov-map-edge-label ov-map-edge-label--${scope}`}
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
                        <line className={`ov-map-edge ov-map-edge--${edge.scope}`}
                          x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#ov-map-arrow-${scope})`} />
                        <text className={`ov-map-edge-label ov-map-edge-label--${scope}`}
                          x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 3} textAnchor="middle">{edge.rel}</text>
                      </g>;
                    })}
                  </svg>
                  {layout.nodes.map((node) => {
                    const isInjected = model.injected.has(node.id);
                    return <button key={node.id} type="button"
                      className={`ov-map-node ov-map-node--${node.scope}${node.focus ? ' ov-map-node--selected' : ''}${node.neighbor ? ' ov-map-node--neighbor' : ''}${isInjected ? ' ov-map-node--injected' : ''}`}
                      style={{ left: node.x - node.diameter / 2, top: node.y - node.diameter / 2, width: node.diameter, height: node.diameter }}
                       data-memory-id={node.id} data-scope={node.scope}
                       tabIndex={node.id === focusId ? 0 : -1} aria-pressed={node.id === selectedId}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}${isInjected ? ', injected into active root' : ''}`}
                      title={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                       onFocus={() => setFocusedId(node.id)} onClick={() => onSelect(node.id)}
                       onKeyDown={(event) => handleMemoryBubbleKeyDown(event, layout.nodes, node.id, onSelect, (id) => {
                        setFocusedId(id);
                        [...(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.ov-map-node') || [])]
                          .find((candidate) => candidate.dataset.memoryId === id)?.focus();
                      })}>
                      <span className={`ov-map-node-core mem-type--${node.type}`} aria-hidden="true" />
                      <span className="ov-map-node-label">{node.intent || node.memoryId}</span>
                      {isInjected && <span className="ov-map-injected-mark" aria-hidden="true">●</span>}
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
