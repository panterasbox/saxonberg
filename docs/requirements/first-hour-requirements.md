# The first hour — `score` and the TPA's words — requirements

**Kind:** feature
**Leads from:** content (the two verbs a new player meets in their first hour; the guide already teaches them)
**Scope:** 3 waves · 16 blocking-drive steps · packs `platform` (the `score` view, `profile`'s retirement) + `tpa`
(the board, `tpa register`, registration on arrival) + `wiki-starter` (the guide's two stale lines) · no shared
mechanism changes: Money reads the bank, Work reads seats, and both go through what already answers them.

A new player needs two things in their first hour that the game does not give them yet: **a glance at their own
character** (what am I like, what am I carrying, what have I got, what do I do) and **a terminal that tells them what a
trip needs before they take it**. The owner, writing the first-hour guide (2026-12-03): *"a score command that new players
can use to see their character at a glance … starting with the basics just so the player has some reference point"*, and
on the terminal: *"we dont want people finding about this for the first time when they're denied we want them to know
what trips require what and plan for it."* The guide (`guide:getting-around`, `guide:you-and-your-character`) is already
written against both.

Seeds: [go-live-slate](../slates/platform/go-live-slate.md) rows *First-hour gaps* (the `score` half only) and *The TPA's
words*; [fast-travel-slate § The TPA's words](../slates/engine/fast-travel-slate.md) **[DECIDED — the owner]**. Both are
**designed** (the owner's rulings are quoted in the rows); no compaction needed.

## What already exists

- **`score`** prints, as text, the identity card (name, species · sex · pronouns · age, address · country · status, the
  flavor, the bio, renown and named skills, the chronicle's first deeds) and **Your standing** (Play · Make · Renown,
  the note that Make and Fund live on your Compact character, Traits by band, a pointer to `standing` / `traits` /
  `competence` / `chronicle`). It has **no** body, carrying, money or work line, and no header naming your Compact
  character.
- **`profile [person]`** is the same card read by someone else, with **disclosure by relationship** already built: a
  stranger sees what they can see (the described look, species, country, status as the person's privacy allows), an
  introduced person also sees the name, the bio and the chronicle (as allowed); a person's privacy settings govern
  renown, competence and history. It already reads NPCs (whose renown, competence and chronicle always show). Bare
  `profile` is your own card.
- **The body line** is the BODY row on the shelf (*fresh · hurting · unsettled*): breath, hunger and thirst when they
  say something, pain, sleepiness, the mind. Nothing reads it as a line of text today.
- **Carrying**: `i` (the ledger: in hand · ready · worn · packed · the load words). No short summary exists outside the
  Explore card's *you* section.
- **Money**: no verb tells you the coin you carry; `bank` tells your balance at a branch or with the bank's app.
- **Work**: no verb lists the seats you hold. Jobs, government offices and Compact offices are each known to their own
  institution.
- **The Compact character** is chosen with `player compact`; `player show` says whether this is it.
- **The TPA's board** is what bare `teleport` reads at a terminal today: each stop with its posted fee and surcharge,
  times, *now boarding*, and *not yet registered* (only if you carry a pass). The **mana charge is not shown**, so the
  price on the board is not the price you pay.
- **`register`** writes the stop you stand at onto your pass. **Arriving by a ride registers nothing.** A ride to an
  unregistered stop is refused at the gate (*reach it another way and `register` first*) — the case the owner ruled
  must never be how anyone learns.
- **The born-with floor**: every pass already knows the lounge, the city's arrival terminal and the Crossroads.
- The new-here guide still says *type `teleport` to read its departures board* (`guide:new-here`).

**Therefore what is genuinely new here is:** four glance lines and a header on `score`, `score <who>` replacing
`profile`, the author's full read of an NPC, a board that states the whole price and whether you can go, a `tpa` noun
for the board and for registering, and registration by arriving.

## Goals

- A player types `score` and, in one screen, knows who they are, how their body is, what they carry, what money they
  have, and what work they hold — and which of their characters speaks for them in the Compact.
- One verb reads any character: yourself in full, anyone else as far as your relationship to them discloses, and an
  NPC in full to the person who authors the place it is in.
- A player at a terminal knows, before choosing, every stop's **full** fare and whether they can go there — and if they
  cannot, what would let them.
- Riding somewhere is enough to be able to ride back: arriving by the network registers the stop.
- The TPA's acts are words about the TPA (`tpa`, `tpa register`), and `teleport` is only the act of going.

## Non-goals

- **`route` showing a TPA hop's needs** (fast-travel-slate § The TPA's words item 4, second half) — `route` does not plan
  TPA hops at all today; planning across the network is routing work → [location-graph.md](../subsystems/location-graph.md)
  § routing / fast-travel-slate.
- **More `score` views** (`score --body`, `--money`, …) → later builds, as options on `score`, never new verbs (the
  owner's ruling on the row).
- **The rest of the First-hour row** — a Link Twitch/Kick button in Settings, the beta terms published, the starter
  phone posting on arrival, the sign at Gate A → go-live-slate, other go-live builds.
- **A money verb of its own** (cash on hand anywhere but `score`) → nowhere, deliberately: `i` lists coin as things,
  and `score` is the glance.
- **Changing how the bank, seats or the fare are decided** → nowhere: this build only reads them.
- **`who`** stays the online list, unchanged.

## Placement

- `score` and its glance: the **platform** pack's view (`cmd/social/people`), kernel controller — a character sheet is
  every game's, not a trade's. `profile`'s view retires; `profile` survives as a removable **default player alias** for
  a few months.
- `tpa` and `tpa register`: the **tpa** pack (`/system/tpa`), the board and the registration being the Authority's.
  `teleport` stays the kernel's act. **A second network needs no code** for its own board noun only if it ships its own
  view; that is the pack line the slate already drew (*you must not need the TPA to teleport*).
- The guide lines: **wiki-starter**.

## Collisions

- **The lounge terminal, the city's arrival terminal (Gate A), the Crossroads terminal** — the born-with stops. Their
  boards change shape; their gates do not.
- **Hinkley Hills and every other non-born-with stop** — reached on foot today and `register`ed; now reachable by riding
  once from anywhere the board shows ✓.
- **`profile` users** (players' muscle memory, the guide, any help text naming `profile`) — the alias keeps the word
  working; help and the guide name `score`.
- **The bank and the employment/office registries** — read, never written.
- **The starter phone** shows the pass; a player without a pass (a guest, a lost phone) meets the board's honest
  *you have no travel pass* line.

## The surface

### The command sheet

| verb | syntax | what it does |
|---|---|---|
| `score` | `score` · `score me` | your character in full: the Compact header, the card, **the glance** (Body · Carrying · Money · Work), your standing |
| `score` | `score <who>` | another character: a player's **public card** as your relationship discloses (what `profile` shows today); an NPC's public card, **or everything** if you hold the extent it stands in |
| `profile` | — | **retired as a view**; a removable default alias: `profile` → `score` (`alias unset profile` removes it) |
| `tpa` | `tpa` | at a terminal: its departures board |
| `tpa register` | `tpa register` | at a terminal you can arrive at: write this stop onto your pass |
| `register` | — | **retired** (no alias: it named nothing) |
| `teleport` | `teleport <stop>` | the act of going (unchanged). Bare `teleport` no longer reads a board (see the transcript) |

Doctrine check: one view, one word (`score`, `tpa`, `tpa register` as a subcommand of the institution's noun, as `house`,
`job`, `mod`); `verb subcommand`, never nested; `score <who>` is a target, not a subcommand.

### How a person gets the verb

- `score`: **innate** — every person, everywhere, awake or asleep (reading yourself is not an act in the world).
- `tpa`, `tpa register`: **a place** — standing at a TPA terminal (the terminal affords them, as it affords `register`
  today). Elsewhere `tpa` is not a verb you have; `help tpa` still explains it.
- Someone without a pass may read the board (*a timetable is public*) and is told what they lack.

### The transcript

**Your own score** (Ana, playing her Compact character, at the Crossroads):

```
> score
Ana Smallberries — your Compact character
  feline, female, she/her, adult
  @ana · From Terminus · new arrival
  A quiet newcomer who reads every sign twice.
  renown: unknown

  Body      fresh · hungry · unsettled
  Carrying  a lantern in your left hand · a satchel (3 things) · light load
  Money     ⊙4 on you · ⊙120 at Goodkin
  Work      Barback at Dave's Bar

Your standing
  Play: rising · Make: — · Renown: dormant
  Traits: curious (defined)
See `standing`, `traits`, `competence`, `chronicle` for the full detail.
```

- **Body** is the same words the shelf shows, in the shelf's order; at nothing to say: `well`.
- **Carrying**: what is in each hand, then each carried container with a count, then the load word (`nothing in your
  hands` · `light load` … `more than you can bear`). Worn clothes are not listed (`i` has them).
- **Money**: coin you carry · each bank account's balance with its bank's name. No account: `no bank account`. None of
  either: `no money`.
- **Work**: every seat you hold, comma-separated — a job as *position at place*, an office as its title (*Speaker of the
  Capital House*). None: `none yet`.

**On a character that is not your Compact character** the header reads:

```
Bea Smallberries — Ana speaks for your account in the Compact (`player compact` to change)
```

**Someone else** (Ana reads Iffy, a stranger; then after `introduce`):

```
> score iffy
A wiry ratfolk in a dock coat
  ratfolk, male, he/him, adult
  @iffy · From the Wharf
  renown: known
  You regard him warmly.
```

```
> score iffy
Iffy Kettleby
  ratfolk, male, he/him, adult
  @iffy · From the Wharf
  Runs numbers for whoever pays.
  renown: known · skilled: ropework (practiced)
```

No glance, no standing: those are yours alone. **An NPC** reads the same way; **an author** who holds the extent the
NPC stands in gets the whole sheet, glance included, with a first line saying why:

```
> score dave
(You author /world/lounge — the whole sheet.)
Dave
  …
  Body      fresh
  Carrying  a bar towel in your right hand · nothing else
  Money     …
  Work      Bartender at Dave's Bar
```

Nobody there: `Nobody here or online goes by "iffi".` (unchanged).

**The board** (Ana at the Crossroads terminal, with her pass):

```
> tpa
Departures — the Crossroads terminal:
  The Pantera's Box Lounge          free        ✓
  Terminus — Arrival Terminal       free        ✓
  Hinkley Hills                     ⊙12         ✗ not yet — reach it once, on foot or by another stop
  Hearts Delight                    ⊙18         ✓  «now boarding»
Mana is on the gate's meter (`teleport <stop> --channel` to bring your own).
Ride with `teleport <stop>`.
```

- The fare is the **whole price** you would pay now, mana included; channeling your own changes it, and the board
  prices it the way your setting says.
- **✓** you can go · **✗** why not, in words: *not yet — reach it once …* (unregistered), *needs a carrier pass*,
  *you can't cover it* (the fare is more than you can pay).
- No pass: the first line below the title is `You carry no travel pass — your phone shows it; without one you can read
  the board but not ride.`

**Registering on foot:**

```
> tpa register
Your pass records Hinkley Hills.
> tpa register
Your pass already has Hinkley Hills.
```

Refusals: `There's no terminal here.` · `This terminal only sends — there's nothing to record.` · `You carry no travel
pass to record onto.`

**Arriving by the network** (first time at a stop):

```
> teleport hearts delight
… (the ride, unchanged) …
Your pass records Hearts Delight.
```

said **once**, the first time only; arriving again says nothing.

**Retired words:**

```
> register
I don't know the verb "register". (At a terminal: `tpa register`.)
> teleport
Teleport where? Name a stop — at a terminal, `tpa` reads the board.
```

### What others see

None. `score` and `tpa` are read silently; registration says nothing to the room. (A ride's room lines are unchanged.)

### Names

`score`, `tpa`, `tpa register`; the glance's labels **Body · Carrying · Money · Work**; *your Compact character*;
*travel pass* (the guide's word for the credential); ✓ / ✗ on the board.

### Defaults and settings

- `profile` is a **default player alias** for `score`, removable with `alias unset profile`.
- The board prices mana by the player's existing channel/meter preference (`--channel` / `--meter` unchanged).
- What a stranger sees of you stays governed by your existing privacy settings.

### Costs and who may

- `score`, `tpa`, `tpa register`: free, instant.
- An NPC's full sheet: whoever **holds the extent** the NPC stands in (authorial authority — the author's testing case).
  Wizardry alone grants nothing.
- Registering by arrival costs nothing beyond the ride.

### What happens on its own

- **Arriving by a TPA ride registers the destination stop** on the rider's pass, with one line the first time.
  Nothing else moves or decides on its own.

### The author's surface

None new — the board reads the network's existing rows (routes, fees, surcharges, the born-with floor).

### Who carries it

- `score`'s glance reads **any** character: a player (always, of themselves), and an NPC (Cast or Extra) for its
  author. An animal or a construct has no `score` of its own (no person to read it); `score <a kept animal>` shows its
  public card like any NPC. Extras have no money or seats; the lines say `no money` / `none yet` honestly.
- Registration by arrival: **players with a pass** (passes are players'; NPCs do not ride the network today —
  fast-travel-slate).

### The examples it ships

None — this ships no substrate others build on; the glance's four lines are reads of systems that already exist.

### The screen

Text in the transcript, as `score` and the board are today. No card, no new widget.

## Surface decisions

### The board's fare is the whole price

The board today shows the posted fee and surcharge and leaves out the mana charge, so the number on the board is not
the number you pay. **The board states the full fare you would pay now, priced by your channel preference.** Lens 3a
(the fiction cannot betray itself: a price board that understates the price is a lie the model would back with a
refusal) and the owner's ruling (*know what trips require before you go*).

### The bank balance on `score`

The bank's balance is otherwise read at a branch or with the bank's app. **`score` shows it anyway** — the owner named
*in the bank* on the row, and a person knows what they have in their own account; the branch and the app remain where
you *do* banking (deposit, draw, statement). ⚠ **For the owner's eye**: if the bank's app should keep the balance as
its own reason to exist, Money would show *on you* only and point at the app.

### `score <who>` keeps `profile`'s disclosure exactly

The fold is a rename of the act, not a new disclosure policy: what `profile x` shows today is what `score x` shows. The
one addition is the author's full sheet of an NPC (the row's *everything if you hold the extent it is in*).

### Bare `teleport`

`teleport` is the act; the board is the Authority's (`tpa`). Bare `teleport` becomes a prompt for a destination that
names `tpa` when you stand at a terminal (lens 2: the kernel's verb stays network-neutral; the node supplies its own
pointer).

## Lens pass

1. **Pedagogy** — No Discipline exercised; what it teaches is **the world's own rules made legible**: a trip has a price
   and a precondition, and the board says both (derivable, never discovered by refusal). *Invariant*: no requirement is
   learned by being refused.
2. **Expression** — Authors gain the full read of the NPCs in their extent, which is how they check what they built;
   nothing else new. The board prices whatever the network's rows say. *Grain.*
3a. **Immersion** — The board stops understating its price; a pass that records where you have *been taken* is the
   ticket you hold. `score` is a character sheet — out of the fiction, as `help` is — and its body line is the felt
   words, never a number (measurement.md's no-gauge reading). *Invariant.*
3b. **Participation** — None new: no role opens. (Gap recorded: a TPA clerk who registers you by hand is a job the
   network could afford later — fast-travel-slate.)
4. **Values** — Disclosure by relationship is unchanged: what others see of you is your choice (privacy settings); the
   only new reader is the author of the place, whose authority already lets them edit the NPC. Showing your own bank
   balance to yourself decides nothing for anyone else.
5. **Continuity** — `score` answers the same in every epoch; the board answers the same commands for any network a
   later epoch runs (the TravelNode shape), and *Work* lists seats of whatever institution exists.
6. **Economy** — Produces nothing, consumes nothing; the fare is unchanged, only stated whole. Demand was there first:
   the guide's two pages were written and could not be followed.
7. **Governance** — Judges no one. The author's full read rests on held extent (the existing criterion; appeal is the
   title chain).

Launch reality and long-term design are the same here: nothing is deferred to a later mechanism except `route`'s TPA
hops (non-goal) and more `score` options.

## The drive

### Blocking drive

All `instant`. Each step names how it asserts: **player** (player verbs only) or **staged** (wizard setup allowed).

1. **player** — A fresh player in the lounge types `score`: the header names them *your Compact character*; the card;
   `Body well` (or the shelf's words); `Carrying nothing in your hands`; `Money` shows the starter coin and *no bank
   account*; `Work none yet`; the standing block.
2. **staged** — Make them hungry, put a lantern in a hand and a satchel with three things on them: `score`'s Body and
   Carrying lines match the shelf's words and the `i` ledger.
3. **player** — Open a bank account and deposit at a branch, walk away: `score`'s Money line shows the coin left on you
   and the balance with the bank's name.
4. **staged** — Give them a job seat (hire) and a government office: `score`'s Work lists both.
5. **player** — A second character on the same account: `score`'s header says the first is the Compact character, with
   `player compact` named.
6. **player** — `score <a stranger player>`: the public card only, no glance, no standing; after `introduce`, the name
   and bio appear.
7. **player** — `score <an NPC>` as an ordinary player: the public card only.
8. **staged** — `score <the same NPC>` by a player holding the extent it stands in: the whole sheet, with the line
   saying why.
9. **player** — `profile <someone>` gives the same as `score <someone>`; `alias unset profile`, then `profile` is not a
   verb.
10. **player** — At the lounge terminal, `tpa`: every stop, free born-with hops ✓, a non-born-with stop ✗ with the
    words, and a priced stop whose shown fare equals what the next step charges.
11. **player** — Ride to a priced stop: the charge equals the board's fare; *Your pass records <stop>.* the first time;
    back at the lounge, `tpa` shows that stop ✓; ride there again — nothing said.
12. **player** — Walk (or stage the walk) to a terminal not on the pass, `tpa register`: recorded; again: *already*.
    At a departures-only terminal: the refusal.
13. **player** — `register` → unknown verb with the pointer; bare `teleport` at a terminal → *Teleport where?* naming
    `tpa`.
14. **staged** — A player with no pass at a terminal: `tpa` reads the board with the no-pass line; `tpa register`
    refuses.
15. **staged** — A player who can't cover a fare: the board marks that stop ✗ *you can't cover it* before they try.
16. **staged** — **Restart**: a stop registered by arrival and one by `tpa register` are both still ✓ after the world
    restarts; `score` reads the same Money and Work.

(Light: no new places.)

### Soak drive

None — nothing here runs on the clock.

## Acceptance criteria

- A new player can learn, from `score` alone, their body's state, what they carry, their money on hand and in the bank,
  and their work — with no number where the body is concerned.
- `score <anyone>` never shows another player more than `profile` showed them before this build.
- An author sees the full sheet of an NPC in their extent; nobody else does.
- No player is refused a ride for a reason the board did not show them first.
- The fare on the board is the amount charged.
- A ride's destination is a stop the rider can ride back to.
- `register` and the bare-`teleport` board are gone; `profile` still works until its alias is removed; the guide's
  pages name `score`, `tpa` and `tpa register`.

## Reuse ledger for the plan

(Kept here rather than in the slate because both seed slates are shared by the four go-live builds running now.)

| need | what already does it |
|---|---|
| the card + standing | `score`'s composer (`ProfileLogic.composeCard` / `ProfileControllerBase`) — extend, don't fork |
| disclosure | `profile`'s recognition + privacy reads — reused as is |
| the Compact character | `CompactApi.compactCharacterOf` |
| the body line | the BODY row's own words (`bodyState`) — the same order the shelf joins |
| carrying | the ledger's reads (`QueryController.ledger`) and `burdenWords` |
| money | bank balances through `BankingApi` (owner-only reads); coin on hand has **no public read** today |
| work | employment seats, government offices, Compact offices — **no single read** today |
| the board, the fare | the tpa pack's `renderDepartures` and its fare arithmetic (fee + surcharge + mana) |
| registration | `register`'s controller; the credential's stop list |
| extent held | `AccessApi.heldExtents` / `canAtPath` |
| the alias | `defaultAliases:` on a view |

## Cross-references

- Seeds: [go-live-slate](../slates/platform/go-live-slate.md) · [fast-travel-slate § The TPA's words](../slates/engine/fast-travel-slate.md)
- Subsystems: [identity.md](../subsystems/identity.md) · [governance.md](../subsystems/governance.md) ·
  [fasttravel.md](../subsystems/fasttravel.md) · [banking.md](../subsystems/banking.md) ·
  [employment.md](../subsystems/employment.md) · [carrying.md](../subsystems/carrying.md) ·
  [exertion.md](../subsystems/exertion.md) · [shell-alias.md](../subsystems/shell-alias.md)
- The guide: `guide:getting-around`, `guide:you-and-your-character`, `guide:new-here`
