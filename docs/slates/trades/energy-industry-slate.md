# Energy industry slate — one model for every source, carrier and consumer in the game

> **Maturity:** designed · 2026-12-02
>
> ✅ **E1–E5 SHIPPED** (power-utility build, MR !773, 2026-12-03) → [energy.md](../../subsystems/energy.md):
> sources over a kernel `PowerSource` protocol, load and shedding, billing across a pen, the intertie,
> several sources per feeder. **Left:** E6–E9 (fuel sources, the dynamo, gas, vehicle fuel).
>
> **Status: DESIGNED (the model and the order)** — held 2026-11-29 with the owner, out of the Eternal City
> design ([eternal-city-slate](../world/eternal-city-slate.md) § 5), when importing power turned out not
> to exist. The owner: *"I thought most of this was either done or mostly done but there's pretty big
> gaps here still … We need to figure out the energy industry for the entire game and this needs to be
> solved before people start building content and we grant parcels."* Rulings on the model, the order,
> the cleanup and this slate — *"yeah let's get all this down so we can come up with a build plan."*
> **Left:** **before parcels** — E1 the generator protocol the grid reads · E2 load against capacity and
> shedding · E3 metered kWh and the bill · E4 import interties · E5 several sources on a feeder;
> **after** — E6 fuels as a supply chain · E7 heat engines and the dynamo · E8 gas · E9 vehicle fuel ·
> the § 6 cleanup
> **Size:** E1–E5 one build (the power utility), ahead of Eternal City; E6–E9 a build each

This is the **umbrella**: the model and the order. The detail of each part stays in its own slate (§ 5).

## 0. Why this exists

A parcel's author needs three answers before building on it: *what am I connected to, what can I build to
make my own, and what will it cost me?* Today the game can give the first (a feeder, a power posture)
and neither of the others. Granting parcels before E1–E5 would have authors building on a model that
then changes under them.

## 1. What ships (survey, 2026-11-29)

**More than it looks:**
- **The dam computes real watts** — `ControlStructure.generationW = ρ·g·h·Q·η` (the Wharfside aqueduct
  house, head 60 m, η 0.85), read by `analyze power` ([watershed.md](../../subsystems/watershed.md)).
- **Mills run off the river directly** — the gristmill and sawmill find the wheel beside them, and
  throughput follows the season's flow.
- **A heat engine ships** — the steamer *Ostrander* (`platform/idea/Steamer.ts`) burns billets from a
  deck bunker by the kilometre and loses way when it is empty (no thermal model, no shaft output).
- **One "this does work" shape in the kernel** — `Powered` (`isPowered`, `availablePowerW`,
  `poweredTrajectory`), spoken by the grid, mills, pumps and coolers.
- **The grid** ([energy.md](../../subsystems/energy.md)) — feeder rows compiled to a reachability set, cuts
  and the outage log, `LineAccess` poles that storms fault, **a power posture on every premises**
  (`off-grid · domestic · commercial · industrial`, with `lint:power-posture`) whose band sets a **watt
  ceiling** a premises can overdraw (the Wharfside intake pump asks 98 kW of a 60 kW band), and
  `analyze grid` with the derived epoch.
- **Consumers** — electric lights, the `ColdStore` and `ColdRoom`, the electric pump, the charger; fire's
  hearth, stove, lamp, oven and kiln; mana lamps and TPA terminals.
- **Storage** — `BatteryMixin` in Wh, charged off the grid.
- **Street lighting** — lamp oil from a `FuelStore` with a civic bill, junior streets dark first; or the
  grid.
- **Fuels as materials**, each with its heat of combustion — coal, peat, charcoal, coke, coal tar, coal
  gas, cordwood, lamp oil, crude, naphtha, gasoline, paraffin, lubricating oil; coal is diggable at
  Quarry Hill; drilling ships brine, firedamp and crude; the retort and gasometer ship.
- **Mana** — `ManaPowered` (a cell, a main, a caster's contact); arcane science's one-way coupling (1 τ
  buys 1 kJ; delivered as electricity at η 0.40).

**Less than it looks:**
- ⚠ **The grid never reads a source's watts** — `GridCatalogue` reads only the authored `generates` flag
  (*"that is the whole model"*). A source has no output and no capacity as far as the grid knows.
- **A feeder has exactly one source**; no voltage, no line loss, no dispatch.
- **Nothing bills for power**; grid street lighting costs nothing; chargers bill nobody.
- **The oil works clones its casks** — no crude is refined into them.
- **Nobody sells coal, charcoal or peat**; no colliery, no coal merchant.
- **Gasoline has no buyer** — no engine model for vehicles.
- **No wind or solar generation**, though both fields ship (weather's wind, time's insolation,
  construction's sky exposure).

## 2. ⭐⭐⭐ The model **[DECIDED]**

Machines-slate already decided *every mover implements `Powered`*; power-utility-slate § *Power is a good*
decided power is a metered good. Together they are one model for the whole industry:

| layer | what it is | examples |
|---|---|---|
| **sources** | anything that does work, with an **output in watts derived from physics** | muscle, a draft animal, a waterwheel, a dam, a windmill, sun on a panel, a steam engine, a fuel power house, a mana converter, an import intertie |
| **carriers** | how the work reaches where it is used | a shaft or belt within a place · the grid · a gas main · fuel as goods you haul · a mana line |
| **consumers** | anything that draws watts while it runs | a lamp, a fridge, a pump, a millstone, a stove, a TV, a vehicle |
| **the industry** | who makes, moves and sells it, and who pays | the utility and its bill, the colliery and coal merchant, the oil works, the gasworks, the regulator |

**How each source's output derives** (E1) — never typed:

| source | output | from |
|---|---|---|
| hydro | head × flow × η | watershed's flow; the structure's head (ships) |
| wind | ∝ wind speed³ × swept area × η (with a cut-in and a cut-out) | weather's wind field |
| solar | insolation × area × η | time's sun, construction's sky exposure |
| fuel | fuel burned per hour × heat of combustion × η (Carnot-bounded for a heat engine) | fire and fuel materials; a fuel store |
| mana | the node's rate × 0.40 | arcane science; the lounge's spring |
| muscle / draft | a body's sustained watts | exertion |
| import | the contracted capacity | an intertie row — the one source that is not physics |

So a calm night stops the wind farm, a dry season lowers the dam, and a coal plant needs its coal hauled —
each becomes demand for something real.

## 3. ⭐⭐ The order **[DECIDED]**

**Before parcels are granted — one build, the power utility, ahead of Eternal City:**

- **E1 · The generator protocol** — every source reports its output in watts from shipped physics, and
  **the grid reads it**. Hydro already computes it; wind and solar become rows. The biggest gap, and every
  other layer depends on it.
- **E2 · Load against capacity per feeder** — computing *overdrawn* (the energy settings file already
  describes it; the code defers it), with shedding by a posted priority order (by default comfort first;
  never safety loads, never TPA terminals).
- **E3 · Metered kWh and the bill** — under Law 2 (use only, no standing charge, payable without
  attendance, non-payment's ceiling credit and comfort), **in this build** — settling delivery-slate's
  assignment of billing to the property build.
- **E4 · Import interties** — a contracted capacity and a posted price per kWh; Eternal City's supply and
  every author's backstop.
- **E5 · Several sources on a feeder** — so a parcel's own windmill or generator can feed the grid it is
  connected to, and a grid can mix a dam with an intertie.

**After — a build each, on the same model:**

- **E6 · Fuels as a real supply chain** — the oil works refines crude instead of cloning casks; a colliery
  and a coal merchant; charcoal and peat sold.
- **E7 · Heat engines and the dynamo** — steam-engine-slate's Carnot-bounded rungs, reconciled with the
  shipped *Ostrander*; shaft work coupled to a machine; a dynamo coupling an engine to the grid.
- **E8 · Gas** — the second commodity on the same carrier model (cooking-slate's gas kitchen; the gas
  main).
- **E9 · Vehicle fuel** — an engine model for vehicles, finally a buyer for gasoline.

## 4. Lens pass

1. **Pedagogy** — dominant. Power versus energy (kW against kWh — the meter teaches it); peak against base
   load and why a grid sheds; every source's output a real formula (head × flow, v³, insolation, Carnot);
   ⭐ a grid is a **natural monopoly**, so its tariff is the **cost of service** — derivable.
2. **Expression** — every source, carrier and consumer is a row; a second city's grid is rows; a parcel
   author builds a windmill and plugs into the same model. Constant: the physics. Variable: what an author
   builds and where.
3. **3a Immersion** — shedding dims real lights, a blackout is real darkness, a fridge really warms, a calm
   night really stops the mill. **3b Participation** — the lineman, the meter reader, the dispatcher, the
   electrician, the collier, the coal merchant, the regulator; the polity may municipalize, franchise, set
   a lifeline rate.
4. **Values** — who loses power first in a shortage (a moral order — the lounge decided its own); whether
   non-payment cuts you off (capped by Law 2).
5. **Continuity** — the epoch ladder **is** the source column (content-declaration-slate § 3.0: an epoch is
   its prime mover — Muscle, Draft, Wheel, Engine, Electric, Signal, Future); lamp oil and the grid answer
   the same commands; an off-grid premises answers them from its own source.
6. **Economy** — produces watts and kWh; consumes fuel, flow, wind, sun, mana or an import; users pay per
   kWh; the demand was there first — every powered appliance.
7. **Governance** — a utility judges a person when it prices or cuts them off: criterion metered use at a
   tariff posted equally per class; appeal a regulator or a committee; tier — tariff structure the
   polity's (C), Law 2 entrenched.

## 5. The parts and their slates

| part | detail lives in |
|---|---|
| the utility, billing, ownership, Law 2, interties | [power-utility-slate](./power-utility-slate.md) |
| the meter as boundary, streets, service | [grid-slate](./grid-slate.md) |
| distribution as edge attributes, easements | [delivery-slate](./delivery-slate.md) |
| movers, the drive, shaft power, the windmill gap | [machines-slate](../engine/machines-slate.md) |
| heat engines | [steam-engine-slate](./steam-engine-slate.md) |
| pumping and the power ladder | [pump-slate](./pump-slate.md) |
| mana as a supply, nodes, refining | [mana-economy-design-pack](../engine/mana-economy-design-pack.md) |
| the fridge's kWh and the civic signal | [fridge-design-pack](./fridge-design-pack.md) |
| connecting (`plug`) and supply reporting | [supply-design-pack](./supply-design-pack.md) |
| the gas kitchen | [cooking-slate](./cooking-slate.md) Part 7 |
| fusion | [future-tech-slate](./future-tech-slate.md) § 2 |
| epochs as prime movers | [content-declaration-slate](../platform/content-declaration-slate.md) § 3.0 |

## 6. The cleanup **[DECIDED]**

Found by the survey; each fixed or recorded here:

1. ✅ **The lounge's *mana generator* is renamed a *mana converter*** — mana becomes electricity, and
   arcane science holds *there is no such thing as a mana generator* (nothing makes mana).
2. ✅ **Billing's home** — E3, this build; delivery-slate points here.
3. ✅ **grid-slate's status** said no feeder field exists — `feeder`, `powerBand`, `Feeder` and
   `GridCatalogue` ship; marked.
4. ✅ **power-utility-slate's header** listed shipped items as left (the street-lighting goods leg, hydro
   as content, the supply reference) — corrected.
5. **Two Terminus localities** (`university-avenue`, `counting-houses`) still name the general store as
   their street-lighting supplier while standing on grid nodes.
6. **energy.md** lists the retort as deferred; the retort ships — lamp oil *from* it is what is missing.
7. **The energy settings file** describes *overdrawn* as computed; it is not (E2).
8. **`ManaMain`'s docstring** says the fiction has no electricity; it now does.
9. **Three epoch vocabularies** — `Epoch.ts`'s five words, `analyze grid`'s three, the decided seven
   (content-declaration § 3.0 already tracks the sweep).
10. **Heart's Delight is called *gaslamp*** in grid-slate; it is oil-lit (gas-lit is reserved for real gas).
11. **electricity.md** promises the grid as Ohm's law scaled up; the shipped grid has no voltage or current
    — a deliberate abstraction now, to be said so.
12. **Where Terminus generates** — grid-slate puts it at the highland falls with transmission to the city;
    it ships at the Wharfside aqueduct house with no transmission leg; eternal-city-slate's *"when Terminus
    gets its dam"* means this.

## 7. Open

1. Whether voltage and line loss ever enter the grid, or stay a stated abstraction (11).
2. The shedding order's defaults beyond the lounge's.
3. Who owns each city's utility — power-utility-slate's office · corpo · co-op fork. ✅ For Market Street:
   **the Compact** (state-owned, the Prime Minister's office appointing —
   [eternal-city-slate](../world/eternal-city-slate.md) § 6k).
