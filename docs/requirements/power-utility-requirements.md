# Power utility — requirements

**Kind:** feature
**Leads from:** kernel. The first consumers are, in this build, **Terminus's grid** (the Wharfside dam, the
city's two feeders and the up-country intertie this build adds beside the dam) and, in the next build,
**Market Street** (born on an intertie) and **the lounge's cellar** (a mana converter).
**Scope estimate:** six waves · 17 blocking-drive steps · packs: energy, water, arcana, terminus,
world-seed, platform, plus every pack that authors a price (the hundredth sweep) · ⚠ **a shared mechanism
changes**: money is stored in hundredths, so the plan carries a consumer census of every amount.

Power becomes a **good**: something a source makes in watts, a feeder carries, an appliance draws and a
meter counts in kilowatt-hours, and the utility bills it. Today the grid knows only whether its one
source is switched on. It doesn't know how much that source makes, how much anything draws, or what
anyone owes. The owner ruled this build comes first: power must be settled before parcels are granted,
because a parcel's author needs three answers. What am I connected to? What can I build to make my own?
What will it cost me? It is energy-industry **E1–E5**, plus the hundredth-of-a-zorkmid storage sweep,
which rides here because metered billing is the first thing that needs fractions.

Seeding slates:
- [energy-industry-slate](../slates/trades/energy-industry-slate.md): the model, the order, the cleanup.
- [power-utility-slate](../slates/trades/power-utility-slate.md): § *Power is a good*, § *The municipal
  layer*, and Law 2. **The reuse ledger is there.**
- [currency-slate](../slates/society/currency-slate.md) § *The hundredth*.
- [demand-slate](../slates/society/demand-slate.md) § 6b: build 1 of the order.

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
- **Disciplines.** No electricity discipline exists; `physics` is where `analyze grid` and `analyze power`
  sit.
- **Builds in flight.** None overlaps: place-rows, organism-sleep, hiring-mods and the soak fix touch no
  energy, parcel or billing ground. Hiring edits the `house` view, which this build only reads.

**Therefore what is genuinely new here is:**
- a source's output reaching the grid, and three new kinds of source (wind, sun, the mana converter)
  beside the dam;
- an appliance's rated draw;
- load against what a feeder's sources make, and shedding when load is higher;
- the kWh a premises draws, and the utility's daily bill with arrears;
- the import intertie, with a contracted capacity and a posted rate;
- several sources on one feeder, cheapest first;
- money in hundredths of a zorkmid.

## Goals

- Every source reports what it is making **in watts from its own physics**, and the grid uses that figure.
  - The dam: head × flow × η, so a dry season lowers it.
  - Wind: from the wind field, with a cut-in and a cut-out.
  - Sun: from insolation and sky exposure.
  - The mana converter: its node's rate × 0.40.
  - The intertie: its contracted capacity.
- Every appliance that draws from the grid has a **rated draw** in watts, and draws it only while it runs.
- A feeder knows its **load** (what is running) against its **supply** (what its sources make). When
  load is higher, premises are **shed** in the utility's posted order and restored when supply returns.
- Every premises on the grid has a **meter that counts kWh** over game time. An empty premises counts
  nothing.
- The **utility** bills each premises' day of kWh at its posted rate, from the account of whoever holds
  the premises, without the holder present. Unpaid bills become **arrears**: on the record a lender
  reads, and first in line when the feeder sheds. Never a disconnection, never the asset.
- A **street's lights** are a load like any other, and the locality is billed for them.
- An author writes **"this place imports power"** as a row: an intertie with a contracted capacity and
  a posted rate.
- A feeder may have **several sources**, and they supply cheapest first. The utility pays each source
  its rate for what it supplied. An intertie's payment **leaves the economy** to the central bank.
- Money is **stored in hundredths**: posted prices stay whole zorkmids, computed amounts are exact to the
  hundredth, and a line shows a fraction only when it has one.

## Non-goals

- **Fuel as a supply chain** (the colliery, the coal merchant, the oil works refining crude) → E6,
  energy-industry-slate.
- **Heat engines, the dynamo and a fuel power house as a source** → E7, steam-engine-slate.
- **Gas on a main** → E8, cooking-slate Part 7.
- **Vehicle fuel** → E9.
- **Market Street's intertie, its feeder, the lounge's mana converter row, and the shedding order inside
  one premises** (the lounge's TVs, then lights, then cooler) → build 2 of demand-slate § 6b, *Market
  Street and the cellar*. This build ships the source kinds and the rules they use.
- **Voltage, current and line loss on the grid** → nowhere, deliberately. It stays a stated abstraction
  (cleanup 11), and electricity.md is corrected to say so.
- **Durable cuts and the lineman's work orders** → power-utility-slate § *Left*.
- **The circuits inside a premises (breakers, Tier B)** → grid-slate Part 5.
- **The ownership fork** (an office, a corpo concession or a co-op) → power-utility-slate § *The
  municipal layer*. This build ships the municipal default: Terminus's utility belongs to its city.
- **A rate set by a regulator or a committee** → power-utility-slate. In this build, the utility posts
  the rate.
- **Naming the hundredth** → nowhere, deliberately. The community names it (currency-slate).
- **Battery charging billed separately** → nowhere. A charger is an appliance; its draw is on the meter
  like anything else.

## Placement

- **The energy system (`/system/energy`) owns** the source protocol, load, shedding, the meter, the bill,
  the intertie and the utility's rules. Sources live where their physics already lives:
  - the dam in the water pack;
  - the mana converter in arcana;
  - wind and sun in energy, since nothing else owns them.
- **Money's subunit is the kernel's**: currency and its rendering.
- **Terminus's content (the terminus and world-seed packs)** gets the intertie, the utility, the
  appliance draws and the second source on its main feeder.
- ⭐ **A second city needs no code**: its feeder rows, an intertie row or a source row, a utility row with
  a rate, and its premises' postures.

## Collisions

- **The Wharfside aqueduct house:** now one of two sources on the main feeder. Its owner is paid its
  posted rate for what it supplies.
- **The Terminus goods yards:** the up-country line comes in here (industrial, on the main feeder's
  `bank` node). ⚠ This is placeholder content. The intertie is one fixture, and it is generic.
- **The Wharfside intake pump** (asks ~98 kW of a 60 kW posture, overdrawn on purpose): it draws its
  posture's ceiling. Its premises can't take more than its posture whatever the feeder makes, and the
  posture rule is unchanged.
- **The infirmary's blood fridge and freezer:** the infirmary is the build's **essential** premises,
  never shed.
- **Duncan Hall's dorms:** one domestic premises with a charger in every room. The university, its title
  holder, pays the dorms' bill, and the students in it pay nothing. The meter is the boundary.
- **Street lighting:** Terminus's lights draw on the feeder at dusk, and the locality's treasury is billed
  by the utility. ⚠ University Avenue and the Counting Houses still pay the general store (cleanup 5);
  they move to the grid with the rest.
- **Every Terminus premises is held by the city**, so most bills are the city paying its own utility. That
  is honest and stays. The drive gives a premises to a person to show a person's bill.
- **Every authored price** (menus, fares, wages, shop prices, the 20z Arrival Note): stored × 100, read
  unchanged.

## The surface

### The command sheet

**No new verb.** This build changes what three readings say:

| command | changes |
|---|---|
| `analyze grid` (bare, in a premises) | adds the feeder's **load against supply**, this premises' **draw now** and **kWh today**, whether it is **shed**, and any **arrears** |
| `analyze grid` (on a pole or manhole) | adds **each source on the trace** and what it is making |
| `analyze power` (on a source) | every source kind answers it: the dam (unchanged), wind, sun, the converter, and the intertie (contracted capacity, carrying now) |
| `bank statement` | a **power bill** line per premises per day; amounts may show hundredths |

The utility's own takings and import costs show on `house book` for whoever runs the utility (unchanged
verb).

### The transcript

In a powered premises (the infirmary, Terminus), by day:

```
> analyze grid
This is an electric locality.
The infirmary is a commercial premises on terminus-main:avenue, and the line is live.
The feeder is carrying 41 kW of the 212 kW its sources are making.
This premises is drawing 650 W now, and has drawn 7.8 kWh today.
It is essential: the utility never sheds it.
```

On the pole at the avenue:

```
> analyze grid pole
The line runs clear back to its sources:
  the aqueduct house, making 180 kW (it supplies first, at 0.03 zorkmids a kWh);
  the up-country intertie, contracted for 250 kW and carrying none (0.08 zorkmids a kWh).
the line: bank → square → avenue → crossing
```

At the goods yards:

```
> analyze power intertie
The up-country intertie: contracted for 250 kW, carrying 0 kW now.
Power through it is bought at 0.08 zorkmids a kWh.
```

A dry week (the dam making 30 kW against 41 kW of load):

```
> analyze grid pole
The line runs clear back to its sources:
  the aqueduct house, making 30 kW;
  the up-country intertie, contracted for 250 kW and carrying 11 kW.
```

Overdrawn (the intertie limited to 5 kW, the dam making 30 kW, against 41 kW of load), in a shed shop:

```
> look
It is dark here.
> analyze grid
This is an electric locality.
Hallett's is a commercial premises on terminus-main:avenue. The line is live, but this premises is shed:
the feeder is carrying 35 kW against 41 kW asked of it.
It comes back when supply returns.
```

The next morning, the holder of a premises:

```
> bank statement
...
2 Thawmonth   Terminus Power — 12.4 kWh at Hallett's, at 0.15     −1.86 zorkmids
```

When the account can't cover it:

```
2 Thawmonth   Terminus Power — 12.4 kWh at Hallett's, at 0.15     unpaid: 1.86 in arrears
> analyze grid
...
This premises owes the utility 1.86 zorkmids. Until that is paid it is shed first when the feeder is short.
```

An empty premises (nothing running all day): no bill line.

Money that has no fraction is unchanged: `3 zorkmids`, `20 zorkmids`.

### What others see

- When a feeder sheds, everyone in a shed premises sees its lights go out (`The lights go out.`). When
  supply returns, they see them come back (`The lights come back on.`).
- A shed street goes dark at dusk the way a street the treasury can't fund already does.
- No message is broadcast beyond the premises.

### Names

| name | where a player or author reads it |
|---|---|
| **intertie** | the import fixture and its row: *the up-country intertie* |
| **rate** | the posted price per kWh, of a utility or a source. ⚠ Not "tariff", which is the shipped service price list |
| **draw** | an appliance's rated watts, and a premises' draw now |
| **load**, **supply** | what a feeder carries against what its sources make |
| **shed** | a premises dropped for want of supply |
| **essential** | a premises the utility never sheds |
| **arrears** | an unpaid bill |
| **Terminus Power** | Terminus's utility, a business of the city |
| **mana converter** | the arcane source (not "generator"; nothing makes mana) |

### Defaults and settings

- **Terminus Power's rate: 0.15 zorkmids a kWh.** At about $1 a zorkmid this is the real retail price.
- **The aqueduct house's rate: 0.03.** The **intertie's: 0.08**, about a real wholesale price, posted on
  its row.
- **The intertie's capacity: 250 kW.** That covers all of Terminus's load with the dam stopped.
- **Appliance draws** are real rated figures on each row:

  | appliance | draw |
  |---|---|
  | an electric light | 60 W |
  | the blood fridge, while its compressor runs | ~150 W |
  | the walk-in cooler | ~600 W |
  | a charger, while charging | ~10 W |
  | the intake pump | up to its posture |
  | a street light | 100 W a street |

- ⭐ **The default shedding order** (grain; a utility posts its own, and the polity may change it):
  1. premises in arrears;
  2. commercial;
  3. domestic;
  4. street lights, junior streets first;
  5. industrial.

  An **essential** premises is never shed. Within a class, the premises connected last sheds first.
- **The bill settles once a game day**, at midnight, for the day's kWh. A day's arrears are collected
  first the next day.
- **Settings unchanged**: the posture ceilings and the storm fault rate.

### Costs and who may

- **Who pays:** the holder of the premises' title, from their account, without attending.
  - If the account can't cover the bill, the unpaid part becomes arrears.
  - ⚠ Never disconnection, and never anything taken (Law 2 rule 3; the owner chose *arrears + sheds
    first*).
- **What a premises pays for:** kWh only. No standing charge, connection fee or minimum (Law 2 rule 1).
- **The utility pays each source** its rate for the kWh it supplied.
  - The dam's owner is paid into its account.
  - **The intertie's money goes to the central bank and leaves the economy** (the owner: *central bank,
    a sink*). That makes local generation worth building.
- **Who posts a rate or an order:** the utility's operator, by its row. A regulator and a committee are
  later builds.

### What happens on its own

- **Dispatch:** sources supply cheapest first; the next one takes up what the cheaper can't make. This
  is re-read whenever a source's output changes (river flow, wind, sun) or load changes (an appliance
  switched, dusk).
- **Shedding:** when load exceeds supply, premises drop in the posted order until load fits; they are
  restored, last-shed first, as supply returns. This is announced only inside the premises.
- **Metering:** a premises counts kWh while anything in it draws. It is reconciled when read and at
  midnight, never by a sweep through empty premises.
- **The bill** settles at midnight for every premises that drew anything.

### The author's surface

The rows an author writes. Field names are the plan's; these are the facts each row states:

| row | states |
|---|---|
| an **intertie** | its place, its contracted capacity, its rate, its owner |
| a **feeder** | its **sources** (a list, where today there is one) and its nodes, as now |
| a **wind** or **sun source** | its swept area or panel area, its efficiency |
| a **mana converter** | its node |
| an **appliance** | its draw |
| a **utility** | its name, its rate, its shedding order (or the default), its owner, the feeders it serves |
| a **premises** | essential, or not (in its parcel claim, beside its posture) |
| a source that sells power | its rate |

### The screen

None. Readings and the bank statement are text, and the existing cards show them unchanged.

## Surface decisions

### Unpaid bills: arrears, and first to be shed
The debt accrues, it is on the record a lender reads, and the premises moves to the front of the shedding
order. It loses power only when supply is short. *The owner, choosing it over arrears-only and over
disconnection.* Law 2 caps non-payment at credit and comfort; this costs comfort only when it bites,
and never spoils a fridge on a normal day.

### Import money leaves the economy
An intertie is power bought from beyond the map, and in a conservation economy the central bank is the
rest of the world, so the payment is a sink. *The owner.* This settles markets-slate's open *"maybe a
sink"* for power. Imports drain money, so building a source is an investment (import substitution,
lens 6).

### Terminus gets an intertie beside its dam
The intertie's first consumer is in this build: an up-country line into the goods yards on the main
feeder. That exercises import, multiple sources and dispatch on content that already ships. *The owner.*
Market Street's own intertie follows in the next build.

### Dispatch is cheapest first
Lens 1 decided it: economic dispatch is how real grids run, and it is derivable from the posted rates.
The dam supplies first and the intertie tops it up. An author reasoning about a windmill can predict
when it will run.

### Shedding drops whole premises, never single appliances
Lens 1: a utility cannot reach inside your walls; it drops a feeder section or a meter. Choosing which
appliance goes first belongs to whoever owns the circuits, so it is a premises with its own source
(the lounge) and ships with it in the next build.

### The default shedding order, and *essential*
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
shape, and a day's line on the statement is legible. A monthly bill is grain a utility could choose
later.

### The rate is a "rate", not a "tariff"
`Tariff` already names the service price list, so a second meaning would collide (R6).

### Wind and sun ship now, with no content row
The energy-industry ruling put them in E1: an author must know before parcels are granted what they can
build to make their own. Their drive stages one each in the test world. The mana converter ships the
same way, and its first row is the lounge's, next build.

### The hundredth rides here
Demand-slate § 6b put it here: a 12.4 kWh day at 0.15 is 1.86 zorkmids. Without a subunit, every bill
rounds to a lie.

## Lens pass

1. **Pedagogy** (dominant).
   - Power against energy: kW on the feeder, kWh on the meter.
   - Base against peak load, and why a grid sheds.
   - Every source a real formula: ρgQhη, v³, insolation, the converter's 0.40.
   - Economic dispatch.
   - A grid is a natural monopoly, so its rate is a cost of service.
   - The bill teaches what a fridge actually costs to run.
2. **Expression.**
   - Every source, carrier and consumer is a row; a second city is rows; "this place imports power" is
     one row.
   - **Constant:** the physics and Law 2. **Variable:** what an author builds, where, and at what rate.
3. **3a Immersion and 3b participation.**
   - 3a: shedding is real darkness in a real shop; a dry season is felt in the city's import bill.
   - 3b: the utility's operator, the source owner and the meter's holder all have a stake. The polity
     can repost the order, the rate or the ownership.
   - **Gap:** no player job yet. The lineman, meter reader and dispatcher wait on later builds.
4. **Values.** Who goes dark first is a moral order, posted in advance and never decided at the moment.
   Non-payment costs comfort only when supply is short. Both are grain a polity may change; Law 2 is the
   invariant.
5. **Continuity.** The source column is the epoch ladder. Lamp oil and the grid still answer the same
   street-lighting commands. An off-grid premises with its own windmill answers `analyze grid` the same
   way.
6. **Economy.**
   - Produces watts and kWh.
   - Consumes flow, wind, sun, mana or an import.
   - Premises pay per kWh; the utility pays its sources; imports drain to the central bank.
   - The demand was there first: every powered appliance.
7. **Governance.** A utility judges a person when it prices or sheds them.
   - Criterion: metered use at a rate posted equally to all; shedding by a class order posted in advance.
   - Appeal: none in this build. The regulator is a gap, recorded in power-utility-slate.
   - Tier: rate and order are C (the polity's), Law 2 is entrenched.

## The drive

### Blocking drive

Run in Terminus on a fresh world, unless marked *test world*. Each step is tagged **pace · assertion**.

1. **instant · player.** In the infirmary, `analyze grid`: the feeder's load and supply, the premises'
   draw now, *essential*.
2. **instant · player.** At the avenue pole, `analyze grid pole`: both sources, the dam making real kW at
   today's flow, the intertie carrying none.
3. **instant · player.** At the goods yards, `analyze power intertie`: contracted 250 kW, carrying 0,
   rate 0.08. **Then `look` there by day and at night**: the fixture and its place are lit, or honestly
   dark.
4. **instant · staged.** Give a test player title to one commercial premises (Hallett's). Switch its
   light on. `analyze grid` there: draw 60 W.
5. **short · player.** Jump six game hours. `analyze grid`: kWh today is about 0.36. A premises with
   nothing running shows 0.
6. **short · player.** Jump past midnight. The test player's `bank statement` shows the power line in
   hundredths. The empty premises' holder has no line. The utility's `house book` shows the takings.
7. **staged.** Lower the river's flow (a dry week): the dam's output falls below load. `analyze grid
   pole`: the intertie carries the difference.
8. **short · player.** After the next midnight, the utility's book shows the import cost and the central
   bank's ledger shows it received. The dam's owner was paid for the dam's share.
9. **staged.** Limit the intertie to 5 kW: the feeder is overdrawn.
   - Commercial premises shed first (Hallett's goes dark; `look` says so).
   - The infirmary stays lit and its fridge stays cold.
   - `analyze grid` in Hallett's says *shed*.
10. **instant · staged.** Restore the intertie: shed premises return, last-shed first, and the lights come
    back.
11. **staged.** Empty the test player's account and jump past midnight. The bill is arrears; `analyze
    grid` reports them.
12. **staged.** Make the feeder short by less than Hallett's draw: Hallett's, in arrears, sheds before
    any other commercial premises. Pay it off (`pay`), and it is no longer first.
13. **short · player.** At dusk the street lights draw on the feeder. After midnight the locality's
    treasury has paid Terminus Power for the street-lighting kWh. University Avenue's lights no longer
    pay the general store.
14. **instant · staged.** `sever` the line at the avenue pole: downstream premises draw nothing and their
    meters stop. `splice` it: they resume.
15. **restart.** Reboot the world. The test player's arrears, today's kWh at Hallett's and the
    intertie's capacity read back the same.
16. **instant · staged.** *Test world:* one wind source, one sun source and one mana converter each on a
    feeder; `analyze power` on each gives watts from its physics. At night the sun source makes nothing;
    a staged calm stops the wind source.
17. **instant · player.** Money: a 3z drink's receipt says *3 zorkmids*, a new character's Arrival Note
    is 20 zorkmids, and a balance from before the sweep reads the same.

(17 steps; steps 16 and 17 are the source kinds and the hundredth.)

### Soak drive

1. **span.** A season of river flow: the dam's output follows the season week by week, and the intertie's
   share rises in the dry months. The utility's import cost per week tracks it.
2. **span.** A month of bills: one power line a day for every premises that drew, none for the empty ones,
   and no premises ever disconnected.
3. **span.** A sun source over a season's day length: its daily kWh follows the sun.

## Acceptance criteria

- A person can read, in any premises on the grid, what the feeder is carrying against what its sources
  make, what that premises is drawing, and what it has drawn today.
- Every source on a feeder can be read for what it is making, and the figure moves with its physics: less
  in a dry season, none from the sun at night, none from the wind in a calm.
- When load exceeds supply, premises go dark in the posted order, essential premises never, and come back
  when supply returns.
- The holder of a premises sees a daily power line on their bank statement for exactly the kWh it drew,
  and nothing on a day it drew nothing.
- An unpaid bill shows as arrears, moves the premises first in the shedding order, and never cuts it off
  or takes anything.
- Power bought through an intertie costs the utility its posted rate, and that money leaves the economy.
- A second source on a feeder supplies only what the cheaper one can't.
- A town's street lights are paid for by the kWh they draw.
- An author can make a place import power by writing one intertie row, with no code.
- Meter readings, arrears and source settings survive a restart.
- Money that has no fraction reads exactly as before; computed amounts show hundredths.

## Cross-references

- Slates:
  - [energy-industry-slate](../slates/trades/energy-industry-slate.md);
  - [power-utility-slate](../slates/trades/power-utility-slate.md) (the reuse ledger);
  - [grid-slate](../slates/trades/grid-slate.md);
  - [currency-slate](../slates/society/currency-slate.md) § *The hundredth*;
  - [demand-slate](../slates/society/demand-slate.md) § 6b;
  - [eternal-city-slate](../slates/world/eternal-city-slate.md) § 5, § 6k;
  - [daves-bar-slate](../slates/world/daves-bar-slate.md) § *The cellar, designed*;
  - [markets-slate](../slates/society/markets-slate.md) § *The engine's backstop is imports*.
- Subsystems: [energy.md](../subsystems/energy.md), [watershed.md](../subsystems/watershed.md),
  [electricity.md](../subsystems/electricity.md), [banking.md](../subsystems/banking.md),
  [parcel.md](../subsystems/parcel.md), [civics.md](../subsystems/civics.md).
- Doctrine: [stewardship-doctrine.md](../stewardship-doctrine.md) § *The recurring-charge call* (Law 2).
