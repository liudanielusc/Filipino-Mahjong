# App Store listing — draft for review

Nothing here has been submitted. Every field needs the owner's approval before it goes into App Store Connect.

## Identity

| Field | Draft | Notes |
|---|---|---|
| App name (30 max) | **Pinoy Mahjong** | Check availability in App Store Connect. Fallback: "Pinoy Mahjong: Filipino Tiles". |
| Subtitle (30 max) | **Filipino 16-tile mahjong** | 24 characters. |
| Bundle ID | `io.github.liudanielusc.pinoymahjong` | Permanent after the first upload. |
| Primary category | Games → Board | Secondary: Games → Card. |
| Price | Free, no in-app purchases | No monetization is authorized. |
| Copyright | © 2026 liudanielusc | Replace with your legal name if preferred. |
| Languages | English | The UI is English, with Filipino and Chinese table terms. |

## Promotional text (170 max)

> Play Filipino mahjong the way it's played at home: 16-tile hands, flowers, a flipped joker, chow, pung and kang,
> and the máno keeping the deal. Three AI opponents.

## Description

> Pinoy Mahjong brings the traditional Filipino tile game to your iPhone: a strategy game of sets, timing and
> reading the table. Hold 16 tiles, race to complete five sets and a pair, and collect flowers along the way. Claim a chow, pung or kang, declare a secret or a sagása, and win by
> tódas or búnot.
>
> • Authentic Filipino rules: winds and dragons count as flowers, a joker is turned up each hand, the máno keeps the
> deal, and ambitions such as escalera and siete pares score extra.
> • House rules your way: play without the joker, choose the payout table, game length, siete pares, kang and máno
> rules, or the Visayan style with winds and dragons in play. Save your own presets.
> • Three AI opponents (Easy, Medium, Hard) that play by the same rules you do and never see your tiles.
> • Learn as you play: an interactive tutorial, rules that match your settings, and a clear breakdown of every
> winning hand.
> • Statistics, sound, haptics and VoiceOver support.
> • Works completely offline. No ads, no accounts, no data collection.
>
> Scores are game points only. There is no betting, no money and nothing to buy.

## Keywords (100 max)

`mahjong,filipino,pinoy,tiles,mahjongg,majong,board game,tile game,joker,offline,classic,family` (94 characters).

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

## App Review notes (draft)

> Pinoy Mahjong is a traditional tile-based strategy game (Filipino mahjong) for one player against three
> computer opponents. There is no account, network access, purchase, advertising or wagering. "Units" are
> mahjong points: the losers of a hand give points to the winner, as in the table game, and points have no
> value outside the game.
>
> To try a hand: tap New game, then Start game. Tap a tile, then tap it again to discard. When a win or claim
> is possible, a button appears above your tiles. "How to play" opens a guided tutorial hand. The app is
> landscape-only on iPhone.

## Privacy (App Store Connect "App Privacy")

- Data collection: **"No, we do not collect data from this app."**
- Tracking: none. No third-party SDKs; dependencies are React and Capacitor core, haptics and preferences.
- Privacy policy URL and Support URL: both required. Publish `docs/PRIVACY.md` and `docs/SUPPORT.md` (GitHub Pages from `/docs` on `main` needs a public repository on the free plan; any static host works) and enter their URLs. Fill in the contact address first.
- Privacy manifest: `ios/App/App/PrivacyInfo.xcprivacy` declares UserDefaults (reason CA92.1) and no tracking.

## Support page (draft text)

> **Pinoy Mahjong support.** Questions or bug reports: open an issue at the project's GitHub page or email
> <support address to be provided by the owner>. The app stores your saved game, settings and statistics only on
> your device; deleting the app removes them.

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

## Screenshots: inventory and captions

Required: one set for the 6.9" iPhone display (2868 × 1320 landscape; App Store Connect scales it for smaller
iPhones). Up to 10 allowed; 5 recommended. Capture them from the iOS Simulator (the manual `ios-simulator.yml`
job, or a Mac) or from a TestFlight build on an iPhone 16/17 Pro Max. The browser screenshots in `qa-artifacts/`
are QA evidence only, not store assets: they are not native renders.

| # | Screen | How to get there | Caption (≤ 40 characters reads best) |
|---|---|---|---|
| 1 | The table mid-hand, your 17 tiles, a selected tile lifted | New game → Start game, play a few turns | Classic Filipino 16-tile mahjong |
| 2 | Claim prompt (Pung / Chow / Pass buttons above the rack) | Play until an opponent discards a tile you can claim | Claim chow, pung and kang |
| 3 | Winning hand result with the score breakdown | Win a hand (Tódas or Búnot) | Every winning hand explained |
| 4 | Setup with house rules open (jokers, scoring) | New game → expand the rule groups | Play by your family's house rules |
| 5 | Guided tutorial | How to play | Learn as you play |
| 6 (optional) | Statistics | Statistics after a few games | Track your wins and best hands |

Check each shot for a full rack inside the safe area (no tile under the Dynamic Island), and no debug overlays.
E2E-only URL hooks do not exist in release builds.
