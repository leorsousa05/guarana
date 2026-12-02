import type { FormEvent } from 'react';
import { fmtTs } from '../../lib/format.ts';
import type { MemorySearchResult } from './memoryTypes.ts';
import { TYPE_LABEL } from './memoryConstants.ts';
import { RESULT_LABEL_CLASS } from './memoryGraphModel.ts';

const SEARCH_FORM_CLASS = 'flex flex-wrap items-stretch gap-[0.4rem] mb-[0.75rem] [&_input]:flex-[1_1_220px] [&_input]:border [&_input]:border-ink [&_input]:bg-transparent [&_input]:text-ink [&_input]:[font-family:var(--mono)] [&_input]:text-[0.85rem] [&_input]:py-[0.25rem] [&_input]:px-2 [&_select]:border [&_select]:border-ink [&_select]:bg-transparent [&_select]:text-ink [&_select]:[font-family:var(--display)] [&_select]:text-[0.78rem] [&_select]:py-[0.1rem] [&_select]:px-[0.4rem] [&_button]:border [&_button]:border-ink [&_button]:bg-transparent [&_button]:text-ink [&_button]:py-[0.2rem] [&_button]:px-[0.7rem] [&_button]:font-display [&_button]:text-[0.72rem] [&_button]:uppercase [&_button]:tracking-[0.06em] [&_button]:cursor-pointer [&_button:hover]:bg-hover [@media(max-width:520px)]:[&_input]:basis-full [@media(max-width:520px)]:[&_select]:flex-[1_1_auto] [@media(max-width:520px)]:[&_button]:flex-[1_1_auto]';
const RESULTS_CLASS = 'max-w-full min-w-0';
const RESULT_CLASS = 'min-w-0 py-[0.75rem] px-[0.4rem]';
const RESULT_LIST_CLASS = 'list-none min-w-0 m-0 p-0 border-t border-t-ink [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)]';
const RESULT_TYPE_CLASS = 'text-ink [font:0.67rem_var(--mono)] uppercase tracking-[0.045em] opacity-[0.78]';
const META_CLASS = 'flex flex-wrap items-baseline gap-[0.25rem_1rem] m-0 text-ink font-mono text-[0.67rem] leading-[normal] [&>div]:inline-flex [&>div]:flex-wrap [&>div]:items-baseline [&>div]:gap-[0.3rem] [&_dt]:text-ink [&_dt]:font-mono [&_dt]:text-[0.63rem] [&_dt]:leading-[normal] [&_dt]:uppercase [&_dt]:tracking-[0.055em] [&_dt]:opacity-[0.62] [&_dd]:m-0';
const COPY_CLASS = 'min-w-0 mt-[0.4rem] [font-family:system-ui,sans-serif] [&_h4]:m-0 [&_h4]:[overflow-wrap:anywhere] [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[1rem] [&_h4]:leading-[1.35] [&_p]:mt-[0.3rem] [&_p]:mb-0 [&_p]:[overflow-wrap:anywhere] [&_p]:whitespace-pre-wrap [&_p]:leading-[1.55]';
const LEGACY_LABEL_CLASS = 'm-0 mb-[0.35rem] text-[color:var(--amber)] font-mono text-[0.62rem] leading-[normal] uppercase';

export function memorySearchUrl(query: string, type?: string): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (type) params.set('type', type);
  return `/api/memory/search?${params.toString()}`;
}

export function MemorySearchForm({ query, onQueryChange, type, onTypeChange, onSubmit, searching }: { query: string; onQueryChange: (value: string) => void; type: string; onTypeChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; searching: boolean }) {
  return (
    <form className={SEARCH_FORM_CLASS} onSubmit={onSubmit}>
      <input
        type="search"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="search confirmed memory…"
        aria-label="search memory"
      />
      <select value={type} onChange={(event) => onTypeChange(event.target.value)} aria-label="filter by type">
        <option value="">any type</option>
        {Object.entries(TYPE_LABEL).map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <button type="submit" disabled={searching} aria-busy={searching}>
        {searching ? 'Searching…' : 'Search'}
      </button>
    </form>
  );
}

export function MemorySearchResults({ results }: { results: MemorySearchResult[] | null | undefined }) {
  if (!results?.length) return null;
  return (
    <div className={RESULTS_CLASS} role="region" aria-label="Memory search results" tabIndex={0}>
      <ol className={RESULT_LIST_CLASS}>
        {results.map((r) => (
          <li key={r.id}>
            <article className={RESULT_CLASS}>
              <dl className={META_CLASS}>
                <div><dt>scope</dt><dd>project</dd></div>
                <div><dt>type</dt><dd className={RESULT_TYPE_CLASS}>{r.type}</dd></div>
                <div><dt>score</dt><dd>{typeof r.score === 'number' ? r.score.toFixed(3) : '—'}</dd></div>
                <div><dt>timestamp</dt><dd><time dateTime={r.ts == null ? undefined : new Date(r.ts).toISOString()}>{fmtTs(r.ts)}</time></dd></div>
              </dl>
              <div className={COPY_CLASS}>
                {['preference', 'atom', 'supernode'].includes(r.type) && <p className={LEGACY_LABEL_CLASS}>{r.type === 'preference' ? 'Project · legacy preference' : 'Legacy project record'}</p>}
                <h4><span className={RESULT_LABEL_CLASS}>intent</span>{r.intent}</h4>
                <p><span className={RESULT_LABEL_CLASS}>summary</span>{r.summary}</p>
              </div>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
