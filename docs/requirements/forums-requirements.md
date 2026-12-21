# Forums and chat — requirements

**Kind:** feature + client
**Leads from:** kernel (first consumers: the Compact's subjects, the Help channel, and the new `/forum` commons — all shipped content)
**Scope estimate:** ~8 waves · ~24 blocking-drive steps · packs: platform, compact-law (the Moderation Act's notes), base-library (wiki pages) · ⚠ a shared mechanism changes — the markdown→MML conversion every chat line, `say`, `dm` and emote passes through (#263), so the plan carries a consumer census.

Go-live item 8. Chat is **Discord** and posts are **Reddit**: ordinary, familiar, nothing clever. Today the forum
and chat machinery ships (subjects at paths, boards, threads, votes, channels, DMs, anonymity), but a player meets it
through the terminal and a bare text box: posts cannot link or mention anyone, chat has no mentions, no inbox, no edit,
and an ordinary player cannot start a subject at all. This build gives chat and posts their own screens, one editor,
rich content on the wiki's one renderer, mentions with an inbox, and the Reddit basics — and closes a security hole
(#263) first. Seeds: [forums-full-slate](../slates/platform/forums-full-slate.md) §§ 1, 2, 4, 6 ·
[chat-slate](../slates/engine/chat-slate.md) (mentions, inbox, edit/delete, pins).

## What already exists

- **Verbs:** `forum` (list · on · post · reply · edit · read · vote · mature · promote · follow), `subject` (make · children
  · close · list), `chat` (list · join · leave · mute · unmute · who · on · history · anonymity · promote · anon), `dm`,
  `react`, `notify`, `conduct report`, `mod … delete` (a retraction everywhere the line went).
- **Subjects** live at paths and light up to three surfaces — the open forum, the ordered forum (argument map) and the
  chat. Votes have the anti-snowball gate; edits keep a lossless trail; updates are live.
- **Chat** keeps a 200-line history per channel, mute, anonymity (`--anon`), group DMs promotable to subjects, the Help
  channel.
- **The client:** a **Chat** mode whose rail lists subjects and whose page shows the subject's tabs (Open · Ordered ·
  Chat) above the terminal; the Open tab is a board (title + body boxes above a title-only thread list) and a thread
  (post, reply box, comment tree). Chat lines are terminal lines typed in the command bar. **Govern** shows the
  legislature over the same subject pages.
- **The wiki** has the one renderer (links, transclusions, spoiler gating); forum posts bypass it and are stored as
  inert text.
- **The law:** the Moderation Act 5.2 refuses a link from an account in its new-account period (one hour), and a
  refusal is not published.
- Found walking it (2026-12-21): a refused reply **clears the composer** and shows the reason only in the terminal;
  `subject make /forum/…` answers *"You do not hold the pen"* — there is no commons; #263 reproduced in Help.

**Therefore what is genuinely new here is:** the two screens (Chat as Discord, Post as Reddit), one editor in two
sizes, the `rich` content policy on the wiki's renderer (links that only open, mentions, quotes, polls, law
transclusions), mentions with an inbox, the Reddit basics (unread, drafts, quote-reply, visible edit history,
retracting your own post, pin/lock/move, saved reactions, a removal reason, flair), chat edit/delete/pins, the `/forum`
commons and personal subjects — and the #263 fix.

The reuse ledger for the plan is in [forums-full-slate § Reuse ledger for the plan](../slates/platform/forums-full-slate.md).

## Goals

- A chat line is never markup the sender typed: `a <bold>b</bold> c` and `hi *there* you` arrive as the writer meant,
  on every speech surface (#263, #86, #87).
- **Chat mode is Discord:** channels on the left, the conversation with its own composer in the middle, members on the
  right; unread counts and mention badges.
- **Post mode is Reddit:** boards on the left, a sorted feed of full rows, a thread with a nested comment tree,
  **Create post** opening the full editor.
- One editor, two sizes: the inline composer (chat, replies) and the document editor (a new post), the same text
  moving between them with nothing lost; markdown still typed.
- A post can link to a thread, a post, a board, a wiki page, a help topic, a person, a law or a bill, and to the web —
  and a click only ever **opens** something.
- `@name` reaches a person: they are told, and it waits in their inbox if they are away. Replies to you and new
  activity on threads you follow land there too.
- Anyone can start a public subject under `/forum`, and a subject of their own under their home.
- What you write is never lost to a refusal or a closed tab.

## Non-goals

- **Image upload** (ingest, re-encoding, the CSAM check, quotas, alt text) → its own build, *media ingest*
  ([forums-full-slate § 3](../slates/platform/forums-full-slate.md)); shared with the wiki and CMS.
- **Moderation by reach** (openness rungs, reach thresholds, the suspension ladder) → its own build (§ 5, a Moderation
  Act change).
- **Search** over posts → the shared search port, with the wiki ([wiki.md](../subsystems/wiki.md)).
- **Modmail**, **crossposting**, **saved posts** → the moderation-by-reach build (modmail) and forums-full-slate (the
  rest).
- **Email or Discord push** → nowhere at alpha (the slate's ruling).
- **Notification levels** beyond today's mute, **roles**, **player-channel succession/GC**, **regional channels**,
  **rules of order** → chat-slate, unchanged.
- **The ordered forum's screen** — the argument map keeps its current view inside Post mode; a redesign → forums-slate.
- **A Govern redesign** — Govern keeps its screens; a merged forum/chat view there is a later experiment.

## Placement

**Kernel and client.** Every copy of the game wants chat and forums, so nothing here is a pack: the platform pack
carries the verbs and the `/forum` commons row, base-library the player's wiki page, compact-law only notes against the
Moderation Act. The renderer is the wiki's — one pipeline, shared with build-2's CMS build by written agreement
(2026-12-21): **this build** owns the tag-policy table, `rich`, mentions, `[[links]]`, write-time stamping and the
quote/poll/law embeds, and routes forum bodies through the pipeline; **build-2** owns the public guest route and the
help-topic block, which this build reuses as its help embed. Embeds open the one **reading card** build-2 is making.

## Collisions

- **The Chat mode** becomes Discord: its subject rail is replaced by a channel list. Forums move to the new **Post**
  mode. Govern is untouched.
- **Help** (`/world/saxonberg/post/channels/help`) — the first channel a newcomer meets; it gets the composer and
  members list like any other.
- **The Compact's 21 law subjects, the Floor, the Capital House, the Show** — their boards appear in Post mode under
  *Compact*, their chats in Chat mode under *Compact*.
- **Bill text and press releases** use `rich` too (the slate's table); their writers get the document editor.
- **The terminal's Chat filter** keeps showing chat lines; `chat`, `dm`, `forum` keep working from the command line.
- **The Moderation Act 5.2** (links from new accounts) — the refusal now shows at the composer and keeps the text.
- **`dm`** — mentions and references come to DMs, inline only.

## The surface

### The command sheet

Every existing verb keeps its syntax. Added or changed:

| command | what it does |
|---|---|
| `chat <channel> <message>` | unchanged; `@name` and `[[page]]` in the message are resolved and stamped |
| `chat edit <#> <message>` | edit your own line; it shows *(edited)* |
| `chat delete <#>` | retract your own line (as `mod delete` does for a moderator) |
| `chat pin <#>` · `chat unpin <#>` | the channel's holder or its moderators pin a line |
| `chat pins <channel>` | list a channel's pinned lines |
| `forum post <board> <body> [--title <t>] [--flair <f>]` | `--flair` added |
| `forum reply <entry> <body> [--quote <entry>]` | `--quote` embeds the quoted post as it stood |
| `forum retract <entry>` | retract your own post: it reads *retracted by its author*, its text sealed |
| `forum history <entry>` | the edit history: each prior version, with its time |
| `forum pin <thread>` · `forum unpin <thread>` | the board's holder pins a thread to the top |
| `forum lock <thread>` · `forum unlock <thread>` | the holder closes a thread to new replies |
| `forum move <thread> <board>` | the holder moves a thread to another board they hold |
| `forum flairs <board> [add <f> \| remove <f>]` | list, or (holder) set, a board's flairs |
| `subject make /forum/<name>` | **anyone**: starts a public subject; you hold its pen |
| `subject make ~/subjects/<name>` | starts a subject under your home; you hold it by your home's title |
| `inbox` | your mentions, replies to you and followed-thread activity, newest first, unread marked |
| `inbox read [<#> \| all]` | mark read |
| `react <expression> --post <entry>` | react to a post; saved on the post with the full emote |
| `forum remove <entry> <reason>` | the board's holder or the Constabulary removes a post; it reads *removed by a moderator — <reason>* |

Removing someone else's post or line stays `mod delete` (with a reason — below).

### How a person gets the verb

All **innate**: every person has `chat`, `forum`, `subject`, `inbox`. Pin/lock/move/flairs answer only for whoever
holds the board's (or channel's) path; `mod delete` stays the Constabulary's and a holder's on their own. Anyone else
sees the refusal reason, e.g. *"You do not hold the pen at /forum/tavern-talk."*

### The transcript

```
> chat help hi <bold>there</bold> and *you*
[Help] You: hi <bold>there</bold> and you          ← the tag is shown as typed text; *you* italic

> chat floor agreed @Remy — see [[Votes Act]]
[Floor] You: agreed @Remy — see Votes Act           ← @Remy and Votes Act are clickable; Remy is told

> chat floor @Re
Which Re? Remy (the Floor), Reese (Help). Write @Remy or @Reese.

> chat edit 4 agreed @Remy, weekly — see [[Votes Act]]
[Floor] You: agreed @Remy, weekly — see Votes Act (edited)

> chat delete 4
You retract your line in Floor.

> chat pin 7
(you do not hold #floor)  You do not hold the pen at /compact/legislature/floor.

> subject make /forum/tavern-talk
You start /forum/tavern-talk. It is yours; its forum and chat are open to everyone.

> forum post tavern-talk "Should the bar open Sundays?" --flair proposal
Posted thread 'Should the bar open Sundays?' (#6b29…) [proposal].

> forum reply 6b29 "Yes — Dave said so." --quote 6b29
Replied (#7c31…).

> forum reply 6b29 "source https://example.com"           (an account under an hour old)
New accounts can't post links for their first 1 hour. Your reply is kept in the composer.

> forum retract 7c31
You retract your post. It now reads "retracted by its author".

> forum history 6b29
#6b29 — 2 versions
  v2  10:14  (current)
  v1  10:02  Should the bar open Sundays?

> inbox
Inbox — 3 unread
● Remy mentioned you in #floor · 2m      "agreed @dev…"
● Wren replied to your post in tavern-talk · 1h
  New reply in "Weekly sittings?" (followed) · 3h
```

Empty: `inbox` → *"Your inbox is empty."* `chat pins help` → *"Nothing is pinned in Help."*

#### The G7 lines (owner approved 2026-12-21: *"approved, lock freezes edits too"*)

```
> chat pin 7
You pin line 7 in Floor.
> chat unpin 7
You unpin line 7 in Floor.
> chat pins floor
Pinned in Floor:
  7  Remy: we sit weekly from Monday · pinned by dev, 2h
  3  dev: read the Votes Act first · pinned by dev, 1d

> forum pin 6b29        You pin "Should the bar open Sundays?" to the top of tavern-talk.
> forum unpin 6b29      You unpin "Should the bar open Sundays?".
> forum lock 6b29       You lock "Should the bar open Sundays?". No new replies.
> forum unlock 6b29     You unlock "Should the bar open Sundays?".
> forum move 6b29 general
You move "Should the bar open Sundays?" from tavern-talk to general.
> forum flairs tavern-talk
Flairs in tavern-talk: proposal · question · news
> forum flairs tavern-talk add event       You add the flair "event" to tavern-talk.
> forum flairs tavern-talk remove news     You remove the flair "news" from tavern-talk.
> forum remove 7c31 off-topic
You remove the post. It now reads "removed by a moderator — off-topic".

> inbox                                     (G8 — the listing is numbered)
Inbox — 3 unread
1 ● Remy mentioned you in #floor · 2m      "agreed @dev…"
2 ● Wren replied to your post in tavern-talk · 1h
3   New reply in "Weekly sittings?" (followed) · 3h
> inbox read 2          You mark 1 entry read.
> inbox read all        You mark 3 entries read.
```

Empty: `forum flairs` → *"Flairs in tavern-talk: none."*

Refusals:
- not your line / post → *"That isn't your line."* / *"That isn't your post."*
- a line gone from the history → *"Line 12 is no longer in Floor's history."*
- a flair the board lacks → *"tavern-talk has no flair "rumor". Its flairs: proposal · question · news."*
- already retracted → *"That post is already retracted."*
- an edit or reply in a locked thread → *"That thread is locked — no new replies or edits."* ⭐ **A lock freezes edits
  too** (owner).
- `forum move` to a board you do not hold → the existing *"You do not hold the pen at /forum/general."*
- an unknown `@name` → *"No one here goes by @Zed."*
- `@here` / `@channel` without the seat → *"Only Floor's holder and its moderators can use @channel."*

### What others see

- A mentioned person gets one line (terminal and toast): *"Remy mentioned you in #floor."* — and the inbox entry.
- A thread's author gets *"Wren replied to your post in tavern-talk."*; a follower gets the followed-thread line in the
  inbox only (no toast).
- An edited chat line shows *(edited)* to everyone holding it; a retracted one is replaced where it was delivered.
- A retracted post reads *"retracted by its author"*; a post a moderator removed reads *"removed by a moderator — <the
  reason>"*.
- A pinned line or thread carries a pin mark; a locked thread says *"Locked — no new replies."*

### Names

**Chat** (the Discord mode) · **Post** (the Reddit mode) · **Create post** · **Inbox** · *(edited)* · *retracted by
its author* · *removed by a moderator* · *Locked* · **flair** · **Hot / New / Top** · the board groups **Home**,
**/forum**, **Your boards**, **Compact**; the channel groups **Compact**, **Saxonberg Post**, **Direct messages**
(grouped by who holds the channel's path) · the policy **`rich`**.

### Defaults and settings

- Chat mode opens on the last channel you read; Post mode on **Home** (the boards you follow), sorted **Hot**.
- A new subject under `/forum` lights its open forum and its chat; public; no flairs until its holder sets some.
- Drafts autosave to your account as you type, per place (a channel, a reply, a new post), and come back on another
  device.
- Unread: per channel and per thread, kept on your account.
- Mentions always notify, even in a muted channel (mute silences ambient lines, not your name).
- `chat edit`/`delete` have no time window at alpha (the slate's `editPolicy` waits in chat-slate).

### Costs and who may

Free. Starting a subject under `/forum` — anyone; under your home — you. Pin/lock/move/flairs — the path's holder.
`@here`/`@channel` mass mentions — **the channel's holder and its moderators only**. A mention of someone who has
blocked you does not reach them.

### What happens on its own

- A mention, a reply to you, or new activity on a followed thread writes an inbox entry; a mention and a reply also
  toast if you are online.
- At login, a one-line digest: *"While you were away: 2 mentions, 1 reply, 4 followed threads with new posts — `inbox`."*
- Unread counts update live.

### The law's notes

- **Moderation Act 5.2** — the link refusal stands; *"A refusal is not published"* holds (the reason is shown only to the
  writer). Nothing owed to the code beyond showing it at the composer.
- **A removal reason** — `mod delete` already records why; this build shows it on the removed post. Nothing new owed.
- Moderation by reach's rungs are owed in their own build (non-goals).

### The author's surface

A pack ships a public subject as a document under `/forum/<name>` (or anywhere it holds), with optional `flairs:`.
Nothing else new for authors.

### Who carries it

The inbox, drafts and unread are an **account's** (players). NPCs do not read the inbox; a mention of an NPC renders as
its name and notifies nobody. Mentions resolve **people** (players and Cast); an Extra renders as plain text.

### The examples it ships

`/forum/general` — the commons' first board, so Post mode is not empty on day one (lens 3b: the polity needs a place to
do something we did not plan). Its description is the house rules line: *"Anything goes that the Conduct Code allows."*
Nothing else seeded.

### The screen

**Chat mode = Discord**
```
┌ channels ─────────┬ #floor ───────────────────────────────┬ members ─────┐
│ COMPACT           │ Remy    10:02  we should sit weekly    │ ● Remy       │
│  # floor      3   │ Wren    10:03  @dev thoughts?          │ ● Wren       │
│  # capital        │ dev     10:04  agreed — Votes Act ↗    │ ○ dev        │
│ SAXONBERG POST    │                                        │              │
│  # help           │ (pinned ▸)                             │              │
│ DIRECT MESSAGES   ├────────────────────────────────────────┤              │
│  @ Remy       1   │ Message #floor…          [B][I][@][☺] │              │
└───────────────────┴────────────────────────────────────────┴──────────────┘
```
- Left: your channels grouped by holder, DMs last; unread counts, mention badges.
- Middle: the stream, a composer at the bottom (Enter sends, Shift+Enter a new line, `@` and `[[` autocomplete);
  each message's hover menu — react, reply, edit/delete your own, pin (holder/moderator).
- Right: members, present ones marked.

**Post mode = Reddit**
```
┌ boards ───────────┬ /forum/tavern-talk   [Hot ▾]          [+ Create post] ┐
│ HOME (followed)   │ ▲ 42 ▼  Weekly sittings?   [proposal]                  │
│ /forum (all)      │         by Remy · 3h · 12 comments · ● 2 new           │
│ YOUR BOARDS       │         "Should the Capital House meet weekly? …"      │
│  tavern-talk      │ ▲  7 ▼  …                                              │
│ COMPACT           │                                                        │
│  floor · capital  │                                                        │
└───────────────────┴────────────────────────────────────────────────────────┘
```
- Left: Home (followed), the `/forum` commons, your boards, the Compact's.
- Middle: the feed — Hot · New · Top; a row is score, title, flair, author, age, comments, new-since-you-read, a
  one-line snippet. Pinned threads first.
- A thread: the post, then a nested comment tree; each comment has reply, quote, react, and (yours) edit · retract ·
  history; *(edited)* opens the history.
- **Create post** opens the document editor: title, body with a toolbar, flair, preview as a reader sees it, the draft
  saved.
- A refusal shows under the composer, and the text stays.

**The mode list:** Chat · Post · Explore · Watch · Build · Govern. **The terminal** stays the game.

## Surface decisions

- **Chat is Discord, Post is Reddit** (owner, 2026-12-21: *"Chat = Discord, Post = Reddit … this isn't rocket
  science"*). Govern stays the Compact's own screen and is where a merged view may be tried later.
- **Scope** (owner): #263 + rich posts on one renderer + mentions and inbox + the editor + the Reddit basics; media and
  moderation by reach are separate builds.
- **Thread rows are Reddit rows** (owner).
- **`/forum` and personal subjects both ship** (owner).
- **A refusal keeps your text and shows why in place**; drafts save to the account (owner).
- **A reference only opens, never acts; the author writes intent, the server stamps the tag** (slate § 2, ruled
  12-11). External links allowed, shown with their domain. **No object cards** (they would leak the author's
  perception).
- **Mentions and references come to chat and DMs, inline only** (slate § 2).
- **One editor engine, two sets of chrome** (slate § 1).
- **A mention resolves to a person, never a name** — an ambiguous `@Re` asks which; names are not unique.

## Lens pass

- **1 pedagogy** — the Compact's debate needs to be readable and citable: a post that links the provision it argues
  about, quotes the post it answers, and shows its edit history is a civics lesson in how argument works. Derivable:
  every rule a player meets (link refusal, pin, lock) names who decided it.
- **2 creative expression** — the ordinary case is typing markdown in a box, no code; the bespoke case is a pack
  shipping a board with its own flairs and description. Personalization is the board's, by its holder's pen.
- **3a immersion** — the forums are out-of-world (Discord and Reddit are honest about being that); the in-world
  surfaces (`say`, the room) are untouched. **3b participation** — `/forum` is the hole the polity fills: anyone can
  start a board we did not plan.
- **4 values** — the undecidable here is *who may mass-mention*: decided as the holder and moderators (the polity can
  change it later through its house rules). Retraction seals rather than erases (*nothing is erased, only closed*).
- **5 continuity** — chat and posts are not epoch-bound; the same commands answer from the terminal, the MCP and the
  screens.
- **6 economy** — nothing produced or consumed; storage and attention are the costs, bounded by the 200-line chat ring
  and the account's inbox.
- **7 governance** — a removal judges a person's words: the criterion is the Conduct Code, the appeal is
  `conduct`/the courts, the tier is the Moderation Act (polity-amendable). The reason is shown on the removed post.

## The drive

Pace: all `instant` or `short`; nothing spans. `player` = player verbs and screens only; `staged` = wizard setup.

### Blocking drive

1. `instant · player` — `chat help hi <bold>there</bold> and *you*` → a second player sees the tag as text and *you* in
   italic; `say` and `dm` the same (#263).
2. `instant · player` — `say hi *there* you` → italic, no asterisks (#87).
3. `instant · player` — Ava: `subject make /forum/tavern-talk` → she holds it; it lists in Post mode under /forum.
4. `instant · player` — Ava: `subject make ~/subjects/notes` → under her home, hers.
5. `instant · player` — Bo (another player): `forum pin` on Ava's thread → refused with the pen line.
6. `instant · player` — Ava posts with `--flair proposal` after setting `forum flairs tavern-talk add proposal`; the row
   shows score, title, flair, author, age, comments and a snippet.
7. `instant · player` — Bo replies with `--quote`; the quote shows Ava's post as it stood; Ava then edits her post —
   the quote is unchanged; `forum history` shows two versions.
8. `instant · player` — Bo writes `[[Votes Act]]`, `@Ava`, `https://example.com` in a reply → a law link, a mention, a
   link showing its domain; clicking each opens a card / the reading card / the web, and **runs no command**.
9. `instant · player` — Bo tries to forge `<mention stuff-id=…>` and a raw command tag → stored as text.
10. `instant · player` — Ava's inbox: the mention and the reply, unread; a toast arrived while she was online.
11. `instant · staged` — Ava logged out; Bo mentions her; she logs in → the digest line; `inbox` lists it.
12. `instant · player` — Ava mutes #floor; Bo mentions her there → still notified.
13. `instant · player` — `@Re` with two matches → asks which; Bo's `@here` in a channel he does not hold → refused.
14. `instant · staged` — Cy (an account under an hour old) replies with a link → refused under the composer, the text
    kept.
15. `instant · player` — Bo `forum retract` → reads *retracted by its author*; a moderator `mod delete` with a reason →
    *removed by a moderator — <reason>*.
16. `instant · player` — Ava `forum lock` → Bo's reply refused *Locked*; `forum move` to her other board → the thread
    moves.
17. `instant · player` — chat: `chat edit` → *(edited)* for both; `chat delete` → retracted for both; Ava pins a line in
    her channel → `chat pins` lists it.
18. `instant · player` — react to a post; it persists across a reload of the thread.
19. `instant · player` — Post mode: Hot/New/Top reorder; a pinned thread stays first; the unread mark clears on reading.
20. `instant · player` — Chat mode screen: channel list with unread and mention badges, the stream, the composer (Enter
    sends, Shift+Enter a newline, `@` autocomplete), the member list.
21. `instant · player` — the document editor: write a post with a heading, a list and a law link; switch a reply into
    the full editor and back — nothing lost; preview matches the posted render.
22. `instant · player` — a draft: type a reply, close the tab, reopen on another login → the draft is back.
23. `short · staged` — **restart**: subjects, flairs, pins, locks, edits and their history, inbox entries, drafts,
    unread and saved reactions all read back.
24. `instant · player` — Govern still opens a law's subject page and the docket, unchanged.

### Soak drive

None — nothing here depends on the clock.

## Acceptance criteria

- No player-typed markup reaches another player's screen as markup, on any speech surface.
- A newcomer can open Chat, pick Help, type a message in the box under the conversation and see it arrive.
- A newcomer can open Post, start a board under `/forum`, post a thread and see it as a Reddit row.
- A click on anything inside a post or a chat line opens something and never runs a command.
- A person mentioned while away finds it in their inbox and the login digest.
- Nothing a person types is lost to a refusal, a closed tab or a restart.
- Every holder-only act refuses everyone else with the reason; every removal shows its reason.

## Owner rulings on the last five (2026-12-21: *"yes to all five"*)

1. `@here` / `@channel` — the channel's holder and its moderators only.
2. Flair — the board's holder sets the list; a post picks one or none.
3. `/forum/general` ships as the commons' first board: *"Anything goes that the Conduct Code allows."*
4. Chat edit — no time window at alpha.
5. The inbox verb is `inbox`.

## Cross-references

- [forums-full-slate](../slates/platform/forums-full-slate.md) · [chat-slate](../slates/engine/chat-slate.md)
- [forums.md](../subsystems/forums.md) · [chat.md](../subsystems/chat.md) · [wiki.md](../subsystems/wiki.md) ·
  [message-rendering.md](../subsystems/message-rendering.md) · [reactions.md](../subsystems/reactions.md) ·
  [moderation.md](../subsystems/moderation.md) · [client-shell.md](../subsystems/client-shell.md)
- In flight: build-2's CMS build (the wiki pipeline's guest route, the help-topic block, the reading card).
- Issue #263 (closes #86, #87).
