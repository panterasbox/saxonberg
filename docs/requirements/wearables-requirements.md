# Wearables — requirements

> **Agreed** with the owner, 2026-12-25 (*"placeholders are fine, requirements agreed"*).

**Kind:** feature
**Leads from:** kernel — first consumers: the testbed's cobbler and farrier (this build), the shipped canvas shoes, leather
boots and wool socks, and the culture build's hold boots.
**Scope estimate:** ~10 waves · 30 blocking-drive steps · packs: platform, species-and-names, generic-objects,
trade-tanning, trade-tailoring, trade-smithing, eternal-city, panterasbox-lounge, test-fixtures · ⚠ shared mechanisms change (the
step of every walking body, `wear`, the sleeper's wake, the calendar) — the plan owes a consumer census.

*Your body has a size, and what you wear on it, walk on with it and keep time with on it answers to that body.* Bodies
gain their own height and foot length, inherited; garments and shoes come in sizes or are cut to you; the ground acts
on your feet and a sole stands between; a step over a hazard can trip you, decided by the step and never by a roll;
and every timepiece answers *what time is it* and *how long has it been* at its own ceiling, the smartwatch also
mirroring your own body back to you. Seeding slate: [wearables-slate](../slates/engine/wearables-slate.md) (designed
2026-12-25; its reuse ledger is the plan's).

## What already exists

- **Fit** (textiles.md, embodiment.md § *Fit*): a garment is cut to a body or is stock (the plan's average body);
  loose costs warmth, tight costs burden and seam wear, past a distance it will not go on. `wear` says *"It is tight
  on you."* / *"It hangs loose on you."* — and nothing else anywhere shows fit.
- **Every human is 1.75 m.** Stature is the species'; only girth varies, through mass.
- **Measuring a person**: tailoring's `measure figure` (with a measure book) writes a body's measure; `cut … --for
  <someone>` cuts to it; `sew`, `alter`; `fit sole to boots` resoles. The only cobbler (Mayfield Row) repairs, and
  lives in the test world.
- **Footwear rows**: canvas shoes, leather boots (*"The stout soles turn the broken glass of an alley that would open a
  bare foot."*), wool socks; the culture build adds hold boots. One `feet` slot, layered. No wrist slot.
- **Hazards** (hazard.md): armed → sprung traps on a step, concealed, delivered by the weapon grammar. **No friction
  or grip anywhere.**
- **The ground** derives its kind from the floor's material; weather wets it, puddles, snow and frost.
- **The record of harm** (Harm Act 0.3, the accountability ledger); dirt remembers who left it (`leftBy`).
- **House rules** (sanitation): a holder's norms, which play tropes and **never refuse**.
- **Time**: bare `calendar` is the phone's clock (*"Now: 14:05, Fourday the 3rd of Thaw."*); `calendar add` entries;
  only a clinician's date pings. The pocket watch and `wind`/`adjust` are University Avenue's (test world), drift a
  constant. No stopwatch, timer or alarm.
- **Readings**: `measure`/`analyze <channel>` over reading rows; medicine's `patient` and `blood`.
- **Culture** (culture.md, merged 2026-12-25): every alpha player is raised in Terminus; a Cast row names its upbringing;
  garments carry `culture:`/`expresses:`; ⚠ *no kernel code reads a person's culture beyond the creation-time
  defaults*; practices other than holidays are wiki-only at alpha.

**Therefore what is genuinely new here is:** bodies of their own size (inherited); sizes on stock goods; a shoe made to
a foot; grip, footing and the trip; the ground acting on a bare foot; calluses and natural soles; the wrist and two
watches; the timer, stopwatch, alarm, reminders and snooze; drift from a watch's mechanism; the smartwatch's readings
of your body.

## Goals

- A body is its own height and foot length, inherited from its parents (implicit until lineage), and others see it.
- Stock garments and shoes are sold in sizes; a cobbler makes a shoe to one foot; a tailor already cuts to a body.
- Shoes that are too small blister; too big, they make a stumble likelier; socks take up the gap.
- The ground acts on a bare foot (abrasion, glass, cold, filth, grip); a sole stands between.
- A step can trip you over a hazard you could have read, decided by the step; a hazard someone left is their
  negligence, on the record of harm.
- Calluses toughen a bare walker; some species are born with soles.
- A wristwatch and a smartwatch can be worn (in the test world at alpha); a mechanical watch drifts as its mechanism
  decides, and any person can wind and set it.
- Every person with a phone has a timer, a stopwatch, an alarm, and reminders with snooze.
- The smartwatch shows its wearer their own body, the equanimity number included.

## Non-goals

- Real parents, the gallery and rerolls → lineage-slate (its demo build). This build ships the seam they fill.
- Choosing a size at character creation → nowhere, deliberately (owner: size is inherited).
- A culture read by the kernel (shoes off because *you* are of a culture) → culture-slate; at alpha a place's house
  rule says it (the no-degree gate).
- Watches in the launch world → nowhere at alpha (owner R10); test world only.
- The reference chain (observatory, time ball, bells), longitude, sundials, local time, the clockmaker's trade and its
  Discipline → horology-slate.
- The rest of horsemanship (riding as negotiation, tack and saddle fit, the horse trade, hoof trimming) →
  horsemanship-slate.
- A cobbler in the launch world → nowhere at alpha (owner, 2026-12-25: *"no cobbler"*).
- Laundry of socks, foot washing as a trade → laundry-slate (no alpha laundry).
- A refusal at the door for shoes → nowhere, deliberately: house rules never refuse (sanitation).
- Mixed-species parents, hybrid sizes → lineage-slate.

## Placement

- **Kernel (platform):** inherited body measurements, size charts, footing and grip, the ground on the foot, calluses,
  natural soles (a species capability), wrist slots, the watch mechanism and `wind`/`adjust`, the smartwatch as a device
  kind, the clock tools, reminders. Any copy of the game wants bodies, shoes, ground and clocks.
- **trade-tanning / trade-tailoring:** shoemaking to a foot (a `shoes`/`boots` pattern over leather).
- **Launch content is not this build's** (owner, 2026-12-27): `eternal-city`, `saxonberg` and Dave's Bar stay as they are,
  and no launch place lists a hazard. The exceptions are three facts about two people: Dave's height, Tolla's height and
  foot, and her boots cut to it.
- **trade-smithing:** the horseshoe, forged and fitted.
- **generic-objects / panterasbox-lounge:** size bands on the shipped footwear and the hold boots; size charts.
- **test-fixtures — the testbed** (owner: *"the testbed is what I meant"*): every reference example of this build —
  the cobbler (Ottilie Marrow, moved from Mayfield Row), the farrier at the testbed's forge, a shod horse, the shop's
  size run, the wristwatch, the smartwatch, a mechanical stopwatch, an hourglass, a bell alarm clock, a glass-strewn
  floor and a wet cobbled yard. ⭐ **Out of Terminus into the testbed**: Mayfield Row's cobbler, University Avenue's
  watch (its `wind`/`adjust` become the platform's), the Terminus general store's pocket watch and boots stock — so
  the testbed's references grow complete and Terminus can be rebuilt clean.
- A second cobbler is rows only.

## Collisions

- **Every floor** gains footing, but **hazards are authored** — a place opts in (*a loose cobble here*) and
  the default is none. No launch place lists one.
  Everywhere, rain still wets the ground and a
  dropped thing lies where it fell.
- **Terminus (test world)** gives up its cobbler, its watch and the general store's watch and boots to the testbed.
- **Horses** (test world) gain hooves that wear and shoes that are thrown.
- **Every walking body** — players, Cast, Extras, animals — now steps with a margin.
- **`wear`** gains sizes, shoe fit and the wrist; **`look`** at a garment gains its size and fit.
- **The phone** gains a Clock app; **the calendar** gains reminders (front-page build changes the calendar's views —
  the plan rebases on it).
- **The sleeper** gains a felt stimulus.
- **The culture build's hold boots** gain a size, and Tolla's are cut to her.

## The surface

### The command sheet

| command | syntax | new / changed |
|---|---|---|
| `wear` | `wear <thing> [--left\|--right]` | changed: sizes; a watch goes on a wrist, left by default |
| `look` | `look <garment>` | changed: its size, and how it would fit you |
| `measure figure` | `measure figure [<someone>]` | changed: writes the foot too, and names the size each would take |
| `cut` | `cut <leather> --for <someone> [with <tools>]` | unchanged syntax; leather cut to a foot |
| `sew` | `sew <pieces> [kit] --pattern shoes\|boots\|…` | changed: two footwear patterns |
| `buy` | `buy <thing> [<count>] [--size <size>]` | changed: `--size` picks the band; bare picks the in-stock size nearest your foot or body, among those cut for your people, and the line names it. The shipped count is untouched |
| `measure` / `analyze` | `measure pulse`, `measure calm`, `measure body` · `analyze pulse <someone>` | new reading channels |
| `wind` | `wind <watch>` | moved to the platform: every mechanical timepiece |
| `adjust` | `adjust <watch> <HH:MM>` | moved to the platform |
| `timer` | `timer <span> [<label>] [with <timekeeper>]` · `timer` · `timer cancel [<label>]` | new; bare picks the most exact timekeeper in reach, `with` picks yours (`timer 4m with hourglass`) — likewise `stopwatch` and `alarm` |
| `stopwatch` | `stopwatch` · `stopwatch start` · `stopwatch stop` · `stopwatch lap` | new |
| `alarm` | `alarm <HH:MM> [<label>] [--every day]` · `alarm` · `alarm cancel <HH:MM\|label>` | new |
| `calendar add` | `calendar add <date> [<time>] <words…> [--remind <span>]` | changed: `--remind` |
| `calendar snooze` | `calendar snooze [<span>]` | new — the last reminder, again in a span (default 10 minutes) |

No verb takes a device option (aether-devices doctrine). There is no `trip` verb; there is no careful-walk verb —
`sneak` and `crawl` already watch the ground.

### How a person gets the verb

| verb | given by | without it |
|---|---|---|
| `wear`, `look`, `analyze pulse` | innate | — |
| `wind`, `adjust` | a mechanical timepiece you hold, wear or can reach | you do not have the verb |
| `measure figure` | a measure book (tailoring) | *"There is no book here to write it in…"* (shipped) |
| `cut`/`sew` footwear | leather, a cutting tool, a cobbler's kit; the pattern is in the kit | the shipped refusals |
| `buy … --size` | a counter that sells it | the shipped refusals |
| `timer`, `stopwatch`, `alarm` | (owner, 2026-12-27) the **Clock** app gives all three, on every line (free, like Calendar), shown by any device that reaches the line; an hourglass gives `timer`, a stopwatch `stopwatch`, a bell alarm clock `alarm`, held or in the room; `timer` is also the person's own, because they can count | `timer` with nothing → you count in your head (below); `alarm`/`stopwatch` → the shipped refusal for an app that isn't reachable or installed |
| `measure pulse`/`calm`/`body` | a smartwatch you wear (the instrument) | the shipped instrument refusal: *"…It wants a watch that reads the body."* |
| `calendar --remind`, `snooze` | the Calendar app (shipped) | *"You have no calendar."* (shipped) |

### The transcript

Lines quoted as they ship are marked *(shipped)*.

**Size, wearing, looking**
```
> measure figure
You run the tape over yourself and write it in.                      (shipped)
You take a size L in coats and shirts, and a 4 in shoes.
> look canvas shoes
Simple lace-up canvas shoes, broken in at the heel. …                (shipped)
They are a size 2. They would pinch you.
> wear canvas shoes
You put on canvas shoes. They pinch.
> wear leather boots
You put on leather boots. They are loose on you.
(boots off, socks first — a sock never goes on over a boot)
> wear wool socks
You put on wool socks.
> wear leather boots
You put on leather boots. They sit snug over the socks.
> buy canvas-shoes --size 4
You buy canvas shoes (4) for 3z.
> buy canvas-shoes
You buy canvas shoes (4) for 3z.                                        (the size nearest your foot)
> buy canvas-shoes --size 9
There is no size 9 in canvas shoes. They come in 1 to 5.
> buy canvas-shoes --size 5
The shelf is bare of "canvas-shoes" in a 5. It is sold here — there is just none of it today.
> look me
… You are tall for a human, and lean.
```
Garment sizes: **S · M · L**. Shoe sizes: **1 · 2 · 3 · 4 · 5** (the shipped default chart; a row changes it).

**Blisters**
```
(after a long walk in shoes a size too small)
Your heels are rubbing raw in canvas shoes.
> look me
… Your heels are blistered.
> remove canvas shoes
You take off canvas shoes.                                              (shipped)
```

**The cobbler — stock and bespoke** (the testbed)
```
> look
Marrow's
A low room that smells of leather and wax and feet. …                  (shipped prose, moved)
Ottilie Marrow is here, a cobbler.
On the shelves: canvas-shoes (1–5) (3z), leather-boots (1–5) (8z), wool-socks (1z).
> menu
Boots, made to your foot — 20z, the next day.
Shoes, made to your foot — 12z, the next day.
Resoling — 3z.
> order boots
Ottilie takes your foot on a sheet of paper. "Boots to your foot. Come back tomorrow."
You pay Ottilie 20z.
(a game day later, back in the shop)
Ottilie hands you leather boots made to your foot.
> wear leather boots
You put on leather boots.                                               (fit is good: nothing said)
> order resole for boots
…
```
Whoever is on shift hands a finished order over, and the shop keeps it until you come: it is paid for.

`order` is the shipped verb for a menu or a tariff (*"something made or sold … or a service"*); a made-to-measure
order takes a day, and the maker hands it over the next time you are in the shop.

**Horseshoes and the farrier** (the testbed's forge)
```
> look mare
… She is shod. Her near fore shoe is loose.
(walking her on the cobbled yard)
The mare throws a shoe. She goes lame on the near fore.
> order shoeing for mare
Garrick lifts the mare's foot, trims the hoof and fits a hot shoe; the smoke smells of burnt horn.
You pay Garrick 4z.
> look mare
… She is shod all round.
(by hand, at the forge)
> forge horseshoe
> fit horseshoe to mare
You fit the horseshoe to the mare's near fore and nail it home.
(on wet setts, iron shoes without studs)
The mare slips on the wet stone and scrambles up.
```

**A hooved person** (a centaur, a satyr)
```
> wear canvas shoes
canvas shoes was not cut for a body like yours — it will not go on.   (shipped refusal)
> order shoeing for me
Garrick lifts your hoof onto his knee, trims it and fits a hot shoe.
You pay Garrick 4z.
(a satyr's cloven hoof takes a shoe in two halves, as an ox's does)
Garrick fits a two-piece shoe to each of your cloven hooves.
```

**Footing and the trip**
```
> look
… A broken bottle lies in pieces on the floor.
> look floor
… A broken bottle lies in pieces on the floor.          (the place's own floor, then what lies on it)
(running across the testbed's cobbled yard at night, in boots a size too big, the cobbles wet)
You catch your foot on a loose cobble and go sprawling. Your coffee goes flying.
You are lying down.
> look me
… Your left ankle is turned.
(barefoot, crossing the broken bottle)
You step on broken glass. It opens the sole of your foot.
```

**Barefoot, calluses, natural soles**
```
> look me
… You are barefoot. Your feet are filthy.
(after weeks barefoot)
… The soles of your feet are hard as leather.
(walking barefoot on ice)
Your bare feet ache with the cold.
```

**Timer, stopwatch, alarm, reminders**
```
> timer 4m tea
Timer set: tea, 4 minutes.
(4 real minutes later)
Your phone chimes: tea.
> timer
No timers running.
> timer 10m
(with nothing to keep time)
You start counting.
(about ten minutes later)
About ten minutes have gone by, you reckon.
> stopwatch start
The stopwatch is running.
> stopwatch lap
Lap: 1 minute 12 seconds.
> stopwatch stop
Stopped at 3 minutes 40 seconds.
> alarm 07:00 --every day
Alarm set for 07:00, every day.
(asleep, phone on speaker)
Your phone rings: 07:00.                    → you wake; so does anyone in the room
(asleep, smartwatch on)
Your watch taps at your wrist: 07:00.       → you wake; nobody else does
> calendar add 2027-01-02 10:00 The show --remind 30m
Added: The show, Twoday the 2nd of Frost at 10:00 — reminder 30 minutes before.
(30 minutes before)
Your calendar: The show, in 30 minutes.
> calendar snooze
Reminded again in 10 minutes.
> alarm
No alarms set.
> alarm cancel 08:00
You have no alarm at 08:00.
```
An **alarm** is read on the **game clock** the phone shows, and `--every day` is every game day (about 5.6 real hours);
a real-world time is `calendar add … --remind`. Every other span is a **real** span (the clock app's existing rule — nobody converts 4.25× in their head).

**Watches**
```
> wear watch
You put on a wristwatch, on your left wrist.
> look watch
A steel wristwatch on a leather strap. The dial reads 14:07.
> wind watch
You wind the wristwatch; the mainspring tightens with a soft ratchet.  (shipped words, now any watch)
> adjust watch 14:05
You thumb the crown and set the wristwatch to 14:05.                   (shipped)
(a week of game time, worn in the cold)
> look watch
… The dial reads 14:19.                       (it has gained; the plan's drift)
```

**The smartwatch**
```
> wear smartwatch
You put on a smartwatch, on your left wrist.
> measure body
Pulse 72. Temperature 36.8°. Blood alcohol 0.00%. Calm 61.
Asleep 6 h of the last day; you are short 1 h.
Walked 4.2 km today.
> measure pulse
Pulse 112.
> analyze pulse iffy
(two fingers on Iffy's wrist)
Iffy's pulse is quick — somewhere over a hundred.
> measure calm iffy
Its readings are its wearer's.
```

**The remaining lines** (approved by the owner, 2026-12-25: *"this is all fine"*)

| when | line |
|---|---|
| `look <person>`, height | *very short · short · tall · very tall for a human*; an average body says nothing |
| `look <garment>`, size | *It is a size M.* |
| `look <garment>`, cut for another people | *They are a halfling's size 3.* |
| `buy` where nothing is cut for your people | *Nothing here is cut for a troll.* |
| `measure figure`, outside every band | *Nothing off the shelf will fit you; have it made.* |
| raw soles | *The soles of your feet are rubbed raw.* |
| a person slips | *Your feet go out from under you on the wet stone.* |
| a trip with empty hands | the trip line without its last sentence |
| hooves | *Your near shoe is loose.* · *You throw a shoe, and the hoof bruises.* · *Your hooves are worn short.* |
| `timer` / `timer cancel` | *tea: 2 minutes left.* · *Timer cancelled: tea.* |
| `alarm cancel` | *Alarm cancelled: 07:00.* |
| `stopwatch` | *Running: 1 minute 12 seconds.* · *The stopwatch is stopped at zero.* |
| `look` hourglass / alarm clock | *The sand is running.* · *It is set for 07:00.* |
| `look` smartwatch / dead | *Its screen shows 14:07.* · *Its screen is dark.* |
| `wear <thing> --left` with no side | *That doesn't go on one side.* |
| `measure pulse`/`calm`/`body` on another | *Its readings are its wearer's.* |
| `analyze pulse <someone>` | *slow · steady · quick · racing* |
| a commission not ready | *"Not yet. Tomorrow."* |

**And these** (approved by the owner, 2026-12-27):

| when | line |
|---|---|
| a phone on `vibrate` | *Your phone buzzes against you: 07:00.* · for a timer, *Your phone buzzes against you: tea.* |
| a phone on `silent`, an implant | *Your clock: 07:00.* |
| somebody else slips | *Iffy's feet go out from under her on the wet stone.*, and after it the shipped *Iffy lets go of a cup.* when something flew |
| `look <horse>`, a shoe thrown and others still on | *She has thrown a shoe.* · your own body, *You have thrown a shoe.* |
| frostbite lands in bare feet on ice | *Your feet have gone numb and white.*: once, to its owner |
| a pair of one piece wears through | *Your canvas shoes have worn through.*: once, to the wearer; again only after a mend |
| the first sole goes, of a pair that counts its soles as parts | *One of the soles of your leather boots has worn through.*: the same |
| `order shoeing for` or `fit horseshoe to` another person | *They'd have to order it themselves.* · a beast that is somebody else's keeps the shipped *That isn't yours.* |

⚠ The transcripts above type `look`, `wear` and `remove canvas shoes` unquoted. The shipped rule for every verb is that a
name with a space in it is quoted, and a line that did not is told the one to type (*Too many words — quote a name with a
space in it: wear "canvas shoes"*). `remove` broke that rule and follows it now. Binding such a name unquoted would change
it for every verb, and is the owner's to decide.

### What others see

- **A trip:** *"Iffy catches a foot on a loose cobble and goes sprawling. Her coffee goes flying."* — to the room.
- **Glass underfoot:** *"Iffy steps on broken glass and pulls up short."*
- **Alarms:** a phone on speaker or a bell clock — *"A phone rings."* / *"An alarm clock clangs."* — heard as sound
  through the shipped hearing; it wakes sleepers by the shipped rules. A smartwatch's tap: nothing.
- **A glance at a watch:** *"Iffy glances at her wrist."*
- **Size:** `look <person>` — *"tall for a human, and lean"*; a stranger's feet: *"barefoot"*.
- **A smartwatch on someone:** `look iffy's watch` shows the time and nothing of her body.

### Names

Garment sizes **S, M, L**; shoe sizes **1–5**; **the Clock** app; **timer, stopwatch, alarm**; **reminder**,
**snooze**; **wristwatch**, **smartwatch**, **hourglass**, **alarm clock**; **calluses**; reading channels
**pulse, calm, body**; **horseshoe**, **farrier** (Garrick, placeholder), **studs**; **lame**; the cobbler
**Ottilie Marrow** (shipped);
**footing** (docs only — the player sees ground, not a word for the system).

### Defaults and settings

- Born size: inherited; a Cast row may state it.
- Stock garments without a size are a human's **M** / **3** (today's stock = the average body).
- `wear` a watch: left wrist.
- `calendar snooze`: 10 minutes. `timer`'s label: none. `alarm`'s repeat: once.
- A phone's alarm and timer manifest by the setting **`phone.alerts`**: `aloud` (default) · `vibrate` · `silent`
  (`settings set phone.alerts vibrate`). `vibrate` is felt by whoever carries it; `silent` shows on the screen only.
  Earbuds → aether-devices-slate.
- ⭐ **Sizes are relative to a people**: a 3 is the average foot of the people it was cut for, so a halfling's M is
  not a human's. One default chart scales to every species; a row changes it.
- **Issued clothes fit**: a starting outfit, an NPC's costume and a seat's work clothes come in the wearer's own
  people's nearest size (a row that states its own cut keeps it — Tolla's boots).

### Costs and who may

- Stock shoes keep today's prices in every size. Bespoke boots 20z, shoes 12z, the next game day; resoling 3z;
  shoeing a horse 4z (placeholders; the tariff rows set them).
- The Clock app: free, on every line, uninstallable like Calendar.
- Anyone may wind or set a watch they hold or wear; a smartwatch's readings are only its wearer's.

### What happens on its own

- **The step.** Every step of every walking body reads the ground's hazards against its margin. *Fires on:* every
  crossing by `go` (walk, run, sneak, crawl, climb, swim never), and moving within a place does not.
- **Hazards** are what a place lists and what people leave. Wet stone and ice are there while the ground is wet or
  frozen; a dropped thing is a hazard where it lies until picked up. Nothing spawns one (owner, 2026-12-27).
- **Blisters** build with distance walked in tight shoes; **calluses** build with distance barefoot and fade shod.
- **Cold** through a bare foot on ice or snow; **soiling** of bare feet on mire, filth or waste.
- **Timers, alarms and reminders** fire at their real moment, even while you are offline (they wait like
  notifications); an alarm while asleep is a stimulus.
- **A mechanical watch** runs down and drifts; it stops when unwound.
- **A smartwatch's battery** drains; dead, it is a bare wrist.

### The tropes it plays

- **The careless host** — cast: whoever left the hazard (host, staff, a patron) and whoever trips; venue: the place;
  beats: *left a hazard*, *tripped on it* (both new, versioned); norm: the place's house rules on its floor (a kept
  floor by default where staff wash or sweep); writes: regard toward the leaver, the record of harm (negligence).
- **The honored custom** — cast: a guest; venue: a place whose house rule says shoes off; beats: *entered*,
  *took off shoes* / *kept them on* (new); norm: the house rule; writes: regard from the holder.
- The trip with no one to blame, sizes, watches: none — neutral by design.

### The law's notes

- **Harm Act 0.3** (*the record of harm: who harmed whom, on what terms, and whether the one harmed consented*):
  negligence writes here — harm by whoever left the hazard, unconsented. 0.4's gap (*no reader shows a person the
  harms done to them*) stays the Harm Act's, not this build's.
- **House Rules Act**: the footwear norm is a new clause key (`footwear: off | required`) — a norm, never a wall.

### The author's surface

- A species row: stature and foot (mean, spread, heritability); its sole (`skin` · `pad` · `hoof` · `claw` · `scale`).
- A Cast row: its person's height and foot; *barefoot* as an outfit choice (and calluses start hard).
- A size chart row; the sizes a stock line carries, and the peoples it is cut for (human when unstated).
- A place's footing: authored hazards (a loose cobble, a root, a curb, a step down) and how slippery its floor runs.
- A material row's grip.
- A house rule's footwear clause.
- A timepiece row: its escapement, grade, interval (an hourglass), loudness (an alarm clock).
- A garment's culture (the culture build's `culture:`/`expresses:`).

### Who carries it

| state | player | Cast | Extra | animal | construct |
|---|---|---|---|---|---|
| inherited size | yes | yes (or its row) | yes, each copy | yes | no — made to its plan |
| footing, trips | yes | yes | yes | yes (a shod horse slips on wet setts) | yes |
| hooves wear; shoes thrown | hooved peoples | hooved peoples | hooved peoples | hoofed animals | — |
| the ground on a bare foot | yes | yes | yes | yes, through its sole | no — no feeling foot |
| blisters | yes | yes | yes | no — no shoes | no |
| calluses | yes | yes | from its row (no spine) | no — natural soles instead | no |
| timers, alarms, reminders | yes | no — NPCs keep their routines | no | no | no |
| smartwatch readings | its wearer | its wearer (a Cast can wear one) | — | — | — |

### The examples it ships

| consumer | the story it tells | deciding lens |
|---|---|---|
| canvas shoes, leather boots, wool socks in sizes | stock that fits most and fails some | 2 |
| Tolla's hold boots cut to her foot | a person whose boots were made for her | 3a |
| the testbed's cobbler (Ottilie, moved from Terminus) | the maker who makes a shoe fit one foot | 2 (the Elves and the Shoemaker) |
| the testbed's farrier and a shod mare | a thrown shoe on the setts, led lame to the forge | 1, 5 |
| glass somebody drops at Dave's Bar | the careless host | 4 |
| the lounge authors no hazards | the backstop stays safe | 3a |
| dragonborn scaled soles; the cat's pads | peoples and animals born shod | 1 |
| an hourglass, a bell alarm clock, a mechanical stopwatch (test world) | every instrument answers the same command | 5 |
| the wristwatch and smartwatch (test world) | the worn timepiece; the body's mirror | 5, 4 |

### The screen

None new — the terminal and the shipped cards. (The smartwatch's readout is text.)

## Surface decisions

1. **No cobbler in the launch world** (owner) — the cobbler is the testbed's (Ottilie Marrow, moved from Terminus);
   bespoke is `order` at a menu, a made item taking a day and handed over on your next visit.
2. **Sizes are words a shop and a buyer use**: S/M/L for garments, 1–5 for shoes; `buy` takes `--size`; the shelf
   line lists the run. Bespoke has no size — it is cut to you.
3. **Fit words grow from `wear` to `look`** and to shoes (*pinch*, *loose on you*, *snug*).
4. **`timer` with nothing to time** counts in your head — a reckoned span, closer with the awareness Discipline,
   never exact (lens 5: the same command at the lowest rung).
5. **Smartwatch readings are numbers**, the equanimity number included (owner); `calm` is the channel's name.
6. **Shoes off at the door is a house rule**, not a culture read (the culture build's no-degree gate), and like every
   norm it never refuses.
7. **Hazards are authored** (lens 2): a place opts in; the default is none. The launch world authors none
   (owner, 2026-12-27).
8. **Horseshoes are in** (owner): a hoof is a natural sole that wears on hard ground; a horseshoe is an iron sole
   between; it can be thrown (lame) and slips on wet stone without studs; the farrier shoes a horse (`order shoeing`)
   or anyone forges and fits one by hand.
9. **Hooved people are shod too** (owner, 2026-12-25: *"some player species will also need horseshoes which is fun and
   interesting"*): a centaur or a satyr cannot wear a shoe made for a foot; a farrier shoes them (`order shoeing for
   me`) and a cloven hoof takes a two-piece shoe; their hooves wear, throw a shoe and go lame like a horse's.

## Lens pass

See [wearables-slate § Lens pass](../slates/engine/wearables-slate.md) (ruled 2026-12-25). Two corrections from the
requirements survey: governance's *no shoes, no service* is a **norm, never a refusal** (house rules never refuse);
and the cultural side of shoes off is a **place's** rule at alpha, since no kernel code reads a person's culture.

## The drive

### Blocking drive

| # | step | pace | assert |
|---|---|---|---|
| 1 | Two fresh players enroll; `look` at each other — different heights shown; `measure figure` with a measure book names each one's sizes | instant | player |
| 2 | A Cast row's stated height (Tolla) reads as stated; two copies of one Extra differ | instant | staged |
| 3 | At the testbed's cobbler: `look` (lit, by day and by night) — the shop, Ottilie, the shelf listing sizes; `menu` | instant | player |
| 4 | `buy canvas-shoes --size <yours>`; bare `buy canvas-shoes` — your nearest size, named; an absent and an unknown size — the refusals; `buy canvas-shoes 2` — still two pairs | instant | player |
| 4a | A halfling buys from the halfling run; a troll is told *Nothing here is cut for a troll.*; `look` a halfling's shoes as a human — *They are a halfling's size 3.* | instant | staged |
| 4b | A fresh halfling and a fresh troll walk in the shoes they were issued — no blister, no trip a human would not take; each takes them off and puts them back on | short | player |
| 5 | `look` the shoes — size and fit line; `wear` — no fit words; a size too small — *They pinch.* | instant | player |
| 6 | Wear wool socks under boots a size too big — *snug* | instant | player |
| 7 | Walk a set distance in tight shoes — the blister line; `look me` | short | player |
| 8 | `order boots`, pay; a game day passes; return — Ottilie hands them over; `wear` — a good fit | short | player |
| 9 | Make shoes yourself: `measure figure`, `cut` leather `--for` you, `sew --pattern shoes` — they fit you, not another | instant | player |
| 10 | Stage the testbed's yard wet and dark, and loose boots; run across — the trip, the line, what you held flies, prone; the room's line | instant | staged |
| 11 | The same crossing at a walk, in fitting boots, by day — no trip | instant | staged |
| 12 | Somebody drops a bottle; `look floor` — the pieces are readable before they bite | instant | player |
| 13 | A second player drops a bottle and it breaks; the first walks over it barefoot — the cut; the record of harm names the second (negligence) | instant | player |
| 14 | Barefoot on ice — the cold; on mire — filthy feet; on dry boards — no penalty, quieter `sneak` | instant | staged |
| 15 | Stage calluses; walk gravel barefoot — no raw sole | instant | staged |
| 16 | A dragonborn walks gravel barefoot — its soles take it | instant | staged |
| 17 | The lounge: run it at night, drunk, in loose boots — no trip (no authored hazard) | short | staged |
| 17a | A shod mare thrown a shoe on the testbed's cobbles — lame; `order shoeing for mare` at the farrier — sound again; on wet setts without studs she slips | short | staged |
| 17b | By hand: `forge horseshoe`, `fit horseshoe to mare` | instant | staged |
| 17c | A centaur and a satyr: a shoe for a foot refuses; `order shoeing for me` — shod (the satyr in two-piece shoes); a thrown shoe lames them | instant | staged |
| 18 | A house rule *shoes off*: enter shod and unshod — the trope's beats; nothing refuses | instant | staged |
| 19 | `timer 4m tea` — fires after 4 real minutes; `timer` lists; `timer cancel`; with no device — *You start counting.* | short | player |
| 20 | `stopwatch start/lap/stop` | short | player |
| 21 | `alarm` set; sleep; the phone aloud wakes you and a sleeper beside you; `settings set phone.alerts vibrate` — only you; a smartwatch's tap — only you | short | staged |
| 22 | `calendar add … --remind 1m` — the reminder; `calendar snooze` — again | short | player |
| 23 | Test world: wear a wristwatch (left wrist), `look`, `wind`, `adjust`; warm it and wait a game day — it has drifted; unwound — stopped | short | staged |
| 24 | Smartwatch: `measure body`, `measure pulse` after a run; `analyze pulse` someone; `measure calm <other>` refused | instant | staged |
| 25 | **Restart.** Born sizes unchanged; worn shoes still on and still the size; calluses kept; timers and alarms still set; a watch still drifted where it was; a dropped hazard still on the floor | short | player |

### Soak drive

| # | step | pace |
|---|---|---|
| S1 | A month barefoot builds calluses; a month shod lets them fade | span |
| S2 | A season of weather on the testbed's yard: its authored hazards come and go, wet and frost by the forecast | span |
| S5 | A month of road work wears a horse's shoes and an unshod hoof | span |
| S3 | A watch worn a month drifts by its mechanism and temperature, within the plan's arithmetic | span |
| S4 | Shoes walked to the sole wear through; resoled at the cobbler | span |

## Acceptance criteria

- Two players of one species stand at different heights, and their shoes take different sizes.
- Every new character, whatever their people, starts in clothes that fit; so do the bar's staff.
- A shop lists its sizes; a player can buy their own size, and a wrong size pinches or hangs loose, said in words.
- A player can have a shoe made to their foot, by the cobbler or by their own hand, and it fits nobody else as well.
- A horse throws a shoe and goes lame; the farrier shoes her and she is sound; shod iron slips on wet stone.
- A centaur or a satyr is shod by the farrier, not the cobbler, and goes lame when a shoe is thrown.
- Tight shoes blister after walking; socks take up a loose shoe.
- Running in loose boots over a wet cobble at night can trip you, and you could have read the cobble first; walking
  carefully in good boots by day does not.
- Broken glass left by one player cuts another's bare foot, and the record of harm names the one who left it.
- Bare feet feel ice, collect filth and grip dry boards; calluses and a dragonborn's soles take gravel.
- The lounge never trips anyone on its own; a place trips you only over hazards it authored or someone left.
- Every player has a timer, a stopwatch, an alarm and reminders with snooze; an alarm on speaker wakes the room, a
  smartwatch's tap wakes only its wearer.
- In the test world a wristwatch can be worn, read, wound and set, and drifts; a smartwatch shows its wearer their
  pulse and calm, and shows nobody else.
- All of it survives a restart.

## Cross-references

- [wearables-slate](../slates/engine/wearables-slate.md) — seeding slate, lens pass, reuse ledger
- textiles.md, embodiment.md § *Fit*, ground.md, hazard.md, harm.md, cleanliness.md, sanitation.md (house rules),
  exertion.md, sleep.md, time.md, calendar.md, aether-devices-slate, instrumentation.md, mind.md, measurement.md
- lineage-slate § *The demo*; horology-slate; culture.md
