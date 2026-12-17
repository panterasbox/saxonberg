# Influence: the three-stock standing substrate

How contribution and conduct become **governance standing**. Influence has
three stocks — **consumer** (play), **labor** (make), and **capital**
(fund) — three dimensions of every member, each earned and spent
independently. This doc covers the cross-stock substrate, the **labor**
faucet, and the **conviction** spend half. The two halves of the consumer
stock have their own docs: [consumer.md](./consumer.md) (the
quantity faucet + the `engagement × renown` projection) and
[renown.md](./renown.md) (the quality measure). The labor faucet's
authorship input lives in [provenance.md](./provenance.md).

The make stock is called **labor** in prose (2026-10-31) and in code since the
capital faucet's review (2026-12-11): the stock `'labor'`, `LaborLogic`,
`LaborEvent`/`LaborStanding`, `labor_events`, the `labor.*` settings. ⭐ One
standing (the same review): `InfluenceApi` is **`StandingApi`**, and
`ConsumerApi`, `ProducerApi` and `CapitalApi` are folded into it — see
[standing-ledger.md](./standing-ledger.md).

⭐ **At go-live only two things confer standing** (the floor build, G16,
D28): the **consumer grant** (one per account, at its first character's
first arrival — [consumer.md](./consumer.md)) and **capital**
(build-4's faucet). The two taps that minted consumer participation and
labor from every command are deleted; renown and authorship keep every
writer and reader. So the labor stock below is a mechanism with **no
faucet**: nothing writes `producer_events` but the test harness. Each stock
weighs a house of the legislature — the Capital, Labor and Consumer
Houses ([floor.md](./floor.md)); conviction — how a held position weighs —
is the vote substrate's standing count ([votes.md](./votes.md) § The
settings).

## `lib/standing/` — one home

The standing value objects share one directory, `lib/standing/`:
`Band`, `InfluenceStanding`, `ConsumerEvent`/`ConsumerStanding`
(consumer), `RenownEvent`/`RenownStanding` (renown), `LaborEvent`/
`LaborStanding` (labor),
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
player-facing surface goes through: the `standing` verb, the `score`
digest, and the `makeStanding` live field. That is the whole point —
three surfaces reading one figure through one function **cannot
disagree**.

**The account roll-up shipped in the Arrival build.** Two entry points,
one formula:

| Function | Used by | What it does |
|---|---|---|
| `standingForAccount(subject, members, stock)` | `Login`'s roster — no host exists at character select, because the player is not embodied | Holds the arithmetic |
| `standingForHost(host, stock)` | the `standing` verb, `score`, `makeStanding` | Resolves the host's account, then delegates |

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
| `{ at: 'compact-character', subject }` | an account-level stock on any OTHER of the account's characters | say where it is shown: `standing` prints *Make and Fund are your account's — they are shown on <name>, your Compact character*; the owner's own `score` adds the same pointer (`ProfileDigest.accountShownOn`); the `makeStanding` live field sends `{ elsewhere: true }` and the shelf says where |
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
it: the live field omits (and the client hatches), the `score` digest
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
`api/standing` already depends on and which depends on nothing.

⚠ Narrowing is a `typeof` guard on a private static rather than
`MixinApi.isX`, because no mixin owns account ownership — it is a fact
about the `Avatar` class — and minting one for a single method would
invent a subsystem concept nothing else needs. The guard is confined to
one method so there is exactly one place to change if that stops being
true.

## The labor stock — draw (Standing — Make and Play, W5)

Make is minted at a **rate per unit of play** (Standing Act A.2–A.4): each
**player-bucket** — `labor.bucketSeconds` (S.1, 600) of one ACCOUNT's
activity — that touched an author's content credits that author 10 Make at
the week's close. The aggregate this section once described (`producer`,
`CreditRouting`, the engagement tap) is retired; Make is lines of the one
standing ledger ([standing-ledger.md](./standing-ledger.md)).

```
CommandGiver ──markRootPlayed──► the root frame (a genuine player command)
CommandGiver · ReadController · WikiReadController ──notePresence──►
  ExecutionContextApi ──root sink (StandingApi's)──► LaborLogic: the account's open bucket
    ──flush (roll · sign-out · the week's close · shutdown)──► labor_events (raw facts, reset: keep)
      ──the week's close──► the provisional meter ──► ProvenanceApi.sharesOf ──► `draw` lines
```

- **The presence record** — `ExecutionContextApi.markRootPlayed()` marks a
  root when the command is recognized and came from a real player's
  connection (the condition `CommandDispatchedEvent` fires on); a
  continuation carries the mark (`ContinuationClaim.played`).
  `notePresence(kind, key)` notes a place, a thing, a text or a clause into
  the act's record — handed out once per marked root by the installed sink
  (`StandingApi`'s need installs it; it runs as `StandingApi`, so the play
  log's gate sees its own door). Unmarked roots, an NPC acting inside a
  player's root and a system's work note nothing — the cost there is one
  frame walk.
- **What is noted** (D7): the giver's place and every bound Stuff argument
  (`CommandGiver`, at `_executeOne`, by template path); a read thing
  (`ReadController`, as a text) and a wiki page (`WikiReadController`,
  `/wiki/<namespace>/<slug>`); a law-bound clause (the probe, W8).
- **The open bucket** (`LaborLogic`, per account, in memory): on the bucket
  grid; two characters of one account are one bucket. Kept as one
  `LaborEvent` row — `{account, bucket (opening ms), seconds, actors, paths,
  clauses, acts: [{place, things, texts, clauses}]}`, the act lists indexes
  into `paths` — when it rolls, when a character of the account signs out,
  at the week's close (which also ENDS buckets opening inside the week) and
  at a graceful shutdown (`StandingApi.flushPlay`). A second flush of a kept
  bucket merges into its row (`{account, bucket}` is unique).
- **The provisional meter** (A.4, D9): a bucket's 10 Make is split across
  the paths its acts touched, each by how many of the bucket's acts touched
  it. A path's part goes to `ProvenanceApi.sharesOf(path)` by weight (until
  W7: the author of record at weight 1, or a staged set; `/home/…` credits
  nobody), each share resolved to its holder's ACCOUNT. ⭐ A share on the
  bucket's own account is **dropped, not redistributed** — own content earns
  nothing. A share no account answers for credits nobody.
- **The week's close** (D10, D11 — `StandingLogic.closeWeek`): keep the
  week's buckets, settle final pledges, mint the merit awards pledged before
  the close, write at most one content `draw` line per author (`rule`
  `standing-act/A.2`, `parts` per path with buckets and players counted,
  `meter: provisional`, `act` `draw:content:<week>:<account>`), then the
  week's `close` line — the idempotence key: **a week closes once**. Armed
  on the wall clock by `WorldClockRegistry.registerSystemSchedules`
  (`StandingApi.armWeekly`, after the packs install): every ended week with
  no `close` line is closed first, oldest first (a missed Saturday closes at
  boot), then the next close is armed. Absent the law's week or rate,
  nothing draws (D4).
- **The raw facts recompute the same line** — the close's arithmetic is a
  pure read of the week's rows (`StandingLogic.weekDraw`), so a later meter
  (the metering slate) can be run over every week kept.

### The dispatch event keeps its lock (floor D35)

Both taps on `CommandDispatchedEvent` are gone, but the event still fires
and still has a listener: a settling `Ship` counts the acts aboard her. Its
receive side stays locked — `ConsumerLogic.lockDispatchEvent` (was
`installDispatchTap`, minus the subscription) holds the
`restrictSubscribe` claim at boot and admits the ship — because an
open-subscribe dispatch event would be a snooping channel on private
commands ([consumer.md](./consumer.md)). The payload lost
`locationTemplatePath` and `actorIdentityPath`, which only the labor tap
read.

## Conviction (the spend half) → [votes.md](./votes.md)

A holder's position on a bill, weighing their standing by how long it has
been held — a linear ramp a changed answer restarts — **is a ballot on the
bill version's vote**, counted by standing: see [votes.md](./votes.md)
§ The settings and § The count by standing (`HouseCount`), and § The
conviction store, folded in. The floor build (W1) deleted `ConvictionApi`,
`Position`, `ConvictionTally` and `positions`; what this doc still owns is
the read the count weighs with: `StandingApi.standingOf`, and the roll
`StandingApi.rollOf(stock)` — every account's Compact character with
standing in the stock, read as the world (gated to `VoteLogic` and
`FloorLogic`; floor D13, D41). A scan of the `users` rows: the accounts are
the roll's domain. The floor reads each stock's roll once per walk and
keeps it until the next (floor W8, D102); every standing write bumps
`StandingApi.revision()`, which the floor keeps, so a standing change makes
its next read walk (floor D108; [floor.md](./floor.md) § Reconcile on read).

⭐ **Staged standing** (floor D31): `StandingApi.stageStandingForTest(subject,
stock, scalar | null)` (`@TestOnly`) sets the figure `standingOf` answers
first for that subject and stock — any stock, since capital has no faucet
on this branch and labor none at go-live — held in a `#` static, **memory
only, lost at a restart**. The wire harness reaches it as
`stageStanding(handle, stock, scalar)` (`POST /auth/test-standing`).

The reasoning that graduated with conviction holds unchanged: **full weight,
no pool** (each position spends the holder's whole standing; a budget turns
politics into portfolio management, and scale-invariance — every share is
of the house's total — keeps absolute numbers out of it), **non-fungible**
(each house counts its own stock), and **a fading number times a growing
one** (standing decays, the ramp only builds — so conviction rewards
patience, never absence, and every chamber is a chamber of the currently
present). ⚠ What changed: the ramp is on the **game** clock, and there is no
abstention (floor G6) — quorum is the standing of everyone holding support
or oppose.

## The `standing` self-view

`platform/idea/cmd/social/people/StandingController.ts` — a zero-arg, self-only,
read-only self-view (afforded by `PersonaMixin`, sibling to `chronicle`).
Renders all three stocks as **bands**, keyed on the actor's durable
`templatePath`. Bands throughout, never raw scalars (D6). Since the floor
build (G15) the Play line is a row, *Play: the grant only*
(`standing-play-grant`); Make is *Make: none yet* (`standing-make-none`)
while the account's labor is zero (`InfluenceStanding.isNone()`) and
*Make (creation): <band>.* once an office's merit award has given it some
(floor D109). The presence-and-regard line under Play is dropped (D55 —
with no played bucket written it told everyone they had not shown up).
**Fund** is the capital ledger's band and alpha units (`StandingApi.fundLine`);
`--ledger` / `--held` read the capital ledger.

## Tuning (AppSettings, no code defaults)

- `labor.bucketSeconds` / `labor.decayHalfLife` — the labor
  faucet's bucket width + real-time recency half-life (mirror participation).
- `conviction.buildPeriodSeconds` — the linear conviction ramp period, in
  game seconds (read by the floor's count).
- `influence.bandThresholds` — **reused**, stock-agnostic band cutoffs.

New `Collections`: `labor_events`, `labor` (`positions` retired by the
floor build). The
entrenched invariants (engagement-only labor formula, full-weight/no-pool,
non-fungible, derive-don't-track / rebuildable) are **code, never keys**.

## Deferred (named, not built)

**Delegation** (designed 2026-12-16 — [delegation-slate](../slates/society/delegation-slate.md); unbuilt) — the ballot, the chambers and the
two-of-three passage shipped with the floor build ([floor.md](./floor.md));
the **capital** faucet (build-4); a **labor faucet** at all, and the **labor team / co-authorship
split** (the weighted `CreditShare[]` vector + the richer team-sandbox +
explicit `release` action); the **second-order engagement** quality
enrichment (register D2); the per-Player → User franchise rollup. The
conviction verb is the floor's `bill support|oppose|drop`. Labor weighs
the Labor House, which has no weight at go-live (no faucet) and so no
quorum.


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
`consumer` and `producer`. `transcripts` and `disposition_events`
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
The raw logs (`StandingApi.eventsFor('consumer'|'labor', …)`/`RenownApi.eventsFor`)
are fixed to the subject or the system (`standing-not-yours`); a house's roll
reads each member's weight as the world (`StandingApi.rollOf`, `AccessApi.asWorld`),
gated to the counts that weigh with it. See [access.md § `isReader`](./access.md).
`6a8386634f..HEAD`.
