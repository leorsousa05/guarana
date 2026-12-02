import { useState } from 'react';
import { EmptyState, Stamp } from './common.tsx';
import { fmtTs, fmtDur, type Timestamp } from '../lib/format.ts';
import { Markdown } from '../lib/markdown.tsx';

export interface SessionEvent {
  sessionID?: string;
  type?: string;
  status?: string;
}

export interface TelemetryRun {
  sessionID: string;
  start: Timestamp;
  durationMs: number | null | undefined;
  toolCalls: number;
  errors: number;
  tokens?: number | null;
}

interface TelemetrySummary {
  runs: TelemetryRun[];
}

interface WorkflowLike {
  goal?: string | null;
  activeTask?: string | null;
}

interface ProjectStateLike {
  projectState?: string | null;
}

const SESSION_STATUS: Record<string, string> = { created: 'running', idle: 'idle', error: 'error', compacted: 'compacted' };

export function lastSessionStatus(events: SessionEvent[], sessionID: string): string | null | undefined {
  let status: string | null | undefined = null;
  for (const ev of events) {
    if (ev.sessionID === sessionID && ev.type === 'session') {
      status = SESSION_STATUS[ev.status ?? ''] || ev.status;
    }
  }
  return status;
}

export function parseGoal(projectState: string | null | undefined): string | null {
  if (!projectState) return null;
  const goalLines: string[] = [];
  let readingGoal = false;
  for (const line of projectState.split('\n')) {
    const m = line.match(/^\s*-\s*Goal:\s*(.*)$/i);
    if (m) {
      readingGoal = true;
      goalLines.push(m[1]);
      continue;
    }
    if (readingGoal) {
      if (/^\s*-\s*Pending writes:/i.test(line)) break;
      goalLines.push(line);
    }
  }
  const goal = goalLines.join('\n').trim();
  return goal || null;
}

export function buildResumePrompt(goal: string | null | undefined): string {
  return [
    'Resume the interrupted guarana run.',
    goal ? `Open goal: "${goal}".` : 'Open goal: none recorded.',
    'Restore state from disk in order: .specs/README.md, .specs/state/project-state.md, .specs/decisions/ADR-*.md, then the current feature spec.',
    'Then call memory_get_context_for_task to recover prior decision rationale, rejected alternatives, and known bugs before continuing.',
  ].join('\n');
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };
  return (
      <button
        type="button"
        className={`[font:inherit] text-[0.78rem] bg-transparent border py-[0.2em] px-[0.6em] cursor-pointer ${
          copyFailed ? 'border-critical text-critical' : 'border-ink text-ink'
        }`}
        onClick={copy}
      >
      <span aria-live="polite">{copied ? 'copied ✓' : copyFailed ? 'copy unavailable' : 'copy resume prompt'}</span>
    </button>
  );
}

// Health gauges computed from telemetry runs: error rate, token volume, and
// a budget-style bar vs ADR-005 aggregate reference. Data-backed only.
function HealthGauges({ runs }: { runs: TelemetryRun[] }) {
  const toolCalls = runs.reduce((s, r) => s + r.toolCalls, 0);
  const errors = runs.reduce((s, r) => s + r.errors, 0);
  const tokens = runs.reduce((s, r) => s + (r.tokens || 0), 0);
  const errorRate = toolCalls ? (errors / toolCalls) * 100 : 0;
  // ADR-005: code 8k + verify 4k + debug 6k per run; a soft aggregate health cap.
  const BUDGET = 18000;
  const tokenPct = Math.min(100, (tokens / BUDGET) * 100);
  const pct = (v: number) => `${Math.min(100, Math.max(0, v)).toFixed(0)}%`;
  return (
    <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 border-t border-rule pt-3">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-[0.4rem]">
        <span className="text-[0.72rem] uppercase tracking-[0.04em] text-ink">error rate</span>
        <div className="relative h-[0.5rem] border border-rule bg-transparent">
          <span
            className={`absolute inset-y-0 left-0 ${errorRate > 20 ? 'bg-critical' : 'bg-healthy'}`}
            style={{ width: pct(errorRate) }}
          />
        </div>
        <span className="text-[0.8rem] tabular-nums">{errorRate.toFixed(1)}%</span>
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-[0.4rem]">
        <span className="text-[0.72rem] uppercase tracking-[0.04em] text-ink">tokens (vs {BUDGET.toLocaleString()} ref)</span>
        <div className="relative h-[0.5rem] border border-rule bg-transparent">
          <span className="absolute inset-y-0 left-0 bg-healthy" style={{ width: pct(tokenPct) }} />
        </div>
        <span className="text-[0.8rem] tabular-nums">{tokens.toLocaleString()}</span>
      </div>
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-[0.4rem]">
        <span className="text-[0.72rem] uppercase tracking-[0.04em] text-ink">runs</span>
        <div className="relative h-[0.5rem] border border-rule bg-transparent">
          <span className="absolute inset-y-0 left-0 bg-healthy" style={{ width: pct(runs.length) }} />
        </div>
        <span className="text-[0.8rem] tabular-nums">{runs.length}</span>
      </div>
    </div>
  );
}

export function NowPanel({
  summary,
  mergedEvents,
  state,
  workflow,
}: {
  summary: TelemetrySummary | null | undefined;
  mergedEvents: SessionEvent[];
  state: ProjectStateLike | null | undefined;
  workflow: WorkflowLike | null | undefined;
}) {
  const goal = workflow?.goal || workflow?.activeTask || parseGoal(state?.projectState);
  const hasRuns = summary && summary.runs.length > 0;
  return (
    <section id="now" className="now" aria-label="Current session">
      <h2 className="font-display text-[1.05rem] font-bold uppercase tracking-[0.06em] mt-6 mb-3 pb-[0.3rem] border-b border-[color:var(--hairline)]">Now</h2>
      {!hasRuns ? (
        <EmptyState copy="No telemetry yet. Install the plugin:" hint="guarana plugin install --project" />
      ) : (
        (() => {
          const latest = summary.runs[0]; // sorted by start desc
          const status = lastSessionStatus(mergedEvents, latest.sessionID) || 'unknown';
          return (
            <div className="border border-ink px-4 py-[0.9rem]">
              <div className="mb-[0.6rem] flex items-center justify-between gap-4 border-b border-rule pb-2">
                <span className="font-semibold [overflow-wrap:anywhere]">{latest.sessionID}</span>
                <Stamp word={status} />
              </div>
              <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-x-4 gap-y-2 tabular-nums">
                <div>
                  <dt className="text-[0.72rem] uppercase tracking-[0.06em] opacity-[0.65]">started</dt>
                  <dd className="m-0 text-[0.92rem] [overflow-wrap:anywhere]">{fmtTs(latest.start)}</dd>
                </div>
                <div>
                  <dt className="text-[0.72rem] uppercase tracking-[0.06em] opacity-[0.65]">duration</dt>
                  <dd className="m-0 text-[0.92rem] [overflow-wrap:anywhere]">{fmtDur(latest.durationMs)}</dd>
                </div>
                <div>
                  <dt className="text-[0.72rem] uppercase tracking-[0.06em] opacity-[0.65]">tool calls</dt>
                  <dd className="m-0 text-[0.92rem] [overflow-wrap:anywhere]">{latest.toolCalls}</dd>
                </div>
                <div>
                  <dt className="text-[0.72rem] uppercase tracking-[0.06em] opacity-[0.65]">tokens</dt>
                  <dd className="m-0 text-[0.92rem] [overflow-wrap:anywhere]">{latest.tokens}</dd>
                </div>
                <div>
                  <dt className="text-[0.72rem] uppercase tracking-[0.06em] opacity-[0.65]">errors</dt>
                  <dd className={`m-0 text-[0.92rem] [overflow-wrap:anywhere] ${latest.errors > 0 ? 'text-[color:var(--guarana)]' : ''}`}>{latest.errors}</dd>
                </div>
              </dl>
            </div>
          );
        })()
      )}

      {(goal || hasRuns) && (
        <div className="mt-4 border border-dashed border-ink px-[0.8rem] py-[0.6rem]">
          <div className="mb-[0.4rem] flex items-center justify-between gap-2">
            <Stamp word="resume" />
            <CopyButton text={buildResumePrompt(goal)} />
          </div>
          <div className="m-0 text-[0.9rem] [overflow-wrap:anywhere] [&>div]:mt-[0.45rem] [&>div>:first-child]:mt-0">
            {goal ? (
              <>
                <strong>open goal:</strong>
                <Markdown text={goal} />
              </>
            ) : (
              <strong>no open goal recorded.</strong>
            )}
          </div>
        </div>
      )}

      {hasRuns && <HealthGauges runs={summary.runs} />}
    </section>
  );
}
