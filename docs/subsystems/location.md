# Location subsystem

Source of truth for `packages/server/src/mud/lib/place/` — the
world's **geometry** (rooms, coordinates, concrete spatial zones) plus
the **Warren** elastic-graph substrate (the "multilocation" pattern) —
and the lounge content that rides it
(`packages/server/src/mud/world/lounge/`). Read this before editing in
the area.

`lib/place/` carves the room/coordinate/zone geometry out of what was
`lib/spatial/`; `lib/spatial/` now holds only the containment/movement
substrate (Container, Containable, Mobile, Placing, Sealable — see
[spatial.md](./spatial.md)). The base Zone hierarchy (`Zone` /
`SpatialZone` / `FolderZone`) lives in `lib/zone/` (see
[zone.md](./zone.md)); only the concrete coordinate zones
(`CartesianZone`, `SphericalZone`) — whose identity *is* a coordinate
frame — sit here under `lib/place/`.

This doc has two parts: the **geometry** (Locations, Coordinates, Zones)
that everything spatial builds on, and the **MultiLocation / Warren**
substrate + the lounge that uses it.

---

## Locations

`lib/stuff/Place.ts` is the abstract base. Pure structural role:
"any Stuff that can hold other Stuff but doesn't itself live inside
something." Composition layers
`AddressableMixin(AmbientLitMixin(AtmosphericMixin(AdornableMixin(
ContainerMixin(Stuff)))))` — so every concrete Location picks up
biome-aware atmospheric state ([biome.md](./biome.md)), a rooted
address ([address.md](./address.md)), and an ambient light level
([light.md](./light.md)).

> **Corrected 2026-07-31.** This line previously read
> `AtmosphericMixin(TangibleMixin(AdornableMixin(ContainerMixin(Stuff))))`,
> which was wrong twice over: a Location is **space, not matter**, so it is
> deliberately NOT `Tangible` (no material, no mass — that is the seam
> `Thing`/`Vessel`/`Agent` ride, and the same seam that decides what can get
> wet), and `AddressableMixin` was missing. `AmbientLitMixin` is the
> houseplant build's addition — the mixin shipped long before, but **no
> location class composed it**, so `ambientIntensity` was authorable nowhere
> and every room read pitch-black. It is inert by default (the perception
> walk skips a zero-flux ambient), so an unauthored room reads exactly as it
> did before. See [husbandry.md](./husbandry.md) § Content.

Two derived-geometry methods (`getVolume(): Quantity<'m³'> |
null` and `getCeilingHeight(): Quantity<'m'> | null`) live on
`AtmosphericMixin` with null-returning defaults; concrete Location
subclasses override per their topology (and Vessel can too, when a
particular vessel has a meaningful interior volume).

Concrete rooms layer Visible, Exitable, and a coordinate mixin on top:

- **`Location`** = `Exitable(CartesianCoords(Visible(Location)))`.
  Overrides `addExit` (async — awaits zone resolution) per the
  **cardinal-only-intra-zone exit invariant**: cardinal directions
  (`north`/`south`/`east`/`west`/diagonals/`up`/`down`) are accepted
  unconditionally; non-cardinal labels (`portal`, `office`) are
  accepted only when the destination's templatePath resolves to a
  *different* zone than the source's. The check is eager and
  path-based — `ZoneApi.resolveZoneForPath` walks template ancestry
  to compute each side's zone without loading the destination room
  as a Stuff. Intra-zone non-cardinal exits throw with a diagnostic
  naming both seed paths and the shared zone. Per the
  cardinal-only-intra-zone exit invariant (see [zone.md](./zone.md)).
  ⭐ **The edge rules** (boundary build, 2026-11 — every way): inside a
  zone a way joins ADJACENT cells through OPPOSITE sides and its opening
  (the way's own, `Exit.getOpening`) fits the face — or it is a **track**
  (`kind: /platform/idea/exits/track`), the long walk over open ground to a
  place on its bearing with no room between. Across zones (a holding, a
  ship, a patch is a zone of its own) a way is a threshold and nothing is
  checked; a way that breaks
  a rule installs **unbuilt** with a diagnostic, and `lint:locations`
  (`wayEdges`) checks it from the rows' `coords:` and `kind:`. See
  [boundary.md § The edge rules](./boundary.md#the-edge-rules--every-way-inside-a-zone-is-true-to-the-grid).
- **`SphericalLocation`** = `Exitable(SphericalCoords(Visible(Location)))`.
  No restrictions on `addExit` direction labels — spherical zones
  have no implicit adjacency, so semantic labels are the only way to
  author exits.
- ⭐ **The durable singleton coordinate room is a SHAPE, not a class.**
  One row, one room, in a zone's grid, whose `props:` write back to
  `holder_snapshots` — for the bespoke stateful venue: a hand-authored
  farm whose beds must keep their soil state (`captureHostOf` walks to
  the nearest persistable ancestor, and a plain `Location`
  gives it none). The shape is

      PersistableMixin( … Locale)

  with `Persistable` **outside `Container` and `Staged`** — declared
  pairs, held by `lint:mixin-order` (its `cleanupOnDestruct` must fire
  before the inner `Container` evacuates, and its `applyProps`/`applyCast`
  wrap `Staged`); it is not "outermost": since the cms build no mixin has a
  fixed position, only declared pairs fix an order
  ([mixins.md](./mixins.md)) — and over `Locale` rather than the
  permissive base — ⚠⚠ **a durable room over the permissive base would
  silently share ONE `holder_snapshots` scope across every mint.**
  `StuffApi.singleton` is the establishing context (restore-or-seed, the
  venue-`Stock` seam); cast rides `cast:` as anywhere.

  The shipped example is forestry's `Wood`
  ([forestry.md](./forestry.md)), which is this shape with two mixins
  composed beside `Persistable` in its own stack. ⚠ A one-line
  `PersistentLocale` class existed for this cell of the
  taxonomy and **no row ever named it** — the one real consumer could not
  extend it anyway, because it needed mixins in its own stack.
  It was retired by the base-class narrowing build; the RULE is what was
  load-bearing, and it is written here now instead of being inferred from
  a class nobody instanced. The keyed multi-instance interior unit
  remains `PersistentLocation`; the spherical twin is derived the same way
  when a spherical venue first needs one.

- ⭐ **A place beside a named water** — `platform/place/Shore`
  (`ShoreMixin` over `Locale`: a mere's shore, the
  heath by its tarn, a ship's deck, the headland) and
  `platform/place/Quay` (`ShoreMixin` over `Street`: a lit public
  waterfront, the wharfside bank). Maritime revision 3. Like `Street`,
  a class those rows PICK — never a field every room carries blank. The
  place names its water as one of its own features (`waters: { river:
  kestrel:confluence }`); `look river` reads it, the fishing verbs bind
  the place, and `fill`/`drink`/`wash` draw from it. ⚠ A waterside place
  of any OTHER class (a riverside dyehouse) needs its own composed class
  — the recorded cost (`shore-as-place-slate`).
- ⭐ **A place that IS a small water** — `platform/place/Pool`
  (`SwimmableMixin(ShoreMixin(Locale))`: the cove
  off the estuary strand). The PLACE is the water: being in it makes its
  ways swimmable, an exit whose destination is one is swimmable INTO it
  (`LocomotionLogic`'s far-side rule), and it cites the water it is
  (`waters: { pool: … }`) so `look pool` reads it and `fill` draws it.
  A frozen pool is not swum (derived from the read). Review, 2026-10-13
  — it retired the `StillWater` thing that stood in the pool and on the
  strand. See
  [fishing.md](./fishing.md) § the shore and [bulk.md](./bulk.md)
  § a slot held by a place.

Both compose `VisibleMixin` so a `look` on the room returns its
description; `NamedMixin` is opt-in for rooms that take proper names
("Town Square").

Both override `getZone()` with a narrowed return type:
`Location.getZone(): CartesianZone | null` and
`SphericalLocation.getZone(): SphericalZone | null`. The cast-by-
invariant lives at the boundary method (each `Zone.addLocation`
rejects mismatched coordinate types), so call sites within the
concrete location see the narrowed type for free —
`Location.getSizeScale()` reads `getZone()?.getCellSize()`
without any local cast. See
[antipatterns.md § "instanceof, virtual methods, and cast-by-invariant"](../antipatterns.md)
for the underlying pattern.

## Coordinates

Two coordinate mixins, both pure data carriers. Grid registration and
neighbor lookups live on the `Zone`, not on the coordinate mixin.

**`CartesianCoordinatesMixin`** (`CartesianCoordinates.ts:24-50`):
`coordinates: [x, y, z]` plus `getX/Y/Z` and `setX/Y/Z` accessors.
Persistent (auto via `persistentFields = ['coordinates']`).

**`SphericalCoordinatesMixin`** (`SphericalCoordinates.ts:28-64`):
`coordinates: [rho, theta, phi]` (focus) plus `radius`. Persistent.
Default radius is `1.0`.
⭐ Composed by `SphericalLocation` and by `ExpanseNode` — a point of an
expanse's graph is placed relative to its expanse exactly as a room is
relative to its `SphericalZone` (the node defaults its radius to `0`,
*unsized*). See [expanse.md § Position](./expanse.md).

The setters round-trip through tuple-replacement (`setX(x)` returns a
new triple) so any reactive system watching `coordinates` sees a
single coherent change rather than three partial states.

### How big a room is — `getLinearExtent()`

**One number, and everything that cares about room size derives from
it.** `Location.getLinearExtent(): number | null` returns the room's
edge length in metres — `Location` reads its own persistent
`extent` field and falls back to the zone's cell size, so an authored
room can be larger or smaller than its zone's default;
`SphericalLocation` returns `2 × radius`; the base returns null (size
unknown).

`getSizeScale` (light falloff), `getVolume` (atmosphere) and
`getCeilingHeight` all derive **through** it. That is deliberate: a
combat-only size field would let one room be small for weapon range and
large for illumination. A bigger room is instead dimmer, airier **and**
longer-ranged, because that is what a bigger room is.

Its load-bearing consumer is the range-band ladder — the reachable
bands in a fight are capped by the room's real extent, so a 3 m cell
affords only melee and an authored 20 m one reaches `far`. Nobody
authors a band; the geometry decides. See
[ranged.md](./ranged.md).

## Zones

The base `Zone` hierarchy (`Zone` / `SpatialZone` / `FolderZone`) and
`ZoneApi` are documented in [zone.md](./zone.md); the concrete
coordinate zones below live in `lib/place/`. Every zone owns:

- `name: string` — human-readable ("Narnia Castle").
- `rooms: Set<Location>` — membership. Maintained by `addRoom` /
  `removeRoom`, with a back-reference stamped onto `room.zone`.

Exits are **not** derived by the zone — every room authors its own exits
explicitly (both sides). The spatial zone is the coordinate grid + its
invariants, not an exit source.

### `CartesianZone`

`CartesianZone.ts`. Same-size grid cells; **explicit** exits (no
grid-derived exits — a room connects to exactly what its template
declares).

- `addRoom(room, x, y, z)` — stamps `room.coordinates` from
  the supplied indices, indexes the room by `"x,y,z"` key. The room must
  compose `CartesianCoordinatesMixin` or `addRoom` throws.
- `getNeighbor(from, direction)` — looks up the room at
  `from + offset(direction)` (`NavigationApi.directionOffset`). A
  geometry query for tooling, **not** an exit source.

`cellSize` is **load-bearing** as of the biome substrate
([biome.md](./biome.md)). Default `3.0` linear meters (a typical
room). It drives:

- `Location.getVolume()` → `cellSize³` (27 m³ at default).
- `Location.getCeilingHeight()` → `cellSize` (3 m default).
- `Location.getSizeScale()` → `cellSize²` (9 m² —
  receiving-surface area for the light substrate, derived by
  squaring the linear cellSize rather than authored separately).

A 5 m × 5 m room is `cellSize: 5`. Tests pinning specific LightBand
values may need to set `cellSize: 1` for the prior 1 m² calibration.

### `HomeZone`

`HomeZone.ts` (`lib/home/HomeZone.ts`). A bare `Zone` subclass with
no body (v1) — exists to anchor the per-player namespace at
`/home/`.

The `/home/` Zone template is created at boot from `seeds/home.yaml`.
The folder/leaf invariant requires a Zone-shaped template at every
internal node of the content tree, so anything stored under
`/home/<playerId>/...` needs `/home/` itself to be a real Zone
template — `HomeZone` is the class behind it.

Per-player sub-folders (`/home/<playerId>/`) are NOT seeded upfront.
They're created lazily the first time a feature needs them — e.g.
`EvalController` stamps its singleton at `/home/<playerId>/_eval`
without first materialising a `/home/<playerId>` Zone (paths in
`templatePath`-stamped Stuff don't go through the persistence
chokepoint).

The empty body is deliberate: future home-tier behaviour
(per-player permissions, quotas, customisation hooks) layers onto
this class without churning callers.

### `SphericalZone`

`SphericalZone.ts`. Spheres positioned by focus, **no implicit
adjacency**.

- `addRoom(room)` inherits the base placement and indexes
  by rounded focus tuple in a debug `focusIndex`. The index is for
  authoring tooling only — exit lookup never consults it.
- Exits are authored by hand as semantic labels (`'office'`, `'plaza'`,
  `'portal'`) — the same explicit-exit rule as everywhere; spherical
  space simply has no cardinal grid to have tempted derivation.

### Zone resolution: `ZoneApi`

`api/zone.ts`. Single entry point for `templatePath → Zone`. Caching
is delegated to `StuffApi.singleton()` (Zones compose
`SingletonMixin`); ZoneApi just owns the ancestor walk.

**`ZoneApi.isFolderClass(classPath)`** answers "does this class count
as a zone folder?" — structural: `prototype instanceof Zone`. Any
Zone subclass — spatial (`CartesianZone`, `SphericalZone`) or
non-spatial (`Clade`, future taxonomic / permission scopes) — passes.
`TemplateApi` consults this for the folder/leaf invariant — see
[templates.md § TemplateApi & the Folder/Leaf Invariant](./templates.md#templateapi--the-folderleaf-invariant).

**`ZoneApi.isSpatialZoneClass(classPath)`** is the strict subset:
`prototype instanceof SpatialZone`. Only spatial Zones stamp
`Stuff.zone`; non-spatial Zones (Clade) are folders but never become
a `Stuff.zone` reference. Adding a new Zone subclass means
`extends Zone` (or `extends SpatialZone` if it's a topographical
flavor) — no central allow-list to edit. Both checks dynamic-import
the class once and cache the result.

`ZoneApi.resolveZoneForPath(templatePath)` walks ancestor paths
nearest-first, consulting `isSpatialZoneClass` to skip non-spatial
Zone ancestors (Clades) during the walk. Returns the singleton
SpatialZone at the first spatial-zone ancestor via
`StuffApi.singleton(ancestor)`. The second resolution for the same
zone path is an O(1) cache hit; first resolution clones. Returns
`null` when:

- The template at `templatePath` is itself a spatial Zone (a zone
  isn't inside itself).
- No ancestor resolves to a spatial Zone template.

The clone pipeline calls `resolveZoneForPath` once at clone time and
stamps the result onto `Stuff.zone` before hydrate, so anything
reading `this.zone` during `onCreate` sees the right value
(see [templates.md](./templates.md#clone-pipeline)).

#### Field inheritance via `Zone.lookupField`

⭐ **One of two inheritance mechanisms, and not the row one.** A zone
field answers *what is true everywhere inside here*, at READ time,
walking the path tree; a row's `extends:` parent answers *what this
thing is like*, at CLONE time, walking the `extends` chain. They stay
two mechanisms deliberately — see [zone.md § Zone field lookup and row
parenting](./zone.md) and [templates.md § Inheritance](./templates.md).

For zone-carried defaults that should inherit through the template
tree, `zone.lookupField<T>(fieldName)` walks ancestry nearest-first
and returns the first non-null value defined on any ancestor Zone.
**Unlike `resolveZoneForPath`, the inheritance walk treats every Zone
subclass as an inheritance node** — FolderZone, HomeZone, Clade, and
spatial zones alike. A `celestialProfile` field set on a universe-root
FolderZone is inherited by every spatial zone beneath it. Returns
`null` when nothing in the ancestry defines the field; callers compose
a settings-style default on top:

```ts
const profile =
  (await zone.lookupField<CelestialProfile>('celestialProfile'))
  ?? resolveSetting(host, 'world.zone.celestialProfile.default');
```

The walk lives **on the Zone class** (not on `ZoneApi`) so subclasses
can override its behavior. `lookupField` orchestrates; the
override seam is `lookupAncestorField` — default delegates to the
enclosing zone's `lookupField`, but a barrier subclass overrides it
to return `null` and root inheritance at itself. Full surface and
the barrier-subclass pattern documented in
[zone.md § Field inheritance](./zone.md#field-inheritance-zonelookupfield).

### The setter-with-side-effects pattern

`Location.setCoords({x, y, z})` and `SphericalLocation.setFocus({rho, theta, phi, radius})`
share a single declarative-content shape (`Window.setAttachedHosts`
was the third until the boundary build, 2026-11 — a window is attached
by the exits that author it now): a public setter that **stores the value
AND performs cross-object side effects** atomically. The shape is:

1. Validate the input (TypeError on shape mismatch).
2. Resolve the dependency context (`getZone()` for coords/focus).
3. Check idempotency (zone already has this room at these coords?). If so, accept and no-op
   the side effect — only the storage assignment runs.
4. Check conflict (already at different coords?). If so, throw with a diagnostic naming both
   states.
5. Apply the side effect (`zone.addLocation(this, x, y, z)`).
6. Store the value.

Idempotency makes re-hydrate / HMR-after-destruct / cycle-loop-self-call
safe. Conflict-throw catches drift between the YAML and the runtime
state. The setters are `async` because steps 2 and 5 may call
`await StuffApi.singleton(...)` to lazy-clone dependencies.

`coords` and `coordinates` are distinct fields by design: `coords`
is the YAML-shape declarative input `{x, y, z}` and the setter's input
shape; `coordinates` (on `CartesianCoordinatesMixin`) is the runtime
tuple `[x, y, z]` consumed by the zone grid. The setter bridges them:
`setCoords` calls `zone.addLocation(this, x, y, z)`, which internally
calls `setCoordinates([x, y, z])`. Unifying them is out of scope here.

---

## MultiLocation — the Warren elastic-graph substrate + the lounge

A **MultiLocation** is one room *template* with many *live instances*
that coordinate as a group: the graph **buds** new instances when it
fills and **merges** them back when it empties. The owner of each graph
is a **`Warren`** — an incorporeal `Idea` (identity + state, no physical
presence). v1 ships the substrate plus a rudimentary **lounge** (the
universal login landing) over it.

**The lounge is the social commons — combat-free by mechanism** (the
bar-fight build): its member class `LoungeMixin` implements
`CombatSanctuary.combatSanctuaryRefusal`, so no fight can open in the
lounge or any of its satellites (whatever kind of room each is) — the one place a hard combat ban is legitimate. **Dave's Bar,
one exit north, is the anti-lounge** — a different class, no sanctuary,
peace kept only by norms and Dave (see [combat.md](./combat.md) sanctuary
gate, [behavior.md](./behavior.md) the `enforces` brain). The weapons-check
rack (retail.md) is the warren's to stand in the main room, so it
is on the lounge side of the doorway: you check your steel in the
combat-free room before you go next door.

Promoted from `docs/slates/engine/multilocation-slate.md` +
`docs/slates/world/lounge-slate.md` via
`docs/requirements/multilocation-lounge-requirements.md` and
`docs/plans/multilocation-lounge-plan.md`.

## The pieces

**Warren substrate — `lib/place/` (generic, reusable; alongside the
geometry classes documented above):**

| File | Role |
|---|---|
| `Warren.ts` | Abstract base — the generic mechanism. Declares `occupantsOf` **abstract**, so every warren must choose a tier. |
| `RoomWarren.ts` | Abstract base — **members are ROOMS**; occupancy is who is standing in a member. Refuses a warren member. |
| `CirculationWarren.ts` | Abstract base — **members are WARRENS**; occupancy is who is anywhere inside a member's rooms. Carries the holdings + circulation machinery ([holding.md](./holding.md)). |
| `WarrenMember.ts` | `WarrenMemberMixin` — optional member-side back-ref. |

⭐ **Every warren ends in `Warren`, and picks one of the two tiers.**
The tier is not decoration — it *is* what "who is in here" means, and
the leaf answer used to be a concrete default on `Warren` that the circulation
tier had to remember to override. A warren that forgot read every
holding as empty and would reap an occupied one. Abstract on the root
means the compiler asks. See
[holding.md](./holding.md#every-warren-is-a-roomwarren-or-a-circulationwarren-and-the-compiler-asks).

**Content — `world/lounge/` (the lounge area; class paths
`/world/lounge/<branch>/*`, branch subdirs since content packs wave 4b —
the locality rule: >6 rows → `{location,thing,idea,agent}/`, source
mirrors it):**

| File | Role |
|---|---|
| `place/Lounge.ts` | The class of every lounge room; which KIND of room is its row's to say (below). It reads *"The <game.name> Lounge"* (*The Pantera's Box Lounge* here — [app-settings.md](./app-settings.md)'s `game.name`); unset, the row's own *"The Lounge"*. |
| `place/Bar.ts` | Singleton external-neighbor shell (Dave's Bar); self-stocks crafting content via `props:` (the hospitality trade's back-bar + stations by reference, the venue's bottles `onto` it, plus the menu) and its troupe via `cast:` (Dave and the lounge cast). |
| *(no class)* `thing/terminal.yaml` | The TPA node — a row extending the tpa pack's `/system/tpa/thing/kind/city-gate`; its board label is the literal *"The Lounge"*. |
| `idea/LoungeWarren.ts` | Concrete singleton **`RoomWarren`** — the lounge *policy* (its members are rooms). The elastic *two-tier* consumers (`DormWarren`, `BuildingWarren`, `PlatWarren`) are `CirculationWarren`s whose members are themselves warrens — see [holding.md](./holding.md). |
| `Lounge.ts` | `LoungeMixin` — lounge-room behavior + the home for future room functionality (a locality's mixin has no branch; it stays at the root, with `paths.ts`). |

The composition-only classes the lounge used to carry (`Menu`,
`CraftVessel`, `GradedReceptacle`, `NeonSign`, `TipJar`) are
`platform/thing/` commons since wave 4b (`CocktailShaker` is
`trade-hospitality`'s) — see
[crafting.md](./crafting.md). Content classes live under
`/world/lounge/<branch>/` — a managed area's own class namespace,
mirroring its template namespace. The generic Warren substrate stays in
`/lib/`.

Content rows: `panterasbox-lounge/content/world/lounge/{idea/warren,place/lounge,place/side-room,place/bar}.yaml`
(templates at `/world/lounge/{idea/warren,place/lounge,place/side-room,place/bar}`,
leaves under the `/world/lounge` FolderZone the same pack ships), plus
the venue's stock the `Bar` self-stocks via `props:` (the four
bottles, `bar-menu`, `dave` — venue rows; `back-bar`, `shaker`,
`mixing-glass`, `cocktail-glass`, `tip-jar` — the hospitality trade's
templates, populated by reference). See [crafting.md](./crafting.md).

## Core model

- **Orthogonal to `Zone`, not owned by it.** `Zone` is a spatial scope —
  a coordinate frame, a class-agnostic bag of connected rooms. "These N
  rooms are one elastic group that grows and merges together" is a
  **membership** fact, not a spatial one, so `Zone` owns none of a
  Warren's coordination: one zone can hold several independent Warrens
  plus ordinary singletons, and a future spatial consumer's Warren could
  thread across zones. Coordination keys on Warren identity, never on
  zone. `Warren` sits beside `Zone` in the `Idea` branch — both
  incorporeal, both own sets of `Location`s, on different axes.
- **Coordinator, not a containment tier.** Member `Location`s stay
  ordinary roots (`getContainer()` → null); the Warren tracks membership
  in its own Pattern-B set and consults it for routing/landing. It is
  NOT a container and adds NO tier above `Location`. ("Warren as a
  containment tier" is an explicitly deferred, game-wide evolution.)
- **Host is a runtime role.** Every live lounge room — the current
  commons *and* every satellite — is a clone of a row on the one `Lounge`
  class. The Warren designates exactly one live instance as **host**
  (`getHost()` / `isCurrentHost`), migrating the role on forced host
  destruction. No `Commons` class, no host flag.
- **The membership discriminator — does the room's existence and
  placement depend on the Warren's policy?** Yes → a member (the Warren
  places it, spawns it, can reap it). No → an external neighbor, reached
  by a plain exit from the host and left alone. Dave's Bar is the
  worked case: it persists on its own, runs its own NPC and life, and
  never enters `LoungeWarren`'s member set — a future consumer (a
  dungeon's boss room, its entrance) applies the same test rather than
  absorbing every reachable room into the graph.
- **A room that closes loses nothing** (food-and-drink W18). `reapMember` moves everything loose to the host first, as it always
  moved the people: what lay on its floor, the pie on its table, and Stew if he is standing in it. Its own fixed things go with it.
- **Lazy + runtime-only.** `LoungeWarren` composes `SingletonMixin`;
  `StuffApi.singleton('/world/lounge/idea/warren')` creates the one instance
  on first landing. Every room instance is a runtime clone, gone on
  restart, recreated on the next first-landing. Only the templates +
  the Warren *definition* persist.

## Base mechanism vs lounge policy

`Warren` (base) owns: the member set (R2.3 prune, R2.4 cleanup), host
designation + **migration**, `spawnMember`/`reapMember`, hub exit wiring
(incl. the `Exitable.onDestruct` asymmetry teardown — remove **and**
destruct the host-side exit, don't leave it blocked), `getHost()` (the
reusable placement kernel), `teardown`, ref discipline, and the
concurrency guards.

`LoungeWarren` (policy) owns: least-full `admitArrival`, star
`attachmentFor` (the satellite direction pool excludes `north` — that's
Dave's — and excludes vertical; the lounge expands horizontally), the
tunable bud/merge band (`getBudThreshold` / `getMergeWatermark` /
`getReapGraceMs`, `setThresholds`), the population `reconcile` loop,
`createMember` (clone the next of its `roomKinds`), and `wireHostFixtures` /
`unwireHostFixtures` (the ways to Dave's Bar and the restroom, and what the
row stands in the main room).
There is **no** campus/placeholder exit — the way out of the lounge is
fast-travel (TPA), built later.

The strategy is the **simplest tunable** one (least-full seat, reap-empty,
bud-when-all-full; never rebalance a live crowd) — an unproven UX bet,
built to fail safe (flatten-to-one-room is `N` high + `M` 0) and tune
cheap (defaults are code constants headed for app settings (`AppApi`)). The
base never imports the lounge.

### Where the terminal stands, and why

The TPA terminal stands in the live host (it names the warren, `seatIn:
/world/lounge/idea/warren`, and the warren lists it; its `getArrivalRoom()` is
`getContainer()`), so *where arrivals land* is the Warren's own
load-balancing decision made physical — no relocation bookkeeping, and a
returning traveller gets the same seating a login does. Two placement
decisions are deliberate (lounge-slate, 2026-08-01). The terminal is a
**visible object in the commons**, never in the bar: arrivals are then
witnessed, and a departure is an invitation — someone stepping up to the
terminal is the natural moment for *"mind if I come?"*, the one lever on
the lounge-lizard problem (they leave for a person, not for content).
And **Dave's Bar is a destination off the commons, never a passage** —
routing traffic through it would make it a corridor and promote the
sidekick by accident. The lounge's map stays knowable at a glance — the
commons, the elastic rooms, one door north — and anything that needs a
place of its own goes to the bar or the city, not here.

### ⭐⭐ What stands in the main room

The lounge is made of what its warren's row lists, `/world/lounge/idea/warren`:

- **`roomKinds:`** — the kinds of room, in the order they open. The first opens into an empty lounge and so is the main room,
  the one with the bookshelf (`place/lounge`); the next is every side room (`place/side-room`). A kind is a row on
  `place/kind/lounge-room`, which holds what every room of the lounge shares (its light, its cushioned floor, its brass table, its name, its warren), and says only
  what is in it and a few words of description. Dealing out more of them comes with the screens
  ([lounge-slate](../slates/world/lounge-slate.md) § *Kinds of room*).
- **`props:`** — what stands in the main room WHICHEVER kind it is: the terminal, the weapons rack, the mana main. The warren
  puts them there when a room becomes the main one (`LoungeWarren.furnishHost`), and each is the one of its row: live, it is moved;
  lost with the last main room, it is stood up again, on its record when it keeps one. ⚠ Kicked, never awaited: a terminal a
  route is standing up waits for the very room this is part of making.

What belongs to a KIND of room is an ordinary prop of its row, so the bookshelf's room says it is there in its own description.
⚠ It goes with its room: unmake the main room while a side room stands, and that side room is the main one, with no shelf, until the
lounge empties. The shelf's record is keyed to the room's row, so the next one of that kind has it as it was **last saved**: a
restart saves it, and a room unmade by hand loses what was read since.

## Landing: the `startLocation` spawn instruction

`container` only ever names an actual container. A Warren isn't one, so
landing uses a distinct **`startLocation` instruction field** on
`Avatar` (only avatars have a spawn/recall location — no mixin). The
Hydrator's Phase 2 auto-dispatches it to `applyStartLocation(ref)`, which
owns the *domain* semantics:

- The ref's class is resolved (`StuffApi.classForRef`). If it
  **`instanceof Warren`** — a real, unspoofable check against the
  canonical base class imported directly (no marker static) — land in
  `singleton(ref).getHost()` (the Warren is never the avatar's
  `container`; `container` stays honest).
- Otherwise it's an ordinary room: `StuffApi.singletonOrClone(ref)`, the
  generic primitive that decides **`singleton()` vs `clone()`** purely by
  whether the class composes `SingletonMixin`. No Warren/container
  special-casing lives in `StuffApi`.

The startLocation path is the only place the Warren semantics live.
(`container:` was an authored field with its own singleton-only rule
until 2026-10-15; it is runtime-only now — [spatial.md](./spatial.md).)

The avatar row (`platform/content/platform/agent/PrimaryAvatar.yaml`) declares
`startLocation: /world/lounge/idea/warren`. **`DEFAULT_STARTING_LOCATION_PATH`
is unchanged** — it is the container-typed *evacuation* fallback in
`Container.cleanupOnDestruct` (a Warren is not a Container); spawn and
evac are separate concerns.

## Self-registration + ownership (Q2b)

`Lounge` declares its Warren via the `warren` instruction field;
`LoungeMixin.applyWarren` self-registers on hydrate (creating the Warren
singleton if absent — the stray-clone heal; the Warren check there is the
same unspoofable `instanceof Warren`). **The Warren owns the
relationship**: `addMember`/`removeMember` are the sole writers of the
Pattern-B pair. The declared path can *initiate* a membership but never
*re-home* an owned one — the single-warren guard rejects a member already
owned by another Warren (owner wins + warn). Reads always use the runtime
back-ref, never the declared path.

## Recall (placement capture)

The self-persistence spine's `PersistableLogic.capturePlacement` consults an
avatar's live container: when it is a `WarrenMember` with a Warren, it
captures `place.startLocation: <Warren>` on the avatar's record (rather than
the transient room clone), else a plain `place.container` — so logout in the
lounge resumes via `getHost()` into a *live* instance, never a dead clone.
On materialize the placement is restored through
`ContainmentApi.resolveLanding` / `move`. The hook rides the existing
`WarrenMember.getWarren()` back-ref; no extra capability mixin. (This is the
home of the recall logic the retired `TemplateApi.snapshotToTemplate` once
wrote to the avatar template — see
[persistence.md](./persistence.md#the-self-persistence-spine-persistable).)

## ⭐⭐ The durable per-instance handle — `getDurableHandle()`

The string that still names *this* place after it has been unloaded and
stood back up, or `null` when the place is one of an unbounded many and
nothing durable names it. Anything that must remember a particular
instance keys on it: a discovered secret, a claim on a player's map, a
recorded place.

Neither obvious candidate works. `getTemplatePath()` is **too wide** —
forty provisioned dorm rooms share one row, so a secret found in one
reads as found in all of them. `stuffId` is **too narrow** — fresh on
every construction, so nothing survives a reload.

⭐ The rule the handle encodes: **an identity exists iff the NAME is
durable** — re-derivable from inputs that outlive the instance, or
recorded somewhere durable. ⚠ Note the two durabilities are separate
questions, and each has its own mechanism: *is the NAME durable* decides
whether anything was minted, and *is there a per-instance KEY* decides
whether there is a `<row>#<key>` handle. Conflating them produces a
ladder that is wrong at both ends.

Three rungs, each contributed by the host that owns the fact, each
deferring to `super` when its own condition is false:

| rung | host | answer |
|---|---|---|
| minted | `Stuff` | the stamped identity, when it differs from the row |
| keyed | `PersistableMixin` | `` `<row>#<key>` `` once the key is **explicit** |
| singleton | `SingletonMixin` | the row — the one instance IS it |

Precedence falls out of composition order: `Persistable` always sits
above `Stuff`, so a key beats a stamp; `Singleton` only ever fills in a
`null`. Nothing narrows on a mixin from `Stuff`, and nothing anywhere
asks `if (isPlace(x))` — the handle is every object's question, and
`Stuff` answers it honestly with `null`.

⭐ **The `#` joiner is load-bearing.** The row is the *substance* of a
keyed instance's identity — it is how you find the hydration content,
the backing class and everything else that matters — and what the
manager contributes is decoration. A `/` join pretends the decoration is
a path segment and loses the row;
[smallholding.md](./smallholding.md)'s synthesized `<lotExtent>/<leaf>`
channel shipped that way and was deleted.

⚠ The `identity !== row` test in the base rung is the whole of that
rung. `getIdentityPath()` deliberately *defaults* to the template path,
so an ephemeral clone's "identity" is its own row; read naively that
would hand every lounge satellite a handle. A satellite is a fresh clone
per landing (not re-derivable) and is recorded nowhere, so `null` is its
honest answer and `stuffId` is what covers it within one life.

The spine's `PersistableApi.placeIdOf(host)` is this formula's original,
unnamed home and forwards to the handle now — see
[persistence.md](./persistence.md).

## Instance identity — live-ref hub exits

Many lounge instances are clones of one template, so they **share** a
template path. That is ambiguous for any ref that resolves by
templatePath — most importantly an `Exit` destination
(`findByTemplatePath` throws on multi-instance). The fix is honest
Instance refs: hub and fixture exits between Warren rooms hold a **live ref**
(`keepLiveDestination` on `Exit` / `addBidirectionalExit`,
`Warren.wireHubExit`) rather than a path. No synthetic per-instance paths
— the instances keep their shared template path, and the exits point at
the specific live room directly.

## Concurrency

- `StuffApi.singleton` coalesces concurrent first-resolution of one path
  onto a shared clone promise (`#pendingSingletons`) — without it the
  second concurrent caller trips `clone()`'s cycle guard.
- `Warren.getHost` coalesces concurrent landings (`_hostInFlight`) → one
  host.
- `Warren.notifyPopulationChange` debounces the reconcile trigger itself:
  a `_reconcilePending` flag plus `queueMicrotask` coalesce a burst of
  population events (several arrivals/departures in one tick) onto one
  `reconcile()` call, so the loop that decides bud/merge never runs more
  than once per tick no matter how many members changed.
- `Warren.createMemberSerialized` serializes member clones per Warren so
  two concurrent buds never clone the same template path at once.

## The admit seam (single sense)

The arrival to the host completes normally; the host's
`onContainableAdded` (LoungeMixin) hands an over-capacity newcomer to
`admitArrival`, whose synchronous prefix re-seats to an eligible
satellite **within the triggering move** (one perception, in the final
room). Only when a bud is required does it `await`. No `#moveCore`
change, no veto, no redirect flag.

## Deferred

Lounge-room *function* (the `LoungeMixin` is the home for it — toppings,
matchmaking, the order console, …), cues beyond the bud/merge doorway
lines, Dave's contents (NPC, drinks, `sit`, menu), fast-travel/TPA (the
way out of the lounge — there is no placeholder campus exit),
item-spawn-into-a-Warren (reuses `getHost()` as a separate instruction),
the procedural-spatial Warren family (dungeon/desert), and the
Warren-as-containment-tier evolution.

## The place taxonomy (decided 2026-10-18; renamed in the cleanliness MR, !380)

A noun is a person, place, thing or idea, and the four branches are the
same: `Agent`, **`Place`**, `Thing`, `Idea`. Every place is a `Place` (the
root, `lib/stuff/Place`). Under it, ONE
descriptor at most — `Foo` / `PersistentFoo`, never stacked prefixes:

| | transient | kept |
|---|---|---|
| **Locale** — ONE particular place, one row = one place (you *visit* a locale) | `Locale` | `PersistentLocale` ✅ (the cookhouse, chandlery, lavoir, bathhouse; `Wood` and the quarries in shape; `PersistentShore` — the put-in, whose house sells boats where they lie, harbors review 1 — the same shape over a shore's stack, never for a quay a ship makes fast at) |
| **Location** — one of MANY laid out to a plan (you *fill* a location) | `Location` | `PersistentLocation` (lots, dorm rooms, let units; `Field`, `MineRoom` in shape) |
| spherical, one place | `SphericalLocale` | `PersistentSphericalLocale` when wanted |
| spherical, one of many | `SphericalLocation` (unchanged) | `PersistentSphericalLocation` when wanted |

Cartesian is the default and goes unprefixed; a spherical place says so.

⭐⭐ **Every place has coordinates, cartesian or spherical — except the
void** (user, 2026-10-18). `Void` is the one class that extends `Place`
bare; everything else is a `Location` or a `SphericalLocation`. Who gives a
place its cell:

| the place | its cell |
|---|---|
| an authored row (`Locale`, `Street`…) | its own `coords:` in its zone |
| a minted circulation node (a reach of lane, a dorm or Seznick corridor) | `Location.plotBesideNeighbour`, from `CirculationWarren.ensureNode` — one step from the neighbour it was wired to (a corridor `down` to a lobby at (0,1,0) is at (0,1,1)); it refuses rather than overwrite a held cell |
| a lounge satellite, a mine cell | its warren (`LoungeWarren.wireHubExit`, `MineWarren.placeInGrid`) |
| a holding's or a ship's room (a house, a let unit, a dorm room, a field, a deck) | its plan row's own `coords:` — on the grid of the COPY's zone, reflected when the copy is mirrored ([zone.md § Copies](./zone.md)) |
| a circle's floor, a tombstone | the origin of a frame of its own |

⚠ A holding is a zone of its own, not a patch of the street's grid: every
house of a plat would otherwise claim the same cells. So a door between a
holding's room and the grid outside it (the dorm's `unit-3` and `out`)
crosses zones and may be named, as any door between zones may — judged by
the zones that STAND (`Location.addExit`). Until the zone-instancing build
this was a per-holding "frame" (`Warren.laysOutOwnFrame`), retired.

⭐ **A room's size is its zone's cell** (user: *"room size need to be
bound to the zone — if it's not that's a bug"*); an authored `extent`
overrides it, nothing else does. So a holding's rooms stand in the zone the
HOLDING does — `StuffApi.clone`'s `zoneFrom: <room key>` resolves the zone
from `…/lots/lot-7/bedroom` while the identity stays the row (the
`(scope, key)` record's scope) — and a generic `/stuff/place/room/*` row
is a 6 m room in a Hinkley house and a 3 m one in Seznick House.

⚠ An authored `ambientIntensity` is a FLUX, read over that area. The
furnished rows were tuned when they were unsized (1 m²), so each was scaled
by its cell's area to read the lux it was tuned to (the yard 600 → 21,600
on 36 m²). A generic row is lit for the one plat that uses it; a second
user of a different cell size wants lux authoring, not a flux.

The grid geometry the cartesian pair shares is `lib/place/Location` (the
twin shares its instanceable class's name, as every lib/platform pair
does), so a `Locale` IS-A grid `Location` in code while meaning *one place*
in the taxonomy.

A kept place must be one place (a locale) or keyed (a location in a warren)
— `PersistableLocations.test` holds it. `PersistableMixin` is composed
OUTERMOST over a place's own substrate, which is why a kept place with
substrate composes the shape rather than subclassing the plain kept class.

### ⭐ The room rung (water-supply review, 2026-11-07)

The taxonomy sorts a place on how it is ADDRESSED and whether it is KEPT;
neither axis says what a place IS, so substrate only interiors have (water
piped in; walls and a roof by default) had no host — `PlumbedMixin` went on
every `Place` and then, worse, onto the parcel. The fix is a KIND rung, on
both sides of the split, one descriptor at most:

| | one of many (`Location`) | one particular (`Locale`) |
|---|---|---|
| plain | `Room` (a house's rooms, a holding's rooms per lot) | `Hall` (the baths, the ward, a works floor, a shop) |
| kept | `PersistentRoom` (the furnishing archetypes, the dorm room) | `PersistentHall` (the distillery floor, the lavoir) |

⭐ *The hall and the chambers* — the medieval house's one great room and
the many behind it — is the Locale/Location split said of interiors. `Hall`
is `SingletonMixin(Room)` exactly as `Locale` is `SingletonMixin(Location)`;
`PersistentRoom` extends `PersistentLocation` (the kept branch has substrate
of its own) and shares the room's roof rule (`roofOverWalls()`, on the
construction mixin).

What a room has, and nothing else does:

- **`PlumbedMixin`** — `plumbing: <word> | none`; a tap implies its pipe
  ([water-supply.md](./water-supply.md)). `lint:water-plumbed` refuses the
  word on any other row, and a tap that needs a pipe anywhere but a room.
- **Walls and a roof unless its row says otherwise** — its roof is its
  walls' layers (`roofDefaults()`), the answer the legacy biome reading gave
  every interior, so a room is never on `lint:biome-sky`'s list (97 → 37 at
  the rung). An open-sided hall says `enclosure: none` and its roof (the
  lavoir).

⚠ **Not rooms, deliberately:** a ship's rooms are `Compartment`/`Hold` (a
hull is not a building, and her rooms flood from her bilge); a mine's are
workings (`MineRoom`, `AuthoredWorking` — cut ground); a delve, a meadow, a
yard, a pit, a lean-to and an awning are places. A pack's interior class
extends the rung (`DormRoom`, `ColdRoom`, `HarborOffice`, `SealedCellar`,
the lounge's `Bar`/`Lounge`, `FloodedCell`, Duncan's `Corridor`).
⚠ The NAME `/platform/place/Room` once meant the singleton (it became
`Locale`, !213) and came back meaning one-of-many; `lint:locations` keeps
rows on it to the enumerated minted kinds, as it does for `Location`.



### ⛔ Naming places — the word "room", and what is renamed

**The vocabulary is PLACE** (the root, above). Anything that stands for "a
place", in any kind of name or prose, says *place* — `place`, `here`,
`placeOf`, a moving place, a river *patch* — and never *room*.

**Hard rules for "room"** (user, 2026-10-23 — *"rooms imply interior space"*):

1. **A room is an interior**: an enclosed space inside a building or a
   vessel, with walls and a roof over it — somewhere people furnish,
   sleep, store or work — the room rung's classes (§ The room rung). A dorm
   room, a ship's saloon or hold (a `Compartment`), a cold room,
   the furnishing archetypes (`FurnishableRoom`), a holding's rooms
   (`/stuff/place/room/*`). If you would not say "come into the
   room", it is not one.
2. **Never a room**: a deck, a quay, a towpath, a street, a field, a wood,
   a yard, a beach, and **any water — a river, the sea, a pool, a patch of
   current, a place at sea**. Those are places.
3. **Names follow the rule everywhere** — classes, mixins, row paths and
   kind rows, fields, exit kinds, fixture names, method and variable names
   (a controller's `room` for "where the giver is" is a *place*), and prose
   in comments, docs and player-facing words.
4. **A generic name must fit interior and exterior alike** (the taxonomy's
   own rule): `Locale`, `Location`, `Place` do; `Room` does not, and
   neither does a word that only fits outdoors.
5. **Floors are the one deliberate exception to "a thing that sounds like a
   place"** — the ground model makes a place's floor a Thing in it, a slot
   you stand on ([ground.md](./ground.md)). So a floor's CLASS says it is a
   floor — `Floor`, `<Kind>Floor` (`ReachFloor`, the river's) — and is never
   named like the place it lies in; its *display* noun is the fiction's
   (*the river bed*, *the floor*). ⚠ `WaterSurface` predates the rule.

**Rename status — the vocabulary is decided, the sweep is not finished.**
Done: the classes (`Place` · `Locale` · `Location` · `PersistentLocale` ·
`PersistentLocation` · `SphericalLocale`, the cleanliness MR !380); the
stray `/platform/place/Room` class (→ `Locale`, the farming MR !213);
the river build's sea place (`SeaRoom` → `SeaPatch`, W15). **Not yet**,
each a deliberate standalone sweep rather than piecemeal edits:

| still named the old way | becomes | notes |
|---|---|---|
| the `/place/` path segment — `lib/place/`, `platform/place/`, every `…/place/…` row path | `/place/` | a pack-wide path rename; rows, census and the class table move together |
| `Location`-for-*place* APIs and fields — `startLocation`, `LocationZone`, `location_graph`, `getLocation…` readers | `…Place…` | where it means *any place*; `Location` the class (one of many laid out to a plan) keeps its name |
| `room` as the code idiom for *the place someone is in* — controllers, brains, the kernel | `place` / `here` | mechanical, file by file; new code uses `place` now |
| `Voyaging.watchRoom` | `watchPlace` | the deck where the watch is kept is outdoors |
| `MineRoom` | (decide) | a cut working underground is enclosed but not furnished — the mining owner's call |
| `RoomWarren` | `PlaceWarren` | its own header says what it is — *members are places you stand in, the bottom of the nesting* — and its members include lounge satellites, mine cells, underwater bands and river patches; six subclasses across four packs |

`DormRoom`, `ColdRoom` and the holding rows (`/stuff/place/room/*`) are
rooms by rule 1 and keep the word.

## What a place answers for a body (sanitation, 2026-12; review R1, 2026-12-23)

⭐ **A place carries neither its norms nor its amenities** (the owner in review, !918: *"Norm on every Zone feels off.
and a lot of the stuff on Location and not Locale? … the amenities thing is also specific to like certain places
only"*). Both are named FROM above, by path:

- **Where you go** is the premises' word on its title claim — `amenities:` premises-wide, `amenitiesAt:` per place
  (a `{ via: <its exits: entry> }` door, `none`, an elsewhere) — read by `ParcelApi.amenityOf(premises, need,
  place)`; the place resolves only the way it names. See [sanitation.md § The amenity
  answer](./sanitation.md#the-amenity-answer--the-premises-word) and [parcel.md](./parcel.md).
- **What a place expects** is a clause of its holder's house rules (`norm:`, `LawCatalogue.normAt`), read through
  `new Commons(place)` (`lib/cleanliness/Commons.ts`), a value nobody composes.
- **`premisesPath()`** — the premises whose title claim cites a toilet's drain and supply, and its amenities.
- **No arrival or departure hooks.** `Location.onEntered`/`onExited` are gone (R1c): the crossing (`crossExit` in
  `lib/spatial/Mobile.ts`) asks the arrival floor whether it remembers somebody (`noteFoundBy`) and a leaver with its
  own dirt on its hands to `noteLeftUnwashed` the place it left. A crossing between two clean places reads no
  contents and no law.
- The lounge's rooms extend the abstract `place/kind/pocket-room`, which cites the pocket's biome (299 K) — the
  lounge is a pocket dimension, and with no biome an enclosed room read the December climate at its site.

See [sanitation.md](./sanitation.md).

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Water as a thing in a room
> **ap** · reach `local:location` · guard `judgment` · caught `review` · live
> **Rule:** Don't prop a water object into a place — make the place a water (Pool) or beside one (Shore/Quay) citing it via the water seam.

**ANTIPATTERN**: propping a water object into a place so the place can be
swum, fished or drawn from.

```yaml
# BAD — the estuary strand and pool, as maritime D27 shipped them
props:
  - /world/terminus/coast/estuary/thing/still-water   # a SwimmableMixin(Good)
```

It was a static second copy of a water the world already models: fixed
prose (*"cold to the touch"*), a hard-coded material, swum whether the
water was frozen or not, nothing could draw from it, and it answered to
`water` ahead of the place's own feature. ⚠ The shape came back THREE
times — the reachability sweep's `OpenWater`, the water pack's `Shore`
prop, D27's `StillWater` — because the ladder precedent looks like it
applies. It does not: a ladder is an INSTRUMENT (bring it, take it away,
knock it down), so *"no ladder, no climb"* is true of the world. Water is
not something you set down.

**INSTEAD**, water is a fact about the PLACE: the place IS a small water
(`platform/place/Pool` — swimmable, and it cites the water it is) or
the place is BESIDE one (`platform/place/Shore` / `Quay`, citing it
under one of the place's own features). Both read the water through the
water seam, so frozen, fouled, salt and fresh are derived. To swim INTO
a pool from its shore, the locomotion gate reads the exit's far side —
never the shore. See [location.md](./location.md) and
[locomotion.md](./locomotion.md).

---
