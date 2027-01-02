# Pinoy Mahjong

> **Update, 26 December 2026:** the app is now **Todas! Filipino Mahjong** ("Pinoy Mahjong" was already taken on the App Store),
> built with Xcode 27 and Capacitor 8.7.2, and checked on iPhone Duo sizes. Start from [docs/LAUNCH_KIT.md](docs/LAUNCH_KIT.md).
> Issues QA-31 to QA-35 are in KNOWN_ISSUES.md. The text below was written before the rename.

A four-player Filipino (Pinoy) Mahjong game against AI opponents, built on a configurable rules engine.

- Rules spec: [docs/RULES.md](docs/RULES.md)
- Architecture and phase plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

Decisions D1–D6 were approved on 2026-11-23: jokers on by default (flipped joker, 3 wild copies), the Classic
Family ¼-unit payout table, East-only games by default, siete pares with a chow or a pung, a landscape table, and
React + TypeScript + Vite + Capacitor.

The App Store page (texts, pictures, icon) lives in [`store/`](store/README.md) and changes with every feature.

## Status

**Phase 8 (polish and iOS shell) is done, except the on-device test.**
- **Tutorial** (`src/tutorial/`, `src/ui/tutorial/`): 16 lessons. Six are practice tasks on real engine positions
  (discard, chow, pung, secret, a joker búnot, tódas). The buttons are the engine's legal actions, and a wrong
  move gets a hint.
- **Coach** (`src/coach/`, `src/ui/practice/`): any hand is played again from the match's seed and action log, and the Hard player says what it would
  have done with what you could see. Daily problems come from whole computer-played hands, and your own costly discards come back to play again.
- **Ask the coach** (`src/coach/ask.ts`, `src/ui/practice/AskScreen.tsx`): any hand, entered tile by tile, under any ruleset. It says what to throw, what
  the hand waits for with the odds and what each tile would be worth, or whether to take a tile someone threw. The tiles become a normal seat view, so the
  answer is the one the same hand would get at the app's own table. Nothing entered is saved.
- **Score a real game** (`src/scorer/`, `src/ui/scorer/`): keeps score for a table playing with real tiles. A win is entered tile by tile, or as the
  value the table agreed. The app finds the best way to count it under the house rules, says who pays what, tracks the máno, and evens
  everyone out at the end. Units only: nothing in the app handles money.
- **Tournament night** (`src/tourney/`, `src/ui/tourney/`): two to eight real tables over one to eight rounds. Seats are drawn so people meet new opponents
  (with 16 players, nobody meets anyone twice in the first three rounds), a table's scores are typed in or kept on its own score sheet, and the last
  round can seat the best four together. Standings and seats copy as text for a group chat. Saved on the device as `pinoy-mahjong.tourney.v1`.
- **Statistics** (`src/stats/`, `StatsScreen.tsx`):
  - games, hands, win rate, self-draw share, discard wins, deal-ins, average per hand and per game;
  - best hand, joker usage, máno win rate and longest streak, winning patterns, average game length;
  - results per AI level.
  - Each hand and game is counted once, even across reloads.
- **Feedback** (`src/ui/feedback/`):
  - synthesized sound effects (Web Audio, no audio files);
  - haptics via `@capacitor/haptics`;
  - an `aria-live` region announcing discards, claims, your turn and results;
  - subtle animations (drawn tile, new meld, dialogs, active seat), off under reduced motion.
- **iOS shell:**
  - **Project:** `capacitor.config.ts` and `ios/` (Capacitor 8 with Swift Package Manager). Landscape-only,
    iPhone-only, status bar hidden, privacy manifest, export compliance, commit stamp, and an icon drawn by
    `scripts/make-icon.py`.
  - **Storage:** saves use Capacitor Preferences on iOS and localStorage on the web.
  - **Release:** `scripts/check-mobile-config.mjs` (passes), `.github/workflows/ci.yml` and `ios-release.yml`
    (TestFlight, adapted from your other app). The steps are in [docs/RELEASE.md](docs/RELEASE.md).
- **Performance:** AI decisions on desktop take 1.4–1.5 ms at the median and under 10 ms at the 95th percentile
  (`tests/sim/perf.test.ts`).
- **Not done:** the iPhone device test and any TestFlight build. There is no git repository or GitHub remote yet,
  and Xcode has never compiled the project.

**Phase 7 (game lifecycle) is done.**
- **Home** (`src/ui/HomeScreen.tsx`): Continue (shows ruleset and hand), New game, rules.
- **Setup** (`src/ui/setup/`): pick a ruleset (built-in or custom) and change any house rule. Every control is a
  data entry in `fields.ts`, checked by `validateRules`, and Start is disabled while there are errors. Also: AI
  level per opponent, game speed, animation and sound.
- **Custom presets** (`src/persistence/presets.ts`): save as new, save changes, delete, and restore default rules.
- **Saves** (`src/persistence/session.ts`): the match, AI levels, speed and the AI's random-number state are saved
  after every move. A game closed at any moment, even mid-claim, resumes exactly.
  - Verified by a unit test (identical state and identical play afterwards).
  - Verified in the browser (page reload in a claim window → Continue → same rack, claim bar and dial).
- **Storage** (`src/persistence/storage.ts`): localStorage behind a small interface, ready for Capacitor
  Preferences. Corrupt saves and presets are discarded, never trusted.
- **Settings:** game speed and reduced animation apply immediately. The sound setting is stored, ready for
  Phase 8.

**Phase 6 (table UI) is done.** `npm run dev` opens a playable game: Pinoy Standard against three Medium AIs.
Add `?seed=…` to the URL for a repeatable deal.
- **Table** (`src/ui/table/`):
  - Opponents left, top and right with seat wind, máno badge and streak, score, hidden-hand count, melds (the
    claimed tile turned sideways, secret kangs face down) and flowers.
  - Four discard ponds around a centre dial showing round, hand, tiles left and the joker indicator.
  - Your rack: tap to select, tap again or press Discard. Jokers carry a gold "J", tiles you can't discard are
    dimmed, and the drawn tile sits apart.
- **Actions** (`ActionBar.tsx`): only legal ones are shown. On a claim, the matching tiles are highlighted and each
  chow option shows its three tiles.
- **Result screen** (`src/ui/result/`): the winning hand grouped as scored, the winning tile, method and wait, each
  joker shown as the real tile with what it stood for, ambitions and values, who paid what, and running totals.
- **Rules / Jokers overlays:** generated from the ruleset; opening them never touches the game.
- **Layout:** landscape-first (checked at 844×390 and 1280×800). Portrait phones get a "turn sideways" screen.
- **Accessibility:** tiles are buttons with VoiceOver names ("6 Bamboo, joker"), and reduced motion is respected.

**Phase 5 (AI) is done.**
- **Opponents** (`src/ai/`): Easy, Medium and Hard. They decide from the `PlayerView` only and pick from the
  engine's legal actions, which the engine re-checks.
  - **Easy:** lowest shanten, with occasional slips.
  - **Medium:** adds ukeire (live improving tiles), a flush leaning and selective claims.
  - **Hard:** adds a danger model and an emergency fold.
- **Shanten** (`src/solver/shanten.ts`): joker-aware, for both shapes.
- **Results:** against Easy, Hard and Medium win 41–52% of hands and gain about 5–9 quarter-units per hand. Hard is
  only marginally ahead of Medium (see ARCHITECTURE.md §7).
- **Commands:**
  - Strength runs: `$env:AI_HANDS='2000'; npx vitest run tests/sim/ai.test.ts -t strength`
  - Legality fuzz: `$env:AI_FUZZ_HANDS='10000'; npx vitest run tests/sim/ai.test.ts -t fuzz`

**Phase 4 (scoring) is done.**
- **Scorer** (`src/scoring/`): `evaluate.ts` tries every reading of a win and every place the winning tile can sit,
  scores the ambitions from the ruleset's payout table, and keeps the best.
- **Payments** (`payments.ts`): the tódas/búnot multipliers, flat amounts, the dealer bonus, the cap and doubles.
- **Settlement** (`settle.ts`): every win is settled into the match balances. The jai alai pot is paid between
  hands.
- **Minimum hand** (`minimum.ts`): a win below the table's minimum is never offered.
- **Rules text** (`src/rules/describe.ts`): the guide, Joker Rules and scoring reference text is generated from the
  config.
- **History:** each hand's scoring breakdown (ambitions, wait, jokers used, payments) is kept in the match history.

The simulation (6,000 hands over 6 rulesets, including all three payout tables, a minimum hand, a cap and doubles)
checks after every hand that each win was scored and paid by all three others, that no win fell below the minimum
or went over the cap, and that balances sum to zero.

**Phase 3 (gameplay) is done.**
- **Hand state machine** (`src/engine/hand/`): `legalActions` plus `apply`, which rejects any illegal action.
- **Claims:** priority and head bump.
- **Kongs:** kang, secret and sagása with gifts and instant payouts, plus robbing a sagása.
- **Jokers:** the restrictions are enforced in play.
- **Draws:** flowers drawn in play are replaced, and an exhausted wall ends the hand as a draw.
- **Visayan:** Beauty and NEWS.
- **Hand solver** (`src/solver/`): every way to read a hand as 5 báhay + eye or siete pares, plus waits.
- **Match layer** (`src/engine/match.ts`): replay from seed + action log.
- **Saves** (`src/persistence/save.ts`): versioned save files.
- **Player view** (`src/engine/view.ts`): hides other hands and the wall, ready for the AI.

The exit run passed: **10,000 seeded hands over 4 rulesets** with every invariant checked after every action.

**Phase 2 (core engine) is done.** In place: tile catalog, rules schema, presets (Pinoy Standard, Classic no-joker,
Visayan), three payout tables, rules validation, seeded RNG, dice, wall break and build, deal, flower replacement,
deal-time instants, joker reveal, seating and winds, first-dealer choice, and match progression (dealer rotation,
streaks, prevailing wind, game lengths, jai alai). The page in the browser is only a placeholder showing one
seeded deal. The table UI comes in Phase 6.

## Commands

```powershell
npm install
npm test            # Vitest unit tests (engine only, no DOM)
npm run typecheck
$env:FUZZ_HANDS='10000'; npm run fuzz   # long simulation (about 5 minutes); default is 300 hands
npm run dev         # placeholder page at http://localhost:5173
npm run table-night  # play together on one Wi-Fi: serves the game to every phone at home (relay/README.md)
```

## Layout

| Path | Contents |
|---|---|
| `src/rules/` | The only place rules live: `catalog.ts` (tile kinds), `tileset.ts` (physical set and roles per ruleset), `schema.ts`, `presets.ts`, `scoringTables.ts`, `validate.ts`, `merge.ts` |
| `src/engine/` | `rng.ts`, `dice.ts`, `wall.ts`, `seating.ts`, `setup.ts` (deal, flowers, joker reveal), `progression.ts`, `notation.ts` |
| `src/engine/hand/` | Hand state machine: `types.ts`, `legal.ts`, `reducer.ts`, `start.ts`, `query.ts` |
| `src/engine/match.ts`, `view.ts` | Match lifecycle, replay, the player-visible view |
| `src/solver/` | Joker-aware hand solver |
| `src/persistence/` | Versioned save files |
| `src/ui/` | React UI: `game/useGame.ts` (driver: AI timing, human legal actions), `table/`, `result/`, `tiles/` (SVG tile art), `styles.css` |
| `tests/sim/` | Fuzz simulation. `tests/helpers/bots.ts` holds the test bots (not the game AI). |
| `tests/unit/` | One test file per area. `tests/helpers/scripted.ts` builds exact walls for scenario tests. |

Money-like values are integer quarter-units (4 q = 1 unit) everywhere in the engine.
