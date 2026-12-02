import { useState } from 'react';
import { fmtTs } from '../lib/format.ts';
import { usePoll, type PollState } from '../hooks/usePoll.ts';
import { EmptyState, ErrorBanner } from './common.tsx';
import { memoryScopeClass } from './memory/memoryGraphModel.ts';
import { LOADING_CLASS } from './memory/memoryClasses.ts';

const ROOT_CLASS = 'min-w-0';
const HEADING_CLASS = 'flex items-baseline justify-between gap-4 mt-[0.4rem] mb-4 mx-0 border-b border-ink pb-[0.65rem] [&_h3]:m-0 [&_h3]:font-display [&_h3]:font-[600] [&_h3]:text-[1.35rem] [&_h3]:leading-[normal] [&_p]:max-w-[38rem] [&_p]:mt-[0.25rem] [&_p]:mb-0 [&_p]:text-ink [&_p]:[font-family:system-ui,sans-serif] [&_p]:text-[0.88rem] [&_time]:font-mono [&_time]:text-[0.75rem] [&_time]:leading-[normal] [&_time]:whitespace-nowrap';
const LAYOUT_CLASS = 'min-w-0 grid grid-cols-[minmax(0,1.45fr)_minmax(14rem,0.75fr)] gap-4 items-start [@media(max-width:840px)]:grid-cols-[minmax(0,1fr)]';
const RECORDS_CLASS = 'min-w-0 [&_h4]:m-0 [&_h4]:mb-[0.45rem] [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[0.9rem] [&_h4]:leading-[normal] [&>ol]:list-none [&>ol]:min-w-0 [&>ol]:m-0 [&>ol]:p-0 [&>ol]:border-t [&>ol]:border-ink [&>ol]:max-h-[36rem] [&>ol]:overflow-y-auto [&>ol]:overscroll-contain [@media(max-width:840px)]:[&>ol]:max-h-[14rem] [&>ol>li]:min-w-0 [&>ol>li]:border-b [&>ol>li]:border-[color:var(--hairline)]';
const RECORD_CLASS = 'grid w-full min-w-0 gap-[0.22rem] border-0 border-l-[3px] border-l-transparent bg-transparent text-ink py-[0.65rem] px-[0.55rem] text-left cursor-pointer hover:bg-hover focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-[-2px]';
const RECORD_ACTIVE_CLASS = 'grid w-full min-w-0 gap-[0.22rem] border-0 border-l-[3px] border-l-[color:var(--guarana)] bg-hover text-ink py-[0.65rem] px-[0.55rem] text-left cursor-pointer hover:bg-hover focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-[-2px]';
const RECORD_META_CLASS = 'flex flex-wrap items-baseline gap-[0.25rem_0.65rem]';
const RECORD_INTENT_CLASS = '[overflow-wrap:anywhere] font-display font-[600] text-[0.98rem] leading-[1.35]';
const LINKS_CLASS = 'mt-4 min-w-0 [&>ul]:list-none [&>ul]:min-w-0 [&>ul]:m-0 [&>ul]:p-0 [&>ul]:border-t [&>ul]:border-ink [&>ul>li]:min-w-0 [&>ul>li]:border-b [&>ul>li]:border-[color:var(--hairline)] [&>ul>li]:py-[0.45rem] [&>ul>li]:px-[0.35rem] [&>ul>li]:[overflow-wrap:anywhere] [&>ul>li]:[font:0.83rem/1.45_system-ui,sans-serif] [&_h4]:m-0 [&_h4]:mb-[0.45rem] [&_h4]:font-display [&_h4]:font-[600] [&_h4]:text-[0.9rem] [&_h4]:leading-[normal]';
const LINK_PHRASE_CLASS = 'text-[color:var(--leaf)] font-mono text-[0.68rem] leading-[normal] uppercase';
const FOLIO_TYPE_CLASS = 'text-ink [font:0.67rem_var(--mono)] uppercase tracking-[0.045em] opacity-[0.78]';
const UNAVAILABLE_CLASS = 'text-[color:var(--guarana)] [font:0.65rem_var(--mono)]';
const INJECTED_SUMMARY_CLASS = '[overflow-wrap:anywhere] whitespace-pre-wrap [font:0.88rem/1.55_system-ui,sans-serif]';
const HISTORY_CLASS = 'min-w-0 border-l border-[color:var(--hairline)] pl-4 [&_h4]:m-0 [&_h4]:mb-2 [&_h4]:[font:600_0.95rem_var(--display)] [&>ol]:list-none [&>ol]:max-h-[29rem] [&>ol]:overflow-y-auto [&>ol]:overscroll-contain [&_li]:min-w-0 [&_li]:border-b [&_li]:border-[color:var(--hairline)] [@media(max-width:840px)]:border-t [@media(max-width:840px)]:border-l-0 [@media(max-width:840px)]:pl-0 [@media(max-width:840px)]:pt-3 [@media(max-width:840px)]:[&>ol]:max-h-[14rem]';
const ENTRY_CLASS = 'grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-[0.2rem_0.5rem] border-0 border-l-[3px] border-l-transparent bg-transparent text-ink py-[0.6rem] px-[0.5rem] text-left cursor-pointer hover:border-l-[color:var(--guarana)] hover:bg-hover focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-[-2px]';
const ENTRY_ACTIVE_CLASS = 'grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-[0.2rem_0.5rem] border-0 border-l-[3px] border-l-[color:var(--guarana)] bg-hover text-ink py-[0.6rem] px-[0.5rem] text-left cursor-pointer hover:border-l-[color:var(--guarana)] hover:bg-hover focus-visible:[outline:2px_solid_var(--guarana)] focus-visible:outline-offset-[-2px]';
const ENTRY_COUNT_CLASS = 'text-[color:var(--leaf)] [font:0.72rem_var(--mono)]';
const ENTRY_SESSION_CLASS = 'col-span-full overflow-hidden text-ink [font:0.65rem_var(--mono)] opacity-[0.65] text-ellipsis whitespace-nowrap';
const ENTRY_REASON_CLASS = 'col-span-full text-[color:var(--leaf)] [font:0.65rem_var(--mono)]';

interface InjectedMemory {
  scope: string;
  id: string;
  type: string;
  intent?: string;
  summary?: string;
  available?: boolean;
}

interface InjectedEdge {
  scope?: string;
  from: string;
  to: string;
  rel: string;
}

interface Injection {
  id: string;
  sessionID?: string;
  ts?: string | number | null;
  reason?: string;
  memories: InjectedMemory[];
  edges?: InjectedEdge[];
}

interface InjectionHistoryResponse {
  injections?: Injection[];
  error?: string;
}

type NodeRef = Pick<InjectedMemory, 'scope' | 'id'>;

const REASON_LABELS: Record<string, string> = {
  'session-start': 'session start',
  compacted: 'after context compacted',
  'new-memories': 'new memories became relevant',
};

const nodeKey = (node: Partial<NodeRef>) => `${node.scope}:${node.id}`;
const reasonLabel = (reason: string) => REASON_LABELS[reason] || 'memory context';

const RELATION_PHRASES: Record<string, string> = {
  'caused-by': 'was caused by',
  'depends-on': 'depends on',
  supersedes: 'supersedes',
  summarizes: 'summarizes',
  fixes: 'fixes',
  'relates-to': 'is related to',
};

export function filterInjectionsForSession(injections: Injection[] | undefined, sessionID?: string): Injection[] {
  return (injections || []).filter((entry) => !sessionID || entry.sessionID === sessionID);
}

export function filterInjectionsForScope(injections: Injection[] | undefined, scope?: string): Injection[] {
  if (!scope || !['project', 'global'].includes(scope)) return injections || [];
  return (injections || []).flatMap((entry) => {
    const memories = (entry.memories || []).filter((node) =>
      node.scope === scope && (scope !== 'global' || node.type === 'preference')
    );
    if (!memories.length) return [];
    const ids = new Set(memories.map((node) => node.id));
    const edges = (entry.edges || []).filter((edge) => edge.scope === scope && ids.has(edge.from) && ids.has(edge.to));
    return [{ ...entry, memories, edges }];
  });
}

export function injectedRelationshipText(edge: InjectedEdge, memories: InjectedMemory[] | undefined) {
  const byKey = new Map((memories || []).map((node) => [nodeKey(node), node]));
  const scope = edge.scope || 'project';
  const from = byKey.get(`${scope}:${edge.from}`);
  const to = byKey.get(`${scope}:${edge.to}`);
  const fromText = from?.intent || edge.from;
  const toText = to?.intent || edge.to;
  const phrase = RELATION_PHRASES[edge.rel] || String(edge.rel || 'relates to').replaceAll('-', ' ');
  return { fromText, phrase, toText };
}

export function MemoryInjections({ sessionID, scope, historical = false }: {
  sessionID?: string;
  scope?: string;
  historical?: boolean;
} = {}) {
  const params = new URLSearchParams({ limit: String(sessionID ? 100 : 40) });
  if (scope) params.set('scope', scope);
  const history: PollState<InjectionHistoryResponse> = usePoll(`/api/memory/injections?${params.toString()}`, 5000);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string | null>(null);
  const injections = filterInjectionsForScope(filterInjectionsForSession(history.data?.injections, sessionID), scope);
  const injection = injections.find((entry) => entry.id === selectedEventId) || injections[0] || null;
  const selectedNode = injection?.memories.find((node) => nodeKey(node) === selectedNodeKey)
    || injection?.memories[0]
    || null;

  const selectInjection = (entry: Injection) => {
    setSelectedEventId(entry.id);
    setSelectedNodeKey(entry.memories[0] ? nodeKey(entry.memories[0]) : null);
  };

  if (history.error) return <ErrorBanner text={history.error} />;
  if (!history.data) return <p className={LOADING_CLASS} role="status">loading memory history…</p>;
  if (history.data.error) return <ErrorBanner text={history.data.error} />;

  if (!injections.length) {
    const heading = scope === 'global' ? 'Global preference injection history' : scope === 'project' ? 'Project injection history' : 'Injected memory';
    const copy = scope === 'global'
      ? 'No global user preferences have been injected yet.'
      : scope === 'project'
        ? 'No legacy project injection history is recorded.'
        : 'No memory has been injected yet.';
    const hint = scope === 'global'
      ? 'Global preferences that reach assistant context will appear here.'
      : scope === 'project'
        ? 'This historical area covers older project-context events only; project memories are not injected now.'
        : 'Global preferences and task-relevant project memories will appear after an assistant turn.';
    return (
      <div className={ROOT_CLASS}>
        <header className={HEADING_CLASS}>
          <h3>{historical ? 'Legacy project injection history' : heading}</h3>
          <p>{scope === 'global' ? 'User preferences that reached the assistant context.' : historical ? 'Older project-context history only. Project memories are not injected now.' : scope === 'project' ? 'Project memories are shown in this scoped history.' : 'Memories added to the assistant&rsquo;s context appear here.'}</p>
        </header>
        <EmptyState copy={copy} hint={hint} />
      </div>
    );
  }

  const memories = injection.memories || [];
  const memoryHeading = scope === 'global' ? 'User preferences' : scope === 'project' ? 'Project memories' : 'Memory records';
  const historyHeading = scope === 'global' ? 'Recent preference injections' : scope === 'project' ? 'Recent project injections' : 'Recent memory injections';

  return (
    <div className={ROOT_CLASS}>
      <header className={HEADING_CLASS}>
        <div>
          <h3>{historical ? 'Legacy project injection history' : scope === 'global' ? 'Global preference injection history' : scope === 'project' ? 'Project injection history' : 'Injected memory'}</h3>
          <p>
            {memories.length} {scope === 'global' ? (memories.length === 1 ? 'user preference' : 'user preferences') : scope === 'project' ? (memories.length === 1 ? 'project memory' : 'project memories') : (memories.length === 1 ? 'memory' : 'memories')} reached the assistant&rsquo;s context
            {injection.reason && <> · {reasonLabel(injection.reason)}.</>}
          </p>
          {historical && <p>Older project-context history only. Project memories are not injected now.</p>}
          {scope === 'global' && <p>Global user preferences only.</p>}
        </div>
        <time dateTime={injection.ts ? new Date(injection.ts).toISOString() : undefined}>{fmtTs(injection.ts)}</time>
      </header>

      <div className={LAYOUT_CLASS}>
        <section className={RECORDS_CLASS} aria-label={`${memoryHeading} in this injection`}>
          <h4>{memoryHeading}</h4>
          <ol>
            {memories.map((node) => {
              const key = nodeKey(node);
              const selected = key === nodeKey(selectedNode || {});
              return (
                <li key={key}>
                  <button
                    type="button"
                    className={selected ? RECORD_ACTIVE_CLASS : RECORD_CLASS}
                    aria-pressed={selected}
                    aria-label={`Select ${node.scope} ${node.type} memory: ${node.intent || node.id}`}
                    onClick={() => setSelectedNodeKey(key)}
                  >
                    <span className={RECORD_META_CLASS}>
                      <span className={FOLIO_TYPE_CLASS}>{node.type}</span>
                      <span className={memoryScopeClass(node.scope)}>{node.scope}</span>
                      {node.available === false && <span className={UNAVAILABLE_CLASS}>node no longer exists</span>}
                    </span>
                    <span className={RECORD_INTENT_CLASS}>{node.intent || node.id}</span>
                    <span className={INJECTED_SUMMARY_CLASS}>
                      {node.summary || (node.available === false ? 'Memory text is no longer available.' : 'No summary stored.')}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          {(injection.edges?.length ?? 0) > 0 && (
            <section className={LINKS_CLASS} aria-label="Typed relationships between injected memories">
              <h4>Related records</h4>
              <ul>
                {injection.edges?.map((edge, index) => {
                    const { fromText, phrase, toText } = injectedRelationshipText(edge, memories);
                    return (
                      <li key={`${edge.scope}:${edge.from}:${edge.to}:${edge.rel}:${index}`} aria-label={`${fromText} ${phrase} ${toText}; relation type ${edge.rel}`}>
                        <span className="block">
                          {fromText} <span className={LINK_PHRASE_CLASS}>{phrase}</span> {toText}
                        </span>
                      </li>
                    );
                })}
              </ul>
            </section>
          )}
        </section>

        <aside className={HISTORY_CLASS} aria-label={historyHeading}>
          <h4>{historyHeading}</h4>
          <ol>
            {injections.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className={entry.id === injection.id ? ENTRY_ACTIVE_CLASS : ENTRY_CLASS}
                  aria-pressed={entry.id === injection.id}
                  onClick={() => selectInjection(entry)}
                >
                  <time dateTime={entry.ts ? new Date(entry.ts).toISOString() : undefined}>{fmtTs(entry.ts)}</time>
                  <span className={ENTRY_COUNT_CLASS}>{entry.memories.length} {entry.memories.length === 1 ? 'memory' : 'memories'}</span>
                  <span className={ENTRY_SESSION_CLASS}>{entry.sessionID}</span>
                  {entry.reason && <span className={ENTRY_REASON_CLASS}>{reasonLabel(entry.reason)}</span>}
                </button>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
