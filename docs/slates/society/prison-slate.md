# Prison slate — a place you cannot leave, the ladder of prisons, and the two systems

> **Status: UNBUILT** — the parcel/access exclusion machinery it inverts ships, and mortality's
> `Incorporeal` lever is reserved for it; nothing of confinement exists. Code-verified 2026-09-19:
> no `prison` / `gaol` / `PrisonMixin` / custody book anywhere under `packages/server/src/mud`, any
> pack's `src/` or `schema/` (every `custody` hit is chattel custody); no courts / venire primitive;
> the Saxonberg parcel is still *RESERVED — not built*.
> ⚠⚠ **Rewritten 2026-11-07 with the owner**, out of the moderation conversation
> ([moderation-slate](./moderation-slate.md) § 16). The previous *"three enforcement tiers"* table
> and its guardrail — *real-conduct moderation never gets a diegetic costume* — are **reversed**:
> prison is a **remedy chosen by investment**, not a penalty attached to a kind of crime.
> **Left:** `PrisonMixin` (the boundary + the custody book) · the custody pass · the custody limit as
> a parcel parameter · the sentence clock and its credit sources · the re-entry ladder's custody pin ·
> the Compact facility on its reserved site · the state-pen prototype as content · the prison
> archetype · the ladder's rungs as rows · the two conversions · rehabilitation (its own
> conversation) · phone monitoring (→ [privacy-slate](../platform/privacy-slate.md)) · § 12's open list
> **Scheduled (2026-11-29):** the launch prison (§ 6a) is on the go-live build list after Court — it replaces the
> character ban (moderation-slate § 8, *a stand-in*) for invested characters; rehabilitation stays its own conversation.
> **Size:** a build
> ⭐ **2026-12-12:** § 0 is the slate's organizing idea — a ban that keeps the customer, a sentence as a reach, the
> reach ladder, Just Visiting, one custody for holds and sentences, the ration issue.

**Captured 2026-08-01** out of the Saxonberg city design session; **rewritten 2026-11-07**. Related:
[moderation-slate](./moderation-slate.md) (the sentencing side — who may sentence, the investment
criterion, the franchise), [law-and-order-slate](./law-and-order-slate.md) § 7 (remedies: banishment
as the primary remedy, the sentence menu, penal geography, the inmate polity) and § 8 (escapes,
the symmetric trap), [courts-slate](./courts-slate.md), [civics.md](../../subsystems/civics.md),
[access.md](../../subsystems/access.md) / [parcel.md](../../subsystems/parcel.md) (the exclusion
machinery confinement inverts), [residence.md](../../subsystems/residence.md) (cells on the spine),
[settlement-model.md](../../settlement-model.md) § 1 (the needs), [unfree-labour-slate](./unfree-labour-slate.md).

⭐ **The doctrine this slate supplies to the rubric:** a rule with no stated damage is an advisory
rule ([lens #33 · Rules](../../lenses/33-rules.md)). It sits on two axes — **who may amend** versus
**who enforces** (`wall · camera · witness · norm`).

## 0. ⭐⭐⭐ What a prison is for — a ban that keeps the customer (2026-12-12) **[DECIDED — the owner: *"yeah this is all right"*]**

The owner: *"The whole point is to essentially ban people while keeping them in the game. Why lose a customer if we
don't have to. So we want two things: we want them to not be able to continue their malign behavior, yet still have some
basic game experience … it's more a promise that, like, we even care about simulating criminals. It's about
rehabilitation eventually, and maybe if you give them an interesting enough prison experience they'll think twice about
positioning themselves as an antagonist and play along so they can stay. Just banning someone, they're usually gone
forever."* And two limits: *"I don't wanna spend all my time making prisons, that's just not the kind of game I'm looking
to make"*, and *"we can't make the prisons so interesting that people commit crimes to experience the content."*

### 0a. Harm travels through channels, so a sentence is a REACH

Malign behavior reaches people through something — speech to those nearby, the aether (DMs, chat, forums), acts on
others (fights, theft, griefing), authorship. A prison is not walls: it **cuts the channels to everyone outside while the
game keeps running inside.** It is the harm principle of moderation by reach
([forums-full-slate](../platform/forums-full-slate.md) § 5) applied to a person rather than a surface.

### 0b. The reach ladder — rehabilitation is climbing it

| rung | who you can reach | what game you have |
|---|---|---|
| **solitary** | staff only | yourself — the clock, your body, time |
| **the cell block** | other prisoners, staff | a small society — talk, cards, a pecking order |
| **the colony** (an island, a work camp) | a whole community of prisoners | **the full simulation** — farm, cook, build, trade, govern yourselves |
| **the halfway house** | the public, under conditions | nearly the real game — a job, a room, a curfew, a watched or absent aether |
| **free** | everyone | everything |

You climb by behavior and drop by repeating the harm: someone who harasses fellow prisoners in the block drops to
solitary, where their reach is nobody. Harm stays among the people sharing the penalty, and even they are protected by
the rung below. (§ 8's ladder of rungs — the same ingredients at every rung — is this ladder's machinery.)

### 0c. The simulation is the prison's content — we author constraints, never content

A prison is *a settlement whose residents cannot import* (§ 7). The colony is one locality using the trades that already
ship; everything built for the free world becomes prison content for free. **We never author prison content, only prison
constraints** — which keeps the owner's time free, and is what *we even simulate criminals* means: they still live in the
same honest world, a walled-off part of it.

### 0d. Not so interesting that people want in — four rules

1. **Nothing exists only inside** — no exclusive items, recipes, places or achievements; everything inside exists outside,
   minus the freedom.
2. **Nothing comes out that you could not earn outside** — prison work earns sentence credit, never standing (§ 5); what
   is made inside stays inside or sells to the commissary.
3. **It always costs** — your reach, your aether, the lounge, your home, your job, your time; the sentence follows the
   identity, and escaping adds time (§ 4a).
4. **Only invested characters go to prison** (§ 1) — a throwaway account is simply banned; there is no customer to keep.

### 0e. Just Visiting — curiosity never needs a crime

The owner: *"maybe we can have a 'Just Visiting' experience so people can tour the prisons but don't feel the need to get
themselves jailed."*

- **Tours** — walk the guard walk, look into the block, see the colony from above: an Alcatraz tour, content with no
  sentence.
- **The visiting room** (§ 7) — friends visit in person; it is also the prisoner's tie to the outside.
- **Staff jobs** — officer, cook, medic, the warden (§ 7a): players can work inside, the deepest way in, and it pays.

### 0f. What gets built when

- **Alpha: the cell block** — one rung, a warren of cells (§ 6a). A promise, not yet an experience.
- **Later:** solitary (one cell, narrowed reach — cheap); the halfway house (the residence system plus conditions).
- **Much later:** the colony, when the free world's trades make it rich for nothing.

### 0g. One custody for holds and sentences (2026-12-12) **[DECIDED — the owner: *"I think we want both, and I'm not sure they need to be different things"*]**

The same cells, the same boundary, the same rules inside; **the custody book records the basis**:

| | **held** — pending a case | **sentenced** — after the court |
|---|---|---|
| who confines | a Constabulary seat, as one form of a hold beside mute and eject | the court |
| what it requires | **a case filed at once** — a hold is already a case the court must decide ([court.md](../../subsystems/court.md)) | the ruling |
| how long | until the court decides, **capped by law** | the term |
| what ends it | lifted (you walk out), lapsed, or turned into a sentence | time served |
| credit | **held time counts toward the sentence** | — |

A prisoner never moves when the basis changes. ⚠ This **revises** *"a hold never confines a body"*
([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8e): a hold **may** confine, only with a case open and under a
cap — the court sees every confinement, a slow court cannot turn a hold into a sentence by delay, and waiting never costs
the prisoner. The watch-house still has no cell; the cells are the facility's.

### 0h. Feeding the prisoners — the ration issue (2026-12-12) **[DECIDED — the owner]**

The owner: *"I forgot that we have to keep these people alive, so there's economic inputs needed … I guess the prison can
just clone whatever meals it needs for the time being."*

1. **Real food on the schedule**, cloned like any authored stock (a shelf that restocks, a cast member's clothes), with
   real nutrition — metabolism keeps prisoners alive honestly; logged-out time is the night floor's
   ([sleep.md](../../subsystems/sleep.md)). Water from the facility's tap.
2. **Optionally**, the facility posts its need as an ordinary supply contract on the shipped job board
   ([contract.md](../../subsystems/contract.md)); a player business that wants to feed the prison takes it and the
   cloning stops. The facility being a customer — not a platform rule.
3. ⛔ **Rejected: the Compact paying for each cloned meal.** The owner: *"the precedent being that as a content developer
   when you need assets at runtime you can clone them but only if you pay for them … I have a hard time picturing that
   actually working, and if no one else does it why should we have to?"* Runtime cloning is ordinary authoring; the
   engine conserves **money**, through its one posting door — goods an author places are content, not a mint.

### 0i. ⭐⭐ The alpha: getting jailed, and the cell block (2026-12-12) **[DECIDED — the owner]**

The owner: *"First, the experience of getting jailed. It has to immediately stop whatever harm was being committed,
that's non negotiable"* — and *"we want intake to actually be an experience the player goes through, not just poof I'm
in a jail cell … we want to present them an experience and not just cut them off with nothing to offer."* Scope: *"all
these other little things like a day room … not needed in any way right now. Remember the goal is to stop the harm and
keep the player."*

**1. The act — the harm stops in the same instant.** One act by a Constabulary seat (`mod` grows a jail subcommand; the
requirements name it), which opens the case as every confining hold must (§ 0g). In that one act, before anything else:
- the **custody record** is written — the authority exists first;
- **expression is muted** — the shipped `mod mute`;
- the **phone and any carried tuner are confiscated** to the facility's property room — for nearly everyone that is the
  aether gone;
- the body is **`teleport()`ed** to intake — `MobileMixin`'s own exit-less move, narrated at both ends (the room sees them
  taken; intake sees them arrive). ⛔ **Never `ContainmentApi.move`**, and not the mana spell: the owner, *"Agents are
  mobile and mobile things don't move with move(), they use exits and they have a teleport() method"* (#301). § 6a's
  custody summons — a priced spell — is not needed.

**2. The aether — a field in the custody spaces, not a switch on a person.** The aether is a medium: it is cut by taking
the device or by a **dead zone in a place**, which affects everyone in it. ⛔ *"You can't just cut the aether off a
body — why does it work for me when I'm standing right next to them?"* So **intake and the cell block are an aether dead
zone** — covering an implant or a born-attuned body, which cannot be confiscated — and the **public spaces sit outside
it** (the gate; later the visiting room and the tour's gallery), so visitors keep theirs. The teleport is instant, so
there is no gap between the act and the field.

**3. Intake — an experience, a few beats, each waiting for the player:**
1. **Arrival** — they are standing in a bare booking room, a painted line on the floor.
2. **Booking** — the record read plainly: the rule, the moderator's reason, held or sentenced and for how long, how to
   contest it (`court`). Facts, no speech — being taken across the game is loud enough.
3. **Property** — what they carried, listed, with a receipt; kept in the property room, still theirs, returned at
   release. ⭐ **A uniform is issued**, and their own clothes go to the property room with the rest (§ 0m item 8). Bank accounts are untouched (money is the ledger's, not the body's).
4. **The walk** — they follow the painted line **themselves, through real doors** (`traverse`), to their cell; doors
   open ahead and lock behind, and custody's boundary keeps them in. No NPC.

**Later**, when prisons get good, intake grows staff, a search, a uniform and real time — *"the best way to tell the
criminal 'this isn't your normal chat server'"* — same beats, more of each.

**4. Logging out or dropping partway.** The act is instant, so only intake can be interrupted. A **dropped** connection
leaves the body where it stood, inside the field, and intake resumes on return. A **logged-out** player **wakes in their
cell** — the owner: *"no reason to replay intake … they knew what they were doing."* (The re-entry ladder's custody rule,
§ 7d.)

**5. What they are offered** — the experience itself, not a cut-off: a place, a horizon (§ 0k), a court to argue in, and
a gate at the end. ⚠ **No talking between prisoners at alpha** (the owner: *"we can't let people talk to each other yet,
too risky. When we figure out how to do it safely then we'll do that"*): every cell is **solitary** — the door shut and
locked — and the ladder's cell-block rung waits for a safe way. **Speech is not muted inside**, it has no audience: the
act's mute lifts once they are alone (the floor of § 7c kept). ⚠ For the plan: `shout` must not carry out of a cell.

**6. The cell block — the dorm's dark twin, on shipped machinery** ([holding.md](../../subsystems/holding.md)): a
`CirculationWarren` with a **linear** plan — tiers, cells along each — each **cell a one-room holding**, minted when
custody assigns one and reaped when empty, so the block is never full. **Assigned by the custody book**, not a lease;
**the door's key is custody's**, never the prisoner's. A bunk (the surface you wake on) and a basin. At alpha the door is
**locked** (solitary — § 5 of this list); later, open onto the tier is the cell-block rung, and **solitary is the door
locked** — the reach narrowed to one room, nothing more to build.

**What is in the cell** (*lean* — every object with a job): a **bunk** (where you wake); a **steel toilet and basin** —
the basin the drinking water, the toilet **real**, since every body produces waste before the alpha
([sanitation-and-pollution-slate](../trades/sanitation-and-pollution-slate.md) § 1a), draining to the prison's
sewer; a **slot in the door** where the ration comes; a **high narrow window** (day and night through it — time felt); a
**shelf with paper and a pencil** (`write` — a statement for the court, a journal). What you can do: contest your case,
read your record, eat, drink, rest, write, look out, and wait. The facility
stands on **the Fenced Lot** — confirmed (the owner: *"fenced lot is fine"*) — ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8l). Meals per § 0h.

### 0k. ⭐⭐⭐ The sentence — indeterminate: a minimum, then parole (2026-12-12) **[DECIDED — the owner: *"yes indeterminate"*]**

The owner had assumed *"every sentence was basically a life sentence with some chance for parole, so the idle thing
doesn't matter."* Three models were weighed — **fixed terms** (§ 5 as written: release when connected hours run out —
legible, but it ties release to being logged in, and idle now pauses and ends in a logout, so prisoners would script
keep-alives), **life with parole** (time alone never frees you — but hopeless, no horizon), and **indeterminate**, chosen:

- **A minimum, counted in real days** — whether you are logged in or not, as time passes in a real prison. Nobody needs to
  stay connected; the idle question is gone.
- **Then parole — a decision, on behavior**, a case before the court ([court.md](../../subsystems/court.md)). Behavior
  needs presence, so you cannot log off and wait it out either.
- ⭐ **Parole is the reach ladder** (§ 0b): each step up — block, colony, halfway house, free — is a parole decision; **the
  halfway house is parole** (out with conditions, back for breaking them). The ladder was already an indeterminate
  sentence; this names it.
- **At alpha**, with only the cell, parole is release to the gate, decided by the court — in the alpha, the owner (the one
  juror). What *behavior* means alone in a cell is thin — the record, what they write for the court, how they conducted
  the case — and that is fine for a promise. **Rehabilitation**, when it comes, is the evidence parole weighs (§ 5: teach a
  Discipline, never grade a disposition).
- **A hold is not a sentence** — a confining hold keeps its own cap (§ 0g), and held time counts toward the minimum.

⚠ **This supersedes § 5's release by time served** (hours connected) and the *idle counts* ruling with it; § 5's credit
sources (voluntary work, rehabilitation) become **evidence for parole**, never a countdown.

### 0l. The hold caps — a week in a cell, a month for any other hold (2026-12-12) **[DECIDED — the owner: *"A, write it up"*]**

The owner, on the docket: *"I need at least a week to respond to a docket … these are internet edgelords and snarkers and
we're just removing them from a video game"* and *"if we have to make a limit I'd say a month"* — then, reconsidering:
*"30 days is a long time to wait if you're like a real player who's invested in the game and thinks you were wrongly
jailed … if it's real members engaged with the Compact, that changes the math a lot for me. I would very much hope I
could resolve these cases within a week."* (A 48-hour cap, after *County of Riverside v. McLaughlin*, was proposed and
declined.)

⭐ **The distinction is already in the design: only invested characters go to prison** (§ 0d rule 4) — a throwaway account
is banned. So a stranger never waits in a cell; **everyone in a cell is the invested member** the owner is worried about.
Two numbers follow:

1. **Any other hold runs up to 30 days** — `moderation.holdBackstop` rises from **14 to 30 days**
   ([moderation.md](../../subsystems/moderation.md) § The record): the ban or mute awaiting its case, on a docket that needs
   time. A moderator may set less.
2. ⭐ **Confinement on a hold is capped at 7 days — a speedy-trial rule.** If the court has not heard a confined member's
   case within the week, **they are released and the case is closed** — told plainly: *"The court did not hear your case
   within seven days. You're released, and the case is closed."* They walk out the gate with no restriction carried out of
   the cell (the arrest's mute was only ever the instant's, § 0i). If they cause harm again, a moderator acts again,
   fresh. The cost of a slow docket falls on the court, never the member. (Rejected the same day: releasing them still
   muted — *"you get out of jail but can't talk? how is any of that explained?"* — and bail, release pending a case that
   outlives its hold, which needs the court changed.)
3. **Confined cases go first on the docket** — a right to a speedy hearing; the people in cells are heard first, so the
   week is usually met.
4. **A ruling in time** continues as the indeterminate sentence (§ 0k) or ends; the days held count toward the minimum
   ([court.md](../../subsystems/court.md): a length counts from when the act was recorded).

### 0m. ⭐⭐ The prison's legal situation — who runs it, who answers to whom (2026-12-12) **[DECIDED — the owner: *"commissioner of corrections works"*]**

The owner: *"Is that executive or judicial? Is it a business? I don't really know how prisons/jails work. Actually which is
it, a prison or a jail? … The Compact may run multiple prisons later, right, for different kinds of experiences. So
they'd all have their own internal org chart, but there's still an office in the executive that sits above that and
commissions all the prisons in the first place."*

1. **A prison, with a holding function.** In the US a **jail** is local (a county sheriff's — pretrial detention and short
   sentences) and a **prison** is state or federal (a department of corrections — long sentences after conviction). Ours
   holds both (holds up to a week, indeterminate sentences — §§ 0k, 0l) and only the Compact imprisons, so it is legally a
   **prison** — the federal model of a correctional institution that also holds people awaiting trial. A town's lockup
   (§ 3) is the jail-shaped thing. As a system, anything can still be a prison (§ 4 — *a cardboard box*); this is the law's
   distinction, not the mixin's.
2. **The court sentences; the executive carries it out** — the real separation. **The court** decides whether and how long,
   and parole (§ 0k) — a judgment about a person (⚠ real parole boards are usually executive; ours sits with the court on
   purpose). **The executive** decides where and how.
3. ⭐ **The Department of Corrections, headed by the Commissioner of Corrections** — a Compact executive organization (as
   the Constabulary is one), the analog of the Federal Bureau of Prisons or a state department of corrections:
   - it **designates prisons** — the prison slate's *only the Compact designates a prison* (§ 6) names who: the
     Commissioner;
   - it **commissions** them, and appoints their wardens;
   - it **designates which prison a sentenced member goes to** — real *designation*, by need and security level, the judge
     only recommending — which matters once there are prisons for different kinds of experience;
   - **the Commissioner is a Compact office**, written into the Offices Act like every seat; vacant, its duties fall to the
     PM, as every Compact seat's do.
4. **Each prison is its own organization** with its own chart — a **warden** at the top, later officers, a cook, a medic
   (§ 7a: NPCs first, then players). By the handle pattern each prison is found through its place, never known to the
   Department's code. ⭐ **At alpha the warden stays vacant** (the owner: *"the warden can be an NPC if we need one at
   all"*) — intake, rations and the doors are automated; an NPC warden is ordinary employment when the prison grows staff.
5. **A public organization, not a business** — positions, a line in the Compact's budget, no trading. It can still be a
   **customer** (the meals contract, § 0h). Private prisons are a separate thing the law allows, under strict time limits
   (the Moderation Act).
6. **What it produces** — prison industries and work crews later (§ 5's voluntary work: demand-led, never undercutting
   wages, never worldcrafting, earning parole evidence and never standing); **nothing at alpha** (solitary cells).
7. **Prison money** — later, the real shape: a **trust account** fed by prison wages and family deposits, spent at the
   **commissary**. At alpha a prisoner's bank account is untouched with nothing inside to spend on. **Gate money** at
   release: the lean is one TPA fare home, paid by the Compact (§ 6a).
8. ⭐ **Uniforms, issued and exchanged** (the owner: *"yes uniforms, issued and exchanged"*) — sentences are indeterminate now, so a member held for weeks in their own
   clothes with no laundry ends up filthy. Real prisons issue uniforms and run a laundry exchange: **a uniform issued at
   intake** (their own clothes to the property room) and **a soiled set exchanged for a clean one** through the door slot
   on a schedule — cloned, like the rations. This **replaces** § 0i's *they keep what they wear*.

**The inputs at alpha:**

| input | source |
|---|---|
| food | rations, cloned, through the door slot (§ 0h) |
| water | the city main, from the Tidewater intake ([sanitation-and-pollution-slate](../trades/sanitation-and-pollution-slate.md) § 1c) |
| waste | the cell's toilet, to the city's sewer |
| clothing | uniforms, cloned and exchanged (item 8) |
| bedding, paper, pencils | cloned stock, like any shelf |
| light | the city's power (Saxonberg's feeder — [energy.md](../../subsystems/energy.md)) |
| movement | `teleport()` in (§ 0i), walking out — no mana |

Loaded on demand: the gate, intake, and the cell block (a warren, a cell minted per prisoner).

### 0n. When the court lifts a hold — release (2026-12-12) **[DECIDED for alpha — the owner: *"for alpha this is all fine"*]**

The owner's case: *"I just meant I deny the hold … they have to get out of prison they're currently held in."* Lifting
ships — **`court decide <#> lift`** ends the hold at once ([court.md](../../subsystems/court.md) § The states). For a person
in a cell:

1. **The custody record closes — *lifted by the court*.** Nothing is erased; the public log shows it was lifted.
2. **The uniform comes off; their clothes and property come back** (the phone included), at once.
3. **They are returned where they were taken**, by `teleport()` — the court found they should not have been held, so the
   Saxonberg gate (somewhere they may have no way home from) would add insult. If that spot is gone or unsafe (a ship that
   sailed, a sealed room), the re-entry ladder outside custody decides; offline, they wake free at next login the same way.
4. **Told plainly** — *"The court lifted the hold. You're free."* — and the moderator told.
5. **The moderator's reversal rate counts it** — the accountability that ships, published per seat
   ([moderation.md](../../subsystems/moderation.md)).
6. **No compensation** — a hold reviewed and lifted within the week is due process working, not a wrong.

**The seven-day lapse** (§ 0l) takes the same path, with its own line: *"The court did not hear your case within seven
days. You're released, and the case is closed."*

⭐ **Later — a real release.** The owner: *"I'd prefer to give them a real 'getting released' experience."* The alpha
teleports them home; the fuller prison gives release beats as intake has (§ 0i): the property window, their own clothes,
the walk to the gate, the door opening onto Saxonberg — the mirror of the walk in.

### 0o. ⭐⭐ Custody care for a prisoner's dependents (2026-12-12) **[DECIDED — the owner: *"yeah write it up"*]**

⭐ **The principle: custody takes away a prisoner's means to arrange care** — their phone, their aether, their freedom to
walk home — **so custody owes them a way to arrange it.** The state does not keep the animals; it gives back the one
capability it took. Dependents run on the one clock ([pace-slate](../engine/pace-slate.md) § 5b), so a member held for
days comes back to pets and plants that lived through it.

1. **The one phone call** — a beat of intake, after property (§ 0i): *"You may make one call."* **One message to one
   contact**, through the facility, from outside the dead zone — to feed the dog, tell an employer, tell anyone.
   Whether it is monitored is deferred to the [privacy-slate](../platform/privacy-slate.md), with the shared phone (§ 7c).
2. **A care grant** — the custody record lists the prisoner's **dependents**, derived from what they hold title to that is
   alive (pets, a herd, plants — [chattel.md](../../subsystems/chattel.md)). The prisoner may **grant a named person care
   of them** for the custody's length: access to where they are (the home's door, the byre) and the right to feed, water
   and handle them — nothing else. The friend accepts or declines. It is the prisoner's own consent, so none of an
   inspection's privacy questions arise ([moderation.md](../../subsystems/moderation.md) § Homes). It ends at release.
3. **If nobody can or will — the shelter** (animal control and the shelter are
   [sanitation-slate](../trades/sanitation-slate.md)'s): a prisoner's animals are **boarded**, and **the boarding fee is
   charged to the prisoner's own account**, as real impound and boarding fees are — the state cares, the owner pays. Plants
   do not board; an untended plant lives through it honestly.
4. **If it still goes wrong** — a pet nobody fed — it is the honest consequence, as any absence.
5. **At release** the care grant ends and the friend is told (*"Mara is free; her dog is hers again"*). **A lifted hold
   refunds the boarding fee** from the Compact — the person should not have been held.

**Alpha:** the alpha world sells no pets and has no shelter, so **the one phone call** is the piece that matters at launch
— and is worth having anyway: the prisoner's one contact with the outside. Care grants and the shelter arrive when
dependents exist in the world.

### 0p. ⭐⭐ The prisoners' market — a power of attorney and the prisoners' board (2026-12-12) **[DECIDED in shape — the owner: *"yes record it"*]**

The owner: *"There being a market now for taking care of shit for prisoners — if you can make a few zorkmids taking care of
someone's pet, even if it's just releasing it to the wild, that's still a market. I dunno how you give someone access to
your shit from a jail cell, but we'd figure it out."* A prisoner's absence is a **demand**, and the pieces mostly ship.

1. **Access from a cell — a power of attorney**, as real prisoners sign one: **a scoped, time-limited grant** — *this
   person may do these things, to these things of mine, until my release* (feed and water my dog; enter my room to water the
   plants; sell the milk before it spoils; release the goat to the wild; pay my rent from my account, up to 20z). It is
   **the pen, delegated** — a temporary, narrow pen over a named slice of what is yours, the shape the access system is
   built around ([access.md](../../subsystems/access.md)). § 0o's care grant is its simplest case. **Title never moves**: the
   grantee acts *for* you, and every act under the grant is on the record — selling the dog under a *feed it* grant is
   theft, and the record shows it.
2. **Finding someone — the prisoners' board.** A prisoner cannot walk to a job board, so **the facility posts for them**: a
   board **at the prison gate, on the public side outside the dead zone**, listing what prisoners need done — visitors see
   it, so Just Visiting (§ 0e) is also a place to pick up work.
3. **Each posting is an ordinary gig contract** ([contract.md](../../subsystems/contract.md)) — clauses over checkable
   conditions, **paid from the prisoner's own account into escrow**, released when the work is done (*feed Mara's dog daily
   for five days, 3z a day*). **Proof is the world's record** — a feeding event, a ledger line — so nobody pays for work that
   did not happen.
4. **Free or paid, both honest** — the friend from the one phone call (§ 0o) does it for nothing; a pet sitter can make a
   living off the prison. Insurance's **absence mutual** — members tending one another's farms
   ([insurance-slate](./insurance-slate.md) § *Absence insurance*) — is a third way; whether custody is a covered absence is
   **each mutual's own rule** (suggested default: excluded unless the hold is lifted — insurance should not underwrite the
   crime).
5. **Bail** — none at the Compact's prison: it contradicts *money buys comfort, never time* (§ 5), and its real purpose
   (making sure you appear) does not exist here (the court decides on the record; the speedy-trial week keeps pretrial
   confinement short). A **town's lockup** may have cash bail if its law says so, with **the bail bondsman** a real business
   there and bail reform that town's own fight.

**Alpha:** no pets in the alpha world, so this arrives with dependents; nothing more needs designing before then.

### 0j. Still open

- the jail subcommand's name and flags (requirements);

## 1. ⭐⭐⭐ Prison is a remedy, not a penalty for a crime type **[DECIDED — the owner]**

*"I don't think prison has anything to do with the crime. It has to do with our ability to
rehabilitate and whether the investment is worth it for the character we're talking about. Not all
prisoners are treated equal here."* Who may sentence, on what criterion (the player's **investment**
in the character — never standing, wealth or office), and what prison does to the franchise
(untouched by default; only the Compact may attach disenfranchisement to a sentence) are the
[moderation-slate](./moderation-slate.md)'s § 16. This slate is the place itself.

⚠ This does not contradict law-and-order § 7's *"we don't really like putting people in prison"* —
that was crime **inside the fiction**, where banishment stays the primary remedy. The two meet in
§ 3's ladder: a locality banishes; only the Compact imprisons.

## 2. ⭐⭐⭐ Two facilities **[DECIDED]**

| | **locality gaol** | **the Compact facility** |
|---|---|---|
| for | crime inside the fiction, under a town's law | conduct-code offenses and crimes against the Compact itself |
| why you're there | the short end of the sentence menu (§ 3) | rehabilitation, chosen by investment |
| inside | that town's law; ⭐ good **NPC** content (prison breaks, visits, a gaoler's job) | the prototype of § 7, with rehabilitation plugged in later |
| where | wherever a town builds one | ⭐ **the reserved federal-facility site in the City of Saxonberg** — the seat of government |

- **Q1 (old) answered:** the conduct code is the Compact's law, so a conduct offense *is* an
  offense against the Compact, and its sentences go to the Compact's facility.
- **The costume worry dissolves:** nobody pretends a slur was a fictional crime. The facility is
  honestly the Compact's correctional institution, in the city where government lives — meta and
  in-world at once, like the Compact itself. (Lens 3a.)

## 3. ⭐⭐ The confinement ladder — who may hold a player, and for how long **[DECIDED]**

*"Prisons are essentially bans, whether they're in town or being stuck in a pocket dimension
somewhere, which is why I'm hesitant to let private committees that don't answer directly to the
Compact impose that on players. … Short term it'd be okay — that's no different than trapping
someone in a bear trap until they escape. … For more durative punishment banishment is more
appropriate, or escalate it to the Compact."*

| who confines | how | how long | escapable |
|---|---|---|---|
| **anyone** | a bear trap, a rope, `restrain` | until they get free; ⚠ lapses when the trapped logs off (law-and-order § 8's symmetric trap) | yes — that is the point |
| **a locality's seat** | the lockup | **within the custody limit**; that seat's custody survives logout | yes, as content |
| **the Compact** | a prison (§ 6's designation) | a term, served by presence (§ 5) | per the rung |

- A locality wanting longer **banishes** (its primary remedy) or **refers the case to the Compact**.
- ⭐ **The custody limit is *"just another parameter on the parcel"*** **[the owner]** (✅ the mechanism
  shipped in the paths build, MR !905: a legal parameter read at a locality with `local: tighten-only` —
  [app-settings.md](../../subsystems/app-settings.md); the custody-limit clause itself is not yet law) — inherited
  down the title tree, where a child may **tighten** what its parent allows and never loosen it, so
  the Compact's root parcel sets the ceiling.
- **The Compact can always do pretty much whatever it wants** **[the owner]** — *"it is the core
  decision-making apparatus for the entire game. The question is always just one of process."*
  Every Compact power in this slate (designation, the solitary cap, disenfranchising sentences) is
  its to use; **which process** authorizes each is the constitution's, not this slate's.

## 4. ⭐⭐ PrisonMixin — the system that keeps you in

**The abstraction (the owner, 2026-08-01): maximally abstract — the same mixin models ANY prison,
no matter the skin.** The mixin owns exactly two invariants:

- **The boundary** — inverted banishment over an *extent*: one cell, a warren of cells, a building,
  an island, a ship's hull, an entire Locality. Exclusion from everywhere *but* the extent — the
  same access substrate, flipped. ⚠ It is **custody's**, not a lock's: the locks requirements hold
  that *no lock refuses leaving — cells are policing's*.
- **The custody book** — who is held, under what authority, the extent, the sentence state. Intake
  is a custody transfer with an accountability entry (who committed whom, under what authority,
  when). Release eligibility is derived on read, never a cron job.

### 4a. ⭐ You never leave CUSTODY, not "you never leave" **[DECIDED — the owner]**

*"Some things worth revisiting, like never leaving. You can have prison gangs that go out and do
things like pick up trash. We can even teleport people to content or content to people, so there's
little risk — though maybe the risk is itself good content."* The custody book can issue a **pass**
that stretches the prisoner's extent to a work site for its span. Escape from a work gang is
possible and is content — ⭐ **the sentence follows the identity**, so escaping adds time and gets you
out of nothing. The thrill is real and the cost honest.

### 4b. Custody without title

The custodian usually holds the extent, but **custody and title are separate** (as with the hock,
[moderation-slate](./moderation-slate.md) § 17): home confinement (§ 8) puts custody over a home the
prisoner titles.

## 5. ⭐⭐⭐ The system that lets you out — the sentence clock and its credit sources **[DECIDED]**

*"I guess there's two systems: one that keeps you in and one that lets you out."*

- **Time served = hours CONNECTED inside, on the game clock** **[the owner]** — *"logging your
  character, sitting in prison and doing only things that are allowed in prison until your sentence
  is served … the idea is to make prison actually feel like something."* ⚠ Game time is not
  monotonic (A16), so served time accumulates **forward ticks only** and never goes down.
- **Idle counts.** *"If idle time doesn't count someone will just run keepalives. I'm fine if people
  want to sleep off their sentences, but the idea is if they engage with the system their time will
  get reduced faster."* (Old Q7 — *how is a term measured against absence?* — answered: hours
  present, where present means connected.)
- ⭐⭐ **Credit sources subtract from the clock.** The let-out side accepts credit from **declared
  sources** and does not care how it was earned — so prison ships without rehabilitation, and a
  sentence still ends by time served.
  1. **Voluntary work** — the first source. *"Coerced is the important part here, while you can
     offer things people can do to reduce their sentence that maybe the game needs but no players
     are doing organically."* Rails:
     - refusing never adds time;
     - **demand-led** — trash, roads, sanitation's `collect`, sorting the hock;
     - ⚠ **never a job a free player could do or is paid to do** — if the help-wanted sign for that
       work is up, prisoners don't take it (prison labor must not undercut wages; lens 6);
     - ⛔ **never LABOR** — *"'no labor' stands for no actual labor, as in the labor chamber, so we
       never coerce people to write or manage specific content, which is what we say labor is here —
       worldcrafting."* Compelled authorship would also buy political weight;
     - it earns **sentence credit, never standing**.
  2. **Rehabilitation** — *"the labor thing but pointed at rehab, not just any old economic input."*
     A later source; its design is **its own conversation** (§ 12). The constraints already set
     ([moderation-slate](./moderation-slate.md) § 16c): teach a Discipline, never grade a
     disposition; it must be worth doing.
- **Money buys comfort, never time** — family *"can definitely put money on your account"* for the
  commissary (§ 7), and no amount of it shortens a sentence. (Old Q5 answered.)

## 6. ⭐⭐ What makes a place a prison — the designation

Without one, it is a building with locks. **A designation is the custody book naming an extent.**
Only the Compact designates a prison; a locality designates only a lockup, within its custody limit.
The Compact may designate any extent it chooses (§ 3) — whether it must buy or lease the land
first, or may take it, is **process**, the constitution's question.

## 6a. ⭐⭐⭐ The launch prison, intake and release **[DECIDED — the owner, 11-07]**

*"Our Saxonberg prison I actually think can start real small. We don't need the whole state pen, at
least not for launch. … What we need is the confinement, and something that scales so it's never
'full' and can always accommodate another prisoner."*

- **Launch = confinement + an elastic cell block.** The residence spine's elastic warrens (the dorm is
  the shipped exemplar) mint a member on demand, so the block is a **warren of cells** — the dorm's dark
  twin — and is never full. The state pen (§ 7) is the later shape.
- **Intake — stop it now, move after.** *"If you're responding to infractions in real time you need that
  shit to stop immediately, and getting them to prison is the end state."*
  1. **Custody begins where they stand, at once** — the moderator's act puts them in custody on the
     spot; their verbs collapse to what custody allows (a sentence may add a mute). That instant *is*
     detention.
  2. **A direct move to intake — no route.** ⛔ Not the TPA: *"even with the TPA you're still pathfinding
     and moving through rooms where shit can go wrong."* And it must be **honest magic** — *"we do try to
     regulate it in the game's fiction … magic should actually be 'magic'."* So it is the facility's
     **custody summons**: an arcane working anchored at an intake circle the facility holds, **specified
     by the custody book** (*you can only summon someone the record names*), priced by physics
     (`m·g·Δh`), drawn from the facility's own mana supply (a Compact line-item).
     ⚠ It needs the doctrine in [mana-economy-design-pack](../engine/mana-economy-design-pack.md) Part 11a —
     lifting `magic.md`'s structural *a caster cannot teleport a third party* in favor of specification
     plus composure.
  3. **Narrated at both ends** — the room sees them taken (staging's *entrances and exits as behavior*),
     intake sees them arrive.
  4. **Intake** — the custody-book entry, the phone into the hock, a cell from the elastic block.
  - Offline or never signed in: the sentence waits; the re-entry ladder's custody pin (§ 7d) puts them in
    intake at next login. Dying or wounded: the body moves **as it is** — custody never heals.
  - A locality's lockup is different: the watch arrests with `restrain` and walks them, fully diegetic,
    escape possible — a delay that is content.
- **Release — the facility gate.** Walking out into Saxonberg is the release moment (and foot traffic for
  the demo capital). What real prisoners get: their **property** back and their **trust-account
  balance**, sometimes **gate money** (most U.S. states, from nothing to a couple of hundred dollars —
  California's is about $200 — sometimes a bus ticket). So: belongings out of the hock; the commissary
  balance paid out; ⚠ **gate money open** — the lean is the bus ticket's equivalent, a **one-ride TPA
  fare**, with cash at zero by default and the Compact free to set it.

## 7. ⭐⭐⭐ The prototype — the generic state pen **[DECIDED shape]**

*"Let's start with the generic state pen. No max security, not min, right in the middle. Maybe
there's gen pop, and some solitary. We need venues for meals and recreation. We also need laundry
and other prison services."*

⭐ **A prison is a settlement whose residents cannot import.** Every need a town meets with a market
([settlement-model.md](../../settlement-model.md) § 1), a prison meets inside its walls or leaves
deliberately unmet — and *the gaps are the character*. So the **prison archetype** is a checklist of
capabilities, like the venue archetypes (`archetypes/*.yaml`, derived on read, never enforced at
runtime), spanning many rooms.

| space | need | rides |
|---|---|---|
| **intake** | law | the custody-book entry; belongings to the **hock**; a `search`; a uniform issued (textiles); the phone taken |
| **cell blocks (gen pop)** | housing | cells as **provisioned shelters on the residence spine** — the dorm's dark twin, assigned not chosen; two bunks a cell; the door is custody's |
| **the dayroom** | assembly | a block's common room — a wall TV (a display), card tables, **the shared phone** |
| **solitary** | — | **the extent narrowed to one cell** — the same boundary, one level down |
| **mess hall** | food, prepared | a cookhouse (`trade-cooking`); fixed seating; meals on the schedule; food quality a dial with real nutrition (metabolism) |
| **the yard** | leisure, body | open sky and weather (construction's exposure); the **gym archetype** (`LoadDevice`, `lift`) |
| **laundry** | clothing, hygiene | cleanliness's wash chemistry; the laundress as a prison job |
| **commissary** | exchange | the general store (`PricedOffer`); paid by prison wages and family money |
| **infirmary** | health | the medic vertical |
| **library · chapel** | education · ceremony | where rehabilitation plugs in |
| **visiting room** | the outside | visitors in person; contraband through visits (concealment) |
| **the shops** | work | demand-led prison industry (§ 5) |
| **towers · the count** | law | sightlines (perception); the count as interior law on the schedule; **lockdown** a state change of that law |

Emergent, unwritten: the **contraband economy** (concealment, `search`), **barter currency** (ramen),
**yard politics**, the count that comes up short. **The panopticon is a perception skin** —
sightlines, no concealment bands, a scrying fixture — not prison mechanics.

### 7a. Staff **[DECIDED]**

*"Like most things, we start with NPCs and we'll move to player-based economies, hopefully
organically."* The facility is an organization: **the warden a seat the Compact appoints**; officers,
cooks and the medic **positions** NPC Extras fill through employment's call and derived openings — so
players fill them as that economy grows, with no redesign. A player officer's power is bounded by the
interior law and recorded (law-and-order's *witness mode*).

### 7b. The schedule — doors, and the walk back **[DECIDED]**

Interior law on the game clock: count, meals, yard, work, lights out. **Zones open and close** — the
yard door at yard time, the mess at meals — and **anyone in a closing zone is walked back to their
cell** by staff, narrated, like an eject whose return point is the cell. ⚠ Moving a body is a power
**only inside custody** — the custody book's, never any NPC's over any player. **Infractions** (write-
ups that add time or earn solitary) are a later layer on the same doors.

### 7c. Comms **[DECIDED — the owner]**

*"Different sentences need to be on the table. No speech at all is wrong, yes, but no aether is
probably okay — cutting them off from DMs and chat. If someone wants to see them they have to come
visit in person, or maybe there's a shared prison phone."*

- ⛔ **Speech inside is the floor** — to cellmates, staff and visitors. A total mute inside is off the
  menu.
- **No aether is a sentence term, enforced in the fiction**: the phone goes **into the hock** (a
  *held during a sanction* hold, returned at release), and the facility is an **aether dead zone**
  (which covers an implant, which cannot be confiscated).
- **The outside comes in two ways**: visitors in person, and **the shared phone**.
- Other sentences compose from the same parts — a lockup may take only movement.
- ⚠ **Whether the shared phone is monitored** is deferred to the [privacy-slate](../platform/privacy-slate.md)
  **[the owner]** — it owns *surveillance is detectable and attributable*.

### 7d. Logging out inside — the re-entry ladder's custody pin **[DECIDED]**

*"Sometimes you simply can't log back into where you signed out from due to some state change, and
we need a fallback for that. Generally I always fall back to the lounge but maybe there's a better,
less extreme option. And then of course prison would need its own solution."*

The general ladder (it outlives prison — [moderation-slate](./moderation-slate.md) § 9): at login,
the first rung that **admits you now** — where you logged out → **that place's declared fallback**
(the yard → your cell · a ship at sea → its deck or home berth · a mine working → the pithead · a
rented room → the lobby; the default, undeclared, is **step outward** along the place tree) → your
home → the lounge, as last resort only. **Inside custody, no rung may leave the custody extent**: the
closed yard puts you in your cell, a locked-down block in intake or holding; home and the lounge do
not exist for a prisoner.

## 8. ⭐⭐ The ladder — the same ingredients at every rung

**The five ingredients:** an **extent** · the **custody boundary** · a **custodian organization** that
holds the extent · the **needs met inside**, scored · the **interior law** (schedule, movement zones,
sentence terms).

| rung | extent | movement | needs met | aether | passes | the boundary is | the inside is run by |
|---|---|---|---|---|---|---|---|
| **lockup** (a locality's) | one room | the room | almost none — meals brought in | one call | none | a wall, short (the custody limit) | the watch |
| ⭐ **home confinement** **[the owner]** | **your own home** | your home | **your own** | open | to work, scheduled | ⭐ **an instrument** — the ankle bracelet | you, under the book's terms |
| ⭐ **halfway house** **[the owner]** | a boarding house the custodian runs | free by day, curfew by night | most | open | daily, to a job | a law + the nightly check-in | the house manager |
| **open colony** (minimum) | a farm or camp | the whole extent | most; dorms not cells | allowed | daily | **a law**: you can walk away and the sentence follows | a warden |
| **state pen** (medium — § 7) | a walled complex | by schedule (doors) | survive + hold together | dead zone, the shared phone | some | a wall | a warden |
| **maximum** | the same complex | the cell 23 hours, the yard alone | survive only | dead | none | a wall and towers | a warden |
| **the inmate polity** (*Escape from New York*) | an island, a walled city | everywhere | **whatever the inmates build** | per its law | none | one rule at the wall | **the inmates** |
| **relegation** (Elba) | an island you keep | everywhere | your household | allowed | — | a law | **you** |

⭐⭐ **What actually varies is four things**: how far you move · which needs the custodian meets ·
**whether the boundary is a wall, an instrument or a law** · who runs the inside. Everything else is
content laid on top — the archetype working.

- **The bracelet is law-and-order's *camera* mode** — you *can* walk out; it is detected and
  reported, not prevented. A worn aether device reporting position to the custodian: the first case
  for the [aether-devices slate](../engine/aether-devices-slate.md)'s *what a device reports back, and to
  whom*. Tampering leaves evidence (paper's `seal`). ⭐ **Continuity (lens 5):** off-grid, or in an
  earlier epoch, the same sentence is enforced by **witness** — a parole officer visits, or you
  report in person. Same sentence, different enforcement; no bracelet works without coverage.
- **A violation is reported and the custodian decides** **[DECIDED]** — from a warning to **moving the
  remainder up the ladder**, the standard answer. Never automatic: the one who steps out for the
  mail is not the one who runs, and a line-cross that punishes itself is the engine doing the
  custodian's job.
- **The halfway house is the let-out side's** — the step before release.
- **Solitary — the Compact regulates it "like anything"** **[the owner]**. (A Tier A cap was proposed
  and declined; the Mandela Rules' 15 consecutive days is the reference point the Compact starts
  from, and speech inside — § 7c — remains the floor.)

## 9. ⭐⭐ Turning a non-prison into a prison — the ingredients test

*"Take something that specifically isn't a prison — maybe a drydocked ship or an abandoned schoolyard
— and turn it into a prison just by applying the right ingredients."*

### 9a. A drydocked ship → a prison hulk

History: Britain held convicts on decommissioned **prison hulks** moored in the Thames for eighty
years (Magwitch escapes one in *Great Expectations*) — lens 1 material.

| ingredient | on the ship |
|---|---|
| extent | the hull — a Structure, always *alongside* a room ([ships-and-harbors](../trades/ships-and-harbors-slate.md)), here the drydock |
| boundary | **the gangway** — one way off, the easiest wall there is |
| cells | berths in the hold, provisioned |
| solitary | **the brig** — ships already have one |
| mess · yard | galley and mess deck · the weather deck |
| infirmary · laundry · warden | sickbay · the ship's laundry · the captain's cabin |

Refloat it and moor it in the river and **the water is the wall** — escape is a swim the underwater
system already prices in real seconds and drowning cost.

### 9b. An abandoned schoolyard → a reformatory

| ingredient | at the school |
|---|---|
| boundary | the chain-link fence (construction's enclosure) |
| cells | classrooms remodeled into dorm cells (`remodel` / `provision`, the Duncan Hall verbs) |
| mess · yard · rec | cafeteria · schoolyard · gym (the gym archetype already there) |
| infirmary · warden · the count | the nurse's office · the principal's office · the PA |
| **education** | **already met** — library and classrooms |

Its portrait meets education by construction: **the natural home for rehabilitation**, which is what
the reform school was meant to be.

### 9c. The test passes

Neither needs code — rows, `remodel` and `provision` on existing places, plus a designation (§ 6).
*A second instance needs no code.*

## 10. The experience rule — a sentence must remain a place

Visitors, letters, the shared phone, plausibly work-for-time. Confinement that severs all contact is a
ban with extra steps, and should just be honest and be a ban. A prisoner keeps the protected floor:
due process is not suspended by conviction.

## 11. Answered from the old open list

| old Q | answer |
|---|---|
| 1 · Compact crimes diegetically prosecuted? | yes — the conduct code is Compact law; its facility is § 2's |
| 2 · what confinement restricts beyond movement | per sentence; speech inside is the floor; no-aether a term (§ 7c) |
| 3 · interim committal authority | the operator holds the seats at go-live ([moderation-slate](./moderation-slate.md) § 4); a locality only within its custody limit |
| 4 · escape | real and content; the sentence follows the identity, so escape adds time (§ 4a); the inmate polity makes it a rung |
| 5 · fines vs terms; does wealth buy time | money buys comfort, never time (§ 5) |
| 7 · a term against absence | hours connected; idle counts; engagement subtracts (§ 5) |
| 8 · the punishment-ceiling tier | the Compact regulates (§ 3, § 8) — process, not a tier above it |

## 12. Open

- ⭐⭐ **Rehabilitation** — its own conversation: what earns credit (hours engaged vs competence
  demonstrated — the lean was competence, with the honest limit that a test measures knowledge and
  the offense was behavior, so behavior is judged on probation after release), the curriculum, parole.
- **Phone monitoring** → [privacy-slate](../platform/privacy-slate.md).
- **Where a released prisoner goes** — the gate, then the re-entry ladder outside custody?
- **Visiting rules** — who may visit, how often, contraband.
- **Infractions** — the layer over § 7b's doors.
- **Which process** the Compact uses for designation, disenfranchising sentences and the solitary cap.
- **Mixin placement** — `lib/civics/`, pending the module-category check at build time.
