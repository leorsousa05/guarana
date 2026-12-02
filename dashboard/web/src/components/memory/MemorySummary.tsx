import type { MemorySummaryData } from './memoryTypes.ts';

export function memorySummaryRows(data: MemorySummaryData | null | undefined): Array<[string, number]> {
  const d = data;
  if (!d) return [];
  return [
    ['project memories', d.nodes?.byScope?.project ?? d.nodes?.total ?? 0],
    ['confirmed', d.nodes?.confirmed ?? 0],
    ['drafts', d.nodes?.draft ?? 0],
    ['supernodes', d.supernodes ?? 0],
    ['edges', d.edges ?? 0],
  ];
}

export function MemorySummary({ data }: { data: MemorySummaryData | null | undefined }) {
  const rows = memorySummaryRows(data);
  if (!rows.length) return null;
  return (
    <div className="mem-summary">
      <dl className="mem-summary-details" aria-label="Project memory counts">
        {rows.map(([label, val]) => (
          <div key={label} className="mem-summary-row">
            <dt>{label}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
