# Power utility — implementation plan

Executes [power-utility-requirements](../requirements/power-utility-requirements.md) (agreed, closed):
energy-industry **E1–E5** plus the hundredth-of-a-zorkmid storage sweep. **Kind:** feature. **Lead end:**
kernel — the kernel protocol and the money unit land first, then the energy / water / arcana packs, then
Terminus content. Seven waves (W0–W6), each ending at a commit; a 22-step blocking drive, a 3-step soak drive
and a browser walk.

This plan is engineering only. Where the requirements' surface does not say what a person perceives, the
item is listed under *Product gaps* and **not decided here**.

## ⛔ Product gaps for the owner (P16) — not decided by this plan

Each is something a player or author perceives that the requirements' **surface** does not settle, found
by diffing the plan against it and against the shipped content. The wave each blocks is named; everything
else can be built around them.

| # | gap | evidence | blocks |
|---|---|---|---|
| G1 | **Hallett's has none of the transcript's appliances.** The transcript and drive steps 4–5, 10, 14 use *the shop lights, the cold case, the till, the sign* (`power order sign 1`, `power order cold-case 3`). Shipped Hallett's is a broadcast booth: a sconce `booth-lamp`, an `on-air-sign`, a `broadcast-desk` — none draws grid power, and no till or cold case row exists anywhere. Are these four new props for Hallett's (and are a *till* and a *sign* new appliance kinds), or does the drive use a different premises / Hallett's real fixtures? | `packages/content/terminus/content/world/terminus/halletts/place/booth.yaml` | W6 content, drive 4–6, 10, 14 |
| G2 | **A group-held premises has no account to pay from.** *"The holder of the premises' title pays, from their account."* Almost every Terminus premises is held by `group: terminus`, Duncan Hall by `group: duncan-hall`, Seznick House by `group: mayfield-holdings`; **groups hold no bank accounts** (only people, businesses and the treasury do). The dam's `ownerRef` is also `group:terminus`, so *"the dam's owner is paid into its account"* has the same hole. Which account stands for a group holder (the covering locality's government treasury? a business the group names?), and what happens for a group with neither? | `ParcelOwner` in `lib/parcel/ParcelRecord.ts`; `Locality.resolveTreasury`; `aqueduct-house.yaml` | W4 (the bill) |
| G3 | **"Its operating seat" names nothing that ships.** *Who may use `power`: the holder, or, for a business that holds one, its operating seat.* Employment has `purchases: true` seats (spend the house's money), a proprietor, and an appointing authority; nothing is called an operating seat. Which is it — or is it whoever `AccessApi.can` already admits for an organization-held parcel? | `docs/subsystems/employment.md` § *Capability grant* | W3 (`power` gate) |
| G4 | **What a holder pays arrears AT.** Drive 16 says *pay it off (`pay`)*. `pay` takes a recipient: a person (`pay bob 25`) or a thing that holds your bills (`pay office`, the harbor book). No meter object exists in a premises and a business is not a `pay` recipient. What does the holder type? | `packages/content/platform/content/platform/cmd/banking/pay.yaml`; `lib/banking/Payable.ts` | W4, drive 16 |
| G5 | **May a player type a fraction?** Every amount parser accepts whole numbers only (`pay`, `tip`, `bank withdraw/transfer/borrow`, `house draw/payroll`, `job post`, `shelf consign --ask`, `house price`, …). With hundredths, is `pay bob 2.06` accepted, refused, or accepted only off-cash? The requirements cover storage and display, not input. | census § parsers below | W0 |
| G6 | **How an author says a premises runs on its own source.** Drive 21 and the lounge (next build) need *a premises with its own source and no feeder*. The author's surface lists no fact tying a premises to a source: the premises row states posture / essential / order / enrolled; a source row states physics and rate; only a **feeder** row lists sources. What does the author write, what posture does such a premises declare (`off-grid` today means *draws nothing*), and what does `power`'s header line show in place of `terminus-main:avenue`? | requirements § *The author's surface*; `ParcelRegistry.powerOf` | W5, drive 21 |
| G7 | **The mana converter's node has no rate to read.** Output is *its node's rate × 0.40*, but no shipped mana object has a delivery rate: `ManaMain` is *abundant by construction* (a capacity, refilled on every read) and the node grid is the mana pack's unbuilt design. Does this build give the arcana line a delivery rate, add a node row kind, or state the node's rate on the converter row until nodes ship? | `packages/content/arcana/src/thing/ManaMain.ts` | W5 (converter physics only) |
| G8 | **"The premises connected last sheds first" has no datum.** Nothing records when a premises was connected. Title-grant time, position down the feeder, or something authored? | requirements § *Defaults*, shedding sequence | W3 (tie-break only) |
| G9 | **Where `power` is offered.** A verb must be afforded by the thing that performs the act. The only candidates that ship are the things that draw (so `power` is offered in any room holding a grid appliance, to holder and visitor alike). In a room of your premises with no appliance in it, the verb would not be there. Acceptable, or does something else in a premises afford it? | `docs/subsystems/command-spec.md` § *Who affords a verb* | W3 |
| G10 | **The `bank statement` layout.** The transcript's lines carry a **date**, no running balance, and an **unpaid** line (`unpaid: 2.06 in arrears`) that is not a money movement. The shipped statement prints `±amount  memo  (balance N)` per ledger leg, undated. Does the statement gain dates and non-ledger lines, or do the power lines ride the shipped layout (the unpaid part shown where?) | `platform/idea/cmd/banking/BankStatementController.ts` | W4 |
| G11 | **Lines the transcript does not show.** The plan needs words for: `power` in a premises with no meter (off-grid); `power order <x>` naming nothing on the meter; a position out of range; `power order` with an empty order; `power order <x> off` (confirmation); `power withdraw` (confirmation); `power enroll` when already enrolled / when no utility serves the premises; the whole-premises-shed header of `power`; `analyze power` on a wind source, a sun source and a converter; the *essential* wording in `analyze grid` (drive 1); the arrears line on `bank book` / `house book` (the record a lender reads); the ledger memos for the utility paying a source, the import payment, and the locality's street-lighting bill. | requirements § *The transcript* | W1–W4 (each line is a `reason`/prose row; the build cannot word them) |
| G12 | **Draws the table does not list.** The infirmary's nested `freezer-box` (a second `ColdStore`), and whatever G1 adds (till, sign, cold case). | requirements § *Defaults*, appliance table | W6 |

Until answered, the affected step is built to the **seam** named in its wave (one method, one row field)
and left unworded / unpayable, never guessed.

## Grounding

Verified by opening the files this cycle. Paths are relative to the worktree root.

**The grid (energy pack, `packages/content/energy/`)**

- `src/idea/Feeder.ts` — data `Idea` (`NamedMixin(Idea)`), fields `key · source · nodes[{name, at, buried}] ·
  branchesFrom`. **One `source` per trunk**; a spur names `null`. Rows live in the commons
  (`/stuff/idea/Feeder`).
- `src/idea/GridCatalogue.ts` — singleton `Idea` implementing the kernel `StreetLightingSupply` and
  `SupplyReporting`. Compiles every feeder row (found by `Template.findDescendants(FEEDER_PATH_PREFIX)`) into
  `nodes · downstream · traceUp · nodeAt · sources`. A source is resolved by `StuffApi.singleton(path)` and
  **duck-typed** to a private `Generator { isGenerating(): boolean }` (`resolveSource`, ~L621).
  `energizedAtSync(node)` = the source's `isGenerating()` and no cut on the path. `supplyStateAt` returns `cut`
  or `dry`; its comment says `overdrawn` is deferred. Cuts are in memory (`cuts`, `cutSince`, a 64-entry
  `outages` ring); `poweredTrajectory(node, from, to)` is the cut complement as a `Piecewise`.
  `lightStreets(paths)` returns the energized subset and consumes nothing. The compile is lazy, with a
  throttled recompile for the boot race (`maybeRecompileUnreachable`). **It never reads a watt.**
- `src/lib/GridPowered.ts` — `GridPoweredMixin` extends the kernel `PoweredMixin`. Resolves the premises'
  band and feeder lazily (`ParcelApi.powerOf(roomPath)`), re-resolves on `onMoved`. `availablePowerW()` =
  the **band's whole ceiling** while powered (`bandWatts`). No draw field. A non-Containable host (a
  `ColdRoom`) is metered against itself.
- Composers: `thing/ElectricLight` (`GridPowered(LightSource(Switchable(Thing)))`), `thing/ColdStore`,
  `place/ColdRoom` (both over kernel `ClimateControlMixin`), `thing/ElectricPump`
  (`GridPowered(Switchable(Pump))`), `thing/Charger` (`GridPowered(Placing(Good))`, unpowered while
  carried). `thing/LineAccess` affords `sever` + the kernel `splice`; `thing/FuelStore` is the oil-lit supply.
- `src/idea/reading/GridReading.ts` + `content/system/energy/idea/reading/grid.yaml` — the `grid` channel:
  bare = epoch + band + feeder liveness; on a `LineAccess` = the trace and first cut.
- `content/settings/energy.yaml` — band dials 3000 / 12000 / 60000 W and `energy.stormFaultRate`. Its
  comment claims a feeder *is* overdrawn when ceilings exceed generation; nothing computes that (cleanup 7).
- No `power` view exists in any pack. The pack's one view is `content/system/energy/cmd/energy/sever.yaml`.

**The source (water pack)**

- `packages/content/water/src/thing/ControlStructure.ts` — `WaterPoweredMixin(Thing)`; `generates` boolean,
  `isGenerating()` returns it (~L173), `generationW(flow) = ρ·g·h·Q·η` (dial `waterTurbineEfficiency`),
  `ownerRef` (opaque string). **`isGenerating` has exactly one reader: `GridCatalogue`.**
- Four `ControlStructure` rows ship; three have `generates: true`, and only one is a grid source: the
  aqueduct house (`packages/content/terminus/content/world/terminus/wharfside/thing/aqueduct-house.yaml`,
  head 60 m, `ownerRef: "group:terminus"`, staged by `wharfside/bank.yaml`). The other two are mill races
  (Heart's Delight `millrace`, `sawmill-race`) read mechanically by `GristMill`, `Sawmill` and `Stamper`
  through `MixinApi.isWaterPowered` + `generationW(flow)`.
- `packages/content/water/src/idea/reading/PowerReading.ts` — the `power` channel. Generators narrow on
  `MixinApi.isWaterPowered`; **consumers are duck-typed** (`asDriven`: `typeof availablePowerW ===
  'function'`), and the catalogue is duck-typed too (`flowAt?`). Flow is **async**
  (`WatercourseCatalogue.flowAt(reach, nowS)`).
- Kernel `lib/supply/`: `Powered.ts` (`isPowered · availablePowerW · poweredTrajectory`, the driven side),
  `WaterPowered.ts` (`getReachRef · getHeadM · generationW(flow)`), `SupplyState.ts` (seven words including
  `overdrawn`; `SupplyReport`/`SupplyReporting`; `StreetLightingSupply`), `Battery.ts`.

**Parcels**

- `lib/parcel/ParcelRecord.ts` — `TitleClaim` and `ParcelRecord` carry `reach · feeder · powerBand ·
  waterSource · published`. `platform/idea/ParcelRegistry.ts` `powerOf(path)` (~L158) walks `parentParcel`
  taking the first band and first feeder **independently** and returns `{band, feeder, parcel}` where
  `parcel` is the longest-prefix row. `parcelsOnFeeder(ref)` is the keyed read over the private `byFeeder`.
- Terminus claims (`packages/content/terminus/pack.yaml`): the realm root declares `commercial`; eleven
  premises (Hallett's, the infirmary, the general store, …) declare **only a feeder** and inherit the band;
  Wharfside, the goods yards and the chandlery are `industrial` on `terminus-main:bank`; seven are
  `off-grid`. Duncan Hall's dorms are `domestic` on `terminus-main:crossing`
  (`packages/content/eternal-university/pack.yaml`). `scripts/check-power-posture.ts` is
  `lint:power-posture`.
- A test character gets title through the wire harness (`Session.open(handle, {parcels})` →
  `ParcelApi.transfer`; parcel.md § *A test runner's title is a transfer*).

**Street lighting**

- `platform/idea/Locality.ts` `settleStreetLighting(nowS, candidates)` (~L397): once per night, asks the
  supply `lightStreets`, computes `affordable = floor(balance / costPerStreetNight)`, posts one
  `BankingApi.appropriate` from `resolveTreasury()` (a `Government.treasury` Business, else the realm).
  Fired from `WorldClockRegistry.registerSystemSchedules` (daily from the first sunset + a boot settle)
  through `AddressLogic.settleStreetLighting` (~L313), which buckets `PublicLighting` streets by locality in
  seniority order.
- Locality rows: `terminus-city` and `wharfside` name `GridCatalogue` at cost 0; **`university-avenue` and
  `counting-houses` (world-seed) still pay `/world/terminus/general-store/business` 4 a street-night**
  (cleanup 5). Heart's Delight burns a `FuelStore`. Five grid street rows carry `publicLighting {flux,
  seniority}`.

**Money**

- `lib/banking/Money.ts` — integer `minor`, `Money.of` throws on a non-integer. `lib/banking/Currency.ts` —
  a code registry; `CurrencyRecord` has **no scale**; `renderMinor` prints `${minor} ${unit}`;
  denominations 25 / 5 / 1 are minor values and `baseDenomination` requires a 1-valued coin.
  `Coin.denomination` is persisted and part of stack identity.
- `api/banking.ts`: `transfer` (owner-gated), `settle` (the acting principal), `payTerms(shopAcct,
  supplierAcct, amount, memo)` (a `payment` leg, category `terms`, no owner check — already called by a
  pack: `trade-potash/src/behavior/ashes.ts`), `appropriate(toOwner, amount, memo, {fromOwnerPath})`,
  `drain(fromAcct, amount, memo)` (the central-bank sink), `entriesFor`, `profitAndLoss`, `balanceOf`,
  `primaryAccountIdOf`. `PnlCategory` (`lib/banking/LedgerEntry.ts` ~L88) has `cogs` and no `utility`.
  **No standing order, bill or invoice mechanism exists.**
- Debt: `lib/employment/CreditTerms.ts` `CONTRACT_KINDS = [gig, loan, note, unclaimed]`; `ContractRecord`
  rows hold `issuer · holder · terms · owedMinor · origin`; `ContractApi.instrumentsOf(ownerKey)` is what
  `bank book` / `house book` print; `recordRepayment(contractId, amount, txId)` pays a row down. Wage
  arrears are a different shape: `Business.payrollArrears` on the debtor.
- `lib/banking/Payable.ts` — `PayableMixin` (*a thing that says what you owe*), one composer
  (`transport/src/thing/HarborBook.ts`); `pay <it>` pays its bills.
- `platform/thing/Tariff.ts` exists — the service price list. The name is taken.
- Business: `platform/idea/Business.ts` — `BusinessEntity extends BusinessMixin(OnCallMixin(
  PublisherMixin(OrganizationMixin(Idea))))`; account by `EmploymentApi.operatingAccountOf(business)`
  (needs `banksAt`). No owner field: an `appointingAuthority`. Terminus's government treasury is the
  Business `/world/terminus/budget`.

**Persistence and scheduling**

- A ledger is a filed document: `packages/content/water/src/idea/WaterLedger.ts`
  (`RegistrarMixin(SingletonMixin(Idea))`, one `water-ledger` document per subject, single-flight `file`,
  read once as the subject stands up) with `content/kinds/water-ledger.yaml` (`traits: {filed: register}`).
  `lib/document/Registrar.ts` has seven composers.
- A pack may schedule game time: `WorldClockApi.every` / `cron` / `at` (tpa's `FastTravel.ts` ~L976 uses
  `cron`). `testharness clock-advance <dur>` (a day at most) fires every schedule in the skipped interval.
- `testharness` is one kernel view; **packs cannot add subcommands**. It has `clock-advance`, `weather-pin`,
  `daylight-pin`; it has no title, account, flow or wind tool. The wire harness's generic stage route
  (`TestHarnessApi.stage(path, method, args)`, `/auth/test-stage`) calls any `set*`/`add*` on a live object.
  `TestHarnessLogic.ts` ~L1185 purges an account with `BankingApi.retire`.

**Other**

- Wind is a scalar in the weather field (`WeatherApi.resolveWeatherFor(scope)`; `lib/weather/WeatherType.ts`
  `wind: Quantity<'m/s'>`), derived from the weather type — **no wind pin and no calm type**. Sun: the dial
  `light.solar.noonIrradianceWm2` and `CelestialApi.skyFactorAt`, as `Atmospheric.solarGainW` uses them;
  `BiomeApi.isSkyExposed(scope)`.
- `lib/thermal/ClimateControl.ts` — `coolingCapacityW` is the *cooling* nameplate; `envelopeDriveW` removes
  `cap` above setpoint, and the envelope's clamp holds the setpoint otherwise. No electrical figure.
- A pack verb is afforded only by a pack class's `static commandContributions`; nothing a pack ships is
  player-global (`self` is the kernel `Avatar`'s).
- Builds in flight (place-rows, organism-sleep, hiring-mods) touch none of these files; hiring edits
  `house.yaml`, which W0 also edits only if G5 changes its amount argument — coordinate at merge.

## ⭐⭐ New substrate

| # | item | where | ledger row · or *genuinely new* |
|---|---|---|---|
| S1 | `PowerSourceMixin` / `PowerSource` protocol | kernel `lib/supply/PowerSource.ts` | *a source's output* — generalizes the grid's private `Generator` duck, which is deleted. Kernel because its composers (water, arcana, energy) have no common pack ancestor. |
| S2 | `HydroStation` | water `src/thing/HydroStation.ts` | *a source's output* — `PowerSourceMixin(ControlStructure)`; the aqueduct house's class |
| S3 | `Intertie`, `WindSource`, `SunSource` | energy `src/thing/` | *an import* (*genuinely new*: the first import with a money leg; `StockLine` searched and has none) · wind/sun *genuinely new* (no generator reads weather or sun) |
| S4 | `ManaConverter` | arcana `src/thing/ManaConverter.ts` | *genuinely new*; searched arcana and tpa — no converter, no node rate (G7) |
| S5 | `Feeder.sources` (list) | energy | *the grid* — generalizes `source`, which is retired |
| S6 | `Dispatch` (value class) | energy `src/lib/Dispatch.ts` | *shedding by a posted order* + *overdrawn* — the pure plan: cheapest-first supply, the marginal rate, the shed set |
| S7 | `PowerMeter` (value class) | energy `src/lib/PowerMeter.ts` | *the premises meter* + *integrating a draw over game time* — one premises' book |
| S8 | `PowerLedger` (registrar singleton) + document kind `power-ledger` | energy `src/idea/PowerLedger.ts`, `content/kinds/power-ledger.yaml` | *integrating a draw* — the `WaterLedger` shape, one pack over. No new collection. |
| S9 | `Utility` | energy `src/idea/Utility.ts` | *a business that bills* — a subclass of the kernel `Business` carrying the posted terms |
| S10 | `drawW` + `drawNowW()` on `GridPoweredMixin` | energy | *a thing that does work* — the draw sits on the `Powered` composer every grid appliance already is |
| S11 | `essential` on `TitleClaim`/`ParcelRecord`; `powerOf` returns `premises` + `essential` | kernel | *the premises meter* |
| S12 | `PnlCategory` `utility`; `payTerms` takes a category | kernel | *a recurring automatic payment* — no new banking static |
| S13 | `ContractKind` `arrears` + two `ContractApi` statics | kernel | *debt on a person's record* |
| S14 | `drawW` on the `PublicLighting` spec | kernel | *shedding by a posted order* — a street is a load |
| S15 | `ClimateControlMixin.climateDuty()` | kernel | *integrating a draw* — the compressor's share of its nameplate, off the envelope it already integrates |
| S16 | `CurrencyRecord.minorPerUnit`, the fraction renderer, `BankingApi.money(units)` | kernel | *money's unit* |
| S17 | `power` view + four controllers; reason rows | energy | the command sheet |

Not new: no Api, no logic singleton, no hook, no event, no collection, no settings key.

**Per-item P10–P13 (and P17).**

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 not a synonym | P13 on the mixin whose sentence it fits |
|---|---|---|---|---|
| S1 `PowerSource` | n/a — behavior | the grid calls `outputW` on every source alike; the intertie's sink is `powerPayee()`'s answer, not an `if (isIntertie)` | `WaterPowered.generationW(flow)` asks *what would this flow make*; `outputW(now)` asks *what is it delivering* — hydro implements the second with the first | header: *a thing that makes watts for somebody else to draw, at a posted rate* |
| S2 `HydroStation` | n/a | — | not a second control structure: it **is** one, plus the claim *sells to a grid* | the claim is the class (1 of 4 structures); see Host placement |
| S3 sources | n/a | — | — | each is its own physics |
| S4 `ManaConverter` | n/a | — | not `ManaPowered` (a device that spends τ for itself) | arcana, where the τ↔kJ coupling lives |
| S5 `sources` | the feeder is already a data row | — | replaces `source` | `Feeder`: *authored topology* |
| S6 `Dispatch` | n/a — computed | the plan is one pure function; no caller decides shedding | new | value class; no host |
| S7 `PowerMeter` | its persisted form **is** a document (`power-ledger`) | — | new | value class; no host |
| S8 `PowerLedger` | yes — a `filed: register` kind | — | the `WaterLedger` shape (C4) | *the grid's history, as documents* |
| S9 `Utility` | posted terms are fields on a Business row an operator may repost — written, so not a Document | — | not a `Tariff` (a service price list) | *a business that sells power*: margin, order, feeders are its posted terms |
| S10 draw | n/a | — | not `availablePowerW` (the ceiling) | `GridPowered`: *works only while its premises' meter is live* — and now says what it takes |
| S11 `essential` | a claim field like `powerBand` | — | new | `ParcelRecord`'s utility citations (the `reach` shape) |
| S12 category | n/a | — | generalizes `payTerms`; adds no call | banking |
| S13 `arrears` | a `contracts` row (written) | — | not a `loan` (no rate, no security, no default, no repayment share) | the contract substrate's instruments |
| S14 street `drawW` | spec field | — | new | `PublicLighting`: *a street the town lights* |
| S15 `climateDuty` | n/a | — | new read of existing state | `ClimateControl`: the drive it already owns |
| S16 hundredth | n/a | — | `BankingApi.money` collapses the `Money.of(x, BankingApi.compactCurrency())` idiom | currency |

**P17 — no new event.** Shed and restore lines are sent to the **occupants of the rooms of the premises**
(a room-scoped `MessageApi.scene`), by the ledger, for loaded rooms only. Nothing is emitted globally and
nothing leaves the premises.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | Api | why not P1 / P12 / P13 |
|---|---|---|
| `payTerms(fromAcct, toAcct, amount, memo, category: 'terms' \| 'utility' \| 'cogs' = 'terms')` | `BankingApi` (changed, not new) | the power bill *is* a house paying its supplier; only the P&L line differs. `terms` stays the default so the rung-1 gate counts exactly what it counted. |
| `money(units: number): Money` | `BankingApi` | one conversion from authored / typed zorkmids to minor; every reader in the census calls it. An Api static, so `lint:lib-statics` does not rise. |
| `writeArrears(spec: {debtorKey, creditorKey, origin, amountMinor, memo}): Promise<string>` | `ContractApi` | the `writeUnclaimed` shape for a fourth instrument; adds to the open row for `(debtor, creditor, origin)` or opens one |
| `arrearsOwed(debtorKey: string, origin: string): Promise<{contractId: string; owedMinor: number} \| null>` | `ContractApi` | a keyed read by issuer; paying down is the existing `recordRepayment` |
| `powerOf(path)` now returns `{band, feeder, parcel, premises, essential}` | `ParcelApi` (changed) | the same walk; `premises` = the extent of the first row on the walk that declares **either** a band or a feeder |
| `mixin.isPowerSource(obj)` | `MixinApi` | the narrowing predicate for S1 |

No new Api. (`BankingApi.drain` is used as shipped for the intertie's sink; W4 verifies its ledger
category reads sensibly on `house book` and, only if it does not, adds an optional category parameter.)

### Mixin methods

| method | mixin | hosts today |
|---|---|---|
| `outputW(nowS): Promise<number>` · `getRate(): number` (zorkmids a kWh) · `powerPayee(): Promise<PowerPayee>` · `supplyReport(nowS)` | **new** `PowerSourceMixin` (kernel) | `HydroStation`, `Intertie`, `WindSource`, `SunSource`, `ManaConverter` — all five mean it |
| `getDrawW()` / `setDrawW()` · `drawNowW(): number` · `@hook isRunning(): boolean` · `meterLineKey(): string` | `GridPoweredMixin` (energy) | `ElectricLight`, `ColdStore`, `ColdRoom`, `ElectricPump`, `Charger` — all five draw |
| `isPowered()` / `poweredTrajectory()` also read the shed state | `GridPoweredMixin` (changed) | same |
| `climateDuty(): number` (0–1) | `ClimateControlMixin` (kernel) | `ColdStore`, `ColdRoom` (its only composers) |
| `isEssential()` / `setEssential()` | `ParcelRecord` | every claim; see Host placement |

`type PowerPayee = { kind: 'owner'; key: string } | { kind: 'beyond' }` — `beyond` is the intertie's answer
and means the central bank's sink.

### Protocols

| protocol | implements | asks |
|---|---|---|
| `PowerSource` (kernel) | the five sources, in three packs | `GridCatalogue` (dispatch), `PowerReading` (`analyze power`), `GridReading` (the trace) |
| `StreetLightingSupply` (unchanged) | `GridCatalogue`, `FuelStore` | `Locality` |
| `Ledgered`-style pair `ledgerRecord()` / `takeLedger()` | `PowerMeter` (a value class, not a Stuff) | `PowerLedger` |

### Value classes

| class | concept | built by |
|---|---|---|
| `Dispatch` | one trunk's plan at an instant: per-source supplied W, the marginal source, the rate, the shed lines and shed premises. `Dispatch.plan(sources, premises, terms)` is pure. | `GridCatalogue` |
| `PowerMeter` | one premises' book: posted draws by `(room, line)`, today's kWh / cost / shed kWh / credit per line, the order, enrollment, the shed-interval ring, `lastS`. `accrue(toS, rate, shed)`, `post(...)`, `placeInOrder(...)`. | `PowerLedger` |

### Documents, kinds and catalogues

- **`power-ledger`** (energy `content/kinds/power-ledger.yaml`, `traits: {filed: register}`) — one document
  per subject under the ledger's register prefix: `…/premises/<extent>` (a `PowerMeter`), `…/trunk/<feederKey>`
  (the day's kWh and cost per source, last settled day), `…/roll` (the extents with a live book). A
  document, not an Idea: it is history the pack files and reads by path; nothing instances it.
- **Reason rows** (`content/system/energy/reasons/<code>.yaml`, the shipped `reason` kind) for every
  refusal the `power` verb returns (codes in the command layer below; words are G11).
- No catalogue. Readings stay rows over the shipped `ReadingCatalogue`.

### Fields, per host

| host | field | share of hosts where it is empty |
|---|---|---|
| `Feeder` | `sources: string[]` (replaces `source`) | empty on a spur (1 of 2 rows) — as `source: null` is today |
| `GridPoweredMixin` | `drawW` | 0 of 5 classes; every row states it (the pump states none and draws its posture — D6) |
| `PowerSourceMixin` | `rate`, `ownerRef` | `ownerRef` empty where the owner derives (D2) |
| `Intertie` | `capacityW` | — |
| `WindSource` | `sweptAreaM2`, `efficiency`, `cutInMs`, `cutOutMs` | — |
| `SunSource` | `panelAreaM2`, `efficiency` | — |
| `ManaConverter` | the node citation (shape pends G7), `efficiency` (0.40) | — |
| `Utility` | `margin`, `flatRate` (optional), `classOrder` (optional), `feeders` | `flatRate`, `classOrder` empty by default — the defaults are the requirements' |
| `TitleClaim` / `ParcelRecord` | `essential`, and the two authored seeds `powerOrder`, `demandResponse` | ⚠ empty on nearly every claim — see Host placement and the once-over list |
| `PublicLighting` spec | `drawW` | empty on the three oil-lit streets (3 of 8) |
| `CurrencyRecord` | `minorPerUnit` | — |

### Retired

- `ControlStructure.isGenerating()` (the method; the `generates` field stays — the mills read it through
  `generationW`).
- `Feeder.source`, `FeederDescriptor.source`, `getSource`/`setSource`; the private `Generator` interface and
  `resolveSource`'s duck in `GridCatalogue`.
- `PowerReading.asDriven`'s structural cast and the `flowAt?` duck (P4).
- `university-avenue` and `counting-houses`: `costPerStreetNight: 4` and the general-store `supplier`.
- The false sentence in `energy.yaml`; `ManaMain`'s *"the fiction has no electricity"* (cleanup 7, 8).
- `Currency.baseDenomination`'s "a 1-valued coin" assertion becomes "a one-unit coin".

### The command layer

One view, `packages/content/energy/content/system/energy/cmd/energy/power.yaml` (`verbs: [power]`,
`category: energy`), with three subcommands — the shipped `berth` / `house` shape of one controller class
per subcommand. Controllers only resolve the giver's room, call one model method and render its answer or
`this.refuse(context, answer)`.

| command | controller (`src/idea/cmd/energy/`) | args | model call (the decision) |
|---|---|---|---|
| `power` | `PowerController` | none | `PowerLedger.readingFor(giver, roomPath)` → the meter view, or a refusal (`not-your-meter`, `no-meter`) |
| `power order` | `PowerOrderController` | none | same read; renders the order |
| `power order <appliance> <position>` | `PowerOrderController` | `appliance: string`, `position: string` (an integer, or `off`) | `PowerLedger.placeInOrder(giver, roomPath, applianceWord, position)` — the meter matches the word against its own lines (`no-such-load`, `bad-position`) |
| `power enroll` | `PowerEnrollController` | none | `PowerLedger.enroll(giver, roomPath)` (`already-enrolled`, `no-utility`) |
| `power withdraw` | `PowerWithdrawController` | none | `PowerLedger.withdraw(giver, roomPath)` |

- The appliance argument is a **string**, not an MQL object: a meter's lines include appliances in rooms
  that are not loaded, which MQL (runtime Stuff only) cannot find. The meter matches on the label and
  keywords each appliance posted.
- **Who may** is decided once, in `PowerLedger`, by `AccessApi.can(giver, …, premisesExtent)` (the title
  walk); the controllers do not gate. G3 decides whether a business's seat needs more than that walk.
- **Affordance:** `GridPoweredMixin.commandContributions = { environment: [power.yaml], peers: [power.yaml] }`
  — the things that draw are what a meter counts (pending G9). `ColdRoom` (a Location) confers through
  `inventory`, the room bucket.
- **Readings (rows, no new verb):** `GridReading` gains the load / supply / rate / shed lines and, on a
  pole, each source on the trace; `PowerReading` reads any `PowerSource` through `supplyReport`.
- `bank statement` and `house book` are unchanged code unless G10 says otherwise; the power lines are
  ledger legs with memos.

### Names

| name | checked against | result |
|---|---|---|
| `power` (verb) | every view's `verbs:` and `defaultAliases:` | free; `analyze power` is a channel, not a verb |
| `PowerSource` | `lib/supply/*`, `Mixins` | free. Not `Generator` (arcane science forbids it for mana; the grid's old duck used it) |
| `HydroStation` | water pack, slates | free. Not `PowerHouse` — the E7 slate uses *fuel power house* |
| `Intertie`, `WindSource`, `SunSource`, `ManaConverter` | all packs | free; they are the requirements' own words |
| `Utility` | classes, mixins, `PnlCategory` | the class is free; the ledger category `utility` is the same word for the same thing (the bar's *utility* line) |
| `PowerMeter`, `PowerLedger`, `power-ledger` | `content/kinds/*`, Registrar composers | free. Not bare `Meter` / `meter`: *meter* is this repo's American spelling of the length unit |
| `Dispatch` | lib value classes; `EmploymentLogic`'s *call*; scheduler | free in `lib/`; the dispatcher is also a named future job (3b) — same concept |
| `rate`, `margin` | `Tariff`, `Terms`, `ratePerDay` (maturation, charter) | `rate` is a field on sources and utilities only; never `tariff` |
| `essential` | `ParcelRecord`, land use | free |
| `arrears` | `Business.payrollArrears` | same word, same meaning (money owed and unpaid), different debtor — intended |

## ⭐⭐ A shared mechanism changed — census its consumers

Two shared mechanisms change. Each consumer gets a drive step.

### M1 — money's unit (W0)

**The rule (D14):** an authored or typed amount is in **zorkmids**; it becomes minor at its reader through
`BankingApi.money(units)`. A field whose **name** ends `Minor` already holds minor and its rows are
multiplied by 100. Ratios are untouched.

**Readers to convert (each multiplies once, at its setter or read):** `PricedOffer` (`prices:`, 427
entries) · `Position` (`wageRate`, `compensation.rate`) · the behaviors' `ask` / `asks` / `defaultAsk` /
`reward` config and their `DEFAULT_*` literals (`consigns`, `farms`, `delves`, `cellars`, `restocks`,
`surveys`) · `ParLine.rewardPerUnit` · `FastTravel` (`fee`, `surcharge`, the network-fee base) · `Pilot.fee`
· `AssayBench.fee` · `CharterBook` and `HireBook` rates · `Harbor.rates.duesPerMeterPerDay` ·
`Locality.costPerStreetNight` · bank `Terms` (five fees) · `AppStore` listing `price` · `Tariff`'s
`REFERENCE_WAGE` and its 1-minor floors (`Tariff.ts` ~L304, `Stock.ts` ~L290, `ConsignmentShelf.ts` ~L485
become one-unit floors).
**Dials (the reader multiplies):** `treasury.arrivalPrincipal`, `treasury.openingAdvance`,
`banking.withdrawalDailyCap(Circle)`, `banking.tillFloatQuantum`, `reserve.moneyPerActiveMember`,
`reserve.ladder.workingCapitalCap`, `exchange.cutBase`, `fasttravel.networkFeeBase`, `tpa.manaRate.*`.
**Rows × 100 (`*Minor` fields):** `PlatBook.priceMinor` (2), `HullBook` `priceMinor` (2),
`MarketStalls.rentMinor` (1), `FerryExit.fareMinor` (1), `terms.feeMinorPerKg` (2), any `RateCard` fixture.
**Raw renders to route through `Money.render()`:** `BankingLogic.ts` ~L2996–3113 (four, still saying
*credit*), `Terms.ts` ~L160–170, `JobPost/Complete/BrowseController`, `AppsList/InstallController` and
`HasLine.ts` (`${minor}z`), `FastTravel.ts` ~L532 (the board), `Ship.ts` ~L1573, `StoreDeposit/Withdraw
Controller`, `RateBoard.ts`, `TitleTransferController` ~L336–352, the `warehouse-receipt` kind's template,
`ContractLogic.moneyInWords` (words for a whole amount, digits for a fraction).
**Parsers and NPC-typed commands:** every site in the census parses zorkmids and converts once; the NPC
brains that type `shelf consign --ask`, `house draw`, `bank borrow`, `job post … for` emit zorkmids.
Whether a fraction is accepted is G5.
**Cash:** `Coin.denomination` and `Denomination.value` stay the **face in zorkmids** (1 / 5 / 25 — no
migration, *a 25-zorkmid piece* unchanged); `Currency.faceValueOf` / `stackValue` return minor;
`Coinage.dispense` / `planSpend` round a cash total to the nearest whole zorkmid first.

| money feature | drive step (file) |
|---|---|
| retail buy · menu/order · a receipt | hundredth drive 1; blocking drive 22 |
| Arrival Note (20) · opening advance | hundredth 2; blocking 22 |
| wages, piecework, tips | hundredth 3 (`clock on/off`, `tip`) |
| sales tax + local share (a fraction appears: 8% of 3) | hundredth 4 — the first computed fraction on a statement |
| bank deposit / withdraw / transfer / statement / daily cap; cash rounding | hundredth 5 |
| `pay` (stated) and `pay <book>` (berth dues, fractional by rate) | hundredth 6 |
| `house draw` / `payroll` / `book` / `pnl` | hundredth 7 |
| loans, interest, repayment share, window | existing `economic-bootstrap.dirty` re-run (amounts updated) |
| consignment + commission; house bid | existing `trades-and-labor.wire`, `potash.dirty` re-run |
| TPA fare + mana rate + network fee | hundredth 8 (one ride; the board's figures) |
| Exchange purchase + cut + royalty | existing `the-exchange.wire` re-run |
| stall rent · plat price · hull price · ferry fare · charter · boat hire | existing `harbors.dirty`, `tracts.dirty`, `controller-liquidity.dirty` re-run; ferry fare hundredth 9 |
| job escrow / reward | existing `work.wire` re-run |
| street-lighting appropriation (oil-lit path) | existing `energy.dirty` re-run |
| storage fee · assay fee · pilot fee | hundredth 10 (one each; none had a wire driver) |
| reserve dashboard / supply / override | existing `test-world-lifecycle.wire` re-run |
| the wire harness's `fundedAccount(handle, minor)` | converted to zorkmids in `packages/wire/src/harness/scaffold.ts`; every wire file funds through it |

### M2 — what "powered" means (W1–W3)

`isPowered()` gains two conditions (supply reaches the trunk; the premises / line is not shed), and
`availablePowerW` keeps its meaning. Everything that reads `Powered` off a grid composer:

| reader | drive step |
|---|---|
| `ElectricLight.getEmittedFlux` (a dark room) | blocking 11 (`look` is dark), 12 |
| `ClimateControlMixin` envelope via `poweredTrajectory` (the blood fridge warms / stays cold) | blocking 11 (the infirmary's fridge stays cold); a unit test integrates a shed interval |
| `Pump` running + packing wear (`ElectricPump`) | blocking 8 (the intake's premises draws its posture; water still serves) |
| `Charger` → `BatteryMixin` charging | blocking 6 (a dorm charger's kWh), walk step |
| `GridCatalogue.lightStreets` / `isServingNow` (street lamps) | blocking 17 |
| `GridReading` (`analyze grid`) | blocking 1, 2, 8, 11 |
| `PowerReading` on a consumer (`analyze power <mill>`) and on the dam | blocking 3 + one `analyze power` on the Heart's Delight grist mill (P4 fix must not break it) |
| the mills (`GristMill`, `Sawmill`, `Stamper`) reading `generationW` | same mill step — `ControlStructure` loses only `isGenerating` |
| `sever` / `splice` | blocking 18 |

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Source output: `ControlStructure.generationW`. The driven side: kernel
  `Powered`. Reachability and cuts: `GridCatalogue`. The premises boundary: `ParcelApi.powerOf`. Integrating
  over game time without a sweep: `poweredTrajectory`, the envelope. A posted order written in advance:
  street seniority. A recurring payment: the dusk settle. A book the pack files: `WaterLedger`. A business
  that bills: `Business`. A debt on record: `contracts` instruments. Paying a supplier: `payTerms`. A sink:
  `drain`. Each new item above sits on one of these.
- **C2 — unifying or adding a head.**
  - `Feeder.source` → `sources`: `source` is **deleted** in W1, both rows edited.
  - `isGenerating` → `outputW > 0`: **deleted** in W1.
  - The dusk settle → the daily bill: the **money leg of grid street lighting moves** to the midnight
    settle; `Locality.settleStreetLighting` keeps its goods leg and keeps its money leg **only** for
    localities that still state `costPerStreetNight` (none in Terminus after W6; the oil-lit town pays by
    procurement). Survivor: the `costPerStreetNight` + `supplier` fields, used by no shipped row after W6 —
    retired by `lint:row-repeats`-style census at /finalize if still unused (recorded in the sweep).
  - `availablePowerW` (ceiling) and `drawNowW` (what it takes) are two questions, both kept.
  - `WaterPowered` survives beside `PowerSource` — C5.
- **C3 — generic names.** `PowerLedger` could hide a duplicate of `WaterLedger` — it is one, deliberately
  (C4). `Dispatch`, `Utility`, `PowerMeter` each name one concept that nothing else carries.
- **C4 — look-alikes after this build.** `WaterLedger` and `PowerLedger`: two pack registrars with the same
  single-flight file/read. **Debt**, accepted at two; the third consumer promotes the shared part to a
  kernel `LedgerMixin` beside `RegistrarMixin`. `WaterSupply.shareFor(landUse)` (water's short-supply rule)
  and `Dispatch`'s class order are siblings by intent — both are a posted priority over a short supply;
  water shares, power sheds.
- **C5 — deliberate divergence.** (a) `WaterPowered` is the hydraulic take a wheel beside a mill reads
  (`generationW(flow)`); `PowerSource` is delivered output with a price. The mills are not moved to
  `outputW` here — a mill picking up an intertie in its room is a machines-slate question. (b) Power does
  not ride water's `Conduit` object: a feeder is already the compiled twin of a watercourse, and the words
  (`SupplyState`) are shared. (c) Utility arrears are a `contracts` row and wage arrears a `Business`
  field, because a power debtor may be a person with no Business.
- **C6 — fault lines for api-normalization-slate Part 8.** `payTerms` now carries three categories and
  wants a truer name; `ContractApi` has four instrument kinds each with its own writer; two pack ledgers;
  `GridCatalogue` holds reachability *and* dispatch (split candidates named in D7); mills vs `PowerSource`.

## Plan-level decisions

**D1 — the source protocol is a kernel mixin, `PowerSourceMixin`.** `outputW(nowS)` is **async** (hydro
reads the river) and returns what the source can deliver now; `getRate()`; `powerPayee()`;
`supplyReport(nowS)` (the shipped `SupplyReport` shape) so `analyze power` words every source without
knowing its kind. Kernel, because water, arcana and energy share no pack ancestor (CLAUDE.md § *Module
categories*). `isGenerating` is retired; *generating* is `outputW > 0`. `MixinApi.isPowerSource` replaces
the duck in `GridCatalogue`.

**D2 — who is paid.** `powerPayee()` answers `{owner, key}` from the row's `ownerRef` when stated (the
intertie's row states one; the dam's shipped `ownerRef`), else from the title holder of the ground the
source stands on (`ParcelApi.ownerOf`). `Intertie` overrides it to `{beyond}`. How an owner **key** that is
a group resolves to an account is G2.

**D3 — hydro is a subclass, `HydroStation`.** Three of four control structures generate and one sells to a
grid; composing `PowerSourceMixin` onto `ControlStructure` would give two mill races a rate and an owner
they never use. `HydroStation.outputW` = `generationW(await flowAt(reach))`, importing its own pack's
`WatercourseCatalogue` directly (no duck).

**D4 — appliance draw lives on `GridPoweredMixin`.** `drawW` is the rated figure; `drawNowW()` =
`isPowered() && isRunning() ? min(drawW × duty, ceiling) : 0`. `isRunning` is a hook: a light and a pump
answer `isOn()`, a charger *a battery on it that is not full*, a cold store `true` with
`duty = climateDuty()`. Not on kernel `Powered`: its other composers (the mills) draw nothing a meter
counts.

**D5 — a thermostat's draw is its duty, off the envelope.** `climateDuty()` is 1 while the interior is
past the setpoint and `leak / capacity` while it holds. So a cold case reads its rated draw during
pull-down and less while holding — the transcript's fixed *400 W* is illustrative (once-over list).

**D6 — the posture still caps a premises.** A premises' load is `min(Σ drawNowW, band ceiling)`. The intake
pump states no `drawW` and draws its posture's ceiling.

**D7 — load, dispatch and the rate are computed in `GridCatalogue`, synchronously, from cached source
outputs.** Per trunk: `Dispatch.plan(sources sorted by rate, premises loads, utility terms)`. It is
recomputed on **load events** (an appliance posts a changed draw; the dusk settle posts street loads; a
sunrise schedule drops them; `sever`/`splice`; an order, enrollment or arrears change) and on **source
events** — `refreshSources(trunk)` re-reads every `outputW` on a **game-hour tick** (`WorldClockApi.every`,
armed on first compile) and whenever a source's own setter changes its capacity. *Why a tick:* river flow,
wind and sun move with no event to hang a recompute on; the tick walks trunks with live load (two today),
not premises, and a jump fires it once per skipped hour so integration stays stepwise. The interval is a
module constant, not a setting. `energizedAtSync` becomes *no cut on the path and the trunk's supply > 0*;
`supplyStateAt` answers `overdrawn` for a shed premises. If `GridCatalogue` outgrows its sentence, the
dispatch state moves to its own singleton — noted, not done.

**D8 — the meter is a value class in a filed ledger; nothing new in Mongo.** `PowerLedger`
(`RegistrarMixin(SingletonMixin(Idea))`) holds one `PowerMeter` per live premises in memory and files each
as a `power-ledger` document — the persistence model's fourth thing, *history is a ledger, filed as a
document*. Not `ParcelRecord` fields (title is not a kWh log), not `holder_snapshots` (a meter is neither a
container nor a body), not a new collection. Filed on every order / enrollment change, on each tick, and
at the settle; single-flight per subject. Survives a restart because the clock pauses at shutdown and each
book carries `lastS`.

**D9 — an appliance posts; the meter integrates; no sweep.** When a grid appliance's state changes (switch,
load, move, its room standing up), the ledger re-reads **that one loaded room's** grid appliances and
replaces the book's entries for `(room, line)` — `line` is the appliance's template path, so four of one
lamp row are one line and the key is authored, durable and independent of instance ids. A room that
unloads leaves its entries standing (the fridge is still running). Before any change, and at every
dispatch, the book `accrue`s `[lastS, now]` at the draws, rate and shed state that held — exact for
switched loads, hour-sampled for duty. The **roll** (one filed document) lists extents with a live book,
so a restart and the midnight settle reach every premises that drew and none that did not.

**D10 — shedding is a gate, not a switch.** `Dispatch` returns shed lines and shed premises;
`GridPowered.isPowered()` reads them from the ledger, so a shed lamp's own `on` is untouched and it returns
to whatever it was. The plan is a pure function of desired loads and supply, so restoration is the same
computation with more supply — reverse order falls out, and nothing flaps. A shed interval joins the
book's bounded ring so `poweredTrajectory` warms a fridge correctly across it. Sequence and defaults are
the requirements'; `Utility.classOrder` overrides; the within-class tie-break is G8. A premises on a
feeder **no utility serves** sheds its own posted order with no enrollment and is never billed (the code
path for G6, whatever the author writes).

**D11 — the bill is a midnight settle in `PowerLedger`.** A `cron` at 00:00, idempotent per day, with
catch-up on load if a day was missed. Per live book: bill = Σ line cost, rounded once to the hundredth;
arrears first, then the day, each `payTerms(payer, utility, …, 'utility')` for `min(balance, due)`; the
shortfall is `ContractApi.writeArrears`; the credit is a second leg the other way. Per trunk: the utility
pays each source its rate × the kWh it supplied (`'cogs'`), and an intertie's share is `BankingApi.drain`.
Street lighting is a book whose payer is the locality's treasury (`Locality.resolveTreasury`). A book with
nothing accrued posts nothing and leaves the roll.

**D12 — arrears are a `contracts` instrument.** Kind `arrears`, issuer the debtor, holder the utility,
`origin` the premises extent, no rate, no security, no default horizon, excluded from repayment splits.
That is *the record a lender reads* (`instrumentsOf`), it survives a restart, and `Dispatch` reads
`arrearsOwed` (cached on the book, refreshed at the settle and on payment) for the first class. It is the
smallest piece of credit-slate's deferred *charge account*; C6 records it.

**D13 — the utility is a subclass of `Business`.** `Utility extends Business` adds `margin`, `flatRate`,
`classOrder`, `feeders`. One object (P19: the Exchange's works were merged into its Business for the same
reason). It tells the catalogue which trunks it serves as it stands up; businesses are enumerated at boot
by the roster tick, and W4 **verifies** that before relying on it — a served trunk whose utility is not
standing must refuse to dispatch as unserved (a diagnostic), never bill nobody silently.

**D14 — the hundredth is W0, and authored amounts stay zorkmids.** See M1. `CurrencyRecord.minorPerUnit =
100` is a scale within one currency, not the cross-currency rate the record's header forbids. The renderer
prints a whole amount as before and a fractional one with two decimals (`2.06 zorkmids`, `0.20`). W0 first,
because every later wave prices kWh in hundredths and because it is the riskiest change to land alone.

**D15 — the `power` verb** as in the command layer: one view, a controller per subcommand, every decision
on `PowerLedger`.

**D16 — sources.** `Intertie` (energy): `outputW = capacityW`. `WindSource`: `½·ρ_air·A·v³·η` between
cut-in and cut-out, `v` from the weather field at its place. `SunSource`: noon irradiance × sky factor ×
(1 − cloud) × sky exposure × area × η. `ManaConverter` (arcana): node τ/s × 1 kJ/τ × 0.40 (the node read
pends G7). Each is a fixture `Thing`.

**D17 — staging tools.** Title: `Session.open(handle, {parcels})` (ships). An empty account: the harness's
purge (ships). Limiting the intertie or a converter: the stage route calling the row's own setter
(`setCapacityW`). Night: `clock-advance`. A calm: `weather-pin` to the type whose wind is under cut-in.
**Owed:** a flow pin — a `@TestOnly` `WatercourseCatalogue.setFlowPin(reach, m3s | null)` reached by the
stage route (no testharness subcommand: packs cannot add one).

**D18 — drive files.** `packages/wire/tests/hundredth.dirty.wire.test.ts` (M1's ten steps),
`packages/wire/tests/power-utility.dirty.wire.test.ts` (the 22 blocking steps),
`packages/wire/tests/power-utility.soak.dirty.wire.test.ts` (the three span steps),
`e2e/tests/power-utility-walk.spec.ts`.

## ⭐⭐ Host placement

| item | host | what composing it claims about the host's other composers |
|---|---|---|
| `PowerSourceMixin` | five new/renamed classes | nothing else composes it. Not on `ControlStructure` (D3), not on `ManaMain` (a line is not a source of electricity). |
| `drawW`, `drawNowW` | `GridPoweredMixin` | every composer draws from a meter — the mixin's own claim. No guard. |
| shed gate | `GridPoweredMixin.isPowered` | every composer can be shed; true |
| `climateDuty` | `ClimateControlMixin` | both composers are thermostats |
| `margin`, `classOrder`, `feeders` | `Utility` (a subclass) | **not** `BusinessMixin` — 76 businesses would carry a margin |
| `essential` | `ParcelRecord` | every parcel can answer; one will say yes at ship (the infirmary). It sits with `powerBand` and `waterSource` as a posture, and a second utility can read it. ⚠ quiet-no → once-over list. |
| `powerOrder`, `demandResponse` seeds | `TitleClaim` → read once into the book | authored on the premises row, per the author's surface; empty on every shipped claim. The **live** order and enrollment are the book's, not the parcel's. ⚠ once-over list: two energy-shaped seeds on a kernel claim. |
| street `drawW` | `PublicLighting` spec | every lit street has lamps that take something; the oil-lit ones state none and the grid supply ignores them |
| `sources` | `Feeder` | a spur has none, as today |
| dispatch state | `GridCatalogue` | singleton |
| `arrears` kind | `ContractRecord` | one more instrument beside three |

No guard re-narrows any host.

## Convention conformance

- **`props:` / `cast:`** — the intertie is a `props:` entry of the goods yards' `yard.yaml`; test-world
  sources are props of test-fixture places. No `container:`, no `populates:`.
- **Locations, not rooms** — code and prose say *place* / *premises*; `roomPath` survives only as the
  existing local name in `GridPowered`.
- **Paths** — classes under `/system/energy/{thing,idea,lib}`, `/system/water/thing`, `/system/arcana/thing`;
  the utility and intertie **rows** in the realm's packs (`/world/terminus/…`), feeder rows in the commons.
- **Module scope declares** — the tick and the cron are armed from the catalogue's first compile and the
  ledger's first load, never at module scope or boot.
- **Import boundary** — packs import the kernel by package specifier; arcana and water import only the
  kernel `PowerSource`; energy imports neither. Verify `platform/idea/Business` is on the server's
  `exports` map before W4 (`ElectricPump` already imports `platform/thing/Pump`).
- **Verbs on objects** — every act is a `PowerLedger` or `PowerMeter` method; no `XApi.verb(host, …)`.
- **P3 refuse / skip / throw** — a source that fails to load is a compile **problem** and supplies 0 (as an
  unjoined street does today); a book that cannot be filed is a `persistence` diagnostic; a bill that
  cannot be paid is arrears; a credit the utility cannot cover is carried on the book and told on `power`;
  every `power` refusal is a reason row.
- **P4 no duck typing** — `GridCatalogue` narrows on `isPowerSource`; `PowerReading` narrows on
  `isPowerSource` / `isPowered` / `isWaterPowered`; the two existing ducks are removed.
- **P5** — controllers render; see the command layer.
- **P6 persistence per content** — the ledger's documents are the only new persisted state; a staged
  appliance still persists nothing, and its draw is re-posted when its place stands up.
- **P7 load on use** — sources load from `Feeder.sources`; books from the roll and from an appliance's own
  premises; the utility registers as it stands up (D13); the catalogue itself is reached from a locality's
  `supply`. No boot entry.
- **P18** — no row line is deleted for equalling a class default; `drawW` has no class default at all.
- **P19** — `PowerLedger` copies `WaterLedger` and the reason holds (history a restage must not erase).
  `Utility` does *not* copy the TPA's Business-plus-works split.
- **Gates:** `lint:family` whole, and specifically `lint:imports`, `lint:module-scope`, `lint:instanceable`,
  `lint:mixin-names` (`PowerSource`), `lint:mixin-clusters`, `lint:data-ideas` (`Utility` has behavior;
  `Feeder` is already counted), `lint:reachability` (the `power` view is conferred; every new row is
  named), `lint:command-views` + `lint:one-word` + `lint:view-keys`, `lint:power-posture`, `lint:schema`
  (the `contracts` doc gains the kind's invariant), `lint:row-repeats`, `lint:lib-statics`,
  `lint:no-authored-faucet`, `lint:graph-walks`, `lint:test-bootstrap`.

## Waves

**W0 — the hundredth.** D14, M1. Kernel `Currency`, `Money.render`, `Coinage`, `BankingApi.money`; every
reader, dial, literal, raw render and parser in the census; the eight `*Minor` rows; the wire scaffold;
the test sweep (~150 files assert amounts — mechanical). Whether fractions may be typed waits on G5: until
answered, parsers convert whole zorkmids and refuse anything else exactly as now.
*Acceptance:* `lint:family`; `test:near` + the touched packs' vitest; the hundredth drive's ten steps;
a 3-zorkmid drink still reads *3 zorkmids* and an 8% tax on it shows hundredths.
*Commit:* `feat(currency): money is stored in hundredths of a zorkmid`.

**W1 — the source protocol, and the grid reads watts.** D1–D3, D16 (intertie only). Kernel
`PowerSource.ts`, `Mixins`, `MixinApi`; water `HydroStation` + the aqueduct row's class; `ControlStructure`
loses `isGenerating`; energy `Intertie`, `Feeder.sources`, both feeder rows, `GridCatalogue` resolving and
caching outputs with the hour tick; `PowerReading` over `supplyReport`, its ducks removed; the flow pin
(D17).
*Acceptance:* unit — a dry flow lowers `outputW`; a feeder with two sources compiles; `energizedAtSync` is
false at zero supply. `analyze power` on the dam, the intertie and a Heart's Delight mill.
*Commit:* `feat(energy): sources report watts and the grid reads them`.

**W2 — draw, load, dispatch, the rate.** D4–D9. `drawW` on `GridPoweredMixin` and each composer's
`isRunning`; kernel `climateDuty`; `Dispatch` (supply side and rate only); `PowerMeter`, `PowerLedger`, the
`power-ledger` kind, the roll; `ParcelApi.powerOf`'s `premises`; `GridReading`'s load / supply / rate lines.
*Acceptance:* unit — `Dispatch.plan` (cheapest first, the marginal rate, a flat rate); `PowerMeter.accrue`
across a rate change; a book round-trips its document. A light switched on moves the feeder's load.
*Commit:* `feat(energy): appliances draw, feeders carry load, the rate follows the marginal source`.

**W3 — shedding, the order, `power`.** D10, D15. `Dispatch`'s shed plan; the gate in `isPowered` and
`poweredTrajectory`; `essential` on the claim; the order and enrollment on the book and their claim seeds;
the `power` view, four controllers, reason rows; the in-premises shed / restore lines; `supplyStateAt` →
`overdrawn`. Blocked in part by G3, G8, G9, G11.
*Acceptance:* unit — every rung of the sequence, essential never, restoration by recompute, a fridge's
envelope across a shed interval. `power` in a held premises; *This isn't your meter.* for a visitor.
*Commit:* `feat(energy): load sheds by consent first, and power reads your meter`.

**W4 — the bill.** D11–D13. Kernel `PnlCategory` `utility`, `payTerms`' category, `ContractKind`
`arrears` + the two statics + the schema doc; energy `Utility`; the midnight settle; street loads as a
book and `PublicLighting.drawW`; the sunrise drop. Blocked in part by G2, G4, G10.
*Acceptance:* unit — a day's bill at two rates; arrears first; a credit; a source paid; the sink shrinks
supply by exactly the import cost (`BankingApi.reconcile` balanced). A settle with an empty book posts
nothing.
*Commit:* `feat(energy): the utility bills the day's kWh, pays its sources and records arrears`.

**W5 — wind, sun, the converter, a premises on its own source.** D16; D10's unserved-feeder path.
`WindSource`, `SunSource` (energy), `ManaConverter` (arcana); test-fixture rows for drive 20–21. Blocked in
part by G6, G7.
*Acceptance:* unit — the cubic law with cut-in and cut-out; zero at night; the converter's 0.40.
*Commit:* `feat(energy): wind, sun and the mana converter answer the source protocol`.

**W6 — Terminus, the docs, the drive.** Content: the intertie fixture in the goods yards (lit, with a
`look` by day and night — R5) and on `terminus-main`'s `sources`; the dam's `rate`; `Terminus Power`
(`Utility` row, city-appointed, `banksAt`, `feeders`); `drawW` on every grid row (the hall light, the cold
room, the blood fridge, the charger); street `drawW`; the infirmary `essential`; `university-avenue` and
`counting-houses` on the grid (cleanup 5); G1's appliances once answered. Docs: `energy.md` rewritten for
the model (and cleanup 6 — the retort ships), `electricity.md` states the grid's abstraction (11),
`energy.yaml`'s comment (7), `ManaMain`'s docstring (8), `banking.md`, `credit.md`, `parcel.md`,
`watershed.md`, `help power`. Then the blocking drive, the walk, `pnpm test`, the MR.
*Commit:* `feat(terminus): Terminus Power, the up-country intertie, and every appliance's draw`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read your meter | `power` | `GridPoweredMixin` (`environment`, `peers`; `ColdRoom` via `inventory`) — G9 | the premises' `power-ledger` document | the ledger loads on the first read; the book by the giver's `powerOf` premises | none; the holder check is the model's |
| post an order / enroll | `power order`, `power enroll`, `power withdraw` | same | the book | same | `appliance` is a required string with no default — an absent one is the *list* form, by subcommand arity, never a silent default |
| a source on a feeder | — | — | the source row + `Feeder.sources` | `StuffApi.singleton` from the feeder row at compile | — |
| the utility's terms | — (row) | — | the `Utility` row | stands up with the businesses; registers its feeders | — |
| `analyze grid` additions | `analyze grid [pole]` | shipped | the catalogue's dispatch state | shipped (lazy compile) | shipped |
| `analyze power <source>` | `analyze power` | shipped | `supplyReport` | the target is in reach | `subjectRequires` stays `TangibleMixin` |
| the bill | none (midnight) | — | the roll | the ledger, loaded by the catalogue, which a locality's `supply` or any appliance reaches; catch-up settles a missed day | — |
| `essential`, seeds | — | — | the claim in `pack.yaml` | parcel registry, at install | — |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| read load, supply and the rate in any premises | W2 |
| the holder sees draw, kWh and cost per appliance; nobody else | W2 (book), W3 (`power`, the gate) |
| every source readable, moving with its physics | W1 (dam, intertie), W5 (wind, sun, converter) |
| the rate rises with a dearer source; each kWh at the rate when drawn | W2 |
| post an order, enroll, withdraw; posted loads first, credited | W3, W4 (credit) |
| whole premises after, in class order; essential never; restoration | W3 |
| a premises with its own source sheds its own order | W5 (G6) |
| a daily line for exactly the kWh drawn; none on an idle day | W4 |
| arrears: shown, first among whole premises, never cut off | W4 (G4, G10) |
| the intertie's cost leaves the economy | W4 |
| a second source supplies only what the cheaper cannot | W2 |
| street lights paid by the kWh | W4, W6 |
| one intertie row, no code | W1, W6 |
| survive a restart | W2 (ledger), W4 (arrears) |
| whole amounts read as before; computed ones show hundredths | W0 |

Nothing is unmapped; five criteria carry a gap.

## Test & gate strategy

- **Unit:** `Dispatch.plan`, `PowerMeter` arithmetic, each source's physics, `climateDuty`, the settle
  against a stub clock, the renderer and cash rounding, `powerOf`'s premises rule.
- **Only the drive proves:** affordance of `power`, the in-premises lines, the statement, a restart, the
  boot-order of utility and catalogue, the sink on the central bank's ledger.
- **Blocking drive, pace and staging:**

| steps | pace | staged by |
|---|---|---|
| 1, 2, 3, 5, 14, 22 | instant | — |
| 4 | instant · staged | `Session.open(…, {parcels})` |
| 6, 7, 9, 13, 17 | short | `testharness clock-advance` (six hours; past midnight; to dusk) |
| 8 | staged | the flow pin (owed, W1) |
| 10, 11, 12 | staged | stage route → `Intertie.setCapacityW` |
| 15, 16 | staged | the harness purge; then G4 |
| 18 | instant | `sever` / `splice` |
| 19 | restart | `WIRE_BOOT=1` |
| 20 | instant · staged | test-fixture rows; night by `clock-advance`; calm by `weather-pin` |
| 21 | instant · staged | test-fixture rows; stage route on the converter |

- **Soak drive** (after merge, the lane's): the three span steps. Their arithmetic is unit-tested here: a
  season of flow against `HydroStation.outputW`, thirty settles, a sun source over a season's day lengths.
- **B2:** each drive checkpoint is made to fail once (a wrong rate, a missing line, an unshed sign).
- **Suite:** `pnpm test` once at code-complete and once at `/finalize`; `test:near`, touched packs' vitest
  and `lint:family` everywhere else. W0 alone touches enough tests that its `test:near` is long — that is
  still not the full suite.

## Risks & opens

- **The gaps above.** G2 and G4 block the money half of the blocking drive; the build should surface them
  the moment W3 lands rather than at the drive.
- **The transcript's numbers are illustrative.** Shipped Terminus load is dominated by the intake pump's
  60 kW posture; the dam's kW depends on the Cold Fell's real flow. The drive asserts relations (the rate
  is the marginal rate plus the margin; the intertie carries the difference), not *180 kW* or *41 kW*.
- **Day-one shedding.** If the dam at ordinary flow makes less than the pump's posture, the intertie is
  marginal from boot and the *rate now is 0.15* of drive 2 is false on a fresh world. W1 measures it; if
  so it is a content fact to return to the owner, not a dial to tune.
- **Boot order** (D13) and the catalogue's known boot-race recompile: the ledger must not dispatch against
  a premature grid.
- **`drain`'s ledger category** and the utility's P&L (W4 verifies).
- **The `contracts` collection is `reset: wipe`** — arrears go with the nightly reset, as loans do.
- **Hiring-mods** edits `house.yaml`; W0 touches it only under G5.
- **Stop and ask, do not guess:** anything that would add a setting key, a `testharness` subcommand, a
  verb, a meter object in the world, or a new `eslint-disable`.

**For the once-over (decisions the owner may not have registered):** `essential` and the two seeds on
every claim, one row answering yes (P2 — the owner's to accept); a holding cold store reads its duty, not
its nameplate (D5); arrears are a fourth `contracts` instrument (D12); grid street lighting is billed in
arrears at midnight, so a broke locality's lamps light and it falls into arrears rather than standing
cold at dusk; enrollment and the order are cleared when title transfers (consent is the holder's).

## Deferred seams

- Fuel sources, the dynamo, gas, vehicle fuel → energy-industry-slate E6–E9; a fuel power house composes
  `PowerSourceMixin`.
- Market Street's intertie and the lounge's converter row → demand-slate § 6b build 2 (rows only, plus G6/G7).
- Durable cuts, the lineman's work orders, the regulator, the ownership fork → power-utility-slate.
- The charge account → credit-slate; `arrears` is its first row kind.
- Mills on `PowerSource`, shaft coupling → machines-slate.
- A kernel `LedgerMixin` at the third ledger; splitting dispatch out of `GridCatalogue` →
  api-normalization-slate Part 8.
- Real meter readings, civic standing for savings → mirror-slate, fridge-design-pack Part 5.

## Critical files

Read first, in this order:

1. `docs/requirements/power-utility-requirements.md`; `docs/slates/trades/power-utility-slate.md` § *Reuse
   ledger*.
2. `packages/content/energy/src/idea/GridCatalogue.ts`, `src/lib/GridPowered.ts`, `src/idea/Feeder.ts`,
   `src/idea/reading/GridReading.ts`.
3. `packages/server/src/mud/lib/supply/{Powered,WaterPowered,SupplyState}.ts`.
4. `packages/content/water/src/thing/ControlStructure.ts`, `src/idea/reading/PowerReading.ts`,
   `src/idea/WaterLedger.ts`.
5. `packages/server/src/mud/lib/banking/{Money,Currency,Coinage,LedgerEntry,Payable}.ts`;
   `api/banking.ts`; `platform/idea/api/BankingLogic.ts` (`payTermsImpl`, `drainImpl`).
6. `packages/server/src/mud/lib/employment/{CreditTerms,ContractRecord}.ts`;
   `platform/idea/api/ContractLogic.ts` (`writeUnclaimedImpl`, `instrumentsOfImpl`, `recordRepaymentImpl`).
7. `packages/server/src/mud/platform/idea/{Business,Locality,ParcelRegistry}.ts`;
   `lib/parcel/ParcelRecord.ts`; `lib/thermal/ClimateControl.ts`.
8. `packages/content/transport/src/thing/HarborBook.ts` and its `berth.yaml` (a pack verb with a
   subcommand, a filed record, `Payable`).
9. `packages/content/terminus/pack.yaml`; `packages/content/world-seed/content/stuff/idea/Feeder/*.yaml`;
   the four Locality rows; `packages/content/terminus/content/world/terminus/budget.yaml`.
10. `docs/subsystems/{energy,banking,credit,parcel,command-spec,persistence,testing}.md`;
    `docs/measurement.md`; `docs/stewardship-doctrine.md` Law 2.

## Drive record

*(appended at build time)*
