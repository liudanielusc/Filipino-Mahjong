# Rules verification matrix

Audit of every shipped ruleset (Pinoy Standard, Classic no joker, Visayan) against the written Filipino sources.
Sources were re-read on 2026-11-30. Rule IDs refer to RULES_SPECIFICATION.md, which lists each rule's tests in
detail. Nothing here substitutes Hong Kong, Japanese or Chinese Official rules. Where Filipino sources are silent,
the row says so, and the app's choice is a documented, configurable design default.

## References

| Key | Source | Note |
|---|---|---|
| ME | mahjongero, "Mahjong, as we play it" (2020). mahjongero.com/2020/09/26/mahjong-as-we-play-it/ | Filipino-American family write-up. Primary baseline. |
| MP | Mahjong Pros, "Official Filipino Mahjong Rules". mahjongpros.com/blogs/mahjong-rules-and-scoring-tables/official-filipino-mahjong-rules | US retailer. Much of its text **mirrors ME**, so it is not independent of ME. Its payout table differs in places. |
| MV | mahjongero, "Mahjong, as Dad plays it (Visayan Mahjong)" (2022), with an Iloilo reader's comment. mahjongero.com/2022/08/11/mahjong-as-dad-plays-it-visayan-mahjong/ | Only written source for Visayan play. |
| MT | Mahjong Tayo, Filipino scoring guide. mahjongtayo.com/filipino-mahjong-scoring | Independent. Larger ambition values ("Big Ambitions" table). |
| SM | Southerly Mahjong, Filipino style overview (2026). southerlymahjong.com.au/pages/mahjong-styles/filipino-mahjong | Independent comparison of two written versions; lists where they disagree. |

**Status key.**
- **Pass:** matches the sources, with tests.
- **Variant:** sources disagree; the default follows the named source and the others are house-rule options.
- **Design default:** no source covers it; the app's choice is documented and configurable.
- **Unresolved:** needs the owner's decision or a Filipino player's confirmation.

No row is **Fail**.

## Tiles, table and deal

| ID | Rule / convention | Reference | Implementation | Expected behaviour | Tests | Status |
|---|---|---|---|---|---|---|
| TILE-01 | 144 tiles. Winds and dragons count as flowers (36 bonus tiles), so hands are made from the 108 suited tiles. | ME, MP, SM | `rules/tileset.ts`, `tiles.honors: 'flowers'` | No honor ever reaches a hand in the standard presets. | catalog "144 tiles"; fuzz invariants (no flowers in play) | Pass |
| TILE-02 | Visayan: winds and dragons are playable (pairs, pungs, kangs, no chows); only 8 flowers and seasons are bonus tiles; thirteen flowers is off. | MV | Visayan preset | Honors stay in the hand; 13-flowers instant disabled. | catalog "Visayan"; solver "never chows … honors" | Pass |
| SEAT-01 | Play counter-clockwise; chow only from the player on your left, unless it wins. | ME, SM | `engine/hand/legal.ts` | Chow offered only to the next seat, except a winning claim. | basics "only the next player may chow" | Pass |
| SEAT-05 | The máno keeps the deal while winning. | ME, MP, SM | `dealer.retainOnWin` | Winning máno deals again; streak counted. | progression "dealer rotation and streaks" | Pass |
| SEAT-05b | Máno after a drawn hand. | not documented | `dealer.retainOnDraw` (default keeps) | Configurable. | progression | Design default |
| SETUP-01 | Dice break the wall; draw wall and flower wall at its two ends. | ME, MP, SM | `engine/wall.ts` | Draws from the front, replacements from the back. | basics "breaks the wall…"; hand "flower drawn in play" | Pass |
| SETUP-02 | Deal 8 + 8; the máno takes a 17th and discards first. | ME, MP, SM | `engine/setup.ts` | 16 tiles each, máno 17. | setup "deals 16…" | Pass |
| SETUP-03 | Flowers are set aside and replaced from the flower wall; a flower can't be discarded. | ME, MP, SM | `engine/setup.ts`, reducer | Replacement in rounds until no hand holds a flower. | setup "replaces from the flower wall in rounds" | Pass |
| SETUP-05 | Joker: after flowers are replaced, the máno rolls again, counts along the flower wall and turns up a tile; flowers on the way are skipped; it stands for any suited tile. | ME, MP, SM; timing variants MV comment | `joker.*`; 3 live copies | Indicator stays out; 3 wild copies. | setup "joker reveal" ×7 | Pass (4 copies and reveal-before are options) |
| SETUP-06 | Doubles rolled at the break double every payout that hand. | ME, MP, MT | `scoring.doublesRule` (default off) | All payments ×2 when on. | setup "doubles"; scoring "doubles…" | Pass. Off by default: the sources call it optional. |
| PROG-01 | Game length. | ME/MP/SM: four rounds; jai alai variant | `match.length`, default **East (one round)** | Four rounds is one tap away ("Four rounds"). | progression ×7 | **Variant.** One round is a mobile session-length choice (A15). The owner may prefer "four rounds" as the default. |

## Claims, kangs and jokers

| ID | Rule / convention | Reference | Implementation | Expected behaviour | Tests | Status |
|---|---|---|---|---|---|---|
| CLAIM-01 | Pung or kang from anyone; a pair only to win. | ME, SM | legal.ts | No pair claim unless it completes the hand. | hand "offers chow only…" | Pass |
| CLAIM-02 | Priority: win > pung/kang > chow; two winners on one discard → the nearer in turn after the discarder. | ME (explicit) | `claims.multipleWin: 'headBump'` | Nearest seat wins; "all win" option exists. | hand "nearest winner"; combos sim cross-check (head-bump outcomes) | Pass |
| KANG-01 | Kang from a discard takes a gift from the flower wall and is paid instantly. | ME, MP, SM | reducer | Gift drawn; instant payout. | hand "kang from a discard…" | Pass |
| KANG-02 | Secret (concealed kang) and sagása (drawn 4th tile added to own pung) pay instantly; a discard can't make a sagása. | ME, SM | reducer, `kang.addFromDiscard` off | As stated. | hand "secret…", "sagása…"; gaps KANG-04 | Pass |
| KANG-05 | Robbing a sagása. | MT ("robbing"); not in ME | `kang.robAdded` on | Ready player may win on the added tile. | hand "robbing the sagása…" | Variant |
| PAY-03k | Kang instant rates: exposed ¼, secret ½, sagása ½. | ME, MP, MT; SM notes a guide paying exposed ½ / secret ¼ | Classic Family table | As stated; other tables selectable. | scoring "instant payouts" | Variant (default = ME/MP/MT majority) |
| JOKER-01 | A joker can't be discarded ("askad" = a thrown joker is dead). | MV comment; [D] | `joker.discard: 'forbidden'` | Only a forced all-joker hand may discard one. | hand "cannot be discarded" | Design default (askad option exists) |
| JOKER-02 | Jokers can't be used to claim chow, pung or kang. | MT | `joker.allowInClaims` off | As stated. | hand "cannot help claim a pung" | Pass |
| JOKER-04v | In Visayan, the joker may also stand for winds and dragons. | not documented | Visayan preset `joker.substitutes: 'playable'` | Configurable. | solver "respect the substitution scope" | **Unresolved** (U2) |
| JOKER-05 | A joker in hand voids the waiting bonuses. | MT | `joker.voidsWaitBonuses` on | Single/back-to-back/paníngit not paid with a joker held. | scoring "a joker in hand cancels wait bonuses" | Pass |
| JOKER-A7 | Iloilo "No pong, no joker" (hidden joker known only to the máno). | MV comment | not supported | — | — | Documented as not supported (regional) |

## Winning hands

| ID | Rule / convention | Reference | Implementation | Expected behaviour | Tests | Status |
|---|---|---|---|---|---|---|
| WIN-01 | 5 báhay + 1 eye = 17 tiles. | ME, MP, SM | `solver/` | Exact decompositions only. | solver; oracle brute force (5,000 hands); combos cross-check | Pass |
| WIN-02 | Siete pares: 7 pairs + 1 báhay. | ME (chow or pung), MP/SM (pung) | `sietePares.setType: 'any'` | Chow or pung by default; "pung only" option. | solver "siete pares" ×6 | Variant (ME). SM would default to pung only. |
| WIN-02i | International: siete pares whose báhay is a pung. | ME | ambition `international` (value 0 in Classic) | Recognised; scored as siete pares. | scoring | **Unresolved** (U3): ME names it "even more special" but gives no amount. |
| WIN-07 | Visayan Beauty (one of each dragon) and NEWS (one of each wind) pay ½ instantly and only in the first go-around; NEWS takes a gift. | MV | `visayan.*`, legal.ts (`turnsTaken === 0`) | Declared from the hand on the first turn. | hand "beauty…"; regressions QA-22; 10,000-game Visayan sim | Pass, with one gap: **U1** |
| WIN-07c | MV: Beauty may also be completed by seizing the left player's discard in the first round ("taken in turn, similar to chow"). | MV only | not implemented: Beauty is declared from tiles in hand | — | — | **Unresolved** (U1) |
| WIN-08 | Iloilo "Ngo-ngo" (three of the four winds). | MV comment | not supported | — | — | Documented as not supported (regional) |
| WIN-05 | No minimum winning hand. | SM ("neither written version sets a minimum") | `scoring.minHandValue: 0` | Any complete hand wins. The optional minimum judges the hand itself, not the máno bonus (design default, QA-25). | scoring "minimum hand", "QA-25" | Pass |

## Scoring and payments (Classic Family table; 1 unit = 4 q)

| ID | Item | ME | MP | MT | App default | Tests | Status |
|---|---|---|---|---|---|---|---|
| SCORE-b | Win (tódas) | 1 | 1 | 1 | 1 | oracle fixtures | Pass |
| SCORE-e | Escalera | +½ | +½ | +1 | +½ | scoring, oracle | Pass (MT in Big Ambitions) |
| SCORE-s | Siete pares | +½ | +½ | +1 | +½ | scoring, oracle | Pass |
| SCORE-f | Full flush | +½ | +½ | +1 | +½ | scoring | Pass |
| SCORE-c | All chow / all pung | +¼ / +¼ | +¼ / +¼ | +¼ / +1 | +¼ / +¼ | scoring, oracle | Pass |
| SCORE-u | All up / all down | +¼ / +¼ | +¼ / +¼ | +¼ / +¼ | +¼ / +¼ | scoring | Pass |
| SCORE-w | Single, back to back, paníngit | +¼ each | +¼ each | +¼ each (+edge ¼, hardest ½) | +¼ each | scoring | Pass |
| SCORE-q | Quick win ("before the 5th") | **+1** | **+¼** ("within 5 discards") | **+½** | +1 | scoring | **Variant** (ME). Sources give three amounts; Big Ambitions uses MT's. |
| SCORE-k | Bisaklat (máno's dealt hand wins) | +1 | — | +1 | +1 | hand "bisaklat"; oracle | Pass |
| SCORE-n | No flowers (at deal and at win) | ¼ + ¼ | ¼ + ¼ | ½ | ¼ + ¼ | setup, scoring | Pass |
| SCORE-13 | Thirteen flowers (instant) | ¼ | ¼ | ¼ | ¼ | setup "joker reveal (13 flowers)" | Pass |
| PAY-01 | Tódas: discarder pays 2H, others H. Búnot: all three pay 2H. | ✓ | ✓ | ✓ (and SM) | same | scoring "tódas vs búnot"; oracle property (600 random wins) | Pass |
| PAY-02 | Ambitions add to the base (no multiplication between ambitions). | ✓ (example) | ✓ (worked example) | ✓ (example) | additive | oracle fixtures | Pass |
| PAY-05 | Jai alai: one marker per win, two for búnot, first to five. | ME, MP, SM | `jaiAlai.*` | Markers 1 + 1 for búnot; target 5. | progression; match "jai alai pot" | Pass |

## Unresolved conventions for the owner (human validation)

None of these breaks the shipped rules; each is a gap or choice where the written sources are thin.

| # | Question | Today | Options | Recommendation |
|---|---|---|---|---|
| U1 | Visayan Beauty from the left player's discard in the first round (MV). | Beauty only from tiles in hand (or drawn) on the first turn. | (a) Keep and document; (b) add a first-round "Beauty" claim on the left player's discard. | Keep for 1.0 (single source, rare, ½-unit instant); add in 1.1 if Visayan players ask. The in-app rules text says "Beauty: one of each dragon, declared on your first turn." |
| U2 | Can the Visayan joker stand for winds and dragons? | Yes (preset default). | Yes / suited only (already a setting). | Ask a Visayan player; either way it is one setting. |
| U3 | Value of "international" (siete pares with a pung). | Recognised, worth nothing extra in Classic Family. | 0 / +¼ / +½. | Keep 0 until a source gives a number. |
| U4 | Default game length. | One round (East). | One round / four rounds (sources). | Owner's choice; both are in the menu. |
| U5 | Quick-win amount and threshold. | +1, at most 4 table discards (ME). | +¼ (MP), +½ (MT). | Keep ME; the other tables cover MT. |

## Method

1. Each shipped default was compared item by item with ME, MP, MV, MT and SM (fetched 2026-11-30).
2. Each rule ID is covered by unit tests (RULES_SPECIFICATION.md). Rule mechanics are also exercised by:
   - 33,000 full simulated matches: 10,000 bot games and 1,000 AI games per preset;
   - 2,000 games across 400 random house-rule combinations, which found QA-25 (fixed);
   - 9,000 cross-checked bot games, where every win the engine offers is played out and must settle.
3. The independent brute-force win checker agrees with the solver on 5,000 hands. Eight scoring fixtures are
   computed by hand.
