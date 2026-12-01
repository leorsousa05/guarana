import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ProjectIdContext, projectApiUrl } from '../lib/projectApi.ts';

export type PollTask = () => Promise<void>;

export interface SingleFlightRunner {
  setTask(nextTask: PollTask | null): void;
  run(manual?: boolean): Promise<void>;
}

export const PollIntervalContext = createContext<number>(5000);

export function pollIntervalFor(intervalMs: number, liveIntervalMs: number): number {
  return intervalMs === 5000 ? liveIntervalMs : intervalMs;
}

export function createSingleFlightRunner(): SingleFlightRunner {
  let active = false;
  let queued = false;
  let task: PollTask | null = null;

  const run = async (manual = false): Promise<void> => {
    if (active) {
      if (manual) queued = true;
      return;
    }
    if (!task) return;
    active = true;
    try {
      await task();
    } finally {
      active = false;
      if (queued) {
        queued = false;
        void run(true);
      }
    }
  };
  return {
    setTask(nextTask) {
      task = nextTask;
    },
    run,
  };
}

export interface PollState<T> {
  data: T | null;
  error: string | null;
  lastUpdated: number | null;
  refetch: () => Promise<void>;
}

export function usePoll<T = unknown>(url: string | null | undefined, intervalMs = 5000): PollState<T> {
  const liveIntervalMs = useContext(PollIntervalContext);
  const projectId = useContext(ProjectIdContext);
  const effectiveIntervalMs = pollIntervalFor(intervalMs, liveIntervalMs);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const pollerRef = useRef<SingleFlightRunner | null>(null);
  if (!pollerRef.current) pollerRef.current = createSingleFlightRunner();
  const poller = pollerRef.current;

  useEffect(() => {
    if (!url) {
      poller.setTask(null);
      return undefined;
    }
    let cancelled = false;
    const load = async (): Promise<void> => {
      if (cancelled) return;
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const res = await fetch(projectApiUrl(url, projectId), { signal: controller.signal });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const json = (await res.json()) as T;
        if (!cancelled) {
          setData(json);
          setError(null);
          setLastUpdated(Date.now());
        }
      } catch (e) {
        if (!cancelled && (e as { name?: string } | null)?.name !== 'AbortError') setError(String(e));
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    };
    poller.setTask(load);
    void poller.run(true);
    const id = setInterval(() => void poller.run(), effectiveIntervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
      if (controllerRef.current) controllerRef.current.abort();
      poller.setTask(null);
    };
  }, [url, effectiveIntervalMs, projectId, poller]);

  const refetch = useCallback(() => poller.run(true), [poller]);
  return { data, error, lastUpdated, refetch };
}
