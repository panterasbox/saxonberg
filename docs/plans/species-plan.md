# Species — implementation plan

Executes [species-requirements](../requirements/species-requirements.md) (closed scope). **Kind:** refactor/sweep.
**Lead end:** kernel. A species becomes a base plus **capabilities** composed by **classes** (the material
decomposition's pattern, [race.md § Material substrate](../subsystems/race.md)); on that footing the build ships the launch
roster, honest bodies, five senses as a kind's, a species temperament, identifying a creature to a rung, telling and
marking, no species on a channel, and the image genealogy's data half. The reuse ledger is
[species-slate § Reuse ledger for the plan](../slates/world/species-slate.md).

⛔ **Product gaps found at plan time are listed in § Risks & opens → *Product gaps*. The build does not decide them**; where a
gap blocks a wave, the wave says what it builds without it.

## Grounding

Verified 2026-12-13 on `build/species` (`d66efd6cf5`, 21 behind `origin/master`). Paths from the repo root; `MUD` =
`packages/server/src/mud`, `SPN` = `packages/content/species-and-names/content/stuff/idea/species`.

**The class.** `MUD/platform/idea/species/Species.ts` (2,195 lines) is `SingletonMixin(VisibleMixin(Idea))`,
`boundaryRole: 'commons'`, ~45 persistent fields in one `fieldMeta`. `Clade.ts` beside it is `SingletonMixin(Zone)` with
`name` + `rank` (`CladeRank` already lists phylum…species; only kingdoms ship). `BodyPlan.ts` is untouched by this build.

**The rows.** 97 rows resolve to class `Species`: 10 abstract kinds (`SPN/kind/{animal,mammal,bird,fish,amphibian,arthropod,
cetacean,hominid,plant}` + `base-library/…/kind/fungus`) and 87 concrete, in 14 packs (species-and-names 24, trade-farming
23, trade-forestry 10, trade-fishing 7, test-fixtures 5, trade-ranching 5, and seven packs with 1–2). 41 are plants, 3
fungi. Four `Clade` rows exist (`SPN/{animalia,plantae,fungi,constructa}.yaml`); **every intermediate Linnaean folder is
empty**, and cat, wolf, shade and the seven fishing rows sit at no folder. A species reaches its kingdom by
`kingdom: <path>` stated on its kind (`mk-iv` states its own).

**How many rows state each field** (of 97): `sentient` 2 (hominid kind, mk-iv) · `sleeps` 2 (shade, mk-iv, both `false`) ·
`mind` 6 (`none` on bee and silkworm, `[]` on shade and mk-iv) · `visionProfile` 17 · `olfactoryProfile` 9 · `palate` 0 ·
`smells` 24 · `handlingRange` 10 · `biddability` 9 · `feedingStyle` 8 · `habitat` 6 (all fishing) · `habitatByStage` 1 ·
`naturalAttacks` 2 · `affordedGambits` 0 · `pays` 0 · `nameBanks` / `facultyProfile` / `bloodGroups` / `illustration` 16
each (the Homo rows only) · `innateMixins` 3 · `breeding` 6 · `phenology` 7 · `ageCurve` 15 · `vitalProfile` 38.
⚠ **`production` is not a field and no row states it**: taps are `produces:` on body modules (`lib/species/BodyModule.ts`,
`Body.producers()`, `lib/husbandry/Producing.ts`). Three row comments that say `production:` are stale.

**The Homo rows** (`SPN/animalia/chordata/mammalia/primates/hominidae/homo/`, all `extends: kind/hominid`): sapiens,
eldarinus, khazadicus, periannath, semiorcus, semieldarinus, infernalis, draconicus, gnomus, orcus (each with `adultMass` +
`stature`), and trollius, ghulius, koboldus, ogrus, satyrus, sensitivus (**none of the six states either**; sensitivus's
`illustration` is `species/sapiens.png`). `SPN/shade.yaml` `extends:` sapiens. The one construct row is
`SPN/constructa/metallica/tutor-bot/mk-iv.yaml`.

**Who reads `sentient`** — every site, and what it meant:

| site | reads it for | meant |
|---|---|---|
| `platform/idea/api/SpeciesLogic.ts:84` `isSentient` (fails closed on a cold species) | the door for the rest | — |
| `CombatLogic.ts:5032` `safeIsSentient` ← `:3486` (morale input), `:5077` (the harm row), `:5157`; cull vs defeat, yield, splash consent | terms, consent, blame | Personhood |
| `lib/behavior/combatant.ts:85` | a foe who can take a surrender | Personhood |
| the harm rows: `ConditionLogic.ts:1412`, `MagicLogic.ts:1470`, `lib/vitals/Vitals.ts:2255`, `lib/metabolism/Metabolic.ts:1949`, `lib/hazard/Hazard.ts:499`, `platform/idea/Ship.ts:2388` → `AccountabilityEvent.sentient` | the crime rule | Personhood |
| `ConditionLogic.ts:388` `shockWitnesses` | *the dead was a person* | Personhood |
| `lib/species/Organism.ts:429` senescence · `:493` slaughter refusal | persons do not age out; are not slaughtered | Personhood |
| `lib/craft/Butcherable.ts:225` · `trade-cooking/src/idea/cmd/crafting/ButcherController.ts:169` | a person is not butchered | Personhood |
| `lib/mind/Equanimity.ts:288` `isPersonMind` (11 uses) | the felt word, the break | Mind **and** Personhood |
| `packages/server/scripts/check-identity.ts:208-213` | a sentient Extra answers to somebody | Personhood |

⚠ **Nothing that ships reads "can it suffer".** Every reader meant Personhood (one also Mind). `Sentience` arrives with
no consumer but the species page (*can suffer*) — see D4.

**The other field readers** are the census below (§ A shared mechanism changed).

**Senses.** Vision: `lib/creature/Actor.ts:117` → `VisionModality.ts:219`. Smell: `lib/perception/Olfactory.ts:186`,
`lib/husbandry/Bonded.ts:832`. Taste: `lib/metabolism/Palate.ts:367`. Scent given off: `SmellModality.ts:301`. Hearing:
one constant, `Sound.DEFAULT_HEARING_THRESHOLD_DB = 10` (`lib/perception/Sound.ts:80`), read at
`cmd/perception/ListenController.ts:35` and `lib/message/Scene.ts:394`. Touch: `TouchModality` / `FeelController` read
nothing of the feeler's kind.

**Naming.** `Stuff.presentationPhrase(view)` (`lib/stuff/Stuff.ts:412`) wraps `identityPhrase` (`:486-509`), whose rung 4
(`:503-506`) is the species common name; `Stuff.handlePhrase()` (`:449-483`) is keyword → job → species → stem, and has
**four callers besides the channel**: `Stuff.ts:364`, `CommandLogic.ts:2782` (`whichSourceOf`),
`lib/spatial/Containable.ts:628,635` (`whereFor`), `lib/augmentation/LineReach.ts:160`. `RecognitionLogic.ts` (`platform/idea/api/`, 727 lines):
`describeCore` short-circuits `bare`/`handle`; `recognitionOf` runs the sight gate (`obscured` → *someone/something*), then
**recognition for `isPersona` targets only** (a named animal reads its name to everyone — pets.md's *names are public*),
then label / identified type for things; `strangerStem` is `presentationPhrase('stranger')`. Channels:
`ChannelCatalogue.fanOutPost` (`:289`; the form at `:321-326`) — forbidden → `bare`; permitted + plain → `concise`;
permitted + `--anon` → `handle` — builds `[channel] <speaker>: <body>` once and renders it **per reader** in the loop at
`:412-430` (`Mml.actor` → `describeFor(reader, form)`, `api/mml.ts:1189`). Mute is filtered in `audienceFor` (`:186`);
**ignore is filtered later, in the reader's own `Avatar.filterMessage`** (`lib/character/Avatar.ts:1822`). No row sets a
channel's `anonymity:`; the default is *permitted* (`lib/forum/Subject.ts:142`).

**Belief.** `lib/belief/BeliefStore.ts`: realms `RECOGNITION` (`knownAs`) and `IDENTIFICATION` (`typeKnown`,
`believedName`) keyed on `getIdentityPath()`; `learnIdentityOf(subject, name)` (`:795`) is the one sink; `recognizes`
(`:877`). Records are documents in `beliefs` — ⚠ `reset: wipe` (`packages/server/src/schema/beliefs.yaml`). The *strangers*
rule: `SocialLogic.ts:306` `!viewer.recognizes(person)`.

**Introduce / label.** `packages/content/platform/content/platform/cmd/social/people/introduce.yaml` (subject arg
`requires: class:Agent`, `--to`), `IntroduceController`, `SoulMixin.introduceSelf`, setting `social.autoIntroduce`
(`lib/social/Soul.ts:155`), `Mobile.autoIntroduceOnArrival` (`lib/spatial/Mobile.ts:722`), `lib/behavior/introduces.ts`.
`LabelledMixin` composes on `platform/thing/equipment/Garment`, `platform/thing/Plant` and five arcana item classes;
`RecognitionLogic` renders a label as the whole core (`label` or `label (type)`).

**Traits.** `DispositionedMixin` composes on `lib/character/Character.ts:122` only — **`Beast`, `KeptAnimal` and
`DraftAnimal` (the animal classes, over `lib/creature/Actor`) have no trait surface at all.** Position is
`clamp(Σ valence·decay)` (`lib/trait/TraitPosition.ts:102-107`, half-life 180 game days) — it rests at zero.
`seedTraitClaims` writes `claim` rows with an `archetype`; `BehavedMixin.seedDispositions` (`lib/behavior/Behaved.ts:417`)
is the NPC seed; `disposition_events` is `reset: wipe`. All fourteen pole words in the approved table are poles of shipped
axes (ambition ±, patience ±, curiosity +, constancy +, candor ±, sociability +, boldness ±, warmth ±, worldview +).
Readers of a body's traits: `TraitsController`, `ProfileLogic.ts:479`, `converses.ts:55`, `NarrativeLogic.ts:241`,
`DialogueConversation.ts:356`, `Equanimity.ts:928`, `TestHarnessLogic.ts:786`.

**Disciplines.** Rows under `<root>/idea/Discipline/`; `horticulture` is the platform's, `stockmanship` trade-ranching's;
knowledge leaves hang under `Discipline/knowledge/`. Evidence enters by `AdvancementMixin.recordExercise(exercise, result)`
(`lib/advancement/Advancement.ts:588`; hosts: `Character`). Bands are `untrained · novice · competent · proficient ·
expert`. `CompetenceController` prints `<key> — <band>` only, **a discipline with no evidence is absent**, and no row
carries a sentence per band. ⚠ **Competence has no clock decay** (advancement.md: *capacity, never clock-decay*); only a
conditioning stock or death lowers a band.

**Images.** `lib/media/MediaAsset.ts` (collection `media_assets`): key, sourcePath, sourceContentHash, prompt, model,
size, quality, styleVersion, width, height, status. `VisibleMixin.illustration` rides `DETAIL_FIELDS` to
`StuffDetailRecord.illustration` (a key). `packages/server/src/tools/illustrate.ts` has a record-only mode
(`ILLUSTRATE_SKIP_IMAGE=1`). The client plate is `packages/client/src/components/cards/InspectionBody.tsx:461-488`; chips
that send a command exist there (`ItemChips`, `:270-338`, `onSendCommand`). ⚠ **No species fallback exists**: the comments
at `lib/description/Visible.ts:85,250` promise an `Organism` override that was never written — an NPC with no
`illustration` already projects none.

**Wiki.** `wiki <x>` resolves **by slug or alias** (`WikiRegistry.resolve`, `platform/idea/registry/WikiRegistry.ts:188`);
`articleFor(subject)` (`:219`) is the typed-subject reverse lookup, unused by the read. **No species page ships** (`wiki
troll` answers *No page*), and no wiki page renders an illustration.

**Char-gen.** `MUD/config/char-gen.yaml` `species:` (10 entries) → `EmbodyController.loadConfig` (791–806),
`ensureSpeciesCards` (814).

**World facts the requirements assume and the tree does not have.** No animal is placed in `saxonberg-lounge` (cast:
mara, remy, sloane, augie, dave). **Stew, Dr. Vance and Pilot have no rows**; there is no lambret, ringtail, pigeon or
common-rat species row. Katie is `test-fixtures/…/duncan-hall/agent/katie.yaml` (trollius). The porter is
`test-fixtures/…/testbed/agent/porter.yaml` (sapiens today).

**In flight.** `origin/build/alpha-places` (!870) adds `Species.movementVerbs` + `movementVerbFor` +
`setMovementVerbs`, read at `LocomotionLogic.ts:1072`. No other sibling plan or requirements doc names species,
sentience, introduce or `MediaAsset` (`git grep -il` over `origin/build/{mcp,money-sweep,alpha-places}` `docs/requirements
docs/plans` — only retired plans matched).

**Staging tools.** `testharness` ships `species` (re-stage a character's species), `trait`, `mind`, `daylight-pin` (day
length, not a room's light), `clock-advance`, `afflict`; `clone <template>` spawns. Nothing stages a competence band, a
sound of a chosen level, or a place's light. The wolf agent row is `test-fixtures/…/newbie-wilds/agent/wolf.yaml`
(test worlds only).

## ⭐⭐ New substrate

| # | item | ledger |
|---|---|---|
| N1 | **the base** `lib/species/Species` (abstract; moved, not new) | *a kind of body* — decompose |
| N2 | **the twelve capabilities** (the owner, 2026-12-13: *"yeah fold them, 12 is fine"* — species-slate § *The species decomposition*). Eleven mixins in `lib/species/`, each with a `Mixins` constant (`Mixins.Personhood` = `'PersonhoodMixin'`, …) and a `MixinApi.has<X>` predicate: `Personhood` · `Sentience` · `Mind` (feeds **and the kind's temperament**) · `Senses` (one capability, a profile per channel it has) · `Sleep` · `Tractability` (the slate's *Handling*) · `Habitat` · `Physiology` (vitals, blood, thermal strategy, moult, **and what the body smells of**) · `Phenology` · `NaturalWeapons` · `Gait`. The twelfth is field marks — `FieldMarkedMixin` (N5), on the species base and `Clade`. **No `Temperament`, `Vision`, `Hearing`, `Olfaction`, `Tactility`, `Taste` or `Scent` mixin exists.** | the material pattern. `Sentience`, the hearing and touch profiles and the temperament field are *genuinely new* (searched per the ledger); the rest are moves |
| N3 | **species classes** in `platform/idea/species/`: `Animal`, `Insect`, `Domesticate`, `AquaticAnimal`, `Person`, `ConstructedPerson`, `Spirit`, `Plant`, `Fungus`; abstract `lib/species/Fauna` | the material classes |
| N4 | `OrganismMixin.isPerson()` — the body's fail-closed answer | replaces `SpeciesApi.isSentient` (deleted) |
| N5 | `FieldMarkedMixin` (`lib/species/FieldMarked.ts`) on `Species` base and `Clade`: `folkName`, `marks` | *genuinely new* (searched: mark · diagnostic · field guide · feature · tell) |
| N6 | `Clade.parent` + sub-kingdom ranks; `Species.clade` (replaces `kingdom`) | *the tree's rungs* — generalize |
| N7 | value class `FieldMark` (`lib/species/FieldMark.ts`) | part of N5 |
| N8 | document kind `known-by-sight` (a list of rung paths) + one row, the realm's | *genuinely new*; a list nothing writes → a document (P10) |
| N9 | the rung read — `IdentificationLogic` behind `Stuff.describeFor`'s existing face (methods on `RecognitionLogic`'s module, no new Api) | *what a viewer calls a thing* — generalize |
| N10 | presentation form `acquainted` (name if recognized, else handle) | the six forms; *genuinely new* member — see C4 |
| N11 | `BeliefRecord.payload.learned` (`met` · `told` · `channel`) + `toldBy`; `believedKind` on a recognition record | the belief store — extend |
| N12 | setting `social.autoIntroduceChannels` | `social.autoIntroduce`'s sibling (the requirements name it) |
| N13 | Discipline row `natural-history` (platform, under `Discipline/knowledge/`); optional `bandNotes` on `Discipline` | Disciplines — reuse; `bandNotes` *genuinely new* (searched: blurb · note · band prose) |
| N14 | `TraitPosition` baseline parameter; `DispositionedMixin.seedSpeciesTemperament()` | the estimator — generalize; claim seeding — reuse |
| N15 | `MediaAsset.depicts`, `.recipe` (value class `ImageRecipe`), `.recipeParent` | `MediaAsset` — extend |
| N16 | `StuffDetailRecord.illustration` → `{ key, depicts }` | the projection — extend |
| N17 | gate `lint:species-classes` (four arms) | `lint:material-classes` — reuse the shape |
| N18 | `testharness competence`, `testharness sound`, `testharness light` | staging tools owed |
| N19 | wiki pages for the kit's species and the authored rungs (content, `subject:` typed), and the subject's illustration in the page's composition | the wiki's typed subjects — reuse |

**Not built** (the slate's table lists them): `Production` (already on the body), `Binding` (the bestiary's; `pays` stays
on the base).

### P10–P13, per item

| item | P10 metadata a Document? | P11 caller branches on destination? | P12 synonym? | P13 fits the host's sentence? |
|---|---|---|---|---|
| N1–N3 | an Idea already: a body cites it, MQL reaches through it, behavior varies by class | no — consumers ask `has<X>` on the species they hold | no; the flat getters are deleted from the base in the same wave | each capability's header is one physical property; a class header names what it composes |
| N4 | n/a | no | **replaces** `SpeciesApi.isSentient`; the static and `SpeciesLogic.isSentient` are deleted | `Organism` — *a thing of a species, alive or not* — answers what its species makes it |
| N5–N7 | marks are fields on rows that are already Ideas (a Clade is a Zone; a Species a singleton); a separate document would be a reverse lookup (P7) | no | no | *what of this node a sense can read* — true of every rung, species or not |
| N8 | **yes — a document kind** (`<root>/kinds/known-by-sight`), no class | no | no | n/a |
| N9 | n/a | the rung is decided **inside** `describeFor`; no caller asks whether a target is an organism | no second naming path; `presentationPhrase` rung 4 calls it | on the recognition face, whose job is *what this viewer calls this thing* |
| N10 | n/a | the channel picks a form; the form decides per reader | not `concise` (perceptual) nor `handle` (never names) — see C4 | a `PresentationForm` |
| N11 | fields on existing documents | no | `learnIdentityOf` stays the one sink (gains an options argument) | the viewer's own memory |
| N12 | a setting row beside its sibling | no | no | `SoulMixin`'s settings |
| N13 | Discipline stays an Idea (document-store.md limb 3) | no | no | n/a |
| N14 | n/a | no | `seedSpeciesTemperament` calls `seedTraitClaims`; not a second writer | `Dispositioned` — *character derived from evidence*; the baseline is where the derivation starts |
| N15–N16 | fields on a Document | no | no | the asset's own record |
| N17–N19 | n/a (N19 is wiki content) | n/a | n/a | n/a |

**P17** — the build adds **no event and no broadcast**. Channel introduction writes each receiving reader's own record
inside the existing per-reader delivery.

## ⭐⭐⭐ The surface, by kind

### Api statics

**None added.** Removed: `SpeciesApi.isSentient`. `MixinApi` gains one `has<X>` per capability (N2) — the registry's own
pattern, not a new surface.

### Mixin methods

| mixin (hosts) | new methods | not P1 / P12 / P13 because |
|---|---|---|
| each capability (the classes that compose it) | the getters/setters that leave `Species`, names unchanged (`getSleepHabit`, `getVisionProfile`, `getMindFeeds`, `getHandlingRange`, `fitIn`, …) | a move; one home each |
| `Senses` | `hasSense(channel): boolean` · `senseProfile(channel)` — channel ∈ `vision · hearing · smell · touch · taste`; profiles: `VisionProfile`, `{ thresholdDb }`, `OlfactoryProfile`, `{ acuity: 'fine' \| 'normal' \| 'coarse' }`, `PalateProfile`. A channel the row does not list is absent; a listed channel with an empty profile reads the human default. Replaces `getVisionProfile` / `getOlfactoryProfile` / `getPalate` (deleted) | one read for five channels, where five mixins would have been one shape five times |
| `Mind` | `getMindFeeds()` (moved) · `getTemperament(): readonly ClaimSeed[]` | only a thing with a mind has a temperament; reuses the shipped seed shape |
| `Physiology` | `getSmells()` (moved, with the vitals, blood and thermal reads) | what a living body smells of is its physiology |
| `Sentience` | none — composing it is the fact (`Edibility`'s precedent) | see D4 |
| `Personhood` | `getNameBanks`, `suggestName`, `rerollName`, `getFacultyProfile` | moves |
| `OrganismMixin` (every organism) | `isPerson(): boolean` | N4 |
| `FieldMarkedMixin` (Species base, Clade) | `getFolkName()`, `getMarks()`, setters | N5 |
| `BeliefStoreMixin` (Character, KeptAnimal) | `learnIdentityOf(subject, name, opts?: { learned, toldBy, believedKind })`; `metInPerson(subject)` | one sink, widened; the *strangers* rule asks `metInPerson` |
| `SoulMixin` (Character) | `introduceOnChannel(readers)`; `introduceOther(person)`; `pointOut(creature)` (what this body believes a creature is, said aloud — the 2026-12-17 ruling) | the mixin decides; `IntroduceController` / `PointController` stay IO |
| `DispositionedMixin` (**moves to `Actor`**, P2 flag F1) | `seedSpeciesTemperament()` | N14 |
| `LabelledMixin` (**widens to every Thing**, P2 flag F2) | none | the verb is unchanged |
| `Stuff` | `rungFor(viewer): RungRead` beside `describeFor` (forwards to the face) | the client chip and the page link need the rung, not only its words |

### Protocols / interfaces

None new. `ImageSubject` is **not** introduced: the subject's facts are read through each capability's own getters when a
recipe is composed (go-live #5); this build stores them, it does not compose prompts.

### Value classes

| class | concept | built |
|---|---|---|
| `FieldMark` (`lib/species/FieldMark.ts`) | one recognizable feature: `key`, `words`, `sense` (`vision` · `hearing` · `smell` · `touch`), `detail` (a `VisibilityDetail` — `shape` · `figure` · `detail` · `fine` — for vision), `skill` (the natural-history band that reads it unaided; absent = familiarity only) | by `FieldMarkedMixin`'s setter; a typo throws |
| `RungRead` (same module as the read) | `{ node: path, folkName, marks: FieldMark[] perceived, how: 'familiar' \| 'skill' \| 'told' \| 'floor', mistaken: boolean }` | by the rung read; lives one call |
| `ImageRecipe` (`lib/media/ImageRecipe.ts`) | `{ subjectFacts, marks, pen, references, model, size, quality }`, each part optional; `resolve(parentChain)` merges parent-first | by `MediaAsset`'s setter |

### Documents, kinds and catalogues

`known-by-sight` — a document kind declared at `/stuff/kinds/known-by-sight` by species-and-names, one row
`/stuff/known-by-sight/realm` holding `knows: [<rung paths>]`. A document, not a field on each species, because *who
knows it* is the knower's culture's fact, not the species' (lineage will add a list per culture; a flag on the row would
have to be un-stamped then — review-questions P2's mirror). Read by path on first use and cached
(`DocumentApi`); no catalogue class, no boot entry.

### Fields, per host

| field | host | empty on |
|---|---|---|
| `folkName`, `marks` | Species base, Clade | ⚠ most rows at first: authored for the kit, the lounge's creatures, the everyday animals and their rungs (~45 nodes of ~115) — **P2 flag F3** |
| `clade` | Species base | none (stated on kinds, inherited) |
| `parent` | Clade | the four kingdoms |
| `temperament` | `Mind` (Animal and below, ConstructedPerson, Spirit) | the sixteen peoples author it; of ~40 animal rows only those the build writes (the lambret only — G6) — a data gap under arm (d), **P2 flag F4** |
| `senses` (a map: channel → profile) | `Senses` (Fauna and below, ConstructedPerson, Spirit) | the map itself: none (the kinds state the channels). The new `hearing` and `touch` **profiles**: empty on all but the rows the kit differentiates (elf, troll, a handful) — the requirements' own default (*perceives as a human does*), **P2 flag F5** |
| `learned`, `toldBy`, `believedKind` | recognition records | `believedKind` empty on records about persons |
| `depicts`, `recipe`, `recipeParent` | `MediaAsset` | `recipeParent` empty on the species plates (they are roots) |

**P6, for each persisted field.** Belief payload → `beliefs` (`reset: wipe`; depends on nothing kept). Trait claims →
`disposition_events` (`wipe`). Transcript evidence for natural history → `transcripts` (check its `reset:` at W5; nothing
else mirrors it). `MediaAsset` fields → `media_assets` (read its `reset:` at W7 and say it on the MR). Species and Clade
rows → `content` (`keep`) — ⚠ **renamed and retired row paths need a content reset at deploy**, noted on the MR (P22; no
alias, no shim).

### Retired

`Species.sentient` / `isSentient` · `SpeciesApi.isSentient` / `SpeciesLogic.isSentient` · `Species.sleeps` and the
`sleeps: false` rows · the `mind: none` sentinel and `Species.hasMind`'s null test (it becomes `hasMind(species)`) ·
`Species.kingdom` (→ `clade`) · `platform/idea/species/Species.ts` as an instanceable class (no row names the base) · the
species rung of `handlePhrase` · rows `semiorcus`, `semieldarinus`, and `mk-iv` (folded into the constructed people) ·
`AccountabilityEvent.sentient` (→ `person`; the collection wipes) · char-gen entries half-orc, half-elf, dragonborn ·
`Sound.DEFAULT_HEARING_THRESHOLD_DB`'s two direct readers (they ask the listener).

### The command layer

| sheet row | view · controller | change |
|---|---|---|
| `point <creature>` (ruled 2026-12-17; was `introduce <creature or plant>`) | `cmd/perception/point.yaml` · `PointController` | the `subject` arg `requires: SensorMixin`; the controller calls `actor.pointOut(subject)` and renders; `introduce` stays `class:Agent`; **nothing decided in the controller** |
| `label <plant or thing> <text>` | `cmd/inventory/label.yaml` · `LabelController` | view unchanged; the arg's mixin requirement is met by every Thing (F2) |
| `look`, the room list | `LookController` (the perceive chokepoint) | after rendering, one call `actor.noteSeen(targets)` on `BeliefStoreMixin` (encounters, the exercise); naming itself is `describeFor`'s |
| `listen` · `feel` · `taste` | `ListenController`, `FeelController`, `TasteController` | each asks the body (`hearingThresholdDb()`, `touchAcuity()`, the palate read) which asks its species' `Senses`; a body whose kind lacks the channel refuses with a reason row (`taste` on a constructed body) |
| `say` / `chat --anon` | `ChannelCatalogue.fanOutPost` | the form table changes (D15); no view change |
| `competence` | `CompetenceController` | prints a band's note when the row has one |
| `wiki <species>` | `WikiReadController` · `lib/wiki/components/composition.ts` | pages are authored for the kit's species and the authored rungs (slug = the common name; `subject: { kind: template, ref }`); the composition renders the subject's own illustration and the three property lines. The resolver is unchanged |
| `embody species <x>` | `config/char-gen.yaml` | eight entries |

⚠ **Names checked:** `Person` (class) vs `PersonaMixin`, `/stuff/agent/person` (a row) — different branches, and *person*
is the word the fiction uses; `Animal` vs `lib/material/Animal` (the abstract material node) — different folders, import
aliases at the two files that could see both; `Domesticate` (noun), `Fauna` (noun) — no collision; `Senses` — no
mixin, class or Api of that name (`lib/perception/` holds `Sensor`, `Perception`, the modalities; `senses.md` is the doc);
its channel words are `SenseChannel`'s own, so no second vocabulary; `Handling` vs
`lib/husbandry/Handling` (the **body's** mixin) — **collision**: the capability is `Tractability`; `Habitat` vs the
`Habitat` interface in `Species.ts` — the interface moves into the mixin's file and keeps its name; `Sleep` vs
`lib/sleep/*` — no `SleepMixin` exists. `natural-history` — no Discipline of that key. `acquainted` — no existing form.

## ⭐⭐ A shared mechanism changed — census its consumers

Every reader of a field that moves (production sites; grep 2026-12-13), and the drive step that touches it.

| capability | readers | drive step |
|---|---|---|
| Personhood (`sentient`) | the table in § Grounding (17 sites + `check-identity`) | 13 (cull vs defeat, the crime row), 14 (slaughter refused on a person is a unit test; the trades' animals still slaughter) |
| Mind | `Equanimity.ts:283,288,430`; `TestHarnessLogic.ts:719,765` | 13 (the wolf frightens), 12 (a construct's mind has no body feeds) |
| Sleep | `Vitals.ts:2468,2474,2568`; `SleepRegulation.ts:502,516,663,682`; via `Vitals.doesSleep`: `Metabolic.ts:879,924`, `Exerting.ts:440`, `Character.ts:410`; dossier `SpeciesLogic.ts:153` | 12 (Stew never sleeps), 2 (a troll sleeps as before — `sleep` then wake) |
| Senses · vision | `Actor.ts:117` (`getVisionProfile` → `senseProfile('vision')`), `VisionModality.ts:219`, dossier `:163` | 8 (lights out) |
| Senses · smell | `Olfactory.ts:186`, `Bonded.ts:832`, dossier `:166` | 14 (`stay` a dog — the bond reads scent) |
| Senses · taste | `Palate.ts:367`; `TasteController` (the refusal) | 12 |
| Senses · hearing | `ListenController.ts:35`, `Scene.ts:394` (the constant's two readers) | 11 |
| Senses · touch | `FeelController`, `TouchModality` | 2 (`feel` as a troll and as a human — add to the step) |
| Physiology · scent | `SmellModality.ts:301`; `check-aromas.ts:187`, `check-template-census.ts:978` | 14 (`smell` in the byre — add to the step) |
| Mind · temperament | new: `DispositionedMixin` (the baseline, the seed) | 14 (the lambret's staged resting point), 2 (`traits`) |
| Tractability | `lib/husbandry/Handling.ts:220`, `Bonded.ts:394,461`, `lib/behavior/feeds.ts`, `trade-ranching/src/idea/HerdRegistry.ts:759`; `check-kept-animals.ts` | 14 (`stay` a dog) |
| Habitat | `lib/respiration/Respiration.ts:556-557`, `trade-fishing/src/agent/Fish.ts:117`, `water/src/idea/FisheryRegistry.ts:194,197,259,261,472`; `check-scaling.ts:62` | 14 (fish a reach) |
| Physiology | `Vitals.ts` (vital profile ×2, blood `:2115,:2167`, moult), `ThermalRegulation`, `trade-medicine/src/idea/reading/BloodReading.ts:162-172` (⚠ globs `/stuff/idea/species/**` and duck-types `getBloodGroups` — narrowed to `hasPhysiology`) | 14 (milk a cow — the body's vitals run), 2 |
| Phenology | `trade-ranching` `Livestock` (×3), `Vitals` (×2); `check-template-census.ts:942-947` | 14 (milk a cow: the milk condition is phenology) |
| NaturalWeapons | `CombatLogic.ts:618,690` | 13 |
| Gait | `LocomotionLogic.ts:1072` (after !870) | 13 (the wolf's arrival line) |
| Personhood's data | `EmbodyController.ts:592-593`, `Caster.ts:225`, `Login.ts:315` | 1, 2 |
| base (unchanged surface, moved file) | `getBaseMass`, `getStature`, `massAt`, `bodyFor`, `dressOut`, `getBodyPlan` (14 sites), `planFor`, `getCommonNames` (11), `getKingdom` (→ walks `clade`), `lifeStageAt`, `getAgeCurve`, … ; `instanceof Species` at `TestHarnessLogic.ts:1068`, `trade-ranching/src/thing/Herdbook.ts:162`, `trade-sericulture/src/lib/Rearing.ts:590` (import path changes; `instanceof` the base still holds) | 2, 14 |
| `innateMixins` | `api/mixin.ts:3313-3318` (duck-typed today → reads the base) | 2 (a caster can `cast`) |
| the species rung of a name | `Stuff.identityPhrase`, `RecognitionLogic` (`strangerStem`, `recognitionOf`), every `Mml.actor` render (38 `describeFor` sites) | 4–8, 10 |
| `handlePhrase` | the channel handle; and `Stuff.ts:364`, `CommandLogic.ts:2782`, `Containable.ts:628,635`, `LineReach.ts:160` — four **perceptual** uses that lose their species word with the rung; each has a viewer and moves to `describeFor(viewer)` in W5 | 10; 6b (`look` at the labelled bush — `whereFor`) |
| `recognizes` | `SocialLogic.ts:306`, `SoulMixin.introduceSelf`, `Mobile.autoIntroduceOnArrival` | 10b, 10c |
| `StuffDetailRecord.illustration` | `InspectionBody.tsx`, `CharGenStage.tsx` (reads `option.image`, not the record), `CardBodies.tsx` `PlaceIllustration` | 15 |
| the trait estimator | the seven readers in § Grounding | 14 (staged resting point), 2 (`traits`) |

**Walks that change because a host gains a composition** (the Lamp lesson): `DispositionedMixin` on `Actor` makes
`MixinApi.isDispositioned` true of beasts — `NarrativeLogic.ts:241` will now write trope evidence to an animal that acts in
a trope, `Equanimity.ts:928` reads boldness for any mind once its person gate is re-read (D9), and `converses` /
`DialogueConversation` never host an animal. `LabelledMixin` on every Thing makes `RecognitionLogic`'s label branch
reachable for every thing (it already guards on a non-empty label).

**Row queries of fields that move (P20).** No `Template.findWhereDataHas` reads a species field. The row-reading gates and
tests do: `check-scaling.ts:52-72`, `check-anatomy.ts:243-246`, `check-identity.ts:208-213`, `check-kept-animals.ts`,
`check-template-census.ts`, and the tests that cite the class path literal `/platform/idea/species/Species`
(`Species.authoredMass`, `organism-biology.golden`, `Species.kingdom.rows`, `PackLogic.test`, `farming-families`,
`Species.mind.rows`, `SleepHabit.rows`, `FisheryRegistry.test`, `crossing.integration`, trade-fishing `rows.test`). Each
moves to *a class that extends the base* (resolved through `effectiveRow` / the class file), in W1.

**Tests that build moved paths from pieces (P26).** `Creature.mass.rows.test.ts:21-25` (a mass table keyed by leaf),
`species-mass.bench.test.ts` + its snapshot, `EmbodyController.peoples.rows.test.ts`, `SocialLogic.test.ts:216-223` and
`SocialLogic.presence.test.ts:241` (`mql:species:khazadicus`), `packages/wire/tests/{idea-rows,rubber,agent-rows-content,
size-and-carrying}.dirty.wire.test.ts`, `e2e/tests/{idea-rows-walk,agent-rows-walk}.spec.ts`. Rewritten in W2.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Per the slate's ledger; the sibling concepts are the material decomposition (shape),
  the belief store (what a viewer holds), instrumentation's ladder (competence resolves detail), claim seeding (a starting
  character), `Clade` (the tree).
- **C2 — unifying, or adding a head.** *Replaces* `sentient`: deleted in W1, no survivor. *Replaces* `kingdom`: deleted in
  W5. *Replaces* the species rung of two ladders: `presentationPhrase` rung 4 calls the rung read; `handlePhrase` loses the
  rung; no second path. **Survivor, named:** `IdentifiableMixin` (items, binary, a spell) stays beside the creature read —
  both write the `IDENTIFICATION` realm and both render through `recognitionOf`, but an item's type is hidden by its maker
  and a creature's is read off its body. Retirement: none planned; logged under C6. **The family a new piece joins:** the
  capability mixins join `lib/material`'s family by shape, not by code — a material and a species share no member, so
  there is nothing to make one. The species **classes** join no family.
- **C3 — generic names.** `RungRead` (a read of a rung — named for the tree, not "result"); `FieldMark` (the birders'
  term). No `…State`, `…Record`, `…Info`.
- **C4 — look-alikes after this build.** (a) `acquainted` beside `concise`: both name a recognized person; they differ
  for a stranger (`concise` describes a body it can see; `acquainted` gives the handle because a channel sees none).
  Intended. ⚠ The shipped wart *a hooded speaker reads as hooded on a permitting channel* disappears with it — a visible
  change the requirements imply (*a channel cannot see a body*) and do not state; listed as a product gap (G11).
  (b) `Tractability` (the kind's dials) beside `HandlingMixin` (the body's state) — intended, kind vs individual, as
  `Sleep` vs `SleepRegulationMixin`. (c) `known-by-sight` beside the belief store — one is what a culture gives you, one
  what you learned; lineage merges the first into cultures.
- **C5 — deliberate divergence.** The rungs are `Clade` rows, not the `extends:` kinds: a kind is a bundle of **defaults**
  (mammal sleep hours) and a rung is a **taxon** a person can name; a cat `extends` the mammal kind and sits under the
  felid rung, and neither tree can stand in for the other without making families carry sleep hours.
- **C6 — fault lines** (for api-normalization-slate Part 8): `SpeciesApi` keeps `preloadAnatomy` (18 callers) though the
  species is a constituent that loads with the body; `IdentifiableMixin` vs the rung read; `RecognitionLogic` is now two
  concerns (who, and what kind) in one ungated singleton.

## Plan-level decisions

- **D1 — the pattern is the materials', whole.** Base keeps what every species has; a capability is a noun mixin with
  `MixinApi.has<X>`; a class says what the creature is; absent is absent; consumers ask capabilities, never classes. The
  gate copies `check-material-classes.ts`'s four arms.
- **D2 — the base** (`lib/species/Species`, abstract, `SingletonMixin(FieldMarkedMixin(VisibleMixin(Idea)))`): binomial,
  commonNames, variants, development, body plan, `clade`, default material, lifecycleStates, adultMass, stature, body,
  pays, ageCurve, lifespan, reproductiveMode, sexDeterminationSystem, diet, innateMixins — what a plant, a fungus, an
  animal and a construct can each state. Everything else is a capability.
- **D3 — the classes** (each header names what it composes):

  | class | composes | rows |
  |---|---|---|
  | `Fauna` (abstract, `lib/`) | Senses, Sleep, Physiology, Phenology, NaturalWeapons, Gait | — |
  | `Insect` | Fauna + Tractability | bee, silkworm |
  | `Animal` | Fauna + Mind, Sentience | wolf, bullfrog, wild kinds |
  | `Domesticate` | Animal + Tractability | cat, dog, horses, cattle, goat, sheep, hen, hog, canary |
  | `AquaticAnimal` | Animal + Habitat, Tractability | the fishing rows, the bullfrog if its `habitatByStage` is read (it is: `Respiration.ts:556`) |
  | `Person` | Animal + Personhood | the peoples |
  | `ConstructedPerson` | base + Personhood, Sentience, Mind, Senses (its row lists vision, hearing, touch), Gait | the constructed people |
  | `Spirit` | base + Personhood, Sentience, Mind, Senses (vision, hearing) | the shade (stops extending sapiens; states its own) |
  | `Plant`, `Fungus` | base | 41 + 3 |

  The rule that keeps it small (race.md D16): a capability most members use moves **up**; a real minority is a named
  child. W1 re-measures the gaps on the real rows and may move a capability one level; it may not add a class per
  combination. A kind row names its class; a row may name a subclass of its kind's (templates.md rule: *a kind may name a
  class its rows override*).
- **D4 — `Sentience` is a marker.** Composing it is the fact; it has no field. Its reader this build is the species page.
  What a construct suffers is undesigned (requirements non-goal), so **no `suffers` list is invented**: pain not reaching a
  construct's mind is already `Mind.feeds` without `pain` (today's `mind: []`).
- **D5 — the body answers `isPerson()`.** `OrganismMixin.isPerson()` = `hasPersonhood(species)`, and **`true` when the
  body cites a species that is not resident** (today's fail-closed rule, moved with its comment). Consumers holding a
  species ask `MixinApi.hasPersonhood(species)`; consumers holding a body ask the body.
- **D6 — one cut, as !555 did.** The base loses the fields and the consumers are narrowed in the same commit: while the
  base composes everything every predicate is true, so a separate narrowing wave is the same edit twice. The compile
  errors are the census; each site takes the branch the absent field's old default took.
- **D7 — value preservation is proved, not argued.** W0 writes a golden: for every concrete species row, every public
  getter's answer (through `rows:dump` + a getter snapshot test), **recorded under stable value keys** (`vision`,
  `smell`, `taste`, `smells`, `mindFeeds`, `sleepHabit`, …) rather than getter names, because the fold renames the reads
  (`senseProfile('vision')`, `Physiology.getSmells`). W1 must reproduce it, except the lines W1 lists as intended (the
  retired fields).
- **D8 — one `Senses`.** The row field is a map, `senses: { vision: {…}, hearing: {}, smell: { acuity: keen }, touch: {},
  taste: {} }` — **a channel is present by being a key; absent is absent per channel**, and a present channel's profile
  may be empty (the human default). `kind/animal` states the five; the constructed people's row states three. Today's
  `visionProfile`, `olfactoryProfile` and `palate` become the `vision`, `smell` and `taste` profiles, values unchanged (an
  `olfactoryProfile: { acuity: none }` becomes *no `smell` key*). ⚠ W1 verifies how `extends:` merges the map — a child
  restating one channel must not drop its parent's others; if maps do not merge by key, the setter takes the parent's map
  as its base (`apply<Field>`), not the rows restating all five. The hearing profile carries `thresholdDb`; `Listen` and
  `Scene.toAudible` ask the listener (`Actor.hearingThresholdDb()` → `senseProfile('hearing')` → the constant). The touch
  profile carries `acuity`; `FeelController` drops the
  per-Detail touch prose a `coarse` hand cannot resolve (the Detail's own `fine` marking if one ships — W3 reads
  `senses.md § Touch` and the Detail slot map; if no fineness exists on a touch Detail, the coarse hand reads the band
  line only). A body whose kind lacks a channel is refused that sense's verb with a reason row (`taste` on a constructed
  body); the organ gate (`BodyPlan.getModalities`, senses.md) is unchanged and still decides whether an individual's
  organ works — the capability says whether the **kind** has the sense and how keen it is.
- **D9 — the mind's person gate.** `isPersonMind` = `hasMind && isPerson()`. `Equanimity.ts:928` keeps its person gate
  (an animal's temper weights are not designed) — the only place `Dispositioned`-on-`Actor` could have changed behavior,
  held still.
- **D10 — temperament.** `TraitPosition.estimate` takes a per-axis baseline and returns `clamp(baseline + Σ)`. There is **one trait mixin, `DispositionedMixin`, on the individual** (`Actor`, F1) and no species trait capability:
  where a kind's traits start or rest is `Mind.temperament`. For a body
  whose species has `Mind` **without** `Personhood`, `DispositionedMixin` passes the species' temperament as the
  baseline (a resting point: evidence decays back to it). **With** `Personhood` the baseline is zero and
  `seedSpeciesTemperament()` writes the values once as `claim` rows, `archetype: 'species'` (idempotent on that
  archetype) — called where a person's other claims are seeded: char-gen's commit and `BehavedMixin`'s NPC seed. No flag
  anywhere; it falls out of the two capabilities.
- **D11 — the tree.** `Clade` gains `parent` (a constituent path) and composes `FieldMarkedMixin` + `VisibleMixin` (a
  rung's plate). A species states `clade:` (its nearest rung; kinds state the kingdom as the default).
  `Species.getKingdom()` walks parents to `rank: kingdom`. Rung rows are authored only where this build needs them (D16).
  Marks are **not** merged by `extends:`; the read walks species → clade → parent and each node's marks are its own.
- **D12 — the rung read** (pure; called by `describeFor`):
  1. The existing gates first, unchanged: no viewer; cannot perceive at all → `obscured`; masked → baseline.
  2. **Told wins.** A recognition record for this referent with `believedKind` names that kind (and `knownAs` its name) —
     true or not.
  3. Otherwise walk the chain **deepest first** and stop at the first node the viewer resolves: the viewer perceives at
     least one of the node's own marks now (its `sense`, and for vision its `detail`, against `VisionModality.canSee` and
     the viewer's senses; a node with no marks counts as *its look*, vision at `detail`) **and** either knows the node
     (`known-by-sight`, or an encounter count at the threshold) or has the natural-history band the mark asks.
  4. **Mistaken**, derivably: if the read stops above the species at rung A, and the viewer knows exactly one species
     under A whose every mark the viewer can check now the target also shows (same mark `key`, inherited from A or
     declared on both), the read names **that** species (`mistaken: true`). Candidates come from what the viewer knows
     (the list + their own records) — never a search of content.
  5. The floor is the kingdom's folk name. ⚠ The transcript's *some small animal* needs a size word (G15).
  A person's authored `shortDescription` (*a crossing guard*) still outranks the species word, as today; **an authored
  description on a non-person is shown only to a viewer whose read reaches the species** (else the rung's folk name) —
  otherwise *a thin cat* names what the viewer cannot (G1b).
- **D13 — an animal's name is learned.** The persona-only recognition gate widens to any organism: the transcript reads
  *something like a cat* for a named Pilot until told. The namer and the owner learn the name at the naming act (the pets
  `name` flow writes the namer's record). ⚠ This reverses pets.md's *a name is public* — product gap G1.
- **D14 — what `look` writes** (`BeliefStoreMixin.noteSeen`, on the perceive chokepoint, never in `describeFor`): an
  encounter on the species' record when perceived at `detail`; and, when the read resolved an unfamiliar node **by skill**,
  one natural-history exercise through `AdvancementMixin`'s existing record door, difficulty from the mark's `skill`. No
  write for a familiar kind (nothing was exercised).
- **D15 — channels.** forbidden → `bare` (unchanged). permitted + `--anon` → `handle` (species rung gone). permitted +
  plain → `acquainted`. The introduction is written **where the reader accepts the line** — after `audienceFor`'s mute
  filter and after the reader's own ignore filter (`Avatar.filterMessage`), before the reader's render — so a reader who
  did not receive it learns nothing: when the frame is a plain channel post whose speaker has
  `social.autoIntroduceChannels` and the reader does not recognize the speaker, the reader calls
  `learnIdentityOf(speaker, name, { learned: 'channel' })`. (An NPC reader accepts in `fanOutPost`'s loop.) `metInPerson` is true when a record
  has `learned: 'met'` or `'told'`, or the viewer has introduced themself to the subject, or the subject is in the viewer's
  contacts; the *strangers* rule asks it.
- **D16 — which nodes get marks and folk names.** The eighteen peoples and the hominid rung; the rungs between kingdom and
  each of: the everyday animals that have rows (cat, dog, the horses, cattle, goat, hen, the five fish), the wolf, the
  lambret and the ringtail (two new rows in species-and-names, the pair the *mistaken* rule is demonstrated on). Rung rows
  live at their Linnaean paths in species-and-names (the realm's tree is one pack's; a trade's species cites it by path
  and species-and-names is already every pack's dependency for kinds — W5 verifies each trade pack's `requires`). Every
  other species keeps `clade:` at its kingdom and reads as its kingdom's folk name to a stranger — see G2.
- **D17 — the roster is content.** Renames are file moves with every citer rewritten (no alias). `semiorcus`,
  `semieldarinus` deleted. New rows: lizardfolk, catfolk, centaur, constructed people (binomials: G19). Sizes for the six;
  anatomy as `body:` deltas over existing body modules where one exists (tail, horn, hoof, scale — W2 reads the
  `body-modules` catalogue and adds a module row only where none fits). The promoted eight get rows and **no mechanics**.
- **D18 — image data only.** `MediaAsset` gains the three fields; `illustrate.ts`'s record-only mode is extended to
  write them; the projection becomes `{ key, depicts }` where `depicts` is the path of the node whose own `illustration`
  holds the key; a body with none projects nothing and the client asks `rungFor`. **No prompt composition, no pen rows.**
- **D19 — the gate.** `lint:species-classes`: (a) no production import of a species class except to extend it, and no
  `/idea/species/` folder-prefix sorting — 0; (b) no row key its class does not declare — 0; (c) no authored
  not-applicable (`sleeps: false`, `mind: none`, `sentient: false`, a `senses` channel set to `null` / `false` / `none`,
  `smell: { acuity: none }`) — 0; ⚠ an **empty profile on a present channel is not a sentinel** (`hearing: {}` means
  *has it, human-keen*), so arm (c) exempts `senses.<channel>: {}`, and arm (d) counts unauthored profiles per channel; (d) composed-but-unauthored
  capability fields ≤ a ceiling measured at W1's cut. Plus a census-then-ratchet arm (e): **non-person rows whose
  `shortDescription` contains one of their species' common names** (the prose leak D12 hides) — today's count is the
  ceiling.
- **D20 — `movementVerbs`** lands on `Gait` when !870 is in master (W0 merges master). If !870 has not merged at W1, the
  field does not exist here and `Gait` is omitted until the merge brings it; the wave that merges it places it.

## ⭐⭐ Host placement

| item | host | what it claims of everything else on that host | share answering yes |
|---|---|---|---|
| **F1** `DispositionedMixin` | `Character` → **`Actor`** | every acting body has a character derived from evidence, resting at its kind's temperament | persons: all. Animals: every `Animal`-class body reads a position; it is non-neutral only where the species authors a temperament — **4 of ~40 animal species in this build** |
| **F2** `LabelledMixin` | Garment, Plant, 5 arcana classes → **the `Thing` base** | anything in the Thing branch can carry a tied label | can take one: 100 % (the requirements' rule). Carries one at any moment: few |
| **F3** `FieldMarkedMixin` | Species base, Clade | every node of the tree can be told by something | authored: ~45 of ~115 nodes in this build |
| **F4** `temperament`, a field of `Mind` | `Animal` (so Domesticate, AquaticAnimal, Person), ConstructedPerson, Spirit | everything with a mind has a temperament its kind starts or rests at | authored: 16 peoples + the lambret of ~60 minded rows |
| **F5** the hearing and touch profiles, inside `Senses` | `Fauna`, ConstructedPerson, Spirit | every kind with the channel hears and feels to some keenness | the channel: stated by the kinds (100 %). A profile of its own: ~4 of ~60; the rest read the human default by the requirements' own rule |
| `Senses` | Fauna, ConstructedPerson, Spirit | each perceives on at least one channel | 100 % (plants, fungi excluded by class) |
| `Sentience` | Animal, ConstructedPerson, Spirit | each can suffer | 100 % (insects, plants, fungi excluded by class) |
| `Mind` | the same three | each has a mind | 100 % — the two `none` rows left for `Insect` |
| `Sleep` | Fauna | every animal sleeps | 100 % (the two `sleeps: false` rows left for classes without it) |
| `Tractability` | Insect, Domesticate, AquaticAnimal | each is kept or handled | all but the bullfrog |
| `Habitat` | AquaticAnimal | each needs a water | 100 % |
| `Personhood` | Person, ConstructedPerson, Spirit | each is a person | 100 % |
| `isPerson()` | `OrganismMixin` | every organism can be asked | true for persons only — a predicate, as `isAlive` is; it replaces a static that already answered for every Stuff |
| `learned` / `believedKind` | belief records | — | per record |
| `clade` | Species base | every species sits under a rung | 100 % |
| `depicts` / `recipe` | `MediaAsset` | every image depicts one node and has a recipe | 100 % after the backfill |

⛔ **F1–F5 are questions for the owner before `/build`** (review-questions P2): each is a quiet default on most hosts today
that the design says is *true but unauthored*. No guard re-narrows any host. **P13 (a body's state):** everything here that
a person has, an NPC has — the temperament seed, the belief records, natural history and the senses are on `Actor` /
`Character` / the species, never on `Avatar`. The one player-only piece is the **setting**
`social.autoIntroduceChannels`, read through `ShellApi.resolveSetting` like its sibling; an NPC posting plain on a channel
introduces itself by the same method with the setting's default.

**P21.** No class gains a cluster: the rung read is ~10 functions on the recognition face's module, not on `Stuff`;
`BeliefStoreMixin` gains two methods; `Actor` gains two one-line sense reads.

## Convention conformance

- **Paths and categories.** Capabilities and the base in `lib/species/` (mixins: no `Mixin` suffix in the file name);
  classes flat in `platform/idea/species/` (a cluster that exists); the value classes in `lib/species/` and `lib/media/`;
  no new module category, no free helper, no new Api, no new logic singleton (the rung read is module-private functions of
  `RecognitionLogic.ts`, split to `platform/idea/api/IdentificationLogic.ts` — an Api logic singleton behind the same
  registered face — **only if** the file passes ~1,000 lines; that is the existing category).
- **`lint:instanceable`** — no row names `lib/species/Species`; every species row's class is in `platform/idea/species/`.
- **Module scope, imports** — nothing at module scope; packs import capabilities by package specifier only to **narrow**
  (`MixinApi.has<X>`), never a class. A pack needing its own species class extends one in its own `src/idea/species/`.
- **Mixins registry** — every capability in `Mixins` (`lint:mixin-names`).
- **P3 refuse / skip / throw.** A typo in a mark's `sense`, `detail` or `skill`, a `clade:` naming no row, an unknown
  temperament axis: **throw at the setter** (a row error). A species with no marks: **skip** to its look. A cold
  `known-by-sight` read: load on first use; a missing list is an authored error recorded once (`DiagnosticApi`), and the
  read continues with what the viewer learned. `taste` on a kind with no `taste` channel: a **refusal** with a reason row.
- **P4 no duck typing.** `api/mixin.ts:3313` (`getInnateMixins` duck-typed) and `BloodReading.ts:168` are narrowed to typed
  reads in W1.
- **P5 controllers are IO.** No controller in this plan decides; `IntroduceController`, `LookController`,
  `CompetenceController` each call one model method and render.
- **P6** — above, per field. **P7 load on use.** A species' `clade` is a constituent and loads with it; each Clade's
  `parent` likewise (four hops at most); the list loads on first read; `natural-history` is a Discipline row the
  dictionary already warms. **No boot entry.**
- **P22 no shims.** Renamed paths are not aliased; stale `content` rows are cleared by a content reset at deploy.
- **P23 / P29** — not applicable: no subtree is exempted and nothing becomes player-authorable that was not (species rows
  are under the species pack's pen as before; the list is a document under the same pen).
- **P24 new write paths.** `learnIdentityOf(…, opts)` writes one record of the caller's own store (`SelfOnly`, as today);
  the channel path is the **reader's own** receive path calling its own store (`SelfOnly` holds); no door opens to the
  catalogue.
- **P25 code tables.** The playable list stays `char-gen.yaml` by the owner's ruling (*keep the list*). The everyday
  animals are a **document**, not a constant. The second instance that needs no code: a second realm ships its own
  `known-by-sight` row and its own rung rows.
- **P27 / P28** — P27 n/a. **P28:** the build narrows *who is culled* to non-persons; producers of a death —
  combat, bleeding, environment, old age, slaughter, traps, poison, magic, drowning — all route `ConditionApi.die` and none
  is gated on the flag except the cull and senescence, both in the table above.
- **Gates this build must pass:** `lint:family` (all), with attention to `lint:species-classes` (new),
  `lint:material-classes` (untouched), `lint:instanceable`, `lint:mixin-names`, `lint:mixin-clusters`, `lint:data-ideas`
  (⚠ run `--report` at W1: the classes reach `Idea` through a base with async setters, so they should not count; if any
  does, it is a caller audit, not a ceiling rise), `lint:identity`, `lint:kept-animals`, `lint:scaling`, `lint:anatomy`,
  `lint:row-repeats`, `lint:folders`, `lint:view-keys`, `lint:content-refs`, `lint:reachability`, `lint:schema`,
  `lint:lib-statics`, `lint:object-verbs`, `lint:boundary-roles` (the classes inherit `commons`; the census must not rise
  — it counts roles, verify), `lint:imports`, `lint:module-scope`.

## Waves

Each ends at a commit, pushed. `pnpm test:near` + the touched packs' vitest + `lint:family` gate each; `pnpm test` runs
once, at code-complete.

**W0 — footing.** Merge `origin/master` (read what it brings; if !870 is in, `movementVerbs` exists). Write the golden
(D7): `MUD/platform/idea/species/__tests__/species-capabilities.golden.test.ts` over every concrete row. Write
`scripts/check-species-classes.ts` as a **census only** (`--report`). *Acceptance:* golden green on the untouched tree.
*Commit:* `test(species): the capability golden and the class census`.
✅ **Done** (`a8316850e0`). Master 0 behind (no merge; !870 not in — `Gait` carries no `movementVerbs` yet, D20). Golden:
87 rows × 47 keys, minted through the real `TemplateApplier` (no DB: plans/kingdoms/aromas resident from their rows;
`body`/`variants`/`phenology` via `apply<Field>`); W1 edits only `CLASSES`, the row filter and `answers`. Census
registered as `lint:species-classes` (exits 0): (a) 0 · (b) 0 · (c) 4 (bee/silkworm `mind: none`, shade/mk-iv
`sleeps: false`) · (d) 0 (no capability mixin yet) · (e) 111 (fish, plants **and seed packets** — W1 decides whether a
seed is in scope). ⚠ Surprise for W1: **plants answer `sleeps: true` with a `sleepHabit`** today (85 of 87 rows), so
`Plant` composing no `Sleep` is a listed retirement, not a reproduction.

**W1 — the decomposition** (D1–D7, D9, D19, D20). Base to `lib/species/Species`; the capability mixins; the classes;
`Mixins` + `MixinApi.has<X>`; `OrganismMixin.isPerson()`; every reader in the census narrowed; `SpeciesApi.isSentient`
deleted; `AccountabilityEvent.sentient` → `person`; `check-identity`, `check-scaling`, `check-anatomy`,
`check-kept-animals`, `check-template-census` and the class-literal tests re-pointed; **every species row in all 14 packs**
re-classed and stripped of sentinels (kinds name classes; bee and silkworm move to a new `kind/insect`; the shade states
its own). `lint:species-classes` armed: a–c at 0, d at the measured ceiling. *Acceptance:* the golden reproduces except
the listed retirements; `rows:diff` shows only class and removed-sentinel lines; every touched pack's vitest green.
*Commit:* one (`refactor(species): capabilities, as materials did`) — not separable (race.md D15).
✅ **Done** (`1c7c6d77b4`). Ten mixins (Gait omitted, D20), nine classes as D3 — no capability moved; the cricket
fixture stays `Animal` (a minded arthropod), the whale and bullfrog are `AquaticAnimal`, the hog and the equids `Domesticate`.
Decided: the animal six feeds became the `Animal` class's initializer (the `Mind` default is `[]`) so `kind/insect` can
extend `kind/animal` without inheriting a key its class drops; `breeding` went to `Phenology`, `circadianBand` stays on the
base (plants state it); the base is not TS-`abstract` (Material's precedent; 230 test sites); the shade extends `kind/animal`
and so keeps all five sense channels (D3's vision+hearing needs it off that kind — W3); a kind with `Senses` and no `smell`
channel smells nothing (mk-iv). Gate (d) 420, (e) 25. Golden diff = the listed retirements only. ⚠ Surprise: the sentient
field was also a **beat param** a trope filters on (`murder-in-plain-sight`), renamed with it.

**W2 — the roster and the bodies** (D17). Renames, retirements, four new rows, six sizes, anatomy; `char-gen.yaml` to
eight; Augie → orc (row, keyword, description), Mara's path; the porter fixture → trollius (drive step 15); the P26 test
list rewritten. *Acceptance:* `EmbodyController.peoples.rows.test` lists eight; `git grep -n
"eldarinus\|khazadicus\|periannath\|semiorcus\|semieldarinus\|half-orc\|half-elf" packages e2e` is empty; `lint:scaling`
and `lint:anatomy` green for the six. *Commit:* `content(species): the basic kit`.
✅ **Done** (`e1dfcabb7a`). Three new body modules (`tail`, `horn`, `hoof`; scales and fur are integument overrides
over the shipped `tissue/scale` and `tissue/fur`); anatomy per the portraits (tiefling horns+tail, dragonborn and kobold
scales+tail — the portraits drew tails the rows lacked — satyr horns+hooves+shaggy legs, lizardfolk scales+heavy tail,
catfolk fur+tail, centaur hooves+tail on the biped plan until promotion). New rows at their Linnaean folders
(`reptilia/squamata/sauridae/saurus/apricus`, `carnivora/felidae/felis/nyctops`, `perissodactyla/equidae/hippanthropus`,
`constructa/constructa/sapiens`); the new peoples got sizes too (centaur 520 kg). Troll 145 kg / 2.2 m — kept under the
150 kg largeBody line so a playable troll has no ogre reach. `lint:anatomy` clause 0b now builds a species' own `body:`.
⚠ Two ceilings rise from the new rows themselves and were **not** raised: `lint:species-classes` (d) 420 → 428 (one net
new Person row × its eight unauthored fields) and `lint:folders` subject folders 849 → 854 (the taxonomy folders the
binomials need). Both await a ruling. Row-repeats idea re-pinned 1713 → 1711. Surprise: the size bench read the retired
`baseMass` and had silently become all-70 kg; it reads `adultMass` now.

**W3 — the senses** (D8). `Senses` exists from W1 with the three moved profiles; this wave adds the hearing and touch
profiles and their readers, the per-channel refusal, elf hearing, troll touch, and the constructed people's missing
`taste` and `smell` channels (and missing Sleep) verified through a body; `testharness sound`. *Acceptance:* unit — an arrival
between the two thresholds is heard by an elf and not a human; `taste` refuses on a constructed body; `sleep` refuses on
one (the shipped *You do not sleep.*). *Commit:* `feat(senses): hearing and touch are a kind's`.
✅ **Done** (`a59fddd8da`). The two profiles validated at `setSenses`; the body reads them through `Perception` seams
(`hearingThresholdDb`, `touchAcuity`, `senseAnswer` — defaults on the mixin, `Actor` reads its kind), so `Scene`'s
arrival and `listen` ask the hearer. No fineness exists on a touch Detail: `getDetailFor` gives a `coarse` hand no touch
slot, so `feel` reads it the warmth only. Elf `thresholdDb: 0`, troll `acuity: coarse`. Refusal rows
`reasons/sense/no-{hearing,smell,touch,taste}`, worded as the organ validators already say it. Decided: the shade
extends a new abstract **`kind/animate`** (kingdom, lifecycle, flesh, XY) that `kind/animal` now extends adding the five
channels — by-key inheritance cannot drop a channel, and restating the kingdom/XY on the shade cost +3 row-repeats.
Golden: three new keys (`hearing`, `touch`, `channels`); value changes are elf, troll, shade only. Row-repeats idea
1711 → 1708 (measurement: the elf's map no longer clusters). Gate (d) unchanged at 428.

**W4 — temperament** (D10; F1, F4 ruled yes). `Mind.temperament`; the estimator's baseline; `DispositionedMixin` on `Actor`;
`seedSpeciesTemperament` at the two seed moments; the sixteen seeds from the approved table (values: G5); a resting point on the lambret's row only (G6, ruled). *Acceptance:* unit — a non-person body with evidence decays to its
baseline, not zero; a person's seed is a `claim` row with `archetype: species` and decays; `testharness trait` reads an
animal. *Commit:* `feat(trait): a species temperament`.
✅ **Done** (`20cb9cbf05`). `Mind.temperament` (the shipped `ClaimSeed` shape; axis, sign = pole, size = weight;
unknown axis / zero / >100 / twice / extra key throws); `TraitPosition` takes a baseline (position only — a baseline is
not evidence, adds no mass); `DispositionedMixin` on `Actor` reads the body's kind (`isOrganism` → `hasMind` ×
`hasPersonhood`). Seed weight **±3** (G5): below every band (20/25), heavier than nothing, and a week of contrary acts
outweighs it — one unit act a day nets −4.0 against it; even the most damped trope that writes 2 (falloff 0.5) nets
negative. Decided: the dossier guard in `seedDispositions` ignores `archetype: species` claims; the trope skip is *the
ledger key names this body alone* (`getDurableHandle() === getIdentityPath()`), so Extras stop pooling too.
**Follow-up (`cd28c9349a`, owner rulings 2026-12-14):** *every animal a temperament* — the 23 minded non-person rows rest at a breed's
leaning, ±30 (over `pronouncedThreshold` 25, so the lean is named at rest; band unformed; ~5 unit acts of fresh contrary
evidence take it under the line and it decays back), the five fish through `kind/fish`; *every NPC person its people's
seed* — `dispositions` is `seed: true, seedWhenAbsent: true` (a new `FieldMeta` flag: phase 3 at mint calls
`seed<Field>` with the host's own value when the row states none), and `seedSpeciesTemperament` keeps a per-process
settled set so an Extra's copies cost one ledger read. ⚠ `lint:species-classes` (d) 454 → **431**, not 428: the three
person rows with no seed by the owner's earlier table (ghoul, satyr — *"outside the kit"* — and the shade, a player's
dead body nothing seeds) — **not raised**, awaits a ruling.
⭐ **W5 writes `temperament` on the lambret row when it creates it** (*sociable, curious*, ±30 — a resting point).

**Master merge (!870) + D20** ✅ (`bb65cb33bc` merge, `cd1e129aae` Gait). Conflicts were three ceilings only, re-measured: duck probes 438, subject folders 318 (master's new counting rule + W2's ruled 5), idea row-repeats 1699; wire-content fell to 132 and was re-pinned. `movementVerbs` followed the base's rename (git tracked it) and moved onto `GaitMixin` on `Fauna` + `ConstructedPerson`; `LocomotionLogic` asks `hasGait`. **No row authors `movementVerbs`** (so no golden key). The wiki spoiler snapshot had been stale since W1 (fields now listed per capability mixin, levels unchanged) — regenerated. ⚠ `lint:species-classes` (d) 431 → **474**: +43, one unauthored `movementVerbs` per concrete Fauna/ConstructedPerson row — not raised; joins the pending ruling. !870's renames: no hits in the branch's files.

**W5 — the tree and the read** (D11–D14, D16; F3 ruled yes). `Clade.parent`, `clade` on species (kingdom retired),
`FieldMarkedMixin`, `FieldMark`; the rung rows, marks and folk names (D16); lambret, ringtail and a `pilot` agent row
(inheriting, placed nowhere — go-live #4); the `known-by-sight` kind and row; the rung read; `presentationPhrase` rung 4
and `handlePhrase`; the widened recognition gate (D13); `noteSeen`; `natural-history` + `bandNotes`; `Stuff.rungFor`;
`testharness competence` and `testharness light`; the four perceptual `handlePhrase` callers moved to
`describeFor`; gate arm (e). *Acceptance:* unit — the transcript's five `look` lines from five staged viewers;
the mistaken read (knows ringtail, not lambret, cannot read the glow → *a ringtail*); a restart reads a told name back.
*Commit:* `feat(identification): a creature is named to the rung you can tell`.
✅ **Done** (`08c82e3b7f`). 20 Clade rows (folk names only the five the requirements give: *an animal* on animalia,
*a mammal*, *a bird*, *something like a cat* on procyonidae, *some kind of lizard* on sauridae; every other rung is
passed over), marks on the 18 peoples (a `figure`-level silhouette, so a people reads in dim light as before), the
hominid rung, the five-named rungs, lambret + ringtail (at the species root beside cat/wolf — no new folder), `pilot`
in generic-objects. The read walks the tree **as a protocol** (`FieldMarked.treeNode()`, a cached record cleared by
its setters): a value import of `Species`/`Clade` into `RecognitionLogic` closes a load cycle through `Visible`.
Decided: a tree whose kingdom names no folk name (plants, fungi, constructs) is **not read** — named as before; a
named animal reads `Name, <rung>` (G1); an authored description shows as before (G1b) so arm (e) stays 25 (its prose
corrected); `noteSeen` runs in `PerceptionApi.observe` (the perception moment, controller-liquidity W8), not the
controller; one encounter **and at most one exercise** per kind per game day; the list's path is
`/species-and-names/known-by-sight/realm` (a pack's documents root at its id, not `/stuff`); `handlePhrase(viewer?)`
replaces "move to `describeFor`" for `whereFor`/`whichSourceOf` (they need the definite/bare forms) — `Stuff.ts:364`
is the handle form itself and `LineReach.nameOf` has no viewer: both stay viewer-less. ⚠ **Bench** (no look bench
ships; a scratch micro-bench of 40 targets × 500 `describeFor`, light mocked, CPU): before ≈1.84 s, after ≈2.5–2.8 s
(+40–55 %) — persons ≈ flat, everyday animals +20–50 %, unfamiliar creatures 2–3× (the proxied calls of the walk and
the look-alike scan). A finding. ⚠ Gates not raised: species-classes (d) 474 → 663 (FieldMarked counted: `folkName`
on every species — never read there — and `marks` on most), row-repeats idea 1699 → 1745 (the rungs' `rank`/`parent`
lines, sibling species' `clade:` lines, the new pair), subcommand-words 59 → 61 (`testharness competence` /
`testharness light` — the plan's own names — collide with the flat `competence` / `light` verbs), closed-vocabularies
3 → 4 (`COMPETENCE_BANDS` is now refused at a mark's `skill` and the harness's band — P3's typo throw). Folders
subject ceiling fell 318 → 300, re-pinned. The organism-biology golden gained the two new bodies (additions only).
**Follow-up (`4650638a44`, owner rulings 2026-12-16):** folk names *a fish* (actinopterygii), *something like a dog*
(canidae), *something like a horse* (equidae), *some kind of cattle* (bovidae), each with a `detail` mark and on the
realm's list; unit cases for each unknown-kind read (22 green). Arm (d) now derives the base's own mixins out of the
count (no exempt-field list): **503**, of which exactly 29 are the lambret's and ringtail's unauthored capability
fields (474 without them, measured) — not raised, awaits a ruling. Raised with caller audits: row-repeats idea 1745,
subcommand-words 61, closed-vocabularies 4. *Bassariscus lucens* kept (owner).
**Authored (`5f2536959b`, owner 2026-12-16):** the ringtail from the real animal (1 kg, nocturnal, dens in crevices,
musk — a new `ringtail` aroma — bite and claw, spring litter of 3 after 52 days, curious/solitary); the lambret extends
it (3 kg carnivore, Domesticate for Pilot's handling — `lint:kept-animals` had been red since W5). ⚠ Arm (d) reads
**484**, not ≤ 474: each row keeps five gaps whose honest value IS the engine default (`mind` = the Animal class's six
feeds, `thermalStrategy: endotherm`, `sleepsStanding: false`, `moultEveryDays: 0`, `affordedGambits: []`), and stating
those is a row-repeats arm-D dead line (hard 0) — the two gates contradict here; not raised, awaits a ruling.
Row-repeats idea 1744.

**W6 — telling, marking, channels** (D15; F2 ruled yes). `introduce` over any living subject (`tellOf`); `learned` /
`toldBy`; `LabelledMixin` on Thing; the label's rendering (G9); `acquainted`; `social.autoIntroduceChannels`;
`metInPerson` and the *strangers* rule. *Acceptance:* unit — a muted reader learns nothing; `--anon` never introduces; a
channel-only name is still a stranger to `notify`. *Commit:* `feat(social): tell, mark, and the channel introduction`.
✅ **Done** (`1139118053`). `SoulMixin.tellOf` (person → today's third-party lines; creature → name + kind at the
teller's rung; plant → its common name, the tree not reading plants; the floor is no kind) and
`introduceOnChannel`; `IntroduceController` is IO and its two worded refusals are rows (`reasons/social/`, reason-rows
961→960 / 568→566). `learnIdentityOf(…, opts)`: a name defaults to `met`; a `channel` learning never overwrites `met`/`told`;
a channel learning fires no `tell` beat (one post is no acquaintance with each reader). `metInPerson` = a met/told record,
the subject holding a `met` record of you (you introduced yourself), or a contact. `acquainted` = the viewer's known name
(self → bare) else the handle; the reaction ring notes it and moderation's line lookup skips the hood check for it. The
ignore filter for the introduction is `ContactsMixin.ignores` at the fan-out (delivery unchanged — an anonymous line is
never dropped by omission); a forbidding channel's plain post introduces too. *He's*: a non-gendered organism's pronoun
reads its sex (local to `tellOf`; Pilot's row gains `sex: male`). Placement in the line is `whereFor` only when placed.
Surprise: `label` now shows in every thing's `which` (command-which census updated); `tellOf`'s helpers are module
functions so `SoulMixin` stays one cluster (mixin-clusters 42). `sense` asks `senseAnswer` per channel (W3 follow-up).
**W6 fixes (`fe9154d707`):** a reader who BLOCKS the speaker learns nothing from a channel introduction (beside mute
and ignore; delivery unchanged); the speaker slot opens the line, so a handle reads capitalized (`[lounge] Someone: …`,
`[lounge] A weaver: …` — `Mml.capitalized()` on the actor, taken after the name resolves); telling's naming moved onto
the recognition face (`RecognitionFace.tellingOf` → `RecognitionLogic`, which reads `rungFor` so a test's stubbed read
still flows) — `Soul.ts` has no free helpers, mixin-clusters 42 held. Every named gate held. **Shipped-rows test
(`1ca82a047a`):** `RecognitionLogic.rows.test.ts` mints the real rungs + cat/lambret/ringtail rows as the golden does,
with the shipped realm list: *something like a cat* lit, *some small animal* dark — fails without the kingdom's folk
name (checked).
⭐ **Perf (`38785b1409`) — the rung read memoized per scene.** A FRAME is one message rendered for one viewer:
`Mml.toString(viewer)` opens it at the outermost render (`enterFrame`/`leaveFrame` on the face); within it each body's
recognition and walk are worked once across forms, tree nodes and the realm's look-alike candidates resolve once, the
familiarity setting is read once; the viewer's encounters stay fresh. Outside a frame nothing is memoized. Look bench
(`RecognitionLogic.look.bench.test.ts`, `GYM_TESTS`; 40 bodies × 3 forms × 200 frames, CPU median of 7, load 5–21):
| group | merge-base | W6 (before) | after, in a frame | after, direct `describeFor` |
|---|---|---|---|---|
| people (20) | 985–1154 | 1190 | 650 | 1008 |
| everyday animals (10) | 356–391 | 605 | 252 | 509 |
| unfamiliar (10) | 371–387 | 2462 | 368 | 2150 |
| room (40) | 1692–1964 | 4185 | 1277 | 3341 |
In a frame every group is at or under the merge-base (the memo also dedups recognition the merge-base repeated per
form). ⚠ Outside a frame (chips, keyword matching call `describeFor` one at a time) animals stay ≈ +40–65 % and
unfamiliar creatures ≈ 6× — the look-alike scan resolves the realm's ~90 paths per read; a finding, not fixed.
⭐ **Owner rulings 2026-12-17 (review):** (A) `introduce` is people only again (`requires: class:Agent`;
`SoulMixin.introduceOther`, which refuses an animal `introduce-not-a-person`); (B) telling what a creature is, is the new
innate verb `point <creature> [--to <person>]` (perception; `SoulMixin.pointOut`, subject `requires: SensorMixin` — *the
rose isn't a creature*; only persons learn; refusal `point-not-known`) — two verbs, one `told` sink; (C) the emote
reversal built (emotes-slate): `;word` = catalog only, `:text`/`emote text` = free-form, a bare word is never an emote, a
`;` miss refuses `emote-unknown`; (D) a `;point` emote row in the expression pack.

**W7 — the image's data and the client** (D18). `MediaAsset` fields + `ImageRecipe`; the backfill; the projection;
`InspectionBody.tsx` — own portrait, or none and a chip (`rungFor`'s folk name) that sends `wiki <slug>`; the wiki pages
(N19) with the subject's portrait and property lines; the stale fallback comments in `Visible.ts` corrected; `@saxonberg/types` rebuilt. *Acceptance:* a record per species portrait with
`depicts` and a recipe; the porter's card has no `<img>` and a chip. *Commit:* `feat(media): an image says what it
depicts`.
✅ **Done** (`226cf4b2b8`). `ImageRecipe` (parts each optional, validated; `resolve(chain)` nearest-first, laid down
farthest-first — scalars nearest-wins, facts key by key, marks/references accumulate) and `MediaAsset.depicts` ·
`recipe` (stored as plain data, `setRecipe` validates) · `recipeParent`; `media_assets` is **`reset: keep`**. The
backfill: the bucket's `recipes/2026-12-13/` was readable — `full-prompts.json` is NOT the shipped set's (no clothing
or backdrop), so the 14 plates' recipes were **reconstructed from the generators that made them** (gen8/9/10, parsed
without running, over the rows at `84c62e2c`); the troll's equals `set2-prompts.json` byte for byte
(`src/tools/recipes/species-2026-12-12.json`, written by `ILLUSTRATE_SKIP_IMAGE=1`). The projection: `illustration`
is `{ key, depicts }` (no fallback — the promised `Organism` override never existed); `rung` is a per-viewer
`OrganismMixin` descriptor (`{ folkName, node, page? }`, only for a body with no picture of its own); G14's page is
the nearest at or above the rung through `WikiApi.pageAbout`, a **sync** read of a template-subject index the
`WikiRegistry` keeps (warmed when stood, updated by every write) — a projection cannot await `articleFor`. Client:
the chip sends `wiki <page>`, inert without one. 28 pages (18 peoples by common name, lambret, ringtail, 8 folk-named
clades by their clade name); `<composition>` opens with the subject's OWN illustration and the property line.
Decided: the attuned-born's row now names its own plate (`species/sensitivus.png`, in the bucket) — it named the
human's, an image presented as another node's. ⚠ The bucket still holds the elf/dwarf/halfling plates under their
old names (`eldarinus` · `khazadicus` · `periannath`): those three 404 until copied. Gates: no ceiling moved; two test lists gained `rung` (DETAIL_FIELDS shape, wake-matrix residual — no fire site).

**W8 — drive, walk, MR.** The blocking drive (`packages/wire/tests/species.dirty.wire.test.ts`), each checkpoint made to
fail once; the browser walk (`e2e/tests/species-walk.spec.ts`); `pnpm test`; the MR, with the content-reset note and
every recorded decision.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| the rung in a name | `look` (shipped) | innate | marks + folk names on rung and species rows; the list | `clade` and `parent` are constituents; the list on first read | none |
| telling | `introduce` | `SoulMixin` (shipped) | — | — | ⚠ the `subject` arg's `requires:` — a plant is not `class:Agent`; widen it or the verb fails closed and silent on every plant |
| marking | `label` | innate (shipped) | — | — | ⚠ the arg's mixin `requires:` must be true of every Thing (F2) |
| channel introduction | `chat` / `say` | shipped | the setting's row + default | — | none |
| natural history | `competence` | innate | the Discipline row; `bandNotes` | the dictionary warms it at boot (it is a platform row under a scanned class) — verify it appears in `DisciplineCatalogue` | `Exercise.from` throws if no row defines the key |
| hearing / touch / taste | `listen` · `feel` · `taste` | innate | profiles on the kit rows | with the species | the taste refusal's reason row must exist at `<root>/reasons/` |
| temperament | — (read by `traits`, brains) | — | values on species rows | with the species | `testharness trait`'s `requires: VitalsMixin` already admits an animal |
| the chip | a click → `wiki <slug>` | client | `rungFor` on the detail projection, carrying the page's slug (`articleFor`) | the page is wiki content | ⚠ a rung or species with no page: the chip has nowhere to go (G14) |
| the playable eight | `embody species` | char-gen | `char-gen.yaml` | read at first use | the roster key is the validator's list |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| exactly the eight; no half species anywhere | W2 |
| every person in the kit has a size; portrait matches row | W2 (sizes, anatomy) · ⚠ *portrait matches* for the four new peoples and any re-painted kit member needs images this build cannot generate without the bucket and a provider key — G13 |
| named only as far as identifiable; less in the dark; told survives a restart | W5, W6 |
| a natural historian names what a newcomer cannot; competence shows it | W5 |
| no channel post names a species; a plain post introduces; the name holds face to face | W5 (the handle), W6 |
| an elf hears what a human does not; a construct neither sleeps nor tastes | W1, W3 |
| a wolf culled, a person defeated; every trade animal as before | W1 (the golden; step 13, 14) |
| no own portrait → none, and a chip to the species' portrait | W7 |
| every species portrait's record says what it depicts and how it was made | W7 · ⚠ *how it was made* is read from `recipes/2026-12-13/` in the media bucket — G13 |

Nothing is unmapped; two criteria depend on assets outside the repo.

## Test & gate strategy

**Unit.** Each capability (setter throws, absent is absent); the golden; `TraitPosition` with a baseline (the season's
arithmetic for S1: a displaced animal axis returns within one half-life band); the rung read (a table of viewer ×
conditions × knowledge → rung, including the mistaken case and the floor); the hearing threshold arithmetic; channel
introduction per reader; `metInPerson`; `ImageRecipe.resolve` (parent-first, never flattened); the encounter threshold
(S3's arithmetic).

**Only the drive proves:** restart read-back (16), two viewers at one table (5–7), the client card (15), the trades'
animals end to end (14).

| # | step | pace | staged by |
|---|---|---|---|
| 1–3 | the eight; troll-sized; Augie, Mara | instant | player |
| 4 | an everyday animal named outright | instant | ⚠ **staged** — no animal is in the lounge: `clone /stuff/agent/cat --here` |
| 5 | a lambret: *something like a cat* | staged | `clone` the lambret agent row |
| 6 | told → *Pilot, a lambret* | staged | a second session `introduce`s it (the staged teller; Dave's line is content for go-live #4) |
| 6b | `introduce` onward; `label` | instant | player |
| 7 | a natural historian, untold | staged | **`testharness competence <body> natural-history <band>`** (owed, W5) |
| 8 | lights out | staged | **`testharness light <band>`** (owed, W5) — pins the place's light band |
| 9 | identifying raises natural history | short | player, on the staged lambret and ringtail |
| 10 | `--anon`: *Someone* / *A weaver* | staged | a seated NPC weaver posting through `eval` as the body |
| 10b, 10c | channel introduction; the *strangers* rule | instant | two sessions |
| 11 | an elf hears it | staged | **`testharness sound <dB> <words>`** (owed, W3) at a level between the thresholds |
| 12 | a construct neither sleeps nor tastes | short | ⚠ **staged** — Stew has no row: `testharness species <name> <constructed people>` |
| 13 | wolf culled; person defeated | staged | `clone` the wolf (`test-fixtures/…/newbie-wilds/agent/wolf`) and a sellsword |
| 14 | milk, fish, `stay`; + `smell`, the staged resting point (`testharness trait` read) | short | the trade packs' own drive fixtures |
| 15 | the porter's card: no picture, a troll chip | instant | player (browser walk) |
| 16 | restart; told and natural history survive | instant | `tools/` world restart |

**Soak** (the lane, after merge): S1 (twin: step 14's staged resting point + the unit arithmetic), S3 (twin: step 6 +
the threshold unit). ⚠ **S2 cannot run**: competence does not fade (G12). `clock-advance` stages each for the lane.

`pnpm test` at code-complete and at `/finalize` only.

## Risks & opens

### Product gaps (P16) — ✅ RULED by the owner, 2026-12-13 (*"accept all, label replaces, binomials fine"*)

The rulings, binding on the build (the questions as raised follow, for the record):

- **G1** — a named animal's name stays public (pets.md's rule holds); its **kind** reads at the viewer's rung: *Pilot, something
  like a cat*. **G1b:** an authored description shows as today; only the species word is gated.
- **G2** — the known-by-sight list is **every animal and crop with a species row in the realm** (sheep, hog, mule, pony,
  canary, bee, duck and the common crops included) plus **all eighteen peoples** (the kit, ghoul, satyr). Pigeon and rat are
  dropped until they have rows.
- **G3** — steps 4, 6 and 12 run staged.
- **G4** — `identification.familiarAfter` = **3 encounters on different game days**.
- **G5** — a people's seed is small: **a week of contrary acts outweighs it**; it never reaches `traits.pronouncedThreshold`
  on its own, and player traits stay hidden as today.
- **G6** — ~~only the lambret gets a resting point in this build~~ **REVERSED by the owner, 2026-12-14: *"give every animal
  temperament"*** — every species with `Mind` and no `Personhood` rests at its breed's leaning (W4); the lambret's
  (*sociable, curious*) lands with its row in W5.
- **G7** — `competence` keeps today's rule and line: natural history appears once earned, in the standard form. No new
  sentence.
- **G8** — `introduce` lines: unnamed creature *"That's a lambret."*; plant *"That's a rose."*; a high rung *"That's some kind
  of lizard."*; otherwise introduce's existing forms (`--to` as it works today).
- **G9** — **a label replaces the name**, as it does today for things, garments and arcana — now for plants too (*rose*).
- **G10** — trades counting for their own kinds: **deferred** (species-slate § Identifying a creature).
- **G11** — accepted: a hooded speaker on a channel reads by name to those who know them; the anonymous line keeps today's
  shape, `[lounge] Someone: …`.
- **G12** — **natural history does not fade** (capacity, never clock-decay); requirements and soak S2 corrected.
- **G13** — the four new portraits are made in a design session with the owner; W7 ships rows without an illustration if
  they are not ready. ⭐ The build **may read** the media bucket's `recipes/2026-12-13/` (read only) for the backfill.
- **G14** — the chip opens the **nearest rung with a page**; a rung with no page anywhere above it gets a chip that opens
  nothing.
- **G15** — size words by mass: **tiny** < 1 kg · **small** < 20 kg · none to 200 kg · **large** to 1 t · **huge** beyond.
- **G19** — binomials: lizardfolk ***Saurus apricus*** · catfolk ***Felis nyctops*** · centaur ***Hippanthropus*** ·
  constructed people ***Constructa sapiens***.
- **Host flags F1–F5** — all accepted as planned.

#### As raised


- **G1 — a pet's name stops being public.** The transcript reads a named animal as *something like a cat* until told;
  pets.md's rule (*it has a name, and names are public* — the route a lost animal gets home by) is reversed. **G1b:** an
  authored description of an animal (*a thin cat*) is hidden from a viewer who cannot reach the species.
- **G2 — the everyday list.** Sheep, hog, mule, pit pony, canary, bee, duck and every crop plant are not on it, so a
  newcomer reads a sheep as *a mammal*. **Pigeon and rat are on it and have no species rows.** Ghoul and satyr: the plan
  lists them (*all the realm's peoples*).
- **G3 — the transcript's cast does not exist.** No lounge cat, no Pilot, no Stew, no Dr. Vance; steps 4, 6 and 12 run
  staged as above.
- **G4 — how many encounters make a kind familiar** (the plan ships a dial `identification.familiarAfter`; its number is
  unlisted).
- **G5 — how large a people's seed is**, and whether a new character's `traits` shows it (a seed at or above
  `traits.pronouncedThreshold` prints *Ambitious* on a minute-old human).
- **G6 — which animals get a resting point, and the values.** Only the lambret's (*sociable and curious*) is the owner's.
- **G7 — the sentence after a band in `competence`.** One is given (natural history, novice). The other bands' sentences,
  and whether other Disciplines get any, are unlisted; and a discipline with no evidence is **absent** today, so a
  newcomer's `competence` shows no natural-history line until their first identification.
- **G8 — `introduce`'s other lines.** Given: a named animal. Unlisted: an unnamed creature, a plant, a kind you can only
  place at a high rung, and whether `--to` applies.
- **G9 — the label's form.** The requirement reads *a flowering bush, labelled "rose"*; today a label **replaces** the
  name (`rose`, or `rose (a wand of light)`), for garments and arcana's items too. Does the new form apply to all of them?
- **G10 — trades counting for their own kinds** (stockmanship for breeds, fishing for fish): in the slate, not in the
  requirements. Not built.
- **G11 — a hooded speaker on a permitting channel** now reads by name to those who know them (today: as hooded). And the
  anonymous line's shape — the transcript's `Someone says, "…"` against a plain post's `Name: …`.
- **G12 — natural history "fades with disuse".** The requirements say it *like every Discipline*; no Discipline fades
  (advancement.md). Building a decay is a new rule for all competence or a special case for one row — not planned.
- **G14 — the chip's destination.** `wiki <species>` resolves only an authored page. The plan authors pages for the kit
  and the authored rungs; a creature read at a rung with no page (or a trade's species) gets a chip that names the rung
  and opens nothing. Which nodes get pages beyond those is unlisted.
- **G13 — images.** New portraits for the four new peoples, and reading `recipes/2026-12-13/`, need the media bucket and
  a provider; the build agent has neither by default. Without them W7 backfills from whatever recipe files are placed in
  the worktree, and new rows ship with no `illustration` (so: a chip, no picture).
- **G15 — *some small animal*.** The size word's bands (what mass is *small*) are unlisted, and no size-word vocabulary
  ships for bodies.
- **G19 — four binomials** (lizardfolk, catfolk, centaur, constructed people): the requirements give the rule (*for the
  body*), not the names.

### Engineering risks

- **W1 is one large commit** across 14 packs (the precedent's shape). The golden is what makes it safe; if the golden
  cannot be made to reproduce for a pack, that pack's rows are the finding — do not loosen the golden.
- **The class tree may need one more level** once real rows are measured (D3's rule). A new class per combination is the
  failure to stop at.
- **`describeFor` runs for every target × viewer.** The rung read must stay cheap: chain depth ≤ 6, marks per node small,
  the list a `Set`, one belief recall per target (already paid). Measure with the shipped look bench before and after W5;
  a regression over the 10 % noise floor is a finding.
- **`beliefs` wipes nightly** (pre-alpha): told names and encounters reset each night. Step 16 is a restart, not a night.
- **Trope writes to animals** (F1's walk): generic clones share an identity path, so evidence would pool across a herd
  exactly as it does today across Extras of one row. W4 skips the write for a body with no minted identity and records
  it.
- **`BloodReading`'s glob** over `/stuff/idea/species/**` now meets Clade rows at intermediate paths; W1 narrows it by
  capability.
- **Stop and ask** if: a `sentient` reader turns out to mean suffering; F1–F5 are unanswered when their wave starts (do
  the other waves first); the content reset at deploy is refused.

### Where the requirements or the slate are wrong

- The slate's capability table lists **`Production`**; taps left the species two builds ago.
- The slate says the living tree **is already in the data**; only kingdoms are.
- The requirements' *one flag for three things*: in the code every reader meant **personhood** (one also mind); none meant
  suffering.
- The transcript and drive name characters and a lounge animal that have no rows (G3); the everyday list names two
  animals with no rows (G2).
- *Every person row carries a portrait* — sixteen keys are stated; the files are in the bucket and unverifiable from the
  repo.
- *Competence fades with disuse, like every Discipline* and soak step **S2** — competence has no decay (G12).
- *`wiki <species>` … the species' page* — no species page exists and the wiki does not resolve a species (G14).

## Deferred seams

- **`Binding`** (what pays for its magic) → [bestiary-slate](../slates/world/bestiary-slate.md) § 18a; `pays` is on the
  base, ready to move.
- **What a construct suffers** → [species-slate](../slates/world/species-slate.md) § *A constructed person suffers*;
  attaches as fields on `Sentience`.
- **The promoted eight's mechanics** → species-slate § *Two pools and a ratchet*; each is a capability value or a new
  capability on a row that now exists.
- **Familiarity by culture** → [lineage-slate](../slates/society/lineage-slate.md): more `known-by-sight` rows, chosen by
  culture.
- **Trades reading their own kinds** (G10) → a `discipline` on a `FieldMark`.
- **Prompt composition, pens, commissioning** → go-live #5 over `ImageRecipe`.
- **Marks for the trade packs' species** → each trade, as its rows are next touched; gate arm (d) counts them.
- **Splitting natural history** → three rows that `specialize` it.

## Critical files

- `packages/server/src/mud/platform/idea/species/Species.ts`, `Clade.ts`
- `packages/server/src/mud/lib/material/Edibility.ts`, `platform/idea/material/Food.ts`,
  `packages/server/scripts/check-material-classes.ts` — the pattern
- `packages/server/src/mud/api/species.ts`, `platform/idea/api/SpeciesLogic.ts`, `lib/species/Organism.ts`
- `packages/server/src/mud/platform/idea/api/RecognitionLogic.ts`, `lib/stuff/Stuff.ts` (~400–520),
  `lib/belief/BeliefStore.ts`
- `packages/server/src/mud/platform/idea/catalogue/ChannelCatalogue.ts` (296–350), `platform/idea/api/SocialLogic.ts` (~300)
- `packages/server/src/mud/lib/trait/{TraitPosition,Dispositioned}.ts`, `lib/character/Character.ts` (~110),
  `lib/creature/Actor.ts`, `lib/behavior/Behaved.ts` (~400)
- `packages/server/src/mud/lib/perception/Sound.ts`, `lib/message/Scene.ts` (~394), `lib/mind/Equanimity.ts` (~283)
- `packages/server/src/mud/lib/media/MediaAsset.ts`, `lib/description/Visible.ts`, `api/subscription.ts`
  (`DETAIL_FIELDS`), `packages/server/src/tools/illustrate.ts`
- `packages/server/src/mud/config/char-gen.yaml`, `platform/idea/cmd/charactergen/EmbodyController.ts`
- `packages/content/species-and-names/content/stuff/idea/species/**`
- `packages/client/src/components/cards/InspectionBody.tsx`
- docs: [race.md](../subsystems/race.md) §§ Material substrate, History · [belief.md](../subsystems/belief.md) ·
  [presentation.md](../subsystems/presentation.md) · [trait.md](../subsystems/trait.md) ·
  [advancement.md](../subsystems/advancement.md) · [media.md](../subsystems/media.md) ·
  [pets.md](../subsystems/pets.md) · [review-questions.md](../review-questions.md)

## Drive record

**Blocking drive** (`packages/wire/tests/species.dirty.wire.test.ts`), final fresh-database run (run 6, 16:41–16:49, 8 min 16 s including a 159 s boot and the restart): **16 of 19 green** — 1, 2, 3, 4, 5, 6, 6b, 7, 8, 10b, 10c, 11, 12, 14 (14a, 14d), 15, 16. Step 13 was re-run on its own afterwards and is green (the person half; see below). **Red: 9 and 10 (the NPC half).** Steps 3, 14b and 14c: 3 is the walk's bar station plus the orc/dwarf pages here; 14b and 14c are the trade packs' own drives (`fishing.dirty`, `dairy.dirty`), the plan's named staging — neither re-run here. 14c passed in run 2 before the move.

**The drive stands in the scaffold only** (`lint:wire-content` held at 133, coordinator ruling). Moved: Katie → Hobb the testbed porter (the same troll row); Augie and Mara → the walk; the lounge cat → the plaza's cat; Pilot → the testbed hall; the weaver → Hedda the smith (`force`).

**What it found:**
- ✅ **Fixed (`e6070d7c76`)** — every char-gen confirm failed with a controller-error. `seedSpeciesTemperament` was gated to `EmbodyController`, but the caller is the `EmbodyConfirmController` subclass.
- ⚠ **Step 9 — a design gap, not fixed (P16).** `noteSeen` exercises natural history only when the read is `how: 'skill'`. Every unfamiliar kind's marks are `skill: novice`, so an untrained viewer never reads one by skill, and natural history never starts by play. Familiar kinds exercise nothing. A newcomer's `competence` stays empty after any number of looks. This needs a ruling: an untrained mark rung, or count the attempt.
- ⚠ **Step 10 — the NPC half is unproven.** `force hedda "chat <path> --anon …"` answers ok, but no line reaches the reader. `force hedda say hello` produces no frame either, and nothing is recorded in diagnostics. The player half (`[ch] Someone : …`, no species) is green.
- ⚠ **Step 13 — the wolf is not culled, and master behaves the same.** The cull is `handleDown` (`CombatLogic.ts` ~3907), reached only by a poise-contest down. A beast downed by its wounds (`checkVitalsResolution` ~3976–4006) ends at incapacitation. W1 only renamed the predicate there (`safeIsSentient` → `isPersonBody`); the merge-base diff shows nothing else. In every staging, the wolf went down by wounds (bled white, bones broken) or won. Recorded, not asserted. The person half is asserted: an ordinary fight ends with the stand-in down and alive. Under `--lethal` the winning blow defeats and the separate coup then kills (run 6) — the two-stage death, unchanged.
- ⚠ **Step 16 restart crash — not this branch.** In run 2 the restart failed to boot: `ThermalMixin.setThermalClockStamp: expected a finite number >= 0, got -23.681` on `/world/terminus/city/counting-houses/cash-and-carry`, after a game-clock advance (`advanceToHour`) earlier in the run. Runs 4–6 do no clock advance and restart cleanly. This branch touches nothing in Thermal.ts, the world clock, persistence or ContainmentLogic (merge-base diff).
- ⚠ **`smell` answers went-wrong in some rooms.** Seen in the testbed hall and anything one hop from it, and in the yard after the fight: *"the smell fold wrote while the world was held still: a field change fired"*, a `bulkMaterial` change during the held-still walk. The shaft foot and the works read clean. The branch's smell changes are read-only; cause not found. Step 14d smells at the shaft foot.
- ⚠ `very-dim`: the room lists no creature, and `look cat` names Pilot *someone*. Step 8 uses `dim`, where the room reads *Pilot, some small animal*.
- `competence` lists `natural-history` by its key, not its label. Every Discipline is shown that way (G: `competence` unchanged).
- `stay` on an unbonded farm dog: *"a rough-coated collie looks at you."* — accepted as the dog answering.
- `testharness vanish` is refused (`test-refused`) for the founder on a cloned cat.
- Noise: `ManagedGroupProvider: change listener threw … reading 'catch'` from `TestHooks.#seatOnCommittees` on every committee seat.

**B2** (`SPECIES_B2=all SPECIES_NO_RESTART=1`, kept world): all seven went red for the broken thing:
- 5: the newcomer, staged as a naturalist, reads *a lambret*.
- 6: with no telling, the reader still sees *something like a cat*.
- 8: with no dim light, no floor.
- 10b: with the setting off, the reader sees *Someone*.
- 10c: with no introduction back, the poster stays hidden.
- 11: at 15 dB the human hears too.
- 13: killed after the down.

**Runs:**

| run | DB | what it found | time |
|---|---|---|---|
| 1 | kept | step 2: char-gen confirm broken; clone permissions; `-t` filter skipped names with `*` | — |
| 2 | fresh | confirm fixed; bar-cat prompt cascade; restart thermal crash | ~25 min |
| 3 | fresh | the wolf bleeds out (attrition path) | stopped |
| 4 | fresh | scaffold move; smell; force tokenizing; 8's bystander was told | ~12 min |
| 5 | fresh | eval reach (troll re-homed to the hall); 8 → `dim` | 11.5 min |
| 6 | fresh | **16/19** | 8 min 16 s |

**Walk** (`e2e/tests/species-walk.spec.ts`; vite on 5173 against the world on 2014). Run once, then the two red stations again: **3 of 4 stations green.**
- Green:
  - 1: the picker shows the eight and no half species.
  - 2–4 + 6b: `look me` → *a human*; `wiki dwarf` → *Homo robustus*; a thin cat named outright; Pilot *something like a cat* until the founder's `point pilot` (*"That's Pilot — he's a lambret."*), then *Pilot, a lambret*; the label → *rose*.
  - 10b: `[ch] <poster> : Is the bar open?`.
- Station 15:
  - Green: the porter's card has no picture and a **troll** chip, and the chip opens the troll page.
  - ⚠ Red: **the troll page shows no portrait.** There is no `<img>` at all; the page opens with the heading, the property line and the table. A W7 finding (`<composition>` should open with the subject's own illustration) — not fixed.

**Review-round re-run (2026-12-16, 17:04–17:23)** — the five drive findings fixed as one batch, then the affected steps against ONE fresh world (reset, booted on 2014, kept for the probes and the walk, torn down by PID): **8, 9, 10 green** (run A 17:04–17:07, 8 green / 9 red on its own staging; run B 17:17–17:20, 8 + 9 + 10 green, 2 min 34 s with the boot), **walk station 15 green** (7 s).
- **Step 9 — count the attempt (owner ruling 2026-12-16).** `noteSeen` now counts an encounter for every kind seen at `detail` (the floor included — D14 says so; it skipped the floor) and exercises natural history for every kind the viewer does not know by sight, named or not: the mark's band when read by skill, `trivial` (the untrained grade) otherwise; still once a game day per kind; a kind known by sight, none. The step's learner now stands on the plaza first (the hall's arrival look already exercised it) and reads `natural-history — untrained` after one sight.
- **Station 15 — the portrait.** The server always sent it (`<image key="species/trollius.png"/>` heads the composition); the client's `MmlRenderer` had no `image` case and rendered the void tag as nothing — the wiki's own `<image>` component had never shown either. Now an `<img>` from the media bucket (a key that leaves the bucket is not fetched).
- **Step 8 — never *someone* for an animal.** The rung read's can't-see branch and `obscured()` answered `someone` for any Agent; a non-person organism now reads its floor (*some small animal*), a person still *someone*; `OrganismMixin.unnamedPhrase` likewise (an animal with no common name, no viewer). At `very-dim` `look cat` now reads *some small animal* (no name — the figure is not made out), asserted in step 8 beside `dim`, which stays the transcript's lights-out (the room lists the creature only at `dim`).
- **Step 10 — the NPC half.** Two staging defects, neither the channel: `force hedda` finds nobody (her keeper was never told her name — recognition gates it) and `ForceController` returned a silent ok; it now notes `empty-result` (declined). And `force <who> "<line>"` keeps the quotes in the line; `--` ends `force`'s options (`force smith -- chat … --anon …`). The forced post is then HELD: no NPC carries a tuner (a phone with Messages), so it never reaches the reader (held-never-silent). The NPC signature is proven at the channel layer (`ChannelCatalogue.introduce.test.ts`: *A smith*, never her name or a species); Hedda's row authors `smith` first (her keywords led with her name, which would have signed her *A hedda*). ⚠ An NPC posting to a channel by the verb needs a tuner nobody stages — a product gap, recorded, not invented.
- **`smell` went-wrong — master's, not this branch.** Caught with the stack: the held write is `/world/testbed/thing/cistern` (`SingletonWaterStore`): its first read stands it at its authored level (`WaterStore.prime` → `standAt` → `setMaterial` → `bulkMaterial`) and its rain fill reconciles on read (`bulkAmount`), neither standing off on `worldHeldStill`; the smell fold reaches the works' cistern from the hall and the yard. `WaterStore.ts` is untouched since master's `cbf854669a` (12-03); `eval` of `SmellModality.signalAt` alone reproduces it; the branch's smell-path edits (`Olfactory.acuity`, the `getSmells` guard) are reads, and `noteSeen` is not on the smell path. Intermittent (it depends on the clock since the last fill). Left for a master fix: a `worldHeldStill` stand-off in `WaterStore.prime`/`reconcileFill`.

- **Verified:** server, client and wire `tsc` clean; the rung · rows · tell · introduce · rung-chip · Force tests (65) green; `pnpm test:near` 10 889 green, 1 red — `species-pages` found the animal kingdom's folk name (`92daf21d81`, after W7's pages) with no page; `wiki/main/animalia.md` added (*an animal*, the floor), now green; gates duck-typing 437/437, lib-statics 333/333, object-verbs 0, module-scope, imports, discipline-by-name 15/15, world-reads 13/13, wire-content (no rise), test-content, folders 300/300 — all green, no ceiling moved.

**Soak drive** (`species.soak.dirty.wire.test.ts`, S1 + S3): it typechecks but has not been run. Its span jumps (30 days, then three days) are the soak lane's.

## Time to merge (updated 18:47)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| W1 decomposition | W0 | 2–3 h | the largest wave; 14 packs, 97 rows, ~40 reader sites; no measured precedent here (materials !555 was a day) |
| W2–W7 | in order | ~1 h each | W0 took 16 min; these are content + one subsystem each |
| lint:family · MR | W7 | 10 min | the table |
| drive + walk | MR open | ~1 h | the table |
→ ≈ 9–10 h to MR-plus-drive · risk: W1 is the one big unknown

**Impact line** — `master 9fec6d9886..caf50648df (!887 the money sweep + its retro, hotfix #352 inbound lanes, the calendar + engineering design branches; merge 0988c73adf; then 3461139770, docs-only — the api-docs slate, merge 586d8fb397)`: brings the money sweep — coin is `CashMixin`/`isCash` at ⊙0.01 (`Coinage`, `isCashLike`, `COIN_PATH` gone), one `settle … any` for the credential-then-cash ladders, the opening advance per business, `house payroll`, `PersistableApi.retire` (snapshot and destruct in one tick; `Avatar.restore()` and the `onDestruct` save gone; sign-out goes through it), `lib/banking` · `lib/retail` · `lib/employment` · `lib/commerce` · the banking/retail/inventory controllers · ~20 reason rows (banking, payroll, claims, `refused-by-container`) · compact-law statute text · the water/energy/tpa/transport/residence/trade-mining/trade-haulage pack readers of money · the connection logic (`clearInboundSequencing` gone, inbound lanes) · 14 wire tests + 3 e2e specs; conflicts only in three ceilings (duck-typing 433, reason-rows 959/565, silent-catch 968 — each base − species − money sweep, measured equal); no species-branch file named a renamed money symbol · drive/walk: drive steps 2, 10b, 10d (login into the lounge / a joined channel — the login path's `Avatar.enter → markSessionStarted → announceSessionPresence → introduceOnChannels` is untouched by master; read) and 16 (the restart: beliefs still flush in `onDestruct`, now reached through `retire` at sign-out); walk stations ⭐1 (char-gen login) and ⭐2–4/⭐10b (login-driven); no drive step or walk station touches coin or a sale · suite: at finalize

**Impact line** — `master aff2e211bf..9fec6d9886 (!886 the game MCP + its retro)`: brings `packages/mcp` (an MCP server over the game connection, its lockfile entries), access tokens (`token issue|list|revoke`, `access-token` kind, `token` reason rows), `agents: refused` on the speech/gathering/combat views, `CmsApi.write` / `POST /api/cms/write` requiring a version, `AuthoringEvent.author` as the identity path, three ratchet conflicts (subcommand-words 61+2 → 63 by both owner rulings; duck-typing 442 − W1 5 = 437 measured; wire-content master 133 measured) (160 files, +8737 −700 outside docs) · the branch cites neither CmsApi.write nor AuthoringEvent.author · drive/walk: step 10 (say/chat views carry `agents: refused` — a person types them, unchanged) · suite: at the next suite moment · cost: ~10 min (merge 1, ceilings 2, tsc 2, gates 2).

**Impact line** — `master f2fb19be99..aff2e211bf (!870 alpha-places; merge bb65cb33bc)`: brings the eternal-city and saxonberg packs' venues (Market Street under `/world/eternal-city/<venue>/`, `/guild/moderators` into `saxonberg`), the energy pack's `lighting` (was `publicLighting`; `ElectricLight` retired), `tpa-agency` documents + `/system/tpa/idea/TeleportAuthority`, movement lines built from a `Move` with mode-row verbs and a species' own (`movementVerbs` → `Gait`, D20), the lounge's Dave/terminal/business rows, test-fixtures' Terminus, three ratchet re-pins (416 files, +9107 −2219 outside docs) · drive/walk: steps 2–6 (the lounge and bar rows it touched — Dave, the business, the terminal), 8 (lights out reads the renamed `lighting`), 11 and 13 (an arrival line is a `Move` now; the wolf's verb asks `Gait`), 15 (the porter fixture's Terminus in test-fixtures) · suite: at the next suite moment · cost: ~25 min (merge 2, three ceilings re-measured 3, Gait 5, verify ~15).
