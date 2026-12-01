# Feature spec: Configurable embeddings and hybrid memory retrieval

**Status: VALIDATED**

## Goal
Add end-to-end configurable semantic embeddings and hybrid lexical/semantic retrieval to the existing Memory Recall Engine while retaining the graph as source of truth.

## Requirements
- Preserve the graph as source of truth and use an incremental persistent local vector index only as derived, rebuildable data reconciled from the graph.
- Record and check index fingerprints, provider, model, and dimensions; never compare incompatible vectors.
- Combine TF-IDF, semantic similarity, graph/context/type/status signals, and deterministic contextual reranking while preserving confirmed-only retrieval, supersession, deduplication, project isolation, and bounds.
- Make Ollama the preferred local provider and permit optional OpenAI-compatible providers without mandatory dependencies; remote use is disabled by default and requires explicit authorization.
- Ollama is never required: when it is uninstalled, stopped, or unavailable, Guarana continues normally with lexical retrieval and does not block the agent.
- Keep remote authorization, endpoint, and credentials global/environment-only; project settings cannot enable remote use or redirect remote endpoint or credentials.
- Expose configuration and retrieval controls through CLI, dashboard, and global/project settings; provide health, status, rebuild, and diagnostics.
- Provide caching, batching, concurrency controls, timeouts, circuit breaking, and lexical fallback.
- Exclude unconfirmed, sensitive, raw conversation, and raw tool content; keep remote processing explicitly authorized and telemetry/dashboard output safe.
- Provide reproducible retrieval benchmark reporting P@K, R@K, MRR, nDCG, and latency, with tests and independent verification gates.
- Keep future sidecar work to explicit contracts/seams; do not add an LLM sidecar.

## Assumptions and scope
- The implementation selects the embedding storage encoding; BAAI/bge-m3 is a candidate default for multilingual Portuguese/English, not a fixed requirement.
- Integration with the existing Memory Recall Engine and its existing provider seam.
- Local derived vector index, optional local and explicitly authorized remote providers, settings, CLI, dashboard, diagnostics, benchmarks, and tests.

## Acceptance criteria
1. Tests show graph changes reconcile into the persistent index incrementally, index data can be deleted and rebuilt from the graph, and no retrieval result depends on index-only records.
2. Tests demonstrate fingerprint/provider/model/dimension compatibility checks and prove incompatible vectors are never compared.
3. Deterministic fixtures demonstrate hybrid ranking uses lexical, semantic, graph/context/type/status signals and contextual reranking, with existing confirmation, supersession, deduplication, project isolation, and bounds intact.
4. Configuration and CLI/dashboard tests demonstrate Ollama local operation and optional OpenAI-compatible operation without mandatory dependencies; remote is off by default and cannot be enabled or redirected by project configuration.
5. Tests demonstrate normal completion of memory retrieval and agent workflow with lexical retrieval when Ollama is uninstalled, stopped, or unavailable; in each case no Ollama dependency blocks or delays the agent.
6. Tests demonstrate health/status/rebuild/diagnostics and cache, batch, concurrency, timeout, circuit-breaker, and lexical-fallback behavior.
7. Security tests show unconfirmed, sensitive, raw conversation, and raw tool content is excluded from indexing, provider requests, telemetry, and dashboard output; remote requests occur only after explicit global/environment authorization.
8. A reproducible benchmark fixture reports P@K, R@K, MRR, nDCG, and latency for lexical and hybrid retrieval.
9. Focused tests, project test/build/bundle/spec gates, and fresh independent verification pass before this feature is marked VALIDATED; no implementation or validation is claimed by this TASKED record.

<!-- guarana:record:start -->
Status: VALIDATED
Proof: Fresh worker-verify PASS all nine criteria; npm test -- --test-concurrency=1: 976/976.; npm run build: success (Vite 6.4.4/62 modules plus sync-cli); npm run check-cli: PASS.; npm run specs:validate: PASS (281 Markdown, 113 feature specs, 54 ADRs, 312 local links); git diff --check: PASS.; Independent focused memory suite: 24/24; independent specs validation: PASS.; Limits: actual Ollama CLI/service not tested (none at 127.0.0.1:11434); authorized remote protocol tested only with local HTTP fixtures; synthetic benchmark does not establish production retrieval quality.
Change: none
<!-- guarana:record:end -->
