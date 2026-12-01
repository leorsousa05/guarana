# Feature spec: Dashboard Agent + Memory workbench

**Status: VALIDATED**

## Goal
Give users one clear visual place to watch code-agent activity and Memory Recall work.

## Requirements
- Add a dedicated Operation workspace destination named Agent + Memory at #/agent-memory; retain settings start-page option and valid deep linking.
- On desktop, visualize actual root and child agent sessions and only observed session-to-injected-memory relations from existing /api/memory/injections. Show actual memory graph edges only; fabricate no links. Provide safe details on selection.
- Show live engine flow/history from existing sanitized /api/memory/recalls, including lexical, semantic, and relation source counts; selected, injected, and discarded counts; and provider, strategy, fallback, index, and latency when available.
- Do not expose raw prompts, tasks, reasoning, or raw IDs. Do not imply agent-to-recall correlation because the recall projection has no session ID.
- Show each session node's last observed timestamp using its existing `end ?? start` fields, with a compact readable date/time and an accessible name; render missing timestamps as unavailable. Do not filter sessions.
- Keep the map's active group limited to sessions whose reported status is `busy` or `running`, matching Activity behavior. Show every other observed session, including `created`, `idle`, `retry`, terminal, and missing-status sessions, in a separate Recent sessions list sorted by `end ?? start` descending. Show 12 initially and append 12 per accessible Show older action until all observed recent sessions are viewable. Preserve reported status; do not call a session stopped unless that is its reported status. When a session leaves the busy/running summary it moves to Recent and remains on the dashboard. Preserve observed counts and map links, expose safe status and last-observed timestamp in recent rows, and do not guess subagent/root identity or change APIs/telemetry.
- When `parentSessionID` is absent, use a neutral session label rather than claiming the session is a root; retain the child label only when `parentSessionID` is actually provided. Do not infer subagent identity or change APIs/telemetry.
- Poll through existing app refresh behavior. Animate only observed data changes and respect reduced-motion preferences.
- Use existing same-origin APIs only; make no backend, schema, privacy-contract, or plugin changes. Keep Activity and Memory pages and injection-list behavior.
- Use a dark graph/map visual direction with Guarana botanical green, amber, and terracotta accents; Space Grotesk and IBM Plex Mono; avoid generic cards and gradients. Make the map the main focal plane with a side inspector and compact engine process strip; stack these on mobile.

## Assumptions and scope
- The existing same-origin API projections contain the sanitized fields specified; render unavailable values truthfully when optional fields are absent.
- Browser verification used 25 sessions. Each session node displays compact date/time from `end ?? start` in its accessible name; missing timestamps are unavailable. Missing `parentID` is labeled neutrally as Agent session in the node and inspector; Child appears only when `parentSessionID` is provided. No inferred or filtered subagent status.
- Dates are displayed as requested; session filtering is not requested.
- Final independent verification: **Final verdict: PASS**. Exact proof phrase: **Fresh independent worker-verify PASS**. Criterion 10 PASS: timestamps are exposed accessibly; criterion 11 PASS: neutral parent label; criterion 12 PASS: desktop/mobile screenshots and spacing. Gates pass: `npm test` 990/990; build with Vite 6.4.6 and `sync-cli`; `check-cli`; specs validation 283 Markdown / 0 issues; diff-check; production browser at 1440x900 and 375x812 with 25 nodes, zero overlap, no horizontal overflow, accessible timestamps, and neutral inspector.
- Dedicated Dashboard Operation Agent + Memory workspace and its route/navigation/settings integration.
- Responsive visualization, safe selection details, and focused regression/browser coverage.

## Acceptance criteria
1. The Operation workspace exposes Agent + Memory at #/agent-memory; direct deep links and the Settings start-page option resolve to it, and existing Activity and Memory routes remain available.
2. At 1440x900, the main map visualizes actual root/child agent sessions and only observed session-to-injection relations from /api/memory/injections; memory graph edges match actual API edges, and selecting items shows safe details without fabricated links.
3. The engine flow/history displays observed lexical, semantic, and relation source counts; selected, injected, and discarded counts; and available provider, strategy, fallback, index, and latency fields from /api/memory/recalls. Event selection reflects actual returned events.
4. Rendered content contains no raw prompt, task, reasoning, or raw ID. No UI or accessibility text claims an agent-to-recall relation, since recall projection contains no session ID.
5. Refresh uses existing app polling; motion occurs only after observed data changes and is disabled or reduced according to prefers-reduced-motion.
6. At 1440x900 and 375x812 the layout is usable without horizontal overflow; mobile stacks the map, inspector, and process strip. Keyboard operation, visible focus, and accessible names/semantics pass.
7. Loading, error, empty, and unavailable states distinguish the actual data conditions without inventing activity or relationships.
8. Existing Activity and Memory destinations and injection-list behavior remain unchanged; only existing same-origin APIs are used, with no backend, schema, privacy-contract, or plugin changes.
9. Focused tests, browser checks at 1440x900 and 375x812, root test suite, root build, CLI check, specs validation, and diff check pass; no shipping or validation claim is made before those checks run.
10. Each displayed session exposes its last observed `end ?? start` date/time visibly and in its accessible name; missing timestamps are identified as unavailable.
11. Sessions without `parentSessionID` are not presented as confirmed roots; child labeling occurs only when that field is provided. Session counts and observed relations remain unchanged, with no filtering based on guessed subagent identity.
12. The timestamp and neutral-label presentation remains usable at desktop and mobile sizes and passes focused tests and browser checks.
13. With busy, running, created, completed, and unknown-status fixtures, only busy/running sessions appear in the active graph; every other observed session appears in Recent sorted by `end ?? start` descending, retains its reported status and safe last-observed timestamp, and is not described as stopped unless reported that way.
14. Recent sessions initially shows 12 entries; accessible Show older appends 12 at a time until all observed recent sessions are viewable. Desktop and mobile browser checks confirm both the map and separate history remain usable, with counts and map links preserved and no guessed root/subagent identity or API/telemetry changes.

## Follow-up redesign: neural landscape

The user says the current vertical/sparse layout is far from the desired presentation and wants an interface that feels like a brain working. The approved visual direction is `Rede cerebral abstrata`: an organic neural field without a literal brain illustration, combined with `Rede + atividade`: a central canvas plus an activity/timeline band.

### Requirements
- Redesign the focal map as a visually richer, brain-like neural network, replacing the sparse vertical map presentation.
- Use the approved abstract organic neural field and central-canvas-plus-activity/timeline composition.
- Retain existing same-origin APIs only. Do not expose raw session IDs, prompts, tasks, or reasoning; do not fabricate edges or agent↔recall correlations.
- Only sessions reported busy/running appear in the active map; all other observed runs remain in Recent with reported status/time and 12-item pagination.
- Preserve responsive/mobile behavior, keyboard/accessibility, and reduced-motion support.

### Acceptance criteria
1. At desktop 1440x900, the primary map reads as a dense, organic neural landscape with multiple spatial regions and a clear focal presence, not a narrow vertical stack or sparse column.
2. Visible agent/memory/session edges correspond only to observed parent, injection, and graph edges. Any non-data brain contours/background are clearly decorative and do not suggest fabricated relationships.
3. The activity/timeline surface makes real statuses and observed recall events legible without claiming session correlation.
4. Existing recent-session history/status/privacy APIs remain intact.
5. At 375x812, the neural field and activity details adapt without horizontal overflow, with keyboard/accessibility/reduced-motion respected.
6. Focused tests, root tests, build/CLI, specs validation, diff-check, and browser checks pass.

### Validation proof

Fresh independent `worker-verify` overall PASS for all six redesign criteria. Focused tests: 19/19; `npm test`: 1000/1000; build, CLI sync/check, specs validation, and diff-check passed. Accepted desktop (1440x900) and mobile (375x812) screenshots show a full-width bilateral neural field, 8 memory nodes and 0 active sessions, with 0 overlaps and no overflow. Recent history pagination verified 12→24. VALIDATED, not shipped. The candidate worktree was non-clean with unrelated pre-existing changes; no commit or deploy occurred.

<!-- guarana:record:start -->
Status: VALIDATED
Proof: Fresh independent native worker-verify returned overall PASS, all 7/7 criteria.; All five widgets were internally reorganized, not merely retitled or given icons; execution/Subagents were source-backed and safe, private tool/output sentinels were absent, Recent sessions were ordered and historical with pagination exercised 12→15, memory grouping/selection and keyboard/Escape/focus behavior passed, and Recall remained independent with unlisted/private fixture data suppressed.; Desktop 1440×900 grid measured 218/866/231px without overflow; mobile 375×812 used one 306px column with 375px document width and no horizontal overflow. Both themes, Fit graph, reduced motion, 3px keyboard focus, modal, and pagination passed.; Focused tests passed 56/56; full npm test passed 1049/1049. The full suite emitted nonfatal WebSocket port-in-use lines and a Node module-type warning.; npm run build passed with canonical CLI bundle sync; npm run check-cli and git diff --check passed. Pre-closeout Specs validation passed with 288 files and 0 issues.; Source changes were limited to dashboard/web/src/components/AgentMemory.jsx, dashboard/web/src/components/AgentMemory.test.mjs, and dashboard/web/src/style.css; build refreshed hashed assets in both dashboard/web/dist and cli/dashboard/web/dist. No backend/API/server/schema paths changed.
Change: none
<!-- guarana:record:end -->

## Follow-up redesign: brain-screen navigation and details

### Requirements
- On `#/agent-memory` only, replace the existing dashboard sidebar with a horizontal topbar containing the existing dashboard navigation. Every navigation destination remains functional; all other routes retain the sidebar. Keep the visual treatment within the existing Fieldstation colors, typography, and brand.
- Replace the below-map selection inspector with an accessible modal showing the selected node's existing safe details. Close via close button, Escape, or backdrop; trap keyboard focus while open and restore focus to the opener. Do not expose raw IDs, prompts, tasks, or reasoning.
- Toasts are optional for meaningful transient feedback; simple node selection must not trigger a redundant toast.
- Keep the topbar, modal, and brain field usable at 1440x900 and 375x812 without horizontal overflow; provide accessible names/focus and respect reduced motion.
- Preserve observed-only data and edges, active-versus-Recent classification and pagination, existing APIs, and unrelated routes.

### Assumptions and scope
- The topbar is scoped to `#/agent-memory`, as the request applies the navigation change while on that screen.
- The selection details currently displayed below the map are the details to present in the modal.
- Existing implementation facts: `App.jsx` renders `<Sidebar>` beside `.app-content`; `AgentMemory.jsx` renders the inspector `<aside>` below the full-width map; Runs/Specs have modal patterns; `style.css` contains the project shell palette.

### Acceptance criteria
1. Only `#/agent-memory` uses the horizontal dashboard-navigation topbar; every navigation destination works, other routes retain their sidebar, and the appearance remains within the Fieldstation colors, typography, and brand.
2. Selecting a brain node opens a modal with its existing safe selection details instead of a below-map inspector. The modal has an accessible name, close button, Escape and backdrop dismissal, keyboard focus trap, and focus restoration; no raw IDs, prompts, tasks, or reasoning appear.
3. Simple node selection produces no redundant toast; any toast is limited to meaningful transient feedback.
4. At 1440x900 and 375x812, the topbar, modal, and brain field have no horizontal overflow; accessible names and focus work and reduced-motion preferences are respected.
5. Existing observed-only data/edges, active-versus-Recent classification and pagination, APIs, and unrelated routes remain unchanged.
6. Focused and root tests, build/CLI checks, specs validation, diff-check, and browser checks pass.

### Validation proof

Fresh native independent `worker-verify` overall PASS for all six follow-up criteria. On `#/agent-memory`, the Fieldstation topbar is route-only and other routes retain the sidebar. Selecting a node opens an accessible, privacy-safe modal in place of the below-map inspector; Escape/backdrop dismissal, Tab focus trap, and focus restoration passed. Desktop verification at 1440px confirmed a single flexible shell column and 1250px map; mobile at 375px confirmed a 291px map and no overflow. Focused tests passed 21/21; root tests passed 1001/1001; Vite build passed with 64 modules; CLI sync/check, specs validation (283 Markdown files, 115 feature specs, 54 ADRs, 312 links), and diff-check passed. Screenshots: `agent-memory-topbar-modal-desktop-final.png` and `agent-memory-topbar-modal-mobile-final.png`. VALIDATED, not SHIPPED; candidate HEAD `4246d16`, non-clean worktree with task and prior unrelated changes, no commit or deploy.

## Follow-up: Fieldstation topbar hierarchy

The inspected `agent-memory-topbar-modal-desktop-final.png` shows dashboard destinations compressed into a tiny uppercase row, legacy sequential numbers cluttering links, workspace grouping labels hidden, and the active marker reduced to a thin border. The user described the topbar as looking very bad, including on desktop. This follow-up addresses hierarchy and legibility rather than a narrow styling tweak, while staying recognizably close to current Fieldstation branding. It is a focused visual navigation refinement, not a broad page redesign.

### Requirements
- On `#/agent-memory` at 1440x900, visibly separate the brand from the existing Operation, Knowledge, and Settings groups; keep group headings visible; render readable sentence-case navigation labels without microtext/all-caps treatment; remove decorative destination numbering; provide a clearly contrasted active route; use deliberate spacing and prevent horizontal overflow.
- Keep every current destination functional and keyboard-accessible, with correct `aria-current`; leave the vertical sidebar unchanged on all other routes.
- At 375x812, keep navigation intentionally usable and every destination reachable; prevent document horizontal overflow; retain focus indicators and existing reduced-motion behavior.
- Keep existing Fieldstation colors, mark, and typography. Do not redesign unrelated header or brain content/modal.
- Treat screenshot review at desktop and mobile as acceptance evidence alongside tests, build/CLI, specs validation, diff-check, and independent `worker-verify` PASS.

### Assumptions and scope
- Use horizontal navigation with explicit workspace group labels and a stronger active destination; do not introduce a new navigation system or API.
- No toast behavior is required.
- Candidate worktree: `/home/arch/Projects/active/guarana`, HEAD `4246d16`, non-clean due current prior feature work; unrelated changes are not attributable to this follow-up.

### Acceptance criteria
1. On `#/agent-memory` at 1440x900, the brand and Operation, Knowledge, and Settings groups are visibly distinct, group headings stay visible, labels are readable sentence case, destination numbering is absent, the active route has clear contrast, and spacing causes no horizontal overflow.
2. Every current destination remains functional and keyboard-accessible with correct `aria-current`; all other routes retain the existing vertical sidebar unchanged.
3. At 375x812 every destination is reachable in an intentionally usable responsive navigation, with no document horizontal overflow, visible focus indicators, and unchanged reduced-motion behavior.
4. Existing Fieldstation colors, mark, and typography remain; unrelated header and brain content/modal are not redesigned.
5. Tests, build/CLI, specs validation, diff-check, and desktop/mobile screenshot review pass; independent `worker-verify` returns PASS.

## Follow-up: evidence-first operational activity map

### Goal
Replace the static Agent + Memory field map with an evidence-first operational view where actual agent work and interactions are visible without inventing activity or relationships.

### Requirements and assumptions
- Make actual agents and their work the dominant, legible visual; remove or reduce the uninformative decorative brain contour. Show multiple regions using real current-worker and session data.
- Use the existing sanitized `/api/opencode/active-subagents` endpoint and safe client-side event projection from existing telemetry. Do not add telemetry APIs.
- Show safe interaction label, time, and outcome; a brief node-local visual pulse is permitted only for a newly arrived allowed event exactly associated with that agent/session. Never continuously animate idle nodes.
- Correlate events to a session only by exact `sessionID` match. Treat `created` plus recent telemetry as last-observed status, not proof of a currently active agent. Active-now requires the worker API or an explicitly current status.
- Use only observed session parent, injection, and memory graph relations. Keep recalls independent because they have no session association; do not invent parent, injection, memory, or recall links.
- Do not render raw IDs, prompts, task/reasoning, args, outputs, or raw error strings. Preserve the Project/Global memory graph, observed-only edges, selection modal/privacy, Recent pagination, existing APIs, accessibility, reduced motion, and responsive behavior at 1440x900 and 375x812.
- Truthfully distinguish zero-worker and unavailable states. Assumption: one-shot event-reactive pulses are acceptable; no idle animation.

### Acceptance criteria
1. The primary map makes actual agent work dominant and legible, removes or reduces the uninformative brain contour, and shows multiple regions using actual current worker and session data.
2. Safe real interactions display label, time, and outcome. A brief node-local pulse occurs only for a new allowed event exactly associated with that worker/session; idle or eventless nodes do not imply activity.
3. Parent, injection, and memory graph edges use only observed relations; recalls remain independent; event data is safely projected and privacy-sensitive fields are not exposed.
4. Zero-worker and unavailable states are truthful and useful, and last-observed activity is not represented as currently active without authoritative current status.
5. Recent/history, selection modal, existing APIs, accessibility, reduced-motion behavior, and responsive desktop/mobile layout remain usable.
6. Focused and root tests, build/CLI checks, specs validation, diff-check, desktop/mobile screenshot review, and independent `worker-verify` PASS.

### Validation proof

Fresh independent `worker-verify` PASS on all six criteria; verifier explicitly accessed and reviewed `agent-memory-operational-final-desktop.png` and `agent-memory-operational-final-mobile.png`. At 1440x900 and 375x812, interactions were readable and historical, zero workers remained truthful, loading-to-zero was correct, and there was no horizontal overflow; the mobile active route remained fully visible and row labels/timestamps stacked at 208.6px. Loading/zero/unavailable distinctions, exact-session allowlisting and privacy, either-order initial event hydration, query-key baseline without pulse, later exact-match pulse, and changed real-worker pulse were covered. Modal Escape/focus restoration, 12→24 recent pagination, and reduced motion were checked. `npm test` PASS (1009/1009, 77 suites); focused AgentMemory/modal/sidebar/Settings tests PASS (31/31); build PASS (Vite 6.4.6, 64 modules, plus `sync-cli`); `npm run check-cli` PASS; pre-record `npm run specs:validate` PASS (283 Markdown, 115 feature specs, 54 ADRs, 312 local links); `git diff --check` PASS. VALIDATED, not shipped; no commit, deploy, or ship.

## Follow-up redesign: operational console composition

### Goal
Redesign the Agent + Memory page into a Guarana-styled operational console inspired by the supplied control-room reference, using only real existing Guarana data and interactions.

### Requirements and scope
- Scope is Agent + Memory only. Treat the supplied image as a composition reference; use Guarana's botanical visual language rather than copying purple Agent Control styling.
- Use a three-column desktop composition: the left column contains truthful current worker state and recent sessions; the broad center contains the existing observed-only memory graph/canvas; the right context contains safe recent session interactions plus independent recall history/engine. This is a clarification based on the user's latest image, not permission to invent data or behaviors.
- On mobile, stack existing live work first, then observed interactions, recent sessions, and graph/recall context.
- Use existing data and actions only; introduce no new functional resources, backend/API/schema changes, or invented controls/content.
- Preserve factuality and privacy: safe allowlisted fields, exact session matching, no raw IDs/prompts/tasks/reasoning/args/outputs/errors, and memory recall independent unless an explicit relation exists. Do not imply old interactions are current workers.
- Preserve the selection modal, observed graph edges, recent-session pagination, navigation/deep links, other routes, keyboard/accessibility/focus, and reduced-motion behavior.

### Acceptance criteria
1. At 1440x900, Agent + Memory uses a three-column operational-console composition: truthful current worker state and recent sessions on the left, the existing observed-only memory graph/canvas in a broad center, and safe recent session interactions plus independent recall history/engine in right context. Retain current Guarana top navigation and botanical visual language; do not introduce a fake Rooms concept.
2. Use only existing same-origin data/APIs and actions. Accurately render live worker API, session telemetry, memory injections/observed graph, and recall history as available; omit sections without a source or show truthful empty/unavailable states, never invented data.
3. Do not add non-existent pause/stop controls or fabricated logs, artifacts, metrics, skills, model/resource usage; make no backend/API/schema changes.
4. Preserve factuality/privacy boundaries: safe allowlisted fields; exact session matching; no raw IDs/prompts/tasks/reasoning/args/outputs/errors; memory recall independent unless explicitly related. Do not imply old interactions are current workers.
5. Preserve the selection modal, observed graph edges, recent-session pagination, navigation/deep links, and other routes.
6. At 375x812, stack existing live work first, then observed interactions, recent sessions, and graph/recall context in a readable layout without horizontal overflow; preserve keyboard/accessibility/focus and reduced-motion behavior.
7. Focused and root tests, build and CLI parity, specs validation, diff-check, 1440x900 and 375x812 browser visual review, and independent `worker-verify` PASS.

## Follow-up redesign: execution graph dashboard

### Goal
Rebuild Agent + Memory as a Guarana execution dashboard with real subagents, an icon-based worker activity graph, contextual widgets, and a desktop view that fits without page scrolling.

### Requirements and scope
- Rebuild only Agent + Memory, strongly following the supplied Guarana reference composition while retaining Guarana's botanical style. On desktop, use a left column for actual active subagents and recent runs, a dominant central execution graph, and right-side context widgets for safe observed interactions, memory/injection context, and independent recall.
- Keep the execution-graph scaffold visible after loading, including when idle and in truthful zero-data or unavailable states. Show an orchestrator/manager only when it is an actual OpenCode parent session observed in source data; never manufacture a root/manager session, fake state, or unsupported relationship.
- Treat each validated nonempty, non-self child `parentID` as observed parent-relation evidence even when the parent's row is absent from the bounded session list. Show the real Manager above workers and draw only parent-child edges attested by that metadata; absent parent metadata remains unobserved or empty, never a synthetic manager.
- Stack worker cards vertically. Show each worker's safe, exact-session activity in a separate card directly below that worker, joined by a thin vertical connector only when the worker-to-activity relation is attested by the sanitized active-subagents response. Preserve truthful empty/unavailable states. Keep safe allowlists; do not expose raw session IDs, private titles, prompts, tasks, reasoning, args, outputs, or errors.
- Use the React icon library `lucide-react` for manager, known safe subagent-role, and activity glyphs. Keep the manager and known roles visually distinct and attractive, with a safe generic fallback for unknown roles. Do not author custom SVG icon paths. Existing inline SVG connector paths remain allowed because they visualize observed graph relationships, not icons. Attach activity only to its exact session. After a genuinely new matching worker event, briefly distinguish exactly its associated node/item; preserve query hydration and baseline semantics so initial or stale events do not pulse.
- At desktop 1440x900, the complete route including app header/top navigation must fit document height with no page-level vertical or horizontal scroll. If content exceeds a widget, use bounded accessible per-widget scrolling rather than clipping.
- At mobile 375x812, use a readable single-column layout with normal vertical page scrolling and no horizontal overflow.
- Preserve the Agent + Memory three-column dashboard, mobile behavior, active-versus-historical distinctions, navigation, selection modal, observed memory edges/injection, recent pagination, keyboard/focus, accessibility, and reduced-motion behavior. Preserve both Light and Dark palettes; verified light-mode amber text contrast is at least 5.88:1. Do not add fake rooms, actions, tool logs, skills/model information, progress, resource usage, or raw content.

### Acceptance criteria
1. The execution-graph scaffold remains visible after loading, including while idle and in zero-data or unavailable states; all statuses are truthful and no synthetic manager/session/state is created.
2. Each validated nonempty, non-self child `parentID` is sufficient observed relation identity even if the parent's row is absent from the bounded list. The real Manager appears above the worker cards with an opaque stable key and an allowlisted active-map status or `unavailable`; no raw IDs or synthetic root appear. Only attested parent-child edges are drawn.
3. Worker cards are stacked vertically, and each safe exact-session activity appears in a separate card directly below its worker, joined by a thin vertical connector only for an attested relation. Empty and unavailable states remain truthful. A genuinely new event highlights only its associated node/item; baseline, stale, or hydrated events do not pulse.
4. The manager, known safe subagent roles, and activity glyphs use attractive icons from `lucide-react`; the manager and known roles are visually distinct, and unknown roles use a safe generic fallback. No custom SVG icon paths are authored; existing inline SVG connector paths remain allowed because they depict observed graph relationships, not icons.
5. Preserve the existing three-column 1440x900 page fit and readable 375x812 single-column scroll without horizontal overflow; preserve session privacy/allowlists, accessibility, reduced-motion behavior, and both Light and Dark palettes, with light-mode amber text contrast at least 5.88:1. Keep bounded accessible per-widget scrolling when desktop widget content exceeds its area.
6. Preserve the left column of actual active subagents and recent runs, dominant central execution graph, right-side sourced context widgets, Guarana navigation and botanical styling, active-versus-historical distinctions, selection modal, observed memory/injection edges, recent pagination, and absence of fake controls/data or unsupported relationships.
7. Focused and root tests, build and CLI parity, specs validation, diff-check, 1440x900 and 375x812 browser reviews, and independent `worker-verify` PASS.

### Validation proof

<a id="execution-graph-final-proof"></a>

Fresh final independent `worker-verify` returned OVERALL PASS. It confirmed observed manager/parent edges from validated nonempty, non-self child `parentID` values even when the parent row is outside the bounded list; opaque/stable manager identity; allowlisted active-map status or `unavailable`; and no raw IDs or synthetic root. The real Manager is above vertically stacked worker cards, with each exact-session safe activity in a separate card directly below its worker. Connector geometry is exactly 2×12.8px with a 1.8px line at desktop and mobile. Lucide icons and safe fallback, exact activity/highlight behavior, privacy-safe allowlists, truthful empty/unavailable states, light contrast (minimum 5.88:1), dark palette, focus, and reduced motion passed. Desktop document size was 1440×900; mobile width was 375px with no horizontal overflow.

Focused route/component tests passed 41/41; `npm run check-cli`, specs validation (284 files, 115 features, 55 ADRs, 312 links, 0 issues), and `git diff --check` passed. Primary-supplied root `npm test` passed 1018/1018; the Vite 6.4.4 build and CLI sync passed. This candidate remains uncommitted and unshipped; no commit, merge, or deployment is claimed.

## Follow-up: light-mode execution dashboard palette

### Goal
Add a Guarana light-mode palette to the Agent + Memory execution dashboard while preserving its existing dark appearance.

### Requirements and scope
- Use the existing global Theme setting (Light/Dark, default Light) and root `data-theme` state. `Settings.jsx` exposes the setting, and `App.jsx` applies the effective theme or `'light'` to `document.documentElement.dataset.theme`; both palettes must render immediately from that state without new theme logic.
- Use the existing Guarana light tokens `--paper`, `--canvas`, `--ink`, `--critical`, `--healthy`, `--warning`, and `--rule`, with legible pale surfaces, deep botanical text/borders, and the existing amber/rust accents. The global dark tokens are already overridden under `:root[data-theme='dark']`.
- Current Agent + Memory styles in `dashboard/web/src/style.css` hardcode dark surfaces and light foregrounds irrespective of the selected theme. Change only Agent + Memory CSS and tests; preserve the existing dark palette exactly.
- Do not change theme settings, backend, layout, behavior, navigation, or shared routes.

### Acceptance criteria
1. With the root theme absent or light, every Agent + Memory surface, foreground, border, control, modal, graph, activity, and highlight color forms a readable, coherent light palette using existing Guarana botanical tokens; no dark panel remains.
2. With `:root[data-theme='dark']`, Agent + Memory colors match the current dashboard palette unchanged.
3. Theme selection uses the existing global setting and root theme state; layout, data, behavior, navigation, and shared routes remain unchanged.
4. Focused and root tests, build and CLI parity, light- and dark-theme browser review, and diff-check pass.

## Follow-up: persistent Manager and registered worker slots

### Goal
Keep the execution graph's Manager and registered worker roles visually available in every data state while distinguishing fixed visual slots from observed sessions.

### Requirements and scope
- Keep a non-session visual Manager tile at the top and fixed worker role slots for Code, Debug, Research, Specs, and Verify in one compact horizontal row beneath it, at desktop and 375px mobile.
- Keep the Manager and all five role slots visible during loading, idle, zero-data, and unavailable states. Clearly mark slots and unpopulated placeholders; keep them disconnected and never imply that a placeholder is a real session or has status, session identity, or activity.
- Populate the Manager slot with allowlisted status only when a real parent is observed. Populate worker slots from actual observed worker sessions; preserve multiple sessions of the same role and show unknown safe roles through a generic fallback rather than hiding them.
- Show real statuses and events only from the sanitized API. Draw Manager-to-worker lines in graph space between separate boxes only to exact active/used worker sessions linked by validated nonempty, non-self child `parentID` relations, including when the parent row is outside the bounded session list. The Manager's observed connected child-role labels show which worker(s) it is calling; do not infer call telemetry.
- Visually highlight an active busy/running worker. When a safe event/tool is exactly attached to a worker in the sanitized response, render it as its own separate child square below that worker with a thin connecting line. Do not put tool linework or text inside a worker square as a connector.
- Do not expose raw IDs or private content and do not fabricate sessions, statuses, activity, or relationships. Preserve duplicate sessions, unknown safe roles with a generic fallback, privacy, keyboard/accessibility, reduced motion, desktop fit, and Light/Dark theme constraints. The visual Manager slot is not a synthetic session and does not alter ADR-055.

### Assumptions and scope
- The existing sanitized API projections and validated parentID semantics remain the sources of session, status, activity, and relationship data.
- This follow-up changes the Agent + Memory execution-graph presentation only; it does not authorize backend, API, schema, privacy-contract, plugin, or ADR changes.

### Acceptance criteria
1. In loading, idle, zero-data, and unavailable fixtures, a non-session Manager slot appears above persistent Code, Debug, Research, Specs, and Verify slots in one compact horizontal worker row. Visible and accessible labels identify these as slots/placeholders, and unpopulated slots are disconnected and represented without session identity, status, or activity.
2. When an observed real parent exists, the Manager slot displays only its allowlisted observed status. When no parent is observed, the Manager remains an explicitly marked placeholder without session identity or status.
3. Observed sessions populate their matching registered-role slots; fixtures with multiple sessions of one role display every session, and an unknown safe role remains visible with a generic fallback.
4. Displayed session statuses and events match observed sanitized API fields only; no default or fabricated status or activity appears in loading, idle, zero-data, or unavailable states. Active busy/running workers are visually highlighted.
5. At desktop and 375px mobile, the five compact worker squares stay side by side in one horizontal row beneath the Manager, with no horizontal scrolling or page overflow.
6. Manager-to-worker lines are drawn in graph space between separate boxes only for exact active/used worker sessions linked by validated nonempty, non-self child `parentID` relations, including when the parent row is outside the bounded session list. The Manager's observed connected child-role labels identify which worker(s) it is calling without inferred call telemetry.
7. A safe event/tool exactly attached to a worker appears as its own child square below that worker with a thin connecting line; no tool line or text is embedded as a connector inside a worker square.
8. Rendered content and accessibility names contain no raw session IDs or private content, and no unsupported session, status, activity, or relationship is implied.
9. At 1440x900 the existing dashboard remains within the verified desktop layout; at 375x812 it has no horizontal overflow. Keyboard access, visible focus, accessible names, reduced motion, and both Light and Dark palettes remain intact, including the verified light-mode amber contrast minimum of 5.88:1.
10. Focused tests, root tests, build and CLI checks, specs validation, diff-check, desktop/mobile browser review, and independent worker-verify PASS for this follow-up before it is marked VALIDATED.

### Historical evidence and status

The earlier independent verification of the vertical Manager/worker arrangement remains historical prior-version evidence only; it does not validate this horizontal follow-up. Fresh final independent `worker-verify` returned OVERALL PASS for all ten follow-up criteria and relevant previous graph criteria. It confirmed five slots in one compact horizontal row and a non-session Manager; truthful loading/idle/zero/unavailable states; actual parent status/role labels and a live attested Manager-to-worker line; live Verify worker active highlight; exact safe tool activity in a separate child card with its own line; duplicate sessions and unknown-role fallback; privacy, accessibility/focus, reduced motion, and themes; desktop fit at 1440x900; and a single row at 375x812 with no horizontal overflow. Light amber contrast was at least 5.88:1 (paper 6.1869, node 6.2815, activity 5.9185, white panel/modal 6.8687, panel-alt 6.5366); the dark palette was unchanged. Focused AgentMemory tests passed 40/40; root `npm test` passed 1023/1023 (77 suites); the Vite 6.4.4 build, CLI sync, `check-cli`, Specs validation (284 files, 115 features, 55 ADRs, 322 links, 0 issues), and diff-check passed. This follow-up is VALIDATED, not SHIPPED. The candidate remains uncommitted at HEAD `4246d169981e8d3a8fd756c63142a1a2119e4e9f`; no commit, merge, deployment, ship, or release is claimed.

## TASKED follow-up — execution graph refinement and safe tool lifecycle

### Goal
Refine the Agent + Memory execution graph so its active-session graph and Recent sessions history remain truthful, legible, and privacy-safe.

### Requirements and scope
- Narrow the side columns to widen the graph.
- Map observed `agent=general` to the Manager role.
- Remove visible “Placeholder” and “No session observed” copy from empty role slots without implying an observed session.
- Keep a safely observed latest tool visible while its worker is active.
- Show the tool-activity square only during tool execution, then remove it when execution ends.
- Move completed workers out of the active graph into Recent sessions, carrying only truthful status, role, and latest tool.
- Use approved safe telemetry start/end events with tool name, state, and session association only; never capture tool arguments or output.
- Preserve privacy: expose only observed status, identity, and relationships. Preserve responsive behavior, accessibility, and themes.

### Acceptance criteria
1. The graph is wider because its side columns are narrower, while responsive behavior, accessibility, and themes remain intact.
2. An observed `agent=general` is represented as Manager.
3. Empty role slots do not display “Placeholder” or “No session observed” copy and do not imply session identity, status, or activity.
4. A safely observed latest tool remains visible on its active worker, and its activity square appears during tool execution only and disappears when execution ends.
5. A completed worker leaves the active graph for Recent sessions, where status, role, and latest tool reflect observed facts only.
6. Safe telemetry records tool start/end with tool name, state, and session association only; arguments and output are never recorded.
7. Only observed status, identity, and relationships are exposed; responsive behavior, accessibility, and themes are preserved.

Status: VALIDATED.
Proof: Independent worker-verify overall PASS on all seven follow-up criteria. General maps to Manager; empty slots omit placeholder/no-session copy; latest safe tool persists while active and the activity card is gated to running; completed workers appear in Recent with observed status/role/latest tool. Safe full telemetry excludes private output while legacy `ok:false` remains. Exact-session privacy, CLI parity, accessibility, responsiveness/themes, desktop geometry (1440x900: graph x=281,width=866; side widgets 218/231px), and mobile (375x812: document/body 375px, one-column graph ~306px, no overflow) passed. No live worker was available to observe active-tool/completion transition in browser; source/component regression tests cover it. Focused AgentMemory/route/telemetry tests 73/73 pre-fix; plugin telemetry 26/26 after fix; `npm test` 1026/1026 (77 suites); Vite 6.4.4 build/CLI sync, `npm run check-cli`, `git diff --check`, and Specs validation (284 files, 115 features, 55 ADRs, 322 links, 0 issues) passed. Candidate HEAD `4246d169981e8d3a8fd756c63142a1a2119e4e9f`; pre-existing dirty changes preserved. No commit, merge, deployment, or shipping.

## TASKED follow-up — Manager tile copy

### Goal
Remove misleading role-slot copy from the Manager tile while preserving the registered worker-role row and all observed worker cards and population.

### Requirements and scope
- Remove only the Manager tile copy `Visual role slot · not a session`; keep the Manager tile.
- Keep a fixed, persistent horizontal row of all five registered role labels—Code, Debug, Research, Specs, Verify—visibly present regardless of session data, including loading, idle, zero-data, and unavailable states.
- Treat the role labels as static names only, not synthetic sessions, statuses, or activity. Populate observed worker cards under their matching role labels and continue showing all observed worker cards/population; do not remove active worker tiles.
- Keep empty/unavailable states truthful and privacy-safe without implying session identity, status, or activity. Preserve responsive/mobile behavior and accessibility.
- This is an additive follow-up; earlier validated requirements and proof remain unchanged.

### Acceptance criteria
1. The Manager tile remains, but does not display `Visual role slot · not a session`.
2. A fixed, visibly present horizontal row contains all five registered role labels—Code, Debug, Research, Specs, Verify—in loading, idle, zero-data, and unavailable states.
3. The static role labels do not imply synthetic sessions, statuses, or activity; observed worker cards populate under matching role labels, and all observed worker cards/population and active worker tiles continue appearing.
4. Empty and unavailable states do not imply session identity, status, or activity; responsive/mobile behavior and accessibility remain intact.
5. Focused and root tests, Vite build/CLI sync, CLI check, Specs validation, diff-check, desktop/mobile browser review, and independent `worker-verify` PASS.

### Validation proof

Independent `worker-verify` returned overall PASS. The Manager remains; `Visual role slot · not a session` is absent. Code, Debug, Research, Specs, and Verify remain visible across loading/idle/zero/unavailable states; tests confirm these static labels imply no session/status/activity, while an observed Code worker populates its matching slot. Role-specific accessible names, five-column desktop/mobile layout, and browser checks at 1440x900 and 375x812 confirmed one-row labels, no disclaimer, and no horizontal overflow. No live workers were available; population was verified by source and tests. Focused AgentMemory tests passed 41/41; root `npm test` passed 1026/1026; Vite 6.4.4 build and CLI sync, `check-cli`, `git diff --check`, and Specs validation (284 files, 115 features, 55 ADRs, 322 links, 0 issues) passed. VALIDATED, not shipped; no commit, merge, or deployment.

## TASKED follow-up — square role tiles

### Goal
Show the five registered worker roles as persistent square visual tiles rather than text-only labels, while keeping the role markers distinct from observed worker sessions.

### Requirements and scope
- In the fixed horizontal row, show five visible square role tiles/cards for Code, Debug, Research, Specs, and Verify during loading, idle, zero-data, and unavailable states. These must be visual tiles/cards, not text-only labels.
- Each tile has its static role name and may include a matching safe icon. A tile is only a visual role marker; it is not a synthetic session and has no session identity, status, or activity.
- Continue populating observed worker session cards under their matching role.
- Keep the Manager tile and omit the copy `Visual role slot · not a session`.
- Preserve the responsive 375px row, accessibility, and Light/Dark themes. This is an additive follow-up; preserve earlier requirements and evidence.

### Acceptance criteria
1. Loading, idle, zero-data, and unavailable states each show one fixed horizontal row of five visible square role tiles/cards named Code, Debug, Research, Specs, and Verify.
2. A plausible-but-wrong text-only horizontal row containing all five role names fails acceptance; each role must be rendered as a visible square tile/card.
3. Each tile displays only its static role name and optional matching safe icon as a visual role marker, with no synthetic session identity, status, or activity.
4. Observed worker session cards continue to populate under their matching role; no unobserved worker session is introduced.
5. The Manager tile remains and does not display `Visual role slot · not a session`.
6. At 375px the five square tiles remain in the responsive horizontal row without page overflow; accessibility and both Light and Dark themes remain intact.

## VALIDATED follow-up — registered-role worker connectors

### Goal
Connect each observed worker session card to its fixed registered role square without changing the existing worker-card geometry or implying unobserved sessions.

### Requirements and scope
- When a real subagent session is observed under a registered fixed role tile and its worker session card is currently rendered below, draw a visible connector from that role square to the rendered card.
- Preserve the existing worker-card geometry; add the connector without redesigning the cards as squares.
- Keep every currently rendered observed session card for a role, including multiple observed sessions of the same role, and connect each card to its corresponding fixed role square.
- A dispatch attempt alone is not evidence of an observed session: it must not create a worker card or connector. Do not fabricate sessions, statuses, activity, or relationships.
- Preserve the Manager and activity links, privacy boundaries, accessible names, the responsive 375px role row without horizontal overflow, and Light/Dark themes.

### Acceptance criteria
1. For each real subagent session observed under a registered role and projected as a currently rendered worker card below it, a visible connector joins that role's fixed square to the card, with existing worker-card geometry unchanged.
2. Multiple observed sessions for one role remain visible as separate worker cards, and every such card has a connector from that role's fixed square.
3. A dispatch attempt without an observed and projected session renders neither a worker card nor a connector; no session, status, activity, or relationship is fabricated.
4. A disconnected rendered card, or a card/connector without its corresponding observed and projected session, fails acceptance.
5. Existing Manager and activity links remain intact; rendered content and accessible names preserve privacy boundaries; at 375px the role row has no horizontal overflow, and accessibility plus Light/Dark themes remain intact.

### Validation proof

Fresh independent `worker-verify` returned **PASS** for all five criteria. Measured SVG paths run from each fixed role tile bottom-center to every projected observed registered-role card top-center, with worker-card geometry unchanged. Browser endpoints matched actual Verify tile/card bounds at 1440x900 and 375x812. Endpoint-matching tests verified connectors for two Code cards and one Debug card; no duplicate live session was available. No connectors render for unknown or unobserved roles: server projection requires an actually observed listed session with ID, parent, agent, and active busy/running status. Endpoint-matching and no-session tests found no disconnected rendered card/path without a corresponding projected card. Manager/activity links remain intact; IDs are private; connector SVG is aria-hidden; themes use tokens; the five-tile row has no 375px overflow. Focused tests passed 44/44; root `npm test` passed 1029/1029; build/CLI sync, `check-cli`, Specs validation (284 files, 115 features, 55 ADRs, 322 links, 0 issues), and `git diff --check` passed. The independent verifier confirmed the dirty worktree was preserved and made no edits. **VALIDATED, not SHIPPED.** No commit, merge, or deploy occurred.

## TASKED follow-up — active role nodes, live timing, and safe activity

### Goal

Enrich Agent Memory's active fixed-role execution graph with observed worker timing and completion, the Manager's actual project/model context, and privacy-safe live activity and operational logs while retaining direct observed tool and skill branches.

### Requirements and scope

- Keep Code, Debug, Research, Specs, and Verify as one fixed tile per role in a single row; aggregate same-role workers and do not render per-session graph cards. Keep the Manager and separate Subagents list outside the activity tree.
- A role tile is active only while an observed worker is busy/running. Show elapsed time while active. If multiple workers of one role are active, show their active count and the longest elapsed time in that one tile. When none are active, retain that role's latest terminal duration and result until its next execution.
- Use only an explicitly observed OpenCode outcome for completion: show a checkmark only for `succeeded`, and distinguish `failed` from `interrupted`. A session disappearing from the active-session list is not evidence of success.
- Keep branches directly from role tiles to genuinely observed tools and skill calls. Tool and skill uses stay in those branches, not in the role tile. Retain recent completed direct tool branches as safe “used” entries with timestamps; do not leave stale `running` or `completed` labels.
- Enrich the Manager tile with the safe project name and the actually observed Manager-session model. If that model is not observed, report it as not observed; do not substitute the configured primary model.
- Show a live safe activity flow below the graph, such as an observed Manager dispatch or safe worker activity summary, and safe live operational logs in the right panel. Limit event content to allowlisted role, event/tool/skill labels, safe outcome/status, and timestamps; do not fabricate summaries, statuses, or relationships.
- Skill branches require a safe invocation only for an actual `skill` tool call with a safe skill ID. Display only the allowlisted ID and safe status; never expose raw arguments, skill bodies, prompts, task/reasoning text, outputs or error bodies, private fields, or raw session IDs.
- Preserve truthful loading, empty, unavailable, and unknown-role behavior; accessibility, themes, and the 375px responsive layout.

### Known source facts

- Local sources already contain safe `skill-execution` telemetry and an exact-session API projection. `dashboard/server/routes/opencode.js` exposes active worker role/status/createdAt/updatedAt/safe activity; the project route maps the selected project ID to a safe basename.
- The official [OpenCode V2 OpenAPI](https://opencode.ai/docs/openapi.json) defines `Session.Info` fields `parentID`, `agent`, `model` (`id`, `providerID`, `variant`), `outcome` (`succeeded`, `failed`, or `interrupted`), and `time`. `GET /api/session/active` lists sessions running now; missing sessions are idle, not confirmed successful.
- OpenCode V2 `session.execution.started`, `.succeeded`, `.failed`, and `.interrupted` events carry `data.sessionID`; started/completion events include a creation timestamp. `GET /api/projects` supplies `currentProjectId` and sanitized project names.
- Existing route tests require completed tool events not to be shown as running; the confirmed display rule for this follow-up is to retain recent safe tool uses as “used” entries with timestamps.
- The live Dashboard Node process started before the route changes and has older handler code in memory. One Dashboard-only restart after implementation is authorized for final live proof; do not restart OpenCode.

### Explicit reversible assumption

When multiple workers of a role are active, its single tile shows the active count and longest elapsed timer; when none are active, it retains the latest terminal run. Activity and log content is restricted to observed allowlisted metadata.

### Acceptance criteria

1. Code, Debug, Research, Specs, and Verify remain one fixed tile per role in a single row, with no per-session graph cards; only an observed busy/running worker activates its role tile. The Manager and separate Subagents list remain outside the activity tree.
2. Active tiles show elapsed time; when several same-role workers are active, that tile shows their count and longest elapsed time. With no active workers, the latest observed terminal duration/result remains until that role executes again.
3. Only explicit `succeeded` produces a checkmark; `failed` and `interrupted` remain distinct. Disappearance from `GET /api/session/active` alone never produces a successful result.
4. Branches connect role tiles directly to genuinely observed tool/skill activity. Completed direct tool branches remain safe “used” entries with timestamps, not stale `running`/`completed` labels; no tool use is moved into the role tile.
5. The Manager tile displays a safe project name and only the actually observed Manager-session model, or truthfully reports the model as not observed. It never presents the configured primary model as the Manager's observed model.
6. A live activity flow below the graph and right-panel operational logs contain only observed allowlisted role/event/tool/skill labels, safe outcome/status, and timestamps; no prompt, task/reasoning text, arguments, output/error body, raw session ID, fabricated summary, status, or relationship is rendered.
7. Skill branches are emitted only for actual skill-tool calls with a safe allowlisted skill ID/status. No unobserved role, tool, skill, session, status, or link is fabricated.
8. Loading, empty, unavailable, and unknown-role behavior remains truthful; accessibility, Light/Dark themes, and the 375px layout remain usable without horizontal overflow.
9. Final live proof uses one Dashboard-only restart after implementation and does not restart OpenCode.

Status: TASKED. Implementation, final live proof, and shipping remain pending.

## TASKED follow-up — rectangular role tiles and graph pan/zoom

### Goal

Make Agent Memory's execution graph pan/zoom navigable with rectangular role tiles and an in-graph Manager root, including monotonic zoom after fit.

### Scope clarification — in-graph Manager root

This later visual-topology follow-up supersedes only ADR-056's prior placement of the Manager outside the execution graph. The Manager becomes an aggregate root inside the same graph world as the role row. ADR-056's active-role lifecycle, exact-session projection, observed activity, and privacy requirements remain in force. The existing safely projected `ExecutionManager` data and sanitized exact-observed `managerEdges` are reused; no API, schema, or plugin change is required.

### Requirements and scope

- Keep exactly one automatically positioned rectangular role node for each registered role—Code, Debug, Research, Specs, and Verify—in one row of the graph world. Aggregate same-role worker observations; keep direct observed tool and skill branches attached to their relevant role.
- Render one aggregate Manager root inside that same pannable/zoomable graph world, above the role row, so the Manager and role nodes transform together with the graph camera rather than placing the Manager in a fixed panel outside the canvas. Display only the safe project name and observed Manager session status/model; do not expose session IDs or invent a model. Keep the separate Subagents list outside the graph.
- Render a Manager-to-role connector only when the existing exact-observed `managerEdges` projection reports an actual relation. Do not infer connectors for roles with no observed relation.
- Make role tiles clearly rectangular, with role/icon, observed active count/status, and observed elapsed time or terminal result/duration hierarchy. Never fabricate status or time. Only explicit `succeeded` receives a checkmark; failed and interrupted remain distinct. When timing is unobserved, retain the truthful `Time unavailable` label.
- Scope graph drag/pan, zoom-in, zoom-out, Fit, and Reset to the graph camera; role and Manager nodes remain positioned in the graph world. Fit and zoom-in/out must share a compatible nonzero lower zoom bound (or equivalent behavior), so Zoom out never increases scale after Fit has set a scale below 0.5. Retain the maximum zoom bound and keep Fit and Reset distinct.
- At 1440x900 desktop and 375x812 mobile, verify the Manager and all five role nodes in the same camera world, actual rectangular geometry, pan/zoom/Fit/Reset, and no document-level horizontal overflow. The mobile page scrolls normally outside the graph viewport.
- Preserve accessible names, focus and keyboard controls, Light/Dark themes, reduced motion, truthful empty/unavailable states, exact-session boundaries, and privacy allowlists.
- Do not add an API, schema, or plugin change; do not perform a global plugin install/sync or restart OpenCode. The separate prior live-timing blocker remains unverified and must not be represented as resolved.

### Prior active-role proof and live timing blocker

The previous active-role implementation's focused tests passed 85/85 and root tests passed 1038/1038; build, CLI, Specs, and diff checks passed. One Dashboard-only restart occurred; OpenCode was not restarted. Independent `worker-verify` returned overall FAIL because the live active worker had no observed `startedAt`; the UI correctly displayed `Time unavailable`. Worker-debug confirmed the installed OpenCode telemetry file differs from the repository and lacks V2 lifecycle status mapping and top-level `created`; telemetry contains no `session-execution` events. No OpenCode restart or global plugin sync was authorized or performed. The previous active-role follow-up remains unvalidated and blocked on live timing; no timing or validation pass is claimed.

### Historical graph-control defect (before resolution)

Independent `worker-verify` returned FAIL on graph criterion 3/4: at 375x812, Fit set scale to 0.297917 and Zoom out then incorrectly increased it to 0.5. At that time, the issue was recorded OPEN in `.specs/state/known-issues.md`, and its compatible-lower-bound mitigation and regression test were pending. The graph-control defect is separate from the prior live-timing blocker; the validation proof below records its later resolution.

### Acceptance criteria

1. The graph world contains one automatically positioned rectangular role node for each registered role—Code, Debug, Research, Specs, and Verify—in one row, plus one aggregate Manager root above them. All six nodes are in the same pannable/zoomable camera world; same-role observations aggregate and direct observed tool/skill branches remain attached to their role. The Manager displays only the safe project name and observed Manager session status/model, exposes no session ID or invented model, and the separate Subagents list stays outside the graph.
2. A Manager-to-role connector is rendered only for an actual relation in the existing exact-observed `managerEdges`; no unobserved role relation is inferred.
3. Role tiles show role/icon, observed active count/status, and observed elapsed time or terminal result/duration. No status or time is fabricated; only explicit `succeeded` displays a checkmark, failed and interrupted are distinct, and unobserved timing retains `Time unavailable`.
4. Graph-scoped pan, zoom-in, zoom-out, Fit, and Reset work accessibly without moving automatically positioned nodes or moving/zooming the whole Dashboard. Fit and zoom controls have a compatible nonzero lower bound or equivalent behavior, so Zoom out never increases scale after a fit below 0.5; the maximum bound remains, and Fit and Reset are distinct.
5. Browser checks at 1440x900 and 375x812 verify the Manager and five role nodes share the same camera world, actual rectangular tile geometry, pan/zoom/Fit/Reset, inspectable graph content, and no document-level horizontal overflow; the mobile page scrolls normally outside the graph viewport.
6. Component tests and browser checks preserve accessible names, focus and keyboard controls, Light/Dark themes, reduced motion, truthful empty/unavailable states, active-count/status/time and terminal-result behavior, exact-session boundaries, and privacy allowlists. No API/schema/plugin change, global plugin install/sync, or OpenCode restart is part of the change; prior live timing remains separately blocked and unverified.

### Validation proof

Fresh independent `worker-verify` returned **PASS for criteria 1–6** and references exact test/source proof. The Manager and exactly five rectangular registered-role tiles share one camera world, with the Manager centered above and Subagents outside. Edges render only from exact observed `managerEdges`; the live dataset had zero Manager edges, so no live relation is claimed. Status and time remain observation-based, and only `succeeded` displays a checkmark.

Accessible camera controls passed pan, zoom, Fit, and Reset at desktop and mobile; Fit and Zoom share a lower bound. At 1440×900, shared-world geometry was verified with 176×100 tiles and a 1440×900 document. At 375×812, Fit set scale to 0.297917, Zoom out reduced it to 0.248264, and Zoom in restored 0.297917; rectangular tiles measured 52.43×29.8, all nodes remained in the canvas, document width was 375px, and vertical page scrolling worked. An independent isolated preview showed similar geometry. Browser console errors: 0.

Root tests passed 1040/1040; the production build, CLI check, pre-record Specs validation (286 files, 0 issues), and diff check passed. No API/schema/plugin changes are attributable to this visual follow-up; no global plugin install/sync, Dashboard/OpenCode restart, commit, or deploy occurred. This graph follow-up is **VALIDATED, not SHIPPED**. The separate active-role live-timing blocker remains unverified/blocked; no timing pass is claimed.

Status: VALIDATED, not SHIPPED. The validation proof above covers this graph follow-up. The separate active-role live-timing blocker remains unverified/blocked; no timing pass is claimed.

## TASKED follow-up — successful outcome and used tool expiry

### Goal

Expire old successful session outcomes and used tool activity from every visible area of Agent + Memory while preserving the underlying history.

### Requirements and scope

- After 60,000 ms, hide only explicitly `succeeded` session outcomes based on observed terminal completion time, not session `start`: use `endedAt` for active-subagent `recentRuns` and `end` for telemetry-summary runs shown in Recent sessions. Hide tool entries with observed status `used` based on their observed event `ts`.
- Apply expiry across all visible Agent + Memory areas: execution graph and role tile, tool branches, logs/interactions, Recent sessions, and tool summaries. Expiry occurs automatically while the page remains open and does not rely on refresh.
- Running tools remain visible until their observed status changes. This TTL does not apply to failed or interrupted session outcomes, or tool errors.
- Hide expired items from the UI only; preserve underlying API, session, and event history. Do not change APIs, schemas, or plugins.
- Scope is Agent + Memory. This supersedes only the prior indefinite retention of succeeded results and recent used tool branches; preserve all other validated graph requirements and the separate active-role live-timing blocker.

### Explicit reversible assumption

If the applicable source timestamp (`endedAt` for active-subagent `recentRuns`, `end` for telemetry-summary Recent sessions, or event `ts` for used tool entries) is missing or invalid, do not fall back to session `start` or infer age; retain the item as current truthful behavior.

### Acceptance criteria

1. With controlled source-backed timestamps, succeeded outcomes in active-subagent `recentRuns` use observed `endedAt`, telemetry-summary runs in Recent sessions use observed `end`, and used tool entries use observed event `ts`; each remains visible at age 59,999 ms and becomes hidden at age 60,000 ms without refreshing the open page. Session `start` is not used as terminal completion time.
2. Once expired, each covered outcome/tool entry is absent from every applicable visible area: execution graph/role tile, tool branches, logs/interactions, Recent sessions, and tool summaries. Fresh entries remain visible.
3. A tool with observed status `running` remains visible regardless of age until its observed status changes; failed/interrupted outcomes and tool errors are not hidden by this TTL.
4. If the applicable observed completion timestamp (`endedAt` for active-subagent `recentRuns` or `end` for telemetry-summary Recent sessions) or used-tool event `ts` is missing or invalid, the item remains visible; age is not inferred and session `start` is not a fallback.
5. Expiry changes UI visibility only: underlying API/session/event history is preserved, with no API, schema, or plugin change.

### Validation proof

Fresh independent native `worker-verify` returned **PASS for all seven criteria**. It confirmed visible internal hierarchy across all five widgets; observed-only execution/Subagents status, duration, safe skills, and role-only recall; ordered historical sessions and 12→15 pagination; Project/Global × Injected/Stored memory grouping with safe content, distinct observed relationships, and working modal keyboard/Escape/focus behavior; independent allowlisted recall with private and unlisted fixture data suppressed; no backend/API/schema/write-behavior changes; and usable desktop/mobile layouts, both themes, Fit graph, reduced motion, 3px focus, modal, and pagination. At 1440×900 the grid measured 218/866/231px without overflow; at 375×812 the single column measured 306px and document width remained 375px.

Focused tests passed 56/56; `npm test` passed 1049/1049; `npm run build` passed with CLI bundle sync; `npm run check-cli` and `git diff --check` passed; pre-closeout Specs validation passed (288 files, 0 issues). The full test run emitted nonfatal WebSocket port-in-use lines and a Node module-type warning. Source changes were limited to the AgentMemory component, its tests, and CSS; the build refreshed hashed assets in both dashboard and CLI dist. No backend/API/server/schema paths changed.

Status: VALIDATED, not shipped.

## TASKED follow-up — Agent + Memory content organization

### Goal

Reorganize the content within the five Agent + Memory widgets so memory, session, and agent information is easier to scan. This is a content-hierarchy follow-up, not another header-icon polish.

### Requirements and scope

- Reorganize all five existing widgets internally while preserving the current three-column page layout, data, and behavior.
- Organize execution and Subagents information around observed role, status/outcome, duration when available and safe skills/recall context. Keep activity safe and source-backed.
- Present Recent sessions as ordered temporal history with reported role, status, and observed last-seen time; retain truthful active-versus-recent distinctions.
- Group observed memory nodes by Project/Global scope and Stored/Injected source/state. Display only safe existing intent, summary, and reason; keep observed relations visually distinct from node content and preserve the selection action.
- Keep Recall separate and organize it by allowlisted worker role/trigger, showing safe result/status metadata only. Do not imply session correlation.
- “Outputs” means safe result/status metadata only. Keep individual tool names and entries hidden; expose no tool arguments, outputs, prompts, tasks/reasoning, raw IDs, error bodies, or fabricated metrics or relations.
- Make no backend, API, schema, or data-behavior changes. Preserve current controls, selection modal, pagination, themes, responsiveness, keyboard/focus accessibility, and reduced-motion behavior.

### Acceptance criteria

1. Internal content hierarchy/grouping is visibly reorganized within all five existing widgets; changing headings or icons alone does not satisfy this criterion.
2. Execution and Subagents show only observed role/status/outcome, duration when supplied or derivable, and allowed skill/recall context. Activity remains safe and source-backed; no individual tool names or entries appear.
3. Recent sessions remain historical, ordered, and labeled with reported role/status/observed last-seen time; active-versus-recent distinctions remain truthful.
4. Memory context groups observed nodes by Project/Global and Stored/Injected source/state, displays only safe existing intent/summary/reason, keeps the selection action intact, and separates observed relationships from node content.
5. Recall remains independent, organized by allowlisted role/trigger, and shows safe result metadata only; it introduces no inferred worker/session correlation or raw output.
6. No backend/API/schema/data-behavior changes or invented content are introduced.
7. Both themes, desktop/mobile, keyboard/focus/accessibility, reduced motion, modal, and Recent pagination remain usable; focused tests, desktop/mobile visual review, and independent worker-verify return PASS.

Status: TASKED. Implementation and independent verification remain pending.

## VALIDATED follow-up — Agent + Memory widget visual polish

### Goal

Make the five current Agent + Memory widgets more visual and easier to scan while retaining their current composition, data, and behavior.

### Requirements and scope

- Scope is only the Agent + Memory page. The user selected “Polir o atual”: retain the current layout, data, and behavior while refining visual hierarchy and adding purposeful icons.
- Use the existing `lucide-react` library for meaningful icons; do not author custom icon paths.
- Retain Guarana's botanical visual language and both theme palettes.
- Preserve the responsive layout, source-backed/observed-only data, truthful empty and unavailable states, privacy boundaries, keyboard/focus accessibility, and reduced-motion behavior.
- Make no functional, API, schema, or data changes.

### Acceptance criteria

1. Each of the five current widgets has purposeful, meaningful iconography from `lucide-react` and clearer visual distinction and hierarchy; no custom icon paths are used.
2. Status meaning remains understandable without relying on color alone.
3. Displayed metrics, content, activity, and relationships remain source-backed or observed-only; no such data is invented, and empty/unavailable states remain truthful.
4. No functional behavior, API, schema, or data changes are made.
5. The current desktop/mobile composition remains usable responsively in both theme palettes, with privacy boundaries, keyboard/focus accessibility, and reduced-motion behavior preserved.

### Validation proof

Fresh independent `worker-verify` returned overall PASS for all five criteria. All five widget headings have meaningful Lucide icons and clearer visual hierarchy without custom icon paths; visible text states preserve status meaning without color alone; content remains observed-only and privacy-safe with truthful empty/unavailable states; no behavior, API, schema, or data changes were made; and responsive composition, Light/Dark themes, keyboard/focus accessibility, and reduced-motion behavior passed.

`node --test src/components/AgentMemory.test.mjs` passed 55/55; `npm run build` and `git diff --check` passed. At 1440x900, primary browser review showed the updated widget headings and visual hierarchy; after using the existing Fit graph control all five role tiles were visible. At 375x812, viewport, document, and body widths were each 375px, and the accessibility snapshot included all five widgets. Light and dark screenshots were captured. The temporary local API server timed out during mobile visual review, and a later screenshot showed an unavailable/error state. Responsive checks and icons remained visible, and existing tests cover truthful unavailable states; no browser-backed live API data at mobile is claimed.

The Specs validator before closeout passed 288 files with 0 issues. Candidate worktree `/home/arch/Projects/active/guarana` was at HEAD `3c267db3d4038a1b8b3c630a6fcddf3483ceac6c`; `git status --short` contained only `.specs/README.md`, `.specs/features/dashboard/agent-memory-workbench.md`, `dashboard/web/src/components/AgentMemory.jsx`, `dashboard/web/src/components/AgentMemory.test.mjs`, and `dashboard/web/src/style.css`. **Status: VALIDATED; no shipping confirmation was supplied.**

## TASKED follow-up — privacy-safe memory recall and outcome expiry

### Goal

Present memory injection and worker recall context without exposing individual tools or private session data, while expiring successful outcomes from observed terminal timestamps.

### Requirements and scope

- Display no individual tool names or entries in the execution tree or recent-session tool summaries. Remove the Operational logs/recent interactions widget; the earlier request to show at most five tools is superseded by this zero-tools requirement.
- Show observed safe skill names as badges inside their worker-role tile.
- Expire only explicit `succeeded` outcomes at 60,000 ms from observed terminal `end`/`endedAt`. If the terminal timestamp is absent, use an observed session `updatedAt` only for a terminal outcome. Never use `start`; absent or invalid effective timestamps remain visible.
- Show duration only when observed or derivable. Omit “Time unavailable” when duration cannot be determined.
- Combine Memory Context and Memory Recall into one tall column. Remove Operational logs/recent interactions.
- Show injected memory using already-available safe intent/summary and injection reason. Show whether a worker had memory recall and its allowlisted recall trigger/reason. Do not show tools, session IDs, prompts, context, or raw output.
- Preserve raw `running` and error tool states in the active-worker API projection so TTL logic cannot classify them as `used`.
- For future memory-recall telemetry, add only an allowlisted worker-role/agent label; do not persist or expose session IDs. Historical recall events without a role remain unattributed; do not infer a worker.
- Scope is the Agent + Memory presentation, active-worker API projection, and role-only future recall association. This supersedes only conflicting individual-tool display requirements; other established behavior remains unchanged.

### Acceptance criteria

1. Fixtures with tool events render no individual tool names or entries in the execution tree or recent-session tool summaries; the Operational logs/recent interactions widget is absent. No tool entries are shown even when earlier requirements requested a maximum of five.
2. An observed safe skill name appears as a badge inside its corresponding worker-role tile.
3. A `succeeded` outcome is visible at 59,999 ms and hidden at 60,000 ms using observed `end`/`endedAt`; `updatedAt` is used only when the terminal timestamp is absent and the outcome is terminal. `start` is never used. Missing or invalid effective timestamps remain visible.
4. A duration appears only when observed or derivable; a fixture with no derivable duration does not render “Time unavailable”.
5. Memory Context and Memory Recall appear in one tall column, and the Operational logs/recent interactions widget does not render.
6. Injected-memory details use only already-available safe intent/summary and injection reason. Worker recall details show an observed recall indicator and allowlisted trigger/reason without exposing tools, session IDs, prompts, context, or raw output.
7. Active-worker projection preserves observed `running` and error tool states, and TTL logic does not classify either state as `used`.
8. Future recall events may carry only an allowlisted worker-role/agent label for association; no session ID is persisted or exposed. Historical events without a role remain unattributed, with no inferred worker.

Status: TASKED. Implementation and independent verification remain pending.
