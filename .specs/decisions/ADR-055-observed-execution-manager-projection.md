# ADR-055 — Observed execution-manager projection

**Status:** Accepted · implementation pending · append-only

## Context

The Agent + Memory execution graph needs to show the real OpenCode parent
session above its active subagents when that relationship is observed. The
existing OpenCode route obtains active-session status and a session listing,
validates child `parentID`, and currently omits parent IDs from its projection.
Projecting a manager therefore changes the endpoint data contract and privacy
surface. The graph must remain truthful when parent or worker data is absent.

## Decision

Use the existing OpenCode active-status and session-listing sources and their
parent metadata to project only an observed parent-manager relation into the
existing active-subagents response. The exact implementation shape is not yet
decided. Do not synthesize a root/manager session, infer activity, or claim
relationships that the source data does not attest.

Keep public identity opaque and fields allowlisted. Do not expose raw session
IDs, private titles, prompts, or outputs. When parent metadata is missing, the
manager may be absent or unobserved; the graph still shows its truthful
scaffold and zero/unavailable state.

## Alternatives considered

- Always synthesize an idle Orchestrator node independently of OpenCode data —
  rejected because the manager must represent a real observed parent session.
- Keep the current flat worker/activity graph and omit manager/parent links —
  rejected because it does not meet the clarified execution-graph requirement.
- Infer a manager from unrelated or historical telemetry without a live
  parent-session relation — rejected because that does not establish current
  hierarchy.

## Consequences

The endpoint projection may require an additive data-contract change, constrained
to observed parent-session relationships and safe allowlisted identity. A
manager can be absent or unobserved when source data is missing, while the graph
remains visible and honest. Implementation and verification remain pending.

## Implementation outcome (2026-11-30)

The accepted projection decision is implemented; the implementation-pending
statement above records the status at the time of the original decision. In
[`dashboard/server/routes/opencode.js`](../../dashboard/server/routes/opencode.js),
a validated nonempty, non-self child `parentID` is observed relation identity
even when the parent's row is absent from the bounded session list. The manager
key is opaque and stable; status is an allowlisted active-map value or
`unavailable`. The projection exposes no raw session IDs and creates no
synthetic root. Route coverage is in
[`dashboard/server/routes/opencode.test.js`](../../dashboard/server/routes/opencode.test.js).

The dashboard renders the real Manager above vertically stacked worker cards,
with each exact-session safe activity in a separate card immediately below its
worker and a thin vertical connector. Relevant UI evidence is in
[`AgentMemory.tsx`](../../dashboard/web/src/components/AgentMemory.tsx),
`style.css` (removed in commit b471f87; remaining CSS moved to `tailwind.css`), and
[`AgentMemory.test.mjs`](../../dashboard/web/src/components/AgentMemory.test.mjs).
The [feature record's final proof](../features/dashboard/agent-memory-workbench.md#execution-graph-final-proof)
links the fresh independent `worker-verify` OVERALL PASS and the exact desktop,
mobile, test, build, CLI, specs, and diff-check outcomes. The candidate is
uncommitted and unshipped; no commit, merge, or deployment is claimed.

## Status clarification (2026-11-30)

This ADR is implemented and independently verified as of 2026-11-30. The
original `implementation pending` wording and undecided implementation-shape
statements describe status at decision time and are superseded by the
implementation outcome above. See the [feature's final proof](../features/dashboard/agent-memory-workbench.md#execution-graph-final-proof).
This is a validation record only; no commit, shipment, or deployment is claimed.
