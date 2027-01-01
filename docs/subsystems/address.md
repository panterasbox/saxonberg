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

Source: `platform/idea/Locality.ts`, `lib/address/Addressable.ts`,
`platform/idea/registry/AddressRegistry.ts`, `platform/idea/api/AddressLogic.ts`, `api/address.ts`.
The resolve chain mirrors `BiomeApi.resolve*For` beat-for-beat — read
[biome.md](./biome.md) alongside this.

## The locality tree, and the places that name an address

⭐⭐ **The locality tree is the template tree's `/address` root** (paths
W11, D15). Every Locality row sits at `/address/<its address>`, whichever
pack ships it — Market Street at `/address/market-street`, the Lounge at
`/address/lounge`, Cair Paravel at `/address/narnia/castle` — and its
address **is** its path below `/address`: derived (`Locality.getAddress()`),
never authored. A **place** still names its address (`_address` on a room,
or on its spatial zone, read by the resolve walk), so the world's rooms and
the locality tree are two trees that meet at a string.

| Tree | Role | Mechanism |
|---|---|---|
| **Locality tree** (`/address/…`) | logical locality (coverage, whose law, who lights the streets) | `Locality` rows — a folder per locality, its path its address |
| **A place's address** | which locality covers a room | `Location._address` / `SpatialZone._address` — Pattern-A path strings (`terminus/city/wharfside/strand`) |
| **zone tree** | spatial integrity + admin taxonomy | `Zone` / `SpatialZone` under `/world` |

⭐ **Two pens, on purpose.** The pen over `/world` (who builds a place) is
not the pen over `/address` (which town it belongs to). `/address` is a
`FolderZone` the platform ships, its title held by the **Surveyor General**
(`{ office: surveyor-general }` in the platform manifest — an office holds
title directly, paths Q3; Offices Act S.11, drafted for the owner's word):
only that seat adds, moves or redraws a locality, and vacant its duties are
the Prime Minister's. Redrawing the tree decides whose law covers a place,
who lights its streets and which treasury pays — a governance act,
appealable to the court. A CMS write there by anyone else is refused naming
the seat (*… — it is held by the Surveyor General (Dana)*).

## The Locality node

`Locality extends Zone` — a **folder** of the template tree (the `Clade`
precedent: non-spatial, it stamps no `Stuff.zone`), so a locality holds
localities and the tree nests where the ground does.

- **Its path below `/address` is the claimed coverage prefix.** A
  Locality claims everything at or under its node; there is no separate
  coverage field. One Locality per path, so a duplicate claim cannot be
  authored. A Locality stood anywhere else claims nothing (`''`).
- **One concept, variable depth.** Whether a Locality plays the coarse
  "Region" role (a realm / climate source — the shortest prefixes) or a
  finer "settlement" role is authoring flavor — its depth in the tree
  and which tier-level fields it carries — **not** a subclass. There are
  no `Region` / `Block` / `Spot` classes.
- **Lifecycle.** It overrides `onCreate`: `onCreate` self-registers its
  prefix into the `AddressRegistry` coverage index and `onDestruct`
  deregisters, so HMR re-clone never leaves a stale node. A row WRITTEN
  under `/address` (the CMS, `write -c`) re-reads the index at once
  (`DomainHook`, when the index is resident), so a new locality covers its
  ground without a restart; a deleted one stops covering it. A standing
  locality whose name changes files itself again (`setName`, sweep-2 D230):
  the row is saved before the new name reaches it.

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
  `/address/` (`TemplatePathPrefixes.address`) so the index is complete
  even for never-accessed Localities. `PathTrie.insert` is idempotent, so
  the eager insert and a Locality's self-registration converge.
- ⚠ **Only `/address` is walked** — a Locality row anywhere else claims
  nothing (its address derives from its path). A pack ships its localities
  under `/address` (`elsewhere/address/content/<address>.yaml`), whatever else it
  authors — a locality is the realm's, the same split as `Government` and
  `Watercourse` (the class is a system's, the instance is somebody's
  world). Since paths W11 the silent-absence trap the farmstead build found
  (a row under a pack's own tree never indexed) is gone by construction.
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
roster) — each row at its address under `/address`:

| row | claims | proves |
|---|---|---|
| `/address` (FolderZone) | — | the root; title the Surveyor General's |
| `/address/narnia` | `narnia` | root Region (coverage fallback) |
| `/address/narnia/castle` | `narnia/castle` | nested longest-prefix winner |
| `/address/narnia/wild` | `narnia/wild` | sibling discrimination + null-outside-tree |
| `/address/terminus/hinkley-hills` | `terminus/hinkley-hills` | a **sibling of the city, not a child** — a suburb beside Terminus rather than inside it, with a `_governmentKey` of its own |

The launch world ships `/address/lounge` (panterasbox-lounge),
`/address/market-street` (eternal-city — its local sales tax a `local-law`
document at `/address/market-street/banking.salesTaxRate`) and
`/address/saxonberg` (saxonberg, whose B Street fronts name
`saxonberg/b-street` so a locality drawn there covers them).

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
