# Hiring — requirements

**Kind:** feature
**Leads from:** kernel (first consumer: the **Moderators** posting — the Constabulary's constable seat and Bobalu
Smallberries Productions' show moderators, go-live list row 5; the same build proves an in-fiction shop's posting)
**Scope estimate:** about five waves · 16 blocking-drive steps · the platform pack plus the realm's content · one shared
mechanism changes (`job apply`), so the plan owes a census of every house and wire drive that hires today.

Hiring is how a person comes to work for an employer — **any employer, in the fiction or out of it**: a moderator, a
constable, a street sweeper, a hand at a shop. Today `job apply` hires on the spot against a closed list of criteria
(completed gigs, a skill band), and nobody reviews anybody. That is not how a person hires — the owner, 2026-11-30:
*"if I'm hiring for any position in my staff, moderator or streetsweeper, you bet your ass I'm talking to them first and
judging their temperament … if that runs risk of nepotism so be it."*

The unit of hiring is the **posting**: a form with a title, a few lines about the work, its questions, and **the jobs
it is for**. A posting may cover several jobs at one employer (*mill hands and dye-house hands*), the same job at
several employers (*moderators* — the Constabulary, the show, later the Post and the floor), or kinds of work an
employer places you among. A person fills a posting in once, **ticks which of its jobs they want**, and each job's
employer decides its own — the shape of the US college Common App (one core application, an optional supplement per
college, each deciding alone). The client will render a posting as a web form; the commands carry the same model.

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) row 5; [moderation-slate](../slates/society/moderation-slate.md)
§§ 25b–25d, reconciled below and in § 28.

## What already exists

- **Verbs:** `job apply [for <position>] [at <organization>]` hires on the spot; `job quit`; `house appoint <person> to
  <position> at <organization>` (the appointing authority fills a seat, from anywhere); `house dismiss`; `house
  roster`; `clock on` / `clock off` (wages per hour clocked on); `treasury appropriate <amount> to <target>` (the
  Minister of Finance); `press` (an office's public releases and their archive).
- **Employment** ([employment.md](../subsystems/employment.md)): an opening is a seat's headcount minus its holders,
  derived, advertised on the help-wanted card a `look` prints where the house is. A seat may require completed gigs or a
  skill band, nothing else. An appointing authority is a typed principal (a proprietor, an office, a seat, a committee,
  the owners).
- **Moderation** ([moderation.md](../subsystems/moderation.md), MR !755): the Constabulary (`/compact/constabulary`),
  its caretaker High Constable (the founder, ex officio) and its `constable` seat, filled by `house appoint` — with no
  headcount, so no opening.
- **Things told later:** the notices printed at sign-in (the moderation build's), the aether's *while you were away*.
- **Not shipped, not needed:** a guild (guild-slate), the `moderation` Discipline and the ladder (§ 25e), the Post's
  moderators (journalism-slate), the § 25h rooms, team tip pools (tipping-slate), a statute engine (legal-code-slate).
- **In flight:** nothing in build/the-exchange, build/agent-rows or build/sleep touches applications; agent-rows moves
  seat `duties` and `kit` onto Business rows, and new seat rows follow its shape.
- **Slates:** front-page-slate § 6's "appointment-mode openings" for the Make hiring block — this build is that
  mechanism. Its older idea that a profile *is* the application (front-page-slate:120–124) is superseded.

Therefore what is genuinely new here is **the posting and the application**: a form that knows its jobs, one filled-in
form per applicant with the jobs they ticked, each job's employer reviewing and deciding, both sides told — plus the
Moderators posting, its seats and the show's company.

## Goals

- Any person-run employer reviews before hiring: read the application, talk to the person, appoint or decline.
- A posting knows which jobs it is for — several at one employer, the same job at several, or both — and an applicant
  fills it in once and ticks the jobs they want.
- An employer lists a job on a posting only by its own choice; each employer sees and decides only its own jobs.
- Every application ends visibly for each ticked job — appointed, declined (with the employer's note if written), or
  withdrawn — told at once or at the next sign-in.
- An employer learns an application arrived, at once or at the next sign-in, and can list and read what waits.
- Moderators can apply on day one through one **Moderators** posting (constable; show moderator).
- Bobalu Smallberries Productions exists, pays show moderators about 1z an hour clocked on, and is funded by a 500z
  founding appropriation published with its conflict declared.

## Non-goals

- **The client web form** → the next client build; this build makes the commands and the posting it will render.
- **Players writing their own postings in game** → employment, a later build (authoring a posting is a row today).
- **NPC-run employers judging applicants** → moderation-slate § 28 gap line (an NPC employer reviewing by its own
  temperament). NPC-run houses keep today's instant hire.
- **The moderators' guild and any badge** → guild-slate; hiring never enrolls anyone in a guild, and a seat may later
  *require* membership through `requires`.
- **The ladder and the placement exam** → moderation-slate §§ 25e–25f.
- **The Post's moderator seats and the floor's deputies** → journalism-slate / the legislature; they join the
  Moderators posting when those bodies exist.
- **The § 25h rooms** → the city place builds. **The show's tip pool** → tipping-slate. **The founding law as a
  statute** → legal-code-slate (here, a published release).
- **Appealing a decline** → nowhere, deliberately: a decline is not a sanction, and you may apply again.

## Placement

Kernel: hiring is employment's, and employment is the platform's. A second employer or a second posting needs **zero
code** — a posting row, and a seat row that says it is reviewed and which postings it appears on. Content: the
Moderators posting and the constable seat's opening in the platform pack (it owns `/compact`); Bobalu Smallberries
Productions and its seat in the realm's own content (the founder's business, not the Compact's).

## Collisions

- **`job apply`'s promise** — its help says *"nobody sizes you up … a house that could pick you out of a crowd could
  also pass you over"*. No longer true of a person-run house; rewritten.
- **Every person-run house hiring through `job apply` today** starts reviewing, including houses wire drives use (ten
  drives call `job apply`). The plan censuses them; a house that should keep instant hire says so on its row.
- **`house appoint`** is unchanged, and also closes a waiting application for that job as appointed.
- **The Constabulary's constable seat** gains an opening and appears on the Moderators posting.
- **The help-wanted card** (`look`) names the posting for a reviewed opening.
- **Sign-in** gains up to two notices (applications waiting for you; your application decided).

## The surface

### The command sheet

| command | who | what |
|---|---|---|
| `job openings` | anyone | what you can apply to from here, **numbered**: postings and instant-hire openings advertised where you stand, plus every out-of-fiction employer's postings (they have no place to walk to). Each posting line: its number, title, **who posted it**, and the jobs it covers. |
| `job posting <#\|title>` | anyone | read a posting: title, the lines about the work, its jobs (position · employer · who reviews), and its questions. |
| `job apply <#\|title> [--for <position>]…` | anyone | apply through a posting — by its number in `job openings`, or its title when that is unambiguous among the postings you can see (two with one title: you are shown both, numbered, to pick). `--for` ticks a job (repeat it for several); with none, you are asked which of its jobs you want (at least one). Then its shared questions, then the supplement questions of the jobs you ticked — each asked once. |
| `job apply` · `job apply for <position> [at <organization>]` | anyone | as today, for an **instant-hire** opening. At a reviewed opening it points you to its posting. |
| `job application` | the applicant | your applications: the posting, each ticked job and its state (*waiting* · *appointed* · *declined* + note · *withdrawn*). |
| `job withdraw [<posting>] [--for <position>]` | the applicant | withdraw one job, a whole application, or (bare) everything still waiting. |
| `house applications [at <organization>]` | the appointing authority | what waits on the jobs you appoint for: number, applicant, posting, the jobs of yours they ticked, when. |
| `house application <#>` | the appointing authority | one application: the applicant, the jobs of **yours** they ticked (never the others), the shared answers and your jobs' supplements. |
| `house appoint <person> to <position> at <organization>` | the appointing authority | as shipped; if they applied for that job, it closes *appointed*. |
| `house decline <#> [--for <position>] [--note <text>]` | the appointing authority | decline the application's jobs at your employers (or one, with `--for`); the applicant reads the note if you wrote one. |

`posting`, `openings`, `application`, `applications`, `withdraw`, `decline` are not flat verbs — no new flat verb and no
new subcommand-word pair. Every row is `verb subcommand target`; every fork is an option.

### The transcript

Iffy reads the Moderators posting and applies for two of its jobs:

```
> job openings
Postings you can apply to from here:
  1  Moderators — by the Compact: constable (the Constabulary) · show moderator (Bobalu Smallberries Productions)
> job posting 1
Moderators — posted by the Compact
Moderators keep conversations usable; they report, they don't punish — a constable acts on reports.
Jobs:
  constable — the Constabulary, reviewed by the High Constable
  show moderator — Bobalu Smallberries Productions, reviewed by its owner · about 1z an hour
Questions: 5, plus 1 optional.
> job apply 1 --for constable --for show-moderator
Applying for: constable (the Constabulary), show moderator (Bobalu Smallberries Productions).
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
Applied for 2 jobs through Moderators. You'll hear back here — `job application` shows where it stands.
```

Bare `job apply 1` asks *Which jobs? constable, show moderator (one or more)* before the questions.

The founder, online when it lands, and at the next sign-in:

```
Iffy applied through Moderators: constable (the Constabulary), show moderator (Bobalu Smallberries Productions). (`house application 3`)
...
2 applications are waiting for you. (`house applications`)
```

The founder reads and decides:

```
> house applications
  3  Iffy  Moderators: constable, show moderator   4 minutes ago
> house application 3
Application 3 — Iffy, through Moderators, 4 minutes ago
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
Moderators (4 minutes ago)
  constable — the Constabulary: appointed
  show moderator — Bobalu Smallberries Productions: declined ("We're full on show mods for now…")
```

The refusals and the empty cases:

```
> job apply 1 --for constable                               (already applied, still waiting)
You've already applied for constable through Moderators — `job application` shows it.
> job apply moderators --for janitor                         (a title works when it is unambiguous)
Moderators has no janitor job. Its jobs: constable, show moderator.
> job apply for constable at /compact/constabulary
Constable at the Constabulary is reviewed — apply through its posting: Moderators (`job openings` shows its number).
> house decline 3                                           (someone who appoints for none of its jobs)
You don't appoint for any job on application 3.
> house applications
No applications are waiting for you.
```

At the bar (NPC-run), `job apply` hires on the spot, exactly as today.

### What others see

Nothing new in rooms or channels. The help-wanted card names a reviewed opening's posting (*apply through "Shop hands"*).
Applications are private: only the applicant, and for each ticked job its appointing authority, ever read one.

### Names

*posting* (a title, never a reserved word — postings are told apart by who posted them), *application*, *opening*, *job*; *reviewed* / *hires on the spot*; *waiting* · *appointed* · *declined* ·
*withdrawn*; the posting **Moderators**; the employer **Bobalu Smallberries Productions** (the owner's name); the seat
**show moderator**.

### Defaults and settings

- **A seat with a person as appointing authority is reviewed by default**; a row may say it hires on the spot. **A seat
  whose authority is an NPC proprietor hires on the spot** (unchanged).
- A reviewed seat is applied for **through a posting** that lists it. A seat may appear on several postings.
- A seat's `requires` (gigs, a band) decides who **may tick** that job; it no longer guarantees it.
- Applying asks which jobs when `--for` is not given; at least one is required.
- An application waits until each ticked job is decided or withdrawn; it does not expire.
- The constable seat: headcount 5. Show moderator: headcount 3, 1z per hour clocked on, clocks on from anywhere (the
  company has no place yet).

### Costs and who may

Applying is free. A job appears on a posting only if **its seat names that posting** — the employer's own choice; no
posting can advertise another employer's job. Only a job's appointing authority reads that part of an application and
decides it (whoever holds the office, the proprietor, the committee — the staff follows the seat). A person may hold
any number of applications, one per posting at a time.

### What happens on its own

Nothing decides on its own. The two notices (an application arrived; a job decided) are delivered at once when the
person is online, else at their next sign-in, once.

### The author's surface

- **A posting row:** its title, its lines about the work, and its **shared questions** — each a prompt, with whether it
  is optional and whether it is yes/no.
- **A seat row:** reviewed or hires on the spot; **the postings it appears on**; and optional **supplement questions**
  asked only of those who tick it.
- The Moderators posting carries moderation-slate § 25c's questions 2–7 as its shared questions; its "which would you
  like to do?" is the jobs list itself.

### The screen

None in this build; the client's web form (a later build) renders a posting as its title, a checkbox per job, then the
questions.

## Surface decisions

- **The posting is the unit** (the owner: *"surely an application knows what job(s) it's an application for"*). Lens 1
  chose the shape — the Common App's core form plus per-college supplement, each deciding alone; lens 2 makes every
  case a row. One posting covers several jobs at one employer, the same job across employers, or both.
- **Bench-style hiring is a posting of kinds** — the applicant still ticks the kinds they want; nobody is placed in a
  job they did not tick (the owner: *"at the very least people should express the kind of job they want"*).
- **Every person-run employer reviews** (the owner, 2026-11-30); moderation is not special.
- **No auto-joining** (the owner: *"people join guilds themselves its a choice"*).
- **A posting is addressed, never claimed** (the owner: *"why should you get to claim that word"*). A posting belongs to
  whoever posted it; titles are not unique and reserve nothing. You pick one by its number in the list you just read, or
  by its title when unambiguous among what you can see — the game's ordinary way of naming two things that share a word.
  The listing names who posted each.
- **An employer opts a job onto a posting** by naming the posting on its own seat — lens 7: nobody advertises
  someone else's job.
- **The founding appropriation** is a real `treasury appropriate` of 500z to Bobalu Smallberries Productions, with a
  release from the Office of the Prime Minister stating the law — *500 zorkmids from the treasury to Bobalu Smallberries
  Productions, founding capital for the show's moderation; enacted by the founder, who owns the recipient; open to the
  first legislature's review* (moderation-slate § 25d) — the public record until legal-code ships.
- **Decline notes are optional**; the applicant is always told the outcome.

## Lens pass

1. **Pedagogy** — postings, applications and interviews are real labor-market practice on both sides; the Common App
   and USAJobs are the derivable precedents. *Grain.*
2. **Expression** — a posting and a seat are rows; a new employer or a cross-employer posting is content only.
   *Invariant:* every employer on one mechanism.
3a. **Immersion** — an in-fiction posting is a help-wanted bill where the house is; out-of-fiction employers have no
   place, and their postings read from anywhere. Nothing betrays the fiction.
3b. **Participation** — players become employers who hire people; later they write their own postings.
4. **Values** — the owner accepts nepotism as the price of judgment; an applicant is never placed somewhere they did not
   tick, and never left without an answer. *Title:* each employer's own standards.
5. **Continuity** — a paper form at a counter and the web form are the same posting and answer the same commands.
6. **Economy** — produces staffed seats; costs the employer's time; one form instead of five; the show's wages come
   from a declared appropriation, never the stream's real money.
7. **Governance** — a decline judges a person: **criterion** the employer's judgment (a note when given); **appeal**
   none at launch, re-applying open; **tier** C, each employer's. A job on a posting is its employer's consent.
   ⚠ Gap: a state body (the Constabulary) may later want a written hiring standard — the staff's to write.

## The drive

People: the founder (caretaker High Constable; owner of Bobalu Smallberries Productions; Minister of Finance as
founder), **Iffy** and **Bea** (players), a **shopkeeper** player who owns a staged in-fiction shop with two reviewed
seats on one posting, *Shop hands*, and the bar (NPC-run).

### Blocking drive

1. *instant · player* — Iffy, anywhere: `job openings` lists the Moderators posting, numbered, by the Compact, with its two jobs; `job posting
   1` shows its jobs, who reviews each, and its questions.
2. *instant · player* — Iffy `job apply 1 --for constable --for show-moderator`, answers each question once;
   told *Applied for 2 jobs through Moderators*.
3. *instant · player* — Bea runs bare `job apply moderators` (by title, unambiguous): asked which jobs, ticks constable only; then `job
   withdraw`s — her application reads *withdrawn* and leaves the founder's list.
4. *instant · player* — The founder, online, was told at once of Iffy's application; `house applications` lists it.
5. *instant · player* — `house application <#>` shows Iffy's answers and both jobs (the founder appoints for both).
6. *instant · player* — Iffy tries `job apply 1 --for constable` again: refused, pointing at `job
   application`. `job apply for constable at /compact/constabulary` points to the posting.
7. *instant · player* — The founder `house appoint`s Iffy to constable: Iffy told at once; `house roster` shows them;
   that job reads *appointed*. Iffy can `mod mute` (the seat's grant works).
8. *instant · player* — The founder `house decline`s the show moderator job with a note; Iffy, logged out first, sees
   the decline and the note at sign-in, once.
9. *instant · staged* — The shopkeeper's *Shop hands* posting lists two jobs at the one shop; the shop's help-wanted
   card names it. Bea applies through it for both jobs. A second staged posting the shopkeeper also titles
   *Moderators* makes `job apply moderators` show both, numbered, each with who posted it — the title reserves nothing.
10. *instant · player* — Each employer sees only its own: the shopkeeper cannot read or decide the Moderators
    application; the founder cannot read Bea's *Shop hands* application.
11. *instant · player* — The shopkeeper appoints Bea to one job and declines the other with no note: Bea is told both;
    the decline has no note.
12. *instant · player* — At the bar (NPC-run), `job apply` hires on the spot, as today.
13. *instant · player* — The founder `treasury appropriate`s 500z to Bobalu Smallberries Productions; its account shows
    500z; the Office's press archive holds the founding release with the conflict declared.
14. *short · player* — The founder appoints Bea as show moderator; Bea `clock on`s from the lounge; two hours pass;
    `clock off` pays about 2z from the company's account.
15. *instant · player* — `help job` and the `job apply` help describe postings and reviewed hiring; no promise of
    instant hire at a person-run house remains.
16. *staged* — **Restart the world.** A waiting application, its answers and ticked jobs, decided jobs and their notes,
    appointments, and the waiting sign-in notices all read back as they were.

### Soak drive

None — nothing here runs on a long clock.

## Acceptance criteria

- A posting shows its jobs, who reviews each, and its questions, to anyone who can apply through it.
- A person applies through a posting once, ticks one or more of its jobs, and answers each question once.
- A job appears on a posting only by its own employer's choice; each employer sees and decides only its own jobs.
- Every ticked job ends visibly for the applicant — appointed, declined with the employer's note if written, or
  withdrawn — at once or at the next sign-in.
- An employer learns an application arrived, at once or at the next sign-in, and can list and read what waits.
- An NPC-run house still hires on the spot.
- Moderators can apply on day one through the Moderators posting; an appointed constable has the moderation tools.
- Bobalu Smallberries Productions holds 500z from a published, conflict-declared founding appropriation and pays a show
  moderator for hours clocked on.
- After a restart, applications, outcomes, notes, appointments and owed notices are as they were.

## Cross-references

- [moderation-slate](../slates/society/moderation-slate.md) §§ 25b–25d, § 28 (and 25e–25i, deferred)
- [go-live-slate](../slates/platform/go-live-slate.md) row 5
- [front-page-slate](../slates/client/front-page-slate.md) § 6 (appointment-mode openings)
- [employment.md](../subsystems/employment.md), [moderation.md](../subsystems/moderation.md),
  [banking.md](../subsystems/banking.md), [press.md](../subsystems/press.md)
