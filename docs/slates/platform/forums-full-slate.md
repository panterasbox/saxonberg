# Forums, fully featured — the editor ladder, rich content, media, and moderation by reach

> **Status: DESIGNED** (2026-12-11, with the owner — every section below was ruled in conversation) · UNBUILT.
> **Left:** requirements and builds. Natural cut: (1) the editor engine + `rich` + references, (2) media ingest,
> (3) the Reddit-standard features, (4) moderation by reach (a law change plus a measurement). § Open lists what is
> still undecided.
> **Size:** several builds. Media ingest is shared substrate (the wiki and the CMS want it too).
> **Maturity:** designed · 2026-12-21 (§§ 1–5 ruled 12-11; §§ 6–7 built) · ⭐ **§§ 1, 2, 4 BUILT by the forums build
> (2026-12-22, `build/forums`)** except the items each section marks *Left* — what ships is
> [forums.md](../../subsystems/forums.md), [wiki.md](../../subsystems/wiki.md) § Two more entries,
> [chat.md](../../subsystems/chat.md), [social-graph.md](../../subsystems/social-graph.md) § The inbox. §§ 3 and 5 unbuilt.
>
> **Open items the forums build leaves** (beyond each section's *Left*):
> - **Offline fan-out, the rest waits on the person handle** ([person-targeting-slate § 3](../engine/person-targeting-slate.md)):
>   followers are a record now (the audit fix wave), so an offline follower of a followed thread and an away member
>   `@channel` names file their notice; an offline follower of a PRIVATE subject (no body to ask the read rule) and a
>   mention of an offline person still open nothing until then.
> - **The Chat and Post screen words are provisional** until the owner's screen design session (empty states,
>   placeholders, [☺], Back, the hover labels, Follow/Unfollow, the Remove box, the `@2` badge).
> - **No press editor** — `press post` has no compose prompt (the body is `--body`); deferred.
> - **DM read marks** — a DM's unread lasts the session; nothing on the account. Deferred.

The forums' engine ships ([forums.md](../../subsystems/forums.md), [forums-slate](forums-slate.md)): subjects, boards,
threads, replies, edit with a lossless trail, votes with the anti-snowball gate, follow, promote, the argument organizer,
live updates. What it lacks is the writing experience and the content. As found on 2026-12-11:

- A post body is **MML**, converted from markdown on the way in, under the `inert` tag policy — headings, lists, tables,
  emphasis, spoilers. **No links or mentions** (in our client a link issues a command), **no images** (nothing can
  upload; [wiki.md](../../subsystems/wiki.md) § *What this build does NOT do* names media ingest as shared missing
  substrate).
- The editor is a bare `<textarea>` (the `compose` prompt, Ctrl+Enter submits) with an "open in editor" hook stubbed.
  The client's only other editor is Monaco (the CMS).

## 1. The editor ladder — four rungs, one engine in the middle

> ✅ **BUILT** (forums W6): TipTap in two chromes (`components/editor/`), the output markdown in the article dialect
> (no `prosemirror-markdown` — CommonMark is not our dialect), drafts on the account, preview = the posted render.
> **Left:** the document editor for a **wiki article** (build-2's CMS), a **press release** and a **bill's text** (no
> compose prompt reaches them); `#` autocomplete; images in the editor (§ 3).

| rung | for | where |
|---|---|---|
| **Line** | one line, a command | the command bar (ships) |
| **Inline composer** | small, ephemeral, multi-line: grows from one line, renders formatting as you type, markdown shortcuts, a slim floating toolbar, `@`/`#`/`[[` autocomplete; gone when sent | chat, a reply, a comment, a compose prompt, a note on a card |
| **Document editor** | the same engine with full chrome: toolbar, headings, tables, images, embeds, autosaved drafts, preview as the reader sees it | a new thread, a wiki article, a press release, a bill's text |
| **Code editor** | Monaco | TypeScript, YAML, raw MML |

⭐ **Ruled: the inline composer and the document editor are ONE engine with two sets of chrome** (owner: *"yes one
engine"*). A reply grows into a full post by switching chrome on the same text, nothing lost. The candidate is
ProseMirror (via TipTap), with a schema mapped one-to-one onto MML's tags; the plan decides.

- **The tag policy is the editor's schema.** What a surface admits (§ 2) is enforced in one place, so the editor
  cannot produce what the server would refuse.
- **Markdown stays the typing language** in every rung, so the command line and scripting keep working; the server
  still converts on the way in (`Mml.markdownToMml`), and the editor's output is MML the same converter would have
  produced.

## 2. Rich content — presentation, references, embeds

> ✅ **BUILT** (forums W1, W2, W4, W9, W9b): `rich` replaced `inert`; references (`<ref>`, `[[…]]` across kinds with
> prefixes, web links with their domain); mentions stamped to a person; the quote, law-provision, help-topic and poll
> embeds (`{{kind:target}}` on a line of their own — owner, after W9); mentions and references in chat and DMs;
> releases rich; bill lines stamp links and mentions only. **Left:** strikethrough-adjacent presentation (horizontal
> rule, callout, code highlighting); an image embed and image spoilers (§ 3); a world thing opening its wiki page.

**Presentation** — what `inert` has, plus strikethrough, a horizontal rule, code blocks with syntax highlighting, and a
callout. Colored text stays out: staff and system styling are recognized by color (wiki.md § the tag policy).

**References** — links and mentions come back under two rules:

1. **A reference only opens, never acts.** Each kind maps to a read-only, viewer-scoped way of looking at its target —
   a thread, a post, a board, a wiki article, a help topic, a person's public card, a law, a bill — which opens a card.
   The author cannot choose the command a click runs.
2. **The author writes intent; the server stamps the tag.** `@Remy`, `[[Dave's Bar]]`, or a pick from autocomplete is
   resolved at write time into a tag the author cannot forge — the same rule that keeps a player from writing
   `<speech>`. A mention that resolves to a person **notifies** them (§ 4).

- A reference to a thing in the world (a mug, a room) cannot open a live view — you cannot `look` at what you are not
  near. It renders as the thing's name and opens its wiki page if one exists; otherwise it is plain text.
- ⭐ **Ruled: external web links are allowed**, shown with their domain (owner: *"allow external links"*). The forums
  are where the polity does real business, and a source link is part of an argument.

**Embeds** — blocks the server builds, also stamped at write time:

- a **quote of another post**, frozen at the version quoted (the edit trail makes that exact), linking to the original;
- a **poll**, on the shipped vote substrate ([votes.md](../../subsystems/votes.md));
- a transcluded **help topic** or **law provision** (the wiki's components);
- an **image** (§ 3).
- ⛔ **Not an object card.** A card showing what the author perceived would leak the author's perception to every reader.

**A fifth tag policy, `rich`**, between `inert` and the wiki's `all`:

| policy | admits | surfaces |
|---|---|---|
| `none` | nothing | `say`, emotes |
| `spoiler` | spoilers **+ mentions and references, inline only** | channels, `dm`/`tell` |
| `inert` | presentation | retired into `rich` |
| **`rich`** | presentation, references, mentions, embeds | forum posts, press releases, bill text |
| `all` | rich + any component | the wiki |

⭐ **Ruled: mentions and references come to chat and DMs** (owner: *"yes to chat"*) — inline only, no embeds.

## 3. Media ingest — one pipeline for every producer

The forums, the wiki, the CMS, a player's avatar image and the illustration tool all go through one ingest.

- **Upload goes to the backend, never straight to S3.** The server checks the file and **re-encodes** it — WebP,
  capped dimensions, a thumbnail. Re-encoding **strips metadata**, including GPS location from phone photos.
- **Content-addressed keys** (`upload/<hash>.webp`), so a duplicate is stored once.
- **A `MediaAsset` record per upload**: who, when, where used — and an **authorship** line, so an upload counts on the
  labor plane ([provenance.md](../../subsystems/provenance.md)).
- ⭐ **Every image has words: alt text is required.** This is a text game first — the terminal, the CLI and screen
  readers show the alt text, and search indexes it. An image without words is the one thing a text player cannot
  perceive.
- **Limits are law, not code** — a size cap in (start at 10 MB, re-encoded to well under 1 MB out), formats in (JPEG,
  PNG, WebP, GIF; stored as WebP), **no video at alpha**, a per-account storage quota and an upload rate limit.
- **Cost** — storage is cheap; bandwidth grows with players (a public bucket bills every view). CloudFront in front of
  the bucket caches and bills less per view — before the post-Super-Bowl Reddit push, not before the January streams.

**Moderation of images:**

- The audience is 13+, so the conduct code **bans sexual and gore imagery outright** — no "mark as adult" tier.
- **Every upload is hash-checked against known CSAM before it is stored** (Cloudflare offers a free tool); a match is
  reported to NCMEC as US law requires (18 USC 2258A). This is the one step that must be automatic.
- Everything else is **moderated after posting** — `conduct report`, `mod delete` and the moderation record that ship.
  The record keeps *that* an image was removed and why; **a removed image's bytes are actually deleted, including
  from the nightly archive** ([archive.md](../../subsystems/archive.md)) — some content must be kept nowhere.
- **Copyright safe harbor** (17 USC 512) needs a designated agent filed with the Copyright Office (a $6 online form);
  the terms of use name the takedown address.

⭐ **Ruled** (owner, 2026-12-11): **every member may upload** (no tenure gate — the quota and rate limit stop abuse
better than a gate that blocks newcomers); **a free quota only** at alpha (paying zorkmids for storage is an economy
question for the floor later); **image spoilers allowed**, blurred until clicked.

⭐ **The store has no diegetic object** — it is infrastructure, like Mongo (the owner asked; the answer was no). The
two edges where a picture enters and leaves the world do: the **print** and the **camera**, both in
[photography-slate](../trades/photography-slate.md).

## 4. Features — Reddit is the standard

> ✅ **BUILT** (forums W3–W9): unread per thread and channel on the account, Hot/New/Top, drafts, quote-reply,
> mentions that notify, edit history, preview, flair, retract (sealed), pin/lock/move, reactions saved on the post, the
> removal reason, the inbox, the toast, the login digest; follow/unfollow (Home is what you chose). **Left:** search
> (the shared search port), saved posts, crossposting, modmail, board-level paging beyond the live set.

> *"I generally stick with what reddit does as the standard."* — the owner

**Reading** — unread tracking per thread and board, kept on the account (it follows you across devices) · sorting and
paging (new, top, active; argument boards keep their own order) · **search** over titles and bodies, indexing the
**source**, never renders (a render is per-reader, so indexing it leaks spoilers — the wiki's shared "search port") ·
saved posts.

**Writing** — drafts autosaved to the account · quote-reply (§ 2's quote embed) · mentions that notify · visible edit
history (an "edited" mark opening the prior versions; the trail ships) · preview · post flair · crossposting.

**Retracting your own post** — the post shows "retracted by its author" and its text is **sealed** in the record
(courts can see it, readers cannot), not erased — the chat retraction that ships, and *nothing is erased, only closed*.
The exception is content that must be kept nowhere (§ 3).

**Organizing** — pin, lock, move a thread · board description and house rules at the top · reactions **saved on the
post**, reusing the emote reaction layer (closes [forums-slate](forums-slate.md)'s open "reactions on entries"
bridge as a persisted summary) · a reason shown when a post is removed · **modmail**, a board's shared inbox to its
moderators.

**Notifications** — in-game alerts for replies to you, mentions, and activity on threads you follow; a digest at login
for what happened while you were away. No email or Discord push at alpha.

## 5. Moderation by reach — the harm principle, measured

> *"If people want to say the n word in their own echo chamber I'm honestly okay with that. But as soon as one other
> person is in the room with them there's potential harm. This isn't me trying to make a real rule, I'm just
> illustrating the harm principle."* — the owner, 2026-12-11

Lighting a surface — any of a subject's four ([forums.md](../../subsystems/forums.md) § The four surfaces) — means
accepting a moderation mandate. It is **not one thing**: it depends on reach. Two measures, each answering a different
question:

**Openness — who CAN come in — decides which rules apply.** This is a question of consent: someone who joined an
invite-only circle chose its company; a stranger who wandered into a public board did not. Openness is **claimed**
when the surface is lit (it is the subject's audience, which exists; every surface the subject lights inherits it).

| openness | the rules |
|---|---|
| **Private** — you alone | the law only (illegal content is still scanned for) |
| **Circle** — invited members | the floor no consent can waive: threats, doxxing, illegal content, harassment of a member who wants out |
| **Community** — anyone may join | published house rules + the floor |
| **Public** — anyone can find and read | the full conduct code; the Constabulary's reach alongside the owner's |

**Actual reach — who DOES come — decides how much is owed.** Staffing scales with measured reach (distinct people who
read or posted over a recent window; the consumer ledger counts them), in thresholds set by law:

| actual reach | owed |
|---|---|
| you alone | nothing beyond the law |
| a few | answer reports yourself |
| dozens | a named moderator, a response time |
| hundreds | more moderators, a shorter response time, modmail |

⭐ **Why two measures** — the owner, on the first draft (which set the class by potential reach): *"it does seem like
it'd be hard to work your way UP the ladder … because it's all by who you CAN reach not who you DO reach."* Harm
happens to the people actually in the room, not the people who could be. So a new public board with one reader follows
public rules (cheap) and owes no staff; it grows into its obligations as people arrive. A circle has no size cap: 200
invited members keep circle rules (they consented) and owe 200-member staffing.

**Falling short is a ladder, never a sudden death:**

1. **Notice** — "50 people now read this; appoint a moderator within the grace period," with the fixes named.
2. **Grace period**, set by law.
3. **Suspension** — the surface goes **dark**: readable by its owner and the courts, new posts refused, nothing
   erased. It relights the moment the mandate is met.
4. **Appeal** to the courts at any rung ([court.md](../../subsystems/court.md)).

Suspension comes only from an obligation **actual reach triggered** and was missed — never from potential reach. The
same ladder covers failing a mandate already owed (a community whose reports sit unanswered past the window).

**Where it sits** — the openness rules and the reach thresholds, windows and response times are parameters of the
**Moderation Act** ([moderation.yaml](../../../packages/content/compact-law/documents/law/moderation.law.yaml)); its
private-versus-public line becomes these four rungs, and the founder writes the first values as received law. Every
rung lands in the moderation record ([moderation.md](../../subsystems/moderation.md)). The board owner holds the pen on
their board (pin, lock, remove), per the Act's private-versus-public line. Lens 7: the criterion (claimed openness,
measured reach), the appeal (the courts), the tier (law the floor can change).

## 6. ⭐⭐ Subjects by path (2026-12-12) **[DECIDED — the owner: *"both, /forum works, write it up"*]**

> ✅ **Built** by the floor build (2026-12-14); item 7's *groups by path* followed in the paths build (MR !905) — an
> audience names a group by its path.

From the path audit ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit*, candidate 1).
**What ships** ([forums.md](../../subsystems/forums.md) § The Subject layer): a subject's `title` is **flat-global and
unique** for a venue, `board/thread` for a promoted topic; its mutation gate is `owner` — **the creator's player id**,
forever; its audience is a `groupRef` (curated · bound · open); one catalogue resolves by global title.

1. **A subject is a document at a path** — the same shape as a body (floor's *bodies at paths*) — living under whoever it
   belongs to: the Compact's constitution subject at `/compact/subjects/constitution`, a sub-subject per article beneath
   it; a guild's subjects under the guild; the bar's gossip under Dave's Bar; ⭐ **a bill's debate at the bill's own path**,
   so the floor and the forum meet.
2. **The pen replaces `owner`** — whoever holds the subject's path controls it. A guild's subject belongs to **the guild**,
   governed by its own rules, not to the member who typed `make`; handing a subject over is a title transfer.
3. **A promoted thread is a child path** — `<subject>/<thread>` — inheriting the audience down the tree, which the
   board-scoped handle does by hand today.
4. **Names stop being globally unique** — two guilds may each have a *general*. A subject is named by its path, or its last
   word when unambiguous (the `--in` rule bodies use); where you are and what you belong to break ties.
5. ⭐ **Two homes for an ordinary player's subjects** (the owner: *"both"*):
   - **personal** — under your home, `/home/<you>/subjects/…`, yours by your home's title;
   - **the public commons — `/forum`** — **anyone may create a subject there**, and the creator is granted that subject's
     path: today's *anyone can start a public topic*, with real ownership.
6. **Free with the path** — packs ship subjects as documents (the law pack ships the constitution's); subscriptions key on
   the path; the CMS browses them; moderation by reach (§ 5) reads the owner's extent directly.
7. **The audience stays a `groupRef` for now** — groups by path is the audit's next candidate; openness (§ 5) is the audience
   as claimed.
8. **No migration** — `forum_subjects`, `forum_boards` and `channels` are nightly `wipe` today, so the alpha starts on the new
   shape. ⚠ It must land **before the wipe is turned off for launch**.

## 7. ⭐⭐ Votes by path — a vote lives under what it is about (2026-12-12) **[DECIDED — the owner: *"yes, write it up"*]**

> ✅ **Built** by the paths build (W7, MR !905, 2026-12-18) — items 1, 3, 4, 5, 6, 7: a vote is a `vote` document under
> what asked it (a bill's at `<bill>/votes/<version>`, an election's `vote`/`closing` under it, a jury's at `<case>/jury`,
> the show's polls at `/compact/executive/show/polls/<n>`), numbered per parent, its electorate declared; ballots stay in
> `ballots`, keyed by the vote's path and never addressable; `votes` retired ([votes.md](../../subsystems/votes.md)).
> **Left:** item 2's *anyone free to ask* under a subject — `poll ask` asks only under the show, by its pen (paths D28);
> polls under any subject wait for the subject's own rules.

From the path audit ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit*, candidate 6).
**What ships** ([votes.md](../../subsystems/votes.md)): one substrate (a question, 2–6 answers, one vote per account,
three secrecy modes); **numbered globally** (`n`, *the number people type*); **`about`** names the owner (a court case is
`court:case:<n>`) and *its owner ends it*; an `opener` and a `host`. Already slated: *"a vote is slated to become a surface
on a Subject — its audience, owner and listing from the subject, anyone free to ask"* (separation-of-powers-slate § 7u);
until then a poll is host-only.

1. **A vote lives under what it is about; `about` becomes its parent path** — a bill's vote under the bill
   (`<body>/bills/<n>/vote`); an election under the body; a jury under its case (`<court>/cases/<n>/jury` —
   [courts-slate](../society/courts-slate.md) § *Courts by path*); ⭐ **a poll under a subject** (`<subject>/polls/<n>`) — the
   slated *vote as a subject's surface*, now addressed. The show's polls live under the show's subject.
2. **Who may ask and end it is the parent's rules** — replacing `about` and its special cases: the court ends its jury; a
   subject's pen and audience rules decide its polls (*anyone free to ask*, as slated); a body's law decides its bills. **The
   opener stays — as attribution**, not authority.
3. **Numbered per parent**, as bills and cases are — *poll 3* is the third poll of the subject you are in; the global number
   goes. A vote is addressed by context or by path.
4. **The electorate is declared on the vote** — any account, or a group by path
   ([grouping.md](../../subsystems/grouping.md), built by paths !905 — a body's roll, a guild's members).
5. ⭐ **Ballots stay keyed and secret in the store — never addressable.** Secrecy depends on a ballot not being something you
   can browse to.
6. **A post's up/down votes stay separate** (`forum_votes` — a toggle on a post, not a question to an electorate; the floor
   build's ruling).
7. **No legacy shims** at deploy.

## Reuse ledger for the plan (2026-12-21, forums build)

| concept | what already does it | reuse or generalize |
|---|---|---|
| rendering a body | `WikiRenderer.render` (the wiki pipeline) · `Mml.markdownToMml` (chat, forums at write time) | forum bodies route through the pipeline; `rich` is its fifth policy; `inert` retires into it |
| markup escaping (#263) | the chat dialect's sentinel passthrough in `api/mml/markdown.ts` | fix in place; one converter for every speech surface |
| a clickable that opens | `MmlRenderer` clickable tags · the reading card (build-2, in flight) | references open the reading card or an existing card; no new command-issuing tag |
| mentions notify | `NotifyPolicy` / the `notify` verb (social-graph.md) · toasts | the inbox entry is new; the toast reuses notify's delivery |
| retraction | `RecordApi.retract` + `ChannelCatalogue.retractLine` (`mod delete`) | `chat delete` / `forum retract` call the same retraction as the author |
| edit history | the forums' lossless edit trail | `forum history` reads it; chat edit gains a trail on the same shape |
| reactions on posts | the emote reaction layer (reactions.md) | persisted summary on the entry (the slate's open bridge) |
| a subject anyone may start | `subject make` + the parcel pen (AccessApi.canAtPath) | `/forum` grants the maker the new path's pen; a home path by its title |
| unread / drafts / inbox | nothing (follow exists, no unread) | genuinely new, on the account |
| help-topic embed | build-2's help-topic wiki component (one prop: the help id) | reuse; do not build a second |

## Open

1. ~~**The engine**~~ — ✅ TipTap, confirmed by the round-trip spike (forums W6).
2. **The reach thresholds and windows** — first values for the Moderation Act (a few / dozens / hundreds as numbers).
3. **Openness per subject or per surface** — the audience is the subject's today; a subject with a public forum and a
   members-only chat would need it per surface.
4. **What counts as reach** — readers only, posters only, or both, and whether a lurker counts the same as a poster.
5. **Search** — shared with the wiki; whose build carries the port.

## Related

- [forums.md](../../subsystems/forums.md) · [forums-slate](forums-slate.md) — what ships; the older open questions.
- [wiki.md](../../subsystems/wiki.md) § the tag policy, § *What this build does NOT do* — media ingest, search.
- [message-rendering.md](../../subsystems/message-rendering.md) — `MmlRenderer`, the clickable tags.
- [moderation.md](../../subsystems/moderation.md) · the Moderation Act — the record, the Constabulary, house rules.
- [media.md](../../subsystems/media.md) — `MediaAsset`, the bucket, the house style.
- [photography-slate](../trades/photography-slate.md) — the print and the camera.
- [cms-slate](cms-slate.md) — the CMS's rich editor, the document editor's other consumer.
