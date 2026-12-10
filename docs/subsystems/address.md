# Address substrate

A rooted, named, path-shaped **addressing namespace** — divorced from
both `templatePath` and the zone tree — plus the **Locality** tier that
claims a subtree, and the upward **longest-prefix resolve-walk** that
answers "which Locality covers this place?". This is the first build of
the delivery/addressing vision
([delivery-slate](../slates/trades/delivery-slate.md)), carved to its
single load-bearing unit, and the substrate the
[weather build](./weather.md) named as its dependency (weather Wave 1 has
since shipped on it): weather is a field over the locality tree, and a
room finds its weather by walking up the address tree to the nearest
weather-bearing Locality.

Source: `lib/address/` (`Locality.ts`, `Addressable.ts`),
`obj/AddressRegistry.ts`, `platform/idea/api/AddressLogic.ts`, `api/address.ts`.
The resolve chain mirrors `BiomeApi.resolve*For` beat-for-beat — read
[biome.md](./biome.md) alongside this.

## Three independent namespaces, separated by job

The address namespace meets `templatePath` and the zone tree at no
required correspondence — the divergence is day-one and deliberate (a
mailing address is not a filesystem path).

| Tree | Role | Mechanism |
|---|---|---|
| **Address namespace** | logical locality (delivery/coverage identity) | `Locality._address` / `Location._address` — Pattern-A path strings; the rooted `narnia/...` tree the Localities claim prefixes in |
| **templatePath** | engine identity (where the template lives) | the CMS template tree |
| **zone tree** | spatial integrity + admin taxonomy | `Zone` / `SpatialZone` |

A Locality at templatePath `/stuff/idea/Locality/cair-paravel` claiming address
`narnia/castle` is normal and expected; the demonstrative roster pins
this divergence.

## The Locality node

`Locality extends Idea` — reference data, a leaf
like `Biome` / `Material` / `Species`, hanging under `<root>/idea/Locality/`.

- **`_address` is the claimed coverage prefix.** A Locality claims
  everything at or under its node; there is no separate coverage field
  (v1). One Locality per prefix — a duplicate claim is an authoring
  error (the first wins).
- **One concept, variable depth.** Whether a Locality plays the coarse
  "Region" role (a realm / climate source — the shortest prefixes) or a
  finer "settlement" role is authoring flavor — its `_address` depth and
  which tier-level fields it carries — **not** a subclass. There are no
  `Region` / `Block` / `Spot` classes (resolves delivery-slate Q6 for
  this unit: the **Locality** tier is reified; finer/coarser segments
  stay implied-by-string).
- **Lifecycle.** Like `Biome`, a Locality does **not** call
  `Stuff._registerTopLevelBranch` and does **not** compose
  `SingletonMixin`. Unlike `Biome`, it overrides `onCreate`:
  `onCreate` self-registers its prefix into the `AddressRegistry`
  coverage index and `onDestruct` deregisters, so HMR re-clone never
  leaves a stale node. (`Biome` needs no such hook because `BiomeApi`
  re-resolves on every read with no index.)

## Declaring an address — `AddressableMixin`

Composed onto `Location` (`AddressableMixin(AtmosphericMixin(…))`). A
sparse, optional `_address: string | null` declaration (an identity ref,
modeled on `AtmosphericMixin._biomePath`); `null` is the common case
and costs one field. **Resolution is not the mixin's job** —
`getAddress()` returns the raw declared string; turning it into a
covering Locality is `AddressApi`'s walk, which reads `_address` off
ancestors directly during the containment walk (the same chain-walker
carve-out `_biomePath` documents). The mixin gives the resolve-walk a
`MixinApi.isAddressable` predicate, and leaves the seam open for a
future Vessel-carries-an-address case.

## The resolve chain (the four steps)

⭐⭐ **`resolvePlace` is the one way a player names a place**, as a
durable path: `here` → something reachable → a Locality by NAME → a
Locality by ADDRESS → a literal path. It exists because the ladder was
living in two controllers and had drifted — `ship`'s knew only
reachable-or-path, and a shipment's destination is BY DEFINITION out of
reach, so a template path was the only working form and both of that
verb's own help examples were untypeable. ⚠ Name collisions resolve to
the BROADER place (two shipped Localities are called *Terminus*), with a
tie keeping the incumbent so a rebuild's order cannot change the answer.

`AddressApi.resolveLocalityFor(scope)` mirrors the biome chain
step-for-step (simplified — one field, no detail keys):

1. **Containment-outward** — walk container ancestors (depth-capped at
   32, `stepOutward` copied from `BiomeLogic`) to the nearest
   `Addressable` ancestor declaring an `_address`. A vessel inside an
   addressed room inherits the room's address (`source:
   'inherited-containment'`).
2. **Spatial-zone fallthrough** — if no ancestor declares one, the
   outermost Location's `getZone()?.lookupField<string>('address')` (the
   one `await`). A whole castle zone can carry one address for all its
   rooms (`source: 'zone'`).
3. **Longest-prefix match** — match the resolved address against the
   reified Localities; the longest claimed prefix wins (more-specific
   covers).
4. **No declared/inherited address, or no covering Locality → `null`** —
   the global / off-grid result. **Never throws**; `null` is a normal
   value (contrast biome's mandatory universe terminal — addressing has
   no mandatory root).

### Worked traces

```
# Roster: narnia (narnia) · cair-paravel (narnia/castle) · lantern-waste (narnia/wild)

room.setAddress('narnia/castle')        → Cair Paravel   (source: declared)
vessel inside that room                  → Cair Paravel   (source: inherited-containment)
room, no address, zone['address']='narnia' → Narnia        (source: zone)
room.setAddress('narnia/castle/closet')  → Cair Paravel   (longest prefix; chain [castle, narnia])
room.setAddress('narnia/other/room')     → Narnia         (falls back to the root Region)
room.setAddress('elsewhere/void')        → null           (source: declared, no cover)
room, no address, no zone                → null           (source: none)
```

## The coverage index — `AddressRegistry` + `PathTrie.longestPrefix`

Because address ≠ templatePath, Localities cannot be found by walking
template paths; the longest-prefix match needs an index keyed by
claimed prefix. `AddressRegistry` (`/platform/idea/registry/AddressRegistry`, a
registry singleton parallel to `AccessRegistry`) holds a
`PathTrie<Locality>` of claimed-prefix → Locality. The index lives on
the Registry (not the stateless logic singleton) so it survives a
reload of `api/address.ts`; a reload of the Registry re-clones and
`onCreate` rebuilds idempotently.

⭐ **The index stands at boot as the Api's `needs`** (load-on-use W10;
round two built it on the first address question).
`AddressApi.needs = [addressRegistry]` (and `GovernmentApi.needs` carries
it too), and `AppBootstrap` readies every Api's needs once, before the
manifest; the security wrapper still awaits them for async statics. Every READ door in `AddressLogic` goes through the
registry and **throws `DocumentNotResidentError('address-index', …)` when
it is cold** — the fall-open `?? null` that let a cold index answer "no
locality" is gone. The write doors (a Locality registering itself before
the index exists) stay no-ops; the rebuild picks it up. No caller readies it (W10 deleted the hand-readying). Suites have no
locality rows, so `test-bootstrap` stands an EMPTY index
(`lib/address/__tests__/address-index.ts`) whenever the registry is needed
and not live — empty meaning "no locality covers this".

- **`PathTrie.longestPrefix(path)` / `longestPrefixPath(path)`** — the
  additive nearest-ancestor reads (the deepest value-carrying prefix);
  segment-wise, no glob semantics.
- **Eager roster clone (when the index stands).** Leaf Ideas clone lazily, so a Locality's
  self-registration only fires once something clones it. The Registry's
  `onCreate` therefore eagerly clones every Locality template under
  `<root>/idea/Locality/` so the index is complete even for never-accessed
  Localities. `PathTrie.insert` is idempotent, so the eager insert and a
  Locality's self-registration converge.
- ⚠ **Only the two roster prefixes are walked** — `TemplatePathRosters.locality`
  is `/platform/idea/Locality/` + `/stuff/idea/Locality/` (`lib/paths.ts`),
  and nothing else registers a Locality. A row placed in a locality pack's
  own tree (`/world/<town>/idea/Locality/…`) is **silently absent**: never
  indexed, `resolveLocalityFor` answers `null` for every room in it, and
  everything keyed on the covering locality (the ground seed, the reach,
  the weather pin) quietly reads from nothing. So a Locality row lives in
  `world-seed`, whatever pack authors the town — a locality is the
  realm's, the same split as `Government` and `Watercourse` (the class is a
  system's, the instance is somebody's world). Found by the farmstead
  build; the `hearts-delight` row's own comment records it.
- **v1 simplification (flagged for the delivery build):** the eager
  clone at first use is trivial for the demonstrative roster; a future
  delivery build with hundreds of Localities may want a lazy/incremental
  scheme.

## ⭐ The nightly civic settle — and why the walk lives HERE

The envelope build gave the Locality tier a public service to fund
(street lighting; see [civics.md](./civics.md)). The money and the
order are the **extent's**. The question *"which streets does this
extent cover?"* is **this subsystem's**, and that is why
`AddressApi.settleStreetLighting(nowS)` lives here rather than on
`Locality`.

It is one registry walk for the whole realm per game night: every scope
composing `PublicLightingMixin` (i.e. the `Street` class), bucketed by the covering locality each
one resolved at its own `onCreate`, sorted by the seniority its row
records, and each extent handed its own queue.

⚠⚠ **`Locality` does not look its own streets up, on purpose.** Finding
them means `StuffApi.findByMixin`, which is gated to a reviewed
`(template, method)` allowlist — *being handed a slice of the world has
to be asked for by name*. Widening that gate for a `Stuff` class would
have been the wrong shape; the address tier already asks the question
and already owns the answer.

## `AddressApi` surface

```ts
// resolution — the weather-consumed seam
resolveLocalityFor(scope): Promise<Locality | null>   // full chain (async)
resolveFor(scope): Promise<AddressResolution>          // + matched address + source
traceResolveFor(scope): Promise<AddressTrace>          // + provenance + coverage chain
coveringLocalityOf(address): Locality | null           // SYNC longest-prefix fast-path
findByAddress(address): Locality | null                // SYNC exact-match
findLocalityByName(name): Locality | null              // SYNC, case-insensitive
resolvePlace(raw, giver, herePath?): Promise<string>   // the ONE place-naming ladder (async: gated by `needs`)
findByPath(path): Locality | null                      // SYNC templatePath lookup
// index lifecycle (Locality self-registration; gated)
registerLocality / deregisterLocality / rebuildCoverageIndex
```

The full walk is **async** (the zone-fallthrough step awaits
`Zone.lookupField`, matching `BiomeApi.resolve*For`). The three-tier
narrow-entry pattern is the access precedent: `AddressApi` (thin) →
`AddressLogic` (`/platform/idea/api/address`, stateless resolve orchestration,
gated `FromModule('/api/address#AddressApi')`) → `AddressRegistry`
(the durable index, gated `FromTemplate('/platform/idea/api/address')`).

## The seam weather consumes

- **Contract.** `AddressApi.resolveLocalityFor(scope)` returns the
  nearest covering Locality or `null` — and **`null` === "global field"**
  for weather (a place outside any Locality has one global weather
  state). The deferred weather build is forward-compatible: with no
  addressing authored, every place resolves `null` → global; as
  Localities land, weather upgrades to per-Locality by reading the same
  walk, with no weather-specific structure added.
- **Sync fast-path.** The full walk is async, but
  `coveringLocalityOf(address)` is a sync longest-prefix lookup (it
  throws if the index has not stood — follow an awaited resolve): a
  consumer resolves the scope's address string once (async, cached on
  its own read path) then does covering lookups synchronously — keeping
  a hot read path (e.g. weather feeding thermal) off the async chain.
- **Locality is the home for future tier-level fields.** This unit
  ships the node and the walk; it ships **no** tier field. Weather hangs
  its per-locality field (seed / overrides) on the Locality later; the
  delivery build hangs provider-coverage refs there. **Realized since:**
  the weather pin + climate lean (weather Wave 2), and the civics
  build's `_governmentKey` (the sparse diegetic-jurisdiction
  declaration — [civics.md](./civics.md)), which also exposed the
  registry's `coverageChainOf` as `AddressApi.coverageChainOf` (the
  sync chain sibling of `coveringLocalityOf`). And the geography build's
  **`_position` + `_radiusM`** — where the Locality stands on the chart
  (the sea's lat/lon) and the radius inside which it is one place (a thing
  in it is *close by*). `AddressApi.positionedLocalityOf(address)` walks
  the coverage chain to the nearest Locality with a point
  (`Locality.positionedLocality()` from a Locality): where a room with no
  point of its own stands (`Place.chartPoint`), and the latitude a zone
  chain that states none takes for its climate (`ZoneLogic.climateSiteFor`).
  ⚠ A finer Locality SHADOWS its parent for whatever is read off the finest
  covering one (street lighting settles there), so a new one copies those
  fields — the Wharfside row copies the city's grid lighting.

## Roster

The slim demonstrative inventory (parallel to Biome's 8-template
roster) — each leaf earns its place, templatePath diverging from the
claimed address:

| templatePath | claims | proves |
|---|---|---|
| `/platform/idea/Locality` (FolderZone) | — | admin/ownership root |
| `/stuff/idea/Locality/narnia` | `narnia` | root Region (coverage fallback) |
| `/stuff/idea/Locality/cair-paravel` | `narnia/castle` | nested longest-prefix winner |
| `/stuff/idea/Locality/lantern-waste` | `narnia/wild` | sibling discrimination + null-outside-tree |
| `/stuff/idea/Locality/hinkley-hills` | `terminus/hinkley-hills` | a **sibling of the city, not a child** — a suburb beside Terminus rather than inside it, with a `_governmentKey` of its own |

### The suburb tier (living-world phase 2)

`hinkley-hills` claims `terminus/hinkley-hills`, deliberately **not**
`terminus/city/hinkley-hills`. The address IS the geographic argument: the
city is dense and has no room for a garden, and the Hills are what happens
at its edge. Everything addressed `terminus/hinkley-hills/...` resolves
there rather than to the municipal corporation.

It carries its own `_governmentKey`, so the two are separate jurisdictions
a short walk apart — which is what makes *leaving* a real option long
before there is a law worth leaving over. See
[civics.md](./civics.md) and [smallholding.md](./smallholding.md).

### The realm's scheme, as shipped

The scheme is **content** over a neutral substrate, and the shipped one
has three rules. **One root, `terminus`**, with the city at
`terminus/city` and its institutions inside it (`terminus/city/campus`,
`terminus/city/counting-houses`, `terminus/city/university-avenue`);
**every other town is a sibling of the city, not a district in it**
(`terminus/hinkley-hills`, `terminus/rejection`, `terminus/hearts-delight`)
— the suburb rule above, generalized; and ground outside the realm's
polity holds a root of its own (`last-counted-mile`, `moor`, `lounge` —
none declares a `_governmentKey`). Fourteen
Localities claim prefixes today. A node is **any kind of place, at any
depth** — a road segment (`terminus/rejection/road/the-pass`), a hall
(`terminus/city/campus/duncan-hall`) — never a street-address model.

**One address per place, shared by every service.** Per-substance
identifiers (a power id, a postal id) were rejected: shared is simpler, and
one-building-one-address is how people think. Whatever a person is
*called* on a channel is a separate namespace, never an address.

A corridor may be **deliberately unclaimed**: `terminus/delight-valley/…`
sits under no Locality, so `coverageChainOf` is empty there and *banditry
lives in jurisdictional gaps* is authored rather than asserted
([logistics.md § Addresses, and the jurisdictional gap](./logistics.md)).

## Verb

`analyze address [<location>]` — no instrument (parallel to `analyze
sky` / `analyze atmosphere`). Dumps the resolved address, its
provenance step, the covering Locality, and the longest-prefix chain
via `traceResolveFor`. Cheap; doubles as the developer debug surface.

## What's NOT in this build

Deferred to later units of the delivery vision (or other builds):
providers / coverage-as-service, anchors, provider-grade off-grid
(absence-of-provider), the post carrier (`delivers` brain), the aether
line / utilities / metering, all Layer-2 comms (mail / forums /
broadcast), the concrete Saxonberg address scheme (content),
trunk/regional sorting, vector wind / weather itself, per-region
latitude/longitude. The eager-clone roster walk is the one flagged v1
simplification.

## Cross-references

- [delivery-slate](../slates/trades/delivery-slate.md) — the seeding
  slate; this is its "Addressing foundation" separable unit. Q4/Q6
  resolved here for this unit; providers/anchors/carrier/aether/Layer-2
  remain deferred.
- [weather.md](./weather.md) — the first consumer (Wave 1 shipped); the
  `resolveLocalityFor` seam above is its load-bearing dependency. Its
  deferred surface lives in
  [weather-slate](../slates/engine/weather-slate.md).
- [biome.md](./biome.md) — the resolve-chain shape this mirrors, the
  Pattern-A ref, the slim-roster precedent, and `SkyExposedMixin`
  (weather's indoor gate).
- [zone.md](./zone.md) — `Zone.lookupField` for the zone-fallthrough
  step.
- [access.md](./access.md) — the facade → logic-singleton → registry
  three-tier this mirrors.
- [ref-shapes.md](../ref-shapes.md) — the identity ref for the `_address`
  declaration.
- `lib/collections/PathTrie` — the coverage-index machinery.

## History

- **2026-11-11 — load-on-use round two (MR !575).** The address index
  left the boot: `AddressApi.needs` stands the Registry on the first
  address question, a cold index throws instead of answering `null`, and
  `resolvePlace` became async so the job verbs and the haulage `ship`
  verb are gated by the Api's own `needs` rather than readying it by hand
  (§ The coverage index). Its review (W10) moved the index to boot, as the
  Api's `needs`.
