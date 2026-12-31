# Moderation

Moderation is the realm's enforcement of the conduct code: **who may act, on
whom, where, for how long, and the record every act leaves.** It is **out of
the fiction** — nothing in the fiction reads the record (the standing ledger
and the trope matcher do, out of it — § What the record earns), every view is
`category: system` (like `committee`), and the verbs are afforded on every
played body by `CitizenMixin` — membership in the Compact — beside `office`
and `court` (moved off `Persona` in the court build).

Shipped by the moderation go-live build (MR !755; its requirements and plan
are retired — `git log --all -- docs/plans/moderation-go-live-plan.md`; the
slate is
`docs/slates/society/moderation-slate.md`, which keeps what is not built —
prison, the ladder, bouncers, YouTube/Kick moderation, house rules).

## The seat

The **High Constable** is an established office (`OFFICE_APPARATUS`;
thirteen offices in all — see [governance.md](./governance.md)), appointed by
the Prime Minister; while it is vacant its duties are the Prime Minister's. Its organization is the **Constabulary**
(`/compact/executive/organization/constabulary`, `realm: ooc`, `wageRate: 0`), whose appointing
authority is the office. Two positions carry a moderation grant
(`Position.moderates: {acts, levels}`):

- the head chair `high-constable`, held **ex officio** by whoever holds the
  office (`Position.exOfficio` — stated on the row, never inferred); the log
  labels its acts *the High Constable*;
- `constable` — filled by `house appoint <person> to constable at
  /compact/executive/organization/constabulary`; labeled *a constable*. ⭐ **Constables come from
  the Moderators' Guild** (the hiring build, 2026-12): five seats, `hiring:
  members`, `requires: { member: /guild/moderators }`
  — only a guild member may be appointed, and nobody applies to the seat
  itself; a person applies to join the guild through its ad, and the High
  Constable appoints from the guild's roster (`house roster at` the guild).
  The guild row is the realm's (`terminus` pack); a world without it
  appoints no constable (fail closed). See
  [employment.md § Hiring](./employment.md).

The grant is data on the seat; the READ is moderation's own —
`ModerationLogic` walks the person's employments (`getEmployments()`), and a
body asks `ModerationApi.moderates(itself)` for the line menu. It is not a
method on `EmployedMixin`, which every Character composes and for which it
would answer "none" almost everywhere (the owner, !755 review). Its ex officio leg reads only the realm
organization (`moderation.realmOrganization`) and the actor's own employers. A
grant's **reach** is the realm when its organization is the realm
organization, otherwise the extents that organization holds title over — its
places, and ⭐ **the channels whose subject path lies at or beneath one**
(`channels:<path>` reach nodes; standing build D41, Moderation Act 1.1) — so a
bouncer is a row: a Business position with `moderates`.

⭐ **The four alpha roles** (moderation-slate § 25a′–25a″; the standing build,
W4) — the chamber is who you work for:

| role | seat | grant | reach | earns |
|---|---|---|---|---|
| the Constabulary | `constable` (5), the High Constable ex officio | delete · mute · eject · ban · inspect, every level | the realm — every place, channel and relay, the stream's relayed chat included | Make (moderation pay, Standing Act B.1) |
| the Sergeant at Arms | `floor-deputy` (3, Offices Act S.10) at `/compact/legislature/organization/sergeant-at-arms`; the office seated by the Speakers (the Prime Minister while there are none) | delete · mute · eject, character level | the floor's channels — `/compact/legislature/floor`, which the legislature holds through this organization | Make (B.1 names the organization) |
| the Saxonberg Post | `moderator` (2) | delete · mute · eject, character level | the Post's channels (`/world/saxonberg/post/channels`, Help at `…/channels/help`) — and, by the same rule, its two rooms | Play (*Keeping the Peace*, Schedule C.7) |
| Pantera's Box Studios | **none** — the show-moderator seats were deleted; the stream is the constables' | — | — | — |

Every seat that is not the Constabulary's is filled from the Moderators'
Guild (`hiring: members`); all stand vacant at the alpha.

**A jury judges.** A *sentence* (below) is entered only by a jury —
the **jury pool** (courts-slate: the anti-office, no seat judges), asked
in exactly one place (`ModerationLogic`'s `mayJudge`, over
`CompactApi.inJuryPool`). Today the pool is its **founding pool of one**,
the founder — as an empty office defaults to the founder, and diluted out
as the pool grows (the owner, 2026-12-02 — governance.md § Offices, not
the founder; a `magistrate` office was rejected). The Courts build
replaces `inJuryPool`'s body with the venire; nothing here changes.

## The record

`moderation_events` (append-only; schema doc in `src/schema/`) holds every
`act`, `amend`, `report`, `flag`, `resolve`, node `mode`, automod `tune` and
the court's `court` rows. Entries are numbered (`Entry 12: …`) and the number
is how every verb refers to one (`--entry`, `--report`, `mod entry <#>`,
`court contest --entry <#>`). Every row also carries `actId`, `causeId` and
`gameAt` (stamped by `append`; absent on older rows), because the record is
the **sixth `BeatSource`** (§ What the record earns). The `appeal` kind stays in the type — old rows
are in an append-only record — and nothing writes or reads it any more (the
appeal retired into the court; § The court).

A **`Sanction`** is an act folded with its amendments (`--extend`, `--for`,
`--rule`, `--lift`) and the court's entries, evaluated against the **moderation clock** at every read —
**nothing is scheduled to lift anything**; a lapsed act simply stops
answering. `ModerationRegistry` (a lazily created singleton) caches active
sanctions per subject, warmed on first use and at `PlayerMixin.enter`; node modes
and tunes are loaded on the first warm. Its working maps (sanctions, automod's
buckets and rings, slow-mode lines) stay bounded **on touch, with no timer**:
a touch moves its key to the back and lets the oldest-touched idle keys go — a
full bucket, a ring with nothing in its window, a subject with nothing in force
(warmed again on its next question), a slow line over an hour old (D25).

**Holds and sentences.** A *hold* ends itself and never outlives
`moderation.holdBackstop` (14d): a seat's longer duration is **clamped** to the
backstop and the entry says so. A *sentence* — `permanent`, an `--account` or
`--network` ban, or anything over `moderation.sentenceOver` — is refused to a
non-judge (`moderation-needs-judge`: *Only a jury may enter …*);
the record of a sentence says *reviewed by a jury*. A seat that wants more
than a hold asks the court in the same act (`--propose`, § The court).

**Act now, cite after.** An act with no `--rule` is recorded *uncited*;
`mod mute --entry <#> --rule <n>` cites it inside `moderation.citeWindow`.

**The clock in a test world.** `testharness sanction-clock <dur>|clear` sets an
offset kept in the setting `moderation.testClockOffset` (tier B, never seeded,
read only when `SecurityApi.isTestEnvironment()`), so it survives a restart.
Account age is always real time (`User.createdAt`).

## Subjects and nodes

**Targeting is bespoke; MQL is not involved** (a sanctioned person need not be
in the world). `ModerationLogic.resolveSubject` takes, in order: `--msg <#>`
(a gutter number from the act ring — five minutes), `--report <#>` (the
reported line or person), `--entry <#>`, or a name — a body in the world, else
a stored character name (`holder_snapshots`; two characters of one name are
refused `moderation-ambiguous-name`), or `twitch:<login>` / `kick:<login>`. A
subject is the **account** (`user:<id>`) for a player — every character of the
account answers — or `<service>:<id>` for an unlinked relay chatter. A seat
sees meta identity by design; a PLAYER's own lists do not (§ Ignore and block).
The account-keyed reads are gated (D25): `activeSanctions`/`warm` to a moderated
body about its own account, `entryRefusal` to `Login`, `resolveSubject`/
`subjectOfLine` to the two list controllers.

A **`ModerationNode`** is where an expression lands and the one coverage
rule: `realm` ⊃ a place's enclosing places ⊃ a place; `channel:<id>`;
`relay:<service>:<channel>`; and `channels:<path>` ⊃ every channel whose
subject path is at or beneath it — a REACH only (a seat's), never where a line
lands. A DM, group DM, forum, press, wiki, status,
program title and on-air topic land at `realm`. With `--msg`/`--report` the
node defaults to where the line landed; by name it must be given (`--in`,
`--at`, `--realm`), except an account or network ban (the realm).

## The admission question

Every producer of text another player reads asks, **of the speaker itself**,
one question (`CitizenMixin` on `Avatar` — was `ModeratedMixin`; the court build merged in the Compact's verbs, over
`ModerationApi.expressionRefusal`), in order:

1. **the host's filter** (below) — a 1:1 DM is exempt;
2. **acts** covering the subject at the node — a mute, emote-only, a channel
   or realm ban;
3. **node modes** (`ModerationApi.modeRefusal`) — emote-only or slow for
   everyone there; nobody is exempt, seats included;
4. **automod** (`ModerationApi.automodRefusal`).

The producer throws the `Refusal` and the guarded root words it from its
reason row; no body mirrors its account's sanctions. The census of producers
(say/shout/whisper, catalog and free emotes, `react`, channel and group-DM
posts, `dm`/`reply`, `tune` posts, `broadcast`, `call`, forum, press, wiki,
`status`, program titles, the on-air topic) is in the plan's W1 note.

**Emote-only is structural** (D15): an emote slot of kind `enum` names an
`emote-vocabulary` document (`/expression/vocabularies/manners`);
`Emote.freeSlotsOf` is the one classification, and under emote-only a catalog
emote passes only with no free fill. See [emotes.md](./emotes.md).

**The sanctioned are told** what, the rule, the seat, until when and how to
contest it in the court (*To contest, type `court contest --entry 41 <your
statement>`.*) — at once (`owedNotices()` to every live body) and at the door.

## The verbs

⭐ **Three nouns, not nine verbs** (W11, the owner: *"you minted like a zillion
new verbs"*). An institution's acts are subcommands of its noun (`house
appoint`, `job apply`), never deeper than `verb subcommand target`.

| command | does |
|---|---|
| `mod mute [who]` | refuses expression at a node; `--emote-only`; `--everyone` with `--emote-only` or `--slow <s>` is a node **mode** (`--slow` with `--emote-only` is refused, `moderation-flags-conflict`); `--extend`, `--for`, `--rule`, `--lift` amend an `--entry` |
| `mod eject [who]` | out of a place — breadth first over the **ways** (`Traversal`) to the first place the node does not cover and no ban bars, the start location only if none; out of a channel; `--realm` ends the sessions |
| `mod mute \| ban … --propose <d>` | the hold as ever, **and** a case asking the court to make it a sentence of `<d>` (or `permanent`) — § The court. Not on `mod eject` (an eject lasts no time) |
| `mod ban [who]` | `--character` (default) · `--account` · `--network` (two at once refused, `moderation-flags-conflict`); `ModerationApi.evidence` says whether the ban asks for a yes (`confirm` — an account or network ban; `--yes` skips); otherwise it lands at once with the evidence printed |
| `mod delete <#>` | retracts a line everywhere it was delivered (below) |
| `mod inspect <who> "<cause>"` | opens one member's **home** to the seat's organization, with a cause, for a time (`--for`, `--report`, `--rule`; `--entry <#> --lift`) — § Homes |
| `mod` / `mod queue` | the queue in reach |
| `mod entry <#>` | one entry, with its evidence; `--release` runs automod's held line |
| `mod dismiss <#>` | closes a report or flag without an act; `--false-positive` |
| `mod dial <dial> --to <n\|setting>` | moves an automod dial inside its bounds |
| `conduct` | reads the conduct code (what `help conduct` used to show; `help conduct` is the verb's help now) |
| `conduct report [who]` | `--msg <#>`, `--rule`, `--note`; files with evidence; says nothing more |
| `conduct log` / `conduct mine` | the public log, your own record (`--before <#>`) |
| `contacts ignore` / `contacts block` | the player's own tools (below) |

`--twitch` on `mod mute` and `mod ban` also acts on Twitch (below). Controllers
bind, call one `ModerationApi` static and `refuse`; none decides — one
controller per subcommand (`ModMuteController`, `ConductReportController`,
`ContactsIgnoreController`, …).

⚠ **Words chosen around `lint:subcommand-words`** (different-act pairs at 49,
no rise): one entry is `mod entry`, not `mod show` (`show` is a flat verb); a
release is `--release` on it, not `mod release` (fishing's `release`); a dial is
`mod dial`, not `mod tune` (the stream's `tune`). With no flat `mute` or
`delete`, the W1/W3 renames are reverted: `chat mute`/`unmute`, `calendar
delete`, `group delete`, `soul delete`, `wiki delete`/`undelete` as on master.

## ⭐⭐ Homes — inspection with cause, and screening (privacy-holes, 2026-12)

*"Someone has to make sure people aren't putting illegal content in their
home dir."* A home is its member's alone — **no office holds a standing
read of homes**, the executive that holds the `/home` extent included
([access.md § Readers](./access.md)). Moderation reaches one home two ways.

**`mod inspect <who> "<cause>"`** — the seventh act, `inspect`, in
`MODERATION_ACTS`, `GRANTABLE_ACTS` and the standing set (`RESTRICTIONS`
now means *stands*, not *restricts*); both Constabulary rows grant it.
Everything else is `mod mute`'s path (`ModerationApi.act` → `actImpl`):

- **Its node is the home**, `place:/home/<playerId>` — the realm covers it,
  so the Constabulary's realm-wide reach admits it and a venue's seat does
  not. `ModerationNode.label()` words a home **"a home"**, so the public log
  never carries the member's key.
- **Its cause is the row's `note`** — required
  (`moderation-inspect-needs-cause`), stored, never in the public read, and
  carried into the member's notice.
- **Its length** is `--for` by the usual grammar, else
  `moderation.default.inspect` (`1d`); a non-judge's act is a hold, clamped
  to the backstop (the span shows it — *"for 2 weeks"*). Not proposable;
  not a once-act; needs a person.
- **Entered as its seat's organization** (`organization.label()`):
  the opened line, the notice and the log read *the Constabulary*.
  ⚠ So the court's reversal rate counts an inspection under *the
  Constabulary*, not *a constable*.
- **Lift** is `mod inspect --entry <#> --lift` → `amend`, any seat whose
  grant covers the act; the answer is `mod mute --entry`'s shape
  (`reportAct`, on `ModControllerBase`).
- **Told** at once (`noticeNow`) and at every sign-in while open
  (`owedNotices`), by `moderation-inspected` — who, until when (*until
  14:20*, *until tomorrow 14:20*, *until 7 Dec 14:20*, UTC), the cause and
  the contest line. The seat hears *"Wren has been told."*
  (`moderation-told`) or *"…will be told at their next sign-in."*
  (`moderation-told-at-sign-in`).
- **Contestable**: `inspect` is a hold to the court (`CourtLogic.isHold`) —
  [court.md](./court.md).
- **The read it opens** — `ModerationApi.inspecting(homeKey)`, gated to
  `AccessLogic` and asked only after every other leg of `mayRead` failed:
  true when an `inspect` sanction is active on the home's account, its node
  is that home, and the **acting** reader holds a moderating grant in the
  sanction's seat's organization. The home key reaches its account by a
  live body, else `users.playerIds`, so an absent member's home reads; the
  cache warms on use. When it ends — time, lift, verdict — `isActiveAt` is
  false and the seat is refused again, with nothing to clear.
- Every enforcement switch (`expressionRefusal`, the relay, the place ban,
  the door, automod's slow hold, `enforce`) asks which act it is and passes
  an inspection through — each pinned by a test.

**Screening** — a person's own save (`by: 'save'`) into a home is offered,
string by string, to the host's filter after it is written
([document-store.md § The one write funnel](./document-store.md)). On a
hit, `ModerationApi.flagHomeWrite(homeKey)` (gated to `DocumentLogic`)
appends a `kind: 'flag'` row — subject the member, node the home, seat
`{ automod: 'host-filter' }`, note *the host's filter matched a document
written into their home* — **unless a host-filter flag on that home is
still open** (one hit flags; `moderation.automod.hostFilterFlags` is not
read). The write is never refused, its caller learns nothing, the words
are never kept. The flag is cause for an inspection: `mod inspect <who>
"…" --report <#>` links and clears it.

## The place ban and the door

The place ban is **the mover's refusal**, never a place hook:
`CitizenMixin.beforeTraverse` refuses the walk in, and the
`Containable.onMoved` witness → `ModerationApi.enforcePlaceBan(bodyId)` puts a
body out wherever else it arrived (teleport, a ride, a drift, a restore at
login). By **body** id — a sandbox body and its parked field body share a
playerId.

**The door** is `ModerationApi.entryRefusal`: `Login` shows the notice and
stands up no roster; `embody` and `play` are refused; `court` is on
Login's allowlist so a banned account can plead or contest its case from
the sign-in screen (no `court` subcommand carries `requiresAvatar`), and
`conduct` stays there for the bare read of the public code — its `report`,
`log` and `mine` carry `requiresAvatar`, which a Login is not. A session is ended by
`ConnectionApi.endSessions(userId, notice)` — see
[connection.md](./connection.md).

## Addresses and the network ban

`account_addresses` keeps the signup address once and ONE row for the last
sign-in (guests' anonymous ids too), written by `backend/Application.ts`
through `ModerationApi.noteAddress` (gated `FromNetworkBoundary`: no frame,
or exactly one root frame whose target is a class the mud loader never stamped —
`runRoot(Backend, …)`; a null-target root or any body's frame is refused). A network
ban refuses a **new** account or a guest mint from a held address
(`signupRefusal`); an existing account in good standing is never locked out.
⛔ **No Api returns an address and no verb shows one** — the only read is the
operator's script, `tsx scripts/moderation-addresses.ts <name>`, run on the box
(see [deployment.md](../deployment.md)).

## Delete is a retraction

`mod delete <#>` → the line's `commandId` → an `act: delete` entry → every frame
that command composed is replaced by *removed by a moderator*:
`RecordApi.retract` rewrites stored `player_frames` (the partial index on
`commandId`) and the pending buffer; `ChannelCatalogue.retractLine` rewrites
history; `SocialApi.retractLine` rewrites the inbox entries that quote it (a
feed's forwarded copy, a mention's excerpt), found by the line's id on their
cards; `retract` returns the owners whose copy changed, and a
`line-retracted` envelope goes to **those holders' screens only** — a
non-holder is told nothing, and no overlay is told (a game line never
reaches one). No event is emitted. A reconnect's backfill carries the
replacement. A Twitch delete is the relay's, not this record's: see
[streaming.md](./streaming.md). See [record-layer.md](./record-layer.md).

⭐ **A seat's `forum remove` is a delete on this record too** (forums W5): a
post removed by someone who does NOT hold the board's pen but whose seat
reaches it is entered as `act: delete` at `channel:<board path>`, `line:
{entry}`, the reason in `note`, the post's author as the subject (a keyed
user lookup when they are signed out) — counted in the seat's reversal rate
and read in the public log as a delete — worded *removed a post in
<board>* (the act's `line.entry` decides; owner, after W5). The holder
removing on their own board stays a forum event only (`entry-removed`,
the sealed text in its data). Either way the post reads *removed by a
moderator — <reason>* to every reader ([forums.md](./forums.md)). `mod
delete` stays chat's; a post is removed with `forum remove <entry>
<reason>` (G4).

⭐ **`chat delete` is the author's own retraction** through the same
calls (`RecordApi.retract`, its second admitted caller, the rings and
`SocialApi.retractLine`), worded *retracted by its author* — no
moderation entry. A chat EDIT replaces only the message span in each
copy (`RecordApi.amend` — record-layer.md).

**One reach question.** `ModerationApi.reaches(node)` (the actor derived) — the *line
must have landed inside the seat's reach* check `mod` asks — is also
what decides who may `@here`/`@channel`, pin a chat line without the pen
and `forum remove` on a board they do not hold. No second reach rule
was written (forums D19).

## Reports and the queue

A report's **evidence** is cut at filing from the reporter's own record
(`RecordApi.recent`, the lines they were delivered) — up to
`moderation.report.evidenceLines`. The reporter's consent covers what was
said to them, not third parties' private talk (D25): **by line**, the lines
ending at the reported one where it landed, less any private line (a DM, a
private frequency) whose speaker is neither the reporter nor the reported;
**by name**, only the reported person's own lines, and **never a DM or other
private line** (the owner: a DM is reported by its line, `conduct report
--msg <#>`). A line's speaker is read off the act ring; an unknown speaker
counts as a third party. ⛔ No read ever returns the reporter. The
**queue** is `report`/`flag` rows in reach with no later act or resolve that
refers to them; an act taken `--report <#>` answers it. ⭐ What is open is
TRACKED (`moderation.open`, sweep-2): the record's one writer opens an entry
under every node that covers it and closes it when it is answered, so the
queue reads a page of open rows and never the reports of years. The log
inside a seat's reach is one page of the store's, by node. Appeals left the
queue with the court build: a challenge to an act is a case on the court's
docket (`court`), never a queue row. `ModerationApi.file` became `report` —
its `kind` had one value left.

A queue line is `#13 · 14:05 · flag · about <who> · <whence> · no rule
cited`. **`QueueRow.whence`** is the model's: `in <where>` for every row,
and for a flag on a home the check that filed it — *the host filter* —
with `about` reading *a home (Wren's)*. `ModQueueController` prints it and
branches on nothing.

## ⭐ What the record earns (the standing build, 2026-12)

Moderation pays its seats from this record — Make for the Constabulary and the
Sergeant at Arms (Standing Act Sched. **B.1**), Play for the Post's moderators
(*Keeping the Peace*, Schedule C.7) — and nothing is stored to do it: the
ledger asks the record how each resolution stood. See
[standing-ledger.md](./standing-ledger.md).

- **What resolves a report.** An act taken `--report <#>` (any act); a node
  `mode` answering a report; `mod dismiss`, `--false-positive` and
  `--release`. Flags count with reports (both are queue rows). One resolution
  pays once. Each resolution made from a seat calls `StandingApi.fact({kind:
  'report-resolved', act: 'moderation:<entry>', seat, final})` — paid at once
  when it already stands, otherwise **pledged** under B.1 and minted when it
  becomes final.
- **The record is a beat source.** A `resolve` row, or an `act` row with
  `refers` set, made from a seat at an organization is one `resolve` beat
  (`ModerationEvent.occurrences()`, read on save only): the resolver, the
  entry, the seat's organization and the node. No reporter, no subject. An
  automod check or the court is no beat. See [narrative.md](./narrative.md).
- **Finality is derived, never stored.** `ModerationApi.howStoodOf(entries)`
  (gated to `StandingLogic`) tells each entry: `unchallenged` (a hold ended
  with no case) · `pleaded` · `upheld` · `varied` · `lapsed` (the court's
  last outcome) · `dismissed` · `false-positive` · `released` · `mode` ·
  `at-once` (a delete, an eject, a sentence) · `lifted` · `pending` (a hold in
  force, or an entry the record lacks). `finalityOf(entries)` folds that to
  `stands` · `lifted` · `pending`. It reads the record alone — no docket: no
  court decides after its hold ends, so an ended hold stands whatever case is
  open. ⭐ **A seat's own `--lift` is `lifted`** as much as the court's, so a
  seat cannot hold and lift for pay.
- **The court settles it.** `enterCourt` calls `StandingApi.settled(act,
  'stands' | 'lifted', beatAct)`: a lift releases the pledge and reverses the
  beat's Play line by its credited part; anything else stands. A hold that
  simply ends is minted when somebody next reads the pledge book, the holder's
  ledger or the week's close — never by a timer.
- **The receipt** of moderation pay splits the seat's resolutions by how each
  stood, in three words today (*5 holds ended unchallenged, 2 pleaded, 1
  dismissal*); the other kinds count in the total and are named nowhere yet
  (a product gap).

## The host's filter and automod

**`HostFilter`** is the host's slur list, a file the operator points at
(`HOST_FILTER_FILE`, one entry a line; unset warns once and filters nothing).
It matches whole tokens — spaced, symbol-split and look-alike spellings
included — never substrings (the Scunthorpe case passes). It is step 1 of the
question and also guards every **name** a player writes (embody, `name`,
contact and group lists, `subject make`, a field `mark`) and every
relayed inbound line.

**Automod** (D16): a `TokenBucket` per subject × node, repeats in a window,
first-hour limits (a link from a first-hour account), and a **breaker** that
drops a node into slow mode, then emote-only, on a spike of lines or of new
accounts. A flood writes a `slow` act (`moderation.automod.slowHold`) and a
`flag` holding the command text; `mod entry <#> --release` runs the held line as
its speaker (`CitizenMixin.rerunHeldLine`). Dials are settings
(`moderation.automod.*`, bounded by `moderation.automod.bounds`); a seat with a
realm mute grant tunes them in the **record** (`mod dial`, `tune` rows), and `config` sets
the base. Every automod override (release, false positive, a flag's dismissal,
a tune) is in the public log.

## Ignore and block

Two reserved contact lists on the person, `ignored` and `blocked` (see
[contacts.md](./contacts.md)); either follows the person across their
characters. **Ignore** drops every communicative frame from that speaker in
`ContactsMixin.filterMessage` — never held, recorded or backfilled; an anonymous
channel line names nobody and is never dropped (ignoring cannot unmask).
A **player's** list names only a person the player could name (D25): by line,
an anonymous line or a speaker they do not recognize (a stranger, a disguise
that masks who they are) is refused `list-speaker-unknown`, and a known speaker
is named as the player knows them, never by account; by name, the words typed
are echoed; a `twitch:`/`kick:` login is refused `list-no-platform-login`.
**Block** refuses every way past the room — `dm`, `reply`, `tell`, a group DM
invitation, a remote emote — **as for someone not in the world**, word for
word (`CommsMixin.addressees`). ⭐ A contact is reached by a `dm` while signed
out, so to a sender who keeps them a block reads as a message sent, never as a
refusal: a refusal would tell. See [social-graph.md](./social-graph.md).

## The relay

Relayed chat (see [streaming.md](./streaming.md)) is asked
`ModerationApi.admitExternal` — filter, acts at `relay:<service>:<channel>`,
mode, automod — before delivery. A linked chatter's subject is their account.
Twitch's own `message_delete` and `clear_user_messages` retract the relayed
lines in game and on the overlay (`StreamApi.retractInbound`; no moderation
entry — the act was Twitch's). Only the relay's intake (`StreamLogic`) may call
`StreamRelay.retractRelayed`/`relayIdsBy`, and only the relay emits
`Events.RelayRetracted` (D25). `--twitch` on `mod mute`/`mod ban` also times out or
bans on Twitch through Helix when the seat's own token reads them as a mod of
that channel (`moderator:manage:banned_users`,
`user:read:moderated_channels`, granted through `/auth/twitch/reauth`).

## The conduct code and the public log

The code is a `conduct-code` document at `/compact/conduct/current`
(`moderation.conductPath`), shipped by the platform pack; rule numbers are
never reused. It is read in the game by `conduct` and on the web,
signed out, at `GET /api/conduct` (the front page's `?conduct` view).

The **public log** (`GET /api/moderation/log`, `?moderation`, `conduct log`)
shows every act and mode, its seat, node and rule — ⛔ **never the offender**,
the reporter, a note, evidence or an address (a property test holds the
projection). A line is `#41 · 5 Dec · the Constabulary opened a home to
inspection, uncited for 1 day`: **`LogRow.day`** (`5 Dec`, UTC) is worded
by `historyImpl` and `conduct log` prints it — ⚠ since privacy-holes the
time of day is no longer shown on **any** log row (a one-line revert if
wanted). The court's outcomes are in it as `court` rows, by seat
(`case 7 · rule 1 · a constable · varied`; `LogRow.court` /
`PublicModerationRow.court = { case, outcome }`, null on every other row), and
under it each seat's **reversal rate** — *a constable — 12 acts taken to court
· 3 reversed or changed* — read on the web at `GET /api/moderation/rates`
(anonymous; any query key a 400; `PublicSeatRate`). The rate is the court's
derived read (`CourtApi.reversalRates`, [court.md](./court.md)); the log
stays moderation's.

## The court

The court ([court.md](./court.md)) decides what becomes of a hold; this record
is where its outcome lands. Since the court build (2026-12):

- **`--propose <duration>`** on `mod mute` and `mod ban` (not `eject` — an
  eject lasts no time; G1): the act is recorded as a hold, as ever, and then
  `CourtApi.file` opens a case; the answer's second line gives it (*Asked the
  court for 30 days: case 7.*). With `--propose`, `--account`/`--network`
  belong to the proposal and the hold is character-level (court D4);
  `--propose` with `--everyone` or `--entry` is refused
  (`moderation-flags-conflict`). A judge's own long act still enters a
  sentence directly, with no case.
- **The `court` row.** `ModerationApi.enterCourt` (gated to `CourtLogic`)
  appends `kind: 'court'` with `court: { case, outcome }` (`pleaded` ·
  `upheld` · `lifted` · `varied` · `lapsed`) and a `change` that may now carry
  `class` and `level` beside `lift`/`until` — which no seat's `amend` may.
  The seat ref is `{ court: '/compact' }`, labeled *the court*. It then
  re-folds, re-warms, runs `holdAddresses` for a network level, `noticeNow`
  and `enforce`. A lapse row carries no change.
- **`Sanction`'s class, level and node are no longer fixed at the act**:
  the fold reads `change.class`/`.level` from `court` rows, and an account or
  network level moves the node to `realm` (*an account or network ban is
  realm-wide by what it is*). Every reader asks `classOf()`/`level()`/
  `node()`, so none cached the old answer.
- **`ModerationApi.holdFacts(entry)`** (gated to `CourtLogic`) is the act as
  the court reads it — act, where, rule, seat, the moderator, subject key,
  character and handle, `at`/`until`, in force, class, level, evidence (cut
  only at filing) and `mine` (is the acting person its subject, a body or a
  `Login`).
- **`PlayerApi.avatarsOfUser(userId)`** answers an account's live bodies
  (`liveBodiesOf`'s account leg; the court's notices are its second consumer).
- **The appeal retired** (court C2): `conduct appeal`, `ConductAppealController`,
  `appealImpl`, the queue's appeal rows and the reason rows `appeal-filed`,
  `appeal-already-filed`, `appeal-not-yours`, `moderation-appeal-awaits-review`
  are gone. Old appeal rows stay in the record, unread — they are never
  adopted as cases (court D9 withdrawn at finalize: a case would make public
  someone who filed under the seats-only appeal).
  The hold notices and the conduct code say *contest it in the court*.

## Settings

`moderation.realmOrganization`, `.conductPath`, `.holdBackstop`,
`.sentenceOver`, `.citeWindow`, `.default.mute` (10m), `.default.inspect`
(1d), `.default.ban` (1d),
`.default.network` (7d), `.report.evidenceLines`, `.automod.*` with
`.automod.bounds`, `.twitch.modCacheS`, `.testClockOffset` — all tier B.

## The client

The phone line menu offers **Report** on any line with a speaker and a gutter
number (rule picker from `/api/conduct`) and **Moderate** when the transient
client-state key `moderates` is set (`Avatar.refreshModerates()`, at `enter`
and on a hire — a dismissal shows at the next entry; the act is gated on the
seat again either way). The front page's footer links the conduct code and the
log.

## Value objects

`ModerationNode` (coverage), `Sanction` (the fold), `HostFilter`,
`TokenBucket`, `ModerationEvent`, `AccountAddress` — built with `new`, read by
instance methods; the Api carries `parseDuration` and `now()`.

## Pitfalls

### New text other players read that never asks moderation
> **ap** · reach `local:moderation` · guard `judgment` · caught `review` · live
> **Rule:** Any new place a person's words are stored for others to read asks the speaker `expressionRefusal` before anything is written.

**Don't** add a producer of durable text (a post, a title, a status line, a poll question, a statement) that writes
the words straight to its record. **Do** ask the speaker's admission question first, at the realm when the text
lands at no place, as `ForumsLogic.refuseIfModerated` does, and return its refusal. A mute covers every byte a
person typed that someone else will read (D19), and a producer that forgets is how a muted player keeps talking.

*Evidence:* court !774 shipped `poll ask` writing the question and answers to every reader with no check; a muted
host could post one. Found in review, fixed before merge (`dcf3d0655a`).

## Not built

Prison, the moderation ladder and bands, channel moderators by
Subject role, ghost accounts, the raid dial, YouTube and Kick moderation, LLM
triage, house rules → moderation-slate. ⚠ Gaps: `chat history` replays are not
filtered by ignore; ignoring a linked relay speaker; a refused sign-up has no
distinct client message; a test-provisioned character's age often reads *not
on record*. The court ships for moderation only, with a pool of one, no
appeal from a verdict and an advisory (not binding) jury — see
[court.md](./court.md) § Deferred seams.

## History

- **The forums build (2026-12, `5d2cfc333f..a16104467e`)** — a seat's
  `forum remove` on the record (*removed a post in <board>*);
  `ModerationApi.reaches` shared with `@channel` and chat pins; `chat
  delete` as the author's retraction.
- **MR !755 (2026-11-30), review-round shifts worth knowing.** The build first
  shipped nine top-level verbs; the owner folded them under nouns (`mod`,
  `conduct`, `contacts ignore|block`) and five sibling subcommands renamed to
  dodge `lint:subcommand-words` were reverted. The grant read moved off
  `EmployedMixin` (on every Character, "none" almost everywhere) into
  `ModerationLogic`; the global `Events.LineRetracted` gave way to holders-only
  screens for game lines and the relay-owned `Events.RelayRetracted`; an
  independent audit closed an unmasking path in ignore/block by line, gated the
  account-key reads, and kept third parties' and DM lines out of by-name
  evidence. The plan's decisions D22–D25 record each (retired with the plan).
- **The court build (2026-12, `build/court`)** — `--propose`, the `court`
  row and the mutable fold, `holdFacts`/`enterCourt`, the log's court
  outcomes and reversal rates; `conduct appeal` retired into `court
  contest`. See [court.md](./court.md).
- **Privacy holes (2026-12, `6a8386634f..HEAD`, W3)** — `inspect`, the
  seventh act, and `mod inspect`; `inspecting` (the read it opens) and
  screening's `flagHomeWrite`; the home node worded *a home*;
  `LogRow.day` (every log row now shows the day, not the time) and
  `QueueRow.whence`; `ActDone.length`/`told`. § Homes.
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** — the
  four alpha roles' grants (§ The seat): the Post's channels and Help moved
  to `/world/saxonberg/post/channels/help`, the `channels:<path>` reach node,
  the Sergeant at Arms' floor deputies, the studio's show-moderator seat
  deleted; the record as a beat source (`actId`, `causeId`, `gameAt`);
  `finalityOf`/`howStoodOf` and moderation pay. § What the record earns.
