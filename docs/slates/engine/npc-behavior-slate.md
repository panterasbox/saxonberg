# NPC behavior / automation slate (working doc)

> **Status: PARTIAL** — the model shipped: `BehavedMixin`'s data-spec
> list, path-resolved re-resolve-per-invocation brains (24 in the kernel
> tree today), cadence + witness triggers, engagement contention, the thin
> `NPC` class → [behavior.md](../../subsystems/behavior.md); the tree
> responder → [npc-dialogue.md](../../subsystems/npc-dialogue.md); the
> personality layer → [trait.md](../../subsystems/trait.md).
> **Left:** ⭐⭐ **a Cast earning a chronicle deed by ACTING** — the gap
> MR !316 left visible: a `canMake` refusal reads the *seeded* band for an
> NPC exactly as it reads a player's, so an NPC with no authored claim is
> refused identically — but **nothing lets an NPC earn its way up**, because
> the by-hand verbs are the only path to a deed and no brain drives them
> (`forceCommand` from a brain act is the seam). The consequence is sharp:
> `Competence.seedRunFor` reaches `expert` and **nothing reaches
> `formidable`**, so the top rung is unoccupied by construction and an
> authored realm's best practitioner is as good as an author can write rather
> than as good as a life can get · the upper rungs of the ladder —
> intent-match, the code-tier
> `scripted-behavior` brain, the LLM brain · the `addressed` and `given`
> triggers · the `guards` brain + the block-substrate seam · reactive
> scenery (`Behaved` on a `Thing`/`Location` host) · archetype behavior
> presets (the combo catalog) · per-slot capacity for multi-limbed bodies ·
> stress as the divergence signal (the `traits-stress` follow-on) · the
> schedule model (derive the crowd, simulate the cast — schedule as
> preference, diegetic failure, the observability boundary, the night
> pulse + staggered hours) · the ambient crowd as prose, not objects · the
> CMS behavior-composition tooling (the spec-list editor, the brain
> palette by tree-walk, the dialogue-tree widget) + its drafts→publish gate
> **Size:** a build

Working slate for **NPC behavior** — the automation layer behind
non-player (and AI-driven) `Character`s. It's the activity framework's first
real consumer, the npc-dialogue responder pattern generalized, and the place
the CMS's composition + the access model's path-resolution all pay off.

The load-bearing decisions:

1. **Uniform emission + swappable brain, on an automation ladder.** An NPC
   *emits* through the normal channels (speak via the dialogue/Scene path,
   move via locomotion, act via the activity framework) — uniform. What
   varies is the **brain** deciding *what* to emit, along a ladder:
   **canned → tree → intent-match → scripted → LLM.** (npc-dialogue's
   swappable-responder pattern, generalized to speak/move/react/defend.)

*(Decisions 2–4 — the `behaviors:` data-spec list on a branch-agnostic
`Behaved`, path-resolved brains with no registry, re-resolve-per-invocation
HMR — shipped → [behavior.md](../../subsystems/behavior.md) § The model,
§ Brains are a module category, § Path resolution + HMR.)*

5. **The ladder = the data/code tiers.** canned/tree/intent brains are
   **data-config** (content-tier, safe); the **scripted** brain's config
   *is* a script (**code-tier**, isolation-gated — the deferred scripting
   tail); the **LLM** brain is generative (special). One model spans all of
   it; the brain-type is the rung, its config-vs-script the tier.

See also:

- [docs/slates/npc-dialogue-slate.md](./npc-dialogue-slate.md) — the
  **speech brains** (tree / intent / LLM responders) this generalizes; the
  "one output, swappable brains" pattern is its core, now applied to all
  behavior. Dialogue content (trees, rules) = data on the NPC; responders =
  the brains.
- [docs/subsystems/activity.md](../../subsystems/activity.md) — the
  **substrate**: `ScheduledEmission` (cadence triggers), `DurativeActivity`,
  `SustainedEngagement` + the **engagement slots** (`body`/`hands`/
  `attention`/`voice`) that **arbitrate concurrent-behavior contention**.
  NPC behavior is its first real consumer (shipped inert in Wave 1).
- [docs/slates/access-slate.md](../platform/access-slate.md) — brains live in
  lease-scoped sandboxes; a scripted brain is untrusted code (the isolation
  concern); path-resolution (not a central registry) is the access-aligned
  grain.
- [docs/slates/cms-slate.md](../platform/cms-slate.md) /
  [authoring-intelligence-slate.md](../platform/authoring-intelligence-slate.md) — the
  behavior editor reuses the content-editor framework (spec-list, the brain
  **reference-picker**, the **dialogue-tree** widget); brains are discovered
  by tree-walk (no registry).
- [docs/standard-model.md](../../standard-model.md) — NPC = `Agent → Character`
  (branch × mixins); an NPC archetype (`Guard`) is a **combo** pre-specced
  with behaviors.
- [docs/slates/collision-slate.md](./collision-slate.md) — **absorbs that
  slate's intentional-blocking concern.** "The guard refuses to let you
  pass" is a **`guards` brain** here (data-configured decision), *not* the
  collision slate's `BlockerBehavior` composed-mixin. The brain emits its
  veto through a small **block-substrate seam** in the locomotion cascade —
  the already-present-but-hollow `'blocked'` gate in
  `LocomotionControllerBase.composeRejection` (the engine already renders a
  source-attributed diegetic refusal; the brain just decides *whether* and
  supplies the *reason*). Defines/consumes that seam when `guards` is built.

---

## Principle

1. **It's all automation** — speak/move/react/defend reduce to one shape.
2. **Uniform emission, swappable brain**, on the canned→…→LLM ladder.
3. **Behavior is data** (a `behaviors:` spec list); **brains are code**
   (path-resolved modules).
4. **Path-resolution, not registries** — drop your own in your sandbox;
   re-resolve per use → HMR for free.
5. **One model spans the ladder** — scripting/LLM are brain-types, not a
   separate system.

---

## The model

### How it maps to the hierarchy (the concrete plumbing)

*Shipped → [behavior.md](../../subsystems/behavior.md) § The model
(`BehaviorSpec`, `BehavedMixin` wiring at `postRegister`, brains as
path-resolved modules). The config "four homes" paragraph is superseded by
the code: a dialogue tree is the `tree-dialogue` spec's inline `config`
blob — no `DialogueTree` Document, no `dialogue_trees` collection →
[npc-dialogue.md](../../subsystems/npc-dialogue.md) § The tree format.*

### The automation ladder (brains by rung and tier)

| Brain (examples) | Rung | Tier |
|---|---|---|
| `idles`, `random-chatter`, `wanders`, `patrols`, `greets`, `reacts` | canned | **data** (config) |
| `tree-dialogue` | tree | **data** (the tree is data/content) |
| `intent-dialogue` | intent-match | **data** (rules/synonyms) |
| `scripted-behavior` | scripted | **code** (config *is* a script — isolation-gated) |
| `llm-brain` | generative | special (deferred) |

The brain-type is the rung; whether its config is data or a script is the
tier. So **scripting is just the `scripted-behavior` brain** (the code-tier
tail), and **LLM is the `llm-brain`** — the same data-spec model
accommodates both. Nothing about NPC behavior is a separate paradigm.

### Brains: path-resolved, lazy-loaded, marker-discovered (no registry)

A brain lives at a path in a scope/sandbox, is **referenced by path** in a
spec, and **re-resolved + lazy-loaded per invocation** (the controller
`clone-per-execution` pattern). Adding one = **drop a marked module at a
path** — no central file. **Discovery without registration:** the editor
palette is a **derived tree-walk** over modules that **self-mark as a brain**
(a base class / exported descriptor / location convention, like `_mixinName`
for mixins), not a registration gate. A brain is usable (path-reference) and
discoverable (tree-walk) the moment it's at a path. Trust is orthogonal —
*who* may write/run a brain is the access/scope/isolation question;
path-resolution governs only *how it's found.*

### It rides substrate we already have

`Behaved` is thin — it wires, it doesn't run:

- **Triggers (when): two sources, not three.** A trigger is **cadence**
  (time → `ScheduledEmission`; default *jittered*, "every 8–12s," so a room
  of NPCs doesn't tick in lockstep) **or event** (something happened → the
  existing class-based `EventApi.on` bus). **State is not a third source —
  it's a guard.** You never poll "is hp low"; you react to the hp-*changed*
  event and check the threshold. "At night" = on cadence, if hour == night.
  And **the guard lives in the brain's code, parameterized by the brain's
  config** — no condition DSL in v1 (the moment a trigger carries
  `when: hp < 0.2 && !inCombat` we've signed up for an expression language).
  A `patrols` brain with an `activeHours` config no-ops outside those hours;
  a `defends` brain reads its hp threshold from config. Conditions are data
  (config) interpreted by code (the brain) — the data-configures-vetted-code
  line again. **Triggers aren't their own extensible vocabulary** — they're a
  thin selector over the event bus: `cadence:Ns` or an event-kind name, with
  friendly aliases (`arrival` / `departure` / `addressed` / `given`) for the
  common ones. The extensibility surface is the **event system** (fire a new
  event class → a brain subscribes to its kind), not a trigger registry.

*(Emission channels, slots as abstract capacity axes, brain-declared
`claims`/`requiresFree`, witness-preempts-cadence — shipped →
[behavior.md](../../subsystems/behavior.md) § Slot contention.)*

### HMR (falls out of path-resolution)

*Shipped → [behavior.md](../../subsystems/behavior.md) § Path resolution + HMR,
§ Dev workflow & isolation.*

### Subclassing happens only for code

- **A new brain** → a new path-resolved **strategy module** (code-tier, one
  module, dropped in a scope).
- **The `scripted-behavior` brain** → custom logic as a script (code-tier,
  isolation).
- **A custom NPC class** with bespoke methods → a `Character` subclass
  (rare; behavior should live in brains/mixins, not subclass methods).
- **A thin archetype/combo class** (`Guard`, `Shopkeeper`) → composes the
  right mixins + ships a default **behavior-spec preset** (the combo
  catalog).

**Never for ordinary NPCs** — a guard, shopkeeper, wandering peasant =
`Character` (or a thin archetype) + **behavior-spec data**. Data =
configure vetted pieces (content-tier); subclass/new-module = need new code
(code-tier). The data-not-code line, again.

### Tooling (reuses the content-editor framework)

The NPC behavior editor = a **spec-list**: each row a **brain path-picker**
(reference-picker + tree-discovery, intelligence-validated) + a **trigger**
selector + a **config form** (schema-driven per brain-type). The one notable
brain-specific widget is the **dialogue-tree editor** (for `tree-dialogue`)
— a graph/tree editor, the NPC analogue of the room's exit-picker.
Everything else is config-forms + the reusable pieces (defaults-aware,
reference-picker). NPC **archetypes** (combos) pre-populate the spec-list.

---

## Worked scenario — building a Guard (content-tier, no code)

Pick the `Guard` archetype (a combo, pre-specced with patrol + challenge
behaviors). Tweak: set the patrol `route` (a reference-picker over rooms),
point `tree-dialogue` at a challenge tree (authored in the tree widget — a
*shared* tree is its own **`Document` in a `dialogue_trees` collection**,
loaded on demand; a tree unique to this one guard would instead stay
**inline**), edit the greet lines. Save → the guard is a domain Template that
references the shared challenge-tree document. Test in the **holodeck**; edit the `patrols` brain's code in your
sandbox → it **hot-reloads** → the holodeck guard's next patrol step uses it,
no re-spawn. Publish the zone (drafts/staging). No class was written —
`Guard` is `Character` + behavior data. Later, a `haggle` behavior nobody's
built → drop a marked brain module **in your source-tree sandbox** (it's
*code*, so it lives on the filesystem, not under `/content/`; lease/isolation
governs running it) → it's instantly path-referenceable and
palette-discoverable.

---

## Traits — the personality layer (the roster)

> **STATUS:** the trait **substrate + jobs 1 & 2** (the roster, the
> derive-on-read ledger/estimator, the demonstrator brain, compatibility →
> regard baseline) **shipped** — see [trait.md](../../subsystems/trait.md).
> This section is retained for the **deferred stress / composure work**
> (job 3, the `traits-stress` follow-on); its open questions below are that
> build's surface.

*The roster shipped — as **19** axes, not ~15 (`candor` and `warmth` added
2026-09-04) → [trait.md](../../subsystems/trait.md) § The roster.*

**What traits do — three jobs:**

1. **Drive behavior** — the brains read traits → behavior (a Gregarious NPC runs
   more chatter; a Brooding one broods).
2. **Set the `regard` baseline** — **trait compatibility** sets the *starting*
   regard between two characters (compatible → high, opposed → low); interaction
   moves it from there. The innate input to the (shipped) regard substrate
   ([belief](../../subsystems/belief.md)) — *why Mara likes Sloane* = compatible
   Reserved/Temperate. Traits → regard → social skills
   ([advancement-slate](../society/advancement-slate.md) § *Sensing the social Subjects*).
3. **Cost divergence as stress** — acting against your nature hurts (below).

### Traits are *competence for dispositions* (the architecture)

*Shipped → [trait.md](../../subsystems/trait.md) § The model — derive-don't-track,
§ The estimator (position on every axis, `TraitBand` unformed → defined →
entrenched, the clamp as inertia).*

### Stress — the divergence signal (one mechanism, two thresholds)

Stress and trait-drift **read the same signal** (an act's disposition-valence vs.
your *current* disposition) at two timescales: **instant divergence → stress**
(you acted against your nature); **accumulated → trait drift** (you become what
you repeatedly do). One instrumented signal, not two mechanisms.

Stress rides shipped substrate: a **composure / equanimity reserve** (the
[Reserve](../../subsystems/reserve.md) substrate) that **drains** on
trait-divergent acts and **refills** by acting *in* character + **coping** — and
the prime coping venue is **the bar** (drink + socialize + the third place;
belonging refills composure — the SDT relatedness payoff; *this is the bar's
social function*). Floored composure → a **break condition** via the conditions
cascade — *the same pattern metabolism uses* (floored endurance → collapse). The
break is **transient on the flagship** (a *frazzled* deficit you climb out of —
no permanent scar, respect-time), **permanent on a roguelike distro** (a vice
trait). Cope-drinking carries an honest, un-preachy tradeoff: relief now, but
BAC/hangover + habitual reliance builds **tolerance** → the *Gluttonous* spiral.
For **players** it's **opt-in pressure, never a wall** — you can always act
against type (transient stress), and acting *in* type *relieves* it: a soft
incentive to roleplay, never a punishment.

**Open:** the break's exact consequence (a *frazzled* condition vs. a forced
coping-*behavior*); how deep to run the cope-drinking → tolerance spiral; the
**mechanism** (where the disposition-ledger + derived trait live — a mixin? the
same store as competence? — and the compatibility → regard computation); the
numbers. (The *chosen-vs-earned* fork is **resolved: earned/derived**, not
chosen.) **Prototyped on the bar cast** (Mara/Remy/Sloane/Augie/Dave —
[daves-bar-slate](../world/daves-bar-slate.md)).

---

## Open questions

*(Q1–Q3 resolved and shipped: the trigger alias table →
[behavior.md](../../subsystems/behavior.md) § Triggers; the brain marker
shipped as a named class-expression with statics, not a descriptor object →
§ Brains are a module category; Q3's shared-tree `Document` collection was
superseded by the inline `config` blob →
[npc-dialogue.md](../../subsystems/npc-dialogue.md) § The tree format.)*

4. **The `scripted-behavior` brain** — its shape + the isolation dependency
   (the scripting tail; deferred with host isolation).
5. **Engagement-slot mapping per brain** — *resolved.* Slots are **abstract
   capacity axes** (`body`/`hands`/`attention`/`voice`), same four for every
   agent, decoupled from anatomy (absent affordance → trivially-free slot);
   non-agent hosts have none. Each brain **declares `claims` + `requiresFree`**
   in its descriptor (not author-set); cross-slot yielding rides
   `requiresFree` + `preconditions-changed`. **Default policy:
   event-triggered preempts cadence-triggered**; explicit priorities only if
   needed. Remaining sub-questions: per-slot **capacity** for multi-limbed
   bodies (deferred); the exact `claims`/`requiresFree` table for the v1 brain
   set.
6. **Host scope** — *resolved: `Behaved` is branch-agnostic* (Character =
   rich consumer; Thing/Location = thin "reactive scenery" consumer). Open
   sub-question: do automated behaviors ever apply to **Avatars**
   (auto-actions)? *Lean: no — Avatars are player-driven; `Behaved` is for
   authored/automated hosts.*
7. **LLM brain** — when it lands + its contract (npc-dialogue's deferred
   front-end, generalized).

---

## Build order

**Wave 1 — `Behaved` + the canned brains + wiring.** The `Behaved` mixin
(reads `behaviors:`, path-resolves + re-resolves brains, wires to substrate);
the canned brains (`idles` — a cadence sampler over a *mixed* emission pool
(emotes + verbs + sequences), surfaced by Gus's idle business;
`random-chatter`, `wanders`, `patrols`, `greets`, `reacts`) as path-resolved
modules; cadence + event triggers; engagement-slot contention. The behavior spec-list editor + brain path-picker.

**Wave 2 — dialogue brains + the tree widget.** `tree-dialogue` /
`intent-dialogue` brains (consuming npc-dialogue's responders); the
**dialogue-tree editor** widget; trees as referenced content templates.

**Wave 3+ — the tail.** The `scripted-behavior` brain (the scripting tier —
gated on host isolation); the `llm-brain`; state-triggers; richer
coordination; the `guards` brain (absorbs collision-slate's intentional
blocking; defines the block-substrate seam in the locomotion cascade — the
hollow `'blocked'` gate); combat/defend brains (RPG-deferred).

---

## What this slate does NOT cover

- **The dialogue *responders* internals** → [npc-dialogue-slate.md](./npc-dialogue-slate.md);
  consumed as the speech brains.
- **The activity/engagement substrate** → [activity.md](../../subsystems/activity.md);
  consumed for triggers + coordination.
- **Scripting itself** (the general code-tier behavior + the sandbox/
  isolation) → the deferred scripting work + [access-slate.md](../platform/access-slate.md);
  here it's just the `scripted-behavior` brain-type the model accommodates.
- **Combat / defend mechanics** — RPG / game-phase; a `defends` brain is a
  placeholder until those mechanics exist.
- **The CMS framework + composition** → [cms-slate.md](../platform/cms-slate.md); the
  behavior editor is an instance of it.
- **NPC species/body/appearance** — the "basic half" (race subsystem +
  the Thing-editor pattern); this slate is the *behavior* half.

---

## NPC schedules — derive the crowd, simulate the cast (2026-07-31)

**Captured out of the innkeeper pass**
([insurance-slate § the innkeeper](../society/insurance-slate.md)), which came
out **conditional on this**: *the inn is a real vocation iff the world
has a rhythm.* This is the rhythm — and it is far cheaper than it
sounds, because most of it already ships.

### ⭐⭐⭐ A schedule is a claim about POPULATION, not about individuals

The naive build gives every NPC a timetable and walks them around:
expensive, fragile, and exactly how Radiant-AI-style schedules break.

But look at what is actually wanted — **shops shut, streets empty, the
watch out, the inn busy.** *None of that requires Gus to walk home.* It
requires **the aggregate to change.**

> **Derive the crowd; simulate the cast.**

Which is the standing rule that **NPCs are expensive carves** — you
cannot afford everyone and you do not need to.

### ⭐⭐⭐⭐ And the schedule already exists: it is the SHIFT ROSTER

*Shipped → [behavior.md](../../subsystems/behavior.md) § The canned brains
(`shifts`: presence is a consequence of roster state, not a clock read;
opening hours are a rostering choice).*

### ⭐⭐⭐ The ambient crowd is PROSE, not objects

The shipped room-spec doctrine already says it: **prose for bulk, Stuff
for few, NPCs for a full session.** A busy common room is **described**
as busy; the people you can talk to are the carved handful.

**And ProseApi can read the clock**, so **a room's description varying
by hour is nearly free** — a very cheap way to make the world feel like
it has a rhythm, with no simulation behind it.

### The cast, and why it will not break

Named NPCs get real schedules and *are* seen in transit. Three rules:

- ⭐ **The schedule is a PREFERENCE, not a command.** Brains are
  strategies, not scripts — an NPC *wants* to be home by dark and
  **copes** if it cannot.
- ⭐ **Failure is diegetic.** One who cannot get home **sleeps in the
  stable.** Content, not an error.
- ⭐⭐⭐ **OBSERVABILITY IS THE OPTIMIZATION BOUNDARY** — if nobody can
  perceive a transition, do not simulate it; move them.

> **Third instance of that principle today**, after the **governance
> sweep** (a backstop for what nobody watched) and the **emission
> model** (compute at the query point). Worth holding as a general rule:
> **simulate what someone can see; derive the rest.**

⚠ Note the boundary: this is **not** a license to fork the movement
path. The freight rule — *the journey issues the same `traverse` a
player would* — governs **observed** motion. Snapping an **unobserved**
NPC is an observability optimization, and the two must not be confused.

### ⭐⭐⭐ Night's gameplay is three shipped systems intersecting

**Nobody has to design "night gameplay."** It falls out of:

| System | Contribution |
|---|---|
| **light** | genuinely darker, per-viewer, via `signalAt` |
| **concealment** | viewer-aware, so stealth genuinely works better |
| **schedules** | **fewer witnesses on the street** |

**Darker, harder to see, and nobody watching** — a crime window nobody
authored, and it makes concealment matter at a specific **time** rather
than only in specific **places**.

### ⚠ The 12× clock changes the framing — and adds a tuning risk

At 12× a game day is **~2 real hours**, so night comes round roughly
hourly.

> **Night is a PULSE, not a demographic.** Everyone experiences it,
> every session.

That is **stronger** demand for the inn than *"people who play at odd
hours"* — but it introduces a real risk: **if everything shuts for an
hour of real time every two hours, that is simply annoying.**

Three mitigations, and the third closes the loop:

1. **stagger the hours** — not everything closes at once;
2. **essential services stay open** — the ones a player cannot route
   around;
3. ⭐ **the inn is the always-open fallback** — so **the innkeeper is
   justified from the TUNING side as well as the fiction side.** It
   exists because the world needs somewhere that never closes.

---

## ⭐⭐ The census of 2026-12-22, and the routines conversation **[IN DESIGN — the owner]**

The owner: *"I have reviewed very little brain code, most of the time if I see an npc brain I just greenlight it. I
have no idea if any of these routines are any good … the bar still feels off. We want the staff to spark
conversations and fill the void but step back if players are already interacting. and each of these npcs has their
own little story they're living out as the protagonist … I'm very interested to know what can be expressed as data
and what's pure code … bathroom is something pretty much every npc in the game is gonna need … find ways to exercise
traits."*

A read-only census (an agent pass, key claims spot-checked in `Behaved.ts`, `idles.ts`, `converses.ts`):

**What a brain is.**
- **Spec is data, brain is code.** A row lists `{brain, trigger, config}`. 28 kernel brains and 42 pack brains.
- **One deliberation beat per agent** (20 s watched, 120 s unwatched) picks one winner. It ranks by urgency band, then
  breaks ties by TaskKind (`threat > body > work > social > filler`).
- **Brains act through the literal player verbs.** Each claims body slots (hands, voice, attention).

**Data versus code.**
- Config is data: places, lines, pools, thresholds on some brains.
- Code: every brain's logic and sequencing, every `because` line, the need thresholds and order (`fends`), the threat
  heuristic (`enforces`), triage (`nurses`).
- **The trade brains are long imperative scripts** (`cellars`, `restocks`, `hauls` and `refines` run 530–590 lines
  each). Routines are code, not data.

**Categories found.**
- **Universal:** `fends` (cold, thirst, hunger, sleep), the only needs model. There is no bladder; the restroom is
  decided in the lounge slate but not built. There is no social, boredom or work-fatigue need.
- **Occupational:** the large majority, about 45 brains.
- **Venue:** 1 (`crossing-ritual`).
- **Social:** idles, random-chatter, converses, greets, introduces, reacts, remarks, tree-dialogue, frequents, follows.
- **Narrative:** **none.** Tropes write traits; they drive no behavior.

**Composition.**
- Rows inherit and override `behaviors:` entry by entry. Seats lend `duties:`.
- **No brain calls another.** Coordination goes only through world state or engine seams.
- **No routine within a day exists.** The roster and `frequents` give weekly hours; sleep comes from the body. Nothing
  orders an NPC's day.

**Traits: 14 of 19 inert.** Only `converses` reads a trait (sociability). Equanimity reads sociability and boldness;
four dialogue guards read one axis each. Ambition, generosity, humility, patience, temperance, trust, compassion,
forgiveness, constancy, fairness, worldview, curiosity, candor and warmth drive nothing, though the bar rows author
several. **The trait→regard baseline (`regardBaselineToward`, `compatibilityWith`) has no production caller.**

**Why the bar feels off:**
1. **Talk makes the staff talk more.** Any perceived `speech.` frame wakes every NPC's beat after a 3-second debounce
   (`Behaved.ts:842`), which appears to bypass the 60-second ambient floor. Players talking to each other draws more
   NPC chatter, not less, and NPC speech likely cascades NPC to NPC (not traced).
2. **There is no step-back.** Nothing reads recent player speech, room activity or who is addressing whom. The only
   quiet is an NPC's own `talk` conversation holding its voice.
3. **Three chatter brains with constant urgency.** `converses` (social) strictly outranks `idles` and `random-chatter`
   (filler), so on three staff the idle pools never run. The pools have no repeat-avoidance, though the doc claims
   they do.
4. **Every arrival is greeted by every staff member.** `greets` keeps no "already greeted" memory, and off-shift
   staff greet too (issue #61). The lounge slate's once-only first-waking greeting is not built.
5. **The budget is broken:** about one line per NPC per minute, so 4–5 a minute from the staff, against a documented
   room budget of about 1, ceiling 2.

**Unused brains:** `wanders`, `patrols`. **Doc drift:** behavior.md still describes cadence pacing and repeat-avoidance.

### The conversation, in order (proposed)

1. **What a routine is**: needs, duties, desires and a day, as data where possible. Categories: universal (a body),
   occupational (a seat), venue, social, narrative.
2. **Social presence at the bar**: sparking conversation, filling silence, stepping back when players talk. A room
   budget and a sense of who is talking.
3. **Traits that drive behavior**: each axis given work.
4. **NPCs as protagonists of their own small stories**, and how players take part.
5. **Tolla's routine**, built from 1–4.

### ⭐⭐⭐ Acts and words, and focus as attention (2026-12-22) **[DECIDED — the owner: "yes to all three"]**

The owner: *"we need to separate acts and words here. dialogue trees are where you do most of your talking with NPCs
… conversation is purely information … whereas actual actions, mixing a drink, whatever, those are meant to be
spectacle. and they're mechanical too … but that said, do we want to narrate every mixed drink to the room?"* And on
the shipped `$focus`: *"if we wanted to actually bring such a thing to the foreground of the experience so you're
always very aware of one specific MQL resultset that you're 'focused' on and therefore subscribe to whatever it emits.
so you can watch the bartender mix drinks if you want, or just tune it out."*

| | words | acts |
|---|---|---|
| what they carry | information | spectacle and real state change |
| who starts them | **the player**: asks and chooses (pull) | **the world**: the NPC does its work, watched or not (push) |
| the vehicle | dialogue trees (`talk`) | the literal verbs |

1. **An NPC's unprompted output is mostly acts, not words.**
   - Words live where the player pulls them, in dialogue.
   - **"Sparking a conversation" is an act that invites**: Tolla sets a coaster in front of you, Jory nods at the empty
     stool, Wren slides a water over unasked. It is one quiet line that costs a room of talking players nothing and asks
     for no answer. Answering it is a `talk`, and the tree carries the information.
   - Unprompted speech shrinks to short barks (*"Last call."*) and the rare line truly meant for the room.
   - This retires the idle line pools and chatter as the bar's voice (the census, above).
2. **Acts are tiered by focus; speech is not.**
   - **What you are focused on, you get in full**: every step of the drink (the two taps, the measure, the shake, the
     strain, the garnish).
   - **Everything else in the room arrives as a summary, or not at all.** A routine act by someone you are not watching
     collapses to one line (*"Tolla makes a drink"*). The most routine reach the room only when they change something
     you care about (your drink arrives).
   - **Speech reaches everyone in the room**, because that is what saying something aloud means.
   - The room stops being one firehose, and the room budget gets easier: detail goes only to watchers.
3. **Focus changes only by your own aimed acts**: `look`, `talk`, `focus`, and ordering (which focuses you on whoever
   makes it). **Never implicitly.** The prompt shows it (`{{ focus }}>` ships), and the client may show it as a small
   live card (the card surface already scopes live cards to attention). Moving rooms resets it to `~here`, as today.

**What ships to build on:**
- the per-session focus (`FocusedMixin`, `$focus`, the `focus` verb, inspection verbs drilling it;
  [mql-grammar.md](../../mql-grammar.md) § Scope and focus);
- live MQL subscriptions ([mql-subscription.md](../../subsystems/mql-subscription.md));
- attention-scoped live cards ([card-surface.md](../../subsystems/card-surface.md));
- the witness audience tag on scenes ([messaging.md](../../subsystems/messaging.md)).

**New:** the narration tier (full to focused viewers, summary or silence to the rest), and the invitation act as a
kind of brain output.

### ⭐⭐⭐ Routines: what other games do, and the architecture we chose (2026-12-22) **[DECIDED in shape — the owner: "this sounds good if you can make it work. I'd need to see it running but that's why we're starting with just one place, Dave's Bar"]**

**What other games do** (published sources are mostly secondary; Versu's is the one design paper):

| family | games | lesson for us |
|---|---|---|
| triggers and random lines | MUD mobprogs: `greet_prog`, `speech_prog`, `rand_prog` | our social brains are mobprogs, and our speech cascade is the classic `speech_prog` loop |
| event→action rows | MMO emulators' SmartAI (one row, one event, one action, chained) | data rows let many hands author many NPCs; MMOs keep NPCs shallow on purpose, because the living world is the players |
| authored schedules | Ultima V–VII, Stardew Valley, Majora's Mask | routines make a world credible; general routines for a class are cheaper than per-NPC ones; the offscreen-teleport cheat; **the schedule is the story**, joined by being there at the right time and standing |
| goals matched to resources | Oblivion's Radiant AI | unbounded freedom became chaos and was dialed back; improvements grew invisible |
| needs answered by smart objects | The Sims | objects advertise what they satisfy, so behavior extends by adding objects; autonomy so good the player was worse than autopilot (⚠ players stay players) |
| needs from personality | Dwarf Fortress, RimWorld | facets and values make needs; memories reshape personality; many facets are still inert; pawns pull work by priority |
| **social practices** | Versu (Evans & Short) | **practices** are recurring situations with roles any character fills; they offer actions and never control; characters are judged on how they perform their role |

**Automation has four places to come in.** We take three:
- **authoring:** behavior as data;
- **the world running itself**, bounded by honest costs;
- **delegated work.**

We refuse the fourth: **a player's own character running unattended**, because players stay players.

**msh is the one language of routines and standing instructions:**
- an NPC activity is a msh script of literal verbs;
- a player who hires someone (NPC or player) hands them standing instructions in the same language;
- the verbs are the players' own, so a working NPC teaches the job.

**The four lenders, mapped to systems:**

| category | its system |
|---|---|
| universal | physiology (the body) |
| occupational | the economy (the seat) |
| narrative | morality and narrative (the person's story) |
| **venue** | **the place** (structure, locality, navigation, **stewardship**) |

**A venue is a practice: the roles, offered actions and norms a place keeps, written by whoever holds the place.** It is
universal in reach (everyone is always somewhere) and particular in content.

**The architecture:**
1. **Activities are data rows**: what each satisfies, where, the times it prefers, and a msh script. Each is lent by the
   body, the seat, the place or the story.
2. **Places offer their activities** (Sims advertisements), **organized as practices** with roles and norms (Versu),
   authored by the place's holder.
3. **The beat picks among what is offered**, weighted by needs, duties, desires and traits.
4. **How a role is performed writes regard and trait evidence**, judged by the practice's norms, for NPCs and players
   alike. This is where traits get exercised.
5. **Story activities are gated by state and regard** (Stardew's heart events). A player takes part in an NPC's story by
   being there, at the right moment, with the right standing.

⭐ **Proved at Dave's Bar first.** The owner: *"I'd need to see it running but that's why we're starting with just one
place, Dave's Bar, and detailing it before we do content en masse."* The bar's practice, its staff's activities and
Tolla's routine are designed in full before any of it is generalized.

### ⭐⭐ Exceptional events are collisions, not authored events (2026-12-22) **[DECIDED — the owner: "yes to all three"]**

The owner: *"one exceptional event could be she can't stay late one day. and for about 10-15 game minutes, Dave comes
out and tends bar until the next shift starts. this is its own scene and I only know it can happen but I don't know it
does happen … it affects Tolla and Dave's stories, why can't Tolla stay? And Dave tending bar? I wish I was there to
see that."*

1. **An exceptional event is a collision of state.** Nothing anywhere says *"some day, Tolla leaves early."*
   - **A person's story carries pressures that rise**: something offstage that matters (for Tolla perhaps the clerk, a
     message from Ninefold, First Cut). Each is a story activity whose urgency can grow, as a need's does.
   - **Most days duty wins.**
   - **One day a pressure tops duty at the moment the relief is late**, and the beat picks the unusual winner.
   - **Never a draw**: it comes from state at that moment ([uncertainty.md](../../uncertainty.md)). Rarity is how
     rarely two things line up.
   - ⭐ **Authors write pressures, not events.** The storyteller seeds possibilities; the simulation decides whether one
     happens.
2. **The cover is a scene of its own**, out of the shipped proprietor-cover rule (the proprietor steps behind an empty
   rail when someone orders; [employment.md](../../subsystems/employment.md) § Cover, on demand).
   - Same set and practice, a different cast. It begins when the bartender leaves with no relief and ends at the
     handoff when the relief arrives.
   - Narrated in the coverer's own style. Dave is an expert who has not poured in years: the towel comes off his
     shoulder at last, and maybe the voice he swears he has retired.
   - It writes its own scene record ([stage-and-simulation-slate](../world/stage-and-simulation-slate.md) § How a scene
     is expressed). A rare scene is recognizable by its cast.
3. **A rare scene leaves an afterglow**, so the place remembers it:
   - **witnesses** see it whether focused or not, because it is anything but routine;
   - **a chronicle deed** for the coverer (*"Tended the rail for twelve minutes"*);
   - **staff dialogue gated on the scene having happened** (*"I heard Dave was behind the bar?"*), told in each
     teller's own way;
   - **a new layer for the one who left**: *why couldn't she stay?* The answer is the pressure that won, told only to
     those she trusts.

The event feeds three stories at once (the one who left, the one who covered, the one who was late) and becomes the
bar's lore. **What pulls Tolla away is a story question, left open** until her pressures are written.

### ⭐⭐⭐ A story's pressure: open threads (2026-12-22) **[DECIDED — the owner: "your calls here are good ones and I like that we're borrowing from a few different systems, that's very on brand for our architecture"]**

The owner's frame: *"the simulation exists to create narratives. narratives exist to carry moral weight. and the
compact exists to keep the simulation and the narratives it creates in moral agreement. so a story's pressure is moral,
it's political, it's a lot of things all pushing together in one direction or another."* The Compact's hand is already
on it: consumer standing is minted by tropes through the Standing Act's Schedule C, so the law decides which narratives
earn standing.

Four options were weighed:

| option | prior art | strengths | weaknesses |
|---|---|---|---|
| A. clocks | Blades in the Dark, Apocalypse World's fronts | very legible in text, easy to author | someone writes each clock's advance rule; it does not scale |
| B. storylets | Fallen London's quality-based narrative, Emily Short's storylets, Valve's salience dialogue | modular, many authors, transparent | *available* is not *pressing* |
| C. a director | Façade's drama manager, RimWorld's storytellers, Left 4 Dead's AI Director | dramatic pacing | an unseen hand deciding what happens to people; a pen with no name |
| **D. unfinished tropes** | ours | **derived, not authored per character; natively multiplayer; legible; the moral weight sits in the roster and the law** | the matcher must know a partly matched trope; the roster must be rich |

**Decided:**
1. **D is the engine, A the display, B the authoring, and there is no anonymous C.**
   - **An open thread is a partly matched trope.** Some steps have happened and the cast is half-bound. Its pull (the
     Zeigarnik effect; Chekhov's gun) is a pressure on the cast toward the next step, weighted by their traits. It ends
     when the closing step happens (the trope fires) or a `never` step kills it.
   - **An open thread reads like a progress clock**, spoiler-gated by each player's appetite.
   - **Authored scenes and dialogue (storylets) become available at a thread's stage.** Authors write moments; threads decide
     when they are possible.
   - **Pacing comes from pressures colliding** (exceptional events). A director, if one ever exists, is a named,
     accountable pen.
2. **Backstories are seeded beats**, so characters start the game partway through their threads. Tolla's betrothal is a
   `promise`, her intended's false count a `break`, the token unfinished. The dossier already seeds evidence.
3. **Players fill open roles in an NPC's threads by doing the steps**, not by accepting a quest.

**Owed:** the matcher's partial match (an open thread as state).

⚠ *Vocabulary corrected the same day: what this section first called an "open arc" is a **thread** (a trope in
progress). An **arc** is several tropes working together (below).*

**Quests, raised and not yet designed.** The owner: *"what I like about quests is they give you a way to package
narratives. a good quest log is essential in most open world games and I don't think we have one yet. that should
concern us."* The cherished reference is **EotL's Snipe Hunt in Gnomelands**: *"if there were no quest concept I
dunno if it'd be the same."* The lean: **a quest is a packaged arc** (an authored set of storylets around one trope),
and **a quest log is derived**: the open threads you hold a role in, and the contracts you hold.

### ⭐⭐⭐ Beats, tropes, threads, arcs, quests, and the quest log (2026-12-22) **[DECIDED — the owner]**

The owner: *"my understanding of arcs was that they were multiple tropes working together in concert to tell one larger
narrative."* The EotL source confirms it: the Snipe Hunt (Gnomelands, Malifax, 1993) is several tropes in concert. The
ogre's cure opens the hint; the hunt has a tool, a decoy (the snark) and a cage; the wished-for gift ends it.

| level | what it is | example |
|---|---|---|
| **beat** | a descriptive unit read off the ledgers | `give`, `promise`, `break`, `aid` |
| **trope** | a pattern of beats with a cast: one small story | *the broken promise*, *the wished-for gift*, *the cure* |
| **thread** | **a trope in progress**: partly matched, its cast half bound. Chekhov's gun is an open thread | Tolla's betrothal: promised, broken, the token unfinished |
| **arc** | **tropes working together to tell one larger narrative**, where the moral of the story lives | *Tolla's healing*: the broken promise, the taken heirloom, the heir to the count, the lamp |
| **quest** | **an authored package**: an arc, its hand-placed storylets, its cast | *Flaxena's Snipe Hunt* |

**Each level is a pattern over the one below.**
- A trope is a pattern over beats (the shipped matcher).
- **An arc is a pattern over tropes**: which tropes, in what order, with which shared cast, and what one trope's close
  opens. Act cause chains help say which belong together.
- So **arcs can emerge**: a roster arc (*the fall and the redemption*) can match tropes that happened with no author, the
  way RimWorld and Crusader Kings stories feel like arcs.
- **A quest is an arc an author has prepared.** Authorship is what made the Snipe Hunt cherished (every clue
  hand-placed). The simulation supplies the physics, the economy, the alternative endings (*the gilded cage* or *set
  free*) and the pedagogy (the snark taught by identification).

**Pressure works at both levels.** An open thread pulls its cast toward its next beat. An open arc pulls toward its next
trope: the long-range pull.

**The quest log is derived.** It lists the arcs you hold a role in, with their threads inside:
- **a packaged arc (a quest)** shows the package's title and framing, with its threads as clocks:
  > **Flaxena's Snipe Hunt** · ✓ *the cure* · ■■□□ *the hunt* · □□□□ *the wished-for gift*
- **an emergent arc** shows the roster arc's own telling;
- **loose threads** belong to no arc yet (*a promise you made to Jory is still open*), and may later turn out to be part
  of one.

**States are per role, and the story is the world's:**
- **active**, **dormant**, **abandoned** are yours. **Abandoning is a recorded beat** (`abandon`), which tropes can read,
  and the story goes on without you: someone else can take the role.
- **completed** and **failed** (a `never` step closed it) are the story's.

**What you see** is a thread once you have **witnessed one of its steps**; more at a higher spoiler appetite. You may
also **follow** a story you are not cast in (Jory and the *Merrow*), in a following section, watched and not held.

### ⭐⭐⭐ Disclosure: own spoilers, instrument them, never prohibit (2026-12-22) **[DECIDED — the owner: "yes to all four"]**

The owner: *"we need to figure out exactly how much information we want to disclose to the player about their quests in
progress, or even undiscovered quests … each content author may have their own opinions … this game's philosophy behind
spoilers is to own them and instrument them to the best of our ability rather than prohibition. so there's interested
parties in the labor and consumer ends both and they both need to be compatible."* Built on the wiki's reveal model
([wiki.md](../../subsystems/wiki.md) § The reveal model: capability deletes, appetite tags, epistemics is separate).

1. **Three layers, with the engine as the gate:**
   - **What your character knows is the baseline**, shown openly: the thread steps you witnessed and the storylets you
     heard (the belief system and `tell` beats are its substrate).
   - **The author writes a disclosure ladder** (the labor side). For each element of a package (a thread, a step, a
     storylet, an ending), the hint at each level. The Snipe Hunt's *hunt*:
     - 0: *Flaxena wants something.*
     - 1: *She wants a live snipe; they're hard to catch.*
     - 2: *Someone in town knows the trick; the ogre has heard of it.*
     - 3: *A mechanical spider wraps it in wire; you'll need a cage, kept closed.*
     How it is revealed is the author's craft, credited.
   - **The player sets an appetite** (the consumer side): how far beyond their character's knowledge they want to see.
     What lies below it comes tagged and folded: one click, never a wall.
   - The engine enforces only the **max rule** (an element is as hidden as its most hidden container) and keeps
     *earned only* from leaking.
2. **"Earned only" is an author's right.** A twist ending no appetite reveals, only living it. **Its existence is always
   disclosed** (*"This story has an ending you can only earn"*): the world publishes data and withholds explanation
   ([uncertainty.md](../../uncertainty.md)).
3. **Undiscovered stories:**
   - **low appetite:** nothing until you witness a step;
   - **higher appetite:** a tease at the author's level 0 (*"Something in Gnomelands wants a snipe"*) and a count of
     the stories here you have not found;
   - an author may declare a package **discover only**: no tease at any appetite, though it still counts in the totals.
   - **Emergent stories:** whoever writes a roster trope or arc writes its ladder too, once, for every instance.
4. **Instrumented:**
   - **for authors**, in aggregate: where players stall (a clock that stops), which rung they unfold to get unstuck, how
     many earned an ending versus looked;
   - **for players**, a private mirror of what they unfolded;
   - **never a public score** ([measurement.md](../../measurement.md));
   - player-written guides are labor too, credited, and the wiki's reveal model tags them by level.

**Authors decide how things are revealed; players decide how far they go, within what authors offer. Neither overrides
the other.**

### ⭐⭐⭐ The arc, worked through: *The Coat* (2026-12-26) **[DECIDED: the owner, "he sells it, that feels true, write it down"]**

⛔ **Played out in the test harness, never on Market Street** (the owner, 2026-12-26: Market Street supports the bar and
lounge, *"that's its only job"*; ideas are tried in the test harness). It adds no content to the launch world.

The first arc designed end to end, chosen because it starts with an ordinary kindness and exercises an arc, a quest and a scripture at once ([faith-slate](../society/faith-slate.md) § *A religion
is a library of stories*).

**The question it asks: was it still a gift once you wanted something for it?**

1. **The cold night.** On a street in the test world, a man blows on his hands. He asks for nothing. The player may give him a coat,
   buy him soup, or walk past; walking past is never held against them. Giving the coat closes *The Gift* (ships) and
   opens the arc.
2. **The story gets out.** Days later an old woman tells it wrong to a room: the giver gave their *only* coat and
   walked home in the snow. The giver may **set it straight**, **let it stand**, or **take the credit** and improve it.
3. **What became of the coat.** The man hears the story too, and the street now knows him as the man who needed a coat.
   - ⭐ **By default he sells it.** He needed the money more than the coat; the player decides what they think of him.
     If the giver took the credit, he also will not look at them.
   - **It comes back.** On his feet again, he returns it; the giver takes it or does not.
   - **It goes on.** It turns up on somebody colder than he was.

**The same arc as scripture**, three invented faiths, each sure of the right ending (examples, not canon): *a gift with a
name on it is a purchase* (stay quiet) · *the coat belongs to whoever is coldest* (pass it on) · *a gift is a debt* (it
should come home).

**In the log:**
> **The Coat** · ✓ *the gift* · ✓ *the tall tale* · □ *what became of it*

**How a story goes wrong.** A story has parts: who, what, where, why, how much. **Each teller changes one, and their
traits pick which; no dice** ([uncertainty.md](../../uncertainty.md)). The ledger never changes, and a retelling can
never invent a crime.

**What it needs:**
- **rows:** about five small tropes (the tall tale, setting it straight, taking the credit, passing it on, selling the
  gift), two `Cast` characters (the matcher writes nothing onto an `Extra`) and their scenes, as test fixtures;
- **code:** a wider `tell` (it ships, but fires only for introducing oneself), NPCs who remember and repeat a story (the
  tropes slate's incident memory), and the arc matcher;
- **without the authored parts**, a coat passed between players could still reach most of the endings.

### The arc as one object with three uses (2026-12-26) **[PROPOSED with *The Coat*; not ruled separately]**

| | what it is |
|---|---|
| **arc** | tropes in order, sharing a cast, with more than one ending |
| **quest** | an arc plus staging: places, people, clues, the disclosure ladder |
| **scripture** | an arc plus a faith's telling; no staging needed |

1. An arc opens when its first trope closes for somebody. A quest may also be opened by a person or a place.
2. Each trope that closes makes the next ones possible and never forces them.
3. The ending is whichever trope closes it.
4. A quiet arc goes dormant, so the log stays short.
5. An arc pays nothing itself: its tropes already write, and paid work stays with contracts.

### ⭐⭐⭐ Three jobs: noticing, doing, choosing (2026-12-27) **[DECIDED — the owner: "yeah swap the chooser, write it down"]**

The owner: *"we're trying to come up with a process for designing anyone, not just these two people … dave isn't 1 thing
he's dozens of things and many of those he shares with other NPCs that may themselves live halfway across the game
universe."* And: *"I would think we want many small brains not one big brain regulating multiple needs … everything is
composed out of smaller bits and we have a lot of taxonomies and path addressed resources. I dont know why brains should
be any different."*

What we call a brain has been three jobs at once:

| job | how many | what it does |
|---|---|---|
| **noticing** | many and tiny, one per thing noticed (the dark, a tune, a full bladder, a stranger) | says *this bothers me, and this much*. Never acts |
| **doing** | small and shared (find a light, step outside, call for help) | acts, by the verbs a player has. Any notice may call on it |
| **choosing** | **one per person** | takes everything noticed and what could be done about it, and picks |

- ⭐ **The rule for splitting:** if it notices something different, it is a different piece; if only the person is
  different, it is the same piece with a different setting. There is no "Tolla in the dark".
- **How much it matters** is read from the person: body, traits, upbringing, seat, taste. A person's own way of doing it is
  usually blank.
- **They are addressed like everything else**, so a pack ships its own (noticing a storm at sea) and any NPC may take it.
- **A piece sleeps until what it notices changes**, so many small pieces do not mean everyone checking everything.
- ⛔ **Never one subject per venue.** The owner: *"I dont want to build 'music at the bar' I want to build 'music'."*

⭐⭐ **The LLM replaces the chooser, and only the chooser.** The owner: *"we want to be able to pull out a 'dumb' brain and
replace it with a 'smart' brain and have all our systems interoperate still. LLM usage is something that will scale
according to pricing and costs so we have to be able to turn it up or turn it down whenever we need."* The dumb chooser
takes the list and picks what presses hardest; the smart one takes **the same list**, picks from it, and may word the line
that goes with it. It cannot do what is not on the list. Dial: off · only close calls, or when a player is talking to them
· always, for main characters · and out of money it falls back to dumb mid-shift. **Supersedes** the LLM as one more brain
in the pile (the `llm-brain` rung above).

**Players get the same pieces.** For an NPC the chooser picks; a player is told (*"You can't see your hands."*) and picks
for themselves.

**Designing a person** is then: what they are and where raised (mostly free) · their job (free) · the two or three notices
turned far up or down · the one thing only they would do.

**What ships against this:** the chooser is sound (one deliberation beat, four urgency bands;
[behavior.md](../../subsystems/behavior.md)). ⚠ The needs are not: `fends` is one brain over five needs written into the
`NPC` class (`worstDiscomfort`, `seeTo`), so a sixth needs a kernel change. It should be five notices.

### ⭐⭐ The first notice, worked through: *somebody's hurt* (2026-12-27) **[the owner: "this is all really good"]**

Every shipped brain, read by its own summary (67 of them): six notice somebody arriving and do not know of each other,
three notice that nothing is happening, two notice dirty glasses, and 38 are a trade's work. ⚠ **Almost nothing notices
what a person would**: only nurses see somebody bleeding; no brain notices a death, a fire in the building, the dark, a
theft or a storm. The pile nearly everyone should have for free, by what anybody cares about: **myself** (the five needs,
hurt, sick, in danger, cannot see) · **somebody else** (arrived, spoke to me, hurt, died, fighting) · **this place** (on
fire, filthy, broken, something missing, a noise) · **what I like** (music, food, weather).

1. **Notices:** somebody here is hurt, only as much as can be seen from there: limping, bleeding, down, dying. Sleeps until
   that changes.
2. **How much:** how bad it looks · compassion · regard, if they know them · whose problem it is (a medic's; the holder of
   the floor) · whether it is safe · whether somebody is already helping, which lets it go.
3. **What can be done**, least to most: look away · ask · offer a seat · a rag or a dressing · sit with them · call for
   help · fetch somebody. Only what they know how to do, with what they have on them. ⭐ The acts ship for anybody
   (`treat` takes a clean rag, `tend` is sitting with someone, the dying clock leaves time).
4. **Their own way:** blank for nearly everyone.

- **Four people in one shop** (a shopkeeper with a rag, a foreman with *"Not on my floor"*, a clerk who goes white, a
  pickpocket who helps you to a chair) are one piece and four profiles, none written as a scene.
- ⭐ ***Somebody Will Have Gone* happens by itself**: nobody is helping, everyone can see that everyone can see, and they
  hesitate. It becomes detectable, because the game now knows who noticed.
- **A player is told and chooses:** *"Ana is bleeding badly. No one is helping her."*
- **It is remembered:** a week later, *"How's the arm?"*

**Ground it before beta [the owner].** *"as soon as multiple authors come on board we're gonna be looking at multiple
implementations of the same hierarchy of needs potentially. better to try and ground it out as much as possible now … we're
never going to have a complete list and unlike tropes I believe this list probably is infinite because you can always get
more and more granular."*

### ⭐⭐⭐ Nineteen traits, thirty-eight ends (2026-12-27) **[DECIDED — the owner: "these all fit"; both ends exercised at their word; the words for each end are ours]**

The owner: *"we have a lot of very cool and interesting traits the game that do next to nothing. that's gotta change
sometime."* (Fourteen of nineteen drive nothing.) And: *"I wanna make sure the game exercises both ends of the spectrum,
there's generous brains but there's also greedy ones alike. maybe it's the same brain, maybe it's not. the point is that
you're not listing 19 things you're listing 38."*

**Each trait has one job, and the jobs follow noticing, doing and choosing.** ⭐ **Neither end is the absence of the
other**: the middle of an axis does nothing special, and each end does something, and is good at something.

| trait | job | one end | the other end |
|---|---|---|---|
| | **what gets your attention** | | |
| compassion | other people's trouble | **Compassionate** goes to it | **Callous** is not shaken by it: steady hands in blood |
| curiosity | what is out of the ordinary | **Curious** has to look | **Incurious** is not distracted, and asks no questions |
| sociability | people | **Gregarious** seeks company | **Shy** seeks the edge of the room, and sees more from it |
| diligence | work | **Diligent** sees what is undone | **Lazy** sees the easy way |
| temperance | pleasure | **Temperate** knows when to stop | **Gluttonous** knows where the good food is |
| ambition | a chance | **Ambitious** sees an opening | **Content** sees what is already good here |
| trust | whether it is a trick | **Trusting** takes you at your word | **Paranoid** checks, and catches the thief |
| | **how you go about it** | | |
| boldness | who goes | **Bold** goes | **Cautious** gets help, and brings a rope |
| warmth | how close | **Warm** closes the distance | **Aloof** keeps it, and gives you room |
| candor | how plainly | **Candid** says it | **Guarded** lets you work it out, and keeps a secret |
| honesty | true, or what works | **Honest** tells it as it was | **Deceitful** tells it as it needs to be (*"See what?"*, Kings 11) |
| generosity | what it costs | **Generous** spends on you | **Greedy** knows what everything is worth |
| fairness | who comes first | **Fair** treats all the same | **Arbitrary** looks after their own |
| humility | whose way | **Humble** asks | **Arrogant** already knows, and takes charge |
| | **what it does to you, and after** | | |
| patience | how long you wait | **Patient** waits | **Impatient** gets it moving |
| composure | when it is too much | **Calm** goes quiet | **Wrathful** goes off, and nobody tries it twice |
| constancy | whether you stay with it | **Stubborn** finishes | **Fickle** turns to what matters now |
| forgiveness | how long you hold it | **Forgiving** lets it go | **Vengeful** remembers, and collects |
| worldview | what you assume | **Idealistic** expects the best | **Cynical** expects the angle |

- **One piece or two?** The same thing noticed and answered in opposite ways is one piece (*a stranger*: warm or aloof).
  When the far end notices something else, it is its own piece: Generous notices somebody without; Greedy notices a purse
  nobody is watching.
- **A new piece names its traits**: which makes a person notice, and which changes how they act. Otherwise it is a script.
- **The chooser's hysteresis is constancy's.** Today it is the same for everybody.
- **Fixed branches, open leaves [the owner's worry about many authors' overlapping needs; our answer]:** the top of the
  tree of notices is ours, about twenty (*hurt*, *fire*, *stranger*). An author hangs a finer one beneath (*burned by
  acid* under *hurt*), and an NPC that has never heard of it handles it as its parent.

### ⭐⭐ The second notice: *a fire nobody is keeping* (2026-12-27) **[the owner: "write it down"]**

The physics is built ([fire.md](../../subsystems/fire.md)): fire spreads, smoke poisons, a shut room starves it, `douse`
puts it out. ⚠ No brain reacts to it.

- **Notices:** not *a fire* (a hearth, a forge and a candle are fires) but **one nobody is keeping**, in stages: smelled,
  seen, has the room.
- **Can do**, in the order hospitals teach: get people out · raise the alarm · shut the door on it · put it out, or run.
- **Traits choose the part:** Bold takes the bucket; Cautious shouts first; Arrogant gives orders and everybody is glad;
  Fair counts heads; Arbitrary goes for one person; Greedy goes back for the till; Stubborn will not leave; Callous shuts
  the door, knowing somebody may be behind it.
- **People do not panic, they wait** (Latané and Darley, 1968: a room filling with smoke is reported by most people sitting
  alone, and by few sitting with two who ignore it).

⭐⭐ **Four pieces shared by *hurt* and *fire*, built once:**
1. **hesitate** — look round to see what everybody else is doing;
2. **call** — shout, ring, run for someone;
3. **join in** — somebody has started, so help. ⭐ The first to move is what moves the rest, and that may be a player;
4. **remember it** — who helped, who ran, who left the candle.

**For a player** it starts with one line, *"You smell smoke."*, and nobody else has said anything.

### ⭐⭐ The third notice: *a tune you have a feeling about* (2026-12-27) **[the owner: "write it down"]**

One with nothing at stake. A jukebox, a fiddler, bells, somebody whistling two streets over. Most tunes mean nothing to most
people.

- **How much:** you were raised on it · you have heard it enough to like it, or to be sick of it · **it was playing when
  something happened** · somebody put it on *at* you ([lounge-slate](../world/lounge-slate.md): a jukebox is how you say
  something without saying it).
- **Can do:** stop talking · tap · hum · sing along · dance · ask what it is · pay to hear it again · walk out. Shy taps,
  Gregarious sings, Candid says he hates it, Curious asks whose it is, Vengeful picks the next one.
- ⭐ **Taste is built once, for music and food.** Every creature's palate already has what it was born liking, what it has
  grown used to and what once made it ill (`PalateMixin`). It attaches to what a song is **made of** (key, tempo, beat,
  how the chords move), as food's does to flavors, never to its name; the university teaches the words for it.
- **Shared pieces:** *join in* again (somebody sings first), and a new one, **be reminded** (*remember it* running
  backward: a song, a smell or a face brings something back).
- **For a player:** *"You know this one."*, by about the fifth time. ⛔ No bonus, ever.

What a song is and who plays it: [recording-slate](../trades/recording-slate.md) § 12a.

### ⭐⭐⭐ The recipe for a person, and the test (2026-12-27) **[DECIDED — the owner: "write it down"]**

1. **What they are and where they were raised.** Mostly free.
2. **Their job.** Free.
3. **Two or three ends of the traits, turned far up.** ⭐⭐ **Pick two that argue.** Paranoid and Cautious is a nervous guard;
   Paranoid and Forgiving is somebody.
4. **One thing only they do.**

**The test: run them through the same dozen moments and read what comes out**, before they ship. Somebody hurt · a fire · a
death · the dark · a tune · a purse left on the bar · a stranger · being stolen from, and being told · a gift · an insult ·
somebody better at their job · nothing happening. **If they sound like everybody else, they are not finished.** If they do
not sound like the person you meant, a setting is wrong or missing.

**The first one through it, from nothing: Corvin**, a lizardfolk from a river town, night watchman at a warehouse in the
test world; Paranoid, Gluttonous, Forgiving; puts a chalk tick on every door he checks. He holds the lantern back from a
bleeding stranger, asks who did it and whether they are coming, and splits his supper. He smells a fire first and thinks
somebody is cooking. He sings when the building is empty and stops when you come in. Told of a theft, he forgives it, counts
everything twice, and saves you a plate. ⭐ **He came out lonely, and nobody set that.**

**Dave, run through it (2026-12-27) [DECIDED — the owner: "set those on Dave"].** As set (Bold, Arrogant, Diligent,
Content, a little Paranoid) he took charge of a bleeding stranger beautifully and did not seem to care, which is not Dave:
two settings were missing. **Compassionate and Aloof** are the two that argue in him, now on his row. ⭐ **He is never there
for the end of anything**: gone before the thanks, *"Kid's good"* to the bartender and never to the kid, a gift kept on the
shelf for years and never mentioned. The payoff it suggests: one night he stays, and sits down in his own bar.

**Tolla, run through it (2026-12-27) [DECIDED — the owner: "trim her down"].** Thirteen traits were on, and she calmly did
the right thing every time, which is dull. Now four: Fair, Honest, Paranoid, Shy. ⭐ **She is sure you are cheating, and sure
it would be wrong to say so without proof, so she counts**: the counting is how she settles that argument. She does not take
the dead off the sheet (the hold does not subtract). Stolen from, she knows by closing and only asks *"Anything else?"*,
night after night: she gives you the chance to tell her, which nobody gave her. Her payoff: the day she takes your word and
does not check.

### ⭐⭐⭐ What is data, what is code, and the guide (2026-12-27) **[DECIDED in shape — the owner: "write it down"; the format is a sketch]**

The owner: *"what I'm hoping to have eventually is a pretty solid guide for how to build a new brain such that they really
build themselves, it's just a matter of reaching for the right prompt when we need to handle a new scenario but most of the
design is settled and to step outside of the prescribed architecture probably has consequences."*

**Data: one page per notice**, which is what an author fills in and what the guide teaches:

```yaml
under: somebody-else        # its branch of the fixed tree
senses: wounds              # one of the senses the engine has
stages: [limping, bleeding, down, dying]
matters:                    # what makes a person care, and which way
  compassion: more
  they-like-them: more
  somebody-is-helping: less
ways:                       # mildest first; ordinary commands only
  - look away
  - say "You all right?"
  - treat {them}
  - call for help
bold: starts further down the list
remembers: who helped
```

**Code, written once:**
1. ⭐ **the senses**, most of the work. Today a brain wakes for an arrival, a departure, an emote and speech, and for a
   fight. Nothing can sense a wound, a fire, the dark, a death, a tune or something missing;
2. **the chooser**: ships; it needs to read traits, and a socket for the smart one;
3. **the shared pieces**: hesitate · call · join in · remember · be reminded.

- ⭐ **A new brain is usually a page, not a program.** Code is needed only when NPCs must sense something nothing senses yet.
- **The consequences are the installer's**: no parent, no trait, an unknown sense, or a command players do not have, and it
  does not install.
- **Not known until it runs:** how the caring adds up (does compassion beat a full bladder) · whether about twenty per
  person is cheap with a whole town awake.
- The 38 trade brains stay as they are for now.

### ⭐⭐⭐ Idle talk and dialogue trees are two systems (2026-12-27) **[DECIDED — the owner]**

- **Idle talk is derived, and every line can be replaced.** What a person has noticed gives them something to say, *"a
  little kit it can work with at zero cost to the author."* Any line may be overridden *"with our own content that's based
  on all the same trigger logic, the same way you'd customize a movement message for a particular room or transition"*: a
  canonical line, overridden at a few points, and the system neither knows nor cares.
- **A dialogue tree is something else.** *"it's directed and modal, you're in conversation and following a series of
  prompts outside of the normal command interpreter … a totally different experience and the things we'd want to talk about
  in this setting is totally different content."* ⛔ **Neither stands in for the other.**
- ⭐ **Every NPC in the alpha has a tree**, Stew perhaps excepted. *"most people want to be talked to, most have a story to
  tell and it's really just a matter of trust and social mores."*
- ⚠ **Neither Dave nor Tolla is complete until their trees are decided.**

### ⭐⭐⭐ The shelf: conversations and the occasions that open them (2026-12-27) **[DECIDED — the owner: "that's the rhythm"]**

The owner: *"there's not just one dialogue tree. each NPC is like a companion in a single player RPG and you check in with
them at different points in the game and you get different dialogue options depending on your character growth and the
narrative being told … the general 'do they have anything new to say?' pattern."* And: *"it's maybe the most important
authorial surface we have … dialogue lets us do so so much. It could easily be half the content in the game and we want it
contingent on any game system we care to reason about."*

- ⭐⭐ **An NPC has a shelf of conversations, each its own piece of content at its own path.** A pack adds three to somebody
  without touching their row, so *"it's content that can keep getting refreshed the same way seasonal content packs come
  out."* ⚠ Today an NPC has one tree, inside its own row's behavior config. That is the first thing to change.
- ⭐⭐ **An occasion opens one**: something in the plot, the character or the setting (*"beats isn't quite the right word …
  for dialogue I think we want to consider all of it"*). **Any system may offer facts for an occasion to read**, as systems
  offer beats: a trope lived, what is on the shelf, the weather, what you wear, a scripture read, how you voted. ⚠ Today a
  guard reads seven kinds of fact, from a fixed list.
- **Something new shows in the room**: she looks up when you sit down, *"Tolla puts down the cloth."* A mark by the name is
  there for whoever turns it on.
- ⭐ **Old ones are worth going back to [the owner]**: *"to refresh yourself because the pieces have rearranged themselves a
  few times and you're trying to track where the bigger picture is at."* The story is the same; you may have learned
  something that lets you answer a line in it.
- **The story is spread across people, and across players.** Bioshock leaves recordings on the floor; ours are in people,
  who do not tell everybody the same part.
- **What a real conversation has:** they want something from the talking itself · you can do it badly · they end knowing one
  thing about you, and use it later.
- ⚠ **Needed:** conversations as documents · the open list of facts · answers kept for good (the scratch dies with the
  talk).

**Tolla's shelf, a start** (occasion in brackets): *Read Me the Gins* (a slow afternoon, a few visits in) · *The Glass* (the
first you bring back unasked) · *Four in a Row* (Jory is late again and you see it) · *You Said Five* (you lied to her and
she found out) · *First Cut* (once a year) · *The One Who Goes Back* (you have read Kings 8: *"We have that one. She doesn't
come out."*) · *A Letter from the Fifth Hall* (a later season).

***Read Me the Gins*** (draft): she hands you the clipboard. The shelf says four and a half. *"Four and a half."* → *"That's
what I had. Most people say five."* · *"Five."* → *"Is it five?"*, and *"Close enough."* ends the talk. She is checking
whether you round up, which is the whole story of her finger, told without telling it. Read straight, she asks *"What do you
count?"* (money, days, nothing, who's missing) and remembers. The number is the real one.

### ⭐⭐⭐ How dialogue gets written (2026-12-27) **[DECIDED — the owner: "save the workflow"]**

The owner: *"with LLMs now dialogue is really really cheap to write … it's more about just finding the right formula and
then applying it over and over again. I want really big dialogue trees like bigger than I'm actually going to read through."*
And: *"the last thing we want is every NPC sounding the same, that's why a lot of people are anti AI in game dev."*

**Every line is one of four, at the author's choice.** *"it doesn't have to be derived from anything to matter, some things
NPCs just say because it's what we need them to say to tell the story we want to tell."*

| | |
|---|---|
| **fixed** | exactly this, always, whatever state anybody is in |
| **live** | the author's words with a real fact in them (*"A hundred and sixty-two."*) |
| **conditional** | said when something is so, **or is not so** (*you have not met Ambrose*) |
| **default** | nobody wrote one, so here is something reasonable. Opt in or out, with no code |

⭐ **A line a person wrote is locked**; everything around it may be generated again.

1. **A voice sheet per person** ([voices/](../world/voices/dave.md)): how they talk, what they never say, about twenty lines
   the author has approved. The author's time goes here.
2. **A plan of the shelf**: each conversation, its occasion, what you leave knowing.
3. **Writers fill it in**, as large as wanted, from the sheet, the plan and the list of facts.
4. **Checks nobody has to read for**: no dead ends · no invented fact, and no number typed where a live one belongs · no
   secret before its time · agrees with the [story bible](../../story-bible.md) · ⭐ **the name test**: names removed, a
   fresh agent guesses who is speaking. If it cannot tell two people apart, the lines go back.
5. **The author reads a handful**, and whatever was flagged.

⚠ **The habit to watch, caught 2026-12-27:** drafts of Tolla and Dave both came out clipped and wise. That is the writer's
voice, not theirs.

### ⭐⭐⭐ Weighing one thing against another: steps, not sums (2026-12-31) **[the ladder PROPOSED; the exception DECIDED — the owner]**

This answers *how the caring adds up*. The shipped `Urgency` bands (idle · wanted · pressing · critical) are the scale, and
nothing is summed.

- **A trait does two things:** it moves a notice **one step** up or down, and it picks which *way* of answering is taken. A
  purse left behind in a rush is *wanted*. A very fair person goes after its owner mid-pour (a step up); a lazy one lets it
  lie (a step down); a greedy one is just as quick, and it goes in a pocket.
- **One step is the limit**, so what somebody does can be guessed from who they are and what is happening. Nothing ordinary
  passes *critical*, which is the body's.
- ⭐⭐ **A trait that defines somebody may go all the way, past their own survival [the owner: "yeah Dave should be able to run
  in for Stew"].** *Proposed:* those are the one or two ends an author turned far up (the recipe's *two that argue*). Dave
  would go in for anybody.
- *Proposed:* **so may what somebody is to them.** Tolla trusts few, and would go in for those few. The first is the trait,
  the second the regard.
- **The danger is real**, and so is the hurt.

**Talk rides the same ladder**, which is the owner's first complaint about the bar (*spark conversations and fill the void,
but step back if players are already interacting*). *Say something* is a notice: down to idle while players talk to each
other · down a step when another of the staff just spoke · up a step when the speaker has nothing to do · up a step when two people
who would get along are both alone. It replaces chatter on a timer.

⭐⭐ **How a barkeep comes to talk to you [the owner, 2026-12-31]:** *"everyone needs to say something eventually when their
drink goes empty. if a barkeeper's gonna talk to me it's usually because they're themselves looking for something interesting
to do with their time, so they might just see if I want anything else and depending on my response engage me further. if I
keep things short they'll probably move on but if I sound like I have something to say (and it's usually not hard to tell)
then the barkeep will let me talk."*

- **The want is theirs, not yours.** They are bored; you are not lonely. *(A draft raised it for somebody sitting alone,
  which makes a bartender who bothers everybody.)*
- **The empty glass is the occasion.** They offer a drink, never a talk. ⚠ Nothing notices a glass going empty yet.
- **Your answer decides.** *Proposed* for a dumb brain: did you say more than the question needed? Then they stay.
- **Letting you talk is an act**: leaning in, drying a glass, *"no kidding."* Called away, they come back.
- **They remember** who likes to be left alone.
- Who drifts over is who they are: sociability and how little there is to do.

What a brain does is a command, or `affect()`
([content-authority-slate](../platform/content-authority-slate.md) § 3).

### ⭐⭐ A bad night, and who gets it (2026-12-31) **[the observation is the owner's; the reading PROPOSED]**

The owner, on finding out something is going on with a bartender: *"any/all of the above. depends on my relationship with the
bartender. some of them may not say anything but they make it known they're not there for it for the night. others might put
on a face and soldier on. and some customers will get it or won't. this is just human stuff. I'm pretty tuned into my
bartender I can meet them where they're at most times. but I also went to bars like 3 or 4 nights a week for over a decade."*

- ⛔ **The game never says so.** No mark, no *she seems upset*. It happens in front of you, and some get it.
- **How it comes out is who they are:** checked out (the drink comes, nothing with it) · a face put on (all perfect, a little
  loud) · told, to somebody close, when it is slow · told for them by somebody else on shift.
- ⭐ **What gives it away is a difference from their usual.** Tolla counts everything; tonight she does not. A newcomer sees a
  quiet dwarf. So an ordinary night must be steady enough for a strange one to show, and a regular earns the reading by
  turning up.
- **Meeting them where they are** is an act, never a menu: leave the first be, be ordinary with the second, listen to the
  third. They remember who did.
- **On the ladder** it is nothing new: a bad night moves things a step, chat down and temper up, for as long as it lasts.

### ⭐⭐⭐ The bar as a soap opera on a sitcom's set (2026-12-31) **[the owner's, as quoted; the scheme PROPOSED]**

*"I like something like a soap opera something like a sitcom. I may even have a writers room for the bar and we may come up
with a new plotline … it's best when we can do things with just content changes and maybe some kind of scheduler … the bar
itself is like a soap opera where it's just kinda rewriting itself whenever it needs, but like a sitcom in that it's
basically a static set … you want the game orchestrating your narratives but you also want a human to be able to step in and
'make it more human' when the narratives call for it."*

⚠ This is how the owner runs **this bar**: *"I'm willing to put myself first in these choices … another content author might
run it a different way."* The scheme is for any place; the taste is his house's.

**Sorted by what is left afterwards** (*"some things can repeat right? and some things fire once and that's a singular event
in the bar's history"*):

| | at the bar | how often | after |
|---|---|---|---|
| **routine** | Tolla counts | nightly | as it was |
| **running gag** | Jory is late; the ring on the bar | often, never two nights running | as it was |
| **episode** | one night's trouble | a night | as it was |
| **storyline** | Jory gets dumped | weeks | something is different |
| **event** | the wedding; the night Dave sat down | once, ever | in the bar's history |

- ⭐ **The first three are the sitcom, and staged; the last two are the soap, and persist.** The owner expects more to cross
  over in time: *"I think over time more and more of the bar experience would be persistent … why not let the bartender set
  the menu out of their own experience."* That waits for more of the game to stand.
- **A storyline is a few beats, each waiting for its moment**, never a date: *he gets an order wrong (it is busy)* · *he
  tells somebody (it is slow, and one of his regulars is in)*. A beat whose moment never comes happens unseen, and somebody
  tells you.
- **The game pitches from what really happened** (*Jory has been late four times, and Tolla short with him all week*). The
  room takes it or does not.
- ⭐⭐ **The writers have the last word [the owner: "everything here comes from the pen"].** The game picks the night. It never
  writes, and customers change an ending only where one was written for them. The pen may hold, skip or rewrite a beat while
  a storyline runs.
- **A storyline is content**, a piece of its own, shipped without touching the people in it.

### Pressures and reserves **[PROPOSED 2026-12-22 — discussed, not ruled]**

The owner: *"if it's not equanimity what is it? different brains with different reserves?"*

- **A pressure is a want that builds** and is discharged by an act: hunger, the bladder, the information gap, too much
  closeness, duty (the list is long), a story's pressure. Each says what raises it, what relieves it and which traits
  weigh it.
- **A reserve is a capacity**, drained by strain and refilled by rest: equanimity, stamina, Stew's charge, mana
  ([reserve.md](../../subsystems/reserve.md) ships it).
- **The beat ranks pressures. Reserves gate; they never compete.** `fends` already works this way for four needs.

### What becomes of the brains we have **[PROPOSED 2026-12-22 — not ruled]**

The owner: *"I don't mind if we jettison the lot of them and just focus on what we need for the alpha content."*

| today | becomes |
|---|---|
| `fends` | the body's pressures; its logic stays |
| the ~45 trade brains | msh activity scripts offered by seats and workstations; the state they read becomes a duty pressure |
| `idles`, `random-chatter`, `converses`, `greets`, `remarks` | retired: the practice's offerings, invitations, the information gap, intimacy regulation |
| `introduces` | the practice's introduction |
| `tree-dialogue` | kept: it is how words work |
| `frequents` | a venue activity plus a story pressure with a preferred window |
| `enforces` | the owner role's response to trouble, plus calling the on-call owner in |
| `doorman` | a door role in a practice, with an admission rule |
| `arms`, `backs-up`, `wary` | threat pressures, kept |
| `follows`, `feeds`, `homes` | body and bond pressures, kept for animals |

**Roles guilds will want from the platform:** door, counter, clerk, host, floor. Each is a role a practice offers, held by
an NPC or a player. The Moderators' Guild's doorkeeper is the first case; cast or extra is the guild's choice.

⚠ **The build waits.** The owner found a brains retool *"a bit premature"* with only Dave and Tolla designed. Two bugs
need no design and can ride any sweep: speech in the room makes the staff talk more, and every arrival is greeted every
time.

### When is crafting not just crafting? **[PROPOSED 2026-12-22 — not ruled]**

The owner: *"I think it depends also on why you're making the thing you're making. that's the larger story and where Stew
or Dave or anyone else gets to be the hero."*

- **Arendt** (*The Human Condition*, 1958): *labor* keeps life going and is used up; *work* makes durable things; *action*
  is done among people and shows who you are. (Not the Compact's labor.) **Mauss** (*The Gift*, 1925): a thing made for
  someone binds in a way a sale does not. **Sennett** (*The Craftsman*, 2008): a job done well for its own sake.
- So **a making act carries a purpose: for whom, and why.** A sale writes the ledger; a gift writes regard and a deed. A
  pizza for the room is labor. One Stew makes for one person, unasked, is action.
- **Gaps:** an obligation created by a gift has no record, and no Discipline names hospitality or reading a room.

### Stories to test the model against **[PROPOSED 2026-12-22 — not ruled]**

1. **The heirloom that left and came back** (RimWorld): Tolla's token is stolen and turns up on a consignment shelf with
   its chain of title. *Needs:* a theft beat with a victim.
2. **Who inherits** (Crusader Kings): the clipboard passes to whoever does the count unasked. *Needs:* an "unasked"
   mark on `aid`.
3. **The masterwork** (Dwarf Fortress): Ambrose finishes a book and gives it to one person. *Needs:* a purpose on making.
4. **The boat bought back** (Majora's Mask): Jory saves for the *Merrow*, and a player may buy her first. *Needs:* a
   step that depends on the market.
5. **The slow mystery** (Fallen London): Dave's monthly envelope, told by traces. *Needs:* storylets as rows.
6. **The Snipe Hunt** (EotL): § Beats, tropes, threads, arcs, quests.

