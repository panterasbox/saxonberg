# Eternal City slate — the city stood up to supply the bar

> **Maturity:** designed · 2026-12-11 (§ 6o room by room with the owner) — Market Street **built** by !861 (eternal-city), then laid out by venue with its room light as a place setting by alpha-places (!870)

> **Status: DESIGNED** — held 2026-11-29 with the owner, out of the demand conversation
> ([demand-slate](../society/demand-slate.md)). Nothing is built.
> **Left:** the `eternal-city` pack · Market Street and its sections · the four import shops (trade only, self-service, importer labels) and the
> bank branch (unstaffed machines; Goodkin's app) · the TPA gate (one big battery) · Dave's ticket and the runners' list · the NPC float sweep · the market run (the list, the grant, the fee per shop, receipts, the keeper's match, substitution) · the price list · keg delivery · the TPA terminal · the power intertie in a blind alley (waits on the power-utility
> build's first wave) · the lounge repointed off the placeholder city
> **Size:** a content build, after the power utility's intertie — build 2 of the order in
> [demand-slate](../society/demand-slate.md) § 6b

Related: [daves-bar-slate](./daves-bar-slate.md) § *Demand at the bar* (the trace that admits
everything here) · [markets-slate](../society/markets-slate.md) (imports at a ceiling, named
honestly) · [settlement-model.md](../../settlement-model.md) (*a city is where the general store
fragments*; a LULU is sited away) · [power-utility-slate](../trades/power-utility-slate.md)
§ *Power is a good* · [fast-travel-slate](../engine/fast-travel-slate.md) § *Whose mana* ·
[place-names-slate](./place-names-slate.md) (Terminus is *the Eternal City*) ·
[wholesale-market-slate](../society/wholesale-market-slate.md) (the merchant house that comes later).

## 0. The ask **[DECIDED — the owner]**

*"is this supposed to be long term content or just more placeholder. right now we have like one general
store that stocks everything in the game because its just easiest to stand up tests. but if players are
actually gonna be making this run I dont want them seeing any of that … for the demo instance we're
putting on AWS you just get the bar, the lounge, and whatever content we decide we need to supply them
economically. no university, no dorms, no onboarding, none of that yet … maybe call it eternal city for
now, and it'll be the seed of a new terminus when we finally start making the actual city."*

## 0b. ⭐ *Eternal City* is our name, never the game's (2026-11-29) **[DECIDED — the owner]**

*"just call it all 'Market Street' it's only like 3 rooms isn't it? … I dont want the name 'Eternal City'
anywhere in the content. like its fine for us to call it that but in the game it's just 'Market Street'
and is just sort of its own thing a street in the middle of nothing"* — and, on the path: *"you can keep it
named /world/eternal-city if it leaks thats fine I just dont want anything headlining the city name it's
not important and it's all going away when we stand up Terminus for real."*

- **Every street room is just *Market Street*** — no section names; the shops, the bank lobby and the dead
  end open off it. (Supersedes § 3's sections and dead-end names.)
- **Nothing in the content headlines a city** — the TPA board's destination is *Market Street*, labels read
  *Imported by …, Market Street*, no room or line announces *Eternal City*. Around the street, nothing: its
  ends lead nowhere, and it is its own thing, like the lounge.
- **The pack and path keep the working name** (`eternal-city`, `/world/eternal-city`); a player seeing the
  path is fine. The canon's *Terminus, the Eternal City* stays reserved for the real city, which replaces
  all of this.

## 1. ⭐⭐ What it is **[DECIDED]**

- **Permanent content, admitted from a trace.** A shop, a job or a fixture exists here only if a line
  in the bar's demand trace leads to it — the vocations demand test applied to a city. A second venue
  later is more lines, not a rewrite (lenses 1 and 2).
- **Its own pack, `eternal-city`, rooted at `/world/eternal-city`.** Real content, no test fixtures,
  no catch-all shop. When Terminus is built for real it moves there in one deliberate rename sweep —
  the canon already calls Terminus *the Eternal City*, so the name is the city's own, used early.
- **The demo installs only what it needs** — the platform, the lounge, `eternal-city` and the trade
  packs it uses. The rest are not installed at all. On the owner's machine both cities install and the
  placeholder city's terminal is taken off the TPA board, so only the owner and the tests reach it.
- ⚠ **The lounge points at the placeholder today** — every par line names the Terminus distributor
  and the bar banks at its Goodkin branch. It repoints to Eternal City, so the lounge stops depending
  on the `terminus` pack.

## 2. ⭐ Every good is an import **[DECIDED]**

The owner: *"right now all goods are going to be imports. this is meant to be long-term permanent
content so I dont want to stand up farms that I have no one to operate yet … if it's all imports that
doesn't mean its all sold at the same store."* Each shop imports its own lines, and **every label says
where the goods came from** (markets-slate's honest backstop). The merchant house in between is
wholesale-market-slate's, later.

| shop | what the bar buys there | why it is its own shop |
|---|---|---|
| **a wine and spirits merchant** | spirits, liqueurs, bitters, wine, **vermouth**, ale and lager | goods that keep; a licensed trade |
| **a greengrocer** | citrus, mint, olives, cherries, cranberries | goods that spoil; bought fresh |
| **a grocer** | sugar, coffee, syrup, juices, soda and tonic, **vinegar** | dry and shelf-stable goods |
| **a restaurant supply store** | **glassware** now; bar tools and equipment later | trade equipment (the owner: *"I've never heard of a bar supply store. I've heard of restaurant supply stores"*) |

The shops close the bar's three supply gaps (vermouth, vinegar, glassware — the par sheet's
no-producer lines). The counters are self-service for now (§ 6i).

## 3. ⭐ Market Street **[DECIDED — the name; the section layout below is superseded by § 0b: every street room is just *Market Street*]**

The owner: *"the street can be called Market Street and probably has a few sections and dead ends."*
One street off the TPA terminal, growing as the trace admits more. The proposed shape (section names
are the owner's to give):

| section | what is there |
|---|---|
| the terminal end | where you arrive; the **bank branch** — money before shopping |
| the middle stretch | the greengrocer and the grocer, the daily trades |
| the far end | the wine and spirits merchant |
| a dead-end court | the restaurant supply store and its loading dock — trade customers, not passers-by |
| a blind alley or two | the **power intertie** (§ 5); the backs of shops; room for what comes later |

⭐ **The run has a shape you can learn** — bank, produce, spirits, the court, back to the terminal.

## 4. The route and money **[DECIDED]**

- **The lounge shares no ground with the city** (*"the lounge is not in the same dimension as eternal
  city"*). People travel by TPA; the market run is walk to the lounge terminal → hop → Market Street →
  hop back.
- **Fares are part of the run.** Leaving the lounge, the mana portion costs nothing (the terminal runs
  on the cellar's node — fast-travel-slate § *Whose mana*); the return leaves on the TPA's own mana and
  pays its posted price. The bar posts the run as goods + fare + a fee; a run too small to cover its
  fare is not worth posting, so the weekly cadence comes out of the arithmetic.
- **A bank branch** — the house account, wages, players' wallets and cards. The bar banks at Goodkin
  today (a corpo pack); its branch belongs here, unstaffed (§ 6e).

## 5. ⭐ Power: an intertie in a blind alley **[DECIDED]**

The owner, rejecting a stand-in substation as a dodge: *"we actually do want places to import power
the same way they can import goods, that's just good for content authors (as we're seeing now)."* So
Eternal City is **born importing power**: the blind alley holds the **intertie** where the up-country
line enters, with a contracted capacity and a posted tariff; one feeder runs it down Market Street to
the shops, the bank and the street lights. It waits on the power-utility build's first wave — E1–E5 of
[energy-industry-slate](../trades/energy-industry-slate.md), which must land before parcels are granted —
([power-utility-slate](../trades/power-utility-slate.md) § *Power is a good*), which comes first.
When Terminus gets its dam, the dam is the source the same feeders plug into.

The load is small: the street lights, the greengrocer's cold case. The terminal runs on TPA mana.
Rejected: lamp-oil (commits the city to an epoch the bar's fridge and TVs already contradict, and
adds a fuel to carry); a fuel power house (a building, fuel and staff for one street).

## 6. ⭐⭐ The demo's money loop **[DECIDED — the owner, 2026-11-29]**

The owner: *"we're not gonna have a circulating economy with 1 business and that's fine, we're just
demoing the game right now. so the money flow is really new characters get minted and money comes in,
they can spend it on the bar and thats it really so it goes where it goes from there but eventually
just gets burned so new players dont continue to inflate for no reason"* — and *"when I say 'burn' I
actually mean put back into the treasury."*

1. **Money enters only when a new member arrives** — the perpetual (`reserve.moneyPerActiveMember ×`
   active members, minted into the treasury and never redeemed) and the Arrival Note's disbursement.
   Unchanged from what ships ([credit.md](../../subsystems/credit.md)). Imports stay free of money.
2. **Players spend it at the bar, and only there.** The bar pays its staff, who drink part of it back.
3. ⭐ **The sweep: every NPC account keeps a working float, and what is above it returns to the
   treasury** (a real → real transfer on the roster tick; the money supply does not move). It covers
   the bar's house account, the bartenders (a float of about one shift's pay) and the Market Street
   shops. The treasury then funds the bar's red P&L again, so the loop is mostly self-funding and
   needs no override. Rejected: a true burn (a drain), and topping the perpetual up against total
   supply.
4. ⭐ **Market Street sells to the trade only** — *"right now I dont really want them buying anything
   but drinks at the bar because if they go to market street and buying things there they fuck with our
   economics."* A shop sells to a business account; a player's own wallet is turned away (*trade
   accounts only* — the shop's stated rule, content, not an engine wall). ⚠ So **the run buys on the
   bar's account** — through a spending grant (§ 6b); the player carries the goods and is paid the run's fee —
   replacing logistics' buy-and-be-reimbursed for this run
   ([logistics.md](../../subsystems/logistics.md) § `restocks`).
5. **The bank branch is open to everyone** — *"they should be able to bank though."*

⚠ This narrows markets-slate's *private NPC consumption is never a money flow*: the bar's staff do pay
for their drinks from their wages — and the sweep returns what they keep.

## 6b. ⭐⭐ The market run (2026-11-29) **[the grant, the fee and the receipts DECIDED; the steps a LEAN]**

The first player job (daves-bar-slate § *Demand at the bar*), built almost entirely from shipped pieces:

1. **The list** — on the review day Mara, as keeper, derives the shopping list (derived par minus on
   hand), each line with its tier: *gin, well, 0.75 L* — and posts each line first as an **open supply gig
   at the import price**; what nobody supplies by run day is what the run buys
   ([demand-slate](../society/demand-slate.md) § 6c).
2. **The posting** on the works board by the door: *Market run for Dave's Bar · 6 lines · Market Street
   · pays 3z plus your fare home* (§ 6c). The fee and the fare go into escrow, as every gig's pay does.
3. **The claim** — `job claim`; Mara hands over the list as a sheet of paper, and ⭐ **grants the runner
   a capped spend on the bar's account**: the list's cost plus a small margin, *Market Street only*,
   ending at turn-in ([spending-grants-slate](../society/spending-grants-slate.md)). It shows in the
   runner's `wallet`.
4. **Out** — walk to the lounge's terminal and hop to Eternal City; the mana for this leg costs nothing
   (Dave posts 0 — fast-travel-slate § *Whose mana*).
5. **The shops** — `buy` on the grant. The trade-only rule reads the account behind it, sees a business,
   and sells; the purchase settles on the spot from the bar's account (no tab — credit-slate § *The
   charge account*). Each shop hands back a **receipt** with the line items (§ 6c).
6. **Judgment** — a sold-out line may be substituted within the line (another well gin, or the premium
   if the cap allows): the small piece of real work NPCs are bad at.
7. **Carrying** — a bottle or two, a bag of limes, by hand or in a bag; glass dropped breaks.
8. **Back** — the hop home on the TPA's batteries, about 1z, paid out of pocket and refunded from escrow.
9. **Turn-in** — the goods on the receiving bench, checked against the list by the shipped supply
   condition (a quantity by category, so *0.75 L of gin* is satisfied however it arrives); the fee and
   fare are paid, the grant ends, and Mara puts the stock away in the cellar — reconciling as she does
   (§ 6c).

**If it goes wrong:** goods bought on the bar's account are the bar's — keeping them is theft, possible
and remembered; a short delivery pays for what arrived; a run nobody finishes in its window is covered
by the NPC carter. **Genuinely new:** the list as paper, the receipt, substitution within a line, and the
grant. Everything else ships — the board, escrow, the supply check, the carter.

## 6c. ⭐ The run's fee and the receipts (2026-11-29) **[DECIDED — the owner: *"yes to all three"*]**

**The fee: 1z per shop on the list, plus the fare home refunded.**
- A run is about 5–10 real minutes — 1–2 game hours at the 12× clock; wage parity (1z an hour) puts it
  near 2z, and the **NPC carter is the ceiling** (markets-slate: the bar never pays a player more than
  the carter would cost for the same run). What runs actually differ by is **stops** — so the fee
  counts them: a three-shop week pays **3z** (a well drink), a four-shop week **4z**.
- **The formula is Mara's default; the keeper posts the fee** — a player keeper may pay more for a
  reliable runner. Whole zorkmids, like every posted price.
- **Paid at turn-in, from escrow.** A short delivery pays for the lines that arrived; **the fare is
  refunded only on a turn-in**; a run the carter covers pays the player nothing.

**Receipts — general retail paper, not the run's.** The test is *never decorate data*, and the receipt
passes it: the bar's statement shows each spend's amount and who made it, but a bank leg carries no
**line items** — only the shop knows it sold *0.75 L of Crowsfoot gin and 12 limes, 21z*.
1. **Any sale can hand a receipt** — line items, prices, the account charged, who bought (a returned good
   needs one later anyway).
2. **The turn-in does not require receipts** — the engine checks the goods on the bench, so a lost
   receipt never costs the runner the fee.
3. **A substitution shows on its receipt** — *well gin sold out — Veshko Reserve, 1 L* — and explains
   the statement without anyone asking.
4. ⭐ **The keeper's three-way match** — the list, the receipts and the goods, matched as she puts the
   stock away (the accountant's three-way match; lens 1). A mismatch is a story: a substitution, a short
   count, a pocketed bottle. Mara does it as part of putting away; a player keeper does the same.

## 6d. ⭐ Market Street's prices (2026-11-29) **[DECIDED — the owner: *"yes to all four"*]**

1. **One posted trade price per line, set on the shop's line.** Players never buy here (trade only) and
   imports are free of money (§ 6), so the shop's posted price is the only number that matters today —
   and it is the **import ceiling** a local producer will compete under later (markets-slate: *the import
   price is a ceiling*). So it is a believable world price, not a balance knob. Each good is sold by one
   shop, so there is no separate city list.
2. **Calibrated to a 20–25% pour cost** (lens 1 — what a real bar aims for): a ~44 ml pour gives ~17
   drinks a 750 ml bottle, so a 3z well drink wants a ~10z bottle and a 4z premium a ~18z one. **Whole
   zorkmids force trade pack sizes** — a lime is worth less than 1z, so limes come by the bag, as a bar
   buys them anyway.
3. **The list:**

| shop | line | pack | price |
|---|---|---|---|
| wine and spirits merchant | well spirit (gin, vodka, whiskey, rum, tequila) | 750 ml | 10z |
| | premium spirit | 750 ml | 18z |
| | orange liqueur, bitter liqueur, aperitivo | 750 ml | 14z |
| | dry or sweet vermouth | 750 ml | 7z |
| | bitters | 200 ml | 8z |
| | house wine (red, white, sparkling) | 750 ml | 5z |
| | premium wine | 750 ml | 8z |
| | beer, by the keg | 20 L (~40 pints) | 30z |
| greengrocer | limes, lemons | bag of 10 | 2z |
| | oranges, grapefruit | bag of 4 | 2z |
| | mint | bunch | 1z |
| | cranberries | bag | 2z |
| | olives, cocktail cherries | jar | 3z |
| grocer | tonic, soda water, ginger beer | 1 L | 2z |
| | cola, grapefruit soda | 2 L | 2z |
| | orange or cranberry juice | 1 L | 2z |
| | sugar | 1 kg | 1z |
| | coffee | 500 g (~50 cups) | 6z |
| | syrup | bottle | 3z |
| | vinegar | bottle | 1z |
| restaurant supply | tumbler, highball, pint glass | each | 2z |
| | coupe, wine glass, flute, copper mug | each | 3z |

   A typical week's list — a bottle or two of spirits, a bag of limes, a couple of mixers — is **20–30z**,
   so the run's grant is capped near 30z.
4. ⭐ **Kegs are delivered by the merchant, outside the run.** A 20 L keg weighs ~25 kg, more than a
   newcomer carries through a hop, and every real beer distributor delivers. The merchant's delivery is
   the NPC carter on a standing order; at this demand a keg lasts weeks. Beer leaves the player's list;
   the taps the cellar is designed around stay.

## 6e. ⭐ The bank branch — machines, and the bank's own app (2026-11-29) **[DECIDED — the owner: *"yes to all three"*]**

The owner: *"can we get away with an unstaffed bank for now? I do want online banking as well, we'll need
to make a phone app for it but I dont want it to come preloaded."*

1. **An unstaffed Goodkin branch of machines.** The shipped `bank` verbs need no teller on shift — the
   counter does the work and its vault is already secured (`Bank.ts`: *the till is secured*), so the
   branch opens with nobody in it: **an ATM wall in a small lobby** at the terminal end of Market Street.
   At the machines: `bank open`, `deposit` and `withdraw` cash, `statement`, `transfer`, and **printing a
   physical card against a grant** (instant-issue kiosks are real —
   [spending-grants-slate](../society/spending-grants-slate.md) § 3). Open around the clock; no payroll and
   no NPC money to sweep. The vault still takes its **opening float** of coin
   ([banking.md](../../subsystems/banking.md), *the opening float*). Tellers come later as seats on the same
   branch, when there is a reason to talk to a person (a loan officer once businesses borrow). Lending
   ships and sits idle — *all credit is business credit*, and nobody in the demo keeps a business.
2. **The bank publishes its own app — installed, not preloaded.** Goodkin's pack ships an `app-listing`
   in the app store ([aether-devices.md](../../subsystems/aether-devices.md) § *Apps*); `apps install
   goodkin` puts it on the phone. It adds the **statement and transfers from anywhere**; cash stays at the
   machines, because coin needs hands. A second bank is a second app, rows only (lens 2). Installing it is
   a small discovery — *I could do this from my phone* — which pairs with a newcomer's first deposit.
3. **Grants stay on the preloaded wallet** (`wallet grant`) — a grant is spending authority, a payment
   matter, and an NPC keeper (Mara granting a runner) needs no app. The wallet keeps paying, linked
   accounts and the balance, as it ships.

**Leans, not ruled:** newcomers keep arriving with the Arrival Note's 20z **as coin**, so the first visit
(open an account, deposit, pay by phone from then on) is a first errand that teaches the street, and the
run's fee pays into an account; **no fees** in the demo (a 1z fee is steep against 3z drinks, and there
is nothing yet to charge for).

## 6f. ⭐ The TPA terminal, and how you first get here (2026-11-29) **[DECIDED — the owner]**

The owner: *"I wanna keep this very simple for the demo. just make the battery big enough that we dont
need to worry about it powering down and if its a problem maybe we'll make a new player job to swap out
batteries for the TPA. you need to start thinking of these things in terms of like whats our long term
vision for how we solve problems."*

1. **Where and what it costs** — the terminal end of Market Street, beside the bank's machine lobby; 100 τ
   a ride each way; out of the lounge free (Dave's line), back about 1z on the TPA's batteries, network
   fee 0 ([fast-travel-slate](../engine/fast-travel-slate.md) § *Whose mana*). The demo's network is two
   nodes — the lounge and Market Street (the board's name for it, § 0b); the placeholder city's terminal is off the board.
2. **One big battery.** Eternal City has no mana source, so its gate runs on TPA cells, and a gate drains
   standing ready (*absence is a cost*). The cell is sized so standby plus demo traffic never takes it
   to gray — one number on the row. **Left: swapping the TPA's batteries as a player job** (the slate's
   *maintenance round the Authority owes*). No technician, no rescue rule.
3. **The machinery is ordinary** — the board and lights on Market Street's feeder from the intertie;
   the hop is the magic.
4. ⭐ **You arrive by Dave's ticket.** fast-travel-slate § *The ticket* already designed it: a paper ticket
   for one named trip, consumed at boarding, no registration — and *a first trip registers the place*,
   so a ticket buys an introduction, never ongoing access. ⭐ The owner's line it carries: *the big content
   unlocks come from experiences, not just money* — the run is the experience that opens the city. This
   answers that slate's open question 5 (*the starting ticket's issuer*): **Dave**, in person (§ 6g). The
   ticket costs the house nothing — the hop out is free anyway.
5. **The lounge is on everyone's floor** — the shipped born-with floor
   ([fasttravel.md](../../subsystems/fasttravel.md) § *Unlock = scan-to-register*): *"the lounge is a
   permanent backstop any rider can ride to provided there's a route and they can pay. everyone starts
   with the lounge credential."* So Dave's ticket takes you out, your first trip registers Eternal City,
   and both ends are yours.

## 6g. ⭐⭐ Meeting Dave — the owner decides to trust you (2026-11-29) **[DECIDED — the owner: *"dave is long term content so figure it out for real"*]**

A run hands a stranger a ~30z grant on the bar's account and a ticket out, so somebody has to decide to
**trust a newcomer** — in a bar, the owner. Meeting Dave is that decision, not a tutorial gate, and it is
personality-forward: Dave is bold (boldness +70), so he takes a chance on strangers; a cautious owner might
not. Full venue detail: [daves-bar-slate](./daves-bar-slate.md) § *Meeting Dave*.

1. **Dave's day** — his office through his working day (*doing the books*), out front 20–21, gone
   overnight (he is a person; he sleeps). One more slot on the owner seat with its own station.
2. **Asking for work** — a newcomer asks any bartender *"Looking for work?"*: if Dave is in, *"Dave handles
   that. Hang on,"* and Dave comes out front (the office stays the earned sanctum behind its hidden door);
   if he has gone home, *"Dave's gone home. He's in from noon."* The board reads *first run? ask for Dave*.
3. **Dave takes you on** — `talk to dave`, the restored *Looking for work?* branch: he sizes you up, does
   the bit, takes you on as **one of the house's runners**, and hands you **the ticket** himself: *"On the
   house. Don't get lost."*
4. **After that you are a regular runner** — claim runs from the board; the keeper hands the list and the
   grant. The house keeps a short list of its runners (the call rule's *your regular*, for errands).
   Abuse the trust and you are off it — regard, remembered, never walled.

## 6h. The shops' brands wait on branding (2026-11-29)

The wine and spirits merchant needs a well and a premium bottle per spirit for `with <brand>` and
`--premium`. The owner paused it to design branding for the whole game —
[branding-slate](../society/branding-slate.md) (a brand is identity only, its standing the history of
its goods; anyone may own one; a register; most goods unbranded). The merchant's brands are named in the
content pass under it.

## 6i. The shops' counters, stock and labels (2026-11-29) **[DECIDED — the owner: *"yes to all three"*]**

1. **Self-service counters, open around the clock.** The attendant substrate's shipped `self-service`
   staffing policy (*a bounded machine, no human* — [attendant.md](../../subsystems/attendant.md)): look at
   the counter for the asks, pay on the grant; the trade-only check is the counter's own rule. Each shop is
   still a **Business** — with **no clerk seat** (§ 6j corrects the *empty clerk seat* first written
   here), so a clerk comes later as one row with nothing rebuilt. No wage line, no NPC money to sweep. (Corrects § 2's earlier *each has a clerk*.)
2. **The reset sweep restocks** the import lines to par, as shipped. With one buyer — the bar, a bottle
   or two a week — nothing sells out, so **substitution waits for more buyers** (players stocking venues
   of their own). No artificial sell-outs.
3. **Labels name the importer** — *Imported by [the wine merchant], Market Street* — the
   real fact we have, as on real imported goods. The country of origin is added when the place-names
   conversation names the places (branding B8).

## 6j. No clerks, because there is no clerk work (2026-11-29) **[DECIDED — the owner: *"yes to all three"*]**

| a clerk's work | who does it here |
|---|---|
| restock the shelves | the reset sweep clones the import lines to par |
| check a buyer is trade | the counter's own rule |
| take payment | the self-service counter, on the grant |
| receive deliveries | none — imports appear on the shelf |
| advise | one buyer, a runner holding a list |

By the vocations rule (*a vocation exists iff there is unmet demand* — [vocations.md](../../vocations.md))
a clerk here would be a made-up job. ⚠ And an empty seat is not harmless: employment's help-wanted sign
derives from headcount minus holders ([employment.md](../../subsystems/employment.md)), so it would
**advertise a job with no work in it**. Market Street is temporary, and the first real job behind a counter
is already the bar back.

1. **No clerk seats on Market Street** — each shop stays a Business, so a seat later is one row.
2. **Clerk work waits for what makes it real** — deliveries that arrive as crates to shelve; service
   counters where the clerk does the work (the greengrocer weighing produce, the merchant judging grade);
   enough buyers to need a till. Those belong to Terminus's real shops, designed from the bar back first.
3. **Who owns the shops** — the shipped precedent: the Prime Minister's office appoints, like the
   cash-and-carry, until anyone needs to. Owner: the Compact (§ 6k).

## 6k. ⭐ State-owned — the shops and the utility belong to the Compact (2026-11-29) **[DECIDED — the owner]**

*"as far as ownership goes, the shops and the utilities for now can all be owned by the state (the
compact)."*

- **The owner is the Compact**; the **Prime Minister's office appoints** (the cash-and-carry precedent).
- **The money is simpler** — a state shop's takings are already the state's, so these businesses have
  nothing to sweep back (§ 6's float sweep still covers the bar and its staff).
- **The utility** — power-utility U6's municipal default, one level up: a **state utility** whose tariff is
  a public price; the polity may franchise it or charter a co-op later
  ([energy-industry-slate](../trades/energy-industry-slate.md) § 7.3, [power-utility-slate](../trades/power-utility-slate.md)
  § *The municipal layer*).
- **Lens 7 — public enterprises in public books.** The Compact's journal is kept by office
  ([budget-slate](../platform/budget-slate.md)), so the shops' sales and the power billed are lines in it —
  what signed-in players see (*the books stay inside*, front-page-slate).
- **Not the bank** — the branch stays Goodkin's, a corpo bank on state ground.

## 6l. The broadcast studio — a generic place to broadcast from (2026-11-29) **[SUPERSEDED 2026-12-11 — the studio moved to Saxonberg's B Street: the show is the PM's stream, [saxonberg-city-slate](./saxonberg-city-slate.md) § 8k item 6]**

*"we're gonna need one other piece of content on market street and that's the broadcasting studio I run my
livestream out of … just a generic broadcast studio is fine nothing fancy. I just need a location to
broadcast from that's not the lounge or the bar."*

- **A generic broadcast studio off Market Street** — the show's private premises on the state's street.
  A stream is run by the body wherever it stands ([livestream.md](../../subsystems/livestream.md)), so the
  studio is simply where the owner stands to broadcast.
- **Nothing fancy, and never a workplace** — the show's moderators work from anywhere, in channels
  (saxonberg-city-slate § 4).
- **Operated by the owner's company** — Bobalu Smallberries Productions, renamed **Pantera's Box Studios** (2026-12-11, [brand README](../../design/brand/README.md)), which pays the show's mods
  ([moderation-slate](../society/moderation-slate.md) § 25d); a private premises, not the state's.
- ⛔ **The show's team is not on the homepage** — *"they report directly to me, not the game."* The
  homepage's shipped show tile (live · offline · next show) is unchanged.

## 6m. The studio's green room (2026-11-29) **[DECIDED — the owner: *"yes to all four"*; moves with the studio to Saxonberg, 2026-12-11]**

A green room is where performers and guests wait off the set, watch the show on a monitor, and get called — so it does
double duty ([moderation-slate](../society/moderation-slate.md) § 25h placed the show's mods here).

1. **Two uses** — **the show's mods' room during a show**, watching it and moderating it; **the guests' waiting room**
   before they go on set (the show books guests — the show prep's booking meeting).
2. **Access** — mods by a key credential that comes with their seat at Bobalu Smallberries Productions (§ 25d); guests
   by **a pass for that one show** — a one-use credential like Dave's ticket (§ 6f), opening the green room and the set
   for that show, then spent.
3. **What it shows** — **ON AIR** (the stream's state, as the studio's light); **the program on a monitor** (the shipped
   display projection — [display.md](../../subsystems/display.md)); **each carrier's chat** side by side
   ([streaming.md](../../subsystems/streaming.md)); **the show's moderation queue**; **the rundown** — the segment on now
   and what is next. ⚠ That needs the stream's **program document** ([livestream.md](../../subsystems/livestream.md) — it
   carries the stream's pen and feeds) to carry the rundown's segments too; if it does not, a small gap for the build.
4. **No public side** — the studio is the owner's private premises, not a public institution (unlike the watch-house and
   the newsroom).
5. **The mods' tip jar** — pooled; no open-matter guard, since the show is private (§ 25h).

## 6n. ⭐ Market Street is the market district — and its terminal is temporary (2026-12-11) **[DECIDED — the owner]**

- **Market Street is permanent: the market district of the real Terminus**, kept at `/world/eternal-city` — ⚠ the path
  now matters more, because the test-only reference pack keeps every placeholder path under `/world/terminus`
  (go-live-slate § The build queue, item 3). The owner's first real Terminus content is three rooms — **the TPA, the
  crossing and the university gate**.
- **Its TPA terminal is temporary.** The owner: *"the TPA is in the university district, not the market district. so
  that TPA terminal in market street is definitely going away. the only exception would be is if it became our freight
  terminal which right now is in the industrial district wharfside."* The alpha's route is the lounge → the TPA →
  Market Street; once the university district exists it becomes the lounge → the TPA → the crossing → a walk to Market
  Street. **Open:** whether the stand-in becomes the city's freight terminal (moved from Wharfside), beside the shops
  that import everything.
- **What the bar repoints to it, in the build that folds the placeholders into tests:** its 37 par lines (the Terminus
  distributor → the four shops), its bank (Goodkin's branch), its power (⚠ struck 2026-12-11: the bar has no grid wiring to repoint — Market Street's
  intertie powers Market Street only), and its terminal's destination.
- **Land first:** hotfix #269 (the lounge's mana-only ride posts to a null account) and the money audit (the branch's
  deposit and withdraw races, #273, are live-world now).
- **The guild hall and the studio are not here** — both are in Saxonberg, on B Street
  ([saxonberg-city-slate](./saxonberg-city-slate.md) § 8f, § 8k).

## 6o. ⭐ The rooms (2026-12-11, room by room with the owner) **[DECIDED — all eleven, and freight]**

**Tone — a street that runs itself, in a timeless noir** (the owner: *"it actually reminds me … of Dark City the Alex
Proyas movie. the titular city is actually more timeless sort of a every-era feeling. but there's an automat in it with
all the little cubbies"*; and of the TPA, *"very bioshocky"* — art deco, brass and enamel). The look is borrowed, the
specifics ours (no secret masters, no endless night: the real clock and weather hold); timelessness lives in materials
and wording, never in mixed technology — every working thing passes the epoch check. **Prose rule** (memory): plain
lines for anything read repeatedly (acts, the jump, the machine's voice); descriptions rich, with lookable details —
never small unless smallness is the point; no prose that claims a changing state (lamps lit, stock, weather — #108).

**Layout** — three stretches, the order the run walks; every street room is just *Market Street*:

| stretch | opens off it |
|---|---|
| **the corner** | the TPA booth; Goodkin's branch |
| **the middle** | the greengrocer, the grocer |
| **the far end** | the wine and spirits merchant; a narrow court with the restaurant supply store; the blind alley (the intertie) |

1. **The TPA console, in a booth** — the TPA's terminal is always the console ([fast-travel-slate](../engine/fast-travel-slate.md)
   § The TPA console); here it is enclosed in a booth, an `ExitableVessel` on the corner as street furniture, the console
   and plate inside, the plain chime, one at a time.
   It replaces the "terminal hall" (no separate room). Temporary here (§ 6n).
2. **Market Street, the corner** — gray slabs, green iron lampposts with frosted globes, a green bench, unbroken
   shopfronts *"as though the street had been ordered whole from a catalogue and delivered in a single night"*; nobody
   behind the counters. Details: the lampposts (`MARKET ST.` plates), the bench (unscuffed), the pavement, the
   shopfronts, Goodkin's facade, the booth.
3. **Goodkin's, Market Street Branch** — Goodkin kept (its corpo row: *the Paternalist*, *"your landlord, and your
   grocer"*; the bar already banks there): the one warm room on a cool street — sunrise bands, thick carpet, a smell of
   bread from nowhere, WE TAKE CARE OF OUR OWN, the smiling sun on everything (*"its eyes follow nothing, which is somehow
   worse"*). **One `BankCounter` fixture** described as the wall of machines (one vault — three counters would split the
   float three ways); its voice plain: *"Hello, neighbor."* · *"There you go, neighbor."* The card kiosk (spending grants,
   unbuilt) is described; the build decides its fixture. The steel door is the vault — the counter's contents.
   (Vionne noted for the merchant's premium labels; Veshko for a freight terminal.)

4. **Market Street, the middle** — the greengrocer's front is not a window but **a wall of small lit glass doors**
   (the automat — Dark City's image, put where the goods are fresh and sold one at a time); across, the grocer's gold-
   lettered window. No bells, *"because there is nobody inside to hear it."* A run of paler stone, *as though laid by
   someone working from a slightly different order.* Details: the little doors, the tags (no prices in prose), the
   grocer's window, the shelves, the pale stone.
5. **The Greengrocer** — a cool narrow hall walled on three sides with the little doors, *"like standing inside a
   honeycomb lit from within"*; a compressor's long breaths (the street's power load, the cold case — honest); a
   **gap between two columns of doors, where hands would reach in to fill them, and no hands** (the reset sweep made
   visible; described, never interactive). **One self-service counter** described as the wall of doors; TRADE ONLY.
6. **The Grocer** — one long aisle, shelves faced *"with a precision no tired shopkeeper ever managed"*, a library ladder
   never needed, a single floorboard creak *"and then never again"*. **One self-service counter** described as **a tall
   brass register that rings up a sale by itself** — *THE REGISTER WILL ATTEND YOU*. Its line, plain: *The register
   rings.*
7. **Market Street, the far end** — the street **stops at a high blank wall of the same gray stone**, the last lampposts
   a pace from it — the end that leads nowhere. The merchant's dark front (bottles necks-out behind old glass, no brands
   until branding names them); an archway, TRADE ENTRANCE, to the court; an alley beside the merchant toward the hum; a
   black cable on porcelain insulators carried down the street from lamppost to lamppost into each shop — the power,
   visible.
8. **The Wine and Spirits Merchant** — low, dim oak, diamond bins of bottles *"watching from a thousand small round
   eyes"*; a bare counter; behind it **a speaking tube with a whistle and a dumbwaiter** — you call down the tube,
   **nobody answers, and the dumbwaiter rises with your order**; a padlocked cellar trapdoor. **One self-service
   counter** described as the tube and dumbwaiter. Lines, plain: *The whistle shrills down the tube.* · *The dumbwaiter
   rises.* Card: TRADE ONLY · ASK THE CELLAR · CASKS AND KEGS DELIVERED — the kegs are freight (item 12).
9. **The Trade Court** — worn cobbles, a square of sky, **an oak loading dock** at wagon-bed height, green sliding doors
   shut on rails, empty crates stenciled with the importer's broad arrow, two wheel ruts to the dock *"though no wheels
   have left any mark today"*. Deliveries are never seen, only their evidence. **The freight terminal stands on the
   dock** (item 12).
10. **Restaurant Supply** — **a catalog showroom**: one of every glass wired by the stem in glass cabinets, labeled in a
    draughtsman's hand; you write an order slip, **send it down a pneumatic tube**, and it rolls out of a hatch on a
    roller conveyor; bare shelves wait for bar tools (*glassware now, tools later*). **One self-service counter**
    described as the slip, the tube and the conveyor; the samples are fixtures, never stock. Lines: *The tube thumps.* ·
    *Something rattles down the rollers.*
11. **An Alley** — a shoulder-wide dead end to the high wall; behind an iron grille, **the intertie** — a finned green
    cast-iron cabinet; cable comes down to it **over the top of the high wall, the only thing on Market Street that
    arrives from the other side**; a big meter behind round glass (its reading is the instrument's — `measure`);
    COMPACT UTILITY · MARKET STREET INTERTIE · DANGER. Hot oil and ozone.

Every shop has its own machine and no machine has a person behind it — the street that runs itself.

12. ⭐ **Freight — the bar's runner hauls it, no NPC** (the owner: *"we need to give people handcarts of some kind don't
    we? and then once we do that why even have an NPC do it why not just add it as part of the player route …
    alternatively, we could have the vendor do the delivery but they only have one customer so it seems better to keep
    everyone staff of the bar right now"*):
    - **The run carries freight.** The runner buys at the counters, orders kegs at the merchant's tube, loads a hand
      truck, and brings it home by TPA — keg delivery is the heavy part of the run, not a separate job.
    - **The bar owns a hand truck** (the kernel `Cart` and haulage — `hitch`/`unhitch`; a row, no new mechanism), kept by
      its back door; the house's tool. The court's hand truck is scenery, or the state's.
    - **Two terminals:** passengers at **the corner booth** (temporary); freight at **a freight terminal on the trade
      court's dock**, wide enough for a loaded hand truck — **the one that can stay** as the market district's freight
      terminal when the passenger booth goes (the owner's exception, landed where it fits).
    - **Freight through the lounge is fine** (the owner) — it lands at the lounge's terminal and the runner wheels it to
      the bar's back door and down to the cellar.
    - **Fares are per place on the plate, never by weight** (the owner, 2026-12-11: *"it feels weird for heavy freight to
      cost more but a fat man and a child cost the same"*): a person is one place, a loaded hand truck one place with its
      own fare, what you carry yourself rides free, bulk freight per load by container class (a weight band), the plate's maximum load a
      physical limit. The mana stays honest physics (the specification floor plus the lift); the fare averages the lift
      per place ([arcane-science.md](../../arcane-science.md) § the ruling). So a keg is worth fetching when the bar's margin covers one more fare — a real decision
      for whoever posts the run.

## 7. Open

1. **Who owns the utility** — power-utility-slate's office · corpo · co-op fork; the default here is
   the city's own utility with no venue.
3. The clerks' cast, if clerk work ever comes to Market Street (§ 6j).
4. **Market Street has no floor** (2026-12-27, found in review of wearables !933; the owner: *"it probably does need some
   kind of floor"*). No row under it states one, so the game falls back to the outdoor default and takes the street for
   **bare earth**: it can muddy a bare foot, and a look at the ground is of soil. § 6o's street is *gray slabs*, so the
   likely answer is one line on `place/kind/street.yaml`, `floor: { material: <a gray stone>, worked: true }`, with no
   word of the prose changed. Open: which stone. The same goes for the alley. ⚠ The slabs are flawless on purpose (*no cracks
   to speak of*), so no loose cobbles and no hazards come with it.
