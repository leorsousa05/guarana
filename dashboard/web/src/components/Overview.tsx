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
    <div className="ov" aria-label="Overview">
      <ContextStrip workflow={workflow} workflowLoading={workflowLoading} workflowError={workflowError} state={state} />
      <InnerLoop />
      <div className="ov-workbench">
        <div className="ov-operations">
          <WorkersPanel state={workers} />
          <AdvisorPanel summary={summary} summaryError={summaryError} summaryLoading={summaryLoading} history={advisorHistory} />
          <LearningReviewHistory state={learningReviewHistory} />
          <InjectionPanel state={injections} summary={summary} summaryError={summaryError} injection={injection}
            graphStates={graphStates} models={models} selectedIds={selectedIds} onSelect={onSelect} />
        </div>
        <div className="ov-graphs" role="group" aria-label="Scoped memory knowledge maps">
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
