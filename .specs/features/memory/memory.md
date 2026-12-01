# Feature spec: guarana persistent memory

**Status:** VALIDATED — Slices 1–6 (6/6) · FINAL GATE PASSED (2026-08-31) · hardening batch applied
**Date:** 2026-08-30

## Goal
Give the OpenCode agent long-term, project-local memory: a graph of explicitly
saved decisions, bugs, solutions and refactors. Relevant confirmed context is
automatically supplied for active tasks, while the full graph remains available
through explicit tool calls. Normal tool activity is telemetry, not memory.

## Design principles (contract from brief)
1. **Intent-driven persistence.** The assistant identifies durable intent in user messages and records it with `memory_save_node`: standing preferences are global `preference` nodes; current-project decisions/bugs/solutions/refactors are project nodes. Ordinary task requests and tool/file activity are not captured.
2. **Graph, not stack.** Nodes: `decision | bug | solution | refactor | preference | atom | supernode`. Edges: `caused-by | depends-on | supersedes | summarizes | fixes | relates-to`. `memory_save_node` preserves type and scope and can link to existing confirmed nodes; it never invents associations.
3. **Automatic bounded retrieval.** The orchestrator injects only relevant confirmed context, capped at ten nodes. The agent calls `memory_search`, `memory_save_node` (or compatible `memory_save_decision`), `memory_get_context_for_task`, and `memory_review_draft` for deeper retrieval or review.
4. **Legacy draft quarantine.** Draft atoms created by older versions remain untrusted and are never retrieved automatically. They may be explicitly migrated or discarded with review tools.
5. **OpenCode-native lifecycle.** The plugin injects memory-capture guidance and initializes/retrieves both vaults; `session.created` and `session.idle` record lifecycle telemetry. No hook stores raw messages or tool activity, and no adapters target other platforms.
6. **Two vaults** (ADR-010): project `.guarana/memory/` (gitignored, shareable via export/import) and user `~/.config/guarana/memory/` (private). JSONL serialization only.
7. **Automatic compaction.** When a project graph exceeds a configurable node threshold, oldest non-`decision` nodes are summarized into `supernode`s preserving decisions/lessons; intermediate execution detail is discarded. `summarizes` edges keep provenance.

   > **Amended (Slice 4).** Provenance is recorded in the supernode's `collapsedIds` array instead of `summarizes` edges; collapsed atoms and their edges are removed (no dangling refs). The `summarizes` line above is **superseded** — supernodes carry `collapsedIds`, and the compaction routine never emits `summarizes` edges to removed nodes.
8. **Hybrid search** (ADR-009): structural filters first (type, project, date, author, status), then semantic ranking — built-in TF-IDF by default, pluggable embedding provider via config.

## Architecture
- **`memory/`** (new root dir, source of truth, ESM, zero deps) — the engine, shared by CLI and plugin:
  - `graph.js` — CRUD for nodes/edges, schema validation, JSONL persistence.
  - `search.js` — structural filters + TF-IDF ranking + provider seam.
  - `capture.js` — legacy tool-call → draft helper retained for migration/tests (with security filters).
  - `compact.js` — threshold check + supernode summarization.
  - `vault.js` — project/user vault paths, config load, init, export/import.
  - `security.js` — sanitization: reject/sanitize credentials, API keys, `.env` content.
- **`cli/commands/memory.js`** — subcommands `init | status | search | review | prune | export | import`, delegating to `memory/` (dynamic import from CJS). Registered in `cli/main.js`, documented in `cli/help.js`.
- **`plugin/guarana-memory.js`** — OpenCode plugin (ESM, zero deps, marker header `// guarana memory plugin`, never throws): automatic vault initialization, lifecycle telemetry, and 5 custom tools, all delegating to `memory/`.
- **Telemetry**: memory operations append to `<project>/.specs/state/telemetry/events.jsonl` (existing pipeline); no parallel logging.
- **Bundle**: `memory/` and `plugin/guarana-memory.js` added to the mappings in `scripts/sync-cli-bundle.mjs` and `scripts/check-cli-bundle.mjs`.

## Security constraints (hard)
- Legacy capture filters must drop or redact: contents of `.env*` files, strings matching common secret shapes (API keys, tokens, private keys), and any tool input/output flagged sensitive. Filtered events are recorded as `type: memory-filtered` telemetry, never stored.
- Only confirmed memory is automatically injected; drafts are always excluded.

## Slices (each = one build→verify cycle)
| # | Slice | Contents |
|---|---|---|
| 1 | **Engine + CLI** | `memory/` graph engine, storage, TF-IDF search, security filters; `guarana memory init/status/search/prune/export/import`; bundle sync wiring; tests |
| 2 | **Capture plugin** | Historical raw-event capture retired; current plugin injects model-directed capture guidance and exposes typed project/global tools |
| 3 | **Tools + review** | 4 custom tools; draft→confirmed review workflow (CLI `memory review` + reviewer-agent path via `memory_review_draft`) |
| 4 | **Compaction** | threshold config, supernode summarization, provenance edges, prune integration |
| 5 | **Web view** | dashboard memory routes + React page + nav (addendum 2026-08-30) |
| 6 | **Workflow integration** | teach plan/remember when to call memory tools; new guarana:memory skill (addendum 2026-08-31) |

## Verifiable condition (acceptance, per slice)
**Slice 1:**
1. `guarana memory init` in a temp project → `.guarana/memory/` created with `config.json`, empty JSONL files, and `.gitignore` containing `.guarana/memory/`.
2. Engine unit tests: node/edge CRUD round-trip, schema validation rejects malformed nodes, edges reject unknown node ids.
3. `guarana memory search "<term>"` returns only `confirmed` nodes matching structural filters; drafts never appear.
4. Security unit tests: `.env` content and API-key-shaped strings are rejected/redacted, never persisted.
5. `export` → single JSON file; `import` into a fresh vault → identical node/edge set.
6. `npm run check-cli` passes (bundle mappings updated).
7. `npm test` green including new engine tests.

**Slice 2:**
8. Plugin test: no `tool.execute.before/after` or `file.edited` hooks are registered; lifecycle events do not append memory nodes.
9. Explicit memory saves are subject to the engine's security filters; sensitive content is never persisted.
10. Plugin never throws on missing vault, malformed config, or readonly FS.

**Slice 3:**
11. Tool contract tests: each of the 4 tools returns schema-valid output against a seeded vault.
12. `memory_save_decision` writes a `confirmed` node; `memory_review_draft` flips draft→confirmed or discards.
13. `memory_get_context_for_task` returns a bounded subgraph (decisions + rejected alternatives + bugs) for a task query.

**Slice 4:**
14. With threshold N configured, seeding >N nodes and running compaction → oldest eligible nodes collapsed into a `supernode` with `collapsedIds` provenance (decisions preserved verbatim in the summary). *(`summarizes` edges superseded by `collapsedIds` per the design-principle amendment.)*
15. Compaction is idempotent (second run is a no-op).

**Slice 5 (addendum 2026-08-30): web memory view**
- `GET /api/memory/summary` — node counts (by type + draft/confirmed), compaction info.
- `GET /api/memory/search?q=&type=&limit=` — hybrid search via the `memory/` engine, confirmed-only.
- `GET /api/memory/graph` — nodes + edges for visualization (bounded, e.g. latest 200 confirmed + their edges).
- `GET /api/memory/drafts` — legacy draft nodes for migration/review.
- `POST /api/memory/review` — `{ id, action: confirm|discard, edits? }` → delegates to `memory/tools.js memoryReviewDraft` for legacy nodes.
- React page (`components/Memory.jsx`): summary cards, search box, and graph/list of confirmed decisions/bugs/supernodes; nav entry. Legacy review remains available through the CLI/API. Server route factory in `dashboard/server/routes/memory.js`, pure logic in `dashboard/server/lib/memory.js`, wired in `app.js`; server reuses the `memory/` engine (single source of truth). Server runs with cwd = user project (web command forwards cwd), so it resolves `.guarana/memory/` relative to cwd.
- Bundle: `dashboard/server` + `dashboard/web/dist` are already synced; server import of `memory/` must resolve from both repo-root and bundled `cli/dashboard/server → cli/memory` layouts.

**Slice 5 acceptance:**
16. `guarana web` on a seeded project → `/api/memory/summary` returns correct counts; `/api/memory/search?q=` returns only confirmed matches; `/api/memory/graph` returns bounded nodes+edges; legacy draft review mutates the vault and updates subsequent reads.
17. Server route/lib unit tests green; security: graph/search responses never include draft content beyond the drafts endpoint; no vault or engine error crashes the route (404/empty, not 500).
18. `npm run check-cli` passes (bundle includes dashboard + memory engine + server).

**Slice 5 acceptance:**
16. `guarana web` on a seeded project → `/api/memory/summary` returns correct counts; `/api/memory/search?q=` returns only confirmed matches; `/api/memory/graph` returns bounded nodes+edges; legacy draft review mutates the vault and updates subsequent reads.
17. Server route/lib unit tests green; security: graph/search responses never include draft content beyond the drafts endpoint; no vault or engine error crashes the route (404/empty, not 500).
18. `npm run check-cli` passes (bundle includes dashboard + memory engine + server).

**Slice 6 (addendum 2026-08-31): workflow integration — automatic memory context**
The orchestrator initializes project/user vaults, injects relevant project context and standing global preferences, and the memory plugin guides intent-based typed capture without saving raw messages.

**Slice 6 acceptance:**
19. The orchestrator initializes both vaults, injects relevant project context and global preferences on task start/resume, and does not create generic completion nodes.
20. The injected policy directs automatic typed capture for durable preferences/project decisions while ordinary tasks and tool activity create no memory.
21. `npm run check-cli` passes (skills and engines synced to bundle); no project-specific facts are hardcoded into skill bodies.

**Final gate (human):** the end-to-end resume scenario — interrupt work, wipe session, resume via explicit tool calls, recover decision rationale, rejected alternatives, and prior bugs.

## Amendment: explicit-only persistence (2026-09-09)

The raw automatic capture path is retired. Normal tool calls, file edits, and
session events remain telemetry and do not create memory atoms. The model may
use typed memory tools after recognizing durable user intent; `memory_save_decision`
remains as a compatible confirmed decision tool. The graph, search, context injection, compaction, and telemetry
behavior remain unchanged. Draft storage and review endpoints are retained only
to migrate or discard draft atoms created by older versions; legacy drafts are
never injected or returned by search. Workflow completion itself creates no memory.

## Amendment: typed writes and explicit links (2026-09-27)

`memory_save_node` accepts `decision | bug | solution | refactor | preference`,
scope (`project` or `global`), summary, intent, and optional `relatedTo` links to
existing confirmed nodes. `memory_save_decision` remains backward compatible.
Task-context retrieval follows these relations and preserves each node's type.

## Amendment: no generic completion memories (2026-09-27)

The orchestrator no longer records a generic confirmed decision for every
verified task completion. Completion and workflow transitions remain telemetry;
only explicit durable knowledge is persisted in the memory graph.

22. `memory_save_node` writes the requested confirmed type, validates every
    explicit relation against an existing confirmed node, and task-context
    retrieval returns related bugs/solutions through one-hop `fixes` links.
23. The memory plugin continues exposing the compatible decision tool and adds
    the typed-node tool; graph viewers label `fixes` and `relates-to` edges.

## Historical amendment: automatic intent capture and global preferences (2026-09-28)

The memory plugin injects instructions for the model to detect durable user
intent. Standing assistant-behavior preferences are saved as `preference` nodes
in the private user vault and loaded every turn; each preference is injected
once per session, then again after compaction, independent of task wording.
Project decisions and knowledge use the project vault and task-relevant retrieval.
When a preference changes, the new node supersedes its previous version.

## Current injection contract (2026-11-03)

Eligible confirmed preferences from the selected project require a valid
`agent_behavior`, `workflow`, or `communication` category and are injected as a
separate lower-trust group before eligible Global candidates. Project preferences
do not expand through graph edges; other project knowledge remains on-demand.
Both scopes share the bounded complete-record budget. Automatic injection is
controlled by `memory.autoInject` (enabled by default, with project/global
overrides); disabling it leaves explicit memory search available. See the
[project-scoped preference injection feature](project-scoped-preference-injection.md)
and the master tracker for current validation scope. Its tests used synthetic
fixtures only; no real project or Global vault was accessed or changed.

## Amendment: project knowledge and user preference separation (TASKED)

The broader [memory-domain separation follow-up](project-knowledge-and-user-preferences-separation.md),
recorded in [ADR-042](../../decisions/ADR-042-project-knowledge-and-user-preference-separation.md),
remains TASKED as shown in the master tracker; its historical checkpoint below
does not claim completion. The separately scoped injection of eligible project
preferences is VALIDATED as recorded above and in its dedicated feature spec.
This distinction supersedes the older global-only injection description without
claiming completion of the broader follow-up.

## Contextual memory recall (VALIDATED; independent worker-verify PASS; 2026-11-29)

[ADR-053](../../decisions/ADR-053-contextual-memory-recall.md) accepts
proactive deterministic contextual recall of confirmed project knowledge.
Implementation and independent verification are complete. Existing preference injection,
two-vault storage, legacy exclusions, privacy and safety/trust boundaries remain
in force. The repository adapter supports OpenCode V2 context/prompt hooks,
`tool.execute.before`/`tool.execute.after`, generic event subscriptions, and
successful `session.compaction.ended`; no native registered file-read/edit hook
exists. File-related triggers may observe only tool-execution-after names/path
metadata, never content. Reusable APIs are `memoryGetContextForTask` (confirmed
graph context, one-hop) and `searchVault`/`isTaskRelevant` (TF-IDF relevance
gate). Context hooks allow worker-session-local injection rather than parent
Task prompt mutation.

### Acceptance criteria

| Area | Acceptance criterion |
|---|---|
| Configuration | Configuration exposes exactly `memory.recall.enabled`, `maxMemoriesPerEvent`, `maxTokensPerInjection`, `maxTokensPerTask`, `minRelevance`, and `triggers`. Global and project scope are distinct; project values inherit global values unless explicitly overridden. Every trigger can be enabled or disabled independently. |
| Event triggers | Tests prove triggering on task start and resume; workflow transitions; native worker dispatch with worker-local context; implementation and verification failure; and successful `session.compaction.ended`. Relevant file reads/edits trigger only from supported tool-execution metadata (tool name and path), never file contents; no native file-read/edit hook is assumed. Tool errors trigger the error-recall path. Unsupported events do not trigger recall. |
| Retrieval and relevance | Relevant confirmed project knowledge is retrieved before an applicable edit; a tool error can retrieve its known solution; long-running tasks refresh context; unrelated context is excluded below `minRelevance`. Ranking is deterministic, uses confirmed one-hop graph context, and honors supersession. Drafts and legacy exclusions remain excluded. |
| Scope and worker responsibility | Global/project scope and project-over-global inheritance are respected. Native worker dispatch establishes worker-local retrieval/injection; each worker owns its local context, and injection never mutates the parent Task prompt. Sessions and projects remain isolated. |
| Bounds and deduplication | `maxMemoriesPerEvent`, `maxTokensPerInjection`, and `maxTokensPerTask` are enforced. Repeated triggers deduplicate within a session without suppressing another session's recall; telemetry reports deduplication count. |
| Telemetry | Safe telemetry records trigger, retrieved/injected/discarded counts and discard reason, relevance score, token estimate, deduplication count, and latency. It contains no raw conversation, tool input/output, file content, or sensitive content. |
| Failure and compatibility | Recall failures fail open without breaking the host workflow. Existing two-vault behavior, preference distinction, legacy handling, privacy/trust guarantees, and injection contracts remain compatible. |
| Future extension seams | The implementation leaves explicit seams for future trigger sources and retrieval/ranking strategies; no future trigger or strategy is implemented or assumed by this acceptance. |
| Validation | Tests cover relevant-before-edit recall, known-solution recall on tool error, long-task refresh, worker-local responsibilities, irrelevant exclusion, all configured budgets, per-session deduplication and isolation, superseded-record handling, fail-open behavior, legacy compatibility, each supported trigger and its enable/disable control, telemetry fields/privacy, and global/project inheritance. |

### Validation evidence

Fresh independent worker-verify returned overall PASS for all criteria. It
independently confirmed the prior telemetry accuracy correction: budget-skipped
candidates receive excluded diagnostics with exact `max_memories_per_event` and
`token_budget` reasons; the plugin counts these while excluding `lexical_gate`.
It also independently exercised a large nonfit candidate followed by a smaller
selected candidate. All criteria passed: telemetry count/privacy,
scope/config/trigger controls, project confirmed-only retrieval,
relevance/one-hop/supersession, supported event hooks, worker/session isolation,
budgets/dedup/fail-open/compatibility, Dashboard API/UI, docs/ADR, and bundle
parity.

`npm test` PASS (935/935). Focused plugin recall tests PASS (96/96), directly
covering task start/resume, metadata-only file access, workflow transitions,
worker dispatch, context compaction, implementation/verification failures, and
tool errors, as well as isolation, deduplication, limits, and telemetry
redaction; this focused run includes `memory/recall.test.mjs` and
`plugin/guarana-orchestrator.test.mjs`. Full-suite Settings/CLI and Dashboard
tests cover project/global inheritance, per-trigger toggles, independence from
`memory.autoInject`, and telemetry projection/privacy.

`npm run build` PASS (Vite 6.4.4, 62 modules; generated CLI sync PASS);
`npm run check-cli` PASS; `npm run specs:validate` PASS (279 Markdown files,
112 feature specs, 53 ADRs, 312 links, 0 issues); `git diff --check` PASS.
The feature is VALIDATED, not SHIPPED. No browser tests, commit, merge, or
shipping are claimed.

### Strict legacy-lifecycle clarification (2026-10-25; implementation TASKED)

For this follow-up, new project writes are limited to `decision | bug | solution
| refactor`; new global preferences require category `agent_behavior | workflow
| communication`. Only bounded confirmed global preferences are eligible for
automatic prompt injection. Legacy project preferences, atoms, and supernodes
remain readable/searchable but are not injected or reclassified. Compaction and
pruning are safe no-ops for legacy records: they create no supernodes and delete
or clean up no legacy nodes or edges. Draft discard remains available, while
confirmation requires an explicit `edits.type` conversion to one of the four
project types. This records the accepted strict clarification; implementation
and verification remain pending. Criterion 1 import validation and canonical documentation remain unverified.

### Implementation checkpoint — 2026-10-25 (follow-up TASKED)

This checkpoint supersedes only the preceding statement that implementation/import validation and canonical documentation remain unverified; the historical VALIDATED status/evidence and follow-up link above are unchanged. Fresh independent verification found no remaining implementation defect. Criteria 1–7, 9–11, and 13 pass. Criterion 12 is BLOCKED because browser binaries, Playwright/Puppeteer, and a browser tool are unavailable; criterion 8 remains incomplete until interactive browser proof and a final independent overall PASS. Verified areas include null-scope rejection, legacy secret-tag filtering in engine/prompt/Dashboard, project-only injection, category/general behavior, strict prune/draft lifecycle, documentation and CLI mirrors, and archive preflight.

Primary gates passed: `npm test` (640/640), `npm run build`, `npm run check-cli`, `npm run specs:validate` (236 Markdown files, 92 feature specs, 42 ADRs, 257 local links, zero issues), and `git diff --check`. Independent verification reran `npm test` (640/640), `npm run check-cli`, specs validation, and diff-check successfully; it did not rerun build under its no-edit constraint, and the primary build PASS is retained. Focused Dashboard canonical/mirror tests passed 32/32, and security injection/temp-fixture checks passed. No actual memory vault contents were inspected or mutated.
