# Chattel — per-instance ownership of movable goods

The **possession core** for movable goods (property slate Phase 0b, the
chattel half): who owns a particular Stuff instance — a torch, a lantern,
a consigned good — stored unspoofably, surviving the item moving between
containers and logging out and back. It is the **twin of the parcel
title** ([parcel.md](./parcel.md)), one cardinality down: parcels title an
ownable *extent* (a zone path); chattel titles an ownable *instance*.

## The governing invariant (inherited from parcels)

Ownership is a row in a **separate, gated registry**, stored **apart from
the editable good it gates** — never a field on the item. Same reason as
parcels: a title must not be spoofable by editing the thing it describes.
The item carries only its **identity** (a durable id); its **owner** is a
registry fact, resolved through a facade Api, with the actor derived from
execution context (never a caller-supplied param).

## `ownerOf(item) = stamp ?? parcel-extent ?? authorOf`

A per-instance **owner-stamp** overrides. Absent a stamp, a good whose
template path falls under a **parcel's extent** resolves to that parcel's
owner — so a landlord owns the fixtures in a unit they let. Absent both,
ownership defaults to the item's **author** (via the shipped
`ProvenanceApi.authorOf(templatePath)` — [provenance.md](./provenance.md)).
So an unstamped content good outside any extent resolves cleanly to its
author with **no world-wide restamp**, exactly as it did before the middle
rung existed, and only goods that have actually changed hands carry a
stamp. `null` for a good that is none of the three (engine litter). A
three-rung total chain — the parcel `ownerOf`'s (title → self-home →
state) analog.

The parcel rung keys on the **template path, not the location**, which is
what makes displacement recoverable: a fixture carried out of a unit stays
titled to the parcel, so it is theft (custody without title), never a
transfer.

> ⚠ It is built on `ParcelApi.coveringParcelOf`, **not**
> `ParcelApi.ownerOf` — the latter is *total* (it falls back to the state)
> and would make the author rung unreachable, silently retitling every
> authored good in the world.

`ChattelOwner` mirrors `ParcelOwner` so a group-held parcel is
expressible. **Read-side only**: only the `player` arm is ever stamped, so
no stored row gains a group owner.

### ⭐ Who owns a freshly made good — derived, never stamped by hand (assembly build)

A good arriving from nowhere (just minted) is titled by
`ContainmentApi.move` itself, in order: the owner of what it was **made
from** (`StuffApi.clone(row, ctx, { madeFrom })`) → the person whose
**hands** it lands in → the person **acting** in a live command → the
recorded **maker**. ⚠ A piece split off a thing is *made from* it: a page
torn out of a book, a sheet's second half, a garment's rags all pass
`madeFrom` — without it the tearer's hands would title the owner's paper
(the paper build, 2026-11-05). With none of those (a seed a plant sets, a spoil a
field hook mints) it carries no title. Custody (`followCustody`) is derived
in the same primitive on every move. `ContainmentApi.place`/`land` and the
hand-called `stampChattel` + `followCustody` pair at mint sites are gone —
see [spatial.md](./spatial.md) for the move's full sequence. A hand
`stampChattel` remains only where title is a decision, not a derivation
(a sale, a consignment, naming an animal).

⭐⭐ **A good read back from a record is not a mint.** It arrives from
nowhere too, and it keeps the title it was saved with, none included. The
restore says so to each good it reads back (`Chattel.readBack()`, transient,
callable inside `PersistableLogic` alone), and `followCustody` titles nothing
that was; so it holds whoever puts the good down and when, a kept box stood up
by its hall as much as a mug in a pocket. What a person set out for anybody
(`setOutBy`) is still nobody's after a restart, and somebody else's unowned
mug does not become yours because you signed out holding it. Until 2026-12-31
every restore ran the four rungs again, so both did change hands.

⭐ **The made-from half is `MadeFromMixin`'s** (controllers-are-io D6,
`lib/chattel/MadeFrom.ts`): `recordMadeFrom` / `getMadeFromOwner` /
`recordMadeBy` / `isMadeByProcess` compose on **`Good` and `Vessel`
only** — a made thing may carry its inputs' owner, and an animal is not
made (ranching writes SERVED). The title half keeps `ChattelMixin`, its
file and every `requires: [ChattelMixin]`; the derived title and
`ownerOfInputs` narrow on `MixinApi.isMadeFrom`, so an arriving animal no
longer reads a made-from slot it never had.

#### ⭐⭐ Who acted, when it happens later — and the communal oven (potash build)

Two cases the rungs above could not answer, both found by the potash drive
(`sell "pearl ash"` → *"That is not yours to sell."*):

- **A deferred act keeps its author.** A firing completes an hour after
  `fire kiln` returned, with no command frame. Every continuation now
  carries `causingAuthor` beside `causingCommandId` — `ScheduleApi`
  captures it at schedule time, `SchedulerRegistry` at an engagement's
  start and plants it on its completion and emission roots — read by
  `ExecutionContextApi.getCausingAuthor()`. With no command running, the
  third rung titles a fresh good to **the continuation's author**, wherever
  they now stand. A forced start (a brain's act) carries none.
- **A process mints for its contents, never its onlooker.** A pot's cake,
  a mold's cast — anything that sets when somebody READS it — is a
  process mint: `castInto` declares its maker (`recordMadeBy`, the mold's
  alone), and that decides at the first rung, **nobody included**, so the
  reader is never titled. Whose the contents were rides the liquid:
  `BulkPayload.contentsOwner`, written where titled goods become liquid (a
  hopper's leach), blended by a pour. ⭐ **The communal-oven rule**
  (owner's decision, 2026-10-21): what is made in somebody else's vessel is
  whose the CONTENTS were — your lye in the ashery's pot is your cake.
  One agreement rule (`ContentsTitle`) serves a liquid and a recipe's
  inputs alike: an untitled lot makes no claim, two owners make it nobody's.

⚠ Still open: the parcel rung below answers an unattributed good with the
CODE-maintenance title (`two-ownership-axes`); attribution flowing reaches
it far less often, and whether it should exist is its own question.

## Title is a claim, never storage

⭐⭐ **Where a good is kept is its CONTAINER's to say, never its owner's**
(persistence-model D9, 2026-11-24). A titled good is kept by whatever
kept container it is in — a player's own record when they carry it, a
kept room's record when it is set down there, a `Locker`'s when it is
checked in — and is lost with a place that keeps nothing, titled still
(ownership of a lost thing is moot, not false). See
[furnishing.md](./furnishing.md) § *Where a good is kept*.

Until then a stamped good carried a **`place`** (a room identity,
`'inventory'` or `'storage'`) and persisted owner-side in its owner's
estate, with `setPlace` / `placedIn` / `evictToStorage` /
`isOwnerPersisted` on this facade and `place` + `pin` columns on the
`chattel` row. All of it retired: `followCustody` now derives **title
only** (and, for a person setting their own good down somewhere that
keeps nothing, says the teach-once *Not kept* line — `Environment.teachOnce`,
the `hints.kept` setting), and the residency pin for a good that keeps
itself (a kept animal) moved onto its own record
(`holder_snapshots.pinned`, [residency.md](./residency.md)).

`stampedOwner()` on the good (sync) is the object-side read of the stamp.

## ⭐ What identity means for a vessel — the row is provenance, the instance is the thing

⚠ **Added 2026-08-29** (the aluminum-can review; slate
`slates/trades/aluminum-can-slate.md`). A question worth settling
before the returns/deposit work: *drink the cola — what are you left
with, and is it the same object?*

**It is the same object.** The durable identity of a movable good is its
**instance** — the `_chattelId` below — not the template row it was
minted from. For a vessel the row says **how it was produced** (`a can,
filled with cola, 0.33 L`); it is provenance, not a standing claim about
what the thing currently contains. Drinking changes the contents, not
the identity: same instance, same chattel id, unbroken chain of title.

The alternative — a filled can and an empty can as two *stored*
identities, transmuting on drain — was weighed and rejected. It is the
more intuitive shape for shopping, and the engine already gives that
feel by **derivation**: an emptied vessel counts under its vessel kind
(`vessel:can`, [bulk.md](./bulk.md)), reads as *"The can is empty."*,
and is claimable by a fill of that kind. Stored transmutation buys
nothing extra and costs a great deal — re-stamping `templatePath` is the
identity anti-pattern, and destroy-and-create severs this chain of
title, orphans any consignment listing, and invalidates live refs, on a
routine action.

⭐⭐ **The decisive case is the deposit.** A deposit exists precisely
because a vessel has value *independent of what is in it*. If drinking
destroyed the product and created a new empty, there would be no answer
to *what did you pay the deposit on* — the object paid for is gone and
the object returned was never sold. Because the instance persists, the
deposit is an ordinary escrow leg against a good whose title never
broke: you paid a deposit on **this can**, and **this can** is what you
bring back.

## The durable per-instance id (the crux)

Chattel keys on a **durable per-instance id**, minted server-side on first
stamp, that survives the persistence round-trip. `ChattelMixin`
(`lib/chattel/Chattel.ts`) contributes:

- **`_chattelId`** — a declared **persistent field** (empty until minted).
  Because it is in `fieldMeta`'s persistent entries, the drift-guarded capture/restore
  ([persistence.md](./persistence.md)) re-applies it: the id rides the
  Avatar-inventory (or consignment-shelf) snapshot, and the registry row
  is independently durable in Mongo. A stamped good, logged out and back,
  resolves to the same owner.
- **`getChattelId()`** + a **gated `_setChattelId(id)`** (chattel-logic-only —
  `FromTemplate('/platform/idea/api/chattel')`, the minting authority named directly,
  `@Final @Unshadowable`) — so the identity is server-minted, never
  forged by an author or player. (The persistence hydrator bracket-assigns
  `_chattelId` on restore — it looks for `set_chattelId`, not
  `_setChattelId`, so the gate protects only *programmatic* writes.)
- **`onDestruct` GC** — when a stamped good is genuinely destroyed
  (consumed, explicitly destructed, or culled loose in a transient room),
  it releases its registry row (a terminal `released` event). Safe to
  release unconditionally because (1) ids are UUIDs, **never reused**, so
  a leaked/stale row can never be inherited by a future clone, and (2)
  player-held goods **evacuate** (move to the room) rather than destruct
  when their host is evicted — so `onDestruct` never fires on an inventory
  item whose id is riding a snapshot, and its durable row survives the
  relog.

Composed at the **`Good`** rung — `lib/stuff/Good` =
`Chattel(Concealable(Thing))` — so every portable inanimate object gets
per-instance identity for free (pets/apartments/ranching/retail all want
it), and nothing else does.

⚠⚠ **It was on the `Thing` root until the base-class narrowing
(2026-09-29), and on `Creature` until the same build.** Between them those
two lines declared that a floor, a hearth, a shop counter, a yard wall —
and every player Avatar, Cast member, Extra, ShadeAvatar and corpse in the game
— were somebody's chattel. Nothing ever stamped one, so nothing failed:
the defect was entirely in what the classes CLAIMED, which is the
documented author surface. **Ownership of a thing you cannot carry off is
the PARCEL's** (`parcel.md`), and a person is nobody's property. On the
agent side it now composes on `KeptAnimal` and ranching's `Livestock` —
the two hosts D22 and D98's argument actually pointed at.

### Discrete goods only — and what a LOT is

The stamp is coherent only on a **discrete** instance. A `Stackable`
fungible stack is structurally incompatible — a split of a stack of five
has no answer for which unit keeps the id, and a merge equates identities.
So chattel is **discrete-goods only**: `stampChattel`/`transferChattel`/
`ownerOf` **refuse a fungible stack** (a clear no-op, not a silent mint),
its `_chattelId` stays empty, and stacks are **owned-by-possession**
(whoever holds them). ⭐ Coin is the money substrate, conserved by the
banking ledger, and bears no title at any size, one penny included: a
purse titled to whoever it was paid to met no other purse, and every
payment took a hand or a pocket of its own (#486).

⭐⭐ **A STACK cannot bear title; a LOT OF ONE can.** Read the objection
above closely: *both* halves of it are about a stack that is still a
stack, and neither survives at quantity one — there is nothing to split,
and a merge is refused outright. So the gate is `isFungibleStack`
(`Stackable` **and** `getQuantity() > 1`, or money), not `Stackable`, and it is
paired with one invariant in `StackableMixin.canMergeWith`: **a titled
stack does not merge.** That pairing is what keeps "a merge equates
identities" from ever arising, and it is why the narrowing is a
refinement rather than a loophole. An untitled stack merges exactly as it
always did.

⚠ It is not a nicety. `shelf consign` refused every stack, so a mill could weave
cloth it could never sell: a live drive of the textile chain ended on
`controller-rejected:fungible(bolt)`. A bolt is a stack **on purpose** —
`canMergeWith` is narrowed to grade + form + dye stack so two dye lots
never merge — and a good whose fungibility is load-bearing was thereby
barred from the sale layer entirely. Consigning now takes ONE unit off
the stack and titles it: the lot on the shelf is a thing with an owner,
the rest of the stack stays owned-by-possession in the seller's hands.
See `ShelfConsignController`.

## The trio (mirrors the parcel trio)

- **`ChattelApi`** (`api/chattel.ts`) — the thin gated facade:
  `ownerOf(item)`, `stamp(item, owner)`, `transfer(item, newOwner)`,
  `release(chattelId)`. Resolves the logic singleton via
  `StuffApi.singletonSync` + `HotReloadApi`. Actor context-derived.
- **`ChattelLogic`** (`platform/idea/api/ChattelLogic.ts`, `/platform/idea/api/chattel`,
  `extends ApiLogic`) — the `ownerOf = stamp ?? parcel ?? authorOf` chain, the
  stack-refusal invariant, and the **pure degrade** when no registry is
  live (the author fallback still resolves; mutators no-op). Gated
  `FromModule('/api/chattel#ChattelApi')`.
- **`ChattelRegistry`** (`obj/ChattelRegistry.ts`, `/platform/idea/registry/ChattelRegistry`)
  — the singleton index (`chattelId → ChattelOwner` Map over the `chattel`
  collection) + the mint-a-fresh-id seam; the **sole writer** of `chattel`
  / `chattel_events`. Every method gated
  `AnyOf(FromModule('/api/chattel#ChattelApi'), FromTemplate('/platform/idea/api/chattel'))`.
  Warmed at boot via a `bootstrapManifest` entry (`onCreate` rebuilds
  the index from the collection), and read again after the nightly wipe
  (`ChattelApi.rebuildIndex`, the wipe's alone), or a good would stay a wiped
  owner's until a restart. A title written while the rows are read stands
  (sweep-2 D235): what the read brings back for it is older.

## A bound title (aether-devices, 2026-11)

A title can be **bound**: `good.stampChattel(owner, { bound: true })`
writes `bound: true` on the `chattel` row and the registry keeps the id in
a bound set (rebuilt from rows at boot). A bound title **never moves**:
`ChattelLogic.transfer` refuses it with reason `bound` — the one chokepoint
every transfer passes — and a re-stamp to anybody else is refused the same
way. `good.isTitleBound()` is the sync dry read. The callers that move
money or goods before a transfer ask it first, so a refusal is never
discovered after the money moved: `Stock.buyFrom` (the house buying),
`ConsignmentShelf.consignBy` (`shelf consign`), and `repossess` (a bound
good is skipped). The first bound good is the starter phone — worthless to
anyone but its first owner ([aether-devices.md](./aether-devices.md)).

`title transfer <good> to <player>` hands on an unbound good's title (not
the good itself) with the recipient's consent; a stack carries no title.

## Storage

- **`chattel`** (`ChattelRecord`, `lib/chattel/ChattelRecord.ts`) — the
  rebuildable current-state row: `{ chattelId, owner: ChattelOwner,
  titledAt }` (its `place` and `pin` columns retired 2026-11-24).
- **`chattel_events`** (`ChattelEvent`, `lib/chattel/ChattelEvent.ts`) —
  the append-only chain-of-title: `mint` | `transfer` | `released`, one
  row per act, `from`/`to`/`actor`/`at`. A transfer never overwrites
  history; prior owners stay recoverable. The terminal `released` event
  on GC is the **deliberate divergence** from parcel `retire` (a silent
  delete) — a destroyed good's chain-of-title should terminate legibly.

`ChattelOwner` is a typed principal (`{ kind: 'player'; templatePath }` in
v1; the union leaves room for a group/corpo owner without a migration).

## First consumer: the general store

Chattel is proven independent of the shop (stamp/transfer/ownerOf, author
fallback, survival across a container move + a persistence round-trip,
stack refusal, GC), then consumed by the store's **buy-that-stamps** and
its **custody-vs-ownership consignment** — see [retail.md](./retail.md).
Consignment is the load-bearing exercise: `shelf consign` moves *custody* to the
shop while the owner-stamp stays put, and the sale transfers *both*.

## Deferred

The property compute/economy (cost-owner, the `Charge`-debtor gap,
allowance — property slate Phase 1); a general player-facing
`give`/trade/dispute surface (the `transfer` primitive makes it a thin
later add); group/corpo owners; fungible-goods ownership.

## Looting a corpse (2026-07-31)

The mortality build deliberately adds **nothing** here.

A dead body's gear moves onto the corpse, and taking it is ordinary
containment. The record of who took what is the **chain of title this
subsystem already keeps** — which is why looting mints no
`accountability_events` row: the ledger would be duplicating a record that
already exists in the right place, and inventing a kind for theft would
force a "what is theft" ruling the courts work should make.

The corpse itself carries **no chattel row**. `ChattelMixin` composes at
the `Thing` tier and a body is a `Creature`; custody of a *body* is a
different concept, and it belongs to the deferred coroner economy. See
[mortality.md](./mortality.md).

## River build (2026-10-21)

A good whose host is transient space (a river patch, a sea room) was written
to the estate as **`loose`** (`ESTATE_LOOSE`): kept where its place is
persisted (a river stop), lost otherwise, titled still. (The estate's goods
half retired 2026-11-24; the rule it stated is now the general one — a good
is kept by its container, so a good in a kept river stop keeps and one in
a patch does not.)

## Harbors build (2026-11, MR !511)

⭐ **Sold where it lies — title moves, the good does not.** A boat the
put-in's house sells is already lying on its shingle, too big to hand
across a counter: the sale settles the price, then the good's own
`transferChattel(buyer)` moves the TITLE and nothing moves the thing, and
the landing keeps it, whoever now holds title
([retail.md](./retail.md) § the offer protocol). The landing is a kept
`PersistentShore`, so the house's unsold boats do not come back after a
sold one at a restart.

⭐ **A hire is custody, never title.** `rent` puts a house boat in the
hirer's hands for a term (`HirableMixin.hireOut`); her stamp stays the
house's, and the hire ends when she is put down where she was let from.
It is consignment's split the other way round: custody leaves the owner
and the title stays put.

A ship is not chattel: her title is her register entry, owned by her
company, whose holders are its cap table ([ship.md](./ship.md)).

## Writes are keyed (db-performance, 2026-11)

The title upsert (`stamp`, `transfer`) writes ONE keyed `saveMany` row (on
`chattelId`) where it was a find then a save. Each write names its fields:
a field the stamp gains is one more name in its list. (The partial `place`
write retired with the column, 2026-11-24.)

## History — title stops being storage (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): D9 retired
the chattel `place` and `pin` (the field, the columns and their indexes,
`ChattelApi.placedIn`/`pinned`/`evictToStorage`,
`Chattel.setChattelPlace`/`isOwnerPersisted`, `ChattelLogic.applyPlace`).
`followCustody` is title derivation plus the teach-once line.

## Tropes build 1 (2026-11) — a transfer says why

`transferChattel(newOwner, basis)` — the basis is required: `unrequited`
(a gift), `sale` (with the money leg's `txId`), `terms`, `restored` —
stored on the `transfer` event as `basis` / `txId`, beside `actId` /
`causeId`. The event's `actor` is **who is acting**, keyed by identity path
(never the labor-plane author or the shared lineage path). ⭐ `give` passes
title by default: the good decides (`Chattel.handedOver(from, to, { lend })`
— a stamped good its giver owns, not lent, not bound); `give … --lend`
keeps it. ⭐ `Chattel.setOutBy(owner)` gives a good up to anybody: its title row
is released and it is nobody's from there on (the cook's pizza, once it is on the
table). Only its own owner, acting, may. An `unrequited` transfer is a `give` beat, a `sale` an `exchange`
— see [narrative.md](./narrative.md).
