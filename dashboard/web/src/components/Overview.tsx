import { useEffect, useMemo, useState } from 'react';
import { usePoll } from '../hooks/usePoll.ts';
import { ContextStrip } from './overview/ContextStrip.tsx';
import { InjectionPanel } from './overview/InjectionPanel.tsx';
import { InnerLoop } from './overview/InnerLoop.tsx';
import { ReadOnlyMemoryGraph } from './overview/ReadOnlyMemoryGraph.tsx';
import { AdvisorPanel, LearningReviewHistory, WorkersPanel } from './overview/StatePanels.tsx';
import { overviewGraphModel } from './overview/graphModel.ts';
import { defaultOverviewSelection, overviewSelectionEpoch, resolveOverviewSelection, selectOverviewMemory, type OverviewSelection } from './overview/selection.ts';
import { activeRootFromTelemetry, latestAdvisorForRoot, latestInjectionForRoot } from './overview/telemetry.ts';
import type { AdvisorHistoryData, GraphData, GraphModel, InjectedMemory, InjectionsData, LearningReviewData, Poll, ProjectState, TelemetrySummary, WorkersData, Workflow } from './overview/types.ts';
export { activeRootFromTelemetry, latestAdvisorForRoot, latestInjectionForRoot } from './overview/telemetry.ts';
export { projectOverviewWorkers } from './overview/workers.ts';
export { overviewGraphModel } from './overview/graphModel.ts';
export { defaultOverviewSelection, overviewSelectionEpoch, resolveOverviewSelection, selectOverviewMemory } from './overview/selection.ts';
export type { OverviewSelection } from './overview/selection.ts';

const EMPTY_MEMORIES: InjectedMemory[] = [];

export const OVERVIEW_GRAPH_ENDPOINTS = {
  project: '/api/memory/graph?scope=project',
  global: '/api/memory/graph?scope=global',
};

const MEMORY_SCOPES = ['project', 'global'];

// `ov` is kept as a hook only; tailwind.css `main.app-main:has(#overview-root)` still drops the mobile bottom padding.
const ROOT_CLASS = 'ov grid grid-rows-[auto_auto_minmax(0,1fr)] gap-[0.55rem] h-[calc(100dvh_-_210px)] min-h-0 overflow-hidden [@media(max-width:840px)]:h-[calc(100dvh_-_280px)] [@media(max-width:420px)]:gap-[0.35rem] motion-reduce:[&_*]:[scroll-behavior:auto] motion-reduce:[&_*]:[transition-duration:0.01ms]! motion-reduce:[&_*]:[animation-duration:0.01ms]!';
const WORKBENCH_CLASS = 'grid grid-cols-[minmax(14rem,0.78fr)_minmax(0,1.22fr)] gap-[clamp(0.7rem,2vw,1.4rem)] min-h-0 overflow-hidden [@media(max-width:840px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:840px)]:grid-rows-[minmax(0,0.9fr)_minmax(0,1.1fr)] [@media(max-width:840px)]:gap-[0.35rem]';
const OPERATIONS_CLASS = 'grid grid-rows-[minmax(0,1.35fr)_repeat(3,minmax(4.5rem,0.65fr))] gap-[0.55rem] min-w-0 min-h-0 [@media(max-width:840px)]:grid-cols-[repeat(2,minmax(0,1fr))] [@media(max-width:840px)]:grid-rows-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] [@media(max-width:840px)]:gap-[0.2rem_0.75rem]';
const GRAPHS_CLASS = 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-[clamp(0.4rem,1vw,0.8rem)] min-w-0 min-h-0 overflow-hidden';

export interface OverviewContentProps {
  summary?: TelemetrySummary | null; summaryError?: unknown; summaryLoading?: boolean; workflow?: Workflow | null; workflowLoading?: boolean;
  workflowError?: unknown; state?: ProjectState | null; workers?: Poll<WorkersData>; advisorHistory?: Poll<AdvisorHistoryData>;
  learningReviewHistory?: Poll<LearningReviewData>; injections?: Poll<InjectionsData>; projectGraph?: Poll<GraphData>; globalGraph?: Poll<GraphData>;
}

export function OverviewContent({ summary, summaryError, summaryLoading, workflow, workflowLoading, workflowError, state, workers, advisorHistory, learningReviewHistory, injections, projectGraph, globalGraph }: OverviewContentProps) {
  const root = activeRootFromTelemetry(summary);
  const injection = !injections?.error && !injections?.data?.error
    ? latestInjectionForRoot(injections?.data?.injections, root)
    : null;
  const injectedMemories = injection?.memories || EMPTY_MEMORIES;
  const graphStates: Record<string, Poll<GraphData>> = { project: projectGraph, global: globalGraph };
  const models: Record<string, GraphModel> = {
    project: useMemo(() => overviewGraphModel(projectGraph?.data || {}, 'project', injectedMemories), [projectGraph?.data, injectedMemories]),
    global: useMemo(() => overviewGraphModel(globalGraph?.data || {}, 'global', injectedMemories), [globalGraph?.data, injectedMemories]),
  };
  const epochs: Record<string, string> = {
    project: overviewSelectionEpoch(root, injection, 'project'),
    global: overviewSelectionEpoch(root, injection, 'global'),
  };
  const [selections, setSelections] = useState<Record<string, OverviewSelection | null>>({ project: null, global: null });
  const selectedIds = Object.fromEntries(MEMORY_SCOPES.map((scope) => [scope,
    resolveOverviewSelection(models[scope], selections[scope], epochs[scope])]));
  const onSelect = (scope: string, id: string) => {
    if (!MEMORY_SCOPES.includes(scope) || !models[scope].nodes.some((node) => node.id === id)) return;
    setSelections((current) => ({ ...current, [scope]: selectOverviewMemory(epochs[scope], id) }));
  };

  useEffect(() => {
    setSelections((current) => {
      let changed = false;
      const next = { ...current };
      for (const scope of MEMORY_SCOPES) {
        if (current[scope]?.epoch !== epochs[scope] || current[scope]?.id !== selectedIds[scope]) {
          next[scope] = selectOverviewMemory(epochs[scope], selectedIds[scope]);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [epochs.project, epochs.global, selectedIds.project, selectedIds.global]);

  return (
    <div className={ROOT_CLASS} id="overview-root" aria-label="Overview">
      <ContextStrip workflow={workflow} workflowLoading={workflowLoading} workflowError={workflowError} state={state} />
      <InnerLoop />
      <div className={WORKBENCH_CLASS}>
        <div className={OPERATIONS_CLASS}>
          <WorkersPanel state={workers} />
          <AdvisorPanel summary={summary} summaryError={summaryError} summaryLoading={summaryLoading} history={advisorHistory} />
          <LearningReviewHistory state={learningReviewHistory} />
          <InjectionPanel state={injections} summary={summary} summaryError={summaryError} injection={injection}
            graphStates={graphStates} models={models} selectedIds={selectedIds} onSelect={onSelect} />
        </div>
        <div className={GRAPHS_CLASS} role="group" aria-label="Scoped memory knowledge maps">
          <ReadOnlyMemoryGraph scope="project" title="Project knowledge" graphState={projectGraph} model={models.project}
            selectedId={selectedIds.project} onSelect={(id) => onSelect('project', id)} />
          <ReadOnlyMemoryGraph scope="global" title="User preferences" graphState={globalGraph} model={models.global}
            selectedId={selectedIds.global} onSelect={(id) => onSelect('global', id)} />
        </div>
      </div>
    </div>
  );
}

export function Overview({ summary, summaryError, summaryLoading, state, workflow, workflowError, workflowLoading }: Omit<OverviewContentProps, 'workers' | 'advisorHistory' | 'learningReviewHistory' | 'injections' | 'projectGraph' | 'globalGraph'>) {
  const workers = usePoll<WorkersData>('/api/opencode/active-subagents', 5000);
  const advisorHistory = usePoll<AdvisorHistoryData>('/api/telemetry/advisor-history?limit=40', 5000);
  const learningReviewHistory = usePoll<LearningReviewData>('/api/telemetry/learning-review-history?limit=25', 5000);
  const injections = usePoll<InjectionsData>('/api/memory/injections?limit=40', 5000);
  const projectGraph = usePoll<GraphData>(OVERVIEW_GRAPH_ENDPOINTS.project, 15000);
  const globalGraph = usePoll<GraphData>(OVERVIEW_GRAPH_ENDPOINTS.global, 15000);
  return <OverviewContent {...{ summary, summaryError, summaryLoading, state, workflow, workflowError, workflowLoading, workers, advisorHistory, learningReviewHistory, injections, projectGraph, globalGraph }} />;
}
