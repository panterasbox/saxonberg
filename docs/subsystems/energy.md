# energy — the realm's power economy, end to end

The `/system/energy` pack: turning a source into power, moving it to where
people are, and letting a place consume it — with someone paying. It ships two
epochs at once, and the fiction it is about is that **the same civic service
(street lighting) burns lamp oil in a frontier town and draws grid power in the
city**, the visible sign of a place developing being which one it is.

See the seeding design in
[grid-slate § Part 5](../slates/trades/grid-slate.md) and
[power-utility-slate](../slates/trades/power-utility-slate.md).

## The two epochs

- **Combustion** — a town funds street lighting, buys real **lamp oil**
  (`trade-fuel`: a `bulk` material + an `oil-cask`/`lamp-oil-cask` good, made by
  an **oil works** outfit in the Terminus goods yards), and burns it a
  street-night at a time out of a **`FuelStore`**. A store run dry darkens the
  junior streets first, the way a short treasury already does.
- **Electric** — a public **grid**: generation (the shipped Wharfside
  hydro `ControlStructure`), a **feeder** network over the streets, and a
  **meter** at each premises. A place is powered because a line reaches it.

## The meter is the boundary

Consumption resolves to the **covering parcel**, never by walking the interior
(`ParcelApi.powerOf(path)` → `{ band, feeder, parcel }`, longest-prefix then
inherit). The kernel carries two citations on `ParcelRecord` (the `reach`
shape):

- **`feeder`** — the grid node that meters this ground (`terminus-main:avenue`),
  or `''` for ground no line reaches;
- **`powerBand`** — the electric posture (`off-grid · domestic · commercial ·
  industrial`, kernel `lib/parcel/PowerBand.ts`), or `null` to inherit.

Both are `TitleClaim` fields authored in `pack.yaml`, indexed by
`ParcelRegistry.byFeeder`. `off-grid` is a first-class declaration — a shack is
off the grid *on purpose* — and `lint:power-posture` catches a premises that
declares nothing (a build error) while a *wrong* declaration is a reviewer's
disagreement.

## The grid is a compiled reachability set

`Feeder` is a data Idea whose rows a city holds under its own extent
(`/world/terminus/idea/grid/terminus-main`): the catalogue finds them by
**branch, under any root** — every row through `/idea/grid/` whose class is
`Feeder`, the material library's rule. The grid's utilities sit on the same
branch, so the compile reads the grid's rows in one scan and keeps each by
class. A trunk names its `sources` (anything
composing the kernel's `PowerSourceMixin` — the aqueduct house is a water-pack
`HydroStation`; an `Intertie` imports power), an ordered chain of `nodes`
`{name, at, buried}` down the streets, and `branchesFrom` for a spur (which
names no sources). `GridCatalogue` (singleton Idea) compiles every feeder once
into:

- the **downstream set** per node (a cut's blast radius, spanning spurs);
- the **trace** chain up to the trunk's sources;
- the street→node map;
- the resolved sources (narrowed with `MixinApi.isPowerSource`) and a **cache
  of each one's `outputW`, rate and payee**, re-read on a game-hour tick and
  whenever a source's own setter changes what it can supply.

A node is **energized iff** its trunk's cached supply is above zero **and** no
cut lies on the path from the trunk to it — all sync, so a cut is felt the same
second (`supplyStateAt` answers `cut`, or `dry` at zero supply). The **cut is the one piece of state** (`sever`/`splice` on a
`LineAccess` pole write it). ⚠ Cuts are **in-memory/transient** today — a reboot
re-energizes the grid; durable cuts matter only to the Tier-deferred lineman
work-order economy. A consecutive node pair whose streets no exit joins is a
**compile problem** recorded (never a throw) and its downstream goes unreachable
— *a line may not leave the road*.

⚠ **The compile is lazy and must run post-install** — warming it from a
`onCreate` races the street hydration and caches a broken grid (found by the
drive). It runs on the first real read (the dusk settle, or `analyze grid`).

## The consumer, the light, the pole

- **`GridPoweredMixin`** (pack `lib/`) — composed only by things that DRAW
  (`ElectricLight`, the `ColdStore`/`ColdRoom`; never on `Thing`/
  `LightSource`/`BurnerMixin`). Resolves its premises' band + feeder once;
  `isPowered()` is sync. ⭐ **It implements the kernel `Powered` shape**
  (`isPowered` · `availablePowerW` · `poweredTrajectory`) by composing
  `PoweredMixin` (controllers-are-io D7a; the mills compose it too, and every
  reader narrows on `MixinApi.isPowered`), so
  `ClimateControlMixin` (kernel) drives off it without the kernel importing
  the pack. A host that is not Containable (a `ColdRoom` Location) is metered
  against ITSELF (`resolveRoomPath` returns its own path). ⭐ **A composer
  that moves re-resolves** (aether-devices D6): `onMoved` drops the cached
  band and feeder, so a charger bought at the store is powered by the dorm
  it is carried to.
- **`Charger`** (`src/thing/Charger.ts`, row `/system/energy/thing/charger`)
  — `GridPowered(Placing(Good))` with an `on` surface: a battery resting on
  it charges ([aether-devices.md](./aether-devices.md)). It supplies only
  while it sits in a place — carried, it answers 0 W and `look` says it is
  not plugged in. Nobody is billed for charging (metered billing is the
  deferred Tier C seam). Every Duncan Hall dorm room has one: the dorms
  parcel is `domestic` on `terminus-main:crossing` since this build.
- **`ElectricLight`** — `GridPowered(LightSource(Switchable(…)))`: emits only
  while on AND powered.
- **`ColdStore`** (`/system/energy/thing/ColdStore`) + **`ColdRoom`**
  (`/system/energy/place/ColdRoom`) — ⭐ the cold-storage build's active
  cooler, a Thing and a Location composing the one `ClimateControlMixin`
  (the Thing≡Location proof; see [thermal.md § The active twin](./thermal.md)).
  A fridge/freezer is a `ColdStore` row (it ships a colder freezer
  compartment via `props:`); a walk-in is a `ColdRoom` row. Both gate their
  cooling on `isPowered()` and warm when the feeder is cut.
- **The cut log** — `GridCatalogue` records each `sever`/`splice` with a
  game-time stamp (`cutSince` + a bounded `outages` ring) and publishes
  `poweredTrajectory(node, fromS, toS)`, a 0/1 trajectory an appliance's
  envelope integrates — so a cut mid-outage and a splice after it warm and
  re-cool the store correctly even if nobody watched. (Source generation is
  read as-now, not logged — the cut is the state a fridge cares about.)
- **`LineAccess`** — a pole/manhole on a node; affords `sever` and the kernel `splice` (it answers the `Spliceable` protocol since cordage D9 — one splice for a pole and a rope); an
  overhead one faults in a storm (`onStormExposure` → `energy.stormFaultRate`),
  a buried one is storm-safe. ⭐ **A `LineAccess` is SPARSE, not one-per-street**:
  it is the physical access point where a lineman actually works the line, so
  content props one only where that interaction is wanted. The line *reaching* a
  street is not an object — it is a parcel fact (`powerOf` → `feeder`, read by
  `analyze grid` in any room) plus an authored `line` room Detail (`look wires`).
  Terminus ships exactly two: an overhead **pole** at the avenue and a buried
  **manhole** on the Mayfield spur (the overhead/buried contrast); the other
  grid streets carry the line as a Detail and no object.
- **`analyze grid`** — a `Reading` channel: bare = the premises + the locality's
  **derived epoch** (electric if a feeder reaches it, oil-lit if it burns oil,
  off-grid if neither — no "tech level"); on a pole = the trace naming the first
  cut.

## The goods leg and who pays

A `Locality`'s `_publicLighting` names a `supply` — a `FuelStore` (oil-lit) or
the `GridCatalogue` (electric) — implementing the kernel's `StreetLightingSupply`
shape; the settle asks it `lightStreets` and lights exactly what it covers.
Terminus migrated from the general-store placeholder to the grid; Heart's Delight
is oil-lit, with a **parish government** (a treasury, a public-works department,
the Warden of the Ways) that buys oil from the oil works through the shipped
procurement loop. The sales tax splits a `banking.localTaxShare` to a sale's
covering locality so a town's budget fills from its own trade; `appropriate`
sources from a locality's own treasury when it has one.

## Deferred seams

- **Tier B — the interior** (circuits, breakers): the meter is the attach point
  (a premises-side `Energized` fixture held at potential iff `isPowered()`). →
  `electricity.md`, grid-slate Part 5.
- **Tier C — metered billing**: `availablePowerW` × time as a payment leg. →
  power-utility-slate.
- **Durable cuts + the lineman work-order market**, **gas as a second piped
  commodity**, **the retort** (crafted lamp oil), **overdrawn brownout**. →
  power-utility-slate / destructive-distillation-slate.
- **Polar-night civic lighting at the Locality's own dusk** (the climate
  build, 2026-10): the lamp schedule still arms at the DEFAULT latitude's
  dusk, so a far-north or far-south street lights on the realm's clock
  rather than its own sky. `PublicLighting` already reads the place's
  latitude for daylight; the schedule is the piece left.

## The pump build (2026-10-09) — the first mechanical consumer

`ElectricPump = GridPowered(Switchable(Pump))` is the energy pack's third
appliance, and `PoweredMixin`'s first consumer that does mechanical
work: the kernel pump narrows on `MixinApi.isPowered` and reads
`availablePowerW` / `poweredTrajectory`, so a prime mover is simply a
`PoweredMixin` composer. It
affords `switch` itself; turning it reconciles its packing's running wear
first. The Wharfside intake's pump asks ~98 kW of a 60 kW industrial band
and is left overdrawn on purpose — see [pump.md](./pump.md).
