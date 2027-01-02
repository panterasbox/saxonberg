# Fast travel (the Teleport Authority)

> ⭐ **Since the Exchange build (MR !742):** clearance lives on the
> traveler's LINE at the Exchange. `tpa register` writes it there, and since
> the first-hour build (D11) it too needs a carrier showing the line to the
> terminal, as `teleport` on a pass does — a
> phone, an implant, or the travel card, which is now a carrier
> (`LineCarrierMixin`, `manifestsAs: none`) that shows the line to a travel
> node and nothing else. A lent card rides on the borrower's clearance; with
> no carrier the ride refuses `travel-no-carrier`. ⭐ Only a player has a line,
> so anybody else who bears a card rides on it alone, to any stop (alpha-money
> W9: a carter with his house's goods), and his fare is a line in his own
> ground's book ([banking.md](./banking.md), `comesBackTo`). The fare reads the line the
> terminal is shown (`Charge.reader`). See [exchange.md](./exchange.md).

The teleport-based transit network — content-named the **Teleport
Authority (TPA)**. A directed graph of public **terminals** you teleport
between, gated by a **scan-to-register** credential and now **powered by
mana it has to buy**. Distinct from [locomotion](./locomotion.md)
(physical room-to-room movement) and from [boundary](./boundary.md)
exits: fast travel is discontinuous hops across an authored network, not
stepping through a door.

### Why teleport, and not a train

*Teleport, not conveyance* is load-bearing, not flavor: the network
connects places that are not physically connectable. A tube or a train
reaches only what shares its continuous ground, and this world is
deliberately un-genred (see [design-philosophy.md](../design-philosophy.md))
— a fantasy campus, a pocket-universe lounge and a frontier crossroads
share no ground to lay track on. Only a discontinuous hop can stitch them
into one transit map, which is why the network rides a spell rather than a
vehicle, and why the departures board is *allowed* to list places that have
no business on the same map. That incongruity is the un-genre promise in
walkable form — the network's reach is the thesis made navigable.

## ⭐ What the TPA reform changed, and why

Teleportation used to be free, distance-priced by an author's intuition,
and structurally the kernel's. Three things moved:

1. *(2026-12-11: the mana keeps the lift; what a rider pays is the operator's fare per place on the plate, averaging the
   lift — [arcane-science.md](../arcane-science.md) § the ruling.)* **Teleportation is a SPELL** whose price is physics. `m·g·Δh`, and
   **distance appears nowhere in it** — the hard part is *specification*,
   not distance, so the spell's authored `cost` prices the survey and the
   physics prices the lift. See [magic.md](./magic.md) and
   [arcane-science.md](../arcane-science.md).
2. **The network is a UTILITY selling a capability its customers do not
   have.** It runs on mana, from a cell or a city line or a traveler's
   own reserve, and it resells that mana at its cost basis — so a
   frontier post on bought cells quotes a dearer ride than a city gate on
   the line, and nobody tuned that number.
3. **The NETWORK is not the kernel's — but the VERB is.** The works live
   in the `tpa` capability pack (`/system/tpa`); the socket lives in
   `arcana` (`/system/arcana/lib/ManaPowered`); the kernel keeps the
   physics (`MagicApi.relocationCost`), the cast pipeline, and the
   `teleport` verb itself.

   ⭐⭐ **You must not need the Teleport Authority to teleport.** Moving
   yourself around inside an extent you hold is *authorial authority* —
   the same authority that lets you edit the place — and casting a
   working that relocates you is *magic*. Neither is a transit network's
   business, and neither may stop working because a content pack is
   absent. The reform got this wrong on its first pass: the whole verb
   moved into the pack, so on a platform-only boot a privileged person
   had no way to move at all, and `AuthorMixin` — a KERNEL mixin — was
   left naming a pack's view.

   So the verb is kernel and the network is a pack's, meeting over the
   **`TravelNode` protocol** (`lib/travel/TravelNode.ts`) — plain data in,
   plain data out, never an import. ⭐ Since controllers-are-io D8a it is
   a protocol mixin: the tpa pack's `FastTravelMixin` composes
   `TravelNodeMixin` (`_mixinKind = 'protocol'`, refusing defaults) and
   `teleport` asks `MixinApi.isTravelNode` instead of probing `ride` and
   `renderDepartures`. Water's `SupplyReporting` is the
   same seam — a waterworks is read by the shape it answers, and the
   asker never names its class.

## Where the code is

| | |
|---|---|
| `packages/server/src/mud/lib/travel/TravelNode.ts` | **the seam** — the shape a travel network answers, declared in the kernel |
| `packages/server/src/mud/platform/idea/cmd/movement/TeleportController.ts` | **the verb** — free movement + the anchored spell, delegating the ride; bare `teleport` is `TeleportBareController` (*Teleport where?* + the node's `boardHint()`) |
| `packages/content/tpa/source/lib/FastTravel.ts` | the node mixin — routes, board, timetable, `boardLabel`, `priceRide`/`quoteRide`, `sellTicket`, and `ride()`: everything the NETWORK decides |
| `packages/content/tpa/source/thing/TpaTerminal.ts` | the concrete terminal: a node that runs on mana |
| `packages/content/tpa/source/thing/TpaBooth.ts` | ⭐ **the booth** — an optional enclosure a console stands in: one at a time, the house rule's clocks, the street's words ([The booth](#-the-booth--the-standard-stop)) |
| `packages/content/tpa/source/thing/TravelCard.ts` | the carryable instrument |
| `packages/content/tpa/source/thing/TravelTicket.ts`, `TicketWindow.ts` | the one-ride paper ticket and the fixture that sells it |
| `packages/content/tpa/source/idea/cmd/tpa/` | `TpaBoardController`, `TpaRegisterController`, `TpaTicketController`, `ProcureCardController` |
| `packages/content/tpa/content/` | `tpa` (bare · `register` · `ticket`) + `procure card`, the card, the ticket, the Authority |
| `packages/content/arcana/source/lib/ManaPowered.ts` | the socket every mana-powered device draws from |
| `packages/server/src/mud/api/magic.ts` | `relocationCost` — the kernel's `m·g·Δh` |

⚠ A pack cannot add to the kernel's `Mixins` registry, so narrowing is
`MixinApi.isActive(x, FAST_TRAVEL_MIXIN)` against the exported marker,
not `MixinApi.isFastTravel` (which is deleted). The terminal rows keep
their `/world/**` paths — **a terminal belongs to the locality it stands
in; the mechanism belongs to the system.**

## The two halves

**`FastTravelMixin`** (`lib/fasttravel/FastTravel.ts`) — a **node**
(a TPA terminal): a public-room fixture (a `Thing`) that routes to other
nodes. It owns a **directionality** (`arrival` / `departure` / `both`),
a directed set of **routes**, a **selected destination** (state), an
advance policy, an inert `status` seam, and `getArrivalRoom()` (where
travelers land — the node's own container).

The concrete `TpaTerminal` (`/system/tpa/thing/TpaTerminal`) renders this
directionality as a **diegetic status light** — the *color of the
terminal's name* in a room listing (purple both-ways / blue arrival /
red departure / gray out-of-service), via a `getPresentationMml`
override that wraps the name in a `<color>` tag (see
[message-rendering.md](./message-rendering.md)). The color carries the
meaning; the long description spells the same condition out in words
(the non-color-alone channel) on a deliberate `look`. The reform added
**amber** — running, but short for *this* ride — and made the gray
band mean something (below).

⭐⭐ **`LoungeTerminal` is gone.** It was a subclass carrying exactly two
overrides: a board label, and a `getArrivalRoom()` that was already
redundant (the row's `seatIn` stands the
terminal IN the live Warren host, so the generic `getContainer()`
already answered). `FastTravelMixin` gained an authored `boardLabel`
instead — a bespoke string is content, not a class — and the equivalence
test was written *before* the delete, not after.

**The credential** is now a `travel` **record** held in a
`CredentialWalletMixin` holder (the unified credential substrate — see
[credential.md](./credential.md)): a registered-node set plus the
register/authorize surface. The holder is base-agnostic, so it composes
around two bases — the Thing/Idea symmetry of the three-base capability
model (see [augmentation.md](./augmentation.md)):

- a carryable **`TravelCard`** `Thing` (`/system/tpa/thing/TravelCard` =
  `CredentialWalletMixin(Good)`) — a bearer **instrument**, never a
  clearance store (see **Identity-bound clearance** below);
- the born-with **`WalletApp`**
  (`CredentialWalletMixin(AetherHostedMixin(Idea))`) — the one wallet app
  injected into the avatar's aether attunement by
  `Avatar.installDefaultLoadout`, holding the `travel` record alongside
  `payment`. This is the **identity holder**. The `AetherImplant` confers
  attunement only and composes no credential mixin.

## Identity-bound clearance (the card is an instrument, not a passport)

Travel **authorization** — the registered-node set — is a structural
property of the *traveler's identity*: it is read from and written to the
actor's own **aether-hosted wallet** only, never a carried, transferable
card. The split is deliberate:

- **Instrument gate** ("do you have the means to use the TPA at all?") —
  the MQL `reachable` pool filtered on `isCredentialWallet` + a `travel`
  record. A carried `TravelCard` **or** the born-with implant satisfies
  it, so onboarding and the un-implanted are never stranded.
- **Clearance** ("are you cleared for *this* destination?") — a direct
  single-object read over the actor's own `getHostedApps()` (one
  level), so clearance is bound to *who the actor is*. `tpa register`
  writes here; `quoteRide`'s `isRegistered` check (the ride and the
  board's ✗ *not yet* both ask it) reads here.

The identity read is the reachable walk's self-hosted leg in isolation —
identity-only, single-level, a plain read on one object (project
doctrine: single-object reads are direct). The security property is
**structural, not scan-order**: handing a loaded card to another player
confers no clearance they didn't already hold on their own identity (the
card's own registered set is never consulted for authorization). The
`TravelCard` keeps a floored `travel` record purely so it satisfies the
*instrument* gate.

*Edge (documented, not engineered around):* an un-attuned actor with no
hosted wallet has no identity clearance store; `tpa register` refuses
(*You carry no travel pass to record onto.*), and the ride is refused as
not-registered.
Effectively every player avatar is attuned and carries the born-with
wallet.

## The network model

- **Directed routes, per-terminal authoring.** A `TravelRoute` is one
  directed edge: a destination **node by singleton path** (`ref`) plus an
  optional per-route world-clock **timetable** (`departures`). Routes are
  an **instruction field** (`routes`) applied once at hydrate. Whoever
  places a terminal wires its destinations (like authoring an exit); the
  MUD-wide network is the sum of those choices — **no central planner.**
  Not all-to-all; you travel only where a terminal routes.
- **The node is its own source of truth.** Every destination read goes
  off the **live destination node** (`StuffApi.singleton(route.ref)`),
  never off template data. A node's network identity is simply its own
  singleton path; the registered set is a set of those paths.
- **Cascade load.** `armNetwork()` resolves each route's destination to a
  live singleton, which cascades — the whole reachable network loads from
  a single boot-manifest root.
- **Public infrastructure, last mile on foot.** Terminals live in
  lobbies / stops / hubs, never private/instanced space. You fast-TP to
  the dorm lobby, then walk to your room. (Authoring discipline, not an
  engine rule.)

## Targeting and the departures board

- **`teleport <keyword>`** — the raw token is matched **locally** against
  *this* node's routes (`resolveRouteByKeyword`, a live keyword read off
  each destination node), **not** MQL world resolution. Ambiguous keyword
  → asks for specificity; no match → "no route here goes to …".
- **`tpa`** at a node renders the **departures board**
  (`renderDepartures`) — a live, viewer-aware list of routes, each with the
  whole fare this reader would pay now and whether they can go (see
  [The board, the quote and the ticket](#the-board-the-quote-and-the-ticket)),
  the now-boarding marker, per-route times, and a line saying **which way
  this viewer's mana will be paid for**. Bare `teleport` no longer reads
  it (first-hour W3): it answers *Teleport where?* plus the node's
  `boardHint()`, so the kernel's verb names no network.

  ⭐⭐ **The board is a public timetable, not a boarding pass** — it
  renders for EVERYONE, before any clearance read (D9/AC15); a reader with
  no pass is told so under the title. This closes a defect the doc carried
  from 2026-08-01: the board was unreachable from a bare `teleport` for
  its whole life, for two independent reasons. An extent-holder
  self-powered past the TPA fork before it ran, and an unregistered
  traveler was refused by the registration gate before it rendered — so
  the only people who could see the routes were the ones who already had
  them. The TPA reform fixed it by deciding on "was a keyword typed"; the
  first-hour build gave the board its own verb under the Authority's
  noun.
- **Destinations are named by covering Locality (D13).** The board shows
  each destination's covering-`Locality` name via
  `FastTravel.getDestinationLabel()` — in order: the authored
  **`boardLabel`** when set, then resolve the node's arrival room's
  address (`AddressApi.resolveLocalityFor`) → `Locality.getName()`, then
  the terminal's own presentation. The lounge authors `boardLabel: The
  Lounge` because its Warren host carries no stable address for the walk
  to land on. Display-only: **keyword targeting stays on the
  terminal's authored `keywords`** (`teleport terminus`/`crossroads`/`lounge`),
  not the multi-word Locality name. The three board Localities (Terminus /
  The Lounge / The Last Counted Mile) are seeded under `seeds/lib/address/`
  so `AddressRegistry.onCreate` warms their prefixes at boot.
- **Selection** is node state: `selectedDestinationRef` (defaults to the
  first route). A keyword sets it; the timetable can flip it.

## The verbs

**`teleport`** — **the KERNEL's verb**
(`platform/idea/cmd/movement/TeleportController.ts`,
`platform/cmd/movement/teleport.yaml`), afforded by `MobileMixin`
beside `go` and `goto`. One verb, and a fork order that decides which of
four things you meant:

```
both endpoints in one extent you HOLD → free, no network, no magic
at a travel node, a stop named        → the node's ride
nothing named                         → "Teleport where?" (+ the node's boardHint)
otherwise, a destination named        → the anchored spell
```

⭐⭐ Forks **1 and 4 are kernel** and run on kernel capabilities alone;
fork **2 is the network's**, reached over the `TravelNode` shape, and
fork 3 asks a node only for its one line of words. ⚠ **A
node does not GRANT the verb** — it adds the ride to a verb everybody
already has. That is what lets a privileged person teleport in a world
with no travel network installed. The board is the network's own verb,
`tpa`; bare `teleport` (`TeleportBareController`, its own view) refuses
`teleport-where` and prints the node's `TravelNode.boardHint()` when one
answers (the TPA's hint names `tpa`; the mixin's default is `null`), so the
kernel names no network.

⚠ **Object relocation is not here.** `teleport --target` became the
kernel's **`goto --subject`**: authorial tooling must not evaporate when
a content pack is absent, and one verb meaning two unrelated things
depending on who typed it was the wrong shape anyway. `goto` was already
in the author category and already did the focus walk.

Only `requiresAnimate` is verb-level. The two TPA-shaped validators
(`requiresTravelCredential`, `mustBeAtFastTravelNode`) were **deleted**
with the pack cut: they lived in the kernel's validator directory, which
is exactly where a capability pack's preconditions must not live, and the
controller re-checked both redundantly on every call.

### 1 · Free movement inside an extent you hold (D11)

Both endpoints inside ONE extent you hold ⇒ the hop is free: no mana, no
fare, no registration, no terminal.

⭐ **The frame is AUTHORIAL AUTHORITY, not privilege.** The same
authority that lets you edit the place lets you be in it — *moving around
inside what you author is not a journey.* Cross the boundary and it is
the TPA like everyone else, and the wizard axis (code trust) buys no
movement at all.

⚠ A **use-grant is not authorship**, and it is excluded *structurally*:
`AccessApi.heldExtents` admits on `ParcelRecord.getOwner()` and never
reads `grants[]`, so a lease-holder gets none of this and nothing had to
be written to exclude them. See [access.md](./access.md).

### 2 · The TPA ride — `FastTravelMixin.ride()`

⭐ **Everything the network decides lives on the node**, with the pack:
the keyword match, the instrument gate, identity-bound clearance,
direction, the gate's own condition, the mana leg and the fare. The
kernel's verb knows none of it — it finds something answering the shape
and asks.

The keyword is matched **locally** against this node's routes, never
through MQL. Then `quoteRide` decides ([The board, the quote and the
ticket](#the-board-the-quote-and-the-ticket)), and `ride` acts on its
answer: **the mana leg** (below) → fare settlement (a pass ride; a ticket
was paid at the sale) — ⭐ the τ drawn is the ride's **claim** (money-sweep
D3): a fare that is declined or throws gives the τ back to the gate
(`receiveCharge`) before the ride refuses, so the gate keeps nothing it was
not paid for. The draw comes first because τ can be returned and money
taken for a ride that will not run could not → the ticket handed over, if it rides on one →
`Mobile.teleport` to the destination's `getArrivalRoom()`, **worded by
the ride** (the first jump's `cause.self` — see [The jump's words](#the-jumps-words)) →
the stop recorded, if it rode on a ticket.

⚠ The **one** refusal the kernel falls through on is
`route-not-found` — the network not going somewhere is not a refusal of
the traveler. Every other refusal is final, and is rendered in the
node's own words.

⭐⭐ **The ride issues no `prepareCast` and no `resolveCast`.** It quotes
`MagicApi.relocationCost`, draws that many τ off the gate, settles the
money, and moves the traveler. That is D10's *"the TPA is a utility
selling a capability its customers do not have"* expressed structurally:
a ride through the cast pipeline would inherit the band gate, and **the
network's entire customer base would be locked out of the network.** The
two paths share the **cost function**, not the pipeline.

### 3 · The anchored spell (D10)

At no node — or at a node whose network does not go where you asked — a
caster casts instead. ⭐ Falling through rather than refusing is the
honest order: *the terminal is a convenience, not a permission.*

**You may only teleport somewhere you can honestly be said to hold in
mind**, and there are exactly three ways to hold a place. First hit wins:

1. **an extent you hold** — you authored it. One `<extent>/**` path-glob
   seed per held extent, each through `MqlApi.resolveMany`. This is what
   `CommandLogic`'s `tries` loop does with a view's static `scope:` list;
   the difference is that the list is computed PER ACTOR, which a static
   YAML `scope:` cannot express — hence controller-side.
2. **a registered node** — you physically went there and surveyed it. A
   small enumerated set of template paths off the credential, matched by
   keyword against each live node. No MQL, no scan.
3. **current scope** — `here`, then `peers`, then `reachable`.

⚠⚠ **There is no fourth anchor, and never a `world:` seed.** Resolving
is not permission, and a world scan would quietly turn "somewhere you
hold in mind" into "anywhere that exists" (see
[mql.md](./mql.md) and the world-scan-perf slate). A test spies on the
SCOPE ARGUMENT across every branch including the miss, so a future anchor
cannot slip one past.

⭐ **Ambiguity is a FAILED SPECIFICATION, never a disambiguation prompt.**
"Which of these did you mean" is the engine admitting you did not hold
the place clearly and then arriving anyway — and specification is the
whole difficulty. The view carries `onExcess: error` so no other path can
silently pick a winner, and the specification is checked BEFORE the
faculty gate: a vague name is a failure about the place, not about you.

The anchored hop **refuses a short pool** rather than overchanneling
into strain. Overchanneling is a fair price for a firebolt you chose to
force; paying it to travel would make strain the ordinary cost of getting
anywhere.

ⓘ Two front doors, deliberately complementary: **`cast teleport` is
see-it-and-go** (arcana's verb, the ordinary `reachable` scope, a hop
across a room you are looking at); **`teleport` is the anchored door** —
the long hop to somewhere you are not. One spell row, one cost function,
two grammars.

**`tpa`** (`system/tpa/cmd/tpa/tpa.yaml`) — the Authority's own acts,
under its noun: bare `tpa` reads the board, `tpa register`
(`TpaRegisterController` → `FastTravel.registerFor`) records the terminal
here onto your pass, `tpa ticket <stop>` buys a ticket at a window (below).
**Contributed by the terminal itself** (and by a `TicketWindow`), so it
surfaces only where the network is; `help tpa` explains it everywhere.
Registering is arrival-capable nodes only (*This terminal only sends —
there's nothing to record.*), the acting person only, **free at every
node**, and needs a pass — the line shown by something carried (D11); the
bare `register` verb is retired.

⭐ `teleport` used to be afforded only by `AuthorMixin`, so the
"unprivileged TPA ride" the controller always documented was reachable
by authors and nobody else. It is on `MobileMixin` now — a movement
verb, afforded to anything that moves.

## Unlock = scan-to-register

You reach a node **by other means first** (walk, story), `tpa register`
your pass at it to add it to your allowed set, *then* you can fast-TP to
it. Explicit, diegetic — not auto-unlock. The one other way in is a
**ticket**: arriving on one records the stop (below). `quoteRide` checks
`isRegistered(ref)` before traveling and, with no ticket for the trip,
refuses with *that stop isn't on your pass yet — reach it once on foot and
`tpa register`, or ride there on a ticket*.

**Born-with floor:** every credential is born registered for the nodes
the **authored** `fasttravel.bornWithNodes` names — **the lounge terminal
alone** (fast-travel-slate § Ticket agencies item 5, the owner 2026-12-12;
the panterasbox-lounge pack ships the value). The documented exception to
"reach-before-travel": the lounge has no foot path to the rest of the
world, so the free return to Dave's Bar works even for a fresh player who
never registered it. Every other stop is reached on a **ticket** — Dave's
Bar issues Market Street's by hand to its runners; the Moderators' Guild
issues Saxonberg's on joining (W11b) — and the first trip registers it. A
test that needs another stop on a fresh pass (a Terminus gate, a drive's
Saxonberg leg) sets the key in its own setup.
The floor is preserved across hydration (the `TravelCredential` record's
`fromData` unions saved entries on top of it, never clearing).

⭐ **It is authored DATA, not a code constant** (D12/AC22). It was three
`/world/**` paths hard-coded in `lib/credential/Credential.ts` — content
paths in the kernel, which is exactly what the pack cut exists to
remove. *Which* stops every traveler is born knowing is a realm decision,
so the value lives in the realm pack that owns the front door
(`panterasbox-lounge`'s `settings/lounge.yaml`); the code fallback is
**empty**, so a kernel with no teleport pack has an empty floor and is
correct rather than born registered for stops that do not exist.

## The board, the quote and the ticket

(First-hour build, 2026-12.) *We dont want people finding about this for
the first time when they're denied* — the owner. So the board states what
the gate would actually do, and money can buy the first visit.

### One price, one decision (D9)

- **`priceRide(traveler, ref, powered)`** is the arithmetic and nothing
  else: the departing gate's share of the route fee, the network fee, the
  arrival surcharge, and mana at the gate's rate (zero when the traveler
  powers the hop) — `{ gate, network, arrival, mana, total, costTau }`.
- **`quoteRide(traveler, route, spec)`** is the gate's whole decision,
  read without acting: departures · status · armed (the three
  whole-terminal reasons) · **how this traveler goes** — by pass if the
  stop is on it, else by a ticket they present for this gate and this
  stop, else blocked (a ticket for another gate, no pass, not on the
  pass) · mobile · the hop against the gate (`stateForDraw`, never
  `noteRideCost`) · and, by pass only, the fare through
  `BankingApi.quoteSettle` ([banking.md](./banking.md)). It answers
  `{ price, pays, by: 'pass' | 'ticket', powered, blocked }`; `pays` is
  what the leg will take — exact either way (one coin is ⊙0.01, so a fare
  priced in hundredths is paid exactly in cash).
- **`ride` calls the same quote**, returns its `blocked` words when there
  are any, then acts — so the board and the gate cannot disagree. Only
  the ride notes its cost on the gate (the amber light is the ride's;
  reading the board never moves it).

### The board

`tpa` asks `quoteRide` per route with no keyword. Each row is the stop's
label, its fare as `pays` (`free` at zero, else by the currency's sign,
`⊙12`), and a mark: **✓** · **✓ ticket** (you hold one for it) · **✗**
and why in words (*not yet — reach it once on foot, or ride on a ticket*;
*you can't cover it*). A reason that is the whole terminal's (arrivals
only, out of service, dark) is said once under the title instead; a
reader with no pass gets the no-pass line there and no marks but
*✓ ticket*. ⭐ **The board prices only for its reader** (money-sweep,
#260): a board shown to someone other than the person acting (a screen, a
companion's `look`) shows each fare and no money mark — no ✓, no *you
can't cover it* — because another person's money is private and
`quoteSettle` will not read it. Under the
rows: the power line, one parts line for every priced stop (*gate ·
network · arrival · mana* — the owner's 11-29 ruling, *one total with
the breakdown, so gouging is visible*), and *Ride with `teleport
<stop>`.* A route that fails to price is left out and recorded as a
diagnostic, never allowed to erase the board.

### A pass is one predicate (D11)

`traveler.presentCredential('travel', node) !== undefined` — the line,
shown to this terminal by something carried. The board's no-pass line,
`tpa register`'s refusal and a pass ride all ask it. A ticket ride does
not.

### The ticket and the window

- **`TravelTicket extends Sheet`** (row
  `/system/tpa/thing/travel-ticket`, extending `/platform/thing/sheet`) — paper for **one ride**, from a
  named gate to a named stop, paid in full when bought. A **bearer**
  ticket: whoever holds it rides, and may give it away. Its trip
  (`gateRef`, `stopRef` — persistent, stack identity, never authorable) is
  stamped by `setTrip`, gated `FromMixin('FastTravelMixin')`, which also
  names it (*TPA ticket (Gate A → Hinkley Hills)*). `ridesFrom` is true
  only for the Authority's own row, whole and stamped for that trip — so
  a torn half, a fresh clone and a sheet another row prints ride nothing
  (D17, D27). See [paper.md](./paper.md).
- **`TicketWindow`** (`/system/tpa/thing/TicketWindow`) — a fixture naming
  the `gates` it sells rides from; it affords `tpa` to its room.
  `ticketFor(buyer, stop)` finds the hand with
  `CraftingApi.fulfillingHand(buyer, window)` — somebody on shift in a
  `fulfills` seat of the house the window is an operating location of
  ([employment.md](./employment.md)) — then the first of its gates with a
  route to the stop, and that gate's **`sellTicket`**: `priceRide` on the
  **meter** (a ticket brings no mana of its own), `quoteSettle` with the
  window as reader, the fare settled to the same parties as a ride, the
  ticket cloned, stamped and moved to the buyer. The price at the window
  and the fare at the gate are the same function. Refusals are reason
  rows: *There's no ticket office here.* · *Nobody's selling tickets right
  now.* · *The TPA doesn't run to "x" from here.* · *You can't cover ⊙18.*
- ⭐ **A second office anywhere is rows**: a window naming its gates, in a
  place its house lists among `operatingLocations`, and a seat marked
  `fulfills` with a `call:` that serves there. Terminus's is the ticket
  office: the window sells Gate A's rides, the city budget's clerk seat
  serves it (Tootie on shift, or a player hired into the seat).

### Boarding on a ticket (D20)

When `quote.by === 'ticket'`: the meter, whatever the flag or setting; no
settlement; the gate draws its mana; one ticket leaves the stack and is
destructed (nothing is said — W9: the ride is its own news); the move; then,
if the rider has a pass, `destNode.registerFor(rider)` and, the first
time, *Your pass records X.* — the node tells its own rider (D12). No
pass: the ride happens and nothing is recorded. A stop already on the pass
rides on the pass and **keeps the ticket**. A ticket for another gate
refuses with *That ticket is for Gate A.* Tickets are found by
`Carrying.presented()` ([carrying.md](./carrying.md)).

## ⭐ The console, the booth, and fares per place (eternal-city, 2026-12)

**The terminal is always the console** (the owner, 2026-12-12). A **booth**
is an optional enclosure around one: `TpaBooth`
(`/system/tpa/thing/TpaBooth`, `Singleton(Booth)` — the kernel's one-person
enclosure, `/platform/thing/Booth`, since sanitation W4; a stall is the same
enclosure with a latch)
is street furniture you `go booth` into and `out` of, with an ordinary
`TpaTerminal` INSIDE it because the console's own row says so. So a rider
arrives inside the booth with no code (`getArrivalRoom()` is the console's
container), and a new booth anywhere is two rows — a booth and a console —
over the pack's two kinds (`/system/tpa/thing/kind/booth`, `…/kind/console`).

⭐ **A console knows where it stands; the street does not have to say.** A route names a console by its path, and loading it is what
brings its street up, with nobody there (`TpaTerminal.takeItsPlace`, from `onCreate`; eternal-city D4). So the row says:

- **`seatIn`** — the place, or a warren, whose main room it keeps to (the lounge's terminal). It is brought up by
  `ContainmentApi.resolveLanding`.
- **`booth`** — the booth it is in there, when there is one. The booth is an ordinary prop of its street.

A place may list its console too (`props:`), so that it is there at the first look; it is the same console, put out by
whichever gets to it. And a place somebody walks into brings the consoles that name it (the graph's `stop`
attachment, [location-graph.md](./location-graph.md)). This is the one class that places itself: the owner's direction is one
orchestration that puts things in place, for foraging, hunting and whatever else is generated, and consoles go through it when it
exists ([spawn-distribution-slate](../slates/engine/spawn-distribution-slate.md)).


- **The booth's house rule.** One at a time (the kernel `Booth.canEnter`,
  worded by the row the TPA booth names — `/system/tpa/reasons/booth-occupied`:
  *Someone is in the booth.*); an arrival who stays is asked after `arrivalWaitS` (*The
  console chimes twice: please step out.* — the occupant's one line, a
  warning before a move) and shown out `showOutWaitS` later, both on the
  **game** clock and cancelled when they leave; an inbound rider takes priority — the ride calls
  `clearForArrival()` on the destination's booth first, so an arrival never
  fails. A free-standing console (the freight console on Market Street's
  dock, the lounge's pillar) has none of this: nobody stands *in* it.
- **The lines** — the rooms', never the rider's (alpha-places W9; see
  [The jump's words](#the-jumps-words)). The ride asks its node's housing —
  `FastTravelMixin` reads its container and checks `instanceof TpaBooth`,
  in-pack. Booth: the street reads the booth kind row's words. Free-standing:
  the ride is the CAUSE and words its own move (`Mobile.teleport`'s
  `cause`): *Sasha pulls the lever at the TPA console and is gone.* · *The
  TPA console chimes, and Sasha is standing beside it.* A character's first
  jump ever says the long line once (`Environment.teachOnce('tpa.first-jump', …,
  { times: 1 })`) — the one line the rider reads.
- **Fares per place** (#283). `priceRide` returns `places`: the rider, then a
  hitched cart. Each place pays the route `fee`, its network share and the
  arrival surcharge; its mana part is the lift of that place's **nominal**
  mass — `tpa.place.personKg` (80) for a person, the first of
  `tpa.place.freightBandsKg` at or above a cart's real mass — so nobody is
  weighed for a fare, while the gate still DRAWS the true lift. `total` is
  the sum. The board shows `you ⊙n · hand truck ⊙m` after the fare when the
  reader has a cart hitched. A ticket covers the rider's place only; the
  cart's is paid at boarding; what is carried is in the rider's place.
- **The plate.** `plateMaxKg` is the CONSOLE's (a free-standing freight
  console still has a plate): a load above the last band, or a total above
  the plate, blocks with `overloaded` — *The console stays dark: the plate
  is over its load.* — before any draw or charge.
- **A cart on the TPA.** `teleport`'s `hauling: 'carry'` option (passed only
  by the ride) moves a hitched cart with its hauler and keeps the hitch, and
  the move's line says it (*…, with a hand truck.* — `Move`'s party clause
  for a jump); every other teleport still severs it ([logistics.md](./logistics.md)).
  A cart that would not fit the arrival room (`fitRefusal` — a booth, a
  small room) blocks the quote with the tape measure's reason and *The
  cart won't fit.*, before any draw or charge.
- **The location graph** reads a console's `seatIn`, which is its street and never its
  booth, so Market Street's and Saxonberg's stops stay on the map.

### Ticket agencies (fast-travel-slate § Ticket agencies)

An **agency** is a grant held on the Teleport Authority: an agent (a house, a
guild) may hand out tickets from one departure gate to named stops, to named
people. ⭐ **Agencies are documents** (alpha-places W11 — lens 2: a second
agency is one file, no code). The `tpa` pack declares the kind `tpa-agency`
(`shipped: { in-tree: agencies }`); a realm pack that wants an agency ships
**one document per agent** at `/system/tpa/agencies<agent's identity path>`
(`documents/agencies/world/lounge/idea/business.tpa-agency.yaml` →
`/system/tpa/agencies/world/lounge/idea/business`):

```yaml
from: /world/lounge/thing/terminal           # the departure gate
stops: [/world/eternal-city/thing/tpa-console]
to: { list: /world/lounge/idea/business/records/runners }   # or { seat: member }
```

The path is under the Authority's pen (`/system/tpa`), so an agent cannot
grant itself a stop; the document is read by the value class
`tpa/source/lib/AgencyGrant.ts`, which **throws** on a malformed grant (`from`
a path, `stops` non-empty, `to` exactly one of `list` or `seat`). Each reader
holds the agent and reads ONE path — no merge, no search, no boot entry.
(Retired: the `tpa.agencies` setting, first-installer-wins.)

Two ways an agency's ticket is handed over, both through the gate's one
mint (`printTicket`) and both **free only** (a ticket is one place at the
meter's price; a priced hop refuses with `agency-priced` — the agency's money
is the market run's build):

- **By hand — `to: { list }`** (Dave's Bar → its runners, to Market Street).
  `issueTicket(agent, issuer, holder, ref, opts?)` on the gate, callable only
  by an NPC handing its own ticket (the actor is the issuer and is behaved;
  never eval), to a holder standing beside it (else it throws): the issuer
  must work for (or be a proprietor of) `agent`, the agent's agency must
  cover this gate (`from`) and the stop, and the holder's identity path must
  be on the grant's list document — or `opts.joining` names that same list,
  the holder being put on it in the same act after the ticket
  (all-or-nothing). The ticket goes into the issuer's hand and across. Dave
  runs it from dialogue with the `tpa-ticket` effect, which names only the
  agent and the stop — the gate is the grant's
  ([npc-dialogue.md](./npc-dialogue.md)).
- **On joining — `to: { seat }`** (the Moderators' Guild → its members, to
  Saxonberg). The Authority's row is the pack class `TeleportAuthority`
  (`tpa/source/idea/TeleportAuthority.ts` — the kernel `Business`, composing
  `SeatIssuerMixin`), so a seat names it in `issuedBy`
  ([employment.md](./employment.md)). At a hire into that seat employment
  asks it; it reads the organization's agency, requires `to.seat` to be the
  seat and the holder to hold it (else a content error, and the hire stands),
  and asks the grant's gate — `issueOnJoining(grant, holder, ref)`, gated
  `FromModule('/system/tpa/idea/TeleportAuthority')` — for a ticket per
  stop, straight into the holder's hands wherever they are. **Idempotent:**
  nothing is issued when the holder's pass already has the stop or they
  already hold a ticket for it. The new member is told, after the admission
  notice: *A TPA ticket to Saxonberg comes with your membership.* (the
  `agency-joined` reasons row; G-W11a).

The ticket is **bearer paper** (G-W11b): handing it to a friend is play, and
it registers one stop. The first ride registers the stop on the rider's pass
for good; a member who leaves keeps the paper. A member with no pass spends
the ticket and registers nothing (G-W11c — every player is born with one).
The Authority stays an ordinary Business to the rest of the network: it is
`fasttravel.tpaBusinessPath`'s payee for the network fee and is paid into its
ground's coffers, which are the treasury (alpha-money W9).

## ⭐⭐ The gate runs on mana

A `TpaTerminal` composes **exactly what a dorm room's wall lamp
composes** — `ManaPoweredMixin` over `Slotted + Charged`. Neither is a
special case of the other, and the lamp shipped FIRST on purpose: a
capability only one class composes is a method wearing a costume (AC6).
See [magic-items.md](./magic-items.md).

Read the composition bottom-up and every layer is forced:

| layer | why it is there |
|---|---|
| **`ConduitMixin`** | ⭐ the most load-bearing find in the reform. `MagicLogic.bestConduitFor` scans the actor's ENVIRONMENT for a conduit and refuses a transfer without one — *"bare hands are a poor road for that much energy."* A terminal that composes it **is its own coupling**, so a traveler pours their pool in with no rod, no bench, and zero kernel change. Already true in the fiction: the terminal is a brass pillar, and brass conducts. |
| **`ChargedMixin`** | an impulse device *draws per use off a stored charge*. The reservoir IS the impulse shape — it is what makes `dry` mean something, what `chargeFrom` needs a shell for, and what makes three supplies three ways of filling ONE thing rather than three parallel draw paths. |
| **`SlottedMixin`** | the `battery` bay. `accepts` may only name a KERNEL `Mixins` value, so the bay takes any charged shell and `ManaCell.fitsSlot` narrows candidate-side. |
| **`ContainerMixin`** | a part that goes into a machine has to physically BE somewhere. The slot is occupancy; containment is location — the `plant`-into-a-pot order. |
| **`ManaPoweredMixin`** | the draw surface and the condition. |
| **`PersistableMixin`** | the reservoir level and the bay occupant round-trip through `holder_snapshots` and the shipped `SlottedSlice`. **No collection was added** (AC26). |

### The three supplies, and the one branch

A **cell** in the bay, a **`ManaMain`** the row names, or a **person in
contact**. All three resolve through one `resolveSupply()`, and **the
device holds no branch on which answered** (AC8). The contact arm routes
through the shipped `chargeFrom`, which already refuses a non-caster —
so AC12's negative half falls out with nothing written: a non-caster
holds no reserve at all, because `installArcaneReserve` returns early
for one.

### The condition, and why there are two reads

`status` used to be a persisted string that **nothing ever wrote**: an
author could gray a light and no mechanism in the game could. It now
DERIVES from `supplyState()`, in the shipped six-word supply vocabulary
(`dry` · `cut` · `frozen` · `fouled` · `off` · `overdrawn` — see
[watershed.md](./watershed.md), whose `SupplyState` this is the second
speaker of). ⚠ The vocabulary is **imported**; `SupplyReporting` is
deliberately **not implemented**, because `AnalyzeWaterController` reads
that shape structurally and doing so would make `analyze water
<terminal>` work by accident.

Two reads, and folding them is how the light ends up lying:

- **`supplyState()`** — the **stock** question. Knows no amount. This is
  what `getStatus()` and the light read.
- **`stateForDraw(tau)`** — the **transaction** question. Can it cover
  THIS ride?

### The arming floor, and the three bands (D8b)

`armingFloorTau` is a **separate fact** from `drawMode`: a wall lamp
authors `0` and is purely impulse; a gate authors a real floor and is
both. Nothing about `drawMode`'s meaning changes.

| band | light | what happens |
|---|---|---|
| below the floor | **gray** | `dry`. The gate refuses **even a BYO ride** — below its floor it is not a gate, and there is nothing for your mana to arrive INTO. |
| armed, short for THIS ride | **amber** | `overdrawn`. Refuses an unfunded ride, **accepts one you power** — and accepts a *cheaper* ride unfunded, which is what proves `overdrawn` is a **relationship**, not a property. |
| armed and covered | blue/red/purple | it runs. |

⭐ A gate with **no traffic at all** drains to `dry` over game-time
(`standbyWatts`, reconcile-on-read — no clock, the `GrowingMixin` /
soil shape, reusing `Charge.standbyDraw` verbatim). *Absence is a cost.*
That is what gives a cell swap a schedule, and what gives the Teleport
Authority its first real job.

### Whose mana pays (D8c)

The shipped three-tier chain, not a hand-rolled `resolveSetting(…) ??
'terminal'`:

```
flag (--channel | --meter)  →  the actor's `tpa.power` setting  →  terminal
```

⚠ A sticky preference that is **invisible at the moment it applies** is
the footgun, so the departures board — already viewer-aware — carries a
line saying which way YOUR ride will go. Visible, it is a convenience.

The BYO path calls `chargeFrom` **directly**, with no spell-knowledge
gate: **fuel is not casting** (D8). `recharge <terminal>` remains the
pre-loading route and keeps its extra `transfer` gate; both land in the
same reservoir, so the outcome is the same either way.

⚠ `ChargedMixin` affords `zap` as well as `recharge`. `TpaTerminal`
overrides the static to drop `zap` — a terminal is not a wand — and a
test asserts the collector reads the **most-derived** static rather than
unioning the chain. If that ever changes, the fix is `zap.yaml` growing
`requires: [ArcaneMixin]`, which is the honest gate regardless.

## The transit-fare economy

A route carries an author-set **`fee`** (`TravelRoute.fee`, minor units;
`0` = free — the lounge↔terminus hops stay free). A paid ride **settles the
fare before traveling** (the node's own `settleFare`, by `settle`'s `any`
kind — the leg is chosen inside the primitive, so a card that throws after
posting is never followed by a cash charge; the quote already said it
would clear); insufficient funds **refuses the ride** in the
`insufficient-coin` row's words (*"That's ⊙2.00 — you have ⊙1.00."*) — no
partial charge, no τ kept, traveler not moved. A cash fare with no
local till takes the coin whole or not at all (a failed posting puts it
back). The
fare **splits the operating budgets** over banking's remittance-split seam
(the first wired consumer), and **conserves** — a fare *moves* money, only
the CB mints:

- **The city's operating budget** (the bulk) — the `Business` operating the
  **departure terminal** (the *fixture*, not the room), resolved un-spoofably
  via `EmploymentApi.ensureOperatorAt(node)` — keyed on the terminal so two
  venues sharing a room each resolve their own operator, and standing the
  Business up lazily from its own `operatingLocations` if it isn't live yet
  (see [employment.md](./employment.md); no manifest entry, no standup hook).
  Its account collects `fee − networkFee`; a paid route with no operator is an
  authoring error → refuse.
- **The TPA's operating budget** — a **network fee** to the **Teleport
  Authority Business** (`fasttravel.tpaBusinessPath`, a minimal Business
  row at **`/system/tpa/idea/teleport-authority`**: proprietor-absent
  public-infrastructure operator, empty `operatingLocations` so it never
  collides with the per-terminal fare operators, resolved by path). The
  fee lands on its operating account: it names no bank, and the coffers its
  ground cites are the Compact's, the treasury (alpha-money W9;
  [banking.md](./banking.md) § Whose coffers).

  ⭐⭐ **It governs ITSELF**, and that is what let the row move out of
  Terminus and into the mechanism pack (D1/AC21). The network crosses
  every locality it serves; a network that one of its stops appoints to
  is *that stop's* network, and the others are guests on it. So the
  appointing authority is `{kind: committee, parcel: /system/tpa}` — the
  committee over the pack's OWN extent, which **names no realm**.

  Seats fill the standard capability-pack way with nothing to build:
  that committee → the `tpa` group the manifest's title claim gives it →
  `owner: {office: prime-minister}` (the same declaration `water` and
  `arcana` make) → the PM (the founder by default) OWNS the group and
  seats its members; ⛔ owning the group is not sitting on it (the
  committee backstop is gone — wizard-axis D18). `Authority.ts` says the
  quiet part: *an authority the founder cannot satisfy is one nobody can
  satisfy on a cold box* until somebody is seated —
  which is why `committee` was already right here and a group would have
  been wrong. See [civics.md](./civics.md), [governance.md](./governance.md).

  And there is nothing to fill **yet**: `positions: []`, a
  self-regulating institution with no staff. ⭐ The **first** position is
  the one the arming floor creates — a frontier gate drains with zero
  traffic, so somebody swaps cells on a schedule, and that somebody is a
  TPA employee appointed by the TPA's own committee. It gives
  [vocations.md](../vocations.md)'s *water/sewer worker*-shaped gap an
  employer that is neither a locality nor a corpo: the first seat
  arriving with a reason rather than as scaffolding. Out of scope here;
  recorded so nobody invents a staffing model this does not need.

  ⓘ The kernel's ONE remaining piece of TPA knowledge — `BankingLogic`'s
  legacy raw `tpa` accumulator re-own — was **deleted** rather than
  moved: it was self-described migration, there are no users and no
  data, and the kernel has no business knowing the Teleport Authority
  exists. The fee is a **flat base + a percentage** —
  `min(fee, base + floor(fee × rate))`, tunable via
  `fasttravel.networkFeeBase` / `fasttravel.networkFeeRate` — the
  payment-processor shape, so the TPA **collects a non-zero fee on every
  paid ride** (a pure percentage floors to zero on micro-fares). An
  unseeded world (no TPA Business resolvable) waives the levy with a
  warning rather than blocking the ride.

**The mana charge (D8a) — and ⭐ the rate is DERIVED, not authored.**

`total = fee + surcharge + manaCharge`, where

```
manaCharge = ceil(costTau × node.manaRatePerTau())
```

and `manaRatePerTau()` reads off `getSupplyMode()`:

| supply | dial | seeded |
|---|---|---|
| the city line | `tpa.manaRate.mains` | `0.002` |
| bought cells | `tpa.manaRate.cell` | `0.01` |
| your own / none | — | `0` |

⭐⭐ **Neither number was chosen.** A cell is 6 credits for 600 τ at the
general store, so cell mana costs the operator **exactly 0.01 per τ** —
and that is what a cell-fed gate charges, because the operator resells
its own supply at its cost basis. The line is a fifth of that; the city
buys in bulk.

The consequence is legible without a gauge and is what AC13 asserts: two
otherwise-identical gates quote **different prices for the same ride**,
and the traveler can see WHY by looking at what is feeding each one. On
a **level** hop both rates round to a single credit and the mana is a
rounding error on the fare; on a real **climb** the `mgh` term dominates
and they visibly diverge.

⚠ A traveler who **channels their own** pays a mana charge of **zero**
(AC11) — you cannot be charged for mana the operator did not buy. That
is the same ride at two prices, and the difference is a physical fact
about who supplied the energy.

The mana charge is a fourth split leg payable to the **departure**
operator, the one that bought the mana.

**Arrival surcharge (destination-imposed).** On top of the route's `fee`, a
**destination node** can impose its own **`surcharge`** (`FastTravel.surcharge`,
minor units, optional like the fee) — a charge just for *using that terminal as
a destination*. The traveler pays `total = fee + surcharge` (plus the mana
leg); the board shows that whole price and, under the rows, its parts
(`priceRide`'s gate · network · arrival · mana). The surcharge is
collected by the Business operating the **destination terminal**
(`ensureOperatorAt(destNode)`, fixture-keyed like the fee), the mirror of the
fee's departure attribution — so
each end's operator collects its own charge, un-spoofably, over the same
`settle` split (departure op keeps `fee − networkFee`, TPA takes `networkFee` on
the **fee only**, destination op takes the whole `surcharge`; conserved). A
`surcharge > 0` with no destination operator is an authoring error → refuse. A
fee-0 route into a surcharged destination is charged the surcharge alone (no
network fee — the ride itself is free). Demo: the newbie-wilds crossroads
("The Last Counted Mile") levies a small **arrival toll** collected by its
frontier settlement budget (stood up by the bespoke `CrossroadsTerminal`), so
Gate A → crossroads costs `15 + 2` — Terminus keeps the fare, the frontier the
toll — while the free return leg stays free.

Both budgets **recirculate** (the city budget pays the clerk's wages — the
conserved loop; the TPA budget funds network maintenance, *deferred*). The
sink lever is a **CB drain** from a budget back to the CB (a monetary-policy
decision, *deferred*), **not** passive accumulation. Settlement is
**tender-agnostic** (D12): the fare tries the payment credential, then
**cash** — a cash fare **crosses the cash bridge** (the coin is consumed,
the equal value credited on-ledger to the city budget and split to the TPA;
supply-neutral) so the split holds either way. P&L categories `fare` /
`networkFee` (`lib/banking/LedgerEntry.ts`).

## ⭐ The booth — the standard stop

(alpha-places, 2026-12-11, merged with eternal-city's booth at the !861
merge, 2026-12-13; the design is fast-travel-slate § The TPA booth.) A
stop may be a **booth on a corner** — street furniture you step into, one
person at a time — around the ordinary console (above). Market Street's
corner and Saxonberg's Square each have one.

**A booth anywhere is two short rows and a prop line** (lens 2):

| row | extends | states |
|---|---|---|
| `<place>/thing/booth` | `/system/tpa/thing/kind/booth` (`TpaBooth`, abstract) | its paint, as a detail. Its street lists it (`props:`) |
| `<place>/thing/console` | `/system/tpa/thing/kind/console` (`TpaTerminal`, abstract) | `seatIn` the street and `booth` the booth; `keywords` (the stop's word); `boardLabel` (**required** — a vessel has no address to name the stop by); `routes`; its supply (`mainsRef` or `bornWithCell`) |

The booth kind carries the interior's words, `interiorVolume`, `open:
false` (the ribbed glass: a shut vessel keeps its light, sound and smell
in), its material, its light (`booth-tube`, an `adornments:` fixture — a
vessel is not a place, so it has no `lighting:`, and a shut booth at night
is dark without one), the two waits and the street's words.

### The house rule

The TPA Authority's house rule on its own premises (the House Rules Act);
the machine is its staff. It binds any body — nothing asks whether the
occupant is a player — and things carried in are not bodies.

- **One at a time.** `canEnter` — the walker's gate only, the kernel
  `Booth`'s — refuses *Someone is in the booth.* (the pack's reason row)
  while a body is inside. A dropped connection inside is nothing special:
  the body stays where it stands, and only the booth's own waits (if it
  arrived by the gate) or an inbound ride's `clearForArrival` see it out
  (sanitation D140 — the drop's show-out was deleted in review).
- **An arrival is never refused.** The ride clears the destination's booth
  first (`clearForArrival`, the occupant shown out) and then marks the
  arrival (`noteArrival`).
- **The waits are the game clock**, row-authored in game seconds:
  `arrivalWaitS` (the ask — *The console chimes twice: please step out.*,
  the occupant's one line) and `showOutWaitS` after it (shown out). Both
  are cancelled when the arrival leaves, and with the booth.
- **Showing out is a crossing, then the gate** (`TpaBooth`'s own,
  private). The occupant leaves by the way out (the street reads
  `shownOutWords`); a body the way refuses (asleep, seated) is put out by a
  teleport in the same words. The one
  shown out reads no line about it — the street's look says it (W9).

### The jump's words

⭐ **The rider is told nothing about having moved** (alpha-places W9) — the
booth's look says where they are. One line is the exception, a teaching
line said once: the first ride a character ever takes says *You pull the
lever. Something in the cabinet hisses, the glass tube flares white, a
chime rings out, and for a heartbeat nothing moves.*
(`Environment.teachOnce('tpa.first-jump', …, { times: 1 })` — the shipped
teach-once store, a `hints.tpa.first-jump` setting). Every ride after says
nothing to the rider; the rooms read the move's line, built from the move
([messaging.md § Movement lines](./messaging.md#movement-lines--built-from-the-move)).

What the street reads at a booth is the booth's, and every sentence but the
chime is its kind ROW's (`/system/tpa/thing/kind/booth`): `doorWords:` for
its two ways (the vessel's WAY tier, `ExitableVessel.exitWords`),
`arrivedWords` for the way out while the one who arrived by the gate is
inside, `shownOutWords` for a show-out (`TpaBooth.exitWords` picks).

| moment | the booth's place reads | from |
|---|---|---|
| a walker steps in | *Sasha steps into the TPA booth.* | `doorWords.in.messageOut` |
| they ride away | *The console chimes.* | `TpaBooth.chime()`, called by the ride |
| an arrival walks out | *The console in the TPA booth chimes, and Sasha steps out.* | `arrivedWords` |
| anyone else walks out | *Sasha emerges from the TPA booth.* | `doorWords.out.messageIn` |
| a show-out | *The console in the TPA booth chimes twice, and Sasha steps out.* | `shownOutWords` |

## Terminus — the transit hub (network content)

**Terminus** (`/world/terminus/`, its own branch = the **Terminus
municipality** owner sphere, distinct from the EU campus) is the network's
central interchange, **on University Avenue across the street from the
university gate** (a cross-branch `across` exit to the EU plaza; the
standalone University Avenue terminal is **retired**, Terminus absorbs the
campus-arrival role). Its first zone is the terminal building
(`/world/terminus/city/terminal`): a station **hall**, an **arrival gate**
(directionality `arrival` — the floor node the lounge routes to), **three
departure gates** (**A operational** with the free lounge return + the paid
crossroads line; **B and C out of service**), and a **ticket office**. It is
the first content to exercise the `directionality` feature (every prior
terminal was `both`) and the **out-of-service** band — the ride fork
reads `getStatus()` at authorization and refuses a non-operational
departure.

⭐ Since the reform, the city gates are **line-fed** (`mainsRef` → a
`ManaMain` in the gate hall) and the frontier posts — Hinkley Hills and
the crossroads — run on **bought cells** with a real arming floor and a
standing draw. That is not decoration: it is why the same hop costs
different money from different gates, and it is the content that gives
the Authority a maintenance round to staff.

The four terminals are **not** boot-manifest entries — and since the scan
sweep (2026-10-14) neither is the lounge hub: the location graph attaches
the terminal to the lounge room (it seats in the warren that room names),
and the network cascades from whichever node first
loads (a player in the lounge, or at a departure gate whose room props its
terminal). Nothing is booted to make the network exist. The three departure terminals
are never route targets, so a plain route-target cascade would never reach
them; instead each departure gate room declares `props:` its own
terminal fixture, so standing up the hub materializes every gate + its
terminal. The office's **terminal clerk** (`TicketClerk`,
"Tootie") is the city-budget `Business`'s paid employee — she **procures a
free replacement `TravelCard`** (`procure card`, the `tpa/` command
category; a card is an instrument, no fare), **sells tickets** at the
office's ticket window while on shift in the clerk seat (`tpa ticket
<stop>`, rides from Gate A — see [The board, the quote and the
ticket](#the-board-the-quote-and-the-ticket)), and receives **wages** from the
city budget at her shift boundary (the roster tick; a bounded shift so the
wage settles). `settleShiftWageImpl` gained a **worker-account guard** that
auto-provisions an NPC worker's account so the wage lands. The **paid
destination** is the newbie-wilds **crossroads** ("The Last Counted Mile",
`/world/newbie-wilds/crossroads`) — a minimal v0 (one designed landing room
+ one `both` terminal, free return), the integration anchor the deferred
newbie-wilds build extends.

New **committed non-guest** players receive a small **onboarding coin**
(`issueCash` at the char-gen commit; hard coin, no account, anti-farm ~20,
guests excluded) — spendable at the bar and the fare (both accept cash).

> ⚠ **Reseed hazard (R2) — live.** `fasttravel.tpaBusinessPath` is a
> `settings`-kind row, and that kind is **merge-missing**: an existing
> world keeps pointing at the retired `/world/terminus/city/terminal/idea/tpa`
> until an operator edits the key by hand
> (`config set fasttravel.tpaBusinessPath /system/tpa/idea/teleport-authority`).
> A fresh DB is correct automatically. Same shape as R1 below.

> **Reseed note (R1) — historical.** `SeederManager` *was* insert-only (the
> pack installer's reconcile has since replaced it), so on an *existing*
> world the repointed lounge route, the deleted UA terminal, the plaza edit,
> and the new `fasttravel.*` / `banking.onboardingStipend` AppSettings do not
> apply live: delete-and-restart the three affected `domain` rows and reboot
> (the AppSettings seeder merges the new keys on next boot). Fresh DBs are
> correct automatically.

## Timetable & advance policy

`advanceMode` ∈ `manual` / `scheduled` / `cycle`, bound to game time via
`WorldClockApi` (`armTimetable` / `disarmTimetable`, host-scoped clock
handles):

- **scheduled** — each route's `departures` (cron patterns, `HH:MM`) fire
  `selectDeparture(route.ref)` at those game times.
- **cycle** — `every(cycleInterval)` rotates the selection through routes.
- **manual** — selection only changes on a keyword.

## Persistence

**The gate's own state survives a restart.** `TpaTerminal` composes
`PersistableMixin` (a singleton, keyed on `templatePath`), and
`PersistableLogic` already captures a `SlottedSlice` plus per-mixin field
slices — so the reservoir level **and the cell sitting in the bay** both
round-trip through `holder_snapshots`, an existing collection. No
collection was added (AC26). A `ManaMain` needs nothing: it refills.

### The pass persists with the body

A stop on your pass survives a restart: since the Exchange build the
`travel` credential is on the person's line (`CredentialWalletMixin`'s
persistent `credentials`), captured into the body's snapshot with
everything else — see [exchange.md § Persistence](./exchange.md).

## Seams & deferred surface

Captured in `docs/slates/engine/fast-travel-slate.md`:

- ~~**Living infrastructure** — the `status` seam is inert.~~ ✅ **Half
  closed.** `status` DERIVES from the gate's supply now, so a gate goes
  dark for a reason the world produced: it ran out, its line was cut, its
  cell was never swapped. What is still deferred is *wear* — a gate that
  degrades from use rather than from absence — and the Authority's
  maintenance ROUND as a staffed job. The Authority owns *standard +
  health*, never topology.
- Richer targeting, fares/access tiers, and disruption events.

Two things found by driving the Hinkley Hills commute route
(2026-08-01). **The first is now CLOSED; the second still stands:**

- ~~**Nobody actually sees a departures board.**~~ ✅ **Fixed by the TPA
  reform.** The board rendered whenever no keyword was typed, before
  any clearance read, for everyone (since the first-hour build it is its
  own verb, `tpa`) — and `teleport` is afforded by
  `MobileMixin` rather than by `AuthorMixin`, so the unprivileged ride
  the controller always documented is finally reachable by the
  unprivileged.
  The design question the old note declined to answer is answered:
  **a timetable is public; a ticket is not.**

  ⚠ Worth keeping for the lesson: the defect had TWO independent causes
  and fixing either alone would have left it. One was the fork order; the
  other was that `getSelectedDestination()` falls back to the first route
  and is therefore never null, so the `if (!ref)` arm that rendered the
  board was dead code from the day it was written.
- ⭐⭐⭐ **The board is node-local; there is no network view and nothing
  takeable.** `renderDepartures` renders *this* node's routes, which is
  correct for a departures board at a gate — but it means a player can only
  learn a destination exists by standing somewhere that already goes there.
  **The ancestor solved this with a prop, not a verb**: EotL's
  `zone/null/toys/tpa/schedule.c` is a free, takeable, *disposable*
  pamphlet (drop it and *"a gust of wind picks up the schedule and blows it
  away"*) rendering an **origin-destination fare matrix** reflowed to the
  reader's terminal width, plus per-station detail that prints **the
  destination's own room description** and its normalized timetable — so
  you learn what a place is, costs, and looks like *before you have ever
  been*. ⭐⭐ It is also the **adoption incentive**: an entry object buys
  traffic from one room, a station buys a line in every schedule in the
  game. Design + the EotL reading:
  [content-declaration-slate § 6.3](../slates/platform/content-declaration-slate.md).

- **⚠ A stale terminal row silently deletes a route, and the refusal
  lies.** A terminal row that the pack reconcile leaves alone (a locally
  edited row is a *conflict*, never an overwrite — `pack status` names it)
  keeps the live network on the old list. `teleport <kw>` then answers **"no route here goes to '<kw>'"** —
  which is *also* what an unauthored route says. The two are
  indistinguishable in a transcript, and the good outcome (the
  registration gate) is the one that proves the route is really wired.
  When a route is added to an existing terminal, the row has to be
  re-seeded — content-pack reconcile does this, a bare dev restart does
  not.

## History

- 2026-12-12 (eternal-city /finalize): `issueTicket` gated to an NPC issuer beside the holder, `joining` for all-or-nothing hiring; a carried cart that won't fit the arrival room is refused before charging.
