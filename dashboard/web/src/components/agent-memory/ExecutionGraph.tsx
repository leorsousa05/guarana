import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, Ref } from 'react';
import { ROLE_ICON_COMPONENTS } from './icons.tsx';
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
    <div className="agent-graph-controls" role="group" aria-label="Execution graph controls">
      <button type="button" aria-label="Zoom in" onClick={() => zoomTo(camera.scale * 1.2)}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => zoomTo(camera.scale / 1.2)}>−</button>
      <button type="button" aria-label="Fit graph" onClick={fitView}>Fit graph</button>
      <button type="button" aria-label="Reset graph view" onClick={resetView}>Reset view</button>
    </div>
    <p className="agent-graph-instructions" id="agent-graph-instructions">Drag to pan · +/− to zoom · Fit graph to inspect all roles · 0 to reset · arrow keys to pan</p>
    <div
      className="agent-execution-canvas"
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
        className="agent-execution-world"
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}
      >
        <div className="agent-execution-scaffold" ref={scaffoldRef}>
          {(managerLinks?.paths.length ?? 0) > 0 && <svg
            className="agent-manager-links"
            viewBox={`0 0 ${managerLinks?.width} ${managerLinks?.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {managerLinks?.paths.map((link) => <path key={link.role} data-role={link.role} d={link.d} />)}
          </svg>}
          <ExecutionManager
            managers={execution.managers}
            projectName={execution.projectName}
            managerRef={managerRef}
          />
          <div className="agent-execution-roles">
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
              const terminalClass = !slot.active && terminalStatus ? ` is-${terminalStatus}` : '';
              const roleRecalls = recalls.filter((recall) => recall.workerRole === slot.label);
              return <section className="agent-role-slot" aria-label={`${slot.label} role slot`} key={slot.id}>
                <div
                  className={`agent-role-slot-tile${slot.active ? ' is-active' : ''}${terminalClass}`}
                  role="group"
                  aria-label={`${slot.label} role · ${slot.active ? `${slot.activeCount} active` : terminalStatus || 'inactive'}`}
                  aria-description={durationText ? `Status or outcome: ${roleStatus} · ${durationText}` : `Status or outcome: ${roleStatus}`}
                  ref={(element) => {
                    if (element) roleTileRefs.current.set(slot.id, element);
                    else roleTileRefs.current.delete(slot.id);
                  }}>
                  <div className="agent-role-slot-heading">
                    <RoleIcon className={`agent-role-icon agent-role-icon--${slot.icon}`} aria-hidden="true" focusable="false" />
                    <strong className="agent-role-slot-label">{slot.label}</strong>
                  </div>
                  <div className="agent-role-observation">
                    <span>Status / outcome</span>
                    <strong className="agent-role-slot-status">{roleStatus}</strong>
                  </div>
                  {durationText && <small className="agent-role-slot-detail">{durationText}</small>}
                  {slot.skills.length > 0 && <div className="agent-role-context">
                    <span>Observed skills</span>
                    <div className="agent-role-skill-badges" aria-label={`${slot.label} observed skills`}>
                      {slot.skills.map((skill) => <span className="agent-role-skill-badge" key={skill}>{skill}</span>)}
                    </div>
                  </div>}
                  {roleRecalls.length > 0 && <div className="agent-role-context">
                    <span>Independent recall · role only</span>
                    <div className="agent-role-recall-list">
                      {roleRecalls.map((recall, index) => <span className="agent-role-recall-badge" key={`${recall.trigger || 'unknown'}-${index}`}>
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
    {graphState === 'unavailable' && <p className="agent-widget-state" role="status">Current subagent state could not be observed.</p>}
    {graphState === 'loading' && <p className="agent-widget-state" role="status">Loading current subagent state…</p>}
    {graphState === 'empty' && <p className="agent-widget-state" role="status">No active subagents reported.</p>}
  </>;
}

export function ExecutionActivityFlow({ events, state }: {
  events: OperationalEvent[] | null | undefined;
  state: GraphState;
}) {
  const rows = (events || []).slice(-8);
  return <section className="agent-live-flow" aria-label="Live activity flow">
    <h3>Live activity flow</h3>
    {state === 'loading' ? <p className="agent-widget-state" role="status">Loading observed activity…</p>
      : state === 'unavailable' ? <p className="agent-widget-state" role="status">Activity flow unavailable.</p>
        : !rows.length ? <p className="agent-widget-state" role="status">No safe live activity observed.</p>
          : <ol>{rows.map((event, index) => <li key={`${event.ts}:${event.type}:${event.role}:${index}`}>
            <span><strong>{operationalEventLabel(event)}</strong><small>{event.status}</small></span><time>{timestamp(event.ts)}</time>
          </li>)}</ol>}
  </section>;
}

interface ExecutionManagerProps {
  managers: ProjectedManager[];
  projectName?: unknown;
  managerRef?: Ref<HTMLElement>;
}

export function ExecutionManager({ managers, projectName, managerRef }: ExecutionManagerProps) {
  return <article className="agent-graph-manager" ref={managerRef}>
    <Sprout className="agent-manager-icon" aria-hidden="true" focusable="false" />
    <div>
      <strong>Manager</strong>
      <span>Project · {safeProjectLabel(projectName) || 'Project not observed'}</span>
      {(managers || []).length
        ? managers.map((manager, index) => <span key={`${index}-${manager.status}`}>
          Observed parent · {manager.status} · {manager.calls.length ? `Calling ${manager.calls.join(', ')}` : 'No worker calls observed'}
          <small>Model · {managerModelLabel(manager.model)}</small>
        </span>)
        : <span>Manager model not observed</span>}
    </div>
  </article>;
}
