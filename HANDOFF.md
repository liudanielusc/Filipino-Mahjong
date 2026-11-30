# Handoff — resume here

**Project:** `C:\Users\liuda\Projects\pinoy-mahjong` (Pinoy Mahjong, React + TS + Vite + Capacitor 8 iOS).
**Branch:** `qa/launch-readiness` (local only). `main` = 893555d (initial commit). Remote `origin` is configured
(`liudanielusc/pinoy-mahjong`) but the GitHub repo does not exist yet. **Never push, tag or run remote workflows
without the owner's explicit say-so** (each push needs fresh approval; pushing an `ios-v*` tag uploads to TestFlight).

## Where things are

- Docs: `docs/RULES.md` (research + rules), `docs/ARCHITECTURE.md`, `docs/RELEASE.md`, QA docs at the repo root.
- Tracker: `QA_PROGRESS.md` (phase checklist), `KNOWN_ISSUES.md` (IDs QA-xx).
- Commands:
  - `npm test` runs all Vitest tests (unit + default-size simulations, about 1–2 min).
  - `npx tsc --noEmit` type checks.
  - `npm run build` builds the web app.
  - `npx cap sync ios`, then `node scripts/check-mobile-config.mjs`, prepares and checks the iOS project.
- The dev server for the browser pane is the `pinoy-mahjong` entry in `C:\Users\liuda\.claude\skills\.claude\launch.json` (port 5174).

## Decisions so far

- The QA scope is this app only (see QA_MASTER_PLAN.md). Android, multiplayer and monetization are out of scope.
- All iPhone checks are browser emulation. Native verification needs a Mac or the macOS CI job.

## Done so far on this branch (newest last)

1. Phase 0 baseline and QA docs (bc19016)
2. Phase 1 rules spec, oracle tests (31564d5)
3. Phase 2 integrity, error boundary, UX fixes (2c2ffe4)
4. Tooling: vite 8 / vitest 5 / ESLint 10, `npm run lint`, `npm run verify` (see git log)

## Next steps

See the unchecked phases in QA_PROGRESS.md and the open items in KNOWN_ISSUES.md.
