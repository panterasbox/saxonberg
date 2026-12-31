# Spatial Subsystem

How Stuff relates spatially: the **containment** chokepoint, **surface**
placement, and the **locomotion** that moves actors between rooms — the
substrate now in `lib/spatial/` (Container, Containable, Mobile,
Placing, Sealable). The room/coordinate/zone **geometry** that used to
live here has moved to `lib/place/` — see the sibling doc below.

Sibling docs cover related ground without overlap:

- [location.md](./location.md) — the room/coordinate/zone **geometry**
  (`Location`, `Location`, `SphericalLocation`, the coordinate
  mixins, `CartesianZone`, `SphericalZone`, `ZoneApi` resolution) plus
  the Warren elastic-graph (MultiLocation) substrate. All in
  `lib/place/`.
- [zone.md](./zone.md) — the Zone-hierarchy roots (`Zone`,
  `SpatialZone`, `FolderZone`) and the field-inheritance walk. The
  hierarchy lives in `lib/zone/`; the concrete coordinate zones
  (`CartesianZone`, `SphericalZone`) live in `lib/place/`.
- [templates.md](./templates.md) — clone pipeline,
  `ZoneApi.resolveZoneForPath`, the folder/leaf invariant on `domain`.
- [state-model.md](./state-model.md) — the universal `zone` field
  stamped on every Stuff, why it follows template path rather than
  current container.
- [messaging.md](./messaging.md) — Scene composer, sensor routing.
  Movement narration sits on top of this.
- [prose.md](./prose.md) — the Liquid templating used by
  `Exit.messageOut` / `messageIn` and the Mobile default settings.
- [light.md](./light.md) — the Light subsystem that layers on top
  of this one; a closed door blocks light, not just movement, because
  a way's `Boundary` gates every channel ([boundary.md](./boundary.md)).
  `Adornable` composed onto `Location` and `ExitableVessel` hosts
  fixtures (sconces, the floor).
- [properties.md](./properties.md), [mixins.md](./mixins.md) — the
  general mechanics that let mixins carry persistent fields.

## The Cast

The room / coordinate / zone classes (`Location`, `Location`,
`SphericalLocation`, the coordinate mixins, `CartesianZone`,
`SphericalZone`, `ZoneApi`) live in `lib/place/` — see
[location.md](./location.md); the `Zone` hierarchy roots are in
[zone.md](./zone.md). This doc's cast is the containment / movement
substrate in `lib/spatial/`:

| Type | Kind | Role |
|---|---|---|
| `Holder` | `lib/stuff/Holder` | ⭐ **A thing that holds things and is itself held** — `ContainerMixin(Thing)` and nothing else. Minted by the base-class narrowing (2026-09-30) as the rung `Vessel` had been standing in for: the container chain is a **chain, not a fork** — `Location` (holds, is not held) → **`Holder`** (holds, is held) → `Vessel` (…and is ownable and concealable) → `ExitableVessel` (…and has air and a door). An immovable container — `Stock`, `BankCounter`, `DepotCounter`, `CheckRack`, `ConsignmentShelf`, `TpaTerminal` — extends `Holder`, not `Vessel`, because it is not a good. ⚠ Deliberately **twin-less**: nothing should clone a bare holder. Boundary vs `Receptacle`: a holder takes DISCRETE things, a receptacle takes BULK ([bulk.md](./bulk.md)). |
| `Vessel` | `lib/stuff/Vessel` | A *container-object* — a thing that holds things, at any scale (bag → cart → ship). Carries Thing's describable-physical baseline directly (`Visible` + `Perceptible` + `Tangible`) so a describable container needs no re-added `Visible`, plus Container + Containable — ⭐⭐ **and NOT `Atmospheric`: a bag is not a place.** The mixin composed here until the base-class narrowing build, giving a backpack, a till, a jar, a rack, a footlocker, a handcart, a bank counter and a barge each their own temperature, pressure, humidity, wind and biome; 37 rows over 15 composers, and none ever authored one of those fields. It is on `ExitableVessel` now ([biome.md](./biome.md)) — *a thing you can go inside is a place with air* — which is also the only place anybody's `context.location` can ever be a vessel, since a rider occupies a SLOT and stands in the room. A plain vessel is now a transparent step in the outward biome walk, exactly like a Box. ⭐ Since the base-class narrowing it is `ChattelMixin(ConcealableMixin(Holder))` — **a vessel is a holder that is also a GOOD**, so it carries exactly the two mixins that came off the `Thing` root, and `ContainerMixin(Good)` and `Vessel` are now the same mixin set. (An older reading of this row called it a top-level branch and *not* a `Thing` subtype; it traces through `Thing` and always did — *you can't pocket a ship* is a mass gate, not a type gate.) Carry/drag/ride stays emergent from mass vs. a bearer's capacity ([encumbrance.md](./encumbrance.md)), never a type flag. Lives in `lib/stuff/`. Carries a `transmissionFactor` field (the encumbrance attenuation, default 1.0). `Adornable` is **not** on the base — it lives on `ExitableVessel` (the only subclass needing fixtures). Pure containers (Box, Backpack) do NOT compose Atmospheric and are skipped by the outward-walking biome chain. |
| `ContainerMixin` | mixin | Inventory side: `addContainable` / `removeContainable` / `getContents`. |
| `ContainableMixin` | mixin | Lives-inside side: `environment`, `setContainer`. |
| `ShapedMixin` | mixin | ⭐ A thing's SIZE, composed beside Containable on every host of it (`Thing`, `Creature`) — size is what fitting asks, but it is its own concept: `shape`/`dimensions` (authorable), `getShape`/`setShape` (the shape a `shape` document — `lib/spatial/Shape.ts`, `ContainmentApi.shapes()`; W10j), `getDimensions`/`setDimensions`/`hasAuthoredSize`, `getVolumeM3` (from `Tangible.getMatterVolumeM3` where the host is matter), `getPackedVolumeM3`, `foldPackingFactor` (`@hook`), `getFitBox`, the class `defaultShape`; `MixinApi.isShaped`. See [size.md](./size.md) (size and carrying W10g). |
| `PlacingMixin` | mixin | **Placement**: the members this host offers (`placements`), the lazy `getPlaced` read, and the `canPlace` veto. Was `SurfacedMixin` until 2026-09-28. |
| `Placement` | document value class | A **way of sitting**, as a `placement` document: `on` · `in` · `from`. Any pack ships one under `content/placements/`; a host cites it by path. |
| `MobileMixin` | mixin | A thing that moves: `traverse` (async — the bare crossing through a way) and `teleport` (the jump to a place). Neither says who is acting; a body's own act is `LocomotionApi.go`. |
| `SealableMixin` | mixin | Binary `open` state (predicate `isOpen()`). Used by `Door` and `Window`; reusable for chests, trapdoors, envelopes. Generic, stays in `lib/spatial/`. |
| `ContainmentApi` | static API | The single public surface for moving Stuff between containers. |
| `NavigationApi` | static API | Direction normalization, aliases, grid offsets, inverses. |

## Class Hierarchy

The room/zone **geometry** tree (`Location` → `Location` /
`SphericalLocation`; the `Zone` / `SpatialZone` / `CartesianZone` /
`SphericalZone` hierarchy) is in [location.md](./location.md) and
[zone.md](./zone.md). The branches this doc covers:

```
Stuff (one of seven top-level branches — see architecture.md)
  ├── Idea
  │     └── Exit                    (data + canTraverse() guard, lazy destination)
  ├── Location                      (Adornable + Container — the container host; concrete rooms in location.md)
  ├── Thing                         (Wet + Visible + Detailed + Perceptible + Tangible + Shaped + Containable)
  │     ├── Good                    (Chattel + Concealable)            ← portable matter: owned, hidden
  │     ├── Boundary                (Sealable; two weak sides = the exits)  ← see boundary.md
  │     │     ├── Window            (Soilable; passes all but a body)
  │     │     └── Door              (Lockable; all five channels)
  │     └── Holder                  (Container) — holds, and is held
  │           └── Vessel            (Chattel + Concealable) — a holder that is a Good
  │                 └── ExitableVessel  (Atmospheric + Exitable + Adornable; its own Sealable is its door)
  └── Agent                         (Avatar / NPC / vehicle layer Mobile + … on top)
```

The fundamental split for spatial relationships:

- **Locations are containers but not containables** (rooms don't
  live anywhere).
- **Things are containables but not containers** — until they extend
  `Holder`, which is the rung that adds `Container` and is where a chest,
  a counter or a shelf belongs. ⭐ The chain does not fork: a thing with a
  navigable interior is an `ExitableVessel`, which is a `Vessel`, which is
  a `Holder`. ⚠ And the taxonomy is deliberately NARROW — four rungs, each
  adding exactly one claim. A fifth container branch is a design
  conversation, not a convenience.
- **Vessels are both** — that's their distinguishing trait. Mobile
  places.
- **Doors are Things** with an attach/detach relationship to Exits,
  not a pure Containable role.
- **Agents are containable + mobile** — they live inside a Location
  and can travel.

Capability checks (`isContainer`, `isContainable`, `isExitable`)
cross all seven branches; class-identity checks (`instanceof`) are
for role.

## Containment

Source: `lib/spatial/Container.ts`, `lib/spatial/Containable.ts`,
`api/containment.ts`.

The most security-hardened slice of the codebase. Any code path that
can mutate "what's inside what" goes through one chokepoint, by design.

### The chokepoint

Three lockdown decorators stack across two methods to make
`ContainmentApi.move` the **only** legitimate way to change inventory.

`Container.addContainable` / `removeContainable`
(`Container.ts:98-113`) are:
- `@Final` — no subclass override (out-of-sync inventory is catastrophic)
- `@Unshadowable` — no shadow bypass
- `@CallSecurity(CalledFromSetContainer)` — reachable only from inside
  `Containable.setContainer`

`Containable.setContainer` (`Containable.ts:91-104`) is:
- `@Final`, `@Unshadowable`
- `@CallSecurity(FromContainmentApi)` — reachable only from
  `ContainmentApi.move`

The result is a hard guarantee: every change to `environment` /
`inventory` flows through `ContainmentApi.move`, which means every
change runs the invariant gates and the witness hooks below.

Detach is `ContainmentApi.move(item, null)`. A direct
`setContainer(null)` is rejected by policy.

### `ContainmentApi.move` pipeline

`ContainmentApi.move(item, to)` (`containment.ts:73-119`):

1. **Pre-flight invariants** (when `to !== null`):
   - Exitables can only land inside other Exitables. (Closes the
     "carry a chest with someone in it" exploit.)
   - Exitables cannot cross zones via containment. The `zone` field
     follows whichever template spawned the item; moving it into a
     foreign zone would silently desync. ⭐ One opening: a vessel may
     go down the column of the water it belongs to — into a water band
     whose `surfacePlace()` is in the vessel's own zone (the diving bell;
     a water's bands are the column's zone). The stamp stays honest: the
     bell is still of its surface's zone, hanging below it.
2. **Veto hooks** (declaration-of-care order: item, source, dest):
   `canMove` on the item, `canRemoveContainable` on the source,
   `canAddContainable` on the destination. First veto wins, throws
   `ContainmentError`.
3. **State mutation** through `setContainer`. The chokepoint runs the
   three cross-object updates atomically:
   `oldContainer.removeContainable(this)` →
   `newContainer.addContainable(this)` → `this.environment = container`
   (`Containable.ts:94-104`).
4. **Notification hooks** (post-mutation, never veto):
   `onContainableRemoved` on source, `onContainableAdded` on
   destination, `onMoved(from, to)` on the item.

⭐ **Two destination vetoes every move meets** (size and carrying,
2026-11-12):

- **The tape measure.** `Container.canAddContainable`'s default body is
  `fitRefusal(item)` — the mouth, the sides the container closes and its
  room ([size.md](./size.md)). Specialized overrides (a pump's well, a
  store, a hive) own their whole answer.
- ⭐⭐ **A body places what arrives — `arrivalFor`; a carrier ROUTES** (size
  and carrying W8; owner, 2026-11-13). Beside `canAddContainable`, every
  container has `arrivalFor(item, how?)` — where IN it an arrival goes —
  and `move` asks it of **every Container destination given no word**
  (W9): `contents` (the default for a container with an inside; on a body,
  admitted — placed, an agent, being seated, admitted by the restore),
  `seat` (a hand, a mule's tack → `Slotted.seatInSlots`), `pair` (a worn
  host's pocket or hook, or — for a container with no inside of its own,
  `Container.hasInterior() === false`, a coat — its own first enclosing
  region that takes the thing), or `refuse`. This is the `Placing`
  precedent again: the destination decides where inside it the thing sits.
  ⭐⭐ A `refuse` on a **carrier** is the carrier's: `Carrying.routeArrival`
  (gated to the chokepoint) lands the thing ON the body — a true move, the
  body's witnesses fire — and then moves it on with a second true move,
  into the first bag it carries that fits, else down where the body
  stands, with a line. Nothing is retargeted; no caller chooses. On a
  non-carrier `move` **throws** a `ContainmentError` (`reason`, `facts`):
  the rule that nothing sits loose is every `Creature`'s and fails closed.
  ⭐ There is **no way around** the routing (owner, 2026-11-15:
  `directMove` retired): a handed act writes its money, then `move`s the
  goods, and what the recipient cannot carry is set down at their feet
  with the line. `carrier.wouldSetDown(item)` only asks (`get`). See
  [carrying.md](./carrying.md).

Witness hooks are optional methods on the relevant interface — declare
the ones you want, omit the rest. `containment.ts:157-165` dispatches
them via `typeof === 'function'` so a shadow defining a hook
participates without a `MixinApi.hasMixin` precheck.

### `ContainmentError`

Thrown for **programmatic** contract violations: invariant breaks and
hook vetoes from internal code. User-facing commands (`go`, `get`,
`drop`) validate beforehand and produce friendly messages — the API
never returns boolean success flags. See
[antipatterns.md](../antipatterns.md) for the
"don't manually call setContainer + addContainable" rule.

### `zone` is NOT restamped on move

By design (`containment.ts:64-69`). The authoritative source for zone
membership is the `domain` template path at clone time, not the
current container. Cross-zone movement of Exitables is blocked at
pre-flight; non-Exitable Stuff (an Avatar walking from a Narnia room
into a Caves room) keeps its original `zone` reference, which is
the right answer — see [state-model.md § Stamped-on-Stuff Fields](./state-model.md#stamped-on-stuff-fields).

### Detached Stuff (`environment === null`)

A `Stuff & Containable` whose `environment === null` is **detached**
— not in any container, not anywhere in the world. Detachment comes
up in three normal situations: a Stuff just constructed via
`StuffApi.create` but not yet placed; a door taken down out of its way;
an item whose container was destroyed mid-frame.

Detachment is a normal state, not an error. Subsystems that walk
container chains, route messages, or compute perception MUST handle
the null-env case without throwing. The matrix below is canonical;
new code that touches a detached input has to land somewhere on it.

| Subsystem | Site | Behavior on null env |
|---|---|---|
| MQL scope walks | `api/mql/resolver.ts:165, 520, 817, 836` | Silently skip the detached Stuff; resolver continues with what's left. Empty results are normal. |
| MQL scope-walk helper | `api/mql/scope-walk.ts:116, 147` | Returns `[]` when the giver has no environment. |
| MQL predicates | `api/mql/predicates.ts:61, 65` | `inLocation` / `peers` return `false`. |
| Command scoping | `lib/command/CommandGiver.ts:367` | A detached giver's environment-bucket is empty; recency stack reflects only `self` + `inventory`. |
| Perception (canSee) | `lib/perception/modalities/VisionModality.ts:148` | `VisionModality.canSee` returns `false` for a detached target. The shadow seam still fires for per-viewer overrides. |
| Mudlog routing | `api/message.ts:237, 411` | `MudlogApi.peers` walks no further. `messageContainer` warns once and returns; nothing is delivered. |
| Boundary (ExitableVessel) | `lib/boundary/ExitableVessel.ts:121, 161, 185` | `getExit` returns `undefined` for a detached vessel. The vessel is still reachable through its interior. |
| Light source notification | `lib/perception/LightSource.ts:156-168` | A detached LightSource emits no notifications. |
| Containment move | `api/containment.ts:107` | Detached → null is a no-op; detached → present follows the regular path with no `from` to remove from. |
| Mobile traversal | `lib/spatial/Mobile.ts:286` | A detached mover can `traverse`; no leaving-message fires (no `previous` to address). |
| Login | `obj/Login.ts:125` | If an avatar is detached at login time, the login frame announces "you are nowhere" and routes to `/void`. |

By behavior class: silently-skip / empty-result for the MQL stack and
command scoping; `false` for `canSee`; `undefined` for boundary
queries; warn-and-return for `messageContainer`. **No READ throws** —
every row above is a read, and a read that throws on null-env is a bug:
file the regression as a matrix-invariant violation. Regression tests live
in `lib/spatial/__tests__/Containable.nullEnv.test.ts`.

### ⭐⭐ Writes on a detached subject — never a silent skip (2026-10-29)

> ⭐ This is one entry in the platform's failure palette (failure-model,
> 2026-11): a refusal is returned or thrown as a `Refusal` and worded by its
> reason row; a defect is a plain `Error` (here `DetachedError`) that every
> guarded root reports through `CommandApi.reportFailure` — the `went-wrong`
> line to the player, the message only in the diagnostic. See
> [response-envelope.md § `refused`](./response-envelope.md).

The matrix covers reads, and its "silently skip" kept being copied into
WRITES: acts that put something into the world and need a place for it
(the sherds of a pot that breaks, a spill, a cast, drainings). A write
that skips when its subject stands nowhere loses the result, and tells
nobody. (The owner, on the ceramics review: *"now that you've basically
made 'silently do nothing when things don't have an environment' the
guideline, everything in the codebase is going to do that … maybe we
should actually have a policy about that instead of just giving up and
telling no one about it."*)

**The policy.** A write whose subject is detached:

1. **Checks BEFORE it changes anything.** Precondition first, so a refused
   write leaves the world exactly as it was (the pot is still whole).
2. **Never invents a place.** No fallback room, no "the actor's inventory
   instead". The result goes where the source was, and a source that is
   nowhere has nowhere to put it.
3. **Throws `DetachedError`** (`lib/errors.ts`): the act was asked of a
   subject it cannot be done to, and that is a defect in whoever asked.
   It is a contract violation (CLAUDE.md: *programmatic contract
   violations throw*), not a player's refusal.
4. **Is told, not buried.** The throw goes to the existing reporting path.
   The command boundary absorbs it as a `controller-error` note to the
   giver and records an author diagnostic (`errors` in the shell, the CMS
   panel), and a scheduled root records it and swallows it.
   ([diagnostics.md](./diagnostics.md).)

**The general rule — which of the three.** The same question for every
failure, not only a detached subject:

| what failed | who is at fault | the answer |
|---|---|---|
| a player asked for something the world says no to (too cold to strike, nothing to turn) | nobody — the world | a **refusal**: an outcome the object returns and the controller words (controllers are input and output) |
| a read found nothing (a detached thing has no peers) | nobody — it is a normal state | **empty / false / skip**, the matrix above |
| code asked an object for something its contract cannot give (a write with no place, a mint of a row that does not exist, a negative quantity) | the CODE or the CONTENT | **throw** a typed error, checked before any change, and let the guarded roots report it |

⛔ What it rules out: `catch { … = null }` around a mint, and `if (x ===
null) return;` in front of a write. The first `Integrity.sufferImpact`
did both (a pot standing nowhere broke into nothing; a sherds row that
could not be minted was swallowed and the pot destroyed anyway); it now
checks and throws (B97). **Left:** a census of the silent null-guards in
front of writes across the tree, ratcheted and burned down —
[silent-write-census-slate.md](../slates/tech-debt/silent-write-census-slate.md).

### Where a thing is — runtime state, never authored

⭐ **Stuff always clones into the null environment, and then places
itself or is placed by its creator.** That is the whole design. Where a
thing IS is runtime state, set by whoever placed it and persisted by its
container's slice:

- **a place names what it holds** — `props:` / `cast:` (`StagedMixin`),
  the dominant authoring direction — and **a person what they are born
  holding** (`props:` alone, `PropsMixin` on `NPC`);
- **a warren names what stands in its main room** — the `props:` of its own
  row (the lounge's), beside the kinds of room it opens
  ([location.md](./location.md) § *What stands in the main room*);
- **a TPA console says where it stands** — `seatIn:`, the one thing that does,
  because a route loads a console before anybody has loaded its street
  ([fasttravel.md](./fasttravel.md)). Everything else is somebody's prop, and
  *cannot be carried off* is `fixedInPlace`;
- **its creator places it** — a craft output, a stock's reset making a
  line up to par, a verb.

A thing nothing places stays in null. That is not an antipattern (an
`Idea` has no containment at all); it is content nobody put in the
world.

⛔ **`container:` was an authored field until the scan sweep's review
(2026-10-15), and it is retired.** Its Phase 2 applier `singleton()`'d
the named target and moved every clone of the row into it — so on a
*kind* row it routed every copy of gin anywhere to one distillery's
counter, and on a cold world it minted the target outside its own room.
A producer's goods are now its stock's `stockLines` ([retail.md](./retail.md));
a placed thing is its place's prop. `lint:instanceable` invariant 14
refuses the key in pack content and `TemplateApi.validateNoAuthoredContainer`
refuses it at a CMS save.

For populating a Container with children declaratively (the inverse
direction), see `StagedMixin` and the `props:` instruction
field — covered in the [containment](#containment) section's
[Hydrator contract](../subsystems/templates.md#the-hydrator-contract)
cross-reference.

### ⭐⭐ Out of the story is out of time (cast-in-winter W4, D7)

A thing whose container chain ends in **nothing** rather than in a place
is *out of the story* (`Containable.isOutOfStory()`): the off-shift hand
gone home to nowhere, the milk in her pail. ⭐ A room nobody is in is IN
the story; a body somebody plays never is out of it (a player is
destructed at sign-out, never put in null).

Nowhere has no clock, and it is ONE rule at the one primitive every move
goes through (`ContainmentLogic.moveCore`):

- **story → out**: the item is stamped (`outOfStorySinceS`, persisted, so
  a restart while away still knows how long), and its engagements end
  with `left-story`.
- **out → story**: every node of the moved subtree has each field its
  class declares `clock: 's'` shifted by its time away (its own stamp
  when it left later), its `rebaseClocks` `@hook` runs (per-condition
  `tickedAt`, memorized entries, the wash/heat/bath stamps, the thermal
  log), `WorldClockApi.rebaseHost` moves its wakes, and the stamp clears.
- While out, a host-bound world-clock wake that comes due is **held**,
  not fired, and released shifted on return.

Not rebased, deliberately: records (bank, contracts, employment — they
run on social time), places (`clock: false`), anything unloaded (still in
its place). `lint:clock-fields` makes every persistent stamp-named field
on a thing say `clock: 's'` or `clock: false`.

## Placement — where inside its container a thing sits

⭐⭐ **A container's contents are partitioned by where inside it a
thing sits, and the partition is named by the preposition a player
types.** A mug is **on** a desk; a steak is **in** a compartment with
its own air; a ham hangs **from** a hook. One relation, one
vocabulary, and the word IS the name — which is what lets somebody
who has learned `on` use `from` with no explanation.

`PlacingMixin` (`lib/spatial/Placing.ts`) is the host side: a Stuff
that offers one or more **placements**. `ContainableMixin` carries the
item side: the host it sits on and the member it sits under.

⚠ This was called `SurfacedMixin` until 2026-09-28 and modelled only
the `on` case (`restingOn` + `canRest`). The rename is not cosmetic —
the model had one instance of a general relation and no word for the
relation, so the second instance could not be expressed at all. See
the history note at the foot of this doc.

### The auxiliary-pair model

Containment stays hierarchical and exclusive: every Containable has
exactly one `container` (or none). A placement is an **orthogonal
optional pair** on the item, not a replacement. An apple on a desk in
a room has `container = room` AND `placement = { host: desk, name:
'on' }` — both relationships are real, neither is conjured by the
other.

| Scenario | `container` | `getPlacement()` |
|---|---|---|
| Apple on a desk in a room | the room | `{ desk, 'on' }` |
| Apple in a chest in a room | the chest | `null` |
| Apple on the floor in a room (a Placing floor) | the room | `{ floor, 'on' }` |
| Apple in inventory | the actor | `null` |
| Apple on a desk inside a chest | the chest | `{ desk, 'on' }` |
| Ham hanging from a hook in a room | the room | `{ hook, 'from' }` |
| Key in a coat's pocket | the coat | `{ coat, 'left pocket' }` |
| Board in the drying loft | the loft | `null` |

⭐⭐ **An enclosing relation is containment; a supporting or hanging
relation is a pair** (owner, 2026-11-13 — size and carrying W9). For `on`
and `from` the host is a **SIBLING** in the same contents list — a mug on a
desk is in the room's air, light and view — which is why the persisted form
is an *index into the container's own slice* (`ContentPlacement`, below)
rather than a reference. For an **enclosing** member (`in`) the host is
**the container itself**: a key in a coat's pocket is the coat's contents,
and its pair names the region (`{ coat, 'left pocket' }`). `getPlacement()`
answers the same for a pocketed key as it always did; `getContainer()` now
answers the coat; `getEnclosingScope()` answered the coat already.

The "apple in the room" intuition is preserved: the room's
`getContents()` includes the apple directly, not through any indirect
walk. That a desk is holding it is auxiliary.

A desk-with-drawer composes BOTH `Container` (the drawer-as-part,
`container = desk`) AND `Placing` (the apples on top, `container =
room`). The two collections are independent and non-overlapping.

### ⚠⚠ Three composition refusals, enforced at registration

`PlacingMixin.__validateComposition__` throws on first registration of
a concrete class (`assertComposable`, dispatched from
`StuffApi.register`) — never from the types, because the types cannot
express "not this mixin" and a refusal asserted from them is a refusal
that never runs. Both are proven by registering a class and catching
the throw, with a control class that must register cleanly.

1. **A Placing host MUST compose `ContainableMixin`.** The host has to
   live somewhere for the lazy `getPlaced()` walk to have an
   environment. ⭐ This is what keeps `Location` out: a room is not a
   thing you put things on — its floor is.
2. **A Placing host must NOT compose `ExitableMixin`.** A thing you can
   go inside cannot also be something you put things on, because
   *which exits does each region afford* is a question the model
   refuses to answer. Put a `Fitting` or a `Chamber` in its contents
   instead (that is how a boot works), or write the class.
3. **A Placing host offering an ENCLOSING member must compose
   `ContainerMixin`** (W9) — what is in a region of a host is its
   contents. The class half refuses a class default naming `in`; the row
   half is `setPlacements`, which throws `TypeError` once the member
   documents load and one encloses on a host that holds nothing.

### The `Placement` vocabulary — a member is a DOCUMENT

`lib/spatial/Placement.ts`, a value class over the `placement` document
kind (a document since the path-identity build, 2026-11 — it was a
singleton Idea warmed at boot by `PlacementCatalogue`, which is deleted).
Any pack ships one at `content/placements/<name>.yaml`, stored at
`<pack root>/placements/<name>`, so a capability pack ships a way of
sitting with no kernel edit. ⭐ **The path is its only name**: a host
cites the ways it offers by path (`placements: [/platform/placements/from]`),
`ContentPlacement` persists the path, and the kernel's own three are the
constants `Placements.ON` · `Placements.IN` · `Placements.FROM`
(`/platform/placements/on|in|from`).

| field | read by |
|---|---|
| (the path; its leaf is `getName()`) | `PlacingMixin.getPlacements()`, the wire's `placement` field |
| `prepositions` (primary first) | `resolvePlacement`, `put`'s offers; the primary is the kind's typed word |
| `encloses` | `Containable.getEnclosingScope`, `canPlace` |
| `prose` (one Liquid template) | `put`, `dry` |
| `heading` | the `look` / `sense` drill-in |

Three ship: `on` (`[on, onto]`), `in` (`[in, into]`, `encloses: true`)
and `from` (`[from, on]`, **`hangs: true`, `fastens: true`** — a hung
thing is clipped or tied: bounded by a length, and it stays put in water
and zero g). A Placement document's `hangs`/`fastens` say what the
relation does; `on` fastens nothing. (`pocket` was a fourth, `[into, in]`,
from D26 until W9: a pocket is a named `in` region of a Container now.)

⭐ **A host's `placements:` entries may be NAMED regions.** An entry is a
bare path (one member, named by its leaf — the shipped rows) or
`{member, name?, mouth?, volumeM3?, covered?, closes?}`:

```yaml
# a coat's row
placements:
  - { member: /platform/placements/in, name: left pocket,
      mouth: { width: 0.16, height: 0.05 }, volumeM3: 0.0015 }
  - { member: /platform/placements/in, name: breast pocket,
      mouth: { width: 0.12, height: 0.03 }, volumeM3: 0.0004, closes: true }
  - { member: /platform/placements/in, name: inner pocket, covered: true,
      mouth: { width: 0.14, height: 0.03 }, volumeM3: 0.0006 }
```

`getPlacements()` returns region keys (`name ?? member`);
`Placing.placementOf(key)` is the one read of a region's `Placement`, and
`getPlacementEntry(key)` its entry — every reader of a placed pair goes
through the host. A region's name is a word its host answers to
(`Placing.namedRegions()`, folded into `getKeywords`; MQL's `via.region`
facet), so `put key in inner pocket` binds the coat. `covered` hides a
region from other people; `closes` fastens it (pressing and perception
treat it as shut). The class default is the static
`PlacingMixin.defaultPlacements` (`[on]`); `Garment` and `Pack` say `[]`,
so a garment with no pockets honestly offers nothing. **A pocket is never
an object**: it is a region of its garment, which is a `Container` with no
inside of its own (`hasInterior() === false` — W9, D-W9-13: every garment,
since any garment may have a pocket and that is the row's choice); the
pocketed thing is the coat's contents with the pair `(coat, left pocket)`.
`move(key, coat, 'left pocket')` is `placeIn` — the region's `canPlace`,
then into the coat's contents (the container's own tape measure is not
asked for a named region), then the pair. A pack with an inside AND a
named `in` side pocket asks *which* for `put map in pack` — honest, and no
shipped row does it.

⭐ **`from` lists `on` as a SECONDARY word**, which is how `put ham on
hook` reaches a `from`-only host and gets told *"You hang the ham from
the hook"* — the world teaching the word without a tutorial. A
member's PRIMARY word always wins its own key
(`lint:placement-words` refuses two members claiming one primary, over
every pack's `content/placements/`; and because `placement` declares its
primary preposition as a typed word, the installer refuses a second pack
claiming one, naming both — [content-packs.md](./content-packs.md)).

⭐ **A typed word is resolved against the HOST's own placements**, the
way a form word is resolved against a wheel's `forms:` — so there is no
global placement dictionary to search.

⭐⭐ **Resident by construction — there is no cold case.**
`ContainmentApi.move` is synchronous and stays so, so every reader
beneath it (`Containable.getEnclosingScope`, `PlacementOffers`,
`Placing.canPlace`/`wordsFor`/`resolvePlacement`, the MQL `placed`
projection, `put`/`dry`/`look`/`sense`) calls `ContainmentApi.placements().need(path)`,
which throws `DocumentNotResidentError` for a path nothing loaded (an
engine defect, never a refusal and never a default). What loads them:

- **the boot**: `ContainmentApi`'s declared `needs` is
  `placements().ensureKernel()` — one prefix read of
  `/platform/placements/`, stood by `AppBootstrap` before the manifest
  (load-on-use W10; `Place.onCreate` loaded it until then) — so the
  engine's own `move(item, desk, Placements.ON)` and every container's
  inside always find theirs;
- **`PlacingMixin.setPlacements`** returns the load of every path it is
  given, which the template applier awaits (authored rows and restores
  alike);
- **the persistence restore pass** awaits `ContainmentApi.placements().ensure` for each
  restored item's `ContentPlacement`.

### ⭐ Chambers — one interior OR a set of chambers, never both (size and carrying D-W10-14)

*A container's chambers are the enclosing regions its row names
(`placements:` entries whose member `encloses`), each with its own
`volumeM3`, `mouth`, sides (`closes` is its top) and air; a container that
names no chamber is one chamber — region zero, the whole interior; a
container that names chambers has no interior beside them; a thing fits a
chamber or it does not, and nothing adds chambers together.* One model
covers a coat's pockets, a fridge with a freezer (two chambers, no
interior) and a multi-chambered vessel. `Container.hasInterior()` is
**derived** — true iff the host offers no enclosing region (`Garment`
keeps its `false`: cloth has no inside even with no pockets) — so a row
authoring both is unrepresentable rather than linted.

**Which chamber.** A chamber's *character* is what the world acts on —
its member (own air), `covered` (hidden under the outer layer), `closes` (a
closure) — never its size (`Placing.chamberCharacter(name)`,
`alikeChambers(names)`). Chambers that DIFFER are the player's choice:
words matching several of them ask *which?*, naming each difference
(*(buttoned)*, *(inside)*). Chambers ALIKE in every such respect are the
container's to fill: `PlacementOffers.choose` answers the *container
decides* offer, the chokepoint asks `arrivalFor`, and the first chamber
that takes it (authored order) gets it, named in the prose. A bare word
matching several chambers of one host binds the host with no region
(`scope-walk`'s attribution); two hosts answering the word is the binder's
*which one?*. A non-enclosing sibling ambiguity (a range's hot plate and
firebox) still asks by preposition.

⭐ **A programmatic move has nobody to ask** (owner, finalize 2026-11-16):
`ContainmentApi.move(item, host)` with no chamber named fills alike
chambers by fit, and into chambers that DIFFER it **throws** a
`ContainmentError` naming them — the caller names one
(`move(key, coat, 'inner pocket')`). A brain, a restock or a staging line
that means a particular chamber says so; the engine never picks a
difference for it.

**A chamber that closes** is a closure the player drives:
`Placing.isRegionOpen` / `fastenRegion(name, shut)`, the host's persistent
`shutRegions` (per instance; `null` = the row's default, every `closes`
chamber shut); `open "breast pocket"`. A shut chamber refuses the put and
the reach (`enclosed-shut { by, region }`), hides its contents, and
presses with a top.

### The cost of a new way of sitting

> **One document, plus one word on every verb whose argument accepts a
> placement host.**

Today that is `put` and `dry`, and
`pnpm -C packages/server lint:placement-words --list` prints the
roster — which arguments accept a placement host, which members each
accepts, and which it does not. ⚠ The roster matters as much as the
gate: a verb that *should* accept a member and silently does not
refuses every such target **at the binder**, which no controller test
can see.

The gate holds the three things that are always wrong: a member with
no preposition, two members claiming one primary word, and `put` — the
universal placement verb — not accepting a member's primary word. It
deliberately does NOT check that every preposition on such an argument
is a member: `butcher <carcass> at <block>` says *where you do it*,
not *how it sits*, and there is no way to tell a verb's own grammar
from a stale placement word by inspection.

### `Containable`'s side: the pair, and the enclosing scope

`_placementHost` is an **instance (live) ref** (`{ ref: 'instance',
lifetime: 'weak' }`), so the R2.3 self-heal runs in the proxy get
trap: a host destructed since the last set reads as no placement at
all, whatever `_placementName` says. An identity ref by templatePath
was rejected because it resolves unambiguously only for singleton
hosts, which would constrain several identical tables in one hall.

- `getPlacement(): { host, name } | null` — normalises the pair.
- `_setPlacement(host, name?)` — gated
  `@CallSecurity(FromContainmentApi) @Final @Unshadowable`; reachable
  only from `ContainmentApi.move`.
- ⭐ `getEnclosingScope(): Stuff | null` — **what stands between me
  and my container, for air, sight and reach.** The placement host
  when the member `encloses`, else the container. Read by
  `PerceptionLogic.canReach`, by `Thermal`'s **holder** read
  (`ambientScopeOf` → `enclosingCoolbox`: what you are IN outranks the
  room), and as the **step** of `Thermal`'s **air** walk.
- ⭐ `getEnclosingPlace()` — **the place I am in**: the first container up
  my chain that is a Place (past a boat, a cart, a bed; at most eight
  hops), else my immediate container. MQL's `here`, the room a sound is
  heard in (`Scene`) and the room a horizon is seen from read it
  (controller-liquidity D7).
- ⭐ `reachRefusal(actor)` — why `actor` cannot lay hands on me, innermost
  first: `{reason: 'packed', facts: {by}}` (inside the pack the actor
  wears on the `back` — *take it off first*; checked before the lid at the
  same holder) or `{reason: 'enclosed-shut', facts: {by, region?}}` (a shut
  thing, or a shut chamber of it, between me and the actor), or `null`.
  The verb's question; MQL addresses through lids
  ([perception.md](./perception.md)).
- On `Container`: ⭐ `getReachableContents()` — what a hand could take
  from in here reaching in from OUTSIDE: my contents and one level into
  every OPEN thing among them (never into a body). **No rung** (D17 — the
  `top`/`open`/`deep` rungs are gone); a carrier's own tree is
  `PerceptionApi.reach`'s, nearest first
  ([perception.md](./perception.md)).

⭐ Its two readers ask different questions, and the difference is one
step:

- *what holds me* — `Thermal.ambientScopeOf`, one hop, no walk;
- *what air reaches me* — `Thermal.airScopeOf`, which steps outward
  through this method until something is `Atmospheric`.

They were one call until `AtmosphericMixin` left `Vessel` in the
base-class narrowing build and a bag stopped pretending to be weather.
⚠⚠ A **worn** bag's container is the wearer (a `Creature` is a
`Container`), so bag → carrier → room is two hops — which is why the air
read is a walk and not a second step. See
[thermal.md](./thermal.md) § *Two questions, one step apart*.

**The pair IS persisted**, by the container's slice.
`ContentPlacement { hostIndex?, placement? }` in
`lib/persistence/PersistenceSlice.ts` records the host's **index
within the same contents list** (an owned host is content like any other
since the estate's goods half retired, 2026-11-24) plus the member's **path**
(`/platform/placements/on`) or the host's region name;
`PersistableLogic`'s placement pass re-`place`s on restore. ⭐ A region of
the container ITSELF (a pocket's key, W9) records `{ placement: 'left
pocket' }` with no host field, inside the coat's own slice; `restoreItem`
moves the clone straight into that region (a stale record is logged and
the host's arrival decides). An owned key in a coat's pocket rides the
owner's estate with `placedOn` naming the coat, and pass (6) puts it back. (An older
version of this doc said the relation reset on restart. That stopped
being true when the slice learned to record it.)

### ⭐⭐ What is under it — the drip (matter-model-overlaps D10)

`Containable.dripSlots(): BulkSlot[]` answers *what catches what drips off
me*, positionally and purely, in order: the interior of the vessel the thing
is IN (its container, when that holds liquid in an interior — a filter in a
crock's mouth, ash in its hopper), then of the vessel it stands ON (its
placement host, same test — a cone on its pot, a hoop on its pail), then the
surface of the floor of the place it is in (walking up past a carrier to its
feet). A vessel whose foot is open (`Bulkable.passesDripsThrough()` — a
mould) hands on to what IT drips to, so molasses off a loaf in its cone
lands in the pot beneath. `[]` when nothing is under it at all.
`BulkableApi.floorSurfaceNear` reads its floor off this chain.

`BulkableApi.drip(matter)` is the one primitive that uses it — ONE value
parameter, `{ from: BulkSlot, litres, via? }` (liquid leaving a vessel) or
`{ off: Stuff, material, litres, payload }` (liquid a solid gives up). ⭐
No caller passes a chain: the primitive asks the source. It fills each slot
in order by `transfer`, skips a vessel already holding a different liquid,
and puts the rest on the floor; a floor already wet with another liquid
takes none, and the rest soaks into the ground (`soaked` on the result —
a leak never waits on the floor). ⭐ Inside something that is not a vessel —
a jug in a pack, a crock in a chest — the drip wets that thing first, up to
its own water capacity, and only what it cannot hold runs on, to the floor
of the place it is in: at the carrier's feet when it is carried. A place is
not wetted, nor a body (what a carried pack does to the back under it is
textiles' layer rule, deferred). ⭐ With nothing under it at all — a band
of water, the void (`noDefaultFloor`), a thing standing nowhere — what runs
out runs away, lost into the water or the void, and the result says so
(`lost`). It never throws `DetachedError`: a drip is a read's consequence
as often as a write's (a leaking crock drains on `getBulkPayload`), and
reads never throw it; a write that must refuse checks its subject before
it changes anything. Its callers: the weep and the filter's flow, a mould's
drainings, a spent pan's liquor, a percolating heap's run-off, a burst
pipe's water — each used to pick its own receiver.

### ⭐⭐ Two layers of movement, and nothing else

**`ContainmentApi.move(item, dest[, placement])`** is the movement
primitive — the ONE way anything is put anywhere. **`MobileMixin`'s
`traverse`** is the other layer: a Mobile thing passing through a way,
arriving through `move` — whoever moves it (#375: a body's own act,
`LocomotionApi.go`, is the locomotion layer's, and ends in `traverse`).
There is no third call (`place` and `land` were folded in by the
assembly build, 2026-10-12).

A destination that offers placements and holds nothing — a desk, a
rack — is a placement: `move(apple, desk)` puts it ON the desk (the
host's default member), and `move(ham, rack, 'from')` names the member
when a host offers several. ⭐ A word naming an ENCLOSING region of a
Container (`move(key, coat, 'left pocket')`, or `in` on a desk with a
drawer region) is `placeIn` — into the host's contents, pair kept (W9). A
word that names no region is accepted on a container with an inside iff
it is region zero's own (`in`, `into`, `Placements.IN`: plain contents —
`move(board, loft, Placements.IN)`) and **throws** otherwise; a word is
never silently ignored.

```typescript
ContainmentApi.move(apple, desk);
// internally:
//   1. name = desk.resolvePlacement(word)       // the default, or the word
//   2. targetEnv = desk.getContainer()          // the room
//   3. desk.canPlace(apple, name)               // host veto → reason
//   4. the ordinary move into targetEnv
//   5. apple._setPlacement(desk, name)          // restamp
//   6. if Thermal, restamp()                    // see below
```

When the container actually changes the pair clears (the invariant
`move` always had): picking an apple up off a desk clears it.

⭐⭐ **Everything else a move implies is DERIVED in the primitive**, so
no caller remembers it:
- **custody** — an owned good records where it now is (`followCustody`,
  fired by `move` and by `Adornable.addFixture`), so it is where it was
  left after a restart;
- **title** — a FRESH good (arriving from nowhere: just made) is titled
  by derivation, in order: to whoever owned what it was **made from**
  (`StuffApi.clone(row, ctx, { madeFrom })` — the log's owner owns the
  boards, the customer's sample makes the customer's paper, whoever is
  acting and whenever it lands); else the person whose **hands** it lands
  in; else the **acting person**, inside a live command, where they
  stand (a room's `props:` laid down while somebody walks in are not
  theirs); else its recorded **maker**. Untitled otherwise — a restock, a
  prop. A good that already exists is never retitled by being moved, so
  taking one is theft. Nothing rides a timer: ownership never depends on
  how or when the act that made the thing was scheduled. (One trade rule
  stays a hand-stamp before arrival: ore hewn on shift is the house's —
  work for hire, not inheritance.)

⭐ **Step 5 is not optional.** `move` is a no-op when the container is
unchanged (a mug moving from one desk to another in the same room), so
nothing would restamp — and a member that encloses means the thing's
ambient scope just changed.

`move` to a placing destination throws `ContainmentError` on programmatic-contract violations
(no environment; `canPlace` vetoes). User-input failures are handled
upstream by `put`, which reads the veto's `reason` into prose.

### ⭐⭐ What is placed on a thing travels with it (D33, 2026-11-12)

When `moveCore` moves a host, every thing whose placement pair names
that host (found in the host's **old** environment) follows it into the
new environment **with its pair kept** — a carried tray brings its cups;
a belt taken off brings its pouches. ⭐ This is the SIBLING pair's rule
(`on`, `from`). What is IN a thing — a coat's pocketed key — is its
contents and travels as contents, with no follow at all (W9, D-W9-8). It is `moveCore` recursing on
itself (never `ContainmentApi.move`, which would clear the pair), so
witnesses fire and custody follows for each follower. Before anything
moves, the whole bring-along (`bringAlong`, recursive, one cycle guard)
is asked of the destination's `canAddContainable(f, { placed: true })`,
each follower on its own — so a body admits a belt's pouches as placed,
and a chest that cannot fit the tray's cups refuses the tray. A
creature placed on a moved host steps off (pair cleared, stays); a host
moved to `null` drops what was on it where it stood.

### `Placing.getPlaced(name?)`

Lazy walk; no maintained forward collection. The host walks its own
environment's contents — and, when it is itself a Container, its own
contents (an enclosing region: a pocket, W9) — and filters on
`getPlacement()`. With a `name`, only that member's items.
`Container.getLooseContents` never lists a thing in a region of the
container (it is listed under its region). For typical room sizes the walk is cheap;
hosts with very many placed items are content design that hasn't
earned a forward index.

### `Placing.canPlace(item, name): VetoResult`

Per-host gate, replacing the old boolean `canRest`. Default body, in
order: the name is not offered → `no-such-placement`; the member
`encloses` and the host is a closed `Sealable` → `shut`; **the member
fit** (size and carrying D4) — a region whose member `encloses` (a
pocket) checks the entry's `mouth` (`too-big-for-mouth`) and `volumeM3`
over what it already holds (`no-room` — what it holds is the host's own
contents in that region, W9); a member that `hangs` checks the
summed hanging widths against `hangingLengthM()` (`no-room-along` — the
first thing always hangs: a hook is a point) and the summed mass against
`bearsKg()` (`too-heavy-for`); `on` bounds nothing — else ok.
Authors override for shape-specific gates (a fragile shelf rejects
heavy items, a wax tabletop rejects hot ones). ⭐ The `reason` is what
the verb reads into its refusal, so name it for a player.

Item-side gates intentionally don't exist — the authoring intuition is
host-side (*"this host refuses X"*), not item-side.

### `Placing.bearingLoadN(item): number`

`@hook` (B104): the force this host bears down on a thing placed on or in
it, N, beyond the thing's own weight. `0` by default (a shelf, a bench, a
floor); a `ScrewPress` answers its platen for what stands on its bed. A
mould reads it as part of its load (`mould.md` § Pressing).

### The hanging length — `hangingLengthM`, `bearsKg`, `roomFor`

One mechanism for every thing others hang from — a belt, a bandolier, a
pack's straps, a saddle, a key ring, a pegboard, a tool rail. No belt
class: a belt is a `Garment` row claiming `[waist]` with `placements:
[from]`.

- `hangingLengthM()` — the host's longest side (a `round` host its
  circumference — a key ring). `Garment` overrides it while worn: π × the
  wearer's bare envelope width, × `SIZE_DEFAULTS.WAIST_FRACTION` (0.9) on
  a `waist` slot — a gnome's belt holds fewer pouches than an ogre's.
- `bearsKg()` — the material's `tensileStrengthMPa` × the host's
  cross-section ÷ g ÷ `HANG_SAFETY` (4). Unset strength = unbounded.
- `roomFor(key)` — what is left along the length, in words only
  (`plenty` · `one more pouch` · `a small thing` · `none`), never a
  number; `i belt` prints it.

Each hung thing takes its `Dimensions.hangingWidthM()` (its middle side;
a flexible thing its packed cube root). See [size.md](./size.md).

### `Placing.userFacingDetail`

MQL keyword bridge, mirroring `SlotSpec.userFacingDetail`. An author
declares `userFacingDetail: tabletop` and `put apple on tabletop`
resolves the keyword to the host via the Detailed-keyword path. Pure
MQL plumbing; placement hosts don't gain Slotted semantics.

⚠ Nothing reads it today beyond that bridge — `lib/ground/Floor.ts`
authors it and no consumer exists. Recorded on the narrowing slate.

### Rung 1: the containment read reaches the wire (cold-storage build)

The model has always known how each item sits and whether it is itself
a holder; the client was sent only `{ displayName, quantity,
primaryKeyword }` per contained item and threw the rest away, so a
fridge-with-a-freezer read as two anonymous boxes. Rung 1 stops the
discard. **Rung 2 — the recursive nesting view — is the next build; this
is the honest bytes plus a flat per-item read, no expand tree.**

Three subscribable fields carry it (the projection seam is
`SubscriptionApi.projectFields`, § [card-surface.md](./card-surface.md)):

| field | mixin | on | read |
|---|---|---|---|
| `placement` | `Containable` | `REF_FIELDS` | the member's own word — its path's leaf (`on`/`in`/`from`) — this item sits under, or omitted when loose |
| `holds` | `Container` **and** `Placing` | `REF_FIELDS` | `true` — this thing is itself a holder. A capability, not a count (`static`, never fires), true for an empty container; a thing composing both reads one `holds` |
| `placed` | `Placing` | `DETAIL_FIELDS` | the items placed on this host, grouped by member with the member's own `Placement.getHeading()` — the card half of `look`'s drill-in prose |

`placement` is name-keyed on the field bus, so a placing `move`
fires a `placement` `FieldChangedEvent` after `_setPlacement` (and the
`move` invariant fires it on the clear). `Container.contents`
`dependsOnFields: ['contents', 'placement']` so a placement change
inside an unchanged container still wakes the open container card, which
re-projects its children with the fresh placement. ⭐ `Chest` composes
`PlacingMixin` for a lid — so `look chest` reads *on the lid* (`placed`)
vs *in the box* (`contents`) rather than one flat list.

### Affordances live on Stuffs, not Details

`DetailedMixin` gives a Stuff addressable sub-parts for *description
only* — `look at door's handle` resolves and reads, but a Detail is
never itself an object a verb can target. **A sub-part that needs a
verb that DOES something — accepts things, holds things, can be picked
up — earns its own Stuff.** `userFacingDetail` (above) is the one
sanctioned bridge: it lets MQL resolve a keyword against the affording
host's real mixin (`Placing`, and `Slotted`'s own field of the same
name); the Detail never gains the capability itself. A bookshelf with
several genuine shelves is several `Placing` Stuffs, one per shelf —
not one Detail-with-its-own-Placing — keeping the substrate honest
about which sub-parts are actually interactive (graduated from the
affordance-verb slate, 2026-09).

### Presentation: `Container.getLooseContents(items?)`

Items appear in their enclosing container's contents naturally (the
apple is in the room). But a room *listing* shouldn't repeat an item
already represented by the host it sits on — the back-bar's bottles
read "on the back-bar", not as loose clutter beside the patrons.

`getLooseContents` drops any item whose placement host is itself in
the set. Three callers share it so the rule is uniform: `look`,
`sense`, and the inspection card (`Container.contents`).

⭐ **It is a METHOD, not an Api static, and that is the rule not an
accident**: it reads one container's own list and nothing else, and
the inspection card is a FIELD PROJECTION rather than a query, so the
rule has to be callable without MQL. See
[architecture.md § MQL is a VIEW over the model](../architecture.md) —
*anything expressible in MQL must also be expressible by function
call.* The `:loose` predicate (controllers-are-io W2) is one line that
calls this; it does not replace it — the three callers resolve their
visible set by one MQL query and still hand it here, which keeps the
guard below ([perception.md § The room listing](./perception.md)).

⚠ One clause of it is filed as a question rather than defended: the
`ids.has(host)` guard is set-relative and fires only when the caller
hands in a snapshot that already dropped a host while keeping its
contents — damage control for a lossy perception filter, not a
containment rule. →
[mql-predicate-parity](../slates/tech-debt/mql-predicate-parity-slate.md).

### The drill-in

Examining a placement host lists what is on it, **one line per member
it offers**, with the heading off the member's own row:

```
── On it: a shaker, a muddler and a strainer.
── Hanging from it: a prime cut of meat.
```

So a hook says *Hanging from it* where a shelf says *On it*, with
nothing in `look` or `sense` knowing the difference. A member whose
document authors no `heading` falls back to `With it`.

### The concrete hosts

**`Fitting`** (`platform/thing/Fitting.ts`,
`PlacingMixin(Good)`, `fixedInPlace = true`) is the
bare fixture things are placed on — a shelf, counter, table, rail,
hook, the bar's back-bar. ⭐ A row decides WHICH member it offers
(`placements: [from]` for a hook) and how airy it is, so a drying
rack, a meat hook, a cheese shelf and a wire line are all this class.

⚠ It was `Surface` until 2026-09-28; the rename is because the class
is no longer only about surfaces.

`Oven`, `Hearth` and `Campfire` compose `PlacingMixin` directly — a
range is a firebox you put a loaf IN and a plate you stand a pot ON,
and both limbs feed the same thermal couple.

### ⭐ `ContainmentApi.reachableFrom(actor)`

Everything `actor` can act on, **on-person first**: what they wear or
wield (`Slotted` occupants), then what they carry (`Container` contents),
then what shares their location, minus the actor. Deduped by `stuffId`;
held-before-floor ordering is part of the contract, so a first-match
consumer prefers your own gear over what happens to be lying about.

⚠⚠ **It applies NO perception**, deliberately. This is engine
bookkeeping, the same licence system mode takes. A *player* asking what
they can reach must be answered by the `reachable:[…]` MQL query, which
applies honest fog, recognition-relative naming and via-attribution.
Prefer the query whenever a viewer is involved.

⚠ **It is not `CommandController.reachableMarks(giver)`**, which is *what
you could aim something at* and therefore excludes the actor themselves.
The two differ by exactly one member, and the difference is the point.

⭐ **Why it exists:** the old `ContainmentApi.findReachable` was deleted
into MQL's `reachable` seed, which lives behind a sealed subdir only
`api/mql.ts` may import from. That left non-controller callers — a brain,
a logic singleton — with no sanctioned route, and **eleven** of them
wrote the two hops by hand. Deleting a finder is only half the job; the
other half is leaving the replacement findable from where the callers
are. See [antipatterns.md § Rebuilding the two-leg reach by
hand](../antipatterns.md).

### ⭐ `arrange`: a surface laid to a pattern

A `place-setting` document (`content/place-settings/`, `PlaceSetting`, `lib/craft/PlaceSetting.ts`, served by `CraftingApi.placeSettings()`; food-and-drink D62)
is a recipe that uses nothing up. It lists pieces `perPlace:` and `shared:`, each `{ piece, kinds, where }`: what a sentence calls it, what will do for it (a vessel's
`category`, a `utensilKind`, a tool capability, or a thing's row by path) and the placement it takes (`on` unless said). `order:` is its
place in the list a player is told, `occasion:` what it is laid *for* (*tea*). Shipped: plain, bar, shared, hold; tea in the testbed. A
shop window or an altar is a row (`ArrangeController.test`).

- ⛔ **No state.** Laid is what stands on it: `lay(table, by, places?)` counts the clean pieces there, brings the rest with `move`, and
  answers what is short. Take a fork off and it wants a fork.
- **How many**: the number asked for, else one for each seat in the place (never a bed or the floor), as far as the table's edge goes: two
  feet each, by its authored `dimensions`. A table of unknown size is never refused.
- **Which**: the one named, else the house rules' `norm: { setting }` ([sanitation.md](./sanitation.md); the lounge says *shared*),
  else plain. ⛔ Never anybody's culture.
- **Whose**: what nobody owns, what the layer owns, and what has the table's own owner. That last is the leave: a house's plates go on the
  house's table for anybody. Never off a counter or a check rack, and never what a person holds or wears.

### Verbs: `put`, `give`

⭐ **`put` resolves over N OFFERS**, not two branches. The controller
builds the ways this target can be put into or onto, in listing
order:

- **region zero** — the container's own interior — when the target is
  a plain Container and not a body. It is NOT a member (a chest has no
  compartments, it just holds things), but it borrows its words and
  its prose from the `in` document (`Placements.IN`, resident with every
  place). That is what
  makes *one region and many regions are the same thing* literal.
- **one per member** the target's row offers (`placements:`).

A typed preposition matches a member's PRIMARY word first, then any
secondary — which is how `put ham on hook` resolves `from`. No match
names what the host does take; two matches ask which. With no word,
a single offer is taken and several ask.

Dispatch: region zero → `ContainmentApi.move(item, target)`; a member →
`ContainmentApi.move(item, target, name)`. ⚠ A shut container is
refused **at the verb** with reason `shut`, never in `move` — brains
and restocks legitimately move goods into closed cupboards — and the
target stays BOUND, because a region you can name and be refused from
teaches, while one that vanishes from the parser reads as a bug.

The sentence is the MEMBER's: one Liquid template on its row,
rendered per audience, so `from` says *hang* with nothing in the
controller knowing the difference.

⭐ **Pockets by name** (size and carrying D26): a garment's offers are
its pocket regions, so `put key in coat` takes the one pocket that fits
or asks *"Which — the left pocket or the right pocket of the coat?"*
(`PlacementChoice`/`PlaceRefusal` carry `regions` when the matched offers
share a primary word); `put key in left pocket` names it. Chambers ALIKE
in character are filled by fit — the first that takes it, named in the
prose; chambers that DIFFER ask (§ Chambers). `put X in <person>` is
handing, not putting.

`give X to Y` is the **handed** idiom: after the giver's release gate,
`move(X, Y)` — onto them, a bag they carry, or, with nowhere for it, set
down at their feet with the routing's line (owner, 2026-11-15). A
recipient that does not carry takes nothing: *"The fish has nowhere to
take it. You keep it."* — asked before the release. The recipient is gated by the `mustBeAgent`
validator. See [carrying.md](./carrying.md).

## Locations, Coordinates, Zones

Moved out of `lib/spatial/` and into `lib/place/`. Rooms
(`Location` / `Location` / `SphericalLocation`), the coordinate
mixins (`CartesianCoordinatesMixin` / `SphericalCoordinatesMixin`), and
the concrete spatial zones (`CartesianZone`, `SphericalZone`) — together
with `ZoneApi` resolution and the setter-with-side-effects pattern — are
documented in [location.md](./location.md). The base Zone hierarchy
(`Zone` / `SpatialZone` / `FolderZone`) is in [zone.md](./zone.md).

## Exits, Doors, Adornable, ExitableVessel

Moved out of `lib/spatial/` and into `lib/boundary/`. The full
architectural reference for these — exits, the one `Boundary` each
way's two exits are the sides of (doors, windows, curtains, gates),
the `Adornable` / `Adornment` fixture surface, and `ExitableVessel`
(whose synthesized `in` / `out` carry no boundary — its own `Sealable`
is its door) — lives in [boundary.md](./boundary.md). Spatial keeps
the containers; boundary holds what connects them.

Locations and `ExitableVessel`s compose `AdornableMixin` so their
`getFixtures()` collection can host fixtures; that is the only
boundary-subsystem detail that lives in this doc. (A bare `Vessel`
is **not** Adornable — fixtures are an `ExitableVessel` concern.)
## Locomotion: `MobileMixin`

`lib/spatial/Mobile.ts`. The mover's side of movement. Composed by
Avatar today; future NPCs and vehicles will compose it too.

Base constraint: `MixinConstructor<Stuff & Containable>` — a mobile
thing that cannot be contained is nonsensical.

### Two modes: `traverse` and `teleport`

⭐ **The owner (#375):** *"mobile gives you two things: the ability to
move through exits, and the ability to teleport. they're distinct and
there's no such thing as 'teleporting through an exit'."*

**`traverse(exit, mode?, opts?)`** — ⭐ **the bare crossing**: this thing
passes through `exit`, under a locomotion mode (short name: `'walk'`,
`'climb'`, …; default the mover's own). It says nothing about who is
acting. It RETURNS a `TraversalGuard`; a refusal is never thrown. It asks
the way (`exit.canTraverse`), lets an exit apply the crossing itself, asks
the far side (`canEnter`), and moves. ⭐ Every far side speaks that protocol
(`ExitableMixin`): one that does not is a row that is wrong, thrown as a
`ContentError` on the place the way leaves (sweep-2 D12). `opts` are the crossing's WORDS —
`silent` (named in somebody else's line), `cause`/`by` (a body somebody
else moves: the bum-rush, the water) — the same shape as `teleport`'s.
A body going under its OWN power is the act, `LocomotionApi.go(body, exit,
mode?)`: the cascade → the mover's `beforeTraverse` → passthrough →
engagement → the place left's `canExit` → this; tabled in
[locomotion.md § Two calls](./locomotion.md). The move itself:

1. **Departure line:** `LocomotionApi.announceDeparture(move)` — one line
   for the whole party, built from the move
   ([messaging.md § Movement lines](./messaging.md#movement-lines--built-from-the-move)).
2. **State change:** `ContainmentApi.move(mover, destination)` —
   which fires its own containment-layer hooks (`canMove` /
   `canRemoveContainable` / `canAddContainable` / etc.).
3. **Conveyance ripple, the tow and the led:** for each occupant of the
   mover's slots, the bare `traverse(exit, mode, { silent: true })` if
   Mobile+Containable (carried: no act — no cascade, no flee, no exertion
   — and no line of its own), else `ContainmentApi.move(occupant,
   destination)`; a hitched cart follows; each led animal its own act,
   `LocomotionApi.go(animal, exit, undefined, { silent: true })` — every
   gate, no line of its own. See
   [conveyance.md § Conveyance ripple](./conveyance.md#conveyance-ripple).
4. **Arrival line:** `LocomotionApi.announceArrival(move)` — once the
   party is across; the crossing's pace rides its own frame as `meta.pace`
   (organism-sleep D10), so the place's sensors are exactly who hear how it
   came: a light sleeper wakes to a walk or a run, not to a sneak
   ([sleep.md § Asleep](./sleep.md)). A jump passes no pace.
5. **Traversal post-hooks:** `onExited` (source), `onEntered`
   (destination), `onTraversed` (mover). ⚠ A mixin implementing one
   CHAINS the inner implementer (`Cartographer` used to shadow
   `Respiration`'s `onTraversed` on every Avatar). ⭐ A plain `Location`
   implements neither place hook (sanitation R1c): the commons asks ride
   the crossing itself (`crossExit`) beside the floor's `receiveTraffic` —
   the arrival floor's `noteFoundBy` when it remembers somebody, and a
   leaver's `noteLeftUnwashed` when its own dirt is on its hands.

The `go` verb routes through `LocomotionApi.defaultModeFor(actor)` —
a three-tier chain (explicit setting → bodyplan default → `'walk'`)
— rather than the older `resolveSetting` shape. Literal mode verbs
(`walk`, `climb`, `swim`, `fly`, `ride`, `drive`) extend
`LocomotionControllerBase` with a one-line `modeName()` override. See
[locomotion.md](./locomotion.md).

**`teleport(destination, opts?)`** — Exit-less
move. Default narrates departure + arrival (*Wren is gone.* / *Wren is
suddenly here.*); `{ errand: true }` for an errand whose walk the world
skips (*Tolla leaves.* / *Tolla arrives.*); `{ cause }` for a cause's own
words (the TPA's first-jump line is its `self`); `{ silent: true }`
suppresses both — login spawning uses it: a newly cloned avatar shouldn't
be announced before the player has even seen the room.

⭐ **`MobileMixin` also affords the `teleport` VERB**, beside `go` and
`goto` — the TPA reform moved it off `AuthorMixin`, where it had been a
wizard tool, on the grounds that *teleportation is a way of moving and
belongs to whatever moves*. The verb is the kernel's and the teleport
NETWORK is the `tpa` pack's; they meet over the `TravelNode` shape
(`lib/travel/TravelNode.ts`) and neither imports the other, so a
platform-only boot still teleports the people entitled to. Forks, in
order: free movement inside an extent you hold → a travel node's
timetable or ride → the anchored spell. See
[fasttravel.md](./fasttravel.md).

### Movement lines

Mobile does not word them. `crossExit` and `teleport` build a `Move` and
call `LocomotionApi.announceDeparture` / `announceArrival` — the same one
kernel piece a booth, moderation, a river or a trap calls. The tiers (the
cause → the way → the place → the mover's kind → the derived default), the
template pieces and the rule that the mover reads nothing about having
moved are in
[messaging.md § Movement lines](./messaging.md#movement-lines--built-from-the-move).
An exit that moves the body itself (`applyTraversal` — swept off a ford)
says its own words, and the crossing still runs the look when the body's
room changed.

### Witness hooks summary (movement)

| Hook | On | Fires from |
|---|---|---|
| `canTraverse(via)` | the exit | `Mobile.traverse` (pre); the act's cascade too |
| `beforeTraverse(via)` | mover | the act, `LocomotionApi.go` (pre) — never a bare crossing |
| `canExit(mover, via)` | source room | the act, `LocomotionApi.go` (pre) — a body leaving of its own accord; never a bare crossing |
| `canEnter(mover, via)` | dest room | `Mobile.traverse` (pre) |
| `onExited(mover, via)` | source room | `Mobile.traverse` (post) |
| `onEntered(mover, via)` | dest room | `Mobile.traverse` (post) |
| `onTraversed(via)` | mover | `Mobile.traverse` (post) |
| `canMove(to)` | item | `ContainmentApi.move` (pre) — ⚠ class invariants only, see below |
| `canRemoveContainable(item)` | source container | `ContainmentApi.move` (pre) |
| `canAddContainable(item)` | dest container | `ContainmentApi.move` (pre) |
| `onContainableRemoved(item, to)` | source container | `ContainmentApi.move` (post); `to` is where it went |
| `onContainableAdded(item, from)` | dest container | `ContainmentApi.move` (post); `from` is where it was |
| `onMoved(from, to)` | item | `ContainmentApi.move` (post) |

The traversal layer fires from `Mobile.traverse` and is exit-aware.
The containment layer fires from `ContainmentApi.move` and runs
regardless of whether an Exit was involved (so `teleport` and
`StuffApi.clone`-then-place still trigger the containment hooks).

### ⚠⚠ `canMove` is a class invariant, never "a person can't take that"

It is the lowest-level veto in the system, and the tempting one. It fires
inside `ContainmentApi.move` — *the* chokepoint, which a remodel, a
`place`, a room being rebuilt and an author rearranging scenery all go
through. A veto there says the move is **impossible**. It also takes no
actor, so it cannot reason about who is doing the moving even if you
wanted it to.

What you almost always mean is narrower: **an agent cannot pick this up
or carry it off.** That is `fixedInPlace` — a persistent, authorable
state on `ContainableMixin`, read by the verbs that model *a person
taking a thing* (`get` refuses with `fixed-in-place`; `hitch` is already
gated by `HaulableMixin` composition). The wall TV is *mounted*, not
*immovable*, and the two are different facts.

Being a per-instance field is the other half of the argument: whether a
given screen is bolted to the wall or standing on a counter is the ROW's
business, and a class-level veto could never say. `Screen.canMove`
(refusing every destination but a `Location`) was the one production
override in the tree; it is gone, and `canMove` now has **no production
users** — the seam stays for a genuine class invariant, and
`witness.test.ts` holds its contract.

A structural invariant is the case that *does* belong at the chokepoint,
and there is one: an attached `Adornment` throws rather than sliding into
a container's `getContents()`, because it lives in the host's
`getFixtures()` tier and moving it would corrupt two-tier bookkeeping.
That is not a policy about who may act — it is the data model refusing to
be made inconsistent. **Structural invariants throw at the chokepoint;
"a person can't lift that" is a capability test on the verb.**

### Conveyance ripple

After `ContainmentApi.move(mover, destination)`, `Mobile.traverse`
walks the immediate level of the mover's slot map and ripples each
occupant by capability: Mobile occupants the bare `traverse(exit, mode, {
silent: true })` — their hooks and their look, but no act and no line of their own
(the mount's line names its rider); non-Mobile occupants fall back to
`ContainmentApi.move`
silently (the container model). A veto on a rider's `canTraverse`
leaves them behind without aborting the host. The chain self-
recurses through each Mobile occupant's own `traverse()` call, so
the saddle-on-horse-with-rider-with-backpack case just works.

The ripple makes mounts work: a horse moving carries any rider in
its mount slot, and a saddle on a horse with a rider in the saddle
ripples through both layers. See
[conveyance.md](./conveyance.md) for the full story.

### `engagedMode` and the slot-release witness

`MobileMixin` carries a runtime-only `_engagedModePath: string | null`
field (NOT in `fieldMeta`'s persistent entries — a reloaded actor wakes up
unengaged). `getEngagedMode()` resolves it via the singleton cache;
`setEngagedMode(mode)` stores `mode.getTemplatePath()`.
`isEngagedIn(mode | name)` is polymorphic — accepts either the
singleton or a short-name / full-path string.

`LocomotionApi.engageAround(actor, mode, exit, action)` is the
engagement scope the act (`LocomotionApi.go`) runs a self-powered crossing inside
(callers never call it): it sets engagedMode, runs the inner
traversal, then conditionally clears engagedMode based on
`isTransientEngagement(mode, exit)` — passthrough modes (ride / drive)
stay set; walk / vehicular modes clear; climb / swim / fly clear if
the destination doesn't still expose the relevant enablement.

`Mobile.onSlotReleased(host, slotName)` is the witness invoked
synchronously by `Slotted.vacate`. The default body clears
engagedMode when the mode is passthrough AND the vacated host
composes the engaged mode's `conveyanceMixin`. A dismounting rider's
engagement clears automatically without controller-side bookkeeping.
See [locomotion.md § Engagement lifecycle](./locomotion.md#engagement-lifecycle).

### Location floors

Floors are first-class entities — `Adornment`s on the Location's
`Adornable` surface, composing `FloorMixin` over `Postured` (see
[posture.md](./posture.md)). ⭐⭐ **Since the ground build every Location
has one by construction**: `Location.ensureFloor()` mints
`TemplatePaths.defaultFloor` at `onCreate` unless the room authors a
floor of its own or opts out. The v1 note that used to sit here — *"no
class-level default; floor presence is authored per-Location"* — is
retired: 27 of 180 Locations had a floor, and per-Location authoring was
a choice nobody was making.

The room's one read for its floor is **`Adornable.getFloor()`**. Three
resolvers used to answer that question three times over by scanning
fixtures-then-contents for any Bulkable with a surface slot; they all call
`getFloor()` now and keep their own `hasSurfaceBulk()` check, because a dry
posture floor is a floor and a puddle needs the slot.

```yaml
# Nothing at all — the room gets the default floor, which resolves its own
# material down a five-rung ladder (see posture.md).

# A material and a construction, without authoring a floor row:
data:
  floor: { material: /stuff/idea/material/rock/granite, worked: true }

# Not standable at all — the void, and the water pack's mid-water bands
# (mid-air when it exists); the place says why (`noGroundLine`). ⚠ A different question from `onGrade`, which asks whether the
# ground continues BENEATH a floor that exists.
data:
  noDefaultFloor: true
```

## Direction Vocabulary: `NavigationApi`

`api/navigation.ts`. The canonical direction table for cartesian
zones. Spherical and vessel directions live outside this table —
callers treat an `undefined` result as "not cardinal, try as a
semantic label."

The 10 cardinals: `north`, `south`, `east`, `west`, the four diagonals
(`northeast` / `northwest` / `southeast` / `southwest`), `up`, `down`.
Each has:

- A long-form name (canonical).
- Single-letter and two-letter aliases (`n`, `ne`, `u`, ...).
- A `[dx, dy, dz]` offset. **`y` grows north** (matches map-up
  convention); **`z` grows up** (standard).
- A canonical inverse (`north ↔ south`, `up ↔ down`, etc.).

Public methods (all on `NavigationApi`):

- `normalizeDirection(input)` → canonical `CardinalDirection` or
  `undefined`. Trims and lowercases.
- `invertDirection(direction)` → canonical inverse, or `undefined` for
  non-cardinals.
- `directionOffset(direction)` → `[dx, dy, dz]` triple, or `undefined`.
- `isCardinalDirection(direction)` → boolean.
- `cardinalDirections()` → readonly array of all 10.

Used heavily: `Location.addExit` validates against
`isCardinalDirection`; `CartesianZone.getNeighbor`
goes through `normalizeDirection` and `directionOffset`;
`Exitable.addBidirectionalExit` uses `invertDirection` for inferred
opposites; `MobileMixin`'s arrival resolver uses `invertDirection`
for "arrives from the south."

## Loading and Lifecycle

Three runtime mechanisms that operate across the spatial layer at load,
traversal, and destroy time. They all rest on the singleton index in
`StuffApi` (the `byTemplatePath` Map).

### Singleton infrastructure

`StuffApi.singleton(path)` is a generic cache-or-clone tool. It walks
`byTemplatePath`, returns the unique live instance for `path` if any,
otherwise routes through `clone()`. Throws on multi-instance
collision (caller mixed `clone()` and `singleton()` on a class that
doesn't compose `SingletonMixin`).

`SingletonMixin` (`lib/stuff/Singleton.ts`) is the enforcement layer.
Composing classes refuse a second `clone()` for the same templatePath
— the pre-flight in `clone()` checks `MixinApi.hasMixin(cls,
Mixins.Singleton)` against `byTemplatePath`. This makes the framework
itself the single source of truth for "is there already an instance
for this path?", not the call site.

Today, `CartesianZone` and `SphericalZone` compose SingletonMixin —
each zone template has at most one live instance. `ZoneApi` gets path
caching for free via `StuffApi.singleton` and no longer carries its
own bookkeeping. Content authors who need "this Location is unique
by path" (Town Square, the Vault) compose SingletonMixin on their
specific subclass; the base `Location` is deliberately not singleton
so that future `MultiLocation` patterns (procedural deserts,
self-rearranging chambers) can produce many instances per template.

### Destroy choreography

`StuffApi.destruct(stuff)` runs `stuff.onDestruct()` and then
`stuff.destroy()`. Spatial-side `onDestruct` implementations:

- **`Location.onDestruct()`** detaches from the owning Zone
  (`zone.removeLocation(this)`), clearing coordinate-keyed
  indexes (CartesianZone grid, SphericalZone focusIndex).
  Concrete subclasses inherit. `ExitableMixin.onDestruct`
  (lib/boundary/) chains here after handling the exit-side
  teardown — see [boundary.md § Doors](./boundary.md#doors) and
  [boundary.md § Exits](./boundary.md#exits).
- **`Zone`:** refuse to destruct while non-empty — caller drains
  rooms first. `CartesianZone` additionally clears
  `derivedCache`.
- **`AdornableMixin`** (composed on Location and ExitableVessel) walks
  `getFixtures()` and destructs each. See
  [boundary.md § Adornable / Adornment](./boundary.md#adornable--adornment).

## Persistence Notes

The spatial subsystem is mostly auto-persistent through
`fieldMeta`'s persistent entries:

- `CartesianCoordinatesMixin`: `coordinates`.
- `SphericalCoordinatesMixin`: `coordinates`, `radius`.
- `SealableMixin`: `isOpen`.
- `Zone` subclasses: `name` (and `cellSize` on Cartesian).
- `Vessel`: `transmissionFactor` (the encumbrance attenuation; default
  1.0) — plus whatever its mixins contribute.

One intentional non-persistent:

- **`Containable.environment`** is NOT in `fieldMeta`'s persistent entries (see
  `Containable.ts:71-76`). It's a reference to another Stuff; the
  classes that compose Containable must declare a custom
  `persistenceHandler` to choose how to serialize the reference.
- **`zone`** on every Stuff is runtime-only today. The authoritative
  source is the `domain` template path — see
  [state-model.md § Stamped-on-Stuff Fields](./state-model.md#stamped-on-stuff-fields).

## Cross-References

- [architecture.md § Class Hierarchy](../architecture.md#class-hierarchy)
- [architecture.md § Available Mixins](../architecture.md#available-mixins)
- [antipatterns.md](../antipatterns.md) — `ContainmentApi.move` over
  raw `setContainer`, `creature.travel()` over `creature.move()`.
- [templates.md § Clone Pipeline](./templates.md#clone-pipeline) —
  zone resolution at clone time.
- [state-model.md § Paths and Collections](./state-model.md#paths-and-collections)
- [messaging.md](./messaging.md) — Scene composer used by Mobile.
- [prose.md](./prose.md) — Liquid templating used by `Exit.messageOut`
  and the Mobile default settings.
- [shell-environment.md § resolveSetting](./shell-environment.md) —
  cross-host setting resolution used by Mobile defaults.
- [light.md](./light.md) — the Light & Boundary subsystem on top of
  Door, Adornable, and the per-room walks.
- [perception.md](./perception.md) — viewer-aware-query pattern.

---

## `airExposure` on `PlacingMixin` (extraction W1)

A persistent, authorable fraction (default `1`) with `getAirExposure()` /
`setAirExposure()` — **how much of a thing placed on this host the air
actually reaches.** Read by the two-way arm of the per-instance water state
([spoilage.md § The water state](./spoilage.md)), never by anything spatial.

Three rungs decide it: **enclosed is `0`** (a thing whose immediate container is
not a Location exchanges nothing — a sack, a chest, a pack, a pot), else the
host's own number (read off `getPlacement()`), else
`cure.groundExposure` (`0.35`) for bare ground.

⭐ Drying is **surface-limited**, and that one dial is the whole reason cheese
sits on slatted shelves and turf is built into a lattice: a ham on a stone floor
dries on top and goes off underneath — and a ham HUNG from a hook
(`airExposure: 1`, the shipped meat-hook row) is in the air on every
side, which is the case the number existed for before anything could
express it. ⚠ The enclosed rung is also what keeps the
store sparse — *a read that would change nothing writes nothing*, so the common
case (a ration in a pack) never starts a clock.

---

## History — `Surfaced` → `Placing` (the placement build, MR !302)

`f9107486f..f28eff91d`, 2026-09-28. Recorded because the rename is a
model change wearing a rename's clothes, and because two of the things
it turned up were older than the build.

**What moved.** `SurfacedMixin` → `PlacingMixin`; `_restingOn` → the
pair `(_placementHost, _placementName)`; `canRest(item): boolean` →
`canPlace(item, name): VetoResult`; `getResting()` → `getPlaced(name?)`;
`ContainmentApi.placeOn(item, host)` → `place(item, name, host)`;
`platform/thing/Surface` → `Fitting`; the persisted struct `Placement`
→ `ContentPlacement` (the name freed for the vocabulary Idea, and
distinct from combat's own `type Placement`).

⭐ **`ContainmentApi.looseContents` became `Container.getLooseContents()`.**
A free Api function reading one container's own list, twelve lines
below that file's own comment saying the read-wrappers were removed
*"because those reads live on the objects themselves."* It is a method
now, and [architecture.md § MQL is a VIEW over the model](../architecture.md)
is the rule that came out of arguing about where it belongs.

**Two shipped defects the build's drive surfaced**, neither reachable
by any test:

- ⚠⚠ **Nothing in the world melted from being warm.**
  `Thermal.reconcilePhase()` had three callers — a lit `Furnace`, two
  spell endpoints, and tests — so a block of ice on a hot floor sat at
  its melting point forever with the latent accumulator untouched. The
  phase engine was complete and had no ambient driver.
  `reconcileThermal` drives it now, narrowed to `Meltable` hosts.
- ⚠⚠ **The `coldStorage` archetype satisfier was wrong on both rungs,
  in opposite directions.** The space rung asked whether a room was
  `Thermal` — no `Location` is, so a 279 K cold store authored for
  exactly that satisfied nothing, ever. The holder rung asked only
  *insulated and closable* with no temperature test, so Dave's Bar
  reported cold storage MET on an empty ice bin. Both rungs are
  repaired and `Archetype.ts`'s own docstring now states the bar.

**And a gap that is not spatial's**, filed rather than fixed: a body
could not author its own temperature (a *space* always could), so a
row shipping a block of ice minted one at room temperature.
`ThermalMixin.stampedTemperatureK` is authorable now — see
[thermal.md](./thermal.md).

`Chamber` — a compartment with its own air, the first honest composer
of the `in` member — was deferred by the project owner rather than
built. Its full specification, including the `AtmosphericMixin`
widening it needs (the mixin's base constraint is `Stuff & Container`
and a compartment is not a Container), was graduated into
[fridge-design-pack](../slates/trades/fridge-design-pack.md) at this
build's sweep — written against the shipped tree and executable cold.

## ⭐ What a word means on a host (controllers-are-io D11)

`put` asks the target. `PlacingMixin.placementFor(word)` and
`ContainerMixin.placementFor(word)` answer the same way, over the
`PlacementOffers` value object (they compose in either order on a
desk-with-a-drawer): region zero first when the host is a plain container, then
one offer per member; a typed word means the member whose primary word it is,
else any member that answers to it; no word means the only offer, or *which of
them*. `SlottedMixin.openSlotFor(item, word)` is the slot rule (a slot is more
specific than a container, and a body never answers), and `seatInSlot` is the
move and then the occupancy. `ContainmentApi.move` stays the one primitive.

⭐ The witnesses are told the other end of the move, a second argument and never
a search of the frame: a feeder notes who filled it (`from`), a tanpit lifts a
hide for the hand it went to (`to`). A forwarder forwards both.

## History — placements became documents (2026-11-09)

Documents path identity: the `Placement` vocabulary moved from singleton
Ideas warmed at boot by `PlacementCatalogue` (deleted, with its boot line
and the `ContainmentApi.placement*` statics) to `placement` documents
cited by path, resident by construction (`Place.onCreate` — since
load-on-use W10 the boot, as `ContainmentApi`'s `needs` — the
`placements` setter, the restore pass). See git log for the
`reqs/documents-path-identity` branch.

## History — size and carrying (2026-11-12)

`39d4ba23e..50f562ed4`. Containers bound what goes in them
(`fitRefusal` in the default `canAddContainable`); a body places what
arrives (`arrivalFor`, W8 — the W7 `loose-on-body` veto and the
`receive` family it guarded are gone), a carrier routes the rest (W8i —
onto the body, then a bag or the floor, every step a true move) and
`move` throws on a non-carrier; placement
entries became named regions (`pocket` the fourth member until W9 folded
it into `in` — a pocket is a region of a Container — `from` gained
`hangs`/`fastens`, the member fit in `canPlace`, the hanging length);
`moveCore` carries a host's placed things with it (D33); `put` names
pockets and `give` hands over with plain `move` (W10i: `directMove`
retired). See [carrying.md](./carrying.md)
and [size.md](./size.md).

**Finalize (2026-11-16; the whole build is `39d4ba23e..HEAD`, MR !576).**
Pockets are chambers of a Container (W9; one interior OR a set of
chambers, D-W10-14); alike chambers fill by fit, differing ones ask — and
a programmatic `move` into differing chambers with none named throws;
`reachRefusal` gained `packed` and the region of a shut chamber;
`getReachableContents()` lost its rungs; `put`'s home-setting retired with
homes (W10).

## History — matter-model overlaps (MR !644, 2026-11-20)

One drip: `Containable.dripSlots()` (in → on → the floor) and
`BulkableApi.drip` replaced five callers' receiver choices;
`Bulkable.passesDripsThrough()` lets a mould's open foot hand on;
`GivenUpSlot` lets a solid give up liquid through the one transfer. See §
What is under it — the drip.

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### A walk over "what is in this room" that forgets its fixtures
> **ap** · reach `local:spatial` · guard `judgment` · caught `drive` · live
> **Rule:** A fixture (an adornment on a place) is not in `getContents()`; every walk over a room's things decides about `getFixtures()` too.

**Don't** walk a room's `getContents()` and assume you have seen everything in it. An adornment (a hung lamp, a sconce,
a wall screen, the room's own floor) lives in the place's fixtures, not its contents. **Do** decide, for every
room-wide walk, whether fixtures belong: a fire tick, a light or air computation, the verbs a room offers, a flash's
victims. And when a class gains `AdornmentMixin`, list the walks that will now miss it.

*Evidence:* thing-rows !776 hung ten lanterns as adornments. Three walks missed them, each found separately: the fire
tick never burned their oil (drive), the room offered no `light`/`douse` (walk), and the CO₂ and smothering pass
skipped them (`/finalize` audit). And the fix for the verbs first over-reached: the room's own floor is an
adornment too, so it began offering `pour` and `fill` in every room; the walk is narrowed to fixtures that are not
fixed in place.

### A movement veto where you mean "a person can't pick that up"
> **ap** · reach `local:spatial` · guard `judgment` · caught `review` · live
> **Rule:** Don't override canMove to stop carrying — set fixedInPlace and let the taking verb refuse; canMove is for class invariants.

**Don't** stop an object being carried off by overriding `canMove` —
the pre-move veto that fires inside `ContainmentApi.move`. **Do** mark
it `fixedInPlace` and let the verb that models *a person taking a thing*
refuse.

```ts
// WRONG — the lowest-level veto in the system, standing in for a
// capability test. It fires inside the chokepoint that a remodel, a
// `place`, a room rebuild and an author rearranging scenery all use, so
// it says the move is IMPOSSIBLE rather than that this actor may not
// make it. It also takes no actor, so it could not tell the difference
// even if it wanted to. And it is class-level: a screen standing on a
// counter is the same class, and this can never say so.
canMove(to: (Stuff & Container) | null): VetoResult {
  if (to === null || to instanceof Location) return { ok: true };
  return { ok: false, reason: 'mounted' };
}

// RIGHT — a persistent, authorable fact about THIS object, read by the
// verb that models taking. `get` refuses; everything else still moves it.
this.fixedInPlace = true;   // or the row authors it
```

The general shape: **a veto at a chokepoint answers "can this happen at
all"; a capability test on a verb answers "may this actor do it".**
Reaching for the first when you mean the second is easy, because the
chokepoint is the one place you are certain every path goes through —
which is exactly why a policy planted there catches every path that
isn't a player.

Mounted is not immovable. The tell is a veto whose reason is a *fact
about the object* (`'mounted'`, `'bolted down'`, `'too heavy'`) rather
than about the operation: a fact about the object is state, and state
belongs in a field the row can author. A retired wall-screen class's `canMove` was the tree's
only production override, found in the libations review; `canMove` now
has no production users and stays for genuine class invariants. See
[spatial.md](./spatial.md) § *`canMove` is a class invariant*.

Structural invariants are the case that *does* belong at the chokepoint
— an attached `Adornment` throws rather than sliding into a container's
`getContents()`, because it lives in the host's `getFixtures()` tier and
the move would corrupt two-tier bookkeeping. That is the data model
refusing to be made inconsistent, not a policy about who may act.
