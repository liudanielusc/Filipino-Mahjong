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
- **Privacy policy URL:** https://liudanielusc.github.io/Filipino-Mahjong/PRIVACY.html
- **Support URL:** https://liudanielusc.github.io/Filipino-Mahjong/SUPPORT.html
- **Marketing URL** (optional): https://liudanielusc.github.io/Filipino-Mahjong/

These are published with GitHub Pages from `/docs` on `main`. The contact channel is the repository's GitHub Issues
page. To use an email instead, edit `docs/PRIVACY.md` and `docs/SUPPORT.md` and merge to `main`.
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

## Screenshots: ready to upload (6.9" iPhone, 2868 × 1320, landscape)

The files in `store/screenshots/` are rendered by `.github/workflows/store-screenshots.yml`. That workflow runs
WebKit, the engine iOS uses for this app, on macOS, so tile glyphs use the iPhone's system fonts. They show the
app's real screens:
- shots 1, 2, 4, 5 and 6 come from a seeded real game and the real menus;
- shot 3 comes from a scripted winning deal, so the result screen shows a full breakdown.

App Store Connect scales the 6.9" set for smaller iPhones. To use captures from a TestFlight build instead, take
them on a 6.9" iPhone in landscape.

Upload in this order:

| Order | File | Screen | Suggested caption |
|---|---|---|---|
| 1 | `01-table.png` | A hand in progress, a tile lifted to discard | Classic Filipino 16-tile mahjong |
| 2 | `02-claim.png` | Claiming a discard (Chow / Pass) | Claim chow, pung and kang |
| 3 | `03-result.png` | Winning hand with the score breakdown | Every winning hand explained |
| 4 | `04-setup.png` | New game: presets and house rules | Play by your family's house rules |
| 5 | `05-tutorial.png` | Guided practice lesson | Learn as you play |
| 6 | `06-home.png` | Main menu | Three rule sets, three AI levels |

App Store screenshots carry no caption text of their own; the captions are for your reference.
