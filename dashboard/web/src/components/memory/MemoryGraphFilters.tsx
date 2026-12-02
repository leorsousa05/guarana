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

export function MemoryGraphFilters({ projectOnly, globalPreferencesOnly, query, typeFilter, scopeFilter, relFilter, onQueryChange, onTypeChange, onScopeChange, onRelChange }: MemoryGraphFiltersProps) {
  return (
      <fieldset className="mem-graph-filters">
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
