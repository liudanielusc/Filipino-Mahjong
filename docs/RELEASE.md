# Release: TestFlight, then the App Store

No Mac is needed. GitHub Actions builds, signs and uploads on a macOS runner (`.github/workflows/ios-release.yml`,
adapted from the Fantasy Basketball Tracker's). Nothing is pushed, tagged or uploaded without the owner's say-so.

App: **Pinoy Mahjong** · bundle ID **`io.github.liudanielusc.pinoymahjong`**. The ID is permanent after the first
upload, so change it now if you want a different one: `capacitor.config.ts`, `scripts/check-mobile-config.mjs`,
`ios/App/App.xcodeproj/project.pbxproj` and the release workflow.

## Current state (2026-11-23)

- **iOS project** (`ios/`): Capacitor 8 with Swift Package Manager. It is landscape-only, iPhone-only, has the
  status bar hidden, the privacy manifest (UserDefaults, CA92.1), `ITSAppUsesNonExemptEncryption = false`, a commit
  stamp (`PMGitCommit`) and an app icon drawn by `scripts/make-icon.py`.
- **Configuration gate:** `node scripts/check-mobile-config.mjs` passes.
- **Not yet built or run on a device.** The project has never been compiled by Xcode, because there is no Mac
  here. The first CI archive is the first real compile.
- **Repository:** local git with `main` and the QA branch `qa/launch-readiness`; `origin` points to
  the public GitHub repository `liudanielusc/Filipino-Mahjong` (first pushed 30 November 2026). No environment or
  secrets yet. See HANDOFF.md.

## One-time setup (owner)

1. Create the GitHub repository and push `main`, only when you decide to. `ci.yml` then runs typecheck, tests,
   build, `cap sync ios` and the configuration gate on every push.
2. **App Store Connect → Apps → + New App**: platform iOS, name, primary language, bundle ID
   `io.github.liudanielusc.pinoymahjong` (register it first under Certificates, Identifiers & Profiles if it isn't
   listed), and any SKU.
3. **GitHub → repo → Settings → Environments → New environment `app-store`**:
   - Deployment branches and tags: `main` and the tag pattern `ios-v*`.
   - Secrets: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` and `APPLE_TEAM_ID`. These are the same values as your
     other apps' `app-store` environments; one API key works for every app in the team.

## Each TestFlight build

```bash
git tag ios-v1.0.0-1      # on a commit already on main; raise the build number every upload
git push origin ios-v1.0.0-1
```

Or use Actions → iOS release → Run workflow on `main`. Pushing the tag or running the workflow **is** the approval:
the upload starts at once.

## Before App Store review

- **Device test.** Play several full hands on a real iPhone and check:
  - landscape layout on notched phones (safe areas);
  - tap targets in the rack;
  - sound after the first tap, and haptics;
  - resume after the app is killed;
  - VoiceOver announcements.
- **Age rating:** see the analysis in `docs/STORE_LISTING.md`. The app shows game points only, with no wagering,
  currency, purchases or prizes, and the UI avoids pot/dollar wording (QA-19). Recommended: "None" for simulated
  gambling (4+); "Infrequent/Mild" (13+) is the conservative alternative. The owner decides.
- **Privacy:** App Privacy answers are no data collected and no tracking. Publish a privacy policy URL saying so.
- **Listing:** screenshots (6.9" iPhone, landscape), description, keywords, support URL.
- **Content check:** tile art is drawn in code and the icon from shapes. The tile glyphs use the system's Chinese
  serif font on iOS (Songti/PingFang), so no font is bundled. Re-check this if a custom font is added.
- **Privacy report:** confirm the manifest with Xcode's privacy report on the archive.
