# ADR-057 — Live role lifecycle and safe activity

**Status:** Accepted · implementation and live validation pending · append-only

## Context

ADR-056 establishes fixed role tiles with direct observed tool and skill
branches. This follow-up adds observed worker timing and completion, project and
model context for the actual Manager session, and live activity/log views. These
surfaces must remain truthful and must not widen the privacy boundary.

The official [OpenCode V2 OpenAPI](https://opencode.ai/docs/openapi.json)
defines `Session.Info` fields `parentID`, `agent`, `model` (`id`, `providerID`,
`variant`), `outcome` (`succeeded`, `failed`, or `interrupted`), and `time`.
`GET /api/session/active` lists sessions running now, so a missing session is
idle rather than evidence of its terminal outcome. V2
`session.execution.started`, `.succeeded`, `.failed`, and `.interrupted`
events carry `data.sessionID`; started/completion events include a creation
timestamp. `GET /api/projects` supplies `currentProjectId` and sanitized
project names.

Local Dashboard sources already project active worker role/status/timestamps
and safe activity, and the project route maps the selected project ID to a
safe basename. The live Dashboard Node process predates route changes; final
live proof is authorized to use one Dashboard-only restart after implementation,
not an OpenCode restart.

## Decision

Keep one fixed tile for each of Code, Debug, Research, Specs, and Verify.
Aggregate workers by role, activate a tile only while an observed worker is
busy/running, and show elapsed time while active. When same-role workers
overlap, show their active count and longest elapsed time in the single tile.
When none remain active, retain the latest observed terminal duration/result
until that role's next execution.

Use observed OpenCode lifecycle outcomes rather than inferring success from
absence in the active-session list. A checkmark requires explicit
`succeeded`; `failed` and `interrupted` remain distinct. Keep Manager and the
separate Subagents list outside the activity tree. The Manager tile may show
only its actually observed session model and a safe project name; if the model
is not observed, say so rather than substituting the configured primary model.

Keep genuinely observed tool/skill uses as direct branches from their role
tile. Completed recent tool uses remain safe “used” entries with timestamps,
not stale `running` or `completed` labels and not content folded into the role
tile. Put the safe live activity flow below the graph and operational logs in
the right panel. Allow only observed role, event/tool/skill labels, safe
outcome/status, and timestamps. Do not expose prompts, task/reasoning text,
arguments, output/error bodies, raw session IDs, or fabricated summaries,
statuses, or relationships.

## Alternatives considered

- Treat disappearance from `GET /api/session/active` as successful completion
  — rejected because that endpoint lists only sessions running now; use an
  observed lifecycle outcome.
- Display the configured primary model as the Manager's model — rejected
  because it is not evidence of the actual Manager session model.
- Expose raw logs, prompts, arguments, outputs, or errors — rejected in favor
  of safe metadata-only activity and operational logs.
- Move tool uses into the role tile — rejected; tools remain direct branches.
- Continue to label completed tool calls as running or completed — rejected;
  recent safe uses are shown as “used” with timestamps.

## Consequences

The API/UI projection must preserve truthful active, terminal, idle, and
unobserved states while keeping session identity private. Activity branches,
the flow, and operational logs use only observed allowlisted metadata.
Accessibility, themes, the 375px layout, and existing loading/empty/unavailable
states remain in scope. Implementation and final live proof remain pending.
