export interface TelemetryRun {
  sessionID: string;
  parentSessionID?: string | null;
  status: string;
  start?: number | null;
  end?: number | null;
  statusTs?: number | null;
  durationMs?: number | null;
  agent?: string | null;
  toolCalls?: number | null;
  tokens?: number | null;
  errors?: number | null;
}

export interface TelemetrySummary {
  runs?: TelemetryRun[];
}

export interface TelemetryEvent {
  ts?: number | null;
  type: string;
  sessionID?: string;
  status?: string;
  tool?: string | null;
  ok?: boolean;
}

export interface EventsPayload {
  events?: TelemetryEvent[];
}

export interface AdvisorEntry {
  sessionID?: string;
  parentSessionID?: string;
  reason?: string;
  status?: string;
  providerID?: string;
  modelID?: string;
  variant?: string;
  ts?: number;
}

export interface AdvisorHistoryPayload {
  history?: AdvisorEntry[];
}

export interface AdvisorConfig {
  provider?: string | null;
  model?: string | null;
  variant?: string | null;
}

export interface ModelsPayload {
  effective?: { advisor?: AdvisorConfig };
}

export interface WorkflowInput {
  state?: string;
}

/** Raw worker row as received from the API; every field is untrusted until sanitised. */
export interface OpenCodeWorkerRow {
  key?: unknown;
  agent?: unknown;
  status?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  activity?: unknown;
}

export interface OpenCodePayload {
  available?: boolean;
  runningCount?: number;
  workers?: OpenCodeWorkerRow[];
}

export interface WorkerActivity {
  ts: number;
  type: string;
  status: string;
  tool?: string | null;
  ok?: boolean;
}

export interface OpenCodeWorker {
  key: string;
  agent: string;
  status: string;
  createdAt: number | null;
  updatedAt: number | null;
  activity: WorkerActivity[];
}

export interface SessionNode {
  run: TelemetryRun;
  children: SessionNode[];
}
