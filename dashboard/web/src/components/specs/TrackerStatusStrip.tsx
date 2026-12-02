import { SPEC_KICKER_CLASS } from './classes.ts';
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
    return <p className="m-0 border-t border-ink py-[0.7rem] opacity-60" role="status">loading tracker…</p>;
  }
  const rows = Array.isArray(tracker.rows) ? tracker.rows : [];
  const statusCounts: Record<string, number> = Object.fromEntries(TRACKER_BUCKETS.map((status) => [status, 0]));
  rows.forEach((row) => { statusCounts[lifecycleBucket(row?.status)] += 1; });
  return (
    <section className="grid grid-cols-[minmax(8rem,0.65fr)_minmax(0,2fr)] items-start gap-[0.55rem_1.25rem] min-w-0 border-t border-ink border-b border-[color:var(--hairline)] pt-[0.65rem] pb-[0.7rem] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:700px)]:gap-[0.45rem]" aria-label="Tracker status summary" data-tracked-count={rows.length}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-[0.5rem]">
        <span className={`${SPEC_KICKER_CLASS} col-[1/-1]`}>Tracked rows</span>
        <strong className="font-mono font-semibold text-[1.35rem] leading-[1.1] tabular-nums">{rows.length}</strong>
        <span className="text-ink text-[0.72rem] opacity-[0.68]">implementation records</span>
      </div>
      <ul className="flex flex-wrap items-baseline gap-[0.35rem_0] min-w-0 list-none m-0 p-0" aria-label="Tracker rows grouped by lifecycle status">
        {TRACKER_BUCKETS.map((status) => (
          <li className="inline-flex items-center gap-[0.38rem] px-[0.7rem] py-[0.05rem] border-l border-[color:var(--hairline)] font-mono text-[0.65rem] leading-[normal] tabular-nums whitespace-nowrap text-ink first:border-l-0 first:pl-0" data-status={status} key={status}>
            <span>{status}</span><b className="font-semibold">{statusCounts[status]}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
