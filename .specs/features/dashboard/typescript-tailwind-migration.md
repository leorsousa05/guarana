# Feature spec: Dashboard TypeScript and Tailwind migration

**Status: IMPLEMENTED**

## Goal
Record the migration of the local dashboard web UI in dashboard/web from JSX and a monolithic style.css to TypeScript and Tailwind v4, with runtime behavior unchanged and the bundled CLI dashboard kept in sync.

## Requirements
- dashboard/web moved from JSX and a monolithic style.css to TypeScript; App.jsx became App.tsx with runtime identical to HEAD and an identical loading-state render.
- Monolithic component and style code was divided into folders: models/, specs/, overview/, activity/, settings/, memory/, and agent-memory/.
- Tailwind v4 is used without preflight; @theme tokens point at the existing CSS variables, and light and dark themes are kept.
- Presentational classes were converted to Tailwind in batches. Structural class names are kept as test hooks because tests pin exact class attributes; Workflow.tsx remains at HEAD for that reason.
- Duplicated class constants were consolidated into per-area classes.ts modules with rendered literals unchanged.
- 536 unreferenced style.css rule blocks were removed (299 classes not referenced in src). Shared, :has, element, and runtime-prefixed rules were kept.

## Assumptions and scope
- The dashboard is live and continuing; nothing in this record states that it was removed.
- No independent verification verdict was supplied for this migration, so the status is IMPLEMENTED, not VALIDATED.
- Branch web-ts-tailwind is not merged to main.
- Pixel comparison was used only for batch 0. Visual/pixel validation is NOT done for batches 1-3 and the style.css removal; those were validated with tsc and tests only, by decision.
- dashboard/web source, styles, tests, and generated dashboard/web/dist and cli/dashboard/web/dist bundles.
- Commits on branch web-ts-tailwind: c6c1c10 (batch 0), 37f1dfe (batch 1), ec39145 (batch 2), 75a4587 (batch 3), dbc74f0 (constants consolidation), 3b44dbd (App.tsx migration), 8188f2a (style.css removal), and f0aef5a (regenerated dist and CLI bundle).
- No API, server, or payload change is claimed by this record.

## Acceptance criteria
1. `cd dashboard/web && npx tsc --noEmit` exits 0.
2. The full web test suite `node --import tsx --test $(find dashboard/web/src -name '*.test.mjs')` reports 173 pass and 0 fail.
3. `npm run build` regenerates dashboard/web/dist and cli/dashboard/web/dist, and `npm run check-cli` reports the CLI bundle matches canonical sources.
4. dashboard/web/src/App.jsx is replaced by App.tsx, and no .jsx file remains in dashboard/web/src.
5. Workflow.tsx is kept at HEAD, and the test hooks listed in the record are preserved.

<!-- guarana:record:start -->
Status: IMPLEMENTED
Proof: tsc exit 0 (primary verification).; Full web suite 173/173 (primary verification).; npm run build and npm run check-cli pass; CLI bundle matches canonical sources (commit f0aef5a).; Style cleanup: 536 unreferenced rule blocks removed (commit 8188f2a); full suite 173/173 at that commit; no pixel check by decision.; Constants consolidation (commit dbc74f0): tsc 0; full suite 173/173.
Change: none
<!-- guarana:record:end -->
