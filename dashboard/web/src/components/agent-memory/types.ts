export interface SessionRun {
  sessionID: string;
  parentSessionID?: string;
  status: string;
  agent?: string;
  start: number;
  end?: number | null;
}

export interface MemoryNode {
  id: string;
  scope?: string;
  type?: string;
  intent?: string;
  summary?: string;
  ts?: number;
  tags?: string[];
}

export interface MemoryEdge {
  from?: string;
  to?: string;
  scope?: string;
}

export interface MemoryGraphPayload {
  nodes?: MemoryNode[];
  edges?: MemoryEdge[];
  error?: string;
}

export interface InjectionRow {
  sessionID: string;
  id?: string;
  ts?: number | string;
  reason?: unknown;
  memories?: MemoryNode[];
}

export interface InjectionsPayload {
  injections?: InjectionRow[];
  error?: string;
}

export interface RecallInput {
  workerRole?: unknown;
  event?: unknown;
  selected?: unknown;
  injected?: unknown;
  discarded?: unknown;
}

export interface RecallsPayload {
  recalls?: RecallInput[];
  error?: string;
}

export interface RecallCounts {
  selected?: number;
  injected?: number;
  discarded?: number;
}

export interface RecallEvent extends RecallCounts {
  workerRole: string | null;
  trigger: string | null;
}

export interface ObservedEvent {
  ts: number;
  type: string;
  role?: string;
  status?: string;
  tool?: string;
  skill?: string;
  ok?: boolean;
}

export interface SessionActivityEvent extends ObservedEvent {
  sessionID: string;
}

export interface TerminalRunTimes {
  status?: unknown;
  end?: unknown;
  endedAt?: unknown;
  updatedAt?: unknown;
  terminalTimestampInvalid?: unknown;
}

export interface ExecutionWorkerInput extends TerminalRunTimes {
  key?: string;
  agent?: string;
  status?: string;
  startedAt?: unknown;
  durationMs?: unknown;
  activity?: ObservedEvent[];
}

export interface ManagerModelRecord {
  id?: unknown;
  providerID?: unknown;
  variant?: unknown;
}

export interface ManagerInput {
  key?: string;
  status?: string;
  model?: ManagerModelRecord | string | null;
}

export interface ManagerEdge {
  from?: string;
  to?: string;
}

export interface ExecutionPayload {
  available?: boolean;
  workers: ExecutionWorkerInput[];
  managers: ManagerInput[];
  managerEdges: ManagerEdge[];
  recentRuns?: ExecutionWorkerInput[];
  projectName?: unknown;
  flow?: ObservedEvent[];
  logs?: ObservedEvent[];
}

export type RoleSlotId = 'code' | 'debug' | 'research' | 'specs' | 'verify';

export interface RoleSlot {
  id: RoleSlotId;
  label: string;
  icon: string;
}

export type GraphState = 'loading' | 'unavailable' | 'active' | 'empty';

export type RecallState = 'loading' | 'unavailable' | 'ready';

export interface OperationalEvent {
  ts: number;
  type: string;
  role: string;
  status: string;
}

export interface WorkerInteraction {
  type: string;
  ts: number;
  status: string;
  tool?: string;
  skill?: string;
  ok?: boolean;
}

export interface SessionInteraction extends WorkerInteraction {
  sessionID: string;
  agent: string;
}

export interface ExecutionNode {
  key: string;
  role: string;
  slot: RoleSlotId | null;
  icon: string;
  status: string | null;
  recent: boolean;
  startedAt: number | null;
  endedAt: number | null;
  updatedAt: number | null;
  durationMs: number | null;
  activity: { ts: number } | null;
  skills: string[];
  highlighted: boolean;
}

export interface SafeManagerModel {
  id?: string;
  providerID?: string;
  variant?: string;
}

export interface ProjectedManager {
  key: string;
  status: string;
  model: SafeManagerModel | null;
  calls: string[];
}

export interface RoleSlotProjection extends RoleSlot {
  workers: ExecutionNode[];
  activeWorkers: ExecutionNode[];
  activeCount: number;
  longestStartedAt: number | null;
  latestRun: ExecutionNode | null;
  active: boolean;
  skills: string[];
}

export interface ExecutionGraphProjection {
  workers: ExecutionNode[];
  managers: ProjectedManager[];
  managerEdges: { from: string; to: string }[];
  edges: never[];
  roleSlots: RoleSlotProjection[];
  otherWorkers: never[];
}

export interface ExecutionScaffold extends ExecutionGraphProjection {
  state: GraphState;
  projectName: string | null;
  flow: OperationalEvent[];
  logs: OperationalEvent[];
}

export interface MemoryNodeMapNode {
  kind: 'memory';
  key: string;
  node: MemoryNode;
  injected: boolean;
}

export interface SessionMapNode {
  kind: 'session';
  key: string;
  run: SessionRun;
}

export type AgentMapNode = SessionMapNode | MemoryNodeMapNode;

export interface AgentMemoryMap {
  nodes: AgentMapNode[];
  observedSessionCount: number;
  displayedSessionCount: number;
  recentRuns: SessionRun[];
  sessionLinks: { from: string; to: string }[];
  injectionLinks: { from: string; to: string }[];
  memoryEdges: MemoryEdge[];
}

export interface ObserveBaseline {
  queryKey: string;
  signature: string;
}

export interface WorkerSignature {
  key: string;
  event: { ts: number; type?: string; tool?: string; ok?: boolean };
}

export interface ObserveResult {
  baseline: ObserveBaseline | null;
  sessionKeys: string[];
  workerKeys: string[];
}

export interface InjectionDetail {
  key: string;
  id: string;
  scope: 'global' | 'project';
  intent: string;
  summary: string;
  reason: string | null;
}
