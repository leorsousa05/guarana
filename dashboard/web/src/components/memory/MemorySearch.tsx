import type { FormEvent } from 'react';
import { fmtTs } from '../../lib/format.ts';
import type { MemorySearchResult } from './memoryTypes.ts';
import { TYPE_LABEL } from './memoryConstants.ts';

export function memorySearchUrl(query: string, type?: string): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (type) params.set('type', type);
  return `/api/memory/search?${params.toString()}`;
}

export function MemorySearchForm({ query, onQueryChange, type, onTypeChange, onSubmit, searching }: { query: string; onQueryChange: (value: string) => void; type: string; onTypeChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; searching: boolean }) {
  return (
    <form className="mem-search" onSubmit={onSubmit}>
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
    <div className="mem-results" role="region" aria-label="Memory search results" tabIndex={0}>
      <ol className="mem-result-list">
        {results.map((r) => (
          <li key={r.id}>
            <article className="mem-result">
              <dl className="mem-result-meta">
                <div><dt>scope</dt><dd>project</dd></div>
                <div><dt>type</dt><dd className="mem-result-type">{r.type}</dd></div>
                <div><dt>score</dt><dd>{typeof r.score === 'number' ? r.score.toFixed(3) : '—'}</dd></div>
                <div><dt>timestamp</dt><dd><time dateTime={r.ts == null ? undefined : new Date(r.ts).toISOString()}>{fmtTs(r.ts)}</time></dd></div>
              </dl>
              <div className="mem-result-copy">
                {['preference', 'atom', 'supernode'].includes(r.type) && <p className="mem-legacy-record-label">{r.type === 'preference' ? 'Project · legacy preference' : 'Legacy project record'}</p>}
                <h4><span className="mem-result-label">intent</span>{r.intent}</h4>
                <p><span className="mem-result-label">summary</span>{r.summary}</p>
              </div>
            </article>
          </li>
        ))}
      </ol>
    </div>
  );
}
