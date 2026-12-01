# ADR-058 — Role-only memory recall attribution

**Status:** Accepted · implementation pending · append-only

## Context

Agent + Memory needs to show whether a worker had memory recall and the
allowlisted recall trigger/reason. Existing historical recall events may lack
a worker-role association, and a worker association must not expose session
identifiers.

## Decision

Add only an allowlisted worker-role/agent label to future memory-recall
telemetry for role-level association. Do not persist or expose session IDs.
Historical recall events without a role label remain unattributed; do not infer
a worker from other data.

## Alternatives considered

- Correlate recall events using raw session IDs — rejected because this would
  persist or expose a session identifier.
- Leave future recall events without any worker-level association — rejected
  because the requested worker-level recall indicator and reason would remain
  unavailable for future events.

## Consequences

Future recall indicators may be associated only at the allowlisted role/agent
level. Events without that observed label remain unattributed. Implementations
must not add session IDs, prompts, context, or raw output to this association.
Implementation and verification remain pending.
