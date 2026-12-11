# Influence: the three-stock standing substrate

How contribution and conduct become **governance standing**. Influence has
three stocks — **consumer** (play), **labor** (make), and **capital**
(fund) — three dimensions of every member, each earned and spent
independently. This doc covers the cross-stock substrate, the **labor**
faucet, and the **conviction** spend half. The two halves of the consumer
stock have their own docs: [participation.md](./participation.md) (the
quantity faucet + the `engagement × renown` projection) and
[renown.md](./renown.md) (the quality measure). The labor faucet's
authorship input lives in [provenance.md](./provenance.md).

The make stock is called **labor** in prose (2026-10-31) and in code since the
capital faucet's review (2026-12-11): the stock `'labor'`, `LaborLogic`,
`LaborEvent`/`LaborStanding`, `labor_events`, the `labor.*` settings. ⭐ One
standing (the same review): `InfluenceApi` is **`StandingApi`**, and
`ConsumerApi`, `ProducerApi` and `CapitalApi` are folded into it — see
[standing-ledger.md](./standing-ledger.md).

This build ships the labor faucet (measured standing only — it feeds no
vote yet) and the conviction substrate (Api + tests, no verb). The ballot,
the chambers, and the capital faucet are deferred.

## `lib/standing/` — one home

The standing value objects share one directory, `lib/standing/`:
`Band`, `InfluenceStanding`, `ParticipationEvent`/`ParticipationStanding`
(consumer), `RenownEvent`/`RenownStanding` (renown), `LaborEvent`/
`LaborStanding` (labor), `Position`/`ConvictionTally` (conviction),
plus `AuthoringEvent` and `CreditRouting` (provenance). They are **one
system** — how contribution and conduct become standing. Named `standing`
(not `influence`) because the value objects already *are* `*Standing`, and
**renown is not subordinate to influence**: it has its own non-influence
readers (NPC reactions, disguise, social), so a neutral name is correct.
The `*Api` faces stay in `api/`; the `*Logic` singletons in `platform/idea/api/`.

> **Durable identity (Phase 0, already merged).** The whole engagement
> cluster — renown, participation, labor — banks standing on the durable
> `templatePath` (`/platform/agent/Avatar/<playerId>`), never the ephemeral `stuffId`
> (which is re-minted on re-clone). The id stays a live-resolution *handle*
> for scope; only the stored aggregation *key* is the templatePath. Renown
> and participation re-key together — the consumer projection multiplies
> them on one key.

## The three-stock output contract

Every stock emits the same shape, read uniformly by the future
chamber-weighting; only the `stock` tag and the faucet that produced
`scalar` differ:

- **`InfluenceStanding`** `{subject, stock, scalar, band}` — `stock` is
  `'consumer' | 'capital' | 'labor'`. `scalar` is the host-internal
  magnitude (reserved for the ballot); `band` is the player-facing tier.
- **`Band`** — a stock-agnostic qualitative tier (register D6: standing is
  shown as a band, never a grindable number). Cutoffs from AppSettings.
- **`StandingApi`** (`api/standing.ts`) — standing for every chamber.
  `standingOf(subject, stock)` reads `'consumer'` from `ConsumerLogic`,
  `'labor'` from `LaborLogic` plus the standing ledger's merit awards, and
  `'capital'` from the standing ledger ([standing-ledger.md](./standing-ledger.md)).
  `bandOf` reads the band.

The symmetry lives at the standing/band layer; the **asymmetry stays at the
source** — capital is `concave($)`, not `engagement × quality`, so no shared
formula fits. Raw logs stay per-faucet.

## ⭐ Standing levels — what a stock measures *of*

> **Make** (you build) and **Fund** (you pay) are things the **person**
> does → account-level. **Play** accrues by living in the world as one
> particular body → per-character, and is the only standing that can
> legitimately diverge across an account's characters.

`STOCK_LEVEL` states that as data:

| stock | level |
|---|---|
| `consumer` (play) | `character` |
| `producer` (make) | `account` |
| `capital` (fund) | `account` |

⚠ **Vocabulary, not arithmetic.** Declaring labor account-level says
nothing about *how* an account's figure derives from its characters'.

### ⭐ `standingForHost` — the seam, and the account roll-up

`StandingApi.standingForHost(host, stock)` is the read every
player-facing surface goes through: the `standing` verb, the `profile`
digest, and the `makeStanding` live field. That is the whole point —
three surfaces reading one figure through one function **cannot
disagree**.

**The account roll-up shipped in the Arrival build.** Two entry points,
one formula:

| Function | Used by | What it does |
|---|---|---|
| `standingForAccount(subject, members, stock)` | `Login`'s roster — no host exists at character select, because the player is not embodied | Holds the arithmetic |
| `standingForHost(host, stock)` | the `standing` verb, `profile`, `makeStanding` | Resolves the host's account, then delegates |

#### The formula: **sum**

The members' labor scalars are summed and the sum is banded with the
**configured** labor cutoffs (`LaborLogic.standingForAccount`,
which is where the thresholds already live).

⭐ **Sum, not best or mean, and the argument is the level claim itself.**
The account is the subject, so *how a person distributes work across
bodies must not change their figure* — and sum is the only combinator
with that property. Max and mean both **penalise** minting a second
character, which would make an account-level figure move when you create
a body: not a measurement of the account at all. Sum is also neutral
against splitting, so there is nothing to gain and nothing to lose by
spreading authorship.

Two supporting facts:

- the scalars are already recency-decayed **rates**, and a sum of rates
  is a rate — consistent with *standing is a rate, not a total*;
- double-counting is impossible by construction: appends dedupe on
  `{author, actor, bucket}` and each character is a distinct `author`,
  so two of one account's characters credit separately **because they
  are separate content**.

#### ⭐ Three answers: here, on the Compact character, unresolved

`standingForHost` returns a `HostStanding` (front-page-sources D12):

| answer | when | what the surfaces do |
|---|---|---|
| `{ at: 'here', standing }` | a character-level stock, or an account-level one on the account's **Compact character** (governance.md § The Compact character) | show the band |
| `{ at: 'compact-character', subject }` | an account-level stock on any OTHER of the account's characters | say where it is shown: `standing` prints *Make and Fund are your account's — they are shown on <name>, your Compact character*; the owner's own `profile` adds the same pointer (`ProfileDigest.accountShownOn`); the `makeStanding` live field sends `{ elsewhere: true }` and the shelf says where |
| `{ at: 'unresolved' }` | the account could not be resolved | see below |

⭐ **The figure is shown on ONE character**, and labor done by any of the
account's characters still counts toward it — the arithmetic
(`standingForAccount`, sum) did not move. `Avatar.getAccountSubjects()`
carries `compact` (`{ subject, playerId }`) from `user.compactCharacterId()`;
that is how the seam knows which host is the face. ⛔ Another player's view
of a non-Compact character says NOTHING about where the figure lives — the
link between an account's characters stays closed. At character select the
roster payload carries `compactPlayerId`: the figures render on that card,
the others say where they are and offer *Play as my Compact character*
(`play <id> --compact`).

#### ⚠⚠ Unresolved is a first-class outcome

`unresolved` means *this account could not be resolved*. **No caller may
substitute a per-character figure for it.** The account resolves through
the host's runtime `User`, which is unpersisted, so "no account in hand"
is a reachable state — a guest, a seed, a body nobody has played.

The convention is not invented here: `measuredRenownOf` already returns
`undefined` for an unmaterialized scope, precisely so a reader can tell
*never measured* from *measured at zero*. The three surfaces each handle
it: the live field omits (and the client hatches), the `profile` digest
omits `make`, and the `standing` verb says so in the machine voice.

⚠ **This was a deliberate behaviour change.** A body with no account
used to report a make band and now reports none. That is worse-looking
and more honest — the band it printed was a per-character number wearing
an account-level label.

#### How each of the earlier attempt's three defects is answered

An earlier attempt banded the sum inside `Avatar` and produced three
defects. ⚠ Note that **none of them was "sum is wrong"** — the formula
was never the objection, which is why the retry could keep it:

1. **Split-brain** — only the dashboard changed, so `standing` and
   `profile` still answered per-character. *Answered structurally:* both
   entry points run one function, so disagreement is unreachable rather
   than merely avoided.
2. **Wrong cutoffs** — `Band.fromScalar(total)` with no argument
   silently uses `DEFAULT_BAND_THRESHOLDS` while every real labor
   band uses the configured ones. *Answered by placement:* the
   arithmetic lives in `LaborLogic` beside `bandThresholds()`.
3. **Silent downgrade** — it read `getUser()`, unset, and quietly fell
   back with nothing saying so. *Answered by the return type:*
   `undefined` is not a fallback, and every caller must handle it.

⚠ `labor_events` is **not** re-keyed by any of this. Re-keying has a
wrong answer available — silently dropping the history of anyone with
more than one character — so the aggregation happens on **read**, which
derive-on-read makes possible.

#### The account seam

`standingForHost` cannot ask `Avatar` for its account directly: `Avatar`
imports `StandingApi` (its `subscribableFields` read standing), so an
import back — or to `PlayerApi`, which reaches `Avatar` through
`PlayerLogic` — closes a module cycle. The capability is therefore an
interface, `AccountScoped` in `lib/standing/AccountScoped.ts`, which
`api/influence` already depends on and which depends on nothing.

⚠ Narrowing is a `typeof` guard on a private static rather than
`MixinApi.isX`, because no mixin owns account ownership — it is a fact
about the `Avatar` class — and minting one for a single method would
invent a subsystem concept nothing else needs. The guard is confined to
one method so there is exactly one place to change if that stops being
true.

## The labor stock (the make faucet)

An author earns labor standing from **engagement their released content
draws** — others spending time with what they built.

```
CommandDispatchedEvent ─► CreditRouting.resolve ─► labor_events ─► producer ─► InfluenceStanding
   (shared, receive-gated)   (author + released gate)  (append log)    (rebuildable)  ('labor')
```

- **`LaborEvent`** (`labor_events`) — the append-only log, one row per
  attributed-engagement bucket. Fields: `author` (the credited author's
  durable `templatePath` — the **routing key**), `actor` (the engaging
  PERSON's identity path — ⚠ the lineage until db-performance W1, which
  made every player one actor and the A≠P exclusion never fire),
  `zonePath`, `weight` (default 1), `bucket`
  (`floor(realAt/bucketMs)`), `kind: 'engagement'`, `at`/`realAt`. Append is
  find-or-skip on **`{author, actor, bucket}`** — one player engaging one
  author's content credits that author **once per bucket** (anti-inflation).
- **`LaborStanding`** (`producer`) — the rebuildable per-author
  aggregate (subject = author, `scope = '*'`): the recency-decayed,
  weight-scaled attributed-bucket count. Drop it, replay the log, get
  identical standings. Its pass re-scores only the authors whose rows
  changed and its decay is applied at read — participation's shape
  (participation.md § The pass scores who changed).
- **`StandingApi`** (`api/standing.ts`) → **`LaborLogic`**
  (`platform/idea/api/LaborLogic.ts`, `/platform/idea/api/labor`): `append('labor', …)` /
  `recompute('labor')` / `laborOf(authorId)` / `standingOf(authorId, 'labor')` /
  `eventsFor('labor', …)`. Gated `FromModule('/api/standing#StandingApi')`.
- **Formula is engagement-only** — the decayed, weighted attributed-bucket
  scalar, **no `× regard`** (an author earns from *draw*, not from being
  liked), so `LaborLogic` reads no `RenownApi`. **Real-time** decay (the
  participation divergence — production standing measures *current* draw).
- The credit routing — *who* gets credited and the released-content gate —
  is `CreditRouting`, in [provenance.md](./provenance.md). The faucet
  (*how much*) is built once; v1 routes a single owner, the deferred team
  split returns a weighted vector behind the same `CreditShare[]` seam.

The per-Player → User rollup (the franchise-gate sum, the Sybil anchor) is
**not stored** — production doesn't dilute under a sum, so banking stays
per-Player; the rollup is a deferred franchise-gate read.

### The shared signal + the `restrictSubscribe` pair

Labor reuses the consumer's `CommandDispatchedEvent` (the recognized,
interactive dispatch from `CommandGiverMixin._emitInputEcho`) — no second
signal. The payload now carries two **optional** fields,
`locationTemplatePath` and `actorIdentityPath` (the giver's location's
templatePath + the giver's own identity — the person, never the lineage
every player body shares; db-performance W1), read at the fire block; the consumer tap ignores them, so its
participation rows are byte-identical whether present or not.

Both `ConsumerLogic.installDispatchTap` and `LaborLogic.installEngagementTap`
assert the **same full pair** `restrictSubscribe(KIND, ConsumerLogic,
LaborLogic)`. This is load-bearing: `restrictSubscribe` clobbers the
policy with the latest call's list and its owner-guard refuses a subset, so
a single-class re-assert (after HMR, in any order) would silently evict the
other tap. Asserting the full pair from both makes every re-assert the full
set (a dedicated regression test guards it). The engagement tap routes credit
via `CreditRouting.resolve(location)` and credits each share's author
**unless `author === actor`** (the **A≠P** self-credit exclusion — engaging
your own content earns you nothing).

## Conviction (the spend half)

A holder commits standing toward a target (a bill / question); the **weight
that commitment carries is derived from how long it has been held unbroken**
(a linear ramp), never stored — so conviction rewards sustained commitment,
and a flip restarts the clock. No verb consumes it yet (the chambers are
population-deferred); this is the substrate + its tested clock seam.

- **`Position`** (`positions`) — one row per `{subject, stock, target}`;
  `{yea, nay, since, realSince}`. `subject` is the holder's durable
  `templatePath` (the same key `StandingApi.standingOf` reads). No stored
  weight is authoritative.
- **`ConvictionTally`** — the immutable per-house bill number.
- **`ConvictionApi`** (`api/conviction.ts`) → **`ConvictionLogic`**
  (`platform/idea/api/ConvictionLogic.ts`, `/platform/idea/api/conviction`): `hold` / `flip` /
  `drop` / `abstain` / `positionOf` / `tally` / `quorumWeight`. Every method
  takes an optional `now` (real-time MS) defaulting to the wall clock — the
  deterministic clock seam the tests drive. Gated
  `FromModule('/api/conviction#ConvictionApi')`.

The math:

- `conviction = clamp01((now − realSince) / buildPeriod)` — a linear ramp
  0→1 over one build period. A **new** position or a **net-direction flip**
  (re)starts `realSince`; a same-direction re-hold keeps building. `flip`
  swaps yea/nay and resets the clock; `drop` deletes the row.
- `tally(stock, target)` = `Σ standingOf(holder, stock).scalar × conviction
  × (yea − nay)` over the target's positions — the decision number.
  **Full weight / no pool** (each position spends the holder's *whole*
  standing scalar; `hold` never consults a holder's other targets) and
  **non-fungible** (partitioned by `stock` — the three houses tally
  independently; a consumer stake and a labor stake on one target are
  distinct rows).

  **Why no pool** (graduated from the cooperative slate, 2026-09): a
  reservoir is a *simulated* scarcity stacked on a real one — attention —
  and a budget turns politics into portfolio management, which is
  swing-voter leverage moved one level up. No-pool is also what keeps the
  system scale-invariant: `support = tally / totalStanding(stock)`, so
  doubling everyone's standing doubles both sides and absolute magnitude
  never appears anywhere; a reservoir reintroduces absolute numbers and a
  permanent tuning burden. ⚠ The draft constitution's Art. IV §2/§7 and
  the Schedule's `influence.cap_curve` / `regen_rate` still describe a
  reservoir; the shipped, entrenched rule is this one.

  **Why the weight is a fading number times a growing one** (graduated
  from the legal-code slate's *The vote as spectacle*, 2026-09): the
  tally multiplies **standing, which decays in real time** (all three
  stocks — `participation.decayHalfLife`, `producer.decayHalfLife`,
  renown's half-lives) by **conviction, which only builds**. Two
  consequences fall out unaided: the obvious exploit dies — park a
  position, walk away, return at maximum conviction, and find your
  standing decayed out from under it, so **conviction rewards patience,
  never absence**; and every chamber is structurally a chamber of the
  currently present — veterans who left cannot hold the floor, and
  nobody had to design a term limit.

### Present vs absent (quorum) — abstain

The **existence** of a `Position` row means the holder **cast a vote**
(counts toward quorum); absence means **not voting** (absent). An
**`abstain`** is a present, net-zero stake (`yea = nay = 0`): it counts for
quorum at the holder's **full standing** but contributes 0 to the decision —
so a founder with a supermajority can decline to take a side without starving
quorum. `quorumWeight(stock, target)` = `Σ standingOf(holder, stock).scalar`
over every present position (directional or abstain) — the participation
numerator a passage rule measures against the total possible. Quorum presence
is **conviction-independent** (you don't build conviction to show up);
conviction scales only the decision weight. The constitution (draft Art. IV)
sets the quorum-against-full-count rule this encodes.

## The `standing` self-view

`platform/idea/cmd/social/people/StandingController.ts` — a zero-arg, self-only,
read-only self-view (afforded by `PersonaMixin`, sibling to `chronicle`).
Renders all three stocks as **bands** — **Play** (`consumer`, with its
participation + regard inputs described qualitatively), **Make** (`producer`),
**Fund** (`capital`, "not yet earnable") — keyed on the actor's durable
`templatePath`. Bands throughout, never raw scalars (D6).

## Tuning (AppSettings, no code defaults)

- `producer.bucketSeconds` / `producer.decayHalfLife` — the labor
  faucet's bucket width + real-time recency half-life (mirror participation).
- `conviction.buildPeriodSeconds` — the linear conviction ramp period.
- `influence.bandThresholds` — **reused**, stock-agnostic band cutoffs.

New `Collections`: `labor_events`, `producer`, `positions`. The
entrenched invariants (engagement-only labor formula, full-weight/no-pool,
non-fungible, derive-don't-track / rebuildable) are **code, never keys**.

## Deferred (named, not built)

The **ballot / chambers / 2-of-3 / delegation** (population-deferred); the
**capital** faucet (Twitch intake); the **labor team / co-authorship
split** (the weighted `CreditShare[]` vector + the richer team-sandbox +
explicit `release` action); the **second-order engagement** quality
enrichment (register D2); the per-Player → User franchise rollup; a
conviction verb. Labor feeds **no vote** this build — measured standing
only.


## The standing witness

After each append is persisted, the ledger calls
**`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject })`** — a direct method
call on the one consumer that cares.

Every standing here derives on read, which works fine for a verb (you
ask, it computes) and not at all for a **live figure on a client**,
which has to learn its number changed without asking. This is that seam.

⚠ **It is deliberately NOT an `EventApi` broadcast.** The bus is for
genuinely global signals with unknown consumers; this has exactly one
known consumer, so it is a method call. An earlier cut of this build did
mint a bus event per ledger — six classes — and they were not merely
redundant, they were **wired to nothing**: the dependency index cannot
match a durable `templatePath` through a `ChangeSource`. See
[mql-subscription.md](./mql-subscription.md).

⚠ **After the write, never before.** A consumer that recomputes must not
read a ledger missing the row it was just told about.

## ⚠ Seeding the log does not move the figure

`RenownApi.renownOf` reads `RenownStanding.cached()` — an in-memory map
warmed at boot from the **`renown` collection**, which holds the
*materialized* standings. It does **not** read `renown_events`.

So writing rows into `renown_events` by hand changes nothing until a
**recompute** folds the log into the standings collection. A bare
restart re-warms the map from a collection the seeding never wrote, and
is therefore a no-op.

This is the trap that made a correctly-seeded character still read
`dormant` through a whole live drive of the S1 build. The same holds for
`participation` and `producer`. `transcripts` and `disposition_events`
are the opposite — they derive on read straight from the log, so seeded
rows are live as soon as the fold runs.

## Who may read it (privacy-holes, 2026-12)

A person's standing answers by their **`privacy.standing`** (`private` by
default): `ConsumerLogic.standingOf` and `LaborLogic.standingOf` ask
`AccessApi.requireShown(subject, 'standing')`, so `StandingApi.standingOf`
/ `bandOf` / `standingForHost` are covered by delegation. ⚠ Consumer
standing reads `renownOf` inside, so a stranger asking for a public
standing whose renown is private is refused `renown-kept-private`.
`standingForAccount` is the account's characters' and the system's only.
The raw logs (`StandingApi.eventsFor('consumer'|'labor', …)`/`RenownApi.eventsFor`) and
`ConvictionApi.positionsOf` (stakes) are fixed to the subject or the
system (`standing-not-yours`); the tally and the quorum read each holder's
weight as the world (`ConvictionLogic.weightOf`, `AccessApi.asWorld`), as
does the Compact lock (`compactLockOf`). See [access.md § `isReader`](./access.md).
`6a8386634f..HEAD`.
