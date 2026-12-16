# Money sweep — requirements

**Kind:** refactor/sweep (a bug sweep with one design piece: the boot write-off)
**Leads from:** kernel. First consumer: the launch world itself — the lounge's TPA, Dave's Bar, Market Street's
shops and the Buttonwood counter all move money on day one.
**Scope estimate:** ~8 waves · ~16 blocking-drive steps · kernel + `tpa`, `transport`, `energy`, `trade-shopkeeping`
packs · ⚠ a shared mechanism changes (every posting is serialized), so the plan owes a consumer census.

Every open zorkmid issue, verified against master `1f0edd2861` on 2026-12-13 by three read-only passes (each claim
re-read before it went in). The owner: *"really anything related to the money or banking is in scope."* Seeds:
[money-integrity-slate](../slates/tech-debt/money-integrity-slate.md) (pass 1 census, the write-off doctrine, passes 2
and 3), and the `money-audit` issues.

## What already exists

- **The ledger is sealed within a posting** — `postTransaction` validates every leg; `mint`/`drain` are the only
  supply-changing kinds; `reserve supply` reads the identity. Cash is bearer coin (25/5/1), off the ledger.
- **One connection's commands already run one at a time** (since 2026-08). Two connections on one account, a tick or
  an NPC acting against a command, are not ordered against each other.
- **The opening advance is already guarded** against a double ask. `localTaxShare` is already clamped. Neither is in
  scope.
- **#209 is closed but was never fixed** — only docs commits cite it. It is reopened here.
- Nothing makes change anywhere; the Arrival Note pays 20z as four ⊙5 pieces.

Therefore what is genuinely new here is: **one ordering for every money movement**, **conversions that complete or
not at all**, **coin that only the reserve can make**, **the boot audit that writes off a shortfall and alarms on a
surplus**, **a conservation property test**, and **four product answers, ruled** (change, an unbanked wage, a business's
money authority, unrepaid window money).

## The worklist — every finding, its fate

| issue | finding (still present unless marked) | fate |
|---|---|---|
| #209 / #272 | balance update read-add-save across an await; first-touch duplicate rows (accounts, escrow); the floor reads the cache; the perpetual check-then-mint | **fix** — one ordering for postings |
| #272 | escrow complete/claim/breach/expiry double-move; `clock off` vs the roster tick double wage; house-wage arrears twice; retail `buy` last good, consigned listing, `sell`, `rent` — money first, re-check never; Arrival Note double; card post then cash fallback double charge (TPA, `settleSale`); Exchange double install, renewal after restart; harbor `pay`; power arrears/credits | **fix** — state flips before money moves, re-check after |
| #272 | two connections on one account run commands at once | **fix** — order commands per account, not per socket |
| #271 | death saves the body WITH its gear before the gear moves to the corpse; `reembody` returns it; each dead relog spills it again | **fix** |
| #273 | cash settle burns coin before the post (partial burns on `inexact-cash`); disburse/issueCash/Arrival Note post before coin exists; deposit moves coin first, ignores currency, no location check; withdraw ignores a short pay-out; stack split race mints | **fix** — each conversion whole or nothing |
| #270 | a Coin row clones a fortune; `quantity`/`currency`/`denomination` writable by assignment (denomination retired by Q1); go-live revalues live stacks; the custom stack is invisible to the audit | **fix** — only the reserve makes coin |
| #274 | `mint`, `override`, `issueCash`, `windowAdvance`, `drain`, `payTerms`, `retire` open to any caller and to `eval`; the faucet lint misses `override`/`windowAdvance`; the PM's `reserve.*` change is unrecorded | **fix** |
| #276 | destruct backstop never writes; sign-out window; no restore latch (wider than filed); `Avatar.restore()` an open duplicate door | **fix** — capture before destruct; the latch; retire `Avatar.restore()` |
| #276 | crash duplication from kept containers (chest + purse both hold the coin after kill -9) | **fix** — a kept container captures when coin leaves it |
| #277 | the till float reads as a shortfall; snapshot coin keyed by scope hides siblings; circle snapshots counted; no boot audit | **fix**, then **build the boot write-off** (slate doctrine, four rules) |
| #275 | `house payroll` pays anyone any amount; self-dealt house bounties; bearer uncapped house card | **fix** — ruling Q3 |
| #278 | supplier terms debt vanishes; stocking arbitrage pump; sales tax a second posting; `collectMinor` skips the tax base; TPA mana drawn before the fare; free ferry on a failed fare; tip-jar message units; loan record before advance | **fix** |
| #279 | window money never extinguished on a clamped repay or a default | **fix** — drained (ruling Q4) |
| #312 | a cash sale that can't settle serves free and silent | **fix** — ruling Q1 |
| #193 | `clock off` with no account drops the wage and says it settled | **fix** — ruling Q2 |
| #191 | the line's mutators ungated; `bankFor` ignores license/works; uninstall by ambiguous leaf; the price can move after the prompt; works re-found only at login; carried implant shows the line | **fix** the first five; the implant is an augment-design question → **deferred** to [aether-devices](../subsystems/aether-devices.md) as a slate line; travel-card migration moot (content reset) |
| #260 | the TPA board prices from the actor, not the reader | **fix** — the board prices only for its reader |
| #215, #229 | two wire drives assert old money units | **fix** the tests |

## Goals

- **No operation changes the total value in the world except a recorded mint or drain** — proved by a property test
  over the object layer, not only the ledger.
- Two commands, two connections, a tick and an NPC can race any money path and the books still balance.
- Coin exists only because the reserve issued it; no row, field write, save or restore makes more.
- After any restart, `reserve supply` balances: a shortfall is written off on the record with its reason, a surplus
  alarms and is never posted.
- Every money refusal is said in words; no sale, wage or fare fails silently.

## Non-goals

- **A hostile wizard with code access** — the boundary is code-trust (access.md); this build closes mistakes, open
  doors and `eval`. → nowhere, deliberately (slate Q5).
- **Credit design** (new rungs, rates) → [credit-slate](../slates/society/credit-slate.md).
- **The implant-shows-the-line question** → aether-devices, a slate line.
- **Two-tier currency features** (new coinage, exchange between currencies) → currency-slate.
- **Non-money crashes** in the same files (#264, #265) → the general bug sweep.

## Placement

Kernel (banking, contract, employment, persistence, stacks, connection) plus the money paths in `tpa`, `transport`,
`energy` and the shop substrate. No new pack. A second venue needs no code: everything here is a rule every venue
already sits on.

## Collisions

Every place money moves in the launch world: the lounge's TPA console and booth, Dave's Bar (payroll, house card,
tips), Market Street's shops and Goodkin branch, the Buttonwood counter, the Arrival Note, the reserve's offices (PM,
Governor). Siblings in flight touch `EmploymentLogic` (floor: hiring; alpha-places: shift placement) and
`ContractLogic` (one-clock: rate wording) — merge conflicts, not overlapping design.

## The surface

**The command sheet** — no new verb. Changed behavior only:
- `house payroll <worker> <amount>` — refused unless the worker is on the roster (and within question 3's rule).
- `bank deposit` — refuses coin of another currency and coin not in your hands.
- `reserve supply` — gains the last boot audit's lines (below).

**How a person gets the verb** — unchanged.

**The transcript**
```
> order coffee                       (⊙20.00 in coin)                                        [Q1]
The barista pours you a coffee. That's 2 zorkmids.      (the shipped line, kept — owner 2026-12-15)
> order coffee                       (⊙1.00 in coin, no card)
That's ⊙2.00 — you have ⊙1.00.
> i
… a purse of coin (⊙18.00)
> clock off                          (no bank account)                                       [Q2]
You clock off at Dave's Bar. Your wage, ⊙6, is paid to you in coin.
> house payroll iffy 500             (Iffy is not on the roster)
Iffy doesn't work here.
> reserve supply
… In balance.
Last boot audit (06:00): ⊙14.00 written off — 3 attributed (destroyed coin), ⊙0.25 residual.
> reserve supply                     (a surplus was found)
⚠ OUT OF BALANCE: ⊙40 more in the world than was ever issued. Not posted — this is a bug.
> bank deposit 5 dollars
That isn't zorkmid coin; the bank takes zorkmids.
```
A lost race reads as the ordinary refusal of the state it finds: *"Someone else just bought the last one."* · *"That
job is already claimed."* · *"That shift is already settled."*

**Added from the plan's gaps (owner, 2026-12-13):**
```
> give 50 zorkmids to iffy           (coin is named by value; ⊙0.50 or 0.5 zorkmids for hundredths)
You give Iffy ⊙50.00 in coin.
> house payroll iffy 9               (Iffy is owed ⊙6.00)
Iffy is owed ⊙6.00; paying more is for whoever appointed you.
> bank deposit 5 zorkmids            (the coin is on the floor, not in hand)
You need the coin in hand to deposit it.
> reserve supply                     (the boot audit could not read every snapshot)
Last boot audit (06:00): incomplete — nothing written off.
(author) clone /stuff/thing/Coin
Coin is issued by the reserve, not authored or cloned.
```

**Added at review (owner, 2026-12-16)** — each said by its reason row:
```
> bank borrow 50                     (the reserve's window is shut — the alpha)
Goodkin refuses: the reserve's window is shut, and it finances no stock against it.   (the lending bank's name)
> order wash jumper                  (the house ruins it; the tariff indemnity is shut — the alpha)
… The house pays no cover just now.
> pay iffy 5                         (a house card, held by someone who does not buy for the house)
That card doesn't draw on an account you can spend from.
```
*"That's ⊙2.00 — you have ⊙1.00."* is the short-of-cash wording everywhere (fares, hires, sales). One coin weighs
0.02 g (⊙500 = 1 kg). Money Act 4.1 reads: *"Amounts are counted in hundredths. Coin is a single piece worth one
hundredth, and weighs what its value says. Coin pays any amount exactly."* A defaulting bank's uncovered window
remainder stands as its debt to the reserve, drained as money arrives. An unbanked worker absent at settlement is owed
the wage (`house book`) and paid in coin at their next `clock on`/`clock off`. The coin keeps a one-value
denomination so a second piece is a list entry.

**What others see** — unchanged; a refused sale shows nothing to the room.

**Names** — *write-off*, *shrinkage* (the reason on a destroyed-coin entry), *boot audit*. Checked against
banking.md's vocabulary; no collision.

**Defaults and settings** — none new. The `reserve.*` dials keep their offices; every change by either office is now
recorded as a deed.

**Costs and who may**
- `mint`, `override`, `issueCash`, `windowAdvance`, `drain`, `retire` — the reserve's own code, on the Governor's seat
  where a person asks; never `eval`.
- `payTerms` — the parties to the terms.
- Coin is cloned only by the reserve's issuance.

**What happens on its own** — at every boot, after the world has read every snapshot, the audit runs once: a shortfall
is drained as a write-off on the record; a surplus alarms (log + `reserve supply`) and is never posted; an incomplete
read posts nothing and says so. Destroyed coin posts its write-off at the moment it is destroyed.

**Who carries it** — every money holder already; an NPC's wage, purse and death follow the same rules as a player's.

**The author's surface** — authoring a `Coin` row, or `data.quantity` on coin, is refused at load with a reason; the
blessed path for "coin in this chest" is a seeded float issued by the reserve.

**The examples it ships** — none; no new consumers.

**The screen** — none.

## Surface decisions (decided by lens; owner questions marked)

1. **Coin is uncloneable except through issuance** (slate Q1). *Lens 6 — who pays:* coin that appears without a payer
   is a faucet. Closes #270 in one stroke.
2. **Destroyed coin posts a write-off where it dies** — one site, the already-accounted paths marked (slate rule 4).
   *Lens 6.*
3. **The boot audit's four rules** — write-offs automatic, write-ups never, fail closed, two tiers. Already decided
   2026-09-24 (slate). Shrinkage entries join the reset keep set when money stops being wiped.
4. **A lost race refuses in words** with the state found, never "went wrong". *P3.*
5. **`Avatar.restore()` is retired**, not guarded — its only caller is a test. *Lens 2: one door per job.*
6. **The TPA board prices only for its reader**; a board shown to others shows the fare without the ✓. *Lens 4:
   another person's money is private.*
7. **Q1–Q4** — ruled by the owner, below.

## Owner rulings (2026-12-13)

- **Q1 #312 — one coin, worth the ledger's unit (⊙0.01); no denominations** (revised twice the same day; the owner:
  *"what are we getting out of having different denominations at all?"* → *"I think this is fine for now. weight is
  actually a real issue but I also like that it keeps people from doing large cash transactions. still, if people want
  multiple denominations they can vote for it like anything else. as long as it's easy to do in the code."*).
  - A purse is one stack, shown by its value (*⊙20.00 in coin*); paying splits the stack. Every price is paid exactly in
    cash, so there is no change, no `inexact-cash`, no largest-first payout, and nothing can be revalued through a
    denomination.
  - **Weight stays real:** the coin carries a per-unit mass, so a large sum in cash is heavy. That is a reason to bank
    and a brake on large cash deals, and the owner wants it kept.
  - **Denominations stay a decision the polity can make.** The currency keeps its list of pieces, now one entry, and
    adding a piece is a change to that list, not a rewrite. The design it would bring back with it is already recorded:
    change is made by breaking the payer's coin at payment, value-neutral, with the broken piece marked accounted. That
    was the ruling this replaced.
- **Q2 #193 — an unbanked wage is paid in coin** into the worker's hands, and the line says so.
- **Q3 #275 — roster, wage, bound:** `house payroll` pays only someone on the roster, up to the wage they are owed; no
  one claims a bounty their own business posted; the house card works only for its holder and is unlinked on death or
  leaving.
- **Q4 #279 — window money is extinguished:** the unpaid remainder on a default or a clamped repay is drained against
  the lending bank's reserve position.

## The alpha's faucets (owner, 2026-12-16)

*"do it in this MR, keep 1. 2 I want only going to dave's bar. this is what I mean by like we need to decide the law
here. I dont want any other advances to any other businesses or at least we'll talk about each one indvidiaully. 3
yes. 4 yes. 5 off. 6 off."* — and, of Dave's Bar: *"give dave's bar whatever funds it needs to operate but we'll need
a plan for when those funds run out. and all of this needs a legal model … a later MR."*

| # | faucet | alpha |
|---|---|---|
| 1 | the Arrival Note (⊙20 a newcomer) | **on** |
| 2 | the opening advance | **Dave's Bar only**, sized to what it needs to operate; every other business gets none until the owner rules on it by name |
| 3 | the Treasury top-up (the perpetual) | **on** |
| 4 | Treasury appropriations (`treasury appropriate`) | **on** |
| 5 | bank credit (the window) | **off** |
| 6 | insurance payouts (the tariff indemnity) | **off** |

A business with no advance opens with nothing; that is accepted for alpha. The funding rule for when Dave's Bar's money
runs out, and the law behind all six, are a later MR's (a slate line in money-integrity-slate).

## Lens pass

1. **Pedagogy** — an economy that conserves is the precondition of every economics lesson the platform teaches;
   a leak teaches the wrong thing silently. *Invariant.*
2. **Expression** — authors keep "coin in a chest" through a seeded float; they lose only the faucet. *Grain.*
3a. **Immersion** — cash is one weighed stack; a big sum is heavy to carry; a refusal says why; a corpse carries the purse and the ghost does not.
3b. **Participation** — a polity can only govern money it can trust to add up; the audit line is what the Governor
   reads. *Title.*
4. **Values** — Q1–Q4; and the boundary is mistakes + open doors, not a hostile wizard (said out loud). 
5. **Continuity** — the rules sit on the ledger and the coin, not on any epoch's medium; a card, a coin or a future
   instrument settles through the same ordering.
6. **Economy** — the whole build: produces nothing, closes every unrecorded faucet and sink.
7. **Governance** — mint doors on the Governor's seat; every `reserve.*` change a deed by either office; the audit's
   alarm is public in `reserve supply`.

## The drive

Every step `staged` setup is allowed except where marked `player`. Concurrency steps fire two frames from two
connections on one account (the harness's second session) — `instant`.

### Blocking drive

1. `player` `instant` — a newcomer with the Arrival Note's coin orders a ⊙2 coffee at the Buttonwood: pays exactly
   (Q1); the purse reads ⊙18.00; `reserve supply` balanced; the seller's account up ⊙2. With ⊙1 and no card: refused
   in words, no drink. A cash TPA fare priced in hundredths is paid exactly. ⊙500 in coin weighs enough to notice.
2. `player` `instant` — two `buy` of the last good from two connections: one sale, one refusal; `reserve supply`
   balanced.
3. `instant` — two `job complete` on one escrowed job at once: one release; escrow never negative.
4. `player` `instant` — `clock off` racing the roster tick: one wage. With no account: paid in coin, said so (Q2).
5. `player` `instant` — `house payroll` to a non-employee and over the wage: refused (Q3); the clerk claims the
   house's own bounty: refused; the house card from a dead holder: refused.
6. `player` `instant` — a cash TPA fare from a purse of coin with a forced posting failure: no coin burned, no τ drawn,
   refused in words.
7. `instant` — 25 businesses take the perpetual's first touch at once (the #209 probe): supply = target, cached
   balances = ledger replay.
8. `player` `short` — carry ⊙100, die, log in twice while dead, `passage`: exactly ⊙100 exists (on the corpse).
9. `instant` — author a Coin row with a fortune in an extent you hold: refused at load; `clone` it: refused;
   `eval BankingApi.mint(...)`: refused; a field write `quantity = …`: refused.
10. `instant` — go-live on the Coin row with `denomination:` added: live stacks keep their value.
11. `staged` — give away ⊙50 then sign out immediately; log in: the ⊙50 is gone from you and present on the recipient.
12. `staged` — take ⊙500 from a kept chest, autosave, kill the world (no shutdown save), restart: ⊙500 exists once.
13. ⭐ **Restart** — after steps 1–12, restart; the boot audit runs; `reserve supply` balanced; attributed vs residual
    shown; staged surplus (a snapshot doubled) → alarm, nothing posted; staged unreadable snapshots → posts nothing,
    says so.
14. `instant` — `bank deposit` of foreign coin and of coin not in hand: refused; `bank withdraw` racing a second
    withdraw: never debited without the coin.
15. `instant` — a supplier-terms payment that fails: the debt shows in `house book`; the stocking pump: sell then buy
    back at a profit is impossible.
16. `instant` — a failed ferry fare: no ride; `collect` from the tip jar: the message matches the coin.

### Soak drive

- `span` — a month of the launch world's economy (businesses, wages, fares, deaths, restarts nightly) with the boot
  audit's residual near zero every night and no surplus alarm. File: `money-month.soak.dirty.wire.test.ts`.

## Acceptance criteria

- `reserve supply` reads *In balance* after every step and every restart of the drive.
- Every racing pair in steps 2–7 and 14 ends with exactly one money movement.
- No way a player or author has makes coin: row, clone, field, `eval`, save, restore, death.
- Every refusal in the transcript is said in words; no money path succeeds silently on a failure.
- The boot audit never posts a surplus and never posts when it couldn't read everything.

## Cross-references

- [money-integrity-slate](../slates/tech-debt/money-integrity-slate.md) · [banking.md](../subsystems/banking.md) ·
  [credit.md](../subsystems/credit.md) · [persistence.md](../subsystems/persistence.md) ·
  [stacks.md](../subsystems/stacks.md) · [mortality.md](../subsystems/mortality.md) ·
  [employment.md](../subsystems/employment.md) · [retail.md](../subsystems/retail.md) ·
  [fasttravel.md](../subsystems/fasttravel.md) · [exchange.md](../subsystems/exchange.md)
- Issues: #209 #191 #193 #215 #229 #260 #270–#279 #312
