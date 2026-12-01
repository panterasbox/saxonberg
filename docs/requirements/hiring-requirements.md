# Hiring — requirements

**Kind:** feature
**Leads from:** kernel (first consumer: **the Moderators' Guild** — its membership ad, and the Constabulary and
Bobalu Smallberries Productions hiring from its roster, go-live list row 5; the same build proves an in-fiction shop's
ad)
**Scope estimate:** about six waves · 19 blocking-drive steps · the platform pack, the realm's content and the client's front page · one shared
mechanism changes (`job apply`), so the plan owes a census of every house and wire drive that hires today.

Hiring is how a person comes to work for an employer — **any employer, in the fiction or out of it**: a moderator, a
constable, a street sweeper, a hand at a shop. Today `job apply` hires on the spot against a closed list of criteria
(completed gigs, a skill band), and nobody reviews anybody. That is not how a person hires — the owner, 2026-11-30:
*"if I'm hiring for any position in my staff, moderator or streetsweeper, you bet your ass I'm talking to them first and
judging their temperament … if that runs risk of nepotism so be it."*

The unit of hiring is the **ad**: a form with a title, a few lines about the work, its questions, and **the jobs
it is for** — several at one employer, the same job at several employers, or kinds of work. A person fills an ad in
once, **ticks which of its jobs they want**, and each job's employer decides its own (the US college Common App's shape:
one core form, an optional supplement per college, each deciding alone). The client will render an ad as a web
form; the commands carry the same model.

**Moderators are hired the way a union hiring hall works** (longshoremen, IATSE stagehands, the Hollywood guilds): you
**apply to join the Moderators' Guild**, which vets you; **employers appoint guild members** from its roster into
specific seats; **the employer pays the wage**, and the guild pays nothing — between jobs you are a member, not an
employee. The guild gives what a guild gives instead (later: its hall, training, the exam, standards). Joining is your
own choice; nobody is enrolled by being hired.

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) row 5; [moderation-slate](../slates/society/moderation-slate.md)
§§ 25b–25d and 25h, reconciled below and in § 28.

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
- **Not shipped:** any guild (guild-slate is UNBUILT); the `moderation` Discipline and the ladder (§ 25e); the Post's
  moderators (journalism-slate); the § 25h rooms; team tip pools (tipping-slate); a statute engine (legal-code-slate).
- **In flight:** nothing in build/the-exchange, build/agent-rows or build/sleep touches applications or guilds;
  agent-rows moves seat `duties` and `kit` onto Business rows, and new seat rows follow its shape.
- **Slates:** front-page-slate § 6's "appointment-mode openings" for the Make hiring block — this build is that
  mechanism. Its older idea that a profile *is* the application (front-page-slate:120–124) is superseded.

Therefore what is genuinely new here is **the ad and the application** — a form that knows its jobs, one filled-in
form per applicant with the jobs they ticked, each employer reviewing and deciding its own, both sides told — and **a
first, minimal guild** whose membership is applied for and whose roster employers hire from; plus the seats, the show's
company and its founding money.

## Goals

- Any person-run employer reviews before hiring: read the application, talk to the person, appoint or decline.
- An ad knows which jobs it is for; an applicant fills it in once and ticks the jobs they want; each employer sees
  and decides only its own.
- Every application ends visibly for each ticked job — appointed, declined (with the employer's note if written), or
  withdrawn — told at once or at the next sign-in.
- An employer learns an application arrived, at once or at the next sign-in, and can list and read what waits.
- A person joins the Moderators' Guild by applying through its ad, saying what kinds of moderation they want to
  do; the guild master reviews and admits or declines.
- Employers hire moderators from the guild's roster: the constable and show-moderator seats require guild membership,
  and the roster shows each member's stated interests to the employers who hire from it.
- Bobalu Smallberries Productions exists, pays show moderators about 1z an hour clocked on, and is funded by a 500z
  founding appropriation published with its conflict declared.

- ⭐ **The front page shows how hiring works before anyone signs in** (the owner: *"no one really knows what a MUD is …
  not tell them, show them"*): Make's hiring block draws the Moderators' Guild, the bodies that hire from it, their
  seats and who pays — all read live — so the structure teaches the hiring hall with no explaining sentence.

## Non-goals

- **The client web form for applying** → the next client build; this build makes the commands, the ad, and the front
  page's hiring block.
- **The monthly jobs report** (front-page-slate § 4b) → front-page-slate; the hiring block is what it would headline.
- **Players writing their own ads in game** → a later employment build (an ad is a row today).
- **NPC-run employers judging applicants** → moderation-slate § 28 gap line. NPC-run houses keep instant hire.
- **The rest of the guild** — dues, its charter, self-government, benefits, its hall, other guilds → guild-slate. This
  build's guild is an organization with a membership seat and a roster, nothing more.
- **Members applying to an employer's own ad** (e.g. a *Constables* ad requiring membership) → nothing
  prevents it later; at launch employers appoint from the roster (the owner, 2026-11-30).
- **The ladder and the placement exam** → moderation-slate §§ 25e–25f.
- **The Post's moderators and the floor's deputies** → journalism-slate / the legislature; their seats will require
  guild membership too.
- **The § 25h rooms** → the city place builds. **The show's tip pool** → tipping-slate. **The founding law as a
  statute** → legal-code-slate (here, a published release).
- **Appealing a decline** → nowhere, deliberately: a decline is not a sanction, and you may apply again.

## Placement

Kernel: hiring is employment's, and employment is the platform's. A second employer, ad or guild needs **zero
code** — rows. Content: the constable seat's requirement in the platform pack (it owns `/compact`); the Moderators'
Guild, Bobalu Smallberries Productions and its seat in the realm's own content (neither is the Compact's).

## Collisions

- **`job apply`'s promise** — its help says *"nobody sizes you up … a house that could pick you out of a crowd could
  also pass you over"*. No longer true of a person-run house; rewritten.
- **Every person-run house hiring through `job apply` today** starts reviewing, including houses wire drives use (ten
  drives call `job apply`). The plan censuses them; a house that should keep instant hire says so on its row.
- **`house appoint`** also closes a waiting application for that job as appointed, and is refused when the person lacks
  what the seat requires (guild membership included).
- **`house roster`** of a guild shows each member's stated interests to the employers who hire from it.
- **The Constabulary's constable seat** gains headcount and a guild-membership requirement.
- **The help-wanted card** names a reviewed opening's ad, and a guild-hired seat's guild.
- **Sign-in** gains up to two notices (applications waiting for you; your application decided).

## The surface

### The command sheet

| command | who | what |
|---|---|---|
| `job ads` | anyone | what you can apply to from here, **numbered**: ads and instant-hire openings advertised where you stand, plus every out-of-fiction employer's and guild's (they have no place to walk to). An ad line: number, title, who posted it, its jobs. A seat hired from a guild says so (*constable — the Constabulary: hires members of the Moderators' Guild*). |
| `job ad <#\|title>` | anyone | read an ad: title, who posted it, its lines, its jobs (position · employer · who reviews), its questions. |
| `job apply <#\|title> [--for <position>]…` | anyone | apply through an ad, by its number in `job ads` or its title when unambiguous among those you can see (two with one title: shown numbered, with who posted each). `--for` ticks a job, repeatable; with none and more than one job, you are asked which (at least one). Then the shared questions, then the ticked jobs' supplements — each once. |
| `job apply` · `job apply for <position> [at <organization>]` | anyone | as today, for an **instant-hire** opening. At a reviewed opening it points to the ad; at a guild-hired seat, to the guild. |
| `job application` | the applicant | your applications: the ad, each ticked job and its state (*waiting* · *appointed* · *declined* + note · *withdrawn*). |
| `job withdraw [<#\|title>] [--for <position>]` | the applicant | withdraw one job, a whole application, or (bare) everything still waiting. |
| `house applications [at <organization>]` | an appointing authority | what waits on the jobs you appoint for: number, applicant, ad, the jobs of yours they ticked, when. |
| `house application <#>` | an appointing authority | one application: the applicant, the jobs of **yours** they ticked (never others), the shared answers and your jobs' supplements. |
| `house appoint <person> to <position> at <organization>` | an appointing authority | as shipped; refused if the person lacks what the seat requires; closes their waiting application for that job as appointed. For a guild, the position is `member`. |
| `house decline <#> [--for <position>] [--note <text>]` | an appointing authority | decline the application's jobs at your employers (or one, with `--for`); the applicant reads the note if written. |
| `house roster at <organization>` | as shipped, plus: for a **guild**, its members and any appointing authority of a seat that requires membership | for a guild: each member, since when, and the kinds of work they said they want. |

`ad`, `openings`, `application`, `applications`, `withdraw`, `decline` are not flat verbs — no new flat verb, no
new subcommand-word pair. Every row is `verb subcommand target`; every fork is an option.

### The transcript

Iffy joins the guild:

```
> job ads
Ads you can apply to from here:
  1  Moderators' Guild — by the Moderators' Guild: member
Openings:
  constable — the Constabulary: hires members of the Moderators' Guild
  show moderator — Bobalu Smallberries Productions: hires members of the Moderators' Guild · about 1z an hour
> job ad 1
Moderators' Guild — posted by the Moderators' Guild
Moderators keep conversations usable; they report, they don't punish — a constable acts on reports.
Members are hired from the guild's roster by the bodies that need moderators. The guild itself pays nothing.
Job: member — reviewed by the guild master.
Questions: 6, plus 1 optional.
> job apply 1
Applying for: member (the Moderators' Guild).
What would you like to do? (any of: constable, show moderator, the Post, the floor)
> constable, show moderator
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
Applied to join the Moderators' Guild. You'll hear back here — `job application` shows where it stands.
```

The founder (guild master as caretaker), online when it lands, and at the next sign-in:

```
Iffy applied through Moderators' Guild: member. (`house application 3`)
...
2 applications are waiting for you. (`house applications`)
```

The founder admits Iffy, then hires them from the roster:

```
> house application 3
Application 3 — Iffy, through Moderators' Guild, 4 minutes ago
For: member at the Moderators' Guild
  What would you like to do?  constable, show moderator
  Have you moderated anywhere before?  a Discord server, two years
  …
> house appoint iffy to member at the-moderators-guild
Iffy is now a member of the Moderators' Guild. Their application is closed.
> house roster at the-moderators-guild
The Moderators' Guild — 1 member
  Iffy   since today   wants: constable, show moderator
> house appoint iffy to constable at /compact/constabulary
Iffy is now constable at the Constabulary.
```

Iffy:

```
You've been admitted to the Moderators' Guild.
You've been appointed constable at the Constabulary.
```

A decline, the refusals and the empty cases:

```
> house decline 4 --note "Come back when you've moderated somewhere for a few months."
Declined Bea for member at the Moderators' Guild.
> house appoint bea to constable at /compact/constabulary
Bea can't be constable at the Constabulary: it hires members of the Moderators' Guild.
> job apply for constable at /compact/constabulary
Constable at the Constabulary hires members of the Moderators' Guild — apply to join: Moderators' Guild (`job ads` shows its number).
> job apply 1                                                (already applied, still waiting)
You've already applied through Moderators' Guild — `job application` shows it.
> house decline 3                                            (someone who appoints for none of its jobs)
You don't appoint for any job on application 3.
> house applications
No applications are waiting for you.
```

At the bar (NPC-run), `job apply` hires on the spot, exactly as today.

### What others see

Nothing new in rooms or channels. The help-wanted card names a reviewed opening's ad (*apply through "Shop
hands"*) or a guild-hired seat's guild. Applications are private: only the applicant, and for each ticked job its
appointing authority, read one. A guild's roster (with stated interests) is read by its members and by the employers
who hire from it.

### Names

*ad* (a title, never a reserved word — ads are told apart by who posted them), *application*, *opening*,
*job*; *reviewed* / *hires on the spot* / *hires members of <guild>*; *waiting* · *appointed* · *declined* ·
*withdrawn*; **the Moderators' Guild**, its seat **member**, its reviewer **the guild master**; the ad
**Moderators' Guild**; the employer **Bobalu Smallberries Productions** (the owner's name); the seat **show
moderator**.

### Defaults and settings

- **A seat with a person as appointing authority is reviewed by default**; a row may say it hires on the spot. **A seat
  whose authority is an NPC proprietor hires on the spot** (unchanged).
- A reviewed seat is applied for through an ad that lists it; a seat may appear on several ads. A seat may
  instead be **hired from a guild** — no ad; its employer appoints members.
- A seat's `requires` (gigs, a band, now **membership of a guild**) decides who may tick or be appointed to it.
- Applying asks which jobs when there is more than one and `--for` is not given; at least one is required.
- An application waits until each ticked job is decided or withdrawn; it does not expire.
- The Moderators' Guild: guild master = the founder as caretaker (§ 25h); `member` is unpaid; no headcount.
- Constable: headcount 5, hires guild members, unpaid (as shipped). Show moderator: headcount 3, hires guild members,
  1z per hour clocked on, clocks on from anywhere (the company has no place yet).

### Costs and who may

Applying is free; guild membership is free and unpaid. A job appears on an ad only if **its seat names that
ad** — the employer's own choice. Only a job's appointing authority reads that part of an application and decides
it (whoever holds the office, the proprietor, the guild master — the staff follows the seat). One application per
ad at a time.

### What happens on its own

Nothing decides on its own. The two notices (an application arrived; a job decided) are delivered at once when the
person is online, else at their next sign-in, once. Being admitted to a guild hires you nowhere.

### The author's surface

- **An ad row:** title, lines about the work, **shared questions** — each a prompt: free text, yes/no, or
  **choose any of** a list; optional or not.
- **A seat row:** reviewed, hires on the spot, or **hired from a guild**; the ads it appears on; optional
  **supplement questions**; and `requires`, which may now name **membership of a guild**.
- **A guild row:** an organization with a `member` seat, its guild master as appointing authority, and its ad.
- The Moderators' Guild ad carries moderation-slate § 25c's questions; *"which would you like to do?"* is a
  choose-any-of question — a stated interest, not a job.

### The screen

**The front page's Make block, hiring** (front-page-slate § 4b, revised) — read live by the anonymous front-page read,
nothing typed onto the page:

```
01 MAKE   Build it with us …

  THE MODERATORS' GUILD                               apply to join →
  a private guild · 3 members · membership is unpaid
      │
      ├─ hired by  The Constabulary         constable · 1 of 5 seats filled
      │                                     keeps the peace between players
      └─ hired by  Bobalu Smallberries      show moderator · 0 of 3 seats filled
                   Productions              paid by the hour

  ALSO HIRING   Shop hands · the Wharfside chandlery
```

- **One box per guild that has an ad open to apply** (a second guild is a second box), with its member count and that
  membership is unpaid; **under it, each employer whose seat hires from that guild**, its seat, *filled of total*, the
  seat's one-line description, and *paid by the hour* or *unpaid* from the seat's wage.
- **ALSO HIRING:** the other open ads, title and where (or *out of the fiction*), at most three.
- **Real or absent** (§ 5): no guild with an open ad → no box; no other ads → no line; the Post and the floor do not
  render until those bodies exist. No prose explaining the model.
- **Apply to join →** sends a signed-out visitor to sign in, then shows the guild's ad (`job ad <#>`); a signed-in
  visitor goes straight to it. Each ALSO HIRING line does the same for its ad.
- Phone: the block stacks — the guild box, then its employers, then ALSO HIRING.

The client's web form for applying is a later client build; until then *apply* opens the ad in the command line.

## Surface decisions

- **Moderators are hired through a hiring hall** (the owner: *"it should come from the moderators guild … then from
  there you'll get hired into one or more specific positions"*; the guild doesn't pay). Lens 1 chose the model: the
  union hiring hall, not a contract agency — an agency employs and pays you and takes a cut; a hall vets members whom
  employers hire and pay.
- **Employers appoint from the roster at launch** (the owner, 2026-11-30); members applying to an employer's own
  ad stays possible later.
- **The form is called an ad** (the owner chose *ad*; *posting* collided with `job post` — a gig on the board — and
  *call* with the flat verb `call` and employment's shift call).
- **The ad is the unit** (the owner: *"surely an application knows what job(s) it's an application for"*; lens 1 —
  the Common App).
- **An ad is addressed, never claimed** (the owner: *"why should you get to claim that word"*): it belongs to who
  posted it; you pick by number, or by an unambiguous title.
- **Every person-run employer reviews** (the owner, 2026-11-30); moderation is not special.
- **No auto-joining** (the owner: *"people join guilds themselves its a choice"*): you apply to the guild yourself, and
  being admitted hires you nowhere; being hired never enrolls you in a guild.
- **An employer opts a job onto an ad** by naming the ad on its own seat (lens 7: nobody advertises someone
  else's job).
- **Stated interests are visible to the employers who hire from the guild** — that is what the member said them for.
- **Guilds are private and checked by competition** (the owner, 2026-11-30; guild-slate § *Ruled 2026-11-30*): a guild
  makes its own rules and owes outsiders no procedure; each employer chooses which guild it hires from, or none, in its
  own seat's `requires`; nothing names "the" guild, so a rival moderators' guild is another row. At launch the
  Moderators' Guild has no guild-specific grants — an institution with a membership seat, a roster and an ad.
- **The founding appropriation** is a real `treasury appropriate` of 500z to Bobalu Smallberries Productions, with a
  release from the Office of the Prime Minister stating the law — *500 zorkmids from the treasury to Bobalu Smallberries
  Productions, founding capital for the show's moderation; enacted by the founder, who owns the recipient; open to the
  first legislature's review* (moderation-slate § 25d) — the public record until legal-code ships.
- **Decline notes are optional**; the applicant is always told the outcome.

## Lens pass

1. **Pedagogy** — ads, applications, interviews and the hiring hall are real labor-market practice; the Common
   App and the union hall are the derivable precedents. *Grain.*
2. **Expression** — ads, seats and guilds are rows; a second guild (smiths, nurses) or a cross-employer ad is
   content only. *Invariant:* every employer on one mechanism.
3a. **Immersion** — an in-fiction ad is a help-wanted bill where the house is; out-of-fiction employers and guilds
   have no place, and their ads read from anywhere.
3b. **Participation** — players become employers and guild masters who hire people; the profession has a door that is
   not any one employer's.
4. **Values** — the owner accepts nepotism as the price of judgment; an applicant is never placed somewhere they did not
   ask for, and never left without an answer. *Title:* each employer's and guild's own standards.
5. **Continuity** — a paper form at a counter and the web form are the same ad; a guild is epoch-free.
6. **Economy** — produces staffed seats; the guild pays nothing and charges nothing at launch; wages come from the
   employer; the show's from a declared appropriation, never the stream's real money.
7. **Governance** — admission and a decline judge a person: **criterion** the guild master's or employer's judgment (a
   note when given); **appeal** none — a guild is private and owes no procedure (the owner); the check is that a rival
   guild is easy to found and employers choose which guild they hire from; **tier** C. The guild master is the founder
   as caretaker until the guild governs itself (§ 25h).

## The drive

People: the founder (caretaker guild master and High Constable; owner of Bobalu Smallberries Productions; Minister of
Finance as founder), **Iffy** and **Bea** (players), a **shopkeeper** player owning a staged in-fiction shop, and the
bar (NPC-run).

### Blocking drive

1. *instant · player* — Iffy, anywhere: `job ads` lists the Moderators' Guild ad (numbered, by the guild) and
   the constable and show-moderator seats as *hires members of the Moderators' Guild*; `job ad 1` shows the job,
   who reviews it, and the questions.
2. *instant · player* — Iffy `job apply 1`, picks constable and show moderator for *what would you like to do*, answers
   each question once; told *Applied to join the Moderators' Guild*.
3. *instant · player* — The founder, online, was told at once; `house applications` lists it; `house application <#>`
   shows Iffy's answers and interests.
4. *instant · player* — Iffy applies again while waiting: refused, pointing at `job application`. `job apply for
   constable at /compact/constabulary` points to the guild.
5. *instant · player* — The founder `house appoint`s Iffy as `member` of the guild: Iffy told at once; the application
   reads *appointed*. Iffy holds no other seat (admission hires nowhere).
6. *instant · player* — `house roster at` the guild shows Iffy with *wants: constable, show moderator*; Bea (not an
   employer, not a member) is refused the roster.
7. *instant · player* — The founder `house appoint`s Iffy to constable; Iffy is told; Iffy can `mod mute` (the seat's
   grant works).
8. *instant · player* — Bea applies to the guild, then the founder `house decline`s with a note; Bea, logged out first,
   reads the decline and the note at sign-in, once. `house appoint bea to constable …` is refused: not a member.
9. *instant · player* — A second applicant applies and `job withdraw`s: it reads *withdrawn* and leaves the founder's
   list.
10. *instant · staged* — The shopkeeper's *Shop hands* ad lists two reviewed jobs at the one shop; the shop's
    help-wanted card names it. Bea applies through it for both.
11. *instant · staged* — A staged *Market Street hands* ad lists one job at the shopkeeper's shop and one at a
    second staged shop the founder owns. Bea applies for both: each owner sees only their own job on the application
    and decides it; the shopkeeper cannot read the guild application, nor the founder Bea's *Shop hands* one.
12. *instant · player* — The shopkeeper appoints Bea to one *Shop hands* job and declines the other with no note: Bea is
    told both; no note shown. A second staged ad the shopkeeper titles *Moderators' Guild* makes `job apply
    moderators' guild` show both, numbered, with who posted each.
13. *instant · player* — At the bar (NPC-run), `job apply` hires on the spot, as today.
14. *instant · player* — The founder `treasury appropriate`s 500z to Bobalu Smallberries Productions; its account shows
    500z; the Office's press archive holds the founding release with the conflict declared.
15. *short · player* — The founder appoints Iffy as show moderator; Iffy `clock on`s from the lounge; two hours pass;
    `clock off` pays about 2z from the company's account.
16. *instant · player* — `help job` and the `job apply` help describe ads, reviewed hiring and guild-hired seats;
    no promise of instant hire at a person-run house remains.
17. *staged* — **Restart the world.** A waiting application, its answers, interests and ticked jobs, decided jobs and
    their notes, guild membership, appointments, and waiting sign-in notices all read back as they were.
18. *instant · player* — Signed out, the front page's Make block shows the Moderators' Guild with its member count and
    *membership is unpaid*, the Constabulary and Bobalu Smallberries Productions hanging off it with *filled of total*
    and pay, and the *Shop hands* ad under ALSO HIRING; the anonymous read carries no applicant, answer or member name.
19. *instant · player* — *Apply to join →* signed out leads through sign-in to the guild's ad; signed in, straight to
    it. With the staged guild's ad closed, the guild box is absent.

### Soak drive

None — nothing here runs on a long clock.

## Acceptance criteria

- An ad shows its jobs, who reviews each, and its questions, to anyone who can apply through it.
- A person applies through an ad once, ticks one or more of its jobs, and answers each question once.
- A job appears on an ad only by its own employer's choice; each employer sees and decides only its own jobs.
- Every ticked job ends visibly for the applicant — appointed, declined with the note if written, or withdrawn — at once
  or at the next sign-in.
- An employer learns an application arrived, at once or at the next sign-in, and can list and read what waits.
- A person joins the Moderators' Guild only by applying and being admitted; admission hires them nowhere; the guild pays
  nothing.
- The constable and show-moderator seats hire only guild members; their employers see members' stated interests on the
  guild roster; an appointed constable has the moderation tools.
- An NPC-run house still hires on the spot.
- Bobalu Smallberries Productions holds 500z from a published, conflict-declared founding appropriation and pays a show
  moderator for hours clocked on.
- After a restart, applications, outcomes, notes, memberships, appointments and owed notices are as they were.
- Signed out, the front page shows the guild, the bodies that hire from it with their seats filled of total and their
  pay, and the other open ads — live, real or absent — and reveals no applicant, answer or member's name; *apply*
  leads to the ad.

## Cross-references

- [moderation-slate](../slates/society/moderation-slate.md) §§ 25b–25d, 25h, § 28 (and 25e–25f, deferred)
- [guild-slate](../slates/society/guild-slate.md) (the rest of the guild)
- [go-live-slate](../slates/platform/go-live-slate.md) row 5
- [front-page-slate](../slates/client/front-page-slate.md) § 6 (appointment-mode openings)
- [employment.md](../subsystems/employment.md), [moderation.md](../subsystems/moderation.md),
  [banking.md](../subsystems/banking.md), [press.md](../subsystems/press.md)
