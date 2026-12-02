import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useProjectFetch } from '../lib/projectApi.ts';
import { fmtTs } from '../lib/format.ts';
import { buildLineage } from '../lib/lineage.ts';
import {
  clampMemoryCamera,
  fitMemoryCamera,
  focusMemoryCamera,
  handleMemoryBubbleKeyDown,
  layoutMemoryBubbles,
  panMemoryCamera,
  qualifyMemoryGraph,
  zoomMemoryCamera,
} from '../lib/memoryBubbleLayout.ts';
import type { Camera, MemoryBubbleMode, Point } from '../lib/memoryBubbleLayout.ts';
import { MemoryGraphFilters } from './memory/MemoryGraphFilters.tsx';
import { MemoryGraphIndex } from './memory/MemoryGraphIndex.tsx';
import { GRAPH_ACTION_CLASS, GRAPH_EMPTY_CLASS, GRAPH_MUTED_CLASS, MEMORY_RELATIONS, NODE_TYPES, RELATION_LABEL, TYPE_CLASS, createRelationshipPayload, deleteRelationshipPayload, filterGlobalPreferenceGraph, filterMemoryGraph, memoryScopeClass, relationshipSuggestions, resolveMemorySelection } from './memory/memoryGraphModel.ts';
import { sendMemoryRelationship } from './memory/relationshipApi.ts';
import { MemoryCreateConfirmation, MemoryDeleteConfirmation, MemoryRelationshipSuggestions } from './memory/RelationshipPanels.tsx';
import type { CameraState, MemoryGraphEdge, MemoryGraphNode, Neighbor, NoticeState, RelationshipCandidate } from './memory/memoryGraphTypes.ts';

export type { MemoryGraphEdge, MemoryGraphNode } from './memory/memoryGraphTypes.ts';
export { MEMORY_RELATIONS, RELATION_LABEL, createRelationshipPayload, deleteRelationshipPayload, filterGlobalPreferenceGraph, filterMemoryGraph, relationshipSuggestions, resolveMemorySelection } from './memory/memoryGraphModel.ts';
export { sendMemoryRelationship } from './memory/relationshipApi.ts';
export { MemoryCreateConfirmation, MemoryDeleteConfirmation, MemoryRelationshipSuggestions } from './memory/RelationshipPanels.tsx';

const noop = () => {};

const GRAPH_CLASS = 'min-w-0 border-t border-t-ink py-[0.55rem] [&_button:focus-visible]:[outline:2px_solid_var(--guarana)] [&_button:focus-visible]:outline-offset-2 [&_input:focus-visible]:[outline:2px_solid_var(--guarana)] [&_input:focus-visible]:outline-offset-2 [&_select:focus-visible]:[outline:2px_solid_var(--guarana)] [&_select:focus-visible]:outline-offset-2 [@media(max-width:520px)]:py-[0.4rem]';
const TOOLBAR_CLASS = 'flex flex-wrap items-center justify-between gap-3 m-0 mb-[0.55rem]';
const HELP_CLASS = 'm-0 text-ink text-[0.72rem] opacity-[0.7]';
const COUNT_CLASS = 'text-ink font-mono text-[0.65rem] leading-[normal] opacity-[0.68]';
const BUBBLE_HEADING_CLASS = 'flex flex-wrap items-center justify-between gap-[0.45rem_0.8rem] min-w-0 [&_h4]:m-0 [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[0.95rem] [&_h4]:leading-[normal] [&_p]:mt-[0.12rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:[font:0.65rem/1.4_var(--mono)] [&_p]:opacity-[0.72]';
const BUBBLE_MODES_CLASS = 'inline-flex flex-none border-b border-[color:var(--hairline)] [&_button]:border-0 [&_button]:border-b-2 [&_button]:border-b-transparent [&_button]:bg-transparent [&_button]:text-ink [&_button]:py-[0.3rem] [&_button]:px-[0.45rem] [&_button]:[font:0.68rem_var(--mono)] [&_button]:cursor-pointer [&_button[aria-pressed=true]]:border-b-[color:var(--guarana)] [&_button[aria-pressed=true]]:text-[color:var(--guarana)] [&_button[aria-pressed=true]]:font-[700]';
const MAP_TOOLBAR_CLASS = 'flex flex-wrap items-center gap-[0.35rem] my-[0.45rem] mx-0';
const MAP_GESTURES_CLASS = 'ml-auto text-ink [font:0.62rem/1.4_var(--mono)] opacity-[0.68] [@media(max-width:520px)]:basis-full [@media(max-width:520px)]:ml-0';
const LEGEND_CLASS = 'flex flex-wrap gap-[0.25rem_0.65rem] my-[0.4rem] mx-0 text-ink [font:0.62rem_var(--mono)] opacity-[0.8] [&>span]:inline-flex [&>span]:items-center [&>span]:gap-[0.22rem]';
const EDGES_CLASS = 'absolute inset-0 z-0 overflow-visible pointer-events-none';
const LABELS_WRAP_CLASS = 'min-w-0 mt-2 border-b border-[color:var(--hairline)] pb-[0.4rem] [&_h5]:mt-0 [&_h5]:mb-[0.25rem] [&_h5]:font-display [&_h5]:font-[600] [&_h5]:text-[0.7rem] [&_h5]:leading-[normal]';
const LABELS_CLASS = 'grid grid-cols-[minmax(0,1fr)] gap-[0.15rem] m-0 p-0 list-none [&>li]:grid [&>li]:grid-cols-[auto_auto_minmax(0,1fr)_auto] [&>li]:items-baseline [&>li]:gap-[0.35rem] [&>li]:min-w-0 [&>li]:[overflow-wrap:anywhere] [&>li]:[font:0.67rem/1.4_var(--mono)] [&>li>strong]:text-[color:var(--leaf)] [&>li>strong]:font-[600]';
const INSPECTOR_CLASS = 'mt-0 min-w-0 border-t border-ink py-[0.65rem]';
const INSPECTOR_EMPTY_CLASS = 'mt-0 mb-[0.55rem] min-w-0 border-t border-ink py-[0.65rem] [overflow-wrap:anywhere] text-[0.82rem]';
const INSPECTOR_HEADING_CLASS = 'flex items-start justify-between gap-3 [&_h4]:m-0 [&_h4]:[overflow-wrap:anywhere] [&>div]:min-w-0';
const SUB_TITLE_CLASS = 'mt-0 mb-[0.4rem] font-display text-[0.9rem] font-[500]';
const DETAIL_META_CLASS = 'mt-[0.1rem] mb-[0.4rem] mx-0 text-[0.72rem] opacity-[0.6] [overflow-wrap:anywhere]';
const DETAIL_TEXT_CLASS = 'my-[0.3rem] [overflow-wrap:anywhere]';
const DETAIL_LINKS_CLASS = 'list-none m-0 p-0 [&>li]:py-[0.2rem] [&>li]:border-b [&>li]:border-[color:var(--hairline)] [&>li]:text-[0.82rem]';
const RELATIONSHIP_ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_minmax(8rem,auto)] items-start gap-[0.35rem_0.75rem] py-[0.45rem] [@media(max-width:520px)]:grid-cols-[minmax(0,1fr)]';
const RELATIONSHIP_DIRECTION_CLASS = 'block text-[color:var(--leaf)] [font:0.65rem_var(--mono)] uppercase';
const RELATIONSHIP_COPY_CLASS = 'min-w-0';
const RELATIONSHIP_STATEMENT_CLASS = 'block mt-[0.15rem] min-w-0 [overflow-wrap:anywhere]';
const RELATIONSHIP_META_CLASS = 'block mt-[0.2rem] min-w-0 [overflow-wrap:anywhere]';
const NEIGHBOR_SUMMARY_CLASS = 'min-w-0 mt-[0.2rem] mb-0 mx-0 [overflow-wrap:anywhere] whitespace-pre-wrap [font:0.78rem/1.45_system-ui,sans-serif]';
const LINK_TS_CLASS = 'text-ink font-mono text-[0.65rem] leading-[normal] opacity-[0.68] [overflow-wrap:anywhere]';
const LINEAGE_ROW_CLASS = 'flex items-baseline gap-[0.4rem] min-w-0';
const LINEAGE_TAG_CLASS = 'flex-none w-[5.5em] text-[0.68rem] uppercase tracking-[0.04em] text-ink';
const NEIGHBOR_BUTTON_CLASS = 'min-w-0 border-0 bg-transparent text-ink underline cursor-pointer text-left p-0 [overflow-wrap:anywhere] font-mono text-[0.82rem] hover:text-[color:var(--guarana)]';
const SECTION_SPACED_CLASS = 'min-w-0 mt-3 border-t border-[color:var(--hairline)] pt-[0.55rem]';
const SUGGESTIONS_HEADING_CLASS = 'm-0 mb-[0.2rem] font-display font-[600] text-[0.82rem] leading-[normal]';
const LINK_FORM_CLASS = 'flex flex-wrap items-end gap-[0.45rem] [&_label]:flex-[1_1_14rem] [&_label]:grid [&_label]:min-w-0 [&_label]:gap-[0.2rem] [&_label]:text-ink [&_label]:[font:0.68rem_var(--mono)] [&_select]:min-w-0 [&_select]:max-w-full [&_select]:border [&_select]:border-[color:var(--hairline)] [&_select]:rounded-none [&_select]:bg-transparent [&_select]:text-ink [&_select]:py-[0.25rem] [&_select]:px-[0.35rem] [&_select]:[font:0.72rem_var(--mono)] [@media(max-width:520px)]:[&_label]:flex-[1_1_100%] [@media(max-width:520px)]:[&_label]:w-full [@media(max-width:520px)]:[&_select]:w-full';
const OPERATION_MESSAGE_CLASS = 'mt-2 mb-0 mx-0 [font:0.76rem_var(--mono)] text-[color:var(--leaf)]';
const OPERATION_ERROR_CLASS = 'mt-2 mb-0 mx-0 [font:0.76rem_var(--mono)] text-[color:var(--guarana)]';
const READONLY_NOTE_CLASS = `${GRAPH_MUTED_CLASS} border-t border-[color:var(--hairline)] pt-[0.55rem]`;


// Memory.tsx and MemoryPreferences.tsx pass the graph payload as loosely typed arrays; they are narrowed here.
export interface MemoryGraphProps {
  nodes: unknown[] | undefined;
  edges: unknown[] | undefined;
  selected: unknown;
  onSelect?: (id: string | null) => void;
  onChange?: () => void;
  projectOnly?: boolean;
  globalPreferencesOnly?: boolean;
}

export function MemoryGraph({ nodes: rawNodes, edges: rawEdges, selected, onSelect = noop, onChange = noop, projectOnly = false, globalPreferencesOnly = false }: MemoryGraphProps) {
  const nodes = rawNodes as MemoryGraphNode[];
  const edges = rawEdges as MemoryGraphEdge[];
  const projectFetch = useProjectFetch();
  const { nodes: graphNodes, edges: graphEdges } = useMemo(() => {
    if (globalPreferencesOnly) {
      const globalPreferences = filterGlobalPreferenceGraph(nodes, edges);
      return qualifyMemoryGraph(globalPreferences.nodes, globalPreferences.edges);
    }
    if (!projectOnly) return qualifyMemoryGraph(nodes, edges);
    const projectNodes = nodes.filter((node) => (node.scope || 'project') === 'project');
    const projectIds = new Set(projectNodes.map((node) => node.id));
    const projectEdges = edges.filter((edge) => (edge.scope || 'project') === 'project'
      && projectIds.has(edge.from) && projectIds.has(edge.to));
    return qualifyMemoryGraph(projectNodes, projectEdges);
  }, [nodes, edges, projectOnly, globalPreferencesOnly]);
  const nodesById = useMemo(() => new Map(graphNodes.map((n) => [n.id, n] as const)), [graphNodes]);
  const projectNodes = useMemo(() => graphNodes.filter((node) => node.scope === 'project'), [graphNodes]);
  const bubbleRefs = useRef(new Map<string, HTMLButtonElement>());
  const bubbleViewportRef = useRef<HTMLDivElement>(null);
  const wheelHandlerRef = useRef<((event: WheelEvent) => void) | null>(null);
  const panStartRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const cameraRef = useRef<Camera>({ scale: 1, x: 0, y: 0 });
  const cameraStateRef = useRef<CameraState>({ initialized: false });
  const [camera, setCamera] = useState(cameraRef.current);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [panning, setPanning] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [relFilter, setRelFilter] = useState('');
  const [displayMode, setDisplayMode] = useState('map');
  const [viewMode, setViewMode] = useState<MemoryBubbleMode>('network');
  const [focusedBubble, setFocusedBubble] = useState<string | null>(null);
  const [targetId, setTargetId] = useState('');
  const [relation, setRelation] = useState('');
  const [pendingCreate, setPendingCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MemoryGraphEdge | null>(null);
  const [suggestions, setSuggestions] = useState<RelationshipCandidate[] | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);

  useEffect(() => {
    setTargetId('');
    setRelation('');
    setPendingCreate(false);
    setPendingDelete(null);
    setSuggestions(null);
    setNotice(null);
  }, [selected]);

  const visible = useMemo(() => filterMemoryGraph(graphNodes, graphEdges, {
    query,
    type: typeFilter,
    scope: projectOnly ? 'project' : globalPreferencesOnly ? 'global' : scopeFilter,
    rel: relFilter,
  }), [graphNodes, graphEdges, query, typeFilter, scopeFilter, relFilter, projectOnly, globalPreferencesOnly]);
  const effectiveSelected = resolveMemorySelection(visible.nodes, selected as string | null);
  useEffect(() => {
    if (selected !== effectiveSelected) onSelect(effectiveSelected);
  }, [selected, effectiveSelected, onSelect]);
  const selectedNode = nodesById.get(effectiveSelected as string);
  const bubbleView = useMemo(
    () => layoutMemoryBubbles(visible.nodes, visible.edges, effectiveSelected, viewMode),
    [visible.nodes, visible.edges, effectiveSelected, viewMode],
  );
  const bubblesById = useMemo(() => new Map(bubbleView.nodes.map((node) => [node.id, node])), [bubbleView.nodes]);
  const selectedBubble = bubblesById.get(effectiveSelected as string);
  const layoutSignature = `${bubbleView.width}x${bubbleView.height}:${bubbleView.nodes.map((node) => node.id).join('\u0000')}`;
  const bubbleFocusId = bubbleView.nodes.some((node) => node.id === focusedBubble) ? focusedBubble : bubbleView.selected;
  const focusedEdges = bubbleView.edges.filter((edge) => edge.from === bubbleView.selected || edge.to === bubbleView.selected);
  useEffect(() => {
    if (!focusedBubble || bubbleView.nodes.some((node) => node.id === focusedBubble)) return;
    const activeId = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null)?.dataset?.memoryId;
    setFocusedBubble(bubbleView.selected);
    if (activeId === focusedBubble && bubbleView.selected) bubbleRefs.current.get(bubbleView.selected)?.focus();
  }, [focusedBubble, bubbleView.nodes, bubbleView.selected]);
  useEffect(() => {
    const viewport = bubbleViewportRef.current;
    if (!viewport) return undefined;
    const measure = () => {
      const rect = viewport.getBoundingClientRect();
      const next = { width: Math.round(rect.width), height: Math.round(rect.height) };
      setViewportSize((current) => current.width === next.width && current.height === next.height ? current : next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!viewportSize.width || !viewportSize.height || !bubbleView.nodes.length) return;
    const previous = cameraStateRef.current;
    const selectionChanged = previous.initialized && previous.selected !== effectiveSelected;
    const viewportChanged = previous.initialized && (
      previous.width !== viewportSize.width || previous.height !== viewportSize.height
    );
    const layoutChanged = previous.initialized && previous.signature !== layoutSignature;
    const initial = !previous.initialized;
    const shouldFit = previous.viewMode !== viewMode || viewportChanged || (layoutChanged && !selectionChanged);
    const next = initial
      ? focusMemoryCamera({ scale: 1, x: 0, y: 0 }, selectedBubble, bubbleView, viewportSize)
      : shouldFit
        ? fitMemoryCamera(bubbleView, viewportSize)
        : clampMemoryCamera(cameraRef.current, bubbleView, viewportSize);
    cameraRef.current = next;
    setCamera(next);
    cameraStateRef.current = {
      initialized: true,
      selected: effectiveSelected,
      viewMode,
      signature: layoutSignature,
      width: viewportSize.width,
      height: viewportSize.height,
    };
  }, [viewportSize.width, viewportSize.height, layoutSignature, effectiveSelected, viewMode, bubbleView, selectedBubble]);
  const focusMemory = (id: string) => {
    if (!visible.nodes.some((node) => node.id === id)) {
      setQuery('');
      setTypeFilter('');
      setScopeFilter('');
      setRelFilter('');
    }
    onSelect(id);
  };
  const neighbors = useMemo(() => {
    if (!effectiveSelected) return [];
    return visible.edges.flatMap((edge): Neighbor[] => {
      if (edge.from === effectiveSelected) return [{ other: nodesById.get(edge.to), rel: edge.rel, direction: 'out', edge }];
      if (edge.to === effectiveSelected) return [{ other: nodesById.get(edge.from), rel: edge.rel, direction: 'in', edge }];
      return [];
    }).filter((neighbor): neighbor is Neighbor & { other: MemoryGraphNode } => Boolean(neighbor.other));
  }, [effectiveSelected, visible.edges, nodesById]);
  const source = selectedNode?.scope === 'project' ? selectedNode : null;
  const target = nodesById.get(targetId);
  const createPayload = createRelationshipPayload(source, target, relation);

  const findSuggestions = async () => {
    if (!source) return;
    const queryText = `${source.intent || ''} ${source.summary || ''}`.trim();
    if (!queryText) {
      setSuggestions([]);
      setNotice(null);
      return;
    }
    setSuggesting(true);
    setNotice(null);
    setSuggestions(null);
    const params = new URLSearchParams({ q: queryText, limit: '20' });
    try {
      const response = await projectFetch(`/api/memory/search?${params.toString()}`);
      if (!response.ok) throw Object.assign(new Error('request failed'), { status: response.status });
      const data = await response.json();
      if (data?.error) throw Object.assign(new Error('request failed'), { status: response.status });
      setSuggestions(relationshipSuggestions(effectiveSelected, data?.results, graphEdges, nodesById));
    } catch (error) {
      setNotice({ kind: 'error', text: `Could not load text matches (HTTP ${Number((error as { status?: number }).status) || 0}).` });
    } finally {
      setSuggesting(false);
    }
  };

  const confirmCreate = async () => {
    if (!createPayload || !pendingCreate || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await sendMemoryRelationship('POST', createPayload, projectFetch);
      setNotice({ kind: 'success', text: 'Project link saved.' });
      setPendingCreate(false);
      setTargetId('');
      setRelation('');
      setSuggestions(null);
      onChange();
    } catch (error) {
      setNotice({ kind: 'error', text: `Could not save this link (HTTP ${Number((error as { status?: number }).status) || 0}).` });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    const payload = deleteRelationshipPayload(pendingDelete);
    if (!payload || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await sendMemoryRelationship('DELETE', payload, projectFetch);
      setNotice({ kind: 'success', text: 'Project link removed.' });
      setPendingDelete(null);
      onChange();
    } catch (error) {
      setNotice({ kind: 'error', text: `Could not remove this link (HTTP ${Number((error as { status?: number }).status) || 0}).` });
    } finally {
      setBusy(false);
    }
  };

  const applyCamera = (next: Camera) => {
    const clamped = clampMemoryCamera(next, bubbleView, viewportSize);
    cameraRef.current = clamped;
    setCamera(clamped);
  };

  const fitMap = () => applyCamera(fitMemoryCamera(bubbleView, viewportSize));
  const focusSelected = () => {
    if (selectedBubble) applyCamera(focusMemoryCamera(cameraRef.current, selectedBubble, bubbleView, viewportSize));
  };
  const zoomMap = (factor: number, anchor?: Point) => applyCamera(zoomMemoryCamera(cameraRef.current, factor, bubbleView, viewportSize, anchor));
  const handleMapWheel = (event: WheelEvent) => {
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    zoomMap(Math.exp(-event.deltaY * 0.001), { x: event.clientX - rect.left, y: event.clientY - rect.top });
  };
  wheelHandlerRef.current = handleMapWheel;
  useEffect(() => {
    const viewport = bubbleViewportRef.current;
    if (!viewport) return undefined;
    const listener = (event: WheelEvent) => wheelHandlerRef.current?.(event);
    viewport.addEventListener('wheel', listener, { passive: false });
    return () => viewport.removeEventListener('wheel', listener);
  }, []);
  const handleMapPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest?.('[data-memory-id]')) return;
    event.preventDefault();
    panStartRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setPanning(true);
  };
  const handleMapPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = panStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    applyCamera(panMemoryCamera(cameraRef.current, event.clientX - start.x, event.clientY - start.y, bubbleView, viewportSize));
    panStartRef.current = { ...start, x: event.clientX, y: event.clientY };
  };
  const stopMapPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!panStartRef.current || panStartRef.current.pointerId !== event.pointerId) return;
    panStartRef.current = null;
    setPanning(false);
  };
  const handleViewportKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
  };

  return (
    <div className={GRAPH_CLASS}>
      <MemoryGraphFilters
        projectOnly={projectOnly}
        globalPreferencesOnly={globalPreferencesOnly}
        query={query}
        typeFilter={typeFilter}
        scopeFilter={scopeFilter}
        relFilter={relFilter}
        onQueryChange={setQuery}
        onTypeChange={setTypeFilter}
        onScopeChange={setScopeFilter}
        onRelChange={setRelFilter}
      />
      <div className={TOOLBAR_CLASS}>
        <p className={HELP_CLASS}>Select a {globalPreferencesOnly ? 'preference' : 'memory'} in the map or index to inspect its connected neighborhood and details.</p>
        <span className={COUNT_CLASS} role="status">Showing {visible.nodes.length} of {graphNodes.length} {globalPreferencesOnly ? 'preferences' : 'memories'} · {visible.edges.length} matching links</span>
        <div className="mem-graph-display-modes" role="group" aria-label="Memory display">
          <button type="button" aria-pressed={displayMode === 'map'} onClick={() => setDisplayMode('map')}>{globalPreferencesOnly ? 'Preference map' : 'Memory map'}</button>
          <button type="button" aria-pressed={displayMode === 'index'} onClick={() => setDisplayMode('index')}>{globalPreferencesOnly ? 'Preference index' : 'Memory index'}</button>
        </div>
      </div>
      <div className={`mem-graph-explorer mem-graph-explorer--${displayMode}`}>
        <MemoryGraphIndex
          hidden={displayMode === 'map'}
          nodes={visible.nodes}
          selectedId={effectiveSelected}
          globalPreferencesOnly={globalPreferencesOnly}
          projectOnly={projectOnly}
          onFocus={focusMemory}
        />

        <div className="mem-graph-side">
          <section className="mem-bubble-section" aria-label={globalPreferencesOnly ? 'Global preference bubble map' : 'Memory bubble map'}>
            <header className={BUBBLE_HEADING_CLASS}>
              <div>
                <h4>{globalPreferencesOnly ? 'Global preference map' : 'Memory map'}</h4>
                <p>{globalPreferencesOnly ? 'Confirmed global preferences only. The graph and relationships are read-only.' : projectOnly ? 'Confirmed records from the selected project only.' : 'Type is color · project has a solid ring · global has a dashed ring'}</p>
              </div>
              <div className={BUBBLE_MODES_CLASS} role="group" aria-label="Memory map view">
                <button type="button" aria-pressed={viewMode === 'network'} onClick={() => setViewMode('network')}>Network</button>
                <button type="button" aria-pressed={viewMode === 'neighborhood'} onClick={() => setViewMode('neighborhood')}>Neighborhood</button>
              </div>
            </header>
            <div className={MAP_TOOLBAR_CLASS} role="group" aria-label="Map navigation">
              <button type="button" className={GRAPH_ACTION_CLASS} disabled={!bubbleView.nodes.length} onClick={() => zoomMap(1.25)}>Zoom in</button>
              <button type="button" className={GRAPH_ACTION_CLASS} disabled={!bubbleView.nodes.length} onClick={() => zoomMap(0.8)}>Zoom out</button>
              <button type="button" className={GRAPH_ACTION_CLASS} disabled={!bubbleView.nodes.length} onClick={fitMap}>Fit map</button>
              <button type="button" className={GRAPH_ACTION_CLASS} disabled={!selectedBubble} onClick={focusSelected}>Focus selected</button>
              <span className={MAP_GESTURES_CLASS}>Drag empty map to pan · wheel to zoom · use Focus selected to recenter</span>
            </div>
            <div className={LEGEND_CLASS} aria-label={globalPreferencesOnly ? 'Global preference type' : 'Memory types'}>
              {(globalPreferencesOnly ? ['preference'] : NODE_TYPES).map((type) => <span key={type}><i className={`mem-bubble-key-dot mem-type--${type}`} aria-hidden="true" />{type}</span>)}
            </div>
            <div
              ref={bubbleViewportRef}
              className={`mem-bubble-viewport${panning ? ' mem-bubble-viewport--panning' : ''}`}
              role="region"
              aria-label={`${viewMode === 'network' ? 'Network' : 'Neighborhood'} bubble graph`}
              tabIndex={0}
              onPointerDown={handleMapPointerDown}
              onPointerMove={handleMapPointerMove}
              onPointerUp={stopMapPan}
              onPointerCancel={stopMapPan}
              onKeyDown={handleViewportKeyDown}
            >
              {bubbleView.nodes.length ? (
                <div
                  className="mem-bubble-canvas"
                  style={{
                    width: bubbleView.width,
                    height: bubbleView.height,
                    transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
                  }}
                >
                  <svg className={EDGES_CLASS} width={bubbleView.width} height={bubbleView.height} viewBox={`0 0 ${bubbleView.width} ${bubbleView.height}`} aria-hidden="true" focusable="false">
                    <defs>
                      <marker id="memory-arrow-project" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="#315c35" /></marker>
                      <marker id="memory-arrow-global" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8 z" fill="#006b68" /></marker>
                    </defs>
                    {bubbleView.edges.map((edge, index) => {
                      const from = bubblesById.get(edge.from);
                      const to = bubblesById.get(edge.to);
                      if (!from || !to) return null;
                      const active = edge.from === bubbleView.selected || edge.to === bubbleView.selected;
                      const markerEnd = `url(#memory-arrow-${edge.scope === 'global' ? 'global' : 'project'})`;
                      if (edge.from === edge.to) {
                        return <path key={`${edge.scope}:${edge.from}:${edge.rel}:${edge.ts ?? index}`} className={`mem-bubble-edge mem-bubble-edge--${edge.scope}${active ? ' mem-bubble-edge--active' : ''}`} d={`M ${from.x - 10} ${from.y - 18} C ${from.x - 64} ${from.y - 72}, ${from.x + 64} ${from.y - 72}, ${from.x + 10} ${from.y - 18}`} markerEnd={markerEnd} />;
                      }
                      const dx = to.x - from.x;
                      const dy = to.y - from.y;
                      const distance = Math.hypot(dx, dy) || 1;
                      const startGap = from.diameter / 2 + 3;
                      const endGap = to.diameter / 2 + 7;
                      return <line
                        key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${edge.ts ?? index}`}
                        className={`mem-bubble-edge mem-bubble-edge--${edge.scope}${active ? ' mem-bubble-edge--active' : ''}`}
                        x1={from.x + dx / distance * startGap}
                        y1={from.y + dy / distance * startGap}
                        x2={to.x - dx / distance * endGap}
                        y2={to.y - dy / distance * endGap}
                        markerEnd={markerEnd}
                      />;
                    })}
                  </svg>
                  {bubbleView.nodes.map((node) => (
                    <button
                      key={node.id}
                      ref={(element) => {
                        if (element) bubbleRefs.current.set(node.id, element);
                        else bubbleRefs.current.delete(node.id);
                      }}
                      type="button"
                      className={`mem-bubble-button mem-bubble-button--${node.scope}${node.focus ? ' mem-bubble-button--selected' : ''}${node.neighbor ? ' mem-bubble-button--neighbor' : ''}`}
                      style={{ left: node.x - node.diameter / 2, top: node.y - node.diameter / 2, width: node.diameter, height: node.diameter }}
                      data-memory-id={node.id}
                      data-scope={node.scope}
                      data-node-type={node.type}
                      tabIndex={node.id === bubbleFocusId ? 0 : -1}
                      aria-pressed={node.id === effectiveSelected}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}; ${node.diameter === 62 ? 'focused memory' : node.neighbor ? 'direct neighbor' : 'network memory'}`}
                      title={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                      onFocus={() => setFocusedBubble(node.id)}
                      onClick={() => focusMemory(node.id)}
                      onKeyDown={(event) => handleMemoryBubbleKeyDown(
                        event,
                        bubbleView.nodes,
                        node.id,
                        focusMemory,
                        (id) => bubbleRefs.current.get(id)?.focus(),
                      )}
                    >
                      <span className={`mem-bubble-core mem-type--${node.type}`} aria-hidden="true" />
                      <span className={`mem-bubble-disclosure${node.x > bubbleView.width / 2 ? ' mem-bubble-disclosure--right' : ''}${node.y > bubbleView.height / 2 ? ' mem-bubble-disclosure--above' : ''}`} aria-hidden="true">
                        <strong>{node.intent || node.memoryId}</strong>
                        <span>{node.scope} · {node.type}</span>
                        {node.summary && <span className="mem-bubble-disclosure-summary">{node.summary}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className={GRAPH_EMPTY_CLASS}>{globalPreferencesOnly ? 'No global preferences match these filters. Adjust the filters to see bubbles.' : projectOnly ? 'No project memories match these filters. Adjust the filters to see bubbles.' : 'No memories match these filters. Adjust the filters to see bubbles.'}</p>
              )}
            </div>
            <div className={LABELS_WRAP_CLASS}>
              <h5>{viewMode === 'neighborhood' ? 'Neighborhood relationships' : 'Focused relationships'}</h5>
              {focusedEdges.length ? (
                <ol className={LABELS_CLASS} aria-label="Focused relationship direction and type">
                  {focusedEdges.map((edge, index) => {
                    const from = nodesById.get(edge.from);
                    const to = nodesById.get(edge.to);
                    return <li key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${edge.ts ?? index}`}>
                      <span className={memoryScopeClass(edge.scope)}>{edge.scope}</span>{' '}
                      <span className="mem-bubble-edge-direction">{edge.from === bubbleView.selected ? 'Outgoing' : 'Incoming'}</span>
                      <span>{from?.intent || from?.memoryId || edge.memoryFrom} → {to?.intent || to?.memoryId || edge.memoryTo}</span>
                      <strong>{edge.rel}</strong>
                    </li>;
                  })}
                </ol>
              ) : <p className={GRAPH_MUTED_CLASS}>No matching relationships touch the selected memory.</p>}
            </div>
          </section>

        {selectedNode ? (
        <section className={INSPECTOR_CLASS} aria-label={globalPreferencesOnly ? 'Selected global preference inspector' : 'Selected memory inspector'}>
          <div className={INSPECTOR_HEADING_CLASS}>
            <div>
              <p className="mem-focus-label">{globalPreferencesOnly ? 'Selected global preference' : 'Selected memory'}</p>
              <h4 className={SUB_TITLE_CLASS}><span className={TYPE_CLASS(selectedNode.type)}>{selectedNode.type}</span> {selectedNode.intent || selectedNode.memoryId}</h4>
              <div className={DETAIL_META_CLASS}>
                <span className={memoryScopeClass(selectedNode.scope)}>Scope: {selectedNode.scope}</span>{' · '}
                <span>Type: {selectedNode.type}</span> · <span>ID: {selectedNode.id}</span> · {fmtTs(selectedNode.ts)}
                {(selectedNode.tags?.length ?? 0) > 0 && <> · {selectedNode.tags?.join(', ')}</>}
              </div>
            </div>
          </div>
          <h5 className="mem-detail-sub">Summary</h5>
          <p className={DETAIL_TEXT_CLASS}>{selectedNode.summary || 'No summary recorded.'}</p>
          {selectedNode.decision && <><h5 className="mem-detail-sub">Decision</h5><p className={DETAIL_TEXT_CLASS}>{selectedNode.decision}</p></>}
          {selectedNode.rejectedAlternatives && selectedNode.rejectedAlternatives.length > 0 && <p className={DETAIL_TEXT_CLASS}><strong>rejected:</strong> {selectedNode.rejectedAlternatives.join(' · ')}</p>}

          <h5 className="mem-detail-sub">Connected neighborhood</h5>
          {neighbors.length === 0 && <p className={GRAPH_MUTED_CLASS}>No matching links to this memory.</p>}
          <ul className={DETAIL_LINKS_CLASS}>
            {neighbors.map(({ other, rel, direction, edge }, index) => (
              <li key={`${edge.scope}:${edge.memoryFrom}:${edge.memoryTo}:${rel}:${edge.ts ?? index}`} className={RELATIONSHIP_ROW_CLASS}>
                <div className={RELATIONSHIP_COPY_CLASS}>
                  <span className={RELATIONSHIP_DIRECTION_CLASS}>{direction === 'out' ? 'Outgoing' : 'Incoming'}</span>
                  <span className={RELATIONSHIP_STATEMENT_CLASS}>
                    {direction === 'out'
                      ? <>This memory {RELATION_LABEL[rel]} <button type="button" className={NEIGHBOR_BUTTON_CLASS} onClick={() => focusMemory(other.id)}>{other.intent || other.memoryId}</button></>
                      : <><button type="button" className={NEIGHBOR_BUTTON_CLASS} onClick={() => focusMemory(other.id)}>{other.intent || other.memoryId}</button> {RELATION_LABEL[rel]} this memory</>}
                  </span>
                  <span className={RELATIONSHIP_META_CLASS}><span className={memoryScopeClass(other.scope)}>{other.scope}</span> · {other.type}</span>
                  <p className={NEIGHBOR_SUMMARY_CLASS}>{other.summary || 'No summary recorded.'}</p>
                </div>
                <div className="mem-relationship-meta-row">
                  <span className="mem-relationship-kind">{rel}</span>
                  <span className={memoryScopeClass(edge.scope)}>{edge.scope} link</span>
                  <span className={LINK_TS_CLASS}>{fmtTs(edge.ts)}</span>
                  {edge.scope === 'project' && selectedNode.scope === 'project' && (
                    <button type="button" className={GRAPH_ACTION_CLASS} disabled={!Number.isFinite(edge.ts) || busy} onClick={() => { setPendingDelete(edge); setPendingCreate(false); setNotice(null); }}>
                      Remove link
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {(() => {
            const { older, newer } = buildLineage(effectiveSelected, graphEdges, nodesById) as { older: MemoryGraphNode[]; newer: MemoryGraphNode[] };
            if (older.length === 0 && newer.length === 0) return null;
            const row = (node: MemoryGraphNode, tag: string) => (
              <li key={node.id} className={LINEAGE_ROW_CLASS}>
                <span className={LINEAGE_TAG_CLASS}>{tag}</span>
                <button type="button" className={NEIGHBOR_BUTTON_CLASS} onClick={() => focusMemory(node.id)}>
                  <span className={memoryScopeClass(node.scope)}>{node.scope}</span> [{node.type}] {node.intent || node.id}
                </button>
              </li>
            );
            return <><h5 className="mem-detail-sub">decision lineage · supersedes</h5><ul className={DETAIL_LINKS_CLASS}>{older.map((node) => row(node, 'replaced'))}{row(selectedNode, 'this')}{newer.map((node) => row(node, 'replaced by'))}</ul></>;
          })()}

          {pendingDelete && <MemoryDeleteConfirmation
            edge={pendingDelete}
            source={nodesById.get(pendingDelete.from)}
            target={nodesById.get(pendingDelete.to)}
            onConfirm={confirmDelete}
            onCancel={() => setPendingDelete(null)}
            disabled={busy}
          />}

          {source ? (
            <section className={SECTION_SPACED_CLASS} aria-label="Project relationship editor">
              <h5 className="mem-detail-sub">Manage project links</h5>
              <p className={GRAPH_MUTED_CLASS}>Only confirmed project memories can be linked here. Global memories and links stay read-only.</p>
              <div className={LINK_FORM_CLASS}>
                <label htmlFor="mem-link-target">Link this memory to
                  <select id="mem-link-target" value={targetId} onChange={(event) => { setTargetId(event.target.value); setPendingCreate(false); }}>
                    <option value="">Choose a project memory</option>
                    {projectNodes.filter((node) => node.id !== source.id).map((node) => (
                      <option key={node.id} value={node.id}>{node.type} · {node.intent || node.memoryId} ({node.scope})</option>
                    ))}
                  </select>
                </label>
                <label htmlFor="mem-link-relation">Relationship
                  <select id="mem-link-relation" value={relation} onChange={(event) => { setRelation(event.target.value); setPendingCreate(false); }}>
                    <option value="">Choose a relationship</option>
                    {MEMORY_RELATIONS.map((rel) => <option key={rel} value={rel}>{rel} — {RELATION_LABEL[rel]}</option>)}
                  </select>
                </label>
                <button type="button" className={GRAPH_ACTION_CLASS} disabled={!createPayload || busy} onClick={() => { setPendingCreate(true); setPendingDelete(null); setNotice(null); }}>Review link</button>
              </div>
              {pendingCreate && <MemoryCreateConfirmation source={source} target={target} rel={relation} onConfirm={confirmCreate} onCancel={() => setPendingCreate(false)} disabled={busy} />}
              <div className={SECTION_SPACED_CLASS}>
                <h6 className={SUGGESTIONS_HEADING_CLASS}>Text-match suggestions</h6>
                <p className={GRAPH_MUTED_CLASS}>Local TF-IDF search of confirmed project memories only. These candidates match text; they do not imply a relationship type or save anything.</p>
                <button type="button" className={GRAPH_ACTION_CLASS} disabled={suggesting} onClick={findSuggestions}>{suggesting ? 'Finding matches…' : 'Find text matches'}</button>
                {suggestions && <MemoryRelationshipSuggestions candidates={suggestions} onChoose={(id) => { setTargetId(id); setRelation(''); setPendingCreate(false); setNotice(null); }} />}
              </div>
            </section>
          ) : (
            <p className={READONLY_NOTE_CLASS}>{globalPreferencesOnly ? 'Global preferences and their relationships are read-only here.' : 'Global memories are read-only here. Project relationship editing is available only when a project memory is selected.'}</p>
          )}
          {notice && <p className={notice.kind === 'error' ? OPERATION_ERROR_CLASS : OPERATION_MESSAGE_CLASS} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
        </section>
        ) : (
          <section className={INSPECTOR_EMPTY_CLASS} aria-label={globalPreferencesOnly ? 'Selected global preference inspector' : 'Selected memory inspector'} role="status">
            {globalPreferencesOnly ? 'No global preferences match these filters. Adjust the filters to select a preference and explore its neighborhood.' : projectOnly ? 'No project memories match these filters. Adjust the filters to select a project memory and explore its neighborhood.' : 'No memories match these filters. Adjust the filters to select a memory and explore its neighborhood.'}
          </section>
        )}
        </div>
      </div>
    </div>
  );
}
