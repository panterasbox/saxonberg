# The front door, the front page and the public calendar — requirements

**Kind:** feature (client + server)
**Leads from:** client — the accepted design leads; the books, the reads behind the page and the floor's move to wall time
are the server half (their first consumer is this page).
**Scope estimate:** about 8 waves · about 32 blocking-drive steps · packs: platform, panterasbox-lounge (the bar's
opening stock), saxonberg (the roles' words and pay), compact-law only if a window's law text names game days ·
⚠ **a shared mechanism changes**: the floor's deadlines move from game seconds to wall time, so every bill and election
drive is in the census; and the sign-in route gains a popup form.

**The design is the screen.** The owner accepted it on 2026-12-23: the canvas *Saxonberg front page*
(https://claude.ai/artifact/SkDC6iH2GUCiCKCu5JFb1m) — `Home.dc.html` (the page), `SignIn.dc.html` (the sign-in panel and
the age question), the same page in other states (`HomeBusy`, `HomeFull`, `HomeQuiet`, `PhoneLaunch`, `PhoneBusy`), and
`BuildNotes.dc.html`, which wins where it disagrees with the original brief. Its words are the page's words. Its
figures are examples of live data and are never hard-coded; anything in [brackets] is a placeholder.

The page exists to get people to sign in; everything else on it is a reason to. It teaches the Compact by showing it:
three ways to contribute — **Make** (the Labor House), **Fund** (the Capital House), **Play** (the Consumer House) — each
earning a say in its own house, two of three houses deciding anything, take part in any or all. Every block is real data
or absent. Behind the page this build adds the front door's legal duties (the age question, the terms, the privacy
policy), the Compact's books, a public calendar everyone can follow, and civic deadlines in real time.

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) § *The build list* #3 (the front door's independent half) and
#9; [front-page-slate](../slates/client/front-page-slate.md); [demand-slate](../slates/society/demand-slate.md) § 6;
[personal-calendar-slate](../slates/engine/personal-calendar-slate.md) § *The public calendar*;
[budget-slate](../slates/platform/budget-slate.md) (the first books); issue #261. The brief the design started from:
`docs/design/front-page/launch-brief.md`.

## What already exists

- **The front page** ([client-shell.md § The front door](../subsystems/client-shell.md)): host bar, identity, the
  masthead (the PM's seat holder), the three chambers as sentences, Make's hiring hall, Fund's Capital House line,
  sign-in (Google · Twitch · Kick, each greyed without keys; ordered by where you came from), the guest door, the live
  count, the broadcast tile, Latest (3) beside Coming up (4), the footer, the archive / conduct / moderation-log /
  capital-terms views. One anonymous read feeds it; every block is absent alone.
- **Make's data**: the Moderators' Guild's ad and every seat that hires from it, with its headcount and holders.
- **Fund's data**: every Twitch, YouTube and Kick gift is already a line against the giver's platform identity; an
  account that links that identity owns those lines at once (signing in with it, or Settings' *Link Twitch* / *Link
  Kick* / *Link YouTube*). Nothing totals what no account has linked. **The books do not exist.**
- **Play's data**: every house's open supply orders and every house's open paid seats (R1, the owner: *goods and gigs,
  any house*). Today's orders are Dave's Bar's, on its works board. The head bartender posts one order per short line of the bar's par sheet,
  at the Market Street price — the goods alone; and while any of a house's orders needs fetching from a supplier, the
  house keeps **one courier gig** open beside them, its reward the seat's carriage (3z for the bar), paid to whoever
  brings the goods from the supplier (D83, the owner, 2026-12-25: *"it's all one thing. the goods demand create the
  demand for the courier"*). ⚠ **The rail starts empty** on a fresh world (it is stocked only by
  buying), so the bar cannot serve until someone restocks it; and the restocking runs only once the bar is loaded and
  she is on shift — a fresh local boot posted no order in eight minutes with nobody inside.
- **Account links**, **the starter phone** (bound, in a pocket, on, with Messages), **the calendar** (a person's, a
  publisher's, a program's; `calendar`, `add`, `delete`, `--as`), **the floor** (two bodies; every deadline in game
  seconds), **the press** (the anonymous room, the archive), **the weekly-notes draft tool** (no week posted yet),
  **the policy drafts** (`docs/policies/`, unserved).

**Therefore what is genuinely new here is:** the page as designed; the age question; the policies served; a public page
per notice and the weekly notes posted; the books and Fund's running-costs bar; the unclaimed-standing total; Play's
order lines; the bar's staged opening stock; the roles paid; elections on calendars and Coming up; `calendar follow`; the
floor's deadlines in real time; sign-in in a popup while the broadcast plays.

The reuse ledger for the plan is [front-page-slate § Reuse ledger](../slates/client/front-page-slate.md), plus the rows
this build adds there.

## Goals

- **A stranger understands, in one screen, what Saxonberg is and the three ways to take part**, and signs in.
- **A stranger under 13 is turned away before anything about them is kept**; everyone else is asked once.
- **The terms of use and the privacy policy are in effect** — posted, and linked from the footer and the age question.
- **Make shows the Moderators' Guild taking applications and its roles' open seats**; the roles are paid.
- **Fund shows what the game costs to run against what others have raised**, from the Compact's books, and the Capital
  standing waiting to be claimed.
- **Dave's Bar opens able to serve, a few lines short of par**, so Play shows its open orders from the first minute.
- **Every weekly refresh has public notes**: a dated headline on the page, the full notes on their own page.
- **A visitor sees the next broadcast and the Speakers' elections**; a member can plan to vote, in real time.
- **Every player follows the Compact's, the Office's and the broadcast's calendars without doing anything**, and can
  choose others or drop them.

## Non-goals

- **The new char-gen design, the launch species roster, the starting outfit** → build list #3's other half, after the
  cultures build.
- **The bar's demand trace** (draw tags, derived par, a runners' list) → build list #4.
- **Contributions and build bounties** (Make's "something we need built" rows, *All N bounties*) → beta; the design
  shows them only in the "full" state. ⚠ Nothing at launch mentions them.
- **Spending proposals** → nowhere, deliberately (the owner).
- ~~**Openings at the bar** (a bartender seat, sanitation's cleaner) → nowhere until hiring opens.~~ Superseded by R1
  (*goods and gigs, any house*): any house's open paid seat is one of Play's gigs. ⚠ The bar has none: every bar seat is
  held by its NPC staff (D82, the owner, 2026-12-25).
- **More news on the page** → nowhere (the owner).
- **The stream's still and viewer count** → front-page-slate open 2 (Twitch's terms).
- **Wall-time reminders** → nowhere: calendar.md forbids a wall-clock scheduler.
- **The inference write path, accrual, the chart by office** → budget-slate's open questions; the first books are hand
  kept on a cash basis.
- **Following a person's calendar** → nowhere: a person's calendar is private.
- **Twitch and Kick keys on the live box** (#65) → the owner's, before *Claim yours inside* means anything for them.

## Placement

- **The page, the age question, the popup sign-in, the policy and notice pages**: the client and the public read beside
  it — the platform. A private copy wants a front door with an age question; the **words** of the policies, the books
  and the "What is Saxonberg?" copy are this instance's.
- **The books**: outside the fiction (budget-slate guardrails): dollars never touch the game's ledger, no theming, no new
  collection.
- **Play's read**: every house's open orders, open courier gigs and open paid seats — kernel (any house posts orders,
  its courier gig and hires); no setting names a house or a board.
- **The bar's opening stock**: the lounge pack's bar (an authored opening stock — a second venue authors its own).
- **The roles' words and pay**: the Saxonberg pack's rows.
- **The public calendar, follow, the floor in wall time**: kernel.

## Collisions

- **Forums and chat (!916, open)**: release bodies render per reader — the notice page renders a release the way the
  public archive already does, with nobody acting. `forum follow` sets the grammar `calendar follow` matches.
- **Sanitation (!918, merged)**: two more par lines at the bar (more possible orders). Its cleaner opening is closed —
  Stew holds the one place (D82).
- **Dave's Bar**: every Goods line at launch is its order; it gains an opening stock.
- **The Moderators' Guild and its three employers** (the Constabulary, the Saxonberg Post, the Sergeant at Arms): their
  seat rows gain pay and the design's words.
- **The capital terms page (`?terms`)** keeps its name; the new pages are *Terms of use* and *Privacy*.
- **The Speaker elections and the Guild Master's** move to wall time and appear on their body's calendar; only the
  Speakers reach the page.

## The surface

### The screen

**The design is the screen** (above). Block by block, what each shows, from where, and when it has nothing (the build
notes' table, with the owner's rulings):

| block | shows | from | when there is nothing |
|---|---|---|---|
| **Host bar** | the Pantera's Box mark · *Pantera's Box, running the Saxonberg platform* | static | always |
| **Masthead** | *SAXONBERG* · *Gamified government for digital communities.* · the seat holder's mark (a plain white `@` on black, no glow), their character's name, **Acting Prime Minister** | the PM's seat; *Acting* while the seat rests on the founder default | no holder: the masthead's right side is absent |
| **People inside** | under *Sign in*: *N people inside right now* (*1 person …*), refreshed while the page is open | the live count | **zero**: *Next broadcast Sat, Jan 2, 10 a.m. PST* in its place; never a zero |
| **Broadcast** | the shipped carrier player, top left beside sign-in, *Live now*, *The weekly broadcast from the Acting PM*, *Continue watching inside* | the featured broadcast, while live | offline: no tile; the date is in Coming up |
| **What is Saxonberg?** | the design's two paragraphs, then *Three ways to contribute* and its line | fixed copy | always |
| **Make · The Labor House** | *Help run the community as it grows. The work earns you a say.* · *The Moderators' Guild is taking applications* · *The guild is how you qualify. Once you're in, you can be assigned to one or more of these roles.* · each role: *Constable* · *keeps the peace, for the Constabulary* · *5 open* · *Apply inside* | the guild's ad; each seat that hires from it; open = headcount − holders | ad closed: the house's heading and line only |
| **Fund · The Capital House** | *Help cover what the game costs to run. It earns you a say and buys nothing else.* · *December's running costs* · *estimated* (until booked) · *$0 of about $244* · a bar · **Unclaimed Capital standing** · a bare number · *Donations from Twitch, YouTube and Kick land here until the person who gave signs in.* · *Claim yours inside* | the books: until a month is booked, the current month's estimated running costs; once one is booked, the latest booked month's — against support from other people that month (owner, 2026-12-24). Unclaimed: Fund standing on identities no account has linked | no books: the costs row is absent. Unclaimed **shows 0** (the owner wants people to see it go up) |
| **Play · The Consumer House** | *You get this one just by showing up. You start with some money, a few places to spend it, and a few ways to earn more.* · **Goods**: up to three open orders from any house, highest pay first, each naming its buyer and its pay: *Limes, two bags · Dave's Bar · 4z* (what the goods pay) · *Pays (zorkmids)* heading the figures, once, and no other word about the money · **Gigs**: up to three — first each house's open courier gig as posted, one per house, never one per good: *Courier: whatever needs stocking, from Market Street · Dave's Bar · 3z*; then open paid seats at any house, highest pay first, each naming who is hiring and the seat's pay: *Shop hand · the testbed chandlery · 3 zorkmids a game-hour* (a rate agreed at hire: *the rate is agreed when you're hired*) · *All N goods and jobs* when more are open · *Take an order inside* | every house's open supply orders; every house's open courier gig (open while any of its orders needs fetching from a supplier); every house's open paid seats (the help-wanted sign's openings; a seat hired from a guild is Make's) | a list with nothing in it is absent; both empty: *Take an order inside* only; no house is singled out |
| **From the Office of the Prime Minister** | date and headline, newest first, at most five, each opening its own page; *Every notice* when there are more | the Office's notices, the weekly notes among them | none: absent, Coming up takes the full width |
| **Coming up** | date and event, at most five, undated rows last; *The full calendar* when there are more | the calendars, plus the weekly broadcast (*Saturdays, 10 a.m. Pacific*); while live, the following Saturday | the broadcast always fills one row |
| **Footer** | *Saxonberg is open source, and your community can run its own. Pantera's Box is the game studio that is its main contributor.* · panterasbox.com · Twitch · YouTube · Kick · Source (AGPL) · Conduct code · Moderation log · Capital terms · **Terms of use** · **Privacy** · *Saxonberg 2026.52 · alpha* | static; the version | always |

**Links.** *Apply inside*, *Claim yours inside*, *Take an order inside* and *Continue watching inside* go to the sign-in
panel, never to a form. After sign-in, the person lands on what they clicked where that is cheap: *Apply inside* →
the guild's ad (`job ad`, as today); *Continue watching inside* → the broadcast playing; the others land normally.
*All N …* and *Every notice* / *The full calendar* appear only when a list is longer than what is shown.

**Layout.** On a desktop the sign-in panel stays in view while Make, Fund and Play scroll past. On a phone it comes right
after the masthead, or right after the player when live. The real seal from the repo, not the drawing's redraw. Fonts:
Spectral, Public Sans, IBM Plex Mono (the `@` only).

**Gone from the page:** the hiring hall, the offline broadcast tile, the *X capital · N members* line, *the world is
yours to wander*, *Your characters and what they own are kept*, *Ratification*, *1.0*, *unpaid*.

### The sign-in panel and the age question

- **The shipped buttons and their behavior stay** (*Continue with Google / Twitch / Kick*; a provider without keys stays
  greyed), then *Look around as a guest* and *A guest keeps nothing, and nobody can find them.*, then the alpha line:
  *Saxonberg is in alpha. Your characters and what they own may not carry over to beta.*
- **Sign in first; only a new person is asked** (owner, 2026-12-25). A provider's button signs in. An account that has
  answered goes straight in, on any device, and is never asked again. A person with no account is asked once, in place,
  before the account is made; until they answer, nothing about them is kept.
- **A guest is asked first**, once per browser: there is no account to remember it.
- **The question, in place of the panel:** *What year were you born?*, Year and Month, *Continue*, *We keep only whether
  you are 13 or older. Terms of use · Privacy*.
- **13 or older** → the sign-in runs again and makes the account (or the guest enters). **Someone born in this month 13 years ago counts as under
  13 until the month ends.**
- **Under 13** → *Sorry — you need to be 13 or older to play Saxonberg.* and no way back to the question; the browser
  remembers it, so a return shows the same line. The answer is not sent to the server, and no account is made. The sign-in buttons stay under it (a computer people share): an existing account signs in as anywhere, and anyone new there is refused without being asked; the guest button is gone.
- **Only *13 or older* is stored** — on the account when it is created; an account made before this build is asked once
  before character select (under 13 there: the account is closed and its data deleted, as the terms say).
- **The provider opens in a popup**, so a playing broadcast keeps playing through sign-in; the page continues when the
  popup closes.

### The pages

- **Terms of use** and **Privacy** render `docs/policies/` in the page's type with a *Back* link. The terms gain the
  alpha sentence: *Nothing in alpha is promised to carry over to beta.* `front.privacyUrl` retires.
- **A notice's own page**: its date, *From the Office of the Prime Minister*, its headline and its full body (the weekly
  notes' full text), readable signed out, with *Every notice* back to the archive.

### The command sheet

| command | what it does |
|---|---|
| `calendar follow <path>` | follow a public calendar: an organization's, a program's or a body's, by its path (the same path `--as` takes) |
| `calendar unfollow <path>` | stop following one, defaults included |
| `calendar` | unchanged, plus the followed calendars' next entries merged in (read-only, marked by whose), and one closing line naming what you follow |
| `calendar --as <body path>` | **newly answers for a body**: its elections' dates, derived (read-only — `calendar add --as <body>` is refused) |

No new verb. The floor's commands are unchanged; their **deadline words** change (below). The weekly notes are posted
with the shipped `press post … --kind changelog --as /compact/executive/organization/prime-minister`, driven through a
**`notes` skill** (draft from `tools/release-notes` → the owner edits → post as the Office → commit the copy to
`docs/releases/<week>.md`); the books through a **`books` skill**.

### How a person gets the verb

`calendar` is the calendar app every person already has; `follow` and `unfollow` are its subcommands, so everyone has
them everywhere. Nothing on the page needs a verb.

### The transcript

**In the game**:

```
> calendar follow /guild/moderators
You follow the Moderators' Guild's calendar.

> calendar follow /guild/moderators
You already follow the Moderators' Guild's calendar.

> calendar follow /world/lounge
That keeps no calendar you can follow.

> calendar follow
Follow what? calendar follow <program, body or organization> — e.g. calendar follow the Compact.

> calendar unfollow /compact/legislature
You no longer follow the Compact's calendar.

> calendar unfollow /compact/legislature
You don't follow the Compact's calendar.

> calendar
Now: 14:20, Fourday the 4th of Arienle.
  Sunset in about 1 hour 25 minutes.
  Your entries:
    Sat 2027-01-09 10:00 America/Los_Angeles: The weekly broadcast from the Acting PM  (in about 2 days)
    Tue 2027-01-12 18:00 America/Los_Angeles: Speaker of the Capital House — the vote closes — the Compact  (in about 5 days)
    Fiveday, 4 Arienle 1 23:20: stitches out [7Hk2pQ9x]  (in about 2 hours)
  You follow: the Compact, the Office of the Prime Minister, the weekly broadcast from the Acting PM.

> calendar --as /compact/legislature
The Compact's calendar:
  Speaker of the Capital House — the vote opened Mon 2027-01-05 18:00; closes Tue 2027-01-12 18:00 (America/Los_Angeles)
  Speaker of the Labor House — nominations open

> calendar add 2027-02-01 Founding day --as /compact/legislature
The Compact's calendar is kept by its elections; nobody writes on it.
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

**Make · The Labor House** / **Fund · The Capital House** / **Play · The Consumer House** · **Three ways to contribute** ·
**The weekly broadcast from the Acting PM** · **Acting Prime Minister** · **Unclaimed Capital standing** · *people
inside* · the roles **Constable**, **Moderator**, **Floor deputy** with *keeps the peace, for the Constabulary* · *keeps
the channels, for the Saxonberg Post* · *keeps order on the floor, for the Sergeant at Arms* · **Terms of use** /
**Privacy** · **Capital terms** (unchanged) · *follow* / *unfollow* · a body's calendar by the body's name.

### Defaults and settings

- ⭐ **Everyone follows, by default, the calendars Coming up reads**: the Office of the Prime Minister's, the Compact's
  (`/compact/legislature`) and the featured broadcast's. A default follow can be unfollowed and stays unfollowed. A
  newly stocked publisher or featured broadcast is followed unless unfollowed before.
- **The broadcast's entry**: Saturdays, 10:00 a.m. Pacific (America/Los_Angeles — 10 a.m. across daylight saving),
  set as the program's weekly entry.
- **Play reads every house** (R1): no setting names a board or a house; `front.playBoard` retires.
- **The roles are paid; the rate is negotiable** (the owner): each seat says it pays, and the in-game ad and application
  say *the rate is agreed when you're hired*. The page shows no pay.
- The floor's window settings keep their values and now mean **real** seconds (a 7-day vote is 7 real days).
- `front.privacyUrl` retires.

### Costs and who may

- Following is free; anyone may follow any calendar an organization, program or body keeps; nobody can write a body's
  calendar.
- **The books are written only by merging the journal** (code review). The owner drives the `books` skill.
- **Claiming** is linking the identity the gift came from — shipped; Twitch and Kick need their keys on the live box.

### What happens on its own

- ⭐ **The bar is staged** (the owner): when it has no stock — a fresh or reset world — it is stocked so it can serve
  drinks, but **some lines start below par**, so it needs a few things from Market Street to be fully stocked. Its
  ordering runs without waiting for a visitor, so those orders are on the board from the first minute. **From there it
  follows whatever the economy does** — drinks poured, orders taken and delivered — and a restart keeps the stock it
  had (the bar's goods are kept); it is staged again only when it starts with nothing.
- A body's calendar changes **when its elections do**; nothing is copied, so nothing drifts.
- **The default follows** apply at a player's first `calendar` read, and when the page's publishers or broadcast change.
- The floor's deadlines fire at **real** times: the first read at or after the instant acts. ⚠ One that passes while the
  server is down acts at the first read after it is back.
- **People inside** refreshes while the page is open; Play's lines follow the open orders and seats; Fund's figures follow a merged
  journal and every new gift or link.

### The law's notes

- The **Rules of the Floor** windows are still the PM's `config` until enacted; their unit becomes real time. If the
  compact-law pack names a window in game days, it gains *real*. (The plan checks.)
- **Art. I §2**: Fund shows what it costs to run and that support arrived; it buys nothing; Fund never names who paid.
- **Two houses of three decide** — the page's line matches the floor (two certified houses pass a bill).

### Who carries it

The age answer: accounts only. Follows: every played person; an NPC follows nothing. A wire body reads its body's follows. A shade keeps its body's
follows but cannot read the calendar — the calendar is an app on a carried tuner, so a shade gets the shipped refusal;
its follows return with a body (owner ruling 2026-12-23).

### The author's surface

- A body with elections has a calendar, for nothing.
- The books: the journal's format and chart, in the `books` skill.

### The examples it ships

- **Dave's Bar's orders** — Play's first lines: *sell it to Dave instead of the import* (lens 3b).
- **The Moderators' Guild's three roles** — Make's first lines, paid, rate negotiable.
- **The first books**: December's real costs, the owner's; support $0; unclaimed 0.
- **The first weekly notes**: the owner's headline and date, posted by the Office before launch.
- **The broadcast's entry**: Saturdays 10 a.m. Pacific.
- **The Speakers' elections**: one undated row, *Elections for the Speakers of all three houses. Every seat is vacant.*

## Surface decisions

1. **The accepted design is the page** (the owner, 2026-12-23); the build notes win over the brief.
2. **The age question is neutral** (year and month), asked in the panel once — of a new person after they sign in, of a guest before they enter; only *13 or
   older* is kept; a refusal has no way back.
3. **Post the policy drafts as they stand**, with the alpha sentence added to the terms.
4. **Fund: running costs against support, and unclaimed Capital standing as a bare number** (the owner) — showing 0.
5. **Play is goods and gigs, any house** (the owner, R1, superseding *Play reads Dave's Bar's board*): up to three
   orders and up to three gigs, each naming its house. ⭐ **Two postings** (D83, the owner, 2026-12-25): a goods
   order pays the goods; the house's one courier gig — *whatever it needs stocked*, open while anything needs
   fetching — pays whoever brings the goods from the supplier. Every line is a posting's own terms; nothing is
   derived.
6. **The bar is staged** (the owner): it opens able to serve with a few lines below par, so its orders are on the board
   from the first minute; after that the economy runs it. Staged again only when it starts with nothing (a fresh or
   reset world); a restart keeps its stock.
7. **The roles are paid, rate negotiable** (the owner).
8. **People inside from one person** (the owner); zero shows the next broadcast.
9. **Sign-in in a popup** while the broadcast plays.
10. **Elections are derived onto their body's calendar**; only the Compact's Speakers reach the page, as one undated row
    until a vote is dated.
11. **Every floor deadline is real time.**
12. **Default follows = the calendars Coming up reads.**
13. **The weekly notes**: each a notice whose page holds the full notes; the `notes` skill makes the post one ask.

## Lens pass

1. **Pedagogy** — the page teaches the Compact by its own structure (three houses, two decide); Play's orders teach a
   market with real prices; real deadlines make the floor something you can plan for. *(grain)*
2. **Expression** — a new body gets a calendar with no code; any board can be the page's; the books are a text file.
3. **3a Immersion** — the page and the books are outside the fiction by design; the fiction's clock is untouched.
   **3b Participation** — Play shows a hole a stranger could fill tonight; Make shows paid seats.
4. **Values** — real or absent; the age gate keeps nothing it does not need; Fund never names payers; the founder's
   money is not support. *(invariant)*
5. **Continuity** — a board, a body and a calendar are epoch-free.
6. **Economy** — the orders are the bar's real spending; dollars never touch zorkmids. *(invariant)*
7. **Governance** — deadlines a person can plan around; the books written by review; the page says how the houses
   decide, truly.

## The drive

### Blocking drive

| # | pace | how | step and what is seen |
|---|---|---|---|
| 1 | instant | player | Fresh browser, desktop: the page matches the design's launch state — masthead *Acting Prime Minister*, *What is Saxonberg?*, Make / Fund / Play with their houses, Coming up, the footer with **Terms of use** and **Privacy**. No hiring hall, no offline tile, no *capital · members* line. |
| 2 | instant | player | Nobody connected: under *Sign in*, *Next broadcast Sat, … 10 a.m. PST*; a second browser signs in: within the refresh it reads *1 person inside right now*. |
| 3 | instant | player | Open **Terms of use** and **Privacy**: each renders, the terms with the alpha sentence; *Back* returns. |
| 4 | instant | player | Press *Look around as a guest*: the panel becomes the age question in place. |
| 5 | instant | player | A year and month making the visitor 12: the refusal, no way back; no guest made (the count unchanged). Reload: the refusal again. |
| 6 | instant | player | Fresh browser; born this month 13 years ago: refused. Born last month 13 years ago: proceeds. |
| 7 | instant | player | Fresh browser, *Continue with Google*, a new person: the sign-in popup, then the age question in place; 13+: the popup again, and the new account is marked 13+. Sign out and in again, and sign in from a second fresh browser: no question. |
| 8 | instant | staged | An account from before the build signs in: asked once before character select; under 13 there: the account is closed and its characters gone. |
| 9 | instant | player | A new character arrives: the bound phone in a pocket; `chat` posts from it. |
| 10 | instant | staged | **Fresh deploy (reset), nobody visits**: within a few minutes Play's *Goods* shows three orders, highest pay first, each naming *Dave's Bar* and what the goods pay (30z · 20z · 4z); *Gigs* leads with the bar's one courier gig, *Courier: whatever needs stocking, from Market Street · Dave's Bar · 3z*. A player walks into the bar and orders a drink: it is served (the bar can serve). |
| 10a | instant | staged | Restart: the bar's stock and its open orders read back as they were — not restaged. |
| 11 | instant | player | A player brings the top order's goods from Market Street and turns it in (`job complete`): paid the goods and the courier gig's 3z in one; the order leaves Play, the next one moves up, and the courier gig stays while anything is still to fetch. |
| 12 | instant | staged | No open orders at any house: Play's *Goods* list is absent and no courier gig is open; with no open paid seat either, Play shows its heading, line and *Take an order inside* only. |
| 13 | instant | player | Make: *The Moderators' Guild is taking applications*, the three roles with their open counts. A role filled by appointment: its count falls by one. The guild's ad closed: heading and line only. |
| 14 | instant | player | *Apply inside*, signed out: the panel; after sign-in and arrival, the guild's ad opens. |
| 15 | instant | player | Inside: the guild's ad and a role's application say the role is paid and the rate is agreed on hire. |
| 16 | instant | staged | In December, nothing booked: Fund shows *December's running costs · estimated · $0 of about $244* and an empty bar. A month booked: *estimated* goes, and the month after, Fund still shows the booked month, not the new month's estimate. A Twitch support line: the bar fills by that share. A founder line: nothing changes. |
| 17 | instant | staged | The export stale against the journal: the books' check fails. |
| 18 | instant | staged | A Twitch gift from an unlinked identity: *Unclaimed Capital standing* rises by its units. The account that links that identity: the total falls by the same; that account's standing rises. |
| 19 | instant | player | No gifts: *Unclaimed Capital standing 0*. |
| 20 | instant | player | The Office posts the week's notes (`press post … --kind changelog`): a dated headline heads *From the Office of the Prime Minister*; clicking it, signed out, opens its page with the full notes. Six notices: five shown and *Every notice*. No notices: the block absent, Coming up full width. |
| 21 | instant | player | Coming up: *Sat, … · The weekly broadcast from the Acting PM, 10 a.m. PST* and *To be set · Elections for the Speakers of all three houses. Every seat is vacant.* |
| 22 | instant | staged | The broadcast goes live: the player top left, *Live now*; Coming up's broadcast row reads the following Saturday; *Continue watching inside* → after sign-in in the popup the broadcast is still playing and plays inside. |
| 23 | instant | player | Fresh character: `calendar` lists the broadcast's and the Office's entries and *You follow: the Compact, the Office of the Prime Minister, the weekly broadcast from the Acting PM.* |
| 24 | instant | player | `calendar follow /guild/moderators` → *You follow…*; again → *You already follow…*; `calendar follow /world/lounge` → refused. `calendar unfollow /compact/legislature` → its entries leave; again → *You don't follow…*. |
| 25 | instant | player | A Capital House member stands for Speaker: `calendar --as /compact/legislature` shows *nominations open*; the page's undated row is unchanged. |
| 26 | instant | player | The house's closing count certifies (staged standing): the vote opens with a closing 7 **real** days out — on the body's calendar, in followers' `calendar`, on Coming up as its own dated row (the undated row now names the other two houses), and in `election capital`'s *until*. `election vote capital <name>`: the same date. |
| 27 | instant | staged | Advance the **game** clock 30 days: the vote is still open. Move **real** time past the closing (staged wall clock): the next read counts it and seats the Speaker; the election leaves the calendars. |
| 28 | instant | staged | A bill passes two houses: the PM's window reads *until* a real date 7 real days out; game-clock jumps do not end it. |
| 29 | instant | player | `calendar add 2027-02-01 x --as /compact/legislature` → refused as derived. The Guild Master's election: on the Guild's calendar for a follower, never on the page. |
| 30 | instant | staged | **Restart**: follows, unfollows, an open vote's real closing, the age mark, the orders, the unclaimed total and Fund's figures read back the same. |
| 31 | instant | player | Phone width, offline: the masthead, then sign-in, then Make / Fund / Play, then the news and Coming up. Live: the player, then sign-in. Desktop: the sign-in panel stays in view while the houses scroll past. |
| 32 | instant | player | Every page state the design draws (quiet, busy, full, phone launch, phone busy) matches it, with live data in place of its examples. |

### Soak drive

| # | pace | step |
|---|---|---|
| S1 | span | A Speaker election run end to end on real days across a nightly restart: the vote closes at its real instant, the seating happens once. |
| S2 | span | A week of the bar's restocking: Play's Goods track the board (posted, taken, re-posted), never stale for long. |

## Acceptance criteria

- The page matches the accepted design in every drawn state, with live data in place of its examples, and every block is
  real or absent.
- A visitor who gives an age under 13 sees one refusal line, nothing is created, and returning on that browser shows the
  refusal again; someone born this month 13 years ago is refused until the month ends.
- Every account made after the build is marked 13 or older; every older account is asked once.
- Terms of use and Privacy are readable from the page by anyone; the terms carry the alpha sentence.
- After a fresh deploy Dave's Bar can serve drinks at once, and within minutes, with nobody visiting, Play's Goods shows up
  to three of its open orders, highest pay first, each naming the bar and what the goods pay; a restart keeps its stock
  and orders. Play's Gigs shows each house's one open courier gig as posted, then any house's open paid seats; neither
  list singles out a house (R1). Goods from the supplier pay the order and the courier gig; goods that came another
  way pay the order alone, and with nothing left to stock the courier gig closes (D83). No bar seat is open to a
  player (D82).
- Make shows the guild taking applications and each role's open seats; the roles are paid, rate agreed on hire.
- Fund shows the current month's estimated running costs until a month is booked, then the latest booked month's, against support from others, and the unclaimed
  Capital standing total, 0 included; claiming by linking moves a gift's standing out of the total.
- Every notice has a public page; the weekly notes are posted by the Office.
- Coming up always shows the next broadcast; the Speakers' elections show undated until a vote is dated, then dated in
  real time; no other office reaches the page.
- Every floor deadline a person reads is a real date and time, and none ends because the game clock jumped.
- A new player follows the Compact's, the Office's and the broadcast's calendars without doing anything; follow and
  unfollow work on any public calendar and survive a restart.
- Signing in opens the provider in a popup, and a playing broadcast keeps playing.

## Cross-references

- The design: https://claude.ai/artifact/SkDC6iH2GUCiCKCu5JFb1m (`BuildNotes`, `Home`, `SignIn` and the state frames) ·
  `docs/design/front-page/launch-brief.md`
- [front-page-slate](../slates/client/front-page-slate.md) · [demand-slate](../slates/society/demand-slate.md) ·
  [personal-calendar-slate](../slates/engine/personal-calendar-slate.md) · [budget-slate](../slates/platform/budget-slate.md) ·
  [go-live-slate](../slates/platform/go-live-slate.md)
- [client-shell.md § The front door](../subsystems/client-shell.md) · [calendar.md](../subsystems/calendar.md) ·
  [floor.md](../subsystems/floor.md) · [standing-ledger.md](../subsystems/standing-ledger.md) ·
  [contract.md](../subsystems/contract.md) · [press.md](../subsystems/press.md) · [employment.md](../subsystems/employment.md)
- `docs/policies/terms-of-use.md` · `docs/policies/privacy-policy.md` · issue #261 · #65
- In flight: forums (!916), sanitation (!918)
