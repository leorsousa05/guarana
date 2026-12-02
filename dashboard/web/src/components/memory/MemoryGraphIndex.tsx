import { GRAPH_EMPTY_CLASS, TYPE_CLASS, memoryScopeClass } from './memoryGraphModel.ts';
import type { MemoryGraphNode } from './memoryGraphTypes.ts';

const HEADING_CLASS = 'flex items-baseline justify-between gap-2 min-w-0 border-b border-ink pb-[0.4rem] [&_h4]:m-0 [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[0.95rem] [&_h4]:leading-[normal] [&>span]:text-ink [&>span]:font-mono [&>span]:text-[0.65rem] [&>span]:leading-[normal] [&>span]:opacity-[0.68]';
const SCROLL_CLASS = 'min-w-0 max-h-[40rem] overflow-y-auto overscroll-contain border-b border-[color:var(--hairline)] [scrollbar-width:thin] max-[840px]:max-h-[16rem]';
const LIST_CLASS = 'min-w-0 list-none m-0 p-0 [&>li]:min-w-0 [&>li]:border-b [&>li]:border-[color:var(--hairline)]';
const RECORD_CLASS = 'grid w-full min-w-0 gap-[0.3rem] border-0 border-l-[3px] border-l-transparent bg-transparent text-ink py-[0.55rem] px-[0.5rem] text-left cursor-pointer hover:bg-hover';
const RECORD_ACTIVE_CLASS = 'grid w-full min-w-0 gap-[0.3rem] border-0 border-l-[3px] border-l-[color:var(--guarana)] bg-hover text-ink py-[0.55rem] px-[0.5rem] text-left cursor-pointer hover:bg-hover';
const META_CLASS = 'flex flex-wrap items-baseline gap-[0.25rem_0.5rem]';
const INDEX_INTENT_CLASS = 'min-w-0 [overflow-wrap:anywhere] [font:600_0.9rem/1.35_var(--display)]';
const INDEX_SUMMARY_CLASS = 'min-w-0 [overflow-wrap:anywhere] whitespace-pre-wrap [font:0.78rem/1.45_system-ui,sans-serif]';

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
        <section className="min-w-0" aria-label={globalPreferencesOnly ? 'Global preference index' : 'Memory index'} hidden={hidden}>
          <div className={HEADING_CLASS}>
            <h4>{globalPreferencesOnly ? 'Global preference index' : 'Memory index'}</h4>
            <span>{nodes.length} {nodes.length === 1 ? 'record' : 'records'}</span>
          </div>
          {nodes.length ? (
            <div className={SCROLL_CLASS} role="region" aria-label={globalPreferencesOnly ? 'Filtered global preference index' : 'Filtered memory index'} tabIndex={0}>
              <ol className={LIST_CLASS}>
                {nodes.map((node) => (
                  <li key={node.id}>
                    <button
                      type="button"
                      className={selectedId === node.id ? RECORD_ACTIVE_CLASS : RECORD_CLASS}
                      aria-pressed={selectedId === node.id}
                      aria-label={`${node.scope} ${node.type}: ${node.intent || node.memoryId}`}
                      onClick={() => onFocus(node.id)}
                    >
                      <span className={META_CLASS}>
                        <span className={memoryScopeClass(node.scope)}>{node.scope}</span>
                        <span className={TYPE_CLASS(node.type)}>{node.type}</span>
                      </span>
                      <strong className={INDEX_INTENT_CLASS}>{node.intent || node.memoryId}</strong>
                      <span className={INDEX_SUMMARY_CLASS}>{node.summary || 'No summary recorded.'}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className={GRAPH_EMPTY_CLASS}>{globalPreferencesOnly ? 'No global preferences match these filters. Adjust the text or relationship filters to continue.' : projectOnly ? 'No project memories match these filters. Adjust the text, type, or relationship filters to continue.' : 'No memories match these filters. Adjust the text, type, scope, or relationship filters to continue.'}</p>
          )}
        </section>
  );
}
