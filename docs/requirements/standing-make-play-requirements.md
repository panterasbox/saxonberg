# Standing — Make and Play — requirements

**Kind:** feature
**Leads from:** kernel (first consumers: the alpha's own content — the lounge, Dave's Bar, Market Street, Saxonberg — and
its four moderation roles)
**Scope estimate:** ~8 waves · ~18 blocking-drive steps · packs: platform, compact-law, morality-commons, the lounge
(renamed), the account/auth surface · ⚠ **a shared mechanism changes** — the standing ledger every chamber writes, and the
Labor House's count — so the plan owes a consumer census of both.

> **Status: DRAFT — the surface (command sheet, transcript) is for the owner to read before `/plan`.**

Go-live build list #7 ([go-live-slate](../slates/platform/go-live-slate.md) § *The build list*). Fund (capital) already
runs. This build makes the other two chambers **earn**: **Make** pays the people who built what is played — a fixed weekly
rate per unit of play — content and code each at their own rate — plus awards the law writes down (the moderator
bounty, executive bounties); **Play** pays fair
dealing — a schedule of tropes written in law, first-visit milestones, and a debt for malign conduct that slows your rise
and never shrinks your voice. Every credit is a line on the one standing ledger, and every line opens as a receipt.

Seeding slates, all **designed**: [labor-standing-slate](../slates/society/labor-standing-slate.md) § 9c ·
[standing-mint-slate](../slates/society/standing-mint-slate.md) Part 14 ·
[moderation-slate](../slates/society/moderation-slate.md) § 25a′ (the chamber is who you work for).

## What already exists

Surveyed 2026-12-15 on master `aff2e211bf` (the plan's Grounding has the paths):

- **The standing ledger** — append-only lines with reversals, an era, terms; **Fund** writes gift lines, **Make** has the
  PM's merit award. **Play has no lines** — only the arrival grant (1 unit, never fades).
- **`standing`** — your bands; `--ledger` (Fund only), `--held`, `terms` (Fund only), `post`/`withdraw` (the
  Receiver-General), `award make` (the PM), `lines`, `reverse` (each chamber's office).
- ⚠ **The labor tap is off** (the floor build, D28): nothing pays Make by play. Its settings and plumbing remain; it only
  ever credited the place's author.
- **Authorship** is recorded only for content saved inside the game. **Pack installs record no author**; nothing reads git.
- **The trope engine** and the morality-commons roster: seven of the alpha schedule's tropes exist (*the Gift*, *the Word
  Kept*, *Tending the Stranger*, *Seeing It Through*, *Making an Acquaintance*, *the Broken Promise*, *the Slight*); a
  trope writes traits, regard and renown — never standing. No trope versions; no same-account rule.
- **Records the design reads:** the moderation record (reports, resolutions, court outcomes, relayed Twitch/YouTube acts),
  the map's first walk into each place, which character is an account's Compact character.
- **The law** — statutes with citable provisions; the Standing Act's schedule holds parameters, but **nothing reads them**
  (the live values come from settings files). Votes Act art. 4 (the double majority, the head floor of 100) is written and
  **uncodified**.
- **The Labor House** counts by standing, with a quorum; no head count.
- **Account links** — Google, Twitch, Kick. **No GitLab link**, no verified emails.

**Therefore what is genuinely new here is:** Make's draw (a rate per unit of play, paid to the authors of the place and the
things used, and of written content read); statutory awards on recorded facts (the moderator bounty, milestones, the
executive bounties); Play's schedule (tropes paying standing, caps, debt, two new tropes); ledger lines for every chamber with
receipts and a public award log; authorship of pack content and code read from git, credited through a GitLab link; the
law's numbers made live; the Labor House's double majority; and the lounge renamed.

## Goals

- **Make runs at alpha by play** — a player spending time in the bar credits the bar's author, every week, automatically.
- **Make's awards run by law** — a moderator who resolves a report earns a fixed bounty, once it stands, without anyone
  awarding it.
- **Play rewards fair dealing** — a gift to another player, a kept runner job, a stranger tended each pay Play standing on
  the schedule's terms; a broken promise records a debt.
- **Each chamber pays who it should** — state and the game's own upkeep earn Make; private work earns Play; one act, one
  chamber.
- **Every credit is explainable** — any line opens as a receipt that says its source, its rule, its act and its reason,
  with the arithmetic, and never reveals another player.
- **The numbers are the law's** — every amount, cap, share and half-life this build uses is read from a statute, and
  nothing else can change it.
- **The Labor House counts heads as well as standing.**
- ⭐ **The probe — laws that pay the code's author** (owner, 2026-12-16): a handful of clauses are bound to the code that
  enforces them; an act records which ran; a binding counts once a test of its clause passes; draw's law share pays those
  clauses' authors, read from git. Its job is **to find good candidates** — the starting four are money conserved in a sale
  (the bar's `order`), a law of nature the bar exercises (drinking or cooling), the Votes Act's double majority, and a
  moderation hold ending itself; the plan tests them and may swap any.
- ⭐ **Executive bounties** (owner, 2026-12-16) — any task the executive needs a human to do: posted on the shipped gig
  board, paid when it settles, the pay **chosen by the posting — Make, zorkmids, or both** (*"either"*); Make from the
  bounty clause capping each task and each week; zorkmids from the treasury by appropriation.
  Whoever takes one works for the state.
- **Fund's founder match and +1 are unchanged** — they ship; only their receipts are new.
- **The lounge is Pantera's Box Lounge.**
- ⭐ **Zorkmids balanced against the bar** (2026-12-16, the owner: *"yes bring it into this build"*) — every authored money
  amount (142 live rows; all read as whole zorkmids) is rebalanced against the owner's anchors — a drink 3z house · 4z
  premium · 1z tip customary; soft drinks and coffee 1z; a bartender ~1z per game-hour plus tips; the Arrival Note 20z; the
  market run 3z plus the fare (daves-bar-slate § *Prices, wages and ordering*). The stale *"(minor units)"* comments go.
  Pricing **by the tier poured** stays build #4's. *(Corrected the same day: the first line here said amounts were stored
  100× small — they are not; `BankingApi.money` converts whole zorkmids.)*

## Non-goals

| not in this build | goes to |
|---|---|
| **Binding code to law, in full** — every clause bound, the binding lint's ratchet, maintainer overrides. ⭐ **A probe is IN** (below); code bound to no clause earns nothing by draw (model B — content and code mint separately) | its own build, once the probe has found the shape (owner, 2026-12-16: *"this is the point of the probe to find good candidates"*) |
| **Discretionary standing** — the founding grant, the PM's bonus, allowance awards | nowhere at alpha (owner, 2026-12-16: *"I don't need any discretionary standing minted right now"*) |
| **Recusal by measured code stake** | with binding code to law |
| **The backtest** before a schedule vote | with the schedule's first amendment |
| **Help read by the helped** — the `thank` emote, channel emotes, *Answering the Question* | build #8, Forums and chat |
| **Zorkmid wages for state seats** | ⚠ open — see *For the owner* |
| **Codification and fix bounties**, jury and clerk pay | their courts and the law-binding build; the award vocabulary admits them by row |
| **Concave weights, sub-chambers** | nowhere, deliberately (labor-standing § 9c *Concentration* item 8) |
| **Renown in the weight** | nowhere — renown stays a public reputation (Part 14 ruling 2) |

## Placement

- **Kernel** — the ledger, draw, statutory awards, the schedule's reading of tropes, receipts, the Labor House's count,
  the law's numbers made live, authorship from git. A private copy of the game wants all of it: it is how any polity on
  the platform measures its chambers; its **numbers** are the polity's own law.
- **compact-law** — the received law: the Standing Act's schedules (Make's two draw rates, the award clauses, Play's
  Schedule C), the Votes Act's art. 4 codified.
- **morality-commons** — the two new trope rows (*Standing a Round*, *Keeping the Peace*). A second polity ships its own
  roster and writes its own schedule.
- **The lounge's pack** — renamed `saxonberg-lounge` → **`panterasbox-lounge`**; the path `/world/lounge` stays.
- **A second venue needs no code**: draw credits any place's author; a second moderation body earns by the chamber of
  whoever it works for, from rows.

## Collisions

- **Fund** — its lines, verbs and terms are unchanged; `--ledger` and `terms` widen to all three chambers.
- **The PM's merit award** (`standing award make`) — ships; no discretionary standing at alpha, so it is **closed** by a
  weekly allowance cap of 0 in law (a later legislature opens it by one parameter).
- **The floor** — the Labor House's count changes; every bill already open keeps counting by the method it opened under.
- **The money audit** (build-3, in flight) — touches the trope matcher's queue; no standing overlap.
- **The MCP** (!886, in review) — adds an agent field to authorship records; an agent's work credits the person behind it
  (already ruled).
- **Species** (build-1) — touches the trope engine's writes; a merge risk only.
- **The tropes slate's ban** — *no trope for moderation acts* forbids writing **character** for enforcing. *Keeping the
  Peace* writes **no trait** — standing only, paid whatever the outcome (attention, never severity).
- **The lounge's name** — the room already reads *Pantera's Box Lounge*; the Locality, the mana main's line, the client's
  breadcrumb and the house rules' title still say *the Lounge*.
- **The participation tap and the `engagement × renown` formula** — retired; Play is the floor, milestones and the
  schedule.

## The surface

### The command sheet

All subcommands of the one noun a person recognizes — `standing`.

| command | who | what |
|---|---|---|
| `standing` | anyone | your three chambers: band **and units** each; Play's **debt**, if any; which character they show on |
| `standing --ledger [--chamber make\|fund\|play]` | anyone | your lines, newest first, every chamber (was Fund only) |
| `standing --held` | anyone | unchanged (Fund) — plus Make credit **held for an unlinked author** |
| **`standing receipt <#line>`** | the line's holder; anyone, for a public line | one line opened: its parts, then the acts behind them (a card in the client) |
| **`standing awards [--chamber make] [--week <date>]`** | anyone | the public award log — every Make award line: clause, act, recipient, amount, scaling |
| `standing terms [make\|fund\|play]` | anyone | a chamber's terms (was Fund only): Fund's posted terms; Make's two draw rates, award clauses and half-life; Play's schedule, caps, floor and debt ceiling — each citing its provision |
| `standing post fund` · `standing withdraw fund` | the Receiver-General | unchanged |
| `standing award make <who> <units> <reason…>` | the PM | unchanged syntax; **refused while the allowance cap is 0** (alpha) |
| `standing lines <who…>` · `standing reverse <line> <reference> <reason…>` | a chamber's office | unchanged for **Fund and Make**; **Play has no office** — no one lists or reverses Play lines but the court |

**Outside `standing`:**

| surface | what |
|---|---|
| **the account page — *Link GitLab*** | a button beside *Link Twitch / Kick*; verified emails on the GitLab account map your git authorship to your Compact character |
| **a bill's count line** (the bill card, the Govern screen) | the Labor House shows both tests: *by standing* and *by head*, and recused ballots with their stake |
| **`config`** | refuses a key the law sets, naming the provision |

### How a person gets the verb

`standing` and every reading subcommand — innate, everywhere (it is shipped and global). `award`, `lines`, `reverse`,
`post`, `withdraw` — the seat (unchanged). The GitLab link — the account page, signed in.

### The transcript

**A newcomer, first minutes** (milestones announce, once each):

```
> look
Pantera's Box Lounge
…
> north
Dave's Bar
…
You've found Dave's Bar.                                   ← the milestone's announcement, once ever (grain)
> standing
Play   emerging  12   — you hold 10 by membership, and 2 from where you've been.
Make   dormant    0
Fund   dormant    0
These are shown on Wren, your Compact character.
```

**A gift, and nothing announced** (repeated deeds never pop up):

```
> give 2z to mara
You give Mara 2z.
Mara has given you nothing in return, and you asked for nothing.   ← the trope's telling (existing), no standing shown
> standing --ledger --chamber play
#p-1184  week of 12-14  the Gift          +2     Schedule C.2 · 1 match
#p-1102  12-15          Dave's Bar found  +2     Standing Act — first walked into Dave's Bar
#p-1101  12-15          membership        +10    Standing Act — first arrival · never fades
```

**A broken promise — debt, announced once:**

```
> job quit 12
You walk away from the run for Dave.
You broke your word to Dave. Your Play standing carries a debt of 3; what you earn next pays it first.
> standing
Play   emerging  12   debt 3 — clears as you earn, or fades on its own.
```

**A receipt — Make's draw, the owner's week:**

```
> standing receipt #m-0007
Draw as content author, week of 12-14 · provisional (alpha)
  1,272 player-buckets touched your content × 10 = 12,720
    Dave's Bar            7,540   754 buckets · 31 players
    Pantera's Box Lounge  3,620
    Market Street         1,120
    the things used          440   (the pint glass, the tea sack, …)
  Credited to Bobalu as the author of record — backfilled from git (commits on the line's card).
  Decay: minted 12,720 · worth 12,720 now (half-life 14 days).
> standing receipt #m-0008
Draw as developer, week of 12-14 · provisional (alpha)
  1,180 player-buckets ran a bound clause × 3 = 3,540, by clause weight:
    Money Act § sale conserves        1,610   your share 100% (git) · verified at 4f2a… by money-sale.law.test
    Votes Act 4.1 the double majority    90   verified
    …
  Clauses with no verified binding earn nothing here — the rest of the code earns through fixes, not draw.
```
*(Never a player's name, never when a single act happened — counts by path and week.)*

**The moderator bounty:**

```
> standing --ledger --chamber make
#m-0031  week of 12-14  moderator bounty  +160  Standing Act — a report resolved and standing · 8 × 20
> standing receipt #m-0031
… 8 reports resolved from your Constabulary seat, each past its challenge window.
… under the weekly cap (400).
```

**A Post moderator — the same work, for a private paper:** the resolution is read by *Keeping the Peace*; it shows as a
Play line (`#p-…  week of 12-14  Keeping the Peace  +9  Schedule C.7 · 3 matches`), never a Make line.

**The award log, public:**

```
> standing awards
Week of 12-14
  moderator bounty   Kestrel   160   8 reports · Standing Act Sched. B.1
  moderator bounty   Juno       60   3 reports
  executive bounty   Wren       50   task #31 settled — "count the lounge's chairs" · Sched. B.2
```

**Refusals:**

```
> standing award make wren 50 the survey
The law allows no merit awards this week (the allowance cap is 0 — Standing Act).
> standing lines mara --chamber play
No office keeps Play standing — it is read from conduct by law. Only the court reverses a Play line.
> config set labor.bucketSeconds 300
labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the law to change it.
> standing receipt #p-0001
That line isn't yours, and Play lines are private.
```

**The empty case:** `standing --ledger --chamber make` with no lines — *"No Make lines yet. Make is earned when players
spend time in what you built, or by an award the law writes down."*

### What others see

- **Nothing** of anyone's Play lines, ever (private, Part 14 receipts 3). No trait anywhere on a receipt.
- **The public award log** — every Make award line.
- **A bill's count line** — both tests, and each recused ballot with its stake (*recused, stake 34%*).
- **Authorship of a path is public** (git's) — the receipt's card names the author of record and the commits.

### Names

*Make* · *Play* · *Fund* (shipped) · **draw as content author** · **draw as developer** · **statutory award** · **the moderator
bounty** · **executive bounty** · **membership** (Play's floor) · **debt** · **milestone** (shown as *"You've found …"*)
· **receipt** · **the award log** · **Schedule C** (Play's tropes) · *Standing a Round* · *Keeping the Peace* ·
**Pantera's Box Lounge** · **`panterasbox-lounge`** (the pack).

### Defaults and settings — every number is the law's (starting values, received law)

| | value | provision |
|---|---|---|
| the week | real time, closing **Saturday 10:00 Pacific** — each week opens with the show, and the show can read last week's numbers (owner, 2026-12-16) | Standing Act |
| draw — content | **10** per player-bucket (10 minutes of one player's activity) touching your content | Standing Act |
| draw — code | **3** per player-bucket that ran a verified clause, split by clause weight | Standing Act |
| executive bounties | the posting's amount, at most 200 a task and 1,000 a week per person | Standing Act |
| the allowance cap | **0** a week (no discretionary standing at alpha) | Standing Act |
| the half-life (Make and Play) | 14 days | Standing Act S.2 |
| the moderator bounty | 20 per report resolved and standing, at most 400 a week | Standing Act |
| Play's floor | **10** on first arrival, never fades (was 1) | Standing Act |
| milestones | Dave's Bar 2 · Market Street 3 · Saxonberg 3 | Standing Act |
| Play's weekly cap, all tropes | 35 | Standing Act |
| Schedule C | the Gift 2/10 · Standing a Round 3/9 · the Word Kept 3/15 · Tending the Stranger 3/12 · Seeing It Through 2/6 · Making an Acquaintance 1/5 · **Keeping the Peace** 3/15 | Schedule C |
| debt | the Broken Promise 3 · the Slight 1 · ceiling 35 | Schedule C |
| the head floor | 100 units of Make | Votes Act 4.2 |
| the recusal threshold | 20% | Votes Act 4.3 |
| bands | **eight words, per chamber** (owner, 2026-12-16: *"more bands is better here, finer granularity"*) — see *The bands* below | Standing Act S.3 |

### The bands (2026-12-16) **[DECIDED — the owner: *"you'll have to figure what makes sense … more bands is better"*]**

`standing` shows each chamber's units **and** a word — the mirror read at a glance. One shared ladder (1 / 5 / 20 / 100)
fit no chamber once the numbers changed, so each chamber has its own — *dormant* and **the same eight words**, spaced roughly evenly on
a log scale and anchored to points a person can recognize:

| word | Play | Make | Fund |
|---|---|---|---|
| dormant | 0 | 0 | 0 |
| nascent | 1 | 1 | 1 |
| emerging | 10 — a newcomer's membership | 30 — half an hour of players in your work | 5 |
| familiar | 15 — membership plus the first places found | 100 — **the head floor** (counts by head in the Labor House) | 10 |
| regular | 25 | 300 | 25 |
| established | 35 — a casual regular's settle point | 1,000 — a moderator at the weekly bounty cap | 50 |
| prominent | 55 | 3,000 | 100 |
| pillar | 80 | 10,000 | 250 |
| luminary | 100 — a fair dealer at the weekly cap | 30,000 | 500 |

Make's anchors use the draw rate (10 a player-bucket: an hour of one player in your work is 60) and the 14-day half-life
(a weekly inflow settles near 2.9 × itself). Fund's units are dollars at the posted rate. Every threshold is a **legal
parameter** (grain) in the Standing Act's schedule.

### The zorkmid rebalance (2026-12-16) **[DECIDED — the owner: *"yes use those values"*]**

Every amount is whole zorkmids (they always were). Against the owner's anchors:

| what | was | becomes |
|---|---|---|
| Dave's Bar — every spirit drink, pint, glass of wine | 3–12 by recipe | **3** (premium 4 arrives with #4's pricing by the bottle poured) |
| Dave's Bar — soft drink, coffee | 3 | **1** |
| bartender wage | 4 a game-hour | **1** |
| the restock run's reward | 30 a line | **3** a run (plus the fare) |
| keg carriage | 2 a litre | **0.05** a litre (3 a keg) |
| the state carter's wage (Market Street) | 5 a game-hour | **1.25** |
| the drilling roustabout's wage | 4 a game-hour | **1** |
| the tariff's reference wage (code default) | 6 | **1.5** |
| default consignment asks (code defaults: cellars, farms, delves, consigns) | 5–10 | scaled to the same ladder by the plan |

**Unchanged, checked:** Market Street's wholesale (a well pour costs ~0.67z, a premium ~1.2z, a pint ~0.3z, a glass of wine
~1z) · the TPA fare 1 + the network fee 1 · Buttonwood's coffee and tea 2 · the Arrival Note 20 · the opening advance 50 ·
the withdrawal caps 500 / 2,000 · the till float 500 · the working-capital cap 5,000 · show moderators 1 a game-hour · every
state seat 0. The law rows that print these values move with them. The stale *"(minor units)"* comments are corrected.

**What it means:** a bartender's 8-game-hour shift (~2 real hours) earns 8z — two or three drinks with tips, *"enough to
drink off shift"*; the bar's payroll falls by three-quarters.

### Costs and who may

Every reading is free and self-only, except the award log and a public line's receipt. No merit awards at alpha (cap 0);
the court reverses Play lines; nobody awards Play. Credit for an unlinked git identity **lapses each
week**, never redistributed; linking is not claimable backward.

### What happens on its own

- **Weekly, at the close:** each author's two draw lines are written (content, developer); statutory awards past their
  window are paid, each under its own cap — no pool, nothing scaled.
- **On a recorded fact:** a milestone (first walk) pays and announces once; a report resolution that stands pays its
  bounty (Make) or *Keeping the Peace* (Play), by the seat it was taken from.
- **On a trope match:** a scheduled trope pays its chooser (never announced) or records a debt (announced once); new
  earnings pay debt first; a reversed record reverses its line.
- **Continuously:** standing and debt fade at the half-life.

### The law's notes

- **Standing Act** — gains Make's shape (the two draw rates, the bounty clauses, the allowance cap, milestones), Play's floor, cap and debt
  ceiling, and **Schedule C**; the participation and renown parameters retire with the formula. Every amount cited by
  provision on every receipt.
- **Votes Act art. 4** — 4.1–4.3 codified (the double majority, the head floor, recusal).
- **The constitution's clarification** — *a chamber's measure is part of its method* — stays [OPEN]; this build writes
  the shape as ordinary received law and records the clarification as owed.
- **The Public Channels Act** — the Post is private (§ 25a′); its arm's-length grant retires.
- **The Constabulary Charter § 5** — the wage stays a parameter at 0 (see *For the owner*).

### The author's surface

An author authors nothing new: content earns draw by being played, whoever owns it; a trope row is expression and pays
only when the schedule adopts its pinned version. A wizard writes law rows (the schedule) through the floor, not by hand.

### Who carries it

Standing is the **account's**, shown on its Compact character. **NPCs earn nothing** and are never a paying counterparty
(a scheduled trope pays only when every counterparty is a player). Animals and constructs carry none.

### The examples it ships

Each is a consumer the next build will copy, so each is content:

| example | the story it tells | lens |
|---|---|---|
| draw crediting Dave's Bar for an evening's play | the people who build what you enjoy are paid by your enjoying it | 6 |
| the moderator bounty for a Constabulary resolution | the state pays attention, never severity | 7 |
| *Keeping the Peace* for a Post moderator | private service is conduct, read by the same law | 4 |
| the Gift, a round stood, a kept runner job | fair dealing between players is what makes a good judge | 4 |
| the Broken Promise's debt | a lapse slows you, never silences you; it fades | 4 |
| *You've found Dave's Bar* | an informed judge has seen where things happen | 1 |
| an executive bounty | the state asks a person for a task, and the law bounds what it may offer | 7 |
| your two draw lines | the platform's developer and the content's author earn on their own terms, even when one person | 6 |

### The screen

The receipt is a card (parts, then acts, then the arithmetic). The bill card's Labor House row shows both tests. The
account page gains *Link GitLab*. No other screen changes.

## Surface decisions

1. **The chamber is who you work for** (moderation § 25a′): the Constabulary and the Sergeant at Arms earn Make; the Post
   earns Play (*Keeping the Peace*); the PM's stream earns Make while the owner holds the seat, Play after.
2. **Draw is morally blind** — it pays use; conduct is Play's.
3. **Written content earns draw; conversation never** — reading a release or a wiki page credits its author.
4. **Units are shown** — the mirror shows you (measurement.md), and each chamber's bands are its own.
5. **Play has no office** — no one lists, awards or reverses a Play line but the court.
6. **Make is a rate per unit of play** (model B) — content and code each mint at their own rate, on their own lines;
   binding code to law in full is its own build, after this build's probe.

## Lens pass

1. **Pedagogy** — the receipt is the syllabus: each line teaches which law paid it and why; *who you work for* teaches the
   public/private line.
2. **Expression** — authors author nothing new to be paid; a roster author's trope pays only by the floor's adoption.
3a. **Immersion** — standing stays out of the fiction's moment: repeated deeds never announce; the trope's telling stays
   diegetic. **3b. Participation** — the floor tunes every number; the Consumer House adopts tropes.
4. **Values** — draw blind, Play conduct-only, nothing subtracts, debt never touches the floor, Play private.
5. **Continuity** — epoch-free; it reads records, not objects.
6. **Economy** — a rate per unit of play: Make grows with real play, authors are not competing for a fixed pie, and
   an incumbent reviewing a newcomer's work loses nothing by approving it.
7. **Governance** — every award names its clause and act; recusal is measured, never declared; the double majority keeps a
   few heavyweights from passing what most laborers oppose.

## The drive

### Blocking drive

Two players (A, B) on separate accounts; B2 an alt on B's account; a Constabulary constable C; a Post moderator P; the
owner's Compact character O, staged with a GitLab link.

| # | step | pace | how |
|---|---|---|---|
| 1 | A arrives; `look` reads **Pantera's Box Lounge**; `standing` shows Play 10 (membership) | instant | player |
| 2 | A walks into Dave's Bar — *"You've found Dave's Bar."* once; walks out and in — nothing | instant | player |
| 3 | A reaches Market Street — its milestone; `standing --ledger --chamber play` shows three lines | instant | player |
| 4 | A gives B 2z — no announcement; A's ledger shows *the Gift*; B's shows nothing | instant | player |
| 5 | B gives B2 2z — pays nothing (same account) | instant | player |
| 6 | A stands a round (gives to three players in one sitting) — *Standing a Round* | instant | player |
| 7 | A takes a runner job and quits — debt 3 announced once; A gives again — the debt is paid first | short | player |
| 8 | C resolves a report from the Constabulary seat; staged past its challenge window — a Make bounty line; the award log shows it | staged | staged |
| 9 | P resolves a report in Help from the Post's seat, past its window — a Play *Keeping the Peace* line, **no** Make line | staged | staged |
| 10 | The court reverses C's resolution — a reversal line cites the bounty | staged | staged |
| 11 | Players spend buckets in the bar and lounge; the week is **closed by a wizard tool** — O's two draw lines (content author, developer); `standing receipt` splits content by path and code by clause, no player named | staged | staged |
| 12 | A pack row authored by an unlinked git identity — its credit **held for an unlinked author** on the receipt; `standing --held` | staged | staged |
| 13 | The executive posts a bounty paying Make and zorkmids; B takes it, it settles — B's Make line and zorkmids, on the award log | short | player |
| 14 | The PM's merit award — refused, the allowance cap is 0 | instant | player |
| 15 | `config set labor.bucketSeconds 300` — refused, citing the provision; `standing terms play` shows Schedule C | instant | player |
| 16 | A Labor House vote: yea by standing, nay by head — fails; the count line shows both tests | staged | staged |
| 17 | B tries `standing receipt` on A's Play line — refused | instant | player |
| 18 | **Restart** — every line, the debt, the milestones' once-ness and the held credit come back; nothing re-announces | short | staged |

### Soak drive

| # | step | pace |
|---|---|---|
| S1 | A real week closes on its own — draw and the statutory awards written without a wizard | span |
| S2 | Two weeks pass — Make and Play standing and A's debt fade at the half-life | span |
| S3 | A second real week — both draw lines written again with no one acting | span |

## Acceptance criteria

1. A player playing in the bar credits the bar's author with Make every week, with no one acting.
2. A moderator in a state seat earns the bounty for a resolution that stands, and loses it when the court reverses it; a
   private seat's resolution earns Play instead, never both.
3. Gifts, a stood round, a kept job and a tended stranger between players pay Play on the schedule's terms and caps;
   nothing pays between one account's characters, or to anyone for an NPC counterparty.
4. A broken promise records a debt, said once; earnings clear it before standing rises; the floor is never touched.
5. Every line opens as a receipt naming its source, its provision, its act and its reason, with the arithmetic — and no
   receipt names another player or shows a trait.
6. Changing any number this build uses is refused anywhere but the law.
7. The Labor House fails a measure that loses either test, and says which.
8. Nobody is told anything when a repeated good deed pays.
9. After a restart, every line, debt and milestone is as it was.
10. The lounge is *Pantera's Box Lounge* everywhere a player reads it.

## For the owner — open before `/plan`

None — the surface is complete for the owner's read.

*Settled 2026-12-16:* **"verified" on a receipt** is worded *"its clause test passed in the suite at <commit>"* (nothing
lands without the suite green); the stronger *this test ran this code* belongs to binding code to law in full · the
deploy needs go to the releases slate's open item, for live-ops and this work together · ⭐ **the meter is parked** ([metering-slate](../slates/society/metering-slate.md), due before beta): alpha
ships a **provisional** meter, marked provisional on every receipt, recording the raw facts (which acts touched which paths
and bound clauses, per player-bucket) any later meter can be computed from · ⭐ **S2 — the moderation record becomes a beat source** (as the bank, chattel, contract and harm
ledgers are): a `resolve` row is the durable beat *Keeping the Peace* reads, reversed by the court's own row; no
`NarrativeApi.occurred` caller is added and the `lint:characterization` ceiling does not move · ⭐ **S1 — a new module category, signed off by the owner**: decorators that bind code to law live in
**`lib/governance/`** (the `law` decorator), not `lib/security/` — binding code to law is not a security concern; CLAUDE.md's
Module Categories table gains the row in the build · ⭐ **pledged standing** (labor-standing-slate § 9c, *Pledged standing*): Make promised is a pledge until
minted or released — bounties, moderation pay awaiting finality, discretionary awards; a ceiling on outstanding pledges per
body (the executive 2,000 at alpha) replaces the allowance share; an opening's `pays` lists zorkmids (escrowed) and Make
(pledged) — F3 · ⭐ **each house cites its counting method from law** (`counts: <provision>` — the Labor House
`votes-act/4.1`, the others the by-standing provision); the head floor and the delegation cap are that provision's
schedule parameters, never copied onto the row (F2) · ⭐ **account links join the list** ([account-links-slate](../slates/platform/account-links-slate.md)) — one
`account_links` collection, the provider catalogue, the migration off the three profile collections; **GitLab is its first
new provider** (purpose `contribution`). F1 and S3 dissolve: no field on `User`, no `gitlab_profiles` · **G7** a week is named by its opening Saturday ("week of 12-20") · **G8** a Play receipt shows the
trope's name and provision, never its telling (the telling stays in the chronicle) · **G9** recency weighting and the
creator's floor are off at alpha (legal parameters for later) · **G10** *Standing a Round*'s sitting is one game hour; a
round for three or ten is one match · **G11** the Public Channels Act line is dropped · ⭐ **liquid delegation** joins the list ([delegation-slate](../slates/society/delegation-slate.md)):
`bill delegate <who> [<house>…]`, per house, liquid chains, a 10% cap per delegate, public, never for elections · ⭐ **G6 — `bill recuse <n> [<house>…]`** (all houses when none named): no position in those houses,
counted toward neither test, shown as recused with the stake; `bill drop` clears it; a stake is shown on every bill that
changes what pays someone (a draw rate, an award, a clause's weight), recused or not; recusing everywhere keeps the PM's
veto · ⭐ **G5 — the four roles' powers** (moderation-slate § 25a″): the Post's seat moderates its channels, Help
included (delete, mute, eject; character level), Help and the public channels moving under the Post's path; the stream is
moderated by ordinary constables, the studio's show-moderator seats deleted; the Sergeant at Arms office and its floor
deputies exist, vacant · ⭐ **executive bounties are openings the executive posts** (agreement-slate § *Who may act*): Make under
the caps, zorkmids from the treasury's funds as needed, a free-form task settles on `confirmed` · ⭐ **a resolved report stands** when its court case is pleaded or upheld, or its hold ends with no
case (lifted → no pay; varied → stands); a dismissal, release or false positive stands at once — the check on lazy
dismissals is the seat's supervisor (the private mirror) and the moderator's assessed rung, never a number · executive
bounties pay on the poster's confirmation, a court reversal writes a reversal line · the reserve's target stays 10,000z per active member — it sets only how much the treasury may
spend, never who is paid · **the Arrival Note stays** (20z, a loan, every newcomer) · state seats' wages stay 0 at alpha (the rebalance) · ⭐ **recusal before ratification is each
member's choice** — the owner: *"I'll recuse when I want to and won't when I don't"*; from ratification the conflict rules
apply as written; **every ballot still shows the voter's measured stake** (the transparency floor) · the week closes
**Saturday 10:00 Pacific**.

## Cross-references

- [labor-standing-slate](../slates/society/labor-standing-slate.md) § 9c · [standing-mint-slate](../slates/society/standing-mint-slate.md)
  Part 14 · [moderation-slate](../slates/society/moderation-slate.md) § 25a′ · [tropes-slate](../slates/engine/tropes-slate.md) § 6a
- [standing-ledger.md](../subsystems/standing-ledger.md) · [influence.md](../subsystems/influence.md) ·
  [provenance.md](../subsystems/provenance.md) · [narrative.md](../subsystems/narrative.md) · [floor.md](../subsystems/floor.md)
  · [votes.md](../subsystems/votes.md) · [moderation.md](../subsystems/moderation.md)
- [positioning.md](../positioning.md) § Part 0a (the names)
