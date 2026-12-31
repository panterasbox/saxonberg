# NPC behavior

The behavior subsystem is the automation layer behind authored
(non-player) characters — and the **first real consumer** of the
shipped-but-inert [activity framework](./activity.md). Almost everything
an NPC does reduces to one shape: a host carries a declarative
**`behaviors:` data list**, and a swappable **brain** decides what to
emit when a trigger fires. The NPC holds *data*; the brain holds *logic*;
emission rides the channels we already have (speech, emote, locomotion).

Wave 1 ships the `Behaved` mixin, the path-resolved brain category, the
cadence + perception triggers, engagement-slot contention, the thin
`NPC` class, and seven canned brains. Dialogue brains, the
`scripted-behavior` brain, the LLM brain, and traits are later waves —
this doc notes the seams they plug into.

## ⭐⭐⭐ `fends` — a person looks after their own body (cast-in-winter W6)

*(This section was the `eats` brain until 2026-11-29. `eats` gave the grain
chain its first demand — two hands bought a loaf every morning with the
purse choosing it — and is folded in here. The purse is only the ceiling now;
what they have is their palate's.)*

**Cold, thirst, hunger and sleep are candidates in the one deliberation**,
not a brain each. `fends` is declared ONCE, on the person kind
(`/stuff/agent/person`, `behaviors:` merge by entry), so every person
inherits it visibly and one who must not says `{ remove:
/lib/behavior/fends, why: … }`. The brain decides nothing:

- `NPC.discomfort(kind)` → an `Urgency`: cold off the budget (shivering →
  wanted, a degree down → pressing, near the floor → critical); thirst
  and hunger off the reserves (< 50 / 30 / 15 %); **sleep** (organism-sleep
  D14) idle unless the body's rule is due (`SleepRegulation.sleepCall()` — the
  clock and the pressure agree, [sleep.md § The rule](sleep.md)) and idle
  on a declared **watch** (`watch:` on the row, `NPC.onWatch`), else
  drowsy → wanted, weary → pressing, exhausted → critical. Its line is
  *"yawns, and heads off home"* when a home or one of its own routines
  calls it elsewhere now, else *"goes to bed"*. `DISCOMFORTS` is ordered
  `cold, thirst, hunger, sleep`, so an equal band keeps the earlier: a
  parched, drowsy hand drinks first.
- `NPC.seeTo(kind)` dresses first (`dress()`: shivering → the warmest piece
  off the pegs the hand's SEAT names, `positions[].pegs`; sweating in a
  borrowed piece → hang it back — the pegs are a `Fitting` the pieces hang
  `from`, read by `getPlaced()`, since thing-rows W4), then goes where the discomfort is
  answered and uses it **by the verbs a player uses** (`drink from`, `buy`,
  `eat`, `get`/`wear`/`remove`/`put`), so every record is the ordinary one.
  Answered nowhere: the discomfort stands.
- ⭐⭐ **Where is DERIVED, not declared** (review, 2026-11-29): `answerFor`
  looks, nearest claim first, in the places the hand may use — its work
  (each house's `operatingLocations`), its home (its presence's off-shift
  place), and the town's **commons** (`Locality.commons`, the one
  declaration: what in the town is public). Water is anything water is
  drawn from (`WaterDrawable`), food what a board there sells, warmth
  the warmest of those places if it is a few degrees warmer than here. A
  house or a home declares nothing; a second dairy, or a cottage, works by
  what stands in it.
- ⭐⭐ **What they have is what they expect to like** (food-and-drink D59).
  The `Patron` half of an `NPC` (`lib/npc/Patron.ts`) does the buying. `chooseFare` asks every board of a place at once for its `fare()` — a
  counter's food, a menu's priced dishes — and takes what the palate says it
  would like best (`Palate.likesBest`) at or under a quarter of what they have,
  the cheaper of two they like alike. What their own row's `lastResort` names (raw food and a beast's, on the person kind; the
  tags are the food's) is had only when
  there is nothing else, a seasoning never. A made body chooses nothing. Then
  `buy` or `order` as a player would, and the rest of a loaf it bought comes
  before buying another (`keptMeal`). A board that served nothing is left alone
  for a game hour. ⭐ They pay with their own card or in coin (R28): a
  `/stuff/thing/PaymentCard` in the row's `props:` is made out to them. ⛔ No code deals
  them one, and the house's card never buys their supper: one with neither buys
  nothing, and `errors` tells the author. ⚠ `order` is the one verb here that is not
  forced: it finds its patron and its maker through the acting author.
- ⭐ **A regular has one round** (D60). `frequents`, seated where something is
  sold, orders by the same choice (`Patron.orderRound`), has it on the next beat
  (`haveServing`), puts the glass on the bar, and orders no second in that visit. ⭐ Food had sitting is a meal
  ([metabolism.md](./metabolism.md) § A meal): the plate is cleared when it is over (`onMealOver`), and eating is not hungry. A
  hand at its work eats `--quick`, on its feet, and lets a scalding dish stand first.
- **Sleep's three rungs** (`seeTo('sleep')`): already resting on a BED
  (a host that takes lying and rests better than the ground,
  `restQualityAsKept() > 1` — never the floor it stands on, which takes
  lying too) → `lie #host`, `sleep`; else the first free bed (a free
  `lie` slot this body may occupy, `canOccupy`, with `restQualityAsKept()
  > 1`) in the places it may use → go, `lie #id`, `sleep`; a rung whose
  `lie` is refused falls through rather than asking for sleep standing;
  else `lie` where it stands, `sleep`, and one
  author-visible diagnostic per row per game day (D18 — a person with no
  home sleeps rough, in view). A successful `sleep` begins the body's bout;
  its end wakes it (`wake('self')`). ⭐ **The places a hand may use gain
  where one of its own brains calls it now** (`calledToAt`, D15): a
  `frequents` night window at a place with a bed is the authored routine
  that makes the bed theirs. Off stage is the shipped answer for a hand
  whose shift ends (sleep.md § The night).
- When nothing presses and it is away, `returnFromFending()` takes it back
  — and a person woken from the sleep it went to **gets up first**
  (`stand`, by the verb): awake in that bed it counts as away from its post
  (`isAwayFending`), so it never lies there awake holding the bed all day.
- At shift end `leavingShift()` hangs up every borrowed piece
  (`NPC.seatKit` under `pegs:<path>`).

`stokes` stays separate (`kind: work` — keeping the house fire is the
house's work, not the hand's comfort). It tends only the fire **its seat's
duty names** (`config: { fire, fuel }` on `positions[].duties`), in the room
it stands in: the first-burner fallback is retired, so a hand never feeds
another house's fire from that house's fuel. See cast-in-winter D11–D14.

## The model

```yaml
# an NPC template — behavior is pure data, no code
class: /lib/npc/NPC
data:
  behaviors:
    - { brain: /lib/behavior/restocks, trigger: candidate }
    - { brain: /lib/behavior/idles,  trigger: cadence:300s, config: { pool: [...] } }
    - { brain: /lib/behavior/greets, trigger: arrival,      config: { lines: [...] } }
```

A **behavior spec** (`BehaviorSpec`) is `{ brain, trigger, config }` —

> ⭐⭐⭐ **That block is also the parcel's COMPUTE DECLARATION** (2026-09-30).
> A **cadence** trigger costs `1/period`, always, whether anybody is in the
> room or not; a **witness** trigger costs nothing until somebody looks.
> Measured across the 65 authored NPC rows: **370,401 brain invocations a
> day with nobody logged in**, 43% of it in three rows, and **60 of 65 tick
> on a clock.** ⚠ And the expensive rows are not careless — `sellsword`'s
> two `cadence:2s` brains are a *latency requirement expressed as a poll*,
> because `cadence` was the only tool on the shelf. ⭐ **An event should
> push; a brain should not poll**, so the first thing this measurement asks
> for is a **richer witness-trigger vocabulary** (`ally-engaged`,
> `combat-started`), after which the author writes *less*. See
> [balance-slate § What an NPC declaration is denominated in](../slates/society/balance-slate.md).

the brain is a *path* to a code module, the trigger names *when*, the
config is the brain's data. The list is a persistent field on
`BehavedMixin`; at `onCreate` the mixin reads it, path-resolves each
brain, and wires each spec to its trigger substrate. Adding behavior is
authoring data — no code, no subclass.

## Brains are a module category (`export const brain = class {…}`)

A brain is **stateless strategy code** — not a `Stuff`. Like an
`Engagement` is a plain object (see [activity.md](./activity.md)
decision #1), a brain is transient logic with no persistence, identity,
proxy, or lifecycle. It lives on the filesystem under `lib/behavior/`
and is *code*, not content cloned into the world.

⭐ **A brain lives with its SUBJECT, and a pack may ship one.** A pack
brain sits at `<packRoot>/behavior/<verb>` (`/trade/haulage/behavior/hauls`,
`/system/residence/behavior/maintains`) and rows name it by that path
like any other. The `maintains` brain moved out of the kernel for
exactly this reason: it reads holdings, which are the residence system's,
and while it was in `lib/behavior/` it had to name a pack's class in a
string to find them.

⚠⚠ **A brain can never hold a call-security gate keyed on the calling
function.** `Behaved`'s dispatch is a plain `descriptor.act(ctx)` — not
a method call through the proxy — so the brain runs inside the NPC's
behaviour-tick frame and is attributed to it. Anything a brain needs
that is gated must be reachable some other way: a pack catalogue, an Api
static, an object it can see. This is doctrine, not a limitation to
route around; see [call-security.md](./call-security.md) § *The calling
function*.

A brain module's **sole concept-export** is:

```ts
// lib/behavior/patrols.ts
export const brain = class {
  static label = 'patrols';
  static claims: readonly EngagementSlot[] = ['body'];
  static requiresFree: readonly EngagementSlot[] = ['attention'];
  static async act(ctx: BrainContext): Promise<void> { /* decide + emit */ }
} satisfies BrainStatics;
```

`brain` is a **named class-expression**, not a plain object. This is
load-bearing: the hot-reload registry only retains class-like exports
(`HotReloadApi`'s `#extractClassLikeExports` keeps `typeof === 'function'`
exports with a prototype), so a plain `const brain = {}` would be dropped
and the per-invocation re-resolve seam would find nothing. Metadata and
the `act` entry live as **statics** so they read without instantiation
(the CMS palette, the contention wiring).

`BrainStatics` is the static-side contract:

| Member | Role |
|---|---|
| `label` | Display name / engagement type tag |
| `claims?` | Engagement slots the brain occupies while acting |
| `requiresFree?` | Slots that must be free for the brain to proceed |
| `presenceGated?` | Default `true`; `false` to fire even with no audience |
| `callsAt?(config, nowS)` | ⭐ Where this brain calls its host at `nowS`, if anywhere — a pure read of its declared hours, never a run (`frequents`: its `place` while a `visits` window is open). The roster tick asks it of a hand off shift through `Behaved.calledToAt(nowS)` (the first brain that answers), so a visit and a shift enter the narrative the same way ([employment.md](./employment.md) § Presence and cover; persistence-model D15) |
| `endsShift?(ctx)` | ⭐ The host's last act of a shift (culture-language W8): the roster tick runs it through `Employed.endsShift` → `Behaved.runShiftEnd` (as the host, every wired brain that declares it, in order) after the record turns and **before** it moves the host off — so what the shift set out comes down where it stands (`observes`: Tolla puts out the First Cut lamp before she leaves the bar). Brains with nothing to finish leave it unset |
| `act(ctx)` | The entry point the framework invokes when a trigger fires |

`act` receives a `BrainContext`:

| Field | What |
|---|---|
| `host` | The NPC (the actor — emission is `host`-receiver, never an argument) |
| `config` | The spec's `config` blob |
| `state` | Per-(host, spec) runtime scratch bag the framework owns — patrol index, etc. Not persisted; brains stay stateless. |
| `perceived?` | For witness triggers: `{ frame, subject? }` — the perceived frame + the resolved acting subject |
| `trigger` | `{ source: 'cadence' \| 'witness', raw }` |
| `say` / `emote` / `emoteFree` | Host-bound emission helpers (safe no-ops if the host lacks Vocal/Soul), so brains carry no mixin-narrowing boilerplate. ⭐ `say(text, target?, language?)` speaks in a `Language` the host knows (`Vocal.say`'s third argument, culture-language D4) — each listener hears the words or *says something in the hold tongue*; a language the host does not know says nothing ([language.md](./language.md)) |

## ⭐ A brain acts as its NPC (call-security pass)

`Behaved._runAct` runs every brain's `act` under
`ExecutionContextApi.runAsSelf` — the NPC is acting, even when a witness
fired the brain inside a player's command or its timer was armed while a
player loaded the room. A protective act the brain calls with the NPC as
the actor (`door.unlock(npc)`) passes `AccessApi.requireActor`; one naming
anybody else is refused. The same holds for a conversation: the NPC opens
it itself (`BehavedMixin.converse`), so its `dispatch` lines are the
NPC's own commands, never compelled. ⚠ A brain module's `host` is the
framework's, so `lint:actor-claims` does not count brains.

## Path resolution + HMR

A brain is referenced by a *logical path* (`/lib/behavior/patrols`) and
resolved through `StuffApi`:

- **`StuffApi.resolveExport(classPath, exportName)`** — async; validates
  the path, maps it to the absolute fs path (the same logical→absolute
  mapping `clone` uses), and resolves the named export from the
  hot-reload registry, **warming** it (lazy `reload`) on a cold miss.
  Returns `null` (never throws) for an invalid / frozen / missing
  export. `BehavedMixin` calls this once per spec at wire time; the CMS
  save-gate uses it to validate brain paths.
- **`StuffApi.resolveExportSync(classPath, exportName)`** — synchronous,
  no lazy warm; a registry-map hit. `BehavedMixin` calls this **on every
  fire** to re-resolve the current brain class.

Re-resolving by path per invocation is what makes brains hot-reloadable:
`Behaved` stores only the path string — **never a captured brain
reference** — so editing a brain and reloading its path means the live
NPC's *next* action runs the new code, with no re-spawn. This is the
controller `clone-per-execution` HMR pattern (see
[hot-reload.md](./hot-reload.md)), applied to a plain module: cheap
because resolution is a map lookup, where a `Stuff` singleton would need
an explicit `dest` to swap the cached instance.

## Brains in packs — `src/behavior/` is the Brain category's home

A capability pack may ship a brain (libations 1g): `packages/content/
<pkg>/src/behavior/<name>.ts` backs `/<root>/behavior/<name>` for every
namespace root the pack holds — the pack-side mirror of the kernel's
`lib/behavior/`. Nothing in the resolver changed: `resolveExport` rides
the same pack source table `resolveClassFile` reads, so a pack brain
resolves into the pack's `src/` and never the kernel tree, and the CMS
save-gate's brain-path check accepts any root that table resolves.
`lint:instanceable` invariant 8 admits `behavior/*.ts` (flat — one file
per brain) and checks the brain shape on those files (sole export
`brain`, a named class-expression). A pack brain imports the base
types by package specifier (`@saxonberg/server/mud/lib/behavior/brain`).

**The class rule:** *a brain lives in the pack whose content is the only
thing that names it.* A generic economy brain (`restocks`, `cellars`,
`restocks`, `cellars`, `enforces`) is kernel.

⚠ **`stocks` and `consigns` moved out** with the trades-and-labor build:
they are the shopkeeper's beats — one walks to a supplier and buys a
counter's shortfall on terms, the other walks a producer's goods to a shop
and lists them — so they ship as `/trade/shopkeeping/behavior/{stocks,consigns}`.
Eight rows renamed. ⭐ They narrow on the kernel BASE
(`lib/retail/Stock`), not the pack twin, so any trade's counter satisfies
them.

The first shipped pack brain is
trade-farming's `farms` (`/trade/farming/behavior/farms` — its tends,
picks and consigns are named only by that pack's grounds and stalls),
whose suite travels with it under `src/behavior/__tests__/`. Substrate
proof: `lib/behavior/__tests__/pack-brain.test.ts`.

## ⭐⭐⭐ The deliberation beat — one timer per agent, one decision, one act

Until 2026-09-30 a Behaved host armed **one timer per behaviour spec**, and
each one fired in ignorance of the others. Two consequences, and the second
is the one that mattered:

1. **Cost.** Σ 60 000/interval across the content tree was **263.2 fires a
   minute** with nobody watching, and nothing anywhere added it up. Two
   `sellsword` rows alone paid 60 of it on `cadence:2s`.
2. ⭐⭐ **An agent could not have a priority.** `nurses` carried a private
   `triageRank` — dying first, then open bleeds — and `idles` carried
   nothing, so **the physician could be out-shouted by her own idle
   chatter**: two timers, no arbiter, and the one that happened to fire won.

So a host with `candidate` specs arms **one** beat. Each beat it asks every
candidate brain `urgency(ctx)`, sorts, and runs **exactly one** winner.

⭐ **A sleeping host does not deliberate** (organism-sleep D16):
`Behaved._deliberate` returns at the top while `isSleeping()`. No brain
declares it; a sleeping cat neither follows nor begs, a sleeping wolf's
`idles` say nothing. The bout's end is the body's own alarm, and the next
beat is awake. An animal is never put to sleep by a brain at all — its
body's rule does it ([sleep.md § The rule](sleep.md)).

| rung | what the arbiter does with it |
|---|---|
| `idle` | not a candidate this beat at all |
| `wanted` | runs if nothing outranks it |
| `pressing` | beats every `wanted`, whatever KIND it is |
| `critical` | beats everything, **preempts a running interruptible task**, and wakes the agent early |

⭐ **A `critical` winner keeps the agent on the short beat** (sugar build,
2026-10-24): after a critical act the agent re-decides at the debounce
(`behavior.beatMinGapMs`, 3 s) until nothing is critical. Before this, only
a perceived fight or voice woke it early, so a critical task that changes
on a CLOCK (a pan coming to the strike: syrup to caramel in about two game
minutes on a full fire) was checked on the twenty-second beat (four game
minutes; twenty-four unwatched) and missed its window every time. The
debounce bounds the cost.

⭐ Four bands because each is a **distinct arbiter behaviour** — that is the
test a band vocabulary has to pass, and it is why there is no fifth.
Competence has five and light has six; those are estimator thresholds and
physical magnitudes, not a reason to copy a count. `TaskKind` (`threat ·
body · work · social · filler`) breaks ties **within** a band only, so a
pressing meal never loses to a wanted fight.

### The switch prose

⭐⭐ `Urgency.because` is **the sentence a watcher reads when the agent
changes its mind** — third person, no subject, so the framework puts the
actor in front of it: *"glances at the near-empty gin bottle and heads for
the cellar"*. There is no second string anywhere; a brain that cannot say
why it wants the beat is a brain that should not have asked.

⚠ It fires **only on a switch**. An agent carrying on says nothing, which is
what makes the line informative when it comes. ⭐ A switch of REASON inside
one brain counts (organism-sleep): the intention is keyed by brain, so
`fends` turning from the drink to bed changed nothing by key; a watched
beat whose winner's `because` differs from the held intention's says the
new line too.

### Ordering, and the tie-break that matters

Band → kind → **hysteresis** (keep doing what you were doing) → declaration
order. ⚠⚠ The hysteresis rung exists so that **an exact tie is never broken
by authored order**. Every ordering on insertion, authored or identity
position is a *stable wrong answer*, and a stable wrong answer survives for
a year because nothing ever looks arbitrary — see `CraftingLogic`'s retired
identity-path sort.

### Preemption, and the field nothing had ever read

`host.preemptFor(reason)` cuts every engagement whose `interruptibleBy`
contains `reason`, and says whether anything was cut. The two behavioural
reasons are **`called`** (somebody with a claim on your attention asked) and
**`outranked`** (your own next beat found something that matters more).

⚠⚠ **`interruptibleBy` was consulted by nothing before this.** Every
engagement in the tree declared a set and `SchedulerRegistry.cancel`
cancelled unconditionally. So an empty set now genuinely means *nothing
interrupts this* — which is why `tree-dialogue` declares `[]` on purpose: an
NPC that walked off mid-sentence because its own beat found something better
would be the arbiter leaking into the fiction.

### Cost, and what an operator turns

Three dials in `settings/platform/behavior.yaml`: `behavior.beatMs` (20 s, watched),
`behavior.beatNightlyMs` (120 s, unwatched) and `behavior.beatMinGapMs`
(3 s, the early-wake debounce). ⭐ When nobody is watching, **only candidates
whose brain declares `presenceGated = false` are consulted at all**, and an
agent with none skips the beat's body entirely.

`lint:idle-cadence` meters exactly this. After the migration the content
tree holds **zero `cadence:` specs**, down from a Σ of **263.2 fires/min**,
and the realm's whole idle cost is one beat per agent — 18/min at 36 agents
against the 120 s dial, so **halving the dial halves the realm's idle cost
with no content edited.**

⚠ **The ratcheted figure is the TIMER sum, not that total.** Charging the beat
too made the gate refuse new content: two agents arriving on a merge moved the
census 17 → 18 with no timer added anywhere. The beat scales with how many
people the realm has, which is the right shape and the wrong thing to ratchet
— see [lint-family.md](../lint-family.md).

### The early wake

`requestBeat()` pulls the next beat forward, debounced. Fired by a perceived
`act.combat*`/`speech.` frame and by being called — ⭐ because a `critical`
candidate can only *become* critical through something the host perceived or
something on a clock it already reads.

### What a brain declares now

`kind` · `summary` · `discipline?` · `produces?` · `consumes?` ·
`requires?` · `interruptibleBy?` · `urgency?(ctx)`, all optional on
`BrainStatics` so an un-migrated brain type-checks, and all **gated for a
`candidate` brain** by `lint:idle-cadence`.

⭐⭐ `summary` exists because **38 brains shipped with `label` repeating the
filename** — so the author palette could tell you the name of a thing you
had already typed, and nothing else. And `claims` is mandatory for any
`work`/`body`/`threat` brain, because *"it does not do two things at once"*
is only true if the act says which hands it is using.

## Triggers: cadence + witness — no new events

A trigger is a thin selector over **two sources**. State conditions ("at
night", "my shift") are **guards inside brain code** (e.g. `eats`
reads `WorldClockApi`), never a third source. Crucially, the trigger
surface emits **zero new global events and subscribes to zero global
event buses of its own** — everything an NPC reacts to, it already
perceives, or it is a timer.

- **cadence** (`cadence:Ns`, also `ms`/`m`) → a **jittered** recurring
  `ScheduleApi` timer (±25% per fire, so a room of NPCs never ticks in
  lockstep). Cadence fires are **presence-gated** by default: skipped
  when no player is in the host's room (an empty bar sleeps). A "player"
  is a room occupant that is a `Sensor` and not itself `Behaved`.
- **witness** → the host's own `SensorMixin.handleMessage` perception
  stream (`BehavedMixin` overrides it, super-chaining so default
  delivery is preserved; only meaningful on `Sensor` hosts). Each
  perceived frame is dispatched to brains whose trigger topic matches:

| Alias | Frame topic (prefix) | Subject |
|---|---|---|
| `arrival` | `act.move` | new room occupant (delta vs a per-host seen-set) |
| `departure` | `act.move` | departed occupant (delta) |
| `emote` | `act.emote` | recovered via `meta.commandId` → `ReactionApi.actInfo` |
| `speech` | `speech.` | same (available; `reacts` uses `emote`) |

`arrival`/`departure` compute the room-occupant delta against a
per-host seen-set seeded at wire time (so spawning doesn't "greet"
everyone already present). `emote`/`speech` recover the acting subject
from the act registry — the same speaker-recover seam renown uses.

A third trigger, **`engage`** (`{source:'engage'}`), wires **nothing** —
no timer, no witness dispatch. It marks a spec whose brain is reached
only through the **`open` responder seam** (`BrainStatics.open`, a
`@hook`), invoked by the `talk` controller — the dialogue-responder
contract. The spec still surfaces the tree to the controller, warms the
brain at wire time, and (via `BehavedMixin.getInstanceContributions`)
marks the host conversational for the `talk` affordance. See
[npc-dialogue.md](./npc-dialogue.md).

`addressed` and `given` are deferred (dialogue Wave 2 / later); both slot
in as additional `handleMessage` topic predicates with no new event.

## ⚠⚠ The cast holds still while the world is closed

A brain wires at its host's `onCreate` — a host has to exist before
it can behave — but the schedule a cadence trigger arms is **real
time**, not game time. So without a gate the whole cast begins acting
the moment `BootstrapManager` has stood the world up, which is *minutes*
before the subsystems those brains act THROUGH have booted.

`Behaved._runAct` checks `AppApi.isWorldOpen()` — one gate, at the single
point cadence and witness both come through. `AppBootstrap` closes the
world for the length of its sequence and opens it at the end. The fact
defaults to OPEN, so nothing in a test or a script has to know it exists.

⭐ **The symptom, and why it is not cosmetic.** A live drive of the
libations branch opened with every trade hand's `consigns` beat failing,
in a chain that reads backwards:

```
wallet use house → unknown-verb(wallet)   ← no house card; employment
                                            boots ~200 log lines later
→ the hand falls back to trading as ITSELF
→ consign syrup --ask 6 → no-account(/world/terminus/city/goods-yards/pantry/agent/hand)
```

Eight trades, every beat. Nothing was wrong with the content —
`purchases: true` and `banksAt:` are authored correctly on every outfit.
And the beats **starved the boot that would have fixed them**: 61% CPU
for six and a half minutes while `RenownStanding.warm()`'s awaited
`find({})` queued behind brain work for an event loop, and the server
never reached `listen` at all.

⚠ The obvious lever is the wrong one. `WorldClockApi.pause()` does not
stop a brain: cadences are real-time, and pausing game time changes
nothing about them.

## Ambient pacing budget

**These are starting points we expect to tune by feel — not a spec.** The
mechanism (below) is fixed; the *numbers* are provisional and dialable at
runtime. The goal is a consistent baseline as content grows so the world
doesn't drift toward chatter.

**The governing principle: responsive over ambient.** A room feels alive
because NPCs react to *you*, not because they talk to themselves. Those are
two separate budgets:

- **Responsive beats** — a brain firing on a **witness** trigger (you
  arrived, spoke, emoted) or a `talk`/`engage` open. Earned by player
  action, these are the good stuff; fire them freely. They do **not** count
  against the ambient budget.
- **Ambient idle** — a **cadence** brain firing unprompted ("signs of life
  when nothing's happening"). This is seasoning, and it's what grates when
  overdone. Keep it scarce. Silence is legitimate — a quiet room is often
  better than a busy one.

The budget (tune by feel; NPCs are rare hand-built carves, so a room is
usually 1–3 of them and per-NPC pacing sets the room aggregate):

| Scope | Ambient idle rate | Cadence |
|---|---|---|
| A whole room, all sources | ~1/min, ceiling ~2/min | — |
| A "normal" NPC | ~1 per 3–5 min | `cadence:180s`–`300s` |
| A deliberately chatty/performative NPC (rare) | ~1 per 1–2 min | `cadence:60s`–`120s` |
| A stoic / background NPC | 5–10 min, or **event-only** (no idle spec) | `cadence:300s`+ |
| Hard floor, anything unprompted | never under ~60s | (enforced, below) |

Two multipliers matter as much as the interval:

- **Variety beats frequency.** Even at 4-minute spacing, a 3-line pool
  reads as a loop. Give ambient pools generous entries; the sampler avoids
  immediate repeats.
- **Speech is heavier than emotes.** A wordless `{kind: free}` emote
  ("*paces the curb*") is cheap on attention; a `{kind: say}` line draws the
  eye like a real message. Bias idle pools toward emotes and let *speech* be
  mostly responsive.

**The global dial.** Two AppSettings retune the whole world's talkativeness
at once (playtest without editing every NPC), applied in
`BehavedMixin._effectiveCadence` before jitter:

- `behavior.ambientCadenceScale` (default `1.0`) — multiplies every
  *ambient* cadence interval. `2.0` = everything half as often. Authored
  cadences stay *relative* (a stoic NPC vs a barker); the dial moves them
  together.
- `behavior.ambientCadenceFloorMs` (default `60000`) — the anti-spam floor
  no ambient beat may fire faster than, whatever an author sets.

Both read per re-arm (a live `config` change lands on the next beat) and
default to identity (scale 1, floor 0) when app-settings is unwarmed, so
unit tests keep their fast cadences.

**Scope: the dial touches only ambient cadence.** A brain is ambient by
default; a **functional poller** whose timing is load-bearing sets
`static ambient = false` (today `restocks` reading the par sheet, `wary`
checking for an absent maker) so its authored interval is honored exactly.
Witness triggers are never scaled — responsiveness is never throttled.

## Slot contention

Concurrency rides the shared `EngagedMixin` slot map
(`body`/`hands`/`attention`/`voice`). A brain declares `claims` and
`requiresFree` in its descriptor (brain-declared, not author-set — the
spec stays `{ brain, trigger, config }`).

The four slots are **abstract capacity axes, not anatomy** — the same
four for every agent: `hands` is manipulation capacity (a telekinetic
engages it handless), `voice` is communicative output (an intercom
engages it mouthless), `body` is locomotion/posture, `attention` is
focus. An agent that *lacks* an affordance still has the slot; it is
permanently unfillable and therefore trivially free (a wall-turret's
`body` is never claimable), so contention logic stays uniform and
variation lives in *which brains a host can run*, not in the slot set.
Anatomical variety is the physical slot subsystem's (body-plan-derived
wield/wear/posture sockets — [slot.md](./slot.md)), a different system.
Non-agent hosts have no slots and run their one brain with zero
contention. *Limit:* one coarse `hands` slot cannot model a four-armed
creature doing two manipulations at once; per-slot capacity is deferred.

- A **cadence** brain **yields** a tick if any of its `requiresFree`
  slots is occupied in the host's engagement map.
- A **witness** brain that `claims` a slot holds it briefly via a
  **`BehaviorBeat`** — a short generic `DurativeActivity` that occupies
  the slot then completes with no effect. That makes the claim *real and
  time-extended* in the shared map.

The worked case: `wanders`/`patrols` claim `body`, require `attention`
free. When a player arrives, `greets` (witness) claims `attention` and
starts a beat → the wanderer's next cadence tick sees `attention`
occupied and yields ("the NPC stops wandering while it greets you") →
resumes on the next tick once the beat completes. The default is
**witness-preempts-cadence**, with no priority numbers; resume is
next-tick re-start, not a suspended-engagement resume.

## The `NPC` class — and `Beast`, the other one

```ts
// lib/npc/NPC.ts
export class NPC extends BehavedMixin(Character) {}

// platform/agent/Beast.ts — the same shape one rung down
export class Beast extends BehavedMixin(Actor) {}
```

⭐ **Two rungs carry a brain, not one** (base-class narrowing,
2026-09-30). `NPC` is a *person* who decides things; `Beast` is an
*animal* that does — the identical shape over `lib/creature/Actor`
instead of `Character`, and without `Costumed`, because an animal is not
dressed. The wolf, the draft horse and the pit pony were `NPC`-side
until then, which is how a pit pony came to carry `CasterMixin` and
`EmployedMixin`.

⚠⚠ **A brain on a beast can say less, and it fails SILENTLY.**
`BrainContext.say` is guarded by `MixinApi.isVocal` and `.emote` by
`isSoul`, and both **no-op** on a host that lacks the mixin — invisible
while every brained thing in the game was a `Character`. `emoteFree`
now falls back to an `act.deed` scene for a soulless host (which is the
more honest render anyway: `Soul.emoteFree` sends on `emotive-esp`, so a
horse shifting its weight was a frame implantless bystanders drop), and
`lint:dispositions` rule 4 fails the build on a pool entry whose `kind:`
names a channel its class cannot speak on.

Composition order is load-bearing, though less brittle than it was.
`BehavedMixin` is **outermost**, so the `onCreate` the clone pipeline
calls resolves to *its* override (which wires the behaviors) and chains
`super` down to the terminal on `Stuff`. ⭐ Until 2026-10-01 the host also
had to compose `PostRegistrationMixin` for the pipeline to invoke the
hook at all, and the marker's non-chaining default made its POSITION in
the stack load-bearing too — put it above a layer with its own hook and
that layer went silently dead. The terminal on `Stuff` removed both. (`CommandGiver`'s own `onCreate`
deeper in the chain is shadowed, but it self-seeds lazily, and NPCs emit
through Apis directly rather than the command system.)

⭐ **`NPC` is substrate, not a clone target.** Since the identity build,
a row names one of the two **rungs** —
`platform/agent/Cast` (somebody) or `platform/agent/Extra` (a role) — or
a capability combination over them (`Mercenary = PartyMemberMixin(NPC)`). ⚠ `Crafter = CastMixin(MakerMixin(NPC))` was the other example until trades-and-labor retired the marker: what an NPC can do AT WORK is its seat's, never a mixin.
`platform/agent/NPC` retired: after the split no row named it, and *a
class nothing instances does not belong in `platform/`*. See
[identity.md](./identity.md).

⚠ `dispositions:` stays on `BehavedMixin`, deliberately: **both rungs
have brains**, and a role-filler still has a personality that reads the
same as anyone's — it simply never changes. A role is a mask, not a life.

`Behaved` is **branch-agnostic** — composable on any `Stuff`. Wave 1
puts it only on `NPC`, which keeps automated behavior **off player
Avatars** (they extend `Shell`, not `NPC`) and off base
`Character`. Reactive scenery (a murmuring door, a bubbling fountain) is
the same mixin on a `Thing`/`Location` host later; live wiring (timers,
the seen-set) is runtime-only and re-installed from the persisted
`behaviors:` data on every clone/reboot.

## ⭐ How a brain moves — `ctx.go` · `ctx.goTo` · `ctx.knows` (B107)

A brain is its body's PLAYER, so it moves the way a player does: a host
that gives commands steps by the `go` verb (`executeCommand` — walking is
its own act, not a forced one); a beast, which has no verbs, crosses by the
traversal. Either way the brain calls `ctx.go(direction)` and never
chooses. `wanders`, `patrols` and `homes` step this way; `patrols` keeps
its authored `route:` (a beat IS an authored loop).

An errand is PLANNED, never authored: `ctx.goTo(place)` asks the kernel
router for a route on foot within what the row says the brain knows —
`knows:`, an identity-prefix extent (absent: the world) — and walks it a
`go` at a time. ⚠ Blocked means blocked: a step that does not land stops
the walk where it stands, and the next beat tries again. `ctx.knows(place)`
answers whether a place is inside the extent (a supplier outside it is not
an errand; a furnace outside it is not this keeper's).

This retired the hand-written `ways:` lists (`{ to, go, back }` rows) the
worker brains walked: moving a kiln or adding a door rewrote every list
that crossed it, a room no list named was a room the worker silently never
visited, and a second venue had to author its own. The pathfinding
question they were written around (should one router serve every
consumer?) was answered by the routing build (MR!350): yes, scoped by
`knows:`. ⚠ It is NOT `NPC.walkTo` (tried once and removed in review: *an
NPC routes itself* on the base class every Cast inherits). The moves live
on the brain's context — the player's side of the body.

## The canned brains

| Brain | Trigger | claims | requiresFree | Emits | config |
|---|---|---|---|---|---|
| `idles` | cadence | — | `voice,attention` | one sampled pool entry (emote / free / say) | `{ pool: {kind,value}[] }` |
| `random-chatter` | cadence | `voice` | `voice,attention` | a random spoken line | `{ lines: string[] }` |
| `wanders` | cadence | `body` | `attention` | traverse a random available exit | `{ avoid?: string[] }` |
| `patrols` | cadence | `body` | `attention` | traverse the next route direction (index in `state`) | `{ route: string[] }` |
| `greets` | `arrival` | `attention` | — | greet the arriver (directed), one line drawn from the entries whose guards pass; a line may be said `in` a language (culture-language W8: Tolla's regular gets *"Dakk brund."* in the hold tongue). The guard is the dialogue tree's (`GuardFacts`, [npc-dialogue.md](./npc-dialogue.md)) | `{ lines: (string \| { line, in?, guard? })[] }` |
| `reacts` | `emote` | `attention` | — | emote/speak back at the perceived actor | `{ reactions: {to?,emote?,respond?}[] }` |
| `enforces` | cadence (not ambient, not presence-gated) | — | — | the house's own peace, kept by hand (bar-fight build; kernel commons — any barkeep reuses it): a fight gets the shout, then hands-first (`subdue` the **believed** aggressor — the read-the-room heuristic, the one *winning*, never the ledger — so he can be wrong), then the office taser only under real threat (a weapon out, or 3+ parties; a real fetch round-trip); a visibly-armed patron (`CombatApi.visibleArms`) gets a warning, then the 86 (a `DocumentApi` record in the venue's document-tree slice) + ordered out + bum-rushed. The cadence scan IS the witnessing; the belief lives in `ctx.state` for the episode | `{ alertness?, shoutLine?, warnLine?, orderLine?, ejectDirection?, officeDirection?, officeReturn?, taserKeyword?, recordsPath? }` |
| `follows` | `departure` | `body` | — | goes with a person it is bonded to (`bondWith ≥ 0.5`), and **records that it did** — following somebody home is what earns the right to name it. ⚠ At a threshold whose room holds an armed `Hazard` it balks with one fixed line that names the ACT and never the cause: an animal that says *why* is a trap detector, one that just balks is an animal. `waiting` holds it | — |
| `feeds` | cadence (not ambient, not presence-gated) | `body` | — | eats from a `Feeder` or off the floor, through the same ingest bridge a person's meal uses. ⚠⚠ **Returns before reading metabolism** when there is nothing in reach and nobody owns the animal — a metabolism read reconciles, and for a stamped animal it integrates the whole absence, so the beat itself would starve an unowned stray. ⭐ One refusal sentence for four reasons (not hungry · turned · a nose finding what yours cannot); a bowl meal credits **nobody** and advances where home is, a hand meal credits the hand | — |
| `stokes` | candidate (`work`, presence-gated) | `hands` | — | on shift and serving here (`isFulfilling`), keeps the room's `Burner` going: lays FUEL in a cold or failing bed (`Burner.stoke`) and lights it (`light`), said aloud. ⭐ Fuel is a thing whose material is tagged `fuel` — `stoke` takes anything that burns, and the smith must not feed her hammer's handle to her forge; never off a counter. Repair's browser walk: nothing in the game lit the Hearthworks forge, so every paid metal mend was refused until a player lit it. Berta and the tinker (at the smelter) run it; the charcoal is spent, which is demand for the fuel trade | — |
| `homes` | cadence (not ambient, not presence-gated) | `body` | — | one visible step per beat toward `home`, breadth-first through exits it can actually traverse. ⭐ **Finding no path is the entire implementation of "lost"** — no flag, no timer, no announcement; a closed door is the whole of containment. Does not set off while a bonded person is present | `{ hops?: number }` |
| `tree-dialogue` | `engage` | `voice,attention` | — | none — reached via `open`, opens a `DialogueConversation` ([npc-dialogue.md](./npc-dialogue.md)) | the dialogue tree |
| `introduces` | `arrival` | `attention` | — | introduces the host to a newcomer (`learnIdentity`) unless already known | — |
| `consigns` | cadence (not ambient, not presence-gated) | — | — | a producer's hand carries floor stock to the host shelf and consigns it **as the business** — literal verbs via `forceCommand` (`get`, `wallet use house`, `shelf consign … --ask`) and **walks** between floor and counter — ⚠ the word `teleport` stood here and was stale: `logistics-forcing-function.test.ts` asserts neither brain calls it. It plans with `NavigationApi.routeBetween` and issues one `go <dir>` per `RouteLeg`, stopping on the first step that does not land | `{ stock, shelf, ask: {censusKey: minor}, defaultAsk?, batch? }` |
| `cellars` | cadence (not ambient, not presence-gated) | — | — | a fermenting trade's producing beat (fermentation P7; kernel commons because winemaking AND brewing bind it): bottle-and-consign a finished vat (the W0 seam stamps band + mark), `order` a crush/mash off the floor's unpriced work board and pour the bucket (pitching the house jar; the lager leg carries the cold mash to the cold store), the distills leg ignites the still and consigns spirit + gin, compound legs, a buys LIST on the house card — bounded, literal verbs, home in `finally` | `{ home, counterRoom, asks, crushes?, compounds?, distills?, lagerLeg?, buys?, vesselCategory?, vesselKeyword?, pitchJar?, inputKeyword?, inputMin?, batch?, buyEvery? }` |
| `handsover` | `arrival` + candidate (`work`, presence-gated), a seat's duty | `hands` | — | hands a finished piece made to order, kept on the fixture it names, to its owner: as they walk in, or when it is done while they wait; an arriving owner whose piece is not ready is told so ([retail.md](./retail.md) § Made to order) | `{ from: <fixture path>, early?: <line> }` |
| `observes` | candidate (`social`, presence-gated) | `hands` | — | ⭐ a person keeps a holiday of their people (culture-language D6): wants the beat when today is the holiday (its culture row's own entry, by path), its host is on shift and its prop is not standing on the fixture in the room; then clones the prop onto the fixture and runs the steps in order — a `free` step a described act, a `say` step speech, in a language if it names one. At the shift's end (`endsShift`, before the roster moves the host off — a throwing `endsShift` never strands the hand, the move still runs) it takes its prop down wherever the host is, saying `endLine` only where she stands by it; a beat that finds the prop standing off shift or the day over does the same. ⭐ The day is kept once: the host remembers the year (process memory), so a prop a guest walks off with is not re-cloned; a restart on the day re-lights it at most once. It reads a culture only by the path its config names (`lint:no-degree`'s `observes` reader). ⚠ An opening line must be a `free` step (`say` has no lead-in) | `{ culture, holiday, steps: ({ free } \| { say, language? })[], prop, on, endLine }` — [culture.md § Holidays](./culture.md) |
| `restocks` | cadence (not ambient, not presence-gated) | — | — | the keeper reads `EmploymentApi.stockSheetFor` (perception-scoped), groups shortfall by each par line's supplier, `wallet use house` / `buy` a unit at a time / `put … on` / `pour … into`, then busses (`get`, `wash`, `put … in rack`); stops at the first `insufficient-funds` | `{ shelf, rack?, bin?, batch? }` — fixtures only; the supplier comes from the par line |

(The trait-aware `converses` brain — cadence, claims `voice` — is documented
in [trait.md](./trait.md).) The speech/idle cadence brains declare
`requiresFree: [voice, attention]` so they fall quiet while the host is
mid-conversation (a `DialogueConversation` holds both slots) — the spoken
dialogue isn't muddied by ambient chatter.

### ⭐ Watched or not (cast-in-winter W5, D9/D10)

**Watched** is one predicate, `AttendedMixin.isWatched()` (on every
`Creature`, inner of the heat and the beat): a body with a
live session stands in this thing's place (a player is watched by
itself). It replaced `Behaved._hasAudience`'s own walk. Unwatched, a
host whose brains are all presence-gated holds **no beat timer at all**
(`_scheduleBeat` returns); one that composes a `presenceGated: false`
brain keeps the nightly beat for those brains only; a `live` NPC
(`isAlwaysSimulated()`) keeps its beat. When a body with a live session
arrives, the place calls `comeIntoView()` on every body there — an
`Attended` `@hook` the body's heat (reconcile, arm the wake) and the
beat (schedule, request) each chain — so the cast is brought current to
the state honest physics puts it in, the moment somebody looks.

⛔ **`shifts` and `covers` were retired (2026-09-30).** Presence and cover
are the **roster tick's**, not a brain's — the hand's `presence` (since
cast-in-winter W5; `offShift:` on the Business is deleted) — off shift a
hand leaves the narrative, unless a brain's `callsAt` calls it somewhere,
or it says `here` or a home (the `Offstage` parking room retired 2026-11-24),
`station:` on the seat, the move on each shift transition, and the cover
reconciled at the end of `tickBusiness` (so also on the first `order`). See
[employment.md](./employment.md) § Presence and cover.

⭐⭐ Worth keeping as the lesson: both brains **polled every 30 seconds to
notice an hourly flip** — 22 timer fires a minute across eleven rows to
catch up with a state that changes at most once per game hour. The flip is
the event. A poll in front of an event you already own is latency wearing a
brain's clothes, and the test for it is *who writes the state* — if the
answer is "the thing I am polling", the work belongs there.

⭐ **The roster is the schedule, and that makes opening hours a business
strategy.** There is no NPC scheduling system and none is planned: a
shop is closed at night because nobody is rostered, not because a clock
said so. A player-owned business therefore *chooses* its hours and pays
for them — night trade against night wages — so the 24-hour city is
something you build, not a default, and *"the one place open all night"*
is literally a rostering choice, never a carve-out.

⭐⭐ **Forced, or the hand's own act — two different things (sugar
build, 2026-10-20).** `forceCommand` stamps the frame forced, and a forced
frame is **unattributable by design**: `ExecutionContextApi.getActingAuthor`
returns null, so a driven act never lands on a player's name. That is
right for something done TO a body, and wrong for a hand's own WORK: every
maker verb (`mill`, `cut`, `cook`, `order`…) resolves its maker from the
acting author, and a forced one found nobody — the island's miller declined
`no-maker` at every bundle, and the shipped `cellars` brain's `order` had
declined the same way since it shipped. **A brain doing its own work uses
`executeCommand`** (`prints`, `cellars`' crush, and the sugar brains);
`forceCommand` stays for acts that are not the body's to own. Neither
skips a gate.

⚠ **A clock jump runs no brain.** Beats are real-time; a `WorldClockApi`
advance moves every clock-reconciled stock (a boil, a cure, growth) but
fires no cadence, so a wire drive or probe that jumps twelve hours sees an
NPC chain do nothing at all. Watch working hours in real time (the sugar
drive's `buyEstateBlocks`) and jump only the nights.

⭐ **`consigns` and `restocks` are the first brains that dispatch
commands.** Neither calls an Api that moves money: every act is a literal
verb through `CommandApi.forceCommand(host, text)`, so "no verb only an
NPC can use" is checkable, and a `buy` the house cannot afford declines
for the hand exactly as for a player. ⚠ **Cadence is real time only**
(`Behaved._parseTrigger` accepts `ms|s|m`); the head bartender restocks on
`cadence:10m`, the hands consign on `cadence:90s` — a game-time cadence
is a `Behaved` change nobody has needed yet.

## Dev workflow & isolation (path-based)

The isolate → verify → broadcast loop falls out of the path-resolution
grain — the same code at two paths is two independent hot-reload registry
entries, so "which path the spec names" *is* the isolation boundary and
"which path you reload" *is* the broadcast scope.

- **Isolate**: a work-in-progress brain at a distinct path (e.g.
  `/world/lounge/behavior/patrols-wip` — `/world/` is an allowed
  prefix) wired onto a throwaway test NPC; editing + reloading it leaves
  live NPCs on the canonical path untouched.
- **Broadcast**: promote the WIP module to the canonical
  `/lib/behavior/patrols` and reload that path — every live NPC
  re-resolving it picks up the new code on its next fire. NPC specs name
  a stable path; publishing swaps the *code behind* the path, no per-NPC
  edits.

The polished lease-scoped **sandbox**, the **holodeck**, and the
drafts→staging→**publish gate** are deferred (the access +
authoring-intelligence builds; see [cms.md](./cms.md)). They drop in
later for free **because** brain resolution stays purely path-driven —
no site hardcodes a brain's canonical path, and no registry assumes one
path per brain-name.

## Lent behaviors and the entry key (agent-taxonomy, 2026-11)

- **`behaviors:` inherits entry by entry** (`inherit: 'by-entry'`,
  `entryKey: 'brain'`): a child row keeps its parent's behaviors,
  replaces one by listing the same brain (or `as`), and drops one with
  `{ remove: <key>, why: <text> }` (templates.md § Inheritance).
- **An entry's identity is `as`, else the brain** — in the merge AND on
  the beat: two entries of one brain (the brewing hand's `cellars` for
  the brewhouse and the cold store) are two wirings with two intentions,
  and `Intention.key` names which. `fireBeat(name)` takes a key or a
  brain path. In a test world, **`testharness beat <npc> <behavior>`**
  (`TestHarnessApi.fireBehavior`, culture-language W9a) fires one beat
  through it — the behavior named by its `as`, its brain's path or its
  brain's last segment (`idles`), refused when two entries share the word,
  when none has it (listing what the NPC has) or when its wiring is not
  running: the staged twin of waiting for a line out of a pool.
- ⭐ **`lendBehaviors(source, lent)`** wires specs that are not the
  host's own row — a seat's duties ([employment.md](employment.md)) —
  through the same per-spec path as the row's, each under an optional
  `gate` checked at the candidate list, the cadence fire and the witness
  dispatch. Re-lending the same specs keeps the wirings (scratch state
  survives a shift flip); an empty list takes them back. Nothing lent is
  persisted. `getBehaviors()` is the row's own, then every lent spec —
  so `canEvict`, `converse` and `calledToAt` see the job too.

## CMS save-gate validation

References are validated at two points: at resolution time (the path
loads or `act` is skipped) and at the **save-gate**.
`CmsLogic._writeContent` calls `validateBehaviorPaths(data)` after
parsing a content template — for every `behaviors[].brain` string it
runs `StuffApi.resolveExport(path, 'brain')` and rejects the save with
`CmsError('invalid')` if the brain doesn't resolve, so a typo'd or
dangling brain path is caught at author time, not silently at spawn. A house's
`positions[].duties` are checked the same way (agent-taxonomy).

## Downstream seams

- **Traits** (next build) read the host inside `act(ctx)` to bias
  behavior; emission channels can later carry a disposition valence on
  the same act-signature. `act` is the obvious read-point — not built
  yet.
- **npc-dialogue Wave 2**: `tree-dialogue` / `intent-dialogue` are
  brains in the same `behaviors:` model; the `addressed` trigger is
  another `handleMessage` topic predicate (the speech frame already
  arrives; dialogue adds the directed-`--to` discrimination). The
  `BrainContext.perceived` shape is general enough to host a responder.
- **Reactability gap**: NPC ambient speech/emote runs under a
  `ScheduleApi` `runRoot` frame, which carries no `commandId`, so those
  acts aren't registered as reactable and NPC→NPC `reacts` are silently
  skipped (player-originated acts have a `commandId` and resolve). Fine
  for Wave 1; revisit when NPC acts should themselves be reactable.

## The cast

| Element | Lives in | Role |
|---|---|---|
| `BehavedMixin` + `Behaved` | `lib/behavior/Behaved.ts` | Reads `behaviors:`, wires triggers, re-resolves brains, runs slot contention |
| `BehaviorSpec` / `BrainContext` / `BrainStatics` / `parseTrigger` vocab | `lib/behavior/brain.ts` | The brain category contract + trigger alias table |
| `BehaviorBeat` | `lib/behavior/BehaviorBeat.ts` | Generic short `DurativeActivity` that holds a slot for the contention window |
| `BrainMoves` | `lib/behavior/BrainMoves.ts` | ⭐ How a brain moves its body (B107), bound into every `BrainContext` by both builders (`Behaved`'s and combat's): `go(direction)` — one step, by the `go` VERB for a host that gives commands (`executeCommand`, its own act), by the traversal for a beast (no verbs); `goTo(place)` — a walk over a route the kernel router plans (`NavigationApi.routeBetween`, on foot) within the row's `knows:` extent, a `go` at a time, stopping where a step does not land; `knows(place)` — is it inside that extent. Replaced the authored `ways:` lists, `BrainRoutes` and `Mobile.walkRoute` (R2-D8's hoist of five brains' copies) |
| The canned brains | `lib/behavior/{idles,random-chatter,wanders,patrols,greets,reacts,enforces,follows,feeds,homes,…}.ts` | Path-resolved strategy modules. ⚠ `shifts`/`covers` retired 2026-09-30 — presence and cover are the roster tick's; see [employment.md](./employment.md) |
| `NPC` | `lib/npc/NPC.ts` | `Character` + `Behaved` archetype — **substrate**; rows name a rung, not this |
| `CastMixin` / `Cast` / `Extra` | `lib/npc/Cast.ts`, `platform/agent/` | The identity rungs ([identity.md](./identity.md)) |
| `StuffApi.resolveExport` / `resolveExportSync` | `api/stuff.ts` | Path → fs → hot-reload registry brain-export seam |
| `validateBehaviorPaths` | `platform/idea/api/CmsLogic.ts` | Save-gate brain-path validation |
| `Mixins.Behaved` | `lib/mixin.ts` | Mixin registry marker |

## Cross-references

- [activity.md](./activity.md) — the consumed substrate: `SchedulerApi`,
  `EngagedMixin` slots, `SustainedEngagement` / `DurativeActivity`,
  `ScheduledEmission`. Behavior is its first *behavior* consumer.
- [hot-reload.md](./hot-reload.md) — `HotReloadApi.getCurrentExport`, the
  class-like export retention, the re-resolve-per-use HMR pattern.
- [messaging.md](./messaging.md) / [emotes.md](./emotes.md) /
  [comms.md](./comms.md) — the emission channels (`say`/`whisper`/`shout`,
  `emote`/`emoteFree`) and the `SensorMixin.handleMessage` witness seam.
- [reactions.md](./reactions.md) — `ReactionApi.actInfo` speaker-recover
  used to resolve the subject of a witnessed emote/speech.
- [time.md](./time.md) — `WorldClockApi` + `DefaultCalendar`, the
  game-clock guard `eats` and `prints` read.
- [cms.md](./cms.md) — the content surface NPC templates are authored in;
  the deferred holodeck / sandbox / publish gate.
- Seeding slate: [npc-behavior-slate.md](../slates/engine/npc-behavior-slate.md)
  (Waves 2/3, the Traits build, and the LLM/scripted brain tails live
  here). The Wave 1 requirements + plan were retired into this doc at the
  pre-merge sweep.

## `caters`: food taken to people (food-and-drink W18)

`lib/behavior/caters.ts`, the cook seat's duty (Stew's second, on Dave's Bar). ⭐ Nobody orders: the rooms say
what is owed. A member of the warren it `serves` with a person in it who could eat, and none of the seat's
`dishes` fit to eat, is owed the next in turn. One beat does the first that applies: a pie in hand goes to the nearest room
owed one (else back to the kitchen); a stale one of its own, or one of nobody's that has turned, is carried to the bin (a person's is theirs, and he touches neither it nor its slices); a room owed one gets one baked
and walked out; ⭐ and last, once in `houseEveryS`, the house's own get one, left on the kitchen counter (R31): the hungry of
the house find it by `Patron.setOutAtWork`. While one there is good he bakes no second, and it goes out to no room.

- **`critical` with a pie in hand, `pressing` when one is owed, else `idle`**, so the cleaning seat's `tidies`
  (`wanted`) has the body the rest of the time. While a place in `first` is past its house rule it asks for
  nothing; after `patienceS` one pie goes out anyway, or a stain no wash lifts would starve the room.
- **`dishesInTurn(dishes, room, turn)`** is the one place that decides which. It reads no palate, culture or person. One
  he has not the makings of is passed over for the next he has, and waits for its turn to come round again.
- **It makes a dish by typing the trade's command** (`by: cook pizza with olives`). ⚠ A brain has no acting author
  outside a command, so `CraftingApi.craft` from a brain answers `no-maker`; and what the cook can make is what its
  dossier says (Stew: baking *proficient*, cooking *competent*). What a dish is made of that is itself made it makes
  first (`prepares:`, the dough leavened as it goes), and what the kitchen has under a making's worth of (`pantry:`,
  kilograms) it fetches off the house's shelf (`store:`), so the par sheet sees it gone and the head bartender orders
  more. ⚠ The sheet counts what has turned as stock, so a fetch brings that off the shelf first, and it goes in the bin. With a bare shelf it does nothing, says nothing, and looks again after `retryS`.
- **`tidies` finds its own way back**: standing somewhere none of its round leads out of (the kitchen, a room off the
  lounge), it leaves by the way there is.
- ⭐ **It walks by its own steps, not `goTo`**: a warren's side rooms are clones of one row, so a route over the map
  cannot tell them apart. Every step is a `go`.

⭐ **The bar's juice is `restocks`' too** (R22): a seat lent it with `presses: [{ juice, by, keepL }]` puts one fruit a
beat through the press when what is behind the bar runs under `keepL`, and says nothing. The bartender's seat has it and
nothing else of the back loop.

## `tidies` and the restroom errand (sanitation, 2026-12)

- **`tidies`** (`lib/behavior/tidies.ts`) — a keeper's round over the places its seat keeps: it walks the configured
  ways, dwells where nothing is due, and in each room does what is due through the objects' own methods, saying the
  row's line — wash what is past the norm, refill an empty holder or dish from the store, collect the house's
  glasses, carry anything else loose to the lost-and-found box, note a broken toilet once. It stands down while
  another holder of its seat is on shift, picks up only what its hands hold, and skips a refused step. Stew's.
- **`fends` gains `relief`** — wanted at *need*, pressing at *now*; `answerFor('relief')` reads the premises' amenity
  answer (the title claim's, through `relieve`'s refusal facts); the errand steps away, goes, washes by its work's norm (`staffWash`), and comes back (*steps away.* /
  *comes back.*); the way back presses, and the errand ends when it is done.

See [sanitation.md](./sanitation.md).

## History

Wave 1 — the `Behaved` mixin, the seven canned brains, the path-resolved
brain category + `StuffApi.resolveExport`, the thin `NPC` class, the
CMS save-gate, and the Dave's Bar cast — landed on
`feature/npc-behavior-build` (MR !90). It is the first **behavior**
consumer of the activity substrate (respiration was the first engagement
producer). The requirements and plan docs were retired into this
subsystem doc at sweep time per the workflow's artifact-retirement rule.

## `doorman` and `remarks` (2026-10-17)

`doorman` implements the `judge` seam on `BrainStatics`: a `KeptDoor`
exit asks a keeper on either side, and HE decides he is on duty (on shift
for the door's `keptBy` house) and judges by the dress code on his row;
the refusal is his words. `remarks` is a `greets`-shaped arrival brain
keyed by the arriver's outer garment. See [cleanliness.md](./cleanliness.md).

## Who a greeting is for

`_dispatchMovement` keys on the frame's audience tag. `audience:actor` is the
host's own move: it reseeds `_seenPlayers` from the room and greets nobody, so a
shopkeeper back from the yard does not greet the room. `audience:witness` is
somebody else's, and the occupant delta names exactly who arrived. The room's
audience (`_currentPlayers`, `_hasAudience`) is a body with `hasLiveSession()`: a
linkdead player still counts (they are coming back), and a body stood up with no
session does not.

## History — `callsAt` (persistence-model, 2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654): the optional
`BrainStatics.callsAt` and `Behaved.calledToAt` replaced the `Offstage`
room's role for a regular — the roster tick brings a `frequents` regular
in on the hour its window opens and out when it closes.
`BrainMoves.stage` (the teleport into and out of an offstage room) is gone:
with no route, a brain's move is no move.
