/**
 * lint:row-repeats — ⭐ **a row states only what is its own.**
 *
 * Two arms over every template row, both reading the effective row by the
 * lint family's one merge (`effectiveRow` in `pack-roots.ts`):
 *
 * - **Arm D — dead lines.** A line that restates what the row already
 *   gets: a `class:` equal to its parent's effective class, a data key whose
 *   removal leaves the effective row unchanged, or a value equal to the
 *   field's engine default — its class's literal initializer, derived from
 *   the source; nothing declares it (a field whose row value is not inert,
 *   `runtimeState` / `birthOnly` / `seed` / `instruction`, has none). Zero is the
 *   only acceptable number — there is no ceiling constant: any dead line
 *   fails, and `--fix` deletes them.
 * - **Arm P — pasted lines.** One `(field, value)` stated in the OWN data
 *   of three or more rows of one branch: the rows want a parent. ⭐ When a
 *   KIND (an abstract row) already states it, two rows are enough — the
 *   kind and one row restating it — and the finding names the kind to
 *   extend (place-rows D8). The
 *   fields in {@link INDIVIDUAL_FIELDS} (which one this is: names, species,
 *   words, the dossier; a place's coords, address and light calibration;
 *   what a thing measures, is made of, holds and costs)
 *   and `inherit: 'never'` fields are skipped. The count is LINES in such
 *   clusters, so a 26th field jacket raises it. A census-then-ratchet per
 *   branch: all four — `agent`, `place`, `thing` and `idea` — are armed
 *   (idea-rows W8). A branch whose ceiling is `null` is measured and
 *   printed only. Rows of {@link DEFINITION_CLASSES} are skipped whole.
 *
 * Modes:
 *
 * - (none) — the gate, as `lint:family` runs it.
 * - `--fix` — delete every arm-D line in place (text edits, re-parse
 *   checked), repeating until arm D is 0. Never run by CI.
 * - `--also <dir>` — add every `.yaml` under `<dir>` as a planted row,
 *   its template path being its path relative to `<dir>`. How a drive
 *   proves the gate fires without writing into the tree.
 *
 * See docs/subsystems/templates.md § A row states only what is its own
 * (agent-rows build, 2026-11-30).
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { relative, resolve } from "path";
import { pathToFileURL } from "url";
import YAML from "yaml";
import {
  effectiveRow,
  extendsAny,
  inheritanceIndex,
  ratchet,
  walkYamlFiles,
  type InheritanceIndex,
  type TemplateRow,
} from "./pack-roots";

const GATE = "lint:row-repeats";
const RULE =
  "See docs/subsystems/templates.md § A row states only what is its own.";

/**
 * ⭐ Arm P's ceilings, per branch. `null` = measured and printed, not armed
 * (agent-rows D7): those branches have not yet declared which of their
 * fields are per-individual, so most of their clusters are coincident
 * measurements. A pass arms its branch by replacing `null` with its count.
 */
export const PASTED_CEILINGS: Readonly<Record<string, number | null>> = {
  // 68 (agent-rows W4, a test-only rise): the drive's kind-only person says
  // where it is off shift (`presence: { offShift: here }`, a sixth row);
  // without it a seatless person is out of the story.
  // 65 (culture-language W8: −3): the bar's four retired rows took their
  // pasted lines with them; the four new short-profile bartenders extend
  // the lounge's `bartender` kind for their one work outfit.
  agent: 65,
  // 847 (row-folders W8: −77): six kinds, each in its family's `kind/`
  // folder — the farm plants, the forestry standards and the physic herbs
  // (`plant`, `standard`, `herb`: the living tissue, `lifecycleState:
  // alive`, the trade's discipline), the bottling pack's `mixer-bottle`
  // (a liter of glass, its category), the transport pack's `boat` (oak,
  // the pitch coat, the eye height) and the rubber works' `mold` (bronze,
  // two liters of bulk, chemistry, a fine grade). What is left of
  // `lifecycleState` (6) is a plant or colony alone in its pack (a nuc, a
  // swarm, a coppice stool, the rubber tree, the mulberry, the cane).
  // The hand `slotClaims` (15) stay: the rows are weapons and tools whose
  // kinds (bludgeon, blade-weapon) would bring other lines they do not
  // share. The testbed's committee houses (idea, 6 lines) stay too: a
  // kind must state a class, and a Business, a Utility and an Organization
  // share none.
  // 965 (idea-rows W1: −28): an empty list or map is a default now, so
  // the counters' `serverPositionKeys: []` and `stockLines: []` and the
  // like are dead lines, cut by --fix, and no longer count as pasted.
  // 993 (thing-rows finalize: −1, an electric light is wired in —
  // `fixedInPlace` is `ElectricLight`'s initializer, the shop light's line
  // dead). 994 (thing-rows W9, armed): 3,729 measured before the build. What a
  // thing measures, is made of, holds and costs became individual (D16,
  // −2,308); class defaults became initializers the gate reads (W8,
  // −245 dead lines); kinds took the families (W4–W9, 29 kinds) and the
  // parts, lumps and fuels moved class (W5–W6). What is left, and why:
  //   - `interiorBulk` 102 and `fixedInPlace` 71 — classes whose rows do
  //     not all agree (a `Locker` rack is movable, a `Mold` cone holds no
  //     bulk), so a class default would change a row nobody listed (C5c);
  //   - `discipline` — the counters' 43 queue-order lines are GONE (the
  //     idea pass deleted the unread field, G1: 965 → 924); what is left is
  //     the skill a tool or recipe names; `businessPath` 10;
  //   - `gradeBand` 52, `open` 52 and `closure` 18, `on` 18 — a lid's
  //     state, a vessel's make and a grade are this one's, per row;
  //   - `constructionForm` 65 (woven 19, hide 15, bladed 14, knit 6, …) —
  //     a second axis across garments and tools that already extend a
  //     kind; single inheritance chose the slot, so the fabric repeats;
  //   - `slotClaims` 40 — the hand (15: tools and weapons outside the
  //     weapon kinds, and each weapon kind's own line), the torso (10:
  //     breastplates, harness, an air tank — not vests), the head (6);
  //   - `lifecycleState` 6 (row-folders W8 took 33), `placements` 28, `capabilities` 19,
  //     `epoch` 16 (fishing and carpentry tools that are not edge tools),
  //     `reserves` 15, `seasonedFraction` 14;
  //   - a trade-field tail of ~349 lines in clusters of 3–11 (`locked`,
  //     `lockTechnology`, `stampedTemperatureK`, `difficulty`, `onGrade`,
  //     the mixer bottles' `category`, the plant pots' slot — farming does
  //     not depend on the commons — and the like).
  // Itemized in row-composition-slate § What the thing-rows build left.
  // 851 (first-hour W5: +4, TEST-ONLY): the testbed's terminal kind states the
  // reservoir, floor and direction the shipped terminals each state (no
  // parent spans packs), and the lot's is the one departures-only.
  // 849 (alpha-places: −2 net): the Authority's terminal is a kind
  // (`/system/tpa/thing/kind/terminal` — both ways, 4,000 τ, a 200 τ floor)
  // that the console, the lounge's terminal and two Terminus gates extend
  // (the office bell went with the owner's ruling, 2026-12-12, at no change
  // to the count). Left: the booth's and
  // the Market Street keg's `open: false` (Sealable's state, no initializer),
  // the import bottle's `closure: sealed`, and `staffingPolicy:
  // self-service` on three counters of three classes — each its own.
  // 848 (alpha-places W10: −1, the electric-light kind's rows retired —
  // a fixed light is a property of the place, `lighting:`).
  // 847 (the !861 merge, measured: master's 846 — eternal-city W4's city
  // gate kind and a cold store's default `open` — and this branch's 848
  // counted apart; the union, with the TPA's `kind/terminal` retired for
  // !861's `kind/city-gate` and Market Street's lamps now `lighting:`).
  // 843 (culture-language W5: −4, `markForm`/`markScript` are the writing's own — the four embossed rows).
  // 848 (sanitation W5, D71, +1): the plain wall light a drop-in restroom
  // and the public convenience hang states `on: true` — a light that burns
  // nothing, standing on (the ColdLight class starts off). Caller audit: the
  // 13 other rows stating the line are lights in four packs (the lounge, the
  // testbed, the bathhouse, branded gear); the fold — a kind they all extend —
  // is the next content pass's, not this wave's.
  // 846 (sanitation W8, −2): `fixedInPlace: true` is the Locker class's own
  // (three locker rows dropped the line) and a fitted holder's kind's.
  // 842 (master merge, sanitation !918, 2026-12-24): base 847, culture-language
  // W5 −4, sanitation W5 +1, sanitation W8 −2 → 842, measured.
  // front-page W5 −1 (the produce bag's `open: true` — a staged Vessel now) → 841.
  // food-and-drink W18 −1, measured: a midden and a wellhead are fixed by their class.
  // religion (2026-12-29) −3: the `seatIn:` lines of the things that are props → 837, both sides counted.
  thing: 835,
  // 1735 (idea-rows W8, armed): 4,283 measured before the build. An empty
  // list became a default (W1, −149 with the thing branch's); the material
  // and species classes took their true rows; kinds took the families
  // (W4: 19 material kinds; W5: animal · plant · fungus and the species
  // facts, toxin · infection; W7: crown-outfit, magic; W8: knowledge, and
  // the family figures a kind's members mostly share — the wood's heat and
  // ignition, a 40% spirit's ignition, the fired ceramic's figures, the bast
  // fibers' decay, the fish's dull nose and dusk rhythm, how a toxin and an
  // infection resolve); what an idea measures and links to became
  // individual (D18, −1,024); readings, spells, locomotion modes and
  // modalities are their own definitions (DEFINITION_CLASSES, −44). What
  // is left, and why:
  //   - the seven COUNTED constants, 1,025 — thermalConductivity 250,
  //     specificHeat 227, electricalConductivity 138, toughness 126,
  //     hardness 120, waterAbsorptionCapacity 93, spoilActivationEnergy 71:
  //     substances that agree by measurement outside any family. Counted on
  //     purpose (the requirements' ruling), so a placeholder pasted onto a
  //     new substance is caught;
  //   - `banksAt` 87 — each house names its bank (⚖ G2, 2026-12-05); a
  //     realm-level house bank is banking.md's undesigned mechanism;
  //   - `nutrients` 73 and `tastes` 30 — a food's makeup across families
  //     (a juice, a soda and a syrup all `[water, sugar]`);
  //   - animals' `circadianBand` 41, `diet` 25, `_bodyPlanPath` 15,
  //     `sleepBout` 11, `olfactoryProfile` 9, `visionProfile` 8 — values that
  //     cut ACROSS the kinds (a diurnal hog, a crepuscular orc), single
  //     inheritance having chosen the kingdom-and-sleep family;
  //   - combustion and decay figures outside a family (`autoignition` 24,
  //     `heatOfCombustion` 24, `burning` 22, `degradation` 17,
  //     `thermalExpansion` 17, `ashFraction` 15, `kinetics` 10);
  //   - conditions' `resolution` 26 the kinds do not carry; exits'
  //     `wheelPassable` 17 and `media` 10 (each way's own, X4);
  //     `appointingAuthority` 16 (the testbed's committee houses);
  //     `brokenTemplate` 12 (a path — never a default, P18);
  //   - a tail of ~200 in clusters of 3–11 (`laysCoat`, `horizon`,
  //     `zoneNaming`, `visibility`, `realm`, `shipRegister`, register and
  //     warren lines, the `discipline`/`category` idea lines a global
  //     individual field would hide on the thing branch).
  // Itemized in row-composition-slate § What the idea-rows build left.
  // 1737 (first-hour W5: +2, TEST-ONLY): the testbed transit house states its
  // committee and bank as every testbed house does.
  // 1714 (alpha-places: −23): one office-appointed kind on the platform
  // (`/platform/idea/kind/office-appointed` — the PM's office appoints,
  // Goodkin banks) that Terminus's crown outfit, Market Street's state
  // shops and Saxonberg's houses extend (twenty `banksAt` lines died);
  // a Goodkin branch kind in corpo-goodkin; a grid-lit Locality kind in
  // energy that six localities extend.
  // 1714 held at the !861 merge (master's 1723 counted eternal-city W4's
  // branch kind and crown outfit apart; its `state-outfit` folded into
  // office-appointed, which states the same two lines).
  // 1723 (eternal-city W4: −14): Goodkin's branch kind, the crown outfit
  // stating `banksAt` for its twenty houses.
  // 1713 (species W1: −10): `sentient: true` left the hominid kind and the
  // tutor-bot (−2); the shade states the biped plan its human row used to
  // hand it (+1); and ⚠ −9 is MEASUREMENT, not dedup — `visionProfile` and
  // `olfactoryProfile` folded into one `senses` map, and this arm compares a
  // field's whole value, so the peoples' shared eye and nose now cluster on
  // the PAIR (two clusters of three where there were four of two to seven).
  // 1711 (species W2: −2): the half species retired and four peoples added;
  // the two that lack a name bank of their own blend one with the common.
  // 1708 (species W3: −3): MEASUREMENT again — the elf's `senses` now carries
  // its hearing, so its map no longer equals the two peoples that share its
  // eye (a cluster of three gone); the shade's kingdom, flesh and XY ride
  // the new `kind/animate` it shares with the animal kind (no new line).
  // 1699 (master merge, !870, 2026-12-14): master 1714 less species W1–W3's
  // −15, measured.
  // 1745 (species W5, owner ruling 2026-12-16): +46, caller audit — every
  // new line is the living tree's: 20 Clade rows stating their `rank`
  // (family ×9, order ×6, class ×4) and `parent` (siblings share one —
  // a tree's data, not a paste a kind could absorb), sibling species
  // stating the same `clade:` (equidae ×4, bovidae ×3), and the lambret +
  // ringtail beside the cat (quadruped plan, carnivore, nocturnal). None is
  // a value a kind could carry without a kind per rank or per family.
  // 1744 (species W5, the lambret and ringtail authored — owner
  // 2026-12-16): −1, measured; the lambret extends the ringtail and no
  // longer pastes the quadruped plan or the nocturnal band.
  // 1740 (culture-language W2): −4, measured; the species rows lost their
  // `nameBanks:` lines (names follow culture, not species).
  // 1746 (sanitation W5, D71, +2): the drop-in warren row states
  // `zoneNaming: key` and `joins: parcel`, the two lines `lint:locations`
  // requires every minting warren to state AS WRITTEN (rule 2). Caller
  // audit: the four other rows stating both are residential programmes
  // (Seznick House, the farmstead, the dorm, the Hinkley house) — no kind is
  // shared with a drop-in, and none should be.
  // 1742 (master merge, sanitation !918, 2026-12-24): base 1744,
  // culture-language W2 −4, sanitation W5 +2 → 1742, measured.
  // 1740: −2, measured; the soft-tissue, vegetable,
  // fruit, sugar and cheese kinds took the heat, hardness and spoilage
  // figures their members each stated (−121 lines of rows).
  // 1732: −8, measured; the four sweet mixers and soda
  // water extend one `soda` kind.
  // 1732 (food-and-drink W10a: −2): the new foods' figures against six new
  // kinds — `dry-seed`, `grain`, `flour`, `pulse`, `fresh-juice`, `must` —
  // and a Clade's rank, said once per rank.
  // 1722 (food-and-drink W11: −2): churned cream is cream, and says so.
  // 1724 (food-and-drink W10b: −6): the herbs, spices and nuts against seven new
  // kinds; three dye plants, both hazels and every timber's ash said once.
  // 1725 (wearables W6): −17, measured; the horse, the mule and the pit pony
  // extend one `equine` kind for what every horse shares.
  // 1705 (wearables merge, 2026-12-28): base 1742, −20 here and −17 there, measured.
  // the cuisine move (2026-12-29): −1, measured.
  // 1702 (alpha-money W9): −2, measured; what the bar, the branch and the travel
  // network said of their bank, less what Terminus's kinds now say of theirs.
  idea: 1700,
  // 432 (hiring × place-rows merge): the testbed's three streets extend one
  // abstract `street` kind, so their shared biome line counts once.
  // 433 (place-rows W3, armed): 975 measured before the build; coords,
  // `_address` and `ambientIntensity` became individual (−323), daylight's
  // color moved to the sky (−97), and construction kinds + premises rows
  // took the shared walls, roofs and windows (−122). ⭐ The kind rule (D8)
  // changed the count rule, not a row: a line a kind states counts from
  // two rows. What is left, and whose it is:
  //   - `_biomePath` 222 — the biome build's (biome-normalization D2/D13);
  //   - `ambientSource` 33 + `ambientOpening` 27 — single-room buildings
  //     with a window: a kind is a way of building and carries no window;
  //   - `enclosure` 29 + `roof` 28 — one layer shared across different
  //     buildings (granite walls under another roof), single inheritance
  //     (rooms already extending a room archetype), and the kinds' own lines
  //     in a cluster their restaters join;
  //   - a trade-field tail of ~94 (`fields`, `oreRow`, `legumeFraction`,
  //     `groundSpot*`, `harbor`, `details`, …) no construction kind owns.
  // Itemized in row-composition-slate § What the place-rows build left.
  // 429 (idea-rows W8: −3): `cellSize` is a zone's grid scale, a
  // measurement (D18), and three water patch places state it.
  // 422 (alpha-places: −7, and eternal-city W4 the same −7 apart): open
  // ground under the baseline sky — this branch's `open-air` kind folded
  // into master's `/platform/place/open-ground` at the !861 merge.
  // 419 (alpha-places W10: −3, `lighting` is a place's own calibration —
  // a street spec three rows stated alike is no longer counted as pasted).
  place: 419,
};


/**
 * ⭐ The fields that say WHICH ONE a row is — a name, a species, the words,
 * the dossier. An author chooses them for each row, so their repetition is
 * never evidence of a missing parent (ninety-six `homo sapiens` are
 * placeholder, not a kind). Arm P skips them; arm D does not (restating a
 * parent's value is still dead). A list here, not a declaration on the
 * fields: the owner would rather the gate carry it than every mixin
 * (agent-rows review, 2026-12-01). A new per-individual field that is
 * missing here shows up as a pasted-line finding, which is loud.
 */
export const INDIVIDUAL_FIELDS: ReadonlySet<string> = new Set([
  // the name (NamedMixin)
  "honorific",
  "name",
  "surname",
  "nameSuffix",
  "alternateNames",
  // pronouns (GenderedMixin)
  "pronouns",
  // the body's sex (OrganismMixin) — two males agree by birth, not because
  // they share a parent (species review, 2026-12-17: the lounge's Pilot and
  // his testbed stand-in beside the ox)
  "sex",
  // the body's own size (OrganismMixin) — two people of one height agree by birth
  "bornStature",
  "bornFoot",
  // species (OrganismMixin)
  "_speciesPath",
  // the words (PerceptibleMixin, VisibleMixin) — register is the short
  // description's article, and lint:identity requires `definite` on a
  // nameless Cast
  "keywords",
  "primaryKeyword",
  "shortDescription",
  "longDescription",
  "register",
  // the dossier (CastMixin, BehavedMixin)
  "archetype",
  "prologue",
  "competence",
  "renown",
  "dispositions",
  // which place this is, and how bright this one is (place-rows D9):
  // where a place sits in its zone, the address it answers to, and the
  // noon calibration of its own light — two rooms that agree on any of
  // these agree by coincidence, not because they share a parent
  "coords",
  "_address",
  "ambientIntensity",
  // ⭐ how bright THIS place's own fixed lights are and what they draw
  // (alpha-places W10) — the calibration twin of `ambientIntensity`: two
  // rooms with one 60 W fitting each agree by coincidence, and a kind
  // states one fitting's worth for the rooms that state none
  "lighting",
  // what a thing measures, is made of, holds and costs (thing-rows D16):
  // two jugs that weigh the same, hold the same pint of the same oil or
  // sell at the same price agree by measurement, not because they share a
  // parent — and a plant's growth values are where THIS one is in its life
  "mass",
  "dimensions",
  "shape",
  "length",
  "lengthM",
  "heightM",
  "diameterMm",
  "quantity",
  "interiorCapacity",
  "interiorAmount",
  "_materialPath",
  "interiorMaterial",
  "_detailMaterialPaths",
  "emittedIntensity",
  "emittedColorTemperature",
  "burnTemperatureK",
  "maxBurnPowerW",
  "bellowsMultiplier",
  "fuelCapacityKg",
  "prices",
  // how THIS one's marks were made and what script they are in
  // (culture-language W5): a carved board, a braille slate and an embossed
  // scroll agree on `embossed` by how each was made, not because they share
  // a parent — the form is the writing's own, like its text
  "markForm",
  "markScript",
  // how well THIS one rests you (organism-sleep × thing-rows): the bed kind
  // states no rest on purpose (a dorm single 1.5, a bed you bought 2.0),
  // and a bedroll, a tub and a heap of straw at 1.4 agree by measurement
  "restQuality",
  // authored on every burner (lint:light-sources (g)): never a missing parent
  "lit",
  "growthStage",
  "nutrientDraw",
  "_flowering",
  "_fruitFill",
  "_seedSet",
  "_vigor",
  "_maturity",
  "profile",
  // a house's own call (idea-rows D14; employment.md): a default would make
  // the call optional, and lint:menu-staff exists to force it — two houses
  // that both call their rota agree by choice, not by family
  "call",
  // ⭐ the idea branch (idea-rows D18): what makes ONE idea this idea is its
  // measurements and its links — two substances at the same density, two
  // species that both live sixty years, two readings at the same eye
  // ceiling agree by measurement, not because they share a parent.
  // ⚠ The seven constants a placeholder gets copied in (specificHeat,
  // thermalConductivity, electricalConductivity, hardness, toughness,
  // waterAbsorptionCapacity, spoilActivationEnergy) are COUNTED on purpose
  // (the requirements' ruling): a pasted figure stays visible. `category`
  // is left out — the mixer bottles' `category` is a real thing family.
  // materials — measured state points, amounts, pH, water activity
  "appearance",
  "formula",
  "molarMass",
  "composition",
  "biologicalSource",
  "density",
  "meltingPoint",
  "boilingPoint",
  "latentHeatOfFusion",
  "latentHeatOfVaporization",
  "nutrientAmounts",
  "toxicity",
  "ph",
  "waterActivity",
  "servingKg",
  "work",
  "chillsTo",
  "castTemplate",
  "vaporMaterial",
  // species — who this one is, how big, how long it lives, where
  "binomial",
  "commonNames",
  "lifespanMin",
  "lifespanMax",
  "adultMass",
  "stature",
  "ageCurve",
  "vitalProfile",
  "habitat",
  "habitatByStage",
  "facultyProfile",
  "handlingRange",
  "biddability",
  "smells",
  "variants",
  "development",
  "body",
  "phenology",
  "breeding",
  // conditions and body plans
  "observableSigns",
  "toxinBehavior",
  "pathogenBehavior",
  "modules",
  "slots",
  "baseMass",
  "baseStature",
  // the row-is-the-definition classes: readings, spells, locomotion modes,
  // modalities — each row is its own definition, nothing is inherited
  "speed",
  "costMultiplier",
  "noiseLevel",
  "medium",
  "bodyProfile",
  "groundContact",
  "refusals",
  "modality",
  "verb",
  "noun",
  "cost",
  "castingProfile",
  "targeting",
  "durationSeconds",
  "scope",
  "eyeCeiling",
  "instrument",
  "instrumentNoun",
  "subjectRequires",
  // disciplines — the classification code and the graph's edges
  "iscedf",
  "specializes",
  "requires",
  "synergizes",
  "conferrals",
  // zones and localities — a grid's scale and a realm's geography are
  // measurements (also the water pack's three patch places: −3 place lines,
  // a measurement, not a family hidden)
  "cellSize",
  "elevation",
  "latitude",
  "continentality",
  "climateOffsetK",
  "_reach",
  "_catchmentKm2",
  "_position",
  "_radiusM",
  "_governmentKey",
  // institutions and waters — a house's shares, seats and owner; where a
  // water sits; a ship's speed; an exit's own lines
  "capTable",
  "positions",
  "rosterSlots",
  "owner",
  "site",
  "water",
  "bed",
  "basin",
  "speedKn",
  "messageIn",
  "messageOut",
]);

/**
 * ⭐⭐ Who reads rows RAW (idea-rows D2.3). A catalogue that reads a row's
 * `data:` straight off the template table never sees a class initializer,
 * so a line arm D calls an "engine default" is NOT dead for it unless the
 * reader applies that default itself — the discipline catalogue lost 87
 * of 100 disciplines that way (!782).
 *
 * One entry per raw reader: the classes whose rows it reads (a row whose
 * effective class is, or extends, one of them), the fields it reads
 * (`"all"`: it reads its class's data wholesale, so a field added later is
 * read too) and the fields it is PINNED to answer the same for absent and
 * for the default (a test beside the reader, or a guard that treats the
 * two alike). Arm D reports reason `default` on such a row only for a
 * field every one of its readers either does not read or applies.
 *
 * ⚠ The gate carries this knowledge; no kernel declaration feeds it (a
 * linter carries its own knowledge). `lint:template-scans` gives every
 * table scan a verdict, and every `raw` verdict must name a reader here —
 * so a new raw catalogue cannot land without saying what it applies.
 */
export interface RawReader {
  /** Repo-relative source file of the reader. */
  reader: string;
  /** Class paths whose rows it reads raw; `"*"` = any row it meets. */
  classes: readonly string[];
  /** The fields it reads, or `"all"` (its class's data wholesale). */
  reads: "all" | readonly string[];
  /** The fields for which it answers absent exactly as the default. */
  applies: readonly string[];
}

export const RAW_READERS: readonly RawReader[] = [
  {
    // !782: `channel` defaults to skill; lists go through `stringArray`; an
    // empty `label` falls back to the key exactly as an absent one.
    reader: "packages/server/src/mud/platform/idea/catalogue/DisciplineCatalogue.ts",
    classes: ["/platform/idea/Discipline"],
    reads: "all",
    applies: ["key", "channel", "label", "description", "iscedf", "requires", "specializes", "synergizes", "conferrals", "stock"],
  },
  {
    // `targeting` falls back to `none`, the class's initializer (pinned by
    // SpellCatalogue.defaults.test.ts).
    reader: "packages/server/src/mud/platform/idea/catalogue/SpellCatalogue.ts",
    classes: ["/platform/idea/magic/Spell"],
    reads: "all",
    applies: ["targeting", "keywords", "description", "name"],
  },
  {
    reader: "packages/server/src/mud/platform/idea/catalogue/CorpoCatalogue.ts",
    classes: ["/platform/idea/corpo/Corpo"],
    reads: "all",
    applies: ["key", "label", "sector", "ethos", "aesthetic", "temperament", "description", "rivals"],
  },
  {
    reader: "packages/server/src/mud/platform/idea/catalogue/CorpoCatalogue.ts",
    classes: ["/platform/idea/corpo/Brand"],
    reads: "all",
    applies: ["name", "owner", "government", "category", "positioning", "descriptor"],
  },
  {
    reader: "packages/server/src/mud/platform/idea/catalogue/GovernmentCatalogue.ts",
    classes: ["/platform/idea/Government"],
    reads: "all",
    applies: ["key", "name", "description", "charter", "treasury", "departments", "seats", "shipRegister", "standards"],
  },
  {
    // ⚠ Not `name`: an empty name is kept as '' where an absent one is the key.
    reader: "packages/content/transport/source/idea/LaneCatalogue.ts",
    classes: ["/system/transport/idea/Lane"],
    reads: "all",
    applies: ["key", "mode", "edges", "stops", "seeds", "operator"],
  },
  {
    // An empty or absent stop list both mean "stops everywhere it passes".
    reader: "packages/content/transport/source/idea/LaneCatalogue.ts",
    classes: ["/system/transport/idea/ServiceRoute"],
    reads: "all",
    applies: ["key", "laneKey", "nodes", "stops"],
  },
  {
    // ⚠ Not `nodes` (absent = not a feeder at all) nor `name`.
    reader: "packages/content/energy/source/idea/GridCatalogue.ts",
    classes: ["/system/energy/idea/Feeder"],
    reads: "all",
    applies: ["key", "sources", "branchesFrom"],
  },
  {
    reader: "packages/content/water/source/idea/WatercourseCatalogue.ts",
    classes: ["/system/water/idea/Watercourse"],
    reads: "all",
    applies: [],
  },
  {
    reader: "packages/content/water/source/idea/WatercourseCatalogue.ts",
    classes: ["/platform/idea/Locality"],
    reads: ["_reach", "_catchmentKm2"],
    applies: ["_reach", "_catchmentKm2"],
  },
  {
    reader: "packages/content/water/source/idea/WatercourseCatalogue.ts",
    classes: ["/system/water/thing/Conduit", "/system/water/thing/Gate"],
    reads: ["at", "capacityM3S", "controlKind", "cut", "direction", "dischargeKind", "dischargeLoadPerSecond", "headM", "on", "open", "opening", "passFraction", "reachRef"],
    applies: [],
  },
  {
    reader: "packages/content/water/source/idea/WatercourseCatalogue.ts",
    classes: ["*"],
    reads: ["ends", "frameSite", "river"],
    applies: [],
  },
  {
    // The projection reads authored content, never live objects: every row
    // for its attachments, each exit KIND row by path for its edge facts.
    // Its list reads are `Array.isArray`-guarded and its exit flags read
    // `=== true`, so absent and empty answer alike for those.
    reader: "packages/server/src/mud/platform/idea/registry/LocationGraphRegistry.ts",
    classes: ["*"],
    reads: [
      "_address", "berth", "boardLabel", "buildings", "coords", "defaultCapacity", "destination",
      "directionality", "elevation", "entrance", "exits", "expanse", "extent", "focus", "heightM", "institution",
      "landmark", "line", "operatingLocations", "parentExtent", "plan", "position", "rosterSlots", "routes",
      "roomKinds", "seatIn", "showsLight", "warren", "props", "cast", "media", "wheelPassable", "conditional",
    ],
    applies: ["operatingLocations", "rosterSlots", "buildings", "routes", "props", "cast", "media", "conditional"],
  },
  {
    // The decoy names a cursed identify borrows: any row that states an
    // `identifiedName`. The keeper takes only a non-empty one, so an absent
    // name and the class's `''` answer alike.
    reader: "packages/server/src/mud/platform/idea/api/MagicLogic.ts",
    classes: ["*"],
    reads: ["identifiedName"],
    applies: ["identifiedName"],
  },
];

/**
 * Whether a raw reader would read `field` off a row of `classPath` as
 * something other than the default — so the line stating the default is
 * not dead.
 */
export function rawReaderNeeds(
  classPath: string,
  field: string,
  readers: readonly RawReader[] = RAW_READERS,
): RawReader | null {
  for (const r of readers) {
    const reads = r.reads === "all" || r.reads.includes(field);
    if (!reads || r.applies.includes(field)) continue;
    if (r.classes.includes("*") || extendsAny(classPath, r.classes)) return r;
  }
  return null;
}

/** The three ways a line can be dead. */
export type DeadReason = "class" | "inherited" | "default";

export interface DeadLine {
  row: string;
  file: string;
  /** `class`, or the data key. */
  key: string;
  reason: DeadReason;
  /** The class restated, the ancestor stating the value, or the default. */
  detail: string;
}

export interface PastedCluster {
  branch: string;
  field: string;
  value: string;
  rows: string[];
  /**
   * ⭐ The KINDS (abstract rows of this branch) whose effective data states
   * this value — the parent the pasting rows want (place-rows D8). Empty
   * when no kind states it yet: then the rows want one made.
   */
  kinds: string[];
}

/**
 * ⭐ Whom a kind is FOR. A kind of the platform's, of nature's or in the commons
 * (`/stuff/…`) is anybody's;
 * any other kind — a building's premises, a venue's staff kind — is for
 * the rows of its own venue: its path less its leaf and, when that ends in
 * a branch folder (`place`, `agent`, `thing`, `idea`), less that too. So
 * the sugar house's premises is offered to the sugar house's rooms and
 * never to Duncan Hall's (place-rows D8).
 */
export function kindIsFor(kind: string, row: string): boolean {
  if (/^\/(?:platform|nature|stuff)\//.test(kind)) return true;
  let scope = kind.slice(0, kind.lastIndexOf("/"));
  if (/\/(place|agent|thing|idea)$/.test(scope))
    scope = scope.slice(0, scope.lastIndexOf("/"));
  return row.startsWith(scope + "/");
}

/**
 * ⭐ Every abstract row of `branch` whose EFFECTIVE data states
 * `field: value` (canonical) and that is for `forRow` ({@link kindIsFor})
 * — the kinds a row pasting that line could extend instead (place-rows
 * D8).
 */
export function kindsStating(
  idx: InheritanceIndex,
  branch: string,
  field: string,
  value: string,
  forRow?: string,
): string[] {
  const out: string[] = [];
  for (const [path, row] of idx.rows) {
    if (row.raw.abstract !== true) continue;
    if (forRow !== undefined && (path === forRow || !kindIsFor(path, forRow))) continue;
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error || branchOf(eff.class) !== branch) continue;
    if (!(field in eff.data)) continue;
    if (canon(eff.data[field]) === value) out.push(path);
  }
  // Name the kind the value comes FROM, not every kind that inherits it
  // (the warming hut gets its boards from the timber shed).
  return out
    .filter(
      (k) =>
        !effectiveRow(k, idx.rows, idx.rules).chain.some((a) => out.includes(a)),
    )
    .sort();
}

/** Key-sorted JSON — the canonical form two values are compared in. */
export function canon(v: unknown): string {
  return JSON.stringify(v, (_k, val: unknown) => {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const o = val as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(o)
          .sort()
          .map((k) => [k, o[k]]),
      );
    }
    return val;
  });
}

function ownData(raw: Record<string, unknown>): Record<string, unknown> {
  const d = raw.data;
  return d && typeof d === "object" && !Array.isArray(d)
    ? (d as Record<string, unknown>)
    : {};
}

/** The branch segment of a class path: agent · thing · idea · place. */
export function branchOf(classPath: string | null): string {
  if (!classPath) return "other";
  for (const seg of classPath.split("/")) {
    if (seg === "agent" || seg === "thing" || seg === "idea") return seg;
    if (seg === "place" || seg === "location") return "place";
  }
  return "other";
}

/** Every arm-D line in the index. */
export function deadLines(idx: InheritanceIndex): DeadLine[] {
  const out: DeadLine[] = [];
  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error) continue; // invariant 11 reports it
    const raw = row.raw;

    // 1. A restated class.
    if (typeof raw.extends === "string" && typeof raw.class === "string") {
      const parent = effectiveRow(raw.extends, idx.rows, idx.rules);
      if (!parent.error && parent.class === raw.class) {
        out.push({
          row: path,
          file: row.file,
          key: "class",
          reason: "class",
          detail: raw.class,
        });
      }
    }

    const own = ownData(raw);
    const keys = Object.keys(own);
    if (keys.length === 0) continue;
    const rules = eff.class ? idx.rules(eff.class) : new Map();
    const whole = canon(eff.data);
    for (const key of keys) {
      // 2. A restated inherited value: recompute without the key.
      const { [key]: _gone, ...rest } = own;
      void _gone;
      const trial: TemplateRow = { ...row, raw: { ...raw, data: rest } };
      idx.rows.set(path, trial);
      let without: Record<string, unknown>;
      try {
        without = effectiveRow(path, idx.rows, idx.rules).data;
      } finally {
        idx.rows.set(path, row);
      }
      if (canon(without) === whole) {
        const from =
          eff.chain.find((p) => key in ownData(idx.rows.get(p)?.raw ?? {})) ??
          "?";
        out.push({
          row: path,
          file: row.file,
          key,
          reason: "inherited",
          detail: from,
        });
        continue;
      }
      // 3. The engine default, where nothing above supplies the key.
      const rule = rules.get(key);
      if (
        rule?.default !== undefined &&
        !(key in without) &&
        canon(own[key]) === canon(rule.default) &&
        // …unless a raw reader reads the line and does not apply the default.
        !(eff.class && rawReaderNeeds(eff.class, key))
      ) {
        out.push({
          row: path,
          file: row.file,
          key,
          reason: "default",
          detail: JSON.stringify(rule.default),
        });
      }
    }
  }
  return out;
}

/**
 * ⭐ The classes whose every row IS its own definition (idea-rows D18; the
 * requirements: *"readings, spells, locomotion modes, modalities — each row
 * is its own definition; their fields are per-individual, and nothing is
 * inherited"*). Two readings that both exercise `awareness`, two modes at
 * the same noise level, agree because each was defined that way — never
 * because a parent is missing — so arm P skips their rows entirely. Arm D
 * still reads them (a restated default is still dead). A class list, not a
 * field list: `discipline`, `scope` and `medium` name family fields on
 * other branches, so naming them individual would hide those families.
 */
export const DEFINITION_CLASSES: readonly string[] = [
  "/lib/instrument/Reading",
  "/platform/idea/magic/Spell",
  "/platform/idea/LocomotionMode",
  "/lib/perception/Modality",
];

const definitionCache = new Map<string, boolean>();
function isDefinitionClass(cls: string | null): boolean {
  if (!cls) return false;
  let hit = definitionCache.get(cls);
  if (hit === undefined) {
    hit = extendsAny(cls, DEFINITION_CLASSES);
    definitionCache.set(cls, hit);
  }
  return hit;
}

/** Every arm-P cluster: one own-stated value on 3+ rows of one branch. */
export function pastedClusters(idx: InheritanceIndex): PastedCluster[] {
  const groups = new Map<string, PastedCluster>();

  for (const [path, row] of idx.rows) {
    const eff = effectiveRow(path, idx.rows, idx.rules);
    if (eff.error) continue;
    if (isDefinitionClass(eff.class)) continue;
    const branch = branchOf(eff.class);
    const rules = eff.class ? idx.rules(eff.class) : new Map();
    for (const [field, value] of Object.entries(ownData(row.raw))) {
      const rule = rules.get(field);
      if (INDIVIDUAL_FIELDS.has(field) || rule?.inherit === "never") continue;
      const v = canon(value);
      const id = `${branch}\u0000${field}\u0000${v}`;
      let g = groups.get(id);
      if (!g) groups.set(id, (g = { branch, field, value: v, rows: [], kinds: [] }));
      g.rows.push(path);
    }
  }
  // ⭐ A line a KIND already states is pasted from the SECOND row (the kind
  // and one ROW restating it — not another kind, which is single
  // inheritance choosing its one parent), not the third: the parent
  // exists, so the first author who copies its walls is told (D8).
  const isKind = (p: string): boolean => idx.rows.get(p)?.raw.abstract === true;
  const kindFor = (g: PastedCluster): boolean =>
    g.rows.some((k) => isKind(k) && g.rows.some((r) => !isKind(r) && kindIsFor(k, r)));
  const kept = [...groups.values()].filter(
    (g) => g.rows.length >= 3 || (g.rows.length === 2 && kindFor(g)),
  );
  for (const g of kept) {
    const named = new Set<string>();
    for (const r of g.rows) {
      if (isKind(r)) continue;
      for (const k of kindsStating(idx, g.branch, g.field, g.value, r)) named.add(k);
    }
    g.kinds = [...named].sort();
  }
  return kept
    .sort(
      (a, b) => b.rows.length - a.rows.length || a.field.localeCompare(b.field),
    );
}

/** Lines in clusters, per branch. */
export function pastedLines(idx: InheritanceIndex): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of pastedClusters(idx))
    out.set(c.branch, (out.get(c.branch) ?? 0) + c.rows.length);
  return out;
}

const REASON_TEXT: Record<DeadReason, (d: string) => string> = {
  class: (d) => `restates its parent's class ${d}`,
  inherited: (d) => `restates what it inherits from ${d}`,
  default: (d) => `states the engine default (${d})`,
};

export function describeDead(
  d: DeadLine,
  root: string = process.cwd(),
): string {
  const where = d.key === "class" ? "class" : `data.${d.key}`;
  return (
    `${relative(root, d.file)}: ${where} — ${REASON_TEXT[d.reason](d.detail)}. ` +
    `Delete the line (pnpm -C packages/server lint:row-repeats --fix). ${RULE}`
  );
}

// ─── --fix: text edits ────────────────────────────────────────────────

export interface FixResult {
  text: string;
  /** Deletions a human should read: a trailing comment, or a comment above. */
  flagged: string[];
}

function lineStart(text: string, pos: number): number {
  return text.lastIndexOf("\n", pos - 1) + 1;
}

function lineEnd(text: string, pos: number): number {
  const nl = text.indexOf("\n", pos);
  return nl < 0 ? text.length : nl + 1;
}

/**
 * Delete `keys` from a row's `data:` (and its top-level `class:` when
 * `dropClass`), cutting whole lines. Throws — leaving nothing changed —
 * when the re-parse is not exactly the old parse minus those keys.
 */
export function fixText(
  text: string,
  keys: readonly string[],
  dropClass: boolean,
): FixResult {
  const before = YAML.parse(text) as Record<string, unknown>;
  const doc = YAML.parseDocument(text);
  const cuts: Array<[number, number, string]> = [];
  const flagged: string[] = [];
  const top = doc.contents;
  if (!YAML.isMap(top)) throw new Error("not a mapping");

  const cutPair = (pair: YAML.Pair, label: string): void => {
    const k = pair.key as YAML.Node;
    const v = pair.value as YAML.Node | null;
    const start = lineStart(text, k.range![0]);
    const last =
      v && v.range ? Math.max(v.range[1] - 1, k.range![1]) : k.range![1];
    let end = lineEnd(text, last);
    // A trailing comment on the value's last line belongs to the line.
    const lastLine = text.slice(lineStart(text, last), end);
    if (/\s#/.test(lastLine.replace(/(["']).*?\1/g, "")))
      flagged.push(`${label}: trailing comment cut`);
    const prev = text.slice(lineStart(text, start - 1), start);
    if (start > 0 && /^\s*#/.test(prev))
      flagged.push(`${label}: comment above kept`);
    // A block scalar's range can stop short of its last line; end at the
    // next line indented no deeper than the key.
    const indent = start === k.range![0] ? 0 : k.range![0] - start;
    while (end < text.length) {
      const nextEnd = lineEnd(text, end);
      const next = text.slice(end, nextEnd);
      const lead = next.length - next.trimStart().length;
      if (next.trim() === "" || lead > indent) {
        if (
          next.trim() === "" &&
          !(
            v &&
            YAML.isScalar(v) &&
            /^[|>]/.test(text.slice(v.range![0], v.range![0] + 1))
          )
        )
          break;
        end = nextEnd;
        continue;
      }
      break;
    }
    cuts.push([start, end, label]);
  };

  if (dropClass) {
    const pair = top.items.find(
      (p) => YAML.isScalar(p.key) && p.key.value === "class",
    );
    if (pair) cutPair(pair, "class");
  }
  const dataPair = top.items.find(
    (p) => YAML.isScalar(p.key) && p.key.value === "data",
  );
  const dataMap =
    dataPair && YAML.isMap(dataPair.value) ? dataPair.value : null;
  const want = new Set(keys);
  if (want.size > 0) {
    if (!dataMap) throw new Error("no data map");
    const remaining = dataMap.items.filter(
      (p) => !(YAML.isScalar(p.key) && want.has(String(p.key.value))),
    );
    if (remaining.length === 0) cutPair(dataPair!, "data");
    else {
      for (const p of dataMap.items) {
        if (YAML.isScalar(p.key) && want.has(String(p.key.value))) {
          cutPair(p, `data.${String(p.key.value)}`);
        }
      }
    }
  }
  cuts.sort((a, b) => b[0] - a[0]);
  let out = text;
  for (const [s, e] of cuts) out = out.slice(0, s) + out.slice(e);

  const after = YAML.parse(out) as Record<string, unknown>;
  const expected: Record<string, unknown> = { ...before };
  if (dropClass) delete expected.class;
  if (want.size > 0) {
    const d = { ...(before.data as Record<string, unknown>) };
    for (const k of want) delete d[k];
    if (Object.keys(d).length === 0) delete expected.data;
    else expected.data = d;
  }
  if (canon(after) !== canon(expected)) {
    throw new Error(`re-parse differs after cutting ${[...want].join(", ")}`);
  }
  return { text: out, flagged };
}

// ─── the run ───────────────────────────────────────────────────────────

/** Add every yaml under `dir` as a planted row (`--also`). */
export function plant(idx: InheritanceIndex, dir: string): void {
  if (!existsSync(dir)) throw new Error(`--also: no directory ${dir}`);
  for (const file of walkYamlFiles(dir)) {
    const rel = relative(dir, file).split("\\").join("/");
    const path = "/" + rel.replace(/\.yaml$/, "");
    const raw = YAML.parse(readFileSync(file, "utf8")) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    idx.rows.set(path, {
      file,
      path,
      pack: "(planted)",
      raw: raw as Record<string, unknown>,
    });
    idx.byFile.set(file, path);
  }
}

function runFix(): void {
  for (let pass = 1; pass <= 6; pass++) {
    const idx = inheritanceIndex();
    const dead = deadLines(idx);
    if (dead.length === 0) {
      console.log(`${GATE} --fix: arm D is 0 after ${pass - 1} pass(es).`);
      return;
    }
    const byFile = new Map<string, DeadLine[]>();
    for (const d of dead)
      byFile.set(d.file, [...(byFile.get(d.file) ?? []), d]);
    let n = 0;
    for (const [file, ds] of byFile) {
      const text = readFileSync(file, "utf8");
      const keys = ds.filter((d) => d.key !== "class").map((d) => d.key);
      const res = fixText(
        text,
        keys,
        ds.some((d) => d.key === "class"),
      );
      writeFileSync(file, res.text);
      n += ds.length;
      for (const f of res.flagged)
        console.log(`  ⚠ ${relative(process.cwd(), file)} ${f}`);
    }
    console.log(
      `${GATE} --fix: pass ${pass} deleted ${n} line(s) in ${byFile.size} file(s).`,
    );
  }
  throw new Error(`${GATE} --fix: arm D did not reach 0 in six passes`);
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
  if (argv.includes("--fix")) {
    runFix();
    return 0;
  }
  const idx = inheritanceIndex();
  const alsoAt = argv.indexOf("--also");
  if (alsoAt >= 0) {
    const dir = argv[alsoAt + 1];
    if (!dir) throw new Error("--also needs a directory");
    plant(idx, resolve(dir));
  }
  let ok = true;

  const dead = deadLines(idx);
  ok =
    ratchet(
      GATE,
      "arm D — dead lines",
      dead.length,
      0, // ⭐ no ceiling: any dead line fails (agent-rows W1)
      dead.map((d) => describeDead(d)),
      "A dead line restates what the row already gets. " + RULE,
    ) && ok;

  const clusters = pastedClusters(idx);
  const counts = pastedLines(idx);
  for (const [branch, ceiling] of Object.entries(PASTED_CEILINGS)) {
    const count = counts.get(branch) ?? 0;
    const mine = clusters.filter((c) => c.branch === branch);
    if (ceiling === null) {
      console.log(
        `${GATE}: arm P — ${branch} pasted lines ${count} in ${mine.length} cluster(s) (measured, not armed)`,
      );
      continue;
    }
    const findings = mine.map(
      (c) =>
        `${c.rows.length} rows state ${c.field}: ${c.value.length > 70 ? c.value.slice(0, 67) + "..." : c.value} — ${c.rows.join(", ")}` +
        (c.kinds.length ? ` — extend ${c.kinds.map((k) => `\`${k}\``).join(" or ")}` : ""),
    );
    ok =
      ratchet(
        GATE,
        `arm P — ${branch} pasted lines`,
        count,
        ceiling,
        findings,
        "The same line on three or more rows wants a parent — on two, when a " +
          "kind already states it: extend the kind named, or make one. If the field is who this one is, it " +
          "belongs in INDIVIDUAL_FIELDS (scripts/check-row-repeats.ts). " +
          RULE,
      ) && ok;
  }
  return ok ? 0 : 1;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.exit(main());
}
