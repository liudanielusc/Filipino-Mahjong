# Release: TestFlight, then the App Store

No Mac is needed. GitHub Actions builds, signs and uploads on a macOS runner (`.github/workflows/ios-release.yml`,
adapted from the Fantasy Basketball Tracker's). Nothing is pushed, tagged or uploaded without the owner's say-so.

App: **Todas! Filipino Mahjong** (label "Todas"), bundle ID **`io.github.liudanielusc.pinoymahjong`**, permanent after the
first upload. **The owner's step-by-step guide is [LAUNCH_KIT.md](LAUNCH_KIT.md).**

## How it is built

- **Toolchain:** the `xcode-27` runner (Xcode 27, iOS 27 SDK). Apple warns about older SDKs now (ITMS-90725) and refuses them
  from April 2027.
- **`ios-release.yml`** signs in the cloud and uploads. Its first step, `scripts/check-asc.mjs`, checks the secrets, the key,
  the app record and the build number before anything slow runs.
- **`ios-simulator.yml`** needs no secrets. It launches the app on an iPhone and on the iPhone Duo, and makes the unsigned
  Release archive with the same checks as the real release.
- **`node scripts/check-mobile-config.mjs`** and **`node scripts/check-store.mjs`** are the configuration and store gates; both
  run in CI.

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
- **Listing:** everything to paste is in LAUNCH_KIT.md.
- **Content check:** tile art is drawn in code and the icon from shapes. The tile glyphs use the system's Chinese
  serif font on iOS (Songti/PingFang), so no font is bundled. Re-check this if a custom font is added.
- **Privacy report:** confirm the manifest with Xcode's privacy report on the archive.
