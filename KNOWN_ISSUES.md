# Known issues

Status: **open** · **fixed** (with the commit and the regression test) · **wontfix / documented**.
Severity follows QA_MASTER_PLAN.md.

| ID | Sev | Area | Issue | Status |
|---|---|---|---|---|
| QA-01 | P1 | iPhone layout | In landscape on notched / Dynamic Island iPhones, the rack width is computed from `100vw` and ignores `safe-area-inset-left/right`, so a 17-tile hand can run under the sensor housing. | fixed: layout uses --safe-* (env() on device); rack width subtracts left/right insets; `tests/e2e/layout.spec.ts` asserts tiles stay inside simulated insets on 5 viewports |
| QA-02 | P1 | Data integrity | A save file that parses as JSON but has a malformed match (missing arrays, wrong tile ids) is trusted and can crash the table on load. | fixed: `persistence/integrity.ts` checks structure, tile conservation and playability on load; `tests/unit/robustness.test.ts` (9 corruption cases) |
| QA-03 | P1 | Stability | No React error boundary: any render error leaves a blank screen with no way back. | fixed: `ui/ErrorBoundary.tsx` (back to menu / discard saved game) |
| QA-04 | P1 | UX | A stale or double tap (e.g. tapping a tile again after it was discarded) shows the raw engine error "Illegal action discard:0:12 …" in a toast that never closes. | fixed: stale taps are ignored silently; other errors show a plain message that fades after 4 s; robustness tests |
| QA-05 | P2 | UX | Starting a new game silently replaces the saved game; no confirmation. | fixed: confirmation before a new game replaces a game in progress |
| QA-06 | P2 | UX | Sound can only be toggled from the setup screen, not during a game. | fixed: Sound on/off button on the table |
| QA-07 | P2 | Accessibility | Whose turn it is relies mainly on a gold glow (colour); needs a non-colour cue. | fixed: ▶ marker and "to play" in the seat label, as well as the glow |
| QA-08 | P2 | Security (dev only) | `npm audit`: 6 vulnerabilities in dev/test tooling (vite 5, vitest 2, esbuild, tinypool). None ship in the app bundle (`npm audit --omit=dev` = 0). | fixed: vite 8.4, vitest 5.1, plugin-react 6.3, Capacitor 8.6.3; `npm audit` = 0 (all deps) |
| QA-09 | P2 | Debug exposure | `?seed=` URL parameter fixes the deal in production builds; should be dev-only. | fixed: `?seed=` only in dev and `VITE_E2E=1` builds |
| QA-10 | P2 | Code quality | No lint step; one unused parameter (`ai/policy.ts`). | fixed: ESLint 10 + typescript-eslint + react-hooks (`npm run lint`); found and fixed 2 setState-in-effect patterns; engine code may not import UI (lint rule) |
| QA-11 | P2 | AI | Hard is only marginally stronger than Medium (+0.06 to +0.3 q/hand over 1,200–2,000 hands). | open |
| QA-12 | P2 | Accessibility | Text sizes are fixed px; iOS Dynamic Type is not followed. | open |
| QA-13 | P2 | CI | CI runs on every push with no path filters and no E2E job; no simulator-build job. | open |
| QA-14 | P3 | Feature | No per-game history list (statistics exist). | open |
| QA-15 | P3 | Onboarding | First launch does not suggest the tutorial. | open |
| QA-16 | P1 | Touch | Found by E2E: on short landscape screens a selected (lifted) tile is overlapped by the action row, so the second tap ("tap again to discard") hit the action bar instead. | fixed: rack stacks above the action row; layout test checks the hit target and discards by double tap |
| QA-17 | P2 | Accessibility | Found by axe: discard ponds had aria-label without a role; tile buttons' SVG glyph text did not match their spoken names. | fixed: ponds are labelled groups; tile faces are CSS background images (also removes the only dangerouslySetInnerHTML); explicit labels on setup selects; axe scan now clean (serious/critical) on 5 screens |
| QA-18 | P2 | Layout | Found in screenshots: on iPhone SE the right opponent's badge was clipped at the screen edge. | fixed: badges never overflow; difficulty label hidden for side opponents under 760 px; layout test checks badge bounds |
| QA-19 | P2 | App Store | UI text used gambling-flavoured words ("Dollar Table", "jai alai side pot … collects the pot"), which matters for the simulated-gambling age-rating question. | fixed: shown as "Whole Units" and "jai alai bonus" (ids unchanged) |
| QA-20 | P1 | Release | Release builds left `CAPACITOR_DEBUG` undefined, so Info.plist would hold "" and the TestFlight workflow's archive check (`= "false"`) would stop every release. The Fantasy Basketball Tracker project has the same setup (not changed here). | fixed: Release sets `CAPACITOR_DEBUG = false`; config gate enforces it |
