# Moderation go-live — requirements

**Kind:** feature
**Leads from:** kernel (first consumer: the realm's own Constabulary seat over the Help channel, places, accounts and the
stream relay — all exercised in this build)

Before the owner invites the stream into the game, the people who keep order need tools, and the people kept in order
need to see what was done to them and why. Nothing of that ships: no mute, ban, report, block or log exists. This build
is **build 0** of the order in [demand-slate § 6b](../slates/society/demand-slate.md) — before the power utility — and
delivers [moderation-slate § 19](../slates/society/moderation-slate.md)'s go-live list plus the host's slur filter
(§ 25) and [go-live-slate § 4](../slates/platform/go-live-slate.md)'s automod and emote-only mode.

**What a sanction is.** A restriction on a **person** — bound to the account, so every character on it — placed at
**one node** of the extent tree (a channel, a place, the realm, a network), blocking only what lands at or beneath it,
issued from **a seat** whose extent covers that node, **citing a rule** of the conduct code, running on **real time**
and active only while *now* is before its end, and written to **one append-only record** read three ways: the offender
sees their own entries, a seat holder sees history within their extent, the public sees every act naming the **seat**,
never the offender. Personal mute is *attention* (on yourself, silent), block is *privacy* (the other meets a refusal);
neither is moderation (§ 2). It is out of the fiction and epoch-free.

## What already exists

The survey (2026-11-29); the code-level ledger is
[moderation-slate § 26](../slates/society/moderation-slate.md).

- **Verbs.** `chat mute` silences a channel for yourself; `party kick`; the wiki's moderators delete pages. No `mute`,
  `ban`, `eject`, `report`, `appeal`, `ignore` or `block` exists.
- **Governance.** Five seats (the PM, three Speakers, the Governor), the founder the default holder; no High Constable,
  Constabulary or moderation committee. What a seat grants is already data on the seat.
- **Chat.** Three standing channels — Help, Global, Chat. Global and Chat were retired in design on 2026-11-18 but still
  ship. No channel has moderation, and a chat line can never be removed.
- **Comms.** `dm` (one target, or an ad-hoc group up to ten) refuses only for want of a device. No block, no stranger
  refusal.
- **Emotes.** Slots are entities or free text; seven catalog emotes take a free manner. No strict mode.
- **The line.** A received line carries its speaker, and its gutter number already resolves back to that speaker
  (`react --msg`); long-pressing a line offers React, Reply, Tell, Look. Scrollback is private to its owner and keeps no
  speaker.
- **Notify.** Per-person rules over groups; covers presence, never drops speech.
- **Accounts.** Linked Google, Twitch and Kick; the account's characters; creation dates. No disable flag. The client's
  address is seen at connect and never kept. Nothing ends a live session short of shutdown.
- **Names.** Character names have form rules and a five-word reserved list; no word filter anywhere else.
- **The relay.** Twitch chat in (messages only — no delete or ban events, message ids dropped), `tune` out as the linked
  user; YouTube and Kick read-only.
- **Rate limits.** Only on the relay's outbound posts and on presence notices.
- **The Compact tree** holds organizations only; the constitution and the conduct code exist only as repo docs.
- **In flight.** build/the-exchange moves `dm`, `reply` and `chat` into the Messages app — the same paths this build
  gates. The other siblings (cast-in-winter, pain) touch none of this.

**Therefore what is genuinely new here is:** the sanction and its record, the realm's enforcement seat, ending a session,
the remembered address, a report's evidence, the slur filter, automod, and the expression gate that makes emote-only
possible. Targeting, place refusal, real-time expiry and the delivery gates all ride shipped pieces.

## Goals

- The owner, as caretaker **High Constable** of the **Constabulary**, can stop any person's harm anywhere in the realm
  in seconds — by the line they said, a report about them, or their name, account or Twitch login.
- Four tools, each at the node where the harm landed: **delete** a line · **mute** (or **emote-only**, the lightest
  hold) · **eject** from a place, a channel or the realm · **ban** from a place, a channel or the realm, at the
  **character**, **account** or **network** level.
- Every act **ends on its own**; lifting, extending or shortening is a new entry, never an edit.
- Every act is a **hold** or a **sentence**. Holds expire, at the latest at the two-week backstop; only the operator, as
  judge, enters a sentence, and it says *reviewed by the operator*.
- The sanctioned person is told **what, which rule, which seat, until when, and how to appeal** — at once and at next
  login.
- Anyone can read the **conduct code** and the **public log** — in the game and on the web, signed in or not.
- Anyone can **report** a person or a line; the report carries the lines they were delivered; the reported person never
  learns who.
- The sanctioned can **appeal**; an appeal of the operator's own act is labeled honestly as awaiting a second reviewer.
- Anyone can **ignore** a person (their speech stops reaching you; they never know) and **block** one (their DMs,
  remote emotes and group-DM invitations are refused, worded as a stranger refusal).
- The **host's slur filter** refuses a short list of unambiguous slurs — whole words and common evasions, never
  substrings — on every shared surface, external chat included, with a plain reason.
- **Automod** slows floods, trips a circuit breaker on spikes, limits brand-new accounts for their first hour, and flags
  the rest; a moderator can override every part of it but the slur list.
- **The relay** retracts a line Twitch deleted, offers *also on Twitch* to a seat holder who is one of the owner's Twitch
  mods, and lets a sanction attach to an unlinked chatter.
- **Global and Chat are retired** (archived; history kept); Help stays.
- Everything above **survives a restart**.

## Non-goals

- **The moderation ladder** (bands in the `moderation` Discipline, a seat's ceiling — § 25e, § 25i) → the **Staffing**
  build (go-live build list), which ships the Discipline and the placement exam that set bands. Until then a tool is
  gated by seat and extent.
- **Hiring** (`applications`, the moderators' group, deputizing, the placement exam) → **Staffing** (go-live § 5, § 5a).
- **The `cases` docket, pleas, written statements, `case decide`, lapsing, the advisory jury, polls** → **Court**
  (go-live § 6, § 12).
- **Prison** — imprisonment instead of a ban for an invested character → **the launch prison**, now on the go-live
  build list after Court ([prison-slate § 6a](../slates/society/prison-slate.md)); rehabilitation content stays its own
  conversation (moderation-slate § 16c). The character ban ships as the stand-in § 8 calls it.
- **The hock and restitution** → moderation-slate § 17 (nothing to restitute yet).
- **The re-entry ladder for login** (declared fallbacks, step outward) → moderation-slate § 9; this build uses its eject
  half only.
- **House rules per space, the discoverability line, the lowest common holder, the reserved list's routing** →
  moderation-slate § 23.
- **Moderators who preside** (speaking queue, slow mode by a moderator, splitting threads, flood mute as a presiding
  tool) → moderation-slate § 25.
- **LLM triage** → moderation-slate § 25 (*sorts, never decides*); later.
- **The raid dial** beyond the circuit breaker → moderation-slate § 20.
- **Ghost accounts** for external chatters → moderation-slate § 10 (a sanction on the external id suffices first).
- **YouTube and Kick moderation** → manual in their own tools; Kick's events unverified (moderation-slate § 20).
- **Automatic mirroring of the conduct code** to Discord, Twitch, YouTube and panterasbox.com → nowhere, deliberately:
  the owner copies the canonical text by hand.
- **The watch-house and the other bodies' rooms** → moderation-slate § 25h / saxonberg-city-slate.
- **Standing for moderation** → nowhere yet: consumer standing waits (go-live § 14); the service is not recorded as a
  mint.
- **Comms trust tiers** (stranger → acquaintance → trusted) → comms-slate; block is a list, not a tier.

## Placement

**Kernel, in the platform pack.** Moderation is platform-wide by definition — every realm needs it, and every speech
path, every place and every login passes through it. The seat and its committee are platform content beside the five
existing seats. The conduct code is a document in the **Compact tree**. The manner vocabulary is the **expression**
pack's. The **slur list is the operator's**, per instance — the host's floor, not the realm's content — and lives with
the operator's other per-instance data ([deployment.md](../deployment.md)).

**A second instance needs no code:** a guild's channel moderator, a venue's bouncer or the show's crew is another seat
carrying grants over its own extent — rows, in a later build.

## Collisions

- **Help** — the one public channel that stays; it is where the drive's slurs, floods and reports happen. The Post is
  meant to moderate it (§ 24); at launch the Constabulary covers it.
- **Global and Chat** — retired; anyone subscribed simply stops seeing them.
- **The lounge** — the last resort for an ejected body only when nothing above the place admits them; an eject from a
  place never sends someone there first.
- **Every speech verb** — `say`, `shout`, `emote` (catalog and free-form), `chat`, `dm`, `reply`, remote emotes,
  `tune`, and lines relayed from Twitch: each now consults mute, emote-only, ignore, block and the slur filter.
  ⚠ build/the-exchange is moving `dm` / `reply` / `chat` into the Messages app; the gates go on whichever path lands
  first.
- **Character creation, profile lines, list names** — the slur filter now refuses there.
- **Login and account creation** — an account ban refuses login; a network ban refuses a new account.
- **The long-press line menu** — gains **Report** for everyone and **Moderate** for a seat holder.
- **The homepage footer** (front-page sources) — gains the conduct code beside Discord and Privacy.
- **The founder** — now holds a sixth seat; the masthead still shows only the PM.
- **The Twitch relay** — the owner re-authorizes Twitch once, for the new events and the moderator scope.

## Surface decisions

### Who holds the realm
A sixth office, the **High Constable**, owning the **Constabulary**; the founder holds it by default as caretaker
(§ 25g); its reach is the realm. *Lens 7.*

### The verbs — three nouns
*(W11, the owner, 2026-11-30: "you minted like a zillion new verbs" — an institution's acts are subcommands of its noun.)*

| command | who | does |
|---|---|---|
| `mod mute <who>` | a seat holder | silences them at a node for a time; `--emote-only` for the lightest hold |
| `mod eject <who>` | a seat holder | out of a place, a channel, or the realm (the session ends) now |
| `mod ban <who>` | a seat holder | bars them at a node; `--character` · `--account` · `--network` |
| `mod delete <line>` | a seat holder | removes a line; everyone who saw it sees *removed by a moderator* |
| `mod` | a seat holder | the open reports and automod flags in their extent; `mod entry <#>` one of them |
| `conduct` | anyone | reads the conduct code |
| `conduct report <who or line>` | anyone | a rule and a note, the delivered lines attached |
| `conduct appeal <entry>` | the sanctioned | asks for review — the one thing that works at the sign-in screen |
| `conduct log` · `conduct mine` | anyone | the public log; your own record |
| `contacts ignore <who>` | anyone | their speech stops reaching you |
| `contacts block <who>` | anyone | their DMs, remote emotes and group-DM invites are refused |

`--lift`, `--extend` and `--for` change an existing act by writing a new entry. Durations are `10m`, `7d`,
`permanent`.

### Targeting
By **line** (its gutter number, or long-press), by **report**, or by **name** — a character, an account handle, or a
linked Twitch login — resolved within the seat's extent. ⛔ Resolving someone as a seat holder never makes your
character recognize them. **Act now, cite after:** an act may land uncited and gain its rule within a short window; one
left uncited shows *uncited* in the log. *Lens 3a (A15), § 6.*

### Holds and sentences
Every act is classed. A **hold** — delete, mute, emote-only, eject, a ban of a day or less at character level — ends
itself, and no hold outlives the **two-week backstop**. A **sentence** — anything over a day, or any account or network
ban, or `permanent` — is entered only by **the operator as judge**, and the record says *reviewed by the operator*.
*Lens 7, § 14a.*

### Evidence
A report copies the lines its reporter was delivered, at the moment of filing — their consent to disclose. Nothing
undelivered is ever evidence. *§ 13, § 23.*

### The network ban
Stores the **raw address** an account signed up from and the one it last signed in from, **readable by the operator
only**; seat holders act on it without seeing it. The ban refuses **new** accounts from that address, never existing
accounts in good standing; **7 days** by default, `permanent` only by choice. *Lens 4 — the owner, 2026-11-29.*

### Where an ejected body goes
From a place: out to the place containing it, the lounge only if nothing above admits them; they may walk back unless
also banned. From the realm: the session ends and the body leaves the world. *§ 9.*

### The record, the notice, the public log
One append-only record. The **offender's notice** — on the spot and at next login — says what, which rule, which seat,
until when, and how to appeal. The **public log** — anonymous, on the web and in the game — gives seat, rule, node, act
and duration, never the offender. *§ 12.*

### Appeals
`conduct appeal` files against an entry. Every appeal at launch is of the operator's own act, so it is labeled **awaiting a
second reviewer** and queues for the Court build or a second judge — never decided by the seat that acted. *§ 14.*

### The conduct code
Draft v0 (§ 15, eight rules), canonical in the Compact tree; readable in the game, at a public URL, and from the
homepage footer. Rule numbers are never reused. *Lens 1: the first screen is the syllabus.*

### The host's slur filter
A short list of unambiguous slurs, whole words plus common evasions (spacing, symbols, look-alike letters), **never
substrings**. Every shared surface: channels, `say`/`shout`/`emote` in public places, character names, profile lines,
list names and annotations, and **Twitch chat before it reaches the overlay**. A plain refusal — *"That word isn't
allowed in shared spaces on this server"* — and repeated attempts flagged to the queue (`mod`). 1:1 DMs are exempt. A seat
holder cannot change the list.

### Automod
- **Flood and spam** — one person's burst or repeats slowed, a hold that ends itself.
- **The circuit breaker** — a spike in messages or new accounts drops a channel into slow mode or emote-only while
  someone looks, and flags it.
- **New accounts** — for the first hour, no links and a slower rate.
- **Everything else flags, never hides.**
- **Overrides** — a seat holder can release a held line, lift an automod hold, end a slow mode or breaker, tune a
  threshold within bounds, and mark a false positive; each is a logged act.

### Emote-only
`mod mute <who> --emote-only`, with the mute's scope and durations. Under it `say`, `shout`, `chat`, `dm`, `reply` and
free-form `emote` are refused; catalog emotes work, and a manner must be a word from the **manner vocabulary**
(~30 words, drafted). Everyone else's manners stay free text. A channel may be put in emote-only by the circuit
breaker or a seat holder. *Lens 2 — never narrow everyone to restrain one.*

### The relay
Twitch's delete and ban events are received; a deleted Twitch line is **retracted** from the game and the overlay, and a
Twitch ban retracts that chatter's relayed lines. A seat holder who is one of the owner's Twitch mods is offered
**also on Twitch** when acting on a linked or relayed person. A sanction may attach to an **unlinked chatter's Twitch
id**, scoped to the relay channel. A game mute also blocks `tune`. *§ 10.*

## Lens pass

1. **Pedagogy** — *launch:* the sanctioned exercise no skill; the build teaches by legibility — the code, the log
   naming seats, where an appeal goes: jurisdiction and subsidiarity, a sanction reaching no further than its issuer.
   ⚠ **Gap:** no Discipline is exercised until Staffing brings `moderation` and its exam. *(grain)*
2. **Expression** — seats, grants and target levels are rows, so a bouncer or a guild's moderator needs no code; the
   manner vocabulary is an authored list. *Long-term:* house rules per space, adding to the code (§ 23). *(grain)*
3. **3a. Immersion** — out of the fiction throughout; refusals speak as the server, never the world; a seat holder's
   resolution never reaches their character; the record never feeds the fiction. *(invariant, A15)*
4. **3b. Participation** — newcomers keep full reach past their first hour; emote-only keeps a person playing; the
   Compact can amend the code later and the log makes every seat checkable. *(grain)*
5. **Values** — no misinformation rule; standing, wealth and office never count; past the slur list automod flags and
   never hides; the network ban keeps the raw address, operator-only (the owner's ruling).
6. **Continuity** — epoch-free; the same verbs answer in any place in any epoch. *(invariant)*
7. **Economy** — produces usable conversation, consumes moderators' attention; nobody is paid at launch and it feeds no
   chamber; the demand was there first — the stream invites strangers in.
8. **Governance** — the criterion is the cited rule; every act a hold or a sentence; holds expire; sentences only by
   the operator as judge; ⚠ **every appeal at launch is of the operator's own act**, so it queues honestly for a second
   reviewer. Tiers per § 18. *(invariant)*

## The drive

People: **the founder** (operator, PM and High Constable), **Iffy** (a fresh account — the offender), **Bea** and
**Cal** (ordinary players; Cal on the same network as Iffy, account in good standing), **a staged second seat** (a test
seat on the Constabulary, not the operator), **two staged Twitch chatters** (one linked, one not). A test place with a
place above it. Each step: pace · assertion.

### Blocking drive

1. *instant · player* — Signed out, open the conduct code and the public log on the web and from the homepage footer:
   eight numbered rules; the log is empty.
2. *instant · player* — The founder looks up the office: **High Constable**, held as caretaker, owning the
   **Constabulary**, reaching the realm.
3. *instant · player* — `chat list`: Help is there; **Global and Chat are gone**.
4. *instant · player* — Iffy says a slur in Help: refused with the plain reason; nobody receives it. The same word with
   spaces or look-alike letters: refused. A town whose name contains it (Scunthorpe): passes. The slur as a new
   character's name and as a list name: refused. In a 1:1 DM: delivered (exempt).
5. *instant · player* — Iffy tries the slur three times: a flag appears in the founder's queue (`mod`).
6. *instant · player* — Iffy floods Help with a burst: slowed, told why; seconds later, speaks normally (it ended
   itself). The founder releases a held line and marks the slowdown a false positive: both in the log.
7. *instant · player* — Iffy, in their first hour, posts a link: refused; Bea (older account) posts one: delivered.
8. *instant · player* — Iffy insults Bea in Help. Bea long-presses the line → **Report**, rule 2, a note. Bea is told
   it was filed and nothing more. The founder's queue (`mod entry <#>`) shows it **with Iffy's delivered line attached**; Iffy is told
   nothing of who.
9. *instant · player* — The founder mutes Iffy from the report, in Help, 10 minutes, rule 2. Iffy's next line in Help is
   refused with the **notice** (what, rule 2, the High Constable, until, how to appeal); Iffy speaks freely in a room.
   The public log: *the High Constable muted someone in Help under rule 2 for 10 minutes* — no name.
10. *instant · player* — The founder mutes Iffy by **gutter number**, uncited, then cites rule 6 a moment later: the log
    shows the act and its citation. A second act left uncited shows *uncited*.
11. *instant · staged* — Move the 10-minute mute's end into the past: Iffy speaks in Help again — nothing lifted it.
    `--extend` on a live act and `--lift` on another each add an entry; the originals are unchanged in the log.
12. *instant · player* — The founder mutes Iffy realm-wide `--emote-only` for an hour. Iffy: `wave` works; `dance
    happily` works; `dance` with a manner outside the vocabulary, `say`, `dm`, free-form `emote` and a forum post
    are refused. Bea's
    `dance` with any manner still works.
13. *instant · player* — The founder `mod delete`s one of Iffy's lines by gutter number: Bea and Cal, who saw it, now see
    *removed by a moderator*; the log records it.
14. *instant · player* — The founder ejects Iffy from the test place: Iffy is in the place above, not the lounge, and
    walks back in. Bans Iffy from the test place for an hour: Iffy's attempt to enter is refused, saying so.
15. *instant · player* — The founder bans Iffy `--account` for 3 days. Before it lands the evidence shows (character
    and account ages); the record says *sentence · reviewed by the operator*. Iffy's session ends; logging in as either
    of Iffy's characters is refused with the notice.
16. *instant · staged* — The staged second seat (not the operator) tries `mod ban --account` on Bea: refused — a sentence
    needs the operator. It mutes Bea for three weeks: recorded as ending at the two-week backstop.
17. *instant · staged* — The founder bans Iffy `--network`: default 7 days. A new account from Iffy's address is refused
    at signup; Cal, already in good standing on the same address, logs in. No output to any seat holder shows the
    address; the operator's own read does.
18. *instant · player* — Iffy appeals the account ban from the notice (`conduct appeal`): filed, labeled **awaiting a
    second reviewer**; it shows in the founder's queue. Nothing else of `conduct` works at that door.
19. *instant · player* — Bea `contacts ignore`s Cal: Cal's `say` beside her never reaches her; Cal sees nothing different; Iffy
    (if present) still hears Cal. Bea `contacts block`s Cal: Cal's `dm` to Bea is refused **worded as a stranger refusal**; a
    remote emote at Bea is refused; Cal adding Bea to a group DM is refused.
20. *instant · staged* — Twitch: a linked chatter's line relays into the game and the overlay; a Twitch delete event
    for it retracts it from both. A Twitch ban event retracts that chatter's relayed lines. The unlinked chatter says a
    slur: it never reaches the overlay. The founder mutes the unlinked chatter by their Twitch login: their next relayed
    line does not appear.
21. *instant · staged* — The founder, staged as one of the owner's Twitch mods, mutes the linked chatter: **also on
    Twitch** is offered and its call is recorded; the staged second seat, not a Twitch mod, is not offered it.
22. *instant · staged* — A staged spike of lines and new accounts in Help: the channel drops into slow mode (and,
    configured so, emote-only), and a flag appears; the founder ends it — logged.
23. *instant · staged* — A game mute on the linked Twitch user: their `tune` post is refused.
24. *staged* — **Restart the world.** Every live act, the record, the public log, the open reports and the appeal, Bea's
    ignore and block, and the network ban read back; the lapsed 10-minute mute stays lapsed.

No new place is built, so there is no light step.

### Soak drive

- *span (real time)* — A 7-day network ban and a 3-day account ban end on their own after the real days pass; a
  three-week hold ends at the two-week backstop. (Their staged twins are steps 11, 16 and 17.)

## Acceptance criteria

- A mute covers what others read as well as speech — forum posts, press releases, profile and status lines — never
  a person's private writes.
- A seat holder can mute, emote-only, eject, ban (character, account, network) and delete, targeting by line, report or
  name, in one command each.
- Every act appears in the public log within the same minute, naming the seat and rule, never the offender.
- A sanctioned player always sees what, which rule, which seat, until when, and how to appeal — at once and at next
  login.
- No act needs anyone to lift it: each ends at its time; nothing a non-operator seat does outlives two weeks.
- A report carries exactly the lines its reporter received; the reported person never learns who.
- An ignored person's speech never reaches the one ignoring; a blocked person's DM is refused in words indistinguishable
  from a stranger refusal.
- The listed slurs never reach another player or the overlay on any shared surface; a word that merely contains one
  passes.
- Under emote-only, no byte of free text from the person reaches anyone.
- A Twitch-deleted line disappears from the game and the overlay.
- No seat holder ever sees an IP address; a network ban never locks out an existing account in good standing.
- Global and Chat no longer appear; Help does.
- After a restart, every active act, report, appeal, ignore and block is as it was.

## Cross-references

- [moderation-slate](../slates/society/moderation-slate.md) — § 19 (the list), §§ 5–15 (the design), § 14a (holds and
  sentences), § 25 (the host's filter), § 25g (the Constabulary at launch), § 26 (the reuse ledger for the plan)
- [go-live-slate](../slates/platform/go-live-slate.md) — § 4 (automod, emote-only), the build list
- [demand-slate § 6b](../slates/society/demand-slate.md) — the build order
- [emotes-slate § Moderation](../slates/engine/emotes-slate.md), [comms-slate § Moderation](../slates/engine/comms-slate.md),
  [separation-of-powers-slate § 7r](../slates/society/separation-of-powers-slate.md),
  [prison-slate § 6a](../slates/society/prison-slate.md)
- Subsystems: [governance.md](../subsystems/governance.md), [chat.md](../subsystems/chat.md),
  [comms.md](../subsystems/comms.md), [emotes.md](../subsystems/emotes.md),
  [social-graph.md](../subsystems/social-graph.md), [record-layer.md](../subsystems/record-layer.md),
  [streaming.md](../subsystems/streaming.md), [connection.md](../subsystems/connection.md),
  [access.md](../subsystems/access.md), [identity.md](../subsystems/identity.md)
- In flight: build/the-exchange (`dm` / `chat` into the Messages app)
