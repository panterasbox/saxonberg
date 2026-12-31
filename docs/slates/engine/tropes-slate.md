# Tropes slate — the primitives of plot, and how content changes who you are

> **Status: BUILD 1 SHIPPED** (MR !688, 2026-11 — the act on every ledger, the exercise record,
> the beats, the matcher, the `morality-commons` roster, the gates; see
> [narrative.md](../../subsystems/narrative.md)). **Build 2 is the open design below** (§ 9).
> Was: DESIGNED IN CONVERSATION, UNBUILT (2026-11-24; rewritten the same day around the
> narrative frame, § 1). The owner: *"I actually really like where all this is going let's start
> writing it up."*
> **Ruled (§ 3):** one mechanism · credit named by the act's definition · the act is an incident ·
> tropes look back by asking the ledgers · care is durable · regard is derived · no work starts
> anonymous · spending a conserved resource (money, goods, attended human time) is a real choice · the labor plane mints
> nothing · ⭐ the kernel holds no moral opinion — the roster is an optional pack (the Nazi test) ·
> beats, a first cut (§ 4).
> **Path ruled (§ 9):** build 1 = actor and cause · the exercise record · beats and the matcher · the
> roster pack · the ratchet; roster § 6.
> **Left:** refining the beats · the trope definition's final shape · the author surfaces (§ 5) ·
> regard's derivation (§ 3.6) — build 2.
> **Requirements:** build 1's were retired at its sweep (the subsystem doc holds what shipped).
> **Size:** a build, probably two.

## 0. The ask

**2026-11-24, the owner**, from the lineage demo, which needs a trait lean per workplace and has no
way to measure one: *"right now my solution to 'what do I do if I want to change a trait or
discipline on a player' is 'you get a wizard to write some code that does it' but that's not gonna
scale and it doesn't lead to good design anyway we need to actually figure out how this is
expressed in content so we dont need to write new code for every 'situation'."*

And the scope for a first build: *"the entire tropes and traits and discipline and advancement shit
wont be solved in this build but I wanna stop the bleeding with respect to us minting this stuff
arbitrarily in the code with some kinda framework we can start using as more and more trades and
jobs and stuff get designed and built."*

This slate is the instrumentation question [trait-slate](./trait-slate.md) § *How content expresses
change* parked, and its § *The gap* problem 4 (*wiring is deferred and unbounded*).

## 1. ⭐⭐⭐ The frame — narrative, at every scale **[DECIDED — the owner, 2026-11-24]**

> The owner: *"you need to think of this in terms of trying to capture what it is to be a narrative.
> that's the broader project behind all of this is to tell a story. well actually many stories, at
> different breadths and depth."* … *"what you're trying to describe with 'what is the act?' is 'how
> do we model primitives for plot'."* And: *"that should have actually been in the slate instead of
> me having to frame it that way."*

### The scales

| scale | what it is | in this game |
|---|---|---|
| **a life** | a character from first session to last — a beginning, a middle, an end | the game lives in the **middle**: the beginning should be over as fast as possible, and we do not design for the end |
| **a quest** | the traditional game story — plot, characters, setting, combined with an author's style into a dramatic experience (Aristotle) | [quest-modeling-slate](../world/quest-modeling-slate.md) |
| **a trope** | the more primitive piece — still a narrative, with plot, character, setting and a beginning, middle and end; it may lack an author's style, and can supply it in prose | **this slate** |

There may be other manifestations of narrative still to explore; this is not the last word.

### Setting, character, plot — who supplies each

- **Setting** comes from places — locations, zones, localities, structures, expanses.
- **Character** comes from agents.
- Both are **content**: an author stages and restages them, or they endure by persisting themselves.
- ⭐ **Plot happens once.** It survives only as a **record** and a **telling**, so plot is the one
  element the engine itself must remember. **The platform supplies the primitives of plot; it never
  decides story — content does.** (Content is optional packs; only the lounge and Dave's Bar are
  worked on now.)

### What Aristotle gives the design

- **Plot is the arrangement of incidents; an incident is an action — an agent choosing.**
  **Character is what is revealed in choice.** That is what traits are: never what happened near
  you, only what you chose.
- **Incidents connect by *because*, not *after*.** Grouping is not causality.
- **Beginning, middle, end at every scale**; judgment comes at the **end**. A trope writes when its
  arc closes.
- **Reversal and recognition** are changes of **knowledge**, not of the world.

### ⭐⭐ The test for plot substrate — N1–N7

Not a new lens (*"every one of them can function narratively"* — the seven already read as
narrative). It is the set of questions put to anything that **records what happened**: acts,
ledgers, the chronicle, tropes, quests, narration. The headline: **does this primitive let content
tell a story without the platform telling it?** (A choice's cost recorded: yes. *Generous*
hard-coded: no — that is the blood gift's constant.)

| | question |
|---|---|
| **N1** | **Incident or machinery?** A character's choice or a blow of fortune — or stage machinery (moving a crate, a timer)? Only incidents are plot. |
| **N2** | **Because of what?** Which incident caused it; what can it cause. |
| **N3** | **What did it cost the chooser, and was it free?** Character shows only where there was a cost and an alternative; compulsion and consent are part of the incident. |
| **N4** | **Who knows?** Witnesses are the audience; learning later is its own incident. |
| **N5** | **Where in an arc, and at what scale?** Beginning, complication, ending; is the ending told? |
| **N6** | **Must it survive?** Record what a later arc may need — nothing more. |
| **N7** | **Who supplies the telling?** The author's style when there is one; the trope's default prose when not. |

## 1a. ⭐⭐⭐ The morality engine **[DECIDED — the owner, 2026-11-28]**

> The owner: *"even though we have the nazi test, in actuality this platform is built to be a big
> morality engine. we capture the morality of the constituents along three dimensions, capital,
> labor, and consumer, and then feed it back into the game via the laws of the Compact … I feel like
> on some level, this trope idea is our most primitive unit now of where the game engine is being
> prescriptive. everything below that, the act and all the simulation that supports it is
> descriptive … the narrative is fundamentally how morality is shaped in the history of humanity. we
> dream in narratives."*

- ⭐ **The line is the architecture.** Everything up to and including the **beat** is
  **descriptive** — acts, cost, cause, who saw. The **trope is the first prescriptive unit**: it
  says *this pattern of choices is generous, that one cruel*. The system on top of the acts is a
  **morality system**; the kernel beneath it is narrative and physics.
- **Aristotle says the same.** The Poetics' word for character is *ethos*, *"that which reveals
  moral purpose"* — character is revealed in choice, and the choice is moral. The trope is a
  narrative unit and a moral unit at once.
- ⭐⭐ **The Nazi test (§ 3.10) is about who holds the pen, not whether morality exists.** The kernel
  stays descriptive; the morality is content, so another community may hold another. Ours is not
  ours forever: the three constituencies — capital, labor, consumer — shape it through the Compact,
  and the game's moral axis is revealed by its own decision history.
- ⭐ **The roster's governance path:** it starts at [measurement.md](../../measurement.md) **tier B**
  (whoever ships the pack — us) and is meant to become **tier C**, amendable by the polity through
  the Compact. Not build 1 — but nothing in build 1 may close it off.
- ⭐⭐ **The line is also the boundary of the Standard Model** (the owner, 2026-11-28;
  [standard-model.md](../../standard-model.md) § *The Standard Model as the Compact's measurement
  contract*). Acts and beats are the public read/write surface the Compact measures; tropes are read
  over it. **Build-1 consequence: the beat vocabulary is public contract** — closed, versioned,
  changed deliberately, never casually as "a kernel change". The honesty guarantees are proposed
  tier A (measurement.md A17, A18), and consumer influence measured along the roster's axis is an
  open constitutional item ([compact-political-science.md](../../compact-political-science.md)).
- **Names mark the line:** the trope rows live under the root **`/morality`**, in the pack
  **`morality-commons`** (our community's morality, one of possible others). The kernel's
  descriptive side — acts, beats, the matcher — keeps **narrative** names.

## 2. What the game does — the census (2026-11-24)

Four surveys over the kernel and every pack. Grouped by the kind of interaction, not by any beat
list:

| kind | examples | touches | durable record today | written about the actor today |
|---|---|---|---|---|
| **A. working matter alone** | smelt, forge, fell, hew, sink, bore, sew, tan, spin, cook, brew, glaze, print, plough, dig, the readings | nobody (sometimes a place) | almost nothing — the object's state | Discipline credit: ~half from rows, ~100 sites hard-coded; success only, nearly everywhere |
| **B. taking from living things** | rob a hive, milk, shear, tap, fish, release, slaughter, butcher, harvest | an animal, a colony, a stand, a water | the herd book, the waters registry; a chronicle deed for releasing an apex fish | Discipline only; robbing a colony to starvation leaves no trace |
| **C. caring for a body** | suture, set, operate, transfuse, tend, treat, dose, feed, water, pet; nurse NPCs | another person or animal | the patient's body state only | the carer's Discipline; nothing about care |
| **D. harm** | attack, shoot, throw at, a trap, poisoned food, a spell, severing a line, a fox's raid | person, animal, a line's customers | the accountability ledger (7 producers): consent and blame, no witnesses | combat's −20/+2 regard; nothing about the actor's character |
| **E. exchange** | buy, sell, rent, pay, tip, borrow, consign, serve (no charge yet), an assay fee | a person, a shop, a bank | the bank ledger (accounts, not people), chattel events | finance credit, hard-coded; the blood gift — the only trait write in the game |
| **F. promises and institutions** | job claim/fulfill/abandon, leases, hire/dismiss, a claim staked, title transfer, berths, office, a TPA card, dorm provisioning | a person or institution | a dozen separate books | breach −15 regard; nothing else |
| **G. speech and social** | say, dm, react, introduce, dialogue choices, forum vote | other people | chat history, forum votes | 23 hand-authored regard numbers in the lounge's dialogue |
| **H. moving, perceiving, posture** | walk, sneak, flee, search, hide, look, sit | mostly nobody | nothing | nothing |

What it taught:

1. ⚠ **The first draft's roster lived in D, E and F — the smallest part of the game.** The bulk is A;
   C is a whole trade with NPCs doing it all day.
2. **Nothing ties one act's records together** — no ledger stores an act id; the causing-command id
   exists at runtime and is never written. Each harm producer invents its own session id.
3. **NPCs perform a large share of acts** (nurses, herders, reelers, consigners, the fox).
4. **Only success earns anything** — ⚠ crafting has **no failure outcome** at all (only the glass
   gather records one); failure in crafting is **its own conversation** (the owner, 2026-11-28),
   not this slate's. Failure, persistence and abandonment, the raw material of
   diligence and patience, are almost never recorded.
5. **Most physical acts run through three shapes** — a timed build, an engaged act, a worked or
   tapped host — and every act already loads some definition (§ 3.2).
6. **`ActSignature` was built as "one signature, two outputs"** — Disciplines and a trait valence —
   and only the blood gift ever used the second half.

The hand-written characterization writers: the blood gift (`Blood.ts`, `DonationBank.ts`; trait +
renown), combat's unlawful kill and duel win (`CombatLogic`), the contract breach (`ContractLogic`),
the bad hand-feeding and petting (`Bonded.ts`, `PetController`), introductions
(`IntroduceController`), and the lounge's 23 dialogue `regard` effects.

## 3. ⭐⭐⭐ Rulings **[DECIDED — the owner, 2026-11-24]**

### 3.1 One mechanism: tropes characterize, nothing else does

- **What an act IS** — its Disciplines, difficulty, outcome — is activity credit, recorded as a fact.
- **What kind of person did it** — traits, and the regard and renown of those who saw it — comes
  **only from tropes**. ⛔ No trait value on an act's row: that is the per-site label the owner
  rejected (*"instrumenting one trait per site is a waste"*; *"this court tests composure"* means
  nothing), moved from code into data.
- **A solitary act is a trope with one role.** *Seeing It Through* — a worker fails at hard work and
  later succeeds at the same kind — is written once and fires at the forge, the glass bench, the
  mine and the operating table. Single-act, one-role tropes are the **bulk** of the roster, not the
  edge case.
- `ActSignature`'s trait-valence slot is **retired**; the blood gift moves onto a trope.
- Lens 2 chose it (one trope, every trade gains it, no row touched); lens 1 agrees (*finishing hard
  work after failing makes you patient* is a rule a player can learn).

### 3.2 The act's definition names its credit

**The definition the act already loads to know how to proceed names its Discipline — never code.**

| definition | acts | today |
|---|---|---|
| a recipe | every craft | ✅ data (185 rows) |
| a joint, knots included | tie, splice, rivet, peen | 4 of 14 rows; rope hard-codes `ropework` |
| a reading | measure, analyze, assay, survey, postmortem | 27 rows carry it; most code ignores the row |
| the host's kind — species, plant, deposit, stand, working, trap, vessel, dirt | milk, shear, tap, harvest, fell, hew, rob a hive, disarm, fill, brush, wash | partly (livestock, cocoons, plants); the rest hard-coded |
| an operation | suture, set, operate, transfuse, prescribe | hard-coded; the operation catalogue exists (organism-biology moves difficulty onto it) |
| a way of moving | swim, climb, ride, sail, navigate | hard-coded |
| a model that derives it | combat moves, spells | ✅ derived |
| an institution's service | an account's use, an assay | hard-coded |

- **Per act, not per host** — a hive's row says robbing is apiculture; a ship's, that handling is
  seamanship and setting a course navigation (taps already work so).
- **Difficulty: authored default on the definition, a model overrides when it can measure** (ore
  grade, a wound's severity). advancement.md's *"difficulty is a world-measurement"* stays the
  ideal; the default keeps the ordinary case code-free (lens 2).
- **Failure is recorded AND credited, with its outcome** — the competence bands weigh it (lens 1:
  you learn from a burnt batch). Abandonment is recorded too.
- ⭐ **The ratchet is mechanical:** the credit call takes the definition, not a Discipline name, so
  a new trade cannot hard-code one. The ~100 sites become a sweep with a known shape.

### 3.3 The act is an incident

- **An act is one character's choice, or one happening of fortune** (spoilage, a storm, a fox's raid
  no one chose for you). It carries: **who chose · what changed, and for whom · what it cost the
  chooser · whether the choice was free · what it follows from · who saw or learned of it.**
- ⭐ **Because, not after.** The causing-command id the engine already replants on deferred work is
  persisted as the act's **cause**: the forge finishing three hours later is not a new act — it is
  the **end** of the act begun at the choice, and the outcome lands there.
- **Machinery is not recorded** (moved, crossed, picked up) unless an act's meaning needs it — a
  taking, a flight, an arrival.
- ⭐ **Knowing is a kind of act** — discovering, recognizing, being told. Belief's discovery is where
  recognition starts. *Light-Fingered* fires when the owner finds out.
- **Durable on the ledgers that already exist** — bank ledger, chattel, contracts, accountability,
  and the transcript as the record of work. Each row gains the act id, its cause, and the people
  involved as **people, not accounts**; the exercise record gains its definition and finished/abandoned.
  ⛔ No new collection.

### 3.4 Tropes look back by asking the ledgers; every write cites its act; endings are told

- A trope reaching back in time **queries the ledgers by person** (derive-on-read, like traits) —
  no in-memory partial matches a restart loses, no cursors. Multi-act tropes stop being a
  second-build problem for anything a ledger records. (A quest may still keep a durable cursor.)
- **Every trope write cites its trope and its act** — any trait change traces to what happened: the
  first step of the appeal lens 7 found missing.
- **A closing trope keeps its telling in the chronicle** (N7) — the life-scale record already
  exists: deeds and claims, with *who* and *where*. A content author's prose overrides the trope's
  default. ⚠ It obeys [measurement.md](../../measurement.md)'s reading rules: **the write is
  visible, the value never** (rule 1), and it is **announced only when surprising** — when it moves
  a trait away from its equilibrium (*"you'd not have done that a year ago"*) — because narrating
  every disposition write teaches farming (rule 2).

### 3.5 Care is durable

Care is plot — a choice, at a cost, for another's sake. The exercise record carries its **counterparty**,
so the patient is on it, care tropes can look back, and *the Good Samaritan* comes into reach.

### 3.6 Regard is derived from remembered incidents **[DECIDED in direction; cost open]**

Regard is how one character remembers another's story, so it derives from the incidents they
**witnessed or learned of**, not an overwritten number. This is a real build cost on belief —
possibly its own build (trait-slate's open question, now ruled in direction).

### 3.7 Who is acting — no work starts anonymous

- **The in-fiction actor is `ExecutionContextApi.getActor()`.** ⛔ **Authorship
  (`getActingAuthor`, provenance) is the out-of-fiction labor plane only** — the owner: *"who
  authored a thing has nothing to do with anything except shit on the labor plane outside of the
  fiction."* Harm, death and chattel resolving their actor by authorship is a **defect**.
- **The rule, made structural:** no work starts without an actor or a named system — `runRoot`
  refuses otherwise. AsyncLocalStorage already carries the context across `await`; the places that
  start work fresh (`ScheduleApi`, the engagement scheduler, the world clock, the sandbox) capture and
  restore the actor; brains act inside `runAsSelf`.
- **To verify:** prompt resume, a reaction triggered by a message, the REST/CMS boundary.

### 3.8 ⭐⭐ Spending a conserved resource is a choice

> The owner: *"I dont want to overstate, there are meaningful choices in the game that have nothing
> to do with spending a resource. it's just that you were having trouble with those kinds of things as
> choices and I wanted to identify them as such."*

**Not every choice spends something** — sparing a yielded opponent, keeping or breaking a promise,
telling the truth, whom to stand beside are choices among alternatives with no resource in them.
But **how one spends a conserved resource — money, goods, time — is always a real, meaningful
choice**, and it is the kind easiest to miss. Spending reveals character only if it cannot be faked,
so where a beat does spend, its *cost* (N3) is read from three resources:

| resource | measured by | read as |
|---|---|---|
| **money** | the bank ledger | the amount, **and** its share of what the chooser held — the kernel records both; the trope decides which it reads |
| **goods and inputs** — ore, timber, a loaf, blood | chattel and the exercise record's inputs | the same: absolute and share of holdings |
| ⭐ **the human's time** | real, attended time and the decisions in it (participation's command buckets are the start) | equal for everyone — an hour is an hour |

- **An imposed wait costs nothing.** A three-hour forge or a week at sea asks nothing of the human
  waiting; counting it as patience would be gameable and would lie about the fiction.
- ⭐ **The one place the platform reaches outside the fiction — to measure an in-fiction act
  honestly.** What the platform asked of the human at the wheel: real time between a body's
  in-fiction commands, **capped per gap** so idling stops counting (the cap a dial), and a script
  `def`ined once and run a hundred times counted as its **decisions**, not its commands.
- **A long process is summed along its causes** (§ 3.3): a whaling voyage or a haulage run is a
  chain of acts linked by *because*, so the attention spent across the whole chain reads as one
  choice.
- **NPCs have no human at the wheel** — their time cost is game-time effort, a different measure,
  said so plainly.
- The telling stays inside the fiction; the measurement stays outside it — *"went back to the forge
  until it came right"*, never *"40 minutes"*.
- **Every beat carries its price:** what was spent, of which resource, against what means, with what
  attention.

⭐ **Intensity, for standing — an option, not built (2026-12-16, the owner musing on *"major and minor versions of one
trope … or some kind of intensity dial at runtime"*).** Both already exist: a beat's **degree** read by separate tropes
(*the Small* and *the Great Courtesy*), and every occurrence's **price** — the amount and its share of what the chooser held.
A Play schedule entry *could* pay by **intensity band** (a gift that cost the giver a real share of what they had pays more
than a token from a rich player — the widow's mite). For: it rewards sacrifice and stops pocket change buying Play.
Against: a harder schedule to read, and a lever to argue over. **The alpha schedule pays flat amounts**; intensity bands are
the Consumer House's to adopt later, from data already recorded.

### 3.9 The labor plane mints nothing

Out-of-fiction labor — authoring, worldcrafting, governance — is the labor plane (provenance,
influence's labor stock, the pen). It **never** writes a disposition. Whether worldcrafting and
governance earn a place in the narrative later is open (§ 8); today they are non-diegetic.

### 3.10 ⭐⭐⭐ The kernel holds no moral opinion — the Nazi test **[DECIDED — the owner, 2026-11-24]**

> The owner: *"as long as it passes the nazi test I'm fine. can the nazi version of our game exist
> with all the morally objectionable content that goes with it given the community of consumers,
> labor, and capital investors all will it. anything morally opinionated should be in a content
> pack and it should not be one of the load bearing ones if you're thinking about sneaking it into
> the water infrastructure or something."*

- **The kernel supplies facts and mechanism only:** acts, the descriptive beat vocabulary, cost
  measurement, the trope matcher, the ledgers. The 19 trait pairs are **axes, not virtues** — the
  kernel never says which pole is good.
- ⭐ **Every reading of what an act means for someone — trait, regard, renown, both layers — is a
  trope row in an optional content pack.** No load-bearing pack (a trade, a system — water,
  arcana, residence) may depend on it. Without the roster pack (`morality-commons`, root `/morality` — § 1a), giving blood characterizes nothing,
  and that is correct.
- **Interpretive rules are the pack's too:** relative-to-means vs absolute, *no known intent fires
  nothing*, how fast repetition diminishes — the kernel supports each, the trope sets it.
- **Asserted beats** (*confess · lie · slight · honor · desecrate*) are rows, shipped by packs.
- This supersedes the lens-pass proposal that trait writes come only from a platform roster. A
  different community can ship a roster that reads cruelty as virtue; ours is one pack among
  possible others.
- ⚠ **To reconcile:** [measurement.md](../../measurement.md) says the intrinsic layer's authority is
  *"kernel — it knows what happened."* The kernel still knows the **facts**; the **reading** is the
  installed roster's. The doc's wording is updated at the build's sweep.

### 3.11 ⭐⭐ Motives — what makes a person that person **[LEAN — the owner, 2026-11-24]**

> The owner: *"there's a buncha weird things in the bar that predate most of the other code here
> based on conversations that had no answers to things like how to model what dave's motivations
> are … their motives are the characters, like that's a content authoring question about what makes
> Dave's Bar Dave's Bar and not just any other row that implements the same Bar classes."*

The **character** half of § 1's frame. The lounge's regard numbers are numbers standing in for
motives nobody could write down: Dave's `warm` branch opens at regard ≥ 30 (*"Not everybody gets the
real me"*; the door north — *"Earn it"*), and today you earn it by clicking agreeable lines (+2 for
*"Yippee-ki-yay"*, +3 for *"I'd like that, Dave"*) — flattery, not anything you did.

- **Motives are authored on the person, in beats and tropes:**

  | part | what | Dave, roughly |
  |---|---|---|
  | **wants** | what they are trying to bring about | to *keep a thing* — the bar stocked, open, and his |
  | **what they notice, and how they read it** | the person's own social tropes | warms to people who keep his word for him (the keeper seat, the sheet bought), cools to trouble in his bar |
  | **taste** | small preferences that color without deciding | a Die Hard man |

- **Regard derives from the incidents a person witnessed or learned of, read through their motives**
  (§ 3.6) — two bartenders seeing the same act may regard it differently, and that difference is the
  characterization. *"Earn it"* then means earn it.
- **Character, not morality** — a person's motives ship with the content that authors them, so the
  lounge depends on no roster pack (§ 3.10) and the backstop holds.
- **General:** any Cast person may carry motives; an Extra (a role) has none. A bar whose people have
  no motives is *any bar*.
- **Later:** motives may also drive what an NPC chooses to do — behavior's business.
- **Lands in build 2** with derived regard; the lounge cast (Dave, Augie, Mara, Remy, Sloane) and
  the university's Katie are designed in their own conversation, each read as a character. ⛔ The
  lounge is never a convenient consumer of build 1.

## 4. ⭐⭐ Beats — the plot vocabulary **[DECIDED as a first cut — the owner, 2026-11-24: *"better than what we had before but we'll have to keep refining it"*]**

A trope's plot is written in **beats** with roles, never in ledger rows. Re-derived from the census
(§ 2) and the narrative tests (§ 1):

1. **A beat is one incident read in story terms**, with roles; the chooser is always one of them (N1,
   N3). It is **descriptive** — it never asserts intent or worth (§ 3.10).
2. **Few beats, with parameters** — one `attempt` with outcome and difficulty, not three. Tropes narrow
   by parameter, so one trope spans every trade.
3. **Every occurrence carries its audience** (N4) — who saw it at the time; a later `discover` adds
   who learned of it.
4. **Every occurrence carries its price** (§ 3.8).
5. **Animacy:** `attempt` is the only beat toward matter; every other beat has a character — a person or
   an animal — on the other side.

| beat | roles | means | detected from |
|---|---|---|---|
| **attempt** | worker · *for whom* | made, mended or read something — kind (its definition), difficulty, outcome: finished well · failed · abandoned | the exercise record (A) |
| **take-from** | taker · source | took a yield from a living thing — milk, wool, comb, a catch, sap | the exercise record on a living host (B) |
| **provide** | provider · provided | met another's need — fed, watered, sheltered | feeding and watering (C) |
| **aid** | helper · helped | relieved another's harm — treated, sutured, rescued, transfused | the care record with its patient (C) |
| **protect** | protector · protected · threat | put themselves between harm and another | defend / intervene (D) |
| **harm** | harmer · harmed | hurt someone — consent and lethality as parameters | accountability (D) |
| **kill** | killer · killed | a death, with its consent | accountability (D; B's slaughter) |
| **spare** | sparer · spared | could have harmed or killed, and did not — a yield accepted, a fish released | a fight's end, a release (D, B) |
| **yield** | yielder · victor | gave up a contest | a fight's end (D) |
| **flee** | fleer · *left behind* | left a danger, or those in it | flight from a fight (H) |
| **abandon** | abandoner · charge | left those in their care — a ship, a patient, a post | ship abandonment, care interrupted (D, F) |
| **give** | giver · receiver | value one way, nothing back | a chattel transfer or payment with no sale (E) |
| **exchange** | the parties | value both ways, agreed | a sale's legs (E) |
| **take** | taker · owner | came to hold what is titled to another | holding without title (E) — the fact is missing today |
| **return** | returner · owner | restored a thing to its titled owner | a transfer back to the owner (E) |
| **promise** | promiser · promisee | bound themselves — a job claimed, a lease, a loan, an office | contract events (F) |
| **keep** · **break** | promiser · promisee | the promise's end | the contract outcome (F) |
| **discover** | knower · *what* | learned something hidden — who someone is, what they did | belief's discovery |
| **tell** | teller · told · *what* | made another know something | asserted for now (speech cannot be read) |
| **befall** | struck | a happening with no chooser — a storm, a blight, a fox's raid, a sickening meal no one chose | fortune: environmental harm and loss |
| *asserted only:* **confess · lie · slight · honor · desecrate** | per beat | what the world cannot see — speech acts, the sacred | content says so: a dialogue choice, a temple, a charity box |

`threaten` waits — nothing records a threat.

### The pen **[DECIDED]**

- **Detected beats are a closed kernel list** — each one's detection is engine code at a chokepoint.
- **Asserted beats are rows** a gated set of template authors may add, in packs (§ 3.10) — asserting
  needs no detection, and a temple's author needs *desecrate* without a kernel MR (lens 2).

### Settled about beats

- **Content asserts beats, never tropes.** A dialogue choice says *this is a confession, by the
  player, to the speaker*; a charity box, *money given to me is a give*. The matcher reads beats
  detected or asserted alike, so a confession asserted today can complete a redemption over a break
  the world detected last week.
- **Dialogue regard numbers** are mostly *slight* and *honor* — the player's choice is the beat; the
  speaker's reaction is their regard. In the lounge the reaction is the cast's **motives** (§ 3.11), build 2;
  build 1 converts only the placeholder clerk and officer.
- **Acts fire only at the engine's chokepoints**, gated by call security; feature code never fires
  one, so no review inventories acts. An act records what changed, never what it meant.
- ⛔ No `EventApi` bus for this (a bus with one listener is pointless).

## 4a. What a trope declares **[LEAN]**

```yaml
trope: seeing-it-through
cast:
  worker: { can: act }
plot:
  - attempt: { by: worker, difficulty: hard+, outcome: failure }
  - attempt: { by: worker, same-kind, outcome: success }
writes: worker (patience, diligence)
telling: "{worker} failed at {kind}, and went back to it until it came right."
reference: …
```

**Cast** (roles, each narrowed by what it must be able to do) · **plot** (beats over the roles,
including *never* beats — no payment) · **writes** (traits, regard, renown) · **telling** (default
prose) · **reference** (where the idea came from, § 7). Magnitudes are dials; how much one act may
write is trait-slate's denominator.

## 4b. Lens pass (2026-11-24)

| lens | finding |
|---|---|
| **1 pedagogy** | Traits become derivable — every write cites a trope and an act. ⭐ **Cost makes the catalog safe to publish**: tropes are priced in money, goods and attended time, so knowing one exists never substitutes for doing it — the catalog can be open wiki pages. Failure credited improves the competence bands. |
| **2 creative expression** | Ordinary case: rows (a trope, an asserted beat, a telling, a definition's credit). Bespoke: a new detected beat — a kernel change, deliberately. ⚠ Without the author surfaces, authors write tropes blind — fine for a first roster, not past the first trade's adoption. |
| **3a immersion** | One trope writes both halves; imposed waits are not counted. The telling stays in the fiction while the measurement stays out (§ 3.8); tellings obey measurement.md's reading rules (§ 3.4). |
| **3b participation** | Farming alone: diminishing repetition and real cost. ⚠ **Collusion and Sybils** — two friends or one human's two characters passing a coin back and forth — measurement.md's named open flank, inherited; *exchange over time* should read a ring as trade. ⚠ An asserted-beat author could assert *honor* for a friend — auditable (every write cites its act), not detected. |
| **4 values** | ⭐⭐ The kernel holds no moral opinion; every reading is an optional pack's (§ 3.10). Invariant: acts are facts, spending a conserved resource is a real choice, the labor plane mints nothing. Grain: our roster, a pack. Title: any community's roster. |
| **5 continuity** | Acts record physics and survive every epoch; two rosters may read one act differently while sharing the fact. ⭐ Attended time is honest across epochs — a power loom asks less human attention than a hand loom, so earns less diligence, with no rule. |
| **6 economy** | Produces and consumes nothing; costs compute (matching, look-back queries). Demand first: lineage, and the writers that exist. ⚠ Once traits gate anything economic, farming them is worth money — the real-cost model is the defense and must not be diluted. |
| **7 governance** | A trope judges a person — criterion: its row; appeal: every write cites its act; entrenchment: the roster is a pack. The intrinsic layer has no adjudication (measurement.md) — you cannot appeal who you are, only see what made it; the social layer is contested per viewer, where appeal belongs. |

## 5. ⭐⭐ Legible to authors **[LEAN]**

The owner: *"both in terms of 'I wrote this content what trope(s) should I reach for?' and 'I want
this trope(s) to run what content do I need to write to get there'."*

1. **Content → tropes.** *Could fire here* from the content's composition — which roles its things
   can fill, which beats its acts can make; *has fired here* as a projection over trope writes by
   place. The gap between them is the author's best signal.
2. **Trope → content.** A **gap report** against a place: per role, who here can fill it; per beat,
   can anything here make it happen. The author writes the missing **stage**, never the plot.
3. **Tropes sharing a cast are a quest, and the tool says so** — one catalog at two sizes.
4. Surfaces: the catalog as pages; per content (could · has · gap) in the CMS and an author command
   beside `which`.

## 6. The roster **[DECIDED for build 1 — the owner, 2026-11-24]**

Re-derived against the beats (§ 4). Every trope ships in the **optional roster pack** (§ 3.10);
names borrow TV Tropes' where players know them (§ 7), every definition is ours, magnitudes are dials
— the replaced writers' sizes are the starting values.

### Build 1

| trope | cast | plot | writes | replaces |
|---|---|---|---|---|
| **The Gift** (blood) | giver · the bank | `give` blood | giver: generosity; the applause → renown | `Blood.ts` constant, `DonationBank` renown |
| **Answering the Call** | giver · the bank | `give` blood while the bank's stock is short | giver: compassion | the same constant's `named` arm |
| **The Gift** (goods, money) | giver · receiver | `give` — a transfer or payment with no sale in the act | giver: generosity; receiver: regard for the giver | — |
| **Murder in Plain Sight** | killer · killed · witnesses | `kill`, not consented | killer: compassion down; witnesses: regard for the killer down | `CombatLogic` −20 |
| **The Fair Fight** | victor · opponent · witnesses | consented `harm`, then the opponent's `yield` | victor: boldness; witnesses: regard up | `CombatLogic` +2 |
| **Sparing the Yielded** | victor · yielded | `yield`, then `spare` | victor: forgiveness, compassion | — |
| **The Broken Promise** | promiser · promisee | `promise`, then `break` | promiser: constancy down; promisee: regard down | `ContractLogic` −15 |
| **The Word Kept** | promiser · promisee | `promise`, then `keep` | promiser: constancy; promisee: regard up | — |
| **Seeing It Through** | worker | `attempt` failed at difficulty hard+, then the same kind finished well | patience, diligence | — |
| **Walking Off the Job** | worker | `attempt` abandoned | patience, diligence down | — |
| **Tending the Stranger** | helper · helped | `aid` to someone with no prior tie | helper: compassion; helped: regard up | — |
| **Abandoning Ship** | master · those aboard | `abandon` at sea | master: compassion, constancy down; those left: regard down | — |
| **Pet the Dog** | carer · animal | `provide` — comfort to an animal | carer: warmth; the animal: regard (bond) | `PetController` constant |
| **The Bad Meal** | feeder · animal | `provide` food that sickens it | the animal: regard down — no trait | `Bonded.ts` penalty |
| **Making an Acquaintance** | introducer · introduced | `tell` — introducing oneself | introduced: regard up | `IntroduceController` bump |
| **The Confession** · **The Slight** · **The Courtesy** | speaker · listener | asserted `confess` · `slight` · `honor` | the listener's regard; confession: honesty | the placeholder clerk's and officer's dialogue numbers |

⚠ *Pet the Dog* reads `provide` as comfort, not only food or water — a refinement of the beat (§ 4).

### Later — each waits on a beat or a fact

| trope | waits on |
|---|---|
| **Light-Fingered** · **Returning the Wallet** | `take` / `return` — holding without title records nothing today |
| **Run Away** | `flee` — flight from a fight writes nothing |
| **The Tip** | a tip rides a plain transfer with a memo; it wants its own ledger category |
| **Robbing the Hive Bare** | the colony's state at the take |
| **Took a Bullet for Him** · **Mercy Kill** · **Heroic Sacrifice** | `protect`; a consented-death request |
| **False Friend** and every deception trope | `lie`, `discover` — no record of a false claim or a planted belief |
| recognition and reversal tropes | `discover`, `tell` beyond introductions |
| fortune tropes (*rising from ruin*) | `befall` |

### What the roster taught (kept from the first draft)

1. **A fact with no known intent fires nothing on the actor's character** — harmful food named to its
   maker could be malice or carelessness — a rule the roster pack sets, not the kernel (§ 3.10).
2. **A trope characterizes the chooser, never the receiver of a reaction** — applause writes renown,
   not the applauded's character.
3. **Repetition diminishes** — *Pet the Dog* is a farming vector.
4. **Witnesses must be on the act** — today a fight's witnesses are computed and thrown away.
5. **The ledgers name accounts, not people** — fixed by § 3.3.

## 6a. Proposed additions from the demand and moderation designs (2026-11-29) **[PROPOSED — the owner: *"yeah write it down"*]**

Suggested by content designed in [daves-bar-slate](../world/daves-bar-slate.md), [eternal-city-slate](../world/eternal-city-slate.md),
[journalism-slate](../society/journalism-slate.md), [moderation-slate](../society/moderation-slate.md) and
[tipping-slate](../society/tipping-slate.md). The beat vocabulary is closed public contract (§ 1): detected beats
(`attempt · aid · give · exchange · harm · kill · yield · spare · promise · keep · break · abandon · provide · tell`)
and asserted beats content ships (`confess · slight · honor`). A trope using only those is a **row** in
`morality-commons`; one needing a new beat or cast test is a deliberate, versioned vocabulary change.

**Existing beats only:**

| trope | from | plot | writes |
|---|---|---|---|
| ⭐ **Standing a Round** — ✅ **on the alpha schedule** (2026-12-12; the owner: *"yep good with me"*; pays its giver consumer standing — [standing-mint-slate](../society/standing-mint-slate.md) Part 14 § *The alpha schedule*; the row is written by the trope-schedule build) | Augie's *stands a round*; the staff's off-shift stay | `give` to **three or more different people in one sitting** | generosity, and regard from each person served — a social act, distinct from *The Gift* |
| ⭐ **The Stranger's Trust Kept** | Dave taking a chance on a newcomer runner | `promise` (claiming the run) then `keep` (turning it in), **the promisee a stranger to the promiser** | constancy for the runner, a larger regard from the one who took the chance |
| **The Correction** | the Post's public editor | an asserted `confess` (*I got that wrong*) by an author about their own published piece | honesty — credibility as a track record |
| **The Handoff** | the shift change the off-shift stay makes visible | `tell` from the outgoing bartender to the incoming one at a shift change | diligence — ⚠ *at a shift change* may need a small matcher condition |

**Deliberately not:**
- ⛔ **No trope for moderation acts** (a hold, a ban, a report) — writing character for enforcing is the *reward actions,
  breeds zeal* problem moderation-slate § 25 rules out; moderators' character comes from how they treat people.
  ⚠ *Narrowed 2026-12-16:* **Keeping the Peace** (standing-mint-slate Part 14) reads a private seat's resolved report
  and writes **no trait** — standing only, paid whatever the outcome (attention, never severity). The ban on writing
  character for enforcing stands.
- ⛔ **No trope that scales with how much you tip** — tipping already runs through *The Gift* (`give`), whose repeat rule
  (per receiver per window, with falloff) matches tipping's *the act, not the amount* (tipping-slate § 3).

**Open:** should a **customary** tip (the bar's 1z) count as *The Gift* at all — or is custom not generosity? Today it
would count.

**Needs a new beat — later:**
- **Hand in the Till** — pocketing goods bought on someone else's account (the market run's grant): no beat for keeping
  what you were trusted to deliver; today it reads as `abandon` (walking off the job), not theft.
- **Showing the Ropes** — helping a newcomer in Help: needs a *newcomer* cast test (*a stranger* is not the same).

## 6b. ⭐⭐ Is it a trope? The thirty, read as one book (2026-12-27) **[ACCEPTED for now — the owner: "thats fine for now, we're going to iterate on this stuff"]**

**The test [the owner: "that's the right test"]: could somebody tell it as a parable?** Something is at stake, somebody
chooses, and it comes out one way or another. What fails may still move an opinion or teach a manner; it is not a trope.
Behind it: tropes are discovered, not invented, and there is one book ([faith-slate](../society/faith-slate.md) § 8a).
The owner: *"the trope catalog may be finite but it's probably quite large."*

**Keep (18), each with an old story like it:**

| trope | | trope | |
|---|---|---|---|
| Tending the Stranger | the Good Samaritan | Abandoning Ship | the hired hand who runs from the wolf |
| The Gift | the widow's two coins | Murder in Plain Sight | Cain |
| Answering the Call | giving when it is short | Sparing the Fallen | David and Saul in the cave |
| The Broken Promise | the son who says "I will" and does not go | The Fair Fight | Jacob wrestling until morning |
| The Word Kept | Ruth | Covering for Someone | Noah's sons, walking in backward |
| The Confession | the prodigal son | Cleaning Up After Someone Else | washing the feet |
| The Slight | the rich man and Lazarus | Leaving It for the Next Person | a borrowed thing brought back broken |
| Seeing It Through | the widow and the judge | Fouling Someone's Doorstep | weeds sown in a neighbor's field |
| Walking Off the Job | the tower nobody finished | Typhoid Mary | her own |

**Fold into another (4):** both *Didn't Wash Your Hands* rows are how *Typhoid Mary* begins · *The Gift of Blood* is *The
Gift* · *Letting It Go* is *Leaving It for the Next Person* on the clock.

**Not tropes (6):** the three courtesies · *Making an Acquaintance* · *Just Doing the Job* (the process, with no choice in
it) · *The Bad Meal* (an accident).

**Right name, wrong story (2):** *Pet the Dog* fires on any petting; the trope is somebody hard being gentle when nobody
expected it. *Keeping the Peace* fires on a closed report; the story is somebody stepping between two people.

⚠ *Making an Acquaintance* and *Keeping the Peace* are paid by the Standing Act (C.6, C.7). Leaving the book need not stop
the pay; each would need a line of its own that is not a trope's.

## 7. Reference material — TV Tropes and the older catalogs

The owner: TV Tropes is reference material for our own catalog *"the way wikipedia is for other game
concepts like materials"* — not a wiki we host, and the online world need not agree with our
definitions: *"it was just a random idea to spice things up."* A research pass (2026-11-24; the site
refused automated fetches, so its pages were not read directly) found:

- **Mostly not about acts.** Roughly 30K tropes (Gala et al. 2020's crawl); by impression well under a
  tenth describe something one person does to or for another. Most are narrative structure, genre,
  presentation and audience reaction, and even the character tropes are mostly TYPES (*the Mentor*)
  rather than ACTS. Its definitions are framed by narrative function (*"to show the audience X is
  evil"*), so every one we borrow is restated as the act itself — actor, target, cost, witness.
- **What it is good for:** the **vocabulary** — names players already know (*Kick the Dog*, *Pet the
  Dog*, *Save the Cat*, *Good Samaritan*, *Honor Among Thieves*, *Even Evil Has Standards*, *Back
  Stab*, *Mercy Kill*, *Shoot the Dog*, *Disproportionate Retribution*, *False Friend*) — and its
  **"playing with a trope"** variations (inverted, subverted, averted …), a ready generator of role
  swaps and near-misses for a trope's edge cases. Its **character-tropes index** and its sub-indexes
  (morality, goodness, evil, bravery, selflessness, loyalty) are where to look.
- ⛔ **The license: CC BY-NC-SA 3.0** (since 2012). The non-commercial clause is incompatible with this
  project, so **no text is copied** — definitions, one-liners or examples. **Names and concepts are
  free** (ideas and short phrases are not copyrightable, and many names predate the site: *Save the
  Cat* is Blake Snyder's, *Good Samaritan* the Bible's). Every definition is our own writing.
  (All The Tropes, a fork under CC BY-SA 4.0, is a commercial-friendly name reference.)
- **Better-structured catalogs, for the act taxonomy:**
  - ⭐ **Thompson's *Motif-Index of Folk-Literature*** — a hierarchical code system whose chapters on
    traits of character (W: kindness, and the unfavorable traits such as greed and cruelty), rewards
    and punishments (Q: kindness rewarded, misdeeds punished), deceptions (K) and society (P) map
    nearly onto the trait axes. *(Chapter codes recalled, not yet checked against the text.)*
  - **Propp's 31 functions** — acts defined by their consequence, with fixed roles; close to our role
    model, narrow to the fairy-tale arc; the quest slate's lineage.
  - **Polti's 36 dramatic situations** — situations with role slots; a coarse source for multi-role
    patterns — the quest-sized end of the catalog.
- **The lean [LEAN]:** take the **act taxonomy from Thompson** (W, Q, K, P), the **multi-role, quest
  end from Propp and Polti**, and **borrow TV Tropes' names** where players already know them, writing
  every definition ourselves.


## 8. Open

- Refining the beat vocabulary (§ 4) — a first cut.
- Motives (§ 3.11): their exact shape; the lounge cast's design conversation; whether they move to a slate of their own beside identity's dossier.
- **The dialogue-number census** — regard numbers authored in dialogue rows are a data smell outside the code ratchet; counted, burned down by build 2.
- Regard's derivation — its cost and whether it is its own build (§ 3.6).
- Witnesses: who could perceive the place, captured at the act — perception, light and concealment
  decide it; the shape of the capture.
- Intent: whether consent and cost are enough to tell a gift from extortion; a fact with no known
  intent fires no trope on the actor's character.
- ~~Where tropes live~~ → § 1a: `morality-commons` at `/morality`. Kept for the record: the mechanism in the kernel; ⭐ the roster in its own optional content pack that no load-bearing pack depends on (§ 3.10) — its name and root open.
- Collusion and Sybil rings pumping generosity — inherited from measurement.md's open flank (§ 4b).
- When the author surfaces must land — before the first trade adopts tropes (§ 4b).
- Whether worldcrafting and governance earn a place in the narrative (§ 3.9).
- The attended-time cap per gap, and how a script's decisions are counted (§ 3.8).
- How a player learns a trope fired — [narration-slate](./narration-slate.md); the chronicle telling
  (§ 3.4) is the first surface.
- Fortune: which happenings with no chooser are plot (a storm that sinks a ship is; a loaf going
  stale is machinery).

## 9. The path **[DECIDED — the owner, 2026-11-24]**

The test (§ 0): **stop the bleeding with a framework trades and jobs adopt as they are designed.**

### Build 1 — the framework, and the bleeding stopped

| wave | what | why build 1 |
|---|---|---|
| **1. the actor and the cause** | in-fiction acts resolve the actor, never the author (harm, death, chattel fixed); no work starts anonymous; ledger rows gain the act id, its cause, and people for accounts | everything stands on who chose, and because of what |
| **2. the exercise record** | the credit call takes the act's **definition**, never a Discipline name; failure and abandonment recorded; the counterparty carried; rope's knots and the medicine operations onto their rows | this is what a trade adopts — it must exist before the next trade |
| **3. beats and the matcher** | the detected beats the roster needs — work · give · exchange · harm · kill · spare · yield · promise · keep · break · aid · provide · abandon · tell (introductions only); asserted beats as rows; look-back by ledger query; writes cite trope and act; tellings by the reading rules | the mechanism, all kernel, no opinion |
| **4. the roster pack** | a new optional pack: the § 6 build-1 roster and the asserted beats; the hand-written writers moved onto it and **deleted** | proves it on real behavior, today's as the regression check |
| **5. the ratchet** | trait, regard and renown writes outside the matcher at **2 named residuals** (the lounge's dialogue effect until motives; the hand-fed bond, which is mechanics), falling to 0; Discipline credit by name at today's count, falling | stops the bleeding — a new trade cannot do it the old way |

Rulings for build 1:

- **Attended time is build 2** — no build-1 trope reads it; the cap and script counting want their
  own pass. Until then diligence and patience read outcomes only.
- **Regard is written as today** — an overwritten number that cannot cite its act — for one build;
  derived regard is build 2. The gap is stated, not hidden.
- **Introductions' regard bump moves to the roster** (*Making an Acquaintance*) — any regard number
  is a reading.

### Build 2

Motives and the lounge cast (§ 3.11) · the author surfaces (§ 5) · attended time as a cost (§ 3.8) · regard derived (§ 3.6) · the knowing
beats, `befall`, `take`/`return`, `flee`, `protect` · the ~100-site credit sweep · collusion (§ 4b).

### Build 2 — carried from build 1's plan (its deferred seams)

- **Durable `provide`, `tell` and asserted beats** — their home is the incident memory derived
  regard needs (§ 3.6). Until then they are the three non-durable seats `NarrativeApi.occurred`
  admits (`BondedMixin`, `BeliefStoreMixin`, `DonationBankMixin`), counted by
  `lint:characterization` (ceiling 3). The blood gift's shortage is a fact only the bank holds —
  giving it a durable home is part of this.
- **Regard that cites its act** — the matcher's `adjustRegard` call is the one to replace; the two
  named residuals (the lounge's dialogue `regard` effect, the hand-fed bond) stay counted.
- **Attended time as price** — `BeatOccurrence` has room for a price; nothing fills attention.
- **The ~90 remaining credit-by-name sites** — `lint:discipline-by-name`'s falling ceiling; per-act
  credit on host kinds (`exercises: { <act>: … }`) is the shape the sweep will need.
- **`take` / `return` / `flee` / `protect` / `discover` / `befall`** — vocabulary entries only when
  their facts exist (a version bump of `Beat.ts` each time).
- **The author surfaces** — *could fire here*, *has fired here*, an `{ actId }` index on the
  ledgers.
- **A census gate for `getActingAuthor` used as an in-fiction actor** — 40 sites remain; build 1
  fixed the three named defects only.
- **Recipe builds as `ExerciseActivity`** — only bleed and transfuse opt in; walking off a craft
  build records nothing until its planners carry their exercise (`ActPlan.exercise`).
- **`occurred`'s `FromMixin` seats** admit any class composing those mixins — retired with the
  seats themselves.
- **The blocking drive's uncovered steps** (build 1 drove 3, 4, 16, 17) — see the MR for which.

## 10. Reuse ledger for the plan (survey 2026-11-24)

| concept | already does it | this build |
|---|---|---|
| trait ledger + write | `Dispositioned.imprintSignature/imprintDeed` → `disposition_events`; `Advancement.creditSignature` grafts `dispositionValence` | **reuse** — tropes write through it |
| regard write | `BeliefStore.adjustRegard/setRegard` | **reuse** |
| renown write | `RenownApi.append` | **reuse** |
| Discipline credit as data | recipes `discipline:`/`difficulty:` (`recordCraftEvidence`); joint rows `competence.discipline` (4 of 14 set); 27 reading rows | **reuse**; knot rows get `competence.discipline: ropework`, Rope.ts:783/:1111 + RopeJack.ts:349 read it |
| act signature shape | `lib/advancement/ActSignature.ts` — a type only, built in code; `dispositionValence` used once (blood) | **retire the valence slot** (§ 3.1); the Discipline half stays, its definition named by the act (§ 3.2) |
| the exercise record | transcripts: owner, discipline, difficulty, outcome, when (`creditSignatureImpl`, Advancement.ts:123) | **generalize** — gains act id, cause, definition, counterparty, finished/abandoned |
| the cause | `causingCommandId`, replanted on deferred roots by `ScheduleApi`; never persisted | **persist** on every ledger row as the act's cause (§ 3.3) |
| the telling | chronicles: deed/claim, template/text, `who[]`, `where` | **reuse** — a closing trope writes its telling (§ 3.4) |
| a pub/sub bus | `api/event.ts` (`EventApi`, in-memory listeners) | ⛔ not for acts (§ 4) |
| actor resolution | `ExecutionContextApi.getActor` (execution-context.ts:738); `captureActor`/`runAsCaptured`; `runRoot` (:1186) allows a null caller, 52 sites, 2 `runRoot(null…)` | **generalize** — `runRoot` refuses with no actor or named system; siblings add sites (organism-biology 5, stream-arrival 1) |
| chokepoints | `postTransaction` (BankingLogic:2245, knows actor); `transferChattel` (Chattel.ts:105, no actor); `inflict`/`die` (ConditionLogic:232/:361, `getActingAuthor` not `getActor`); scheduler end (SchedulerRegistry `endedBy`, no actor); contract `breachClaim`/`fulfillImpl` (ContractLogic:446/:782, no actor) | **instrument** — each fires its act and learns its actor |
| witnesses | combat computes them in the moment (CombatLogic ~5549), discards them | **generalize** — captured once per root's act bundle |
| dialogue effects | `DialogueConversation` `regard` effect (:385); 23 effects in 8 agent rows (15 lounge) | **replace** with a `beat` effect — the clerk and officer in build 1; the lounge and Katie with motives in build 2 |
| hand-written writers to delete | Blood.ts:101/113 + DonationBank.ts:403/413; ContractLogic:472 (dial 15); CombatLogic:5549 (dials −20/+2); Bonded.ts:848; PetController:83 | **move onto tropes**; IntroduceController:138 — plan decides (meeting mechanics vs characterization) |
| ratchet gate pattern | `const CEILING` in script (`check-create-sites.ts:44`, `check-counters.ts:55`, ceiling-0 `check-contribution-keys.ts:38`) | **reuse** — census of `creditDeed`/`creditSignature` with a literal Discipline (~100 today, ceiling = count) and of trait/regard/renown writes outside the trope matcher (ceiling 0) |
| trope / beat / event bus | none | **genuinely new**: beat detectors, trope rows + matcher, `/system/narrative` pack — the act is the existing ledgers plus an id and a cause (§ 3.3), not a new record |
| player reads | `traits`, `chronicle`, `competence`, `standing`, `profile` | **reuse** — show the trope tag |


## Cross-references

The morality engine (§ 1a) and the Compact: [compact-political-science.md](../../compact-political-science.md).

[quest-modeling-slate](../world/quest-modeling-slate.md) and [narration-slate](./narration-slate.md) read their plot work through § 1.

[trait-slate](./trait-slate.md) · [quest-modeling-slate](../world/quest-modeling-slate.md) ·
[narration-slate](./narration-slate.md) · [lineage-slate](../society/lineage-slate.md) § *What the
workplace stands for* · [measurement.md](../../measurement.md) · [advancement.md](../../subsystems/advancement.md)
(the act-signature) · [trait.md](../../subsystems/trait.md) · [accountability.md](../../subsystems/accountability.md)
