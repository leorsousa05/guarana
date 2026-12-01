# ADR-056 — Active role nodes and observed skill branches

**Status:** Accepted · implementation pending · append-only

## Context

The Agent + Memory execution graph currently keeps fixed role tiles separate
from observed per-session worker cards. The clarified requirement makes each
fixed role square an active role/session node and replaces those worker cards
inside the graph. The Manager tile and separate Subagents panel/list remain
outside the execution graph.

The existing `dashboard/server/routes/opencode.js` projection includes only
active busy/running workers and exact-session safe activity. `SAFE_EVENT_TYPES`
currently permits tool/tool-execution events, and `projectWorkerActivity`
projects safe tool names/status without a skill ID. The
`plugin/guarana-telemetry.js` tool lifecycle hooks record safe tool name/status
plus sessionID, without arguments or output. OpenCode's Skills documentation
describes the built-in `skill` tool invocation with an `{ "id": "..." }`
argument. Skill branches therefore need dedicated safe telemetry for an actual
skill-tool invocation.

ADR-055 governs the observed parent/session API projection. This decision
supersedes only its execution-graph visual topology; it does not change the
truthful parent/session API projection.

## Decision

Keep the five fixed square role tiles—Code, Debug, Research, Specs, and
Verify—as the execution graph's role/session nodes. Each tile replaces
separate per-session worker cards and aggregates all actually observed workers
of that role. A tile is active only when at least one observed worker session
of that role is busy or running.

Branch directly from a role tile to its actually observed current tool nodes
and skill-call nodes, preserving distinct observed activity branches when
multiple same-role sessions are aggregated. Do not require or draw an
incoming Manager-to-role-tile edge. Keep the Manager tile/summary and the
separate Subagents panel/list outside the execution graph.

Add a dedicated safe skill invocation only when an actual built-in `skill`
tool call has a safe skill ID. Project and display only the allowlisted skill
ID and safe status; do not expose raw arguments, skill bodies, prompts,
outputs, private fields, or raw session IDs. Unknown or unobserved roles and
calls do not create links. Loading, empty, and unavailable states remain
truthful and inactive.

The explicit reversible assumption is that one fixed tile aggregates all
actually observed workers of its role and is active only when at least one
actual busy/running session is present; each distinct observed safe tool or
skill call remains a child activity node without exposing session identity.

## Alternatives considered

- Keep passive fixed role labels with per-session cards and edges — rejected
  because the role tiles would remain unused labels, contrary to the user's
  selected tile-substitutes-session direction.
- Make role tiles active but omit skill branches because current telemetry
  lacks skill IDs — rejected because it does not meet the explicit skill
  branch requirement.
- Capture full tool arguments or skill bodies — rejected because private
  content must not enter telemetry or the projection.
- Require an incoming Manager-to-role-tile edge — rejected because the user
  explicitly says it is unnecessary.

## Consequences

Implementation must change the graph topology so each fixed role tile
aggregates observed same-role workers and connects directly only to their
observed current tool/skill activity nodes. Skill branches require a
privacy-limited telemetry and projection contract for actual `skill` tool
calls. The existing parent/session API truth remains governed by ADR-055.
Implementation, verification, and shipping are pending.
