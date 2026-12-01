# Hiring — requirements

**Kind:** feature
**Leads from:** kernel (first consumers: the Constabulary's constable seat and Bobalu Smallberries Productions' show
moderators — go-live list row 5; the same build proves an in-fiction shop on the same path)
**Scope estimate:** about five waves · 16 blocking-drive steps · the platform pack plus the realm's content · one shared
mechanism changes (`job apply`), so the plan owes a census of every house and wire drive that hires today.

Hiring is how a person comes to work for an employer, **any employer, in the fiction or out of it**: a moderator, a
constable, a street sweeper, a hand at a shop. Today `job apply` hires on the spot against a closed list of criteria
(completed gigs, a skill band), and nobody reviews anybody. That is not how a person hires: the owner, 2026-11-30 —
*"if I'm hiring for any position in my staff, moderator or streetsweeper, you bet your ass I'm talking to them first and
judging their temperament … if that runs risk of nepotism so be it."* This build lets every person-run employer read
an application, talk to the applicant, and appoint or decline — and lets a person apply to several openings with one
application. The first openings are the moderators the go-live list needs
([go-live-slate](../slates/platform/go-live-slate.md) row 5; [moderation-slate](../slates/society/moderation-slate.md)
§§ 25b–25d, reconciled below).

## What already exists

- **Verbs:** `job apply [for <position>] [at <organization>]` hires on the spot; `job quit`; `house appoint <person> to
  <position> at <organization>` (the appointing authority fills a seat, from anywhere); `house dismiss`; `house
  roster`; `clock on` / `clock off` (wages per hour clocked on); `treasury appropriate <amount> to <target>` (the
  Minister of Finance); `press` (an office's public releases and their archive).
- **Employment** ([employment.md](../subsystems/employment.md)): an opening is a seat's headcount minus its holders,
  derived, and advertised on the help-wanted card a `look` prints where the house is. A seat may require completed gigs
  or a skill band, nothing else. An appointing authority is a typed principal (a proprietor, an office, a seat, a
  committee, the owners).
- **Moderation** ([moderation.md](../subsystems/moderation.md), MR !755): the Constabulary (`/compact/constabulary`),
  its caretaker High Constable (the founder, ex officio) and its `constable` seat, filled by `house appoint` — with no
  headcount, so no opening is advertised.
- **Messages that wait:** the aether's *while you were away* hold, and the notices printed at sign-in (the moderation
  build's precedent).
- **Not shipped and not needed here:** a guild (guild-slate), the `moderation` Discipline and the ladder (§ 25e), the
  Post's moderators (journalism-slate), the § 25h rooms, team tip pools (tipping-slate), a statute engine
  (legal-code-slate).
- **In flight:** none of build/the-exchange, build/agent-rows or build/sleep touches applications. agent-rows moves
  seat `duties` and `kit` onto Business rows; new seat rows follow its shape.
- **Slates:** front-page-slate § 6 designs "appointment-mode openings" for the Make hiring block — this build is that
  mechanism. Its older idea that a profile *is* the application (front-page-slate:120–124) is superseded by
  moderation-slate § 25c's form.

Therefore what is genuinely new here is **the application**: a reviewed opening, one application to several openings
with the questions each opening asks, the employer's review list, appoint or decline, and both sides told — plus the
rows for the first moderator openings and the show's company.

## Goals

- Any person-run employer reviews before hiring: a person applies, the employer reads the answers, talks to them if
  they like, and appoints or declines.
- A person applies to several openings — across employers — with one application, answering each question once.
- Every application ends visibly: appointed, declined (with the employer's note if they wrote one), or withdrawn; the
  applicant is told, at once or at their next sign-in.
- An employer is told when an application arrives, at once or at their next sign-in, and can list what waits.
- Moderators can apply on day one: the Constabulary's constable seat and the show's moderator seats are open, with
  the § 25c questions.
- Bobalu Smallberries Productions exists, pays its show moderators about 1z an hour clocked on, and is funded by a
  500z founding appropriation published with its conflict declared.

## Non-goals

- **NPC-run employers judging applicants** → moderation-slate § 25 gap line *"an NPC employer reviews by its own
  temperament"* (behavior.md's decision beat is the likely home). NPC-run houses keep today's instant hire.
- **The moderators' guild and the badge** → guild-slate. Nobody is ever enrolled in a guild by being hired; a seat may
  later *require* guild membership through `requires`.
- **The ladder** (bands in a `moderation` Discipline, seat ceilings, the placement exam) → moderation-slate §§ 25e–25f,
  its own build with the assessment evidence kind.
- **The Post's moderator seats** → journalism-slate (the Post is unbuilt).
- **The § 25h rooms** (green room, watch-house, guild hall, newsroom) → saxonberg-city / eternal-city place builds.
- **The show's team tip pool** → tipping-slate (pools, the hours split, tipping the stream you watch).
- **The founding law as a statute** → legal-code-slate; here it is a published release.
- **An appeal of a decline** → nowhere, deliberately: a decline is not a sanction and you may apply again (light on
  process — the staff invent appeals if they want them).

## Placement

Kernel: hiring is employment's, and employment is the platform's — a second employer needs **zero code**, only a seat
row that says it is reviewed and the questions it asks. Content: the constable seat's opening and questions in the
platform pack (it owns `/compact`); Bobalu Smallberries Productions in the realm's own content (it is the founder's
business, not the Compact's).

## Collisions

- **`job apply`'s promise.** Its help says *"nobody sizes you up … a house that could pick you out of a crowd could
  also pass you over"* — no longer true for a person-run house. Rewritten.
- **Every person-run house that hires through `job apply` today** starts reviewing — including houses wire drives use
  (ten drives call `job apply`). The plan censuses which of them are person-run; a house that should keep instant hire
  says so on its row (below).
- **`house appoint`** is unchanged, and also closes a pending application for that seat as appointed.
- **The Constabulary's constable seat** gains an opening and questions.
- **The help-wanted card** (`look`) now says when an opening is reviewed.
- **Sign-in** gains up to two notices (applications waiting; an application decided).

## The surface

### The command sheet

| command | who | what |
|---|---|---|
| `job openings` | anyone | the openings you can apply to from here: those advertised where you stand, plus every out-of-fiction employer's (they have no place to walk to). Each line: position, employer, *reviewed* or *hires on the spot*. |
| `job apply for <position> at <organization>[, <position> at <organization>…]` | anyone | one application to one or more openings. Shipped forms stay (`job apply`, `job apply for <position>`). A reviewed opening's questions are asked in turn — each question once, however many openings ask it. An instant-hire opening in the same list hires as today. |
| `job application` | the applicant | your applications: each opening and its state (*waiting*, *appointed*, *declined* + the note, *withdrawn*). |
| `job withdraw [<position> at <organization>]` | the applicant | withdraw from one opening, or (bare) from everything still waiting. |
| `house applications [at <organization>]` | the appointing authority | what waits for the employers you appoint for: number, applicant, position, when. |
| `house application <#>` | the appointing authority | one application: the applicant, the openings at **your** employers (never their other ones), and the answers. |
| `house appoint <person> to <position> at <organization>` | the appointing authority | as shipped; if they applied for that seat, the application closes *appointed*. |
| `house decline <#> [--note <text>]` | the appointing authority | decline the application's openings at your employers; the applicant reads the note if you wrote one. |

Words checked: `openings`, `application`, `applications`, `withdraw`, `decline` are not flat verbs (no new flat verb;
no new subcommand-word pair). Every row is `verb subcommand target`; every fork is an option.

### The transcript

Iffy applies to two moderator openings in one go:

```
> job openings
Openings you can apply to from here:
  constable — the Constabulary (reviewed by the High Constable)
  show moderator — Bobalu Smallberries Productions (reviewed by the owner)
> job apply for constable at /compact/constabulary, show-moderator at /bobalu-smallberries-productions
Applying for: constable (the Constabulary), show moderator (Bobalu Smallberries Productions).
Moderators keep conversations usable; they report, they don't punish — a constable acts on reports.
Have you moderated anywhere before? Where, and for how long — "never" is fine.
> a Discord server, two years
Why do you want to?
> …
Two people are arguing in a public channel and it is turning personal. What do you do first?
> …
Anything else we should know?
> no
Are you 18 or over? (yes/no)
> yes
Off-platform handles (Twitch, Discord, YouTube) — optional. Press enter to skip.
>
Applied for 2 openings. You'll hear back here — `job application` shows where it stands.
```

The founder, online when it lands, and at the next sign-in:

```
Iffy applied for constable at the Constabulary. (`house application 3`)
...
2 applications are waiting for you. (`house applications`)
```

The founder reads and decides:

```
> house applications
  3  Iffy        constable (the Constabulary), show moderator (Bobalu Smallberries Productions)   4 minutes ago
> house application 3
Application 3 — Iffy, 4 minutes ago
For: constable at the Constabulary · show moderator at Bobalu Smallberries Productions
  Have you moderated anywhere before?  a Discord server, two years
  …
> house appoint iffy to constable at /compact/constabulary
Iffy is now constable at the Constabulary. Their application for it is closed.
> house decline 3 --note "We're full on show mods for now — try again after launch."
Declined Iffy for show moderator at Bobalu Smallberries Productions.
```

Iffy:

```
You've been appointed constable at the Constabulary.
Your application for show moderator at Bobalu Smallberries Productions was declined: "We're full on show mods for now — try again after launch."
> job application
  constable — the Constabulary: appointed
  show moderator — Bobalu Smallberries Productions: declined ("We're full on show mods…")
```

The refusals:

```
> job apply for constable at /compact/constabulary          (already applied, still waiting)
You've already applied for constable at the Constabulary — `job application` shows it.
> job apply for janitor at /compact/constabulary
The Constabulary has no janitor opening.
> house decline 3                                           (by someone who appoints for neither employer)
You don't appoint for any opening on application 3.
> house applications                                        (nothing waiting)
No applications are waiting for you.
```

An NPC-run house is unchanged: `job apply` at the bar hires on the spot, exactly as today.

### What others see

Nothing new in rooms or channels. The help-wanted card says *applications reviewed by <who>* on a reviewed opening.
Applications are private: only the applicant and the appointing authority of each opening ever read one.

### Names

*application*, *opening*, *reviewed* / *hires on the spot*, *appointed* · *declined* · *withdrawn* · *waiting*; the
employer **Bobalu Smallberries Productions** (the owner's name); the seat **show moderator**.

### Defaults and settings

- **A seat with a person as appointing authority is reviewed by default.** A row may say it hires on the spot instead
  (an option on the seat, never imposed). **A seat whose authority is an NPC proprietor hires on the spot** (today's
  behavior, unchanged).
- A seat's `requires` (gigs, a band) still decides who **may apply**; it no longer guarantees the job at a reviewed seat.
- An application waits until decided or withdrawn; it does not expire.
- The constable seat: headcount 5. Show moderator: headcount 3, 1z per hour clocked on.

### Costs and who may

Applying is free. Only the appointing authority of an opening reads or decides it (whoever holds the office, the
proprietor, the committee — the staff follows the seat). A person may hold any number of applications.

### What happens on its own

Nothing decides on its own. The two notices (an application arrived; an application was decided) are delivered at
once when the person is online, else at their next sign-in, once.

### The author's surface

On a seat row: whether it is **reviewed** (the default for a person-run house) or **hires on the spot**, and its
**application questions** — each a prompt, with whether it is optional and whether it is yes/no. Questions shared
across openings are matched by their key, so authors reuse the moderator form by naming it.

### The screen

None new; the line menu and cards are unchanged. (Applying in the browser is the same command prompts.)

## Surface decisions

- **Every person-run employer reviews** (the owner, 2026-11-30). Moderation is not special; trust is at stake in every
  job. Lens 2 decides the shape: one mechanism, every seat, a row option.
- **No auto-joining** (the owner: *"people join guilds themselves its a choice"*). Hiring never enrolls anyone in a
  guild; the guild is out of this build.
- **One application, several openings** (the owner: *"as long as they can apply to more than one in a single
  application"*). Each employer decides only its own openings and sees only them.
- **§ 25c's form, reconciled.** Its "which would you like to do?" checklist becomes the list of openings in `job
  apply`; questions 2–7 are the moderator seats' questions. *Moderate the show's chat* is the show moderator seat;
  *the Post* and *the floor* open when those bodies exist.
- **The founding appropriation** is a real `treasury appropriate` of 500z from the treasury to Bobalu Smallberries
  Productions, paired with a press release from the Office of the Prime Minister stating the law — *500 zorkmids from
  the treasury to Bobalu Smallberries Productions, founding capital for the show's moderation; enacted by the founder,
  who owns the recipient; open to the first legislature's review* (moderation-slate § 25d). The release is the public
  record until legal-code ships.
- **Show moderators clock on from anywhere** — the company has no place yet (the studio is a § 25h room).
- **Decline notes are optional**; the applicant is always told the outcome.

## Lens pass

1. **Pedagogy** — applying, interviewing and choosing is a real labor-market skill on both sides; a player learns to
   write an application and to read one. *Grain.*
2. **Expression** — the ordinary case is a row (reviewed or not, the questions); a new employer is content only.
   *Invariant:* every employer on one mechanism.
3a. **Immersion** — the help-wanted card and `job openings` speak in the fiction's terms for an in-fiction house;
   out-of-fiction employers simply have no place. Nothing betrays the fiction.
3b. **Participation** — players become employers who hire people, not a menu that hires for them; the polity can staff
   its own bodies.
4. **Values** — the owner accepts nepotism as the price of judgment; a visible outcome (never a silent pass-over) is
   kept. *Title-level:* each employer's own standards.
5. **Continuity** — a paper application at a counter and a phone form answer the same commands.
6. **Economy** — produces staffed seats; costs the employer's time; nobody is paid to apply; the show's wages come from
   a declared appropriation, never the stream's real money.
7. **Governance** — a decline judges a person: **criterion** the employer's judgment (a note when they give one);
   **appeal** none at launch, re-applying is open; **tier** C, each employer's own. ⚠ Gap: a body that fills a state
   seat (the Constabulary) may later want a written standard — the staff's to write.

## The drive

People: the founder (caretaker High Constable, owner of Bobalu Smallberries Productions, Minister of Finance as
founder), **Iffy** and **Bea** (players), a **shopkeeper** player who owns a staged in-fiction shop, and the bar
(NPC-run).

### Blocking drive

1. *instant · player* — Iffy, anywhere: `job openings` lists constable (the Constabulary) and show moderator (Bobalu
   Smallberries Productions), both *reviewed*.
2. *instant · player* — Iffy applies to both in one command and answers the form; each question asked once; told
   *Applied for 2 openings*.
3. *instant · player* — The founder, online, is told at once that Iffy applied. `house applications` lists it.
4. *instant · player* — `house application <#>` shows Iffy's answers and both openings (the founder appoints for both).
5. *instant · player* — Bea applies for constable only, then `job withdraw`s: her application shows *withdrawn*; it
   leaves the founder's list.
6. *instant · player* — Iffy tries to apply for constable again while waiting: refused, pointing at `job application`.
7. *instant · player* — The founder `house appoint`s Iffy to constable: Iffy is told at once; `house roster` shows
   them; the application's constable line reads *appointed*. Iffy can `mod mute` (the seat's grant works).
8. *instant · player* — The founder `house decline`s the rest with a note; Iffy (logged out first) sees the decline and
   the note at sign-in, once.
9. *instant · staged* — The shopkeeper owns a staged in-fiction shop with a reviewed seat; Bea applies at the shop;
   `job application` shows only that shop's opening. The shopkeeper cannot read or decide the Constabulary's
   application 2, and the founder cannot read Bea's shop application (each employer sees only its own).
10. *instant · player* — At the bar (NPC-run), `job apply` hires on the spot, as today.
11. *instant · player* — The shopkeeper declines Bea with no note: Bea is told it was declined, no note.
12. *instant · player* — The founder `treasury appropriate`s 500z to Bobalu Smallberries Productions; its account
    shows 500z; the Office's press archive holds the founding release with the conflict declared.
13. *instant · player* — The founder appoints Bea as show moderator; Bea `clock on`s from the lounge; *short* jump of
    two hours; `clock off` pays about 2z from the company's account.
14. *instant · player* — `help job` and `job apply`'s help no longer promise instant hire; they say a person-run house
    reviews.
15. *instant · player* — The help-wanted card at the staged shop reads *applications reviewed by <shopkeeper>*.
16. *staged* — **Restart the world.** A waiting application, its answers, the decided ones and their notes, the
    appointments and the waiting sign-in notices all read back as they were.

(Steps 13's jump is *short*: two hours of the game clock.)

### Soak drive

None — nothing here runs on a long clock.

## Acceptance criteria

- A person applies to two openings at two employers with one command and answers each question once.
- Each employer sees and decides only its own openings on an application; nobody else can read it.
- Every application ends visibly for the applicant — appointed, declined with the employer's note if written, or
  withdrawn — at once or at their next sign-in.
- An employer learns an application arrived, at once or at their next sign-in, and can list and read what waits.
- An NPC-run house still hires on the spot.
- Moderators can apply on day one to the Constabulary and the show; an appointed constable has the moderation tools.
- Bobalu Smallberries Productions holds 500z from a published, conflict-declared founding appropriation and pays a
  show moderator for hours clocked on.
- After a restart, applications, outcomes, notes, appointments and owed notices are as they were.

## Cross-references

- [moderation-slate](../slates/society/moderation-slate.md) §§ 25b–25d (and 25e–25i, deferred)
- [go-live-slate](../slates/platform/go-live-slate.md) row 5
- [front-page-slate](../slates/client/front-page-slate.md) § 6 (appointment-mode openings)
- [employment.md](../subsystems/employment.md), [moderation.md](../subsystems/moderation.md),
  [banking.md](../subsystems/banking.md), [press.md](../subsystems/press.md)
