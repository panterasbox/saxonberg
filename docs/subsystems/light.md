# Light Subsystem

How the world's light is modeled, propagates, and is perceived.
Saxonberg is a text MUD, not a renderer — light here is an abstract
quantity that flows between rooms through `Boundary` substrate
(windows, doors, future portals), gets attenuated by each way's
boundary, and is
perceived per-viewer through a `Sensor`-aware query layer that
threads through the cross-cutting perception pattern.

**Build state:** the 2026-06 perception substrate retired
`LightApi`. The propagation walk relocated into
`VisionModality.signalAt`, which outside consumers call directly on the
modality singleton (`vision().signalAt(loc)`; the thin
`PerceptionApi.signalAt` forwarder was removed in the 2026-07 antipattern
sweep — a `Modality.signalAt` is one object's own contract, so callers
narrow to the modality and call it). Vision-modality
domain helpers (`bandFor`, `applyBandShift`, `compareBand`,
`REQUIRED_BAND_FOR_DETAIL`, the `ShadowQuality` type) live in
`Light.ts` next to the `LightBand` vocabulary. Per-viewer queries
(`perceivedBand`, `canSee`, `viewerVisionProfile`, `shadowsAt`) are
static methods on `VisionModality`. The Light value object,
`AmbientLitMixin` and `LightSourceMixin` ship unchanged (the conduit
interfaces retired with the boundary build, 2026-11, for the boundary's
channel table). See [senses.md](./senses.md) for the cross-modality
substrate and [augmentation.md](./augmentation.md) for the
augment-conferred ESP modalities.

The subsystem ships:

- A pure-value `Light` class with `intensity` + `color` + `sources`.
- `VisionModality.signalAt(loc)` (sync substrate contract) —
  propagation walk; static convenience helpers `VisionModality.lightAt`,
  `bandAt`, `perceivedBand`, `canSee`, `shadowsAt`,
  `viewerVisionProfile`. (Callers reach it directly on the modality
  singleton, `vision().signalAt(loc)`.)
- `AmbientLitMixin` and `LightSourceMixin` for inherent ambient and
  for emitter-side contributions.
- The light walk's half of `Boundary` — the one edge object whose
  two sides are the exits of a way, gating each channel (light,
  sight, movement, sound, smell) by a table on its row
  (`transmissivityInto(channel, side)`). The substrate is
  [boundary.md](./boundary.md)'s; this doc covers what light does
  with it.
- Concrete `Boundary` users: `Window` and `Door`.
- `Adornable` / `Adornment` mixins, the host-side machinery for
  fixtures that surface in `getFixtures()` (parallel to
  `getContents()`).

Sibling docs cover related ground without overlap:

- [perception.md](./perception.md) — the cross-cutting viewer-aware
  query pattern. All Light-side viewer parameters honor it:
  `Stuff & Sensor`, always explicit, no command-giver inference.
- [spatial.md](./spatial.md) — `Exit`, `Sealable`,
  `ExitableVessel`, `Mobile` — the existing infrastructure this
  builds on; [boundary.md](./boundary.md) owns `Door`, `Window` and
  the `Boundary` substrate.
- [persistence.md](./persistence.md) — the scalar-default rule
  Light value-objects honor (intensity + color stored as named
  scalar fields; getter reconstructs).
- [collections.md](./collections.md) — fixture surface vocabulary
  (`addX` / `removeX` / `hasX` / `getXs`) used by `Adornable`.

## The Cast

| Type | Kind | Role |
|---|---|---|
| `Light` | value object | Immutable `intensity` (`Quantity<'lux'>`) + `colorTemperature` (`Quantity<'K'> \| null`) + `sources`. `Light.ZERO`, `add`, `attenuate`, `withColorTemperature`, `Light.of`, `Light.from`. Not Stuff. |
| `LightBand` | string union | `'pitch-black'` / `'very-dim'` / `'dim'` / `'lit'` / `'bright'` / `'blinding'`. The granularity controllers and prose check against. |
| `AmbientLitMixin` | mixin | Inherent ambient light a Container exposes. Persistent: `ambientIntensity` (lumens), `ambientColorTemperature` (Kelvin). Runtime API surfaces `Quantity` values via `getAmbientFlux` / `getAmbientColorTemperature`. |
| `LightSourceMixin` | mixin | Marks a Stuff as emitting light. Persistent: `emittedIntensity` (lumens), `emittedColorTemperature` (Kelvin). Runtime: `getEmittedFlux` / `getEmittedColorTemperature`. Fires `onLightSourceChanged` Witness hook (contract in `lib/perception/LightSource.ts`) on the immediate environment when emission changes. |
| `LightSourceObserver` | TypeScript interface | The Witness hook contract that `LightSourceMixin` fires. Lives in `lib/perception/LightSource.ts` next to `LightSourceMixin`, so consumer Containers (the receiver side) implement it from the same module. |
| `VisionModality` | `Modality` singleton | `signalAt(loc)` (the walk), `lightAt(loc)`, `bandAt(loc)`, `shadowsAt(loc)`, `perceivedBand(viewer, loc)`, `canSee(viewer, target, detail?)`, `viewerVisionProfile(viewer)`, `singleton()`. Outside callers reach these directly on the singleton (`vision().signalAt(loc)`). |
| `bandFor(lux)` | helper in `Light.ts` | Map a lux numeric to a `LightBand` via the registered tag-table. Sits next to `LIGHT_BANDS`. |
| `Adornable` | mixin | Container-side surface for non-portable attached Stuff (sconces, the floor). Composed onto `Location` and `ExitableVessel`. `addFixture` / `removeFixture` / `getFixtures` plus the typed walk `getFixtureLightSources()`. |
| `Adornment` | mixin | Host-side back-reference (`adornedTo`) and not-portable invariant. Concrete users: content fixtures (the lounge's `NeonSign`), the floor, the wall sconce (`SconceLamp` = `Adornment(ColdLight)`), and since thing-rows W5 the `Lamp` — a lantern can be hung. |
| `Boundary` | `lib/boundary/Boundary` + `platform/thing/Boundary` twin | The edge object of a way: two weak sides (the exits), a channel table (`channels: {open, shut}`) read by `transmissivityInto(channel, side)`, and `colorInto(side)` for the light's color. The twin composes `Sealable`. See [boundary.md § Boundary Substrate](./boundary.md#boundary-substrate). |
| `Window` | concrete `Boundary` subclass | `SoilableMixin(platform Boundary)`: passes light, sight, sound and smell, never a body. `baseTransmissivity`, one-way overrides, glazing / `colorTint`, grime. Shutters via `Sealable.open`. The glazier's hut's west window is the first row; see [boundary.md § Window](./boundary.md#window). |
| `Door` | concrete `Boundary` subclass | `LockableMixin(platform Boundary)`: all five channels 1 open, 0 shut by default. A closed door blocks light, not just movement. |
| `BoundaryApi` | static API | `attach(boundary, ...sides)`, `detach(...sides)`, `mintKeyway()`. |

## Class Hierarchy

```
Stuff
  ├── Idea
  ├── Thing                          (Visible + Perceptible + Tangible + Containable)
  │     └── Boundary                 (lib base → platform twin: + Sealable)
  │           ├── Window             (Soilable; channel table: all but movement)
  │           └── Door               (Lockable; all five channels)
  ├── Location                       (Adornable + Exitable + Container)
  └── ExitableVessel                 (Adornable + Exitable + Container + Containable)
```

A boundary hangs on nothing: each place's exit is a side of it
(`exit.getBoundary()`), and the walks reach it through the place's
ways. (Before the boundary build, 2026-11, a boundary surfaced as a
`BoundaryAnchor` fixture on each room and answered through `Conduit`
interfaces; both retired.)

## The Light Value Object

`Light` is immutable, factory-constructed, not a Stuff. It carries
real units throughout (see [quantities.md](./quantities.md) for
the substrate):

- `intensity: Quantity<'lux'>` — illuminance at the receiving
  surface. The propagation walk's lumen contributions are divided
  by the receiving Container's `getSizeScale()` (m²) before being
  wrapped here.
- `colorTemperature: Quantity<'K'> | null` — color temperature,
  atmospheric only. Multi-source mixing uses the **flux-weighted
  average**. The naming reserves bare `color` for a future
  abstraction layer above color temperature; concrete Kelvin
  values always carry "temperature" in the name.
- `sources: readonly LightSourceRef[]` — capped list (3) of
  contributing sources for prose attribution. Each entry carries
  `{ stuffId, flux, colorTemperature }`. **Runtime-only** —
  populated during the propagation walk; never persisted.

Operations:

- `Light.of(intensity, colorTemperature?, source?)` — primary
  constructor. Accepts `number | Quantity<'lux'>` for intensity;
  tag string / `Quantity<'K'>` / null for color temperature (string
  resolves through KELVIN_TAGS via `Quantity.parse(s, 'K')`).
  `Light.of(0)` returns the canonical `Light.ZERO`.
- `Light.from(value)` — coercion utility for externally-sourced
  data shapes (test fixtures, JSON over the wire). NOT used in the
  persistence path.
- `add(other)` — sum two Lights. Intensities (lux) add via
  `Quantity.add`; sources merge, cap-3 by flux; color temperature
  is the flux-weighted average across the merged source list.
- `attenuate(factor)` — multiply intensity by a 0..1 factor (a
  Boundary's transmissivity, or `EXIT_TAU` for cross-exit
  propagation). `factor ≤ 0 → Light.ZERO`; `factor ≥ 1 → this`.
- `withColorTemperature(value)` — copy with the color temperature
  overridden.

`LightBand` derivation lives in `bandFor(luxValue)`. The threshold
table (lux):

| Lux value          | Band         |
|--------------------|--------------|
| `< 1`              | pitch-black  |
| `>= 1`, `< 5`      | very-dim     |
| `>= 5`, `< 20`     | dim          |
| `>= 20`, `< 60`    | lit          |
| `>= 60`, `< 200`   | bright       |
| `>= 200`           | blinding     |

These thresholds are authored in `packages/content/nature/quantity-tags.yaml`
under `lux/default` and load at boot via `QuantityApi.loadTagTables`.
`light.intensity.tag()` and `bandAt(loc)` agree by construction —
`bandFor` is a thin typed adapter that calls `Quantity.tag()` and
narrows the result to the `LightBand` union (membership-checked
against the `LIGHT_BANDS` `as const` tuple in
`lib/perception/Light.ts`, which is the single in-code source for
the band vocabulary).

Band shift / compare arithmetic in `VisionModality` (used by
`perceivedBand`'s species-vision adjustment, `canSee`'s required-
band threshold) delegates to the generic
`Quantity.shiftTag('lux', band, n)` / `Quantity.compareTag('lux',
a, b)` helpers — so a future thermal-K scale or sound-dB scale
gets the same banded-arithmetic substrate without each channel
re-implementing it. See
[../subsystems/quantities.md § Banded-arithmetic helpers](./quantities.md).

### Calibration — MUD-game scale, not photometric scale

The band thresholds are deliberately compressed for fantasy ambient.
Real-world lux runs from ~0.01 (moonlight) through ~500 (office
lighting) to ~120,000 (direct sunlight); ours top out at ~200. This
keeps fantasy-flux authoring (a candle ~12 lumens, a torch ~50, a
magic lantern ~200) reading as expected without authors having to
reach for hundreds of lumens to bump out of the dim bands.

Authoring guidance:

- Storage units are real (lumens for emission and ambient, m² for
  receiving area, Kelvin for color temperature).
- Thresholds are MUD-tuned. Tuning is content-driven; revisit when
  world content stresses the table.

### `getSizeScale()` per location kind

`getSizeScale()` returns the **effective receiving-surface area in
m²**. The propagation walk divides accumulated lumens by this scalar
to produce lux.

- `Location.getSizeScale()` — reads its zone's `cellSize`
  (in **linear meters** as of the biome substrate, default `3.0`)
  and **squares it** to produce the m² receiving-surface area. A
  `cellSize: 3` zone reports a 9 m² scale. The override on
  `Location.getZone()` narrows the return type to
  `CartesianZone | null` by invariant.
- `SphericalLocation.getSizeScale()` — returns its own radius (in
  m²; v1 uses the radius scalar directly rather than computing a
  spherical-shell area, deferring exact-physics fidelity until
  content needs it).

`cellSize` is interpreted as **linear meters** ([biome.md](./biome.md)
graduated it from informational to load-bearing). Tests that pre-
date the biome substrate may pin `cellSize: 1` to preserve the
prior 1 m² calibration.

### Authoring calibration (typical defaults)

`cellSize` is linear meters; the light scale is the square. Default
is `3.0` m (a typical 9 m² room).

| Room shape                | Linear `cellSize` | Light scale (m²) |
|---------------------------|-------------------|-------------------|
| Tight alcove / closet     | 1                 | 1                 |
| Small room (3m × 3m)      | 3                 | 9                 |
| Standard room (5m × 5m)   | 5                 | 25                |
| Hall (10m × 6m)           | ~8 (approx)       | ~64               |
| Outdoor plaza             | 10                | 100               |

| Light source                     | Suggested flux (lumens) |
|----------------------------------|--------------------------|
| Single candle                    | 10                       |
| Oil lamp / lantern               | 50                       |
| Modern bulb (room light)         | 800                      |
| Magic lantern (fantasy bright)   | 200                      |
| Direct sunlight (ambient slot)   | 8000                     |

Sample math:
- Two candles in a tight alcove (cellSize 1): 20 / 1 = 20 lux → `lit`.
- One candle in a standard room (cellSize 25): 10 / 25 = 0.4 lux → `pitch-black`.
- A modern bulb in a standard room: 800 / 25 = 32 lux → `lit`.
- Direct sunlight on a plaza: 8000 / 100 = 80 lux → `bright`.

## Propagation: `VisionModality.signalAt`

The single recursive walk. `VisionModality.signalAt(loc)` is the
substrate entry point — the `Modality.signalAt` override callers reach
directly on the vision singleton (`vision().signalAt(loc)`).
Internally it accumulates **flux** (lumens) plus per-source
attribution via `walkFluxAt`, then divides by the receiving
Container's `getSizeScale()` (m²) and wraps the result as a Light
with `Quantity<'lux'>` intensity. The static `VisionModality.lightAt(loc)`
is a thin convenience read — it resolves the vision singleton and calls
`signalAt` — so callers with a `loc` in hand get a `Light` directly.

### ⭐⭐ A steady read walks each place once (`holdLightSteady`)

Every `canSee` runs this walk from scratch, and a batch that DESCRIBES
many things for one viewer paid it once per thing — quadratic in what a
room holds. Silk's browser walk found it with a CPU profile of the live
server: a live card over a ~300-item shop counter re-described every row
on each restock and pinned the server at 100 % for minutes, and `buy`'s
counter resolution did the same per candidate, with every command behind
it queued (the wire tier never opens a live card, so it could not see
it).

`const release = PerceptionApi.holdLightSteady(); try { … } finally {
release(); }` brackets a **synchronous read**: until the release,
`VisionModality.signalAt` remembers each place's light (the memo lives on
the vision singleton, keyed by place; an inner hold rides the outer and
only the opener releases). Holders: **every MQL resolution**
(`MqlLogic.resolveOne`/`resolveMany` — whatever the scope) and the
subscription projection loops (`MqlSubscriptionRegistry` — register,
one-shot query, re-resolve).

⚠ **A bracket around a declared READ, never a command or a tick.** A
command can light a lamp, or carry one into the next room, between two
reads; a memo that outlived that would leave a player in the dark they
had just lit. Nothing that changes a light may run inside a hold.

⚠⚠ **A hold/release pair, never a callback.** The first cut was
`whileLightIsSteady(fn)`, and a callback runs inside the gated Logic
method's call frame — so every gated call the read made was attributed to
the perception module, and the world-seat query's module-gated read was
refused. A pair keeps the read in its caller's frame.

### ⭐⭐⭐ An opening cannot make you brighter than what is through it

Legs (d) and (e) — light arriving from **another scope**, through a
boundary or a doorless exit — are **capped together at the brightest
neighbor's illuminance**. A scope's own light (ambient, contents,
fixtures, what you carry) sums normally.

*Three windows onto a 45-lux afternoon give you an afternoon, not three
of them.*

⚠⚠ **Why.** `EXIT_TAU` is `1.0` — *no extra dimming on exit traversal* —
so the leg added each neighbor's ENTIRE flux and divided by the
**receiver's** area, and a room in a chain of bright rooms came out
brighter than every room lighting it. At midday
`delight-road/crossroads`, which authors **600 lumens over 400 m²** (1.5
lux, and `lint:light-sources` calls it *"deliberate gloom"*), read
`blinding`. It was harmless until the envelope build, because before W0
no outdoor row carried 24 000 lumens — **a consumer written when the
input was small**, the same shape as two other findings in that build.

⭐ Found by a **browser walk at solar noon** (2026-09-25). The wire drive
could not see it: the harness boots at `t = 0` and `t = 0` is always
midnight, so a build about the sun had its daylight half untested live.

### ⚠⚠ Light is RESIDENT-dependent, and we say so plainly

A neighbor contributes light only while it is **loaded**. Rooms lazy-load
and the cold tail self-evicts ([residency.md](./residency.md)), so the
lux where you stand can change because something one hop away was paged
in or reaped — with nothing in the fiction having moved.

**This is a property of the architecture, not a bug, and it is not worked
around.** Two honest consequences, stated rather than hidden:

- a room can get brighter when a neighbor loads, and dimmer when one is
  evicted;
- the cap above is computed over the neighbors that are **resident at
  that moment**, so it moves with them.

⭐ It is survivable precisely because the effect is bounded: the cap means
a neighbor can only ever bring you *up to* its own illuminance, never
past it, so paging cannot produce a reading that no room in the
neighborhood could justify. A player who notices will read it as the
light changing as the world settles around them, which is close enough to
true.

### ⭐ `blinding` describes, it does not withhold

Only `pitch-black` and `very-dim` withhold a room's description
(`LIGHT_BANDS_TOO_DARK_TO_DESCRIBE`). `blinding` has a **phrase and no
withholding**: *"The glare here is hard to look into"* rides along and
the room still describes itself.

The rule behind it: **staring at the sun is blinding; stacking ten
thousand torches in a room breaks the simulation but must not blind
you.** Too-bright-to-see is an old MUD flourish worth keeping as
*flavor*, and it must never take the room and its exits away — which is
what would turn a degenerate build into a player who cannot leave.

⚠ With the cap above, ordinary daylight cannot reach `blinding` at all,
so the band is reserved for something that genuinely declares itself.

### ⭐⭐ Two questions, and only one of them is `signalAt`

> **`signalAt(loc)` — what is the light doing now.**
> **`peakSignalAt(loc)` — how bright does this place GET.**

They were one question until the envelope build, because a scope's
ambient was an authored constant. A sky-lit scope now swings from
`pitch-black` to `bright` and back every game day, so a consumer that
asks *is this a good spot* rather than *what can I see* must say which
it means.

`Modality.peakSignalAt` defaults to `signalAt` — correct for every
modality whose field has no day in it — and **vision overrides it**,
walking with `CelestialApi.skyFactorDailyPeak()` (the brightest the sky
gets today, memoized per game day) in place of `skyFactorNow()`. ⭐ Only
the **sky leg** moves: a lamp reads the same either way, because a lamp
does not have a day.

⚠ **All of perception uses `signalAt`, and must** — a player sees what
is there now. The one consumer of the peak read today is
`GrowingMixin.sampleLux` ([husbandry.md](./husbandry.md)): a plant
profile's `luxHappyAt` is a claim about a PLACE, and every plant row in
the tree was authored when a scope's lux was a constant. Sampling the
instant instead meant **a lily on a sunny windowsill starved of light
because its owner watered it in the evening.**

⚠ The peak is found by scanning the day and then refining across the
winning sample's neighbors. Without the refinement the grid straddles
solar noon and under-reports by ~0.2% — and a peak that a `signalAt`
reading can exceed is not a peak.

```
walkFluxAt(loc, depth, visited) -> { flux, sources }:
  if depth > MAX_HOPS: return empty                   // depth budget
  if visited.has(loc.stuffId): return empty            // cycle guard
  visited.add(loc.stuffId)
  acc = empty

  if MixinApi.isAmbientLit(loc):                       // (a) ambient
    add(acc, loc.getAmbientFlux().rawValue(),
        loc.getAmbientColorTemperature()?.rawValue())

  for item in loc.getContents():                       // (b) contents-side emitters
    if MixinApi.isLightSource(item):
      add(acc, item.getEmittedFlux().rawValue(),
          item.getEmittedColorTemperature()?.rawValue())

  if MixinApi.isAdornable(loc):
    for fx in loc.getFixtureLightSources():            // (c) fixture-side emitters
      if MixinApi.isLightSource(fx):
        add(acc, fx.getEmittedFlux().rawValue(),
            fx.getEmittedColorTemperature()?.rawValue())

  if MixinApi.isExitable(loc):
    ways = loc.getObviousNeighbors({ through: 'all' })

    for { exit, dest } in ways:                         // (d) through each way's boundary
      boundary = exit.getBoundary()
      if !boundary: continue
      tau = boundary.transmissivityInto('light', exit)  //   open/shut table, glazing, grime
      if tau > 0:
        sub = walkFluxAt(dest, depth+1, visited)
        merge(acc, sub, tau, boundary.colorInto(exit)) // flux scales by tau, tinted

    for { exit, dest } in ways:                         // (e) through each open way
      if exit.getBoundary(): continue                   //   (taken in (d))
      sub = walkFluxAt(dest, depth+1, visited)
      merge(acc, sub, EXIT_TAU)

  return acc

signalAt(loc):                                          // the Modality override
  acc = walkFluxAt(loc, 0, new Set<stuffId>())
  if acc empty: return Light.ZERO
  lux = acc.flux / loc.getSizeScale()                   // lumens / m²
  colorTemperature = fluxWeightedAverage(acc.sources)   // Quantity<'K'> | null
  return Light.from({ intensity: Quantity.of(lux, 'lux'),
                      colorTemperature, sources })

lightAt(loc):                                           // static convenience read
  return vision().signalAt(loc)                         // the vision singleton

bandAt(loc):
  return bandFor(lightAt(loc).intensity.rawValue())
```

Constants:

- `MAX_HOPS = 2` — the propagation walk truncates two containers
  from the query origin (one boundary hop + one further-room hop).
  Bounds the walk and matches the v1 "open door / window one room
  over" requirement.
- `EXIT_TAU = 1.0` — an open way (no boundary) doesn't attenuate
  by itself; a way with a boundary passes the boundary's own
  `transmissivityInto` instead.

The walk is **fully lazy**. No caches, no event-driven invalidation
in v1. If profiling later shows the walk is hot, a caching layer
hangs off the existing `onLightSourceChanged` Witness hook and a
future `onBoundaryStateChanged`.

### Why a way is taken once — (d) or (e), never both

Both legs iterate the same list of ways (`getObviousNeighbors
({ through: 'all' })`), so each neighbor is reached once: a way with
a boundary flows through the boundary's own fraction (an open door
1, glass its glazing, a shut door 0); an open way flows at
`EXIT_TAU`. ⚠ The order — every (d) leg before any (e) leg — is
behavior: one `visited` set is shared across the walk and the cap
is not commutative, so the perception characterization golden
holds it.

### Eviction defense

The walk crosses up to `MAX_HOPS` containers. Future eviction
policy will need to "pin rooms within MAX_HOPS of any active
Interactive" to keep the walk's reads valid. v1 has no eviction;
the walk simply skips exits whose destination is path-only and not
currently loaded — reads as ZERO rather than paging in.

## `LightSourceMixin` and `AmbientLitMixin`

> ⭐ **Light through matter (rubber build, 2026-10).** A place's sky light
> is its construction's — `Exposure.skyLightFraction()`: 1 open, 0 under a
> ceiling, else its roof's Beer–Lambert transmittance (`Material.
> lightAbsorption`, 1/m; absent = opaque) plus a quarter per transmitting
> wall. `isSkyLit()` and the `VisionModality` sky term read it; an
> authored `ambientSource` still wins. See [construction.md](./construction.md).

Both follow the same shape: typed Quantity values exposed at the
runtime API, decomposed into named scalar fields for storage per
the persistence subsystem's scalar-default rule. The setter
accepts numeric / string / Quantity input for authoring ergonomics;
storage is always primitive scalars.

**`AmbientLitMixin`:**

### ⭐⭐ Ambient light is DERIVED; only the exceptions are authored

The envelope build (2026-09-24) inverted this mixin's contract. Before
it, a room's ambient light was **a number somebody typed**: 84 of 195
Location rows authored one, 111 did not, and neither group had a reason
— the university-avenue crossing, the market square, the terminal hall
and the general store's shop floor authored nothing and were therefore
**pitch black at noon**, while a dormitory authored 30 lumens that meant
*lit by day* and burned all night.

Now:

- **A scope open to the sky follows the sun**, the moon's phase and
  altitude, and the cloud — because its biome says it is open to the
  sky. No row declares it, so no row can disagree with its own biome.
- **A scope that is not open to the sky has no ambient at all**, and is
  dark unless something in it is lit, light spills in through an
  opening, or it states fixed lights of its own that its supply reaches
  (§ *A fixed light is a PROPERTY of the place* — a lit room is a
  `lighting:` spec, never an ambient number).
- **The noon flux is derived too**: `light.sky.noonLux` (80) times the
  scope's own light-receiving area, so an unauthored room is lit
  correctly **for its size**. An authored `ambientIntensity` is a
  *calibration override* — authorial control over a place brighter or
  gloomier than its size suggests — and the sky still moves it.

The three departures are the `AmbientSource` vocabulary, and
`lint:light-sources` keeps a curated list of every row that declares
one:

| value | what it means |
|---|---|
| `null` (the ordinary case) | **derived** — ask the biome chain |
| `'sky'` | daylight reaches an enclosed room through an opening. The row must name that opening (`ambientOpening`, a detail id), which is what makes *"daylight reaches this room"* a claim a player can walk up to and look at rather than another number |
| `'glow'` | an inherent, always-on, non-sky ambient — a luminous cave, the holodeck floor. Does **not** follow the sun |
| `'none'` | a sky-exposed scope that is nonetheless dark — the bottom of a shaft |

- ⭐ **Daylight's color is the sky's** (place-rows build, 2026-12-01).
  `getAmbientColorTemperature()` answers the realm setting
  `light.sky.colorK` (5800 K — *cold and blue, the color of a north
  window* in `analyze light`) whenever `isSkyLit()`, whatever the row
  stored, so the window-lit room and the yard outside read the same
  light. Only a `glow`, an unsourced calibrated interior, or a subclass
  with its own light (the water pack's `Band`) answers its stored color.
  `lint:light-sources` clause (i) refuses a sky-lit row that types one
  (`--fix` deletes it); 107 such lines were deleted. ⚠ A hearth-lit room
  with a window (the Hearthworks cookhouse and smithy) reads cold by day
  until its own fire is lit: the warm light is the fire's, not the room's.

⭐ The read is `isSkyLit()`, and the **weather's cloud dim now follows
it** rather than following sky *exposure*: a skylight is dimmed by cloud
exactly as a yard is. ⚠ An enclosed skylit room asks for the *exposed*
weather sample explicitly, because `computeResolved` runs the procgen
sky field only for exposed scopes and would otherwise dim a shop window
by a biome baseline nobody is standing under.

### ⭐⭐ A carried light lights the room

The propagation walk's contents leg reads the **room's** contents, and a
carried lamp is in the **carrier's** — so until the envelope build a
player could light a lantern, stand in the pitch dark, and have the
street read exactly as black as before. It never mattered, because
nowhere was dark.

The walk now looks **one level** into a room occupant. That is the
mirror of a rule the perception gate already has — *what you HOLD you
see in the light of where you stand, not in the dark of your own
pocket* — and the light travels the other way for the same reason: you
are holding it up, in this room.

⚠ One level, and only through a person. A lamp sealed in a chest inside
a pack is not lighting anything, and a general recursion would make the
hot path walk the world.

### ⚠ A band shift cannot manufacture photons

`Light.applyBandShift` is index arithmetic on the lux tag table, so a
`bandShift: +1` species read `very-dim` in a sealed cellar **with no
light in it at all**. Never noticed, because until this build nowhere
was dark. `perceiveFor` now applies the shift only to a non-zero signal:
seeing further into the dark is not seeing in the absence of light.

- Persistent: `ambientIntensity: number` (lumens — the noon
  **calibration**, not the light itself),
  `ambientColorTemperature: number | null` (Kelvin),
  `ambientSource: AmbientSource | null`, `ambientOpening: string | null`.
- Runtime:
  - `getAmbientFlux(): Quantity<'lumen'>`
  - `setAmbientFlux(Quantity<'lumen'> | number | string)` — string
    routes through `Quantity.parse(s, 'lumen')` so LUMEN_TAGS
    (`'glow'`, `'lamp'`, `'bright'`, …) round-trip via authoring.
  - `getAmbientColorTemperature(): Quantity<'K'> | null`
  - `setAmbientColorTemperature(Quantity<'K'> | string | number | null)`
    — string routes through `Quantity.parse(s, 'K')` so KELVIN_TAGS
    (`'warm'`, `'neutral'`, `'cool'`, …) round-trip.

**`LightSourceMixin`:**

- Persistent: `emittedIntensity: number` (lumens),
  `emittedColorTemperature: number | null` (Kelvin).
- Runtime: `getEmittedFlux` / `setEmittedFlux` /
  `getEmittedColorTemperature` / `setEmittedColorTemperature` —
  same shapes as ambient.
- Witness hook: `setEmittedFlux` and `setEmittedColorTemperature`
  fire `onLightSourceChanged(source, oldFlux, newFlux,
  oldColorTemperature, newColorTemperature)` on the immediate
  environment when the stored value actually changes. The hook
  contract is `LightSourceObserver` in `lib/perception/LightSource.ts`
  (alongside `LightSourceMixin`, so consumer Containers implement the
  receiver from the same module). v1 fans out to the IMMEDIATE environment
  only — no walk-up to outer Containers. A future caching layer
  may widen this radius.

To "extinguish" a source: `source.setEmittedFlux(0)`. To "ignite":
`source.setEmittedFlux(50)` (or any positive lumen value). There is
no `Switchable` composition, no fuel state, no `light X` verb in
v1 — that's content-authoring layered on top of this physics surface.

## Boundary Substrate

A `Boundary` is the one edge object standing in a way between two
places; each place's `Exit` is a SIDE of it (`exit.getBoundary()`,
`boundary.sideOf` / `otherSide`). What it lets through is a channel
table on its row (`channels: { open, shut }`, values 0..1 per
channel), read by `transmissivityInto(channel, side)`; the light walk
asks it for `'light'` and for `colorInto(side)`. The substrate —
sides, the table, `BoundaryApi.attach` / `detach`, the kinds as rows
— is [boundary.md § Boundary Substrate](./boundary.md#boundary-substrate);
this doc covers only what light does with it.

### `Adornable` and `Adornment`

`Adornable` (composed on `Location` and `ExitableVessel`) gives any
Container a `fixtures: Set<Stuff & Adornment>` collection parallel
to `contents`:

- `addFixture(f)` / `removeFixture(f)` / `hasFixture(f)` / `getFixtures()` — canonical collection vocabulary.
- `getFixtureLightSources()` — the typed walk the propagation walk's leg (c) reads.

`Adornment` (composed by content fixtures and the floor) carries the
host back-reference (`adornedTo`) and the not-portable invariant:
`ContainmentApi.move` pre-flight rejects any attempt to move an
attached Adornment as inventory — the host must `removeFixture`
first. A boundary is not a fixture: it hangs in the way, not on the
room.

## `Window`

> ⭐ **The glass build authored the first windows** (2026-10), and the
> `glaze` act writes a blown pane's derived color onto a window so it
> colors the light it lets into the room. See [glass.md](./glass.md).
> Since the boundary build (2026-11) the glazier's hut has one window
> into a place — the west window onto the hillside (the hut moved to
> (1,2)); a window onto the sky is enclosure glass, not a boundary
> ([construction.md](./construction.md)).

Composition: `SoilableMixin(platform Boundary)`. It passes light,
sight, sound and smell and never a body (`movement` reads the
table: 0 open, 0 shut). Authored as `door: <window row>` on the exit
facing it, on both sides.

State (all persisted as scalars):

- `baseTransmissivity: number` (default 1.0) — symmetric pass-through factor when open.
- `aToBOverride: number | null` — one-way override for what flows from side A.
- `bToAOverride: number | null` — one-way override for what flows from side B.
- `colorTint: ColorTag | null` — the authored stained-glass color word.
- `glazeR/glazeG/glazeB: number | null` — the per-channel transmittance the
  `glaze` act writes when a blown pane is set in the window (glass build);
  overrides `colorTint`. `lightTransmittance(): Color` resolves glazing,
  then the authored word, then clear, and the light walk MULTIPLIES it into
  what passes (`transmittanceColor`, read through `colorInto(side)`), so a
  stained window colors the room on the far side. `Light` carries a
  `color` (hue, white by default, orthogonal to `colorTemperature`); two
  windows' colors ADD.
- `open: boolean` (from `Sealable`, predicate `isOpen()`) — shutter state.

`transmissivity(channel, from, to)` for the four glass channels:

- Returns 0 if `!isOpen()` (shutters closed).
- Otherwise the directional override for what flows FROM that side if
  non-null, else `baseTransmissivity` — scaled by grime (a filthy pane
  passes 40%; see [§ Grime](#grime-2026-10-17)).

The structured runtime API `getDirectionalOverrides()` /
`setDirectionalOverrides()` reconstructs / decomposes the
`{ aToB?, bToA? } | null` shape from the two stored scalars — same
pattern Light value objects use, applied to the per-side overrides.

## Door

`Door` is `LockableMixin(platform Boundary)`: the class-default table
(every channel 1 open, 0 shut), so a closed door blocks light, not
just movement. `Exit.canTraverse` reads the same boundary
(`transmissivityInto('movement', exit)`) after the lock. A
`closesBehind` door passes a body while shut and reads shut to light.
See [boundary.md § Doors](./boundary.md#doors).

### `ExitableVessel`

A vessel's synthesized `in` / `out` carry no boundary: its own
`Sealable` is its door. A shut vessel drops its `out` from
`getObviousNeighbors`, so a wardrobe with its door open reads room
ambient inside, a shut one reads ZERO, and moving it to a different
room changes what `out` reaches with nothing to migrate. (Before the
boundary build the vessel-door was a `DoorBearingMixin` field plus a
`(vessel, environment)` anchor pair re-installed on every move; both
retired.)

## Per-Viewer Perception

Viewer-aware queries follow the [perception.md](./perception.md)
pattern: viewer is `Stuff & Sensor`, always passed explicitly,
never inferred from execution context.

```ts
VisionModality.perceivedBand(viewer, loc): LightBand
VisionModality.canSee(viewer, target, detail?): boolean
VisionModality.viewerVisionProfile(viewer): VisionProfile
VisionModality.shadowsAt(loc): ShadowQuality
```

`perceivedBand` pipeline:

1. Compute raw `bandAt(loc)`.
2. Apply species vision profile via
   `viewerVisionProfile(viewer).bandShift` (v1: identity for every
   viewer; the Organism subsystem populates this later).
3. Apply the optional `viewer.perceivedBandModifier?(raw, loc)`
   seam — invoked via `ShadowApi.getShadows(viewer, ...)` so a
   Shadow on the viewer can intercept (BlindfoldShadow,
   NightVisionShadow, DarknessShadow). The seam method is declared
   only by Shadows, NOT by `Sensor` itself — Sensor implementors
   don't add it.

`canSee` pipeline:

1. Resolve target's environment. Non-Containable targets (Ideas,
   Zones) read true — they're queried by reference, not by
   location.
2. Compute `perceivedBand(viewer, env)` and compare against the
   detail-level threshold:

   | Detail | Required band |
   |--------|---------------|
   | `'shape'`  | `very-dim`    |
   | `'figure'` | `dim`         |
   | `'detail'` | `lit`         |
   | `'fine'`   | `bright`      |

3. Apply optional `canSeeOverride?(target, detail, raw)` Shadow
   seam — XRayShadow style overrides go here.

`shadowsAt(loc)` is a non-viewer-specific concealment surface for
future Hidden / Stealth mechanics — maps the band to one of
`absolute / deep / partial / faint / none`.

The `viewerVisionProfile` returns a constant `human-shaped` profile
in v1; the Organism subsystem will populate it from species data
later.

## MQL Fixture Exposure

The MQL `here` scope walks fixtures (`getFixtures()`) so `look
candle` resolves the same way an inventory item does, and offers each
way's boundary as a candidate beside its exit (once — deduped by
`stuffId`), so `look window`, `open window`, `wash window` bind the
boundary and `open north` reaches it through `MqlApi.effectiveTarget`.
See [mql.md § Doors and exits](./mql.md).

Fixtures are NOT auto-listed in `look` room descriptions in v1.
Authors who want them mentioned write the long description
accordingly. Future enhancement is one helper in `LookController`.

## Persistence

Light value-objects do NOT round-trip as plain objects in MongoDB.
Per the [persistence.md](./persistence.md) scalar-default rule:

- `AmbientLitMixin` persists `ambientIntensity` (lumens) and
  `ambientColorTemperature` (Kelvin) as two scalar fields. The
  runtime API surfaces `Quantity<'lumen'>` and `Quantity<'K'> | null`
  via `getAmbientFlux` / `getAmbientColorTemperature` — string-tag
  authoring (`'warm'`, `'glow'`) coerces through the setter via
  `Quantity.parse(s, U)`.
- `LightSourceMixin` persists `emittedIntensity` +
  `emittedColorTemperature` with the same shape.
- `Window` persists `baseTransmissivity` + `aToBOverride` +
  `bToAOverride` + `colorTint` + the glazing + (from Sealable) `open`;
  its grime rides each room's record keyed `way:<direction>`. The
  pre-flatten `directionalOverrides: { aToB?, bToA? }` object is
  reconstructed at the runtime API layer only.
- `Door` persists `open` (Sealable) and `locked` (Lockable).
- `Boundary` persists its channel table and opening; its sides are
  runtime, re-attached as each place's exits map applies
  (`BoundaryApi.attach`).

Each setter on a flat scalar field validates its primitive shape
independently — non-finite or negative intensity throws TypeError
at hydrate time; non-string color tag throws; out-of-range
transmissivity throws RangeError. The `PersistentHydrator`'s
bracket-assign is dumb — coercion lives at the setter, validation
fires early.

`Light` itself is a runtime-only value object; the propagation walk
constructs it from the stored scalars and never persists the
`Light` instance directly. See
[quantities.md § Persistence](./quantities.md#persistence) for the
broader Quantity persistence story.

## ⭐⭐ The sky, and the town's lamps

### The sky is a sync memo

`CelestialApi.skyIlluminanceFactor(profile, lat, t, opts?)` is pure
geometry — plain numbers in and out, beside the altitude formulas it is
checked against — and `skyFactorNow()` is a per-game-minute memo over it
on the `CelestialLogic` singleton. **Synchronous, because the light walk
is.** Three factors compose and none knows the other:

```
flux = the scope's own noon flux  ×  skyFactorNow()  ×  weatherDimFactor
```

The curve is a sun term, a moon term and a starlight floor. ⚠ The sun
term is `HORIZON_DIFFUSE + (1 − HORIZON_DIFFUSE)·sin α` above the
horizon and `HORIZON_DIFFUSE · 10^(α/decade)` below it, **and the two
branches meet**: written as a bare `sin α` above, the factor steps from
0 *up* to 0.1 as the sun sets and a street gets brighter at sunset. The
moon's phase term is **squared** (`((1 − cos 2πp)/2)²`), which is the
real thing — a half moon is about a tenth of a full one, not a half.

⚠⚠ **One sky for one world.** `skyFactorNow()` reads `EARTH_LIKE` at
`CAMPUS_LATITUDE` and asks no location, so Terminus and Rejection share
a sun. `CelestialLogic.profileFor` **throws by name** if a zone ever
authors a second celestial profile, and `lint:light-sources` clause (f)
refuses the row — per-zone profiles are a named deferred seam rather
than a silent half-truth.

### ⭐⭐ A fixed light is a PROPERTY of the place (alpha-places W10)

Every place may state its fixed lights — `lighting:` on the row, the
`LightingMixin` spec on **`Location`** (every place a light is fitted to
composes it): `flux` (lumens while they burn), `colorTemperature`, `drawW`
(watts while they burn), the `detail` id the lamps answer to, and — a
street's only — `seniority`. **One spec for a street's lamps and a room's
ceiling lights** (C2). It merges **by key** down `extends:`, so a premises
kind states one fitting's worth (Market Street's `premises`, Saxonberg's
`limestone-hall`: 800 lm, 60 W, `detail: lights`) and a room with more
fittings states only its own flux and draw. **No spec (the ordinary case)
is no fixed lights** — the honest answer for a cave, a field or a mine
heading — and resolves nothing. `setLighting` refuses a spec that cannot
light anything (a negative flux or draw, no detail) by throwing.

Whether they burn **right now** is derived, never authored, and WHO runs
them decides how:

- **A place's own lights** (a shop, a hall, an office, the caged bulb over
  the alley's grille) burn while its **premises' supply** reaches them and
  they are not shed — by day and by night, as a lit room does. The kernel
  cannot read the grid, so it asks the power meter keeper — the kernel
  `MeterKeeper` protocol, `lightsLiveAt(path)`, **sync** because the light
  walk is — found by the `ReadingCatalogue` and resolved once at the
  place's `onCreate` (load on use). The energy pack's ledger answers it
  through the grid's one gate (`GridCatalogue.lineLiveSync`, the same gate an
  appliance's `isPowered` reads) and books the lights' `drawW` on the
  premises' meter as **one line, *the lights***, the first time it is asked
  (see energy.md § Draw and load). No keeper installed → no supply → dark.
- **A street's lamps** are the TOWN's service: `PublicLightingMixin` on
  **`platform/place/Street`** — the singleton public way, which is the only
  kind of place a town lights — overrides the read: funded, after dusk,
  therefore lit. A street that stands later in the night is lit as it
  stands, asked for once. Its draw posts then on the town's book, never on a
  premises' meter, and a street that states no `seniority` is refused at
  stand-up (the order is written in ADVANCE).

The lamps themselves are **prose**: the spec's `detail` is the row's own
words for its fittings (the pendants, the torchières, the mirror's bulbs),
and the mixin appends the live sentence — a room's *The lights are on.* /
*The lights are dark — no power reaches them.*; a street's *burning*,
*standing cold* or *out; it is daylight*. ⚠ Never a state in the authored
words: the fittings are described, the live line says whether they burn.
**Nothing is minted**, and `check-light-sources` clause (e) refuses any
class anywhere named for a street lamp and any STREET that places an
emitter beside its service.

⭐ The test that decides object-or-property is *is it the target of a
verb?* The clock tower is not an object; the floor **is** one, because
`dig` has to bind it. Nobody binds a street lamp, and nobody binds a
room's ceiling light either (the owner: *"a light setting on the room
itself is just as good"*): the supply, the meter, the shed and the room
being lit or dark all happen at place granularity. **A light is an object
only where a verb binds it** — a lantern, a candle, a torch you carry, a
hearth you feed. A lounge's sconces and a tavern's oil lamps stay objects;
the spec is the WIRED light. ⏸ Deferred: a room light switch (darkness as
a player's act) — nobody switches a room light today; when somebody does,
the switch is the object, not the bulbs.

⚠ The escape hatch is forestry's four-representations pattern: if a
later build wants **one** lamp smashed or climbed, that lamp becomes a
prop at **that** spot and every other place keeps the property.

## Out of scope (v1)

- ~~Time-of-day / world clock / outdoor ambient computation.~~ **Shipped
  in the envelope build** — see above.
- ~~Fire mechanics — `Combustible`, `Lightable`, `Burning` all
  deferred.~~ Shipped (the combustion build); a fueled light is
  `platform/thing/Lamp`, a `BurnerMixin` over a `LightSource`. ⭐ Since
  thing-rows W5 a `Lamp` can be HUNG (`Adornment`) and the ten places lit
  by a hung lantern (the `/platform/thing/kind/lantern` kind: the warming huts and
  Hollow Mere's shanties, the creamery floor and cellar, the silk house,
  the Hesper's hold, the ropewalk, the diving shop, the colorman's, the
  lavoir) are lit by one that ships full (half a liter) and lit, burns
  about sixteen game hours at 300 W, and leaves its place dark until
  somebody fills and lights it. ⚠ A burner spends no fuel across a jump
  longer than four game hours (`BurnerMixin.reconcileBurnerFuel`'s
  `MAX_REASONABLE_GAP_SEC`), so a soak run's day-long jumps rarely see a
  lantern go dark (see [fire.md](./fire.md)). A light that burns nothing
  is a `ColdLight` (`PortableLight` until thing-rows W2: the glowcap jar
  and fixture, the testbed lamp, the headlamp); a wall sconce is
  `SconceLamp` = `Adornment(ColdLight)`, sharing its lit-only flux rule
  rather than copying it.
- `Switchable` and other generic state mixins.
- ~~Light-source archetypes (no canonical `Candle` / `Lamp`).~~ `Lamp`
  and `Hearth` both ship — and `Lamp` is what a candle is, which is why
  the `Candle` class was retired unrowed (see
  [fire.md](./fire.md)).
- Schedule integration — except `civic:lighting`, the nightly settle.
- ~~Sound conduit / `Audible` mixin / sound propagation.~~ Shipped —
  sound walks the same ways and asks each boundary
  `transmissivityInto('sound', side)` (see [senses.md](./senses.md)).
- Eager cache invalidation; v1 is fully lazy.
- Abstract color tints layered over color temperature (the
  `ColorTag` type alias is reserved for this future surface;
  `Window.colorTint` is the only current consumer).
- Mechanical penalties for fine actions in dim/blinding light
  (controller's call, not Light's concern).
- **Daylight that changes color through the day** — warm at dawn and
  dusk, cooler under cloud. Today the sky's color is one constant
  (`light.sky.colorK`); the attach point is the module function beside
  `noonLux()` in `AmbientLit.ts`, which becomes a read of `CelestialApi`
  beside `skyFactorNow` (the sun's altitude and the realm memo are
  already there).

## Cross-References

- [quantities.md](./quantities.md) — `Quantity<U>` substrate;
  the lux / lumen / Kelvin tag tables authored in
  `packages/content/nature/quantity-tags.yaml` and loaded via
  `QuantityApi.loadTagTables`.
- [perception.md](./perception.md) — viewer-aware-query pattern.
- [spatial.md](./spatial.md) — Exit, Sealable, Vessel,
  Adornable composition on Location/Vessel.
- [boundary.md](./boundary.md) — `Boundary`, `Door`, `Window`, the
  channel table, `BoundaryApi`.
- [persistence.md](./persistence.md) — scalar-default rule,
  Marshaller framework.
- [collections.md](./collections.md) — fixture surface vocabulary.
- [docs/antipatterns.md](../antipatterns.md) — pre-asserted casts,
  redundant casts, scalar-default rule, instanceof vs. virtual
  vs. cast-by-invariant.

## Grime (2026-10-17)

A grimed `Window` passes less (`transmissivity()` × `1 − 0.6 × band/3`).
⭐ A sky-lit room's named `ambientOpening` may be a one-sided pane in the
room: `AmbientLit.openingTransmissivity()` scales the sky leg by it, so
grime and shutters darken the room. See [cleanliness.md](./cleanliness.md).

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Sampling an INSTANT of a field to answer a question about a PLACE
> **ap** · reach `local:light` · guard `judgment` · caught `suite` · live
> **Rule:** Don't sample an instant of a time-varying field to judge a place — ask for the typical value (peakSignalAt), not signalAt now.

**Wrong** — a growth model asking how good a spot is, by reading what
the light is doing right now:

```ts
// GrowingMixin.luxAt — credited the whole window at this instant's lux
const light = vision.signalAt(loc) as Light | null;
```

**Right** — ask the question you mean:

```ts
const light = vision.peakSignalAt(loc) as Light | null;
```

⭐ **Why it matters.** A `luxHappyAt` is a claim about a **place** — *a
windowsill suits a peace lily, a corridor does not*. It reads the same
as "the lux here" for exactly as long as the lux here is a **constant**,
and the envelope build (2026-09-24) ended that: a sky-lit scope now
swings from `pitch-black` to `bright` and back every game day. The
growth window is sampled once, so `signalAt` credited it at *whatever
o'clock the window happened to close at* — and **a lily on a sunny
windowsill starved of light because its owner watered it in the
evening.** The dorm-houseplant suite caught it; nothing else could,
because every other reader of light is perception, which genuinely does
want the instant.

`Modality.peakSignalAt` is the seam: it defaults to `signalAt` (right
for every modality whose field has no day in it) and vision overrides
it, swapping `CelestialApi.skyFactorNow()` for `skyFactorDailyPeak()`.
⭐ Only the **sky leg** moves — a lamp reads the same either way,
because a lamp does not have a day.

⚠ **The generalizable shape, and it is not about light.** Whenever a
constant becomes a curve, every reader that was written against the
constant is now answering a *different question than it asks* — and it
does so silently, because the number is still a plausible number. When
you make something time-varying, the work is not finished at the
producer: go and look at who reads it, and make each one say whether it
wants **now** or **typically**.

⚠⚠ And when you add a "peak", make sure nothing can exceed it. The
first cut scanned the day on a fixed grid, straddled solar noon and
under-reported by 0.2% — so `signalAt` at midday came out *above*
`peakSignalAt`. A peak a reading can exceed is not a peak; the fix is a
refinement pass across the winning sample's neighbors, and the unit
test that compares the two is what has to exist.
