import { ACTIVE_STATUSES } from './constants.ts';
import type { Poll, Worker, WorkersData } from './types.ts';

const SAFE_WORKER_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_AGENT = /^[A-Za-z0-9_-]{1,48}$/;
const SECRET_LIKE = /sk-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]+|api[_-]?key|token|password|secret|bearer/i;

export function projectOverviewWorkers(state: Poll<WorkersData>): Worker[] {
  const data = state?.data;
  if (state?.error || data?.available !== true || !Array.isArray(data.workers)) return [];
  return data.workers.flatMap((worker) => {
    if (typeof worker?.key !== 'string' || !SAFE_WORKER_KEY.test(worker.key) || !ACTIVE_STATUSES.has(worker.status)
      || typeof worker.agent !== 'string' || !SAFE_AGENT.test(worker.agent) || SECRET_LIKE.test(worker.agent)) return [];
    return [{ key: worker.key, agent: worker.agent, status: worker.status }];
  });
}
