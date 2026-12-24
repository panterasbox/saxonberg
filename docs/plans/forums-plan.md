# Forums and chat — implementation plan

Executes [forums-requirements.md](../requirements/forums-requirements.md) (agreed 2026-12-21). **Kind:** feature +
client. **Leads from:** kernel. It gives chat and posts their own screens (Chat = Discord, Post = Reddit), one editor
engine in two chromes, rich content on the wiki's one render pipeline, mentions with an inbox, the Reddit basics, chat
edit/delete/pins, the `/forum` commons — and closes #263 first. Seeds:
[forums-full-slate](../slates/platform/forums-full-slate.md) §§ 1, 2, 4, 6 and its reuse ledger ·
[chat-slate](../slates/engine/chat-slate.md).

Read order for a fresh build agent: this file's **Product gaps**, **Grounding**, **Plan-level decisions**, then the
wave you are on. Product is closed in the requirements; this file is engineering only.

---

## ⛔ Product gaps (P16) — for the owner, before the waves named

Each is something a person types, reads or sees that the requirements' surface does not give. None is decided here.
A wave marked *blocked on Gn* does the rest of its work and leaves that piece out until the ruling lands.

| # | gap | blocks |
|---|---|---|
| **G1** | **How `[[…]]` names anything but a wiki page.** The sheet shows `[[Votes Act]]` and `[[page]]` only. Goals list eight targets (thread, post, board, wiki page, help topic, person, law, bill). Needed: what an author types for each, and what happens when one name matches two kinds (a wiki page and a law both called *Votes Act*) — one wins, or it asks as `@Re` does. | W2 (all kinds but wiki page, a path, and the web) |
| **G2** | **Embeds an author writes.** Only `--quote` is on the sheet. The slate lists a poll, a help topic and a law provision as embeds; there is no syntax for placing one, no word on whether a reader votes in an embedded poll (*a reference only opens, never acts*), and no way for a player to ask a poll under a subject (`poll ask` answers only under the show — votes § 7 *Left*). | W9 (poll, law; the help embed too if it is author-typed) |
| **G3** | **Reacting to a post from the command line.** Drive step 18 reacts to a post; `react` names a line by gutter number (`--msg`) or a person (`--to`), and a post has neither. The screen must send a real command (bus primacy). Needed: the option that names a post, and its un-react. | W4 (saved reactions) |
| **G4** | **`mod delete` on a post.** Drive step 15 removes a post with a reason; `mod delete` takes a gutter number or `--report`, and `--entry` already means a moderation entry. Needed: how a moderator names a post, and whether a board's holder removing a post on their own board is the same command. | W4 (removal reason) |
| **G5** | **What a mention opens.** *A person's public card* — but `score <who>` reaches only someone near you or in your contacts, so a mention of anyone else has nothing to open. | W3 (the click; the mention and its notice ship regardless) |
| **G6** | **Who `@here` and `@channel` reach.** The ruling gives who may send them. Not given: the difference between the two, and whether either writes an inbox entry. On a public channel *every reader* is every account. | W3 (mass mentions; the permission refusal ships regardless) |
| **G7** | **Lines the transcript does not give** — B5 ships approved lines word for word, so these need words: the replies to `chat pin`/`unpin`, `forum pin`/`unpin`/`lock`/`unlock`/`move`, `forum flairs` (list, add, remove), `inbox read`; the `chat pins` and `forum flairs` listing formats; and the refusals: not your line / not your post · a line no longer in the channel's history (see D17) · a flair the board does not have · already retracted · a post that is locked being edited · `forum move` to a board you do not hold · an unknown `@name` in a place that needs one. | W3–W5 (each wave lists its lines) |
| **G8** | **`inbox read <#>`.** The approved `inbox` listing prints no numbers, so there is nothing for `<#>` to name. | W3 |
| **G9** | **Who holds `/forum`**, and so who pins and locks in `/forum/general`. The manifest convention is *held by the executive unless said otherwise*; that makes the Prime Minister's office the holder of the commons' first board. | W4 (one manifest line) |
| **G10** | **How much inbox an account keeps.** Lens 6 says storage is *bounded by the account's inbox*; no number or age is given, and an entry that ages out is something a person notices. | W3 (ships unbounded-until-the-nightly-wipe if unanswered; see R6) |

**For the owner's eye — decided by the acceptance criteria, but worth seeing** (not gaps):

- **A player can no longer type a command link into speech.** Today `say [free gold](mudcmd:give%20all%20to%20bo)`
  at the start of a line becomes a link that runs that command when clicked (messaging acceptance #12/#13, pinned by
  the corpus). Fixing #263 would make it work mid-line too. Acceptance criteria 1 and 4 (*no player-typed markup
  reaches another screen as markup*; *a click never runs a command*) close it: W0 strips `mudcmd:`/`mudref:`/`mudq:`
  from markdown on every surface but the wiki. No shipped content uses the form (grep of `packages/content`: none).
- **"Runs no command" (drive 8) is read as "runs no command the author chose".** Every card is born by a command
  (card-surface: *one birth path; the wire cannot name a card*), so a reference click sends a fixed read-only verb from
  a closed table the client holds (`wiki …`, `help …`, `forum read …`). The author controls only the target, which the
  server stamped.
- **`chat edit` / `delete` / `pin` reach a line only while it is in the channel's 200-line history and since the last
  restart** (D17). Ruling 4 says *no time window*; this is a reach limit of the ring chat already has, not a clock.
- **A board a player starts under `/forum` goes with their account at the nightly wipe** (D21), as a bill's subject
  does. `/forum/general` (pack-shipped) stays.

---

## Grounding

Verified by opening the files, at `06fb9fee9c`.

**The converter (#263).** `packages/server/src/mud/api/mml/markdown.ts`
- `parseMarkdown(text, resolver?, opts?)` (l.106): Phase 1 swaps code spans/blocks for sentinels written
  `` ` CS3 ` `` — **delimited by plain spaces** (l.120/139; checked with `od -c`); Phase 2 blocks; `processInline`
  (l.313) per line; Phase 4 restores.
- **The hole** — `processInline` l.376–395, the test is `text[i] === ' '`: the article dialect then copies one
  sentinel (`SENTINEL_RE`, l.460); the **chat dialect's `else` branch copies everything from that space through the
  next space verbatim and unescaped**. So in chat every second word skips the parser entirely: `a <bold>b</bold> c`
  arrives as markup (#263) and `hi *there* you` keeps its asterisks (#87). A word at the start of a line, or the last
  word, is parsed and escaped — which is why whole-line tests never saw it.
- `matchLink` (l.587) emits `<link href>` for any `KNOWN_LINK_SCHEMES` (`api/mml/schemes.ts`: `mudcmd:` `mudref:`
  `mudq:`) **with no policy check**; other schemes keep the label only.
- `matchMention` (l.634) stamps `<mention stuff-id>` through an injected sync `MentionResolver`
  (`api/mml/mention.ts`: `PerceiverMentionResolver` = the speaker's room; `ChannelMentionResolver` unused in
  production).
- `api/mml/tags.ts`: `KNOWN_TAGS`, `INERT_TAGS`, `TagPolicy = 'none' | 'spoiler' | 'inert' | 'all'`,
  `passthroughAllows`. A tag in `KNOWN_TAGS` must have a `flatten` entry (asserted by a test).
- Tests: `api/__tests__/mml.markdown.test.ts` (whole-line cases only), `mml.corpus.test.ts` (**pins the chat path
  byte for byte, including the defect** — rows `mixed **bold** …`, `a [label](mudcmd:look%20x) link`,
  `an [external](…) link`, `[nested [brackets]](mudref:abc)`), `mml.longform.test.ts`.

**Every consumer of the conversion** (`grep -rn markdownToMml packages --include=*.ts`, tests excluded):

| # | site | policy today | surface |
|---|---|---|---|
| 1 | `lib/message/Vocal.ts:184` | `none`, perceiver mentions | `say`, `tell`, `whisper`, NPC speech |
| 2 | `lib/social/Soul.ts:179` (`renderFreeForm`) | `none` | free-form emote (`:text`) |
| 3 | `platform/idea/cmd/social/speech/BroadcastController.ts:107` | `none` | `broadcast` |
| 4 | `lib/comms/Comms.ts:320` | `spoiler` (`CHAT_SPOILERS`) | `dm`, group DM |
| 5 | `platform/idea/catalogue/ChannelCatalogue.ts:348` (`fanOutPost`) | `spoiler` | a subject's chat |
| 6 | `platform/idea/api/ForumsLogic.ts:188, 230, 276, 311` | `longForm` + `inert` (`FORUM_DIALECT`) | thread, reply, claim, edit |
| 7 | `platform/idea/WikiRenderer.ts:155` | `longForm` + `all` | the wiki, at read time |

`Release.body` (`lib/press/Release.ts`) is stored MML but neither `PressLogic` nor `FloorLogic` calls the converter —
the build finds where a release body and a bill's text are converted (or stored raw) before W9.

**The pipeline.** `platform/idea/WikiRenderer.ts` — a singleton `Idea`, `render(body, opts)` (l.134): parse → 
`expandSnippets` → `resolveLinks` (`[[Page]]` → `<link href="mudcmd:wiki …">` or a redlink running `wiki create`) →
`resolveComponents` (`/lib/wiki/components/<tag>` by `StuffApi.resolveExport`) → gate (ceiling deletes, appetite tags)
→ emit. The reader is derived from `ExecutionContextApi.getActingAuthor()`, never passed. Gated `RenderCallers` =
`WikiControllerBase` subclasses + `FromTemplate(WikiRegistry)` (l.117). Types in `lib/wiki/render.ts`. Reached through
`WikiRegistry.renderer()` (l.499) and `WikiRegistry.renderFor` (l.474); `api/wiki.ts` (`WikiApi`) exists with
`excerpt`, `listingAt`, `sourceAt`, `pageAbout`. ⚠ `lib/wiki/components/help.ts` **already exists** and takes
`verb="…"`; build-2 is reshaping it to one prop, the help id.

**Forums.** [forums.md](../subsystems/forums.md) is accurate. `lib/forum/Entry.ts` (`forum_entries`): `subject`,
`organizer`, `parent`, `relation`, `author` (the playerId), `title`, `body` (**MML, converted at write; the typed
markdown is not kept**), `editedAt`, `promotedTo`, `state: 'active' | 'locked'`, `up`, `down`. `ForumsLogic`:
`postThread`, `reply` (refuses a locked parent with a bare `Error('That thread is locked.')`), `attachClaim`,
`editBody` (records `entry-edited` with `data.priorBody`), `castVote`, `readBoard`, `readThread` (loads every entry of
the board and walks parents — an entry has no thread field), `sortEntries` (`new`/`top`/`hot`/`controversial`).
`ForumEvent` kinds include `thread-locked`, which nothing records: **no code locks a thread today.**
`ForumSubscriptionRegistry` projects four scopes (`subjects`, `index`, `board`, `thread`) per viewer; both sides read
`FORUM_SCOPE_KINDS` from `@saxonberg/types`. Controllers: `platform/idea/cmd/social/gathering/forum/` (11 files),
view `content/platform/cmd/social/gathering/forum.yaml`.

**Subjects.** `SubjectLogic.make` (l.130): `pathFor` takes `/…` as typed or a bare name into the home — **no `~`
expansion**; refuses `subject-no-pen` unless `DocumentApi.mayWrite(actor, path)`. No `/forum` title claim exists
(`packages/content/platform/pack.yaml` `requires.title`), which is the walked refusal. `Subject.children` is `holder`
or absent. `ParcelApi.subdivide(childPath, parentExtent, owner, …)` and `ParcelApi.grant(claim)` exist; `ownerOf` is
longest-prefix, so a child parcel's holder — not the parent's — holds the pen under it. `parcels` and `users` are
`reset: wipe`; `documents` is kept except rows with `data.wipedWithAccounts`.

**Chat.** [chat.md](../subsystems/chat.md) is accurate. `ChannelCatalogue.fanOutPost` composes
`[${channelName}] You: ${safeBody}` / `… ${speakerName}: ${safeBody}` and stores each reader's own rendering; the
audience is **online** readers who are tuned in. The 200-line ring per channel is in memory and lost on restart. A
line's durable copies are per-owner rows in `player_frames`, found by `commandId`. `RecordApi.retract({commandId},
body)` (`RecordLogic.ts:397`, gated to `ModerationLogic`) replaces the **whole** body of every copy and returns the
owners; `ModerationLogic.retractLine` (l.1174) also calls `ChannelCatalogue.retractLine` and sends `line-retracted
{commandId, body}` to those holders' sessions. The gutter number is the per-session `frameId`;
`ReactionRegistry` maps the last 256 reactable frames per session to `commandId` (`gutterRing`, l.103). `Mml.msg`
exists and the client renders `<msg>` as a pass-through region marker; nothing composes it today.

**The link refusal.** `ModerationLogic.automodRefusalImpl` (l.685) returns `automod-new-account-link` when a
first-hour account's text matches `LINK` (l.646 — a scheme, `www.`, or a bare domain). `[[Votes Act]]` does not match.

**Attention.** `SocialApi`/`SocialLogic` is the attention layer ([social-graph.md](../subsystems/social-graph.md));
`NotifyPolicyMixin` on `Character`. There is **no toast in the client** — a `NotificationQueue.tsx` stack was removed
on purpose for presence (social-graph.md § Client surfaces); the requirements bring a toast back for mentions and
replies. `CommsMixin.heldInbound` holds aether frames a **loaded** person cannot take; it does not serve an offline
account. `PlayerLogic.ts:424` already tells a *"While you were away…"* line at login.

**Per-account storage that exists.** `SubjectSubscriberMixin` (`lib/forum/SubjectSubscriber.ts`, composed on `Avatar`
only) keeps `_subjectSubscriptions: Record<path, { followed, mutedSurfaces }>` on the avatar's snapshot
(`holder_snapshots`, wipe); its header expects it to grow (*notification prefs, per-surface settings, digests*).
`DocumentLogic.saveMapImpl` (l.783) files a per-player document under `/home/<key>/map/…` through a transport gated to
one logic; `saveStreamRecordImpl` (l.1090) is the same idea as a **rails table per kind**. `client-state-write`
(`backend/inbound/clientState.ts`) saves the whole avatar on every write.

**The client.** `layouts/ModeStage.tsx` (`CONFIG` per mode; `chat: { panel: 'subjects', focal: 'subject' }`),
`components/ForumView.tsx` (978 lines; `submit` at l.336 calls `setBody("")` unconditionally — the lost-reply bug),
`components/social/SubjectRail.tsx` · `SubjectHeader.tsx` · `TunedRail.tsx`, `components/govern/*`,
`lib/templates/chatTemplate.tsx`, `components/CommandBar.tsx` (`ComposeArea`, l.185 — the `compose` prompt's
textarea, *open in editor* stubbed at l.1070), `components/MmlRenderer.tsx` (`link` → `commandForLink` issues the
command, l.171/689; `mention` highlights when `stuff-id` is the viewer's, l.591), `store/forumActions.ts`,
`services/websocket.ts` (`sendCommand(text, { fields })`; a `dispatch-response` per session, l.1129). Modes:
`COCKPIT_MODES` in `packages/types/src/index.ts:5267` (`chat explore watch build govern`), read by
`CockpitModeController` and `SaxonbergClient`. Dependencies: React 18, Zustand, styled-components, Monaco; **no
rich-text editor**.

**In flight.** build-2 (`origin/reqs/cms`, requirements only, no plan yet): one reading card for `wiki` and `help`
with Back, the public `/wiki/…` route, the help-topic component with one prop. Its requirements name this build as
owner of the tag-policy table, mentions, `[[link]]` resolution and the embeds. No other sibling branch's
requirements or plan mentions forums, chat, inbox or mentions.

---

## ⭐⭐ New substrate

| # | thing | kind | ledger row |
|---|---|---|---|
| N1 | `rich` in `TagPolicy`; the policy table grows two columns (stamped references, embeds) | vocabulary, in `api/mml/tags.ts` | *rendering a body* — generalizes; `inert` deleted |
| N2 | `<ref>` — the reference tag that only opens | one `KNOWN_TAGS` entry + flatten | *a clickable that opens* — genuinely new tag: `<link>` issues the command in its `href`, which is the thing a reference must not do. Searched `tags.ts`, `MmlRenderer` |
| N3 | `Reference` | value class, `lib/wiki/Reference.ts` | *a clickable that opens* — the kind vocabulary, the target, the label; builds its `<ref>` node |
| N4 | `WikiRenderer.stamp` + `WikiRenderer.renderStamped`, faced by `WikiApi.stamp` / `WikiApi.renderStamped` | two methods on the existing renderer, two statics on the existing Api | *rendering a body* — reuse; no new class |
| N5 | `quote` | pipeline component, `lib/wiki/components/quote.ts` | *edit history* + § 2's quote embed — genuinely new component (the directory is the registry) |
| N6 | `notice` and `draft` | two document kinds, `content/kinds/` | *unread / drafts / inbox* — genuinely new; documents, not collections (D13) |
| N7 | `DocumentApi.saveHomeRecord` / `stampHomeRecord` / `readHomeRecords` | one transport with a rails table per kind | generalizes `saveStreamRecord`'s shape to the home; `saveMap` is its older single-kind sibling (C6) |
| N8 | `InboxSource` | subscription source, `platform/idea/source/` | *unread / drafts / inbox* — a new kind of state is a new source (subscription.md) |
| N9 | the `inbox` view + two controllers | command | the sheet |
| N10 | a `channel` scope on `ForumSubscriptionRegistry` | one scope kind | reuse — the registry, its index and its diff |
| N11 | `RecordApi.amend` | one static beside `retract` | *retraction* — generalizes: replace the message span, keep each reader's own prefix |
| N12 | the editor engine (TipTap/ProseMirror) and its two chromes | client | slate § 1 — genuinely new; the client has only Monaco and a textarea |
| N13 | `Toast` | client primitive | *mentions notify* — the delivery is an ordinary frame; only the rendering is new |

**Not new, by decision:** no `InboxApi`, no `MentionApi`, no inbox mixin, no read-marks mixin, no drafts Api, no Mongo
collection, no new module category, no new exported helper, no new global event, no new wire push type.

### The per-item check (P10–P13, P17)

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 not a synonym | P13 on the host whose sentence it fits |
|---|---|---|---|---|
| N1 `rich` | n/a — a four-word engine vocabulary beside its three siblings | callers pass a policy; nothing branches on surface | replaces `inert`, which is deleted | `tags.ts` is *what each surface admits* |
| N2 `<ref>` | n/a | the client opens by `kind` from one table; no caller picks a command | not `<link>`: a link carries a command, a ref carries a target | the MML grammar |
| N3 `Reference` | the kinds are engine vocabulary: each needs a client open path, so a pack cannot add one with rows (C5) | `Reference.toNode()` is the one builder | — | *how one thing points at another in prose* |
| N4 stamp / renderStamped | n/a | each surface passes its policy; the renderer never asks which surface called | `stamp` is the write half the wiki never had (it converts at read); `renderStamped` is `render` minus stages 1–3, sharing the walk | the renderer's sentence is *the article render pipeline and the one gate* |
| N5 `quote` | n/a | — | not `blockquote`: it carries whose words and which version | `lib/wiki/components/` |
| N6 kinds | yes — documents | — | `notice` is not `heldInbound` (a loaded body that cannot hear, replayed as typed); `draft` is not client state (D13) | a home's records |
| N7 home transport | — | the rails table decides the path; callers never build one | `saveMap` is the same job for one kind — logged C6, not copied a third time | `DocumentApi` transports |
| N8 `InboxSource` | — | — | not `ClientStateSource` (a keyed UI store) | a source |
| N10 `channel` scope | — | — | not a new source: same registry | the forum registry already projects per viewer |
| N11 `amend` | — | — | not `retract`: retract replaces the whole body with one line for everyone; amend replaces one span and keeps each copy's prefix | `RecordApi` — the one write across owners |

**P17.** No new global event. Forum changes ride the existing `ForumEventFired` through `recordEvent` (new kinds
only). A notice goes to **one** person: a frame to that body plus `SubscriptionApi.poke(InboxSource, holder, …)`.
A chat edit goes to exactly the owners `amend` returns, on the existing `line-retracted` envelope. Presence for the
member list reuses the four presence events `SocialLogic` already taps, as a poke.

---

## ⭐⭐⭐ The surface, by kind

### The shared renderer and its entry points

**The renderer is `WikiRenderer`** (`platform/idea/WikiRenderer.ts`), reached through **`WikiApi`**. It keeps its name
this build (build-2 is editing around it in parallel; a rename is C6). Three entry points:

| entry | when | who calls | does |
|---|---|---|---|
| `WikiApi.stamp(source, opts)` → `WikiRenderer.stamp` | **write time** | `ForumsLogic`, `ChannelCatalogue`, `CommsMixin`, and (W9) the press and bill writers | parse under `opts.policy` (`rich` = article dialect, `spoiler` = chat dialect) → walk **text nodes** resolving `@name`, `[[…]]`, bare `http(s)` URLs and `opts.picks` into `<mention>` / `<ref>` → place `opts.quote` → serialize. Returns `StampAnswer` |
| `WikiApi.renderStamped(body, opts)` → `WikiRenderer.renderStamped` | **read time**, per reader | `ForumSubscriptionRegistry`, `ForumsLogic` (the CLI read), W9's readers | stages 4–6 on already-stamped MML: resolve the policy's embeds, gate spoilers for the derived reader, emit |
| `WikiRenderer.render(body, opts)` | read time | the wiki (unchanged) | stages 1–6, policy `all` |

```ts
// lib/wiki/render.ts
interface StampOptions {
  policy: 'spoiler' | 'rich';
  /** Mentions the composer's autocomplete already resolved: the typed word and the person picked. */
  picks?: readonly { word: string; who: string }[];   // who = identity path
  /** `forum reply --quote`: the entry quoted, frozen as it stands now. */
  quote?: { entry: string };
}
type StampAnswer =
  | { ok: true; body: string; mentions: readonly string[]; mass: 'here' | 'channel' | null; hasLink: boolean }
  | { ok: false; reason: 'mention-ambiguous'; facts: { word: string; choices: readonly MentionChoice[] } };
```

- The **writer is derived** (`ExecutionContextApi.getActingAuthor()`), like the reader — never a parameter.
- `stamp` never notifies. It returns who was mentioned; the surface that owns the write notifies after its own gates
  pass (moderation, lock, the link refusal). A refused line mentions nobody.
- Resolution is injected the way `resolveLink` is today: `WikiRegistry` builds the two resolvers (mention candidates
  from the writer's `peopleKnownAs`, references from each kind's own catalogue) and hands them to the renderer, so the
  renderer imports neither forums nor the social layer.
- A typed `<mention>`, `<ref>` or `<quote>` is **escaped** under `spoiler` and `rich` — the passthrough set never
  admits them — so the only way one exists in a stored body is the stamp (drive 9).

**The tag-policy table** — one place, `api/mml/tags.ts`:

| policy | literal tags an author may type | references the server stamps | embeds resolved at read | markdown `mud*:` links | surfaces |
|---|---|---|---|---|---|
| `none` | — | the room's `@name` (`stuff-id`, as today) | — | stripped | `say`, `tell`, emotes, `broadcast` |
| `spoiler` | `spoiler` | `mention`, `ref` — inline | — | stripped | a subject's chat, `dm` |
| `rich` | the presentation set (today's `INERT_TAGS`, renamed `PRESENTATION_TAGS`) | `mention`, `ref` | `quote` · `help` (· `law`, `poll` on G2) | stripped | forum posts; W9: press releases, bill text |
| `all` | known markup + component candidates | — (`[[Page]]` resolves at read) | any component | kept | the wiki |

### Api statics

| static | on | gate | not P1/P12/P13 because |
|---|---|---|---|
| `stamp(source, opts): Promise<StampAnswer>` | `WikiApi` | `AnyOf(FromModule ForumsLogic, FromTemplate ChannelCatalogue, FromMixin CommsMixin` + W9's two writers`)` | the pipeline's write half; the renderer stays reachable only through its Api and registry |
| `renderStamped(body, opts): Promise<RenderResult>` | `WikiApi` | `AnyOf(FromTemplate ForumSubscriptionRegistry, FromModule ForumsLogic` + W9's readers`)` | `render` without the stages a stamped body has already had |
| `notice(recipient: string, notice: NoticeSpec): Promise<void>` | `SocialApi` | `AnyOf(FromModule ForumsLogic, FromTemplate ChannelCatalogue, FromMixin CommsMixin)` | the attention layer's job (ledger: *mentions notify → NotifyPolicy*); first parameter is an identity path, not a world object |
| `amend(key: { commandId }, span: string): Promise<AmendResult>` | `RecordApi` | `FromTemplate ChannelCatalogue` | N11 above |
| `saveHomeRecord(kind, ownerKey, leaf, data \| null)` · `stampHomeRecord(kind, ownerKey, leaf, { field, at })` · `readHomeRecords(kind, ownerKey)` | `DocumentApi` | per kind, from the rails table: `notice` → `SocialLogic`; `draft` → `SubjectLogic` | N7 above |
| `entryStanding(id): Promise<'stands' \| 'retracted' \| 'removed' \| 'gone'>` | `ForumsApi` | `FromModule('/lib/wiki/components/quote')` + `ForumsApi`'s own callers | the quote component must not show sealed text; it asks the entry's owner, not the store |
| `pin` · `lock` · `move` · `retract` · `history` · `setFlairs` · `react` statics | — | — | **none added**: they are methods on the person (below) forwarding to `ForumsLogic`, as `postThread` is |

No Api is added. `lint:object-verbs` stays at 0: nothing above takes a world object first.

### Mixin methods

| method | mixin (hosts) | reason |
|---|---|---|
| `peopleKnownAs(word): MentionChoice[]` | `AcquaintanceMixin` (`Character` — players and NPCs) | who a person can name is what that mixin is (*who knows whom*); an NPC knows people too. Read by the stamp. ⚠ The build reads [belief.md](../subsystems/belief.md) first: the names a person knows live in the belief store, and this method asks it — it keeps no second list |
| `inbox()` · `readInbox(which)` · `inboxDigest()` | `SubjectSubscriberMixin` (`Avatar`) | the mixin's own header names *digests*; forwards to `SocialLogic` as its forum verbs forward to `ForumsLogic` |
| `markRead(place, at)` · `readAt(place)` · `getReadMarks()` | `SubjectSubscriberMixin` | read position is subscription state beside `followed` and `mutedSurfaces` |
| `draftAt(place)` · `keepDraft(place, body \| null)` | `SubjectSubscriberMixin` | a draft is kept per place you are subscribed to write in; forwards to `SubjectLogic` |
| `retractEntry` · `entryHistory` · `pinThread` · `lockThread` · `moveThread` · `setFlairs` · `reactToEntry` | `SubjectSubscriberMixin` — the existing actor face | beside `postThread`/`reply`/`castVote`, same gate (`ForumsActorCallers`) |
| `editLine` · `retractOwnLine` · `pinLine` · `unpinLine` · `pinsOf` | `SubjectSubscriberMixin` → `ChatLogic` → `ChannelCatalogue` | beside the chat verbs it already forwards |

⚠ **P21 count.** That is about twenty methods and **one** persisted field (`_readMarks`) on a mixin that has ~15
today. They are one concern — *what this person follows, has read, is told, and is writing in the forums and chat* —
and all but `_readMarks` are one-line forwards, so the plan keeps one mixin. If the build finds real logic
accumulating in the mixin body, that is B1: stop and split, do not grow it.

### Value classes

- **`Reference`** (`lib/wiki/Reference.ts`) — `kind` (`thread · post · board · wiki · help · person · law · bill ·
  web`), `to`, `label`. `Reference.web(url)` admits `http:`/`https:` only and exposes `domain()`;
  `toNode()` builds `<ref kind to>label</ref>`. Built by the stamp's resolver.
- **`Subject`** (existing) gains `flairs()`, `pins()`, `withFlairs`, `withPin`, `withoutPin`, and a third `children`
  value.

### Documents, kinds and catalogues

| kind | path | written by | fields | why a document |
|---|---|---|---|---|
| `notice` (`filed: home-record`) | `/home/<key>/inbox/<time36>-<rand>` | `SocialLogic` via `saveHomeRecord` | `kind` (`mention · reply · followed · mass`), `from` (identity path, absent for an anonymous line), `place` (subject path, thread id or dm key), `placeWords`, `excerpt`, `at`, `readAt`, `wipedWithAccounts: true` | written while its owner is **offline**, addressed by owner path, read by one person — the per-player `map` precedent |
| `draft` (`filed: home-record`) | `/home/<key>/drafts/<sha of place>` | `SubjectLogic` via `saveHomeRecord` | `place`, `title?`, `flair?`, `body`, `at`, `wipedWithAccounts: true` | must survive a crash between avatar saves (acceptance: *never lost to … a restart*) |
| `subject` (existing) | — | — | **adds** `flairs: list`, `surfaces['open-chat'].pins: list`, `children: grant` | authored data on the document whose sentence it fits |

No catalogue: a home's inbox is read by prefix (`readHomeRecords`), newest first by the card key `at`.

### Fields, per host

| field | host | lands in (reset) | empty on |
|---|---|---|---|
| `source` (the markdown as typed) | `Entry` | `forum_entries` (wipe) | never |
| `thread` (root entry id; own id on a root) | `Entry` | same; new index `{ thread: 1 }` | never |
| `flair` | `Entry` (roots) | same | most — stored only when set |
| `pinnedAt` | `Entry` (roots) | same | nearly all — stored only when set |
| `retractedAt` | `Entry` | same | nearly all |
| `removed: { reason, entry }` (the moderation entry's number) | `Entry` | same | nearly all |
| `reactions: Record<glyph, string[]>` (reactor ids) | `Entry` | same | most — stored only when non-empty |
| `_readMarks: Record<place, number>` | `SubjectSubscriberMixin` → `Avatar` | `holder_snapshots` (wipe) | new accounts |
| `flairs`, chat `pins` | `subject` document | `documents` (kept; a player's `/forum` board is `wipedWithAccounts`) | most subjects |

Authored-data rule (P2 ⚠): these are fields something writes, empty until it does; each sits on the host whose
sentence it fits. None is a capability answering *no*.

### Retired

- `TagPolicy`'s `'inert'`; `FORUM_DIALECT`; `INERT_TAGS` (renamed `PRESENTATION_TAGS`, same members).
- The chat dialect's wide passthrough branch (`markdown.ts` l.386–394) and the doc paragraphs defending it
  (`markdown.ts` l.304–311, wiki.md § the tag policy's corpus warning).
- `Entry.body` written by a direct `Mml.markdownToMml` (four sites) and the two chat sites' direct calls — every
  policy-bearing surface goes through `WikiApi.stamp`.
- `ChannelMentionResolver` (`api/mml/mention.ts`) — never used in production; the stamp replaces its purpose.
- `SubjectRail` as the Chat mode's panel; `ForumView`'s board list, thread list and bare textarea (its argument lens
  stays — non-goal).
- The `compose` prompt's `<textarea>` (`ComposeArea`) — replaced by the inline composer.

### The command layer

Views in `packages/content/platform/content/platform/cmd/social/gathering/`; controllers one per subcommand over the
existing bases. Every controller is IO: it binds, calls one method on the actor, and renders the answer or
`this.refuse(context, answer)`. Reasons are rows (`content/platform/reasons/<code>.yaml`).

| command (the sheet's) | view | controller | calls |
|---|---|---|---|
| `chat <channel> <message>` | `chat.yaml` (unchanged) | `ChatPostController` | unchanged; the catalogue stamps |
| `chat edit <#> <message>` | `chat.yaml` + `edit` | `ChatEditController` | `actor.editLine(lineOf(#), message)` |
| `chat delete <#>` | + `delete` | `ChatDeleteController` | `actor.retractOwnLine(…)` |
| `chat pin <#>` · `chat unpin <#>` | + `pin`, `unpin` | `ChatPinController`, `ChatUnpinController` | `actor.pinLine(…)` / `unpinLine` |
| `chat pins <channel>` | + `pins` | `ChatPinsController` | `actor.pinsOf(channel)` |
| `forum post … [--flair <f>]` | `forum.yaml`, `post.options.flair` | `ForumPostController` | passes `flair` |
| `forum reply … [--quote <entry>]` | `reply.options.quote` | `ForumReplyController` | passes `quote` |
| `forum retract <entry>` | + `retract` | `ForumRetractController` | `actor.retractEntry(entry)` |
| `forum history <entry>` | + `history` | `ForumHistoryController` | `actor.entryHistory(entry)` |
| `forum pin` · `unpin <thread>` | + `pin`, `unpin` | two controllers | `actor.pinThread(thread, on)` |
| `forum lock` · `unlock <thread>` | + `lock`, `unlock` | two controllers | `actor.lockThread(thread, on)` |
| `forum move <thread> <board>` | + `move` | `ForumMoveController` | `actor.moveThread(thread, board)` |
| `forum flairs <board> [add <f> \| remove <f>]` | + `flairs` | `ForumFlairsController` | `actor.setFlairs` / reads `subject.flairs()` |
| `subject make /forum/<name>` · `~/subjects/<name>` | `subject.yaml` (unchanged) | `SubjectMakeController` (unchanged) | `SubjectLogic.make` grows the two paths |
| `inbox` | `social/people/inbox.yaml` (new; category `social`) | `InboxListController` | `actor.inbox()` |
| `inbox read [<#> \| all]` | `inbox.yaml` + `read` | `InboxReadController` | `actor.readInbox(which)` |

- `<#>` on the chat subcommands is the **gutter number**, as on `mod delete` and `react --msg` — resolved through the
  existing gutter ring to a `commandId`, never supplied by the client.
- New subcommand words `edit`, `delete`, `pin`, `unpin`, `pins` (chat) and `retract`, `history`, `pin`, `unpin`,
  `lock`, `unlock`, `move`, `flairs` (forum) join `SubjectCatalogue.RESERVED_NAMES` — the bare post is a fallthrough,
  and a subject named `pins` would be unreachable.
- Folder counts after: `forum/` 19, `chat/` 17 — under `lint:folders`' 25.
- ⛔ Not rows here because the sheet has no syntax: reacting to a post (G3), `mod delete` on a post (G4).

### Names — collision check

`rich` (free; `tags.ts` only) · `ref` tag (⚠ beside the `mudref:` scheme — different layer; the scheme is unused by
anything this build emits) · `Reference` (free in `lib/`; ref-shapes.md uses *ref* for field metadata, not a class) ·
`notice` kind (free; `MudlogApi` *notices* are a different word in prose only) · `draft` kind (⚠ `enroll` has a *draft
machine* in code, no document kind) · `InboxSource` (free) · `Toast` (free since `NotificationQueue` was removed) ·
`post` mode (⚠ *the Post* is also the Saxonberg Post, a newspaper, and `forum post` a subcommand — the mode name is
the requirements') · `amend` (⚠ `ModerationApi.amend` amends a moderation entry; `RecordApi.amend` amends a line —
different Apis, same English; if review dislikes it the alternative is `rewriteSpan`).

---

## ⭐⭐ A shared mechanism changed — the consumer census

**The mechanism:** the markdown → MML conversion (W0 narrows the chat dialect; W1 moves the policy surfaces behind the
stamp). Seven consumers, from the grep in Grounding. The drive touches each:

| consumer | drive step | checkpoint |
|---|---|---|
| `say` (Vocal) | 1, 2 | tag shown as text; `*there*` italic mid-line |
| `tell` / `whisper` (Vocal) | 1 — sub-check 1a | same two strings to one hearer |
| free-form emote (Soul) | 1 — sub-check 1b | `:waves <bold>x</bold> *hi*` |
| `broadcast` | 1 — sub-check 1c (staged: needs the extent) | same |
| `dm` (Comms) | 1 | same; plus a `[x](mudcmd:look)` typed mid-line arrives as the label only |
| a subject's chat | 1 | Help, second player |
| forum post/reply/edit/claim | 8, 9, 21 | renders; a typed `<mention>` is text; an **ordered** board's claim still renders |
| the wiki | 24 — sub-check 24a | `wiki` a page with a heading, a table, a `[[link]]` and a `<composition/>` — unchanged |

**Second mechanism: `Entry.body` is now rendered per reader at read time** (`renderStamped`). Its readers:
`ForumSubscriptionRegistry.projectScope` (board, thread), `ForumsLogic.readArgumentLens` / `readArgumentThread`'s
projection (`projectArgumentNodes`), `ForumReadController`'s CLI text, `editBody`'s `priorBody`, and the client's edit
box (which now opens on `source`). Drive 7, 21 and 24 cover the open board, the editor and the ordered board in
Govern.

**Third: `SubjectRail` leaves the Chat mode.** Its other readers: Govern uses `GovernRail` (untouched); the phone's
subject drill-down (`SubjectShell`) moves with it. Drive 24.

**A class that gains a field that changes where rows are found (P20):** none moves off rows. `Entry.thread` is new
on every row; nothing queries rows for it today.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Rendering: `WikiRenderer` (reused, two methods added). Escaping: the one converter
  (fixed in place). Opening: the `wiki`/`help`/`forum read` commands and their cards (reused; `<ref>` only picks which).
  Notifying: `SocialLogic` + an ordinary frame. Retraction: `RecordApi.retract` + `ChannelCatalogue.retractLine`
  (`chat delete` calls the same two, as the author). Edit history: `forum_events`' `entry-edited` rows (read by `forum
  history`). Reactions: `ReactionRegistry`'s tally (the entry keeps the summary). A subject anyone may start: `subject
  make` + the parcel pen. Per-account documents: the `map` transport. Read position: `SubjectSubscriberMixin`.
- **C2 — unifying or adding a head.** `rich` **replaces** `inert` — deleted in W1, no survivor. The stamp **replaces**
  six direct converter calls — the three `none` sites (`say`, emote, `broadcast`) keep calling `Mml.markdownToMml`
  directly and that is the intended line: they have no references to stamp. `Toast` does not bring back
  `NotificationQueue`: presence stays an inline line. **The family question** — `DocumentApi`'s per-kind transports
  (`saveMap`, `saveStreamRecord`, `fileAccessToken`, …): this build adds **one** table-driven transport for home
  records rather than two more named ones, and logs folding `saveMap` into it (C6). Two heads survive there until
  that pass.
- **C3 — generic names.** `notice` (an attention record — beside presence *notifications*, which are frames, not
  records); `Reference`; `amend`. Each checked above.
- **C4 — look-alikes after this build.** `<mention stuff-id>` (the room, perceptual) beside `<mention who>` (a person,
  by identity path) — one tag, two attributes, intended: a room mention is of a body you perceive, a chat mention of
  a person you know. `heldInbound` beside the inbox — intended (C1). `line-retracted` now also carries an edited body
  — one envelope meaning *this line's body changed*; its name is narrower than its job (C6).
- **C5 — deliberate divergence.** (a) The wiki converts at **read**; posts and chat stamp at **write** — the owner's
  ruling (*the server stamps the tag*), and a mention must resolve against who the writer knew then. (b) `Reference`
  kinds are a code vocabulary, not rows: each kind needs a client card to open. (c) Chat edits keep their prior text
  only for the ring's life (D18); the forum trail is durable.
- **C6 — fault lines for api-normalization-slate Part 8** (the build appends these): `WikiRenderer`/`WikiApi` now
  serve four surfaces and are named for one · `saveMap` folds into `saveHomeRecord` · `line-retracted` → a neutral
  name · `SubjectSubscriberMixin` holds DM read marks though a DM is not a subject · `ForumsLogic` throws bare
  `Error`s for *locked* and *argument board* where a `Refusal` is the convention (W4 converts *locked*; the rest is the
  pass's).

---

## ⭐ Owner rulings on the gaps and flags (2026-12-21: *"yeah this all sound fine"*)

- **G1** — a `[[title]]` matches across wiki pages, laws, boards and help topics; a prefix pins the kind
  (`[[law:votes-act]]`, `[[board:tavern-talk]]`, `[[help:chat]]`); a path works; one title matching two kinds asks which,
  as `@Re` does.
- **G1, after W2 (owner, 2026-12-21)** — a law link opens the law's board (*"Board is fine"*; no law reader verb).
  ⭐ **`[[bill:12]]` → `bill 12` (the Compact's legislature by default), `[[thread:6b29]]` and `[[post:7c31]]` →
  `forum read <id>` are links too** — built in W4. The ask-which words *"the board"*, *"the help topic"* are kept.
- **After W3 (owner, 2026-12-21)** — ⭐ G5: a mention opens **`score`** — the click sends `score @<id>`, MQL's existing
  anchor for one player anywhere. ⛔ **No MQL change and no change to the view's `scope:`** (owner: *"we only have a few
  anchors and you get there however you get there"*): `scope:` only orders where a BARE name is looked up. If the
  anchored form is refused, the fault is validation imposed downstream (the binder's perception filter `perceivedOf`, or
  an anchor that answers only loaded bodies) — find it and clean it up; never widen the scope list.
  ⛔ **Offline people are the person handle's** ([person-targeting-slate § 3](../slates/engine/person-targeting-slate.md),
  mql-anchors decision 21 — unbuilt): minted on demand from an identity, touches records only, bounded lookup, never a
  scan of all players. This build does NOT build it. Filing a notice to an identity path is a record write and is in
  scope; finding offline followers/members by scanning snapshots or a new reverse index is NOT — that fan-out reaches
  loaded people until the person-handle build. A mention of an offline person opens nothing until then. ⭐ A mention in a DM files a
  notice: *"Remy mentioned you in a direct message."* (toast + inbox, like the channel line). Both → W5.
- **After W4 (owner, 2026-12-21)** — ⭐ forum entry ids accept a **unique prefix of 4+ characters** and print short
  (`#6b29…`), as the transcript does; an ambiguous prefix asks which. ⭐ `react … --post` replies *"You react ;thank to
  #6b29."*; `--remove` *"You take back your ;thank on #6b29."* ⭐ W4's drafts stand: *"Reactions are not available on an
  argument board."* · 📌 the pin mark in the plain-text list · 💬 a free-form reaction's chip · *"Its flairs: none."*
  Short ids and the react lines → W5 (sent to the running agent).
- **After W5 (owner, 2026-12-22)** — ⭐ a short id comes from the **random end** of the entry's id (about 4–6
  characters), stored on the entry with an index on `forum_entries` (*"Short from the random end"*) — replaces W5's
  timestamp-prefix lookup. ⭐ A seat's post removal reads *"removed a post in tavern-talk"* in the public log. ⭐ W5's
  drafts stand: *"There is no line 12 on your screen."* · *"Group messages have no pins."* (replacing the reused pen
  refusal) · *"You react :<text> to #6b29."* · *"Which 6b29? #6b29a1 (tavern-talk), #6b29c4 (general). Write #6b29a1 or
  #6b29c4."* All → W7 step 0.
- **After W6 (owner, 2026-12-22)** — provisional UI words until the owner's screen design session: [☺] opens the emote
  picker · a **Back** button leaves the full editor · toolbar hover labels *Bold, Italic, Heading, Quote, Table,
  Mention* · Chat's composer placeholder *"Message #floor"*. ⭐ A refused send keeps its text with a line per kind:
  *"Your post / reply / line / edit is kept in the composer."* → W7 (post, reply, edit) and W8 (line).
- **After W7 (owner, 2026-12-22)** — provisional empty states: *"No posts yet."* (Create post beside it where you may
  post) · *"No boards yet — start one with subject make /forum/<name>."* ⭐ **`forum follow <board>` / `forum unfollow
  <board>`** join the sheet (a Follow button on the board header): *"You follow tavern-talk."* / *"You stop following
  tavern-talk."* — Home is what you chose. ⭐ A fourth board group **"Shared with you"** · a **Remove** button (holder or
  Constabulary) that asks for the reason and sends `forum remove <id> <reason>` · feed rows show the board's name, not
  its path. → W9.
- **After W8/W9 (owner, 2026-12-22)** — ⭐ embeds are typed **`{{kind:target}}` on a line of their own**
  (`{{law:votes-act/4.2}}` · `{{help:chat}}` · `{{poll:<path>}}`), in posts and releases; `[[…]]` stays a link; resolved
  per reader, *"not available to you"* when the reader cannot read it. ⭐ A poll embed shows the tally to everyone and
  vote buttons (sending `poll vote …`) to an eligible reader; quote/law/help embeds are read-only. ⭐ Bills: provision
  lines stamp `[[…]]` links and `@mentions` only — no headings or formatting, so the line diff stays honest (drive 24's
  acceptance read that way). ⭐ No press editor this build. ⭐ Provisional Chat words: *"No channels yet."* · *"Pick a
  channel."* · *"No one here."* · no pins → the strip hidden · DM placeholder *"Message Remy"* · mention badge *"@2"*; DM
  unread lasts the session (no account read mark). → W9b.
- **After the walk (owner, 2026-12-23)** — ⭐ in Chat mode a board/thread/post/law reference click **opens Post mode**
  on that board/thread; a command the player types shows its answer whatever the dock filter. ⭐ An empty Home reads
  *"You follow no boards yet."* Requirements decide, not a ruling: empty `/forum` boards list under /forum (drive 3).
- **After seeing it (owner, 2026-12-23)** — W11, the screen pass: ⭐ a tooltip on EVERY unlabeled control (▲ ▼, the
  score, ＋, react chips, Hot/New/Top, pin, lock, the rail) naming what it does and the command it sends; ⭐ a **person
  tooltip** on every name (chat lines, Post bylines, mentions; click → `score @<id>`): your relationship (contact label ·
  introduced · a stranger), public card facts, public standing, "new here" + account age — *"any of these are
  negotiable depending on performance. I dont want to slow the entire server down with tooltips"*; ⭐ the board/channel
  list shows only what you follow, with discovery in a separate **Browse** + **Search**; statutes leave the lists; ⭐ in
  Chat and Post the page takes the full width and the terminal is a **slim dock** under it, draggable taller; the card
  column only when a card is open; votes (rank) and reacts (expression) both stay — votes on the left rail, reacts as
  chips under the post.
- **G2** — embeds that ship: the quote, a law provision, a help topic. A poll embed shows an existing poll, and a reader
  votes from it. Asking a poll under any subject → the votes slate (§ 7 item 2), not this build.
- **G3** — `react <expression> --post <entry>`. ⭐ **And the saved reaction keeps the FULL emote** (owner: *"yes, keep
  the full emote"*): the reactor's identity path, the catalog word, its target if aimed, and the glyph. D15's
  `reactions: glyph → reactor ids` becomes a list of these records; the chips still group by glyph. Hygiene, the palette
  and instrumenting → [reactions-slate § Reacts vs emotes](../slates/engine/reactions-slate.md).
- **G4** — `forum remove <entry> <reason>`, for the board's holder and the Constabulary; `mod delete` stays chat's.
- **G5** — a mention opens the person's public card (name, handle, public standing), openable by anyone.
- **G6** — `@here`: online and tuned-in members, toast only. `@channel`: every member, toast plus an inbox entry. Both
  holder and moderators only.
- **G7** — the build drafts every missing line (pin/unpin/lock/unlock/move/flairs/`inbox read` replies, the `chat pins`
  and `forum flairs` listings, the ~7 refusals) in one block, and ⛔ **the owner reads it before W3 starts**. ✅ **Read and approved 2026-12-21** — the lines are in requirements § The transcript › *The G7 lines*; a lock freezes edits too.
- **G8** — the inbox listing is numbered (`1 ● Remy mentioned you in #floor · 2m`).
- **G9** — `/forum` is held by the Prime Minister's office (the manifest's executive); the PM pins and locks in
  `/forum/general` until moderators are seated.
- **G10** — the inbox keeps the last 500 entries; read entries older than 30 days drop.
- **P2-a** — one mixin (`SubjectSubscriberMixin`) carries the inbox, read marks and drafts.
- **P2-b** — `flair` and `pinnedAt` on `Entry`, accepted.
- **Flagged and accepted:** no command links in speech outside the wiki; a reference click sends a fixed read-only open
  verb; chat edit/delete/pin reach the 200-line ring since the last restart; a player's own `/forum` board goes with
  their account at the nightly wipe, `/forum/general` stays.

## Plan-level decisions

**D1 — #263 is fixed by deleting the wide branch.** The chat dialect copies a sentinel and nothing else, as the
article dialect does; the two branches become one. Phase 4's chat restore pattern is unchanged.

**D2 — player-typed `mud*:` markdown links are stripped to their label under every policy but `all`.** `matchLink`
takes the policy; `Mml.link()` (server-composed) is untouched. Decided by acceptance criteria 1 and 4.

**D3 — the corpus is re-recorded, deliberately.** `mml.corpus.test.ts` exists to fail when chat output changes; W0
changes it on purpose. Rewrite its header to say the corpus now pins the **fixed** behavior, re-record, and read the
diff row by row: every changed row must be explained by one of two sentences — *a word after a space is now parsed
and escaped like a word at the start of a line* (`mixed **bold** …` gains its emphasis) or *a `mud*:` link keeps only
its label* (D2). A row that changes for any other reason is a regression. Add the #263 rows.

**D4 — one renderer: `WikiRenderer`, three entries** (§ The shared renderer). Posts and chat **stamp at write** and
store stamped MML; posts are **rendered per reader at read** for embeds and the spoiler gate. Chat lines are not
re-rendered (a line carries no embeds, and its spoiler fold is the client's, as today).

**D5 — an entry keeps both `source` and `body`.** `source` is the markdown as typed (what the edit box opens on, what
a quote of *the version* shows in history); `body` is the stamped MML (the trust boundary — nothing typed becomes a
stamp after the write). `entry-edited` events carry `priorBody` **and** `priorSource`.

**D6 — a reference is `<ref kind to>label</ref>` and the client owns the open table.** `kind → verb` is a constant in
the client (`wiki <to>`, `help <to>`, `forum read <to>`, …; `web` opens a new tab with `noopener`, showing
`Reference.domain()` beside the label). The client re-validates a `web` target's scheme itself: the wiki's `all`
policy lets an author type a `<ref>` literally.

**D7 — mentions resolve to an identity path.** Order: a composer `pick` (validated: the writer must be able to name
that person) → an exact name the writer knows → a unique prefix. Two or more candidates → the whole line is refused
`mention-ambiguous` with the choices (the transcript's *Which Re?*); none → the `@word` stays text. Candidates are
people (players and Cast) from `writer.peopleKnownAs(word)`; an Extra never resolves. The stamp is
`<mention who="<identity path>">@Remy</mention>`; the label is a caption, frozen as typed (P31), and `who` is read by
two things — the notifier and the reader's own-name highlight.

**D8 — the notice path.** After a write's own gates pass, the surface calls `SocialApi.notice(recipient, spec)` per
mentioned person, per reply's parent author, per follower. `SocialLogic`: (1) drop if the recipient blocks the sender
(the recipient's `blocked` list — live if loaded, else `PersistableApi.storedField`); (2) drop a self-notice; (3)
`followed`: **one unread entry per thread** — if an unread `followed` notice for that thread exists, stamp its `at`
instead of filing another (the digest counts *threads*); (4) file the document, private from birth (a home's default —
P33); (5) if the person is loaded, send one frame (mention, reply: with the toast tag; followed: no frame) and poke
`InboxSource`. Mute is not consulted: a mention always notifies. An NPC recipient is skipped before (4).

**D9 — a notice frame is an ordinary frame.** Topic under the root presence already uses (`session.*`; register it
per [topics.md](../subsystems/topics.md)'s totality gate); a tag marks it toastable. The client's `Toast` shows
frames carrying the tag; the terminal shows the same line. No new envelope.

**D10 — the login digest** is one line composed by `actor.inboxDigest()` and told beside the existing *While you were
away* seat line in `PlayerLogic`; silent when nothing is unread.

**D11 — unread.** `_readMarks` on the subscriber: place → time. A **thread** is marked read by the server when a
`thread`-scope subscription for it is open and not paused (the client already says when a card is off screen) — at
open, on each delta delivered, at close. A **channel** the same way through the new `channel` scope. Counts: a
thread's *new* = entries with `thread` = it and `createdAt` > the mark (one indexed count per board listing, grouped
in memory); a channel's unread is **the client's arithmetic** over the frames it already holds, against `chatReadAt`
shipped on the subject record — the server pushes nothing per line. Mention badges come from `InboxSource`.
Marks ride the avatar's ordinary save; a crash loses at most the marks since the last one.

**D12 — drafts are documents, written by a request.** One inbound type `draft-write { place, body | null, title?,
flair? }` beside `client-state-write` (`backend/inbound/`), calling `holder.keepDraft(…)`; the client debounces
(2 s idle, and on blur/unload). A composer asks `draft-read { place }` once when it opens; no live push — the other
device fetches when it opens the same place. Sending clears the draft **only when the dispatch response is not a
refusal** (D20). ⚠ Guests have no home: `keepDraft` is a no-op for them and the composer keeps its text in memory.

**D13 — no new Mongo collection.** Inbox and drafts are documents under the home; unread is a field on the
subscriber's snapshot; reactions, flair, pins, lock, retraction and the removal reason are fields on existing rows.
Why not client state for drafts: `client-state-write` saves the whole avatar per write. Why not the snapshot for the
inbox: it must be written while the owner is offline (P24's general-door trap). Everything is in a store that is
wiped with accounts, or marked `wipedWithAccounts` — nothing kept mirrors something wiped (P6).

**D14 — home records are narrow writes (P24).** `saveHomeRecord(kind, ownerKey, leaf, data)`: the path is built from
the rails table (`notice` → `inbox/`, `draft` → `drafts/`), the leaf must match the kind's pattern, the kind is
pinned, the caller is the one logic the table names. `stampHomeRecord` sets **one field** inside the store's write
queue (the `AccessTokenStamp` shape, `DocumentLogic.ts:908`) — `readAt` on a notice, `at` on a coalesced one — and
never rewrites the document. `data: null` deletes one draft.

**D15 — reactions on a post.** The entry keeps `reactions: glyph → reactor ids`; add and remove go through a
per-entry serial queue in `ForumsLogic` that re-reads the entry inside the turn. The projection ships counts and
whether the viewer is among them — never the ids. Not wired to renown (forum votes are discovery-only; so is this).
The command form is G3.

**D16 — the Reddit basics, on the entry.** Pin = `pinnedAt` on the root (the board read sorts pinned first, then the
chosen sort). Lock = `state: 'locked'` + the existing `thread-locked` event; `reply` and `attachClaim` answer the
`Refusal('thread-locked')` whose row reads *Locked — no new replies.* Move = rewrite `subject` on every entry with
that `thread` (one `find`, one `saveMany`), allowed when the actor holds the pen at **both** boards and the target's
open forum is lit; votes and reactions travel (they key on the entry). Retract (author) = `retractedAt` set, `body`
and `source` emptied, the sealed text kept in an `entry-retracted` event's data (`priorBody`, `priorSource`) — the
append-only log is where courts read; the projection ships *retracted by its author*. Removal (moderator) = `removed:
{ reason, entry }`, same sealing through an `entry-removed` event; the projection ships *removed by a moderator —
<reason>*. Flair = a string on the root, checked against `subject.flairs()` at post. History = the `entry-edited`
events for the entry, oldest first, plus the current version.

**D17 — chat edit, delete and pin name a line by its gutter number**, resolved gutter → `commandId` → the channel
ring's frame. The catalogue keeps a private side map `lineAuthors: commandId → identity path` filled in `fanOutPost`
and `postAdHoc`, trimmed with the ring — because an anonymous line's payload names nobody, and its author must still
be able to edit it without the map ever reaching a client. A line outside the ring (older than 200 lines, or from
before a restart) is refused (the line is in G7).

**D18 — a chat edit replaces a span, not a body.** `fanOutPost` and `Comms` wrap the message in `Mml.msg(…)`.
`RecordApi.amend({commandId}, span)` replaces the inside of the first `<msg>` in every stored copy and in the write
buffer — each reader keeps their own `[Floor] Remy:` prefix — and returns the owners with their new bodies;
`ChannelCatalogue` rewrites its ring the same way, appends *(edited)* inside the span, keeps the prior text on the
ring entry (`priorTexts`), and sends each owner's sessions the existing `line-retracted` envelope with their body.
The edited text is stamped again (a new mention notifies; a removed one is not recalled). `chat delete` is
`RecordApi.retract` + `retractLine` with the author's wording (*retracted* — the exact words are the transcript's),
reached through a second admitted caller on `retract`'s gate.

**D19 — chat pins live on the subject.** `surfaces['open-chat'].pins`: `{ commandId, text (the stamped span), by
(identity path, absent if the line was anonymous), handle?, at, pinnedBy }`, written by the holder's own save or, for
a moderator without the pen, through `SubjectLogic`'s own write (the `fork` precedent). Who may: the pen at the
channel's path, or a moderation seat whose reach covers the channel's node — ⚠ **use the reach question `mod`
already asks** (`ModerationLogic`, the *line must have landed inside the seat's reach* check); do not write a second.
`@here`/`@channel` ask the same question. An ad-hoc DM has no path and no pins.

**D20 — a refusal keeps the text.** The composer sends through `sendCommand` and waits for that session's
`dispatch-response`; a refused status leaves the editor's content and draft in place and renders the envelope's
refusal line under the composer. Only a non-refused response clears. The link refusal's second sentence (*Your reply
is kept in the composer.*) is the client's line under the box, not the server's reason row.

**D21 — the commons.** `/forum` is a pack-shipped `subject` row (`content/subjects/forum.yaml`) with **`children:
grant`** and no surface lit, on a `/forum` title claim in the platform manifest (holder: G9). `SubjectLogic.make`: a
path that is a **direct child** of a subject whose `children` is `grant`, where a parcel row sits exactly at the
parent path → `ParcelApi.subdivide(path, parent, { the maker })`, then `SubjectApi`'s own write of the subject with
`open-forum` and `open-chat` lit and `wipedWithAccounts: true`, readers set **public in the same write** (P33). A
second commons — a guild's — is a row with `children: grant` on ground it holds (P25). `~` expands to the maker's
home in `pathFor`. `/forum/general` is `content/subjects/general.yaml` with its description line.

**D22 — the editor is TipTap (ProseMirror).** Confirmed on paper against MML: the schema is ours to define, and the
tag policy maps one-to-one — nodes `paragraph`, `heading` (1–3), `bulletList`/`orderedList` (nested), `blockquote`,
`codeBlock`, `table`; marks `bold`, `italic`, `strike`, `code`, `spoiler`; two inline atoms, `mention` and
`reference`, fed by the suggestion plugin on `@` and `[[`. **The editor's output is markdown**, not MML: a serializer
over that schema writes exactly the article dialect, and the server converts as it always has — so *the editor's
output is MML the same converter would have produced* holds by construction, and the command line stays equal to the
screen. A picked mention serializes as `@Name` and rides the command's `fields` side-channel as `picks`. The two
chromes are one `useEditor` with different extensions lists **over the same schema** (inline: no heading/table UI,
Enter sends; document: toolbar, title, flair, preview) — switching chrome moves the same ProseMirror JSON across.
⚠ **W6 opens with a spike whose acceptance is a test**: every row of `mml.longform.test.ts`'s markdown inputs that
`rich` admits round-trips `markdown → doc → markdown` byte-stable. If it cannot be made to pass, **stop and report** —
do not swap engines inside the build.

**D23 — preview is the real render.** The sheet has no preview command, so the document editor's preview is a
request, not a verb: `preview-render { source, policy }` → `WikiApi.stamp` then `renderStamped`, nothing stored,
nobody notified. Those are the same two functions the post takes, which is what makes *preview matches the posted
render* (drive 21) true rather than hoped.

**D24 — the modes.** `COCKPIT_MODES` becomes `chat post explore watch build govern` (the requirements' order);
`cockpit mode post` follows from the existing verb. Chat mode's stage: channel list · stream + composer · members.
Post mode's: board list · feed or thread. Both are new `StageConfig` panels in `ModeStage.tsx`; the terminal stays in
both as the strip it is under a full card. The phone keeps the shipped master-detail drill-down (`SubjectShell`'s
pattern) for both — list, then the one you picked.

**D25 — help embed.** The component is build-2's. If their reshape of `lib/wiki/components/help.ts` has merged when W9
starts, use it. If not, W9 changes that file to take one prop, the help id, updates the pack pages that use `verb=`
(B4 grep of `packages/content`), and tells build-2 by a note in `docs/plans/`.

---

## ⭐⭐ Host placement

| new thing | host | what it claims about the host's other composers | flag |
|---|---|---|---|
| `peopleKnownAs` | `AcquaintanceMixin` on `Character` | every character — player, Cast, Extra — can be asked who it knows by a name. True of all of them (an NPC is introduced to people) | none |
| inbox, read marks, drafts faces; `_readMarks` | `SubjectSubscriberMixin` on `Avatar` | every player follows, reads and writes subjects. Guests compose it too: their inbox and drafts are empty by construction (no home) and their marks die with them | **P2-a** below |
| `source`, `thread` | `Entry` | every entry has both | none |
| `flair`, `pinnedAt` | `Entry` | meaningful on **roots of open boards** only; an ordered board's spine and every reply leave them unset | **P2-b** below |
| `retractedAt`, `removed`, `reactions` | `Entry` | any entry, either organizer, may be retracted or removed; reactions on an ordered board's claims are refused (reputation-blind — the same rule that refuses votes there) | none — authored data |
| `flairs` | `subject` | meaningful when `open-forum` is lit | none — authored data |
| `pins` | `subject.surfaces['open-chat']` | already inside the surface it belongs to | none |
| `children: grant` | `subject` | any subject on ground with its own parcel row may be a commons | none |
| `stamp`, `renderStamped` | `WikiRenderer` | the wiki's renderer now serves posts, chat, press and bills | C6, name only |
| `lineAuthors`, `priorTexts` | `ChannelCatalogue` (runtime) | every channel line has an author and may be edited | none |

**No guard re-narrows a host.** The two honest questions:

- **P2-a — `SubjectSubscriberMixin` grows the inbox, read marks and drafts faces. Share of hosts that answer yes: every
  non-guest player (all of them use chat and the forums); guests answer empty.** It is on `Avatar` because an inbox is
  an account's and NPCs do not read one (requirements § Who carries it) — and `Avatar` is not the first place looked:
  the mixin, not the class, holds it. **Put to the owner:** is one mixin for *follows · read · told · drafting* right,
  or does the inbox want its own?
- **P2-b — `flair` and `pinnedAt` on `Entry` are set on thread roots of open boards only — a small share of rows**
  (every reply and every ordered-board entry leaves them unset). They are authored data on the row they describe, and
  the alternative is a second record per thread. **Put to the owner** because the rule says an accepted *no* is
  theirs.

---

## Convention conformance

- **Module categories.** Every new server file is an existing category: a value class in `lib/wiki/`, a component in
  `lib/wiki/components/`, a source in `platform/idea/source/`, controllers, command YAML, kind YAML, reason rows. No
  new Api, logic singleton, hook, decorator or free helper. `backend/inbound/` gains three handlers
  (`draft-write`, `draft-read`, `preview-render`) beside `clientState.ts` — the existing request shape.
- **Api ↔ Logic.** New statics forward to the existing logic singletons / the registry; module-private functions do
  the work (public-to-public self-calls trip `FromModule`).
- **Export discipline.** `Reference.ts` exports the class and its types. `tags.ts`/`markdown.ts` are in the sealed
  `api/mml/` subdir (pipeline internals may export functions).
- **Privacy.** `api/**` uses `#`; the catalogue's `lineAuthors` is TypeScript `private` (a Stuff behind the proxy).
- **Inter-Stuff methods only**; refusals are `{ ok: false, reason, facts }` or a thrown `Refusal`, worded by rows.
- **P3** — an unresolvable `@word` is a skip (stays text); an ambiguous one a refusal; a pick naming someone the
  writer cannot name is a refusal, not a silent drop; a notice to a blocked or missing recipient is a skip; a quote
  of a missing entry a refusal. Nothing is swallowed. **P4** — no pack code. **P5** — every rule above sits in
  `ForumsLogic`, `SubjectLogic`, `SocialLogic`, `ChannelCatalogue` or the renderer; controllers bind and render.
  **P6** — per the field table; all wiped with accounts. **P7** — nothing boots: kinds and reasons are rows read on
  use, `InboxSource` is stood up on first subscribe, the commons is found by the path named.
- **P22** — no shims: `inert` is deleted, not aliased; existing entries have no `source`/`thread`, and
  `forum_entries` is wiped nightly — the MR notes *reset `forum_entries` at deploy*. **P23** — the `/forum` holder
  cannot re-govern a granted board: longest-prefix title gives the child's holder the pen, and each board's readers
  are set at its own path at birth, so a readers setting at `/forum` never inherits into one. A test asserts both, at
  the setter and at the read. **P29** — a board under `/forum` hands its maker a pen in **public** ground: what that
  reaches (any document kind saved under `/forum/<name>/…`) is what a home already allows, minus privacy; bodies,
  offices and the crawl are fenced at their acts already (floor !857). The build re-checks one thing at the act: a
  `children: grant` value is honored only when a parcel row sits at the parent path, read at `make`, not when the
  document was saved. **P30** — the refusal under the composer rides the asking session's `dispatch-response`; a
  toast goes to the body (every session should show it). **P31** — D7. **P32** — a restart loses: the chat rings,
  `lineAuthors` and the gutter rings (so pre-restart lines cannot be edited, deleted or pinned — D17), ad-hoc DMs,
  the reaction registry's live tallies (the entry's saved summary survives), read marks since the last avatar save,
  and up to 2 s of a draft. Subscriptions repair by re-subscribing. **P33** — D8 (4), D21.
- **Lint gates.** `pnpm -C packages/server lint:family`, with attention on `lint:object-verbs`, `lint:lib-statics`,
  `lint:gates` (every new `FromModule` string), `lint:imports`, `lint:module-scope`, `lint:schema`,
  `lint:command-views`, `lint:view-keys`, `lint:one-word`, `lint:folders`, `lint:untitled` (the `/forum` claim),
  `lint:reachability`, `lint:mixin-clusters`, `lint:test-bootstrap`. Client: `pnpm lint`, the no-native-title gate.
  No ceiling may rise; a rise is a caller audit, never `@internal`.

---

## Waves

Each ends at a commit and is landable on its own. Gate per wave: `pnpm test:near`, the touched packages' own vitest,
`lint:family`, and `pnpm -C packages/types build` after any types change. `pnpm test` runs once, at code-complete.

### W0 — #263 (security; first, and landable alone) — ✅ DONE `5d2cfc333f`
> D1 + D2 as written; five corpus rows re-recorded, each marked with its reason. Decided in the wave: emphasis
> delimiters must hug their content (sentinel padding excepted), or `2 * 3 * 4` turned italic once mid-line parsed.
> Surprise: the wide branch also emitted `&` and `"` raw. The wire file `forums-markup.wire.test.ts` is written but
> never ran: build-1's `.env` has no `TOKEN_ENC_KEY`, so test-login answers 500. It runs at the code-complete drive.
- `api/mml/markdown.ts`: D1, D2. `api/mml/schemes.ts` unchanged.
- Tests: `mml.markdown.test.ts` gains **mid-line** cases — `a <bold>b</bold> c`, `hi *there* you`, `x **y** z`,
  `a ~~b~~ c`, `see @Name now`, `a [l](mudcmd:x) b`, a code span mid-line, a typed sentinel look-alike beside a real
  code span; `mml.corpus.test.ts` per D3; a wire test (`packages/wire`) for consumers 1–5 with a second player.
- Docs: wiki.md § the tag policy (drop the corpus warning's defect clause), message-rendering.md.
- **Accept:** drive 1, 2 and sub-checks 1a–1c green on the wire; every corpus row that changed is explained per D3.
- **Commit:** `fix(mml): a chat line is never markup the sender typed (#263, #86, #87)`.

### W1 — the policy table, `rich`, and posts on the pipeline — ✅ DONE `d0e7f92494`
> `TAG_POLICIES` table, `inert` deleted; `stamp`/`renderStamped` on WikiRenderer/WikiRegistry/WikiApi; Entry `source`+`thread` (`forum_entries` needs a reset at deploy); `ForumsApi.renderBody`; `Comms.tell` async.
> Decided: a live push names its reader as `opts.reader`; the holder reads spoilers at level 2; a bare spoiler stays a fold. Verified: types build, server + client tsc, `test:near` 485 files green.
- `tags.ts`: N1, the table, `PRESENTATION_TAGS`, the embed sets; delete `inert`.
- `lib/wiki/render.ts`: `StampOptions`, `StampAnswer`. `WikiRenderer`: `stamp` (no resolvers yet — presentation,
  spoilers, escaping), `renderStamped`. `WikiRegistry` + `WikiApi`: the two statics and gates.
- `Entry`: `source`, `thread` (+ `forum_entries.yaml` index and prose, `pnpm gen:schema`). `ForumsLogic`: the four
  write sites call `WikiApi.stamp({ policy: 'rich' })`, set `source`/`thread`; `priorSource` on edit;
  `readThread` reads by `thread`. `ForumSubscriptionRegistry` + `ForumReadController`: bodies through
  `renderStamped`. `ChannelCatalogue` and `Comms`: `WikiApi.stamp({ policy: 'spoiler' })`.
- Client: `ForumView`'s edit box opens on `source` (add to `ForumEntryRecord` for the author and the holder only).
- **Accept:** a post with a heading, a nested list, a table and a level-2 spoiler renders as before; a reader below
  the spoiler's ceiling does not receive it (assert on the wire payload); `grep -rn "'inert'" packages` is empty;
  census rows 6 and 7.
- **Commit:** `feat(forums): rich replaces inert; posts and chat stamp through the wiki pipeline`.

### W2 — references *(G1 ruled)* — ✅ DONE `f52113ae3d`
> `Reference` + `<ref>`; the resolver in `WikiRegistry` per G1 (wiki · law · board · help, prefixes, paths, `|label`, `reference-ambiguous` in the @Re shape). A law is its subject (`forum read <path>`, as Govern opens it) — no command shows a law's text; boards/laws resolve only when public. Thread, post, bill and person refs are not stamped (not in G1's list; person is W3). Wire file green on a booted world (drives 8-web, 9, 14).
- `Reference`, the `<ref>` tag (+ flatten: the label; `web` → `label (domain)`), the stamp's reference resolver in
  `WikiRegistry`: **unblocked** — a wiki page (`[[Page]]`, `[[Page|label]]`, the wiki's existing resolution), a path
  (`[[/forum/tavern-talk]]`), a bare `http(s)` URL. **On G1** — thread, post, board, help, law, bill by name.
- Client: `MmlRenderer` `ref` arm + the open table (D6); a `web` ref shows its domain. No `ref` ever reaches
  `commandForLink`.
- ⚠ Build check before coding the law/bill rows: find the command that opens a law's card (build-2's requirements say
  a law has one). If no read verb exists for a kind, that kind is a product gap — report it, do not invent a verb.
- **Accept:** drive 8 (the unblocked kinds), 9 (a typed `<ref>` and `<link>` are text), 14 (the link refusal fires on
  the URL; server side).
- **Commit:** `feat(forums): references that only open`.

### W3 — mentions, the inbox, the digest, the toast *(G5, G6, G7, G8, G10)* — ✅ DONE `40751dddbf`
> `<mention who>` via `peopleKnownAs` (belief store + self); notices are `filed: kept` documents (the paths build's kept transport IS N7 — no new DocumentApi statics), keeper SocialLogic; `SocialApi.notice`, `ModerationApi.reaches`, `InboxSource` (session sub), `inbox`/`inbox read`, digest at login, client `Toast`. Drives 10–13 green on a booted world.
> Open (reported): G5 click (no verb/lines for the public card); a dm mention files no notice (no words); offline followers/members are not found (no snapshot query); an unknown typed `@name` stays text, only a bad pick refuses.
- `AcquaintanceMixin.peopleKnownAs`; the stamp's mention resolver + `picks`; `<mention who>`; client own-name
  highlight on `who`.
- Kinds `notice`, `draft` (the kind file now; drafts used in W6); `DocumentApi` home transport (N7, D14) +
  `documents.yaml` prose; `SocialApi.notice` / `SocialLogic` (D8); the three notice producers — a mention (forum,
  chat, dm), a reply to your entry (`ForumsLogic.reply`/`attachClaim`), followed-thread activity (the thread's
  subject's followers, minus the author and anyone already noticed for this post).
- `InboxSource` + its row + `SUBSCRIPTION_SOURCES`; `inbox` view and controllers; `inboxDigest` in `PlayerLogic`.
- Client: `Toast`; an inbox store slice.
- The `@here`/`@channel` **permission refusal** ships (D19's question); their fan-out waits on G6.
- **Accept:** drive 10, 11, 12, 13; a blocked sender's mention files nothing; a mention inside a refused line files
  nothing; `--anon` mention notices carry no `from`.
- **Commit:** `feat(social): mentions notify — the inbox, the digest, the toast`.

### W4 — the Reddit basics (server) *(G3, G4, G7, G9)* — ✅ DONE (see the commits on `build/forums`)
> Built as planned plus the owner's after-W2 refs (`[[bill:n]]` → `bill n`; `[[thread:id]]`/`[[post:id]]` → `forum read <id>`, which now opens an entry's thread). Decided: the quote is placed by `ForumsLogic`, not the stamp (kept across edits); a post ref is labelled by its thread's title (a post's own words would outlive its retraction); `forum remove` writes no `moderation_events` row; free-form `react --post` chips as 💬. Part C: offline followed-thread / `@channel` fan-out NOT built (owner: no snapshot scan or reverse index) — open for the person-handle build; offline mentions/replies already file by identity path (wire step C). `newCount` waits on W7's read marks.
- `Entry` fields (D16), `Subject` flairs + `children: grant`, `subject.yaml` kind fields; `ForumsLogic`: retract,
  history, pin, lock, move, flairs, `--flair`, `--quote` + the `quote` component and `ForumsApi.entryStanding`;
  reactions per D15 (the store and projection; the command on G3); the removal fields (the store and projection; the
  `mod delete` door on G4).
- `SubjectLogic.make`: `~`, the grant branch (D21); the platform manifest's `/forum` claim; `forum.yaml` and
  `general.yaml` subject rows; reason rows; `RESERVED_NAMES`.
- `ForumEntryRecord` (types) gains `flair`, `pinned`, `locked`, `retracted`, `removed`, `commentCount`, `newCount`,
  `snippet` (the first line of the flattened body, cut server-side), `reactions`.
- **Accept:** drive 3, 4, 5, 6, 7, 15 (retract; removal on G4), 16, 18 (on G3), 19 (server half); the P23 test.
- **Commit:** `feat(forums): the commons, flair, quote, retract, history, pin, lock, move`.

### W5 — chat edit, delete, pins *(G7)* — ✅ DONE `169e5300d9` · `c1837b05e5` · `ce0ca8dc32` · `f89e09ba1a`
> Built as planned plus the after-W3 and after-W4 rulings: G5 (`score @<id>` on a player mention — no MQL, scope or binder change was needed; it already reaches a player online elsewhere), the DM mention notice (to the DM's RECIPIENTS only — a notice carries an excerpt), a seat's `forum remove` as an `act: delete` row (`line: {entry}`, reason in `note`), short entry ids, the `react --post` replies. Decided: a retracted chat line reads *retracted by its author*; the pin mark is `<msg pinned="true">` amended into every copy (the client draws 📌); pins are written only through `SubjectApi.setChatPins` (one path for holder and seat); `chat pins` numbers each line by the reader's own gutter (`-` when not on their screen); an edit's `@here`/`@channel` calls nobody; group-DM lines are reactable acts now (that is what gives them a gutter); a short id is the shortest unique prefix asked of the `_id` index, and one this server printed keeps naming its entry; a prefix whose range runs past 200 rows names none. Words drafted for the owner: *"There is no line 12 on your screen."* (a gutter number naming no chat line); a pin in a group DM reuses *"You do not hold the pen at dm-…"*; a seat's removal reads *removed a line in <board>* in the public log; `react :free-form --post` echoes `:<text>`. Open: an offline mention opens nothing (person handle). Verified: types build, server + client tsc, `test:near` (one red: `check-hand-matchers`, four sites from W2/W3, pre-existing), client vitest, the gates by name, wire 34/34.
- `Mml.msg` around the message span (channel, ad-hoc, dm); `lineAuthors`; `RecordApi.amend`; `ChannelCatalogue`
  edit/retract-own/pin/unpin/pins (D17–D19); `chat.yaml` + five controllers; `Subject` pins.
- Client: `chatTemplate` reads the `<msg>` region; a pin mark; *(edited)* arrives inside the body.
- **Accept:** drive 17; an anonymous line is editable by its author and by nobody else, and no payload names them;
  a reconnect's backfill carries the edited body.
- **Commit:** `feat(chat): edit, delete and pins`.

### W6 — the editor engine and drafts (client + three requests) — ✅ DONE (see the commits on `build/forums`)
> **Spike passed:** all 36 `rich`-admitted markdown inputs of `mml.longform.test.ts` round-trip markdown → ProseMirror → markdown byte for byte (`components/editor/__tests__/markdown.roundtrip.test.ts`).
> Decided: ⚠ **no `prosemirror-markdown`** — it is markdown-it/CommonMark (backslash escapes, `*` lists, setext), not our dialect; `editor/markdown.ts` mirrors the server's article dialect line for line. Round-trip needs ride never-rendered attrs (`gap`, italic `delim`, table `aligns`, code block `inline`); TipTap's code mark had to stop excluding the others. Four requests in `backend/inbound/compose.ts` — `draft-write`, `draft-read`, `preview-render`, `compose-suggest` (the named fourth). Gates: the person's `draftAt`/`keepDraft` and `WikiApi.preview`/`composeChoices` admit **`NetworkBoundary`** alone (the writer is tagged on the Backend root); `SubjectLogic.draftAt/keepDraft` admit the person of themselves; `WikiRegistry.composeChoices` its Api. Drafts: `/home/<key>/drafts/<sha256(place)[:24]>`, place ≤ 200, body ≤ 40 000, an empty body drops. A command may carry a `ref` the dispatch-response echoes; a prompt carries `askedById`; a `refused` note carries its worded `line` — how a composer reads its own outcome. `forum post`/`reply` take `picks` as a payload struct (word → who); chat's waits on W8. A compose prompt's answer is a string, so it carries no picks; a refused one keeps its box, which re-sends the asking command with `fields`. `[[` offers exact matches, public boards/laws by prefix and help topics, each re-checked by the stamp's own lookup — no wiki corpus scan. *Your reply is kept in the composer.* shows only for `forum reply`.
> Product gaps (not built): [☺]'s behavior; the words of a control back from the document editor (Escape / click outside today); the kept line for a post, a chat line or an edit; the inline Chat composer's placeholder (W8).
- Spike first (D22's test). Then `components/editor/`: the schema, the markdown serializer/parser, `InlineComposer`,
  `DocumentEditor`, the `@` / `[[` suggestion lists (candidates from a request the build names beside `draft-read` —
  the same `peopleKnownAs` and reference resolver the stamp uses, so the list cannot offer what the server would
  refuse), refusal-in-place (D20).
- `draft-write` / `draft-read` / `preview-render` inbound handlers; `keepDraft`/`draftAt`.
- The `compose` prompt (`CommandBar.tsx` `ComposeArea`) becomes the inline composer with *open in editor* wired.
- Dependencies (client): `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, the table and mention extensions,
  `prosemirror-markdown` — pin the current major at install; lazy-load the document chrome.
- **Accept:** drive 14 (the text stays, the reason shows), 21, 22.
- **Commit:** `feat(client): one editor, two chromes; drafts on the account`.

### W7 — Post mode (client) — ✅ DONE `6ef2e1d38f` · `a29b01f077`
> **Step 0 (owner, after W5):** an entry's `short` is the shortest END of its id (4+) no entry carried at the write, stored with a `forum_entries` index; a command takes the code, the full id, or the start of one code (exact code first, then the readable codes it starts, ≤25 read) — W5's `_id`-range lookup and `ForumsApi.shortId` are deleted. A seat's post removal logs *removed a post in <board>* (the act's `line.entry` decides); `chat-no-pins-here` reads *Group messages have no pins.*; the kept line per kind (post · reply · edit) lives in `editor/kept.ts`.
> **Post mode:** `COCKPIT_MODES` = chat · post · explore · watch · build · govern; `PostStage` (panel `boards`, body `post` — the page over the terminal, Govern's shape); the phone gets a Post tab and `PostPhone` (Govern's drawer pattern). `components/post/`: `BoardList`, `Feed`, `Thread`, `CreatePost`, `PostPage`, `postView` (store `postView`), `sort` (the Hot rule moved out of `ForumView`, which imports it).
> **Server for W7:** `ForumSubjectRecord` gains `followed` · `held` (`canAtPath` write-document) · `flairs`; `ForumEntryRecord` gains `short`. D11 read marks: `_readMarks` on `SubjectSubscriberMixin` (`markRead`/`readMarksOf`, gated to the forum source; 2000 kept, oldest dropped); a thread scope marks at open, on each delta delivered while not paused, at pause and at close; a mark re-reads that session's own listing of the board, so the row's *new* clears in place. `ForumsApi.commentCounts(rootIds, readTo)` returns `{ comments, fresh? }`.
> Decided: a thread never opened carries no `newCount` (its comment count says it); Home = followed open boards, `/forum` = the open boards under `/forum`, each the union of per-board subscriptions; argument boards are listed (Your boards / Compact) but never in a feed and open in `ForumView`'s lens; pinned-first only on one board; **Create post** only on an open board; submit reads *Post* everywhere (W6's word); the holder's thread controls are the verb words *pin/unpin · lock/unlock · move* (move lists the boards they hold); DocumentEditor got **Back** and the hover labels (the inline composer's B · I · @ too). [☺] in a composer is W8's (what picking inserts is not given).
> Product gaps (not built, words not given): an empty feed / an empty board list; a board neither yours, the Compact's nor under `/forum` has no group (reachable from Home rows only); no unfollow verb, so Home is every board; `forum remove <reason>` has no screen control; aggregated rows name their board by path; ages under a minute read *0m*.
> Verified: types build, server + client tsc, client vitest (post, layouts, editor, social, frame, phone, govern, CommandBar), server near (forums, moderation, chat, react, record, subscription registry, cockpit), the gates by name, wire `forums-markup` 38/38 on a fresh world. No browser screenshot (W10's walk).
- `COCKPIT_MODES` + arrangements (types), `CockpitModeController` help text, `cockpit.yaml` description lists;
  `ModeStage` `post` config; `components/post/`: `BoardList` (Home · /forum · Your boards · Compact — grouped by who
  holds the board's path, from the `subjects` scope), `Feed` (Reddit rows, Hot/New/Top, pinned first), `Thread`
  (nested tree, per-comment reply · quote · react · edit · retract · history), **Create post**.
- The ordered board keeps `ForumView`'s argument lens, mounted inside Post mode (non-goal: no redesign).
- Thread read marks (D11).
- **Accept:** drive 19, 21 (in place), 24.
- **Commit:** `feat(client): Post mode`.

### W8 — Chat mode (client + the `channel` scope) — ✅ DONE (see the commits on `build/forums`)
> **Server:** `FORUM_SCOPE_KINDS` + `channel` (types, the registry's validation — the only shape check left; the old inbound one is gone — projection, the `byChannel` index); a channel scope's records are `ForumChannelMemberRecord { id: identity path, name: the \`chat who\` name, present: connected }` from `ChannelCatalogue.membersFor` (gated `FromModule` the registry; loaded avatars that read the path and are tuned in, muted included — no scan); a channel scope marks `chat:<path>` read at open, on a delta, at pause and close, and re-reads that session's `subjects` scope, whose records carry `chatReadAt`. Presence: the registry taps the four presence events and re-reads only the channel subscriptions whose list shows the player or whose channel they follow (P17); a join/leave/mute pokes `{ channel }` through `SubscriptionApi.poke` (the forum source's first poke). `chat` takes `picks` (payload) to the stamp; `chat <path>`, `chat edit <#>` and `dm <who>` take the message on `fields` (the view's `message` is optional; the controllers refuse an empty one — `dm`'s by a new `message-required` row, `UNROWED_CODES_CEILING` 958→957).
> **Client:** `components/chat/` — `chatView` (the store's `chatView`: place + DM read times this session), `ChannelList` (Compact · Saxonberg Post · Direct messages; unread = the lines held after `chatReadAt`, not yours; the mention badge `@n` = those naming you; the open place counts none), `Stream` (who · `10:02` · the `<msg>`; hover React · Reply · Edit · Delete · Pin/Unpin, each the sheet's command), `ChatPage` (header, stream, `(pinned ▸)` → `chat pins <path>`, the composer), `MemberList` (● / ○). `ModeStage` chat = channel list · page over the terminal · members (Post's shape); `SubjectRail` left Chat (and the phone's channel drawer, now `ChannelList`); `stageSubject` deleted. `InlineComposer`: [☺] (`emotes`) inserts `;word`, `insert` for a reply's `@name `, `submitLabel` optional (Chat has no button — Enter sends); `EmotePicker.onPick`. Kept line: *Your line is kept in the composer.* for `chat`/`dm`, *Your edit…* for `chat edit`.
> Decided: "your channels" = chat subjects you follow (default followed until `chat leave`); groups by path root (`/compact`, `/world/saxonberg/post` — the Post's title extent), as Post mode groups; a DM is sent `dm #<stuffId>` (a name reaches only someone here or in your contacts); DMs are listed from the lines held (one-to-one by the other person, a group by its handle), their unread kept this session only, counted from session start; Reply puts `@<name> ` in the composer (nothing for your own or an anonymous line); an edit box opens on the line's plain text (formatting is not recovered — no MML→markdown on the client); Delete sends at once.
> Product gaps (not built, words not given): a channel neither the Compact's nor the Post's (every `/forum` board's chat, your own subjects') has no group name — listed after the Post's, unheaded; the DM composer's placeholder; empty states (no channels, no channel opened, no members, no pins); the mention badge's form (`@n` drafted); Delete has no confirm; a DM has no read mark on the account; a held line (no phone) replays its command line only, so a composer-sent message is not in the replay (the composer keeps the text).
> Verified: types build, server tsc (132 s) + client tsc (30 s), client vitest (chat 14, and 56 files near it), server `test:near` (7185 pass; 2 red pre-existing ratchet tests — `check-duck-typing` on the water pack and `check-mixin-clusters` on `SubjectSubscriberMixin`'s read marks, both red with this wave's registry reverted), the gates by name (all green but `duck-typing`, pre-existing on the water pack), wire `forums-markup` 42/42 on a fresh world (269 s).
- `FORUM_SCOPE_KINDS` + `channel` (types, the registry's validation, projection, index — and the inbound shape
  check: the silent-drop lesson in forums.md); `chatReadAt` on `ForumSubjectRecord`; presence pokes.
- `components/chat/`: `ChannelList` (Compact · Saxonberg Post · Direct messages, unread and mention badges),
  `Stream` (frames by channel tag, hover menu), the inline composer bound to `chat <path>` / `dm <who>`,
  `MemberList` (the `chat who` read, live), pins strip.
- Chat mode opens on the last channel read (the newest `_readMarks` chat entry).
- **Accept:** drive 20; Help works for a newcomer end to end (acceptance 2).
- **Commit:** `feat(client): Chat mode`.

### W9 — the other rich surfaces and the remaining embeds *(G2)* — ✅ DONE (W9 in part; the four gaps ruled after W8/W9 and built in **W9b**, note below)
> **Step 0 — two red gates.** `lint:duck-typing` 427/425 was **this branch's, not master's and not the water pack's**: a clean `origin/master` worktree measures 425 (green), and the diff of the two probe lists is exactly W8's `'surfaces' in r` / `'present' in r` in `ForumSubscriptionRegistry` (W8's note above, *"pre-existing on the water pack"*, was wrong — the water lines are only the first the gate prints). Fixed: each scope projects one kind of record, so `projectScope` returns a tagged set and the diff picks its comparison from it (425). `lint:mixin-clusters` 43/42 — `SubjectSubscriberMixin` {markRead, readMarks, readMarksOf} beside {subjectSubscription, …}: the gate's carve is ruled out by **P2-a**, and its one host (`Avatar`) is honestly both, so the ceiling is a **stated rise to 43** with its caller audit at the constant (one caller each: `ForumSubscriptionRegistry`).
> **Step 1 — the owner's after-W7 rulings.** `forum follow|unfollow <board>` (*You follow tavern-talk.* / *You stop following tavern-talk.* — `forum-followed`/`forum-unfollowed` rows; the board named by `SubjectApi.nameFor`); one bit, the stored `followed`, which `chat leave` writes too. ⭐ `ForumSubjectRecord.followed` is now the reader's **chosen** follow — `true` · `false` · absent when never chosen: **Home** = `true` (*Home is what you chose*), Chat's channels = not `false` (heard by default until left — W8 unchanged, so a newcomer still finds Help). The board header's **Follow / Unfollow** sends them. **Shared with you**: Post mode — a board that is none of Compact, yours, or the `/forum` commons; Chat — Compact · Saxonberg Post · `/forum` · Your boards · Shared with you · Direct messages, each channel in the first group it fits with *yours before the commons* (a board you started under `/forum` is yours, as Post mode lists it). **remove** on every unsealed entry for the board's holder or the `moderates` flag: an inline *Reason* box and a **Remove** button sending `forum remove <id> <reason>`. Feed rows name the board (`boardName`, the path's last word). Empty states: *No posts yet.* (+ Create post beside it on a board you may post on) and *No boards yet — start one with subject make /forum/<name>.* (a Home or `/forum` feed with no board at all).
> **Step 2 — press.** A release body is written in the article dialect and **stamped `rich`** at publish and at edit (`PressLogic.stampBody`; `WikiApi.stamp` admits `PressLogic`): headings, lists, `@name` mentions, `[[…]]` references, bare links as web refs; a typed `<mention>`/`<link>` is text; an ambiguous `@name` refuses the publish (nothing written). Decided: **no `renderStamped` for a release** — it has one audience (its visibility), carries no embed (no author syntax places one — G2 below), and reaches readers as a broadcast row (the ticker fan-out, the public press room, the front page), so the stamp IS the render; a `<spoiler>` is left to the client's tag. A mention in a release **notifies nobody** (the stamp never notifies; no ruling makes a release a notifying surface).
> **⛔ STOPPED — product gaps (P16), for the owner:**
> 1. **G2's placement syntax.** G2 ruled *which* embeds ship (a law provision, a help topic, an existing poll a reader votes from) but nothing gives **what an author types to place one** — `rich` admits no literal component tag, and `[[…]]` is a link that only opens. Proposed: `{{law:votes-act/4.2}}` · `{{help:chat}}` · `{{poll:/compact/executive/show/polls/3}}` (a block on its own line; the same kind prefixes as `[[…]]`), stamped to `<law cite>` / `<help id>` / `<poll path>` and resolved per reader at read — a law or poll the reader may not read renders as *not available to you*, never its text. Also open: what a poll embed shows a reader who may not vote in its electorate, and whether voting from an embed is the `poll` verb (a command the reader sends) — a reference only opens, so the embed's vote button would be the first control inside a body.
> 2. **D25, the help embed, waits on 1**: under `rich` it could be placed only by that syntax. build-2's branch already reshapes `components/help.ts` to `<help id>` (`HelpApi.fullTopic`), so this build changes nothing there — no conflicting edit, no note owed.
> 3. **Bill text.** A bill's text is a structured `law` document (articles and provisions, plain lines that the `paper` template reads and the diff compares line by line), written by editing the draft document — there is **no compose prompt** for it, and nothing says which field is rich (the preamble? each provision's `text`?), how a heading sits among numbered provisions, or how a mention in law reads in the diff. The acceptance's *a bill carries a heading, a law link and a mention* needs that ruling. Drive 24 (Govern opens a law's page and the docket, unchanged) is untouched by this wave.
> 4. **Press's compose prompt.** The plan gives release bodies W6's document editor *through their compose prompt* — `press post` has none (the body is an optional `--body`, and a bodiless release is valid), so there is nothing to escalate; a press editor would be a new surface (when does it open?).
> Verified: types build; server tsc ×3 (2:06 · 2:22 · 6:56 on a contended box) + client tsc (51 s); eslint on every touched file (no errors; three pre-existing unused-import warnings); client vitest post · chat · govern · front · editor (147); server near (49 files, 662 — forums, wiki renderer/registry, subject/channel catalogues, floor, press, press routes, `ForumSubscriptionRegistry` 19, `PressLogic` 29); the gates by name — mixin-clusters (43/43), duck-typing (425/425), schema, silent-catch, test-content, imports, module-scope, object-verbs, lib-statics, gates, reason-rows, command-views, one-word, subcommand-words (70/70 — `unfollow` raised nothing), view-keys, hand-matchers, envelope, person-keys, record-reads, folders, instanceable, row-repeats, controller-* (rows · gates · resolution · mutations · decisions · functions), verb-collisions — all green. Wire `forums-markup` on a fresh world: 43/44 the full file (838 s; the one red was this wave's release step reading the body through `fields`, which cannot fill an option), then the W9 suite 2/2 after the fix (226 s). Wire notes: a law link stamps to the law's board (`/compact/legislature/floor/votes-act`), per the after-W2 ruling; a writer names Ava only once a plain line in a shared channel introduced her.
> Product words drafted (provisional): the remove box's placeholder *Reason*; the header buttons *Follow* / *Unfollow*; the entry control *remove* (lowercase like its siblings *pin · lock · move*). A muted channel stores `followed: true` (the subscription record is one shape), so muting a channel whose subject also has a board puts that board on Home — noted, not changed.
> **W9b — the owner's after-W8/W9 rulings, built.**
> **Embeds.** `{{law:<law>/<provision>}}` · `{{help:<verb>}}` · `{{poll:<path>}}`, a top-level line of its own in a `rich` body (posts, releases), stamped by `WikiRenderer.stampEmbeds` through the registry's injected `resolveEmbed` (`embedFor` in `WikiRegistry`, for the writer: a law leaf is looked up under `/compact/law`, a path names any law; the provision must exist; a poll must be one the writer reads) into `<law path provision>` · `<help verb>` · `<poll path>`; a line the writer names nothing for, one in a list or quote, or one with other words stays as typed; a typed tag is text (`law`/`poll`/`help` in `rich`'s `stamped` column, not its `literal`). New components `lib/wiki/components/law.ts` (the provision as it stands NOW under *‹title› ‹id›*, read through `DocumentApi.read`) and `poll.ts` (question · tally, or the choices while a jury's tally is hidden · a `<link href="mudcmd:poll vote <n> <i> --in <parent>">‹answer›</link>` per answer to an eligible reader — bus primacy, labels are the poll's own answers). ⭐ **Per reader without a reader in the component (criterion 54 kept):** a target's availability is its OWN read rule, asked of whoever is acting — so `WikiApi.renderStamped` runs the render as `opts.reader` (`ExecutionContextApi.runRoot`, acting the reader) when a push names a reader who is not acting and the body holds an embed; *not available to you* is the component's answer to a refused read, identical for *no such target*. New gated static **`VoteApi.embed(path)`** (`FromModule` WikiRegistry · the `poll` component · `WikiRenderer` — a component runs under the renderer's time budget, so that is the frame the gate sees, as for `ForumsApi.entryStanding`; `FromTemplate` WikiRegistry was denied on the wire): null for unreadable-or-absent; `votable` = the substrate's own two checks `vote` makes (`voterOfActor()` · `isOpen()`), never re-derived.
> **Releases with an embed render per reader** (this reverses W9's *no renderStamped for a release*, which assumed no embed): new gated **`PressApi.rowFor(release, reader?)`** (`FromTemplate` PressFeedSource · `FromModule` PressReadController · `NetworkBoundary`) — a body with no embed is the row untouched; `PressFeedSource` opens async and renders an embed-bearing upsert per subscriber (`noteCause` before the render); `press read`, the signed-in archive route, and the anonymous press room / public archive (`withEmbeds`, nobody acting) render too. `WikiApi.renderStamped` admits `PressLogic`.
> **Bills (D-W9b).** A new stamp policy **`none`** (the text escaped whole, `[[…]]`/`@name`/a bare web address stamped, no markup). At `bill file` (new and later versions) each provision's `text` is stamped AS THE AUTHOR; an ambiguous name refuses the filing with the stamp's own row. ⭐ **The law text stays as typed**: the stamped lines are kept beside it on the version (`BillVersion.marked`, provision id → MML), so the line diff compares exactly what was written and enactment copies a plain law. `BillView` gains `textMml` / `diffMml` (one-for-one; a removed `-` line is the law's, shown as written); Govern's bill page renders those lines through `MmlRenderer` (a link opens `forum read`, a mention `score`). The CLI `bill <n>` still prints the source lines (`[[law:…]]`, `@Bo`) — not changed. A mention in a bill **notifies nobody** (not ruled; as a release's). `WikiApi.stamp` admits `FloorLogic`.
> **D25.** `origin/master` has no reshape of `components/help.ts` (its last commit is `c227606a88`), so `{{help:x}}` stamps `<help verb="x">` for a COMMAND topic only and `help.ts` is untouched. ⚠ **Coordination point with build-2 (`build/cms`, `<help id>`):** at merge, `embedFor`'s help line becomes `HelpApi.resolveTopic(target)` → `tag('help', { id: topic.id })` — one line — and non-verb topics start resolving. ✅ **Done at the master merge (2026-12-23):** build-2's `<help id>` landed with CMS !917; `embedFor` resolves `HelpApi.resolveTopic` → `<help id>`.
> **Chat's provisional words.** *No channels yet.* (an empty list) · *Pick a channel.* (nothing picked) · *No one here.* (no members) · the pins strip shows only when a line in the channel's stream is pinned (decided: the ring the client holds is the evidence — pins live in that 200-line ring) · the DM composer reads *Message ‹name›* · the mention badge was already *@2* beside the count, and DM unread already lasted the session (`chatView.dmReadAt`).
> **Decisions the rulings did not make:** a law embed reads the law as it stands now (a quote of a post is frozen; a citation is live); a provision gone since placement renders the component error `[wiki: no provision …]` to a reader who may read the law; a bare web address in a provision line is stamped as a link (`[[…]]` links and mentions were ruled; the stamp's third kind came along); the poll embed's buttons are links (no new tag; the client already sends a `mudcmd:` link through the bus) and shown only while the reader may vote — an ended poll shows the tally alone; the signed-in archive REST route renders with nobody acting (no root carries the session there), so its poll embeds show no buttons.
> Verified: types build; server tsc (6:06, green; one later change is a gate string only, `lint:gates` re-run) + client tsc (1:19); eslint on every touched file (no errors; four pre-existing unused-import warnings); server vitest — WikiRenderer dialect + components (81, + embeds · the `none` stamp · `<law>` · `<poll>`), vote (61, + `embed`), PressLogic fan-out (6, + per-subscriber render), press/PressRoutes/press-room/PressBoard/press verb, forums · audience · ForumSubscriptionRegistry · WikiRegistry (+refs) · WikiRenderer (+links, snippets) · BillLedger · FloorBodies · FloorLogic.mine · FloorRows.golden · vote.owned · mml (611 across 26 files); client vitest chat · govern (37, + the words, + a bill line's stamped link) · post · MmlRenderer; the gates by name — mixin-clusters 43/43, duck-typing 425/425, schema, silent-catch 962/962, test-content, imports, module-scope, object-verbs, lib-statics 327/327, gates, reason-rows, command-views, view-keys, hand-matchers, envelope, person-keys, record-reads, world-reads, controller-* (decisions · functions · gates · mutations · resolution · rows), folders, instanceable — all green. Wire `forums-markup` on a fresh world: the W9b suite first (4/5 — the poll embed's gate, fixed), then the **whole file 49/49 (611 s)**: a law embed, a help embed, a poll voted from its button and read after its end with the tally alone, a private law *not available to you* to Bo (nothing of it in the payload) and read by Ava, a PUSH of Ava's edit rendered for Bo as Bo, and drive 24's bill (an amendment of `votes-act` 4.2 carrying `[[law:votes-act]]` + `@Bo`: `textMml` has the ref and the mention, `text` and the `-`/`+` diff lines are the source as written).
> **⛔ Product gaps (P16), for the owner:** (1) no heading word for any embed — the law embed is captioned by the law's own title and the provision id, the poll by its question, the help by the topic's title (all the targets' own words; nothing new); (2) *not available to you* is italic; (3) whether a mention in a bill should notify (built: no).
- Press release bodies and bill text through `stamp`/`renderStamped` with `rich`; their compose prompts get the
  document editor through W6's escalation. The help embed (D25). Poll and law embeds on G2.
- **Accept:** a release and a bill carry a heading, a law link and a mention; Govern's bill page renders it (drive 24).
- **Commit:** `feat(forums): press and bills write rich; the help embed`.

### W10 — docs, the drive, the walk
> **Docs done:** forums.md (rich posts, the Entry fields, the verbs, the commons, drafts, read marks, follow, the
> `channel` scope, Post and Chat mode, known gaps), chat.md (mentions/references, Chat mode, the deferred list),
> wiki.md (§ Two more entries — stamp/renderStamped, references, mentions, `{{kind:target}}` embeds and the four
> components; the policy table), message-rendering.md, social-graph.md (§ The inbox, the toast's return),
> moderation.md (`forum remove` on the record, *removed a post*, one reach question), record-layer.md, subscription.md
> (`InboxSource`, the `channel` scope), document-store.md (`notice`/`draft` kept kinds), client-shell.md (§ Chat and
> Post), cockpit.md (the six modes), votes.md (the poll embed, `VoteApi.embed`), floor.md (provision lines,
> `BillVersion.marked`), press.md (releases rich, per-reader rows). C6 → api-normalization-slate § 8.15. Slates:
> forums-full §§ 1, 2, 4 and chat-slate's mentions/inbox/edit/pins marked built, with the open items (offline fan-out →
> person handle; provisional screen words; no press editor; DM read marks). No new subsystem doc. No base-library
> chat/forums wiki page exists to update.
> **The drive, mapped:** `forums-markup.wire.test.ts` → `packages/wire/tests/forums.wire.test.ts` (clean — every actor,
> board, bill and poll is this run's; staged seats are purged; `/forum`'s readers put back). Its header maps steps 1–24
> (+1a–1c, 24a) to tests; added: drive 2's `say hi *there* you`, drive 8 (a reply's bare `[[Votes Act]]` + `@Ava` + a
> web address), 24a (`wiki avatar` renders — `wiki-starter` joined the packs), and **23, the restart** (`restartWorld`,
> owned test world only). No soak drive (requirements § Soak drive: none).
> **The walk:** `e2e/tests/forums-walk.spec.ts` written and typechecked, **not run** (coordinator).
> ⚠ Finding: the client stores the inbox counts (`store.inbox`, from `InboxSource`) but **no component renders them** —
> there is no inbox badge on screen; the per-channel `@n` mention badge and the toast are what a player sees.
- Subsystem docs: forums.md, chat.md, wiki.md (§ the render pipeline, § the tag policy), message-rendering.md,
  social-graph.md (the inbox, the toast's return), moderation.md, record-layer.md (`amend`), subscription.md (the
  source row), document-store.md (the home transport), client-shell.md, cockpit.md. The C6 list into
  api-normalization-slate Part 8. Slates: mark forums-full §§ 1, 2, 4 and chat-slate's mentions/inbox/edit/pins
  built, leaving what is under *Deferred seams*.
- The blocking drive (wire) and the browser walk `e2e/tests/forums-walk.spec.ts`, once each; then `pnpm test`.
- **Commit:** `docs(forums): …` then the drive record appended below.


### Audit fix wave (2026-12-23 — owner: *"we have connection events exactly to maintain these kinds of records"*)
An independent audit found seven places this build answered a relation by scanning at ask time. Each is now a record
kept by the event where the relation changes:
- followers → a `follow` kept record per follower, filed/deleted at the one follow write point (`SubjectLogic`); notices
  read `SubjectApi.followersOf` (indexed); `PlayerApi.followersOf` deleted (0b1d2bfcfc, 4aabaa0442);
- channel members → `ChannelCatalogue`'s present/tunedIn/listedOn, kept by sign-in, sign-out, join, leave, mute; read by
  `audienceFor` (master's every-chat-line scan, fixed here), `membersFor`, `@here`; `@channel` files to away followers;
- references resolve one subject by key; the followed-thread notice lives at `inbox/thread-<rootId>`; `Entry.replies` is
  kept at reply time and `freshCounts` replaces `commentCounts`; the stamped render's catches record and rethrow
  (f63e685b3d); `holdsPath` became `AccessApi.mayWriteAs` (runs as the person, `requireActor`).
Residuals, recorded: an offline follower of a PRIVATE subject is not told (person handle); a reader admitted by `title
readers … allow` joins a channel's record at their next sign-in/join; a stale whole-document save of a root can clobber
`replies` (the same hazard `up`/`down` already have). Master's remaining sites → #383; gate texts → !921 (merged).

### W11 — the screen pass (2026-12-23, owner after seeing it) — ✅ DONE `0985f125bb` · `4ef08a80a3` · `d7cbf39e4b` · `1ce3944ead` + the fixes below
> **Every control says what it does.** `Tip` + `controlDoc` (name, a plain line, the command a click sends) on ▲ ▼ and
> the score, Sort, Follow/Unfollow, Create post, every entry control and react chip, the chat line's hover menu, the
> composer toolbar and the mode rail (`cockpit mode`'s own help words). The score shows `displayScore ?? score` — a
> number while the anti-snowball display gate holds it (so the gate no longer hides the number on screen).
> ⭐ A click on an anchor closes its tooltip and cancels one waiting to open (`useTip`) — the walk found the rail's
> locked tooltip sitting over the board list it had just opened.
> **Who's who.** A fourth tooltip source, a person: `person-tip { who }` (`backend/inbound/person.ts`; an identity path
> or `#<stuffId>` of a line's body) → `NotifyPolicy.composePersonTip` → `ProfileLogic.personTip` (gated
> `ProfileViewerCallers`, `AccessApi.requireActor(viewer)`). Reads, each its cost: the body — `findAvatarByPlayerId` /
> `StuffApi.findById`, one map get; the relationship — the asker's OWN `allContacts()` (bounded by their list) and
> `knownNameOf` (one keyed recall); card facts — the live body's fields as `score` shows a stranger (species, sex,
> pronouns, age stage, country, a notable status), in memory; account age — `getUser().createdAt` on the live body, in
> memory, shown only in the first week (`NEW_ARRIVAL_WINDOW_MS`, the card's own window); standing — `RenownApi.renownOf`
> (the cached aggregate) and `competenceDigestCached()` (the digest cache, never a fold), each by the subject's setting.
> **Dropped for cost:** card facts and account age for someone not in the world (no live privacy/disguise seam on a
> stored record; offline people are the person handle's) — they get the asker's memory alone (*Not in the world now.*).
> A masked disguise is never tied to the identity. Client: asked only on open, kept per person 2 min, one request in
> flight per person, a null answer not kept. `PersonName` anchors bylines and chat speakers; `<mention>` uses it too.
> Never for an anonymous author (no `author`, or a line whose speaker is words).
> **Lists show what you follow.** Post: Browse · Home · the boards you chose (`followedBoards`), each with its unread
> (`unreadByBoard` — the held feed rows' `newCount`, no read of its own). Chat: Browse · the channels you hear (W9's
> rule kept: not left — so a newcomer still finds Help) · Direct messages. Statutes (`isLawSubject`, moved to
> `floorWords`) leave both. **Browse** opens in the stage (`postView.browsing` / `chatView.browsing`; the phone's
> channel drawer opens it in place): groups /forum · Compact · Laws · (Saxonberg Post) · Your boards · Shared with
> you, each row's Follow = `forum follow|unfollow` or `chat join|leave`; **Search** filters the `subjects` scope the
> client already holds (no server read per keystroke). `groupBoards` deleted.
> **The dock.** Chat and Post: the page at the full width; the terminal a dock under it (176 px default, dragged by its
> top edge between 120 px and 80 % of the window, kept in the store across modes; `data-dock`); the card column at the
> right only while a card is open (one render site — `affordanceRouting` 2 → 3). Other modes untouched.
> Decided: a chat speaker's click sends `score #<stuffId>` (the line names a body, not an identity); the person
> tooltip's line rows have no labels (the words are the row); *Laws* holds the Compact's statutes only.
> **⛔ Product gaps (P16) — provisional words, for the screen design session:** every control's tooltip line (e.g.
> *Raise this post's score. Click again to take your vote back.*); *This is you.* (your own name); *Not in the world
> now.*; *Nothing to tell about them.* (no answer); *joined today*; Browse's *Search* placeholder and *Nothing by that
> name.*; Browse's Follow line *Put this board on your list and your Home.* / *Take this board off your list.*; the
> dock handle's *Resize* tooltip. Open questions: should Chat's list also be chosen-only (today a newcomer hears every
> readable channel, so /forum boards with chat lit all list — the screenshot shows it); Browse has no entry for the
> `/forum` feed (the `all` place is unreachable from the lists now); the age stage word *alive* reads oddly on a card.
> **Verified:** types build; server tsc (7:23) + client tsc; eslint on every touched file (no errors); client vitest
> 42 files / 460 (tooltip, social incl. `screenPass` 13, post, chat, cards, frame, phone) + layouts/govern/editor/doc;
> server vitest social · ProfileLogic (+`personTip` 7) · score · inbound (161); gates by name — whole-table, world-scan,
> object-verbs, thin-forwarder, lib-statics 327/327, silent-catch 960/960, actor-claims 0, duck-typing 424/424,
> api-gates 1530/1530, stuff-surface 26/26, mixin-order, host-escapes, schema, imports, module-scope, gates,
> person-keys, envelope, record-reads, world-reads, mixin-clusters 43/43; the client's `noNativeTitle` gate. **Walk**
> `forums-walk` on a fresh world (`reset:db`, server :2114, vite :5194): run 1 red at station 1 (the rail tooltip over
> the list — fixed above), run 2 **1/1 green (41.9 s)** with the new stations (the dock, Browse + Search, Follow from
> Browse adds the board to the list, ▲'s tooltip, a byline's person tooltip).

### W12 — the visual pass (2026-12-23, owner after seeing it) — ✅ `a3af4729ff` · `30eded48d2` · `488d0a377f` · `8010067ee2` · `375a8d4210` · `e81c9eb47e` · `c26d8be1c4`
> Owner: *"it's too hard to tell where one post ends and another begins … all the buttons around the message body are
> small and kinda run together … everything is really out of proportion … you need to be running more posts with
> different bodies and click around."* Seeded as four people with full names (Remy Calder, Wren Ashby, Ottoline Marsh,
> Dez Kirby — test-login now takes `name` + `surname`) across `/forum/market-street` · `/forum/greenhouse` ·
> `/forum/tavern-talk` and #help/#market-street: threads nested three deep, one-liners and long posts, every block kind,
> a `--quote` reply, an edit with history, a retraction, a removal with its reason, a pin, a lock, flairs, votes and
> repeated reactions; a post written in the editor. Then every screen judged as a first-time reader would.
> **Fixed first.** ① A quoted CLI body reads the tokenizer's own escapes (`\n`, `\"` — command-parsing.md § Lexical
> rules): the greedy arg keeps its source slice, so `resolveBody` re-reads a lone quoted token through
> `CommandLineApi.parsePipeline` (it used a `[^"]*` regex — no escapes, and an escaped quote broke it). ② **Full names**:
> `Named.getNameInFull()` (given + surname, no title — `getFullName()` stays the formal form) and
> `PlayerApi.nameInFullOf` (live, else off the record) — bylines, quote authors, the mention notice, the member list,
> `chat who`, the channel speaker (`bare`; `acquainted` when you know them by their given name), the person tooltip
> (you, or someone you know by name), and a stamped mention's caption (`@Ottoline Marsh`, frozen at the write — P31's
> caption is still frozen, now in full). `CompactLogic.characterName` reads the same rule. ③ Home said *You follow no
> boards yet.* while the subjects were still loading (and for a followed ordered-only board): it waits for the subjects
> and counts `followedBoards`. ④ The editor: `> ` in a list item leaves the list and stands a real quote after it; the
> editor CSS draws quotes, lists and code; `@` lists people in the full editor (it did — the writer must KNOW the
> person, `peopleKnownAs`; nothing shows on a bare `@`, as `[[` shows nothing bare). ⑤ The dock (owner's ruling): opens
> at 36 % of the window (≥ 300 px), the terminal at its measure, the open cards beside it in one or two columns — the
> same card area; the page stays full width.
> **The visual pass** (per screen, problem → change): *a post body* was the chat line's inline flow in a flex column
> (every bold word on its own line, a list drawn as "- " text) → `MmlRenderer article`: paragraphs, real lists, block
> quotes/code/tables, headings stepping UP from a 15 px body; *where one post ends* → each feed row and the thread's post
> is a card with a vote rail, cards spaced apart, a 50rem reading column centered in the full-width stage; *comments* →
> author disc + name opens each, replies hang off a guide line, votes in the comment's row; *controls run together* →
> icon + word buttons, 30 px targets, three groups split by a rule (reply · quote · react | edit · history · retract |
> pin · lock · move · remove); *reactions* → 30 px pills, yours lit, and they fetch the emote catalogue when on screen
> (they were disabled until React was opened once); *Locked* looked like a flair → a lock-marked state chip; *board
> list* → Browse/Home as icon rows, not engraved labels, board discs, unread badges; *editor* → grouped icon toolbar
> (every tool named), a title that reads as a title, preview as the article; *chat* → Discord grouping (disc + name +
> time on a speaker's first line, the rest beneath, time in the gutter on hover, space between speakers), a line naming
> you lit, a pinned line edged, a floating icon+word hover menu, members with discs and a presence mark; *proportion at
> 1440×900 (CSS; the owner's display is 125 %)* → the list panel is 16rem in Chat/Post (it was the 22rem card region)
> and the member list 15rem, folding away under 68.75rem — the stream had 392 px.
> *Second look* (re-screenshotted): a `--quote` reply quoted a whole post as one pre-wrapped run → a quote in an article
> holds blocks of its own; a code block opened on a blank line → the fence's own line breaks trimmed; headings stepped
> DOWN from the body (the wiki's column rule) → they step up in a post; a hidden spoiler read as an empty bar → hatched;
> Browse ran its Follow 1,400 px from the name → the reading column, 48 px rows, 30 px pill buttons; the dock squeezed a
> card to 184 px on a 1440 window → the card keeps its unit and the terminal gives way (to 18rem); a line taken back
> drew a "?" disc → no disc; your own lines' disc carries your name's letter and color.
> **⛔ Product gaps (P16) — provisional words:** the member list's *Here — n* / *Away — n*; the editor tools' accessible
> names *Strike · Code · Bullets · Numbers · Code block* (no tooltip — the owner's provisional set named only Bold,
> Italic, Heading, Quote, Table, Mention); *N comments* heading over a thread's comments. **Open:** ⚠ Chat shows only the
> lines this session received — a reload (or a server restart) empties a channel; `ChannelCatalogue.historyFor` exists
> but nothing asks it on open (a Discord reader expects scrollback). A board you start is not on your list until you
> follow it. Every comment's action bar shows all its controls at rest (Reddit folds the rarer ones into ⋯) — a
> fold is a new control. The terminal's Chat view repeats the channel's lines in the dock under Chat mode.
> **Verified:** client tsc + server tsc (clean); eslint on every touched file (no errors); client vitest — post, chat,
> editor, layouts, social, components, ui (36 files / 429); server vitest near the change — the body test (+4), personTip,
> describeForm, ForumSubscriptionRegistry, WikiRenderer/WikiRegistry, Login, moderation, player, TestAuthRoutes, forums,
> chat, command-line, lib/stuff (43 files / 671); gates by name — silent-catch 960/960, duck-typing 424/424, imports,
> module-scope, gates, envelope, hand-matchers, api-gates 1530/1530 (the new static states `Public`), thin-forwarder,
> lib-statics 327/327, stuff-surface 26/26, object-verbs, person-keys. **Walk** `forums-walk` on its own ports (server
> :2114, vite :5194; no reset — the seeded world kept, :2014 stopped while it ran) **1/1 green (1.6 m)**, no selector
> changes needed. The 2014/5182 world is left seeded for the owner.
### W12b — the visual pass, round 2 (2026-12-23, owner: *"looking good keep going"*) — ✅ `59051b937f` · `9706b78d80` · `d850322190` · `c2fec964ed` · `ca9d4d79f8` · `a888615827`
> ① **Your own chat lines** show your name in full and its disc (Discord); the terminal's *You:* is untouched.
> ② **History on open.** `chat-history { requestId, channel }` → `chat-history-result { lines }`
> (`backend/inbound/chat.ts`) through `ChatApi.historyFor` — a non-reader gets `null`; one bounded ring. The ring held
> the SPEAKER's copy (*You:*), so it now keeps a line as another reader sees it, rendered for no viewer (`bare` → the
> name in full; a channel that permits anonymity → the handle, so the ring never names someone a reader may not know).
> The client asks on open and on entering the world; `mergeHistory` places what it lacks by time (a held act keeps your
> copy). Found on the way: the record layer's backfill dropped `tags` on the client, so every backfilled chat line had
> lost its channel — kept now.
> ③ **The dock in Chat** leaves the open channel's lines out (`DockOmitsChannel`); everything else stays, typed input too.
> ④ **Unasked cards.** The plaza card was the runtime's arrival look (a FORCED `look` opening the `here` card); the empty
> *who's online* was Chat's shipped arrangement. `CardRegistry.open` declines a new `here` card for a forced command in
> Chat/Post (the look still answers in the terminal; a typed look opens it), and Chat ships no `who` card. ⚠ A card
> already up when you switch INTO Chat/Post (the Explore room card) stays — it was asked for there.
> ⑤ **⋯ menus** (owner-approved): a post's and a comment's bar keeps Reply · Quote · React; Edit · History · Retract ·
> Pin · Lock · Move · Remove fold into `MoreMenu` (tooltip *More*; Enter/Space opens and focuses the first item, arrows
> move, Escape closes to ⋯, Tab leaves); chat's hover menu folds the same way past three items. Same `data-control`s.
> **Verified:** client + server tsc; eslint (no errors); client vitest 50 files / 489 + `channelHistory` 3; server
> vitest ChannelCatalogue (+ring test), card-identity (+forced-look test), card-arrangements, moderation, chat (105 +
> 14); gates silent-catch 960/960, duck-typing, imports, module-scope, gates, api-gates 1530/1530, schema. **Walk:** the
> spec opens ⋯ before Edit/Delete/Pin and gains station 8b (reload, the channel still shows its lines, the dock leaves
> them out) **— 1/1 green (1.2 m)** on :2114/:5194, after it caught a real defect: a menu item's tooltip, opened by the
> auto-focus, covered the items beneath it (Delete was unreachable) — menu items drop their tooltips (they say their
> word) and a click leaves focus on ⋯ (the keyboard still moves in). Four earlier runs at load 19–25 (other lanes'
> suites) timed out on slow server answers; the channel list and Home's first word now wait up to 90 s.
> **Gaps:** the subjects scope takes ~17 s warm at load 19 (Chat's channel list says *No channels yet.* meanwhile);
> grouping does not join your live line ("You" copy) with your ring line (signed in full) into one group; *More things
> you can do with this.* is a provisional tooltip line.

### W12c — the visual pass, round 3 (2026-12-24, owner: *"yeah fix the load time and the rest"*) — `08d331772b` (WIP) · `7879ce62a8` · `3dcbc224f1` · `66fd7ca70c` · walk, purge and note (the commit after)
> ① **The channel list's load.** Profiled per stage on the demo world (29 subjects, warm, load 17–21): asked per
> subject, the pen check (`held`) was ~95 % of the snapshot (1.7 s warm, 4.7 s at load 9; the W12b gap's ~17 s at load
> 19 was that, built three times — Chat mounted three `subjects` subscriptions). Now: ONE `subjects` subscription the
> components share (`SubjectRail`); `AccessApi.mayWriteAllAs` → `AccessRegistry.canAtPaths` asks each DISTINCT title
> owner once, concurrently (same legs as `canAtPath`); `ForumsApi.openObjectionsOf` reads every ordered board's entries
> in ONE query (was one per board, ~22) and counts by the lens rule the rows flag. Nothing cached. With the pen batched
> the snapshot was 750–860 ms (pen 430–760, readable 23–210, objections 5–95, readers 23–55); the empty list after a
> reload showed for 340 ms → **163–235 ms** after (load ~15).
> ② **Walk boards.** `purge-test-characters` takes a purged character's `/forum` boards whole: the subject and every
> document under it or OWNED by it (the readers setting at `/platform/readers/forum/<name>` a path match missed),
> entries, votes, parcel, and the purged players' `player_frames`. The demo's nine `walkmy…` boards' leftovers
> (9 readers documents) were cleared once; their `renown` rows re-derive from the append-only `renown_events`, so they stay to the nightly wipe. (The fix of `Collections.Domain` — gone — is in the WIP: it had
> made every purge throw and skip.) The chat ring is runtime state; a restart clears it.
> ③ **History lines' controls.** A history line from the ring takes this screen's gutter number for its act (a shown
> line keeps the number it has), so React · Reply · Edit · Delete · Pin act on it through the existing commands; the
> server still decides who may (the author; the holder). No new syntax.
> ④ **Your lines are one group**: yours by identity (your copy, or a history line naming your body / signed with your
> name), so the live copy and the ring copy no longer split.
> **Verified:** tsc types/server/client; eslint (no errors); client vitest chat + store + social (10 files / 86);
> server vitest `ForumSubscriptionRegistry` + `forums` (36); gates whole-table, world-scan, actor-claims, silent-catch
> 960/960, duck-typing, api-gates 1530/1530, record-reads, world-reads, gates, imports, module-scope, object-verbs,
> lib-statics 327/327, thin-forwarder, person-keys. On the demo: a reloaded line of your own shows React · Reply and,
> behind ⋯, Edit · Delete, and groups with the line above it. **Walk: 1/1 green (30.9 s)** on :2114/:5194 — station 8b
> now asserts a reloaded line of your own is yours, offers React, and Edit · Unpin behind ⋯; the teardown purge took the
> run's board (1 board, 2 entries) and left no document, entry or parcel under `/forum/walk…`.
> **Gaps:** a line from before a RESTART (the record layer's backfill, not the ring) still offers Reply alone — editing
> reaches only the ring (D18, *the reach is the ring's*), so this is the design, not a defect.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| chat edit/delete/pin(s) | `chat` subcommands | `ForumsMixin`/chat's existing self contribution (the view is already afforded; new stanzas ride it) | the ring + `lineAuthors`; pins on the subject | on use | `<#>` integer, resolved through the gutter ring — a stale number refuses, never guesses |
| forum retract/history/pin/lock/move/flairs | `forum` subcommands | `ForumsMixin.commandContributions.self = ['social/forum.yaml']` (born-with `ForumsApp`) | `Entry`, `subject` | on use | `entry`/`thread` resolve as `forum reply`'s does; `board` through `SubjectApi.resolve` |
| `inbox` | `inbox` | **new line**: `SubjectSubscriberMixin`'s own `commandContributions.self` (a mixin may carry one — `AcquaintanceMixin` does); `subject.yaml` is contributed at `Avatar.ts:392`, which is the precedent **not** to extend (P13); ⚠ a view nothing contributes is a dead verb — assert `help inbox` and the bare verb in the wire test | `notice` documents | on use | `read`'s arg optional, default per G8 |
| the commons | `subject make` | existing | `forum.yaml` subject row + the manifest claim | the row is read when `make` names a child of it | path |
| references, mentions | none (written in a body) | the editors' `@` / `[[` | stamped tags | resolvers built per stamp | — |
| Post / Chat modes | `cockpit mode post` | the mode menu reads `COCKPIT_MODES` | subscriptions | on entry | the validator reads the same list |
| `InboxSource` | — | the client subscribes at connect | the source's row at `/platform/idea/source/InboxSource` | stood up on first subscribe (the class must compose `SubscriptionSourceMixin` or the subscribe is refused `source`) | — |
| the kinds | — | — | `content/kinds/notice.yaml`, `draft.yaml` | an undeclared kind is refused at the write — W3's first test writes one of each | — |

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| No player-typed markup reaches another screen as markup, on any speech surface | W0 (+ W1 for the stamped tags) |
| A newcomer opens Chat, picks Help, types in the box, sees it arrive | W6, W8 |
| A newcomer opens Post, starts a board under `/forum`, posts, sees a Reddit row | W4, W6, W7 |
| A click inside a post or chat line opens something and never runs a command | W0 (D2), W2 |
| A person mentioned while away finds it in the inbox and the digest | W3 |
| Nothing typed is lost to a refusal, a closed tab or a restart | W6 (D12, D20) |
| Every holder-only act refuses everyone else with the reason; every removal shows its reason | W4, W5 (removal on G4) |

Unmapped: none. Gated on a gap: reacting to a post (G3), a moderator's removal of a post (G4), the non-wiki
reference kinds (G1) — each is a drive step that cannot pass until its ruling.

---

## Test & gate strategy

- **Unit:** the converter (W0's mid-line set, the corpus); `passthroughAllows` per policy; the stamp (forgery,
  ambiguity, picks, a URL inside code is not a link); `renderStamped`'s gate (assert on emitted bytes, never a tree);
  `Reference.web`; `SocialLogic.notice` (block, self, coalescing, offline); the home transport's rails; `amend` (each
  owner keeps their prefix); the `quote` component against a retracted entry; `SubjectLogic.make`'s grant branch and
  the P23 pair; the editor's round-trip corpus.
- **Wire (`packages/wire`):** the drive below. **Render (`e2e/`):** the walk — both modes, the composer keys, the
  toast, a phone width.
- **B2:** make each drive checkpoint fail once on purpose — especially 9 (forgery), 12 (mute), 14 (the kept text).

**The drive — every step's pace** (all blocking; the requirements name no soak drive):

| step | pace | wave | note |
|---|---|---|---|
| 1, 2 (+1a–1c) | instant · player (1c staged) | W0 | the census |
| 3, 4, 5, 6, 7 | instant · player | W4 | |
| 8, 9 | instant · player | W2 (+G1) | 8 also asserts no command but the open verb was sent |
| 10, 12, 13 | instant · player | W3 | |
| 11 | instant · staged | W3 | staged = Ava logged out by the harness |
| 14 | instant · staged | W2 + W6 | staged = an account under an hour old; the harness sets `moderation.automod.newAccountWindow` or creates Cy fresh — no new tool |
| 15, 16 | instant · player | W4 (+G4) | |
| 17 | instant · player | W5 | |
| 18 | instant · player | W4 (+G3) | |
| 19, 21, 24 (+24a) | instant · player | W7, W6 | |
| 20 | instant · player | W8 | |
| 22 | instant · player | W6 | two logins of one account |
| 23 | short · staged | all | **restart**: the harness's world restart; reads back subjects, flairs, pins (thread and chat), locks, edits + history, inbox, drafts, read marks, saved reactions. ⚠ Chat lines themselves are not expected back (the ring) — a pinned line is, because the pin holds its text |

No span steps, so no staged twins are owed.

---

## Risks & opens

- **R1 — W0 changes every chat line with markup after a space.** That is the fix, and it is wide: emphasis that
  never rendered mid-line now renders, on `say`, emotes, `dm` and channels. Reproduce #263 in a unit test **before**
  editing and let that test define the fix; then read the corpus diff per D3. ⚠ A player who types a literal
  `` CS0 `` between spaces beside a real code span still gets their own code substituted there — harmless (it is
  their text, escaped), and unchanged by this build.
- **R2 — two builds in one renderer.** build-2 has no plan yet. W1 adds methods and does not reorder the frozen stage
  list; W9 may touch `components/help.ts`. Merge master promptly and read what it brings to `WikiRenderer.ts`,
  `WikiRegistry.ts`, `lib/wiki/components/`.
- **R3 — who a person can name.** D7 rests on the belief store answering *whom does this person know by this name*,
  for people who are offline too. If it can only answer for loaded bodies, mentions of offline people need the
  durable name on the snapshot — stop and report rather than adding a name index.
- **R4 — the blocked-sender check for an offline recipient** needs `PersistableApi.storedField` on the recipient's
  contacts. If the read costs a snapshot load per notice, batch per post.
- **R5 — per-reader rendering cost.** `renderStamped` runs per entry per viewer per projection. A stamped body with no
  spoiler and no embed needs no walk: stamp records `plain: true` on the entry and the projection ships `body`
  as-is. Measure a 200-comment thread before and after; the flush is already batched.
- **R6 — the inbox with no bound** (G10) grows until the nightly wipe; after the wipe is turned off it needs the
  ruling.
- **R7 — TipTap bundle weight and the phone keyboard.** Lazy-load the document chrome; walk the inline composer on a
  phone width (Enter sends vs. a soft keyboard's Enter).
- **R8 — `mod delete` and a board holder.** The requirements say removal *stays* `mod delete` for *the Constabulary's
  and a holder's on their own*; the view's help says only a seat that moderates may use it. Whether a holder is
  admitted today is unverified — check `ModerationLogic`'s reach before W4 and fold the answer into G4.
- **Stop and ask, do not guess:** anything in the gap table; a kind with no read verb (W2); the spike failing (W6);
  R3.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| image upload, image spoilers | a `rich` embed name + the editor's node | forums-full-slate § 3 (*media ingest*) |
| strikethrough-adjacent presentation the slate lists but the requirements do not: horizontal rule, callout, code highlighting | `PRESENTATION_TAGS` + an editor node each | forums-full-slate § 2 |
| search | indexes `Entry.source`, never a render | wiki.md's search port |
| saved posts, crossposting, modmail | — | forums-full-slate § 4 |
| moderation by reach | reads the board's holder and openness | forums-full-slate § 5 |
| `editPolicy`, notification levels, roles, the durable chat edit trail | `ChannelCatalogue`'s `priorTexts` is the in-memory shape | chat-slate |
| polls anyone may ask under a subject | the `poll` embed (G2) | forums-full-slate § 7 *Left* |
| email / Discord push | `SocialLogic.notice` is the one producer | nowhere at alpha (ruled) |
| the Api-pass items | C6 | api-normalization-slate Part 8 |

---

## Critical files

Read first, in this order:

1. `docs/requirements/forums-requirements.md` · `docs/subsystems/forums.md` · `chat.md` · `wiki.md` §§ render
   pipeline, tag policy · `moderation.md` § Delete is a retraction · `record-layer.md` § Retraction ·
   `subscription.md` · `document-store.md` § the Api.
2. `packages/server/src/mud/api/mml/markdown.ts` · `tags.ts` · `mention.ts` · `api/__tests__/mml.corpus.test.ts`.
3. `packages/server/src/mud/platform/idea/WikiRenderer.ts` · `lib/wiki/render.ts` · `registry/WikiRegistry.ts` ·
   `api/wiki.ts` · `lib/wiki/components/help.ts`.
4. `platform/idea/api/ForumsLogic.ts` · `lib/forum/Entry.ts` · `Subject.ts` · `SubjectSubscriber.ts` ·
   `platform/idea/api/SubjectLogic.ts` · `registry/ForumSubscriptionRegistry.ts`.
5. `platform/idea/catalogue/ChannelCatalogue.ts` · `lib/comms/Comms.ts` · `platform/idea/api/RecordLogic.ts`
   (`retract`) · `ModerationLogic.ts` (`retractLine`, `automodRefusalImpl`) · `registry/ReactionRegistry.ts` (the
   gutter ring).
6. `platform/idea/api/SocialLogic.ts` · `lib/social/Acquaintance.ts` · `platform/idea/api/DocumentLogic.ts`
   (`saveMapImpl`, `saveStreamRecordImpl`, `AccessTokenStamp`) · `platform/idea/api/PlayerLogic.ts` (l.424).
7. `packages/types/src/index.ts` (`COCKPIT_MODES`, `FORUM_SCOPE_KINDS`, `ForumEntryRecord`, `ForumSubjectRecord`,
   `SUBSCRIPTION_SOURCES`).
8. Client: `layouts/ModeStage.tsx` · `components/ForumView.tsx` · `components/MmlRenderer.tsx` ·
   `components/CommandBar.tsx` · `components/social/*` · `store/forumActions.ts` · `services/websocket.ts`.
9. Content: `packages/content/platform/pack.yaml` · `content/kinds/subject.yaml` ·
   `content/platform/cmd/social/gathering/{forum,chat,subject}.yaml` · `content/platform/cmd/shell/cockpit.yaml`.

---

## Time ledger

Estimates in build-agent hours, for sequencing — not commitments.

| wave | est. | depends on |
|---|---|---|
| W0 #263 | 2 | — |
| W1 policy + pipeline | 5 | W0 |
| W2 references | 4 | W1 · G1 |
| W3 mentions + inbox | 7 | W1 · G5–G8, G10 |
| W4 Reddit basics | 7 | W1 · G3, G4, G9 |
| W5 chat edit/delete/pins | 4 | W1 |
| W6 editor + drafts | 9 | W2, W3 |
| W7 Post mode | 7 | W4, W6 |
| W8 Chat mode | 6 | W5, W6 |
| W9 other rich surfaces | 3 | W2 · G2 |
| W10 docs, drive, walk, suite | 5 | all |
| **total** | **~59** | |

Planning: the grounding survey and this document, one session (2026-12-21). W2–W5 are independent of each other after
W1 and can be ordered by which gaps are answered first.

---

## Master merges

- master 8900b4e840..b4928c0603 (2026-12-22, after W7): brings one soak wire file (`paths.soak.dirty.wire.test.ts`,
  #367) · drive/walk: untouched — no forums flow goes through it · suite: re-runs at /finalize · cost: 0.
- master b4928c0603..(merge a9cd3a1a82, 2026-12-22, at code-complete): brings 44 commits, all docs but one law row
  (`compact-law/…/offices-act.yaml`) · drive/walk: untouched — no forums step reads the Offices Act · suite: at
  /finalize · cost: 0.
- master 8637f07f9d..5f7ca7ebc6 (merge 98051265c9, 2026-12-23, in review): brings the sweep !914 (`LocomotionApi.go`,
  `rerunHeldLine`, five new ratchets — no branch site used a renamed name) and the alpha CMS !917 (the wiki reading
  card, `<help id>`, live https links in the wiki, `lint:mixin-order` / `lint:host-escapes`). Conflicts all in the
  render pipeline (`wiki.ts`, `WikiRegistry`, `markdown.ts`, `MmlRenderer`) + api-normalization § 8.14 (forums → § 8.15);
  D25 done (`{{help:x}}` → `<help id>` by `HelpApi.resolveTopic`); `Mml.toHtml` decides `<ref>` · drive: re-run on a
  fresh world **53/53** (386 s) · walk: touched — stations 2, 9, 10, 11 render through `MmlRenderer` (one `WebLink`
  now, master's), station 10's opener moved into `usePostModeOpener`; stations 1, 3–8 read no changed code.
- master ..da9035234e (2026-12-23): !921, gate message text and docs only · drive/walk: untouched · cost: 0.
- master da9035234e..b69ba52e2a (merge c36cfa91b2, 2026-12-24, in review): brings sanitation !918 (norms as house-rule
  provisions, amenities on the parcel claim, `Vacating`/`showOut`/`isSupplied` gone, `SecurityPolicies.ActorSubject`,
  tellings lensed per chronicle owner) and the soak batch !924. One conflict: `UNROWED_CODES_CEILING` (both sides −1 off
  958 → 956, measured). No branch site used a removed name. Naming check: master's lensing is the TROPE TELLING in a
  chronicle (`NarrativeLogic.roleAsKnownTo`); no forum or chat surface records a beat or tells one, so bylines (W3,
  named) and channel speakers (`bare`/`handle`) are unchanged — no conflict. test:near then surfaced two branch reds,
  fixed in fcf4da0e15: W12b's raw `cockpit.mode` read in `CardRegistry` → `SaxonbergClient.stageIsPage()`, and the
  recognition capture's `bare` is the name in full (W12) · drive: re-run on a fresh world **56/56** (531 s) · walk:
  untouched by master (no client, wiki, forum, chat or presentation code); the card fix touches stations 1, 6 and 8b (an
  arrival or reload in Post/Chat opens no room card unasked) — same behavior, now through `getCockpitMode()`; walk not re-run.

## Drive record

**Blocking drive, run 2 (2026-12-23, after the audit fix wave and the master merge; fresh world): 56/56, 509 s** — the
three new checks pass: an offline follower gets the followed-thread notice; `@channel` files to an away member; the
member list adds on sign-in and removes on sign-out. Server tsc clean.

**Blocking drive, run 1 (2026-12-23, fresh world, `forums.wire.test.ts`, WIRE_PORT=2031): 53/53 tests, 347 s** —
every requirements step 1–24 (+1a–1c, 24a) driven or its screen half assigned to the walk (map in the file's header).
Found on the way, all three in the test, none in the product: step 23 tripped automod's flood guard (it stages a dozen
writes in seconds — now under raised dials, as the crowd harness does), stood on an earlier step's introduction, and
inherited an earlier step's slow hold (it now stages with its own two people).

*(appended at build time)*

- W10 (2026-12-22): the steps W10 added, on an owned world — drive 2's mid-line italic ✓, drive 8 ✓, **drive 23 the restart ✓** (345 s; the world stopped in 14.3 s, 154 hosts captured, 0 failed), 24a ✓ (on a second boot, after its first check was fixed — the page's prose says *does not exist*, and `said()` is flattened). The file's other 49 steps last ran green in W9b (611 s); the whole file runs again at code-complete.
