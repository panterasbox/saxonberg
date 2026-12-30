# Influence: the three-stock standing substrate

How contribution and conduct become **governance standing**. Influence has
three stocks — **consumer** (Play), **labor** (Make) and **capital**
(Fund) — three dimensions of every member, each earned independently and
each weighing its own house of the legislature (the Consumer, Labor and
Capital Houses — [floor.md](./floor.md)). This doc covers the cross-stock
contract, Make's **draw** (the labor stock's input), **the probe** (code
bound to law) and the **conviction** spend half. ⭐⭐ Since Standing — Make
and Play (MR !890) **every chamber is lines of one ledger** — what each line
is and what pays it is [standing-ledger.md](./standing-ledger.md); renown,
the quality measure, is [renown.md](./renown.md) and no longer feeds Play;
authorship is [provenance.md](./provenance.md).

The code keeps the stock names: `'consumer'` is Play, `'labor'` is Make,
`'capital'` is Fund (`STOCK_OF_CHAMBER` / `CHAMBER_OF_STOCK`). ⭐ One
standing (2026-12-11): `InfluenceApi` is **`StandingApi`**, and
`ConsumerApi`, `ProducerApi` and `CapitalApi` are folded into it.

## `lib/standing/` — one home

The standing value objects share one directory, `lib/standing/`: `Band`,
`InfluenceStanding`, `StandingLine` (the ledger's record), `StandingWeek`,
`LaborEvent` (Make's raw play log), `RenownEvent`/`RenownStanding`
(renown), `AuthoringEvent` (provenance), `AccountScoped`,
`DerivedStandingCache`. Named `standing` (not `influence`) because **renown
is not subordinate to influence**: it has its own non-influence readers
(NPC reactions, disguise, social). The `*Api` faces stay in `api/`; the
`*Logic` singletons in `platform/idea/api/`. Retired with the consumer
stock: `ConsumerEvent`, `ConsumerStanding`, `LaborStanding`, `CreditRouting`.

## The three-stock output contract

Every stock emits the same shape:

- **`InfluenceStanding`** `{subject, stock, scalar, band}` — `scalar` is the
  host-internal magnitude (reserved for the ballot); `band` is the
  player-facing tier.
- **`Band`** — a qualitative tier (standing is shown as a band, never a
  grindable number). Each chamber's ladder is the law's
  (`standing.bands.play|make|fund`, Standing Act Sched. S.3); absent it,
  every figure reads `dormant`.
- **`StandingApi`** (`api/standing.ts`) — `standingOf(subject, stock)` and
  `bandOf` read the ledger's fold for every stock
  ([standing-ledger.md](./standing-ledger.md)); a test world's staged figure
  answers first.

The asymmetry stays at the **source**: Fund is dollars at a posted rate,
Make is play of your work, Play is what the law pays for conduct. The fold
is shared — Make and Play fade at one half-life, Fund never.

## ⭐ Standing levels — what a stock measures *of*

`STOCK_LEVEL` states it as data, and since Standing — Make and Play **every
stock is `account`**: Play too is the account's (one vote, one Compact
character — governance.md § The Compact character), held on the Compact
character's lines. The `character` level remains in the vocabulary with no
stock on it.

⚠ **Vocabulary, not arithmetic.** The level says where a figure is shown,
not how an account's figure derives from its characters'.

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

The members' lines are summed in every chamber and the sum is banded with
that chamber's ladder from law (`StandingLogic`'s
`standingForAccountImpl`).

⭐ **Sum, not best or mean, and the argument is the level claim itself.**
The account is the subject, so *how a person distributes work across
bodies must not change their figure* — and sum is the only combinator
with that property. Max and mean both **penalise** minting a second
character, which would make an account-level figure move when you create
a body: not a measurement of the account at all. Sum is also neutral
against splitting, so there is nothing to gain and nothing to lose by
spreading authorship.

Two supporting facts:

- each line fades from its own instant, and a sum of fading lines is
  itself a fading figure — *standing is a rate, not a total*;
- double-counting is impossible by construction: a clause that pays once
  is keyed by its fact's act (`first-arrival:account:<id>`), never by the
  holder, and a play bucket is one per account however many of its
  characters acted in it.

#### ⭐ Three answers: here, on the Compact character, unresolved

`standingForHost` returns a `HostStanding` (front-page-sources D12):

| answer | when | what the surfaces do |
|---|---|---|
| `{ at: 'here', standing }` | the account's **Compact character** (governance.md § The Compact character) | show the band |
| `{ at: 'compact-character', subject }` | any OTHER of the account's characters | say where it is shown: `standing` and `score` say *Play, Make and Fund are your account's — …shown on <name>, your Compact character* (`ProfileDigest.accountShownOn`); the `makeStanding` and `playStanding` live fields send `{ elsewhere: true }` and the shelf says where; the roster carries the figures on the Compact character's entry only |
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
   silently uses default thresholds while every real band uses the
   configured ones. *Answered by placement:* the arithmetic lives beside
   the ladder it bands with (today the ledger's logic, the ladder the
   law's).
3. **Silent downgrade** — it read `getUser()`, unset, and quietly fell
   back with nothing saying so. *Answered by the return type:*
   `undefined` is not a fallback, and every caller must handle it.

⚠ The aggregation happens on **read**: no line is re-keyed when an
account gains a character or re-designates its Compact character.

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
**player-bucket** — `labor.bucketSeconds` (S.1) of one ACCOUNT's
activity — that touched an author's content credits that author the content
rate (A.2) at the week's close. The aggregate this section once described (`producer`,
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
- **A circle's play is nobody's** — `labor_events` refuses a circle's writes,
  and `LaborLogic.played` declines a circle's root before it looks for the
  account (which stands across the boundary: asking is refused, and took every
  command in a circle with it until #378).
- **The open bucket** (`LaborLogic`, per account, in memory): on the bucket
  grid; two characters of one account are one bucket. Kept as one
  `LaborEvent` row — `{account, bucket (opening ms), seconds, actors, paths,
  clauses, acts: [{place, things, texts, clauses}]}`, the act lists indexes
  into `paths` — when it rolls, when a character of the account signs out,
  at the week's close (which also ENDS buckets opening inside the week) and
  at a graceful shutdown (`StandingApi.flushPlay`). A second flush of a kept
  bucket merges into its row (`{account, bucket}` is unique).
- **The provisional meter** (A.4, D9): a bucket's content rate (A.2) is
  split across the paths its acts touched, each by how many of the bucket's
  acts touched it. A path's part goes to `ProvenanceApi.sharesOf(path)` by
  weight (git's shares for a pack row, else the author of record;
  `/home/…` credits nobody — [provenance.md](./provenance.md)), each share
  resolved to its holder's ACCOUNT. ⭐ A share on the bucket's own account is
  **dropped, not redistributed** — own content earns nothing. A `git:<email>`
  share no account has linked is **held** (a unit-less `draw` line,
  `outcome: unlinked`, shown by `--held`); any other share no account
  answers for credits nobody.
- **The code draw** (A.3): per bucket, a clause of law whose **verified**
  binding an act ran scores `weight × acts` (weight 1 where the law states
  none); a clause's part splits across its bindings that ran by `coverage ×
  acts`, and a binding's across its git shares
  (`ProvenanceApi.bindingsOf`). One line per holder, act
  `draw:code:<week>:<account>`, parts keyed by clause citation. A bucket that
  ran no verified binding mints no code units.
- **The week's close** writes at most one content `draw` line per author
  (`rule` `standing-act/A.2`, `parts` per path with buckets and players
  counted, `meter: provisional`, `act` `draw:content:<week>:<account>`) and
  one code `draw` line (A.3) — see [standing-ledger.md § The week's
  close](./standing-ledger.md). Absent the law's week or rate, nothing draws
  (D4).
- **The raw facts recompute the same line** — the close's arithmetic is a
  pure read of the week's rows (`StandingLogic.weekDraw`), so a later meter
  (the metering slate) can be run over every week kept.

### The dispatch event keeps its lock (floor D35)

Both taps on `CommandDispatchedEvent` are gone, but the event still fires
and still has a listener: a settling `Ship` counts the acts aboard her. Its
receive side stays locked — `LaborLogic.lockDispatchEvent`, called by the
boot-list singleton `LaborStandings` (kept for this alone: the lock needs
the event registry, which stands after the Apis' declared needs), holds the
`restrictSubscribe` claim and admits the ship — because an open-subscribe
dispatch event would be a snooping channel on private commands. The payload
lost `locationTemplatePath` and `actorIdentityPath`, which only the labor tap
read.

## The probe — code bound to law (Standing — Make and Play, W8)

A method that enforces a clause of law says so: `@law(LawClause.X)` from
`lib/governance/LawBinding.ts` (the `lib/governance/` decorator category —
a binding is governance, not security). ⭐ **Inert**: the decorator only
marks the method (`SecurityApi._markLawMethod`); no outcome depends on it.
The call-security gate, which already intercepts every proxied call, carries
the marks on its **policy cache entry** (`law`: method → binding, `null` for
nearly every class, so an unmarked call pays one null check) and notes a
marked method's binding into the running act's play record **once per act**
— the key is `<clause>#<member>`, never a class name (the build renames
classes at run time). A getter read is never noted. Five bindings ship:
`money-act/2.1` (`BankingLogic.settle`), `newton-cooling/1.1`
(`ThermalMixin.getTemperature`), `votes-act/4.1` (`FloorLogic.doubleMajority`),
`votes-act/4.4` (`VoteLogic.houseCount`), `standing-act/B.1`
(`ModerationLogic.finalityOf`).

**Verified** means a clause test (`*.law.test.ts`, written with the `lawTest`
helper — it fails a passing body that ran no binding of its clause) passed
at the binding's current code and test. `pnpm gen:laws` runs them and writes
the committed `law-verification.json` (digests of the member's source and the
test file; `verifiedAt` the newest commit of either, by history);
`lint:laws` recomputes the digests and fails a stale record, an edited
binding, a `LawClause` id naming no shipped provision, or a record no code
binds — *run `pnpm gen:laws`*. Only verified bindings earn the code draw
above; their authors come from git ([provenance.md](./provenance.md)
§ `bindingsOf`).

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
first for that subject and stock, held in a `#` static, **memory only, lost
at a restart**. The wire harness reaches it as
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
or oppose. How each house counts (the method its body cites from law — the
double majority, recusal, delegation) is [floor.md](./floor.md) and
[votes.md](./votes.md).

## The `standing` self-view

`platform/idea/cmd/social/people/StandingController.ts` (+ `standing/` for
`receipt`, `awards`, `pledges`) — self-only, afforded by `PersonaMixin`.
It renders `StandingApi.readout()`: Play (membership and places, debt
beside it), Make, and Fund's band and alpha units — bands throughout, never
raw scalars; the controller only words rows. The whole surface is
[standing-ledger.md § The surface](./standing-ledger.md).

## Tuning — the law, not the settings file

Every number is a Standing Act provision projected into a setting
([app-settings.md](./app-settings.md)): `labor.bucketSeconds` (S.1),
`standing.halfLifeSeconds` (S.2), `standing.bands.*` (S.3),
`conviction.buildPeriodSeconds` (S.4), `standing.week.opens` and
`standing.make.*` (A.1–A.4), `standing.play.*` (C.1–C.2). A key the law sets
is refused to `config` (`set-by-law`). Retired: `participation.*`,
`labor.decayHalfLife`; `influence.bandThresholds` stays, renown's alone.

Collections: `standing_ledger`, `labor_events` (both `reset: keep` — the raw
facts must outlive the night). Retired: `consumer_events`, `consumer`,
`labor` (and earlier `producer`).

## Deferred (named, not built)

The full meter, recency weighting and a creator's floor
([metering-slate](../slates/society/metering-slate.md)); binding code to law
beyond the five probe bindings, and pay for juries and clerks
([labor-standing-slate](../slates/society/labor-standing-slate.md) § 9c);
field-level shares for content authored in the game (provenance-slate);
ledger compaction. Delegation shipped with this build — [floor.md](./floor.md).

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
`dormant` through a whole live drive of the S1 build. The standing ledger
is the same shape: its fold warms at boot, so a hand-written
`standing_ledger` row moves nothing until `StandingApi.refoldLedger`.
`transcripts` and `disposition_events` are the opposite — they derive on
read straight from the log.

## Who may read it (privacy-holes, 2026-12)

A person's standing answers by their **`privacy.standing`** (`private` by
default): `StandingLogic.standingOf` asks `AccessApi.requireShown(subject,
'standing')`, so `StandingApi.standingOf` / `bandOf` / `standingForHost` are
covered by delegation. `standingForAccount` is the account's characters'
and the system's only. A ledger line opens only for its holder's account,
except a Make `award` line, which is the award log's
([standing-ledger.md § The surface](./standing-ledger.md)); a house's roll
reads each member's weight as the world (`StandingApi.rollOf`,
`AccessApi.asWorld`), gated to the counts that weigh with it. See
[access.md § `isReader`](./access.md).

## History

- **Standing — Make and Play** (MR !890, `86db7d5e61..5aa4de33a3`): the
  consumer stock, the labor aggregate and `CreditRouting` retired — every
  chamber is lines of the standing ledger; Make drawn per player-bucket
  (content and code); the probe; every stock account-level; every number the
  law's.
