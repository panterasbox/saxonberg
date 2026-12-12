# Demand slate — what the world wants, traced to who wants it

> **Status: DESIGNED in part** — held 2026-11-29 with the owner, after build-4's front-page demand
> section (MR !686's `house-needs` filings) was reverted as underdesigned. The bar's half is decided
> (§ 4, and [daves-bar-slate](../world/daves-bar-slate.md) § *Demand at the bar*); the general model
> is a lean the owner called *"all good stuff"* before turning to the bar (§ 2, § 5, § 6).
> **Left:** the draw tag on everything that leaves a rail · the derived par and the shopping list it
> yields · the readers (§ 5) · the front page's line (§ 6) · household final demand beyond the bar's
> staff and the two bread-eaters (§ 7)
> **Size:** a build for the bar's trace; the readers and the front page are builds behind it
> ⭐ **The build order to the homepage line is § 6b** — power utility → Market Street and the cellar → the bar
> and the run → the page (the page may run in parallel).

Related: [front-page-slate](../client/front-page-slate.md) (Play's *the world needs* line) ·
[markets-slate](./markets-slate.md) (dealing as a bid on a line; imports at a ceiling; the price
series) · [vocations.md § The demand audit](../../vocations.md) · [settlement-model.md](../../settlement-model.md)
(the sixteen needs, met or imported) · [eternal-city-slate](../world/eternal-city-slate.md) (the
first city admitted from a trace) · [power-utility-slate](../trades/power-utility-slate.md) (load is
demand) · [standing-instructions-slate](../engine/standing-instructions-slate.md).

## 0. The ask **[the owner]**

*"In build-4 we had it working on the new home page which has a 'demand' section in the consumer part
of the page. we're reverting it because the feature was underdesigned but I do want to model demand.
so let's have the design conversation now for what the homepage needs and any other body that might
need to analyze demand either routinely or real time."* And: *"I wanna talk about tracing demand … I
wanna start real simple, probably with the bar, the one place I know actually is going to exist at
launch and isn't placeholder, and work from there."*

## 1. Why build-4's demand read wrong

Each house filed its largest open seat and its most-short bought line; the page ranked them by
per-mille shortfall. ⭐ **Keep the plumbing** — only a live house knows its own state, so the house
files and the page reads an index (build-4's D21). What it filed was wrong three ways:

- **Authored targets, not wants.** A par and a headcount are typed numbers. A par line the hourly
  reset sweep refills from nothing read as *the world needs rope* with nobody short of rope.
- **No price, no buyer.** A want with no money behind it is a wish. The page could not say what the
  work pays — the one thing a stranger wants to know.
- **Percent short is the wrong rank.** A par of one, empty, outranked a bakery forty sacks short.

## 2. ⭐⭐ What demand is **[LEAN — the owner: *"this is all good stuff"*]**

1. **Demand is a priced want** — what · how much · where · by when · at what price · whose money.
   *Unmet* is the part nobody supplies at that price. One shape covers the sources: an opening is a
   bid for labor at a wage, a buy line a bid on a good (markets-slate's *dealing*), a gig a bid in
   escrow, a household's shopping a bid from its purse.
2. **Final versus derived.** The roots are people consuming (NPC and player) and public spending
   (markets-slate: *the legitimate consumer is public*); everything else derives through recipes —
   the bakery wants flour because people want bread. A demand that traces to no root was fabricated,
   so *never invent a need* ([vocations.md](../../vocations.md)) becomes **checkable**. Lens 1 decides
   it: derived demand is economics a player can learn.
3. **Five kinds at a premises** — **consumption** (what was used up) · **loss** (melt, spoilage,
   breakage — physics nobody chose) · **buffer** (stock held against the road) · **utility** (power,
   a standing draw, never an errand — [power-utility-slate](../trades/power-utility-slate.md)
   § *Power is a good*) · **derived labor** (the run, the haul, the seat).

## 3. ⭐ The shopping list — the Nivalis Nights shape **[LEAN]**

The owner, from Nivalis Nights (the Cloudpunk developers' noodle-bar life sim): *"there's just a
'shopping list' … whatever you need to keep stocked in the bar and the game buys it for you every day
… I dunno if we want to remove all the shopping that seems like the fun part but I do like the idea of
the shopping list."* What the game does (fan guides; the official guide was unreadable): the list is
**a target minus what is on hand**, per venue (*Lean* 2 · *Normal* 5 · *Extra* 10); the menu drives it
(beer on the menu puts wheat on the list); a **Recent Sales** mode sizes targets from meals sold in the
last four game hours; the player shops until a manager arrives, who buys against a **daily restocking
budget** at market stalls whose prices move.

- **We already have the list and do not show it** — the par sheet is the target, and the `restocks`
  beat already posts the shortfall, ordering only what the house can fund (Nivalis's budget).
- ⭐ **The list states demand; it never buys.** Writing the list and filling it are different acts —
  a player shops it, posts it, or the NPC covers the residual. Shopping stays the fun part; whether a
  player may automate the buying is [standing-instructions-slate](../engine/standing-instructions-slate.md)'s
  question, untouched.
- ⭐ **Recent Sales is the fix for § 1** — a list sized from what was actually used traces to real
  consumers instead of a typed number (§ 4).
- **A building's upkeep is the same list** ([structures-slate](../engine/structures-slate.md)
  § *Building materials, erection and upkeep* — its upkeep half is the repair build's W7, unshipped
  per [painting.md](../../subsystems/painting.md)): wear and weather are the consumer, a real root.

## 4. ⭐⭐ Traced at the bar **[DECIDED — the owner, 2026-11-29]**

The decided half lives with the venue: [daves-bar-slate](../world/daves-bar-slate.md) § *Demand at
the bar*. In short:

- **Every draw off the rail is tagged** — *sold* · *shift drink* · *owner* · *loss* — and the trace
  reads what **leaves the rail**, not the till: a comp uses stock and earns nothing. The owner:
  *"yeah that's fine."*
- **The par derives** — use rate × (lead time + review period) + a safety margin the keeper sets;
  an authored number survives only as the seed for a house with no history. It retires the
  logistics build's hand-doubled par (the road is in the formula).
- **The shopping list = derived par − on hand**, each line knowing its kind (§ 2.3).
- **No new demand store.** The trace reads existing records — the sales, the recipe rows, the gig
  postings. ⚠ Verify at requirements whether a sale's ledger entry names the drink; if not, that is
  the one field to add.

## 5. Who reads demand **[LEAN]**

| reader | cadence | to decide |
|---|---|---|
| the keeper at a counter | real time | what to stock, what to ask (stocking prices already scale with scarcity) |
| a player selling | real time | what this house pays now — `look` at the counter shows its bids |
| a town's council | routinely | which of the sixteen needs it imports; when to lower an import ceiling because players now supply it (markets-slate's levers) |
| the Gazette | daily | the price series, published as press |
| the reserve | routinely | how much money the economy needs |
| the Compact's budget | routinely | where public spending goes — unmet roots first |
| any player, as analyst | on demand | a `demand` channel on the reading ladder ([instrumentation.md](../../subsystems/instrumentation.md)): competence resolves the detail, never the access |
| the designers | per build | the vocations register's demand audit, run from data |

Analysis over time needs the houses to keep a **dated series**, not the snapshot build-4 filed.

## 6. The front page **[LEAN]**

- ⭐ **Show demand no player supplies** — including what the engine's import backstop is quietly
  filling: that is the blacksmith-shaped hole a newcomer can take.
- **Rank by money waiting** (price × unmet quantity), longest-unmet breaking a tie — derivable, and
  it answers front-page-slate's open question 4. Each line: kind · what · where · **what it pays**.
  Empty → the band does not render.

## 6b. ⭐⭐ The build order to the homepage line (2026-11-29) **[DECIDED — the owner: *"write up the build order"*]**

Back to where the demand conversation began: the homepage's *the world needs* line. In the demo exactly one
honest demand can sit on it — **the bar's market run**: *Market run for Dave's Bar · Market Street · pays 3z
plus your fare*. Everything designed in [eternal-city-slate](../world/eternal-city-slate.md),
[daves-bar-slate](../world/daves-bar-slate.md) § *Demand at the bar* onward, and
[energy-industry-slate](../trades/energy-industry-slate.md) is what makes that line **true** — a real job a
stranger could go and do.

**The page part is small.** Read the open gigs off the job board (it ships), rank by pay (§ 6 — money
waiting), render kind · what · where · pays, absent when empty. Build-4's open-gig read (a keyed index
lookup, MR !686) is salvageable; its *house-needs* filings are not (§ 1). ⚠ **Gigs only, not openings, for
now** — the bar's bartender seat has headcount 5 against 4 holders, so it already advertises an opening
while Dave hires nobody: the page skips openings until hiring opens, **and** the headcount goes to 4.

**The order:**

| # | build | delivers | why it is on the path |
|---|---|---|---|
| **0** | ⭐ **Moderation's go-live list** ([moderation-slate](./moderation-slate.md) § 19, § 25g) | the four tools (delete · mute · eject · ban), targeting, self-ending durations, the record and public log, `report` and appeals, personal mute and block, the Twitch relay, the conduct code, the host's slur filter | the demo is where the stream is invited in, and the moderators need tools — **before the power utility** (the owner, 2026-11-29) |
| **0b** | ⭐ **The capital faucet** ([giving-slate](./giving-slate.md) § *Offerings*) — Twitch (later YouTube, Kick) support attributed to a member, earning capital standing **during a live broadcast** | the offering, the Fund section's offering line, the first election | **before the Twitch launch after New Year** (the owner, 2026-11-29: *"we need all this stuff in time"*); with it the **`books` skill** and **the MCP** ([game-mcp-slate](../platform/game-mcp-slate.md) — one MCP for every use case, after scoped access tokens) |
| **0c** | ⭐ **Capital, for the demo** ([capital-allocation-slate](./capital-allocation-slate.md) § 4) — PM bounties, time deposits at the central bank's savings rate, venture raises in escrow, and their received law | the community's first story of its own; *sell the future* | **with build 0b, before the Twitch launch** (the owner: *"seeds of a lasting community"*) |
| **1** | **The power utility** — energy-industry E1–E5 | the grid reads source watts; load against capacity and shedding; metered kWh and the bill; import interties; several sources per feeder. ⭐ With it, **the hundredth-of-a-zorkmid storage sweep** ([currency-slate](./currency-slate.md) § *The hundredth*) — metered billing is the first thing that needs fractions | ruled first, so Market Street is born on a real intertie |
| **2** | **Market Street and the cellar** — content | the street; four self-service trade-only shops with the price list and importer labels; the bank's machines; the TPA gate on one big battery; the intertie; the cellar's spring, walk-in cooler and mana converter, and the fridge that makes ice; the lounge repointed off the placeholder city | the place the run goes, and the cold storage the derived par assumes |
| **3** | **The bar and the run** | prices by the bottle poured (`--premium`, `with <brand>`, `--tip`); wages ~1z an hour and the float sweep; draw tags and the derived par; the off-shift stay; Dave's day, the ask and the runners' list; **one-use tickets** ([fast-travel-slate](../engine/fast-travel-slate.md) § *The ticket*); **spending grants** ([spending-grants-slate](./spending-grants-slate.md)); the run itself (list, grant, receipts, fee per shop, the keeper's three-way match); **TPA fares priced by the supply's owner** (fast-travel-slate § *Whose mana*) | the run **is** the demand on the page |
| **4** | **The homepage line** | the page part above, with **Buying** lines (§ 6c) | may be built any time, even in parallel — it only reads the board, and shows nothing until build 3 posts the first run (*every band is real or absent* — front-page-slate) |
| **‖** | **Saxonberg** — the whole demo capital (content) | [saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8d: the buildings whose systems ship, the rest as empty lots that rise with the governance builds; the Post as a publisher, display sources, a government row, its own power; a third TPA stop | in parallel with builds 2–3 — it depends on neither the utility nor the bar (the owner: *"all of saxonberg is in it shows off the whole governance model"*) |

⭐ **Going live** ([go-live-slate](../platform/go-live-slate.md), 2026-11-29) adds its groups beside builds 0 and 0b — staffing, court, the broadcast, show night and the MCP; ⚠ it moves build 0b's trigger to the **first live broadcast** (alpha capital standing).

**Not on the path:** the other readers (§ 5 — council, Gazette, reserve, `analyze demand`), the dated
series, Goodkin's banking app, branding's register, energy-industry E6–E9, household final demand (§ 7.1).

Each build starts with `/requirements` in a free build worktree; build 1's seed is energy-industry-slate
E1–E5 with power-utility-slate as detail.

## 6c. ⭐ Goods demand on the homepage — sell it to Dave instead of the import (2026-11-29) **[DECIDED — the owner: *"yes to all three"*]**

The owner: *"the homepage play section … can report goods demand too not just employment demand … there's
no way to craft any of it with the content we're standing up but the systems are all there to make your
own gin and sell it to dave instead of going to market. it'd be nice if the homepage showed that off
somehow."*

1. **The bar posts its list as supply first.** On the review day the keeper posts each line of the shopping
   list as an **open supply gig at the import price** — the shop's posted trade price, the ceiling
   (markets-slate) — on the shipped board (`supply`: a quantity by category, *how you sourced it is your
   business*). Whoever brings a line to the receiving bench is paid and **that line comes off the run**;
   what nobody supplied by run day goes to Market Street on the run. **Import substitution** — every line
   a player supplies replaces an import and keeps the money in the game; lens 1. The local-buy preference
   is markets-slate's lever.
2. **The homepage reads only the board** — **Gig** lines (the run) and **Buying** lines (the open supply
   gigs), ranked by money waiting (each line's weekly value), each Buying line marked ***imported today***
   and linking to the wiki page on how it is made (distilling, for gin):

   > **Gig** · Market run for Dave's Bar · Market Street · pays 3z plus your fare
   > **Buying** · Gin, about a litre a week · Dave's Bar · 10z a bottle · *imported today*

   ⚠ **Demand, never a promise.** In the demo's content a newcomer cannot make gin (Market Street is trade
   only; no producer sells grain or juniper), so the page states the demand (true) and links how it is made
   (true) — never *"make your own and sell it to Dave"* as if a newcomer could today. *Every band real or
   absent* holds per line.
3. **Saxonberg is its own content build**, parallel to builds 2–3 (§ 6b).

## 6d. ⭐ Content demand — the Worldcrafting row (2026-11-29) **[DECIDED — the owner: *"yeah this will work. the line on your profile is a good addition"*]**

The owner: *"we want to have a standing demand for content developers to do their worldcrafting … it's too early to
actually staff that … but I absolutely want prospective content authors thinking about the kind of content they'd write
for the game when it's ready … we're launching with very very little actual content, purposefully. But also that makes
content demand outstrip every other demand in the game because it's what satisfies all the others … I dont actually
want people to apply as content developers."*

Within front-page-slate's rule (*no "coming soon" … every band is real or absent*), the row says only what is true now,
with a **waiting state tied to a stated condition** (the Editor in Chief row's precedent):

> **Worldcrafting** · *the world launches nearly empty, on purpose. Everything marked "imported today" is waiting for
> someone to build it. Builders earn labor standing from how much players use what they make, and zorkmids by
> commission. Parcels open once the foundations are in.*
> **Read the design** · **I'd like to build**

1. **The brief is derived** — every *Buying · … · imported today* line in Play (§ 6c) is content nobody has built: **the
   imports are the content demand**, live and honest.
2. **Pay is designed, not promised** — labor standing by draw through the standing cascade
   ([standing-mint-slate](./standing-mint-slate.md)); zorkmids by commission (markets-slate: *content — standing by
   default, zorkmids only by commission*).
3. **The condition is real** — parcels open once energy-industry E1–E5 land
   ([energy-industry-slate](../trades/energy-industry-slate.md) § 3).
4. **Two actions, neither an application** — **Read the design** (the slates are public; the source is AGPL); **I'd
   like to build** — a line on your profile, listed in a **worldcrafters** listing in the directory
   ([directory-slate](./directory-slate.md)): interest, not an application — no form, no review, no seat; the list to
   call on when parcels open.
5. **No openings or seats until parcels open** — then the waiting state becomes the real thing (bounties, commissions or
   contracts — the owner's call then).

## 7. Open

1. **Household final demand.** Today's roots are the bar's staff (from this slate) and the grain
   chain's two bread-eaters (`eats`, [behavior.md](../../subsystems/behavior.md)). A basket per
   household is config on the same brain once the goods exist — the order against the front page and
   the readers is undecided.
2. **Free things** (the lounge's water) — real consumption at a price of zero; on the list, off any
   money-waiting rank. (Pizza is undesigned and out of scope — the owner.)
3. **Whether a seat's headcount ever derives from traffic**, or stays a decision (the bar's own
   comment: *a decision and not a number*).
