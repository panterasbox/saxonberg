# Authoring walkthroughs — a pack, an expansion, a patch, an engine change, and a cheat, end to end

> **Status: WORKING PAPER, 2026-12-30.** Asked for by the owner: *"reason through a few actual use cases … from beginning to
> end. what commands we hit, what function calls we make. what needs to be locked down if anything … wide angle here let's
> not miss anything."* **Ships** was checked against the tree that day; **gap** means nothing does it. Every proposal is
> unruled. The rules being tested are [content-authority-slate](./content-authority-slate.md),
> [publication-slate](./publication-slate.md) § 7 and [resilience-slate](../tech-debt/resilience-slate.md).

## A. A new pack: Hartwell, a village of swordsmiths

The shops have been importing swords *from Hartwell*, a name with nothing behind it. Somebody decides to build it.

| # | what they do | today | what checks it | gap |
|---|---|---|---|---|
| 1 | see that 200 swords were shipped in | the Gazette and `job board` print wants | — | **nothing shows authors what is imported** |
| 2 | step into their sandbox | `go wardrobe`; the body is parked and forked (`SandboxApi`) | circle scope on every write | — |
| 3 | start the pack | — | — | **no `pack new`**; `pack` is installer-only |
| 4 | write rooms, people, swords | `edit`, `cp`, `mkdir`, `cms`, `studio` → `TemplateApi.saveTemplate` | `canAtPath('write-template')` (home is theirs) · folder and parent rules · `recordAuthoring` | rows name each other by absolute path, so nothing can move |
| 5 | write the smith's temper | — | code needs `isWizard`, even in the sandbox | **the box** |
| 6 | try it | `clone`, `force`, `errors` | the circle discards the rest | errors expire in a week; a dangling name is not on any list |
| 7 | show two friends | a shared circle, `/studio/<group>` | group title | — |
| 8 | ask for a valley with iron in it | `title buy` sells lots that exist; `bill draft` · `file` reaches the floor | Title Act: title enters only by a pack's claim, under an act of admission | **no way to ask an office**; no term for what is in the ground |
| 9 | publish | `title publish` flips a parcel visible | the holder | **moving a pack out of a sandbox is undesigned**; sockets; a new pack needs a reboot |
| 10 | the first visitor | the play is noted; the draw at the week's close (Saturday) pays Make (Standing Act A.2, 10 per account-bucket, split by what was touched; own play earns nothing) | `sharesOf(path)` | `affect()`; the four tellings of a fault |
| 11 | the shops stop importing | — | — | **nothing makes a shop prefer a local maker** (markets-slate's bids) |

### The same walk under the rules made since (2026-12-31)

| # | what they do | what happens now | who says yes |
|---|---|---|---|
| 1 | write a room at home, no git | it works in their sandbox, and the page says it is kept nowhere else | nobody |
| 2 | link GitLab, make a repo | the home is a clone of it; the game's account is let into that one repo | they do |
| 3 | write the village with their Claude | its token reads, and writes where they allow; what strangers wrote comes marked as theirs | they do |
| 4 | script the smith | a class of ours extended, in the box; under any license, readable by all | nobody |
| 5 | ask for a valley with iron | the inbox of whoever grants ground, with what is in the ground as a term | Minister of Trade |
| 6 | want a road from the city, and water | two requests, to whoever holds each. The village installs without them; the road does not open yet | each holder |
| 7 | publish | names a commit. They say the work is theirs and what they borrowed. The top of the page says what it adds to the world | **the ground's holder, and for the alpha the owner** |
| 8 | it goes live | one parcel stands up; the game does not stop. The game keeps its own copy of that version | — |
| 9 | the smith is paid | from the village's own purse, which starts with what was put in by hand | the owner |
| 10 | a stranger fixes a typo | a suggestion from their home; credited to them | the holder |
| 11 | visitors come | Play to them, by what they gave up to be there; Make to the village, split by its committee | the committee |
| 12 | they change a line next week | as 7 | ⚠ **see below** |

⚠ **What the walk turned up.** Row 12. *Everything passes in front of the owner* and *on your own land, you decide* cannot both
hold for every comma. *Proposed:* the summary at the top decides. A change whose summary is **empty** (words, looks, how
somebody behaves) is the holder's alone. One that adds goods, money, a way in, a key, or code goes to a review jury
([content-authority-slate](./content-authority-slate.md) § *Review juries*), and so does the **first** publish of a place. While there
are too few people for a jury, the owner sits on every one.

## B. A big update: *The Feud*, six months later, by the author and a co-writer

| # | what they do | today | gap |
|---|---|---|---|
| 1 | branch the pack into the sandbox | `cp` copies rows one at a time | the branch |
| 2 | work for two months while players use the old one | — | fixes to the live pack must be brought in |
| 3 | rewrite the smith | — | ⚠⚠ **what he remembers is keyed by his path** (belief, snapshots). Installed at a second root, he has met nobody |
| 4 | swap it in | — | people standing in rooms that are going away; talks half finished; swords people own; who may enter while it changes |
| 5 | it is worse, go back | `git revert` for source; nothing for rows | undo restores the rows, and must not erase what players did in between |
| 6 | get paid | shares are **surviving lines, unweighted** | a co-writer who rewrites the file takes the first author's share |

⭐ **Finding: a thing's identity cannot be its address.** Relative roots (publication-slate § 7) let two copies run, and today
every memory, regard, title and saved room is keyed by the full path. Identity should be *the pack, then the path inside it*,
so version two of the smith is still the smith. In a sandbox the circle already keeps the copies apart.

## C. A small patch: a stranger finds a typo in Dave's Bar

| # | what they do | today | gap |
|---|---|---|---|
| 1 | try to fix it | `edit` refuses: not their title | **no way to suggest a change** from the game (a linked GitLab account is the holder's to require) |
| 2 | the holder takes it | — | one key, from the inbox |
| 3 | credit | `recordAuthoring` reads who is acting | ⚠ **the holder who accepts would be recorded as the author** |
| 4 | the bug is a money hole and the holder is asleep | `title offline` is the holder's | **nobody else may close a place in an emergency**, on the record, for a jury to look at after |

⭐ This is the most common contribution there is, the first one most people ever make, and the worst served.

### ⭐⭐ Suggesting a change **[PROPOSED 2026-12-31; closes gap 1]**

**The act is the same one.** You edit what you are looking at. If you hold it, it saves. If you do not, the same save becomes
a **suggestion**, and it says so before you press it: *This is Dave's. Send it to them?* Nobody learns a second way to write,
and nobody is told *permission denied*.

| who | what happens |
|---|---|
| **you** | write what you changed and one line of why. It is kept in your home; you can change it or take it back until it is answered |
| **the holder** | finds it in the inbox: who, why, the words that change side by side, and what it would add to the world (goods, money, a door, a key). One key to **take** it, or **take it with changes**, **no** with a reason, or **later** |
| **you** | are told which. If it is taken, it is live when they say, like any change of theirs |

- **Credit.** You wrote it, they let it in, and the record says both. ⛔ Today it would say they wrote it: `recordAuthoring`
  names whoever is acting, so taking a suggestion has to carry its author. Taken *with changes*, both wrote it.
- **What was looked at is what goes in.** A yes names one exact version. Change it after they looked and the yes is void.
- **It went stale.** They changed the same words since. It is shown against what is there now, and never forced.
- **It happens in your home, like everything you write [the owner, 2026-12-31: *"I just hesitate to make anything happen
  outside of a homedir"*].** A suggestion is a file in your home that points at what it would change. The holder's inbox
  points at your file; nothing of yours is written on their ground until they take it. When they do, it goes into their
  place and their repo, and is theirs to keep. If your home is gone before that, so is the suggestion.
- **Who may send one.** Anybody with a home, and everybody has one, with git or without. A holder may ask for a linked
  account, or close the door, for their own place. A few may wait on one holder at a time from one person, more once some have
  been taken.
- **Code** is suggested the same way, and shows that it is code.
- **Two holders, two yeses**: a change that touches the lounge and the bar is split in two, and each half may go in alone or is
  marked *both or neither* by its author.
- **By git** it is a merge request on the pack's repo, and the two are one thing seen twice: a suggestion made in the game opens
  one if the pack has a repo, and one opened there shows in the holder's inbox.
- **Pay** comes from the place's committee, like everything else earned there. A suggestion turned down earns nothing, and is no
  mark against you.
- **Never answered** is a sign of a place left alone, and is one of the things the court looks at (F).

⚠ **The trap** is a hundred good typos and then one that is not. So what a change does to money, goods, doors, keys and other
people's things is at the top, every time, whoever sent it, and is never folded away because they have been right before.

### Closing a place in an emergency **[DECIDED — the owner, 2026-12-31: "yeah that fits"]**

The holder is asleep and the place is paying out money. The house is asked first, as always (moderation-slate § The house
first). If nobody answers and it cannot wait, a constable may close it on the spot, with the reason in writing. The holder is
told at once. It opens again by itself after a day unless a court says otherwise, or sooner if the holder has mended it.
Closing is all a constable may do: they may not edit it.

## D. An engine change: allergies

Merge request → a wizard's review → tests → `live` → a new fact for everybody's scripts. It works today, without the `live`
branch. ⚠ **Nobody is paid for it.** The developer's draw (A.3) pays only code that is bound to a clause of law. New commands,
new facts, doors, tools and reviews earn nothing but a merit award (B.3), at the Prime Minister's choice, under one ceiling
of 2,000.

## E. A cheat: the purse every five minutes

| # | | today | gap |
|---|---|---|---|
| 1 | a brain drops a purse; everybody returns it; everybody earns a trope, and Play | repeats pay less; the weekly cap | — |
| 2 | somebody notices | — | **nothing shows standing by the place it came from** |
| 3 | they report it | `conduct report` is about a person | **a pack or a place cannot be reported** |
| 4 | a jury hears it | the court takes moderation cases | a case about a version |
| 5 | the version is struck and the standing taken back | `standing reverse`, one line at a time | striking; reversing everything one cause paid |

## F. An author walks away

Hartwell's author stops coming. Players live there. Today title does not lapse and maintainers are whoever the pack names.
**Gap:** who may adopt it, after how long, by whose word; and that its license lets anybody carry it on.

### ⭐⭐ Receivership **[the need is the owner's, 2026-12-30; the means PROPOSED]**

*"we're gonna want some kind of accountability mechanism where unattended content can go into some kind of receivership …
hopefully we have the instrumentation in our Labor standing that we can already measure that sort of thing."*

**The Estate Act already handles an absent person**: active, dormant, escheated, and then title passes to a named
beneficiary, else to the holder of the parent parcel, else to the treasury. So the bar would pass to the lounge committee.
**It says nothing of somebody who is here and has stopped looking after a place**, nor of a committee.

- **Nothing goes in without the holder while they keep it.** Receivership is the only way past them.
- **It takes all three:** people are using the place · something is broken or waiting · nobody has answered. A quiet place
  nobody visits hurts nobody and is left alone.
- **Notice first**, then the receiver. (The Estate Act gives none.)
- ⭐ **The court decides [the owner: "let the court decide"]**: whether a place is neglected, and who looks after it. Somebody
  files the case and may name a receiver; the holder is told and may answer; a jury rules.
- **The receiver** may fix, answer suggestions and keep the doors open. They may not change what the place is, sell it or
  keep it.
- **The holder comes back and has it back**, with everything done since on the record. They go on earning as its author; the
  maintainer's cut goes to the receiver meanwhile.
- **It ends** when the holder returns, or when the Estate Act passes title.

| what must be measured | |
|---|---|
| who is using it | ships: `labor_events` |
| who last worked on it | ships: `authoring_events` |
| when the holder was last here | ships: the Estate Act's absence |
| what is broken | ⚠ needs the standing list of faults |
| what is waiting, and since when | ⚠ needs suggestions |

## Through the lenses

1. **Pedagogy.** The path teaches the engine in order: use a thing, fix a thing, build a thing, change what can be built. C is
   the first rung, and it is missing. A refused `edit` is the moment somebody could have learned.
2. **Expression.** The box, `affect()` and relative packs are this lens. ⚠ A pack that cannot be moved cannot be riffed on.
3. **Immersion and participation.** An import with a name is a hole in the world shaped like a village. ⭐ *Can the polity do
   something we did not want?* Yes, at A8 and E5, if the floor can grant ground and a jury can strike a version.
4. **Values.** ⚠ Make is paid by how many people touched a thing, which is *"standing that accrues from throughput"*, this
   lens's own named failure. **The lounge is touched by everybody who logs in.** A strange little religion nobody finds
   earns nothing, and the owner wants a world full of those.
5. **Continuity.** One set of doors at every epoch. Identity by pack and path is this lens too: the smith survives his update.
6. **Economy.** Demand first: the want ad comes before the village. Import money can pay for the grant.
7. **Governance.** Every *no* needs a reason and an appeal: a refused grant, a struck version, a closed place, a suggestion
   nobody answers.

## Roles, and who pays them

| who | does | paid |
|---|---|---|
| author | builds | Make, by use |
| patcher | fixes somebody else's | ⚠ no |
| maintainer | keeps it running, answers suggestions | ⚠ no |
| engine developer | adds what everybody uses | ⚠ only for law-bound code |
| reviewer | reads code before it lands | ⚠ no |
| Minister of Trade | grants what is in the ground | an office |
| juror | hears cases | ⚠ no |

⭐ **Finding: the law pays people for building new things and nobody for keeping them.** Make is a third of the legislature,
so whoever is paid is who governs.

### ⭐⭐ Who gets paid **[the owner, 2026-12-30: "all of them, maintainers and reviewers especially"; the means PROPOSED except where marked]**

**A share of the use**, as authors are paid now. It is the same pot, so no standing is printed, and it pays only when people
come.
- **Patchers:** shares are already the surviving lines. They need only be credited rightly.
- **Maintainers:** a cut of what the pack earns, for the weeks they kept up. Suggestions left unanswered and broken things
  left broken, no cut. ⚠ *Kept up* judges a person, so it needs a stated number and an appeal (lens 7).
- **Engine developers:** a cut when content uses what they added.
- ⭐ **The maintainer's cut comes out of the same pot as the author's [DECIDED — the owner: "yeah that's right"].** An author
  who builds something great and leaves slowly earns less than whoever stayed to look after it. An author who stays earns
  both.

**Promised, and paid once it stands**, as moderation is (Standing Act B.1: pledged, minted when final, capped by the week).
- **Reviewers:** promised at the approval, paid when the version has been live a while and was not struck; by the size of what
  was read, not by the place's success ([content-authority-slate](./content-authority-slate.md) § *Review juries*).
- **Jurors:** for hearing the case, the same whichever way they vote.

**Traffic.** Each further visitor in a week counts a little less than the one before, so ten people who find a small
religion may be worth the next hundred through the lounge. ⚠ The founder wrote the busiest rooms and would earn less by it.

Every number here belongs in the Standing Act, and is the floor's to change.

### What the court is being asked to do

It hears moderation cases today. This conversation sends it four more:

| the case | what it can order |
|---|---|
| a place is neglected | a receiver |
| a version cheats | struck; the version before it comes back, and what it paid is reversed |
| a place was closed in an emergency | it stays closed, or opens |
| a grant or a shared change was refused | asked again, or not |

They have one shape: a complaint about **a place or a version** instead of a person, an answer, and a jury choosing from a
short list of orders. So it is one new kind of case, not four.

**While the community is small, the owner judges most of these [the owner: "yeah that's fine"].** The jury pool is only the
founder in code today, so nothing changes until it grows. A drawn juror does not sit on a case about
their own place; the higher court may, and says so on the record
([content-authority-slate](./content-authority-slate.md) § *Holding an office and holding land*).

## The gaps, in the order they block somebody

1. Suggest a change, take it, and credit the right person (C) — *designed, 2026-12-31*
2. Identity by pack and path (B)
3. Relative references, `pack new`, moving a pack out of a sandbox, no reboot (A)
4. Asking an office for land, with what is in the ground as a term (A)
5. The box and `affect()` (A)
6. Pay for keeping: patches, reviews, upkeep, engine work (D)
7. ~~Closing a place in an emergency~~ *(designed, C)*; reporting a place; striking a version (C, E)
8. Showing authors what is imported; shops that prefer local (A)
9. Adopting what was abandoned (F)
