# Power utility — implementation plan

Executes [power-utility-requirements](../requirements/power-utility-requirements.md) as revised at
`292091ade7` (*backup sources, re-held dorms, the cost column, D15 approved*): energy-industry **E1–E5** plus
the hundredth-of-a-zorkmid storage sweep. **Kind:** feature. **Lead end:** kernel — the money unit and the
kernel protocols land first, then the energy / water / arcana packs, then Terminus content. Seven waves
(W0–W6), each ending at a commit; a 22-step blocking drive, a 3-step soak drive and a browser walk.

This plan is engineering only. Where the requirements' surface does not say what a person perceives, the
item is listed under *Product gaps* and **not decided here**.

**Revision 3 (2026-12-02).** Against revision 2: Duncan Hall and Seznick House are re-held under
`group: terminus` (D21); a premises on a feeder may name its own source as a **backup** (D7); `power` marks
a same-pen premises' cost *not billed* and drops the cost column under a free utility; wind, sun and
converter rows state a rated capacity; the street-lighting money leg is retired (D22); **D15 is approved by
the owner**. Revision 2 had moved money to the pen rule, dropped *essential*, moved the feeder rows and
made `power` a platform verb.

## Product gaps for the owner (P16)

**None remain.** G1–G12 and G-A, G-B, G-C are closed by the requirements at `292091ade7` and built as
ruled. One standing rule replaces G-A: a premises or source across a pen whose holder is a **group** (no
account) is a recorded authoring diagnostic at each settle — never a silent skip, never a feature.

## Grounding

Verified by opening the files this cycle. Paths are relative to the worktree root.

**The grid (energy pack, `packages/content/energy/`)**

- `src/idea/Feeder.ts` — data `Idea` (`NamedMixin(Idea)`), fields `key · source · nodes[{name, at, buried}] ·
  branchesFrom`. **One `source` per trunk**; a spur names `null`. `FEEDER_PATH_PREFIX =
  '/stuff/idea/Feeder'` — the commons, which no one holds title to.
- `src/idea/GridCatalogue.ts` — singleton `Idea` implementing the kernel `StreetLightingSupply` and
  `SupplyReporting`. Compiles every feeder row, found by `Template.findDescendants(FEEDER_PATH_PREFIX)`
  (~L464), into `nodes · downstream · traceUp · nodeAt · sources`. A source is resolved by
  `StuffApi.singleton(path)` and **duck-typed** to a private `Generator { isGenerating(): boolean }`
  (`resolveSource`, ~L621). `energizedAtSync(node)` = the source's `isGenerating()` and no cut on the path.
  `supplyStateAt` returns `cut` or `dry`; `overdrawn` is deferred. Cuts are in memory (`cuts`, `cutSince`, a
  64-entry `outages` ring); `poweredTrajectory(node, from, to)` is the cut complement as a `Piecewise`.
  `lightStreets(paths)` returns the energized subset and consumes nothing. The compile is lazy, with a
  throttled recompile for the boot race. **It never reads a watt.**
- **Readers of the old feeder path** (the census ruling 5 asks for): `Feeder.ts` (`FEEDER_PATH_PREFIX`,
  `TEMPLATE_PATH_PREFIX`), `GridCatalogue.ts` ~L464, `src/__tests__/GridCatalogue.test.ts` ~L61 (fixture
  paths), `docs/subsystems/energy.md` ~L44, and the two rows themselves
  (`packages/content/world-seed/content/stuff/idea/Feeder/terminus-main.yaml`, `terminus-mayfield.yaml`).
  No wire or e2e file names the path. Parcel claims and `LineAccess` rows cite a feeder by **key**
  (`terminus-main:avenue`), never by path, so they do not change.
- `lib/stuff/Template.ts` `findByPathInfix(infix)` (~L993) — the root-agnostic roster read the material
  library uses (`'/idea/material/'`): a kind found under the same branch in every pack.
- `src/lib/GridPowered.ts` — `GridPoweredMixin` extends the kernel `PoweredMixin`. Resolves the premises'
  band and feeder lazily (`ParcelApi.powerOf(roomPath)`), re-resolves on `onMoved`. `availablePowerW()` =
  the **band's whole ceiling** while powered. No draw field. A non-Containable host (a `ColdRoom`) is
  metered against itself.
- Composers: `thing/ElectricLight`, `thing/ColdStore`, `place/ColdRoom` (both over kernel
  `ClimateControlMixin`), `thing/ElectricPump`, `thing/Charger` (unpowered while carried).
  `thing/LineAccess` affords `sever` + the kernel `splice`; `thing/FuelStore` is the oil-lit supply.
- `src/idea/reading/GridReading.ts` + `content/system/energy/idea/reading/grid.yaml` — the `grid` channel.
- `content/settings/energy.yaml` — band dials 3000 / 12000 / 60000 W and `energy.stormFaultRate`; its
  comment claims overdrawn is computed (cleanup 7).

**Grid rows that ship** — `ElectricLight` 1 (Seznick House's hall light), `ColdStore` 2 (the infirmary's
blood fridge and the freezer box nested in it), `ColdRoom` 1 (the general store's, 1500 W cooling
nameplate, `general-store/cold-room.yaml`), `ElectricPump` 1 (the Wharfside intake), `Charger` 1 row (one
per Duncan Hall dorm room; also sold at the general store's counter). The general store has **no electric
light and no plugged-in charger** today.

**The source (water pack)**

- `packages/content/water/src/thing/ControlStructure.ts` — `WaterPoweredMixin(Thing)`; `generates` boolean,
  `isGenerating()` (~L173), `generationW(flow) = ρ·g·h·Q·η`, `ownerRef`. **`isGenerating` has exactly one
  reader: `GridCatalogue`.** Four rows ship; three generate; only the aqueduct house
  (`packages/content/terminus/content/world/terminus/wharfside/thing/aqueduct-house.yaml`) feeds a grid —
  the other two are mill races read by `GristMill`, `Sawmill`, `Stamper` through
  `MixinApi.isWaterPowered` + `generationW(flow)`.
- `packages/content/water/src/idea/reading/PowerReading.ts` — the `power` channel; consumers and the
  catalogue are **duck-typed** (`asDriven`, `flowAt?`). Flow is async (`WatercourseCatalogue.flowAt`).
- Kernel `lib/supply/`: `Powered.ts`, `WaterPowered.ts`, `SupplyState.ts` (`overdrawn`, `SupplyReport`,
  `StreetLightingSupply`), `Battery.ts`.

**Parcels and the pen**

- `lib/parcel/ParcelRecord.ts` — `TitleClaim` / `ParcelRecord` carry `reach · feeder · powerBand ·
  waterSource · published`. `waterSource` is the shipped precedent for a claim citing a thing by **template
  path**. `platform/idea/ParcelRegistry.ts` `powerOf(path)` (~L158) walks `parentParcel` taking the first
  band and first feeder independently. `ParcelApi.ownerOf(path)` is the title walk; `ParcelOwner` is
  `group | player | organization`; `ParcelRegistry.ts` ~L1017 renders a holder as a key string.
- Terminus claims (`packages/content/terminus/pack.yaml`): the realm root is `commercial` held by
  `group: terminus`; eleven premises (the general store, the infirmary, …) declare only a feeder; Seznick
  House is `group: mayfield-holdings`. Duncan Hall's dorms are `group: duncan-hall`
  (`packages/content/eternal-university/pack.yaml`). `scripts/check-power-posture.ts` is
  `lint:power-posture`.
- **What reads the two landlord groups** (the census D21 needs). `duncan-hall` holds four claims in
  `packages/content/eternal-university/pack.yaml` (the hall, its dorms, `campus-farm`, `campus-field`);
  `mayfield-holdings` holds one in `packages/content/terminus/pack.yaml` (Seznick House). Both groups are
  declared in their pack's `requires.groups`, are **empty at boot and fall to the founder**. Their readers:
  the staff organizations whose `appointingAuthority` is `{kind: committee, parcel: <the extent>}`
  (`duncan-hall/idea/college.yaml`, `mayfield-row/idea/agency.yaml`) — a committee is *whoever holds the
  parcel*, so it follows the title; the doc comments in `Katie.ts` and `Walter.ts`; and tests that build
  an owner fixture by name (`DormWarren.test.ts`, `DormHouseplant.test.ts`, `KatieProvisioning.test.ts` —
  which also asserts the manifest's `duncan-hall` group — and `SeznickHouse.test.ts`). Dorm and flat leases
  are `grants[]` on the unit parcels and name the tenant, not the landlord group. No source file gates on
  either group's name.
- A test character gets title through `Session.open(handle, {parcels})` → `ParcelApi.transfer`.
- `AccessApi.can(giver, action, resource)` resolves the title holder and dispatches on its kind.

**Street lighting**

- `platform/idea/Locality.ts` `settleStreetLighting` (~L397): once per night, asks the supply
  `lightStreets`, and — only when `costPerStreetNight > 0` and a `supplier` is named — posts one
  `BankingApi.appropriate` from `resolveTreasury()`. Fired from `WorldClockRegistry` through
  `AddressLogic.settleStreetLighting` (~L313).
- `terminus-city` and `wharfside` name `GridCatalogue` at cost 0. **`university-avenue` and
  `counting-houses` (world-seed) still pay the general store 4 a street-night** (cleanup 5) — the **only**
  two rows that use the money leg. Heart's Delight states neither field: it burns a `FuelStore`
  (`fuelPerStreetNight` + `supply`) and buys its oil through procurement. Five grid
  street rows carry `publicLighting {flux, seniority}`.

**Money**

- `lib/banking/Money.ts` — integer `minor`. `lib/banking/Currency.ts` — a code registry with **no scale**;
  `renderMinor` prints `${minor} ${unit}`; denominations 25 / 5 / 1; `Coin.denomination` is persisted.
- `api/banking.ts`: `transfer` (owner-gated), `payTerms(shopAcct, supplierAcct, amount, memo)` (a `payment`
  leg, category `terms`, no owner check, all-or-throw, already called from a pack), `appropriate`,
  `drain(fromAcct, amount, memo)` (the central-bank sink), `balanceOf`, `primaryAccountIdOf`.
  `PnlCategory` has `cogs` and no `utility`. **No bill or standing order exists.**
- `platform/idea/cmd/banking/BankStatementController.ts` prints `±amount  memo  (balance N)` per ledger
  leg — the layout the revised transcript uses.
- Debt: `CONTRACT_KINDS = [gig, loan, note, unclaimed]`; `ContractApi.instrumentsOf(ownerKey)` is what
  `bank book` / `house book` print (`HouseBookController` prints only the `owes` side today: loans, terms
  payable, wage arrears — no receivables section); `recordRepayment` pays a row down.
- Business: `platform/idea/Business.ts`; account by `EmploymentApi.operatingAccountOf(business)`.
- `platform/thing/Tariff.ts` exists — the name is taken.

**Commands**

- A pack verb is afforded only by a pack class's `static commandContributions`; **nothing a pack ships is
  person-innate**. Innate verbs are kernel: `lib/character/Persona.ts` (~L244) confers
  `platform/cmd/civics/title.yaml` through `self`. A kernel class may never name a pack's view.
- The shipped shape for *a platform verb over what packs ship* is `analyze`: a kernel controller, pack
  rows found by path infix (`<root>/idea/reading/<channel>`).
- The platform pack has no `cmd/energy/` directory; the energy pack's is `content/system/energy/cmd/energy/`.

**Persistence, scheduling, staging**

- A ledger is a filed document: `packages/content/water/src/idea/WaterLedger.ts`
  (`RegistrarMixin(SingletonMixin(Idea))`, one `water-ledger` document per subject, single-flight `file`).
- A pack may schedule game time (`WorldClockApi.every` / `cron` / `at`). `testharness clock-advance <dur>`
  fires every schedule in the skipped interval.
- `testharness` is one kernel view; packs cannot add subcommands. It has `clock-advance`, `weather-pin`,
  `daylight-pin`; no title, account, flow or wind tool. The wire harness's stage route
  (`TestHarnessApi.stage(path, method, args)`) calls any `set*`/`add*` on a live object.
  `TestHarnessLogic.ts` ~L1185 purges an account; `wire/src/harness/scaffold.ts` `fundedAccount` funds one.

**Other**

- Wind is a scalar derived from the weather type (`WeatherApi.resolveWeatherFor`); **no wind pin, no calm
  type**. Sun: `light.solar.noonIrradianceWm2`, `CelestialApi.skyFactorAt`, `BiomeApi.isSkyExposed`.
- `lib/thermal/ClimateControl.ts` — `coolingCapacityW` is the cooling nameplate; `envelopeDriveW` removes
  it above setpoint and the envelope's clamp holds the setpoint otherwise.
- `packages/content/arcana/src/thing/ManaMain.ts` — abundant by construction; no rate anywhere in arcana.
- Builds in flight touch none of these files (hiring edits `house.yaml`, which this build no longer
  touches now that typed amounts stay whole).

## ⭐⭐ New substrate

| # | item | where | ledger row · or *genuinely new* |
|---|---|---|---|
| S1 | `PowerSourceMixin` / `PowerSource` protocol | kernel `lib/supply/PowerSource.ts` | *a source's output* — generalizes the grid's private `Generator` duck, which is deleted |
| S2 | `HydroStation` | water `src/thing/HydroStation.ts` | *a source's output* — `PowerSourceMixin(ControlStructure)` |
| S3 | `Intertie`, `WindSource`, `SunSource` | energy `src/thing/` | *an import* (*genuinely new*: the first import with a money leg) · wind/sun *genuinely new* |
| S4 | `ManaConverter` | arcana `src/thing/ManaConverter.ts` | *genuinely new* (arcana and tpa searched: no converter) |
| S5 | `Feeder.sources` (list); feeder rows found by infix under any root | energy | *the grid* — generalizes `source` and the commons prefix, both retired |
| S6 | `Dispatch` (value class) | energy `src/lib/Dispatch.ts` | *shedding by a posted order* + *overdrawn* |
| S7 | `PowerMeter` (value class) | energy `src/lib/PowerMeter.ts` | *the premises meter* + *integrating a draw over game time* |
| S8 | `PowerLedger` (registrar singleton) + document kind `power-ledger` | energy `src/idea/PowerLedger.ts`, `content/kinds/power-ledger.yaml` | *integrating a draw* — the `WaterLedger` shape. No new collection. |
| S9 | `Utility` | energy `src/idea/Utility.ts` | *a business that bills* — a subclass of kernel `Business` |
| S10 | `drawW` + `drawNowW()` on `GridPoweredMixin` | energy | *a thing that does work* |
| S11 | `powerSource` on `TitleClaim`/`ParcelRecord` — alone, or a backup beside `feeder` (and the seeds `powerOrder`, `demandResponse`); `powerOf` returns `premises` + `source` | kernel | *the premises meter* — the `waterSource` shape |
| S12 | `PnlCategory` `utility`; `payTerms` takes a category | kernel | *a recurring automatic payment* — no new banking static |
| S13 | `ContractKind` `arrears` + two `ContractApi` statics | kernel | *debt on a person's record* |
| S14 | `drawW` on the `PublicLighting` spec | kernel | *shedding by a posted order* — a street is a load |
| S15 | `ClimateControlMixin.climateDuty()` | kernel | *integrating a draw* |
| S16 | `CurrencyRecord.minorPerUnit`, the fraction renderer, `BankingApi.money(units)` | kernel | *money's unit* |
| S17 | `MeterKeeperMixin` / `MeterKeeper` protocol | kernel `lib/supply/MeterKeeper.ts` | *the premises meter* — *genuinely new as a seam*: what lets a kernel verb ask a pack for a premises' meter (D15, **approved**). Searched: `Powered`, `SupplyReporting`, `StreetLightingSupply`, `Payable` — none answers *whose meter is this place on*. |
| S18 | the `power` view + four controllers | **platform** pack view; kernel controllers | the command sheet — replaces revision 1's pack view |
| S19 | reason rows for `power`'s refusals | energy `content/system/energy/reasons/` | the shipped `reason` kind |

Gone since revision 1: `essential` on the claim; `ownerRef` on the source protocol. Revision 3 adds no
substrate: a `ratedW` field on three source classes, a `billing` word on `MeterView`, a receivables
section in `HouseBookController`, and two retirements. Not new: no Api, no
logic singleton, no event, no collection, no settings key, no office or seat.

**Per-item P10–P13.**

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 not a synonym | P13 on the mixin whose sentence it fits |
|---|---|---|---|---|
| S1 `PowerSource` | n/a — behavior | the grid calls `outputW` on every source alike; the intertie's sink is `powerPayee()`'s answer, never an `if (isIntertie)` | `generationW(flow)` asks *what would this flow make*; `outputW(now)` asks *what is it delivering* | *a thing that makes watts for somebody else to draw, at a posted rate* |
| S2 `HydroStation` | n/a | — | it **is** a control structure, plus the claim *feeds a grid* | the claim is the class (1 of 4 structures) |
| S3, S4 sources | n/a | — | `ManaConverter` is not `ManaPowered` (a device spending τ for itself) | each is its own physics, in the pack that owns it |
| S5 `sources` | the feeder is already a data row | — | replaces `source` | `Feeder`: *authored topology* |
| S6 `Dispatch` | n/a — computed | one pure plan; no caller decides shedding | new | value class |
| S7 `PowerMeter` | its persisted form **is** a document | — | new | value class |
| S8 `PowerLedger` | a `filed: register` kind | — | the `WaterLedger` shape (C4) | *the grid's history, as documents* |
| S9 `Utility` | posted terms an author reposts — written fields | pricing is one `rateFor(marginal)` on the utility, not a `switch` in the settle | not a `Tariff` | *a business that sells power* |
| S10 draw | n/a | — | not `availablePowerW` (the ceiling) | `GridPowered`: *works only while its premises' meter is live* |
| S11 `powerSource` | a claim field like `waterSource` | a feeder premises and an own-source premises are one `supplyFor(premises)` in the catalogue; appliances never branch | new | `ParcelRecord`'s utility citations |
| S12 category | n/a | — | generalizes `payTerms` | banking |
| S13 `arrears` | a `contracts` row | — | not a `loan` (no rate, security, default or repayment share) | the contract substrate's instruments |
| S14 street `drawW` | spec field | — | new | `PublicLighting` |
| S15 `climateDuty` | n/a | — | a new read of existing state | `ClimateControl` |
| S16 hundredth | n/a | — | `BankingApi.money` collapses `Money.of(x, BankingApi.compactCurrency())` | currency |
| S17 `MeterKeeper` | n/a | the kernel controller asks one keeper one question; it never learns what kind of meter | not `SupplyReporting` (a supply describing itself to anyone) — this is a holder's private read and three writes | *the keeper of premises' meters for one utility kind* |
| S18 view | a `command-view` document, as every view | — | one verb, one word | platform, because it is person-innate |

**P17 — no new event.** Shed and restore lines go to the **occupants of the rooms of that premises**, for
loaded rooms only. Nothing is emitted globally and nothing leaves the premises.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | Api | why not P1 / P12 / P13 |
|---|---|---|
| `payTerms(fromAcct, toAcct, amount, memo, category: 'terms' \| 'utility' \| 'cogs' = 'terms')` | `BankingApi` (changed) | the power bill *is* a house paying its supplier; only the P&L line differs. `terms` stays the default, so the rung-1 gate counts exactly what it counted. |
| `money(units: number): Money` | `BankingApi` | one conversion from authored / typed zorkmids to minor. An Api static, so `lint:lib-statics` does not rise. |
| `writeArrears(spec: {debtorKey, creditorKey, origin, amountMinor, memo}): Promise<string>` | `ContractApi` | the `writeUnclaimed` shape for a fourth instrument |
| `arrearsOwed(debtorKey: string, origin: string): Promise<{contractId: string; owedMinor: number} \| null>` | `ContractApi` | a keyed read by issuer; clearing is the existing `recordRepayment` |
| `powerOf(path)` returns `{band, feeder, source, parcel, premises}` | `ParcelApi` (changed) | the same walk; `premises` = the extent of the first row on the walk that declares a band, a feeder **or** a source |
| `isPowerSource(obj)`, `isMeterKeeper(obj)` | `MixinApi` | the narrowing predicates for S1 and S17 |

No new Api. `BankingApi.drain` is used as shipped for the intertie's sink.

### Mixin methods

| method | mixin | hosts |
|---|---|---|
| `outputW(nowS): Promise<number>` · `capacityW(nowS): Promise<number \| null>` · `getRate(): number` (zorkmids a kWh) · `powerPayee(): PowerPayee` · `supplyReport(nowS)` | **new** `PowerSourceMixin` (kernel) | `HydroStation`, `Intertie`, `WindSource`, `SunSource`, `ManaConverter` |
| `getDrawW()` / `setDrawW()` · `drawNowW()` · `@hook isRunning()` · `meterLineKey()` | `GridPoweredMixin` (energy) | `ElectricLight`, `ColdStore`, `ColdRoom`, `ElectricPump`, `Charger` — all draw |
| `isPowered()` / `poweredTrajectory()` also read the shed state | `GridPoweredMixin` (changed) | same |
| `climateDuty(): number` | `ClimateControlMixin` (kernel) | `ColdStore`, `ColdRoom` |
| `meterFor(giver, placePath)` · `placeInOrder(giver, placePath, word, position)` · `enroll(giver, placePath)` · `withdraw(giver, placePath)` | **new** `MeterKeeperMixin` (kernel; the defaults refuse `no-meter`) | `PowerLedger` |
| `rateFor(marginalRate: number): number` · `billsPremises(holderKey): boolean` · `shedOrder()` | `Utility` | one class |

`type PowerPayee = { kind: 'pen' } | { kind: 'beyond' }` — `pen` means *whoever holds title to this row's
path*; `beyond` is the intertie's answer and means the central bank's sink.

### Protocols

| protocol | implements | asks |
|---|---|---|
| `PowerSource` (kernel) | five sources in three packs | `GridCatalogue` (dispatch), `PowerReading`, `GridReading` |
| `MeterKeeper` (kernel) | `PowerLedger` | the four kernel `power` controllers |
| `StreetLightingSupply` (unchanged) | `GridCatalogue`, `FuelStore` | `Locality` |

`MeterKeeper` answers the shipped outcome shape (`{ok: true, facts} | {ok: false, reason, facts}`); its
`facts` for a reading is a plain-data `MeterView` (the header, the lines, the order, enrollment, arrears),
so the kernel never imports the pack — the `SupplyReport` rule. `MeterView.billing` is `billed` ·
`not-billed` · `free`: the controller prints the cost column, marks it *not billed*, or omits it.

### Value classes

| class | concept | built by |
|---|---|---|
| `Dispatch` | one supply's plan at an instant: per-source supplied W, the marginal source, the shed lines and shed premises. `Dispatch.plan(sources, premises, order)` is pure. | `GridCatalogue` |
| `PowerMeter` | one premises' book: posted draws by `(place, line)`, today's kWh / cost / shed kWh / credit per line, the order, enrollment, the holder it was posted for, the shed-interval ring, `lastS`. | `PowerLedger` |

### Documents, kinds and catalogues

- **`power-ledger`** (energy `content/kinds/power-ledger.yaml`, `traits: {filed: register}`) — one document
  per subject under the ledger's register prefix: `…/premises/<extent>` (a `PowerMeter`), `…/supply/<key>`
  (the day's kWh per source and the last settled day, per trunk), `…/roll` (the extents with a live book).
- **Reason rows** (S19) — codes `not-your-meter`, `no-meter`, `no-such-load`, `bad-position`,
  `already-enrolled`, `no-utility`. The first three, `already-enrolled` and the confirmations are worded by
  the transcript; the revised transcript words all six.
- **The keeper's row** sits at `/system/energy/idea/meter/power` (class `PowerLedger`): the kernel finds
  keepers by the infix `/idea/meter/`, exactly as it finds readings by `/idea/reading/`. One row today.
- No catalogue.

### Fields, per host

| host | field | share of hosts where it is empty |
|---|---|---|
| `Feeder` | `sources: string[]` (replaces `source`) | empty on a spur, as `source: null` is today |
| `GridPoweredMixin` | `drawW` | 0 of 5 classes; the pump states none and draws its posture (D6) |
| `PowerSourceMixin` | `rate` | — (`Intertie` authors it as `importPrice`) |
| `Intertie` | `capacityW`, `importPrice` | — |
| `WindSource` | `sweptAreaM2`, `efficiency`, `ratedW`, `cutInMs`, `cutOutMs` | — |
| `SunSource` | `panelAreaM2`, `efficiency`, `ratedW` | — |
| `ManaConverter` | `fedTauPerHour`, `ratedW`, `efficiency` (0.40) | — |
| `Utility` | `pricing` (`moving` · `flat` · `free`), `margin`, `flatRate`, `billsOwn`, `order`, `feeders` | `flatRate` unused unless `flat`; `order` empty = the requirements' default |
| `TitleClaim` / `ParcelRecord` | `powerSource`, and the seeds `powerOrder`, `demandResponse` | ⚠ empty on every shipped claim — see Host placement |
| `PublicLighting` spec | `drawW` | empty on the three oil-lit streets (3 of 8) |
| `CurrencyRecord` | `minorPerUnit` | — |

`Utility.order` is one list of class words and premises extents, in shedding order —
`[arrears, commercial, domestic, streets, industrial, /world/terminus/infirmary]` for Terminus Power. A
premises named in it leaves its class and sheds at its named place.

### Retired

- `ControlStructure.isGenerating()` (the `generates` field stays — the mills read it through `generationW`).
- `Feeder.source` and its accessors; `FEEDER_PATH_PREFIX` / `Feeder.TEMPLATE_PATH_PREFIX`; the private
  `Generator` interface and `resolveSource`'s duck.
- The two rows at `/stuff/idea/Feeder/` in **world-seed** (re-authored in the terminus pack).
- `PowerReading.asDriven`'s structural cast and the `flowAt?` duck (P4).
- **The street-lighting money leg** (D22): `PublicLightingFunding.costPerStreetNight` and `supplier`, the
  affordability and `appropriate` branch of `Locality.settleStreetLighting`, their cases in
  `Locality.lighting.test.ts`, and the lines on all four Locality rows that state them.
- The `mayfield-holdings` group declaration, which holds nothing after D21 (`duncan-hall` stays: it still
  holds the campus farm and field).
- The false sentence in `energy.yaml`; `ManaMain`'s *"the fiction has no electricity"* (cleanup 7, 8).
- `Currency.baseDenomination`'s "a 1-valued coin" assertion becomes "a one-unit coin".

### The command layer

One view, **`packages/content/platform/content/platform/cmd/energy/power.yaml`** (`verbs: [power]`,
`category: energy` — a new platform category directory sharing the energy pack's category word), with
three subcommands; the shipped `title` / `house` shape of one controller class per subcommand. Kernel
controllers in `packages/server/src/mud/platform/idea/cmd/energy/`.

| command | controller | args | the one model call |
|---|---|---|---|
| `power` | `PowerController` | none | `keeper.meterFor(giver, placePath)` → a `MeterView`, or `not-your-meter` / `no-meter` |
| `power order` | `PowerOrderController` | none | same read; renders the order |
| `power order <appliance> <position>` | `PowerOrderController` | `appliance: string`, `position: string` (an integer, or `off`) | `keeper.placeInOrder(…)` — the meter matches the word against its own lines (`no-such-load`, `bad-position`) |
| `power enroll` | `PowerEnrollController` | none | `keeper.enroll(…)` (`already-enrolled`, `no-utility`) |
| `power withdraw` | `PowerWithdrawController` | none | `keeper.withdraw(…)` |

- **Affordance:** ~~`self`, on `lib/character/Persona.ts` beside `title`~~ — re-planned by owner ruling
  2026-12-03: `self` on the kernel app class `PowerApp`, which Terminus Power publishes free on the
  Exchange; it reads your meter from anywhere, `--at <premises>` on every form (D15).
- **The controllers decide nothing.** They resolve the giver's place, load the keeper for the `power`
  channel (the `/idea/meter/` roster, `StuffApi.singleton` — loaded on use), call one method and render the
  answer or `this.refuse(context, answer)`. With no keeper installed the answer is `no-meter`.
- **Who may** is decided once, in `PowerLedger`, by `AccessApi.can(giver, …, premisesExtent)` — whoever the
  title admits (G3 as ruled).
- The appliance argument is a **string**: a meter's lines include appliances in places that are not loaded,
  which MQL (runtime Stuff only) cannot find. The meter matches the label and keywords each appliance
  posted.
- **Readings (rows, no new verb):** `GridReading` gains the load / supply / rate / shed lines and, on a
  pole, each source on the trace; `PowerReading` reads any `PowerSource` through `supplyReport`.
- `bank statement` and `house book` are unchanged code: the power lines are ledger legs with the
  transcript's memos.

### Names

| name | checked against | result |
|---|---|---|
| `power` (verb) | every view's `verbs:` and `defaultAliases:` | free; `analyze power` is a channel |
| `PowerSource` | `lib/supply/*`, `Mixins` | free. Not `Generator`. |
| `MeterKeeper` | `Mixins`, Registrar composers, `Timekeeping` | free. *Keeper* is used for shopkeepers in prose; no class collides. |
| `HydroStation` | water pack, slates | free. Not `PowerHouse` (E7's *fuel power house*). |
| `Intertie`, `WindSource`, `SunSource`, `ManaConverter` | all packs | free; the requirements' own words |
| `importPrice` | `StockLine`, `importBackstop` | free; the requirements' name for the intertie's rate |
| `Utility` | classes, mixins, `PnlCategory` | the class is free; the ledger category `utility` is the same word for the same thing |
| `PowerMeter`, `PowerLedger`, `power-ledger` | `content/kinds/*` | free. Not bare `Meter`: *meter* is this repo's spelling of the length unit. |
| `Dispatch` | lib value classes | free in `lib/` |
| `rate`, `margin`, `pricing` | `Tariff`, `Terms`, `ratePerDay` | fields on sources and utilities only; never `tariff` |
| `powerSource` | `waterSource` | the deliberate twin |
| `order` | `retail/order` (the verb) | the requirements use the word for both a premises' and a utility's list; as a **field** it collides with nothing. `power order` is a subcommand, not the `order` verb. |
| `arrears` | `Business.payrollArrears` | same word, same meaning, different debtor — intended |

## ⭐⭐ A shared mechanism changed — census its consumers

### M1 — money's unit (W0)

**The rule (D14):** an authored or typed amount is in **whole zorkmids**; it becomes minor at its reader
through `BankingApi.money(units)`. A field whose **name** ends `Minor` already holds minor and its rows are
multiplied by 100. Ratios are untouched. Parsers keep refusing anything that is not a whole number (G5 as
ruled) — they only convert.

**Readers to convert:** `PricedOffer` (`prices:`, 427 entries) · `Position` (`wageRate`,
`compensation.rate`) · the behaviors' `ask` / `asks` / `defaultAsk` / `reward` config and their `DEFAULT_*`
literals (`consigns`, `farms`, `delves`, `cellars`, `restocks`, `surveys`) · `ParLine.rewardPerUnit` ·
`FastTravel` (`fee`, `surcharge`, the network-fee base) · `Pilot.fee` · `AssayBench.fee` · `CharterBook`
and `HireBook` rates · `Harbor.rates.duesPerMeterPerDay` · `Locality.costPerStreetNight` (until W4 retires it) · bank `Terms`
(five fees) · `AppStore` listing `price` · `Tariff`'s `REFERENCE_WAGE` and the 1-minor floors (`Tariff.ts`
~L304, `Stock.ts` ~L290, `ConsignmentShelf.ts` ~L485 become one-unit floors).
**Dials (the reader multiplies):** `treasury.arrivalPrincipal`, `treasury.openingAdvance`,
`banking.withdrawalDailyCap(Circle)`, `banking.tillFloatQuantum`, `reserve.moneyPerActiveMember`,
`reserve.ladder.workingCapitalCap`, `exchange.cutBase`, `fasttravel.networkFeeBase`, `tpa.manaRate.*`.
**Rows × 100 (`*Minor` fields):** `PlatBook.priceMinor` (2), `HullBook` `priceMinor` (2),
`MarketStalls.rentMinor` (1), `FerryExit.fareMinor` (1), `terms.feeMinorPerKg` (2).
**Raw renders to route through `Money.render()`:** `BankingLogic.ts` ~L2996–3113, `Terms.ts` ~L160–170,
`JobPost/Complete/BrowseController`, `AppsList/InstallController` and `HasLine.ts`, `FastTravel.ts` ~L532,
`Ship.ts` ~L1573, `StoreDeposit/WithdrawController`, `RateBoard.ts`, `TitleTransferController` ~L336–352,
the `warehouse-receipt` kind's template, `ContractLogic.moneyInWords` (words for a whole amount, digits for
a fraction).
**Parsers and NPC-typed commands:** every site converts once; the brains that type `shelf consign --ask`,
`house draw`, `bank borrow`, `job post … for` emit whole zorkmids as now.
**Cash:** `Coin.denomination` and `Denomination.value` stay the **face in zorkmids** (no migration);
`Currency.faceValueOf` / `stackValue` return minor; `Coinage` rounds a cash total to the nearest zorkmid.

| money feature | drive step (file) |
|---|---|
| retail buy · menu/order · a receipt | hundredth 1; blocking 22 |
| Arrival Note (20) · opening advance | hundredth 2; blocking 22 |
| wages, piecework, tips | hundredth 3 |
| sales tax + local share (8% of 3 — the first computed fraction on a statement) | hundredth 4 |
| bank deposit / withdraw / transfer / statement / daily cap; cash rounding | hundredth 5 |
| `pay` (stated) and `pay <book>` (berth dues, fractional by rate) | hundredth 6 |
| `house draw` / `payroll` / `book` / `pnl` | hundredth 7 |
| loans, interest, repayment share, window | `economic-bootstrap.dirty` re-run |
| consignment + commission; house bid | `trades-and-labor.wire`, `potash.dirty` re-run |
| TPA fare + mana rate + network fee | hundredth 8 |
| Exchange purchase + cut + royalty | `the-exchange.wire` re-run |
| stall rent · plat price · hull price · charter · boat hire | `harbors.dirty`, `tracts.dirty`, `controller-liquidity.dirty` re-run; ferry fare hundredth 9 |
| job escrow / reward | `work.wire` re-run |
| street lighting (the oil-lit goods leg; the appropriation is retired in W4) | `energy.dirty` re-run, its appropriation step removed with D22 |
| storage fee · assay fee · pilot fee | hundredth 10 |
| reserve dashboard / supply / override | `test-world-lifecycle.wire` re-run |
| the wire harness's `fundedAccount` | converted in `packages/wire/src/harness/scaffold.ts` |

### M2 — what "powered" means (W1–W3)

`isPowered()` gains two conditions (supply reaches the premises; the premises / line is not shed).

| reader | drive step |
|---|---|
| `ElectricLight.getEmittedFlux` (a dark room) | blocking 11, 12, 13 |
| `ClimateControlMixin` envelope via `poweredTrajectory` | a unit test integrates a shed interval; blocking 6 (the cold room's kWh) |
| `Pump` running + packing wear (`ElectricPump`) | blocking 8 (the intake draws its posture; the city's water still serves) |
| `Charger` → `BatteryMixin` | blocking 6 (the counter charger's kWh); the walk |
| `GridCatalogue.lightStreets` / `isServingNow` | blocking 18 |
| `GridReading` | blocking 1, 2, 8, 11 |
| `PowerReading` on a consumer and on the dam; the mills' `generationW` | blocking 3 + one `analyze power` on the Heart's Delight grist mill |
| `sever` / `splice` | blocking 19 |

### M3 — where a feeder row lives (W1)

Readers listed in Grounding. Each is covered by blocking 2 (the trace over both feeders), 19 (a cut on the
moved line) and 20 (*the feeder rows under Terminus's extent* read back after a restart), plus the
energy pack's `GridCatalogue.test.ts`.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Source output: `ControlStructure.generationW`. The driven side: kernel
  `Powered`. Reachability and cuts: `GridCatalogue`. The premises boundary and the pen: `ParcelApi.powerOf`
  / `ownerOf`. A claim citing a supply by path: `waterSource`. Integrating without a sweep:
  `poweredTrajectory`, the envelope. An order written in advance: street seniority. A book the pack files:
  `WaterLedger`. A business that bills: `Business`. A debt on record: `contracts`. Paying a supplier:
  `payTerms`. A sink: `drain`. A platform verb over what packs ship: `analyze`. A roster found under any
  root: the material library.
- **C2 — unifying or adding a head.**
  - `Feeder.source` → `sources`, and the commons prefix → the infix: both old forms **deleted** in W1.
  - `isGenerating` → `outputW > 0`: **deleted** in W1.
  - Grid street lighting posts nothing inside one pen and is a metered book across one. The old money leg
    (`costPerStreetNight` + `supplier` → `appropriate`) has **no user after this build** — its only two
    rows move to the grid, and lamp oil and Heart's Delight never used it — so it is **retired in W4**
    (D22), not left as a second door. `settleStreetLighting` keeps its goods leg.
  - `availablePowerW` (ceiling) and `drawNowW` (what it takes) are two questions, both kept.
  - `WaterPowered` survives beside `PowerSource` — C5.
- **C3 — generic names.** `PowerLedger` could hide a duplicate of `WaterLedger` — it is one, on purpose
  (C4). `MeterKeeper` is generic by intent: a gas or water meter would be a second keeper.
- **C4 — look-alikes after this build.** `WaterLedger` / `PowerLedger`: two pack registrars with the same
  single-flight file/read — **debt**, promoted to a kernel `LedgerMixin` at the third. `waterSource` /
  `powerSource`: intended twins. `WaterSupply.shareFor(landUse)` and `Dispatch`'s order: both a posted
  priority over a short supply; water shares, power sheds. The reading roster and the meter-keeper roster:
  two infix rosters behind two platform verbs — intended, same mechanism.
- **C5 — deliberate divergence.** (a) `WaterPowered` is the hydraulic take a wheel beside a mill reads;
  `PowerSource` is delivered output with a price. The mills are not moved to `outputW` — a mill picking up
  an intertie in its room is a machines-slate question. (b) Power does not ride water's `Conduit` object: a
  feeder is already the compiled twin of a watercourse, and the words (`SupplyState`) are shared.
  (c) Utility arrears are a `contracts` row and wage arrears a `Business` field, because a power debtor may
  be a person. (d) The dam's shipped `ownerRef` is **not** the pen — the pen is the title of the row's
  path, the same for every source.
- **C6 — fault lines for api-normalization-slate Part 8.** `payTerms` carries three categories and wants a
  truer name; `ContractApi` has four instrument writers; two pack ledgers; `GridCatalogue` holds
  reachability *and* dispatch; mills vs `PowerSource`; `ControlStructure.ownerRef` vs title.

## Plan-level decisions

**D1 — the source protocol is a kernel mixin, `PowerSourceMixin`.** `outputW(nowS)` is async (hydro reads
the river); `capacityW` is what it could make at best, or `null` when it cannot say (for the *"of the Y it
can"* lines); `getRate()`; `powerPayee()`; `supplyReport(nowS)` so `analyze power` words every source
without knowing its kind. Kernel, because water, arcana and energy share no pack ancestor. `isGenerating`
is retired; *generating* is `outputW > 0`.

**D2 — the pen is the title of the row's path.** *Whose pen* is one read everywhere:
`ParcelApi.ownerOf(path)` — of a premises' extent, of a street's path, of a source's template path, of the
utility's template path — compared by the holder key the registry already renders. Nothing authors an
owner on a source, and the intertie answers `beyond`. **Money posts iff the two keys differ, or
`Utility.billsOwn` is set** (for premises and streets). The payer / payee account resolves by holder kind:
a person → `BankingApi.primaryAccountIdOf(identity)`; an organization that is a Business →
`EmploymentApi.operatingAccountOf`; a locality's street lighting → `Locality.resolveTreasury`; a group →
none: a recorded authoring diagnostic at each settle (the standing rule above), and nothing posts.

**D3 — hydro is a subclass, `HydroStation`.** Three of four control structures generate and one feeds a
grid. `HydroStation.outputW` = `generationW(await flowAt(reach))`, importing its own pack's catalogue.

**D4 — appliance draw lives on `GridPoweredMixin`.** `drawW` is the rated figure; `drawNowW()` =
`isPowered() && isRunning() ? min(drawW × duty, ceiling) : 0`. `isRunning` is a hook: a light and a pump
answer `isOn()`, a charger *a battery on it that is not full*, a cold store `true` with
`duty = climateDuty()`. Not on kernel `Powered`: the mills draw nothing a meter counts.

**D5 — a thermostat's draw is its duty, off the envelope** — 1 while the interior is past the setpoint,
`leak / capacity` while it holds. This is the requirements' *"the cold room draws what its compressor is
doing"*.

**D6 — the posture still caps a premises.** Load is `min(Σ drawNowW, band ceiling)`. The intake pump
states no `drawW` and draws its posture's ceiling.

**D7 — one supply model, computed in `GridCatalogue`, synchronously, from cached source outputs.** A
*supply* is either a trunk (its `sources`, every premises on it, the utility that serves it) or a single
premises' own source (the claim's `powerSource`, that premises, no utility). `supplyFor(premises)` returns
whichever applies, and everything downstream — `Dispatch.plan`, the meter, `isPowered` — is the same code.
**A backup** is a claim with both: `supplyFor` answers the trunk while the premises is energized and not
shed whole, and its own source otherwise — the same own-source supply, shedding the premises' own posted
order if short. Loads the utility shed singly from an enrolled premises are not picked up (the premises
sold them). kWh drawn on the backup are counted on the book and never priced. `MeterView` says which
supply is carrying it.
It is recomputed on **load events** (an appliance posts a changed draw; dusk posts street loads; a sunrise
schedule drops them; `sever`/`splice`; an order, enrollment, arrears or title change) and on **source
events**: `refreshSources` re-reads every `outputW` on a **game-hour tick** (`WorldClockApi.every`, armed
on first compile) and whenever a source's own setter changes it. *Why a tick:* river flow, wind and sun
move with no event to hang a recompute on; it walks supplies with live load, not premises, and a clock
jump fires it once per skipped hour. The interval is a module constant, not a setting.
`energizedAtSync` becomes *no cut on the path and the supply > 0*; `supplyStateAt` answers `overdrawn` for
a shed premises and `dry` at zero supply.

**D8 — the meter is a value class in a filed ledger.** `PowerLedger`
(`MeterKeeperMixin(RegistrarMixin(SingletonMixin(Idea)))`) holds one `PowerMeter` per live premises and
files each as a `power-ledger` document. Not `ParcelRecord` fields (title is not a kWh log), not
`holder_snapshots` (a meter is neither a container nor a body), not a collection. Filed on every order /
enrollment change, on each tick and at the settle; single-flight per subject. A restart loses nothing: the
clock pauses at shutdown and each book carries `lastS`.

**D9 — an appliance posts; the meter integrates; no sweep.** When a grid appliance's state changes (switch,
load, move, its place standing up), the ledger re-reads **that one loaded place's** grid appliances and
replaces the book's entries for `(place, line)` — `line` is the appliance's template path, so three of one
lamp row are one line (*the shop lights*) and the key is authored and durable. A place that unloads leaves
its entries standing. Before any change, and at every dispatch, the book `accrue`s `[lastS, now]` at the
draws, rate and shed state that held. The **roll** lists extents with a live book, so a restart and the
midnight settle reach every premises that drew and none that did not.

**D10 — shedding is a gate, not a switch.** `Dispatch` returns shed lines and shed premises;
`GridPowered.isPowered()` reads them, so a shed lamp's own `on` is untouched and it returns to whatever it
was. The plan is a pure function of desired loads, supply and the order: posted loads of enrolled premises
round by round, then whole premises in `Utility.shedOrder()` (the default, with named premises at their
named place), **the biggest draw first within a class**, until load fits — and at zero supply everything
is shed, a named-last premises included. Restoration is the same computation with more supply. A shed
interval joins the book's bounded ring so `poweredTrajectory` warms a fridge correctly across it. A
premises on its own source has no utility: it sheds its own posted order with no enrollment, then goes
dark whole.

**D11 — the midnight settle, in `PowerLedger`.** A `cron` at 00:00, idempotent per day, with catch-up on
load. Per live book whose holder is across a pen (D2): first, **arrears** — if the account covers the whole
of what is owed, one `payTerms(…, 'utility')` leg (*arrears paid for …*) and `recordRepayment`; then the
**day's bill**, Σ line cost rounded once to the hundredth — if the account covers it, one leg; if not,
**nothing posts** and the whole bill is `ContractApi.writeArrears`; then the **credit**, a leg the other
way. Per trunk: a source across a pen is paid its rate × the kWh it supplied (`'cogs'`); an intertie's
kWh × `importPrice` is `BankingApi.drain`, pen or no pen. A book with nothing accrued posts nothing and
leaves the roll. A `free` utility accrues kWh and posts nothing. Inside one pen the book still counts and
prices (the mirror shows cost), and no leg is ever built.

**D12 — arrears are a `contracts` instrument.** Kind `arrears`, issuer the debtor, holder the utility,
`origin` the premises extent, no rate, no security, no default horizon, excluded from repayment splits.
That is *the record a lender reads*, it survives a restart, and `Dispatch` reads it (cached on the book,
refreshed at the settle) for the first class. `instrumentsOf` returns it to both parties in the
transcript's words (`arrears: the general store, 2.06`); `HouseBookController` gains a *receivables*
section for the `holds` side, which is where the utility's operator reads it.

**D13 — the utility is a subclass of `Business`.** `Utility extends Business` adds the posted terms. One
object (P19). It tells the catalogue which trunks it serves as it stands up; W4 **verifies** businesses are
stood up before the first dispatch — a trunk whose named utility is not standing dispatches as unserved and
records a diagnostic, never bills nobody silently.

**D14 — the hundredth is W0, and authored amounts stay zorkmids.** See M1. `minorPerUnit = 100` is a scale
within one currency, not the cross-currency rate the record's header forbids. A whole amount renders as
before; a fractional one with two decimals. Nothing below 0.01 is ever stored: accruals are floats on the
book and become money once, at the bill line.

**D15 — `power` is a platform verb over a kernel `MeterKeeper` protocol, afforded by an app.** *Approved by
the owner (requirements `292091ade7`); the affordance re-planned by owner ruling 2026-12-03 — "app, works
from anywhere, free from the Exchange".* The view and its controllers are the platform's, and the pack
answers through a protocol — the `analyze` ↔ `Reading` split; the keeper is found by path infix and loaded
on use. ~~The surface makes `power` person-innate (`Persona`'s `self`).~~ **Affordance:** a kernel app
class `PowerApp` (the `BankApp` shape: an app's verbs are its class's, and a kernel class may name a
platform view) with Terminus Power's two rows in the terminus pack — the App row
`/world/terminus/idea/app/power` and the free listing `content/apps/terminus-power.yaml` (publisher the
utility). **Which meter:** the keeper takes a `MeterWhere` (where you stand, the `--at` words): the premises
you stand in if its title admits you; else the only metered premises you hold (`AccessApi.heldExtents`,
each extent that is itself a metered premises); several → `which-meter`; `--at <premises>` on every form
names one by its name words (`no-such-premises` when none). *Rejected:* affording from appliances
(revision 1 — fails *anywhere*); a pack-declared `self` contribution (a second record of affordances); a
kernel constant naming the energy pack; an app class in the energy pack (the view and controllers are the
kernel's, so the class that affords them is too — `BankApp`'s precedent).

**D16 — sources.** `Intertie`: `outputW = capacityW`. Wind, sun and the converter each state `ratedW`
(*the N it can*): `capacityW()` returns it and output never exceeds it. `WindSource`: `½·ρ_air·A·v³·η`
between cut-in and cut-out. `SunSource`: noon irradiance × sky factor × (1 − cloud) × sky exposure × area × η.
`ManaConverter`: `fedTauPerHour` × 1 kJ/τ ÷ 3600 × 0.40. Each is a fixture `Thing`.

**D17 — feeder rows are found by branch, under any root.** `Template.findByPathInfix('/idea/Feeder/')`,
keeping rows whose class is `Feeder` — the material library's rule. Terminus's two rows become
`/world/terminus/idea/Feeder/terminus-main` and `…/terminus-mayfield` in the **terminus** pack, titled to
whoever holds `/world/terminus`. Keys, node refs and every claim are unchanged.

**D18 — order and enrollment belong to a holder.** The book records the holder key it was posted for; when
`ownerOf(premises)` no longer matches (read at every `power` call, dispatch refresh and settle), the order
and enrollment are cleared. No transfer hook.

**D19 — staging tools.** Title: `Session.open(handle, {parcels})`. Emptying and funding an account: the
harness purge and `fundedAccount`. Limiting the intertie or a converter: the stage route calling the row's
setter (`setCapacityW`, `setFedTauPerHour`). Night: `clock-advance`. A calm: `weather-pin` to the type whose
wind is under cut-in. **Owed:** a flow pin — a `@TestOnly` `WatercourseCatalogue.setFlowPin(reach, m3s |
null)` reached by the stage route (also used at zero for step 12).

**D21 — Duncan Hall and Seznick House are re-held under `group: terminus`.** Edit the holder on
`/world/terminus/eternal/duncan-hall` and `…/duncan-hall/dorms` (`eternal-university/pack.yaml`) and on
`…/mayfield-row/seznick-house` (`terminus/pack.yaml`); the campus farm and field stay with `duncan-hall`.
By the census in Grounding nothing gates on the group names: the college's and the agency's committee
appointing authority follows the title to Terminus's holders (the founder at boot either way), and leases
are the tenants' grants. To do: update the four tests' owner fixtures and `KatieProvisioning`'s manifest
assertion; fix the `Katie.ts` / `Walter.ts` comments; delete the `mayfield-holdings` declaration; confirm
`eternal-university` may claim under `group: terminus` (a pack claiming for a group another pack declares —
if the installer refuses, the claim moves to the terminus pack). **Checked by the drive:** a new step in
`power-utility.dirty.wire.test.ts` leases a Duncan Hall dorm room from Katie and a Seznick flat from
Walter, enters each, and reads `power` there as the tenant (*This isn't your meter.*); the existing dorm
and Mayfield wire files (`load-on-use.dirty`, `location-graph-content.dirty`, `energy.dirty`) are re-run.

**D22 — the street-lighting money leg is retired.** No row uses it after W6 (Grounding). A locality lights
what its `supply` covers; money for grid lighting is the metered book's, across a pen only.

**D23 — the intertie row ships in W2, not W6** (build decision). W1 measured the dam at ~0 kW in game months
9–11, so a feeder with only the dam reads dry in winter. Pulled forward to keep every wave's world lit; decided
by lens 1 (the world stays derivable, and nothing a person sees depends on which month the build ran in).

**D20 — drive files.** `packages/wire/tests/hundredth.dirty.wire.test.ts`,
`packages/wire/tests/power-utility.dirty.wire.test.ts` (the 22 steps),
`packages/wire/tests/power-utility.soak.dirty.wire.test.ts`, `e2e/tests/power-utility-walk.spec.ts`.

## ⭐⭐ Host placement

| item | host | what composing it claims about the host's other composers |
|---|---|---|
| `PowerSourceMixin` | five classes | nothing else composes it. Not on `ControlStructure` (D3), not on `ManaMain`. |
| `drawW`, `drawNowW`, the shed gate | `GridPoweredMixin` | every composer draws from a meter and can be shed |
| `climateDuty` | `ClimateControlMixin` | both composers are thermostats |
| pricing, `billsOwn`, `order`, `feeders` | `Utility` (a subclass) | **not** `BusinessMixin` — 76 businesses would carry a margin |
| `MeterKeeperMixin` | `PowerLedger` | one composer today; a second utility kind is the second |
| `powerSource` | `ParcelRecord` | every claim can answer; none ships with one in Terminus (test fixtures do; the lounge's is next build). It sits with `waterSource`. ⚠ once-over list. |
| `powerOrder`, `demandResponse` seeds | `TitleClaim` → read once into the book | authored on the premises row, per the author's surface; empty on every shipped claim. The **live** order and enrollment are the book's. ⚠ once-over list. |
| street `drawW` | `PublicLighting` spec | the oil-lit streets state none and the grid supply ignores them |
| `sources` | `Feeder` | a spur has none, as today |
| the `power` affordance | ~~`Persona` (`self`)~~ `PowerApp` (`self`), owner ruling 2026-12-03 | whoever installs Terminus Power's free app; without it, the platform's *isn't on your line* answer |
| `arrears` kind | `ContractRecord` | one more instrument beside three |

No guard re-narrows any host.

## Convention conformance

- **`props:` / `cast:`** — the intertie is a `props:` entry of the goods yards' `yard.yaml`; the general
  store's shop lights and counter charger are `props:` of `shop-floor.yaml`; test sources are props of
  test-fixture places.
- **Locations, not rooms** — code and prose say *place* / *premises*.
- **Paths** — classes under `/system/energy/{thing,idea,lib}`, `/system/water/thing`,
  `/system/arcana/thing`; kernel controllers at `/platform/idea/cmd/energy/`; Terminus's feeder, intertie
  and utility rows under `/world/terminus/`.
- **Module scope declares** — the tick and the cron are armed from the catalogue's first compile and the
  ledger's first load.
- **Import boundary** — packs import the kernel by package specifier; arcana and water import only kernel
  `PowerSource`; the kernel imports no pack (`MeterKeeper` and `MeterView` are kernel types). Verify
  `platform/idea/Business` is on the server's `exports` map before W4.
- **Verbs on objects** — every act is a method on `PowerLedger` / `PowerMeter`.
- **P3 refuse / skip / throw** — a source that fails to load is a compile problem and supplies 0; a book
  that cannot be filed is a `persistence` diagnostic; a bill that cannot be paid is arrears; a credit the
  utility cannot cover is carried on the book and shown by `power`; a cross-pen holder with no account is a
  recorded diagnostic per settle, never a silent skip; every `power` refusal is a reason row.
- **P4 no duck typing** — `GridCatalogue` narrows on `isPowerSource`; `PowerReading` on `isPowerSource` /
  `isPowered` / `isWaterPowered`; the kernel controllers on `isMeterKeeper`.
- **P5** — controllers render; see the command layer.
- **P6 persistence per content** — the ledger's documents and the `arrears` rows are the only new
  persisted state.
- **P7 load on use** — sources from `Feeder.sources`; an own source from the claim's path; books from the
  roll and an appliance's own premises; the keeper from its roster row. No boot entry. The feeder and
  keeper rosters are infix reads of rows, the shipped material / reading rule.
- **P18** — no row line is deleted for equalling a class default.
- **P19** — `PowerLedger` copies `WaterLedger` and the reason holds; `MeterKeeper` copies the `Reading`
  seam and the reason holds (a platform verb, pack answers); `Utility` does *not* copy the TPA's
  Business-plus-works split.
- **Gates:** `lint:family` whole, and specifically `lint:imports`, `lint:module-scope`, `lint:instanceable`,
  `lint:mixin-names` (`PowerSource`, `MeterKeeper`), `lint:mixin-clusters`, `lint:data-ideas`,
  `lint:reachability` (the `power` view is conferred by `PowerApp` since 2026-12-03; every new row is named),
  `lint:command-views` + `lint:one-word` + `lint:view-keys`, `lint:power-posture` (extended: a claim's
  `powerSource` counts as a supply, alone or beside a feeder), `lint:schema`, `lint:row-repeats`,
  `lint:lib-statics`, `lint:no-authored-faucet`, `lint:wizard-axis`, `lint:test-bootstrap`.

## Waves

**W0 — the hundredth.** D14, M1. Kernel `Currency`, `Money.render`, `Coinage`, `BankingApi.money`; every
reader, dial, literal and raw render in the census; the eight `*Minor` rows; the wire scaffold; the test
sweep (~150 files assert amounts — mechanical). No parser changes what it accepts.
*Acceptance:* `lint:family`; `test:near` + the touched packs' vitest; the hundredth drive's ten steps.
*Commit:* `feat(currency): money is stored in hundredths of a zorkmid`.
✅ **Done — `aa0c31677d`, `c57c6f19a5`, `0ebc224336`, `6e84ede153` (the pilot's fee).** Build notes:
`renderMinor` shows two decimals only with a fraction; `Coinage.cashTotal` rounds half up and the main payee
absorbs it; `BankingApi.money` is pure arithmetic in the Api (no Logic forward), accepts hundredths, throws finer.
Position, `prices`, App listing prices stay authored in units and convert at each consumer, so `serialize()`
round-trips. **Kept as shipped** (nothing else perceivable may change): the App listing's `10z` form, the shelf
slate's bare number, the TPA board's `⊙N`. **Changed on purpose** (computed amounts are now exact): the
Exchange split on a 10z app is 7.50/1.25/1.25, the TPA network fee on a 15z fare 3.25, a 14z consignment's
commission 2.10. The job board said `credits`; it now says `N zorkmids` through `Money.render` (the census
named those controllers). **New substrate:** a `money` prose filter (the only way a paper template renders
money; prose.md). ⚠ `documents` is kept across the nightly reset, so an old warehouse-receipt paper's
`feeMinorPerKg` reads at 1/100 — dev data only; no migration written.

**W1 — the source protocol; the grid reads watts; the feeders move.** D1, D3, D16 (intertie), D17. Kernel
`PowerSource.ts`, `Mixins`, `MixinApi`; water `HydroStation` + the aqueduct row's class; `ControlStructure`
loses `isGenerating`; energy `Intertie`, `Feeder.sources`, the infix read; the two feeder rows deleted from
world-seed and authored in the terminus pack; `GridCatalogue` resolving and caching outputs with the hour
tick; `PowerReading` over `supplyReport`, its ducks removed; the flow pin.
*Acceptance:* unit — a dry flow lowers `outputW`; a feeder with two sources compiles from under
`/world/…`; `energizedAtSync` is false at zero supply. `analyze power` on the dam, the intertie and a
Heart's Delight mill.
*Commit:* `feat(energy): sources report watts, the grid reads them, a city holds its own feeders`.
✅ **Done — `fa1bbb1597`.** Build notes: the intertie's field is `contractedW` / `setContractedW` (a field named
`capacityW` collides with the protocol method); `setFlowPin` checks `SecurityApi.isTestEnvironment()` itself
because `@TestOnly` throws on instance methods (the `HasLine.setLicenseTerm` precedent), and after pinning the
drive also stages the grid's `invalidateCache` (water cannot import energy); unit tests that compile a grid mock
`WorldClockApi.every`; `WatercourseCatalogue`'s two class-string matches accept `HydroStation`. ⚠ **Day-one
supply measured:** the dam makes 231 kW–3.3 MW in nine game months and ~0 in months 9–11 against ~65 kW of load.
So the dam alone carries Terminus most of the year (drive 2's 0.15 holds), and the intertie row is pulled
forward to W2 (**D23**) so a winter clock never leaves the city dark mid-build.

**W2 — draw, load, dispatch, the rate.** D4–D9. `drawW` and each composer's `isRunning`; kernel
`climateDuty`; `Dispatch` (the supply side); `PowerMeter`, `PowerLedger`, the kind, the roll;
`powerOf`'s `premises`; `Utility` with `pricing` / `margin` / `flatRate` and `rateFor`; `GridReading`'s
load / supply / rate lines.
*Acceptance:* unit — `Dispatch.plan` (cheapest first, the marginal source); `rateFor` for moving, flat and
free; `PowerMeter.accrue` across a rate change; a book round-trips its document.
*Commit:* `feat(energy): appliances draw, feeders carry load, the rate follows the marginal source`.
✅ **Done — `b80ebe0632`** (with D23's intertie row and Terminus Power). Build notes: the appliance hook is
`wantsPower()`, not `isRunning()` — the kernel pump's `isRunning()` already includes supply, and a posted draw
must not drop when supply drops or shedding would flap; `postedDrawW()` is what dispatch plans over,
`drawNowW()` that figure while powered. `Dispatch` is built by its constructor (a public static would raise
`lint:lib-statics`). **Utilities are found like feeders** — rows under `/idea/Utility/` whose class is
`Utility`, stood up by the catalogue's compile (D13 amended: nothing else would stand Terminus Power up, and
a boot entry is barred, P7). A trunk with no utility has no rate and is a compile problem. The ledger narrows
appliances by mixin name to break a GridPowered → GridCatalogue → PowerLedger import cycle that hung a terminus
suite. A source paid `beyond` reads *contracted for … carrying*, any other *making*. Fixed shipped *"a electric
locality"*. The hour tick re-reads loaded places with posted draws (a thermostat's duty and a filling battery
change with no event). New kernel read `Atmospheric.envelopeLeakW` (for `climateDuty`). Boot load is the
intake pump's 60 kW once its place stands; rate 0.15 nine months, 0.20 in months 9–11.
**For W3:** the bare reading still prints the shipped *power band* / *feeder node* lines, not the transcript's
*"The general store is a commercial premises on terminus-main:avenue, and the line is live."* — W3 names the
premises from the place at its extent (needed for `power`'s header too) and brings the line to the transcript.

**W3 — shedding, the order, `power`.** D10, D15, D18. `Dispatch`'s shed plan and `Utility.order`; the gate
in `isPowered` and `poweredTrajectory`; the order and enrollment on the book, their claim seeds and the
holder check; kernel `MeterKeeper`, the platform `power` view, four controllers, `Persona`'s contribution
(moved to `PowerApp` by owner ruling 2026-12-03);
reason rows; the in-premises lines; `supplyStateAt` → `overdrawn`; `MeterView.billing` and the three
header forms (billed, *not billed*, free).
*Acceptance:* unit — every rung of the sequence, a named-last premises, biggest draw first, everything
dark at zero supply, restoration by recompute, a fridge's envelope across a shed interval, the order
cleared on a new holder. `power` in a held premises, for a non-holder, and in the street.
*Commit:* `feat(energy): load sheds by consent first, and power reads your meter`.
✅ **Done — `c207e49a31`.** Build notes: `no-meter` is a platform reason row (it must word itself with no keeper
installed); the other five are energy rows at `content/reasons/` (trade-forestry's layout). Shed lines reach the
occupants of the places on the book only (P17). Appliance words match through `GrammarApi.nameAmong` over the
meter's own lines (`lint:hand-matchers`). A free or absent utility's billing word is `free`. `power` joins
`SLEEP_MIND_VERBS` like `title`. **Owner rulings (2026-12-03):** the eight wordings W3 had to choose are
accepted as built — the order footer `1 the shop lights.` / `Enrolled in Terminus Power's demand response.`; a
dark premises omits the rate; `withdraw` when not enrolled says it has left; an ambiguous word is `no-such-load`;
an empty order's bad position reads *only 0 places … 1 to 1*; a dead line reads *and the line is dark.*; `enroll`
before the first dispatch says `no-utility`. **Ratchets:** `lint:subcommand-words` 49 → 50 for `power order`
(owner approved — the command sheet names it); `lint:template-scans` **folded, no rise** (owner) — the grid reads
feeders and utilities in one compile scan, and the keeper roster joins the kernel catalogue that already warms
the reading dictionary.

**W4 — the bill, across a pen.** D2, D11–D13. Kernel `PnlCategory` `utility`, `payTerms`' category,
`ContractKind` `arrears` + the two statics + the schema doc; `Utility.billsOwn`; the midnight settle;
street loads as a book and `PublicLighting.drawW`; the sunrise drop; the `house book` memos and its
receivables section; the money leg's retirement (D22); the re-hold (D21) with its tests.
*Acceptance:* unit — one pen posts nothing; `billsOwn` posts; a day's bill at two rates rounded once; an
uncovered bill posts nothing and writes arrears; arrears collect whole when the account can cover them; a
credit; a source across a pen paid and one inside the pen not; a group holder across a pen records a
diagnostic and posts nothing; the sink shrinks supply by exactly the
import cost (`BankingApi.reconcile` balanced).
*Commit:* `feat(energy): the utility bills across a pen, records arrears, and pays for its imports`.
✅ **Done — `94b165ed8f`.** Build notes: `BankingApi.drain` takes an optional category so the import reads
`utility` on the utility's P&L; arrears are one open `contracts` row per debtor × premises × utility that an
unpaid day adds to (collected whole), `rung: note`, a `memo` field and an `unpaid` contract event; a person
sees arrears on `wallet`, a house on `house book` / `bank book`; only demand-response kWh earn a credit.
**D21:** the installer refuses a claim for a group the pack and its dependencies don't declare, so
`eternal-university` now depends on `content-terminus` (its content already relied on it). Gates fixed on the
way: `lint:census` ignores `Utility.order`, the intertie row has `mass: 8000`, the keeper methods
`requireActor`. **Owner rulings (2026-12-03):** the utility's per-leg lines go **on `house book`** in the
`power: …` wording (a new section; the transcript's lines), not only on the house's bank statement; and four
wordings are accepted — a locality's street arrears *Terminus Power: arrears paid for the street lighting of
<locality>*, the `Receivables:` heading, a carried credit shown in `power` as *Terminus Power owes you N
zorkmids in credits.*, and a utility that can't pay its import or a source records a diagnostic only.
**Owner rulings (2026-12-03, review fixes 1–3, "fix 1 through 3 as you recommend"):** (1) no money-shaped
state on a `power-ledger` book — the `documents` collection outlives the nightly reset while `contracts` and
`bank_ledger` do not. *In arrears* is derived from `ContractApi.arrearsOwed` into a runtime-only cache (read at
the roll's opening, at every settle, and when a premises changes hands); a demand-response credit the utility
cannot cover is an `arrears` row running the other way (the utility the issuer, the premises' holder the
holder, the extent the origin), collected whole at the next midnight its account covers it, and `power`'s
*Terminus Power owes you N zorkmids in credits.* reads that row. (2) `ContractRecord.memo` is gone: an
arrears row's premises is named from its `origin` when read. (3) `LedgerEntry.payeeMemo` is gone: a `utility`
leg stores one neutral body and `LedgerEntry.memoFor(accountId, reader)` adds each side's prefix — a
statement the counterparty's name (*Terminus Power: …*), a house's book the category word (*power: …*); every
other category reads as stored. **The credit leg (owner ruling 2026-12-03):** one body read from both sides,
*demand response, 0.3 kWh shed at the general store* — the holder's statement reads *Terminus Power: demand
response, 0.3 kWh shed at the general store* and the utility's house book *power: demand response, 0.3 kWh
shed at the general store*; the requirements transcript's two lines are amended to match.

**The settle after the /finalize audit (2026-12-03).** One honest mechanism makes it idempotent per
(book, day): a meter (and a supply book) **closes each day at its own midnight** onto the book as a
`closed` entry — so a clock jump bills each day its own kWh — and the settle **marks the day `posting` and
files the book before any money moves**, then drops the day and files again. A day found still marked was
interrupted after money may have moved: it is never posted twice; it is an `error` diagnostic for a hand to
reconcile. Each book is settled alone (a throw is a diagnostic; its unmarked days wait for the next settle);
the trunks are paid from the supply books' closed days, which the roll names so a restart reads them back.
Arrears live only in `contracts` (a runtime cache feeds the synchronous dispatch); a credit the utility
cannot pay is an arrears row the other way, paid to the holder who earned it. The grid's and the ledger's
scheduled work runs in a root frame of their own, and the ledger's book-keeping admits only the two of them.

**W5 — wind, sun, the converter, a premises on its own source.** D16; D7's own-source supply;
`powerSource` on the claim and `powerOf`, alone and as a backup; `lint:power-posture`. Test-fixture rows
for drive 21: three sources on a feeder, a premises on its own converter, and a premises on a feeder with
a backup and a pole to `sever`.
*Acceptance:* unit — the cubic law with cut-in and cut-out; zero at night; the converter's 0.40; an
own-source premises sheds its own order with no utility; a backup carries a premises through a cut and a
whole-premises shed, and hands back on `splice`.
*Commit:* `feat(energy): wind, sun and the mana converter; a premises may run on its own source`.
✅ **Done — `b75eae5023`, `e557ded336` (the owner's fixups) and `9e073e3eee` (W5).** Fixups: **template-scans
folded with no rise** — Terminus's feeders and utility now live at `/world/terminus/idea/grid/`, which
`GridCatalogue` reads once, keeping rows by class; the keeper roster joined `ReadingCatalogue` (one warm over
`/idea/reading/` and `/idea/meter/`, `meterKeeper(kind)` on use). **House book's power legs:** a leg carries a
payee-side memo (`payTerms`' last argument; `memoFor(account)`), `BankingApi.latestDayOf(account, category)`
picks the most recent settle's legs, `LedgerEntry.bookLineFor` words them; a source's pay is now a `utility`
leg (no longer `cogs`). The carried credit: `MeterView.credit`. W5: wind reads `BiomeApi.resolveWindFor`, sky
exposure `exposureOf(place).skyLightFraction()`, the sun's angle `CelestialApi.sunAltitude`; an own-source
premises still declares a posture (the D6 cap); kWh on a backup are counted as `unpricedKWh`; the converter,
like the flow pin, needs the drive to stage the grid's `invalidateCache`. Test world: a lane with
`testbed-line` (windmill, panels, converter, Testbed Power, a pole), `/world/testbed/place/cottage` on its own
converter (the transcript's *cellar*), `/world/testbed/place/clinic` with a 2 kW converter named *generator* as
backup; `test-fixtures` depends on energy and arcana. **Wordings beyond the transcript, for the owner at the
MR:** panel sky words (*overcast sky*, *fog*, *rain*, *a storm*, *snow*); a windmill above cut-out *wind at N
m/s here, making nothing.*; backup reasons *the line is dark* / *shed by <utility>*; an own source shed or dark
reads *Drawing nothing.*; panels always *they can*.

**W6 — Terminus, the docs, the drive.** Content (terminus pack unless noted): the intertie fixture in the
goods yards (lit; `look` by day and night — R5) on `terminus-main`'s `sources`; the dam's `rate` 0.03;
`Terminus Power` (`Utility`: moving, margin 0.12, `feeders`, `order` naming the infirmary last, city
appointing authority, `banksAt`); `drawW` on the hall light (60), the blood fridge (150), the freezer box
(100), the cold room (1500), the charger (10, energy pack); street `drawW` 100; the general store's three
generic electric shop lights and one charger plugged in at the counter; `university-avenue` and
`counting-houses` on the grid (world-seed, cleanup 5); the two re-held titles if not already landed in W4. Docs: `energy.md` rewritten for the model (cleanup
6), `electricity.md` (11), `energy.yaml`'s comment (7), `ManaMain`'s docstring (8), `banking.md`,
`credit.md`, `parcel.md`, `command-spec.md` (the keeper seam), `watershed.md`, `help power`. Then the
blocking drive, the walk, `pnpm test`, the MR.
*Commit:* `feat(terminus): Terminus Power, the up-country intertie, and every appliance's draw`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read your meter | `power` (`--at <premises>`) | `PowerApp` `self` — Terminus Power's app, free on the Exchange (owner ruling 2026-12-03) | the premises' `power-ledger` document | the keeper from its roster row, on use; the premises you stand in if yours, else the one you hold (`AccessApi.heldExtents`), `--at` for one of several | none; which meter and the title check are the model's |
| post an order / enroll | `power order`, `power enroll`, `power withdraw` | same | the book | same | `appliance` and `position` are plain strings; the bare form is the *list*, by arity, never a silent default |
| a source on a feeder | — | — | the source row + `Feeder.sources` | `StuffApi.singleton` at compile | — |
| a premises' own source | — | — | the claim's `powerSource` | `StuffApi.singleton` when the premises' first appliance resolves or `power` is read | — |
| the utility's terms | — (row) | — | the `Utility` row | stands up with the businesses; registers its feeders | — |
| `analyze grid` additions | `analyze grid [pole]` | shipped | the catalogue's dispatch state | shipped (lazy compile) | shipped |
| `analyze power <source>` | `analyze power` | shipped | `supplyReport` | the target is in reach | `subjectRequires` stays `TangibleMixin` |
| the bill | none (midnight) | — | the roll | the ledger, loaded by the catalogue (which a locality's `supply` or any appliance reaches); catch-up settles a missed day | — |
| claim facts | — | — | `pack.yaml` | parcel registry, at install | — |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| read load, supply and the rate in any premises on the grid | W2 |
| the holder sees draw, kWh and cost per appliance; no one else | W2 (book), W3 (`power`) |
| every source readable, moving with its physics | W1 (dam, intertie), W5 |
| the rate rises with a dearer source; a bill prices each kWh at the rate when drawn | W2, W4 |
| post an order, enroll, withdraw; posted loads first, each kWh credited | W3, W4 |
| whole premises after, in the utility's order; all of them in a deep shortage; restoration | W3 |
| a premises with its own source sheds its own order | W5 |
| a backup carries a premises while its feeder sheds it or is cut, and hands back | W5 |
| money only across a pen; a daily line for exactly the kWh; a city's own premises and streets post nothing unless the utility bills its own | W4 (with D21: Duncan Hall and Seznick House are one pen with the grid) |
| arrears: shown, first among whole premises, clear themselves, never cut off | W4 |
| the intertie costs the row's import price and the money leaves | W4 |
| a second source supplies only what the cheaper cannot | W2 |
| one intertie row; a city edits its own grid; no code | W1, W6 |
| survive a restart | W2 (ledger), W4 (arrears), W1 (feeder rows) |
| whole amounts read as before; computed ones show hundredths | W0 |

Nothing is unmapped.

## Test & gate strategy

- **Unit:** `Dispatch.plan`, `PowerMeter` arithmetic, `Utility.rateFor` and the pen rule, each source's
  physics, `climateDuty`, the settle against a stub clock, the renderer and cash rounding, `powerOf`'s
  premises rule, the feeder infix read.
- **Only the drive proves:** `power` offered everywhere, the in-premises lines, the statement, a restart,
  the boot order of utility and catalogue, the sink on the central bank's ledger.
- **Blocking drive, pace and staging:**

| steps | pace | staged by |
|---|---|---|
| 1, 2, 3, 5, 15 (the `withdraw`), 22 | instant | — |
| 4 | instant · staged | `Session.open(…, {parcels})` on `/world/terminus/general-store` |
| 6, 7, 9, 14, 18 | short | `testharness clock-advance` (six hours; past midnight; to dusk) |
| 8 | staged | the flow pin (owed, W1) |
| 10, 11, 15 (the shortfall) | staged | stage route → `Intertie.setCapacityW` |
| 12 | instant · staged | `setCapacityW(0)` + the flow pin at 0 |
| 13 | instant · staged | both restored |
| 16 | staged | the harness purge; `clock-advance` past midnight; then a shortfall |
| 17 | short · staged | `fundedAccount`; `clock-advance` past midnight |
| 19 | instant · staged | `sever` / `splice` |
| 20 | restart | `WIRE_BOOT=1` |
| 21 | instant · staged | test-fixture rows; night by `clock-advance`; calm by `weather-pin`; stage route → `setFedTauPerHour`; `sever` / `splice` at the fixture's pole for the backup |
| extra (D21) | instant | lease a dorm room and a Seznick flat; `power` as the tenant |

- **The walk** (`e2e/tests/power-utility-walk.spec.ts`, player-facing steps only): 1–3 (the readings, and
  the goods yards by day and night), 4–6 (`power`, the order, enrolling, six hours on), 7 (the statement),
  10 and 13 seen from inside the store (the lights go out and come back), 22.
- **Soak drive** (the lane's, after merge): the three span steps. Their arithmetic is unit-tested here: a
  season of flow, thirty settles (a granted premises billed, a city-held one never), a sun source over a
  season's day lengths.
- **B2:** each checkpoint is made to fail once (a wrong rate, a posted line inside one pen, an unshed
  light).
- **Suite:** `pnpm test` once at code-complete and once at `/finalize`; `test:near`, touched packs' vitest
  and `lint:family` everywhere else.

## Risks & opens

- **The transcript's numbers are illustrative**: shipped Terminus load is dominated by the intake pump's
  60 kW posture. The drive asserts relations, not literals.
- **Day-one supply.** If the dam at ordinary flow makes less than the pump's posture, the intertie is
  marginal from boot and drive 2's rate is 0.20, not 0.15. W1 measures it and reports it; it is a content
  fact, not a dial to tune.
- **Boot order** (D13) and the catalogue's known boot-race recompile.
- **`drain`'s ledger category** on the utility's `house book` (W4 verifies; an optional category parameter
  only if it reads wrong).
- **The `contracts` collection is `reset: wipe`** — arrears go with the nightly reset, as loans do.
- **A transferred parcel is *sold* to its pack** (parcel.md): after drive 4 the terminus pack's rows under
  the general store reconcile `skip-sold`. Fine for a test world; do not grant it in a shared one.
- **Stop and ask, do not guess:** anything that would add a setting key, a `testharness` subcommand, a
  second verb, a meter object in the world, an office or seat, or a new `eslint-disable`.

**For the once-over:** the debtor's side of an arrears row prints on `bank book` in the same words the
transcript gives the utility's side; `powerSource` and the two seeds on every claim with no shipped claim using
them (P2 — the owner's to accept); the street-lighting money leg is retired, so a locality with no `supply` lights nothing (D22);
arrears are a fourth `contracts` instrument (D12); D21 leaves `mayfield-holdings` undeclared and `duncan-hall` holding only the campus farm and field.

## Deferred seams

- **Faucet / allowance control** — what bounds an author writing a source, or cloning a commodity →
  separation-of-powers-slate § 7p (item 32 and the clone policy). Not built; every source is a legible row
  for when it is.
- Which office polices import prices; the Compact's dials over a utility (a rate ceiling, a lifeline rate,
  premises a utility must place last); what a grant may require of its parcel → the same slate.
- Fuel sources, the dynamo, gas, vehicle fuel → energy-industry-slate E6–E9; a fuel power house composes
  `PowerSourceMixin`, a gas meter a second `MeterKeeper`.
- Market Street's intertie and the lounge's converter row → demand-slate § 6b build 2 (rows only).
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
3. `packages/server/src/mud/lib/supply/{Powered,WaterPowered,SupplyState}.ts`;
   `lib/stuff/Template.ts` (`findByPathInfix`).
4. `packages/content/water/src/thing/ControlStructure.ts`, `src/idea/reading/PowerReading.ts`,
   `src/idea/WaterLedger.ts`.
5. `packages/server/src/mud/lib/banking/{Money,Currency,Coinage,LedgerEntry}.ts`; `api/banking.ts`;
   `platform/idea/api/BankingLogic.ts` (`payTermsImpl`, `drainImpl`).
6. `packages/server/src/mud/lib/employment/{CreditTerms,ContractRecord}.ts`;
   `platform/idea/api/ContractLogic.ts` (`writeUnclaimedImpl`, `instrumentsOfImpl`, `recordRepaymentImpl`).
7. `packages/server/src/mud/platform/idea/{Business,Locality,ParcelRegistry}.ts`;
   `lib/parcel/ParcelRecord.ts` (`waterSource`); `lib/thermal/ClimateControl.ts`.
8. `packages/server/src/mud/lib/character/Persona.ts` (the `title` contribution);
   `platform/idea/cmd/perception/AnalyzeController.ts` + `lib/instrument/Reading.ts` (a platform verb over
   pack rows); the `title` view and its subcommand controllers.
9. `packages/content/terminus/pack.yaml`; `packages/content/world-seed/content/stuff/idea/Feeder/*.yaml`;
   `packages/content/terminus/content/world/terminus/general-store/*`; the four Locality rows;
   `packages/content/terminus/content/world/terminus/budget.yaml`.
10. `docs/subsystems/{energy,banking,credit,parcel,access,command-spec,persistence,testing}.md`;
    `docs/measurement.md`; `docs/stewardship-doctrine.md` Law 2;
    `docs/slates/society/separation-of-powers-slate.md` § 7p.

**Owner ruling (2026-12-03), every open wording accepted:**
- **W5:**
  - panel sky words *overcast sky* · *fog* · *rain* · *a storm* · *snow*;
  - a windmill above cut-out reads *wind at N m/s here, making nothing.*;
  - backup reasons *the line is dark* / *shed by <utility>*;
  - an own source shed or dark reads *Drawing nothing.*;
  - panels read *they can*;
  - a bill-paying house sees its own `utility` legs on `house book` in the customer wording.
- **The app:**
  - *You hold more than one meter: … Say which with --at.*;
  - *You hold no meter called "word".*

## Drive record

**Blocking drive** (`power-utility.dirty.wire.test.ts`). Run 7: the whole file on `463816145d` (fresh DB, owned world
on 2014). Then, per the lead, only the failed steps with the setup they depend on, each on one fresh world, after the
failures were staged rather than played (owner ruling 2026-12-03): run 9 on `2cec33cc48` and run 10 on `6ec49641b4`
(steps 4, 5, 7, 8, 9, 15, 16, 17, 20, D21). Between `463816145d` and those heads only drive files changed; the lead's
`7f05537aa3` (the settle's diagnostics, `PowerLedger`) landed while run 10's world was booting, and step 20's restart
certainly ran it.

**21 of 23 requirement steps (22 + D21): green** — 1–10, 12–22. **Step 11 is waived** by the owner (*"Waive it"*;
proof: `Dispatch.test`, biggest first within a class and a named premises last): Terminus has one drawing commercial
premises besides the infirmary, the store, enrolled at step 5, and with its lights shed and its cold room idle it asks
nothing, so nothing is shed whole — honestly. **D21 is half green**: the Duncan Hall dorm room reads *This isn't your
meter.*; the Seznick flat cannot be let because **Walter is never in the Seznick House lobby** — not on a fresh
world's first visit (run 10, probed before any step reached him: the lobby shows only *a hall light and the boxroom*,
and `talk` is not even offered), nor after two game hours of waiting (run 3). He exists and acts elsewhere (the
world's log has *[dispatch] Walter "look"* at the first clock advance). He has no schedule rows (no positions with
shifts, no hours) to stage. **A content or behavior defect, not staging**: the likeliest cause is the residence
pack's `maintains` brain, which teleports its keeper into a unit and returns him only to where the beat began — and
its `try/finally` skips the return when `forceCommand('maintain')` throws. Not fixed here (no workaround invented).

Staged, not played (owner ruling 2026-12-03): steps 16, 17 and 20 empty the account with the founder's recorded
`reserve retire` (the twin of the funding override) — the Terminus till could not pay 8 z in cash, and a transfer
finds no payee in a banking hall that reads blinding; step 9 funds Terminus Power's operating account by override
before the dry week, and reads the central bank's receipt as the money supply falling by exactly the import (run 10:
−38.09 for 476.2 kWh) — ⚠ `reserve supply` reads OUT OF BALANCE in a living world before any import (accounts
1100 z over supply), which is not this step's and is left to the reserve's owner.

Other drive-file fixes (the transcript unchanged): `house book` read at the intertie; the shipped trace line names
nodes with their feeder; the statement is newest first; step 12 reads the meters; step 22 pays by account; D21 waits
for Walter. In run 10, step 7 (a setup step there) mis-priced because step 6 was skipped — the day held two rates; it
was green in run 7.

**B2** — each checkpoint seen red before green: step 2 (the rate) read 0.20 while `invalidateCache` kept the stale
plan; step 7 (a posted line inside one pen) red on *"Something"* and on no bill at all (the gated midnight settle);
step 10 (an unshed light) red while the stock chargers made "charger" ambiguous; step 16 red on the till. The unit
tests added with the fixes each fail on the code before them.

**Hundredth drive** — **deferred to issue #202** (owner ruling 2026-12-03); the suite is skipped with the reason. Its
one run, on `463816145d`, went 0 of 10, none of it the money arithmetic: stale drive code and world state (`bank
statement` away from the branch, no free pitch, `P&amp;L` undecoded, a till without exact change, a payee unseen,
`dress` declined, the icehouse keeper absent).

**The walk** (`e2e/tests/power-utility-walk.spec.ts`) — **10 of 10 stations walked green** (1, 2, 3 by day and
night, 4, 5, 6, 7 with `--at`, 10, 13, 22) on `7046449c5f` (code) with the walk-file fixes of `be345c7c71`: a reply
pattern the echoed command matched had returned before the reply, and the store granted to a holder already on the
city's committee was "kept" by the city (one pen, *not billed*) — the title now comes first, the seat after. The
stack: the server on 2014 (`AUTH_MODE=test SAXONBERG_TEST_WORLD=1`), vite on 5173 (the server's dev CORS origin).
