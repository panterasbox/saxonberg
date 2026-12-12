# The floor — requirements

**Kind:** feature. **Leads from:** kernel (the Compact's legislature), with its rows in the platform pack. **First
consumers:** the Capital House's members deliberating, and its first Speaker election.
**Scope estimate:** about 9 waves · ~22 blocking-drive steps · platform pack (+ the law pack's Acts it cites) · the
client's **Govern** screen · two shared mechanisms change: the vote substrate gains continuous, standing-weighted
counting, and ⭐ **subjects move into the document tree at paths** (forums and chat ride them) — the plan censuses both.
**Status:** agreed (2026-12-10): every question answered, the words approved; the plan is `docs/plans/floor-plan.md`.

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
on the law pack (MR !789, merged).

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
window with the PM rule, the Capital House's room in the Speaker's namespace, and a house electing its own Speaker
(the owner's ruling below; its details open, E1–E7).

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
- **Where subjects live** (G1–G2, the owner, 2026-12-10):
  - **the floor** `/compact/legislature/floor`; **each law's subject** under it (`…/floor/standing-act`) — a law is
    discussed on the floor, and the law document stays at `/compact/law/standing-act`;
  - **a bill** under the law it amends (`…/floor/standing-act/bill-12`), or under the floor for a new law
    (`…/floor/bill-14`), its argument board lit;
  - **the Capital House's room** `/compact/legislature/capital`, under its Speaker's pen;
  - **Help** `/platform/help`, kept by whoever holds `/platform`;
  - **a subject you make**: a bare name lands in your home (`/home/<you>/<name>`); a path puts it anywhere else you
    hold the pen;
  - **a committee's channel** `/compact/committees/<name>`; **a party's chat** in its leader's home
    (`/home/<leader>/party`), read by the party's members, closed when the party disbands.
- Every existing subject (Help, the law branch's Act subjects) moves to a path; their rows are nightly-wiped, so no
  migration.
- **Who reads a subject** is `title readers`, as for any document: a home is private by default, everything else public
  until its holder says otherwise.

One sentence for everyone: *a subject is a place to talk, kept at a path like any paper; whoever holds the path keeps
the subject; posts are its record.*

## ⭐ Bodies at paths (the owner, 2026-12-11, reopened at review)

The owner, scanning !857: *"if any of these parts want to get used in other systems its kind of hard to pull it all
apart. like a guild that runs its own little in house government … they vote and pass laws and stuff. none of this is
gonna do anything for them … everything else in this game is path addressed and I feel like this should be too."*
Ruled, one question at a time:

- **A body is a document at a path** (kind `body`), kept by whoever holds the path, the same way a subject is.
  Everything the body does lives under its path: its bills (`<body>/bills/<n>`, numbered per body), its elections,
  its subjects and rooms. Making one needs the pen there, so a group that holds its own path can found its own
  government. The Compact's legislature is the body at `/compact/legislature`, shipped by the platform pack.
- **The body declares its shape as data:** its houses (whose roll each counts, how a member weighs), its rule (carry,
  quorum, the windows), how many houses pass a bill, its executive seat and veto (or none), where its laws live. The
  floor's rules read the declaration; nothing names the Compact's three houses in code.
- **Commands name a body with `--in <body>`** (its path, or its last word when unambiguous), **defaulting to the
  Compact**. Every transcript line above is the Compact's, unchanged.
- **The verbs stay innate** (`bill`, `chamber`, `election` — every citizen's, as `office` and `court` are); **the
  body's roll decides** who may act in it. Anyone reads a body unless its holder limits its path's readers. No app.
- **Bodies are separate from civics' `Government`.** A body is the legislative mechanism only, meta or diegetic by
  where its path sits; a guild's government is only a body at the guild's path; civics' `Government` (identity,
  jurisdiction, residency) is untouched — a council that one day legislates points at a body, later.
- **The second body: the Moderators' Guild's government** (its charter 2: *"Its head is the Guild Master, elected by
  its members"* — *"elections are not built"*). One house, its members (the guild's roll), one member one vote; it
  elects its Guild Master by the same nominations → close → ranked vote → seating (the Clerk attests); it passes
  guild rules as bills under its own path by its own majority; no executive veto. At a path the guild holds.

**The surface for bodies** (approved by the owner, 2026-12-11). Every Compact line above is unchanged; a body's own
lines reuse the approved ones with its names filled in (*The Moderators' Guild* where the Compact says *The Capital
House*; *Guild Master of the Moderators' Guild* where it says *Speaker of the Capital House*). Commands take
`--in <body>` (its path, or its last word when unambiguous; default the Compact).

```
> election --in moderators
Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.

> election stand --in moderators "I'll publish every case's tally the day it closes."
You stand for Guild Master of the Moderators' Guild. Your statement is on the record.

> chamber --in moderators
The Moderators' Guild — Guild Master: vacant · members 9 · quorum 3 of 9 · waiting certification: none

> bill --in moderators
Seeking a second: none.
On the floor: none.

> bill draft "Publish every tally" --in moderators      (someone not on its roll)
You are not on the Moderators' Guild's roll.
```

| situation | words |
|---|---|
| `--in` names nothing | `There is no body called ‹word›.` |
| `--in` is ambiguous | `‹word› names more than one body: ‹path›, ‹path›. Give the path.` |
| an act by someone off the roll | `You are not on the ‹body›'s roll.` |
| a house that is the whole body | the body's own name |
| the elected seat | the seat's office name |
| quorum by heads | `quorum 3 of 9` (heads), where a weighted house prints weight |

**The planner's gaps, ruled** (the owner, 2026-12-11):

- **G-B1 — a new root `/guild/<name>`**, like `/corpo/` (*"guild does not live under compact. they're independent"*).
  The Moderators' Guild's namespace is `/guild/moderators`; its organization row moves there from the commons (with
  every reference); its body is the document at `/guild/moderators` itself (bills `/guild/moderators/bills/<n>`,
  elections under it); the guild holds title over `/guild/moderators` through its organization.
- **G-B2 — no executive:** docket *Recently* `3 passed — enacted.`; on `bill <n>` `Passed by the ‹body›, 19 Teliminus;
  enacted.`
- **G-B3 — the elected Guild Master takes over admissions** (charter 2–3: the appointing authority carries the duties
  only until the first election).
- **G-B4 — the guild declares its own rule numbers** (the same placeholder values), changed by whoever holds its path;
  the PM's `config` does not reach a guild's rule.
- **G-B5 — members-only readers** on the guild's path (charter 0.4).
- **G-B6 — a Guild Master's seating fires the global office-changed event** (*"office appointments of any kind should
  be global events"*), no new listener; no crawl lines for a guild's bills.
- **G-B7 — the Govern rail lists each body you are on the roll of, by its name;** its pages reuse the Compact's with
  the body's names filled in.
- **G-B8 — a subject (and a body) is named by the shortest trailing part of its path that is unambiguous** among those
  you may read — the last-word rule generalized (*"this is why we need some sort of hierarchy of subjects to give
  bills their own namespace"*): `forum read moderators/bill-3` beside `forum read standing-act/bill-12`; every printed
  hint uses the shortest unambiguous suffix.
- **G-B9 — small fills as planned:** a body's own house count and list where the Compact says *all three houses*;
  `bill file` takes no `--in` (the draft names its body); the Compact's body reads *the legislature*; the guild gets
  no room or floor subject.

**The plan's second round, ruled** (the owner, 2026-12-11: *"agree with all"*):

- **R1 — a membership seat reads but does not write.** The guild's pen is its Guild Master's, or the caretaker's while
  the seat is vacant — never every member's.
- **R2 — a non-member** may name the body (an act answers *You are not on the ‹body›'s roll.*); a read of its books
  is refused like any private path; **`chamber --in <body>` prints its count line publicly** — the count, never names
  (charter 0.4: *anyone may read how many members it has*).
- **R3 — the rail lists bodies with no heading**, the Compact first.
- **R4 — deploy resets `hires` as well as content** (guild membership is keyed by the moved row's path); no migration.

**Lens pass for a body** (approved): **1** the same civic procedure in a second form — one house by heads against
three by weight; the contrast is the lesson. **2** a group that holds its path writes its own government as data —
houses, rule, executive — with no code. **3b** strong: a guild can elect a head the founder did not pick and pass its
own rules. **4** one member one vote is the guild's choice written into its body, not the engine's; the engine holds
no opinion on how a body weighs its members. **5** outside the fiction's epochs, as the floor. **6** nothing costs
money; dues stay the charter's. **7** the criterion to act is the roll; the appeal is the guild's own process and, for
eligibility, the court.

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
- A house fills its own vacant Speaker seat, internally: nominations open while the seat is vacant until the house
  votes to close them, then it votes to elect, and the Clerk of the Courts attests it was honest (the owner,
  2026-12-10, below).
- Every discussion has a home in the one tree: namespaced by its root, kept by whoever holds its path, public unless
  they say otherwise, forkable by a child path.
- The **Govern** screen shows the floor: the docket, a bill with its houses and its thread, the houses, the election.

## Non-goals

- **Passing bills before go-live** — nowhere, deliberately (the owner): built, not exercised.
- **Seals' encryption** (rule D: keys the operator does not hold) → separation-of-powers-slate § 7q rule D, before the
  legislature controls money or 1.0. The disclosure of what a seal does and does not promise goes with it
  (G19: the room is public at go-live).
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
- **The PM's election** (the only public election — the owner, 2026-12-10) → investiture, § 7e.
- **The owner's "what to watch" read** (go-live § 14.4) → go-live-slate § 14.4 (E6).
- **The front page's *be part of the first Speaker vote* block** → front-page-slate (E6).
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
- **The Clerk of the Courts** (constitution V.5: attests, decides nothing, its absence never stops an act) attests an
  election.
- **The court** takes disputes of eligibility or procedure in an election (voting-slate § 2), through its shipped case
  process.
- **The front page**: the Fund chamber row's "no source yet" (front-page-slate); its *be part of the first Speaker
  vote* block is not this build's (E6).
- **The nightly wipe**: empties positions, accounts and seats while it runs (accepted, as the archive accepted it).
- **Every forum and chat subject** moves to a path: Help, the law branch's Act subjects, any subject a player
  made — the `forum`, `chat` and `subject` verbs and the client's subject views all read through the new model.
- **The Govern mode** has a name and no screen (it falls back to explore); this build gives it one.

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
| `election` | anyone | every Speaker seat: held or vacant; for a vacant one, who stands, the closing count, or the vote |
| `election <house>` | anyone | one house's election in full: candidates and statements, the closing count, the vote's window, the result with its anonymous ballots and rounds, the attestation |
| `election stand <house> "<statement>"` · `election withdraw <house>` | a member of the house | stand, or stop standing, while nominations are open |
| `election close <house>` · `election keep <house>` · `election drop <house>` | a member of the house | support closing nominations · oppose (keep them open) · drop your position — counted as a bill (E1) |
| `election vote <house> <name> [<name> …]` | a member of the house | a ranked ballot; changeable until the window closes |
| `election attest <house>` | the Clerk of the Courts | attests the election, after seating (E3) |

**Subjects (G3–G4, the owner, 2026-12-10).** A subject is named in any command by its path, or by its last word when
that is unambiguous among the subjects you may read (`forum read bill-12`).

| command | who | what it does |
|---|---|---|
| `subject make <name \| path>` | anyone with the pen there | makes a subject — a bare name in your home; `--group` and `--public` retire (who reads it is `title readers`) |
| `subject children <subject> anyone\|holder` | its holder | who may open child subjects under it; default **anyone who can read it** |
| `subject close <subject> [<where it continues>]` | its holder | closes it: read-only, showing the pointer (the merge, for now) |
| `forum promote <board> <thread> <name>` | as today | forks a thread into the child subject `<subject>/<name>` |
| `chat promote <handle> <name>` | as today | a group DM becomes a subject in your home, chat lit |
| retired | — | `forum make`, `chat make` (make the subject, then `forum on` / `chat on`); `chat disband` (→ `subject close`); `chat rename` (a subject's name is its path) |

Unchanged: `forum list|post|reply|edit|read|vote|mature|follow`, `forum on`, `chat list|join|leave|mute|unmute|who|
history|anonymity`, `chat on`.

```
> subject make stargazers
Made /home/wren/stargazers — private, like your home; `title readers /home/wren/stargazers public` opens it.
```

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
  Capital House: support 61% · oppose 22% · quorum met (2,520 of 3,000 has taken a position; 1,000 needed) · not yet carried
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
  Capital House — vacant. Nominations open: Wren, Ash. Closing them: support 18% · not carried.
  Labor House — vacant. Nominations open: nobody standing.
  Consumer House — vacant. Nominations open: nobody standing.

> election stand capital "I'll publish every count the day it's certified."
You stand for Speaker of the Capital House. Your statement is on the record.

> election close capital
You support closing nominations for Speaker of the Capital House. Your support grows the longer you hold it.

> election vote capital Wren Ash
Nominations are still open. The vote opens when the house closes them.

(the closing count crosses; three days later it certifies itself)
> election capital
Speaker of the Capital House — nominations closed 10 Dec. The vote is open until 17 Dec 20:00.
  Wren: "I'll publish every count the day it's certified."
  Ash: "…"

> election vote capital Wren Ash
Your ballot: 1. Wren, 2. Ash. You can change it until 17 Dec 20:00. It is secret; the count will publish every ranking
without names or weights.

(at the close)
> election capital
Speaker of the Capital House — Wren, seated 17 Dec 20:00. Unattested.
  Round 1: Wren 48% · Ash 40% · Bea 12% → Bea out. Round 2: Wren 58% · Ash 42% of the weight cast.
  Rankings (no names, no weights): …

> election attest capital      (the Clerk of the Courts)
You attest the Capital House's election of Wren. On the record.
```

Refusals (rows): not your draft · a second from another member · already on the floor ·
not the PM · the window has closed · *you took a position on bill N, so you cannot veto it* · no quorum · not the house's
Speaker · nominations are still open · nominations are closed · not a candidate · the vote is not open · not the Clerk of
the Courts · nothing to attest.

### What others see

- The **livestream crawl**: a bill's certified carriage, enactment or veto as one crawl line each. A house's election: the
  global office-changed event when its Speaker is seated (E5).
- The **front page**: the Fund chamber row — the Capital House's total capital and its member count (G20).
- **Notices**: the author when their bill is seconded, carried, enacted, vetoed or lapsed (G12).

### Names

**bill**, **the floor**, **a second**, **support / oppose / drop**, **the Capital House / the Labor House / the
Consumer House**, **chamber**, **the roll**, **quorum**, **carried / not carried / no quorum**, **certify**, **hold**, **signed / enacted by silence / vetoed / overridden / enacted / lapsed**, **the
room**, **the election**, **nominations open / closed**, **stand / withdraw**, **close / keep / drop**, **ballot**, **round**,
**runoff**, **seated**, **attest / unattested**.
The **Producer House** is renamed the **Labor House** (the law's owed rename, decided), key `speaker-labor-house`.

### Defaults and settings

Parameters the law will set (the Schedule's rows), set by the PM with `config` until the Rules of the Floor are law:
the passage threshold and its basis, each house's quorum, the second's requirement, the PM's veto window, the
certification window, a bill's lapse from the seeking-a-second list and from the floor. The placeholders are in
*Questions the owner answered* 3. A Speaker election is counted by **weighted ranked choice** (E2).

### Costs and who may

- **Anyone** reads `bill`, `chamber`, `election` and every count.
- **A member** — every account's Compact character, in all three houses — drafts, files, holds positions, stands and
  votes; a position or a ballot weighs the member's standing in that house (zero weighs nothing). **A second needs
  some standing, of any kind.**
- **The Speaker** may certify their house's count early or hold it with a public reason, and holds the pen over the
  house's namespace. A count with no Speaker certifies itself. A vacant seat's nominations are open until
the house votes to close them; then it votes to elect; **the Clerk of the Courts** attests it (details E1–E3).
- **The PM** signs or vetoes; **cannot veto a bill they took a position on**.
- Nothing costs money; filing is free (the second is the spam filter).

### What happens on its own

- A house's count is live; when it crosses, it **certifies itself at the end of the certification window** unless the
  house's Speaker certified it earlier or holds it (a hold stands until released; the remedy is the court).
- When enough houses are certified, the bill goes to the PM; **silence enacts at the window's end**.
- A vetoed bill stays on the floor; if all three houses then carry it, it is enacted (overridden).
- Bills lapse: unseconded after a while; on the floor past their lifespan.
- A Speaker seat falling vacant **opens its nominations**; the closing count certifies itself like a bill's and
  **opens the vote** for 7 days; at its close the ranked count **certifies itself** and the winner is seated. A tie
  runs off between the tied for 7 days; no ballots at all reopens nominations.

### The law's notes

- Votes Act **1.2** (*a vote on a bill has two answers*) and **2.1** (*only Compact characters*): built here.
- Standing Act **2.1** (*no vote uses standing yet*) and **5.1** (*no vote uses conviction yet*): built here.
- Offices Act **0.2** (*filling the Schedule's offices after ratification*): the house's election fills its Speaker
  (every house: E4); the rest is a non-goal.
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
  seat: who stands and their statements, the closing count, your ballot, the result and its attestation), a law or a room (its board and chat).
- **The panel**: the opened card — a bill's text, diff, houses, positions by name, certifications, your position's
  buttons, its argument thread. Every button sends a command, so the terminal and the screen are one interface.
- **Phone**: the stage alone, the rail as a menu, a card full screen.

Elsewhere: the front page's Fund chamber row.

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
  the ballot is secret with no receipts (*Questions* 5); the rest is E1–E7.

## Lens pass

*(agreed with the owner, 2026-12-10)*

1. **Pedagogy** — civic procedure, by doing it: a second, quorum, certification, the veto and override, ranked choice.
   Every count is arithmetic anyone redoes from public positions and published ballots (VI.1, VI.3). *Launch*: the
   capital holders learn it by deliberating and electing a Speaker.
2. **Expression** — a bill is prose a member writes like any document; a subject is a place whoever holds the path
   opens and forks. What a member makes theirs: the bill, the room, the statement they stand on. *Grain*: bills are
   prose now, typed clauses later (§ 7a).
3a. **Immersion** — no betrayal: the Compact is the meta layer and says so, and names only offices the law prescribes.
   Sealed rooms are disclosed as a promise, not yet encryption.
3b. **Participation** — passes: a house can elect a Speaker the PM did not want, hold a count with a public reason,
   refuse to close nominations, and override a veto with three houses. Nobody runs a house's election — the house does.
   *Launch*: only capital and the consumer grant weigh anything, and the PM's hand is on most votes by design — trust
   first.
4. **Values** — the undecidable choices, made as placeholders the houses may propose changing: the carry rule, quorum,
   the windows; one grant per account for the Consumer House (egalitarian by choice, not derivation); positions public,
   ballots secret. Who confers standing at go-live: capital by the faucet, consumer by the grant, nothing else.
5. **Continuity** — the floor is outside the fiction's epochs; bills amend law documents whose provision ids are never
   reused, so history survives every amendment.
6. **Economy** — produces law, Speakers and deliberation; consumes attention and time held (conviction is time).
   Nothing costs money; the second is the spam filter. The demand was there first: the capital holders working out how
   labor and consumer standing are captured.
7. **Governance** — where it judges a person: a Speaker's hold (criterion: a public reason; appeal: a suit, a case kind
   not built → § 7j); the PM's veto (criterion: the PM took no position; appeal: the three-house override); eligibility
   in an election (criterion: membership in the house; appeal: the court's shipped case process). The Clerk attests
   and decides nothing (V.5).

## The drive

On a fresh test world: **P** the PM, **K** the Clerk of the Courts (seated by the PM), **W**, **A**, **B**, **C** — members with capital standing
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
14. **staged.** A, B and C `close`, W `keep`; conviction staged; the closing count carries and certifies itself at its
    window's end; the vote opens for 7 days; standing is now refused.
15. **instant · player.** A, B, C vote ranked ballots; one changes theirs.
16. **staged.** The window closes: the ranked count certifies itself and W is seated; `office` shows W; the office-changed
    event fires; each round's totals and the rankings (no names, no weights) are published; the election shows
    unattested. Staged twins: a tie runs off between the tied; a runoff nobody votes in reopens nominations.
17. **instant · player.** K attests; `election capital` shows it attested. W now holds the pen over the house's
    namespace and certifies the house's next count (step 9).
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
- A vacant Speaker seat is filled by its own house, with nobody running it — nominations open until the house's
  closing count certifies, then a 7-day weighted ranked-choice vote certifies itself; the ballots are secret — each round's totals
  and the rankings are published, without names or weights (G5); a tie runs off; the Clerk of the Courts attests it, and the seating never
  waits on that.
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
   | quorum | ⅓ of the house's total weight has taken a position, support or oppose (G6) |
   | conviction's build | 7 days to full (Standing Act S.4, already law) |
   | seeking a second | lapses after 14 days |
   | on the floor | lapses after 60 days without passing |
   | the PM's window | 7 days; silence enacts |
   | certification | the count certifies itself 3 days after the crossing, unless its Speaker certified it earlier or holds it |
   | closing nominations | counted as a bill (E1) |
   | the Speaker vote | open 7 days from nominations closing (E2) |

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

## Questions the planner raised (the owner, 2026-12-10: *"agree with all"*)

- **G5 — a weighted secret ballot:** each round's totals and the rankings are published, **without names or weights**
  (with public capital weights, a weighted ballot names its voter); the weighted count is not redone by members.
  Weight is measured at the close.
- **G6 — quorum:** the weight that has taken support or oppose; no abstain command.
- **G7 — after a crossing:** a crossed count certifies at the window's end only if it still carries then;
  certification is final; a bill is never certified "not carried" — it lapses; a third house certifying while the bill
  is with the PM changes nothing (the override follows a veto).
- **G8 — "took a position":** ever held one on that bill, on any version, including before becoming PM.
- **G9 — `bill amend`:** the same number, a new version; the old version leaves the floor; positions do not carry.
- **G10 · G11 · G14 — the words:** every reply, refusal and crawl line the transcript does not word, and the date words
  a deadline prints, drafted in one pass for the owner's read before the build.
- **G12 — notices:** the bill author's notices stay; no candidate notices (E5).
- **G13 — settings:** under `legislature.*`.
- **G15 — `standing`:** with the faucets off, *Play: the grant only · Make: none yet*.
- **G16 — the faucets off:** only the taps that mint consumer and labor standing; renown and authorship keep their other
  readers.
- **G17 — the law's text:** the build updates provisions' status notes only; rewriting a provision is a law
  conversation with the owner.
- **G18 — the nightly wipe:** bills, positions, ballots and elections are wiped with accounts and seats.
- **G19 — the seal disclosure:** goes with seals' encryption (non-goal).
- **G20 — the front page's Fund row:** the Capital House's total capital and its member count.
- **G22 — the grant:** given at first arrival wherever the start location is; it moves with a Compact-character
  change.
- **N1 — a crossing that does not hold:** void; the next crossing starts a new window.
- **N2 — three houses certified before a veto:** certification is final, so the veto is overridden at once.
- **N3 — an amended bill's old version** leaves the floor when the new version is seconded.
- **N4 — a party's chat** stays where it was made until the party disbands; `chat promote`'s subject is readable by
  the conversation's members; a bill author's owed notice is read when their character enters.
- **G1–G4 — subjects at paths:** decided as proposed (*Subjects at paths*, and the command sheet's subjects table).

## ⚠ The house's election — open, one at a time (2026-12-10)

The owner's ruling (*Surface decisions*) is all that is decided. To go through with the owner, in order:

- ~~**E1**~~ — how the house votes to close nominations: **decided** (the owner, 2026-12-10: *"a, same as a bill"*) —
  a standing position, support or oppose, weighted by the member's standing in that house and growing as it is held,
  counted by the same carry rule and quorum as a bill; when it carries, nominations close.
- ~~**E2**~~ — how the house votes to elect, **decided**:
  - ~~counting~~ — **decided** (the owner, 2026-12-10: *"a, ranked choice"*): weighted ranked choice — each member
    ranks the candidates, each ballot weighs the member's standing in this house, the lowest is dropped round by round
    until one holds a majority of the weight.
  - ~~its window~~ — **decided** (the owner, 2026-12-10: *"a, 7 days is fine"*): a fixed window that opens when
    nominations close, 7 days, a placeholder `config` setting like the floor's others.
  - ~~a quorum~~ — **decided** (the owner, 2026-12-10: *"b, whoever votes decides"*): none; the quorum was met when
    the house closed nominations, and whoever votes in the window decides.
  - ~~a tie~~ — **decided** (the owner, 2026-12-10: *"a, runoff"*): a fresh 7-day vote between only the tied
    candidates; if nobody votes at all, nominations reopen.
- ~~**E3**~~ — the Clerk's attestation: **decided** (the owner, 2026-12-10: *"a, leave it unattested"*) — after the
  count certifies itself and the winner is seated, the Clerk of the Courts attests with one act, on the election's
  record; the seating never waits on it. With the Clerk's seat empty the election stays **unattested** — the duty does
  not pass to the PM (constitution V.5: *"its absence never stops one"*).
- ~~**E4**~~ — which houses: **decided** (the owner, 2026-12-10: *"a, every house"*) — every vacant Speaker seat, by
  the same mechanism. At go-live the Consumer House (everyone holding the grant) can elect its Speaker too; the Labor
  House, with no standing, cannot close its nominations and its seat waits.
- ~~**E5**~~ — what others see: **decided** (the owner, 2026-12-10: *"office appointments of any kind should be global
  events on EventApi besides that I dont care who listens"*) — a Speaker seated fires the global office-changed event,
  as every office change does; this build adds no listener of its own (the crawl's existing one stays).
- ~~**E6**~~ — the trigger and the watch numbers: **decided** (the owner, 2026-12-10: *"a, drop both"*) — no trigger
  (nominations open on their own); the four numbers return to go-live § 14.4; the front page's *be part of the first
  Speaker vote* block returns to front-page-slate.
- ~~**E7**~~ — the commands: **decided** (the owner, 2026-12-10: *"a, close keep drop"*) — the command sheet's
  `election` rows; the transcript and drive steps 13–17 drafted from E1–E7, for the owner's read.

## The words (approved by the owner, 2026-12-10; help text drafted at build)

Every line the transcript did not word (the plan's appendix list). `‹…›` is a fact filled in. A time is the game
calendar's short form — **day, month, hour** (`17 Teliminus 20:00`), the year added only when it is not this year; a
date alone drops the hour (`filed 2 Teliminus`). The transcript's *Dec* stands for a game month.

### `bill`

| situation | words |
|---|---|
| docket: awaiting the PM | `  12  Consumer standing from tips — the Prime Minister has until 24 Teliminus 20:00` |
| docket: recently | `12 signed.` · `12 enacted by silence.` · `12 vetoed: "‹reason›".` · `12 overridden — enacted.` · `12 lapsed (60 days on the floor without passing).` |
| a held count | `Capital: held by its Speaker — "‹reason›"` |
| a house carried, waiting | `Capital House: carried — certifies itself 16 Teliminus 14:02 unless its Speaker acts` |
| a house certified | `Capital House: carried — certified 16 Teliminus 14:02` · `… — certified by its Speaker, 14 Teliminus 09:10` |
| the PM's window | `The Prime Minister: until 24 Teliminus 20:00; silence enacts.` · `Signed by the Prime Minister, 19 Teliminus.` · `Vetoed by the Prime Minister, 19 Teliminus: "‹reason›".` · `Enacted by silence, 24 Teliminus.` |
| versions | `On the floor: version 2 (filed 9 Teliminus). Earlier: version 1 (filed 2 Teliminus).` |
| no such bill | `There is no bill ‹n›.` |
| `draft`: name taken | `You already have a draft called ‹name›.` |
| `draft --amends`: no law | `There is no law called ‹law›.` |
| `file`: no draft | `You have no draft called ‹name›.` |
| `file`: not yours | `That draft is not yours to file.` |
| `file`: not fileable | `‹name› is not a bill draft.` |
| `second`: no standing | `A second needs some standing, of any kind.` |
| `second`: already on the floor | `Bill ‹n› is already on the floor.` |
| `second`: lapsed | `Bill ‹n› has lapsed.` |
| `support`: already | `You already support bill ‹n›.` |
| `oppose` | `You oppose bill ‹n›. Your opposition grows the longer you hold it.` · `You already oppose bill ‹n›.` |
| `drop` | `You no longer hold a position on bill ‹n›.` · `You hold no position on bill ‹n›.` |
| not on the floor | `Bill ‹n› is not on the floor.` |
| not a Compact character | `Only your Compact character takes part in the Compact.` |
| `amend` | `Drafted /home/‹you›/bills/‹name› from bill ‹n›. Write its changes, then `bill file ‹name›`.` · `Bill ‹n› is ‹enacted / lapsed›; it cannot be amended.` |
| `file` a new version | `Filed version ‹v› of bill ‹n›. Its text is frozen. It needs a second; version ‹v−1› stays on the floor until then.` |
| `sign` | `You sign bill ‹n›. It is enacted.` · `Only the Prime Minister signs a bill.` · `No bill awaits the Prime Minister.` · `The window to act on bill ‹n› closed ‹date›.` |
| `veto` | `You veto bill ‹n›. It stays on the floor; all three houses can override.` · `Only the Prime Minister vetoes a bill.` · `No bill awaits the Prime Minister.` · `The window to act on bill ‹n› closed ‹date›.` · `A veto needs a reason.` |
| usage | `Usage: bill ‹subcommand› ‹args›` — the view's own usage line |

### `chamber`

| situation | words |
|---|---|
| `chamber` | `The Capital House — Speaker: Wren · members 14 · quorum 1,000 of 3,000 · waiting certification: bill 12` (one line per house; `Speaker: vacant`) |
| a seated Speaker | `The Capital House — Speaker: Wren (since 17 Teliminus)` |
| no counts waiting | `  Waiting certification: none.` |
| a held count | `  Held: bill 12 — "‹reason›" (since 15 Teliminus)` |
| no such house | `There is no ‹word› house. The houses are capital, labor and consumer.` |
| `certify` | `You certify the Capital House's count on bill ‹n›: carried.` · `Only the house's Speaker certifies its count early.` · `The Capital House's count on bill ‹n› is not carried.` · `Already certified.` |
| `hold` | `You hold the Capital House's count on bill ‹n›: "‹reason›". It will not certify until you release it.` · `Only the house's Speaker holds its count.` · `The Capital House's count on bill ‹n› is not waiting certification.` · `Already held.` · `A hold needs a reason.` |
| `release` | `You release the Capital House's count on bill ‹n›.` · `Only the house's Speaker releases a hold.` · `Not held.` |

### `election`

| situation | words |
|---|---|
| a held seat | `Capital House — Wren, seated 17 Teliminus. Attested.` / `Unattested.` |
| vote open | `Capital House — vote open until 17 Teliminus 20:00: Wren, Ash.` |
| runoff | `Capital House — runoff until 24 Teliminus 20:00: Wren, Ash (tied).` |
| closing count | `Closing nominations: support 41% · keep 12% · quorum met · certifies itself 10 Teliminus 14:02` |
| reopened | `Nobody voted in the runoff. Nominations are open again.` |
| attested | `Attested by ‹Clerk›, 18 Teliminus.` |
| no such house | as `chamber` |
| `stand` | `You already stand.` · `Nominations are closed.` · `The seat is held.` · `Standing needs a statement.` |
| `withdraw` | `You no longer stand for Speaker of the ‹house›.` · `You are not standing.` · `Nominations are closed.` |
| `close` | `You already support closing nominations.` · `Nominations are closed.` · `The seat is held.` |
| `keep` | `You support keeping nominations open. Your support grows the longer you hold it.` · `You already support keeping them open.` · (the same refusals) |
| `drop` | `You no longer hold a position on closing nominations.` · `You hold no position on closing nominations.` |
| `vote` | `‹name› is not standing.` · `You ranked ‹name› twice.` · `The vote is not open.` · (not a Compact character, as `bill`) |
| `attest` | `Only the Clerk of the Courts attests an election.` · `There is no certified election to attest.` · `Already attested.` |

### `subject`, `forum`, `chat`

| situation | words |
|---|---|
| `make` outside your home | `Made ‹path› — public, like everything outside a home; `title readers ‹path› private` closes it.` (a private branch: `— private, like the branch it is in`) |
| `make` refusals | `You do not hold the pen at ‹path›.` · `There is already a subject at ‹path›.` · `‹word› is a reserved word.` |
| `children` | `Anyone who can read ‹path› may open subjects under it.` · `Only you may open subjects under ‹path›.` · `Only the holder of ‹path› sets that.` · `Say anyone or holder.` |
| `close` | `Closed ‹path›. It continues at ‹pointer›.` · `Closed ‹path›.` · `Only the holder of ‹path› closes it.` · `‹path› is already closed.` |
| naming | `‹word› names more than one subject: ‹path›, ‹path›. Give the path.` · `No subject you can read is called ‹word›.` |
| posting to a closed subject | `‹path› is closed. It continues at ‹pointer›.` (or `‹path› is closed.`) |
| `forum on` / `chat on` | `You do not hold the pen at ‹path›.` |
| `forum promote` | `Promoted the thread to ‹path›.` · `Only the holder of ‹path› opens subjects under it.` · `There is already a subject at ‹path›.` |
| `chat promote` | `Made ‹path› with its chat on. It is private, like your home; the conversation's members can read it.` |

### Elsewhere

| where | words |
|---|---|
| `standing` | `Play: the grant only` · `Make: none yet` |
| crawl: Speaker certifies | `The Capital House's Speaker certified its count on bill 12: carried.` |
| crawl: enacted | `Bill 12 is law — signed by the Prime Minister.` · `… — enacted by silence.` · `… — the houses overrode the veto.` |
| crawl: vetoed | `The Prime Minister vetoed bill 12.` |
| crawl: Speaker seated | `The Capital House elected Wren as its Speaker.` (a new row beside *appointed* and *vacant*) |
| notices to the author | `Your bill ‹n› was seconded by ‹name›.` · `The ‹house› carried your bill ‹n›.` · `Your bill ‹n› is law.` · `The Prime Minister vetoed your bill ‹n›: "‹reason›".` · `Your bill ‹n› lapsed.` |
| front page, Fund row | `The Capital House — ‹capital› capital · ‹members› members` |

Help text: written from the command sheet's *what it does* column, in the same voice — drafted at build, not here.

## Cross-references

- [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) §§ 4, 7a, 7b, 7q
- [go-live-slate](../slates/platform/go-live-slate.md) § 14; [voting-slate](../slates/society/voting-slate.md) §§ 1, 2
- [front-page-slate](../slates/client/front-page-slate.md) (the Speaker-vote block)
- influence.md (conviction), votes.md, governance.md, forums.md, access.md, court.md
- The law pack, MR !789; the capital faucet's requirements (build 0b), the shared seam: capital read only through
  the influence read, account-level, answered for the Compact character
