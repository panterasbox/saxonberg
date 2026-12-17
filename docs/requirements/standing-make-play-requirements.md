# Standing — Make and Play — requirements

**Kind:** feature
**Leads from:** kernel (first consumers: the alpha's own content — Pantera's Box Lounge, Dave's Bar, Market Street,
Saxonberg — and its moderation roles)
**Scope estimate:** ~13 waves · ~22 blocking-drive steps · packs: platform, compact-law, morality-commons, the lounge
(renamed), saxonberg, eternal-city, the auth surface · ⚠ **shared mechanisms change** — the standing ledger every chamber
writes, how a house counts, how login resolves an account (account links), the moderation record (it becomes a beat
source) and how a contract's missed deadline ends — so the plan owes a consumer census of each.

> **Status: REVISED 2026-12-16** after the owner's pass over the first plan — every ruling folded in, scope split from the
> agreements build. The surface is for the owner's read before the planner revises the plan.

Go-live build list #7 ([go-live-slate](../slates/platform/go-live-slate.md) § *The build list*). Fund (capital) already
runs. This build makes the other two chambers **earn**: **Make** pays the people who built what is played — a rate per
unit of play, content and code each at their own rate — plus pay the law writes down (moderation pay); promised Make is
**pledged** before it is minted, under a ceiling. **Play** pays fair dealing — a schedule of tropes written in law,
first-visit milestones, and a debt for malign conduct that slows your rise and never shrinks your voice. Every credit is
a line on the one standing ledger, and every line opens as a receipt. The Labor House counts heads as well as standing,
by methods cited from law, with recusal and liquid delegation.

Seeding slates: [labor-standing-slate](../slates/society/labor-standing-slate.md) § 9c ·
[standing-mint-slate](../slates/society/standing-mint-slate.md) Part 14 ·
[moderation-slate](../slates/society/moderation-slate.md) §§ 25a′–25a″ · [delegation-slate](../slates/society/delegation-slate.md)
· [account-links-slate](../slates/platform/account-links-slate.md) · [agreement-slate](../slates/society/agreement-slate.md)
(what this build does **not** take, and the lapse rule it does) · [metering-slate](../slates/society/metering-slate.md)
(parked) · [daves-bar-slate](../slates/world/daves-bar-slate.md) § *Prices, wages and ordering*.

## What already exists

Surveyed 2026-12-15 on master (the plan's Grounding has the paths):

- **The standing ledger** — append-only lines with reversals, an era, terms; **Fund** writes gift, match and +1 lines;
  **Make** has the PM's merit award. **Play has no lines** — only the arrival grant (1 unit, never fades).
- **`standing`** — your bands; `--ledger` (Fund only), `--held`, `terms` (Fund only), `post`/`withdraw` (the
  Receiver-General), `award make` (the PM), `lines`, `reverse` (each chamber's office).
- ⚠ **The labor tap is gone** (the floor build, D28): nothing pays Make by play.
- **Authorship** is recorded only for content saved inside the game. **Pack installs record no author**; nothing reads git.
- **Account links** — Google, Twitch and Kick, each its own collection and its own field on the account. No GitLab.
- **The trope engine** and the morality-commons roster — *the Word Kept*, *Tending the Stranger*, *Seeing It Through*,
  *Making an Acquaintance*, *the Broken Promise*, *the Slight* exist; a trope writes traits, regard and renown, never
  standing. No trope versions; no same-account rule.
- **Records the design reads:** the moderation record (reports, resolutions, court outcomes, relayed Twitch/YouTube acts),
  the map's first walk into each place, the contract record (kept, breached), which character is an account's Compact
  character.
- **The law** — statutes with citable provisions; the Standing Act's schedule holds parameters, but **nothing reads
  them**. Votes Act art. 4 (the double majority, the head floor of 100) is written and **uncodified**.
- **The Labor House** counts by standing, with a quorum; no head count; no delegation; no recusal.
- **Moderation seats** — only the Constabulary's carry powers; the Post's seat has none; the studio has show-moderator
  seats; there is no Sergeant at Arms.

**Therefore what is genuinely new here is:** Make's draw (a rate per unit of play, two lines — content author and
developer — under a provisional meter); moderation pay; pledged standing and its ceilings; Play's schedule with debt and
milestones and *Keeping the Peace*; ledger lines for every chamber, receipts, the award log and the pledge book;
authorship read from git, credited through account links; the law-binding probe; the law's numbers made live; the Labor
House's counting methods cited from law, the double majority, `bill recuse` and liquid delegation; the moderation roles'
powers; the zorkmid rebalance; Pantera's Box Lounge.

## Goals

- **Make runs at alpha by play** — a player spending time in the bar credits the bar's author, every week, automatically,
  on two lines: as **content author** (the place and the things used) and as **developer** (the clauses that ran).
- **Moderation pay runs by law** — a constable who resolves a report earns a fixed amount once the resolution stands,
  without anyone awarding it.
- **Promised Make is pledged before it is minted** — moderation pay awaiting finality and the PM's merit awards are
  pledges, always readable in total, under a ceiling per body set in law.
- **Play rewards fair dealing** — a kept runner job, a stranger tended, a task seen through, an acquaintance made, a
  report resolved from a private seat pay Play on the schedule's terms; a broken promise and a slight record a debt.
- **Each chamber pays who it should** — work for the state or the game's own upkeep earns Make; work for private
  interests earns Play; one act, one chamber.
- **Every credit is explainable** — any line opens as a receipt: its source, its provision, its act, its reason, the
  arithmetic — and never another player's name, never a trait.
- **The numbers are the law's** — every amount, cap, rate and half-life this build uses is read from a statute, and
  nothing else can change it.
- **The Labor House counts heads as well as standing**, each house by a method its law sets; any member may recuse; any
  member may delegate their position, house by house.
- **The probe** — a handful of clauses are bound to the code that enforces them; an act records which ran; draw's code
  line pays those clauses' authors, read from git. Its job is **to find good candidates** — starting with money conserved
  in a sale (the bar's `order`), a law of nature the bar exercises, the Votes Act's double majority and a moderation hold
  ending itself; the plan may swap any.
- **Account links are one record** — Google, Twitch and Kick move into one `account_links` collection with a provider
  catalogue; **GitLab** joins as the first new provider (purpose *contribution*), and its verified emails credit git
  authorship to the Compact character.
- **The four moderation roles work** — the Constabulary (the realm, the stream included), the Post (its channels, Help
  included), the Sergeant at Arms (seated by the Speakers — the PM while there are none; **3** floor-deputy seats,
  delete/mute/eject at the character level, reaching the floor's channels, which the legislature now holds title to; all
  vacant).
- **A missed deadline lapses** — a contract whose deadline passes ends without a breach unless its terms say otherwise.
- **Zorkmids balanced against the bar** and **the lounge is The <game.name> Lounge** (*The Pantera's Box Lounge* here; owner, review 12-17 — the area, the board and the house rules say *the Lounge*).

## Non-goals

| not in this build | goes to |
|---|---|
| **Agreements** — gift, sale, barter and invoice verbs; the `job` rework (`take`, `leave`, `mine`, `board …`); openings at the poster's path; boards and the Jobs app; `--for`; the `confirmed` condition | **the agreements build**, next, before the public push ([agreement-slate](../slates/society/agreement-slate.md)) |
| ***The Gift*** and ***Standing a Round*** on the schedule | the agreements build — they read matched gifts. Until then they tell and write traits as now, and pay no standing |
| **Executive bounties** | the agreements build — they are openings the executive posts, its Make pledged |
| **The meter, in full** | the [metering-slate](../slates/society/metering-slate.md), before beta; alpha ships a provisional meter |
| **Binding code to law, in full** — every clause, the ratchet, maintainer overrides, *this test ran this code* | its own build, after the probe |
| **Recency weighting, the creator's floor** | the metering conversation; off at alpha |
| **Intensity bands** on the schedule | the Consumer House, later ([tropes-slate](../slates/engine/tropes-slate.md) § 3.8) |
| **Bill types** (narrowing a delegation) | the delegation slate, later |
| **The backtest** before a schedule vote | with the schedule's first amendment |
| **Help read by the helped** — `thank`, channel emotes, *Answering the Question* | build #8, Forums and chat |
| **Zorkmid wages for state seats** | nowhere at alpha — they stay 0 |
| **Pricing by the tier poured**, `--premium` | build #4, the bar and the lounge |
| **The deploy pipeline's shape** | the releases slate's open item, with live-ops |
| **Concave weights, sub-chambers; renown in the weight** | nowhere, deliberately |

## Placement

- **Kernel** — the ledger, draw, moderation pay, pledges, the schedule's reading of tropes, receipts, how a house counts,
  delegation, recusal, the law's numbers made live, authorship from git, account links. A private copy wants all of it:
  it is how any polity on the platform measures its chambers, and its **numbers** are that polity's own law.
- **`lib/governance/`** — a **new module category, signed off by the owner**: decorators that bind code to law (the
  probe's `law` decorator). Not a security concern, so not `lib/security/`.
- **compact-law** — the received law: the Standing Act (Make's shape, moderation pay, pledge ceilings, milestones,
  Schedule C, the bands, the week), the Votes Act (art. 4 codified, delegation, recusal), the bodies' houses citing their
  methods.
- **morality-commons** — *Keeping the Peace* (new). A second polity ships its own roster and writes its own schedule.
- **The lounge's pack** — renamed `saxonberg-lounge` → **`panterasbox-lounge`**; the path `/world/lounge` stays.
- **saxonberg** — the Post's seat gains its powers; Help and the public channels move under the Post's path; the
  studio's show-moderator seats are deleted.
- **A second venue needs no code** — draw credits any place's author; a second moderation body earns by whoever it works
  for, from rows.

## Collisions

- **Fund** — unchanged; `--ledger` and `terms` widen to all three chambers.
- **The PM's merit award** — now **pledged**, minted at the week's close, under the executive's ceiling.
- **The floor** — the Labor House's count changes; a bill already open keeps counting by the method it opened under.
- **Login** — Google, Twitch and Kick become `account_links` rows. ⚠ **Nothing is migrated** (deployment.md: *"the database
  is dropped and the packs reconcile it back"*) — accounts are wiped at deploy, as they already are on reset.
- **The moderation record** — becomes a beat source, as the bank, chattel, contract and harm ledgers are.
- **Contracts** — a missed deadline lapses instead of breaching; *the Broken Promise* now fires only on a chosen
  `job abandon` (or a term that says a deadline binds).
- **Help** — moves from the platform's path to the Post's; viewpoint neutrality no longer binds it.
- **The studio** — loses its show-moderator seats; the stream is the Constabulary's.
- **The tropes slate's ban** — *no trope for moderation acts* forbids writing **character** for enforcing; *Keeping the
  Peace* writes **no trait**.
- **The participation tap and the `engagement × renown` formula** — retired; Play is the floor, milestones and the
  schedule.
- **Builds in flight** — the money audit and species both touch the trope engine; merge risks only.

## The surface

### The command sheet

**`standing`** — the one noun a person recognizes:

| command | who | what |
|---|---|---|
| `standing` | anyone | your three chambers — band **and units**; Play's **debt**, if any; which character they show on |
| `standing --ledger [--chamber make\|fund\|play]` | anyone | your lines, newest first, every chamber (was Fund only) |
| `standing --held` | anyone | Fund's held gifts (unchanged) — plus Make **held for an unlinked author** |
| **`standing receipt <#line>`** | the line's holder; anyone, for a public line | one line opened: its parts, then the acts behind them (a card in the client) |
| **`standing awards [--week <date>]`** | anyone | the public award log — every Make award line: provision, act, recipient, amount |
| **`standing pledges [<body>]`** | anyone | the pledge book — outstanding Make pledged, by body, beside the ceiling and this week's mint |
| `standing terms [make\|fund\|play]` | anyone | a chamber's terms (was Fund only), each citing its provision |
| `standing post fund` · `standing withdraw fund` | the Receiver-General | unchanged |
| `standing award make <who> <units> <reason…>` | the PM | unchanged syntax; **pledged**, minted at the week's close; refused past the executive's ceiling |
| `standing lines <who…>` · `standing reverse <line> <reference> <reason…>` | a chamber's office | Fund and Make, unchanged; **Play has no office** — only the court reverses a Play line |

**`bill`** — the floor:

| command | what |
|---|---|
| **`bill recuse <n> [<house>…]`** | no position in those houses (all three when none named); counted toward neither test; shown as recused with your stake; ~~`bill drop <n>` clears it~~ holding a position again ends it (Votes Act 4.3 — revised at the finalize fix batch) |
| **`bill delegate <who> [<house>…] [--in <body>]`** | on bills where you hold no position, your position follows theirs, house by house; your own position always overrides |
| **`bill delegate --clear [<house>…]`** | end it |
| **`bill delegates`** | whom you follow, and who follows you |
| `bill <n>` | each house's count line: its method (cited), *by standing* and *by head* where the method counts heads, recused ballots with their stake, each delegate and whom they carry |

**Elsewhere:**

| surface | what |
|---|---|
| **the account page — *Link GitLab*** | beside the other links, now one list; verified emails map your git authorship to your Compact character |
| **`config`** | refuses a key the law sets, naming the provision |
| **`job abandon`** | unchanged verb; now the one way a claimed job breaks your word (a missed deadline lapses) |

### How a person gets the verb

`standing`, its readings and `bill`'s new subcommands — innate, everywhere (`standing` is global; `bill` is every
citizen's). `award`, `lines`, `reverse`, `post`, `withdraw` — the seat (unchanged). *Link GitLab* — the account page,
signed in.

### The transcript

**A newcomer** (milestones announce once each):

```
> look
The Pantera's Box Lounge
…
> north
Dave's Bar
…
You've found Dave's Bar.
> standing
Play   emerging  12   — you hold 10 by membership, and 2 from where you've been.
Make   dormant    0
Fund   dormant    0
These are shown on Wren, your Compact character.
```

**A kept runner job — nothing announced:**

```
> job complete 12
You turn in the run for Dave. 3 zorkmids, from escrow.
> standing --ledger --chamber play
#p-1184  week of 12-20  the Word Kept     +3    Schedule C.3 · 1 match
#p-1102  12-21          Dave's Bar found  +2    Standing Act — first walked into Dave's Bar
#p-1101  12-21          membership        +10   Standing Act — first arrival · never fades
```

**A broken promise — debt, said once:**

```
> job abandon 14
You walk away from the run for Dave. The escrow goes back to him.
You broke your word to Dave. Your Play standing carries a debt of 3; what you earn next pays it first.
> standing
Play   emerging  15   debt 3 — clears as you earn, or fades on its own.
```

**A missed deadline — nothing:**

```
The run for Dave lapsed while you were away; the escrow went back to him. No harm done.   ← owed, said at your next sign-in
```

**Moderation pay — pledged, then minted:**

```
> standing pledges
Pledged Make, outstanding
  moderation   120   6 resolutions awaiting their cases or holds
  executive     50   of a 2,000 ceiling — 1 merit award vesting at the week's close
Minted this week: 3,940
> standing --ledger --chamber make
#m-0031  week of 12-20  moderation pay  +160  Standing Act Sched. B.1 · 8 reports resolved and standing
> standing receipt #m-0031
… 8 reports resolved from your Constabulary seat: 5 holds ended unchallenged, 2 pleaded, 1 dismissal.
… under the weekly cap (400).
```

**A Post moderator — the same work for a private paper:** a Play line, never Make —
`#p-…  week of 12-20  Keeping the Peace  +9  Schedule C.7 · 3 matches`.

**A receipt — the owner's draw:**

```
> standing receipt #m-0007
Draw as content author, week of 12-20 · provisional (alpha meter)
  1,272 player-buckets touched your content × 10 = 12,720
    Dave's Bar            7,540   754 buckets · 31 players
    The Lounge            3,620
    Market Street         1,120
    the things used          440   (the pint glass, the tea sack, …)
  Credited to Bobalu as the author of record — from git (commits on the line's card).
  Decay: minted 12,720 · worth 12,720 now (half-life 14 days).
> standing receipt #m-0008
Draw as developer, week of 12-20 · provisional (alpha meter)
  1,180 player-buckets ran a bound clause × 3 = 3,540, by clause weight:
    Money Act § sale conserves        1,610   your share 100% (git) · verified: its clause test passed in the suite at 4f2a…
    Votes Act 4.1 the double majority    90   verified
    …
  Code bound to no clause earns nothing by draw.
```
*(Never a player's name, never when a single act happened — counts by path, clause and week.)*

**The award log, public:**

```
> standing awards
Week of 12-20
  moderation pay   Kestrel   160   8 reports · Standing Act Sched. B.1
  moderation pay   Juno       60   3 reports
  merit award      Wren       50   "surveyed the harbor" · the PM · Standing Act Sched. B.3
```

**The floor:**

```
> bill recuse 12 labor
You recuse yourself from bill 12 in the Labor House (your measured stake: 99%).
You keep your position in the Capital and Consumer Houses.
> bill delegate mara labor
In the Labor House, bills where you hold no position follow Mara's.
> bill 12
…  Labor House (Votes Act 4.1 — by standing and by head)
     yea 340 · nay 120 by standing · 4–5 by head — fails by head
     recused: Bobalu (stake 99%)
     Mara (yea) carries 5 delegations: Wren, Juno, …
```

**Refusals:**

```
> standing award make wren 2000 the survey
That would take the executive's pledges past its ceiling (2,000; 50 outstanding). Award 1,950 or less.
> standing lines mara --chamber play
No office keeps Play standing — it is read from conduct by law. Only the court reverses a Play line.
> config set labor.bucketSeconds 300
labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the law to change it.
> standing receipt #p-0001
That line isn't yours, and Play lines are private.
```

**The empty case:** *"No Make lines yet. Make is earned when players spend time in what you built, or by pay the law
writes down."*

### What others see

- **Nothing** of anyone's Play lines, ever; no trait anywhere on a receipt.
- **The award log** and **the pledge book** — public (the government spending and promising).
- **A bill's count line** — its method, both tests, recused ballots with their stake, every delegate and whom they carry.
- **Authorship of a path** — public (git's); the receipt's card names the author of record and the commits.

### Names

*Make* · *Play* · *Fund* · **draw as content author** · **draw as developer** · **moderation pay** · **merit award** ·
**pledge** · **the pledge book** · **the ceiling** · **membership** (Play's floor) · **debt** · **milestone** (*"You've
found …"*) · **receipt** · **the award log** · **Schedule C** · *Keeping the Peace* · **recuse** · **delegate** ·
**The <game.name> Lounge** · **`panterasbox-lounge`** · **account links**.

### Defaults — every number is the law's (starting values, received law)

| | value | provision |
|---|---|---|
| the week | real time, **Saturday 10:00 to Saturday 10:00 Pacific**, named by its opening Saturday | Standing Act |
| draw — content | **10** per player-bucket (10 minutes of one player's activity) touching your content | Standing Act |
| draw — code | **3** per player-bucket that ran a verified clause, by clause weight | Standing Act |
| the meter | **provisional**: each piece of content by how many of the bucket's acts touched it | Standing Act (alpha) |
| moderation pay | **20** per report resolved and standing, at most **400** a week | Standing Act B.1 |
| pledge ceiling — the executive | **2,000** Make outstanding (merit awards) | Standing Act |
| the half-life (Make and Play) | 14 days | Standing Act S.2 |
| Play's floor | **10** on first arrival, never fades (was 1) | Standing Act |
| milestones | Dave's Bar 2 · Market Street 3 · Saxonberg 3 | Standing Act |
| Play's weekly cap, all tropes | 35 | Standing Act |
| Schedule C | the Word Kept 3/15 · Tending the Stranger 3/12 · Seeing It Through 2/6 · Making an Acquaintance 1/5 · **Keeping the Peace** 3/15 | Schedule C |
| debt | the Broken Promise 3 · the Slight 1 · ceiling 35 | Schedule C |
| the Labor House's method | the double majority, the head floor **100** Make | Votes Act 4.1–4.2 |
| the recusal threshold | 20% — **from ratification**; before it, recusal is each member's choice | Votes Act 4.3 |
| the delegation cap | a delegate carries at most **10%** of a house's standing; past it, **every delegation is scaled down evenly** | Votes Act (delegation) |
| bands | per chamber — *The bands* | Standing Act S.3 |

### The bands

`standing` shows each chamber's units **and** a word. Each chamber has its own ladder — *dormant* and the same eight
words, roughly even on a log scale, anchored to points a person recognizes:

| word | Play | Make | Fund |
|---|---|---|---|
| dormant | 0 | 0 | 0 |
| nascent | 1 | 1 | 1 |
| emerging | 10 — a newcomer's membership | 30 — half an hour of players in your work | 5 |
| familiar | 15 — membership plus the first places found | 100 — **the head floor** | 10 |
| regular | 25 | 300 | 25 |
| established | 35 — a casual regular | 1,000 — a constable at the weekly pay cap | 50 |
| prominent | 55 | 3,000 | 100 |
| pillar | 80 | 10,000 | 250 |
| luminary | 100 — a fair dealer at the weekly cap | 30,000 | 500 |

### The zorkmid rebalance

Every amount is whole zorkmids. Against the owner's anchors:

| what | was | becomes |
|---|---|---|
| Dave's Bar — every spirit drink, pint, glass of wine | 3–12 by recipe | **3** (premium 4 with #4) |
| Dave's Bar — soft drink, coffee | 3 | **1** |
| bartender wage | 4 a game-hour | **1** |
| the restock run's reward | 30 a line | **3** a run (plus the fare) |
| keg carriage | 2 a litre | **0.05** a litre |
| the state carter (Market Street) | 5 a game-hour | **1.25** |
| the drilling roustabout | 4 a game-hour | **1** |
| the tariff's reference wage (code) | 6 | **1.5** |
| default consignment asks (code) | 5–10 | scaled to the same ladder |

**Unchanged, checked:** Market Street's wholesale · the TPA fare 1 + network fee 1 · Buttonwood's coffee and tea 2 · the
Arrival Note 20 · the opening advance 50 · the withdrawal caps 500 / 2,000 · the till float 500 · the working-capital cap
5,000 · the reserve's 10,000 per active member · every state seat 0. Law rows that print these move with them; the
stale *"(minor units)"* comments are corrected. A bartender's 8-game-hour shift earns 8z — *"enough to drink off shift"*.

### Costs and who may

Every reading is free; your lines are yours, the award log and the pledge book everyone's. The PM's merit awards stay
inside the executive's ceiling. Nobody awards Play; only the court reverses a Play line. Credit for an unlinked git
identity **lapses each week**, never redistributed; linking is not claimable backward.

### What happens on its own

- **Weekly, at Saturday 10:00 Pacific:** each author's two draw lines are written; vested pledges are minted (merit
  awards); pay under each cap.
- **On a resolution that stands:** its pledge mints (a hold ends unchallenged, a case pleaded or upheld, a dismissal at
  once); a lifted act **releases** its pledge.
- **On a first walk:** a milestone pays and announces once.
- **On a trope match:** a scheduled trope pays its chooser (never announced) or records a debt (announced once); new
  earnings pay debt first; a reversed record reverses its line.
- **On a missed deadline:** the contract lapses — no breach, no debt; the claimant is told, at their next sign-in if away
  (the court's owed-notice pattern).
- **Continuously:** standing and debt fade at the half-life.

### The law's notes

- **Standing Act** — Make's shape (the two draw rates, the provisional meter, moderation pay, pledge ceilings), the
  milestones, Play's floor, cap and debt ceiling, **Schedule C**, the bands, the week; the participation and renown
  parameters retire.
- **Votes Act** — art. 4.1–4.3 codified (the double majority, the head floor, recusal — voluntary before ratification,
  the stake always shown); a **delegation** article (the model and the cap); each body's houses **cite their method**.
- **The bodies** — the legislature's houses cite `votes-act/4.1` (Labor) and the by-standing provision (the others).
- **The constitution's clarification** — *a chamber's measure is part of its method* — stays [OPEN].
- **The Constabulary Charter § 5** — the wage stays a parameter at 0.

### The author's surface

An author authors nothing new: content earns draw by being played, whoever owns it; a trope row pays only when the
schedule adopts its pinned version.

### Who carries it

Standing is the **account's**, shown on its Compact character. **NPCs earn nothing** and are never a paying counterparty.
Animals and constructs carry none.

### The examples it ships

| example | the story it tells | lens |
|---|---|---|
| draw crediting Dave's Bar for an evening's play | the people who build what you enjoy are paid by your enjoying it | 6 |
| moderation pay for a constable's resolution | the state pays attention, never severity | 7 |
| *Keeping the Peace* for a Post moderator | private service is conduct, read by the same law | 4 |
| *the Word Kept* for a runner | fair dealing between players is what makes a good judge | 4 |
| the Broken Promise's debt, and a deadline that only lapses | a lapse slows you, never silences you; running out of time is not breaking your word | 4 |
| *You've found Dave's Bar* | an informed judge has seen where things happen | 1 |
| the pledge book | the government's promises are on the record before they are kept | 7 |
| a delegation the count line shows | you may let someone speak for you, in the open | 7 |
| your two draw lines | the platform's developer and the content's author earn on their own terms, even as one person | 6 |

### The screen

The receipt is a card (parts, acts, arithmetic). The bill card's house rows show the method, both tests, recusals and
delegations. The account page's links become one list, with *Link GitLab*.

## Surface decisions

1. **The chamber is who you work for** (moderation § 25a′): constables and floor deputies earn Make; the Post earns Play.
2. **Draw is morally blind** — it pays use; conduct is Play's. **Written content earns draw; conversation never.**
3. **Make is a rate per unit of play** — content and code on their own lines; no pool.
4. **Promised Make is pledged** — readable, ceilinged, minted only when final.
5. **Units are shown**, with per-chamber bands. **Play has no office.**
6. **A resolution stands** by the court's own finality; a dismissal at once.
7. **Recusal and delegation are each member's own**, on the record.

## Lens pass

1. **Pedagogy** — the receipt is the syllabus; the pledge book teaches promise before payment; *who you work for* teaches
   the public/private line.
2. **Expression** — authors author nothing new to be paid; a roster author's trope pays only by the floor's adoption.
3a. **Immersion** — repeated deeds never announce; tellings stay diegetic. **3b. Participation** — the floor tunes every
   number; members recuse and delegate.
4. **Values** — draw blind, Play conduct-only, nothing subtracts, debt never touches the floor, Play private, running out
   of time is not a broken word.
5. **Continuity** — epoch-free; it reads records, not objects.
6. **Economy** — Make grows with real play; an incumbent loses nothing by approving a newcomer.
7. **Governance** — every award names its provision and act; the double majority and the delegation cap keep a few from
   carrying a house.

## The drive

### Blocking drive

Players A and B on separate accounts; B2 an alt on B's account; constable C; Post moderator P; the owner's Compact
character O, linked to GitLab (staged).

| # | step | pace | how |
|---|---|---|---|
| 1 | A arrives; `look` reads **The Pantera's Box Lounge**; `standing` shows Play 10 | instant | player |
| 2 | A walks into Dave's Bar — *"You've found Dave's Bar."* once; out and in again — nothing | instant | player |
| 3 | A reaches Market Street — its milestone; `standing --ledger --chamber play` shows three lines | instant | player |
| 4 | A claims and completes Dave's run — *the Word Kept* line, nothing announced | short | player |
| 5 | B2 completes a run B posted — pays nothing (same account) | short | player |
| 6 | A claims a run and `job abandon`s it — the debt said once; A keeps another word — the debt is paid first | short | player |
| 7 | A's next claim runs past its deadline — it lapses; no breach, no debt | short | staged |
| 8 | P resolves a Help report from the Post's seat — a *Keeping the Peace* line; **no** Make, no pledge | instant | staged |
| 9 | C resolves a report with a hold — a pledge in `standing pledges`; the hold ends unchallenged — minted, on the award log | staged | staged |
| 10 | C's next hold is contested and **lifted** — its pledge is released, nothing minted | staged | staged |
| 11 | The PM awards Wren 50 — pledged; an award past the ceiling — refused with what's left | instant | player |
| 12 | Players spend buckets in the bar and lounge; the week is **closed by a wizard tool** — O's two draw lines; the merit award mints; `standing receipt` splits content by path and code by clause, provisional, no player named | staged | staged |
| 13 | A pack row authored by an unlinked git identity — **held for an unlinked author**; `standing --held` | staged | staged |
| 14 | O links GitLab on the account page (OAuth staged) — the link shows beside Twitch in one list; O's git authorship credits O | instant | staged |
| 15 | `config set labor.bucketSeconds 300` — refused, citing the provision; `standing terms play` shows Schedule C | instant | player |
| 16 | A Labor House vote: yea by standing, nay by head — fails, and says which | staged | staged |
| 17 | O recuses from it in Labor — counted toward neither test, the stake shown | instant | player |
| 18 | A delegates Labor to B; B supports a bill A has no position on — A's ballot follows; A opposes — A's own counts | instant | player |
| 19 | A delegate past the 10% cap — every delegation scaled down evenly, said on the count line | staged | staged |
| 20 | B tries `standing receipt` on A's Play line — refused | instant | player |
| 21 | Prices: a pint at the bar is 3z, a coffee 1z; the bartender's shift pays 1z a game-hour | short | player |
| 22 | **Restart** — every line, pledge, debt, delegation, milestone's once-ness and held credit come back; nothing re-announces | short | staged |

### Soak drive

| # | step | pace |
|---|---|---|
| S1 | A real week closes on its own — draw lines and vested pledges written without a wizard | span |
| S2 | Two weeks pass — Make and Play standing and A's debt fade at the half-life | span |
| S3 | A hold ends on its own days later — its pledge mints at the next read | span |

## Acceptance criteria

1. A player playing in the bar credits the bar's author with Make every week, on two lines, with no one acting.
2. A constable earns moderation pay for a resolution that stands, and nothing when the court lifts it; a private seat's
   resolution earns Play instead, never both.
3. A kept job, a tended stranger, a task seen through, an acquaintance made pay Play on the schedule's terms and caps;
   nothing pays between one account's characters, or for an NPC counterparty.
4. A chosen abandon records a debt, said once; a missed deadline records nothing; earnings clear debt before standing
   rises; the floor is never touched.
5. Promised Make is visible in the pledge book before it is minted, and no body pledges past its ceiling.
6. Every line opens as a receipt naming its source, provision, act and reason, with the arithmetic — and no receipt names
   another player or shows a trait.
7. Changing any number this build uses is refused anywhere but the law.
8. The Labor House fails a measure that loses either test and says which; a recused ballot counts toward neither; a
   delegation follows its delegate until the member speaks for themselves.
9. Account links are one list on the account page; a GitLab link credits git authorship to the Compact character.
10. Nobody is told anything when a repeated good deed pays.
11. After a restart, every line, pledge, debt, delegation and milestone is as it was.
12. The lounge place is *The <game.name> Lounge* (here *The Pantera's Box Lounge*) where a player reads the room, and the bar's prices are the owner's.

## For the owner

Nothing open. Every ruling of 2026-12-16 is folded into the sections above; the slates carry their reasoning.

## Cross-references

- Slates: [labor-standing](../slates/society/labor-standing-slate.md) § 9c · [standing-mint](../slates/society/standing-mint-slate.md)
  Part 14 · [moderation](../slates/society/moderation-slate.md) §§ 25a′–25a″ · [delegation](../slates/society/delegation-slate.md)
  · [account-links](../slates/platform/account-links-slate.md) · [agreement](../slates/society/agreement-slate.md) ·
  [metering](../slates/society/metering-slate.md) · [tropes](../slates/engine/tropes-slate.md) § 3.8, § 6a ·
  [releases](../slates/platform/releases-slate.md) (open item)
- Subsystems: [standing-ledger](../subsystems/standing-ledger.md) · [influence](../subsystems/influence.md) ·
  [provenance](../subsystems/provenance.md) · [narrative](../subsystems/narrative.md) · [floor](../subsystems/floor.md) ·
  [votes](../subsystems/votes.md) · [moderation](../subsystems/moderation.md) · [court](../subsystems/court.md) ·
  [contract](../subsystems/contract.md) · [connection](../subsystems/connection.md)
- [positioning.md](../positioning.md) § Part 0a (the names)
