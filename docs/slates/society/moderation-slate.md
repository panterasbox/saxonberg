# Moderation slate — what moderators can do, in a world that polices acts as well as words

> **Maturity:** designed · 2026-11-30

> **Status: PARTIAL** — designed with the owner 2026-11-05 → 11-07, one question at a time. ⭐ The
> go-live list (§ 19, with § 25's host filter and the go-live slate's automod and emote-only) SHIPPED
> in MR !755 (2026-11-30) → [moderation.md](../../subsystems/moderation.md); its sections here are
> history until a compaction pass cuts them. ⭐ **Hiring** (§§ 25b–25d, 25h's guild, § 28) SHIPPED in MR !766
> (2026-12-02) → [employment.md](../../subsystems/employment.md): ads and applications for every person-run
> employer, the Moderators' Guild (caretaker office `guild-master`), the constable and show-moderator seats
> hiring its members, Bobalu Smallberries Productions (`show-owner`) and its founding appropriation; the judge
> is the jury pool's founding pool of one (`CompactApi.inJuryPool`). ⭐ **The four roles' powers** (§§ 25a′–25a″)
> SHIPPED in build/standing (!890, 2026-12-17) → [moderation.md](../../subsystems/moderation.md): the Post's seat
> reaching its channels with Help moved to `/world/saxonberg/post/channels/help`, the show-moderator seat deleted, the
> Sergeant at Arms and three floor-deputy seats (vacant), moderation pay as pledged Make, *Keeping the Peace* as Play.
> Left: the ladder and exam (§§ 25e–25f), NPC employers reviewing (§ 28's gap). Forcing function: the owner going live on
> stream and inviting viewers into the game for chat (Twitch two-way through `tune`, YouTube and
> Kick read-only through the relay). Shipped substrate it rides: the Office → committee → permission
> doctrine ([governance.md](../../subsystems/governance.md)), grants as data on a seat
> ([employment.md](../../subsystems/employment.md)), extents and `heldExtents`
> ([access.md](../../subsystems/access.md)), managed-group roles
> ([grouping.md](../../subsystems/grouping.md)), the Subject layer chat and forums share
> ([chat.md](../../subsystems/chat.md), [forums.md](../../subsystems/forums.md)), private attention
> rules ([social-graph.md](../../subsystems/social-graph.md) — `notify`), the frame store
> ([record-layer.md](../../subsystems/record-layer.md)), the estate clock
> ([credit.md](../../subsystems/credit.md)), chain of title
> ([chattel.md](../../subsystems/chattel.md)), the relay ([streaming.md](../../subsystems/streaming.md)),
> staging's recall ([staging](../platform/staging-slate.md)).
> ⭐ **Holds and sentences (2026-11-10, § 14a):** mods are the executive and impose HOLDS; lasting
> deprivations are SENTENCES that need a case; holds last until the weekly court day (the stream,
> always public, the audience an advisory jury).
> **Left:** NPCs under moderation (§ 27) · the raid dial's shape · what the mod queue shows ·
> channel domains · mod tiers · rehabilitation's own conversation · the re-entry ladder (§ 9, general)
> · Kick's moderation events (unverified) · ⭐ (2026-11-18, § 23) local jurisdiction — a document per
> information space carrying its house rules, the discoverability line, reach-bounded sentences, the
> lowest common holder, the reserved list, the conduct judge's workspace. [prison-slate](./prison-slate.md) — whose guardrail this
> slate **reverses** (§ 16) — was rewritten alongside it.
> **Size:** a build — its go-live wave is small

## 0. The ask **[the owner, 2026-11-05]**

*"We need to talk about moderation and all the tooling we need for it. I kinda look at Twitch and
YouTube and Discord as a starting point for what we need but I want to make sure it's all flavored
like Saxonberg, leaning into the systems that make our platform unique."* And, after the first
pass: *"This is why we need to go slow with this."*

## 1. ⭐⭐ Why we are not Twitch **[DECIDED]**

*"Twitch/YouTube/Discord are all communication tools. It's all dialogue and emotes and memes, no
one is policing actions. Here we have both. Stealing is wrong but so is using the n-word in mixed
company. They're different kinds of wrong."* Three consequences, each its own axis:

- **Two kinds of wrong.** A wrong done to a *character* (theft, burglary, a mugging) is the
  fiction's business — local law, or nobody's. A wrong done to a *person* (slurs, harassment,
  doxxing) is conduct, and conduct is what this slate moderates.
- **Different remedies.** Prison may rehabilitate an invested character; an hour-old one is not
  worth the investment and is simply plucked out of the experience (§ 16).
- **Scope is bounded by extent.** *"Banning someone from logging into the game entirely is extreme
  if your moderation scope is just a channel or two."* (§ 3)

### 1a. ⭐⭐⭐ There is no consent mechanism — leaving the lounge is the opt-in **[DECIDED]**

*"Someone mugging you on the street and taking all your shit is not harassment … none of it you
opted into or out of. You opted in the minute you left the safety of the lounge. Even in the bar
one room away your safety is only guaranteed by the other people there."* The world is dangerous by
design. **No opted-in-scene machinery** (the alternative examined and dropped).

- **Harassment is recognized by a person, never classified by the engine.** *"I do know harassment
  when I see it."* The engine's job is to make the **pattern** visible — the record is keyed on the
  offender **and** the target, which is what separates a mugger (any victim of opportunity) from a
  harasser (this person, again).
- **Context lives in the space.** Quoting a slur from a song on public comms is discouraged; the
  movie or song channel may declare looser norms (a setting on the destination, § 3).
- **Who is harmed when nobody hears it?** The frame store holds only frames actually *delivered*.
  Speech nobody received leaves no frame, so nothing is reportable. Whether a moderator should ever
  reach past what a witness saw is the surveillance question ([privacy-slate](../platform/privacy-slate.md)),
  and the answer at the grain is **no** (§ 17).
- *"These are questions that have to be wrestled with by the Compact."* The build makes them
  answerable; it does not answer them (§ 17's altitude table).

## 2. ⭐⭐⭐ Three families — by WHO the rule is imposed on **[DECIDED]**

*"Mute iffy on gossip channel but just for me … that's a different kind of moderation because it's
not imposed on iffy, it's imposed on me … we should be careful not to confuse moderation with
privacy."*

| family | imposed on | protects | set by | accountable? |
|---|---|---|---|---|
| **moderation** | the speaker, in a **shared** space | the space and everyone in it | whoever holds that extent | yes — reason, log, appeal; the speaker is told |
| **attention** | **yourself** | your attention | you | no — private, silent, the speaker never knows |
| **privacy / reach** | others, **only toward you** | your person: who may address, find or see you | you | no reason needed; the sender meets a refusal, not a sanction |

**The test:** switch it off — whose experience changes? Only yours → attention. Their ability to
reach *you* → privacy. Their ability to reach *anyone else* → moderation.

- **Attention already has a home**: `notify` rules are *"your private lens over any group,
  owner-private"*; today they govern presence. `mute iffy on gossip, for me` widens them to
  expression — not a new system.
- **Privacy's home** is the privacy slate plus the comms slate's stranger → acquaintance → trusted
  reach gradient.
- This slate builds **moderation** and touches the other two only where § 11 says.

## 3. ⭐⭐⭐ Every expression lands somewhere; every somewhere sits in an extent **[DECIDED]**

Say, shout, emote, chat, `tell`, a remote emote, a relayed line — each has a sender and a
**destination** (a channel, a place, a person). Destinations nest: channel ⊂ (later) channel domain ⊂
realm ⊂ platform; place ⊂ parcel ⊂ locality ⊂ realm. **A sanction sits at a node and blocks what
lands at or beneath it.** A channel owner's mute changes nothing outside the channel; a bar owner's
silence covers say, emote, and a remote emote aimed into the bar.

- ⭐⭐ **A sanction never reaches past its issuer's extent** — precisely, past the extent of the
  organization whose seat grants the power (§ 4).
- ⭐ **Escalation is the tree read upward.** *"We need some escalation path for if the offender just
  hops to another channel."* The record is keyed on the **offender**, not the channel, so the next
  channel's moderator sees the history at once; escalating hands the case to whoever holds the next
  node up. *"It might need to change over time"* — so escalation changes shape by **adding rungs**
  (a channel domain is a node inserted mid-tree), never mechanism.
- ⛔ **Automation may flag upward, never sanction upward.** *Muted in three channels in an hour*
  notifies the realm's moderators; it never bans realm-wide. A sanction comes only from someone
  whose extent covers it.

## 4. ⭐⭐⭐ Moderation is a DIMENSION of governance, not a second org chart **[DECIDED]**

*"We have a real model for governments and organizations with officers and subdivisions. I don't
want to just make another version of that for moderation; moderation is a dimension of all that
other shit that it needs to encapsulate."* (A per-node "steward" grant was proposed and **rejected**
as exactly that parallel structure.)

`employment.md`'s rule — *what a seat GRANTS is data on the seat* (`fulfills`, `purchases`) — takes
one more entry: **moderation powers are a grant a seat, position or group role carries, reaching
the extent its organization already holds.**

| who keeps order | existing carrier | reaches |
|---|---|---|
| the bar's bouncer | a position on the bar's Business | the bar — the Business holds its title |
| a town constable | a seat on the locality's Government | that locality |
| a channel or board moderator | a role in the Subject's group (`owner · admin · member`) | that Subject |
| **the realm's mod team at go-live** | a committee owned by an office the founder default holds — the owner | the realm |

Governance's doctrine already reads *law points at offices → offices own committees → committees
hold permissions → members appointed by whoever holds the owning seat*. *"One group of players with
mod privileges for everything"* is that shape at its smallest. ⭐ **Channel domains** later are nested
Subjects owned by some organization whose seats carry the grant — not a moderation feature.

⚠ **Topics route; extents empower.** Our topic classifiers are labels, not containment — nothing is
*inside* a topic — so stewarding one would be policing a subject matter wherever it appears.
A report tagged *politics* may be **routed** to whoever has the expertise; power comes only from
holding a node.

## 5. The grant set **[DECIDED]**

Split by severity, because one organization wants different seats to hold different powers (the
bouncer ejects, only the owner bars for good). *The extent says WHERE, the grant says HOW HARD.*

| grant | does |
|---|---|
| **delete** | removes a message |
| **mute** | silences the person at this node, for a duration |
| **eject** | plucks them out of the space now (§ 9) |
| **ban** | bars them, for a duration or for good, at a **target level** (§ 8) |

The ban's target level is a second dimension of its grant (character · account · network). ⭐ **Mod
tiers come later** — *"one good mod is all I really need at my scale and I'll probably do the job
myself mostly in the beginning. But I still need all the same tools."* At go-live one seat holds
every grant.

⚠ **`eject`, not `remove`** — `remove` is the shipped inventory verb (take off a worn thing); the
common word wins.

## 6. ⭐⭐ Targeting anyone, instantly **[DECIDED]**

*"Even if you're a ban hammer you need to be able to target any potential abuser in the game, even
someone you've never met … bans need to be quick and immediate, not something you wanna wait around
on or read a page of documentation to do."* Our naming is perception-bound and MQL has no
realm-wide person seed, so a moderator gets three ways in:

1. **The line.** Every frame you received carries its speaker — *act on whoever said that*, no
   name needed. Eventually a click on the line.
2. **The report.** It carries whom it is about.
3. **Meta identity.** Account, handle, linked Twitch name — resolved realm-wide.

How that resolution is spelled (MQL or something bespoke) is open; the rules are not:

- **Your extent bounds whom you can resolve** — a channel mod reaches anyone who has been in the
  channel, a realm mod anyone in the realm. The same rule as the sanction.
- ⛔ **It never reaches the character.** Resolving someone as a moderator must not make your
  character recognize them — A15's evidence firewall, applied inside the moderator's own head.
- ⭐ **Act now, cite after.** The mute lands immediately; the rule citation may follow within a short
  window, and an action left uncited shows as *uncited* in the log.

## 7. ⭐⭐ Time **[DECIDED]**

- **Mutes and bans run on real time.** Game time is irrelevant to a banned person, is not monotonic
  (A16), and runs at varying paces; a sentence must mean the same thing to the person serving it and
  to the public log.
- **Every sanction carries a duration** (`10m`, `7d`, `permanent`) and **ends on its own** — active
  iff *now < until*, derived on read; nothing is scheduled to lift it.
- **Lifting, extending or shortening is a new record entry, never an edit.** The log shows the
  original sentence and every change, with who made it.
- **Prison is the exception — served by presence** (§ 16).

## 8. ⭐⭐⭐ Ban targets — chosen by what the ban costs the offender **[DECIDED]**

The owner: *"Player-level bans only hurt when you're trying to access an experience that can only be
held by that player. If it's a new user just spamming gossip channel, anyone can do that, so a
player-level ban has no long-term impact — you have to ban the user, and maybe even their IP if they
start to get tricky with Google/Twitch/Kick auth."*

| target | costs them | right when |
|---|---|---|
| **character** | the experience only that character holds | an invested character |
| **account** (every character on it) | their identity in the game | a throwaway — *"most of the bans I'm gonna want in the beginning"* |
| **network** | coming back on a new sign-in | they rotate Google / Twitch / Kick auth |

- **One `ban` verb, the target an option** (`--character` · `--account` · `--network`; spelling is
  the plan's). **The light touch is POLICY, not mechanism** — the mod handbook says *pick the lowest
  level that costs them something*. The engine shows the evidence at the moment of banning
  (*character 40 min old · account 40 min old*); it never chooses.
- ⭐ **A character ban is a stand-in.** *"Character bans I would hope eventually get replaced with
  imprisonment when prisons exist. Preventing the character from logging in should still be a tool
  in the kit but it's not really how I want to treat punitive measures at that level."*
- **A sanction binds the account and every character on it** — switching bodies escapes nothing.

### 8a. The network ban **[DECIDED]**

IP bans are a **moderator tool** (*"I wanna make sure IP bans are available to moderators"*), shaped
against collateral damage — shared addresses, mobile carriers, VPNs and ⚠ **campuses**, on an
education platform whose players include students:

- **It blocks NEW accounts from that network**, never existing accounts in good standing. The
  evader cannot mint a fresh account; the classmate already playing from the same campus is
  untouched.
- **Time-limited by default** (days); permanent is a deliberate choice. Addresses get reassigned.
- ⛔ **The moderator never sees the address.** The tool is *ban this account's network*; it acts on
  the address without displaying it. Power without a privacy leak, and nobody holds a list of IPs.

### 8b. New accounts are not crippled **[DECIDED]**

*"I don't want to cripple new accounts unless we really have to."* Full reach from the first
minute. Narrowed reach for newcomers exists **only as the raid dial** (Twitch's shield mode): an
operator-switched tightening during a raid, off by default. Its exact shape is open (§ 20).

## 9. Removal and re-entry: where the body goes **[DECIDED]**

- ⭐⭐ **One re-entry ladder, for login and for eject** **[the owner — agreed 11-07]**. *"Sometimes you
  simply can't log back into where you signed out from due to some state change … generally I
  always fall back to the lounge but maybe there's a better, less extreme option."* The first rung
  that **admits you now** wins: where you were → **that place's declared fallback** (a ship at sea →
  its deck or home berth · a mine working → the pithead · a rented room → the lobby; undeclared, the
  default is **step outward** along the place tree) → your home → **the lounge, as last resort only**.
  Today the login fallback jumps straight to the lounge ([connection.md](../../subsystems/connection.md));
  this ladder is general and outlives moderation. Custody pins it inside the walls
  ([prison-slate](./prison-slate.md) § 7d).
- **Ejected from a place** → the same ladder from that place: the bouncer puts you on the street, not
  in the lounge. (Revises the first cut, *"back to the lounge."*) They may walk back unless also
  banned there.
- **Banned from a place** → *a place you cannot enter*, the inverse of the prison's *a place you
  cannot leave*; for the ban's duration, over that node and below.
- **Plucked from the realm** → staging's **recall** (identity, not location): the body goes
  offstage and the session ends.

## 10. ⭐⭐ The relay, and the people who never signed in **[DECIDED]**

| direction | what happens |
|---|---|
| Twitch ban → their lines into the game | automatic by nature — Twitch stops them, nothing to relay. ⭐ **Retract lines already relayed** when Twitch deletes them (Twitch emits ban and message-delete events) |
| Twitch ban → the person in the game | linked accounts only, and only within the owner's extent — the stream's relay channel, not the realm |
| game sanction → `tune` posts | free: `tune` is speech, so a game mute blocks it; a Twitch ban blocks it too (they post as themselves) |
| game sanction → Twitch ban | ⭐ **one-click "also on Twitch"** **[DECIDED]**, offered only to a mod who holds the owner's Twitch extent (is one of the owner's Twitch mods) — the click is where that is checked, and the owner's Twitch mod log names who made the call |
| YouTube | the API has bans and deletes but our integration is read-only → manual in YouTube Studio |
| Kick | ⚠ **unverified** whether its webhooks carry moderation events → manual until checked |

**Unlinked external chatters: *"whatever they can."*** A sanction attaches to the **external
identity** (their platform user id), scoped to the game-side relay channel, in the same record and
public log. ⭐ The owner: *"sometimes we can mint ghost accounts for these people even if they've
never signed in."* A ghost is a minted identity backed by a record, not a body — nowhere to stand.
When they link, they claim the ghost and everything on it. ⛔ **Linking never launders a sanction.**
⛔ **A ghost is never a citizen** — the Compact stays players-only by arithmetic
([identity.md](../../subsystems/identity.md)).

## 11. DMs and group DMs **[DECIDED]**

- **1:1 DMs have no moderation** — no shared space. Only **ignore** (attention: their messages vanish
  for you, silently) and **block** (privacy: refused, worded the same as *not accepting strangers*, so
  a harasser cannot confirm the block).
- **Moderation enters a DM only by report**, and then the realm is not moderating the DM — it is
  judging conduct toward a person, which a realm sanction can reach. ⭐ **A report is consent to
  disclose** the messages attached; moderators cannot read DMs otherwise. That is the one real
  overlap between moderation and privacy: evidence.
- **Group DMs: everybody holds it** **[the owner]** — *"if someone needs access control that's what
  chat is for. Using group DMs is sort of egalitarian by nature."* Everyone may invite, rename and
  leave; **nobody can remove anybody** (removal needs authority over a peer). The exits are leave and
  **fork** (a new group DM without them); personal mute and report still apply. ⚠ A block survives
  an invite: being added to a group addresses you, so adding someone you blocked refuses or warns.

## 12. ⭐⭐ The record and the public log **[DECIDED — option 2]**

Every action goes into one append-only record (A2) — the cooperative slate's archive, *"a
tamper-proof mod log."*

- **The offender sees their own entries**: what, which rule, which seat, how long, how to appeal.
- **Moderators see history within their extent** — what makes a channel-hopper visible.
- **A public log of actions without offender names** — *"seat X muted someone in #gossip under
  rule 4 for 10 minutes."* It holds the **seats** to account, not the offenders; hidden discretion
  is where *"mods protect their friends"* comes from, and naming offenders would add a punishment no
  rule handed down. (Mod-only like Twitch, and fully public with names, were the alternatives.)
- **Seats are named, not people** — governance's *offices are heads*.
- ⛔ **The record never feeds the fiction** (A15). No character learns from the mod log.

## 13. Reports **[DECIDED]**

- `report <who or that line> [rule] [note]` — works on a received line, like § 6.
- **It attaches only what the reporter was delivered**, from their own frame store — consent (§ 11).
- **It routes to the narrowest seat whose extent covers where it happened**; unhandled within a
  window it **flags upward** (§ 3, never a sanction).
- **The reported person never learns who reported.** **Report abuse is itself conduct** (rule 6).
- **The reporter gets nothing back for now** **[the owner — option 1]** — *"maybe the moderator that
  picks up the thing can get prompted whether they wanna send a response."* Outcome-category and
  full-outcome replies were the alternatives; revisit later.
- Discord, Twitch and YouTube keep their own report buttons and their own moderators; we do not
  pretend to unify them.

## 14. Appeals **[DECIDED]**

- **At the operator end of the dial, appeals go to the operator — labeled honestly** (*"reviewed by
  the operator"*). The judiciary takes it over when the chambers exist, as the cooperative slate's
  on-ramp says: *"the judiciary enters as ban appeals."*
- ⛔ **A moderator never hears an appeal of their own action** — if the operator made the call, the
  appeal waits for a second person or the court.
- **An appeal may challenge the remedy as well as the verdict** (§ 16a) — the public log is what
  makes disparity visible.

## 14a. ⭐⭐⭐ Holds and sentences — the executive acts, the court decides **[DECIDED 2026-11-10 — the owner, except where marked]**

The owner: *"these mod committees … are they an arm of the executive or the judiciary? initially
I'd say executive and they're basically law enforcement … but the fact that some kind of sentence
is immediately imposed makes me feel like they're judiciary and maybe our model for the courts is
lacking."*

**The answer: the mod committee is the executive, and its instant act is never the sentence.**

- **The Compact already places it.** An enforcement institution is chartered by the legislature
  and reviewable by the judiciary (Art. V §5); human enforcement is for judgment calls code cannot
  make, and is *"bounded, recorded, recusal-gated, and subject to review"* (Art. V §7). The
  judiciary is one process at every scale (Art. VI), and removing something is a deprivation that
  demands more process, not less (Art. VI §7).
- **What felt judicial is administrative adjudication.** Agencies impose penalties in-house and
  courts review them (traffic tickets, license suspensions); *SEC v. Jarkesy* (2024) drew the US
  line at penalties that resemble traditional punishment, which need a jury. A referee shows a red
  card instantly; a disciplinary body decides the suspension. Same line here.
- **A HOLD is executive.** Delete, mute, eject, a temporary ban: it stops the harm and decides
  nothing final. It acts first and is cited after (§ 6), and it is **the lightest measure that
  stops the harm** (bail's rule): mute them where they caused trouble rather than ban them
  realm-wide.
- **A SENTENCE is judicial.** A lasting deprivation needs a **case** (Art. VI) that the moderator
  brings. **[LEAN]** The line: anything over a day, or anything touching the account, the network,
  possessions or the franchise. Prison (§ 16) is always a sentence.
- ⭐ **Habeas corpus as a rule: holds expire.** A hold over the line stands **until the next court
  day** (below), with a **two-week backstop** **[LEAN]**; past it the hold lapses unless the case is
  heard. Nobody sits under an executive sanction indefinitely without a court.
- **The court has no enforcers of its own.** As the US Marshals carry out court orders, the mod
  committee carries out a verdict: the hold becomes the sentence.
- **Pleas.** The moderator files the case with a proposed sentence; the accused may accept it on the
  spot and be done. Only contested cases go to court day. A no-show is judged on the record
  (Art. VI §1).
- **Panels scale with severity** **[LEAN]**: one judge for a ban appeal, a sortition for a permanent
  ban or prison. Art. VI's two faces (verification by a competence pool, spirit by citizens) are the
  "different kinds of courts."
- **Why it holds up:** speed deters more than severity (certainty and swiftness, since Beccaria), so
  holds carry deterrence and sentences can afford to be slow; separating the arresting officer from
  the judge is the cheapest check on *"mods protect their friends"*; review disciplines the
  moderator, and each seat's **reversal rate** belongs in the public log (§ 12, which already names
  seats).

### Court day — the weekly stream **[DECIDED — the owner]**

The owner: *"I plan to livestream every week so I'd probably deal with my 'caseload' then and let
the audience weigh in. we'd need to be able to hold people at least that long."*

- **Contested cases are heard on the weekly stream.** The operator is the judge, a pool of one
  (Art. VI §3); **the audience is an advisory jury** (US civil procedure's advisory jury: the judge
  may seat one and still decide alone), its vote recorded as advice. When due process is ratified
  (Art. VI §5) the vote binds and the pool becomes a sortition: the stream format survives
  unchanged.
- ⭐ **Always public.** The owner: *"always public, how many layers of anonymity do we really
  need."* A contested hearing names the accused's **character or handle, never the real person**
  (conduct rule 4). Open court is the classic check on the judge, and making a contest public is
  part of what it costs. Holds and pleas stay in the unnamed public log (§ 12); contesting is the
  choice that puts a person on the stand.
- **Channel moderators later are the same shape one level down:** each organization's enforcers are
  its executive (§ 4); the realm keeps **one** judiciary.

**Where it starts:** one mod committee and the operator as a pool of one, but with the shape in
place from day one: every action classed as a hold or a sentence, holds that expire, anything past
the line recorded as a case labeled *"reviewed by the operator."* Growing means widening the jury
pool and adding courts, never rebuilding.

## 15. ⭐⭐⭐ The conduct code — one text, every place we gather **[DECIDED]**

*"We need [a written code] for sure … it needs to be uniform across our socials, Twitch, Discord,
YouTube, everything. This game is going to attract people that follow politics, so there's a
heightened risk of a lot of bad shit that can fester in those communities."*

- **Same text, same numbers everywhere**, so *rule 2* means one thing in Twitch chat and in the game.
- **Provisional, signed by the operator, amendable by the Compact** once the chambers exist.
- **Canonical in the in-game Compact document tree**; mirrored to panterasbox.com, Discord's rules
  screen, Twitch's chat rules, and the YouTube channel description. The mirrors follow the source.
- ⭐ **Rule numbers are never reused**, so an old log entry always points at the rule it cited.
- ⭐⭐ **No misinformation rule** **[DECIDED]**. On a governance platform, a seat ruling on what is
  true is exactly what the argument map exists to prevent: a false claim is answered by an objection
  that stays open, not removed. The cost — some ugly claims stand until answered — is accepted.

### Draft v0

> **Saxonberg Conduct Code** — provisional · v0 · set by the operator, amendable by the Compact
>
> *This code applies everywhere Saxonberg gathers: the game, Discord, Twitch and YouTube. The rules
> and their numbers are the same in every place.*
>
> **Argue about anything.** This is a game about governing, and disagreement is the point. These
> rules cover how you treat people, not what you believe.
>
> 1. **Go after ideas, not people.** No slurs, and no attacking anyone for their race, ethnicity,
>    religion, gender, sexuality, disability or nationality. A space may allow quoted media if it
>    says so.
> 2. **No harassment.** Don't single out someone who doesn't want your attention — repeated
>    messages, following them around, dogpiling, or using the game's mechanics to target them.
> 3. **No raids or brigading.** Don't bring a crowd to swamp a channel, a vote or a person, here or
>    elsewhere, and don't organize one here.
> 4. **Keep real lives out of it.** No doxxing — real names, addresses, workplaces, photos or private
>    accounts, for anyone. Criticizing public figures is fine; their private details are not. No
>    threats of violence against anyone.
> 5. **No hate movements or violent extremism.** No recruiting, promoting or symbols. Holding
>    political views is fine; organizing harm is not.
> 6. **No spam, scams, flooding or ban evasion.** An alt used to dodge a sanction extends it.
> 7. **Nothing illegal, and no sexual content involving minors, ever.** The legal floor; not
>    amendable.
> 8. **Play your own character.** Scripts and tools you operate are fine; nothing — an AI agent or a hidden
>    script — plays a character for you. Want work done by an agent? Hire an NPC. *(Added 2026-11-29 —
>    [game-mcp-slate](../platform/game-mcp-slate.md) § 3a.)*
>
> **What this code does not cover:** crime inside the fiction. Muggings, theft, burglary and fights
> between characters outside the lounge are a matter for that place's law in the game, or for
> nobody. The world is dangerous by design. Being disagreed with, even loudly, is not harassment.
>
> **How it's enforced:** moderators act immediately and cite a rule number. If you're sanctioned
> you'll see what was done, why, by which seat, for how long, and how to appeal. Every action goes
> into a public log without your name on it.

Rules 3 and 5 exist because of the political audience.

## 16. ⭐⭐⭐ Prison and rehabilitation — a remedy, not a penalty for a crime type **[DECIDED]**

> ⚠⚠ **REVERSAL of [prison-slate](./prison-slate.md)'s guardrail** (*"real-conduct moderation
> never gets a diegetic costume — a harasser does not go to a fictional gaol"*). The owner: *"I don't
> think prison has anything to do with the crime. It has to do with our ability to rehabilitate and
> whether the investment is worth it for the character we're talking about. Not all prisoners are
> treated equal here."* Mortal-vessel Thesis 4 (moderation as capability state, with a designed path
> out) is the half that survives. ⭐ **The place itself — the two facilities, the confinement ladder,
> the two systems, the state pen, the conversions — is [prison-slate](./prison-slate.md), rewritten
> 2026-11-07.**

### 16a. ⭐⭐ The remedy criterion is the player's investment, never their power **[DECIDED]**

Two-tier justice is the risk — regulars rehabilitated, newcomers banned, for the same act. So:

- **Evidence that counts:** the character's age and play; the account's record (prior sanctions,
  probation kept); pattern vs one-off.
- ⛔ **Excluded by name: standing, wealth, office.** Being powerful buys nothing here.
- **A person judges; the engine lays out the evidence.** The remedy (eject · ban · prison) and its
  stated reason go in the record, so whom a seat rehabilitates and whom it bans is visible over time.

### 16b. ⭐⭐ Doing time — served by presence, on the game clock **[DECIDED]**

*"Logging your character, sitting in prison and doing only things that are allowed in prison until
your sentence is served. And the only way to serve is to actually run game-clock hours … the idea is
to make prison actually feel like something."* Time served counts **only while present**, in game
hours; mutes and bans stay real-time (§ 7). ⚠ Because game time is not monotonic (A16), served time
accumulates **forward ticks only** — it never goes down.

### 16c. ⭐⭐ Rehabilitation is meant literally **[DECIDED — content open]**

*"When I say rehabilitate I mean it … some prison content we can create that actually takes some of
these people that were acting up on chat and teaches them their lesson through all the pedagogy we
have at our disposal about rehabilitative justice. Maybe the pure griefers no, but a lot of the
people that get banned just have sharp personalities that need to be smoothed out a little for
public consumption."* Lens 1 (pedagogy), with 3b (participation). Two constraints:

- ⛔ **Teach a Discipline, never grade a disposition.** [measurement.md](../../measurement.md) Part 6
  forbids a gauge on a declared standard. Release cannot hang on *seems nicer now*; it can rest on a
  measured competence — de-escalation, steelmanning an objection on the argument map, the Compact's
  political-science course — through the [assessment slate](./assessment-slate.md)'s machinery.
- **It must be worth doing.** Busywork (*write lines*) is a humiliation ritual — the costume the old
  guardrail feared. The test: would a free player choose the course?

First prison question: can demonstrated competence earn early release (parole)?

### 16d. ⭐⭐ The franchise **[DECIDED]**

*"The bigger question is if they're disenfranchised while in prison, because that can actually
affect the rules for everyone, not just them."*

- **Left alone by default.** Prison takes the body's freedom and whatever standing depends on it, by
  arithmetic: participation measures a human showing up, so a present prisoner keeps it; labor
  standing is earned by making, so a long sentence lowers it; held conviction keeps ramping; capital
  and consumer stocks are untouched.
- **Certain prisons or sentences may carry disenfranchisement as a punishment** — *"the Compact
  would have to rule on that."*
- ⛔ **The guard (uncontested, entrenched above simple majority): nothing an appeal cannot fully
  undo may be done before judgment.** *Act now, appeal after* works for a mute — the appeal restores
  the voice. It cannot work for a vote: a measure passed while someone was wrongly disenfranchised
  stays passed in an append-only record. So any sanction touching the franchise is **adjudicated**,
  never a seat's instant act — and a majority is exactly who would otherwise jail a minority before
  a vote. (Lens 7: the criterion is irreversibility, the appeal is the court, the tier is above
  majority.)

## 17. ⭐⭐ Possessions — restitution and the hock **[DECIDED]**

- **Restitution, for harassment.** Goods taken by using the mechanics to target a person (rule 2)
  can be given back; otherwise the harasser keeps the proceeds of exactly what the code bans.
  Ordinary theft stays the fiction's business. Who took what is already in chattel's chain of title.
- **The hock** **[the owner]** — *"a persistent stash somewhere we can put players' things in hock,
  same sort of deal as a future evidence room at police HQ."* A **place**, held by the moderation
  seat and persisted like any owned place — the **first instance of the impound yard**
  ([sanitation-slate](../trades/sanitation-slate.md)'s `collect` + yard; [auction-slate](./auction-slate.md)'s
  impound → auction → salvage). One mechanism, three institutions: moderation's hock, then the
  police evidence room, then sanitation's yard.
- **Custody moves; title never does** (A5) — what makes return honest.
- **Three holds:** restitution (until the owner can receive it) · during a sanction (returned at
  release) · evidence (later, until the case closes).
- **How long: the owner's estate clock** **[DECIDED]** — no new timer. Active or dormant → held;
  escheated → passes with the estate, into impound → auction; no determinable owner → the locality's
  abandonment rule, then auction. The restitution goods are the **victim's**, and a victim must not
  lose them on a shorter clock than governs everything else they own.
- **Purge means auction, never deletion.** Only contraband is destroyed, and the destruction is
  recorded.

## 18. ⭐⭐ The altitude of every answer

| altitude | who decides | what |
|---|---|---|
| **invariant** (nobody amends) | the platform | the legal floor (rule 7) · a sanction never past its issuer's extent · the record append-only · every sanction cites a rule · nothing irreversible before judgment |
| **grain** (a default the Compact may change) | what we ship | moderation works **from reports** — only what a witness perceived counts · public channels discourage slurs, a space may declare looser norms · the franchise untouched by prison · the light-touch handbook |
| **title** (the Compact's) | the Compact | what harassment is · the word list · the penalties · whether unwitnessed speech is anyone's business · which sentences disenfranchise · the conduct code's later amendments |

## 19. ⭐⭐⭐ The go-live list

What must exist before the owner invites the stream in:

1. **One office + its committee holding the realm** — the founder default holds the office.
2. **The four grants** — delete · mute · eject · ban, the ban at all three target levels including
   the network ban of § 8a.
3. **Targeting by line, report and meta identity** (§ 6), act-now-cite-after.
4. **Durations that end themselves**; lift / extend as new entries (§ 7).
5. **The record**, the offender's notice, and the **unnamed public log** (§ 12).
6. **`report`** (§ 13) and the operator appeal path (§ 14).
7. **Personal mute and block** (§ 2, § 11) — `notify` widened to expression; block on `tell` and
   remote emotes.
8. **The relay**: retract on Twitch deletion; one-click *also on Twitch*; sanctions on external
   identities (§ 10).
9. **The conduct code** published canonically and mirrored (§ 15).
10. ⭐ **The host's slur filter** (§ 25) — the instance is on the public web.

**Not needed for go-live:** prisons and rehabilitation content (§ 16), the hock (§ 17 — nothing to
restitute until there is griefing to undo), channel domains, mod tiers, the raid dial, ghost
accounts (a sanction on an external id suffices first).

## 20. Open

- **The raid dial** — what it narrows, who flips it, whether it auto-expires.
- **What the mod queue shows** — reports, flags from below, active sanctions in the extent.
- **Mod tiers** — which grants a junior seat gets; ⭐ the grant set + target levels already express
  it, so this is policy.
- **Channel domains** — nested Subjects; which organization owns them.
- **Targeting's spelling** — MQL or bespoke.
- **Kick's moderation events** — verify before promising automation.
- **Dose's licensing** (deferred from controller-liquidity, 2026-11-11) — `dose` treats
  *competent in medicine* as *licensed*, which judges a PERSON: lens 7 wants the criterion,
  the appeal and the entrenchment tier named. Today it is a Competence band and nothing else.
- **Rehabilitation** — its own conversation ([prison-slate](./prison-slate.md) § 12). The prison
  conversation itself is done (prison-slate, rewritten 11-07).
- ⭐ (2026-11-18, § 23) **The reserved list** — written (the test, the list, three layers); left:
  may the Compact remove items from its own layer, or only add them?
- **Local court service and Compact standing** — only for rulings that survive appeal? (§ 23)
- **The one-to-one DM's default jurisdiction** — the narrowest extent covering both parties (§ 23).

## 21. Reuse ledger (review question R2)

| need | already doing the job | what this slate adds |
|---|---|---|
| who may moderate | Office → committee → permission ([governance.md](../../subsystems/governance.md)); grants on seats ([employment.md](../../subsystems/employment.md)); group roles ([grouping.md](../../subsystems/grouping.md)) | the moderation grant set |
| how far | extents + `heldExtents` ([access.md](../../subsystems/access.md)); parcel title; `Subject.owner` | sanctions bounded by them |
| mute here, not the group | chat-slate's per-channel override layer | — (the shape it names) |
| a gag that wins | access-slate's deny-wins `can()` + one audit stream | — |
| tight emote-only | emotes-slate's typed slots + strict mode | — (a later tool, not go-live) |
| personal mute | `notify` ([social-graph.md](../../subsystems/social-graph.md)) | widened from presence to expression |
| stranger reach | comms-slate's trust gradient | the raid dial rides it |
| evidence | the frame store ([record-layer.md](../../subsystems/record-layer.md)) | reports attach from it |
| pluck from the realm | staging's recall | — |
| hock lifetime | the estate clock ([credit.md](../../subsystems/credit.md)) | — |
| hock itself | sanitation's impound yard (designed) | its first instance |
| return | chain of title ([chattel.md](../../subsystems/chattel.md)) | — |
| external identities | the relay's speaker bridge ([streaming.md](../../subsystems/streaming.md)) | sanctions on them; ghosts |
| a place you cannot leave | prison-slate's `PrisonMixin` | its inverse for a place ban |

**Genuinely new:** the sanction (a capability state on the offender, attached to a node, with a
duration) · its record and public log · the grant vocabulary · the network ban · `report` · the
conduct code.

## 22. Lens pass

1. **Pedagogy** — rehabilitation teaches a Discipline (§ 16c); the conduct code is the first screen's
   civics.
2. **Creative expression** — a community keeps the moderation it already has (one mod, the owner)
   and grows into rungs; a venue staffs its door without handing over its deed.
3. **3a immersion** — crime in the fiction stays the fiction's; ⚠ the prison reversal moves conduct
   into a diegetic space, so its presentation (§ 20) is where immersion is decided. **3b
   participation** — newcomers are not crippled (§ 8b); doing time is presence.
4. **Values** — no misinformation rule; investment not power (§ 16a); the moderator never sees IPs.
5. **Continuity** — the same `mute`/`ban`/`report` answer in every epoch; nothing here is
   epoch-bound.
6. **Economy** — goods in hock return to the market by auction, never vanish.
7. **Governance** — every judgment names its criterion (the cited rule; investment), its appeal (the
   operator, then the court), and its tier (§ 18); franchise only by adjudication (§ 16d).

## 23. ⭐⭐⭐ The conduct track meets the courts — and jurisdiction is local (2026-11-18)

Talked through with the owner, out of the person docket
([separation-of-powers-slate](./separation-of-powers-slate.md) § 7o), whose conduct track had to meet
this slate.

### What the person docket got wrong

- **Evidence.** § 7o said conduct cases *"may use everything, the engine's logs included."* Too strong.
  Harm to a person requires **delivery**, and § 13 already holds the rule: a report attaches only what
  the reporter was delivered, and filing it is consent to disclose. **Conduct evidence is what was
  delivered to someone, disclosed by them, plus the platform's logs of the accused's acts against the
  platform** (cheating, exploits, botting), where no person's consent is needed — **never undelivered
  speech, never a private conversation nobody reported.** *Everything* would have made the conduct
  track a surveillance system.
- **The fiction.** § 7o said conduct cases *"never appear in the fiction."* Half right, given § 16's
  reversal: **the case** is out of fiction (heard on the stream, naming the character or handle, never
  the real person); **the remedy** may be in it (prison is a place); **the record** never feeds it
  (§ 12, A15).

### Where they already agree

| question | person docket | this slate |
|---|---|---|
| interim vs final | an interim rule per tool | **holds** (executive) vs **sentences** (judicial) — § 14a |
| the jury | lay, by lot | court day — the operator as judge, the audience an advisory jury, binding sortition once due process is ratified: the same design at another dial setting |
| standing | never a penalty | changes only by arithmetic; disenfranchisement possible as a *sentence* — a right taken, not a measure falsified (§ 16d) |
| records | conduct follows the account | the network ban; the public log names seats, never offenders (§ 12) |

### What this slate does better — spread to the whole person docket

- ⭐ **Holds expire everywhere** — every person-judging tool's interim rule carries an expiry, the
  in-fiction ones included (§ 14a's habeas rule), rather than an unruled case escalating.
- ⭐ **Nothing an appeal cannot fully undo happens before judgment** (§ 16d's guard) — the test for the
  whole person docket, not only the franchise.

### Remedy by investment, within a closed list

The person docket's sentences are a closed list in law; this slate's remedy is chosen by investment
(§ 16a). They compose: **the list bounds what is possible; investment chooses within it**, with
standing, wealth and office excluded by name, and the stated reason on the record.

### Griefing — the same events on both tracks

Mugging a character is fiction; mugging the same player's character every time they log in, after
they asked you to stop, is harassment of the person behind it. **An in-fiction case and a conduct case
may run on the same events** — the first on what someone could know, the second on the delivered
record and **the pattern** (offender × target, § 1a: judged by a person, never classified). The clerk
may route a case to conduct; **the routing is appealable.**

### The conduct judge's workspace

The case card (separation-of-powers § 7m) is built for code. A conduct case shows: **the delivered
lines in order, each marked with who disclosed it** · the offender × target pattern · the prior record
· the investment evidence that chooses the remedy (character age, play, probation kept) — standing,
wealth and office excluded by name.

### ⭐⭐⭐ Jurisdiction follows the extent where the harm landed **[DECIDED — the owner]**

The owner: *"There's certainly conduct whose misalignment reaches across boundaries and is just
globally bad. But most everything a player can do in this game has a limited reach — that's by design.
So most moderation can be thought of in terms of its locality. The city of Terminus is an obvious
extent that has its own interests when it comes to the adjudication of its laws. But so does a guild
over its assets. Or even an interest with no physical assets at all, just an information domain, like
whoever owns the gossip channel or Twitch chat or any other 'jurisdiction' within our information
space."*

| extent | held by | its interest |
|---|---|---|
| the city of Terminus | its committee | its laws, its streets |
| a guild | the guild | its assets, its hall, its members' conduct in its name |
| the gossip channel | its owner | its tone, its house rules |
| a Twitch chat | the streamer's committee | its audience |
| a private parcel | the owner | their home |

- **Each moderates — and, if it chooses, judges — what lands inside it** (§ 3's tree, now carrying
  courts as well as holds).
- ⭐ **What it may impose is bounded by its reach.** The gossip channel's strongest sentence is a ban
  from the gossip channel; Terminus may jail in Terminus; only the root may network-ban. § 3's *a
  sanction never reaches past its issuer's extent*, applied to sentences.
- **Appeal goes up the tree** to the next court that covers it, and ultimately the Compact.
- ⛔ **Retracted:** *conduct sentences belong only to the Compact's court* (proposed in the
  conversation, never written down).

### ⭐⭐⭐ Private latitude — private courts, and when the Compact hears a private case (2026-12-04) **[DECIDED — the owner: *"yes this is all good"*]**

Refines *"appeal goes up the tree, ultimately the Compact"* above, which read as a full appeal on the merits of every
private ban. The owner: *"if the saxonberg post bans someone from gossip channel, the first round of appeals shouldn't
go right to the compact courts. saxonberg post and their own published chat channels and forums are their property,
and can be moderated however they want. they dont answer to the compact unless they're imposing punishments that are
outside some sort of agreed upon mandates. private entities should have a lot of latitude to moderate their
constituents however they see fit, we just need to make sure we give them the tools they need to do this."*

The precedent: **exhaustion** (use an organization's own appeal first); **deference** (courts do not review a club's
internal decision on its merits — only broken own rules, bad faith, public policy); **arbitration review** (fraud,
misconduct, exceeding powers — never a re-decision); **state action** (rights bind governments, not private owners).

1. **A private court is the same court process with the owner's settings** — Art. VI: *one process at every scale*;
   *"a community that already hears appeals adopts no new procedure."* The owner chooses who decides (its editor, a
   panel of its members, a hired arbiter) and its rules; its decision is **final on its own property**. The court
   build's substrate is the tool; no new machinery.
2. **Arbitration can be a trade** — an owner without its own panel hires an **arbiter**, a player paid by the owner to
   decide its appeals: private work, labor demand, outside the one-branch rule (courts-slate § *Who judges*).
3. **Exhaustion** — a player reaches the Compact only **after the owner's own process**, or at once if the owner has
   none or does not decide within its window.
4. **The Compact hears a private case on narrow grounds only, never the merits:**
   - **beyond its reach** — a penalty past the owner's property (possessions, money, the realm);
   - **broke its own published rules or process;**
   - **below the floor** — a reserved matter, or a local rule that subtracts from the conduct code;
   - **the owner is the accused** — its own seat abused (the rule above).
   Otherwise a private ban on private property stands.
5. **An owner publishes its rules to moderate at all** — its house rules sit on the space's document; an owner with
   none published enforces only the conduct code. *"Broke its own rules"* means something because the rules are there.
6. **An owner need not offer an appeal** — that is its latitude; without one, a player goes straight to the Compact, on
   the narrow grounds only — a reason to offer one.
7. **Public extents are not private** — a locality's or the realm's own moderation (the Constabulary, Terminus) appeals
   up the tree on the merits, as above.

### Globally bad conduct — two ways

1. ⭐ **Harm that spreads goes to the lowest common holder** **[DECIDED — lens 1]** — the narrowest
   extent covering every place it landed: two channels under one realm go to the realm; two realms go
   to the Compact. Computed, so anyone can predict the venue. *One level higher* would be arbitrary;
   spreading raises **the sentence** (a pattern is graver than an act), not the venue.
2. **A reserved list always goes to the root**, wherever it lands — *the reserved list* below: the
   test, the matters, and three layers of entrenchment.

**Local rules add to the conduct code (§ 15), never subtract** **[DECIDED — lens 7, Tier A]**: a
channel may forbid swearing; it may not permit doxxing.

### ⭐⭐ Paths for every jurisdiction — and discoverability **[DECIDED — lens 2]**

The owner: *"This is where your idea that everything gets a path extent actually might pay dividends.
Giving everything some kind of representation in the content or document trees gives everything a
path, which might make things a little more discoverable."*

- **The moderation tree and the committee tree become one tree.** § 3's nesting (channel ⊂ realm;
  place ⊂ parcel ⊂ locality) is path prefixes; escalation is the longest-prefix lookup read upward —
  the machinery access already runs ([separation-of-powers-slate](./separation-of-powers-slate.md)
  § 7l).
- **The lowest common holder is the longest shared prefix** of the paths where harm landed.
- ⚠ **Information spaces need representation.** Chat channels today are stored by name in their own
  collection, with no path. **Each channel, forum board, Twitch chat or other external space gets a
  document at a path** that stands for it and holds its house rules — a new kind of space needs no
  code. External spaces especially: a Twitch chat has no existence in our world until something stands
  for it.
- ⭐ **The discoverability line.** Every place and channel card answers *who moderates here · the rules
  here · where appeals go*: *moderated by the Gossip committee · house rules · appeals: Terminus → the
  Compact*. `committee show` answers it anywhere. Out-of-fiction UI, like the record's ✓; a place in
  the fiction may also show its in-world authority (*the Terminus Watch keeps order here*) as content.
- **DMs stay as § 11 decided.** A one-to-one DM has no holder, so it is moderated only by report and
  falls to **the narrowest extent covering both parties**, usually the realm **[LEAN]**; a group DM is
  held by everyone in it.

### ⭐⭐⭐ The reserved list — what always goes to the root **[DECIDED in shape — the owner]**

**The test, so the list does not just grow: a matter is reserved when no local court can be trusted with
it.** Four ways that happens:

1. **The harm escapes the game** — it lands on a real person outside the world, where no boundary in the
   game contains it.
2. **The law requires central handling** — whoever hosts the server has duties no community can waive.
3. **It attacks the machinery** — it harms every extent at once by corrupting what they all stand on.
4. **The local court is the accused** — an extent cannot judge its own holders acting in that role.

**The list, by reason**

| reason | matters |
|---|---|
| **escapes the game** | credible threats of real-world violence · doxxing · stalking or harassment that follows a person off the platform · swatting and any attempt to send real authorities at someone · sextortion and coercion · real-money fraud (phishing for logins, payment scams, selling what does not exist) · impersonating a real person |
| **the law requires it** | sexual content involving minors, and grooming (a US host must report to NCMEC — no local discretion) · credible terrorism or mass-violence content · children under the host's minimum age (an account matter; COPPA in the US) · legal process: takedown notices, subpoenas, data-protection requests |
| **attacks the machinery** | ⭐ tampering with the record ([record-integrity-slate](../platform/record-integrity-slate.md)) · ⭐ fake accounts used to manipulate the Compact — alts voting, seconding or holding standing, corrupting every chamber's tally at once · hacking, and exploiting bugs in ways that damage the world for everyone (duplicating money, crashing the world) · botting and automation at scale · evading a root-level ban |

⭐ **"The local court is the accused" is a jurisdiction rule, not an item:** **a case goes to the lowest
holder that does not include the accused among its holders.** A gossip-channel moderator abusing their
seat goes to the realm, not the gossip channel; a Terminus official goes to the level above Terminus. It
reaches the root only when the accused holds power all the way up — the PM, the operator.

⭐ **Not every reserved matter is an offense.** **Self-harm and suicide risk** reach the root **as care,
not as a case**: the person is routed to resources quickly and privately, and nothing goes on a record
or before a court. The list is of *matters* the root handles, and some are not accusations.

**Three layers, entrenched differently**

| layer | examples | who may change it |
|---|---|---|
| **the host's floor** | reporting content involving minors, legal process, age rules | **nobody in the game** — the law of wherever the server runs; the host is a separate actor with its own floor |
| **the machinery** | record tampering, fake-account manipulation, root-ban evasion, exploits | **Tier A** — it protects the system every other rule depends on |
| **the Compact's list** | threats, doxxing, off-platform stalking, fraud, impersonation | **the Compact**, at its highest amendment bar; it may add — whether it may remove is **[OPEN — the owner]** |

**Speed: some cannot wait for court day.** For a reserved matter: **an immediate hold** by the operator or
the root's seat — the strongest needed to stop the harm, logged; **referral outward** where the law
requires it, to real authorities; **the case afterward**, the hold still subject to expiry and appeal.

### Lens pass

1. **Pedagogy** — federalism, **subsidiarity** (decide at the lowest competent level), jurisdiction,
   venue, conflict of laws; the discoverability line teaches civics by being there. **Lens 1 chose the
   lowest common holder.**
2. **Expression** — any holder writes house rules over the floor, no code. **Lens 2 chose a document
   per information space.**
3. **3a Immersion** — local courts in or out of fiction by the flag; the discoverability line is
   out-of-fiction UI; the record never feeds the fiction. **3b Participation** — communities moderate in
   their own culture over a minimal floor (*soft limits — code never legislates culture*). Forum
   shopping is caught by the lowest common holder and the offender-keyed record; a hostile court is
   answered by appeal upward.
4. **Values** — the reserved list is the clearest values question here, and whether the Compact may
   remove items or only add them.
5. **Continuity** — ⭐ **a dissolved extent's open cases and records pass to its parent** **[DECIDED —
   lens 5]**: deleting a channel mid-case makes nothing disappear.
6. **Economy** — local courts cost their own extent. ⚠ Whether local court service earns Compact
   standing: lean, **only for rulings that survive the appeal window** — the clause's durability rule —
   or an extent could run a busy court to mint standing for its members.
7. **Governance** — jurisdiction is computed from where harm landed; ⭐ **a sentence beyond the
   extent's reach cannot be entered, enforced by code** **[DECIDED — lens 7]**; add-only local rules are
   Tier A; the lowest common holder's moderators already see the whole pattern within their extent;
   automation still only flags upward.

| question | answer | lens |
|---|---|---|
| conduct evidence | what was delivered, disclosed by report, plus logs of acts against the platform | owner (reconciliation) |
| holds | expire everywhere | owner (reconciliation) |
| before judgment | nothing an appeal cannot fully undo | owner (reconciliation) |
| griefing | both tracks on the same events; routing appealable | owner (reconciliation) |
| harm that spreads | the lowest common holder; spreading raises the sentence | 1 |
| information spaces | a document per space, at a path, holding its house rules | 2 |
| local courts | in or out of fiction by the flag | 3a |
| a dissolved extent | its open cases and records pass to its parent | 5 |
| a sentence beyond reach | cannot be entered; code-enforced | 7 |
| local rules | add to the floor, never subtract; Tier A | 7 |

## 24. ⭐⭐⭐ The public channels, and launch moderation (2026-11-18)

> ⭐ **2026-11-29:** the Post's stewardship of these channels is now law in draft — the *Public Channels Act*,
> with the arm's-length funding rule as organic law — [journalism-slate](./journalism-slate.md) § *The law that
> establishes it*.

Talked through with the owner after § 23.

### Is there a gossip channel? No.

*Gossip* appears only as an example in `chat`'s help text. What shipped is three standing channels —
Help, Global and Chat — minted by the platform pack and owned by `pack:platform`. **Global and Chat are
retired** — the owner: *"I dunno what the global and chat channels even were, so nothing replaces them;
they're just gone"* (archived, as the pack reconcile does: rows and history kept, invisible).

### ⭐⭐⭐ The Compact owns only public forums **[DECIDED — lens 7]**

Public duties, private protections ([separation-of-powers-slate](./separation-of-powers-slate.md) § 7l),
applied to channels: **a channel the Compact owns is a public forum** — open records, due process, and
**no discrimination by viewpoint** (the US public-forum doctrine: a government space may regulate *how*
people speak, not *what they believe*). A privately held channel may curate. A gossip channel *wants*
to be curated — its character is its tone — so run by the government it would be state media, or a forum
unable to keep its tone.

| the Compact's | why |
|---|---|
| ~~**Help**~~ | ⚠ **moved off this list 2026-12-16** (§ 25a′): Help is the Post's — a private section, citizens helping each other as the front line |
| **the gazette** | its own announcements: enactments, notices, rulings (the Federal Register) |
| **the floor, and a Subject per bill on the floor** | deliberation — public forums by nature; a bill's Subject is archived when the bill is enacted or lapses |

⭐ **The Compact's channels are moderated content-neutrally** — *time, place and manner* (no flooding, no
spam, stay on topic), **never viewpoint**; holds under the conduct code still apply.

### One audience, one channel **[DECIDED — the owner]**

*"Every venue is its own channel — the `say` command. That's how you chat in a room. Why open up a
separate channel … don't give people two channels for the same thing."*

| audience | its channel | held by |
|---|---|---|
| **a room** | `say` — no separate channel | — |
| **an area bigger than a room** (a campus, a city node) | an **area channel** for whoever is present in the extent | the extent's committee |
| **a group** (guild, party, club) | the group's channel | the group |
| **the whole platform** | only what something platform-wide holds | the Compact, or an institution at Saxonberg |

The owner: *"we don't have 'global' anything except maybe the TPA. We just have the Compact, and
Saxonberg, the seat of government."* Channels are cheap and searchable; realistically they come from
**how a parcel holder carves its zones**, so chat reflects administration, and **locality nodes that want
unified comms**.

- **An area channel is administration, not physics** — membership derived on read from presence, as
  residency is: **one more provider behind the group facade** (*"our group facade would carry it fine
  probably"*). In the fiction it is **the town's aether node**, admitting whoever is within its bounds
  — the node's *policy*, not its range ([aether-devices-slate](../engine/aether-devices-slate.md)).
  Each is a document at the extent's path (§ 23).

### ⭐⭐ Reach is broadcast — real radio, never the aether **[DECIDED — lenses 1, 3a]**

The aether is everywhere by its postulate, so a channel that fades at the city limits *because of the
aether* would betray it: **reach comes from the transmitter**, by real radio physics. ⭐ **Moved 2026-11-18
to the [broadcasting-slate](../trades/broadcasting-slate.md)** — stations, receivers, propagation, spectrum
law, and broadcasting as a trade.

### ⭐⭐⭐ The Saxonberg paper runs the public square **[DECIDED — the owner]**

*"The 'public' channels probably should be all operated by the press in Saxonberg, whoever turns out to
run that on behalf of the population. It's its own estate … set up the stage and let someone perform."*
([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8a; designed in the [journalism-slate](./journalism-slate.md) § *the Saxonberg Post*.)

- **Laid out like a newspaper; every section is a Subject**, with its chat and its board — a starting
  layout for the content session: front page and news (read-only, its releases) · politics · business
  and markets · culture · society (the gossip page proper — the meta) · letters and opinion ·
  classifieds (fronting the `job` board, never duplicating it) · obituaries (characters die).
- **Its politics section is not a duplicate of the bill Subjects**: commentary and deliberation are
  different activities. The bill card links the paper's coverage; the paper links the bill.
- **Its moderators are positions on its staff** carrying the grant (§ 4); its house rules a published
  document at its path; its actions in the public log by seat (§ 12).
- ⭐ **A private holder of the main square is the Twitter problem**, answered without touching the press:
  the Compact's floor stays a content-neutral public forum; **no monopoly is granted** — anyone may found
  another paper; the conduct floor and the reserved list apply everywhere.

### ⭐⭐ Launch moderation — three teams, one shape **[DECIDED — the owner]**

| team | moderates | its rules |
|---|---|---|
| **the Saxonberg press** | the paper's sections | its house rules — curation, an editor's discretion |
| **the Compact** | Help, the gazette, the floor, the bill Subjects | content-neutral — time, place and manner |
| **the show** | the stream's chat, in game and on Twitch and YouTube | the show's house rules |

- ⭐ **The show's team is not a different kind of thing** — the owner: *"maybe I shouldn't be treating
  them as any different."* The stream is an information space like any other: a document at a path,
  held by the show's committee, moderated by its seats. Reaching into Twitch and YouTube controls is
  **tools those seats are granted** — external operations get paths too.
- **The same people may sit on more than one team at launch; each act is taken from one seat** and logged
  under it. Moderating the floor, a paper editor acts as the Compact's moderator, content-neutral; the
  public log naming seats makes it checkable. As the population grows, the teams separate.
- **Guilds and parcel committees staff their own.**
- ⚠ **Superseded in part 2026-11-20** ([separation-of-powers-slate § 7r](./separation-of-powers-slate.md)):
  the single *Compact* team splits — **the floor** (bill threads, the floor's forums and chat) under a
  **Sergeant at Arms** reporting to the legislature, and **the Constabulary** (reports with no local
  home, escalations, the reserved list) under a **High Constable** reporting to the executive; appeals go
  to the court, whose **Clerk of the Court** is elected by every citizen. The four top seats (with the
  Post's **Editor in Chief**) are incompatible.

## 25. ⭐⭐⭐ Moderators and constables, reach, public moderators, the host's filter, and thanks (2026-11-20) **[DECIDED — the owner]**

### Two words for two jobs

| term | does | power |
|---|---|---|
| **moderator** | presides **inside** a conversation — keeps it moving, stops one person derailing it, **makes the reports** so members with social or political reasons not to never have to | none beyond a brief flood mute |
| **constable** | enforces — holds: delete, mute, eject, ban (§ 14a) | real, **only inside the extent that grants it** |

**Moderator** is the American town-meeting sense: Massachusetts law still requires every town meeting to
have one — the moderator recognizes speakers, keeps debate on the question, limits how long anyone holds
the floor, and has a disorderly person removed **by the constable**, never personally. **Constable** covers
public and private: **the Constabulary** under the High Constable is the public one
([separation-of-powers-slate § 7r](./separation-of-powers-slate.md)); a venue's own enforcers are **its
constables** (private constables long predate public police). The owner: *"we need two different terms
for moderators vs enforcers."*

**A moderator's tools** — time, place and manner only: a speaking queue (who has the floor next); time
limits per speaker while a thread is heated; slow mode; **splitting a thread** (a side argument moved to
its own thread — nothing deleted); report with context attached; at most a brief flood mute.

### Moderation scales with reach

Obligations grow with how far speech travels (the EU Digital Services Act puts heavier duties on
platforms above 45 million users; Reddit requires active moderators and takes over unmoderated
communities). **Reach** = a Subject's subscribers plus its active readers over a recent window (the
measure and threshold: open). Below the threshold, nothing — speech spreads and diverges freely. **Above
it, a Subject needs moderation coverage** — a moderator who answers reports within a set time. When
coverage lapses, **a public moderator is assigned first**; only if none is free does the Subject **slow
down rather than shut down** (slow mode, new accounts' first posts held, dropped from discovery) — the
soft-limits doctrine. Restoring coverage lifts the brakes.

### Public moderators — the public-defender model

The owner: *"in the absence of a moderator from their own, a community may need to recruit from a public
moderator, like a public defender."* The precedent: *Gideon v. Wainwright* (1963) and the federal
**CJA panel** — private lawyers on a list the court keeps and assigns from case by case; Federal Public
Defenders sit in the **judicial branch**.

- **The moderator pool is the court's panel** — the same pool all three offices recruit from (front page,
  a section of the Post's directory).
- **The Clerk of the Court assigns** from it (§ 7r) — bounded: an event, a thread's life, a set period;
  the community may replace an assigned moderator with its own at any time.
- **What qualifies** (Gideon's test was what is at stake; here, reach and heat): a Subject **above the
  reach threshold with no moderator of its own** · **a community that asks**, at any size, queued by reach
  · **a conversation between parties in a dispute** wanting a neutral chair. The Compact's floor is
  excluded — the Sergeant at Arms's deputies moderate it.
- **Public moderators preside; they never enforce.** Their reports go to the constables of the extent
  where the conversation is (§ 23), or the Constabulary when it has no local home.

### The good-intentions problem

The owner, on Richard Jewell: *"people with the best intentions … clearly finding that bomb was a one in a
million fluke and most often in life this guy is wrong."* Volunteer enforcement self-selects for zeal,
well-meaning people are wrong most of the time, and the visible one draws the anger. **The separation of
powers is the answer to good intentions, not only to bad actors**: the one who reports is not the one
who acts (an enforcer may decline), the one who acts is not the one who judges (holds expire; sentences
need a court), so a zealous moderator's error costs minutes, never a person's place. Added:

- ⭐ **A private mirror** — *"your reports this month: 12 acted on, 9 not"* — shown **only to the moderator**
  and whoever supervises their seat (measurement.md: the mirror shows you, never ranks you).
- **Bad-faith reporting** is already conduct (§ 13, rule 6); a public moderator who keeps doing it is
  removed from the panel by the Clerk, for cause.
- **Protect the visible ones** — reporter anonymity holds for a presiding moderator; **harassment of a
  moderator goes to the front of the queue.**

### Opt-in, visible, never punished; thanks, not pay

- **The constitution settles compulsion**: Art. III §3, *"absence is never penalized; only the faucet
  stops."* Being in the pool is **visible** (a verified profile line, *In the moderator pool*); not being
  in it is **invisible** — no shame badge. Culture does the rest.
- ⭐ **Reward service, never actions** — anything per ban or per verdict breeds zeal. **Tenure badges**
  (a month, six months, a year; shifts and panels served); **a permanent chronicle record of service**;
  **a verified profile line** (*Moderator, the Saxonberg Post*); **thanks on the show, by name**; **a seat
  at the table** on the conduct rules they enforce; **the ladder** to the three offices. **No leaderboards,
  no points, no per-action reward.** ⚠ *Narrowed 2026-11-29 (§ 25a): **civilian** moderation earns consumer
  standing (positive engagement); a **state** seat's moderation is labor; the "civic-service criterion" named next was
  struck the same day.* Moderation and jury service fit the civic-service criterion
  ([standing-mint-slate](./standing-mint-slate.md)), but only capital standing is minted for now — the
  service is **recorded**; the standing schedule decides later.
- **The tools** so it is not a ball and chain: a triage queue with the case assembled (reported lines,
  their surroundings, the person's history in this extent); one-key holds that end themselves; **circuit
  breakers** (a sudden spike in messages or new accounts slows a Subject while someone looks — § 19's
  deferred raid dial); **LLM triage that sorts, never decides** (separation-of-powers § 7c; the
  speed-camera doctrine); ⭐ **protecting moderators' heads** — slurs and flagged media hidden until
  clicked, a cap on the hardest material per shift, rotation, an easy *hand this one on*; visible shifts
  and queue depth; appeals never back to the moderator (§ 14).

### 25a. ⭐⭐⭐ State and civilian moderators, and one act, one chamber (2026-11-29) **[DECIDED — the owner: *"yes to all four"*]**

Raised designing the moderator pool, when § 25 (moderation *fits the civic-service criterion* — consumer
standing) met journalism-slate's 11-29 ruling (moderation is labor). The owner: *"I think there's probably
state moderators and civilian moderators, the former get paid in labor standing and the latter in consumer.
I'd say both get paid in consumer but I dont like the idea of double dipping for the same act."*

1. **One act, one chamber.** The chambers are three measures of one crowd, and a bill carries on two of
   three because the tallies are meant to disagree usefully — tally independence is published for every
   bill ([standing-mint-slate](./standing-mint-slate.md)). One act earning two kinds of standing pushes two
   chambers the same way, so they echo and two-of-three loses its point; and an act paid twice is overpaid
   against every other, so people pile into it (functional boundaries get gamed —
   [compact-political-science](../../compact-political-science.md)). It generalizes the shipped rules:
   never consumer and labor on the same content; never draw from your own.
2. **State versus civilian, by the seat and who funds it:**

   | | state moderator | civilian moderator |
   |---|---|---|
   | is | holds a **seat** in a body the Compact funds | moderates **without a seat** — a volunteer for a community's own space |
   | e.g. | the Sergeant at Arms's floor deputies · the Constabulary's constables · a public moderator the Clerk assigns · the Post's moderators | a guild's channel, a player's forum, a club's chat |
   | earns | **labor** — making and running the game, in a seat the Compact funds | **consumer** — positive engagement with the game, keeping their own community going |

   ⚠ *Corrected the same day:* the chambers from basics — labor makes and runs the game, consumer rewards positive
   engagement with it, capital enables both ([standing-mint-slate](./standing-mint-slate.md)); giving blood is one act,
   not a test.
3. **The Post's moderators are state** — independent in direction, but their seats are funded by the Public
   Channels Act's arm's-length grant ([journalism-slate](./journalism-slate.md) § *What the Post earns*). The
   test is who pays for the seat, not who directs it (the BBC's shape).
4. **The pool feeds state seats only** — floor deputies, constables, the Post's moderators, public moderators.
   A community picks its own civilian moderators; no pool is needed.

The same person may earn both over time from **different** acts (a constable who also gives blood); only the
same act cannot count twice.

### 25a′. ⭐⭐⭐ The chamber is who you work for — the four alpha roles (2026-12-16) **[DECIDED — the owner]**

> ✅ **Shipped in build/standing (!890), 2026-12-17** → [moderation.md](../../subsystems/moderation.md); the thanks beat
> (item 3) is build #8's.

Supersedes § 25a's test (*who funds the seat*) and its *state vs civilian* table. The owner: *"labor is absolutely not
determined by job. it determines by who you're working for … if you're working for the state or are supporting the game
itself as one unit of application space that needs constant maintenance and renewed content, that's labor. if you're doing
something for private interests, it's consumer. you can't attach it to a job because jobs span interests."* **One act, one
chamber** stands.

| alpha role | moderates | works for | earns |
|---|---|---|---|
| **the Constabulary** | conduct in every place — the lounge, the bar, Market Street, anywhere | the state | **labor** |
| **the Sergeant at Arms** | the floor | the state | **labor** |
| **the Saxonberg Post** | the public chat and forums — its own sections, **Help included** | the Post, a private paper | **consumer** |
| **Pantera's Box Studios** | the PM's stream chat Subject, plus Twitch and YouTube | the executive while the owner holds the PM's seat; the owner as a citizen after | **labor**, then **consumer** |

1. **Places are not moderated by their authors.** Conduct anywhere is the Constabulary's, uniformly — the owner: *"expecting
   every content author to moderate their conduct in their own content extent is dumb. we want people to specialize in
   modding and we want it done uniformly across content domains"* — the kind of thing taxes would fund.
2. ⭐ **The Post is WaPo, not the BBC** — a private paper; no public mandate, no arm's-length grant, no monopoly to defend.
   A public mandate would make every channel it opens state work. Rivals compete on equal footing (journalism-slate
   § *Not a monopoly*).
3. ⭐ **Help stays the Post's** — the owner: *"if you move Help to public you're basically saying you rely on the state for
   getting out of a jam, keeping it private means citizens are supposed to help each other at least as the front line."*
   Help leaves the Compact's list of public forums (§ 24), so viewpoint neutrality no longer binds it; the conduct floor
   still does. *Nobody is ever stranded* rests on the DM and the Constabulary, not on the state running Help. ⭐ Help is
   read by the helped: the asker's thanks is a beat a trope pays (standing-mint-slate Part 14, *the thanks beat* — ships with
   build #8, Forums and chat); the Post earns zorkmids from sponsors for running it well.
4. **Private moderation reaches consumer standing through a trope** — *Keeping the Peace* (standing-mint-slate Part 14
   § *The alpha schedule*): consumer stays minted on conduct only.
5. ⭐ **Pantera's Box Studios is the founder's own** — the trade name of Bobalu Smallberries' broadcasting outfit, a
   private business (positioning.md § Part 0a; it supersedes § 25d's *Bobalu Smallberries Productions*). **While the owner
   holds the PM's seat the stream is the office's**: its chat Subject sits at the office's path and its moderator seats are
   the office's — labor, paid by an appropriation; the studio is what broadcasts it. **The day he leaves the seat:** the
   homepage slot, the office's Subject and its seats stay with the office; **the studio, and the Twitch and YouTube
   channels, go with him**; his continuing stream gets a Subject at his own path under the studio, off the homepage; each
   moderator chooses a seat — the studio's pay zorkmids from its own payroll and earn consumer (*Keeping the Peace*);
   nothing is reversed — each act was logged under its seat.
6. **Set aside:** labor by reach (any space above the reach threshold) and the Clerk's public-moderator assignments — the
   first attaches labor to the job; the second is § 25's long-term design, not alpha.

### 25a″. ⭐⭐ The four roles' powers (2026-12-16) **[DECIDED — the owner]**

> ✅ **Shipped in build/standing (!890), 2026-12-17** → [moderation.md](../../subsystems/moderation.md),
> [governance.md](../../subsystems/governance.md) (the Sergeant's `appointedBy` list).

Refines § 25a′. A seat's grant is `moderates: {acts, levels}`; its reach is the realm for the realm's organization (the
Constabulary), otherwise what its organization holds title over; the moderator's assessed band caps what they use.

1. **The Saxonberg Post** — its moderator seat is granted **delete, mute and eject, at the character level** (account and
   network stay the Constabulary's), reaching **the Post's channels, Help included**. ⚠ **Help and the public channels
   move under the Post's path** — a key move, before the public push.
2. ⭐ **The stream is moderated by ordinary constables** — the owner: *"if we give them labor standing they should work for
   the executive … just use regular constables for it, get rid of the entire position."* The studio's `show-moderator`
   seats are **deleted**; the Constabulary's realm-wide reach already covers the office's stream channel and the relayed
   Twitch and YouTube chat. Pantera's Box Studios holds no moderation seats. Supersedes § 25a′ item 5's moderator
   choices and § 25d's show moderators, their wage and their tip pool: if the owner leaves the PM's seat, conduct on his
   own stream is still the Constabulary's, as conduct everywhere is.
3. **The Sergeant at Arms** — an office of the legislature that **hires moderators from the guild for the floor** (the
   floor deputies). The office and its deputy seats exist now and stand **vacant**, to be filled by drafting one of the
   guild's moderators, as the other seats are. ⭐ *Values (2026-12-16):* seated by **the Speakers** (the PM while there are none,
   the vacant-office rule); **3** floor-deputy seats; **delete, mute and eject at the character level**; reaching **the
   floor's channels**, whose title moves from the executive's `/compact` claim to the legislature.
4. **The Constabulary** — unchanged.

So at alpha, **Make** goes to constables (the realm, the stream included) and floor deputies when seated; **Play**
(*Keeping the Peace*) goes to the Post's moderators.

### 25b. ⭐⭐⭐ Moderators at launch — light on process (2026-11-29) **[DECIDED — the owner]**

The owner, on a proposal to make the pool a self-declared, derived list nobody holds: *"if it's who gets to
be a moderator, I'm going to be making those calls in the beginning in practice … long term I'll want to
offload all that process to staff of different kinds but I'd rather we be light on process now so that
future staff can create the processes that work for them. personally all I care about is having a short
application people can fill out to mod and then I'll chat with them personally."* So the derived-pool
proposal is dropped; the reality is:

1. **A short application** — a few questions, filled out in the game; the homepage's *start here* sends you
   to sign in and apply. The shipped job machinery carries it (`job apply` to one opening, *moderator*, the
   answers attached — [employment.md](../../subsystems/employment.md)): authored questions, no new system.
2. **The owner reads it and chats with the applicant personally.**
3. **Yes makes them a moderator** — the general badge: a seat meaning only *accepted as a moderator*, on
   their profile, appointed by the owner as caretaker. **The pool is simply the accepted moderators** — so it
   is the owner's for now, as the one who appoints.
4. **Deputizing is a second seat in a specific body**, which carries the tools and the reach:
   - **the Post's moderators** — the owner appoints as caretaker until five are seated, and **they elect the
     Editor in Chief from among themselves** ([journalism-slate](./journalism-slate.md) § *founding the Post*);
   - **the Constabulary's constables** — under a **High Constable the owner picks**, most likely one of the
     moderators; § 7r's floor confirmation waits for a floor, and the owner appoints as acting PM meanwhile;
   - **the Sergeant at Arms and the floor deputies** — later, once at least one Speaker exists to appoint for
     the legislature.
5. **Everything past that is the staff's to invent** — no written procedures now.

§ 25's fuller machinery (the Clerk assigning public moderators, tenure badges, the private mirror, reach
thresholds) **stays the long-term design**, for the staff to adopt or replace.

### 25c. ⭐⭐ The moderator application, and the show's own mods (2026-11-29) **[DECIDED — the owner]**

**The badge is a group** (and rung 1 of the ladder, § 25e) — membership in *moderators* (the shipped group substrate,
[grouping.md](../../subsystems/grouping.md)), nothing else. Tools come only from being deputized into a body (§ 25b).

**The form asks nothing root can see** — the owner: *"dont ask anything I can look up myself. I have root I can see
everything."* So no name, play history or hours. What only the applicant knows:

1. **Which would you like to do?** (check all that apply) — ☐ moderate for **the Saxonberg Post** (its sections and
   the public channels) · ☐ serve as a **constable**, under the High Constable · ☐ deputy on **the floor** of the
   Compact (when it opens) · ☐ moderate **the show's chat**, working for Bobalu directly. (*"we're hiring them to a
   general pool but I want to know which positions they're interested in"*.)
2. **Have you moderated anywhere before?** Where, and for how long — *never* is fine.
3. **Why do you want to?**
4. **A scenario** — *two people are arguing in a public channel and it is turning personal; what do you do first?*
5. **Anything else we should know?**
6. **I confirm I am 18 or over** — yes/no (moderators see harassment and worse).
7. **Off-platform handles** (Twitch, Discord, YouTube) — **optional**; the one thing root cannot see.

One line says what the job is: *moderators keep conversations usable; they report, they don't punish — a constable acts
on reports.*

**The mechanism — the one new piece: appointment-mode openings** (named in front-page-slate § 6). Shipped `job apply`
hires on the spot against a closed list of criteria ([employment.md](../../subsystems/employment.md)); here applying
**files** the answers as a private document (readable by the applicant and the appointing authority — *transcripts are
private unless presented*), **notifies** the owner, and waits; the owner chats, then appoints into the group, or declines
with a note.

**The show's mods** — the owner: *"my personal mods for the livestream which report to me directly. we'll have to stand
up a business for Bobalu Smallberries productions or whatever to pay them out of but they just earn zorkmids and consumer
standing … there's no labor standing earned. they're not working for the game they're working for me."*
- **A production company** (a Business, the name the owner's) holds the show's mod seats and pays them **zorkmids**.
- They earn **consumer standing** (positive engagement), never labor. Zorkmids are not a chamber, so *one act, one
  chamber* holds.
- ✅ **Where the company's zorkmids come from** — closed the same day, § 25d.

### 25d. ⭐⭐ Bobalu Smallberries Productions (2026-11-29) **[DECIDED — the owner]**

> ⚠ **Renamed 2026-12-16:** the company is **Pantera's Box Studios**, the trade name of the founder's broadcasting outfit
> (§ 25a′ item 5). While he is PM, the homepage stream's moderator seats are the office's, not the studio's.

1. **A Business owned by the owner's character** — its appointing authority — operating the studio on Market
   Street ([eternal-city-slate](../world/eternal-city-slate.md) § 6l): the show *reports to the owner directly*
   (§ 7r of separation-of-powers: the show's own committee). Seats: **the host** (the owner, unpaid, as owner);
   **show moderators**, paid **about 1z an hour while clocked on** (the bartender scale; `clock on`/`clock off` pays
   presence, never the roster); a producer later. The name is the owner's: **Bobalu Smallberries Productions**.
2. **Its money:**

   | source | verdict |
   |---|---|
   | the stream's real money (subs, bits) | ⛔ never — the firewall (Art. VIII); all real money goes to the Compact's budget |
   | a hand mint, or a Governor's override | ⛔ not this — the override stays for genuine one-offs |
   | ⭐ **a founding appropriation, by law** | ✅ **500 zorkmids**, paid by the treasury (below) |
   | viewers' tips, as a pool (3) | ✅ positive engagement — consumer standing for the tippers |
   | in-game sponsors, buying a mention with zorkmids | ✅ later — *presence, never physics* |

   The owner: *"a single grant out of the CB is fine but we probably want a real law on the books and a grant from the
   legislature … instead of me just going around everything."* The central bank only issues by its published rules (the
   perpetual into the treasury; the window); the treasury holds it; **a law authorizes, the treasury pays**
   (`treasury appropriate`), and the central bank never acts. The appropriation — *500 zorkmids from the treasury to
   Bobalu Smallberries Productions, founding capital for the show's moderation* — is **received law**, with ⭐ **the
   conflict declared on its face** (*enacted by the founder, who owns the recipient* — disclosure, the private bill's
   discipline) and open to **the first legislature's review**: repealable, the unspent remainder recoverable
   ([legal-code-slate](./legal-code-slate.md) § *received law*). Drafted as a document until legal-code ships.
3. **Tips go to the mod team as a pool** — the owner: *"being able to tip the mods directly though is a cool idea"*. A
   moderator tipped by the people they moderate looks bought (§ 25: *reward service, never actions*), so viewers tip
   **the show's mod team** — a jar at the studio, or *tip the mods* while watching — **split by hours on shift** and
   **anonymous to the team** (they see the pool, not who gave). The restaurant tip pool.
4. Mods earn zorkmids and consumer standing, never labor (§ 25c).

#### The tip pool, designed (2026-11-29) **[DECIDED — the owner: *"yes to all four"*]**

Built on the shipped tip jar ([employment.md](../../subsystems/employment.md) § *Tips*: `tip` puts cash in a jar,
anonymous; `tip --eft` transfers to the on-shift server; the on-shift bartender `collect`s) — which pays **one
person**. The pool is the new part.

1. **The pool is the staff's money, never the house's** — the company holds a **tip-pool account for the team**; the
   house takes no cut and cannot spend it, and it never touches the company's books (as the bar's tips never touch the
   bar's). The US labor-law line: an employer may keep no part of a tip pool.
2. **Split by hours clocked on, paid out after each show** — each mod's share is their clocked hours over the team's
   for that show; money in hundredths makes it exact; `clock on`/`clock off` already record the hours.
3. **Two ways to tip, both anonymous to the team** — **while watching**, anywhere: `tip <amount>` goes to the pool of
   the show you are watching (the stream as context, as the on-shift server is at the bar); **in the studio**, cash into
   its jar. The team sees the total and their share, never who gave; the ledger keeps the record (the owner sees it).
4. **A tip policy on each seat — individual or pool.** The bar stays **individual** (tipping your bartender is normal,
   and there is no conflict); the show's mods **pool**; a second venue chooses by a row (lens 2), as restaurants do.

Tipping is positive engagement, so it earns the tipper consumer standing.


### 25e. ⭐⭐⭐ Moderation is a ladder, not a flag (2026-11-29) **[DECIDED — the owner: *"yes to all four"*]**

The owner: *"I actually think moderation is probably a progression not just a flag giving you access to more and more
severe retributive tools as you earn your bona fides."* The precedent is **Stack Exchange's privilege ladder** — tools
unlock with trust (flag → edit → close → delete → moderate) — right that **severity scales with demonstrated trust**,
wrong for us in being **driven by a points score** (a gauge — measurement.md — and per-action reward, which § 25 rules
out: *anything per ban breeds zeal*). Wikipedia's adminship is the other half: tools granted **by people, on a record**.

1. **The ladder, by severity:**

   | rung | tools | why there |
   |---|---|---|
   | **0 · anyone** | report | everyone can ask for help |
   | **1 · moderator** (the badge, § 25c) | preside — a speaking queue, slow mode, splitting a thread, a report with context, a brief flood mute | nothing here removes anyone |
   | **2 · junior constable** | short holds that **end themselves** — hide a message pending review, a short mute | reversible by design (§ 14a) |
   | **3 · constable** | longer holds; ejecting from a Subject | real, but local and temporary |
   | **4 · senior constable** | bans inside an extent, IP bans (*"I wanna make sure IP bans are available to moderators"*), the reserved list's first response | the most severe tools a moderator ever holds |
   | ⛔ **never a moderator's** | sentences — anything permanent beyond holds | *the one who acts is not the one who judges*; sentences need a court |

2. **Rank is personal; the seat sets the ceiling.** A rung is your **band in the `moderation` Discipline**
   ([advancement.md](../../subsystems/advancement.md)) and follows you; **deputization** (§ 25b) chooses **which body**
   you serve and gives reach in its extent, and what you can use there is **the lower of your band and that seat's
   ceiling** — computed, nobody deciding it. A senior constable deputized as a Post moderator holds moderator tools
   there; trust earned at the Post counts when the Constabulary deputizes you.
3. ⭐ **The assessment is the promotion — one person, one act** (corrected 2026-11-29). The owner: *"I would resist
   the impulse to try and instrument too much of this. I think assessment by another human is the best indicator we have
   of someone's ability as a moderator"* — and *"if someone is assessing your skill manually then we dont also need
   someone seating you manually. you just need one person doing one thing (me doing all of it right now)."*
   - **A person's assessment sets the band** — recorded as evidence on the Transcript, the band deriving from it, as
     advancement wants (*an output you observe*); the owner assesses now, later each body's head and an examiner.
   - **Nothing is instrumented** — no holds, reports or bans counted toward a band (that is also what keeps zeal
     unrewarded). The private mirror (§ 25) stays the moderator's own.
   - **No separate rung seats** — the band is the rung; deputization only picks the body.
   - ⛔ Corrects the first draft of this section, which said a rung is *a band someone confers* and is climbed *by
     conferral*: a band is never set by hand, it derives from evidence — and here the evidence is an assessment.
   - **Later: a moderators' placement exam at the university** — designed in § 25f.
4. **Everyone has the verbs** — advancement retired verb conferral (*the verb is global and the outcome graduated*), so
   lacking the band is a refusal that names what lifts it: *a hold that long needs moderation band 3*.
5. **Lens 7** — an assessment judges a person: **criterion** the assessor's judgment, on the record; **appeal** an
   assessment may be contested before the next level up, eventually a court; **lowering** a band is an assessment too,
   recorded with its reason.

**Lens pass (short):** 1 graduated trust, probation, earned authority — real institutional design · 2 rungs and seat
ceilings are rows · 3a outside the fiction, nothing betrayed; 3b a real career ladder · 4 severity stays with trust, zeal
unrewarded · 5 epoch-free · 6 no cost; it protects the moderated · 7 above. Rungs are bands; seat ceilings are rows.

### 25f. ⭐⭐ The moderators' exam is a placement exam (2026-11-29) **[DECIDED — the owner]**

The owner, correcting a draft that said the exam *never* sets the band: *"the answer to 'do exams promote you?' is
'sometimes'. for one thing, there's different types of exams. for moderation, we're talking about an initial
assessment not a final exam. the whole point is to assess and place you. a final exam is to credential you."* A
**placement exam** (a diagnostic) assesses and places; a **final exam** credentials. Both are exams.

1. **It assesses and places** — it sets your **initial `moderation` band** and maps **which parts** you are strong or
   weak in (de-escalation, the conduct code, holds and appeals, reach and extents) — a diagnostic's real output, a
   per-skill strengths map, never a single score. It is an issuer's exam over the Discipline's nodes
   ([assessment-slate](./assessment-slate.md) §§ 3–4; the university as issuer).
2. **Placement can place you only as high as the exam can test — up to band 2** (presiding, and holds that end
   themselves). The owner: *"it depends on what the exam can actually test but whatever band 2 is fine."* Paper can
   show readiness to preside and to hold briefly; it cannot show readiness to ban. **Above band 2, only a human's
   assessment moves you** (§ 25e — *the assessment is the promotion*, now by a person or by placement).
3. **Its items** — knowledge items, plus **situational judgment items** (a scenario, then rank the responses — the
   format police and medical recruitment use), written by **moderators, as labor**: the people who know the job write
   its test.
4. **Optional to present** — the result is yours; transcripts are private unless presented, so an applicant **chooses**
   to attach it to the application (§ 25c).
5. **A final exam** (a moderation certificate) is a different, later thing — if the staff want one.
6. **When** — the university is not in the demo; built when it arrives.

### 25g. ⭐⭐ The Constabulary at launch (2026-11-29) **[DECIDED — the owner: *"yes to all four, before the power utility"*]**

What is designed stands — separation-of-powers § 7r (keeps the peace between players, never content; *keeps the
peace and serves process*), § 14a here (holds are the executive's, sentences the court's; holds expire; court day on
the weekly stream), § 23 (jurisdiction follows the extent; the reserved list goes to the root). At launch:

1. **The owner is caretaker High Constable** until they pick one — most likely one of the moderators (*"the constable
   is mine to appoint whoever I want but it'll most likely be one of the mods too"*). § 7r's floor confirmation waits
   for a floor; the owner appoints as acting PM meanwhile.
2. **Constables are deputized moderators** (§ 25b) on the ladder (§ 25e): the Constabulary's seats carry **the highest
   ceiling, band 4**, so a constable uses what their band allows, up to bans and IP bans. **Reach is the root** — for its
   jurisdiction only (reports with no local home, escalations from first-line teams, the reserved list); **holds only**;
   sentences go to the owner on court day (a pool of one, the audience an advisory jury).
3. ⚠ **Incompatible seats** (§ 7r): the High Constable, Sergeant at Arms, Editor in Chief and Clerk of the Court cannot
   be one person — a moderator made High Constable who is later elected Editor in Chief chooses one.
4. **A watch-house, not a headquarters** — constables still work from anywhere; their privileged place is § 25h's
   watch-house on Court Street.
5. ⭐⭐ **The go-live list (§ 19) is a prerequisite for the demo, built before the power utility** — none of it ships
   (no mute, ban, report or log verb): the office and its committee holding the realm; delete · mute · eject · ban (with
   the network ban); targeting by line, report and identity; durations that end themselves; the record, the offender's
   notice and the unnamed public log; `report` and the appeal path; personal mute and block; the Twitch relay (retract
   on deletion, *also on Twitch*, sanctions on external identities); the conduct code published; the host's slur filter.
   Without it the moderators have no tools — and the demo is where the stream is invited in.

### 25h. ⭐⭐ Places for the people who serve — the guild, and a room beside what each body serves (2026-11-29) **[DECIDED — the owner]**

The owner: *"anyone who's working for the game I try to give them at least a privileged place in the game they can go
to do their job away from the chaos of the lounge. like an officers club."* A place you **may** go — a privilege of
serving — is what saxonberg-city-slate § 4 allows (ceremony, legibility, address); **no mechanic requires presence**.
Precedents: legislatures' members-only rooms (the US House cloakrooms), press and officers' clubs, and the MUD
original — **the wizards' hall**.

1. ⭐ **The badge is membership in the moderators' guild** — the owner, on a *common room*: *"I think what you're
   actually describing is a guild, a moderators guild."* The guild is the **profession**, separate from the bodies
   that **deputize** (the employers) — the bar association beside the firms and courts. The guild gives membership
   and a hall; a body gives a seat, reach and tools up to its ceiling. **Long-term direction:** the guild becomes the
   standards body that assesses bands (assessment-slate § 4 — *it examines only what it has a master of*), its senior
   members succeeding the owner, who assesses as caretaker until the guild governs itself; it writes its own charter
   when it has members (light on process). NPCs are never voting or dues-paying members (the guilds rule).
2. ⭐ **A room for each body, beside what it serves** — the owner: *"I like the rooms per body still, I just think
   they need to be colocated with who they're serving"*:

   | body | serves | its place |
   |---|---|---|
   | **the show's mods** (Bobalu Smallberries Productions) | the owner and the show | **the studio's green room**, Market Street — the key comes with a seat at the company; shows whether the show is live, each carrier's chat, the show's queue |
   | **the floor's deputies** | the legislature | **the Sergeant at Arms's office inside the Assembly hall**, rising with it (renamed from *cloakroom* — a cloakroom is the legislators' room; saxonberg-city-slate § 8h) |
   | **the Post's moderators** | the paper and the public channels | **the newsroom** |
   | **the Constabulary** | the peace between players, and **the court** (it brings holds to court and carries out verdicts — § 14a) | ⭐ **a watch-house on Court Street, beside the Courthouse** |
   | **the moderators' guild** | the profession, across every body | **the guild hall** — opened by membership; on B Street (saxonberg-city-slate § 8f) |

   **The Constabulary is a body, and historically it had a home**: England's parish constables served the court and
   kept the peace with no police force; the night watch stood by in a **watch-house** — the police station's ancestor;
   New York's High Constable led the constables and the watch beside the magistrates' courts. So § 25g's *no
   headquarters* means *no presence required*, not *no home*. The watch-house **stands from day one** — its queue and
   shifts are a live system once the go-live list lands (it passes the windows test) — beside the Courthouse lot,
   which rises when the courts ship.
3. **Each room opens by a key credential** that comes and goes with the seat or membership (the cellar's shape), and
   **shows who is on shift and how deep that body's queue is** — never the private mirror.
4. **Show mods may be guild members too** — the application's checklist includes the show's chat; they come in the
   same door and get the guild hall, while employed by the owner, never deputized by the game.
5. **Direction, not built now:** *anyone working for the game gets a privileged place to do it* — builders and coders
   someday get **a builders' hall**, the wizards' hall proper.

**Tips, segmented** (refining § 25d's pool; the general system is [tipping-slate](./tipping-slate.md)) — the owner: *"I think each one of these different offices has its own tip
jar for its own constituents. still pooled but segmented"*:

| body | its jar | tipped by |
|---|---|---|
| the show's mods | the green room's, and *tip the mods* while watching | its viewers |
| the Post's moderators | the newsroom's | the Post's readers and the public channels' users |
| the floor's deputies | the Sergeant at Arms's office (later) | the floor's members |
| ⛔ **the Constabulary** | **none** — the owner: *"I actually probably wouldn't let constables take tips"*: whoever enforces against you never takes money from anyone | — |

Each is a pool — the staff's money, split by hours clocked on, anonymous to the team. ⚠ **On the other state pools
(the Post, the floor): you cannot tip a body while you have an open matter with it** — a hold on you, a report you
filed, a case (the US federal gratuity statute bars even small gifts to officials *for or because of* an official
act). The show is private, so the guard does not apply there.

### 25i. ⭐⭐⭐ Moderation is a trade (2026-11-29) **[DECIDED — the owner: *"yes to all four"*]**

The owner: *"these different venues are actually going to be really important early on even if no one uses them
because they really help describe the different types of moderation and that it's not just one thing here … we can
publish some docs on how mods operate and even test for it in an exam, but no one reads that stuff unless they're stuck
… what they know from what they see every day is these buildings as they walk around the game, even if they never go
inside. so in that way they really frame the whole moderation economy."*

1. **Moderation is a trade** — recorded in the [vocations register](../../vocations.md) § *Moderation*, examined like
   every other:

   | every trade has | moderation's |
   |---|---|
   | a Discipline, or a tree | `moderation` and its branches (2) |
   | a guild | the moderators' guild (§ 25h) |
   | a school | courses at the university; the placement exam (§ 25f) |
   | employers | the Post · the Constabulary · the floor · the show |
   | venues you see from the street | the newsroom · the watch-house · the Sergeant at Arms's office · the studio's green room · the guild hall |
   | tools | the moderation verbs, the ladder deciding how far (§ 25e) |
   | reference | the help system — read when stuck |

2. ⭐ **A Discipline tree — different institutions need different mods:**

   | node | practised by | the real skill |
   |---|---|---|
   | **moderation** (root) | everyone | presiding — keeping a conversation usable, de-escalating, reporting with context |
   | ↳ **parliamentary procedure** | the floor's deputies | Robert's Rules — recognition, the order of business, points of order |
   | ↳ **editorial standards** | the Post's moderators | curation and fairness — a public editor's ethics |
   | ↳ **peacekeeping and process** | constables | the lightest measure that stops the harm; holds; bringing matters to court |
   | ↳ **community moderation** | the show's mods | live chat culture across carriers |

   *A parent's standing derives from its children* ([assessment-slate](./assessment-slate.md) § 3): the `moderation` band
   is the overall picture, and **each body's seats read their own node** (refining § 25e — the Constabulary's seats read
   *peacekeeping and process*, the floor's *parliamentary procedure*). One profession, distinct specialties.
3. **The venues are the trade's face** — built early because they explain the trade whether or not anyone goes in: five
   houses on the streets say moderation is five jobs before a door opens (lens 1 by legibility, with no instruction).
4. ⚠ **Two constables** — the Constabulary's constables moderate real conduct (labor); policing-slate's town constable
   is the fiction's police (play) — by § *What the Post earns*'s test (what an act binds). The register says so.

**Lens pass — moderation as an economy:** 1 five real disciplines, derivable from practice and taught; the separation of
powers visible in buildings · 2 every body, seat, ceiling, venue and node is a row — a guild's own channel, a corpo's
private constables, a new realm's floor are more rows · 3a the buildings make it a world, not an admin panel; 3b a real
career (apply, placed, deputized, assessed up), and a second guild possible · 4 the lightest measure against the fastest;
zeal never rewarded; constables take no tips · 5 a Wheel-epoch watch-house and a Signal-epoch feed answer the same
commands · 6 produces usable conversation and peace; consumes time, attention and moderators' heads (§ 25's
protections); paid in labor standing (state seats), zorkmids (the show), tips by body; the demand was there first and
scales with reach · 7 every judgment has a criterion, an appeal and a tier.

### ⭐ The host's slur filter — needed now

The instance is on the public web today. **The host's floor** — the operator as host, a separate actor
from the Compact (content-neutrality: the engine never denies content; the host has its own floor):

- **A short list** — the unambiguous slurs only; anything wider is the Compact's (§ 18: *the word list*).
- ⚠ **Whole words and common evasions, never substrings** — the **Scunthorpe problem** (1996: AOL blocked
  Scunthorpe's residents because the town's name contains a slur).
- **Every shared surface**: channels, `say` in public places, character names, profile lines, list names
  and annotations (a slur as a character name is a griefer's first move).
- **A refusal with a plain reason**, never a silent swallow — *"That word isn't allowed in shared spaces on
  this server"* — on the record; repeated attempts surfaced to a constable as a pattern.
- **1:1 DMs exempt** (§ 11: ignore, block and report cover them).
- **Go-live item** — add to § 19.

### A show's crew

A broadcaster's own staff — **its constables** over its program's chat (in the game and relayed on
Twitch, YouTube and Kick, the carriers' tools granted to the seats, § 24) and optional moderators. The
first is the owner's show at **Hallett's** ([halletts-slate](../world/halletts-slate.md)).

## 26. ⭐⭐ Reuse ledger for the plan — build 0, the go-live list (2026-11-29)

Surveyed at requirements (moderation-go-live, MR !755 — built; the requirements and plan are retired, and [moderation.md](../../subsystems/moderation.md) is what shipped).
Every row is one the plan must account for: reuse, generalize, or say why it is genuinely new.

| need | already doing the job (shipped) | build 0 |
|---|---|---|
| the seat that holds the realm | `OFFICE_APPARATUS`'s five seats, founder default by credential ([governance.md](../../subsystems/governance.md)); the PM-owned `soul` committee in the platform pack | **generalize**: a sixth seat, the High Constable, and its committee, the Constabulary (§ 25g) |
| what a seat grants | `fulfills` / `purchases` as data on a seat ([employment.md](../../subsystems/employment.md) § Capability grant) | **generalize**: the four moderation grants and the ban's target levels, same shape |
| how far a seat reaches | extents, `heldExtents`, longest-prefix ownership ([access.md](../../subsystems/access.md)) | **reuse** — a sanction sits at a node and never past its issuer's extent |
| a self-mute of a channel | `chat mute` / `unmute` ([chat.md](../../subsystems/chat.md)) | **reuse** the delivery gate it already has; moderation's mute imposes on the speaker instead |
| personal mute of a person | `notify` rules + the reserved `foes` list ([social-graph.md](../../subsystems/social-graph.md)) — presence only; `silent` never drops speech; the message restyle is unwired | **generalize**: `ignore` drops their speech for you (§ 2, § 11) |
| the line → its speaker | speech frames carry `speaker`; the gutter number → command → speaker ring (`react --msg`); the long-press line menu | **reuse** for targeting by line and for `report`; the menu gains Report / Moderate |
| evidence | the frame store — owner-only, and its rows keep no speaker ([record-layer.md](../../subsystems/record-layer.md)) | **genuinely new**: a report copies the delivered lines at filing (consent, § 13) |
| an append-only log precedent | `ForumEvent` ([forums.md](../../subsystems/forums.md)); the accountability ledger | **reuse the shape** for the moderation record; the public log is a read of it |
| real-time "until", derived on read | parcel lease grants (`expiresAt`, no expiry job — `ParcelRecord`) | **reuse the pattern**: active iff now < until |
| a place you cannot enter | the traversal's `canEnter` veto ([locomotion.md](../../subsystems/locomotion.md)) | **reuse** for the place ban |
| ending a session | nothing — only shutdown closes sockets | **genuinely new**: eject from the realm, the account ban at login |
| the client's address | captured at the handshake onto the live connection, never saved; `getConnectionCountry()` exposes country only ([connection-origin-slate](../platform/connection-origin-slate.md)) | **generalize**: kept raw, operator-only, at signup and last sign-in (the owner, 2026-11-29) |
| name rules | char-gen's form rules and its five-word reserved list (`EmbodyController`) | **generalize** into the host's slur filter, applied on every shared surface |
| typed emote slots | `stuff` · `free` ([emotes.md](../../subsystems/emotes.md)); `enum` dropped on purpose for this build | **revive `enum`** + the expression-policy gate (emotes-slate § Moderation) |
| the manner vocabulary | drafted (go-live § 4, db55ed925) | **reuse** as the emote-only enum |
| throttling | the relay's outbound token bucket; the presence limiter | **generalize** into automod's flood slowdown |
| the relay | EventSub `channel.chat.message` only; `message_id` dropped; `RelaySpeaker` has no platform id; `tune` posts as the linked user ([streaming.md](../../subsystems/streaming.md)) | **generalize**: delete and ban events, keep the ids, a moderator scope |
| a public read | the anonymous front-page reads and the press room ([press.md](../../subsystems/press.md)) | **reuse** the anonymous route shape for the conduct code and the public log; releases are editable, so the log is **not** a release |
| the conduct code's home | the `/compact` content tree (organizations only today) | **reuse** — a document there |
| retiring Global and Chat | the pack reconcile archives a removed subject | **reuse** |
| ⚠ in flight | build/the-exchange moves `dm` / `reply` / `chat` into the Messages app | every gate sits on whichever path lands first |

**Genuinely new:** the sanction (on a person, at a node, with a real-time duration) and its record · the grant vocabulary ·
ending a session · the network ban's stored address · `report`'s evidence copy · the slur filter · automod · the
expression-policy gate.

## 27. ⭐⭐ NPCs under moderation — the body is stopped, the maintainer answers (2026-11-30) **[OPEN — slated by the owner]**

Raised in !755's review. Build 0 composes `ModeratedMixin` on `Avatar` only, so an NPC is never asked
the admission question: a commissioned NPC, or a broken automaton flooding a channel, cannot be muted,
filtered or slowed. *"NPCs aren't moral agents — they can't hold blame, but their creator/maintainer
can"* (the owner).

**The shape proposed (not yet ruled):**

- **Stopping the body is moderation.** The admission question (the host's filter, acts in force,
  node modes, automod) and the mover's place ban belong where speech is produced: `Character`
  (`Vocal`, `Soul`), not `ShelledCharacter`. An Extra's authored bark is then covered by the host's
  filter too, which is right: the filter is the host's floor whoever wrote the words.
- **Split the mixin.** The gate moves to `Character`. The account's half (notices at the door,
  `refreshModerates`, `rerunHeldLine`, the account and network levels) stays on `Avatar`.
  `moderationSubject()` is the one method that differs.
- **Two keys on an NPC act.** What the act lands on is the instance (`npc:<identity path>`). Who
  answers is the maintainer, read off the labor plane (`getActingAuthor`, `authoring_events`;
  commissioned NPCs, their commissioner). A report on an NPC's line reaches the maintainer's record
  and queue. An NPC never appeals and is never told.
- **The maintainer's pen is not moderation.** Revoking write access to an extent is title
  (`AccessApi`), the Court's or the parcel owner's act, not a `mute`.

**Open:** what a maintainer is shown when their NPC is acted on; whether an NPC hold counts toward
the maintainer's own history in reach; NPCs with no maintainer on record (shipped content: the
operator answers).

## 28. ⭐⭐ Hiring — reuse ledger for the plan, and what the requirements reconciled (2026-11-30)

Shipped in MR !766 (go-live row 5) → [employment.md](../../subsystems/employment.md). Rulings that refine
§§ 25b–25d: *every* person-run employer reviews before hiring, moderators are not special (the owner: *"moderator or
streetsweeper, you bet your ass I'm talking to them first"*); nobody is auto-joined to a guild; the unit is a
**ad** that knows its jobs — several at one employer, the same job across employers, or kinds to be placed among —
and an applicant fills it once and ticks the jobs they want (the Common App's shape). ⭐ **Moderators are hired through a hiring
hall** (the owner: *"it should come from the moderators guild … then from there you'll get hired into one or more
specific positions"*): you apply to join the Moderators' Guild (a minimal organization with an unpaid `member` seat, the
founder as caretaker guild master); employers whose seats require guild membership appoint members from its roster,
which shows each member's stated interests; the employer pays, the guild pays nothing. Employers appoint from the
roster at launch (the owner).

**Gap, preserved:** an **NPC employer reviewing applicants by its own temperament** (behavior.md's decision beat) —
NPC-run houses keep instant hire until it is designed.

| concept | already doing it | this build |
|---|---|---|
| an opening | `Position` headcount − holders, derived; the help-wanted card | reuse; a seat says reviewed or hires on the spot |
| who may apply | `Position.requires` (gigs, band) | reuse, unchanged — eligibility, not a guarantee |
| who decides | the appointing authority (`PrincipalRef`), `house appoint` | reuse; `house appoint` also closes a pending application |
| a guild | nothing (guild-slate UNBUILT) | **minimal** — an organization with a `member` seat and a roster; `requires` may name membership; the rest stays in guild-slate |
| the ad | nothing (the help-wanted card is derived per seat) | **genuinely new** — a form row: title, lines, shared questions; seats name the ads they appear on |
| the application | nothing (`JobApplyController` hires in one act) | **genuinely new** — one filled ad: ticked jobs, answers, a per-job outcome |
| the questions | nothing (dialogue trees ask things of a player, `PromptApi.text`) | reuse the prompt; shared questions on the ad, supplements on the seat |
| telling people later | the moderation build's sign-in notices; the aether's hold | reuse the shape |
| the show's wages | `clock on/off` × `wageRate` | reuse |
| the founding money | `treasury appropriate`; `press` releases | reuse both |

## Cross-references

- [prison-slate](./prison-slate.md) — reversed guardrail; the prison conversation.
- [mortal-vessel-slate](../engine/mortal-vessel-slate.md) Thesis 4 — moderation as capability state.
- [cooperative-slate](./cooperative-slate.md) § *Moderation is the on-ramp* — the organs in
  moderation coats; rule-of-law moderation as a gift to the operator.
- [emotes-slate](../engine/emotes-slate.md) § Moderation · [comms-slate](../engine/comms-slate.md) § Moderation ·
  [chat-slate](../engine/chat-slate.md) · [access-slate](../platform/access-slate.md).
- [scoped-authoring-slate](../platform/scoped-authoring-slate.md) — `describe` is blocked on a
  moderation validator; this slate is that substrate's home.
- [privacy-slate](../platform/privacy-slate.md) · [assessment-slate](./assessment-slate.md) ·
  [sanitation-slate](../trades/sanitation-slate.md) · [auction-slate](./auction-slate.md) ·
  [staging-slate](../platform/staging-slate.md).
- [measurement.md](../../measurement.md) — Tier A (A2, A5, A15, A16); Part 6.

## The welfare call: a constable's other job **[OPENED by the owner, 2026-12-31; the shape PROPOSED]**

*"let's say someone's in the lounge bathroom and won't come out and someone else needs to go and so they call a mod. the
constable shows up, but they also need the tools to unlock the bathroom stall and usher the person out and do so in a way
that doesn't embarrass them or cause a scene. it's a whole different kind of moderation that requires its own toolkit and
permissions structure around that toolkit."*

Everything `mod` does today is **discipline**: it holds somebody to a rule, it stands on the record, it can be contested.
This is **care**. Nobody has done anything wrong, or nobody knows yet: they may be asleep, hurt, disconnected, or having a
bad night. Sending it through the discipline tools is what makes a scene of it.

**The house goes first.** Already decided (bathroom-slate § Occupied stalls): the staff have a key to their own stalls. The
constable is for when there is no staff, or it did not work.

**The call, step by step**

| | the constable | the person inside | the room |
|---|---|---|---|
| 1 | is told *somebody has been in the lounge's second stall for forty minutes*, and by whom | nothing yet | nothing |
| 2 | sees only what decides what to do: awake or asleep, hurt or not, connected or not. Not what they are doing | — | — |
| 3 | knocks, and talks through the door to them alone | hears it, may answer | sees a constable at a door |
| 4 | opens the latch | is told who, and why | hears nothing |
| 5 | asks them out, helps them up, sends for a medic, or walks them out | chooses, while they can | sees two people leave |
| 6 | closes the call: how it was found, how it ended | may read it | — |

**The kit is lent to the call and not carried.** A duty key opens *this* door while *this* call is open, and stops working
when it closes. Taking a call is what gives it, so a constable off a call has no more keys than anybody else, and every use
has its reason written beside it already.

**The record is a third kind.** Not the public log, which would name somebody for being ill; not nothing, which is how a
key gets abused. The public sees how many calls there were, where, and how they ended. The person sees their own. The
constable's seat, and whoever reviews it, sees all of it.

**Three rungs, and each asks for more.** *Asking*: anybody. *Opening*: the house on its own ground, a constable on a call.
*Moving somebody who will not go*: `mod eject`, which is discipline again, with its record and its appeal. ⭐ A call that
turns into that changes kind out loud: the person is told it has.

**Whose power it is.** The Prime Minister's, seat by seat, as the seat's grants already are. A seat may have care without
discipline: a lounge host who may open a stall and may not ban.

### ⭐⭐⭐ The house first, and the constable a guest **[DECIDED — the owner, 2026-12-31; the examples and the grounds PROPOSED]**

*"the local authority should have the right of first refusal on all law enforcement incidents. and the constables even
though they work for the state need to respect local laws unless I dunno maybe they get a warrant or writ or something from
the court. I'd have to see examples."*

So a call goes to whoever holds the place before it goes to a constable. They take it, hand it on, or let it lapse; then a
constable may come. On somebody's ground a constable keeps the house's rules like anybody else, unless a court says
otherwise in writing.

**The local authority** is the nearest one that answers: the house, then the government over it (the city), then the
Constabulary.

| | what happened | who acts | the constable needs |
|---|---|---|---|
| 1 | somebody will not leave Dave's bathroom | Dave's staff. If nobody is on, or they ask, a constable | the house's leave |
| 2 | somebody breaks a rule of Dave's: hats off at the bar | Dave's, only ever | *nothing: it is not theirs.* It is no crime (House Rules Act 1.4) |
| 3 | Dave's has told them to go and they stay | now it is trespass, which is public law. Dave's may still handle it, or call | the house's asking |
| 4 | somebody is being hurt, or a child is in danger, right now | whoever is nearest | nothing. They act, and answer for it after |
| 5 | somebody is harassing a player across three places | no one place can. The Constabulary | its own seat, for its own acts. Inside a house, still a guest |
| 6 | the staff room is locked and a report says something is wrong in it | the house is asked first | leave, or a **warrant** |
| 7 | ⭐ the report is about **Dave** | the house may not judge itself | a warrant, and Dave is told when it is served |
| 8 | the city forbids gambling and Dave's has a card game | the city, then the court | a warrant to go past the public room |

**A warrant** is the court's word in writing, with five answers (§ private, pipeline-edge-cases 5.4): what may be opened,
why, until when, who is told and when, where it is kept. Narrow: this room, this week, this reason. It is shown at the door,
and the house may contest it after and not before.

**Two times nobody waits for a house or a court:** somebody is being harmed now, and what is said or shown breaks the
Conduct Code, which is the floor under every house's rules. Acting on the first is reviewed every time, whether or not
anybody complains, since "it was an emergency" is what every abuse of this power says.

**What the house is told when it is asked [DECIDED — the owner, 2026-12-31: "yeah that works"].** That there is a report, and
what kind. Never who made it. When the report is about the house itself it is not asked at all: the constable goes to the
court.

**A house cannot use this to hide.** First refusal is a chance to act and not a veto. A house that lets calls lapse loses its
turn sooner, and one that keeps doing it is a question of neglect for the court.

⚠ **The Constabulary's charter says otherwise today:** *its reach is the whole realm* (1.2) and *a constable may take every
act … with the reach of the whole realm* (0.1). The reach may stay; going first may not. ⚠ **While the community is small**
the court and the head of the constables are the same person, so a warrant is worth little until a second person can grant
one.

**Open:** whether it is a verb of its own or `mod`'s; what a disconnected body is owed (absent-body-slate); whether a venue
may ask for its own staff to take calls before a constable does.
