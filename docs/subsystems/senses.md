# Senses

The multi-sense perception substrate. Content authors write rooms
once with `<sense channel="X">` regions and per-sense `Detail` slot
maps; viewers see only what their sensorium can perceive; the four
contact-family single-sense verbs (`smell` / `listen` / `feel` /
`taste`) and the gestalt verb (`sense`) all route through the same
substrate. Auto-on-entry fires `sense` so a player perceives a new
room across their full sensorium without typing.

This doc covers BOTH halves of the substrate:

1. **The authoring half** — `<sense channel="X">` MML wrappers,
   per-sense `Detail` slot maps, the `senseStripAugmenter`. Shipped
   in the 2026-06 senses build.
2. **The physics half** — `PerceptionApi`, the seven `Modality`
   singletons (vision / smell / sound / touch / taste / verbal-esp
   / emotive-esp), the field propagation walks for vision / smell /
   sound, contact thermoreception for touch, per-frame modality
   attribution at `Scene.modality` + `SensorMixin.filterMessage`,
   organ-gates-modality with the augmentation widening
   (`PerceptionApi.sensorium` walks BodyPlan organs + active-mixin
   `_grantsModalities`). Shipped in the 2026-06 perception build.

The slate's deferred items — smell trails / temporal persistence,
active-sense (echolocation), full ESP field walk, per-species
hearing / tactile / gustatory profiles — remain Wave 3+. (Vitals
burn-damage on scalding contact, listed deferred here originally,
shipped with the thermal build — see [thermal.md](./thermal.md).)

## ⭐⭐ Sense organs are parts (organism-biology D11, W9)

A body's senses DERIVE from its organs: a part authors `senses: [{ modality,
media?, watchDeg? }]` (and `serves: [vision | hearing | smell]` for the
organs a wound can cost), and `Body.modalitiesIn(medium, present)` /
`modalities()` read them — the plan's `sensoryPorts` retired (every
shipped plan's derived senses equal its old ports, golden-pinned). Eyes,
ears and a nose are on the head modules, the tongue on the head (or the
mouth), touch on the torso.

- **A wound costs the sense.** `vision`, `hearing` and `smell` are body
  capacities, read AS THE BODY STANDS (`capacityAsStands` — no reconcile
  under a sight gate): an `impaired` pair of eyes costs one perceived
  band, `failing` two, `lost` cannot see (`Actor.perceivedBandModifier` /
  `canSeeOverride`); the nose's acuity scales by its band; hearing ships
  as a capacity `assess` shows, with no multiplier. A lost organ senses
  nothing. Looking at YOURSELF says so (`Your sight is blurred.`);
  anyone else's wounds stay `assess`'s.
- **The species' vision reaches perception.** `Actor.getVisionProfile()`
  answers the species' `vision` profile (`senseProfile('vision')` on its
  `Senses` capability, since the species build); `VisionModality.perceiveFor` now reads
  `scotopicMin` (below it, nothing) and `photopicMax` (above it, dazzled to
  one band under) as well as `bandShift`. ⚠ `bandShift` stays DECLARED on
  the species (B36): deriving it from an eye's aperture would need a
  per-species eye override on shared plans.
- **The watched share.** `watchDeg` on an eye (person 190, wolf 250, cow
  330, crab 360): effective perception gains `(watchDeg/360 − 190/360) ×
  detection.watchWeight (6) × the eyes' band` — persons read exactly as
  before, a cow spots a `subtle` hide a wolf misses. No facing.

## Substrate consumed

- [light.md](./light.md) — vision substrate; unchanged. `look` stays
  vision-only (now expressed via the augmenter's `filter: ['vision']`).
- [race.md](./race.md) — `BodyPlan` + `Species`. This build adds
  `BodyPlan.getModalities()` and the species' smell profile (the
  `olfactoryProfile` field then; the `smell` channel of the `senses` map
  since the species build).
- [messaging.md](./messaging.md) — the `MarkupAugmenter` pipeline.
  The new `senseStripAugmenter` slots onto `VisibleMixin.markupAugmenters`.
- [message-rendering.md](./message-rendering.md) — MML vocabulary.
  The `<sense channel="X">` tag is a new semantic core member; flatten
  + parse already handle unknown tags transparently, so the wrapping
  ships without renderer / client changes.
- [persistence.md](./persistence.md) — `Detail` rides the
  instruction-field path (`applyDetails` Phase 2);
  the species' sense profiles ride the scalar-default rule (one `senses`
  map since the species build, inherited by key).

## What ships in this build

### `SenseChannel` vocabulary

Canonical physical-sense channel union, declared in
`lib/description/Perceiver.ts` alongside the runtime
`SENSE_CHANNELS` array:

```ts
export type SenseChannel = 'vision' | 'hearing' | 'smell' | 'touch' | 'taste';
export const SENSE_CHANNELS: readonly SenseChannel[] = [...];
```

Perceiver is the actor-side surface that perceives across these
channels, so the vocabulary's home is here — BodyPlan declares
which ports a body has but uses this type to label them; Detail
stores the prose per channel but uses this type to key its slots.

Used consistently across every surface: `SensoryPort.modality`,
`Detail` per-sense slot map keys, `<sense channel="X">` MML wrapper
attribute, `senseStripAugmenter` filter, the four `requires*` verb
validators. The eyes-modality entry uses `'vision'` (the
channel/process word), NOT `'sight'` (the organ word). ESP / alien
channels are deliberately NOT in this union for v1 (slate Wave 3).

### Per-sense `Detail` slot map

`DetailedMixin`'s `Detail` shape grew from a single `description: string`
to a per-sense slot map. Authoring accepts both shapes:

```yaml
# New per-sense authoring.
details:
  bookcase:
    keywords: [shelves]
    vision: "Hand-tooled leather spines."
    touch: "Smooth walnut, grain runs vertical."

# Legacy authoring — still works, populates the `vision` slot.
details:
  bookcase:
    keywords: [shelves]
    description: "A tall walnut bookcase."
```

Mixing the two (`{ description: "...", vision: "..." }` in the same
entry) is rejected at applier time with a clear error — pick one
shape per entry.

Lookup gained an optional `sense` argument:

```ts
host.getDetail('bookcase');           // → vision slot (back-compat)
host.getDetail('bookcase', 'vision'); // explicit, same as above
host.getDetail('bookcase', 'touch');  // touch slot, or null
host.getDetail('bookcase', 'touch', 'parent'); // sense + nested parent
host.getDetail('lock', 'handle');     // legacy parent-arg shape preserved
```

The 2-arg dispatch distinguishes sense-vs-parent by recognising the
five `SenseChannel` literals — any other string is treated as the
legacy parent path.

`setDetail` gained an overload accepting a slot map:

```ts
host.setDetail(['bookcase'], 'A tall walnut bookcase.');                 // legacy
host.setDetail(['bookcase'], { vision: "...", touch: "..." });           // new
```

Per-field invariants on the slot-map shape: at least one slot must
be populated; every populated slot must be a string. The wire
projection (`getDetailEntries` / `getDetailEntry` consumed by the
inspection-card subscription substrate) projects the `vision` slot
into the existing `description` field — non-vision slots are
server-side state only; the v1 wire stays single-channel for back-compat.
Persistence migration is implicit — pre-existing documents with
`{ description: "X" }` re-hydrate transparently into the `vision`
slot on first load.

### `<sense channel="X">` MML wrapper

A new semantic MML tag parallel to `<chan>` / `<player>` / `<mention>`.
Lives in any long description; the server-side `senseStripAugmenter`
drops regions the viewer can't perceive before the body ships to the
client. The flatten / strip-tags failsafe emits children verbatim
(`Mml.flatten('<sense channel="smell">garlic</sense>')` = `'garlic'`),
so the wrapping adds no failsafe artifacts. The client's `parseMml`
recognises it as a tag node with `channel` attr without any client
changes — unknown tags already round-trip transparently.

`<detail key="X" sense="Y">` adds an optional `sense=` attribute to
the existing `<detail>` tag. Default-absent = `'vision'` (the
back-compat default; existing detail authoring keeps rendering
unchanged).

### `Mml.stripBySense`

The strip primitive lives on `Mml` (per the hard rule that nothing
outside `api/mml.ts` may import `api/mml/`). Two rules:

| Tag                                | Channel ∈ allowed | Channel ∉ allowed             |
| ---------------------------------- | ----------------- | ----------------------------- |
| `<sense channel="X">…</sense>`     | keep tag + recurse | drop tag AND children       |
| `<detail key="K" sense="X">…</detail>` | keep tag + recurse | drop tag, KEEP children inline |
| All other tags                     | preserve, recurse | preserve, recurse             |

Untagged prose is always preserved.

### `senseStripAugmenter`

A new entry on `VisibleMixin.markupAugmenters`. Reads the per-call
`opts.filter` (a `readonly SenseChannel[]`) and the viewer's
sensorium (from `PerceptionApi.sensorium(viewer)`); strips
regions whose channel isn't in `filter ∩ sensorium`.

```ts
function senseStripAugmenter(text, host, viewer, opts?) {
  const sensorium = PerceptionApi.sensorium(viewer);
  const filter = opts?.filter ?? sensorium;          // gestalt fallback
  const allowed = new Set(filter.filter((ch) => sensorium.includes(ch)));
  return Mml.stripBySense(text, allowed);
}
```

The augmenter ordering: `senseStripAugmenter` runs FIRST
(parent-first walker, Visible above Detailed in the typical chain),
`wrapDetailKeysAugmenter` runs SECOND. Strip-then-wrap is correct
because wrapping inside a region destined for the strip is wasted
work.

### `Mml.augment` + `MarkupAugmenter` widened with `opts?: AugmentOpts`

The substrate walker is exposed as `Mml.augment(text, host, viewer,
opts?)` — a static on the `Mml` class. Callers thread through the
class handle: `import { Mml } from '../../api/mml'; Mml.augment(...)`.

The augmenter contract is `(text, host, viewer, opts?: AugmentOpts)
=> string`. The optional `opts` parameter is the senses build's
addition; older 3-arg augmenters keep working (TypeScript covariant
params). Verbs that care about the filter pass it explicitly:

```ts
location.getMarkupLong(viewer, { filter: ['vision'] });             // look
location.getMarkupLong(viewer, { filter: ['smell'] });              // smell
location.getMarkupLong(viewer, { filter: PerceptionApi.sensorium(viewer) }); // sense
location.getMarkupLong(viewer);                                     // subscription — gestalt default
```

The inspection-card subscription's `read = (stuff, viewer) =>
stuff.getMarkupLong(viewer)` passes no opts and naturally gets the
viewer's full sensorium — the right "what does this viewer perceive
right now?" projection for the cockpit.

### `BodyPlan.getModalities()` + `PerceptionApi.sensorium(viewer)`

`BodyPlan.getModalities(): SenseChannel[]` returns the deduped
channel list from `sensoryPorts`. A sessile body plan with no ports
returns `[]`.

`PerceptionApi.sensorium(viewer)` is the canonical viewer →
sensorium walker. Walks viewer → Organism → Species → BodyPlan →
`getModalities()`; returns `[]` when any step is null (a
non-Organism viewer, an Organism without a Species, etc.). Shared
by the augmenter AND the four `requires*` validators.

`SenseChannel` is declared in `lib/description/Perceiver.ts` (the
actor-side perception surface). `PerceptionApi.sensorium` lives
on the API class so consumers thread through the api/ layer rather
than importing a bare function from lib/.

### The smell profile (`senses.smell`)

Shipped as `Species.olfactoryProfile`, parallel to `visionProfile`; since
the species build both are channels of one `senses` map on the `Senses`
capability (below). A single coarse `acuity` scalar:

```ts
export interface OlfactoryProfile {
  acuity: 'keen' | 'normal' | 'dull';
}
```

The nose multiplies a signal by it: `keen` ×10, `normal` ×1, `dull` ×0.1. A kind
that smells nothing has **no `smell` channel** (the retired `acuity: none` is a
`lint:species-classes` sentinel). See [§ One smell](#one-smell-source-air-nose).

⭐ **All five are a kind's (species D8, W3).** A species' `senses` map
carries a profile per channel: the hearing profile `{ thresholdDb }` (the
quietest arrival it hears; unstated, the human 10 dB) and the touch
profile `{ acuity: fine | normal | coarse }` (unstated, `normal`). The
body asks its kind through the `Perception` seams —
`hearingThresholdDb()`, read by `listen` and by every audible arrival
(`Scene.toAudible`); `touchAcuity()`, read by `Detailed.getDetailFor`,
where a `coarse` hand (the troll's) resolves no per-detail touch prose
and `feel` reads it the warmth only (a touch slot carries no fineness of
its own, so the whole slot is what a coarse hand misses). The elf hears
down to 0 dB. A body whose KIND lacks a channel is refused that sense's
verb by `senseAnswer(sense)` and the row at `reasons/sense/no-<sense>`
(a construct has no taste or smell; a shade only sees and hears) —
asked first in each verb's `execute`; the organ gate below is separate
and unchanged.

### Single-sense verbs: `smell` / `listen` / `feel` / `taste`

Four contact-only verbs sharing a common `SingleSenseControllerBase`.
Each subclass pins two abstract properties: `senseChannel` (the
`SenseChannel` literal — note `listen`'s channel is `'hearing'`,
not `'listen'`, because channel ≠ verb name) and `sceneTopic` (the
dotted Scene topic). Bare form renders the current location filtered
to that channel; targeted form resolves via MQL and reads
`host.getDetail(dotted, senseChannel)`.

| Verb     | Channel   | Topic                              | Validator         |
| -------- | --------- | ---------------------------------- | ----------------- |
| `smell`  | `smell`   | `sense.survey.smell`     | `requiresSmell`   |
| `listen` | `hearing` | `sense.survey.listen`    | `requiresHearing` |
| `feel`   | `touch`   | `sense.survey.feel`      | `requiresTouch`   |
| `taste`  | `taste`   | `sense.survey.taste`     | `requiresTaste`   |

Topics are **verb-named, organized hierarchically under
`sense.survey.*`**. Topic = the kind of event the frame
represents; channel attribution lives separately in body MML. See
the *Perception topic vocabulary* section below for the full
organizing principle.

Verb-level validators in `lib/command/validators/requires*.ts` gate
the giver-side sensorium check via
`PerceptionApi.canPerceive(giver, PerceptionApi.modalityByName(channel))`.
Same pattern as `requiresAnimate`. Polite refusal strings: `"You
can't hear."` / `"You have no sense of smell."` / `"You can't feel
anything."` / `"You have no sense of taste."` Failure routes through
the dispatcher's standard validator-failed prose path.

A non-Detailed target gets a polite "you don't perceive anything
notable" response. Targets outside the viewer's MQL scope aren't
addressable — contact-only is enforced by the existing scope rules,
no extra code.

No aliases (`sniff` / `lick`) in v1 — keep the surface tight.
`--peek` not yet supported on the single-sense verbs.

### Gestalt verb: `sense`

The dominant room-presentation verb post-this-build. Bare form
renders the current location with the augmenter's filter set to the
viewer's full `getModalities()`; targeted form mirrors `look <target>`'s
shape with the gestalt filter. Detail lookup uses `'vision'` (per
the slate's "click = look" rule — the gestalt's detail-drill default
stays single-sense; smell/touch/etc. require the verb-specific
single-sense form).

`SenseController` keeps the room-presentation chrome (exits,
occupant list) that `LookController` had — the vision-bound
affordances stay because `sense` IS the room-presentation verb
now.

**Topic is fixed: `sense.survey.sense`.** Topic =
kind-of-event (the gestalt act). Channel attribution rides body
MML — the viewer-visible body contains `<sense channel="X">`
regions for whichever channels survived the filter intersection.
Filter-by-channel in the cockpit is a body-MML concern, not a
topic concern.

No `requiresVision` / `requiresSense` validator — the gestalt filter
is the viewer's full sensorium; the augmenter naturally produces an
appropriate render for whatever channels the viewer has (vision-only
authoring renders identically for a vision-bearing viewer; a
sightless viewer's gestalt strips the vision regions and presents
the rest).

### Perception topic vocabulary

Topics across the system follow the principle: **topic = the kind
of event/data the frame represents**. Hierarchical, with wildcards
at any level. Per-verb leaves at the bottom; kind-level
intermediates group leaves for wildcard aggregation. Channel
attribution is orthogonal — it lives in body MML, not topics.

The perception family looks like this:

```
sense.
├── sense.       ← verbs (deliberate query)
│   ├── look      LookController
│   ├── sense     SenseController
│   ├── smell     SmellController
│   ├── listen    ListenController
│   ├── feel      FeelController
│   ├── taste     TasteController
│   └── scry      ScryController
├── ambient.     ← channels (passive arrival, no verb)
│   ├── vision
│   ├── hearing
│   ├── smell
│   ├── touch
│   └── taste
├── sense.reading   ← the reading ladder (instrumentation.md)
│   ⚠ It was eleven `Measure*Controller` / `Analyze*Controller` entries,
│   one per subcommand. There are two controllers now and the CHANNEL is
│   a row: `MeasureController` · `AnalyzeController`, resolving
│   `<channel>` against `ReadingCatalogue`. 31 channels ship; a pack adds
│   one with a row and a class and no platform file changes.
│   └── weigh                    WeighController
├── search.      ← search/match results
│   └── find      FindController
└── inventory    Get/Drop/Put/…Controller (the list is `query --ledger`)
```

Each sub-family has its own axis:

- **sense** is verb-leafed. Each verb is a distinguishable kind of
  deliberate query producing a different shape of prose.
- **ambient** is channel-leafed because ambient events have no verb
  to name them — they're "the world fed perceptual content
  unbidden, on this channel." Five channel leaves mirror the
  `SenseChannel` vocabulary.
- **measurement** is verb-leafed (per-instrument). Each instrument
  reads a different physical quantity; the leaves are fine-grained
  so per-instrument styling/filtering works.
- **search** is verb-leafed. `find` searches a scope; where you are rides the where-you-are
  subscription (navigation-server), not a verb.

Wildcards aggregate: `sense.survey.*` matches all
deliberate first-person perception; `sense.ambient.*`
matches all unbidden perceptual input; `sense.reading.*`
matches all instrument output.

Shell-query verbs land outside the perception family — they're
state queries about the player's own setup, not perceptual events:

```
shell.result.
├── alias       AliasController
├── var         Var*Controller
├── settings    Settings*Controller
├── focus       FocusController
└── player      Player*Controller
```

(Plus the pre-existing `shell.result.{author, fs, help, movement}`
leaves.)

**Other agents:** an NPC speaking rides `speech.vocal` exactly
like a player speaking — different *generators*, same kind of
event. The agent's identity rides payload/actor fields, not the
topic. Same principle for NPC emotes (`act.emote`), NPC actions
narrated to witnesses (`act.deed`), and NPC
perception (the NPC's own controller fires perception frames to
the NPC's own Sensor at the same perception topics).

### Auto-on-entry switches to `sense`

`MobileMixin.autoLookOnArrival` was renamed to `autoSenseOnArrival`
and its body now `forceCommand`s `sense` (not `look`). Same focus-reset
behaviour, same forceCommand plumbing, same error-swallow. The
four call sites that forced `look` on arrival all delegate through
this single hook:

- `Avatar.enter` (post-welcome auto-render)
- `Mobile.traverse` (after a movement)
- `Mobile.teleport` (after an instant move, when not silent)
- `Goto -l` flag fallback (raw-move path)

Existing rooms render identically because the augmenter's
filter ∩ sensorium = the viewer's full sensorium for a room with
no `<sense>` regions authored — vision-bearing players see the same
vision-only prose they did before. The door is open for multi-sense
authoring without a breaking transition.

Bare `look` becomes opt-in vision-only — players who want JUST the
vision channel still have the verb; the gestalt is the default.

## Authoring discipline

The slate's "events single-channel per frame, state multi-sense"
discipline:

- **Events** — `Scene.send` carries one frame per audience per
  channel. A frame attributes one channel. Cross-channel events
  (a spell that glows AND hums) are two separate sends, one per
  channel. Don't conflate channels at emit time.
- **State** — the room's long description and every Detail's per-sense
  slot map are multi-channel together. One `<sense channel="X">`
  region per channel per location; one slot per channel per Detail.
  Authors describe the thing across senses in one place; the
  augmenter filters per-viewer per-verb at render time. No
  "Smell: nothing. Sound: nothing." rule — empty channels just don't
  appear.

This split means content authors don't write the same thing five
times; the substrate's filter does the per-viewer per-verb work.

**Events leave persistent affordances.** The two halves meet at the
thing an event leaves behind. Lighting a candle is ONE event — a single
hearing-channel frame for the match. The *lit candle* is then state with
multi-sense affordances (vision: the `LightSource`; touch: the `Thermal`
surface band; smell: a source that is simply there), and anyone who walks in afterward
looks / smells / feels and reads those per-sense. The substrate never
fans one event across all senses; the event is one channel, and the
affordance it leaves is queryable per-sense for as long as it persists —
which is how reality works, and why authors never write a thing five
times. (Graduated from the senses slate, 2026-09-19.)

## The physics substrate (2026-06 perception build)

### `Modality` singletons + `PerceptionApi`

The physics half centers on a single `PerceptionApi` and a
`Modality` base class modeled on
[`LocomotionMode`](./locomotion.md):

```ts
// lib/perception/Modality.ts
export class Modality extends SingletonMixin(PropertiedMixin(Idea)) {
  // Persistent: name, family ('field' | 'contact' | 'network'),
  // modality (BodyPlan organ key).
  public signalAt(loc): Signal | null { return null; }
  public peakSignalAt(loc): Signal | null { return this.signalAt(loc); }
  public perceiveFor(viewer, loc, signal): Percept | null { return null; }
}
```

⭐⭐ **`signalAt` is *what is it doing now*; `peakSignalAt` is *how
strong does this place GET*.** The default is the same answer, which is
right for every modality whose field has no day in it. **Vision
overrides it** (the envelope build): a sky-lit scope swings from
`pitch-black` to `bright` and back every game day, so a consumer asking
whether a spot is any good — `GrowingMixin` is the one today — cannot
sample an instant. ⚠ Perception proper always uses `signalAt`: a
player sees what is there now. See
[light.md § Two questions](./light.md).

Seven concrete subclasses under `lib/perception/modalities/`:
`VisionModality`, `SmellModality`, `HearingModality`, `TouchModality`,
`TasteModality`, `VerbalESPModality`, `EmotiveESPModality`. Each
has a row at `platform/content/platform/idea/modalities/<name>.yaml`;
`PerceptionLogic.preloadModalities` walks the seven by name
(`MODALITY_NAMES`) — no boot-manifest entry.

`PerceptionApi` (the single Api):

```ts
class PerceptionApi {
  static modalityByName(name: string): Modality;
  static modalityByOrganKey(key: string): Modality | null;
  static signalAt(loc, modality): Signal | null;
  static perceiveAt(viewer, loc, modality): Percept | null;
  static sensorium(viewer): readonly Modality[];
  static canPerceive(viewer, modality): boolean;
}
```

Modality singletons are addressed by **name** in `modalityByName`
(`'vision'`, `'smell'`, `'sound'`, `'touch'`, `'taste'`,
`'verbal-esp'`, `'emotive-esp'`) and by **organ key** in
`modalityByOrganKey` (`'hearing'` for the sound modality;
`'verbal-esp'` for the verbal-ESP modality). For physical modalities
the two diverge only on sound (name 'sound', organ key 'hearing').

### Propagation walks (field modalities)

⚠⚠ **Updated 2026-10-08 (the routing build): the frontier is SHARED
and the accumulators are not.** This section used to record
*"per-modality walks, not a generic walker"*, and that decision was
right about the half it was defending and wrong about the half it was
conceding.

All four walks — vision, smell, sound, and `AudienceGather`'s outward
push — now run on `lib/place/Traversal.ts`
([location-graph.md § Routing](./location-graph.md)) and keep their own
accumulator. ⭐ What genuinely was not shareable: light caps **all** its
openings as one (`mergeCapped` — *an opening cannot make you brighter
than what is on the other side of it*), sound and smell attenuate **per
child**, smell's dominant identity turns on **walk order**, and the
gather pushes a level **down** and emits pre-order into an array
`Scene` consumes in order. What was identical in all four was the
frontier, the visited set and the depth gate — and four copies of a
frontier is four behaviours nobody chose.

⚠⚠ **The order-dependence is PRESERVED DELIBERATELY.** All four thread
one mutable `visited` through a depth-first recursion, so neighbour
order decides which room is charged at which depth, the dB a listener
hears and the **compass direction printed beside it**. That is
behaviour a player can perceive, so
`scripts/__tests__/golden/perception-characterization.json` pins every
shipped place's lux, peak lux, dB, ppm and gather arrivals — captured
before the migration and matched byte-for-byte after. ⭐ Anyone later
"tidying" neighbour order in a modality breaks that golden, which is
the point. The depth gate also still fires **before** the visited mark,
because a node refused at depth 3 must stay reachable at depth ≤ 2 by
another path; marking it would silently darken rooms.

⭐ Two helpers moved to the hosts that own the data rather than being
copied a fifth time: `ExitableMixin.getObviousNeighbours()` (the five
hazard guards — see [boundary.md](./boundary.md)) and
`AtmosphericMixin.getInlineAtmosphere()` / `atmosphereBlocks()`, which
existed in three identical private copies, two of them annotating the
v1 limitation as *"shared verbatim"* — a comment admitting the
duplication while making another copy of it.

The walks share structural shape (ambient + contents-side emitters +
fixture-side emitters + each way's boundary (`getObviousNeighbours
({ through: 'all' })`, asking the side's boundary `transmissivityInto
(channel, exit)`) + each open way at `EXIT_TAU`, depth-capped via `MAX_HOPS = 2`, cycle-guarded via a
`visited` set, vacuum scope blocks at the recipient):

- **Vision** (relocated from the retired `LightApi.lightAt`):
  lumen-flux accumulator, sources → `Light` value object with lux
  intensity + flux-weighted color temperature + capped 3-entry
  source list. Door + Window answer `transmissivityInto('light', …)`.
- **Smell**: per-word odor units, one band fainter per hop, every source kept.
  Door + Window answer `transmissivityInto('smell', …)`. See
  [§ One smell](#one-smell-source-air-nose).
- **Sound**: linear-amplitude accumulator (`10^(dB/10)` terms)
  converted back to dB at wrap — physically correct merge for
  incoherent sources. Two 60 dB sources sum to ~63 dB (not 120).
  Door + Window answer `transmissivityInto('sound', …)`. Ambient floor seeds
  from the universe-root biome's `_defaultAmbientSoundLevel` (full
  async biome-chain integration deferred).

*Walls are silent.* Sound (and smell) propagate only through a place's
ways — a way's boundary at its own channel fraction, an open way at
`EXIT_TAU`; two scopes separated by a
bare wall with no boundary between them are isolated. Cross-wall leak is
authored as a low-transmissivity boundary, never derived from geometric
adjacency — a known fidelity loss (real walls leak at low levels) whose
full fix needs adjacency from the spatial subsystem; revisit if content
cases pile up. (Graduated from the senses slate, 2026-09-19.)

### One smell: source, air, nose

A smell is one event at different distances. A glass under your nose and a room
are the same read.

**The quantity is the odor unit (OU):** a source's strength as a multiple of its
word's detection threshold, the real EN 13725 unit. 1 OU is just detectable by an
ordinary nose. A nose words it on the log ladder `1 · 30 · 300 · 2000 · 8000` and
the gas analyzer prints it, so the quantity survives the epoch and only the reader
changes.

**Aromas are documents** of kind `aroma` (`lib/perception/Aroma`). ⭐ A Document
and not an Idea: an aroma is authored metadata. Nothing writes one after it loads,
nothing acts on one, and nothing should find one with MQL. ⭐⭐ **An aroma is named
by its PATH**, a document's only identity (owner, 2026-11-08): a pack ships
`content/aromas/<word>.yaml` and the installer stores it under the pack's root, so
base-library's `smoke` is `/base-library/aromas/works/smoke` and every reference names
that — `smells: [{ aroma: /base-library/aromas/works/smoke, strength: 300 }]`, a dirt's
`odor: { aroma, ouPerLoad }`, an impart's `type:`, another pack's aroma `parent:`. Two
packs may each ship a `smoke` and neither is the other. Its **word** is the
path's last segment, a slug read with its hyphens as spaces.

⭐ **Grouping folders** (row-folders, 2026-12): the 45 roots sit in `food/`, `living/` and `works/`, folders
with **no aroma document of their own**. `AromaCatalogue.ensure` climbs past such a folder (the miss is
remembered), so a grouped root is still a root and what a nose reads is unchanged; `lint:aromas` refuses a
folder that is neither a parent (its document beside it) nor a pure group, so a typo cannot quietly make a root.

⭐ **The folder is the tree** (documents path identity, 2026-11). A child lives in
its parent's directory — `aromas/works/smoke/peat-smoke.yaml` is
`/base-library/aromas/works/smoke/peat-smoke`, and its parent is the aroma one segment
up (`Aroma.folderParentOf`); an aroma directly under `aromas/` is a root. An aroma
takes what it leaves unstated (threshold, discipline, liking) from its parent, so
a child that inherits everything is the empty mapping `{}`. An explicit `parent:`
is only for a parent in **another** pack (`data.parent ?? folderParentOf(path)`),
so a pack adds a child to base-library's tree with no kernel edit. `lint:aromas`
holds the folder rule: a directory under `aromas/` must itself be an aroma, a
`parent:` naming an aroma in the same pack is refused (move the file — the folder
says it), and a `parent:` beside a parent folder is refused (one aroma, one
parent). An aroma loads when something naming it loads: the naming row's
setter awaits `PerceptionApi.aromas().ensure`, which reads the document at that path and fails
loudly if there is none, and a cold read starts the load that `smell`, `taste` and
`analyze` wait out. `lint:aromas` catches the same at CI.

**The source** is `SmellModality.emissionOf(thing)`, derived over the mixins a thing
already composes. There is no stored emission and no smell mixin on things.

| leg | from | strength |
|---|---|---|
| its substance | `OdorMixin.smells` on the material (`CombustionMixin.burning` when it burns) | OU of one kilogram at 293 K |
| what a vessel holds | the makeup's or material's smells; dissolved aromas | `amount ÷ threshold`, one band under the glass in a room |
| rot | `rotNote()`, by band | 30 · 300 · 3000 |
| dirt | `soilOdor()`, per kind | `load × ouPerLoad` |
| a corpse | `decayNote()`, by stage | blood 30 · decay 3000 · decay 30 |
| a living animal | `Physiology.smells` (the species') | OU of one kilogram |
| a fire | `burningNotes()`: the fuel's `burning`, lit only | `× sqrt(bed kg)` |
| the ground | the floor's material | at 100 kg |
| ⭐ the air (D18) | each air content of an `Atmospheric` scope with its own volume: the gas row's `smells` | at `kg` = fraction × volume (m³) × the row's density |

⭐ **The air is a source** (matter-model-overlaps D18). `SmellModality.ownSmell(loc)`
folds what the air of `loc` carries — naphtha off a dish after the dish is gone,
smoke from a fire, a flueless kiln's salt fume — as sources at `loc`, so it hops on
to the next room like anything else. Only a scope with its OWN volume counts (one
with none passes its air outward, and counting it there too would count the next
room twice). Two guards keep the fold honest: it reads by `peek`, never loading a
row (`Atmospheric.set_atmosphereContents` is the restore door that loads the rows
the air cites, and `BiomeApi.vent` loads a vapor's row with the act), and
`reconcileAtmosphereContents` returns at once while a walk holds the world still,
so the fold writes nothing — the air decays at the next deliberate read. The air is
never a thing a smell is pinned on (`Olfactory.sourceOf`), any more than the ground.

Four rules apply throughout. **Amount** is compressive (`sqrt(kg)`: 10 g and 100 kg
are two bands apart). **Heat** doubles per 10 K, for anything with a temperature. A
**closed** container holds in what is inside it, including what you carry. **Distance**
is one band per hop (`hopTau`, 1/30), times a boundary's own transmissivity.

⛔ Plain matter holds no smell data at all: iron, glass and clean water name a plain
`Material`. ⛔ **Fouled and tainted water and a pipe's lead author no smell and no
taste**: finding the source by comparing outcomes is the point of the water design
([watershed.md](./watershed.md)).

**The nose** is `OlfactoryMixin.nose(signal)`, on `Creature`, and every read goes
through it: `smell`, `analyze aroma`, the back of the mouth, a still. It applies the
species' acuity, a born sensitivity per word (seeded on identity, stored nowhere), and
adaptation; drops anything under 1 OU, for everyone; and only then does competence
apply. **Competence never changes whether or how strongly you smell something.** It
decides how far down the tree you name it (the better of the maker's discipline and
the row's) and how many smells you can pull apart. ⭐ A word with no discipline behind
it at all is common knowledge, or no one could ever learn it.

**The nose tells you what, not where.** Beyond the room you get the word and the
strength. In the room a smell is pinned on a thing only when every source of it is
here, there is exactly one, and you can see it. `smell <thing>` always knows.

**Adaptation** is on the game clock. `onMoved` stamps arrival and a read reconciles, so
staying counts whether or not anyone types `smell`, and nothing walks the air on
arrival. A word rises or falls one band per 600 game-seconds, to two bands. Your own
smell, clothes included, starts fully adapted; what you carry does not. ⚠ The one
approximation: the nose tracks stays, not every room's air, so a stay in which a word
was never read counts as time away. It is runtime state: a restart or a sign-out brings
a fresh nose, and a linkdead body holds still.

### Touch (contact modality)

Touch is contact-only — no propagation walk. `TouchModality` exposes
two surfaces:

- `signalAt(loc)` (sync substrate contract) reads only the scope's
  inline `_temperature` field.
- `touchAt(loc, detailKey?)` (async) walks the full biome chain via
  `BiomeApi.resolveTemperatureFor`. `FeelController`'s bare-form
  and detail-via branches consume this.

`Touch` carries a K temperature plus a coarse band (`cold` / `cool`
/ `comfortable` / `warm` / `hot` / `scalding`) calibrated against
the universe-baseline 295 K. Bare `feel` prepends "The air feels
<band>."; detail-via `feel <target>` prepends "It feels <band>."
above the per-Detail `touch` slot prose.

The thermal build connected the contact senses to the heat-exchange
layer: `feel <object>` on a Thermal object now reports the object's
own **surface** temperature band (a sealed insulated vessel reads
~ambient though its contents scald — the surface-vs-contents sensory
gate), and the previously-deferred burn hook went live —
`Touch.contactBurn` afflicts a burn trauma on scalding-band (≥ 345 K)
contact via `feel` and a bare-handed `get`. See
[thermal.md](./thermal.md).

### Per-frame modality attribution

`MessageFrame.meta` gains `modality?: string`. Producers stamp it
via `Scene.modality(name)` at compose time:

- `VocalMixin.say` → `'hearing'`
- `AetherMixin.tell` → `'verbal-esp'`
- Multi-modality events (door slam = sight + sound) stay authored
  as separate `Scene.send` calls per modality, one frame per
  modality.

System / log / narrative frames omit the call and deliver
unconditionally.

`SensorMixin.filterMessage` consults the recipient's
`PerceptionApi.sensorium` (organ-key indexed) and drops frames
whose modality isn't in it. **Actor self-frames** (`audience:actor`
tag, auto-attached by `Scene.toSelf`) ALWAYS deliver — you always
perceive your own acts diegetically.

The augmenter's existing per-region `<sense channel="X">` strip is
**orthogonal** to this check. Both live: `filterMessage` decides
whether the frame arrives at all; the augmenter decides which
regions of the frame's body MML the viewer sees within an arrived
frame.

### Organ-gates-modality widened with augments

`PerceptionApi.sensorium(viewer)` walks (a) the viewer's BodyPlan
`sensoryPorts.modality` strings via `modalityByOrganKey`, AND (b)
`MixinApi.getActiveMixins(viewer)` collecting each active mixin's
`_grantsModalities`. Returns the deduped union.

Augment conferral flows in transparently — the augment doesn't
enumerate modalities itself; `MixinApi.getActiveMixins` includes
augment-conferred mixins automatically, and those mixins' grants
flow through. v1 case: every Avatar bootstraps a
`AetherImplant` that confers `AetherMixin`; AetherMixin's
`_grantsModalities = ['verbal-esp', 'emotive-esp']` then surfaces
in the sensorium. See [augmentation.md](./augmentation.md) for the
full substrate.

`SpeciesApi.deriveSensorium` retired; callers route through
`PerceptionApi.sensorium`.

### Hybrid ESP framing

ESP modalities are tagged `family: 'field'` honestly — the
underlying physics IS a field (the aether). v1 ships only the
network-routing layer (`AetherMixin.tell`, renamed from the
verb-level `tell` to `dm`); the field-half (eavesdropping in range,
encryption stripping for non-addressee dms, the local aether-field
walk via a future `AetherConduit`) is reserved for a future
ESP-physics build. `VerbalESPModality.signalAt` /
`EmotiveESPModality.signalAt` return `null` in v1 — the documented
reserved seam.

ESP organs are NOT declared on any v1 species' BodyPlan. ESP
arrives via the baseline comm implant (augment-conferred
AetherMixin). The fantasy/alien-species path stays reserved — a
future telepath species (magical empath, alien biological aether
receiver) can either declare an ESP modality on its BodyPlan via
the existing `sensoryPorts` mechanism, OR carry a slotted
biological-empathy organ that confers AetherMixin the same way the
implant does.

### Bare-verb upgrades

The four contact-family verbs upgrade their bare forms:

- Bare `smell` reads `SmellModality.smellAt`, applies the viewer's
  `smell` profile's `acuity` threshold (keen:1 / normal:10
  / dull:100 ppm; no `smell` channel refuses the verb), renders prose with source
  attribution.
- Bare `listen` reads `HearingModality.soundAt`, gates on the
  listener's own hearing threshold (`hearingThresholdDb()` — its kind's,
  10 dB for a human), renders prose with source attribution.
- Bare `feel` prepends an ambient-temperature band line; targeted
  `feel <target>` with detailPath prepends per-detail temperature.
- Bare `taste` unchanged (contact-only authoring this build).

The targeted form of each verb keeps its per-Detail slot read
inherited from `SingleSenseControllerBase`.

### Masking

A viewer's effective threshold on a modality is
`max(viewer_threshold, ambient_signal_strength_on_modality)`. For
sound: ambient comes from the biome's `_defaultAmbientSoundLevel`
resolved at the viewer's scope. For smell: ambient comes from the
room's own smell signal (non-target sources). Per-frequency-band
masking and per-odor-class masking are out of scope.

⚠ **Not in the code as of 2026-09-19.** No masking gate exists:
`ListenController` gates on `Sound.DEFAULT_HEARING_THRESHOLD_DB` alone and
`SmellController` on the acuity threshold alone (`grep -rn mask` over
`lib/perception` + `platform/idea/modalities` finds nothing). This section
is the intended rule; the deep acoustic spec in the senses slate carries
the masking design as UNBUILT.

### File layout (physics half)

```
lib/perception/
├── Modality.ts                    Substrate base
├── modalities/
│   ├── VisionModality.ts          Walk + static helpers (lightAt, bandAt, perceivedBand, canSee, shadowsAt)
│   ├── SmellModality.ts           Walk + smellAt static
│   ├── HearingModality.ts           Walk + soundAt static (dB arithmetic)
│   ├── TouchModality.ts           signalAt (sync inline) + touchAt (async biome chain)
│   ├── TasteModality.ts           (taste is contact authoring only)
│   ├── VerbalESPModality.ts       (signalAt null v1)
│   └── EmotiveESPModality.ts      (signalAt null v1)
├── Light.ts                       Value object + bandFor + LIGHT_BANDS + applyBandShift + compareBand + ShadowQuality
├── Aroma.ts                       Aroma: one word, read from its `aroma` document
├── Smell.ts                       Smell (the signal, per word in OU) + Scent (what a nose made of it)
├── Flavor.ts                      Flavor (what is in a mouthful) + Savor (what a mouth made of it) + Liking
├── Olfactory.ts                   Mixin: the nose of a body
├── Sound.ts                       Value object (dB + character + sources)
├── Touch.ts                       Value object (K + TouchBand) + bandFor
├── LightSource.ts                 Mixin + LightSourceObserver hook contract
├── SoundSource.ts                 Mixin + SoundSourceObserver hook contract
└── (Perception.ts, AmbientLit.ts, Scryable.ts — substrate unchanged)

api/perception.ts                  PerceptionApi (single dispatch surface)
lib/boundary/Conduit.ts            BOUNDARY_CHANNELS vocabulary (the per-channel
                                   Conduit interfaces retired, boundary build 2026-11)
seeds/lib/perception/modalities/   Seven seed YAMLs
```

⚠ The layout above predates the `platform/<branch>/` rule: the seven
concrete modalities are instanceable and now live at
`platform/idea/modalities/<Name>Modality.ts`, their rows at
`packages/content/platform/content/platform/idea/modalities/<name>.yaml`;
only `__tests__/test-helpers.ts` remains under `lib/perception/modalities/`.

## What's NOT in this build (Wave 2+)

- **`PerceptionChannel` substrate abstraction.** No general
  five-part Channel object yet (emission / propagation+medium /
  attenuation+masking / sensitivity / rendering). The five physical
  senses route through specific code paths.
- **Field / contact / network family physics.** No propagation
  walks, no attenuation/masking, no field/contact/network family
  modelling. Smell is contact-only (no cross-room diffusion, no
  gradient, no falloff). Same for the other senses.
- **ESP-as-channel registration.** ESP channels (verbal, emotive)
  don't appear in `<sense>` MML wrappers in state authoring —
  `<sense>` is for physical senses only. The slate's "messaging =
  sensing" unification is deferred. Existing comms (`VocalMixin.say`,
  `AetherMixin.tell`) ship unchanged.
  Concretely: speech (`say` / `whisper` / `shout`) still rides
  `Scene.toPeers` — the room — and stamps an `acousticDb` that no reach
  walk reads; only `Audible.emit` rides `toAudible` / `AudienceGather`.
  A shout does not leave the room. Wiring speech onto the walk is the
  first item on the comms slate's `Left`
  ([comms.md § Acoustic](./comms.md)).
- **Smell trails / temporal persistence.** Slate Wave 3.
- **Light / vision convergence onto the new substrate.** `VisionModality`,
  `canSee`, `visionProfile` ship unchanged. `LookController` doesn't
  gain a `requiresVision` validator. The dark-room test fixture
  uses a sightless-by-construction sensorium; real-world
  darkness-blocks-vision lands when light converges onto the
  substrate.
- **Salience-threshold engine.** Authors decide what's notable by
  what they wrap in `<sense>`. Empty channels just don't appear; no
  engine threshold.
- **Sensorium-relative stealth.** Slate Wave 3.
- **Alien sense channels** (`echolocation`, `electroreception`,
  `pit-sensing`). Slate Wave 3 — proves the abstraction once the
  full `PerceptionChannel` substrate exists. Body plans declaring
  alien sensory ports don't yet unlock anything beyond appearing in
  `getModalities()`.
- ~~**Per-sense Species profiles beyond `olfactoryProfile`.**~~ Shipped by
  the species build (2026-12): five channels in one `senses` map, hearing
  and touch profiles new (above).
- **Vitals organ-condition modulation.** Slate Wave 2.
- **Per-channel instruments tie.** No instruments-emit-as-sense yet.
- **Inspection-card wiring changes.** Card consumes
  `getMarkupLong(viewer)` today; that path still works because the
  augmenter walk is per-viewer (default-absent opts → full sensorium).
- **Active-sense / emit-and-perceive-the-return pattern.** Slate Wave 3.
- **Single-sense verb aliases** (`sniff` / `lick`) and `--peek`.
  Land per content demand.
- **No client changes.** The `<sense>` MML tag and `<detail sense=>`
  attribute ride the existing client renderer transparently; the
  server-side augmenter strip means the wire body the client
  receives is already filtered per-viewer.

## Cross-references

- [docs/slates/engine/senses-slate.md](../slates/engine/senses-slate.md) — the
  seeding slate. Names the wider design space; this build's surface
  is the cross-wave slice.
- [docs/subsystems/light.md](./light.md) — the vision substrate,
  unchanged by this build.
- [docs/subsystems/race.md](./race.md) — BodyPlan / Species. This
  build extends `BodyPlan.getModalities()` + adds the smell profile (now
  the `Senses` capability's `smell` channel — race.md § *The species
  decomposition*).
- [docs/subsystems/messaging.md](./messaging.md) — `MarkupAugmenter`
  pipeline + `Scene` builder.
- [docs/subsystems/message-rendering.md](./message-rendering.md) —
  MML vocabulary + the substrate that consumes augmenter output.
- [docs/subsystems/persistence.md](./persistence.md) — `Detail`'s
  instruction-field applier + the sense profiles' scalar-default
  round-trip.
- [docs/subsystems/command-spec.md](./command-spec.md) — author
  guide for the verb framework the new verbs follow.

## History

Initial substrate ship (2026-06, MR !37). The design landed in
three MR-iteration rounds before the final shape; key shifts:

- **`SenseChannel` vocabulary home.** First proposed on
  `lib/species/BodyPlan.ts` (alongside `SensoryPort.modality`).
  MR feedback relocated it to `lib/description/Perceiver.ts` —
  the actor-side perception surface is the canonical home for the
  channel vocabulary; BodyPlan references the type but Perceiver
  declares it.
- **`Mml.augment` static (was bare `augmentMarkup` function).**
  Round 1 followed the existing pattern (bare function export
  from `api/mml.ts`); MR feedback folded it into the `Mml` class
  as a static method to thread through the API class handle.
- **`PerceptionApi.sensorium` (was a bare function on BodyPlan, then
  briefly `SpeciesApi.deriveSensorium`).** Same principle as augment —
  moved off the lib module onto an API class; the access/perception
  build settled it on `PerceptionApi`.
- **Topic vocabulary evolution.** Three rounds:
  - Round 1: per-verb topics (`sense.{look, smell,
    listen, feel, taste, sense}`).
  - Round 2: channel-named topics (`.vision`, `.hearing`, etc.),
    with `SenseController` deriving topic from filtered body
    content via the now-deleted `Mml.collectSenseChannels`.
    Reverted: collapsed too much (80% of frames at 6 topics) and
    conflated kind-of-frame with sensory-channel axes.
  - Round 3 (final): hierarchical verb-leafed topics under
    `sense.{sense, ambient, measurement, search}`
    parents. Channel attribution stays orthogonal — lives in
    body MML. Shell-query verbs (alias, var, settings, focus,
    player) moved to `shell.result.*` family. 22 controllers
    updated; ambient subtree uses channel-named leaves because
    ambient has no verb to name them.

- **2026-11-07 (vocabularies-to-rows):** smell became one model. `SmellSourceMixin`,
  `ppm` on smell and the flat threshold retired. See [§ One smell](#one-smell-source-air-nose).
- **2026-11-09 (documents path identity):** the aroma library moved into folders;
  the folder is the tree and `parent:` survives only for a parent in another pack
  (`lint:aromas` folder rule). See git log for the `reqs/documents-path-identity` branch.

- **2026-11-20 — matter-model overlaps (MR !644).** Smell reads the air: a
  room's atmosphere contents are sources in `ownSmell` (the fold writes
  nothing while the world is held still; a restored room's air rows load
  through `set_atmosphereContents`). New aromas `damp` and `salt-fume`.

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Don't add a per-sense Api — modalities are singletons
> **ap** · reach `local:senses` · guard `judgment` · caught `review` · live
> **Rule:** Don't add a per-sense Api — a modality is a Modality singleton subclass behind PerceptionApi.

*(The sensory case of [An Api per implementer of a
protocol](../antipatterns.md#an-api-per-implementer-of-a-protocol).)*

Adding `SmellApi`, `SoundApi`, or any per-modality static class is
the wrong shape. Modalities are templated `Idea` singletons
extending the `Modality` base class — the
[`LocomotionMode`](./locomotion.md) pattern. A new
modality is a new subclass + seed YAML, not a new Api class.

```ts
// WRONG
class SmellApi {
  static signalAt(loc) { ... }
}

// RIGHT
class SmellModality extends Modality {
  signalAt(loc) { ... }
}
// signalAt is one modality's own contract — callers reach it directly
// on the singleton:
smellModality.signalAt(loc);
```

The single `PerceptionApi` is the modality-agnostic dispatch
surface (`perceiveAt`, `sensorium`, `canPerceive`, `perceives`). The
per-modality *walk* (`signalAt`) is the modality's own method, called on
its singleton — the thin `PerceptionApi.signalAt` forwarder was removed
in the 2026-07 antipattern sweep. Per-modality state and walks live on
the modality singleton; per-modality value types live in
`lib/perception/`. See
[senses.md § Modality singletons + PerceptionApi](./senses.md).
