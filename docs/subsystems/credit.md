# Credit — the ladder, the Note, and the estate

> **Status:** built by the economic bootstrap (`build/economic-bootstrap`,
> 2026-09-19/20). This doc is the source of truth for the credit substrate:
> how money ENTERS the world (two lanes and nothing else), how a shop or a
> person borrows it (a ladder of ledger-gated rungs), what a newcomer
> arrives owing (the Arrival Note), and what happens to everything a
> member holds when they stop coming (the three estate states). The
> money mechanics themselves — legs, the floor, conservation — are
> [banking.md](./banking.md); the contract rows the paper lives in are
> [contract.md](./contract.md). This doc is the part that is *finance*.

## The one sentence

**Nothing in this world mints money by authoring it.** `lint:no-authored-
faucet` holds the count at zero. Money enters by two rules a member can
read in the Schedule and predict — the **window** (lane one) and the
**perpetual** (lane two) — and every other zorkmid anybody ever holds
was lent, earned, sold for, or advanced against something.

## The two lanes

| lane | what moves | the rule | who can see it |
|---|---|---|---|
| **one · the window** | `mint` legs, category `window`, ISSUANCE → a chartered bank; `drain` legs back as the bank repays | a bank presents inventory paper (a rung-1 loan) at the window and is advanced its face, at `reserve.windowRatePerYear`, less `reserve.haircut`; every repayment split flows back and the window is repaid pro rata | `reserve` — *window advances outstanding* |
| **two · the perpetual** | one `mint` leg, category `perpetual`, ISSUANCE → the treasury | `reserve.stagedFloat + reserve.moneyPerActiveMember × PlayerApi.activeMemberCount()` (⭐ the staged float holds with nobody active, so a reset world's treasury lends the bar's opening advance at boot — front-page D31; bought once per world, the lane's outstanding being the ledger's); the reserve buys the state's perpetual up to that and **never redeems**; runs on every treasury touch | `reserve` — *the perpetual, held* |

A third hand-typed number exists — `reserve override <n> to <who>
"<why>"` — and it is **recorded**: category `override`, the memo on the
ledger, the total on the dashboard forever. It is the Governor saying
"this once", in writing, and the wire suites fund themselves with it so
that the funding is on the record too.

The **treasury** is `/compact/executive/organization/treasury`'s account at the Central Bank.
The Minister of Finance **appropriates** from it (`treasury appropriate
<n> to <house>`, a real → real `appropriation` leg — the supply never
moves); the state never spends what the rule has not bought.

⭐ A lane's outstanding is a **warmed read**, not a scan: `SupplyAggregate`
carries the same minted/drained sums PER CATEGORY the headline supply
carries in total, kept by the same post. Before that, every treasury
touch and every `reserve` summed the ledger (7.5 s after fifteen minutes
of keeper beats). The ledger is the truth; the lanes are its running
total, rebuilt by `recomputeSupply` like the headline.

## The floor

Every `postTransaction` projects each account's net against its cached
balance before it writes: **no leg may drive a real account negative.**
There is no overdraft anywhere in the substrate — a wage the house cannot
cover is a working-capital draw (rung 2) or a refusal with an arrears
line, never a red balance against no creditor. See [banking.md § THE
FLOOR](./banking.md).

## The ladder

⚠ **The window is SHUT for the alpha** (money-sweep W10; owner,
2026-12-16: bank credit off) — `reserve.windowOpen: 0`. Rung 1 is the
rung the window funds, so `bank borrow … --for stock` is refused
`shut` before any gate is read (worded, until its own line is,
by the no-rate line), and `BankingApi.windowAdvance` throws if reached.
The mechanism below is intact; the Governor opens it with `reserve set
reserve.windowOpen 1`.

A **shop** climbs it; a **person** climbs it the moment they keep a shop
(a rented stall is one). Every gate is a **read of the borrower's own
ledger** — nobody judges.

| rung | who lends | secured by | the gate | the verb |
|---|---|---|---|---|
| **0 · supplier terms** | the supplier | the goods — title stays the supplier's until sale | none | `shelf consign … --ask <price>` at a counter whose `purchasing` is `terms` |
| **1 · inventory finance** | a chartered bank, funded at the window | the goods, with the bank's lien on the pledged counter | `reserve.ladder.termsRequired` **completed purchases**, no defaulted loan *still owed* | `bank borrow <n> --for stock` |
| **2 · working capital** | a chartered bank, from its own balance | unsecured, capped at `reserve.ladder.workingCapitalCap` | `reserve.ladder.loansRequired` rung-1 loans repaid, no default still owed | `bank borrow <n> --for wages`, or the wage seam's automatic draw |

### Rung 0 is consignment grown up

`Stock.purchasing` (`consignment` | `terms`, the counter's authored
policy) decides what a `shelf consign` at that counter MEANS. At a `terms`
counter the consignor's `--ask` is the **price** — what they are owed at
sale — and the **shop sets the ask** (`Stock.priceFor`: a `stocking`
line's rule, or `house price <thing> <ask>`, or the supplier's price ×
(1 + `retail.termsMargin`) until the house prices it). A sale posts
**twice**, one command: the buyer pays the shop's ask (`sales`), then
the shop pays its supplier (`payment`, category `terms`). `look` at the
crate says whose it still is — *held on the farm outfit's terms until
sold; the shop asks eight zorkmids* — and `shelf reclaim` lets the supplier's
hand take an unpaid crate back off a shop's counter: rung 0's
repossession is a query over who owns it. `house book` lists the terms
payable per supplier (Σ over unsold terms listings): nothing is owed
until sale. ⭐ A supplier payment the shop's account cannot cover is
**written as arrears** to the supplier (`ContractApi.writeArrears`) and
shows in `house book` — the debt never vanishes (money-sweep #278). A
`buys` line's bid is taken from the ask **with the unit already in
stock** (`Stock.bidFor`), so selling a unit and buying it straight back
can never turn a profit.

### Rung 1 reads the purchase history

⭐ *"A shop with a clean purchase history"* — the gate counts `payment`
legs OUT of the borrower's account that paid a supplier for goods, in
both the shapes that event takes: a `terms` leg (rung 0 completed at
sale) and a `sales` leg to another house's account (a keeper paying at a
supplier's counter, the same term settled on the spot). The refusal
names the number: *three completed supplier terms are required; you have
two*. The loan is a `loan` row (issuer = the borrower, holder = the
lender, `terms.rung: 1`, `security: inventory` on the pledged counter);
the bank presents it at the window and is advanced its face.

### Repayment is a share of inflow

Every settlement to a borrower's account carries its creditors' splits —
`ContractApi.repaymentSplitsFor` appends them to the `Charge` inside the
same conserving transaction, `repaymentShare` of the inflow (the bank's
own Terms, clamped by `reserve.repaymentShareMin/Max`) — and the row
(read, checked and saved in the row's own turn, `Document.inTurn`, so two
repayments never both read one balance, and neither a sale working out its
share nor the horizon's read writes back over one that landed meanwhile) accrues `(1 + r)^Δyears` stamp-forward (`GAME_YEAR_S = 360 × 86400`; a
game-year is about 85 real days — a real quarter — at the shipped
4.25×; a quoted rate says so, `Terms.describeRatePerGameYear`). No due date, ever: the
row settles when the balance clears, the lien releases, the window is
repaid pro rata. ⭐ **Window money is extinguished, never stranded**
(money-sweep Q4): a repayment's window share is drained from the lending
bank's account as far as it holds it (`windowRepay` returns what it
drained), and whatever the bank could not cover goes back on the row — the
bank's debt to the reserve, drained by the next repayment that reaches
it. Nothing is forgiven and nothing is created. A loan's money moves before
its row is written: an advance that fails returns the window's mint and
writes nothing, so a loan that did not advance is on nobody's book.

### Default is revealed, never scheduled

A loan whose borrower has had **no inflows for
`reserve.defaultHorizonGameDays`** while a balance stands is in default
the moment anyone reads it (`ContractApi.reconcileLoans`): the row flips
to `breached`, the creditor's rule acts — every good on the pledged
counter the borrower owns goes to the lender's own counter — and the
window advance behind it is **drained against the lending bank's
account** as far as it covers it (`drainWindowOnDefault`), the remainder
standing on the row as the bank's debt to the reserve, drained as money
reaches the bank (every repayment to a breached row carries its whole
remainder). The reserve's **default rate**
(`reserve` prints it) is the inflation dial the Governor watches:
window paper that defaulted over window paper advanced.

### ⭐⭐ The record is permanent; the exclusion is not

A breached row **stays breached for good**. The default happened, the
papers keep saying so, and that record is what a credit history *is* —
it is also exactly what a future rating needs, because the two facts a
rating turns on are both on the row: that it defaulted, and whether it
has since cleared.

What lifts is the **bar**. `defaultedLoansOf` counts breached loans that
are **still owed**, so:

- the creditor's claim on the borrower's inflows **continues past the
  default** — the security did not cover the debt and the lender is
  still out of pocket, so the same share keeps coming out of every sale;
- **interest stops at the breach.** The shortfall is a fixed sum to
  clear. A debt that kept compounding would outrun the borrower and the
  lift would be a lift in name only;
- when it reaches zero the row is marked **`satisfied`** — an event, not
  a state change. It is never `settled`: *settled* would erase the
  default, and nothing here erases a deed;
- the reserve's default rate counts what the window is **still** out of
  pocket, so a cured default stops feeding a policy dial with a loss the
  reserve has already got back.

⚠ It shipped the other way for one review round: nothing could repay a
breached row (`recordRepayment` returned early unless the state was
`open`) and nothing cleared the count, so a single default ended a
business's access to credit **permanently, with no way to pay its way
back**. Nobody chose that — it fell out of the gate being a bare count
of breaches, which is how the harshest rule in a system arrives without
an author. **A refusal is only honest if something lifts it.**

### Rates are Terms

A bank that lends posts its rate beside its fees: `Terms.loanRatePerGameYear`
and `Terms.repaymentShare` on its `BankCounter`. A counter with no rate
does not lend. The banking hall's rate board prints the offer in words —
*FIVE PER CENT A GAME-YEAR (A REAL MONTH)*. There is no benchmark object.

## The Arrival Note

A newcomer signs no form and meets no clerk: at `embody confirm` the
machine writes a `note` row (issuer = the member, holder = the treasury,
principal `treasury.arrivalPrincipal`, **rate none**, discharge on the
first wage or after `treasury.noteDischargeGameDays` active, secured by
the balance it funded and **nothing else** — no recourse beyond the
security, no labor ever owed), disburses the principal into their hands
as coin (`disburse` — a withdrawal from the treasury, not a mint; the
coin is in hand before the record is saved, and a claim per member in the
`contracts` queue means two asks at once issue one note), and
files the paper at `/home/<key>/papers/arrival-note` where `cat` reads
it in **words**, no digits. `wallet` lists it beside the balance. The
first wage (`EmploymentApi.payHouseWage` → `ContractApi.onWageLanded`)
discharges it with a message; a touch past the game-days does the same
lazily.

⭐ The former **stipend** — a `mint` at character creation — is gone with
the faucet lint. Every arrival is a loan the arrival never has to repay,
which is the same twenty zorkmids with a different sentence attached, and
the sentence is the point: *no labor is ever owed*.

The **standing facility** is the Note's sibling for a house: a business's
first operating account is advanced **what its own row names**
(`Business.openingAdvance`, whole zorkmids) at no rate (a `loan` row,
`rung: opening`), repaid as a share of inflows. ⭐⭐ **Per house, by name
(money-sweep W10; owner, 2026-12-16):** there is no global dial — a row
that names none opens on nothing, and each house that gets one is an
owner ruling somebody can point at. For the alpha only **Dave's Bar**
names one: 170 (the row says how it was sized). Right after it is lent, the
house posts what its row says it **opens with** (`openingOrders`, a category
and a count of pieces) as ordinary goods orders at the supplier's posted
prices, once — so a reset world's board is not empty while it waits for a
keeper's shift. It is lent on a world nobody has signed in to because the
treasury holds the staged float (above).
What happens when it runs out, and the law behind it, are a later MR's.
⭐ Only a house a **pack ships** is advanced (the row's `sourcePack` stamp): a
business row written in the world opens on nothing, whatever it names.

(It used to be a global `treasury.openingAdvance` of fifty for every
house — a float sized to push shops onto the ladder, which is now shut.)

⚠ **Once, however many ask at once.** A house's account is opened by
whoever touches it first — a wage at shift end, the keeper's order — and
several can in one tick. The advance is serialized per borrower
(`ContractLogic.openingAdvance`'s in-flight map); before that, "already
advanced?" was read before any of them had written, and the Sugar House
took three (sugar drive, 2026-10-19).

## A wage is a loan or a refusal

`EmploymentApi.payHouseWage(business, workerKey, amount)` is the one
seam a house pays a wage through: arrears first; then a rung-2 draw at
the house's bank where its ledger has earned one; else the wage is
**refused**, recorded as an arrear with the worker as creditor by name,
and the proprietor is told why. `house book` lists the arrears; `house
pnl` prints them. Nothing is paid into the red.

## A power bill the account can't cover is arrears (power-utility, 2026-12)

The fifth `contracts` instrument, kind **`arrears`** (`CONTRACT_KINDS`:
`gig · loan · note · unclaimed · arrears`). When the midnight settle finds
a holder's account short of the day's power bill, **nothing posts** and
the whole bill is written as arrears — `ContractApi.writeArrears({
debtorKey, creditorKey, origin, amountMinor, memo })`: issuer the debtor,
holder the utility, `origin` the premises extent, `rung: note`. One open
row per debtor × premises × utility, and each unpaid day adds to it (an
`unpaid` contract event). `ContractApi.arrearsOwed(debtorKey, origin)`
reads it; clearing is the existing `recordRepayment`, **whole**, at the
next midnight the account can cover it (*Terminus Power: arrears paid for
the general store* on the statement).

It is deliberately **not a loan**: no rate, no security, no default
horizon, and it is never a repayment share of inflow. What it does do:

- it is **on the record a lender reads** — `instrumentsOf` returns it to
  both parties (a person sees it on `wallet`, a house on `house book` /
  `bank book`; the utility's operator under **Receivables:**, `arrears:
  the general store, 2.06`);
- it moves the premises into the **first** shedding class when the feeder
  is short ([energy.md § Shedding](./energy.md));
- `power` tells the holder what is owed and when it will be collected.

⚠ **Never a disconnection, never the asset** (Law 2 rule 3, the owner's
choice of *arrears + sheds first* over disconnection). The `contracts`
collection is `reset: wipe`, so arrears go with the nightly reset, as
loans do. This is the charge account's first row kind (credit-slate).

## The stocking rule — the NPC shop that keeps borrowing

A `StockLine` with a `supplier` (a Business path) is **bought, never
cloned**: the reset sweep skips it, and the keeper's `stocks` beat
(`lib/behavior/stocks.ts`) walks to the supplier's counter each cadence
for every supplied line short of par, `wallet use house`, `buy`s the
shortfall (by a keyword that names the GOOD, not the first crate), and —
before buying, when the house holds less than the beat costs — walks to
the house's bank and `bank borrow <shortfall> --for stock`. A refusal at
the window is the ladder working. A line with no supplier is an
**import**: goods from nothing, never money (the malt sack nobody
produces). `pricing: stocking` on a line makes its ask the market-maker's
— `round(base × (1 + e × (1 − onHand/par)))`, `e = retail.stockingElasticity`:
an empty shelf asks half again the base, a full one the base, an
overfull one less. An offer, never an oracle — and the **price index**
reads it.

Every step is the literal verb, on the real road — the keeper walks a
route planned within what her row says she knows (`knows:`, a `go` at a
time; [behavior.md](./behavior.md) § How a brain moves, B107) — with the
house card dealt at hire. The general store's keeper is the shipped exemplar: the
shop floor and the business are `boot:` producers so she stocks with
nobody online; her purchase history is the ladder's first climb.

## A player shop is a rented stall

`stall rent` on the market square mints, for the renter, a counter
(`/world/terminus/city/market/thing/stall`, cloned with the renter's IDENTITY
and persisted under their key — `purchasing: terms` from the seed) and a
house (`/platform/idea/Business/stall`, re-minted from the renter every
time: the authority is them, the bank is theirs, the counter is the one
it operates). `Business.getAccountPath()` reads the identity path, so
two renters are two accounts. The first rent is a `transfer` to the
market's business; `stall give-up` hands back the goods and takes the
counter down. Minimum that makes rungs 0–2 reachable by a player;
franchising and frontage stay with the retail slate.

## The index and the Gazette

`await BankingApi.priceIndex()` reads the counters `reserve.indexBasket`
names — since alpha-places (D21) the four Market Street counters (the wine
merchant's, the greengrocer's, the grocer's and Restaurant Supply's) — ⭐ standing each one up if nobody has loaded it (the scan sweep,
2026-10-14: the basket names its counters, so the index follows the
reference; a counter self-places, so its room comes too) — and, for each `stocking` line, divides the ask by the authored base; the
index is the mean, printed as a whole percentage of base (a hundred is
par). `reserve` prints it to the Governor. **The state aggregates, never
reports**: the Terminus Gazette (`/world/terminus/city/gazette`, a public
publisher on the committee's chart) prints it — its editor's `prints`
beat runs `press post "Prices: the basket stands at one hundred and four
against a base of one hundred" --as /world/terminus/city/gazette --kind
notice` once an edition window of GAME time (`press.indexEditionGameHours`).
Journalism a member can walk the row and check.

## The three estate states

Derived from **absence** and nothing else. `PersistedRecord.writtenAt`
is stamped on every capture; for an Avatar the last capture is its
logout, so the row's clock IS "last seen" without opening the opaque
state. `PlayerApi.estateStateOf(identityPath)`:

| state | when | what it does |
|---|---|---|
| **active** | connected, or the row inside `estate.dormantAfterDays` | nothing |
| **dormant** | absent past the short clock | the account is **frozen** — outflows refused with the reason (withdraw, transfer, draw, a settled charge's payer), credits still land; a seat held is **vacated** (`vacated`, a terminal exit the roster never resurrects; the house card leaves the wallet); a shop kept shows the **closed sign** (`Business.isClosed()`, the counter's `requestAttention` answers `closed`, no shifts run); a login lifts it — what dormancy did stays done |
| **escheated** | absent past `estate.escheatAfterDays` | on the next touch the estate **passes** (below); the treasury holds the balance as **unclaimed property**, a claim the state cannot refuse |

`PlayerApi.activeMemberCount()` — the perpetual rule's denominator — is every
avatar record written inside the short clock, and whoever is online with none
written yet this session: two counts, nothing fetched. ⚠ Between a nightly wipe and
somebody's next save they are online and not counted, so a shortfall is bought a few
minutes later.
**An NPC is never absent**: every read narrows on an Avatar identity
before it consults the snapshot.

> ⭐⭐ **That gate is the one real work item if NPC households ever want
> this machine** (→ [household-lifecycle-slate](../slates/world/household-lifecycle-slate.md)).
> The design there is that **absence and death are one lifecycle with
> different terminal events** — an unfunded retired NPC walks the same
> active → dormant → escheated path, with three divergences: death
> replaces the long clock, **there is no reclaim** (terminal, unlike a
> player's), and **an NPC never names a beneficiary**, so step 3 below
> passes the estate **up the title tree** rather than to an heir. ⭐ That
> last line is the whole answer to the perverse-incentive question
> (*inheriting from parents you can arrange to lose*): the estate reaches
> the market, never the child.

### The touch

`PlayerApi.touchEstate(key)` runs at login (`returning: true`), at every
credit landing on a member's primary (a wage, a settled charge's payee
and splits, an escrow release, an appropriation), and at the roster pass
for every member who runs a house (`EmploymentApi.bringCurrent`, which
also vacates absent holders and writes the closed sign — the roster tick
runs it for every house, `buy` and `house roster` for one). At a return:
the reclaim (below), or the vacancy when the row's clock passed
`employment.absenceVacatesAfterDays`. At any other moment: the escheat,
once, past the long clock.

### The escheat — debts first, then situs up the title tree

`PlayerApi.escheat(key)`, in order, on the avatar stood up for the act
(the login clone with no connection; destructed after):

1. every loan reconciled — a default revealed repossesses;
2. the open Note **recovered** from the balance that secured it,
   `min(balance, owed)`, a `recovery` leg, the row settled whatever was
   there — non-recourse means exactly this. ⭐ The row settles before the
   money moves, here and in the reclaim: two calls at once take or pay it
   once, and money that does not move opens the row again. The ledger has no
   key that says a posting was made, so a crash between the two leaves the
   row settled and the money where it was, never moved twice: a settled
   `unclaimed` row with no `reclaimed` event is one the treasury still owes;
3. player-held titles **transfer** to the parent parcel's owner (or to
   the named **beneficiary**, `wallet beneficiary <player>`, if they are
   themselves active);
4. use-grants revoked — the dorm, a let unit — and the enclosing zone's
   `onUseGrantRevoked` hook fired (a no-op terminal; a landlord zone
   overrides it to do what its own end-of-lease verb does);
5. a house they are the entity of: its counters retired (the goods to
   the room's own shelf), its account passing like theirs;
6. the balance to the treasury by an `escheat` leg, and either on to the
   beneficiary (a `repayment`/`unclaimed` leg) or an **`unclaimed`**
   contract row written — issuer the treasury, holder the member,
   reclaimable forever;
7. `Avatar.escheatedAt` stamped — the idempotence marker.

The estate is **money, titles and seats — never goods**. A member's two
succession facts live on `EstateMixin` (`escheatedAt`, `beneficiary`,
on the Avatar's own record); what they own is kept wherever it lies, by
its container ([furnishing.md](./furnishing.md) — the estate's goods half
retired 2026-11-24), so an escheat moves no thing. Chattel lying in the
world is finders-keepers. Pets and livestock are
not escheated by this build (the pound keeper is the institutions
slate's; a bonded animal's transfer needs the pets consent model).

### The reclaim

On login, an avatar stamped `escheatedAt` has every `unclaimed` row it
holds paid by the treasury to its primary (`BankingApi.reclaim` —
the perpetual reconciles first, so the floor is met; the treasury cannot
refuse), the stamp cleared, and a scene that says the treasury paid.

## The Schedule (the rows this subsystem reads)

`reserve.*` — `moneyPerActiveMember`, `stagedFloat`, `windowRatePerYear`, `haircut`,
`ladder.termsRequired`, `ladder.loansRequired`, `ladder.workingCapitalCap`,
`repaymentShareMin/Max`, `defaultHorizonGameDays`, `indexBasket`,
`windowOpen` (the Governor's, via `reserve set` — and only these).
`treasury.*` — `arrivalPrincipal`, `noteDischargeGameDays`.
`estate.dormantAfterDays`, `estate.escheatAfterDays`,
`employment.absenceVacatesAfterDays`. `retail.stockingElasticity`,
`retail.termsMargin`. `press.indexEditionGameHours`. Every one lives in
`packages/content/platform/documents/settings/*.settings.yaml`; every one is read
by `AppApi.setting` with a code floor that equals the shipped value.

## The two lints

- `lint:committees-are-players` (ceiling 0) — no NPC on a committee; a
  committee is title holders, players only, by arithmetic.
- `lint:no-authored-faucet` (ceiling 0) — no `mint` outside
  `BankingLogic`'s two rules and the recorded override (it matches
  `BankingApi.override(` and `windowAdvance(` too); the retired stipend
  key stays refused by name.

## The Discipline

`finance` (ISCED-F 0412, under `business-admin-law`) is credited on the
giver at every act that puts their name on paper: signing the Note,
`bank borrow` (granted or refused — the refusal is the lesson), reading
a book (`bank book`, `house book`), `wallet beneficiary`. The NPC path
credits nobody; the rule's act credits nobody.

## Deferred seams

- **The dorm's landlord override** of `Zone.onUseGrantRevoked`: the
  grant's revocation alone ends the tenancy (the door refuses the key);
  the room reverts at Katie's `unprovision`. The hook is on `Zone`; the
  dorm is a `Warren`.
- **The beneficiary chain**: a non-active beneficiary is skipped and the
  state holds the estate; chaining onward to their beneficiary is a
  refinement.
- **A stall at boot**: nothing pins a rented counter; it stands from the
  keeper's next `stall`. The closed sign covers the absent keeper's case.
- **Pets, livestock, chattel lying in the world** — see the escheat.
- **Rung 3, the debt market** — the auction slate's.
- **The charge account** (a supplier's invoice on terms — a real tab) — designed as deferred,
  [credit-slate](../slates/society/credit-slate.md) § *The charge account*.

## History — the estate is succession only (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): D9 slimmed
`EstateMixin` to the two succession fields this subsystem reads
(`escheatedAt`, `beneficiary`); the goods half it also carried (every good
a player had title to, wherever it sat) retired. `PlayerLogic`'s escheat
and reclaim and `wallet beneficiary` are unchanged.
