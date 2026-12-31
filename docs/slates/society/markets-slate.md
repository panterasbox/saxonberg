# Markets slate — dealers, public spending, and imports at a ceiling

> **Status: UNBUILT** — captured 2026-10-18. What it builds on ships:
> the conserved ledger and the perpetual (the reserve mints
> `moneyPerActiveMember × active members`), the Arrival Note and the
> opening advance, escrowed gigs and the `restocks` brain, consignment
> and supplier terms, the stocking rule, inventory finance (credit's
> rung 2), appropriation, the Gazette's price index →
> [banking.md](../../subsystems/banking.md),
> [credit.md](../../subsystems/credit.md),
> [contract.md](../../subsystems/contract.md),
> [retail.md](../../subsystems/retail.md),
> [employment.md](../../subsystems/employment.md)
> **Left:** **dealing** — a BID on any counter's stock line, bid and
> ask from the business's own book, a `sell` verb · **public spending** as the primary
> faucet, through escrowed public-works gigs · **imports** — the engine's
> backstop supply named honestly, a per-commodity per-town ceiling and a
> possible sink · the **levers** as rows and settings · supply-gig
> rewards that track the supplier's price · **piecework** before hourly
> wages · a daily **price series** per dealer per commodity, printed by
> the Gazette · ⭐ **the labor market**: work from genuine scarcities
> (movement, speed — paid by what ARRIVES, compute the carter would
> spend, presence, performance, judgment, information) with the NPC
> carter as haulage's ceiling; narrative work as gigs with a story,
> funded by institutional budgets; three purses, never a mint; content
> paid in standing, zorkmids only by commission
> **Size:** a build — after the ice build (storage-and-ice) merges; ice
> is the first commodity

**Captured 2026-10-18**, in a conversation that started from *"we just
set up credit — what comes after it?"* and went straight to the prior
question: **how does a player earn zorkmids beyond the 20 they arrive
with?** *"Jobs"* is not an answer until we can say which jobs, who pays,
and why the work is fun rather than another job.

Related: [economy-slate](./economy-slate.md) (faucet/sink balance; shops
"bounded, not infinite"; the default shop "sells and brokers, it does
not fixed-price-buy"), [retail-slate](../trades/retail-slate.md) (S2 the
Circulation Reserve, S3 cost-plus and supply/demand pricing — *"a sell
price cannot break the economy, but a buy-from-player price can"*),
[credit-slate](./credit-slate.md) (Part 11's open gaps — no `hires`
brain; a new house cannot pay its first wage),
[unobserved-economy-slate](./unobserved-economy-slate.md) (the cadence
brains that keep the NPC economy running unobserved),
[auction-slate](./auction-slate.md) (price discovery for what a bid
cannot price), [settlement-model.md](../../settlement-model.md) (every
need is a market), [vocations.md](../../vocations.md) (criterion 4:
*income that is PAID, not MINTED*; the blocked treasury column).

---

## What is true today

- **Money.** The only mint sites are the perpetual, the reserve's
  window, a recorded override and the coinage bridge
  (`lint:no-authored-faucet` holds the rest at zero). The perpetual
  grows with active members, so **a fresh realm ships broke**: ~50 NPC
  houses boot before any player exists and their 50-zorkmid opening
  advance is refused (*"treasury-short"*). Almost nothing destroys money
  — only repaying the window.
- **Earning.** Six advertised seats (the bar at 4/h, the general-store
  hand at 4/h after two gigs, the tailor at 6/h for the competent, the
  campus farm at 2/h, the Hesper's lookout at 3/h, a drilling crew);
  everything else is rostered to NPCs with no headcount. Supply gigs
  from the `restocks` brain pay the goods at the supplier's posted
  prices plus 3z carriage (standing !890, owner 2026-12-17): the hauler
  fronts the purchase and is reimbursed on delivery.
- **Nobody buys from players.** Consign and wait (15% commission), or
  sell on supplier terms and wait. NPC buying for its own coin is
  deferred behind retail S2.
- **Prices** are authored, or follow the stocking rule (`base × (1 + e ×
  (1 − onHand/par))`) on supplied lines. Supply/demand pricing is
  deferred.
- **The icehouse** (storage-and-ice, in flight) sells from stock at a
  seasonal price and stores others' ice for a fee. It does not buy ice.

## ⭐⭐⭐ The rule: money is the only scarce thing

**Anything in the game is free to clone except money.** So every
zorkmid an NPC pays a player came from one of two places: **a player
paid it earlier** (circulation), or **the treasury** — whose pool grows
only with active players. That is the one honest faucet.

It settles a danger: **an NPC that buys something in order to consume
it** needs income to pay for it, and that income is either minted (a
faucet with no reason) or taken from players (fake demand). So
**private NPC consumption is never a money flow** — an NPC household
eats cloned bread for free and nothing is lost.

> ⚠ **Narrowed for the demo (2026-11-29):** Dave's Bar's staff pay for their drinks from their wages,
> and every NPC account's money above a working float is swept back to the treasury —
> [eternal-city-slate](../world/eternal-city-slate.md) § 6.

## ⭐⭐ The legitimate consumer is public: spending is the faucet

> ⭐ **2026-11-29:** **PM bounties** — ad-hoc escrowed gigs from appropriations, never to the PM's own company — and
> capital moving between players are designed in [capital-allocation-slate](./capital-allocation-slate.md).

Institutions consume real things for real reasons, and their money comes
from the treasury and taxes: **lamp oil for the street lights** (already
shipped — the public-works warden posts a lamp-oil bounty and street
lighting pays a supplier), **ice for the infirmary** to preserve blood,
firewood, road and bridge repair, **pest and predator bounties** (paid
by whoever is losing herds — never a monster-drop faucet), charting
commissions, a fire watch.

That is vocations.md's blocked treasury column — *tax → budget →
appropriate → disburse* — and the appropriation half ships. The budget
is **policy**: it belongs to the finance office and the polity.
**Public spending is the primary faucet into player hands, with a reason
attached to every coin.** It reaches players as **escrowed gigs**.

## Gigs first

**Wage employment is too risky to lead with.** If Dave pays 20 for a
shift and sells one drink, he is broke fast. A gig escrows its reward at
posting, so nobody can promise money they do not have.

- ⚠ **A supply gig's value can change after posting.** Today the reward
  reimburses the hauler's purchase, so a supplier price rise before
  delivery comes out of the hauler. The reward should be **a fee plus
  the supplier's price at delivery**, the price part capped by the
  escrow (or the poster escrows a margin).

### The supplier paid directly — a purchase credential (deferred from standing !890)

The option the owner set aside on 2026-12-17 (*"option 1"* shipped: the runner
fronts the goods and is reimbursed). The other: **Dave pays the supplier
directly.** The runner carries a **purchase credential on Dave's account** — a
`credential.md` payment kind scoped to one supplier and one order — buys with it
at the counter, and the reward is **carriage only**. It removes the capital a
runner needs to take the job (the restock becomes the first rung again, as the
porter gig in [logistics.md](../../subsystems/logistics.md) § *there is no
wholesale purchase* wants) and the price-rise risk above, at the cost of a
credential that can be misused for the order's span. Deferred to whichever build
gives a business a way to lend its account for one purchase.
- **Employment can be gig-shaped too: piecework.** Pay per drink served
  ties the wage to Dave's revenue. employment.md already has piecework
  and share-of-flow, and no venue uses it. Bartending on piecework is in
  effect a standing gig. Hourly wages come later, when a business has
  revenue to cover them.

### The runner's fare in the restock reward (deferred from standing !890)

Owner ruling 12-17: the restock reward should be the goods at the supplier's posted prices + 3z carriage **+ the
round-trip TPA fare**. Not built in !890: the `restocks` duty is kernel code and the fare quote
(`FastTravel.priceRide`, the ticket window) is the `tpa` pack's — the kernel may not reach into a pack, the kernel's
`TravelNode` protocol has no fare method, and nothing answers "which gate serves this place". Options: (a) a fare
method on `TravelNode` implemented by `tpa`, plus a kernel lookup for the gate serving a place; (b) the same method
with the duty row naming its gate. Either needs a rule for which of the gate's routes serves the supplier. Until
then the runner pays the fare out of the 3z. Fold with *the supplier paid directly* above — both are the same
question of who pays for the errand's costs.

## ⭐⭐ Dealing — a bid on a line, not a kind of business

⚠ **Corrected 2026-10-18.** The first draft made the dealer a separate
kind of business. It is not: **a shop that deals is just a shop**. A
counter already sets policy **per line** (`par`, a `supplier`, `pricing:
stocking`); a **bid** is one more per-line property. Any counter can deal
in any of its lines — the general store keeps selling tackle and buys
firewood outright; the icehouse counter buys and sells ice. A *dealer*
is only a shop where most lines bid. There is no separate business kind,
archetype or brain.

What is actually new: the **bid side of the stocking rule** (kernel
substrate, beside the shelf rule), a **`sell` verb** at a counter whose
line bids (none exists today; consigning stays as it is), and **imports**
filling a short bid line when no player sells. Ice, grain, fuel
(charcoal, lamp oil), salt, timber, ore, fish, hides and wool are the
same mechanism on different lines. Below, *a dealer* means *a counter
dealing in a line*.

- **It is not the vendor-trash faucet the doctrine forbids.** That is an
  NPC buying anything, forever, with money from nowhere. A dealer
  **pays from its own account** (*paid, not minted*), has a **finite
  book** (when cash runs low or the store is full, its bid falls or it
  stops buying, so it cannot be farmed), and **takes inventory risk** —
  which is what makes it a *real* shop: a consignment shop brokers; a
  dealer owns stock and can lose money on it. The economy slate's
  *bounded, not infinite* covers it exactly.
- **Its book**: the **business's own account** (cash), the **line's**
  capacity, stock on hand, its sales rate, and its own season-by-season
  history — nothing new to hold.
- **Its prices come only from its book** — *an offer, never an oracle*
  (credit.md), applied to the bid. The **bid** falls as stock fills,
  cash runs low, or spoilage or melt makes stock riskier; the **ask**
  rises as days of stock run down. It is the stocking rule extended to
  the buy side.
- **Its customers are players and institutions** (the infirmary buys from
  the ice dealer), so its money comes from consumption — player spending
  plus public budgets.
- **It borrows against its stock** through **inventory finance**,
  credit's rung 2, which was designed for exactly this — dealers are
  credit's first real customers.

**A good suits a dealer when it is** fungible (graded bulk or a stack,
so a bid means something), **consumed** (demand recurs rather than
saturating), **costly to store or perishable** (the spread pays for
something real), and **produced by many hands** (there are sellers).
Unique crafted goods stay consigned, and later go to auction.

### ⭐ Ice is the ideal first commodity

Its risks teach the model: **inventory melts**, so overbuying costs
money and the bid must track expected sales before melt; **demand is
seasonal** — harvested in winter, needed in summer — so carrying stock
across time *is* the value the house adds; capital is low and demand
obvious (blood and food preservation in the medieval epoch). *Buy at 4,
sell at 5, and every summer there is demand or the ice simply melts.*
⚠ **Not by disturbing the ice build**: storage-and-ice ships as planned,
and dealing arrives here, with ice as its first row.

## ⭐⭐ The engine's backstop is imports — a ceiling, and maybe a sink

> ⚖ **Decided 2026-12-30:** it is a sink. The import price leaves the shop for the reserve when the good sells
> ([content-authority-slate](../platform/content-authority-slate.md) § 7).

> ⭐ **The first all-import city (2026-11-29):** [eternal-city-slate](../world/eternal-city-slate.md) —
> every good on Market Street is an import with its origin on the label, sold through four specialty
> shops, and its power arrives through an import intertie
> ([power-utility-slate](../trades/power-utility-slate.md) § *Power is a good*). Its open question is
> this section's: the reserve's faucet against the drain at the edge.

The infirmary needs ice whether or not anyone sells it some, and the
engine can always produce it. So player supply never decides *whether*
the need is met — only **who supplies it and where the money goes**.
Every unit a player sells replaces an engine-made unit, and money flows
only for that share: **import substitution**. That gives the backstop an
honest name in the fiction — **imports**, at an **import price** (the
general store already sells *spawned imports at authored prices*).

1. **The import price is a ceiling.** A hot summer drives local ice up
   toward import parity and never past it, because the institution would
   import instead. Inflation is bounded **per commodity and per town**,
   and the zorkmid itself is untouched.
2. **Imports can be the drain the economy lacks.** If an import is paid
   for — to an off-map seller — that money **leaves the realm**: when
   players supply, money stays and circulates; when the town imports, it
   leaves. **Whether imports cost money is tunable**, not decided (an
   import price of zero is free imports, and nothing else changes).
3. **It is visible.** By the measurement doctrine the Gazette prints
   *"the infirmary imported 40 blocks this week"* — import share is
   something players can see and compete to displace.

## The levers — per commodity, per town

| lever | what it does | owned by |
|---|---|---|
| **import price** | the ceiling; how much leaves per imported unit | the realm's content |
| **import tariff** | makes imports dearer, so local supply is worth more | the polity |
| **local-buy preference** | how much an institution buys from players before importing at the same price | the polity / the institution |
| **institutional budget** | the appropriation — how much public money exists | the polity (finance office) |
| **the bid formula** | how fast a dealer's bid falls as its stock fills | the realm's content |

Every lever is a row or a setting scoped to a commodity and a locality,
so one sector in one town can be tuned without touching the zorkmid. *Game
economies are easier to keep than real ones because every dial is
ours* — the central bank, the customs house and the statistics bureau.

## Markets you can see — Offworld-style, but honest

- Each dealer records a **daily series per commodity**: bid, ask, stock,
  days of stock left, volume, imports displaced.
- **The Gazette prints it** (it already prints a price index).
- **Prices differ between towns**, so moving goods from a cheap dealer
  to a dear one *is* the haulage arbitrage — logistics pays for itself.
- There is **no global oracle**: each price comes from one book.

## ⭐⭐ The labor market — real work, from two directions

**Captured 2026-10-18.** Not Dave's Bar: *what real work do we need
done, that we can pay players for?* Two directions, and one mechanism
under both.

### Direction 1 — work that exists because something is genuinely scarce

Goods clone, so a goods market has no scarcity unless we impose it (and
we impose it only on money). What is genuinely scarce is what only a
person can supply, or what the engine should not:

| scarcity | the work | who pays |
|---|---|---|
| **movement** — goods are never teleported | hauling: anything that must cross real ground | the shipper or the gig poster |
| **speed / response time** | perishables — ice, fresh fish, blood | the buyer, **by what arrives** (below) |
| **engine compute** | the haul an NPC carter would otherwise run brains and engagements for | the same; the carter's cost is the ceiling |
| **human attention and presence** | watches (lookout, fire watch — `watch` is already a gig template), guiding newcomers, hosting | institutions, businesses |
| **human performance** | music, storytelling, a game master's evening — what an NPC can only fake | tips, venues |
| **judgment** | appraising unique goods, arbitration, juries — questions with no derivable answer | the parties, the polity |
| **information** | prospecting, surveying, charting, scouting a route | institutions, prospectors |
| **content** | building the world | standing, and commissions (below) |

- ⭐⭐ **Speed pays itself if goods are paid for by what arrives.** Ice is
  bought by the block's **remaining mass at delivery**, so whoever walks
  it in fastest delivers more ice and is paid more — a player can cut a
  block and carry it to town as fast as they can type. No speed bonus to
  tune; the melt does it. The same holds for anything that spoils.
- ⭐ **The NPC carter is haulage's backstop, as imports are for goods.**
  It already exists — it takes an unclaimed gig after
  `haulage.gigWindowGameHours` (6) at the reservation wage
  (`haulage.npcRatePerKgMinor`, `npcMinimumMinor`), and that rate is the
  ceiling. It also **costs compute** — brains, engagements, ticks — so
  every haul a player takes is a brain the engine did not run. Players
  win on speed and on judgment (route, weather, risk): the honest form
  of *players have an advantage*.

### Direction 2 — narrative work (the snipe hunt)

EotL's snipe quest — a princess posts a reward for capturing a snipe,
there is a story and a questline, and at the end she pays — is **not a
separate mechanism. It is a gig with a story wrapped around it**: the
escrow, the condition (*a snipe is in the princess's menagerie*) and the
payout are the contract board; the story is authored dialogue, scenes
and steps ([quest-modeling-slate](../world/quest-modeling-slate.md)).

- ⭐⭐ **Decided: quest givers draw on institutional budgets.** The
  princess's purse must be real money: she is Cast of an institution
  (the royal household), so her rewards come from **that household's
  budget** — an appropriation like the infirmary's ice money. A quest
  giver with an empty purse cannot post a quest, which is honest, and
  it hands **the polity a lever over how much questing the realm can
  afford**.
- **Players can post quests too** — an escrowed gig with a story
  attached, funded by the author: *players are the game developers* in
  its smallest form.

### The funding model — three purses, never a mint

1. **Public** — the treasury, through budgets the polity sets: the
   infirmary's ice, street lamps, the royal household's quests, watches,
   charting.
2. **Private** — businesses, out of customer revenue: supply gigs,
   piecework, dealer bids.
3. **Personal** — players: shipping fees, patronage, tips, player-posted
   quests.

Every payout to a player comes out of one of the three, with a reason in
the fiction.

### Content — standing by default, zorkmids only by commission

Content does not trade like a commodity, and it is the scarcity this
game lives or dies on.

- ⭐⭐ **Decided: content pays in standing by default** — the **Make**
  chamber (*"You built it"*), earned by contribution
  ([contribution-slate](../platform/contribution-slate.md)).
- **Zorkmids only through commissions** — an institution posts *"the
  town needs a cooper's shop"*, escrowed from a budget and paid **on
  acceptance**. ⚠ That is governance (lens 7): who judges acceptance,
  the criterion, the appeal and the entrenchment tier — its own
  conversation, alongside
  [content-generation-slate](../platform/content-generation-slate.md).

## ⭐⭐ Luxury — not a system; rarity is content's, and the tools are the author's (2026-10-19)

Worked in the gap walk with the owner; it answers open question 5's
*"who wants luxury"* and leaves its labor-pool half open.

**Value is only what someone pays.** *"You can't really impose value on an
object in our engine — set_value('20 zorkmids') has no meaning if people
sell it on auction for more or less than that."* No luxury flag, no list
price.

**Rarity comes from content.** *"If our narratives are based on the common
experience then luxuries show up rarely in our content, which they should
because they really are rare … fewer luxury goods in the content gives them
some intrinsic value."* A realm whose content is mostly about the rich has
cheap luxuries, as a real place awash in them does; in a balanced realm it
balances along content lines.

**Access is the test** — an inaccessible luxury is worth zero or infinity,
which is the same thing. Luxuries leave rich households the ways they really
do, and most of the routes are modeled or slated:

| route | what carries it |
|---|---|
| death | the estate — dormant, escheated, reclaimed ([credit.md](../../subsystems/credit.md)); the estate sale ([auction-slate](./auction-slate.md)) |
| debt | default and the distress sale |
| crime | chattel is traceable — *"robbery's problem is disposal, not the taking"* ([settlement-model](../../settlement-model.md) § 9); the fence |
| gift and story | a bespoke narrative, paid from a real purse |

**⛔ No rule decides what happens next — the author does.** A first draft
proposed that an authored luxury never restocks and that a robbed NPC is
re-described without it ("now he drives a Honda"). The owner rejected it as
an imposition on lens 2: *"what if as a content author I want that NPC to
always have a nice car … if your content mandates you always have a nice car
then your content also needs to explain why no one steals it … give this guy
a lojack and problem solved — it just needed a content pass."* So:

- **Restocking or one-off is the author's dial** — both already authorable.
  A restocking luxury is simply not rare in that realm.
- **The world supplies tools, in fiction**, for an author who wants it to
  stay his: ⭐ **the tracker** (chattel is traceable and `locate`/`scry`
  ship — a device that lets the owner find his own car is rows on shipped
  mechanics) · insurance ([insurance-slate](./insurance-slate.md)) · a hired
  guard · a locked garage · a purse deep enough to buy another.
- **Consequences stay honest** — a stolen car is traceable, so recovery and
  disposal are both stories.

**Still open — the labor pool (question 5b).** A luxury somebody *makes*
stays scarce only if NPC hands are a finite pool: a locality's hireable
people, bid up past the pool, with a reservation wage from the cost of
living — so wages follow bread and hour-heavy goods follow wages.

## How a new player earns — concretely

1. **Public-works gigs** — the town's budget buying oil, ice, firewood,
   repairs, pest control; immediate, escrowed, growing with the player
   count.
2. **Supply gigs** — businesses restocking (the `restocks` brain), with
   the price-at-delivery fix.
3. **Dealer bids** — gather a commodity and sell **on delivery**. This
   is what makes the activities players already enjoy — gathering,
   hauling, hunting, exploring — pay like a game rather than a job:
   *go fishing, sell fish, have coin in hand.* Consign-and-wait is what
   feels like a job.
4. **Piecework seats** — bartending and the like, paid per unit of work.

Wage employment, autonomous hiring (credit's missing `hires` brain) and a
house's first wage come later, on revenue this creates.

## Lens pass

1. **Pedagogy** ⭐ — import substitution, a ceiling price, a spread that
   pays for storage, seasonal arbitrage and a public budget are real
   economics a player learns by doing.
2. **Creative expression** — a dealer is rows; a second dealer is
   somebody else's commodity on the same mechanism.
3. **Immersion / participation** — imports are the honest fiction of the
   clone backstop; the town has a dealer-shaped hole a player can fill.
4. **Values** — every coin paid to a player has a reason; nothing is
   minted for activity; the Gazette shows what is imported.
5. **Continuity** — none special.
6. **Economy** ⭐ — produces money flow to players from public budgets
   and circulation; consumes goods institutions need; the payer is the
   treasury (via the polity) or a dealer's customers; the demand was
   there first — the infirmary needs ice whether or not anyone sells it.
7. **Governance** — budgets, tariffs and local-buy preference are policy,
   owned by the polity's finance office.

## Non-goals

- **Private NPC consumption as a money flow.**
- **Monster-drop loot**, or any reasonless faucet.
- **Disturbing the ice build.**
- **A global price oracle.**
- **Auctions** — [auction-slate](./auction-slate.md).
- **Deciding what imports cost** — tunable.

## Open questions

1. ~~**Where the dealer lives**~~ — **decided 2026-10-18: nowhere new.**
   Dealing is a **bid on a line** of any counter (see *Dealing* above),
   so it is the shopkeeping trade with one more line property. By
   retail.md's kernel/pack line, **the bid side of the stocking rule is
   kernel substrate** (`lib/retail/Stock.ts`, never instanced) because
   the kernel reads it — the price index, the credit ladder, the
   Gazette's series — and a kernel module may never import a pack;
   `trade-shopkeeping` ships the `sell` verb's affordance on its counter
   twin. No dealer class, archetype or brain.
2. **The first public budget** — which institution and which commodity
   after ice (lamp oil is half-shipped already).
3. **Piecework's first venue** — Dave's Bar, paid per drink served?
4. **Multi-town from the start**, or one locality's series first.
5. **Hours as the source of a luxury's price** (from
   [silk-slate](../trades/silk-slate.md) § 6, 2026-10-18). Labour is commands
   regardless of vocation, so an hour-heavy good is only somewhat dearer.
   Silk's answer is that a PAID hand converts time into money at the
   wage, so scarcity holds iff (a) **status demand** exists for anything
   to be a luxury for, and (b) **NPC hands are a finite labour pool** —
   infinite cheap hands make every hour-heavy good cheap. Both cut across
   every trade, so they are this slate's; silk's labour bench (hours per
   kilo, linen vs wool vs silk) is the instrument that will show whether
   prices follow. ⭐ **(a) answered 2026-10-19** — see *Luxury* above:
   rarity is content's and the tools are the author's; **(b) the labor
   pool stays open.**
