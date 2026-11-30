# QA progress tracker

Branch `qa/launch-readiness` (from `main` @ 893555d). Nothing is pushed: there is no GitHub repo yet.
Update this file at the end of every phase.

## Phase 0 — baseline (2026-11-29, Windows 11, Node 24.18.1, npm 11.16.0)

| Check | Command | Result |
|---|---|---|
| Type check | `npx tsc --noEmit` | ✅ 0 errors |
| Unit + sim tests | `npx vitest run` | ✅ 17 files, 182/182 passed (48.6 s) |
| Production build | `npx vite build` | ✅ JS 273 kB (91 kB gzip), CSS 13.7 kB |
| iOS sync | `npx cap sync ios` | ✅ |
| iOS config gate | `node scripts/check-mobile-config.mjs` | ✅ |
| Prod dependency audit | `npm audit --omit=dev` | ✅ 0 vulnerabilities |
| Dev dependency audit | `npm audit` | ⚠️ 6 (2 critical, 1 high, 3 moderate), all dev tooling → QA-08 |
| Dead code | `tsc --noUnusedLocals --noUnusedParameters` | ⚠️ 1 unused param in src → QA-10 |
| Network use | grep for fetch/XHR/WebSocket/URLs | ✅ none; app is fully offline |
| Logging | grep console.* | ✅ none |
| Lint | — | ⚠️ no linter configured → QA-10 |
| Native iOS build | — | ⛔ not possible here (no Mac) |
| Android | — | n/a (no Android project) |

Inventory: engine (rules, wall/deal, hand state machine, solver, scoring), AI (3 levels), UI (home, setup with
presets, table, results, rules overlays, tutorial, statistics), persistence (session saves, presets, settings,
stats), iOS shell (Capacitor 8 SPM, landscape-only, privacy manifest), CI + TestFlight workflows (never run).

## Phase log

- [x] Phase 0 baseline
- [ ] Phase 1 rules spec + traceability + oracle tests
- [ ] Phase 2 functional + adversarial
- [ ] Phase 3 AI simulations
- [ ] Phase 4 iPhone layout
- [ ] Phase 5 UX + accessibility
- [ ] Phase 6 test architecture (lint, coverage, E2E)
- [ ] Phase 7 performance
- [ ] Phase 8 security
- [ ] Phase 9 native readiness
- [ ] Phase 10 store readiness
- [ ] Phase 11 CI/release
- [ ] Phase 12 certification
