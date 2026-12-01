# Feature spec: Guarana 1.6.1 full-worktree source candidate

**Status: SHIPPED**

## Goal
Prepare an unpublished, untagged Guarana 1.6.1 source candidate containing the entire agreed current nonignored worktree baseline, plus required 1.6.1 release metadata and this candidate's Specs records. After every candidate gate and fresh independent verification pass, first commit and push the exact full-worktree candidate normally to origin/main. Only after confirming that push's exact remote SHA, make a subsequent Specs-closeout-only Conventional Commit and normal push that records factual source-candidate shipment details. The primary independently confirms the second commit's SHA, final remote HEAD, and candidate ancestry after its push and reports those results outside that commit.

## Requirements
- Set the root package version to 1.6.1. Root README candidate metadata identifies 1.6.1 as an unpublished, untagged source candidate. Add a dated 2026-12-01 CHANGELOG entry under Fixed stating that new workflow tasks no longer reuse a prior verification condition, including direct workflow_tick and bundled CLI paths.
- Keep CHANGELOG [Unreleased] empty, preserve the historical 1.6.0 entry, and retain stable installation instructions targeting v1.5.0.
- Include every current modified, deleted, and untracked nonignored worktree path from the agreed baseline in the candidate, not only the workflow-condition correction. Also include required 1.6.1 release metadata and this candidate's required Specs records. Treat deleted paths as deletions in the candidate; do not omit or narrow the agreed baseline.
- Before commit, freeze and verify the exact final candidate path manifest against the agreed baseline plus required release metadata and Specs records. The inventory counts below are a baseline, not final counts after candidate metadata, builds, or Specs writes.
- Before any package-version, README, or CHANGELOG edit, this feature record must be TASKED and the corresponding TASKED tracker row must exist.
- Before commit, pass npm test, npm run build, npm run check-cli, Specs validation, git diff --check, and npm pack --dry-run --json as inventory only; do not create a tarball or install the package. Obtain fresh independent worker-verify PASS for the exact full-worktree candidate, not merely the workflow-condition correction.
- If any required gate or independent candidate verification fails, do not make the candidate commit or push. After all pass, make one normal Conventional Commit containing the exact verified full-worktree candidate and push it normally to origin/main.
- Immediately confirm the candidate push by checking the exact remote `origin/main` SHA. Only after that confirmation, use the fixed Specs recorder to update this release record and its tracker row to SHIPPED with the factual source-candidate commit SHA, its parent, normal push output, exact remote confirmation, candidate gates, and prohibited-action results. Make exactly two normal commits in total: first the full-worktree candidate, then a separate Specs-only Conventional Commit containing only `.specs/features/release/workflow-condition-source-candidate.md` and `.specs/README.md`, pushed normally. The closeout record must not contain its own commit SHA, final remote HEAD, or ancestry confirmation. After the closeout commit is created and pushed, the primary independently confirms its SHA/final remote HEAD and candidate ancestry from `git push`/`git ls-remote`, and reports those results outside that commit. Do not record unverified outcomes.
- Do not create a tag, npm publication or dist-tag, GitHub Release, formal package release, force push, or run retired smoke tests.

## Assumptions and scope
- The user selected the complete current nonignored worktree after being told the alternative would include current Dashboard/Memory source, UI/Specs, and image changes. This authorizes one 1.6.1 candidate containing that full scope, not only the workflow-condition fix.
- At baseline inventory, the repository was /home/arch/Projects/active/guarana on branch main; HEAD and origin/main both equaled 4246d169981e8d3a8fd756c63142a1a2119e4e9f, and no staged files existed. Git status listed 165 paths: 59 modified, 4 deleted, and 102 untracked. The tracked diff summary was 63 files, 5,439 insertions, and 630 deletions. Untracked content totaled about 12 MB; 61 image files totaled about 9.6 MB. These are baseline counts, not the final candidate manifest.
- The baseline worktree includes Dashboard Agent+Memory UI/telemetry, memory recall and hybrid-embedding settings/engines, CLI changes, workflow-condition reset, canonical/CLI assets, Specs, and visual image artifacts. The Specs tracker has multiple TASKED items as well as VALIDATED items; pending TASKED features are not thereby validated by this candidate.
- The root package version is 1.6.0. Root README and CHANGELOG identify 1.6.0 as unpublished and untagged; CHANGELOG [Unreleased] is empty, and stable install instructions target v1.5.0.
- The exact full-worktree source candidate was committed as `267ed33620a4305370f118124373a9e3fb892777` (`chore(release): prepare Guarana 1.6.1 full-worktree source candidate`), parent `4246d169981e8d3a8fd756c63142a1a2119e4e9f`. Normal push output was `4246d16..267ed33 main -> main`; immediately afterward, `git ls-remote origin refs/heads/main` matched the exact candidate SHA. A fresh independent worker-verify returned overall PASS (7/7) on the exact pre-commit candidate, covering the full staged manifest/chronology, metadata, gates, truthful statuses, screenshot review, and closeout plan.
- Final exact-candidate gates passed: `npm test` (1047/1047); `npm run build` (Vite 6.4.4, 1614 modules, CLI sync); `npm run check-cli`; extra CLI Memory tests (82/82); Specs validation (288 files, 116 features, 58 ADRs, 322 links, 0 issues); staged `git diff --check`; and inventory-only `npm pack --dry-run --json` (158 entries, required LICENSE/CHANGELOG/RELEASING present, no `node_modules` or tarball).
- Exploratory `npm run test:all` was nonblocking: 1378 passed, 1 failed, and 1 was skipped because unchanged-at-base `cli/dashboard/server/lib/lineage.test.js` imports the absent `cli/dashboard/web/src/lib/lineage.js`. Official `npm test` excludes that mirror and passed.
- The user's authorization covered the automatic GitHub Pages deployment triggered by the push. The observed `pages.yml` run was `46592793673`, event `push`, head SHA `267ed33620a4305370f118124373a9e3fb892777`, status `in_progress`; no deployment-success claim is made, and this is distinct from a GitHub Release or package publication.
- The source candidate is shipped on `main`, unpublished and untagged. No tag, npm publication/dist-tag, GitHub Release, formal package release, force push, or retired smoke test was performed. The prior verifier saw no local/remote v1.6.1 tag and no GitHub Release; `npm view` returned a caveated E404 and is not conclusive evidence of registry absence.
- The confirmed Guarana 1.5.4 precedent used candidate commit `1a5f61fcea54f03e6c01eea584ae60c9ef5a273c` (`chore(release): prepare Guarana 1.5.4 source candidate`) followed by a separate post-push closeout commit `c8db86b` (`docs(release): record Guarana 1.5.4 source shipment`). The later SHIPPED Specs closeout may record the earlier candidate's verified commit facts, but it cannot contain its own commit SHA; the primary confirms and reports that SHA and final remote ancestry after the closeout push.
- Budget: this bounded worker-specs record dispatch is capped at 8k tokens. ADR-005 defaults are main thread at most 8k steady-state tokens, worker-code 8k, worker-verify 4k, worker-debug 6k per dispatch, and 32k tokens / 15 minutes per outer-loop rotation; ADR-005 gives no worker-specs-specific dispatch number.
- Prepare the unpublished, untagged 1.6.1 source candidate from the entire agreed nonignored worktree baseline and its required release metadata and Specs records.
- Run all candidate gates against the exact frozen full-worktree candidate manifest. The baseline count is not a substitute for the final manifest.
- Commit and push the exact full-worktree candidate normally to origin/main only after its frozen manifest, gates, and fresh independent verification pass. Confirm the exact remote SHA before proceeding.
- After candidate-push confirmation, update this release record and its `.specs/README.md` tracker row with factual source-candidate SHA, parent, push output, exact remote confirmation, gates, and prohibited-action results. Then make and normally push the second and final normal Conventional Commit, containing only these two Specs paths. The record must not include the second commit's own SHA or its final remote HEAD/ancestry confirmation; after the push, the primary independently confirms and reports those facts outside that commit.
- Retain the existing workflow-condition correction and all other agreed worktree paths; do not narrow the candidate to selected hunks.

## Recorded chronology and frozen candidate manifest

### Pre-metadata chronology
Before the primary dispatched `worker-code` for release metadata, the Specs recorder completed this TASKED release record and its single full-worktree tracker row, whose Proof and Change cells were blank, and validation passed (288 files, 0 issues). Primary OpenCode session order is authoritative for this sequence. Independent corroboration: `/tmp/opencode/guarana-status.txt` was captured at `2026-12-01 06:01:01.778658750 +0000`; it has 165 status rows and SHA256 `31bf874a9d347ae29c39f074e60eb01b47908f03a41e4a16b09a1614a91e4bcf`, and shows `.specs/README.md` modified and this release feature record untracked, with no CHANGELOG entry. The root `package.json`, `README.md`, and `CHANGELOG.md` release-metadata edit timestamps are respectively `2026-12-01 06:04:45.567...`, `2026-12-01 06:04:45.568...`, and `2026-12-01 06:04:45.570...` +0000. Existing dirty content in package.json and README.md predated the snapshot; these later timestamps plus primary session order establish that the release-metadata edits followed the Specs record write, not that the entire files were clean at snapshot time. No timestamp for the worker result is asserted.

### Frozen baseline-to-candidate manifest comparison
This comparison was frozen before the candidate commit. Baseline unique path list: `/tmp/opencode/guarana-baseline-paths.txt` (165 lines; SHA256 `7670f54af690db65689a6d209688d0a6af637f37ebc47ce0568ce97c8903409a`). Frozen staged name/status manifest: `/tmp/opencode/guarana-final-staged-name-status.txt` (166 lines; SHA256 `f5dae409ec5589956cdb36f7bfaa4fc362176db7d0e69e4a3b97f6afd2d8188a`). Frozen staged path list: `/tmp/opencode/guarana-final-staged-paths.txt` (166 lines). Every baseline path is present; the only additional path is `CHANGELOG.md`. The four staged deletions are exactly `cli/dashboard/web/dist/assets/index-BWIlanum.js`, `cli/dashboard/web/dist/assets/index-ClYVWFid.css`, `dashboard/web/dist/assets/index-BWIlanum.js`, and `dashboard/web/dist/assets/index-ClYVWFid.css`. The exact 166 staged name/status rows follow; the manifest includes this release record and `.specs/README.md`, and adding text to those files does not change the path set.

#### Exact frozen staged name/status manifest appendix
```text
M	.specs/README.md
A	.specs/decisions/ADR-053-contextual-memory-recall.md
A	.specs/decisions/ADR-054-hybrid-memory-embeddings.md
A	.specs/decisions/ADR-055-observed-execution-manager-projection.md
A	.specs/decisions/ADR-056-active-role-nodes-and-skill-branches.md
A	.specs/decisions/ADR-057-live-role-lifecycle-and-safe-activity.md
A	.specs/decisions/ADR-058-role-only-memory-recall-attribution.md
A	.specs/features/dashboard/agent-memory-workbench.md
M	.specs/features/dashboard/dashboard.md
A	.specs/features/memory/hybrid-memory-embeddings.md
M	.specs/features/memory/memory.md
A	.specs/features/memory/recall-settings-ux.md
A	.specs/features/release/workflow-condition-source-candidate.md
M	.specs/state/known-issues.md
M	.specs/state/project-state.md
M	CHANGELOG.md
M	README.md
A	agent-memory-active-recent-desktop.png
A	agent-memory-active-recent-mobile.png
A	agent-memory-console-desktop.png
A	agent-memory-console-final-desktop.png
A	agent-memory-console-final-mobile.png
A	agent-memory-console-mobile.png
A	agent-memory-dark-mode-aa-review.png
A	agent-memory-dark-mode-review.png
A	agent-memory-execution-desktop-review.png
A	agent-memory-execution-mobile-review.png
A	agent-memory-horizontal-tree-live-desktop.png
A	agent-memory-horizontal-tree-live-mobile.png
A	agent-memory-horizontal-tree-mobile.png
A	agent-memory-light-modal-review.png
A	agent-memory-light-mode-aa-review.png
A	agent-memory-light-mode-review.png
A	agent-memory-neural-accepted-desktop.png
A	agent-memory-neural-accepted-mobile.png
A	agent-memory-neural-final-desktop.png
A	agent-memory-neural-final-mobile.png
A	agent-memory-neural-redesign-desktop.png
A	agent-memory-neural-redesign-mobile.png
A	agent-memory-neural-wide-desktop.png
A	agent-memory-neural-wide-mobile.png
A	agent-memory-observed-graph-desktop-dark-idle.png
A	agent-memory-observed-graph-desktop-light-idle.png
A	agent-memory-observed-graph-desktop-light.png
A	agent-memory-observed-graph-desktop-live-worker.png
A	agent-memory-observed-graph-mobile-light-idle.png
A	agent-memory-operational-final-desktop.png
A	agent-memory-operational-final-mobile.png
A	agent-memory-parent-fix-desktop-dark-idle.png
A	agent-memory-parent-fix-desktop-light-idle.png
A	agent-memory-parent-fix-desktop-live-dark.png
A	agent-memory-parent-fix-desktop-live-light.png
A	agent-memory-parent-fix-mobile-light-idle.png
A	agent-memory-parent-fix-mobile-live-light.png
A	agent-memory-persistent-slots-desktop-dark.png
A	agent-memory-persistent-slots-desktop-light.png
A	agent-memory-persistent-slots-mobile-light.png
A	agent-memory-topbar-modal-desktop-final.png
A	agent-memory-topbar-modal-desktop.png
A	agent-memory-topbar-modal-mobile-final.png
A	agent-memory-topbar-modal-mobile.png
A	agent-memory-topbar-polished-desktop.png
A	agent-memory-topbar-polished-mobile.png
A	agent-memory-topbar-refined-desktop-final.png
A	agent-memory-topbar-refined-desktop.png
A	agent-memory-topbar-refined-mobile-final.png
A	agent-memory-topbar-refined-mobile.png
A	agent-memory-tree-contrast-dark.png
A	agent-memory-tree-contrast-light.png
A	agent-memory-tree-final-desktop.png
A	agent-memory-tree-final-mobile.png
A	agent-memory-vertical-desktop-dark-live.png
A	agent-memory-vertical-desktop-light-live.png
A	agent-memory-vertical-fixed-desktop-dark-live.png
A	agent-memory-vertical-fixed-desktop-light-live.png
A	agent-memory-vertical-fixed-mobile-light-live.png
A	agent-memory-vertical-mobile-idle.png
A	agent-memory-vertical-mobile-light-live.png
M	cli/command-metadata.js
M	cli/command-metadata.test.js
M	cli/commands/memory-args.js
M	cli/commands/memory-args.test.js
M	cli/commands/memory.js
M	cli/commands/memory.test.js
M	cli/commands/workflow-args.js
M	cli/commands/workflow-args.test.js
M	cli/commands/workflow.js
M	cli/commands/workflow.test.js
M	cli/dashboard/server/app.test.js
M	cli/dashboard/server/lib/memory.js
M	cli/dashboard/server/lib/memory.test.js
M	cli/dashboard/server/routes/memory.js
M	cli/dashboard/server/routes/opencode.js
M	cli/dashboard/server/routes/opencode.test.js
M	cli/dashboard/server/routes/workflow.js
A	cli/dashboard/web/dist/assets/index-5XvFjqAR.js
D	cli/dashboard/web/dist/assets/index-BWIlanum.js
A	cli/dashboard/web/dist/assets/index-BxSVZCGO.css
D	cli/dashboard/web/dist/assets/index-ClYVWFid.css
M	cli/dashboard/web/dist/index.html
A	cli/memory/embedding-provider.js
A	cli/memory/hybrid-index.test.mjs
A	cli/memory/hybrid-memory.test.mjs
A	cli/memory/hybrid-ranker.js
A	cli/memory/recall-benchmark.mjs
A	cli/memory/recall-benchmark.test.mjs
A	cli/memory/recall.test.mjs
A	cli/memory/sidecar-contracts.js
A	cli/memory/sidecar-contracts.test.mjs
M	cli/memory/tools.js
A	cli/memory/vector-store.js
M	cli/orchestrator/state.js
A	cli/orchestrator/state.test.js
M	cli/orchestrator/workflow-settings.js
M	cli/orchestrator/workflow.test.js
M	cli/plugin/guarana-orchestrator.js
M	cli/plugin/guarana-telemetry.js
M	dashboard/server/app.test.js
M	dashboard/server/lib/memory.js
M	dashboard/server/lib/memory.test.js
M	dashboard/server/routes/memory.js
M	dashboard/server/routes/opencode.js
M	dashboard/server/routes/opencode.test.js
M	dashboard/server/routes/workflow.js
A	dashboard/web/dist/assets/index-5XvFjqAR.js
D	dashboard/web/dist/assets/index-BWIlanum.js
A	dashboard/web/dist/assets/index-BxSVZCGO.css
D	dashboard/web/dist/assets/index-ClYVWFid.css
M	dashboard/web/dist/index.html
M	dashboard/web/package-lock.json
M	dashboard/web/package.json
M	dashboard/web/src/App.jsx
A	dashboard/web/src/components/AgentMemory.jsx
A	dashboard/web/src/components/AgentMemory.test.mjs
A	dashboard/web/src/components/AgentMemoryDetailsModal.jsx
A	dashboard/web/src/components/AgentMemoryDetailsModal.test.mjs
M	dashboard/web/src/components/Memory.jsx
M	dashboard/web/src/components/Memory.test.mjs
A	dashboard/web/src/components/Settings.interaction.test.mjs
M	dashboard/web/src/components/Settings.jsx
M	dashboard/web/src/components/Settings.test.mjs
M	dashboard/web/src/components/Sidebar.jsx
M	dashboard/web/src/components/Sidebar.test.mjs
M	dashboard/web/src/style.css
M	docs-site/src/main.jsx
M	docs/reference/memory.md
A	memory/embedding-provider.js
A	memory/hybrid-index.test.mjs
A	memory/hybrid-memory.test.mjs
A	memory/hybrid-ranker.js
A	memory/recall-benchmark.mjs
A	memory/recall-benchmark.test.mjs
A	memory/recall.test.mjs
A	memory/sidecar-contracts.js
A	memory/sidecar-contracts.test.mjs
M	memory/tools.js
A	memory/vector-store.js
M	orchestrator/state.js
A	orchestrator/state.test.js
M	orchestrator/workflow-settings.js
M	orchestrator/workflow.test.js
M	package.json
M	plugin/guarana-orchestrator.js
M	plugin/guarana-orchestrator.test.mjs
M	plugin/guarana-telemetry.js
M	plugin/guarana-telemetry.test.mjs
```

## Acceptance criteria
1. Before the primary dispatched `worker-code` for release metadata, the Specs recorder completed this feature record as TASKED and exactly one corresponding TASKED tracker row whose Proof and Change cells were blank, and Specs validation passed (288 files, 0 issues). Primary OpenCode session order is authoritative; the independent status-snapshot and later metadata-edit timestamp corroboration is recorded above without claiming the full package.json or README.md files were clean at snapshot time.
2. The frozen pre-commit staged manifest has 166 exact name/status rows and contains every one of the 165 baseline paths; the only additional path is CHANGELOG.md, and the four stated staged deletions are represented as D. The source list hashes/counts and exact manifest appendix are recorded above.
3. Candidate metadata identifies 1.6.1 dated 2026-12-01 as unpublished and untagged; the dated Fixed note states the supplied stale-workflow-condition correction; [Unreleased] remains empty, historical 1.6.0 content is preserved, and stable installation instructions still target v1.5.0.
4. npm test, npm run build, npm run check-cli, Specs validation, git diff --check, and inventory-only npm pack --dry-run --json pass against the exact frozen full-worktree candidate, with no tarball or package installation; fresh independent worker-verify returns PASS for that candidate before commit.
5. If any required gate or independent verification fails, no candidate commit or push occurs. After all pass, exactly one normal Conventional Commit contains the exact verified full-worktree candidate and is pushed normally to origin/main; the exact remote candidate SHA is confirmed before closeout begins.
6. Only after candidate-push confirmation, the fixed Specs recorder updates this feature record and its `.specs/README.md` tracker row to SHIPPED with the factual source-candidate SHA, parent, push output, exact remote confirmation, gates, and prohibited-action results. The second and final normal commit is Specs-only and contains only those two Specs paths; it is pushed normally. The closeout record does not contain its own SHA, final remote HEAD, or ancestry result. After its creation and push, the primary independently confirms the closeout SHA/final remote HEAD and candidate ancestry with push/remote-ref evidence and reports those results outside the closeout commit.
7. No tag, npm publication or dist-tag, GitHub Release, formal package release, force push, or retired smoke test occurs.

<!-- guarana:record:start -->
Status: SHIPPED
Proof: Source commit 267ed33620a4305370f118124373a9e3fb892777 (chore(release): prepare Guarana 1.6.1 full-worktree source candidate), parent 4246d169981e8d3a8fd756c63142a1a2119e4e9f; normal push output 4246d16..267ed33 main -> main; immediate git ls-remote origin refs/heads/main exactly matched the candidate SHA.; Fresh independent worker-verify returned overall PASS 7/7 on the exact pre-commit candidate, covering full staged manifest/chronology, metadata, gates, truthful statuses, screenshot review, and closeout plan.; Final candidate gates: npm test 1047/1047; npm run build PASS (Vite 6.4.4, 1614 modules, CLI sync); npm run check-cli PASS; extra CLI Memory tests 82/82; Specs PASS (288 files, 116 features, 58 ADRs, 322 links, 0 issues); staged diff-check PASS; npm pack --dry-run --json inventory-only, 158 entries, required LICENSE/CHANGELOG/RELEASING present, no node_modules or tarball.; Exploratory npm run test:all was nonblocking: 1378 passed, 1 failed, 1 skipped because unchanged-at-base cli/dashboard/server/lib/lineage.test.js imports absent cli/dashboard/web/src/lib/lineage.js; official npm test excludes that mirror and passed.; User-authorized Pages run pages.yml 46592793673 was observed for push head 267ed33620a4305370f118124373a9e3fb892777 with status in_progress; no deployment-success claim, and it is not a GitHub Release or package publication.; Source is shipped on main, unpublished and untagged. No tag, npm publication/dist-tag, GitHub Release, formal package release, force push, or retired smoke test was performed. Prior verifier saw no local/remote v1.6.1 tag or GitHub Release; npm-view E404 was caveated and is not conclusive registry-absence evidence.
Change: none
<!-- guarana:record:end -->
