# The floor — requirements

**Kind:** feature. **Leads from:** kernel (the Compact's legislature), with its rows in the platform pack. **First
consumers:** the Capital House's members deliberating, and its first Speaker election.
**Scope estimate:** about 9 waves · ~22 blocking-drive steps · platform pack (+ the law pack's Acts it cites) · the
client's **Govern** screen · two shared mechanisms change: the vote substrate gains continuous, standing-weighted
counting, and ⭐ **subjects move into the document tree at paths** (forums and chat ride them) — the plan censuses both.
**Status:** every question answered (2026-12-10); for the owner's read of the surface before `/plan`.

The floor is the whole membership legislating continuously (constitution III.1, on !789): anyone drafts a bill, files
it, a second puts it on the floor, every member holds a position whose weight grows the longer they hold it, each house
counts its own kind of standing, each house's Speaker certifies its count, and two houses carry a bill to the Prime
Minister, who signs, vetoes or lets it pass by silence. ⭐ **At go-live it is a deliberative body, not a lawmaker** (the
owner, 2026-12-10): *"we're not going to be passing any bills before go live but that doesn't stop us from building
everything for when we're ready … I want deliberative body … I would probably exercise my founder hammer for most votes
… we have to build trust first. that's also hopefully what them selecting a speaker will help do."* So the whole
machinery is built to the law as written — a house without a quorum passes nothing — and the go-live value is the
**deliberation** (the capital holders working out, among other things, how labor and consumer standing should be
captured) and **the house electing its Speaker**.

Seeded by [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) §§ 4, 7a, 7b, 7q (with the
2026-12-10 ruling), [go-live-slate](../slates/platform/go-live-slate.md) § 14 and its build list's *The floor* row,
[voting-slate](../slates/society/voting-slate.md) §§ 1–2. Law: the constitution and the Votes, Standing and Offices Acts
on the law pack (MR !789, unmerged).

## What already exists

- **The conviction engine** (influence.md § Conviction): a position yea or nay per stock, weight = standing × a
  conviction that builds over a week of holding it, standing decaying while you are away; a tally and a quorum weight.
  **No verb holds a position**; votes.md says its store is to fold into the vote substrate (*"until then nothing new is
  built on it"*).
- **Standing**: consumer (Play — live, per character), labor (Make — live, per account), capital (Fund — **a reserved
  zero**: the capital faucet, build 0b, is what mints it, and the floor reads it through the one existing seam).
  `standing` shows bands only. **No house roll is defined anywhere.**
- **Votes and polls** (votes.md): one question put to an electorate, one ballot per account, three secrecy modes,
  `poll`; the court's advisory jury rides it. No weighted or continuous counting; no public "who voted how" read.
- **Offices**: the three Speakers are elected seats nobody can appoint; only a test seam fills one. No election and
  no certification exist.
- **Forums**: argument-ordered boards (`--pro/--con/--rebut`), the Subject layer; each Act on the law branch already
  ships its own forum as *"its legislative record"*.
- **Title and readers**: a seat holds title through an organization (the archive build); a holder sets who reads a
  branch (`title readers`), and the readers settings are public.
- **The law pack (!789)**: the `law` document kind (versions, `status: draft · in-force …`, provisions with ids that
  are never reused), the constitution (III.1–III.5, IV.3–IV.4, VI.1, VI.3, IX.3), the Votes Act (1.2, 2.1 owed), the
  Standing Act, the Offices Act (S.2: *"The Speakers … hold no pen yet."*). **No Rules of the Floor exist yet.**

**Therefore what is genuinely new here is:** the bill and its lifecycle (draft → file → second → floor → passed →
signed / enacted by silence / vetoed → overridden → enacted, or lapsed), the house rolls and quorums, the per-house
count certifying itself (the Speaker certifying early or holding it with a public reason), the veto
window with the PM rule, the Capital House's room in the Speaker's namespace, and a house electing its own Speaker end
to end (nominations open while the seat is vacant, the house's vote to close them, a weighted ranked-choice vote, the
count certifying itself, the Clerk of the Courts' attestation, seating).

The reuse ledger is in the slate (separation-of-powers-slate § *Reuse ledger for the plan* — to be written with this
doc).

## ⭐ Subjects at paths (the owner, 2026-12-10: *"do it all together"*)

The owner, on how discussion is organized: *"I feel like we want some basic set of roots just to keep things
namespaced … public/private is something we care about organizing around because we do everywhere else … the nice
thing is this solves ownership which right now kinda loose right? like whoever creates the subject owns it and anyone
can create one anywhere … /extents/ have parcels and groups own parcels and they're set up to be managed units. so
putting all that into one system does seem good."* Ruled into this build:

- **A subject is a document** (kind `subject`) in the existing document tree, at a path under its holder's extent —
  never a fourth tree. Its **namespace is the path's root** (`/compact` · `/world/<place>` · `/home/<you>` · an
  organization's path), so a house resolution and a guild vote are never in the same tier.
- **Whoever holds the path keeps the subject** (title — the pen); creating one needs the pen at that path.
- **Public unless its holder says otherwise** — the readers rule documents already obey; a Speaker's seal and a
  guild's members-only board are the same act, and the room list is public.
- **Posts are its record** — append-only, kept with the subject's path, governed by the subject's readers.
- **A fork is a child path**: a thread by default; promoted to a child subject when it needs its own chat, argument
  board or readers. Who may open children under a subject is its holder's setting. **A merge, for now, is closing a
  fork with a pointer to where it continues**; a true merge is the librarian's, later.
- **Discovery** is reading the tree: what is under a path, and what is active among the subjects you may read.
- **The roots the floor ships**: one subject per law (the law pack's Act subjects, at the law's path); the floor's own
  subject for bills that make a new law; the Capital House's room under its Speaker's namespace; Help. A bill is a
  child subject of the law it amends (or of the floor), its argument board lit.
- Every existing subject (Help, gossip, the law branch's Act subjects) moves to a path; their rows are nightly-wiped,
  so no migration.

One sentence for everyone: *a subject is a place to talk, kept at a path like any paper; whoever holds the path keeps
the subject; posts are its record.*

## ⭐ Standing at go-live — deliberate faucets only (the owner, 2026-12-10)

- *"I dont want any standing being minted at all right now unless we're deliberate about how its being done all other
  faucets need to get turned off before going live."* **Two faucets run at go-live, no others:** capital (the capital
  faucet, build 0b, from the stream's support) and **the consumer grant** (below). Play-based consumer standing and
  authored-place labor standing are **turned off** before go-live (this build).
- ⭐ **The consumer grant** — *"an initial consumer grant for finishing char gen and entering the lounge for the first
  time is a really good idea … it makes the consumer house a representative egalitarian projection of the entire
  userbase … then they can do everything capital chamber can."* One equal grant **per account** (on its Compact
  character), when its first character finishes char-gen and first enters the lounge. **No decay, for now** — *"I do
  want to try to keep it egalitarian for all enfranchised players at least for a little while"*; dropping the inactive
  off the rolls is a general roll model for every kind of standing, later (separation-of-powers-slate § 7q item 3),
  not a consumer-only answer. So the Consumer House counts one person, one weight.
- **Labor**: nothing now — *"that just leaves labor which we'll deal with when we get there"*; a baseline labor grant
  means little once moderators earn labor standing.
- **The houses differ by design** — *"that kind of asymmetry is the point"*.
- **Who builds it**: the consumer grant and turning the other faucets off stay **in this build** (agreed with the
  capital faucet's build, 2026-12-10 — scope by verification: the grant is proved by this build's Consumer House count,
  and the faucets turned off are participation, renown and authoring writers the capital build never touches). The
  grant writes **through the consumer stock itself** (the same read the tally uses), never a side table. The capital
  faucet (build 0b) writes capital; this build only reads it.

## Goals

- A member can draft, file, second and take a position on a bill, and see where every house stands on it.
- Every count is re-derivable by any member (VI.1, VI.3); every certification is on the record, and none can be sat on.
- The PM's veto and the override run as the law says, and the PM cannot veto a bill they took a position on.
- The Capital House has a public room to deliberate in, governed by its Speaker's pen.
- A house fills its own vacant Speaker seat, internally: nominations stay open while the seat is vacant, until the
  house votes to close them; then it votes to elect; the count certifies itself and the Clerk of the Courts attests it
  was honest. Nobody runs it — not the PM, not the Clerk (the owner, 2026-12-10, below).
- Every discussion has a home in the one tree: namespaced by its root, kept by whoever holds its path, public unless
  they say otherwise, forkable by a child path.
- The **Govern** screen shows the floor: the docket, a bill with its houses and its thread, the houses, the election.

## Non-goals

- **Passing bills before go-live** — nowhere, deliberately (the owner): built, not exercised.
- **Seals' encryption** (rule D: keys the operator does not hold) → separation-of-powers-slate § 7q rule D, before the
  legislature controls money or 1.0. This build **discloses** (the Speaker's page and the oath say the operator
  promises not to read sealed data).
- **Coercion-resistant, verifiable voting (receipts)** → voting-slate § 2, before a high-stakes election.
- **Rule B (one house's sealed rooms at a time)** → the owner's open question in § 7q; nothing here limits it.
- **Committees, the budget committee, house bylaws** → § 7d, § 7q item 7.
- **The legislature's staff (LLM digests, duplicate checks)** → § 7c.
- **Typed clauses and forms; the derived reports (fiscal arithmetic, affected counts, conflict checks); watches and
  alerts** → § 7a step 1, § 7b. Bills are prose; the generated diff against current law is in.
- **A suit against a Speaker's hold** (a new case kind) → separation-of-powers-slate § 7j.
- **The Clerk of the House** (a fallback certifier is unneeded now that counts certify themselves) → the house's own
  officers, by its bylaws.
- **Investiture, constructive no-confidence and amendments** (the big counts) → § 7e, constitution VIII.
- **The floor's moderation deputies** → go-live build list, *Jurisdictions' moderation seats* (out of this round).
- **The PM's election** (the only public election — the owner, 2026-12-10) → investiture, § 7e. The Labor and
  Consumer Speakers' elections are **in**: the same mechanism opens for every vacant seat, and a house without a quorum
  simply cannot close its nominations.
- **The owner's "what to watch" read** (go-live § 14.4) — it served a hand-posted trigger, which is gone → go-live-slate
  § 14.4.
- **Capital minting** → the capital faucet (build 0b); the floor only reads it.
- **Decay and the rolls for every kind of standing** → a general roll model, later (§ 7q item 3).
- **A consumer-standing framework through beats and tropes** → go-live § 14.3, when consumer opens beyond the grant.
- **Any labor faucet** → when labor is designed.
- **The full producer → labor code rename** (the stock value, its Api and classes, the collections, the settings) →
  [labor-code-sweep-slate](../slates/tech-debt/labor-code-sweep-slate.md), its own build after the capital faucet
  lands (the owner, 2026-12-10: *"leave it out, separate build after the faucet"*). This build renames only the
  house and its seat.
- **Turning off the nightly wipe** → data-and-backups-slate; while it runs, positions, accounts and seats are wiped
  nightly (the archive build's precedent).

## Placement

**The kernel** owns the floor's mechanism — the bill lifecycle, the per-house count, certification, the election — as
the Compact's own institution beside offices, the court and votes. **The platform pack** ships its rows: the reason
rows and the Capital House's room. **The law pack** (!789) holds the law it cites and the
law a bill amends. A private copy of the game that runs a Compact wants all of it; one that does not simply never
files a bill. A second legislature (a city council) is a later question (§ 7l committees), not code here.

A bill is a draft new version of a law document (or a new law — the `law` kind, merged with the law pack), and enacting
it makes that version in force.

## Collisions

- **`house`** is banking's word (a trading organization; the Interpretation Act 2.2 too) — so the chambers' verb is
  **`chamber`**, as § 7q proposed.
- **`poll`** stays the advisory poll; a bill is never a poll (voting-slate § 1: *"Tallies may be counted; they never
  rule"* for polls).
- **The Speaker seats** (offices) gain a real filling path: their own house's election.
- **The Clerk of the Courts** (constitution V.5: attests, decides nothing, its absence never stops an act) gains its
  first act outside the court — attesting an election.
- **The front page**'s *be part of the first Speaker vote* block retires (front-page-slate): the house's election is
  its own business.
- **The court** takes disputes of eligibility or procedure in an election (voting-slate § 2), through its shipped case
  process.
- **The front page**: the Fund chamber row's "no source yet" and the *be part of the first Speaker vote* block
  (front-page-slate).
- **The nightly wipe**: empties positions, accounts and seats while it runs (accepted, as the archive accepted it).
- **Every forum and chat subject** moves to a path: Help, gossip, the law branch's Act subjects, any subject a player
  made — the `forum`, `chat` and `subject` verbs and the client's subject views all read through the new model.
- **The Govern mode** has a name and no screen (it falls back to play); this build gives it one.

## The surface

### The command sheet

| command | who | what it does |
|---|---|---|
| `bill` | anyone | the docket: seeking a second · on the floor (each house's stand) · passed and awaiting the PM · recently enacted, vetoed or lapsed |
| `bill <n>` | anyone | one bill: title, version, author, seconder, the text, the diff against current law, each house's count, certifications, the PM's window, the positions by name (public bills) |
| `bill draft "<title>" [--amends <law>]` | a member | a private draft in your home; you write its text as you write any document |
| `bill file <draft>` | its author | publishes it, text frozen; seeking a second |
| `bill second <n>` | another member with standing | puts it on the floor (a second is not support) |
| `bill support <n>` · `bill oppose <n>` · `bill drop <n>` | a member | hold or drop your position, in every house at once |
| `bill amend <n>` | a member | a new draft from a filed bill, filed beside it as its next version |
| `bill sign <n>` · `bill veto <n> "<reason>"` | the PM | within the window; silence enacts |
| `chamber` | anyone | the three houses: Speaker, members, quorum, counts waiting certification |
| `chamber <house>` | anyone | one house: its roll, quorum, Speaker, its room, its counts and any held counts |
| `chamber certify <n>` | the house's Speaker | certifies the house's count now, ahead of the window (the leadership moment) |
| `chamber hold <n> "<reason>"` · `chamber release <n>` | the house's Speaker | holds the count from certifying itself, with a public reason; releases it |
| `election` | anyone | every Speaker seat: vacant or held; for a vacant one, who stands (with statements), the motion to close nominations and its count, or the vote |
| `election <house>` | anyone | one house's election: candidates and statements, the closing motion's count, the vote's window, the certified result with its ballots (no names) and the attestation |
| `election stand <house> "<statement>"` · `election withdraw <house>` | a member of the house | stands, with a statement, while nominations are open |
| `election close <house>` · `--oppose` · `--drop` | a member of the house | holds (or drops) a position on closing nominations — counted as the house counts a bill |
| `election vote <house> <name> [<name> …]` | a member of the house | a ranked ballot; changeable until the vote closes |
| `election attest <house>` | the Clerk of the Courts | attests that a certified election was honest; the seating never waits on it |

Doctrine: one view, one word (`bill`, `chamber`, `election`); every act a subcommand of its noun; no new option imposes
a choice.

### How a person gets the verb

All three are **innate to every citizen** (as `office`, `archive`, `court`). Whether an act is allowed is the law's
answer in the model, worded by a refusal row: membership (standing in a house), authorship, the seat (Speaker,
PM, the Clerk of the Courts).

### The transcript

```
> bill
Seeking a second:
  14  Capture labor standing from shifts worked  — Wren, filed 2 Dec
On the floor:
  12  Consumer standing from tips  — Ash · seconded by Wren
      Capital: support 61% (1,840) · oppose 22% (660) of 3,000 · quorum met
      Labor: no quorum (0 of 6) · Consumer: no quorum (2 of 6)
Awaiting the Prime Minister: none.
Recently: 11 lapsed (no second in 14 days).

> bill draft "Capture labor standing from shifts worked"
Drafted /home/wren/bills/capture-labor-standing. Write its text, then `bill file capture-labor-standing`.

> bill file capture-labor-standing
Filed bill 14, "Capture labor standing from shifts worked". Its text is frozen. It needs a second.

> bill second 14            (Ash)
Seconded bill 14. It is on the floor. (A second is not support.)

> bill second 14            (Wren, its author)
A bill needs a second from another member.

> bill support 12
You support bill 12. Your support grows the longer you hold it.

> bill 12
12  Consumer standing from tips — version 1, filed by Ash, seconded by Wren
  [text …] [diff against the Standing Act …]
  Capital House: support 61% · oppose 22% · quorum met (9 members present of 6 needed) · not yet carried
  Labor House: no quorum · Consumer House: no quorum
  Supporting: Ash (Capital 900 · Consumer 1), Wren (Capital 640 · Consumer 1), Bea (Capital 300 · Consumer 1)
  Opposing: Cal (Capital 660 · Consumer 1)
  Discussion: forum bill-12

> chamber capital
The Capital House — Speaker: vacant (counts certify themselves)
  Members: 14 · quorum 6 · present 9
  Room: /compact/legislature/capital (public)
  Waiting certification: bill 12 (carried at 14:02, deadline 16 Dec)

(three days later, no Speaker)
The Capital House's count on bill 12 certified itself: carried (support 64% · oppose 20% · quorum met).

> bill veto 12 "not yet"     (the PM, who supported it)
You took a position on bill 12, so you cannot veto it.

> election
Speakers:
  Capital House — vacant. Nominations open (since 1 Dec): Wren, Ash. Closing them: support 18% · not carried.
  Labor House — vacant. Nominations open: nobody standing.
  Consumer House — vacant. Nominations open: nobody standing.

> election stand capital "I'll publish every count the day it's certified."
You stand for Speaker of the Capital House. Your statement is on the record.

> election close capital
You support closing nominations for Speaker of the Capital House. Your support grows the longer you hold it.

> election vote capital Wren Ash      (before nominations close)
Nominations are still open. The vote opens when the house closes them.

(the motion carries; three days later it certifies itself)
The Capital House closed nominations for its Speaker: Wren, Ash. The vote is open until 17 Dec 20:00.

> election vote capital Wren Ash
Your ballot: 1. Wren, 2. Ash. You can change it until 17 Dec 20:00. It is secret; the count will publish every ballot
without names.

(at the close)
The Capital House elected Wren as its Speaker (round 2: Wren 58% · Ash 42% of the weight cast). Certified. Wren is
seated.

> election attest capital      (the Clerk of the Courts)
You attest the Capital House's election of Wren. On the record.
```

Refusals (rows): not a member of the house · not your draft · a second from another member · already on the floor ·
not the PM · the window has closed · *you took a position on bill N, so you cannot veto it* · no quorum · not the house's
Speaker · nominations are closed · not standing · the vote is not open.

### What others see

- The **livestream crawl**: a bill's certified carriage, enactment or veto as one crawl line each; a Speaker seated
  carries only the office-changed line every seat change already carries (archive D37) — the election itself is the
  house's business, with no release, no front-page block and no crawl line of its own.
- The **front page**: the Fund chamber row.
- **Notices**: the author when their bill is seconded, carried, enacted, vetoed or lapsed; a candidate when nominations
  close and when the count is certified.

### Names

**bill**, **the floor**, **a second**, **support / oppose / drop**, **the Capital House / the Labor House / the
Consumer House**, **chamber**, **the roll**, **quorum**, **carried / not carried / no quorum**, **certify**, **hold**, **signed / enacted by silence / vetoed / overridden / enacted / lapsed**, **the
room**, **the election**, **nominations open / closed**, **stand**, **withdraw**, **close** (the motion), **ballot**,
**seated**, **attest**.
The **Producer House** is renamed the **Labor House** (the law's owed rename, decided), key `speaker-labor-house`.

### Defaults and settings

Parameters the law will set (the Schedule's rows), set by the PM with `config` until the Rules of the Floor are law:
the passage threshold and its basis, each house's quorum, the second's requirement, the PM's veto window, the
certification window, a bill's lapse from the seeking-a-second list and from the floor. The placeholders are in
*Questions the owner answered* 3. A Speaker election is **weighted ranked choice** (voting-slate § 2), weighted by the
house's own standing.

### Costs and who may

- **Anyone** reads `bill`, `chamber`, `election` and every count.
- **A member** — every account's Compact character, in all three houses — drafts, files, holds positions, stands and
  votes; a position or a ballot weighs the member's standing in that house (zero weighs nothing). **A second needs
  some standing, of any kind.**
- **The Speaker** may certify their house's count early or hold it with a public reason, and holds the pen over the
  house's namespace. A count with no Speaker certifies itself. **Nobody runs an election**: a vacant seat's nominations
are open, and the house closes them and elects; **the Clerk of the Courts** attests it.
- **The PM** signs or vetoes; **cannot veto a bill they took a position on**.
- Nothing costs money; filing is free (the second is the spam filter).

### What happens on its own

- A house's count is live; when it crosses, it **certifies itself at the end of the certification window** unless the
  house's Speaker certified it earlier or holds it (a hold stands until released; the remedy is the court).
- When enough houses are certified, the bill goes to the PM; **silence enacts at the window's end**.
- A vetoed bill stays on the floor; if all three houses then carry it, it is enacted (overridden).
- Bills lapse: unseconded after a while; on the floor past their lifespan.
- A Speaker seat falling vacant **opens its nominations**; the house's carried, certified motion to close them
  **opens the vote** for its window; at the window's end the count **certifies itself** and the winner is seated. No
  quorum in the vote, or a tie, **reopens nominations**.

### The law's notes

- Votes Act **1.2** (*a vote on a bill has two answers*) and **2.1** (*only Compact characters*): built here.
- Standing Act **2.1** (*no vote uses standing yet*) and **5.1** (*no vote uses conviction yet*): built here.
- Offices Act **0.2** (*filling the Schedule's offices after ratification*): the houses' elections fill the three
  Speakers; the rest is a non-goal.
- Constitution **V.5** (the Clerk of the Courts attests and decides nothing): the Clerk attests an election. **S.2** (*the Speakers hold no pen yet*): the Capital Speaker gets the namespace here.
- The **Producer → Labor House** rename: built here.
- **The Rules of the Floor** (the procedure law) do not exist: this build's parameters are its first draft, set by
  `config` until it is enacted.
- The legislature paper's *"pure arithmetic … no one need answer for it"* vs § 7q's Speaker certification: reconciled
  (*Questions the owner answered* 4).

### The author's surface

A bill is written as any document (the CMS, `write`); its text is prose. The Capital House's room is a row in the
platform pack.

### Who carries it

Only an **account's Compact character** holds a position, seconds, stands or votes (Votes Act 2.1; the Compact is
players-only by arithmetic). NPCs never vote (memory: guilds — NPCs never vote).

### The examples it ships

The Capital House's room (public by default — the owner: *"it would be disappointing if they did all their
deliberation in private"*) and the reason rows. No example bill.

### The screen

**Govern** (provisional — the owner, 2026-12-10: *"I'll just go with whatever you design for now but I'll probably
have a dedicated design session for it later once all the server machinery is final"*):

```
┌ Govern ───────────────────────────────────────────────────────────────┐
│ rail          │ STAGE                                     │ PANEL      │
│ The floor     │  The floor                                │ Bill 12    │
│  · docket     │  ┌ On the floor ───────────────────────┐  │ text · diff│
│ Houses        │  │ 12 Consumer standing from tips      │  │ positions  │
│  · Capital    │  │    Capital ████████░░ 61% · quorum  │  │ certified? │
│  · Labor      │  │    Labor   — no quorum              │  │ [support]  │
│  · Consumer   │  │    Consumer— no quorum              │  │ [oppose]   │
│ Election      │  ├ Seeking a second ───────────────────┤  │ thread ↓   │
│ Laws          │  │ 14 Capture labor standing … [second]│  │ (argument  │
│ Rooms         │  ├ Awaiting the PM / recently ─────────┤  │  board)    │
│               │  Speakers: Capital — nominations open (2) │            │
└───────────────────────────────────────────────────────────────────────┘
```

- **The rail is the tree**: the floor, the houses, the election, the laws (each law's subject), the rooms you may
  read — each a path.
- **The stage**: the docket (default), a house (roll, quorum, Speaker, certifications), the elections (each
  seat: who stands and their statements, the closing motion, your ballot, the result and its attestation), a law or a room (its board and chat).
- **The panel**: the opened card — a bill's text, diff, houses, positions by name, certifications, your position's
  buttons, its argument thread. Every button sends a command, so the terminal and the screen are one interface.
- **Phone**: the stage alone, the rail as a menu, a card full screen.

Elsewhere: the front page's Speaker-vote block and the Fund chamber row.

## Surface decisions

- **A deliberative body at go-live** (the owner, 2026-12-10): built to the law, nothing passes before go-live, the
  PM's hand on most votes, trust first.
- **Where they deliberate**: each bill's public thread, and the house's room under the Speaker's pen, public by
  default; a seal's room list is on the record (rule A).
- **Positions are public**; the secret-ballot list is empty until the law adds to it (§ 7b).
- **The PM cannot veto a bill they took a position on** (§ 7q).
- **A house elects its own Speaker** (the owner, 2026-12-10: *"the house's elections should be totally internal. only
  the PM election needs to be public … I actually dont want the clerk having to do anything here. I think anytime the
  position is vacant there should be open nominations until the body votes to close them and then votes to elect. the
  clerk just needs to attest it was all honest which is why I'd prefer it be the courts than the executive doing it"*):
  nominations with statements, the house's motion to close them, a weighted ranked-choice secret ballot (no receipts),
  the count certifying itself, the Clerk of the Courts' attestation.

## Lens pass

1. **Pedagogy** — the Compact as teachable political science (compact-political-science.md): bicameral-plus counting,
   quorum, certification, the veto and override, ranked choice. **Dominant: civic procedure, by doing it.** Derivable:
   every count is arithmetic anyone recomputes from public positions and published ballots (VI.1, VI.3). *Launch*: the
   capital holders learn it by deliberating and electing a Speaker. *Long term*: the same verbs run every house.
2. **Expression** — a bill is prose a member writes like any document; a subject is a place anyone with the pen opens
   and forks. What a player makes theirs: the bill, the room, the statement they stand on. *Grain*: bills are prose
   now; typed clauses later (§ 7a).
3a. **Immersion** — no betrayal: the Compact is the meta layer and says so; it names offices prescribed by law and no
   one else (the founder appears only as the PM). The disclosure that sealed rooms are a promise, not yet encryption,
   is stated plainly rather than implied.
3b. **Participation** — ⭐ the test passes: a house can elect a Speaker the PM did not want, hold a count with a public
   reason, override a veto with three houses, and refuse to close nominations. Nobody runs a house's election — the
   house does. *Launch*: one house has standing, so the polity is small and the PM's hand is on most votes, by design
   (trust first).
4. **Values** — the undecidable choices, decided and stated as placeholders the house may change: the carry rule, the
   quorum, the windows (*Questions* 3); one grant per account for the Consumer House (egalitarian by choice, not
   derivation); positions public, ballots secret. Who confers standing: capital by the faucet, consumer by the grant,
   nothing else at go-live.
5. **Continuity** — the floor is epoch-free (the Compact is outside the fiction's epochs); bills amend law documents
   whose provisions carry ids that are never reused, so history survives every amendment.
6. **Economy** — produces law, Speakers and deliberation; consumes attention and standing (conviction is time held).
   Nothing costs money; the second is the spam filter. The demand was there first: the capital holders are asked to
   work out how labor and consumer standing are captured.
7. **Governance** — when it judges a person: a Speaker's hold (criterion: a public reason; appeal: a suit, a case kind
   not built → § 7j; tier C), the veto (criterion: the PM took no position; appeal: the override; tier A, constitution),
   eligibility in an election (criterion: membership in the house; appeal: the court's shipped case process). The
   Clerk attests and decides nothing (V.5).

## The drive

On a fresh test world: **P** the PM, **K** the Clerk of the Courts (seated by the test seam), **W**, **A**, **B**, **C** — members with capital standing
staged (the faucet's staging tool), plus labor and consumer standing as they accrue.

### Blocking drive

1. **instant · player.** Anyone's `bill` is empty; `chamber` shows three houses, no Speakers, quorums; `election` shows
   every Speaker seat vacant, nominations open, nobody standing.
2. **instant · player.** W drafts a bill, writes its text, files it; it is seeking a second; W cannot second it; B
   seconds it; it is on the floor.
3. **instant · player.** A, B, C support, W opposes; `bill <n>` shows the Capital House's live count, positions by
   name, the other houses with no quorum.
4. **staged.** Conviction built (time staged): the Capital House's count crosses; `chamber capital` shows it waiting
   certification with its deadline.
5. **staged.** The certification window ends: the Capital House's count certifies itself, on the record; with the other
   houses at no quorum the bill is not passed.
6. **staged.** The Consumer House (every member holding the consumer grant) reaches quorum and crosses; it certifies
   itself; the bill is passed and goes to the PM with its window.
7. **instant · player.** P, who supported it, tries to veto: refused. A bill P never touched: P vetoes it with a
   reason; it stays on the floor needing three houses.
8. **staged.** Silence: a passed bill's window closes with no act → enacted by silence; the law document's new version
   is in force; the crawl carries the line.
9. **instant · player.** The seated Speaker (after step 17's order, re-run here on a second bill) certifies a count
   early, and holds another with a reason; the hold shows on `bill` and `chamber`; releasing it lets it certify.
10. **staged.** Lapse: an unseconded bill lapses at its time; `bill` shows it under *recently*.
11. **instant · player.** `bill amend`: a new version filed beside; positions on the old do not carry.
12. **instant · player.** The Capital House's room: anyone reads it; it is public.
13. **instant · player.** W and A stand for the Capital Speaker with statements; `election capital` shows them; a
    ballot is refused while nominations are open.
14. **staged.** A, B and C support closing nominations, W opposes; conviction staged; the motion carries and certifies
    itself at its window's end; the vote opens with its window; standing is now refused.
15. **instant · player.** A, B, C vote ranked ballots; one changes their ballot.
16. **staged.** The vote's window closes: the count certifies itself, W is seated; `office` shows W; the ballots are
    published without names and the count recomputes from them; the office-changed crawl line is the only one.
17. **instant · player.** K attests the election; `election capital` shows it attested. W now holds the pen over the
    house's namespace and certifies the house's next count (step 9). A second run with nobody voting: no quorum,
    nominations reopen.
18. **restart.** Restart: bills, positions, counts, certifications, the election record and the seat read back.

### Soak drive

- **span.** A week of held positions: conviction grows to full; a held position's weight decays as its holder stays
  away.
- **span.** Lapse times and the PM's window run on the real clock.

## Acceptance criteria

- A member can take a bill from draft to the floor, and anyone sees every house's count and the positions by name.
- No house's count counts until certified; a certification is never sat on past its deadlines.
- Two certified houses carry a bill to the PM; silence enacts; a veto leaves the bill needing all three; the PM
  cannot veto a bill they took a position on.
- Nothing passes while two houses lack a quorum.
- The Capital House has a public room under its Speaker's pen.
- A vacant Speaker seat is filled by its own house — nominations open, the house closes them, the house elects — with
  nobody running it; the ballots are secret, published without names, and the count is recomputable by anyone; the
  Clerk of the Courts attests it, and the seating never waits on that.
- After a restart, all of it holds.

## Questions the owner answered (2026-12-10)

1. ~~The Capital House roll~~ — **decided** (the owner, 2026-12-10): *"everyone is in it, the question is can you
   participate if you have 0 standing"*. Everyone sits in all three houses (III.1); anyone drafts, files, discusses and
   holds a position, which weighs their standing in that house (zero weighs nothing — arithmetic, not a gate); a
   **second needs some standing, of any kind** (§ 7a, against alts); quorum counts the standing present. The owner's
   lean, for when consumer opens (go-live § 14): *"we'll want to give some [consumer standing] just for creating a
   character probably"* → not in this build.
2. ~~Tallies shown as shares~~ — **decided** (the owner: *"it's already public we have alerts on the livestream whenever
   someone donos and its all public anyway"*): a house's count shows its **total weight, the shares, and each named
   position's weight** (§ 7b: *"the capital tally is money's open chamber"*); election ballots stay secret (totals
   only).
3. ~~The defaults~~ — **decided as placeholders** (the owner: *"placeholders are fine, the capital holders can propose
   changes"*), each a `config` setting of the PM's until the Rules of the Floor are law:

   | parameter | placeholder |
   |---|---|
   | a house carries a bill | support > oppose, **and** support ≥ ⅓ of the house's total weight |
   | quorum | ⅓ of the house's total weight has taken a position (abstaining counts) |
   | conviction's build | 7 days to full (Standing Act S.4, already law) |
   | seeking a second | lapses after 14 days |
   | on the floor | lapses after 60 days without passing |
   | the PM's window | 7 days; silence enacts |
   | certification | the count certifies itself 3 days after the crossing, unless its Speaker certified it earlier or holds it |
   | closing nominations | counted as a bill in that house (carry, quorum, certifies itself 3 days after the crossing) |
   | the Speaker vote | open 7 days; needs the house's quorum; a tie or no quorum reopens nominations |

4. ~~Certification vs arithmetic~~ — **decided** (the owner, 2026-12-10): *"certification should happen automatically but
   the speaker can intercept if they're so inclined. its more about the trust and leadership role that's their real
   workload … if the speaker doesn't certify I'd imagine someone would sue them, certainly enough people have
   standing. how that actually plays out in the court we'd have to see."* So: **a crossing certifies itself** after the
   certification window; within it the house's Speaker may **certify early** (announcing it) or **hold it with a
   reason**, on the record. A hold **stands until the Speaker releases it**; the count stays public and recomputable;
   the remedy is a suit in the court — **a new kind of case, not built here** (→ separation-of-powers-slate § 7j). With
   no Speaker the count simply certifies itself: no caretaker certifies. This also reconciles the law branch's
   legislature paper (*"pure arithmetic … the code does it"*).

5. ~~Verifiable voting~~ — **decided** (the owner: *"go with 3, verifiable voting later"*): a Speaker election is a
   **secret ballot with no receipts** — the anonymous ballots and the count are published, so anyone can recount, but no
   voter can prove (or sell) how they voted. Coercion-resistant, end-to-end verifiable voting (voting-slate § 2) comes
   before elections where a single ballot decides something high-stakes → voting-slate § 2.

6. ~~The Producer → Labor House rename~~ — **decided** (the owner: *"yeah rename it, key too"*): the **Labor House**
   everywhere a person reads it (the office, `standing`, `chamber`, the screen), and the seat's key becomes
   `speaker-labor-house` (seats are nightly-wiped: no migration).

7. ~~!789 first~~ — **resolved**: the law pack (!789) merged as ee40859574; the `law` kind, the constitution and the
   Acts with their subjects are on master.

## Cross-references

- [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) §§ 4, 7a, 7b, 7q
- [go-live-slate](../slates/platform/go-live-slate.md) § 14; [voting-slate](../slates/society/voting-slate.md) §§ 1, 2
- [front-page-slate](../slates/client/front-page-slate.md) (the Speaker-vote block)
- influence.md (conviction), votes.md, governance.md, forums.md, access.md, court.md
- The law pack, MR !789; the capital faucet's requirements (build 0b), the shared seam: capital read only through
  the influence read, account-level, answered for the Compact character
