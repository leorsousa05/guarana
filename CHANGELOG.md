# Changelog

Notable user-facing changes to Guarana are recorded here. Release status and
source-control delivery are identified per version; registry publication is a
separate maintainer action.

## [Unreleased]

## [1.6.2] - 2026-12-02 (unpublished, untagged candidate)

### Added
- A typed OpenCode tool lets `worker-specs` record structured handoffs through the validated CLI recorder.
- Context telemetry estimates token usage for skill catalogs, preferences, and worker handoffs. Learning reviews report usage and cost when OpenCode provides them.

### Changed
- Worker handoffs use structured results and explicit verification verdicts.
- Skill discovery and post-task reviews use ranked context, and recall skips memories already injected in the current session context.
- The Dashboard web interface uses TypeScript and Tailwind. The OpenCode plugins separate parallel tools, recall, preference injection, and learning-review approval into dedicated modules.

## [1.6.1] - 2026-12-01 (unpublished, untagged candidate)

### Added
- Agent + Memory brings observed worker and session activity, safe interactions, observed memory-graph and injection links, and independent recall history and engine details into the Dashboard.
- Configurable contextual recall and hybrid lexical/semantic retrieval, including embedding-provider settings, are available through the CLI and Dashboard; remote embedding use requires explicit authorization.

### Changed
- Dashboard graph interactions, layout, and light/dark contrast are refined, with activity and recall presented through privacy-safe metadata.

### Fixed
- Starting a new task clears the prior verification condition unless a replacement is supplied, in canonical and bundled CLI flows, including direct `workflow_tick` starts.

## [1.6.0] - 2026-11-27 (unpublished, untagged candidate)

### Added
- Opt-in post-task learning reviews run after successful substantive tasks; proposed memories and skills enter a persistent approval queue with CLI review commands.
- Scoped learning-review controls and Advisor consultation policy/limit settings are available through the CLI and Dashboard Settings.
- Dashboard Overview shows bounded, privacy-safe Advisor and learning-review usage history without summaries, paths, prompts, proposals, or transcripts.

### Changed
- CLI and Dashboard Settings support the scoped learning-review and Advisor policy/limit controls, including project overrides and inheritance.

### Fixed
- Dashboard Settings no longer crashes when handling events whose `currentTarget` is unavailable.

## [1.5.4] - 2026-11-26 (unpublished, untagged candidate)

### Added
- Reintroduced the loopback-only `guarana web` dashboard with Overview,
  Activity, Runs, Specs, Workflow, Memory, Skills, and scoped Settings.

### Fixed
- Worker-specs record-write permissions are scoped to the paths declared in the
  worker dispatch.

## [1.5.3] - 2026-11-24 (unpublished, untagged candidate)

### Added
- Project-scoped preference context with fail-closed preference-injection
  budgets.
- The learning-review runtime helper is deployed with the memory engine outside
  `plugins/`; owned legacy helper copies migrate safely.

### Changed
- Generated worker agents use OpenCode V2 permissions with role-specific
  least-privilege policies.
- Interactive CLI output uses consistent color and tree summaries while
  preserving JSON and redirected output.

### Fixed
- Active workflow and Specs writes are guarded against conflicting updates.

### Removed
- The Dashboard web app, server, bundled assets, and `guarana web` command.
  Existing project data and saved settings are not removed.

## [1.0.0] - 2026-10-07 (unpublished candidate)

### Added
- A Node.js support policy and CI coverage for Node 22.x and 24.x.
- A release checklist for validating the packed CLI and its OpenCode integration.
- An MIT license file included in the npm package.
- Native OpenCode Task subagents for implementation, independent verification,
  and failure diagnosis, with safe project/global worker-profile installation.
- Automatic creation and dashboard inventory of reusable project/global skills.

### Changed
- Guarana 1.0 requires Node.js 22 or newer.
- The dashboard toolchain uses patched Vite 6 and updates vulnerable transitive
  dashboard dependencies.
- CLI bundle generation omits local `node_modules`; the dashboard server installs
  its locked production dependency only when the dashboard is first run.
- Project-local skills install under OpenCode's `.opencode/skills/` directory.
- The workflow orchestrator dispatches code, verification, and debug work to
  separate Task contexts while preserving parent-owned workflow state.

### Fixed
- npm package contents are checked for accidental dependency-directory inclusion,
  and the installed tarball is exercised through CLI and dashboard startup in an
  isolated smoke test.
- The published CLI resolves its skills, plugins, engines, and dashboard from the
  bundled package instead of looking for source directories outside the tarball.
- Task child sessions no longer re-plan or advance the parent workflow, and
  duplicate global/project plugin hooks process a parent message once.
- Newly bootstrapped project specifications include the required master tracker
  and goal fields, so the shipped validator accepts a fresh project.

## [1.2.0] - 2026-10-11 (unpublished candidate)

### Added
- A complete responsive redesign of the Overview, Activity, Runs, Specs,
  Workflow, Memory, Skills, and Models dashboard views.
- A shared CLI command registry and help metadata, plus pure argument parsers
  for the top-level and documented subcommands.
- Per-scope ownership manifests for installed skills, plugins, engines, worker
  profiles, and Advisor artifacts, with preservation of unrelated files.

### Changed
- CLI handlers now share awaited execution, numeric exit codes, and injectable
  stdout/stderr streams; web child processes preserve signal and exit behavior.
- `memory search --project HASH` treats `--project` as its documented filter,
  while existing global project-target selectors remain available elsewhere.
- Lifecycle operations preflight owned artifacts and roll back managed files,
  manifests, and Advisor settings after ordinary filesystem failures.
- CLI bundle synchronization preserves destination-local `node_modules`, while
  npm packaging excludes them from the published archive.

### Fixed
- Specs record paths normalize safe backslash separators without weakening
  traversal checks, and Specs document navigation keeps modal focus reliable.
- Advisor settings/profile updates are transactional; foreign or modified
  installation artifacts are preserved or refused rather than removed.
- The generated Skills registry can be searched locally by name or description.

## [1.3.0] - 2026-10-14 (unpublished candidate)

### Added
- `guarana specs record` automates fixed-file, schema-v1 specification records.
- Human-authored `.specs` records now follow category-specific filename rules
  for features, ADRs, changes, state, fixed documents, and evidence.
- Memory Graph adds Network and Neighborhood views, with explicitly confirmed
  typed relationship creation between confirmed project memories and exact
  project-only relationship removal; global graph data remains read-only.

### Changed
- Memory, orchestration, and telemetry normalize V2 lifecycle event data while
  retaining compatibility with legacy `properties` events. Lifecycle records
  use session identity rather than bus event IDs and reject missing or unknown
  session IDs.
- The specs worker consults filename conventions before selecting paths, reuses
  same-scope records, follows the documented domain fallback without arbitrary
  nesting, and preserves existing paths; convention changes require an explicit
  request.

### Fixed
- Worker-specs handoff permissions now default to deny.

## [1.3.1] - 2026-10-18 (unpublished candidate)

### Fixed
- Automatic `.specs` bootstrap creates a generic `.specs/conventions.md` for
  new projects while preserving any existing customized conventions file.

## [1.5.0] - 2026-10-25 (Stable)

### Added
- Dashboard Activity presents a live-execution workbench with observed
  OpenCode active-worker counts, privacy-bounded worker details, and accessible
  completed-subagent history.
- Dashboard Overview is an operational workbench for workflow context, active
  workers, observed Advisor runtime, the active root's latest memory injection,
  and a read-only graph of confirmed memories.
- Dashboard Settings loads connected OpenCode providers and models for Primary
  and Advisor configuration, retaining exact IDs and manual-entry fallbacks.
- Model-specific variant suggestions use project-scoped model metadata,
  verified against OpenCode 2.1.3, and expose validated enabled identifiers for
  Primary and Advisor.
- Memory Graph adds an accessible Map/Index switch, a full-width map with
  pan/zoom controls and selected-memory inspector, and selection-stable graph
  positioning.

### Changed
- Blocker recovery uses bounded evidence searches and verification proportional
  to changed criteria; `workflow_tick(start_task)` begins work atomically while
  preserving normal workflow history. Progress reports are mandatory after each
  meaningful phase/subtask and state completed work, changes, the next action,
  and what remains or is blocked; they distinguish phase completion from
  whole-task completion. The final update lists exact changed paths and check
  results.
- Activity telemetry merges late parent/agent metadata into the identified
  session without replacing its newer observed lifecycle status.

## [1.5.1] - 2026-10-25 (unpublished candidate)

### Added
- Configurable fail-closed budget for lossless global preference injection.

## [1.4.0] - 2026-10-22

### Added
- The schema-v2 known-issue status recorder in `guarana specs record` is
  independently validated, including status-only updates and atomic
  task-plus-status updates.

### Changed
- Package, release, and OpenCode-host smoke tests are retired and MUST NOT be run
  or reintroduced as development, CI, or release gates. Package inventory
  inspection with `npm pack --dry-run --json` is not a smoke test.

## [Unreleased]

## [1.5.2] - 2026-10-27 (unpublished, untagged candidate)

### Added
- Dashboard Workflow shows the current parallel-subtask run read-only,
  including task status, mode, and dependencies; the view does not dispatch
  tasks or browse run history.

## [1.5.1] - 2026-10-25 (unpublished candidate)

### Added
- Configurable lossless budget for global preference injection.
- Dashboard read-only global preference graph and related context.
- Dashboard Memory project-vs-global workspace separation.
