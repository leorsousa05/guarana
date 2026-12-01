# Feature spec: Dashboard Memory Recall settings mode choices

**Status: VALIDATED**

## Goal
Simplify Dashboard Memory Recall settings with two simple modes while retaining advanced controls.

## Requirements
- The Dashboard UI is English. The default UI presents exactly two simple mode choices using a deliberate, visually clear two-choice selection control, preserving native accessible radio semantics and visible selected, focus, and interaction states. Visible mode titles/options use plain, nontechnical English.
- Simple mode choices appear near the top of the Automation settings panel. The collapsed “Configurações avançadas” disclosure, containing all technical recall, trigger, and remote controls, appears at the bottom of the panel after the other workflow preferences, so simple-mode users need not encounter technical controls.
- The advanced disclosure exposes all current recall and trigger controls and is accessible to open and close.
- All user-visible Memory Recall mode cards, titles, custom status, trigger labels, and remote-control labels are in plain, nontechnical English, with no per-control descriptions.
- The simple choices are visibly labeled exactly “Find by words” and “Find by meaning”. Choosing “Find by words” sets only strategy=lexical; choosing “Find by meaning” sets strategy=hybrid and embeddingProvider=ollama. These persistence values remain internal and are not shown as simple-mode titles or options. Each choice updates only relevant fields in the selected Global or Project scope, preserving unrelated recall controls, trigger settings, inheritance, and existing overrides.
- Project scope does not expose global-only remote endpoint, authorization, or credentials; remote auth remains untouched.
- Effective custom or inherited configurations are not silently overwritten by the disclosure and display a truthful custom/inherited state.
- Correct the displayed fallback timeout from 10000ms to the runtime default 500ms.
- Derive the mode from existing strategy/provider values; add no schema or migration.

## Assumptions and scope
- Mode selection is reversible and derived from existing strategy/provider values.
- Dashboard Memory Recall section and tests.
- Generated CLI mirrors.
- Worker-code budget: 8k tokens or less; worker-verify budget: 4k tokens or less; primary budget: 8k tokens or less.
- Per ADR-005, total run cap is 32k tokens or 15 minutes.

## Acceptance criteria
1. Default UI shows exactly two plain-language English choices, “Find by words” and “Find by meaning”, in a deliberate, visually clear selection control with native accessible radio semantics, visible selected/focus/interaction styling, while advanced controls are collapsed.
2. The English “Advanced settings” disclosure exposes all current recall and trigger controls and can be opened and closed accessibly.
3. The visible choices “Find by words” and “Find by meaning” map internally to strategy=lexical only, and strategy=hybrid plus embeddingProvider=ollama, respectively. Choosing either modifies only those specified fields in the selected Global or Project scope and preserves unrelated fields, trigger settings, inheritance, and existing overrides.
4. Global-only remote authorization and endpoint controls remain unavailable in Project scope, and remote auth values are unchanged by mode selection.
5. Effective custom and inherited configurations are not silently overwritten by disclosure and display a truthful custom or inherited state.
6. The displayed default fallback timeout is 500ms.
7. Focused behavioral tests exercise the canonical rendered Settings component for both mode choices, scope boundaries, preservation, disclosure behavior, and timeout display; generated CLI mirrors are verified by `npm run check-cli` parity, without requiring duplicate tests against minified generated output.
8. A user or verifier can find the simple mode choices near the top of the Automation settings panel before the workflow preferences, and the collapsed “Advanced settings” disclosure appears after all other Automation-panel content—including explanatory notes and the feedback/save action—as the literal last content in the panel, at its bottom.
9. Every Memory Recall mode card, advanced setting title, custom status, trigger label, and global remote-control label is user-visible English in plain, nontechnical wording, with no per-control descriptions. No user-visible Memory Recall text contains Portuguese wording or technical Portuguese terms; mode labels are exactly “Find by words” and “Find by meaning” and expose no “Ollama”, “Lexical”, “hybrid”, or provider jargon.
10. Focused tests assert English visible mode labels “Find by words” and “Find by meaning”, English status/trigger/remote labels and absence of visible Portuguese technical terms, their internal mappings (strategy=lexical only; strategy=hybrid and embeddingProvider=ollama, respectively), and the selection control's visual interaction styling and accessible native radio semantics/state/focus visibility.
11. When workflow settings are unavailable or null during initial load, Settings renders its loading state without throwing or rendering the advanced disclosure; once workflow settings data is available, the controls render normally.

<!-- guarana:record:start -->
Status: VALIDATED
Proof: Fresh independent worker-verify PASS, all 11 criteria.; Focused Settings tests PASS (20/20).; Primary worker build PASS: Vite 6.4.6, 62 modules, plus sync-cli.; npm run check-cli PASS.; Specs validate PASS: 282 Markdown files, 114 feature specs, 54 ADRs, 312 links.; Diff-check PASS.; Nonblocking Vite port 24678 warning; no shipping or commit.
Change: none
<!-- guarana:record:end -->
