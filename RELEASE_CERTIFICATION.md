# Release certification — Pinoy Mahjong 1.0.0 (iOS)

> **Update, 26 December 2026:** the app is now **Todas! Filipino Mahjong** ("Pinoy Mahjong" was already taken on the App Store),
> built with Xcode 27 and Capacitor 8.7.2, and checked on iPhone Duo sizes. Start from [docs/LAUNCH_KIT.md](docs/LAUNCH_KIT.md).
> Issues QA-31 to QA-35 are in KNOWN_ISSUES.md. The text below was written before the rename.

Date: 30 November 2026. Branch `qa/launch-readiness` on `github.com/liudanielusc/Filipino-Mahjong`. The final commit hash is in "Build identity" below.
Everything in this report was executed on a Windows 11 machine with Node 24. **No step ran on a Mac, in Xcode, on
an iOS Simulator or on an iPhone.** Browser results come from Chromium (Microsoft Edge) emulating iPhone
viewports; they are not native results.

## 1. Executive verdict

**GO for TestFlight.** No engineering blockers remain. The app builds and launches on iOS (Simulator, Xcode 26.6).
What remains is the owner's App Store Connect setup and upload (section 12), physical-iPhone acceptance (section 13)
and the owner's decisions and submission (section 14).

- **Zero open P0/P1 defects.** 29 issues were found; every P0 and P1 is fixed, with a regression test.
- **Zero known scoring crashes, illegal game states or tile-conservation violations** across 44,000 simulated
  matches:
  - 33,000 on the shipped presets;
  - 2,000 on random house-rule combinations;
  - 9,000 on the shipped presets where every offered win is also played out (cross-check).
- **Every automated release gate passes:** lint, type check, unit/integration/simulation suite, E2E suite on 5
  viewports, production build, iOS sync, iOS configuration gate, and dependency audit (section 5).
- **No material rules discrepancy.** Five rule questions are left for the owner. None affects the default game
  (RULES_VERIFICATION.md, U1–U5).
- **App Store metadata and compliance documents are prepared** (docs/STORE_LISTING.md, docs/PRIVACY.md,
  docs/SUPPORT.md).

**What only the owner can do:**
1. **Signing and upload:** create the App Store Connect app record and the `app-store` environment secrets, then
   push the tag `ios-v1.0.0-1`.
2. **Device check:** the app has run in the iOS Simulator but not yet on an iPhone. Section 13 covers what only a
   device can show.
3. **Public pages:** fill in a support/contact address, then publish the privacy policy and support page.

## 2. Build identity

| Item | Value |
|---|---|
| Repository / branch | `github.com/liudanielusc/Filipino-Mahjong`, `qa/launch-readiness`, based on `main` @ 893555d; fast-forwards onto `main` |
| Final code commit | `98c28a5` (later commits are documentation only); merged into `main` by PR #1 |
| Release-candidate tag | `v1.0.0-rc.1` (local, annotated; does **not** trigger any workflow) |
| App version / build | 1.0.0 / set by the release tag, `ios-v1.0.0-<build>` |
| Bundle ID | `io.github.liudanielusc.pinoymahjong` (permanent after the first upload) |
| Minimum iOS | 15.0 (Capacitor 8); Apple's floor is iOS 13 |
| Required toolchain | Xcode 26 / iOS 26 SDK (Apple requirement since 28 April 2026); the release workflow refuses older Xcode |
| Devices / orientation | iPhone only, landscape only, full screen |

## 3. Defect inventory (KNOWN_ISSUES.md has full details)

| Severity | Found | Fixed | Open |
|---|---|---|---|
| P0 | 1 (QA-22 scoring crash, Visayan) | 1 | 0 |
| P1 | 7 (QA-01 safe-area rack, 02 save integrity, 03 no error boundary, 04 raw engine error, 16 lifted tile covered, 20 release-config blocker, 25 endless match under a house rule) | 7 | 0 |
| P2 | 15 | 14 | 1: QA-12 Dynamic Type (documented, post-launch) |
| P3 | 5 (incl. QA-29, found natively) | 4 | 1: QA-14 per-game history (feature, post-launch) |
| Test harness only | 1 (QA-26) | 1 | 0 |

Every fixed defect is guarded by a regression test or an automated gate (lint, audit, config gate, CI). Defects found this
cycle and how:

| ID | How found | Fix | Regression |
|---|---|---|---|
| QA-22 | 10,000-game Visayan bot simulation | winning tile counted once when it sits in a set | `regressions.test.ts` replays the exact game |
| QA-23 | AI simulation latency (max 900 ms) | memoized shanten search, identical results | equivalence test on 20,000 hands; slow decisions now 0 |
| QA-25 | rule-combination simulation | minimum hand ignores the máno bonus | `scoring.test.ts` QA-25 |
| QA-27 | rule-combination rerun | validator: unwinnable minimum is an error; long-game warning | `persistence.test.ts` QA-27 |
| QA-11 | mixed-table and head-to-head simulations | distinct Medium | strength test asserts Hard > Medium > Easy |
| QA-21, 24 | security review, offline journey | CSP; native-only haptics; favicon | J19 fails on any console error or request failure |

## 4. Simulation results by ruleset (release-candidate code)

Every run checks invariants after every action:
- tile conservation, and each tile in exactly one place;
- hand sizes, and no flowers in play;
- joker placement;
- that each winning reading matches the winner's tiles;
- that each win is paid by all three others, with the discarder paying most;
- zero-sum balances, and that someone can always act.

| Run | Pinoy Standard | Classic (no joker) | Visayan |
|---|---|---|---|
| Bot matches, completed / run | 10,000 / 10,000 | 10,000 / 10,000 | 10,000 / 10,000 |
| — hands (draws) | 55,525 (700) | 69,408 (15,081) | 54,702 (244) |
| — actions checked | 2.12 M | 4.17 M | 2.90 M |
| AI matches (Easy/Medium/Hard mixed), completed / run | 1,000 / 1,000 | 1,000 / 1,000 | 1,000 / 1,000 |
| — hands | 5,635 | 5,699 | 5,604 |
| — win share per seat, Easy / Medium / Hard | 14.6% / 29.6% / 30.7% | 11.2% / 30.3% / 32.2% | 12.8% / 29.7% / 32.5% |
| Cross-checked bot matches, completed / run | 3,000 / 3,000 | 3,000 / 3,000 | 3,000 / 3,000 |
| — offered wins played out and settled | 19,684 | 19,050 | 19,110 |
| Engine errors / invariant violations / deadlocks / illegal AI actions | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| Win methods seen | discard, self-draw, bisaklat, robbed sagása | same | same, plus Beauty/NEWS instants |

**Rule combinations:** 2,000 matches over 400 random valid house-rule sets, mixing bots and all AI levels.
They include multiple winners, jokers in claims, discarded jokers, minimums, caps, máno bonuses and every length.

- **Final run:** 1,999 of 1,999 completed and 0 failures; 15,208 offered wins cross-checked; 49 hands with two
  winners.
- **One game excused:** combo-77-3, under a ruleset the setup screen now warns about. 446 of its 451 hands were
  draws (QA-27).
- **When a game is excused:** only when the ruleset carries the warning, more than 100 hands completed with
  invariants checked after every action, and at least 90% were draws. Any other non-termination still fails.
- **Earlier runs:** they found QA-25 and QA-27; both are fixed and replay clean.

**Reproduction tooling:** every failure can be replayed deterministically.
- `LARGE_SIM` / `SIM_VARIANT` / `SIM_GAMES` replay a preset run; seeds are per game.
- `COMBO_REPLAY=combo-<config>-<game>` replays one rule-combination game and writes `qa-artifacts/replay-*.json`.

## 5. Automated test results (final run)

| Gate | Command | Result |
|---|---|---|
| Lint | `npm run lint` | ✅ pass (local and CI) |
| Type check | `npx tsc --noEmit` | ✅ pass |
| Unit, integration, regression, default-size simulations | `npx vitest run` | ✅ 235 passed, 1 skipped by design (CI run 46557159338) |
| E2E (5 viewports: iPhone SE, 14, 15 Pro, 15 Pro Max, desktop) | `npx playwright test` | ✅ 91 passed, 19 skipped by design, 0 failed (CI) |
| Production build | `npx vite build` | ✅ 275 kB JS (91 kB gzip); no E2E code in release (QA-28) |
| iOS sync + configuration gate | `npx cap sync ios && node scripts/check-mobile-config.mjs` | ✅ pass (CI) |
| Dependency audit | `npm audit` | ✅ 0 vulnerabilities |

The E2E suite covers:
- 22 journeys: first launch with the tutorial hint, tutorial, statistics and rules; scripted self-draw, discard,
  AI and drawn-hand outcomes; chow, pung, kang, secret and joker play; illegal-move prevention; result
  explanations; full matches start to finish; pause, resume and reload; rule and difficulty changes; settings
  persistence; offline play with zero network requests and zero console errors; corrupted-storage recovery; the long-game warning, and
  leaving or restarting a match;
- layout on each viewport with simulated safe areas: tiles inside the insets, no overflow or scroll, touch
  targets, and the lifted-tile hit target;
- an axe accessibility scan of 5 screens, with no serious or critical findings;
- performance: boot, game start, tap latency, long tasks and memory.

## 6. AI and performance benchmarks

**Decision latency, desktop (6,000 positions per ruleset per level):**

| Ruleset | Easy p50 / p95 / p99 / max (ms) | Medium | Hard |
|---|---|---|---|
| Pinoy Standard | 0.11 / 0.33 / 0.59 / 8.8 | 0.90 / 2.50 / 3.82 / 27.7 | 0.86 / 2.48 / 3.97 / 27.9 |
| Classic | 0.10 / 0.30 / 0.56 / 2.6 | 0.86 / 2.95 / 5.15 / 38.4 | 0.83 / 2.95 / 5.06 / 52.3 |
| Visayan | 0.11 / 0.29 / 0.54 / 37.9 | 1.20 / 3.18 / 4.75 / 23.1 | 1.17 / 3.14 / 4.69 / 24.0 |

- Across the 3,000 release-candidate AI matches (about 614,000 decisions), no decision took 100 ms or more; the
  worst was 56 ms. Before QA-23 the worst case was about 900 ms.
- A phone is roughly 3–5× slower than this desktop, so p99 should stay near 20 ms. The table already paces AI
  moves for animation.

**Strength (2,000 hands per pairing, one strong seat against three weaker, q = quarter-unit):**

| Ruleset | Hard vs Easy | Medium vs Easy | Hard vs Medium |
|---|---|---|---|
| Pinoy Standard | +5.40 / −1.80 q per hand | +5.30 / −1.77 | +0.65 / −0.22 (win share 27.6%) |
| Classic | +7.79 / −2.60 | +6.72 / −2.24 | +0.91 / −0.30 (27.3%) |
| Visayan | +7.82 / −2.61 | +6.82 / −2.27 | +0.40 / −0.13 (27.0%) |

- The three levels are distinct.
- Hard's edge over Medium is real but modest, about 0.1–0.2 units per hand. A deeper Hard AI is a post-launch
  option.
- The AI sees only public information (PlayerView). All AI actions are re-validated by the engine, and none was
  ever illegal.

**App (production build in Chromium; iPhone 14 viewport at 4× CPU throttle, a rough phone proxy):**

| Metric | iPhone 14 viewport (4× throttle) | Desktop |
|---|---|---|
| Cold start to menu | 401 ms | 176 ms |
| First contentful paint | ≈ 250 ms (unthrottled) | ≈ 260 ms |
| Long tasks at boot | 0 | 0 |
| New game to tiles on screen | 670 ms | 144 ms |
| Tap to tile selected | 7.5 ms | 8.4 ms |
| JS heap over an 8-hand session | 5.6 → 6.7 MB (no growth trend) | 5.6 → 6.6 MB |

- Bundle size: 275 kB JS (91 kB gzip), 14 kB CSS. Everything is local; there are no network requests.

## 7. Rules verification

RULES_VERIFICATION.md compares every shipped default with five written Filipino sources:
- mahjongero (family baseline);
- Mahjong Pros (mirrors mahjongero);
- mahjongero Visayan;
- Mahjong Tayo;
- Southerly Mahjong.

Results:
- **No Fail rows.**
- **Pass:** core structure, claims, joker basics, tódas/búnot payments, all Classic Family values, jai alai.
- **Documented variants**, all configurable house rules: quick-win amount, kang rates, siete pares set, game
  length, sagása robbing.
- **Unresolved, for the owner (U1–U5):**
  - Visayan Beauty claimed from the left player's discard (single source; not implemented);
  - whether the Visayan joker covers honors;
  - the value of "international";
  - default game length;
  - quick-win amount.

No Hong Kong, Japanese or Chinese Official rule is substituted anywhere. RULES_SPECIFICATION.md maps every rule ID
to its tests.

## 8. Security and privacy

- **No network access.** There is no fetch, XHR or WebSocket code and no external URL. E2E J19 runs offline and
  asserts zero requests. Production builds carry a strict CSP: same-origin scripts only, no remote connections,
  `object-src 'none'`.
- **No secrets** are in the repository. Signing uses App Store Connect API keys stored as GitHub environment
  secrets, which do not exist yet. Nothing sensitive is logged; `console.*` is a lint error.
- **No permissions** are requested: no camera, microphone, location, contacts, photos or tracking. Haptics need no
  permission.
- **Local data only.** Saved game, settings, presets and statistics live in UserDefaults through Capacitor
  Preferences (declared in PrivacyInfo.xcprivacy, reason CA92.1). Corrupted data is detected (integrity checks,
  tile conservation) and discarded safely; unit tests cover it and E2E J21 checks it in the browser.
- **No debug surface in release.**
  - `?seed=`, `?safe=` and `?scenario=` exist only in dev and E2E builds.
  - Release sets `CAPACITOR_DEBUG = false`, which the config gate enforces.
  - Capacitor logging is `debug`-only.
- **Dependencies:** `npm audit` reports 0 vulnerabilities (production and dev). Runtime dependencies are React and
  Capacitor (MIT), plus Apache Cordova portions (Apache-2.0); notices ship in the app.
- **App Privacy answer:** "Data Not Collected". Tracking: No. Export compliance: no non-exempt encryption
  (`ITSAppUsesNonExemptEncryption = false`).

## 9. Production build and iOS readiness (static checks only)

| Check | Result |
|---|---|
| Production web build | passes (section 5) |
| `cap sync ios` (Swift Package Manager, Capacitor 8.6.3) | passes |
| Config gate (`scripts/check-mobile-config.mjs`) | passes. It checks: bundle ID; encryption key; privacy manifest; iPhone-only; landscape-only; full screen; `CAPACITOR_DEBUG = false`; iOS 15 target; version 1.0.0 matches `package.json`; app icon; branded launch image (not the Capacitor placeholder) |
| App icon | 1024 × 1024, RGB, no alpha, drawn in code |
| Launch screen | felt background with the app's tile, drawn in code (`scripts/make-splash.py`) |
| Xcode compile (Debug, iOS Simulator SDK 26.5, Xcode 26.6) | ✅ `** BUILD SUCCEEDED **`, GitHub macOS runner. Runs [46592417400](https://github.com/liudanielusc/Filipino-Mahjong/actions/runs/46592417400), [46594071759](https://github.com/liudanielusc/Filipino-Mahjong/actions/runs/46594071759) and [46597279626](https://github.com/liudanielusc/Filipino-Mahjong/actions/runs/46597279626) |
| Simulator launch (iPhone Pro simulator, cold boot) | ✅ installs and launches. At 2 s the screen is the felt colour, the web view background set by the QA-29 fix (it was white before). At 8 s and 20 s it shows the main menu: tiles in system Chinese fonts, the first-launch hint, landscape, clear of the Dynamic Island. |
| App log during launch | ✅ no JavaScript errors, no Content-Security-Policy violations (WebKit/simulator housekeeping messages only) |
| Release archive, signing, device run | not executed: needs the owner's signing secrets (release workflow) and an iPhone |

## 10. App Store submission readiness

| Item | Status |
|---|---|
| Name, subtitle, promotional text, description, keywords, category | drafted (docs/STORE_LISTING.md). App name availability unchecked. |
| Screenshots | inventory and captions drafted. **Images must be captured natively** (Simulator or device); none exist yet. |
| Privacy policy | drafted (docs/PRIVACY.md). Needs a contact address and a public URL. |
| Support page | drafted (docs/SUPPORT.md). Needs a contact address and a public URL. |
| App Privacy questionnaire | "Data Not Collected"; no tracking |
| Age rating | gambling audit done. Recommended "None" for simulated gambling (4+); conservative "Infrequent" gives 13+. **Owner decides.** |
| Export compliance | answered in Info.plist; nothing to file |
| App Review notes | drafted |
| Third-party licenses | `third-party-notices.txt` ships inside the app |
| Monetization, ads, analytics, accounts | none |

## 11. Tests that could not be executed here

- A device run. The Simulator build and launch did run (section 9). Still owed on a real iPhone:
  - real-touch input;
  - real safe areas on a device;
  - haptics;
  - sound after the first tap;
  - VoiceOver on device;
  - backgrounding;
  - termination by the system or the user;
  - low-memory behaviour;
  - Instruments profiling.
- `ios-release.yml` (signed archive and upload) has never run: it needs the owner's secrets and tag. `ci.yml`
  and `ios-simulator.yml` have run green on GitHub.
- Signing, archive, upload and TestFlight processing.
- Dynamic Type / Larger Text (QA-12: the app does not follow it; documented).
- Real-phone performance. Browser CPU throttling is only a proxy.
- Browser emulation is not native testing; this report never presents it as such.

## 12. Exact steps to TestFlight (owner; nothing below has been run)

1. **Repository:** `liudanielusc/Filipino-Mahjong` (public). `main` and `qa/launch-readiness` were pushed on 30
   November 2026. Open the PR:
   ```bash
   gh pr create --base main --head qa/launch-readiness --title "QA: launch readiness 1.0.0" --body-file RELEASE_CERTIFICATION.md
   ```
2. **CI:** check that `ci.yml` (verify + e2e) is green on the PR, then merge (fast-forward or merge commit).
3. **First native compile** (unsigned, about 10 macOS minutes):
   ```bash
   gh workflow run ios-simulator.yml --ref main -f launch=true
   gh run watch
   ```
   Download the launch screenshot artifact; the table must be in landscape with no tile under the island.
4. **App Store Connect:** Apps → + → New App: iOS, name "Pinoy Mahjong", bundle ID
   `io.github.liudanielusc.pinoymahjong` (register it under Identifiers first if needed), SKU of your choice.
5. **GitHub → Settings → Environments → `app-store`:**
   - allow branch `main` and tags `ios-v*`;
   - add secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` and `APPLE_TEAM_ID` (the same values as your other
     apps).
6. **Upload** (pushing this tag *is* the upload approval):
   ```bash
   git tag ios-v1.0.0-1 main
   git push origin ios-v1.0.0-1
   ```
   The workflow:
   - checks that Xcode is version 26 or later;
   - runs lint, type check, tests and build;
   - archives Release with automatic cloud signing;
   - verifies the archive's `CAPACITOR_DEBUG` flag;
   - uploads to App Store Connect.

   Build numbers must increase on every upload (`ios-v1.0.0-2`, …).
7. **TestFlight:** after processing (usually 5–30 minutes), add yourself as an internal tester and install with
   the TestFlight app.

## 13. Physical-iPhone acceptance checklist

Use at least one notched or Dynamic Island iPhone; an iPhone SE-size screen too if you have one.

**Install and launch**
- [ ] Installs from TestFlight; the icon is correct; the launch screen shows the felt and tile (no Capacitor logo).
- [ ] Opens in landscape (either side); portrait is never used; rotating 180° works.
- [ ] First launch: the menu shows the "New to Filipino mahjong?" hint, and How to play is highlighted.

**Layout and touch**
- [ ] All 17 tiles are visible and tappable, none under the Dynamic Island or notch, on both landscape sides.
- [ ] Tap a tile: it lifts. Tap it again: it is discarded. Fast double taps never show an error.
- [ ] Claim buttons (Chow / Pung / Kang / Pass / Tódas) are easy to hit; the home indicator area does not steal taps.

**Game play**
- [ ] Play 3 full games:
  - one Pinoy Standard (default);
  - one Classic (no joker);
  - one Visayan, including a Beauty or NEWS if one comes up.
- [ ] Win at least one hand by discard (Tódas) and one by self-draw (Búnot); the result screen explains the score.
- [ ] Each difficulty level feels different: Easy clearly weaker, Hard hardest.
- [ ] Opponent turns feel smooth on every level, with no freezes.

**Saving and resume**
- [ ] Mid-hand, go to the home screen for a minute, then return: the game is intact.
- [ ] Mid-hand, force-quit the app, then reopen: Continue restores the same hand. The last move may be lost only
  if you quit within a moment of making it.
- [ ] Start a new game while one is saved: you are asked to confirm.

**Offline, feedback and accessibility**
- [ ] Airplane mode: everything works.
- [ ] Sound plays after the first tap and the table's sound toggle works. Note whether sound follows the
  ring/silent switch (WKWebView audio behaviour, not verified here).
- [ ] Haptics on tile actions (if the phone supports them).
- [ ] VoiceOver: tiles, seats ("…, to play") and buttons are announced sensibly.
- [ ] Reduce Motion (Settings → Accessibility): animations are minimal.

**Statistics, rules and settings**
- [ ] Statistics update after a game; Reset asks first.
- [ ] Rules matches the table you chose, including house-rule changes.
- [ ] Setup with a minimum hand above 1 unit shows the long-game warning; a minimum above the cap disables Start.

**Rulesets × AI levels (one short game each; set Length to "A set number of hands", 4 hands)**

| | Easy | Medium | Hard |
|---|---|---|---|
| Pinoy Standard (joker) | [ ] | [ ] | [ ] |
| Classic (no joker) | [ ] | [ ] | [ ] |
| Visayan | [ ] | [ ] | [ ] |

- [ ] Visayan: a Beauty (one of each dragon) or NEWS (one of each wind) on your first turn pays at once. If
  neither comes up after a few deals, note it; the simulations cover it (QA-22).
- [ ] Scoring: on one result screen per ruleset, add up the listed ambitions and check the payments: the discarder
  pays double on tódas, and everyone pays double on búnot.

**Interruptions**
- [ ] During an AI turn: a phone call or Siri, Control Center, a notification banner, locking the screen. On
  return, play continues and nothing is skipped.
- [ ] Low Power Mode on: play is still smooth.

**Extended play**
- [ ] One full default game (one round) without leaving the app, then New game twice in a row; no slowdown.
- [ ] Battery and heat are reasonable over 20 minutes; no crash. If a crash happens, TestFlight sends crash reports
  to App Store Connect.

**Rules validation by experienced Filipino Mahjong players (at least two, ideally one Visayan player)**
- [ ] Play Pinoy Standard and Classic and confirm:
  - claims and claim priority;
  - flowers and replacements;
  - the joker reveal and its limits;
  - kang, secret and sagása payouts;
  - tódas/búnot payments;
  - máno rotation.
- [ ] Play Visayan and confirm honors in play, Beauty/NEWS timing and payouts, and that thirteen flowers is off.
- [ ] Give an answer on each open question in RULES_VERIFICATION.md:
  - U1: Beauty from the left player's discard;
  - U2: the Visayan joker on honors;
  - U3: the "international" value;
  - U4: default length;
  - U5: quick-win amount.
- [ ] Note any table rule they expect that the setup screen cannot express. These are post-launch candidates,
  not 1.0 blockers, unless a default is wrong.

## 14. Submitting the approved build (owner, after acceptance)

1. App Store Connect → Pinoy Mahjong → the 1.0.0 version page:
   - paste the promotional text, description, keywords, support URL and privacy policy URL from
     docs/STORE_LISTING.md;
   - set the category to Games → Board (secondary Card);
   - set the price to Free;
   - upload the 6.9" landscape screenshots.
2. **App Privacy:** Data Not Collected → Publish.
3. **Age Rating:** answer the questionnaire per docs/STORE_LISTING.md. Simulated gambling: your decision, "None"
   or "Infrequent".
4. **Build:** select the TestFlight build you accepted.
5. **App Review Information:** paste the review notes and your contact details (no demo account needed).
6. **Release option:** manual release recommended for 1.0.0.
7. **Add for Review → Submit.** This is the step only you should take.
8. After approval, release it. Afterwards, tag the shipped commit (`git tag v1.0.0 <sha>`).

Rollback options are in HANDOFF.md: expire a TestFlight build, revert a merge, or submit a fixed higher version.
