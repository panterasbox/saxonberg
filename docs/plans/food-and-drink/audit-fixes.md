# The audit's findings, one by one

Read-only audit of 2026-12-30 (its line numbers are `9d7ea55a5b`'s), fixed on `build/food-and-drink` from `7cdb839a67` on. Each finding was checked in the code first. *Red before*: the test named was run against the
code as it was before the fix, and failed. It goes when the build's plan goes.

| # | finding | real? | what was done | test (red before) | commit |
|---|---|---|---|---|---|
| 1 | a `recipe:<word>` slot takes anything of the same substance | yes | a thing answers to the recipe on its own record, and to what its substance is the making of only when it has none (`Ingredient`, `mintFromBuildImpl`) | `CraftingLogic.choices`: *two breads are not one another* | `2313472604` |
| 2 | roasted malt is malt | yes | `/trade/malting/idea/material/roasted-malt`: bitter, black, sour (pH 4.6), no `malt` tag. `brakk-mash` asks for it by its roasting and needed no change; nothing else named it | `malting-chain` | `70dbe3c3b5` |
| 3 | `look` names a silent poison | yes | the dose a germ made is marked as it is formed (`ToxinTag.silent`), and a label leaves it out. What spoiling made is still named: it stinks | `Metabolic.salt`: *never of a poison a germ made*, with the dose at the mouth unchanged | `76128fcb2e` |
| 4 | Stew takes any pizza, and a rotten one is a supply | yes | he takes up what is nobody's, or his; a room or the staff are supplied by a good one only; one that has turned and is nobody's goes in the bin, somebody's is left where it is | `caters`: three | `7f618134e8` |
| 5 | a house's card in a stranger's hand gets a free drink | yes, and more than the drink | `canSettle` asks what `settle` asks (it is async now), so there is one question. The same hole was open in every priced service through `PricedOffer.payRefusal` (a mend, a wash, a shoeing) and on the ferry | `house-authority` (the card), `lounge/Menu` (*on the house* still is) | `c71873ea31` |
| 6 | `--amount 200g` pours everything | yes, and so did `--amount plenty` | a weight by the density of what is poured, off a heap by the piece; what is no amount, or cannot be weighed, is refused (`not-a-measure`) at every pour and at `drink`. `amountFromQuantity` had no caller on either branch and is gone | `BulkVerbs`: two; `HandMade`: *so much off a heap* | `1a09c20a77` |
| 7 | a steep is not looked at again when its time is up | yes | both things are asked for again, and the water. The same in a timed pour into a build and in `plate`. Kneading makes nothing out of nothing (the dough is the trough's own) and was left | `HandMade`: two | `1a09c20a77` |
| 8 | a bought jar is not yours to cook with | yes | what is poured and has no owner of its own is the person's whose jar it is in. ⚠ A HOUSE's vessel says nothing of it, or Stew could not use his own sauce: there the maker answers as before | `CraftingLogic.choices`: *a jar of it you bought* | `2313472604` |
| 9 | an offer reaches somebody who blocks the offerer | yes | never asked, and unanswered for as long as a question nobody answers (30 s): at once would have told them. The line in the room is still said, as an emote's is in the same room | `Eating.offer` | `4b6b71da46` |
| 10 | one of a stack is lost after a bite | yes. No shipped food is a stack today | the one begun is split off, and is a thing of its own | `MealEngagement`: *one off a heap* | `6125c6ef34` |
| 11 | topping up cooks what stood there again | yes, and smoked it again | the new part is cooked and smoked, then folded | `CraftingLogic.choices`: *topping up a bottle* | `2313472604` |
| 12 | a tie between recipes reads the roster | yes | which word asks closer is read off the two words and the thing: the recipe that made it, the substance's own name, or the other word with something said of it. Every pair of shipped recipes that can tie (five) comes out as it did | `HandMade`: *a dozen more proofed doughs* | `2313472604` |
| 13 | leftovers | yes | the portion's row is the platform's and leans on nobody; two paths in `sweep-2.dirty`; the harness comment; *flavor*; citations of this build's plan and requirement numbers dropped from the comments it added. ⚠ Kept: the dated notes beside the gates' ceilings, and citations of other builds | | `0036b12554`, `dd44e735a7`, `d02df55f1d` |
| 14 | after the restart Bev had two cards, and a purse of 0 | yes, but not made by the restart: **below** | | `opening-orders`: *a house has ONE*; `house-authority`: *dealt one* | `7351b94730` |
| 15 | steps 13, 23, *beside 32* | read | 13 could pass on the word *salt* in what a tongue picks out, however little there was: it reads the amount too now. 23 and *beside 32* hold: 23 ends on what was had and what was paid, *beside 32* on the slice eaten | the live run | `dd44e735a7` |

## 14. The house with three accounts

**Seen, on a fresh world, before any restart** (`packages/wire`, a throwaway probe, 17:13): Bev held three cards on three accounts, her own and two of the house's; Dave's Bar had **three** accounts, 106.99 z in one and nothing in the other two. Six
other houses had two to four each (`bank_accounts`, read from the database).

**Why.** *Has this owner an account?* and *open one* stood either side of an await. A roster standing up at boot asks for its house's account once a hand, all at once, so each found none and each opened one. The card is dealt on whichever came
back; at the next tick the house has another account first, the buyer has no card on that, and is dealt a second.

**What a restart adds.** Which of the three is *the* account is whichever is read first, so the house could wake up on an empty one with its money in another.

**Fixed**: an owner's accounts are opened one at a time; so is the deal of a card to one hand; so is the opening advance, which three hands at once on the ONE account would have been lent twice.

⭐ **Two cards is right for Bev and Tolla**: their own, and the house's, for they buy for it. A purse of 0 on day 1 is right too: the house pays by the week.

**Seen again after a restart** (the same world, five days on, 17:39): every one of the bar's people had the cards, the account and the money they went down with, to the penny: Tolla 48.26 z, Wren 30.15, Ambrose 18.10, Jory 6.01, Bev and Dave
nothing. Bev had her own card and one of the house's, and not the third. So a restart doubles nothing, and what the drive saw then is what should be there.

⚠ **Master has it**: `ensureVenueAccountImpl` and `issueHouseCardImpl` are the same there. The world on the box may hold such houses already; only a content reset, or somebody moving the money, mends one that has them.

## Gates left red

None but `ceiling-rises`, for the same six old commits. The owner, 2026-12-30: *"yes raise those six limits and fix Patron"*.

| gate | file | was allowed | now |
|---|---|---|---|
| `host-branches` | `ManualBuild` · `Thermal` | 11 · 10 | 12 · 11, raised in `8d4b19a2cf` |
| `mixin-clusters` | `RecipeSlot` · `MealEngagement` · `Midden` | 1 each | 2 each, raised there |
| `kernel-content` | `paths` (salt) | 12 | 13, raised there |
| `kernel-content` | `Patron` (*raw*, *feed*) | 0 | **0**, fixed: which foods are a last resort is the person's own row to say (`lastResort`, on `/stuff/agent/person`) |

Green now that were red: `Bulkable`, `Pinch`, `Helping`, `Kinetics`, `Butcherable`, `Portioned`, two of `Patron`'s four. `mixin-clusters` learned that a field declared in a constructor's parameters ties the groups that read it. Counted as an
ordinary member it would have raised over twenty other classes, so it joins groups and never makes one: eight other lines fell, none rose. No ceiling was raised; `material-classes` 6090 → 6087, `api-gates` 1513 → 1512.

## Checks

Server, wire and client tsc: 0 errors. `test:near` against `7cdb839a67`: 1,020 server files and eight packs, none red. The other 121 kernel files that read shipped rows (1,418 tests) and ten touched packs, whole: none red. 61 gates by name: red as above. On the fresh world of the walk no owner has two accounts (115 accounts, read from the database).
Live: the plan's Drive record, *After the audit's fixes*. **Not run**: the full suite, `lint:family`, the soak drives, rubber's other steps, the drive's *must fail* run (`FOOD_B2`).
