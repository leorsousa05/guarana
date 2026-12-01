# ADR-053 — Contextual memory recall

**Status:** Accepted (2026-11-29) · implementation TASKED · append-only

## Context

Confirmed project decisions, bugs, solutions, and refactors are durable project
knowledge, but are not currently eligible for proactive contextual injection.
OpenCode V2 exposes context and prompt hooks, tool execution hooks, and generic
events; the adapter supports successful `session.compaction.ended`. It has no
native registered file-read/edit hook. Existing task-context retrieval provides
confirmed graph context with one-hop traversal, and search provides a TF-IDF
relevance gate.

## Decision

1. Keep the two existing vaults, project/global preference distinction, legacy
   exclusions, privacy guarantees, safety/trust boundaries, and project/session
   isolation unchanged.
2. Make confirmed project `decision | bug | solution | refactor` nodes eligible
   for deterministic, contextual, bounded event-triggered injection. This is
   contextual recall, not automatic persistence or raw activity capture.
3. Use actual supported OpenCode events/hooks, including context-local worker
   injection and successful compaction completion. For file-related context,
   observe only tool execution-after names/path metadata; never inspect or
   persist file content. Do not depend on a native file-read/edit hook.
4. Apply deterministic contextual ranking, bounded one-hop graph context,
   supersession handling, confirmed-only filtering, worker-local injection,
   deduplication and isolation. Expose configuration and controls through CLI
   and Dashboard; enforce token, event, and task limits.
5. Emit safe metadata-only telemetry and fail open when recall cannot run.
   Preserve compatibility and prove behavior with tests; this decision makes no
   implementation, test, or shipping claim.

## Alternatives considered

- Continue relying only on explicit task-context retrieval: rejected because it
  does not provide proactive event-triggered recall.
- Inject into the parent Task prompt: rejected because a context hook permits
  worker-session-local injection and better preserves isolation.
- Add a native file-read/edit trigger: unavailable in the registered adapter;
  do not simulate it by inspecting content. Path/name observation after tool
  execution is the bounded alternative.

## Supersession

This decision supersedes only ADR-042's prohibition on automatic injection of
project knowledge, and only for eligible confirmed project decision, bug,
solution, and refactor records under the bounded contextual-recall contract
above. All other ADR-042 provisions remain unchanged, including two-vault
storage, preference distinction, legacy exclusions, privacy, safety/trust, and
isolation requirements. ADR-042 remains append-only and unmodified.
