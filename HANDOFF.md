# Handoff — resume here

> **Update, 26 December 2026:** the app is now **Todas! Filipino Mahjong** ("Pinoy Mahjong" was already taken on the App Store),
> built with Xcode 27 and Capacitor 8.7.2, and checked on iPhone Duo sizes. Start from [docs/LAUNCH_KIT.md](docs/LAUNCH_KIT.md).
> Issues QA-31 to QA-35 are in KNOWN_ISSUES.md. The text below was written before the rename.

**Project:** `C:\Users\liuda\Projects\pinoy-mahjong` (Pinoy Mahjong, React 18 + TypeScript + Vite 8 + Capacitor 8 iOS).
**Branch:** `qa/launch-readiness`, based on `main` @ 893555d. **Repository:** `https://github.com/liudanielusc/Filipino-Mahjong`
(public), `origin`. `main` and `qa/launch-readiness` were first pushed on 30 November 2026, on the owner's instruction.

**Never push, create the repo, open or merge a PR, run a remote workflow or push a tag without the owner's explicit
say-so.** Each push needs its own approval. Pushing an `ios-v*` tag (or running "iOS release") uploads to TestFlight
at once.

## Status

The QA mandate (QA_MASTER_PLAN.md) has been executed locally. The verdict and scorecard are in RELEASE_READINESS.md,
per-phase results in QA_PROGRESS.md, and every defect in KNOWN_ISSUES.md. What remains needs things this machine
does not have: a GitHub repository, a Mac/Xcode (or the macOS CI job), signing secrets, a real iPhone, and the
owner's decisions.

## Commits on `qa/launch-readiness` (oldest first)

| Commit | What |
|---|---|
| bc19016 | Phase 0 baseline, QA docs |
| 31564d5 | Rules specification, traceability, independent oracles |
| 2c2ffe4 | Save integrity, crash recovery (error boundary), UX fixes |
| d9d34a3 | Dev tooling upgrade (vite 8, vitest 5), ESLint 10, setState-in-effect removed |
| 99fb718 | Coverage tooling and tests for uncovered branches |
| 4585cd7 | Safe-area layout fix, E2E hooks, Playwright suite (WIP) |
| c9d7494 | E2E green on 5 viewports; tap, a11y and clipping fixes |
| 2a7d1fa | CI/release workflows, large-simulation harness, gambling-neutral wording |
| 3cedc22 | CAPACITOR_DEBUG release-blocker fix, store listing and privacy policy drafts |
| 378b5de | QA-22 scoring crash fix (Visayan beauty + self-draw) |
| ac2f6ea | Win cross-check, rule-combination sims, fast shanten (QA-23), rules matrix |
| 39efd20 | CSP, first-launch hint, native-only haptics, perf spec |
| 07896a0 | Version 1.0.0, branded launch image, third-party notices |
| e1b3caf, 73a7bbb | Minimum hand ignores the máno bonus (QA-25), combo replay tooling |
| 1ce344f | App Store materials: gambling audit, export compliance, screenshots, support page |
| 92d1de3 | Distinct AI levels (QA-11), per-level latency report |
| 2a030d7 | Validator: unwinnable or long-game minimums (QA-27); release-candidate sim script |
| 7c5437d … 98c28a5 | Boot perf test, certification docs, J22, E2E code dropped from release (QA-28) — **final code** |
| later | Documentation only (final results) |

`git log --oneline main..qa/launch-readiness` shows the exact list.

## Local commands

```bash
npm ci                                   # clean install (lockfile is committed)
npm run verify                           # lint + typecheck + all Vitest tests + production build
npx playwright test                      # E2E: 5 viewports, journeys, layout, axe, perf (local Edge; ~10 min)
npx playwright test --project=iphone-14  # one viewport
bash scripts/large-sim.sh                # 1,000 AI games + 10,000 bot games per variant (~15–25 min)
npx cap sync ios && node scripts/check-mobile-config.mjs   # iOS project sync + release-configuration gate
npm audit                                # dependency audit (0 at last run)
```

Screenshots, simulation JSON and performance JSON land in `qa-artifacts/` (git-ignored).

## Next steps on GitHub (run only with the owner's approval, in this order)

1. ~~Create the repository~~ — done: `liudanielusc/Filipino-Mahjong` (public).
2. ~~Push `main` and the QA branch~~ — done on 30 November 2026. Open the PR:
   ```bash
   gh pr create --base main --head qa/launch-readiness --title "QA: launch readiness" --body-file RELEASE_READINESS.md
   ```
   This runs `ci.yml` once (Linux: verify job, then the Playwright e2e job). Check that both jobs pass.
3. Merge the PR when CI is green (`gh pr merge --squash` or a merge commit; the owner chooses).
4. ~~First native compile~~ — done: builds and launches in the Simulator (Xcode 26.6). To repeat it (about 10 macOS
   minutes, free on a public repository):
   ```bash
   gh workflow run ios-simulator.yml --ref main -f launch=true
   gh run watch
   ```
   Download the screenshot artifact and check the table in landscape with the notch/Dynamic Island.
5. One-time App Store setup (owner, in App Store Connect and repo settings): create the app record with bundle ID
   `io.github.liudanielusc.pinoymahjong`; create the `app-store` environment (branches `main`, tags `ios-v*`) with
   secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID`. See docs/RELEASE.md.
6. TestFlight build (this **is** the upload approval):
   ```bash
   git tag ios-v1.0.0-1 main
   git push origin ios-v1.0.0-1
   ```
7. Test on a real iPhone (docs/RELEASE.md "Before App Store review"), fill in the listing from docs/STORE_LISTING.md,
   publish docs/PRIVACY.md and add its URL, answer the age-rating questionnaire, then submit for review — only on
   the owner's instruction.

## Rollback

- **Before anything is pushed:** everything is local. `git checkout main` returns to the pre-QA app; the QA branch
  stays intact. To drop one QA commit: `git revert <sha>` on the branch.
- **After the PR is merged:** `git revert -m 1 <merge-sha>` on `main` (or revert the squash commit) and push with
  approval.
- **A bad TestFlight build:** expire it in App Store Connect → TestFlight; fix, then tag a higher build number
  (`ios-v1.0.0-2`). Build numbers can never be reused.
- **After App Store release:** submit a fixed version with a higher version number. Use "Remove from sale" in App
  Store Connect only for a serious problem.
- **Dependencies:** `package-lock.json` is committed; `git checkout <sha> -- package.json package-lock.json && npm ci`
  restores any earlier dependency set.

## Decisions waiting for the owner

- Age-rating answer for simulated gambling: "None" (4+, recommended) or "Infrequent/Mild" (13+). See
  docs/STORE_LISTING.md.
- Support/contact email for the privacy policy and the support page (placeholders in docs/PRIVACY.md and
  docs/STORE_LISTING.md).
- Where to host the privacy policy (e.g. GitHub Pages from `docs/`).
- App name availability in App Store Connect, and the final copyright line.
- Whether to make the repository public.

## Where things are

- Rules research and the rules text: `docs/RULES.md`; architecture: `docs/ARCHITECTURE.md`; release: `docs/RELEASE.md`.
- QA: `QA_MASTER_PLAN.md`, `QA_PROGRESS.md`, `KNOWN_ISSUES.md`, `RULES_SPECIFICATION.md`, `RELEASE_READINESS.md`.
- Tests: `tests/unit` (engine, rules, scoring, oracles, robustness), `tests/sim` (fuzz, AI, perf, large sims),
  `tests/e2e` (Playwright journeys, layout, perf).
- E2E-only hooks (`?seed=`, `?safe=`, `?scenario=`) exist only in dev and `VITE_E2E=1` builds, never in release.
