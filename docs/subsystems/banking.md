# Banking — the monetary substrate

> ⭐ **Since the Exchange build (MR !742):** the payment credential an
> account links into is on the person's LINE (the bank writes it directly);
> and a bank's APP (`BankApp`, `bank: <key>`) lends `bank balance`,
> `statement` and `transfer` for its bank from anywhere — cash stays at the
> counter. `BankingApi.bankFor(word, counter)` decides which bank a `bank`
> verb means (`at <bank>`; two apps and no name refuse `bank-which`). See
> [exchange.md](./exchange.md).

> **Status:** built on `feature/banking-build` (phases 1–5). This doc is the
> source of truth for the banking substrate. Sections marked *(deferred)* name
> parked seams.

Banking is **phase 4 ("Money") of the Dave's-Bar track**: the two-tier money
model (physical **cash** vs auditable **account balances**), bridged by a
custodial **bank**, with a single governed-but-logged **central bank** mint.
It mirrors the `lib/standing/` **append-only-log → rebuildable-materialized-
standing** shape (renown / participation / labor) with one hard addition:
**conservation**.

## The money model (the load-bearing decisions)

Money exists in two domains, joined only at the bank:

- **Cash** — `Coin`, a physical `Stackable` `Thing` composing **`CashMixin`**
  (`lib/banking/Cash.ts`, `Mixins.Cash`, narrowed by `MixinApi.isCash`): one
  coin worth one hundredth (⊙0.01), weighing 0.02 g. Off the *governed*
  ledger: a hand-to-hand handover changes *location*, not *total supply*.
  Self-limiting by mass (a stack's `getMass()` is quantity × the piece's
  `massKg`, read by the shipped `LoadBearing` gauge — ⊙500 weighs 1 kg; the
  cap on cash is honest physics, not a rule, and a brake on large cash
  deals the owner kept on purpose).
- **Account balances** — weightless minor-unit balances **derived from an
  append-only ledger** (`bank_ledger`), materialized in a warm cache
  (`bank_accounts`), behind the gated `BankingApi` / `BankingLogic` pair.

`Money` is the amount value-object: integer **minor units** + a currency tag.
It is a *transient settlement quantity* and a *ledger record* — **never a
"worth N" stamped on a good** (Law 1). ⚠ The currency argument is
**required, never defaulted**: a default lets a call site silently assume the
wrong currency, caught (if at all) only at runtime, where a required
parameter turns the whole threading into a compile-error list.

**v1 registers exactly one currency: the ZORKMID.** `credit` was retired
with the currency build — the word belongs to the deferred lending subsystem
(tabs, interest, creditworthiness, insolvency) and to the credit/debit
vocabulary every ledger leg already speaks.

**Money is fiat, not commodity-backed** (decided in the metal chain,
graduated 2026-09). Coin is reserve-issued and conservation-controlled,
*never a worth on a good* — deliberately **not** gold-backed, because
commodity-backing means *mining gold = minting money*, the gold-faucet
the chain forbade. Gold is a commodity and a store of value, not the
currency; mined gold is *sold* for circulated coin like any good. And
**conservation means no unauthorized faucet, not a fixed supply**: as
mining and crafting grow real output the reserve issues to match, by
rule — deflation is prevented by policy, a governance lever, not by
scarcity of metal.

### Currency — the record, and the one place it lives

`lib/banking/Currency.ts` is a **registry** (not a data Idea + catalogue)
holding every currency-intrinsic fact: the list of pieces, the render
vocabulary, the issuer and the one row its coin is cloned from.

```ts
interface CurrencyRecord {
  key: string;            // 'zorkmid' — the durable join
  unit: string;           // render, singular
  plural: string;         // render, plural
  sign: string;           // '⊙' — where a line has no room for the word
  issuer: string;         // the institution that mints it
  governorOffice: string; // whose holder may mint it
  minorPerUnit: number;   // 100 — the zorkmid is stored in hundredths
  denominations: readonly { valueMinor: number; massKg: number; label?: string }[];
  coinRow: string;        // '/platform/thing/issued/Coin' — the ONE row coin clones from
}
```

⭐ **The hundredth (D14, power-utility W0).** Every ledger amount is integer
**minor units — hundredths of a zorkmid**; `minorPerUnit` is a scale within
the one currency (its own unnamed subunit), never a rate to another. An
**authored or typed amount is in zorkmids** — to the hundredth, never
floored (`--ask 2.5` lists at 2.5; the zorkmid rebalance, standing W11) —
and converts once, at its reader, through `BankingApi.money(units)`; a field whose name ends `Minor`
already holds minor. `Money.render()` shows a fraction only
when there is one — *3 zorkmids*, *2.06 zorkmids*; `Money.renderSign()`
(`Currency.renderSign`) writes the same amount by the record's `sign` —
*⊙12*, *⊙0.37* — for a board's fare column and `score`'s money line, the
one rendering both use (first-hour D21); `renderSignFixed()` keeps the
`.00` for the lines that show it (*⊙18.00*). Nothing below a hundredth is
ever stored.

⭐⭐ **One coin, at the ledger's unit** (money-sweep D5, owner ruling Q1). The
zorkmid's list is ONE piece, `{ valueMinor: 1, massKg: 0.00002 }`, so coin
pays **any amount exactly**: there is no change to make, no rounding and no
largest-first payout. ⭐ Coin of one currency in one place is **one purse**,
and what somebody has is **all of it**, in their hands, their pockets and
their bags: `cashStacks` is the one read every payment, count and conversion
asks (#486). A purse in a pack on the back stays apart from the one in a hand
until it is taken out, as any stack does, and is counted and spent with it. It
is **shown and named by its value** — `a purse of coin (⊙18.00)`; `give 50 zorkmids to iffy`,
`⊙0.50` or `0.5 zorkmids` name an amount in every verb that takes coin, and
nobody types a piece count (the binder reads a decimal or `⊙`-signed count,
`StackableLogic.applyQuantity` converts it to pieces). Money Act 4.1:
*"Amounts are counted in hundredths. Coin is a single piece worth one
hundredth, and weighs what its value says. Coin pays any amount exactly."*
⭐ **The list stays a list** so a second piece is a list entry, a decision
the polity can make: `CashMixin` keeps a sealed, birth-only `denomination`
(a `valueMinor`, stack identity), and `Currency.soleDenomination(currency)`
**throws when the list holds more than one** — the single place a second
piece fails loudly until change-making is built. The design it would bring
back is recorded: change made by breaking the payer's coin at payment,
value-neutral, the broken piece marked accounted (→ currency-slate).

A registry because a coin's mass and value are read from it on the hot path
(`getMass()`, the scope-walk keyword getter) and it **throws** rather
than guessing — a catalogue warmed asynchronously from `domain` would
resolve nothing in every test that skips the clone pipeline. It is also why
the test-only fixture currency can never reach a live collection: currency
records are *code*, and code is not a collection. **Adding a currency is a
code edit at the wizard tier** — the reserved-matter constraint in its
crudest honest form (a mint is Compact-level, never a locality's own call).

> ⚠⚠ **The record carries no rate, and no reference to another currency —
> permanently.** A `pegRate` field beside the denominations is the
> *world-oracle* shape: every reader of the currency would get an
> authoritative cross-currency rate for free, which makes a price a
> *property of a thing* rather than *an event between two parties*
> (economy-slate Law 1). A **peg is an issuer's standing offer to redeem** —
> reserves plus a published rate honored at its own window, breakable when
> the reserves drain — and it belongs to that offer, not to the money.
> A test asserts the record's shape carries no such field.

**A piece's identity is `(currency, valueMinor)`** — structural, not an
authored name. `zorkmid` is the only authored money noun. The optional
`label` is for an issuer that wants named coins (a corpo scrip will; the
Compact does not).

**Which currency?** `banking.compactCurrency` (an AppSetting, read only
through `BankingApi.compactCurrency()`) names the one the Compact transacts in. That
is **policy data, not a property of the money** — it is where the zorkmid's
specialness lives, so no code path compares a currency to a literal. Reserve
status is functional, never decreed: make Compact obligations payable only
in zorkmids and it is the reserve *by construction*.

### ⚠⚠ An account owner is an IDENTITY path, never a template path

`actingActorKey()` derives the owner key from
**`getIdentityPath()`**. It must: every player Avatar shares one
`getTemplatePath()` (D17 stamps lineage and identity separately, and no
per-player template row exists), so keying an account on lineage gives
**every player in the world the same account**. That is not a thought
experiment — it shipped, and was found in 2026-09 by two wire-test
characters minted seconds apart both reading a balance of 2,480
zorkmids. `getIdentityPath()` falls back to `getTemplatePath()` for a
business or an NPC, so the same call is correct for every owner kind.

The same rule governs `primaryAccountIdOf(ownerKey)`'s callers — a
payee, a tip recipient, a worker on a house card. See
[antipatterns.md § Keying a PERSON on `getTemplatePath()`](../antipatterns.md).

### Conservation

> **Total money supply** = `Σ(mint amounts) − Σ(drain amounts)` over the
> central-bank log, **per currency**. It changes **only** by a mint (faucet)
> or drain (sink). Every other posting conserves it.

Conservation is **N independent domains**, one per currency — `bank_supply`
holds one row each, and every leg carries the currency it moves.

> ⚠⚠ **A ledger leg may never cross currencies.** `from` and `to` are always
> denominated the same. There is no leg kind that converts, no flag that
> permits it, and **this is a permanent invariant, not a seam awaiting an
> exchange**: currencies are *goods*, bought and sold in the market that
> already exists at whatever price people pay. Nothing in this codebase asks
> what one currency is worth in another, and nothing ever should. Relaxing it
> would create money in one currency and destroy it in another — an invisible
> mint, the one bug class an economy cannot recover from.

Two independent gates enforce it. `assertConserving` proves the legs agree
with **each other** (pure, no I/O). `postTransaction`'s **endpoint check**
proves they agree with the **accounts they touch** — reading the warmed
currency cache, never an await per endpoint — because a same-currency pair of
legs could still move zorkmids into a scrip account. An account the cache has
never seen is *new* (about to be created), so an empty currency adopts the
leg's rather than failing.

Enforcement is a **sealed posting chokepoint** — `postTransaction`, a
module-private free function in `BankingLogic`, the **only** code path that
writes a `LedgerEntry` or mutates an `AccountBalance`. Each ledger row is a
**transfer leg** (`amount` minor units, `fromAccount` → `toAccount`).
Conservation is *structural*, validated per leg by `BankTransaction`
(`lib/banking/Transaction.ts`) against the leg's `kind`:

| kind | from → to | supply effect |
|---|---|---|
| `mint` | issuance sentinel → real account | **+amount** |
| `drain` | real account → issuance sentinel | **−amount** |
| `deposit` | cash bridge → real account | neutral (coin → vault) |
| `withdraw` | real account → cash bridge | neutral (vault → coin) |
| `transfer`/`payment`/`wage`/`tax` | real account → real account | neutral |
| `escrow-hold`/`escrow-release`/`escrow-revert` | real account → real account (via the per-contract escrow account) | neutral |
| `draw` | real account → real account (business → proprietor) | neutral |

A leg of a non-mint/drain kind that names the **issuance sentinel** (money
from nowhere) **throws** — a programmatic conservation breach (the
crafting/containment discipline: contract violations are exceptions, not
boolean flags). The throw is pure (runs before persistence, DB or not).

⭐⭐ **Postings are ordered, per currency** (money-sweep D1). The whole of a
posting — the floor read, the rows, each account's find-or-create, the
supply bump — runs as one section of a `SerialQueue` keyed by the posting's
currency (`postings` in `BankingLogic`), so two postings of one currency
never interleave: the floor reads a cache nobody is mid-way through
changing, a first touch creates exactly one row, and the cache is the
ledger's replay. In process, not a Mongo `$inc` — the world is one process
and this is the single writer. A caller that must read and post as one
step (the perpetual rule's check-then-mint, an escrow account's first hold)
opens the section itself and calls `postWithin`, which never re-enters the
queue. ⚠ A section is innermost: it never awaits another queue. A posting
the floor refuses throws `Refusal('insufficient-funds')` — a lost race
reads like any short balance. Proved by
`lib/banking/__tests__/conservation.property.test.ts`, which runs seeded
sequences and racing batches of operations over the real ledger and checks
after every step, independently of the audit, that value moved only by a
declared mint or drain.

⭐⭐ **State flips before money moves** (money-sweep D3). Ordering postings
does not order the decision to post, so every paid act is **claim → move
money → commit, or release on a refusal**. A live object (a shelf, a
listing, a shift, a boat, a license) is claimed synchronously — check and
flip with no `await` between; a stored record (`ContractRecord`, a power
ledger row) is re-read, checked, flipped and saved in the row's own turn
(`Document.inTurn`), and the section ends before money moves. The second
arrival meets the flipped state and gets that state's own refusal — or one
of the three claim rows (`reasons/claims/`): `sold-just-now` (*"Someone
else just bought the last one."*), `job-already-claimed`,
`shift-already-settled`. A money refusal after a claim releases it and
passes through unchanged; a throw that is not a `Refusal` propagates. One
connection's commands were already ordered; since the money sweep they are
ordered **per account** (`ConnectionLogic.sequenceInbound` keys by
`getUserId()`), so two tabs on one account never run at once — see
[connection.md](./connection.md).

The **sentinels** (`lib/banking/Account.ts`) are non-account counterparties
with no balance row: `Account.ISSUANCE` (mint source / drain sink — the only
counterparty that moves supply) and `Account.CASH_BRIDGE` (deposit source /
withdraw sink — the off-ledger↔on-ledger boundary). `Account.CENTRAL_BANK`
is a *real* account (it can hold/float money); "in circulation" excludes its
holdings.

The headline supply is kept O(1) by `SupplyAggregate` (`bank_supply`, a
single rebuildable row) and reconstructable by a full ledger scan
(`recomputeSupply`). The reconciliation invariant —
`supply == Σ account balances + Σ circulating coin` — is the conservation
audit, run by `reserve supply` and once at every boot (§ The boot audit).

## Custodial bank ops (Phase 2)

A **bank** bridges cash and accounts 1:1 and can't fail. The capability is
`BankMixin` (`lib/banking/Bank.ts`), hosted on a **teller-counter `Thing`
fixture** (`BankCounter` = `BankMixin(ContainerMixin(Thing))`) *inside* the
branch Location — NOT on the Location, because a Location's own
`commandContributions` don't reach its occupants (only sibling *contents*
feed the `environment` bucket; the `Menu` precedent). The counter's contents
*are* the cash vault; `getTillLiquidity()` = Σ vault coin value.

- **Affiliation** rides a plain `corpoKey` resolved on read via `CorpoApi`
  (a bank is *affiliated to* a corpo, not a branded product). `openAccount`
  records that key on the account row — the readable affiliation edge.
- **Resolution by identity** — accounts key on `{owner, bank}` (owner =
  the context-derived `templatePath`, bank = the **institution key**).
  **The bank is an institution; a branch is a service point of it**: the
  five corpo banks are their corpos' finance arms, so a branch's key
  defaults to its `corpoKey` (`goodkin`/`hollis`/`vionne`/`aevex`/
  `veshko`; `BankMixin.getBank()`), and an independent bank authors its
  own key (a key with no corpo behind it — the `Brand.owner === ''`
  precedent). Your account **exists at the bank and is serviceable at
  every branch of it** — deposit/withdraw resolve the account by the
  branch's institution, while the **till stays per-branch** (the vault is
  physically here; liquidity≠solvency is a branch fact). No number is
  ever typed: `myAccountAt(bank)` resolves "your account at this bank";
  `primaryAccountIdOf(ownerKey)` is the receive-by-identity target; the
  first account an owner opens is their **primary**. Multi-account is
  native (per `{owner, bank}` — one account per institution, an account
  at each bank if you want).
- **deposit** takes an amount off the depositor's stack and credits the
  balance 1:1 (`deposit` row, supply-neutral cash bridge) — *"You deposit
  ⊙5.00 in coin."* It refuses coin of another currency (`foreign-coin`,
  *"That isn't zorkmid coin; the bank takes zorkmids."*) and coin not in
  the depositor's hands (`coin-not-in-hand`); the coin arg `requires:
  [Cash]`. **withdraw** debits and hands out coin from the vault (the coin
  arrives or the debit does not post — § Conversions), bounded by **both**
  the balance (solvency)
  and the **till** (physical cash, AC#13 — a CB mint to a balance with no
  backing coin is what lets the till bind). **transfer** moves balance→balance
  (conserving), only from your *own* account (anti-spoof; actor from context).
- The **1:1 invariant** (vault coin value == Σ branch balances) holds across
  deposit / withdraw / same-bank transfer. Cross-bank settlement of physical
  cash is deferred (a cross-bank transfer moves ledger balances only).

The branch ops ride **one `bank` verb** with subcommands (the
`chat`/`alias` dispatch-on-`subcommand` precedent, not a verb-per-action):
bare `bank` → balance; `bank open` / `deposit <coins>` / `withdraw <amount>`
/ `transfer <amount> to <who>` / `balance`. `bank open` is idempotent, and
for an existing holder it **doubles as the wallet re-link**: the payment
credential is session-durable (a returning login's implant is
re-provisioned bare — see [credential.md](./credential.md)), so re-opening
re-links the held account onto the fresh credential instead of refusing. Each
subcommand is a controller of its own (`Bank<Sub>Controller`; bare `bank` routes
to `BankBalanceController`) over `BankControllerBase`, which extends
`BankingControllerBase` (`resolveBank` — the affording counter, else the room
scan; the crafting "agent performs, venue owns state" resolution) and refuses
`no-bank-here` before any subcommand runs.
The branch is authored as **city content**:
`/world/terminus/city/counting-houses/{banking-hall,bank-counter,agent/teller}`,
one cell north of the arrival plaza (reachable from the born-with University
Avenue fast-travel node), affiliated to **Goodkin** (the retail bank).

## Uniform settlement + the credential ladder (Phase 3)

Settlement is **one primitive** — `BankingApi.settle(charge, method)` — across
every transaction kind and every method (the method is a *parameter*, the
`ContainmentApi.move` uniform-surface / polymorphic-internals pattern). The
thing owed is a `Charge` (`amount + payee + reason`, **presented** vs
**stated**); mechanism is polymorphic underneath. A cash settlement refused
before any leg posts throws `SettleRefused` with a closed `reason`
(`insufficient-coin` · `needs-payee` · `cannot-hold-coin` ·
`splits-exceed` · `no-payer` · `insufficient-funds`), so a caller switches on
the reason, never on the sentence (controller-liquidity W7c, C46 — `tip`'s
fallback). `insufficient-coin` is the one short-of-cash line everywhere —
fares, hires, sales: *"That's ⊙2.00 — you have ⊙1.00."*

- **cash** → coin handover off the governed ledger (the exact amount split
  off the payer's stack to `charge.payeeContainer`; no account touched;
  supply unchanged).
- **credential** → an on-ledger `payment` posting routed through the
  credential's account (with optional **remittance splits** — a cut to a
  third-party account alongside the main leg: payer −X, payee +(X−Σsplits),
  each split +its cut; conservation holds across all legs). `--from <corpo>`
  routes one payment from a specific linked account without disturbing the
  active setting. Returns a `SettlementReceipt` the scene reads.
- **any** (`{ kind: 'any' }`, money-sweep W4) → the primitive picks the leg
  itself — the credential if it would clear, else cash — by the same read
  `quoteSettle` makes (`clearingLeg`). It replaced three caller-side
  *credential, else cash* ladders (the shop sale, the priced offer, the
  TPA fare, and `PlatBook`'s) that swallowed every error from the card
  attempt: a card posting that throws after it posted is no longer followed
  by a cash charge, and a throw that is not a `Refusal` propagates.

The **credential** is now a `payment` **record** held in a
`CredentialWalletMixin` holder (the unified credential substrate — see
[credential.md](./credential.md)): the record carries the linked-account set +
active pointer + `spendCap` + `frozen` + `authorize`. The holder composes over
BOTH a `PaymentCard` (`= CredentialWalletMixin(Good)`, on one
account and made out to one person) and the born-with `WalletApp`
(`= CredentialWalletMixin(AetherHostedMixin(Idea))`, the one wallet app holding
every credential kind — installed once by `Avatar.installDefaultLoadout`,
body-bound). Reached via the MQL `reachable` pool filtered on
`MixinApi.isCredentialWallet` + a **non-frozen** `payment` record
(implant-first — the seed's on-person-first ordering puts the self-hosted
leg before carried cards), so a reissued card is found in place of a
revoked one. Of several cards, one on an account the presenter owns comes
first. `openAccount` auto-links each new
account to the owner's wallet (first opened → active). `BankingApi`'s
credential surface (`activeCredential` / `setActiveAccount` /
`freezeCredential`) traffics in the `PaymentCredential` record; `issueCard`
returns the card holder (`Stuff & CredentialWallet`).

The **risk ladder + recourse**: cash = bearer, no recourse; implant =
body-bound (not a carryable Thing); card = its owner's alone (a found or
stolen one pays nobody), and bounded by `freeze`
(report-lost → `frozen`, account/balance untouched, reissue via `issueCard`)
and a per-credential `spendCap` (`authorize` refuses over-cap or frozen — a
security cap, never a fee). Verbs: `pay` (the one flat top-level settlement
verb — stated transfer; `--cash`/`--from`) + the `wallet` verb (bare → show
active; `wallet use <corpo>` switch; `wallet freeze <card>` report-lost +
reissue — of a card you carry, on an account that is yours or a house's you
buy for).

> **History.** Phase 3 shipped the payment credential as a
> banking-owned `PaymentCredentialMixin` over a `PaymentCard` Thing and a
> `PaymentImplantUpdate` aether twin. The **credential-wallet build**
> (`feature/credential-wallet-build`) folded it into the shared credential
> substrate: the behavior moved onto a `PaymentCredential` *record* held in a
> `CredentialWalletMixin`, the implant twin became the unified
> `WalletApp`, and resolution re-keyed to
> `MixinApi.isCredentialWallet`. The verb surface and the ledger are
> unchanged — only where the credential's state lives. See
> [credential.md](./credential.md).

### Reading a settlement before it happens (first-hour, 2026-12)

A price shown must be the amount that will be taken, so three reads answer
`settle`'s questions without acting:

- **`BankingApi.quoteSettle(payer, amount, reader?)`** (async) — which leg
  would clear for `payer` and what it would take: `{ by: 'credential', pays }`
  else `{ by: 'cash', pays }`, both exact, else `null`. ⭐ Another person's
  money is private (#260): a player `payer` who is not the person acting is
  never read — the answer is `null`. The same preconditions `settle`
  checks, a frozen holder included; the TPA's board,
  its gate and its ticket window all ask it
  ([fasttravel.md](./fasttravel.md)).
- **`canSettle(amount, reader?)`** is the same question asked for the person
  acting, yes or no. ⛔ It never answers more easily than `settle`: while it
  passed a house's card in the wrong hand, a caller that read the refused
  settlement as *on the house* gave the drink, the mend or the crossing away.
  **`settleRefusal(amount, reader?)`** says why the answer was no: *that
  card doesn't draw on an account you can spend from*, whatever is behind it
  (*short* of one card and not of another would tell a finder what its owner
  has), else short of coin.
  `reader` is the terminal the credential would be shown to, as on a
  `Charge` — a carrier that shows the line to one kind of reader (the
  travel card) counts only there.
- **`BankingApi.cashOnHand(holder)`** — the coin a holder carries, as cash
  settlement counts it. A player's answers only to that player and the
  system (the `balanceOf` rule below); `score`'s Money line reads it.

## Tabs, wages, demo tax, the P&L (Phase 4)

- **Tabs** — ⚠ **retired** (the Attendant + Goodkin cycle, below: *"the
  tab is gone — zero credit anywhere until credit is designed for real"*).
  The Phase-4 `TabMixin` / `tab` verb described here no longer exist
  (`world/lounge/place/Bar.ts` records the retirement; no `tab.yaml`,
  no controller). Soft credit at a venue is the credit ladder's rung 2 in
  [credit.md](./credit.md);
  the original tab design survives in the crafting slate. *(Corrected
  2026-09 by the slate-compaction pass — the code proved the bullet
  false.)*
- **Wages** — `BankingApi.payWage(employerAccount, workerKey, amount)` moves
  coin to the worker's primary account as a `wage`/`wages` line — the payment
  primitive only. *Who* is employed + *when they're paid* is now the
  **employment engine**: the roster tick settles a shift wage
  (`EmploymentApi.settleShiftWage`, `rate × shift-hours` at the shift-end
  boundary) from the **Business account**, skipping the proprietor's unpaid
  cover — see [employment.md](./employment.md). **No employer-solvency
  check** — the venue runs its P&L red by design (subsidy covers). `house
  payroll <worker> <amount>` (gated on the venue SEAT) pays a rostered
  worker the arrears the house owes them and no more
  (`EmploymentApi.payroll`, money-sweep Q3 — see
  [employment.md](./employment.md)); a worker with no account is paid in
  coin.
- **Demo sales tax** — ⭐ **legs of the sale's own posting** (money-sweep W4,
  #278): a `Charge` carrying `taxableMinor` (and `taxAt`, the venue) posts its
  tax in the SAME transaction id as the sale — no second posting to
  half-fail. A **seller-collected** `tax` leg seller → treasury at
  the authored rate (`banking.salesTaxRate`, a Tier C dial the Minister of
  Finance sets with `treasury set`, on the record — app-settings.md
  § The tiers) **in force where the sale is made**: read with
  `AppApi.settingAt` at the locality covering the venue, so a locality's own
  `local-law` value (Market Street's) wins over the realm's within the
  Schedule's range (paths W9 — app-settings.md § A legal parameter read at
  a place; `treasury set … --at <place>`), so the tax shows in
  the *seller's* P&L (a `tax` line) and the treasury merely accumulates (no
  appropriation path). (The general payer-side remittance-split seam from
  Phase 3 stays for tips/fees.) The **general store's consignment sale**
  (see [retail.md](./retail.md)) is a second split consumer: one `settle`
  routes the ask's remainder to the consignor's primary account (a
  `consignment` `PnlCategory` leg) while the store keeps the commission as
  its taxable revenue (`taxableMinor` = the commission only) — the store
  fronts no coin, conservation holds.
  - ⭐ **The local share** (energy build): the tax legs split a
    `banking.localTaxShare` fraction of the tax to the sale's **covering
    locality's own treasury** (resolved by address), so a town's budget fills
    from its own trade rather than only a realm-wide placeholder — the funding
    side of the street-lighting bill. Paired with `appropriate(to, amount, memo,
    { fromOwnerPath })`, which sources an appropriation from a named owner's
    treasury (a locality's) instead of the demo float. See [energy.md](./energy.md).
- **The P&L** — `BankingApi.profitAndLoss(account)`: a derive-on-read
  categorized read (per-category signed net + running balance) — the
  deficit-as-target instrument, red by design. `house pnl` (operator-gated)
  reads it; `reserve override <amount> to <target> "<reason>"` (the
  emergency override — `reserve mint` is gone) mints into the named account
  with a reason on the record, and `treasury appropriate` pays from the
  treasury with no mint — a logged, visible, accountable faucet. **`reserve` is now Governor-gated** (`requiresGovernor`
  / holding the `central-bank-governor` office — the founder by default, or
  a handed-off holder), no longer `requiresWizard`: minting money is a
  monetary-authority act, not a code-trust one. This realizes the "governance
  of the central bank" `CentralBank.ts` left deferred — see
  [governance.md](./governance.md). (`house` is seat-gated since libations
  — the position held or the proprietorship, never `requiresWizard`; see
  [employment.md](./employment.md).)
- **Cost of goods derives on read** (libations): a ledger row carries ONE
  category for both accounts, so a `buy` posts `sales` (or `consignment`)
  for the payee and the *payer's* side of that same leg reads as **`cogs`**
  in `profitAndLossImpl` — one row, two readings, nothing new stamped.
  `house pnl` at the bar shows income, wages, tax and cost of goods.
- ⭐ **Power is a `utility` line** (power-utility S12, 2026-12). The power
  bill is a house paying its supplier, so it rides **`payTerms`** with a
  category: `payTerms(from, to, amount, memo, category = 'terms')` — `terms` (the default, which the rung-1 gate counts exactly
  as before) or **`utility`**: a premises paying its power utility, the
  demand-response credit back, arrears collected, and a utility paying a
  source in another pen. An intertie's imports are `drain`ed under
  `utility` too (`drain` takes an optional category; `other` by default),
  so a utility's `house pnl` shows what its power cost it. See
  [energy.md](./energy.md).
  - **A `utility` leg reads from each side.** It stores ONE neutral body
    (`12.4 kWh at the general store`) and `LedgerEntry.memoFor(account,
    reader)` adds the side's prefix — the one place the rule lives: a
    `bank statement` names the counterparty (*Terminus Power: 12.4 kWh at
    the general store*), a house's book the category word (*power: 12.4
    kWh at the general store*). Every other category reads its memo as
    stored. `LedgerEntry.bookLineFor(account)` renders the signed book line
    (`+2.06  power: 12.4 kWh at the general store`).
  - **`BankingApi.latestDayOf(account, category)`** — the account's legs on
    one P&L line from the game day of its latest such leg, oldest first:
    the most recent settle. `house book` prints a utility's `power: …`
    lines from it, under the operator's section, beside its **Receivables**
    (arrears owed to it — [credit.md](./credit.md)).
- **The credential reads the wallet needs** (libations): `BankingApi.
  ownerKeyOf(accountId)` (the account's recorded owner key — a player
  path or a Business path); `linkAccount(actor, id)` / `unlinkAccount(actor,
  id)` over the reachable payment credential (`PaymentCredential.
  unlinkAccount` — if it was active, active falls to the first remaining
  linked account or `''`); `issueCard(accountId, capMinor, holder?)` now
  takes the holder the card is dealt into (the house card at hire).
  A linked business account is spendable through the ordinary `buy` — the
  seat check lives at the link (`wallet use house`). ⭐ **A card works only for whoever it is
  made out to** (money-sweep Q3, and every card's since):
  `settle` and `clearingLeg` decline one unless the presenter owns the
  account or `buysFor` the house that does (`cardDeclines`, derived at the
  payment — no field on the credential); death unlinks a house's
  (`ConditionLogic.releaseHouseLinks`).

## Reporting consumers + the bar loop (Phase 5)

Queryability is a property of the architecture, not a feature: the typed
append-only ledger + conservation + only-the-CB-mints means the two and only
two consumers are derive-on-read with no backfill:

- **The P&L** (Phase 4) — `profitAndLoss`.
- **Money supply + reconciliation** — all **per currency**; reports partition
  by currency and **never sum across** (with no rate, a combined total is a
  number nobody can justify).
  - `moneySupply(currency)` — Σ mints − Σ drains, O(1) off `SupplyAggregate`.
  - `reconcile(currency)` — the **circulating**-value audit, **sync**:
    `supply === Σ balances + Σ circulating coin`. It walks the in-memory
    index, so it sees live instances only, and it excludes vault float. Kept
    sync for the paths that cannot await, and now honest about what it omits.
  - `fullReconcile(currency)` — ⭐ **the follow-the-money instrument**, async.
    The identity that actually holds is
    `supply === Σ balances + circulating + snapshotCoin`.

    ⚠⚠ **Two accounting subtleties, both found by driving, both easy to get
    backwards:**

    1. **Vault coin is REPORTED but NOT ADDED.** Every coin in a vault got
       there by a deposit (the depositor's balance backs it) or by a **till
       float** — a `transfer` from the branch's account (or its corpo's
       treasury) to the branch's **till account** `till:<bankPath>` (the
       `corpo:` precedent), with the coin issued into the vault against it
       (money-sweep D9). Either way the vault is **already on the ledger**;
       adding `vaultCoin` double-counts it. (The float used to be a
       `withdraw` leg, which took the money off the ledger and made every
       float read as a shortfall.)
    2. **`snapshotCoin` counts only NON-RESIDENT records.** A snapshot is a
       *copy* of state that may also be live; if its host is standing,
       `liveCoinOf` already counted those coins. Residency is the record's
       own **`(scope, owner)`** — one live dorm room does not hide its
       siblings' coin. A coin in a record is an entry whose captured state
       carries the `CashMixin` slice, valued from that entry's own fields
       only; coin directly in a bank's state is vault and not counted;
       circle-born coin is neither captured nor counted.

    The snapshot term is the one the audit genuinely was missing — it is
    where a logged-out player's cash lives, and nothing on the ledger
    corresponds to it.
  - ⭐⭐ **The four sums** (alpha-money D12) — `fullReconcile(currency).places`:
    every account and every coin outside a vault is in exactly one of
    `coffers` (any ground's, wherever it banks, **the treasury's among
    them**), `players` (their own accounts; coin in hand, in a bag they
    carry, or in their saved record while they are signed out), `jobs`
    (escrow) and `elsewhere` (a company's or a corporation's account, a
    `till:` float, coin in a till, on a floor, on somebody who is not a
    player). `found` is the four added up; `missing` / `surplus` is how far
    that is from `supply`, which is what was *put in*. ⭐ One reckoning with
    the boot audit: both read coin through `coinOf`, and the property test
    asserts after every operation that they agree. `accountTotal` is the
    account half of the same four.
    - ⚠ **A house that authors `banksAt` is *elsewhere***, which today is every
      shipped house; on coffers it is *coffers*. The total does not change.
    - ⚠ **It reads every saved record**, so only `reserve supply` asks it, and
      bare `reserve` does not: a dashboard must not cost the size of the world.
    - It is a count of a moving world, so it is taken inside the currency's
      posting section, and one that does not agree is taken again (up to
      three times) before it says so. `outcome` is what may be said of it:
      `unproved` is a count that could not be finished, and neither *agree*
      nor *missing* is said of one.
    - A count that is out, either way, is an error in the log with the four
      figures. ⚠ After a restart a shortfall is gone from it: the boot audit
      has written it off, and *put in* fell by that much.
  - `reserve supply` (governor-gated) renders one block per registered
    currency from the **complete** read — first the four sums, *They agree.*
    or *⚠ THEY DO NOT AGREE* when some is missing; then *In balance.*, or the surplus
    alarm (*⚠ OUT OF BALANCE: ⊙40 more in the world than was ever issued.
    Not posted — this is a bug.*, `FullReconcileResult.surplus`) — then the
    last boot audit's line (below).
- **The account statement** (player-facing) — `bank statement [count]`, a
  `bank` subcommand beside `balance` (`BankStatementController`): a derive-on-read scan of the
  caller's own ledger at the branch they're standing in (`entriesFor(accountId)`
  — the substrate reader `profitAndLoss` also rides), rendered newest-first
  with a per-line running balance accumulated over the *full* history, the
  most recent `count` rows shown (default 20, capped 100). No new substrate —
  the append-only ledger makes it a pure read; the P&L's ledger-scan sibling
  turned toward the account holder rather than the venue owner.

**Cash genesis** — coin enters circulation only through the reserve's
conversions: `disburse` (a balance paid out as coin — the Arrival Note, an
unbanked wage), a `withdraw`, a till float, and the test-only
`issueCash(into, amount, category?)` (a `mint` → cash bridge plus a stack).
All keep `reconcile` balanced. See § Only the reserve makes coin.

### ⭐⭐ Only the reserve makes coin (money-sweep D6, D7)

- **Birth.** `CashMixin.onCreate` asks `SecurityApi.assertWithin('coin',
  [BankingLogic, StackableLogic, PersistableLogic])` — issuance, a split,
  a restore — and otherwise throws `Refusal('coin-not-issued')`: *"Coin is
  issued by the reserve, not authored or cloned."* That refuses the `clone`
  verb, a `props:` line, a recipe output and the test hand-off alike
  (`TestHooks.handCharacter` routes coin through `issueCash`).
- **The seal.** `quantity`, `currency` and `denomination` are instance
  accessors held in a closure on the `CashMixin` instance (not on
  `Stackable` — a pile of ore keeps its plain field) whose setters throw
  unless a gated method is running: `setQuantity`, and the write-once,
  `assertWithin`-gated, row-checked `setCurrency` / `setDenomination`
  (`CurrencyRecord.coinRow` — a coin at any other row is refused its
  currency, so enumerating live coin by that row is complete by
  construction). All three are `birthOnly`, so a go-live on the Coin row
  never revalues a live stack.
- **The row.** The canonical row (`/platform/thing/issued/Coin`) states no
  `quantity` or `mass`; `lint:instanceable` lets exactly one row name a
  class composing `Cash` and refuses `quantity`/`currency` on it. "Coin in
  this chest" is a float the reserve issues, never an authored stack.
- **The doors** are gated where they are called and the seat checked where
  the money moves:

  | door | who may call | in the logic |
  |---|---|---|
  | `mint`, `issueCash` | `@TestOnly` (no production caller) | `assertNotFromEval` |
  | `override` | `ReserveOverrideController` | the Governor's seat; `assertNotFromEval` |
  | `retire` | `ReserveRetireController`, the test harness | the same seat check; `assertNotFromEval` |
  | `windowAdvance`, `windowRepay` | `ContractLogic` | `assertNotFromEval` |
  | `drain` | the energy pack's `PowerLedger` | `assertNotFromEval` |
  | `payTerms` | `Stock`, `ConsignmentShelf`, `PowerLedger`, a `Behaved` agent (the ash round) | — |
  | `disburse` | `ContractLogic`, `EmploymentLogic` | — |
  | `recordShrinkage` | `FromMixin(Cash)` | — |
  | `bootAudit` | `SystemRootOf('boot')` | — |

  None is reachable from `eval`. Every `reserve.*` setting written by
  either office (the Governor's `reserve set`, the PM's `config set`) is
  recorded as a deed by `AppLogic.setSetting` itself.

### ⭐⭐ Conversions are whole or nothing (money-sweep D4)

A coin↔ledger conversion changes the coin in one synchronous block and the
ledger in one posting; one stack per currency means there is no change to
make.

- **Coin → ledger** (a cash settle with no till, a deposit): take the coin
  first (`setQuantity(q − n)`, or zero then destruct for the whole stack),
  then post; a failed posting puts the quantity back in the tick it is
  caught, or re-issues into the holder when the stack is gone.
- **Ledger → coin** (`disburse`, `withdraw`, a till float, the wage in
  coin, the Arrival Note): a receiving stack worth nothing is made BEFORE
  the posting, the posting runs, then the quantity is raised. In a till, a
  jar or a vault it lies there meanwhile; ⭐ for somebody who carries it is
  nowhere until it is worth something, and is then handed to them, so their
  own rule puts it in the purse they have (an empty stack was like nothing,
  and took a hand of its own). A receiver that cannot hold a stack
  refuses (`cannot-hold-coin`) before the ledger moves.
- **Coin → coin** (payer to a till, vault to hand): one stack lowered and
  the other raised in one block, the destination prepared first; vault
  removals go through the till window.
- `StackableLogic.split` re-checks its source after the clone resolves and
  destroys the empty split-off if the source no longer covers `n`.

⭐ **The write-off where coin dies.** `CashMixin.onDestruct` is the ONE
posting site for destroyed coin (money-sweep slate rule 4): it enqueues
`BankingApi.recordShrinkage(currency, valueMinor, where)` — a `drain`,
`CASH_BRIDGE → ISSUANCE`, category **`shrinkage`** — unless the coin is
already accounted. The accounted mark is the quantity itself: every path
that accounted for a coin (a banking burn, a merge's absorbed stack) set it
to zero through the gated setter first. A coin also posts nothing when its
keeping host is being destructed with its record standing (dormancy,
`keepValueThroughDestruct`), when it was born in a circle scope, or when it
has no currency. A crash before the posting lands shows in the boot audit's
residual.

### ⭐⭐ The boot audit (money-sweep D9)

`BankingApi.bootAudit()` runs once per boot in `AppBootstrap` (under
`runAsSystem('boot')`, after the spawn sweep, before the roster pass and the
listener), per currency inside its posting section:

1. **Rebuild** balances and supply from the ledger — a repair of a copy,
   never a write-up; a difference is logged.
2. **Read every term and prove it** (`PersistableApi.snapshotCensus()`):
   the scan visits as many records as the collection counts, every coin
   entry resolves a currency and a number, no ledger row lacks a currency,
   and no restore is in flight, begun, or has written since the scan
   (residency is answered in the reader's own tick, so live coin and
   residency describe one instant). Any failure → **`incomplete`**, nothing
   posted.
3. **Compare.** Supply above reality → one `drain`, `CASH_BRIDGE →
   ISSUANCE`, category **`write-off`**, memo `boot audit` (the residual).
   Reality above supply → **`surplus`**: an error in the log and in
   `reserve supply`, **never posted**.
4. **Report.** `lastBootAudit(currency)` holds the time, the residual, and
   the attributed tier — the count and sum of `shrinkage` rows since the
   previous `write-off`. `reserve supply` prints it: *Last boot audit
   (06:00): ⊙14.00 written off — 3 attributed (destroyed coin), ⊙0.25
   residual.* or *Last boot audit (06:00): incomplete — nothing written
   off.*

Write-offs automatic, write-ups never, fail closed, two tiers. A throw in
the audit is recorded `incomplete` and never stops the boot;
`bootAudit({ dryRun })` posts, repairs and records nothing (the property
test's per-step read). ⚠ It fails closed on ANY restore in flight. The two
categories are what a keep rule will select when money stops being wiped
(every money collection is `reset: wipe` today).

**Transit-fare consumer (the TPA).** The fast-travel fare is the **first wired
consumer of `settle`'s remittance-split seam** (see
[fasttravel.md](./fasttravel.md) § The transit-fare economy): a paid ride's
`Charge` credits the city-budget account `fee − networkFee` and splits the
network fee to the `fasttravel.tpaAccount`, conserved, refused on short funds.
It also drives the **on-ledger cash bridge**: a cash `settle` with no
`payeeContainer` (a global TPA account has no local till) **banks the coin
instantly** — the coin is taken, whole or nothing, and the equal value posted
`cash bridge → payee (+ splits)` as a `deposit`, supply-neutral — so a cash
fare splits identically to a credential fare (D12).

**The bar loop** — open an account → deposit cash → order a drink → pay (or
tab + settle) → the bar's ledger accrues sales/wages → it runs red → the CB
mints subsidy to cover it → the P&L shows the deficit; `reconcile` holds
throughout. The drink purchase is wired live: `OrderController`, after
crafting, settles a **presented Charge** at the Menu's authored `priceFor`
(the leg chosen by `settle`'s `any` kind, its tax in the same posting);
an unpriced recipe is served free (backward-compatible). The bar's P&L
account is **lazily ensured** (`ensureVenueAccount`, owner = the venue's
durable path) on first order/pnl/payroll — no boot seeder. ⭐ An owner's accounts
are opened **one at a time** (`inOpeningTurn`): a roster
standing up at boot asks for its house's account once a hand, and each of three
that found none opened one.

**Law compliance** — Law 1: no good carries a readable worth. ⚠ A coin's
`denomination` is a **number** (a piece's `valueMinor`) — read that as the
piece's *structural key within its currency*, not as an assertion of worth:
the good does not price itself, the **currency** validates and prices it
(`Currency.denominationOf`, read by `CashMixin.getValueMinor()`), and a
`(currency, denomination)` pair that does not resolve **throws** rather than
being worth what it says. Law
2: banking installs **no** scheduled recompute touching balances/coin (the
renown divergence), so nothing decays — an idle balance/stack is unchanged
over a game-clock advance.

## Module layout

`lib/banking/` (the new subsystem folder):
- `Currency.ts` — **the currency record + registry**: the list of pieces
  (`valueMinor` ⊕ `massKg` ⊕ optional label — one entry), the coin row,
  render vocabulary, issuer + governing office; `soleDenomination` /
  `denominationOf` / `bySign`. ⚠ No rate, no cross-currency reference,
  permanently.
- `Cash.ts` — `CashMixin`: conserved bearer value (currency, the sealed
  quantity and piece, the birth check, value and mass, the destruct
  write-off). One host today (`Coin`); scrip is the second.
- `Money.ts` — the amount value-object (minor units + a required currency).
- `Account.ts` — the account-id vocabulary (sentinels, CB account, classify
  / mint helpers as statics).
- `Transaction.ts` — `BankTransaction`, the pure conservation rule
  (`assertConserving` / `supplyDelta`) + the `LedgerLeg` shape.
- `LedgerEntry.ts` — the append-only `bank_ledger` row (`Document`).
- `AccountBalance.ts` — the materialized account registry + balance, over
  a shared `WarmedIndex` (`lib/persistence/WarmedIndex.ts`). ⚠ It kept
  `_cache` beside `_currencyCache`, keyed identically, until the 2026-09
  sweep — two maps able to disagree about which accounts exist, with both
  supply aggregates reading both. One index, one `{balance, currency}`
  value, invariant gone
  (`bank_accounts`, warm cache; registry folded onto the row — decision 2).
- `SupplyAggregate.ts` — the supply headline, **one row per currency**
  (`bank_supply`, unique index on `currency`).

`platform/thing/Coin.ts` — the physical cash object
(`CashMixin(StackableMixin(Good))`); a
concrete content object beside `Flask`/`AirTank` (memory: *obj vs lib Stuff
placement*).

`obj/CentralBank.ts` — the singleton mint/sink + world-presence anchor
(`Idea`; mint/drain logic surfaced through
`BankingApi`, developer-gated at the verb layer).

`api/banking.ts` — `BankingApi`, the thin gated forwarding shell.
`platform/idea/api/BankingLogic.ts` — the `@Unshadowable` logic singleton at
`/platform/idea/api/banking`, gated `FromModule('/api/banking#BankingApi')`; the
sealed `postTransaction` chokepoint lives here as a module-private fn.

Collections (`backend/PersistenceManager.ts`): `bank_ledger` (indexed
`fromAccount`/`toAccount`/`kind`/`at`), `bank_accounts` (unique `accountId`,
indexed `owner`/`bank`), `bank_supply` (**one row per currency**, unique
`currency`). All three carry a persisted `currency`.

⭐ **Whose accounts, and what each holds, is tracked** (sweep-2 W9):
`banking.accounts` (id → balance, currency, standing) and
`banking.accountsByOwner` (`o:<owner>`, `ob:<owner>|<bank>`) on `BankingLogic`,
and `banking.branches`, fed by the counters. The LEDGER is the truth: a posting
writes its `bank_accounts` row and the index follows that row, through one
function (`saveAccount`) — never write an account row any other way. The
nightly wipe reads the rows again (`rewarm`).

⚠ **Boot ordering is load-bearing**: `CentralBank` stands first and stands the
account indexes and the supply up, and **both throw on a currency-less row**.
Booting on an unmigrated database is therefore a fast,
harmless failure rather than a world running on money whose denomination
nobody knows — which is what makes the deploy order (**stop → migrate →
deploy → start**) enforced by the code instead of remembered from a runbook.
The `/platform/idea/CentralBank` singleton is in the bootstrap manifest.

## Open-choice decisions log

The plan flagged 6 open implementation choices; settled as reached:

1. **Mint balancing** — chose the **latter** (supply tracked explicitly by
   `SupplyAggregate`; mint/drain are supply-changing single-leg postings,
   deposit/withdraw are cash-bridge postings, the rest zero-sum) over the
   former (a finite pre-seeded CB "unissued reserve" making every posting
   literally zero-sum). *Why:* the cash↔balance bridge is single-sided
   regardless, so the former's "every posting is zero-sum" elegance buys
   nothing once deposits exist; the latter is cleaner and makes
   deposit/withdraw first-class. (Phase 1.)
2. **Account registry home** — **folded** the registry fields (owner /
   bankPath / corpoKey / isPrimary / isActive) onto the `AccountBalance`
   row in `bank_accounts`, rather than a separate `Account` Document. The
   `RenownStanding` precedent (one collection carries both key and value);
   `Account.ts` is a pure id-vocabulary value-object, not a Document.
   (Phase 1.)
3. **Tab persistence** — chose the **mixin** (state on `TabMixin`,
   session-durable, the credential precedent) over a `Tab` Document. v1
   tabs don't need to survive a restart; the cross-restart `Tab` Document is
   the deferred option if required. (Phase 4.)
4. **Crafting price source for the presented Charge** — confirmed crafting's
   `order`/`serve` exposes **no** price stance (it crafts the drink free), so
   per the requirements' "authored flat stances" the bar's drink prices will
   be an **authored price field on the `Menu`**, built into a presented
   `Charge` and settled via `settle`. The settle primitive + Charge ship in
   Phase 3; the Menu price field + the order→charge wiring land with the bar
   loop in Phase 5 (the integration point). (Phase 3.)
5. **Verb category / shape** — one `banking/` category, and (post-review)
   **dispatch-on-subcommand parents, not a verb-per-action** (the
   `chat`/`alias` precedent — the framework supports far more than the
   old-MUD flat-verb style): `bank`
   (open/deposit/withdraw/transfer/balance/statement),
   `wallet` (use/freeze), `tab` (settle/skip), plus the flat `pay`; the
   operator surface splits **`reserve`** (mint/supply, central bank) vs
   **`house`** (pnl/payroll, venue owner): `house` is gated on the venue
   seat (it once carried `requiresWizard`); **`reserve` is `requiresGovernor`** (the
   `central-bank-governor` office — see [governance.md](./governance.md)),
   the monetary-authority axis rather than code-trust. 13 flat verbs → 6, collapsing most verb collisions
   (no more banking `open` shadowing the boundary `open`). A pure view-layer
   regroup — the Api/Logic substrate is untouched. (Phase 2 surface,
   restructured post-MR review.)
6. **Branch/teller homing** — city content under `/world/terminus/eternal`
   (resolved by the plan). Sub-choice settled: **`BankMixin` on a
   teller-counter `Thing` fixture**, NOT on the branch Location — a
   Location's own `commandContributions` don't reach its occupants, so the
   affordance must come from a fixture in the room (the `Menu` precedent).
   (Phase 2.)

The currency build added three more:

7. **Registry over data-Idea + catalogue** for `Currency` — it is read on
   the hot path of `Coin.getMass()` and the scope-walk keyword getter and
   now *throws*, so an async-warmed catalogue would resolve nothing in every
   test that skips the clone pipeline; and the test-only fixture currency
   must never reach a live collection, which a registry gives by
   construction (records are code, not rows). The door to authored
   currencies stays one seam wide.
8. **`Money.of`'s currency is required, not defaulted** — a default lets a
   site silently assume the wrong currency, caught only at runtime; required,
   the compiler enumerates every site. 174 call sites, deliberately.
9. **Currency joins the account-resolution key** — accounts are
   single-currency, so `(bank, currency)` is the identity. It keeps the
   scalar `balance` and its warmed cache untouched, where a multi-currency
   wallet would have rewritten every read site.
10. **The value gate lives on `CashMixin`, not on `StackableMixin`** — a
   glob is not necessarily money, and gating the mixin gates every pile of
   ore in the world. `CashMixin` is the value-bearing marker (money-sweep,
   the money-integrity slate's question 2); `Coin` composes it and scrip
   will too.
11. **The applier writes a restore's `quantity` through the gated setter,
   and the birth check stands in front of it** (money-sweep D6). A
   snapshot's coin is reconstituted, not minted, so `PersistableLogic` is
   among the modules a coin may be born in; a row can no longer clone a
   fortune, because a coin born from a row or a clone is refused before
   the applier runs.
12. ⚠⚠ **Vault coin is reported, never added, to the conservation
   identity** — it is already on the ledger, as depositors' balances or the
   branch's till account (a float is a `transfer` to `till:<bankPath>`). The original
   `reconcile`'s skip of vault cash was correct accounting that the currency
   build briefly "fixed" into a double-count. **Before adding any term to a
   conservation identity, ask what already represents it.** The same hazard
   applies to `snapshotCoin`, which is why it counts only *non-resident*
   holders.

## Deferred seams

Lending / fractional reserve / interest / bank-failure + deposit insurance;
the governed reserve (legislative fiscal cycle); the employment
relationship (banking ships wage *payment* only); live/governed taxation;
player-run banks; the corpo faction-approval consequence of an account's
affiliation; the gray market; a full reporting/analytics surface (v1 ships
only the P&L + supply/reconcile consumers).

⭐ **A realm-level house bank** (deferred by the idea-rows build, ⚖ the
owner 2026-12-05). Every business row names its own bank (`banksAt`, 87
lines — 20 crown houses all say `goodkin`), and nothing in a realm can
say *the houses here bank with X*: no `Locality` or `Government` carries a
bank field, and an organization has no link to its realm
(`operatingLocations` is its only place link). The only default is the
global `banking.defaultCustodianBankPath`, read by `BankingLogic` alone;
the minted stall and the drilling outfit take the renter's or siter's
custodian at mint. The mechanism is undesigned, so the lines stay and
`lint:row-repeats` keeps counting them.

---

## The Attendant + Goodkin cycle (Terms · quota · royalty · re-home)

Additions from the Attendant-substrate cycle. See
[attendant.md](./attendant.md) for the storefront-attention substrate the
Goodkin bank runs.

- **The tab is gone.** The soft-credit `TabMixin` (skippable, redundant with
  pay-per-drink) was removed — **zero credit anywhere** until credit is designed
  for real.
- **Wealth is physical.** A coin's mass is currency-intrinsic (the piece's
  `massKg` × quantity), so a fortune is too heavy to carry and belongs on
  the weightless ledger. (The cycle's three-piece coinage and its
  make-change routines were retired by the money sweep: one piece at the
  ledger's unit, § Currency.)
- **Terms (`lib/banking/Terms.ts`).** A per-bank fee/minimum schedule authored on
  `BankMixin` (`data.terms`), read at each verb. Every fee is a **conserved leg**
  (customer → the branch operating account), with a corpo **royalty** split off
  the top to the corpo treasury (`ensureCorpoTreasury`, keyed on `corpoKey`) — so
  corpo income begins from the first fee. The core custodial loop (open, deposit,
  withdraw your own money) is free everywhere; fees live only on
  movement/convenience. Goodkin's schedule is near-fee-free (the one live fee is a
  light cross-corpo wire).
- **The withdrawal quota (common-pool till guard).** A per-account daily
  cash-withdrawal cap, **derive-on-read** over the ledger's `withdraw` legs since
  the game-day boundary (no counter, no scheduler — Law-2 clean), **never
  collective** (a bank run is a feature), **scaling with standing** (Circle
  membership → the raised cap; set by `enrollCircle`). Circle membership is an
  attribute of the **member**, not the account — a `<corpoKey>.circle` saved
  boolean prop on the player (the general `PropertiedMixin` every `Creature`
  carries), read off the withdrawing principal, never a field on
  `AccountBalance`.
  The sibling of the Attendant lease (exclusive) — the common-pool guard.
- **Till security.** `BankMixin.canRemoveContainable` vetoes loose removal of
  vault coin; the banking verbs open a disbursement window
  (`_beginDisbursing`/`_endDisbursing`, gated to the banking module) around the
  one legitimate withdrawal, so "loot the drawer" is impossible.
- **The opening float.** A branch's founding capital: mint coin into the till
  AND credit the branch's own operating account against it (backed 1:1 →
  conservation holds). Seeded **lazily inside `openAccount`** on the first
  customer at the branch (the counter is guaranteed live then, which a boot-time
  seed can't guarantee), idempotent — a module-internal op, not a public verb.
  Lets early ledger-credit withdrawals work before deposits accumulate.
  `banking.openingFloat` AppSetting.
- **⭐ Opening capital.** The float's sibling **one tier down**: a branch's till
  is capitalized for its customers, a *venue's account* for its trade. Minted
  into a business's operating account the first time that account is
  materialized (`ensureVenueAccount`, the same lazy-and-idempotent shape — the
  existing-account guard is what makes it once-only), logged as a `mint` with
  P&L category `subsidy`. Default `banking.openingCapital`; a Business may
  override with an authored `openingCapital:` (a distillery needs more standing
  capital than a bar), and an authored `0` deliberately opens a business on
  nothing.

  ⚠ **Why a venue needs it at all** — the asymmetry that makes this
  load-bearing rather than a convenience. `payWage` runs **no** solvency check
  (a venue runs its P&L red by design; see the deficit-as-target note in
  `payWageImpl`), but `settle` **does** — it refuses an overdrawn payer. So an
  uncapitalized venue pays staff into the red and then cannot buy stock, and
  the supply chain stops at the first `buy`. A live drive found Dave's Bar at
  −349 with a world money supply of **zero**.

- **The overdraft line.** `reconcile` reports `overdraft` — Σ of the negative
  balances, as a positive number — and `reserve supply` prints it when it is
  nonzero. ⭐ `accountTotal` **nets**, so an overdraft cancels itself out of the
  supply figure: the same live drive showed a world reporting a supply of 0,
  reconciling "balanced", while its NPCs held ~600 zorkmids of real spendable
  wages that were never issued. Conservation still holds arithmetically; what
  stops meaning anything is *money supply*. An account allowed to go negative
  is a second mint the Governor does not control — reported, never blocked,
  because running a venue red is the design.
- **Goodkin re-homed.** From the placeholder `/world/terminus/eternal/university-avenue/bank`
  into the Terminus **Counting-Houses** (`domain/terminus/counting-houses/`): a
  Locality + zone + a public avenue block (the four rival frontages as prose) +
  the banking hall (counter + Wenna) + the Circle parlor (Halloran). A complete
  **`Business`** (teller + officer positions, roster = hours, one P&L). The
  **enrollment** is a `tree-dialogue` on Halloran (verb-guided: the officer walks
  you through the real `bank open`/`bank deposit`/`pay` verbs) with a
  **`bank-circle`** dialogue effect that enrolls you into the Circle — registered
  from `lib/banking/BankDialogueEffect.ts` into the generic
  `DialogueEffectRegistry` (banking → the dialogue substrate, so the substrate
  never imports banking; see [npc-dialogue.md](./npc-dialogue.md)). The old
  university-avenue seeds are retired (a live-DB reseed is delete-and-restart;
  fresh DBs correct automatically).

## The leg-kind vocabulary (work-contracts build)

The `LedgerKind` vocabulary is now **closed and runtime-validated**:
`LEDGER_KINDS` (`lib/banking/LedgerEntry.ts`) is the source array the
type derives from, and `assertLegKind`'s switch carries an
exhaustiveness backstop — a kind the switch doesn't name **throws**
instead of falling through unchecked (the audit's one former hole; a
new kind is a compile error until its counterparty rule exists). The
"no untyped legs" acceptance is a pinned test.

The twelve kinds and their counterparty rules are the table in
[Conservation](#conservation) above. The four added by this build:

- **`escrow-hold` / `escrow-release` / `escrow-revert`** — the contract
  stake family (issuer → escrow, escrow → contractor, escrow → issuer).
  Escrow is an **agent's account at a commercial bank**: the contract
  system holds the stake in a **per-contract REAL account**
  (`Account.escrowAccountFor(id)` → `escrow:contract:<id>`, owner =
  `contract:<id>`, custodied at the default bank). Deliberately NOT a
  sentinel — a sentinel has no balance row and would take held funds
  *out of* the reconcile audit while in flight; a real row keeps
  `reconcile` green with **zero** changes to the audit. And deliberately
  not pooled: per-contract, an over-release **throws** on insufficient
  balance instead of silently robbing another contract's stake, and the
  per-contract conservation read (`escrowBalanceOf`) is the legibility
  surface ("the stakes are real because the money is locked and
  visible"). `escrowClose` asserts zero and deletes the row at every
  contract terminal — live escrow rows scale with *open* contracts; the
  ledger legs are the permanent record. See
  [contract.md](./contract.md).
- **`draw`** — the proprietor's take-home (business → proprietor's
  primary), `BankingApi.payDraw`. **Solvency-checked** — refuses when
  the business balance is short — where `payWage` deliberately pays red
  (the deficit model): a worker's wage is owed regardless; an owner
  pocketing from an insolvent business is exactly the wedge the
  distinct kind exists to expose. Surfaced as the wallet-afforded
  `house draw <amount>` verb (business resolved *from* the acting proprietor
  via `EmploymentApi.businessOfProprietor` — no parameter to spoof).

**The two-layer discipline (kind vs category).** `kind` is the
**conservation/counterparty class** `assertLegKind` enforces;
`category` (`PnlCategory`) is the **economic line** reports partition
on. The rule: **a standalone movement gets its own kind; a rider split
inside a multi-leg transaction gets its own category** — forced by
`postTransaction`'s one-kind-per-transaction shape. The consignment
sale split (kind `payment`, category `consignment`) is the shipped
precedent; the share-of-flow compensation split (kind `payment`,
category `commission`) and piece-rate pay (kind `wage`, category
`piecework` — labor income; the wage-vs-draw tax wedge stays a *kind*
distinction) follow it. New categories this build: `escrow`, `draw`,
`commission`, `piecework`.

**This vocabulary is the future tax-policy hook**: a governance rate
table over kinds/categories (wage vs draw vs commission taxed
differently) reads these rows with no rework — the reason every
economically distinct movement must carry a distinct, named leg.

`postTransaction` now returns the minted `txId` (empty offline), so a
consumer's own event chain can reference its money legs — the contract
events' `txId` link.

## Every account names a real custodian

No account is held *nowhere*. Before this build, venue/city/worker
accounts were self-custodied (`bankPath` = the owner's own non-bank
path) and the sales-tax `treasury` row had an empty one — a recorded
owner with **no accountable custodian institution** (no Terms, no cash
ops, nobody answerable if the books are disputed). The rule, aligned
with the constitutional line:

- **Only the state banks at the CB** (`Account.CENTRAL_BANK_INSTITUTION`). A
  CB account belongs solely to an organ of the polity; the sole current
  occupant is the `treasury` (the legislature's fisc — the account the
  future appropriation build draws from).
- ⭐⭐ **Ground banks at the Land Bank** (`Account.LAND_BANK_INSTITUTION`,
  alpha-money D1) — see *Coffers* below. It keeps the coffers of ground and
  nothing else: no person, no company, no escrow. Code that asks for one
  gets a `SecurityError` (`assertMayBank`, asked by both openers).
- **Everything else is private and banks at a commercial bank** — the
  `banking.defaultCustodianBankPath` AppSetting, seeded to the Goodkin
  branch (v1's one real commercial bank; diegetically the bank that
  wants the newcomer, apt for the worker wage-fallback). City
  governance inside the diegesis is *content, not the state* — Terminus
  is group-owned land, so the city budget is a private account like any
  other. Corpo treasuries already bank at their corpo's own branch.
- **Escrow follows the real model** — the contract system's
  per-contract accounts are custodied at the default commercial bank (a
  future seam: escrow custody as a competitive bank product on Terms).

**WHICH custodian is a relationship, never a code default.** The
custodian of each account class is derived from who the account is for:

- **A business banks where its authored `banksAt` says** — an
  **institution key** (`banksAt: goodkin`) on the Business seed (next to
  `proprietorPath`/`positions`), resolved through the ONE seam
  `EmploymentApi.operatingAccountOf(business)`. ⭐ A house with no
  `banksAt` uses the **coffers of the ground it lies on**; on ground nobody
  holds it has no account (refused loudly — the
  no-operator-to-collect-the-fare precedent). An authored bank
  is what makes the custodian choice *matter* when the other corpo
  banks land: your bank's Terms price your fees, and every fee routes a
  royalty to your bank's corpo. All seven former call-site defaults
  (bar/store income, the TPA fare operators, wage + piecework payers,
  the draw, `job post --business`) route through this seam. The six
  shipped Business seeds author `banksAt: goodkin` (one edit each to
  defect). ⭐ **In the alpha's places two do** (alpha-money W9): Pantera's Box
  Studios, a private company, and the Exchange, a utility of its own. Every
  other house there is paid from coffers ([§ Whose coffers](#whose-coffers-the-alphas-places-use-alpha-money-w9)).
- ⭐ **Nobody but a player, a house or a piece of ground keeps an account**
  (alpha-money D6) — see *Out and straight back* below. A **player is never
  silently signed up for a bank**: no primary account → a wage is paid in
  coin or owed / the piecework settle refuses / the flow-split doesn't
  fire — they open their own at a branch.
- **Escrow is custodied at the ISSUER'S bank** — the per-contract
  account opens wherever the funding account is custodied (*your* bank
  holds *your* stake), pre-positioning escrow-as-a-bank-product on
  Terms. The default is only the last resort for a legacy funding row
  with no recorded custodian, and for a stake out of coffers: the Land
  Bank holds no escrow.
- **The Teleport Authority banks as a Business** — see the TPA note in
  [fasttravel.md](./fasttravel.md): a minimal TPA Business
  (`fasttravel.tpaBusinessPath`) owns the network-fee income at its
  ground's coffers, which are the treasury; the legacy raw `tpa` accumulator
  row is re-owned to it at boot.

Mechanically: `ensureVenueAccount` **refuses** a custodian that names
no real institution (accepted: `central-bank`
(`Account.CENTRAL_BANK_INSTITUTION`), the default-custodian setting, or
an institution with a live `BankMixin` branch), and an idempotent
**boot restamp** (`BankingApi.boot`) migrates legacy rows — the
pre-institution `bankPath` branch paths map to institution keys (a live
branch's path → its `getBank()`, the CB path → `central-bank`, else the
default), the `treasury` row → the CB, the bare `tpa` row → the TPA
Business, anything still custodied nowhere → the default — a
**cache-field fill, never a money movement** (balances and conservation
untouched). `banking.defaultCustodianBank` (`goodkin`) is therefore
**the restamp's last resort, not a default to build on** — nothing else
should pass it. Behavior-preserving: these accounts move money by
transfer only (never the till), and liquidity≠solvency is already the
shipped branch-book property, so Goodkin's cash physics are unchanged.

### ⭐⭐ Coffers — a piece of ground's money (alpha-money D1, D2)

One account per piece of ground that has coffers, owned by
`coffers:<extent>` and opened on nothing at first
touch. `BankingApi.coffersOf(path)` → `{ extent, accountId, bank }` asks
`ParcelApi.coffersOf` whose they are ([parcel.md](./parcel.md)) and finds the
account; every house on that ground with no `banksAt` is paid into it and
pays from it. It is the only door that opens one: `ensureVenueAccount`
refuses a `coffers:` owner, so no caller can start a ground's money at a bank
it names.

⭐ **The Compact's coffers ARE the treasury's account** — owned by
`Account.TREASURY_OWNER`, at the Central Bank, opened by whoever asks first
and only once. So, of coffers, never assume:

- **which bank** — read `bank`. They start at the Land Bank, the treasury's
  are at the Central Bank, and a holder may move theirs;
- **the `coffers:` prefix** — the treasury's owner key has none
  (`BankingLogic`'s `isCoffersOwner` knows both kinds);
- that *what the Land Bank holds is not the state's* covers all of them: it
  covers every ground's but the state's own.

#### Whose coffers the alpha's places use (alpha-money W9)

Every one is two lines in two packs' claims, and each side says so
([parcel.md](./parcel.md)); `alpha-coffers.shipped.test.ts` reads them all.

| uses | who |
|---|---|
| **Dave's Bar's**, its own | the bar, the lounge round it, Market Street's four shops and its carrier |
| **the treasury** | the bank's branch and the Compact Utility on Market Street, the travel network, Saxonberg |

- ⭐ The bar's ground is **its own row**, `/world/lounge/idea/business`, titled to
  the lounge's people: coffers are called by what stands at their extent, so they
  are *Dave's Bar's* wherever they are asked from. ⚠ Not its room: a premises of
  its own there would part the lounge's one drain and one bin (`Reclaimer`, `Midden`).
- ⚠ The utility pays the treasury's money for what comes over the intertie, and
  that leaves the world: it is not the bar's to lose.
- **They open empty.** New money goes straight in: `reserve override <amount> to
  <who or place>` takes a member, a house or an office's body, `here`, or a path,
  and answers whose coffers it went into. Until then the bar's people work, no
  player is offered a shift, and its opening orders wait
  ([employment.md](./employment.md)).
- **The Minister's `treasury appropriate … --from <place>`** exists to be refused
  (`appropriate-another-ground`), and so are a company's commands at a house on
  coffers (`house draw|book|pnl|payroll` → `house-on-coffers`).
- **The Land Bank** is an organization
  (`/compact/executive/organization/land-bank`) headed by the Comptroller's office.
  Whoever names it to `bank … at` is told it is for ground, and which bank would
  have them, on what street, off a branch that stands (`land-bank-for-ground`).

### ⭐⭐ Out and straight back (alpha-money D6–D8)

*A purse moves only when a player is at one end.* A person who is not a player
has no account, no card of their own and no purse: what they are paid goes into
the **coffers of the ground they work on**, and what they spend comes out of the
same ones.

- **`BankingApi.receivingAccountOf(key, at?)`** is where money sent to anybody
  lands, and the one place that asks what the payee is: an account of their own
  if they have one; a player with none → null (coin); a house → its own, or its
  ground's; anybody else → the coffers of the house `at` (what they are paid for),
  else of whoever employs them, else of the ground their path lies on; null on
  ground nobody holds. Ask it of a **payee**; `primaryAccountIdOf` is for a payer.
- **Where payer and payee are one piece of ground's coffers**, `legBetween` makes
  a leg whose two ends are the same account and whose `toParty` is the person. It
  is a whole ledger row — kind, category, act, who — and moves nothing, so it
  clears with the coffers at zero. `assertConserving` admits `from === to` only
  with a `toParty`, and `postWithin` only on coffers: a company still cannot pay
  itself. ⭐ A new reader of `bank_ledger` uses `row.deltaFor(accountId)` (0 for
  such a row) and `row.cameStraightBack()`, never `toAccount === mine ? + : −`.
- **Nothing changed hands, so nobody has a share of it**: no sales tax, no
  creditor's split, no commission (`settleImpl`).
- **What they order** (`Patron`) is paid that way, so the bar's people eat and
  drink where their own ground's coffers are the till and buy nothing next door.
  A charge part of which would really leave (a player's consigned good) is refused
  them.
- ⭐ **A ride** is the one thing they pay somebody else for (`comesBackTo`, category
  `fare`): a carter on the travel network has no player at either end, so his fare
  is a line in his own ground's book and the network has none of it.
- **A company** (`banksAt` authored) still pays its hands' wages for real, into the
  coffers of the ground it stands on.
- **Coin** put in their hand is banked the same way: `settle`'s cash leg does it for
  a payment, and `give` asks them to `passOn` the coin once it has changed hands (`Patron`). Coin
  they `collect` from a jar, or pick up, they carry.
- **Into the Land Bank a transfer costs nothing** (`transferFeeFor`). A card payment
  never cost a fee; a transfer does by the payer's bank's Terms, and a tip to one of
  the bar's people, who used to bank beside the payer, would have begun to.

### ⭐⭐ By what right money leaves coffers (alpha-money D5)

`clearCoffers` is the one check, and there is no way to a ledger row round it:
`postWithin` takes a `Cleared` and nothing else. Every door of `BankingLogic` says
by what right it posts (`postTransaction(kind, legs, right)`), or `null`, *this
takes nothing out of any ground's coffers*, and one that says so and does is
refused. It nets the legs first: a posting that leaves no coffers with less, a
sale paying its own tax among them, needs no right, and ⭐ a company's money is
never asked about.

| right | who has it | what it may pay |
|---|---|---|
| `holder` | a player who holds the ground (D4), asking by hand: not a brain, not a token. Where more than one could, another's yes | anything: `coffers take` and `coffers pay`. ⚠ No yes can be read until alpha-money W6, so a ground with more than one is refused |
| `minister` | whoever holds `minister-of-finance`, acting | the treasury's, and no other ground's |
| `governor` | whoever holds the Governor's seat | a retirement, out of the treasury |
| `seat:stock` | somebody who buys for a house on that ground (`buysFor`) | a house, other coffers or a job's stake, and what a player is selling (below). ⛔ Never a person's account otherwise, never coin, and never a gift (`category: transfer`), not even one that would come straight back |
| `engine:<cause>` | nobody: the code named in `ENGINE_RULES` (`lib/banking/CoffersRight.ts`), posting the kinds and categories it names | a wage (set aside, or paid), a supplier, power, a till's float, a posted job; out of the treasury alone, the arrival, the opening advance and unclaimed property |

- ⭐ **A seat buys what a player is selling** (a consigned good) only as stock: a
  line its house is short of, at no more than the usual supplier asks
  (`Business.stockWorth`, counted over the house's own places). The
  `Charge` names the `good`; else the card says no. ⚠ One rule (`worthAsStock`),
  built while the owner has still to say whether a seat may at all.
- **A `SecurityError`** is the backstop, recorded on the ground's own diagnostics,
  since nobody reads a keeper's error. A door a person knocks at asks
  `clearCoffers` first, which posts nothing, and words its own no.
- **Who is acting is read in one place**, `actingParty()`, at the act, and no door
  passes it. ⚠ A line somebody types and a line of a script they started look the
  same to it today; telling them apart is a field there.
- **`LedgerEntry.right`** keeps the word on each row out of coffers
  (`engine:returned` for out and straight back, `engine:sales-tax`), and says when a
  seat's or an office's was ` unprompted` (a brain's) or ` by token`. It is kept
  there because no act has a record of its own: `actId` joins rows, and nothing
  says how the act arrived.
- ⭐ **Adding a posting site:** state its right, and its line in the census in
  `CoffersRight.test.ts`, which reads the source and fails on a site it does not list.

### ⭐⭐ The `coffers` verb (alpha-money W5)

What the ground under your feet holds. On every person (`PersonaMixin`), as
`house` is: anybody may put in, and the ground says who may do the rest.

| typed | who | door |
|---|---|---|
| `coffers`, `coffers book` | a member of what holds it: the owner, an office's holder, `CompactApi.isCommitteeMember`; of the treasury, the Minister | `coffersBook(path, span)` |
| `coffers put <amount> "<why>"` | anybody | `coffersPut`: an account of theirs that covers it, the primary first, else coin in hand. No fee |
| `coffers take`, `coffers pay <person>` | the holder (`holderLacks`); ⛔ no agent | `coffersTake`, `coffersPay`: their bank, else coin if they are here |

- Each door answers `{ ok: false, reason, facts }` or the facts of what was done,
  and a row under `reasons/banking/coffers/` words either. Somebody who is no
  member is told nothing of what there is.
- **What they are called**: the house standing where you are that is paid from
  them and lies on that ground, else the ground, by its own place's name, its zone's, or its
  path's last word (*the lounge*); *the treasury*.
- **Today** is the game's day, and its rows are read by `at`. What came straight
  back is one sum there, and a line each in the book.
- A reason is kept as it was typed and said after *for* (`GrammarApi.asCause`:
  *found the missing keg* → *finding the missing keg*).

### ⭐ A shift's wage, held (alpha-money D9)

`setWageAside` and `payHeldWage` (`EmploymentLogic` alone calls them) hold a player's wage
in an account of the escrow family, `escrow:contract:shift:<house>|<worker>`: a real row,
so it is counted, under *held for jobs*. Every row of it, in and out, is category `wages`,
so the coffers' own book and P&L read what the shift cost with no new category; the memo
says which shift. `coffers` adds a shift's rows into one line (*Mara Voss, a shift −4*),
and `coffers book` has each. `payHeldWage` sends back what was not earned **first**, so
what is left is the worker's whoever comes for it and whenever. What they do about it is
[employment.md](./employment.md) § A player's wage is set aside.

> **History (work-contracts build, `3969a34e..d8389518`).** This build
> added the closed `LEDGER_KINDS` vocabulary + the escrow family +
> `draw` (the leg-kind sections above), then two review rounds reshaped
> custody: **custody is a relationship, never a default** (`banksAt` /
> payer-derived / escrow-at-the-issuer's-bank; the default became the
> restamp's last resort, read from `banking.defaultCustodianBank` with
> NO code fallback), and **the bank became an institution** — accounts
> re-keyed from `{owner, bankPath}` (a branch counter's templatePath) to
> `{owner, bank}` (an institution key; `BankMixin.getBank() = authored
> ?? corpoKey`). `AccountBalance.bankPath` survives only as a legacy
> hydration carrier the boot restamp migrates and clears — remove with
> the terminus-banking build.

## The economic bootstrap (2026-09) — how money enters, and the floor

> Full treatment: [credit.md](./credit.md). This section is the
> banking-side summary.

- **Four real → real leg kinds** — `advance`, `repayment`, `appropriation`,
  `escheat` — and the categories `window · perpetual · override · retire · advance ·
  repayment · interest · terms · appropriation · escheat · unclaimed ·
  recovery · arrival · opening`. A `mint` is now ONLY the two rules'
  (`reconcilePerpetual`, `windowAdvance`) and the recorded `override`
  (`mint` and `issueCash` are test-only); `lint:no-authored-faucet` holds
  every other site at zero. The two drains a coin's loss posts are the
  categories `shrinkage` and `write-off` (§ The boot audit).
- ⭐ **THE FLOOR**: `postTransaction` projects each real account's net
  against its cached balance before it writes — no leg drives an account
  negative, anywhere. `payWage` refuses a wage the employer cannot cover;
  the employment seam decides what happens instead (a draw or a refusal).
- **The treasury** is `/compact/executive/organization/treasury`'s account at the Central Bank;
  `treasuryAccountId`, `appropriate` (Minister of Finance → a payee's
  primary), `disburse` (balance → coin in hand: a withdrawal, not a mint —
  cash genesis for the Arrival Note), `advance` / `payTerms` (the ladder's
  legs), `escheat` / `reclaim` (the estate's).
- **Vault coin is not in the audit identity**: deposited coin is backed by
  balances; the till fills from deposits. The old till float (a mint) is
  gone. ⭐ A branch may still stock its till from its OWN reserves
  (water supply, `floatTillImpl`): on a withdrawal the till cannot meet, it
  draws the shortfall — rounded up to `banking.tillFloatQuantum`, the
  central bank governor's dial — as a `transfer` from the branch's own
  account, then its corpo's treasury, to the branch's till account
  `till:<bankPath>`, with the coin issued into the vault against it.
  Supply-neutral and identity-neutral; a branch with no
  reserves still refuses (AC#13). `reserve override` is ledger money with no
  coin behind it — the case the till is designed to refuse; a walk wanting
  cash arrives a character with the Arrival Note (`/auth/test-arrive`).
- ⭐ **A lane's outstanding is a warmed read**: `SupplyAggregate.lanes`
  carries the per-category minted/drained sums the same post keeps;
  `laneOutstanding` never scans the ledger. `recomputeSupply` rebuilds them.
- **The freeze** (`frozenReasonOf`): withdraw / transfer / draw / a settled
  charge's payer refuse when the account's owner is dormant or its house
  closed — never at the chokepoint, so an estate's own legs still move.
- The **reserve** verb: `reserve` (the dashboard — two lanes, the three
  numbers, the default rate, the index, overrides and retirements on the
  record), `reserve supply`, `reserve set <reserve.*>`, `reserve override
  <n> to <who> "<why>"`, `reserve retire <n> from <who> "<why>"`. `reserve
  mint` no longer exists.
- ⭐ **The reserve's recorded sink — `reserve retire`** (test-world-lifecycle
  D10, owner ruling 2026-11-20). The override's exact inverse: one `drain`
  leg, the account → ISSUANCE, category `retire`, memo the Governor's
  reason, actor the officer from context (`BankingApi.retire`). The supply
  falls by the amount; the dashboard prints `retired on the record` beside
  the overrides; the holder is told when present, and the statement carries
  the row either way. ⛔ **Never partial**: an amount the account cannot cover
  is a `retire-over-balance` refusal and nothing posts. Before it existed the
  reserve could only mint by hand, so a supply inflated by mistake (or by a
  test run) had no correction on the record. Governance (lens 7): it judges a
  person's account — the criterion is the Governor's stated reason, the
  appeal goes through the Governor's office, and it is tier B (the code fixes
  who may do it; the polity cannot widen it). The wire suite's purge is its
  first caller. The **treasury** verb: `treasury` (the book), `treasury
  appropriate <n> to <house>`.
- `Terms.loanRatePerGameYear` + `Terms.repaymentShare`: a bank that lends
  posts its rate beside its fees; `BankCounter.lends()`.

## History

- **Privacy holes** (`6a8386634f..HEAD`, 2026-12, W0 + W4) — the ledger,
  P&L, instrument and contract reads and a person's `balanceOf` gated on
  their owner; `opensBooksTo`; `payTerms` refuses `insufficient-funds`.
  § Who may read an account.
- **The currency build** (2026-08-05, `c1b9b711…52f65257`) — the money
  substrate generalized from one *implicit* currency to N, shipped with
  exactly one. `credit` → **zorkmid** (the word went to the deferred lending
  subsystem); denominations became **structural** `(currency, faceValue)`;
  `currency` threaded through all three `bank_*` collections; conservation
  became per-currency with a **permanent** no-crossing rule; the cash-side
  `setQuantity` hole was gated; and `reconcile` split into a sync
  circulating read and the complete `fullReconcile`.

  ⚠ Three defects in that build were found **only by driving the client**,
  not by the suite — embody was broken by the new gate (the tests call
  `issueCash` from a root execution context and stub `clone`, so they never
  exercised the real caller or the hydration path), a coin stack rendered
  as *"4 a 5-zorkmid pieces"*, and the new vault term double-counted the
  branch float. The lesson is the one the project already holds: **green
  tests are not a working flow.**

## Reads that do not reach the database (db-performance, 2026-11)

**Which accounts a person holds is answered from two trackers**
([tracked-collections](./tracked-collections.md)): `BankingLogic.ACCOUNTS`, each
account's balance with its row's meta beside it (owner, bank, primary,
active), and `ACCOUNTS_BY_OWNER`, its ids by who holds them. Every account
row is written through the logic's one `saveAccount`, which keeps both
current and never pushes a row's balance over the posted one (a posting
keeps the index fresher than any row an earlier read handed out). So
`accountsOf` and a read of one account cost no round trip once warm. ⚠
A path that saved an account row any other way would leave them stale —
there is none today; keep it so. The nightly wipe reads both again
(`BankingApi.rewarm`).

The employment layer's "has this venue had its opening advance?" check
remembers a venue account it has seen with ledger rows (a ledger is
append-only, so once true, always true) instead of reading two ledger
finds on every paid act.

## Who may read an account (privacy-holes, 2026-12)

Money keeps **fixed audiences** — no setting widens them. Each read checks
its reader in the logic singleton, before the query, so a command, a
wizard's `eval` and a pack's code get one answer
([access.md § `isReader`](./access.md)):

| read | who passes | else |
|---|---|---|
| `entriesFor`, `latestDayOf`, `profitAndLoss` | the account's owner (`partyOf`), the system, or — the owner an organization in the world — its people, `opensBooksTo` | `accounts-not-yours` |
| `ContractApi.instrumentsOf(ownerKey)` | the same, for the owner key (checked before its `reconcileNotes` side effect) | `accounts-not-yours` |
| `ContractApi.contractById`, `eventsFor` | the issuer, claimant or holder, each organization by its seat leg; a missing contract is a skip (`null`/`[]`) for anyone | `accounts-not-yours` |
| `balanceOf(accountId)` — **sync** | a **person's** account (owner under `/platform/agent/Avatar/`): the owner or the system; any other owner reads as before | `accounts-not-yours` |

- **`Organization.opensBooksTo(actor)`** — `employs || hasProprietor`, the
  disjunction `BankingControllerBase.resolveHouse` and the bank book's
  lender check used to compute in controllers (a purchasing seat is a seat,
  so `employs` already admits it). An organization not loaded admits only
  the system; an owner nobody knows (`''`) admits only the system.
- **The account lookups are untouched** (`primaryAccountIdOf`,
  `accountIdsOf`, `ownerKeyOf`, `custodianOf`, `corpoKeyOf`): they say which
  account to pay, not what is in it, and every payment site resolves a
  payee through them. **Institution balances** (a house, a corpo, the
  treasury) stay readable by code.
- **The world's machinery reads as itself**, by `AccessApi.asWorld` in the
  logic tier, each a derived fact: has a house any ledger rows
  (`operatingAccountOf`), a borrower's purchase count (`completedTermsOf`),
  an absent member's balance (`recoverNote`, `escheat`).
- ⭐ **`payTerms`' shortfall is `Refusal('insufficient-funds', { amount })`**
  (it was a plain `Error`; `Refusal` extends `Error`, so every catching
  caller is unchanged). The energy pack's midnight settle runs as nobody
  and cannot elevate, so it no longer peeks at a customer's balance: it
  attempts the charge and reads the refusal ([energy.md](./energy.md)).

## Tropes build 1 (2026-11) — legs name people and the act

Every leg stamps `actId` / `causeId`, `fromParty` / `toParty` (each
account's recorded owner — a person's identity path or an institution's, or
the person paid where they keep no account of their own;
`''` for a sentinel or escrow leg, read off the warmed index, no await) and
`heldBefore` (what the paying account held before the posting — the share
of means a gift was). A `transfer` leg between two people is a `give` beat,
a `sales` leg an `exchange` — see [narrative.md](./narrative.md).

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Custody Is a Relationship, Never a Default
> **ap** · reach `local:banking` · guard `judgment` · caught `review` · live
> **Rule:** Don't pass a default custodian bank at a call site — derive the custodian from who the account is for, and refuse when none derives.

Every bank account names a real custodian **institution** — and *which*
institution derives from who the account is FOR, never from a call-site
constant.

```typescript
// WRONG — a call-site default silently makes one bank the custodian of
// the whole economy (and hides an authoring decision inside code):
const account = await BankingApi.ensureVenueAccount(
  business.getAccountPath(),
  BankingApi.defaultCustodianBank(),   // ← not yours to decide here
  "",
);

// RIGHT — the business's authored custody term, through the one seam:
const account = await EmploymentApi.operatingAccountOf(business);
// (banksAt on the Business seed; missing = refused loudly)
```

The relationship table:

| Account | Custodian derives from |
|---|---|
| A company's operating account | its authored `banksAt` (a term on the Business seed) |
| A house with no `banksAt` | its ground's coffers, wherever those are kept |
| A person who is not a player | none: they keep no account (`receivingAccountOf` → their ground's coffers) |
| A **player** with no account | nobody — refuse; players open their own accounts (never silently signed up) |
| Contract escrow | the **issuer's** funding account's bank |
| The `treasury` (the one state account) | the CB (`Account.CENTRAL_BANK_INSTITUTION`) |

`banking.defaultCustodianBank` exists for exactly one consumer: the boot
restamp's last resort over legacy rows where no relationship is
derivable. It is an AppSetting with **no code fallback** — unwarmed
means *no default custodian*, and consumers refuse rather than invent a
bank. See [banking.md](./banking.md) § Every account names a
real custodian.
