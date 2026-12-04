# Power-utility slate — electricity as municipal infrastructure

> **Maturity:** designed · 2026-12-02
>
> ✅ **Metered billing, load and shedding SHIPPED** (MR !773, 2026-12-03) → [energy.md](../../subsystems/energy.md):
> the meter and its mirror (`power`, Terminus Power's app), demand response, the moving rate, arrears.
> **Left:** durable cuts, the lineman's work orders, the regulator, the ownership fork, interior circuits, outage
> propagation over exit edges, gas as the second conduit commodity, the kitchen as residential demand.
>
> **Status: PARTIAL** — local Ohm's-law physics shipped →
> [electricity.md](../../subsystems/electricity.md); the commodity-generic
> supply ladder shipped for WATER only (`Conduit` + `SupplyState`) →
> [watershed.md](../../subsystems/watershed.md)
> ⭐⭐⭐ **The umbrella is [energy-industry-slate](./energy-industry-slate.md)** (2026-11-29) — the one model
> (sources · carriers · consumers · the industry) and the order (E1–E5 before parcels, as this slate's
> build). ✅ Corrected there: the street-lighting goods leg (the `FuelStore`), hydro as content (the
> aqueduct house) and the supply reference (`GridPowered`) all SHIP — struck from Left below.
> **Left:** ⭐⭐ **power as a good, LEADING** (§ *Power is a good*, 2026-11-29 — import interties with
> capacity and a posted tariff, source capacity, load shedding, metered billing; first, for Eternal
> City) · outage propagation + directional
> network failure over exit edges · gas as the second conduit commodity ·
> the kitchen as residential demand case · use-metered billing (Law 2) ·
> the ownership fork (office vs corpo vs co-op) ·
> the lineman rotation
> **Size:** a build

**Captured 2026-07-28**, out of the demo-content requirements
session: authoring the crossing's lamppost raised "do we need to
model electricity as a utility?" — deferred deliberately, captured
here. This is greater-Terminus design (economy + governance), not a
content beat.

## Where the fiction already leans utility-ward

1. **The electrician's daily loop** (wishbook): "walk the row's
   fixtures, `analyze` for wear and wet, swap what's failing,
   invoice the parcels' owners" — that is utility maintenance work.
2. **The storm contract** (wishbook vignette 2 / video cohort cut):
   "re-energize the substation before the front" — a gig whose
   *point* is restoring supply. With no network, completing it
   changes nothing anywhere else; the stakes are narration, not
   state.

## The middle tier (the likely v1)

Not wires, not metering: a **supply reference**. An `Energized`
fixture may declare its source — a resolve-on-read identity ref
([ref-shapes.md](../../ref-shapes.md)) to a substation —
and the source's state gates its dependents:

- The substation goes down → Foundry Row's lamps go dark. The
  storm contract acquires real consequences.
- **Outages become events that mint honest work orders** — the
  weather → wetness → circuit chain already exists; an outage is
  its downstream, and the contract board its consumer
  ([contract.md](../../subsystems/contract.md)). The maintenance
  round formalizes from fiction into a standing gig.
- Fixtures without a declared source stay locally Energized —
  the current model remains the honest default; the ref is
  opt-in per fixture.

> **⭐ The physical layer above the ref (added 2026-07-31)** —
> [delivery-slate § Distribution](./delivery-slate.md) resolves how
> supply actually *reaches* a point: **coverage is legal, connection is
> physical.** The prefix claim stays the **franchise area**; the
> **distribution network is edge attributes on exits** (which exits
> carry which service), so connectivity derives from a walk — the same
> trick as freight's emergent road network, with **zero new topology**.
> The payoff for this slate: **the supply ref can only fail wholesale,
> but a network fails locally and directionally** — the line to
> Wharfside is cut and *only Wharfside* goes dark, which is what gives
> the storm contract's work orders **a place to be** and the linemen
> **somewhere to go.** Utilities follow the road because of
> **rights-of-way**, which makes the easement (and the **holdout
> problem**) a live political object.

> **⭐ The residential demand case (added 2026-09-02, from the
> [cooking slate](./cooking-slate.md) § Part 7)** — this slate is all
> *industrial* (substations, Foundry Row, the electrician's round), and
> it lacks the consumer that makes metering matter to a player. **The
> kitchen is it.** An electric range is the household's first utility
> dependency that *hurts* when it fails: an outage darkening a lamp is
> atmosphere, an outage meaning **no dinner** is a consequence. Two
> consequences for this build's requirements:
>
> 1. **Treat the kitchen as the canonical residential consumer** — the
>    demand case the storm contract's stakes are ultimately about.
> 2. ⭐ **Make the supply-reference tier commodity-generic (power ·
>    gas · water), not electricity-shaped.** Gas is the same shape one
>    commodity over, and the pipe already exists: the watershed's
>    `Conduit` ladder ("a sewer is the same object reversed") carries a
>    combustible as readily as water, so a gas main is a conduit and
>    the second utility costs nothing structurally. Water is already
>    the third (the kitchen archetype asks `bulkSource: water`;
>    `SupplyState` ships). A dry tap is a kitchen that stops working.
>
> The tech-ladder counterweight worth keeping: **the gas kitchen is
> helpless in an outage; the hearth needs no infrastructure** — a real
> tradeoff players feel during a storm, not a balance dial.

Open middle-tier questions: does the ref carry anything besides
on/off (a voltage the source sets? sag/brownout states?); does the
conduction walk ever traverse the ref (probably not — it's a
logical dependency, not a physical conductor); who may flip a
substation (access/governance gate).

## ⭐ Generation — DECIDED: Terminus runs on hydro

**(Recorded 2026-08-11. Decided in conversation earlier and never written
down; everything below and in the
[mana pack](../engine/mana-economy-design-pack.md) Part 5b leans on it.)**

> **Terminus generates its power from HYDRO, because it sits on the rivers.**

The geography already carries it — [terminus-city](../world/eternal-university-drafts-slate.md#2-terminus-the-city)
puts two rivers meeting at the **Confluence** at the north head, the combined
river running south between the banks, with **Wharfside** as the riverfront.
Generation is a site fact, not a policy choice: the city is where it is
*because* of the water.

⭐⭐ **And it is load-bearing beyond lighting.** Refining mana costs energy
(the [mana pack](../engine/mana-economy-design-pack.md)), so cheap hydro is what lets
**Terminus refine mana it does not produce** — raw material in from the
frontier, refined mana out. That is the aluminium relationship (smelters
locate at cheap hydro and import their ore), and it turns a lighting decision
into the city's industrial identity.

⚠ **Note what this does NOT settle:** who *owns* the generation, who is billed
and how. Those stay open below. Generation is geography; ownership is politics.

## The municipal layer (the real fork — owner's call)

Everything past the middle tier is polity + economy design:

- **Who owns supply?** A governance office (a municipal service
  under [governance.md](../../subsystems/governance.md)) · a corpo
  concession ([corpo.md](../../subsystems/corpo.md) — the
  everything-is-a-business rule leans here) · a cooperative (the
  polity north star leans *here*). Genuinely open; decides who
  employs the linemen and who answers for outages.
- **Billing/metering** — if power is paid for, the flows ride the
  conservation economy (CB the only faucet/sink —
  [banking.md](../../subsystems/banking.md)): rates are transfers
  between players/businesses/the polity, never a mint. Metered
  per-parcel service echoes the parcel registry
  ([parcel.md](../../subsystems/parcel.md) — service to titled
  property; the invoice-the-owners loop).

  > ⭐⭐⭐ **CONSTRAINED 2026-08-11 — the recurring-charge call.** This slate
  > predates the [stewardship doctrine](../../stewardship-doctrine.md) and
  > was never checked against **Law 2**. It is now, and billing is bounded
  > by three rules:
  >
  > 1. **Meter on USE, never on connection or ownership.** Per-unit
  >    consumption ✅. A fixed **standing/connection charge** ⛔ — that is
  >    *"rent on owned space"* with the serial numbers filed off. An
  >    **ad-valorem holding tax** ⛔.
  > 2. **Dischargeable without attendance** — capital or a standing order
  >    must be able to pay it. *"The bill is paid in engagement + capital,
  >    never in showing up."*
  > 3. **Non-payment's ceiling is credit and comfort, never the asset**
  >    ([credit-slate](../society/credit-slate.md)'s property floor). This is what
  >    makes 1–2 safe.
  >
  > The framing that makes this natural rather than a restriction:
  > **utilities are the compute meter's fictional twin.** A lit lamp burns
  > supply the way a running zone burns compute and a torch burns fuel —
  > so **an empty house draws nothing**, and Law 2's *"mere ownership and
  > absence cost nothing"* is satisfied by the physics, not by an
  > exemption. ⚠ The *"invoice-the-owners"* loop above must therefore
  > invoice **consumption**, not **frontage**.
- **Labor** — the utility as employer: positions, shifts, the
  maintenance rotation ([employment.md](../../subsystems/employment.md));
  the storm contract as the surge case over the standing round.
- **Generalization** — water is the obvious sibling (the fountain's
  "municipal refill", plumbing, the cistern); same supply-ref
  shape. Don't build twice; design once, instantiate per utility.

## Consumers waiting

- The storm-contract cohort video (the education video briefs' #6) — films
  today on local state; *lands* fully once the middle tier exists.
- The trades/electrician vertical's daily loop (wishbook).
- Foundry Row content, when the row builds out.

## Cross-references

- [subsystems/electricity.md](../../subsystems/electricity.md) —
  the local-physics core this extends
- [eternal-university-drafts § Terminus](../world/eternal-university-drafts-slate.md#2-terminus-the-city) — the
  municipality this belongs to
- [staging-leftovers § the wishbook](../platform/staging-leftovers-slate.md#42-the-ten-vignettes) — vignette 2 +
  the trades daily loop
- [requirements/demo-content-requirements.md](../../requirements/demo-content-requirements.md)
  — the lamppost decision that spawned this (unit 8)

---

## ⭐⭐ The first demand case is already running, and it has no goods leg

**Added by the envelope build's sweep (2026-09-25)** — the build that
shipped street lighting, so that this is a bill rather than a suggestion.

A `Locality` declares `_publicLighting { costPerStreetNight, supplier }`
and at each sunset `AddressApi.settleStreetLighting` does exactly one
thing: `BankingApi.appropriate(supplier, n × costPerStreetNight)` from
the realm treasury. ⚠⚠ **Money moves and nothing else does.** No oil is
consumed, no stock depletes, and **no lamp-oil good exists in the game**
— a lantern's `fuel` is an abstract `%` reserve with `theme: combustion`,
not a commodity.

What that means for this slate, in order:

1. **A lamp-oil good with a unit**, so a quantity can be consumed. ⭐ The
   name `fuelPerStreetNight` was deliberately **freed** for it: the money
   figure is `costPerStreetNight` now, because a field whose name says
   *fuel* and holds *zorkmid-minor* is the kind of thing a later build
   reads once and trusts.
2. **A producer that is not a retailer.** Terminus names its **general
   store**, which is honest fiction — it stocks the lantern *and* the
   torch, and a municipal lamp-oil contract with the local merchant is
   how small towns really did it — but it produces nothing. `trade-fuel`
   ships a collier and a clamp; extraction ships peat and coal; none of
   that chain sees a penny of this demand. ⚠ By
   [vocations.md](../../vocations.md)'s own test — *a vocation exists iff
   there is unmet demand* — that is demand being **absorbed instead of
   creating a market**, which is the one thing street lighting was well
   placed to do.
3. **Stock that depletes**, so a short *supply* goes dark the way a short
   *treasury* already does. The refusal path exists and is proven live
   (a fresh realm ships broke, so its streets ship dark); only the goods
   arm is missing.

⭐ **And the demand figure is already live and calibrated** —
`costPerStreetNight` × lit streets, nightly, against a treasury whose
shortfall already darkens streets **by seniority written in advance**. So
this build inherits a market to price rather than a number to invent.

⚠ Deliberately not half-built by the envelope build: a lamp-oil good with
one producer and no chain behind it is a worse fiction than an honest
placeholder, and the placeholder is labelled as one at
`PublicLightingFunding.supplier` and in
[civics.md](../../subsystems/civics.md).

⭐ **The end-to-end design that answers this bill, and its requirements + plan,
live in [grid-slate § Part 5](./grid-slate.md#part-5--the-end-to-end-design-2026-09-24-scoping-pass)**
+ `docs/requirements/energy-requirements.md` + `docs/plans/energy-plan.md` — the
seven-phase chain, the **A/B/C tiers** (A "the fridge comes online"; B the ONI
interior circuits; C the metered economy), contiguity, epoch by locality
(Terminus electric · Heart's Delight gaslamp · Hinkley off-grid), the placement
(`trade-fuel` stays a trade; energy mints `/system/energy`), and the **economic
proposal** (a locality treasury from use-based tax → a public-works **seat** → a
private supply **contract** replacing the general-store placeholder). The
**kitchen/fridge is Tier A's residential consumer**; **street lighting is the
first consumer**, migrating gaslight → electric when the grid lands.

## ⬅ From the fire build (2026-10)

Left as a line here rather than in a retired plan.

- **A `FuelStore` that burns a gas, and the gas main.** The fire build reserved the word (`gas-lit` names a supply that burns a gas, not a lamp that happens to glow) and made coal gas a real product; nothing yet pipes it.

## ⭐⭐⭐ Power is a good — imports, capacity, load and the bill (2026-11-29) **[DECIDED — the owner]**

Held in the Eternal City design ([eternal-city-slate](../world/eternal-city-slate.md)). Asked whether
the city could import power, the answer was **no**: a `Feeder` names a source whose `isGenerating()` is
an on/off flag (the one shipped source is the water pack's Wharfside `ControlStructure`), no source has
an output or a capacity, nothing bills. A stand-in substation was proposed and the owner called it a
dodge: *"we actually do want places to import power the same way they can import goods, that's just
good for content authors (as we're seeing now)."* Rulings — *"yes to all three"*:

1. **Power is a metered good**, on the goods model ([demand-slate](../society/demand-slate.md)):
   energy in kWh at a rate in kW · an appliance draws while it runs (a `ColdStore`'s capacity, a
   lamp's wattage), summed on the meter over game time, reconciled on read · **sources** with a
   capacity (a dam by head × flow, a fuel power house, the lounge's mana converter by node rate × 0.40)
   · **storage** (the aether-devices battery and charger) · **load above capacity sheds**, junior
   streets first — the shipped lamp-oil rule (`FuelStore` run dry) extended · **a meter and a bill**:
   the premises meter exists; a utility bills the kWh at its tariff and pays the generator or the
   import. Load is demand — the bar's *utility* line becomes real money.
2. ⭐ **Import interties** — the power twin of a goods import: a point where a line enters from beyond
   the map, with a **contracted capacity** (the ceiling) and a **posted price per kWh**. An author
   writes *this place imports power* as a row, with no code.
3. ⭐ **This build comes first**, so Eternal City launches on a real intertie (its blind alley); the
   intertie and capacity lead the build, metered billing and shedding with them.

⭐ **Ride the shipped convergence:** the commodity-generic supply ladder (`Conduit` + `SupplyState`)
shipped for **water only** ([watershed.md](../../subsystems/watershed.md)) — sources, storage, rights,
metered draws. Power rides it rather than growing a second model (lens 2). Who owns the utility stays
§ *The municipal layer*'s fork; Eternal City defaults to the city's own utility with no venue.

## ⭐⭐ Reuse ledger for the plan (the power-utility requirements, 2026-12-02)

Every concept the build needs, what already does it, and whether the build reuses or generalizes it. The
requirements are [power-utility-requirements](../../requirements/power-utility-requirements.md); every row
here is one the plan must account for.

| concept | what already does it | the build |
|---|---|---|
| a thing that does work | kernel `Powered` (`isPowered` · `availablePowerW` · `poweredTrajectory`), `PoweredMixin` | **reuse**: a consumer's draw sits beside it, not in a second shape |
| a source's output | `ControlStructure.generationW` (water), read only by `analyze power` and the mills; `WaterPowered` | **generalize** into the source protocol the grid reads; wind, sun, the converter and the intertie answer the same |
| on/off of a source | `isGenerating()` | **retire** in favor of output > 0, or keep it as a derived read; no second flag |
| the grid | `Feeder` (one `source`), `GridCatalogue` (reachability, cuts, trace, `poweredTrajectory`) | **generalize** `source` to a list; load, supply and shed state compiled beside reachability |
| overdrawn | the kernel `SupplyState` word `overdrawn` (unused for power); the energy settings comment | **reuse** the word; fix the comment (cleanup 7) |
| the premises meter | `ParcelApi.powerOf` → `{band, feeder, parcel}`; `powerBand` and `feeder` on `ParcelRecord` | **reuse**; `essential` joins them as a parcel claim |
| a premises' ceiling | posture band watts (`energy.band.*W`) | **reuse**, unchanged: a premises draws at most its posture |
| integrating a draw over game time | `GridCatalogue.poweredTrajectory`, `ClimateControl`'s envelope, battery Wh | **reuse** the reconcile-on-read pattern; no sweep |
| shedding by a posted order | street lighting's seniority quota (junior streets dark first) | **generalize**: one posted order over premises and streets |
| a recurring automatic payment | `Locality.settleStreetLighting` → `BankingApi.appropriate` (the only one) | **generalize** the nightly settle into the utility's daily bill |
| a business that bills | the employment `Business` Idea, `house book` | **reuse**: the utility is a Business row |
| a locality's treasury | `ensureVenueAccount`, the sales tax's `localTaxShare` | **reuse**: the locality pays its street-lighting kWh from it |
| debt on a person's record | credit's borrower ledger (credit.md) | **reuse**: arrears are read where credit reads standing |
| money to the rest of the world | the central bank as the only faucet and sink | **reuse**: the intertie's payment is a sink |
| an import | `StockLine` with no `from` (free clone), `importBackstop` (a posted price, nobody paid) | **genuinely new** for power: the first import with a money leg |
| a price list | `Tariff` (service price list, shared settlement with `Menu`) | **not reused**: a utility's rate is one posted number; the name stays clear |
| money's unit | `Currency.renderMinor` (a minor unit = a zorkmid) | **generalize**: minor = a hundredth; one sweep of authored amounts |
| a measurement shown to its subject | measurement.md's mirror (the Mara/Aletheia property); fridge-design-pack Part 4 | **reuse** the doctrine: the per-appliance breakdown is the holder's only |
| a holder's posted order | the street-lighting seniority quota; the lounge's TVs → lights → cooler (daves-bar-slate) | **generalize**: one posted order rule for a premises on the grid and one on its own source |
| automation of a home | player scripting (`def`/`do`, game-time coroutines) | **reuse**: no engine automation |
