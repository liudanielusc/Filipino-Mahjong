# QA Master Plan — Pinoy Mahjong launch readiness

Scope: the **Pinoy Mahjong** app in this repository (React + TypeScript + Vite, wrapped in Capacitor 8 for iOS).
Mahjong variants in this app are all Filipino: **Pinoy Standard**, **Classic (no joker)** and **Visayan**, plus
custom presets built from them. The separate `Projects/hk-mahjong` web prototype (Hong Kong rules, plain JS, no
iOS shell, no repo) is **out of scope**; it shares no code with this app.

Out of scope by design: Android (no Android project exists and none was requested), multiplayer (none exists), and
monetization, ads or analytics (none authorized).

## Environment limits (stated up front)

- **No Mac.** No Xcode, iOS Simulator, XCTest or signing, so there is no native iOS build or native UI test. Every
  iPhone check here is browser emulation, and is labelled as such.
- **No GitHub remote yet** at the start of QA (the repository `liudanielusc/Filipino-Mahjong` was first pushed on 30 November 2026, on the owner's instruction) and Actions minutes are
  limited. Nothing remote is run. Workflows are prepared and validated only as files.

## Phases → how each is executed here

| Phase | Approach | Evidence lands in |
|---|---|---|
| 0 Audit & baseline | typecheck, full Vitest suite, build, `cap sync`, iOS config gate, `npm audit`, dead-code check | QA_PROGRESS.md |
| 1 Rules & engine | `RULES_SPECIFICATION.md` with rule IDs; traceability matrix to tests; independent table-driven scoring oracle tests | RULES_SPECIFICATION.md, `tests/unit/oracle.test.ts` |
| 2 Core functionality | Playwright journeys in the real built app + adversarial unit tests (stale/double actions, corrupt saves) | `tests/e2e/`, `tests/unit/robustness.test.ts` |
| 3 AI | legality and information-hiding tests; seeded simulations of full games per variant with completion/deadlock/conservation/latency stats | `tests/sim/`, `scripts/large-sim.sh` output (`qa-artifacts/sim-*.json`) |
| 4 iPhone layout | Playwright screenshots at SE / 14 / 15 Pro / Pro Max landscape sizes with simulated safe-area insets; overflow and touch-target assertions | `qa-artifacts/` screenshots, `tests/e2e/layout.spec.ts` |
| 5 UI/UX & a11y | heuristic review per persona; fixes; accessibility assertions (names, roles, focus, reduced motion) | KNOWN_ISSUES.md |
| 6 Automated testing | Vitest (unit/integration/property/sim), Playwright (E2E/visual/a11y), coverage via v8 | QA_PROGRESS.md |
| 7 Performance | AI latency percentiles, game-init time, bundle size, long-session memory in the browser | RELEASE_READINESS.md |
| 8 Security & privacy | audit (prod + dev), secrets scan, storage/input validation, permissions, privacy manifest vs behaviour | RELEASE_READINESS.md |
| 9 Native readiness | static validation of the Xcode project, plist, privacy manifest and icon; list what needs a Mac | RELEASE_READINESS.md |
| 10 App Store | draft listing, age-rating analysis, privacy policy draft, licensing review | `docs/STORE_LISTING.md`, `docs/PRIVACY.md` |
| 11 CI/release | path filters, caching, lint/E2E jobs, manual-only macOS jobs; exact commands | `.github/workflows/`, HANDOFF.md |
| 12 Certification | rerun everything from clean; final review; verdict | RELEASE_READINESS.md |

## Severity

P0 game-breaking / security / data loss / launch blocker · P1 wrong rules, major function or usability ·
P2 minor function, visual or performance · P3 polish. All P0 and P1 must be closed before readiness.
