# Database performance — where the world waits on Mongo

> **Status: PARTIAL** — the db-performance build (MR !636, 2026-11-19)
> shipped §§ 1, 2, 4 and the shutdown half of § 5: participation and the
> producer actor keyed on the person, passes that score who changed with
> decay read at read, `saveMany`, six hot-path cuts, a batched shutdown
> save that includes connected bodies, and `/stats.db`. Record: the
> subsystem docs (participation, renown, persistence, banking,
> advancement, chattel, provenance) and § *What db-performance left*.
> **Left:** the 21 connection waits at pool 24 (§ 3 — `documents`/`beliefs`
> per-act reads, then a closer database) · the three scoring services as
> one shape · a bounded first pass after a start · renown's raw-id
> fallback · the scale envelope (§ 7). Out: cold boot and the 4 GB heap
> (→ test-world-lifecycle)
> **§ 8 BUILT** — the audience-writes build (MR !868, 2026-12): a heard line's receptions are one write per
> utterance and count once per listener per game day; group renown reads memory; recall's text index is gone
> (renown.md, record-layer.md). **Left of § 8:** one stored line listing its listeners (held by the owner — the
> measurement below is its evidence), the market route's dependence on one TPA terminal, and the live re-bench
> after deploy.
> **Maturity:** § 8 built; the held design sketched · 2026-12-12
> **Size:** a tail (§ 3's remainder) + a build (§ 7)

## Why this exists

The world stalled in drives with the CPU mostly idle. Commands were not
computing; they were queued for a Mongo connection. Every 30 s dispatch
timeout in the sibling wire files (forestry `look panel`, silk `buy cocoon`,
scan-sweep `reserve`, harbors `reserve override` and `pay office`) lined up
with a saturated pool. The live deployment has the same shape (one box, Mongo
on Atlas; [deployment.md](../../deployment.md)), so a busy world queues there
too. The owner, 2026-11-08: *"if it points to any real performance issues I
wanna know that too."*

## Severity, as measured (for sequencing)

| § | what | severity | why |
|---|---|---|---|
| 1 | people keyed on lineage | ⚠⚠⚠ **correctness** | every player's renown and participation collapse into one subject in the live game today |
| 3 | latency + pool | ⚠⚠ **live performance** | the pool fills on master too, worse than on the branch (36 waiting) |
| 2 | recompute over history | ⚠⚠ grows with time | cost rises with every session ever seen; worst on a long-lived world |
| 4 | hot callers | ⚠ the load §3 queues | fix after § 3 says how much each costs |
| 5 | boot 12–13 min | ⚠ developer time | every cold boot; see the test-world slate |
| 6 | 4 GB heap | ? unknown | not reproduced since the churn fix; never root-caused |

## 1. ⚠⚠⚠ Participation and renown key a person on lineage

> ⚠ **Re-verified 2026-11-18 (db-performance plan):** still true. Every
> player body is cloned from the `PrimaryAvatar` row, so the instance
> `getTemplatePath()` is shared; `Avatar.getTemplatePath(pid)` is a STATIC
> that builds the identity string (a first requirements draft misread it
> and "corrected" this section wrongly). Renown is fixed; participation,
> the `Login` roster read, and the producer stock's ACTOR are not.

`RenownLogic.durableKey` and its copy in `ConsumerLogic` (the comment says
*"the substrate shares no code"*) both return
`StuffApi.findById(id)?.getTemplatePath() ?? id`. Every player Avatar shares
one template path (D17 stamps lineage and identity separately), so every
player becomes the subject `/platform/agent/PrimaryAvatar`, and a giver with
no stamp falls back to its raw `stuffId`, minted fresh per connection (every connection's `Login`, created with no
template, adds a subject that is never removed). This is
the antipattern CLAUDE.md names (*Keying a PERSON on `getTemplatePath()`*;
the fix is `getIdentityPath()`), the one that once cost a shared bank account.

What to decide: the fix is one line twice, but existing `consumer_events`
and `renown_events` rows carry the collapsed key. Whether to rekey history or
start fresh is the question (no migrations, per the standing rule; that may
decide it). GitLab issue #126 carries the one-line fix.

## 2. ⚠⚠ The recompute scales with history, not the living

Both `ConsumerLogic` and `RenownLogic` run a recurring recompute every 60 s
(`CONSUMER_RECOMPUTE_MS`, `RENOWN_RECOMPUTE_MS`) that re-scores **every
subject they have ever seen**, each with a serial find + save. Measured: a
test DB that had held a few hundred sessions drove ~13 participation and ~5
renown operations a second from this alone. Fixing § 1 shrinks the subject
set to real people; the shape is still *cost ∝ every person who ever played*.
Open: incremental update on the event (the derive-on-read doctrine may answer
it), recompute only subjects with new events since the last pass, or batch the
writes (one `bulkWrite` per pass instead of N round trips).

## 3. ⚠⚠ Per-operation latency to Atlas saturates a 10-connection pool

`PersistenceManager` opens the driver with `maxPoolSize: 10`. During the
harbors drive, master's world, same box:

| | branch | master |
|---|---|---|
| commands/s | 15.9 | 30.0 |
| pool | up to 10 out, 6 waiting | up to 8 out, **36 waiting** |
| find latency | — | 80–160 ms average |
| `getMore` | — | ~7 s average |
| find (documents) | — | ~550 ms average |

Idle, both worlds ran ~6–7 commands/s with the pool clear. The pool saturates
on latency × rate, not on rate alone, so the remedies are different axes: a
bigger pool (cheap, bounded by Atlas's connection limit), fewer round trips
(batching, § 4), cached reads, or a closer database. Measure before choosing.

## 4. ⚠ The hot callers

Same stacks on both trees, by synchronous capture at the driver:
- `find bank_ledger` / `find bank_accounts` from `EmploymentLogic` (business →
  `BankingLogic` txId): the payroll and roster path, and `ShelfConsignController`
  via trade-shopkeeping's `consigns` brain;
- `find transcripts` from `AdvancementMixin.bandsFor` (the `DerivedStandingCache`
  folds);
- chattel stamp / `setPlace` (consignment again);
- `insert player_frames` (`RecordLogic`).

The consignment brain appears twice: an NPC consigning runs a ledger, a title
and a placement write per item.

## 5. ⚠ Boot is 12–13 minutes cold

A cold boot (dropped DB) took 12–13 min on both trees; a warm boot ~2.5 min.
The estuary's greywater shore readings take ~50 s each at boot (pre-existing:
the same in the 2026-11-07 log). A harness restart of a world that had been up
47 min took ~3.5 min to shut down gracefully, and the harness kills a
restarting world after 15 s, so an in-test restart never gets its shutdown save
(that can hide persistence bugs). Measured later the same day: the final
shutdown captures every host **serially**, and on a loaded world that was 172
hosts at 1.6–2.0 s each (`find`/`update holder_snapshots` to Atlas), about 3.5
min; only 70 snapshots landed inside a 60 s grace. Any loaded world, not only a
test, loses state on a short shutdown: batch the captures (one `bulkWrite`), or
run them concurrently, before raising any grace. GitLab issue #127 carries it. Boot cost is mostly a test-time cost; see
[test-world-lifecycle-slate.md](./test-world-lifecycle-slate.md).

## 6. ? A 4 GB heap death, twice, never root-caused

Two worlds died at the heap limit (4050 MB retained after a full GC) during
long drive runs. Found and fixed on the branch: three per-signed-out-body
retentions (the event history ring, a bystander's command stack, a spawn sweep
minting loot daily per zone: 498 identify scrolls against a target of 4) and
allocation churn from bulk keyword reads (127 → 47 MB/s idle). After those it
did not recur in one long run (RSS 1.1–1.2 GB). One run is not proof. Next
time it happens: `--heapsnapshot-near-heap-limit` is the flag; the harness's
own restart drops it.

## 7. ⚠ The scale envelope — the model used past the scale it was built for

Moved here from the size-and-carrying requirements in owner review,
2026-11-11: it is engine performance, not carrying. The owner's frame (design
session, 2026-11-07): no new model is needed — bulk and stacks are already one
object whatever the amount; *"the problem is using the model at a scale it
wasn't designed to sustain"*, and it only matters when something clones
dynamically at scale.

Size covers part of it for free: once things have sizes, volume bounds what a
container holds, nesting runs out because each inner container is smaller,
and an enclosed place refuses authored content that does not fit, loudly. What
is left:

- **Objects in an open place.** A field bounds nothing (big things spill), so
  a runaway script can litter one without limit.
- **Mints per act.** A `do` loop or a generator minting without bound.
- **Resident objects.** What the world keeps loaded (see
  [eager-residency-slate.md](./eager-residency-slate.md) and residency.md).

The shape agreed for it: a small set of budgets, **measured** by benches at the
envelope's edge (the soak lane), **enforced** at the chokepoints (the one
minting path, the container side of a move, the resident set), and **loud** —
a player's act refused in words, an author's or a generator's failing with a
diagnostic naming who and what. Never a silent trim. Open: the numbers (set
from the benches), and who may raise a budget (lens 7 — tier B, whoever
ships the code).

## 8. ⭐⭐ Audience-shaped writes (the first live bench, 2026-12-11) — BUILT, one design held

> **Built** by audience-writes (!868): items 1 and 2 below as written (batched per utterance, not one event
> carrying the audience; groups from resident memberships and the active party — the old lookup also compared the
> wrong ids and never matched), the bench's first two fixes, and of item 3 only the text index (−~40 % of the
> collection). On the 10-player drive bench the removable share of round trips was 51 %, not 74 % (fewer
> listeners a line), so the round-trip goal became the cause (no group lookup, at most one renown write per line;
> owner, 2026-12-12). **Still open:** item 3's stored-once line (held, below), the market route, the stall.


**Evidence:** [ops/bench/2026-12-12.md](../../../ops/bench/2026-12-12.md) (data-capacity's live bench): 30 bots
in the lounge for 45 minutes on the live box: 10,380 commands, 62,869 round trips, 43 MB of growth.

| what | round trips | share | per command |
|---|---|---|---|
| `find groups` | 23,340 | 37 % | 2.25 |
| `save renown_events` | 23,310 | 37 % | 2.25 |
| everything else | 16,219 | 26 % | 1.6 |

2,592 `say`s × about 9 listeners ≈ 23,300. **Every line someone hears costs a group lookup and a renown write, one
hearer at a time** (renown's `reception` signal, [renown.md](../../subsystems/renown.md) § `reception`, which
already says *"a debounce on that hot path is a future"*). Growth has the same shape: `player_frames` (the record
layer's per-player copy of every line heard) was 34 MB of the 43, and `renown_events` 8.6 MB.

**Why it matters:** it decides when the world needs a bigger, paid tier. On M0 the bench's walls are pool ~81 and
ops cap ~138 people at once, and storage ~270 player-hours, against 129 ms a round trip in-region. The owner
(2026-12-11): *"software solutions should be in the mix too … even if we start paying for stuff, we need to be
efficient — costs can get crazy fast."* Flex was decided and then deferred; **this build comes first.**

**The scope, in order of payoff:**
1. **Reception renown once per utterance, not once per hearer**: one event per line carrying the audience (or
   its size), or the per-hearer events batched into one write. It keeps what reception means (reward reaching new
   people, the per-pair dedup and the log saturation) and changes only how it's stored. About −37 % of round
   trips and the 8.6 MB.
2. **Group membership read from memory, not per line heard**: a warmed map invalidated on join and leave (the
   pattern already used for standing and balances). About −37 % of round trips. First find which reader asks.
   The likely one is reception's scope recovery (`ReactionApi.actInfo`) or the listener's group check, but the
   build's grounding confirms it with the query trace (`SAXONBERG_QUERY_TRACE=1`).
3. **A heard line stored once, each listener given a reference** (or a shorter frame window, or both): most of
   the 1.8 MB a player-hour. ⚠ The record layer's recall reads per player, and its privacy rule (only what *you*
   heard) must hold. That's a design question for the requirements, not a guess.

**The measure:** the bench, before and after, with the same shape in the same world (memory:
baseline-same-shape-same-world). The target is ops a player-second 0.72 → about 0.2, which moves the pool wall to
~300 and the M0 ops cap past 500 people at once, and a growth rate that leaves M0's storage a non-issue.

**The bench's own fixes go with it** (needed for a fair before/after on live):
- the lounge act `teleport` → `tpa` (after !821, bare `teleport` stopped reading the board: 2,582 refusals);
- the bar route from **any copy** of the lounge warren (a crowded lounge puts arrivals in copies with no doorway
  north);
- the market route not depending on one TPA terminal's mana (ten riders in 2.5 minutes drain it, and the ride
  falls through to casting). Either arrivals spaced per terminal, or a finding for the TPA itself: **can the
  network carry a stream night's arrivals?** That's a go-live question in its own right.

**Also seen, not in scope:** a server-loop stall of 8.4 s at most under 30 players (§ 7's envelope; profile it
separately).

### What the plan's grounding measured (2026-12-11) — where the growth actually is

Read from the live bench's own record and from a worktree database holding bench rows (`$collStats`, `$bsonSize`).
**Item 3's premise above is wrong: a heard line's stored copy is not "most of" the growth.** Of the live bench's
45.4 MB:

| part | MB | share |
|---|---|---|
| `renown_events` (one row per listener per line) | 9.0 | 20 % |
| `player_frames`: the `{owner, body:text}` index | ~12 | ~27 % |
| `player_frames`: rows for lines a player HEARD (327 B a row + ~117 B of the other three indexes) | ~10 | ~23 % |
| `player_frames`: rows for a player's OWN output (the command echo, `look`, results) and their indexes | ~13 | ~29 % |
| everything else | 0.9 | 2 % |

A frame row is small and mostly overhead: about 220 B of ids, keys and tags around a body that averages 167 B, and
the text index costs about as much again as the row. So:

- **Reception once a game day** removes the 20 %.
- **Dropping the text index** (recall scans the owner's own window, at most ~2,064 rows) removes ~27 %. The cost is
  what `recall` matches: the index is stemmed and any-word; the scan is substring and all-words.
- **Sharing a heard line's body** between listeners saves little while each listener keeps a row: a reference row
  still costs ~200 B of key and index against ~440 B. Estimated 3–5 points.
- **⛔ Held (owner, 2026-12-11: the growth target was restated to −40 % instead) — the shape that does save it:
  one stored line that lists its listeners.** A drain groups its batch by
  `(commandId, body, topic, tags)` and writes one document per group, `{seq, topic, body, tags?, at, commandId?,
  relayId?, heardBy: [{o, s, id}]}`, indexed `{heardBy.o: 1, seq: -1}` (multikey) in place of `{owner, seq}`. A
  listener then costs ~113 B instead of ~440 B, and a retraction is one write per rendering rather than one per
  listener. Estimated total growth −57 % to −60 % with the two cuts above: at the requirement's line, not safely
  past it. Its costs: every read, the window trim (pull one listener, delete at the last), the purge by owner and
  the retraction are rewritten; `FindOptions` needs a projection; stored rows of the old shape are unreadable, so
  recall history is cleared once at deploy.
  What a build of it must hold: group only within one drain batch (no upsert, no content lookup); order a
  player's lines by their own element's `s`, fetching by the document's `seq`; the trim reads the documents past
  the window, deletes those with one listener and rewrites the rest without this listener as a compare-and-set
  (`where:`; a lost race retries at the next trim); a retraction is one write per rendering and returns the union
  of listeners; a purge by owner pulls, never deletes a shared line; no read returns `heardBy` to a caller.
- **A player's own output is ~29 % and nothing here touches it.** The command echo alone (a 4-byte body in a
  256 B row, one per command) is ~8 %. Any target past about −60 % has to take something from this part, and that
  is a product question (what scrollback keeps), not a storage one.

## Reuse ledger for the plan (audience-shaped writes, 2026-12-11)

From the survey of the say path (requirements: audience-writes). Every row is one the plan must account for.

| concept | what already does it | reuse or generalize |
|---|---|---|
| a heard line's reception | `SensorMixin.onMessage` → `CommReceivedEvent` → `RenownLogic.installReceptionTap` → `appendFromReception` (one row per admitted listener) | **generalize**: one write per utterance carrying its admitted audience; `source` per listener kept for the eigenvector upgrade |
| the per-pair window | `receptionSeen` (in memory, keyed `subject|listener`, never pruned) + `renown.receptionWindowS` | **reuse**, with the value one game day; prune entries past the window |
| a person's groups | `Contacts.residentGroups()` / `refreshGroups` (in memory) | **reuse** in `resolveScope`, in place of `GroupApi.sharedManagedGroups` → `Group.find` |
| the group-scope bug | `resolveScope` passes live stuffIds where `memberIds` holds identity paths or playerIds | **fix** in place |
| batched frame writes | `RecordLogic` buffer → one `saveMany` per `record.frames.flushMs` | **reuse**; the storage shape is the plan's (one stored line, per-owner references, or a lighter index) |
| owner-only recall | `RecordApi` reads by `actingOwner()` | **keep**, whatever the storage shape |
| retraction across listeners | `player_frames` invariants; `RecordLogic` retraction by `commandId`/`relayId` | **keep**, proven in the drive |
| the window trim | every 64 drains (code) vs every 64 frames (record-layer.md) | **reconcile** the doc and the code |
| the measure | `tools/bench`, `ops/bench/2026-12-12.md` | **reuse**; fix the lounge act (`teleport` → `tpa`) and the bar route from any lounge copy |

## What db-performance left (2026-11-19)

Measured by the build's quiet-box drive (`db-performance.dirty`), thirty
players working:

- **§ 3 is not closed.** At the build's ceiling of 24 connections, 21
  check-outs still waited (1 119 at the start, 396 at 10, 196 at 16): ~5.6
  round trips a command against a ~100 ms database with thirty acting in
  one instant. The largest remaining per-act ops: `find documents` 366 /
  `save documents` 184 and `find beliefs` 154 / `save beliefs` 124 —
  callers unnamed; a `DBP_TRACE=1` run names them. After those, the
  question is deployment's (a closer database).
- **After the master merge** (aether-devices, call-security-pass) the
  final drive read 115 waits at pool 24 (21 the run before — the hosted
  database's latency varies run to run) and `find transcripts` rose to
  0.49 a command (0.003 before; 1.49 at W0). The cached competence read is
  proven by its test; the new reads are another caller (a lead, not
  verified: `Cast`'s dossier re-seed reads `transcriptEntries()` as the
  merged content loads Casts).
- **H4** (chattel title and place) halved its writes but not its path:
  the `chattel_events` audit appends are one per title change, by design
  (owner ruling: keep).
- **The three scoring services are one shape written three times** —
  larger now (dirty set, fingerprint, sums, combine). Unifying them is its
  own refactor; attach point: the module-private pass in each logic file.
- **A bounded first pass after a start** — the first pass is full by
  design (no cursor). Worth doing only if a large world's boot pass shows.
- **Renown's raw-`stuffId` fallback** for a subject with no identity was
  left (participation's was removed): not measured as a cost.

## Reuse ledger for the plan (2026-11-18)

Written at /requirements. Every row is one the plan must account for.

| concept the build needs | what already does it | reuse / generalize |
|---|---|---|
| the person's durable key | `Stuff.getIdentityPath()` (renown, employment, profile, standing, advancement's `ownerKeyOf` all use it) | **reuse** — participation's `durableKey`, `Login`'s band read, the standing product and the producer event's actor move onto it |
| scoring only what changed | the three scoring services' recurring pass (`ConsumerLogic`, `RenownLogic`, `ProducerLogic`, 60 s, whole-history `find({})`) · derive-on-read caches already serve every read | **generalize** — the pass re-scores the subjects with events since the last pass; no new scheduler |
| batched writes | nothing: no `bulkWrite` anywhere in server src; `PersistApi.save` per row | **genuinely new** as a capability of the persistence layer — searched `bulkWrite`, `insertMany`, `saveMany` in packages/server/src and every pack `src/` |
| the database's numbers | `PersistenceManager`'s pool checkout counter (`whenQuiet`) · `SAXONBERG_QUERY_TRACE` per-caller counts and time · `/stats` (connections, objects, cpu, loop) | **generalize** — `/stats` gains the pool and round-trip fields from the counters that exist |
| a read cache for hot callers | `DerivedStandingCache` (advancement's practicing/digest) · the kept account balances (`BankingLogic.ACCOUNTS` since sweep-2) · the resident `content` cache | **reuse** the pattern per caller the measurement ranks; no new cache type |
| the shutdown save | `PersistableLogic.captureAtShutdownImpl` (serial over every host) · the per-record queue | **generalize** — batched or concurrent captures through the same spine |
| the crowd drive and the quiet box | `runCrowd`, `quietBoxRefusal`, `foreignMeter`, `call-security-performance.dirty` (baseline JSON, `WIRE_CPU_PROF`, restart helper) | **reuse** — a new wire file for the working crowd, same shape |
| frame records | `RecordLogic`'s 1 s drain, one save per row | **generalize** — the drain writes its batch at once |

## See also

- [crowded-rooms-slate.md](./crowded-rooms-slate.md): the crowd timing, a
  CPU-side sibling of this slate.
- [test-world-lifecycle-slate.md](./test-world-lifecycle-slate.md)
- [deployment.md](../../deployment.md), [persistence.md](../../subsystems/persistence.md),
  [renown.md](../../subsystems/renown.md), [consumer.md](../../subsystems/consumer.md)

## The nightly copy, streamed and out of the game (2026-12-31) **[MEASURED in a scratch folder; GOES IN THE SECURITY BUILD — the owner: "yeah put it in the security build"]**

Issue #442: the copy holds the game still for 3 to 30 seconds and runs the server out of memory from about 40 MB of rows. Then,
finding no copy, it tries again a minute after every boot and does it again. `RecordCopy.seal` reads every row of every
collection into memory, sorts it, writes the whole of it out as text twice, and zips it in one go, on the thread the game runs
on.

**The same steps as a stream.** Rows as the database stores them (BSON, never turned into objects), hashed, zipped, encrypted with the
same `age` library and written to a file as they pass, in a process allowed 128 MB:

| rows | took | most memory, whole process | longest pause | file | read back the same |
|---|---|---|---|---|---|
| 50 MB | 3.1 s | 126 MB | 33 ms | 11 MB | yes |
| 200 MB | 14.3 s | 140 MB | 36 ms | 42 MB | yes |

*(Invented rows made in memory, 20,000 of them repeated, on a busy machine: load 11 to 13. The database's own speed and the
upload are not in it.)* Memory hardly moves with size, so what limits it now is the free database's 512 MB and not the copy.

**Out of the game altogether.** The box tool already makes the same copy from outside (`archive copy`), sealed to the public key and
logged. So the night's copy can be that tool, started by the machine at the hour, and the game does nothing. If it dies it dies
alone; a slow one slows nobody. What the game still does is read the log, and say so when the last night has no copy in it.

- **A new format, 2**: each collection's rows as stored, one collection after another, with a count and a hash for each, then a
  last line naming them all. Reading format 1 stays, for the copies already made. A row that will not read spoils one
  collection's hash and names it, where today it spoils the one hash of everything.
- **No sorting**: ask the database for rows in `_id` order, which it keeps anyway.
- **It is not one instant**, and is not today either: collections are read one after another while people play. Money moved in
  between can be in one and missing from the next. *The copy should say when each collection was read; a restore checks the money
  adds up before the doors open.*
- **The hour is Pacific**, said in the setting. Today it is whatever the machine's clock says.
- **One try a night.** A copy that started and never finished is written down, and is not tried again at the next boot.
- **Restoring reads the same way**, a row at a time. The tool's `restore` and `drill` hold everything in memory too.

⚠ **A copy nobody has opened is a hope.** The drill is the only proof, and the new format wants one before the old is retired.

## One thread: what we know, and the recorder we lack (2026-12-31) **[PROPOSED]**

The owner asked what we have never considered. The whole game runs on one thread. Is that the wall?

**Not on the numbers there are.** The last load test that finished was on the live box on 2026-12-12: 30 players in the lounge for
45 minutes. Half of all commands answered within 0.1 to 0.2 s and nearly all within about a second. It put the limit at **about 61
players**, and the largest cost was waiting on the database, about 129 ms a trip and not the thread.

**What the thread does do is stop.** The longest stop in that test was **8.4 seconds**, for everybody, and nobody knows why: the
server measures that it stopped (`/stats`, the loop histogram) and not what it was doing. Seen since: the nightly copy (3 to 30 s,
#442), a one-day clock jump (#406), a place that spins (#379).

⚠ **We have been without the test since.** The weekly load test failed on 2026-12-20 and 2026-12-27, both at the same line: its
market players try `teleport terminus`, and Terminus left the launch world. So nothing says what paths, wearables, forums, culture,
religion or food cost with thirty people in a room.

**So: do not split the game across threads.** People gather in one room, which is the point of it and the one thing that cannot
be split; and every rule we have leans on one thing happening at a time.

⭐ **A recorder for stops.** As an aircraft has one. The game already knows what it is doing at every moment (the execution context
names the command, the character, the timer). It writes that name in a few bytes of memory that a second, tiny thread can read. The
second thread does one thing: when the game has not moved for a quarter of a second, it writes down the name, how long, and where
in the code. Then every stop has a cause beside it, on the live box, for nearly nothing, and *what should come off this
thread* is read from a list and not argued.

**Off the thread, when the list says so:** work that needs no living object and can answer late, as the copy does.

**In order:** mend the load test · run it on what is on master now · the recorder · then the worst name on the list.
