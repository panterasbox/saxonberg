# Residence — dorms, multi-instance persistence, the elastic building

The **residence** subsystem is the player's first home: a **leased,
furnished, theme-personalizable, persistent** dorm room you **walk into**, in
an **elastic building that grows on demand**. It is the *bottom rung* of the
residence ladder.

> ⭐ **The rest of the ladder shipped in the residences build (2026-08-31),
> and the dorm converged onto it.** A let unit at Seznick House and a bought
> house at Hinkley Hills ride the same two-tier substrate this building's
> machinery was lifted into — see **[holding.md](./holding.md)**, which is the
> source of truth for `CirculationWarren`, `PlatPlan`, `HoldingWarren`,
> `FrontDoorExit`, the weathering clock, the tenure terms, the capacity dials
> and the archetype read. This doc stays the source of truth for the DORM: its
> D1 multi-instance persistence model (which the whole ladder now rides), its
> theme overlay, its provisioning verbs and Katie.
>
> What converged, and what deliberately did not: `DormWarren` re-parented onto
> `CirculationWarren` and each unit gained a degenerate one-room
> `HoldingWarren`, so the dorm's condition, term and archetype read answer
> like every other rung. `DormWarren`, `DormRoom`, `DormDoor` and
> `FloorStairExit` **kept their names, template paths, extent scheme
> (`f<n>-r<p>`) and observable behavior** — the duncan-hall suite is the pin,
> and it runs unchanged.

The load-bearing realization: **a dorm needs almost no dorm-specific code.**
There is **no residence subsystem in the module sense** — no `DormApi`, no
`DormLogic`, no `lib/dorm/`. A dorm is *content* (`DormWarren` + `DormRoom` +
fixtures + `DormDoor` + Duncan Hall) over general substrates: the shipped
[`Warren`](./location.md), [parcels](./parcel.md) + the lease, the
[persistence spine](./persistence.md), and [residency](./residency.md). The
only *engine* change was the spine's **multi-instance-host** generalization
(D1). This doc is the source of truth for that model, the elastic building,
provisioning, and the theme overlay.

Homed in the **`eternal-university`** pack
(`packages/content/eternal-university/`) — content under
`content/world/terminus/eternal/duncan-hall/`, classes under
`src/duncan-hall/`. That pack is the CAMPUS: University Avenue, the
street the campus gate opens onto, is a Terminus street and ships in the
`terminus` pack (`/world/terminus/city/university-avenue`).

## D1 — the multi-instance persistence model

The spine keys a `PersistedRecord` on `(scope, owner)` where `scope` is the
host's `templatePath`. That works for a singleton host (Avatar's
`/platform/agent/Avatar/<playerId>` is coincidentally unique-per-host). It **breaks for
a shared template** — many leased dorm rooms clone from one `DormRoom`
template yet must keep distinct persisted state. D1 fixes this generally, in
the spine (`lib/persistence/Persistable.ts`, `platform/idea/api/PersistableLogic.ts`,
`api/persistable.ts`):

- **One identity, no modes: `(scope, key)`.** Every host is identified by
  `(scope = templatePath, key)`; the key is resolved uniformly — the explicit
  key wins, else the host's **stashed key** (so a keyless re-capture — the
  residency sweep, autosave — reuses it), else the **scope-derived** key
  (Avatar → self, a titled room → its parcel owner). A **singleton is just
  the degenerate case** where the key derives from the scope; a keyed
  multi-instance host (a leased `DormRoom`) supplies a distinct key. There is
  **no `multiInstance` marker and no singleton-vs-multi branch.**
- **The single invariant: no two live instances share a `(scope, key)`.**
  `assertUniqueKey` fires only when another live sibling has already *claimed*
  this key (its key is stashed) — i.e. precisely when a write would clobber a
  record — not merely because two shells exist. Two clones of a singleton
  resolve the *same* key and collide (the footgun, caught); distinct keyed
  rooms never do. (This replaced the old eager `assertSingletonScope` +
  `multiInstance` relaxation with the real invariant.)
- **Born-with content is declarative DATA, seeded once.** A persistable host
  declares its starting contents as `props:` in its template (the same
  field a non-persistent container uses). At hydration the spine's
  `applyProps` only **retains** the specs (it does NOT seed — the host is a
  bare shell whose key isn't set yet, so a `hasRecord` gate can't tell seed
  from restore, and seeding on every wake would double-seed). The establishing
  context lays them down exactly once via **`seedBornWith`** on the no-record
  branch, then captures; thereafter it restores. So a `DormRoom` declares its
  bed/desk/footlocker as `props:` data (`duncan-hall/unit/room.yaml`) — a content author
  edits the fixture set with no code change — and carries no imperative install
  method. (Avatar's loadout stays imperative in `installDefaultLoadout`: it
  attunes + hosts implant apps, which isn't a plain clone-into-inventory list;
  `seedBornWith` no-ops when no `props:` is declared.)
- **`onCreate` no longer auto-drives persistence.** The mixin provides
  capture/restore; the establishing context decides *when* and *with what
  key*. Avatar drives an explicit self-keyed materialize/capture at login
  (`obj/Avatar.ts`); `DormWarren.admit` drives a keyed restore-or-seed per
  unit. The `{ref}` nested-host walk self-restores in the spine's `cloneHost`
  (a keyless materialize that resolves the nested host's scope-derived key).
  Since the houseplant build a ref entry may also carry an explicit
  **`{ref, key}`** for a genuinely multi-instance nested host (a cultivated
  plant); the dorm's own hosts are unaffected — a `DormRoom` is a `Location`,
  never Containable, so it is never nested by ref, and the keyless branch is
  byte-identical to before. See
  [persistence.md](./persistence.md) § Keyed nested hosts.
- **`markForRevert()`** sets a host's `shouldPersist()` false so the
  capture-on-destruct backstop writes nothing — the end-lease revert seam
  (a general spine seam, not dorm code).
- A **null optional marshalled field** round-trips as-is (capture skips
  marshalling a null; hydrate skips un-marshalling it) — a latent spine gap
  a full `Location` host (a null `_temperature: Quantity`) surfaced.

⭐ **A keyed room is a copy of its holding's PLAN** (harbors review): the
programme row itself authors `extent` (its rooms, authored as an ordinary
place) and `entrance`, and each room is cloned from its row keyed `(room
row, <holding extent>/<leaf>)` — the dorm's one-room plan keys its room
by the unit extent itself, no leaf, so this record shape is unchanged.
There is no blueprint row, and the plan's rooms are never stood up for
play; see [holding.md § Plans](./holding.md).

**Avatar migrated onto this** (the regression boundary): its key is its own
`templatePath`, equal to the pre-D1 self-derived owner, so the `owner` column
and the account-deletion cascade (`deleteAllFor('/platform/agent/Avatar/<pid>')`) are
unchanged.

## The elastic building — `DormWarren`

`DormWarren` (`SingletonMixin(Warren)`, content, the
`LoungeWarren` precedent) is the **two-tier room-collection manager**. It
supplies dorm *policy* over the base `Warren` mechanism; **the base `Warren`
is unchanged**. Duncan Hall's dorms wing starts as **just the ground-floor
lobby** and provisions nothing in advance — it grows on provisioning and
reconstitutes lazily from the durable slot set.

Two tiers:

- **Rooms** are keyed `Warren` members (`_unitsByKey`, keyed by unit parcel
  extent), added via `addMember`, persisted via D1.
- **Floors** are runtime `Corridor` clones (`_corridorsByFloor`), **outside**
  the base `_members` set. Corridors carry `canEvict → { ok:false }` (they're
  not Warren members, so they must veto residency themselves).

`_hostMember` stays **null forever** — the Warren never uses the placement
kernel (`getHost`); entry is driven by `admit`, and vertical travel by
`FloorStairExit`s. The overrides: `wireHubExit` (wire a room's one-way `out`
return leg to *its floor corridor*, not a host — a deferred one, the corridor
standing just after the room: [holding.md § Your room first](./holding.md)), `wireHostFixtures` /
`unwireHostFixtures` / `admitArrival` → no-ops, and `teardown` (super, then
destruct the out-of-`_members` corridors + doors).

### Lazy materialization

Two `DeferredDestinationExit` subclasses (`lib/boundary/` — the generalized
eager-exit / deferred-destination primitive: the exit's direction + destination
**template path** are eager and describable by `look`/a map with zero
materialization; only the live destination `Stuff` faults in on
`resolveDestination()`, cached within-session, re-resolved after a reap. The
base owns that lifecycle; each subclass supplies just `computeDestination()` +
its own `canTraverse`). Both carry the destination's **accurate** class
template (`CORRIDOR_TEMPLATE` / `DORMROOM_TEMPLATE`) — a real path, not a
placeholder — so the edge reads honestly before it's been walked:

- **`FloorStairExit`** — the lobby's `up` and each corridor's `up`.
  `computeDestination()` → `DormWarren.ensureFloor(n+1)`. A floor with no
  provisioned units is **impassable**, gated *synchronously* in
  `canTraverse` off `DormWarren.floorReachable(n)` (the real move path checks
  `canTraverse` before `resolveDestination`).
- **`DormDoor`** — one per provisioned unit, an exit `unit-<pos>` on its
  floor corridor; since the boundary build (2026-11) it keeps only its
  deferred destination. ⭐ **The lock is the DOOR the warren hangs in the
  way**: `CirculationWarren.hangEntryDoor` mints ONE `thing/dorm-door`
  (bolted, `closesBehind` — on a latch) whose sides are the corridor's
  `unit-<pos>` and the room's way out, keyed to the unit (the keyway a
  *synchronous* lookup off `DormWarren.keywayOf(unitKey)`, a cache refreshed
  from the durable parcel keyway) and free from inside (`freeFrom` the
  room). **The door checks a key, not identity**: `Exit.canTraverse` admits
  whoever **presents a matching key** — `opensFor(mover)`, a sync
  reachable-wallet scan over the mover's wallet-app keychain + any carried
  physical `Key` (a master ring passes the same way) — and the latch shuts
  it behind them. No unlock step — you carry your key (or it's in your
  implant) and walk through; leaving needs no key. An empty keyway
  (unprovisioned / re-keyed) opens for no one.
  (There is **no `enter` verb** — a bare verb was a cold-OS surface; deleted;
  the old leaseholder-identity gate was superseded by the key.)
  `computeDestination()` → `DormWarren.admit(unitKey)` (the deferred fault-in).
  See the lock/key substrate in [credential.md](./credential.md) +
  [boundary.md](./boundary.md).

`admit(unitKey)` returns the cached live room, else clones a `DormRoom`
(`createMemberSerialized`) → **`PersistableApi.restoreOrSeed(room,
unitKey)`** → wires the return leg → caches.

> The restore-or-seed decision itself is **no longer dorm code**. It was
> extracted to the spine in living-world phase 2 (`restoreOrSeed`: key the
> host, then restore its record or lay the declared `props:` fixtures
> down and capture them) because a smallholding needed the same six lines
> per titled lot. What still makes this a dorm is the Warren membership,
> the hub-exit wiring and the cache. See
> [persistence.md § the keyed-holder ground pattern](./persistence.md) and
> [smallholding.md](./smallholding.md). `ensureFloor(n)`
clones the corridor, wires `down` to the floor below (lobby for n=1, else
`ensureFloor(n-1)`, `keepLiveDestination` between clones), installs the `up`
`FloorStairExit`, and clones the `DormDoor` ways (and hangs their doors)
for the units whose slot is on floor n.

### Reap (residency dormancy)

`reconcile()` (driven by `DormRoom`'s folded-in population witness —
`onContainableAdded`/`Removed` → `notifyPopulationChange`):

- **Rooms** dorm-when-empty: an empty room `capture`s then reaps (the stashed
  key); re-`admit` re-materializes from D1. (v1 reaps immediately on empty;
  the `LoungeWarren` grace-period is deferred.)
- **Corridors** reap **strictly top-down**: a floor's corridor reaps only
  when it holds no live room **and** no live corridor sits above it — keeping
  `lobby↔c1↔…↔c_top` contiguous (a corridor never reaps under a live room,
  and a middle floor never reaps out from under an occupied floor above).

`teardown()` (HMR/shutdown) reaps everything. On restart nothing runtime
survives; the *same* slot set yields the *same* building shape + the same
restored decor.

## Provisioning + the stored slot

The durable slot `(floor, position)` lives on the minted unit
`ParcelRecord`, **encoded in its extent**: `…/dorms/f<floor>-r<pos>`
(`ParcelRecord.slotOfExtent` / `extentForSlot` — zero new field; the extent
*is* the slot, and already the D1 key + the Warren member key).

`provision <player>` (the `duncan-hall` content namespace, not `system` — it hardcodes this building): compute the
**lowest-free slot** (`ParcelApi.childParcelsOf(dorms)` → first free
`f<n>-r<p>` within `DormWarren.ROOMS_PER_FLOOR`, reusing gaps left by
unprovision before a new floor) → `ParcelApi.subdivide(unitExtent, dorms,
owner)` (**no backing zone** — the extent is just the key) →
`ParcelApi.grantUse(unitExtent, playerPath, null)` → **key the lock + issue the
key** (`Lock.mintKeyway()` → `ParcelApi.setKeyway(unitExtent, keyway)` →
`Lock.issueKey(tenant, keyway, pin-tumbler)` — a physical brass `Key` in hand
plus an implant-keychain entry, the diegetic "here's your key") →
`ensureUnitDoor` + `refreshProvisioned`. The room/floor materialize lazily on
first entry. Refuses a double-provision (`heldUnitOf` non-null → already
housed). Each provision mints a **fresh keyway**, so **move-out re-keys** —
`unprovision` retires the parcel (the keyway vanishes), and the ex-tenant's key
is dead metal until a new lease re-issues one. The lease is *authority* (the
right to a key); the **key is access** (bearer possession) — lend it, lose it,
it just works.

**Authorization** is on the warren, not the verb: `LettingWarren.mayLetFor`
(the residence pack's `lib/`, which `DormWarren` and Seznick House's
`BuildingWarren` both extend — controller-liquidity W13) is asked by
`let` and `endLet` themselves, so a replaced controller cannot skip it. For
the dorm it admits a holder of a position at the college
(`duncan-hall/idea/college` — Katie's `hall-manager`, read off the authored
roster) **or** a member of the committee over the hall, and refuses anyone
else with the seat named. There is **no credential arm and no view
validator** (wizard-axis cleanup, 2026-11-05): a dialogue `dispatch`'s
`forceCommand` runs the view's validators too
([npc-dialogue.md § The `dispatch` effect](./npc-dialogue.md)), so the
`requiresWizard` the views used to carry refused Katie herself — a live
defect, gone with the validator. Letting a room is a SEAT's act; a wizard
on no committee is a stranger at the desk. This is how **Katie fronts
provisioning in the world**: `talk to Katie` → her intake dialogue
`dispatch`es `provision $player` **as Katie**, who is authorized as staff. A
player never needs to type the raw verb. See
[npc-dialogue.md § dispatch](./npc-dialogue.md) and Katie's sheet
([eternal-university-drafts § Katie](../slates/world/eternal-university-drafts-slate.md#57-katie-the-property-manager)).

**Authority is owner-conferred, never self-claimed** (the security-critical
point — a self-issued credential is no credential). Katie's membership in the
`duncan-hall` group is **authored data**: the `world-seed` pack's
`requires.groups` lists her `templatePath` as a member, minted
idempotently by the installer's requires phase at boot (a `Group` is a
Document, so it rides the manifest, not a template row —
[content-packs.md](./content-packs.md)). She does **not** enroll herself in her own class code —
that would be circular (an agent "authorized" only because it wrote its own
name into the ledger). The same rule governs her master ring (legitimate master
access to every pin-tumbler dorm lock): it is a physical `Key` `props:`-cloned
into her inventory from `npc/master-ring.yaml` (the serialized `key` credential
carries `masterTechs: [pin-tumbler]`), an owner-authored spawn loadout — not a
credential she issues herself. Her `Katie` class thus carries **no bespoke
authority code**: only `StagedMixin` (to accept the loadout) and the
operator-verb `commandContributions`. The `isDormsAgent` `execute()` check
still earns its keep — it scopes the *forced-dispatch* capability so a random
or misauthored NPC's `dispatch provision $player` can't provision — but it now
reads an honestly-conferred ledger.

Because these are **content** verbs, their affordance is content-owned too:
the raw `provision`/`unprovision` desk surface is afforded by **Katie's
`commandContributions.peers`** — she *is* the front desk, so whoever stands
at it sees the verbs; the views carry no credential check, and the seat
gate is at `execute()` (a player who types the verb is refused with the
seat named — the refusal is the progression UI). The core `AuthorMixin` no longer
references Duncan Hall at all — a content command is afforded by its content,
never by a core mixin.

The lease is a **use-grant** on the parcel `grants[]` (`UseGrant {kind:'lease',
holder, grantedAt, expiresAt}`; `ParcelApi.grantUse`/`revokeUse`/`hasUseGrant`/
`heldUnitOf`; `ParcelRecord.activeGrantFor`/`hasActiveGrant`). New parcel
surface: `childParcelsOf` (reconstitution + lowest-free) and `retire` (frees
the slot on unprovision).

## The shell personalization (theme overlay)

This is the **residence-general shell-personalization mechanism**, not a dorm
one-off. The governing model: personalization is a **sealed commit at the
moment a thing enters your control**, prose-only, function fixed. It has two
triggers by *what* you personalize — **owned goods** personalize at their
**craft/buy** moment (the maker's-mark + owner prose, chattel — the apartment
path), and the **room/shell** (not crafted) personalizes at the **move-in
commit**. This section is the shell half; apartments reuse the same core one
rung up.

A style is a **theme-pick** — one of N authored prose bundles — applied via
the spine's own clone+restore (the overlay *is* the room's persisted
prose-field state; **not** a per-room synthetic template, a runtime shadow, or
a separate store). Theme-pick is a **menu, never a typed verb** (the same
"NPCs do their jobs / no cold-OS surface" line as provisioning).

The style set is **by vocation**, not decorating mood — a university dorm
dressed to the trade you're training for (miner / farmer / nautical /
merchant / medic / military / scholar), so the space says *what you're
becoming*. The same bed/desk/footlocker reads completely differently by
trade. (Genres — sci-fi / horror / … — are the holodeck's job, pure aesthetic
play, not a grounded first home. **Near-future**: derived from your char-gen
major — Katie just *knows*, no move-in menu — with `remodel` staying the
pick.)

- **The core — `DormThemes` (`src/duncan-hall/idea/DormThemes.ts`)**, a
  ⭐ **singleton `Idea`** since the 2026-09 statics sweep — declared with
  `SingletonMixin`, seeded at `/world/terminus/eternal/duncan-hall/idea/dorm-themes`
  and reached with `StuffApi.singleton`. It was a class of public statics,
  which a content pack has no better option for and which the author
  surface drops on the floor; the singleton is the answer to *how a pack
  exposes logic*. A
  named value-object (not an Api/subsystem): `ids()`/`labelOf()` (the menu) +
  `applyTo(room, themeId)` — apply the theme's prose bundle across the room +
  its fixtures (by role) through a `PROSE_SETTERS` allowlist
  (`shortDescription`/`longDescription`), then `PersistableApi.capture(room,
  room.getPersistenceKey())` to seal. A non-prose field throws
  `DormThemeError` — the bundle is refused **whole**, nothing written (the
  function-fixed / code-trust boundary). Theme data is authored in
  `domain/eternal/duncan-hall/dorm-themes.yaml` (the vocation set, keyed by role).
- **Move-in → Katie** (the diegetic front): her intake dialogue's style
  choices each `dispatch` `provision $player --theme <style>`; `provision`'s
  `--theme` option admits the room and calls the catalogue's `applyTo` **as the
  institution** (already authorized — best-effort, a bad style never voids the
  lease). The dialogue tree *is* the menu.
- **Remodel → a local prompt** (`remodel` verb, `duncan-hall` content namespace, afforded
  by the room's `Desk` to the occupant): standing in your own room, it opens a
  `PromptApi.choice` wheel of the catalogue's `ids()` and applies the pick. Gated by
  holding the lease on the room you're in (D6). **No typed `decorate <theme>`
  verb** — theme-pick is the menu; you never type a style id. Read is public
  (a visitor sees the decor).
- **Fixtures vs overlay** (Hazard 3): fixtures are content of the room host
  (the Container slice). The commit sets prose on the *live* fixtures then
  captures — the record carries each fixture's personalized prose. On wake,
  the spine's `restoreItem` clones each fixture from its **current** template
  (function always current) then applies the captured prose. Fixtures are
  seeded once from the room's declared `props:` data (`seedBornWith` on the
  no-record branch), never re-seeded (`applyProps` only retains the specs).
  No field double-owned.
- **Deferred:** **custom prose** (writing your own room/item descriptions) —
  a light player input (a `PromptApi.text` box / a summoned panel), validated
  prose-only and sealed by the same `capture`; **not** the CMS (that's
  world-building — new rooms/NPCs/code; this is personal expression on a space
  you hold). The **apartment/home shell** reuses `DormThemes`-shaped core; the
  **owned-goods** personalization (prose at craft/buy) is the chattel path
  (property 0b).

## Entering + the lease + revert

**Entry is just walking** — there is no `enter` verb. You climb the stairwell
to your floor's corridor and go through your own door; it opens for whoever
**presents a matching key** (the sync `opensFor` scan over your implant
keychain + carried physical key) and blocks the keyless. From inside it
opens with no key (`freeFrom`), and it latches behind you
(`closesBehind`).

`unprovision <player>` (`duncan-hall` content namespace, same dorms-agent
authorization as `provision`, so Katie fronts move-out via a `dispatch
unprovision $player`): resolve the tenant's held unit (`heldUnitOf`, symmetric
with `provision`) → `LettingWarren.endLet`: whoever is inside is put out to the
floor corridor, what the tenant left is boxed (below), the unit's records are
cleared, the live room comes down (`dropUnit(unit, { revert: true })`), and last
of all `ParcelApi.retire(unitExtent)` takes the row the lease is on and frees the
slot. The shell re-leases clean; a re-provision to that slot materializes at the
**default** look.

⭐ **What the tenant left is boxed, not destroyed** (persistence-model D11,
2026-11-24). Before the shell reverts, `LettingWarren.endLet` calls
`boxGoods(unit, tenant, store)`: the tenant's goods are what stands in the
unit's rooms that the rooms' own `props:` did not lay down (including what
lies inside the shell's containers), and each titled good that fits is
checked into the house's store — the first non-sale `Locker` in the place
the warren's `storeroom:` names — held for the tenant with no ticket. The
former tenant takes each back with `rack reclaim` at the office
([retail.md](./retail.md)). A good that does not fit (or carries no title)
stays and is lost with the unit; the answer names it and a diagnostic
records it. An end-let with no store standing refuses (`no-storeroom`)
before anything moves. ⭐ The lease ends LAST, with the parcel row its grants are on
(sweep-2 D212), so an end-let that fails at any step leaves the let whole and, asked
for again, finishes with each good boxed once. The door still opens until then, so
whoever came back in is put out again in the moment before the shell comes down (D237);
somebody inside with no landing to stand on is a failure, not a way through. ⚠ What such a
person SETS DOWN in that moment goes with the unit: closing that means shutting the door,
which a player would see. One end-let
of a unit at a time: a second waits, and finds nothing left to end. Duncan Hall's `storeroom:` is the lobby, whose
storeroom cage is the locker; Seznick House's is its lobby boxroom.

## ⭐⭐ The PLACE names its institution (the scan sweep, 2026-10-14)

Three places used to find this system's objects by walking every live
object in the world and matching a **class name in a string**
(`CirculationWarren.admitFor` — the log-back-in-where-you-logged-out seam;
`title list` and the realty desk; the `maintains` brain). The world-scan
build replaced those with a `ResidenceCatalogue` that found every row
authoring `parentExtent` by a **scan of the template table** — and
could still only answer for the institutions that were BOOTED. ⭐ The scan
sweep retired the catalogue: every question is now asked of a reference
somebody authored.

- **An institution is attached to the extent it names.** A warren's or
  a plat book's own `parentExtent` is the only authored fact; the location
  graph's record reads it reversed
  ([location-graph.md § Attachments](./location-graph.md)), so
  `NavigationApi.attachedTo(key, 'institution')` answers for the key and
  every ancestor of it — Duncan Hall's dorm warren and college, Seznick
  House's building, Hinkley Hills' plat book and lot holder.
  `CirculationWarren.admitFor(key)` keeps the warrens whose parent extent
  prefixes the key, innermost first; the `maintains` brain adds
  `attachedWithin(extent)` for the holdings under its own.
- **A desk names the books it fronts** (`DeedDesk.books`), and so does
  an agent (`Realtor.books`, the terminus pack): `title list` / `title
  buy` read the desk in the giver's room; Ricky's `realty-list` reads his
  own row. Each book is stood up at the act.
- **`title` (what you hold)** is asked of the title register
  (`ParcelApi.extentsOwnedBy`) and the book a lot belongs to of the zone
  over it.

⭐ **The second-instance test still holds**: a new subdivision is a row
naming its `parentExtent` — nothing else is written — and a second
desk names its books — no code. ⭐ The `title` controllers that read a
book (`TitleHoldingsController`, `TitleListController`, `TitleBuyController`
over `TitleBookControllerBase`) are the pack's own, so they name `PlatBook`,
`DeedDesk` and `PlatWarren` directly; the desk is a declared arg on the view
(`at <desk>`, default `reachable:[class.DeedDesk]`). The kernel's duck types
for these classes are gone (controllers-are-io W8).

⚠ Three test fixtures had to learn the roster exists, and every one of
them failed **silently and empty** rather than loudly — which is the
risk this shape carries and the reason the live drive walks these paths.

## Deferred seams

- **The domicile stamp lives here** (the civics residency seam,
  [civics.md](./civics.md)): `ProvisionController` stamps the tenant's
  `Character._domicileAddress` with `DormRoom.ADDRESS` at lease-grant
  (best-effort; persists-until-replaced, so unprovision leaves it).
  Known gap: no admit-time self-heal for pre-build tenants (the Warren
  has no clean view of the mover) — a re-provision stamps them.

- ~~**The `open <door>` verb + auto-close-behind door tightening**~~ —
  shipped by the boundary build (2026-11): the dorm door is a real `Door`
  in the way, latched (`closesBehind`), so a follower no longer tails a
  holder through.
- ~~**Manual `lock`/`unlock` verbs**~~ (leaving your door open for a
  friend) — the door is a `Lockable` boundary now; `unlock` from inside
  needs no key (`freeFrom`). See [boundary.md § Doors](./boundary.md#doors).
- **Keycard / electronic locks as a live second technology** — the `keycard`
  `LockType` exists in the vocabulary but no door uses it yet (a
  downtown/corporate build); dorm doors are `pin-tumbler` brass.
- **Cross-restart keychain persistence + reclaiming a dead key** — the implant
  keychain is session-durable v1 (the physical key is the cross-restart form);
  an ex-tenant keeps their (dead) physical key rather than returning it.
- **Reap grace period** — v1 reaps a room immediately on empty; the
  `LoungeWarren` `reapGraceMs` grace is deferred.
- ~~**`ROOMS_PER_FLOOR` as an AppSetting**~~ — **shipped** (residences,
  2026-08-31): `dorm.roomsPerFloor` is an `AppSettings` key read through
  `DormWarren.roomsPerFloor()`, with the authored default on the row. The
  capacity dial is the same mechanism for all three rungs — see
  [holding.md § Capacity](./holding.md#capacity--the-operator-dial).
- **Quest rooms that pin floor 1** — bespoke authored rooms will later keep
  floor 1 always-present; the seam is `ensureFloor(1)` being invocable
  independent of provisioned units.
- **Katie / onboarding** — the diegetic move-in fronts `provision`
  ([eternal-university-drafts § Katie](../slates/world/eternal-university-drafts-slate.md#57-katie-the-property-manager)).
- ~~**Chattel / owned effects**~~ and ~~**multi-room apartments**~~ —
  **shipped** (furnishing, then residences): owned goods are kept by the
  room they are left in, and boxed into the storeroom at move-out
  ([furnishing.md](./furnishing.md)), and the let unit at
  Seznick House is the multi-room rung ([holding.md](./holding.md)).
- **Hand-authored custom prose**, **the roommate half**, **multi-room
  apartments**, **timed auto-revert on expiry**, **first-class keyed members
  in the base `Warren`**, **a real elevator** (a moving room / `Switchable`
  in place of the `FloorStairExit` stairwell), **a TPA convenience to your
  building** — all clean attach points, not stubs.

## Cross-references

- [persistence.md](./persistence.md) — the spine + the D1 multi-instance-key
  change (shipped here)
- [parcel.md](./parcel.md) — the `grants[]` lease + provisioning mint
- [location.md](./location.md) — the `Warren` (the second elastic subclass)
- [residency.md](./residency.md) — dorm-when-empty
- **[holding.md](./holding.md)** — the ladder this converged onto: the
  two-tier institution, the plat plan, the per-holding programme, condition,
  terms and the capacity dials. (`docs/requirements/apartment-requirements.md`
  is superseded by it.)
</content>


## History — the furnishing build (2026-07-31)

The dorm gained the thing that makes a residence mechanically worth having:
**its bed is lieable.** It was a `Placing` prop you could set things ON
but could not lie IN, which stopped being harmless once sleep-as-logout
shipped — the dorm is the residence every player currently has, and a
mechanic nobody can reach is not shipped.

The bed is a `Furniture` row now (thing-rows W7 folded Duncan Hall's `Bed` class into it): `Postured → Slotted → Placing` under `Soilable`, `Assembled`, `Crafted` and `Durable`; its slot and blankets are the `bed` kind's, and it states `fixedInPlace: false`. The desk is a `Fitting` (fixed in place).
`Placing` is **kept, not replaced**: the two are orthogonal — `Placing`
is what rests ON the bed, the posture slot is who rests IN it. The seed
authors a `lie:1` slot and `restQuality: 1.5`, deliberately the **bottom
rung** against the 2.0 of a bed you chose and bought.

**No `class:` path changed**, which is what made this a seed edit rather
than a migration of every live per-unit record: the capability landed on
the class, the slot spec landed as data.

> The dorm fixtures are **not** duplication of the new generic ones, and a
> test pins why. The tap already uses `/platform/thing/UnboundedReceptacle`; the desk
> is a `Surface` *plus* the affordance carrier for `remodel` *plus* a theme
> discriminant (`DormThemes.roleOf` switches on `instanceof`); the same
> holds for the footlocker and the bed, and `DormRoom` carries
> `WarrenMember`, the theme overlay and the population witness.

A dorm room is itself an **archetype** — a bedsit, the
[furnishing](./furnishing.md) four collapsed into one room.

## History — one letting sequence (controller-liquidity W13, 2026-11)

`provision`/`unprovision` (Duncan Hall) and `lease`/`unlease` (Seznick
House) were four near-twin controllers in two packs, each carrying the whole
let sequence and its own copy of who may let (`HallController`,
`LettingController`). The dorm's end-let had lost the storage eviction on the
way — a student's goods were destructed with the room (defect C4). The
sequence moved onto `LettingWarren` (`residence/source/lib/`): mint the unit
parcel at the lowest free slot, grant it, key it fresh, hand over the key;
at the end, the tenant's goods to STORAGE (intact, titled, recoverable —
since 2026-11-24, into the house's storeroom `Locker`), the shell reverted,
the slot freed. Each building supplies only policy hooks
(the letting organization, where units hang, the ascent gate — `Ascent`, the
ladder's condition read — the domicile). The four verbs keep their words.
Build range `14af1e8ba..726c1f195`.

## History — lease end boxes into the storeroom (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): D11 replaced
the owner-side `evictToStorage` (goods with no presence in the world) with
`LettingWarren.boxGoods` into a `Locker` the letting house names as its
`storeroom:`; Duncan Hall and Seznick House each gained one, and the
`unprovision` / `unlease` help says where the goods go.
