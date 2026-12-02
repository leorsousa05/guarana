import { SPEC_KICKER_CLASS } from './LedgerPage.tsx';
import type { SpecsTracker } from './types.ts';

const LIFECYCLE_STAGES = ['SPECIFIED', 'TASKED', 'IMPLEMENTED', 'VALIDATED', 'SHIPPED'];
const TRACKER_BUCKETS = [...LIFECYCLE_STAGES, 'Unspecified', 'Other'];

function lifecycleBucket(status: unknown): string {
  if (status == null || (typeof status === 'string' && !status.trim())) return 'Unspecified';
  if (typeof status !== 'string') return 'Other';
  let finalStage = null;
  for (const match of status.matchAll(/\b(SPECIFIED|TASKED|IMPLEMENTED|VALIDATED|SHIPPED)\b/gi)) {
    finalStage = match[1].toUpperCase();
  }
  return finalStage || 'Other';
}

export function TrackerStatusStrip({ tracker }: { tracker: SpecsTracker | null }) {
  if (!tracker) {
    return <p className="loading m-0 border-t border-ink py-[0.7rem]" role="status">loading tracker…</p>;
  }
  const rows = Array.isArray(tracker.rows) ? tracker.rows : [];
  const statusCounts: Record<string, number> = Object.fromEntries(TRACKER_BUCKETS.map((status) => [status, 0]));
  rows.forEach((row) => { statusCounts[lifecycleBucket(row?.status)] += 1; });
  return (
    <section className="spec-status-strip" aria-label="Tracker status summary" data-tracked-count={rows.length}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-[0.5rem]">
        <span className={`${SPEC_KICKER_CLASS} col-[1/-1]`}>Tracked rows</span>
        <strong className="font-mono font-semibold text-[1.35rem] leading-[1.1] tabular-nums">{rows.length}</strong>
        <span className="text-ink text-[0.72rem] opacity-[0.68]">implementation records</span>
      </div>
      <ul className="flex flex-wrap items-baseline gap-[0.35rem_0] min-w-0 list-none m-0 p-0" aria-label="Tracker rows grouped by lifecycle status">
        {TRACKER_BUCKETS.map((status) => (
          <li className="spec-status-count" data-status={status} key={status}>
            <span>{status}</span><b>{statusCounts[status]}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
