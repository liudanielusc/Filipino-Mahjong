# Pinoy Mahjong — Baseline Rules Specification

Status: **draft for review** (Phase 1). Nothing here is implemented yet.
Every rule below becomes a key in the rules config (`src/rules/`). The engine, scorer, AI, rules guide and
Joker Rules screen all read from that config, so a house rule is never hard-coded anywhere else.

Confidence tags used throughout:

| Tag | Meaning |
|---|---|
| **[S]** | Two or more independent written sources agree. |
| **[1]** | Only one source documents it. |
| **[D]** | No source documents it. This is a design default chosen for the app, and it can be changed in config. |
| **[V]** | Sources disagree. The default is chosen and every variant goes in config (see §9, Ambiguity register). |

Filipino Mahjong is far less written up than Hong Kong or Riichi. The sources (§11) agree on structure, calls and
the shape of payouts, but not on payout amounts, joker details or game length. Treat this as "one well-documented
table's way", made configurable, not as an official rulebook. No official one exists.

---

## 1. How Filipino Mahjong differs from Hong Kong Mahjong

This is the main check against "HK Mahjong with jokers added". The HK project (`Projects/hk-mahjong`) shares
almost none of the rules engine. It can only lend tile art, the seeded RNG and general state-machine patterns.

| Aspect | Hong Kong (港式) | Filipino (Pinoy) |
|---|---|---|
| Hand size | 13 held, 14 to win | **16 held, 17 to win**. The máno (dealer) starts with 17 and discards first. [S] |
| Winning shape | 4 sets + 1 pair | **5 báhay (sets) + 1 eye (pair)**, or **siete pares** (7 pairs + 1 báhay). [S] |
| Winds and dragons | Playable. Pungs of them score faan. | **Not played. All 28 count as flowers**, set aside and replaced. That gives 36 flowers in total. [S] |
| Tiles that can be in a hand | 136 (suits + honors) | **108 suited tiles only.** [S] |
| Scoring model | Faan table, 3-faan minimum, limit hands, exponential payment table | **Flat base payout + additive "ambitions"**, in quarter units. No minimum hand. [S] |
| Kongs | No payment by default | **Paid instantly** when declared: kang, secret (concealed) and sagása (added). [S] |
| Discard-win payment | Full-gun or half-gun schemes | **Tódas**: the discarder pays 2× the hand value and the other two pay 1×. [S] |
| Self-draw payment | Each player pays 1× | **Búnot**: all three pay 2×. [S] |
| Seat / prevailing wind | Drive scoring (seat-wind and prevailing-wind pungs) | **No scoring role.** Winds are flowers. Seating is arbitrary and only the máno matters. [S] |
| Special hands | 13 orphans, nine gates, big dragons… | Siete pares, escalera (1–9 straight), bisaklat (dealer's dealt hand wins), sin flores, trece flores. [S] |
| Wild tiles | None | Optional **flipped joker**: one suited tile kind is wild each hand. [S] |
| Kong replacement | From the dead wall | A "gift" drawn from the **flower wall**, the back end of the same wall. [S] |
| Session format | East + South rounds | "4 rounds", or the **jai alai** pot: first player to 5 markers. [V] |

Closest relative: **Taiwanese 16-tile**. It has the same 16/17 hand and the same claim priority, but Taiwanese play
uses honors in sets and scores in tai. Tom Sloper's quick test, as quoted by Southerly: *if winds and dragons are
flowers, it's Filipino.*

---

## 2. Terminology (used in the UI and the code)

| Term | Meaning | Code name |
|---|---|---|
| máno | Dealer. Breaks the wall, deals, hands out flower replacements. | `dealer` |
| báhay | A set: chow, pung, or kang/secret. | `Meld` |
| eye ("mother") | The pair. | `eye` |
| chow / pung / kang | Sequence / triplet / quad claimed from a discard. | `chow`, `pung`, `kang` |
| secret | Concealed kang made from four drawn tiles. Placed face-down. | `secretKang` |
| sagása | Drawing the 4th tile of your own exposed pung and adding it. | `addedKang` |
| gift | The replacement tile drawn from the flower wall after any kang. | `giftDraw` |
| tódas | Winning on another player's discard. Some tables use it as the call for any win. | `winByDiscard` |
| búnot | Winning on a tile you drew yourself. Also just the word for "draw". | `winBySelfDraw` |
| ambition | A bonus condition: paid instantly, or added to the final payout. | `Ambition` |
| siete pares | 7 pairs + 1 báhay. With a pung as the báhay it is called "international". | `sietePares` |
| escalera | Three chows making 1–9 in one suit. | `escalera` |
| bisaklat | The máno's dealt hand (after flower replacement) is already complete. | `bisaklat` |
| sin flores / trece flores | No flowers / 13 flowers. | `noFlowers`, `thirteenFlowers` |
| paníngit | Winning tile fills the middle of a chow (closed wait). | `closedWait` |
| back to back | Two-pair wait; the winning tile turns either pair into a pung. | `dualPungWait` |
| single | Winning tile completes the eye. | `eyeWait` |
| all up / all down | Fully concealed / everything exposed before the win. | `allUp`, `allDown` |
| jai alai | Side pot; first player to 5 markers takes it. | `jaiAlai` |
| askad | A discarded joker (Visayan term). | — |

---

## 3. Tiles

Default catalog: the standard 144-tile set [S].

| Group | Kinds | Copies | Total | Role in the default ruleset |
|---|---|---|---|---|
| Characters 萬 (1–9) | 9 | 4 | 36 | Playable |
| Dots/Balls 筒 (1–9) | 9 | 4 | 36 | Playable |
| Bamboo/Sticks 索 (1–9) | 9 | 4 | 36 | Playable |
| Winds 東南西北 | 4 | 4 | 16 | **Flower** |
| Dragons 中發白 | 3 | 4 | 12 | **Flower** |
| Flowers 梅蘭竹菊 | 4 | 1 | 4 | Flower |
| Seasons 春夏秋冬 | 4 | 1 | 4 | Flower |

Each tile kind has a **role** set by the ruleset: `playable` or `flower`. The Visayan preset (§8) switches winds
and dragons to `playable`. There are no physical joker tiles. The joker is a playable kind chosen each hand (§5).
If an American 152-tile set's 8 jokers are present, the catalog drops them [S].

---

## 4. Table, seats, winds and dealer

- **Seating on screen:** you at the bottom, Player 2 on the right, Player 3 at the top, Player 4 on the left.
- **Turn order** is counter-clockwise seen from above, so the player after you is on your **right** [S]. That
  makes the player on your **left** your only chow source.
- **First máno:** dice, high roller deals [S]. A config option lets players draw wind tiles for seats instead [1].
- **Seat wind (自風):** given relative to the máno each hand. The máno is East, then South, West and North in turn
  order. Seat winds move with the deal, so the human player is not tied to East.
- **Prevailing wind (圈風):** starts East. It advances after the deal has passed once through all four players
  [1]. Retained deals don't advance it.
- **Dealer continuation:** the máno keeps the deal after winning [S]. A non-máno win passes the deal to the right,
  to the next player in turn [S]. On a draw (wall exhausted), the máno keeps the deal [D]. One source has the
  "previous round's winner becomes máno" instead; that is a config variant [1].
- **Dealer streak (連莊):** consecutive hands kept by the same máno. It is tracked and shown. In the default rules it
  carries **no payment**, because no source documents a dealer bonus [D]. A configurable bonus exists, off by default.
- **Winds in scoring:** none in the default ruleset. They drive rotation, game length and display only.

## 5. Setting up a hand

1. **Wash and build.** 4 walls × 18 stacks × 2 tiles = 144 [S]. The engine shuffles with a seeded RNG.
2. **Break the wall.** The máno rolls 2 dice. The total picks the wall (counted counter-clockwise from the máno; you
   may not deal from your own wall) and the break point. This splits the wall into the **draw wall** (front) and the
   **flower wall** (back) [S]. A roll of doubles is recorded for the optional "doubles" rule [S].
3. **Deal.** 8 tiles to each player, twice, starting with the máno and moving counter-clockwise, for 16 each. The máno
   takes a 17th [S].
4. **Flower replacement.** Each player exposes all flowers and draws replacements from the flower wall. The máno goes
   first, then turn order, repeated until no hand holds a flower [S].
5. **Deal-time instants.** Sin flores: a player with zero flowers after replacement is paid by each other player [S].
6. **Joker reveal** (when jokers are on). The máno rolls again, counts that many stacks from the flower-wall end and
   flips the top tile [S]. If that tile is a flower, the máno keeps it as their own flower and flips the next tile [1].
   The first suited tile flipped is the **joker indicator**, and its kind is the **joker kind** for this hand.
   Implementation [D]: the flip lands on the top tile of the t-th stack from the flower end. If that tile can't be
   the joker, the search continues toward the flower end, then back toward the draw end. Flower replacement
   (step 4) runs in rounds: each player in turn replaces every flower they hold, and the rounds repeat until no
   hand has a flower.
7. **Bisaklat check.** If the máno's 17 tiles already form a winning hand, the máno wins immediately [S].
8. The máno discards first.

## 6. Jokers (default: on — see Decision D1)

| Rule | Default | Source |
|---|---|---|
| Joker kind | The flipped indicator's own kind (e.g. 5-dots flipped → 5-dots are wild) | [S] |
| Live joker copies | **3**. The indicator stays face-up on the wall and is never drawn. | [1] Tayo. Variant: all 4 copies wild [1] |
| What a joker can stand for | Any playable tile. In the default ruleset that means any suited tile. | [S] |
| Joker as its own natural tile | Allowed. A wild can always be counted as its own kind. | [D] |
| Joker in a concealed set or the eye at the win | Allowed | [S] |
| Joker used to **claim** chow / pung / kang | **Forbidden**. Claims need natural tiles. | [S] |
| Joker in exposed melds | Never. It follows from the claim rule, and secrets need 4 naturals. | [D] |
| Joker in a secret kang | Forbidden. Needs 4 natural tiles. | [D] |
| Joker when winning on a discard (tódas) | Allowed anywhere in the concealed hand | [D] (the "no claims" rule covers meld claims only) |
| Joker in siete pares | Allowed: fills a pair or the báhay | [D] |
| Discarding a joker | **Forbidden**, unless the hand holds nothing but jokers (then the discard is forced and dead) | [1] Tayo; the forced case is [D]. Variant: allowed, and dead (can't be claimed) — Visayan "askad" |
| Joker drawn from the wall | Kept in hand. Not replaced like a flower. | [S] |
| Wait-type bonuses with a joker in hand | **Void** (paníngit, back to back, single, edge, hardest) | [1] Tayo |
| Joker exchange / redemption | **None**. Filipino jokers are never exposed, so there is nothing to exchange. The American-style swap is a house option that only works together with "jokers in exposed melds". | [D] |
| Reveal timing | After flower replacement | [S]. Variant: before replacement (Visayan "before") [1] |
| Wall exhausted | Jokers are never replaced, so there is no joker-replacement wall to run out | — |

The engine enforces all of this. The Joker Rules screen is generated from the same config.

## 7. Play

### 7.1 A turn
1. **Draw** from the front of the draw wall. A flower is exposed and replaced from the flower wall, repeating as
   needed [S].
2. Optionally declare a **secret** (4 naturals in hand) or a **sagása** (the drawn tile matches your own exposed
   pung). Either one takes a **gift** draw and triggers an instant payout [S]. Declaring is optional; you may hold
   four identical tiles undeclared [D].
3. **Win (búnot)** if the 17 tiles form a legal hand.
4. **Discard** one tile. It can't be a flower or a joker.

Implementation notes [D]:
- A **secret** can be declared on any own turn that began with a draw, a gift or the deal, but not right after a
  claim.
- A **sagása** needs the tile drawn this turn. A matching tile held from earlier doesn't qualify.
- **Beauty/NEWS** are declared from the player's own hand on their first turn. Claiming the missing tile from the
  left (mentioned in one source) is not supported.
- Drawing is automatic: when no one claims a discard, the next player draws at once (flowers replaced on the way).

### 7.2 Claims on a discard
| Claim | Who may claim | Requirement |
|---|---|---|
| Win (tódas) | Any player | The discard completes a legal hand. This includes completing a chow or the eye [S]. |
| Kang | Any player | 3 natural matching tiles in hand. Takes a gift draw and an instant payout [S]. |
| Pung | Any player | 2 natural matching tiles in hand [S]. |
| Chow | **Next player only** (discarder on their left) | 2 natural tiles making a sequence with the discard [S]. |
| Eye (pair) | Nobody, except as part of a win | [S] |

- **Priority:** win > kang = pung > chow [S]. For simultaneous wins, the claimant nearest in turn order after the
  discarder wins ("head bump") [S]. A multiple-winners variant is in config.
- Players between the discarder and a pung/kang claimant lose their turn [S].
- Only the latest discard can be claimed. An unclaimed discard is dead [S].
- **Sagása from a discard:** not allowed. Adding to a pung needs a self-drawn tile [S]. Variant [1]: allowed.
- **Robbing a sagása:** a player who wins on the tile being added may claim it [1]. The sagása's instant payout is
  then cancelled, and the declarer pays as the discarder [D].
- After a pung, kang or chow, the claimant discards (after the gift draw for a kang), and play continues to the
  claimant's right.

### 7.3 End of a hand
- **Win:** see §7.4 and §8.
- **Draw (wall exhausted):** the hand ends when the draw wall reaches the flower wall, or when a gift is needed and no
  tile is left. There is no win payout. Instant payouts already made stand. Reshuffle; the máno keeps the deal [D].
  Reserved (unplayable) end tiles: 0 [D], configurable.

### 7.4 Legal winning hands
A hand is legal only if the solver finds an actual decomposition. Tile count alone never qualifies.

- **Standard:** 5 báhay + 1 eye across concealed tiles and exposed melds. Kangs and secrets count as one báhay each.
- **Siete pares:** 7 pairs + 1 báhay [S]. The báhay may be a chow or a pung by default [1]; a "pung only"
  variant [1] exists, and that form is called international. Four identical concealed, undeclared tiles may count
  as 2 pairs [1]. At most one exposed meld is allowed, and it must be the báhay [D].
- **Bisaklat:** standard or siete pares, held by the máno at the start (§5.7).
- **Minimum hand:** none [S]. A configurable minimum is available.

## 8. Scoring

All amounts are **integer quarter-units** inside the engine (1 unit = 4 q), so ¼ payouts never meet floating point.
The UI shows units, points, or a play-money stake. There is no real money and no purchase tied to outcomes.

### 8.1 Default table: "Classic Family" (mahjongero / mahjongpros lineage) [S]

**Hand value H** = base 1 + every ambition that applies. Ambitions are **additive** and **stack** [D]. The solver
picks the decomposition that pays the most.

| Final-payout ambition | Value | Notes |
|---|---|---|
| Base win | 1 | |
| Escalera | +½ | |
| Siete pares | +½ | |
| Full flush (one suit) | +½ | |
| Bisaklat | +1 | |
| Before the 5th (quick win) | +1 | Win with at most 4 table discards made, counting a claimed winning discard [V] |
| All chow | +¼ | |
| All pung | +¼ | Kangs count as pungs |
| All up (concealed) | +¼ | Secret counts as "declared" and breaks it [V] |
| All down | +¼ | All 5 báhay exposed, won on the eye |
| Single | +¼ | Void with a joker in hand |
| Back to back | +¼ | Void with a joker in hand |
| Paníngit | +¼ | Void with a joker in hand |
| Sin flores (at the win) | +¼ | Winner never received a flower all hand [V] |

**Who pays (final):** for tódas, the discarder pays 2H and the other two pay H. For búnot, each pays 2H [S].

**Instant payouts** (each of the other 3 pays, at the moment of declaration):

| Event | Value |
|---|---|
| Kang (claimed) | ¼ |
| Secret | ½ |
| Sagása | ½ |
| Trece flores (13 flowers) | ¼ |
| Sin flores (after the deal) | ¼ |

**Optional modifiers (config):** doubles rolled at the break doubles every payment that hand [S]. A dealer bonus and a
dealer-streak bonus default to 0 [D]. A per-flower bonus defaults to 0 [1]. A payout cap defaults to none [D]. A
"won without a joker" bonus defaults to 0 [D].

**Worked example:** a tódas win with full flush + all chow gives H = 1 + ½ + ¼ = 1¾ units = 7 q. The discarder pays
14 q and the other two pay 7 q each, for 28 q (7 units) to the winner.

**How ambiguous cases are scored** [D]:
- **Best reading.** When a hand can be read several ways, or the winning tile can sit in more than one place, the
  reading that pays the most is used.
- **Wait bonuses** (single, back to back, paníngit, edge, hardest) are judged from where the winning tile sits in
  that reading. They apply to standard hands only, not siete pares. **Hardest** means the other three copies of the
  winning tile were face up.
- **Bisaklat replaces "before the 5th"**; the two don't stack.
- **Several winners on one discard** (multipleWin "all"): each win is settled as a normal tódas.
- **Dealer bonus** (off by default): a winning máno adds it to the hand value. When someone else wins, the máno pays
  it on top of their share.
- **Order of operations:** cap the hand value, then multiply, then add flat amounts, then apply doubles.
- **Forced joker discard:** a player whose hand holds nothing but jokers (possible after a claim) must discard one.
  That joker is dead, so nobody can claim it.

### 8.2 Other scoring presets (sources disagree on amounts)
| Item | Classic Family (default) | "Big Ambitions" (Mahjong Tayo) | "Dollar Table" (FilipinoMJ app) |
|---|---|---|---|
| Base | 1 | 1 | 2 |
| Siete pares / Escalera | +½ / +½ | +1 / +1 | 4 base / 4 base |
| Flush, All pung | +½, +¼ | +1, +1 | —, +2 |
| Concealed | +¼ | +¼ | +1 |
| Quick win | +1 | +½ | +1 flat |
| Bisaklat | +1 | +1 | 20 |
| Edge, Hardest | — | +¼, +½ | — |
| Kang / Secret / Sagása | ¼ / ½ / ½ | ¼ / ½ / ½ | 1 / 2 / 2 |
| Sin flores (deal) / 1 flower | ¼ / — | ½ / ¼ | 1 / — |

The preset names refer to their sources. The in-app labels will be generic.

### 8.3 Scoring transparency
After every hand the result screen shows the winning hand grouped by its scoring decomposition, the winning tile
(highlighted), the method (tódas/búnot/robbed sagása), the joker indicator and the jokers used (and what each stood
for), every ambition with its value, the multipliers, each player's payment, the hand's instant payouts, and the
running balances.

## 9. Ambiguity register (every row is a config key)

| # | Question | Variants seen | Default | Key |
|---|---|---|---|---|
| A1 | Are jokers played? | Optional mode (most sources) / standard (one app) | **On** (D1) | `joker.enabled` |
| A2 | Live joker copies | 3 (indicator stays out) / 4 | 3 | `joker.liveCopies` |
| A3 | Can jokers be discarded? | No / yes, dead ("askad") | No | `joker.discard` |
| A4 | Joker when winning on a discard | Allowed / forbidden | Allowed | `joker.allowInDiscardWin` |
| A5 | Wait bonuses with a joker | Void / still pay | Void | `joker.voidsWaitBonuses` |
| A6 | Joker reveal timing | After flowers / before | After | `joker.revealTiming` |
| A7 | Hidden joker known only to the máno (Iloilo "No pong, no joker") | Exists in one region | Not supported in v1 | — |
| A8 | Siete pares báhay | Chow or pung / pung only | Chow or pung | `sietePares.setType` |
| A9 | Quad as two pairs in siete pares | Concealed only / never | Concealed, undeclared | `sietePares.quadAsTwoPairs` |
| A10 | Sagása from a discard | No / yes | No | `kang.addFromDiscard` |
| A11 | Robbing a sagása | Allowed / not | Allowed | `kang.robAdded` |
| A12 | Who pays for a claimed kang | All three / discarder | All three | `kang.claimedPaidBy` |
| A13 | Dealer on a draw | Keeps / passes | Keeps | `dealer.retainOnDraw` |
| A14 | Next dealer | Rotate right / previous winner deals | Rotate right | `dealer.rotation` |
| A15 | Game length | Four wind rounds (sourced) / East only / East+South / jai alai / N hands | East only, pending D3 | `match.length` |
| A16 | Quick-win threshold | Before 5th table discard / ≤5 / own discards | ≤4 table discards | `ambitions.quickWin.*` |
| A17 | Does a secret break "all up"? | Yes / no | Yes | `ambitions.allUp.secretBreaks` |
| A18 | Sin flores when | At the deal / at the win / both | Both (deal = instant, win = ambition) | `flowers.noFlowers.*` |
| A19 | Payout amounts | Three tables (§8.2) | Classic Family (D2) | `scoring.preset` |
| A20 | Claim conflicts | Priority / first to call | Priority | fixed. "First to call" can't be fair against AI. |
| A21 | Multiple winners on one discard | Head bump / all win | Head bump | `claims.multipleWin` |
| A22 | Dealer / streak bonus | Not documented | 0 | `dealer.bonus`, `dealer.streakBonus` |
| A23 | Jai alai markers | +1 win, +1 búnot (some: +1 per ambition), carry-over | +1 win, +1 búnot, carry-over on | `jaiAlai.*` |

## 10. Presets shipped in v1
| Preset | Summary |
|---|---|
| **Pinoy Standard** (default) | Everything in §3–§8: honors as flowers, flipped joker (3 live), Classic Family scoring. |
| **Classic (no joker)** | Pinoy Standard with jokers off. The mahjongero/mahjongpros base game. |
| **Visayan / Bisaya** | Winds and dragons are **playable** (pairs, pungs, kangs; no chows), leaving 8 flowers, so trece flores is off. Adds **Beauty** (one of each dragon) and **NEWS** (one of each wind, takes a gift). Both can only be formed in the first go-around and pay ½ instantly [1]. |
| **Custom** | Any edit of the above. Saved, editable, restorable to defaults. |

Not supported in v1: three-player play, the hidden joker (A7), real-money features.

## 11. Sources (read 2026-11-23)
- mahjongero, "Mahjong, as we play it": https://mahjongero.com/2020/09/26/mahjong-as-we-play-it/ (main baseline)
- mahjongero, "Mahjong, as Dad plays it (Visayan Mahjong)", including its comment on the Iloilo terms: https://mahjongero.com/2022/08/11/mahjong-as-dad-plays-it-visayan-mahjong/
- mahjongero, "Taiwanese Mahjong: Filipino Mahjong's closest cousin": https://mahjongero.com/2022/08/08/taiwanese-mahjong-filipino-mahjongs-closest-cousin/
- Mahjong Pros, "Official Filipino Mahjong Rules": https://mahjongpros.com/blogs/mahjong-rules-and-scoring-tables/official-filipino-mahjong-rules
- Mahjong Tayo, scoring and advanced rules (joker restrictions, robbing): https://www.mahjongtayo.com/filipino-mahjong-scoring, https://www.mahjongtayo.com/filipino-mahjong-rules
- FilipinoMJ, "How to Play": https://filipinomj.com/how-to-play.html
- Filipino Mahjong Online, "How to Play": https://filipinomahjongonline.com/how-to-play-filipino-mahjong
- Southerly Mahjong (AU), Filipino style overview, which compares sources: https://southerlymahjong.com.au/pages/mahjong-styles/filipino-mahjong
- Observable notebooks by maddie lim and Gracie P (hand checker, cheat sheet).
