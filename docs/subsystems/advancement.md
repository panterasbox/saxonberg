# Advancement — the measurement substrate

Advancement is how a character **grows**: the **Transcript**, an
append-only ledger of practice, and the **Competence** bands derived from
it per **Discipline** — the engine-level "physics" that turns situated
practice into a current estimate of what a character is good at, and
confers verbs when that estimate crosses a threshold. This
build ships the **measurement layer** — Catalog, Transcript, Competence —
plus the conferral seam that makes growth observable, and a self-contained
proof harness. It is governed by the same **derive-don't-track** discipline
as [renown](./renown.md) and [chronicle](./chronicle.md): the estimate is
an *output you observe*, never an *input you set*.

Scope is the physics, not the content. The test for "is this physics":
*does it know what a sword is?* If yes it's content (deferred); if no it's
what this build owns. Loadout, guilds, the stakes engine, graph-propagated
evidence, estimator tuning, and per-verb signature authoring are all
deferred — see [Deferred](#deferred-seams-left-open).

## Three pieces

- **Catalog** — the authored, typed field-of-study graph. Each node is a
  `Discipline` (a field of study/practice at any grain); the graph is the
  impersonal shared canon.
- **Transcript** — the per-character append-only evidence ledger. Raw
  learning-events, never a score.
- **Competence** — derived on read over (Discipline × Transcript), **never
  stored**. Surfaced strictly as **bands** — the honesty firewall.

### Why there is no experience currency

There is no fungible XP to earn and spend. Each failure of the classic
MUD/D&D model is a lever this substrate flips: XP is **fungible** where
competence is domain-locked (so Competence is per-Discipline and
non-transferable); **instant** where learning resists cramming (so it
accrues one Transcript row per real act); **frictionless** where learning
lives at the edge of failure (so the BKT rewards near-edge evidence and
ignores trivial checks); and **decontextualized** where skill is situated
(so a deed is minted by the loop that resolved the act, never by a
training screen). Honesty and fun point the same way here — every
realism-fix is also a better mechanic. The one XP failure left standing,
*monotonic* growth with no upkeep, is answered by the deferred loadout
(capacity, never clock-decay), not by the estimator.

## Catalog — `Discipline` in a `DisciplineCatalogue`

A `Discipline` (`lib/advancement/Discipline.ts`) is a **pure-data leaf
`Idea`**, mirroring `Topic`: authored as a template under
`/platform/idea/Discipline/<key>`, read by the catalogue directly from
`template.data`, **never cloned as live Stuff**. Fields: `key`, `channel`
(`skill | knowledge | conditioning` — the procedural / conceptual / bodily
split), the three typed edge lists, and `conferrals`, and `verb` (the
command that makes one of its recipes in one go, `bake`; what a first making by
hand is told to try, [crafting.md](./crafting.md)).

⭐ **Read raw, so the catalogue applies the class's defaults itself.** A
row with no `channel` is a skill (`DEFAULT_CHANNEL`, !782 — the agent-rows
`--fix` had cut `channel: skill` from 87 rows as the class default, and
every one vanished from `competence`), empty edge lists read as `[]`, and
**abstract rows are skipped**: two kinds carry family lines —
`/platform/idea/Discipline/kind/knowledge` (`channel: knowledge`, the
ISCED-F fields the practiced skills hang under) and arcana's
`/system/arcana/idea/Discipline/kind/magic` (`iscedf: "0288"`, the 18 grid
disciplines). A kind has no `key`. `lint:row-repeats` lists this
catalogue in `RAW_READERS`, so `--fix` cannot cut a line it does not
default (templates.md rule 11). ⚖ **No discipline changed pack** in the
idea-rows build (2026-12-05): the platform's own verbs or rows exercise
cooking, butchery, smithing, diving, medicine, mixology and ropework, and
platform rows name bartending and retail sales as edges, and a missing
discipline throws.

**`key`, not templatePath, is the durable join.** Edges and Transcript rows
reference a Discipline by its `key` (`'mixology'`), distinct from its
templatePath — so re-pathing / re-parenting the Catalog (additive
evolution) leaves edges and recorded evidence valid. Precedent:
`Topic.topic` / `Emote.verb` are domain keys separate from the path.

**Reality-seeded — the `iscedf` anchor.** A Discipline carries an optional
`iscedf` field: the UNESCO **ISCED-F 2013** field-of-education code it
classifies under (e.g. `'1013'` Hotel, restaurants and catering for the
bartending cluster; `'1014'` Sports for darts; `'0416'` Wholesale and
retail sales for appraisal). This is the same reality-seeded pattern
materials (`formula`) and species (`binomial`) follow — the impersonal
canon references the standard the world's learning institutions actually
use. `''` when there is no field-of-education anchor (a `conditioning`
Discipline like alcohol-tolerance is bodily adaptation, not a field of
study). Authored and stored; **inert in v1** (designed in for the academy /
LMS bridge, which will map real coursework onto Disciplines by code).
Authoring the *full* ISCED-F parent spine — broad → narrow → detailed field
nodes the bar leaves `specializes` under — is deferred content; v1 anchors
the leaves to the standard via the code.

**Edges are fields on the node** (`requires` / `specializes` /
`synergizes`, each a list of Discipline `key`s) — mirroring `Entry.relation`,
no separate edge documents. They are **authored and stored**; their runtime
*consumption* (prerequisite gating, evidence propagation) is deferred. The
graph is real and queryable; the estimator just doesn't walk it yet.

`DisciplineCatalogue` (`platform/idea/catalogue/DisciplineCatalogue.ts`,
`/platform/idea/catalogue/DisciplineCatalogue`) is a **lazy dictionary**: an `Idea`
warming a `Map<key, DisciplineDescriptor>` in `onCreate` from one
`Template.findByClass` (listed `LAZY_DICT` in `check-template-scans`) —
the descriptors it keeps (stock, conferrals, specializes) are the data
every reader needs, so no per-discipline Idea is stood up. Read-only
canon — no runtime mutation surface. There is no derived fallback: a
Discipline either exists in the canon or it does not.

⭐⭐ **No pack `boot:` entry; stood at boot as `CraftingApi`'s declared
`needs`** (documents path identity, 2026-11-09 took it off the boot list;
load-on-use W10 put it in the Api's `needs` — disciplines have no Api, and
crafting is where a recipe's discipline is read). Discipline keys
stay bare and flat (700+ citations across five roots; namespacing arrives
when a custom discipline needs it — the owner: *"we want a deep skill tree
in the game"*), so the dictionary stays as `key → descriptor`. No reader
readies it (W10 deleted `AdvancementMixin`'s and the craft act's
hand-readying): `bandsForImpl`, `conferredVerbsImpl`, `competenceBandFor`,
`refreshConferrals`, the sync digest (`competenceDigestCached`) and
`withConditioning` all read a dictionary resident from boot. A cold read —
`DisciplineCatalogue.ensureCache`, the mixin's `catalogue()`,
`Employed.fulfills` — throws `DocumentNotResidentError`; there is no cold
digest. `refreshConferrals` skips a host with no command stack
explicitly.

### ⭐⭐ Prefer SPECIALIZATIONS — the standing preference (2026-09-04)

> **User: "in general I want a lot of specializations — more than we've
> been building up to this point … let things diverge when the game allows
> for it."**

The catalog is a *"field of study/practice **at any grain**"*, and
`specializes` already runs four deep (`mixology` → `bartending` →
`catering` → `services`). The tree is built for depth; it has simply not
been used that way. **The default is now to split, not to lump.**

⭐ **The test is "when the game allows for it" — and that is checkable:**

> **Specialize when the SIM already tells the two practices apart.** A
> different verb, a different instrument, a different failure mode, a
> different trade pack. If the world already distinguishes them, the
> register of learnable crafts should say so too.

Worked both ways:

- **Brewing / winemaking / distilling** — three trade packs, three floors,
  three profiles, three sets of verbs. The game distinguishes them
  completely, so they are **three Disciplines**, not one `fermenting`.
  (`distilling` was already split out; the other two follow.)
- **A pantry hand vs a bottling hand** — same brain, same act, no
  mechanical difference. **Not** Disciplines. Those are *positions*, and
  positions live on a Business roster.

⚠ **The ISCED-F anchor does not gate the split** — `distilling`,
`fermenting`, brewing and winemaking all sit at **0721**. Sharing a code
means they are the same *field*; it does not mean they are the same
*practice*. The anchor answers *"is this a field of study at all?"*; this
test answers *"is it its own branch?"* Two questions, both worth asking.

⚠ A full pass over every Discipline tree in the game is planned and is not
any one build's — until then, **let a branch diverge the moment the game
earns it** rather than waiting for the pass.

## Transcript — a sibling store, not a chronicle realm

`TranscriptEntry` (`lib/advancement/TranscriptEntry.ts`) is a plain
`Document` in its own `transcripts` collection (owner-indexed, one row per
sub-check — the chronicle spine, the `ContactsMixin` whole-array
anti-precedent avoided). It is the **sibling** of the chronicle, not a
realm inside it: the `deed` / `claim` provenance *concept* is reused, but
the schema is the structured learning-event
`{owner, kind, when, discipline, difficulty, outcome, tags}` — not
chronicle's narrative `text` / `order` / `who`. The renown↔regard
"sibling, not child" relationship.

- **deed** — a world demonstration (you *did* the thing); minted by a
  consumer loop at the moment of resolution.
- **claim** — a study / LMS attestation (you *studied* it); the academy
  faucet. Defined for the deferred learning-platform bridge; no consumer
  mints claims this increment.

`owner` is the durable character `templatePath`; `discipline` is the
Discipline `key`. The Transcript is *what happened*; re-legislating the
estimator re-scores history without rewriting a row.

## The act-signature — the unit of credit (cross-lane seam)

`ActSignature` (`lib/advancement/ActSignature.ts`) is the authored
decomposition of one messy in-world act into per-Discipline **sub-checks**:
`{discipline, difficulty, outcome}` triples (an authored Q-matrix). The
decomposition isn't inferred — it's *how the action was built*; the engine
already runs the sub-checks to resolve the action, and the Transcript just
records each as its own row (the owner's `creditSignature` explodes a
signature into N rows sharing one timestamp).

**One output** (tropes build 1, 2026-11). A signature carries Discipline
evidence only — the old `dispositionValence` channel and its graft are
retired; what an act says about a CHARACTER is a trope's reading
([narrative.md](./narrative.md)).

⭐⭐ **The exercise record.** An act's Discipline is named by its
DEFINITION — the recipe, joint, operation or host kind (`exercises:`) the
act already uses — and credited by `recordExercise(Exercise.from(path,
row), { outcome, difficulty?, counterparty?, ending? })`. The transcript row
names its `definition`, `beat` (`attempt` / `aid`), `counterparty`, `ending`
and `actId`. A failure is credited with its outcome; `ending: 'abandoned'`
(work its own actor walked away from — the scheduler writes it for an
`ExerciseActivity` engagement) is recorded and dropped from the fold.
`creditDeed` / `creditSignature` are the legacy door, a falling count
(`lint:discipline-by-name`).

**Difficulty is a world-measurement, not a tag** — the route's length, the
lot's ambiguity, the live competition. You can't farm a hard attempt by
relabeling.

## Competence — derive-on-read, bands only

⭐ **Except a conditioning Discipline, whose band is a body read.** A row
with `stock: <reserve>` (`wind`, `alcohol-tolerance`) has its band
derived as a threshold over that biological reserve
(`ExertingMixin.conditioningBand`), overlaid on the transcript fold at
every read surface (`withConditioning` in `Advancement.ts`) — no
Transcript rows, no fold. It fades while you play and not while you are
away because the STOCK does. See [exertion.md](./exertion.md).

`Competence` (`lib/advancement/Competence.ts`) is a **pure, stateless
value-object**: `Competence.derive(evidence)` folds a Discipline's
> ⭐⭐⭐ **Why the band and not the number — the `bands-not-theta`
> argument** (written 2026-09-29 in
> [lens #28 · The State Machine](../lenses/28-the-state-machine.md);
> its previous justification was retired when `measurement.md` Part 6.3
> was scoped to declared standards). Three legs:
> **epistemic** — a derived value's precision belongs to the *formula*,
> not the *evidence*, and `theta` over six transcript rows prints to any
> number of decimals without one of them being warranted;
> **cognitive** — *too many states confuse and overwhelm*, so the band is
> state compression at the **presentation** layer while the model keeps
> everything; and the load-bearing one,
> **structural** — **a band is not a rounding of `theta`. `theta` is the
> estimator and the band is the attribute**, because if competence is
> derived then the state space this design actually declares is the band
> vocabulary and `theta` is how you decide which band you are in.
> ⚠ None of this makes `theta` secret — B3 stands and it may be read (see
> below). It settles which one is **the modeled state.**

Transcript rows (in `when` order) into `{theta, band}`. **Nothing is
stored** — unlike renown's materialized `RenownStanding`, there is no
aggregate collection and no recompute schedule. Drop nothing, replay the
evidence, get the identical estimate.

The estimator is a per-Discipline two-state **BKT** with two difficulty
couplings that buy the desirable-difficulty property for free:

1. **Difficulty-modulated observation** — harder checks carry higher `slip`
   and lower `guess`; the easy end has a *high* guess (almost anyone passes
   a trivial check). So a trivial success and a formidable failure are both
   *unsurprising* and barely move the estimate; near-edge evidence
   dominates. Grinding trivial checks is a leveling-mill the math forbids.
2. **Difficulty-gated learning (ZPD)** — the BKT transit (learn) rate is an
   inverted-U over difficulty (~0 for trivial, peaking at hard): *how much
   you learn* tracks practicing at the edge of your ability.

Each Discipline is estimated **independently** this increment (no edge
propagation). The BKT parameters are fixed constants; numeric calibration
is deferred.

**The honesty firewall is "no quantity without a referent."** The internal
`theta` has a referent (competence *in a Discipline*) and may be read by
future instruments, but the **only surface is the band**
(`untrained | novice | competent | proficient | expert`, in
`lib/advancement/CompetenceBand.ts`). The owner's `competenceBandFor` /
`bandsFor` return bands; the scalar never crosses the Api boundary. You
learn you've improved the way you would in life — the lock that beat you
last week clicks open — not by watching a meter.

## Conferral — the knowing→doing seam

> ⛔ **RETIRED by decision 2026-09-24 — this section describes shipped
> code that is to be removed.** A competence band must not confer verbs:
> **the verb is global and the OUTCOME is graduated.** A vanishing verb
> teaches nothing, and absence cannot carry a reason — the replacement is
> a refusal that names what lifts it. The content tree had already
> decided: across every pack exactly ONE conferral is declared
> (`mixology` → `flourish`), and `wind.yaml` says in a comment that a
> conferral rule there *"would be a no-op push."* The case, the
> replacement and the removal work are in
> [advancement-slate](../slates/society/advancement-slate.md) § *Verb
> conferral is retired*. ⚠ Competence itself is untouched —
> derive-on-read, bands only, the honesty firewall intact; what is
> retired is what a band AUTHORIZES, never what it MEASURES.

Crossing a competence band **confers verbs** (the way membership and
augments do). A `Discipline` declares `conferrals: {band, verbs}[]`; at or
above `band`, the `verbs` (yaml-paths) become afforded.

Because Competence is derive-on-read, a band crossing has **no event of its
own** — the only band-mover is a Transcript append. So
every `creditSignature`/`creditDeed` re-invokes the owner's
`AdvancementMixin.refreshConferrals` after every append (narrowed via
`MixinApi.hasMixin(owner, Mixins.Advancement)`). The refresh reads
the owner's `conferredVerbs` (the pure band × Catalog-conferral
decision), resolves the yaml-paths to `CommandDefinition`s, and reconciles
the giver's affordance stack — `popCommandSource` then a conditional
`pushCommandSource`, mirroring the hosted-app delta. The affording
`source` is the `DisciplineCatalogue`, so `getAffordances` attributes the
verb to "your competence in the catalog." A read-time-dynamic
`getAffordances` was **rejected** — it's a hot sync path and a band read
touches Mongo.

`AdvancementMixin` (`lib/advancement/Advancement.ts`) is composed
**outermost** on `Character` (above `CommandGiverMixin`, whose surface it
pushes onto). It holds no per-character state (advancement is
derive-on-read), only the static self-view contribution and
`refreshConferrals`.

## The owner face on `AdvancementMixin`

The Api OO sweep retired `AdvancementApi`/`AdvancementLogic`: the family
lives ON `AdvancementMixin` (`lib/advancement/Advancement.ts`), P4-named
per ledger — `creditSignature` / `creditDeed` / `transcriptEntries` /
`competenceBandFor` / `competenceBands` / `conferredVerbs`, plus the two
sync fold-cache reads (`practicingCompetenceCached` /
`competenceDigestCached`, over `DerivedStandingCache`). The credit
mutators are UNGATED with the seal (the writer set is every acting
controller and engagement, kernel and packs alike — an honest ungated
seal beats a FromModule glob) and end with `refreshConferrals()`.
Callers narrow with `MixinApi.isAdvancing`.

⭐ **The reads are gated in the read** (privacy-holes, 2026-12), so every
route — `competence`, the card, `eval`, a pack — gets one answer:

- **The band reads** (`competenceBands`, `competenceBandFor`,
  `bestBandFor`, the `*Cached` reads) answer a player's bands to the
  owner, the system, and whoever their **`privacy.competence`** admits
  (`public` by default); else `competence-kept-private`. An authored
  character's are public.
- **`transcriptEntries()`** — a player's **rows** are fixed-audience: the
  owner or the system, else `history-not-yours` (*"You may read only your
  own history."*). No setting widens them. A player is told by the owner
  key (`PlayerApi.isAvatarIdentityPath`), so an authored character's rows
  stay public.
- **A mechanic reading another body's band reads as the world**
  (`AccessApi.asWorld` in the logic tier): the combat snapshot of every
  combatant; **`EmploymentApi.workingBand(person, discipline)`** — one read
  for the tariff's fulfilling hand and an organization's applicant (a thing
  and a mixin cannot elevate, so they ask `EmploymentLogic`); and
  **`LocomotionApi.waterBand(body, discipline)`** — a body's own
  swimming/diving band, which `Respiration.warmWaterBands` warms inside
  whatever act moved it (led, pushed, a stranger's tick). Without it a
  private swimmer was floored to *untrained* — privacy changing physics.
  ⚠ The census's lesson: a band read whose receiver is not provably the
  actor is a site to audit.

### The retired split (historical)

The gated `Api` ↔ HMR logic-singleton split (the `ChronicleApi` /
`ChronicleLogic` boilerplate; connection-gated via `PersistApi`,
`lint:pm`-locked). Surface:

| method | role |
|---|---|
| `recordSignature(owner, signature, opts?)` | explode an act into per-Discipline rows; trigger the conferral refresh |
| `recordDeed(owner, subcheck, opts?)` | single-Discipline `deed` convenience |
| `entriesFor(owner, discipline?)` | owner-scoped (optionally per-Discipline) raw reader |
| `bandFor(owner, discipline)` | the derived band for one Discipline (bands only) |
| `bandsFor(owner)` | a band per Discipline with evidence (the self-view read) |
| `conferredVerbs(owner)` | the verb yaml-paths the current bands confer |
| `practicingCompetenceCached(owner)` | **sync** — the one Discipline being practiced |
| `competenceDigestCached(owner)` | **sync** — the whole projection (the digest) |

### ⭐ The competence digest

`practicingCompetence` answers *what am I working on*;
**`competenceDigest`** answers *what do I know* — every Discipline with
evidence and its band. Both ship as subscribable fields on
**`AdvancementMixin`** — the mixin that owns the subsystem, not on
`Avatar` — so the client's self-view reads them live.

### ⭐ Competence is expressed uniformly for players and NPCs

`ownerKey` is `getIdentityPath()`, so an NPC has always been able to own
a Transcript, and `Character` composes `AdvancementMixin`. Putting the
descriptors on the mixin is what makes that reachable: Dave the Barkeep
has the same competence fields a player does.

The read gate is deliberately **asymmetric**:

| Host | Who may read |
|---|---|
| player-controlled (`getPlayerId() !== null`) | **self only** — the live fields keep their own gate (`competenceSubject`) and do not widen with `privacy.competence public`; the band *reads* follow the setting (above) |
| anyone else (an NPC, a fixture) | **any viewer** |

A player's competence is their own. An NPC's is a fact about the world —
Dave being good behind a bar is a thing you can learn about Dave. A
self-only gate on both would make the field *defined* on every host and
*answerable* on none, because an NPC never subscribes on its own behalf.

⚠⚠ **This is uniform EXPRESSION, not uniform authoring.** Nothing writes
an NPC's Transcript except combat (`CombatLogic` records against
`actor` / `state.combatant`), and the only authoring path is `practice`
— a wizard, self-only dev harness with no target argument. So most NPCs
read as the floor in every Discipline, and **there is currently no way
to state that Dave is good at bartending.** That needs an authoring
path, and the fork is whether an authored competence is *declared* on
the NPC/species (a floor `bandOf` maxes against) or *seeded* as
synthetic Transcript rows — which differ on whether `bandOf` stays a
pure derivation over real evidence, a property this whole subsystem
leans on. Unresolved; the read side is already correct for when it
lands.

⚠ `undefined` from these descriptors is **ambiguous by design**: it
means both *the gate withheld this* and *the fold has not landed yet*.
A subscription treats them alike (omit the field), but a caller that
needs to observe the gate must prime the fold first.

They are the **sync** faces of an async ledger: `bandsFor` awaits
`transcripts`, and a `subscribableFields.read` cannot. Each rides a
`DerivedStandingCache` whose loader does the async fold and whose
invalidation is the ledger's own `{ durableSubject }` poke —
`undefined` means "the fold has not landed yet", which is a legitimate
answer the descriptor passes straight through.

⚠ **Derive-on-read; there is no stored total.** The band is already a
derivation over an append-only ledger, so a cached *total* would be a
second source of truth for a number the ledger owns, and the two would
diverge the first time a conferral landed without going through it. The
cache above is a **fold cache**, not a stored figure: dropping it costs
a recomputation and loses nothing.

## The proof harness

Lane 2's real craft verbs don't exist on this branch, so the loop is made
exercisable standalone:

- **`practice <discipline> [difficulty] [outcome]`** (`cmd/system/`, a
  **test-world verb** — `testOnly` + `requiresTestWorld`, the `testharness`
  shape; absent from any played world, whatever the credential) — the
  harness that fabricates one `deed`, standing in for real practice.
- **`competence [<subject>]`** (`cmd/charactergen/`, the `chronicle`-verb
  shape) — the **bands-only** view; afforded by `AdvancementMixin`'s
  static `commandContributions.self`. ⭐ **It takes a subject since the
  identity build**: an authored character's competence is a fact about
  the world any viewer may learn; a **player's** answers by their
  `privacy.competence` (privacy-holes — the inline refusal went; the read
  refuses `competence-kept-private` and `reportFailure` words it). ⚠⚠ It was zero-arg and self-only before, so *the gate was open
  and there was no door* — nobody could ask what Dave is good at, and the
  permission model was describing a capability that had never run.
  Subject resolution is shared with `chronicle`
  ([chronicle.md](./chronicle.md)).
- **`flourish`** (`cmd/social/`) — a self-contained placeholder verb the
  Mixology Discipline confers at `competent`. It is in **no** static
  contribution, so seeing it appear IS the demonstration that advancement
  opened a door.

Seed Catalog (`seeds/lib/advancement/Discipline/`): the Dave's-Bar
practiced leaves — `bartending` (school), `mixology` (`requires`
recipe-knowledge, `specializes` bartending, confers flourish at
`competent`), `recipe-knowledge`, `appraisal` (`synergizes` mixology),
`darts`, `alcohol-tolerance` (conditioning) — hung under a real **ISCED-F
spine** of structural field nodes: a Services branch
(`services` 10 → `personal-services` 101 → `hospitality-catering` 1013 +
`sports` 1014) and a Business branch (`business-admin-law` 04 →
`business-administration` 041 → `retail-sales` 0416). The result spans all
three channels, all three edge kinds, and a five-grain chain
(`mixology` → `bartending` → `hospitality-catering` → `personal-services`
→ `services`) — the reality-seeded taxonomy made visible. The structural
field nodes carry `channel: knowledge` (a field of study is a knowledge
domain; the skill / conditioning distinction is a leaf attribute) and the
`alcohol-tolerance` conditioning leaf carries no ISCED-F code (bodily
adaptation isn't a field of study). The slice is illustrative, **not
exhaustive** — the full ISCED-F is content authored over time.

Later builds seed their own leaves the same way (pure data, zero code): the
combat build's `melee-combat` / `blades` (the bar-fight build adds
**`unarmed`**, the fisticuffs sibling of `blades` — credited on an
innate-instrument exchange), and the concealment build's
**`awareness`** (`channel: skill`, `iscedf: "0288"`) — the perception /
attention Discipline that grades a viewer's effective perception (the
`capacity` term), the reach of an active `search` / `look`, and `disarm`.
It carries **no `conferrals`** (`search` / `look` / `disarm` are universally
afforded; competence only *grades* them, it doesn't gate the menu). See
[concealment.md](./concealment.md).

The stealth & deployables build seeds `awareness`'s opposed sibling —
**`stealth`** (`channel: skill`, `iscedf: "1032"`, no `conferrals`) — the
hiding face of the same contest: it grades a hider's derived concealment
level (`PerceptionApi.hideLevelFor`) and a placed trap's concealment, where
`awareness` grades the watcher trying to see through them. One contest, two
competences. See [stealth.md](./stealth.md).

The magic build seeds the **grid** — 18 leaves (`magic-{create,destroy,
control,transform,perceive}` verbs × `magic-{fire,…,storm}` nouns, each
`channel: skill`, `iscedf: "0288"`, verbs `synergizes` every noun), the
biggest single Catalog contribution yet. Deliberately **no `conferrals`**:
the `cast`/`spells` *verbs* ride `CasterMixin.refreshCastingAffordance`
(the `refreshConferrals` mirror — a dynamic self-push at `PlayerMixin.enter`,
since the self bucket collects class statics only), and per-spell access
is a **band gate at cast time on BOTH of a
cell's axes** (`requiredBand` vs `bandFor` — competence IS access), so a
spell's floor rises with its power without a conferral row per spell.
Every cast credits both axes as two subchecks of one `ActSignature`. See
[magic.md](./magic.md).

The combat-formations build seeds **`command`** (`channel: skill`,
`iscedf: "0413"`, `synergizes: [melee-combat]`, no `conferrals`) — reading
a fight and directing others through it. Its deeds mint only for
formation policy work performed *for someone else* (an interception
taken, an armed opening an ally cashed, a captain's call landing, the
coup directive, the formation shift), so a master/captain advances the
one discipline that cannot be ground solo — the teaching payoff. See
[combat-formations.md](./combat-formations.md).
## ⭐⭐ Seeding a band — `Competence.seedRunFor`, the estimator's inverse

The identity build settled the fork this doc named and could not close
(*"which differ on whether `bandOf` stays a pure derivation"*): **a
competence claim is SEEDED EVIDENCE, never a declared floor.** The
chronicle/trait precedent had already answered it — seed evidence, mark
it `claim`, and the derivation stays pure. A floor felt necessary only
because nobody had the claim marker in view.

`Competence.seedRunFor(band)` is the inverse of `bandOf`: the shortest
run of `(difficulty, success)` rows whose fold lands exactly on `band`.
It lives beside the estimator it inverts so the two cannot drift —
re-legislate the constants and the seeds follow, which is the same
re-scorability every ledger here has.

⚠⚠ **It is SEARCHED rather than tabulated, and that is not decoration: a
fixed difficulty cannot reach every band.** Measured against the shipped
constants, a run of `easy` successes **saturates at θ≈0.612** — it can
never reach `proficient`, however many you write — while `hard` reaches
`expert` in four. A table would have silently produced a character who
asserts `expert` and reads `competent`.

⭐ Difficulties are tried in **ascending** order, so a character's seeded
history is the gentlest one that honestly warrants the claim — and the
arithmetic then says something true about the world: **you do not become
an expert by doing ordinary things very often.** Nobody wrote that rule;
it is the desirable-difficulty design showing through.

`lint:dossiers` runs the same function and compares its fold to the
author's `asserting:` — the assert-vs-derive check, possible only because
the estimator is a pure function of its evidence. See
[identity.md](./identity.md).

## ⭐⭐⭐ `seededBandFor` — what an author wrote down, kept separate

Two reads on `AdvancementMixin`, and they are deliberately **different
questions**:

| read | question | folds |
|---|---|---|
| `competenceBandFor` | what can you currently express | every Transcript row you own, `suppressed()` by a recovering body |
| `seededBandFor` | what did your **dossier** license | `kind: 'claim'` rows only, **not** suppressed |

⚠⚠ **Only the dossier writes `claim` rows** (`CastMixin._seedDossier`), which
is what makes the authored shortcut structurally unavailable to a player
rather than merely withheld from them. An authored barkeep can mix a standard
cocktail the first time anybody orders one; a player who has hand-built
twenty drinks still reads the FLOOR here, because nobody authored them.

⭐ `seededBandFor` is **not** `suppressed()`, and that is a decision: a
recovering body expresses less than it knows, which is right for
`competenceBandFor` and wrong here — *what an author wrote down does not get
worse because the character is hurt.*

Nothing adds the two together. The crafting gate reads whichever leg applies
and stops: the lived deed, or the seeded band. See
[crafting.md](./crafting.md) § `canMake`.

⭐⭐ **What makes this checkable at build time**, and the gate that does it:
`lint:dossiers` **rule 6** walks every house's seats and refuses an assignee
whose dossier claims nothing in a Discipline its seat `fulfills`. The read is
exact — never through `specializes` — because `seededBandFor` folds the rows
for the key it is *handed*. Censused at 3 and fixed to 0; the distilling
yard's only hand held a `fermenting` seat with no fermenting claim at all, so
its floor could never crush a wash while the seat read as staffed from every
other direction. See [lint-family.md](../lint-family.md).

⚠ A future academy/LMS faucet that minted `claim` rows would license recipes
at its band too. That is arguably right — an attested course licenses what it
taught — but it is a consequence worth meeting on purpose rather than
discovering.

## Disciplines the food-safety build added

- **`butchery`** — `specializes: cooking`. Two things answer to it and
  neither is a damage number: **how much** meat a carcass yields, and
  **how much of the animal's gut ends up on it**. Gut spillage is the
  dominant real contamination route and it is exactly what an unskilled
  hand does, so one band read decides both. ⚠ An expert still deposits a
  floor of it — the answer to that hazard has to be cooking and cold,
  never a good enough butcher. See [spoilage.md](./spoilage.md).

  ⭐ It is its own Discipline rather than a use of `cooking`, and that is
  the spin-out seam: when ranching brings volume and `trade-butchery`
  leaves `trade-cooking`, the move carries a verb and a controller — not a
  skill model.

## Disciplines the identity build added

The 39-character content pass asked what each character is good at and
found four crafts the register had no word for. ⭐ Each is anchored, and
the anchor is what keeps the register from filling with **job titles**:

> **A Discipline is a FIELD OF STUDY, not a JOB TITLE.** If you cannot
> anchor it to a real ISCED-F code, it is not a Discipline — it is a
> position, and positions live on a Business roster.

The test settles the hard cases immediately: *"pantry hand"* anchors to
nothing and correctly gets none (a hand practices their trade's
Discipline); *mining* anchors to a real field and gets one.

- **`mining`** — ISCED-F **0724** (mining and extraction). The metal
  chain shipped `hew` / `drive` (now `drift`) / `sink` / `shore` with **no Discipline
  behind them**, so a hewer who had cut a hundred yards of drift read as
  untrained at cutting rock. ⚠ A **sibling** of `colliery` (0722,
  materials), not a duplicate: the collier chars **wood**, the hewer cuts
  **rock**. Genuinely different fields, correctly different codes.
- **`guarding`** — **1032** (protection of persons and property). The
  watchpost sentry and Gus both do this for a living and the world had no
  word for it. ⭐ It pairs with the institution rule: *the watch is the
  body the sentry needs to answer to anyway*, so naming the craft and
  naming the body landed in the same pass. `stealth` shares the code — a
  **sibling**, and a pointed one: hiding from a watch and keeping one are
  the same field studied from opposite ends.
- **`brewing`** / **`winemaking`** — **0721**, both
  `specializes: [fermenting]`, under *Prefer specializations* below.

⚠ **Sharing an ISCED-F code does not argue against a split.**
`distilling` already sits at 0721 beside `fermenting`. A shared code
means the same *field*; it does not mean the same *practice*. The anchor
answers *"is this a field of study at all?"*; the divergence test answers
*"is it its own branch?"*

⭐⭐ **And treat the catalogue as more careful than it looks.** Every
anchor checked in that pass was deliberate, several carry their meaning
as an inline comment, and the one that looked wrong (`colliery` at 0722 —
suspected of meaning coal-mining) turned out to be right: this world's
collier is unambiguously the charcoal-burner. A new Discipline should
meet that standard — the code named, its meaning written beside it —
rather than assuming the existing rows are loose.

## `finance` (economic bootstrap, 2026-09)

A knowledge-channel Discipline, ISCED-F 0412 under `business-admin-law`
(`Discipline/finance.yaml`), credited on the giver — never conferred —
at every act that puts their name on paper: signing the Arrival Note,
`bank borrow` (granted or refused; the refusal is the lesson), reading a
book (`bank book`, `house book`), `wallet beneficiary`. The credit seam is
`BankingControllerBase.creditFinance` (`creditDeed`, `difficulty: easy`,
narrowed by `isAdvancing`); the NPC path credits nobody. See
[credit.md](./credit.md).

## `natural-history` (the species build, 2026-12)

`/platform/idea/Discipline/knowledge/natural-history` (ISCED-F 0511,
the knowledge kind) — **telling a living thing by its marks**. It is what
GENERALIZES where familiarity cannot: a `FieldMark`'s `skill` is the band
that reads it unaided, so a practiced eye names a creature it has never met
([race.md](./race.md) § *A creature is named to the rung you can tell*).
One Discipline for now; botany, zoology and mycology `specialize` it when a
trade needs the depth.

**It grows by looking, and counts the attempt** (owner ruling 2026-12-16).
`BeliefStoreMixin.noteSeen` — run in `PerceptionApi.observe`, never in a
controller — exercises it once per kind per game day for every kind seen at
`detail` that the viewer does not know by sight, **named or not**: at the
resolving mark's band when the read went by skill, at `trivial` (the
untrained grade) otherwise. Without the second half an untrained viewer
could never start it — every unfamiliar kind's marks ask `novice`. A kind
known by sight exercises nothing. `competence` shows it in the standard
form once earned (G7 — no new sentence, no per-band note), and like every
Discipline it **never fades on a clock** (G12).

Staged by `testharness competence <body> natural-history <band>`.

## Disciplines the trade packs seeded

The [trade-roster](../slates/trades/trade-roster-slate.md) gap report
named 22 Disciplines the lineage gallery would need; the trade packs have
since seeded eight of them, each as pure data beside its own pack, and four
landed under a different name than the roster proposed — the pack's word
for the practice, not the roster's word for the field: **`stockmanship`**
(0811, `trade-ranching`; the roster's *animal-husbandry*), **`mining`**
(0724, `trade-mining`; *extraction*), **`colliery`** (0722, `trade-fuel`;
*fuelcraft*), **`teamstering`** (1041, `trade-haulage`; *haulage*). Under
their own names: `textiles` (0723, with `dyeing` 0711 and `tailoring` 0723
beside it), `baking` (0721, `specializes: cooking`, `synergizes: [milling,
fermenting]`), `brewing` (0721) and `butchery` — ⚠ anchored at **0811**,
livestock production, not the roster's 0721. The packs also seeded rows
the roster never asked for: `smelting` (0715), `geology` (0532),
`silviculture` (0821), `soil-science` (0811), `milling` (0721),
`winemaking` / `distilling` / `fermenting` (0721). ⚠ The roster's
**`metallurgy`** was a *knowledge* row (the know-what under smithing) at
the same 0715; `smelting` is a skill and does not close it.

## Deferred (seams left open)

The loadout (capacity-not-decay, savings warm-up); guilds (venue / mentors
/ credential / membership-as-affordance); the Reserve-shaped stakes engine
(transient-deficit + played-recovery); **graph-propagated evidence** (the
Bayesian-net over `requires` / `synergizes` — edges are stored, unread);
the disposition-valence channel (lane 1's traits); per-verb signature
authoring across the command system; the skill-signature review gate;
learned signatures; estimator family/tuning; the raw-θ "spoiler" view; the
learning-platform sensor bridge (the `claim` faucet's producer); and
session-restore of conferred verbs at login (the evidence persists; a
login-time `refreshConferrals` wires it). All consumers beyond conferral
(guild exams, instrument reads, reputation) are deferred — the substrate
ships designed-for-them, ships none.

## Cross-references

- Seeding slate: [advancement-slate.md](../slates/society/advancement-slate.md).
- Precedents: [chronicle.md](./chronicle.md) (the append-only ledger),
  [renown.md](./renown.md) (derive-don't-track; Competence diverges by not
  materializing), [augmentation.md](./augmentation.md) +
  [command-routing.md](./command-routing.md) (the conferral / affordance
  seam), [persistence.md](./persistence.md) (`PersistApi` / `lint:pm`).
- Cross-lane: [npc-behavior-slate.md](../slates/engine/npc-behavior-slate.md)
  § *Traits are competence for dispositions* (the shared act-signature).


## `navigation` (the maritime build, 2026-10)

ISCED-F 1041, a sibling of `teamstering`. Competence buys INFORMATION —
the bracket on a sight, the bottom a sounding reads, how precisely the
reckoning is stated — and never an outcome: no conferral, no synergy, no
capability rung. Earned by `measure latitude` and `measure depth`. ⭐ A
pilot is NOT this Discipline: a pilot's knowledge is `told` claims.

## The standing witness

After each append is persisted, the ledger calls
**`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject })`** — a direct method
call on the one consumer that cares.

Every standing here derives on read, which works fine for a verb (you
ask, it computes) and not at all for a **live figure on a client**,
which has to learn its number changed without asking. This is that seam.

⚠ **It is deliberately NOT an `EventApi` broadcast.** The bus is for
genuinely global signals with unknown consumers; this has exactly one
known consumer, so it is a method call. An earlier cut of this build did
mint a bus event per ledger — six classes — and they were not merely
redundant, they were **wired to nothing**: the dependency index cannot
match a durable `templatePath` through a `ChangeSource`. See
[mql-subscription.md](./mql-subscription.md).

⚠ **After the write, never before.** A consumer that recomputes must not
read a ledger missing the row it was just told about.

## History

- 2026-12 — privacy holes (`6a8386634f..HEAD`, W4 + W5): band reads by
  `privacy.competence`; transcript rows fixed to their owner
  (`history-not-yours`); `workingBand` and `waterBand` elevate inside
  their logic; the combat snapshot elevates.
- 2026-12-05 — idea rows: the catalogue skips kinds and applies its
  defaults; the `knowledge` and `magic` kinds; no discipline moved pack.
- 2026-11-09 — documents path identity: the discipline dictionary left
  the boot list; it loads on a character's first band read and a cold
  read throws. See git log for the `reqs/documents-path-identity` branch.

## The fold is cached per owner (db-performance, 2026-11)

`bandsFor` read the whole transcript of its owner on every call. A third
`DerivedStandingCache` (`foldCache`) now holds the fold per owner, under
the practicing and digest caches, which derive from it. The ledger has one
writer (`buildAndSave`), which refreshes the fold before the two. ⚠ Inside
a sandbox circle the cache is bypassed — a circle reads its own stamped
rows beside the field's, so its view is not the cached one — and a deed
written in a circle does not refresh the field's fold. Tests that reuse an
owner id across a store reset clear it with
`DerivedStandingCache._clearAllForTesting()`.
