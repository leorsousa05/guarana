import { MEMORY_RELATIONS, NODE_TYPES, RELATION_LABEL } from './memoryGraphModel.ts';

interface MemoryGraphFiltersProps {
  projectOnly: boolean;
  globalPreferencesOnly: boolean;
  query: string;
  typeFilter: string;
  scopeFilter: string;
  relFilter: string;
  onQueryChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onScopeChange: (value: string) => void;
  onRelChange: (value: string) => void;
}

const FIELDSET_CLASS = 'flex flex-wrap items-end gap-[0.45rem_0.8rem] min-w-0 m-0 mb-[0.65rem] border-0 border-b border-[color:var(--hairline)] p-0 pb-[0.6rem] [&>legend]:p-0 [&>legend]:font-display [&>legend]:font-[600] [&>legend]:text-[0.74rem] [&>legend]:leading-[normal] [&_label]:grid [&_label]:min-w-0 [&_label]:gap-[0.2rem] [&_label]:text-ink [&_label]:font-mono [&_label]:text-[0.68rem] [&_label]:leading-[normal] [&_input]:min-w-0 [&_input]:max-w-full [&_input]:w-[min(19rem,100%)] [&_input]:border [&_input]:border-[color:var(--hairline)] [&_input]:rounded-none [&_input]:bg-transparent [&_input]:text-ink [&_input]:py-[0.25rem] [&_input]:px-[0.35rem] [&_input]:[font:0.72rem_var(--mono)] [&_select]:min-w-0 [&_select]:max-w-full [&_select]:border [&_select]:border-[color:var(--hairline)] [&_select]:rounded-none [&_select]:bg-transparent [&_select]:text-ink [&_select]:py-[0.25rem] [&_select]:px-[0.35rem] [&_select]:[font:0.72rem_var(--mono)] [@media(max-width:520px)]:[&_label]:flex-[1_1_100%] [@media(max-width:520px)]:[&_label]:w-full [@media(max-width:520px)]:[&_input]:w-full [@media(max-width:520px)]:[&_select]:w-full';

export function MemoryGraphFilters({ projectOnly, globalPreferencesOnly, query, typeFilter, scopeFilter, relFilter, onQueryChange, onTypeChange, onScopeChange, onRelChange }: MemoryGraphFiltersProps) {
  return (
      <fieldset className={FIELDSET_CLASS}>
        <legend>{globalPreferencesOnly ? 'Filter global preferences and relationships' : projectOnly ? 'Filter project memories and relationships' : 'Filter memories and relationships'}</legend>
        <label>Text<input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} aria-label={globalPreferencesOnly ? 'Filter global preferences by text' : 'Filter memories by text'} placeholder="intent or summary" /></label>
        <label>Type<select value={typeFilter} onChange={(event) => onTypeChange(event.target.value)} aria-label={globalPreferencesOnly ? 'Filter global preferences by type' : 'Filter memories by type'}>
          <option value="">{globalPreferencesOnly ? 'all preferences' : 'all types'}</option>
          {(globalPreferencesOnly ? ['preference'] : NODE_TYPES).map((type) => <option key={type} value={type}>{type}</option>)}
        </select></label>
        {!projectOnly && !globalPreferencesOnly && <label>Scope<select value={scopeFilter} onChange={(event) => onScopeChange(event.target.value)} aria-label="Filter memories by scope">
          <option value="">all scopes</option><option value="project">project</option><option value="global">global</option>
        </select></label>}
        <label>Relationship<select value={relFilter} onChange={(event) => onRelChange(event.target.value)} aria-label="Filter by relationship type">
          <option value="">all relationships</option>
          {MEMORY_RELATIONS.map((rel) => <option key={rel} value={rel}>{rel} — {RELATION_LABEL[rel]}</option>)}
        </select></label>
      </fieldset>
  );
}
