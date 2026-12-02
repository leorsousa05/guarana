<p align="center">
  <img src="./docs-site/public/guarana.png" alt="Guarana" width="220">
</p>

<h1 align="center">Guarana</h1>

<p align="center"><strong>AI Loop Engineering for OpenCode</strong></p>

<p align="center">
  <a href="https://github.com/leorsousa05/guarana"><img src="https://img.shields.io/github/stars/leorsousa05/guarana?style=for-the-badge&logo=github&logoColor=white&color=f59e0b" alt="GitHub stars"></a>
  <a href="https://github.com/leorsousa05/guarana/tree/main"><img src="https://img.shields.io/badge/source-v1.6.2%20candidate-f59e0b?style=for-the-badge&logo=github&logoColor=white" alt="GitHub main source candidate v1.6.2, unpublished and untagged"></a>
  <img src="https://img.shields.io/badge/core_dependencies-zero-059669?style=for-the-badge" alt="Zero core runtime dependencies">
  <br>
  <a href="https://opencode.ai/"><img src="https://img.shields.io/badge/runtime-OpenCode-111827?style=for-the-badge" alt="OpenCode runtime"></a>
  <a href="https://github.com/leorsousa05/guarana/commits/main"><img src="https://img.shields.io/github/last-commit/leorsousa05/guarana?style=for-the-badge&color=7c3aed" alt="Last commit"></a>
  <a href="https://github.com/leorsousa05/guarana/blob/main/package.json"><img src="https://img.shields.io/badge/node-22%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 22 or newer"></a>
</p>

<p align="center">
  <em>State on disk. Decisions with memory. Verification before done.</em>
</p>

Guarana turns an OpenCode agent into a disciplined engineering partner. Natural
task requests automatically move through planning, implementation, verification,
and memory, while the important state stays inspectable on disk.

<p>
  <img src="https://img.shields.io/badge/released-2026--10--25-7c3aed?style=flat-square" alt="Released October 25, 2026">
  <img src="https://img.shields.io/badge/license-MIT-2563eb?style=flat-square" alt="MIT license">
</p>

**Current source candidate:** `1.6.2` is unpublished and untagged; its source is on [`main`](https://github.com/leorsousa05/guarana/tree/main). The stable installation instructions below remain for the `v1.5.0` tag.

## What's New in 1.5.0

> **Stable source/tag release · 2026-10-25** — see the [full changelog](CHANGELOG.md).

| Area | Highlights |
|---|---|
| **Activity & Overview** | Live operational workbenches for execution, workflow context, active workers, Advisor runtime, and confirmed-memory context. |
| **Model configuration** | Connected OpenCode providers and models, model-specific variant suggestions, and manual-entry fallbacks for Primary and Advisor. |
| **Memory Graph** | Accessible Map/Index views, a pan-and-zoom map, selected-memory inspector, and stable selection positioning. |
| **Workflow reliability** | Atomic task kickoff, bounded evidence-based blocker recovery, meaningful phase progress reports, and resilient late telemetry metadata. |

## The Short Version

You say:

```text
Add OAuth authentication to the API
```

Guarana takes it from there:

```text
restore state -> plan -> build -> code -> verify -> remember
                  ^                              |
                  +--------- fix and retry <-----+
```

No `guarana:plan` prefix is required. The orchestrator detects the task and does
not create human-readable project specs just because work starts. It searches
project knowledge on demand and injects the active skill plus only eligible
current-project and Global preferences as a complete, budget-bounded payload;
specs are consulted selectively when relevant. Direct, one-hop related, and
reached superseded preferences retain separate trust groups.

## Why Guarana

| Problem | Guarana's answer |
|---|---|
| Agents start coding before understanding the task | Planning is the automatic entry point |
| Long runs lose their context | State, specs, decisions, and failures live on disk |
| "Done" is confused with "it runs" | Implementation and verification are separate stages |
| Failed checks lead to repeated mistakes | Verification failures route into debugging and re-verification |
| User preferences disappear between sessions | Categorized confirmed preferences from the current project and bounded global preferences are injected; other project knowledge stays on-demand |
| Prompts become bloated | Progressive disclosure injects only the active skill |

## Quick Start

### Requirements and support

- **Node.js 22 or newer.** CI validates Node 22.x and 24.x.
- **OpenCode:** Guarana targets OpenCode's plugin API. Package and host smoke
  tests are retired and are not release validation; see the [no-smoke policy and
  ordinary release checks](RELEASING.md).

### Install from GitHub (v1.5.0)

Guarana 1.5.0 is not published on npm. Clone the GitHub tag and link the local
CLI:

```bash
git clone --depth 1 --branch v1.5.0 https://github.com/leorsousa05/guarana.git
cd guarana
npm link
```

`npm link` registers the CLI from this local checkout globally; it does not
download a `guarana` package from npm or publish anything. Keep the cloned
checkout available while using the linked CLI.

Then install Guarana's skills and plugins:

```bash
guarana install
```

`guarana install` installs the skill suite and the OpenCode plugins that power
automatic orchestration, explicit memory decisions, and telemetry. Open a new OpenCode
session, then describe the work normally.

For a project-local installation:

```bash
guarana install --project
```

Check the installation:

```bash
guarana list
guarana plugin status
```

### Local dashboard

Run the dashboard from a project root:

```bash
guarana web
```

It opens `http://127.0.0.1:4200` and serves only on loopback. The dashboard
provides Overview, Activity, Runs, Specs, Workflow, Memory, Skills, and Settings.
Project switching is limited to server-allowlisted roots; “Add this project”
registers the project from which Guarana was launched, not a browser-supplied
path. Settings can manage Primary and Advisor models plus scoped Workflow and
web preferences without merging their existing configuration files. If the
bundled server dependencies are missing, the first launch repairs them with
`npm ci --omit=dev`.

Use `guarana web --port 4300` to select another port or `--no-open` to keep the
browser closed. Web preferences are stored separately in
`.guarana/web.json` for a project and `$XDG_CONFIG_HOME/guarana/web.json`
(normally `~/.config/guarana/web.json`) globally.

### Primary model defaults

Configure Primary with `guarana advisor set primary.provider <provider-id>` and
`guarana advisor set primary.model <model-id>`
(optionally `primary.variant`). Project settings override global settings for the
generated Guarana agent/profile defaults only. Explicit or remembered OpenCode
session model/variant selections prevail; Guarana does not force request options
or rewrite session selections. Advisor consultations remain optional.

## Automatic Workflow

The orchestrator persists its state in `.specs/state/workflow.json` and resumes
unfinished work across turns and sessions.

```text
idle
  |
  | natural task
  v
planning -> building -> coding -> verifying -> completed
                                      |
                                      | failed check
                                      v
                                  debugging
                                      |
                                      +----> coding -> verifying
```

Explicit commands remain available as an escape hatch:

```text
guarana:plan    guarana:build    guarana:code
guarana:verify  guarana:remember guarana:memory
guarana:skill-authoring guarana:memory-maintenance
guarana:debug   guarana:measure
```

## What Gets Created

On the first task in a project, Guarana creates only missing files and never
overwrites existing project content.

```text
.
├── .specs/
│   ├── README.md                    # master tracker
│   ├── state/
│   │   ├── project-state.md         # durable checkpoint
│   │   └── workflow.json             # live orchestrator state
│   ├── decisions/                   # append-only ADRs
│   └── features/<task>/              # task-specific feature spec
└── .guarana/memory/
    ├── nodes.jsonl                  # project knowledge and categorized preferences
    ├── edges.jsonl                  # graph relationships
    └── config.json
```

Project knowledge lives in a gitignored vault and is searched on demand. Only
confirmed project preferences with an `agent_behavior`, `workflow`, or
`communication` category are eligible for automatic injection; legacy
uncategorized project preferences and project decisions, bugs, solutions, and
refactors remain excluded. Standing user preferences live in the private global
vault. The current project's eligible preferences are ranked before Global
direct, related, and superseded candidates. Global preferences are ranked
direct before related before superseded, then essential before normal and
newest first within each group. Complete records are added while the compact
serialized payload fits the effective budget; a non-fitting record is skipped
without truncation and later smaller records are still considered.
Current-project, direct, related, and reached superseded preferences remain separate
trust groups; related context is exactly one relationship hop from the direct
group. Injection notices state injected and omitted counts, and no usable
budget fails closed with no preference text. Configure a positive-integer
budget with `guarana workflow set memory.preferenceInjectionBudgetTokens`
and clear it with `guarana workflow clear memory.preferenceInjectionBudgetTokens`.
New preferences use `agent_behavior`, `workflow`, or
`communication`; legacy category-less global preferences read as `general`.
UTF-8 serialized bytes compared with the token budget are an estimate, not exact
tokenization or remaining conversation capacity.
Normal tool activity remains telemetry and never becomes a memory atom.

## Skills

The built-in index labels each procedure with a topical category. Generated
skills are listed as compact metadata—name, category, scope, and description;
`skill_list` also returns a revision for safe updates. Their bodies are loaded
only when relevant. Category describes the subject; scope (`project` or `global`)
describes where a generated skill applies. Safe skill creation and updates require
a descriptor-handle namespace (`/proc/self/fd` or `/dev/fd`); unsupported platforms
fail closed instead of falling back to path-based writes. Updates use a per-skill
lock: concurrent attempts fail fast, so retry with a refreshed revision. If a
process crashes and leaves the lock, remove it only after confirming no update is active.

### Core

| Skill | Responsibility |
|---|---|
| `guarana:plan` | Restore state, define the goal, and select the next step |
| `guarana:build` | Run the Frame -> Run -> Verify -> Record lifecycle |
| `guarana:code` | Implement with read-before-edit and minimal diffs |
| `guarana:verify` | Independently validate the acceptance condition |
| `guarana:research` | Investigate evidence within read-only boundaries |
| `guarana:remember` | Maintain durable state and recover context |
| `guarana:memory` | Search, review, and manage the memory graph |

### Triggered Only When Needed

| Skill | Trigger |
|---|---|
| `guarana:debug` | A test fails or the run misbehaves |
| `guarana:measure` | Cost, telemetry, or budget health needs tuning |
| `guarana:skill-authoring` | Create or maintain a reusable generated skill |
| `guarana:memory-maintenance` | Audit or maintain durable project/global memory |

## CLI Reference

```text
guarana install [--project]
guarana update [--project]
guarana list [--project]
guarana uninstall [--project]

guarana plugin install [--project]
guarana plugin install --plugins-only [--project]
guarana plugin uninstall [--project]
guarana plugin uninstall --plugins-only [--project]
guarana plugin adopt <plugin-file> --accept-current [--project]
guarana plugin status [--project]

guarana advisor models [provider]
guarana advisor read [--project]
guarana advisor set <field> <id> [--project]
guarana advisor clear [field] [--project]
guarana advisor status [--project]

guarana web [--port N] [--no-open]

guarana memory <sub>
guarana memory init
guarana memory status
guarana memory search [term] [flags]
guarana memory export <file>
guarana memory import <file>
guarana memory compact [--threshold <n>]
guarana memory prune --keep <n>
guarana memory review --list
guarana memory review <id> --confirm --type <decision|bug|solution|refactor>
guarana memory review <id> --discard
guarana memory delete <id> --scope <project|global> --confirm
guarana memory --help
guarana memory -h

guarana specs validate [project-root] [--json]
guarana specs record --stdin
guarana specs record --file .specs/state/worker-specs-handoff.json
guarana specs --help
guarana specs -h

guarana workflow read [--project]
guarana workflow set <specs|verify|memory.autoInject|learningReview.enabled|learningReview.autoAccept> <true|false> [--project]
guarana workflow set memory.recall.<field> <value> [--project]
guarana workflow set memory.recall.triggers.<name> <true|false> [--project]
guarana workflow set advisor.consultationPolicy <manual|recommended> [--project]
guarana workflow set advisor.maxConsultationsPerTask <positive-integer> [--project]
guarana workflow set memory.preferenceInjectionBudgetTokens <positive-integer> [--project]
guarana workflow clear [specs|verify|memory.autoInject|memory.preferenceInjectionBudgetTokens|memory.recall.<field>|memory.recall.triggers.<name>|learningReview.enabled|learningReview.autoAccept|advisor.consultationPolicy|advisor.maxConsultationsPerTask] [--project]
guarana workflow --help
guarana workflow -h

guarana --help
guarana --version
```

Advisor commands list available OpenCode models, inspect or update scoped model settings,
and check managed command/profile health. Workflow settings support `specs`,
independent `verify`, and `memory.autoInject` for automatic injection of saved
memory preferences. `memory.recall.*` configures proactive, bounded recovery of
confirmed project decisions, bugs, solutions, and refactors; its triggers can be
enabled independently. Recall is separate from preference injection, so setting
`memory.autoInject` to `false` disables preference injection but leaves proactive
project-knowledge recall available. Clearing a setting restores inheritance or
its default. The
`memory.preferenceInjectionBudgetTokens` budget can be read, set to a positive
integer, or cleared; project values override global settings, and clearing a
project value restores global inheritance. `--project` selects the project
settings.
`learningReview.enabled` and `learningReview.autoAccept` independently default
to `false`; project values override global values. `advisor.consultationPolicy`
defaults to `recommended` (proactive recommendations, not unconditional
consultation) and may be set to `manual`. The positive integer
`advisor.maxConsultationsPerTask` defaults to `3`. These values can be read,
set, or cleared with `guarana workflow`; Dashboard Settings exposes the same
effective values and sources, with project overrides clearable to inherit.

When `learningReview.enabled` is true, Guarana may run one isolated learning
review only after successful verification completes a substantive task. Failed,
skipped, interrupted, trivial, or unchanged tasks are not reviewed. The review
receives a bounded sanitized summary and safe relative changed paths, not a
conversation transcript. Review failures do not undo task completion. Proposed
memories and skills remain subject to the approval queue unless the independent
`learningReview.autoAccept` setting is enabled.

The Dashboard Overview shows bounded recent Advisor and learning-review usage
history for the selected project. It displays outcome, provider/model and
available token/cost metadata; unknown values remain unknown rather than being
reported as zero. History is an allow-listed projection and excludes summaries,
changed paths, prompts, proposals, and transcripts. Advisor policy `recommended`
preserves proactive guidance without forcing a consultation; `manual` suppresses
proactive consultation recommendations, while explicit user requests remain
available. Advisor consultations are limited per workflow task and repeated
unchanged contexts are refused.

Memory search also accepts `--type <type>`, `--since <date|ms>`,
`--until <date|ms>`, and `--limit <n>`. `compact` accepts an optional
`--threshold <n>`. Legacy project preference, atom, and supernode records remain
available only through explicit legacy read/search paths; compact and prune
preserve them and neither create nor delete them. Confirming a legacy draft
requires explicit conversion to `decision`, `bug`, `solution`, or `refactor`;
the converted record can be edited with `--intent "..."` and/or `--tags a,b`.
OpenCode exposes `guarana_specs_record` to the `worker-specs` subagent for structured
handoffs. The CLI uses the same recorder. `specs record --stdin` reads a handoff from standard input;
`--file` reads and removes the fixed handoff file. `--help` and `--version`
also accept `-h` and `-v`, respectively.

For install, update, list, uninstall, and plugin operations, `--project` selects
project-local targets under the current working directory's `.opencode/`
instead of the user-level targets. Plugin `--plugins-only` install refreshes
plugins and engines while preserving native profiles; `--plugins-only`
uninstall removes only plugin files and their manifest group.

Memory commands always use `.guarana/memory/` under the current working
directory. A global `--project` before `memory` does not switch the memory
vault. For a memory search, put `--project HASH` after `search` to filter results
by project hash (for example, `guarana memory search "term" --project HASH`).

`guarana plugin adopt` is a deliberate ownership transition, not a force option.
It accepts exactly one allowlisted Guarana plugin filename and requires the
`--accept-current` acknowledgment, an existing valid manifest entry, a regular
plugin file with that plugin's Guarana marker, and bytes that differ from the
tracked hash. It updates only that manifest entry's SHA-256; plugin bytes and
other manifest entries are preserved. Review the current plugin bytes before
using it. Normal install and uninstall continue to reject tracked modifications
unless this command explicitly records their current hash.

## Project Layout

```text
skills/guarana/        OpenCode skill definitions
orchestrator/           Host-independent workflow engine
memory/                 Persistent graph and search engine
plugin/                 OpenCode host adapters
cli/                    Self-contained installer bundle
docs/reference/         AI Loop Engineering reference material
.specs/                  Project specification and decision record
```

The core skills, plugins, orchestrator, and memory engine are dependency-free.
The CLI bundles the skills, plugins, and engines needed to operate without this
repository being present afterward.

## Development

```bash
git clone https://github.com/leorsousa05/guarana.git
cd guarana
npm test
npm run check-cli
```

Synchronize canonical runtime sources to the CLI bundle:

```bash
npm run build
```

## Documentation

- [System of record](.specs/README.md)
- [Architecture](.specs/architecture.md)
- [Automatic orchestrator](docs/reference/orchestrator.md)
- [Memory model](docs/reference/memory.md)
- [Feature specifications](.specs/features/overview.md)
- [Human validation record](human-gate-validation.md)
- [Release process and 1.0 gate](RELEASING.md)
- [Changelog](CHANGELOG.md)

## Status

Guarana `1.5.0` is designated Stable for delivery through the repository source
and matching GitHub tag `v1.5.0`. npm publication and a formal LTS duration or
maintenance period are not part of this release.

## License

MIT
