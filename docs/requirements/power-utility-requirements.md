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

⭐⭐ **And it is where the game says something true about the smart home.** The owner: *"the reason your
house isn't already instrumented this way in real life is largely market and legal hurdles not because
the tech doesn't exist. so we can actually try to teach real lessons about smart energy use and
conservation that maybe we wish we could teach in real life but can't yet."* In the game the platform
reads every appliance, so three things real grids mostly can't do yet are possible here:
- **You see your own use, appliance by appliance.** The utility sees only your meter.
- **You decide what goes dark first.** Opt in, and the utility sheds those loads across the feeder,
  paying you for them, before it blacks out anyone.
- **The price tells the truth about scarcity**: cheap while the dam carries the load, dearer while the
  import tops it up.

The lesson is the one real grids are fighting over: the technology exists, and the questions are
**consent and incentive**.

Seeding slates:
- [energy-industry-slate](../slates/trades/energy-industry-slate.md): the model, the order, the cleanup.
- [power-utility-slate](../slates/trades/power-utility-slate.md): § *Power is a good*, § *The municipal
  layer*, and Law 2. **The reuse ledger is there.**
- [currency-slate](../slates/society/currency-slate.md) § *The hundredth*.
- [demand-slate](../slates/society/demand-slate.md) § 6b: build 1 of the order.
- [fridge-design-pack](../slates/trades/fridge-design-pack.md) Parts 4–5: the mirror's invariants, and
  the civic part this build leaves for later.

## What already exists

- **The grid** ([energy.md](../subsystems/energy.md)):
  - feeders down the streets, compiled once into a reachability set;
  - `sever` and `splice` at a pole or manhole, and storm faults on overhead lines;
  - a meter at every premises (its feeder node and its power posture: off-grid, domestic, commercial or
    industrial, the posture carrying a watt ceiling);
  - `analyze grid` (the premises, the derived epoch, the trace to the first cut).
  - Terminus has two feeders (the main line and the Mayfield spur) and one source.
- **The source.** The Wharfside aqueduct house already computes real watts from head × flow × η, and
  `analyze power` reads them. But the grid reads only its on/off flag.
- **Consumers.** Electric lights, the fridge and the walk-in cooler, the electric intake pump and the
  charger all draw. ⚠ **None declares a draw.** Each is credited its premises' whole posture ceiling while
  it is powered.
- **Storage.** The battery, in Wh, charged off the grid; nobody is billed for charging.
- **Street lighting.**
  - The nightly settle lights streets junior-last from a supply (lamp oil in Heart's Delight, the grid in
    Terminus) and pays the supplier from the locality's treasury.
  - Grid lighting costs nothing.
  - Two Terminus localities still pay the general store for it.
- **Money.**
  - `pay`, `bank statement` and the sales tax's local share already exist.
  - The street-lighting appropriation is **the only recurring automatic payment** in the game.
  - There is no bill, no standing order and no arrears, and a zorkmid has no subunit.
- **Imports.** A shop's stock line can import to par at an authored price, but nobody is paid. No import
  carries money.
- **Scripting.** `def`/`do` run game-time scripts a player writes.
- **Disciplines.** No electricity discipline exists; `physics` is where `analyze grid` and `analyze power`
  sit.
- **Builds in flight.** None overlaps: place-rows, organism-sleep, hiring-mods and the soak fix touch no
  energy, parcel or billing ground. Hiring edits the `house` view, which this build only reads.

**Therefore what is genuinely new here is:**
- a source's output reaching the grid, and three new kinds of source (wind, sun, the mana converter)
  beside the dam;
- an appliance's rated draw;
- load against supply, and shedding when load is higher, by consent first;
- the kWh a premises draws, seen appliance by appliance by its holder;
- a rate that moves with the marginal source;
- the utility's daily bill, with arrears and demand-response credits;
- the import intertie;
- several sources on one feeder, cheapest first;
- money in hundredths of a zorkmid;
- one verb, `power`, for your own meter.

## Goals

- Every source reports what it is making **in watts from its own physics**, and the grid uses that figure.
  - The dam: head × flow × η, so a dry season lowers it.
  - Wind: from the wind field, with a cut-in and a cut-out.
  - Sun: from insolation and sky exposure.
  - The mana converter: its node's rate × 0.40.
  - The intertie: its contracted capacity.
- Every appliance that draws from the grid has a **rated draw** in watts, and draws it only while it runs.
- A feeder knows its **load** (what is running) against its **supply** (what its sources make).
- Every premises on the grid has a **meter that counts kWh** over game time. An empty premises counts
  nothing.
- ⭐ **The mirror.** A premises' holder sees its draw and its kWh **appliance by appliance**, now and over
  the day, with what each has cost. Nobody else sees the breakdown: the utility sees the meter total.
- ⭐ **Your own order.** A premises posts the appliances it would give up first.
- ⭐ **Demand response.** A premises that opts in lets the utility shed its posted loads.
  - When a feeder runs short, the utility sheds the posted loads of opted-in premises, first choices
    first across the whole feeder, before it drops any premises whole.
  - Each kWh shed this way is credited on the bill.
  - A premises that hasn't opted in is shed whole, in the utility's class order, only when the posted
    loads aren't enough.
  - A premises with **its own source** (the lounge, next build) sheds its own order when that source
    runs short. Same rule, no utility.
- ⭐ **The moving rate.** By default the utility's rate is the **marginal source's rate plus the utility's
  margin**, so power costs more while a dearer source is supplying. A utility may post a flat rate
  instead.
- The **utility** bills each premises' day of kWh, each kWh at the rate in force when it was drawn, from
  the holder's account, with nobody present.
  - Unpaid bills become **arrears**: on the record a lender reads, and first in line when the feeder
    sheds. Never a disconnection, never the asset.
- A **street's lights** are a load like any other, and the locality is billed for them.
- An author writes **"this place imports power"** as a row: an intertie with a contracted capacity and a
  posted rate.
- A feeder may have **several sources**, and they supply cheapest first. The utility pays each source its
  rate for what it supplied. An intertie's payment **leaves the economy** to the central bank.
- Money is **stored in hundredths**: posted prices stay whole zorkmids, computed amounts are exact to the
  hundredth, and a line shows a fraction only when it has one.

## Non-goals

- **Fuel as a supply chain** (the colliery, the coal merchant, the oil works refining crude) → E6,
  energy-industry-slate.
- **Heat engines, the dynamo and a fuel power house as a source** → E7, steam-engine-slate.
- **Gas on a main** → E8, cooking-slate Part 7.
- **Vehicle fuel** → E9.
- **Market Street's intertie and feeder, and the lounge's mana converter row and its posted order** →
  build 2 of demand-slate § 6b, *Market Street and the cellar*. This build ships every rule they use.
- **Real smart-meter and smart-plug readings feeding the game** → mirror-slate, under fridge-design-pack
  Part 4's invariants:
  - readings pre-derived on the player's own hardware;
  - absence costs nothing;
  - recognition, never advantage.
- **Civic standing for a feeder's shared savings** (*"the block cut its evening peak 12%"*, aggregate and
  positive-only, never ranking neighbors) → fridge-design-pack Part 5, which needs its own careful pass
  first.
- **A home that automates itself** (*run the dishwasher when power is cheap*) → nowhere new: it is the
  player's job, written as a script with `def`. The engine never decides it (the command doctrine).
- **Any score**: an efficiency grade, a leaderboard, standing for using less → nowhere, deliberately.
  Lens 4: stakes, not a score.
- **Voltage, current and line loss on the grid** → nowhere, deliberately. It stays a stated abstraction
  (cleanup 11), and electricity.md is corrected to say so.
- **Durable cuts and the lineman's work orders** → power-utility-slate § *Left*.
- **The circuits inside a premises (breakers, Tier B)** → grid-slate Part 5.
- **The ownership fork** (an office, a corpo concession or a co-op) → power-utility-slate § *The
  municipal layer*. This build ships the municipal default: Terminus's utility belongs to its city.
- **A rate set by a regulator or a committee** → power-utility-slate. In this build, the utility posts its
  margin.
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
- **Terminus's content (the terminus and world-seed packs)** gets the intertie, the utility, the
  appliance draws and the second source on its main feeder.
- ⭐ **A second city needs no code**: its feeder rows, an intertie row or a source row, a utility row with
  a margin, and its premises' postures.

## Collisions

- **The Wharfside aqueduct house:** now one of two sources on the main feeder. Its owner is paid its
  posted rate for what it supplies.
- **The Terminus goods yards:** the up-country line comes in here (industrial, on the main feeder's `bank`
  node). ⚠ This is placeholder content. The intertie is one fixture, and it is generic.
- **The Wharfside intake pump** (asks ~98 kW of a 60 kW posture, overdrawn on purpose): it draws its
  posture's ceiling. Its premises can't take more than its posture whatever the feeder makes, and the
  posture rule is unchanged.
- **The infirmary's blood fridge and freezer:** the infirmary is the build's **essential** premises,
  never shed.
- **Duncan Hall's dorms:** one domestic premises with a charger in every room. The university, its title
  holder, pays the dorms' bill and sees its mirror; students pay nothing and see nothing. The meter is the
  boundary.
- **Street lighting:** Terminus's lights draw on the feeder at dusk, and the locality's treasury is billed
  by the utility. ⚠ University Avenue and the Counting Houses still pay the general store (cleanup 5);
  they move to the grid with the rest.
- **Every Terminus premises is held by the city**, so most bills are the city paying its own utility. That
  is honest and stays. The drive gives a premises to a person to show a person's bill and mirror.
- **Every authored price** (menus, fares, wages, shop prices, the 20z Arrival Note): stored × 100, read
  unchanged.
- **`power` as a word:** no shipped verb, category or alias uses it. `analyze power` is a reading channel
  (a subject of `analyze`), not a verb, and keeps its meaning: what a source or a mill is making.

## The surface

### The command sheet

**One new verb, `power`** (category `energy`), for the meter of a premises you hold. Every verb, subcommand
and option the build adds or changes:

| command | what it does |
|---|---|
| `power` | Your premises' meter: the rate now, draw now, kWh today and its cost, **each appliance's** draw and kWh and cost, your posted order, whether you're opted in, any arrears. Works in a premises you hold (or one your business holds, for its operating seat). |
| `power order` | Lists your posted order. |
| `power order <appliance> <position>` | Puts an appliance at that place in your order (1 = first to go). `power order <appliance> off` takes it out, so the utility never sheds it alone. |
| `power enroll` | Opts this premises into the utility's demand response: it may shed your posted loads when the feeder is short, and credits each kWh. |
| `power withdraw` | Opts out. From then on the premises is shed whole, in the class order, if it is shed at all. |
| `analyze grid` (bare) | **Changed:** adds the feeder's load against supply, the rate now, and whether this premises is shed or partly shed. |
| `analyze grid` (on a pole or manhole) | **Changed:** adds each source on the trace, what it is making, and its rate. |
| `analyze power` (on a source) | **Changed:** every source kind answers it: the dam (unchanged), wind, sun, the converter, and the intertie (contracted capacity, carrying now). |
| `bank statement` | **Changed:** one power-bill line per premises per day, and any demand-response credit; amounts may show hundredths. |

The command doctrine:
- **One view, one word:** `power` only.
- **Verb, subcommand, target**, never nested: `power order <appliance> <position>`, not
  `power order set …`.
- **Opting in is an option the holder takes**, never a choice imposed on anyone; no default enrolls you.
- `help power` predicts it all.

The utility's takings, import costs and credits paid show on `house book` for whoever runs the utility
(unchanged verb).

### The transcript

In Hallett's, which a test player holds, by day, with the dam carrying the load:

```
> power
Hallett's · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh
Drawing 760 W now; 6.2 kWh today, 0.93 zorkmids.
  the shop lights          240 W    2.9 kWh   0.44
  the cold case            400 W    2.8 kWh   0.42
  the till                  60 W    0.3 kWh   0.04
  the sign                  60 W    0.2 kWh   0.03
Your order: 1 the sign · 2 the shop lights.  Not enrolled in Terminus Power's demand response.
```

A visitor in Hallett's:

```
> power
This isn't your meter.
```

Posting an order and opting in:

```
> power order cold-case 3
The cold case is third in your order: 1 the sign · 2 the shop lights · 3 the cold case.
> power enroll
Hallett's is enrolled in Terminus Power's demand response. When the feeder runs short, it may switch off
your posted loads, first choices first, and credits each kWh at the rate then in force.
```

The line itself, at the avenue pole:

```
> analyze grid pole
The line runs clear back to its sources:
  the aqueduct house, making 180 kW (it supplies first, at 0.03 zorkmids a kWh);
  the up-country intertie, contracted for 250 kW and carrying none (0.08 zorkmids a kWh).
The rate now is 0.15.
the line: bank → square → avenue → crossing
```

At the goods yards:

```
> analyze power intertie
The up-country intertie: contracted for 250 kW, carrying 0 kW now.
Power through it is bought at 0.08 zorkmids a kWh.
```

A dry week (the dam making 30 kW against 41 kW of load). The intertie is now the marginal source, so the
rate rises:

```
> analyze grid
This is an electric locality.
Hallett's is a commercial premises on terminus-main:avenue, and the line is live.
The feeder is carrying 41 kW: 30 from the aqueduct house, 11 from the up-country intertie.
The rate now is 0.20, while the intertie is supplying.
```

Short by a little (the intertie limited to 10 kW, so 40 kW against 41 kW asked):

```
> power
Hallett's · the rate now is 0.20 · the feeder is short, and your posted loads are being shed:
  the sign                  off (shed by Terminus Power)
  ...
```

Short by a lot (the intertie limited to 5 kW): posted loads across the feeder go first, then premises not
enrolled, whole, in the class order. In an unenrolled shop:

```
> look
It is dark here.
> analyze grid
... This premises is shed: the feeder is carrying 35 kW against 41 kW asked of it.
It comes back when supply returns.
```

The next morning, Hallett's holder:

```
> bank statement
...
2 Thawmonth   Terminus Power — 12.4 kWh at Hallett's                 −2.06 zorkmids
2 Thawmonth   Terminus Power — demand response, 0.3 kWh shed         +0.06 zorkmids
```

When the account can't cover it:

```
2 Thawmonth   Terminus Power — 12.4 kWh at Hallett's     unpaid: 2.06 in arrears
> power
... You owe Terminus Power 2.06 zorkmids. Until it is paid, Hallett's is shed first when the feeder is
short.
```

An empty premises (nothing running all day): no bill line.

Money that has no fraction is unchanged: `3 zorkmids`, `20 zorkmids`.

### What others see

- When an appliance is shed, everyone in that premises sees it: `The sign goes dark.`, and `The sign comes
  back on.` when it returns.
- When a whole premises is shed: `The lights go out.`, and `The lights come back on.`
- A shed street goes dark at dusk the way a street the treasury can't fund already does.
- No one outside a premises sees its breakdown, its order or whether it is enrolled. Nothing is broadcast
  beyond the premises.

### Names

| name | where a player or author reads it |
|---|---|
| **`power`** | the verb for your own meter |
| **order** | a premises' posted list of what goes first |
| **demand response** | the utility's opt-in scheme. It is the real term, so the game teaches it. **enroll** / **withdraw** to join and leave |
| **intertie** | the import fixture and its row: *the up-country intertie* |
| **rate** | the price per kWh, of a utility or a source. ⚠ Not "tariff", which is the shipped service price list |
| **margin** | what a utility adds to its marginal source's rate |
| **draw** | an appliance's rated watts, and a premises' draw now |
| **load**, **supply** | what a feeder carries against what its sources make |
| **shed** | an appliance or a premises switched off for want of supply |
| **essential** | a premises the utility never sheds |
| **arrears** | an unpaid bill |
| **Terminus Power** | Terminus's utility, a business of the city |
| **mana converter** | the arcane source (not "generator"; nothing makes mana) |

### Defaults and settings

- ⭐ **The moving rate is the default: the marginal source's rate + Terminus Power's margin of 0.12.**
  - The dam alone: 0.03 + 0.12 = **0.15 zorkmids a kWh**, the real retail price at about $1 a zorkmid.
  - With the intertie supplying: 0.08 + 0.12 = **0.20**.
  - A utility may post a flat rate instead.
- **The intertie: 250 kW** (covers all of Terminus's load with the dam stopped) **at 0.08**, about a real
  wholesale price, posted on its row.
- **Appliance draws** are real rated figures on each row:

  | appliance | draw |
  |---|---|
  | an electric light | 60 W |
  | the blood fridge, while its compressor runs | ~150 W |
  | the walk-in cooler | ~600 W |
  | a charger, while charging | ~10 W |
  | the intake pump | up to its posture |
  | a street light | 100 W a street |

- **A premises' order is empty and it is not enrolled** until its holder or author says otherwise. No
  default enrolls anyone.
- ⭐ **The shedding sequence when a feeder is short** (the class order is grain; a utility posts its own,
  and the polity may change it):
  1. **posted loads of enrolled premises**: every enrolled premises' first choice across the feeder, then
     every second choice, and so on;
  2. then whole premises, in the class order:
     1. premises in arrears;
     2. commercial;
     3. domestic;
     4. street lights, junior streets first;
     5. industrial.

  An **essential** premises is never shed. Within a class, the premises connected last sheds first.
  Restoration runs in reverse.
- **The demand-response credit**: each kWh shed is credited at the rate in force when it was shed.
- **The bill settles once a game day**, at midnight, for the day's kWh, each priced at the rate when drawn.
  A day's arrears are collected first the next day.
- **Settings unchanged**: the posture ceilings and the storm fault rate.

### Costs and who may

- **Who pays:** the holder of the premises' title, from their account, without attending.
  - If the account can't cover the bill, the unpaid part becomes arrears.
  - ⚠ Never disconnection, and never anything taken (Law 2 rule 3; the owner chose *arrears + sheds
    first*).
- **What a premises pays for:** kWh only. No standing charge, connection fee or minimum (Law 2 rule 1).
- **Who may use `power`:** the holder of the premises, or, for a business that holds one, its operating
  seat.
  - Who may read the breakdown is the same, and nobody else: the utility, the polity and visitors see only
    the meter total and the shed state.
  - ⚠ This is the measurement doctrine's mirror: the measurement is shown to the person it is about.
- **The utility pays each source** its rate for the kWh it supplied.
  - The dam's owner is paid into its account.
  - **The intertie's money goes to the central bank and leaves the economy** (the owner: *central bank,
    a sink*). That makes local generation worth building.
- **Who posts a margin or a class order:** the utility's operator, by its row. A regulator and a committee
  are later builds.

### What happens on its own

- **Dispatch:** sources supply cheapest first; the next one takes up what the cheaper can't make. This is
  re-read whenever a source's output changes (river flow, wind, sun) or load changes (an appliance
  switched, dusk).
- **The rate moves** with dispatch: whenever the marginal source changes, the rate changes, and it is
  shown in `power` and `analyze grid`.
- **Shedding** runs the sequence above until load fits, and restores in reverse as supply returns. An
  appliance or premises is announced only inside it.
  - ⚠ A shed appliance is switched off by the utility, not by its holder; when restored it returns to
    whatever it was.
- **Metering:** a premises counts kWh per appliance while it draws. It is reconciled when read and at
  midnight, never by a sweep through empty premises.
- **The bill** settles at midnight for every premises that drew anything, with any credit beside it.

### The author's surface

The rows an author writes. Field names are the plan's; these are the facts each row states:

| row | states |
|---|---|
| an **intertie** | its place, its contracted capacity, its rate, its owner |
| a **feeder** | its **sources** (a list, where today there is one) and its nodes, as now |
| a **wind** or **sun source** | its swept area or panel area, its efficiency, its rate |
| a **mana converter** | its node, its rate |
| an **appliance** | its draw |
| a **utility** | its name, its margin (or a flat rate), its class order (or the default), its owner, the feeders it serves |
| a **premises** | essential, or not, beside its posture; and optionally an authored order and whether it starts enrolled |

### The screen

None. `power`, the readings and the bank statement are text, and the existing cards show them unchanged.

## Surface decisions

### The mirror is yours; the utility sees your meter
The platform can read every appliance. Who may see that is a lens 7 call, and
[measurement.md](../measurement.md) already made it: *the feed hides the measurement; the mirror shows
you.* So the breakdown is shown to its holder and to no one else. The owner's framing: the barrier in real
life is market and law, not technology, and the game can teach what a home that shows you its own use is
like. Measured, never scored.

### Shed by consent first, whole premises last
I first drafted "a utility cannot reach inside your walls" as lens 1. The owner corrected it: that is the
real world's legal and market constraint, not physics. In the game the question is **consent**.
- A premises that opts in lets the utility switch off loads it chose itself, and is paid for them. That is
  real demand response.
- A premises that doesn't opt in is never reached into; it is shed whole, and only after every posted load
  across the feeder.

Spreading the cut across many homes' least-needed loads, before blacking anyone out, is the lesson smart
grids exist to teach. The lounge's own order (TVs, then lights, then cooler) is the same rule applied to a
premises with its own source.

### The rate follows the marginal source, by default
*The owner: moving rate as the default.* Lens 1: the marginal source sets the price, which is how a real
wholesale market runs, and it is derivable from the posted rates. That makes *run it now or later* a
question with a real answer, which the bill teaches without a lecture. A utility may post a flat rate; the
default is the honest one.

### A demand-response credit, at the rate then in force
What you gave up is worth what it would have cost you then, so the credit is derivable and never
negotiated. It shows beside the bill.

### Unpaid bills: arrears, and first to be shed
The debt accrues, it is on the record a lender reads, and the premises moves to the front of the whole-
premises sequence. It loses power only when supply is short. *The owner, choosing it over arrears-only and
over disconnection.* Law 2 caps non-payment at credit and comfort; this costs comfort only when it bites.

### Import money leaves the economy
An intertie is power bought from beyond the map, and in a conservation economy the central bank is the
rest of the world, so the payment is a sink. *The owner.* This settles markets-slate's open *"maybe a
sink"* for power. Imports drain money, so building a source is an investment (import substitution,
lens 6).

### Terminus gets an intertie beside its dam
The intertie's first consumer is in this build: an up-country line into the goods yards on the main
feeder. That exercises import, multiple sources, dispatch and the moving rate on content that already
ships. *The owner.* Market Street's own intertie follows in the next build.

### Dispatch is cheapest first
Lens 1 decided it: economic dispatch is how real grids run, and it is derivable from the posted rates. An
author reasoning about a windmill can predict when it will run, and what it will earn.

### One verb, `power`, for your own meter
Posting an order and opting in are acts, so they need a command. `analyze grid` is a reading of the line,
and stays one. Your meter is an object you manage, so it gets its own noun-verb with subcommands (*one
view, one word*; *verb subcommand target*). Opting in is a subcommand the holder runs, never a default.

### The default class order, and *essential*
The order comes from energy-industry § 3 (*comfort first, never safety loads*), and lens 4 decided the
rest:
- arrears first, from the owner's ruling;
- then comfort (commercial, then domestic);
- then street lights, junior first;
- then industrial;
- an essential premises never.

Industrial last is grain: it keeps jobs and the city's water running, and a utility may post otherwise.

### The bill settles daily, from the holder's account
Law 2 rule 2 calls for a bill paid without attendance. A daily settle is the street-lighting settle's
shape, and a day's line on the statement is legible. A monthly bill is grain a utility could choose later.

### The rate is a "rate", not a "tariff"
`Tariff` already names the service price list, so a second meaning would collide (R6).

### Wind and sun ship now, with no content row
The energy-industry ruling put them in E1: an author must know before parcels are granted what they can
build to make their own. Their drive stages one each in the test world. The mana converter ships the same
way, and its first row is the lounge's, next build.

### The hundredth rides here
Demand-slate § 6b put it here: a 12.4 kWh day at a moving rate is 2.06 zorkmids. Without a subunit, every
bill rounds to a lie.

## Lens pass

1. **Pedagogy** (dominant).
   - Power against energy: kW on the feeder, kWh on the meter.
   - Base against peak load, and why a grid sheds.
   - Every source a real formula: ρgQhη, v³, insolation, the converter's 0.40.
   - Economic dispatch and the marginal price.
   - What each appliance actually costs to run, seen on your own meter.
   - Demand response: why many small cuts beat one blackout.
   - A grid is a natural monopoly, so its margin is a cost of service.
2. **Expression.**
   - Every source, carrier and consumer is a row; a second city is rows; "this place imports power" is one
     row.
   - A player automates their home in a script, not in engine behavior.
   - **Constant:** the physics, Law 2, the mirror's privacy. **Variable:** what an author builds, where, at
     what rate; what a holder posts and whether they enroll.
3. **3a Immersion and 3b participation.**
   - 3a: a shed sign goes dark in a real shop; a dry season shows in the rate and the import bill.
   - 3b: the utility's operator, the source owner and every premises' holder have a stake. The polity can
     repost the margin, the class order or the ownership.
   - **Gap:** no player job yet. The lineman, meter reader and dispatcher wait on later builds.
4. **Gamification and self-improvement** (⭐ the owner's emphasis: this domain has opportunities farming
   and cooking don't).
   - The choices with no calculable answer:
     - what you give up first;
     - whether to sell your flexibility;
     - whether comfort is worth the peak rate;
     - whether to invest in your own source.
   - For the polity: who goes dark first, and whether to post a lifeline rate.
   - **Stakes, not a score**: the mirror measures and shows you; nothing grades you, ranks you or confers
     standing for using less.
   - **The divergence diagnostic:** what you do with an honest meter in the game, against what you do at
     home without one, is the lesson.
5. **Continuity.** The source column is the epoch ladder. Lamp oil and the grid still answer the same
   street-lighting commands. An off-grid premises with its own windmill answers `power` and `analyze grid`
   the same way.
6. **Economy.**
   - Produces watts and kWh, and flexibility (a kWh shed is a kWh the import didn't supply).
   - Consumes flow, wind, sun, mana or an import.
   - Premises pay per kWh at the marginal rate; the utility pays its sources and credits flexibility;
     imports drain to the central bank.
   - The demand was there first: every powered appliance.
7. **Governance.** A utility judges a person when it prices or sheds them.
   - Criterion: a rate posted equally to all; a shedding sequence posted in advance; consent for anything
     reaching inside a premises.
   - Appeal: none in this build. The regulator is a gap, recorded in power-utility-slate.
   - Tier: margin and class order are C (the polity's). Law 2 and the mirror's privacy are entrenched: the
     breakdown is never shown to the utility or the polity.

## The drive

### Blocking drive

Run in Terminus on a fresh world, unless marked *test world*. Each step is tagged **pace · assertion**.

1. **instant · player.** In the infirmary, `analyze grid`: the feeder's load and supply, the rate now,
   *essential*.
2. **instant · player.** At the avenue pole, `analyze grid pole`: both sources, the dam making real kW at
   today's flow with its rate, the intertie carrying none; the rate now is 0.15.
3. **instant · player.** At the goods yards, `analyze power intertie`: contracted 250 kW, carrying 0, rate
   0.08. **Then `look` there by day and at night**: the fixture and its place are lit, or honestly dark.
4. **instant · staged.** Give a test player title to Hallett's. In it, `power`: the rate, draw now, and
   each appliance's draw. A second player standing there gets *This isn't your meter.*
5. **instant · player.** `power order sign 1`, `power order cold-case 3`, `power order`: the order lists as
   posted. `power enroll`: enrolled.
6. **short · player.** Jump six game hours. `power`: kWh today per appliance and its cost, summing to the
   premises' total. A premises with nothing running shows 0.
7. **short · player.** Jump past midnight. The test player's `bank statement` shows the power line in
   hundredths. The empty premises' holder has no line. The utility's `house book` shows the takings.
8. **staged.** Lower the river's flow (a dry week): the dam's output falls below load. `analyze grid
   pole`: the intertie carries the difference, and the rate now is 0.20.
9. **short · player.** After the next midnight: the test player's bill prices the day's kWh at the rate
   when each was drawn. The utility's book shows the import cost, the central bank's ledger shows it
   received, and the dam's owner was paid for the dam's share.
10. **staged.** Limit the intertie so the feeder is short by less than the enrolled premises' first
    choices:
    - Hallett's sign goes dark (`The sign goes dark.`), and `power` says it was shed by Terminus Power.
    - No premises is shed whole; an unenrolled shop's lights stay on.
11. **staged.** Limit it further, so posted loads aren't enough:
    - unenrolled commercial premises shed whole (`look` is dark; `analyze grid` says *shed*);
    - the infirmary stays lit and its fridge stays cold.
12. **instant · staged.** Restore the intertie: everything returns in reverse, and the sign comes back on.
13. **short · player.** After midnight, the test player's statement shows the demand-response credit for
    the kWh shed, at the rate then in force.
14. **instant · player.** `power withdraw`, then the step-10 shortfall again: Hallett's posted loads are
    left alone, and it is shed whole in its class instead.
15. **staged.** Empty the test player's account and jump past midnight. The bill is arrears; `power`
    reports them.
16. **staged.** Make the feeder short by less than Hallett's draw: Hallett's, in arrears, sheds whole
    before any other commercial premises. Pay it off (`pay`), and it is no longer first.
17. **short · player.** At dusk the street lights draw on the feeder. After midnight the locality's
    treasury has paid Terminus Power for the street-lighting kWh. University Avenue's lights no longer pay
    the general store.
18. **instant · staged.** `sever` the line at the avenue pole: downstream premises draw nothing and their
    meters stop. `splice` it: they resume.
19. **restart.** Reboot the world. These read back the same:
    - the test player's arrears;
    - today's kWh per appliance at Hallett's;
    - its order and enrollment;
    - the intertie's capacity.
20. **instant · staged.** *Test world:* one wind source, one sun source and one mana converter, each on a
    feeder; `analyze power` on each gives watts from its physics. At night the sun source makes nothing; a
    staged calm stops the wind source.
21. **instant · staged.** *Test world:* a premises with its own mana converter and no feeder posts an
    order. Its converter is limited below its load: it sheds its own first choice, with no utility
    involved.
22. **instant · player.** Money: a 3z drink's receipt says *3 zorkmids*, a new character's Arrival Note is
    20 zorkmids, and a balance from before the sweep reads the same.

### Soak drive

1. **span.** A season of river flow: the dam's output follows the season week by week, and the intertie's
   share rises in the dry months. The rate's daily average and the utility's import cost track it.
2. **span.** A month of bills: one power line a day for every premises that drew, none for the empty ones,
   credits on days an enrolled premises was shed, and no premises ever disconnected.
3. **span.** A sun source over a season's day length: its daily kWh follows the sun.

## Acceptance criteria

- A person can read, in any premises on the grid, what the feeder is carrying against what its sources
  make, and the rate now.
- The holder of a premises can see its draw, its kWh and their cost **appliance by appliance**, now and
  for the day. No one else can.
- Every source on a feeder can be read for what it is making, and the figure moves with its physics: less
  in a dry season, none from the sun at night, none from the wind in a calm.
- By default the rate rises while a dearer source is supplying, and the bill prices each kWh at the rate
  when it was drawn.
- A holder can post an order and enroll or withdraw. When a feeder runs short, enrolled premises' posted
  loads go dark first across the feeder, each kWh credited, before any premises goes dark whole.
- Whole premises go dark only after that, in the posted class order. Essential premises never do, and
  everything comes back when supply returns.
- A premises with its own source sheds its own posted order when that source runs short.
- The holder of a premises sees a daily power line on their bank statement for exactly the kWh it drew,
  and nothing on a day it drew nothing.
- An unpaid bill shows as arrears, moves the premises first among whole premises, and never cuts it off or
  takes anything.
- Power bought through an intertie costs the utility its posted rate, and that money leaves the economy.
- A second source on a feeder supplies only what the cheaper one can't.
- A town's street lights are paid for by the kWh they draw.
- An author can make a place import power by writing one intertie row, with no code.
- Meter readings, per-appliance kWh, orders, enrollment, arrears and source settings survive a restart.
- Money that has no fraction reads exactly as before; computed amounts show hundredths.

## Cross-references

- Slates:
  - [energy-industry-slate](../slates/trades/energy-industry-slate.md);
  - [power-utility-slate](../slates/trades/power-utility-slate.md) (the reuse ledger);
  - [grid-slate](../slates/trades/grid-slate.md);
  - [fridge-design-pack](../slates/trades/fridge-design-pack.md) Parts 4–5;
  - [currency-slate](../slates/society/currency-slate.md) § *The hundredth*;
  - [demand-slate](../slates/society/demand-slate.md) § 6b;
  - [eternal-city-slate](../slates/world/eternal-city-slate.md) § 5, § 6k;
  - [daves-bar-slate](../slates/world/daves-bar-slate.md) § *The cellar, designed*;
  - [markets-slate](../slates/society/markets-slate.md) § *The engine's backstop is imports*.
- Subsystems: [energy.md](../subsystems/energy.md), [watershed.md](../subsystems/watershed.md),
  [electricity.md](../subsystems/electricity.md), [banking.md](../subsystems/banking.md),
  [parcel.md](../subsystems/parcel.md), [civics.md](../subsystems/civics.md),
  [scripting.md](../subsystems/scripting.md).
- Doctrine: [stewardship-doctrine.md](../stewardship-doctrine.md) § *The recurring-charge call* (Law 2);
  [measurement.md](../measurement.md) (the mirror); [design-lenses.md](../design-lenses.md) § 4.
