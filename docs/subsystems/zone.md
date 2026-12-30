# Zone subsystem

The `lib/zone/` subsystem holds the **Zone-hierarchy roots** — the
abstract scope abstraction (`Zone`) and the abstract
spatial-coordinate base (`SpatialZone`). Those two, and only those two,
are `lib/`: they are never instanced.

⚠⚠ **Every concrete zone is `platform/idea/`, and this paragraph said
`lib/spatial/` until 2026-09-30** — a directory that holds no zone and
never has:

| class | where it actually lives |
|---|---|
| `Zone`, `SpatialZone` | `lib/zone/` (abstract) |
| `CartesianZone`, `SphericalZone`, `MintedZone`, `FolderZone`, `WikiNamespaceZone`, `WireZone`, `HomeZone` | `platform/idea/zone/` — one cluster since idea-rows (2026-12); three had sat under `idea/place/`, which read as a place. |
| `Clade` | `platform/idea/species/` |
| `Locality` | `platform/idea/` (a folder of the locality tree, `/address/…` — paths W11) |

⭐ That is the `<root>/<branch>/` rule working exactly as written — **a
`Zone` is an `Idea`** (`Zone extends Idea`), so an instanceable one
lives under `platform/idea/`, and `FolderZone` is instanceable (9 rows)
rather than a root. The doc had been describing a layout the rule
retired. All of them extend `Zone`.

`Biome` deliberately does NOT extend `Zone` ([biome.md](./biome.md))
— biomes are leaf Ideas whose ROWS name their parent with `extends:`
refs. The folder structure under `/stuff/idea/biome/` uses `FolderZone`
templates for the biome team's admin/ownership scoping; the actual
biome inheritance lives independently in the leaf data.

## Why a separate subsystem

`Zone` is not a spatial concept — it's the common parent of every
folder-shaped scope in the template tree, spatial and non-spatial.
`SpatialZone` is the abstract base for coordinate-bearing zones, but
its identity isn't a coordinate frame itself. Carving them out makes
the semantic boundary honest: the two ABSTRACT zone-hierarchy roots
live in `lib/zone/`, and every instanceable zone is `platform/idea/`
like any other instanceable Idea.

## ⚠ What belongs on `Zone` itself

⭐⭐ **`Zone` declares exactly one field — `name` — and the inheritance
walk.** Every zone flavour inherits it: a `FolderZone` (`/wiki`), a
`Clade` (Animalia), the `HomeZone`, every spatial region. So a field on
`Zone` is offered, in the studio, for all of them.

| field | lives on | because |
|---|---|---|
| `elevation`, `latitude`, `continentality`, `climateOffsetK` (+ `climateSite()`) | `SpatialZone` | geography is a fact about a **region in space**; a folder, a clade and a namespace root have no height and no latitude |
| `wire` | `WireZone` (`/studio`; `HomeZone` → `/home`) | only the wire's namespace roots classify a path as wire |
| `stocks`, `_address`, `deposit`, … | `SpatialZone` | as below |

⚠ **Reversed in the climate build's review (2026-10-11).** `elevation`
sat on `Zone` "deliberately", because `/world/terminus` — the city's
ground, at 35 m — was a `FolderZone`, and the climate build added its
three levers beside it on the same argument. That made every folder,
clade and wiki namespace a thing with a latitude. Terminus is now a
spatial zone holding **no rooms** (every room lives in a district below
it), which is what it always was: a region in space. The walk is
unchanged — it reads a field by NAME on each ancestor, whatever its
class — so a room under a `FolderZone` under a region still inherits the
region's height (`Elevation.test.ts` pins that, and pins that a
`FolderZone` declares none of the four).

Two more precedents, one old and one recent. Ownership/access fields
(`ownerGroup` / `accessGroups`) were **removed** from `Zone` in property
phase 0a, because title belongs in the gated `parcels` collection rather
than on an editable zone template. And the spawn sweep's region fields
(`stocks` / `favours` / `blessingOdds`) landed on `Zone` in the libations
build and were **moved down to `SpatialZone`** on review: a `FolderZone`
is a namespace root (`/wiki`, `/home`, `/studio`), so "how many bottles
of vodka stand here" is not a question it can answer — yet an
`authorable` field on the base offers exactly that, for every zone in the
game, in the studio's composition panel.

The inheritance walk never forces the choice: `lookupField` consults
ancestors, so a subclass that does not declare a field simply walks on
and the reader takes its default. **Declare a field at the narrowest
class that can mean something by it.**

## The class hierarchy

```
                    Zone        (lib/zone/Zone.ts)
                  /  |  \
                 /   |   \
                /    |    \
               /     |     \
   SpatialZone    FolderZone   non-spatial Zone subclasses:
   (lib/zone/)    (platform/     - WireZone  (platform/idea/zone/)
   /     \         idea/zone/)     └ HomeZone  (platform/idea/zone/)
  /       \         │            - Clade     (platform/idea/species/)
CartesianZone  SphericalZone      WikiNamespaceZone (platform/idea/zone/)
(platform/idea/zone/, both)
```

- **`Zone`** — bare scope abstraction. Carries a name and the
  folder-of-templates contract (`ZoneApi.isFolderClass` checks
  `prototype instanceof Zone`). Subclasses participate
  automatically without editing a central allow-list.
- **`SpatialZone`** — abstract intermediate: a REGION in space (the
  region fields below, `_address`, `horizon`). ⭐ Since the
  maritime build it does **not** hold rooms: the location-aware surface
  (`addLocation`, `getLocations`, `removeLocation`, `contains`, the
  `canDestruct` veto) is **`LocationZoneMixin`** (`lib/zone/LocationZone.ts`),
  composed by `CartesianZone` and `SphericalZone`, which still stamps
  `Stuff.zone` (the `FromSpatialZone` gate reads the calling zone
  instance, so it passes unchanged). An `Expanse` is a `SpatialZone` that
  composes no Location half — see [expanse.md](./expanse.md).
  ⭐ `horizon` names the ZONES scanned from here by `query horizon` /
  `watch horizon` — an authorial partition, inherited down the tree (a
  room's own `horizon` wins, then the walk); an authored `[]` is *nothing
  from in here*. Whether anything in a named zone is in VIEW is derived
  (open sky, height against the zones' size — `getExtentM()`, which a
  gridded zone answers as cell size × its grid's span). A height is a
  zone with its own `elevation` (the estuary's headland). See
  [expanse.md § Perception at range](./expanse.md).
  ⭐⭐ **What belongs with a room loads with the room** (the scan sweep,
  2026-10-14): when a `LocationZone` gets a room, it stands up what the
  location graph's record ATTACHES to that room — the house that
  operates it, the structure it is part of, the institution over its
  extent, the fixtures that seat in it — each derived from a reference
  content already authors pointing AT the place (see
  [location-graph.md § Attachments](./location-graph.md)). Kicked, never
  awaited. Zones name nothing: the maritime build's `structures:` list
  (and the scan sweep's interim `stands:`) retired with it, and
  `NavigationApi.structureAt(path)` answers which Structure a room is
  in. And **what a place can see loads with the place**: when a `LocationZone` gets a
  room, the zones and seas its `horizon` names are stood up, with the
  structures attached within them (`lookOutFrom`) — never at boot, never
  by search, and never cascading
  (a zone stood up only because somebody can SEE it has no room, so it
  never looks out itself).
  `CartesianZone` and `SphericalZone` extend this — not `Zone`
  directly. Exits are authored explicitly on rooms; the zone is the
  coordinate grid + its invariants, never an exit source.
  ⭐ Also the home of the **region fields** the spawn sweep reads —
  `stocks`, `favours`, `blessingOdds` ([residency.md](./residency.md)) —
  because only a region *in space* can stock goods; and of the region's
  **geography** (`elevation`, `latitude`, `continentality`,
  `climateOffsetK`, folded by `climateSite()`). A region that only
  carries geography for the districts below it (Terminus) is a spatial
  zone holding no rooms.
- **`FolderZone`** — generic organizational scope, no spatial
  topology. Use for templatePath folders like `/world/narnia/`
  or `/stuff/idea/biome/outdoor/` that organize a content team's tree
  without anchoring a coordinate grid. Sub-folders that DO need
  a coordinate frame extend `CartesianZone` / `SphericalZone`
  instead.
- **`WireZone`** — a namespace root of the wire (`/studio`), and its
  subclass **`HomeZone`** (`/home`). Declares `wire`, which every
  descendant inherits through the walk — "is this path wire?" is
  `lookupField('wire')`, never a prefix list.
- **`Clade`** — taxonomic scope. Extends `Zone` directly.
- **`Locality`** — a node of the locality tree at `/address/<address>`
  (paths W11). Extends `Zone` directly, so a locality holds localities;
  its address is its path below `/address` ([address.md](./address.md)).
- All of these satisfy the folder/leaf invariant but never stamp
  `Stuff.zone`.

## ZoneApi

`api/zone.ts` owns three concerns:

- **`resolveZoneForPath(templatePath)`** — walks template ancestry to
  find the nearest *spatial* zone; clones lazily via `StuffApi.singleton`.
  Non-spatial Zone ancestors (Clades, FolderZones) are **skipped** —
  they're folders for the template-tree invariant, but never the
  spatial zone for a descendant. Returns `null` when nothing in the
  ancestry is a SpatialZone, or when the input path is itself a
  SpatialZone (a zone isn't inside itself).
- **`isFolderClass(classPath)`** / **`isSpatialZoneClass(classPath)`** —
  structural class-shape predicates. `isFolderClass` is the broad
  check (extends `Zone`); `isSpatialZoneClass` is the narrow one
  (extends `SpatialZone`). The former gates the folder/leaf
  template invariant; the latter gates `Stuff.zone` stamping.
- **`elevationFor(scope)`** — metres above datum for any Stuff, by
  walking *outward* to the outermost container and then up that
  location's zone chain via `lookupField`. ⭐ **The outward walk is not an
  optimization, it is the correctness condition**: the zone stamped on an
  object is resolved from that object's own *template* path, so a garden
  bed's stamp names the **farming trade's** zone, which has no opinion
  about where the bed is standing. Only the enclosing place's zone knows
  that — the same reason the biome chain has its own step 5. Returns `null` when nothing in
  the chain declares one, which callers read as "unknown", never as
  "sea level". ⚠ This is **not** `coords.z`: `z` is a cell index inside
  one zone's local grid and says nothing about datum, so two rooms with
  the same `z` in different zones are at different heights. Cold path by
  construction — pressure, head and flow all read it, none on a hot
  loop. See [watershed.md](./watershed.md).

## Field inheritance: `Zone.lookupField`

Field inheritance is an **instance method on Zone**, not a ZoneApi
static — because subclasses can override the walk to participate
differently. Two instance methods make up the polymorphic surface,
backed by one Api orchestration helper:

- **`Zone.lookupField<T>(fieldName): Promise<T | null>`** —
  top-level entry. Reads `fieldName` on this zone first; if absent,
  delegates to `lookupAncestorField`. Returns the nearest
  non-null/non-undefined value, or `null` at universe-root.
  Field-read uses `get<PascalCase>()` first (the inter-Stuff
  contract surface), then direct property access.
- **`Zone.lookupAncestorField<T>(fieldName): Promise<T | null>`** —
  the override seam. Default: ask `ZoneApi.getEnclosingZone(this)`
  for the nearest enclosing Zone, then delegate to *its*
  `lookupField`. The recursion carries the walk upward. Subclasses
  override here to root or redirect inheritance.
- **`ZoneApi.getEnclosingZone(zone): Promise<Zone | null>`** —
  orchestration helper. Walks `Template.ancestorPaths`, skips
  non-folder segments, lazy-clones the hit via
  `StuffApi.singleton`. Lives on the Api layer (not on Zone)
  because the walk is pure plumbing — see
  [architecture.md § Orchestration lives one layer up from raw
  steps](../architecture.md#orchestration-lives-one-layer-up-from-raw-steps).

**Ownership does NOT live on `Zone`.** The `ownerGroup` / `accessGroups` /
`ownerGroupName` fields were **removed** in property phase 0a —
`Zone.persistentFields = []` and the zone carries no access controls of its
own. Title is a **parcel** in the gated `parcels` registry, resolved by
longest-prefix; `AccessApi.can` consults `ParcelApi.ownerOf`. This is the
governing security invariant (access-check data must be unspoofable by
content edits, so it can't live in the editable `domain` zone template). See
[parcel.md](./parcel.md) and [access.md](./access.md). The inheritance walk
below is untouched — it carries celestial/biome defaults, not ownership.

**Every Zone subclass participates as an inheritance node** —
FolderZones, HomeZones, Clades, and spatial zones alike — because
zone-carried defaults flow through folder ancestry too (e.g., a
region's `elevation` reaches a room whose zone sits under a FolderZone
under that region). ⚠ A FolderZone can PASS a field along but cannot
DECLARE one it does not own — the hydrator discards an undeclared key,
which is what the authored-fields gate below exists to catch. Callers layer a settings-style
default on top:

```ts
const profile =
  (await zone.lookupField<CelestialProfile>('celestialProfile'))
  ?? resolveSetting(host, 'world.zone.celestialProfile.default');
```

### Barrier subclasses

A subclass that overrides `lookupAncestorField` to return `null`
becomes an **inheritance barrier**: its own defaults are authoritative
for descendants, and ancestor values do not flow through:

```ts
class RootedZone extends Zone {
  // The zone roots its own defaults — nothing from above leaks in.
  override async lookupAncestorField<T>(_field: string): Promise<T | null> {
    return null;
  }
}
```

No barrier subclass ships in this build — the seam is there for the
moment a real consumer needs it. A subclass could also override
`lookupAncestorField` to consult a non-template-parent source
(a per-field fallback chain, say).

⭐ **Zone field lookup and row parenting (`extends:`) are one family and
stay two mechanisms.** A zone field answers *what is true everywhere
inside here*, at READ time, walking the path tree; a parent answers
*what this thing is like*, at CLONE time, walking the `extends` chain.
When both would supply a value, the clone-time one is already on the
instance and the zone walk is never consulted. They are not unified
because the questions are not the same one — see
[templates.md § Inheritance](./templates.md).

## ⭐⭐ Copies — a zone minted by a warren

**Every copy of a place a warren makes is a zone of its own** (the
zone-instancing build, 2026-11): each Hinkley house, farmstead, Seznick
unit and Duncan Hall unit; every smack; the four authored ships; every
reach and sea patch and stop. Before it, a copy's rooms stood in the
shared zone of their plan, and a holding laid itself out in a private
"frame" so that two houses did not claim the same cells — a workaround
every caller had to know about (`Warren.laysOutOwnFrame`,
`Location.crossesHoldingFrame`). The frames are gone.

**Why, in the owner's words** (2026-11-14): *"the zones themselves need to
be cloneable, not just the stuff inside it … the warren needs to give those
zones their own identity path … so long as it's managed through the warren
and we architect it in a way that these patterns are repeatable."* It is
[ref-shapes.md](../ref-shapes.md)'s identity doctrine applied to zones: a
zone ROW is lineage (*a Hinkley-style holding*), a copy is a minted identity
named by its warren, and a room in a copy belongs to the copy. ⚠ **The
crack, accepted and kept narrow:** *"the only true record of the zone graph
is runtime state … what we can make declarative we should."* So content
still says which zones can be copied, by whom, named how and joined where;
only *which copies exist now* is runtime, and the location graph records
them as they stand.

**The zone ROW says it is copied, and by whom.** A copied zone's row is a
`MintedZone` (`platform/idea/zone/MintedZone.ts`, or a pack subclass —
`ReachZone`, `SeaZone`) and authors `mintedBy:` naming the warren ROW that
copies it. **The row's own instance holds no room** (`addLocation` throws
*"a room joins a copy, never the row"*); a thing or idea filed under the row
is only stamped. `isCopy()` = the identity differs from the template.

**The warren says how copies are named and where they join** —
`ZoneMintingMixin` (`lib/place/ZoneMinting.ts`), composed by exactly the
four warrens that mint zones (`HoldingWarren`, `ShipWarren`, `ReachWarren`,
`SeaWarren`; not `Warren`, not `FloorplanWarren` — a mine carves on its own
zone's grid). Its row authors:

| field | values | means |
|---|---|---|
| `zoneNaming` | `key` | the copy's identity IS the warren's key — a parcel extent, `/world/terminus/hills/hinkley-hills/lots/lot-7` |
| | `under-row` | `<zone row>/<key>` — a ship's serial, a patch's `<course>/<n>` |
| `joins` | `parcel` | a parcel must cover the identity at mint; the copy is indexed |
| | `berth` | no parcel; indexed; the way in comes and goes (a ship) |
| | `frame` | the zone must be a `MovingZone`; never indexed, never kept (moving water) |

The plan's `extent` IS the zone row, so it is not written twice; `mintedBy`
is checked at run time as well as by the lint — `wakeCopyZone` refuses a row
that does not name the minting warren, a copy that would shadow a row, and a
`parcel` copy no parcel covers. The one mint site is
`StuffApi.clone(zoneRow, undefined, { asIdentityPath })`.

**A copy's zone stands BEFORE its rooms, and its rooms are cloned INTO it**
(`zoneFrom: <copy identity>/<leaf>` — a path *under* the copy, because a
path that is itself a copy answers "a zone is not inside itself"). Then the
warren checks every woken room is in that zone (`checkCopyRooms`). A water
place that was cloned first and adopted after landed on the row once the row
was resident — the harbors drive found it as `launch` refused at sea.

**The resolvers find a live copy before any row.** At each ancestor path
`resolveZoneForPath` / `resolveEnclosingZoneForPath` ask for a live
`MintedZone` copy filed at that identity before looking the row up. No
registry: a copy is found by its identity, as anything is.

**A copy inherits from where it is FILED** — `getEnclosingZone` and
`Zone.peekAncestorField` walk the ancestors of the IDENTITY (a row's own
instance has identity = template, so nothing changed for an authored zone).
A `key` copy is filed in the world tree, so a house reads its lot's
government, weather, sky and ground — never the folder its plan is filed
in. An `under-row` copy is filed under its row, so a ship's settings are her
kind's; what is around her is read where she lies by the shipped reads.

**A copy keeps nothing.** Its zone composes no `Persistable`; its identity is
re-derived at every wake from what already survives a restart (the
holding's record key, a ship's serial, a stop's key). It sleeps with its
rooms (`sleepCopyZone`) and is retired for good only when the copy ends
(`destroyCopy` — the end of a lease).

**Coordinates are authored.** Every plan room row authors `coords:` (the
entrance at the origin); a mirrored copy reflects them on its own grid
(`east-west` negates x, `north-south` negates y), and `Floorplan.load`
refuses a plan room with none. A moving place is the single place of its
zone and is seated at its origin by `MovingZone.adopt`.

**A way between two zones is judged by the zones that STAND**
(`Location.addExit`): the source's stamped zone, and the destination's when
it stands, else the path resolver. A way into a sleeping copy resolves to
the plan's row zone, never an outside place's, so it is still a way between
zones.

**Elsewhere:** the location graph records a standing copy's rooms as
`origin: 'copy'` nodes ([location-graph.md](./location-graph.md));
`lint:locations` checks the declarations (a copied zone names its warren; a
warren declares naming and joins; a plan's extent is its copied zone; every
plan room authors its cell; an authored ship authors her `serial`); ships
are copies too ([ship.md](./ship.md)).

**Seams left open** (attach points, no stubs): copying a zone that holds
zones (a locality, an instanced district) is a new `zoneNaming`/`joins`
word and a warren class; a spherical copy needs `MintedZone` promoted off
`CartesianZone`; a ship has no destroy path (a wreck stands), so only a
holding's `revert` calls `destroyCopy`; an inbound edge on the join place
waits for a reader; a ship's own handle as a minted copy is the
[navigation-server slate](../slates/engine/navigation-server-slate.md)'s
follow-up.

## Zone derivation rule

When the clone pipeline stamps `Stuff.zone` for a freshly-cloned
template, it walks ancestor paths nearest-first and picks the first
ancestor whose `class` resolves to a `SpatialZone` subclass.
**FolderZones (and other non-spatial Zone subclasses) are skipped
during this walk** — they're inheritance nodes for `Zone.lookupField`
but never become `Stuff.zone`. This decouples "this Stuff lives in
this scope" (the spatial nearest-ancestor) from "this Stuff inherits
fields through this scope" (every Zone ancestor).

## Cardinal-only-intra-zone exit invariant

A Location accepts cardinal exits unconditionally and
semantic-label exits only when the destination's templatePath
resolves to a *different* zone than the source's. The check is eager
and path-based — `ZoneApi.resolveZoneForPath` walks template ancestry
without loading the destination room. See
[`spatial.md`](./spatial.md) for the full Location-side detail.

> **⚠ Content that needs a semantic exit needs a zone, and two things
> about that zone are easy to get wrong.** Both were hit live by the
> Hinkley lot gate (`lot-1` off a cartesian street — see
> [smallholding.md](./smallholding.md)):
>
> - **It must be SPATIAL.** A `FolderZone` is skipped by the resolver, so
>   the destination lands back in the enclosing spatial zone and the exit
>   is refused anyway — with an error naming the *parent's* zone, which
>   reads as if the branch you authored does not exist.
> - **A minted zone must be a COPY its row declares.** The walk reads
>   template ancestry, and since zone-instancing it asks first for a live
>   `MintedZone` copy filed at each ancestor identity — so a zone per
>   minted child IS the shape now (each house, each ship), declared by its
>   row's `mintedBy` (§ Copies). A zone minted any other way (a bare
>   `asIdentityPath` clone of a non-`MintedZone` row) is still invisible.

## Folder/leaf invariant

The persistence chokepoint validates: a node with descendants must
be a folder (Zone subclass); a leaf node must be a non-Zone class.
Adding a new Zone subclass to satisfy a folder need is the right move
when no existing class fits. `FolderZone` is the generic answer when
the folder doesn't carry domain-specific behavior.

## Declared spawn fields — `stocks`, `favours`

`Zone` declares `stocks: Record<censusKey, number> | null` and
`favours: string[] | null` (persistent + authorable; `getStocks` /
`setStocks`, `getFavours` / `setFavours`). The residency spawn sweep reads
both through `lookupField`, so they inherit down the zone tree and a child
narrows. ⚠ They were read before libations but never **declared** — the
Hydrator reflects only `fieldMeta` fields, so an authored `stocks:` was
silently dropped (the reference-ideas-inert-at-boot pattern). Veshko's
yard (`terminus/content/world/terminus/city/goods-yards/veshko.yaml`) is the first zone to
author one (`spirit:vodka: 24`, whiskey/rum/gin 12). `blessingOdds` is
still undeclared. See [residency.md](./residency.md).

## ⚠⚠ Every name any code looks up must be DECLARED

The `stocks` failure above is not an anecdote, it is a **recurring class**
— the hydrator discards an undeclared key with no error and no warning,
so a reader shipped against a field nobody declared answers `null`
forever and looks finished. It has now happened five times:

| field | reader | how long it was dead |
|---|---|---|
| `stocks` / `favours` | the residency spawn sweep | until libations |
| `address` (now `_address`) | `AddressLogic`'s documented step 2 | never worked |
| `deposit` | `Working.getDeposit` | found by a live drive |
| `groundCharacter` | `Field` + three farming verbs | found by a cold boot |
| `celestialProfile`, `suppressesMagic` | `CelestialLogic`, `MagicLogic` | never worked |

`SpatialZone`'s spatial fields (`stocks`, `favours`, `blessingOdds`,
`_address` — the place branch's spelling since idea-rows, so a zone and a
room declare an address one way — `deposit`, `groundCharacter`, `celestialProfile`,
`suppressesMagic`) are declared **there** rather than on `Zone` for the
reason the first two were: a `FolderZone` is a namespace root, and *"the
street address of `/wiki`"* is not a question.

⭐ **The gate reads it from both ends.**
`lib/zone/__tests__/SpatialZone.authoredFields.test.ts` asserts that every
key a shipped zone row authors is declared **and** that every literal
name any source file passes to `lookupField` is declared by some zone
class the shipped rows name. The second half is what catches a reader
that shipped before its field; it is derived from content, never from a
list in the test.

## Authoring guidelines

The cardinal-only-intra-zone invariant and the zone-derivation rule
together do most of the structural work for content authors. The
cardinal rule forces a zone break at every meaningful boundary
(building entries, portals); the derivation rule means folder
organization carries no zone implications as long as folders stay
non-spatial. What's left to author judgment is **how to organize
within and across zones**.

### Default pattern for `/world/<team>/`

A team owns its subtree under `/world/<team>/` and organizes freely
inside it. The recommended shape is geographic at the top, with
`FolderZone` for organization and `CartesianZone` (or `SphericalZone`)
where a coordinate grid is needed:

```
/world/narnia/                  FolderZone (organizational)
  forest/                        CartesianZone — the woods, one grid
    western-clearing               Location (leaf, at coords)
    wolf-pack                       NPC (leaf, in the woods zone)
    silver-knife                    Item (leaf, in the woods zone)
  castle/                        FolderZone (castle has substructure)
    exterior                       CartesianZone (small grid)
    great-hall                     CartesianZone (interior grid)
    dungeon                        CartesianZone (interior grid)
  shared/                        FolderZone — reused across regions
    items/excalibur                Item leaf
    npcs/tumnus                     NPC who wanders (leaf)
```

The spatial zones connect via cross-zone exits at their boundaries
(e.g. `castle/exterior` → `castle/great-hall` through an `enter` exit
on the front door).

### Principles

1. **Top-level under a team's domain is geographic.** Reflects how
   authors think ("I'm working on the forest") and inherits
   geographic-flavor defaults cleanly (a forest biome set at
   `/world/narnia/forest/`).
2. **Within a region, categorical or flat is the author's call.**
   Either `.../forest/western-clearing` flat, or
   `.../forest/clearings/western-clearing` sub-categorized. Depth is a
   taste choice.
3. **Shared content lives in a sibling `shared/` (or `items/`,
   `npcs/`) folder.** Things reused across regions go there; don't
   force them into one region's tree just because they appear there
   first.
4. **Internal nodes are Zones; leaves are content.** This is the
   folder/leaf invariant. `SpatialZone` subclass if the node anchors a
   coordinate grid; `FolderZone` if purely organizational.
5. **The cardinal rule decides "is this its own zone."** If you'd need
   a non-cardinal exit to reach a place from its neighbor, that place
   is its own zone. Don't fight this.
6. **Granularity heuristic (not a rule):** roughly 50–200 rooms per
   `CartesianZone` (CircleMUD area precedent). Tune at content build;
   don't ship a 5000-room zone.

### Anti-patterns to avoid

- **Everything categorical at the top** (`/world/narnia/rooms/`,
  `.../items/`, `.../npcs/`). Breaks inheritance — geographic defaults
  can't reach rooms scattered across a categorical tree.
- **One zone for an entire team's domain.** Too coarse; the cardinal
  rule forces splits the moment there's any indoor/outdoor
  distinction.
- **Deeply nested per-sub-sub-region trees.** Authoring overhead
  doesn't pay off below ~2–3 levels of organizational depth.
- **Mixing geographic and categorical dirs at the same level**
  (`forest/`, `items/`, `dungeon/` all siblings). A sibling `shared/`
  is fine — it's clearly a meta-category — but mixing semantically
  same-level dirs is confusing.
- **Putting a `SpatialZone` where you wanted a `FolderZone`.** It
  promotes the whole subtree into one grid, potentially merging things
  you didn't mean to merge. When unsure, start with `FolderZone` and
  promote to a spatial zone only when you actually want a coordinate
  frame.

### `/idea/...` vs `/world/...` are organized differently

These guidelines target `/world/<team>/` content trees. Core
taxonomies under `/idea/` (`/idea/material/`, `/idea/species/`,
`/idea/biome/`) are organized **taxonomically** — root → kingdom →
species, or biome-category hierarchy — not geographically. Their
structure is determined by their own domain, not by these geographic
recommendations.

> **Backlog:** resource-boundary semantics — runtime caps (mob counts,
> item limits, reset cadence) scoped at the zone level — are
> aspirational today and deserve their own slate. Not covered here.

## History

The Zone subsystem was carved out of `lib/spatial/` (the historical
home, retired) as part of the
spatial+boundary substrate build that shipped declarative-content
field shapes (`coords`, `focus`, `exits`, and the since-retired
`attachedHosts` — the boundary build, 2026-11, attaches a window
through the exits that author it). The
field-inheritance walk was drafted as `ZoneApi.resolveZoneField` in
the requirements/plan docs but moved to instance methods on `Zone`
during implementation review — the override-on-subclass extension
point (for barrier zones that root inheritance at themselves)
needed instance dispatch. The build's source slates (the
zone-architecture and declarative-content slates, since retired — their
authoring guidance folded into the "Authoring guidelines" section below
and into [templates.md](./templates.md)); the spawn-shape side
(`StagedMixin` + the then-authored `container:` field, retired
2026-10-15, with live-ref
consultation in `PlayerMixin.enter` for the across-restart spawn case)
shipped in a follow-up build — see
[templates.md § Hydrator contract](./templates.md#the-hydrator-contract)
for the appliers and [connection.md § Phase 4](./connection.md#phase-4-avatar-materialization-and-handoff)
for the entry flow.

The Wave 1 + Wave 2 build landed on the `spacial` branch between
commits `b9afbaa` and `869c47a`. The spawn-shape follow-up landed
on `spawn-save`.

Property phase 0a (`feature/property-0a-title`, commit `81b250be`) **removed**
the three `Zone` ownership fields (`ownerGroup` / `accessGroups` /
`ownerGroupName`), their accessors, and `validateGroupRef`, setting
`persistentFields = []`. Ownership moved to the gated `parcels` registry (the
governing security invariant); the folder/leaf invariant and the field-
inheritance walk are untouched. See [parcel.md](./parcel.md).

The sandbox build (`feature/sandbox`) made two changes here. `Zone`
gained a `wire` classification field and, with it, a non-empty
`persistentFields = ['name', 'wire']` — the empty list from property
phase 0a meant a declared field with an accessor pair was never
hydrated, so a seeded `wire: true` sat in the row and never reached the
instance. `ZoneApi.resolveEnclosingZoneForPath` joined
`resolveZoneForPath` as its any-Zone sister: the spatial resolver skips
non-spatial zones, so asking it about `/home` or `/studio` answers
`null`, which reads as "not wire". See [sandbox.md](./sandbox.md).

The zone-instancing build (`build/zone-instancing`, MR !599, 2026-11-17)
added copies: `MintedZone`, `ZoneMintingMixin`, the live-copy-first
resolvers and identity-ancestry inheritance (§ Copies above), and retired
the holding "frame" (`Warren.laysOutOwnFrame`,
`Location.crossesHoldingFrame`/`holdingFrameOf`,
`FloorplanWarren.layOut`). Its decisions were numbered D1–D15 in its
plan (retired at the sweep — `git log -- docs/plans/zone-instancing-plan.md`);
the code comments that cite *zone-instancing Dn* mean them.
