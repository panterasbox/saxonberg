# The record layer

**What the server remembers for you, and how you get it back.**

Three faces of one subsystem, all behind `RecordApi` (`api/record.ts`)
with its logic singleton at `/platform/idea/api/record`:

- **The frame store** — a per-player rolling window of the frames you
  were actually delivered.
- **`recall`** — one verb over several corpora: your frames, the wiki,
  the forums.
- **The reset policy** — what survives the night, and the job that
  enforces it.

They are one subsystem rather than three because they answer one
question in three tenses: what was I told, can I find it again, and how
long does it last.

## The frame store

### ⭐⭐ One producer, at the delivery seam

The write lives in `Avatar.handleMessage` — **above** the multiplex,
**below** `filterMessage`. That is the only point in the system reached
exactly once per *delivery to a player*:

| Tap point | What goes wrong |
|---|---|
| the socket write | records twice for someone on two devices |
| the scene composer | records frames the recipient's sensorium dropped |
| `Avatar.handleMessage` | ✅ once per delivery, per player |

⚠ It is also reached while the avatar is **linkdead** (the forwarding
loop is a no-op then), which is correct: a frame delivered while you
were disconnected is still a frame you were told, and it is waiting when
you come back.

⚠ **Guests are skipped.** A guest body is reaped when its connection
drops and can never reconnect, so its rows would never be read — and
because every guest is a NEW owner key, the per-owner window that bounds
everyone else would never bound them. That is an unbounded set of small
leaks rather than a bounded one.

⭐ **A frame tagged `record:never` is delivered and never stored** (the
MCP build, D10). `RecordLogic` skips it beside the guest skip, so it is
never in `recall`, a scrollback reload or another device's backfill. One
producer uses it: the line of `token issue` that shows an access token's
secret, which is shown once and kept nowhere
([access-tokens.md](./access-tokens.md)). The tag is in `MessageApi`'s
tag table (`MessageApi.Tags.Record.Never`). Rodney's `rodney token` line
does not carry it yet (its `tell` takes no tags; a deferred seam).

### ⚠⚠ The write is off the render hot path

`RecordApi.record` is **synchronous, allocation-cheap and does no I/O**:
it stamps a sequence number and pushes onto an in-memory buffer. A
recurring drain (`record.frames.flushMs`, default 1s) does the Mongo
work: the whole buffer as ONE `PersistApi.saveMany` (db-performance W2 —
it was one `save` per row, 12.7 round trips per command in the thirty-
player drive, the single largest cost a player's act made). A failed batch
is logged once with its row count.

The cost, stated rather than hidden: **up to one flush interval is lost
if the process dies.** That is the correct trade for scrollback — the
alternative is an awaited write inside every message fan-out, and this
is the highest-volume write in the system. `AppBootstrap.shutdown`
drains the buffer, so a clean stop loses nothing.

### The sequence number

`seq` is monotonic **per owner** and derived from the wall clock
(`max(now, last + 1)`), so a fresh process starts above anything a
previous one wrote without reading the store first.

⚠ Ordering is **never** by `at`. A scene fans several frames in the same
millisecond and a timestamp sort would shuffle them.

### The window

Retention is a **frame count**, oldest evicted first —
`record.frames.window`, default 2000.

⚠ Deliberately **not** the mailbox model the attestation slate specifies
for clips. The two are different problems: a *clip* is evidence in a
dispute that can take weeks, so it never expires and you delete to make
room; a *frame* is your scrollback, whose value decays fast and whose
volume does not. Giving frames the mailbox model would grow without
bound for every player forever, to serve a case attestation covers
better.

⚠⚠ **The frame store is not a back door to clips or attestation**, and
must not become one. Those stay deferred: a clip is evidence in a
dispute, with a retention model, a chain of custody and a deletion
story this collection deliberately does not have. Anything that needs
those wants the attestation substrate, not a longer window here.

⭐ Eviction is **lazy** and reads its cut point from the store. Trimming
on every flush would cost two indexed operations per active player per
second to delete, on average, one row; letting the store run to
`window + 64` frames and trimming in one range delete costs the same two
operations per 64 frames. (The counter counts **frames**, not drains —
until audience-writes it added one per drain, so a player who received a
frame a second ran 64 seconds' worth of drains, not 64 frames, past the
window.) The store's contract is *bounded*, not
*exact*. The cut point is read (`sort seq desc, skip window, limit 1`)
rather than computed, because `seq` is a clock value and `high - window`
would be arithmetic on milliseconds.

### ⚠⚠ Owner-only, structurally

**No read on `RecordApi` takes an owner.** Every read derives its
subject from the acting context, so "read someone else's record" is not
a call that can be written rather than one that is refused at runtime. A
wizard is not an exception because there is nothing to except.

Stating it matters because the frames are not all self-addressed — a
room frame you received names other people, so the store contains
third-party content by construction. The gate is on the **store**, not
on each frame's content, and that is the only tractable place for it.

The one exception is `RecordApi.backfill(owner)`, and it is mechanical
rather than a relaxation: `PlayerMixin.enter` runs outside any command frame,
so there is no acting context to derive from — and only framework files
(`mud/api/**`, `mud/lib/security/**`, `backend/**`) may open one. The
frame is opened inside the Api tier and `recent()` stays the single
owner-derived read.

### ⚠ The client buffer becomes a cache

`ConnectionEstablishedPayload.frameBackfill` carries the window on the
welcome payload. Before it, the client buffer was **the only copy**:
clearing site data destroyed your scrollback and a second device started
empty.

This **changes the meaning of an existing behaviour** rather than adding
one — the same category as Build C's reconnect fix. `clearFrames` on
disconnect is deliberately left in place until the backfill has been
driven live. On a fresh entry the buffer seeds from the backfill; on a
reconnect it keeps what it has and appends only what is missing (deduped
by frame `id`), because frames delivered while linkdead are the whole
reason a reconnect needs the store.

### The row

| Field | |
|---|---|
| `owner` | the player's `playerId` — a durable key, not a `stuffId` |
| `id` | the frame's own id |
| `topic` / `body` / `tags` | verbatim; the client re-renders the MML unchanged |
| `at` | `meta.timestamp` |
| `seq` | the per-owner order key |

⚠ `meta.frameId` and `payload` are **absent by design**. `frameId` is
stamped per-Interactive, so storing one would make the record a
statement about a socket rather than about the player; `payload` is
per-topic structured data whose consumers re-resolve on connect anyway,
and carrying it would make the highest-volume write unbounded in row
size.

⭐ **Because `tags` is the one free-form field the row keeps, a frame
that must be findable after a reconnect says so in a tag.** Every chat
channel frame carries `channel:<name>` beside its `meta.channelId` and
`payload.channelName` (client-surface D6) — `ChannelCatalogue`'s post
for a catalogue channel, `ChatController`'s fan-out for an ad-hoc one.
The record keeps the tag verbatim, so a backfilled line, which arrives
with no payload, still filters into its channel's terminal card: the
client's `framesFor` reads the tag first and the live payload's
`channelName` second. No schema change — `player_frames.yaml` is
untouched.

Indexes: `{owner: 1, seq: -1}` serves the backfill read, the `recall`
search **and** the eviction delete. ⭐ There is **no text index** on this
collection (audience-writes D9, 2026-12): the old `{owner: 1, body:
'text'}` was about 40 % of the collection's bytes and every heard line
paid for it. ⚠ Nothing drops an index the schema stops declaring, so a
world built before that keeps `owner_1_body_text` until it is dropped by
hand (a deploy step, not code).

## ⭐ The session's log

`log` is a third read of the same store (`RecordApi.sessionLog`): the acting
player's frames tagged `log:line` since they signed in, the newest 500. What
`MudlogApi` says carries the tag, printed or not
([messaging.md § MudlogApi](./messaging.md)), and so does the sentence of a
command that broke. `RecordApi.saveSessionLog` writes the copy `log save` keeps, a
`log` document under `~/logs/`.

- **Where the session began** is a sequence number per player, in memory, on
  `RecordRegistry` (never the logic, which a hot reload builds again):
  `PlayerMixin.enter` says it at every entry and only the first counts; signing out
  drops it, and so does the last body of theirs going without one (dead in the drop
  window, or its account closed). So a dropped connection, a circle and a death are one session (their
  bodies are one owner), and a restart begins another.
- **The read is bounded by the session**: `{owner, seq >= start}` on the shipped
  index, newest first, stopping at 500. Rows a drain has not written yet are taken
  from memory first, so a line said a moment ago is there.
- **It shares the window.** A long busy session can push its first log lines out
  with the rest of the scrollback (owner, 2026-12-29).
- **A guest has no log**: their frames are not kept. `log` says so (`log-guest`), and a
  broken command's reference does not point them at it.
- What went wrong under a broken command's reference is asked of the diagnostics
  as it reads, by `errors`' own rule, and is on no stored frame
  ([diagnostics.md](./diagnostics.md)).
- Through an access token it is read as `recall`'s frames are.

`recall` searches these lines with the rest, those that did not print included.

## Retraction — the one write across owners

`RecordApi.retract(key, body)` (gated `FromModule` to `ModerationLogic`; a Twitch
retraction reaches it through `ModerationApi.retractRelayed`) replaces the body of every stored frame a moderation
`mod delete` — or a Twitch delete or clear — retracted, with *removed by a
moderator*. `key` is `{commandId?, relayIds?}`: **every frame the command
composed** is replaced, the speaker's own echo included. It rewrites the
pending buffer, then finds rows by the partial indexes on `commandId` and
`relayId` and writes them back keyed `{owner, seq}`. ⚠ The owner-only
invariant is about **reads**; this is a write across owners and the schema
doc says so. It returns `{count, owners}` — no frame — and the owner set
goes only to the moderation record, which tells exactly those holders'
screens (a `mod delete`). `StoredFrameRecord` carries `commandId?` and `relayId?`, and the
backfill carries both, so a reconnect matches a later retraction and the
client's `appendMissing` takes the record's body for a line whose stored body
differs. See [moderation.md](./moderation.md).

### Amendment — an edit or a pin (forums D18)

`RecordApi.amend({commandId}, span)` (gated to `ChannelCatalogue`) replaces
the first `<msg>` region of every stored copy of a line, and of the rows in
the buffer, with `span` — a chat edit's new words with *(edited)*, or the pin
mark. Each copy keeps its own prefix. It returns `{count, amended: {owner,
body}[]}` so the catalogue tells exactly those holders' screens. A copy with
no `<msg>` (retracted) is left alone. `retract` admits the catalogue too —
`chat delete`, the author's own retraction.

## `recall`

**One verb, a scope argument, three corpora.** Scope is a named argument
rather than a verb per corpus, so a fourth corpus is an entry rather
than a verb.

⚠ `search` is taken — it is the in-world perception verb (looking around
a room with your own eyes). The two are not variations on each other.

⚠⚠ **`recall` must not drift toward a client-side filter box.** A box
that filtered the local buffer would look identical, work on one device,
and quietly break the axiom that the client owns zero command semantics.
Every invocation is a real command on the wire.

### The search

No external service, no embedding model, no ranking design — the
requirement is *find the thing you half-remember* and the corpora are
small.

⭐ **The match rule is every word, as a substring, case-insensitive**
(owner, 2026-12-11): `recall lant` finds *lantern*, `recall wren lantern`
needs both words, and `recall lanterns` does not find *lantern*. The
match is over the text the player read (the flattened body), not its
markup — an entity like `&quot;` is a quote mark, not a word.

- **Your frames:** one read of your own window, newest first (`{owner}`
  sorted `seq` desc, limit `window + 64` — the most the store ever holds
  for you), matched in process. No text index. A frame is searchable once
  it is flushed (within a second); the pending buffer is not read.
- **The wiki and the forums** keep their text indexes: each runs `$text`
  first (stemmed and language-aware, so it misses `recall thermo`) and
  falls back to the every-word substring match, asked of the store, when it
  returns nothing. ⭐ The fallback answers **at most 50** (owner,
  2026-12-24), newest first, a page of 50 at a time: a struck page, a post on
  a subject you may not read and what lies outside a token's extent are
  dropped BEFORE the cap is counted, so they never hide one you may have. The
  forums are read by the subjects you may read; the wiki by its live pages.
  ⚠ Part of a word has no index, so a search that finds nothing still makes the
  database read every one of those pages; nothing of it comes back to the server.

⚠ Excerpts are **quoted, not re-rendered**. `Mml.flatten` strips the
stored body to plain text before it is escaped into the readout; pasting
a stored body's live markup into a fresh frame would let it act in a
context that never composed it.

⚠ A soft-deleted wiki page does not resolve. A search that surfaced one
would be a back door around the delete.

### ⚠⚠ One text index per collection

Mongo allows exactly one, and `createIndex` on a second *shape* throws
rather than merging. `PersistenceManager.ensureIndex` (was
`ensureTextIndex`, generalized by privacy-holes) drops a
differently-shaped one and rebuilds — safe because a text index is a pure
derived structure over data that is still there. It also replaces a
same-key non-text index whose options conflict (the ballots' partial
unique indexes), and rethrows when nothing of the planned shape exists.

⭐ Found by driving. A dev database carrying an older `{body:'text'}`
rejected the compound `{owner:1, body:'text'}`, the server booted
anyway, and `recall` fell back to its bounded scan **forever**. Worse:
one failing `createIndex` aborted every index declared after it, so the
wiki index, the forum index and every sandbox partial index went with
it. The search indexes (the wiki's and the forums' since audience-writes)
and the sandbox partials now sit in their own `try`, and the outer catch
says what a failure costs.

## The nightly reset

⚠⚠ **Destructive by design, and there is no reflog.**

### The survivors list

Decided by the user, 2026-08-14: the reset removes all **player state**
except `documents` rows with `kind: 'release'` — the press releases the
front door's press room displays. Accounts included.

That list is sharp *because* it is short: `RELEASE_DOCUMENT_KIND`
already exists as a discriminator, so the survivor predicate is one
equality rather than a policy table.

### ⚠ Seeded world content is not player state

The seeder and the content-pack installer are **insert-only and run at
boot**. The job does not restart the process, so anything they populate
is `keep`: wiping it would empty the world until somebody rebooted, and
*a wipe that empties the world is a wipe that broke the game.* This is
the one place "wipe everything", read literally, is wrong.

⚠ The knowing cost: CMS-authored templates live in `domain` beside the
seeds and therefore survive too. No discriminator separates them
(`sourcePack` marks pack rows, not authored ones), and an empty world
every morning is worse. Recorded so it is a decision rather than a
surprise.

`app_settings` is kept for a sharper reason still: the job reads its own
arming **and** its own reset policy from there, so wiping it would
disarm the job and silently retract the front door's notice on the first
run. `world_state` is kept because a calendar that restarts at zero
every morning makes every in-world date a lie.

### The table is total

`lib/persistence/ResetPolicy.ts` is a `Record<Collections,
ResetDisposition>`, so **a new collection cannot ship without a
decision** — the same trick `COLLECTION_POLICIES` uses, failing closed
at build time rather than at an audit. Every survivor states its reason,
and the suite asserts that it does.

⚠ Since the schema-docs build, `ResetPolicy.ts` is **generated**: each
collection's disposition and its `because` are authored in
`packages/server/src/schema/<collection>.yaml` under `reset:`, and
`pnpm gen:schema` emits the table. Edit the YAML, never the `.ts`. The
totality argument is unchanged — the generator is total over the same
directory the vocabulary itself comes from.

### The three safeguards

- **Dry-run is the default**, and it counts on the *same predicate* the
  enforce path deletes on. Counting a different query is how a dry run
  reassures you about a wipe that then takes something else.
- **A loud log**, per collection, on every run.
- **A test that asserts both directions**: the survivor survives AND a
  representative row from every wiped collection does not. A wipe that
  quietly takes one category too many and one that quietly leaves one
  behind are indistinguishable from working.

### Arming

| Setting | |
|---|---|
| `world.reset.mode` | absent → nothing installed; `dry-run` → logs; `enforce` → deletes |
| `world.reset.intervalMs` | cadence, default 24h |
| `world.resetPolicy` | the PROSE the front door prints |

⚠⚠ `RecordApi.boot` **refuses to arm enforcing while `world.resetPolicy`
is unset.** A server that wipes without printing the notice is a server
whose front page lies about what happens to your work.

### ⚠⚠ The front door's persistence copy

The sign-in panel used to read *"Your character, your record, and
everything you build persist to an account."* Under a nightly total wipe
that is the same class of defect as *"Sign in to save"* — copy the
player **acts on**, believing their work is banked. It was replaced in
the commit that shipped the job, not after it, and a test asserts the
old sentence is **absent** (asserting the new one is present would pass
just as happily with both there).

### Founder access is part of the job

Two traps, both recorded before they were hit:

1. **The wipe takes `groups` and `parcels`.** `groups` carries the three
   axis groups (`wizards`, `archwizards`, `streamers`), minted in code by
   `AccessRegistry.onCreate` — boot-only — and every holder group a
   pack declared; `parcels` carries every title. With no state default
   (content-packs wave 3) a world with no titles refuses every `can`
   until restart, the founder included. The job re-seeds the axis groups
   (`AccessApi.reseedSystemGroups`, dropping the cached refs first — they
   point at rows the wipe just deleted) and then runs
   **`PackApi.reprovision()`** — every applied pack's `requires` again:
   groups re-minted empty, titles re-granted, from the install record's
   own `requires` snapshot ([content-packs.md](./content-packs.md)).

   ⚠ **What is held in memory goes with the rows it mirrors**, before the
   titles are granted again: the balances (`BankingApi.rewarm`), the
   titles and leases (`ParcelApi.rebuildCoverageIndex`), who owns which
   movable (`ChattelApi.rebuildIndex`), and the tracked relations' unloaded
   members (`TrackedApi.recordsTaken`). A mirror the wipe does not tell
   answers with last night's world until a restart.

2. **`WIZARD_PLAYER_IDS` names CHARACTERS**, and the wipe takes the
   characters — so a grant keyed on `playerId` is void by the next
   morning, and the env seed is boot-only on top of that.

   ⭐⭐ **The answer is not a second credential — it is the office.**
   Whoever holds the Prime Minister's seat is a wizard and an
   archwizard, derived on every check (`AccessRegistry.holdsPrimeMinister`).
   The world ships with **no wizards at all**; there is exactly one
   credential anywhere in the system — the founder's provider id, read
   by `OfficeRegistry` — and all it does is make the founder the DEFAULT
   HOLDER until somebody is seated explicitly. A reset cannot sever
   that, because it was never a stored grant.

   ⚠ An earlier pass added `WIZARD_EMAILS` / `ARCHWIZARD_EMAILS`,
   granting group membership by account email at `PlayerMixin.enter`. It is
   **removed**: it was a second credential surface beside the founder
   id, and a stored grant survives the handoff that was supposed to end
   it — hand the office on and the old holder silently keeps code trust.
   *Check offices, never the founder.*

## Configuration

| Key | Default | |
|---|---|---|
| `record.frames.window` | 2000 | frames kept per player |
| `record.frames.flushMs` | 1000 | drain cadence |
| `record.recall.limit` | 20 | hits per scope |
| `world.reset.mode` | absent | `dry-run` \| `enforce` |
| `world.reset.intervalMs` | 86400000 | |
| `world.resetPolicy` | absent | the front door's words |


## Cross-references

- [persistence.md](./persistence.md) — the collection vocabulary
- [messaging.md](./messaging.md) — where a frame comes from
- [client-shell.md](./client-shell.md) — the buffer that is now a cache
- [social-graph.md](./social-graph.md) — `notify level log`, what prints
- [press.md](./press.md) — `RELEASE_DOCUMENT_KIND`, the one survivor
- [connection.md](./connection.md) — the welcome payload

## ⭐ `recall --scope` is wired to the wiki card

The wiki card's search box sends `recall --scope wiki <terms>` — a real
command, previewed exactly as sent, with the results landing in the
transcript like every other answer.

⚠ It shipped hatched, reading *there is no search port yet*, citing an
audit that was already stale: `recall --scope wiki` had merged **before**
the wave that wrote the hatch. The hatch was written from a table rather
than from the tree, which is the failure mode a stale hatch always is —
it tells a reader the surface does not exist when it does. A test now
greps the client SOURCE for the retired string.

## History

- **The forums build (2026-12, `5d2cfc333f..a16104467e`)** — `amend` (a
  chat edit or a pin replaces the `<msg>` span in every copy, each reader's
  prefix kept); `retract` admits `ChannelCatalogue` for `chat delete`.
  The envelope both ride is still named `line-retracted` though it now
  means *this line's body changed* — a C6 item for the api-normalization
  pass.
- **Client surface (2026-10-31)** — channel frames gained the
  `channel:<name>` tag the record keeps, so terminal cards filtered to a
  channel include backfilled lines. See
  [card-surface.md § Terminal cards](./card-surface.md).
