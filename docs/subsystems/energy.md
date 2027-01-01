# energy — the realm's power economy, end to end

The `/system/energy` pack: turning a source into power, moving it to where
people are, letting a place consume it — and, where power crosses from one
pen to another, somebody paying for it. It ships two epochs at once, and the
fiction it is about is that **the same civic service (street lighting) burns
lamp oil in a frontier town and draws grid power in the city**, the visible
sign of a place developing being which one it is.

⭐⭐ **Power is a good.** A source makes it in **watts**, a feeder carries it,
an appliance draws it, and a meter counts it in **kilowatt-hours**. A
utility prices it, sheds it when the feeder is short — by consent first —
and bills it across a pen. And because the platform reads every appliance,
three things real grids mostly cannot do yet are true here: **you see your
own use appliance by appliance** (the mirror), **you decide what goes dark
first** (demand response), and **the price tells the truth about scarcity**
(the moving rate). The lesson is the one real grids are fighting over: the
technology exists, and the questions are consent and incentive.

Seeding design: [grid-slate § Part 5](../slates/trades/grid-slate.md),
[power-utility-slate](../slates/trades/power-utility-slate.md),
[energy-industry-slate](../slates/trades/energy-industry-slate.md) (E1–E5).

## The two epochs

- **Combustion** — a town funds street lighting, buys real **lamp oil**
  (`trade-fuel`: a `bulk` material + an `oil-cask`/`lamp-oil-cask` good, made
  by an **oil works** outfit in the Terminus goods yards), and burns it a
  street-night at a time out of a **`FuelStore`**. A store run dry darkens the
  junior streets first, the way a short treasury already does.
- **Electric** — a public **grid**: sources (the Wharfside aqueduct house, the
  up-country intertie), **feeders** over the streets, a **meter** at each
  premises, and a **utility** that sells what the feeders carry. A place is
  powered because a line reaches it, a source is making something, and its
  premises is not shed.

`analyze grid`'s bare reading names a locality's **derived epoch**: electric
if a feeder reaches it, oil-lit if it burns oil, off-grid if neither — no
"tech level" field anywhere.

## Sources — the `PowerSource` protocol

⭐ **Every source reports what it is making, in watts, from its own physics,
and the grid uses that figure.** A source composes the kernel's
`PowerSourceMixin` (`lib/supply/PowerSource.ts`) — a kernel protocol because
the composers live in three packs with no common ancestor:

| method | asks |
|---|---|
| `outputW(nowS)` | watts it is delivering now; `0` when it makes nothing (*generating* is `outputW > 0`) |
| `capacityW(nowS)` | the most it can make — the *"of the 10 kW it can"* — or `null` |
| `getRate()` | zorkmids a kWh of it costs (a plain number) |
| `powerPayee()` | `pen` (whoever holds title to the row's path) or `beyond` (the money leaves the realm) |
| `supplyReport(nowS)` | everything `analyze power` prints — so the reading never asks what kind of source it is |

The defaults refuse: no output, no stated capacity, and a source that has
not worded its own report throws. `MixinApi.isPowerSource` narrows. It is
**not** `WaterPoweredMixin` (the hydraulic take a mill reads off a weir —
*what would this flow make*; a source answers *what is it delivering*), not
the driven side (`PoweredMixin`), and not `ManaPowered` (a device spending τ
for itself).

| source | pack · class | physics |
|---|---|---|
| **hydro** | water · `HydroStation` (a `ControlStructure` fitted to feed a grid) | `ρ·g·h·Q·η` off the arriving flow (`WatercourseCatalogue.flowAt`), so a dry season lowers it — see [watershed.md](./watershed.md) |
| **the intertie** | energy · `Intertie` | its `contractedW`, always: dispatch, not the intertie, decides how much the grid takes. Its rate is its `importPrice`; its payee is `beyond` |
| **wind** | energy · `WindSource` | `½·ρ_air·A·v³·η` at its own place's wind (`BiomeApi.resolveWindFor`), nothing below `cutInMs` or above `cutOutMs` (furled), never above `ratedW` |
| **sun** | energy · `SunSource` | noon irradiance (`light.solar.noonIrradianceWm2`) × the sky factor at its latitude × (1 − cloud) × its place's sky exposure × area × η, never above `ratedW`: nothing at night, less under cloud, nothing indoors |
| **the mana converter** | arcana · `ManaConverter` | `fedTauPerHour` × 1 kJ/τ ÷ 3600 × `efficiency` (0.40), never above `ratedW`. Nothing makes mana: what it is fed is a figure on its row (arcane science: *there is no such thing as a mana generator*) |

Every source is a fixture `Thing` row. A second city — or a parcel that
wants its own power — writes source rows; no code.

## Feeders, under a city's own extent

`Feeder` is a data Idea: a trunk names its **`sources`** (a list of source
row paths, cheapest-first ordering left to dispatch), an ordered chain of
**`nodes`** `{name, at, buried}` down the streets, and a spur names
`branchesFrom` and no sources. ⭐ **A city's grid rows sit under the city's
own extent** — Terminus's are `/world/terminus/idea/grid/terminus-main`,
`…/terminus-mayfield` and its utility `…/terminus-power` — so whoever holds
the city holds its grid's pen. The catalogue finds them **by branch, under
any root**: one scan of every row through `/idea/grid/`, keeping each by its
class (`Feeder` or `Utility`) — the material library's rule, never an
allowlist of roots.

`GridCatalogue` (singleton Idea) compiles every feeder once into:

- the **downstream set** per node (a cut's blast radius, spanning spurs);
- the **trace** chain up to the trunk's sources;
- the street→node map;
- the resolved sources (narrowed with `MixinApi.isPowerSource`) and a **cache
  of each one's `outputW`, rate and payee**, re-read on a **game-hour tick**
  (river flow, wind and sun move with no event to hang a recompute on) and
  whenever a source's own setter changes what it can supply;
- the utility serving each trunk, stood up as the grid compiles (a trunk
  with no utility has no rate and is a recorded compile problem).

A consecutive node pair whose streets no exit joins is a **compile problem**
recorded (never a throw) and its downstream goes unreachable — *a line may
not leave the road*.

⚠ **The compile is lazy and must run post-install** — warming it from an
`onCreate` races the street hydration and caches a broken grid. It runs on
the first real read (an appliance resolving its meter, the dusk settle,
`analyze grid`, `power`).

## Draw and load

⭐ **Every appliance that draws has a rated draw, and draws it only while it
runs.** `GridPoweredMixin` (pack `lib/`, over the kernel `PoweredMixin`)
carries **`drawW`** — the rated watts, authored on the row — and asks its
composer one hook, **`wantsPower()`**:

| appliance | wants power while | draws |
|---|---|---|
| a place's own lights (`lighting:`, no appliance) | whenever the place stands | its spec's `drawW` — one line, *the lights* |
| `ColdStore` (a fridge, a freezer) · `ColdRoom` (a walk-in) | always | `drawW × climateDuty()` — what the compressor is doing: 1 while the interior is above the setpoint, `leak ÷ capacity` while it holds |
| `Charger` | a battery on it is not full | its `drawW` (~10 W) |
| `ElectricPump` | switched on | no `drawW`: its premises' posture ceiling (the Wharfside intake) |

`postedDrawW()` is what dispatch plans over (it does not drop when supply
drops, or shedding would flap); `drawNowW()` is that figure while powered.
⭐ **The posture still caps a premises**: its load is `min(Σ draws, its
band's ceiling)` — `energy.band.domesticW` · `commercialW` · `industrialW`.

⭐⭐ **A fixed light is a property of the place, not an appliance**
(alpha-places W10; light.md § *A fixed light is a PROPERTY of the place*).
A room states its lights once — `lighting: { flux, drawW, detail }`, on
its premises kind where one exists (Market Street's `premises`,
Saxonberg's `limestone-hall`: one fitting's worth, 800 lm and 60 W) and on
the row where it differs (the Buttonwood's three pendants: 2,400 lm,
180 W). The ledger books it in `postPlace` as **one line on the premises'
meter, *the lights*** (`LIGHTS_LINE`; plural whatever the count, so *the
lights go out*), capped by the posture like any draw; every lit place of a
premises is that one line, ordered and shed together, and `power order
lights 1` names it. Whether they burn is the kernel `MeterKeeper`'s
`lightsLiveAt(place)` — the ledger reads the grid's one gate
(`GridCatalogue.lineLiveSync`: off the grid no; a premises on its own
source while it makes anything; else an energized feeder) for the lights
line, live on every read, and books the place the first time it is asked.
⚠ The bill did not change in kind: the same watts post on the same meter,
named *the lights* instead of each fitting's name. The `ElectricLight`
class and its `electric-light` kind are **retired** — no fixed fitting is
an object, and a light a verb binds (a lantern, a candle) is a fire's.
⏸ Deferred: a room light switch (darkness as a player's act).

A **street** is a load too: a grid street's `lighting` spec states a
`drawW` (100 W in Terminus) that the grid posts at dusk and drops at
sunrise, in the `streets` class.

## Dispatch and the moving rate

`Dispatch` (pack `lib/`, a pure value class) plans one supply at an instant:
**cheapest first** — the next source takes up what the cheaper ones cannot
make — and names the **marginal** source, the dearest one carrying anything.
It is rebuilt on **load events** (an appliance switched, moved or standing up;
dusk; sunrise; `sever`/`splice`; an order, enrollment, arrears or title
change) and **source events** (the hour tick; a setter).

⭐ **The rate follows the marginal source.** A `Utility` (a `Business`
subclass, `source/idea/Utility.ts`) posts its `pricing`:

- **`moving`** (the default) — the marginal source's rate + the utility's
  `margin`. Terminus Power: the aqueduct house alone, 0.03 + 0.12 =
  **0.15** zorkmids a kWh; with the up-country intertie supplying,
  0.08 + 0.12 = **0.20**;
- **`flat`** — its `flatRate`, whatever the sources cost;
- **`free`** — no cost at all (`power` drops the cost column).

A node is **energized iff** its trunk's supply is above zero **and** no cut
lies on the path from the trunk to it — all sync, so a cut is felt the same
second. `supplyStateAt` answers the kernel's `SupplyState` words: `cut`,
`dry` at zero supply, and ⭐ **`overdrawn` for a premises shed whole** for
want of supply.

## Shedding — by consent first, nothing immune

When a feeder cannot carry what is asked, `Dispatch` sheds until it can. ⭐
**Shedding is a gate, not a switch**: `GridPowered.isPowered()` reads the
plan, so a shed lamp's own switch is untouched and, restored, it is whatever
it was.

1. **Posted loads of enrolled premises**, round by round — every enrolled
   premises' first choice across the feeder, then every second choice, the
   biggest draw first within a round. Each kWh shed this way is **credited**
   at the rate in force when it was shed.
2. Then **whole premises**, in the utility's posted `order`. The default
   classes: **premises in arrears** (whatever their posture) · commercial ·
   domestic · the street lights (junior streets first — their seniority was
   written in advance) · industrial. Within a class, **the premises drawing
   the most sheds first**, so the fewest go dark. A premises the order
   **names** leaves its class and sheds at its named place — Terminus Power
   names the infirmary last.

⭐ **Nothing is immune.** At zero supply every premises on the feeder is
shed, a named-last one included; a premises that must stay up keeps its own
backup source. Restoration is the same computation with more supply. A shed
interval joins the meter's bounded ring, so `poweredTrajectory` warms a
fridge correctly across it.

The holder posts the premises' **order** (`power order`) and opts in or out
(`power enroll` / `power withdraw`); nothing enrolls a premises by default.
A claim may seed both (`powerOrder`, `demandResponse` on the title row), and
**both clear when the title changes hands** — consent belongs to a holder,
not a building.

What people see stays inside the premises: everyone in a shed appliance's
place reads `The charger goes out.` / `… comes back on.` (a place's own
lights: `The lights go out.`), and a premises
shed whole `The lights go out.` / `The lights come back on.` Nothing is
broadcast beyond it.

## Own source and backup

A premises' claim may name its own **`powerSource`** (a source row's path,
the `waterSource` shape — see [parcel.md](./parcel.md)):

- **alone** — no feeder: the premises runs on its own source, and when that
  source runs short it sheds **its own posted order** (no enrollment, no
  utility), then goes dark whole. `power enroll` there is refused: *The
  cellar isn't served by a utility; it runs on its own source.*
- **as a backup**, beside a feeder — it draws from the feeder normally, and
  while the utility sheds it whole or its line is cut or dark, its own source
  carries it, shedding its own order if short. Loads the utility shed singly
  from an enrolled premises are not picked up — the premises sold them. kWh
  drawn on a backup are counted (`unpricedKWh`) and never priced.

A *supply* is either a trunk or one premises' own source, and
`GridCatalogue` answers which one carries a premises now
(`isOnOwnSupplySync`, `ownSupplyOf`); everything downstream — the plan, the
meter, `isPowered` — is the same code. An own-source premises still declares a posture (the cap).

## The meter and the mirror

⭐ **The meter is the boundary.** Consumption resolves to the **covering
parcel**, never by walking the interior: `ParcelApi.powerOf(path)` →
`{ band, feeder, source, parcel, premises }`, where `premises` is the extent
of the first row on the walk that declares a band, a feeder or a source. An
appliance's place is metered against its premises; a `ColdRoom` (a
Location) is metered against itself. ⭐ **A composer that moves re-resolves**:
a charger bought at the store is powered by the dorm it is carried to.

`PowerLedger` (`source/idea/PowerLedger.ts`, a registrar singleton at
`/system/energy/idea/meter/power`) keeps one **`PowerMeter`** (pack `lib/`,
a value class) per live premises and files each as a **`power-ledger`**
document — the `WaterLedger` shape, no new collection. An appliance whose
state changes **posts**: the ledger re-reads that one loaded place's grid
appliances and books them by `(place, line)`, where `line` is the
appliance's template path — so three chargers of one row are **one line,
*the chargers*** — and a lit place adds its own lights as the line *the
lights* (§ Draw and load). A place that unloads leaves its entries standing; the
book **accrues** `[lastS, now]` at the draws, rate and shed state that held,
when read and at midnight — **never a sweep through empty premises**. A
**roll** lists the extents with a live book, so a restart and the settle
reach every premises that drew and none that did not. Nothing is lost at a
restart: the clock pauses and each book carries `lastS`.

⭐⭐ **The mirror.** The holder of a premises reads its draw now, its kWh
today and their cost **appliance by appliance**, its order, its enrollment
and any arrears. **Nobody else sees the breakdown**: the utility, the polity
and visitors see only the meter total and the shed state. That is
[measurement.md](../measurement.md)'s rule — *the feed hides the
measurement; the mirror shows you* — and an entrenched one.

## The `power` verb — Terminus Power's app, over the kernel `MeterKeeper` seam

⭐ **`power` is an app's verb** (owner ruling 2026-12-03: *"app, works from
anywhere, free from the Exchange"* — a meter is not a person's innate
concern). The kernel class **`PowerApp`** (`platform/idea/PowerApp.ts`, the
`BankApp` shape) affords the view through `self`; Terminus Power publishes
one as two rows in the terminus pack — the App row
`/world/terminus/idea/app/power` (`appName: Terminus Power`) and the free
store listing `documents/apps/terminus-power.app-listing.yaml` (`publisher:` the utility's
row). `apps install terminus-power` puts it on your line — installing is
buying, and at 0 it costs nothing — and it reaches you wherever your line
does ([exchange.md](./exchange.md)). Without it, `power` gets the platform's
answer for an app's verb you don't run: *Terminus Power isn't on your line —
`apps install terminus-power` puts it there.* A second utility's app is two
more rows.

The view (`platform/cmd/energy/power.yaml`) and its four controllers
(`platform/idea/cmd/energy/`) are the **platform's**. No kernel class may
name a pack's view, so the pack answers through a kernel protocol,
**`MeterKeeperMixin`** (`lib/supply/MeterKeeper.ts`) — the `analyze` ↔
`Reading` split, one verb over. The kernel finds a keeper by its row's
branch (`<root>/idea/meter/<kind>`); `ReadingCatalogue` keeps that roster
beside the readings and stands a keeper up on use (`meterKeeper('power')`).

| command | the keeper's one method |
|---|---|
| `power` | `meterFor(giver, where)` → a plain-data `MeterView` (header, lines, order, enrollment, arrears, carried credit, billing word) |
| `power order` · `power order <appliance> <place>` · `… off` | the same read, or `placeInOrder(giver, where, word, position)` |
| `power enroll` · `power withdraw` | `enroll` · `withdraw` |

**Which meter — from anywhere.** Every form takes `--at <premises>`, and the
controller hands the keeper a `MeterWhere` — the place the giver stands in
and the `--at` words, as typed. The ledger decides (`resolve`):

1. `--at` words name one of the metered premises the giver holds, by its
   name words (`GrammarApi.nameAmong`; the extent's leaf answers too) —
   none → `no-such-premises`, a tie → `which-meter`;
2. else the premises the giver stands in, **if its title admits them**;
3. else the **only** metered premises they hold, wherever they stand;
4. several → `which-meter`: *You hold more than one meter: the general
   store · the cottage. Say which with --at.*;
5. none → *This isn't your meter.* standing in somebody else's premises,
   else *There's no meter here.*

"Metered premises you hold" is a forward read: `AccessApi.heldExtents`, each
extent that is itself a premises on a meter (`ParcelApi.powerOf(e).premises
=== e`, on a feeder or its own source, not off-grid) and admits the giver.
A parcel held under someone else's metered premises (a leased dorm room) is
not a meter you hold — the dorm's meter is the city's.

The keeper decides everything else too — whose meter it is
(`AccessApi.canAtPath` against the premises' title), what a word names
(`GrammarApi.nameAmong` over the meter's own lines), whether a utility serves
the premises. The controllers render. `MeterView.billing` is `billed` ·
`not-billed` (inside the utility's pen: the cost is shown and marked *not
billed*) · `free` (no cost column). Refusals are reason rows: `no-meter` is
the platform's (it must word itself with no keeper installed);
`not-your-meter`, `which-meter`, `no-such-premises`, `no-such-load`,
`bad-position`, `already-enrolled` and `no-utility` are the energy pack's
(`documents/reasons/`). ⚠ The `which-meter` and `no-such-premises` wordings are
the build's proposal, pending the owner's ruling.

## The midnight settle and the pen rule

⭐⭐ **Money follows the pen.** Whoever authors a city authors its dam, its
lines and its buildings; a bill from Terminus to Terminus moves money in a
circle. So *whose pen* is one read everywhere — the title holder of a path
(`ParcelApi.ownerOf`): of a premises' extent, of a street, of a source's
row, of the utility's row — and **money posts only when the two differ, or
the utility's `billsOwn` is set**. Inside one pen the physics stays honest
(the meter counts, the rate moves, shedding happens) and nothing posts.

`PowerLedger` runs a **`cron` at 00:00**, idempotent per day and caught up
on load. Per live book across a pen:

1. **arrears first** — if the holder's account covers the whole of what is
   owed, one leg (*Terminus Power: arrears paid for the general store*) and
   the arrears row is repaid;
2. **the day's bill** — Σ each kWh at the rate when it was drawn, rounded
   **once** to the hundredth; one `payTerms(…, 'utility')` leg if the account
   covers it (*Terminus Power: 12.4 kWh at the general store*), and if it
   does not, **nothing posts** and the whole bill becomes arrears;
3. **the credit** — the day's demand-response kWh at the rate then in force,
   a leg the other way. A credit the utility cannot pay is carried on the
   book and shown by `power`.

Per trunk: a source in another pen is paid its rate × the kWh it supplied
(a `utility` leg); an intertie's kWh × `importPrice` is `BankingApi.drain`
— the **sink** — pen or no pen. A book with nothing accrued posts nothing
and leaves the roll; an empty premises gets no bill line. A `free` utility
posts nothing. ⭐ *"Covers"* is learned by **attempting** the charge, never
by peeking (privacy-holes, 2026-12): a person's balance is theirs, and the
settle runs as no one (a `cron` with no `system:` — a pack may not name
one, nor elevate), so `payIfCovered` calls `payTerms` and maps the bank's
`insufficient-funds` refusal to *did not cover*. The payer resolves by holder kind: a person's primary
account, a Business's operating account, a locality's treasury (street
lighting). ⚠ A holder with **no account** (a group) across a pen is a
recorded authoring diagnostic at every settle — never a silent skip.

⭐ **Who pays is the ground's to say** (alpha-places, the owner 2026-12-12:
*"treasury pays"*). A title claim's **`powerPayer`** names the account owner
a premises' bill goes to — `/compact/executive/organization/treasury` for the Treasury (the one
state account), a house's path for a house — inherited down the parcel walk
like `feeder` (`ParcelApi.powerOf(…).payer`), so a city declares it **once**
on its own parcel. Nothing named up the walk: the title holder pays, as
above. The named payer is billed, owes the arrears and earns the credit;
the holder is never touched. The pen rule still decides *whether* a bill
posts. **Saxonberg** names the Treasury on `/world/saxonberg` (the platform
manifest), and its Compact Utility sets `billsOwn`, so the executive's own
premises are billed too: each midnight the Treasury pays the utility for
the capital's day, and the utility pays the intertie's import out of it —
Treasury → utility → beyond, a leg each on the ledger. The streets already
bill Saxonberg's treasury, which is the Treasury. A Treasury short of a day
carries the arrears itself. Market Street and Terminus name no payer.

The utility's operator reads its side on **`house book`**: one `power: …`
line per leg of the latest settle (`BankingApi.latestDayOf`, worded from the
payee's side by `LedgerEntry.bookLineFor`), and arrears owed to it under
**Receivables:** (`arrears: the general store, 2.06`). See
[banking.md](./banking.md).

### Arrears — never a disconnection

An unpaid bill is an **`arrears`** instrument on the `contracts` collection
([credit.md](./credit.md)): one open row per debtor × premises × utility,
added to by each unpaid day, collected **whole** at the next midnight the
account can cover it. It is on the record a lender reads, it moves the
premises into the **first** shedding class, and `power` says so. ⚠ Never a
disconnection, never the asset (Law 2 rule 3).

## The intertie's sink

*"This place imports power"* is **one row**: an `Intertie` with a
`contractedW` and an `importPrice`, named among a trunk's `sources`. Its
price is the importer's content, as any import's is (markets-slate). Its
payee is `beyond`: what the utility pays for imported kWh **leaves the
economy** to the central bank, at the import price on the row. Terminus's
is **the up-country intertie** in the goods yards: 250 kW at 0.08, enough to
carry the city with the dam stopped. On a good day it stands idle; in a dry
week it carries the difference and the rate rises to follow it.

## The cut and the pole

- **The cut is the one piece of grid state** (`sever`/`splice` on a
  `LineAccess` write it). ⚠ Cuts are **in-memory/transient** — a reboot
  re-energizes the grid; durable cuts matter only to the deferred lineman
  work-order economy. `GridCatalogue` records each with a game-time stamp
  (`cutSince` + a bounded `outages` ring) and publishes `poweredTrajectory`,
  a 0/1 trajectory an appliance's envelope integrates — so a cut and a
  splice warm and re-cool a store correctly even if nobody watched.
- **`LineAccess`** — a pole/manhole on a node; affords `sever` and the
  kernel `splice` (the `Spliceable` protocol, one splice for a pole and a
  rope); an overhead one faults in a storm (`energy.stormFaultRate`), a
  buried one is storm-safe. ⭐ **SPARSE, not one-per-street**: it is where a
  lineman actually works the line. The line *reaching* a street is a parcel
  fact plus an authored `line` room Detail (`look wires`). Terminus ships
  two: an overhead **pole** at the avenue and a buried **manhole** on the
  Mayfield spur.
- **`analyze grid`** — the `grid` reading: bare = the premises, the derived
  epoch, the feeder's load against supply, the rate now, and whether this
  premises is shed or partly shed; on a pole = each source on the trace,
  what it is making and its rate, and the trace naming the first cut.
  **`analyze power`** on any source reads its `supplyReport`.

## Street lighting — a load on the grid, goods from a store

A `Locality`'s `_publicLighting` names a `supply` implementing the kernel's
`StreetLightingSupply`, and the nightly settle asks it `lightStreets` and
lights exactly what it covers:

- **Electric** — the `GridCatalogue`. A grid street is a **load**: its spec's
  `drawW` posts at dusk and drops at sunrise, and it sheds in the `streets`
  class. Its money is the metered book's: billed to the locality only when
  the locality and the utility are different pens. All four Terminus
  localities (`terminus-city`, `wharfside`, `university-avenue`,
  `counting-houses`) are grid-lit and one pen with Terminus Power, so
  nothing posts. ⭐ **The street-lighting money leg is retired** (D22):
  `costPerStreetNight` and `supplier` and their `appropriate` branch are
  gone, and a locality with no `supply` lights nothing.
- **Oil** — a `FuelStore`. Heart's Delight is oil-lit, with a **parish
  government** (a treasury, a public-works department, the Warden of the
  Ways) that buys oil from the oil works through the shipped procurement
  loop and burns `fuelPerStreetNight` from its store; a store run dry
  darkens the junior streets first. The sales tax splits a `banking.localTaxShare`
  to a sale's covering locality, so a town's budget fills from its own trade.

## The pump — the first mechanical consumer

`ElectricPump = GridPowered(Switchable(Pump))`: the kernel pump narrows on
`MixinApi.isPowered` and reads `availablePowerW` / `poweredTrajectory`, so a
prime mover is simply a `PoweredMixin` composer. It affords `switch`
itself; turning it reconciles its packing's running wear first. The
Wharfside intake's pump asks ~98 kW of a 60 kW industrial band, is left
overdrawn on purpose, states no `drawW` and draws its posture's 60 kW — the
dominant load on Terminus's grid. See [pump.md](./pump.md).

## Terminus, as shipped

| row | what it states |
|---|---|
| the aqueduct house (`HydroStation`) | `rate: 0.03`; its output from the Kestrel's flow at the Wharfside (231 kW–3.3 MW nine months of the year, ~0 in months 9–11) |
| the up-country intertie | 250 kW at 0.08, in the goods yards |
| the Terminus main · the Mayfield spur | sources (the dam, then the intertie) and nodes bank → square → avenue → crossing; the spur off the avenue |
| Terminus Power | moving, `margin: 0.12`, serves `terminus-main`, `order: [/world/terminus/city/infirmary]` (named last), banks at Goodkin, the city's committee appointing; its house is kept at the up-country intertie (`operatingLocations`), so a member of the city's committee standing there reads its `house book` |
| appliances | the Seznick lobby's lights 60 W · the blood fridge 150 W · the freezer box 100 W · the general store's cold room 1.5 kW, the shop floor's lights 180 W, the charger at its counter 10 W · each dorm room's charger 10 W · five streets 100 W each · the intake pump its 60 kW posture |

Every Terminus premises is held by the city (Duncan Hall's dorms and Seznick
House were re-held under `group: terminus`), so by default nothing in
Terminus bills — the pen rule working. A premises granted to a player is
another pen and gets a real bill.

## Deferred seams

- **Tier B — the interior** (circuits, breakers): the meter is the attach
  point. → [electricity.md](./electricity.md), grid-slate Part 5.
- **Voltage, current and line loss** on the grid → nowhere, deliberately: a
  stated abstraction (see electricity.md).
- **Fuel as a supply chain**, heat engines and the dynamo, gas on a main,
  vehicle fuel → energy-industry-slate E6–E9 (a fuel power house composes
  `PowerSourceMixin`; a gas meter is a second `MeterKeeper`).
- **Lamp oil from the retort** — the retort ships; crafted lamp oil from it
  is what is missing → destructive-distillation-slate.
- **Durable cuts + the lineman's work orders**, the regulator, the ownership
  fork (office · corpo · co-op) → power-utility-slate.
- **Generating capacity as a faucet** and who polices import prices →
  separation-of-powers-slate § 7p.
- **The Compact's dials over a utility** (a rate ceiling, a lifeline rate) →
  future polity-tier dials.
- **Real smart-meter readings**, civic standing for a feeder's savings →
  mirror-slate, fridge-design-pack Part 5.
- **Mills on `PowerSource`**, shaft coupling → machines-slate.
- **A kernel `LedgerMixin`** at the third pack ledger (`WaterLedger`,
  `PowerLedger`); splitting dispatch out of `GridCatalogue` →
  api-normalization-slate Part 8.
- **Polar-night civic lighting at the Locality's own dusk**: the lamp
  schedule still arms at the default latitude's dusk.

## History

- **Grid build (2026-08/09)** — feeders, the cut, the meter as a parcel
  citation, lamp oil and the grid as two supplies of one street-lighting
  service.
- **The pump build (2026-10-09)** — the first mechanical consumer.
- ⭐ **The power-utility build (2026-12)** — `aa0c31677d` … the W6 content
  commit: money in hundredths (W0); the `PowerSource` protocol, the
  `HydroStation`, feeders under a city's extent (W1); draw, load, dispatch
  and the moving rate, `PowerLedger` and Terminus Power (W2); shedding by
  consent, the `MeterKeeper` seam and `power` (W3); the midnight settle,
  arrears and the intertie's sink, the street-lighting money leg retired
  (W4); wind, sun, the mana converter and a premises on its own source (W5);
  every Terminus appliance's draw and the general store's loads (W6). Before
  it the grid read one on/off flag per source, nothing declared a draw, and
  nobody was billed.
- **Privacy holes (2026-12)** — `6a8386634f..HEAD` (W4): the settle stopped
  reading a customer's `balanceOf`; it attempts `payTerms` and reads its
  `insufficient-funds` refusal.
