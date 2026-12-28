/**
 * Species — the base every kind of body is (species build, plan D2).
 *
 * ⭐⭐ **A species has exactly the capabilities its kind of body has**
 * (the material decomposition's pattern, race.md § Material substrate).
 * This base carries only what a plant, a fungus, an animal and a construct
 * can EACH state: its names and forms, its body plan and how its body
 * differs, its place in the tree, its default material, its life (states, span,
 * curve, mass, stature), how it reproduces, what it eats, what holds it up
 * past the square-cube limits, and the gated mixins it confers. Everything
 * else is a **capability** in `lib/species/` (`Personhood`, `Sentience`,
 * `Mind`, `Senses`, `Sleep`, `Tractability`, `Habitat`, `Physiology`,
 * `Phenology`, `NaturalWeapons`, `Gait`) that a species CLASS in
 * `platform/idea/species/` composes.
 *
 * ⛔ **Nothing instances this base** — no row names it (`lint:instanceable`;
 * every species row's class is one in `platform/idea/species/`). A consumer
 * never narrows on a species class: it asks `MixinApi.has<Capability>`
 * (`lint:species-classes` arm a). Absent is absent: a species without a
 * capability has no such field, and no row authors one as "not applicable".
 *
 * **Cross-references** (LOCKED — see implementation plan):
 *   - `_bodyPlanPath` → BodyPlan singleton
 *   - `clade` → the species' nearest rung (`Clade`) — a kingdom by default,
 *     stated by the family kinds (`kind/animate` · `plant` · `fungus`), a
 *     family or genus where a row names one (species W5, D11); its folder
 *     decides nothing (idea-rows D8). The kingdom is the chain's root.
 *   - `_defaultMaterialPath` → bulk Material for a default member
 *
 * Each persists as a path string; the getter resolves on each call via
 * `StuffApi.findByTemplatePath`. No instance caching, no marshaller —
 * HMR-safe by construction.
 *
 * Singleton-by-templatePath: every `/stuff/idea/species/.../<species>`
 * template resolves to one instance via `StuffApi.singleton(path)`.
 */

import type { Body, BodyDelta } from './Body';
import { Idea } from '../stuff/Idea';
import { SingletonMixin } from '../stuff/Singleton';
import { VisibleMixin } from '../description/Visible';
import { FieldMarkedMixin } from './FieldMarked';
import { GrammarApi } from '../../api/grammar';
import type { NounPhrase } from '../description/NounPhrase';
import { StuffApi } from '../../api/stuff';
import type BodyPlan from '../../platform/idea/species/BodyPlan';
import Clade from '../../platform/idea/species/Clade';
import type { Stuff } from '../stuff/Stuff';
import type Material from '../material/Material';
import type { FieldMeta } from '../mixin';
import { FOOT_SHARE, KindMeasures, Said } from './Inheritance';
import type { IllustrationSubject } from '../media/Illustration';
import type { AnyActRefusal } from '../craft/ActPlan';
import { SpeciesApi } from '../../api/species';

import type { BoundaryRole } from '../security/BoundaryRole';
import { MaterialApi } from '../../api/material';
import type { HandlingRange } from './Tractability';

/**
 * ⭐ One line to dress (organism-biology D5): a row the body's materials
 * came off as, what it CLAIMS (a cut its muscles; any other row the
 * materials that named it), how many parts carry it, and its piece size.
 */
export interface DressLine {
  row: string;
  claims: readonly string[];
  /** The present parts carrying the claim — the floor on the piece count. */
  parts: number;
  /** One piece's size (a cut row's `portionKg`), or null. */
  portionKg: number | null;
  /** Does condition scale it? A hide and a skeleton are the size the animal IS. */
  conditioned: boolean;
  /** A coat's own mass, kg (`Body.coatMassKg`) — it has depth, not a tissue share. Kept at any weight. */
  coatKg?: number;
}

/**
 * One line of a dressed-out carcass: what to clone, how many, and what
 * each piece weighs. `null` mass = the counted shape — the caller clones
 * `units` of it and leaves the row's own mass alone.
 */
export interface DressedLine {
  /** Template path of the Provision to clone. */
  cut: string;
  /** How many pieces. At least 1 whenever the line yields anything. */
  units: number;
  /** Kilograms per piece, or `null` for a counted line. */
  kgEach: number | null;
  /**
   * ⭐ The tissues this line took off the carcass, so the caller can mark
   * them as gone. Empty for a line that claims none (a hide, the offal) —
   * those are taken once and tracked by the line rather than the tissue.
   */
  tissues: readonly string[];
}

/**
 * ⭐ **The dressing percentage, and it is the shipped curve.** Lifted
 * verbatim out of `trade-ranching`'s retired `ButcherController`, where
 * it was a module constant beside a hardcoded yield table: *a beast in
 * poor flesh is bone and hide and not much else.* `flesh` runs `[0,100]`
 * and sits at 55 for an unremarkable animal, so an unremarkable animal
 * dresses at ~0.83 and a finished one at ~1.0.
 *
 * It lives here rather than in a controller because it is a fact about
 * carcasses, and because both the kitchen and anything else that ever
 * weighs a dead animal must agree about it.
 */
function finishFactor(fleshPct: number): number {
  const v = 0.55 + (fleshPct - 30) / 90;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * ⭐⭐ **The maturation curve — how long this species takes to become
 * itself** (farmstead D23).
 *
 * `Organism.age` and `lifecycleState` have been persistent fields with
 * **no driver** since the race build: `setAge` had zero non-test callers
 * and the age curve was a comment. This is the shape that driver walks.
 *
 * ## ⚠ Compress the absolute scale; preserve the inter-species RATIOS
 *
 * A true cattle generation interval — two and a half years — is 900 game
 * days, about seven real months on the one clock.
 * The term that makes animal breeding interesting is the term that would
 * make it unplayable. So the numbers here are compressed, and what is
 * held exactly is the *proportion between species*: what teaches
 * `R = h²·S / L` is that **sheep improve faster than cattle because
 * their generation interval is shorter**, and that survives compression
 * intact.
 *
 * Every figure is per-species authored and none is hardcoded anywhere.
 */
/**
 * What a newborn weighs as a fraction of its grown self.
 *
 * ⭐ One number for every species on purpose: across mammals and birds a
 * neonate runs a few per cent of adult mass and the spread between a
 * lamb and a calf is far smaller than the spread in what they grow INTO
 * — which the species' own `adultMass` already carries. A per-species
 * birth weight would be a second authored number saying almost the same
 * thing.
 */
const BIRTH_MASS_FRACTION = 0.07;

/**
 * ⭐ The von Bertalanffy constants (organism-biology D8), derived — no row
 * authors them. The raw curve reaches 95 % of its asymptote at `matureAt`
 * (`k·matureAt = GROWTH_K_T`), and `b` puts the NORMALIZED curve (raw over
 * raw-at-maturity) at {@link BIRTH_MASS_FRACTION} at birth:
 * `(1 − b)³ / 0.95 = 0.07` and `b·e^(−kT) = 1 − 0.95^(1/3)`.
 */
const GROWTH_B = 1 - Math.cbrt(BIRTH_MASS_FRACTION * 0.95);
const GROWTH_K_T = Math.log(GROWTH_B / (1 - Math.cbrt(0.95)));

export interface AgeCurveSpec {
  /** Game-days from birth to weaning — off the mother, on solid feed. */
  weanedAt: number;
  /** Game-days to breeding age. ⭐ The generation interval's numerator. */
  matureAt: number;
  /** Game-days at which the animal is past its best. */
  agedAt: number;
  /** Game-days at which it is at the end of its life. */
  senescentAt: number;
}

/**
 * ⭐⭐ **One tap — a renewable product, and how it FAILS** (farmstead
 * D25, D93).
 *
 * Three renewable products, three genuine consequences, and no invented
 * punishments. The behaviour is the whole spec:
 *
 * | | behaviour | neglect |
 * |---|---|---|
 * | **milk** | `expire` — taken twice a **game** day | she **dries off** for that lactation. ⚠ A large **slope**, not a cliff: the next lactation is unaffected |
 * | **eggs** | `accrue` — collect whenever | they **spoil** in the nest past what a clutch will hold |
 * | **wool** | `continuous` — grows, harvested once | a worse fleece, and a hot sheep |
 *
 * ⭐ **Accrual for the on-ramp, expiry for the committed** (D93). The
 * forgiving end of the roster accrues and expiry is what you take on
 * when you commit — which is why hens are the on-ramp and a dairy cow is
 * a tyrant, and why that is a choice a player makes honestly rather than
 * a gate.
 *
 * ⚠⚠ **A tap fills from the PRODUCTION SLICE of the energy budget** and
 * mints nothing. Copy `Stock`'s reset *sweep*; never its `par`
 * semantics, which is a faucet shape and would make matter from nothing.
 *
 * ## ⭐⭐⭐ The feedback law — what the taps build found (2026-09-30)
 *
 * The three behaviours say what NEGLECT costs. They do not say the thing
 * that actually distinguishes these products, which is **whether the act
 * of taking feeds back on the RATE**:
 *
 * | | does the take change the rate? | the judgment that follows |
 * |---|---|---|
 * | **milk** | ⭐ **yes, directly** — lactation is demand-driven, so removal stimulates synthesis and residual suppresses it | ⚠ and therefore **nothing to decide at the act**: a take always empties her. The trade is **attendance against her rate** — i.e. labour — which is why the relief is milk's whole answer, and why milk adds no field here |
 * | **eggs** | ⭐ **yes, through a state the act PREVENTS** — a hen is an indeterminate layer, so a clutch left standing makes her brood and stop | the choice is *take the clutch or let her sit on it* |
 * | **wool · honey · sap** | **no** | nothing to decide at the act; what varies is the QUALITY the year put in, read at the take |
 *
 * ⚠ An earlier draft of this design asserted the opposite — that all
 * three were one mechanism with different dials ("make it work like
 * honey"). They are not, and the biology is what says so. The fields
 * below exist because of that table, and each one is read by exactly
 * one behaviour.
 */
export interface TapSpec {
  /** What comes out — the key the verbs and the register speak. */
  key: string;
  /** The row a take mints. */
  yieldRow: string;
  /** Units per GAME day at full production (D89 — never "daily"). */
  perGameDay: number;
  /** How it behaves when nobody comes. */
  behaviour: 'accrue' | 'expire' | 'continuous';
  /**
   * Game-days after which an untaken `expire` tap gives up for the
   * season, or an `accrue` tap starts losing what is standing.
   */
  windowDays: number;
  /**
   * ⭐ **When the tap is OPEN at all.** Absent means
   * `{kind: 'always'}` — a legal opener, and what every shipped row
   * meant before this field existed. A closed window stops the fill;
   * ⚠ it never discards what is already standing, and it is never a
   * failure (see `TapClosedReason`).
   */
  window?: TapWindowSpec;
  /**
   * ⭐⭐ **The condition the body must carry for this tap to run**
   * (organism-biology D9) — `/platform/idea/Condition/reproduction/
   * lactating` on an udder, `…/laying` on an oviduct. ONE schedule says a
   * body is in milk: the species' phenology (or the freshening act) brings
   * the condition on, and the tap reads it. Shut: `not-lactating` /
   * `not-laying`. (The `photoperiod` and `event` window kinds it replaced
   * are gone.)
   */
  activeIn?: string;
  /**
   * What a take produces, and therefore **whether a vessel is needed** —
   * derived from the shape, never a second flag.
   *
   * - `mass` (the default) — one object, its mass set from the units.
   * - `volume` — litres poured into a bound vessel; the take refuses
   *   without one. ⚠ For a `volume` tap `yieldRow` names the
   *   **material**, not a thing row: the vessel is the object.
   * - `count` — `floor(standing)` clones of `yieldRow`, the fraction
   *   left standing. The Rob frame precedent.
   */
  yieldShape?: 'mass' | 'volume' | 'count';
  /**
   * ⭐ The tool capability that OPENS the tap (paint build D17): an auger
   * bores a maple (`boring`, the default — every row before this field), a
   * blade cuts the face of a pine for its gum (`cutting`). The tree reads
   * it; the refusal names the tool.
   */
  instrument?: string;
  /**
   * ⭐ A ceiling on a `continuous` tap's standing. Past it the growth is
   * simply lost (a fleece that has shed), and `look` says so. Absent
   * means unbounded, which is what wool meant before the cap existed.
   */
  capUnits?: number;
  /**
   * ⭐ **Eggs only, and the whole of the clutch choice.** Game-days a
   * full `accrue` tap may sit at its ceiling before the bird goes
   * broody: accrual stops, the window answers `brooding`, and taking the
   * clutch clears it. Absent means the tap never broods — honey authors
   * none and is unaffected.
   */
  broodAfterDays?: number;
  /**
   * How long the take itself occupies the hands, in real milliseconds.
   * Absent means by shape (see `TapActController`). ⚠ `0` is a
   * meaningful value — an instant take.
   */
  takeMs?: number;
  /**
   * ⭐ Game-days a dried-off `expire` tap RESTS before it may come back
   * (dairy D12) — a cow's dry period. Absent ⇒ no rest modelled.
   */
  restDays?: number;
}

/**
 * ⭐⭐ **When a tap is open** — declared data, evaluated by
 * `ProducingMixin`, so a new season is a row and not a code path.
 *
 * ⚠ The tri-state rule: a term this world does not model yet reads as
 * OPEN rather than closed. A birch whose host answers no temperature is
 * gated by daylength alone — not silently dead.
 */
export type TapWindowSpec =
  /** Always open. The default when `window` is absent. */
  | { kind: 'always' }
  /** The HOST answers — a hive's forage radius. `biomeWindowOpen`. */
  | { kind: 'biome' }
  /**
   * Daylength AND the host's own temperature — the sap opener. ⭐
   * `rising` discriminates spring from autumn, which cross the same
   * daylength band and are not the same season for a tree.
   */
  | {
      kind: 'weather';
      daylightFrom: number;
      daylightTo: number;
      rising?: boolean;
      minK: number;
      maxK: number;
    }
  /**
   * ⭐ **The sugar maple's opener** (the climate build): open iff the AIR
   * at the host's place crossed `freezeK` (default 273.15) both ways over
   * the last game day — frozen at night, thawed by day. That cycle is
   * what drives sap in a real maple: ice forming and melting in the
   * xylem. Read from the climate's daily range at the host's site, never
   * the host's own cached temperature (a tree's xylem follows the air).
   * The daylength band and `rising` are optional and behave as in
   * `weather`. Shut: `cold` (it never thawed), `warm` (it never froze).
   */
  | {
      kind: 'freeze-thaw';
      freezeK?: number;
      daylightFrom?: number;
      daylightTo?: number;
      rising?: boolean;
    };

/**
 * Why a tap is shut. ⭐ **None of these is a failure** — the first four
 * are the calendar and the weather, `dried-off` is a consequence already
 * spent, and `brooding` is a bird's own decision. The controller notes
 * them as information, never in the rejected voice.
 */
export type TapClosedReason =
  | 'before-season'
  | 'after-season'
  | 'cold'
  | 'warm'
  | 'dried-off'
  | 'brooding'
  | 'no-forage'
  /** ⭐ The body does not carry the tap's `activeIn` condition (D9): not in milk. */
  | 'not-lactating'
  /** ⭐ …nor in lay. */
  | 'not-laying'
  /**
   * ⭐ Not a season at all (dairy D12): the tap is the other sex's. Never
   * answered by `tapWindow` — `planTap` asks it first, so the host's own
   * voice can say *a bull does not milk*.
   */
  | 'wrong-sex';

/** The life stages the curve resolves into, young to old. */
export const LIFE_STAGES = [
  'newborn',
  'juvenile',
  'adult',
  'aged',
  // ⭐ `senescent` closes a curve that has always had four points and
  // only ever reported three: `AgeCurveSpec.senescentAt` shipped with
  // the curve, five species rows author it, and nothing in the tree ever
  // read it. An animal past this point is at the end of its life — which
  // is a thing a keeper can SEE before it is a thing that happens.
  'senescent',
] as const;

export type LifeStage = (typeof LIFE_STAGES)[number];

/**
 * ⭐ Which form of a species one body is (organism-biology D8): its sex and
 * its life stage. The key every variant-aware read takes — `bodyFor`,
 * `getCommonNames`, the handling dials, `massAt`. Absent members mean
 * *the species' own*, so `{}` is the plan's body with the species' words.
 */
export interface BodyVariant {
  sex?: string | null;
  stage?: LifeStage | null;
  /**
   * ⭐ Castrated before maturity (D8, W7) — derived on the body (male, its
   * gonads lost before `matureAt`), never authored: a steer, an ox.
   */
  neutered?: boolean;
}

/**
 * ⭐ How one form of a species differs from the species (D8): it overrides
 * the species' own fields BY THEIR OWN NAMES — so no reader learns a second
 * vocabulary — and changes the body.
 */
export interface VariantSpec {
  /** Words this form answers to, most specific first (`bull`, `calf`). */
  commonNames?: string[];
  /** This form's own biddability (an ox is steadier than a bull). */
  biddability?: number;
  /** This form's own handling range. */
  handlingRange?: HandlingRange;
  /** This form's adult mass as a factor of the species' (a bull outweighs a cow). */
  massFactor?: number;
  /** Modules this form adds and scales on the plan (an udder; a calf's big head). */
  body?: BodyDelta;
}

/**
 * The neutered form (D8, W7): a male's form overridden once more, its own
 * words by life stage (a steer grows into an ox), its sex form's words
 * replaced rather than added to (an ox is not a bull).
 */
export interface NeuteredSpec extends VariantSpec {
  stage?: Partial<Record<LifeStage, VariantSpec>>;
}

/**
 * ⭐⭐ One stage of a species that changes its body (organism-biology D10):
 * the plan the stage is built on, and its mass as a factor of the curve's
 * (≤ 1 across a change — mass is never created). A tadpole, a froglet, a
 * frog; a larva, a pupa, a moth. The stage's names are
 * `variants.stage.<stage>.commonNames` (D8).
 */
export interface DevelopmentStage {
  plan: string;
  massFactor?: number;
}

/** A species' forms: by sex, castration, and life stage. */
export interface SpeciesVariants {
  sex?: Record<string, VariantSpec>;
  neutered?: NeuteredSpec;
  stage?: Partial<Record<LifeStage, VariantSpec>>;
}
export default class Species extends VisibleMixin(
  SingletonMixin(
    // ⭐⭐ **NOT `PropertiedMixin`, and it was here until the base-class
    // narrowing (2026-09-30).** `Propertied` is a per-INSTANCE bag of
    // runtime state — a quest flag, a buff, a circle membership — and this
    // class is a `Singleton`: one instance for the whole world, shared by
    // every holder of the thing it describes. A prop set on `oak` would be
    // a prop on every oak there has ever been, which is not a per-instance
    // store; it is a global with extra steps.
    //
    // ⭐ The tell was already written down. `race.md:280-290` records that
    // it was composed for *"per-material damage resistance as
    // content-defined prop keys … accessors removed until combat lands"* —
    // and when combat landed, materials-response shipped resistance as
    // FIRST-CLASS FIELDS instead. The mixin outlived the design that asked
    // for it by two builds.
    //
    // ⚠ Verified empty, not merely unauthored: every `setProp` / `getProp`
    // / `initProp` / `maskProp` receiver in the tree is a person
    // (`BankingLogic`), an actor (`Climbable`/`Flyable`/`Swimmable`), a
    // slot occupant (`Drivable`) or `EventRegistry` itself. None is a
    // reference singleton.
    FieldMarkedMixin(Idea),
  ),
) {
  /**
   * a body must be able to read its own species or it is not animate.
   *
   * See `lib/security/BoundaryRole.ts` — this replaces a
   * hand-maintained list in `api/security.ts` /
   * `BootstrapManager`, and `lint:boundary-roles` holds the
   * `commons` census at its measured ceiling.
   */
  static boundaryRole: BoundaryRole = 'commons';

  /** Latin binomial nomenclature (e.g. `'Homo sapiens'`). */
  protected binomial: string = '';

  /** Vernacular synonyms (e.g. `['human', 'man']`). */
  protected commonNames: string[] = [];

  /**
   * ⭐ This species' forms (organism-biology D8): what a male, a female, a
   * newborn is called, how it handles, what it weighs, how its body
   * differs. Words under one sex are that sex's alone — a cow is not a
   * bull, and `milk bull` must not find her — which retired `maleNames`.
   */
  protected variants: SpeciesVariants = {};

  /** One `Body` per variant key, built on first read; reset when the plan's body changes. */
  private bodies: { of: Body | null; byKey: Map<string, Body> } = { of: null, byKey: new Map() };

  /** ⭐ Its development (D10): a stage that changes the body names its own plan. */
  protected development: Partial<Record<LifeStage, DevelopmentStage>> = {};

  /** Path to the BodyPlan singleton. */
  public _bodyPlanPath: string | null = null;

  /**
   * ⭐ The path of this species' nearest **rung** (`Clade`) — the kingdom
   * by default, stated by the family kind every species extends
   * (`kind/animate`, `kind/plant`, `kind/fungus`), or a family a row names
   * (`…/carnivora/felidae`) (species W5, D11). Its folder decides nothing
   * (idea-rows D8). A path, not a word: the Clade is a constituent and
   * loads with the species — and its parents with it — loud when cold.
   * `getKingdom` walks it; the rung read climbs it.
   */
  protected clade: string | null = null;

  /**
   * Path to the default bulk Material for a member of this species.
   * v1 sufficient: a Tangible Stuff cloned from a species template can
   * stamp itself with this Material at clone-time. (Tissue / per-Detail
   * authoring is deferred.)
   */
  public _defaultMaterialPath: string | null = null;

  /**
   * Lifecycle states this species recognizes. Animalia: typically
   * `['alive', 'dead', 'undead']`. Constructa:
   * `['powered', 'unpowered', 'destroyed']`. Plantae: `['alive', 'dead']`.
   * Drives `OrganismMixin.setLifecycleState`'s validity (when validation
   * lands; v1 accepts any string per slate).
   */
  protected lifecycleStates: string[] = [];

  /**
   * `'xy'`, `'zw'`, `'environmental'`, `'haplodiploid'`,
   * `'hermaphroditic-simultaneous'`, `'hermaphroditic-sequential'`,
   * `'dioecious'`, `'monoecious'`, `'none'`. `OrganismMixin`'s sex surface
   * looks up the valid sex set from this field.
   */
  protected sexDeterminationSystem: string = '';

  /**
   * `'sexual'`, `'parthenogenetic'`, `'asexual'`,
   * `'hermaphroditic-self'`, `'manufactured'`, `'spawned'`, `'none'`.
   * v1 has no consumer; the field is authored for completeness so
   * future breeding/genetics work has data to draw on.
   */
  protected reproductiveMode: string = 'sexual';

  /** Lifespan band (years). v1 is descriptive only. */
  protected lifespanMin: number = 0;
  protected lifespanMax: number = 0;

  /**
   * ⭐⭐ **What a grown one of these weighs, in kg** — the species'
   * answer, and the one the body plan cannot give.
   *
   * `BodyPlan.baseMass` is a body-SHAPE default: every quadruped shares
   * it, so it cannot tell a cow from a collie, and a plan authoring none
   * leaves the body at **zero** — which is what `quadruped` and `avian`
   * both did until 2026-09-06, so every four-legged and every winged
   * animal in the realm massed nothing. Three subsystems read that
   * number (encumbrance for carry capacity, metabolism for the Kleiber
   * basal drain, thermal for thermal mass) and a fourth found it:
   * butchering a drafted beast handed back nothing at all, because every
   * cut of zero rounds to nothing.
   *
   * `0` means *this species does not say*, and the body plan's default
   * stands — so authoring it is an improvement, never a requirement.
   *
   * ⚠ It is the ADULT mass. What an animal weighs today is
   * {@link massAt}, which walks it up the maturation curve.
   */
  protected adultMass: number = 0;

  /**
   * The maturation curve (D23), or `null` for a species nobody has
   * timed. ⚠ `null` is the ordinary case and means *this species does
   * not age in this game*, which is not the same as *it ages instantly*
   * — the driver reads it and does nothing.
   */
  protected ageCurve: AgeCurveSpec | null = null;

  /**
   * ⭐ How this species' body differs from its plan, for every form
   * (organism-biology D1): modules it adds (a tree's sapwood, a sheep's
   * fleece, a bee's crop) and instances it scales. Applied before a
   * form's own. Absent on most rows: the plan's body is the species'.
   */
  protected body: BodyDelta | null = null;

  /**
   * ⭐ What holds this body up where the square-cube law would not
   * (organism-biology D12): `[{ limit, by }]` — a whale's water, a dragon's
   * magic. Read by `lint:scaling` (a species over a limit must say) and the
   * dossier; never a runtime refusal.
   */
  protected pays: { limit: string; by: string }[] = [];

  /**
   * `'diurnal'`, `'nocturnal'`, `'crepuscular'`, `'cathemeral'`,
   * `'aperiodic'`. Read by the sleep drain and `SleepHabit` (organism-sleep D7).
   */
  protected circadianBand: string = '';

  /**
   * Optional dietary tag (`'carnivore'`, `'herbivore'`, `'omnivore'`,
   * `'photosynthesis'`). v1 has no consumer (DietApi deferred).
   */
  protected diet: string | null = null;

  /**
   * Gated mixins this species **intrinsically confers** (activates) —
   * the *innate* leg of conferral, the mirror of `AugmentMixin.confers()`.
   * `getActiveMixins` / `collectAugmentConferralNames` union these names
   * with the actor's slot-augment conferrals, so a gated mixin is active
   * when composed AND (an augment confers it OR the species confers it).
   * A born-attuned species declares `['AetherMixin']`, giving attunement
   * with no implant — the same innate⊕acquired union the sensorium does
   * for bodyplan senses and `defaultModeFor` does for locomotion.
   *
   * **Scope**: this *activates a gated mixin already composed on the
   * shared `Creature`/`Avatar` class* — it cannot compose a new mixin
   * onto an instance (the compose-everything-gated vs. per-species-
   * subclass question is deferred; nothing needs it yet).
   *
   * Home is `Species`, not `BodyPlan` — a capability divergence among
   * species sharing a body plan.
   */
  protected innateMixins: string[] = [];

  /**
   * This species' typical adult **stature** in metres, overriding the
   * plan's {@link BodyPlan.baseStature}. `0` = inherit the plan.
   *
   * With mass it yields the ponderal index a garment is cut to
   * (`√(mass / stature)`), so it is the linear half of the fit
   * measurement rather than a cosmetic height.
   *
   * ⭐ Read the two together and the fiction falls out of the
   * arithmetic instead of being asserted: the gnome has the lowest
   * girth of anyone (*wiry*), the halfling carries near-human girth at
   * 60% of the height (*fond of a good meal*), and the dwarf is
   * third-shortest and fifth-heaviest (*stone-sturdy and stout*).
   */
  protected stature: number = 0;

  static fieldMeta: FieldMeta = {
    // ── What a field guide prints ──
    binomial: { persistent: true },
    stature: { persistent: true, authorable: true },
    commonNames: { persistent: true },
    variants: { persistent: true },
    _bodyPlanPath: { persistent: true, ref: 'identity:constituent' },
    development: { persistent: true, authorable: true },
    clade: { persistent: true, ref: 'identity:constituent' },
    _defaultMaterialPath: { persistent: true, ref: 'identity:constituent' },
    lifecycleStates: { persistent: true },
    sexDeterminationSystem: { persistent: true },
    reproductiveMode: { persistent: true },
    // ⚠ Rows have always authored these and the applier has always
    // written them — `authorable` gates the STUDIO schema, not YAML
    // hydration. Declaring it only makes the schema honest.
    lifespanMin: { persistent: true, authorable: true },
    lifespanMax: { persistent: true, authorable: true },
    adultMass: { persistent: true, authorable: true },
    ageCurve: { persistent: true, authorable: true },
    body: { persistent: true },
    pays: { persistent: true, authorable: true },
    circadianBand: { persistent: true },
    diet: { persistent: true },
    // ── What you learn by meeting it ──
    innateMixins: { persistent: true, spoiler: 1, spoilerName: 0 },
  };
  // `shortDescription` / `longDescription` (the species' generic
  // appearance) come from VisibleMixin's own persistentFields. The
  // bespoke `defaultDescription` field was subsumed into
  // `longDescription` — Species now speaks the standard Visible
  // description interface instead of a one-off accessor.

  public getBinomial(): string { return this.binomial; }
  public setBinomial(value: string): void { this.binomial = value; }

  /**
   * Typical adult mass in kg — **the species' `adultMass`, else the plan's,
   * else 0**. The one accessor every reader goes through, so lineage can
   * later override on the individual without touching either layer.
   * ⭐ `adultMass` absorbed the old species `baseMass` (idea-rows D9): one
   * field for *what a grown one weighs*; `baseMass` is the body plan's word
   * for its shape's default.
   */
  public getBaseMass(): number {
    if (this.adultMass > 0) return this.adultMass;
    return this.getBodyPlan()?.getBaseMass() ?? 0;
  }

  /** Typical adult stature in metres — own, else the plan's, else 0. */
  public getStature(): number {
    if (this.stature > 0) return this.stature;
    return this.getBodyPlan()?.getBaseStature() ?? 0;
  }
  public setStature(value: number): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new RangeError(
        `Species.setStature: must be a finite, non-negative number, got ${value}`,
      );
    }
    this.stature = value;
    this.remeasure();
  }

  /** What {@link getMeasures} last answered; retired by {@link remeasure}. */
  private measures: KindMeasures | null = null;

  /**
   * ⭐ How this kind's members measure — the means a body is drawn round. The
   * same value until the kind is told otherwise ({@link remeasure}), or the
   * body plan it leaves its height to is.
   */
  public getMeasures(): KindMeasures {
    if (this.measures?.isCurrent() !== true) this.measures = this.measuresNow();
    return this.measures!;
  }

  /**
   * What the body plan has said of its height, for a kind that states none of
   * its own; `null` for one that does. A plan that is not here has said nothing
   * that will stand.
   */
  protected planHeight(): Said | null {
    if (this.stature > 0) return null;
    const said = this.getBodyPlan()?.getHeightSaid();
    if (said !== undefined) return said;
    const nothing = new Said();
    nothing.retire();
    return nothing;
  }

  /** The means as they stand; a kind of living things adds how they vary. */
  protected measuresNow(): KindMeasures {
    const fixed = { spread: 0, heritability: 0 };
    return new KindMeasures({ mean: this.getStature(), ...fixed }, { mean: this.getFootMean(), ...fixed, withStature: 0 }, this.planHeight());
  }

  /** ⭐ Something {@link getMeasures} is made of was set, or the kind is gone: no body goes on by the old value. */
  protected remeasure(): void {
    this.measures?.retire();
    this.measures = null;
  }

  public override onDestruct(): void {
    this.remeasure();
    super.onDestruct();
  }

  /**
   * Typical adult foot in metres — the usual share of the height, unless the
   * kind states its own (`Physiology`'s `bodyLoci.foot.mean`).
   */
  public getFootMean(): number {
    return this.getStature() * FOOT_SHARE;
  }

  /**
   * ⭐ The words a body of this species answers to (D8) — with a variant,
   * its form's words first, most specific first (stage, then sex), then the
   * species' own; less any word that belongs only to the OTHER sex (a
   * word authored under `variants.sex.<other>` and not the species' own or
   * this sex's). Without a variant, the species' own words. The first is
   * what the body is called.
   */
  public getCommonNames(variant?: BodyVariant): readonly string[] {
    if (!variant) return this.commonNames;
    const forms = this.formsOf(variant).reverse();
    const words = [...forms.flatMap((f) => f.commonNames ?? []), ...this.commonNames];
    const others = new Set<string>();
    // ⭐ A neutered body is not called what an entire one is (an ox is not
    // a bull): its sex form's own words go, unless the neutered form says them.
    const neutered = variant.neutered && variant.sex ? this.variants.neutered : undefined;
    if (neutered) {
      const kept = new Set([...(neutered.commonNames ?? []), ...Object.values(neutered.stage ?? {}).flatMap((f) => f?.commonNames ?? [])]);
      for (const w of this.variants.sex?.[variant.sex!]?.commonNames ?? []) if (!kept.has(w)) others.add(w);
    }
    // A body of no recorded sex excludes nothing (as the stamp never did).
    if (variant.sex) {
      for (const [sex, spec] of Object.entries(this.variants.sex ?? {})) {
        if (sex === variant.sex) continue;
        for (const w of spec.commonNames ?? []) if (!this.ownOrSexWord(w, variant.sex)) others.add(w);
      }
    }
    return [...new Set(words)].filter((w) => !others.has(w));
  }

  /** Is `w` one of the species' own words, or one of `sex`'s? */
  private ownOrSexWord(w: string, sex: string | null | undefined): boolean {
    if (this.commonNames.includes(w)) return true;
    return !!sex && (this.variants.sex?.[sex]?.commonNames ?? []).includes(w);
  }
  /**
   * @hook ⭐ A kind's plate is drawn from its body (images W2): what it is
   * called, its body plan, its size, what a sense reads of it (its marks'
   * words) and its description. A species is the plate its members are
   * drawn FROM, so it names no kind above it.
   */
  public override illustrationSubject(): IllustrationSubject | AnyActRefusal {
    const subject = super.illustrationSubject();
    if (!subject.ok) return subject;
    const facts: Record<string, string> = {};
    const called = this.commonNames[0];
    if (called) facts.kind = called;
    const plan = this.getBodyPlan();
    if (plan) facts.body = plan.getPresentation();
    const stature = this.getStature();
    const mass = this.getBaseMass();
    if (stature > 0 || mass > 0) {
      facts.size = [stature > 0 ? `${stature} m tall` : '', mass > 0 ? `${mass} kg` : ''].filter((w) => w !== '').join(', ');
    }
    const marks = this.getMarks().map((m) => m.words);
    if (marks.length > 0) facts.marks = marks.join('; ');
    Object.assign(facts, subject.facts);
    // Drawn and titled under the name people call it (*wolf*), never its
    // hidden-kind phrase (*something*).
    return { ...subject, ...(called ? { title: called } : {}), facts };
  }

  public setCommonNames(value: string[]): void {
    this.commonNames = value;
    this.forgetTreeNode();
  }
  /** This species' forms (D8). */
  public getVariants(): SpeciesVariants { return this.variants; }

  /**
   * Name this species' forms. ⭐ Async (the `setModules` shape): every
   * module a form's body adds is ensured, so a variant's body can be built
   * on a read. A path naming no module throws (P3).
   */
  public async setVariants(value: SpeciesVariants | null): Promise<void> {
    const v = value ?? {};
    const forms = [
      ...Object.values(v.sex ?? {}),
      ...(v.neutered ? [v.neutered, ...Object.values(v.neutered.stage ?? {})] : []),
      ...Object.values(v.stage ?? {}),
    ] as VariantSpec[];
    await this.ensureDeltas(forms.map((f) => f.body));
    this.applyVariants(v);
  }

  /**
   * ⭐ Load what body deltas cite (D1, D3): every module they add, then
   * every material those modules' parts and outsides are made of, and every
   * material an integument override names — with this species as holder,
   * so a form's body never meets an unloaded tissue on a read.
   */
  private async ensureDeltas(deltas: readonly (BodyDelta | null | undefined)[]): Promise<void> {
    const catalogue = SpeciesApi.modules();
    const modulePaths = new Set(deltas.flatMap((d) => (d?.add ?? []).map((r) => r.module)));
    const modules = await Promise.all([...modulePaths].map((p) => catalogue.ensure(p)));
    const materials = new Set<string>();
    for (const m of modules) {
      for (const part of m.parts) for (const t of part.tissues) materials.add(t.tissue);
      for (const i of [m.integument, ...m.parts.map((p) => p.integument)]) {
        for (const layer of [i?.skin, i?.under, i?.coat]) if (layer) materials.add(layer.material);
      }
    }
    for (const d of deltas) {
      for (const i of Object.values(d?.integument ?? {})) {
        for (const layer of [i.skin, i.under, i.coat]) if (layer) materials.add(layer.material);
      }
    }
    const holder = this.getIdentityPath() ?? null;
    await Promise.all([...materials].map((p) => StuffApi.ensureConstituent(p, holder)));
  }

  /** Name this species' forms when the modules they add are already resident (a fixture; the setter above). */
  public applyVariants(value: SpeciesVariants | null): void {
    this.variants = value ?? {};
    this.bodies = { of: null, byKey: new Map() };
  }

  /**
   * May one of these have a body its plan does not — an adjustment of the
   * kind's own, or a form or a stage of its own? `false` for a person: every
   * one of them has the plan's body whatever their sex and age.
   */
  public shapesBodies(): boolean {
    return this.body !== null || Object.keys(this.variants).length > 0 || Object.keys(this.development).length > 0;
  }

  /**
   * The forms that apply to `variant`, least specific first: sex, the
   * neutered form (only on a body with a sex), the stage, then the neutered
   * form's own stage (a steer's adult is an ox).
   */
  public formsOf(variant: BodyVariant | undefined): VariantSpec[] {
    const out: VariantSpec[] = [];
    if (variant?.sex) {
      const s = this.variants.sex?.[variant.sex];
      if (s) out.push(s);
    }
    const neutered = variant?.neutered && variant.sex ? this.variants.neutered : undefined;
    if (neutered) out.push(neutered);
    if (variant?.stage) {
      const st = this.variants.stage?.[variant.stage];
      if (st) out.push(st);
      const ns = neutered?.stage?.[variant.stage];
      if (ns) out.push(ns);
    }
    return out;
  }




  /**
   * ⭐⭐ **The body of one of these** (organism-biology D1, S2) — the
   * plan's modules with this species' adjustments applied. Every anatomy
   * question is asked of it: which parts, what tissues as shares of the
   * whole (butchery's read), what is interior, which senses.
   *
   * With a variant (W2), its forms' body deltas apply — a calf's big head,
   * a cow's udder — memoized per sex and stage; with none, or a form that
   * changes no body, the plan's own body. `null` for a species with no
   * resolvable plan.
   */
  public bodyFor(variant?: BodyVariant): Body | null {
    const plan = this.planFor(variant?.stage ?? null);
    if (!plan) return null;
    const base = plan.getBody();
    const deltas = [this.body, ...this.formsOf(variant).map((f) => f.body)].filter((d): d is BodyDelta => !!d);
    if (deltas.length === 0) return base;
    // ⭐ Memoized against the DEFAULT plan's body (a module change resets
    // it); a stage on its own plan carries that plan in its key.
    const home = this.getBodyPlan()?.getBody() ?? base;
    if (this.bodies.of !== home) this.bodies = { of: home, byKey: new Map() };
    const key = `${plan.getTemplatePath() ?? ''}|${variant?.sex ?? ''}|${variant?.stage ?? ''}|${variant?.neutered && variant.sex ? 'n' : ''}`;
    let body = this.bodies.byKey.get(key);
    if (!body) {
      body = plan.bodyWith(deltas);
      this.bodies.byKey.set(key, body);
    }
    return body;
  }

  /**
   * ⭐⭐ **Dress a carcass out: what this species gives, at this weight,
   * in this condition.**
   *
   * The one place the arithmetic lives, and the reason the stockyard and
   * the kitchen cannot disagree about it any more — there used to be two
   * butcher verbs with two yield models, one reading a hardcoded table of
   * five fractions and one reading this field's counts, and an animal
   * gave different things depending on which you typed.
   *
   * Per line: `kg = liveKg × fraction × finish`, where `finish` is
   * {@link finishFactor} of the body's condition for a `conditioned` line
   * (the default) and 1 for one that is not (a hide, a skeleton). `units`
   * is how many pieces that mass arrives in, so each piece is `kg/units`.
   * A line with no `fraction` passes through as a count with no mass.
   *
   * ⚠ **It does not apply the butcher's skill**, deliberately: skill is
   * the hand, not the animal, and it belongs where the band is read. The
   * floor of one piece belongs there too.
   */
  public dressOut(args: {
    liveKg: number;
    fleshPct?: number;
    /** ⭐ The lines the body gave (D5) — its materials' rows, with their claims. */
    lines: readonly DressLine[];
    /** The body they came off, and the parts still on it. */
    body: Body;
    present?: (partKey: string) => boolean;
  }): DressedLine[] {
    const liveKg = Number.isFinite(args.liveKg) ? Math.max(0, args.liveKg) : 0;
    const finish = finishFactor(
      Number.isFinite(args.fleshPct ?? NaN) ? (args.fleshPct as number) : 55,
    );
    const out: DressedLine[] = [];
    for (const line of args.lines) {
      // ⭐⭐⭐ A line's share DERIVES from what it claims, over the parts
      // still on the body — never authored, never a second copy of a fact
      // the body already states.
      const share = line.claims.reduce((a, t) => a + args.body.tissueShareAmong(t, args.present), 0);
      const kg = liveKg * share * (line.conditioned ? finish : 1) + (line.coatKg ?? 0);
      // ⭐ Below five grams the line yields NOTHING — there is nothing
      // worth taking. (A crab's meat is grams; a gram of suet is not.) A
      // coat is kept at any weight: a fistful of down is a fistful.
      if (!(kg >= 0.005) && !((line.coatKg ?? 0) > 0)) continue;
      const byPortion = line.portionKg && line.portionKg > 0 ? Math.round(kg / line.portionKg) : 0;
      const units = Math.max(1, line.parts, byPortion);
      out.push({
        cut: line.row,
        units,
        // A piece that weighs anything weighs at least a gram.
        kgEach: Math.max(0.001, Math.round((kg / units) * 100) / 100),
        tissues: line.claims,
      });
    }
    return out;
  }


  public getBodyPlan(): BodyPlan | null {
    if (!this._bodyPlanPath) return null;
    return StuffApi.findByTemplatePath<BodyPlan>(this._bodyPlanPath) ?? null;
  }

  /**
   * ⭐ The plan a body at `stage` is built on (D10): the stage's own, where
   * its development names one, else the species' plan. A frog's tadpole is
   * not the frog's plan with a tail; it is the tadpole's.
   */
  public planFor(stage: LifeStage | null): BodyPlan | null {
    const own = stage ? this.development[stage]?.plan : undefined;
    if (own) return StuffApi.findByTemplatePath<BodyPlan>(own) ?? this.getBodyPlan();
    return this.getBodyPlan();
  }

  /** This species' development (D10). */
  public getDevelopment(): Partial<Record<LifeStage, DevelopmentStage>> { return { ...this.development }; }
  /**
   * Name the development. ⭐ Async: every stage's plan is ensured, with
   * this species as holder, so a body at any stage builds on a read. A
   * stage that is not a life stage, or a plan path that names no plan,
   * throws (P3).
   */
  public async setDevelopment(value: Partial<Record<LifeStage, DevelopmentStage>> | null): Promise<void> {
    const out: Partial<Record<LifeStage, DevelopmentStage>> = {};
    for (const [stage, d] of Object.entries(value ?? {})) {
      if (!(LIFE_STAGES as readonly string[]).includes(stage)) throw new TypeError(`Species.setDevelopment: '${stage}' is not a life stage`);
      if (!d || typeof d.plan !== 'string' || d.plan === '') throw new TypeError(`Species.setDevelopment: '${stage}' names no plan`);
      out[stage as LifeStage] = { plan: d.plan, ...(typeof d.massFactor === 'number' && d.massFactor > 0 ? { massFactor: d.massFactor } : {}) };
    }
    const holder = this.getIdentityPath() ?? null;
    await Promise.all(Object.values(out).map((d) => StuffApi.ensureConstituent(d!.plan, holder)));
    this.applyDevelopment(out);
  }
  /** Name the development when its plans are already resident (a fixture; the setter above). */
  public applyDevelopment(value: Partial<Record<LifeStage, DevelopmentStage>> | null): void {
    this.development = { ...(value ?? {}) };
    this.bodies = { of: null, byKey: new Map() };
  }

  public setBodyPlan(value: BodyPlan | null): void {
    this._bodyPlanPath = value?.getTemplatePath() ?? null;
    this.remeasure();
  }

  /**
   * The body-plan template path, without resolving the BodyPlan
   * instance. Useful for callers that key off the path directly
   * (e.g. `Wearable.fitsSlot` looking up `slotClaims[bodyPlanPath]`)
   * — saves the path-resolution round-trip when the BodyPlan
   * Stuff itself isn't needed.
   */
  public getBodyPlanPath(): string | null {
    return this._bodyPlanPath;
  }

  /** The nearest rung's template path, without resolving it. */
  public getCladePath(): string | null {
    return this.clade;
  }

  /**
   * ⭐ This species' nearest rung, or `null` when the path is unset or its
   * row is not resident. A typed check, never a probe: anything at the path
   * that is not a `Clade` is no rung.
   */
  public getClade(): Clade | null {
    if (!this.clade) return null;
    const found = StuffApi.findByTemplatePath<Stuff>(this.clade);
    return found instanceof Clade ? found : null;
  }

  public setClade(value: string | null): void {
    this.clade = value && value.length > 0 ? value : null;
    this.forgetTreeNode();
  }

  /**
   * ⭐ This species' kingdom — the root of its rung's chain (D11), or `null`
   * when no rung is named or the chain is not resident.
   */
  public getKingdom(): Clade | null {
    return this.getClade()?.getKingdom() ?? null;
  }

  /** The tree protocol (species W5): a species hangs from its rung. */
  protected override treeParentPath(): string | null { return this.clade; }
  protected override treeRank(): string { return 'species'; }
  /** A species is called by its first common name — *a lambret*. */
  protected override treePhrase(): NounPhrase | null {
    const common = this.commonNames[0];
    return common ? GrammarApi.phrase(common, 'indefinite') : null;
  }

  /** The kingdom's template path — `null` as {@link getKingdom}. */
  public getKingdomPath(): string | null {
    return this.getKingdom()?.getTemplatePath() ?? null;
  }

  public getDefaultMaterial(): Material | null {
    if (!this._defaultMaterialPath) return null;
    // A constituent of the species (load-on-use D2 a) — cold is loud.
    return MaterialApi.materials().need(this._defaultMaterialPath);
  }

  /** Material template path (no resolution) — mirrors `getBodyPlanPath`. */
  public getDefaultMaterialPath(): string | null {
    return this._defaultMaterialPath;
  }

  public setDefaultMaterial(value: Material | null): void {
    this._defaultMaterialPath = value?.getTemplatePath() ?? null;
  }

  public getLifecycleStates(): readonly string[] { return this.lifecycleStates; }
  public setLifecycleStates(value: string[]): void {
    this.lifecycleStates = value;
  }

  public getSexDeterminationSystem(): string {
    return this.sexDeterminationSystem;
  }
  public setSexDeterminationSystem(value: string): void {
    this.sexDeterminationSystem = value;
  }

  public getReproductiveMode(): string { return this.reproductiveMode; }
  public setReproductiveMode(value: string): void {
    this.reproductiveMode = value;
  }

  /** How this species' body differs from its plan (D1), or `null`. */
  public getBodyDelta(): BodyDelta | null { return this.body; }

  /**
   * Name how this species' body differs from its plan. Async (the
   * `setModules` shape): every module it adds is ensured, so its body can
   * be built on a read; a path naming no module throws (P3).
   */
  public async setBody(value: BodyDelta | null): Promise<void> {
    await this.ensureDeltas([value]);
    this.applyBody(value);
  }

  /** Name how this species' body differs when the modules it adds are already resident (a fixture; the setter above). */
  public applyBody(value: BodyDelta | null): void {
    this.body = value ?? null;
    this.bodies = { of: null, byKey: new Map() };
  }

  /** What pays for this body past the square-cube limits (D12). */
  public getPays(): readonly { limit: string; by: string }[] { return this.pays; }
  public setPays(value: { limit: string; by: string }[] | null): void {
    this.pays = (value ?? []).filter((p) => p && typeof p.limit === 'string' && typeof p.by === 'string');
  }


  public getAdultMass(): number { return this.adultMass; }
  public setAdultMass(value: number): void {
    this.adultMass = Number.isFinite(value) && value > 0 ? value : 0;
  }

  /**
   * ⭐ **Kilograms of dry matter one adult eats a game day** (cover build
   * D9): `0.1 × adultMass^0.75` — the metabolic-weight rule every feeding
   * standard reduces to. A 600 kg cow eats about twelve, a 60 kg ewe
   * about two and a quarter, a 2 kg hen a sixth of a kilo. A fact about a
   * body's SIZE, so no row authors it; `0` for a species with no mass.
   * Given an age, the size is the body's at that age ({@link massAt}).
   */
  public dryMatterIntakeKgPerDay(ageDays?: number): number {
    // ⭐ A calf is not a cow: with an age, the body's mass at that age.
    const m = ageDays === undefined ? this.adultMass : this.massAt(ageDays);
    return m > 0 ? 0.1 * Math.pow(m, 0.75) : 0;
  }

  /**
   * ⭐ What one of these weighs at `ageDays` — the adult mass (times the
   * form's `massFactor`: a bull outweighs a cow) walked back down the
   * growth curve, or `0` when the species does not say.
   *
   * ⭐⭐ **Von Bertalanffy** (organism-biology D8): `W∞ (1 − b·e^(−kt))³`,
   * the curve that falls out of a body that builds tissue in proportion to
   * its surface and burns it in proportion to its mass. It is fast while
   * young and slows toward its asymptote — so a half-grown animal is
   * heavier than the old straight line said, and the last stretch to full
   * size is slow. Nothing new is authored: `b` puts birth at
   * {@link BIRTH_MASS_FRACTION}, `k` comes from `matureAt`, and the curve
   * is normalized to reach the adult mass exactly at `matureAt` and stay
   * there — **an adult weighs what its row says**. With no curve authored
   * the species does not age, so the adult mass stands.
   */
  public massAt(ageDays: number, variant?: BodyVariant): number {
    let adult = this.adultMass;
    // ⭐ A stage on its own plan weighs its share of the curve (D10): a
    // tadpole is not a frog's mass with a tail.
    const stageFactor = variant?.stage ? this.development[variant.stage]?.massFactor : undefined;
    if (typeof stageFactor === 'number' && stageFactor > 0) adult *= stageFactor;
    for (const f of this.formsOf(variant)) if (typeof f.massFactor === 'number' && f.massFactor > 0) adult *= f.massFactor;
    if (adult <= 0) return 0;
    const curve = this.ageCurve;
    if (!curve || curve.matureAt <= 0) return adult;
    if (ageDays >= curve.matureAt) return adult;
    const t = Math.max(0, ageDays);
    const k = GROWTH_K_T / curve.matureAt;
    const raw = (x: number): number => Math.pow(1 - GROWTH_B * Math.exp(-k * x), 3);
    return adult * (raw(t) / raw(curve.matureAt));
  }

  public getAgeCurve(): AgeCurveSpec | null { return this.ageCurve; }
  public setAgeCurve(value: AgeCurveSpec | null): void {
    this.ageCurve = value ?? null;
  }

  /**
   * The life stage an animal of `ageDays` has reached — ⭐ derived, and
   * `null` for a species with no curve, which reads as *unmodelled* and
   * never as *newborn*.
   */
  public lifeStageAt(ageDays: number): LifeStage | null {
    const curve = this.ageCurve;
    if (!curve) return null;
    if (ageDays < curve.weanedAt) return 'newborn';
    if (ageDays < curve.matureAt) return 'juvenile';
    if (ageDays < curve.agedAt) return 'adult';
    if (ageDays < curve.senescentAt) return 'aged';
    return 'senescent';
  }

  public getLifespanMin(): number { return this.lifespanMin; }
  public setLifespanMin(value: number): void { this.lifespanMin = value; }

  public getLifespanMax(): number { return this.lifespanMax; }
  public setLifespanMax(value: number): void { this.lifespanMax = value; }

  public getCircadianBand(): string { return this.circadianBand; }
  public setCircadianBand(value: string): void { this.circadianBand = value; }

  public getDiet(): string | null { return this.diet; }
  public setDiet(value: string | null): void { this.diet = value; }

  public getInnateMixins(): readonly string[] { return this.innateMixins; }
  public setInnateMixins(value: string[]): void {
    if (!Array.isArray(value)) {
      throw new TypeError('Species.setInnateMixins: must be a string array');
    }
    // Per-field invariant: dedup + drop empties (authored data may
    // carry duplicates or stray whitespace-only entries).
    const cleaned = value
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter((s) => s.length > 0);
    this.innateMixins = [...new Set(cleaned)];
  }
}
