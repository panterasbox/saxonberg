# Court — requirements

**Kind:** feature
**Leads from:** kernel (first consumer: **moderation** — the realm's one court deciding moderators' holds, go-live list
row 6; and the **show's polls**, go-live row 12)
**Scope estimate:** about five waves · 17 blocking-drive steps · the platform pack (kernel, its commands and settings),
the overlay (a lower-third panel and a ticker event) · one shared mechanism changes (`conduct appeal` retires into the
court, and a judge's sentence now passes through a case), so the plan owes a census of what reads appeals and sentences.

A **case** is one question put to the court about one moderation act: *should this hold stand, become the sentence the
moderator proposes, or be lifted?* Today a moderator can only hold (at most 14 days), only the jury pool can sentence,
and an appeal waits for a reviewer that does not exist. The Compact already says what should happen (moderation-slate
§ 14a): **the moderator is the executive and holds; the court decides; holds expire; a plea settles it without a
hearing; a contest goes to the court on the record; review disciplines the moderator.** This build ships that, for the
realm's court only, and the **poll** its advisory jury needs — which the show uses for ordinary polls too.

The judge is **the jury pool** (courts-slate: *"the jury is the anti-office"*) — today its founding pool of one, the
founder; the pool grows by sortition in the Courts build without this surface changing. The clerk is **automatic**:
notices, the record, the jury's poll, lapsing, entering the verdict. Asynchronous by default — the owner: *"I kinda want
most court cases at this point to be resolved asynchronously."*

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) §§ 6, 12 (and § 6's Court Day); [moderation-slate](../slates/society/moderation-slate.md)
§ 14a (holds and sentences, court day, pleas, reversal rates); [courts-slate](../slates/society/courts-slate.md) (the
pool, the clerk, the `court` verb, the case lifecycle). Reuse ledger: courts-slate § *Reuse ledger for the plan*.

## What already exists

- **Moderation** ([moderation.md](../subsystems/moderation.md), MR !755): `mod mute | eject | ban | delete` by name or
  by `--msg <#>`, with `--for`, `--rule`, `--at`/`--in`; every act an entry in the append-only record (`mod entry
  <#>`). A non-judge's act is a **hold**, clamped to the hold backstop (14 days, a setting); permanent, account and
  network acts are refused *"Only a jury may enter …"*; the judge's long acts are recorded *as a sentence*. Holds end
  by themselves (nothing records the end). `conduct appeal <#> [--note]` files an appeal into the `mod` queue as
  *awaiting a second reviewer* — **and nothing can decide it** (`mod dismiss` refuses one). `conduct log` is the
  public log (seat, node, rule, duration; never the offender) — **no reversal rate**.
- **The judge**: `CompactApi.inJuryPool` (MR !766) — the founding pool of one. Asked in one place.
- **Told later**: hiring's notices (told at once if online, else once at the next sign-in, then marked) and
  moderation's (repeated at every sign-in while a sanction stands).
- **Linked accounts**: a Saxonberg account can link Twitch, Kick and Google; linked chatters' relay lines show as
  linked. Every player in the game is an account.
- **The overlay**: rotating lower-third panels are rows (about, community, compact, fact, …); the overlay ticker carries
  one event kind today (a new player's arrival). Nothing from moderation reaches it.
- **Not shipped**: any case, docket, plea, verdict, statement, poll or ballot; a `court` or `poll` verb; Court Day; the
  Terminus Registry's clerk Odile and its Magistrate seat are flavour with nothing wired (the fiction's courts, later).
- **In flight**: nothing in power-utility, thing-rows or organism-sleep touches courts, polls, the ticker or the overlay.

Therefore what is genuinely new here is **the case** — filed, pleaded or contested, decided on the record, lapsed —
the **reversal rate** it feeds, **the poll** (one vote per account, a secret ballot), and the stream's **Court Day
panel** and **verdict line**.

## Goals

- A moderator who wants more than a hold asks the court for a sentence in the same act, and the hold stands meanwhile.
- The accused learns of it at once or at the next sign-in, and with one act either **accepts** (the sentence is
  entered, no hearing) or **contests** with a written statement on the record.
- Anyone held can contest the hold itself; the dead-end appeal is gone.
- The jury pool decides a contested case on the record — **uphold, lift or vary** — asynchronously, on or off stream.
- Nothing waits forever: a hold that ends undecided **lapses**, and the lapse is on the record.
- A lift or a change counts against the moderator's seat, and the public log shows each seat's **reversal rate**.
- Every contested case gets an **advisory jury**: a poll that one account votes in once, tallies hidden until it
  closes, its result recorded as advice.
- The show runs **ordinary polls** (a question, a few answers, live tallies) on the same machinery.
- Court Day reads on the stream: a lower-third panel shows the contested cases, and each verdict goes to the ticker by
  handle.

## Non-goals

- **Live trials, testimony, witnesses** → courts-slate / the real courts — the owner: *"sync trials need to be designed
  and I'd wait until we have real civic and criminal courts."*
- **The pool beyond one** (sortition, the venire, conflict exclusion, the widening rule, panel size) → courts-slate.
  This build's pool answers *the founder*; nothing here changes when it grows.
- **The fiction's courts** — the Terminus courthouse, Odile as clerk, the Magistrate seat, `court file … for
  embezzlement`, filing fees, the remedy menu, judgments on the ledger → courts-slate. The `court` verb is the same
  one; only the moderation matter ships.
- **Appeal from a verdict** → courts-slate's *appeal to the parent* (named, not built). A decided case is final.
- **The launch prison** (imprisonment instead of a ban) → prison-slate, after Court.
- **Voting from Twitch chat** (`!vote 2`) → the broadcast build (go-live § 2/§ 3) if wanted; chat sees the poll and a
  *link to vote* line.
- **The ticker in general** (presets, `rodney ticker`, conversion lines) → the broadcast build; this build adds the one
  verdict line.
- **A binding jury** → when due process is ratified (Art. VI §5); the vote is advice here.
- **Show moderators opening polls** → a later build, once a seat can name the show it serves (go-live § 12 wants it;
  nothing shipped ties a seat to a show). At launch only the host opens a poll.
- **A case on an eject** — an eject lasts no time, so it is not a hold: `--propose` is not offered on it and it cannot
  be contested. A moderator who wants a sentence bans or mutes.

## Placement

Kernel: the court is the Compact's judiciary and moderation is the platform's; the realm's court is at `/compact`.
Commands, reason rows, settings and the lower-third panel row are the platform pack's. A second court (a locality's,
later) is **rows and a jurisdiction**, not code; a second poll is nothing at all.

## Collisions

- **`conduct appeal`** — retires; `court contest` replaces it (one door). Open appeals already in the `mod` queue
  become cases on contest-equal terms (the plan says how).
- **The `mod` queue** — appeals leave it; the court's docket is where they are.
- **`mod mute | ban`** — gain `--propose <duration>` (not `mod eject`: an eject is not a hold); a judge's own long act still enters a sentence directly
  (the judge needs no case to act — the founding pool of one is the court).
- **`conduct log`** — gains each seat's reversal rate and the court's outcomes (by seat, never the accused).
- **Sign-in** — gains the court's notices (a case filed against you; your case decided; a case awaiting the jury).
- **The lower-third rotation** — gains a *Court Day* panel (absent when nothing is contested).
- **The overlay ticker** — gains one event: a verdict.
- **The Terminus Registry** (Odile, the Magistrate desk) — untouched; the fiction's court is later.

## The surface

### The command sheet

| command | who | what |
|---|---|---|
| `mod mute \| ban <who> … --propose <duration>` | a moderator | the hold as today, **and** a case asking the court to make it a sentence of `<duration>` (or `permanent`; `--account`/`--network` ride the proposal). Without `--propose`, a hold is just a hold |
| `court` | anyone | the docket: open cases, sorted by when each hold ends — number, the accused's handle once contested (*a player* before), the act and rule, the proposed sentence, the state |
| `court case <#>` | anyone | one case: the act, the rule cited, the public evidence lines (*no line cited* when the act named none), the proposed sentence, the plea or the statement, the jury's advice once closed, the verdict. The accused is named only once the case is contested; the accused, the moderator who filed and the jury pool always read the name, and only the accused and the jury pool read private evidence |
| `court plead <#>` | the accused | accept the proposed sentence; the case closes *pleaded* and the sentence is entered |
| `court contest <#> <statement>` · `court contest --entry <#> <statement>` | the accused | contest case `<#>` with a written statement on the record; the jury's poll opens. With `--entry`, contest a plain hold on your account (its entry number) — which files its case |
| `court decide <#> uphold \| lift \| vary <duration>` | the jury pool | the verdict: *uphold* makes the proposal (or the hold) the sentence; *lift* ends the hold now; *vary* sets a different sentence |
| `poll` | anyone | open polls: number, question, answers (tallies live, or *hidden until close* for a jury) |
| `poll <#>` | anyone | one poll, open or closed — its question and answers, and the totals once it is closed |
| `poll ask "<question>" <answer> <answer>…` | the host | an ordinary poll, 2–6 answers |
| `poll vote <#> <answer#>` | any account | one vote per account; voting again replaces it until close |
| `poll end <#>` | who asked it (the clerk, for a jury) | ends it; the totals are recorded |

`court` and `poll` are the only new verbs: an institution's acts are its noun's subcommands. `conduct appeal` is
removed.

### The transcript

A moderator holds Bea and asks for a sentence:

```
> mod mute --msg 14 --for 3d --rule 1 --propose 30d
Muted Bea in help for 3 days (rule 1) — a hold. Entry 41.
Asked the court for 30 days: case 7.
```

Bea, online or at her next sign-in, once:

```
A moderator asked the court to make your hold a sentence: case 7 — muted in help, rule 1; proposed: 30 days.
Accept it (`court plead 7`) or contest it (`court contest 7 <your statement>`). The hold stands meanwhile.
> court contest 7 I was quoting the bill back at him, read the line before it.
Contested. Your statement is on the record; the court will decide case 7.
```

Iffy, banned from the plaza for a day with no proposal, contests the hold itself:

```
> court contest --entry 38 the ban was for the wrong person — that was my brother on my laptop
Contested your hold (entry 38): case 8. Your statement is on the record.
```

Anyone:

```
> court
The court — 3 open cases
  7  Bea     muted in help, rule 1 · proposed 30 days   contested   hold ends in 2 days
  8  Iffy    banned from the plaza, rule 2              contested   hold ends in 3 hours
  9  a player  banned from the plaza, rule 2 · proposed 14 days   filed   hold ends in 23 hours
> court case 7
Case 7 — Bea, muted in help (rule 1) by a constable. Contested.
Proposed: 30 days. The hold ends in 2 days.
Evidence:
  [help] Bea: <the cited line and the lines around it>
Statement (Bea): "I was quoting the bill back at him, read the line before it."
Advisory jury: poll 3, open — tallies hidden until it closes.
```

A linked viewer, in game:

```
> poll
Open polls:
  3  Case 7 — uphold, lift, or vary?   (advisory jury · tallies hidden until close)
  4  What should we build next week?   harbor 4 · mill 2 · bridge 1
> poll vote 3 2
Voted on poll 3. You can change it until it closes.
```

The founder (the jury pool), on or off stream:

```
> court decide 7 vary 7d
Case 7 decided: varied to 7 days. The advisory jury said: uphold 5 · lift 9 · vary 3.
```

Bea, at once or at sign-in, once: `The court decided case 7: your mute in help is varied to 7 days.`

The stream's ticker: `COURT · case 7 · Bea · mute in help varied to 7 days`

A plea:

```
> court plead 9
Accepted. Case 9 is closed and the sentence entered: banned from the plaza for 14 days.
```

The lines the scenes above do not reach, each modeled on its nearest neighbor (reviewed here, 2026-12-03):

```
> court case 9                                              (anyone but the accused, the moderator, the jury pool — never contested)
Case 9 — a player, banned from the plaza (rule 2) by a constable. Pleaded.
Proposed: 14 days. Sentence entered: 14 days.
Evidence: no line cited.
> court case 7                                              (decided)
Case 7 — Bea, muted in help (rule 1) by a constable. Decided: varied to 7 days.
…
Advisory jury: poll 3, closed — uphold 5 · lift 9 · vary 3.
> court case 8                                              (lapsed)
Case 8 — Iffy, banned from the plaza (rule 2) by a constable. Lapsed: the hold ended before the court decided.
> court case 7                                              (a private evidence line, read by anyone but the accused and the jury pool)
  (a private line — shown to the court only)
> court contest 7                                           (no statement)
Say why: `court contest 7 <your statement>`.
> court decide 7 vary                                       (no duration)
Vary to what? `court decide 7 vary <duration>`.
> poll ask "What should we build next week?" harbor mill bridge
Poll 4 is open: What should we build next week? — 1 harbor · 2 mill · 3 bridge.
> poll 4
Poll 4 — What should we build next week?   open
  1 harbor 4 · 2 mill 2 · 3 bridge 1
> poll end 4
Poll 4 is closed: harbor 4 · mill 2 · bridge 1.
> poll 4
Poll 4 — What should we build next week?   closed
  harbor 4 · mill 2 · bridge 1
> poll 3                                                    (a jury's poll, open)
Poll 3 — Case 7 — uphold, lift, or vary?   open (advisory jury · tallies hidden until close)
> poll ask "Best snack?" chips dip                          (not the host)
Only the host of a show asks a poll.
> poll ask "Best snack?" a b c d e f g                      (seven answers)
A poll takes at most six answers.
> poll vote 4 9                                             (no such answer)
Poll 4 has no answer 9.
> poll vote 4 1                                             (a guest)
A poll needs an account — sign in to vote.
> poll end 4                                                (not who asked it)
Poll 4 isn't yours to end.
> poll end 3                                                (a jury's poll)
Poll 3 is the court's; it ends when case 7 is decided.
> poll 12
There is no poll 12.
```

Told once, at once or at the next sign-in:

```
(the moderator)  Case 9: Cal accepted the proposed sentence — banned from the plaza for 14 days.
(the moderator)  Case 7: Bea contested; the court will decide.
(the moderator)  The court decided case 7: the mute in help is varied to 7 days.
(the jury pool)  Case 7 is contested and awaits the court: `court case 7`.
```

The hold's standing notice ends *To contest, type `court contest --entry 41 <your statement>`.* (it ended *To appeal,
type `conduct appeal 41`*). The conduct code's own sentence about appeals reads *contest it in the court*.

The public log's lines: `case 7 · rule 1 · a constable · varied` · `case 9 · rule 2 · a constable · pleaded` ·
`case 8 · rule 2 · a constable · lapsed`.

Refusals and the empty cases:

```
> mod ban iffy --at here --for 1h --propose permanent       (not a moderator here)
You can't act on Iffy here.
> court decide 7 uphold                                     (not in the jury pool)
Only the jury pool decides a case.
> court plead 7                                             (not the accused)
Case 7 isn't yours.
> court contest 7 …                                         (already contested)
Case 7 is already contested.
> court decide 7 uphold                                     (already decided)
Case 7 was decided: varied to 7 days.
> court contest --entry 12 …                                (entry 12 is not a hold on your account)
Entry 12 isn't a hold on your account.
> poll vote 3 2                                             (closed)
Poll 3 is closed.
> poll ask "Best snack?" chips                              (one answer)
A poll needs at least two answers.
> court
The court has no open cases.
> poll
No polls are open.
```

A hold that ends undecided: the case closes *lapsed*; the moderator and the accused are told once
(`Case 8 lapsed: the hold ended before the court decided.`); the log records the lapse.

### What others see

- **The public log** (`conduct log`, the web view) gains the court's outcomes — *case 7 · rule 1 · a constable ·
  varied* — and each seat's reversal rate: *a constable — 12 acts taken to court · 3 reversed or changed*. Never the
  accused (conduct rule 4); the docket names them by handle because **contesting is public** (§ 14a: *"always
  public"*); a plea and a plain hold stay in the unnamed log.
- **The overlay**: a *Court Day* lower-third panel in the rotation while any case is contested — the contested cases
  by handle, the rule, the first line of each statement, and the jury's advice once its poll closes; absent when none
  is contested. The ticker line above on each verdict.
- **An open poll** shows as a lower-third row in the rotation while it is open, with its question and answers (live
  tallies for an ordinary poll; *hidden until close* for a jury) and, for chat, *vote in game: `poll vote <#>
  <answer#>`* — an ordinary poll on **its host's own overlay only**; a jury's poll on the overlay of whoever holds the
  court (a member of the jury pool who is hosting — today the founder's show).
- Nothing new in rooms or channels.

### Names

**the court**, **case**, **the docket** (the word the help uses for `court`'s list), **the jury pool**, **advisory
jury**, **plea** / *pleaded*, **contested**, **statement**, **verdict**, *uphold* · *lift* · *vary*, *decided* ·
*lapsed*, **proposed sentence**, **reversal rate**, **poll**, **Court Day** (the panel). A case's states: *filed* ·
*contested* · *pleaded* · *decided* · *lapsed*.

### Defaults and settings

- **Contest or plead**: nothing happens on the accused's behalf; with neither, the case waits and the hold stands until
  it ends — then the case **lapses**. (A no-show is decided on the record if the court gets to it first.)
- **A proposal** may be any duration up to `permanent`; `--account` / `--network` on the act make the proposal one.
- **The jury's poll** opens when a case is contested and closes when the case is decided or lapses. Answers:
  *uphold* · *lift* · *vary*.
- **An ordinary poll** stays open until ended; 2–6 answers; tallies live.
- **One vote per account** on every poll; a secret ballot (totals only — nobody sees who voted what, the host
  included).
- **The hold backstop** (14 days) and **the sentence line** (over a day) are today's settings, unchanged.

### Costs and who may

- Filing (`--propose`): a moderator, for an act they may take. Free.
- Pleading or contesting: the accused (the account the act fell on — any of its characters, and from the sign-in screen
  as an appeal could). Free. A case is contested once.
- Deciding: the jury pool only. The verdict is final in this build.
- Asking an ordinary poll: the host (whoever runs the program) only. Voting: any account. Free.

### What happens on its own

- The clerk **serves** a filed case (tells the accused), **opens the jury's poll** when a case is contested, **closes
  it** at the verdict, **enters** a pleaded or decided sentence (the hold becomes the sentence, or is lifted), and
  **lapses** a case whose hold ends undecided — each recorded.
- Notices: the accused told when a case is filed against them and when it is decided or lapses; the moderator told at a
  plea, a contest, a verdict and a lapse; the jury pool told when a case is contested. At once if online, else once at
  the next sign-in.
- The Court Day panel and the verdict line appear on the overlay without anyone asking.

### The author's surface

None new to author: the court's words are reason rows and settings; the Court Day panel is a lower-third row like the
others.

### The screen

The overlay's lower third, Court Day:

```
COURT DAY            Bea · rule 1 · "I was quoting the bill back at him…"     jury: open
                     Iffy · rule 2 · "the ban was for the wrong person…"       jury: lift 9 · uphold 2
```

A poll on the overlay: `POLL 4 · What should we build next week?  harbor 4 · mill 2 · bridge 1 — vote in game: poll vote 4 <#>`.

## Surface decisions

- **One `court` verb, every court** (courts-slate Part 5; the subcommand doctrine): `cases` / `case decide` (go-live
  § 6's words) become `court` / `court decide`. The fiction's courts later are the same verb.
- **The judge is the jury pool, not a seat** (the owner, 2026-12-02: *"I thought we just had a clerk and a then a jury
  pool of 1"*). Its founding pool of one is the founder; growing it changes nothing here.
- **The moderator asks in the act itself** (`--propose`; the owner: *"your recommendations are fine"*): one act, and
  the hold always comes first.
- **`conduct appeal` retires into `court contest`** — two doors to one job is the beast (C2); contesting a plain hold
  files its case.
- **Linked viewers vote in game** (`poll vote`), not from chat, at launch; chat sees *vote in game* (the owner).
- **Answered by the owner at planning, 2026-12-03** (*"your recommendations are fine"*): an eject is not a hold;
  only the host asks a poll; nobody is named before they contest; public cases show public evidence; the poll is a
  lower-third row on its host's overlay; `poll <#>` reads one poll; and the words are `poll ask` / `poll end` — `open`
  and `close` are the door's verbs.
- **Ordinary polls ship with the jury's** — same machinery, same verification (the owner).
- **Court Day panel and the verdict line ship here** (the owner): the drive must see a verdict reach the stream; the
  broadcast build generalizes the ticker later.
- **Always public, named by handle** (§ 14a): contesting puts a case on the docket by handle; holds and pleas stay
  unnamed in the log.
- **A decided case is final** until courts-slate's appeal.

## Lens pass

1. **Pedagogy** — administrative adjudication (the referee's red card vs the disciplinary hearing; *SEC v. Jarkesy*),
   pleas, an advisory jury, habeas as *holds expire* — each a real institution the player uses. *Grain.*
2. **Expression** — the court is one verb over a matter; a second court or matter is rows (courts-slate). Polls are
   free to every show. *Invariant:* one judiciary substrate.
3a. **Immersion** — out of the fiction (the realm's court at `/compact`); nothing in rooms. The fiction's courthouse is
   later and the same verb.
3b. **Participation** — the audience's vote is recorded beside every verdict; the moderator's record (reversal rate)
   is public; the accused speaks on the record.
4. **Values** — *contesting is public, by handle* (the owner: *"always public"*); the jury advises and does not bind
   until ratified; a decided case is final for now. *Title:* the owner as the pool of one.
5. **Continuity** — the case survives the pool growing, the court gaining matters, the jury binding: none changes the
   surface.
6. **Economy** — no money moves; filing and voting are free (the filing fee belongs to the fiction's courts, where a
   docket mark costs a rival).
7. **Governance** — the case *is* this lens: **criterion** the conduct code's rule cited; **appeal** the court itself
   (and later the parent court); **tier** B (the code ships the procedure) moving to C when the polity ratifies due
   process. The reversal rate is the check on the moderator; the public docket and the jury's recorded advice are the
   check on the judge.

## The drive

People: the **founder** (the jury pool, the High Constable, the host), **Iffy** (a constable), **Bea** and **Cal**
(players), and a linked viewer **Dee**.

### Blocking drive

1. *instant · player* — Bea says a line in help; Iffy `mod mute --msg <#> --for 3d --rule 1 --propose 30d`: told the
   hold's entry and *case N*. `court` lists case N, *filed*, by *a player*.
2. *instant · player* — Bea, online, was told at once; `court case N` shows her the act, the rule, the cited line, the
   proposal, and her own name. A third player reads the same case (public) and reads *a player*.
3. *instant · player* — Bea `court contest N <statement>`: *contested*; the statement on the record; the third player
   now reads *Bea* on the docket; `poll` lists the jury's poll with tallies hidden; the founder was told.
4. *instant · player* — Dee (a linked account) and Cal `poll vote` on it; Dee changes the vote; `poll` still shows
   tallies hidden.
5. *instant · player* — The founder `court decide N vary 7d`: the verdict line with the jury's advice; Bea's mute now
   ends in 7 days; the jury poll is closed with totals; Bea told.
6. *instant · player* — The overlay ticker carries the verdict line (by handle); `conduct log` shows the case outcome
   by seat, never Bea, and the constable seat's reversal rate counts it.
7. *instant · player* — Iffy `mod ban cal --at here --for 1d --rule 2 --propose 14d`; Cal, **signed out first**, reads
   the case at sign-in once, `court plead`s: *pleaded*, the sentence is entered (14 days), no poll ever opened, no
   verdict line; a third player's `court case` never names Cal; Iffy was told of the plea.
8. *instant · player* — Iffy `mod ban bea --at <place> --for 1d --rule 2` with no proposal (by name: *no line cited*);
   Bea `court contest --entry <#> <statement>`: a case on the hold itself. The founder `court decide … lift`: the ban
   ends now and Bea walks back in; the reversal rate counts it. `mod eject` takes no `--propose`.
9. *staged* — A contested case whose hold ends undecided (the hold's end staged): the case reads *lapsed*, both told
   once, the log records the lapse, the jury poll closed.
10. *instant · player* — The refusals: Bea `court decide` (*only the jury pool*); Cal `court plead` on Bea's case (*isn't
    yours*); contesting twice; deciding a decided case; `court contest --entry` on someone else's entry; `poll vote` on a
    closed poll; `conduct appeal` is gone (`help conduct` has no appeal).
11. *instant · player* — The founder (host) `poll ask "What should we build next week?" harbor mill bridge`; three
    accounts vote; `poll` and `poll <#>` show live tallies; `poll end`; `poll <#>` reads *closed* with the totals.
12. *instant · player* — Iffy, who hosts nothing, `poll ask`s and is refused (*only the host*); so is a seventh answer,
    a guest's vote, and ending someone else's poll.
13. *instant · player* — The founder's overlay: while a case is contested, the Court Day panel is in the rotation with
    handle, rule and statement; with nothing contested it is absent; an open poll (the founder's own, and the jury's)
    shows as a row with *vote in game*. A second host's overlay shows neither poll.
14. *instant · player* — The founder's own `mod ban … --for permanent` still enters a sentence directly (no case); a
    non-judge's `--for permanent` without `--propose` is still refused.
15. *instant · player* — `help court`, `help poll`, `help mod` describe filing, pleading, contesting, deciding, lapsing
    and polls; nothing mentions `conduct appeal`.
16. *staged* — **Restart the world.** An open contested case with its statement, a decided case and its verdict, a
    lapsed case, an open poll with its votes (still secret) and a closed ordinary one with its totals (`poll <#>`), and
    owed notices all read back as they were.
17. *instant · player* — The public web log (signed out) shows the case outcomes and reversal rates and no accused
    name.

### Soak drive

None — a hold's natural end is staged in step 9; nothing here runs on a long clock.

## Acceptance criteria

- A moderator can ask for a sentence in the act that holds; the accused is told and can accept or contest.
- An accepted proposal becomes the sentence with no hearing; a contested one waits for the jury pool, which upholds,
  lifts or varies it.
- Anyone held can contest the hold; there is no appeal that nobody can decide.
- A case whose hold ends undecided lapses, on the record; nobody stays under a hold the court never reviewed past its
  end.
- Each seat's reversal rate is public; the accused is never named in the log; a contested case is named by handle on the
  docket, and a case nobody contested never names the accused to the public.
- A public case shows only public evidence; private lines are read by the accused and the jury pool alone.
- Every contested case has an advisory jury poll — one vote per account, secret, tallies hidden until it closes — whose
  result is shown beside the verdict.
- The host runs ordinary polls with live tallies, and anyone can read a poll's totals after it ends.
- Court Day shows on the stream while cases are contested, and every verdict reaches the ticker.
- After a restart, cases, statements, verdicts, lapses, polls, votes and owed notices are as they were.

## Cross-references

- [go-live-slate](../slates/platform/go-live-slate.md) §§ 6, 12
- [moderation-slate](../slates/society/moderation-slate.md) § 14a (holds and sentences, court day)
- [courts-slate](../slates/society/courts-slate.md) (the pool, the clerk, the `court` verb; its reuse ledger)
- [moderation.md](../subsystems/moderation.md), [governance.md](../subsystems/governance.md),
  [livestream.md](../subsystems/livestream.md), [streaming.md](../subsystems/streaming.md)
