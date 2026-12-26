# Release readiness — scorecard

> **Update, 26 December 2026:** the app is now **Todas! Filipino Mahjong** ("Pinoy Mahjong" was already taken on the App Store),
> built with Xcode 27 and Capacitor 8.7.2, and checked on iPhone Duo sizes. Start from [docs/LAUNCH_KIT.md](docs/LAUNCH_KIT.md).
> Issues QA-31 to QA-35 are in KNOWN_ISSUES.md. The text below was written before the rename.

Summary of RELEASE_CERTIFICATION.md (the full evidence) for Pinoy Mahjong 1.0.0, as of 30 November 2026.
**Verdict: GO for TestFlight.** The app builds and launches in the iOS Simulator (Xcode 26.6), and every automated
gate is green. What remains is the owner's: signing setup and upload, iPhone acceptance testing, and submission.

| # | Area | Score | Basis |
|---|---|---|---|
| 1 | Rules accuracy | 9 / 10 | Rules matrix against 5 sources, no Fail rows; oracle brute-force agreement; 5 owner questions (U1–U5), none affecting the default game |
| 2 | Engine correctness and stability | 10 / 10 | 44,000 simulated matches with full invariants; 57,844 offered wins cross-checked; QA-22/25 fixed with replays |
| 3 | AI | 8 / 10 | Legal and information-safe in every simulation; three distinct levels; Hard's edge over Medium is modest |
| 4 | UX and flows | 8 / 10 | 22 E2E journeys; error boundary, resume, confirm-before-replace, first-launch hint; per-game history is not built (QA-14) |
| 5 | Accessibility | 7 / 10 | axe clean on 5 screens; labelled tiles, seats and turn cue; reduced motion; no Dynamic Type (QA-12); VoiceOver untested on device |
| 6 | iPhone layout | 8 / 10 | 5 viewports with simulated safe areas, touch targets and hit-testing in the browser; not yet seen on a real notch or Dynamic Island |
| 7 | Performance | 9 / 10 | AI p99 under 6 ms desktop; no decision of 100 ms or more in 614k; boot without long tasks; flat memory; phone numbers are a proxy |
| 8 | Security | 9 / 10 | No network, strict CSP, no secrets, no debug surface in release, audit 0 |
| 9 | Privacy | 10 / 10 | Collects nothing; privacy manifest; App Privacy "Data Not Collected" |
| 10 | Automated tests | 9 / 10 | 235 Vitest tests; 91 Playwright tests on 5 viewports, green in GitHub CI; regression test per defect; deterministic replays; non-UI coverage about 97% lines |
| 11 | CI / release workflows | 9 / 10 | `ci.yml` and `ios-simulator.yml` green on GitHub; Xcode 26 enforced; the signed release workflow has never run (needs secrets) |
| 12 | Native iOS readiness | 7 / 10 | Builds with Xcode 26.6 and launches to the menu in the iOS Simulator (no JS or CSP errors; QA-29 fixed); not yet signed or run on a device |
| 13 | App Store readiness | 7 / 10 | Listing, audit, privacy, support, compliance, licenses ready; screenshots, contact address and age-rating choice outstanding |
| | **Overall** | **85 / 100** | Weighted equally (sum of 13 scores × 100 / 130 = 84.6) |

## Remaining steps to the App Store

1. ✅ PR #1 merged with CI green; PR #2 (launch flash) merged.
2. ✅ `ios-simulator.yml` compiles and launches the app.
3. App Store Connect record and the `app-store` environment secrets; tag `ios-v1.0.0-1` uploads a build.
4. Physical-iPhone acceptance checklist passed (RELEASE_CERTIFICATION.md §13).
5. Contact address, privacy and support URLs, screenshots and the age-rating choice.
