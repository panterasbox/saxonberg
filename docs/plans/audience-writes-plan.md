# Audience-shaped writes — implementation plan

Executes [audience-writes-requirements.md](../requirements/audience-writes-requirements.md). **Kind:** refactor/sweep
(performance) with two corrections a player's data can show. **Lead end:** kernel; the consumer is the lounge bench
(`tools/bench`), run before and after. What is built: a heard line stops costing one renown write and one group
lookup per listener; reception counts once per listener per game day; the group scope of renown is read from memory
and works; recall's storage loses its largest index; the bench can reach its venues again.

## Ruled by the owner (2026-12-11) — G1 and G2

Both were put to the owner after the grounding; both are closed. The requirements doc carries them.

**G1 — RULED: *"Restate it to −40 %."*** The grounding found the 60 % growth target's premise wrong (slate § 8.3:
a heard line's copy is *"most of the 1.8 MB"*). Measured (Grounding § 5): of the live bench's growth,
`renown_events` is 20 %, the frame store's text index ~27 %, rows for lines a player heard ~23 %, rows for a
player's own output ~29 %, the rest 2 %. W1 + W3 are estimated at about −46 %. So the drive asserts **round trips
≥ 60 % lower and growth ≥ 40 % lower**. Storing a heard line once with its listener list is **not built**: it is a
held design in [db-performance-slate § 8](../slates/tech-debt/db-performance-slate.md), with this measurement as
its evidence. No recall history is cleared at deploy.

**G2 — RULED: *"Substring, all words."*** Without the text index, `recall` over your own lines matches every
searched word as a case-insensitive substring — today's fallback, made the rule. `recall lant` finds *lantern*;
`recall wren lantern` needs both words; `recall lanterns` does not find *lantern*. (The match is over the stored
body as today, markup words included: `recall speech` still returns every spoken line.)

**Also found by the grounding:**
- Nothing reads a reception's `source` today; it is kept for the eigenvector upgrade only (the requirements'
  line about a `standing` reader was corrected).
- *"The one content change is the platform pack's renown setting"*: settings are merge-missing, so a world that
  already holds `renown.receptionWindowS = 300` (live does) keeps it. D3 changes the code default too, and the MR
  carries a deploy step.
- The requirement names parties. Today's lookup never had a party leg at all (managed groups only, and broken); D6
  adds it, in scope by the requirement's words.
- The lounge's copies (Collisions): every copy has a way to the bar, through the host (Grounding § 6). Three
  findings for the lounge's slate, not fixed here: a copy's description promises *"a doorway north … Dave's Bar"*
  it does not have; a copy has no TPA terminal, so `tpa` is refused there; the star's five directions wrap at the
  sixth copy.

## Grounding

Verified by opening the files on `reqs/audience-writes` at `75ca887c9e` (merge point with master `66a2730d35`),
2026-12-11. Paths are under `packages/server/src/` unless they start with `packages/` or `docs/`.

### 1. The say path, as it is

- `mud/lib/message/Scene.ts` (~l. 286–303): two passes. Every frame is rendered for every recipient, then
  `for (const { recipient, frame } of deliveries) recipient.onMessage(frame)` — **a synchronous loop**. Each
  recipient gets its own frame object with its own `id`.
- `mud/lib/message/Sensor.ts` (~l. 52–73): `SensorMixin.onMessage` filters, calls `handleMessage`, then for a
  communicative topic with a `commandId` fires `CommReceivedEvent{perceiverId: stuffId, commandId}`.
- `mud/platform/idea/api/RenownLogic.ts`: `installReceptionTap` (~l. 750) subscribes (receive-gated to
  `RenownLogic`) and calls the module-private `appendFromReception(p, seen)` (~l. 231), fire-and-forget.
  It reads `ReactionApi.actInfo(commandId)` (in memory, `platform/idea/registry/ReactionRegistry.ts` ~l. 357),
  skips self-receipt, checks `receptionSeen` (a `Map<"subject|listener", gameSeconds>` on the singleton, **never
  pruned**), then `await resolveScope(listenerStuffId, speakerStuffId, act.scope)` and `await appendImpl(...)`.
- `resolveScope` (~l. 141): `GroupApi.sharedManagedGroups(sourceId, subjectId)` → `GroupLogic.sharedManagedGroups`
  (`mud/platform/idea/api/GroupLogic.ts` ~l. 91) → `Group.find({ memberIds: playerIdA })`, one database read per
  admitted listener; then `AddressApi.resolveLocalityFor(place)` for a `location:` scope. It is also called by
  `appendFromReaction` (one read per reaction).
- **The id bug, confirmed:** `resolveScope` passes live `stuffId`s. `Group.memberIds` holds an identity path or a
  `playerId` (`Contacts.refreshGroups`, `mud/lib/social/Contacts.ts` ~l. 363, queries
  `{ memberIds: { $in: [identity, playerId] } }`). A `stuffId` never matches, so `groups` is always `[]`.
- `appendImpl` (~l. 99): one `ev.save()` per row, then `markDirty(subject)` and one
  `SubscriptionApi.poke(mql, null, {durableSubject})` per row.
- The row (`mud/lib/standing/RenownEvent.ts`, `schema/renown_events.yaml`): `subject, source, kind, signal, locality,
  groups, at, realAt`; indexes `{subject}`, `{subject, at}` and the derived `circleScope` partial; `sandbox: stamp`,
  `reset: wipe`. Measured: 308 B a row, ~388 B with indexes.
- `sandbox: stamp` is applied from the **current async context** (`backend/PersistenceManager.ts` `writePolicy`
  ~l. 1275, `scopeResolver()`), so a reception written from a timer would lose its circle. Today it is written in
  the continuation of the speaker's own command.
- The pass (`recomputeImpl` ~l. 578): every 60 real seconds, for dirty subjects, `RenownEvent.find({subject: $in})`,
  scopes = Compact-wide ∪ each event's `groups` ∪ its `locality`, `scoreEvents` sums reception rows one by one
  (decay × context), `combine` log-saturates. The first pass after a start reads every event (`find({})`).
- The window: `receptionWindowS()` (~l. 207) reads `renown.receptionWindowS`, falling back to 300 in three places.
  `packages/content/platform/content/settings/social/renown.yaml` ships `"300"` with a comment that says "5 min";
  it is 300 **game** seconds. Settings are **merge-missing** (content-packs.md): a stored value is never touched.
- `receptionSeen` is not rebuilt after a restart: every pair counts again.
- In-memory groups: `Contacts.residentGroups()` returns `{ref: "managed:<id>", name, memberIds}[]`, read at
  `Avatar.enter` (`mud/lib/character/Avatar.ts` ~l. 1164) and kept current by each group's change hook and
  `GroupLogic.ensureMember` / `GroupAddController`. `ContactsMixin` composes on `Avatar` only; an NPC holds none.
- Parties: a party is a live `Party` Idea (`mud/platform/idea/Party.ts`), not a managed group. In memory and
  synchronous: `PartyApi.activePartyOf(member)` (`mud/api/party.ts` ~l. 121), `party.isMember(id)`,
  `member.partyMemberId()` (`mud/lib/party/PartyMember.ts`; a `playerId` for an Avatar, a template path for a
  Mercenary). `PartyMemberMixin` composes on `Avatar` and `Mercenary`. A party's ref is `party:<its template path>`.

### 2. Who reads what (the census is below)

- `renown_events`: `recomputeImpl`, `seedToImpl` (~l. 501, also writes seeded reception rows, `source` = the scope),
  `RenownLogic.eventsFor` (owner-only), `TestHarnessLogic.stageStandingHistory`
  (`mud/platform/idea/api/TestHarnessLogic.ts` ~l. 517: counts a subject's reception rows through `eventsFor`,
  appends through `RenownApi.append`), `NarrativeLogic` (~l. 268, `RenownApi.append` of a `reaction`).
- No production reader passes a scope to `RenownApi.renownOf` / `measuredRenownOf`: `StandingController` (~l. 74),
  `ProfileLogic` (~l. 257, 461), `ConsumerLogic` (~l. 319), `Avatar`'s `renown` field (~l. 698) all read
  Compact-wide. `Cast` seeds by scope (`mud/lib/npc/Cast.ts` ~l. 242).

### 3. The frame store, as it is

- `Avatar.handleMessage` (~l. 1853): `if (!this.getIsGuest()) RecordApi.record(this, frame)`, once per delivery.
- `mud/platform/idea/api/RecordLogic.ts`: `record` pushes `{owner: playerId, id, topic, body, tags?, at, seq,
  commandId?, relayId?}`; `drain` (every `record.frames.flushMs`, 1000) writes the buffer as one
  `PersistApi.saveMany`; the trim runs when an owner has been touched by `EVICT_SLACK` (64) **drains**
  (`sinceEvict` counts drains, not frames; record-layer.md and the schema doc say *"window + 64"* frames).
- Reads: `recent(owner, 300)` (backfill at `Avatar.enter` and `ModerationLogic` ~l. 2543), `recallFrames`
  (`{owner, $text}` sorted `seq` desc, limit 20; when that returns nothing, the newest 5,000 rows matched by
  `looseMatch`: case-insensitive, every term a substring of the raw body). Neither `recallFrames` nor the fallback
  reads the pending buffer.
- `retract` (~l. 385): rewrites buffered rows, then `find({commandId})` and one keyed partial update per row.
- `schema/player_frames.yaml`: indexes `{owner, seq:-1}`, `{owner, body:text}`, partial `{commandId}`, partial
  `{relayId}`; `reset: wipe`; sandbox `pass` with a mark.
- `backend/PersistenceManager.ts` `createIndexes` (~l. 1804) builds what the schema docs declare. **Nothing drops an
  index a doc stops declaring.**
- Other touchers: `TestHarnessLogic` purge table (`{collection: PlayerFrames, key: 'owner'}`, ~l. 116),
  `scripts/purge-test-characters.ts`, the archive's copy (`backend/RecordCopy.ts`, shape-agnostic),
  `wire/tests/db-performance.wire.test.ts` (an op-name pattern), `content/compact-law/.../record-act.yaml` (cites
  the 2,000-line window).

### 4. The bench

- `tools/bench` → `packages/wire/src/runner/bench.ts` → `runVenueCrowd` (`packages/wire/src/harness/crowd.ts`
  ~l. 689) over `packages/wire/fixtures/venues.json`. A bot cycles `look`, `say`, then the venue's acts. Growth is
  `storageStats.size + totalIndexSize` per collection (`harness/world.ts` `storageSnapshot`, ~l. 1020), read before
  the first arrival and after the last act.
- A refused way step throws `BenchVenueError`. The lounge's acts are `["teleport", "inventory"]`; bare `teleport`
  has been a refusal since !821 (the board is `tpa`'s, `packages/content/tpa/content/system/tpa/cmd/tpa/tpa.yaml`).
- `packages/wire/tests/data-capacity.dirty.wire.test.ts` step 1 already runs a 10-player, 10-minute bench from a
  wire file; `db-performance.wire.test.ts` already records a committed baseline (`db-performance.baseline.json`,
  written under `DBP_RECORD=1` on its W0's code). Harness: `advanceWorldClock`, `restartWorld`, the founder stager.
- `ops/bench/` holds one report (`2026-12-12.md`) and no `budget` pointer.

### 5. Where the growth is (measured)

From the live record (`ops/bench/2026-12-12.md`) and from this worktree's own database, which holds bench rows
(read-only `$collStats` and `$bsonSize`, 11,320 frame rows):

- A frame row averages 388 B; its body averages 167 B. A heard `say` is 327 B (body ~110 B).
- Index bytes per row: text 338, `_id` 55, `{owner, seq}` 31, `commandId` 31. **The text index is 74 % of the
  collection's index bytes and 40 % of its whole footprint** in this database.
- Witnesses of one line hold identical bodies and distinct frame `id`s (the client dedupes a reconnect by `id`).
- Live, 45.4 MB: renown 9.0 (23,310 rows × 388 B) · text index ~12 · heard rows ~10.3 (23,310 × ~444 B) · own
  output ~13.0 (10,380 echoes at 256 B, ~8,800 `look`/inventory rows at ~690 B, results, and ~117 B of index each)
  · other 0.9. The text figure is the residual and agrees with the 40 % measured locally.

The durable copy of this table, and the held design it argues for, is
[db-performance-slate § 8](../slates/tech-debt/db-performance-slate.md) *What the plan's grounding measured*.

### 6. The lounge's copies

`mud/world/lounge/idea/LoungeWarren.ts`: the host holds 10 (`DEFAULT_BUD_THRESHOLD`); a later arrival is seated in
a copy. `mud/lib/place/Warren.ts` `wireHubExit` (~l. 467) wires a **two-way** exit between the host and every copy,
in a direction from `[east, south, west, southeast, southwest]`; only the host has `north` to Dave's Bar
(`wireHostFixtures`). So from any copy: its one exit (west, north, east, northwest or northeast) leads to the host,
then `go north`. A copy hung to the south answers `go north` by entering the host, not the bar. The TPA terminal
seats itself in the host only (`.../world/lounge/thing/terminal.yaml`, `seatIn`).

## New substrate

No new mixin, Api, Api static, class, hook, registry, event, collection, document kind or stored field.

| new | where | ledger row |
|---|---|---|
| `warmReceptionWindow()` — one method on the existing logic singleton, gated like its sibling install methods | `RenownLogic` | *the per-pair window*: **generalize** (it survives a restart). Searched: no other reader rebuilds `receptionSeen`; `RenownStandings.warm` is where the tap is armed |
| a way step that tries alternatives until a place is reached | `packages/wire` (`VenueRoute`, `runVenueCrowd`, `venues.json`) | *the measure*: **reuse**, fixed. Tooling |
| `collectionStats(name)` beside `storageSnapshot` | `packages/wire/src/harness/world.ts` | *the measure*. Tooling; the drive needs index sizes, which the snapshot sums away |
| `audience-writes.dirty.wire.test.ts` + `audience-writes.baseline.json` | `packages/wire/tests/` | the drive is born a wire file; the baseline follows `db-performance.baseline.json` |

## The surface, by kind

- **Api statics.** None new. **Retired:** `GroupApi.sharedManagedGroups` (D7).
- **Mixin methods.** None new. `Contacts.residentGroups()`, `PartyMember.partyMemberId()` and `Party.isMember()`
  gain a caller (renown's scope resolution), each read on the object that owns it.
- **Logic-singleton methods.** `RenownLogic.warmReceptionWindow()` — not P1 (nothing rebuilds the window today), not
  P12 (no existing call does it), P13: the window is the reception tap's own state and already lives on this
  singleton. Module-private functions in `RenownLogic.ts` change shape (D1, D6); none is exported.
- **Protocols, value classes, documents, kinds, catalogues.** None.
- **Fields.** None.
- **Retired.** `GroupApi.sharedManagedGroups` + `GroupLogic.sharedManagedGroups` +
  `mud/api/__tests__/group.shared-managed-groups.test.ts`; the `{owner, body:text}` index; `recallFrames`' `$text`
  stage; the per-listener `save`; the three literal `300` fallbacks.
- **The command layer.** The requirements' sheet is empty and so is this row: no view, controller, argument,
  affordance or output line changes. `RecallController` and `StandingController` are untouched.
- **Names.** None new to a player. In code: `warmReceptionWindow`, `DEFAULT_RECEPTION_WINDOW_S`. Neither collides
  (`grep -rn "warmReception\|RECEPTION_WINDOW" packages/server/src` is empty today).

**P10–P13, per item:**

| item | P10 metadata is a Document | P11 no caller branches on the destination | P12 no synonym | P13 on the host whose sentence it fits |
|---|---|---|---|---|
| `warmReceptionWindow()` | n/a: transient state, no vocabulary | n/a | none: nothing else rebuilds the window | the reception tap's own map, on the singleton that holds it |
| bench alternatives step | n/a: test fixture | the step is tried the same way wherever the bot stands; the harness never asks which copy it is in | replaces the plain step where used; a plain string still means one command | the venue's `way`, where a way already lives |
| `collectionStats` | n/a | n/a | `storageSnapshot` sums; this does not | the wire harness's world reads |

## A shared mechanism changed — the consumer census

What a heard line writes, and what reads it. Every row is touched by a named drive step or test.

| mechanism | reader or writer (file) | effect | proved by |
|---|---|---|---|
| reception rows | `recomputeImpl`, `scoreEvents`, `combine` | none: the row shape is unchanged (D1); fewer rows | unit (W1); drive 2, 6 |
| | `seedToImpl` (the dossier's seeded renown; `Cast`) | none; seeded rows are skipped by the warm (D5) | unit (W1): a seeded subject still reads its band |
| | `RenownLogic.eventsFor` / `RenownApi.eventsFor` | none | drive 2 reads through it |
| | `TestHarnessLogic.stageStandingHistory` (counts receptions) | none: still one row per listener | `TestHarnessLogic.standing-history.test.ts` |
| | `NarrativeLogic` → `RenownApi.append` | none: `append` becomes a batch of one (D1) | `RenownLogic.test.ts`; `test:near` |
| | `appendFromReaction` → `resolveScope` | **changes**: a reaction's group scope works too, and loses its database read | unit (W2) |
| | `wire/tests/db-performance.wire.test.ts` (op-name patterns, baseline counts) | `save renown_events` becomes `saveMany renown_events`; its `SCORING` pattern matches the collection, not the op | read the file at W1; run its steps 2a/2b |
| | `wire/tests/privacy-holes.dirty.wire.test.ts` (`eventsFor` refusals) | none | runs in `/finalize`'s wire pass |
| realm-wide renown | `StandingController`, `ProfileLogic` ×2, `ConsumerLogic`, `Avatar`'s `renown` field | the number moves (fewer receptions count); wording unchanged | drive 6 (`standing` before and after a restart) |
| the group lookup | `resolveScope` only (`grep sharedManagedGroups`: `RenownLogic`, its test's spy, the Api, the logic, one test file) | replaced (D6, D7) | unit (W2); drive 3 |
| in-memory groups | `Contacts.refreshGroups` callers (`Avatar.enter`, `GroupLogic.ensureMember`, `GroupAddController`), `api/mql/relations.ts` (`~contacts`) | none: read only | `Contacts.test.ts`, `holders.relations.test.ts` |
| `player_frames` | `RecordLogic.recent` (backfill; `ModerationLogic`'s recent-lines read) | none in W3 | drive 6; the walk |
| | `RecordLogic.recallFrames` → `RecallController` | one match rule (G2, ruled); wiki and forum scopes untouched | unit (W3); drive 4 |
| | `RecordLogic.retract` ← `ModerationLogic` (`mod delete`; `retractRelayed`) | none in W3 | drive 5 |
| | the trim (`evict`) | counts frames, not drains (D10) | unit (W3) |
| | `RecordLogic.wipe`, `ResetWarden`, `TestHooks.forceReset` | none | `record.reset.test.ts` |
| | `TestHarnessLogic` purge, `scripts/purge-test-characters.ts`, the archive copy | none in W3 (they key on `owner`) | `TestHarnessLogic.purge.test.ts`, `archive.test.ts` |
| | `backend/__tests__/PersistenceManager.schema.test.ts`, `HelpCatalogue.collections.test.ts` | the index list changes | update in W3 |
| the bench | `tools/bench` (operator; the weekly `--budget`), `data-capacity.dirty.wire.test.ts` steps 1, 3, 4, 7 | the lounge act and the bar's way change | that file, run once at code-complete |

No host gains a composition and no value moves off a row, so the walk-over-the-old-home and row-query rows (P20) are
empty.

## Convergence and divergence

- **C1 — what already does this.** A buffered write for a heard line: `RecordLogic`'s drain. In-memory groups:
  `Contacts.residentGroups`. Batched inserts: `PersistApi.saveMany` + `Document.toBatchWrite`. A recorded baseline:
  `db-performance.baseline.json`. A bench from a wire file: `data-capacity.dirty`. All reused.
- **C2 — unifying or adding a head.** The group lookup: the old door (`sharedManagedGroups`) is deleted in W2, no
  survivor. The renown write: `appendImpl` becomes the batch function called with one row, so there is one write
  path at two sizes, not two. Recall's search: the `$text` stage is deleted, leaving one matcher for frames (the
  wiki and forum scopes keep theirs; they are other collections with other volumes). **The family question:**
  renown's reception batch is deliberately *not* folded into `RecordLogic`'s drain or made a shared "buffered
  writer": the two differ on the one thing that matters (C5).
- **C3 — generic names.** None introduced.
- **C4 — look-alikes after this build.** Two things that batch a heard line: the frame drain (a timer, any
  context) and the reception batch (per utterance, the speaker's context). Intended; C5. Two baselines in
  `packages/wire/tests/` with different env switches: acceptable, each file owns its own.
- **C5 — deliberate divergence.** The reception batch is not timer-drained like frames, because `renown_events` is
  `sandbox: stamp` and the stamp is read from the writing context; a timer has none. Frames are `pass`, where that
  does not matter.
- **C6 — fault lines for the Api pass.** `RecordApi.record(owner: Stuff, …)` and `PartyApi.activePartyOf(member)`
  are statics taking a world object; untouched here, already known to `lint:object-verbs`. The three scoring
  services are still one shape written three times (slate, *What db-performance left*). Nothing new to log.

## Plan-level decisions

**D1 — a reception is still one row per listener; an utterance's rows are written in one `saveMany`, in the
speaker's own context.** *Question:* one row per utterance carrying its audience, or per-listener rows batched?
*Choice:* per-listener rows, batched per utterance. *Why:* the row shape is what `scoreEvents`, the scope set,
`inScope`, `seedToImpl`, `eventsFor` and the test harness's counter all read; keeping it means none of them
changes, and `source` per listener is exactly the edge list the eigenvector upgrade wants. The drive's own words
fit it (*"2 receptions, … each naming who heard"*). With D3 most utterances admit nobody and write nothing, so an
audience array would save almost no bytes. *Mechanism:* the tap keeps, per `commandId`, an open batch
`{pending, rows, locality}`. The synchronous part of each receipt (D2) increments `pending`; each continuation
resolves its scope, adds its row and decrements; the continuation that reaches zero removes the batch and writes
it. Scene delivery is a synchronous loop (Grounding § 1), so every listener of one delivery is counted before any
continuation runs. No timer, nothing to flush at shutdown, and the sandbox stamp is the speaker's, as today. A
second delivery of the same command in a later tick (a shout crossing rooms) is a second batch; that is fine.
`appendImpl(fields)` becomes `appendManyImpl([fields])`: one builder, one write path. After the write: `markDirty`
per subject and **one** `SubscriptionApi.poke` per distinct subject (it was one per row). The batch resolves the
act's locality once and shares it (it was once per listener).

**D2 — admission is synchronous and a failed write un-admits.** The self-skip, the window check and
`seen.set(key, now)` run before the first `await`, as today. If a listener's scope resolution throws, that pair's
key is deleted and its row dropped; if the batch write throws, every key in the batch is deleted; either way the
error is logged by the tap's existing `catch`. With a day-long window a silent loss would cost a game day (P3).

**D3 — the window is one game day, in three places.** `renown.yaml`: `value: "86400"`, the comment rewritten in
game terms (*one game day: 86,400 game seconds, about two real hours at the default clock*). `RenownLogic.ts`: one
`DEFAULT_RECEPTION_WINDOW_S = 86_400` replacing the three literal `300`s. The MR's deploy notes: on a world that
already stores the key, `config set renown.receptionWindowS 86400` (merge-missing never overwrites; no migration
code, P22). Fix any other comment that says five minutes (`grep -rn "receptionWindowS" packages docs`).

**D4 — the window map is pruned in the pass's own tick.** The recurring 60-second callback in
`installRecomputeSchedule` first deletes every `receptionSeen` entry with `now − last ≥ window`, then runs the
pass as today. No new timer. The map then holds at most the pairs of the last game day.

**D5 — the window survives a restart.** `RenownStandings.warm()` calls `logic.warmReceptionWindow()` after
`RenownStanding.warm()` and **before** `installReceptionTap()`. It reads
`RenownEvent.find({kind: 'reception', at: {$gt: now − window}})`, skips rows whose `signal.seeded` is true, and sets
`seen["subject|source"]` to the newest `at`. One read per boot, unindexed by choice: the first pass after a start
already reads every event, and an index on `{kind, at}` would add bytes to every row this build is removing. Without
this, the acceptance criterion *"at most once per game day"* is false across every restart.

**D6 — the group scope comes from memory, both sides, both kinds.** `resolveScope` resolves the two live bodies
(`StuffApi.findById`) and unions:
- *managed groups:* for each side that `MixinApi.isContacts`, every `residentGroups()` entry whose `memberIds`
  includes one of the **other** side's keys: its `getIdentityPath()`, and its `playerId` when
  `PlayerApi.isAvatarStuff`. These are the two id kinds `refreshGroups` itself queries by.
- *parties:* for each side that `MixinApi.isPartyMember`, `PartyApi.activePartyOf(side)`; if the other side is a
  party member and `party.isMember(other.partyMemberId())`, add `` `party:${party.getTemplatePath()}` ``.
- a channel act's own group ref, as today.

No database read. Known limits, recorded rather than patched: two NPCs share no managed group in memory (neither
holds resident groups); a dormant party neither member has active is not seen. Nothing reads a group scope yet, and
both limits are honest absences, not wrong answers. The keys helper is a module-private function in
`RenownLogic.ts` (one caller; promote at the third consumer, P1).

**D7 — `GroupApi.sharedManagedGroups` is deleted**, with its logic method and its test file. Its only caller was
`resolveScope`. A general door left beside its replacement is two of the thing (P1).

**D8 — group renown is read staged through the existing door.** `RenownApi.renownOf(subject, scope)` already takes
a scope; the drive reads it from a wizard's `eval` after a pass (`RenownApi.recompute()` if `eval` may call it,
else the 60-second pass). No new reader, no new staging tool.

**D9 — recall keeps one row per player per line; the text index goes; a search scans the player's own window.**
*Question:* the leanest shape that keeps owner-only reads, word search, retraction and the window. *Choice:* delete
the `{owner, body:text}` index from `schema/player_frames.yaml`; `recallFrames` becomes one read,
`find({owner}, {sort: {seq: -1}, limit: window + EVICT_SLACK})`, matched in process by `looseMatch` and cut to the
recall limit. *Why:* the index is ~27 % of all growth and ~40 % of the collection; the scan reads at most ~2,064
of the player's own rows (about 0.8 MB) on a command typed rarely, and today's fallback already reads 5,000.
Owner-only, retraction, backfill, the trim and the purge are untouched because the row is untouched. *Bytes for a
heard line:* ~690 B before (327 row + ~117 other indexes + ~250 text) → ~444 B after (−36 %). *Rejected, with
numbers:* a shared line plus a per-listener reference row costs ~200–250 B a listener, needs a second write per
drain and a way to delete a line nobody references any more, and buys 3–5 points; one stored line listing its
listeners is the shape that pays (~113 B a listener); the owner held it (G1) and it lives in the slate. *What
changes for a player:* the match rule, as ruled (G2).

**D10 — the trim counts frames.** `sinceEvict` adds the owner's row count in the drain, not 1, so the store runs to
`window + 64` frames plus one drain, as record-layer.md and the schema doc already say. The docs stay; the code is
what was wrong. No trim fires in a bench (a bot holds ~1,400 frames).

**D11 — the before number is a committed baseline, recorded once at W0.** W0's commit is master's server code plus
the fixed bench. Running the drive file there with `AW_RECORD=1` runs the lounge bench (10 players, 10 minutes,
this worktree's own wire world, the database fresh) and writes `audience-writes.baseline.json`: the `BenchRecord`,
the commit, a hash of `venues.json`, and `collectionStats` for `player_frames` and `renown_events`. Drive step 1
checks that file (same shape, same fixture hash, a commit that is an ancestor of HEAD) and prints it; step 7 runs
the same bench on HEAD and compares. This is the only moment the worktree holds master's server code, and it is
the `db-performance` precedent. **W0 also prints the two ceilings** from the baseline:
`(find groups + save renown_events) ÷ round trips` and `(renown_events + the text index) ÷ growth`. If the first is
under 0.62, say so in the plan's drive record at once: the round-trip criterion would be out of reach too.

**D12 — the bench's routes.** `venues.json`: the lounge's act `teleport` → `tpa`. A way step may be an object
`{"try": [commands…], "until": "<text>", "max": n}`: each round types the first command in `try` that is not
refused, and the step is done when the answer's text contains `until`; `max` rounds without it throws
`BenchVenueError` as a refused step does. The bar's way becomes
`[{"try": ["go north", "go west", "go east", "go northwest", "go northeast"], "until": "Dave's Bar", "max": 3}]`,
which reaches the bar from the host and from all five kinds of copy (Grounding § 6). A plain string step is
unchanged. If `go`'s answer does not carry the arrival's name, the round follows with a `look` and reads that.
`crowd.ts` l. 1052's verb filter gains nothing (`go` is already excluded). The market's way is not touched (the
terminal's burst capacity is a non-goal).

**D13 — the MR's deploy notes**, since no code may do these (P22): on live, `config set renown.receptionWindowS
86400` (D3); on live, drop the index `owner_1_body_text` from `player_frames` (nothing drops an undeclared index; until then live saves
nothing from D9). Nothing else: no collection is cleared.

**D14 — `ops/bench/budget` is not set by this build.** The after-run is the budget's own shape and would be the
natural budget, but which report is the budget is the operator's commit to make. The build says so in the MR.

**Decided by the build** (recorded for review):
- **B1 — drive steps 2–6 talk in the testbed's works room, not the lounge**, and step 7 runs SECOND (right after
  step 1), on the fresh world: the bench leaves ten bots' bodies in the lounge host, so later arrivals would be
  seated in copies and not hear each other; and the after-bench must meet the world in the baseline's state. (Dave's
  Bar was the first choice; `lint:wire-content` refuses a drive naming a real place — the scaffold is the testbed.)
  The bench itself still reaches the lounge through `venues.json`, which is what it measures.
- **B2 — step 4's absentee is a fresh player W**, since C heard A in step 2; the requirement's "C, who wasn't there"
  is the same check by a different name.
- **B3 — `storedRows(collection, filter)`** joins `collectionStats` in the wire harness: a read-only staged read of
  renown rows by scope (no player surface shows them, D8). Tooling, not substrate.
- **B5 — the /finalize audit's fixes** (2026-12-12): recall matches the flattened text the player read, not the stored
  markup (supersedes G2's *"markup words included"*: `recall quot` matched every quoted line); a database gone
  between admission and the write un-admits the batch, and only an unwritten batch is un-admitted; either side's
  active party counts; step 7 also asserts no per-row `save renown_events`; step 6b has a positive control (a fresh
  listener counts).
- **B4 — the bodies sign out across step 2's day jump** (an offline body is frozen; a listener asleep after a day
  awake would not hear).

## Host placement

Nothing is placed on a base class, and no host gains a field or a mixin.

| new or changed | host | what it claims about the host's other composers |
|---|---|---|
| `warmReceptionWindow`, the open-batch map, the prune | `RenownLogic` (a logic singleton; one instance) | nothing: no composers |
| reading `residentGroups()` | `ContactsMixin`, already on `Avatar` only | nothing new. A body without it (every NPC) is skipped by the caller's own `isContacts` narrowing, which is the sanctioned local narrowing, not a guard re-narrowing a host |
| reading the active party | `PartyMemberMixin`, already on `Avatar` and `Mercenary` | nothing new |

No P2 flag: there is no new member whose honest answer is "no" on most hosts. P13's third test (what a person has,
an NPC has too): reception and group scope are computed for any two bodies; an NPC's missing managed groups is
D6's recorded limit, not a player-only host.

## Convention conformance

Checked against the tree at plan time.

- `props:` / `cast:`, Locations, the namespace axes, pack roots: no content row is added or moved. The one content
  change is a value in the platform pack's settings file.
- Module scope declares: the new batch map and constant are declarations; the warm runs from `RenownStandings`'
  `onCreate`, a lifecycle.
- Import boundary: nothing outside `api/**` and `platform/idea/api/**` gains an outside import. No new module
  category, no exported helper; the new functions are module-private in an existing logic file.
- Verbs on objects: no `XApi.verb(host)` added; one retired.
- No bare timers: D4 rides the existing `ScheduleApi.recurring` handle.
- **P3** refuse/skip/throw: D2 (a failed reception write un-admits and is logged); the bench step throws at `max`.
- **P4** no duck typing: `MixinApi.isContacts` / `isPartyMember` / `PlayerApi.isAvatarStuff`; no `?.()`.
- **P5** the controller is dumb: no controller changes.
- **P6** persistence per content: no new persisted field. `renown_events` and `player_frames` are both `reset:
  wipe`; neither mirrors a kept collection. The setting lives in `app_settings` (kept), hence D3's deploy step.
- **P7** load on use: nothing searched. D5 is a warm in an existing boot singleton, argued there.
- **P17** events: no new event or broadcast. `CommReceivedEvent` stays, receive-gated to `RenownLogic`.
- **P18, P20** not applicable: no line is deleted for equaling a default, no value moves off a row.
- **P19** copied shapes: the baseline file copies `db-performance`'s, for its reason (a before number that only
  one commit can produce). The frame drain's timer is *not* copied for receptions (C5).
- **P21** a cluster on one class: `RenownLogic` gains three small pieces of the reception tap it already owns.
- **P22** no legacy shim: none; stale stored state is handled by D13's deploy steps.
- **P23** not applicable: no carve-out or inherited rule.
- **P24** the narrowest write: the one changed write is an insert of the same rows, batched; no new door, no new
  caller, no record whose host is not loaded.
- **P25, P26, P27** not applicable: no code table of created things, no file moves, no outside input.
- **Lint gates this build must pass** (`pnpm -C packages/server lint:family` runs all): in particular
  `lint:schema` (the index list and `gen:schema`), `lint:silent-catch` and `lint:floating-promises` (the batch's
  catches and the fire-and-forget tap), `lint:module-scope`, `lint:imports`, `lint:object-verbs`,
  `lint:lib-statics`, `lint:thin-forwarder`, `lint:unconsumed-seams`, `lint:person-keys`, `lint:record-reads`,
  `lint:drive-scripts`, `lint:wire-content`, `lint:test-seams`, `lint:test-bootstrap`, `lint:eval-surface`. No
  ceiling should need to rise; if one does, do the caller audit, do not raise it.

## Waves

Each ends at a commit, staged by name, pushed.

### W0 — the bench reaches its venues, and the before number is recorded ✅

> **Done** (`6eb1167d86`, `e21bef449f`, baseline `f09cc271dc` recorded on `e21bef449f`). `venues.json`: the lounge's
> `teleport` → `tpa`; the bar's way is a `{try, until, max}` step. `collectionStats` added; the baseline also
> records the box's load and the other worlds listening (orchestrator's ask, so the after-bench runs in a like slot).
> ⚠ Two runs were lost: the first was stopped by me (I had started editing server source while the world was still
> lazily loading modules: a baseline must be master's code, so the tree was set aside as a patch and the run
> restarted clean); the second hit the 15-min cold-boot budget on a box at load 13 (`WIRE_BOOT_TIMEOUT=1800000`
> fixed it). **The ceilings (D11):** round trips 51.3 % removable, growth 41.0 % — the round-trip one is **under 0.62**:
> see the drive record.

*Implements* D11, D12. *Files:* `packages/wire/fixtures/venues.json`, `packages/wire/src/harness/crowd.ts`
(`VenueRoute.way` type, the way loop), `packages/wire/src/harness/world.ts` (`collectionStats`),
`packages/wire/src/harness/index.ts`, new `packages/wire/tests/audience-writes.dirty.wire.test.ts` (the recording
step and step 1 only), new `packages/wire/tests/audience-writes.baseline.json`.
*Steps:* make the changes; `pnpm -C packages/server reset:db`; run the file with `AW_RECORD=1`; read the act table
(every lounge act but a copy's `tpa` should be `ok`; note any refusal); print the two ceilings; commit the baseline.
*Acceptance:* the baseline exists with its commit and fixture hash; `say`, `look`, `inventory` and `tpa` each have
`ok > 0`; the ceilings are written into this plan's drive record. No server file is touched in this wave.
*Commit:* `test(audience-writes): W0 — the bench's routes and the before number`.

### W1 — a reception is written once per utterance, and counts once per game day ✅

> **Done with W2** in `12f8287fc4` (one file carries both). `EventApi.emit` queues ONE microtask per emit and runs
> the listener synchronously in it, and a Scene delivers in a synchronous loop — so every listener of a delivery is
> admitted before any continuation (verified, as the wave asked). Decided: a scope failure is logged (`console.error`)
> and that pair alone un-admitted, the rest of the batch still writes; the closing continuation writes even when its
> own listener failed (else the batch would be lost). `GroupApi.sharedManagedGroups`' swallowing `catch` went with
> it: `lint:silent-catch` re-pinned 996 → 995. The unit clock is driven through the real-ms provider (game time
> derives at the clock's rate), so boundary tests stay clear of the exact window edge.

*Implements* D1–D5. *Files:* `mud/platform/idea/api/RenownLogic.ts`,
`mud/platform/idea/standings/RenownStandings.ts`, `mud/lib/events/CommReceivedEvent.ts` and
`mud/lib/message/Sensor.ts` (comments only: the "later debounce" is here), `mud/lib/standing/RenownEvent.ts`
(comment), `packages/content/platform/content/settings/social/renown.yaml`, `mud/lib/config/AppSettings.ts` (the
key's comment, if it states the value), tests in `mud/platform/idea/api/__tests__/RenownLogic*.test.ts`.
*Verify first:* that `EventApi.fire` calls its listeners synchronously (`mud/api/event.ts`, `emit`), and that
`renown_events` has no around-save hook (`saveMany` would throw `BatchOnHookedCollectionError`).
*Tests:* five lines to two listeners write two rows in one `saveMany`; a sixth after `window` game seconds writes
two more; a throwing scope resolution un-admits that pair only; a throwing write un-admits the batch; the prune
removes exactly the expired keys; the warm rebuilds the window from stored rows and ignores seeded ones; a seeded
subject still reaches its band; `RenownApi.append` of one row still writes and marks dirty.
*Acceptance:* those tests; `pnpm test:near`; drive step 2 written and green.
*Commit:* `perf(renown): W1 — a reception once per utterance, once per listener per game day`.

### W2 — the group scope, from memory ✅

> **Done** (`12f8287fc4`). Used `Party.partyRef()` (exists) rather than building the ref (P12). The keys helper is
> `memberKeys` (module-private); `getIdentityPath()` can be null, so it is filtered. The scope-failure test moved
> here from W1: in W1 the old group lookup's own `catch` swallowed the failure it needed.

*Implements* D6–D8. *Files:* `mud/platform/idea/api/RenownLogic.ts` (`resolveScope`), `mud/api/group.ts`,
`mud/platform/idea/api/GroupLogic.ts`, delete `mud/api/__tests__/group.shared-managed-groups.test.ts`,
`mud/platform/idea/api/__tests__/RenownLogic.test.ts` (drop the spy at ~l. 180; add cases).
*Tests:* two avatars in one managed group listed by `playerId`, and by identity path: the row's `groups` holds the
`managed:` ref; two party members: the `party:` ref; no shared group: `[]`; an NPC listener in a player's group: the
ref, read from the player's side; a reaction takes the same path; no `find groups` is issued (assert on the
persistence fake's op log).
*Acceptance:* those tests; `grep -rn sharedManagedGroups packages docs` returns only history; drive step 3 green.
*Commit:* `fix(renown): W2 — the group scope reads memory and matches the right ids`.

### W3 — recall, leaner ✅

> **Done**. `recallFrames` reads `{owner}` sorted `seq` desc, limit `window + EVICT_SLACK`, matched by `looseMatch`;
> the trim counts frames. Tests: G2's four transcript lines, owner-only, one read with no `$text`, the wiki still
> tries `$text`, 64 frames in one drain trim / 63 do not. `gen:schema` had nothing to write (indexes are read from
> the docs at boot).

*Implements* D9, D10. *Files:* `schema/player_frames.yaml` (the index and its `why`; the `{owner, seq}` entry's
`why` now names the search), then `pnpm gen:schema`; `mud/platform/idea/api/RecordLogic.ts` (`recallFrames`, the
`looseMatch` comment, `sinceEvict`); `mud/api/__tests__/record.store.test.ts`,
`mud/platform/idea/cmd/shell/__tests__/RecallController.test.ts`,
`backend/__tests__/PersistenceManager.schema.test.ts`.
*Tests:* a word finds the owner's line and not another owner's; every-word and substring behavior stated as
assertions (G2: `lant` finds *lantern*; two words need both; `lanterns` does not find *lantern*); the scan stops at the window; the trim fires at 64 frames, not 64 drains; no
`$text` query is issued for the frames scope; the wiki and forum scopes still issue theirs.
*Acceptance:* those tests; `lint:schema`; drive steps 4 and 5 green; `collectionStats('player_frames')` on a
fresh database lists no text index.
*Commit:* `perf(record): W3 — recall scans the owner's window; the text index is gone`.

### W4 — the drive, the walk, the docs

*Files:* the drive file completed (steps 2–7); `e2e/tests/audience-writes-walk.spec.ts`; `docs/subsystems/renown.md`
(§ `reception`: per utterance, the day, the restart warm, the group scope's two sources and two limits; delete
`sharedManagedGroups` at ~l. 222 and "a debounce … is a future" at ~l. 175 and ~l. 271),
`docs/subsystems/record-layer.md` (the search, the index list, the configuration table unchanged),
`docs/subsystems/grouping.md` (a sentence: renown reads resident groups), `docs/subsystems/party.md` (a sentence:
the `party:` scope). CLAUDE.md's map lines are left to the sweep.
*Acceptance:* the blocking drive green on a fresh database, each checkpoint made to fail once (B2); the walk run
once; `lint:family`; `test:near`; the drive record appended below; the MR open with D13's notes, D14's line, the
three lounge findings.
*Commit:* `docs(audience-writes): W4 — the drive record and the subsystem docs`.

## Reachability wiring

No capability is added, so four links are empty by construction, and one is where this build could ship dead:

- **verb · affordance · arg gate:** none (the command sheet is empty).
- **data:** the window setting. ⚠ Merge-missing means the new value never reaches a world that stores the old one:
  fails closed and silent. Covered three ways: the code default (D3), the deploy step (D13), and drive step 2,
  which fails on a 300-second window (its sixth line would count before the clock jump).
- **load:** the restart warm (D5) is called from `RenownStandings.warm`, which the platform pack's `boot:` manifest
  already creates; unit-tested and proved by drive step 6b. The group scope needs `refreshGroups` to have run for
  at least one side: `Avatar.enter` does it; drive step 3 uses bodies that entered normally.

## Acceptance-criteria coverage

| criterion | waves | proved by |
|---|---|---|
| round trips per player-second ≥ 60 % lower and growth per player-hour ≥ 40 % lower, same shape, same world | W0 (before), W1 + W2 (round trips), W1 + W3 (growth) | drive 1, 7. Predicted: about −70 % and about −46 % |
| each listener at most once per game day | W1 | unit; drive 2, 6b |
| a reception between people in a shared party or guild counts in that group's scope | W2 | unit; drive 3 |
| a player recalls exactly what they heard, matching every searched word as a substring, and nothing a moderator removed | W3 | unit; drive 4, 5 |
| renown and recall read back the same after a restart | W1 (D5), W3 | drive 6 |

Nothing else is unmapped.

## Test & gate strategy

- **Unit tests** carry the arithmetic: the window, the batch's counting, un-admission, the prune, the warm, the
  scope's id kinds, the matcher, the trim. Every file imports `test-bootstrap`.
- **Only the drive can prove:** that a real crowd's receipts batch as designed over the real socket, the two
  ratios, retraction reaching every listener, and a restart.
- **The blocking drive** — `packages/wire/tests/audience-writes.dirty.wire.test.ts`, on this worktree's own world,
  the database fresh. Dirty because it jumps the clock, restarts the world and fills it with a crowd.

| step | pace | how it is staged | checks |
|---|---|---|---|
| 1 the before number | `instant` in the drive (the `short` bench ran once, at W0) | the committed baseline | shape, fixture hash, ancestor commit; prints ops a player-second and KB a player-hour |
| 2 once per day | `short` | three players in one place; `advanceWorldClock(86_400)` | A's `eventsFor` (A's own `eval`) holds 2 receptions after five lines, their `source`s B's and C's identity paths; 4 after the jump and a sixth line. Fail once: set the window to 1 |
| 3 group renown | `short` | `party` verbs for A and B; then `group` verbs for a managed group; a pass (`RenownApi.recompute()` by `eval`, else wait out the 60 s) | `renownOf(A, "party:<path>") > 0`; the same for the `managed:` ref; D with no shared group has no group-scoped standing. Fail once: restore the `stuffId` call |
| 4 recall | `instant`, player | wait one flush (the search does not read the pending buffer) | B's `recall` shows A's line by part of a word and by two of its words together; a word plus one the line lacks shows nothing; C's shows nothing |
| 5 retraction | `instant` | a moderator's `mod delete` of A's line, staged as `moderation-go-live.dirty.wire.test.ts` stages its seat | neither B nor a third listener recalls the word; the line reads as removed in each one's backfill |
| 6 restart | `instant` + the restart | `restartWorld()` | B's `recall` and A's `standing` read as before; **6b:** A speaks again inside the same game day and A's receptions do not grow |
| 7 the after number | `short` (about 11 minutes) | the same bench call as W0's, on HEAD | round trips a player-second ≥ 60 % under the baseline; growth a player-hour ≥ 40 % under it (G1); prints both and the by-collection table |

  No `span` step, so no staged twin is owed and no tool is missing: the clock jump, the restart, `eval` reads, the
  founder stager and the bench call all exist.
- **Soak drive:** none (requirements).
- **The walk** (B3), once at code-complete: `e2e/tests/audience-writes-walk.spec.ts` — a player says a line, sees
  it, `recall`s it by a word, reads `standing`, reloads, and the scrollback is there. It proves the client still
  renders what the store returns; there is no new screen.
- **Also run once at code-complete:** `data-capacity.dirty.wire.test.ts` (the bench's other consumer) and
  `db-performance.wire.test.ts` steps 2a/2b.
- **Gates:** `pnpm test:near`, the touched tests, `lint:family` at every wave. `pnpm test` runs only at the moments
  the build skill names (today: once, at `/finalize`), never between waves and never in the background.

## Risks & opens

- **Growth has about six points of margin** (−46 % predicted against −40 %), and the prediction is a model. If
  step 7 reads under 40 %, record the by-collection table and the index sizes and report it; do not reach for the
  held design.
- **`tpa`'s own cost.** If the board read is database-heavy the round-trip ceiling falls; W0 prints it (D11).
- **Bots in a copy.** A fresh database and ten bots should fit the host. If the act table shows `tpa` refusals,
  some landed in a copy; the comparison is still same-shape, but say so in the record.
- **A listener counted before the batch closes.** If `EventApi.fire` is not synchronous the batch could close
  early and write more than once per delivery: still correct, less batched. W1 verifies first.
- **Ad-hoc party scopes.** A `party:<uuid path>` scope leaves standing rows in the `renown` cache after the party
  ends. Bounded by parties formed; `renown` is `reset: wipe` and rebuildable. Left.
- **The nightly wipe and the window.** The wipe clears `renown_events` but not `receptionSeen` or renown's warmed
  standings (an existing gap; it rewarms banking and groups only). With a day-long window a wiped world would not
  count repeat pairs for up to a game day. The wipe is not armed on live and arming it is a non-goal; recorded for
  whoever arms it (data-and-backups-slate).
- **The index on live.** Until D13's drop is done, live saves nothing from W3. It is one command, and it is the
  operator's.
- **Scan cost.** A `recall` reads up to ~0.8 MB of the player's own rows. If the walk or the drive shows it slow
  on the hosted database, say so; do not bring the index back.
- **Master moving.** `build/floor` touches recall's forum corpus (`recallForums`), not `recallFrames`; read what a
  master merge brings to `RecordLogic.ts`, `RenownLogic.ts`, `crowd.ts` and `venues.json` before re-driving.
- **Stop and ask rather than guess:** any need for a new Api static, a new exported helper, a lint ceiling rise, or
  a change to what a frame stores for a player.

## Deferred seams

- **One stored line listing its listeners** → db-performance-slate § 8, a held design (owner, G1), with its
  engineering constraints.
- **What scrollback keeps** (the command echo, the lounge's repeated *"Not kept…"* line): product; § 8's last
  bullet.
- **A reader for group renown** (a party's or a guild's standings): not in this build; attach point
  `RenownApi.renownOf(subject, scope)`.
- **NPC-to-NPC managed groups in the scope:** attach point D6's keys helper; wants resident groups on a body that
  never enters a session.
- **The lounge's three findings** → the lounge's slate (bar-cast-slate or go-live-slate, whichever the sweep
  picks), carried on the MR.
- **The TPA's burst capacity, the 8.4 s stall, Flex, the wipe:** the requirements' non-goals, unchanged.

## Critical files

Read first, in this order:

1. `docs/requirements/audience-writes-requirements.md`; this plan's top section.
2. `packages/server/src/mud/platform/idea/api/RenownLogic.ts` (whole file).
3. `packages/server/src/mud/platform/idea/standings/RenownStandings.ts`.
4. `packages/server/src/mud/lib/social/Contacts.ts` (~l. 340–400), `mud/api/party.ts`, `mud/lib/party/PartyMember.ts`.
5. `packages/server/src/mud/platform/idea/api/RecordLogic.ts`, `mud/api/record.ts`, `schema/player_frames.yaml`.
6. `packages/server/src/mud/lib/message/Scene.ts` (~l. 280–305), `mud/lib/message/Sensor.ts` (~l. 40–75).
7. `packages/wire/src/harness/crowd.ts` (~l. 505–860), `packages/wire/fixtures/venues.json`,
   `packages/wire/tests/data-capacity.dirty.wire.test.ts`, `packages/wire/tests/db-performance.wire.test.ts`
   (how a baseline is recorded and compared).
8. `docs/subsystems/renown.md` § `reception`, `docs/subsystems/record-layer.md`,
   `docs/slates/tech-debt/db-performance-slate.md` § 8.
9. `packages/server/src/backend/PersistenceManager.ts` (`saveMany` ~l. 820, `writePolicy` ~l. 1275,
   `createIndexes` ~l. 1804).

**Master merges:**
- `242089360f..95f9dfdaa5` (2026-12-12 09:58): brings `saxonberg-lounge`'s `business.yaml` (each bar seat names its
  station, #280) and docs · drive/walk: untouched — the bench measures the lounge host and steps 2–6 stand in the
  testbed; the baseline stays valid (same shape, the bar is not on its route) · suite: at `/finalize` · cost: 0.

## Time to merge (updated 2026-12-12 01:10)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| `test:near` (running) | — | 15–25 min | this build's runs: 20 min quiet, timed out at 28 min at load 110 |
| drive (steps 1, 7, 2–6) + B2 checks | the orchestrator's drive slot (after build-1, build-3) | 1 h 15 | W0: cold boot 13 min + bench 13 min; steps 2–6 ~25 min incl. a restart (unmeasured) |
| `lint:family` | code-complete | 10 min | usual |
| `data-capacity.dirty` + `db-performance` 2a/2b | code-complete | 45 min | data-capacity step 1 is the same bench |
| walk | drive green | 20 min | no basis |
→ ≈ 3 h to MR-ready after the drive slot opens · risks: the owner's ruling on the round-trip target (step 7);
the queue for the box (one heavy job box-wide overnight).

## Drive record

**Step 1 — the before number** (`AW_RECORD=1` on `e21bef449f`, master's server code; fresh database; 2026-12-11
23:45, box load 2.9 → 13.3, one other world listening):

| | value |
|---|---|
| players × seconds | 10 × 668 |
| round trips | 6,715 → **1.005 a player-second** |
| growth | 6,440,467 B → **3,390 KB a player-hour** |
| `find groups` + `save renown_events` | 1,729 + 1,719 = **51.3 % of round trips** |
| `renown_events` + the frames' text index | **41.0 % of growth** (text index alone 1.83 MB of 6.44 MB) |
| acts | look 203 · say 191 · tpa 189 · inventory 186, all ok, no refusals |

⚠ **The round-trip target is out of reach on this shape** (D11's ceiling check: 0.513 < 0.62). On the 30-player live
bench the audience-sized pair was 74 % of round trips, because each line had ~29 listeners; on this 10-player bench a
line has ~9, so the pair is 51 %, and even removing it entirely lands at about −51 %, under the −60 % goal. Growth's
ceiling (41 %) clears its −40 % target only if W1 + W3 remove nearly all of what they target. **RULED (owner,
2026-12-12): *"yes, check the cause instead."*** Step 7 asserts no `find groups` and at most one renown write per
line said; the round-trip ratio is printed, not gated; growth keeps ≥ 40 %. The requirements doc carries it.

**Step 7 — the after number** (run 2, `b22c7a3202`, fresh database, 2026-12-12; the step's last change since is
a skip switch for re-runs):

| | before | after | change |
|---|---|---|---|
| round trips a player-second | 1.005 | 0.482 | **−52.1 %** |
| growth a player-hour | 3,390 KB | 1,777 KB | **−47.6 %** (target −40 %) |
| `find groups` | 1,729 | 10 (one per sign-in) | per line: none |
| renown writes | 1,719 `save` | 10 `saveMany` | lines said: 191 → 190 |
| frames' text index | 1.83 MB | absent | |

Run 1 (`b2aad3b9a2`) read −52.2 % / −42.8 %; growth varies a few points run to run.

**What driving found** (each a check, not the feature):
- run 1 — the 10 `find groups` are `Contacts.refreshGroups` at sign-in (step 7 now allows one per arrival); a
  brand-new account's second line is refused by automod's first-hour flood limit (players are now a day old); a
  `recall`'s own echo and answer are stored frames, so a later recall finds them (steps 4–6 look for the line).
- run 2 — the same, one level deeper: B's earlier `recall quartz` answer quotes A's line and is B's own frame, so it
  survives A's line being removed. Steps 4 and 5 now check for the line and use listeners who never searched.
  ⚠ **Pre-existing, outside scope:** a removed line stays quoted inside any `recall` answer (or other output) that
  already echoed it into that player's own record. Owner-only, so nobody else reads it; deferred as #302.
- run 3 (`0268b3ebf7`, bench skipped — `AW_SKIP_BENCH`) — steps 1–5 green; step 6b also counted the testbed's NPC
  smith, last counted at game second 2,818, before step 2's day jump: correctly counted again at 95,335. The check
  now looks at the players under test (B, C, and the fresh D).
