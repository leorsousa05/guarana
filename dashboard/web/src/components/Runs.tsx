import { useMemo, useState } from 'react';
import { fmtTs, fmtDur, type Timestamp } from '../lib/format.ts';
import { Stamp } from './common.tsx';
import { RunModal } from './RunModal.tsx';
import { lastSessionStatus, type SessionEvent } from './NowPanel.tsx';

interface RunRecord {
  sessionID: string;
  project?: string | null;
  start: Timestamp;
  durationMs: number | null | undefined;
  toolCalls: number;
  tokens: number;
  errors: number;
}

interface RunsProps {
  summary: { runs: RunRecord[] };
  mergedEvents: SessionEvent[];
}

export const RUNS_PAGE_SIZE = 25;
export const UNTAGGED_PROJECT = 'untagged (legacy)';

export const projectForRun = (run: RunRecord): string => run.project || UNTAGGED_PROJECT;

export function filterRunsByProject(runs: RunRecord[], project: string): RunRecord[] {
  return project === 'all' ? runs : runs.filter((run) => projectForRun(run) === project);
}

export function visibleRunPage(runs: RunRecord[], expanded: boolean): RunRecord[] {
  return expanded ? runs : runs.slice(0, RUNS_PAGE_SIZE);
}

export function Runs({ summary, mergedEvents }: RunsProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [project, setProject] = useState('all');
  const [expanded, setExpanded] = useState(false);

  const projects = useMemo(
    () => [...new Set(summary.runs.map(projectForRun))].sort((a, b) => (a === UNTAGGED_PROJECT ? 1 : b === UNTAGGED_PROJECT ? -1 : a.localeCompare(b))),
    [summary.runs]
  );

  const filtered = useMemo(
    () => filterRunsByProject(summary.runs, project),
    [summary.runs, project]
  );

  const visible = visibleRunPage(filtered, expanded);
  const hiddenCount = filtered.length - visible.length;

  const statusOf = (sessionId: string) => lastSessionStatus(mergedEvents, sessionId) || 'unknown';
  const closeModal = () => {
    setSelected(null);
    if (trigger) trigger.focus();
  };

  return (
    <section id="runs" className="min-w-0" aria-label="Runs">
      <header className="mt-6 mb-3 flex items-end justify-between gap-[0.75rem_1.5rem] border-b border-ink pb-[0.55rem] [@media(max-width:700px)]:flex-col [@media(max-width:700px)]:items-start [@media(max-width:700px)]:gap-[0.2rem]">
        <div>
          <p className="m-0 mb-[0.15rem] font-display text-[0.66rem] font-medium leading-[normal] tracking-[0.1em] uppercase text-ink opacity-[0.68]">Session register</p>
          <h2 className="flex! items-baseline! gap-[0.65rem]! m-0! border-0! p-0! font-display font-bold uppercase text-[1.35rem]! tracking-[0.025em]!">Runs <span className="border-l border-[color:var(--hairline)] pl-[0.65rem] font-mono font-medium text-[0.86rem] leading-[normal] tracking-normal tabular-nums" aria-label={`${summary.runs.length} runs`}>{summary.runs.length}</span></h2>
        </div>
        <p className="m-0 max-w-[38ch] text-right text-[0.78rem] opacity-[0.72] [@media(max-width:700px)]:text-left" id="runs-row-instructions">Select a session to inspect its event stream.</p>
      </header>
      <div className="mb-[0.45rem] flex items-center justify-between gap-[0.6rem_1rem] [@media(max-width:700px)]:flex-col [@media(max-width:700px)]:items-start [@media(max-width:700px)]:gap-[0.35rem]">
        {summary.runs.length > 0 && (
          <div className="flex items-center gap-[0.6rem] min-w-0 font-display font-medium text-[0.68rem] leading-[normal] uppercase tracking-[0.08em] [@media(max-width:700px)]:w-full [@media(max-width:700px)]:justify-between">
            <label htmlFor="runs-project-filter">project</label>
            <select
              className="max-w-[min(24rem,68vw)] min-h-8 border border-ink bg-transparent px-2 py-[0.15rem] font-mono font-normal text-[0.78rem] leading-[normal] normal-case tracking-normal text-ink [@media(max-width:700px)]:flex-[0_1_75%] [@media(max-width:700px)]:max-w-[calc(100vw_-_6rem)] [@media(max-width:700px)]:min-w-0"
              id="runs-project-filter"
              value={project}
              onChange={(e) => {
                setProject(e.target.value);
                setExpanded(false);
              }}
            >
              <option value="all">all projects ({summary.runs.length})</option>
              {projects.map((p) => (
                <option key={p} value={p}>
                  {p} ({summary.runs.filter((r) => projectForRun(r) === p).length})
                </option>
              ))}
            </select>
          </div>
        )}
        <p className="m-0 flex-none text-ink text-[0.72rem] tabular-nums opacity-[0.68]">showing {visible.length} of {filtered.length}</p>
      </div>
      <p className="m-0 hidden [@media(520px<width<=700px)]:block [@media(520px<width<=700px)]:mb-[0.3rem] [@media(520px<width<=700px)]:text-ink [@media(520px<width<=700px)]:text-[0.68rem] [@media(520px<width<=700px)]:opacity-[0.68]" id="runs-scroll-hint">Each session keeps its complete field record.</p>
      <div className="max-w-full overflow-x-auto [overscroll-behavior-inline:contain] [scrollbar-width:thin] border-y border-[color:var(--hairline)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--guarana)] [@media(max-width:520px)]:overflow-x-hidden" role="region" aria-label="Run register rows" aria-describedby="runs-scroll-hint" tabIndex={0}>
        <table className="w-full border-collapse tabular-nums min-w-[875px]! m-0! [@media(max-width:520px)]:block [@media(max-width:520px)]:min-w-0!">
          <caption className="absolute -m-px h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)]">Run sessions with project, status, start, duration, tool-call, token, and error totals.</caption>
          <thead className="[&_th]:border-b [&_th]:border-ink [&_th]:px-[0.6rem] [&_th]:py-[0.35rem] [&_th]:text-left [&_th]:font-display [&_th]:text-[0.75rem] [&_th]:uppercase [&_th]:tracking-[0.06em] [@media(max-width:520px)]:absolute [@media(max-width:520px)]:-m-px [@media(max-width:520px)]:h-px [@media(max-width:520px)]:w-px [@media(max-width:520px)]:overflow-hidden [@media(max-width:520px)]:whitespace-nowrap [@media(max-width:520px)]:border-0 [@media(max-width:520px)]:p-0 [@media(max-width:520px)]:[clip:rect(0,0,0,0)] [&_th]:pt-[0.55rem]! [&_th]:pb-[0.5rem]! [&_th]:whitespace-nowrap [&_th:nth-child(n+6)]:text-right!">
            <tr>
              <th>session</th>
              <th>project</th>
              <th>status</th>
              <th>started</th>
              <th>duration</th>
              <th>tool calls</th>
              <th>tokens</th>
              <th>errors</th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-b [&_td]:border-[color:var(--hairline)] [&_td]:px-[0.6rem] [&_td]:py-[0.4rem] [&_td]:text-left [&_td]:text-[0.85rem] [&_td:not([colspan])]:pt-[0.58rem]! [&_td:not([colspan])]:pb-[0.58rem]! [&_tr]:cursor-pointer [&_tr:hover>td]:bg-hover [&_tr:focus-visible>td]:bg-hover [&_tr[aria-selected=true]>td]:bg-hover [&_tr:focus-visible]:outline-none [&_tr:focus-visible>td]:shadow-[inset_3px_0_0_var(--guarana)] [@media(max-width:520px)]:block [@media(max-width:520px)]:[&_tr[tabindex]]:grid [@media(max-width:520px)]:[&_tr[tabindex]]:grid-cols-[repeat(2,minmax(0,1fr))] [@media(max-width:520px)]:[&_tr[tabindex]]:min-w-0 [@media(max-width:520px)]:[&_tr[tabindex]]:border-b [@media(max-width:520px)]:[&_tr[tabindex]]:border-ink [@media(max-width:520px)]:[&_tr[tabindex]]:py-[0.35rem] [@media(max-width:520px)]:[&_tr[tabindex]>td]:grid [@media(max-width:520px)]:[&_tr[tabindex]>td]:grid-cols-[minmax(3.7rem,0.55fr)_minmax(0,1fr)] [@media(max-width:520px)]:[&_tr[tabindex]>td]:items-baseline [@media(max-width:520px)]:[&_tr[tabindex]>td]:gap-[0.15rem_0.35rem] [@media(max-width:520px)]:[&_tr[tabindex]>td]:min-w-0 [@media(max-width:520px)]:[&_tr[tabindex]>td]:border-0! [@media(max-width:520px)]:[&_tr[tabindex]>td]:p-[0.22rem_0.3rem]! [@media(max-width:520px)]:[&_tr[tabindex]>td]:text-left [@media(max-width:520px)]:[&_tr[tabindex]>td]:whitespace-normal [@media(max-width:520px)]:[&_tr[tabindex]>td]:[overflow-wrap:anywhere] [@media(max-width:520px)]:[&_tr[tabindex]>td]:text-[0.66rem]! [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:content-[attr(data-label)] [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:text-ink [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:font-mono [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:text-[0.55rem] [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:leading-[normal] [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:uppercase [@media(max-width:520px)]:[&_tr[tabindex]>td]:before:opacity-[0.62]">
            {visible.map((r) => (
              <tr
                key={r.sessionID}
                tabIndex={0}
                aria-selected={selected === r.sessionID}
                aria-describedby="runs-row-instructions"
                onClick={(e) => {
                  setTrigger(e.currentTarget);
                  setSelected(r.sessionID);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setTrigger(e.currentTarget);
                    setSelected(r.sessionID);
                  }
                }}
              >
                <td className="min-w-[13rem] [@media(max-width:520px)]:min-w-0 [@media(max-width:520px)]:col-span-full" data-label="session"><code className="inline-block max-w-full text-[0.82rem] font-semibold [overflow-wrap:anywhere] [@media(max-width:520px)]:text-[0.67rem]">{r.sessionID}</code></td>
                <td className="min-w-[9rem] [overflow-wrap:anywhere] [@media(max-width:520px)]:col-span-full" data-label="project">{projectForRun(r)}</td>
                <td className="min-w-[7rem]" data-label="status">
                  <span data-run-status={statusOf(r.sessionID).toLowerCase().replace(/[^a-z0-9-]/g, '-')} className="[&[data-run-status=running]>*]:border-[color:var(--leaf)]! [&[data-run-status=running]>*]:text-[color:var(--leaf)]! [&[data-run-status=busy]>*]:border-[color:var(--leaf)]! [&[data-run-status=busy]>*]:text-[color:var(--leaf)]! [&[data-run-status=idle]>*]:border-[color:var(--leaf)]! [&[data-run-status=idle]>*]:text-[color:var(--leaf)]!">
                    <Stamp word={statusOf(r.sessionID)} />
                  </span>
                </td>
                <td className="whitespace-nowrap" data-label="started">{fmtTs(r.start)}</td>
                <td className="whitespace-nowrap" data-label="duration">{fmtDur(r.durationMs)}</td>
                <td className="whitespace-nowrap min-w-[5.5rem] font-medium" data-label="tool calls">{r.toolCalls.toLocaleString()}</td>
                <td className="whitespace-nowrap min-w-[5.5rem] font-medium" data-label="tokens">{r.tokens.toLocaleString()}</td>
                <td className={`whitespace-nowrap min-w-[5.5rem] font-medium${r.errors > 0 ? ' text-[color:var(--guarana)]' : ''}`} data-label="errors">{r.errors.toLocaleString()}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr className="[@media(max-width:520px)]:block">
                <td className="py-4! px-[0.6rem]! text-ink opacity-70 [@media(max-width:520px)]:block" colSpan={8}>no runs recorded</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {(hiddenCount > 0 || (expanded && filtered.length > RUNS_PAGE_SIZE)) && (
        <div className="mt-[0.55rem] flex flex-wrap gap-2">
          {hiddenCount > 0 && (
            <button type="button" className="border border-ink bg-transparent px-[0.65rem] py-[0.25rem] font-display font-medium text-[0.68rem] leading-[normal] text-ink uppercase tracking-[0.07em] cursor-pointer hover:bg-hover" onClick={() => setExpanded(true)}>
              show all {filtered.length} runs ({hiddenCount} more)
            </button>
          )}
          {expanded && filtered.length > RUNS_PAGE_SIZE && (
            <button type="button" className="border border-ink bg-transparent px-[0.65rem] py-[0.25rem] font-display font-medium text-[0.68rem] leading-[normal] text-ink uppercase tracking-[0.07em] cursor-pointer hover:bg-hover" onClick={() => setExpanded(false)}>
              collapse to latest {RUNS_PAGE_SIZE}
            </button>
          )}
        </div>
      )}
      {selected && <RunModal sessionID={selected} onClose={closeModal} trigger={trigger} />}
    </section>
  );
}
