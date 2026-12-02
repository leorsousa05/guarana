import type { MemorySummaryData } from './memoryTypes.ts';

const ROW_CLASS = 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 border-b border-[color:var(--hairline)] py-[0.45rem] px-[0.35rem] [&_dt]:text-ink [&_dt]:text-[0.72rem] [&_dt]:uppercase [&_dt]:tracking-[0.04em] [&_dt]:opacity-[0.75] [&_dd]:min-w-[3ch] [&_dd]:m-0 [&_dd]:font-mono [&_dd]:font-[500] [&_dd]:text-[0.95rem] [&_dd]:leading-[normal] [&_dd]:tabular-nums [&_dd]:text-right';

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
    <div className="min-w-0">
      <dl className="max-w-[42rem] mt-4 mb-0 border-t border-[color:var(--hairline)]" aria-label="Project memory counts">
        {rows.map(([label, val]) => (
          <div key={label} className={ROW_CLASS}>
            <dt>{label}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
