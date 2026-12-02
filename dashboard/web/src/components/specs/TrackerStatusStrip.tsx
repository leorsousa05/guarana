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
    return <p className="loading spec-tracker-loading" role="status">loading tracker…</p>;
  }
  const rows = Array.isArray(tracker.rows) ? tracker.rows : [];
  const statusCounts: Record<string, number> = Object.fromEntries(TRACKER_BUCKETS.map((status) => [status, 0]));
  rows.forEach((row) => { statusCounts[lifecycleBucket(row?.status)] += 1; });
  return (
    <section className="spec-status-strip" aria-label="Tracker status summary" data-tracked-count={rows.length}>
      <div className="spec-status-total">
        <span className="spec-kicker">Tracked rows</span>
        <strong>{rows.length}</strong>
        <span>implementation records</span>
      </div>
      <ul className="spec-status-counts" aria-label="Tracker rows grouped by lifecycle status">
        {TRACKER_BUCKETS.map((status) => (
          <li className="spec-status-count" data-status={status} key={status}>
            <span>{status}</span><b>{statusCounts[status]}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
