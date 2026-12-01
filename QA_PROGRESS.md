# QA progress tracker

Branch `qa/launch-readiness` (from `main` @ 893555d), pushed to `github.com/liudanielusc/Filipino-Mahjong` on 30 November 2026.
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

First mandate ("End-to-End QA, Optimization & Launch Readiness"):
- [x] Phase 0 baseline (above)
- [x] Phase 1 rules spec, traceability, oracle tests (31564d5)
- [x] Phase 2 functional and adversarial: integrity, error boundary, stale taps (2c2ffe4)
- [x] Phase 3 AI simulations: 1,000 AI and 10,000 bot games per preset (2a7d1fa harness; RC results below)
- [x] Phase 4 iPhone layout: 5 viewports, simulated safe areas (4585cd7, c9d7494)
- [x] Phase 5 UX and accessibility: axe clean, turn cue, sound toggle, first-launch hint (c9d7494, 39efd20)
- [x] Phase 6 test architecture: ESLint, coverage, Playwright journeys (d9d34a3, 99fb718, c9d7494)
- [x] Phase 7 performance: AI latency (QA-23 fix), boot, tap, memory (ac2f6ea, 92d1de3, 7c5437d)
- [x] Phase 8 security: CSP, no network, no debug surface, audit 0 (39efd20)
- [x] Phase 9 native readiness: static gate only; no Mac (3cedc22, 07896a0)
- [x] Phase 10 store readiness: listing, privacy, support, audit (3cedc22, 1ce344f)
- [x] Phase 11 CI/release: workflows prepared, never run (2a7d1fa)
- [x] Phase 12 certification: RELEASE_READINESS.md, RELEASE_CERTIFICATION.md

Second mandate ("production-ready App Store submission"):
- [x] QA-22 regression and 10,000-game Visayan rerun (378b5de)
- [x] Engine certification: win cross-check, rule-combination sims, QA-25 and QA-27 found and fixed (ac2f6ea, e1b3caf, 2a030d7)
- [x] Rules verification matrix against the written sources (RULES_VERIFICATION.md)
- [x] AI tiers (QA-11) and latency (QA-23); app performance
- [x] Resilience: corrupted storage E2E (J21), offline with zero errors (J19)
- [x] Production config: 1.0.0, branded launch image, third-party notices, Xcode 26 requirement (07896a0)
- [x] App Store materials (1ce344f)
- [x] Release-candidate simulations on final code (`scripts/certify-sims.sh`)
- [x] Final certification run (sign-off below)

## Release-candidate simulations (final code)

| Run | Pinoy Standard | Classic | Visayan |
|---|---|---|---|
| Bots, completed / run | 10,000 / 10,000 | 10,000 / 10,000 | 10,000 / 10,000 |
| AI (mixed levels), completed / run | 1,000 / 1,000 | 1,000 / 1,000 | 1,000 / 1,000 |
| Cross-checked bots, completed / run (wins checked) | 3,000 / 3,000 (19,684) | 3,000 / 3,000 (19,050) | 3,000 / 3,000 (19,110) |
| Errors / invariant violations / deadlocks / illegal | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |

Rule combinations (400 rulesets × 5 games): see sign-off.

## Sign-off (final certification run)

Final code: `98c28a5` on `qa/launch-readiness`. Later commits change documentation only.

| Gate | Where | Result |
|---|---|---|
| Lint, type check | local and GitHub CI | ✅ pass |
| `npx vitest run` | GitHub CI run 46557159338 (and locally) | ✅ 24 files, 235 passed, 1 skipped by design (`large.test.ts` needs LARGE_SIM) |
| Production build, `cap sync ios`, config gate | GitHub CI and local | ✅ pass; JS 275 kB (91 kB gzip); no E2E code in the release bundle (QA-28) |
| `npm audit` (all) / `--omit=dev` | GitHub CI and local | ✅ 0 / 0 vulnerabilities |
| `npx playwright test`, 5 viewports (Chromium) | GitHub CI run 46557159338 | ✅ 91 passed, 19 skipped by design, 0 failed |
| Rule combinations, 400 rulesets × 5 | local, final engine code | ✅ 1,999 / 1,999 completed, 0 failures, 15,208 offered wins cross-checked, 49 multi-winner hands. 1 game (combo-77-3) excused under QA-27: a warned ruleset where 446 of 451 hands were draws. The excuse requires the warning, 100+ completed hands and at least 90% draws. |
| Release-candidate simulations | local, final engine code | ✅ all clean (table above) |
| AI strength (2,000 hands × 3 pairings × 3 rulesets) | local | ✅ Hard > Medium > Easy on every ruleset |
| Native iOS compile / Simulator | GitHub macOS runner, `ios-simulator.yml` (Xcode 26.6) | ✅ builds; launches to the menu; felt (not white) at 2 s after the QA-29 fix; no JS or CSP errors in the app log |

Engine code (`src/engine`, `src/scoring`, `src/solver`, `src/rules`, `src/ai`) last changed in 2a030d7 (QA-27).
Every simulation above ran on that engine code. Later source changes touch only the E2E-hook guards in
`main.tsx` / `App.tsx` (QA-28) and two comments.
