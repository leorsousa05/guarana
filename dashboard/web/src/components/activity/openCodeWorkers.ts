import { EVENT_LABELS, RUNNING_STATUSES } from './constants.ts';
import { safeAgentLabel, safeToolName } from './privacy.ts';
import type { OpenCodeWorker, OpenCodeWorkerRow, TelemetryEvent, WorkerActivity } from './types.ts';

const WORKER_SELECTION_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WORKER_ACTIVITY_STATUSES = new Set(['busy', 'running', 'idle', 'retry', 'error', 'completed', 'dispatched', 'ok', 'observed']);
const MAX_WORKER_ROWS = 100;
const MAX_WORKER_ACTIVITY = 20;

function safeWorkerTimestamp(value: unknown): number | null {
  return Number.isFinite(value) && Number.isFinite(new Date(value as number).getTime()) ? value as number : null;
}

function safeWorkerActivity(events: unknown): WorkerActivity[] {
  return (Array.isArray(events) ? events as TelemetryEvent[] : [])
    .filter((event) => event && typeof event === 'object' && !Array.isArray(event)
      && EVENT_LABELS[event.type] && safeWorkerTimestamp(event.ts) !== null)
    .map((event) => ({
      ts: event.ts as number,
      type: event.type,
      status: WORKER_ACTIVITY_STATUSES.has(event.status as string) ? event.status as string : 'observed',
      ...(event.type === 'tool' && safeToolName(event.tool) ? { tool: safeToolName(event.tool) } : {}),
      ...(typeof event.ok === 'boolean' ? { ok: event.ok } : {}),
    }))
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_WORKER_ACTIVITY);
}

function safeOpenCodeWorker(worker: OpenCodeWorkerRow | null | undefined): OpenCodeWorker | null {
  if (!worker || typeof worker !== 'object' || Array.isArray(worker)
    || typeof worker.key !== 'string' || !WORKER_SELECTION_KEY.test(worker.key)) return null;
  const agent = safeAgentLabel(worker.agent);
  if (!agent || !RUNNING_STATUSES.has(worker.status as string)) return null;
  return {
    key: worker.key,
    agent,
    status: worker.status as string,
    createdAt: safeWorkerTimestamp(worker.createdAt),
    updatedAt: safeWorkerTimestamp(worker.updatedAt),
    activity: safeWorkerActivity(worker.activity),
  };
}

/** Sanitises the raw OpenCode worker list: caps the row count and keeps the first valid row per key. */
export function collectOpenCodeWorkers(workers: unknown): OpenCodeWorker[] {
  const rows: OpenCodeWorkerRow[] = Array.isArray(workers) ? (workers as OpenCodeWorkerRow[]).slice(0, MAX_WORKER_ROWS) : [];
  const collected: OpenCodeWorker[] = [];
  const seenKeys = new Set<string>();
  for (const row of rows) {
    const worker = safeOpenCodeWorker(row);
    if (worker && !seenKeys.has(worker.key)) {
      seenKeys.add(worker.key);
      collected.push(worker);
    }
  }
  return collected;
}
