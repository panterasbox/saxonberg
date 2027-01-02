# The alpha's money — implementation plan

Executes [alpha-money-requirements](../requirements/alpha-money-requirements.md) (AGREED 2026-12-31, with the five rulings
and the approved lines added that day). **Kind:** feature · **Leads from:** kernel (first consumer: Dave's Bar). Ground gets
**coffers** — one account per piece of ground, kept at a new **Land Bank**, that every house on that ground pays from and
into — and every rule that made money by itself is deleted: the perpetual, the staged float, the Arrival Note, the opening
advance. **The Compact's coffers are the treasury's account**, where it is today. A newcomer is paid 50 once per account
out of it; the estate's clocks are switched off; `reserve` proves the total in four figures.

**Two stages.** Stage A is `packages/server/src/**` only and can be built before build-1's pack move lands. Stage B is
everything that needs a file under `packages/content`, the pack readers or a lint script, and waits for it.

Code was read on `origin/master` at `7cc9f93113`. Line numbers are that commit's.

---

## What was asked, and who answered

| # | asked | answer | by | if reversed |
|---|---|---|---|---|
| 1 | the second member's yes | `coffers` lists what waits; `coffers yes <n>` / `no <n>`; lapses after a week; the asker may `no` their own | **owner** | — |
| 2 | the holder on ground a group holds | any member asks, another's yes does it; a group of one acts alone | **owner** | — |
| 3 | moving coffers | `coffers move <bank>`, the holder's, same second yes | **owner** | — |
| 4, 5 | the Compact's coffers | they **are** the treasury: one pot, the `treasury` command, the tax as today, the Minister spends it and no other ground's | **owner** | — |
| 6 | `reserve override` | `… to <who or place>`: new money may name a place and lands in its coffers | **owner** | — |
| 10a | a tip to somebody who is not a player | into the coffers of the ground they work on | **owner** (confirmed) | — |
| D9 | a shift and the coffers running dry | the shift's wage is set aside before it starts | **owner** (confirmed) | — |
| 12 | the lines | approved, word for word | **owner** | — |
| 7 | Market Street, the travel network | each says on its own page whose coffers it uses, and those coffers' page says so too; no command | coordinator, *vetoable* | **rows**: two claim lines each |
| 8 | does new ground have coffers | ground somebody is given has its own, empty; a part of it uses those around it | coordinator, *vetoable* | **one line** in `ParcelApi.coffersOf` |
| 9 | the bar's people and supper | nothing of theirs: out of the coffers and straight back | coordinator, *vetoable* | ⚠ **more than a line:** W2 deletes `Patron`'s own-account and card path (`lib/npc/Patron.ts:217–280`); reversing brings back accounts for people who are not players, which D6, the three sums and Money Act 1.4's new words all rest on |
| 10b | a `pay` or coin handed to somebody who is not a player | into the coffers of the ground they work on | coordinator, *vetoable* | `pay`: a line in `payeeAccount`. Coin by `give`: ⚠ a hook on coin arriving in a body (see *Not verified*) |
| 11 | a till, loose coin | a fourth figure, *elsewhere*; the drawer may refill itself from the bank's own money | **owner** (*"yes both are okay"*) | one classification line per kind in `fourSums` |
| 13 | what the Minister types (step 13) | `treasury appropriate`, naming another place's coffers as the source | coordinator, *vetoable* | one view argument and its controller line |
| 14 | an agent's token taking money out | refused | coordinator, *vetoable* | one line in `actingParty`'s `holder` rule + `agents:` on the view |
| 16 | the opening orders | still posted at first opening, out of the coffers | coordinator, *vetoable* | one call site |
| 17 | tax between Dave and the grocer | none | coordinator, *vetoable* | ⚠ reversing breaks drive step 2 (the bar would not hold 1,000) |
| — | a job that can spend | buys stock and posts orders; never pays a person | coordinator, *vetoable* | the `seat` arm of D5; reversing is the committees build's |
| 15 | the two setting names | **still open** — see new gaps | | |

### New gaps (none decided here)

- **N1. How long is the shift whose wage is set aside?** A player's shift has no length in code: `clock on` starts it and
  `clock off` ends it (`EmploymentLogic.clockImpl`, `:3623`), and no seat or house field bounds it (`Position.ts` was
  read; `openingHours` at the bar is all day). So *set aside before it starts* needs a span, and when that span is used up
  with the coffers empty the shift has to stop, or the hand works unpaid. **Then the hand must read something, and the
  approved table says they read nothing.** The plan sets aside one span, renews it while the coffers allow, and ends the
  shift at the end of the last span paid for. Two answers owed: the span, and the line at that moment (and whether an
  ordinary shift that simply reaches its span ends or renews). *Since decided; see the table below.*
- **N2. A week of which clock?** *"Lapses in 6 days"* is read by real people; the game's clock runs 4.25 times faster and
  stops while the world is down. The code makes the two equally easy (the ask stores both, as a ledger row does). The plan
  uses **real** time because members are people who sign in by the week; a game week is about 40 real hours.
- **N3. What the `coffers` verbs say of the treasury.** Ground that pays from it (the travel network's, the bank
  branch's) answers bare `coffers` with the shipped shape, *This ground pays from the treasury's coffers…* But `coffers put`,
  `take`, `pay`, `move`, `book` typed there have no line. The plan refuses them all there, pointing at `treasury`; the
  words are owed. (And: may anybody `coffers put` into the treasury, as into any coffers?)
- **N4. How `treasury appropriate` names a source.** The view has no such word today (`fromOwnerPath` exists in the logic
  and nothing passes it). The plan adds `from <place>` after the target; the syntax is the owner's.
- **N5. The waiting list's other shapes.** The approved row is a `take`. A `pay` and a `move` waiting need their row
  (*Ben asks to pay Mara 20…*, *Ben asks to move the coffers to Goodkin…*), and so do `yes`/`no` to each.
- **N6. When the asker has left the committee** before anybody answered, what the answerer reads at `coffers yes`. The
  plan voids the ask.
- **N7. The two setting names** (the clocks' switch; the 50) and who may change each. Unanswered from the first draft.
- **N8. `reserve` when there is too much** (*10 is missing* has no twin for a surplus), and where the line is printed if
  bare `reserve` may not read every saved record (D12).

### The approved lines, checked against the code

All can be produced. These need the owner to know something:

| line | the conflict |
|---|---|
| *The coffers cannot cover another hour, so your shift ends here. You are paid for what you worked.* | Replaces *they empty while somebody works → nothing*, which could not be true with no length to a shift (N1, decided) |
| *The Land Bank keeps money for ground and not for people. Goodkin, on Market Street, will have you.* | Today the only way to ask is `bank open at land bank`, and `bankForImpl` (`BankingLogic.ts:1754`) answers any bank you are not standing in and have no app for with the shipped **`bank-unknown`**. W9 special-cases the Land Bank's name ahead of it. *"Goodkin"* is every institution with a live branch (data); *"on Market Street"* must be derived from the branch's address, and with two banks the sentence needs a list form |
| *Dave's Bar now banks with Goodkin. It holds 780, as before.* | True going to Goodkin. **Coming back, Goodkin's posted Terms charge a cross-corporation fee** on money moved to another institution (`transferFeeFor`, `:1688`; the review slate's *"2 to pay somebody who banks with another corporation"*; Money Act 2.4 lets a bank charge for moving money). The plan's `coffersMove` is its own door and charges nothing, so the line holds and step 12 loses nothing — but that is an exemption from a shipped rule, and the owner should know it is one |
| *Coffers 5,953 · with players 47 · held for jobs 0 · elsewhere 0. Put in: 6,000. They agree.* | The arithmetic is right for step 3. *Put in* is the supply: minted **less** what was retired, destroyed or drained to the intertie, so after a power bill it reads below what anybody put in. And *with players* for somebody signed out can only be read from their saved record (D12) |
| *You have 12.* | Fine. Note `coffers put` must take coin as well as a card, or a newcomer holding 50 in coin and no account reads *You have 0* |
| *That is Dave's Bar's money, and not the Compact's. Money Act 1.3.* | Fine if W10 puts *what the Land Bank holds is not the state's* in 1.3 and not 1.2 |
| *Waiting for a yes: … Lapses in 6 days.* | N2 |
| *the place's money … Only whoever holds Dave's Bar can pay a person with it.* | Fine. When the seat is one of the bar's own people nobody reads it; W3 records a diagnostic on the house instead |

## The new gaps, and where each stands (2026-12-31)

| | stands | by |
|---|---|---|
| N1 how long is a shift that is set aside | **decided:** an hour at a time, the next hour set aside before it starts; when it cannot be covered the shift ends, with the approved line. W7 is not blocked | **owner**, 2026-12-31: *"yes both are okay"* |
| N2 a week of which clock | real time: an ask waits on a person, and a person's week is real | build-4, vetoable |
| N3 `coffers` on ground that pays from the treasury | it reads *The treasury holds …*; anybody may `put` into it, as into any | build-4, vetoable |
| N4 the source in `treasury appropriate` | `--from <place>`, which exists to be refused with the approved line | build-4, vetoable |
| N5, N6, N8 words | written in the approved style and shown to the owner with W6, before it ships. None is invented in a wave | owed |
| N7 the two settings | the Governor's, in the Schedule, changed as its other rows are | build-4, vetoable |
| the till that refills itself | money moves from the bank's coffers to its own drawer, and back to coffers it does not go. **Decided:** it may, so that people can always take their money out; it makes no new money, and `reserve` shows it under *elsewhere* | **owner**, 2026-12-31: *"yes both are okay"* |

Stage A waits on none of these.

## Not verified

- **Coin handed by `give` to somebody who is not a player.** No seam was found that fires when a coin stack lands in a
  body; `ContainmentApi.move` derives custody, and `CashMixin` was not read for an arrival hook. If there is none, this
  one case stays *elsewhere* until a hook is approved.
- Whether a card payment from a Goodkin account to coffers at the Land Bank draws Goodkin's transfer fee inside `settle`
  (`feeLegsImpl`, `:1509`, was located; `settleLegs` `:1915–2095` was not read line by line). If it does, every drink
  costs the payer 2 more and the corporation's share lands *elsewhere*. **W2 reads it first.**
- `PowerLedger.ts` (six seam calls, one `drain`): located only.
- How a unit test or drive stages a month's absence. `backdateCopies` (`packages/wire/src/harness/world.ts:1487`) moves
  **archive** copies, not `holder_snapshots`; `money-month.soak` advances the game clock and ages nothing. **This build
  owes the tool** unless W10 finds one: `backdateSnapshots(byMs)`, the same `withWorldDatabase` shape.
- Whether a `do` script's later steps carry the played mark (inferred from `captureContinuation`, `:997`).
- The `minister-of-finance` office row and the Offices Act schedule entry it cites were listed, not opened; the treasury
  organization row was (`platform/content/compact/executive/organization/treasury.yaml`).
- Build-2's plan was read on its local branch `reqs/input-and-ownership`; no build branch exists yet.

**Cleared since the first draft, by reading:** the world clock does not run while the server is down (`time.md:143–147`:
it resumes from the persisted elapsed game time) · a tip is coin into a jar, or a `transfer` to whoever is on shift, who
must have an account (`TipController.ts:60–150`) · a gig's payee with no account is refused if a player and opened one if
not (`ContractLogic.ts:1462–1492`) · a ledger row is a beat only for a `transfer` (*give*) or a `sales` leg (*exchange*)
between two **different** parties (`LedgerEntry.ts:~412–446`), so a returned wage is none · a locality's treasury is a
Business through the seam (`Locality.ts:~410–430`) · `fromOwnerPath` has no caller · document kinds are **content rows**
(`<root>/kinds/<kind>`, `lint:document-kinds`) · `lint:reason-rows` is **hard at zero** on a `new Refusal('…')` with no row.

---

## Grounding

**The ledger.** `platform/idea/api/BankingLogic.ts` (4,396 lines). `postTransaction` (`:3119`) → `postWithin` (`:3163`) is the
only writer of a `LedgerEntry` or a balance; it runs in `postings`, a `SerialQueue` keyed by currency (`:3146`). The floor is
**per posting, per account, net** (`:3213–3236`). `BankTransaction.assertConserving` (`lib/banking/Transaction.ts:~52`)
refuses a leg whose `from === to`. A row records `actor` (`actingActorKey()`, `:188`), `actId`, `causeId`, and
`fromParty`/`toParty` (`partyOf(account)`). Supply moves only on `mint`/`drain`.

**An account** is `AccountBalance`: `owner` (a string), `bank` (an institution key), `isPrimary`, `balance`, `currency`.
Owner keys already carry prefixes for accounts an institution holds for itself: `corpo:<key>` (`:815`), `till:<bankPath>`
(`:860`), `contract:<id>` (`:2243`). `isRealCustodian` (`:452`) admits the Central Bank, the default custodian and any
institution with a live branch.

**The treasury** is the account owned by `TREASURY_PATH = /compact/executive/organization/treasury` at the Central Bank
(`:882–897`), opened on first touch. That path is an `Organization` row whose appointing authority is the office
`minister-of-finance`. It lies under the `/compact` title, which the platform pack's maintainers hold. The sales tax
already lands in it (`salesTaxLegs`, `:2538`). `treasury appropriate` (`TreasuryAppropriateController`) spends it and
takes no source.

**The one seam for a house's account** is `EmploymentApi.operatingAccountOf(business)` → `operatingAccountOfImpl`
(`EmploymentLogic.ts:2344`): throws with no `banksAt`, then asks `ContractApi.openingAdvance` (`:2377`).

**Title.** `ParcelRecord` carries a premises' citations, each read by a longest-prefix-then-parent walk on `ParcelApi`
(`powerOf` `api/parcel.ts:186`, `waterOf` `:196`, `wasteOf` `:208`, `amenityOf` `:223`; writers `citeReach` /
`citeFeeder` / `citeWaterSource`, `:344–405`). **Who is on the committee of a path** ships: `CompactApi.committeeOf` /
`isCommitteeMember` / `committeeMembersOf` (`CompactLogic.ts:646–740`) — a group's members (players only), or an
organization's chart plus whoever holds its appointing authority. A group has no head.

**Where the launch houses stand.** `/world/lounge` — the group `/world/lounge/groups/lounge`; its Business authors
`banksAt: goodkin`, `openingAdvance: 170`. `/world/eternal-city` (Market Street) — the Prime Minister's organization.
`/system/tpa` — the group `/system/tpa/groups/tpa`.

**Naming a payee.** `BankingControllerBase.resolvePayee` (`:142`): an online member by name, else an organization by path
or keyword. `AddressApi.resolvePlace(word, giver, here)` is the one ladder for a place word (a locality's name or
address, `here`, a path) and already serves `treasury set … --at <place>` (`:118`).

**Coin.** Live coin is enumerated by its one row (`liveCoinOf`, `:2603`, over `StuffApi.findAllByTemplatePath(coinRow)`:
the stacks, not the world) and split vault / circulating. A signed-out person's coin exists only in their saved record,
read by `PersistableApi.snapshotCensus()` — every record — which `reserve supply` and the boot audit already do
(`fullReconcileImpl`, `:2791`). Vault coin is backed by deposits and by the branch's `till:` account and is never added.

**Who is acting — what today's code can tell.** `api/execution-context.ts`:

| read | answers | tells apart |
|---|---|---|
| `getActor()` (`:976`) | whose authority is used; an NPC's forced command is the NPC | nothing about *how* |
| `getActingAuthor()` (`:857`) | the giver, **null for any forced chain** | a brain's verb, a dialogue effect, an auto-sense (`forceCommand`, `CommandGiver.ts:1005`) from an unforced command |
| `actingSystem()` (`:985`) | `'boot'`, the scheduler's systems | engine work from anybody |
| `getActingAgent()` (`:1088`) | the access token's mark | an agent's connection from a browser |
| `runAsSelf(fn, { act: true })` (`:1178`) | `metadata.actor = self`, a fresh `actId` | a brain's turn is its own act; the frame does not say *brain* |
| the played mark (`markRootPlayed`, `:1022`) | the **root** came from a player's connection | it rides every continuation |

**So:** a brain's forced verb can be told from a person typing. **A player's own script cannot:** `ScriptLogic.ts:620` runs
each step through `executeCommand`, unforced, under a root the typed `do` marked as played. And the wallet keeps no memory
of how its active account was chosen: after `wallet use house` (`WalletUseController.ts:~105–140`) the house's account is
the credential's active account, and `settle`, `pay` and `bank transfer` debit it like the carrier's own.

**Two gates that shape the stages.** `lint:reason-rows` fails on any `new Refusal('<code>'` with no row in a pack, and
holds the count of rowless `reason: '<code>'` literals at a ceiling. A document kind exists only as a pack row. **So no
Stage A wave may introduce a refusal code or a kind.**

---

## Census 1 — everything that mints, advances, tops up or freezes

| # | what | where (master) | becomes |
|---|---|---|---|
| 1 | **the perpetual** and the staged float — `mint`, ISSUANCE → treasury | `BankingLogic.ts:948` (`reconcilePerpetualImpl`, leg `:968`); called at `:1153` (`appropriateImpl`), `:1401` (`reclaimImpl`), `:1468` (`reserveDashboardImpl`), `ContractLogic.ts:2485`, `:2885`; `api/banking.ts:327`; dials `AppSettings.ts:389`, `:399`; `settings/economy/reserve.yaml:23`, `:34` | **deleted**, every call and both dials (W10) |
| 2 | **the Arrival Note** — `disburse`, treasury → coin in hand | `ContractLogic.ts:2855`/`:2872` (`issueNoteImpl`/`Within`, leg `:2907`), queue `arrivalNotes`; called at `EmbodyController.ts:774`, `TestHooks.ts:1234`; discharge `onWageLandedImpl` (`ContractLogic.ts:~2945`, called `EmploymentLogic.ts:2577`); recovery `recoverNote` (`PlayerLogic.ts:~552`); dials `treasury.arrivalPrincipal`, `treasury.noteDischargeGameDays` | **deleted**; replaced by the arrival payment out of the treasury (W8) |
| 3 | **the opening advance** — `advance`, treasury → a house | `ContractLogic.ts:2464` (leg `:2511`); asked at `EmploymentLogic.ts:2377`; module sets `hasLedgerRows`/`advanceOwed` (`:2323`, `:2334`); `Business.ts:381–400` (`openingAdvance`, `openingAsked`); row `panterasbox-lounge/…/idea/business.yaml:394`; `postOpeningOrdersImpl` hangs on it | **deleted** (W10). The opening orders stay: posted once at the house's first stand-up, out of its coffers, on `Business.openingAsked` (answered; vetoable) |
| 4 | the window — `mint` to a lending bank, and its `drain` | `BankingLogic.ts:995` (`:1010`), `:1026` (`:1039`); `ContractLogic.ts:2416`, `:2427` | **stays, shut** (`reserve.windowOpen` 0 throws at `:1004`). Not touched |
| 5 | **the Governor's override** — `mint` into a named account | `BankingLogic.ts:1058` (`:1072`); `ReserveOverrideController.ts:53` | **stays: the one door.** Seat checked in the logic (`assertGovernorSeat`, `:168`) |
| 6 | the Governor's retirement — `drain` | `BankingLogic.ts:1091` (`:1113`) | stays |
| 7 | test mints | `BankingLogic.ts:2578` (`issueCashImpl`, `:2590`), `:3569` (`mint`, `:3579`) — `@TestOnly` | stay; the only way a unit test funds anything after W6 |
| 8 | drains on their own | `:3594` (`recordShrinkage`, destroyed coin), `:2945` (boot audit write-off), `:3617` (`drain`, the energy pack's intertie, `PowerLedger.ts:1593`) | stay; each makes the total **smaller** and is a line |
| 9 | a wage short of funds draws a working-capital loan | `EmploymentLogic.ts:2538–2560` (`ContractApi.issueLoan` rung 2) | unreachable for a house on coffers (no bank of its own); kept for a company |
| 10 | a worker who is not a player is opened an account at the payer's bank | `EmploymentLogic.ts:2650` (`ensurePayableWorker`) | that arm **deleted** (W2): nobody but a player or a house has an account (D6) |
| 11 | an NPC born holding a card is opened an account | `lib/npc/Patron.ts:273` (`takeUpCards`) | **deleted** with its card-making: their supper is a returned line out of their house's coffers (D6; answered, vetoable) |
| 12 | a gig's payee or a board's holder with no account is opened one | `ContractLogic.ts:399`, `:1487` | through the payee rule (D6) |
| 13 | a branch's till is floated from its own account | `BankingLogic.ts:837` (`floatTillImpl`) | stays; passes the gate as the engine's (D5). ⚠ It is the one thing that will make *elsewhere* large (D12) |
| 14 | an appropriation | `BankingLogic.ts:1128` | stays, and is how the treasury is spent. Its `reconcilePerpetual` call goes (W10); its right is `minister` (D5); a source that is another ground's coffers is refused in the approved words |
| 15 | **the freeze** | `BankingLogic.ts:2335` (`frozenReasonOf`), asked at `:1866`, `:2046`, `:2386`, `:4018`, `:4114` | reads `estateStateOf`, which answers `active` while the clocks are off (D10) |
| 16 | **the escheat** | `PlayerLogic.ts:~487` (`touchEstate` → `escheat`, `:~540`); touched from `BankingLogic.ts:2098` (`touchEstateOfAccount`) and `EmploymentLogic.ts:~1632` | never reached while the clocks are off: `touchEstate` returns on `state !== 'escheated'` |
| 17 | a house closes when every keeper is 30 days gone | `EmploymentLogic.ts:1600` (`closedSignImpl`, clock at `:1620`) | **untouched** — this is the counting the requirements say not to disturb. It reads `absentForDays`, never `estateStateOf` |
| 18 | a seat vacated after 14 days | `PlayerLogic.ts:~512` (`employment.absenceVacatesAfterDays`) | untouched |
| 19 | the member count | `PlayerLogic.ts:388` (`activeMemberCount`, reads `estate.dormantAfterDays` at `:392`) | left to build-2 (it counts accounts there). Its only money reader, #1, is gone |
| 20 | payroll arrears — work done and owed | `Business.addPayrollArrear`, `EmploymentLogic.ts:2436`, `:2615` | cannot arise for a house on coffers (D9); kept for a company |

`lint:no-authored-faucet` (`scripts/check-no-authored-faucet.ts`) allowlists `reconcilePerpetualImpl` and `windowAdvanceImpl`
today. W10 removes the first and adds the four retired keys and `openingAdvance:` to what it counts.

## Census 2 — every reader of a house's account, and how it finds coffers

**One rule (D2):** `operatingAccountOf(business)` answers the business's own account when its row authors `banksAt` (a
company, as shipped), and otherwise **the coffers of the ground its path lies on** — `ParcelApi.coffersOf(business
path)`: the covering parcel, then each `parentParcel`, first row that states coffers; a row that cites another ground's is
followed once (D3). A ground nobody was given (untitled) has none: the seam throws, and a house there hires nobody and sells
nothing (fails closed, as a premises with no water source does). Every reader below already goes through the seam, so each
changes by **not changing**.

| reader | where | note |
|---|---|---|
| wages at shift end; `house payroll` | `EmploymentLogic.ts:2430` (`payHouseWageImpl`), `:2492` | D7, D9 |
| piecework | `:2797` | as wages |
| the house card dealt to a hand | `:1390`, `:1418` | the card links the coffers; the gate is what bounds it (D5) |
| the roster's stand-up warm | `:3112` | |
| tips' house split; the tab settle | `:5228`, `:5257` | |
| a sale at any priced counter | `lib/commerce/PricedOffer.ts:354`, `:406` | payee = coffers; the tax leg → the treasury, as today (D8) |
| the shop buying from a seller | `lib/retail/Stock.ts:1136` (`payTerms`) | a seat's duty: stock |
| consignment: commission and payout | `lib/retail/ConsignmentShelf.ts:691`, `:642` | |
| the keeper's restock orders | `lib/behavior/restocks.ts:492`, `:633`; pack `trade-shopkeeping/src/behavior/stocks.ts:159` | escrow held from coffers: *held for a posted job* |
| a gig posted as the house | `ContractLogic.ts:1029` | |
| a board's fee payee | `ContractLogic.ts:393` | |
| a contract party that is a business | `ContractLogic.ts:2016` | |
| loans between houses | `ContractLogic.ts:2315–2316` | lending is shut; a house on coffers has no bank to lend |
| `house draw` | `HouseDrawController.ts:48` | a company's. At a house on coffers: the approved pointer to `coffers` (W9) |
| `house book` · `pnl` · `payroll` | `HouseBookController.ts:72`, `HousePnlController.ts:20`, `HousePayrollController.ts:52` — these read `primaryAccountIdOf(house.getAccountPath())`, **not** the seam | W9 routes all four through one read that answers the same pointer |
| `wallet use house` | `WalletUseController.ts:117` | links the coffers; bounded by the gate |
| an appropriation's payee | `BankingLogic.ts:1165` | |
| a bank branch's own account | `BankingLogic.ts:783` (`resolveBranchAccountImpl`, by `getAccountPath()`) | W1 routes it through the seam |
| a locality's treasury | `platform/idea/Locality.ts:426` (`resolveTreasury`) | read: a `treasury` Business through the seam, so a locality's treasury on coffers needs no code |
| what a ruined good costs its house | `ConditionLogic.ts:651` (`primaryAccountIdOf`) | W1 routes it through the seam |
| an estate's house | `PlayerLogic.ts:584` | clocks off; a house on coffers has nothing of its keeper's to pass |
| **packs:** the power utility | `energy/src/idea/PowerLedger.ts:1266`, `:1292`, `:1409`, `:1490`, `:1561`, `:1878` | Stage B: read, drive-touched |
| the travel network | `tpa/src/lib/FastTravel.ts:1383`, `:1404`, `:1494` | Stage B |
| the Exchange | `exchange/src/idea/Exchange.ts:92`, `:134`; `:108` (`ensureCorpoTreasury`) | Stage B; the corporation's share of a fee is *elsewhere* (D12) |
| the land book | `residence/src/idea/PlatBook.ts:343` | no lots in the alpha's places |
| the assay office | `trade-mining/src/lib/Assaying.ts:270` | none in the alpha's places |
| the test market | `test-fixtures/src/city/market/thing/MarketStalls.ts:255`, `:309` | keeps `banksAt`; funded by test mints |

**The distributor chain** is rows on this seam: the bar's keeper posts a supply bounty (escrow from the lounge's coffers);
a Market Street shop's sale lands in the shop's account, which is the same coffers once its claim cites them; the
carrier's carter is paid from the same. Inside one set of coffers every one of those is a returned line (D7).

## Census 3 — every path that takes money out of coffers

All pass `clearCoffers` (D5) because it is the only way to obtain what `postWithin` now requires. *Coffers* here includes
the treasury's account. Money arriving (a sale, a `put`, `reserve override … to <place>`) needs no right.

| path | door | right it declares |
|---|---|---|
| `coffers take` · `coffers pay` · `coffers move`, at once or at `coffers yes` | `coffersTake`/`coffersPay`/`coffersMove`/`coffersAnswer` (new) | `holder` |
| `treasury appropriate` | `appropriateImpl` | `minister`: the source is the treasury and nothing else |
| a player's wage at shift end (from the shift's hold) | `escrowMoveImpl` `escrow-release` | `engine: shift-end` |
| holding a shift's wage; extending it | `escrowHoldWithin` | `engine: shift-hold` |
| a wage or payment to somebody who is not a player | `payWageImpl`, `payTermsImpl`, `settleLegs` | returned: takes nothing out (net 0), recorded as `engine: returned` |
| stock bought over a counter by a purchasing seat's card | `settleLegs` | `seat: stock` |
| a restock order's escrow; a gig posted as the house | `escrowHoldWithin` | `seat: stock` |
| the shop buying a good from its seller; a consignor's payout | `payTermsImpl` | `seat: stock` |
| sales tax on a sale the coffers received | `salesTaxLegs` | `engine: sales-tax` |
| a bank fee's legs; a till float | `feeLegsImpl`, `floatTillImpl` | `engine: bank` |
| a power bill; the intertie's drain | `payTermsImpl` (`utility`), `drain` | `engine: utility` |
| the newcomer's 50; money owed and paid later (out of the treasury) | `disburseImpl` | `engine: arrival` |
| damages a house pays | `indemnifyImpl` | `engine: damages` |
| a parcel retired with coffers in it | `coffersMove` | `engine: title` |
| **everything else** — `bank transfer`, `bank withdraw`, `pay <person>`, `tip`, `house draw`, a loan, an escheat | `transfer`, `withdraw`, `settleLegs`, `payDrawImpl`, `advanceImpl`, `escheatImpl` | **none → refused** |

---

## ⭐⭐ New substrate

| # | thing | ledger |
|---|---|---|
| 1 | `ParcelRecord.coffers`, `coffersServe` + `ParcelApi.coffersOf` / `citeCoffers` | **reuses** the premises-citation family (`feeder`, `waterSource`, `wasteSink`, `amenities`; P37) |
| 2 | `Account.coffersOwnerFor` / `isCoffersOwner` / `LAND_BANK_INSTITUTION` | **reuses** `lib/banking/Account.ts` and the owner-prefix convention (`corpo:`, `till:`, `contract:`) |
| 3 | `CoffersRight` (`lib/banking/CoffersRight.ts`) and `clearCoffers` in `BankingLogic` | **genuinely new.** Searched: `assertGovernorSeat`, `requireBooksReader`, `frozenReasonOf`, `cardDeclines`, `AccessApi.can`, `payrollImpl`'s `not-keeper`. Each asks one door's question; none is at the chokepoint, none records by what right |
| 4 | `BankingApi` statics: `coffersOf`, `coffersBook`, `coffersPut`, `coffersTake`, `coffersPay`, `coffersMove`, `coffersAnswer`, `fourSums`, `receivingAccountOf` | on the existing Api; no `CoffersApi` |
| 5 | `coffers-ask` document kind | **genuinely new, and the owner's question before `/build` (P1):** `Vote` (*one substrate for every vote*) could hold it with a third electorate value. Turned down because a vote counts ballots by account and may be secret, and this is one named member's recorded yes that the gate reads back. A hire's `awaiting` and a bill's `second` were the other shapes read |
| 6 | `LedgerLeg.toParty`, `LedgerEntry.right` | two fields on existing classes |
| 7 | `User.arrival` | one field on the existing account document |
| 8 | the shift's set-aside | **reuses** the escrow family (`escrowHold` / `release` / `revert` / `close`) with id `shift:<house>:<worker>`; `Employment.heldThrough`, one field |
| 9 | seven controllers and the `coffers` view | the command sheet's |
| 10 | rows: the Land Bank organization, the Comptroller's office, the treasury's title, two settings, the kind, the reasons, five Acts' lines | content |

No new mixin, class on a Stuff, hook, registry, event or collection. **Removed since the first draft:** the setting that
named *the Compact's ground*, the second pot, and the dependency on build-2's `ParcelApi.sameHolder`.

---

## ⭐⭐⭐ The surface, by kind

**Api statics** (all `BankingApi` → `BankingLogic`; none takes a world object first):

| static | gate | P34 whose state · P35 kept current by · P36 cost |
|---|---|---|
| `coffersOf(path): Promise<CoffersView \| null>` — whose, where banked, what waits, and (to a member) what it holds | Public; the amount and the asks are released only inside `requireBooksReader` | the parcel's citation, the account, the asks · the citation write, every posting, each ask's turn · one trie walk, one cached balance, one folder of open asks |
| `coffersBook(extent, opts)` | `FromModule` the two read controllers; members re-asked here | the owner's ledger rows · append-only · the indexed `entriesFor` per account |
| `coffersPut(extent, amount, why)` | `FromModule(CoffersPutController)` | — |
| `coffersTake` · `coffersPay` · `coffersMove` | `FromModule` its controller; `assertNotFromEval` | — |
| `coffersAnswer(extent, n, yes)` | `FromModule(CoffersYesController, CoffersNoController)`; `assertNotFromEval` | — |
| `receivingAccountOf(key \| place)` — where money sent to a person, a house or a place lands | `FromModule` the reserve and treasury controllers | the seam's and the parcel's · as `coffersOf` · one walk |
| `fourSums(currency)` | `FromModule(ReserveSupplyController, ReserveDashboardController)`; the Governor's seat | every account and every coin · every posting, every coin's setter · D12 |

`ParcelApi.coffersOf(path)` (sync, the `wasteOf` shape) and `ParcelApi.citeCoffers(extent, value, serve?)` (gated
`ParcelApiCallers`, as `citeFeeder`).

**Mixin methods.** None new. `Business` loses `getOpeningAdvance` / `setOpeningAdvance`; `getBanksAt()` may answer `''`.
`PatronMixin` loses `ownAccount`, `spendsTheirOwn`, `takeUpCards`.

**Value types.** `CoffersRight`: `{ by: 'holder'; ask: string | null }` · `{ by: 'minister' }` ·
`{ by: 'seat'; duty: 'stock' }` · `{ by: 'engine'; cause: … }`. Built only inside `BankingLogic`'s doors.

**Documents.** `coffers-ask` at `<extent>/coffers/asks/<n>`, `filed: kept`, readers the committee **in the write that
creates it** (P33): `n`, `what` (`take` | `pay` | `move`), `amountMinor`, `why`, `payee`, `bank`, `asker`, `askedAt`
(real ms) and `askedAtS` (game s), `state` (`waiting` | `done` | `refused` | `withdrawn` | `lapsed` | `void`), `answeredBy`.
A document and not an Idea: a record with no behavior, addressed by path, its turn the store's (`DocumentApi.keptTurns`).

**Fields.**

| field | host | empty on | P38 — who writes, who holds what it names, where asked |
|---|---|---|---|
| `coffers: '' \| 'own' \| <extent>` | `ParcelRecord` | most rows — authored data | a claim in a pack, or the holder by `citeCoffers`. A path names **another holder's money**: honored only when the cited row lists the citer in `coffersServe` — asked in `coffersOf` at every read, never trusted from the write |
| `coffersServe: string[]` | `ParcelRecord` | nearly all | on the cited ground's own row, so only its holder's pen writes it |
| `right: string` | `LedgerEntry` | rows debiting no coffers | `postWithin`, from the clearance; never a caller's string |
| `toParty?: string` | `LedgerLeg` (→ the row's `toParty`) | legs between accounts that say who they are | the three doors of D7 |
| `arrival: { paidAt, owedMinor }` | `User` | — | the arrival door; keyed by account |
| ~~`heldThrough`~~ | `Employment` | — | **not built** (W7): what is held says it |

**Retired.** `BankingApi.reconcilePerpetual`, its logic and impl, `PerpetualReconcile`;
`ReserveDashboard.perpetualOutstanding` / `moneyPerActiveMember`; `ContractApi.issueNote`, `ContractApi.openingAdvance`,
their impls, `arrivalNotes`, `IssueNoteResult`, `dischargeNote`, `onWageLanded`, `recoverNote`, the `note` and `opening`
rungs, `dischargeOnFirstWage` / `dischargeAfterGameDays`; `hasLedgerRows`, `advanceOwed`; `Business.openingAdvance`;
`ensurePayableWorker`'s NPC arm; `Patron`'s three members above; `appropriate`'s `fromOwnerPath` as a free source (it
becomes the argument that is refused); four `AppSettingKeys`; the treasury book's *opening advances outstanding* line; the
Arrival Note's chronicle line, deed credit and told line in `EmbodyController`. No shim (P22): every money collection is
`reset: wipe`, and the world is reset at deploy.

**The command layer** (views are Stage B):

| typed | controller (`platform/idea/cmd/banking/coffers/`) | asks |
|---|---|---|
| `coffers` | `CoffersShowController` | `coffersOf(here)` — what it holds, today's lines, the returned sum, what waits |
| `coffers book` | `CoffersBookController` | `coffersBook` |
| `coffers put <amount> "<why>"` | `CoffersPutController` | `coffersPut` (card, else coin) |
| `coffers take <amount> "<why>"` | `CoffersTakeController` | `coffersTake` → done · asked · refused |
| `coffers pay <person> <amount> "<why>"` | `CoffersPayController` | `coffersPay` |
| `coffers yes <n>` · `coffers no <n>` | `CoffersYesController`, `CoffersNoController` | `coffersAnswer` |
| `coffers move <bank>` | `CoffersMoveController` | `coffersMove` |
| `reserve override <amount> to <who or place> "<why>"` | `ReserveOverrideController` (ships) | `resolvePayee` widened (D13), then `receivingAccountOf` |
| `treasury appropriate <amount> to <target> [from <place>]` | `TreasuryAppropriateController` (ships) | N4 |
| `house draw` · `book` · `pnl` · `payroll` at a house on coffers | the four shipped controllers | one read on the seam that answers the pointer (D15) |

Afforded where `bank` and `wallet` are, category `banking`. `take`, `pay`, `move`, `yes`, `no`: `agents: refused`.

**Names.** *coffers*, *Land Bank*, *Comptroller* are the requirements'. `right` on the ledger: no collision. The kind is
`coffers-ask`; `yes`, `no`, `move`, `put`, `take`, `pay`, `book` as subcommand words — ⚠ `lint:subcommand-words` holds a
count of distinct words (49 at the court build); W5 and W6 check which of these are new and a rise is the owner's.

### P10–P13, item by item

| item | P10 | P11 | P12 | P13 |
|---|---|---|---|---|
| `ParcelRecord.coffers`, `coffersServe` | `parcels` | `coffersOf` decides; callers ask the seam | `powerPayer` is *who pays power*, a person; this is *which account pays everything* | *what a premises has or cites* |
| `Account` statics | vocabulary | — | none | *the home of account ids and sentinels* |
| `CoffersRight` / `clearCoffers` | the right is on the ledger row | the point of it: no caller asks *is this coffers* | `frozenReasonOf` asks *may this owner pay at all*; this asks *by what right* | the ledger's chokepoint |
| `coffersPut/Take/Pay/Move/Answer` | — | one door each; the returned case is the chokepoint's | `transfer` moves between accounts the actor holds; these are the doors whose source is ground's | accounts are `BankingApi`'s |
| `receivingAccountOf` | — | it **is** the one place that asks what the destination is | replaces `primaryAccountIdOf(x) ?? ensureVenueAccount(x)` at five sites | the same |
| `fourSums` | — | — | `reconcile` proves coin + accounts = supply; this says whose | the same |
| `coffers-ask` | a document | — | P1 above | a record under the ground it asks of |
| `LedgerEntry.right`, `toParty` on a leg | `bank_ledger` | — | `memo` is free words; `actor` is who | *one leg of a posting* |
| `User.arrival` | `users` | — | replaces the note's contract row | *an account* |
| `Employment.heldThrough` | the worker's record | — | `onShiftSince` is the start | *one seat held by one person* |

**P17.** No new event. A member is told of an ask, an answer or a lapse by the inbox's notice to named people.

---

## A shared mechanism changed — its consumers

- **`operatingAccountOf`** — Census 2. The drive touches a sale (3), a wage (5), a restock (2), a tax leg (3), the power
  bill (2, overnight); Stage B adds one travel fare and one bank fee as smoke.
- **`postWithin`'s signature** gains the clearance: 36 sites in `BankingLogic` (`grep -cE
  "postTransaction\(|postWithin\(|payOutCoin\("`). The conservation property test runs over them and is extended.
- **`estateStateOf`** — read by `frozenReasonOf`, `touchEstate`, and the heir check (`PlayerLogic.ts:~556`). Not by the
  house's closed sign or the member count.
- **A class loses members that decided where it lives in a walk:** none. `Patron` loses an account, not a composition.
- **A value moves off rows (P20):** `banksAt` leaves the launch rows. Row-level readers: `lint:shopfronts`,
  `lint:counters`, `businessesUnder` — W9 reads them first.
- **Tests about the old form:** 36 test files name a retired faucet or the estate's dial; the wire harness's arrival
  (`packages/wire/src/harness/session.ts`, `world.ts`), twelve `*.dirty.wire.test.ts` drives and five e2e walks among
  them. Listed by `git grep -lE "issueNote|openingAdvance|reconcilePerpetual|arrivalPrincipal|stagedFloat|moneyPerActiveMember|Arrival Note|test-arrive"`.
  `economic-bootstrap` is *about* the old form: rewritten as this build's drive. Tests that assert a worker who is not a
  player has an account fall in W2.

---

## Convergence and divergence

- **C1.** Coffers sit beside a company's operating account; the treasury is now simply the Compact's coffers, at a
  different bank. All are `AccountBalance` rows found by owner key.
- **C2.** A house's money has two homes — a company's own account, or coffers — chosen by one row fact (`banksAt`) behind
  one seam. The survivor is the company's account and `house draw|book|pnl|payroll`, kept on purpose (*player businesses,
  later in the alpha*). **`treasury` and `coffers` are two verbs over one kind of pot**, by the owner's ruling (*one pot,
  with the command it has now*); N3 is where they meet. The owner-prefix accounts (`corpo:`, `till:`, `contract:`,
  `coffers:`) are one class and one collection.
- **C3.** *ask* — new substrate 5.
- **C4.** `treasury appropriate` and `coffers pay` will look like siblings. They are: the first is the Minister's alone,
  with no second yes.
- **C5.** The shift's set-aside is not a contract: it reuses the escrow legs and account and writes no `ContractRecord`.
- **C6.** For api-normalization Part 8: `BankingLogic` gains a fifth subject. Carving is not this build's.

---

## Plan-level decisions

**D1 — Coffers are an account owned by ground.** `owner = Account.coffersOwnerFor(extent)` (`coffers:<extent>`), opened
lazily at `Account.LAND_BANK_INSTITUTION`, which `isRealCustodian` admits. Nothing but a coffers owner may have an account
there. **One ground is different: the treasury's.** `coffersAccountOf(extent)` answers `treasuryAccountIdImpl` when
`extent === TREASURY_PATH`, and `coffersOwnerFor(TREASURY_PATH)` throws, so a second row for it cannot be opened.
⛔ **Because the treasury is not at the Land Bank, coffers code must not assume:**

1. that coffers are at the Land Bank, or at any one bank — read `row.bank`;
2. that a coffers account's owner starts `coffers:` — ask `BankingLogic.isCoffers(accountId)`, which knows both;
3. that coffers are spent by the committee rule — the treasury is spent by the Minister's appropriation and nothing else
   (`minister`, D5), with no second yes;
4. that coffers can be moved — the treasury stays at the Central Bank (Money Act 1.2), and `coffers move` refuses it;
5. that the members of the holding title read the book — the treasury's book is the `treasury` verb's, gated as shipped;
6. that coffers are opened by the coffers door — the treasury opens on its own first touch;
7. that *what the Land Bank holds is not the state's* covers all coffers — it covers every coffers **but** the state's.

**D2 — One seam.** Census 2. ⚠ *No `banksAt`* now means *on coffers* where today it throws. For the owner's eye.

**D3 — Whose coffers.** `ParcelApi.coffersOf(path)`: the covering parcel, then up. Ground somebody was given has its own
unless it cites another; a part inherits unless it says `own` or cites. ⭐ *Re-planned in W0:* *given* is a row with no
`parentParcel` **or one whose holder is not its parent's**. A sold lot keeps its `parentParcel`, so by the edge alone the
buyer's takings went to the seller. And both halves of a citation are cleared when a title changes hands, with every list
that served the ground sold: consent is the holder's (as the power meter's order is). A citation is
honored only if the cited row has its own and lists the citer in `coffersServe`; otherwise the citing ground falls back
to its default and a diagnostic goes to its holder. One hop. *(Answers 7 and 8; vetoable; the default is one line.)*

**D4 — Who may.** *Member* = `CompactApi.isCommitteeMember(person, extent)`. *May ask:* a `player` owner; whoever holds
the `office`; whoever holds an `organization`'s appointing authority; **any member of a `group`** (ruling 3). *Acts
alone* iff the committee's **roll** has one member. ⚠ Counted from the roll, never from who is signed in:
`committeeMembersOf` filters to the connected for an organization (`CompactLogic.ts:~722`), so W6 counts through
`GroupApi` and the chart. All of it is asked in `BankingLogic`, at the ask and again at the yes (P29).

**D5 — ⭐ The one check: `clearCoffers`.**

```ts
// platform/idea/api/BankingLogic.ts — module-private; the only maker of a CoffersClearance
async function clearCoffers(
  kind: LedgerKind,
  legs: readonly LedgerLeg[],
  right: CoffersRight | null,
  opts?: { dry?: boolean },
): Promise<CoffersClearance>
```

`postTransaction(kind, legs, opts, right)` calls it before entering the currency's section; `postWithin` requires the
`CoffersClearance`, a private class, so there is no other way to the rows. It:

1. Nets the legs per account. A coffers account (the treasury included) whose net is ≥ 0 needs no right.
2. For one whose net is < 0, checks `right` against **who is acting**, read in one function, `actingParty()`:
   `{ key, isPlayer, forced, system, agent, played, codePath }` from `getActor()`, `PlayerApi.isAvatarStuff`, the command
   stack's `forced`, `actingSystem()`, `getActingAgent()`, the root's played mark, `getActingCodePath()`.
   - `holder` — a player, not forced, no agent, played; may ask (D4); if the roll has more than one, `ask` names a
     `coffers-ask` that a **different** current member is answering yes to in this same call, for this amount, payee and
     extent; never the treasury.
   - `minister` — the actor holds `minister-of-finance`; the debited account is the treasury and no other.
   - `seat: stock` — the actor holds a seat whose `purchases` covers a house on this ground (`EmploymentApi.buysFor`),
     and every leg's far end is a house's account, other coffers or an escrow account — never a person's account, never
     the cash bridge. *This is what stops a seat paying a colleague.*
   - `engine: <cause>` — each cause checks its own fact (Census 3).
   - none, or one that fails → **`SecurityError`** (the `assertGovernorSeat` precedent, `:168`). This is the backstop.
3. Refuses any debit of an account at the Land Bank that is not its own coffers' posting.
4. Returns what `postWithin` stamps on each debiting row: `right`.

**Worded refusals are the doors', asked of the same function.** `settleRefusalFor` (`:2355`), `coffersTake`, `coffersPay`,
`coffersMove`, `coffersAnswer`, `appropriateImpl` and `clockImpl` call `clearCoffers(…, { dry: true })` first and throw the
approved line's `Refusal`. Those `Refusal`s need rows, so they land in Stage B; the backstop lands in Stage A.

**To tell a script from a person later:** `actingParty()` gains one field and `holder` and `seat` one line each. No door
and no caller changes, because no door passes who is acting. The row's `actId` already joins to the act; W3 checks that
the act's record keeps `forced` and the agent's mark, and adds them there if not. ⛔ No script permission, allowance or
support is built.

**D6 — Nobody but a player or a house has an account.** `receivingAccountOf(key)`: a player → their primary (null: coin,
as now); a house → the seam; anybody else → **the coffers of the ground they work on** (their employer's through the
seam; with no employer, the ground their own path lies on). The mirror for paying: somebody who is not a player pays out
of the same coffers, and that clears with no right only when it comes straight back (D7) — so the bar's people eat at the
bar and buy nothing next door. `Patron` (`lib/npc/Patron.ts`) loses its own account and cards.

**D7 — Out and straight back is one ledger line whose two ends are the same coffers.** When a door finds payer and payee
are one account it posts a leg with `from === to` and `toParty: <who>` *(W2: one field, not a `returnedFrom`)*. `assertConserving` admits `from === to`
**only** with `toParty`; `clearCoffers` only on coffers. The row has its own `txId`, kind, category, `actor`,
`actId`, `toParty` the returned party, `right: engine:returned`. It moves no balance and no supply: it conserves by
arithmetic and clears at a balance of zero. `coffers` sums the day's by category; `profitAndLoss` skips them. Callers name
payer and payee and never ask whether they are the same (P11). *Turned down:* two legs through a clearing account.

**D8 — The sales tax** is untouched: it lands in the treasury, as today. One change: a charge whose payer and payee are
one account carries no tax legs (answer 17).

**D9 — The shift's wage is set aside before it starts** (confirmed). For a paid, time-basis seat held by a **player** at a
house on coffers:
- **`clock on`** (`clockImpl`, `:~3697`): `escrowHold` `rate × S` from the coffers into
  `escrow:contract:shift:<house>:<worker>`; stamp `heldThrough`. Cannot → the approved line; no shift.
- **While it runs:** `S` is one hour (the owner, N1). The roster tick sets the next hour aside before it starts. ⭐ When the
  coffers cannot cover it, **the hour already held is theirs to work**: one wake is arranged, for that worker alone, at the
  moment the held time is used up. There the coffers are asked once more; filled meanwhile, the shift goes on, and if not it
  ends, with the approved line, paid for exactly what was held. A shift never runs past what is set aside.
- **At its end:** `offTime = min(now, heldThrough)`; `escrow-release` the hours worked to the worker (their account, or
  coin from the hold account); `escrow-revert` the rest; `escrowClose`. (`heldThrough` is derived from the hold; no field.)
- **A restart mid-shift** loses nothing: the hold is a `bank_accounts` row and ledger legs; `onShiftSince` and
  `heldThrough` are the worker's record; the game clock does not run while the server is down (verified).
- **Somebody who is not a player** sets nothing aside: a returned line at shift end, which clears at zero.
- **On the board:** the openings read (`:~3861`, `:~3994`) and the help-wanted sign ask one predicate — *can these
  coffers set aside one hour at this seat's rate* — and print the requirements' line when not.
- **A gig** already holds its reward at posting (`ContractLogic.ts:1177`). Both count as *held for jobs*.

**D10 — The clocks are off by their own switch**, read in one place, `PlayerLogic.estateStateOf` (`:477`): off →
`'active'`. That silences the freeze and the escheat and touches neither `estate.dormantAfterDays` (still read by the
house's closed sign and the member count), the 14-day vacancy, nor a return's reclaim. ⚠ An unseeded key reads as **off**.

**D11 — Once for an account.** `User.arrival`. At commit (`EmbodyController` step 5c): no `paidAt`, not a guest →
`BankingLogic.payArrival(avatar)` → `disburse` out of **the treasury**, right `engine: arrival`. Short → `owedMinor` set,
the approved line, nothing posted. Owed money is paid at that account's next `enter`, and to those signed in when money
is put into the treasury by hand (an override or a `put`; walked over `PlayerLogic.ONLINE`). A second character gets
nothing; the enroll draft asks the requirements' question and, on a sum, `BankingApi.transfer`s from the Compact
character after commit.

**D12 — `reserve` proves the total, in four figures.** `fourSums(currency)`:
- **accounts** — the walk `accountTotals` already makes over the account tracker (`:2761`, *every account is the
  answer*), each row classed by owner key: *coffers* (`coffers:` **or** the treasury — one row, counted once; a test
  holds a world with both kinds and asserts the treasury appears in exactly one class), *with players* (an Avatar's
  identity path), *held for jobs* (`contract:`), *elsewhere* (anything else: `till:`, `corpo:`, a company's, the Central
  Bank's own);
- **live coin** — the stacks `liveCoinOf` already enumerates by the coin's one row (`:2603`), each classed by walking up
  its containers: ending in a player → *with players*; a bank's vault → not added (it is backed by accounts); anything
  else → *elsewhere*;
- **saved coin** — the census `fullReconcileImpl` already takes, split by whose record: an Avatar's → *with players*;
  any other → *elsewhere*.

*Put in* is `SupplyAggregate.cachedSupply`. **No new scan:** two of the three are tracker and index walks the size of
their answers. The third reads every saved record, which `reserve supply` and the boot audit do today and bare `reserve`
does not. The approved line is under `reserve`, so the plan has bare `reserve` take the census too (a Governor's typed
command). If that is not wanted, the honest alternatives are the line on `reserve supply` only, or a running sum of saved
coin kept at capture — a new tracker this plan does not build. → N8.

**What *elsewhere* really holds.** On the first morning: **0**. Then, in order of size:
1. ⚠ **a till float.** The vault starts empty. The first withdrawal it cannot meet moves a round **500**
   (`banking.tillFloatQuantum`) from the branch's house account to `till:<branch>` (`floatTillImpl`, `:837`) — and the
   branch's house is on the treasury's coffers. So *elsewhere* jumps to 500 and the treasury falls by 500, with nobody
   choosing it. It will not *read nearly nothing*. Counting a `till:` account with the coffers its branch pays from
   would keep the figure near zero; the owner has ruled it stands under *elsewhere*;
2. coin in a tip jar; coin dropped, given to somebody who is not a player, or left in a kept room;
3. a corporation's share of a bank fee (`corpo:`), if any fee is charged (see *Not verified*);
4. a company's own account — none in the launch world.

**D13 — `reserve override … to <who or place>`.** One argument, read in this order: a word starting `/`, or `here` → a
**place**; else a member by name, as shipped; else an organization by path or keyword, as shipped; else a place by
`AddressApi.resolvePlace` (a locality's name or address). A person's money lands in their own account. An organization's
lands where the seam says — so *to dave's bar* is the lounge's coffers and *to treasury* is the treasury, with no new
rule. A place's lands in `ParcelApi.coffersOf(place)`; if that ground pays from another's, it lands there and the line
names whose. ⚠ A member whose name is also a place's or a house's word wins, as today; a path is never ambiguous.

**D14 — The second yes.** `coffersTake|Pay|Move` with more than one on the roll files a `coffers-ask` and returns *asked*.
An ask over what the coffers hold is refused at the ask, in the transcript's words. `coffersAnswer(extent, n, yes)`, in
the document's own turn:
- the ask is `waiting`, else nothing to answer;
- **lapsed?** `now − askedAt ≥ 7 days` (real; N2) → `lapsed`, the asker told the approved line. Lapse is **found on
  read** — any member's `coffers`, `yes` or `no` on that ground — with no timer to lose in a restart. ⚠ An ask nobody
  ever looks at again lapses silently until somebody does;
- **`no`** by the asker → `withdrawn`; by another member → `refused`, the asker told;
- **`yes`** by the asker → the approved refusal; by somebody not a member → *You are not a member here.*;
- the asker must still be a member and the title must not have changed hands since → else `void` (N6);
- **the coffers fall short**, or the payee has no account and is not there → the approved line, **the ask stands**
  (`waiting`, nothing recorded);
- otherwise flip to `done` (state before money), post with `{ by: 'holder', ask }`, and on a refused posting flip back.
A member who leaves while **their own yes** was the deciding one changes nothing: the money moved in that call. A
committee that shrinks to one leaves the asker able to `no` their ask and take at once.

**D15 — A company's verbs at a house on coffers.** `EmploymentLogic` gains the read the four `house` controllers use in
place of `primaryAccountIdOf(house.getAccountPath())`; for a house on coffers it throws the approved pointer's `Refusal`.

---

## Host placement

| thing | host | what that claims of the host's other members |
|---|---|---|
| `coffers`, `coffersServe` | `ParcelRecord` | authored data, empty means the default — the `waterSource` shape |
| the coffers account | `AccountBalance`, by owner key | no field on accounts that are not coffers |
| `clearCoffers` | `BankingLogic`, at the chokepoint | every posting is asked; all but coffers debits pass on step 1 |
| `right` | `LedgerEntry` | empty on rows debiting no coffers. ⚠ P6's *share empty*, for the owner: the alternative is a second collection |
| `arrival` | `User` | true of every account |
| how far a shift is covered | nothing stored | derived: what is held ÷ the seat's rate (W7; P2 re-asked) |
| *the house pays from its ground* | the seam in `EmploymentLogic` | `Business` gains no member |
| nothing | `Avatar`, `Character`, `NPC`, `Location`, `Zone` | what a person has an NPC has too: the same doors pay both. That an NPC keeps no account lives in D6, not on the body |

---

## Convention conformance

- **P3** every world's-no is a `Refusal` with a row (Stage B); the chokepoint's backstop is a `SecurityError`; a citation
  nobody honors is a diagnostic; a `from === to` leg with no `toParty` still throws.
- **P4** packs reach coffers only through `EmploymentApi.operatingAccountOf` and `BankingApi`.
- **P5** every controller asks one static and renders.
- **P6** `bank_accounts`, `bank_ledger`, `parcels`, `users`, `contracts`, `holder_snapshots`: all `reset: wipe`. The
  `coffers-ask` kind states `wipedWithAccounts`, as the legislature's votes do, so no kept ask outlives wiped money.
- **P7** coffers are found by walking the parcel trie from the path in hand. No boot entry, no search.
- **P23** a parent's holder cannot reach a child's coffers: a citation needs the child's own `coffersServe`, and a take
  asks the holder of the coffers' own extent. The treasury's extent is its own row under `/compact`, held by the
  Minister's office, so `/compact`'s holder is not its holder.
- **P24** each new write is one posting, one field, or one document in its own turn.
- **P25** no office, bank or ground is a table entry. Two constants: the Land Bank's key beside the Central Bank's, and
  `TREASURY_PATH`, which ships. **Second instance:** a guild's ground gets coffers by one claim line; a locality's
  treasury is a Business on the seam.
- **P28** *an account makes no payments* is also produced by a closed house and a frozen card; both stand.
- **P29** a claim may name anybody's coffers and gets nothing without the other end's line.
- **P30** a book line goes to the connection that asked. **P31** `asker`, `answeredBy` are identity paths the gate reads.
- **P32** a restart loses nothing of this build's: no timer, no queue of its own, no cache.
- **P39** an asker or answerer signed out, asleep or in a circle is told by the inbox and finds it there; under a hood
  the ask shows the name only to members, who are the only readers.
- **P41** a seat buying stock takes title by the shipped sale path (`Stock.ts:~1143`).
- **Gates:** `lint:reason-rows`, `lint:document-kinds`, `lint:no-authored-faucet`, `lint:laws`, `lint:schema`,
  `lint:api-gates`, `lint:controller-gates`, `lint:eval-surface`, `lint:person-keys`, `lint:turns`, `lint:set-scans`,
  `lint:object-verbs`, `lint:lib-statics`, `lint:command-views`, `lint:one-word`, `lint:subcommand-words`,
  `lint:shopfronts`, `lint:counters`, `lint:row-repeats`, `lint:instanceable`, `lint:mixin-clusters`. A ceiling that would
  rise is a stop.

---

## Waves

### Stage A — `packages/server/src/**` and `docs/` only

**Re-checked, wave by wave:** no file under `packages/content`; no `PackLogic`, `PackLayout` or pack reader; no loader; no
`scripts/`. **No new `Refusal` code, no `reason:` literal, no document kind, no setting key, no view** — each would need a
pack row, and `lint:reason-rows` and `lint:document-kinds` would be red without one. That is why the commands, the second
yes and the shift's set-aside moved to Stage B since the first draft. `PackLogic` writes a claim's known keys onto the
row and is not touched: the two new fields default empty. Build-1 changes two lines of
`lib/banking/__tests__/banking-test-harness.ts`; if W1 must teach that harness the Land Bank, it is a two-file textual
merge and nothing more.

**W0 — The ground's citation.** D3. `lib/parcel/ParcelRecord.ts`, `platform/idea/registry/ParcelRegistry.ts`,
`ParcelLogic.ts`, `api/parcel.ts`, `src/schema/parcels.yaml` + `pnpm gen:schema`. *Accepts:* the default for given ground
and for a part; one-hop citation; both ends; retire with a child. *Commit:* `feat(parcel): ground cites its coffers`.
✅ **Done.** Two fields, `coffersOf`, `citeCoffers`, and a `serves:` key on the tracked extents so a sale finds who served
it. *Surprises:* the sold lot above; and `/home/<key>` is covered by the platform's title to `/home`, so a house in
somebody's home would have been paid into the platform's coffers. It has none.

**W1 — Coffers are an account; the treasury is one.** D1, D2. `lib/banking/Account.ts`; `BankingLogic.ts` (opening,
`isRealCustodian`, `isCoffers`, `coffersAccountOf`, `coffersOf`, `resolveBranchAccountImpl` onto the seam);
`api/banking.ts`; `EmploymentLogic.ts:2344`; `ConditionLogic.ts:651`. Misuse from code (an account at the Land Bank for
anything but ground) is a typed throw. *Accepts:* a fixture house with no `banksAt` is paid into its ground's coffers; a
house on ground that cites the treasury is paid into the treasury's one account; the treasury has exactly one row.
*Commit:* `feat(banking): coffers, kept at the Land Bank; the treasury is the Compact's`.
✅ **Done**, re-planned in four places. (1) *Every reader changes by not changing* was wrong where a reader tests `banksAt`
before it asks the seam: a board's fee payee, an appropriation's payee, and the two that take a house's card off somebody
(a seat ended, a death). Each now answers coffers too. The last two do **not** go through the seam: it throws on untitled
ground and lends a new company its advance, in the middle of a death. (2) `resolveBranchAccountImpl` asks coffers and not
the seam, for the second reason. (3) **An escrow's custodian follows the account that funds it**, so a stake out of coffers
would have opened a contract's account at the Land Bank; it opens at the default custodian. (4) `coffersOwnerFor` and
`isCoffersOwner` (both kinds) are private to `BankingLogic`, their one caller, and not statics on `Account`, which
`lint:lib-statics` rightly refused; the constants are on `Account`. `isCoffers(accountId)` comes with its first caller, W3.
*Left for W2, which lists both:* a fee to a board held by an organization that is no house (`ContractLogic.ts:399`) asks for
an account at the payer's bank, so a posting out of coffers on such a board throws until then; and a worker who is not a
player, at a house on coffers, has no account to be paid into.

**W2 — Out and straight back; nobody else has an account.** D6, D7, D8's one change. `lib/banking/Transaction.ts`,
`LedgerEntry.ts`; `BankingLogic.ts` (`receivingAccountOf`, `payWageImpl`, `payTermsImpl`, `settleLegs`, `profitAndLoss`);
`EmploymentLogic.ts:2650`; `ContractLogic.ts:399`, `:1487`, `:2016`; `TipController.ts:117`; `lib/npc/Patron.ts`; the
property test. **First task:** read `settleLegs` for the transfer fee. *Accepts:* a non-player's wage at coffers holding 0
posts one returned row and moves nothing; a tip by transfer to one lands in their house's coffers; one of the bar's people
buys supper at the bar for a returned row. *Commit:* `feat(banking): paid out and straight back is a line`.
✅ **Done**, re-planned in five places. (1) **The fee:** `settleLegs` draws none, so a card at a counter on coffers costs
what it says. `transfer` draws the payer's bank's, so a tip to one of the bar's people, who banked beside the payer until
now, would have begun to cost 2 more: `transferFeeFor` charges nothing into the Land Bank. (2) D6's *through the seam* and
risk 6 disagree for a hand at a **company**: risk 6 is built, and the wage is paid for real into the coffers of the
ground the company stands on. Until W9 the bar is a company, so its people are paid into the lounge's coffers and eat
nothing bought at the bar. (3) The field is `LedgerLeg.toParty` and not `returnedFrom`: it names whoever keeps no account
on **every** such row (a tip, a job's pay), and a leg to itself is admitted only with it. Each door checks the name against
where that person's money lands. (4) **Coin by `give`** has no arrival hook that is safe to use (one on the coin fires on
a restore and a collected jar as well): the verb asks whoever took it to pass it on (`Patron.passOn`, which every NPC has and no player does).
`settle`'s cash leg into a person's hand does the same. Coin they `collect` stays with them, *elsewhere*. (5) A purchaser's
coffers are no house's account, so `cardDeclines`, `ForSale.purchaserOf` and a reissue now ask which house on that ground
they buy for (`BankingApi.standingAccountOf`): a keeper's stock would have been titled to the keeper.
*Surprises:* the quarter-of-the-purse ceiling on supper went with the purse, so they order what they like best at any
price. `/trade/potash`'s ash round pays out of the hand's own account, which there no longer is: **W9 owes it** the seam.

**W3 — The one check, as a backstop.** D4, D5. `lib/banking/CoffersRight.ts`; `BankingLogic.ts` (`clearCoffers`,
`actingParty`, all 36 sites). *Accepts:* Census 3 as a table test — **including** a forced NPC after `wallet use house`
paying a colleague (thrown), buying stock at a counter (passes), `bank transfer` / `bank withdraw` / `house draw` out of
coffers (thrown), an appropriation out of the treasury by the Minister (passes) and by anybody else (thrown).
*Commit:* `feat(banking): money leaves coffers by a stated right`.
✅ **Done**, re-planned in six places. (1) `right` is a **required** argument of `postTransaction` and `payOutCoin`, and
`postWithin` takes only a `Cleared`, so a new site cannot leave it out without a type error; one that says `null` and draws
on coffers is refused by the row writer. The census test reads the source and fails on a site it does not list. (2) No
`dry` flag: the check posts nothing, so W5's doors call it and word its no. (3) Buying a good off its seller and paying a
supplier after a sale are `engine: supplier` and not `seat: stock`: whoever is acting there is the seller or the
customer. (4) The **Governor's retirement** out of the treasury was in no census; it is a right of its own. (5) The
opening advance, the Arrival Note and unclaimed property still leave the treasury, each from `ContractLogic` alone;
**W8 and W10 delete those three causes** with what they serve. (6) No act has a record, so how it arrived (a brain's,
a token's) is said in the ledger row's `right`. `holder` is built and tested through a `@TestOnly` seam, and a ground with
more than one on its roll is refused until W6 keeps the ask.
*Surprise:* read strictly, a seat may not buy a **player's consigned good**: most of its price goes to that player's
account. It is refused, and the owner should say whether that is meant before W9.

**W4 — The four sums.** D12. `BankingLogic.ts` (`fourSums`), `ReserveSupplyController`, `ReserveDashboardController`, the
boot audit's log. *Accepts:* the treasury counted once; a till float shows *elsewhere*; a world that does not agree says
so. *Commit:* `feat(reserve): coffers, players, held, elsewhere`.
✅ **Done**, re-planned in three places. (1) **No `fourSums` static.** The sums are `fullReconcile`'s own (`places`, `found`,
`missing`, `outcome`), so there is one census, one instant and one reckoning; the gate the plan gave `fourSums` is on
`fullReconcile` (the one controller, the Governor's seat), which was open to any code. Coin is read by one function that
the boot audit asks too, and the property test holds the two to one answer after every operation. (2) **The line is on
`reserve supply` and not on bare `reserve`.** A signed-out player's coin is only in their saved record, so the sums read
every record in the world, most of them holding no coin (45 s once, on a loaded box). Bare `reserve` is unchanged. ⚠ The
approved line is written under `reserve`, and the drive's step 14 types it: **the owner's, before W11.** (3) It counts a
moving world, so it counts inside the currency's posting section, and a count that is out is taken again, up to three
times, before it says so.
*No words, and none invented:* too much (the shipped *OUT OF BALANCE* alarm still prints, and the log has the four
figures), and a count that could not be finished (the log alone).
*Surprise:* a shortfall does not survive a restart. The boot audit writes it off, *put in* falls by that much, and the
line says *They agree*.

### Stage B — after the pack move is on master and merged in

**W5 — `coffers`, `book`, `put`, `take`, `pay`.** `BankingLogic` / `api/banking.ts`, five controllers, the view, the
reasons with the approved words, help. One-member ground end to end. *Commit:* `feat(coffers): put, take, pay and the book`.
✅ **Done**, driven on a fresh database (2027-01-01). Re-planned in six places. (1) One read and not two: `coffersBook(path, 'today' | 'all')` serves `coffers` and
`coffers book`, and `coffersOf` stays the public *whose*. (2) **What the coffers are called** had no home. The house where
you stand that is paid from them names them (*Dave's Bar*), else the ground does (*the lounge*), which is how the
transcript has both. ⚠ Until W9 the bar is a company, so it reads *The lounge holds …* there. (3) `coffers` is on
`PersonaMixin` beside `house`, not with the wallet: somebody with no bank may put in coin. (4) More than one on the roll:
take and pay say *Somebody else has to say yes to that one.*, the approved line for a yes to your own, until W6 keeps the
ask. (5) A reason is said after *for* (`GrammarApi.asCause`), and a drink's ledger line is the drink's name and not *a
drink*, both because the transcript has them so. (6) **The seat's rule**: `Business.stockWorth` is what a good somebody is
selling is worth to a house as stock; `worthAsStock`, at the seat's right, is the one place that asks it, and the
`Charge` names the `good`.
*Not driven until W9:* the treasury's ground and ground that cites another's by its row (no launch claim does yet). The
drive reads the same line off a part of Saxonberg; the rest is unit tests.
*Product gaps, none filled with new words:* `coffers book` has no approved layout (when, who and why, how much, and the
act's id); nobody tells a player that they were paid out of coffers; the Minister who types `coffers take` on the
treasury's ground, somebody on ground nobody holds, and an organization's staff who do not head it all read *You are not a
member here.*, or *there*; a person who is not a player cannot be paid, and it says nobody is by that name; the approved
line for `put` tells anybody who puts in what the place holds.
⚠ **`lint:subcommand-words` is red by two** (`coffers put`, `coffers pay`, beside the flat `put` and `pay`), and W6's `move`
makes it three. They are words on the agreed sheet, and its ceiling is the owner's to raise from 80. ⚠ **`lint:wire-content`
is red by one**: this drive stands in the lounge, which is what it is about. Earlier builds' drives of a launch place each
took one; this one is the owner's too (from 147).

**W6 — `yes`, `no`, `move`.** D14. The `coffers-ask` kind row, `coffersAnswer`, `coffersMove`, three controllers, the
inbox notices. ⛔ Needs the owner's P1 answer on the kind; N2, N5, N6 for words and the clock.
*Commit:* `feat(coffers): a second member's yes; moving to another bank`.

**W7 — The shift's wage, set aside.** D9. `lib/employment/Employment.ts`, `Employed.ts`, `EmploymentLogic.ts`
(`clockImpl`, the tick, `settleShiftWageImpl`, the openings predicate), the two reasons and the approved line for a shift that ends unfunded. An hour at a
time, the next set aside before it starts (N1, decided; no longer blocked).
*Commit:* `feat(employment): a shift's wage is set aside before it starts`.
✅ **Done**, re-planned in six places. (1) **No `heldThrough`** (the P2 flag re-asked): what is held, over the seat's rate,
*is* how far the shift is covered, so the money's own record says it and the field could only disagree with it. (2) The
roster tick passes over **assignments**, and a player who clocked on has none, so the tick gained one pass of its own
over who works at each house on coffers (`setHoursAside`): no timer, no scan. (3) Each hour is asked for as the shift's
total up to an hour from now, which is what makes a second look, or a jump over six hours, set each aside once. ⭐ *Corrected by the
coordinator, same day:* built first to end at the tick that could not cover the next hour; an hour held is theirs to work, so it
ends when the held time runs out, by one wake the worker holds (`last-hour:<house>`), arranged again when a stopped world is back. (4) Two doors
of their own, `setWageAside` and `payHeldWage`, and not `escrowHold`: what is held, what there is, and whether the shift
still stands must be read inside the ledger's section, or a pass and a `clock off` at once leave money behind. The right is
`engine: wage`; no new cause. (5) A player with no account who was not there to be paid has it **kept held for them**, not
put on the arrears book, which spendable coffers would not back. (6) A shift saved by a world that stopped is taken up again or
ended as its player comes in (`resumeShifts`), paid what was set aside and no more.
**A company is as it was** (every shipped house until W9): nothing is set aside, arrears and the working-capital line stand.
*Surprises:* a planned stop saves the body on shift and pays nothing, so the shift goes on when its player is back; a world killed
outright does the same, off the save made as the shift began. `lint:openings` held that a waged seat with no `banksAt` cannot
be paid, which D2 ended: it now asks for a bank **or** ground some pack claims, and W9's rows need it so. A seat hired through an ad is still listed with the coffers empty.

**W8 — The newcomer.** D11. ⛔ **After build-2's W5 is on master.** `EmbodyController.ts` step 5c and its told line
(`:765–790`, `:800–808`), the enroll draft machine, `lib/identity/User.ts`, `BankingLogic.payArrival`, `TestHooks.ts:1234`,
the wire harness's arrival. *Commit:* `feat(chargen): fifty once for an account, out of the treasury`.

**W9 — The rows and the doors that point.** The claims: the treasury's own title (`/compact/executive/organization/treasury`,
held by the office `minister-of-finance`, with `coffersServe`); `/world/eternal-city` citing `/world/lounge` and the
lounge's `coffersServe`; the bank's branch and `/system/tpa` citing the treasury. `PackLogic`'s check and `grant` for the
two keys. `banksAt` and `openingAdvance` off the launch rows; the opening orders re-hung on first stand-up. The Land Bank
organization and the Comptroller's office row. D13 (`reserve override`), N4 (`treasury appropriate … from`), D15 (the
`house` pointer), the Land Bank's refusal in `bankForImpl`. *Commit:* `feat(content): the alpha's places pay from coffers`.
✅ **Done**, re-planned in seven places. (1) **The bar's coffers are the bar's own**, and the lounge uses them: its ground is titled at the bar's
own row (`/world/lounge/idea/business`, the same holder), so they are called by it everywhere. Not at its room: the lounge's drain
and its bin ask whether two rooms lie on one parcel, and a premises of its own would have parted them. To undo: one claim and one
key. (2) **The bank's branch and Market Street's utility** each have a claim under the street that cites the treasury. The utility
was in no list: it buys power over the intertie, which leaves the world, and that came out of the bar every night. (3) **Saxonberg
cites the treasury too**: the kind its houses share with Market Street's (`office-appointed`) names no bank now, and its utility is
paid by the treasury every night, so money would have gone from the Compact into a company nobody can draw on. Terminus's houses say
their own bank. (4) **The opening orders** are asked for at each roster pass and not once: with nothing in the coffers there was
nothing to post them out of. They go up when what is there covers all of them, and never from a house that has posted a job
(`ContractApi.openingOrders`; W10 deletes `openingAdvance`, which no row names). (5) **A ride**: a carter paying the travel
network has no player at either end, and by the card rule he could pay nobody but his own ground, so the bar's stock never came. His fare is a
returned line in the street's own book (`comesBackTo`). His seat also says `purchases` now: a trade counter serves a house's
card, and with no purse of his own (W2) he had none to show. ⚠ And nobody but a player has a line at the Exchange, so no carter has
ridden since that build, on master as here, and `eternal-city`'s step 10 could not tell: it looked for a bottle on a rail that is
staged full. Somebody with no line rides on the travel card they bear. He buys and he rides now, and still fills nothing: in the lounge he
finds no way to the bar (#487), so until that is mended the bar's rail is filled by players alone. (6) **`reserve override`** takes `here`, a path, a member or a house; a locality by its
name (*market street*) is not ground and answers *No business or member*. (7) The installer fills both claim keys on a row that says
nothing, as it does a drain.
*Left on a company's bank on purpose:* Pantera's Box Studios (private) and the Exchange (a utility of its own; `corpo:` royalties ride on it).
*Owed by W11:* the older drives that counted on the bar being lent 170 (`front-page`, `eternal-city`, `food-and-drink`) want money put in first.

**W10 — Nothing makes money by itself.** Census 1 rows 1–3 deleted with their tests; D10; `settings/economy/reserve.yaml`,
`treasury.yaml`; `check-no-authored-faucet.ts`; `backdateSnapshots` in the wire harness; and the law:

| Act | clause | change | code bound |
|---|---|---|---|
| Money Act | 1.2 | a third kind of bank; the treasury stays at the Central Bank | `Account.LAND_BANK_INSTITUTION`; `isRealCustodian` |
| | 1.3 | ground may bank at the Land Bank, which serves nobody else; **what it holds is not the state's** | `openAccountWithin`; `clearCoffers` (`minister`, step 3) |
| | 1.4 | *a person, a house, or a piece of ground* | `Account.coffersOwnerFor`; `operatingAccountOfImpl`; `ensurePayableWorker` leaves the clause's `deliberation` |
| | 3.1 | the perpetual and the float go; the Governor's act (now *into a named account or a place's coffers*) and the shut window remain | `overrideImpl`; `lint:no-authored-faucet` |
| | 0.5, S.1 | the member count and its parameter go | — |
| Treasury Credit Act | 3.2; and 3.1, 0.5, S.3 with it | go; a newcomer's article in their place, paid out of the treasury | `payArrival` |
| | 2.1 | an appropriation spends the treasury and no other ground's coffers | `appropriateImpl`, `minister` |
| Estate Act | 1.1, 2.1, the passing | suspended for the alpha, citing the switch | `PlayerLogic.estateStateOf` |
| Title Act | 2.x | ground may have coffers; they pass with it; who may take, and the second yes | `ParcelRecord.coffers`; `clearCoffers` (`holder`) |
| Offices Act | S.n | the Comptroller; named by the Prime Minister, who serves meanwhile | the office row; `CompactApi.holdsOffice` |

*Commit:* `feat(money): nothing makes money by itself`.

**W11 — The drive, the docs, the suite.** `packages/wire/tests/alpha-money.dirty.wire.test.ts`; `banking.md`,
`credit.md`, `employment.md`, `parcel.md`, `char-gen.md`, `governance.md`; `pnpm test` once.

**Without Stage B, Stage A has:** coffers, the treasury as coffers, returned lines, the backstop and the four sums —
reachable only by unit tests. No verb, no worded refusal, no law, and the old faucets still running. ⚠ W2 changes the
running world even so: the bar's people stop keeping accounts as soon as it lands.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| coffers exist | — | — | the claim (W9); the default needs none | the seam, on first use | `PackLogic` checks the two keys |
| `coffers …` | view W5, W6 | the person's commands, with `bank` | — | — | amount a decimal; `why` required, greedy; `<n>` an integer; `<bank>` by `bankFor`'s name rule over institutions with a live branch, plus the Land Bank |
| the set-aside | `clock on` (ships) | ships | the seat's `wageRate`; one hour | the house, by `singleton` (ships) | — |
| the 50 | `embody` commit | — | the Schedule's setting (W10) | — | — |
| the clocks off | — | — | the setting (W10) | `AppApi.setting` | a missing key reads **off** |
| money to a place | `reserve override` (ships) | ships | — | — | ⚠ `target` is `type: string` and required: a two-word place needs quotes or the binder's greedy rule — W9 checks the view |

---

## Acceptance coverage — the drive

All fourteen are the blocking drive. Paces: **instant** · **short** · **staged**.

| # | step | how | waves | pace |
|---|---|---|---|---|
| 1 | the two sums by hand | `reserve override 1000 to dave's bar "…"`; `reserve override 5000 to treasury "…"` | W1, W9, W10 | instant |
| 2 | a night with nobody there | the clock advanced over the roster's hours; returned rows; the bar at 1,000 | W2, W3, W9 | staged (`testharness` clock) |
| 3 | a new person, a gin and tonic | 50 in the pocket out of the treasury; 47; the bar +2.76, the treasury +0.24 | W8, W9 | instant |
| 4 | a second character; send 10 | | W8 | instant |
| 5 | a shift | `clock on`, the clock advanced, `clock off` | W7 | staged |
| 6 | take 200; take 5,000 | | W5 | instant |
| 7 | a second member; take 100 | `group` adds them; *asked*; `coffers yes 1`. Run once with the second member signed out (P39) | W6 | instant |
| 8 | the bar's coffers emptied | `coffers take` the rest; the board's line; a staff shift's returned row at zero | W5, W7 | instant |
| 9 | the treasury emptied; a new person; filled | `treasury appropriate` the lot to a player; arrive, owed; `reserve override … to treasury`; paid | W8 | instant |
| 10 | a restart mid-shift | | W7 | short |
| 11 | a month with nobody signing in | `backdateSnapshots(31 days)` with the world down | W10 | staged — **the tool is owed** |
| 12 | coffers to Goodkin and back | `coffers move goodkin`; `coffers move land bank`; the book reads through | W6 | instant |
| 13 | the Minister; a player at the Land Bank | `treasury appropriate 10 to <x> from dave's bar`; `bank open at land bank` | W9 | instant |
| 14 | after every step | `afterEach`: `reserve`, failing on anything but *They agree* | W4 | instant |

Every checkpoint can fail: 2 if a wage moves a balance; 8 if a player seat is offered; 10 on a second wage row; 11 on any
*frozen* refusal; 13 if either money moves; 14 on a figure out of place. ⚠ Step 14 will read *elsewhere 500* after any
step that withdraws coin past the vault; the drive withdraws none, and a unit test covers the float.

## Test & gate strategy

- **Unit:** the gate's table (W3); the conservation property test with coffers, returned legs and holds (W2, W7); the walk
  (W0); the treasury counted once (W4); the ask's states, with the clock injected (W6).
- **Only the drive proves:** that the launch rows resolve to the right coffers, and the sum after each step.
- **Soak, after merge:** `money-month` re-pointed at coffers; a real night; a real week for a lapse.
- `pnpm test:near` + the touched packs' vitest + the lint family at each wave; `pnpm test` at code-complete and `/finalize`.

## Risks & opens

1. N1 is decided (an hour at a time). Nothing in the new gaps blocks a wave from starting.
2. **A till float takes 500 from the treasury** on a player's withdrawal — the one movement out of coffers nobody chose.
   The owner has allowed it.
3. **36 posting sites** change signature in W3; one that debits coffers with no right throws at run time, not at compile.
4. **A returned row is a new shape on the ledger.** W2 greps every reader of `fromAccount` / `toAccount`
   (`rebuildBalance`, `recomputeSupply`, `profitAndLoss`, the boot audit's repair).
5. **Counting a committee's roll.** The shipped member read is who is signed in, for an organization. Counted wrongly, a
   committee of two with one member away acts alone.
6. **The bar's people and food:** W2 lands the returned supper in Stage A, before the launch rows move. In between, the
   bar is still a company and its people's pay goes to the lounge's own (new, empty) coffers. Coherent, and odd; nobody
   deploys between stages.
7. **A missing `banksAt` now means *on coffers*** for every row in every pack.
8. **Test fallout:** 36 files, twelve wire drives, five walks.
9. **A lapse is found on read.** Acceptable only if a member looks; say if a timer is wanted.

## Collisions

**Build-1 (`build/pack-folders`; 9,815 files, 88 of them kernel source).** Of the files Stage A edits it touches one,
`EmploymentLogic.ts`, one line at `:492`. It changes two lines of the banking test harness (imported by Stage A's tests)
and one each in `AppSettings.ts` and `backend/TestHooks.ts` (edited only in Stage B). W5–W11 are written against the new
layout after it is merged in.

**Build-2 (`reqs/input-and-ownership`).**

| file | build-2 | this build | order |
|---|---|---|---|
| `ContractLogic.ts` `issueNoteImpl`, `arrivalNotes` | W5: keyed by account | W10 deletes both | build-2 first; the deletion wins; once-per-account moves to `User.arrival` |
| `EmbodyController.ts` | W10: `validateNameToken` moves | W8: step 5c and the told line | disjoint; build-2 first |
| `PlayerLogic.ts` `activeMemberCount` | W5: counts accounts | untouched; its money reader goes in W10 | none |
| `BankingLogic.ts` `appropriateImpl`, `cardDeclines` | W5, W12: the act asks the Minister's authority | W3: its right is `minister`, which asks the same office | ⚠ **two checks of one seat in one function.** Whoever lands second folds them into `clearCoffers` |
| `EmploymentLogic.ts` `businessUnder` | W5 | the seam, `clockImpl`, the tick | disjoint |
| `ParcelApi` | W5 adds `sameHolder` | **no longer used** — a citation needs both ends, always | none |
| `lint:no-authored-faucet` | must pass it | W10 edits the script | ours after |

## Owed once the pack move lands

✅ **Paid, 2027-01-01** (`7a456f6368`): the clerk's fixture test, the two cohesion lines, the ungated statics' ceiling, and the
ash round, which pays out of the coffers of the ground its hand works on. ⚠ `payTerms` admitted somebody who is not a
player only to an account of their own, and there are none: it admits them to where money sent to them lands. No other
pack gives one of its people an account, a card or a balance. Green: `transport`, `energy`, `exchange`, `trade-shopkeeping`,
`trade-potash`, `tpa`, `water`, `test-fixtures`.

## Deferred seams

- Lending between places, rent, banks lending against coffers → capital-allocation-slate.
- Seats that spend up to so much, and a script's leave to spend → committee-slate § 9; attach at `CoffersRight`'s `seat`
  arm and `actingParty()`.
- The chair → committee-slate § 9; attach at D4's *may ask* for a group.
- Import money leaving the shop → waits for two holders.
- `BankingLogic` carved by subject → api-normalization-slate Part 8.

## Critical files

`packages/server/src/mud/platform/idea/api/BankingLogic.ts` (`:3119–3300` the chokepoint; `:360–515` accounts; `:882–1230`
the treasury and the reserve; `:1754` `bankFor`; `:2107` wages; `:2193` escrow; `:2335` the freeze; `:2538` tax; `:2603`,
`:2733–2815` coin and the reconcile) · `…/EmploymentLogic.ts` (`:2344`, `:2422–2740`, `:3260–3300`, `:3623–3740`) ·
`…/ContractLogic.ts` (`:1462`, `:2464`, `:2855`) · `…/PlayerLogic.ts` (`:388`, `:477–610`) · `…/CompactLogic.ts`
(`:646–740`) · `api/parcel.ts`, `lib/parcel/ParcelRecord.ts` ·
`lib/banking/{Account,Transaction,LedgerEntry,AccountBalance}.ts` · `api/execution-context.ts` (`:857`, `:976`, `:1022`,
`:1088`, `:1178`) · `platform/idea/cmd/charactergen/EmbodyController.ts` (`:690–810`) ·
`platform/idea/cmd/banking/{bank/BankingControllerBase,wallet/WalletUseController,reserve/ReserveOverrideController,treasury/TreasuryAppropriateController}.ts` ·
`platform/idea/cmd/employment/TipController.ts` · `lib/npc/Patron.ts` (`:217–280`) ·
`packages/server/scripts/{check-reason-rows,check-document-kinds,check-no-authored-faucet}.ts` ·
`packages/content/compact-law/content/law/{money-act,treasury-credit-act,estate-act,title-act,offices-act}.yaml` ·
`packages/content/{panterasbox-lounge,eternal-city,tpa,platform}/pack.yaml` ·
`packages/wire/src/harness/world.ts` (`:1487`) · `docs/subsystems/{banking,credit,employment,parcel,time}.md`.

## Drive record

- **W5, 2027-01-01**, `alpha-money.dirty.wire.test.ts`, a fresh database: 15 of 15 steps, `reserve supply` after each, *They
  agree.* every time. Three runs: the first found a payee printed as a program would print one (`[Avatar …]`), *1606* with no
  comma, and ground called by its zone's name. Of the requirements' fourteen it drives 6, and 7 as far as the no.
  Not driven: the drink's name on the ledger line, which wants the bar on coffers (W9, step 3).
- **W7, 2027-01-01**, the same file, a fresh database: 23 of 23 steps, `reserve supply` after each, *They agree.* every time.
  The requirements' 5, 8 and 10, at the testbed's **toll**: a house with no bank of its own, stood up for it in `test-fixtures`,
  which pays from the testbed's coffers as the bar will from the lounge's. 10 twice: a planned stop, and a world killed outright.
  ⭐ Step 8 again, alone with the two steps that set it up, after the hour already held became theirs to work: on shift 40 game
  minutes in, ended at the hour, paid exactly the hour held. Not driven since: a stop in that last hour (unit tests).
  Not driven until W9: any of it at the bar itself; 5's *from the bar's coffers*; 8's *the bar stays open*, its orders and suppers
  with the coffers at nothing (the toll's keeper working on is driven, and a returned wage at nothing by unit test); and somebody
  dismissed or dead mid-shift, which are unit tests. ⚠ A world killed outright comes back at the clock it last kept, five minutes of ours at
  most, so a shift loses up to twenty-one of its minutes, as the whole world does.

## Master, each time it was merged

- 2027-01-01, 7cc9f93113..8c19116ec2: documents only. Drive and walk untouched, no suite owed. Cost: none.
- 2027-01-01, build-1's `build/pack-folders` at df2a5cb79c, merged before it reached master, on the orchestrator's word: every pack
  file moved into `content/`, `documents/`, `source/`, and about 12,000 files with it. Four conflicts, each my change beside a
  card's new address. When !961 lands, merging master brings the same commits. No drive had run yet, so none is stale.

- 2027-01-01, 8c19116ec2..c4e365652a: the pack move's merge commit (8e3a8f2667, its tree the one merged above) and two documents
  of review questions. Nothing but those, no check owed.

## Answers not yet given, and what is built meanwhile

| asked of the owner, 2027-01-01 | built until they answer | to change it |
|---|---|---|
| may a buying seat buy what a player is selling | yes: only a line the place is short of, never above the usual supplier's price. **Built** | `worthAsStock` in `BankingLogic`, one rule |
| may staff order whatever they like | yes | one line in `Patron` |
| where `reserve` prints the sums | under `reserve supply` | one controller |
| does an ad list a job the coffers cannot pay | yes: an application is read by a person, days later. The sign, `job ads`' openings, `job apply` and the front page do not offer it. **Built** | `considerFor` and `boardAtImpl` in `EmploymentLogic` |
| the line for too much money | *⚠ THEY DO NOT AGREE: 6,000 put in, 6,010 found. 10 too many.* **Built** | words |
