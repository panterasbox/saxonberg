# Power utility — requirements

**Kind:** feature
**Leads from:** kernel. The first consumers are, in this build, **Terminus's grid** (the Wharfside dam, the
city's two feeders and the up-country intertie this build adds beside the dam) and, in the next build,
**Market Street** (born on an intertie) and **the lounge's cellar** (a mana converter and its own
shedding order).
**Scope estimate:** seven waves · 22 blocking-drive steps · packs: energy, water, arcana, terminus,
world-seed, platform, plus every pack that authors a price (the hundredth sweep) · ⚠ **a shared mechanism
changes**: money is stored in hundredths, so the plan carries a consumer census of every amount.

Power becomes a **good**: something a source makes in watts, a feeder carries, an appliance draws and a
meter counts in kilowatt-hours, and the utility bills it. Today the grid knows only whether its one
source is switched on. It doesn't know how much that source makes, how much anything draws, or what
anyone owes. The owner ruled this build comes first: power must be settled before parcels are granted,
because a parcel's author needs three answers. What am I connected to? What can I build to make my own?
What will it cost me? It is energy-industry **E1–E5**, plus the hundredth-of-a-zorkmid storage sweep,
which rides here because metered billing is the first thing that needs fractions.

⭐⭐ **It is where the game says something true about the smart home.** The owner: *"the reason your house
isn't already instrumented this way in real life is largely market and legal hurdles not because the tech
doesn't exist. so we can actually try to teach real lessons about smart energy use and conservation that
maybe we wish we could teach in real life but can't yet."* In the game the platform reads every appliance,
so three things real grids mostly can't do yet are possible here:
- **You see your own use, appliance by appliance.** The utility sees only your meter.
- **You decide what goes dark first.** Opt in, and the utility sheds those loads across the feeder, paying
  you for them, before it blacks out anyone.
- **The price tells the truth about scarcity**: cheap while the dam carries the load, dearer while the
  import tops it up.

The lesson is the one real grids are fighting over: the technology exists, and the questions are
**consent and incentive**.

⭐⭐ **And money follows the pen.** All power in this game comes from write access. Whoever authors
Terminus authors its dam, its lines and its buildings, so a bill from Terminus to Terminus moves money in
a circle and teaches nothing; forcing the author to fund it is micromanagement. A parcel granted to
someone else is another pen, with a real stake in what power costs. So:
- **Money is real wherever power crosses from one pen to another**: grid to a granted parcel, or the rest
  of the world to an intertie.
- **Within one pen the physics stays honest and the money is the author's choice**: the meter counts, the
  rate moves, shedding happens, but nothing posts unless the author asks for it.

Seeding slates:
- [energy-industry-slate](../slates/trades/energy-industry-slate.md): the model, the order, the cleanup.
- [power-utility-slate](../slates/trades/power-utility-slate.md): § *Power is a good*, § *The municipal
  layer*, and Law 2. **The reuse ledger is there.**
- [currency-slate](../slates/society/currency-slate.md) § *The hundredth*.
- [demand-slate](../slates/society/demand-slate.md) § 6b: build 1 of the order.
- [fridge-design-pack](../slates/trades/fridge-design-pack.md) Parts 4–5: the mirror's invariants, and the
  civic part this build leaves for later.
- [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) § 7p: the pen, scarce
  value, and the clone policy this build's faucet gap belongs to.

## What already exists

- **The grid** ([energy.md](../subsystems/energy.md)):
  - feeders down the streets, compiled once into a reachability set;
  - `sever` and `splice` at a pole or manhole, and storm faults on overhead lines;
  - a meter at every premises (its feeder node and its power posture: off-grid, domestic, commercial or
    industrial, the posture carrying a watt ceiling);
  - `analyze grid` (the premises, the derived epoch, the trace to the first cut).
  - Terminus has two feeders (the main line and the Mayfield spur) and one source.
  - ⚠ The feeder rows sit in the commons under a path no one holds the title to, so no one but a code
    author can edit a city's grid.
- **The source.** The Wharfside aqueduct house already computes real watts from head × flow × η, and
  `analyze power` reads them. But the grid reads only its on/off flag.
- **Consumers.** Electric lights, the fridge and freezer and the walk-in cooler, the electric intake pump
  and the charger all draw. ⚠ **None declares a draw.** Each is credited its premises' whole posture
  ceiling while it is powered.
- **Storage.** The battery, in Wh, charged off the grid; nobody is billed for charging.
- **Street lighting.**
  - The nightly settle lights streets junior-last from a supply (lamp oil in Heart's Delight, the grid in
    Terminus) and pays the supplier from the locality's treasury.
  - Grid lighting costs nothing.
  - Two Terminus localities still pay the general store for it.
- **Money.**
  - `pay`, `bank statement` (undated lines: amount, memo, running balance) and the sales tax's local share
    already exist.
  - The street-lighting appropriation is **the only recurring automatic payment** in the game.
  - There is no bill, no standing order and no arrears, and a zorkmid has no subunit.
- **Imports.** A shop's stock line imports at a price its own content authors (markets-slate: *the import
  price is the realm's content*), but nobody is paid. No import carries money.
- **The pen.**
  - Every content path is written by its title holder: Terminus's rows by its committee, `/system/energy`
    by the energy group, which the Prime Minister's office owns.
  - Settings dials are written by the code's shipper or by one of two seats (the Minister of Finance, the
    Central Bank Governor).
- **Scripting.** `def`/`do` run game-time scripts a player writes.
- **Disciplines.** No electricity discipline exists; `physics` is where `analyze grid` and `analyze power`
  sit.
- **Builds in flight.** None overlaps: place-rows, organism-sleep, hiring-mods and the soak fix touch no
  energy, parcel or billing ground. Hiring edits the `house` view, which this build only reads.

**Therefore what is genuinely new here is:**
- a source's output reaching the grid, and three new kinds of source (wind, sun, the mana converter) beside
  the dam;
- an appliance's rated draw;
- load against supply, and shedding when load is higher, by consent first;
- the kWh a premises draws, seen appliance by appliance by its holder;
- a rate that moves with the marginal source;
- the utility's daily bill across pens, with arrears and demand-response credits;
- the import intertie;
- several sources on one feeder, cheapest first;
- a premises on its own source;
- money in hundredths of a zorkmid;
- one verb, `power`, for your own meter.

## Goals

- Every source reports what it is making **in watts from its own physics**, and the grid uses that figure.
  - The dam: head × flow × η, so a dry season lowers it.
  - Wind: from the wind field, with a cut-in and a cut-out.
  - Sun: from insolation and sky exposure.
  - The mana converter: the mana it is fed × 0.40.
  - The intertie: its contracted capacity.
- Every appliance that draws has a **rated draw** in watts, and draws it only while it runs.
- A feeder knows its **load** (what is running) against its **supply** (what its sources make).
- Every premises on the grid, or on its own source, has a **meter that counts kWh** over game time. An
  empty premises counts nothing.
- ⭐ **The mirror.** A premises' holder sees its draw and its kWh **appliance by appliance**, now and over
  the day, with what each has cost. Nobody else sees the breakdown: the utility sees the meter total.
- ⭐ **Your own order.** A premises posts the appliances it would give up first.
- ⭐ **Demand response.** A premises that opts in lets the utility shed its posted loads.
  - When a feeder runs short, the utility sheds the posted loads of opted-in premises, first choices first
    across the whole feeder, before it drops any premises whole.
  - Each kWh shed this way is credited.
  - A premises that hasn't opted in is shed whole, in the utility's order, only when the posted loads
    aren't enough.
- ⭐ **A premises may run on its own source**, with no feeder. It sheds its own posted order when that
  source runs short. Same rule, no utility.
- ⭐ **Or keep it as a backup.** A premises on a feeder may also name its own source. It draws from the
  feeder normally, and when the utility sheds it or the line is cut, its own source carries it, shedding
  its own order if that source is short.
- ⭐ **No premises is immune.** The utility's order may name premises and place them anywhere, last
  included, but in a deep enough shortage everything on the feeder goes dark. A premises that must stay
  up keeps its own backup source.
- ⭐ **The moving rate.** By default the utility's rate is the **marginal source's rate plus the utility's
  margin**, so power costs more while a dearer source is supplying. A utility may post a flat rate
  instead, or make power free.
- ⭐ **Money follows the pen.**
  - Across a pen (a premises whose title holder isn't the utility's owner), the utility bills each day's
    kWh, each at the rate when drawn, from the holder's account, with nobody present.
  - Within one pen, nothing posts unless the utility's row says to bill its own premises.
- Unpaid bills become **arrears**. They are on the record a lender reads, first in line when the feeder
  sheds, and collected at the next midnight the account can cover them. Never a disconnection, never the
  asset.
- A **street's lights** are a load like any other, billed to the locality when the locality and the
  utility are different pens.
- An author writes **"this place imports power"** as a row: an intertie with a contracted capacity and an
  import price, as any import's price is the importer's content. What it pays **leaves the economy** to
  the central bank.
- A feeder may have **several sources**, and they supply cheapest first. A source in another pen is paid
  its rate for what it supplied.
- A **city's feeder rows sit under that city's own extent**, so whoever authors the city holds its grid's
  pen.
- Money is **stored in hundredths**: posted and typed amounts stay whole zorkmids, computed amounts are
  exact to the hundredth, and a line shows a fraction only when it has one.

## Non-goals

- **Fuel as a supply chain** (the colliery, the coal merchant, the oil works refining crude) → E6,
  energy-industry-slate.
- **Heat engines, the dynamo and a fuel power house as a source** → E7, steam-engine-slate.
- **Gas on a main** → E8, cooking-slate Part 7.
- **Vehicle fuel** → E9.
- **Market Street's intertie and feeder, and the lounge's mana converter row and its posted order** →
  build 2 of demand-slate § 6b, *Market Street and the cellar*. This build ships every rule they use.
- ⚠ **Generating capacity as a value faucet** → separation-of-powers-slate § 7p, *the clone policy*
  (open items 30–31). An author with a pen can write a source, just as they can clone a commodity; what
  bounds either (an allowance, or a source that must be built from real goods) is the same unbuilt
  bureaucracy, at every level from a granted parcel up to the Compact. This build doesn't widen the hole,
  and makes every source legible for when it closes.
- **Which office polices import prices** for every commodity (silk, wheat, power) → the same unbuilt
  bureaucracy. Until then a power import's price is the importer's content, as a goods import's is.
- **What a grant may require of its parcel** (a covenant that it buy from the city's grid) → the
  separation-of-powers and parcel design. Leaving the grid for your own honestly built source is
  legitimate.
- **The Compact's dials over a utility** (a rate ceiling for other pens' premises, a lifeline rate,
  premises a utility must place last) → future polity-tier dials, named as a seam, none built.
- **Real smart-meter and smart-plug readings feeding the game** → mirror-slate, under fridge-design-pack
  Part 4's invariants:
  - readings pre-derived on the player's own hardware;
  - absence costs nothing;
  - recognition, never advantage.
- **Civic standing for a feeder's shared savings** (*"the block cut its evening peak 12%"*, aggregate and
  positive-only, never ranking neighbors) → fridge-design-pack Part 5, which needs its own careful pass
  first.
- **A home that automates itself** (*run the dishwasher when power is cheap*) → nowhere new: it is the
  player's job, written as a script with `def`.
- **Any score**: an efficiency grade, a leaderboard, standing for using less → nowhere, deliberately.
  Lens 4: stakes, not a score.
- **Amounts below a hundredth, and typing a fraction** → nowhere, deliberately. The design stops at 0.01,
  and a person types and posts whole zorkmids.
- **Voltage, current and line loss on the grid** → nowhere, deliberately. It stays a stated abstraction
  (cleanup 11), and electricity.md is corrected to say so.
- **Durable cuts and the lineman's work orders** → power-utility-slate § *Left*.
- **The circuits inside a premises (breakers, Tier B)** → grid-slate Part 5.
- **The ownership fork** (an office, a corpo concession or a co-op) → power-utility-slate § *The municipal
  layer*. This build ships the municipal default: Terminus's utility belongs to its city.
- **Naming the hundredth** → nowhere, deliberately. The community names it (currency-slate).

## Placement

- **The energy system (`/system/energy`) owns**:
  - the source protocol, load, shedding and demand response;
  - the meter and the mirror;
  - the moving rate, the bill, the intertie, the utility's rules;
  - the `power` verb.
- Sources live where their physics already lives:
  - the dam in the water pack;
  - the mana converter in arcana;
  - wind and sun in energy, since nothing else owns them.
- **Money's subunit is the kernel's**: currency and its rendering.
- **A city's grid is its own content**: Terminus's feeders, intertie, utility and appliance draws go under
  `/world/terminus/` (the terminus pack), out of the commons.
- ⭐ **A second city needs no code**: its feeder rows, a source or intertie row, a utility row and its
  premises' postures, all under its own extent.

## Collisions

- **The Wharfside aqueduct house:** now one of two sources on the main feeder. It and the utility are both
  Terminus's, so no money moves between them by default.
- **The Terminus goods yards:** the up-country line comes in here (industrial, on the main feeder's `bank`
  node). ⚠ This is placeholder content. The intertie is one fixture, and it is generic.
- **Terminus's feeder rows** move out of the commons into Terminus's own extent.
- **The Wharfside intake pump** (asks ~98 kW of a 60 kW posture, overdrawn on purpose): it draws its
  posture's ceiling. Its premises can't take more than its posture whatever the feeder makes, and the
  posture rule is unchanged.
- **The infirmary:** no longer special in code. Terminus Power's order names it last, and in a deep enough
  shortage it goes dark like everything else. Its blood fridge and freezer box get their draws.
- **The general store:** the drive's premises. It already has the walk-in cold room and sells chargers. It
  gains generic electric shop lights and one charger plugged in at the counter, so it has three loads to
  order. ⚠ Placeholder content; the additions are generic.
- **Duncan Hall's dorms and Seznick House:** held today by their own groups (`duncan-hall`,
  `mayfield-holdings`), which hold no accounts, so the pen rule would bill them with nothing to pay from.
  *The owner: re-hold them under Terminus.* Both titles move to `group: terminus`, making them one pen with
  the grid; they post nothing. Students pay nothing and see no mirror. The meter is the boundary.
- **Street lighting:** Terminus's lights draw on the feeder at dusk. The locality and the utility are both
  Terminus's, so by default no money moves, as today. ⚠ University Avenue and the Counting Houses still
  pay the general store (cleanup 5); they move to the grid with the rest.
- **Every Terminus premises is held by the city**, so by default nothing in Terminus bills. That is the pen
  rule working. The drive grants a premises to a player to show a real bill.
- **Every authored price** (menus, fares, wages, shop prices, the 20z Arrival Note): stored × 100, read
  unchanged.
- **`power` as a word:** no shipped verb, category or alias uses it. `analyze power` is a reading channel
  (a subject of `analyze`), not a verb, and keeps its meaning: what a source or a mill is making.

## The surface

### The command sheet

**One new verb, `power`** (category `energy`), for the meter of a premises you hold. ⭐ *Owner ruling
2026-12-03: "app, works from anywhere, free from the Exchange."* `power` comes with **Terminus Power's
app**, published by Terminus Power, free on the Exchange (`apps install terminus-power`); without it,
`power` gets the platform's answer for an app's verb you don't run. It works **from anywhere**: the meter
is the parcel, not an appliance. It reads the premises you stand in if you hold it; otherwise the one
premises on a meter you hold; if you hold several, `--at <premises>` (every form) says which, by a word of
its name. Every verb, subcommand and option the build adds or changes:

| command | what it does |
|---|---|
| `power` | Your premises' meter: the rate now, draw now, kWh today and its cost, **each appliance's** draw and kWh and cost, your posted order, whether you're enrolled, any arrears. On a premises with its own source, the source in place of the feeder. |
| `power order` | Lists your posted order. |
| `power order <appliance> <position>` | Puts an appliance at that place in your order (1 = first to go). `power order <appliance> off` takes it out, so it is never shed alone. |
| `power enroll` | Opts this premises into the utility's demand response: it may shed your posted loads when the feeder is short, and credits each kWh. |
| `power withdraw` | Opts out. From then on the premises is shed whole, in the utility's order, if it is shed at all. |
| `power … --at <premises>` | Every form: which of your premises, by a word of its name, when you hold more than one meter (owner ruling 2026-12-03). |
| `apps install terminus-power` | **Unchanged verb; a new listing:** Terminus Power's app, free, which gives you `power`. |
| `analyze grid` (bare) | **Changed:** adds the feeder's load against supply, the rate now, and whether this premises is shed or partly shed. |
| `analyze grid` (on a pole or manhole) | **Changed:** adds each source on the trace, what it is making, and its rate. |
| `analyze power` (on a source) | **Changed:** every source kind answers it: the dam (unchanged), wind, sun, the converter, and the intertie (contracted capacity, carrying now, import price). |
| `bank statement` | **Changed:** across a pen, one power-bill line per premises per day, and one demand-response credit line when there is a credit; amounts may show hundredths. |

The command doctrine:
- **One view, one word:** `power` only.
- **Verb, subcommand, target**, never nested.
- **Opting in is an option the holder takes**, never imposed; nothing enrolls a premises by default.
- `help power` predicts it all.

The utility's takings, import costs and credits paid show on `house book` for whoever runs the utility
(unchanged verb).

### The transcript

The general store, granted to a test player, by day, with the dam carrying the load:

```
> power
The general store · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh
Drawing 1.73 kW now; 14.6 kWh today, 2.19 zorkmids.
  the cold room            1.5 kW   12.8 kWh   1.92
  the shop lights          180 W     1.6 kWh   0.24
  the charger               10 W     0.2 kWh   0.03
No posted order.  Not enrolled in Terminus Power's demand response.
```

The figures are illustrative. The cold room draws what its compressor is doing, not a fixed figure.

Someone who doesn't hold it (and holds no meter of their own):

```
> power
This isn't your meter.
```

Outside any premises on a meter, holding none:

```
> power
There's no meter here.
```

The holder, out in the street, reads the same meter; holding two, they are asked which (⚠ build-proposed
wordings, for the owner's ruling):

```
> power
You hold more than one meter: the general store · the cottage. Say which with --at.
> power --at store
The general store · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh
…
> power --at mill
You hold no meter called "mill".
```

Without the app (the platform's own line for an app's verb):

```
> power
Terminus Power isn't on your line — `apps install terminus-power` puts it there.
> apps install terminus-power
You install Terminus Power — free.
```

Posting an order and opting in:

```
> power order lights 1
The shop lights are first in your order.
> power order charger 2
The charger is second in your order: 1 the shop lights · 2 the charger.
> power order freezer 1
There's no appliance here called "freezer".
> power order cold-room off
The cold room is out of your order; the utility won't shed it alone.
> power enroll
The general store is enrolled in Terminus Power's demand response. When the feeder runs short, it may
switch off your posted loads, first choices first, and credits each kWh at the rate then in force.
> power enroll
The general store is already enrolled.
> power withdraw
The general store has left Terminus Power's demand response. If the feeder is short, it is shed whole,
in Terminus Power's order.
```

More refusals:

```
> power order lights 9
There are only 2 places in your order; put the shop lights at 1 to 3.
> power order lights first
Give a place as a number, or "off".
> power enroll
The cellar isn't served by a utility; it runs on its own source.
```

A premises on its own source:

```
> power
The cellar · on its own source: the mana converter, making 380 W of the 400 W it can
Drawing 310 W now; 2.1 kWh today.
  ...
```

A premises with a backup, while its feeder is cut:

```
> power
The infirmary · terminus-main:avenue · the line is cut; running on its backup: the generator, making
2 kW of the 2 kW it can
```

The general store shed whole:

```
> power
The general store · shed by Terminus Power: the feeder is short. Drawing nothing.
```

A city-held premises (one pen with the grid): the meter, and the cost of what was drawn, marked not
billed:

```
> power
The infirmary · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh (not billed:
one pen with Terminus Power)
Drawing 410 W now; 6.0 kWh today, worth 0.90 zorkmids.
```

Under a utility that makes power free, there is no cost column and the header says `power here is free`.

The line itself, at the avenue pole:

```
> analyze grid pole
The line runs clear back to its sources:
  the aqueduct house, making 180 kW (it supplies first, at 0.03 zorkmids a kWh);
  the up-country intertie, contracted for 250 kW and carrying none (0.08 zorkmids a kWh).
The rate now is 0.15.
the line: bank → square → avenue → crossing
```

Every source answers `analyze power`:

```
> analyze power intertie
The up-country intertie: contracted for 250 kW, carrying 0 kW now.
Power through it is bought at 0.08 zorkmids a kWh, and the money leaves the realm.
> analyze power windmill
The windmill: wind at 7 m/s here, making 3.1 kW of the 10 kW it can.
> analyze power panels
The panels: the sun at 40° and clear sky, making 1.4 kW of the 4 kW they can.
> analyze power converter
The mana converter: fed 3.4 kτ an hour, making 380 W of the 400 W it can.
```

At night and in a calm:

```
> analyze power panels
The panels: no sun, making nothing.
> analyze power windmill
The windmill: the air is still here, making nothing.
```

A dry week (the dam making 30 kW against 41 kW of load). The intertie is now the marginal source, so the
rate rises:

```
> analyze grid
This is an electric locality.
The general store is a commercial premises on terminus-main:avenue, and the line is live.
The feeder is carrying 41 kW: 30 from the aqueduct house, 11 from the up-country intertie.
The rate now is 0.20, while the intertie is supplying.
```

Short by a little (the intertie limited to 10 kW, so 40 kW against 41 kW asked), in the enrolled store:

```
The shop lights go out.
> power
The general store · the rate now is 0.20 · the feeder is short, and your posted loads are being shed:
  the shop lights          off (shed by Terminus Power)
  ...
```

Short by a lot (the intertie limited to 5 kW): posted loads across the feeder go first, then premises not
enrolled, whole, in the utility's order. In an unenrolled shop:

```
The lights go out.
> look
It is dark here.
> analyze grid
... This premises is shed: the feeder is carrying 35 kW against 41 kW asked of it.
It comes back when supply returns.
```

When supply returns: `The lights come back on.` / `The shop lights come back on.`

In an enrolled premises with some loads shed, bare `analyze grid` ends: `This premises is partly shed:
Terminus Power has switched off its posted loads while the feeder is short.`

The next morning, the store's holder (the statement's shipped layout):

```
> bank statement
Statement:
  -2.06 zorkmids  Terminus Power: 12.4 kWh at the general store  (balance 117.94 zorkmids)
  +0.06 zorkmids  Terminus Power: demand response, 0.3 kWh shed at the general store  (balance 118.00 zorkmids)
  ...
```

When the account can't cover it, nothing posts to the statement. `power` says so:

```
> power
... You owe Terminus Power 2.06 zorkmids. It is collected at the next midnight your account can cover it;
until then the general store is shed first when the feeder is short.
```

After the arrears clear: `-2.06 zorkmids  Terminus Power: arrears paid for the general store`.

The utility's operator sees its side on `house book`:
- `+2.06  power: 12.4 kWh at the general store`;
- `-0.06  power: demand response, 0.3 kWh shed at the general store`;
- `-0.88  power: 11.0 kWh imported through the up-country intertie`;
- `-0.30  power: 10.0 kWh from <source>` (a source in another pen);
- `+0.24  power: street lighting, 1.6 kWh, <locality>` (a locality in another pen).

Arrears owed to it are listed under the book's receivables as `arrears: the general store, 2.06`.

A city-held premises (the utility's own pen): `power` shows the same meter and mirror; no line ever posts.

An empty premises (nothing running all day): no bill line.

Money that has no fraction is unchanged: `3 zorkmids`, `20 zorkmids`.

### What others see

- When an appliance is shed, everyone in that premises sees it: `The shop lights go out.`, and `The shop
  lights come back on.` when it returns.
- When a whole premises is shed: `The lights go out.`, and `The lights come back on.`
- A shed street goes dark at dusk the way a street the treasury can't fund already does.
- No one outside a premises sees its breakdown, its order or whether it is enrolled. Nothing is broadcast
  beyond the premises.

### Names

| name | where a player or author reads it |
|---|---|
| **`power`** | the verb for your own meter, from anywhere |
| **Terminus Power** (the app) | the app that gives `power`, published by Terminus Power, free on the Exchange; its store word is `terminus-power` |
| **`--at`** | which of your premises `power` reads, when you hold more than one meter |
| **order** | a premises' posted list of what goes first; also the utility's posted order of premises |
| **demand response** | the utility's opt-in scheme. It is the real term, so the game teaches it. **enroll** / **withdraw** to join and leave |
| **intertie** | the import fixture and its row: *the up-country intertie* |
| **import price** | what an intertie's power costs, and the money leaves the realm |
| **rate** | the price per kWh, of a utility or a source. ⚠ Not "tariff", which is the shipped service price list |
| **margin** | what a utility adds to its marginal source's rate |
| **draw** | an appliance's rated watts, and a premises' draw now |
| **load**, **supply** | what a feeder carries against what its sources make |
| **shed** | an appliance or a premises switched off for want of supply |
| **own source** | a premises fed by its own source, with no feeder |
| **arrears** | an unpaid bill |
| **Terminus Power** | Terminus's utility, a business of the city |
| **mana converter** | the arcane source (not "generator"; nothing makes mana) |

### Defaults and settings

- ⭐ **The moving rate is the default: the marginal source's rate + Terminus Power's margin of 0.12.**
  - The dam alone: 0.03 + 0.12 = **0.15 zorkmids a kWh**, the real retail price at about $1 a zorkmid.
  - With the intertie supplying: 0.08 + 0.12 = **0.20**.
  - A utility may post a flat rate, or make power free.
- **Within its own pen, a utility bills nothing** unless its row says to bill its own premises.
- **The intertie: 250 kW** (covers all of Terminus's load with the dam stopped) **at an import price of
  0.08**, about a real wholesale price, on its row.
- **Appliance draws** are real rated figures on each row:

  | appliance | draw |
  |---|---|
  | an electric light | 60 W |
  | the blood fridge, while its compressor runs | ~150 W |
  | the freezer box, while its compressor runs | ~100 W |
  | the general store's cold room, while it runs | up to 1.5 kW |
  | a charger, while charging | ~10 W |
  | the intake pump | up to its posture |
  | a street light | 100 W a street |

- **The mana converter** turns the mana it is fed into electricity at η 0.40. Its row states the mana it
  is fed; the lounge build sets the real figure from the spring.
- **A premises' order is empty and it is not enrolled** until its holder or author says otherwise.
- **Order and enrollment clear when the premises' title changes hands.** Consent is the holder's, so a new
  holder starts unenrolled.
- ⭐ **The shedding sequence when a feeder is short** (the utility's order is grain; a utility posts its
  own, and the polity may change it):
  1. **posted loads of enrolled premises**: every enrolled premises' first choice across the feeder, then
     every second choice, and so on;
  2. then whole premises, in the utility's order. The default:
     1. premises in arrears;
     2. commercial;
     3. domestic;
     4. street lights, junior streets first;
     5. industrial;
     6. any premises the utility names last (Terminus Power names the infirmary).

  Within a class, the premises drawing the most sheds first, so the fewest premises go dark. Nothing is
  immune. Restoration runs in reverse.
- **The demand-response credit**: each kWh shed is credited at the rate in force when it was shed.
- **The bill settles once a game day**, at midnight, for the day's kWh, each priced at the rate when drawn,
  rounded once to the hundredth.
- **Settings unchanged**: the posture ceilings and the storm fault rate.

### Costs and who may

- ⭐ **Money follows the pen.**
  - A premises pays only when its title holder isn't the utility's owner, or when the utility bills its
    own.
  - The payer is the premises' title holder, from their account, without attending.
- **When the account can't cover a bill**, the unpaid part becomes arrears, collected automatically at the
  next midnight it can be. ⚠ Never disconnection, and never anything taken (Law 2 rule 3; the owner chose
  *arrears + sheds first*).
- **What a premises pays for:** kWh only. No standing charge, connection fee or minimum (Law 2 rule 1).
- **Who may use `power`:** whoever the premises' title admits.
  - Who may read the breakdown is the same, and nobody else: the utility, the polity and visitors see only
    the meter total and the shed state.
  - ⚠ This is the measurement doctrine's mirror: the measurement is shown to the person it is about.
- **The utility pays a source in another pen** its rate for the kWh it supplied.
- **The intertie's money goes to the central bank and leaves the economy** (the owner: *central bank, a
  sink*), at the import price its row states.
- **Who writes what** (the pen):

  | what | whose pen |
  |---|---|
  | sources, the intertie, feeders, the utility (pricing, margin, order, billing its own) | the grid's author, under the city's extent |
  | a premises' posted order and enrollment | the premises' holder |
  | a premises' posture and its own source | the parcel's claim, as postures are today |
  | Law 2, the mirror's privacy, the rules themselves | entrenched; code |

### What happens on its own

- **Dispatch:** sources supply cheapest first; the next one takes up what the cheaper can't make. This is
  re-read whenever a source's output changes (river flow, wind, sun) or load changes (an appliance
  switched, dusk).
- **The rate moves** with dispatch: whenever the marginal source changes, the rate changes, and it is shown
  in `power` and `analyze grid`.
- **Shedding** runs the sequence above until load fits, and restores in reverse as supply returns. An
  appliance or premises is announced only inside it.
  - ⚠ A shed appliance is switched off by the utility, not by its holder; when restored it returns to
    whatever it was.
- **Metering:** a premises counts kWh per appliance while it draws. It is reconciled when read and at
  midnight, never by a sweep through empty premises.
- **The bill** settles at midnight for every premises across a pen that drew anything, with any credit
  beside it, and collects arrears the account can now cover.

### The author's surface

The rows an author writes. Field names are the plan's; these are the facts each row states:

| row | states |
|---|---|
| an **intertie** | its place, its contracted capacity, its import price |
| a **feeder** | its **sources** (a list, where today there is one) and its nodes, as now; under the city's extent |
| a **wind** or **sun source** | its swept area or panel area, its efficiency, its rated capacity (the "of the N kW it can"), its rate |
| a **mana converter** | the mana it is fed, its rated capacity, its rate |
| an **appliance** | its draw |
| a **utility** | its name, its pricing (moving with a margin · flat · free), whether it bills its own premises, its order (or the default) with any named premises, the feeders it serves |
| a **premises** | its posture, as now; optionally its own source (alone, or as a backup beside its feeder); optionally an authored order and whether it starts enrolled |

### The screen

None. `power`, the readings and the bank statement are text, and the existing cards show them unchanged.

## Surface decisions

### Money follows the pen
*The owner.* Power and money in this game both trace to write access. Whoever authors a city authors its
dam, its lines and its buildings, so billing itself is a circle that can never run a real deficit, and
forcing it to circulate is micromanagement. A granted parcel is another pen, with a real stake in the
price, and an import comes from outside every pen. So money is real across a pen, and inside one it is the
author's choice. Mechanically, the premises' title holder is compared with the utility's owner.

### One model, many philosophies
*The owner: moving, flat or free.* A municipal author can give power away, a market author can price it at
the margin, a co-op is a utility row. The platform holds where each lever lives, never which philosophy
fills it:
- the grid's author prices and orders;
- the holder chooses where to build, whether to enroll, what to give up, or to leave the grid for their
  own source;
- the Compact holds Law 2 and the mirror, and later its own dials.

### The import price is the importer's content, for now
*The owner: electricity is a commodity like silk or wheat; their faucets and sinks are constrained through
bureaucracy that doesn't exist yet.* Until then power follows goods: markets-slate made a good's import
price the realm's content, so an intertie's import price is on its row. The money still leaves to the
central bank (the owner's earlier ruling).

### Generating capacity is a faucet, and its bound is not this build's
An author can write a source as freely as they can clone a commodity, at every level up to the Compact.
Leaving the city's grid for your own source is legitimate exit; writing generation out of nothing is the
hole, and it is the same hole as cloning silk. It belongs to separation-of-powers § 7p's clone policy.
This build adds no new hole and makes every source legible.

### No premises is immune
*The owner: drop "essential".* A never-shed flag is an immunity switch, and soft limits rule those out.
Real hospitals get a place at the end of the queue and their own generators. Here the utility's order
names premises last, and a premises that must stay up keeps its own source.

### A city's grid is under the city's own pen
The feeder rows sat in an untitled corner of the commons, so no author could edit their own grid. They
move under the city's extent, beside its dam and its utility (the rule energy.md already claimed: *a realm
edits its own grid*).

### The mirror is yours; the utility sees your meter
The platform can read every appliance. Who may see that is a lens 7 call, and
[measurement.md](../measurement.md) already made it: *the feed hides the measurement; the mirror shows
you.* So the breakdown is shown to whoever the premises' title admits, and to no one else.

### Shed by consent first, whole premises last
I first drafted "a utility cannot reach inside your walls" as lens 1; the owner corrected it: that is the
real world's legal and market constraint, not physics. In the game the question is consent:
- an enrolled premises lets the utility switch off loads it chose itself, and is paid for them;
- an unenrolled premises is never reached into; it is shed whole, after every posted load across the
  feeder.

### The rate follows the marginal source, by default
*The owner: moving rate as the default.* Lens 1: the marginal source sets the price, as in a real wholesale
market, derivable from the posted rates. *Run it now or later* gets a real answer.

### A demand-response credit, at the rate then in force
What you gave up is worth what it would have cost you then, so the credit is derivable and never
negotiated.

### Unpaid bills: arrears, collected when they can be, and first to be shed
*The owner, choosing it over arrears-only and over disconnection.* Arrears clear themselves at the next
midnight the account can cover them, so there is nothing to type and nobody to visit.

### Within a class, the biggest draw sheds first
Lens 1: a utility sheds to cut the fewest customers. Nothing records when a premises was connected, so
"last connected first" had no datum.

### A premises may run on its own source
The owner's ruling that a parcel may make its own power, and the lounge's order, need it. The premises'
claim names its source beside its posture, and it sheds its own order when that source runs short.

### One verb, `power`, for your own meter, anywhere in your premises
Posting an order and opting in are acts, so they need a command. `analyze grid` is a reading of the line,
and stays one. The meter is the parcel, so the verb works in any room of it.

### A backup source, beside a feeder
*The owner.* A premises that must stay up through a shortage keeps its own source; it carries the premises
only while the utility sheds it or its line is cut.

### Duncan Hall and Seznick House are re-held under Terminus
*The owner.* Their own groups hold no accounts, and the pen rule would bill them. Both are placeholder
buildings authored by the same hand as the city, so their titles move to Terminus: one pen, no bill.

### A cost column for an unbilled premises
*The owner.* Within one pen, `power` still shows what the power is worth, marked not billed; that keeps
the lesson. Under a free utility the cost really is zero, so the column goes.

### Order and enrollment clear when the title changes hands
Consent belongs to a holder, not to a building.

### The bill settles daily, from the holder's account
Law 2 rule 2 calls for a bill paid without attendance. A daily settle is the street-lighting settle's
shape. The statement keeps its shipped layout, and arrears show in `power`, not as a statement line.

### Money stops at a hundredth, and people type whole zorkmids
Currency-slate § *The hundredth*. A bill is computed exactly and rounded once on its line.

### The rate is a "rate", not a "tariff"
`Tariff` already names the service price list (R6).

### Wind and sun ship now, with no content row
The energy-industry ruling put them in E1: an author must know before parcels are granted what they can
build to make their own. Their drive stages one each in the test world. The mana converter ships the same
way, and its first row is the lounge's, next build.

## Lens pass

1. **Pedagogy** (dominant).
   - Power against energy: kW on the feeder, kWh on the meter.
   - Base against peak load, and why a grid sheds.
   - Every source a real formula: ρgQhη, v³, insolation, the converter's 0.40.
   - Economic dispatch and the marginal price.
   - What each appliance actually costs to run, seen on your own meter.
   - Demand response: why many small cuts beat one blackout.
   - Why a hospital keeps a generator.
2. **Expression.**
   - Every source, carrier and consumer is a row; a second city is rows; "this place imports power" is one
     row.
   - A city's grid is its own author's to edit.
   - A player automates their home in a script.
   - **Constant:** the physics, Law 2, the mirror's privacy. **Variable:** what an author builds, where,
     whether and how it charges; what a holder posts and whether they enroll.
3. **3a Immersion and 3b participation.**
   - 3a: a shop's lights go out in a real shortage; a dry season shows in the rate and the import bill.
   - 3b: a granted parcel can leave the grid for its own source, which the city never planned. The polity
     can repost the margin, the order or the ownership.
   - **Gap:** no player job yet. The lineman, meter reader and dispatcher wait on later builds.
4. **Gamification and self-improvement** (⭐ the owner's emphasis).
   - The choices with no calculable answer:
     - what you give up first;
     - whether to sell your flexibility;
     - whether comfort is worth the peak rate;
     - whether to build your own source.
   - For the author: give power away, price it at the margin, or flat. For the polity: who goes dark
     first.
   - **Stakes, not a score**: the mirror measures and shows you; nothing grades you, ranks you or confers
     standing for using less.
   - **The divergence diagnostic:** what you do with an honest meter in the game, against what you do at
     home without one, is the lesson.
5. **Continuity.** The source column is the epoch ladder. Lamp oil and the grid still answer the same
   street-lighting commands. A premises on its own windmill answers `power` the same way.
6. **Economy.**
   - Produces watts and kWh, and flexibility.
   - Consumes flow, wind, sun, mana or an import.
   - Money moves only across pens: premises pay the grid, the grid pays outside sources, imports drain to
     the central bank.
   - **Gap:** generating capacity is a faucet no rule bounds yet (separation-of-powers § 7p).
7. **Governance.** A utility judges a person when it prices or sheds them.
   - Criterion: a rate posted equally to all; a shedding order posted in advance; consent for anything
     reaching inside a premises.
   - The pen of every lever is named (the table under *Costs and who may*).
   - Appeal: none in this build. The regulator is a gap, recorded in power-utility-slate.
   - Tier: pricing and order are the grid author's, and later the polity's. Law 2 and the mirror's privacy
     are entrenched.

## The drive

### Blocking drive

Run in Terminus on a fresh world, unless marked *test world*. Each step is tagged **pace · assertion**.

1. **instant · player.** In the infirmary, `analyze grid`: the feeder's load and supply, the rate now.
2. **instant · player.** At the avenue pole, `analyze grid pole`: both sources, the dam making real kW at
   today's flow with its rate, the intertie carrying none, and the rate now.
3. **instant · player.** At the goods yards, `analyze power intertie`: contracted 250 kW, carrying 0,
   import price 0.08. **Then `look` there by day and at night**: the fixture and its place are lit, or
   honestly dark.
4. **instant · staged.** Grant a test player the general store. Without the app, `power` gets the
   platform's *isn't on your line* answer; `apps install terminus-power`. In the store, `power`: the rate,
   draw now, and each appliance's draw; out in the street, the same meter. A second player (with the app,
   holding no meter) there gets *This isn't your meter.*; in the street, *There's no meter here.*
5. **instant · player.** `power order lights 1`, `power order charger 2`, `power order`: the order lists
   as posted. `power order freezer 1` is refused by name. `power enroll`: enrolled.
6. **short · player.** Jump six game hours. `power`: kWh today per appliance and its cost, summing to the
   premises' total. A premises with nothing running shows 0.
7. **short · player.** Jump past midnight.
   - The test player's `bank statement` shows the power line in hundredths, in the shipped layout.
   - A city-held premises that drew posts nothing (one pen).
   - The utility's `house book` shows the takings.
8. **staged.** Lower the river's flow (a dry week): the dam's output falls below load. `analyze grid
   pole`: the intertie carries the difference, and the rate now is 0.20.
9. **short · player.** After the next midnight:
   - the test player's bill prices the day's kWh at the rate when each was drawn;
   - the utility's book shows the import cost, and the central bank's ledger shows it received;
   - no money moved between the dam and the utility (one pen).
10. **staged.** Limit the intertie so the feeder is short by less than the enrolled premises' first
    choices:
    - the store's shop lights go dark (`The shop lights go out.`), and `power` says they were shed by
      Terminus Power;
    - no premises is shed whole; an unenrolled shop's lights stay on.
11. **staged.** Limit it further, so posted loads aren't enough:
    - unenrolled commercial premises shed whole, the biggest draw first (`look` is dark; `analyze grid`
      says *shed*);
    - the infirmary, named last, stays lit while anything else is still on.
12. **instant · staged.** Limit the intertie to nothing and lower the flow to nothing: every premises on
    the feeder goes dark, the infirmary included. Nothing is immune.
13. **instant · staged.** Restore both: everything returns in reverse, and the lights come back on.
14. **short · player.** After midnight, the test player's statement shows the demand-response credit for
    the kWh shed, at the rate then in force.
15. **instant · player.** `power withdraw`, then the step-10 shortfall again: the store's posted loads are
    left alone, and it is shed whole in its class instead.
16. **staged.** Empty the test player's account and jump past midnight: nothing posts, and `power` reports
    the arrears. Make the feeder short by less than the store's draw: the store, in arrears, sheds whole
    before any other commercial premises.
17. **short · staged.** Fund the account and jump past midnight: the arrears are collected (`arrears paid`
    on the statement), and the store is no longer first.
18. **short · player.** At dusk the street lights draw on the feeder, and posts nothing (one pen).
    University Avenue's lights no longer pay the general store.
19. **instant · staged.** `sever` the line at the avenue pole: downstream premises draw nothing and their
    meters stop. `splice` it: they resume.
20. **restart.** Reboot the world. These read back the same:
    - the test player's arrears;
    - today's kWh per appliance at the store;
    - its order and enrollment;
    - the intertie's capacity;
    - the feeder rows under Terminus's extent.
21. **instant · staged.** *Test world:*
    - one wind source, one sun source and one mana converter, each on a feeder; `analyze power` on each
      gives watts from its physics;
    - at night the sun source makes nothing; a staged calm stops the wind source;
    - a premises on its own mana converter posts an order, and with its converter limited below its load,
      it sheds its own first choice with no utility involved;
    - a premises on a feeder with a backup source: `sever` its line, and its backup carries it (`power`
      says so); `splice`, and it is back on the feeder.
22. **instant · player.** Money: a 3z drink's receipt says *3 zorkmids*, a new character's Arrival Note is
    20 zorkmids, and a balance from before the sweep reads the same.

### Soak drive

1. **span.** A season of river flow: the dam's output follows the season week by week, and the intertie's
   share rises in the dry months. The rate's daily average and the utility's import cost track it.
2. **span.** A month of bills: one power line a day for the granted premises when it drew, none for empty
   days or for city-held premises, credits on days it was shed, and no premises ever disconnected.
3. **span.** A sun source over a season's day length: its daily kWh follows the sun.

## Acceptance criteria

- A person can read, in any premises on the grid, what the feeder is carrying against what its sources
  make, and the rate now.
- The holder of a premises can see its draw, its kWh and their cost **appliance by appliance**, now and for
  the day. No one else can.
- Every source on a feeder can be read for what it is making, and the figure moves with its physics: less
  in a dry season, none from the sun at night, none from the wind in a calm.
- By default the rate rises while a dearer source is supplying, and a bill prices each kWh at the rate when
  it was drawn.
- A holder can post an order and enroll or withdraw. When a feeder runs short, enrolled premises' posted
  loads go dark first across the feeder, each kWh credited, before any premises goes dark whole.
- Whole premises go dark only after that, in the utility's posted order, and in a deep enough shortage all
  of them do. Everything comes back when supply returns.
- A premises with its own source sheds its own posted order when that source runs short.
- A premises with a backup source keeps running on it while its feeder sheds it or is cut, and returns to
  the feeder when the line does.
- Money moves only across a pen. A granted premises' holder sees a daily power line for exactly the kWh it
  drew, and nothing on a day it drew nothing. A city's own premises and streets post nothing unless the
  utility bills its own.
- An unpaid bill shows as arrears, moves the premises first among whole premises, clears itself when the
  account can pay, and never cuts it off or takes anything.
- Power bought through an intertie costs the utility the row's import price, and that money leaves the
  economy.
- A second source on a feeder supplies only what the cheaper one can't.
- An author can make a place import power by writing one intertie row, and can edit their city's own grid,
  with no code.
- Meter readings, per-appliance kWh, orders, enrollment, arrears and source settings survive a restart.
- Money that has no fraction reads exactly as before; computed amounts show hundredths.

## Cross-references

- Slates:
  - [energy-industry-slate](../slates/trades/energy-industry-slate.md);
  - [power-utility-slate](../slates/trades/power-utility-slate.md) (the reuse ledger);
  - [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) § 7p;
  - [grid-slate](../slates/trades/grid-slate.md);
  - [fridge-design-pack](../slates/trades/fridge-design-pack.md) Parts 4–5;
  - [currency-slate](../slates/society/currency-slate.md) § *The hundredth*;
  - [demand-slate](../slates/society/demand-slate.md) § 6b;
  - [markets-slate](../slates/society/markets-slate.md) § *The levers*;
  - [eternal-city-slate](../slates/world/eternal-city-slate.md) § 5, § 6k;
  - [daves-bar-slate](../slates/world/daves-bar-slate.md) § *The cellar, designed*.
- Subsystems: [energy.md](../subsystems/energy.md), [watershed.md](../subsystems/watershed.md),
  [electricity.md](../subsystems/electricity.md), [banking.md](../subsystems/banking.md),
  [parcel.md](../subsystems/parcel.md), [access.md](../subsystems/access.md),
  [civics.md](../subsystems/civics.md), [scripting.md](../subsystems/scripting.md).
- Doctrine: [stewardship-doctrine.md](../stewardship-doctrine.md) § *The recurring-charge call* (Law 2);
  [measurement.md](../measurement.md) (the mirror); [design-lenses.md](../design-lenses.md) § 4.
