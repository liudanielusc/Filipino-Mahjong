# App Store listing: reasoning behind the answers

The text to paste, the screenshots and the steps are in [LAUNCH_KIT.md](LAUNCH_KIT.md), generated from `store/`. This page
keeps the evidence for the questionnaire answers. Nothing here has been submitted.

## Name

**Todas! Filipino Mahjong**, chosen by the owner on 26 December 2026. The working name "Pinoy Mahjong" is a live app by
Rotate Games, LLC, and App Store names must be unique. The bundle ID, repository name, storage keys and the "Pinoy
Standard" rule set keep the old word; players never see the first three, and the last is a rule set, not the app's name.

## Gambling audit (2026-11-30) and age rating guidance (owner decides)

**What the app contains.** The code and every screen were audited:
- No real-money gambling: no purchases, no currency, no deposits, no prizes and no external links.
- No wagering or betting step of any kind: nothing is staked before a hand, and nothing can be bought or won.
- Scoring is traditional mahjong points ("units"). After each hand the loser(s) give points to the winner, and
  the running totals are shown. Points have no value outside the game and reset with each new game.
- Wording: the UI uses "units", "pays" and "paid immediately" for these point transfers. The words "pot",
  "dollar", "bet" and "money" do not appear (QA-19). The optional jai alai rule is shown as a points "bonus".
- No casino theme, cards, chips, slot or roulette imagery.

**Describe it as:** a traditional tile-based strategy game (mahjong) played against computer opponents for points.

**Simulated Gambling question.** Apple applies this to apps that simulate gambling (casino games, betting).
Recommended answer: **None**, because there is no wagering, stake or casino-style play, and points are only
the game's score. Expected rating: **4+**.
- **Conservative alternative:** mahjong is widely associated with gambling, and App Review may see it that way.
  Answering "Infrequent" simulated gambling gives **13+** (Apple's current tiers are 4+, 9+, 13+, 16+ and 18+;
  "Infrequent simulated gambling" is listed under 13+). It avoids a review question at the cost of a higher age
  rating. If App Review asks, the App Review notes below explain the scoring.

**Note:** since 16 November 2026 App Store Connect shows extra content descriptors in the questionnaire;
answer them from the facts above (no wagering, no purchases, no user content).

**Every other category** (violence, sexual content, profanity, horror, drugs, medical, user-generated content,
unrestricted web access, chat, location, contests): **None**.

## Export compliance

`ITSAppUsesNonExemptEncryption = false` in Info.plist, so App Store Connect does not ask on each build. The app
makes no network connections and uses no encryption of its own; it relies only on iOS. No export documentation is
needed. The configuration gate checks the key.

## App Privacy

"No, we do not collect data from this app." No tracking and no third-party SDKs. `ios/App/App/PrivacyInfo.xcprivacy`
declares UserDefaults (reason CA92.1). The policy and support pages are served by GitHub Pages from `/docs` on `main`;
contact is the repository's Issues page.

## Assets and licensing

| Asset | Origin | License status |
|---|---|---|
| Tile faces | Drawn in code (`src/ui/tiles/tileArt.ts`, ported from the owner's hk-mahjong project) | Original work |
| App icon | Generated from shapes (`scripts/make-icon.py`) | Original work |
| Sounds | Synthesized at runtime (Web Audio, `src/ui/feedback/sound.ts`) | Original work, no samples |
| Fonts | System fonts only; none bundled | No license needed |
| Code dependencies | React, React DOM, Scheduler (MIT); Capacitor core, iOS, Haptics, Preferences (MIT); Apache Cordova portions inside Capacitor iOS (Apache-2.0) | Permissive. Notices ship inside the app as `third-party-notices.txt` (`scripts/make-notices.mjs`). |
| Rules text | Written for this app from the sources cited in docs/RULES.md | Original wording |
| Launch image | Drawn from shapes (`scripts/make-splash.py`), same felt and tile as the icon | Original work. The config gate rejects Capacitor's placeholder. |

## Screenshots

`store-screenshots.yml` renders them in WebKit, the engine iOS uses, on macOS. All show the app's real screens from a seeded
game; only the winning hand is a scripted deal. Sizes follow Apple's specification as read on 26 December 2026.
