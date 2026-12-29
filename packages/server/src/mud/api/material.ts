/**
 * MaterialApi — facade for material-world queries on any Stuff.
 *
 * The "material world" counterpart to ZoneApi/ContainmentApi on the
 * spatial side. Today the API houses one cluster:
 *
 *   - **Per-Material classification queries** (`compositionOf`,
 *     `containsElement`, `findByTag`, `findByElement`) — educational
 *     surfaces that walk a material's tags / composition / chemistry
 *     to answer "what kind of material is this" / "what's it made of"
 *     / "is this iron in here somewhere" questions.
 *
 * Future surface lands as consumers do: `weightOf(stuff)` (density ×
 * volume once volume is modeled), `damageResistance(stuff,
 * damageType, detailKey?)` (combat), `flammabilityOf(stuff,
 * detailKey?)` (fire propagation), `canConduct(stuff, kind)`
 * (electrical/thermal puzzles). Each earns a method when its consumer
 * arrives.
 *
 * This Api is a thin, security-gated forwarding shell: the logic lives
 * in the hot-reloadable {@link MaterialLogic} singleton at
 * `/platform/idea/api/material`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/material` reloads it.
 */

import type { ApiNeed } from './security';
import type Material from '../lib/material/Material';
import type { CompositionEntry } from '../lib/material/Material';
import type { Channel } from '../lib/material/Channel';
import type { Construction } from '../lib/material/Construction';
import type { Grade } from '../lib/craft/Grade';
import type { TraumaType } from '../platform/idea/Condition';
import type { PathogenBehavior } from '../lib/material/Contaminable';
import type { BulkPayload } from '../lib/bulk/Bulkable';
import type { ToxinTag } from '../lib/metabolism/Metabolic';
import type { Quantity } from '../lib/quantity';
import type { Stuff } from '../lib/stuff/Stuff';
import type { WaterState } from '../lib/material/Moisture';
import type { FreshnessBand } from '../lib/material/Freshness';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { MaterialLogic } from '../platform/idea/api/MaterialLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity, TestOnly } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Piecewise } from '../lib/Trajectory';
import DirtCatalogue from '../platform/idea/catalogue/DirtCatalogue';
import DecayEnvironmentCatalogue from '../platform/idea/catalogue/DecayEnvironmentCatalogue';
import MaterialCatalogue from '../platform/idea/catalogue/MaterialCatalogue';
import CleanserCatalogue from '../platform/idea/catalogue/CleanserCatalogue';
import FabricCatalogue from '../platform/idea/catalogue/FabricCatalogue';
import { TemplatePaths } from '../lib/paths';

// kg + kg/m³ tag tables live in `mud/config/quantity-tags.yaml`
// and load at boot via `QuantityApi.loadTagTables`. Material doesn't
// register them locally anymore.

const LOGIC_PATH = '/platform/idea/api/material';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/MaterialLogic', import.meta.url)
);

/** Resolve the HMR-able MaterialLogic singleton (sync). */
function logic(): MaterialLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'MaterialLogic'
      ) as typeof MaterialLogic | null) ?? MaterialLogic)()
  );
}

/**
 * Recursive composition expansion. `direct` is the material's own
 * composition entries (one level). `flat` is the recursive walk down
 * to leaf elements / unmodeled bottoms, expressed as element-symbol
 * → cumulative weight fraction.
 *
 * A mixture of mixtures resolves to atomic-symbol fractions — useful
 * for "does this contain iron?" queries that don't care about the
 * intermediate alloy.
 */
export interface MaterialComposition {
  /** The material whose composition is being expanded. */
  material: Material;
  /** Direct constituents (one level). */
  direct: CompositionEntry[];
  /**
   * Element symbol → cumulative weight fraction across the recursive
   * expansion. Only present for materials that bottom out in elements
   * with a `chemistry.symbol`. Mixtures whose components lack chemistry
   * data contribute their direct entries to `direct` but not to
   * `flat`.
   */
  flat: Record<string, number>;
}

/**
 * One input to a fold of several into one ({@link MaterialApi.foldMakeup}):
 * its Material, the kilograms of it that went in, and — when the piece or
 * pool already records one — what it was itself made of, by mass fraction
 * (a piece's `effectiveMakeup()`, a pool's `BulkPayload.makeup`).
 */
export interface MakeupPart {
  material: Material;
  /** Kilograms of this input folded into the product. */
  kg: number;
  /** What this input was itself made of; absent = read it off the kind. */
  makeup?: readonly CompositionEntry[];
}

// ---------- the materials-response function (three-axis) ----------

/**
 * The qualitative outcome of a blow — a small ordinal band the legibility
 * surface renders and the `inflict` outcome can be classified into. Coarse
 * on purpose (Settled 11 — "bands make the target forgiving"): the exact
 * severity number is never player-facing.
 */
export const OUTCOME_BANDS = ['turned', 'grazes', 'bites', 'bites-deep'] as const;
/** An outcome band — one of {@link OUTCOME_BANDS}. */
export type OutcomeBand = (typeof OUTCOME_BANDS)[number];

/** One layer's attenuation result: what energy passes inward, on which channel. */
export interface AttenuationResult {
  /** Residual energy passing inward to the next layer / tissue. */
  residualEnergy: number;
  /** The channel the residual arrives on (unchanged in v1). */
  channel: Channel;
}

/** The tissue meeting's verdict — a trauma type + magnitude, or null (deflected). */
export interface TraumaResolution {
  /** Which trauma the residual produces at the tissue. */
  type: TraumaType;
  /** The wound severity magnitude. */
  severity: number;
}

/**
 * One part a channel might be routed to — its material and, when it has
 * one, its construction (a covering form, a stock form). See
 * {@link MaterialApi.resistanceTo}.
 */
export interface ResistanceCandidate {
  material: Material | null;
  construction: Construction | null;
}

/** How wet a contact layer is, and with what — the wet law's two inputs. */
export interface ContactWetness {
  /** The layer's own wetness gauge, 0..1. */
  saturation: number;
  /** The conductivity of what it is wet with, S/m (fresh water ≈ 0.01). */
  fluidSigma: number;
}

export class MaterialApi {
  /**
   * ⭐ The kernel's dirt kinds, stood by the boot routine (no host readies
   * them). ⚠ NOT the material roster: materials load per row by their doors,
   * and the two roster reads go through {@link roster} / {@link findByTag}.
   */
  static readonly needs: readonly ApiNeed[] = [() => MaterialApi.dirtKinds().ensureKernel()];

  /**
   * ⭐ The dirt kinds — what can soil a thing (`soot`, `blood`, `sweat`, a
   * pack's own `dust`), any pack's `content/dirt/`, served by
   * {@link DirtCatalogue}. Named by path everywhere; a Soilable host loads
   * the kernel's kinds, a pack's own is loaded by the act that lands it.
   */
  public static dirtKinds(): DirtCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/DirtCatalogue', () => new DirtCatalogue());
  }

  /**
   * The `decay-environment` documents — the surroundings a row's
   * `history:` says a thing stayed in (decomposition D5), served by
   * {@link DecayEnvironmentCatalogue}. Named by path; the seed loads each
   * stay's environment on use.
   */
  public static decayEnvironments(): DecayEnvironmentCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/DecayEnvironmentCatalogue', () => new DecayEnvironmentCatalogue());
  }

  /**
   * ⭐ The materials — the one door every material read goes through
   * (load-on-use D2): `ensure(path)` loads one (a setter returns it, an act
   * awaits it), `need(path)` is the sync read that throws cold, `peek(path)`
   * a read that may honestly miss, and `roster()`/`byTag()` the whole
   * family after `ensureRoster()`.
   */
  public static materials(): MaterialCatalogue {
    return StuffApi.singletonSync(TemplatePaths.materialCatalogue, () => new MaterialCatalogue());
  }

  /**
   * Mark the material roster stood with whatever materials a suite has made
   * — a suite has no rows to read (load-on-use W8). The harness calls it once.
   */
  @TestOnly('Nothing in the game stands the material roster in by hand — a roster read awaits ensureRoster.')
  public static standRosterForTesting(): void {
    MaterialApi.materials().standRosterAsLive();
  }

  /**
   * ⭐ The cleansers — what you wash WITH (`soap`, `lye`, a pack's own),
   * any pack's `content/cleansers/`, served by {@link CleanserCatalogue}.
   * Named by the material that is one (`Material.setCleanser` loads it).
   */
  public static cleansers(): CleanserCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/CleanserCatalogue', () => new CleanserCatalogue());
  }

  /**
   * ⭐ The fabrics — the non-resisting textile forms (`woven`, `knit`, a
   * pack's `sackcloth`), any pack's `content/fabrics/`, served by
   * {@link FabricCatalogue}. A garment cites one by path in its
   * `constructionForm`, which loads it.
   */
  public static fabrics(): FabricCatalogue {
    return StuffApi.singletonSync('/platform/idea/catalogue/FabricCatalogue', () => new FabricCatalogue());
  }

  // The `materialOf` read-wrapper was removed: the read lives on the
  // object itself — narrow with `MixinApi.isTangible(stuff)` and call
  // `stuff.getMaterial(detailKey)` directly.

  /**
   * Every authored Material — what the wiki's `<materials>` listing
   * filters by capability or kind (material decomposition W3). ⭐ The one
   * read that wants the whole roster, so it loads it itself (once per
   * process): materials otherwise load per row, and nothing at boot.
   */
  public static async all(): Promise<Material[]> {
    await MaterialApi.materials().ensureRoster();
    return MaterialApi.materials().roster();
  }

  /** Every authored Material that carries `tag` (exact-string) — a roster read, as {@link all}. */
  public static async findByTag(tag: string): Promise<Material[]> {
    await MaterialApi.materials().ensureRoster();
    return MaterialApi.materials().byTag(tag);
  }


  // ---------- materials-response (the three-axis response function) ----------

  /**
   * Attenuate one blow through **one armor layer**. Reads the layer's
   * construction profile (the qualitative token → an AppSettings base
   * fraction — the shape-vs-magnitude split), scales that height by the
   * layer material's hardness/toughness and by its `grade × condition`, and
   * returns the residual energy passing inward. A non-armor (weapon)
   * construction passes the energy through unchanged. The per-layer half of
   * the outside-in covering-stack fold.
   */
  /**
   * The `grade × condition` scalar (Settled-4: quality scales the
   * response, never its shape) — the ONE formula both the covering fold
   * and combat's instrument-delivery scale consume. Grade lerps within
   * the `response.grade.*` bounds across the five bands; condition lerps
   * within `[response.condition.min, 1]`.
   */
  public static gradeConditionScale(grade?: Grade, condition?: number): number {
    return logic().gradeConditionScale(grade, condition);
  }

  /**
   * ⭐⭐ How far a material scales the response on a channel — the
   * normalized ratio against the reference (steel) magnitudes,
   * per-channel weighted. Steel is 1.0 everywhere by construction; iron
   * ~0.83 on an edge, bronze ~0.77, copper ~0.70, a `null` material
   * **zero**.
   *
   * ⚠ **It scales; it never reshapes.** WHICH channels a thing is good
   * against belongs to the construction (mail resists a cut and a mace
   * goes straight through it). Material and quality move the whole
   * profile together — the shape-vs-magnitude split, and the reason a
   * masterwork hauberk is still hauberk-shaped.
   *
   * ⚠⚠ **Both ends of a blow read it, and that is new.** It has always
   * priced what a blow lands ON — the covering stack's attenuation — and
   * `analyze response` has always folded it for weapons too. What the
   * FIGHT did not do was read it for the instrument, so a bronze sword
   * and a steel sword of equal grade and condition hit exactly as hard.
   * That asymmetry was deliberate once, for combat balance; the
   * metallurgy build retires it, because a chain whose whole point is
   * WHICH METAL YOU MADE has to be answerable in the one place metal is
   * used in anger.
   */
  public static materialScale(material: Material | null, channel: Channel): number {
    return logic().materialScale(material, channel);
  }

  /**
   * ⭐⭐ **Which part answers a blow** — each candidate's resistance on
   * `channel`, in order, so a caller routes to the best resister (the
   * layer that stops a blow is the layer that takes it) or the worst (the
   * part that gives first under use). No composite arithmetic: each part
   * answers with its own material and construction through the same three
   * axes the fold reads (assembly D7). Subjectless — the first parameter
   * is a channel, never a world object.
   */
  public static resistanceTo(
    channel: Channel,
    candidates: readonly ResistanceCandidate[],
  ): number[] {
    return logic().resistanceTo(channel, candidates);
  }

  public static attenuate(
    channel: Channel,
    energy: number,
    material: Material | null,
    construction: Construction,
    grade?: Grade,
    condition?: number,
    /**
     * ⭐ The **corrosion** channel only: the material tags the attacking
     * agent eats through (`Material.getCorrosiveTo()`). Every other
     * channel ignores it, and an empty list attacks nothing — so a caller
     * that does not know about corrosion is byte-identical.
     */
    agent?: readonly string[],
    /**
     * ⭐ The MECHANICAL channels only: how concentrated the arrival is,
     * as a multiple of an ordinary blow's pressure. Divides the
     * attenuation, because armour answers pressure rather than energy.
     * Absent means 1 — every shipped caller is byte-identical.
     */
    penetration?: number,
    /**
     * ⭐ The THERMAL channels: the layer's own insulation in clo
     * (`Wearable.getClo()`), read by the fold as a series resistance
     * against the body's. `null`/absent means "nothing derived it" and
     * the fold scores a slab of the material at a reference thickness.
     */
    layerClo?: number | null,
  ): AttenuationResult {
    return logic().attenuate(
      channel,
      energy,
      material,
      construction,
      grade,
      condition,
      agent,
      penetration,
      layerClo,
    );
  }

  /**
   * Resolve the residual energy meeting tissue into a trauma — the tail of
   * a blow. `edge → laceration`, `point → puncture`, `blunt → fracture`
   * (a boned part at/above the fracture threshold) else `contusion`.
   * Returns `null` when the residual is below the no-wound threshold (the
   * blow was turned). Both severity AND type derive here — the single
   * chokepoint harm reads.
   */
  public static resolveTrauma(
    channel: Channel,
    energy: number,
    tissueMaterial: Material | null,
    partHasBone: boolean,
  ): TraumaResolution | null {
    return logic().resolveTrauma(channel, energy, tissueMaterial, partHasBone);
  }

  /**
   * The legibility preview — "what would this do?". For an **armor**
   * construction: a canonical reference blow on `channel`, attenuated
   * through the piece then met at tissue, banded. For a **weapon-delivery**
   * construction: the blow it delivers on `channel`, banded (or `turned`
   * when the form delivers nothing there). Runs the SAME functions as
   * `attenuate` / `resolveTrauma`, so a preview band always matches the
   * resolved `inflict` outcome for identical inputs.
   */
  public static previewBand(
    channel: Channel,
    material: Material | null,
    construction: Construction,
    grade?: Grade,
    condition?: number,
    /** As `attenuate` — the previewed layer's own clo, when there is one. */
    layerClo?: number | null,
  ): OutcomeBand {
    return logic().previewBand(
      channel,
      material,
      construction,
      grade,
      condition,
      layerClo,
    );
  }

  /** Band a resolved severity (or `null` = deflected). The shared classifier
   * the preview and `inflict` both use. */
  public static severityToBand(severity: number | null): OutcomeBand {
    return logic().severityToBand(severity);
  }

      // ---------- electricity (the Ohm's-law circuit primitives) ----------

  /**
   * `I = V/R` — the current through a path. The honest, scale-invariant
   * primitive: the shock, the stun baton, and the deferred substation all
   * resolve through this one formula. Resistance is floored (an
   * `electricity.*` dial) to dodge divide-by-zero.
   */
  public static ohmsCurrent(
    voltage: Quantity<'V'>,
    resistance: Quantity<'Ω'>,
  ): Quantity<'A'> {
    return logic().ohmsCurrent(voltage, resistance);
  }

  /**
   * `P = I²R` — the Joule (resistive) loss / heating term. Ships now as the
   * honest formula; the Joule→fire coupling (current heats water, ignites
   * oil) is a named post-v1 consumer, so nothing reads it for harm yet.
   */
  public static jouleHeat(
    current: Quantity<'A'>,
    resistance: Quantity<'Ω'>,
  ): Quantity<'W'> {
    return logic().jouleHeat(current, resistance);
  }

  /**
   * A body's contact-to-contact resistance, read from its flesh
   * conductivity through a nominal internal-path geometry (dial). A `wet`
   * body divides by the wet-skin factor (~100×) — the real reason water is
   * deadly. Falls back to the dry-skin dial when the body carries no
   * conductivity material.
   */
  public static bodyResistance(
    material: Material | null,
    wet: boolean,
  ): Quantity<'Ω'> {
    return logic().bodyResistance(material, wet);
  }

  /**
   * The series resistance one material contributes at a contact / covering
   * node (`R = (L/A)/σ`). A conductor → ~0; an insulator (or unknown
   * material) → a large-but-finite ceiling (an open break). The per-layer
   * half of the covering-stack series sum — the armor inversion's engine.
   *
   * ⭐ `wet` (rubber build): a layer soaked in a fluid conducts by the wet
   * law — `σ_eff = material.wetProperty(σ, fluidSigma, saturation)` — so a
   * soaked leather boot is a conductor and a soaked rubber one is not.
   * Dry callers are byte-identical.
   */
  public static contactResistance(
    material: Material | null,
    wet?: ContactWetness,
  ): Quantity<'Ω'> {
    return logic().contactResistance(material, wet);
  }

  /**
   * The covering stack's total series resistance — the outside-in sum of
   * each layer's `contactResistance`. Shock adds resistances (it does NOT
   * subtract energy like the mechanical fold): steel barely raises the sum,
   * rubber/leather collapses the current. The armor inversion falls out of
   * conductivity alone — no `isElectrical` narrowing.
   */
  public static seriesResistanceOfCoveringStack(
    materials: ReadonlyArray<Material | null>,
  ): Quantity<'Ω'> {
    return logic().seriesResistanceOfCoveringStack(materials);
  }

  /**
   * Map a current through a body to the local contact trauma — a `burn`
   * whose severity scales with current above the burn threshold, or `null`
   * below it (perception / tingle only). The whole-body outcomes (let-go /
   * tetany / fibrillation → arrest) are the vitals coupling's job.
   */
  public static resolveShock(
    current: Quantity<'A'>,
  ): TraumaResolution | null {
    return logic().resolveShock(current);
  }

  // ---------- what a material DOES to a body ----------
  //
  // ⭐ These three were public statics on `lib/` value classes
  // (`Contamination.behaviorOf`, `BlendLabel.isEdible`/`toxicity`),
  // which the author-surface projection drops — callable and invisible,
  // the invariant this sweep exists to restore. They answer MATERIAL
  // questions: what a pathogen does, whether a material is food, what
  // toxins it carries. The payload only names which materials; every
  // answer is read off a Material (or Condition) row.

  /**
   * The authored behavior for a pathogen key — its growth and kill
   * curves, its water-activity floor, whether it forms a toxin — or
   * `null` when no such condition row is warmed.
   *
   * The key is a condition key (`/…/pathogen/<key>`), the same one an
   * author writes on a contamination event.
   */
  public static pathogenBehaviorOf(key: string): PathogenBehavior | null {
    return logic().pathogenBehaviorOf(key);
  }

  /**
   * Is this blend food? **Edible iff anything that went into it was** —
   * a blend has no Material of its own, so the answer is derived from
   * the ingredients the payload names, falling back to the material for
   * ordinary (unblended) bulk.
   */
  public static blendEdibility(
    payload: BulkPayload | null,
    blend: Material | null,
  ): boolean {
    return logic().blendEdibility(payload, blend);
  }

  /**
   * The per-ingest toxin doses in a blend: the ingredients' own, scaled
   * by their servings in `hostKg` of it (each part is `fraction × hostKg`
   * of the whole) and filtered by the heat the working actually reached,
   * PLUS whatever the making or the keeping formed. `hostKg` is the whole
   * host the ingest is from — a glass's contents, a loaf — so a full
   * martini is 26 and a half-drunk one 13.
   *
   * ⚠ A **formed** toxin rides past the heat filter unless its author
   * marked it labile — heat stops growth, it does not un-poison what the
   * growth already produced. ⭐ It goes by the `swallowedKg` of it, so a bite
   * of a bad loaf carries a bite's share.
   */
  public static blendToxicity(
    payload: BulkPayload | null,
    blend: Material | null,
    hostKg: number,
    swallowedKg = hostKg,
  ): readonly ToxinTag[] {
    return logic().blendToxicity(payload, blend, hostKg, swallowedKg);
  }

  // ---------- spoilage: the microbial load's model ----------
  //
  // ⭐ These were `Freshness`'s statics (sweep-2 D14), on an `@internal`
  // class the generated docs never showed. Each is a pure reading of the
  // material and the numbers handed in — no world state is written — so
  // each states a Public gate. See docs/subsystems/spoilage.md.

  /**
   * The specific growth rate (per game-hour) of `material`'s spoilage flora
   * at `tempK`: `0` for an inert material (no tabulated activation energy),
   * a frozen one, or one below the water-activity floor; NEGATIVE above the
   * kill temperature, where the population dies. `ph` is how acid the food is,
   * the material's own when nobody mixed it.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static spoilageGrowthRate(
    material: Material | null,
    tempK: number,
    water: WaterState | null = null,
    ph?: number,
  ): number {
    return logic().spoilageGrowthRate(material, tempK, water, ph);
  }

  /**
   * What acid leaves of a bacterium's growth, `[0, 1]`: all of it at pH 6 and
   * above, none at the floor and below. One read, for the flora that spoils
   * food and the pathogens that say nothing (`Contamination`).
   */
  @CallSecurity(SecurityPolicies.Public)
  public static acidTerm(ph: number): number {
    return logic().acidTerm(ph);
  }

  /**
   * The temperature (K) at or above which the flora dies rather than grows —
   * the pasteurization floor, and what a working has to reach to have killed
   * anything.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static killTemperatureK(): number {
    return logic().killTemperatureK();
  }

  /**
   * What load survives a working that held the food at `tempK` for `holdS`
   * game-seconds — the cook's half of the kill, the same arithmetic the
   * passive reconcile runs. Hot enough is a RATE: a long hold lower and a
   * brief one higher do the same work.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static killOver(load: number, holdS: number, tempK: number): number {
    return logic().killOver(load, holdS, tempK);
  }

  /** The seed population a perishable starts from (a fraction of capacity). */
  @CallSecurity(SecurityPolicies.Public)
  public static spoilageInoculum(): number {
    return logic().spoilageInoculum();
  }

  /**
   * A microbial load integrated forward `elapsedS` game-seconds at
   * `material`'s rate for `tempK` — closed-form, so a week's gap costs what
   * a minute does. `extraRatePerHour` is a photochemical term (light-strike)
   * added to a non-negative microbial rate; `ph` is how acid the food is, the
   * material's own when nobody mixed it.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static advanceSpoilage(
    load: number,
    elapsedS: number,
    material: Material | null,
    tempK: number,
    water: WaterState | null = null,
    extraRatePerHour: number = 0,
    ph?: number,
  ): number {
    return logic().advanceSpoilage(load, elapsedS, material, tempK, water, extraRatePerHour, ph);
  }

  /** A load, banded for presentation (`fresh` · `tainted` · `spoiled` · `rotten`). */
  @CallSecurity(SecurityPolicies.Public)
  public static freshnessBandFor(load: number): FreshnessBand {
    return logic().freshnessBandFor(load);
  }

  /**
   * The ptomaine dose one serving at `load` carries — nothing below the
   * onset, then a superlinear curve; `null` when it carries none.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static spoilageDoseFor(load: number): ToxinTag | null {
    return logic().spoilageDoseFor(load);
  }

  /** Whether `material`'s own constants let it spoil at all (a tabulated activation energy). */
  @CallSecurity(SecurityPolicies.Public)
  public static isPerishable(material: Material | null): boolean {
    return logic().isPerishable(material);
  }

  /**
   * The payload an ingest of this matter should carry: `payload` plus the
   * spoilage dose `load` has earned, folded in at the read and never stored.
   * `payload` unchanged when the load has earned none.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static withSpoilageDose(
    payload: BulkPayload | null,
    material: Material | null,
    load: number,
  ): BulkPayload | null {
    return logic().withSpoilageDose(payload, material, load);
  }

  /**
   * Two loads blended by amount — the pour rule. Half a spoiled pot into a
   * fresh one raises the fresh one; it does not launder the spoiled one.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static blendSpoilageLoads(
    loadA: number,
    amountA: number,
    loadB: number,
    amountB: number,
  ): number {
    return logic().blendSpoilageLoads(loadA, amountA, loadB, amountB);
  }

  /**
   * The temperature (K) a spoilage gauge on `host` reads: its own Thermal
   * temperature when it has one, else the neutral ambient (also for no host).
   */
  @CallSecurity(SecurityPolicies.Public)
  public static hostTemperatureK(host: Stuff | null): number {
    return logic().hostTemperatureK(host);
  }

  // ---------- what a thing is made of (ceramics re-plan R1-D6) ----------

  /**
   * ⭐ **What one input is made of**, as entries summing to 1 by mass: the
   * piece's or pool's `own` record when it has one, else `material`'s
   * kind composition, else the material whole. Whatever a record leaves
   * unaccounted is the material itself — a shoulder authored as 12 %
   * animal fat is 88 % shoulder, and a bar recording 0.6 % carbon is
   * 99.4 % its own iron — so no input's mass goes missing from a fold.
   */
  public static makeupOf(
    material: Material | null,
    own?: readonly CompositionEntry[],
  ): CompositionEntry[] {
    return logic().makeupOf(material, own);
  }

  /**
   * ⭐⭐ **Combining is one rule**: fold several inputs into ONE makeup by
   * mass. Each part contributes {@link makeupOf} itself, each entry
   * `fraction × kg`; the result is every material's share of the whole,
   * in first-seen order. Flour that knows it is 28 % bran gives bran, not
   * "flour"; a sand that carries 0.4 % iron gives the batch its iron.
   */
  public static foldMakeup(parts: readonly MakeupPart[]): CompositionEntry[] {
    return logic().foldMakeup(parts);
  }

  /**
   * ⭐⭐ **What heat does to a food's flavor is one rule** (food-and-drink
   * D12, D13): each part of `entries` changes at its own material's rates
   * (`Kinetics`, a change with a `flavor:`) over `trajectory`, and the same
   * list comes back when nothing in it did. The craft calls it once for the
   * working; a body calls it for every hot stretch after. `ceilingK` is the
   * most the parts can reach: a pot with water in it stops at the boil.
   */
  @CallSecurity(SecurityPolicies.Public)
  public static advanceMakeup(
    entries: readonly CompositionEntry[],
    trajectory: Piecewise,
    ceilingK = Number.POSITIVE_INFINITY,
  ): readonly CompositionEntry[] {
    return logic().advanceMakeup(entries, trajectory, ceilingK);
  }

  /**
   * ⭐ How readily a body of this makeup cracks as it dries, `0..1`: the
   * ONE rule (review R2-B2). A FAT body (much `clay-mineral`) shrinks hard
   * and cracks; `silica` (sand), `grog` and `breeze` open it so the water
   * can leave. Read by the clay a potter analyzes and by the green piece
   * that is drying — so the reading and the outcome cannot disagree.
   */
  public static dryingCrackRiskOf(makeup: readonly CompositionEntry[]): number {
    return logic().dryingCrackRiskOf(makeup);
  }
}

SecurityApi.decorateApiClass(MaterialApi);
