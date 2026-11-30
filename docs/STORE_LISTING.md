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

> Pinoy Mahjong brings the Filipino family game to your iPhone. Hold 16 tiles, race to complete five sets and a
> pair, and collect flowers along the way. Claim a chow, pung or kang, declare a secret or a sagása, and win by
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

## Age rating questionnaire — analysis (owner decides)

- **Simulated gambling.** The game keeps a points score ("units") between four players. There is no wagering, no
  currency, no chips, no casino theme, no prizes and no purchases. The UI was reworded to avoid "pot" and "dollar"
  (QA-19). **Recommended answer: None.**
  - **Caveat:** mahjong is often associated with gambling. If you want to stay conservative, answer
    "Infrequent/Mild", which raises the rating to 13+.
- **Everything else** (violence, sexual content, profanity, horror, drugs, user-generated content, web access,
  chat): None.
- **Expected rating:** 4+ with "None" for simulated gambling.

## App Review notes (draft)

> Single-player mahjong against computer opponents. No account, network access, purchases or ads. To try a full
> hand quickly: New game → Start game, tap a tile and tap it again to discard. "How to play" has a guided tutorial.
> Points shown are game scores only.

## Privacy (App Store Connect "App Privacy")

- Data collection: **"No, we do not collect data from this app."**
- Tracking: none. No third-party SDKs; dependencies are React and Capacitor core, haptics and preferences.
- Privacy policy URL: required. Publish `docs/PRIVACY.md` (for example via GitHub Pages) and enter its URL.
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
| Code dependencies | React (MIT), Capacitor core/iOS/haptics/preferences (MIT) | Permissive |
| Rules text | Written for this app from the sources cited in docs/RULES.md | Original wording |
| Splash images | Capacitor defaults (plain) | Replace with a branded splash before release (optional) |

## Screenshots needed

The 6.9" iPhone set (1320 × 2868 portrait or 2868 × 1320 landscape; this app is landscape): table mid-hand, claim
prompt, a winning-hand result, setup with house rules, tutorial. Capture them from the iOS Simulator (manual
`ios-simulator.yml` job or a Mac). The browser screenshots in `qa-artifacts/` are for QA only, not for the store.
