# ADR-054 — Derived local embedding index for hybrid memory retrieval

**Status:** Accepted

## Context

The memory graph remains the source of truth, while the existing retrieval engine
uses lexical TF-IDF and the existing embedding provider seam has no shipped
provider. The accepted task adds configurable semantic retrieval without changing
graph ownership, existing confirmation and privacy policies, or requiring a
remote service.

## Decision

Keep embeddings in an incremental persistent local index under ignored vault
storage. Treat the index as derived data reconciled from the graph and fully
rebuildable; never treat it as authoritative memory. Store and check fingerprints,
provider, model, and dimensions, and do not compare vectors unless their provider,
model, and dimensions are compatible.

Combine lexical TF-IDF, compatible semantic similarity, graph/context/type/status
signals, and deterministic contextual reranking. Preserve existing confirmed-only,
supersession, deduplication, project-isolation, and bounded-retrieval policies.
Ollama is the preferred local provider; optional OpenAI-compatible providers are
available only by explicit authorization. Remote use is disabled by default.
Remote authorization, endpoint, and credentials are global/environment-only;
project configuration cannot enable remote use or redirect its endpoint or
credentials. No provider adds a mandatory dependency. No LLM sidecar is introduced.

The implementation may select an appropriate storage encoding and model based on
the accepted multilingual Portuguese/English requirement; BAAI/bge-m3 is a
candidate default, not a fixed contract.

## Alternatives considered

- Keep TF-IDF only: does not meet the accepted semantic-retrieval requirement.
- Make a remote provider the default: rejected because remote processing must be
  explicitly authorized and local-first.
- Store vectors as authoritative graph data: rejected because vectors are
  rebuildable derived data and must not alter graph truth.
- Require a provider package: rejected because embeddings remain optional and
  there must be no new mandatory dependency.

## Consequences

Index health, status, rebuild, diagnostics, caching, batching, concurrency,
timeouts, circuit breaking, and lexical fallback are part of the feature contract.
Telemetry and dashboard projections must remain safe and must not expose sensitive
content, raw conversations, or tool payloads. Future sidecar integration is limited
to contracts/seams and does not include an LLM sidecar.
