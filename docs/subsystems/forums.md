# Forums

> ⭐ **On the one subscription wire (navigation-server, 2026-11).** This
> registry is the forum source (`/platform/idea/registry/ForumSubscriptionRegistry`) behind [subscription.md](./subscription.md): `subscribe` /
> `unsubscribe`, answered by `subscription-result` (rev 0) / `-delta` (rev + 1) /
> `-error`. Its own message types are retired; the registry keeps what a
> subscription MEANS (its index, its diff) and the protocol keeps the id
> table, `rev` and the emits.


Forums are durable, addressable, multi-author boards riding the aether
implant — the persistent twin of [chat](./chat.md). Where a chat channel
is an ephemeral 200-frame ring, a forum board, every entry, and the vote
tally **persist** as Documents in their own collections; the board *is*
the archive. One board primitive (`Subject → Board → Thread → Post`)
carries a per-board **organizer** axis: `organizer: 'open'` (the
Reddit shape — cycle 1) and `organizer: 'ordered'` (the **argument-map**
— a typed claim-graph read by a neutral structural lens, no ranking;
cycle 2). Both organizers persist into the same collections; the axis is
a field, never a schema migration.

The governing thesis: **open forums and ordered deliberation are two
organizers over one board primitive, not two subsystems.** What separates them is how sibling entries are ordered and
how votes are read — not the bones (persistence, audience, access,
threading, command surface). This doc is the source of truth for the
area (both organizers); read it before editing. The argument organizer
has its own section below ([The argument organizer](#the-argument-organizer-cycle-2));
the cooperative slate's *Deliberation* section is its governance framing.

> **Why diegetic, and why ours.** A forum is *agents communicating*, so it
> rides the aether implant like every comms surface (the wiki, by contrast,
> is out-of-fiction reference — [wiki.md](./wiki.md)). And it is never an
> external front-end: canonical is ours; an off-platform service is a
> parallel channel the game is blind to, which breaks bus primacy — every
> post flows through the command bus so NPCs and systems can react.
> Reddit fails both tests the Twitch relay passed: no diegetic fit, no
> adjacent use-case pull (graduated from the delivery slate, 2026-09).

## The Subject layer — subjects at paths (the floor build, 2026-12)

⭐ *A subject is a place to talk, kept at a path like any paper; whoever
holds the path keeps the subject; posts are its record.*

A subject is a **document of kind `subject`** in the document tree
([document-store.md](./document-store.md)), at a path under its holder's
extent — never a fourth tree, and never its own collection. Its identity is
its PATH. Everything a subject used to carry on three records
(`forum_subjects`, `forum_boards`, `channels`, all dropped) is one document:

| on the document | means |
|---|---|
| the path | identity, and how every command names it |
| the path's title holder | who keeps it — the pen ([access.md](./access.md)) |
| the path's readers | who reads it, posts on it, hears its chat (`title readers`) |
| `title` | what it is called (a made subject: its last word) |
| `description` | optional prose |
| `surfaces` | what is lit: `open-forum`, `ordered-forum`, `open-chat` (with `anonymity`), `ordered-chat` |
| `children: holder` | only the holder opens children under it; absent, anyone who can read it |
| `closed: { continuesAt? }` | read-only, pointing where it continues (the merge, for now) |
| `wipedWithAccounts` | the nightly reset takes it with the accounts (a bill's subject) |

Declared at `documents/kinds/subject.kind.yaml` (`titled`, `keyworded`, `tree: {
parent: folder }`, `catalogued` per path by `SubjectCatalogue`). Read into
the value class `lib/forum/Subject.ts` — what the subject IS, no store.

**Where subjects live** (G1–G2): the floor `/compact/legislature/floor`,
each law's subject under it (`…/floor/standing-act`), a bill's subject
under the law it amends or the floor (`…/standing-act/bill-12`,
`…/floor/bill-13` — made at filing by `FloorLogic`, the ordered forum lit,
dying with the bill at the nightly reset), the Capital House's room
`/compact/legislature/capital` (public; its pen the Speaker's — see
[floor.md](./floor.md)), Help `/world/saxonberg/post/channels/help` (the Post's — standing W4), a subject you make `/home/<you>/<name>` (a
bare name) or any path you hold the pen at, a committee's channel
`/compact/committees/<name>`, a party's chat `/home/<leader>/party` (read
by the party, closed at disband, left where it was made — N4).

### The rules, each asked in `SubjectLogic`

- **Making one is the pen.** `subject make <name | path>` is a plain
  `DocumentApi.save` in the maker's frame — the store's title gate *is*
  "anyone with the pen there". A home is private by default, everything
  else public until its holder says otherwise; the reply says which and
  names `title readers`. A leaf that is a `subject`/`forum`/`chat`
  subcommand word is refused (`RESERVED_NAMES` on the catalogue).
- **Naming one** (G3): a word starting `/` is a path; else its last word,
  when that names exactly one subject the actor may read (the kind's card,
  `keys.word`, filtered by `mayRead`). Two is `subject-ambiguous`, none
  `subject-not-found`. Every `subject`, `forum` and `chat` command names a
  subject this way (`SubjectApi.resolve`). ⭐ **Or a trailing part of its
  path** (bodies D154, the owner's G-B8): a word with a `/` in it —
  `moderators/bill-3` — is found by its last segment and named among the
  readable by `GrammarApi.pathAmong` (whole segments: `erators/bill-3`
  names nothing); a single word resolves exactly as before. ⭐ **Every
  printed hint is the shortest unambiguous suffix for its reader**
  (`SubjectApi.nameFor` → `GrammarApi.shortestSuffix`, D155): worded in the
  reader's own frame at the time, never kept for another reader.
- **Lighting a surface** (`forum on`, `chat on`, `chat anonymity`) needs
  the pen at the subject's path — the controllers' old `ownsSubject` check
  is gone (P5).
- **Posting** needs the subject's readers (`mayRead`) and refuses a closed
  subject with its pointer (`subject-is-closed`).
- **A fork is a child path** (D23). `forum promote <board> <thread> <name>`
  makes `<subject>/<name>` and stamps the thread's root `promotedTo`. Who
  may: the parent's `children` — absent, anyone who can read it; `holder`,
  only whoever holds the pen there (`subject children`, the holder's act).
  A reader without the pen forks through the subject logic's own write;
  the child is kept by whoever holds that path.
- **Closing** (`subject close`) is the holder's: posts and new children
  are refused, reads go on, and the pointer is shown.
- **A subject made by code** — a party's chat, a committee's channel, a
  bill's subject — goes through `SubjectApi.makeFor(path, data, readers?)`,
  gated to `FloorLogic`, `PartyLogic` and `CompactLogic`. It writes through
  `DocumentApi.saveSubjectFor` (the subject logic's own door: no
  titleholder is acting) and sets the readers through
  `AccessApi.setReadersFor` (gated to `SubjectLogic`, the path it has just
  written). `closeFor` closes one.

⚠ **A subject is a catalogued kind**, so the store serves its document to
anyone who names the exact path (`cat`), as every catalogued kind — its
title and surfaces are not secret; its posts and its chat are its readers'.

### The four surfaces — one axis, twice

⭐⭐ **ORDERED vs OPEN is a single question asked of both halves.**
*Ordered* means a procedure governs what may be said and when: a typed
claim-graph that matures to a vote, or rules of order with a recognized
speaker. *Open* means no procedure — say what you like, and others rank
it. A subject lights any subset of four, at most one of each:

| Surface | What it is | Status |
|---|---|---|
| `open-forum` | a board, `organizer: 'open'` | shipped |
| `ordered-forum` | a board, `organizer: 'ordered'` | shipped |
| `open-chat` | a chat, `anonymity: permitted \| forbidden` | shipped |
| `ordered-chat` | rules of order | reserved (parked) |

The verb flag is `--ordered` on both (`forum on <subject> --ordered`,
`chat on <subject> --ordered`). A **board** is not a record: it is a
subject's forum surface, `{ subject, organizer }` (`BoardView`), and a board
named in a command is its subject's open forum when lit, else its ordered
one.

### SubjectCatalogue — per path, on use

`platform/idea/catalogue/SubjectCatalogue.ts` is a `DocumentCatalogue`: a
subject is read per path when something names it and forgotten on a write
(the store's funnel tells it). It holds no roster and warms nothing at boot
(no boot entry). It also keeps the follow / mute policy and the reserved
words.

### Subscription storage — `SubjectSubscriberMixin`

Per-subject subscription state lives on the person via
`SubjectSubscriberMixin` (`lib/forum/SubjectSubscriber.ts`), a typed keyed
store `_subjectSubscriptions: Record<path, SubjectSubscription>`:

```ts
interface SubjectSubscription {
  followed: boolean;               // one toggle tunes all the subject's surfaces
  mutedSurfaces: SubjectSurface[]; // per-surface mute overlay
}
```

Keyed by PATH since the floor build; no shim reads an old id key (the
Avatar snapshot is wiped nightly).

⭐ **Read marks** ride the same mixin (forums build, D11, P2-a):
`_readMarks: Record<place, time>` — `thread:<id>` and `chat:<path>` —
written by `ForumSubscriptionRegistry` only (`markRead`/`readMarksOf`,
gated to it; 2 000 kept, oldest dropped). A thread scope marks at open,
on each delta delivered while not paused, at pause and at close; a
`channel` scope the same for `chat:<path>`. A board row's `newCount` is
present only once you have opened the thread (a thread never opened says
its comment count alone); a subject record carries `chatReadAt`. Marks
ride the avatar's ordinary save — a crash loses those since the last one.

⭐ **Following is a choice** (owner, after W7): `followed` is `true` ·
`false` · absent (never chosen). `forum follow|unfollow <board>`
(*"You follow tavern-talk."* / *"You stop following tavern-talk."*) and
`chat leave` write the one bit. **Home** in Post mode = `true`; Chat's
channel list = not `false` (heard by default until left, so a newcomer
finds Help). ⚠ A muted channel stores `followed: true` (the record is one
shape), so muting a channel whose subject also has a board puts the board
on Home — noted, not changed.

The mixin also carries the person's **inbox** and **drafts** faces
(`inbox()`, `readInbox`, `tellArrival`, `draftAt`, `keepDraft`) — one
mixin for *what this person follows, has read, is told and is writing*
(owner, P2-a). See [social-graph.md § The inbox](./social-graph.md) and
the drafts below.

## ⭐⭐ The forums build — rich posts and the Reddit basics (2026-12)

**Posts stamp at write and render per reader at read.** `ForumsLogic`'s
four write sites (thread, reply, claim, edit) call `WikiApi.stamp({
policy: 'rich' })`; the entry keeps **`source`** (the markdown as typed —
what the edit box opens on, what history shows) and **`body`** (the
stamped MML — the trust boundary). Every read — the board and thread
scopes, the argument lens, `forum read` — passes `body` through
`WikiApi.renderStamped` for the viewer (embeds, the spoiler gate). The
pipeline is [wiki.md § Two more entries](./wiki.md); `rich`, references,
mentions and the `{{kind:target}}` embeds are described there once.
`entry-edited` carries `priorBody` **and** `priorSource`.

**Entry fields added** (all on `forum_entries`, wiped nightly; stored only
when set):

| field | on | meaning |
|---|---|---|
| `source` | every entry | the markdown as typed |
| `thread` | every entry (`{ thread: 1 }` index) | the root's `_id` (its own on a root) — `readThread` reads by it |
| `short` | every entry (indexed) | the shortest END of its id, 4+ characters, no entry carried at the write (owner: *"Short from the random end"*) |
| `flair` | roots of open boards | one of the board's `flairs`, checked at post |
| `pinnedAt` | roots | pinned first on its board |
| `retractedAt` | any | retracted by its author |
| `removed` `{ reason, at }` | any | removed by the holder or a moderation seat |
| `reactions` | any open-board entry | the full emote per reaction: reactor identity path, catalog word, target if aimed, glyph (G3) |

**Entry ids.** A command takes the short code (`#6b29…` as printed), the
full id, or the start of one code; an exact code first, then the codes it
starts (≤ 25 read); two candidates ask *"Which 6b29? #6b29a1
(tavern-talk), #6b29c4 (general). Write #6b29a1 or #6b29c4."*

**The verbs added** (`forum` subcommands — one controller each under
`platform/idea/cmd/social/gathering/forum/`, each IO over a method on the
person forwarding to `ForumsLogic`):

| command | who | what |
|---|---|---|
| `forum post <board> … [--flair <f>]` | anyone who may post | a flair the board lacks refuses, naming the ones it has |
| `forum reply <entry> … [--quote <entry>]` | — | a `<quote>` of the entry **as it stood**, kept across later edits of either |
| `forum retract <entry>` | the author | `body`/`source` emptied, the sealed text kept in an `entry-retracted` event; reads *retracted by its author* |
| `forum history <entry>` | anyone who reads it | the `entry-edited` events oldest first + the current version |
| `forum pin`/`unpin <thread>` | the board's holder | `thread-pinned` |
| `forum lock`/`unlock <thread>` | the holder | `state: 'locked'` + `thread-locked`; ⭐ a lock freezes edits too — `reply`, `attachClaim` and `editBody` refuse *"That thread is locked — no new replies or edits."* (a `Refusal`, no longer a bare `Error`) |
| `forum move <thread> <board>` | the pen at **both** boards | every entry of the thread re-keyed; votes and reactions travel; `thread-moved` on both |
| `forum flairs <board> [add\|remove <f>]` | list: anyone · set: the holder | `subject.flairs` |
| `forum remove <entry> <reason>` | the board's holder, or a moderation seat whose reach covers it (G4) | sealed like a retraction, through `entry-removed`; reads *removed by a moderator — <reason>*. A seat's removal is an `act: delete` row on the moderation record (*"removed a post in <board>"*); a holder's own is not — [moderation.md](./moderation.md) |
| `forum follow`/`unfollow <board>` | anyone | above |
| `react <expression> --post <entry> [--remove]` | anyone who reads it | *"You react ;thank to #6b29."* / *"You take back your ;thank on #6b29."*; refused on an argument board (*"Reactions are not available on an argument board."*); the projection ships counts and whether you are among them, never the ids; not wired to renown |

The replies and refusals are the requirements' G7 lines, word for word
(reason rows under `documents/reasons/`). ⭐ **Every write of an existing
entry runs in the entry's turn** — reactions, saves, `editBody`, the seal
(retract, remove), pin, lock, move, the vote tally and promotion all go
through the entry's own turn (`Document.amend`: read fresh in the turn,
change, save), so a reply count, a reaction or a removal
that landed since is never written back over. An edit of a removed post is
refused (reason row `forum/entry-removed`).

**The projection** (`ForumEntryRecord`) gained `source` (to the author
and the holder only — the edit box), `short`, `flair`, `pinned`,
`locked`, `retracted`, `removed` (the reason), `commentCount`, `newCount`,
`snippet` (the first line of the body as read — tags stripped, never
flattened back to markdown — cut server-side),
`reactions` and `boardName`. `ForumSubjectRecord` gained `followed`,
`held` (`canAtPath` write-document), `flairs` and `chatReadAt`. A board
read sorts pinned first, then the chosen sort. ⭐ A thread root keeps its
own reply count (`Entry.replies`, every depth — bumped in the root's turn
where a reply or an argument entry is written; a retraction leaves it, the
row still stands, and a move changes the board, not the thread), so a
listing reads one number per row; `ForumsApi.freshCounts` reads only the
replies after each read mark (one query, `thread` + `createdAt > mark`).

### ⭐ The `/forum` commons and `~/subjects`

- `/forum` is a pack-shipped `subject` row (the platform's `documents/forum.subject.yaml`)
  with **`children: grant`** and no surface lit, on a `/forum` title claim
  in the platform manifest held by the executive (the Prime Minister's
  office pins and locks in `/forum/general` until moderators are seated —
  G9). `/forum/general` ships with *"Anything goes that the Conduct Code
  allows."*
- `subject make /forum/<name>` — **anyone**: a direct child of a subject
  whose `children` is `grant`, where a parcel row sits exactly at the
  parent path, is `ParcelApi.subdivide`d to the maker, then written with
  `open-forum` and `open-chat` lit and its readers public **in the same
  write**, `wipedWithAccounts: true` — *"You start /forum/tavern-talk. It
  is yours; its forum and chat are open to everyone."* Below a board,
  children are its holder's business.
- ⭐ **P23** — the `/forum` holder cannot re-govern a granted board:
  longest-prefix title gives the child's holder the pen, and readers are
  set at the board's own path, so `/forum`'s readers never inherit into
  one. Asserted at the setter and at the read (the wire's P23 step).
- `subject make ~/subjects/<name>` — `~` expands to the maker's home:
  *"You made the subject ~/subjects/notes. It is private, like your
  home."*
- A board a player starts goes with their account at the nightly wipe;
  `/forum/general` stays.

### Drafts — documents on the account

A composer's text is kept per place as a `draft` document
(`/home/<key>/drafts/<sha256(place)[:24]>`, `wipedWithAccounts`) by the
inbound `draft-write { place, body | null, title?, flair? }` (debounced
2 s on the client, and on blur/unload) and read by `draft-read { place }`
when a composer opens — so a draft comes back on another device. ⭐ Only
the place keys a composer makes are kept or read (`compose:<verb words>`,
`chat:<path>`, `dm:<key>`), and filing a NEW place prunes the home's drafts
to the newest **50** in the home's turn — so a client cannot file unbounded
drafts, and keeping an existing place never lists. Place ≤
200 characters, body ≤ 40 000; an empty body drops it, and a send clears
it **only when the dispatch response is not a refusal**. Guests have no
home: their composer keeps its text in memory. `preview-render` stamps
and renders without storing or notifying (the preview IS the posted
render); `compose-suggest` lists `@` and `[[` candidates from the same
lookups the stamp uses, so the list cannot offer what the server would
refuse. The four requests live in `backend/inbound/compose.ts`.

### Known gaps the build leaves (deferred, by ruling)

- ⭐ **Followers are a record** (the audit fix wave, owner 2026-12-23: *"we
  have connection events exactly to maintain these kinds of records"*): a
  stored follow (`subject`/`forum follow`, `chat join`, a mute that stores
  the bit) files a `follow` kept record under the follower's home, the
  subject's path on its card, kept by the SAME write as the person's stored
  bit (`SubjectLogic.setSubscription`/`follow`/`mute` — the one write
  point; `chat join`/`leave`/`mute` go through it too). ⭐ The record is
  DERIVED from the bit as stored AFTER the write, serialized per home —
  filed when followed (once), struck when not — never from a comparison
  with a bit read before it, so a follow and an unfollow at once cannot
  leave a record that contradicts the stored choice. `SubjectApi.
  followersOf(path)` is one indexed read, so an offline follower of a
  followed thread and an away member `@channel` names file their notice.
  Only the stored choice is a record (Home is what you chose): a channel
  followed by default and never touched is none. ⚠ **What still waits on
  the person handle**
  ([person-targeting-slate § 3](../slates/engine/person-targeting-slate.md)):
  an offline follower of a PRIVATE subject (whether an identity reads a
  private path with no body to ask fails closed), and a mention of an
  offline person opens nothing.
- Search, saved posts, crossposting, modmail, image upload, moderation
  by reach — [forums-full-slate](../slates/platform/forums-full-slate.md).
- Polls anyone may ask under a subject — the votes slate (§ 7).

## The hierarchy — Board → Thread → Post

- **A board** is a subject's forum surface (above).
- **`Entry`** (`lib/forum/Entry.ts`, `forum_entries`) — a node in a
  board's reply tree, keyed `{ subject: <path>, organizer }`. A **Thread**
  is a root Entry (`parent: null`) carrying a `title` + `body`; a **Post**
  is a child Entry. The `relation` edge is **organizer-scoped**: an
  `'open'` board uses only `'reply'` (a Reddit-style nested reply tree); an
  `'ordered'` board uses only the typed claim-graph edges `'supports' |
  'objects-to' | 'responds-to'` (see [The argument
  organizer](#the-argument-organizer-cycle-2)).

Entry also carries `author` (the durable id link — **never** a frozen
name), `promotedTo` (the child subject's path, once forked), `state:
'active' | 'locked'`, `editedAt`, and the denormalized vote aggregate
`up`/`down` (`getScore() = up − down`). An entry's author, or whoever
holds its subject's path, may edit it.

## Source of record — CRUD docs + an append-only event log

Every forum mutation **dual-writes**: it updates the current-state
Document *and* records an event. The CRUD docs stay the **queryable
truth** (not event-sourced); the log is the **durable audit/archive
twin**; the live feed is the in-process `EventApi` bus.

`ForumEvent` (`lib/forum/ForumEvent.ts`, `forum_events`) is the
append-only log — the `ChronicleEntry` precedent: a plain Document, the
row IS the event, **never mutated or deleted in normal operation** (the
tamper-evident substrate the argument organizer needs). Kinds:
`board-created`, `post-created`, `reply-created`, `vote-cast`,
`thread-promoted`, `thread-locked`, and the argument-organizer kinds
`argument-attached` (a typed claim), `entry-edited` (a body edit —
`data.priorBody` + `data.priorSource` carry the lossless trail), and
(the forums build) `thread-pinned`, `thread-moved`, `entry-retracted`,
`entry-removed` (both carrying the sealed text — the append-only log is
where a court reads it) and `entry-reacted`; `mature` (the decoupled
mature→vote handoff). Every row populates **all four**
dependency keys (`subject`/`board`/`thread`/`entry`) so the subscription
dependency index routes correctly even for events that nominally touch
one level (a `vote-cast` carries its entry's board + thread so a
board-list subscription re-resolves).

### Persist-then-fire

The dual-write is the private off-class `recordEvent` helper in
`ForumsLogic`:

1. `await row.save()` — the durable `forum_events` row lands. Silent: no
   change-stream, `Document.save()` fires nothing.
2. `EventApi.fire(new ForumEventFired(payload))` — the transient
   in-process twin. Persists nothing.

The two are **independent siblings** of the mutation — neither causes the
other (the write isn't event-sourced; the event has no tail). The order
is **persist-then-fire** so no listener observes a live event whose
durable row hasn't landed. This mirrors the existing `fireFieldChange →
EventApi.fire` pattern (MQL-sub) and the `recordDeed` silent-
append precedent. `ForumEventFired` is a `BusEvent`-shaped DTO
(`static KIND = 'forum.eventFired'`) carrying the same dependency-key
payload (the `FieldChangedEvent` precedent).

`recordEvent` is off-class because the mutation methods reach it without
an intra-singleton self-call — a self-call would resolve the caller to
the logic module, not the Api, and fail the `FromModule` gate.

## The document-change observer — `ForumSubscriptionRegistry`

Forum live-reads are a **forum-specific document-change observer**
(`obj/ForumSubscriptionRegistry.ts`, singleton `Idea`) — its own thing,
**not** MQL-subscription and **not** a Mongo tail. It listens on the
in-process `EventApi` bus (`EventApi.on(ForumEventFired.KIND)`), routes
through a dependency index, `setImmediate`-batches the dirty
subscriptions, and **re-resolves the subject and `Entry` documents** for
each subscription's scope → diff → delta. ⭐ Every read is the VIEWER's —
a subject's readers are asked for the subscriber (`AccessApi.mayReadAs`,
`SubjectApi.readableFor`, gated to this registry), never for whoever
happens to be acting when the forum moves. ⭐ Which subjects a person may
read is found by WHERE a subject can lie for them (`SubjectCatalogue.BY_HOME`,
sweep-2 K18): on nobody's home ground, in their own home, and in the homes
with a readers setting in them (`AccessApi.homesOpenTo`). Any other
home is its member's alone, so its subjects are never asked about. The tracked
part says only that; the read rule is asked of every candidate, live, so a
group, an office or a setting that changes is right at the next read. The
system, and a seat that may be inspecting a home, are asked about all of them.
It does NOT
read `forum_events` (the durable twin, read only for history/audit).

**Independent of MQL-subscription.** It is *informed by*
`MqlSubscriptionRegistry`'s observer pattern (registry + dirty-batch +
diff) but shares **no code** — MQL-sub observes the Stuff world-tree by
re-resolving a query; this observes Documents by re-reading them.
`MqlSubscriptionRegistry` is **not touched**, so its no-regression
constraint is structurally trivial (two independent observers over
different data; the only overlap is the pattern itself). The persist-
then-fire invariant is what keeps the delta correct — the registry only
ever re-reads *committed* CRUD docs, so a delta can never reflect an
event whose row hasn't landed.

State + flow:

- `registry: Map<Interactive, Map<subscriptionId, ForumSubState>>` —
  subscriptions are **keyed by Interactive** (the delivery target).
  Each `ForumSubState` carries the scope + `lastResult: Map<id,
  ForumEntryRecord>` for diffing.
- Four scope kinds (`ForumSubscriptionScope`): `subjects` (the rail —
  every subject the viewer reads, by path), `index` (the forum landing —
  the boards the viewer reads), `board` (a board's thread-list: `id` the
  subject's path, `organizer` which board), `thread` (a thread's
  post-tree). `byBoard` (by subject path) / `byThread` dependency indexes
  + an `indexSubs` set route fired events to dirty subscriptions.
- A scope is **delivered to the Interactive but projected through the
  holder Avatar** — `viewerOf(interactive)` resolves the holder and
  requires it compose `Sensor`; `projectScope` re-reads the docs and runs
  them through `actor.forumBoards()` / `ForumsApi.readBoard` / `readThread`, which
  apply the viewer's audience filter. Re-resolved live each flush, so a
  subscription always reflects the current perception/access view.
- `normalizeScope` canonicalizes a board scope to its subject's path and
  lit organizer (the GUI may pass a leaf the viewer reads unambiguously),
  so the index keys match the event payloads' `subject`.
- `routeFire` marks all `indexSubs` dirty on any event (the board set is
  small) plus the `byBoard`/`byThread` matches; `markDirty` schedules one
  `setImmediate` drain; `drainDirty` → `reresolveAndEmit` re-projects and
  diffs (`diffRecords` — a generic pure keyed-set diff, NOT MQL's;
  add/replace/remove ops keyed by id), shipping only when changes exist.
- The listener is **refcounted** (`ensureListener` / `releaseListener`):
  the first subscription subscribes to `EventApi`, the last teardown
  unsubscribes.

The wire frames (`@saxonberg/types`):
`subscription-result` (initial snapshot, `records:
ForumEntryRecord[]`), `subscription-delta` (`changes: ForumChange[]`,
the add/replace/remove ops), `subscription-error`. A
`ForumEntryRecord` carries `up`/`down`/`score`/`displayScore` (true score
+ the gated display value), `parent` (for nesting), `authorName`
(resolved on read), `createdAt`, etc.

Authors are resolved id → name in **one batched lookup** per projection
(`resolveAuthorNames`): the live avatar's `getPresentation()` first, else
the durable Avatar template's name. Empty ids (anonymous guests) render a
generic byline. The name is never stored on the entry.

> **`setImmediate`, not `ScheduleApi`.** The registry uses `setImmediate`
> for dirty-batching, matching `MqlSubscriptionRegistry`'s sibling-observer
> pattern. This deliberately follows precedent rather than the
> `ScheduleApi`-over-bare-timers rule — the two observers stay consistent.

## Voting + the anti-snowball gate

Every Entry (thread roots + posts) is votable. A vote is a **toggle
state per `(entry, voter)` ∈ {up, none, down}**, one row per pair in
`forum_votes` (`Vote`, `lib/forum/Vote.ts`), with a unique compound index
on `(entry, voter)` enforcing **one-account-one-vote**. The Entry carries
a **denormalized `up`/`down` aggregate** recomputed from the vote store
on each cast, so the open-board sorts + the live score delta read off the
Entry without scanning votes.

`ForumsLogic.castVote(actor, entry, direction)`:

1. **Own entry is locked** — a voter `=== entry.author` is refused; the
   author's auto-upvote row is fixed.
2. Toggle the `forum_votes` row: same direction → delete (→ none);
   different → flip; absent → insert.
3. Recompute `entry.up`/`entry.down` from the store, `save()`.
4. `recordEvent({ kind: 'vote-cast', ... data: { value, up, down } })` —
   the live delta half.

**Auto-upvote own** — a fresh thread/post is created `up = 1` and
`seedAuthorVote` writes the author's locked `up` row (Reddit-style).

**Anti-snowball is display-only.** `displayScoreFor(entry)` returns the
true net score once the entry has accumulated **K votes OR aged T
minutes** (`forums.antiSnowball.minVotes` / `.minMinutes` via `AppApi`
cached reads, defaults 5 / 30), else `null` — the client renders a
placeholder (`···` / `[···]` on the CLI). **The server ALWAYS ranks on
true scores** (`sortEntries` reads `getScore()`); the gate never touches
ordering.

Sorts (`sortEntries`, applied at both the board thread-list and the
comment-sibling levels): `new` (newest first), `top` (net desc), `hot`
(`sign(net)·log10(max(|net|,1)) + ageSeconds/45000`, constants deferred
tuning), `controversial` (high volume × balanced up/down). Votes are
**discovery-only** — never wired to standing/money; flat
one-account-one-vote; trust-weighting deferred.

## The argument organizer (cycle 2)

The **argument-map** is the `organizer: 'ordered'` reading of the same
`Board`/`Entry` store — the polity's load-bearing **deliberation
surface**, where a proposal is reasoned through before a vote. It is
**not new storage**: a typed claim-graph interpretation + verb mode + a
computed read projection over the documents the open organizer
uses. The governing principle (from the cooperative slate): **load-bearing
deliberation must be organized by the argument's structure, not by any
user-signal ranking** — in a gamified polity any outcome-affecting ranking
decays to popularity/exploit, so the only ungameable organizer is the
logic of the argument itself. Nothing is ranked here.

### The typed claim-graph

An argument board's tree is rooted at a `parent: null` **spine** (the
proposal, as prose — `forum post <board> <thesis>`). Every other `Entry`
is a typed claim carried by its `relation` edge — the node's *role* is
**derived from the edge**, there is no separate node-type field:

- `'supports'` — a pro (argues *for* its parent),
- `'objects-to'` — a con (argues *against* its parent),
- `'responds-to'` — the **neutral** edge: a question / clarification that
  takes no side.

Recursion is the point — a claim whose parent is itself a claim is a
*rebuttal* (a pro/con of an argument). Depth carries nuance; the graph
stays a **strict tree** in v1 (`Entry.parent` is a single ref — the DAG
case, a canonical claim reused under many parents, is the deferred
claim-dedup problem). The vocabulary is **organizer-scoped** and enforced
at contribution time by the off-class `legalRelationsFor(organizer)`:
`reply()` rejects on an argument board, `attachClaim()` rejects on a
open board. Claims are **reputation-blind** — never vote-seeded;
`up`/`down` are never read under this organizer (no `castVote` —
`ForumsLogic.castVote` and the `forum vote` verb both refuse).

### Store / lens split — the neutral default lens

How the graph is *stored* must not bake in how it's *read*. The store is
the dumb relation tree (the chronicle / belief-store idiom); the reading
is a **computed lens** (`ForumsLogic.readArgumentLens` /
`readArgumentThread` → `ArgumentLensNode[]`). The one shared read surface
is the **neutral default lens**: spine first, then each node's children
**grouped by valence** (Supporting → Objections → Questions),
chronological within a group — **never by score**, computed from pure
relations with no display-order or score field welded onto the `Entry`.
Because the only shared surface is structural, there is no shared target
to game (per-viewer lenses would be safe; v1 ships only the default lens
+ the highlight below).

**Open objection — the one dual-use metric.** A node is an *open
objection* when it is an `objects-to` with **no answering child** — a
literal hole in the argument, computed by `buildArgumentLens`. It is both
the best reading-triage cue and the convergence signal; it is unfarmable
(the only way to clear it is to *answer* it, which improves the map).
Answering = attaching any child; the flag clears live (the registry
re-resolves and `recordsEqual` fires a `replace`).

**Delegated attention — the circle highlight.** A per-viewer,
**non-reordering** overlay: a node is flagged `inCircle` when its author
is in the viewer's `contacts` circle (resolved read-only via `GroupApi`,
batched once per projection in `ForumSubscriptionRegistry.resolveCircle`).
You delegate *attention, not votes* — a captured trust-set can only
mis-route what you read, never what binds, and every node stays fully
present. Two viewers see different highlights over the **identical**
structural projection.

### Live reads — the organizer-aware projection

Argument boards ride the **same** `ForumSubscriptionRegistry` — the
single organizer-aware branch is in `projectScope`: when the resolved
board's `getOrganizer() === 'ordered'` it routes through
`readArgumentLens`/`readArgumentThread` and `projectArgumentNodes`
instead of the open board's `readBoard`/`readThread`. The scope kinds, the
dependency index, the dirty-batch, and `diffRecords` are reused verbatim;
`MqlSubscriptionRegistry` is untouched. `projectArgumentNodes` zeroes
`up`/`down`/`score` and nulls `displayScore` (reputation-blind) and
stamps the argument-only `ForumEntryRecord` fields (`organizer`,
`relation`, `openObjection`, `inCircle`, `editedAt`) — all optional, so a
open projection is byte-identical when they're absent. `recordsEqual`
compares them so the open-objection badge, the edited marker, and the
highlight update live.

### Editing — edit-in-place with a lossless trail

Claims refine in place: `ForumsLogic.editBody` (the author, or whoever
holds the subject's path) re-MMLs the body and stamps `editedAt`, **and** records an
`'entry-edited'` event whose `data.priorBody` captures the prior text —
the read stays clean (one current claim) while the append-only log keeps
the lossless history (the grounded source the deferred dedup/summarization
LLM layer reads; the log is never compacted). The rendered claim carries
an **"edited" marker**; history surfaces through the deferred diff-lens,
not inlined. Body-only — re-parent / merge / split / delete are deferred
with claim dedup. **No edit notifications** (there is no notification
inbox yet and `follow` is passive); edits surface via the live delta + the
marker.

### The mature → vote seam

`forum mature <board>` (the subject's holder only, ordered boards only) calls
`ForumsLogic.matureArgument`, which records a `'mature'` event carrying
the board/subject keys (and the spine as `thread`/`entry`) and **binds
nothing** — the decoupled handoff the deferred vote / measure / docket
layer will consume. v1 emits the event into no consumer.

### The verbs + the client mode

Contribution reuses `reply` as a verb *mode*: `forum reply <node>
--pro|--con|--rebut` → `supports`/`objects-to`/`responds-to`
(`ForumReplyController` maps the flags via its `valence()`, requiring exactly one
on an argument board and rejecting them on a popularity board); `forum
edit <node>`; `forum mature <board>`. The React client renders an
**organizer-gated argument mode** in `ForumView` (additive — the
popularity thread-list/post-tree path is untouched): a prominent spine,
the recursive valence-grouped tree (`ArgumentNode`) with +/−/? markers,
the open-objection badge, the circle highlight, the edited marker, a
three-way contribution affordance, and the owner "Mature" action. No vote
controls, no scores, no popularity sorts. Every affordance builds a real
`forum …` command string through the shared command-click/preview path;
contributions render live via the subscription. The board index badges
argument forums (`⚖ argument forum`).

### Deferred (the scale problems)

The v1 slice is the small-and-safe claim-tree. The *scale* work is
deferred (see the [argument-map slate](../slates/society/argument-map-slate.md)):
**claim dedup / canonicalization** (assisted curation — the make-or-break
problem, and the DAG case), **integrity-grade map-summarization**
(grounded, drillable), **automated convergence-detection** (+ the
anti-railroad floor), **proposal version-control** + map re-anchoring (and
response version-anchoring with it), node refactoring, the **vote
consumer** of the `mature` event, edit **notifications** + an inbox, and
the rich plural-lens **explorer** (guided tours, question-lenses, diffs,
spatial renders).

## The aether capability — a born-with `ForumsApp`

Forums ride the existing aether implant as a **app**, exactly
like DMs — **no separate physical implant**.
`ForumsApp` (`platform/idea/ForumsApp.ts`, row `/platform/idea/app/forums`)
is `ForumsMixin(App)` — an app installed on the person.
`ForumsMixin` (`lib/forum/Forums.ts`) is the capability gate + verb
contributor + operator resolver: it confers read + post, contributes
`commandContributions.self = ['social/forum.yaml']`, resolves its
operator via `getHost()`, and gates on `MixinApi.isAether(operator)`
(throwing `InactiveCapabilityError`) — the `CommsMixin.tell` pattern,
including the one documented `AetherHosted` cast naming the orthogonal
co-composition.

It is **born-with**: `Avatar.installDefaultLoadout` clones a
`ForumsApp` and `hostApp`s it onto the Avatar's aether, alongside
the comms + travel-credential updates. The `forum` verbs surface on the
host's recency stack via the hosted-app self-seeding
(`CommandApi.collectHostedAppDefs` + `applyHostedAppDelta`); the
controller reaches the holder's update via the `commandSource` that
afforded the verb, else the MQL `reachable` pool filtered on
`MixinApi.isForums` (the `DmController` fallback).

## The command body side-channel

The GUI builds **real command strings** (verb + selectors) — every action
stays scriptable / aliasable / replayable. Input that can't sit on a
command line (a multi-line post **body**) rides an **optional structured
payload alongside the string** (HTTP method+path vs body): the existing
`{ type: 'command', payload: { text, fields? } }` inbound
(`backend/inbound/command.ts` reads `fields` into
`ExecuteCommandOpts.bodyFields`).

`text` is **always present and parsed normally**. After the parser binds
the model, `CommandGiver.executeCommand` calls
`CommandLogic.overlayBodyFields(model, fields, command)` (before
`resolveModel`), then runs the **identical** resolve → validate →
controller → envelope chain. The structural narrowness: `overlayBodyFields`
overlays `fields` **only onto the command's `payload:`-block fields or a
designated body arg** — a greedy `string` positional. Options (flags) and
object/MQL selectors are **unreachable by design**, so the side-channel
can never fill a selector or toggle a flag. A value that fails coercion is
left unset → downstream validation rejects it.

There is **no string-less dispatch path** exposed to clients
(`assembleFromStructured`'s string-less mode stays an internal helper).
Reuses the existing `payload:` block + `struct` type (the `write.yaml`
precedent) — **no command-spec schema change**.

### Three routes to one MML body

A post body is **MML**, **stamped at write** through the wiki's one
pipeline under the `rich` tag policy (`WikiApi.stamp(source, { policy:
'rich' })`) — the article dialect: headings, nested lists and pipe
tables, the same markup a wiki article gets, because a post is long-form
authored prose composed through the same prompt.

> ⚠ `rich`, not the wiki's `all`. A post admits **presentation only** as
> literal tags — no `<link>` or `<mention>` (the client turns those into
> clickables that ISSUE COMMANDS) and none of the identity tags the
> composer emits on the server's authority. See [wiki.md](./wiki.md) §
> the tag policy.

An entry keeps **both** `body` (the stamped MML — the trust boundary) and
`source` (the markdown as typed — what `forum edit` opens its compose box
on). `source` reaches only the author and the board's holder: the live
projection ships it to them alone, and `forum edit` refuses anyone else
before the box opens. `entry-edited` events carry `priorBody` and
`priorSource`. Every entry carries `thread` (its root's id; its own on a
root), so a thread is one indexed read.

⭐ **A body is rendered per reader at read** (`WikiApi.renderStamped`):
a `<spoiler level>` over the reader's ceiling is deleted before it
serializes — the live projection renders for each viewer by name, the
`forum` verb for the acting reader (`ForumsApi.renderBody`).

⭐ **References only open** (forums W2). The stamp turns `[[…]]` and a
bare `http(s)` address in the text into `<ref kind to>label</ref>` — on a
post, a subject's chat line and a dm alike. `[[title]]` matches across
wiki pages, laws, boards and help topics; `[[wiki:…]]`, `[[law:…]]`,
`[[board:…]]`, `[[help:…]]` pin the kind; a path works; `[[x|label]]`
words it. One title naming two kinds refuses the line with
`reference-ambiguous` (*Which Votes Act? the wiki page, the law. Write
[[wiki:Votes Act]] or [[law:votes-act]].*). A law IS its subject (as on
the Govern screen) — no command shows a law's text. A board or a law
resolves only when everyone may read it, so a stored `to` never names a
private subject. The client opens a ref with a fixed read-only verb from
its own table (`wiki`, `help`, `forum read` — in Chat mode a board, law,
thread or post opens in Post mode instead); `web` opens a new tab and
shows `label (domain)`; no `ref` reaches `commandForLink`.

⭐ **Mentions name a person and tell them** (forums W3). The stamp turns
`@name` into `<mention who="<identity path>">@Name</mention>` — on a post,
a subject's chat line and a dm — resolved against the people the WRITER
can name (`AcquaintanceMixin.peopleKnownAs`: the belief store's
recognition realm, plus themself; an exact name or first name, else a
prefix; players always, the cast when loaded, never an extra or an
animal). Two candidates refuse the line `mention-ambiguous` (*Which Re?
Remy (the Floor), Reese (Help). Write @Remy or @Reese.* — the parenthesis
is a channel the writer and that person are both tuned into, when there
is one); none leaves the word as text; a composer pick (`picks`) naming
somebody the writer cannot name refuses `mention-unknown`. `@here` and
`@channel` are not people: the stamp returns them as `mass` and the
channel judges — the pen at its path or a moderation seat reaching it
(`ModerationApi.reaches`, the reach `mod` asks), else
`mention-mass-not-held`. A stamp never notifies: the surface that owns
the write calls `SocialApi.notice` per person AFTER its gates pass, so a
refused line tells nobody.

⭐ **The inbox** is a person's `notice` documents under their home
(`/home/<key>/inbox/<n>`, `filed: kept`, keeper `SocialLogic`) — written
while they are offline, private as a home is. `SocialLogic.notice` skips
an NPC, the sender and a recipient who blocks the sender (live, else the
stored contacts); an `--anon` line's notice has no `from`; a followed
thread coalesces to one unread notice; it keeps 500 and drops a read
notice past 30 days (G10). A mention, a reply and `@channel` are also told
at once to an online recipient on `session.inbox` with the
`attention:toast` tag (the client's `Toast`); a followed thread only waits.
Mute is never asked. Producers: a channel line (each `@name`; `@here` the
online tuned-in members, toast only; `@channel` every loaded member,
filed), a forum post or reply (each `@name`, the answered entry's author,
and loaded readers holding a followed subscription to the board — for a
reply, not a new thread), and an edit (only the people it newly names).
`InboxSource` (a session subscription) pushes the counts — unread and
mentions — and the sign-in screen counts them (*2 mentions, 1 reply, 4
followed threads with new posts. (`inbox`)*). `inbox` lists (numbered, newest first, `●` unread), `inbox read
<#> | all` marks. A mention in a DM files a notice for the DM's
recipients only (*"Remy mentioned you in a direct message."*, toast +
inbox — owner, after W3). An offline follower or an away `@channel` member
is found by the follower record (above, *Known gaps*). ⭐ A followed
thread's notice is kept at its own key, `inbox/thread-<root id>` — a post
reads that one record (stamped while unread, opened again once read),
never the inbox; the inbox is listed only for a recipient in the world
(their count moves on screen) and for one whose list could be over its 500,
which is kept to its bounds as it is filed to
([social-graph.md § One store](./social-graph.md)).

(markdown → `WikiApi.stamp` server-side (`rich`) →
stored MML → rendered per reader → `MmlRenderer` displays). `ForumControllerBase.resolveBody`
reaches one body field three ways:

1. **greedy markdown on the command string** (CLI / scripting) — overlaid
   into `model.body` by the parser.
2. the **`fields` side-channel** (GUI) — overlaid by `overlayBodyFields`.
   Lean `fields` wins when both inline-greedy and the side-channel supply
   the body.
3. an interactive **`compose` prompt** (`PromptApi.compose`, a new shared
   PromptApi/client kind, forums first then CMS/wiki) — a multiline
   `<textarea>` until the forums build, which replaced it with the inline
   composer (one TipTap engine; *open in editor* escalates to the document
   chrome). A compose prompt's answer is a string, so it carries no
   `picks`; a refused one keeps its box and re-sends with `fields`.

## The verb model — `subject` makes, `on` lights

A subject is made by `subject`, and its surfaces light separately
(the floor build retired `forum make` / `chat make` as sugar).

- `subject make <name | path>` — a bare name in your home, a path where
  you hold the pen. `subject children <subject> anyone|holder`, `subject
  close <subject> [<where it continues>]` — the holder's acts. `subject
  list` — the subjects you may read, by path and readers, with their lit
  surfaces. (`platform/idea/cmd/social/gathering/subject/` + the platform
  pack's `subject.yaml`.)
- Packs ship subjects as `<name>.subject.yaml`, filed at the subject's own path — `path`, `name`
  (the title), `description`, and `board` / `ordered` / `channel` à la
  carte — written by `PackLogic`'s subject strategy as `subject` documents
  at that path (Help at `/world/saxonberg/post/channels/help`, the floor and the
  law's subjects under `/compact/legislature/floor`). A vanished file
  closes its subject; nothing is deleted. A subject's readers are its
  path's — a file has no `audience`. See
  [content-packs.md](./content-packs.md).
- `forum on <subject> [--ordered]` / `chat on <subject>` — light a
  surface; the pen at the subject's path, asked in `SubjectLogic`.

`forum` (`forum.yaml`; one `Forum<Sub>Controller` per subcommand over
`ForumControllerBase`, which holds the forums gate every subcommand asks
first — controllers-are-io D9) has subcommand fallthrough (bare `forum
<board>` reads, through the verb-level `ForumReadController`): `list / on
/ post / reply / edit / read / vote / mature / promote / follow`. A board
is named by its subject's path or last word. A thread is **forked** into
the child subject `<subject>/<name>` by `forum promote <board> <thread>
<name>` (`SubjectApi.fork`, the parent's `children` rule) — its chat is
lit by whoever holds that path (`chat on`).

## The Apis & module map

| Element | Lives in | Role |
|---|---|---|
| `Subject` | `lib/forum/Subject.ts` | A `subject` document's data, read into a value |
| `Entry` / `Vote` | `lib/forum/` | Forum Documents (`forum_entries` / `forum_votes`) |
| `ForumEvent` + `ForumEventFired` | `lib/forum/ForumEvent.ts` | Append-only log row (`forum_events`) + its transient bus twin |
| `ForumsMixin` / `ForumsApp` | `lib/forum/Forums.ts` / `ForumsApp.ts` | The capability mixin + the born-with hosted aether update |
| `SubjectSubscriberMixin` | `lib/forum/SubjectSubscriber.ts` | Per-Avatar typed subscription store |
| `SubjectCatalogue` | `platform/idea/catalogue/SubjectCatalogue.ts` | The `subject` kind's per-path `DocumentCatalogue` + the follow/mute policy |
| `ForumSubscriptionRegistry` | `obj/ForumSubscriptionRegistry.ts` | The document-change observer |
| `ForumsApi` / `ForumsLogic` | `api/forums.ts` / `platform/idea/api/ForumsLogic.ts` | Entry CRUD over a subject's boards + voting + promotion |
| `SubjectApi` / `SubjectLogic` | `api/subject.ts` / `platform/idea/api/SubjectLogic.ts` | Subjects at paths: resolve, make, light, children, close, fork, makeFor |
| `ForumControllerBase` + `Forum<Sub>Controller` / `Subject<Sub>Controller` | `platform/idea/cmd/social/` | The `forum` / `subject` verbs |

`ForumsApi` is the thin gated forwarding facade over `ForumsLogic` (the
HMR-able logic singleton at `/platform/idea/api/forums`); both follow the
`ChatApi`/`ChatLogic` split. The **live subscription surface**
(`handleSubscribe` / `handleUnsubscribe` / `cancelAllForInteractive`) is
**folded into `ForumsApi`** (one forum-facing Api), forwarding to the
separate `ForumSubscriptionRegistry` runtime singleton — a review refactor
(it was once its own `ForumSubscriptionApi`). The registry's gated
methods carry `@CallSecurity(FromModule('/api/forums#ForumsApi'))`, so
the facade is the only legitimate caller. The `subscribe` /
`unsubscribe` inbound handlers and the disconnect teardown call
through it.

The collections registered with `PersistenceManager`: `forum_entries`,
`forum_votes`, `forum_events` (`forum_subjects` and `forum_boards` retired
with the floor build — a subject is a document).

## Client channels

The forum is a **primary view inside the cockpit**, not a
`connectionPhase` — adding a phase would hide the terminal/command-bar (a
leave-the-game context switch). Instead a `mainView: 'terminal' | 'forum'`
slice renders `Terminal` or `ForumView` in the LeftColumn content slot
while **Frame + CommandBar persist**, the **right column is
view-sensitive** (terminal → `InspectionCard`; forum →
`ForumChatSidecar`), and live scene events still surface as a peek/toast.
Navigation is verb-driven (`forum` / `forum <board>` flips `mainView` +
the nav target) and click-driven; the player stays in
`connectionPhase: in-world`.

- **`ForumView.tsx`** browses board → thread → post-tree, rendered **live**
  by three subscriptions (`index` / `board` / `thread`, via
  `forumActions.subscribeForumScope`). Sorting is client-side over the
  live record set (the server always ships true scores; the display gate
  rides `displayScore`). The post-tree nests recursively (`CommentNode`),
  siblings sorted per level.
- **Client-owns-UI-state.** Mode, filters, sort selection, and compose
  drafts are client React state — they never ride the bus. Only data
  (the subscription records) and actions (command strings) cross the wire.
- **The GUI builds REAL command strings.** Votes send `forum vote <id>
  up|down`; post/reply send `forum post <board>` / `forum reply <id>`
  with the multi-line body on the **`fields` side-channel**
  (`websocketClient.sendCommand(verb, { body })`). Every affordance routes
  through the shared `onCommandClick` / `onCommandPreview` handlers
  (preview in the command bar on hover, send on click) exactly like every
  other clickable — a vote click previews `forum vote …`, never a raw
  websocket frame. (Hover preview keys on `mousemove`, not `mouseenter`,
  so a live reorder under a still cursor can't re-stick a command.)
- **`ForumChatSidecar.tsx`** is the contextual chat rail: a client-side
  filtered slice of the message feed (frames whose `channelName` matches
  the board) + a **scoped-input "Talk here"** mode that puts the command
  bar into a `chat <handle>` prefix. v1 is **board-scoped only**; the
  promoted-thread nested chat (the subject-path stack) is deferred.
- `forumActions.ts` is the IO boundary: it wires the
  `subscription-result` / `-delta` / `-error` envelopes into store
  actions (`applyForumResult` / `applyForumDelta` / `clearForumSubscription`)
  and offers the outbound ops; the store slice (`forumRecords` keyed by
  `subscriptionId`, `forumNav`) stays pure state.

### The subject rail — the client catches up (Wave 6)

⭐⭐ **Until Wave 6 the client had never heard of a Subject.**
`packages/client` held ZERO references to `ordered-forum` /
`open-forum` / `open-chat` / `ordered-chat`, and its only unit of
navigation was a **board**. A board is one *surface* of a subject, so a
subject lighting three of them appeared as three unrelated things, and no
arrangement of a board list can say otherwise.

⚠⚠ **The scope vocabulary had a SECOND copy, and it drifted.** Adding
`subjects` to the type, to the registry's validation, to its projection
and to its dependency index was not enough: the inbound WS handler
(`backend/inbound/forumSubscription.ts`) listed the kinds *literally* as
a shape-check, did not know the new one, and **returned silently**. The
client subscribed, the server dropped the message with no error
envelope, and the rail sat on its honest empty state — *"No subjects you
can see yet"* — over four subjects that existed.

Nothing failed. **The failure was the silence**, and an honest empty
state is indistinguishable from a dropped message, which is exactly what
lets this class of bug survive a green suite. Both sides now read
`FORUM_SCOPE_KINDS` from `@saxonberg/types`, and
`inbound/__tests__/forumSubscription.test.ts` asserts every declared kind
is admitted rather than the four somebody remembered.

**The fourth subscription scope.** `ForumSubscriptionScope.kind` gains
`'subjects'` beside `index` / `board` / `thread`. It reuses the whole
existing observer — validation, dependency index, dirty-batch, delta
envelope — rather than inventing a channel, which is why the rail is
live: a subject appearing moves it without a reload. Like `index`, it is
a whole-set watcher with no backing doc, so it shares the broad bucket
and re-resolves on any forum event.

**The fifth scope — `channel`** (the forums build, W8). Its records are
the channel's members, `ForumChannelMemberRecord { id: identity path,
name: the \`chat who\` name, present: connected }`, read from
`ChannelCatalogue.membersFor` (loaded avatars that read the path and are
tuned in, muted included — no scan). The registry taps the four presence
events and re-reads only the channel subscriptions whose list shows the
player or whose channel they follow; a join, leave or mute pokes `{
channel }` through `SubscriptionApi.poke`. Opening a channel marks it
read (`chat:<path>`), as a thread scope marks a thread. ⚠ Each scope
projects one kind of record, so `projectScope` returns a **tagged** set
and the diff picks its comparison from the tag — never from a record's
shape (W9 step 0: probing `'present' in r` tripped `lint:duck-typing`).

`ForumSubjectRecord` carries the path (its `id`), title, parent (the
nearest subject above it that the viewer may read), audience (`public` ·
`private` — the path's readers), lit surfaces, `closed` and
`openObjections`. Two things about it are load-bearing:

- ⭐ **`openObjections` is counted by the SAME rule** the per-row
  `openObjection` flag uses (an `objects-to` with no answering child). Each
  thread root KEEPS its own count (`Entry.openObjections`), recounted in the
  root's turn when a claim is attached to its thread; the rail sums the
  roots that have any, so a subjects snapshot never reads every argument
  entry, nor every thread (the /finalize audit, P36; sweep-2 K17). A seal leaves the count (a sealed entry still
  stands in the tree); a move carries it with the root. The rail badge and
  the rows it summarizes cannot disagree; a count by another rule is
  exactly how they would.
- ⭐ **The audience is the path's readers** (`AccessApi.readersOf`), the
  same answer `title readers` gives — never a second record of who reads.

⚠⚠ **`recordsEqual` dispatches on record kind.** Letting subject records
fall through the entry comparison reads as working and never fires a
`replace`: every entry field is `undefined` on both sides, so two
different subjects compare equal and the rail freezes at whatever it
showed first — silently, with nothing thrown and nothing logged.

**Client shape.** `SubjectRail` (live; the tree by path — each subject
under its `parent`, roots and siblings by path, each row its title over
its path; a subject whose parent the viewer cannot read is a root, never
dropped), `SubjectHeader` (title + readers + path + surface tabs; a closed
subject shows its closed line), `SubjectShell` (the app). The audience chip sits beside the **title**, not inside any one
surface, because it governs all of them at once — that placement is the
claim the subject model makes.

**An unlit surface is an affordance.** `+ Ordered` previews and sends
`forum on <path> --ordered`; `+ Chat` sends `chat on <path>`. Every
command the client composes names the subject by its PATH, never its
last word. ⚠
`ordered-chat` is the exception and it is a *server* fact: the surface is
parked, so it renders in the not-wired treatment and sends nothing. A
control that reliably refuses is worse than one that says it is not
there yet.

⚠⚠ **A subject's PATH does not address a BOARD.** A board is (subject
path, organizer), and a subject lighting both forums has one path and two
boards; a path-only `board` scope gets the server's default (the open
board when lit). So `forumNav` is `{ subject, organizer, threadId }` and
the board scope sends the organizer beside the path. (The handle-era
version of this bug: switching to the ordered tab silently re-rendered the
open board — the tab highlighted, the board did not change.)

⚠ **And an EMPTY argument board cannot describe itself.** `ForumView`
derived its render mode from the projected rows
(`some(r => r.organizer === 'ordered')`), so a freshly-lit ordered
board showed the popularity chrome — a sort bar and a "Post thread"
composer over a claim graph. The shell knows which surface it opened, so
it passes `organizer` explicitly; the row-derived guess survives only as
the fallback for the standalone path.

⭐⭐ **The chat surface is a terminal, and the scoping is the INPUT MODE
— not a second input.** Three shapes were tried and the differences are
the lesson:

1. `ForumChatSidecar` — a rail whose input needed a **"Talk here"** click
   to set the prefix. One click too many: being on a subject's chat
   already says where your typing goes.
2. Its own composer — removed the click, and put **two command bars on
   one screen**, with the channel name retyped into every message.
3. ⭐ Entering the surface sets the forum command line's
   server-authoritative prefix (`cockpit cli --prefix "chat <handle>"`,
   per-bar on `cockpit.inputModes`); leaving clears it. **One bar, no
   retyping, and the prefix is visible in it.**

⚠ The prefix is real server state, which is why the surface SENDS a
command to enter rather than setting a local flag — the client owns zero
command semantics, including this one. The effect is guarded on the
CURRENT prefix: the send updates `cockpit.inputModes`, which re-renders
the surface, which would send again.

⚠ And the surface says what the command line is carrying. A prefixed
command line that does not announce its prefix silently rewrites what
you type.

⚠⚠ **`chat`, not `chan`.** The reference mock draws `chan <handle>
<msg>` and the first cut composed exactly that; the server answered *"I
don't understand 'chan'."* Same mistake as the reaction sigil and from
the same cause — **the command form was copied from a mock rather than
read off the verb spec.**

⭐ **The forum shows the server's last reply.** `chat` mode renders no
transcript, so every command answer landed nowhere: clicking a vote
arrow on your own thread produced *"You cannot change the vote on your
own entry"* — correct and informative — and the player saw an unmoved
score and no reason. It was reported as *voting doesn't work*; voting
worked fine. **A surface that lets you send has to show you the
answer.**

⭐ **On a phone the shell is MASTER-DETAIL, not two columns.** At 390px
the desktop arrangement left the rail its 14–18rem and the body about
200px — a forum post four words to a line. A subject and its surfaces
are a drill-down, so the phone switches: the rail owns the screen until
you pick, then the subject does, with a `‹ Subjects` way back. Found by
driving; no component test saw it, because they all render at jsdom's
default width. ⚠ What still waits for a mock is the surface-tab
treatment *inside* the body, not this.

⚠ **`ForumView` was NOT retired.** Its argument lens, popularity list and
comment tree render the server's projection correctly; the defect was one
level up, in navigation. It is now a *body inside a subject* rather than
the whole app, with `SubjectShell` setting `forumNav` from the subject's
handle. The store holds one `forumRecords` union rather than two maps
that could disagree about which subscription is which; `asEntries` /
`asSubjects` narrow at the read by asking a record its shape, never by
casting.

⚠ **Known seam: `chat on` does not wake an open rail.** Lighting a forum
surface fires `board-created` through `ForumsLogic.recordEvent`, which
carries the wake. Lighting a *chat* surface goes through
`ChannelCatalogue` and records no forum event, so a rail already on
screen does not learn about it until re-opened. Firing a bare
`ForumEventFired` from `SubjectCatalogue.addManifestation` was tried and
reverted: it breaks **persist-then-fire** (asserted by
`ForumSubscriptionRegistry.test.ts`) and would double-fire the forum
path. Closing it properly wants a durable `surface-lit` event kind
recorded from `ForumsLogic`, which owns `recordEvent` — routing it from
`SubjectCatalogue` would be an import cycle, since `ForumsLogic` already
imports `SubjectApi`.

### ⭐ Post mode and Chat mode (the forums build, 2026-12)

The forum left the terminal's column for two cockpit modes of its own —
[cockpit.md](./cockpit.md) has the list, [client-shell.md](./client-shell.md)
the stages. **Post** (`components/post/`) is the Reddit screen: the board
list in groups **Home** (boards you chose to follow) · **/forum** (a feed,
and under it every readable commons board, posts or none — drive 3; a
commons board you hold is listed here, as a Compact one you hold is under
Compact) · **Your boards** · **Compact** · **Shared with you** (any other
board you read);
the feed (Hot · New · Top, pinned first on one board; a row is score,
title, flair, author, age, comment count, *● n new*, a one-line snippet;
an aggregated feed names each row's board); the thread (the post, then a
nested comment tree with reply · quote · react · edit · retract · history
· and, for the holder or a moderator, **remove** with a reason box); a
board header with **Follow / Unfollow**; **Create post** opening the
document editor. Argument boards are listed but never in a feed; they
open in `ForumView`'s lens, unchanged. **Chat** (`components/chat/`) is
the Discord screen: the channel list, the stream with a hover menu,
the inline composer and the member list (the `channel` scope above).
⭐ In Chat mode a board, law, thread or post reference opens **in Post
mode** (owner, after the walk) — `RefOpenerContext` in `MmlRenderer`,
provided by Chat's stage and by the phone's chat (`PhoneShell`, through
the one hook `usePostModeOpener`); a `thread` scope named by a post's id is its
thread (the source canonicalizes to the root). Wiki, help and bill refs
send their command as everywhere. And a command the player TYPED answers
in the dock whatever its view (`Frame.typed`, `framesFor`). The
subject rail (`SubjectRail`) left Chat mode; Govern keeps its own.

The composer and the document editor are one TipTap engine in two chromes
(`components/editor/`), whose output is **markdown in the article
dialect** — `editor/markdown.ts` mirrors the server's dialect line for
line (no `prosemirror-markdown`: CommonMark is not our dialect), and every
`rich`-admitted input of `mml.longform.test.ts` round-trips byte for byte.
A picked `@` mention rides the command's `fields` as `picks`. ⭐ A refused
send keeps its text and shows the envelope's refusal line under the box,
with the kept line per kind (*"Your post / reply / line / edit is kept in
the composer."*, `editor/kept.ts`); only a response that is not a refusal
clears it.

⚠ **Provisional words** until the owner's screen design session: the
empty states (*"No posts yet."*, *"No boards yet — start one with subject
make /forum/<name>."*; an empty Home reads *"You follow no boards yet."*
— owner's words), [☺], **Back**, the toolbar hover labels, the
**Remove** box's *Reason*, *Follow*/*Unfollow*.

## Open questions / deferred

- **The latent "watch a collection for changes" abstraction (deferred,
  on purpose).** `ForumSubscriptionRegistry` is instance #1 of a possible
  generic "observe a Mongo collection for changes" layer, and likely not
  the only future watcher — but the generic version is **deliberately not
  built now** (no second consumer yet to shape the seam; speculative
  generality risks the wrong abstraction). The forum instance is kept
  clean (its registry, the re-resolve/diff, a pure keyed-set diff) so it
  *can* seed the abstraction later. It is **not** a generalized MQL engine
  and **not** a shared forums/wiki/CMS engine (CMS/wiki are
  request-response authoring, not live subscribers). When a second real
  watcher appears, extract the generic layer from the two concretes.
- **The ordered organizer / ordered-forum** — the typed claim-graph,
  `supports`/`objects-to`/`responds-to` edges, the neutral default lens,
  open-objection, the circle highlight, the mature seam, and the client
  argument mode — **shipped (cycle 2)**; see [The argument
  organizer](#the-argument-organizer-cycle-2) above. Its *scale* problems
  (claim dedup, summarization, convergence, version-control, the vote
  consumer, the plural-lens explorer) remain deferred — see the
  [argument-map slate](../slates/society/argument-map-slate.md).
- **Subscription query/pagination model.** Cycle 1 scopes a subscription
  to a single board's thread-list or a single thread's post-tree;
  deep-subtree paging is a structured query and the boundary between a
  live-subscribed window and a paged window needs a concrete cut when deep
  trees / large claim-graphs arrive.
- **The promoted-thread nested chat (GUI).** `ForumChatSidecar` is
  board-scoped only in v1 — the subject-path stack (the thread's
  thread-scoped chat alongside the still-reachable board chat) wants the
  thread-subject's board-scoped handle, which the client doesn't carry
  yet. Deferred.
- **Migration of existing chat subscription state.** Wave 0 rewrites
  `chat.subscription.<channelId>` keys to the per-subject store
  lazy-on-read (idempotent) — safer than a one-shot-at-warm write storm.
- **Ephemeral-subject lifecycle + archive cascade** (bills) and the
  **governance trigger** — deferred to the Compact-governance build (the substrate
  exposes mint / light-up / archive; *who calls it* is out of scope).
- **The rules-of-order chat procedure** (`procedure: 'rules-of-order'`) +
  chat `logged` retention / `chat_log` — declarable in the taxonomy, parked.
- **Measure / docket surfaces** — the third and fourth conceptual surfaces
  a subject could light up (polling / scheduling) are out of scope for
  this cycle.
- **Reactions on entries** — reusing the act-scoped
  [reaction](./reactions.md) layer on persisted entries is an open bridge
  (act-scoped/ephemeral vs entity-scoped/persisted); deferred.
- **Trust-weighted votes; votes → standing/money** — the cooperative
  slate's feedback economy; v1 votes drive discovery only.

## Related

- [chat.md](./chat.md) — the structural precedent (Channel Document +
  Catalogue + Api/Logic split + `groupRef`); the chat retrofit moves
  `owner`/`groupRef` up to `Subject`.
- [grouping.md](./grouping.md) — the `GroupApi` facade every subject binds
  read-only for audience/roles.
- [comms.md](./comms.md) + [augmentation.md](./augmentation.md) — the
  aether host ⊕ hosted-app relation `ForumsApp` rides (the
  app precedent; the MQL `reachable` seed's host-descent).
- [chronicle.md](./chronicle.md) — the append-only ledger precedent (dumb
  store / smart consumers, silent append) the `forum_events` log follows.
- [mql-subscription.md](./mql-subscription.md) — the *sibling observer*
  whose pattern (registry + dirty-batch + diff) informs
  `ForumSubscriptionRegistry`; the two share no code and MQL-sub is
  untouched.
- [command-routing.md](./command-routing.md) /
  [command-spec.md](./command-spec.md) — the `subcommands:` + `args:` +
  `fallthrough: true` shape; affordance attribution via `commandSource`.
- [response-envelope.md](./response-envelope.md) — controllers return
  `void`; outcomes ride the dispatch envelope.
- [prompt.md](./prompt.md) — `PromptApi.compose`, the new shared
  multiline-body prompt kind.
- [persistence.md](./persistence.md) — the `Document` track the forum
  collections ride.

## History

The forums cycle-1 build landed on `feature/forums-cycle1-build` (later
merged into `feature/forums-build`), sequenced as five
independently-testable waves: **Wave 0** (Subject layer + chat retrofit,
the foundational `feat(forums): Wave 0` commit `31b8961a`), then the forum
board substrate, the `forum_events` log + voting, the document-change
subscription + body side-channel, and the React GUI. Three review
refactors reshaped the surface mid-cycle:

- `ForumSubscriptionApi` was **folded into `ForumsApi`** (one forum-facing
  Api forwarding to the registry; commit `e24fe31d`).
- Per-subject subscription state **moved from a `PropertiedMixin` property
  bag onto `SubjectSubscriberMixin`** (a typed keyed store; commit
  `aff67854`).
- The forum subscription **teardown moved onto `Interactive`** (the
  Interactive owns its own disconnect teardown; commit `2b75d931`).

The **argument organizer (cycle 2)** landed on `feature/argument-map-build`
as four independently-testable waves over the cycle-1 substrate: relation/
organizer widening + contribution verbs (the `'structure'` → `'argument'`
rename, `EntryRelation` widened, `attachClaim`/`editBody`); the neutral
default lens + open-objection + circle highlight + the organizer-aware
`projectScope` branch; the decoupled `mature` seam; and the client argument
rendering mode in `ForumView`. The single behavioral change to the cycle-1
surface was the organizer value rename (no data migration — no board ever
persisted `'structure'`); everything else is additive. Its requirements +
plan retired at the cycle-2 sweep.

The forums-slate ([forums-slate.md](../slates/platform/forums-slate.md)) is
retained for the remaining deferred design space (the ephemeral lifecycle,
the procedure modes, the latent collection-watch abstraction); the
argument organizer's scale tail lives in the
[argument-map slate](../slates/society/argument-map-slate.md).

### Wave 6 (client rebuild) — 2026-08-15

Two renames and one client catch-up, all in one branch:

- **`ordered` / `open` replaced four words.** `argument`/`popularity`
  (board organizer) and `rules-of-order`/`free` (chat procedure) became
  one axis asked of both. **No migration** — see § The four surfaces for
  why the reset policy makes one unnecessary, and why that reasoning
  generalizes.
- **The client learned the Subject model.** It had known only boards;
  `ForumSubscriptionScope` gained a `subjects` kind (and, with the floor
  build, a board scope names its organizer beside the subject's path).
- **Four faults found by DRIVING, none visible to the suite** — a
  silently-dropped subscription scope, the Argument tab re-rendering
  Popularity, an empty ordered board wearing popularity chrome, and a
  command reply with nowhere to land. Each is written up at its cause
  above; the generalization is in [testing.md](../testing.md).

### The floor build — subjects at paths (2026-12)

`Subject`, `Board` and the chat `Channel` record retired with their three
collections (`forum_subjects`, `forum_boards`, `channels`, dropped by a data
reset at deploy — no migration, no shim): a subject is a `subject` document
at a path, kept by whoever holds the path, read by its readers. `forum
make`, `chat make`, `chat disband`, `chat rename` and `subject make`'s
`--group` / `--public` retired; `subject children` and `subject close`
added; `forum promote` forks a thread into a child path. A subject mints no
group, so `group list` hides none. Entries and forum events carry the
subject's path; the wire's `ForumSubjectRecord` and scopes carry paths.

### The forums build — rich posts, the Reddit basics, the commons (2026-12, `5d2cfc333f..a16104467e`)

Posts moved onto the wiki's pipeline (`rich`, stamped at write, rendered
per reader); `Entry` gained `source`, `thread`, `short`, `flair`,
`pinnedAt`, `retractedAt`, `removed` and `reactions`; `forum` gained
retract · history · pin · lock · move · flairs · remove · follow; `react
--post`; the `/forum` commons and `~/subjects`; read marks and drafts on
the person; the `channel` scope; Post and Chat modes. Requirements and
plan: forums-requirements / forums-plan (retired at the sweep). ⭐ Code
comments cite the plan's decisions and waves as `forums Dn` / `forums Wn`;
read them with `git show e8969598d3:docs/plans/forums-plan.md` (the
requirements' drive steps: `…:docs/requirements/forums-requirements.md`).

The second half (`a16104467e..e8969598d3`): followers and channel members
became records kept by their events (the audit fix wave); W11–W12c the
screen pass — Chat and Post take the window over a docked terminal, Browse
and Search, a person tooltip on every name, persons named in full, the
Reddit/Discord visual pass, a channel opening on its recent lines; then the
/finalize audit fixes — a notice tells only a reader of its place, every
entry write in the entry's turn, composer-only draft keys capped at 50, the
follower record derived from the stored bit, open objections kept on thread
roots, a channel's member record dropped on a readers or subject change,
and a person tip by `#id` only for someone the asker could have seen named.
The deferred seams the plan held moved to
[forums-full-slate](../slates/platform/forums-full-slate.md) and
[chat-slate](../slates/engine/chat-slate.md).
