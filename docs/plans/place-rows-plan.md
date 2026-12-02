# Place rows — implementation plan

The place pass of the template taxonomy: give place rows the parents they are missing (construction
kinds in the commons, a premises row per building whose rooms share a fabric), move daylight's color
from each sky-lit row onto the sky, and arm the `place` branch of `lint:row-repeats`. It executes
[place-rows-requirements](../requirements/place-rows-requirements.md). **Kind:** content. **Leads from:**
content, with one small kernel change (the color of a sky-lit place's ambient light) and one kernel
correction this plan found (an abstract row is projected as a place today).

## ⛔ Product gaps (P16) — returned to the owner, not decided here

| # | what a person perceives | what the requirements say | what is missing |
|---|---|---|---|
| G1 | the daylight-color setting's **key**, as an operator types it in `config` | "one realm setting beside the sky's noon brightness, defaulting to 5800 K" | the key's spelling. The family is `light.sky.<word>` with a unit suffix (`light.sky.noonLux`, `light.solar.noonIrradianceWm2`). This plan writes **`light.sky.colorK`** as a working name everywhere; a different word is a rename in three files (D2). ✅ **Closed 2026-12-01 — the owner: `light.sky.colorK` is fine.** |

Nothing else the plan introduces is perceivable beyond the requirements' surface. Listed under *Risks & opens* for the owner's eye rather than here, because the requirements' words
cover them: the `lint:light-sources` line that refuses a color on a sky-lit row (R4), the transcript's
undercount (R3), and the word *premises* (R9).

✅ **Owner rulings, 2026-12-01:** `light.sky.colorK` confirmed (G1); both new gate lines accepted —
`lint:light-sources` clause (g) (D3) and arm P's name-the-kind count from two rows (D8); the word
*premises* kept despite water-supply's and energy's use (R9). The transcript undercount (R3) is fixed in
the requirements (`9b94eea61`).

## Grounding

Verified 2026-12-01 on `reqs/place-rows` (539f5e881c) by opening each file. Run scripts from
`packages/server` with `NODE_OPTIONS= VSCODE_INSPECTOR_OPTIONS=` cleared (a debugger hook hangs `tsx`).

**The rows.**

- **350** rows have an effective class on the place branch (`branchOf` in
  `packages/server/scripts/check-row-repeats.ts`), across 19 packs (terminus 122, rejection 50,
  hearts-delight 38, world-seed 31, newbie-wilds 20, test-fixtures 14, waponi-woo 13, water 13,
  hinkley-hills 11, …). **9** use `extends:`. ⚠ The requirements say 197 rows and 7 parents; the
  pasted-line figures (975 in 88 clusters) match exactly, so only the row count is off.
- Arm P today: `place pasted lines 975 in 88 cluster(s) (measured, not armed)`. By field: `coords` 245 ·
  `_biomePath` 222 · `ambientColorTemperature` 97 · `enclosure` 85 · `roof` 83 · `ambientIntensity` 66 ·
  `ambientSource` 40 · `ambientOpening` 31 · `_address` 12 · a tail of 94 (`fields` 10, `oreRow` 9,
  `details` 8, `legumeFraction` 6, `floor` 5, `groundSpotY` 5, `harbor` 5, twelve more at 3–4).
- One abstract place row already ships: `packages/content/generic-objects/content/stuff/place/warming-hut.yaml`
  (`abstract: true`, `class: /platform/place/Locale`, pine 0.03 walls and roof), extended by
  `hollow-mere/…/place/shanty`. The room archetypes `/stuff/place/room/{bathroom,bedroom,living}`
  (same pack, class `PersistentRoom`, **not** abstract) state `ambientSource: sky`,
  `ambientOpening: window`, an intensity and a color, and no walls or roof.
- Four rows already extend a room archetype **and** state their own walls and roof
  (`hinkley-hills/house/indoors/{bedroom,living}`, `hearts-delight/farmstead/place/house`,
  `mayfield-row/seznick-house/place/bathroom`). One parent per row: they cannot also extend a premises.

**`extends:` and abstract rows** (`docs/subsystems/templates.md` § Inheritance; `lib/stuff/Template.ts`).

- `abstract: true` is a top-level key, never inherited; `StuffApi.#cloneInner` refuses a kind with
  `Refusal('abstract-row')` (`src/mud/api/stuff.ts` ~562). `lint:instanceable` invariant 11 refuses a
  row with no class and no chain that states one (0 such rows today), 17 refuses content that names a
  kind to mint, 18 requires a kind's leaf name to appear as words in its file's leading comment.
- Merge rules: `details` is `by-key`; `props`, `cast`, `adornments` are `by-entry`; `exits` is `never`;
  everything else replaces. So a parent's `props`/`cast`/`adornments` reach **every** child.
- Arm D counts a `class:` equal to the parent's effective class as dead; `--fix` deletes dead lines.

**⚠⚠ An abstract row is a place today.** Neither enumerator of place rows looks at `abstract`:

- runtime — `LocationGraphRegistry.locationRows()` and `projectRow()`
  (`src/mud/platform/idea/LocationGraphRegistry.ts` ~218–240, ~905–925) take every row whose class
  `kindOf` calls `place` (a `Place` composing `SingletonMixin`). `Locale`, `Hall`, `PersistentHall`,
  `Street`, `Shore` all are. `/stuff/place/warming-hut` is therefore projected as a `location_graph`
  node now.
- static — `scanLocationGraph` (`scripts/check-location-graph.ts` ~322–345) does the same over
  `effectiveRow`, with no `isAbstractRow` call.
- Nothing else enumerates place rows: `lint:template-scans` lists all 25 table scans, and the only one
  that reads places is the graph registry. `BootstrapManager` prefix entries are code-only (no pack
  uses one); `AddressRegistry` filters on the `Locality` class; `Structure` membership reads **live**
  objects by path glob (`lib/structure/Structure.ts` ~373), and an abstract row is never live.

**Gates that read place rows.** All of these already read the effective row (`effectiveDoc` /
`effectiveRow`); none skips an abstract row:

| gate | reads | what an abstract premises row would do |
|---|---|---|
| `lint:location-graph` | every singleton place row | become a node with no ways in (finding) |
| `lint:light-sources` | every `AtmosphericMixin` row; clause (b) wants an `ambientSource: sky` row listed in `SKYLIT_INTERIORS` with its opening in its own `details` | fail (b) |
| `lint:ground` | every `Place` row (`isLocationRow`) | be judged for a floor and ground it does not have |
| `lint:envelope` | rows stating `enclosure`/`roof`/`_temperature` | pass — its clauses are about the values (material exists and conducts) |
| `lint:biome-sky` | atmospheric rows on a non-sky biome lacking `enclosure` + `roof` (count 37) | not counted (states both; cites no biome) |
| `lint:biome` | biome citations | nothing (cites none) |
| `lint:water-plumbed` | **raw** `plumbing:` and own `props` | nothing while no parent states `plumbing` (D5 forbids it) |
| `lint:presentation` | raw authored words | to be confirmed by the W2 probe |
| `lint:pack-extends` | a row's parent's pack is a **direct** dependency | fails for `water` (see below) |

`lint:light-sources --report` already classifies every atmospheric row statically as
`derived:sky` · `declared:sky` · `declared:glow` · `UNDECLARED` · dark (`isSkyExposedRow`,
`ambientSourceOf` in `scripts/check-light-sources.ts`). That is the static form of `isSkyLit()`.

**Pack dependencies.** Every pack that ships place rows depends directly on `generic-objects` except
`water`, `trade-farming` and `platform`. Seven lack `base-library`. `water` ships six rows stating
`enclosure: none` + `roof: none`; `trade-farming` and `platform` ship none that state construction.

**Light.**

- `AmbientLitMixin` (`src/mud/lib/perception/AmbientLit.ts`) composes onto `Place`
  (`src/mud/lib/stuff/Place.ts` ~188) and nothing else. `isSkyLit()` is true for `ambientSource: sky`,
  false for `glow`/`none`, and otherwise asks `BiomeApi.exposureOf(this)?.skyVisible()`.
  `getAmbientColorTemperature()` returns the stored field or `null`. `skyNoonFlux()` reads the
  AppSetting `light.sky.noonLux` through a module-private `noonLux()` with a literal fallback of 80
  (~409–418).
- **One reader** of a place's ambient color: `ownFlux` in
  `src/mud/platform/idea/modalities/VisionModality.ts` ~577. **One override**: the water pack's
  `Band` (`packages/content/water/src/place/Band.ts` ~265–277) answers `isSkyLit(): false` and a
  depth-derived color. Nothing in production calls `setAmbientColorTemperature`.
- The color reaches a person through `Light.mixColorTemperature` (flux-weighted, `null` sources
  excluded; `lib/perception/Light.ts` ~519) and then only `LightReading.colourOf`
  (`platform/idea/reading/LightReading.ts` ~91, ~194): four bands, `< 2400` flame · `< 4000` slightly
  yellow · `< 5500` near white · else cold and blue. It prints **only when the light has a color**.
  The client reads no color temperature.
- Settings: a key is a member of `AppSettingKeys` plus a tier entry (`"B"`) in
  `src/mud/lib/config/AppSettings.ts` (~1742, ~3214) and a seeded row in
  `packages/content/platform/content/settings/light.yaml`.
- **Sky-lit rows and their color today** (from `--report` joined to the effective rows): 223 sky-lit
  place rows. **114** have a color (107 state it, 7 inherit it from an archetype): 83 at 5500 K or
  above, **31 below** — 5400 ×5, 5200 ×2, 5000 ×9, 4800 ×4, 4500 ×2, 4200 ×4, 4000 ×3, 3000 ×1
  (`hearthworks/place/smithy`), 2700 ×1 (`hearthworks/place/cookhouse`). **109 have none** and print no
  color line in `analyze light` today. The one stated color on a row that is not sky-lit is
  `/platform/place/sandbox/CircleFloor` (`glow`, 5000 K), which keeps it.

**Tools.** `rows:dump [--fold-defaults]` and `rows:diff <before> <after> [--allow <file.yaml>]`
(`scripts/resolved-rows.ts`): a new or vanished row is the field `(row)`; an unused allowance fails.
`fixText(text, keys, dropClass)` is exported from `check-row-repeats.ts`. Wire harness:
`Session`, `advanceWorldClock`, `restartWorld`, `isOwnedTestWorld`, `declareFile`
(`packages/wire/src/harness`); `testharness clock`, `clock-advance`, `weather-pin`; `eval --parcel`.
Precedent drive: `packages/wire/tests/agent-rows-content.dirty.wire.test.ts`.

## ⭐⭐ New substrate

No new mixin, Api, class, hook, registry, catalogue or document kind.

| item | ledger row (row-composition-slate § place rows) |
|---|---|
| construction kinds — abstract rows at `/stuff/place/<kind>` | *a parent for rows that share lines* + *a non-instanced parent*: reuse (`extends:`, `abstract: true`) |
| premises rows — abstract rows at `<venue>/place/premises` | same two rows: reuse |
| `INDIVIDUAL_FIELDS` += `coords`, `_address`, `ambientIntensity`; `PASTED_CEILINGS.place` | *which fields are who a row is* + *the pasted-line count*: reuse |
| arm P counts a row that restates a **kind's** value from the second row, and names the kind | **genuinely new** rule inside the shipped gate. Searched `check-row-repeats.ts` (threshold is a flat 3; findings name no parent) and templates.md rule 4 |
| the setting `light.sky.colorK` (G1) and its read | *a realm-wide sky value*: generalize `light.sky.noonLux` |
| `lint:light-sources` clause (g) and its `--fix` | **genuinely new** clause in a shipped gate; the fix reuses `fixText`. Searched the gate's six clauses |
| "an abstract row is never a place" — the skip in the graph registry, the graph gate, and the place gates | *a non-instanced parent ⚠ check how places load*: the check, made |

**Per item, P10–P13:**

- *Kinds and premises rows* — P10: content rows, not metadata. P11: n/a (no primitive). P12: they are
  `extends:` parents, the existing call. P13: they carry only fields `AtmosphericMixin`,
  `AmbientLitMixin`, `Detailed` and `AddressableMixin` already declare.
- *The gate changes* — P10: a list and a number in the gate (the owner's ruling: the linter carries
  its own knowledge). P11/P12: no new call. P13: arm P's header sentence is "the rows want a parent";
  naming the parent is that sentence finished.
- *The setting* — P10: an AppSetting row, the existing home of a realm dial. P11: no caller branches;
  the place answers (D2). P12: no synonym — `getAmbientColorTemperature()` stays the one question.
  P13: the mixin's header is "inherent ambient light a Container exposes"; its color is that.
- *Clause (g)* — P10–P12: n/a. P13: the gate's header is "every room's light has a named source"; a
  color that contradicts the named source belongs there.
- *The abstract skip* — P10–P12: n/a. P13: the registry's own sentence is "a node is a place, and one
  row is one place"; a kind is no place.

P17: no event or broadcast is added.

## ⭐⭐⭐ The surface, by kind

- **Api statics** — none.
- **Mixin methods** — none added. `AmbientLitMixin.getAmbientColorTemperature()` (host: `Place`, every
  place) changes what it answers: the sky's color when `isSkyLit()`, the stored value otherwise. Not
  P1 (no new member), not P12 (same name, same question), not P13 (see above).
- **Protocols / interfaces** — none.
- **Value classes** — none.
- **Documents, kinds and catalogues** — none. (A construction "kind" is a template row, not a
  document kind.)
- **Fields, per host** — no new field. One new AppSetting key.
- **Rows** — `/stuff/place/open-ground`, `brick-and-slate`, `timber-shed`, `stone-steading`,
  `sawdust-packed` (D4; the last is the census's) in `generic-objects`; about ten
  `<venue>/place/premises` rows in their venues' packs (D5).
- **Gate members** (`scripts/`, where exported functions are ordinary) — `kindsStating(idx, field,
  value)` in `check-row-repeats.ts`; clause (g) and `--fix` in `check-light-sources.ts`.
- **Retired** — 107 `ambientColorTemperature` lines; every `enclosure`/`roof`/`ambientSource`/
  `ambientOpening`/`_address`/`class` line a parent now supplies. No member, constant or dial.
- **The command layer** — none. The requirements' command sheet is empty and the plan adds no view,
  option or output line.
- ⚠ **Names** — ⚠ **`premises` collides.** water-supply.md § *The premises citation* and
  `PipeRun.connectPremises()` / `premisesPath()` use *premises* for the **parcel** a utility serves,
  and the energy pack's `GridReading` has `premisesFeeder`. No row, class or field is named
  `premises`, so nothing breaks, but one word now means a titled parcel in two subsystems and a
  building's parent row in this one. The word is the requirements' (their *Collisions* section checks
  it against `Building`/`Structure` only); the plan uses it as given and returns the collision to the
  owner (R9). `open-ground` vs `ground.md`'s floor: a different axis (walls and roof, not what you
  stand on); the kind's header says so. `light.sky.colorK` vs `Colour` on `Light` (glass): that is a
  pane's tint, orthogonal to color temperature (Light.ts ~71); the key says `K`.

## ⭐⭐ A shared mechanism changed — census its consumers

**The mechanism: the color of a place's ambient light** (`getAmbientColorTemperature()`).

| consumer | how it reads | drive / test |
|---|---|---|
| `VisionModality.ownFlux` leg (a) | the only caller | unit: `VisionModality.sky.test.ts` |
| `analyze light` (`LightReading`) in a **window-lit interior** | the mixed color's band | drive 1, 8 |
| `analyze light` on **open ground** | same | drive 4, 8 |
| `analyze light` at **night** (moon and starlight carry the sky's color; flux is small) | same | drive 3, 5 (reads dark; no color asserted) |
| a street's **lamps** mixed with daylight (`PublicLightingMixin`, 2200 K) | `mixColorTemperature`: by day the sky now outweighs the lamp where it used to be excluded as `null` | unit: one mixed-source case |
| an **inherent glow** (`CircleFloor`) | not sky-lit, keeps its stated color | unit |
| a **calibrated interior** with no source (`UNDECLARED_INTERIOR_AMBIENT` rows) | not sky-lit, keeps its stated color | unit |
| the water pack's **`Band`** | overrides both methods; unchanged | `packages/content/water` vitest, unchanged and green |
| persisted places (`PersistentHall`, `PersistentRoom`) | capture reads the **field** through the accessor, not the getter; a stored color survives and is ignored while sky-lit | drive 8 (restart) |
| the client | reads no color temperature | — |

**The second mechanism: which rows are places** (the location graph's enumeration).

| consumer | drive / test |
|---|---|
| `location_graph` rebuild and `DomainHook` re-projection | unit: `LocationGraphRegistry` test — an abstract singleton-class row yields no node; saving one removes a stale node |
| the per-player map, `route` | drive 7 |
| `lint:location-graph` | `check-location-graph.test.ts` — an abstract row is no node; an exit naming one is `dangling-destination` |
| the Explore card (client) | walk |

## ⭐⭐⭐ Convergence and divergence

- **C1 — What already does this?** Parents: `extends:` and `abstract: true`, with the agent kinds as
  the worked example and `/stuff/place/warming-hut` already on the place branch. The sky dial:
  `light.sky.noonLux`, read six lines from where the new read goes. The static sky-lit test:
  `lint:light-sources --report`.
- **C2 — Unifying, or adding a head?** *Replaces a row's typed daylight color*: all 107 lines are
  deleted in W1 and clause (g) holds the count at zero, so there is no second door. *Replaces pasted
  construction*: survivors are counted in the armed ceiling (R1) and may only fall.
- **C3 — Generic names.** None added. The kind names say what they are built of; *premises*
  already carries another meaning (the parcel a utility serves) — R9.
- **C4 — Look-alikes.** A premises row beside a `Structure`/`Building` row for the same building.
  Intended and stated in the requirements: the Structure holds membership and storeys; the premises
  row holds what the rooms state alike. They share no field. ⚠ If a later build wants a Structure to
  supply its rooms' fabric, the premises row is what it replaces — recorded in *Deferred seams*.
- **C5 — Deliberate divergence.** (a) Kinds state walls and roof only, never a window or a biome, so
  single-room buildings keep `ambientSource`/`ambientOpening` lines (requirements: the kind is "a way
  of building"). (b) The sky's color is read in the mixin beside `noonLux()`, not on `CelestialApi`
  beside `skyFactorNow`: one constant needs no Api static, and the day it varies with the sun it moves
  there (*Deferred seams*).
- **C6 — Fault lines.** One, for api-normalization-slate Part 8: the realm's sky dials are read in
  three places (`CelestialLogic` for the curve, `AmbientLit.ts` module functions for noon lux and
  color, `PublicLightingMixin` for dusk). Log it; do not move anything.

## Plan-level decisions

**D1 — A parent row is kept out of the world by `abstract: true`, and the place enumerators learn
the word.** Kinds and premises rows state a class and `abstract: true`. Alternatives rejected: a
class-less parent (invariant 11 refuses it, and the requirements have the premises row state "its own
class" so a new room writes none); path placement (the graph enumerates by class, never by path, on
purpose). The fix is one rule in three places — *an abstract row is never a place*:
`LocationGraphRegistry.locationRows()` skips `row.isAbstract()`; `projectRow()` treats an abstract row
as `other` (it removes any node the row had); `scanLocationGraph` skips `isAbstractRow`. This also
removes the `warming-hut` node that is projected today.

**D2 — The place answers its own ambient color; the sky's is one setting.**
`getAmbientColorTemperature()` returns `Quantity.of(daylightK(), 'K')` when `this.isSkyLit()`, else the
stored value. `daylightK()` is a module-private function in `AmbientLit.ts` beside `noonLux()`, reading
`AppSettingKeys.lightSkyColorK` with a literal fallback of 5800 (the same pre-warm-safe shape). The key
is added to `AppSettingKeys`, the tier table (`"B"`), and `platform/content/settings/light.yaml`
(`"5800"`, with a comment). `VisionModality` is not edited: no caller branches on what the place is.
The stored field, its setter and its persistence are untouched, so `Band`'s override and a `glow`'s
color keep working. ⚠ The accessor pair `ambientColorTemperature` (what the applier and capture use)
must keep returning the stored scalar.

**D3 — A sky-lit row may not state a color, and a gate says so.** `lint:light-sources` gains clause
(g): a row the gate classifies `derived:sky` or `declared:sky` whose **own** data states
`ambientColorTemperature` fails, with the line *"…is lit by the sky, whose color is the realm's
(`light.sky.colorK`); delete the line"*. Ceiling 0, no list. `lint:light-sources --fix` deletes
exactly those lines through `fixText`. This is P3 for D2: without it the engine would ignore an
author's line in silence.

**D4 — Construction kinds: a full statement of walls and roof, abstract, class
`/platform/place/Location`, in `generic-objects` at `/stuff/place/<name>`.** Each states `enclosure`
and `roof` and nothing else (no biome, no window, no prose, no props). A kind exists when three or
more rows in two or more directories state its exact pair, or the requirements name it. From the
census:

| kind | walls · roof | rows that state the pair today |
|---|---|---|
| `open-ground` | `none` · `none` | 20 (steading 6, kestrel-gorge 5, water 6, wharfside, goods-yards, hearts-delight) |
| `brick-and-slate` | brick 0.23 · slate 0.01 | 21 (rubber-works 4, hinkley house 3, sugar house 3, bathhouse 3, eight single rooms) |
| `timber-shed` | pine 0.03 · pine 0.03 | 3 (`warming-hut`, `harbor/yard`, `wharfside/colorman`) — `warming-hut` extends it and stays a kind |
| `stone-steading` | granite 0.45 · `none` | 3 (steading `barn`, `cottage`, `hayloft`) — the roof is as found; the build invents none |
| `sawdust-packed` | sawdust 0.4 · sawdust 0.4 | 3 (hollow-mere `icehouse`, `shed`, `small-house`) |

A row **extends a kind only when the kind's name is true of it and at least one line goes**. So the
terminal's premises (brick 0.35 under slate 0.01) extends `brick-and-slate` and states its thicker
wall; a granite house under slate extends nothing and keeps both lines. The build re-runs the census
(recipe under *Waves · W2*) and writes the final per-row table into this plan before editing rows; a
sixth kind needs the same three-rows-two-directories evidence and a name made of what it is built of.

**D5 — Premises rows: one per building whose rooms state the same walls and roof.** Path
`<venue>/place/premises`, in the venue's pack, `abstract: true`, extending its kind where D4 allows.
It may state **only**: `class` (the majority class of its rooms), `enclosure`, `roof`,
`ambientSource`, `ambientOpening`, `_address`, and a `details` entry for a shared opening. ⛔ Never
`props`, `cast`, `adornments` (they would be staged into every room), `coords`, `ambientIntensity`,
`_biomePath`, `plumbing`, or prose. It states a field only when **every** room under it has that
field; a room whose value differs states its own. A room that lacks the field keeps the premises
from stating it — `rows:diff` shows the leak if the build gets this wrong. Candidates from the census
(rooms sharing a pair / rooms in the directory):

`goods-yards/rubber-works` 4/6 · `goods-yards/sugar-house` 3/3 · `market/bathhouse` 3/3 ·
`terminal` 5/6 (+ the glass-roofed hall, which overrides `roof`) · `waponi-woo/boiling-house` 2/2 ·
`ostrander` 2/3 · `/stuff/place/ship/smack` 2/3 · `testbed/building` 3/3 · `testbed/place`
(`cellar`, `passage`, `shaft-foot`) 3/10 — a premises only if the rows read as one working; else left.
`hinkley-hills/house/indoors` (3) already extend room archetypes and stay as they are. A one-room
building extends its kind directly.

**D6 — The room archetypes** lose their color in W1 and are otherwise untouched: they state no walls
or roof, so they share no kind (the requirements' "where they share one").

**D7 — The water pack depends on `generic-objects`** (`packages/content/water/package.json`, and the
manifest if it lists dependencies) so its six `none`/`none` rows can extend `open-ground`.
`generic-objects` depends on `base-library`, `platform` and `species-and-names`; confirm none of them
reaches `water` before adding it. If a cycle appears, leave the six rows stating both lines and count
them.

**D8 — Arm P learns kinds.** In `pastedClusters`, a `(field, value)` cluster that includes an
abstract row counts from **two** rows (the kind and one row restating it), not three; and every
armed finding whose value an abstract row of that branch states (effective data, through
`kindsStating`) ends *"— extend `<kind>`"*. This is what makes the acceptance criterion hold for the
first author who pastes a kind's walls, not the second. ⚠ It changes the count on every branch:
re-measure `agent` (68) in the same commit and, if it moves, say in the constant's comment that the
rule changed and no row did. That is a re-baseline with its cause named, not a population rise.

**D9 — `coords`, `_address`, `ambientIntensity` join `INDIVIDUAL_FIELDS`**, with a comment block
"which place this is, and how bright this one is". The list is global; confirm `agent` stays 68.

**D10 — The proof is `rows:diff` with an allow file per wave**, kept in the scratchpad, not the tree:
W1 allows exactly the 107 own-stated colors plus the 7 inherited ones (114 `ambientColorTemperature`
removals); W2 allows exactly the new rows (`(row)`) and nothing else.

## ⭐⭐ Host placement

| thing | host | what it claims about the rest of the host set |
|---|---|---|
| the changed `getAmbientColorTemperature()` | `AmbientLitMixin` → every `Place` | every place is asked; 223 of 350 shipped rows are sky-lit and answer with the sky's color, the rest answer as before. No guard re-narrows: `isSkyLit()` is the mixin's own existing question. ⭐ The mirror test (a value identical on every host): the value is not copied onto hosts, it is read from one setting at the moment of asking |
| `light.sky.colorK` | the realm's `app_settings` | one value for the realm, like the four dials beside it |
| `enclosure` + `roof` on a kind | a row of class `Location` | nothing about other rows; a kind is extended by choice |
| a premises row's fields | a row of its rooms' class | only its children; D5's "every room has it" rule is what stops a quiet claim on a room that never said it |
| the abstract skip | the graph registry and the place gates | every abstract row of a place class, today exactly one (`warming-hut`), which was wrongly a node |

No accepted "no" to put before the owner: nothing here is a default most hosts decline.

## Convention conformance

Checked 2026-12-01 against `CLAUDE.md` and the gates' own headers.

- **`props:` / `cast:`** — no parent row carries either (D5).
- **Places, not rooms** — prose and row comments say *place*; `Location` identifiers are untouched
  (place-taxonomy-slate's rename).
- **`<root>/<branch>/`** — kinds at `/stuff/place/…` (the commons), premises under its venue's own
  `place/`. No new root. A premises leaf beside a `place/ground/` folder satisfies the folder/leaf
  invariant.
- **Module scope** — `daylightK()` is a function declaration; nothing executes at module scope.
- **Import boundary / module categories** — no new file in `src/mud/`; no exported helper
  (`daylightK` is not exported, as `noonLux` is not).
- **Verbs on objects** — the place answers its own color.
- **A row states only what is its own** — the build's subject.
- **P3 refuse/skip/throw** — a color on a sky-lit row is refused by clause (g); an exit naming a
  premises row is `dangling-destination` (error) statically and the existing dangling-exit diagnostic
  at runtime; cloning a parent refuses `abstract-row`; a setting that will not parse falls back to
  5800 exactly as `noonLux` falls back to 80 (the shipped pre-warm rule, kept).
- **P4 no duck typing** — none added. (`openingTransmissivity`'s existing probe is not touched.)
- **P5 the mixin decides** — D2; no controller or modality edit.
- **P6 persistence per content** — no persistence choice changes; each room keeps its own class.
- **P7 load on use** — a parent loads when a child's chain is read; no boot entry, no table scan
  (`lint:template-scans` stays 25, `lint:boot-entries` unchanged).
- **P18** — the deleted colors are not class defaults; they are row-typed values the requirements move
  to the sky. Two of them are warm on purpose (R2).
- **Gates this build must pass:** `lint:row-repeats` · `lint:instanceable` (11, 12, 17, 18) ·
  `lint:pack-extends` · `lint:light-sources` · `lint:envelope` · `lint:biome-sky` (37 must not move) ·
  `lint:biome` · `lint:ground` · `lint:location-graph` · `lint:untitled-paths` · `lint:presentation` ·
  `lint:water-plumbed` · `lint:template-scans` · `lint:boot-entries` · `lint:module-scope` ·
  `lint:imports` · `lint:drive-scripts` · `lint:wire-content` · `lint:test-bootstrap`, and the whole
  `lint:family` at each wave's end.

## Waves

### W1 — the sky owns daylight's color; the place branch's individual fields ✅ `330c0217a`

> **Done 2026-12-01.** As planned: 107 lines cut by `lint:light-sources --fix`, `rows:diff` exactly the
> 114 effective `ambientColorTemperature` removals; place arm P 975 → 652 (D9) → 555 (the colors);
> `agent` 68 unmoved; 223 sky-lit places. ⚠ The plan's *clause (g)* is **clause (i)** — (g) (`lit:`) and
> (h) (fuel path) were already taken. The fix flagged no comments; one comment was wrong by meaning
> (`hearthworks/place/cookhouse` called its window light "fire-glow, warm and low") and was rewritten.
> ⚠ `.build-phase` = `build` refuses `lint:family` (the hook allows it only in `suite`): each wave runs
> the plan's named gates one by one instead; the family runs at code-complete.


*Implements D2, D3, D6, D9, D10.*

1. Baseline: `pnpm -C packages/server -s rows:dump --fold-defaults > $SCRATCH/before-w1.json`, and save
   `lint:light-sources --report`.
2. `scripts/check-row-repeats.ts`: add the three fields to `INDIVIDUAL_FIELDS` (D9). Expect place
   975 → 652; `agent` 68.
3. `AppSettings.ts` (key + doc comment + tier), `settings/light.yaml` (row + comment),
   `AmbientLit.ts` (`daylightK()`, the getter, the header's persistence paragraph and the interface
   doc).
4. Unit tests — `lib/perception/__tests__/AmbientLit.test.ts`: declared `sky` answers the setting
   whatever is stored; `glow` and an unsourced interior answer the stored value; the fallback is 5800.
   `modalities/__tests__/VisionModality.sky.test.ts`: a sky-lit place's light has color 5800 at noon;
   a street lamp mixed with daylight; a place stating a color while sky-lit is ignored.
5. `scripts/check-light-sources.ts`: clause (g), `--fix`, the header's clause list; a case in a
   script test beside `check-row-repeats.test.ts`.
6. `lint:light-sources --fix`, then read the flagged comment lines (a comment above a cut key now
   describes the next key — the agent-rows finding) and fix them by hand. Expect 107 lines in 107
   files, including the three room archetypes.
7. `rows:dump --fold-defaults > $SCRATCH/after-w1.json`; `rows:diff` with the allow file: exactly 114
   `ambientColorTemperature` removals, nothing else.
8. `pnpm test:near`; vitest in every touched pack (at least `generic-objects`, `terminus`,
   `hearts-delight`, `rejection`, `waponi-woo`, `hinkley-hills`, `hollow-mere`, `eternal-university`,
   `trade-forestry`, `trade-cooking`, `trade-distilling`, `water`); `lint:family`.

**Touches:** the three kernel files, two script files and their tests, ~107 content rows.
**Acceptance:** diff as stated; `lint:light-sources` green with (g) at 0; place arm P reads about 555.
**Commit:** `feat(light): daylight's color is the sky's — one setting, no row states it`.

### W2 — an abstract row is never a place; kinds; premises; every place re-parented ✅

> **Done 2026-12-01.** W2.1 `ba4529d8f` (no graph ceiling moved; the warming hut stopped being a node).
> The probe found the two gates the plan predicted judging a kind as a place — `lint:light-sources`
> (clauses a–d skip an abstract row; clause (i) still reads kinds, since a kind's color would reach
> every child) and `lint:ground` (skips it; 346 → 345, the hut). `lint:presentation`, `lint:envelope`,
> `lint:location-graph` needed nothing. `rows:diff` against W1's *after*: **exactly the 13 new rows**,
> every existing row resolving as before. Place arm P **555 → 433** (R1 estimated ~430).
> ⚠ Four terminus integration tests hand-load YAML and dropped `extends:`/`abstract:`; they pass both
> now and load the commons' kinds (`destination-naming` drops an `extends:` whose parent it did not
> load, as it always effectively did for agent kinds).
>
> **Decided in the wave** (D4's evidence rule, lens 2):
> - **Two kinds the plan did not list**, each meeting D4's 3-rows-2-directories rule:
>   `granite-and-slate` (granite 0.4 · slate 0.01 — Waponi's store and boiling house) and
>   `thick-brick-and-slate` (brick 0.35 · slate 0.02 — the pump house and the testbed building).
> - **No premises for ships** (smack, *Ostrander*): a ship is a Structure, not a building, and the
>   requirements' premises is a building's; the word would mislead an author on a ship, and their
>   two-row clusters are not counted. Recorded for the slate.
> - **The testbed's granite rooms** (cellar, passage, shaft-foot) are not one working: left stated.
> - Construction comments that carried a reason moved above `extends:`; the bare "what it is made of"
>   comments were deleted.
>
> | parent | rows that extend it |
> |---|---|
> | `open-ground` | water's 6 (D7: `water` now depends on `generic-objects`), Kestrel Gorge 5, the steading's 6 open places, rubber-works terrace, colorman yard, Wharfside intake mouth |
> | `brick-and-slate` | gazette office, Hallett's booth, the dairy byre, Hinkley bathroom, cobbler's shop, colorman's shop, Wharfside cottage room, lavoir laundry; premises of the sugar house, rubber works, bathhouse, terminal |
> | `timber-shed` | warming hut (still a kind), harbor yard shed, colorman shed |
> | `stone-steading` | steading barn, cottage, hayloft |
> | `sawdust-packed` | Hollow Mere icehouse, shed, small house |
> | `granite-and-slate` | Waponi store; boiling-house premises |
> | `thick-brick-and-slate` | Wharfside pump house; testbed building premises |
> | sugar-house premises (PersistentHall · sky · window) | boiling floor (louvre), curing house, store (Hall) |
> | rubber-works premises (Hall · sky · window) | wing store, works floor (windows), loft (dormer), tower |
> | bathhouse premises (Hall · sky · windows) | baths (PersistentHall), gym, vestibule |
> | terminal premises (Hall · brick 0.35) | arrival gate, gates A–C, office, hall (glass roof) |
> | boiling-house premises (PersistentHall) | curing house, train floor |
> | testbed building premises (Hall) | bank, hall, shop |


*Implements D1, D4, D5, D7, D10.*

1. **The rule first** (kernel, its own commit): `LocationGraphRegistry.locationRows()` and
   `projectRow()`; `scanLocationGraph`; tests for both (see the census table). Lower any
   `check-location-graph` ceiling that falls because `warming-hut` stops being a node, in the same
   commit. Commit: `fix(location-graph): an abstract row is never a place`.
2. **Probe**: author `brick-and-slate` and the sugar house's premises, re-parent its three rooms, run
   `lint:row-repeats --fix`, then the **whole** `lint:family`. For every gate that judges the premises
   row as a place (expected: `lint:light-sources`, `lint:ground`; confirm `lint:presentation`), skip
   `abstract: true` rows in that gate's place walk — right after its `effectiveDoc` call, on the row's
   own `abstract` key. ⚠ Do not skip them in `lint:envelope`: its clauses check the values a kind
   states. Record each gate touched in this plan's table.
3. **Census → table.** Re-run the measurement and write the per-row table (row · parent · lines that
   go) into this plan under D4/D5 before editing. Recipe: `pastedClusters(inheritanceIndex())` filtered
   to `branch === "place"` and the fields `enclosure`, `roof`, `ambientSource`, `ambientOpening`,
   `_address`, grouped by the directory above `/place/`.
4. **Kinds**, each with a leading comment that uses every word of its leaf name (invariant 18) and
   says what the name does not cover (e.g. `open-ground` is about walls and roof, not the floor).
5. **Premises rows and children**, pack by pack. For each child: add `extends:`, run `--fix` (it
   deletes the inherited data lines and a `class:` equal to the parent's), read the result. D7 for
   `water`.
6. `rows:dump --fold-defaults` → `rows:diff` against W1's *after*: only the new rows as `(row)`.
7. `test:near`, each touched pack's vitest, `lint:family`. `lint:biome-sky` still reads 37.

**Touches:** two kernel/script enumerators and tests, 2–3 gates, ~5 kind rows, ~10 premises rows,
~70 child rows, one `package.json`.
**Acceptance:** the diff; a hand check that `clone <premises>` refuses.
**Commit:** `refactor(content): construction kinds and premises — a place row states only its own`.

### W3 — arm the branch, name the kind, docs, the drive, the walk ✅ (code) · drive in progress

> **Done 2026-12-01** — `85bd5e7aa` (gate), `efaf79334` (docs), `cf4174ee5` (drive + gate fixes),
> `6fd56c81c` (suite fix + walk). `PASTED_CEILINGS.place` = **433**; `agent` 68 unmoved.
> **D8 refined in the wave** (lens 2 — the advice must be true for its reader): a venue's kind (its
> premises) is offered only to its own venue's rows (`kindIsFor`: a `/stuff/` kind is anyone's; any
> other is for the rows under its path less its leaf and a trailing branch folder); the two-row count
> needs a non-abstract restater (two kinds sharing a field is single inheritance, not pasting); a kind
> that only inherits the value is not named beside the one it comes from.
> **Code-complete gates:** `lint:family` found three red, all this build's: `lint:silent-catch`
> (`daylightK`'s catch, now `@quiet`), `lint:test-content` (the gate test's fixtures moved to `/test`),
> `lint:wire-content` 120 → 121 (test-only, auto-approved: the drive reads the shipped rooms it
> re-parented). **Full suite** (`tools/suite`, 37 min): 55/56 packages green; the server package had
> one failing file, `PackLogic.newbie-wilds.test.ts` — its stand-in `generic-objects` lacked the two
> kinds the steading now extends, and the installer refused, correctly. Fixed and the PackLogic files
> re-run (185/185); the suite's second run is `/finalize`'s.
> **The MR could not be opened from this session**: the GitLab MCP server failed to connect and
> `glab`'s token is invalid. The description is ready to paste.
> **Drive, first two runs** — found only drive defects: `weather-pin --at` and `goto <path>` need a
> LIVE place (load it on use first); the sandbox refuses `NavigationApi` from a parcel eval (step 7
> reads the player's `map` instead; node/edge absence is the registry's unit test); the body is
> logged out across each clock jump.


*Implements D8.*

1. `check-row-repeats.ts`: D8 (`kindsStating`, the two-row count, the finding text), then
   `PASTED_CEILINGS.place` = the measured count with a comment itemizing what is left (R1). Header
   and `RULE` text updated. Tests in `scripts/__tests__/check-row-repeats.test.ts`: a planted row
   pasting `brick-and-slate`'s walls fails and the line names `/stuff/place/brick-and-slate`; a row
   that extends the kind does not count.
2. Docs (index files are the sweep's — touch none of `CLAUDE.md`, `workflow.md`, `roadmap.md`,
   `slates/README.md`):
   - `docs/subsystems/templates.md` § *A row states only what is its own*: places — start from a
     construction kind or a premises row; the three place individual fields; what a premises row may
     state; `place` armed.
   - `docs/subsystems/construction.md`: the kinds, the premises row, and that a premises row is not a
     Structure.
   - `docs/subsystems/light.md`: § *Ambient light is DERIVED* gains the color; § *Out of scope* gains
     the line *daylight that changes color through the day (warm at dawn and dusk, cooler under
     cloud)*.
   - `docs/subsystems/location-graph.md` § *What is a node*: an abstract row is not.
   - `docs/lint-family.md`: `lint:row-repeats` (place armed, the kind rule), `lint:light-sources`
     clause (g).
   - `docs/slates/tech-debt/row-composition-slate.md`: a *What the place-rows build left* section
     (*Deferred seams*), and api-normalization-slate Part 8 for C6.
3. The blocking drive and the walk (*Test & gate strategy*). Append the drive record here.
4. The one full `pnpm test`, at code-complete, beside the MR.

**Commits:** `feat(lint): arm place rows; name the kind a pasted line wants` · `docs(place-rows): …` ·
`test(place-rows): the blocking drive and the walk`.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| daylight's color | `analyze light` (shipped) | shipped; the color line needs `competent` in the reading's discipline — the drive's character must have it | `light.sky.colorK` seeded by the platform pack's `settings/light.yaml` (merge-missing: an existing world gains the key at next install) | read at each ask; the literal fallback covers a pre-warm read | none |
| a room built from its parents | `look`, `go`, `route` (shipped) | shipped | the child's `extends:` chain | the chain is read when the child's template materializes; the parent's pack must be a direct dependency (`lint:pack-extends`; the installer refuses the whole pack otherwise) | none |
| the kind-naming finding | `pnpm -C packages/server lint:row-repeats` | `lint:family` derives it | the tree | — | — |

## Acceptance-criteria coverage

| criterion | wave | proved by |
|---|---|---|
| every place looks and is lit as before, except daylight's color | W1, W2 | `rows:diff` (both waves); drive 1–6 |
| a window-lit room and the yard outside show the same color | W1 | unit (D2); drive 1 and 4 |
| no room exists that did not before | W2 | W2.1's tests; `rows:diff` shows new rows are abstract only; drive 7 |
| a new room in a building writes no construction or window line | W2 | the re-parented rooms are that row; drive 2 and 6 read their walls, roof and light |
| an author pasting a neighbor's walls is told which kind to extend | W3 | `check-row-repeats.test.ts`; the drive's `--also` check |
| nothing changes after a restart | W2 | drive 8 |

Nothing is unmapped.

## Test & gate strategy

**Unit:** the mixin's answer by source kind; the modality's mixed color; the registry and the graph
gate on an abstract row; clause (g); D8's count and finding text.

**Only the drive can prove:** that re-parented rows mint whole places in a booted world, light as
before, and come back from a restart.

**The blocking drive** — `packages/wire/tests/place-rows.dirty.wire.test.ts` (dirty: it moves the
world clock and restarts an owned world). Packs: `platform`, `generic-objects`, `base-library`,
`terminus`, `hearts-delight`, `newbie-wilds`, plus whatever those require. A wizard session with
`competent` in the light reading's discipline; `testharness weather-pin` clear before any light read.

| step | pace | staged by | reads |
|---|---|---|---|
| 1 window-lit interior by day | instant | clock to noon (`advanceWorldClock` to 12); session placed in `/world/terminus/goods-yards/sugar-house/place/ground/curing-house` | `look` (the row's prose); `analyze light` says *cold and blue* and is not dark |
| 2 its walls and roof | instant | — | `eval`: the place's enclosure and roof are brick and slate; `BiomeApi.exposureOf(place).rainReaches()` is false |
| 3 the same room at night | instant | clock to 00 | `look` reads dark |
| 4 open ground | instant | noon; `/world/terminus/hearts-delight/place/farmstead-yard` | `look`; `analyze light` *cold and blue*; exposure: sky visible, rain reaches |
| 5 outdoors at night | instant | 00; `/world/newbie-wilds/steading/yard` | `look` reads dark |
| 6 a second premises | instant | noon; `/world/terminus/goods-yards/rubber-works/place/ground/works/floor` | walls, roof, light as step 1–2 |
| 7 no parent is a place | instant | — | for each premises row and kind: `NavigationApi.node(path)` is null, `StuffApi.findByTemplatePath(path)` is null, `clone <path>` refuses *a kind, not a thing*, `NavigationApi.pointingAt(path)` is empty; `route` to the curing house and the works floor finds them |
| 8 restart | instant (owned world; allow the long timeout agent-rows needed) | `restartWorld()` | steps 1, 2, 4 again |
| + the gate | instant | `lint:row-repeats --also <tmp>` with a planted place row pasting brick and slate | exits non-zero and names `/stuff/place/brick-and-slate` |

Every step is `instant` and `staged`; there is no span step, so no staged twin and no wizard tool is
owed. **B2:** make each check fail once before trusting it — at least: step 1 against a room with a
stated warm glow, step 2 against the yard, step 7 against a real room.

**Soak drive:** none (the requirements': no step depends on the clock running).

**The walk** — `e2e/tests/place-rows-walk.spec.ts`, once at code-complete: log in, walk from the
goods yards into the sugar house and back out, `look` and `analyze light` in each, open the Explore
card and confirm the rooms are on the map and no `premises` entry is.

**Suite:** `pnpm test:near` + touched packs' vitest + `lint:family` at every wave; the full
`pnpm test` once, at code-complete, and again at `/finalize`.

## Risks & opens

- **R1 — the armed ceiling will be about 430, not small.** Simulated from the census: 222
  `_biomePath` (the biome build's) + about 209: `ambientSource` 33 and `ambientOpening` 27 (single-room
  buildings with a window — kinds carry no window, C5), `enclosure` 30 and `roof` 25 (one part shared
  across different buildings, and the four rows that already extend a room archetype), and a
  trade-field tail of about 94 (`fields`, `oreRow`, `legumeFraction`, `groundSpot*`, `harbor`, …)
  that no construction kind or premises row owns. The requirements' table calls the ~330 non-biome
  lines "the missing parents"; two levels of walls-and-roof inheritance remove about 120 of them.
  The rest is listed in the ceiling's comment and in the slate. **Owner's eye.** If the measured count
  is above 460, stop and re-census rather than arm it.
- **R2 — two hearth-lit rooms turn cold by day.** `hearthworks/place/cookhouse` (2700 K) and
  `smithy` (3000 K) declare `ambientSource: sky` through a window; their typed color was the fire's.
  After W1 their daylight reads *cold and blue* like every other window. That is the requirements'
  rule applied, and the honest fix is a lit hearth in the room, which is content this build does not
  add. **Owner's eye** (P18).
- **R3 — the requirements' transcript undercounts the visible change.** It says about 76 rows read
  the same and about 20 change band. Measured: 83 the same, **31** change band (including 4500, 4000,
  3000 and 2700, which it does not list), and **109 sky-lit places that typed no color gain a color
  line** in `analyze light` they did not print before. All three follow from the stated goal
  ("every place lit by the sky shows the same daylight"), so the plan proceeds; the numbers in the
  requirements want correcting. Also there: 197 rows is 350.
- **R4 — clause (g) is an author-facing refusal the surface does not spell out.** Judged covered by
  "sky-lit places stop stating it … no room can disagree with it". Say so if not.
- **R5 — `open-ground` is true of a yard and odd for water.** Twelve of the twenty rows that state
  `none`/`none` are water (river places, reach patches, underwater bands, a pond). The name is the
  requirements'. The build extends them and the kind's header says "no walls and no roof"; if the
  owner would rather water rows stay as they are, that is twelve rows left stated (+24 in the ceiling)
  and D7 is not needed.
- **R6 — a gate the probe does not reach.** W2.2 runs the whole family against one premises; a gate
  whose finding only appears for a different class (a `Compartment` premises on a ship, a `Hold`)
  shows up in W2.5. Run `lint:family` after each pack, not once at the end.
- **R7 — a by-key leak.** A premises `details` entry reaches every child. `rows:diff` catches it; do
  not allow-list a `details` difference.
- **R8 — live worlds.** `restoreFromTemplate` re-applies only stated keys, so a place live at go-live
  keeps the color it was hydrated with in its field. Harmless: the getter ignores it while sky-lit.
- **R9 — the word *premises* is taken.** See *Names*: water supply and energy mean the parcel. A
  premises row here is one building's rooms, and a parcel can hold several. If the owner renames it,
  the change is the leaf name of about ten rows and the docs; the mechanism does not care.
- **Stop and ask rather than guess:** a row whose prose contradicts the parent the table gives it; a
  cycle under D7; D8 moving the `agent` count by more than a handful; any `rows:diff` line the allow
  file does not predict.

## Deferred seams

- **Daylight that changes color through the day** → `light.md` § *Out of scope*. Attach point:
  `daylightK()` becomes a read of `CelestialApi` beside `skyFactorNow`, which already has the sun's
  altitude and the realm memo.
- **What the place-rows build left** → a section in
  [row-composition-slate](../slates/tech-debt/row-composition-slate.md): the residual of R1 itemized;
  the four rows that need an archetype **and** a premises (evidence for the composition primitive);
  whether a kind may carry a window; the trade-field tail and which of its fields are measurements;
  dead sub-keys in `details`; and C4 (a Structure supplying its rooms' fabric would replace the
  premises row).
- **`_biomePath`** → biome-normalization-slate D2/D13, unchanged; 222 lines sit in the ceiling.
- **The sky's dials read in three places** → api-normalization-slate Part 8 (C6).

## Critical files

- `docs/requirements/place-rows-requirements.md`
- `docs/subsystems/templates.md` §§ Inheritance, *A row states only what is its own*
- `packages/server/scripts/check-row-repeats.ts`, `scripts/pack-roots.ts` (`effectiveRow`,
  `effectiveDoc`, `isAbstractRow`, `inheritanceIndex`), `scripts/resolved-rows.ts`
- `packages/server/scripts/check-light-sources.ts`, `check-location-graph.ts`, `check-ground.ts`,
  `check-envelope.ts`, `check-biome-sky.ts`, `check-pack-extends.ts`,
  `check-instanceable-placement.ts` (invariants 11, 12, 17, 18)
- `packages/server/src/mud/lib/perception/AmbientLit.ts`
- `packages/server/src/mud/platform/idea/modalities/VisionModality.ts` (~546–590, read only)
- `packages/server/src/mud/platform/idea/LocationGraphRegistry.ts` (~190–240, ~895–960)
- `packages/server/src/mud/lib/config/AppSettings.ts` (~1725–1745, ~3205–3216);
  `packages/content/platform/content/settings/light.yaml`
- `packages/content/generic-objects/content/stuff/place/` (the archetypes, `warming-hut`)
- `packages/content/terminus/content/world/terminus/goods-yards/sugar-house/place/ground/`
- `packages/content/water/src/place/Band.ts` (~250–280, read only)
- `packages/wire/tests/agent-rows-content.dirty.wire.test.ts` (the drive's shape)

## Drive record

**2026-12-01, at code-complete** — `packages/wire/tests/place-rows.dirty.wire.test.ts`, an owned world
on 2013, a fresh DB each run. **Blocking drive: 8/8 steps + the gate, green.**

| step | result |
|---|---|
| 1 curing house by day | ✓ prose as before; `analyze light` *good working light* and *cold and blue, the colour of a north window* |
| 2 its walls and roof | ✓ brick under slate (from the premises → `brick-and-slate`); rain does not reach it |
| 3 the same room at midnight | ✓ too dark to work in |
| 4 the farmstead yard by day | ✓ the sky's color; sky visible, rain reaches |
| 5 the steading yard at midnight | ✓ dark; `enclosure: none`, `roof: none` (from `open-ground`) |
| 6 the rubber works floor | ✓ brick under slate, lit through its windows, the sky's color |
| 7 no parent is a place | ✓ none of the 12 kinds and premises is live; `clone <premises>` refused *a kind, not a thing*; the walked map lists no premises; `route to the curing house` plans a route |
| 8 restart | ✓ steps 1, 2 and 4 read the same |
| + the gate | ✓ a planted room pasting brick and slate fails, naming `/stuff/place/brick-and-slate` |

Steps 1–4, 6, 8 and the gate went green in run 3, steps 5 and 7 in run 4, after fixes to the drive itself.
Runs 1–3 found no product defect, only drive defects:
- `goto` and `weather-pin --at` find only a live place, so an unloaded place is entered by logging in there;
- the sandbox refuses `NavigationApi` and loading a place from inside a parcel eval;
- ⚠ a body kept awake across about 36 game hours of clock jumps **fell asleep**, after which `analyze`
  read *"I don't understand"*. The drive now logs the body out across each jump.

**What the drive cannot show, recorded rather than hidden.** The sugar house's rooms carry no address, so
the player's `map` lists them under no locality, as shipped. That no kind is a map node or a way's
destination is proven by the registry's and the graph gate's unit tests, not by the drive.

**B2 (each check made to fail once).** Shown by the runs themselves, not by deliberate breakage:
- the light checks went red against a sleeping body;
- the map check went red before it was reworded;
- the gate check fails by construction (the planted row is red).

The deliberate breaks the plan named (a warm glow for step 1, the yard for step 2, a real room for step 7)
were not run separately. Step 7's "not live" check is answered `false` only by abstract rows, because
every room it would be compared with is live.

**Walk** — `e2e/tests/place-rows-walk.spec.ts`, **1/1 green**, on a stack of this worktree's own (server
2033, client 5183, `CLIENT_URL` set so CORS admits the client). Its first run read the boiling floor
*pitch dark* because the world was at night, which is correct, so the walk sets noon first.

**Soak drive:** none.
