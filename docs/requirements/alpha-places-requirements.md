# The alpha's two places — requirements

**Kind:** content
**Leads from:** content. The kernel's share is small pieces, nine in all: the TPA booth and its jump, a record lock that
names seats and bodies, a counter staffed by a role rather than a named person, trade-only counters, a count on `buy`, a
counter's own voice, and an office's flagstaff and bell. Their first consumers are this build's own
rooms.
**Scope estimate:** 9 waves (the plan's W0–W8) · blocking drive 16 steps · packs: a new Saxonberg pack, a new Market Street pack, `tpa`,
`residence` (untouched — see Non-goals), `saxonberg-lounge` (the bar's supply lines and the lounge's route),
`compact-law` (the guild's path), `platform` (the price index's counters, new players' stops), and the cooking and
hospitality trades (tea: a material, a sack and a recipe) · shared mechanisms changed:
**the TPA's arrival** (a stop can be a booth, not a room) and **locks** (a lock can admit by record).

The live world at the alpha is the lounge and Dave's Bar. Build-3 (the launch-world fold) moves every placeholder place
into the test-only pack, which leaves the bar's supplier, the lounge's TPA route, the Moderators' Guild and the show's
business pointing at nothing. This build stands up the two real places those pointers belong to: **Market Street**, the
market district of the real Terminus, where the bar buys, and **Saxonberg**, the seat of government, where the guild and
Pantera's Box Studios now live. Both are reached by the **TPA booth**, the standard terminal. Seeds:
[saxonberg-city-slate](../slates/world/saxonberg-city-slate.md) § 8k–8l and the lots,
[eternal-city-slate](../slates/world/eternal-city-slate.md) § 6n–6o (rooms 1–11),
[fast-travel-slate](../slates/engine/fast-travel-slate.md) § The TPA booth, and the record rung of
[locks-requirements](./locks-requirements.md). The reuse ledger for the plan is in
[saxonberg-city-slate § Reuse ledger for the plan](../slates/world/saxonberg-city-slate.md#reuse-ledger-for-the-plan).

## What already exists

- **No room** of Saxonberg or Market Street exists. `/world/saxonberg` is a declared, empty title extent held by the
  Office of the PM. Nothing uses `/world/eternal-city`.
- **The TPA:** terminals are fixed objects in a room. `tpa` reads the board and `teleport <stop>` rides; a rider arrives
  in the room the destination terminal stands in. The lounge's terminal routes to Terminus's arrival hall, a placeholder.
  There is no booth, and a vessel you can step into (the coach) has never been a terminal.
- **Shops without a person:** self-service counters exist and are refilled by the nightly sweep. ⚠ **No counter is
  trade-only today** — a counter sells to anyone, and a purchasing seat only decides whom the purchase is for — and
  **`buy` takes no count** (one piece a time). Both are built here. Goodkin's teller counter exists only in Terminus.
- **The bar's restock:** Mara posts haulage bounties naming a supplier; 37 of the bar's supply lines name the Terminus
  distributor. The bar's bank is Goodkin (a brand, not a branch). The bar has no grid power. Its only seat that buys
  for the house is the head bartender's — one place, Mara's, with no way in for a player.
- **Displays:** a screen shows only what someone points at it, and is dark at boot — so a board on a wall cannot yet show
  a live source by itself. **Out of this build** (the owner: *"we'll deal with screens as its own thing"*).
- **Shipped systems the rooms are windows onto:** the court (`court docket`), the archive (`archive log`), moderation
  (`conduct report`, `conduct log`), the offices (`office list`), the money (`reserve supply`, Governor only), the
  broadcast desk and the ON AIR sign (lit by a broadcaster in its room), guild admission (`job apply` on the guild's ad),
  tipping (`tip`), `ring` (a bell rings loud enough to hear in the next street). **The Saxonberg Post is not one of
  them: no such body exists yet.** Tea does not exist either.
- **Keys:** a key is a bearer token; nothing opens a door by seat or membership. The locks requirements specify it — *a
  record lock names the seat, and access follows the seat live* — and are unbuilt.
- **Rows on the placeholder side** that this build rescues: the Moderators' Guild, the show's business (to be Pantera's
  Box Studios), Goodkin's teller counter (as a pattern), the Terminus distributor (as a pattern).
- **In flight:** build-3 folds the placeholders and lists what breaks (its plan § The break list); build-1 (the floor)
  builds no rooms — its houses meet in forums.

**Therefore what is genuinely new here is:** the rooms and their words; the booth as the standard terminal and its
jump; a door that opens for a seat's holder or a body's members; an unnamed role behind a counter (the barista); trade-only
counters, a count on `buy` and a counter's own voice; the Saxonberg Post as a body; a runner's seat at the bar; the PM's
flag and the PM's bell; and moving the bar's supplies, the lounge's route, the guild and the studio onto live rows.

## Goals

- A new player can ride from the lounge to **Market Street** and to **Saxonberg**, and both stops are on their board
  from the first minute.
- **The bar buys from Market Street.** Every supply line build-3 leaves broken names a Market Street shop, and a restock
  runs end to end.
- **Saxonberg stands as the alpha's city**: the Square, the Buttonwood, the Post, Court Street, the Central Bank, B Street,
  the Mall, the Residence Gate and the PM's office, and three lots — each room naming whose pen holds it.
- **The Moderators' Guild and Pantera's Box Studios are live** on B Street; the guild admits, the studio's crew is paid,
  and the Constabulary's and the guild's paths name the live guild.
- **A booth is the standard terminal**: one person at a time, a plain chime, the first jump taught once.
- **The keyed rooms open for the people whose seat or body they belong to**, and for nobody else.
- **Everything reads back after a restart.**

## Non-goals

- **Live boards** (the docket, the decisions, the office roster, the nightly copy, the public log, the money, the Post's
  front page, the Buttonwood's board) — described in prose; a player reads the real thing with its command.
  **Destination:** [display-manifestation-slate](../slates/client/display-manifestation-slate.md) (a screen whose row names
  what it shows) — the owner: *"we'll deal with screens as its own thing."*
- **Residence Row and leasing** — the owner: *"there's no residences yet just the PM mansion which is empty."* A Street
  is not built. **Destination:** saxonberg-city-slate § 8l item 12, struck to *not in the alpha*.
- **Freight**, the freight terminal on the trade court and per-place fares. **Destination:** eternal-city-slate § 6o
  item 12 (after the money audit — the owner, 2026-12-11). The bar's runner carries by hand.
- **The market run** (Dave's ticket, the runners' list, the grant, fees, receipts, substitution) and the price list.
  **Destination:** eternal-city-slate (its *Left* list). This build only repoints the existing restock.
- **The green room's guest pass** (a one-use pass) — the green room opens for the crew's seat only. **Destination:**
  show night (go-live-slate § The build queue, item 7), with the rundown and the question queue.
- **The office-keyed show tile on the front page.** **Destination:** front-page-slate.
- **The bar on the grid.** Market Street's intertie powers Market Street; the bar stays on its mana line, as today.
  **Destination:** nowhere for now — eternal-city-slate § 6n's "repoint" is struck: there was nothing to repoint.
- **The lounge's own terminal** stays as it is (a terminal on the commons, not a booth). **Destination:**
  fast-travel-slate § The TPA booth (booths everywhere is a later sweep).
- **Lockcraft** — picks, blanks, cutting, wear, the shape ladder. **Destination:** [locks-requirements](./locks-requirements.md);
  this build ships only its record rung, as that doc specifies it.
- **The guild's own head** (the Guild Master leaving the Compact's office list — the charter's note owed to the code) and
  removal with a reason. **Destination:** guild-slate.
- **Build-3's other breaks** — ship registers, the haulage depot, help examples naming Terminus. **Destination:**
  build-3's break list / go-live issue.
- **Chamber Row as rooms, the prison, Embassy Row's embassies, the TPA headquarters** — lots only.
  **Destination:** saxonberg-city-slate (they rise with their systems).

## Placement

- **Saxonberg** is a live locality pack at `/world/saxonberg` (the declared extent, held by the Office of the PM). It owns
  the city's rooms, the Buttonwood, the guild's and the studio's premises and rows. Room by room, the pen named in
  saxonberg-city-slate § 8l holds each.
- **Market Street** is a live locality pack at `/world/eternal-city` (eternal-city-slate § 6n: the test pack keeps every
  placeholder at `/world/terminus`). It owns the street, the five premises and the four shops' businesses.
- **The booth** is the `tpa` pack's: a booth and the console inside it, each a kind a place's own short row extends. A
  second booth anywhere is two short rows and the place's prop line — no code (lens 2).
- **The record lock** is the kernel's, as the locks requirements place it (the lock's physics are platform substrate). A
  private copy of the game wants locked doors that open for an office.
- **The unnamed role behind a counter** is the kernel's staffing, with the role as a row.
- **The flag and the bell** are the kernel's: an office's flagstaff and an office's bell, each a thing of its own (the
  owner, 2026-12-11) — a ship's flagstaff and a cast bell are not asked to answer for an office.

## Collisions

- **The lounge's terminal** — its route moves from Terminus's arrival hall to Market Street's booth.
- **Dave's Bar** — its 37 supply lines move to the four Market Street shops; Mara's restock bounties then name them.
  It gains a **runner** seat that buys for the house, hired by `job apply` — the restock run is a player's job.
- **The Moderators' Guild** — moves from Terminus to B Street; the Constabulary row and the two charters name its new
  path. Its admission, positions and hiring are unchanged.
- **The show's business** — renamed **Pantera's Box Studios** and moved to B Street; its payroll works again.
- **The price index's basket** — the shop counters whose asks the index reads — moves from two Terminus counters to
  the four Market Street shop counters. (Corrected 2026-12-11: these were never the reserve's own counters.)
- **New players' stops** — born knowing the lounge, Market Street and Saxonberg (was Terminus).
- **Goodkin** — its corpo row is kept; the branch is its first live premises.
- **The Moderators' Guild's hiring** gains a third body that hires its members: the Saxonberg Post.
- **Who lives there:** nobody. The only NPCs are the barista (an unnamed role) and, nowhere else, the machines. Saxonberg
  is empty until players fill it.

## The surface

### The command sheet

**No new verb.** Every act is a verb that ships:

| what | syntax | where |
|---|---|---|
| ride | `teleport <stop>` | inside a booth (and the lounge's terminal, as today) |
| read the board | `tpa` | inside a booth |
| enter / leave the booth | `go booth` · `go out` | the corner / the Square; inside the booth |
| bank | `bank`, `bank deposit <amount>`, `bank withdraw <amount>` | Goodkin's Market Street branch |
| buy (trade) | `menu`, `buy <item> [<count>]` (the count is new here) | the four shops |
| buy a coffee | `menu`, `order <item>` | the Buttonwood |
| leave money | `tip <amount>` | the Post's front room (the tips box) · the green room (FOR THE CREW) |
| report | `conduct report …` | anywhere, as today (the watch-house box is the same act) |
| join the guild | `job apply <the guild's ad>` | anywhere, as today |
| ring for the PM | `ring bell` | the PM's office |
| take the runner's seat | `job apply` | Dave's Bar |
| read the meter | `measure <intertie>` | the alley (and Saxonberg's, by Court Street) |
| pass a keyed door | `go <door>` | the Post's back room, the constables' room, the guild's members' room, the green room |

### How a person gets each verb

All innate or by place: `go`, `open`, `ring`, `tip`, `order`, `menu`, `measure` are every person's; `teleport` and `tpa`
come with the TPA pass every player is born with; `bank` with the bank counter in front of you; `buy` at a trade
counter answers only someone buying for a business (a seat that purchases) — anyone else is told TRADE ONLY. A keyed
door opens for whoever its record names, live: a seat's holder, a body's member. ⚠ `open` does not open a keyed
door for anyone — a bolted door opens for nobody; a named person walks through with `go` (it shuts behind them), or
`unlock`s it to let others in.

### The transcript

**The first jump (once per character, ever):**
```
> teleport market
You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.
Inside the TPA booth
A narrow booth of brass riveted to green enamel. A waist-high console stands before you …
> go out
Market Street
Grey slabs run between green iron lampposts …
```
**Every jump after:**
```
> teleport saxonberg
The console chimes.
Inside the TPA booth
…
```
**Staying inside after arriving:**
```
The console chimes twice: please step out.
… (a short wait)
The console chimes twice and the door folds open.
The Square
```
**Somebody is inside:**
```
> go booth
The booth is occupied.
```
**A repeat blocker:**
```
> go booth
The booth's door stays shut. The console's tube is dark to you for a while — you have kept the booth too long too often.
```
**Goodkin's:**
```
> bank deposit 20
Hello, neighbor.
You deposit ⊙20. There you go, neighbor.
```
**A trade counter, not buying for a business:**
```
> buy apples
TRADE ONLY. These doors open for the trade.
```
**The register:**
```
> buy flour 2
The register rings.
You buy 2 sacks of flour for ⊙… (charged to Dave's Bar).
```
**More than the shelf holds** (it sells what there is, and says so):
```
> buy gin 6
The whistle shrills down the tube.
The dumbwaiter rises.
You buy 4 bottles of gin for ⊙40 (charged to Dave's Bar). That was all there was.
```
**The wine merchant:**
```
> buy wine 6
The whistle shrills down the tube.
The dumbwaiter rises.
```
**The Buttonwood:**
```
> menu
The Buttonwood — coffee ⊙2 · tea ⊙2
> order coffee
The barista pours you a coffee. That's ⊙2.
```
**A keyed door, not on the record:**
```
> go back
The door is locked. CONSTABLES ONLY.
```
**…and on it:**
```
> go back
(the ordinary crossing — you walk through, and the door shuts behind you)
```
**The PM's bell:**
```
> ring bell
You strike the bell.
(the bell sounds its own note, as every bell does, and it carries to the rooms beside)
(to the Prime Minister, wherever they are): Someone rang at your office — Wren, at 14:02.
```
If the Prime Minister is signed out, the same line reaches them when they next sign in.
**The tips box:**
```
> tip 5
You drop ⊙5 into the Post's tips box.
```

### What others see

- At a booth, someone leaving: *Sasha steps into the TPA booth. The console chimes.*
- Someone arriving: *The console in the TPA booth chimes, and Sasha steps out.*
- Someone shown out: *The console in the TPA booth chimes twice, and Sasha steps out.*
- The bell, in the PM's office and the rooms beside it: the shipped words — the ringer is seen striking it, and the
  bell's own note is heard beside.
- The flag, from the Mall and the Residence Gate: *The flag flies over the Residence* while the PM is in the office;
  *The flagstaff over the Residence is bare* otherwise.
- The ON AIR lamp in the studio's set, and the small one in the green room: lit while somebody on the set is on the
  air (the green room's lamp watches the set — new here).

### Names

Market Street · Market Street, the corner · Market Street, the middle · Market Street, the far end · Goodkin's, Market
Street Branch · The Greengrocer · The Grocer · The Wine and Spirits Merchant · The Trade Court · Restaurant Supply · An
Alley · the TPA booth · Inside the TPA booth · the Market Street intertie.
The Square · the Buttonwood · the Saxonberg Post · the Post's back room · Court Street · the Courthouse · the watch-house ·
the constables' room · the Archive · the Central Bank · B Street · the Moderators' Guild · the members' room · Pantera's
Box Studios · the set · the green room · the Mall (south) · the Mall, by the Pool · the Residence Gate · the Prime
Minister's Office · Chamber Row · Embassy Row · a fenced lot · the Saxonberg intertie. The bar's new seat: **runner**.
TPA stop names on the board: **Market Street**, **Saxonberg**.

### Defaults and settings

- The booth's waits, authored on the booth (grain), all on the **game clock** (never real time): the ask to step out
  about 2 game minutes after arriving; the show-out about 6 game minutes after arriving (near 30 real seconds); three
  counted show-outs in a game day put you on the list for one game day.
- Prices: the Buttonwood posts its own (coffee ⊙2, tea ⊙2); the shops post eternal-city-slate § 6d's list.
- The Buttonwood is always open in the alpha.
- The runner's seat: two places, no wage — the bounty is the pay (the plan's numbers, for the owner's read on the MR).
- New players are born registered at the lounge, Market Street and Saxonberg.

### Costs and who may

- The ride costs what a ride costs today (no fare change).
- **Who may enter each keyed room:** the Post's back room — the Post's moderators' seat; the constables' room — the
  Constabulary's seats; the members' room — the Moderators' Guild's members; the green room — the studio crew's seats.
- **Who may buy at the shops:** anyone buying for a business, in a seat that purchases.
- **Who may appeal the booth's list:** anyone on it, to the TPA Authority, by `conduct report` (the existing path).
- The Buttonwood is a private concession on city ground; until somebody takes it, the PM's office appoints its seat.
- **The Saxonberg Post** has two moderator seats, hired from the Moderators' Guild. Its Editor in Chief appoints; while
  that chair is vacant the Prime Minister does, as for every unheld seat.
- **The runner's seat** at Dave's Bar is open to anyone by `job apply`.

### What happens on its own

- **The booth shows out an idle occupant** after arriving, and **an inbound traveler always gets in** — an idle occupant
  is shown out first.
- **A repeat blocker goes on the Authority's list** and the booths refuse them for a while; it lifts by itself. Only a
  show-out **after being asked to step out** counts; being shown out to make room for an arrival does not.
- **A walker never displaces an occupant** — `go booth` is refused while somebody is inside.
- **The flag** flies while the Prime Minister is in their office and is struck when they leave.
- **The bell** sends its notice to the PM wherever they are, and holds it for their next sign-in when they are away.
- **Saxonberg's and Market Street's street lamps** light at dusk, each place on its own intertie.
- **The shops refill** in the nightly sweep, as today.
- **A keyed door follows the seat live:** leave the seat or the body and it no longer opens for you; take it and it does.

### The law's notes

- **The House Rules Act** — the booth's one-at-a-time rule is the TPA Authority's house rule on its own premises; the
  machine is its staff. Nothing owed.
- **The Harm Act 3.6** — removal is the owner's and its staff's; a player who drags a loiterer out commits a harm. The
  booth does the showing-out, so the build needs no new rule.
- **The Moderators' Guild charter** — clause 0.4 keeps the roll private: **the guild's board shows the number of
  members, not their names** (the slate's public THE ROLL yields to the law). Owed to the code and **not** built here:
  the Guild Master leaving the Compact's office list; removal with a reason (→ guild-slate).
- **The Offices Act** — the bell answers to the Prime Minister's seat, not to a person.
- **The Constabulary charter** — the constables' room opens for its seats; the charter's oath is shown as written.

### Who carries it

- **The booth's rule** applies to anyone in a booth — player or NPC; no NPC rides today.
- **A keyed door** opens for anyone the record names — a seat held by a player or an NPC opens it the same.
- **The flag** answers to whoever holds the PM's seat.

### The author's surface

- **A booth anywhere** is two short rows — the booth, and its console with the stop's name and board label — and a
  prop line in the place.
- **A keyed door** is a door row whose lock names seats or bodies.
- **An unnamed counter role** is a staff row: the role, its words and its seat.
- **The flag** is an office's flagstaff: a row naming the office whose presence it reports, and the room.
- **A bell that reaches an office** is an office's bell: a row naming the office.
- **A trade-only counter** is a counter row that says so.

### The examples it ships

| consumer | the story it tells | the lens that decided it |
|---|---|---|
| the Market Street booth | the standard terminal: modest, on a corner, temporary here | 2 (a terminal is a row) |
| the Saxonberg booth | the seat of government's permanent stop, on the Square | 5 (a stop that survives) |
| the Post's back room | the fourth estate's own room, its keepers keyed by seat | 7 (who may, by office) |
| the constables' room | the watch's room, the queue's readers only | 7 |
| the guild's members' room | a private body's door, by membership | 4 (the guild's privacy is its own) |
| the green room | the crew, by their seats; guests later | 3a |
| the barista | the one NPC where the economy needs one — an unnamed role | 6 (demand was there: coffee) |
| the PM's flag | the office's presence, readable from the Mall | 1 (a window onto who governs) |
| the PM's bell | a person answers — the help ladder's last rung | 3b |

### The screen

None (no client work).

## Surface decisions

- **Keyed rooms are in, on the locks requirements' record rung** (the owner: *"the keyed stuff should be in … make sure
  its compatible"*): a lock names seats or bodies and access follows them live. No key is cut or carried.
- **Residence Row is out** (the owner). The PM's Residence opens as the office; its quarters are roped off.
- **No live boards** (the owner). Each board is described as a board, and the room says the command that reads it where
  a reader would look (*the docket, posted by the clerk — `court docket`*). ⚠ The prose rule holds: no board claims a
  state that changes.
- **The guild's roll shows a count** — the charter rules.
- **Market Street's intertie powers Market Street only; Saxonberg has its own.**
- **No new verb.** The lever is described; `teleport` rides. One new argument: `buy`'s count.
- **The repeat blocker list** — three counted show-outs in a game day, a game day's refusal (grain).
- **Rulings of 2026-12-11** (the owner: *"yes go with your recommendations"*): Saxonberg has its own intertie; the
  Buttonwood is always open; the shops post § 6d's prices; the bar gains a runner's seat; an occupied booth refuses a
  walker; the booth runs on the game clock; a short shelf sells what it has; the Post is a body with two guild-hired
  moderator seats; the bell holds its notice for an absent PM; only an asked-then-shown-out counts toward the list; the
  flag and the bell are things of their own; the shipped words stand for `ring`, `tip` and a crossing.

## Lens pass

1. **Pedagogy** — *launch:* the city is a map of the government; walking it teaches which office holds which pen, and
   each room names its pen and the command that reads its system. *Long term:* the live boards make each room a
   readable instrument. Dominant: civics. **Gap:** without boards, the window is a pointer, not a view.
2. **Expression** — *launch:* little for players to make yet; the Buttonwood is the first concession to buy into, the
   guild the first body to join. A booth or a keyed door anywhere is a row (grain). *Long term:* the Compact rewrites the
   city's look from the floor (title — the institutions are invariant, the look is theirs).
3a. **Immersion** — the street that runs itself is honest: a machine where no person works, the gap where hands would
   fill the doors, the bell that a real person answers. No lamp, stock or weather is claimed in prose. The booth's
   showing-out is the machine's house rule, not a hidden wall.
3b. **Participation** — the guild admits, the Buttonwood's seat is appointable, the PM's office answers the bell, the
   flag tells you whether the office is in. *Can the polity refuse us?* The look is theirs to rewrite; the PM's
   presence is public by the flag.
4. **Values** — the one undecidable choice: the booth removes a person. Decided as a house rule on the Authority's
   premises, by the machine, with a list that lifts by itself and an appeal (invariant: no player may remove another).
5. **Continuity** — the booth answers the same commands in every epoch (`teleport`, `tpa`); a record lock is the
   keycard's rung and later the aether lock's — the same `open`, a different record. Market Street's booth retires when
   the university district's TPA exists; its freight terminal may stay.
6. **Economy** — produces: a supply for the bar (four shops, a bank), a coffee house's sales, the studio's payroll.
   Consumes: the bar's money on restocks, a ride's mana. Demand was there first: the bar already restocks; coffee is
   the one NPC's whole job.
7. **Governance** — judges a person in two places: the booth's list (criterion: three show-outs in a day; appeal: the
   Authority through `conduct report`; tier: the Authority's house rule, C) and the keyed doors (criterion: the seat or
   the body; appeal: the seat's appointing authority; tier: whoever holds the premises' pen).

## The drive

### Blocking drive

1. *(instant · player)* A new character in the lounge reads `tpa`: **Market Street** and **Saxonberg** are on the board.
2. *(instant · player)* `teleport market` from the lounge: the first-jump line, then *Inside the TPA booth*; `go out` →
   *Market Street, the corner*, with the booth and Goodkin's in the room. A second `teleport` later shows only *The
   console chimes.*
3. *(instant · player)* A bystander on the corner sees *The console in the TPA booth chimes, and X steps out.*, and
   *X steps into the TPA booth. The console chimes.* when they leave.
4. *(short · staged)* One at a time: X stays inside after arriving → *please step out*, then shown out after the wait.
   While Y sits inside, W's `go booth` is refused (*The booth is occupied.*); Z rides in: Y is shown out first and Z
   arrives, and that show-out does not count against Y. Three asked-then-shown-out show-outs → X is refused at the
   booth; after the list's term, X gets in again (the clock staged).
5. *(instant · player)* Walk the street: corner → middle → far end; `look` in each of the eleven rooms (day), and
   `measure` the intertie in the alley.
6. *(instant · player)* At Goodkin's: `bank deposit 20` then `bank withdraw 5` — *Hello, neighbor.* / *There you go,
   neighbor.*, and the balance moves.
7. *(instant · player)* At the greengrocer, a person not buying for a business: `buy apples` → TRADE ONLY.
8. *(short · player; Mara's beat staged by the clock)* **The bar restocks from Market Street:** Mara posts a restock
   naming a Market Street shop; a player takes the runner's seat by `job apply`, claims it, rides, buys at the grocer (*The register rings.*) and the wine merchant (*The
   whistle shrills … The dumbwaiter rises.*), rides home, and the receiving bench takes it; the bar's stock rises and the
   bar's account is charged.
9. *(instant · player)* `teleport saxonberg` → the Square's booth; `go out`; `look` the Square (the plinth, the booth,
   Chamber Row's sheeting). Walk to each room in § The rooms and `look` (day).
10. *(instant · player)* The Buttonwood: `menu`, `order coffee` — the barista serves and the price is paid.
11. *(instant · player)* The Post: `tip 5` drops coin in the tips box; `go back` is refused for a stranger, and opens for
    a holder of one of the Post's two moderator seats (staged seat).
12. *(instant · staged)* The watch-house: the constables' room refuses a stranger and opens for a constable. The guild:
    `job apply` to the guild's ad, admitted; the members' room then opens for them and not for a non-member. Leaving the
    guild closes it again.
13. *(instant · staged)* The studio: the green room opens for the crew's seat only; while the show is live the set's ON
    AIR lamp is lit; the studio's payroll pays its crew (staged pay tick) — Pantera's Box Studios, live.
14. *(instant · staged)* The PM: with the PM in their office, the Mall and the Residence Gate show the flag flying; the PM
    leaves → the flagstaff is bare. Another player `ring bell` in the office → the PM, elsewhere, gets the notice;
    rung while the PM is signed out, the notice is there when they sign in.
15. *(short · staged)* **Light:** at night, `look` in every street room of both places and in each premises — none dark.
16. *(staged)* **A restart:** both booths stand on their stops, the board still lists both, a keyed door still opens
    for its seat's holder and refuses a stranger, the guild's member is still a member, the bar's restocked stock is
    still there, and the Buttonwood's money is where it was.

### Soak drive

- *(span)* A week of the bar restocking from Market Street (Mara's bounties, the nightly refill): the shops do not run
  dry, and the bar's money holds. Staged twin: step 8.
- *(span)* The booth's list over a week: a list entry lifts on its own. Staged twin: step 4.

## Acceptance criteria

- From the lounge, a new player reaches Market Street and Saxonberg by `teleport`, and both stops are on their board.
- Every one of Market Street's eleven rooms and Saxonberg's rooms and lots can be walked to and looked at, by day and by
  night, and none reads dark.
- Each Saxonberg room names whose pen holds it, and each board names the command that reads its system.
- A booth holds one person; a walker is refused while it is occupied; an arriving traveler is never refused; an idle
  occupant is shown out; a repeat blocker is refused for a while and then let in; a show-out for an arrival never counts.
- The first jump shows the full line once; every later jump shows *The console chimes.*
- A player who takes the bar's runner seat restocks from Market Street end to end with nothing staged but the clock,
  and no supply line of the bar points at a missing place.
- A trade counter refuses anyone not buying for a business; a count buys that many, or what the shelf holds.
- A stranger is refused at every keyed door; a seat's holder or a body's member is admitted; leaving the seat or body
  closes the door to them.
- The guild admits through its ad and its board shows a count, not names.
- Pantera's Box Studios pays its crew; the set's ON AIR lamp lights while the show is live.
- The flag flies exactly while the PM is in their office; the bell reaches the PM wherever they are, or at their next
  sign-in.
- After a restart, everything above reads back.

## Cross-references

- [saxonberg-city-slate](../slates/world/saxonberg-city-slate.md) § 8k, § 8l, the lots, the reuse ledger
- [eternal-city-slate](../slates/world/eternal-city-slate.md) § 6n, § 6o
- [fast-travel-slate](../slates/engine/fast-travel-slate.md) § The TPA booth
- [locks-requirements](./locks-requirements.md) § Keycards and the aether lock (the record rung) · [lock-slate](../slates/engine/lock-slate.md)
- [display-manifestation-slate](../slates/client/display-manifestation-slate.md) (the boards, later)
- build-3: `origin/build/launch-world-fold` — docs/requirements/launch-world-fold-requirements.md, its plan § The break list
- Subsystems: [fasttravel](../subsystems/fasttravel.md), [retail](../subsystems/retail.md), [attendant](../subsystems/attendant.md),
  [banking](../subsystems/banking.md), [boundary](../subsystems/boundary.md), [employment](../subsystems/employment.md),
  [governance](../subsystems/governance.md), [display](../subsystems/display.md), [energy](../subsystems/energy.md)
