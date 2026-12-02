---
name: guarana:build
description: Use when starting or executing a run, managing run lifecycle (Frame/Run/Verify/Record), run budgets, trigger types, or stop conditions. The inner + outer cycle as one procedure with mandatory stop-reason logging.
---

# guarana:build

The run skill. Four stages, always in order: **Frame → Run → Verify → Record**. Record is NEVER skipped — not on abort, not on error, not on cap.

## User-facing progress
In the primary chat, after every meaningful completed phase or subtask—including
planning, each `worker-code` result, and verification—send a concise update with
what completed, changed paths/behavior, the next action, and what remains or is
blocked. A completed phase is not a completed task; planning completion is not
task completion. After verification/final gates, the final update includes exact
changed paths and checks/results.

## Primary coordination boundary
- The primary never edits code, tests, configuration, or product documentation, by edit, shell, or direct write tools. All implementation goes to `worker-code`, one verifiable condition per dispatch.
- Independent verification goes to `worker-verify`, always in a fresh session.
- `.specs` record changes go to `worker-specs` from a factual handoff.
- If no worker is available or the Task call fails, the primary stops and reports the blocker; it does not do the work itself.
- The primary only plans, dispatches, receives worker contracts, calls `workflow_tick`, and reports to the user.

## 0. Trigger classification (outer-loop entry)
- **Heartbeat** — run once per turn/invocation.
- **Cron / budget** — run on a schedule or when a budget threshold is reached.
- **Goal-driven** — run until a verifiable condition holds (checked by machinery, never by feel).

## 1. Frame
Restore state (guarana:remember order). Set: goal, the verifiable condition, the per-run budget (default 32k tokens / 15 min, ADR-005), trigger type.

## 2. Run (inner loop)
### Choose the sequential path by default

For ordinary implementation work with one verifiable condition, keep the existing
path: after `run_start` enters `coding`, call native **Task** with `worker-code`,
one exact condition, the 8k-token budget, and relevant state/spec pointers. For a
single bounded read-only research condition, use one `worker-research` Task instead.
Wait for its diff + stop reason before advancing `code_complete`; the primary
context does not implement the delegated change. Inspect its result and stop
reason. Do not create a DAG for a single condition or merely because the tools are
available. Each worker iteration: Perceive → Think → Act → Observe.
Iterations never decide stopping — the guards do (guarana:verify).

### Parallel work

For a coding workflow with at least two independently verifiable subtasks,
explicit dependencies, and disjoint owned paths, read
[Parallel work](../../references/parallel-work.md) before creating the DAG.
Resolve or integrate every dispatched subtask before `code_complete`.

Select the smallest ordinary checks that map to the changed acceptance criteria.
Broader tests require an acceptance or change-impact reason.
Run no smoke tests or elaborate/full E2E by default. Continue independent checks when one evidence
source is blocked. Do not repeat an identical denied request.

## 3. Verify
Follow the orchestrator's resolved verification policy for this task.
When it requires independent verification, call native Task with a fresh
`worker-verify` session. Include the condition, spec, diff and proof pointers,
and the 4k-token budget. Review its structured verdict and criterion evidence
before passing that result as `verification` with the matching action in
`workflow_tick`.
Use a failed command as evidence when evaluating a criterion. Dispatch
`worker-debug` only for a confirmed, actionable failure.

## 4. Record (mandatory for an actual run)
For each actual build run, append to operational run state: outcome, proofs
touched, and exactly one stop reason:
- `condition-met` · `hard-cap` · `budget-exhausted` · `error` · `human-abort`

A build run without a logged stop reason is a process violation — health cannot be
diagnosed without it (hard truth 4). Informational/read-only requests that do not
start a run do not create stop-reason entries.

The primary context owns `workflow_tick` transitions. Worker subagents return
their contract and never advance the parent's workflow. If native Task is
unavailable or denied, record the blocker and stop; same-context execution does
not satisfy the worker contract.

## Hard rules
- Hard cap hit mid-Run → stop immediately, Record `hard-cap`. Never silently continue.
- If a result can't fail the Verify gate, the run can't tell success from failure — fix the condition before running (hard truth 5).
- Continue independent safe work around evidence blockers, but keep the hard caps,
  native Task isolation, actual permission denials, and honest stop reason intact.
