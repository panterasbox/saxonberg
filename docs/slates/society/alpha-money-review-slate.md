# The alpha's money, movement by movement

> **Status: FOR THE OWNER TO RULE ON, line by line.** Begun 2026-12-31. *"I still need to do a zorkmid-by-zorkmid review of
> every money movement in the alpha … whoever has the pen funds their own content … anything that's auto-approved right now
> needs to be looked at … I don't really want to launch with anything that doesn't at least pass in front of me before it
> enters the economy."*
> Read from the code, the rows and the law on that day; nothing was run. Bugs in how money moves were the money sweep's
> ([money-integrity-slate](./money-integrity-slate.md)); this is about what is *allowed* to move, and who said so.

**The two rules it is held to [the owner]:** whoever has the pen funds their own content · nothing new enters the economy
without passing in front of the owner.

## 0. ⭐⭐⭐ Ground has a purse **[DECIDED — the owner, 2026-12-31]**

*"for the bar, there's an account to fund the business that as the maintainer of the bar I can put money in and out of. dave
pays people out of that, but the npcs just deposit it right back into the same account until we give them a reason to spend
it … I'm worried 'business account' is the wrong framing. it's more like a zone-level or parcel-level account. for funding
any enterprises in that jurisdiction … we're gonna get rid of all that 10000 zorkmids, like I only want zorkmids in the game
for alpha that are actually moving. or alternatively they could pile up in *player* accounts for them to use later … most of
the money just circulates back into the same account(s) for whatever the content needs right now except for the money that
goes back to players … those shops that take zorkmids from dave also just put the money right back in the same account dave
draws from. at any point we can go inside this loop and add new buyers and sellers, players or NPCs. very gradually I would
like players to be doing real jobs for zorkmids and maybe even standing up their own businesses in the alpha."*

| kind of account | whose | |
|---|---|---|
| a person's | theirs | ships |
| **coffers** (called *a purse* below; named 2026-12-31, and kept at the Compact's Land Bank unless the holder moves them) | a piece of ground's, run by whoever holds it | new |
| a business's | a company somebody founds | ships; not what the alpha needs |

- **The owner's hand on the bar's purse** is as chair and sole member of the bar's committee, a seat and not a person. It is
  not Dave's money, nor any of the staff's.
- **Paying somebody who is not a player goes out and straight back.** So the loop costs nothing, wages and gin alike, and is
  on the record all the same. A purse moves only when a player is at one end.
- ⭐ **Every zorkmid is in a purse, with a player, or held for a posted job**, and the three add up to what was put in.
- **Any step of the loop can be handed to a player**, and then it costs what it says.
- *Proposed:* ground without a purse of its own uses the one around it.
- *Follows:* an outside author's ground comes with an empty purse. What it hands out was put in or earned.

⭐⭐ **The newcomer's money [DECIDED — the owner, 2026-12-31]:** *"the newcomers 20 is going to become possibly a lot more when we
change chargen, because you start with a zorkmid budget you use for rerolls and whatever you don't spend you keep (plus maybe
some floor). so for your worry about people rolling chars to farm zorkmids, let's make it so you have to bankroll new
characters. your first character is the compact character by default and it comes for free, with the zorkmid stipend. after
that for non-compact characters you have to bankroll the char which you can do at whatever level you want but it's all
logged."*
- *Follows:* the stipend is once for an account, for good, whatever becomes of that character · every other character starts
  with what its person moves to it, nothing included.
- *Proposed:* it is the Compact's purse that pays, filled by hand, since making a character is the platform's; what is spent
  on rerolls goes back there.
- ⚠ Today `issueNote` pays every character, and the Compact character is chosen, not the first by default.

**What it undoes below:** 1.1 and 1.2 go (no money by formula) · 2.2 goes (nobody is advanced anything) · § 4 cannot happen ·
§ 5's piles are gone, and what stands there now is only what players hold.
**What it asks of the law:** Money Act 1.4 (*an account belongs to a person, or to a house*) and 3.1 (the perpetual) ·
Treasury Credit Act 3.2 (the opening advance).
**With imports** (ruled 12-30: the price leaves the shop): inside one purse there is nothing to leave. Between two holders it
stands.

## 1. New zorkmids

| # | what | how much | who says yes | ruled? |
|---|---|---|---|---|
| 1.1 | the staged float, to the treasury, once after a reset | 170 | **nobody: automatic** | 12-23, *"Seed the treasury"* |
| 1.2 | ⚠⚠ **the perpetual: for each active member, to the treasury** | **10,000 each** | **nobody: automatic**, whenever the treasury is touched | on, 12-16. **The figure was not found ruled** |
| 1.3 | the bank window | shut (`reserve.windowOpen` 0) | — | off, 12-16 |
| 1.4 | the Governor's override | any | the Governor, with a reason on the record | an act |

⚠ **A member is counted by character** (`activeMemberCount` counts bodies saved in the last 30 days), so ten characters of one
person bring 100,000.

## 2. Out of the treasury

| # | what | how much | who says yes | ruled? |
|---|---|---|---|---|
| 2.1 | ⚠⚠ **the Arrival Note**, coin in hand | 20 | **automatic**, at every character's birth | on, 12-16, *a newcomer* |
| 2.2 | ⚠⚠ **a house's opening advance** | what its own row asks | **automatic**, for any house a pack ships | Dave's Bar only, by name, 12-16 |
| 2.3 | an appropriation | any | the Minister of Finance; the Prime Minister meanwhile | an act |
| 2.4 | what a returning member is owed | theirs | automatic | the law |

- ⛔ **2.1 is given by the character, not the person.** `issueNote` is idempotent on the avatar's identity, and no limit on
  characters was found. Every new character is 20 zorkmids that can be handed to the next. *Proposed:* once for an account.
- ⛔ **2.2 trusts any pack** ([pipeline-edge-cases-slate](../platform/pipeline-edge-cases-slate.md) 4.10). With 1.2 beside it,
  an outside pack could ask for all of it.

## 3. Out of the world

| # | what | today |
|---|---|---|
| 3.1 | power brought in over an intertie | leaves, at 0.08 and 0.09 a kWh |
| 3.2 | ⚠ goods sold as imports | **the shop keeps it all.** Ruled 12-30: the import price leaves for the reserve. Not built |
| 3.3 | coin destroyed; a write-off at the boot audit; the Governor retiring some | leaves, on the record |

## 4. Dave's Bar

| money in | |
|---|---|
| the opening advance | 170, of which 57 is held at once for its three opening orders and a courier |
| a drink | 3; coffee and soft drinks 1. Of a sale, 8% is sales tax and at least 10% repays the advance |

| money out, automatic | |
|---|---|
| bartenders | 1 an hour, about 26 rostered game-hours a day |
| Stew | 1 an hour, round the clock: 24 |
| a restock | goods at Market Street's prices, 3 carriage |

⚠⚠ **The bar cannot last its first day.** Wages are paid by the *game* hour, and 4.25 game-days pass in a real one. That is
about 50 a game-day, **about 210 a real day**, before any stock. The 113 left after the opening orders is gone in **about 13
hours**. A hand who has gone unpaid three game-days (17 hours) **quits, for good**. So with nobody drinking, the first of the
staff walks out about **30 hours** after a reset. It takes about 85 drinks a real day to pay the wages alone, and a newcomer
arrives with the price of six.

## 5. Where it stops moving

- **Wages paid to the bar's own people** go to accounts nobody spends from.
- **Market Street's four shops, the carrier and the two power companies** take money in and, but for a carter at 1.25 an hour,
  a road fee of 1 and power, spend none.
- So what players spend settles in people and shops the realm owns. *Whoever has the pen funds it* makes these the owner's
  accounts in all but name.

## 6. Between people

Buying · tips · transfers · gigs, by their poster, held in escrow · consignment (15% to the shop) · sales tax 8%. Each needs
the payer's act. None is automatic but the tax.

## 7. To rule on

1. ~~What a member is worth to the treasury~~ and ~~how the bar is kept open~~: § 0.
2. ~~The newcomer's 20~~: § 0. **50, once for an account, from a purse of the Compact's filled by hand with 5,000 [for now — the owner,
   2026-12-31: *"whatever works is fine. we're gonna have to reevaluate with the lineage char gen slate"*].** When it runs dry the
   newcomer is let in and owed it. With rerolls, a first guess: 100, of which 50 cannot be spent on them. **Reopen with
   [lineage-slate](./lineage-slate.md)**, whose pins and rerolls set what a budget is for.
3. ~~How much goes into the bar's purse to begin with~~: **1,000 zorkmids, put in by hand with the reason on the record [DECIDED — the
   owner, 2026-12-31]**. Nearly five days of wages if none of it came back.
4. Who on a committee may take money out, when it has more than one member. What went in and out is there for all of them
   to read.

## 8. The rest, read 2026-12-31

| what | in the alpha's places | where it goes |
|---|---|---|
| ferries, pilots, assays, hired boats, property lots | none stand there | — |
| a ride by the travel network | a fee of 1 at Market Street's consoles | the console's house: a purse |
| the bank's fees | nothing, but 2 to pay somebody who banks with another corporation. ⚠ Its loan rate is posted, and lending is shut | the bank's house: a purse |
| an app | every one is free; the only two with a price are the test bed's | — |
| tip jars at the Post and the studio | what people put in | who empties the jar; no player works there yet |
| Tolla's own purse | empty: no coin is ever written into a page | — |
| a share, a transfer of title | what two people agree | the seller |
| a member gone 30 days, then 180 | their account is frozen, then passes on | whom they named; the ground around it; the treasury. Automatic, by the Estate Act |

Each of these moves money that already exists.

⭐ **The clocks on an absent member are off for the alpha [DECIDED — the owner, 2026-12-31]:** nobody's account is frozen and
nothing passes on, so that no money moves without somebody choosing it. ⚠ *How, for whoever builds it:* not by raising
`estate.dormantAfterDays` alone. `activeMemberCount` counts by the same number, so while the perpetual still stands (§ 1.2) a
long clock would mint 10,000 for every character ever made. The same clock closes a house and vacates seats.
