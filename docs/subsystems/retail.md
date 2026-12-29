# Retail — the general store

The first **retailer** business (retail slate S1), and the proving
consumer of the [chattel possession core](./chattel.md). A shop where you
`buy` goods off a bounded, self-restocking shelf (and **own** them, not
just carry them) and `shelf consign` your own goods for another player to buy.
It rides *real* ownership; its consignment loop (custody-vs-ownership) is
what forces the ownership design honest.

Heavy reuse, few new primitives: `Business`/employment
([employment.md](./employment.md)), Attendant + its lease
([attendant.md](./attendant.md)), banking `settle`/`Charge.splits`/tax
([banking.md](./banking.md)), containment, the reset sweep
([residency.md](./residency.md)), and the bar's offer pattern
(generalized). The net-new pieces are the **retail counter**, the
**consignment listing**, and the **shared price-list**.

## ⭐⭐ The priced SERVICE — `Tariff`

A `Menu` prices **recipes** (make me this) and the `Stock` counter prices
**items** (sell me that). Neither can price *something done to what you
already have*, and that is what a repair shop, a clinic and a necropolis
sell.

⚠ **The gap was total.** No shipped priced key resolved to anything but a
recipe or a stock line, so paying for a repair, a treatment or a burial
had **no path at all** — and the one paid service in the whole tree, the
TPA fare, was pack code rather than content. The wreckage a fight leaves
could not become anybody's work.

`/platform/thing/Tariff` = `PricedOfferMixin(Thing)` plus
`services: Record<offerKey, ServiceKind>` over a **closed kernel
vocabulary** — `repair` · `treatment` · `burial` · `transfusion` (the
blood window's product) · `wash` · `bath` · `commission` · `shoeing`. `OrderController` resolves the key and collects;
the DISPATCH is kernel-owned but each **arm delegates to the subsystem
that owns the capability** and inlines nothing: `repair` →
`CraftingApi.repair`, `treatment` → `ConditionApi.treatWorstResolvable`,
`transfusion` → `DonationBankMixin.transfuseInto`, `burial` →
`Postmortem.interIn`. The closed vocabulary is why a venue is rows and not
pack code: a venue that could define its own service kinds would need
pack code, and then a second venue would too. ⭐ **A second clinic is a
`Tariff` row and a `Business` row** — the shipped proof is a repair tariff
at the hearthworks smithy and a second one, at a different price, at the
Rejection smelter (it stood in the provisioning shed until the repair
build — a shed with no fire and nobody whose trade a mend is).

### ⭐ Made to order — the `commission` service

A tariff key of kind `commission` makes a thing to one body's measure, and the
shop keeps it until it is finished and its owner comes. A row states it whole:

```yaml
prices: { boots: 20 }
services: { boots: commission }
serviceWords: { boots: Boots, made to your foot }   # how the slate lists it
commissions:
  boots:
    makes: /trade/tailoring/recipes/leather-boots
    taken: 'takes {whose} foot on a sheet of paper. "Boots to {whose} foot. Come back tomorrow."'
ordersKeptOn: /…/thing/rack                          # a held-goods fixture in the room
```

- **The order** (`Tariff.commissionPlan`): the hand on shift whose seat serves
  the recipe's trade makes it from what the shop has (`CraftingApi.craft`); it
  is cut to the body it is for (`Wearable.cutToBody`: `order boots for <x>`,
  else the customer), paid for, stamped the customer's, and moved to the
  fixture. Nobody on shift, no money, or nothing that could be cut for that
  body is refused **before** anything is made; a payment that falls through
  leaves no piece. One of a kind at a time: the same again before it is ready
  is *"Not yet. Tomorrow."* (`commission-not-ready`).
- **Custody** is `HeldGoods`': a holding with `readyAtS`. Until then nothing
  gives it back, its owner included (`releases`, `Locker.canRemoveContainable`);
  after, there is no expiry. A `Locker` keeps its inside, so the piece and its
  ready time come back from a restart. The title (`chattel`) and the fixture's
  record (`holder_snapshots`) carry the same reset rule, so neither outlives
  the other.
- **Handing over** is the seat's: `/lib/behavior/handsover`, a duty listed on
  `arrival` and as a `candidate` ([behavior.md](./behavior.md)), so whoever is
  at the post does it. When only a player holds the seat, the owner takes it
  with `rack reclaim`.

A second shoemaker, a saddler, a tailor taking orders are rows.
`lint:menu-staff` reads `commissions:` beside a menu's recipes: somebody
rostered must be able to make what the slate offers.

A slate with `serviceWords` reads in those words, in the order it lists them.
A repair may go by the house's own word (`services: { resole: repair }`); its
quote derives from that key's price.

⭐ **Shoeing** is the service for whatever stands on hooves: `shoeings: { <key>: {
hoof: { makes }, cloven-hoof: { makes } } }`. The hand on shift makes a shoe for
each bare hoof, trims them all and sets fast what was loose, one price for the round
(`Tariff.shoeingPlan`, [footing.md](./footing.md) § *Hooves*). It is done to the customer, or to
a beast that is theirs or nobody's; and to no hoof at all unless there is iron for every bare one.

### ⭐⭐ A priced service is performed by a PERSON (repair, 2026-10-17)

Until the repair build the `repair` arm mended as the CUSTOMER — at their
band, with nobody in the shop — and `collect` took the money: a priced
service with no worker in it. Now:

1. **The hand.** `CraftingApi.fulfillingHand(giver, tariff, discipline?)`
   — someone on shift in the room whose seat `fulfills` the work (any,
   when no discipline is named; a Tariff row may name one per service),
   working for the house the Tariff's money goes to (`tariff.house()`:
   the fixture's own operator first, else the room's — so a shared room
   never sends another house's hand), chosen by that house's `call` rule.
   ⛔ Nobody is a refusal in words — `NOBODY_TO_WORK`, *"There's nobody
   here to do the work."* — one sentence for every service, never a free
   service.
2. **The quote, before the money.** The hand looks it over
   (`CraftingApi.diagnose`, read-only — the same ladder the mend runs) and
   names each fault and its price: `Tariff.quoteFor(lines)` prices `{key,
   label, qty}` lines, a repair key the row does not price (`tighten`,
   `reforge`, `refire`) deriving from `repair` (×¼, ×2, ×1, grain), any
   other unpriced key staying unpriced (null — never derived). A fault the
   hand cannot mend here is said with its cure and not priced; a hand who
   can only make a part serviceable says so.
3. **Can you pay?** `PricedOfferMixin.canSettle(amount)` (`BankingApi
   .canSettle` — credential balance, else coin in hand) BEFORE the work: a
   mend nobody can pay for is refused, not done on the house.
4. **Yes or no.** `context.interactive.promptConfirm` (`prompt-confirm` on
   the wire); no interactive — a scripted caller — answers no.
5. **The mend is the hand's**: `CraftingApi.repair({item, hand})` — their
   reach, heat and bands; their name on the `MendRecord`.
6. **One settlement.** Every arm returns `{ok, detail, charge?, hand?}`;
   `doService` settles once — `collectMinor(charge)` for a computed quote,
   else `collect(key)` — and pays a `per-settlement` hand
   (`EmploymentApi.settlePiecework`, one piece) out of the house the fee
   went to; a time-wage hand is paid by the shift and not twice.

`PricedOfferMixin.collect(key, reason)` is the one settlement path for a
SERVICE (`collectMinor(amount, reason)` its computed-charge form), so a
`Menu` and a `Tariff` share it. A SALE (a stock good, a
consignment line, a priced menu recipe) settles through
`EmploymentApi.settleSale(venuePath, amount, taxable, reason, splits?)` —
the single path `buy` and `order` both run (it replaced a hand-rolled copy
in each controller). Income keys on the **Business** account (the same
account shift wages come out of); `ensureOperatorAt` stands the business
up lazily on the first sale; the venue's share-of-flow splits ride every
settle; the leg is chosen inside `settle` (`{ kind: 'any' }` — the
credential when it would clear, else coin, once, before anything posts);
the demo tax is a leg of the sale's own posting, on the taxable slice — one
sale, one transaction id. A sale that does not clear answers `null`
(nothing moved); anything that is not a `Refusal` propagates.
⭐ **No money, no drink** (money-sweep #312): `order` refuses a priced
drink the customer cannot pay for before anything is made, in the
`insufficient-coin` row's words (*"That's ⊙2.00 — you have ⊙1.00."*), and
a settlement that throws pours the drink away.

> ⛔⛔ **FINDING (drilling build, 2026-10-09): the failures are
> indistinguishable to the player, and one of them lies.**
> `settleSale` returns `null` for at least three different reasons — no
> venue path, no business operator, no operating account — and **all of
> them reach the buyer as `insufficient-funds`.** So a shop that *cannot
> trade* tells the customer their wallet is empty, which is the one
> explanation that sends them to fix the wrong thing.
>
> ⭐ The drilling drive supplies what the taps build could not: **a
> working comparison.** Six goods buy cleanly at the Terminus general
> store in the apiculture drive, so `settleSale` itself is sound and the
> defect is specific to Rejection's `provisioning-business`. A
> hypothesis worth chasing first: `operatingAccountOfImpl` takes an
> `openingAdvance` only when the account has no entries, and a sale
> remits the demo sales tax OUT of the shop — so **a cold shop at zero
> may be unable to remit the tax on its first sale**, which would make
> *the first sale a venue ever makes* the one that always fails. A
> bootstrap deadlock, invisible to any venue that has traded once. (Since
> the money sweep the tax is a leg of the sale's own posting, not a second
> posting out of the shop, so this hypothesis no longer applies as stated.)
>
> ⭐ **Partly answered (water supply, 2026-11-05):** the refusal now says
> WHICH side failed — `refusedBroke` asks `BankingApi.canSettle`: the
> buyer could pay → *the counter can't take payment*; the buyer could not
> pay one coin → *you have nothing to pay with* (`bank open`); otherwise
> *you can't cover it*. The cold-shop deadlock above is still unverified.
>
> ⚠ Reported, not fixed: it is this subsystem's, not a trade's. The live
> evidence is the checkpoint
> `packages/wire/tests/drilling.dirty.wire.test.ts` § *the valley's own
> till cannot take money* — which asserts the DEFECT, so it will start
> failing when somebody fixes this, and that is the intended alarm.

> ⭐⭐ **`Tariff.labourIndexed` — care priced by the labour it restores**
> (recovery build, D13). When authored true, a `treatment` service's
> `priceFor` bends by `1 + LABOUR_INDEX × (wage / REFERENCE_WAGE) ×
> shortfall`, read off the ACTING CUSTOMER (both the wage and the harm
> shortfall `1 − Vitals.minCapacityScalar`), so `menu` quotes *your* price
> and the clinic-near-the-mine emerges from who walks in. An unemployed or
> unhurt body pays the base; the humane floor needs no code, because an
> unpaid body still recovers at the free convalescence floor. `labourIndexFor(body)`
> is the unit-tested multiplier; `priceFor` composes it.

### ⚠⚠ The customer is the one who asks

`BankingLogic.settle` derives the payer from **execution context** and
takes no payer parameter. So a service is *bought* (`order treatment`)
rather than billed to a bystander mid-`treat`. That is a real constraint
and the right one: letting one player initiate a debit against another is
a consent question far larger than a priced clinic.

⭐ It is also why **`revive` is not in the vocabulary.** A paid revival
was the obvious third service and it is unbuildable as an `order`:
`requiresEmbodied` names *buy* among the embodied acts a shade loses —
*"Death costs embodied agency and the price of coming back; it never
costs a seat as a person."* A shade cannot purchase anything. The two
routes out — a third-party payer, or an option on `passage` — are both
real design, and neither is decided in passing. → mortal-vessel-slate
(§ *Absorbed from mortality-slate — The re-embodiment service*).

## The shared price-list (`PricedOfferMixin`)

Extracted from the bar's `Menu` so the bar and the store share one offer
model (bar parity a hard constraint — the bar's tests are the gate).
`PricedOfferMixin` (`lib/commerce/PricedOffer.ts`) owns **only** the price
map (`prices: Record<offerKey, minorUnits>` + `priceFor` / `setPrice` /
`pricedKeys`) — Law 1: worth lives on the *offer*, never on the good. What
an offer key *means* stays the consumer's concern (a recipe id for the
bar's `Menu`, an item template path for the store's `Stock`).

`fare()` is what a board sells that a person could eat or drink: a counter's
food, one of each line, and a menu's priced dishes (a work board's unpriced
lines and a flight are none). An NPC deciding on supper asks it
([behavior.md](./behavior.md)); a reader of the menu is `offerings`, which marks
each recipe known-of.

## ⭐⭐ The kernel/pack line

> **The kernel provides businesses, corporations, money, an economy. A
> content pack provides a TRADE — and selling over a counter is a trade.**

So the class a row names ships in `trade-shopkeeping`
(`/trade/shopkeeping/thing/Stock`, `…/ConsignmentShelf`), and the
cloakroom in `trade-hospitality` (`/trade/hospitality/thing/CheckRack`).

⚠ **The counter's MECHANISM stays kernel substrate** —
`lib/retail/Stock.ts`, never instanced — because the kernel reads it: the
price index, the credit ladder's rung 0 (`termsPriceFor`), the wage
engine's par read and four controllers all narrow on the base, and a
kernel module may never import a pack. The pack ships the instanceable
twin, which adds only the affordance statics. That is this repo's own
*split it* rule (`CLAUDE.md § Instanceable lives in platform/…`) applied
across the pack boundary.

⭐ **`lint:counters` holds the line at four**, each named in the script
with its reason: `AttendancePoint` (the generic queue — attendance is
substrate; a bank counter, a ticket window and a clinic desk all attend),
`Menu` and `Tariff` (the consumer's `order` surface over a kernel-owned
closed vocabulary), and `BankCounter`, the one to-do — trade-banking is
deferred with a stated reason (credit-slate Parts 6/7). A fifth fails the
build with *a counter is a vocation's instrument; it ships in
`/trade/<x>`*.

⭐ And a store in a **new locality is rows only**: the pack ships a `shop`
archetype (counter · shelf · light · keeper) whose defaults
`Archetype.materialize()` clones, proved by
`trade-shopkeeping/src/__tests__/shop-archetype.test.ts`.

## The counter (`Stock`)

`lib/retail/Stock.ts` (the mechanism; the instanceable twin is
`/trade/shopkeeping/thing/Stock`) — one fixture that is the whole counter: a `Vessel`
(container, holds the shelf goods) that composes `PricedOfferMixin`
(prices), `AttendantMixin` (the storefront lease — instant for the
newcomer path, a closed counter refuses), and `ResettableMixin` (topped to
par on the reset sweep). The `BankCounter` precedent (a Vessel that
composes its capability). ⚠ A counter authors **no queue order**: the
`discipline: scrum` line 41 counters carried was read by nothing and was
deleted with its field in the idea-rows build (attendant.md); the queue is
FIFO and presence-held.

- **`stockLines`** — authored `{ itemTemplatePath, par, brandKey?, from?,
  pricing?, buys? }`; the offer key is the item template path.
- **A line in sizes** (`sizes: ['1', … '5']`, `cutFor:` species paths) —
  clothes and shoes ([embodiment.md](./embodiment.md) § *Sizes, shoes and
  socks*). `par` is of each size of each people, each piece cut to its size
  as the sweep mints it; the slate says the run (`canvas-shoes (1–5) (3)`);
  one price for every size. `buy <thing>` takes the in-stock size nearest the
  buyer's own body among those cut for their people, and names it;
  `--size` asks for one. Refusals are rows: `no-such-size`,
  `sold-out-in-size`, `nothing-cut-for-you`. A sized line is an import (no
  `from:`). A seller of one-of-a-kind goods refuses a size as it refuses a
  count (`ForSale.singleRefusal`).
- ⭐ **The shelf is always instances; a line says where it is REFILLED
  from — exactly one source, `from:`** (storage-and-ice review). Absent: an
  **import**, cloned from nothing at the sweep. `{ supplier: <business> }`:
  **bought**, by the keeper's `stocks` beat, on terms. `{ store: <store> }`:
  **brought up** from a store (`lib/storage`) on the house's own claim, at
  the sweep and to order. `setStockLines` refuses a line naming two sources
  (and the retired `supplier:` / `source:` keys); `Stock.sourceOf` is the
  one place the shape is decoded. ⚠ The source is per LINE, never per
  counter class: one general store may carry imported, supplied and
  store-fed lines on the same counter, and a second venue is rows.
- **`reset()`** (the `ResettableMixin` hook) tops each import line back to
  par by cloning fresh goods from `itemTemplatePath` — **items, never
  money** (Law 2) — skips a supplied line, and brings a store-fed line up.
  `resetsWhilePresent() → true` (restock while browsed is fine).
- **One matcher** — `Stock.lineForWord(word)` is how a typed word names a
  line (the template leaf, or one word of it: `block` for `ice-block`);
  `buy`'s sold-out refusal and the bring-up both ask it.
- **Self-stocks on standup**: `onCreate` calls `reset()`, so the same
  one mechanism handles boot-stock and ongoing topup. ⚠ Not a counter whose
  own record stands: the record lays its goods down, and stocking as well gave
  it a second shelf at every restart (sweep-2 D184).
- **One counter is both** (libations): `Stock` composes
  `ConsignmentShelfMixin` (+ `PersistableMixin`), so a counter with
  **no `stockLines`** (an empty list makes `reset()` a no-op) is a pure
  consignment shelf — the cash-and-carry. `buy` resolves either; a listed
  good on a Stock counter routes to the listing path.

The ownable staples **must be discrete `Thing`s, never `Stackable`** —
chattel stamps a discrete instance, so a fungible stack would fall through
the buy/consign loops (a CI-adjacent content-integrity lint enforces this
on the seeds).

## ⭐⭐ The offer protocol — `ForSaleMixin` (harbors review, 2026-11)

`buy` speaks **one** protocol: `lib/retail/ForSale.ts`, a thing that has
something for sale. The view binds `reachable:[mixin.ForSaleMixin]`
(`requires: [ForSaleMixin]` — *"{} has nothing for sale"*); the controller
asks the bound thing `sellerFor(word)` (this one if it `offers(word)`,
else another `ForSale` standing here that does — a market square's stalls
each answer for their own; a seller the player NAMED is held to), hands
that seller the whole `sell({buyer, word, ask})`, and says what comes
back — `{ok, self, peers}` or `{ok: false, line, note}`. **Every refusal
is the seller's and is returned before any money moves**; the controller
holds no branch per seller and narrows by nothing but the mixin.
`purchaserOf(buyer, receipt)` (the wallet's business, else the buyer) is
the one shared rule. `ask` is the buyer's prompt, `null` for a script.
⭐ A settled sale is then **handed over** with plain
`ContainmentApi.move(good, buyer)` — the money first, the good after
(owner, 2026-11-15): a buyer with nowhere to carry it has it set down at
their feet with the routing's line. The size-and-carrying build's
goods-first refusal (*"the loaf stays on the shelf until you have a free
hand"*) is retired with `directMove` ([carrying.md](./carrying.md)).

⭐ It was extracted from what the counter already answered
(`counterFor`/`resolveBuy`/`bringUpFor`/`carriesLine`/`priceFor` — the
sequence that lived in `BuyController`), and it exists because the
harbors build had grown a THIRD and fourth product on `Stock` — ships
minted to order and boats let by the day — behind `minted:`/`rates:`
fields on a shop counter. The user's review: a counter sells goods; a
ship is title; a hire is a let. Each is now its own implementer (or its
own book, for the let — `HireBook` and `rent`, which is not a sale).
⭐ The let has ONE record, the boat's own hire (`HirableMixin.hireTo`,
naming the book that let her): `HireBook` keeps only its authored `rates`,
persists nothing, and reads which boats are out — and overdue — off the
standing boats of the kinds it lets whose hire names it (harbors review
2).

| implementer | offers | the sale |
|---|---|---|
| `ConsignmentShelfMixin` | a good it holds a live listing for | the consignor's ask, the remainder split to them, title **transferred**; a `termsAskFor` hook lets a counter price a terms listing itself |
| `Stock` (composes the shelf) | a line it carries (even bare), a priced good its house keeps lying in its room, or a consigned good | the closed sign first; a shelf good (brought up to order from a store), settled in full and **stamped**; else a listing as above; else ⭐ **a good sold where it lies** — priced on the counter with NO line (`prices` only), lying loose in the counter's room, the house's (stamped to its business or to nobody), not out on hire: settled, title **transferred**, nothing moved (a boat's bow line stays in her), custody re-read in place; else *sold out* (a line, or *there is no rowboat of the house's lying here*) / *isn't for sale here* |
| `HullBook` (`/system/transport/thing/HullBook`, the yard) | a hull it lists, by kind or slot — sold out or not | **title** off a finite, authored list (`hulls: [{slot, kind, priceMinor}]`, the farmstead pattern): the closed sign; the first hull still on the stocks (*"the yard has no hull on the stocks"*); the register over the yard; her name asked (refused while the register has it); the slot claimed synchronously, then the money (given back if it does not come); her identity minted `<kind>/<serial>`, `Ship.commission` at the book's `quay:`; the sale kept in the book's own record — no restock |

⚠ Worth stays on the offer (Law 1) and every sale settles through
`EmploymentApi.settleSale` to a venue its house operates. ⛔ It is not a
price list — `PricedOfferMixin` is the map a menu, a tariff and a counter
share; `ForSale` is the act. `lint:counters` is unmoved: an implementer
outside the kernel's `platform/**` (a pack's book) is not a counter class.

**Sold where it lies, and title only.** The sale where a good lies
transfers its title (the good's own `transferChattel`) and moves nothing;
the place it lies in keeps it, whoever holds title ([chattel.md](./chattel.md)
§ Title is a claim, never storage). Such a landing is
**kept** — `platform/place/PersistentShore` (`Persistable(Shore)`):
it lays its `props:` down once and its record is authoritative after, so
the boat sold does not come back at the next restart (⚠ never a quay a
ship makes fast at; her lines re-tie from her own record). The yard's
`HullBook` sells a ship's TITLE: the ship, her register and her company
are [ship.md](./ship.md)'s, the harbor that keeps the yard
[harbor.md](./harbor.md)'s.

**The let — `rent`** (`platform/cmd/retail/rent.yaml`,
`RentController`): `rent <boat> for <n> days` at a `HireBook`
(`platform/thing/HireBook`, a fixture; its house lists it in
`operatingLocations`, so the day's money settles there). It lets only a
boat of the house's lying in the book's room, refuses while the house is
closed, takes `n ×` the book's `rates` for her kind up front, and puts
her in the hirer's CUSTODY — her title stays the house's
(`HirableMixin.hireTo`; ⛔ not on `Good`, a class composes it when its
kind is let). The decision is the boat's (`HirableMixin.hireOut(who,
days, book)`, money-sweep W4): she is claimed for the hirer before the
money moves and released if it does not, so two `rent`s of one boat take
one fare (*is out on hire already*); `RentController` only says what
happened. The hire ends when she is put down on the landing she was
let from (`endHire`, from her own `onMoved`; there is no return verb).
Overdue is a fact on the book's page, never a penalty.

## ⭐ A counter may sell to the trade only (eternal-city, 2026-12)

`ConsignmentShelfMixin.tradeOnly` (authorable, default `false`) is a shop rule on the counter's ROW — Market Street's four
state shops set it; every other counter leaves it off. "Trade" is the
wallet's account: `ForSaleMixin.payingHouse(buyer)` reads the buyer's
active credential's account owner and answers the live **Business** it
belongs to (never the buyer), the pre-settle twin of `purchaserOf` (which
reads the same owner off a receipt). Every `sell` asks
(`tradeRefusal`) after the closed check and before anything resolves or
settles:

- no paying house → the row's own `skin.tradeOnly` line (*The register stays
  silent. A card in its window reads: TRADE ONLY.*) as a `SaleOutcome`
  refusal; **no money moves**;
- a house → served, settled by `settleHere`, which on a trade-only counter
  refuses the shipped cash fallback (`quoteSettle(...).by` must be
  `credential`), so a house account that cannot cover it gets the shipped
  broke line, never a sale in coin;
- `skin.sale` (*The register rings.*) is prepended to the buyer's sale line
  when the row writes one.

⭐ A trade-only shop that sells a person one thing has a second counter for it: the grocer's rail by the door, with the
waterskins on it, an ordinary `Stock` of the same house (food-and-drink W18).

A row with `tradeOnly: true` and no `skin.tradeOnly` is a `ContentError`
(`requireTradeLine`, asked at `Stock.onCreate` and at every sale) — never a
silent default. The carter buys at these counters on his carrier's account
(`wallet use house`), which is why a trade-only counter still restocks the
bar ([logistics.md](./logistics.md)). The bar's own `order` (the `Menu`
path) is untouched.

## The buy loop (`buy <thing>`, stamps ownership)

`BuyController` (`platform/idea/cmd/retail/`, the `retail` command
category) hands the sale to the seller (above). At a counter it resolves
the good off the present `Stock` **or** a consignment listing on the
`ConsignmentShelf`, settles a presented `Charge` (card, else coin — chosen inside `settle`), hands the
good over, and transfers ownership:

- **stock good** — settle the full price to the store's Business account,
  its demo sales tax a leg of the same posting, and **stamp** the buyer
  (`item.stampChattel` — a fresh, author-owned shelf good changes hands).
- **consignment listing** — settle the ask, **split** the remainder to the
  consignor's primary account (the store keeps the commission, its taxable
  revenue), and **transfer** the owner-stamp to the buyer.

A store hands **nothing** over unless payment clears. ⭐ **The good is
claimed before the money moves** (money-sweep D3): `Stock` and
`ConsignmentShelf` reserve the piece (or the listing) synchronously,
settle, then commit the hand-over — or release it on a refusal — and
re-read the listing under the claim. Two `buy`s of the last one make one
sale; the other is refused `sold-just-now` (*"Someone else just bought the
last one."*). ⚠ A consigned word with two listings, one claimed, still
answers `sold-just-now` rather than selling the other. The store account is the **Business** account
(income + wages on one P&L), ensured lazily off `operatingLocations` via
`EmploymentApi.ensureOperatorAt`, inside the shared
`EmploymentApi.settleSale`.

⭐ **A bare shelf is SOLD OUT, not "isn't for sale here"** (the fishing
build's live browser drive, 2026-09-22). `resolveBuy` only sees what is
physically on the shelf, so a carried-but-empty line used to be refused
as *"float-rod" isn't for sale here* — while the counter's own
`getLong()` still listed it ("On the shelves: float-rod (11), keepnet
(6)"). `Stock.carriesLine(keyword)` answers *does a stock LINE carry
this word*, matched against the template **leaf** — which is exactly
what that description prints — and the counter refuses a carried
line with reason `sold-out` and prose that says so. ⚠ The match is the
leaf only: a player who types a keyword the shelf list does not print
(`cane` for `…/thing/rod`) still falls through to `not-on-shelf`. Every
`par: 1` line hits this the moment somebody buys the last one.

⭐ **And `resolveBuy` answers to the same leaf** (`Stock.resolveBuy`,
keywords first, the leaf the fallback — matched as `carriesLine` matches
it). Before the rubber build's browser drive (2026-10-18), `buy
rubber-boots` — the word the shelf list prints, `rubber-boots (11)` — was
refused as *the shelf is bare … none of it today* while a pair sat on the
counter.

⭐ **A bought good is kept by whoever carries it** (fishing B7, 2026-09: a
bought rod vanished at the next restart): `buy` stamps the title (a sale is
a title act) BEFORE handing over, and the good is then in the buyer's
hands, so in the buyer's own record (since 2026-11-24 a player's record is
what they carry; the estate that used to place it is retired). ⚠ `buy`
sells ONE piece off a stocked heap at the piece price, and a counter must
be one of its house's `operatingLocations` (`lint:shopfronts`). The fish stall (`market/thing/fish-stall.yaml`) is a second
consignment counter with no lines of its own — self-service, capacity 40.

### ⭐⭐ Trade only, a count, a counter's own voice (alpha-places, 2026-12)

Three rules the counter keeps, all inside `Stock.sell` (P11 — the counter
decides; `BuyController` passes the count and prints what comes back):

- **`tradeOnly: true`** (D13) — a trade counter; the rule as it ships is
  [§ A counter may sell to the trade only](#-a-counter-may-sell-to-the-trade-only-eternal-city-2026-12)
  (the wallet's paying house, refused before anything resolves or settles).
- **`buy <good> [<count>]`** (D14) — `SaleRequest.count`, default 1, an
  optional `count` argument after `thing` in `buy.yaml`. A positional number
  reaches the controller as its raw word, so the controller reads it: a
  whole number is the count; any other second word is the binder's own quote
  hint (`buy dog loaf` → *quote a name with a space in it: buy "dog loaf"*),
  exactly as before the argument existed. The shelf prices `count` pieces,
  **settles once**, takes them off the heap and hands them over. A shelf
  holding fewer sells what it holds, charges for that many, and adds the
  `short-shelf` row — *You buy 4 bottles of gin for ⊙40 (charged to Dave's
  Bar). That was all there was.* A seller of one-of-a-kind goods — a
  consigned listing, a good sold where it lies, the hull book — answers a
  count over one with `ForSale.singleRefusal` (the `count-not-taken` row),
  never one sold and nothing said. The `stocks` brain still buys one at a
  time (it passes no count).
- **The voice** (D15, one vocabulary with eternal-city D3) — the counter's
  `skin` (`AttendantMixin`): `sale`, said before the outcome (the shelf's
  `bought` leads with it), and `served`, said after it on the same line;
  `tradeOnly` is a trade-only counter's refusal. An unset key says nothing;
  a refusal is never voiced but by `tradeOnly`. The bank verbs say `sale`
  and `served` around their own line
  (`BankControllerBase.voiced`), so a branch of machines reads *Hello,
  neighbor.* / *You deposit ⊙20. There you go, neighbor.* — `BankCounter`
  composes `AttendantMixin` for it (its row states `staffingPolicy` and
  `skin`).

⭐ **The sale line is the requirements' words**: *You buy 2 sacks of flour
for ⊙10 (charged to Dave's Bar).* — the whole price, and the house only
when the purchase was for one (`ConsignmentShelf.bought`). It replaced
*You buy a sack of flour for Dave's Bar. (⊙5, goodkin)*; the card
network's corpo key is no longer said at the counter.

⭐ **`tip` names the jar it found** (D16): *You drop ⊙5 into the Post's tips
box.* — the jar's own name (`Mml.thing(jar)`), where it said *the tip jar*
for every jar.

## Consignment — custody-vs-ownership (`shelf consign` / `shelf reclaim`)

> ⭐ **The shelf and the rack are books, so their transactions are their
> nouns' subcommands** (controllers-are-io W7, D9): `shelf consign` /
> `shelf reclaim` and `rack check` / `rack reclaim`, each stanza binding
> its own book (`shelf` → `ConsignmentShelfMixin`, `rack` →
> `HeldGoodsMixin`), the four controllers over `HeldGoodsControllerBase`.
> The flat `consign`, `reclaim` (and `unconsign`) and `check` are gone.
> ⚠ Fixed in passing: the flat `reclaim` required a consignment shelf, so
> a checked weapon could not be reclaimed through the view at all.

The store's brokerage layer over real ownership. With the stamp,
consignment needs no bespoke ownership pointer:

- **`shelf consign <thing> --ask <coin>`** (zorkmids to the hundredth — `--ask 2.5` lists at
  2.5, standing W11) moves **custody** to the shop's
  `ConsignmentShelf` while your **owner-stamp stays put**. A
  `ConsignmentListing` (`{ listingId, itemChattelId, consignorKey,
  askMinor }`) is a brokerage record — ask price + payout target — **not**
  an ownership pointer; "whose is it" is always `item.chattelOwner()`.
  Gates: you must own it (`ownerOf`, not custody); it must be discrete (a
  glob is refused); you must hold a bank account (the payout target —
  nudge to Goodkin otherwise); and you must be under the **per-consignor
  listing cap** (`retail.consignment.listingCap` — the shared-shelf
  anti-grief guard, the withdrawal-quota sibling; the platform ships
  **24**, a case per consigning outfit on a distributor's counter — and
  the `consigns` brain reads its outfit's headroom under it, so an NPC
  hand never runs at an `over-cap` decline). An unstamped
  author-owned good is stamped to you on consign (establish-on-consign).
- **A sale** splits the ask (commission → store, remainder → the
  consignor's **primary bank account** via `Charge.splits`), transfers
  custody **and** the owner-stamp to the buyer, and clears the listing.
  The store **fronts no coin** (a real buyer's coin funds both legs);
  conservation holds (`reconcile().balanced`). The consignor need not be
  online — payout rides `primaryAccountIdOf`, a pure DB read.
  `commission = ask × retail.consignment.commissionRate`.
- **`shelf reclaim <thing>`** returns custody of an unsold listing — **no
  chattel op** (ownership never left you). It authorizes on
  `item.chattelOwner()`, not on possessing any ticket — so a non-owner
  reclaiming someone else's goods is refused (custody without title is
  theft).

### The custody base — `HeldGoodsMixin` (consignment ⊃ coat check)

The custody half of consignment is factored out as **`HeldGoodsMixin`**
(the shared base): move a good into a fixture's custody (owner-stamp
stays put), know whose it is (`recordHolding`/`holdingFor`/`holdingsOf`/
`countHeld`/`removeHolding`), and hand it back to its owner
(`resolveHeld`; ⭐ `resolveHeldFor(actor, keyword)` for a reclaim — it
names among the goods `actor` may dispose of first, else any held good,
so in a shared locker with four people's notebooks `rack reclaim
notebook` returns YOURS, and a stranger's is still named and refused —
#155, persistence-model). `checkIn(good, holder, { ticket: false })`
holds a good with no ticket, for a holder who is not standing there.
*That is the coat check, whole.* `ConsignmentShelfMixin
extends HeldGoodsMixin` and adds the **sale** layer on top — the ask, the
per-consignor cap, `buy` — so a `ConsignmentListing extends HeldGood`
with an `askMinor`. The `ConsignmentShelf` public surface is unchanged;
the sale controllers don't know the base exists.

⭐ **The locker** (persistence-model N3, 2026-11-24) is the base as a kept
container: `platform/thing/Locker` = `Persistable(HeldGoods(Fixture(
Holder)))` — a rented locker, a coat check, a landlord's storeroom. It
affords `rack check` + `rack reclaim` and takes any held good; what is in
it is as its holders left it after a restart, wherever it stands (in a
plain room it is keyed by its part name — [persistence.md](./persistence.md)
§ Who keeps what). The testbed's hall has a bank of `lockers`; a letting
house's `storeroom:` names the office whose locker takes a former tenant's
goods at lease end ([furnishing.md](./furnishing.md) § Lease end). ⚠ The
reclaim line still says *"back off the rack"* at a locker (wording, open).

**The check rack (`rack check` — the bar-fight build)** composes **only the
base**. `CheckRack` (`trade-hospitality/src/thing/CheckRack.ts` — a
cloakroom is the publican's) `extends Locker` and narrows `accepts` to
arms, affording `rack check` + `rack reclaim` (the `rack` noun), never
`shelf consign`/`buy` — a checked weapon is a plain held good (no ask, no
listing), so there was never a "not-for-sale" flag to add: a coat check
is the base without the marketplace. `rack check <weapon>` (gated on
`CombatApi.isWeapon` — a shield is armor, refused) records a holding and
mints a diegetic `Ticket` (the owner-stamp, not the ticket, is the
reclaim authority — a lost ticket never traps your weapon). `buy` finds
no consignment shelf at a rack, so a checked weapon simply isn't
buyable; `shelf reclaim` and `rack reclaim` are one act over `HeldGoodsShelf`
(`HeldGoodsControllerBase.reclaimFrom`), each binding its own book, so it serves both a store
shelf and a check rack. The lounge's rack rides `FixtureMixin`'s `seatIn`
self-seat into the Warren host (the TPA-terminal precedent), so it stands
on the combat-free lounge side of the door to Dave's Bar.

The `ConsignmentShelf` (`trade-shopkeeping/src/thing/ConsignmentShelf.ts`;
its mixin and surfaces stay in `lib/retail/HeldGoods.ts` (the rack half) and `lib/retail/ConsignmentShelf.ts`) composes
`Persistable`, which is **load-bearing, not incidental**: it captures the
consigned goods + their `_chattelId`s into a durable record, so a consigned
player-owned good survives a relog while in the shop's custody (a transient
shelf would drop it).

✅ **A restart too, since persistence-model (D2, 2026-11-24).** A `props:`
counter like the general store's used to be cloned fresh at every boot
with no persistence key, so it never captured or materialized (found by
the repair drive, 2026-10-17), and `MarketStalls` carried a bespoke
`hydrationSource` workaround. Now a kept container staged as a prop is
established with `restoreOrSeed` under its part-name key
(`<host handle>/<part>`), so every consignment shelf keeps what is on it
wherever it is staged, and two shelves of one row in two shops are two
records. The `MarketStalls` workaround is gone.

## The distributor — the cash-and-carry, and consignment BY a business (libations)

The bar buys from a **distributor**, never from a `props:` line.
The **`distribution` pack** ships the distributor's MECHANISM
(fermentation D10 moved it out of trade-distilling so sibling trades
share no edges): `thing/counter` a `Stock` whose ONE stocked line is the
malt sack (the imported-input faucet) atop the consignment shelf,
`serverPositionKeys: [clerk]`; `idea/business` with `clerk` and `keeper`
(`purchases: true`); `agent/clerk` and `thing/racking`.

⭐ The **ROOM** is the locality's — `/world/terminus/city/counting-houses/cash-and-carry`,
a showroom with a roller door onto the avenue, described in that avenue's
own prose. Trade is mechanism and locality is expression, and the split
is what lets the room sit in a real grid: it plots at `(0,-1,0)` in The
Counting-Houses, one cell south of the block, which is also what makes
that cardinal exit pair legal. Everything
on the counter is **consigned by an authored consignor**: every producer
pack ships an *outfit* — a Business, a `Stock` its floor product stands
in, and a hand NPC running the kernel **`consigns`** brain whose config
names the HOST shelf (`{ stock, shelf, ask: {censusKey: minor},
defaultAsk?, batch? }`). The annex names the host; the distributor names
nobody. The hand holds a `purchases` position, carries the house card,
and each beat `get`s up to `batch` goods, teleports to the counter,
`wallet use house`, `shelf consign <kw> --ask <n>` — as the business
(`ShelfConsignController` accepts an `organization` owner the giver buys for;
the listing's `consignorKey` is the outfit's path, and "each consignor's
account rises on resale" is the shipped split leg). The floor itself
stands at par because the outfit's Stock NAMES its lines (`stockLines`,
made up by `Stock.reset`) — the goods say nothing about where they are
made (the scan sweep's review, 2026-10-15; until then each good's own
`container:` routed the residency spawn sweep's mints there).

The buyer's side is the wallet rule ([employment.md](./employment.md)):
with the house account active, `buy` settles from it and stamps the
chattel to the business (the owner-principal builder widened: an
`OrganizationMixin` Stuff → the `organization` owner arm); with a
personal account it stamps the buyer, exactly as before. The `restocks`
brain is a keeper doing that loop on cadence.

**The stock vessels**: `/platform/thing/Package`
(`Circulating(Sealable(Detailed(GradedReceptacle)))` over `Thing`'s
Chattel — 0.75 L glass, liquid-tight; presets are ROWS: `keg`, `cask`,
`wine-bottle`, `can`, `mixer-bottle`, `sack`, `ice-bag`; distilling's
`SpiritBottle` extends it in code) and `/platform/thing/Crate`
(`Circulating(Staged(Container(Good)))`, open and never
Sealable so the crafting gather walk finds the limes; the fruit are
`Provision` rows its `props:` mints). A floor row authors `censusKey`,
`regionTarget`, `container: <the outfit's Stock>`, `interiorMaterial`,
`gradeBand`, `brand`.

## Content: the store on the new-player path

Authored off the counting-houses avenue block
(`world-seed/content/world/terminus/city/general-store/`), NORTH from the street, on the
arrival→campus path. Its own zone + parcel (terminus-titled), addressed
under the counting-houses Locality. A shop floor `props` the counter,
the consignment shelf, and the cast (Pemby the clerk on the roster, Odell
Marrow the keeper/proprietor). Five **real** discrete staples — each backed
by a shipped system, not a decorative prop: a **torch** + **lantern**
(`ColdLight` = `LightSource` ⊕ `Switchable` — `switch` it on and it
genuinely casts light, off goes dark), a **waterskin** (`Receptacle`, a real
`Bulkable` fluid holder), a **clasp knife** (a real bladed `Weapon` —
wieldable, delivers an edge), and a **ration pack** (a `Thing` of an edible
`trail-ration` food material — `eat` routes its carbs to satiation). Priced a
ladder (2..10) against the 20-zorkmid arrival money. **Independent**
(no corpo — franchising is retail S4).

## Supplier terms, the stocking rule, and the rented stall (economic bootstrap, 2026-09)

> Full treatment: [credit.md](./credit.md).

- **A listing has a BASIS** — `ConsignmentListing.basis: consignment |
  terms` — decided by the counter's authored **`Stock.purchasing`**
  policy, never by the consignor. At a `terms` counter the `--ask` is the
  supplier's PRICE (owed at sale), the shop sets its own ask and keeps the
  margin, and a `buy` posts twice (the sale, then the shop's `terms` leg to
  its supplier). The cash-and-carry says `purchasing: terms`; so does every
  rented stall. `shelf reclaim` admits the house an actor buys for, so a
  supplier's hand takes an unpaid crate back.
- **`from: { supplier }` / `pricing`**: a supplied line is bought by the
  keeper's `stocks` beat and never cloned by `reset()`. `pricing: stocking`
  derives the ask as `base × (1 + e × scarcity)` (`retail.stockingElasticity`),
  where ⭐ **scarcity is asked of the line's source** (`Stock.scarcityOf`):
  a shelf line against its par (`1 − onHand/par`), a store-fed line against
  the HOUSE's days of supply in the store over `retail.stockingHorizonDays`
  (`Store.houseDaysOfSupply`: its claim paid pro rata, its share of the
  loss, its own draws — a depositor taking their goods home is not the
  house selling). `Stock.priceFor` is the override, `basePriceFor` the authored number, `house price <thing>
  <ask>` the keeper's hand on it. A good the shop never priced asks the
  supplier's price × (1 + `retail.termsMargin`).
- **`look` at a counter good says the ask** — `Stock.termsLineFor`,
  appended by a `Chattel` markup augmenter: *held on the farm outfit's
  terms until sold; the shop asks eight zorkmids* / *on consignment for
  Alice at four zorkmids* / *the shop asks two zorkmids*.
- **The per-shelf cap**: `listingCapOverride` on a wholesale shelf (the
  cash-and-carry authors 120; the produce stalls 200) — and the
  `consigns` brain honors the shelf's own cap, as `shelf consign` does.
- **A player shop is a rented stall** — `stall rent` / `stall give-up`
  on the market square (`MarketStalls`, the terminus pack): a counter
  keyed to the **pitch** it stands on, a house re-minted from the
  renter, an account of their own. `Business.getAccountPath()` is the
  identity path.

  ⭐⭐ **The key is the PITCH, not the renter (2026-10-05).** A key is
  relative to the thing that MANAGES it — a holding warren keys its
  rooms `<extent>/<leaf>` off its own durable address — and the square's
  fixture is what manages pitches. So the counter is `(scope = the stall
  seed row, key = <the fixture's row>/<pitch>)`, and **who rents it**
  lives on the house's `appointingAuthority`, where it belongs. The
  fixture keeps the book of lets (`pitches` authored, `lets` runtime),
  allocates lowest-free, and `stall rent` refuses a full square before
  any money moves.

  Keying on the renter was wrong three ways: it made the renter's
  identity the counter's substance; it let a square hand out unbounded
  stalls, because nothing counted pitches; and it put the counter in a
  population the `(scope, key)` uniqueness invariant **could not scan at
  all** — the scan's needle was the host's own identity, so for an
  identity-stamped keyed host it read a bucket holding one object and
  passed (see [persistence.md](./persistence.md)).

  ⚠⚠ Two things the re-key forced, both of them the same clobber from
  opposite sides:

  - **The fixture must establish its own record.** A `props:` fixture on
    a non-`Persistable` street is established by nobody —
    `Stock.onCreate` only resets, and `capturesAtShutdown()` is false
    while the persistence key is null — so the book would come up empty
    at every boot and the next renter would be allocated an occupied
    pitch. `MarketStalls.onCreate` materializes its keyless record.
  - **`give-up` DELETES the pitch's record** rather than capturing the
    emptied counter. A pitch-keyed record that outlives its let hands
    the next renter the previous keeper's counter, rent apparently
    already paid. A given-up pitch remembers nothing.

## ⭐ Buy local first — the import backstop (ceramics D28, 2026-10)

A SUPPLIED line may name a dearer fallback:

```yaml
- { itemTemplatePath: /trade/ceramics/thing/plant-pot-small, par: 3,
    from: { supplier: /world/terminus/country/hearts-delight/brickfield/idea/pottery,
            importBackstop: 1.5 } }
```

- **The sweep imports only when local is out.** `reset()` still never
  clones a supplied line — the keeper's `stocks` beat buys it — UNLESS the
  line names an `importBackstop` **and** the supplier's counter holds none
  of the good (`Stock.supplierHolds`: the supplier business is loaded on
  use, its `operatingLocations` walked for a live `Stock`, the line's
  `onHand` asked). Then it clones to par, as an import line does.
- ⭐ **An import is derivably a good nobody here made** — a bare clone
  carries no maker — so `priceFor` asks the base × `importBackstop` while
  every good of the line on the shelf is maker-less, and the base as soon
  as one local piece is up beside them (`backstopFactor`). No flag on the
  good, no second line.
- **The row a supplied line names is the FIRED, finished good.** A bare
  clone of `/trade/ceramics/thing/clay-vessel/jar` is an earthenware jar (the row's
  material); the potter's `shape` restamps the clay, its water and its
  maker onto the same row, so her piece is born green and the import is
  born finished. The firebrick row inherits the commons firebrick's
  refractory body for the same reason.
- `importBackstop` is a supplier line's and a multiple ≥ 1; a store line
  or a smaller figure is refused at the setter. Pinned in
  `lib/retail/__tests__/Stock.backstop.test.ts`.
- ⚠ **"Holds none" is asked of a LOADED counter.** A supplier in a realm
  nobody has visited answers *none* (its counter is not live), so the
  backstop imports — the honest answer to *can I buy one local today*.
  When the supplier's shelf IS live and holds the good, the line waits on
  the keeper's beat, and a keeper with no authored way to the supplier
  never fetches it (the `stocks` caveat): the line stays bare until
  somebody carries (the potter consigns at the Terminus stall).

Shipped lines: the Terminus **potter's stall** (eight pottery lines, the
market's counter), the general store's plant pots and jar, the
chandlery's jar and flask (beside the soft soap and lye, not instead), and
the Rejection store's firebrick (supplier: the Delight brickfield). See
[ceramics.md § The works and their people](./ceramics.md).

## ⭐ The house buys — `sell <thing>` (storage-and-ice review)

The counter's act, `Stock.buyFrom(seller, item)`, returning its refusal in
its own words; `SellController` is dumb. A line says the house buys it —
`buys: true` (an ice company buys a cutter's blocks; a general store does
not take your limes). ⭐ **The bid is derived, never authored**:
`Stock.bidFor` = the ask ÷ (1 + `retail.termsMargin`) — the terms rung's
markup run backwards — so a house that is short both asks and PAYS more,
which is the price a harvester reads. Every gate is asked before money
moves: a line it buys; somebody behind the counter; the good is the
seller's own; a store-fed line's store will take it (its acceptance list —
an icehouse takes `ice` and `sawdust`, a pool KIND or one key); the seller
has an account; the house can pay. Then `BankingApi.payTerms` (the house
paying a supplier: cost of goods on its books), and the good goes where
the line is refilled from — into the store on the house's claim, or onto
the shelf as the house's.

⭐ **The counter says what the house buys before anybody makes the trip**
(a `look` at the counter): the bid; or *"its store is full"* (the store's
`capacityKg`); or *"it is short of money"* — remembered from the last sale
that failed on the house's account and cleared by the next good one,
because a look cannot read a balance. A buying line's store-fed ask is
the counter's own (`bringUpFor` brings a block up **to order** when the
shelf is bare, so an empty store is an empty counter).

⚠ **Many sellers, one counter** is held by the market, not a cap: the bid
falls with the house's days of supply, and its store and its money run
out. Exclusivity of a harvest (who may cut a pond) is a use of the reach
→ [navigable-water-slate](../slates/world/navigable-water-slate.md) § Ice
harvest as a use of the reach.

## Deferred

The NPC buying goods for its own coin (the vendor-trash faucet, behind the
Circulation Reserve — retail S2); cost-plus / supply-demand pricing and the
producer/mine (retail S3); player-owned shops / franchising / the market
arena (retail S4); Branded-independent marks on the goods (cosmetic
follow-up); fungible-goods retail (with the broader glob-ownership
question).

A **coin toll for a service** (a `mill` service kind on `Tariff`): the
grain chain rejected it for the miller — a mill is paid in KIND (the
multure, a tenth of the grist into the toll bin), which is how it pays
for premises with no coin changing hands. If a venue ever wants coin for
a working, the `Tariff` vocabulary is the seam; nothing else needs
inventing.

## Blood-economy build — the `transfusion` service + two houses in one room

`SERVICE_KINDS` grew a fourth kernel-orchestrated service, `transfusion`:
`OrderController.performService` draws a compatible unit off a
`DonationBankMixin` fixture (the blood window) and `receiveBlood`s the
customer (customer = patient, the only shape the payer rule allows). Two
kernel fixes let two houses share one room: (a) `PricedOffer.collect`
resolves the operator **self-first** — the priced fixture's own operating
business before its container — so a blood window's fee attributes to the
window's house, not the practice sharing the ward; (b) `OrderController`
**scans every reachable `Tariff`** when the bound counter does not price
the key, before falling through to the menu. See `blood.md`,
`employment.md`.

## ⭐ A priced service performed by a person — wash and bath (2026-10-17)

The cleanliness build added two service kinds, `wash` and `bath`, on the
seam a priced service is performed by a person: `CraftingApi.fulfillingHand`
(restricted to the tariff's own house, and to `Tariff.serviceDisciplines`
when the row names one), `Tariff.quoteFor`, `PricedOffer.canSettle` before
the act, one collector, and piece-rate pay by the seat's basis. A ruined
wash is paid back by the house's posted `cover` through
`BankingApi.indemnify` — never to one of the house's own seats. `bath` is
durative on the customer. See [cleanliness.md](./cleanliness.md).

⭐ A paid service need not be a `Tariff`: the TPA's ticket window sells a
ride with no Tariff row — the gate prices it (`FastTravel.priceRide`) and
the window only finds the hand (`fulfillingHand` takes anything with a
`house()`). See [fasttravel.md](./fasttravel.md).

## Note — the potash build (2026-10-19)

Three more buying lines: the Wharfside chandlery buys wood ash, black salts
and pearl ash; the Hanging Wood glasshouse's chalked board buys pearl ash
and black salts. The ash round is a sole trader who buys at the hearth at
the chandlery's own bid and sells at its counter. See
[potash.md](potash.md).

## History — the harbors build (MR !511, 2026-11)

The build first sold ships and day hires off `Stock` (`minted:` /
`deliversTo` lines, `Stock.rates` / `Stock.hires`). Review round 1
reverted that: the hire book took the let (`f3305cb19`), `Stock` went back
to selling goods (`f91ad08c7`), `buy` became one offer protocol
(`ForSaleMixin`, `d898a4a15`; `Stock.counterFor` generalized into
`sellerFor`), a ship became title off the yard's `HullBook` (`af492d81d`),
and a boat became a priced good sold where it lies on a kept
`PersistentShore` (`0b7c75e60`).

## ⭐⭐ The board decides (controllers-are-io D11)

`PricedOfferMixin.orderPlanFor(req)` refuses by default (a shelf prices and takes
no orders); `Tariff` does the six services and `CommerceMenu` the drink. Each
answers an `ActPlan` or a reason, and `order` words it. A quote's facts come back
before any money moves, so the question to the customer stays the controller's.
The durations are the board's: a transfusion's `TRANSFUSE_DURATION_S`, a bath's
12 s.

`order repair for sword`: **the subject is a view arg**, `for`, and no longer the
tail of the phrase. `counter` binds every reachable tariff; the controller narrows
to those that take the word (`offersOrder`) and asks only when two do, through
the binder's own cardinality policy. That retired the two-houses scan without a
prompt on every order in a ward with two boards.

⚠ `shrunk` is no ruin: hot water takes 3% off a cut, and counting it made every
hot wash of plain linen pay the customer the house's cover (a 3 wash against a 20
cover).

⚠ Still open, and recorded by the same step: a transfusion collects at completion,
outside the command frame, where the bath's comment says there is no acting payer.

## Naming a good (naming overhaul, 2026-11-21)

`buy <word>` names the good by the one rule (`GrammarApi.nameAmong`): a shelf
good answers to its keywords and to the line leaf the shelf list prints, a
priced house good lying in the room to its leaf, a consignment to its
keywords, a yard's hull to her kind or her slot, a service to its key —
article, plural and word start included (`buy loaves`, `buy a loaf`). Alike
goods are one choice. The word stays a word (not an object slot) because a
bare shelf is brought up to order and *sold out* is said of a good that is
not there. An unnamed seller is the view's default (`defaulted` on the bound
result); a named one (`from` / `at`) is held to its own refusal.

## History — lockers, and the shelf keeps across a restart (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): the
`Locker` class (`CheckRack` re-based onto it), `checkIn`'s `{ ticket:
false }`, `resolveHeldFor` (#155), the part-name key that makes a staged
counter keep, and lease end boxing into the house's storeroom locker.
`lint:counters` rose 4 → 5 for `Locker` (a stated rise).

- 2026-12-12 (eternal-city /finalize): the uncalled `isTradeOnly()` accessor was removed; `tradeOnly` is read on the counter itself.
