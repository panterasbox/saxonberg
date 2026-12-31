# The alpha's money, movement by movement

> **Status: FOR THE OWNER TO RULE ON, line by line.** Begun 2026-12-31. *"I still need to do a zorkmid-by-zorkmid review of
> every money movement in the alpha … whoever has the pen funds their own content … anything that's auto-approved right now
> needs to be looked at … I don't really want to launch with anything that doesn't at least pass in front of me before it
> enters the economy."*
> Read from the code, the rows and the law on that day; nothing was run. Bugs in how money moves were the money sweep's
> ([money-integrity-slate](./money-integrity-slate.md)); this is about what is *allowed* to move, and who said so.

**The two rules it is held to [the owner]:** whoever has the pen funds their own content · nothing new enters the economy
without passing in front of the owner.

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

1. What a member is worth to the treasury (1.2), and whether that happens by itself at all.
2. The newcomer's 20: once a person?
3. How Dave's Bar is kept open (4). The residuals were written for this (bar-cast-slate): *an envelope that arrives each
   month*, from an account that is really somebody's.
4. Whether staff should ever quit a house whose money the owner has not looked at.
5. What becomes of money that has stopped (5).

**Not yet read:** the Exchange's prices, ferries, assay and hire fees, property lots, escheat's clocks, and the five banks'
fees.
