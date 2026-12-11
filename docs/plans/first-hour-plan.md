# The first hour — `score` and the TPA's words — implementation plan

Executes [first-hour-requirements.md](../requirements/first-hour-requirements.md) as revised 2026-12-10 (commit
`2b0f298315`: tickets join the build; `profile` and `register` simply go). **Kind:** feature. **Lead end:** content (the
guide's pages are written and cannot be followed). Four packs: `platform` (the `score` view and its kernel composer;
`profile` retires outright), `tpa` (the board, `tpa register`, the ticket and the window that sells it, registration by
arriving on a ticket; `register` retires), `terminus` (the ticket office's window row and the clerk seat that serves at
it), `wiki-starter` (the guide's lines). The kernel's `teleport` stops reading a board and stays network-neutral: the
one thing a network says to it travels over the `TravelNode` shape.

No new mixin, Api, logic singleton, document kind or collection. Two new classes, both the tpa pack's: a paper ticket
(`TravelTicket`, a `Sheet` with a trip stamped on it — the shape of the kernel's coat-check `Ticket`) and the window
that sells it (`TicketWindow`, a fixture, as a bank's counter is). The rest is reads made public or single (the body's
words, the load band, the carried holders, the sheets a body presents, coin on hand, a settlement quote, a ride's price
and quote), one protocol member, four controllers and eight reason rows.

## Product gaps (P16) — for the owner, undecided

The owner answered the first plan's twelve gaps; the requirements now carry those answers (tickets; no alias and no
pointer for a retired word; *needs a carrier pass* dropped; `fresh`; *Teleport where?*; the pronoun on another's sheet;
the load words from `i`'s sentences; times on the row; the fare's parts under the board; the gate's out-of-service
words once under the title). What is still not settled is below. **R1–R3 are the ones a wave cannot finish without;**
the rest are words, each with what the build does until it is answered (always the nearest thing that ships today).

> **Settled in the requirements 2026-12-10 (`after this plan`):** R1 (the bullet's words), R2 (four parts —
> *gate · network · arrival · mana* — one line per priced stop; Gate A's board in the transcript), R3c (the sale shows
> the room *Tootie prints Ana a ticket.*, as `procure card` does), and a ticket covers one passenger on the meter.
> The rest keep their *Until answered* default; the owner reads them at the handoff.

**R1 — The words on a stop that is not on your pass.** The requirements say it two ways: the board in the transcript
prints *✗ not yet — reach it once, on foot or by another stop*; the bullet under it says *not yet — reach it once on
foot, or ride on a ticket*. **Until answered:** the bullet's (it is the one written after tickets joined).

**R2 — The fare's parts.** The example reads *⊙12 = network 2 · arrival 1 · mana 9*. The fare that ships has **four**
parts: the route's fee splits into the departing gate's own share and the network's fee (`min(fee, 1 + floor(fee × 0.15))`),
then the arrival surcharge, then mana — and the mana charge is paid to the departing gate's operator, not to a separate
supply owner (`FastTravel.settleFare`, `packages/content/tpa/src/lib/FastTravel.ts:813-907`). *Mana to the supply's
owner* and a three-part fare are the 11-29 fare reform, which fast-travel-slate still lists as unbuilt, and the
requirements' own non-goal says this build does not change how the fare is decided. So: (a) the word for the gate's
share; (b) whether the line prints for every priced stop or for some (the transcript shows it for one of two); (c) its
form when several stops are priced. **Until answered:** four parts, the gate's share worded *gate*; one line per priced
stop.

**R3 — What the ticket says and where it must be.** (a) `read <ticket>`: a ticket is printed paper, and the surface
gives it a name but no text. (b) Where it must be to be taken at boarding: the transcript shows it in hand. (c) What
others see when one is sold and when one is handed over (the surface's *What others see: None* was written before the
sale; `procure card` shows the room a line). (d) An office with two gates that both run to the stop: which gate the
ticket names. (e) Buying while the gate is out of service. (f) A stop word that matches two routes.
**Until answered:** (a) the ticket's own name as its printed words; (b) the rule bearer receipts already use — in your
hands, or one unsealed wrapper down (`Store.presentedReceiptIds`, `lib/storage/Store.ts:898`); (c) nothing; (d) the
first gate the window's row lists; (e) it sells — the ticket is for a later ride; (f) the gate's existing words
(*several routes match … — be more specific*).

**R4 — Board refusals the surface still lacks** (acceptance: nobody is refused for a reason the board did not show).
An arrivals-only terminal; a hop this gate cannot power (per stop; today *this gate cannot cover that hop — …*); a body
that cannot travel; a channeled ride the traveller cannot fuel (not readable ahead without a new read — § Deferred
seams); a ticket in hand that is for another gate. **Until answered:** the first under the title in the gate's words,
as out-of-service is; the second ✗ with the gate's existing gloss; the last ✗ with the not-on-your-pass words.

**R5 — Board layout still open.** The footer when you are set to channel your own (today *You are set to channel your
own reserve (`--meter` for this ride only).*; the transcript rewords only the meter line). An empty board (today
`(no destinations)`). The title (the transcript: *Departures — the Crossroads terminal:*; today the fixture's own name,
*Departures — Teleport Authority terminal:*). Whether rows carry ✗ when the no-pass line has already said why.
**Until answered:** the first three as today; rows carry no mark when there is no pass, except *✓ ticket*.

**R6 — Carrying's edges.** Hands full but a load too light to name (`i` says nothing under 5%). A container holding
one thing, or none. **Until answered:** no load word; `i`'s own *one thing* and *empty*.

**R7 — Money's edges.** The name of a bank no corpo stands behind (the test scaffold's bank is one; `bank open` says
*the bank*). An account and no coin. **Until answered:** the bank's own key; the coin part is left out.

**R8 — What counts as work.** A position with no holder's word (`Position.noun` is optional; `label` is a gerund,
*tending bar*). A business you own but hold no seat in. A seat in one of the fiction's governments is an employment in
a department, so it reads *position at department*. **Until answered:** the label; not listed; as it reads.

**R9 — The same thing said twice on a second character.** The new header, and the shipped line under *Your standing*
(*Make and Fund are your account's — they are shown on Ana, your Compact character.*). **Until answered:** both print.

**R10 — `tpa` and `tpa register` at a ticket office with no terminal in it.** `tpa register` has its row (*There's no
terminal here.*). Bare `tpa` there has none. **Until answered:** the same row.

**R11 — The guide's sentence about tickets.** Acceptance says the guide names tickets; `guide:getting-around` says
*You can ride to any stop you've arrived at by the TPA, and any you've registered.* and nothing of them. **Until
answered:** one bullet restating the command sheet's row, and that sentence left as it is.

**R12 — A stop of two words.** The transcript types `tpa ticket hearts delight` and `teleport hearts delight`
unquoted. A node matches one keyword (`resolveRouteByKeyword`, `FastTravel.ts:414`), and `teleport`'s stop is one word
or a quoted name. **Until answered:** `tpa ticket`'s stop binds exactly as `teleport`'s does.

**Made by the build, listed so the owner sees them (not new copy):** verb names swapped inside shipped prose — the
terminal's `look` text, the gate's refusal (*reach it another way and `register` first*), three place details (Gate
A's rail, the Crossroads hub, the terminal hall's board), `who`'s help. The `description:`/`help:` of the `score` and
`tpa` views restate the command sheet. Gate A's terminal row gains `boardLabel: Gate A` so a ticket can name it as the
transcript does (its place is *Departure Gate A*).

## Grounding

Verified by opening each file on `build/first-hour` (requirements at `2b0f298315`, merged with master `ee40859574`).

### `score` and `profile`

- Views: `packages/content/platform/content/platform/cmd/social/people/score.yaml` (no args, `requiresAnimate`) and
  `profile.yaml` (optional `target`, `scope: ["~reachable", "~contacts"]`, `requires: class:Agent`, `onExcess: prompt`).
  Both are afforded innately by `PersonaMixin.commandContributions.self`
  (`packages/server/src/mud/lib/character/Persona.ts:189-190`).
- Controllers: `platform/idea/cmd/social/people/ScoreController.ts` and `ProfileController.ts` are four-line subclasses
  of `ProfileControllerBase.ts`, which refuses a name that binds nobody (`:38-43`), calls
  `viewer.composeProfileCard(target)` and renders text MML on `act.deed`. Rows:
  `packages/content/platform/content/platform/idea/cmd/social/people/{Score,Profile}Controller.yaml`.
- The composer: `NotifyPolicyMixin.composeProfileCard` (`lib/social/NotifyPolicy.ts:288`, Avatar-only, so the viewer is
  always a player) forwards to `ProfileLogic.composeCard` (`platform/idea/api/ProfileLogic.ts:157`). Recognition is
  `viewer.recognizes(target)`; privacy is the private `shows(target, kind)` (`:96`). `selfDigest` (`:313`) already
  resolves `CompactApi.compactCharacterOf`. The card type is `ProfileCard` in `api/social.ts:74` (not a wire type).
- The client sends `profile <header>` from a roster row (`packages/client/src/components/cards/CardBodies.tsx:1738`).

### The four reads

- **Body.** `Creature.subscribableFields` `bodyState` (`lib/creature/Creature.ts:401-417`) spreads
  `ExertingMixin.bodyState()` (`lib/exertion/Exerting.ts:449`; `EquanimityMixin` adds `mind`) and adds `build`, `pain`,
  `asleep`. **The join into a line exists only on the client** (`packages/client/src/components/frame/Shelf.tsx:351-371`:
  asleep, breath, hunger unless full/fed, thirst unless fine, pain, sleepiness, mind). Four wire files read the
  payload's separate fields (`pain*`, `organism-sleep`, `sleep.soak`, `nutrition-fitness`).
- **Carrying.** Hands: `Attired.handSlots()` / `heldThings()` (as `Perceiver.youSection` reads them,
  `lib/description/Perceiver.ts:421-429`). The `i` ledger buckets a body's things in a **controller**:
  `QueryController.tiersOf` (`platform/idea/cmd/perception/QueryController.ts:306`), whose private `isHolder` closure
  (`:318`) is the only definition of *a carried container*. The load is `LoadBearing.burdenWords()`
  (`lib/encumbrance/LoadBearing.ts:389`): five sentences over `getLoadRatio()`, `null` under 5%. `CarryingMixin`
  (`lib/slot/Carrying.ts`) composes on `Character`, `DraftAnimal`, `KeptAnimal`, `WorkingAnimal`.
- **Money.** Coin on hand is the private `cashOnHand(holder)` in `platform/idea/api/BankingLogic.ts:528` — what cash
  settlement itself asks. Accounts: `BankingApi.accountIdsOf(ownerKey)`, `corpoKeyOf(id)`, `custodianOf(id)`, and
  `balanceOf(id)`, which **gates itself**: a player's balance answers only to that player and the system
  (`BankingLogic.ts:2916-2924`); an account whose owner is not a player reads for anyone. A corpo bank is named
  `CorpoApi.getCorpo(corpoKey)?.label`. `BankingApi` is on `lint:object-verbs`' exempt list for this shape.
- **Work.** `EmployedMixin.getActiveEmployments()` (`lib/employment/Employed.ts:503`, on `Character`); an employment is
  worded today by loading the organization on use, `EmploymentApi.organizationLabel(house)` and
  `house.getPosition(key)` (`cmd/employment/ClockController.ts:80-89`); `Position.noun` is what one holder is called.
  Compact offices: `CompactApi.officesOf(subject)` → `CompactApi.office(key).displayName`. A seat in a fiction
  government is an employment (`docs/subsystems/civics.md:8`).
- **Extent.** `AccessApi.canAtPath(subject, action, path)` asks the holder of the **covering** title
  (`api/access.ts:302`); `heldExtents` is any-prefix; `ParcelApi.coveringParcelOf(path)` gives the covering extent.

### The TPA

- The pack: `packages/content/tpa`. Views `content/system/tpa/cmd/movement/register.yaml` and
  `cmd/tpa/procure-card.yaml` (`category: tpa`). Controllers `src/idea/cmd/movement/RegisterController.ts` and
  `src/idea/cmd/tpa/ProcureCardController.ts` (clones `TpaPaths.travelCard`, moves it to the asker).
- `FastTravelMixin` (`src/lib/FastTravel.ts`) composes the kernel's `TravelNodeMixin`
  (`packages/server/src/mud/lib/travel/TravelNode.ts`; its only implementer). `renderDepartures` (`:505-557`) prints
  fee + surcharge and **no mana**. It also feeds `TpaTerminal.readScreen` (`src/thing/TpaTerminal.ts:260`).
- `ride` (`:577-765`) gates in this order: carrier (`traveller.lineReach(node).ok()`) → departures → status → route →
  registered → mobile → armed → `noteRideCost` (which **sets the amber light**) → channel → `gate.draw` → `settleFare`
  → `traveller.teleport`. Mana is `ceil(costTau × manaRatePerTau × 100)` minor units, zero when channeled;
  `costTau` is `MagicApi.relocationCost({ traveller, to })` — **the traveller's own mass is in it**.
- `settleFare` (`:813`) pays one `Charge` of `fee + surcharge + mana` to the departing gate's operator
  (`EmploymentApi.ensureOperatorAt(<this terminal>)`), with splits to the TPA (the network fee) and the destination's
  operator (the surcharge), `reader: <this terminal>`; credential first, then cash. **Affordability is decided by
  trying**, after the mana is drawn. `BankingApi.canSettle(amount)` exists (`api/banking.ts:595`) but takes no
  `reader`. Cash pays a total rounded to a whole zorkmid; a credential pays exact.
- `registerFor` (`:295`) needs no carrier and never checks who is acting. `ride` does not call it.
- Both `FastTravelMixin.commandContributions` (`:233`) and `TpaTerminal.commandContributions` (`:141`, which replaces
  it) name `register.yaml`.
- The pass: `TravelCredential` rides `CredentialWalletMixin.credentials` (persistent) on the Avatar's snapshot
  (`docs/subsystems/exchange.md:131`). `docs/subsystems/fasttravel.md:705` (*Credential caveat*) is stale.
- The network as shipped — seven `TpaTerminal` rows: the lounge (both; → city arrival, free), Gate A (departures; →
  lounge 0, → Crossroads 15 + surcharge 2, → Hinkley Hills 5), Gates B and C (out of service), the city arrival
  terminal, Hinkley Hills (both; → city arrival 5), the Crossroads (both; → city arrival 0). Born-with: city arrival,
  lounge, Crossroads. **Hinkley Hills is the only stop not on a new pass, and no Hearts Delight terminal exists.**
- The kernel verb: `teleport.yaml` (bare) → `TeleportBoardController`; `teleport-destination.yaml` →
  `TeleportController`; both over `TeleportControllerBase.nodeHere`.

### What a ticket can be built from

- **Paper.** `Sheet` (`platform/thing/Sheet.ts`) is the printed, carried, stackable thing: `markText` holds *authored
  words first (a printed form, a label)* and is stack identity; it tears (`tear`, `:372`: the second half is a fresh
  clone of the sheet's own template; both halves get `torn = true`); it pulps when soaked and burns, by its material.
- **The kernel already has a `Ticket`** (`platform/thing/Ticket.ts`, `extends Sheet`): a take-a-number claim with two
  stamped persistent fields (`pointPath`, `number`, both `stackIdentity`) and one setter (`setClaim`), minted by
  `HeldGoods` (`lib/retail/HeldGoods.ts:228`) from the row `/platform/thing/Ticket`. It is reaped on idle. Its row
  answers to the keyword `ticket`.
- **Bearer paper** (`docs/subsystems/paper.md` § Bearer paper): a warehouse receipt is a `Sheet` **bound to a frozen
  edition** of the house's own record; presenting it is `Store.presentedReceiptIds` (a private walk: the actor's
  contents, and one level into anything not sealable).
- **Coin** is the other bearer thing of value (`/stuff/thing/Coin`); the pass and keys are **credentials** on a
  person's line, shown by a carrier and bound to the person — the opposite of bearer.
- **The office.** `packages/content/terminus/content/world/terminus/city/terminal/place/office.yaml` casts
  `agent/clerk` (Tootie); its ticket window is a `details:` entry — prose, not a thing. `TicketClerk`
  (`packages/content/terminus/src/city/terminal/agent/TicketClerk.ts`) is `Cast` plus one line: it affords
  `procure-card.yaml` to `peers`. **A player in the clerk's seat is not a `TicketClerk` and affords nothing.**
- **The seat.** Tootie holds `clerk` in the city's Business (`terminus/content/world/terminus/idea/budget.yaml`):
  rostered 06–22 every day, no `fulfills`; the Business's `operatingLocations` are Gate A's terminal and a bank.
- **Who serves a paid service** is shipped: a seat's `fulfills` (data on the position), read by
  `Employed.isFulfilling()` (on shift · a `fulfills` seat · standing where the house operates, `Employed.ts:523`) and
  chosen by `CraftingApi.fulfillingHand(giver, offer, discipline?)` (`api/crafting.ts:665`), whose `offer` is used only
  for `offer.house()` (`CraftingLogic.ts:3903`). `Tariff` is its three callers. Nobody on shift is a worded refusal.
- **A capability a room confers lives on a fixture in it**, because a place's own contributions do not reach its
  occupants (`docs/subsystems/banking.md` § Custodial bank ops: `BankCounter`).
- `EmploymentApi.settleSale` (what `buy` and `order` settle through) pays one venue's house with that house's flow
  splits and sales tax. A ride's charge has a different payee set.

### Words that go stale

`guide/new-here.md:26`; `guide/getting-around.md` (tickets, R11); `who.yaml:19`; `score.yaml` and `teleport*.yaml`
help; `TpaTerminal.ts:112,119`; `FastTravel.ts:646`; `terminus/…/terminal/place/departure-gate-a.yaml:28` and
`hall.yaml:59`; `newbie-wilds/…/crossroads/hub.yaml:80`.

### Tests that type the retired words

`packages/wire/tests/privacy-holes.dirty.wire.test.ts:471,698,709,713` and `e2e/tests/privacy-holes-walk.spec.ts:121,123`
(`profile`); `hundredth.dirty.wire.test.ts:390` and `aether-devices.dirty.wire.test.ts:507` (`register`);
`e2e/tests/hinkley.spec.ts:155`; the pack's `RegisterController.test.ts`, `tpa-identity-binding.integration.test.ts`
(`:320`), `mana-ride.integration.test.ts:379`; `ProfileController.no-subject.test.ts`; `Shelf.test.tsx:234-271`.

### The drive's ground

The wire scaffold (`/world/testbed`, `packages/content/test-fixtures`, `packages/wire/src/harness/scaffold.ts`) has a
plaza with a greeter, an independent bank, a hall, a shop with a day clerk on shift 08–18, and an annex under its own
title. It has **no terminal and no ticket window**. `lint:wire-content` refuses a new wire file that names placeholder
content. Harness: `standIn`, `fundedAccount`, `standInNpc`, `hand`, `stage`, `advanceToHour`, `restartWorld`, and
`Session.open`'s `committees:` / `offices:`. Two characters on one account: `front-page-sources.dirty.wire.test.ts`.

## New substrate

| # | new | ledger row, or *genuinely new* | P10 document? | P11 caller branches? | P12 synonym? | P13 host's sentence |
|---|---|---|---|---|---|---|
| 1 | `Creature.bodyWords(): string[]` + `words` on the `bodyState` payload | the body line; **moves** the client's join | a read | no | no: the client join is deleted | *a living body* |
| 2 | `LoadBearing.burdenBand(): BurdenBand` | carrying — `burdenWords` | a read | no | `burdenWords` becomes a wording of it | the carry-weight gauge |
| 3 | `Carrying.carriedHolders()` | carrying — the ledger's reads; **moves** `tiersOf`'s `isHolder` | a read | no | no | *what a body that carries knows about the things on it* |
| 4 | `Carrying.presented(): Sheet[]` | the ticket — bearer paper; **moves** `Store.presentedReceiptIds`' walk | a read | no | no: `Store` reads it | same |
| 5 | `BankingApi.cashOnHand(holder): Money` | money — *no public read*; the private function settlement uses | a read | no | sibling of `BankMixin.getTillLiquidity()`, one function | carried money |
| 6 | `BankingApi.quoteSettle(amount, reader?)`; `canSettle` gains `reader?` and becomes its boolean | the fare — how the gate decides affordability | a read | no | one implementation | settlement |
| 7 | `ProfileCard.compact?`, `.glance?`, `.authored?` (+ `ProfileGlance`) | the card — *extend, don't fork* | a composed read | no | no | the card |
| 8 | `TravelNode.boardHint(): string \| null` (default `null`) | *genuinely new* on a shipped protocol; searched `TravelNode.ts`, `SupplyReporting`, `MobileMixin` | n/a | no | no | *a stop on some travel network* |
| 9 | `FastTravel.priceRide`, `quoteRide`, `sellTicket`, `passLine` (+ `RidePrice`, `RideQuote`, `RideBlock`) | the board, the fare, the ticket — the gate's own arithmetic, read without acting, and its own settlement run early | n/a | no | `ride` is rebuilt over them | a node in the network |
| 10 | **class `TravelTicket extends Sheet`** (`/system/tpa/thing/TravelTicket`, row `travel-ticket`) | the ticket — *the paper system's sheet*; the kernel's `Ticket` is the shape (a `Sheet` with a stamped claim and one setter) | **no**: per-instance state written at mint, as `Ticket`'s is; see D17 for why not an edition | no | not the kernel's `Ticket` (a place in a service order, reaped on idle) | a printed sheet |
| 11 | **class `TicketWindow`** (`/system/tpa/thing/TicketWindow`) | the ticket — *the clerk*; *genuinely new*: searched `Tariff` (a posted price list paid through `settleSale`), `BankCounter` (the fixture precedent), `TicketClerk` (an NPC class a player in the seat is not) | no | no | no | a fixture that sells its gates' rides |
| 12 | `CraftingApi.fulfillingHand`'s second parameter narrows to `Pick<PricedOffer, 'house'>` | the ticket — *who serves*; the shipped read, asked by a thing that is not a price list | n/a | no | no new static | unchanged |
| 13 | controllers `TpaBoardController`, `TpaRegisterController`, `TpaTicketController` (pack); `TeleportBareController` (kernel, a rename) | registration, the board, the ticket | n/a | n/a | n/a | IO only |
| 14 | view `tpa.yaml` (subcommands `register`, `ticket`) | the command sheet | a `command-view` | n/a | n/a | n/a |
| 15 | reason rows `/system/tpa/reasons/{no-terminal,only-sends,no-pass,no-ticket-office,nobody-selling,no-such-stop,cant-cover}`; the platform's `teleport-where` | the refusals in the transcript | `reason` documents | n/a | n/a | n/a |
| 16 | rows: `terminus`'s `thing/ticket-window`; `test-fixtures`' three terminals, a window, their operator and its serving seat | content | rows over the pack's classes | n/a | n/a | n/a |

P17: no new event or broadcast. On #8 and P1's *a hook with one implementer*: the protocol exists so the kernel never
names a pack and has had one implementer for all of its members since it was written.

## The surface, by kind

### Api statics

| static | on | not P1 / P12 / P13 because |
|---|---|---|
| `cashOnHand(holder: Stuff): Money` | `BankingApi` → `BankingLogic` | the one definition of *coin on a body*; a second in `ProfileLogic` would let the sheet and the till disagree. When the holder is a player, its first statement is `AccessApi.requireReader([holder.getIdentityPath()], 'accounts-not-yours')` — `balanceOf`'s rule |
| `quoteSettle(amount: Money, reader?: Stuff \| null): SettleQuote \| null` | `BankingApi` → `BankingLogic` | answers which leg would clear and for how much (`{ by: 'credential' \| 'cash'; pays: Money }`); the preconditions are **moved** out of `settleLegs` into private functions both call |
| `canSettle(amount, reader?)` | `BankingApi` | existing; `quoteSettle(…) !== null` |
| `fulfillingHand(giver, offer: Pick<PricedOffer, 'house'>, discipline?)` | `CraftingApi` | existing; the type states what the body already uses |

No new Api. Work needs no seats read (D6).

### Mixin and class methods

| method | on | hosts it already has | reason |
|---|---|---|---|
| `bodyWords()` | `Creature` | every living body | where the row's parts are already joined |
| `burdenBand()` | `LoadBearingMixin` | `Creature` | the band `burdenWords` computes inline |
| `carriedHolders()`, `presented()` | `CarryingMixin` | `Character`, `DraftAnimal`, `KeptAnimal`, `WorkingAnimal` | two definitions leave a controller and a store |
| `priceRide(traveller, ref, powered)`, `quoteRide(traveller, ref, spec)`, `sellTicket(buyer, ref, at)`, `passLine(done)` | `FastTravelMixin` | `TpaTerminal` | the node prices, decides and sells; board, gate and window read |
| `registerFor(traveller)` | `FastTravelMixin` | — | existing; async, gains the pass gate and `AccessApi.requireActor`, returns the stop's label; `no-identity` becomes a thrown `ContentError` |
| `boardHint()` | `TravelNodeMixin` → `FastTravelMixin` | one implementer | the protocol |
| `setTrip(gateRef, stopRef, words)`, `getGate()`, `getStop()`, `ridesFrom(gateRef, stopRef)` | `TravelTicket` | — | the ticket's whole surface; `setTrip` is gated `FromModule('/system/tpa/lib/FastTravel')` |
| `house()`, `ticketFor(buyer, stop)` | `TicketWindow` | — | finds its house, its hand and the gate that runs there; the gate sells |

### Protocols

`TravelNode`: implements `FastTravelMixin`; asks `TeleportBareController` (`boardHint`). `TravelRideOutcome` is
unchanged.

### Value shapes

`BurdenBand`; `SettleQuote`; `ProfileGlance` (`body: string[]`; `hands: { slot; holds: Stuff | null }[]`;
`holders: { holder: Stuff; count: number }[]`; `load: BurdenBand`; `coin: Money | null`;
`accounts: { bank; balance }[]`; `work: ({ kind: 'job'; position; at } | { kind: 'office'; title })[]`;
`possessive: string` — *your*, or the subject's pronoun). `RidePrice` (`{ gate; network; arrival; mana; total; costTau }`,
minor units). `RideQuote` (`{ price: RidePrice; pays: Money; by: 'pass' | 'ticket'; powered: boolean; blocked: RideBlock | null }`).
`RideBlock` (`{ reason; gate: string; board: string | null; whole: boolean }`).

### Documents, kinds and catalogues

None new. One `command-view`, eight `reason` rows.

### Fields

| field | host | empty on |
|---|---|---|
| `gateRef`, `stopRef` (identity path strings; persistent, `stackIdentity`; **not authorable**) | `TravelTicket` | a ticket cloned by anything but a sale — which rides nothing |
| `gates: string[]` (identity refs to departure terminals; authorable) | `TicketWindow` | none: a window with no gates sells nothing and `lint:reachability`-style content checks should say so |
| `fulfills` on the `clerk` position; the window in `operatingLocations` | `terminus`'s `budget.yaml` | — |
| `boardLabel: Gate A` | `terminus`'s `departure-terminal-a.yaml` | — |

`ProfileCard.glance` is absent on every card but your own and an authored character's read by its ground's holder.

### Retired

`profile.yaml`; `ProfileController.ts` and its row; `ProfileControllerBase.ts` (folded into `ScoreController`); the
`profile.yaml` line in `Persona.commandContributions`; `register.yaml`; `RegisterController.ts`, its row and test file;
`RegisterRefusal`'s `no-identity` arm; `TeleportBoardController.ts` and its row (renamed); the client's join in
`Shelf.tsx:358-370`; `QueryController.tiersOf`'s `isHolder` closure; `Store.presentedReceiptIds`' inline walk; the
`noteRideCost` call on the board's path.

### The command layer

| sheet row | view | controller | args | afforded by |
|---|---|---|---|---|
| `score`, `score me`, `score <who>` | `platform/cmd/social/people/score.yaml` gains `profile.yaml`'s `target` arg verbatim | `ScoreController` (kernel) | `target?` | `PersonaMixin` `self` |
| `profile` | deleted; no alias | — | — | — |
| `tpa` | `tpa/content/system/tpa/cmd/tpa/tpa.yaml`, `category: tpa` | `TpaBoardController` | none | `FastTravelMixin`, `TpaTerminal`, `TicketWindow`: `peers` + `environment` |
| `tpa register` | the view's subcommand | `TpaRegisterController` | none | same |
| `tpa ticket <stop>` | the view's subcommand | `TpaTicketController` | `stop`: a string, required, bound as `teleport`'s stop is (R12) | same |
| `register` | deleted | — | — | — |
| `teleport` (bare) | `platform/cmd/movement/teleport.yaml`, help rewritten | `TeleportBareController` | none; the two options stay declared | `MobileMixin` |
| `teleport <stop>` | `teleport-destination.yaml`, help line | `TeleportController` (unchanged) | unchanged | unchanged |

One view is afforded by two kinds of thing; each controller reads `context.commandSource` and asks it what it is: a
node answers the board and `register`, a window answers `ticket`, and the other answers the row that says what is not
here. No controller decides anything: `TpaTicketController` passes `window.ticketFor(...)`'s refusal to `this.refuse`
or prints its one line.

### Names

`tpa` — a command category and the pack's id already; no verb or builtin has it. `TravelTicket`, not `Ticket`: the
kernel has a `Ticket` and it is a different thing (C4). `TicketWindow`: the office's own word (`office.yaml`'s
`window` detail); `TicketClerk` is a `terminus` class and stays. `travel-ticket` beside `travel-card` in
`src/lib/paths.ts`. `glance`, `quoteSettle`/`quoteRide`/`priceRide`, `boardHint`, `cashOnHand`, `carriedHolders`,
`presented` (the store's own word, *presents*): no collision in `lib/` or `api/`. ⚠ A coat-check ticket and a
TPA ticket both answer to `ticket`; in one hand they are told apart by their other keywords.

## A shared mechanism changed — census its consumers

| mechanism | what changes | every reader (by grep) | drive step |
|---|---|---|---|
| the `bodyState` payload | gains `words`; the client prints them | `Shelf.tsx`, `Shelf.test.tsx`, `Cards.ts:511`, wire `pain`, `pain.soak`, `organism-sleep`, `sleep.soak`, `nutrition-fitness` (separate fields, which stay) | 2 |
| `LoadBearing.burdenWords` | rebuilt over `burdenBand`, same sentences | `QueryController:457`, `Perceiver.youSection:432` | 2, walk (the Explore card) |
| the `i` ledger's bucketing | `isHolder` read from `Carrying` | `QueryController.tiersOf` | 2 |
| presenting bearer paper | `Store`'s walk moves to `Carrying.presented` | `Store.presentedReceiptIds` (the depot's bearer withdraw) | 17 (a ticket); the storage suites and `storage-and-ice` wire under `test:near` — **the bearer withdraw has no step here: run `packages/wire/tests/storage-and-ice*.wire.test.ts`' bearer step once in W4** |
| `BankingApi.canSettle` | optional `reader` | `HullBook:209`, `HasLine:508`, `ConsignmentShelf:477,485`, `PricedOffer:319` | 3, 15 |
| `settleLegs` | preconditions moved into shared private functions | every settlement in the game | 3, 11, 16; the banking suites |
| `CraftingApi.fulfillingHand` | a narrower parameter type | `Tariff.ts:514,579,673` — calls unchanged | 16; the repair suites |
| `FastTravel.ride` | rebuilt over `quoteRide`; the fare is checked **before** the mana is drawn; a ticket is a second way through | the pack's integration suites, `hundredth` step 8, `aether-devices`, `e2e/hinkley` | 11, 15, 17, 18 |
| `FastTravel.settleFare` | takes the reader (a terminal for a ride, the window for a sale) | `ride`, `sellTicket` | 11, 16 |
| `FastTravel.registerFor` | needs a pass; checks the actor; async | `hundredth:390`, `aether-devices:507` — both register before they are handed a card: confirm each carries a phone | 12, 14, 17 |
| `renderDepartures` | new rows; also what `look <terminal>` shows | `TpaTerminal.readScreen`, `tpa-identity-binding:318-321` | 10, walk |
| the `TravelNode` protocol | one hook | `FastTravelMixin`; `TeleportBareController`; `learnTimetable` now called from `TpaBoardController` | 10, 13 |
| the `profile` view | gone | the client's roster row, `who` help, `privacy-holes` wire + walk | 9, walk |
| `commandContributions` of `FastTravelMixin` / `TpaTerminal` | `register.yaml` → `tpa.yaml` | `mana-ride.integration.test.ts:376-385` | 10, 12 |
| `terminus`'s city Business | a `fulfills` seat; the window an operating location | `isFulfilling` readers at the office (none today); the house's roster tick; `lint:menu-staff` (a `fulfills` seat wants a `call:` — check the row) | walk |

**A place gains a fixture that affords verbs** (the 2026-12-04 lesson): the ticket office's contents gain the window.
Walks over that room's contents: the room's verbs (wanted), `isFulfilling`'s *here* set (wanted), the roster tick. No
host gains a mixin. No value moves off a row.

## Convergence and divergence

- **C1 — what already does this.** The glance: shipped reads. The board: the shipped board. The ticket: a `Sheet`
  (printed, carried, torn, soaked) with a stamped claim, as the coat-check `Ticket` is. Who sells it: the `fulfills`
  seat and the hand read `Tariff` uses. Where the capability stands: a fixture, as a bank's counter. What it costs and
  who is paid: the gate's own `settleFare`. Presenting it: the bearer receipt's rule.
- **C2 — unifying or adding a head.** `profile`: view, controller, row and base deleted in W1; no survivor. Bare
  `teleport`'s board: `TeleportBoardController` deleted in W3; `look <terminal>` still reads the board (the display's
  door). `register`: deleted in W2. The body's join: the client's deleted in W0. A carried container, a presented
  sheet: each has one definition after W0 and W4. A ride's decision: `ride`'s inline gates become `quoteRide` in W2.
- **C3 — generic names.** None: `RidePrice`, `RideQuote`, `SettleQuote`, `ProfileGlance` say what they hold.
- **C4 — look-alikes.** Two paper tickets: the kernel's `Ticket` (a place in a queue or a coat on a rack; reaped) and
  the pack's `TravelTicket` (a paid ride; kept). Siblings under `Sheet`, intended; a third would want a common
  *claim sheet*. `cashOnHand` beside `getTillLiquidity`. `procure` stays a bare verb beside `tpa ticket` (a non-goal).
  `TicketClerk` (an NPC class that affords `procure`) beside `TicketWindow` (a fixture that affords `tpa`): debt — the
  card belongs at the window too, when `procure` folds under `tpa`.
- **C5 — deliberate divergence.** (a) The ticket is not sold through `Tariff`/`settleSale`: its price is the gate's
  quote, not a posted list, and its money goes to the ride's three payees, not to one venue's house. Only the hand is
  shared. (b) The ticket is not an edition-bound sheet as a bearer receipt is (D17). (c) The author's read uses the
  covering title where `teleport`'s free move uses any held ancestor (D5).
- **C6 — fault lines** for api-normalization-slate Part 8: *who serves here* is a `CraftingApi` static asked by
  something that crafts nothing; `BankingApi`'s acting-person reads and their by-key twins; an authored character's
  balance reads for anyone at the Api tier.

## Plan-level decisions

- **D1 — The body line is joined once, on the server.** `Creature.bodyWords()` returns the ordered words; the payload
  gains `words`; `Shelf.tsx` prints them and its join is deleted. The payload keeps its separate fields.
- **D2 — The load is a band; words are the reader's.** `burdenWords()` maps `burdenBand()` to its five sentences;
  `score` maps it to the short words taken from them (*light load · fair load · well laden · heavily burdened · more
  than you can bear*).
- **D3 — What a carried container is leaves the controller.** `Carrying.carriedHolders()`; `tiersOf` asks it. The
  glance counts each with `PerceptionApi.visibleContentsOf(subject, holder)`.
- **D4 — Money goes through the bank, by the subject's key.** `cashOnHand(target)`, then
  `accountIdsOf(target.getIdentityPath())` → `balanceOf`, and the bank's name (`corpoKeyOf` → the corpo's label, else
  `custodianOf`; R7). Nothing is loosened: both reads refuse a player's money to anyone else, whatever the sheet
  decided.
- **D5 — The author's read asks the covering title, as a write.** The whole sheet when the subject is an authored
  character (`getPlayerId() === null`, checked first) and
  `AccessApi.canAtPath(viewer, 'write-template', <the place it stands in>)`. `write-template` because the requirements
  rest the read on the authority to edit the NPC, and a later per-action rule for `read` would be public. The covering
  title, not any ancestor (P23). The line names `ParcelApi.coveringParcelOf(place)?.extent`.
- **D6 — Work is joined in the card's composer.** Active employments (organization loaded on use; `noun`, else
  `label`), then Compact offices by `displayName`. A `seatsOf` static would have one caller.
- **D7 — `ScoreController` is the one controller**, with `ProfileControllerBase`'s body and `profile`'s subject rule.
  On another's sheet the glance's possessive is the subject's pronoun (`GenderedMixin`), from the model.
- **D8 — The card and the standing block are byte-for-byte today's.** New lines only: the header's tail, the author's
  first line, the four glance lines (after the chronicle, before *Your standing*). The label column is padded with
  spaces; if the walk finds it ragged in the transcript's font it becomes an `Mml.table` with the same words.
- **D9 — A ride has one price and one decision.** `priceRide(traveller, ref, powered)` is the arithmetic and nothing
  else: the gate's share, the network fee, the arrival surcharge, mana (zero when `powered`). `quoteRide` runs the
  gate's checks in order and acts on nothing: departures, status, then **how this traveller goes** — by pass if the
  stop is on it; else by a ticket they present for this gate and this stop; else blocked (a ticket for another gate;
  no pass; not on the pass) — then mobile, armed, the hop against the gate (`stateForDraw`, never `noteRideCost`), and,
  by pass only, the fare through `BankingApi.quoteSettle(total, node)`. `ride` calls it, returns `blocked.gate` when
  blocked, then acts. The board calls it per route with an empty spec. `blocked === null` is ✓; `by === 'ticket'` is
  *✓ ticket*.
- **D10 — The fare shown is the amount that leg will take** (`quote.pays`: exact by credential, rounded by coin).
  Zero prints `free`. The parts line prints `price`'s four parts (R2).
- **D11 — A pass is one predicate:** `traveller.presentCredential('travel', node) !== undefined`, the ride's first
  gate today. The board's no-pass line, `tpa register`'s refusal and a pass ride all ask it. Forced by step 14: every
  Avatar has a line, so *has a line* could never be missing. It **changes registration**, which today needs nothing
  carried. A ticket ride does not ask it (step 18: no pass, a ticket, a ride).
- **D12 — The node tells its own rider.** *You hand over your ticket.* must come before the arrival and *Your pass
  records X.* after it, and the verb only hears from the node once the ride is over. So the node says both, to the
  rider alone (`MessageApi.scene(traveller).topic('act.deed').toSelf`), as `Mobile.teleport` narrates itself.
  `TravelRideOutcome` gains nothing. `boardHint()` is the one thing the kernel's verb renders for a node.
- **D13 — Bare `teleport` keeps its own view** (two shapes, two views is the shipped convention); the controller is
  renamed for what it does.
- **D14 — New refusals are rows** through `this.refuse`. The ride's own stay prose on the protocol, as shipped, with
  one more: *That ticket is for Gate A.*
- **D15 — The wire drive stands on the scaffold; the walk stands in Terminus.** `test-fixtures` gains three terminals
  (plaza: both; hall: both; annex: departures-only) on cells, a window in the shop that sells the plaza gate's rides,
  an operator so a fee can settle, and a serving seat a wire character can be hired into. Steps 10 and 16 name Gate A
  and the Terminus office; a wire file naming them would raise `lint:wire-content`, so the file states that departure
  in its header and the browser walk does those steps where the requirements put them.
- **D16 — Help text is derived** from the command sheet.
- **D17 — The ticket is a `Sheet` with a trip stamped on it, not a bound edition.** A bearer receipt is bound to an
  edition because the warehouse must check its own record of what it still holds. The TPA holds nothing of the
  buyer's: the fare was settled to all three parties at the sale, and what is owed is one ride, which the paper itself
  is. So the reason for the edition does not hold (P19), and the coat-check `Ticket`'s shape does: two stamped,
  persistent, stack-identity fields and one setter. What keeps it honest is on the class: `setTrip` answers only the
  gate's own module, the fields are not authorable, a fresh clone has no trip, and `ridesFrom` is false for a torn
  one — so a torn half, a copy and a hand-written sheet ride nothing. Its printed words go in `markText` (R3a).
- **D18 — The gate sells; the window finds the gate and the hand.** `TicketWindow.ticketFor(buyer, stop)`:
  `AccessApi.requireActor(buyer)`; the hand is `CraftingApi.fulfillingHand(buyer, this)` (none → `nobody-selling`);
  the gate is the first of its `gates` with a route answering the stop (none → `no-such-stop`); then
  `gate.sellTicket(buyer, ref, this)`: `priceRide(buyer, ref, false)` — the meter's rate, always —
  `quoteSettle(total, this)` (none → `cant-cover`), `settleFare(…, reader: this)`, clone the ticket, `setTrip`, and
  `ContainmentApi.move(ticket, buyer)`. The price at the window and the fare at the gate are the same function.
- **D19 — Who may sell is the seat's data.** The window is an operating location of its house (as a bank's counter
  is), and the serving seat carries `fulfills`. A player hired into the seat and on shift sells; Tootie off shift does
  not. No class is asked what it is. The discipline word on the seat is content (the terminus row uses the clerk's own
  asserted `personal-services`; nothing is credited or gated by it).
- **D20 — Boarding on a ticket.** When `quote.by === 'ticket'`: no channel (the meter, whatever the flag or the
  setting says), no settlement; the gate draws its mana; one ticket leaves the stack and is destructed
  (`StuffApi.destruct`); the rider is told; the move; then, if the rider has a pass, `destNode.registerFor(rider)` and
  `passLine` when it was new. No pass: nothing is recorded and nothing is said. A ticket is found by
  `Carrying.presented()`; a stop already on the pass never looks for one.

- **D21 (build) — Money has a sign.** The transcript prints `⊙4` on `score` as the board does, and only the board
  wrote `⊙` (hardcoded in the pack). `CurrencyRecord.sign` (`⊙`), `Currency.renderSign`, `Money.renderSign`; the board
  and the sheet both render through it. Lens 2: one rendering, authored on the currency.
- **D22 (build) — a bank's name**: the corpo behind the account, else its branch's presentation, else *the bank*
  (R7's default named a raw key; a path is not a word a player reads).
- **D23 (build) — `quoteSettle` is async** (it asks whether the account's holder is frozen, which only an async read
  knows); `canSettle` stays synchronous for its five callers and asks the same synchronous preconditions
  (`credentialLegClears`, `cashLegTotal`), so the two differ only on a frozen holder. `settleLegs` keeps its own checks
  and their error words; the two predicates compose the very primitives it uses (`authorize`, `balanceMinor`,
  `Coinage.cashTotal`, `cashOnHand`, `planSpend`).
- **D24 (build) — `ride` resolves the route before the gate's whole-terminal checks**, so a caster naming a stop the
  network does not run to falls through to the spell even at a dark gate (before, the dark gate refused first).
- **D25 (build) — the glance's coin is `null` when there is none**, so the controller decides nothing
  (`lint:controller-decisions` counted `coin.minor > 0`).

## Host placement

| new | host | what it claims of everything else on that host | share answering |
|---|---|---|---|
| `bodyWords()` | `Creature` | every living body has a body line | all |
| `burdenBand()` | `LoadBearingMixin` | every bearer has a band | all (`none` is a band) |
| `carriedHolders()`, `presented()` | `CarryingMixin` | a body that carries may carry a bag, and paper | all four composers can; empty is none carried |
| `priceRide`, `quoteRide`, `sellTicket`, `passLine` | `FastTravelMixin` | a node prices, quotes and sells its own rides | 1 of 1; a departures-less node refuses in its own words |
| `boardHint()` | `TravelNodeMixin` | a network may say how its board is read | 1 of 1 |
| `gateRef`, `stopRef` | `TravelTicket` | — | every ticket a gate sold |
| `gates`, `house()`, `ticketFor()` | `TicketWindow` | — | every window |
| `glance`, `compact` | the card | — | your own card; an authored character's for its ground's holder |

No guard re-narrows a host. **No P2 flag is raised.** The two classes hold only their own concern. The ticket is not on
the body, the pass or the line: a person who never buys one holds nothing of it (the opt-in rule). The third test:
every glance read is `Creature`/`Character`-level or takes any `Stuff`; an NPC that carries can present a ticket; only
the Compact header is a player's, and it is about the account.

P21: `FastTravelMixin` gains four members and loses `ride`'s inline gates (it is the pack's one mixin and this is its
concern). `ProfileLogic` gains `glanceFor` and four readers. `Carrying` goes from thirteen members to fifteen; if
`lint:mixin-clusters` splits it, the two reads are the *tiers* cluster's and that is the finding, not a ceiling to
raise.

## Convention conformance

- `props:`/`cast:`: the window is a `props:` entry of the office; terminals seat by `seatIn:`; no `container:`.
- Paths: `/system/tpa/thing/{TravelTicket,TicketWindow}` and rows `travel-ticket`, plus
  `/world/terminus/city/terminal/thing/ticket-window`; `/system/tpa/cmd/tpa/tpa`;
  `/system/tpa/idea/cmd/tpa/Tpa{Board,Register,Ticket}Controller`; `/system/tpa/reasons/*`;
  `/platform/reasons/travel/teleport-where` (code `teleport-where`).
- Module scope declares; the pack imports the kernel by package specifier; `terminus` already depends on `tpa`
  (`TicketClerk` affords its view). No pack `lib/` file added, no free helper, no Api in a pack.
- **P3** — refuse: every row; a blocked ride. Skip: a board row whose node will not load, and an employer that will
  not load, are left out and recorded (`DiagnosticApi`); a ticket rider with no pass records nothing (the requirements'
  own rule). Throw: a node with no template path (`ContentError`); `cashOnHand` of another player; `setTrip` from
  anywhere but the gate.
- **P4** — no `?.()` or structural cast added; `publishedStops?.()` leaves the kernel controller. The pack narrows a
  command source with `MixinApi.isActive(x, FAST_TRAVEL_MIXIN)` and `instanceof TicketWindow` (its own class).
- **P5** — the node decides ✓ and the price; the window decides who sells; the composer decides who gets the sheet.
- **P6** — two new persisted fields, `TravelTicket.gateRef` and `.stopRef`. **Collection:** `holder_snapshots`, in the
  snapshot of whoever carries the ticket (or of a kept place it lies in). **Reset:** `wipe` — a ticket goes at the
  nightly reset. **Depends on a collection with another rule?** No: the money it was bought with is in `bank_ledger`
  (`wipe`), and the trip names terminal rows (`content`, kept), which a ticket may outlive only until the same wipe.
  **Empty on:** a ticket nobody was sold. Registration writes one entry of the existing `credentials` field.
- **P7** — the window follows its authored `gates`; a route its node; an employment its organization. No search.
- **P18, P20, P25** — nothing deleted from a row, moved off one, or added to a code table.
- **P19** — `TravelTicket` copies the coat-check `Ticket` (reason holds, D17), and declines the bearer receipt's
  edition (reason does not hold, D17). `TicketWindow` copies `BankCounter` (a room's capability must stand on a fixture
  in it: holds). `tpa`'s view copies `bank`'s (an institution's acts under its noun: holds).
- **P22** — no shim, no alias, no pointer. The three retired controller rows are `content` (kept): if the pack
  reconcile does not remove a row its pack no longer ships, the MR says *reset content at deploy*.
- **P23** — an authored character opens to the holder of the covering title only; a home's is its member's; a player
  is never the subject (checked before any title read, and again in `balanceOf` and `cashOnHand`).
- **P24** — three new writes. *A ticket's trip:* two fields of one fresh ticket, written once by the gate that was just
  paid; `setTrip` admits only that module, and the buyer is the acting person (`requireActor`). *A ticket taken:* one
  ticket off the rider's own stack, by the gate they are riding. *A stop recorded on arrival:* one path added to the
  rider's own set; `registerFor` checks the actor first (which also closes today's door: any caller could register
  anyone). ⚠ The value a ticket holds is real money already paid, so the one thing to prove is that nothing else can
  stamp one: a row cannot (not authorable — confirm the applier routes through the gated setter, else the fields are
  written only in `setTrip` and hydrated by the snapshot alone), a clone cannot, `eval` cannot (the module gate).
- **P26** — tests that build a moved path from pieces: `mana-ride.integration.test.ts` (an affordance containing
  `register`), `RegisterController.test.ts`, `tpa-identity-binding` (`registerCtl()`), `command-binder-shapes.test.ts`
  (`movement/teleport.yaml`: stays). Before W1 and W2 commit, grep `people`, `movement` and `Register` as bare segments
  under `__tests__` and `packages/wire`.
- **Gates:** `lint:family` whole. Those this build can trip: `one-word`, `command-views`, `controller-rows`,
  `contribution-keys`, `subcommand-words`, `verb-collisions`, `reason-rows`, `controller-decisions`,
  `controller-resolution`, `controller-functions`, `controller-mutations`, `duck-typing`, `silent-catch`,
  `mixin-clusters`, `object-verbs`, `lib-statics`, `thin-forwarder`, `actor-claims`, `person-keys`, `world-reads`,
  `wizard-axis`, `reachability`, `no-authored-faucet` (a ticket is paid value; a row must not mint one), `instanceable`,
  `row-repeats`, `menu-staff`, `openings`, `counters`, `shopfronts`, `presentation`, `mass` (the ticket's row),
  `wire-content`, `drive-scripts`, `test-bootstrap`, `authored-prose`, `imports`, `module-scope`. No ceiling rises.

## Waves

### W0 — the reads ✅ (`6db23d67e7`)

> **Done.** As planned, plus D23. `carriedHolders()` walks the body's contents and one level into a worn garment's
> pockets; `tiersOf` asks it through a set. The Shelf's join cases moved to `Exerting.bodyState.test.ts`.

Goal: every read the glance and the board need exists once, with its old door rebuilt over it. No surface changes.
Decisions: D1–D4 (banking half), D9 (banking half), D10.

- `packages/server/src/mud/lib/creature/Creature.ts` — `bodyWords()`; the `bodyState` read adds `words`.
- `packages/types/src/index.ts:2707` — `words: string[]`; `pnpm -C packages/types build`.
- `packages/client/src/components/frame/Shelf.tsx` — print `b.words`; delete the join. `__tests__/Shelf.test.tsx`.
- `lib/encumbrance/LoadBearing.ts` — `BurdenBand`, `burdenBand()`, `burdenWords()` over it.
- `lib/slot/Carrying.ts` — `carriedHolders()`; `platform/idea/cmd/perception/QueryController.ts` — `tiersOf` asks it.
- `api/banking.ts`, `platform/idea/api/BankingLogic.ts` — `cashOnHand`, `quoteSettle`, `canSettle(amount, reader?)`;
  `settleLegs`' credential and cash preconditions extracted into private functions both paths call.

Acceptance: the Shelf's join cases pass as server tests of `bodyWords`; `burdenWords` returns its sentences at the same
ratios; the `i` suites are unchanged; for a matrix (balance enough · short with coin · neither · frozen or capped · a
card as the only carrier, with and without the reader) `quoteSettle` is non-null exactly when `settle` clears and
`pays` is what was taken; `cashOnHand` refuses another player. `test:near`, lints.
Commit: `feat(first-hour): W0 — the body's words, the load band, carried holders, coin on hand, a settlement quote`.

### W1 — `score` ✅ (`fa85a07438` + `4eb0aa1951`)

> **Done.** ⚠ The first commit holds only W1's deletions (the index was locked when its add ran); the second holds the
> rest. The glance carries `them` (*you* / *him*) beside `possessive`, for *⊙3 on him*. `authoredExtent` calls
> `AccessApi.requireActor(viewer)` first (`lint:actor-claims`; `score` is its only caller). D21, D22, D25.

Goal: the command sheet's first three rows. Decisions: D4–D8, D16.

- `api/social.ts` — `ProfileCard.compact`, `.glance`, `.authored`; `ProfileGlance`.
- `platform/idea/api/ProfileLogic.ts` — `compact` on your own card; the author's test (D5); `glanceFor(target)`.
- `platform/idea/cmd/social/people/ScoreController.ts` — the whole controller; delete `ProfileController.ts`,
  `ProfileControllerBase.ts`; rename the no-subject test.
- `packages/content/platform/content/platform/cmd/social/people/score.yaml` — the arg, help; delete `profile.yaml`
  and `idea/cmd/social/people/ProfileController.yaml`; `who.yaml:19`.
- `lib/character/Persona.ts:189` — drop the `profile.yaml` line.
- `packages/client/src/components/cards/CardBodies.tsx:1738` — `score ${row.header}`.
- `packages/wire/tests/privacy-holes.dirty.wire.test.ts`, `e2e/tests/privacy-holes-walk.spec.ts` — `score <name>`.

Acceptance: the render matches each transcript block string for string (own, own on a second character, stranger,
introduced, authored with *his*). No glance on another player's card **even when the viewer holds the ground that
player stands on**; none on an authored character for a viewer who holds only an ancestor of a separately titled
extent; one for its holder. `profile` is an unknown verb. `score me` binds yourself (confirm under the arg's scopes).
`test:near`, the platform pack's tests, lints.
Commit: `feat(first-hour): W1 — score reads anyone; the glance; profile retires`.

### W2 — the board, `tpa`, `tpa register` ✅

> **Done.** `quoteRide` checks, in order: departures · status · armed (the three whole-terminal reasons, said once
> under the title) · the pass · the stop on it · mobile · the hop (`stateForDraw`) · the fare (`quoteSettle`). `ride`
> calls `noteRideCost` itself (the light is the ride's). D24. The scaffold's terminals moved to W5 with the drive
> that needs them. `reason-rows` (−1/−1) and `mixin-clusters` (−1) re-pinned where they fell.

Goal: the board states the whole price, its parts and whether you can go; the TPA's acts are under its noun. Bare
`teleport` still reads the board until W3. Decisions: D9–D11, D14–D16.

- `packages/content/tpa/src/lib/FastTravel.ts` — `priceRide`, `quoteRide` (the pass way only; the ticket way arrives
  in W4), `ride` over it; `renderDepartures` rebuilt (title; the no-pass line or the gate's out-of-service words, once;
  one row per route — label, fare or `free`, ✓ or ✗ and why, *now boarding*, times; the power footer; a parts line per
  priced stop; *Ride with `teleport <stop>`.*); `registerFor`; `passLine`; `commandContributions`; the refusal at `:646`.
- `src/thing/TpaTerminal.ts` — `commandContributions`; the two hint strings; the `readScreen` comment.
- `src/idea/cmd/tpa/TpaBoardController.ts`, `TpaRegisterController.ts` and rows; `content/system/tpa/cmd/tpa/tpa.yaml`
  (with `register`); `content/reasons/{no-terminal,only-sends,no-pass}.yaml` (the Exchange pack's `works-down` is the
  exemplar: `new Refusal("/system/tpa/reasons/…")`).
- Delete `cmd/movement/register.yaml`, `idea/cmd/movement/RegisterController.yaml`, `RegisterController.ts`, its test
  (cases move to `TpaRegisterController.test.ts`). `README.md`, `pack.yaml` description.
- `packages/content/test-fixtures` + `packages/wire/src/harness/scaffold.ts` — the three terminals, their operator,
  constants, the header map.
- Citers: the pack's three integration suites; `hundredth.dirty:390`, `aether-devices.dirty:507`;
  `e2e/tests/hinkley.spec.ts:155`.

Acceptance: over a matrix of travellers and stops, `quote.blocked === null` exactly when `ride` runs and `quote.pays`
is what left the traveller, by credential and by coin; the parts sum to the price; a blocked ride draws no mana and
takes no money; reading the board never changes the light; `tpa register` twice; each refusal from its row; `tpa` puts
the stops on the reader's map. The pack's vitest, `test:near`, lints.
Commit: `feat(tpa): W2 — the board's whole price and its parts, tpa and tpa register; register retires`.

### W3 — `teleport` is only the act ✅

> **Done.** `TravelNode.boardHint()`; `TeleportBareController` refuses `teleport-where` with the node's hint as a fact
> (the row prints *Teleport where?* and the hint when there is one). The views' help and place prose name `tpa`;
> `teleport-destination.yaml`'s help names no network. `duck-typing` re-pinned −1 (`publishedStops?.()` left).
> `TeleportController`'s `!raw` branch was left (typed-optional arg; harmless).

Goal: the kernel stops reading a board and names no network. Decisions: D12 (the hint), D13, D14.

- `packages/server/src/mud/lib/travel/TravelNode.ts` — `boardHint()` on the interface and the mixin (default `null`).
- `platform/idea/cmd/movement/TeleportBareController.ts` (from `TeleportBoardController.ts`) —
  `this.refuse(context, { ok: false, reason: 'teleport-where', facts: { hint } })`; its row; `teleport.yaml`
  (controller, header comment, help, examples); `teleport-destination.yaml:13`; `TeleportController.ts`' dead `!raw`
  branch.
- `packages/content/platform/content/reasons/travel/teleport-where.yaml`.
- `packages/content/tpa/src/lib/FastTravel.ts` — `boardHint()`.
- Place prose: `terminus/…/place/departure-gate-a.yaml:28`, `hall.yaml:59`, `newbie-wilds/…/hub.yaml:80`.

Acceptance: bare `teleport` at a terminal prints the transcript's line and no board; with no node, *Teleport where?*;
no player-facing string under `packages/server/src/mud` names the TPA; `command-binder-shapes` still lands both shapes.
Commit: `feat(first-hour): W3 — teleport is the act; the node says how its board is read`.

### W4 — the ticket ✅

> **Done.** As planned, with these build decisions:
> - **D26 — `setTrip` is gated `FromMixin('FastTravelMixin')`**, not `FromModule`: the caller is whatever node
>   composes the mixin.
> - **D27 — a ticket rides only if it is the Authority's own row** (`TpaPaths.travelTicket`), whole, and stamped
>   for this gate and stop. The applier writes row data through the same setters a restore uses, so a row cannot be
>   refused at hydrate; the path check is what makes a ticket some other row prints ride nothing (P24).
> - **D28 — the ticket's name carries its trip** (`setShortDescription('TPA ticket (Gate A → Hinkley Hills)')` in
>   `setTrip`), since a sheet's printed words are not in its name.
> - **D29 — the sale's fare word**: `TicketSold.fare` is `⊙12` or `nothing`, so the controller decides nothing.
> - The office's `window` detail is gone: the fixture is the window now (its keywords would have collided).
>   The city house gains `call: rota` (`lint:menu-staff`: a `fulfills` seat with no call serves nobody).
>   `lint:reachability` learns `gates:` as a citation.
> - The pack's tests stand in for `Carrying.presented` at the gate's one read (`ticketsOn`) — the test body
>   composes no `Carrying`.

Goal: money buys one ride to a stop the pass does not know; arriving records it. Decisions: D12, D17–D20.

- `packages/server/src/mud/lib/slot/Carrying.ts` — `presented()`; `lib/storage/Store.ts:898` reads it.
- `packages/server/src/mud/api/crafting.ts:665`, `platform/idea/api/CraftingLogic.ts:3898,5454` — the parameter type.
- `packages/content/tpa/src/thing/TravelTicket.ts`, `TicketWindow.ts`; rows
  `content/system/tpa/thing/travel-ticket.yaml` (extends `/platform/thing/paper`, as the coat-check ticket's row does;
  sized, a gram) ; `src/lib/paths.ts`.
- `src/lib/FastTravel.ts` — `sellTicket`; `settleFare` takes its reader; `quoteRide`'s ticket way; `ride`'s ticket
  boarding and the arrival record (D20); the *That ticket is for …* refusal; the board's *✓ ticket*.
- `src/idea/cmd/tpa/TpaTicketController.ts` and row; `tpa.yaml` gains `ticket`;
  `content/reasons/{no-ticket-office,nobody-selling,no-such-stop,cant-cover}.yaml`; the board and register controllers
  answer `no-terminal` at a window.
- `packages/content/terminus` — `content/world/terminus/city/terminal/thing/ticket-window.yaml`
  (`gates: [ …/departure-terminal-a ]`); `place/office.yaml` gains it under `props:`; `idea/budget.yaml`: `fulfills` on
  `clerk` (and a `call:` if `lint:menu-staff` asks), the window in `operatingLocations`;
  `thing/departure-terminal-a.yaml`: `boardLabel: Gate A`.
- `packages/content/test-fixtures` + `scaffold.ts` — a window in the shop for the plaza gate; the operator's serving
  seat.

Acceptance: the price the window takes equals `quoteRide(...).pays` at the gate for the same person on the meter, and
the same three accounts move by the same amounts as a ride's; a sale with nobody on shift, to a stop no gate runs to,
or beyond the buyer's means takes nothing and prints nothing; a ticket rides once, from its gate only; with the stop
on the pass the ticket is kept; a rider with no pass rides and nothing is recorded; a torn ticket, its other half, a
fresh clone and a row carrying `gateRef` ride nothing, and `setTrip` from `eval` is refused; two tickets for one trip
stack and boarding takes one; the bearer withdraw at a depot still presents its receipt. Both packs' vitest,
`test:near`, lints.
Commit: `feat(tpa): W4 — the ticket: sold at the window, taken at the gate, and the stop it records`.

### W5 — the guide, the drive, the walk, the docs

- `packages/content/wiki-starter/content/wiki/guide/new-here.md:26` (`tpa` reads the board);
  `guide/getting-around.md` (the ticket, R11).
- `packages/wire/tests/first-hour.dirty.wire.test.ts` — the nineteen steps; `DIRTY_REASON`: opens and funds accounts,
  takes seats and an office, buys and spends tickets, rides paid routes, restarts the world.
- `e2e/tests/first-hour-walk.spec.ts`.
- Subsystem docs, where a shipped sentence is now false or a new thing has no home: `fasttravel.md` (bare `teleport`,
  `register`, the stale caveat, the quote, the ticket and the window), `paper.md` (*`TravelTicket extends Sheet`*; the
  presenting read), `retail.md` (a paid service that is not a `Tariff`), `employment.md` (the hand read's parameter),
  `social-graph.md`, `exertion.md`, `banking.md`, `carrying.md`, `testing.md` (the scaffold). `CLAUDE.md`'s lines are
  left to the sweep.
- The depot's bearer step, run once (§ census). Drive record appended below.

Commit: `test(first-hour): W5 — the drive, the walk, the guide`. Then the full suite once, the MR.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `score` / `score <who>` | `score.yaml` | `PersonaMixin` `self` | the card; `glance` when composed | employers and offices load on use | `target`: `class:Agent`, `~reachable` + `~contacts`, optional |
| `tpa`, `tpa register` | `tpa.yaml` | `FastTravelMixin` **and** `TpaTerminal` statics (the most-derived replaces: change both) | routes on the terminal row | each route's node by `StuffApi.singleton` | none |
| `tpa ticket <stop>` | `tpa.yaml` `subcommands.ticket` | `TicketWindow` static, `peers` + `environment`; the window is a `props:` of the office | the window's `gates`; the seat's `fulfills`; the window in the house's `operatingLocations` — **three rows, each silent if missing** | the gate by `StuffApi.singleton(gate)`; the house by `EmploymentApi.ensureOperatorAt(<window>)` | `stop`: required string |
| a ticket ride | `teleport-destination.yaml` | `MobileMixin` | the ticket on the rider (`presented`) | the destination node, by the ride | unchanged |
| the ticket itself | — | — | row `travel-ticket`, cloned by `TpaPaths.travelTicket` | on the sale | — |
| bare `teleport` | `teleport.yaml` | `MobileMixin` | the node here | — | none |
| the reason rows | — | — | `content/reasons/…` in each pack | on use by the emit sweep | each row declares its facts |

Each has a test that would fail if its link broke: `lint:controller-rows` for the four controller rows; a unit test
that a `TpaTerminal`'s and a `TicketWindow`'s affordances contain `tpa.yaml`; a test over the shipped `terminus` rows
that the window's gate resolves, its house resolves and that house has a `fulfills` seat (the three silent rows); the
walk, which buys from Tootie.

## Acceptance-criteria coverage

| criterion | wave | proved by |
|---|---|---|
| body, carrying, money, work from `score` alone, no number for the body | W0, W1 | steps 1–4 |
| `score <anyone>` shows another player no more than `profile` did | W1 | the composer tests; step 6 |
| an author sees an NPC's full sheet; nobody else | W1 | steps 7, 8 |
| nobody refused for a reason the board did not show | W2, W4 | the quote ≡ ride matrix; **partly open: R4** |
| the fare on the board is the amount charged | W0, W2 | steps 10–11, by coin and by account |
| a ride's destination is a stop the rider can ride back to | W4 | step 17 |
| `register`, `profile` and the bare board gone; the guide names `score`, `tpa`, `tpa register` and tickets | W1–W3, W5 | steps 9, 13; **the guide's ticket words: R11** |
| money takes a player to a stop the pass does not know, once; arriving lets them ride back | W4 | steps 16–18 |

## Test & gate strategy

Unit and integration tests are named in each wave's acceptance. The full suite runs once at code-complete and once at
`/finalize`; between, `pnpm test:near`, the `tpa`, `terminus` and `platform` packs' vitest,
`pnpm -C packages/server lint:family`.

**The blocking drive** — `packages/wire/tests/first-hour.dirty.wire.test.ts`, every step `instant`, on the scaffold
(D15; its header names the two departures from the requirements: steps 10 and 16 stand at the scaffold's gate and
window). No soak drive.

| # | as | where | what it types and asserts |
|---|---|---|---|
| 1 | player | default landing | `score`: *— your Compact character*; the card; `Body fresh`; `Carrying nothing in your hands`; coin and *no bank account*; `Work none yet`; *Your standing* |
| 2 | staged (hunger; `hand` a lantern and a satchel of three) | plaza | Body equals the payload's `words` joined; Carrying names what `i` names |
| 3 | player | the bank, then the plaza | `bank open`, `bank deposit`; Money: the coin left and the balance with the bank's name (R7) |
| 4 | staged (a seat by the shipped hire; `offices:`) | hall | Work: *position at house*, and the office by its title |
| 5 | player | — | a second character on the account: the header names the first and `player compact` |
| 6 | player ×2 | plaza | `score <stranger>`: no name, glance or standing; after `introduce`, name and bio |
| 7 | player | plaza | `score <the greeter>`: the public card |
| 8 | staged (`committees: ['/world/testbed']`) | plaza; then the annex with a stood-in NPC | the first line and the whole sheet, *his*/*her* hands; in the annex, the public card only |
| 9 | player | plaza | `profile <x>`: *I don't understand 'profile'.* |
| 10 | player | the plaza terminal | `tpa`: a free stop ✓, a priced stop ✓ with its parts line summing to its fare, a stop not on the pass ✗ with the words; the stops are on the map |
| 11 | player | plaza → hall | coin before and after differ by the board's fare; again by account; nothing is recorded |
| 12 | player | the hall terminal; then the annex's | `tpa register`: *records*, then *already*; at the departures-only one, the refusal |
| 13 | player | the plaza terminal; then away | `register`: *I don't understand 'register'.*; bare `teleport`: *Teleport where?* naming `tpa`; away, without it |
| 14 | staged (phone and card taken) | the plaza terminal | `tpa`: the no-pass line and every fare; `tpa register`: the refusal |
| 15 | staged (no coin, an empty account) | the plaza terminal | the priced stop reads ✗ *you can't cover it*; `teleport` there is refused and the gate's charge is unchanged |
| 16 | player; a second wire character hired into the serving seat and clocked on | the shop's window | `tpa ticket <a stop not on the pass>`: the line; `i` shows the ticket; coin fell by the board's fare for that stop; the seller clocks off: *Nobody's selling tickets right now.*; a stop no gate runs to; a fare beyond means |
| 17 | player | the plaza terminal | `tpa`: that stop *✓ ticket*; `teleport <stop>`: *You hand over your ticket.*, the ride, *Your pass records <stop>.*; `i` has no ticket; ride back and out again on the pass: nothing said |
| 18 | staged (`hand` a second player a bought ticket; a ticket for the plaza gate carried to the hall's; a third with no pass) | the terminals | the second rides on it; at the wrong gate, *That ticket is for …* and the ticket is kept; the no-pass rider arrives and their pass, restored, does not have the stop |
| 19 | staged (`restartWorld`) | — | a held ticket is still held and still rides; the stop recorded by a ticket ride and the one by `tpa register` are both ✓; Money and Work read as before |

Each checkpoint is made to fail once before it is trusted (B2).

**The browser walk** — `e2e/tests/first-hour-walk.spec.ts`, once at code-complete, in the shipped places: in the
lounge, `score` and the shelf's BODY row say the same words and the glance reads as a column; a roster row's click
sends `score`; `tpa` at the lounge terminal; `look terminal` shows the same board; ride to the city; at Gate A, `tpa`
shows a free stop, the Crossroads with its parts, and Hinkley Hills ✗ with its words; up to the ticket office,
`tpa ticket hinkley` from Tootie; back at Gate A the board shows *✓ ticket*; ride; *Your pass records Hinkley Hills.*;
ride home on the pass; bare `teleport`. If a new character's coin cannot cover Hinkley's fare, the walk's character is
funded by the harness; if e2e cannot fund one, those steps become a second wire file that names Terminus and
`lint:wire-content`'s ceiling moves by one test-only file, stated on the MR.

## Risks & opens

- **R1–R3** are needed before W2 (the ✗ words, the parts) and W4 (the ticket's text and reach) can be called done.
- **D11 changes registration** to need a carrier; two shipped drives register before being handed a card.
- **The author's read follows the NPC, not its row** (the requirements' *stands in*): a cast member who walks onto
  ground someone else holds is read in full there, money included. Put to the owner with the plan.
- **A ticket's price is the buyer's.** Mana is priced by the traveller's own mass (`relocationCost`), and a bearer
  ticket may be ridden by someone heavier or carrying more. The gate draws what the ride really costs; the money was
  settled at the sale. The difference is small today and is the gate operator's.
- **A ticket is always on the meter**, so a buyer set to channel their own sees a lower fare on the board than the
  window asks. The window's line states its price.
- `quoteSettle` must be the same code as `settle`'s preconditions, `cred.authorize` included. If the extraction cannot
  be made without touching how a settlement posts, stop and re-plan W0's banking half.
- `Store.presentedReceiptIds` filters by edition after the walk; moving the walk must not change which sheets a depot
  sees. The depot's bearer step is the proof.
- `settleFare`'s payee is the operator at the **gate**; the window is a different fixture of the same house in
  Terminus and need not be elsewhere. The sale pays the gate's operator; the window's house is asked only who serves.
- A room with both a terminal and a window gives `tpa` two sources; none ships. The controllers answer whichever the
  dispatcher hands them and the row for the other.
- A channeled ride can still be refused at the gate for want of mana (R4).
- `score me`; the label column's font (D8); the reconcile and the removed controller rows (P22); whether the applier
  writes a non-authorable field from a row (P24); `lint:menu-staff` on the new `fulfills` seat; the scaffold's
  operator with Terminus absent (`tools/wire-indifference`).
- Soaked or burnt, a ticket is gone, as any paper. Nothing refunds it.

## Deferred seams

- The starting ticket, a ticket given by an NPC, other carriers, mass pricing → fast-travel-slate § *Carriers, tickets
  and mass*. The attach point is `sellTicket`'s tail: minting without the settlement is a second, gated door there.
- `procure card` at the window, under `tpa` → fast-travel-slate; `TicketClerk` then affords nothing and goes.
- `route` showing a TPA hop's needs: `quoteRide` is the read → fast-travel-slate.
- A read-ahead for a channeled ride → fast-travel-slate.
- More `score` views as options over `ProfileGlance` → go-live-slate.
- The fare reform's three parts and the supply owner's mana (R2) → fast-travel-slate § *Whose mana*.
- *Who serves here* off `CraftingApi`; the bank tier's gate on an authored character's balance →
  api-normalization-slate Part 8.

## Critical files

1. `docs/requirements/first-hour-requirements.md` — the surface; every string.
2. `packages/content/tpa/src/lib/FastTravel.ts` — `renderDepartures`, `ride`, `settleFare`, `registerFor`.
3. `packages/server/src/mud/platform/thing/Sheet.ts`, `Ticket.ts`; `lib/retail/HeldGoods.ts:228`;
   `lib/storage/Store.ts:890-915`; `docs/subsystems/paper.md`.
4. `packages/content/tpa/src/thing/TpaTerminal.ts`, `TravelCard.ts`; `src/idea/cmd/tpa/ProcureCardController.ts`.
5. `packages/content/terminus/content/world/terminus/idea/budget.yaml`,
   `…/city/terminal/place/office.yaml`, `…/thing/departure-terminal-a.yaml`;
   `packages/content/terminus/src/city/terminal/agent/TicketClerk.ts`.
6. `packages/server/src/mud/lib/employment/Employed.ts:519-560`; `platform/idea/api/CraftingLogic.ts:355,3898`;
   `platform/thing/Tariff.ts:500-520`; `docs/subsystems/employment.md` § *A fulfilling hand*.
7. `packages/server/src/mud/platform/idea/api/ProfileLogic.ts`, `api/social.ts`,
   `platform/idea/cmd/social/people/ProfileControllerBase.ts`.
8. `packages/server/src/mud/platform/idea/api/BankingLogic.ts` — `cashOnHand` (`:528`), `canSettleImpl` (`:1462`),
   `settleLegs` (`:1498`), `balanceOf` (`:2916`).
9. `packages/server/src/mud/lib/travel/TravelNode.ts`; `platform/idea/cmd/movement/Teleport*.ts`.
10. `packages/server/src/mud/lib/creature/Creature.ts:401`; `packages/client/src/components/frame/Shelf.tsx:351`;
    `platform/idea/cmd/perception/QueryController.ts:306`; `lib/slot/Carrying.ts`; `lib/encumbrance/LoadBearing.ts:389`.
11. `packages/wire/src/harness/scaffold.ts`, `session.ts:210`; `packages/content/test-fixtures/pack.yaml`.
12. `docs/subsystems/response-envelope.md` § `refused`; `command-spec.md` § subcommands; `fasttravel.md`; `access.md`;
    `retail.md`; `docs/slates/engine/fast-travel-slate.md` § *Carriers, tickets and mass*.

## Drive record

`packages/wire/tests/first-hour.dirty.wire.test.ts`, on the testbed (D15): terminals at the plaza (the departure gate:
the works free, the hall priced with a surcharge, the yard unknown to a fresh pass), the hall, the works, the yard and the
annex lot (departures only); the shop's ticket window, served by a wire character hired into the transit house's
ticket seat. Each place stands its terminal up by `props:` (the Terminus gate's own pattern; `seatIn` alone loads
nothing). `test-fixtures` depends on `tpa` now.

What the drive found (each fixed, then re-driven):
- **The board ate `<stop>`.** It went out through `Mml.fromMarkup`, so `teleport <stop>` printed as *teleport* — the
  shipped board's *`teleport <destination>`* had the same defect. `tpa` and `look <terminal>` escape it now.
- **A ticket row read `free`** (and its parts line `⊙0`): the board showed what boarding takes, not what the ticket
  cost. It shows the meter's price now (*⊙5 ✓ ticket*), as the requirements' transcript does.
- Run 2's step 16 hung on `write EPIPE` from the database under a load average over 100; it did not recur.

**Result: 19/19 green** (2026-12-10). Run 4 on a fresh database: 17/19, the two red were the drive's own (naming a
stranger by handle; asserting a ticket the buyer had given away); runs 5–6 reused that world for those drive-only
fixes, step 19's restart included. Each checkpoint was seen red at least once across runs 1–4 for a real reason or a
drive defect (B2). Steps 10 and 16 stand at the Plaza Gate and the shop window, not Gate A and the Terminus office
(D15); the walk does those at /finalize. The `hundredth` and `aether-devices` drives' `tpa register` steps (D11) were
not re-driven here. No soak drive.
