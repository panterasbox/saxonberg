# Chat

Chat is the multi-party communication substrate riding on top of the
[messaging](./messaging.md) pipeline. Where `dm` is a directed message
to one (or a small cohort of) addressees, a chat **channel** is a
named, lived-in conversation surface — persistent or ephemeral, open
or membered, player-created or engine-seeded. The wire still flows
through `MessageApi.scene` / `onMessage`; chat adds the
channel model, the audience-resolution layer, and the runtime history
ring that sit between "actor speaks into a channel" and the per-
recipient frames produced by the messaging substrate.

Diegetically every channel is a frequency on the baseline AetherImplant
(see [augmentation.md](./augmentation.md)). There is no IC/OOC overlay
and no `isIC` property; Help is a *mentor frequency* and a player-made
channel is a *private frequency*. (Global and Chat, the old common bands,
were retired by the moderation go-live build — see § The standing channels.) The
modality stamp on every chat frame is `'verbal-esp'`, so reception
gates through the same `SensorMixin.filterMessage` modality check that
governs `dm` — implant-less recipients miss chat without further
wiring.

Chat is distinct from `dm` (a single-cohort directed-speech verb that
mints one off the cuff frame and does not lay down a channel) and from
**MudlogApi** (`shell.diagnostic`, a person's own log of what the machinery told
them). A stream of public events is a channel too, one only its holder posts on
(§ Feeds).

## Two channel kinds (the floor build, 2026-12)

⭐ **A persistent channel is a SUBJECT with its chat lit.** There is no
channel record: a subject is a `subject` document at a path
([forums.md § The Subject layer](./forums.md)), and its `open-chat`
surface is its chat. So a channel is named by the subject's path, or by its
last word when that is unambiguous among the subjects you may read; it is
kept by whoever holds the path; and **its audience is the path's readers**,
asked per person (`AccessApi.mayReadAs`) — a public subject's chat reaches
everyone tuned in, a private one only its readers.

- **a subject's chat** — made with `subject make` and lit with `chat on`
  (the pen at the path). Help is the Saxonberg Post's subject at
  `/world/saxonberg/post/channels/help`; a party's chat is `/home/<leader>/party` (read by the
  party, closed when it disbands); a committee's is
  `/compact/committees/<name>` (read by the committee's group).
  The Capital House's room `/compact/legislature/capital` lights a chat
  beside its forum, public, its pen the elected Speaker's
  ([floor.md](./floor.md) § The room and the pen).
- **ad-hoc** — minted on the fly when a `dm` is sent to more than one
  target. Runtime-only: lives in the `ChannelCatalogue`'s in-memory
  registry under a short generated handle and dies on promotion or server
  restart. Its members are the cohort.

The two share the same `speech.channel` topic, the same `meta.channelId`
wire stamp (a subject's PATH, or the ad-hoc handle), the same `channel:<id>`
tag, the same history ring, and the same audience-fanout chokepoint.

`chat make`, `chat disband` and `chat rename` are retired: make the subject
then `chat on`; `subject close` closes it (read-only, with a pointer — a
post to it is refused); a subject's name is its path.

### ⭐⭐ `anonymity` — whether somebody may speak without being named

| channel | post | shows |
|---|---|---|
| `forbidden` | plain | the **name**, for everyone, hood or no hood |
| `forbidden` | `--anon` | the **name** too — declined, and the poster is told |
| `permitted` | plain | the ordinary concise identity (today's behavior) |
| `permitted` | `--anon` | a short **handle** — *"a weaver"* |

`chat anonymity <subject> permit|forbid`, its holder's (the pen at the
subject's path). Stored on the subject as `surfaces['open-chat'].anonymity`;
the default is `permitted`, what every channel did before the field existed.

⚠⚠ **This is not a disguise, and the distinction is the point.** A
disguise is a *visual fact* defeated by perception; anonymity is a
*declared stance about a message*. A channel is not **looking** at you —
it is reading what you typed. So a hooded man on a named channel **is
himself**. The two were one mechanism, which is why *"is a hooded man
anonymous on a channel?"* had no answer rather than a wrong one.

⚠ **The description is the wrong thing to put in a chat line**, which is
why an anonymous post uses the *handle* and not the `shortDescription`:
nine shipped rows are written as portraits, and *"a weaver with a shuttle
in one hand and a tally in the other says…"* is unreadable.

⚠ An anonymous post **omits** `payload.speaker` rather than blanking it —
a `StuffRef` carries a `stuffId`, and a client holding one can ask the
world about it. And `anonymity` is in `RESERVED_NAMES`: the bare post is
a fallthrough, so an unreserved subcommand silently steals a channel name
somebody could already hold.

Full argument: [presentation.md](./presentation.md).

### ⭐⭐ Feeds — a channel only its holder posts on

`chat posting <channel> open|holder`, its holder's (the pen at the subject's
path), stored beside `anonymity` as `surfaces['open-chat'].posting`. A channel set
to `holder` is **read-only** (`Subject.isReadOnly()`): `SubjectApi.mayPost` refuses
anybody else with `chat-read-only`, for a post and for an edit alike. It is asked
of the **surface**, so a board on the same subject stays open. `chat list` and the
client's channel list mark one *read-only*, and only its holder has a composer.

- **Who hears it before they choose** is a fact of its own, `follow: everyone |
  joined`, authored on a feed's row and written by nothing else. The two shipped
  feeds are heard by joining; ⭐ a channel its holder turns read-only keeps
  everybody who heard it.
- **An institution posts on its own feed**: `ChatApi.announce(by, at, key, reason,
  facts)`, the court's and the floor's alone. The court's document names its
  `verdictsFeed` (`/compact/court/verdicts`) and a body's its `resultsFeed`
  (`/compact/legislature/floor-results`): a second court or body runs a feed with
  rows. The feed must lie under the institution's own path and be read-only, asked
  at each post; one that is not is a diagnostic, never thrown at the act. ⭐ The
  line is signed with the institution's name; the frame has no speaker **and no
  command id**, which would tell who gave the verdict. `key` names what is told, and
  is told once: a line the ring still holds is not said again, and an inbox that has
  the entry is not sent another.
- **How a line reaches a follower** is theirs to set (`notify level <feed>`):
  `quiet` stamps `attention:quiet`: the channel's own pane and count show the
  line and the terminal does not print it. `notify forward <feed> on` files the line
  in their inbox as well, away or not ([social-graph.md](./social-graph.md)).


## Membership ≠ subscription

*Membership* is eligibility — may I read the subject at all (its readers)?
*Subscription* is reception tuning — am I listening, and am I muted?

| Concern | Where it lives | Who reads it |
|---|---|---|
| Membership | the subject path's readers (`title readers`); `AdHocChannel.members` (ad-hoc) | `audienceFor` / `visibleChannels` / posting, via `SubjectApi` |
| Subscription | `SubjectSubscriberMixin` on the Avatar, per subject PATH | `audienceFor`, `chat join` / `leave` / `mute` / `unmute` |

The chat-facing `{ tunedIn, muted }` maps onto the subject's `{ followed,
mutedSurfaces }` (`muted` ⇔ `'open-chat'` in `mutedSurfaces`); a subject
you may read is followed by default, so a party member hears the party's
chat without `chat join`; a feed whose row says `follow: joined` is not
(§ Feeds). `level` and `forward` sit on the same stored choice.

## `ChannelCatalogue` — the chat runtime chokepoint

A singleton at `/platform/idea/catalogue/ChannelCatalogue` holding only
runtime state: `byHandle` (the ad-hoc registry) and `history` (per-channel
FIFO rings, `chat.historyCap`, keyed by a subject's path or an ad-hoc
handle; lost on restart). It resolves a channel through `SubjectApi`
(`resolveFor`), lists the subjects you may read with a chat lit
(`visibleChannels`), computes `audienceFor` (online avatars who may read the
subject, tuned in and not muted), posts (`postToChannel`), lights a chat
(`attachChat`), sets anonymity (`setAnonymity`), reads history for a reader
(`historyFor`) and promotes a group DM (`promoteAdHoc`). `ChatApi` is its
thin gated facade (`ChatLogic` the HMR-able logic singleton).

⭐⭐ **A channel's live members are a record** (the forums audit fix wave):
`present` (who is in the world, by player id) and `tunedIn` (path →
members in the world who are tuned in and read it) are kept by the
events that change them — `PlayerLoggedOut` strikes a person from each
(a dropped line stays: the body stands until it signs out), and
`setSubscription` (a join, a leave, a mute) moves one record. ⭐ **Signing
in asks no channel anything** (#399): `PlayerLoggedIn`/`PlayerReconnected`
write one numbered entry in a list of the last 500 arrivals, and a record
takes account of those it has not seen when it is next **read** (a post,
`@here`, `chat who`), asking the read rule of them alone; one further behind
than the list is built again. So a sign-in costs the same however many
channels there are. `sharesChannel` first catches the live records up on the
two people it is asked about. The taps are armed in `onCreate` (the catalogue is
warmed at boot, before anyone signs in). A record is built once, at its
channel's first read, from `present`, and DROPPED by two events (the
/finalize audit, P35): `ReadersChanged` — from the one writer of a readers
setting — drops every record at or under the path, and `SubjectChanged` —
from `SubjectCatalogue.forget`, which every subject write and delete reaches
— drops the subject's own; the next read builds it again. So a reader a
holder admits later (`title readers … allow`, at the subject or a folder
above) is on the record at its next read, and a retitled, closed or deleted
subject keeps no stale one. `audienceFor`, `membersFor` (Chat mode's list)
and `@here`/`@channel` read the record — the read rule asked of its members
only, never `PlayerApi.getAllAvatars()`. `sharesChannel(a, b)` asks whether
two persons are on one live record (both persons' own listings, the
smaller walked) — the person tooltip's third rung
([tooltips.md](./tooltips.md)). A line's rings are indexed beside its author
(`lineRings`), so naming, editing or retracting one line reads its own
ring.

## Posting — `postToChannel`

`ChannelCatalogue.postToChannel(speaker, channel, body)` is the single
audience-fanout chokepoint for persistent channels. The shape:

0. Ask the subject first: the speaker must be one of its readers, and a
   closed subject refuses (`subject-is-closed`, with its pointer) — then
   the moderation question at the channel's node (`channel:<path>`).
   A feed refuses everyone but its holder (§ Feeds). All of it is
   `SubjectApi.mayPost`, asked of the surface.
1. Resolve audience via `audienceFor(channel)` — the channel's live
   record (above): the members in the world who are tuned in, the
   subject's read rule asked of each (a public path admits all; a private
   one per person, `AccessApi.mayReadAs`), kept when `!muted`.
1b. Stamp the message (`WikiApi.stamp`, `spoiler`; § Mentions) and wrap
   it in `Mml.msg` — the span an edit later amends.
2. Compose the speaker's self frame through `MessageApi.scene` so it
   picks up the standard `commandId` / `causingCommandId` attribution
   and the per-channel `meta.channelId` stamp.
3. Fan out to the audience. Scene's `toTarget` is single-recipient;
   chat needs N, so the post path emits per-recipient frames directly
   via `onMessage` with `audience:witness` tags and the
   same channel meta. **The manual witness + history frames also stamp
   `meta.commandId`** (read once from the ambient command context) — the
   self frame got it free from Scene, but the hand-built frames omitted
   it until the reactions build, which made chat posts un-correlatable
   client-side. With it, a chat post is a reactable act (scope
   `channel:<path>`); see
   [reactions.md](./reactions.md).
4. Append the line to the per-channel history ring **as a reader who is
   not its speaker sees it**, rendered for no viewer (forums W12b): a plain
   line by the name in full (`bare`), a line on a channel that permits
   anonymity by its handle — the ring never names someone a reader may not
   know, and a handle's line has no `speaker` in its payload either (sweep-2
   D231): who wrote it, and whether anonymously, is on the catalogue alone. (It held the speaker's own *You:* copy until W12b, so `chat
   history` called every line "You".)

⭐ **Chat mode opens a channel on its ring** (W12b): the inbound
`chat-history { requestId, channel }` (`backend/inbound/chat.ts`) answers
`chat-history-result { lines }` through `ChatApi.historyFor` — the read
`chat history` makes, so a non-reader gets `null` — and the client merges
the lines under what the session holds (`mergeHistory`: a line already
held by its act keeps your copy; the rest take their place by time). Asked
when a channel opens and again once the world is entered, so a reload is
not an empty room. A bounded read of one ring, never a scan; a line taken
back reads as taken back (the ring is amended in place). The record
layer's backfill now keeps its `tags` on the client too — a backfilled
chat line had lost its `channel:` tag and so its channel.

The reason for the split between Scene (self) and direct sends
(audience) is that `Scene` is built around the actor/target/peers
audience taxonomy; chat is a different topology (N named
subscribers, none of whom are room-peers of the speaker). Going
through `onMessage` directly keeps chat on the same
lone delivery chokepoint without abusing Scene's audience shape.

Ad-hoc posts are handled inline in `ChatPostController` —
they iterate the `AdHocChannel.members` set and emit one
`MessageApi.scene(speaker).toTarget(...)` per recipient (the cohort
is small enough that the Scene API fits cleanly), then append to
history. Same topic, same modality, same meta shape — the wire is
indistinguishable from a persistent channel post except for the
channelId being the short ad-hoc handle.

Every chat frame carries:

- `topic: 'speech.channel'`
- `meta.modality: 'verbal-esp'`
- `meta.channelId: string` (the subject's path for a subject's chat, the
  handle for ad-hoc)
- payload `{ channelId, channelName (the subject's title), speaker: StuffRef, text }`

The cockpit groups and routes by `meta.channelId`. Topic strings
stay channel-agnostic — the topic is the *kind* of event ("a chat
post"); the channel identity is metadata.

### ⭐ Which posts are private (broadcast-ready D8)

A post on a subject whose readers are private (the private frequency) and
on an ad-hoc group handle carries `privacy:private` beside its
`channel:<path>` tag, on the live frames and in the history ring; a public
subject's chat is a common band and stays in the clear. A terminal card filtered
to a private channel or handle is flagged `private` on its
`card-opened`/`card-touched`. Both are what a streamer's client redacts on
air — the server says which; the client never guesses from a topic.

## ⭐ Introductions — a post, a join, a login (species W6 + the 2026-12-16 ruling)

A channel introduces people to each other by `social.autoIntroduceChannels`
(on by default, `AcquaintanceMixin`'s): a reader who does not know you learns your
name, sourced `learned: 'channel'` ([belief.md](./belief.md) § Recognition
triggers). Three moments, ONE rule:

- **A plain post** introduces its speaker to the audience that takes the
  line (`--anon` never introduces).
- **A join** (`chat join` — any `setSubscription` that tunes in)
  introduces BOTH ways: the joiner to every audience member, by the
  joiner's setting; each member to the joiner, by the member's own.
- **Coming online** (`PlayerMixin.announceSessionPresence`, a fresh login, not
  a reconnect or a circle's return; fire-and-forget) is joining again every
  channel you JOINED — a stored subscription that follows it and has not
  muted it. ⚠ Not the channels followed only by default: the seeded
  public ones (`help`, the floor) would make everybody online known to
  everybody at every login, and a name is learned by an act.
- **Leaving does nothing** — no name is unlearned, no line.

The rule is `ChannelCatalogue.introduceTo(introducer, readers)`: the
readers are the audience (`audienceFor` — may read, tuned in, not muted),
less anyone who **ignores or blocks** the introducer; the introducer's
setting, a name to give and the already-known check are
`AcquaintanceMixin.introduceOnChannel`'s.

⭐⭐ **A join and a login push a name; a post is read** — so they keep two
rules a post does not need (the owner's 2026-12-17 rulings,
`introduceJoiner`):

- **No introduction crosses an ignore or a block in EITHER direction.** If
  a member ignores or blocks the joiner, neither learns the other from the
  join — the member's name is not pushed to the person they shut out. A
  post is unchanged: its readers receive the line, and only a reader who
  ignores or blocks the speaker learns nothing.
- **On a channel that permits anonymity, a join or a login introduces only
  people who have posted PLAINLY there** — they have shown their name on
  it. A participant who has only ever posted `--anon`, or never posted, is
  named to nobody by a join; their first plain post introduces them as
  any post does, and from then on a join names them too. A forbidding
  channel names every speaker anyway, so it introduces on a join as
  before. The fact is the introducer's own (`AcquaintanceMixin` —
  `notePostedPlainly` / `hasPostedPlainly`, persisted with the person and
  written only by the channel's fan-out; `introduceOnChannel`'s
  `onlyIfShownOn` asks it); ⚠ NOT a field of the subscription record,
  because a STORED record is what makes a channel one you joined, and a
  post is not a join. A joiner not in the audience (muted, or
tuned out) exchanges nothing. No visible line and no event — it is memory,
not news. Only a MISSING name is written (`recognizes` is an in-memory read
of a hydrated store, so the check costs nothing; each write is one
write-through record). A join costs one `audienceFor` (one readers question
per online avatar on a private subject, none on a public one) plus 2N
in-memory recognition reads; a login, one per joined channel. A channel
learning never overwrites a `met` or `told` record. NPCs are not in a
channel's audience, so they neither learn nor are learned here.

## Verb shape and the fallthrough flag

`chat` is one verb with two grammars. Management subcommands
(`chat list`, `chat join Help`, etc.) use the standard subcommand
shape; bare posts (`chat gossip hello`) use a flat `<channel>
<message>` shape on the same verb. The two share a single YAML
view by opting into the new **subcommand fallthrough** flag — a
small command-framework extension shipped alongside chat:

```yaml
# documents/cmd/social/gathering/chat.command-view.yaml
verbs: [chat]
controller: /platform/idea/cmd/social/gathering/chat/ChatPostController   # the bare post
validators:
  - /lib/command/validators/requiresAnimate
  - /lib/command/validators/requiresVerbalESP
fallthrough: true
subcommands:
  list:   { description: "List channels visible to you", controller: …/ChatListController }
  join:   { args: [{ name: name, type: string, required: true }] }
  leave:  { args: [{ name: name, type: string, required: true }] }
  mute:   { args: [{ name: name, type: string, required: true }] }
  unmute: { args: [{ name: name, type: string, required: true }] }
  who:    { args: [{ name: name, type: string, required: true }] }
  on:     { args: [{ name: name, type: string, required: true }] }
  history:{ args: [{ name: name, type: string, required: true }] }
  anonymity: { args: [{ name: name }, { name: setting, type: enum }] }
  posting: { args: [{ name: name }, { name: setting, type: enum }] }
  promote:{ args: [{ name: handle }, { name: new_name }] }
args:
  - name: channel
    type: string
    required: true
  - name: message
    type: string
    required: true
    greedy: true
```

The matcher's behavior — described in
[command-routing.md](./command-routing.md) under Phase 3a — is
two-stage: try to bind the next token as a subcommand from the
`subcommands` map (Phase 2); on `unknown-subcommand`, and only when
the verb declares `fallthrough: true`, fall through to bind tokens
against the top-level `args:` as a flat verb (Phase 3a). The flag
is opt-in; most subcommanded verbs (`measure`, `prompt`,
`settings`, `var`) want the `unknown-subcommand` error as their
failure mode and stay on the original behavior.

⭐ **One controller per subcommand** (controllers-are-io D9): every
stanza names its own `Chat<Sub>Controller` over `ChatControllerBase`
(`platform/idea/cmd/social/`; `join`/`leave` share the base's `tune`,
`mute`/`unmute` its `mute`), and the verb-level controller is
`ChatPostController` — the dispatcher clones it when no subcommand
matched (`model.subcommand` absent), so the bare post is that
controller's whole job (`channel` + `message` populated).

A subject's last word may not be a subcommand word of `subject`, `forum`
or `chat` (`SubjectCatalogue`'s `RESERVED_NAMES`, asked at `subject make`
and at a fork): the bare post is a fallthrough, and a subject named
`history` would be unreachable by its leaf.

## Promote — a group DM becomes a subject

`chat promote <handle> <name>` (D23): any member of the group DM makes
`/home/<you>/<name>` (the plain `subject make` — its refusals are
make's), lights its chat, and — in their own frame, as the holder — allows
each of the conversation's members to read it (`title readers`' allow, by
identity path). It is private, like your home; the conversation's members
can read it. The ad-hoc ring moves to the new path, the handle is
disbanded, and the catalogue posts the server's own line announcing the
promotion.

## Edit, delete and pins — a line by its gutter number (forums W5, D17–D19)

`chat edit <#> <message>` · `chat delete <#>` · `chat pin <#>` / `chat unpin <#>`
· `chat pins <channel>`. The controller resolves the gutter number on ITS
screen to the line's `commandId` (`Interactive.resolveGutter`); the act is the
catalogue's, through the person's own face (`SubjectSubscriberMixin.editChatLine`
… → `ChatLogic`, gated `FromMixin(SubjectSubscriberMixin) + SelfSubject(0)` →
`ChannelCatalogue`, gated to `ChatLogic`).

- **Reach is the ring.** A line must still be in its channel's history ring
  (200 lines, since the last restart): otherwise *"Line 12 is no longer in
  Floor's history."* No time window (owner). A gutter number that names no
  line at all reads *"There is no line 12 on your screen."*
- **Whose line** is the catalogue's private `lineAuthors` (`commandId` →
  identity path), filled in `fanOutPost` and `postAdHoc` and trimmed with the
  ring — so an `--anon` line is editable by its author and nobody else, and
  no payload ever names them. A group-DM line is a reactable act now (scope
  `channel:<handle>`), which is what gives it a gutter number.
- **A line is a `<msg>` span.** `fanOutPost`, `postAdHoc` and `Comms.tell` wrap
  the message in `Mml.msg`. An edit restamps the text (admission, the stamp,
  the `@here` question as a post), appends *(edited)* inside the span, and
  `RecordApi.amend` replaces the span in every stored copy and the buffer —
  each reader keeps their own `[Floor] Remy:` prefix; the ring is rewritten
  the same way and the prior text kept (`priorTexts`) for the ring's life;
  each owner's sessions get `line-retracted` with THEIR body. A new mention
  notifies; one taken out is not recalled; `@here`/`@channel` in an edit
  calls nobody.
- **Delete** is `RecordApi.retract` (its second admitted caller) + the ring:
  the line reads *retracted by its author*, replaced where it was delivered;
  a pin of it goes.
- **Pins** live on the subject (`surfaces['open-chat'].pins`: `commandId`,
  stamped text, `by` — absent for an anonymous line — the away `handle`,
  `at`, `pinnedBy`, `pinnedByName`), written by `SubjectApi.setChatPins` (the
  logic's own write, so a seat without the pen can pin). Who may: the pen at
  the channel's path, or a moderation seat whose reach covers it — the one
  `mayCallWhole` question `@channel` asks. Every copy carries the mark as
  `<msg pinned="true">` (the client draws 📌). A group DM has no pins.
  `chat pins` lists newest pin first, each by its number on the reader's own
  screen (`-` when it shows none).

## Mentions, references and the stamp (forums build)

A channel line and a `dm` are **stamped at write** under the `spoiler`
policy (`WikiApi.stamp` — [wiki.md § Two more entries](./wiki.md)): an
`@name` the writer knows becomes `<mention who="<identity path>">`, a
`[[…]]` or a bare web address a `<ref>` that only opens, and anything
else typed is text (#263). An `@name` two people answer to refuses the
line — *"Which Re? Remy (the Floor), Reese (Help). Write @Remy or
@Reese."*; a name nobody answers to stays as typed. The composer's
autocomplete sends its picks on the command's `fields` (`picks`), checked
against the same list. After the line's own gates pass, each person named
gets a notice — a toast if online (*"Remy mentioned you in #floor."*) and
an inbox entry — even in a muted channel (mute silences ambient lines, not
your name); a blocked sender reaches nobody; an anonymous line's notice
names no sender. A mention in a DM tells the DM's recipients (*"… mentioned
you in a direct message."*). **`@here`** (online tuned-in members, toast
only) and **`@channel`** (every loaded member, toast + inbox) are the
channel's holder's and its moderators' only — *"Only Floor's holder and
its moderators can use @channel."* The inbox itself is
[social-graph.md § The inbox](./social-graph.md).

A line that is refused (a first-hour account's link, an ambiguous name)
reaches nobody and notifies nobody; the Chat screen keeps it in the
composer with *"Your line is kept in the composer."*

**Chat mode** (the client's Discord screen — [client-shell.md](./client-shell.md),
[cockpit.md](./cockpit.md)) lists your channels in groups — Compact ·
Saxonberg Post · /forum · Your boards · Shared with you · Direct messages
(each channel in the first group it fits, *yours before the commons*) —
with an unread count (lines after your `chatReadAt`, not yours), a
mention badge (`@2`) and a feed's *read-only* mark; the stream shows who · time · the `<msg>`, each
line's hover menu sending the sheet's command (react · reply · edit ·
delete · pin/unpin); the inline composer sends `chat <path>`, or `dm` to who
the conversation is with (by `@<id>` while the roster shows exactly one person
by that name, else by name, which is how a contact who has signed out is
reached), with the message on `fields` (Enter sends, Shift+Enter a newline);
the member list is the `channel` subscription scope
([forums.md](./forums.md)). Opening a channel marks it read. ⚠ The
screen words (*No channels yet.*, *Pick a channel.*, *No one here.*, the
DM placeholder *Message Remy*, the badge) are **provisional** until the
owner's screen design session.

## The standing channel — Help

Help is the **Saxonberg Post's** — the saxonberg pack's subject at
`/world/saxonberg/post/channels/help` (`documents/post/channels/help.subject.yaml`: `path`,
`name`, `description`, `channel: true`), written by `PackLogic`'s subject
strategy as a `subject` document. ⭐ It moved off the platform's path in the
standing build (W4, D41; moderation-slate § 25a′ item 3): Help is a private
paper's section, citizens helping each other as the front line, so
viewpoint neutrality no longer binds it (the conduct floor still does). The
Post holds title to `/world/saxonberg/post/channels`, so its moderators
reach Help and nothing past it ([moderation.md](./moderation.md) § The
seat); its readers are that path's — public. The word `help` still names it
(its last segment).
A vanished file closes its subject; nothing is deleted. Global and Chat
were retired by the moderation go-live build.

## Deferred — see the chat slate

Chat ships its v1 core under this subsystem doc. The
[chat slate](../slates/engine/chat-slate.md) is **retained** for everything
in the design space that v1 deliberately defers:

- **Channel role overlay** (`post / invite / manage / moderate /
  admin`) — v1 carries a coarse `owner / admin / member` role on
  the backing Group, but no role-gated actions wire to it yet.
- **The channel config block** (`editPolicy`, `retention`) — sensible
  hardcoded defaults in v1; per-channel tuning waits. (Who may post shipped as
  `chat posting`, § Feeds.)
- ~~Edit / delete with "(edited)" markers~~ — shipped (forums build, §
  Edit, delete and pins); `editPolicy` (a time window) and a durable
  edit trail still wait (a chat edit's prior text lives only as long as
  the ring).
- ~~Mentions and the inbox~~ — shipped (§ Mentions); `@channel` reaches
  an away member who CHOSE the channel through the follower record
  (forums.md § Known gaps); a member by default only, and an away member
  of a private channel, wait for the person handle
  ([person-targeting-slate § 3](../slates/engine/person-targeting-slate.md)).
- ~~Pinned messages, announcement mode~~ — shipped (§ Feeds).
- **DM read marks on the account** — a DM's unread lasts the session
  only (the client's `chatView.dmReadAt`); deferred.
- **Notification fine-tuning** of an ordinary channel beyond mute / unmute —
  no `all / ambient / mentions-only` axis yet; a feed has a level.
- **Group-projected channels** — guild chat and zone chat. Party chat
  and the committee channel shipped as **bound channels** (§ Bound
  channels); guilds and zones-as-social still have no source, and the
  **cached derived set** is unbuilt. The moderation override (a person
  muted or banned at a channel node) shipped with moderation go-live — see
  [moderation.md](./moderation.md).
- **Directory / search** beyond `chat list`.
- **Cross-posting / channel bridging.**
- **Anonymity / pseudonymity** — shipped (§ `anonymity`); the two seams
  the presentation build left are in the slate.
- **Player-channel succession** beyond "owner leaves → auto-disband
  if no transfer." No mod-promotion, no abandonment GC timer.
- **`chat add <handle> <target>`** for ad-hoc cohort growth —
  promotion is the v1 path; the explicit-add vector is the
  consent-bypass shape sidestepped for now.
- **`chat name <name>`** to rename an ad-hoc channel without
  promoting it — out, to dodge naming politics.

All of these live in the slate's open design space and graduate
into this doc as they ship.

## History

- **The inbox build (2026-12).** Read-only channels, the two institutions'
  feeds, and a sign-in that asks no channel anything (#399).
- **The forums build (2026-12, `5d2cfc333f..a16104467e`).** #263 fixed
  (a tag typed mid-line crossed as markup); lines stamp mentions and
  references; the inbox and the toast; `chat edit|delete|pin|unpin|pins`;
  `@here`/`@channel`; the `channel` subscription scope (members, read
  marks); Chat mode on the client.
- **Subject retrofit (forums cycle-1, 2026-06).** Chat was retrofitted
  onto the shared **`Subject`** layer the forums build introduced. The
  `Channel` document shed its own `owner` / `groupRef` fields; identity
  (the mutation gate) and audience (the membership binding) now live on
  `Subject` (`Subject.owner` + `Subject.groupRef`), and a chat channel is
  one *surface* on a Subject (`Channel.subject` → `Subject._id`).
  `Channel` gained a `procedure` field (`'open'` cycle-1, `'ordered'`
  deferred — renamed from `'free'` / `'rules-of-order'` in Wave 6, when
  the forum organizer and the chat procedure were unified onto one
  ordered/open axis). Subscription state moved from a per-channel
  `PropertiedMixin` key (`chat.subscription.<channelId>`) to a
  **per-subject** store on `SubjectSubscriberMixin` (`{ followed,
  mutedSurfaces }`); `ChannelCatalogue.getSubscription` /
  `setSubscription` map the chat-facing `{ tunedIn, muted }` shape onto
  it and migrate any legacy key on first read. See
  [forums.md](./forums.md).


> ⭐ **`<spoiler>` is admitted here** (`tags: 'spoiler'`), and it is the
> only literal markup a conversation carries. Chat is where a spoiler
> gets blurted — a channel hears "the boss is a mimic" long before
> anybody writes the article — and only the *appetite* half of the
> reveal model applies: a chat line has no authored capability level,
> so there is nothing to gate, only something for the client to fold.
> Everything else escapes, because `<link>`/`<mention>` are affordances
> that ISSUE COMMANDS and `<speech>`/`<name>` are identity claims the
> composer emits on the server's authority. See
> [wiki.md](./wiki.md) § the tag policy.

---

## Related

- [messaging.md](./messaging.md) — the Scene composer, the lone
  `onMessage` delivery chokepoint, modality stamping,
  and `SensorMixin.filterMessage` (the reception gate that drops
  chat frames for implant-less recipients).
- [forums.md](./forums.md) — the `Subject` layer chat was retrofitted
  onto: identity + audience (`Subject.owner` / `Subject.groupRef`) and
  the per-subject `SubjectSubscriberMixin` subscription store a chat
  channel is now one surface on.
- [grouping.md](./grouping.md) — the `GroupApi` facade that chat
  consumes for channel-membership reads via the Subject's `groupRef`.
- [topics.md](./topics.md) — the `topic` documents, the source of truth
  for player-facing topic descriptors; `speech.channel` is
  authored as `documents/topics/speech/speech.channel.topic.yaml` in the platform pack.
- [command-routing.md](./command-routing.md) — Phase 3a and the
  `fallthrough: true` verb-level flag the chat verb relies on.
- [command-spec.md](./command-spec.md) — the author guide for the
  combined `subcommands:` + `args:` + `fallthrough: true` YAML
  shape, with `chat.yaml` as the worked example.
- [persistence.md](./persistence.md) — the `Document` track that
  `Channel` rides on; the `channels` collection alongside `groups`.
- [augmentation.md](./augmentation.md) — the baseline AetherImplant
  that makes the `'verbal-esp'` modality universal for players, so
  every chat channel is in-fiction "a frequency on your implant."

## Audience resolution across the sandbox boundary

`ChannelCatalogue.audienceFor` returns the **registry (field) avatar**,
always — even for a subscriber currently inside a circle. Comms are
seamless across the boundary, but the redirect belongs at the delivery
seam (`Avatar.handleMessage` forwards a parked body's frames to
whatever sockets its live vessel holds), not here: a recipient is also
the *viewer* every per-recipient MML name is lensed for, so putting the
vessel in the audience makes a field-context render read circle-
resident perception state, and one person entering a circle killed the
channel post for the whole channel.

The fan-out excludes the speaker **by identity path**, not by object.
Once the audience is field avatars and the speaker may be a vessel,
`a === speaker` stops meaning "the same human being" — a player posting
from inside their own circle received their own line twice, once as
"You" and once as a stranger. Expect this wherever a comparison means
*person* rather than *object*. See [sandbox.md](./sandbox.md).

### Wave 6 (client rebuild) — 2026-08-15

`Channel.procedure` renamed `'free'` → `'open'` and `'rules-of-order'`
→ `'ordered'`, unifying with the forum's organizer onto one axis (see
[forums.md § The four surfaces](./forums.md)). The chat SURFACE in the
client became a terminal that scopes the forum command line via
`cockpit cli --prefix`, rather than carrying an input of its own.

### The floor build — channels are subjects (2026-12)

The `Channel` record and its `channels` collection retired (dropped by a
data reset at deploy): a persistent channel is a subject document at a path
with its chat lit; its audience is the path's readers, not a group. `chat
make`, `chat disband`, `chat rename` retired; `chat promote` makes a subject
in the promoter's home readable by the conversation. A subject mints no
group, so `group list` hides nothing. Chat lines carry the subject's path
as `channelId` and `channel:<path>` as the tag; `channelName` is its title.
