import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { ROLE_ICON_COMPONENTS } from './icons.tsx';
import { WIDGET_STATE_CLASS } from './MemoryPanels.tsx';
import { managerModelLabel, safeProjectLabel } from './safety.ts';
import { formatExecutionDuration, timestamp } from './timeline.ts';
import { operationalEventLabel } from './executionProjection.ts';
import { Sprout } from 'lucide-react';
import type {
  ExecutionScaffold,
  GraphState,
  OperationalEvent,
  ProjectedManager,
  RecallEvent,
  RoleSlotId,
} from './types.ts';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const MIN_FIT_SCALE = 0.1;
const MIN_GRAPH_ZOOM = MIN_FIT_SCALE;
const MAX_GRAPH_ZOOM = 2.5;
const ARROW_PAN_STEPS: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [1, 0], ArrowRight: [-1, 0],
  ArrowUp: [0, 1], ArrowDown: [0, -1],
};

const CONTROL_BUTTON_BASE = 'min-w-[2rem] min-h-[1.9rem] py-[0.25rem] px-[0.45rem] text-[color:var(--am-text)] bg-[color:var(--am-panel)] border border-[color:var(--am-line-strong)] font-mono leading-[1] cursor-pointer focus-visible:outline-2 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-2';
const CONTROL_BUTTON_CLASS = `${CONTROL_BUTTON_BASE} text-[0.72rem]`;
const CONTROL_BUTTON_LAST_CLASS = `${CONTROL_BUTTON_BASE} ml-[0.15rem] text-[0.62rem]`;
const CONTROLS_CLASS = 'flex items-center gap-[0.3rem] flex-none';
const INSTRUCTIONS_CLASS = 'flex-none m-0 text-[color:var(--am-muted)] font-mono text-[0.55rem] leading-[1.3] [@media(max-width:760px)]:text-[0.5rem]';
const CANVAS_CLASS = 'relative flex-1 min-w-0 min-h-[10rem] overflow-hidden overscroll-contain touch-none cursor-grab select-none active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[color:var(--am-amber)] focus-visible:outline-offset-2 [@media(max-width:760px)]:min-h-0';
const WORLD_CLASS = 'absolute top-0 left-0 w-[960px] [transform-origin:top_left] [will-change:transform]';
const MANAGER_PATH_CLASS = 'fill-none stroke-[color:var(--am-line-strong)] [stroke-width:1.5] [vector-effect:non-scaling-stroke]';
const MANAGER_BODY_CLASS = 'grid gap-[0.15rem] min-w-0';
const MANAGER_TITLE_CLASS = 'text-[color:var(--am-strong)] text-[0.76rem]';
const MANAGER_TEXT_CLASS = 'text-[color:var(--am-secondary)] font-mono text-[0.61rem] leading-[1.4] [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[0.54rem]';
const MANAGER_NOTE_CLASS = 'block mt-[0.12rem] text-[color:var(--am-muted)] font-mono text-[0.55rem] leading-[1.35] [overflow-wrap:anywhere] [@media(max-width:760px)]:text-[0.49rem]';
const ROLE_DETAIL_CLASS = 'text-[color:var(--am-muted)] font-mono text-[0.61rem] leading-[1.25] [overflow-wrap:anywhere]';
const ROLE_CAPTION_CLASS = 'text-[color:var(--am-muted)] font-mono text-[0.52rem] leading-[1.25]';
const ROLE_CONTEXT_CLASS = 'grid gap-[0.2rem] w-full';
const ROLE_BADGES_CLASS = 'flex flex-wrap gap-[0.25rem]';
const ROLE_BADGE_CLASS = 'border border-[color:var(--am-line-strong)] py-[0.12rem] px-[0.28rem] text-[color:var(--am-secondary)] bg-[color:var(--am-panel)] font-mono text-[0.53rem] leading-[1.3] [overflow-wrap:anywhere]';
const ROLE_RECALL_LIST_CLASS = 'flex flex-wrap gap-[0.2rem]';
const LIVE_FLOW_CLASS = 'flex-none max-h-[8.5rem] overflow-auto border-t border-[color:var(--am-line)] py-[0.4rem] px-[0.55rem] [scrollbar-color:var(--am-scroll-thumb)_var(--am-scroll-track)] [scrollbar-width:thin] [@media(max-width:760px)]:max-h-[10rem] [@media(max-width:760px)]:py-[0.35rem] [@media(max-width:760px)]:px-[0.4rem]';
const LIVE_FLOW_HEADING_CLASS = 'm-0 mb-[0.25rem] text-[color:var(--am-secondary)] font-mono font-semibold text-[0.59rem] leading-[normal] tracking-[0.04em] uppercase';
const LIVE_FLOW_LIST_CLASS = 'grid gap-[0.12rem] m-0 p-0 list-none';
const LIVE_FLOW_ROW_CLASS = 'flex justify-between gap-[0.35rem] min-w-0 border-t border-[color:var(--am-line-subtle)] py-[0.22rem] px-[0.1rem] font-mono text-[0.56rem] leading-[1.35] [@media(max-width:760px)]:gap-[0.2rem] [@media(max-width:760px)]:text-[0.48rem]';
const LIVE_FLOW_TEXT_CLASS = 'grid gap-[0.08rem] min-w-0';
const LIVE_FLOW_TIME_CLASS = 'flex-none text-right text-[color:var(--am-muted)] [@media(max-width:760px)]:max-w-[38%] [@media(max-width:760px)]:[overflow-wrap:anywhere]';
const MANAGER_LINKS_CLASS = 'absolute! inset-0 z-0! w-full h-full overflow-visible pointer-events-none';
const SCAFFOLD_CLASS = 'relative grid content-start w-[960px] gap-4 isolate [&>*]:relative [&>*]:z-[1] [@media(max-width:760px)]:gap-[0.85rem]';
const ROLES_GRID_CLASS = 'grid grid-cols-[repeat(5,176px)] items-start gap-[20px] w-[960px]';
const ROLE_SLOT_CLASS = 'min-w-0';
const ROLE_TILE_BASE_CLASS = 'grid content-start justify-items-start gap-[0.4rem] box-border w-full min-h-[6.25rem] m-0 mb-[0.5rem] py-[0.62rem] px-[0.7rem]';
const ROLE_TILE_IDLE_CLASS = `${ROLE_TILE_BASE_CLASS} border border-[color:var(--am-node-line)] bg-[color:var(--am-node-bg)]`;
const ROLE_TILE_ACTIVE_CLASS = `${ROLE_TILE_BASE_CLASS} border-2 border-b-4 border-[color:var(--am-green)] bg-[color:var(--am-activity-bg)]`;
const ROLE_HEADING_CLASS = 'flex items-center gap-2 min-w-0';
const ROLE_ICON_CLASS = 'flex-[0_0_1.35rem] w-[1.35rem] h-[1.35rem] text-[color:var(--am-green)] [stroke-width:1.7] [stroke-linecap:round] [stroke-linejoin:round] [@media(max-width:760px)]:flex-[0_0_1rem] [@media(max-width:760px)]:w-[1rem] [@media(max-width:760px)]:h-[1rem]';
const ROLE_LABEL_CLASS = 'block m-0 text-[color:var(--am-secondary)] text-[0.92rem] leading-[1.15] [overflow-wrap:anywhere]';
const ROLE_OBSERVATION_CLASS = 'grid gap-[0.12rem] w-full border-t border-[color:var(--am-line-subtle)] pt-[0.28rem]';
const ROLE_STATUS_BASE_CLASS = 'font-mono font-semibold text-[0.68rem] leading-[1.15]';
const ROLE_STATUS_DEFAULT_COLOR_CLASS = 'text-[color:var(--am-green)]';
// Terminal outcomes recolour the status text only for a tile that is not currently active.
const ROLE_STATUS_COLOR_CLASS_BY_TERMINAL_STATUS = new Map<string, string>([
  ['failed', 'text-[color:var(--am-rust)]'],
  ['interrupted', 'text-[color:var(--am-amber)]'],
]);
const MANAGER_CLASS = 'flex items-center self-center justify-self-center gap-[0.55rem] w-[min(100%,18rem)] min-w-0 min-h-[3.5rem] py-[0.55rem] px-[0.7rem] border border-[color:var(--am-line-strong)] border-l-[3px] border-l-[color:var(--am-green)] bg-[color:var(--am-panel)]';
const MANAGER_ICON_CLASS = 'flex-[0_0_1.4rem] w-[1.4rem] h-[1.4rem] text-[color:var(--am-green)] [stroke-width:1.7]';

interface Camera {
  x: number;
  y: number;
  scale: number;
}

interface PanGesture {
  pointerId: number;
  pointerX: number;
  pointerY: number;
  x: number;
  y: number;
}

interface ManagerPath {
  role: RoleSlotId;
  d: string;
}

interface ManagerLinks {
  width: number;
  height: number;
  paths: ManagerPath[];
}

export function ExecutionGraph({ execution, graphState, recalls = [] }: {
  execution: ExecutionScaffold;
  graphState: GraphState;
  recalls?: RecallEvent[];
}) {
  const scaffoldRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const panGesture = useRef<PanGesture | null>(null);
  const managerRef = useRef<HTMLElement>(null);
  const roleTileRefs = useRef(new Map<RoleSlotId, HTMLDivElement>());
  const [managerLinks, setManagerLinks] = useState<ManagerLinks | null>(null);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 1 });
  const [now, setNow] = useState(() => Date.now());
  const hasTimedWorkers = execution.roleSlots.some((slot) => slot.activeWorkers.some((worker) => worker.startedAt !== null));
  const roleSignature = execution.roleSlots.map((slot) => `${slot.id}:${slot.workers.map(({ key }) => key).join(',')}:${slot.activeCount}:${slot.latestRun?.status || ''}:${slot.skills.join(',')}`).join('|');
  const managerEdgeSignature = execution.managerEdges.map(({ from, to }) => `${from}:${to}`).join('|');
  const managerSignature = `${execution.projectName || ''}:${execution.managers.map(({ status, model, calls }) =>
    `${status}:${managerModelLabel(model)}:${calls.join(',')}`,
  ).join('|')}`;
  const managerRoleIds = new Set(execution.managerEdges.flatMap(({ to }) => execution.roleSlots
    .filter((slot) => slot.workers.some((worker) => worker.key === to))
    .map((slot) => slot.id)));
  useEffect(() => {
    if (!hasTimedWorkers) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasTimedWorkers]);
  useIsomorphicLayoutEffect(() => {
    const scaffold = scaffoldRef.current;
    if (!scaffold) return undefined;

    const measureLinks = () => {
      const manager = managerRef.current;
      const scaffoldRect = scaffold.getBoundingClientRect();
      const managerRect = manager?.getBoundingClientRect();
      const managerPaths: ManagerPath[] = [];
      if (manager && managerRect) for (const slot of execution.roleSlots) {
        if (!managerRoleIds.has(slot.id)) continue;
        const tile = roleTileRefs.current.get(slot.id);
        if (!tile) continue;
        const tileRect = tile.getBoundingClientRect();
        const startX = (managerRect.left + managerRect.width / 2 - scaffoldRect.left) / camera.scale;
        const startY = (managerRect.bottom - scaffoldRect.top) / camera.scale;
        const endX = (tileRect.left + tileRect.width / 2 - scaffoldRect.left) / camera.scale;
        const endY = (tileRect.top - scaffoldRect.top) / camera.scale;
        if (endY <= startY) continue;
        const curve = Math.min(36, (endY - startY) / 2);
        managerPaths.push({
          role: slot.id,
          d: `M ${startX} ${startY} C ${startX} ${startY + curve}, ${endX} ${endY - curve}, ${endX} ${endY}`,
        });
      }
      setManagerLinks(managerPaths.length ? {
        width: scaffoldRect.width / camera.scale,
        height: scaffoldRect.height / camera.scale,
        paths: managerPaths,
      } : null);
    };

    measureLinks();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measureLinks) : null;
    observer?.observe(scaffold);
    if (managerRef.current) observer?.observe(managerRef.current);
    for (const slot of execution.roleSlots) {
      const tile = roleTileRefs.current.get(slot.id);
      if (tile) observer?.observe(tile);
    }
    window.addEventListener('resize', measureLinks);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureLinks);
    };
  }, [roleSignature, managerEdgeSignature, managerSignature, camera.scale]);

  const zoomTo = (scale: number) => {
    const nextScale = Math.max(MIN_GRAPH_ZOOM, Math.min(MAX_GRAPH_ZOOM, scale));
    setCamera((current) => {
      const bounds = canvasRef.current?.getBoundingClientRect();
      const centerX = bounds ? bounds.width / 2 : 0;
      const centerY = bounds ? bounds.height / 2 : 0;
      const factor = nextScale / current.scale;
      return {
        scale: nextScale,
        x: centerX - (centerX - current.x) * factor,
        y: centerY - (centerY - current.y) * factor,
      };
    });
  };
  const resetView = () => setCamera({ x: 0, y: 0, scale: 1 });
  const fitView = () => {
    const canvas = canvasRef.current;
    const scaffold = scaffoldRef.current;
    if (!canvas || !scaffold || !canvas.offsetWidth || !canvas.offsetHeight
      || !scaffold.offsetWidth || !scaffold.offsetHeight) return;
    const scale = Math.max(MIN_FIT_SCALE, Math.min(
      MAX_GRAPH_ZOOM,
      canvas.offsetWidth / scaffold.offsetWidth,
      canvas.offsetHeight / scaffold.offsetHeight,
    ));
    setCamera({
      x: (canvas.offsetWidth - scaffold.offsetWidth * scale) / 2,
      y: (canvas.offsetHeight - scaffold.offsetHeight * scale) / 2,
      scale,
    });
  };
  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (event.button !== 0 || target.closest?.('button, a, input, select, textarea')) return;
    const pointerId = event.pointerId ?? 1;
    panGesture.current = {
      pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      x: camera.x,
      y: camera.y,
    };
    event.currentTarget.setPointerCapture?.(pointerId);
    event.preventDefault();
  };
  const movePan = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = panGesture.current;
    if (!gesture || gesture.pointerId !== (event.pointerId ?? 1)) return;
    setCamera((current) => ({
      ...current,
      x: gesture.x + event.clientX - gesture.pointerX,
      y: gesture.y + event.clientY - gesture.pointerY,
    }));
  };
  const stopPan = () => { panGesture.current = null; };
  const handleViewportKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '+' || event.key === '=') zoomTo(camera.scale * 1.2);
    else if (event.key === '-' || event.key === '_') zoomTo(camera.scale / 1.2);
    else if (event.key === '0' || event.key === 'Home') resetView();
    else if (event.key.startsWith('Arrow')) {
      const direction = ARROW_PAN_STEPS[event.key];
      if (direction) setCamera((current) => ({
        ...current,
        x: current.x + direction[0] * 48,
        y: current.y + direction[1] * 48,
      }));
    } else return;
    event.preventDefault();
  };

  return <>
    <div className={CONTROLS_CLASS} role="group" aria-label="Execution graph controls">
      <button type="button" className={CONTROL_BUTTON_CLASS} aria-label="Zoom in" onClick={() => zoomTo(camera.scale * 1.2)}>+</button>
      <button type="button" className={CONTROL_BUTTON_CLASS} aria-label="Zoom out" onClick={() => zoomTo(camera.scale / 1.2)}>−</button>
      <button type="button" className={CONTROL_BUTTON_CLASS} aria-label="Fit graph" onClick={fitView}>Fit graph</button>
      <button type="button" className={CONTROL_BUTTON_LAST_CLASS} aria-label="Reset graph view" onClick={resetView}>Reset view</button>
    </div>
    <p className={INSTRUCTIONS_CLASS} id="agent-graph-instructions">Drag to pan · +/− to zoom · Fit graph to inspect all roles · 0 to reset · arrow keys to pan</p>
    <div
      className={CANVAS_CLASS}
      role="region"
      aria-label="Live execution graph"
      aria-describedby="agent-graph-instructions"
      tabIndex={0}
      ref={canvasRef}
      onPointerDown={startPan}
      onPointerMove={movePan}
      onPointerUp={stopPan}
      onPointerCancel={stopPan}
      onLostPointerCapture={stopPan}
      onKeyDown={handleViewportKeyDown}
    >
      <div
        className={WORLD_CLASS}
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}
      >
        <div className={SCAFFOLD_CLASS} ref={scaffoldRef}>
          {(managerLinks?.paths.length ?? 0) > 0 && <svg
            className={MANAGER_LINKS_CLASS}
            viewBox={`0 0 ${managerLinks?.width} ${managerLinks?.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {managerLinks?.paths.map((link) => <path className={MANAGER_PATH_CLASS} key={link.role} data-role={link.role} d={link.d} />)}
          </svg>}
          <ExecutionManager
            managers={execution.managers}
            projectName={execution.projectName}
            managerRef={managerRef}
          />
          <div className={ROLES_GRID_CLASS}>
            {execution.roleSlots.map((slot) => {
              const RoleIcon = ROLE_ICON_COMPONENTS[slot.icon] || ROLE_ICON_COMPONENTS.generic;
              const terminalStatus = slot.latestRun?.status;
              const resultLabel = terminalStatus === 'succeeded'
                ? '✓ Succeeded'
                : terminalStatus ? `${terminalStatus[0].toUpperCase()}${terminalStatus.slice(1)}` : 'Inactive';
              const detail = slot.active
                ? (slot.longestStartedAt === null ? null : formatExecutionDuration(now - slot.longestStartedAt))
                : slot.latestRun ? formatExecutionDuration(slot.latestRun.durationMs) : null;
              const roleStatus = slot.active ? `${slot.activeCount} active` : resultLabel;
              const durationLabel = slot.active ? 'Elapsed' : 'Duration';
              const durationText = detail ? `${durationLabel} · ${detail}` : null;
              const roleStatusColorClass = !slot.active && terminalStatus
                ? ROLE_STATUS_COLOR_CLASS_BY_TERMINAL_STATUS.get(terminalStatus) ?? ROLE_STATUS_DEFAULT_COLOR_CLASS
                : ROLE_STATUS_DEFAULT_COLOR_CLASS;
              const roleRecalls = recalls.filter((recall) => recall.workerRole === slot.label);
              return <section className={ROLE_SLOT_CLASS} aria-label={`${slot.label} role slot`} key={slot.id}>
                <div
                  className={slot.active ? ROLE_TILE_ACTIVE_CLASS : ROLE_TILE_IDLE_CLASS}
                  role="group"
                  aria-label={`${slot.label} role · ${slot.active ? `${slot.activeCount} active` : terminalStatus || 'inactive'}`}
                  aria-description={durationText ? `Status or outcome: ${roleStatus} · ${durationText}` : `Status or outcome: ${roleStatus}`}
                  ref={(element) => {
                    if (element) roleTileRefs.current.set(slot.id, element);
                    else roleTileRefs.current.delete(slot.id);
                  }}>
                  <div className={ROLE_HEADING_CLASS}>
                    <RoleIcon className={ROLE_ICON_CLASS} aria-hidden="true" focusable="false" />
                    <strong className={ROLE_LABEL_CLASS}>{slot.label}</strong>
                  </div>
                  <div className={ROLE_OBSERVATION_CLASS}>
                    <span className={ROLE_CAPTION_CLASS}>Status / outcome</span>
                    <strong className={`${ROLE_STATUS_BASE_CLASS} ${roleStatusColorClass}`}>{roleStatus}</strong>
                  </div>
                  {durationText && <small className={ROLE_DETAIL_CLASS}>{durationText}</small>}
                  {slot.skills.length > 0 && <div className={ROLE_CONTEXT_CLASS}>
                    <span className={ROLE_CAPTION_CLASS}>Observed skills</span>
                    <div className={ROLE_BADGES_CLASS} aria-label={`${slot.label} observed skills`}>
                      {slot.skills.map((skill) => <span className={ROLE_BADGE_CLASS} key={skill}>{skill}</span>)}
                    </div>
                  </div>}
                  {roleRecalls.length > 0 && <div className={ROLE_CONTEXT_CLASS}>
                    <span className={ROLE_CAPTION_CLASS}>Independent recall · role only</span>
                    <div className={ROLE_RECALL_LIST_CLASS}>
                      {roleRecalls.map((recall, index) => <span className={ROLE_BADGE_CLASS} key={`${recall.trigger || 'unknown'}-${index}`}>
                        {recall.trigger || 'Trigger not reported'}
                      </span>)}
                    </div>
                  </div>}
                </div>
              </section>;
            })}
          </div>
        </div>
      </div>
    </div>
    {graphState === 'unavailable' && <p className={WIDGET_STATE_CLASS} role="status">Current subagent state could not be observed.</p>}
    {graphState === 'loading' && <p className={WIDGET_STATE_CLASS} role="status">Loading current subagent state…</p>}
    {graphState === 'empty' && <p className={WIDGET_STATE_CLASS} role="status">No active subagents reported.</p>}
  </>;
}

export function ExecutionActivityFlow({ events, state }: {
  events: OperationalEvent[] | null | undefined;
  state: GraphState;
}) {
  const rows = (events || []).slice(-8);
  return <section className={LIVE_FLOW_CLASS} aria-label="Live activity flow">
    <h3 className={LIVE_FLOW_HEADING_CLASS}>Live activity flow</h3>
    {state === 'loading' ? <p className={WIDGET_STATE_CLASS} role="status">Loading observed activity…</p>
      : state === 'unavailable' ? <p className={WIDGET_STATE_CLASS} role="status">Activity flow unavailable.</p>
        : !rows.length ? <p className={WIDGET_STATE_CLASS} role="status">No safe live activity observed.</p>
          : <ol className={LIVE_FLOW_LIST_CLASS}>{rows.map((event, index) => <li className={LIVE_FLOW_ROW_CLASS} key={`${event.ts}:${event.type}:${event.role}:${index}`}>
            <span className={LIVE_FLOW_TEXT_CLASS}><strong className="text-[color:var(--am-text)] font-medium [overflow-wrap:anywhere]">{operationalEventLabel(event)}</strong><small className="text-[color:var(--am-secondary)] [overflow-wrap:anywhere]">{event.status}</small></span><time className={LIVE_FLOW_TIME_CLASS}>{timestamp(event.ts)}</time>
          </li>)}</ol>}
  </section>;
}

interface ExecutionManagerProps {
  managers: ProjectedManager[];
  projectName?: unknown;
  managerRef?: Ref<HTMLElement>;
}

export function ExecutionManager({ managers, projectName, managerRef }: ExecutionManagerProps) {
  return <article className={MANAGER_CLASS} ref={managerRef}>
    <Sprout className={MANAGER_ICON_CLASS} aria-hidden="true" focusable="false" />
    <div className={MANAGER_BODY_CLASS}>
      <strong className={MANAGER_TITLE_CLASS}>Manager</strong>
      <span className={MANAGER_TEXT_CLASS}>Project · {safeProjectLabel(projectName) || 'Project not observed'}</span>
      {(managers || []).length
        ? managers.map((manager, index) => <span className={MANAGER_TEXT_CLASS} key={`${index}-${manager.status}`}>
          Observed parent · {manager.status} · {manager.calls.length ? `Calling ${manager.calls.join(', ')}` : 'No worker calls observed'}
          <small className={MANAGER_NOTE_CLASS}>Model · {managerModelLabel(manager.model)}</small>
        </span>)
        : <span className={MANAGER_TEXT_CLASS}>Manager model not observed</span>}
    </div>
  </article>;
}
