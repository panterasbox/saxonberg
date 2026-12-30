# Work contracts — the gig substrate

> **Status:** built on `feat/work-contracts`. The buildable kernel of the
> livelihood slate's work model: the clause primitive with engine
> verification, the gig lifecycle over conserved escrow, the physical job
> board, and the two-beat turn-in. The arrangement generalization of the
> employment engine (compensation bases, the draw) is documented in
> [employment.md](./employment.md) § Compensation bases; the banking legs
> in [banking.md](./banking.md) § The leg-kind vocabulary.

The income backbone the platform doctrine requires: kill→reward is
severed, livelihood comes from **work** — posted, claimed, verified,
paid. Gig and employment are two shapes of one work system, so the
substrate lives in the one common `lib/employment/` namespace (the
`lib/standing/` precedent: one consolidated lib home read by several Api
pairs), with its own gated face — `ContractApi` (`api/contract.ts`) →
`ContractLogic` (`/platform/idea/api/contract`) beside the shipped
`EmploymentApi`/`EmploymentLogic`.

## ⭐⭐ `watch` — the third template, and the wall it came through

*"Guard my shop"* was this doc's canonical example of an intent that sits
**behind** the verifiability wall — the reason `CONDITION_TEMPLATES` is
closed rather than authored. The consequence build asked whether it could
be expressed on the shipped board. It could not, and saying so loudly was
the requirement.

It took **three kernel touches**: a third template with a `gameHours`
term, a `watchedSec` accrual on `ContractRecord`, and a reconcile that
credits presence. Stated here because "it needs engine work" is a real
answer that the board's design was previously unable to give.

> ⚠⚠ **It shipped with four, and the fourth was wrong.** The build also
> added a `watch` VERB and a `WatchEngagement`, and both were cut in
> review. See *No verb for standing a post*, below.

⭐ **What made it checkable was giving up on intent entirely.** The engine
cannot verify that you *protected* anything: whether a theft was deterred
is counterfactual, and "attentive" is not a modelled fact. What it can
verify is that you were **present, for N hours, with your hands free** —
and that turns out to be what a guard actually sells. Somebody standing in
the door is the product; quiet is the hoped-for consequence, not the
deliverable.

⚠ So a guard who served the full watch and was robbed blind still gets
paid, for exactly the reason a courier is paid on arrival rather than on
the client being pleased.

⚠ Accrual is in game-seconds on the **contract's** record rather than
the worker's: two overlapping posts are two accruals a worker-side
counter could not tell apart.

### ⭐⭐⭐ No verb for standing a post

`watch` shipped as a verb and was **cut in the same MR's review.** The
objection is the one this whole section is built on, turned around:

> **Typing `watch` never made anybody keep watch.** It marked an
> intention and the engine then trusted it.

But the clause is *"be at place P for N hours"*, and where somebody is
standing is a fact the engine **already holds**. So it looks instead of
asking. `ContractApi.reconcileWatches` — a sweep armed by `WatchWarden`,
the `AttendantWarden` shape — credits the elapsed game-time whenever it
finds the claimant at the post with no other engagement holding their
hands. `watchSeenSec` is the high-water mark it re-stamps each look, not
a start time, and one sample is capped so a downtime gap pays nothing
absurd.

⭐ **The `AttendanceEngagement` precedent decided it.** A shopkeeper does
not type `attend`; attendance starts because a customer arrived and the
roster says who is on shift. Standing a post is the same shape and should
never have needed a word.

⭐⭐ **And the hands-free rule got better by losing its rule.** The
engagement CLAIMED `body`/`hands`/`attention`, so the game *refused* to
let a guard craft. Now nothing refuses: craft if you like — those minutes
simply do not count. Same doctrine as the guard who was robbed blind and
still gets paid. **The engine measures presence, not virtue**, and a bad
guard is expressed by a short paycheque rather than by a prohibition
somebody had to write.

⚠⚠ **The other reason it went**, and it is the one with a gate now: the
verb rode the born-with credential wallet and **shadowed the livestream
`watch`** for every character alive. `help watch` answered *"Stand a
guard's post"*; `watch twitch.tv/…` was declined `no-watch-claim`.
Nothing failed — not a test, not a lint, not the boot. `lint:verb-collisions`
is the census that now catches it, and it found **nine collisions already
shipped**.

⭐ Where a job genuinely needs a discrete act rather than continuous
presence — a courier's handover — that is `job fulfill`, which earns riding
the wallet because the implant logging a delivery is a real story. A
future clause wanting one gets a `job` subcommand, **never a new
top-level verb**: the vocabulary is the extension seam builds widen, and
the whole point is that widening it costs no new engine surface.

The hours read back on the board: `job` prints *"watch the pithead — 3 of
8 hours stood"*, which is what replaces the ceremony of typing a verb.

## The clause primitive

A **clause** is the first-class unit of work: `{shape, condition}`
(`lib/employment/Clause.ts`), where the condition is a query over
**modeled world-state, evaluated by the engine** — never an agent's
diegetic witness. Two shapes:

- **achieve** — make the condition true once; structurally settleable →
  escrowable, the gig's shape. A v1 Contract holds exactly one.
- **maintain** — keep it true over an interval; structurally
  *unsettleable* → paid by interval. **The shipped time-wage IS the
  maintain shape's paid-by-interval instance** (a bartender maintains
  "the bar is tended" across a shift). No violation-detection engine
  ships until a consumer (a bouncer-shaped job) exists; when it does,
  the mechanism is a direct witness hook on the relevant chokepoint (the
  `_registerMergeOnArrivalHook` pattern), never `EventApi` for a
  single-consumer seam.

**The contract boundary**: a clause may only be escrowed if its
condition is engine-verifiable — `Condition.validate` admits only the
**closed template vocabulary** (`CONDITION_TEMPLATES`: `delivery`,
`supply`). Free-form intents (and free-form MQL — the anti-grief
boundary) are rejected from the system-backed path. The vocabulary is
the extension seam later builds widen (`cull`, `escort` — each one new
`holdsFor` predicate, never a new engine seam).

⭐⭐ **`supply` is the quantity contract** (logistics): *n of a kind, or
n of a UNIT of a category, at destination Y*. The second form is the
important one — `6 L of gin` is filled by a demijohn, a keg or eight
bottles, because a contract should say **what the business wants, not
the packaging somebody imagined it arriving in**. The tally measures
rather than counts, through the one shared matcher
(`lib/employment/CategoryMeasure`).

⭐ And it is why there is no `mine`/`extract` template. *"Go mine ten
iron ore"* is `supply 10 iron-ore`: verifying that YOU mined it would
need provenance on every lump, and would forbid filling the contract by
BUYING — which is a legitimate way to fill one and the thing that makes
a spot market liquid. **How you sourced it is your business.**

**Delivery** (`lib/employment/Condition.ts`): *item X rests in/on
destination Y*. The item ref is instance-bound (`chattel`, the durable
`_chattelId` — deliver *this* crate) or kind-bound (`template` — any
clone); a `Stackable` is refused outright (a merging stack has no stable
identity — the chattel precedent). `holdsFor` is the authoritative
check: a bounded **upward** containment walk comparing ancestor
`templatePath`s to the destination (a crate in a chest in Dave's Bar
delivers), **refusing any Creature ancestor** — *strict possession*:
still-carried is not delivered — plus the **placement** leg
(`place` puts an item in the *room* with a placement pair naming the host;
without this leg "deliver to the counter" could never hold).

## ⭐ The courier run — one per house (front-page D83)

A house's goods orders create the demand for somebody to fetch them (the
owner, 2026-12-25: *"it's all one thing. the goods demand create the
demand for the courier"*), so there are **two postings**: the goods order
(`supply`, reward = the goods at the supplier's posted prices — anyone
fills it, a farmer included) and the house's **one** courier run — the
fifth clause template, `courier`: `item` the house's identity,
`destinationPath` its purchasing seat's bench, no good named; reward the
seat's duty's carriage; an open bounty escrowed at post; its words on the
record (`title`, *Courier: whatever needs stocking, from Market
Street*), worded once where it is posted.

- **Kept by `ContractLogic.reconcileCourierRunOf`**, per house, in order: a
  house with an open goods order whose par line names a supplier has
  exactly one open run; with none, an open run is closed `expired` and its
  stake reverted. Asked after a house posts or settles an order, and
  lazily of an open run at every touch (`expireStale`).
- ⭐ **An order pays only for goods the seller may sell**: their own, or
  those of the house they buy for (`sellersOf` — a carter pays on the
  company's card). A piece is whoever's name is on it, else whoever's
  ground its row lies in, so a keg lifted off a merchant's counter, or off
  the buyer's own shelf, is no delivery (*the delivery isn't done*).
- **Filled** when one of the house's orders settles and the pieces whose
  title passed to the house include a kind the order's supplier posts a
  price for on its counter — the goods came from the supplier. The run
  settles to that completer in the same turn-in (one `paidMinor`), and a
  new run goes up while anything still needs stocking. It never holds at a
  bench on its own (`job complete <run>` → *the delivery isn't done*).
- **On the page** as posted: `ContractApi.frontCouriers` (Public, B6 as
  `frontGoods`) → *Courier: … · Dave's Bar · 3z*, ahead of the paid seats.

## The lifecycle + storage

States: `open → claimed → settled | expired` (`breached` stays in the
state type; nothing closes a contract with it). A failed **claim** reopens
the gig — it does not terminate it — in one of two ways: `job abandon`
**breaches** (the claimant broke their word), and a claim past its expiry
**lapses** (running out of time is not breaking your word — standing D23).

Storage is the chattel/parcel precedent: a `contracts` current-state row
(`ContractRecord`) + an append-only `contract_events` chain
(`ContractEvent`: `posted`/`claimed`/`fulfilled`/`breached`/`lapsed`/
`released-back`/`settled`/`reverted`), one writer (`ContractLogic`),
parties keyed on durable `templatePath`s (`ContractParty`, player |
business — the `ChattelOwner` shape widened). **Money legs live only in
`bank_ledger`**; events carry the linking `txId` (`fulfilled` carries
none — it is the engine-sealed proof-of-delivery). Unlike
chattel/parcel there is **no registry Stuff**: those registries exist
because title is consulted synchronously by `AccessApi`; contract state
has one writer and all reads are async, by what is asked — with turn-in
verification there is no watch index and no warm cache at all, and
`ContractApi` has **no `boot()`** (nothing warms, nothing subscribes).

## Escrow — conserved banking, not a new store

The reward is a **real held balance** moved only by the sealed
`postTransaction` chokepoint: `escrow-hold` at claim (exclusive) or post
(open-bounty), `escrow-release` to the completer at settle,
`escrow-revert` to the issuer on breach/expiry — held in the
**per-contract real account** `escrow:contract:<id>` (owner = the
contract, **custodied at the issuer's own bank** — wherever the funding
account lives, *your* bank holds *your* stake; the future
escrow-as-a-bank-product seam on Terms). Why not a sentinel, not a pooled account, and not a per-contract
Stuff — and why `reconcile` stays green with escrow in flight with zero
audit changes — is argued in [banking.md](./banking.md) § The leg-kind
vocabulary. Posting fails if the issuer can't fund it; **no credit,
anywhere**. `escrowClose` deletes the zero-balance row at every
terminal, so live escrow rows scale with open contracts.

Issuer resolution (actor from context, never a parameter): a player
posts from their **primary** account; `--business` resolves
`EmploymentApi.businessOfProprietor(actor)` (an NPC proprietor
dispatches the same verb) and escrows from the Business account.

## ⭐ A gig carries its ORIGIN

`ContractRecord.origin` — where the work STARTS, defaulted from the
poster's own environment and overridable with `job post … --from`. It is
**descriptive, never a gate**: nothing about completion consults it, so
a courier who solves the problem their own way (walked, bought it there,
had one at home) is paid exactly the same.

⭐ What it buys is `job --origin <place>` — the **backhaul** read: a
hauler at the far end of a corridor asking what wants moving back. *You
cannot solve your own backhaul*, which is a coordination problem with
visible waste and the cleanest teachable case of why intermediaries
exist.

## ⚠⚠ A party is keyed on its IDENTITY path

`ContractParty.templatePath` holds whatever
**`getIdentityPath()`** returned — the field name predates the D17
identity/lineage split and is now the misleading half of this record.
Keying a party on `getTemplatePath()` instead makes **every player
identical**, because they all share one template path: the self-claim
guard then refuses every gig to every claimant with *"you can't claim
your own gig"*, which is exactly what shipped until 2026-09.

⭐ `contract-lifecycle.test.ts` covers that guard and passes, because
its fixtures set real, distinct template paths. Only driving the world
found it. See
[antipatterns.md § Keying a PERSON on `getTemplatePath()`](../antipatterns.md).

## Claim modes

- **Exclusive** (the delivery default): `claim` escrows and locks the
  gig to the claimant, with a **game-time claim expiry**
  (`contract.claimExpiryGameHours`) — squatting cannot block a board.
  Only the claimant may `job fulfill`/`complete`. If the hold fails at claim
  (funds moved since posting), the gig closes `expired` with a
  `reverted`/`unfundable` event — the board never advertises a check the
  system can't cash.
- **Open-bounty**: escrowed at post, no claim step; anyone may
  `job fulfill`/`complete` — attribution is inherent (the actor is the
  command giver), a `fulfilled` row redeems only for its own actor,
  first verified settle wins, a concurrent second `complete` is refused
  by the compare-and-set terminal-state guard.

Both modes take an optional posting expiry (escrow reverts to issuer).

## Verification — the two-beat turn-in

Completion is an **explicit player petition**; the engine checks
`holdsFor` against modeled state **at that moment**, viewer-blind — the
engine-as-observer doctrine. **No ambient detection**: no containment
hook, no `EventApi`, no watch index, no boot subscription — the
containment chokepoint is untouched, and a new job template is a new
predicate, never a new chokepoint instrumentation. (A pinned test moves
the crate into the destination and asserts *nothing settles*.)

1. **`job fulfill <id>` — the capture (proof-of-delivery).** At the
   destination (the presenter's environment chain must include it — the
   handoff is diegetic, not remote). Runs `holdsFor` now; on success
   appends the engine-sealed **`fulfilled`** row (actor, no money, no
   state change). Trustworthy by construction: only gated logic writes
   it, only after the engine itself verified — call security is the
   authentication. The narrowest instance of the future general
   **trusted-recording instrument** (the "tricorder"; the courts'
   evidence substrate).
2. **`job complete [id]` — the redeem (payday).** At the board; settles
   on **either** live `holdsFor` **or** a valid post-claim `fulfilled`
   row whose actor is the completer — the payout survives later state
   drift (the recipient taking the crate inside is the *point* of
   delivering it). On verification: the payee resolves **before** the
   terminal flip (a settled-but-unpaid record is unreachable) — a
   **player must already hold a primary account** (never silently
   signed up for a bank; the refusal is the nudge to open one — *gig
   settlement in coin* is a named deferred seam), while an NPC payee
   gets an account opened at the bank custodying the escrow
   (payer-derived) — then the CAS state flip, escrow release, `settled`
   recording attribution both ways, `escrowClose`.

## ⭐ The issuer is told, and nobody else

When a gig settles, `ContractLogic` calls **`onContractSettled(record)`
on the issuer** — a `@hook` on `BusinessTrade` with a no-op terminal
(the `Stuff.onDestruct` shape). Haulage's `CarrierBusiness` overrides it
to file a bill of lading, because *a player who claims a haul gig and
delivers it must file the same paper `ship` at a counter does*.

⚠⚠ It was a global `contract.settled` bus event, with exactly ONE
emitter and ONE subscriber, and the kernel paid three times for it: an
`Events` entry, an interface shaped around one pack's fields, and an
`emittableBy()` policy left OPEN so anything could forge the
announcement. The hook is narrower in every direction — only the party
that posted the work hears, nothing can announce on its behalf, and the
kernel learns no new nouns. ⚠ Fire-and-forget by contract: the money has
moved before it runs, so a throwing override must not unwind a settled
contract.

## Expiry is lazy (observe-first)

Every touchpoint (`openGigsOn`, `claim`, `abandon`, `job fulfill`,
`complete`, `contractById`) first runs `expireStale`: a claim past
`claimExpiresAt` → **lapse** + reopen (§ A lapse is not a breach); an open posting past
`postingExpiresAt` → revert + `expired`. No sweep, no counter, no
scheduler (the withdrawal-quota / residency precedent) — conservation
makes laziness safe: the held stake sits in a real account `reconcile`
counts while nobody looks; the refund lands on the next touch. A
game-time safety-net sweep is a named deferred seam.

## Breach is felt, cheaply

Breach (`job abandon` — the one producer of a `breached` row) =
`escrow-revert` + a durable `breached` row naming the claimant +
`released-back`. What the issuer thinks of it is a trope's reading of that
row (*The Broken Promise* — the `break` beat; the standing build adds Play
**debt** on it, see [standing-ledger.md](./standing-ledger.md)); the
contract writes no regard and no reputation itself.

⭐ **The claim is struck before the stake moves** (money-sweep D3): the
claim the caller saw, and only it, is released and the gig reopened in one
`claimRecord` turn, then the escrow reverts — so an abandon racing its own
lapse, or two touches of one lapsed claim, move money once; the loser reads
*you don't hold that claim*. A revert that throws puts the claim back.
⭐ Every write of a row that already stands goes through that turn, which is
the row's own (`Document.inTurn`): the watch sweep's sample, the number a
gig's paper is given, a loan's interest. A copy read earlier is never saved.

## A lapse is not a breach (the standing build, 2026-12)

A claim past `claimExpiresAt` **lapses** (`lapseClaim`): the escrow back to
the issuer, `lapsed` + `released-back` (each stamped with the claim's own
act, never the reader's whose touch noticed it), the gig reopened — **no
`breached` row, so no `break` beat and no debt.** The claimant is
**sent a message** (`SocialApi.message`, `contract-lapsed-notice`: *The run
for Dave lapsed; the escrow went back to him. No harm
done.*) from whoever posted the run: a business by its label, a person by
name. The record keeps no mark. ⭐ A claim nobody has looked at lapses as its
claimant signs in (`ContractApi.settleClaimsOf`, #410), so the message is
there to be counted. ⭐ The deferred
seam: a term that makes a deadline **bind** (agreement-slate) is read in
`lapseClaim`.

## The board + the `work` verb surface

`JobBoard` (`lib/employment/JobBoard.ts` — the `lib/retail/Stock`
placement: multiple boards in multiple localities) is the physical
discovery surface. A gig is posted *to a board* (its `templatePath` is
the pool's visibility key — the board is the surface, not the pool).
Content affords content: the board's own `commandContributions` afford
the **`job`** verb (`environment`; the `jobs` word is deleted), first placed in the
**Terminus terminal hall** (a public noticeboard on the station
concourse — where newcomers arrive needing a living;
`world-seed/content/world/terminus/city/terminal/thing/job-board.yaml` + the hall's
`props`; keyworded `noticeboard` — the hall's `board` detail is the
split-flap departures board).

Two verbs in the new **`work`** category (the house subcommand
discipline — one dispatch verb per feature, never a verb per
operation):

- **`job`** — bare = browse (one row per gig, by its number, escrow
  legibility); `post <condition> for <reward>` (`--bounty` /
  `--business` / `--expires <h>`; the reward is the phrase after the
  **last** `for`, so `watch <place> for 2 hours for 10` binds — #221);
  `claim <#>`; `complete [#]`; `abandon [#]`. ⭐ **A gig is named by its
  board's own number** (paths D11): its paper is a kept `gig` document at
  `<board>/gigs/<n>` (numbered by the one sequencer, re-filed by the
  contract logic whenever the row changes state; the `contracts` row stays
  the money record and escrow keys on its id, unchanged). A gig's paper
  path names it from any board (`job complete <board>/gigs/3` — how a
  carter turns in at a drop whose board is another). A bare
  `complete`/`abandon` resolves the giver's single active claim here.
- ⭐ **A board's rules** (paths D12, Q4) — `audience` (a group's path:
  only its members see the gigs, post or claim; anybody else is told what
  the board is for — `job-board-members-only`) and `postingFee` (whole
  zorkmids, paid at posting from the account that funds the gig, through
  the contract's escrow, to **the board's holder**: the title holder of
  the place it stands in — a player's primary account, a business's
  operating account, any other organization's own, opened at the payer's
  bank on first need; a group, an office or untitled ground cannot be paid
  and the post is refused, `job-fee-no-payee`). Open and free by default;
  set on the row, so the pen over the row sets them. The first: the
  members' board in the guild's members' room.
- **`job fulfill`** — the capture beat travels with the courier, away from
  any board: it is a `job` subcommand that binds **no** board (it was a
  standalone `fulfill`/`handoff` verb afforded by the wallet until
  controllers-are-io W7, D9 — a transaction with the contract board's book
  is a subcommand of its noun; `job` is now every character's, afforded by
  `Persona`). Diegetically the implant still logs the delivery. A bare
  `job fulfill` resolves via `ContractApi.activeClaims`.

Controllers are thin (model → the `ContractApi` call; Scene + note);
every actor is context-derived inside the gated logic.

## Why — the labor market routes fun; the engine verifies only what it simulates

Two of the livelihood slate's load-bearing decisions are the reason the
substrate has the shape it has (graduated from
[livelihood-slate.md](../slates/society/livelihood-slate.md) § *Load-bearing
decisions (the spine)*, items 3 · 5 · 6):

- **The labor market routes fun, it doesn't generate it.** A contract or
  a job is a motivation-and-payment wrapper around an underlying systemic
  activity — it is only as good as the activity beneath it. That is why
  every shipped template (`delivery`, `supply`, `watch`) names something
  the world already models and no template invents an activity of its own.
- **The engine verifies; it only verifies what it simulates.** A clause is
  checked against modeled world-state, never an agent's diegetic witness;
  judgment lives at *specification* time (defining the condition), not
  *verification* time. You may only escrow a condition the engine can
  verify — anything fuzzier falls back to an informal, un-underwritten
  arrangement. This is the anti-magic / anti-exploit keystone behind the
  closed `CONDITION_TEMPLATES`, and it is why a badly-specified condition
  (deliver an empty box that satisfies the letter) is the issuer's risk to
  eat and learn from.
- **You cannot code significance.** Whether anyone *cares* lives in the
  humans, not the avatar; the engine's job is to make facts true, legible
  and attributable and then get out of the way — which is why breach
  writes a durable row and a regard nudge and *no global reputation*, and
  why settlement tells the issuer and nobody else.

## ⭐ A gig is told in its rows' own names (front-page-sources D26c)

`ContractRecord.namedActPhrase()` is the clause's `deliver … to …` /
`watch …` / `clean …` phrase in **the rows' own names**: each name is the
named row's `shortDescription` in its `register` (`TemplateApi.presentationOf`,
`extends:` resolved — load on use, nothing instanced), the item indefinite
(*a block of raw sugar*), the place definite (*the receiving bench*), a
one-item gig's item by its **kind** as *the* one (the kind is stamped on the
chattel ref at `job post`, `templatePath`, since the chattel registry records
none), a category gig by its category's words. When a word cannot be found
the method answers `null`.

⭐ **The board's line (lens 2).** `job`'s board line says the named phrase, and
falls back to `actPhrase()` (the rows' leaf keys — *deliver
crate to bar*) when a name is missing, because every posted gig must stay
listed and claimable by its id.

## Dials

`contract.claimExpiryGameHours` (48) · `contract.postingExpiryDefaultGameHours`
(0 = never) — plus banking's
`banking.defaultCustodianBank`.

## The credit face (economic bootstrap, 2026-09)

> Full treatment: [credit.md](./credit.md).

The `contracts` collection now carries five **kinds** — `gig` (this doc's
work-contract), `loan`, `note`, `unclaimed`, `arrears` (an unpaid power
bill, power-utility D12 — [credit.md](./credit.md)) — on one row shape:
`ContractRecord.kind`, `issuer`/`holder` parties, `terms: CreditTermsData`
(`rung: note|opening|1|2`, `ratePerGameYear`, `share`, `security:
inventory|account|none`, `principalMinor`, `windowAdvanceMinor`,
`dischargeOnFirstWage`, `dischargeAfterGameDays`), and stamp-forward
accrual on `owedMinor/owedStampS` (`(1 + r)^Δyears`, a game-year 360
game-days). Events: `advanced · repaid · discharged · defaulted ·
repossessed · recovered · escheated · reclaimed · unpaid`. The face on
`ContractApi`: `issueLoan`, `openingAdvance(businessKey)`,
`issueNote(memberKey)`, `repaymentSplitsFor`, `recordRepayment`,
`reconcileLoans`, `reconcileNotes`, `onWageLanded`, `recoverNote`,
`writeUnclaimed`, `reclaimUnclaimed`, `writeArrears`, `arrearsOwed`,
`windowDefaultRate`,
`treasuryPaper`, `instrumentsOf`. Every instrument has a **paper** —
the `instrument` document kind under the party's own `papers/`
(`/home/<key>/papers/arrival-note`, `<business>/papers/<id>`), written
by the gated `DocumentApi.saveInstrument` transport and read by `cat` in
words. ⚠ The custodian rule still holds: the contract logic is the one
writer of `contracts`.

## Deferred seams (named, not built)

The systemic job generator (the world posts its own needs); the
public-works floor/match (Circulation Reserve dependency); more
condition templates (cull / escort / restock); ambient/event-driven
verification for maintain-violation (a bouncer-shaped consumer first —
direct witness hook, never `EventApi`); standing/competence claim
gates; demand/difficulty pricing; entity forms + differential tax rates
(they read the leg-kind vocabulary); liability scope-context on
`accountability_events`; the client board card; the game-time expiry
safety-net sweep; NPC claiming brains; the mine as the first real
piecework venue; the general trusted-recording instrument (the
`fulfilled` row is its narrowest shipped instance); **gig settlement in
coin** (an unbanked completer paid in physical cash over a counter —
needs an escrow→till bridge at a branch; today the refusal nudges the
player to open an account).

## The `clean` template (2026-10-17)

`job post clean <place>` · `clean <thing> at <place>`: a place means its
floor, a thing at the place that thing (a hearth's flue, a marked
garment). `Condition.cleanHolds` reads the band (or the flue's soot) at
turn-in; a subject already clean cannot be posted. Like `watch`, it gives
up on intent: the engine checks the thing is clean now. See [cleanliness.md](./cleanliness.md).

## History

- **The inbox build (2026-12)** — `ContractRecord.lapsesOwed` and
  `ContractApi.owedNotices` deleted: a lapse is a message, filed when it
  happens.
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** — a
  claim's expiry lapses instead of breaching (`lapsed`); `contract.breachRegardPenalty` and the issuer's
  regard nudge were already gone (the breach is a trope's reading).
