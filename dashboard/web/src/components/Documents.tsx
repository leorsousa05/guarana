import { useEffect, useMemo, useState } from 'react';
import { EmptyState } from './common.tsx';
import { buildGroups, filterDocumentGroups } from './documentsTaxonomy.ts';
import { SPEC_KICKER_CLASS, SPEC_READ_BUTTON_CLASS, SPEC_SECTION_HEAD_CLASS } from './specs/classes.ts';

export { buildGroups, filterDocumentGroups };

interface DocumentGroup {
  key: string;
  label: string;
  count: number;
  items: string[];
  children: DocumentGroup[];
}

type DocumentTitles = Record<string, string>;

interface DocumentsProps {
  tree: string[];
  titles: DocumentTitles;
  active?: string | null;
  onOpen: (path: string) => void;
}

const fallbackTitle = (rel: string) => (rel.split('/').pop() ?? '').replace(/\.md$/i, '');
const countDocuments = (groups: DocumentGroup[]) => groups.reduce((count, group) => count + group.count, 0);

const containsPath = (group: DocumentGroup, path: string): boolean => group.items.includes(path)
  || group.children.some((child) => containsPath(child, path));

const groupEntries = (groups: DocumentGroup[]): [string, DocumentGroup][] => groups.flatMap((group): [string, DocumentGroup][] => [
  [group.key, group],
  ...groupEntries(group.children),
]);

const DOC_TOTAL_CLASS = 'text-ink font-mono font-medium text-[0.72rem] leading-[normal] tabular-nums opacity-[0.68]';
const DOC_ITEM_BASE_CLASS = 'block w-full min-h-[2.6rem] text-left text-ink py-[0.45rem] px-2 font-mono text-[0.78rem] leading-[1.4] [overflow-wrap:anywhere] cursor-pointer hover:bg-hover';

function docItemClass(selected: boolean) {
  return selected
    ? `${DOC_ITEM_BASE_CLASS} border-0 border-l-[3px] border-l-[color:var(--guarana)] pl-[calc(0.5rem_-_3px)] bg-hover`
    : `${DOC_ITEM_BASE_CLASS} border-0 bg-transparent`;
}

export function Documents({ tree, titles, active, onOpen }: DocumentsProps) {
  const groups = useMemo(() => buildGroups(tree), [tree]);
  const [query, setQuery] = useState('');
  const filteredGroups = useMemo(() => filterDocumentGroups(groups, titles, query), [groups, titles, query]);
  const total = countDocuments(groups);
  const matches = countDocuments(filteredGroups);
  const [collapsed, setCollapsed] = useState(() => Object.fromEntries(
    groupEntries(groups).map(([key, group]) => [key, !active || !containsPath(group, active)])
  ));

  useEffect(() => {
    if (!active) return;
    const activeGroups = groupEntries(groups)
      .filter(([, group]) => containsPath(group, active))
      .map(([key]) => key);
    if (activeGroups.length) {
      setCollapsed((current) => ({ ...current, ...Object.fromEntries(activeGroups.map((key) => [key, false])) }));
    }
  }, [active, groups]);

  useEffect(() => {
    if (!query.trim()) return;
    const matchingKeys = groupEntries(filteredGroups).map(([key]) => key);
    setCollapsed((current) => {
      const next = { ...current, ...Object.fromEntries(matchingKeys.map((key) => [key, false])) };
      return matchingKeys.some((key) => current[key]) ? next : current;
    });
  }, [filteredGroups, query]);

  const selectedTitle = active ? titles[active] || fallbackTitle(active) : null;
  const selectedFolder = active ? active.split('/').slice(0, -1).join('/') || 'Project root' : null;
  const hasSearch = Boolean(query.trim());
  const renderGroup = (current: DocumentGroup) => {
    const open = !collapsed[current.key];
    const listId = `spec-doc-list-${encodeURIComponent(current.key)}`;
    const count = hasSearch ? `${current.count} match${current.count === 1 ? '' : 'es'}` : `${current.count}`;
    return (
      <li key={current.key} className="border-t border-[color:var(--hairline)] pt-[0.25rem]">
        <button
          type="button"
          className="flex items-baseline justify-between w-full min-h-[2.6rem] text-left border-0 bg-transparent text-ink py-[0.45rem] px-[0.25rem] font-display font-semibold text-[0.83rem] leading-[normal] cursor-pointer hover:bg-hover"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setCollapsed((state) => ({ ...state, [current.key]: open }))}
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{current.label}</span>
          <span className="pl-2 text-ink font-mono text-[0.66rem] leading-[normal] opacity-[0.62]">{count}</span>
        </button>
        <div id={listId} className="min-w-0" hidden={!open}>
          {current.items.length > 0 && (
            <ul className="list-none m-0 p-0 pl-[0.25rem] border-t border-[color:var(--hairline)] [&>li+li]:border-t [&>li+li]:border-[color:var(--hairline)]">
              {current.items.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    className={docItemClass(path === active)}
                    aria-current={path === active ? 'page' : undefined}
                    onClick={() => onOpen(path)}
                  >
                    <span className="block font-semibold">{titles[path] || fallbackTitle(path)}</span>
                    <span className="block mt-[0.12rem] text-[0.64rem] opacity-[0.6]">{path}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {current.children.length > 0 && (
            <ul className="list-none m-0 ml-[0.75rem] p-0 pl-[0.45rem] border-l border-[color:var(--hairline)]">
              {current.children.map(renderGroup)}
            </ul>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(15rem,0.75fr)] items-start gap-[clamp(1rem,3vw,2.5rem)] [@media(max-width:700px)]:grid-cols-[minmax(0,1fr)] [&>*]:min-w-0">
      <section className="min-w-0" aria-labelledby="spec-documents-title">
        <header className={`${SPEC_SECTION_HEAD_CLASS} mb-[0.6rem]`}>
          <div>
            <p className={SPEC_KICKER_CLASS}>Browse the record</p>
            <h3 id="spec-documents-title">Documents</h3>
          </div>
          <span className={DOC_TOTAL_CLASS}>{total} documents</span>
        </header>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[0.3rem_0.8rem] m-0 mb-[0.65rem] [@media(max-width:460px)]:grid-cols-[minmax(0,1fr)]">
          <label className="font-display font-medium text-[0.72rem] leading-[normal] tracking-[0.02em]" htmlFor="spec-doc-search">Search documents</label>
          <input
            id="spec-doc-search"
            type="search"
            value={query}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              if (nextQuery.trim()) {
                const matching = filterDocumentGroups(groups, titles, nextQuery);
                setCollapsed((current) => ({
                  ...current,
                  ...Object.fromEntries(groupEntries(matching).map(([key]) => [key, false])),
                }));
              }
            }}
            placeholder="Title or path"
            aria-describedby="spec-doc-search-count"
            className="col-span-full w-full min-h-[2.5rem] border border-[color:var(--hairline)] bg-transparent text-ink px-[0.55rem] py-[0.45rem] font-mono text-[0.8rem] leading-[normal] placeholder:text-ink placeholder:opacity-[0.48]"
          />
          <p id="spec-doc-search-count" className="col-span-full m-0 text-ink font-mono text-[0.66rem] leading-[normal] opacity-[0.62]" role="status">
            {hasSearch ? `${matches} of ${total} documents match` : `${total} documents in ${groups.length} categories`}
          </p>
        </div>
        {total === 0 ? (
          <EmptyState copy="no documents found" />
        ) : filteredGroups.length === 0 ? (
          <EmptyState copy="No documents match this search." />
        ) : (
          <nav className="flex flex-col gap-[0.2rem]" aria-label="Specs document categories">
            <ul className="list-none m-0 p-0">
              {filteredGroups.map(renderGroup)}
            </ul>
          </nav>
        )}
      </section>
      <section className="min-w-0 border-l-2 border-l-[color:var(--leaf)] bg-[color:var(--canvas)] p-[0.75rem] [@media(max-width:700px)]:border-t [@media(max-width:700px)]:border-t-ink [&_h3]:mt-[0.2rem] [&_h3]:mb-[0.35rem] [&_h3]:font-display [&_h3]:font-semibold [&_h3]:text-[1rem] [&_h3]:leading-[normal] [&_h3]:[overflow-wrap:anywhere]" aria-labelledby="spec-reading-title">
        <p className={SPEC_KICKER_CLASS}>Reading surface</p>
        {active ? (
          <>
            <h3 id="spec-reading-title">{selectedTitle}</h3>
            <p className="flex flex-wrap gap-[0.2rem_0.5rem] mt-[0.55rem] mb-[0.55rem] font-mono text-[0.78rem] leading-[1.55] text-ink opacity-[0.74] [overflow-wrap:anywhere]"><span className="text-ink uppercase opacity-[0.65]">Filed under</span>{selectedFolder}</p>
            <code className="block text-ink text-[0.68rem] [overflow-wrap:anywhere] opacity-[0.67]">{active}</code>
            <p className="mt-[0.55rem] mb-[0.55rem] text-ink text-[0.78rem] leading-[1.55] opacity-[0.74]">The full Markdown opens in the focused reader. Local document links remain available there.</p>
            <button type="button" className={SPEC_READ_BUTTON_CLASS} onClick={() => onOpen(active)}>Open full document</button>
          </>
        ) : (
          <>
            <h3 id="spec-reading-title">Choose a document</h3>
            <p className="mt-[0.55rem] mb-[0.55rem] text-ink text-[0.78rem] leading-[1.55] opacity-[0.74]">Select a title from the navigator to read its Markdown in the document reader.</p>
          </>
        )}
      </section>
    </div>
  );
}
