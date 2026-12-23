# The front door, the front page and the public calendar — requirements

**Kind:** feature (client + server)
**Leads from:** content-and-client — the page and the books lead; the floor's move to wall time is the kernel half (its
first consumer is this build's own calendar and the Speaker elections).
**Scope estimate:** about 7 waves · about 30 blocking-drive steps · packs: platform, panterasbox-lounge (the bar's board), compact-law
only if a window's law text names game days · ⚠ **a shared mechanism changes**: the floor's deadlines move from game
seconds to wall time, so every bill and election drive is in the census.

The page a stranger lands on says what is real and nothing else (the owner: *"the page will show what it shows. I'm happy
as long as its honest"*). This build finishes what the page could not show for want of a source — what the world needs
(Play), what the Compact's money is for (Fund), when the elections are (Coming up) — adds the front door's legal duties
(the age question, the terms and the privacy policy), and gives everyone a public calendar they can follow, with civic
deadlines in real time so a real person can plan to vote.

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) § *The build list* #3 (the front door's independent half) and
#9; [front-page-slate](../slates/client/front-page-slate.md) §§ 3–5, 4c; [demand-slate](../slates/society/demand-slate.md)
§§ 6, 6b, 6c; [personal-calendar-slate](../slates/engine/personal-calendar-slate.md) § *The public calendar*;
[budget-slate](../slates/platform/budget-slate.md) (the first books); issue #261.

## What already exists

- **The front page** ([client-shell.md § The front door](../subsystems/client-shell.md)): the host bar, identity and the
  masthead (the Prime Minister's seat holder); the three chambers as sentences; **Make's hiring hall** (the Moderators'
  Guild box, *hired by*, ALSO HIRING); **Fund's Capital House line** (*The Capital House — X capital · N members*);
  sign-in (Google · Twitch · Kick, ordered by where you came from), the guest door, the live count; the show tile;
  **Latest** (the Office of the Prime Minister's three newest headlines) beside **Coming up** (the Office's and the
  featured show's calendars merged, at most four); the footer; the archive, conduct code, moderation log and capital
  terms as views of the page. One anonymous read feeds it; every block is absent alone.
- **Play's block is absent**: no source reads demand across boards.
- **Account links**: Settings already offers *Link YouTube · Link Twitch · Link Kick · Link GitLab* (standing build).
  ⚠ The go-live list still calls this a gap; it is done.
- **The starter phone**: every new character is handed a Hollis Pal, bound to them, in a pocket, on, with Messages. The
  go-live item is only *confirm live that `chat` posts from it* — a drive step here, not a feature.
- **The job board**: gigs kept under their board (`<board>/gigs/<n>`), each with a kind (delivery · supply · watch ·
  clean), a reward and an optional expiry. **Dave's Bar's works board** is the one public board in the launch world; the
  bar's head bartender posts **one open supply bounty per short line of its stock** (46 lines; 48 after sanitation),
  each at the Market Street price plus 3z carriage, naming the importer it would otherwise buy from. The Saxonberg guild
  hall's members board is members-only.
- **The calendar** ([calendar.md](../subsystems/calendar.md)): one calendar held by a person, a publishing organization or
  a program; wall entries (date, time, zone, weekly) and game entries (medicine's); `calendar`, `calendar add`, `calendar
  delete`, `--as <path>`; the day ahead on your own. **No body keeps a calendar, and nothing can be followed.**
- **The floor** ([floor.md](../subsystems/floor.md)): two bodies — the Compact's legislature (three houses) and the
  Moderators' Guild (one) — each keeping its elections at `<body>/elections/<house>/<n>`. **Every deadline is in game
  seconds**: a 7-day Speaker vote is 7 game days, about 40 real hours at 4.25×, and stops when the server is down.
- **The weekly notes** ([releases-slate](../slates/platform/releases-slate.md) § 3, [live-ops.md](../subsystems/live-ops.md)):
  `tools/release-notes` drafts the week from the merges and the deploy ledger, for the Office to edit and post as a
  `changelog` release, with a copy in `docs/releases/`. **No week has been posted**, and the page shows headlines only, so
  full notes have nowhere public to be read.
- **The press**: the anonymous press room and archive; the in-game news card; Rodney's crawl (OBS only).
- **The policies**: `docs/policies/terms-of-use.md` and `privacy-policy.md`, drafts dated 2026-12-11, *"Takes effect when
  posted on the front page"*. Nothing serves them; nothing asks an age.
- **The books**: none. The budget slate's design (an authored journal, a generated export, a lint, a runtime read)
  is unbuilt.

**Therefore what is genuinely new here is:** the age question; the two policies served and linked; a public page for each release (the weekly notes) and the
weekly habit of posting them; Make's moderator line; Play's *The world
needs* lines read from the boards; the Compact's books and Fund's running costs and capital raised from them; elections on their body's calendar
and on Coming up; `calendar follow`/`unfollow` with defaults; and the floor's deadlines in real time.

The reuse ledger for the plan is [front-page-slate § Reuse ledger](../slates/client/front-page-slate.md) plus the rows
added for this build there.

## Goals

- **A stranger under 13 is turned away before anything about them is kept**, and everyone else is asked once.
- **The terms of use and the privacy policy are in effect** — posted on the front page, linked from the footer and from
  the age question.
- **Play shows what the world needs now**: open work on public boards, ranked by money waiting, each line true.
- **Fund shows what it costs to run and what has been raised**, read from the Compact's own books, which the owner keeps
  by driving Claude.
- **Every weekly refresh has public notes**: a summary on the front page, the full notes one click away.
- **A visitor sees that the Compact elects its Speakers**, and when, in their own time; a member can plan to vote.
- **A visitor sees that the Moderators' Guild is accepting moderators**, in one line.
- **Every player sees the Compact's and the show's dates in their own calendar** without doing anything, and can choose
  others or drop them.

## Non-goals

- **The new char-gen design, the launch species roster, the starting outfit** → build list #3's other half, after the
  cultures build (build-2).
- **The bar's demand trace** (draw tags, derived par, a single *market run* gig) → build list #4, after the bar's design.
  The page reads the board as it is.
- **Openings on Play** (the bar's sixth bartender seat, sanitation's cleaner seat) → nowhere until hiring opens
  (demand-slate § 6b). Make's hiring hall already shows the guild's seats.
- **More news on the page** (a ticker line, fuller items) → nowhere, deliberately (the owner, 2026-12-23: *nothing
  more*). Latest stays as it ships.
- **The show tile's stream still and viewer count** → front-page-slate open 2 (Twitch's terms).
- **Wall-time reminders** (a ping when a vote is about to close) → nowhere: calendar.md forbids a wall-clock scheduler.
  The reminders are the front page, the day ahead and the floor's own notices.
- **Spending proposals on the page** (*a bigger server*) → nowhere, deliberately (the owner, 2026-12-23: *"I dont want
  anything in there about a bigger server"*).
- **The other offices on the page** (the Guild Master, the Sergeant at Arms…) → their body's calendar inside the game
  only (the owner).
- **The inference write path, accrual, the chart by office** → budget-slate's open questions; the first books are hand
  kept on a cash basis.
- **The Make Worldcrafting row and Play's Raising line** → demand-slate § 6d and capital-allocation-slate § 5b.
- **Following a person's calendar** → nowhere: a person's calendar is private.

## Placement

- **The page, the age question, the policies' pages**: the client and the public read beside it — the platform. A
  private copy of the game wants a front door with an age question and its own policies, so the mechanism is kernel;
  the **text** of the policies and the books are this instance's.
- **The books**: outside the fiction (budget-slate guardrails): dollars never touch the game's ledger, no theming, no
  new collection. The journal and its export live in the repo; this instance's journal is content of this instance.
- **Demand**: a read over the shipped boards — kernel (any copy with a board has demand).
- **The public calendar and follow**: the calendar is kernel; a body's calendar is derived from its own elections, so a
  second body needs no code.
- **The floor in wall time**: kernel (the floor is).

## Collisions

- **Forums and chat (!916, build-1, open)**: release bodies become rich and render per reader — the page shows headlines
  only, so nothing to do; `forum follow` sets the grammar `calendar follow` matches; the login digest and the notice
  layer are where a future reminder would ride (not here).
- **Sanitation (!918, build-4, open)**: adds a cleaner seat (an opening — not shown) and two supply lines to the bar
  (more Buying lines — shown). Edits the same arrival block as forums; this build does not touch arrival.
- **Cultures (build-2, requirements)**: no overlap.
- **Dave's Bar's works board**: every Play line at launch comes from here. Its bounties name an importer
  (`--from <supplier>`), which is what makes *imported today* true.
- **The Moderators' Guild's election and the Compact's Speaker elections**: both move to wall time and both appear on
  their body's calendar.
- **The Office of the Prime Minister's calendar and the show's program**: they stay where they are; following reads them
  in place.
- **The capital terms page (`?terms`)**: keeps its name; the new pages are named so they cannot be confused with it.

## The surface

### The command sheet

| command | what it does |
|---|---|
| `calendar follow <path>` | follow a public calendar: an organization's, a program's or a body's, by its path (the same path `--as` takes) |
| `calendar unfollow <path>` | stop following one, defaults included |
| `calendar` | unchanged, plus the followed calendars' next entries merged in (read-only, marked by whose), and one closing line naming what you follow |
| `calendar --as <body path>` | **newly answers for a body**: its elections' dates, derived (read-only — `calendar add --as <body>` is refused) |

No new verb. The floor's commands are unchanged; their **deadline words** change (below).

### How a person gets the verb

`calendar` is the calendar app every person already has (installed at creation); `follow` and `unfollow` are its
subcommands, so everyone has them everywhere. The age question and the pages need no verb.

### The transcript

**The age question** — shown when a visitor presses any sign-in button or *Look around as a guest*, before anything else
happens (a modal on the front page):

```
Before you come in
What year were you born?   [ year ▾ ]   [ month ▾ ]
                                   [ Continue ]
We keep only whether you are 13 or older.  Terms of use · Privacy
```

- 13 or older → the sign-in (or guest entry) carries on; the browser remembers the answer, so the visitor is not asked
  again on this device.
- Under 13 → *"Sorry — you need to be 13 or older to play Saxonberg."* and nothing else; nothing is sent to the server,
  and the browser remembers the refusal so the question cannot simply be answered again (the page shows the same line
  on return).
- An account first created after this build is marked *said 13 or older* at creation; an account that existed before
  is asked once, before character select, the same question (under 13 there: the account is closed and its data
  deleted, as the terms say).

**The pages** — `?terms-of-use` and `?privacy` render the two policies in the page's own type, with a *Back* link; the
footer always shows **Terms of use** and **Privacy** (beside *Capital terms*). The `front.privacyUrl` setting is retired
in favor of the page.

**Play — The world needs** (the Play chamber, under its sentence):

```
THE WORLD NEEDS — work and goods nobody here is supplying yet
Buying · Gin, 4 bottles · Dave's Bar · 10z a bottle · imported today · how it's made →
Buying · Limes, 30 · Dave's Bar · 1z each · imported today
Gig · Deliver a crate of glass to Market Street · the works board · pays 6z
```

(Sample lines and figures, here and below — the page reads them.)

- At most three lines, ranked by money waiting (pay × quantity still wanted), longest-open breaking a tie.
- **Buying** = an open supply gig; **Gig** = any other open gig (delivery, watch, clean). Openings never appear.
- *imported today* only when the gig names an importer; *how it's made →* only when the wiki has a page for that good.
- Where = the business that posted it (else the board's place). Pays = the reward, per unit for a supply gig.
- Only public boards count (a board with an audience is skipped); a claimed or expired gig is not shown.
- **Empty** → the block does not render; Play shows its sentence alone.

**Fund** (under its sentence, above the Capital House line):

```
Running costs   $236 last month
Raised          $0 so far
The Capital House — 0 capital · 3 members
```

- **Running costs**: everything spent in the last complete month in the books, whoever paid it — one total, no line
  items.
- **Raised**: support from other people since the books began (`Income:Support:*` — Twitch, YouTube, Kick), a running
  total; never the founder's own money, never who gave it.
- No books → both lines absent; the Capital House line stays. No support button, no proposals, no target.

**Make** — the shipped hiring hall becomes **one line** while the guild's ad is open (the owner: *"a fine line between
teasing them with the complexity but not going over the top"*):

```
Moderators' Guild — accepting moderators · apply to join →
```

Who hires from the guild, seats filled and pay stay inside the game. No open ad → the line is absent.

**Latest — the weekly notes** — a release's headline is its summary; every Latest headline (and every archive row)
opens **that release's own public page**, `?release=<n>`, with its full body:

```
FROM THE OFFICE OF THE PRIME MINISTER
Dec 26   Week 2026.52 — the age question, the Compact's books, Speakers on the calendar
Dec 19   …
Every notice, in the archive →
```

The weekly post is the Office's (`press post "<summary>" --body "<the full notes>" --kind changelog --as
/compact/executive/organization/prime-minister`), drafted by `tools/release-notes` and driven through a **`notes`
skill**: draft → the owner edits → post as the Office → commit the copy to `docs/releases/<week>.md`.

**Coming up** (sample):

```
COMING UP
Sat, Jan 2 · 10:00 AM      The Bobalu Show
Tue, Jan 12 · 6:00 PM      Election · Speaker of the Capital House — the vote closes
To be set                  Elections · Speakers of the Labor and Consumer Houses
```

- **The show**: one weekly entry on its program, **Saturdays 10:00 AM Pacific** (America/Los_Angeles, so it stays 10 AM
  across daylight saving) — the owner's time, set by this build as the show's entry.
- **The Compact's Speakers only** reach the front page. While a house's seat is vacant and nothing is dated, its
  election joins **one** undated row — *To be set · Elections · Speakers of the …* naming every such house (today all
  three: *the Capital, Labor and Consumer Houses*). When a house's vote opens, it leaves that row for its own dated row.
- Every other body's election (the Guild Master…) and every other office stays off the page — on its body's calendar
  inside the game.
- At most four rows; dated rows first, the undated row last.

**In the game**:

```
> calendar follow /guild/moderators
You follow the Moderators' Guild's calendar.

> calendar follow /guild/moderators
You already follow the Moderators' Guild's calendar.

> calendar follow /world/lounge
That keeps no calendar you can follow.

> calendar unfollow /compact/legislature
You no longer follow the Compact's calendar.

> calendar unfollow /compact/legislature
You don't follow the Compact's calendar.

> calendar
Now: 14:20, Fourday the 4th of Arienle.
  Sunset in about 1 hour 25 minutes.
  Your entries:
    Sat 2027-01-09 10:00 America/Los_Angeles: The Bobalu Show — the show  (in about 2 days)
    Tue 2027-01-12 18:00 America/Los_Angeles: Speaker of the Capital House — the vote closes — the Compact  (in about 5 days)
    Fiveday, 4 Arienle 1 23:20: stitches out [7Hk2pQ9x]  (in about 2 hours)
  You follow: the Compact, the Office of the Prime Minister, the Bobalu Show.

> calendar --as /compact/legislature
The Compact's calendar:
  Speaker of the Capital House — the vote opened Mon 2027-01-05 18:00; closes Tue 2027-01-12 18:00 (America/Los_Angeles)
  Speaker of the Labor House — nominations open

> calendar add 2027-02-01 Founding day --as /compact/legislature
The Compact's calendar is kept by its elections; nothing can be added to it.
```

(⚠ The exact `calendar` entry layout is quoted from the shipped day ahead; only the followed rows' *— whose* suffix and
the *You follow:* line are new. Times are shown in the reader's own zone where the client knows it, else in the
entry's.)

**The floor's deadlines** — every `until …` in the floor's lines becomes a real date and time:

```
> election capital
Speaker of the Capital House — nominations closed Mon Jan 5, 6:00 PM. The vote is open until Tue Jan 12, 6:00 PM.
> election vote capital Wren
Your ballot: 1. Wren. You can change it until Tue Jan 12, 6:00 PM. It is secret; …
```

(*was*: a game date — *until Fiveday the 11th of Arienle*.) The same for the PM's window on a passed bill, a count's
self-certification and the lapses.

### What others see

None in the game (following is private; the floor's room lines are unchanged except their dates). The front page is what
every visitor sees.

### Names

**The world needs** (Play's block, as designed) · **Buying** / **Gig** · *imported today* · *how it's made* · **Pay for
itself** / **Then** · **Coming up** · *To be set* · **Terms of use** / **Privacy** (the footer and the pages) ·
**Capital terms** (unchanged) · *follow* / *unfollow* (as forums) · a body's calendar is called by the body's name
(*the Compact's calendar*, *the Moderators' Guild's calendar*).

### Defaults and settings

- ⭐ **Everyone follows, by default, exactly what Coming up shows**: the front page's publishers (today the Office of the
  Prime Minister), the Compact (`/compact/legislature`) and the featured show. A default follow can be unfollowed and
  stays unfollowed. When the front page stocks a new publisher or features a new show, players follow it unless they
  unfollowed it before.
- The floor's window settings keep their values and now mean **real** seconds (a 7-day vote is 7 real days).
- `front.privacyUrl` retires (the page replaces it).

### Costs and who may

- Following is free; anyone may follow any calendar an organization, program or body keeps; a body's calendar is public
  where the body is (the Guild's is readable by anyone, as its elections are).
- **Nobody can write a body's calendar** — it is derived.
- **The books are written only by merging the journal** (code review — *the books get code review*). The owner drives a
  `books` skill: *book the AWS invoice*, *book the Twitch payout*.

### What happens on its own

- A body's calendar changes **when its elections do**: nominations opening (a seat falls vacant), the vote opening (the
  closing count certifies), the vote closing, a runoff, a reopening. Nothing is copied, so nothing drifts.
- **The default follows** apply at a player's first `calendar` read after the build, and whenever the page's publishers
  or featured show change.
- The floor's deadlines fire at **real** times: the first read at or after the real instant acts, as today with game
  time. ⚠ A deadline that passes while the server is down acts at the first read after it is back up.
- Play's lines change as gigs are posted, claimed, fulfilled or expire; Fund's figures change when a merged journal does.

### The law's notes

- The **Rules of the Floor** windows (legislature settings) are still the PM's `config` until enacted; their unit
  becomes real time. If the compact-law pack's text names a window in game days, it gains *real*. (The plan checks.)
- **Art. I §2**: Fund shows what it costs to run and that support arrived; it buys nothing — Fund never names who
  paid.

### Who carries it

The age answer: accounts only (an NPC has no account). Follows: every played person (a player's body of record); an NPC
follows nothing (no reason to plan; it would be a field every NPC carries empty). A shade or wire body reads its body's
follows (the calendar's fork question stays the slate's).

### The author's surface

- **An author opening an election in a new body gets its calendar for nothing** — a body with elections has a calendar.
- **The books**: the journal's format and chart, documented in the `books` skill.

### The examples it ships

- **The bar's supply bounties** are Play's first lines — the story the demand slate tells: *sell it to Dave instead of the
  import* (lens 3b: a blacksmith-shaped hole a stranger can see).
- **The first books**: December's real costs, the owner's; support $0.
- **The first weekly notes**: this build's own week, posted by the Office.
- **The show's entry**: Saturdays 10:00 AM Pacific.
- **The Speaker elections and the Guild Master's**: the first entries on a body's calendar.

### The screen

The page as it ships, plus Play's block under Play's sentence, Fund's two figures above the Capital House line, election rows in
Coming up, two footer links, the age modal, and two policy pages, a release page, and Make's one moderators line. Phone order unchanged.

## Surface decisions

1. **The age question is a neutral year-and-month question, asked before any sign-in or guest entry** (the owner chose
   *before sign-in and guest*; neutral wording is the regulator's advice for an age screen, so the cutoff is not
   hinted). Only *13 or older* is kept; a refusal is remembered in the browser and sends nothing to the server.
2. **Post the drafts as they stand** (the owner): the two policies render from `docs/policies/` and take effect when the
   build is live; the owner may edit the text before merge.
3. **Fund shows running costs and capital raised, from the books** (the owner: *"just post our expenses and show how
   much capital we've raised"*; *raised* a running total). The books ride this build: beancount journal, generated
   export, a lint that the export is current, the page's read, and the `books` skill — budget-slate's architecture.
   No proposals.
4. **No more news** (the owner).
5. **Play shows gigs only**, from public boards, ranked by money waiting (demand-slate § 6, 6b, 6c).
6. **Elections are derived on read onto their body's calendar** and never written (personal-calendar-slate § 1).
7. **Every floor deadline is real time** (personal-calendar-slate § 2): the closing is fixed as a real instant when it
   opens.
8a. **The weekly notes**: each is a release whose body is the full notes; its headline is the summary; the front page
   links every headline to the release's own public page (the owner chose this over a wiki page). A `notes` skill makes
   the weekly post one ask.
8b. **The calendar is the front page's marketing** (the owner): the show, and the Compact's three Speakers — one undated
   row until a vote is dated. Nothing else from the floor reaches the page.
8c. **Make's moderator block is one line** (the owner).
8. **Default follows = what Coming up shows** (lens 2: one rule an author can predict — a player's calendar and the
   public page agree).

## Lens pass

1. **Pedagogy** — Play's lines teach import substitution with a real price (*sell it to Dave instead*); Fund teaches
   that a commons has costs; real deadlines make the floor a thing you can plan for — civics with a date. *(grain)*
2. **Expression** — a new body gets a calendar with no code; any board's gigs surface on the page with no code; the
   books are a text file. *(invariant: derived, never authored twice)*
3. **3a Immersion** — the page and the books are outside the fiction by design; the floor's dates in real time are
   civic, not fictional — the fiction's clock is untouched. **3b Participation** — the page shows the holes a stranger
   could fill; the calendar lets them turn up to vote.
4. **Values** — honesty is the rule (*real or absent*); the age gate protects children and keeps nothing it does not
   need; Fund never names payers; the founder's money is not shown as support. *(invariant)*
5. **Continuity** — a board in any epoch is a board; a body in any epoch has elections. Nothing here is epoch-bound.
6. **Economy** — the demand shown is the bar's real spending; the books are dollars and never touch zorkmids. *(invariant)*
7. **Governance** — deadlines a person can plan around are a precondition of a fair vote; the books are written by
   review, and later by the budget committee's bill — the pen moves, the page does not.

## The drive

### Blocking drive

| # | pace | how | step and what is seen |
|---|---|---|---|
| 1 | instant | player | Fresh browser: the front page renders; footer shows **Terms of use**, **Privacy**, **Capital terms**. |
| 2 | instant | player | Open **Terms of use** and **Privacy**: each renders the policy; *Back* returns. |
| 3 | instant | player | Press *Look around as a guest*: the age question appears before anything else. |
| 4 | instant | player | Answer a year making the visitor 12: the refusal line; no guest is created (the live count is unchanged). Reload: the refusal shows again, no question. |
| 5 | instant | player | Fresh browser, press *Sign in with Google* (dev login): the age question; answer 13+: sign-in proceeds; the new account is marked 13+. |
| 6 | instant | player | Sign out, sign in again from the same browser: no question. |
| 7 | instant | staged | An account made before the build (no mark) signs in: asked once before character select; 13+ continues. |
| 8 | instant | staged | Same, answering under 13: the account is closed and its characters gone; signing in again starts fresh at the question. |
| 9 | instant | player | A new character arrives: `inventory`/`look` shows the bound phone; `chat` posts a line from it. |
| 10 | instant | player | Front page, no open gigs on public boards: Play shows its sentence alone. |
| 11 | short | player | Let the bar's head bartender post its restock bounties (an hour): the front page's Play shows up to three **Buying** lines from Dave's Bar, ranked by money waiting, *imported today*. |
| 12 | instant | player | A player posts a delivery gig paying more than any bounty on the works board: it heads Play as a **Gig** line. |
| 13 | instant | player | The player claims it: it leaves Play. A gig on the members-only board never appears. |
| 14 | instant | staged | A gig past its expiry: not shown. |
| 15 | instant | staged | The journal holds December's costs and no support: Fund shows *Running costs $… last month* and *Raised $0 so far*. |
| 16 | instant | staged | A Twitch support line and a founder equity line booked: *Raised* grows by the support only. The export stale against the journal: the lint fails. |
| 16a | instant | player | The Moderators' Guild's ad open: Make shows *Moderators' Guild — accepting moderators · apply to join →*; it opens `job ad` after sign-in. Ad closed: the line is gone. |
| 16b | instant | player | The Office posts this week's notes (`press post … --kind changelog`): the summary heads Latest; clicking it opens the release's public page with the full notes, signed out. |
| 17 | instant | player | Fresh character: `calendar` lists the Office's and the show's entries and *You follow: the Compact, the Office of the Prime Minister, the Bobalu Show.* |
| 18 | instant | player | `calendar follow /guild/moderators` → *You follow…*; again → *You already follow…*; `calendar follow /world/lounge` → refused. |
| 19 | instant | player | `calendar unfollow /compact/legislature` → its entries leave `calendar`; again → *You don't follow…*. |
| 19a | instant | player | Front page: Coming up shows *Sat · 10:00 AM · The Bobalu Show* in the visitor's zone, and one row *To be set · Elections · Speakers of the Capital, Labor and Consumer Houses*. |
| 20 | instant | player | A Capital House member stands for Speaker: `calendar --as /compact/legislature` shows *nominations open*; the front page's undated row is unchanged. |
| 21 | instant | player | The house's closing count carries and certifies (staged standing): the vote opens; its closing shows as a real date 7 real days ahead — on the body's calendar, in followers' `calendar`, on Coming up as its own dated row (the undated row now names the Labor and Consumer Houses only), and in `election capital`'s *until*. |
| 22 | instant | player | `election vote capital <name>`: the ballot line's *until* is the same real date. |
| 23 | instant | staged | Advance the **game** clock 30 game days: the vote is still open. |
| 24 | instant | staged | Move real time past the closing (the staged wall clock): the next read counts it; the Speaker is seated; the election leaves the calendars. |
| 25 | instant | staged | A bill passes the houses: the PM's window reads *until* a real date 7 real days out; game-clock jumps do not end it. |
| 26 | instant | player | `calendar add 2027-02-01 x --as /compact/legislature` → refused as derived. |
| 27 | instant | staged | **Restart** the world: follows, unfollows, the open election's real closing, the age mark and Play's lines all read back the same. |
| 28 | instant | player | The Moderators' Guild's Guild Master election: on `/guild/moderators`'s calendar for a follower, not for a non-follower, and never on the front page. |
| 29 | instant | player | Phone width: sign-in and the show first; Play, Fund, Latest and Coming up below, as designed. |

### Soak drive

| # | pace | step |
|---|---|---|
| S1 | span | A Speaker election run end to end on real days across a nightly restart: the vote closes at its real instant (the first read after it), the seating happens once. |
| S2 | span | A week of the bar's restocking: Play's lines track the board (posted, fulfilled, re-posted), never stale for long. |

## Acceptance criteria

- A visitor who says they are under 13 sees one refusal line, nothing is created, and returning on that browser shows
  the refusal again.
- Every account made after the build is marked 13 or older; every older account is asked once.
- The terms of use and the privacy policy are readable from the front page by anyone, and the footer always links them.
- Play shows only open, unexpired gigs from public boards, at most three, ranked by money waiting, each with kind, what,
  where and pay; nothing when there are none.
- Fund shows last complete month's running costs and the support raised from others so far, from the books; absent
  without books; never a proposal or a payer.
- Every weekly release has a public page with its full notes, opened from its Latest headline; the week's notes are
  posted by the Office.
- Make shows one moderators' line while the guild's ad is open, and nothing else about hiring.
- The show's Saturday 10 AM Pacific entry is on Coming up and in every player's `calendar`.
- An election's next dated step appears on its body's calendar and in its followers' `calendar` at a real date; on the
  front page only the Compact's Speakers appear — dated when a vote is open, otherwise one *To be set* row naming every
  vacant house.
- Every floor deadline a person reads is a real date and time, and none ends because the game clock jumped.
- A new player follows the Compact's, the Office's and the show's calendars without doing anything; `follow`/`unfollow`
  work on any public calendar and survive a restart.
- The starter phone posts to `chat` on a new character's first minute.

## Cross-references

- [front-page-slate](../slates/client/front-page-slate.md) · [demand-slate](../slates/society/demand-slate.md) ·
  [personal-calendar-slate](../slates/engine/personal-calendar-slate.md) · [budget-slate](../slates/platform/budget-slate.md) ·
  [go-live-slate](../slates/platform/go-live-slate.md)
- [client-shell.md § The front door](../subsystems/client-shell.md) · [calendar.md](../subsystems/calendar.md) ·
  [floor.md](../subsystems/floor.md) · [votes.md](../subsystems/votes.md) · [contract.md](../subsystems/contract.md) ·
  [press.md](../subsystems/press.md)
- `docs/policies/terms-of-use.md` · `docs/policies/privacy-policy.md` · issue #261
- In flight: forums (!916), sanitation (!918)
