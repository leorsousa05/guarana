# Project State

Last updated: 2026-12-01T18:54:48.642Z

## Per-skill status
| Skill | Status |
|---|---|
| guarana:plan | SHIPPED |
| guarana:build | SHIPPED |
| guarana:code | VALIDATED — design/refactoring guidance update |
| guarana:verify | SHIPPED |
| guarana:remember | SHIPPED |
| guarana:debug | SHIPPED (optional, trigger-only) |
| guarana:measure | SHIPPED (optional, trigger-only) |
| guarana CLI | VALIDATED — update output polish |
| guarana dashboard | VALIDATED — reintroduced 2026-11-24; the 2026-11-05 removal remains historical; not SHIPPED |
| guarana memory | **VALIDATED** — final gate passed and hardening batch applied; separate memory-hardening follow-up independently verified PASS (8/8); prompt tests establish delivered trust policy, not live model obedience, and the 6,000-character limit applies to serialized records, not surrounding framing |
| guarana orchestrator | **SPECIFIED → IMPLEMENTED → VALIDATED** |
| Guarana native worker dispatch | **VALIDATED** |
| Guarana release readiness | **VALIDATED** |
| Guarana 1.0.0 candidate preparation | **VALIDATED** |
| Guarana automatic skill creation | **VALIDATED** |
| Guarana skill routing clarity | **VALIDATED** |
| Guarana optional model advisor | **VALIDATED** — UI criteria 11–14 and ADR-027 runtime proof |

## Current step
The Agent + Memory content-organization follow-up is VALIDATED, not shipped; fresh independent worker-verify passed all seven criteria and implementation checks passed (focused tests 56/56; npm test 1049/1049; build/CLI sync, check-cli, diff-check; pre-closeout Specs validation 288 files/0 issues). The widget visual-polish follow-up remains VALIDATED with shipping unconfirmed; successful-outcome/used-tool expiry remains TASKED; rectangular role tiles and pan/zoom remain VALIDATED, not shipped; active-role live timing remains unverified/blocked.

## Product scope update — Dashboard removal — 2026-11-05

The Dashboard web application, server, generated CLI assets, launcher command,
workspace dependencies, and current UI references were removed. The running
Guarana server on port 4200 was stopped. Project data, user data, and saved
settings were not deleted; historical Dashboard specifications and verification
receipts remain as archive records.

## Implementation checkpoint — Project-scoped preference injection — 2026-10-31

**VALIDATED, not SHIPPED.** Historical review failures remain distinct: an earlier review found stale record counts/ADR state; a subsequent review failed criterion 2 on overly literal R3 “not read” wording (worker-debug classified it as an acceptance-wording mismatch, not a product defect) and criterion 6 on lower-section stale memory-skill guidance; the latest pre-correction review failed criterion 6 on top-level/usage/all-or-nothing memory-skill contradictions. The selected-vault clarification and canonical/CLI memory-skill documentation correction are complete. Fresh final independent `worker-verify` returned overall PASS (8/8) after all corrections. It independently reran `npm test` (721/721), `npm run check-cli`, `npm run specs:validate -- --json` (`{"ok":true,"filesScanned":261,"featureSpecs":101,"adrs":48,"linksChecked":300,"issues":[]}`), and `git diff --check`; all passed. The verifier did not rerun the asset-writing build; the primary's post-correction `npm run build` passed (Vite 60 modules and canonical-to-CLI synchronization, including the skill). Tests used synthetic fixtures only; actual project and Global vaults were not inspected or mutated, and all 18 supplied candidate entries remain Global. No commit, push, publish, tag, deployment, runtime install, or shipping occurred. Receipt: `.specs/changes/2026-10-31-project-scoped-preference-injection.md`.

## Bounded feature validation — Dashboard Overview operational workbench — 2026-10-24

**VALIDATED, not SHIPPED.** Fresh independent `worker-verify` returned overall PASS on all 8 criteria and reran the listed gates successfully. Primary focused Overview + Workflow tests passed 17/17; `npm test` passed 622/622; `npm run build` (including CLI sync), `npm run check-cli`, pre-record `npm run specs:validate` (227 Markdown files, 89 feature specs, 39 ADRs, 249 local links, 0 issues), and `git diff --check` passed. Synthetic browser proof used fixtures only at 1440x900 and 375x812; no real session or memory data. No API/data/schema/plugin change, deployment, or shipping occurred. Details: `.specs/changes/2026-10-24-dashboard-overview-operational-workbench.md`.

## Bounded feature validation — Dashboard Overview roadmap bottom section — 2026-10-24

**VALIDATED, not SHIPPED.** Fresh independent `worker-verify` returned overall PASS on all three criteria. Focused Overview tests passed 3/3; `npm test` passed 619/619; build and CLI sync, `npm run check-cli`, `npm run specs:validate`, and `git diff --check` passed. Browser evidence at 1440px and 375px passed using aggregate-only synthetic fixtures; tablet behavior is supported by responsive CSS, but no tablet screenshot was captured. No API/data/schema changes, Specs.jsx Roadmap changes, deployment, or shipping occurred. Details: `.specs/changes/2026-10-24-dashboard-overview-roadmap-bottom-section.md`.

## Bounded feature validation — Dashboard Activity OpenCode running status — 2026-10-24

**VALIDATED, not SHIPPED.** Fresh independent `worker-verify` overall PASS (5/5), focused tests 13/13, `npm test` 617/617, Dashboard build and CLI sync, `npm run check-cli`, `git diff --check`, sanitized runtime count 1, and 375×812 browser/accessibility proof passed. This closes the local source feature and its bounded runtime proof only; the separate Activity lifecycle telemetry/deployment work remains TASKED/BLOCKED. No plugin/profile/install/reload/restart action, raw telemetry capture, or shipping occurred. Details: `.specs/changes/2026-10-24-dashboard-activity-opencode-running-status.md`.

## Dashboard redesign final validation — 2026-10-11

Independent `worker-verify` PASS against the actual CLI-served combined bundle covers Overview, Activity, Runs, Specs, Workflow, Memory, Skills, and Models at 375x812 and 1440x900. Document/body widths equal the viewport; active `aria` navigation matches; no console, page, or API errors or secret leaks were observed. Route interactions and evidence are detailed in `.specs/changes/2026-10-11-dashboard-redesign.md`; full results are in `/tmp/opencode/dashboard-actual-cli/final-results.json`.

`npm test` passed 439/439 on Node 24.20 and Node 22.23.3; `npm run build` and CLI sync, `npm run check-cli`, `npm pack --dry-run --json` (122 entries, no packaged `node_modules`, required assets present), and `npm run smoke:pack` passed. The independent specs validator passed with 154 files and 0 issues. The subsequent `specs record` validator passed with 155 files and 0 issues after adding this dated record. Fixture APIs were mocked and existing API semantics retained. Overall dashboard status is **VALIDATED, not SHIPPED**; latest-stable OpenCode host smoke is a separate release-only pending gate.

## Closed bounded checkpoint — package/memory documentation (criterion 68)
Independent worker-verify PASS (4/4) confirms the package contains 122 files and no `node_modules` path while retaining required docs/bin/CLI/dashboard assets; local dependencies remain intact. The help/docs accurately explain the current-working-directory memory vault and project-filter syntax. `npm run check-cli`, package dry-run, relevant help tests (20/20), `npm run smoke:pack`, and specs validation (149 files, 221 links, 0 issues) passed. This closes only the bounded package/memory-documentation slice; it does not validate or ship the overall CLI refactor.

## Current final gate checklist — CLI refactor
Overall status is VALIDATED. Final independent worker-verify overall PASS covers the logical AND of criteria 1–75 with no blockers; ADR-031 is appended and criterion 5 is satisfied. `npm test` PASS (508/508) on Node 24.20.0 and Node 22.23.3; `npm run check-cli` PASS; `npm pack --dry-run --json` PASS (123 files, no packaged `node_modules`, required assets present); `npm run smoke:pack` PASS; focused tests PASS (80/80); `git diff --check` PASS; specs validator PASS (185 files, 67 features, 31 ADRs, 207 links, 0 issues). The final verification reconciled the prior implementation receipts, including criteria 38, 49, 60–61, 65, 68, and 71; those milestone records remain historical. OpenCode host smoke is N/A because it is release-only. No release or SHIPPED claim is made. Preserve the stale Advisor test-contract caveat in known issues.

## Previous validated correction — Activity root selection
**Activity root-selection correction (2026-10-08) — VALIDATED.** `rootSessionFrom()` filters child sessions, chooses an observed busy/running root first, and otherwise uses greatest `end`/last activity rather than start order. Advisor call lookup remains scoped to that root's `parentSessionID`. Focused Activity tests pass 2/2. Independent worker-verify `ses_ee14cc5aaffexxrn2km3Um7Tuf` passed Chromium 375×812 with helper roots and an Advisor child ordered ahead of the actual root; it showed the busy root, correct Advisor call/model, root-only memory/events, modal history/Escape/backdrop/focus behavior, and no overflow. Screenshot: `/tmp/opencode/activity-root-fix-375.png`. Full suite/build/CLI/spec checks passed; see `.specs/changes/2026-10-08-activity-root-selection.md`.
**Dashboard real-time Activity view (2026-10-08) — VALIDATED.** The `#/now` route is labeled Activity; paired root/Advisor work areas, workflow flow, safe recent activity, root-injected memory, and Advisor history modal are independently verified. Runtime instrumentation supplies busy/session and Advisor dispatch/completion evidence; Models remains configuration-only. Worker-verify `ses_ee1646f18ffe9eLPHP4MpHYGNx` passed rendered 375px checks, root selection when the child is newer, busy status, memory filtering, modal Escape/backdrop close and focus restoration, no raw error display, and no overflow. `npm test` 264/264, build/sync, check-cli, specs validation, and diff check pass. Proof: `.specs/changes/2026-10-08-live-activity-view.md`.

## Previous task — Advisor runtime proof (validated)
**Advisor runtime proof (2026-10-08) — VALIDATED with live child execution.** After refreshing project plugins and reloading OpenCode, a native Advisor Task returned child session `ses_ee18381a9ffe1ZVwyYLf4B7FVu`. Telemetry contains completed `advisor-execution` events linked to parent `ses_ee39ce5c0ffeA5wDL8irBmzskV`, with observed `providerID=openai`, `modelID=gpt-5.6-luna`, `variant=xhigh`; these match project configuration. The child emitted multiple completed assistant turns, each recording the same model/variant. Independent 375px panel, telemetry/API/source tests, full suite/build/check-cli/spec checks pass. No provider-side attestation beyond OpenCode child message metadata is claimed.

## Previous task — Advisor Models UI/variant follow-up (validated)
**Advisor Models UI/variant follow-up (2026-10-08) — VALIDATED.** Primary/Advisor provider/model searches and one editable variant listbox per role are independently verified. Primary selected `medium` into the exact OpenRouter model and saved it unchanged; Advisor model lookup 503 remained non-blocking, custom `custom-r` saved, and blank omitted the variant. At 375px the open list has no overflow; 1280px retains two role columns. Criteria 11–14 passed; fixture-backed profile proof preserves exact IDs/variants. Real OpenCode/auth is unavailable on this host. Full suite/build/check-cli/spec validation pass; final proof is `.specs/changes/2026-10-08-advisor-models-variant-listbox.md`.
**Earlier harness diagnostic (superseded):** A temporary primary-context harness initially showed no second PUT after its first save; worker-debug `ses_ee1f53218ffekoUraq6DEAlHZe` found the element listeners were stale, so this did not establish a product defect.
**Earlier verifier attempts (superseded by the PASS evidence above):** Sessions `ses_ee1f11a97ffe0XioqPMDXisKV6`, `ses_ee1ec9296ffePpmXosBwzDH5VF`, `ses_ee1e2db2bffexrC5F4NV4gM6sF`, and related worker-debug sessions had incomplete screenshot, fixture, or hit-target evidence. The completed Primary and Advisor runs recorded below supersede those attempts.

**Acceptance:** Criteria 11–14 in `.specs/features/orchestrator/advisor-flow.md`: exact ID round-trip; searchable provider/model controls; one editable variant input per role with model-specific OpenCode suggestions and custom manual values; no duplicate input or explicit default option; accessible 375px ledger layout and independent proof. Base criteria 1–10 remain validated.

**Scope:** Rework Models page UX: searchable provider/model comboboxes, clear role hierarchy, exactly one searchable/editable variant input per role with an accessible OpenCode-backed suggestion list and custom values, tests, ADR-025/026 and proof/change. Preserve ledger palette/type/hairline rules, credential boundary, ordinary chats, and advisor runtime.

**Browser smoke:** Playwright against Vite with mocked API selected OpenRouter model `~anthropic/claude-fable-latest`, variant `xhigh`, and OpenAI `gpt-6-luna`; captured exact save payload. At 375px: document width 375, no overflow, two variant inputs total, no explicit default choice, all form controls within viewport. At 1280px the two role sections render side by side. Screenshots: `/tmp/opencode/models-redesign-375.png` and `/tmp/opencode/models-redesign-1280.png`. This is implementation smoke only, not real OpenCode/profile verification.

**Pending writes:** Independent verification of `worker-specs` remains pending. The previously pending Advisor reason live capture is validated in `.specs/changes/2026-10-08-advisor-consultation-reason.md`. Release/tag decision remains separate.

**Previous checkpoint:** `guarana update` CLI presentation (2026-10-08) validated; proof in `.specs/changes/2026-10-08-cli-update-presentation.md`.

## Previous checkpoint — Guarana 1.0.0 candidate (2026-10-07)
Validated before this task: the post-bootstrap-fix release gate, final archive, provider-backed smoke, plugin/status/dashboard checks, and uninstall passed. Independent worker-verify `ses_ee737f1aaffeL1oEwBUZ1AeEs8` passed five release criteria. Candidate remains local, unpublished, and untagged. Detailed evidence is in `.specs/features/release/release-candidate-1.0.0-smoke.jsonl` and `.specs/changes/2026-10-07-release-candidate-1.0.0.md`.

## Checkpoint
- Models page-wide UX/UI/DX overhaul is VALIDATED as of 2026-10-09.
- Goal: Record the final independent verification of the Models page overhaul.
- Independent worker-verify passed all nine criteria, including live Playwright/Chromium proof at 375x812; the earlier criterion-8 failure is superseded while its history remains in the feature record.
- The provider/model mismatch guard and event-level regression coverage are complete. A different project Provider without an explicit project Model blocks save; same-provider inherited Model is allowed; catalog selection or manual-ID confirmation clears the guard. No API change was made.
- Browser proof confirms 375px document/body width, 351px content scroll/client widths for the Models sections and discovery areas, stacked grids, no clipped Models descendants, visible keyboard focus, polite status announcement, and reduced-motion behavior. Global navigation's horizontal scrolling is intentional; page content does not overflow.
- Detailed proof and check outcomes: `changes/2026-10-09-models-page-overhaul.md`. Shipping was not confirmed; status is VALIDATED, not SHIPPED.
- Budget: ADR-005 defaults.
- Pending writes: none.

## Proofs that exist
Task-1 proofs for all 7 skills in `.specs/features/guarana/proofs/`; all acceptance criteria mapped; worker-verify PASS on every skill. CLI acceptance: 6/6 checks PASS (recorded in changes/2026-08-21-cli.md). Release readiness evidence is in `changes/2026-10-02-release-readiness.md`; 1.0.0 candidate evidence and revalidation follow-up are in `changes/2026-10-07-release-candidate-1.0.0.md` and `features/release/release-candidate-1.0.0-smoke.jsonl`. Spec lifecycle write proof: `changes/2026-10-03-spec-lifecycle-writes.md`. Automatic skill-creation proof: `changes/2026-10-05-automatic-skill-creation.md`, `changes/2026-10-05-skill-trigger-guidance.md`, and validated routing clarity in `changes/2026-10-07-skill-routing-clarity.md`. Native Task worker dispatch proof is in `changes/2026-10-07-native-task-worker-dispatch.md` and `features/orchestrator/subagent-dispatch-smoke.jsonl`. Dashboard skill-scope count proof: `changes/2026-10-05-dashboard-skill-scope-counts.md`.

## BLOCKED
Final 1.0.0 candidate is validated; publishing/tagging remains a separate maintainer action. Budget numbers remain ADR-005 defaults pending human override (deferred Rule-0 item, recorded).

## Browser gate checkpoint — Dashboard project selection and Memory separation — 2026-10-26

Fresh independent `worker-verify` passed project-selection-and-memory-drafts
criterion 10 and memory/project-knowledge-and-user-preferences-separation
criterion 12 using synthetic fixtures and real Chromium at 375x812 and
1440x900. Coverage included project selection and Drafts review, typed
confirmation, irreversible discard, keyboard/focus/accessibility, and no
viewport overflow. No real vault or provider data was used. Evidence:
`/tmp/opencode/guarana-final-browser-gates/verification.md`, `report.json`,
`request-audit.json`, and report-referenced screenshots including
`drafts-focused-375.png` and `drafts-focused-1440.png`.

The same verifier reports `npm test` PASS (658/658), production build and CLI
sync PASS, `check-cli` PASS before and after build, candidate specs validation
PASS (245 files, 96 feature specs, 44 ADRs, 278 links, 0 issues),
`npm run specs:validate -- --json` PASS, `npm run audit` PASS (zero
vulnerabilities), and staged/unstaged/untracked diff-check PASS. Candidate
HEAD and `origin/main` both equal `d976ddf76a1c7e354b4dbe734ab05caad8e43d85`
with zero divergence. No commit, push, tag, or npm publication occurred;
original-checkout byte-preservation evidence remains unresolved. These are
criterion-level verification results and do not assert an overall release or
shipping status.
