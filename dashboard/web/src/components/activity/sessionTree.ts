import { RUNNING_STATUSES } from './constants.ts';
import type { SessionNode, TelemetryRun, TelemetrySummary } from './types.ts';

export function rootSessionFrom(summary: TelemetrySummary | null | undefined): TelemetryRun | null {
  const roots = (summary?.runs || []).filter((run) => !run.parentSessionID);
  const runningRoots = roots.filter((run) => run.status === 'busy' || run.status === 'running');
  const candidates = runningRoots.length ? runningRoots : roots;
  const lastActivity = (run: TelemetryRun) => run.end ?? run.start ?? 0;

  return candidates.reduce<TelemetryRun | null>((latest, run) => (
    latest && lastActivity(latest) >= lastActivity(run) ? latest : run
  ), null);
}

export function activitySessionIDs(summary: TelemetrySummary | null | undefined, limit = 5): string[] {
  const runs = summary?.runs || [];
  const root = rootSessionFrom(summary);
  return [...new Set([root?.sessionID, ...runs.slice(0, limit).map((run) => run.sessionID)]
    .filter((sessionID): sessionID is string => Boolean(sessionID)))];
}

export function buildSessionTree(runs: TelemetryRun[] | null | undefined): SessionNode[] {
  const byID = new Map<string, SessionNode>((runs || []).map((run): [string, SessionNode] => [run.sessionID, { run, children: [] }]));
  const roots: SessionNode[] = [];
  for (const node of byID.values()) {
    const parent = byID.get(node.run.parentSessionID as string);
    if (!parent || parent === node) {
      roots.push(node);
      continue;
    }
    let ancestor: SessionNode | undefined = parent;
    const path = new Set([node.run.sessionID]);
    while (ancestor && !path.has(ancestor.run.sessionID)) {
      path.add(ancestor.run.sessionID);
      ancestor = byID.get(ancestor.run.parentSessionID as string);
    }
    if (ancestor) roots.push(node);
    else parent.children.push(node);
  }

  const activeInBranch = (node: SessionNode, seen = new Set<string>()): boolean => {
    if (seen.has(node.run.sessionID)) return false;
    const next = new Set(seen).add(node.run.sessionID);
    return RUNNING_STATUSES.has(node.run.status) || node.children.some((child) => activeInBranch(child, next));
  };
  const newestInBranch = (node: SessionNode, seen = new Set<string>()): number => {
    if (seen.has(node.run.sessionID)) return 0;
    const next = new Set(seen).add(node.run.sessionID);
    return Math.max(node.run.end ?? node.run.start ?? 0, ...node.children.map((child) => newestInBranch(child, next)));
  };
  const order = (nodes: SessionNode[]) => nodes.sort((a, b) => Number(activeInBranch(b)) - Number(activeInBranch(a)) || newestInBranch(b) - newestInBranch(a));
  const orderedRoots = order(roots);
  for (const node of byID.values()) order(node.children);

  return orderedRoots;
}

/** Keeps only the branches that contain a running subagent, pruning the rest. */
export function activeSubagentTree(nodes: SessionNode[]): SessionNode[] {
  return nodes.map((node) => {
    const children = activeSubagentTree(node.children);
    const isActiveSubagent = Boolean(node.run.parentSessionID) && RUNNING_STATUSES.has(node.run.status);
    return isActiveSubagent || children.length ? { ...node, children } : null;
  }).filter((node): node is SessionNode => Boolean(node));
}
