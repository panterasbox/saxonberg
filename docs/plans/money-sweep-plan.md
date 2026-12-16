# Money sweep — implementation plan

Executes [money-sweep-requirements](../requirements/money-sweep-requirements.md). **Kind:** refactor/sweep with one
design piece (the boot write-off). **Lead end:** kernel; the first consumer is the launch world. Nine waves (W0–W8).
The build makes every money movement ordered, every coin↔ledger conversion whole or nothing, coin something only the
reserve's issuance makes, and adds the boot audit and the object-layer conservation property test
([money-integrity-slate](../slates/tech-debt/money-integrity-slate.md) passes 2 and 3).

Paths are under `packages/server/src/mud/` unless they start `packages/`. `BL` = `platform/idea/api/BankingLogic.ts`,
`CL` = `platform/idea/api/ContractLogic.ts`, `EL` = `platform/idea/api/EmploymentLogic.ts`,
`PL` = `platform/idea/api/PersistableLogic.ts`.

---

## ✅ Product gaps — ruled by the owner 2026-12-13 (*"sure this is fine"*)

The planner raised six gaps the requirements' surface left open. The owner approved every recommendation, and the
requirements' surface now carries each of them.

| # | ruling |
|---|---|
| **PG1** | **One coin weighs 0.02 g** (the old ⊙1 piece's weight per value): ⊙20 is 40 g, ⊙500 is 1 kg. |
| **PG2** | **Coin is named by value, never by pieces.** `give 50 zorkmids to iffy` gives ⊙50; `⊙0.50` / `0.5 zorkmids` name hundredths, in `give`, `drop`, `put`, `bank deposit` and every other verb that takes an amount of coin. A person never types a piece count. |
| **PG3** | **Money Act 4.1 reads:** *"Amounts are counted in hundredths. Coin is a single piece worth one hundredth, and weighs what its value says. Coin pays any amount exactly."* |
| **PG4** | (a) payroll over the wage: *"Iffy is owed ⊙6.00; paying more is for whoever appointed you."* · (b) deposit of coin not in hand: *"You need the coin in hand to deposit it."* · (c) incomplete audit: *"Last boot audit (06:00): incomplete — nothing written off."* · (d) a Coin row or clone: *"Coin is issued by the reserve, not authored or cloned."* · (e) *"That's ⊙2.00 — you have ⊙1.00."* is the `insufficient-coin` wording everywhere (fares, hires, sales). |
| **PG5** | A defaulting bank's uncovered window remainder **stands as the bank's debt to the reserve**, drained as money reaches its account. Nothing is forgiven and nothing is created. |
| **PG6** | An unbanked worker absent when the wage settles is **owed it through the shipped wage-arrears path** (shown in `house book`) and paid in coin at their next `clock on`/`clock off`. |
| **+** | **The coin keeps a one-value `denomination`** (owner, same answer), so adding a piece later is a list entry plus the recorded change-making design, not a new stack-identity field. See D5. |

## ⚠ Master since the plan — fold in before W0

`master 1f0edd2861..139910da74` (merged into this branch before `/build`): one clock at 4.25× (!881). It brings
360 source files; of the money files it touches only `lib/banking/Terms.ts` (rate words, `describeRatePerGameYear`)
and `ContractLogic.ts` (rate wording, `GAME_YEAR_S` from the calendar). No line cited in Grounding moved in
`BankingLogic`, `EmploymentLogic`, `Coin`, `Currency` or `Coinage`; re-check line numbers anyway. Names the build
must use (soak, 2026-12-13):
- `CitizenMixin.releaseHeld` is now **`releaseHeldLine`** (relevant to W6's death ordering);
- reason row `calendar-sun` split into `calendar-sunrise` / `calendar-sunset`;
- **`Charge.standbyDraw(watts, elapsedRealSec)` takes REAL seconds** — W1 edits `Charge.ts`; keep that signature;
- `WorldClockApi.setScale` is test-only, and **tests must be scale-free** (`lint:clock-scale`) — the drive and the
  soak file stage time by jumps, never by scale.

## Grounding

Verified by opening the file on 2026-12-13 at `a29fb326a5` (branch `build/money-sweep`). Lines marked ◦ are from
the grounding file and were not re-opened; re-check before relying on the number.

**The ledger and its order**
- `postTransaction` (BL:2434) is a module-private function. The floor (BL:2477-2486) reads `balanceMinor` (the warmed
  cache, BL:140) and throws a plain `Error`; rows are then saved one leg at a time and `applyDelta` (BL:2600-2613)
  does find → `+=` → save with no queue. Only `bumpSupply` (BL:2644) is serialized, by `_supplyWrites` (BL:2636), a
  per-currency promise chain.
- First touch creates rows by find-or-create in `applyDelta` and in `escrowHoldImpl` (BL:1799-1842).
- `reconcilePerpetualImpl` (BL:717-748) reads `laneOutstanding`, then mints the difference: check-then-mint.
- The persistence layer has no atomic update: `PersistenceManager` saves by whole-document `$set` and a `bulkWrite`
  batch (`backend/PersistenceManager.ts:835-879`); nothing in `src/` uses `$inc` or `findOneAndUpdate`.
- Serial chains, each a private `Map<string, Promise>`: `_supplyWrites` (BL:2636) · `recordWrites` +
  `serialRecordWrite` (PL:1431-1444) · `orderedChains`/`outOfBandChains` (`ConnectionLogic.ts:77-78`) · `custodyQueue`
  (`ChattelLogic.ts:219`) · `berthWrites` (`DocumentLogic.ts:937`) · `matching` (`NarrativeLogic.ts:359`) ·
  `arrivalsTelling` (`StreamLogic.ts:2408`). `mapWrites` (`NavigationLogic.ts:241`) is a batcher. `inFlight` in
  `packages/content/energy/src/idea/PowerLedger.ts:249` and `packages/content/water/src/idea/WaterLedger.ts:55` are
  coalescers (await the running one). There is no shared class (`grep "class .*(Serial|Mutex|Queue)" lib` → only
  `lib/lock/Lock.ts`, a door lock).
- Inbound frames: `Backend.ts:239` → `ConnectionApi.sequenceInbound(socketId, …)`; the chain is keyed by socket
  (`ConnectionLogic.ts:127-145`); prompt replies ride a second lane (:90-93). `Interactive.getUserId()` exists
  (`lib/character/Avatar.ts:1287`).

**Coin**
- `platform/thing/Coin.ts` (243 lines) is `StackableMixin(Good)` with public fields `currency`, `denomination`
  (:121, :127) and a gated `setQuantity` (:133-138). `quantity` is a public field on `Stackable`
  (`lib/stuff/Stackable.ts:131`), `birthOnly` (:154). `Coin.fieldMeta` has no `birthOnly` (:113-116). The gate
  admits the `TemplateApplier` (:95-98); the comment at :81-86 admits the row-fortune. No clone veto, no
  `onDestruct`.
- `StuffApi.clone` refuses only an abstract row (`api/stuff.ts:575-583`). `StackableLogic.split` checks, awaits a
  clone of the source's own template path, then sets both quantities with no re-check
  (`platform/idea/api/StackableLogic.ts:96-152`). `StuffApi.copyField` prefers `set<Field>` (`api/stuff.ts:2106-2119`).
- `Currency` (`lib/banking/Currency.ts`) holds the record in code: `minorPerUnit: 100`, `denominations` 25/5/1 at
  8 g/4 g/2 g, `value` in WHOLE units (`faceValueOf` multiplies by `minorPerUnit`). `Coinage`
  (`lib/banking/Coinage.ts`) rounds cash to whole units (`cashTotal`) and plans largest-first (`dispense`,
  `planSpend`).
- `BL` duck-types cash (`isCashLike`, BL:209-215) and so does `lib/banking/Bank.ts:99`. `dispenseCoin` (BL:2176-2198)
  clones `COIN_PATH` and assigns `currency`/`denomination` by field write. `liveCoinOf` (BL:2200-2216) counts
  `findAllByTemplatePath(COIN_PATH)`.
- `TemplateApplier` skips `birthOnly` fields only in `go-live` (`platform/idea/TemplateApplier.ts:183`).
- `backend/TestHooks.ts:1117-1135` `handCharacter` clones any row with a `dataOverlay` in test mode.
- The canonical row is `packages/content/generic-objects/content/stuff/thing/Coin.yaml` (`quantity: 1`,
  `mass: 0.002`). No content row places coin (`grep stuff/thing/Coin packages/content` → one comment).

**Conversions**
- Cash settle with no till: `drainCoins` destructs pieces, then `postTransaction("deposit")` (BL:1597-1630); a
  failed post leaves the coin burned. `takeCoins` (BL:479-507) can dispose some lines and then return false.
- `disburseImpl` posts then `dispenseCoin` (BL:961-972); `issueCashImpl` the same (BL:2156-2166).
- `deposit` moves the coin into the vault, then posts, and compares no currency and no location (BL:3101-3135).
- `withdraw` posts the debit, then calls `moveCoins` and ignores its result (BL:3218-3238).

**The mint doors**
- `api/banking.ts` has one `@CallSecurity` (:471). `mint` :150, `drain` :166, `payTerms` :224, `windowAdvance` :259,
  `override` :281, `retire` :296, `issueCash` :819 are undecorated, so they take `PUBLIC_FALLBACK`
  (`api/security.ts:149-152`) and are bound into `eval` (`decoratedApiClasses`, :565). `assertNotFromEval` exists
  (:577) and `@TestOnly` exists (:730-745).
- Production callers (grep, tests excluded): `mint` — none; `issueCash` — none; `override` —
  `cmd/banking/reserve/ReserveOverrideController.ts:63`; `retire` — `ReserveRetireController.ts:48`,
  `TestHarnessLogic.ts:1359`; `windowAdvance`/`windowRepay` — CL:1475, CL:1911; `drain` —
  `packages/content/energy/src/idea/PowerLedger.ts:1473`; `payTerms` — `lib/retail/ConsignmentShelf.ts:482`,
  `lib/retail/Stock.ts:768`, `PowerLedger.ts:1691`, `packages/content/trade-potash/src/behavior/ashes.ts:124`;
  `disburse` — CL:1587. About 150 test call sites use `mint`/`issueCash` to stage money.
- `scripts/check-no-authored-faucet.ts:88-95` matches `postTransaction("mint"`, `BankingApi.mint(`, `issueCash`,
  `float`, `seedFloat`; not `override` or `windowAdvance`.
- `AppLogic.setSetting` (`platform/idea/api/AppLogic.ts:121-154`) lets the PM or the Governor set `reserve.*` and
  records nothing; the Governor's controller records a deed itself
  (`cmd/banking/bank/BankingControllerBase.ts:100-106`).

**State flips**
- Escrow: `completeImpl` re-reads, flips and saves, then releases (CL:906-915) — two commands each re-read `open`.
  `claimImpl` holds escrow then saves (CL:727-755). Breach and expiry revert before the state is saved (CL:463-468,
  522-527). `escrowMoveImpl`'s over-release guard reads the cache (BL:1873).
- Shifts: `clock off` settles then ends the shift (EL:2705-2711); the roster tick settles then ends it
  (EL:2397-2408); `leaveShifts` the same (EL:2745-2755). `payHouseWage` reads arrears, pays, then clears them
  (EL:1744-1774).
- Retail: `Stock` settles then hands over (`lib/retail/Stock.ts:604-623`); `ConsignmentShelf` settles, then removes
  the listing (:426-455); `buyFrom` pays then transfers (:765-775); `RentController.ts:91-99` settles then hires —
  and decides in the controller.
- Three copies of *credential, else cash* swallow every error from the credential attempt:
  `packages/content/tpa/src/lib/FastTravel.ts:1387-1396`, EL:4077-4085, `lib/commerce/PricedOffer.ts:373-381`.
  `settleImpl` posts, then loops `ContractApi.recordRepayment` (BL:1540-1543), so a throw there reads as "the card
  failed".
- Sales tax is a second posting after the sale (EL:4086-4095; `PricedOffer.ts:383`).
- The Arrival Note checks `already-issued`, saves the record, then disburses (CL:1561-1587), with no in-flight
  guard. The opening advance has one (`openingInFlight`, CL:2226).
- Exchange: `install` re-quotes and buys; the license is granted after `works.sell` (`lib/augmentation/HasLine.ts:534-582`);
  `_renewalTried` is a runtime `Set` (:207).
- Harbor `payBillsBy` settles each bill then calls `onPaid` (`lib/banking/Payable.ts:88-103`). Power arrears and
  credits pay then record (`PowerLedger.ts:1316-1339`).

**Persistence and death**
- `prepareCapture` awaits `preloadTreeMarshallers`, then returns null for a destroyed host (PL:1291-1296), so the
  fire-and-forget backstops (`lib/persistence/Persistable.ts:481-492`, `lib/character/Avatar.ts:1933-1940`) write
  nothing. Sign-out awaits `save()` and destructs later (`Avatar.ts:2228-2239`).
- `materializeImpl` (PL:1446-1467) has no latch. `restoreOrSeed` callers: `lib/place/FloorplanWarren.ts:314`,
  `lib/stuff/Template.ts:825`, and packs `MineWarren`, `Bailer`, `BuildingWarren`, `PlatWarren`, `MarketStalls`,
  `DormWarren`, `HullBook`, `ColumnWarren`.
- `Avatar.restore()` (`Avatar.ts:1086-1088`) is public and ungated; its one caller is
  `platform/__tests__/Avatar.test.ts:552` ◦.
- A destructing persistable host that `shouldPersist()` destroys its contents; one that does not (a reverting
  host) spills them to its outer container (`lib/spatial/Container.ts:903-912`).
- Death: `avatar.save()` (step e, `ConditionLogic.ts:716-720`) runs before `mintCorpseFrom` (:729), which moves the
  loadout (:1060-1064). A dead relog marks for revert and destructs (:1214-1216); `reembody` loads the body from the
  record (:1290).

**The audit**
- `floatTillImpl` (BL:630-657) `disburse`s from the branch account into the vault; `fullReconcileImpl`
  (BL:2334-2360) leaves vault coin out of the identity, so every float reads as a shortfall.
- `snapshotCoinOf` (BL:2227-2267) skips a record when anything is resident at its SCOPE; records are keyed
  `(scope, owner)`. It matches `templatePath === COIN_PATH` and `collectCoinFields` takes the first
  `quantity`/`currency`/`denomination` found anywhere below the entry (BL:2270-2293).
- `holder_snapshots` is `sandbox: pass`; `bank_ledger`, `bank_supply`, `bank_accounts`, `holder_snapshots` and
  `contracts` are all `reset: wipe` (`packages/server/src/schema/*.yaml`).
- `fullReconcile` has one caller, `cmd/banking/reserve/ReserveSupplyController.ts:26`. `recomputeSupplyImpl`
  (BL:2717) and `rebuildBalanceImpl` (BL:2706) exist and nothing runs them.

**Smaller**
- `Menu.ts:172-181` serves on a failed settle. EL:1916-1921 warns and drops a wage with no account.
- `ConsignmentShelf.settleTerms` warns and loses the debt (:478-492). `house book` already lists what the house
  owes from `ContractApi.instrumentsOf` (`cmd/banking/house/HouseBookController.ts:37-49`), and
  `writeArrearsImpl` exists (CL:1696).
- `Stock.bidFor` is `floor(ask / (1 + margin))` on the ask BEFORE the unit is in stock (`Stock.ts:350-355`); the ask
  falls as stock rises (:286-289).
- `FastTravel.ts:1170` draws mana before `settleFare` (:1185); the comment at :1177-1179 says the reverse.
  `packages/content/transport/src/idea/FerryExit.ts:288` swallows a failed fare and poles on.
- `recordRepaymentImpl` (CL:1892-1915) is read-modify-save; `windowRepayImpl` clamps to the bank's balance
  (BL:779) while CL:1912 subtracts the whole share; `reconcileLoansImpl` defaults a loan and drains nothing
  (CL:1960-1986). `issueLoanImpl` saves the record before either advance (CL:1473-1477).
- Refusal reasons are rows: `packages/content/platform/content/reasons/banking/` holds 18, including
  `insufficient-coin`, `inexact-cash`, `insufficient-funds`.
- ◦ Not re-opened: `TipJar.ts:87` / `CollectController.ts:82`; `HasLine.ts:237`, `:596`, `:671`; `AetherHost.ts:274`;
  `bankForImpl` BL:1419-1426; `quoteSettleImpl`'s actor read (seen at BL:1502) against `FastTravel.ts:719/927`;
  `house.yaml:54`; `bank.yaml:74`; `packages/wire/tests/hiring.dirty.wire.test.ts:741`;
  `the-exchange.wire.test.ts:262,294`; `api/proxy.ts:168/208`.

**Harness** — `packages/wire/src/harness/world.ts` has `restartWorld({ graceMs })` (:846), `stopWorld`,
`failDatastore(calls)` (:633), `failSavesOf`, `saveBatch`, `stage(path, method, …args)` (:620), `hand`, `arrive`.

---

## ⭐⭐ New substrate

| item | kind | ledger |
|---|---|---|
| `SerialQueue` (`lib/SerialQueue.ts`) | value class | **Generalizes** `serialRecordWrite` (PL:1434) and six identical idioms; all seven are deleted in W0 (C2). Searched `lib/` for a queue/mutex class: none. |
| `CashMixin` (`lib/banking/Cash.ts`, `Mixins.Cash`) | mixin | **Genuinely new**, and it is the slate's open question 2 (the value-bearing marker). Searched: `lib/banking/`, `lib/stuff/Stackable.ts`, `Mixins`. It replaces two duck types (`isCashLike` ×2) and `COIN_PATH` scans, and it has five askers (the settle paths, the audit, `move`'s capture rule, the `bank deposit` arg gate, the destruct write-off). One host today (`Coin`); scrip is the second. |
| `BankingApi.recordShrinkage` | Api static | New door on an existing Api; the attributed tier's ONE posting site (slate rule 4). Not `drain`: a drain names an account, destroyed coin has none. |
| `BankingApi.bootAudit` / `lastBootAudit` | Api statics | New doors on an existing Api, over `fullReconcileImpl` (shipped). No new Api, no new logic singleton. |
| `PersistableApi.retire(host)` | Api static | Replaces the *capture, await, then destruct* pair at its call sites (sign-out, eviction) with one call whose snapshot and destruct share a tick. The fire-and-forget backstops are deleted. |
| `SecurityApi.assertWithin` | Api static | The positive twin of `assertNotFromEval` (shipped): *this may only happen inside these modules*. One consumer now (coin birth). |
| Reason rows (≈8) | content rows | The shipped `reasons` family. |
| `PnlCategory` values `shrinkage`, `write-off` | vocabulary | Two values in an engine-defined vocabulary (P25: the engine's own). |

No new Api class, logic singleton, hook, registry, catalogue, document kind, collection or event.

**P10–P13, per item**

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 not a synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| `SerialQueue` | n/a — behavior, no table | callers pass a key and a function; none branch | replaces seven idioms, adds no second name | *"runs work for one key in arrival order"* — the whole class |
| `CashMixin` | n/a — state and rules | askers narrow with `MixinApi.isCash`; no caller picks a call by coin kind | `getValueMinor()` replaces `Currency.stackValue(c, d, q)` at every site, which is deleted | *"conserved bearer value: a stack that is money"* — currency, gated size, birth, destruct write-off are all that sentence |
| `recordShrinkage` | n/a | one caller (`CashMixin.onDestruct`) | not `drain` (no account), not `retire` (no office) | `BankingApi`: the ledger's doors |
| `bootAudit` / `lastBootAudit` | the report is runtime state of one boot, written by code — not a document | n/a | `fullReconcile` reads; `bootAudit` proves the read and posts | `BankingApi` |
| `PersistableApi.retire` | n/a | the host decides what it captures, as today | replaces `capture` + `destruct` pairs; those call sites are converted, so no pair survives | `PersistableApi`: the spine's lifecycle |
| `assertWithin` | n/a | n/a | the inverse of `assertNotFromEval`, not a rename | `SecurityApi`: caller checks |
| reason rows | rows already | n/a | each code is new only where no shipped reason says it | the `reasons` family |

P17: the build adds no event and no broadcast. The surplus alarm is a log line and a `reserve supply` line.

---

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | why not P1 / P12 / P13 |
|---|---|---|
| `recordShrinkage(currency, minor, where)` | `BankingApi`, gated `FromMixin(Cash)` | see above |
| `bootAudit(): Promise<BootAuditReport[]>` | `BankingApi`, gated to `backend/AppBootstrap` | the one caller is boot |
| `lastBootAudit(currency): BootAuditReport \| null` | `BankingApi` | read by `ReserveSupplyController` |
| `settle(charge, { kind: "any" })` | `BankingApi` (a third `SettlementMethod` kind) | the choice of leg moves INSIDE the primitive (P11); three caller-side try/catch ladders are deleted |
| `retire(host)` | `PersistableApi` | see above |
| `assertWithin(op, moduleIds)` | `SecurityApi` | see above |

`BankingApi.mint` and `BankingApi.issueCash` stay and become `@TestOnly` (D7). `ConnectionApi.clearInboundSequencing`
is retired.

**Mixin methods**

| method | mixin (hosts) | note |
|---|---|---|
| `getCurrency()`, `setCurrency(c)` (write-once), `getValueMinor()`, `getMass()`, `setQuantity(n)` (gated, moved from `Coin`), `onCreate` (birth check), `onDestruct` (write-off) | `CashMixin` (`Coin`) | everything a caller asked `Coin` or `Currency.stackValue` for |
| `markRestored()` / the latch | `PersistableMixin` (every persistable host) | every host means it |
| `hire(…)` decision moved from `RentController` | `HirableMixin` (`lib/retail/Hirable.ts`, shipped) | P5: the controller keeps IO |
| `reserve(piece)` / `release(piece)` / `commit(piece)` on the sale | `Stock`, `ConsignmentShelf` (shipped) | private steps of `sell`; not new public surface |

**Protocols** — none new.

**Value classes** — `SerialQueue` (built at module scope by each logic singleton that orders something);
`BootAuditReport` (a type on `BankingApi`'s call shapes, not a class).

**Documents, kinds, catalogues** — none.

**Fields**

| field | host | empty on |
|---|---|---|
| `currency` | `CashMixin` (moved from `Coin`) | never empty on a live coin |
| `_restored` (runtime) | `PersistableMixin` | false until a restore or a seed; every host sets it |
| `lastBootAudit` (runtime, module state in `BL`) | — | one entry per currency after boot |

No new persisted field. (P6's four questions therefore have no rows; the two new ledger categories ride
`bank_ledger`, `reset: wipe`.)

**Retired**
- `Coin`'s own `currency`/`denomination` fields and `setQuantity` (moved to `CashMixin`, which keeps `denomination`
  as a sealed, birth-only stack-identity field with the list's one value, D5).
- `Currency.faceValueOf`, `stackValue`, `perCoinMass`, `baseDenomination`, `describeDenomination`; `Denomination.value`
  (renamed `valueMinor`, D5).
- `Coinage.cashTotal`, `planSpend`, `dispense`, the `CoinLine`/`CoinSupply` types — the file is deleted if nothing
  is left (D5).
- `BL`: `isCashLike` + `CashLike`, `cashSupply`, `takeCoins`, `moveCoins`, `drainCoins`, `dispenseCoin`,
  `collectCoinFields`, `COIN_PATH`, `_supplyWrites`. `lib/banking/Bank.ts`: its `isCashLike`.
- The `inexact-cash` reason row and its two throw sites.
- `PL`: `recordWrites` + `serialRecordWrite`; `ConnectionLogic`: `orderedChains`, `outOfBandChains`,
  `clearInboundSequencing`; `ChattelLogic.custodyQueue`; `DocumentLogic` `berthWrites`; `NarrativeLogic.matching`;
  `StreamLogic` `arrivalsTelling`.
- `Avatar.restore()`; `PersistableMixin.cleanupOnDestruct`'s fire-and-forget capture; `Avatar.onDestruct`'s
  fire-and-forget save.
- `EmploymentLogic.settleSale`'s and `PricedOffer`'s and `FastTravel.settleFare`'s credential-then-cash ladders;
  the separate `remitDemoTax` posting after a sale (the function stays for its other callers only if any remain —
  grep in W4).
- `HasLine._renewalTried`.
- The deed call in `BankingControllerBase` (moved into `AppLogic.setSetting`).

**The command layer** — no new view, verb, option or subcommand.

| command (from the sheet) | view | controller | change |
|---|---|---|---|
| `house payroll <worker> <amount>` | `…/cmd/banking/house.yaml` | `HousePayrollController` | none in the controller; `EmploymentLogic.payHouseWage` answers `not-on-roster` / over-the-wage and the controller `refuse`s |
| `bank deposit` | `…/cmd/banking/bank.yaml` | `BankDepositController` | the coin arg gains `requires: [Cash]`; `BankingLogic.deposit` answers the two refusals |
| `reserve supply` | `…/cmd/banking/reserve.yaml` | `ReserveSupplyController` | prints `BankingApi.lastBootAudit` lines; *"In balance."* per the transcript |

`RentController` loses its decisions to `HirableMixin` (a finding fixed, not a new row).

**Names** — `Cash` (mixin): no `Cash*` in `Mixins`, no `cash` command category; `cashOnHand` (shipped Api static)
is the same concept. `SerialQueue`: no collision. `retire` on `PersistableApi` vs `BankingApi.retire` (the
Governor's): two Apis, two concepts — ⚠ if review dislikes the echo the fallback is `PersistableApi.putToSleep`;
the build uses `retire` unless a grep shows `retire` already means something in persistence.md. `shrinkage`,
`write-off`, `boot audit` are the requirements' names.

---

## ⭐⭐ A shared mechanism changed — the consumer census

### A. *Every posting is ordered* (W0) — every caller of a posting door

From `grep -rnoE "(BankingApi|EmploymentApi|ContractApi)\.<posting door>\("` over `packages/server/src` and
`packages/content/*/src`, tests excluded.

| consumer (file) | doors | touched by |
|---|---|---|
| `lib/commerce/Menu.ts` (order a drink) | `settleSale` | drive 1 |
| `lib/retail/Stock.ts`, `ConsignmentShelf.ts` (buy, sell, consign) | `settleSale`, `payTerms` | drive 2, 15 |
| `cmd/retail/RentController.ts` → `Hirable` | `settleSale` | `harbors.dirty.wire` (hire) + the W4 unit race |
| `lib/storage/Store.ts` | `settleSale` | `storage-and-ice.dirty.wire` |
| `lib/banking/Payable.ts`, `packages/content/transport/src/thing/HullBook.ts` (harbor `pay`, dues) | `settleSale` | `harbors.dirty.wire` |
| `packages/content/transport/src/idea/FerryExit.ts` | `settleSale` | drive 16 |
| `packages/content/tpa/src/lib/FastTravel.ts` | `settle` | drive 1, 6 |
| `packages/content/exchange/src/idea/Exchange.ts` + `lib/augmentation/HasLine.ts` | `settle` | `the-exchange.wire` (fixed in W8) |
| `packages/content/residence/src/idea/PlatBook.ts` (lot sale, rent) | `settle` | `tracts.dirty.wire` |
| `packages/content/trade-mining/src/lib/Assaying.ts` | `settle` | `metal-chain.dirty.wire` |
| `packages/content/water/src/agent/Pilot.ts` | `settle` | `harbors.dirty.wire` |
| `lib/employment/CapTable.ts` (share transfer) | `settle` | `harbors.dirty.wire` (title transfer) |
| `lib/commerce/PricedOffer.ts` | `settle`, `remitDemoTax` | drive 1 (the Buttonwood counter) |
| `cmd/banking/PayController.ts` | `settle` | `harbors.dirty.wire` |
| `cmd/employment/TipController.ts`, `TipJar` | `settle`, `transfer` | drive 16 |
| `cmd/banking/bank/*` (open, transfer, borrow, deposit, withdraw) | `openAccount`, `transfer`, `issueLoan`, `deposit`, `withdraw` | drive 14; `economic-bootstrap.dirty.wire` |
| `cmd/banking/house/*` (draw, payroll) | `payDraw`, `payHouseWage` | drive 5; `hiring.dirty.wire` |
| `cmd/banking/reserve/*`, `treasury/*` | `override`, `retire`, `appropriate` | drive 9, 13; `economic-bootstrap.dirty.wire` |
| `EmploymentLogic` (wages, sales, house card, opening advance) | `payWage`, `settle`, `issueCard`, `openingAdvance` | drive 4, 5, 7 |
| `ContractLogic` (escrow, loans, notes, estates) | `escrow*`, `advance`, `window*`, `disburse`, `escheat`, `reclaim` | drive 1, 3, 7; `work.wire`; `economic-bootstrap.dirty.wire` |
| `PlayerLogic` (the estate) | `escheat`, `reclaim` | `economic-bootstrap.dirty.wire` (estate steps) |
| `packages/content/energy/src/idea/PowerLedger.ts` | `drain`, `payTerms`, `recordRepayment` | `power-utility.dirty.wire` |
| `packages/content/trade-potash/src/behavior/ashes.ts` | `payTerms` | `potash.dirty.wire` |
| `platform/thing/Tariff.ts` | `indemnify` | `energy.dirty.wire` |
| `packages/content/test-fixtures/…/MarketStalls.ts` | `transfer` | `eternal-city.dirty.wire` |
| `backend/TestHooks.ts`, `cmd/charactergen/EmbodyController.ts` | `issueNote` | drive 1 |
| `TestHarnessLogic` (wire purge) | `retire` | every wire run's teardown |

Every consumer has a drive step or a named wire file. The build runs each named file once in W8 (they are the
blocking drive's companions, not the full suite).

### B. *One coin* (W1) — every reader of a denomination, a face value or coin mass

From `grep -rnlE "getDenomination|denomination|Coinage\.|faceValueOf|stackValue|perCoinMass|cashTotal|inexact-cash|planSpend"`.

| reader | wave | proof |
|---|---|---|
| `lib/banking/Currency.ts`, `Coinage.ts`, `Money.ts`, `Charge.ts`, `AccountBalance.ts`, `Bank.ts`; `lib/persistence/WarmedIndex.ts`; `platform/thing/Coin.ts`; `BL` | W1 | unit tests rewritten in place (18 files under `lib/banking/__tests__`, `platform/__tests__/Coin.test.ts`, `api/__tests__/stackable.test.ts`, `lib/stuff/__tests__/Stackable.test.ts`) |
| Rows: `…/generic-objects/content/stuff/thing/Coin.yaml`, `…/platform/content/blueprints/coin.yaml` | W1 | `lint:instanceable`, `lint:mass` |
| Law: `money-act.yaml` 4.1 (PG3), `rules/worth-on-the-offer.yaml` 1.2 `deliberation:` | W1 | `law-compliance.test.ts` |
| Encumbrance (`LoadBearing` reads `getMass()` through the tree walk) | W1 | drive 1 (⊙500 weighs) |
| Presentation and the parser (`getShortDescription`, `getPluralForm`, `getKeywords`; `DropController`, `GetController` tests) | W1 | drive 1, 11; PG2 |
| The till (`Bank.getTillLiquidity`), `TipJar`, `DonationBank` | W1, W5 | drive 14, 16 |
| Controllers' tests: `BankingControllers.test.ts`, `HouseAccount.test.ts`, `tips.test.ts`, `BuyController.test.ts`, `Consignment.test.ts`, `restocks.test.ts`, `privacy-reads.test.ts`, `StudioLogic.test.ts`, `credit.note.test.ts` | W1 | rewritten in place |
| Pack tests: `tpa-fare.integration.test.ts`, `counting-houses.test.ts`, `stall.test.ts`, `distilling.test.ts`, `farms.test.ts` | W1 | each pack's own vitest |
| Wire: `hundredth.dirty.wire`, `eternal-city.dirty.wire`, `failure-model.wire`, `hiring.dirty.wire` (#215), `the-exchange.wire` (#229), `first-hour.dirty.wire` | W1 (units), W8 (#215/#229) | run in W8 |
| e2e: `first-hour-walk.spec.ts`, `launch-world-fold-walk.spec.ts` | W8 | the walk |
| Content that prices around whole zorkmids (comments only): `eternal-city/…/greengrocer-counter.yaml`, `kind/produce-bag.yaml`, `saxonberg-lounge/…/business.yaml:269` | — | prices do not change; the comments go stale and are corrected in W1 |

**P20 (a value moves off rows):** `quantity` and `mass` leave the Coin row. Row queries of them: none
(`grep "findWhereDataHas" src` for `quantity`/`mass` on coin → nothing; `snapshotCoinOf` reads RECORDS, not rows,
and is rewritten in W7).

**P26 (paths built from pieces):** no file moves. `Coinage.ts` may be deleted; its test is deleted with it.

**Walks that change:** `CashMixin` changes nothing about where a coin lives. The dormant-host rule (W6) changes
what a reverting host does with its contents — the census of readers of `Container.cleanupOnDestruct`'s spill is
the death path and guest sign-out; both are drive 8 and `avatar-family.wire`.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Ordering: seven private chains (Grounding). The value-bearing marker: the
  slate's question 2, half-answered by `birthOnly`. Attributed loss: nothing. The audit: `fullReconcile`. State
  claims before money: `openingInFlight` (CL) and the power ledger's per-day posting markers. Refusal words: the
  `reasons` rows. A debt the house could not pay: `ContractApi.writeArrears`. A seat check: `CompactApi.holdsOffice`.
- **C2 — unifying or adding a head.** `SerialQueue` replaces all seven chains in W0; none survives.
  `NavigationLogic.mapWrites` (a batcher) and the two pack `inFlight` coalescers are different concepts and stay
  (C5). `settle`'s `any` kind replaces three ladders, all deleted in W4. `CashMixin` replaces both duck types,
  deleted in W1. `PersistableApi.retire` replaces the capture-then-destruct pairs and both backstops, in W6.
  ⭐ The family question: `BankingApi` gains four statics and no sibling Api appears; the audit is NOT a new
  `AuditApi`.
- **C3 — generic names.** `Cash` is the specific thing. `BootAuditReport` is one boot's result. Nothing named
  *State*, *Record* or *Entry* is added.
- **C4 — look-alikes after this build.** `SerialQueue` vs the two coalescers: one orders, the other shares one
  in-flight read. Intended; the class doc says so. `BankingApi.retire` vs `PersistableApi.retire`: see Names.
- **C5 — deliberate divergence.** (a) No Mongo-level atomic update: the world is one process and the one writer
  (D1). (b) Per-account command ordering AND money-level ordering both ship: the first is the requirement, the
  second is what orders ticks and NPCs (D2). (c) The currency record stays a table in `Currency.ts`: moving it to
  rows is currency-slate's.
- **C6 — fault lines** for api-normalization-slate Part 8: `BankingApi` is ~75 statics and one logic file of 3,500
  lines; the settle path, the reserve's doors and the audit are three concerns. `EmploymentLogic.settleSale` is a
  commerce door living in employment.

---

## Plan-level decisions

**D1 — Postings are serialized per currency, around the whole of `postTransaction`, in process.**
`BL` holds `const postings = new SerialQueue()`. Everything from the floor read to `bumpSupply` runs inside
`postings.run(currency, …)`: the floor reads a cache no other posting can be mid-way through changing, find-or-create
happens once, and `_supplyWrites` folds in. Per currency, not per account: a posting's legs share one currency, a
per-account scheme needs lock ordering across legs, and conservation is already one domain per currency. No
`$inc`/`findOneAndUpdate`: the deployment is one process and `postTransaction` is the single writer, so an
in-process section is exact, and an atomic Mongo write would have to bypass `PersistenceManager`'s save hooks.
The floor's throw becomes `Refusal('insufficient-funds')` so a lost race is worded. `reconcilePerpetualImpl`'s
read-and-mint and `escrowHoldImpl`'s row creation move inside the same section (a `withinPosting` variant that
does not re-enter the queue). `SerialQueue` is one class in `lib/`; the six other chains migrate to it in the same
wave (C2). ⚠ A queue is never entered from inside itself: `postTransaction` is innermost and awaits no other
queue.

**D2 — Commands are ordered per account; money does not rely on it.** `ConnectionLogic.sequenceInbound` keys both
lanes by `Interactive.getUserId()`, falling back to the socket id before login and for a guest. Money-level
ordering (D1, D3) is what covers a tick or an NPC against a command.

**D3 — A state flip is claimed before money moves, and a lost race is the ordinary refusal of the state found.**
One idiom, three steps: **claim → move money → commit, or release on a refusal.**
- *Live objects* (a shelf, a listing, a shift, a boat, a license): the claim is synchronous — check and flip with no
  `await` between — so no queue is needed.
- *Stored records re-read per call* (`ContractRecord`, a power ledger row): the read-check-flip-save runs in a
  `SerialQueue` keyed by the record id, and the section ENDS before money moves. No section ever waits on another.
- The second arrival finds the flipped state and answers the reason that state already has (*that gig is closed*,
  *is out on hire already*, *nothing owed*), or one of the three rows the requirements name: `sold-just-now`
  (*"Someone else just bought the last one."*), `job-already-claimed`, `shift-already-settled`.
- A money refusal after a claim releases the claim and passes the refusal through unchanged. A throw that is not a
  `Refusal` propagates; it is never re-worded.

**D4 — A coin↔ledger conversion changes the coin in one synchronous block and the ledger in one posting.**
With one stack per currency there is no change to make, so:
- *Coin → ledger* (cash settle with no till, deposit): take the coin first — `setQuantity(q − n)` (to zero, then
  destruct, when it is the whole stack) — then post; a failed posting puts the quantity back in the same tick it is
  caught, or re-issues into the holder when the stack is gone.
- *Ledger → coin* (disburse, withdraw, the wage in coin, the Arrival Note): make sure a stack exists in the receiver
  BEFORE posting (a fresh stack is born with quantity 0 and no currency — worth nothing); post; then raise the
  quantity synchronously. A receiver that cannot take a stack refuses before the ledger moves.
- *Coin → coin inside banking* (payer to a till, vault to hand): lower one stack and raise the other in one
  synchronous block; the destination stack is prepared first.
- `StackableLogic.split` re-checks the source after its clone resolves and destroys the empty split-off if the
  source no longer covers `n`.
- **The write-off:** `CashMixin.onDestruct` is the ONE posting site (slate rule 4). It posts
  `recordShrinkage(currency, valueMinor, where)` — a `drain`, `CASH_BRIDGE → ISSUANCE`, category `shrinkage` —
  unless the coin is already accounted. ⭐ **The accounted mark is the quantity itself:** every path that has
  accounted for a coin has set its quantity to zero through the gated setter before the destruct (a banking burn,
  a merge's absorbed stack). Three more cases post nothing, each decided by the coin: its keeping host is itself
  being destructed (the host's record holds it — dormancy, or a reverting host, D11); it was born in a circle scope;
  it has no currency. `BankTransaction` admits `CASH_BRIDGE` as a `drain`'s source for this. `onDestruct` is
  synchronous, so it reads the numbers and enqueues the posting; a crash before it lands shows in the residual.

**D5 — One coin, by a list of one.** `Denomination` becomes `{ valueMinor, massKg, label? }` (the rename makes
every reader fail to compile until it is fixed) and the zorkmid's list is `[{ valueMinor: 1, massKg: <PG1> }]`.
⭐ **Owner, 2026-12-13: the coin keeps a one-value `denomination`** so a second piece stays close to a list edit.
`CashMixin` carries `currency`, `denomination` (a `valueMinor`, stack identity, birth-only, sealed like `quantity`)
and `quantity`; value is `quantity × denomination`, mass is `quantity × massOf(currency, denomination)`, both read
from the list by the stack's own entry. Issuance, splits and payment speak only the list's ONE entry today, and
`Currency.soleDenomination(currency)` **throws when the list holds more than one** — the single place a second
piece fails loudly until the change-making design (requirements Q1, recorded) is built. `Coinage`'s rounding and planning are deleted. The stack presents by value (the transcript's
`a purse of coin (⊙18.00)`; `Money` gains a fixed-places render for the lines the transcript shows with `.00`).
`treasury.arrivalPrincipal` stays `"20"` (whole zorkmids → 2,000 coins). **The migration is the content reset:**
no alias, no read-back of `denomination` (P22). `content` is `reset: keep`, so the MR's deploy note says *reset
content* (the Coin row changes); the money collections wipe nightly.

**D6 — Coin is born only inside issuance, a split or a restore; its value fields cannot be assigned.**
- *Birth:* `CashMixin.onCreate` calls `SecurityApi.assertWithin('coin', [BankingLogic, StackableLogic,
  PersistableLogic])` and throws a `Refusal` otherwise. That refuses the `clone` verb, `props:`, a recipe output and
  `TestHooks.handCharacter` alike (the hook is re-routed to `issueCash`).
- *Stamp:* `setCurrency` is write-once, and it asserts the coin's row is the currency record's coin row
  (`CurrencyRecord.coinRow`, replacing `COIN_PATH`) — so enumerating live coin by that row is complete by
  construction, and narrowing is `MixinApi.isCash`.
- *Fields:* `CashMixin`'s constructor replaces `quantity` and `currency` on the instance with accessor properties
  whose setters throw unless a gated method (`setQuantity`, `setCurrency`) is in progress (a TypeScript-private
  flag — the proxy rules out `#`). The Hydrator and capture read by name through the getter; the applier writes
  through `set<Field>`, which it already prefers. `currency` gains `birthOnly`.
- *Rows:* the canonical row loses `quantity` and `mass`. `lint:instanceable` gains an invariant: one row may name a
  class composing `Cash` (the currency record's), and it may state no `quantity` or `currency`. A row saved live is
  stopped at birth by the check above.
- *The setter's gate:* the applier arm stays (restore needs it); with the birth check in front of it, a row can no
  longer reach it.

**D7 — The doors are gated where they are called, the seat is checked where the money moves.**

| door | module gate (on the `BankingApi` static) | in the logic |
|---|---|---|
| `mint`, `issueCash` | `@TestOnly` (no production caller exists) | `assertNotFromEval` |
| `override` | `ReserveOverrideController` | acting author holds the Governor's seat, by the call `requiresGovernor` makes; `assertNotFromEval` |
| `retire` | `ReserveRetireController`, `TestHarnessLogic` | the same seat check for the controller arm; `assertNotFromEval` |
| `windowAdvance`, `windowRepay` | `ContractLogic` | `assertNotFromEval` |
| `drain` | the energy pack's `PowerLedger` (absolute module id) | `assertNotFromEval` |
| `payTerms` | `FromMixin(Stock)`, `FromMixin(ConsignmentShelf)`, `PowerLedger`, the potash `ashes` brain | the payer account belongs to an organization, never a person |
| `disburse` | `ContractLogic`, `EmploymentLogic` | — |
| `recordShrinkage` | `FromMixin(Cash)` | — |

`lint:no-authored-faucet` gains `BankingApi.override(`, `BankingApi.windowAdvance(`, `overrideImpl(`,
`windowAdvanceImpl(` and `recordShrinkage` is NOT a faucet (it drains). `AppLogic.setSetting` records the deed for
every `reserve.*` write itself, with the text the Governor's controller writes today; the controller's own call is
deleted, so the PM's `config set reserve.*` is recorded by the same line.

**D8 — Persistence.**
- *Capture before destruct:* `PersistableApi.retire(host)` warms the marshallers (the only await), then takes the
  snapshot and calls `StuffApi.destruct(host)` in one synchronous block, then awaits the queued write. Sign-out and
  the residency sweep call it. The two fire-and-forget backstops are deleted; a persistable host destructed any
  other way while `shouldPersist()` writes a diagnostic naming the caller (loud, never a silent no-op).
- *The latch:* `restoreRecord` and `restoreOrSeed`'s seed branch set `_restored`; a second restore onto the same
  instance throws, as `assertUniqueKey` throws. It needs no clearing: a host that sleeps is a new instance when it
  wakes.
- *Value leaving a kept host:* inside `ContainmentLogic.move`, when the thing is cash and its keeping host changes,
  the GIVING host's record is written first and the RECEIVING host's after it (two queued captures, in that order,
  coalesced per host). A crash between them loses the coin (a shortfall the audit writes off) and never doubles it.
- *`Avatar.restore()`* is deleted; its test builds a fresh instance instead.

**D9 — The boot audit.** It runs once in `AppBootstrap`, after the warm, the pack reconcile and the residency pin
roll, and before the listener opens. Per currency:
1. **Rebuild** balances and supply from the ledger (`rebuildBalance`/`recomputeSupply` under the posting queue);
   the caches are a copy of the record, so this is a repair of a copy, never a write-up. A difference is logged.
2. **Read every term and prove it:** the snapshot scan must visit as many records as the collection counts, every
   coin entry must resolve a currency and a number, no ledger row may lack a currency, and no restore may be in
   flight or have started during the scan. Any failure → post nothing, record `incomplete` with the reason, log it.
3. **Compare.** Supply above reality → one `drain`, `CASH_BRIDGE → ISSUANCE`, category `write-off`, memo
   `boot audit` (the residual tier). Reality above supply → post nothing, log an error, record `surplus`.
4. **Report.** `lastBootAudit(currency)` holds the time, the residual, and the attributed tier since the newest
   `write-off` row (count and sum of `shrinkage` rows) — what `reserve supply` prints.

It depends on three fixes in the same wave: **the till float** becomes a `transfer` from the branch's source account
to the branch's till account (`ensureVenueAccount('till:' + bankPath, …)`, the `corpo:` precedent) and the vault is
stocked from issuance, so vault coin stays out of the identity and stays true; **residency is by `(scope, owner)`**
(`KeyedHosts.find`), not by scope; **a coin's fields are read from its own entry only**, and coin is matched by its
row's class composing `Cash`. Circle-born coin is skipped by capture and by the live count. **The keep set:** every
money collection is `reset: wipe` today, so nothing changes now; the two categories are what the keep rule will
select when money stops being wiped (Deferred seams).

**D10 — The conservation property test** lives at `lib/banking/__tests__/conservation.property.test.ts` (imports
`test-bootstrap`). It builds a small world (two people, a house with a roster, a bank counter with a till, a kept
chest, a shop shelf, a corpse-capable body) and runs seeded sequences of operations from a table. After every
operation it computes value **independently of the audit** — Σ balances by ledger replay + Σ `isCash` over the
live registry outside vaults + Σ cash in non-resident records — and asserts it moved only by that operation's
declared mint or drain. It also asserts cache = replay, supply row = ledger, and no negative account. The table
covers: each settle consumer by cash and by card, deposit, withdraw (with a float), transfer, split, merge, give,
drop, get, sign-out and sign-in, a second restore (must throw), death → corpse → dead relog ×2 → `passage`, escrow
hold/release/revert/expire, wages (banked and in coin), `payTerms` (paid and failed), a loan through default,
the Arrival Note, an Exchange install, destroying coin (the declared drain), go-live on the Coin row, and each
racing pair from the drive as `Promise.all`. ⭐ **Completeness guard:** the test lists `BankingApi`'s statics and
fails when one is in neither the operations table nor an explicit list of reads — a new posting door breaks it
until it is added. The skeleton lands in W0 and each wave adds its rows.

**D11 — Death.** The loadout moves to the corpse BEFORE the body's baseline is saved (step f before step e), with
the destroyed-body check after each await. And a reverting host never spills: `Container.cleanupOnDestruct` treats
a host whose record stands (it persists, or it is reverting to its record) as dormant — its contents are destroyed
with it, and cash among them posts nothing (D4). A person held inside still steps out, as today.

---

## ⭐⭐ Host placement

| new thing | host | what it claims about the host's other composers | share answering yes |
|---|---|---|---|
| `CashMixin` | `platform/thing/Coin` | nothing — one composer | 1 of 1 |
| the accessor seal on `quantity` | the `CashMixin` instance, NOT `Stackable` | nothing: a pile of ore keeps its plain field | — |
| `_restored` latch | `PersistableMixin` | every persistable host may be restored once | all |
| the giving-then-receiving capture | `ContainmentLogic.move` (the primitive), asked of the moved thing | nothing on any host | — |
| `currency` | `CashMixin` | — | all |
| the house-card rule | derived at `authorize` from the account's owner and the presenter's seat — **no field** on `PaymentCredential` | a personal card is untouched | — |
| the shrinkage posting | `CashMixin.onDestruct` | — | all |

No guard re-narrows a host, and no new member answers "no" on most of its hosts. **There is no P2 flag to put to
the owner.** P13's third test: everything here that a person has, an NPC has — the wage in coin, the purse, the
death order and the house-card rule are on `Character`/`Creature` paths and `EmploymentLogic`, never `Avatar`.
P21: the cash concern is a mixin, not members on `Coin`.

---

## Convention conformance

- `props:`/`cast:` — no placement rows added; coin is never a `props:` entry (it would be refused at birth).
- Locations, not rooms; namespace roots — no new class path outside `/lib/banking/` and `/lib/`.
- Module scope declares — `const postings = new SerialQueue()` is value construction.
- Import boundary — `CashMixin` (lib) calls `BankingApi`; no pack imports another pack.
- Module categories — `SerialQueue` is a named value class in `lib/`; no free helper, no new category.
- Verbs on objects — no `XApi.verb(host)`; `getValueMinor()` is the coin's.
- **P3** every money path refuses in words, skips on an empty read, or throws typed; W3–W5 delete nine swallowing
  `catch` blocks (`lint:silent-catch` falls). **P4** both duck types go (`lint:duck-typing` falls). **P5**
  `RentController` and `BankingControllerBase`'s deed move onto the model. **P6** no new persisted field. **P7** the
  audit's one collection scan is at boot by design (D9) — it is the audit, not a roster. **P18** the Coin row's
  `quantity: 1` and `mass` are deleted because the class now refuses them, not because they equal a default.
  **P19** the till account copies `corpo:<key>`'s shape for its reason (a well-known owner key for an account an
  institution holds). **P22** no shim. **P23** the Coin-row rule is per class, not per subtree — a holder of
  `/stuff` cannot author around the birth check. **P24** `recordShrinkage` writes one leg, inside the posting
  queue, callable only by a coin about itself. **P25** no code table gains an entry for a thing a law or a person
  creates (the denominations list loses two). **P27** no outside input.
- Gates this build must pass: `lint:no-authored-faucet`, `lint:gates`, `lint:eval-surface`, `lint:reason-rows`,
  `lint:silent-catch`, `lint:floating-promises`, `lint:duck-typing`, `lint:mixin-names`, `lint:mixin-clusters`,
  `lint:mixin-files`, `lint:field-meta`, `lint:instanceable`, `lint:mass`, `lint:on-create`, `lint:lib-statics`
  (⚠ `Currency` gains two statics and loses five — net down; `SerialQueue` has none), `lint:test-seams`,
  `lint:controller-decisions`, `lint:controller-mutations`, `lint:whole-table` and `lint:record-reads` (the boot
  scan — if either ceiling would rise, do the caller audit CLAUDE.md asks for; do not tag `@internal`),
  `lint:module-scope`, `lint:imports`, `lint:schema`, `lint:drive-scripts`, `lint:wire-content`,
  `lint:test-bootstrap`, `lint:person-keys`.

---

## Waves

Each wave ends at a commit, passes `pnpm test:near` + the touched packs' vitest + the gates named, and is landable
alone. The property test grows every wave.

### W0 — The order of postings (D1, D2) ✅ (`f4d6c00903`)
> ✅ Done 2026-12-13. `SerialQueue` (`run`, `allSettled`) replaced all seven chains; `postWithin` is the
> non-re-entering body (the perpetual and `escrowHoldWithin` hold the section themselves); the floor's `Refusal`
> keeps the old text as its log message, so `/below zero/` tests still match. Beyond the plan:
> `ConnectionApi.clearInboundSequencing` is **deleted** (a queue forgets a settled key, so nothing is left to clear),
> and `ConnectionLogic.inbound.test`'s stub now names a user per socket. The property test's guard lists 19
> uncovered doors (WARN). ⚠ For W1+: `ensureVenueAccountImpl` is still find-then-save OUTSIDE the section (only the
> perpetual's treasury call runs inside); the branch is 182 behind master at W0's end.
- **Goal:** two postings never interleave; two sockets on one account never run commands at once.
- **Files:** new `lib/SerialQueue.ts` + test; `BL` (`postTransaction`, `applyDelta`, `bumpSupply`,
  `reconcilePerpetualImpl`, `escrowHoldImpl`, the floor's `Refusal`); `PL`, `ConnectionLogic.ts`,
  `api/connection.ts`, `backend/Backend.ts:294`, `ChattelLogic.ts`, `DocumentLogic.ts`, `NarrativeLogic.ts`,
  `StreamLogic.ts`; new `lib/banking/__tests__/conservation.property.test.ts` (skeleton: transfer, mint, drain,
  first touch, the completeness guard).
- **Acceptance:** the #209 probe as a unit test — 25 concurrent first-touch mints leave one supply row, one
  account row each, cache = replay; two whole-balance spends from one account: one posts, one refuses
  `insufficient-funds`; two frames from two sockets of one user run in arrival order.
- **Commit:** `build(money-sweep W0): one order for every posting; commands per account`

### W1 — One coin (D5; PG1–PG3 ruled) ✅ (`28a349e5d1`)
> ✅ Done 2026-12-13. `CashMixin` carries currency + a one-value `denomination` + the gated `setQuantity`;
> `setCurrency` stamps the sole entry with the currency (W2 makes it write-once). Coinage and `inexact-cash` are
> gone; a short drain answers `insufficient-coin`. PG2 beyond the plan: desugar and the binder's determiner take a
> decimal or `⊙`-signed count, and `StackableLogic.applyQuantity` reads a cash count as pieces (`piecesFor`);
> `give` and `bank deposit` now honor an amount (they took the whole stack before). Surprises: TipJar reported
> PIECES as minor (fixed — counts value); `lint:mass` learned `CashMixin` derives mass. ⚠ For W3: the property
> test's coin operations run sequentially only (`SEQUENTIAL_UNTIL_W3`) — concurrent splits drive a stack negative,
> exactly D4's split re-check; move them into the racing batches when W3 lands. ⚠ For W8: the transcript's
> `give iffy 50 zorkmids` (recipient first, no `to`) does not bind — `give 50 zorkmids to iffy` does.
- **Goal:** cash is one weighed stack per currency, worth the ledger's unit, shown by value.
- **Files:** new `lib/banking/Cash.ts`; `lib/mixin.ts` (`Mixins.Cash`), `api/mixin.ts` (`isCash`);
  `platform/thing/Coin.ts`; `lib/banking/Currency.ts`, `Coinage.ts`, `Money.ts`, `Bank.ts`, `Charge.ts`,
  `AccountBalance.ts`; `lib/persistence/WarmedIndex.ts`; `BL` (every `isCashLike`/`stackValue` reader, the
  whole-zorkmid refusals in `disburse`/`issueCash`/`withdraw`/`floatTill`); the two rows; the law's `deliberation:`
  lines; `reasons/banking/inexact-cash.yaml` deleted; every test in census B.
- **Acceptance:** a ⊙20.00 purse pays ⊙2.00 exactly and reads ⊙18.00; a fare priced in hundredths is paid exactly;
  ⊙500 in coin moves the encumbrance gauge; `grep -rn "denomination" packages/server/src packages/content` returns
  only `Currency`, `Cash` and the law.
- **Commit:** `build(money-sweep W1): one coin at the ledger's unit, weighed`

### W2 — Only the reserve makes coin (D6, D7) ✅ (`fafccee947`)
> ✅ Done 2026-12-13. `CashMixin.onCreate` refuses a coin born outside `BankingLogic`/`StackableLogic`/
> `PersistableLogic` (`coin-not-issued`); `quantity`/`currency`/`denomination` are closure-held instance accessors
> (the seal) and `birthOnly`; `setCurrency` + a new restore door `setDenomination` are write-once, `assertWithin`-gated
> and row-checked (`CurrencyRecord.coinRow`). Beyond the plan: the fixture seam `_stampForTesting` (instance, guarded
> by `isTestRunner` — `assertTestOnly` loses the spec frame behind the proxy) replaced ~45 raw field writes in tests;
> `asModule` (test-setup) stands in for a door's caller; the deed is written for Tier C writes too (the controller's
> call served both seats); `payTerms` admits `FromMixin(Behaved)` for the ash round (a brain runs as its agent) and
> does NOT check "payer is an organization" — `PowerLedger` bills a person's premises through it. A split that lost
> its source mid-clone returns the source when exactly `n` is left. ⚠ For W3: the property test's new ops
> `disburse`/`windowRepay`/coin-birth/seal/go-live are sequential-only (`windowRepay` until W5 returns the drained sum).
- **Goal:** no row, clone, field write or `eval` makes or resizes coin; every reserve door names its callers.
- **Files:** `lib/banking/Cash.ts` (birth check, the accessor seal, `birthOnly`); `api/security.ts`
  (`assertWithin`); `api/banking.ts` (the gates), `BL` (seat checks, `assertNotFromEval`); `api/stackable.ts` /
  `StackableLogic.ts` (the split re-check); `backend/TestHooks.ts` (`handCharacter` routes coin to `issueCash`);
  `AppLogic.ts` + `BankingControllerBase.ts` (the deed); `packages/server/scripts/check-no-authored-faucet.ts` and
  the instanceable gate's script; a reason row for the birth refusal.
- **Acceptance:** drive 9 and 10 as unit tests — a second Coin row fails `lint:instanceable` and its clone is
  refused; `coin.quantity = 5` throws; `eval BankingApi.mint(…)` is refused; go-live on the Coin row with
  `denomination:` added leaves a live stack's value alone; a PM `config set reserve.*` leaves a deed.
- **Commit:** `build(money-sweep W2): coin is issued, never cloned; the reserve's doors gated`

### W3 — Conversions whole or nothing; the write-off where coin dies (D4) ✅ (`86fde731cf`)
> ✅ Done 2026-12-13. Every conversion prepares a zero receiving stack (moved in blank, then stamped) before it
> posts and raises it after; coin→ledger takes then restores. `CashMixin.setQuantity(0)` is the accounted mark; a
> zero or blank stack is worth and weighs nothing (blank no longer throws on mass). Beyond the plan: a dormant
> host's coin is marked by `keepValueThroughDestruct` (the `keepTitleThroughDestruct` twin) in
> `Container.cleanupOnDestruct`; vault removals go through the till window (`throughTill`); `deposit` takes an
> amount in units off the stack (no split, so a refused deposit leaves one stack) and an amount reads
> *"You deposit ⊙5.00 in coin."*; `insufficient-coin` now speaks the PG4(e) line (facts `amount`, `have`) and
> `applyQuantity` refuses an over-count of carried coin in it (lenient and strict) — off a floor a strict shortfall
> reports value units. ⚠ For W5: withdraw's own refusals are still bare Errors; the property test keeps
> `clone a coin` sequential (a fixture artifact) and `windowRepay` (W5). ⚠ For W8: the wire regex in
> `failure-model.wire.test.ts` step 6 is updated to the new line but not run.
- **Goal:** no conversion can end with the coin and the ledger disagreeing; destroyed coin is on the record.
- **Files:** `BL` (cash settle, `disburseImpl`, `issueCashImpl`, `deposit`, `withdraw`, coin-to-till);
  `lib/banking/Cash.ts` (`onDestruct`); `lib/banking/Transaction.ts` (a `drain` from the bridge);
  `lib/banking/LedgerEntry.ts` (`shrinkage`, `write-off`); `api/banking.ts` (`recordShrinkage`);
  `CL` (`issueNoteImpl`: a `SerialQueue` claim per member, the record saved after the coin is in hand);
  `…/cmd/banking/bank.yaml` (`requires: [Cash]`); reason rows for foreign coin (the transcript's line) and coin
  not in hand.
- **Acceptance:** drive 6 and 14 as unit tests with a forced posting failure at each conversion — value unchanged
  every time; destroying a ⊙3.00 stack posts one ⊙3.00 `shrinkage` drain and a banking burn posts none; a merge
  posts none; two Arrival Notes asked at once issue one.
- **Commit:** `build(money-sweep W3): conversions whole or nothing; destroyed coin posts its write-off`

### W4 — State flips before money (D3) ✅ (`395e0c1871`)
> ✅ Done 2026-12-13. One `contracts` SerialQueue in `CL` (`claimRecord`) carries claim/complete/breach/expiry/
> `writeArrears`/`recordRepayment`; shifts end before they settle (a throw at `clock off` restores the shift);
> `settle … any` picks the leg via `clearingLeg` (the quote's own read); tax legs fold into the sale's posting
> (`Charge.taxAt`; a `deposit` may carry `tax` legs real→real; `remitDemoTax` retired, the law's `deliberation:`
> names `salesTaxLegs`). Beyond the plan: the lost races THROW `Refusal` (the root words the row) — `job-already-
> claimed`, `shift-already-settled`, `sold-just-now`, rows in `reasons/claims/`; the method is `hireOut`
> (`hire` is the persisted field); `LicenseCredential.revoke` added for the claim's release; `_renewalTried` is
> KEPT (the claim covers concurrency, the set keeps "tried and said once a term" — retiring it would nag every
> command); `PlatBook`'s ladder also became `any`; `buyFrom` and `Payable`/`PowerLedger` re-read under the claim
> (a stale pre-claim read otherwise pays twice). A non-`Refusal` from `settle` now propagates from settleSale,
> PricedOffer and the fare (was swallowed into "on the house"). ⚠ For W5: a consigned word with two listings, one
> claimed, still answers `sold-just-now` rather than the other; the property test's `any` sale op runs with no
> tax rate (the racing-pair test sets one). `test:near` complete: 777 files / 7975 tests green; no W3 reds.
- **Goal:** every racing pair ends in one money movement and one worded refusal.
- **Files:** `CL` (complete, claim, breach, expiry, `recordRepaymentImpl` under a per-contract queue);
  `EL` (`settleShiftWageImpl` and its three callers claim the shift first; `payHouseWage` clears arrears before
  paying and restores them on a refusal; `settleSale` uses `settle … any` and folds the tax into the sale's
  posting); `BL` (`settle`'s `any` kind; the tax legs); `lib/retail/Stock.ts`, `ConsignmentShelf.ts`,
  `Hirable.ts`, `cmd/retail/RentController.ts`; `lib/commerce/PricedOffer.ts`; `lib/augmentation/HasLine.ts`
  (license claimed before the sale and released on a refusal; a renewal captured at once);
  `lib/banking/Payable.ts`; `packages/content/tpa/src/lib/FastTravel.ts` (`settleFare`);
  `packages/content/energy/src/idea/PowerLedger.ts:1316-1339`; three reason rows.
- **Acceptance:** drive 2, 3, 4 (the race half) and 7 as `Promise.all` unit tests; a card posting that throws after
  it posted is not followed by a cash charge; one sale is one transaction id carrying its tax leg.
- **Commit:** `build(money-sweep W4): the state flips before the money moves`

### W5 — Authority and the smaller defects (Q2–Q4, #278, #279, #312, #193, #191, #260) ✅ (`519fd8fb53`)
> ✅ Done 2026-12-13 (~1h15). `EmploymentApi.payroll` (new static) bounds `house payroll` to the roster and to the house's
> ARREARS for the worker (owed = arrears; an open shift's accrual is not counted — paying it would double the shift
> end); the house card is refused at `settle`/`clearingLeg` unless the presenter `buysFor` the account's house
> (`houseCardDeclines`), and death unlinks it (`ConditionLogic.releaseHouseLinks`). An unbanked wage is `disburse`d
> into the worker's hands (`WageOptions.coinTo`, clock on/off only); absent, it goes on the arrears book. Q4:
> `windowRepay` returns the drained sum inside one posting section; the remainder goes back on the row
> (`repayWindow`); default drains what the bank holds (`drainWindowOnDefault`); a breached row's whole remainder is
> due at each repayment. Beyond the plan: ⚠ the TPA keeps draw-then-fare and RETURNS the τ on a declined fare
> (`receiveCharge`) — money taken for a ride a later draw refused could not be returned; the ferry refuses by
> telling the row's words and returning `handled` from `applyTraversal`; a bank app's own refusal answers `bankFor`;
> `install(path, confirmed)` answers `PriceMoved` (no reason row — the controller re-asks); `uninstall` and
> `uninstallApp` take full paths. ⚠ For W8: four wire files use `house payroll` to pay a NEW wage
> (economic-bootstrap, hundredth, privacy-holes, db-performance) — now refused unless arrears stand; restage them.
- **Goal:** the four rulings and every remaining row of the worklist.
- **Files:** `EL` (`payHouseWage`: roster and wage-owed checks; the wage in coin through `disburse`; the house
  card dealt and unlinked on death and leaving; the card's derived rule in `authorize`'s caller); `CL`
  (`claimImpl`/`fulfillImpl`/`completeImpl` refuse the issuing house's own people; `issueLoanImpl` advances before
  the record is `open` and voids it on a failure; Q4's drain at default and at a clamped repay); `BL`
  (`windowRepayImpl` returns what it drained; `bankForImpl`'s license check; `quoteSettleImpl` takes its payer);
  `lib/commerce/Menu.ts` (a failed settle serves nothing and refuses); `lib/retail/ConsignmentShelf.ts`
  (`settleTerms` writes arrears on a failure); `lib/retail/Stock.ts` (`bidFor` from the ask WITH the unit in
  stock); `FastTravel.ts` (fare before mana; the board prices for its reader, no ✓ for anyone else);
  `packages/content/transport/src/idea/FerryExit.ts`; `platform/thing/TipJar.ts` +
  `cmd/employment/CollectController.ts`; `HasLine.ts` + `AetherHost.ts` (gated mutators, uninstall by full key,
  the quoted price carried into `install` with a re-prompt when it moved, works re-found on use);
  `cmd/employment/ClockController.ts` (the transcript's coin line); reason rows.
- **Acceptance:** drive 5, 15, 16 and the coin half of 4 as unit tests; a defaulted window loan leaves the window
  lane's outstanding lower by what the bank's account held.
- **Commit:** `build(money-sweep W5): roster, wage, bound; the wage in coin; the smaller defects`

### W6 — Persistence and death (D8, D11) ✅ (`d74c2cd7a5`)
> ✅ Done 2026-12-13 (~1h50). `PersistableApi.retire(host, {key?, unless?})`: warm (the only await), then snapshot the
> host and every record it owns, `markForRevert`, destruct — one block — then the writes; sign-out (the login claim is
> `unless`), the residency sweep, and the warren sleeps that captured-then-destructed (`ColumnWarren`, the Sea/Reach
> stops, `MineWarren`'s held cells). Backstops deleted; a host that persists AND has a key, destructed any other way,
> writes an `error` diagnostic naming its caller. Latch = `Persistable.latchRestore()` (`assertWithin` PL). Beyond the
> plan: a SECOND Api static, `captureValueMove(from, to)` (gated to `ContainmentLogic`), asked when coin **or a thing
> holding coin** changes keeping host; only established hosts are captured; any capture/retire of a host waits for its
> queued value capture; a failed one drops the queue behind it (diagnostic). Dormant (D11) = persists, or reverting
> with a key — a guest still spills. `MineWarren.secure` no longer re-restores (it threw the latch);
> `MarketStalls.giveUp` marks its counter for revert; `PL` imports `Creature` lazily (the new static edge from
> `ContainmentLogic` closed an import cycle). Property test: actors persist; sign-out/in, a second restore, die →
> relog ×2 → return (sequential-only); 60 steps. ⚠ For W8: `Warren.teardown` (HMR, a test's reboot) destructs kept
> members un-retired and now says so (11 lines in the suite); drive 8 needs a body that HOLDS its coin (a purse in a
> hand) — a coin loose on a body is set down, and so is one a corpse with no free hand is handed.
- **Goal:** no save, restore, sign-out, crash or death makes or loses coin without a record.
- **Files:** `api/persistable.ts`, `PL` (`retire`, the latch, capture coalescing); `lib/persistence/Persistable.ts`;
  `lib/character/Avatar.ts` (sign-out through `retire`; `restore()` and the `onDestruct` save deleted);
  `platform/idea/api/ResidencyLogic.ts` (eviction through `retire`); `platform/idea/api/ContainmentLogic.ts`
  (the giving-then-receiving capture); `lib/spatial/Container.ts:903`; `platform/idea/api/ConditionLogic.ts`
  (the order); `platform/__tests__/Avatar.test.ts`.
- **Acceptance:** drive 8, 11, 12 as unit tests over the spine (a give followed by an immediate destruct; a chest
  take, an autosave and a discarded world; die, relog twice, return); a second `restoreOrSeed` on one instance
  throws; every `restoreOrSeed` caller in the Grounding list still passes its own pack test.
- **Commit:** `build(money-sweep W6): capture before destruct, the restore latch, death in order`

### W7 — The boot audit (D9) ✅ (`ff93d60e31`)
> ✅ Done 2026-12-13 (~1h30). `bootAuditImpl` runs per currency inside its posting section: ledger replay →
> repair of the account/supply copies (logged) → `PersistableApi.snapshotCensus()` → proof (scan = the collection's
> own `distinct(_id)` count, every coin entry valued, no unnamed ledger row, `stillQuiet()`: no restore in flight or
> begun and no record snapshotted/deleted since the scan) → compare → one `write-off` drain, or `surplus`/`incomplete`
> posting nothing; a throw is recorded `incomplete` (never bricks the boot). Called in `AppBootstrap` under
> `runAsSystem('boot')` after the spawn sweep, before the roster pass; gated `SystemRootOf('boot')`. Beyond the
> plan: `bootAudit({ dryRun })` (the property test's per-step identity check); the census answers residency by
> `(scope, owner)` as a closure asked in the reader's own tick (so live coin and residency describe one instant);
> coin in a record is an entry whose state carries the `CashMixin` slice (the class's composition as captured),
> valued from that entry's Cash + Stackable fields; coin directly in a `BankMixin` state is vault and not counted;
> `FullReconcileResult.surplus` (so the controller reads, not computes); the till float is a `transfer` to
> `till:<bankPath>` with the coin raised through `payOutCoin`. `Warren.teardown` retires kept members with
> `retire(m, { now: true })` (snapshot + destruct before it returns; marshallers taken as warm) — the FloorplanWarren
> test now retires its warren. Staging: `killWorld()` (SIGKILL, no SIGTERM — `graceMs: 0` sends SIGTERM first, so a
> sweep could start) and `forceSnapshot(scope, owner, state)` (`/auth/test-force-snapshot`). ⚠ For W8: the audit
> fails closed on ANY restore in flight at boot — if drive 13 reads `incomplete`, check what restores after the pin
> roll before loosening anything. Verified: tsc clean (server + wire); `test:near` 844 files / 8636 tests green;
> packs test-fixtures 300, residence 62, energy 188, tpa 76 green; the 16 named gates green. `lint:whole-table` is red from W1 (`api/mql/desugar.ts:128`,
> `Currency.all().find(sign)`) — the fix is a keyed read on `Currency`, which raises `lint:lib-statics` by one
> (needs the caller audit).
- **Goal:** after any restart `reserve supply` balances or says why not.
- **Files:** `BL` (`floatTillImpl`, `liveCoinOf`, `snapshotCoinOf`, `fullReconcileImpl`, `bootAuditImpl`,
  `lastBootAudit`); `api/banking.ts`; `backend/AppBootstrap.ts`; `PL` (a read of records with their residency by
  `(scope, owner)`, and the in-flight restore count); `cmd/banking/reserve/ReserveSupplyController.ts`;
  `backend/TestHooks.ts` + the test routes + `packages/wire/src/harness/world.ts` (the staging tools below).
- **Acceptance:** unit tests for each rule — a shortfall posts one `write-off`; a surplus posts nothing and
  reports; an unreadable record posts nothing and reports; a float no longer reads as a shortfall; one live dorm
  room no longer hides its siblings' coin; circle coin is not counted.
- **Commit:** `build(money-sweep W7): the boot audit — write-offs automatic, write-ups never, fail closed`

### W8 — The drive, the soak file, the stale tests ✅
> ✅ Done 2026-12-14 (~9 h; see the drive record). The drive drove 16/16 (15 in fresh run 7, step 5 on its world
> after the fix below); the walk passed. Defects the drive found, fixed: a ferry rider with nothing crossed free and a
> drink whose settle lost a race was served free (`settleSale` answers null for a refusal too); the withdraw line read
> *"(plus a fee of )"*; a deposit taught *"a purse of coin (⊙0.00) lies … not kept"*; a CMS save of a kind's row
> (coin) answered 500 / 403; a stall's keeper took his own house's bounty (the issuer keyed by ROW, not identity); a
> refused `house payroll` wrote a ⊙0 arrear. The completeness guard stays WARN — 12 doors uncovered (below).
- **Goal:** the exit criterion.
- **Files:** new `packages/wire/tests/money-sweep.dirty.wire.test.ts` (the 16 steps); new
  `packages/wire/tests/money-month.soak.dirty.wire.test.ts`; `hiring.dirty.wire.test.ts` (#215),
  `the-exchange.wire.test.ts` (#229); new `e2e/tests/money-sweep-walk.spec.ts`; the property test's completeness
  guard switched from warn to fail; subsystem-doc edits (banking, persistence, stacks, mortality, credit,
  employment, retail, fasttravel, exchange, lint-family).
- **Acceptance:** the blocking drive green, each checkpoint made to fail once first (B2); the census-A wire files
  green; the walk done; then the ONE full `pnpm test`.
- **Commit:** `build(money-sweep W8): the drive, the soak file, #215 and #229`

---

### W9 — The launch world's money, pulled in at review (owner, 2026-12-15: *"pull them in"*)
- **Why:** soak's master runs (aff2e211bf, fresh worlds) show money failures that predate this branch:
  eternal-city steps 10, 11, 12c, 12d (Dave's Bar: *"You can't cover a keg of ale just now."*, no supply posting on
  the works board; the hand-truck / freight-plate steps `declined`) — the steps the owner waived in !861 with
  *"money stuff waits for the audit"* — and economic-bootstrap 11/14 (the Treasury's advance against the Note at
  `embody confirm`, crates carrying the shop's ask, the first wage discharging the Note, an NPC shop borrowing on the
  float, the rate board, balances read as NaN / 0). Logs: `/tmp/claude-1000/s/067550342656/scratchpad/b3check/`.
- **Goal:** both files green on a fresh world on this branch (or each remaining red shown to be a stale assertion,
  fixed in the test, with the reason).
- The coffee line: the shipped *"The barista pours you a coffee. That's 2 zorkmids."* is kept (owner).

> ⚠ Done in part 2026-12-15 (`140325f8b6`, `522f6774e1`, `6025e226e0`, `68e94c7deb`, `2a860c42f4`). No branch
> regression: both files matched master step for step on run 1. Fixed in code: a wage paid in coin now discharges the
> Arrival Note (Treasury Credit Act 3.1; W5 had skipped it); the `hauls` carter walks (`ctx.goTo`) when no vehicle
> affords `journey` (Market Street Carriers' carter got *unknown verb* on every leg). Fixed in the tests (stale):
> economic-bootstrap's consigning brain path (moved 2026-09-23 — `fireBeat` matched nothing, silently), coin read by
> value off `i`, the rate board's one-clock wording, `shelf consign`, beats fired by path at the NPC's post in working
> hours; eternal-city's dockets read with `job` (a board's `look` never listed them), the bar's money staged by a
> recorded appropriation (a fresh bar has the 50 float, 30 escrowed by 12a), 12c registering the Trade Court on foot
> and riding the free-standing freight console (a booth takes walkers only). ⚠ **Still red, not money:** NPCs who are
> cold do not work — the farm hand spends the day at the baths (economic-bootstrap 2 → 3, 6–12 cascade), and the
> Market Street carter stands shivering at the Trade Court and never covers an order (eternal-city 10, 11). `fends`
> outranks the work; that is cast-in-winter's, reported, not fixed here. eternal-city 12c now buys the keg; `put keg
> in truck` is then declined (both hands on the truck, the keg set down) — not traced; 12d follows it.

### W10 — The alpha's faucets (owner, 2026-12-16; requirements § The alpha's faucets)
- **Goal:** only the four ruled faucets pay. The opening advance becomes per-business DATA, set by name on the
  business's row (none by default), and only Dave's Bar's row carries one, sized to what it needs to operate (its
  supply restock plus a working margin, measured from the bar's own stocking needs). The window (bank credit) and the
  tariff indemnity are switched off at the door — they refuse in words by an existing row, never silently.
- The funding-runs-out rule and the law are NOT this MR (a slate line).

> ✅ Done 2026-12-16 (`b1f7283509`). The global `treasury.openingAdvance` dial is gone: `Business.openingAdvance`
> (whole zorkmids, on the house's own row; none = it opens on nothing) is what `ContractLogic.openingAdvance` lends.
> Dave's Bar names **1700** — one full restock from an empty rail (44 flat bounties at the duty's `reward: 30` = 1320,
> two kegs at 60 L × 2 = 240 → 1560) plus a weekday's wages (26 h × 4 = 104), derived on the row; a content test holds
> it the only row that names one. The window and the indemnity are shut by DATA, not deleted: `reserve.windowOpen`
> (Governor, 0) refuses `bank borrow --for stock` as `shut` before any gate and `windowAdvance` throws if reached;
> `banking.indemnityOpen` (Minister of Finance, 0) makes `indemnify` answer `shut` and pay nothing. Both reuse the
> existing `shut` code (a new code would have raised `lint:reason-rows`' unrowed ceiling) and borrow the nearest
> shipped sentence — **product gaps**, below. eternal-city drops both W9 staged appropriations; economic-bootstrap
> opens the window and gives the general store (a fixture) its float by name, restoring the window after;
> hundredth stages the stall's advance after proving it opens on nothing.
> Drive (fresh world, `w10`): eternal-city **15/19, the same four reds as W9's r1–r4** — and none of them money now:
> step 10's board posts every bounty out of the real advance (no staging) and stops at the cold carter; 12c buys the
> keg on the house card out of the margin and stops at `put keg in truck`, as W9 recorded.
> ⚠ **Not this wave's:** the Treasury Credit Act's 3.2 and S.3 still say every house is lent a scheduled advance —
> the law is the later MR's (owner); `lint:reason-rows`' legacy-wordings arm is red at 569 / 568 from `1f738deb56`
> (the review fix to `get`), not W10; `HouseAccount.test.ts` throws two unhandled rejections (an un-awaited
> `biz.appoint` saving after teardown) that make `test:near` exit 1 — reproduced with W10's source reverted.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| paying exactly in coin | `order`, `buy`, `rent`, `pay`, the TPA console — all shipped | unchanged | the currency record's one piece | the coin row loads when issuance clones it | unchanged |
| `bank deposit` refusals | `bank deposit` (shipped) | the counter (shipped) | reason rows | on use | ⚠ `requires: [Cash]` on the coin arg — a required arg with no default fails closed and silent; the wire step asserts the refusal text, not only a non-ok |
| `house payroll` refusals | shipped | shipped | reason rows; the roster | on use | unchanged |
| the boot audit lines | `reserve supply` (shipped) | the Governor's seat (shipped) | `lastBootAudit` — runtime, set at boot | ⚠ empty until the audit has run; the controller prints nothing for it then, and the drive reads it only after a restart | unchanged |
| the wage in coin | `clock off` (shipped) and the roster tick | shipped | the house's account | on use | unchanged |
| coin birth | no verb | — | `CurrencyRecord.coinRow` | cloned by issuance | — |
| the write-off | no verb | — | the two ledger categories | — | — |

Nothing here needs a boot entry besides the audit's one call in `AppBootstrap`, which is a boot step by its nature.

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| `reserve supply` reads *In balance* after every step and restart | W0–W7 together; proved by drive 13 and the property test |
| every racing pair in steps 2–7 and 14 ends with one money movement | W0 (7), W3 (6, 14), W4 (2, 3, 4), W5 (5) |
| no way a player or author makes coin: row, clone, field, `eval`, save, restore, death | W2 (row, clone, field, eval), W6 (save, restore, death) |
| every refusal is said in words; no money path succeeds silently on a failure | W3, W4, W5 |
| the audit never posts a surplus and never posts on an incomplete read | W7 |

Worklist rows: #209/#272 → W0, W4 · #271 → W6 · #273 → W3 · #270 → W1, W2 · #274 → W2 · #276 → W6 · #277 → W7 ·
#275 → W5 · #278 → W4 (tax), W5 · #279 → W5 · #312 → W1, W5 · #193 → W5 · #191 → W5 · #260 → W5 ·
#215, #229 → W8. Nothing is unmapped.

---

## Test & gate strategy

**Unit** — every wave's acceptance list; the property test (D10) is the durable one.
**Only the drive can prove** — two real sockets on one account; a killed process; the audit at a real boot; the
weight of ⊙500 on a real body; the board as two readers see it.

### The blocking drive — `packages/wire/tests/money-sweep.dirty.wire.test.ts`

Racing steps open two `Session`s for one handle and send both frames without awaiting the first.

| # | step | pace | wave | staging |
|---|---|---|---|---|
| 1 | coffee from the Arrival Note's coin; ⊙1 refused; exact TPA cash fare; ⊙500 weighs | instant, player | W1, W5 | `arrive`; ⊙500 by test-world `issueCash` through `hand` |
| 2 | two `buy` of the last good | instant, player | W4 | a shelf at one unit |
| 3 | two `job complete` on one escrowed job | instant | W4 | a posted, claimed, fulfilled job |
| 4 | `clock off` against the roster tick; no account → coin | instant, player | W4, W5 | `stage` the roster tick for the same instant; a worker with no account |
| 5 | payroll to a non-employee and over the wage; own bounty; a dead holder's card | instant, player | W5 | a house with one worker; the card on a corpse |
| 6 | cash fare with a forced posting failure | instant, player | W3 | `failDatastore(1)` before the fare |
| 7 | 25 businesses take the perpetual's first touch at once | instant | W0 | `stage` 25 houses, fire together |
| 8 | carry ⊙100, die, log in twice dead, `passage` | short, player | W6 | the shipped harm tools |
| 9 | Coin row with a fortune; `clone`; `eval` mint; field write | instant | W2 | a wizard session with an extent |
| 10 | go-live on the Coin row with `denomination:` added | instant | W2 | a CMS save of the row |
| 11 | give ⊙50, sign out at once, sign in | staged | W6 | `close()` straight after the give |
| 12 | ⊙500 from a kept chest, autosave, kill, restart | staged | W6 | `saveBatch`, then **`killWorld()`** |
| 13 | ⭐ restart; audit lines; a doubled snapshot → alarm; unreadable snapshots → nothing posted | staged | W7 | `restartWorld()`; **`forceSnapshot()`** twice |
| 14 | deposit foreign coin and coin not in hand; two withdraws at once | instant | W3 | a test currency's coin (test world only) |
| 15 | a failed supplier-terms payment shows in `house book`; sell-then-buy-back | instant | W5 | a house with an empty account; a line at par 1 |
| 16 | a failed ferry fare; `collect` from the tip jar | instant | W5 | a rider with nothing |

**Staging tools this build owes (W7):**
- **`killWorld()`** in the wire harness — stop the owned world with no shutdown save. `restartWorld({ graceMs: 0 })`
  sends SIGTERM first; confirm whether that already cuts the save short, and add the SIGKILL form only if it does
  not.
- **`forceSnapshot(scope, owner, state)`** — a test route beside `/auth/test-save` that writes a `holder_snapshots`
  record as given: a copy of a real one under a second non-resident key (the doubled snapshot) and a malformed
  one (the unreadable read). Test worlds only.
- A second currency for step 14 through `Currency._registerForTesting` reached from a test route, or — if that
  seam cannot be reached across the socket — step 14's foreign-coin half stays a unit test and the drive says so.

### The soak drive — `packages/wire/tests/money-month.soak.dirty.wire.test.ts`
`span`. A month of the launch world with a nightly `restartWorld()`; after each, `reserve supply` reads *In
balance*, the residual is near zero and no surplus is reported. Its staged twin is drive 13. The soak lane runs it
after merge; it does not block.

`pnpm test` runs once at code-complete (W8) and once at `/finalize`. Between: `test:near`, the touched packs'
vitest, the gates above.

---

## Risks & opens

- ⚠ **Per-account command order has a cost the owner should price.** A command that is waiting on a prompt holds
  the account's lane, so a second tab on the same account waits until the prompt is answered (the reply itself
  rides the other lane). Today that only blocks its own socket.
- ✅ **"Adding a piece is a list change"** — the owner kept the one-value `denomination` on the coin (D5), so a
  second piece is a list entry plus the recorded change-making design, gated by `soleDenomination`'s throw.
- **The capture on every cash move** (D8) writes up to two host records per coin handover. Coalescing bounds a
  burst; the soak bench is where a regression would show. If it does, the fallback is capturing only the giving
  host.
- **The boot ledger scan** (D9 step 1) reads the whole ledger. Fine while the ledger wipes nightly; when money is
  kept it needs a checkpoint row. Logged as a seam.
- **`SerialQueue` sections must not nest.** D3's rule (the section ends before money moves) is what prevents a
  deadlock; a reviewer should check every new `run(` for an `await` of another queue inside it.
- **The accessor seal on a mixin instance** (D6) is the least conventional piece. If `defineProperty` on the
  instance fights the Hydrator or capture, stop and re-plan in place — do not fall back to a hook on `Stackable`
  (that puts a quiet "no" on every stack, P2).
- **`assertWithin` checks the stack, not the immediate caller.** That is the mistake-level boundary the
  requirements chose (a hostile wizard is a non-goal).
- **Coin crossing the sandbox door** (slate § D) is not closed here: circle coin is kept out of the audit and the
  record, but a coin carried out through the wardrobe door would read as a surplus. The audit alarms on it.
- **Siblings:** `build/floor` and `build/alpha-places` edit `EL`; `build/one-clock` edits `CL`. Merge master before
  W4 and W5.
- Stop and ask, do not guess: any product gap above; any gate ceiling that would rise in game code; any
  `restoreOrSeed` caller that turns out to restore twice by design.

## Deferred seams

- **Shrinkage in the reset keep set** — the two categories are the selector; the rule lands when money stops
  being wiped → money-integrity-slate § *The reset will eat the audit trail* (kept).
- **The sandbox cash crossing** → money-integrity-slate § D (kept).
- **Implant shows the line** → aether-devices, a slate line (the requirements' deferral).
- **The currency record as rows; more pieces; change-making** → currency-slate.
- **A ledger checkpoint for the boot scan** → money-integrity-slate, a new line at the sweep.
- **Returning a till's float to the branch** → banking.md § Deferred seams.

## Critical files

Read first, in this order: `docs/requirements/money-sweep-requirements.md` ·
`docs/slates/tech-debt/money-integrity-slate.md` (§ the write-off doctrine, § the surplus side) ·
`platform/idea/api/BankingLogic.ts` (2434-2670 the chokepoint; 459-560 and 2145-2360 coin and the audit;
1487-1700 settle; 3101-3240 deposit and withdraw) · `platform/thing/Coin.ts` · `lib/banking/Currency.ts` ·
`lib/stuff/Stackable.ts` · `platform/idea/api/StackableLogic.ts` · `platform/idea/api/PersistableLogic.ts`
(1270-1300, 1425-1470, 1593-) · `lib/persistence/Persistable.ts` · `lib/spatial/Container.ts` (880-920) ·
`platform/idea/api/ConditionLogic.ts` (690-740, 1050-1066, 1205-1310) · `platform/idea/api/ContractLogic.ts`
(453-530, 717-760, 833-960, 1362-1600, 1892-1990) · `platform/idea/api/EmploymentLogic.ts` (1730-1930, 2390-2410,
2690-2760, 4040-4100) · `platform/idea/api/ConnectionLogic.ts` · `api/banking.ts` · `api/security.ts` (565-600,
730-760) · `lib/retail/Stock.ts`, `ConsignmentShelf.ts` · `packages/content/tpa/src/lib/FastTravel.ts`
(1160-1400) · `packages/server/scripts/check-no-authored-faucet.ts` · `packages/wire/src/harness/world.ts`.

## Drive record

**Blocking drive — `money-sweep.dirty.wire.test.ts`: 16/16 driven, 16 green.** Fresh run 7 (reset:db, own world on
2033, 46 min): 15/16 green — step 5 failed (a stall's keeper was paid his own house's bounty: a defect, fixed in
`fcf3bea50a`) and passed on run 7's world after the fix (runs 13–15). Halves not drivable over the wire, held by unit
tests and said in the file's header: step 5's dead holder's house card (no scaffold seat deals a card a looter can
find — `house-authority.test.ts`), step 9's authored Coin row (`lint:instanceable` + `coin-issued.test.ts`), step 14's
foreign coin (no second currency reachable from the wire). Step 6's "no τ drawn" is read through the purse and cash
in existence only (no player verb reads the gate's charge).

Runs (wall time): 1 fresh 37 min · 2–3, 5–6, 8–15 iterations on a kept world (5–25 min each) · 4 fresh 45 min ·
7 fresh 46 min. Step 13 alone is ~16 min (four restarts).

**Defects found and fixed** (each re-driven): `f1d440a8c2` the ferry's free crossing + the race-lost free drink +
the empty fee fact · `374564485a`/`0e44b82bc5` the blank receiving stack's keeping lesson · `731de35c12`/`d142233135`
CMS writes to a kind's row (many live instances → 500; none → 403) · `03d7d0b7af` the ⊙0 arrear · `fcf3bea50a` the
house's bounty keyed by identity.

**B2 — every checkpoint made to fail once** (`MS_B2=1`: each step's key line asks for a sentence nobody says, the
closing balance asks for the alarm; numeric checks ask for the wrong figure): run `b2` (steps 2, 3, 6, 8, 9, 16 red at
their own checkpoint; 10's red left the row edited and broke issuance after it — the restore is a `finally` now) and
run `b2b` on a fresh world (1, 4, 5, 10, 11, 12, 13, 14, 15 red at their own checkpoint). Step 7's B2 run timed out on
`stall rent` before its checkpoint (25 concurrent first touches on a dirty world: `no dispatch-response within
30 s`) — **B2 15/16**.

**Walk — `e2e/tests/money-sweep-walk.spec.ts`: 1/1 passed** (25 s, dev stack on 2010/5173): a coffee in coin, the
purse by value (⊙20.00 → ⊙18.00), a wage in coin at `clock off`, `reserve supply` *In balance.*

**Soak — `money-month.soak.dirty.wire.test.ts`**: written, typechecks, not run (the soak lane runs it).

**Census-A wire files** (run on fresh worlds, `census1` and `census2`; failures read): green — failure-model 10/10,
work 10/10, avatar-family 6/6, first-hour 19/19, energy 6/6. Fixed in W8 and re-run — the-exchange 9/9 green (#229: legs at the
ledger's unit — the cut is ⊙1 + 15% of ⊙10 = ⊙2.50, it floored to ⊙2 before hundredths), hiring (#215: 11/19, its
other reds below), db-performance (the withdraw refusal is a row now), the four payroll files restaged (stand the
arrear with the harness's `owe`). Red and NOT money-sweep's, by their first failing line: hiring / privacy-holes /
economic-bootstrap (3/14 after its `owe` restaging; step 3 on) `house appoint <name> … → no-target`; harbors (the charter line has said *"2 zorkmids a day"* since `aa0c31677d`,
the file expects *"2 a day"*); eternal-city 10–12 (Dave's Bar's account is short of the supply bounties —
*"you can't fund that reward"*; not traced); potash, power-utility 9–22, storage-and-ice, tracts 6, metal-chain 1
(the acting body reads *"Your hand passes through it"* / *"I don't understand 'buy'"* — a shade, on a world the
earlier files had advanced by days); db-performance 2b (standing presence reads "?"). hundredth was skipped in
`census2`.

**W9 — the launch world's money (fresh worlds, `reset:db` before each, own world on 2033).** eternal-city
**15/19** (master aff2e211bf: 15/19; this branch before W9: 15/19 — the same four): 10, 11 red on the carter (he
walks now, but stands shivering at the Trade Court and never covers an order), 12c red at `put keg in truck` after
the keg is bought, 12d follows. economic-bootstrap (master 3/14; this branch before W9: 3/14, the same steps): after
the fixes, steps 1, 4a, 4b, 5, 7a green — 5 of the first 10 driven (run 2, stopped at step 9); step 2 red on the farm
hand at the baths (run 3, the beat fired by path never found her at the yard), and 3, 6, 7b–12 cascade from it. No
step green on master is red here. Runs: 1 (both files, 14 + 12 min), 2 (24 + 18 min, stopped), 3 (14 + 6 min,
stopped), 4 (eternal-city, 22 min); probes on a kept world in between.

**Completeness guard** (`conservation.property.test.ts`): stays WARN — uncovered doors: advance, appropriate,
escheat, escrowClose, escrowRelease, escrowRevert, indemnify, issueCard, payDraw, payWage, reclaim, recordShrinkage.

## Master ledger

- master `d5866a63c9..e33b50b3ac` (!857 the floor, 182 commits, 652 files): money files touched — `EmploymentLogic`
  only (+85, hiring/authority; no settle or wage path). Renamed/removed names (InfluenceApi, ConvictionApi,
  FloorRegister, participation→consumer, forum collections) — none referenced by this branch's diff. Typecheck clean
  after the merge. · drive/walk: not yet run · suite: at /finalize · cost: 0. `reset:db` owed before W8's first drive.

## Time to merge (updated 2026-12-13, W3 done)

| remaining step | est. | basis |
|---|---|---|
| W4–W7 (four waves, sequential agents) | ~5–6 h | W0 1h15, W1 ~2h, W2 ~2h, W3 ~1h45 (box contention: one tsc at a time, a sibling's tsc ahead twice) |
| W8 drive + soak file + walk | ~2 h | the table in /build (drive and walk most of an hour each) |
| lint:family at code-complete | 10 min | /build table |
→ ≈ 10–11 h to code-complete and the MR; the full suite waits for /finalize. Risk: W6 (persistence) and W4 (many
  racing sites) are the largest waves.
