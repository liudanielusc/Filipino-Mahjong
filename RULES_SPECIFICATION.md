# Rules specification and traceability

This is the normative rule list for the Pinoy Mahjong engine. Research, sources and the reasoning behind each
default are in [docs/RULES.md](docs/RULES.md). Every rule below has an ID, its default, the config key that changes
it (if any) and the tests that prove it.

## Variants

All variants are Filipino. The app does not mix in Hong Kong, Taiwanese, Riichi or American rules.

| Preset | What changes |
|---|---|
| Pinoy Standard (default) | Honors are flowers (36 bonus tiles). A flipped joker with 3 live copies. Classic Family payouts. East-only game. |
| Classic (no joker) | Pinoy Standard without the joker. |
| Visayan | Winds and dragons are playable (8 bonus tiles). Beauty and NEWS. The joker may be an honor. |

Custom presets change config keys only. `validateRules` rejects impossible combinations, and the setup form can't
produce one (tested).

Confidence tags from docs/RULES.md: **[S]** two or more sources agree, **[1]** one source, **[D]** app design
default. Regional variations are listed in docs/RULES.md §9 (A1–A23), each with its config key.

Test files are under `tests/` and are abbreviated below:

| Abbr | File | Abbr | File |
|---|---|---|---|
| cat | unit/catalog.test.ts | setup | unit/setup.test.ts |
| basics | unit/basics.test.ts | prog | unit/progression.test.ts |
| hand | unit/hand.test.ts | gaps | unit/rules-gaps.test.ts |
| solver | unit/solver.test.ts | oracle | unit/oracle.test.ts |
| scoring | unit/scoring.test.ts | match | unit/match.test.ts |
| rules | unit/rules.test.ts | describe | unit/describe.test.ts |
| fuzz | sim/fuzz.test.ts | ai-sim | sim/ai.test.ts |

## Tiles

| ID | Rule | Default | Tests |
|---|---|---|---|
| TILE-01 | The set has 144 tiles: 108 suited (3 suits × 9 × 4) and 36 bonus tiles (winds, dragons, flowers, seasons) [S]. | on | cat "Pinoy Standard: 144 tiles…" |
| TILE-02 | In Visayan, honors are playable and only flowers and seasons are bonus tiles (8) [1]. | Visayan preset | cat "Visayan…" |
| TILE-03 | Flowers and seasons can be removed (136 tiles). | `tiles.include*` | cat "can drop flowers and seasons" |
| TILE-04 | Tile ids are unique, and every tile is in exactly one place at all times. | — | cat "dense ids"; setup invariants; fuzz `checkMatchInvariants` (every action of every simulated hand) |
| TILE-05 | Rack order: jokers, then characters, dots, bamboo, honors. | — | gaps TILE-05 |
| TILE-06 | The shuffle is seeded and deterministic, and roughly uniform. | — | basics "rng" (chi-square) |

## Seats, winds, dealer

| ID | Rule | Default | Tests |
|---|---|---|---|
| SEAT-01 | Play is counter-clockwise: bottom, right, top, left. Chow comes only from the left. | — | basics "turn order", "only the next player may chow" |
| SEAT-02 | Seat wind = turn distance from the máno (the máno is East). The human's wind changes with the deal. | — | basics "máno is East…", "human seat is not tied to East" |
| SEAT-03 | The first máno is chosen by dice (highest, ties re-roll), by drawing winds, or fixed. | dice | setup "first dealer" ×3 |
| SEAT-04 | The prevailing wind advances after four deal passes. Retained deals don't advance it. | — | prog "prevailing wind and game length" |
| SEAT-05 | The máno keeps the deal on a win and on a draw, and otherwise passes right. The winner-deals variant exists. Streaks are counted. | `dealer.*` | prog "dealer rotation and streaks" |

## Setup

| ID | Rule | Default | Tests |
|---|---|---|---|
| SETUP-01 | Break the wall: count walls from the máno's own (1); the máno's own wall is skipped [S]. | on | basics "breaks the wall…" |
| SETUP-02 | Deal 8 + 8 to each player in turn order; the máno takes a 17th [S]. | — | setup "deals 16…" |
| SETUP-03 | Flowers are replaced from the flower wall in rounds until no hand holds one [S][D]. | — | setup "replaces from the flower wall in rounds" |
| SETUP-04 | Sin flores at the deal, "1 flower" and trece flores are instant payouts. | per table | setup "pays sin flores…", "1 flower", joker reveal (13 flowers) |
| SETUP-05 | Joker reveal: dice, count from the flower end, flowers on the way go to the máno, the first suited tile flipped sets the joker. 3 or 4 live copies; reveal after or before flowers [S][1]. | after, 3 | setup "joker reveal" ×7 |
| SETUP-06 | Doubles at the break double every payment that hand (optional) [S]. | off | setup "doubles"; scoring "doubles…" |
| SETUP-07 | Bisaklat: the máno's dealt hand is already complete [S]. | on | hand "máno winning on the deal is bisaklat"; oracle fixtures |

## Play and claims

| ID | Rule | Default | Tests |
|---|---|---|---|
| PLAY-01 | Draws come from the front of the wall. A flower drawn in play is exposed and replaced from the back. | — | hand "flower drawn in play…" |
| PLAY-02 | Only the engine's listed discards are legal. Illegal or out-of-turn actions are rejected. | — | hand "rejects illegal actions"; ai "always returns one of the legal actions" |
| PLAY-03 | When the wall can't supply a draw or a gift, the hand is a draw. | — | hand "hand is a draw when the wall runs out"; oracle "drawn hand settles nothing" |
| CLAIM-01 | Pung/kang can be claimed from anyone; chow only from the previous player; a pair only to win [S]. | — | hand "offers chow only to the next player…" |
| CLAIM-02 | Priority is win, then kang or pung, then chow. Head bump: the nearest winner takes it. The multipleWin "all" variant exists [S]. | head bump | hand "pung beats chow…", "nearest winner", "multipleWin all"; oracle two winners |
| CLAIM-03 | A player who claims can only discard (no búnot, no secret). | — | hand "after claiming, only a discard is allowed" |
| KANG-01 | Kang from a discard: a gift tile plus an instant payout. Payers: all three, or only the discarder. | all | hand "kang from a discard…", "paid by the discarder alone" |
| KANG-02 | Secret (4 drawn tiles) and sagása (the drawn 4th tile added to your own pung), each with a gift and an instant payout [S]. | — | hand "secret…", "sagása…", "not offered after claiming" |
| KANG-03 | No kang of any kind when no gift tile is left. | — | hand "no kang when the wall has no gift left" |
| KANG-04 | Sagása using a discard (house rule) [1]. | off | gaps KANG-04 |
| KANG-05 | Robbing a sagása: a ready player wins on the added tile, the sagása is not paid, and the declarer pays as discarder [1][D]. | on | hand "robbing the sagása…", "passing on the rob…"; scoring "robbing … paid like a discard" |

## Jokers

| ID | Rule | Default | Tests |
|---|---|---|---|
| JOKER-01 | Jokers can't be discarded, unless the hand is all jokers (forced, and the joker is dead) [1][D]. | forbidden | hand "cannot be discarded", "nothing but jokers…" |
| JOKER-02 | Jokers can't be used to claim chow, pung or kang [S]. | — | hand "cannot help claim a pung"; house rule test |
| JOKER-03 | Jokers count in a discard win [D]. | on | hand joker tódas; house-off test |
| JOKER-04 | Jokers stand for any suited tile, including their own kind. In Visayan they can be set to include honors. | suited | solver "respect the substitution scope" |
| JOKER-05 | Holding a joker cancels the wait bonuses [1]. | on | scoring "a joker in hand cancels wait bonuses" |
| JOKER-06 | A secret kang needs 4 natural tiles [D]. | — | gaps JOKER-06 |
| JOKER-07 | Jokers may fill siete pares pairs [D]. | on | solver "jokers fill pairs…" |

## Winning hands

| ID | Rule | Default | Tests |
|---|---|---|---|
| WIN-01 | Standard: 5 báhay + eye across concealed tiles and exposed melds. Tile count alone never qualifies [S]. | — | solver "accepts real decompositions", "rejects hands that only have the right tile count"; oracle brute-force agreement (5,000 hands) |
| WIN-02 | Siete pares: 7 pairs + 1 báhay. Chow or pung by default; quad as two pairs; at most one exposed meld [S][1]. | on | solver "siete pares" ×6 |
| WIN-03 | Honors never form chows. | — | solver "never chows across suits or with honors" |
| WIN-04 | A win on a gift tile, or on the last tile, is flagged. | — | hand "gift-tile win is flagged"; gaps WIN-04 |
| WIN-05 | Minimum hand (optional): a win below it is never offered. The hand's own value counts (ambitions, flowers, flat amounts), not the máno bonus (QA-25) [D]. | none | scoring "minimum hand", "QA-25"; fuzz bigAmbitionsMin; combos sim |
| WIN-06 | Every reading of a win is checked against the winner's actual tiles. | — | fuzz `checkWinReadings` (every simulated win); `regressions.test.ts` QA-22 (drawn tile laid in a beauty set, then self-draw win) |

## Scoring and payments (quarter-units)

| ID | Rule | Default | Tests |
|---|---|---|---|
| SCORE-01 | Hand value = base + every ambition that applies; the best reading and winning-tile placement is used [D]. | Classic Family | scoring "picks the best-paying reading"; oracle fixtures |
| SCORE-02 | Ambitions: escalera, siete pares, international, flush, bisaklat (replaces quick win), quick win, all chow, all pung, all up (secret option), all down, single, back to back, paníngit, edge, hardest, no flowers, no joker. | per table | scoring "ambitions" ×9; oracle fixtures ×8 |
| SCORE-03 | Tables: Classic Family, Big Ambitions, Dollar Table (flat quick win) [S][1]. | Classic | rules "scoring tables"; scoring "Dollar Table" |
| PAY-01 | Tódas: the discarder pays 2H and the others H. Búnot: everyone pays 2H [S]. | — | scoring "tódas vs búnot"; oracle property "4H / 6H" (600 random wins) |
| PAY-02 | Order: cap H, multiply, add flat amounts, then doubles. Per-flower bonus and dealer/streak bonus are options [D]. | off | scoring "doubles, cap, per-flower and dealer bonuses" |
| PAY-03 | Instant payouts (kang, secret, sagása, flowers, Beauty, NEWS) are paid when they happen and still stand if the hand is drawn. | — | hand kang/secret/sagása/beauty; oracle drawn hand |
| PAY-04 | With several winners, each is settled as a normal tódas [D]. | — | oracle "two winners…" |
| PAY-05 | Balances always sum to zero. The jai alai pot is paid between hands. | — | fuzz invariants; match "jai alai pot" |
| PROG-01 | Game lengths: East, East+South, all four winds, a set number of hands, jai alai. A finished match refuses further actions. | East | prog ×7; match lifecycle |

## Coverage of the traceability

Every rule ID above has at least one direct test. The simulations
(`tests/sim/fuzz.test.ts`, `tests/sim/ai.test.ts`, `tests/sim/large.test.ts` via `scripts/large-sim.sh`) also check tile conservation, legal hand
sizes, no flowers or illegal jokers in play, winning readings matching tiles, wins paid by all three others,
minimum and cap respected, zero-sum balances and progress (no deadlock) after every single action.
