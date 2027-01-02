# Pinoy Mahjong — Architecture, State Model and Plan

Status: **draft for review** (Phase 1). It goes with [RULES.md](RULES.md).

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript, `strict` | The engine types (tiles, melds, actions) catch whole classes of illegal-move bugs at compile time. |
| Engine | Pure TS modules, **no DOM or React imports** | It runs unchanged in Vitest (Node), in the app and in a Web Worker. |
| UI | React 18 + Vite | Matches `fantasy-roster-tracker` and `finance-plan-app`, so the same toolchain and CI patterns apply. |
| iOS | Capacitor 8 (`@capacitor/ios`, `@capacitor/preferences`, haptics) | Same App Store route as your other apps. Nothing is built or submitted without your go-ahead. |
| Tests | Vitest, plus a Node simulation script | Engine-first testing. UI tests are thin. |
| Tile art | Inline SVG drawn in code | No licensed art. The approach is ported from `hk-mahjong/src/ui/tileArt.js`. |

**New folder:** `Projects/pinoy-mahjong`, separate from `hk-mahjong`. From the HK project it only ports the
seeded RNG and tile-art code. Its evaluator, patterns and game loop are 13-tile/faan-specific, so they are not
reused.

## 2. Module layout

```
src/
  rules/                 ← the only place rules live
    catalog.ts           tile kinds, groups, roles (playable | flower), counts, display names
    schema.ts            RulesConfig types and defaults, plus validateRules() for impossible combinations
    presets/             pinoyStandard.ts, classicNoJoker.ts, visayan.ts, scoring tables
    describe.ts          config → human-readable rules (feeds the Rules Guide and Joker Rules screens)
  engine/
    rng.ts               seeded PRNG (sfc32), serializable state
    wall.ts              build, shuffle, dice break, draw-front / flower-back pointers, exhaustion
    seating.ts           seat winds from the dealer, turn order, the "left of" relation
    progression.ts       match-level: dealer rotation, streak, prevailing wind, game end (pure functions)
    hand/
      state.ts           HandState and PlayerState types
      actions.ts         Action union (draw, discard, chow, pung, kang, secret, sagasa, win, pass)
      legal.ts           legalActions(state, seat) — the only source of "what can I do"
      reducer.ts         apply(state, action) → { state, events }. Rejects anything not in legalActions.
      claims.ts          claim window, priority, head bump, robbing a sagása
      flowers.ts         replacement loops, deal-time instants
      joker.ts           reveal, live copies, discard/claim restrictions
    view.ts              viewFor(state, seat) → PlayerView, with hidden information removed
  solver/
    counts.ts            34-slot count vectors + joker count
    decompose.ts         standard 5 báhay + eye, all decompositions, joker-aware, memoized
    sietePares.ts        7 pairs + 1 báhay
    waits.ts             winning tiles for a 16-tile hand, wait-type classification
    shanten.ts           distance to ready for the AI (standard + siete pares), joker-aware
  scoring/
    ambitions.ts         registry: { id, test(decomp, ctx), value from config, voidedByJoker? }
    evaluate.ts          best decomposition by value → HandValue breakdown
    payments.ts          tódas/búnot multipliers, doubles, cap → Payment[]
    ledger.ts            instant and final payments, balances (always sums to zero)
  ai/
    policy.ts            interface: decide(view, legal, rules, rng) → Action
    easy.ts  medium.ts  hard.ts
    features.ts          ukeire (count of tiles that improve the hand), visible-tile counts, hand-value potential
    danger.ts            discard-danger estimates from public information only
  persistence/
    save.ts              snapshot + action log, versioned. Capacitor Preferences or localStorage.
    migrations.ts
    stats.ts             statistics model and aggregation
    presets.ts           saved custom rule presets
  ui/                    React — screens, components, animation, audio, game driver hook
tests/
  unit/                  one file per engine module
  scenarios/             scripted hands in tile notation (see §8)
  sim/                   full-game AI-vs-AI runs with invariant checks
```

Dependency rule: `ui → ai → scoring → solver → engine → rules`, with one exception. When a table sets a minimum
hand, the engine's legality check calls `scoring/minimum.ts`. To avoid an import cycle, scoring imports only
`engine/hand/input.ts` (the solver-input helpers) and engine types, never the reducer or the legal-move code.
`rules` imports nothing outside itself.

## 3. Game-state model

```ts
type Kind = number;        // 0–41: 0–26 suited (m, p, s), 27–33 winds/dragons, 34–41 flowers/seasons
type TileId = number;      // 0–143, one per physical tile (needed for animation and replay)
type Seat = 0 | 1 | 2 | 3; // fixed screen seats: 0 = you (bottom), 1 = right, 2 = top, 3 = left

interface Meld { type: 'chow' | 'pung' | 'kang' | 'secret' | 'sagasa' | 'beauty' | 'news';
                 tiles: TileId[]; claimedFrom?: Seat; claimedTile?: TileId; }

interface PlayerHand { concealed: TileId[]; melds: Meld[]; flowers: TileId[]; discards: TileId[];
                       drewThisTurn?: TileId; everHadFlower: boolean; }

interface HandState {
  wall: TileId[]; front: number; back: number;          // draw pointer / flower-wall pointer
  dice: [number, number][]; doubles: boolean;
  joker: { enabled: boolean; indicator?: TileId; kind?: Kind; live: number };
  players: Record<Seat, PlayerHand>;
  dealer: Seat; seatWinds: Record<Seat, Wind>;
  turn: Seat; step: HandStep; tableDiscards: number;
  lastDiscard?: { seat: Seat; tile: TileId };
  claimWindow?: { tile: TileId; from: Seat; responses: Partial<Record<Seat, Action>> };
  ledger: Payment[];                                     // instants during the hand
  result?: HandResult;
}
type HandStep = 'dealing' | 'flowerReplacement' | 'jokerReveal' | 'bisaklatCheck'
              | 'awaitDraw' | 'awaitTurnAction' | 'claimWindow' | 'robWindow' | 'ended';

interface MatchState {
  rules: RulesConfig;                      // frozen snapshot, so a saved game keeps its rules
  rng: RngState; seed: string;
  prevailingWind: Wind; dealer: Seat; dealerStreak: number;
  rotation: number; handNumber: number;    // drives wind advance and game end
  balances: Record<Seat, number>;          // quarter-units
  jaiAlai?: { markers: Record<Seat, number>; pots: number };
  hand: HandState; history: HandResult[]; actionLog: Action[];
  phase: 'inHand' | 'handSummary' | 'matchOver';
}
```

**How actions flow.** Every move, from a human or the AI, is an `Action` value. `legalActions(state, seat)` lists
the legal ones. `apply()` re-checks legality and **throws on anything illegal**, and the UI never changes state
itself. The AI gets only `viewFor(state, seat)` and must return a member of `legalActions`. It can't see hidden
tiles and can't bypass validation.

**Claim window.** After a discard, every other seat with a legal claim gets `pass` plus its claims. The window
closes when all have answered, then `claims.ts` settles it by priority and head bump. Humans see the window only
when they have a legal claim, and it never shows when they have none, so no information leaks.

**Determinism, replay, saves.** A match is fully defined by `seed + rules + actionLog`. A **snapshot** is the JSON of
`MatchState`, saved after every action (small: about 144 ints plus a few arrays). Resume loads the snapshot. Replay
starts from the seed and re-applies the log. Both are tested to give identical states. A schema `version` field
plus `migrations.ts` keeps saves from older app versions loadable.

## 4. Hand solver

- **Input:** a count vector over playable kinds (27, or 34 in Visayan), the joker count `J`, the exposed melds, and
  the winning tile and its source.
- **Standard decomposition:** pick the eye (two naturals, one natural + J, or J+J), then reduce the remaining vector:
  at the lowest non-zero kind, try a pung (naturals topped up by J) and a chow `i, i+1, i+2` (suited only, gaps
  filled with J). If no naturals remain, the leftover jokers must make complete sets on their own. Results are
  memoized on `(vector hash, J)`. The solver returns **every** distinct decomposition, so the scorer can choose the
  best one and wait-type rules (paníngit vs single, etc.) are read correctly.
- **Siete pares:** a separate check (7 pairs + 1 báhay, quad-as-two-pairs option, at most one exposed meld).
- **Special sets:** Beauty and NEWS (Visayan) are melds declared during play, so the solver treats them like
  exposed melds.
- **Waits:** test each playable kind added to a 16-tile hand. At most 34 solver calls, each well under 1 ms.
- **Legality is structural.** A win needs a valid decomposition that respects the joker restrictions and the
  minimum-hand rule. Tile count is never enough.
- **Shanten for the AI:** a block-counting DFS (sets, partial sets, eye candidates) that treats each joker as a
  flexible filler, cross-checked against the exact solver in tests.

## 5. Scoring model

1. `evaluate(hand, ctx)` asks the solver for all decompositions of the winning hand.
2. For each one, it runs the **ambition registry**. Each ambition is a small pure predicate whose value comes from
   `rules.scoring`. The registry holds no numbers of its own, so the presets in RULES §8.2 are pure data.
3. It picks the decomposition with the highest total and returns a breakdown:
   `{ base, ambitions: [{id, label, value}], jokersUsed: [{tile, actsAs}], handValue }`.
4. `payments.ts` turns `handValue` into `Payment[]`: tódas (discarder 2×, others 1×) or búnot (all 2×), then
   doubles and the cap, then dealer/streak bonuses if configured.
5. `ledger.ts` adds the hand's instant payouts (kangs, flowers) and updates balances. The ledger always sums to
   zero (checked in every test and simulation).

All arithmetic uses integer quarter-units. A separate HK-style faan calculator is **not** built. It would only be
added as an explicitly separate preset if you ask for one.

## 6. Joker system

All joker behaviour comes from `rules.joker` (RULES §6 and A1–A7):

- `joker.ts` reveals the indicator at the configured time, removes it from the drawable wall when `live = 3`, and
  gives the máno any flowers flipped along the way.
- `legal.ts` reads the restrictions: no claim may use a joker, no discard may be a joker (unless configured),
  and a secret kang needs 4 naturals.
- The solver treats jokers as a wildcard count `J`, so the substitution scope (suited only, or also honors in
  Visayan) is a filter on which kinds a joker may fill.
- The scorer reads `voidsWaitBonuses` and the optional no-joker bonus. The result screen shows what each joker
  stood for.
- The exchange/redemption options exist in the schema for completeness, but `validateRules` forbids them unless
  `allowInExposedMelds` is also on. That pairing is not Filipino, so it is shipped off.

## 7. AI

- **Easy:** minimizes shanten and breaks ties with the seeded RNG. Claims any pung/chow that lowers shanten. No
  defense.
- **Medium:** shanten + ukeire, so it prefers discards that keep the most live improving tiles. Values a joker as
  a flexible filler and never "wastes" one in a weak shape. Goes for siete pares, flush or escalera when within
  reach. Skips claims that wreck a concealed or all-up plan.
- **Hard:** Medium plus defense. It estimates opponents' readiness from discards, claims and how much wall is left,
  scores discard danger from public information (dead tiles, pung visibility, sequence logic), weighs hand value
  against risk, and folds when a big hand is likely against it.
- **As built (Phase 5)** in `src/ai/` and `src/solver/shanten.ts`:
  - **Shanten:** decomposed per suit, with each joker worth exactly one step. It matches the exact solver on
    random hands, with and without jokers.
  - **Ukeire:** counts only tiles the player hasn't seen.
  - **Danger model:** uses only public information. Filipino rules have no furiten, so an opponent's own discard
    is only *less* likely to be their wait, never safe.
- **Measured (2,000–1,200 hands, one strong seat rotating against three of the other level):**
  - Hard and Medium each earn about +5 to +9 quarter-units per hand against Easy and win 41–52% of hands.
  - Hard is only marginally ahead of Medium (+0.06 to +0.3 q/hand, within noise).
  - The reason: a self-draw makes every loser pay 2H, the same as dealing in, so defense barely pays. Hard's danger
    model now mostly breaks ties.
  - A clearly stronger Hard would need lookahead search, which is too slow per move today. It is a Phase 8
    performance follow-up.
- All levels use the same engine path as the human, with no hidden information and no special cases.
  Randomness is seeded, so games replay exactly.
- The AI is built **after** Phases 2–4 pass. Engine fuzz tests before then use a "random legal move" bot, which is
  a test helper, not the AI.

## 8. Testing strategy

- **Tile notation** for fixtures: `123m 456p 789s 55m J f3 E`. Here `J` is a joker tile (resolved to the hand's
  joker kind) and flowers and honors are named directly. It is used by every scenario test.
- **Unit tests:** catalog counts (144; 36 flowers; 108 suited; joker live copies), shuffle (determinism by seed,
  chi-square smoke check), dice break, deal (16/16/16/17), flower replacement (including chains and the máno taking
  flipped flowers), seat winds for every dealer, prevailing-wind advance, dealer retention and rotation, streaks,
  game end for every length option, turn order, claim legality (chow only from the left, no joker claims, pair only
  for a win), priority and head bump, kang/secret/sagása gifts and instants, robbing a sagása, exhaustion during a
  gift draw.
- **Solver tests:** a table of legal and illegal 17-tile hands, including joker edge cases (all 3 jokers, joker as
  the eye, joker as its own natural, jokers that can't help), siete pares variants, and multiple decompositions
  with different values.
- **Scoring tests:** each ambition on its own, stacking, jokers voiding wait bonuses, the RULES §8.1 worked example,
  all three presets, doubles, and ledger zero-sum.
- **Persistence:** snapshot → JSON → resume equals live state. Replay from the seed equals live state. Old save
  versions migrate.
- **Simulation:** thousands of seeded AI-vs-AI games. After every action it checks the invariants: 144 tiles
  accounted for, legal hand sizes, no flower in any concealed hand, no joker in discards or exposed melds (when
  restricted), balances sum to 0, progression only moves forward, every game ends. It also reports AI win rates by
  difficulty.

## 9. UI plan (summary)

- **Look:** jade felt with a subtle grain, ivory tiles with soft shadows, gold accents for the dealer marker, joker
  frame and wind dial. Serif display type for the Chinese glyphs and a clean sans for the UI. A non-cartoon,
  premium theme.
- **Table screen (landscape, D5):** four seats with avatar, seat wind, score, máno badge and streak, flowers,
  exposed melds, discard ponds (the latest discard highlighted), a centre dial (prevailing wind, hand number,
  tiles left, joker indicator), your 16–17 tile rack, and an action bar that **only shows legal actions**
  (Chow / Pung / Kang / Secret / Sagása / Win / Pass). There is a chow-combination picker, tap-to-select and
  tap-again-to-discard, optional drag, and legal tiles highlighted during a claim.
- **Jokers:** gold border plus a small "J" badge on every live joker kind, in every location.
- **Other screens:** Home/resume, Game Setup (preset picker + every config key, grouped), Preset editor
  (save/edit/restore defaults), Hand Result (RULES §8.3), Match summary, Tutorial (16 interactive steps on
  scripted, seeded hands), Rules Guide, Joker Rules, Scoring Reference (all three generated from the config, and
  openable mid-game as overlays without touching game state), Statistics, Settings (sound, animation, speed,
  reduced motion).
- **Accessibility:** VoiceOver labels on tiles ("5 dots, joker"), Dynamic Type for menus, reduced-motion support,
  colour-independent cues (a text badge as well as gold), 44-pt touch targets for actions.

## 10. Statistics

Per match and in aggregate: games played and won, win rate, self-draw %, discard wins, average hand value,
highest-scoring hand (stored as a replayable snapshot), jokers held and used at wins, máno wins and longest streak,
ambition frequencies, average game duration, and per-opponent AI results. Statistics are stored separately from
saves and computed from `HandResult` records.

### Coach

`src/coach/` sits beside the statistics and uses only what already exists. `replay.ts` rebuilds any hand of a match from its
seed and action log. `review.ts` asks the Hard player about each discard and claim, from that seat's `PlayerView`, so it
never uses hidden tiles. `drills.ts` finds the daily problems in computer-played hands. `progress.ts` is the practice
record (`pinoy-mahjong.practice.v1`), separate from saves and statistics.

### Scoring a real game

`src/scorer/win.ts` turns a typed-in win into the same `WinFacts` the scoring engine reads, so a hand scored at a table and a hand
played in the app are worth the same. `game.ts` stores only names, rules and the hands in order; balances, máno, round and the jai
alai pot are replayed from them, so undo is removing a hand. `tests/unit/scorer.test.ts` plays whole games in the app, types every
hand in, and requires identical payments, balances and progression. Saved under `pinoy-mahjong.table.v1`.

### Playing together

Four people can share a table, each on their own phone. `src/room/` holds it, on top of the engine and without touching it:

- `table.ts`: a `Room` is seats, rules and one `MatchState`, as plain JSON with pure functions. The phone that opened the table
  owns it. Empty seats, and people whose connection dropped, are played by the AI.
- `view.ts`: what another phone receives. `matchFor(match, seat)` is a `MatchState` turned so the player is seat 0, with other
  hands, secret kangs, the wall, the seed, the log and other players' claim options removed. The table screen draws it unchanged.
- `host.ts`, `guest.ts`: the two ends. A guest sends a wish; the host finds the matching entry in `legalActions` and plays that.
- `link.ts`: a WebSocket that reconnects. `relay/` is the server that forwards messages; it is not aware of the game.

The host's phone holds the whole game, so its owner could in principle look. That is fair among friends and family; public
matches between strangers would need the same `Room` to run on a server. The relay is set at build time (`VITE_RELAY_URL`);
without it the feature and every network permission are absent. See `relay/README.md`.

## 11. Phased plan

| Phase | Deliverable | Exit criteria |
|---|---|---|
| 1 Rules & architecture | RULES.md, ARCHITECTURE.md (this) | **Your approval and answers to D1–D6** |
| 2 Core engine | Scaffold (Vite/TS/Vitest), catalog, rules schema + presets, RNG, wall/dice/deal, flowers, seating, winds, progression | Unit tests green; progression table tests cover every length and dealer option |
| 3 Gameplay | Hand state machine, legalActions/apply, claims and priority, kang family, joker engine, solver, waits, win validation, persistence core | Scenario suite green; fuzz runs with the random-legal bot hold every invariant over 10k games |
| 4 Scoring | Ambition registry, evaluator, payments, ledger, three presets, describe.ts | Scoring tests and worked examples green; ledger zero-sum in every sim |
| 5 AI | Easy/Medium/Hard + danger model | Hard beats Easy clearly in seeded sims; no illegal-action errors in 10k games |
| 6 UI | Table, rack, seats, ponds, melds, joker visuals, action bar, chow picker, result screen | Full hand playable by touch in the browser; screenshots reviewed |
| 7 Lifecycle | Setup, presets editor, rounds/jai alai flow, match end, save/resume | Kill-and-resume mid-claim-window restores exactly |
| 8 Polish | Tutorial, guides, stats, animation, sound, haptics, accessibility, performance, Capacitor iOS shell | Device test on your iPhone; a TestFlight build only on your say-so |

No commit, push, build upload or submission happens without your explicit OK.

## 12. Decisions (approved 2026-11-23 as recommended)

| # | Decision | My recommendation |
|---|---|---|
| D1 | Jokers on by default, or classic no-joker as the default? | **On** (flipped joker, 3 live). The no-joker game is one tap away as a preset. |
| D2 | Default payout table (RULES §8.2) | **Classic Family** (¼-unit). It is the most cited lineage. |
| D3 | Default game length | **One wind round (East only)** as the mobile default. Sources say "4 rounds" (all four winds, 16+ hands, about an hour), which stays one tap away along with jai alai. |
| D4 | Siete pares báhay | **Chow or pung.** "Pung only" stays an option. |
| D5 | Orientation | **Landscape** for the table (17-tile rack). Menus work in both orientations. |
| D6 | Stack and folder | **React + TS + Vite + Capacitor** in a new `Projects/pinoy-mahjong`, matching your other App Store apps. |
