# The alpha's money — implementation plan

Executes [alpha-money-requirements](../requirements/alpha-money-requirements.md) (AGREED 2026-12-31). **Kind:** feature ·
**Leads from:** kernel (first consumer: Dave's Bar). Ground gets **coffers** — one account per piece of ground, kept at a new
**Land Bank**, that every house on that ground pays from and into — and every rule that made money by itself is deleted: the
perpetual, the staged float, the Arrival Note, the opening advance. A newcomer is paid 50 once per account from the Compact's
coffers; the estate's clocks are switched off; `reserve` proves the total. **Two stages:** Stage A is kernel only
(`packages/server/src/**`) and can be built before build-1's pack move lands; Stage B is everything under `packages/content`,
the pack readers and the lints that walk packs, and waits for it.

Code was read on `origin/master` at `7cc9f93113` (2027-01-01). Line numbers are that commit's.

---

## ⛔ Product gaps, for the owner

The requirements' surface does not settle these. **None is decided below.** Where a wave needs an answer, the wave says which
gap blocks it; the engineering under each gap is built so that either answer is rows or one line.

1. **The second member's yes has no command.** The sheet has *"Asked. Somebody else on the committee has to say yes."* and
   nothing for the other member: how they see what is waiting, how they say yes, whether they can say no, how long an ask
   stands, whether the asker can withdraw it, and what each of them reads when it is settled. *(Blocks W5's verb half.)*
2. **Who "the holder" is on ground a group holds.** A group has no head in code (committee-slate § 9: the chair is DECIDED,
   not built). Is it any member, each needing another's yes, until a chair exists?
3. **Moving coffers to a corporation's bank and back (drive step 12) has no command**, and no line for what the holder reads.
4. **`coffers` means "this ground". The Compact's coffers belong to no place anybody can stand in.** How are they named —
   and how does drive step 9's holder empty them, and step 1's put 5,000 into them?
5. **Are the Compact's coffers the treasury's account, or coffers of the Compact's ground beside an empty treasury?** The
   three-sum rule lists no treasury, so the plan assumes the second. Then: which seat holds them (today `/compact`'s title is
   the platform pack's maintainers, the Prime Minister's organization), and does `treasury appropriate` keep anything to spend?
6. **`reserve override <amount> "<why>"` is written with no `to <who>`; the shipped verb requires one.** Does new money land
   in the Governor's own account (then `coffers put`), or may it name coffers?
7. **Market Street is not under the lounge in the tree and has a different holder** (`/world/eternal-city`, the Prime
   Minister's organization; the lounge is the lounge team's group). The same is true of the travel network (`/system/tpa`, its
   own group) paying from the Compact's. How does ground come to pay from coffers that are not above it, and whose yes does
   that take? *(W2 builds a citation that needs both ends to say so; the author's surface for it is this gap.)*
8. **Does titled ground have its own empty coffers unless it says otherwise, or none unless it says so?** The requirements
   say both *"New ground starts with its coffers there"* and *"ground with none of its own"*.
9. **The bar's people buy their supper with their wages** (`lib/npc/Patron.ts`, food and drink). With no money of their own
   they can buy nothing. Do they eat on the house, out and straight back, or go without?
10. **A tip, a `pay` or coin handed to somebody who is not a player.** The three-sum rule leaves no place for it. Does it
    land in the coffers of the ground that person works on?
11. **Money that is none of the three today:** a bank branch's till float (taken from the branch's house account when a
    withdrawal outruns the till), a corporation's share of a bank fee, coin lying on a floor or in a till. A fourth line in
    `reserve`, or counted under coffers?
12. **Lines nobody wrote.** The newcomer's line when the 50 arrives, and when owed money is paid later · `coffers put` and
    its refusals · `coffers pay` to somebody with no bank account · `coffers take` with no reason, or by a non-holder · what
    `reserve` prints for the three sums, and the loud form · the two refusals of step 13 (*"names the law"*, *"names the banks
    that would have them"*) · what `house draw`, `house book`, `house pnl` and `house payroll` say at the bar now · what a
    hand who already holds the job reads at `clock on` when the coffers cannot cover the shift, and when a shift is ended
    because they emptied · what a seat reads when it tries to pay a person from coffers.
13. **Step 13's first half has no door.** `treasury appropriate` spends only the treasury. What does the Minister of Finance
    type to be refused?
14. **May an agent's token take from coffers?** The coordinator's rule is *a person, never a script*. The plan refuses a
    token at `take`, `pay` and the move, as a view may (`agents:`); say if that is wrong.
15. **Setting names and who may change them:** the switch that turns the estate's clocks off, and the 50 in the Schedule.
16. **The house's opening orders** (`openingOrders` on the Business row) were posted *"right after the Treasury lends the
    advance"*. With no advance, are they still posted at the first stand-up, out of the coffers?
17. **Sales tax on a sale inside one set of coffers** (Dave buying from the grocer). Step 2 needs the bar to hold 1,000
    afterwards, so the plan charges none; the book then shows no tax line for it. Confirm.

## Not verified

- Whether the world clock advances across a restart (matters to a shift's hold, D9). The plan ends a shift at
  `min(now, heldThrough)` so it is safe either way.
- `TipController` (`:102–148`) and `ContractLogic.ts:1471–1487` (a gig's payee with no account) were located, not read end
  to end; W4 owes the read.
- What narrative beats a returned ledger line produces (`LedgerEntry.ts:~420–446` emits `give`/`exchange`).
- `PowerLedger.ts` (six `operatingAccountOf` sites, one `drain`) was located only.
- `Locality.ts:426` (a locality's own treasury) and `AddressApi.localityOwnTreasuryAccountId` were not opened.
- How the `do` interpreter's later steps are rooted: `ScriptLogic.ts:620` calls `executeCommand` unforced; whether a
  resumed coroutine step carries the played mark was inferred from `captureContinuation`, not run.
- Build-2's plan was read on the local branch `reqs/input-and-ownership`; no build branch exists yet.
- The Minister of Finance / Comptroller office rows: the Offices Act schedule was listed, the `office` rows not opened.

---

## Grounding

**The ledger.** `platform/idea/api/BankingLogic.ts` (4,396 lines). `postTransaction` (`:3119`) → `postWithin` (`:3163`) is the
only writer of a `LedgerEntry` or a balance; it runs in `postings`, a `SerialQueue` keyed by currency (`:3146`). The floor is
**per posting, per account, net** (`:3213–3236`): a posting that takes 5 and returns 5 to one account passes at a balance
of 0. `BankTransaction.assertConserving` (`lib/banking/Transaction.ts:~52`) refuses a leg whose `from === to`. A row records
`actor` (`actingActorKey()` → `ExecutionContextApi.getActor()`'s identity path, else `"system"`), `actId`, `causeId`,
`fromParty`/`toParty` (`partyOf(account)` — the account's owner). Supply moves only on `mint`/`drain`.

**An account** is `AccountBalance` (`lib/banking/AccountBalance.ts`): `owner` (a string), `bank` (an institution key),
`isPrimary`, `balance`, `currency`. Owner keys already carry prefixes for accounts an institution holds for itself:
`corpo:<key>` (`:815`), `till:<bankPath>` (`:860`), `contract:<id>` (`:2243`). `ensureVenueAccountImpl` (`:467`) opens one for
a path; `isRealCustodian` (`:452`) admits the Central Bank, the default custodian and any institution with a live branch.

**The one seam for a house's account** is `EmploymentApi.operatingAccountOf(business)` →
`operatingAccountOfImpl` (`EmploymentLogic.ts:2344`): `ensureVenueAccount(business.getAccountPath(), banksAt, …)`, throws with
no `banksAt`, then asks `ContractApi.openingAdvance` on a history-less account (`:2377`).

**Title.** `lib/parcel/ParcelRecord.ts` already carries a premises' citations, each read by a longest-prefix-then-parent
walk on `ParcelApi`: `reach`, `feeder`/`powerBand`/`powerSource`/`powerPayer` (`powerOf`, `api/parcel.ts:186`),
`waterSource` (`waterOf`, `:196`), `wasteSink` (`wasteOf`, `:208`), `amenities` (`amenityOf`, `:223`); writers
`citeReach`/`citeFeeder`/`citeWaterSource` (`:344–405`). Ownership is `ParcelOwner` — `group` · `office` · `organization` ·
`player`. **Who is on the committee of a path** ships: `CompactApi.committeeOf` / `isCommitteeMember` /
`committeeMembersOf` (`api/compact.ts:480–500`; `CompactLogic.ts:646–740`): a group's members (players only), or an
organization's chart plus whoever holds its appointing authority. A group has **no head**.

**Where the launch houses stand.** `/world/lounge` — holder the group `/world/lounge/groups/lounge`
(`panterasbox-lounge/pack.yaml`); its Business `/world/lounge/idea/business` authors `banksAt: goodkin` and
`openingAdvance: 170`. `/world/eternal-city` (Market Street: four shops, Goodkin's branch, the carrier) — holder the pack's
maintainers, `/compact/executive/organization/prime-minister` (`eternal-city/pack.yaml`). `/system/tpa` — the group
`/system/tpa/groups/tpa`. `/compact` and `/platform` — the platform pack's maintainers.

**Who is acting — what today's code can tell.** `api/execution-context.ts`:

| read | answers | tells apart |
|---|---|---|
| `getActor()` (`:976`) | the person or object whose authority is used; an NPC's forced command is the NPC | nothing about *how* |
| `getActingAuthor()` (`:857`) | the giver, **null for any forced chain** | a brain's verb, a dialogue effect, an auto-sense (`forceCommand`, `CommandGiver.ts:1005`) from an unforced command |
| `actingSystem()` (`:985`) | `'boot'`, the scheduler's systems | engine work from anybody |
| `getActingAgent()` (`:1088`) | the access token's mark | an agent's connection from a browser |
| `runAsSelf(fn, { act: true })` (`:1178`) | plants `metadata.actor = self` and a fresh `actId` | a brain's turn is an act of its own; the frame does not say *brain* |
| the played mark (`markRootPlayed`, `:1022`) | the **root** came from a player's connection | it is on the root and rides every continuation |

**So:** a brain's forced verb is distinguishable from a person typing (`forced`, and the actor is not an Avatar). **A
player's own script is not:** `ScriptLogic.ts:620` runs each step through `actor.executeCommand(text)`, unforced, under a
root the typed `do` marked as played. And the wallet carries no memory of how its active account was chosen: after
`wallet use house` (`WalletUseController.ts:useHouse`, `:~105–140`) the house's account is simply the credential's active
account, and `settle`, `pay` and `bank transfer` debit it like the carrier's own. That is the demo's finding, verified.

**The faucets, the readers and the clocks** are the three censuses below.

---

## Census 1 — everything that mints, advances, tops up or freezes

| # | what | where (master) | becomes |
|---|---|---|---|
| 1 | **the perpetual** and the staged float — `mint`, ISSUANCE → treasury | `BankingLogic.ts:948` (`reconcilePerpetualImpl`, leg `:968`); called at `:1153` (`appropriateImpl`), `:1401` (`reclaimImpl`), `:1468` (`reserveDashboardImpl`), `ContractLogic.ts:2485`, `:2885`; `api/banking.ts:327`; dials `AppSettings.ts:389`, `:399`; `settings/economy/reserve.yaml:23`, `:34` | **deleted**, every call and both dials (W6 code, W9 settings) |
| 2 | **the Arrival Note** — `disburse`, treasury → coin in hand | `ContractLogic.ts:2855`/`:2872` (`issueNoteImpl`/`Within`, leg `:2907`), queue `arrivalNotes`; called at `EmbodyController.ts:774`, `TestHooks.ts:1234`; discharge `onWageLandedImpl` (`ContractLogic.ts:~2945`, called `EmploymentLogic.ts:2577`); recovery `recoverNote` (`PlayerLogic.ts:~552`); dials `treasury.arrivalPrincipal`, `treasury.noteDischargeGameDays` | **deleted**; replaced by the arrival payment from the Compact's coffers (W7) |
| 3 | **the opening advance** — `advance`, treasury → a house | `ContractLogic.ts:2464` (leg `:2511`); asked at `EmploymentLogic.ts:2377`; module sets `hasLedgerRows`/`advanceOwed` (`:2323`, `:2334`); `Business.ts:381–400` (`openingAdvance`, `openingAsked`); row `panterasbox-lounge/…/idea/business.yaml:394`; `postOpeningOrdersImpl` hangs on it | **deleted** (W6; the row and law in W9). Opening orders: gap 16 |
| 4 | the window — `mint` to a lending bank, and its `drain` | `BankingLogic.ts:995` (`:1010`), `:1026` (`:1039`); `ContractLogic.ts:2416`, `:2427` | **stays, shut** (`reserve.windowOpen` 0 throws at `:1004`). Not touched |
| 5 | **the Governor's override** — `mint` into a named account | `BankingLogic.ts:1058` (`:1072`); `ReserveOverrideController.ts:53` | **stays: the one door.** Seat checked in the logic (`assertGovernorSeat`, `:168`) |
| 6 | the Governor's retirement — `drain` | `BankingLogic.ts:1091` (`:1113`) | stays |
| 7 | test mints | `BankingLogic.ts:2578` (`issueCashImpl`, `:2590`), `:3569` (`mint`, `:3579`) — `@TestOnly` | stay; the only way a unit test funds anything after W6 |
| 8 | drains on their own | `:3594` (`recordShrinkage`, destroyed coin), `:2945` (boot audit write-off), `:3617` (`drain`, the energy pack's intertie, `PowerLedger.ts:1593`) | stay; each makes the total **smaller** and is a line |
| 9 | a wage short of funds draws a working-capital loan | `EmploymentLogic.ts:2538–2560` (`ContractApi.issueLoan` rung 2) | unreachable for a house on coffers (no bank of its own); kept for a company |
| 10 | a worker who is not a player is opened an account at the payer's bank | `EmploymentLogic.ts:2650` (`ensurePayableWorker`) | that arm **deleted**: nobody but a player or a house has an account (D6) |
| 11 | an NPC born holding a card is opened an account | `lib/npc/Patron.ts:273` (`takeUpCards`) | gap 9 |
| 12 | a gig's payee or a board's holder with no account is opened one | `ContractLogic.ts:399`, `:1487` | through the payee rule (D6) |
| 13 | a branch's till is floated from its own account | `BankingLogic.ts:837` (`floatTillImpl`) | stays; passes the gate as the engine's (D5); how `reserve` counts it is gap 11 |
| 14 | an appropriation | `BankingLogic.ts:1128` | stays. Its `reconcilePerpetual` call goes; a Land Bank source is refused by the gate |
| 15 | **the freeze** | `BankingLogic.ts:2335` (`frozenReasonOf`), asked at `:1866`, `:2046`, `:2386`, `:4018`, `:4114` | reads `estateStateOf`, which answers `active` while the clocks are off (D10) |
| 16 | **the escheat** | `PlayerLogic.ts:~487` (`touchEstate` → `escheat`, `:~540`); touched from `BankingLogic.ts:2098` (`touchEstateOfAccount`) and `EmploymentLogic.ts:~1632` | never reached while the clocks are off: `touchEstate` returns on `state !== 'escheated'` |
| 17 | a house closes when every keeper is 30 days gone | `EmploymentLogic.ts:1600` (`closedSignImpl`, clock at `:1620`) | **untouched** — this is the counting the requirements say not to disturb. It reads `absentForDays`, never `estateStateOf` |
| 18 | a seat vacated after 14 days | `PlayerLogic.ts:~512` (`employment.absenceVacatesAfterDays`) | untouched |
| 19 | the member count | `PlayerLogic.ts:388` (`activeMemberCount`, reads `estate.dormantAfterDays` at `:392`) | left to build-2 (it counts accounts there). Its only money reader, #1, is gone |
| 20 | payroll arrears — work done and owed | `Business.addPayrollArrear`, `EmploymentLogic.ts:2436`, `:2615` | cannot arise for a house on coffers (D9); kept for a company |

`lint:no-authored-faucet` (`scripts/check-no-authored-faucet.ts`) allowlists `reconcilePerpetualImpl` and `windowAdvanceImpl`
today. W9 removes the first and adds the four retired keys and `openingAdvance:` to what it counts.

## Census 2 — every reader of a house's account, and how it finds coffers

**One rule (D2):** `operatingAccountOf(business)` answers the business's own account when its row authors `banksAt` (a
company, as shipped), and otherwise **the coffers of the ground its path lies on** — `ParcelApi.coffersOf(business
path)`: the covering parcel, then each `parentParcel`, first row that states coffers; a row that cites another ground's is
followed once (D3). Nothing above that has any → `Refusal('no-coffers')`, and a house there hires nobody and sells on
nothing (fails closed, as a premises with no water source does). Every reader below already goes through the seam, so each
changes by **not changing**.

| reader | where | note |
|---|---|---|
| wages at shift end; `house payroll` | `EmploymentLogic.ts:2430` (`payHouseWageImpl`), `:2492` | D7, D9 |
| piecework | `:2797` | as wages |
| the house card dealt to a hand | `:1390`, `:1418` | the card links the coffers; the gate is what bounds it (D5) |
| the roster's stand-up warm | `:3112` | |
| tips' house split; the tab settle | `:5228`, `:5257` | |
| a sale at any priced counter | `lib/commerce/PricedOffer.ts:354`, `:406` | payee = coffers; tax leg → the Compact's coffers (D8) |
| the shop buying from a seller | `lib/retail/Stock.ts:1136` (`payTerms`) | a seat's duty: stock |
| consignment: commission and payout | `lib/retail/ConsignmentShelf.ts:691`, `:642` | |
| the keeper's restock orders | `lib/behavior/restocks.ts:492`, `:633`; pack `trade-shopkeeping/src/behavior/stocks.ts:159` | escrow held from coffers: *held for a posted job* |
| a gig posted as the house | `ContractLogic.ts:1029` | |
| a board's fee payee | `ContractLogic.ts:393` | |
| a contract party that is a business | `ContractLogic.ts:2016` | |
| loans between houses | `ContractLogic.ts:2315–2316` | lending is shut; a house on coffers has no bank to lend |
| `house draw` | `HouseDrawController.ts:48` | a company's. At a house on coffers: gap 12 |
| `house book` · `pnl` · `payroll` | `HouseBookController.ts:72`, `HousePnlController.ts:20`, `HousePayrollController.ts:52` — these read `primaryAccountIdOf(house.getAccountPath())`, **not** the seam | answer *no account* for a house on coffers today; wording gap 12 |
| `wallet use house` | `WalletUseController.ts:117` | links the coffers; bounded by the gate |
| an appropriation's payee | `BankingLogic.ts:1165` | |
| a bank branch's own account | `BankingLogic.ts:783` (`resolveBranchAccountImpl`, by `getAccountPath()`) | W3 routes it through the seam |
| a locality's treasury | `platform/idea/Locality.ts:426` | not opened |
| what a ruined good costs its house | `ConditionLogic.ts:651` (`primaryAccountIdOf`) | W3 routes it through the seam |
| an estate's house | `PlayerLogic.ts:584` | clocks off; a house on coffers has nothing of its keeper's to pass |
| **packs:** the power utility | `energy/src/idea/PowerLedger.ts:1266`, `:1292`, `:1409`, `:1490`, `:1561`, `:1878` | Stage B: read, drive-touched |
| the travel network | `tpa/src/lib/FastTravel.ts:1383`, `:1404`, `:1494` | Stage B |
| the Exchange | `exchange/src/idea/Exchange.ts:92`, `:134`; `:108` (`ensureCorpoTreasury`) | Stage B; gap 11 |
| the land book | `residence/src/idea/PlatBook.ts:343` | no lots in the alpha's places |
| the assay office | `trade-mining/src/lib/Assaying.ts:270` | none in the alpha's places |
| the test market | `test-fixtures/src/city/market/thing/MarketStalls.ts:255`, `:309` | keeps `banksAt`; funded by test mints |

**The distributor chain** is rows on this seam: the bar's keeper posts a supply bounty (escrow from the lounge's coffers);
a Market Street shop's sale lands in the shop's account, which is the same coffers once its claim cites them; the
carrier's carter is paid from the same. Inside one set of coffers every one of those is a returned line (D7).

## Census 3 — every path that takes money out of coffers

All pass `clearCoffers` (D5) because it is the only way to obtain what `postWithin` now requires.

| path | door | right it declares |
|---|---|---|
| `coffers take` · `coffers pay` · moving coffers between banks | `coffersTake`/`coffersPay`/`coffersMove` (new) | `holder` |
| a player's wage at shift end (from the shift's hold) | `escrowMoveImpl` `escrow-release` | `engine: shift-end` |
| holding a shift's wage; extending it | `escrowHoldWithin` | `engine: shift-hold` |
| a wage or payment to somebody who is not a player | `payWageImpl`, `payTermsImpl`, `settleLegs` | returned: takes nothing out (net 0), recorded as `engine: returned` |
| stock bought over a counter by a purchasing seat's card | `settleLegs` | `seat: stock` |
| a restock order's escrow; a gig posted as the house | `escrowHoldWithin` | `seat: stock` |
| the shop buying a good from its seller; a consignor's payout | `payTermsImpl` | `seat: stock` |
| sales tax on a sale the coffers received | `salesTaxLegs` | `engine: sales-tax` |
| a bank fee's legs; a till float | `feeLegsImpl`, `floatTillImpl` | `engine: bank` |
| a power bill; the intertie's drain | `payTermsImpl` (`utility`), `drain` | `engine: utility` |
| the newcomer's 50; money owed and paid later | `disburseImpl` | `engine: arrival` |
| damages a house pays | `indemnifyImpl` | `engine: damages` |
| a parcel retired with coffers in it | `coffersMove` | `engine: title` |
| **everything else** — `bank transfer`, `bank withdraw`, `pay <person>`, `tip`, `house draw`, an appropriation, a loan, an escheat | `transfer`, `withdraw`, `settleLegs`, `payDrawImpl`, `appropriateImpl`, `advanceImpl`, `escheatImpl` | **none → refused** |

---

## ⭐⭐ New substrate

| # | thing | ledger |
|---|---|---|
| 1 | `ParcelRecord.coffers` + `ParcelApi.coffersOf` / `citeCoffers` | **reuses** the premises-citation family on the parcel (`feeder`, `waterSource`, `wasteSink`, `amenities`; P37). A fifth member of a real family, each a different fact |
| 2 | `Account.coffersOwnerFor` / `isCoffersOwner` / `LAND_BANK_INSTITUTION` | **reuses** `lib/banking/Account.ts` and the owner-prefix convention (`corpo:`, `till:`, `contract:`) |
| 3 | `CoffersRight` (`lib/banking/CoffersRight.ts`) — the vocabulary of rights, and `clearCoffers` in `BankingLogic` | **genuinely new.** Searched: `assertGovernorSeat`, `requireBooksReader`, `frozenReasonOf`, `cardDeclines`, `AccessApi.can`, `payrollImpl`'s `not-keeper`. Each asks one door's question; none is at the chokepoint, and none records by what right |
| 4 | `BankingApi.coffers*` statics (six) and `threeSums` | on the existing Api; no `CoffersApi` (one concept in an Api is a method in the wrong place) |
| 5 | `coffers-ask` document kind — a take or a payment waiting for a second yes | **genuinely new, and the owner's question (P1):** `Vote` (votes.md, *one substrate for every vote*) can hold it with one new electorate value; a hire's `awaiting` and a bill's `second` are the other two shapes. Turned down provisionally because a ballot is per account and secret-capable and this is one named member's recorded yes — but gap 1 decides the surface, and the surface decides this |
| 6 | `LedgerLeg.returnedFrom`, `LedgerEntry.right` | two fields on existing classes |
| 7 | `User.arrival` | one field on the existing account document |
| 8 | `Employment.heldThrough`; a shift's hold | one field; the hold **reuses** the escrow family (`escrowHold`/`release`/`revert`/`close`) with id `shift:<house>:<worker>` |
| 9 | five controllers and the `coffers` view | the command sheet's |
| 10 | rows: the Land Bank organization, the Comptroller's office, two settings, the reasons, five Acts' lines | content |

No new mixin, no new class on a Stuff, no hook, no registry, no event, no collection.

---

## ⭐⭐⭐ The surface, by kind

**Api statics** (all on `BankingApi`, forwarding to `BankingLogic`; none takes a world object first):

| static | gate | P34 whose state · P35 kept current by · P36 cost |
|---|---|---|
| `coffersOf(path): Promise<CoffersView \| null>` — extent, account, bank, what it holds, whether the asker is a member | Public (the answer to a non-member is *whose*, never *how much*; the amount is released only inside `requireBooksReader`) | the parcel's citation and the account's balance · the citation write and every posting · one trie walk + one cached balance |
| `coffersBook(extent, opts)` — the lines | `FromModule` the two read controllers; members only (`isCommitteeMember`, re-asked here) | the ledger's rows for that owner · append-only · the indexed `entriesFor` per account |
| `coffersPut(extent, amount, why)` | `FromModule(CoffersPutController)` | — |
| `coffersTake(extent, amount, why)` · `coffersPay(extent, payeeKey, amount, why)` | `FromModule` its controller; `assertNotFromEval`; the holder re-checked in the logic | — |
| `coffersMove(extent, bank)` | as `take` (gap 3 names its controller) | — |
| `threeSums(currency)` | `FromModule(ReserveSupplyController, ReserveDashboardController)`; the Governor's seat as `reserve` | every account's balance · every posting · the walk `accountTotals` already makes (`:2761`), once more, at a Governor's typed `reserve` |

`ParcelApi.coffersOf(path)` (sync, the `wasteOf` shape) and `ParcelApi.citeCoffers(extent, value)` (gated `ParcelApiCallers`,
as `citeFeeder`).

**Mixin methods.** None new. `Business` loses `getOpeningAdvance`/`setOpeningAdvance`; `getBanksAt()` may now answer `''`
without that being an error.

**Value types.** `CoffersRight` — *by what right money leaves coffers*: `{ by: 'holder'; ask: string | null }` ·
`{ by: 'seat'; duty: 'stock' }` · `{ by: 'engine'; cause: … }`. Built only inside `BankingLogic`'s doors.

**Documents.** `coffers-ask` at `<extent>/coffers/asks/<n>`, `filed: kept`, readers the committee **in the write that
creates it** (P33): `n`, `what` (`take`|`pay`), `amountMinor`, `why`, `payee`, `asker`, `askedAt`, `state`, `answeredBy`.
A document and not an Idea: it is a record with no behavior, addressed by path, and its turn is the store's
(`DocumentApi.keptTurns`).

**Fields.**

| field | host | empty on | P38 — who writes, who holds what it names, where asked |
|---|---|---|---|
| `coffers: '' \| 'own' \| <extent>` | `ParcelRecord` | most rows (inherit) — authored data, not a capability | a claim in a shipped pack, or the holder through `citeCoffers`. A path names **another holder's money**: honored only when the cited row names the citer back (`coffersServe`) or `ParcelApi.sameHolder` (build-2's D14) is true — asked in `coffersOf`, at every read, never trusted from the write |
| `coffersServe: string[]` | `ParcelRecord` | nearly all | lies on the cited ground's own row, so only its holder's pen writes it |
| `right: string` | `LedgerEntry` | every row that debits no coffers | written by `postWithin` from the clearance, never a caller's string |
| `returnedFrom?: string` | `LedgerLeg` (→ the row's `toParty`) | every leg but a returned one | built by the three doors of D7 |
| `arrival: { paidAt, owedMinor }` | `User` (`lib/identity/User.ts`) | — | the arrival door only; keyed by account |
| `heldThrough: number \| null` | `Employment` | every record off shift | `beginShift`/the roster tick |

**Retired.** `BankingApi.reconcilePerpetual`, `BankingLogic.reconcilePerpetual`, `reconcilePerpetualImpl`,
`PerpetualReconcile`; `ReserveDashboard.perpetualOutstanding`/`moneyPerActiveMember`; `ContractApi.issueNote`,
`ContractApi.openingAdvance`, their impls, `arrivalNotes`, `IssueNoteResult`, `dischargeNote`, `onWageLandedImpl` and
`ContractApi.onWageLanded`, `recoverNote`, the `note` and `opening` rungs and `dischargeOnFirstWage` /
`dischargeAfterGameDays` on `CreditTerms`; `hasLedgerRows`, `advanceOwed`; `Business.openingAdvance`;
`ensurePayableWorker`'s NPC arm; `AppSettingKeys.reserveMoneyPerActiveMember`, `reserveStagedFloat`,
`treasuryArrivalPrincipal`, `treasuryNoteDischargeGameDays`; the treasury book's *opening advances outstanding* line; the
Arrival Note's chronicle line and deed credit in `EmbodyController`. No shim for any (P22): every money collection is
`reset: wipe`, and the world is reset at deploy.

**The command layer** (the sheet's six rows; views are Stage B):

| typed | view | controller (`platform/idea/cmd/banking/coffers/`) | decides nothing; asks |
|---|---|---|---|
| `coffers` | `cmd/banking/coffers.yaml` | `CoffersShowController` | `BankingApi.coffersOf(here)` |
| `coffers book` | sub | `CoffersBookController` | `coffersBook` |
| `coffers put <amount> "<why>"` | sub; `why` greedy | `CoffersPutController` | `coffersPut` |
| `coffers take <amount> "<why>"` | sub | `CoffersTakeController` | `coffersTake` → done · asked · refused |
| `coffers pay <person> <amount> "<why>"` | sub | `CoffersPayController` | `coffersPay` |
| `reserve override …` | ships | ships | unchanged (gap 6) |

Afforded where `bank` and `wallet` are (the person), category `banking`. `take`, `pay`: `agents: refused` (gap 14).

**Names.** *coffers*, *Land Bank*, *Comptroller* are the requirements'. `right` is new on the ledger: no collision
(`grants`, `UseGrant` and `TokenScope` are the near words). `ask` is used by `poll ask`; the document kind is `coffers-ask`,
never a subcommand word.

### P10–P13, item by item

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 no synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| `ParcelRecord.coffers` | yes — `parcels` | `coffersOf` decides; callers ask the seam | `powerPayer` names *who pays power*, a person; this names *which account pays everything* | *what a premises has or cites* |
| `coffersServe` | yes | — | none | the same |
| `Account` statics | n/a (vocabulary) | — | none | *the home of account ids and sentinels* |
| `CoffersRight` / `clearCoffers` | the right is stored on the ledger row | this is the point: callers never ask *is this coffers* | `frozenReasonOf` asks *may this owner pay at all*; this asks *by what right* | the ledger's chokepoint |
| `coffersPut/Take/Pay/Move` | — | one door each; the returned case is the chokepoint's (D7) | `transfer` moves between two accounts the actor holds; these are the only doors whose source is ground's | accounts are `BankingApi`'s |
| `threeSums` | — | — | `reconcile` proves coin + accounts = supply; this splits the accounts by whose | the same |
| `coffers-ask` | yes | — | see P1 above | a record under the ground it asks of |
| `LedgerEntry.right`, `returnedFrom` | yes — `bank_ledger` | — | `memo` is free words; `actor` is who | *one leg of a posting* |
| `User.arrival` | yes — `users` | — | replaces the note's contract row | *an account*: once for an account is an account's fact |
| `Employment.heldThrough` | yes — the worker's snapshot | — | `onShiftSince` is the start | *one seat held by one person* |

**P17 events.** None new. The members of a committee are told of an ask by the inbox's existing notice to named people
(gap 1 says whether).

---

## A shared mechanism changed — its consumers

- **`operatingAccountOf`** — Census 2. The drive touches: a sale (3), a wage (5), a restock (2), a tax leg (3), a travel
  fare and a bank fee (Stage B smoke), the power bill (2, overnight).
- **`postWithin`'s signature** gains the clearance: every door in `BankingLogic` (`grep -cE "postTransaction\(|postWithin\(|payOutCoin\("` —
  36 sites) is edited in W3. The conservation property test (`lib/banking/__tests__/conservation.property.test.ts`) runs
  over all of them and is extended with coffers accounts and returned legs.
- **`estateStateOf`** — read by `frozenReasonOf`, `touchEstate`, and the heir check (`PlayerLogic.ts:~556`). Not read by
  the house's closed sign or the member count.
- **A value moves off rows (P20):** `banksAt` leaves the launch rows. Row-level readers of it: `lint:shopfronts` /
  `lint:counters` (W9 reads them first), `businessesUnder`. `openingAdvance` leaves one row; no row query reads it.
- **Tests about the old form:** 36 test files name a retired faucet or the estate's dial; among them the wire harness
  (`packages/wire/src/harness/session.ts`, `world.ts` — the test arrival) and twelve `*.dirty.wire.test.ts` drives
  (`economic-bootstrap`, `money-sweep`, `money-month.soak`, `hundredth`, `alpha-places`, `power-utility`, `privacy-holes`,
  `culture-language`, `drilling`, `maritime-space`, `rubber`, `agent-coordination`) and five e2e walks. W6 and W7 list them
  by `git grep -lE "issueNote|openingAdvance|reconcilePerpetual|arrivalPrincipal|stagedFloat|moneyPerActiveMember|Arrival Note|test-arrive"`.
  `economic-bootstrap` is *about* the old form and is rewritten as this build's drive, not patched.

---

## Convergence and divergence

- **C1.** Coffers sit beside the house's operating account and the treasury; all three are `AccountBalance` rows found by
  owner key. The Land Bank sits beside the Central Bank as an institution with no counter.
- **C2. Unifying or a second head?** A house's money now has two homes — a company's own account, and coffers — chosen by
  one row fact (`banksAt`), behind one seam. The survivor is the company's account and `house draw|book|pnl`; the
  requirements keep it on purpose (*player businesses, later in the alpha*). Not a beast while the seam is the only reader;
  the three `house` controllers that bypass it are routed through it in W3. **The family asked:** the per-owner-prefix
  accounts (`corpo:`, `till:`, `contract:`, now `coffers:`) are one class and one collection already.
- **C3.** *ask* — see new substrate 5.
- **C4. Look-alikes.** `treasury` (the Minister's verb over the state's account) and `coffers` (anybody's over ground's)
  will look like siblings. Intended by the requirements' table; gap 5 says how far.
- **C5. Not unified:** the shift's hold is not a contract. It reuses the escrow legs and account and writes no
  `ContractRecord`, because a shift has no clauses, no board and no counterparty choice.
- **C6.** For api-normalization Part 8: `BankingLogic` is 4,400 lines with four subjects (the ledger, the bank counter,
  settlement, the reserve); coffers add a fifth. Carving is not this build's.

---

## Plan-level decisions

**D1 — Coffers are an account owned by ground.** `owner = Account.coffersOwnerFor(extent)` (`coffers:<extent>`), `bank =
Account.LAND_BANK_INSTITUTION` at opening; `isRealCustodian` admits it. Opened lazily by `BankingLogic` on the first
resolve of a ground that states `coffers: own`. An account at the Land Bank whose owner is not a coffers owner cannot be
opened: `openAccountWithin` and `ensureVenueAccountWithin` throw `Refusal('land-bank-ground-only')`. Moving (gap 3) opens
a second account for the same owner at the other bank and posts one `transfer` between them; the primary flag says which is
live, and the book reads every account of that owner in time order, so it *reads on through it*. Title passing needs no
code: the key is the extent and the holder is asked at each act.

**D2 — One seam.** As Census 2. ⚠ This makes *no `banksAt`* mean *on coffers* where today it throws an authoring error.
For the owner's eye: the alternative is a stated row fact; absence was chosen because the requirements say the bar *stops
being* a company for its money, and a row that stops saying where it banks is that sentence.

**D3 — Whose coffers.** `ParcelApi.coffersOf(path)`: longest-prefix parcel, then up `parentParcel`; the first row with
`coffers` set wins. `own` → that extent. A path → that extent's coffers, **only** if that row is `own` and lists the citer
in `coffersServe` or both have one holder; otherwise the walk continues upward and a diagnostic is recorded against the
citing path's holder. One hop, never a chain. Gaps 7 and 8 fix the author's surface and the default; the read does not
change with either.

**D4 — Who may, in the logic.** *Member* = `CompactApi.isCommitteeMember(person, extent)` (players only, shipped).
*Holder* = a member who may bind: the `player` owner; whoever holds the `office`; whoever holds an `organization`'s
appointing authority (`EmploymentApi.holdsAuthority`); for a `group`, per gap 2. *More than one member* is counted from
the committee at the act. All three are asked **in `BankingLogic`, at the act, again at the second yes** (P29) — never by
the controller, never from the ask's stored fields. Nothing names a person: a holder is reached only through a title.

**D5 — ⭐ The one check: `clearCoffers`.**

```ts
// platform/idea/api/BankingLogic.ts — module-private, the only maker of a CoffersClearance
async function clearCoffers(
  kind: LedgerKind,
  legs: readonly LedgerLeg[],
  right: CoffersRight | null,
): Promise<CoffersClearance>
```

`postTransaction(kind, legs, opts, right)` calls it **before** entering the currency's section (a section awaits no other
queue); `postWithin` takes the `CoffersClearance` as a required argument, and the two callers that open their own section
(`escrowHoldWithin`, the boot audit) clear first. A clearance is a private class instance: there is no other way to reach
the rows. It does four things:

1. Nets the legs per account. A coffers account whose net is ≥ 0 needs no right (money arriving, or out and straight back).
2. For one whose net is < 0, requires `right` and checks it against **who is acting**, read in one function,
   `actingParty()`, from `ExecutionContextApi` and nowhere else:
   `{ key, isPlayer, forced, system, agent, played, codePath }` — `getActor()`, `PlayerApi.isAvatarStuff`, the command
   stack's `forced`, `actingSystem()`, `getActingAgent()`, the root's played mark, `getActingCodePath()`.
   - `holder` — a player, not forced, no agent, played; holds the ground now (D4); with more than one member, `ask` names
     a `coffers-ask` in state `approved` by a **different** current member, for this amount, payee and extent, and is
     consumed in the document's own turn before the posting (state flips before money moves).
   - `seat: stock` — the actor holds a seat whose `purchases` covers a house on this ground (`EmploymentApi.buysFor`),
     **and** every leg's far end is a house's account, another ground's coffers or an escrow account — never an account
     whose owner is an Avatar or any person, never the cash bridge. *This is what stops a seat paying a colleague.*
   - `engine: <cause>` — each cause checks its own fact: `shift-end` pays only out of a `shift:` hold to the worker it was
     held for; `shift-hold` only for an on-shift record at a house on this ground; `sales-tax` only a `tax` leg in a
     posting that also credits these coffers; `arrival` only from the Compact's coffers (D8's setting), only the
     Schedule's amount, only to an account whose `arrival.paidAt` is null; and so on down Census 3.
   - no right, or a right that fails → `Refusal('coffers-no-right')` and nothing posts.
3. Refuses any debit of an account at the Land Bank that is not a coffers account's own posting (defense for D1).
4. Returns what `postWithin` stamps on each debiting row: `right` (`holder` · `holder+<ask n>` · `seat:stock` ·
   `engine:<cause>`). `actor` and `actId` are already on every row.

**What a later build changes to tell a script from a person:** `actingParty()` only. It gains one field (a script's mark,
planted by whatever runs scripts) and `holder` and `seat` each gain one line. No door and no caller changes, because no door
passes who is acting. **Recorded so that it can be told later:** the row's `actId` already joins to the act; W3 adds
`forced` and `agent` to what the act's record keeps if the narrative ledger does not already hold them (a read in W3, not
a new field on the ledger). ⛔ No script permission, no per-seat allowance and no script support is built here.

**D6 — Nobody but a player or a house has an account.** One resolver, `payeeAccount(payeeKey, payerAccount)` in
`BankingLogic`, replaces the scattered `primaryAccountIdOf(x) ?? ensureVenueAccount(x)`: a player → their primary (or
null: paid in coin, as now); a house → the seam; anybody else → **the payer's account when the payer is coffers** (a
returned line), else per gap 10. `ensurePayableWorker` keeps only its player arm.

**D7 — Out and straight back is one ledger line whose ends are the same coffers.** When a door resolves the payee to the
payer's own coffers account, it posts a leg with `from === to` and `returnedFrom: <who it went out to and came back
from>`. `assertConserving` admits `from === to` **only** with `returnedFrom` set (today's throw stays for every other leg);
`clearCoffers` admits it only when the account is coffers. The row is real: its own `txId`, kind (`wage`, `payment`),
category, `actor`, `actId`, `fromParty` the coffers, `toParty` the returned party, `right: engine:returned`. It moves no
balance and no supply, so it conserves by arithmetic, passes the floor at zero, and the property test asserts both.
`coffers` sums the day's returned rows by category for *Paid out and straight back today: 212 (wages, stock)*;
`profitAndLoss` skips them. **Callers never ask whether the destination is the same account (P11):** they name payer and
payee; the three doors (`payWageImpl`, `payTermsImpl`, `settleLegs`) do.
*Considered and turned down:* two legs through a clearing account — a second row per payment and an account that can hold
money nobody owns.

**D8 — The sales tax** goes to the Compact's coffers in place of `treasuryAccountIdImpl` in `salesTaxLegs` (`:2550`); the
local split is unchanged. Which ground *the Compact's coffers* are is read from one setting, the same one the arrival
payment reads (D11); gap 5 fixes its value. A charge whose payer and
payee are one account carries no tax legs (gap 17).

**D9 — ⭐ Nobody works and then goes unpaid: the shift's wage is held before it is worked.**
- **At `clock on`** (`EmploymentLogic.clockImpl`, `:~3697`) for a paid, time-basis seat at a house on coffers held by a
  **player**: hold `rate × H` from the coffers into `escrow:contract:shift:<house>:<worker>` (`H` = two roster ticks, in
  game hours), stamp `heldThrough`. The coffers cannot cover it → `Refusal('coffers-empty')`, the shift does not begin.
- **At each roster tick** (`:~3260`): extend the hold to `now + H`. Cannot → the shift is ended **at `heldThrough`**,
  settled from the hold, the hand told (gap 12). A shift never runs past what is held, so what is owed is always ≤ what is
  held.
- **At `clock off` / the tick's end of shift:** `offTime = min(now, heldThrough)`; `escrow-release` the hours worked to
  the worker (their account, or coin by `disburse` from the hold account when they have none), `escrow-revert` the rest to
  the coffers, `escrowClose`.
- **A restart mid-shift** loses nothing: the hold is a `bank_accounts` row and ledger legs; `onShiftSince` and
  `heldThrough` are the worker's record; the first tick after boot extends or ends. Nothing is paid twice because the
  shift is claimed before money moves (`endShift`, then settle — shipped, `:~3718`).
- **Somebody who is not a player** holds nothing: their wage is a returned line at shift end, which clears at a balance of
  zero — *the bar stays open and its people work*.
- **Offered or not:** the openings read (`EmploymentLogic.ts:~3861`, `:~3994`) and the help-wanted sign ask one predicate
  on the house, *can the coffers hold one `H` at this seat's rate*. False → the seat is listed with the board's line,
  never hidden (P3).
- **A gig** already holds its reward at posting (`ContractLogic.ts:1177`): a job the coffers cannot fund is not posted.
- The shift's holds are counted with the gigs' under *held for a posted job*.

**D10 — The clocks are off by their own switch.** A setting read in exactly one place, `PlayerLogic.estateStateOf`
(`:477`): off → `'active'`. That silences the freeze (#15) and the escheat (#16) and touches neither
`estate.dormantAfterDays` (still read by the house's closed sign and the member count), the 14-day vacancy, nor a return's
reclaim of what was already unclaimed. The Estate Act gains the line that says so and cites the setting (gap 15 names it).

**D11 — Once for an account.** `User.arrival`. At commit (`EmbodyController`, step 5c): no `paidAt` and not a guest →
`BankingApi.payArrival(avatar)` → `disburse` from the Compact's coffers, right `engine: arrival`; short → `owedMinor` set,
the person told the requirements' line, nothing posted. Owed money is paid at that account's next `enter`, and to those
online when a `put` lands in those coffers (walked over `PlayerLogic.ONLINE`, bounded by who is signed in). A second
character: nothing; the enroll draft machine asks the requirements' question and, on a sum, runs `BankingApi.transfer`
from the Compact character's account (or hand) to the new character after commit — two ledger lines, both books.

**D12 — `reserve` proves the total.** `threeSums(currency)` partitions every account by owner key — coffers; players
(Avatar identity paths) plus coin in players' hands and records; held (`contract:`) — and everything else as *other*, then
compares with `SupplyAggregate.cachedSupply`. Balanced is `other === 0 && sum === supply`. `reserve` and `reserve supply`
print it; a difference is printed first and logged as an error at the boot audit. Gap 11 decides what *other* is called
and whether a till counts as coffers.

---

## Host placement

| thing | host | what that claims of the host's other members |
|---|---|---|
| `coffers`, `coffersServe` | `ParcelRecord` | every parcel may state them; authored data, empty means inherit — the `waterSource` shape. No parcel answers a capability it lacks |
| the coffers account | `AccountBalance` by owner key | nothing: no field on accounts that are not coffers |
| `clearCoffers` | `BankingLogic`, at the chokepoint | every posting is asked, and all but coffers debits pass on step 1. No guard re-narrows: the narrowing **is** the question |
| `right` | `LedgerEntry` | empty on rows debiting no coffers. In the alpha's world most money moves through coffers; flagged as P6's *share empty* for the owner — the alternative is a second collection |
| `arrival` | `User` | every account has one; true of every account |
| `heldThrough` | `Employment` | meaningful only on shift, at a house on coffers, for a player. ⚠ **P2 flag for the owner:** of every Employment, only a player's at a house on coffers ever holds one — in the alpha, a handful. The alternative is the hold account's own existence as the fact, with the boundary derived from its balance ÷ rate; say which |
| *the house pays from its ground* | the seam in `EmploymentLogic`, not `Business` | `Business` gains no coffers member: what a house stands on is the parcel's to say |
| nothing | `Avatar`, `Character`, `NPC`, `Location`, `Zone` | P13's third test: an NPC is paid exactly as a player is, by the same doors; it has no account because the requirements say its money comes straight back, and that lives in D6, not on the body |

---

## Convention conformance

- **P3** every failure is a worded refusal (`no-coffers`, `coffers-empty`, `coffers-no-right`, `coffers-not-a-member`,
  `land-bank-ground-only`, …) thrown as `Refusal` and worded by a reason row; a citation nobody honors records a
  diagnostic; a leg with `from === to` and no `returnedFrom` still throws.
- **P4** packs reach coffers only through `EmploymentApi.operatingAccountOf` and `BankingApi`, both in the export map.
- **P5** every controller asks one static and renders; the holder, the members and the right are the logic's.
- **P6** `bank_accounts`, `bank_ledger`, `parcels`, `users`, `contracts`, `holder_snapshots` are all `reset: wipe`;
  `coffers-ask` documents go with the documents' reset rule for a kept kind that owes against wiped money — W5 states
  `wipedWithAccounts` as the legislature's votes do. Nothing kept mirrors anything wiped.
- **P7** coffers are found by walking the parcel trie from the path in hand; no boot entry, no search. The Land Bank
  organization loads when its office is asked.
- **P23** coffers of a child ground are its own: a parent's holder cannot cite a child's coffers without the child's
  `coffersServe`, and `take` asks the holder of the coffers' own extent, never an ancestor's.
- **P24** every new write is one posting, one field, or one document in its own turn; the ask is consumed inside
  `DocumentApi.keptTurns`.
- **P25** no office, bank or ground is a code table entry. The Land Bank's institution key is one constant beside the
  Central Bank's; **second instance:** a guild's own ground gets coffers by one claim line and no code.
- **P27, P28** n/a — no outside input; **P28:** the state *an account makes no payments* is also produced by a closed
  house (`frozenReasonOf`'s second arm) and a frozen card; both stand.
- **P29** a claim is data an outside pack may write: it can name anybody's coffers, and gets nothing without the other
  end's line (D3).
- **P30** a book line is sent to the connection that asked. **P31** `asker` and `answeredBy` are identity paths and are
  read by the gate: attribution. **P32** a restart loses nothing of this build's; `actingParty` holds no state.
- **P39** a second member signed out, asleep or in a circle is not told live; what they find on return is gap 1. A hooded
  asker: the ask stores the identity path for the gate, and shows the name only to members.
- **P40** n/a. **P41** a seat buying stock receives goods whose title passes to the house by the shipped sale path
  (`Stock.ts:~1143`); nothing here takes up a player's thing.
- **Module scope, imports, categories:** one new `lib/banking` vocabulary file, five controllers, no new category, no free
  helper, no `eslint-disable`.
- **Gates:** `lint:no-authored-faucet`, `lint:laws`, `lint:schema`, `lint:api-gates`, `lint:controller-gates`,
  `lint:eval-surface`, `lint:person-keys`, `lint:turns`, `lint:set-scans`, `lint:object-verbs`, `lint:lib-statics`,
  `lint:command-views`, `lint:one-word`, `lint:shopfronts`, `lint:counters`, `lint:row-repeats`, `lint:instanceable`,
  `lint:mixin-clusters`. A ceiling that would rise is a stop, not a commit.

---

## Waves

**Stage A touches only `packages/server/src/**` and `docs/`.** Checked per wave: no file under `packages/content`, no
`PackLogic`, no `PackLayout` or pack reader, no loader, no `scripts/pack-roots.ts`, no lint script. Stage A's code is
reachable only by unit tests until Stage B ships the views and rows; the running content keeps `banksAt` and is unchanged.
**The faucets are deleted in Stage B, in one wave with the settings and laws that cite them**, because `lint:laws` reads
the Acts' `{setting}` parameters and a key removed in Stage A alone would turn it red.

### Stage A

**W0 — The ground's citation.** D3. `lib/parcel/ParcelRecord.ts`, `platform/idea/registry/ParcelRegistry.ts`,
`ParcelLogic.ts`, `api/parcel.ts` (`coffersOf`, `citeCoffers`), `src/schema/parcels.yaml` + `pnpm gen:schema`.
*Acceptance:* walk, one-hop citation, both-ends consent, retire with a child. *Commit:* `feat(parcel): ground cites its coffers`.

**W1 — Coffers are an account.** D1, D2. `lib/banking/Account.ts`, `BankingLogic.ts` (opening, `isRealCustodian`, the
Land Bank refusals, `coffersOf`), `api/banking.ts`, `EmploymentLogic.ts:2344` (the seam; the advance ask stays for a
company until W6). *Acceptance:* a fixture house with no `banksAt` sells and is paid into its ground's coffers; a person
and a company are refused an account at the Land Bank. *Commit:* `feat(banking): coffers, kept at the Land Bank`.

**W2 — Out and straight back; nobody else has an account.** D6, D7. `lib/banking/Transaction.ts`, `LedgerEntry.ts`,
`BankingLogic.ts` (`payeeAccount`, the three doors, `profitAndLoss`), `EmploymentLogic.ts:2650`, `ContractLogic.ts:399`,
`:1487`, `:2016`; the property test. Owes the read of `TipController` and the beats. *Acceptance:* a non-player's wage at
coffers holding 0 posts one returned row and moves nothing. *Commit:* `feat(banking): paid out and straight back is a line`.

**W3 — The one check.** D4, D5. `lib/banking/CoffersRight.ts`, `BankingLogic.ts` (`clearCoffers`, `actingParty`, every
`postTransaction`/`postWithin` site, `resolveBranchAccountImpl`), the three `house` controllers and `ConditionLogic.ts:651`
onto the seam. *Acceptance:* the table of Census 3 as a test, one case a row — **including** a forced NPC with
`wallet use house` paying a colleague (refused), buying stock at a counter (passes), and `bank transfer`, `bank withdraw`,
`house draw` from coffers (refused). *Commit:* `feat(banking): money leaves coffers by a stated right`.

**W4 — Put, take, pay, the book.** `BankingLogic.ts`/`api/banking.ts` (`coffersPut|Take|Pay|Book`), the five controllers
and their tests. Single-member ground end to end; with more members `take` answers *asked* and stops there.
*Commit:* `feat(coffers): put, take, pay and the book`.

**W5 — The second yes.** The `coffers-ask` kind and its consumption in the gate. ⛔ **Its verb half waits on gap 1; its
kind waits on the owner's P1 answer.** *Commit:* `feat(coffers): a second member's yes`.

**W6a — The shift's hold.** D9. `lib/employment/Employment.ts`, `Employed.ts`, `EmploymentLogic.ts` (`clockImpl`, the
roster tick, `settleShiftWageImpl`, the openings predicate). *Acceptance:* coffers emptied mid-shift → ended at
`heldThrough`, paid in full; restart mid-shift; two settles race → one wage. *Commit:* `feat(employment): a shift's wage is held before it is worked`.

**W6b — The sum.** D12. `BankingLogic.ts` (`threeSums`), `ReserveSupplyController`, `ReserveDashboardController`, the boot
audit's log. *Commit:* `feat(reserve): the three sums`.

### Stage B — after the pack move is on master and merged into this branch

*(W7 is kernel code, and sits here only because it must follow build-2 and its tests ride the wire harness's pack paths.)*

**W7 — The newcomer.** D11. ⛔ **Not started until build-2's W5 is on master.** `EmbodyController.ts` step 5c and the
note's line (`:765–790`, `:800–808`), the enroll draft machine, `lib/identity/User.ts`, `BankingLogic.payArrival`,
`TestHooks.ts:1234`, the wire harness's arrival. *Commit:* `feat(chargen): fifty once for an account, from the Compact's coffers`.

**W8 — The surface and the rows.** The `coffers` view, its reasons, help; the claims (`coffers: own` on `/world/lounge`
and the Compact's ground; the citations for Market Street, the bank's branch and the travel network, per gaps 5, 7, 8);
`PackLogic`'s check and `grant` for the two claim keys; `banksAt` and `openingAdvance` off the launch rows; the Land Bank
organization and the Comptroller's office row. *Commit:* `feat(content): the alpha's places pay from coffers`.

**W9 — Nothing makes money by itself.** Census 1 rows 1–3, 10 deleted with their tests; D8; D10;
`settings/economy/reserve.yaml`, `treasury.yaml`; `check-no-authored-faucet.ts`; and the law:

| Act | clause | change | code bound |
|---|---|---|---|
| Money Act | 1.2 | a third kind of bank | `Account.LAND_BANK_INSTITUTION`; `isRealCustodian` |
| | 1.3 | ground may bank at the Land Bank; it serves nobody else; what it holds is not the state's | `openAccountWithin`; `clearCoffers` step 3 |
| | 1.4 | *a person, a house, or a piece of ground* | `Account.coffersOwnerFor`; `operatingAccountOfImpl`; `ensurePayableWorker` leaves its `deliberation` |
| | 3.1 | the perpetual and the float go; the Governor's act and the (shut) window remain | `overrideImpl`; `lint:no-authored-faucet` |
| | 0.5, S.1 | the member count and its parameter go | — |
| Treasury Credit Act | 3.2, and 3.1, 0.5, S.3 with it | go; a newcomer's article in their place | `payArrival` |
| | 1.2 | the tax's destination | `salesTaxLegs` |
| Estate Act | 1.1, 2.1 and the passing | suspended for the alpha, citing the switch | `PlayerLogic.estateStateOf` |
| Title Act | 2.x | ground may have coffers; they pass with it; who may take | `ParcelRecord.coffers`; `clearCoffers` |
| Offices Act | S.n | the Comptroller; named by the Prime Minister, who serves meanwhile | the office row; `CompactApi.holdsOffice` |

*Commit:* `feat(money): nothing makes money by itself`.

**W10 — The drive, the docs, the suite.** `packages/wire/tests/alpha-money.dirty.wire.test.ts`; `banking.md`,
`credit.md`, `employment.md`, `parcel.md`, `char-gen.md`, `governance.md`; `pnpm test` once.

**Without Stage B, Stage A has:** no views (no verb reachable), no reasons (refusals carry their code), no laws or office
rows (the gate cites no clause yet), the old faucets still running, and the launch content still on `banksAt`.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| coffers exist | — | — | the claim's `coffers:` (W8) | the seam, on first use | `PackLogic` checks the key |
| `coffers …` | view W8 | the person's commands, with `bank` | — | — | amount a decimal; `why` required and greedy; `person` by the payee resolver `pay` uses |
| the second yes | gap 1 | gap 1 | the ask | by path | — |
| a shift's hold | `clock on` (ships) | ships | the seat's `wageRate` | the house, by `singleton` (ships) | — |
| the 50 | `embody` commit | — | the Schedule's setting (W9) | — | — |
| the clocks off | — | — | the setting (W9) | `AppApi.setting` | ⚠ a missing key must read as **off**, or a Stage A world freezes accounts: W9 lands the key and the read together |

---

## Acceptance coverage — the drive, step by step

Blocking drive = all fourteen. Paces: **instant** (one command) · **short** (under a minute of real time) · **staged**.

| # | step | waves | pace | staged by |
|---|---|---|---|---|
| 1 | empty world; the two sums by hand | W1, W4, W8, W9 | instant | `reset:db`; gaps 4, 6 |
| 2 | a night with nobody there | W2, W3, W8 | staged | `testharness` clock advance over the roster's hours; asserts returned rows and a balance of 1,000 |
| 3 | a new person, a gin and tonic | W7, W8 | instant | the harness's arrival |
| 4 | a second character; send 10 | W7 | instant | |
| 5 | a shift | W6a | staged | clock advance between `clock on` and `clock off` |
| 6 | take 200; take 5,000 | W4 | instant | |
| 7 | a second member; take 100 | W5 | instant | `group` adds the member; gap 1 |
| 8 | coffers emptied | W6a, W4 | instant | `coffers take` the rest; reads the board and a staff shift's returned row |
| 9 | the Compact's emptied; a new person; filled | W7 | instant | gap 4 |
| 10 | restart mid-shift | W6a | short | the harness's restart |
| 11 | a month with nobody signing in | W9 | staged | ages every snapshot's `writtenAt` 31 days. ⚠ Not verified that a harness tool does this today (`money-month.soak` was not opened): W9 confirms, else **this build owes the tool** |
| 12 | coffers to Goodkin and back | W1, W4 | instant | gap 3 |
| 13 | the Minister; a player at the Land Bank | W1, W3 | instant | gap 13 |
| 14 | after every step | W6b | instant | the drive's `afterEach` calls `reserve supply` and fails on anything but balanced |

Every checkpoint can fail: 2 fails if a wage moves a balance; 8 fails if a player seat is offered; 10 fails on a second
wage row; 11 fails on any `frozen` refusal; 14 fails on any account outside the three.

**P39 in the drive:** step 7 runs once with the second member signed out.

## Test & gate strategy

- **Unit:** the gate's table (W3); the conservation property test with coffers, returned legs and holds (W2, W6a); the
  walk (W0); the hold's arithmetic across a clock jump (W6a).
- **Only the drive proves:** that the launch rows resolve to the right coffers, and the sum after each step.
- **Soak, after merge:** `money-month` re-pointed at coffers; a real night.
- `pnpm test:near` + the touched packs' vitest + the lint family at each wave; `pnpm test` at code-complete and `/finalize`.

## Risks & opens

1. **Seventeen product gaps.** Gaps 1, 3, 4, 5, 7 block drive steps 7, 12, 9, 1 and the content wave.
2. **`BankingLogic`'s 36 posting sites** (`postTransaction(`, `postWithin(`, `payOutCoin(`, counted) all change signature in W3. A site that debits coffers with no right fails
   closed, which shows as a refused sale in a drive, not a compile error. The Census 3 test is the net.
3. **A returned row is a new shape on the ledger** (`from === to`). Anything summing by account (`rebuildBalance`,
   `recomputeSupply`, `profitAndLoss`, the boot audit's repair, the tropes' beats) must treat it as zero. W2 greps every
   reader of `fromAccount`/`toAccount`.
4. **Test fallout:** 36 files, twelve wire drives, five walks. Unit tests that relied on the advance fund themselves by
   the `@TestOnly` mint.
5. **The bar's people and food** (gap 9): with no answer, staff stop buying supper the day this merges.
6. **Build order with build-2** — below.
7. **A till float out of the Compact's coffers** (Census 1 #13) is money leaving coffers on a player's withdrawal.
   Conserving, but it is the one automatic movement the requirements' list (*wages, stock, the 8%*) does not name.
8. **D2 changes what a missing `banksAt` means** for every row in every pack, test fixtures included (62 houses author it
   today and are unaffected; a row that omitted it by mistake now lands on its ground's coffers, or refuses `no-coffers`).

## Collisions

**Build-1 (`build/pack-folders`, 9,815 files moved; 88 kernel source files among them).** W8 and W9 are written against
the new layout after it is merged in; nothing in Stage A names a pack path except in prose. Of the files Stage A edits,
build-1 touches one: `EmploymentLogic.ts`, one line at `:492` (a pack path in a comment or literal near `HireSeat`), far
from `:2344`, `:2650` and `:3623`. It also changes two lines in `lib/banking/__tests__/banking-test-harness.ts`, which Stage
A's tests import but do not edit, and one line each in `AppSettings.ts` and `backend/TestHooks.ts`, which only Stage B
(W7, W9) edits. No Stage A wave touches `packages/content`, `PackLogic`, a pack reader, the loader or a lint script.

**Build-2 (`reqs/input-and-ownership`, plan read on its local branch).**

| file | build-2 | this build | agreed order |
|---|---|---|---|
| `ContractLogic.ts` `issueNoteImpl`, `arrivalNotes` | W5: keys the queue by account, refuses if any character of it ever issued | W9 deletes both | build-2 first; the deletion wins any conflict; once-per-account moves to `User.arrival` |
| `EmbodyController.ts` | W10: `validateNameToken` moves to the character base | W7: step 5c and the note's line | disjoint hunks; build-2 first |
| `PlayerLogic.ts` `activeMemberCount` | W5: counts accounts | not touched; its money reader is deleted in W9 | none |
| `BankingLogic.ts` `cardDeclines`, `appropriate` | W5, W12: a card with no owner declines; the act asks the Minister's authority | W3 edits the posting call inside `appropriateImpl`; W9 removes its `reconcilePerpetual` line | same function, different lines; whoever is second re-reads it |
| `EmploymentLogic.ts` `businessUnder` | W5 | `operatingAccountOfImpl`, `clockImpl`, the tick | disjoint |
| `ParcelApi` | W5 adds `sameHolder` | W0 **uses** it in `coffersOf` | ⚠ W0 needs it. If build-2's W5 is not on master when W0 starts, W0 ships the both-ends consent alone and adds the same-holder arm after |
| `lint:no-authored-faucet` | a gate it must pass | W9 edits the script | ours lands after |

## Deferred seams

- Lending between places, rent, the corporations' banks lending against coffers → capital-allocation-slate.
- Seats that spend up to so much, and a script's permission to spend → committee-slate § 9; the attach point is
  `CoffersRight`'s `seat` arm and `actingParty()`.
- Import money leaving the shop → waits for two holders (ruled 12-30).
- The chair → committee-slate § 9; the attach point is D4's *holder* for a group.
- `BankingLogic` carved by subject → api-normalization-slate Part 8.

## Critical files

`packages/server/src/mud/platform/idea/api/BankingLogic.ts` (`:3119–3300` the chokepoint; `:360–515` accounts; `:882–1230`
the treasury and the reserve; `:2107` wages; `:2193` escrow; `:2335` the freeze; `:2538` tax) ·
`…/EmploymentLogic.ts` (`:2344`, `:2422–2740`, `:3260–3300`, `:3623–3740`) · `…/ContractLogic.ts` (`:2464`, `:2855`) ·
`…/PlayerLogic.ts` (`:388`, `:477–610`) · `…/CompactLogic.ts` (`:646–740`) · `api/parcel.ts`, `lib/parcel/ParcelRecord.ts` ·
`lib/banking/{Account,Transaction,LedgerEntry,AccountBalance}.ts` · `api/execution-context.ts` (`:857`, `:976`, `:1022`,
`:1088`, `:1178`) · `platform/idea/cmd/charactergen/EmbodyController.ts` (`:690–810`) ·
`platform/idea/cmd/banking/wallet/WalletUseController.ts` · `lib/npc/Patron.ts` (`:217–280`) ·
`packages/content/compact-law/content/law/{money-act,treasury-credit-act,estate-act,title-act,offices-act}.yaml` ·
`packages/content/{panterasbox-lounge,eternal-city,tpa,platform}/pack.yaml` ·
`packages/server/scripts/check-no-authored-faucet.ts` · `docs/subsystems/{banking,credit,employment,parcel}.md`.

## Drive record

*(appended at build time)*
