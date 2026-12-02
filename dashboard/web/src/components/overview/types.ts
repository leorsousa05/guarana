import type { QualifiedMemoryEdge, QualifiedMemoryNode } from '../../lib/memoryBubbleLayout.ts';

export type Poll<T> = { data?: T | null; error?: string | null } | null | undefined;

export interface TelemetryRun { sessionID?: string; parentSessionID?: string; status?: string; start?: number; end?: number }
export interface TelemetrySummary { runs?: TelemetryRun[] }
export interface AdvisorEntry { parentSessionID?: string; status: string }
export interface AdvisorHistoryData { history?: AdvisorEntry[]; error?: string }
export interface LearningReviewRow { ts: number; status: string; providerID?: string; modelID?: string; tokens: number; cost: number }
export interface LearningReviewData { history?: LearningReviewRow[]; error?: string }
export interface InjectedMemory { id?: string; scope: string; type: string; intent?: string }
export interface InjectionEntry { sessionID?: string; ts?: number; reason?: string; memories?: InjectedMemory[] }
export interface InjectionsData { injections?: InjectionEntry[]; error?: string }
export interface GraphNode { id: string; scope: string; type: string; status?: string; intent?: string; memoryId?: string; summary?: string }
export interface GraphEdge { from: string; to: string; rel: string; scope: string }
export interface GraphData { nodes?: GraphNode[]; edges?: GraphEdge[]; error?: string }
export interface Worker { key: string; agent: string; status: string }
export interface WorkersData { available?: boolean; runningCount?: number; workers?: Worker[]; error?: string }
export interface Workflow { state?: string; activeTask?: string | null; goal?: string | null }
export interface ProjectState { projectState?: string | null }

export interface GraphModel {
  nodes: MemoryView[];
  edges: MemoryEdgeView[];
  injected: Set<string>;
}

export type MemoryView = QualifiedMemoryNode<GraphNode>;
export type MemoryEdgeView = QualifiedMemoryEdge<GraphEdge>;
