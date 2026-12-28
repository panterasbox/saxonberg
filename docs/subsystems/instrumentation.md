# Instrumentation — the reading ladder

**What a character can find out about the world, and what it costs
them.** One flat verb pair, one row per fact, and a ladder of routes
underneath: the trained eye, the carried instrument, the bench.

> ⭐⭐⭐ **Competence resolves DETAIL. It never resolves ACCESS.**
>
> Every channel is open to everybody. What training and an instrument
> buy is how **narrow** the answer is. Nothing here is ever refused for
> being untrained — where a reading is out of reach it is a **route**
> you are missing, and the refusal names it.

## The shape

| | |
|---|---|
| `analyze <channel> [subject] [with <tool>]` | the **free** rung — by eye, banded by competence |
| `measure <channel> [subject] [with <tool>]` | the **instrumented** rung — a figure with an honest bracket |
| `readings [channel]` | the ladder itself: every channel, every rung, whether it is open to you, what it settles and what not knowing costs |
| `sample [subject]` | take a real piece, stamped with where it came from |
| `assay [samples] [at <bench>]` | a bench consumes samples over game-time and hands back a paper |

⚠ `trace address` and `trace atmosphere` are **not** readings. They
answer *where did the engine get that value from*, which is a question
about the simulation, so they live on a free `system` verb beside
`affordances` and `errors`.

## ⭐⭐ A channel is a row any pack can ship

The whole registration story for a fact the world can tell you:

```
packages/content/<pack>/content/<root>/idea/reading/<channel>.yaml
  class: /<root>/idea/reading/<Channel>Reading
```

Install the pack, get the channel; remove it, lose it. **No kernel list,
no stanza in a platform view, no boot-sequencer line.** `trade-mining`
brings `strike`, `dip`, `ground`, `grade`; `trade-farming` brings
`texture`, `acidity`, `soil`; `water` brings `power` and `water`.
31 channels ship today across the platform and seven packs.

`ReadingCatalogue` (`platform/idea/catalogue/ReadingCatalogue.ts`) stands every row
up as a live singleton and indexes it by the token a player types. It
selects by **template-path infix** (`/idea/reading/`) across every root
and keeps a row whose class extends `Reading` wherever it lives — never
an allowlist of roots, which is exactly what lets a pack's own channel
qualify.

⭐ **It holds a second dictionary: the meter keepers** (power-utility S17,
2026-12). The same warm reads every row under `/idea/meter/` and indexes its
path by kind (`/system/energy/idea/meter/power` → `power`), and
`meterKeeper(kind)` stands the keeper up **on use** and narrows it with
`MixinApi.isMeterKeeper` — `null` where no installed pack keeps that kind of
meter, which the `power` verb words as *There's no meter here.* It is the
same mechanism for the same reason: a platform verb over rows a pack ships.
`analyze` asks a `Reading`; `power` asks a `MeterKeeper`
([command-spec.md § A platform verb over a pack's keeper](./command-spec.md),
[energy.md](./energy.md)). Folded into this catalogue rather than a second
one, so the template scans did not grow (`lint:template-scans`).

⚠⚠ **It warms lazily as well as at `onCreate`.** The verbs resolve a
channel on *every* dispatch, so the dispatch path must not depend on
boot order. The inert-reference-Idea trap has bitten this repo three
times: a roster nothing stands up reads null forever on a fresh process
and every consumer silently answers *"no such thing"*.

⭐ **There is no `InstrumentApi`.** Callers resolve the catalogue and ask
it — `StuffApi.singleton<ReadingCatalogue>(READING_CATALOGUE_PATH)` then
`warmed(channel)`. `singleton` *is* the get-or-create, so boot-order
independence is a property of the call rather than of a tier. A
two-method Api over a catalogue held no logic and could never grow, and
both tiers were deleted at review.

## The `Reading` class

`lib/instrument/Reading.ts` — an abstract `Idea`, one singleton per
channel, carrying both the row's data and the rungs' behaviour. **A
reading is an act performed by a channel, not a function of a
subsystem**, which is why everything about it lives here rather than on
an Api.

| field | what it says |
|---|---|
| `channel` | the token a player types |
| `kind` · `scope` | what sort of fact, and what it is read ABOUT (`subject` · `here` · `self`) |
| `discipline` | which Discipline bands the eye rung (empty ⇒ the same for everybody) |
| `instrument` · `instrumentNoun` | the capability the `measure` rung wants, and **what to call it in a refusal** |
| `handTool` | a lens that raises the EYE rung's ceiling |
| `bench` | the capability a bench rung wants |
| `eyeCeiling` | how good the free rung can ever get |
| `subjectRequires` | mixins the subject must compose |
| `improves` · `stakes` | ⭐ what knowing it settles, and what not knowing costs — every row authors both, and `readings <channel>` prints them |

Rungs are `@hook`s a channel overrides: `analyze`, `measure`,
`benchRead`. `readsFor(instrument, actor)` is the one for an instrument that
has to be borne some way: in reach is enough for a dial, and a watch reads only
the wrist it is on (`BodyReading`: `pulse`, `calm`, `body` — the wearer's own
figures, read to nobody else; a pulse has an eye rung too, by touch).
`truth()` is the engine's own ungated read; `observe()` is
what a given reader got out of it.

### The honest bracket

⭐⭐ **The roll decides what you can TELL, never what the world IS.** A
reading is seeded, not drawn — the same reader, the same subject, the
same answer — and the bracket widens with the reader's band:

```
untrained ±8%   novice ±5%   competent ±2.5%   proficient ±1.2%   expert ±0.5%
```

The table is `COMPETENCE_HALF_WIDTH` on `lib/advancement/CompetenceBand`
(moved there by the field-population build so the eye can use it too:
the crop read on `look` is banded by the same five rungs, and a farm
hand's seeded read of a patch's moisture is bracketed by this table —
[husbandry.md](husbandry.md) § *A plant's part*). The stand read is a
band on `look`, not a `Reading` channel; an `analyze crop` channel waits
for an instrument to read through.

An instrument raises a **ceiling**; competence is what actually realizes
it. The effective band is `min(bandOf(actor, tool), ceilingOf(instrument))`,
so a novice with a good dial reads better than a novice without one and
worse than an expert with the same dial. ⭐ A tool that names its OWN craft
(`Tooled.getDiscipline` — pyrometric cones are read by a potter's eye) is
read at the better of that craft and the channel's discipline, in the base
and nowhere else, so the ceiling still caps it (review R2-D5).

⭐ **A statute reading** (`lib/instrument/StatuteReading`, review R2-D9) is
a reading against a POLITY's declared measure — `measure capacity` against
the tun, `measure size` against the statute brick. One copy of the three
facts: the standard is the innermost polity that declares it (else the
row's realm default), *off standard* is one 5 % line, and a reading is *of
record* when the reader holds the `gauger` seat of the innermost polity
that seats one. The seat adds standing, never the figure.

⚠ **The tag comes off the OBSERVATION, not the truth.** A drive printed
`153.01 K ± 147.5 K (warm)` — the number was what the reader saw and the
word was what the world knew, and one sentence contradicted itself. A
reader who misreads the dial calls the room what the dial said.

See [uncertainty.md](./uncertainty.md) for which provenances of
randomness are legal; this is the **epistemic** one.

## Samples, benches and the paper

`SampledMixin` (`lib/instrument/Sampled.ts`) stamps three inert fields —
`sampledAt`, `sampledBy`, `sampledOn`. ⭐ **Provenance is a historical
claim, not a live reference**: `sampledAt` is a path *string* and is
never resolved back to an object. Consumers group by the string.

⭐ **Which piece comes off is the thing's** (`Sampleable.samplePiece`,
`lib/instrument/Sampleable.ts`, a protocol — controller-liquidity W7c):
`SampledMixin` composes it (a stack gives a piece, one lump is sampled
whole), `Plant` overrides (a stem out of a standing crop at the part
named), the ground's `StrataMixin` answers with the face. The STAMP stays
the verb's — the answer says which place to stamp with and the `sample`
controller stamps (`stampSampling` is gated to it).

A bench (`AssayBench`, `trade-mining`) is the water mill's shape applied
to a reading: you leave samples on it, it works through them over
game-time, and it **holds nothing of yours** — no engagement, no lease.
Walk out, log off, come back; the papers are on the bench. The batch is
**amortized** (`setup + n×per`, not `n×(setup + per)`), which is the
whole economics of the trip.

⚠⚠ **A completion runs OUTSIDE the dispatch frame.** `WorldClockApi.after`
callbacks are module-level functions in a *fresh root* execution frame,
so a `FromModule` gate on the bench read is unsatisfiable by
construction — and the resulting `SecurityError` is an unhandled
rejection in a timer callback, which **kills the process**. The bench
read is ungated and each sample has its own `try/catch`.

`ReadingRecord` is the paper. ⚠ `inscribe` writes the **`longDescription`
field**, not just an overridden getter: `look` and the inspection card
render the stored field and consult no getter.

## ⚠⚠ Two things that failed closed and silent (one is fixed)

**The article defect** — ✅ fixed in the binder (controller-liquidity D3).
`assay the ore` used to bind the literal token `the`, and the shipped
workaround was `greedy: true` on every object arg. The binder now folds a
leading article into the next token, greedy is refused on object args,
and a name with a space in it is quoted (`assay "iron ore"`).

**A required arg with no default.** `assay` shipped `samples` as
`required: true`, so the bare form could never bind and a player standing
at a bench was told *"That doesn't match any known command shape"* — the
parser, about the word, for a verb the room affords. The controller's own
refusal was unreachable from the moment it was written. ⭐ **The refusal
IS the progression UI**: if something lifts a limit, the verb has to
exist so you can be told.

## Prose is a surface, and it is tested by reading it

⭐⭐ Every finding of the live browser drive was **prose a player reads**,
and that is the class a wire assertion structurally cannot see: it
matches a substring and is blind to the rest of the sentence. A
checkpoint matching `/compass/` passed while the line read
*It wants \\"a surveyor's compass or a miner's dial".*

`lint:authored-prose` (ceiling 0) now refuses an authored YAML scalar
that opens with an escaped quote. The rest is: **read the words**.

## Cross-references

- [measurement.md](./measurement.md) — what the platform may count, and
  the **no-gauge reading rules** this subsystem obeys
- [uncertainty.md](./uncertainty.md) — the four provenances; readings are
  epistemic and seeded
- [advancement.md](./advancement.md) — the Disciplines that band the eye
  rung
- [mining.md](./mining.md) · [soil.md](./soil.md) ·
  [watershed.md](./watershed.md) — packs that ship channels
- [command-routing.md](./command-routing.md) — the binder, and the
  `required` rule a missing default turns on

## The aroma channel (vocabularies-to-rows, 2026-11)

`analyze aroma [thing]` is the nose read deliberately: everything you can separate, in
words. `measure aroma [thing] with <gas analyzer>` reads the same quantity as odor units
with the honest bracket, so a shipped analyzer gained the channel with no row change. The
channel's own discipline is empty because a nose bands per word
([senses.md](./senses.md#one-smell-source-air-nose)).

## Two channels from the maritime build (2026-10)

- **`depth`** (`/system/water/idea/reading/depth`, the water pack's) —
  `measure depth` with a lead line (`instrument: sounding`). Everybody
  gets the depth, bracketed; a `competent` hand also reads the bottom.
  Over a band that authors its own depth it is a FIX. No eye rung.
- **`latitude`** (`/platform/idea/reading/here/latitude`) — `measure latitude`
  on the SAME `sighting` capability the shipped sextant offers `measure
  elevation`: a second reading on one tool is a row. The centre is the
  true latitude and the bracket is by band, so a novice and a practised
  hand get the same answer with a different bracket. Refused under any
  non-`clear` sky in the sky's own word, and with the sun down.
  ⭐ Ashore too (geography D11): under an open sky it reads the latitude
  the place's climate reads (`ZoneApi.climateSiteFor`, which takes a
  positioned Locality's point when the zone states none), mending nothing.
- **`bearing`** (`/platform/idea/reading/subject/bearing`) — `measure bearing <it>`
  with a hand-bearing compass, or `analyze bearing` by eye (±10°). The
  subject is read off the ONE horizon (`PerceptionApi.horizonFor`), afloat
  or ashore: afloat a bearing on a fixed mark mends the reckoning to within
  range × tan(bracket); ashore it is a line you stand on (a second crosses
  it); a sail tells you where she lies. A thing *close by* (in your own
  Locality) is refused `too-close`. The bracket narrows by band — the one
  place a viewer gets more than the rough direction.

## Two channels from the drilling trade (2026-10)

`structure` and `head`, both `trade-drilling`'s, and both are worked
examples of claims this doc already makes.

⭐ **`structure` adds no instrument.** It asks for `surveying` — the same
capability mining's dial and surveyor's compass already afford — so a
trade added a reading and the platform changed nothing. ⚠ Its bracket
overrides the ratio default's CONSTANTS and not its shape: a depth's
error is a fraction (`DEPTH_FRACTION`, `{untrained .5 … expert .04}`),
and it **widens with depth**, which is what makes deep ground different
in kind from shallow rather than merely dearer.

⚠⚠ **And the half-width is quoted off the READING, never the truth.** A
bracket scaled off the truth leaks the truth exactly — quote *± 55 m* at
a half fraction and the reader knows the crest is at 110 m to the metre,
which makes an untrained eye the sharpest instrument in the game. The
reading is solved as `R = T / (1 − u·f)` and the quoted half-width is
`f·R`, which contains the truth for every `u` and is computable from what
the player was told. Real instruments quote accuracy as a percentage of
reading for this reason. **Any channel whose truth a player could invert
out of its own error bar has the same bug.**

⚠ **`head` is not the shipped `pressure`.** `pressure` is atmospheric —
`scope: [here]`, a barometer reading the weather through `BiomeApi`;
`head` is a reservoir's own drive at a wellhead's collar,
`scope: [subject]`. Two quantities about two things, and a channel token
is unique, so wanting to reuse `pressure` would have been the tell that
the design was confused. It goes out in **Pa** through the shipped
`atmosphere` measure channel rather than adding a unit to the kernel's
closed `Unit` vocabulary for one pack's preferred scale.

⭐ `head`'s eye rung answers in three words with **no digit in it** — a
driller can tell flowing from slackened from dead by standing there, and
cannot tell 2.4 atm from 1.9. What the gauge buys is the figure, which is
what lets somebody do the arithmetic a week ahead instead of a day.

## The pump build (2026-10-09)

The `pump` channel (`PumpReading`, eye rung only): the mechanism in words,
the packing in five words and no digit, and — for a pump that pulls —
about how deep it will draw from where it stands, bracketed. It never
names the air. See [pump.md](./pump.md).

## The repair build (2026-10-17)

⭐ **`soundness`** (decomposition D16, `SoundnessReading`): the eye rung
NEEDS its hand tool (`handTool: cutting`) — a blade pressed into the wood
and leather of a thing tells soft from punky, which the eye cannot; with
no blade bound it names the route ([decay.md](./decay.md)). And
`condition` says decay as the condition word's cause.

The `condition` channel (`ConditionReading`, eye rung only,
`subjectRequires: [DurableMixin]`, discipline **`appraisal`** — its first
code reader): competence resolves detail, never access. Every band reads
the condition word and whether it was mended (what `look` already says);
a novice how many times; a competent eye the worst hand in it, in words
(*an unpractised hand*), and the grade; a proficient one part by part; an
expert the menders by name. Never a digit. See
[assembly.md](./assembly.md) and [crafting.md § The lifecycle](./crafting.md).

## The cleanliness build (2026-10-18)

The `cleanliness` channel (`CleanlinessReading`, eye rung only,
`subjectRequires: [SoilableMixin]`, discipline **`domestic-services`** —
ISCED-F 1012, new with it and credited by `wash`/`sweep`/`brush`): anybody
reads the look line and the wet; a novice where, site by site, and what
has SET; a competent hand what lifts each kind — read off the dirt row's
own `answersTo`/`setAnswersTo` (`Soilable.liftedBy`), so the advice is
derivable; a proficient one what was DONE to it (the wash and heat
stamps, as evidence: *boiled and not handled since — fit to dress a
wound*); an expert how long ago. ⛔ Never the microbes — `cleanTier()`
reads contamination, which is silent (spoilage.md), so the reading speaks
only from the process record. See [cleanliness.md](./cleanliness.md).

## Note — the potash build (2026-10-19)

`density` gained an eye rung: its `handTool` is `flotation`, the kept test
egg. On a `lye` liquor both rungs speak in words (four bands, a novice
telling three), never a figure; a ferment still reads its gravity. See
[potash.md](potash.md).

## The `survey` verb retired into three channels (controller-liquidity W17, 2026-11-10)

The owner retired `survey` — *"it isn't worth a verb, and survey doesn't
sound like what it does"*; the word belongs to land surveying (the mining
and soil survey ladders keep it). What it reported moved onto this ladder:

- **`rooms`** (`RoomsReading`, platform; `scope: [here]`, eye rung only,
  **unbanded** — `discipline: ""`, because nothing in it is
  competence-resolved): `analyze rooms` reads the place you stand in — the
  room archetypes met and missed and by what, the shell line (the
  building's condition word and why), and at home the whole holding and
  who owes the upkeep. A mirror, never a score: no digit reaches it
  (its suite holds that). The facts are gathered by `RoomsReading.readRooms` (W21 — off `Place`)
  from the objects that own them; a reader not standing in the place is
  refused by name (`not-here`), and a corridor archetype's way comes from
  the realm's `WayIndex` (`ways.indexPath`, the transport pack's lane
  catalogue) — no index named, no corridor reported.
- **`condition`** gained a building: on a structure read from its landing,
  the condition word carries its cause (*the paint has gone; the weather
  is at what was under it*) — to every band, because a passer-by sees a
  coat going. The facts are `Structure.readOutside()`.
- **`paint`** (`PaintReading`, platform; `scope: [subject]`,
  `subjectRequires: [FacedMixin, DurableMixin]`, an **instrument** rung —
  `gauging`, *a rule or a gauging rod* — unbanded): `measure paint
  <building>` says the area to the weather, what it is (*wall and roof*; a
  ship's *hull* — `Structure.weatherSurface`) and the litres one coat
  takes. The coat itself is `look`'s.

The floor line `survey` carried is `analyze cleanliness floor`'s: on a
floor the untrained line adds how it is kept (*To scrub it would see to
it.*), off `Floor.cleaningMethod()`.
