import { TYPE_CLASS } from './memoryGraphModel.ts';
import type { MemoryGraphNode } from './memoryGraphTypes.ts';

interface MemoryGraphIndexProps {
  hidden: boolean;
  nodes: MemoryGraphNode[];
  selectedId: string | null;
  globalPreferencesOnly: boolean;
  projectOnly: boolean;
  onFocus: (id: string) => void;
}

export function MemoryGraphIndex({ hidden, nodes, selectedId, globalPreferencesOnly, projectOnly, onFocus }: MemoryGraphIndexProps) {
  return (
        <section className="mem-graph-index" aria-label={globalPreferencesOnly ? 'Global preference index' : 'Memory index'} hidden={hidden}>
          <div className="mem-graph-index-heading">
            <h4>{globalPreferencesOnly ? 'Global preference index' : 'Memory index'}</h4>
            <span>{nodes.length} {nodes.length === 1 ? 'record' : 'records'}</span>
          </div>
          {nodes.length ? (
            <div className="mem-index-scroll" role="region" aria-label={globalPreferencesOnly ? 'Filtered global preference index' : 'Filtered memory index'} tabIndex={0}>
              <ol className="mem-index-list">
                {nodes.map((node) => (
                  <li key={node.id}>
                    <button
                      type="button"
                      className={`mem-index-record${selectedId === node.id ? ' mem-index-record--active' : ''}`}
                      aria-pressed={selectedId === node.id}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                      onClick={() => onFocus(node.id)}
                    >
                      <span className="mem-index-meta">
                        <span className={`memory-scope memory-scope--${node.scope}`}>{node.scope}</span>
                        <span className={TYPE_CLASS(node.type)}>{node.type}</span>
                      </span>
                      <strong className="mem-index-intent">{node.intent || node.memoryId}</strong>
                      <span className="mem-index-summary">{node.summary || 'No summary recorded.'}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="mem-graph-empty">{globalPreferencesOnly ? 'No global preferences match these filters. Adjust the text or relationship filters to continue.' : projectOnly ? 'No project memories match these filters. Adjust the text, type, or relationship filters to continue.' : 'No memories match these filters. Adjust the text, type, scope, or relationship filters to continue.'}</p>
          )}
        </section>
  );
}
