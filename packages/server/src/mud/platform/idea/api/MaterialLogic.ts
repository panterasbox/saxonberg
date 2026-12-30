// MaterialLogic — the hot-reloadable logic singleton behind MaterialApi.
// (Doc comment lives on the class declaration below so @internal lands
// on the reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import Material from '../../../lib/material/Material';
import type { CompositionEntry } from '../../../lib/material/Material';
import type {
  MaterialComposition,
  AttenuationResult,
  TraumaResolution,
  OutcomeBand,
  ResistanceCandidate,
  MakeupPart,
} from '../../../api/material';
import type { ContactWetness } from '../../../api/material';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { MixinApi } from '../../../api/mixin';
import { AppSettingKeys } from '../../../lib/config/AppSettings';
import { Channels } from '../../../lib/material/Channel';
import type { Channel } from '../../../lib/material/Channel';
import type {
  Construction,
  ResistToken,
} from '../../../lib/material/Construction';
import { Quantity, M2K_PER_W_PER_CLO } from '../../../lib/quantity';
import type { Grade } from '../../../lib/craft/Grade';
import type { TraumaType } from '../Condition';
import {
  Contamination,
  type PathogenBehavior,
} from '../../../lib/material/Contaminable';
import { MakeupFold } from '../../../lib/material/MakeupFold';
import type { Piecewise } from '../../../lib/Trajectory';
import { BlendLabel } from '../../../lib/metabolism/BlendLabel';
import type { BulkPayload } from '../../../lib/bulk/Bulkable';
import type { ToxinTag } from '../../../lib/metabolism/Metabolic';
import type { WaterState } from '../../../lib/material/Moisture';
import type { FreshnessBand } from '../../../lib/material/Freshness';
import { MaterialApi } from '../../../api/material';

const MaterialApiCallers = SecurityPolicies.FromModule('/api/material#MaterialApi'
);
/** The F4 material face: a Material instance forwards its own reads. */
const MaterialSelfCallers = SecurityPolicies.AnyOf(
  MaterialApiCallers,
  SecurityPolicies.FromModule('/lib/material/Material', {
    includeSubclasses: true,
  }),
);

/**
 * MaterialLogic — the hot-reloadable logic singleton behind
 * {@link MaterialApi}.
 *
 * Lives at `/platform/idea/api/material` (a stateless `Stuff` singleton, no
 * backing `Template`); `MaterialApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override): `dest` is the
 * reload invalidator and the next `singletonSync` re-creates against
 * the current blueprint. Shared sub-logic lives in module-private free
 * functions (not gated, but off-class and un-callable from outside),
 * so there are no intra-singleton `this.x()` self-calls to trip the
 * gate.
 *
 * The `FromModule` gate is applied **per public method**, not at the
 * class level: a class-level default would also cover the inherited
 * `Stuff`/`Idea` framework methods (`getTemplatePath`, `isDestroyed`,
 * …) that the framework itself invokes (e.g. during `register`), whose
 * caller is `StuffApi`, not `MaterialApi` — and they'd be denied. Only
 * this singleton's own surface carries the gate; inherited methods keep
 * their framework policies. (Mirrors `AccessRegistry`.)
 *
 * @internal
 */
@Unshadowable
export class MaterialLogic extends ApiLogic {
  /** See {@link MaterialApi.compositionOf}. */
  @CallSecurity(MaterialSelfCallers)
  public compositionOf(material: Material): MaterialComposition {
    return computeComposition(material);
  }

  /** See {@link MaterialApi.containsElement}. */
  @CallSecurity(MaterialSelfCallers)
  public containsElement(material: Material, elementSymbol: string): boolean {
    return containsElementOf(material, elementSymbol);
  }

  // ---------- materials-response ----------

  /** See {@link MaterialApi.materialScale}. */
  @CallSecurity(MaterialApiCallers)
  public materialScale(material: Material | null, channel: Channel): number {
    return materialScale(material, channel);
  }

  /** See {@link MaterialApi.resistanceTo}. */
  @CallSecurity(MaterialApiCallers)
  public resistanceTo(
    channel: Channel,
    candidates: readonly ResistanceCandidate[],
  ): number[] {
    return candidates.map((c) => resistanceOf(channel, c));
  }

  /** See {@link MaterialApi.gradeConditionScale}. */
  @CallSecurity(MaterialApiCallers)
  public gradeConditionScale(grade?: Grade, condition?: number): number {
    return gradeConditionScale(grade, condition);
  }

  /** See {@link MaterialApi.attenuate}. */
  @CallSecurity(MaterialApiCallers)
  public attenuate(
    channel: Channel,
    energy: number,
    material: Material | null,
    construction: Construction,
    grade?: Grade,
    condition?: number,
    agent?: readonly string[],
    penetration?: number,
    layerClo?: number | null,
  ): AttenuationResult {
    return attenuateImpl(
      channel,
      energy,
      material,
      construction,
      grade,
      condition,
      agent ?? [],
      penetration ?? 1,
      layerClo ?? null,
    );
  }

  /** See {@link MaterialApi.resolveTrauma}. */
  @CallSecurity(MaterialApiCallers)
  public resolveTrauma(
    channel: Channel,
    energy: number,
    tissueMaterial: Material | null,
    partHasBone: boolean,
  ): TraumaResolution | null {
    return resolveTraumaImpl(channel, energy, tissueMaterial, partHasBone);
  }

  /** See {@link MaterialApi.previewBand}. */
  @CallSecurity(MaterialApiCallers)
  public previewBand(
    channel: Channel,
    material: Material | null,
    construction: Construction,
    grade?: Grade,
    condition?: number,
    layerClo?: number | null,
  ): OutcomeBand {
    return previewBandImpl(channel, material, construction, grade, condition);
  }

  /** See {@link MaterialApi.severityToBand}. */
  @CallSecurity(MaterialApiCallers)
  public severityToBand(severity: number | null): OutcomeBand {
    return severityToBand(severity);
  }
  // The former `deliverableChannels` / `primaryChannel` thin forwarders
  // were removed (item-1 antipattern sweep): callers hold a
  // `Construction` and call `.deliveredChannels()` / `.primaryChannel()`
  // directly.

  // ---------- electricity: the Ohm's-law circuit primitives ----------

  /** See {@link MaterialApi.ohmsCurrent}. */
  @CallSecurity(MaterialApiCallers)
  public ohmsCurrent(
    voltage: Quantity<'V'>,
    resistance: Quantity<'Ω'>,
  ): Quantity<'A'> {
    return ohmsCurrentImpl(voltage, resistance);
  }

  /** See {@link MaterialApi.jouleHeat}. */
  @CallSecurity(MaterialApiCallers)
  public jouleHeat(
    current: Quantity<'A'>,
    resistance: Quantity<'Ω'>,
  ): Quantity<'W'> {
    return jouleHeatImpl(current, resistance);
  }

  /** See {@link MaterialApi.bodyResistance}. */
  @CallSecurity(MaterialApiCallers)
  public bodyResistance(
    material: Material | null,
    wet: boolean,
  ): Quantity<'Ω'> {
    return bodyResistanceImpl(material, wet);
  }

  /** See {@link MaterialApi.contactResistance}. */
  @CallSecurity(MaterialApiCallers)
  public contactResistance(
    material: Material | null,
    wet?: ContactWetness,
  ): Quantity<'Ω'> {
    return contactResistanceImpl(material, wet);
  }

  /** See {@link MaterialApi.seriesResistanceOfCoveringStack}. */
  @CallSecurity(MaterialApiCallers)
  public seriesResistanceOfCoveringStack(
    materials: ReadonlyArray<Material | null>,
  ): Quantity<'Ω'> {
    return seriesResistanceOfCoveringStackImpl(materials);
  }

  /** See {@link MaterialApi.resolveShock}. */
  @CallSecurity(MaterialApiCallers)
  public resolveShock(current: Quantity<'A'>): TraumaResolution | null {
    return resolveShockImpl(current);
  }

  // ---------- what a material DOES to a body (the lib/ substrate's door) ----------
  //
  // ⭐ These three forward into `lib/` classes rather than holding the
  // body, and that is the point: each implementation sits on a
  // module-private map or helper (`Contaminable`'s pathogen row lookup,
  // `BlendLabel`'s `ingredientsOf` walk) that moving the body would have
  // to EXPORT. Trading one hidden static for a wider module surface is
  // the trade the sweep exists to refuse. What moves is the **callable
  // surface**: the lib statics are `@internal` now, and this pair is the
  // only way in.

  /** See {@link MaterialApi.pathogenBehaviorOf}. */
  @CallSecurity(MaterialApiCallers)
  public pathogenBehaviorOf(key: string): PathogenBehavior | null {
    return Contamination.behaviorOf(key);
  }

  /** See {@link MaterialApi.blendEdibility}. */
  @CallSecurity(MaterialApiCallers)
  public blendEdibility(
    payload: BulkPayload | null,
    blend: Material | null,
  ): boolean {
    return new BlendLabel(payload, blend).isEdible();
  }

  /** See {@link MaterialApi.blendToxicity}. */
  @CallSecurity(MaterialApiCallers)
  public blendToxicity(
    payload: BulkPayload | null,
    blend: Material | null,
    hostKg: number,
    swallowedKg: number,
  ): readonly ToxinTag[] {
    return new BlendLabel(payload, blend).toxicity(hostKg, swallowedKg);
  }

  // ---------- what a thing is made of (ceramics re-plan R1-D6) ----------

  /** See {@link MaterialApi.makeupOf}. */
  @CallSecurity(MaterialApiCallers)
  public makeupOf(
    material: Material | null,
    own?: readonly CompositionEntry[],
  ): CompositionEntry[] {
    return makeupOfImpl(material, own);
  }

  /** See {@link MaterialApi.dryingCrackRiskOf}. */
  @CallSecurity(MaterialApiCallers)
  public dryingCrackRiskOf(makeup: readonly CompositionEntry[]): number {
    let fat = 0;
    let open = 0;
    for (const e of makeup) {
      const m = MaterialApi.materials().peek(e.materialPath);
      if (m === null || m === undefined) continue;
      if (m.hasTag('clay-mineral')) fat += e.fraction;
      else if (m.hasTag('silica') || m.hasTag('grog') || m.hasTag('breeze')) open += e.fraction;
    }
    return Math.max(0, Math.min(1, 1.6 * fat - 1.2 * open));
  }

  /** See {@link MaterialApi.foldMakeup}. */
  @CallSecurity(MaterialApiCallers)
  public foldMakeup(parts: readonly MakeupPart[]): CompositionEntry[] {
    const fold = new MakeupFold();
    for (const part of parts) {
      if (!(part.kg > 0)) continue;
      for (const e of makeupOfImpl(part.material, part.makeup)) fold.add(e, part.kg);
    }
    const total = fold.total();
    return total > 0 ? fold.entries(total) : [];
  }

  /** See {@link MaterialApi.advanceMakeup}. */
  @CallSecurity(MaterialApiCallers)
  public advanceMakeup(
    entries: readonly CompositionEntry[],
    trajectory: Piecewise,
    ceilingK: number,
  ): readonly CompositionEntry[] {
    const peak = Math.max(...trajectory.stretches.map((s) => Math.max(s.startValue, s.target)));
    if (!(Math.min(peak, ceilingK) > FLAVOR_FLOOR_K)) return entries;
    let moved = false;
    const next = entries.map((e) => {
      const m = MaterialApi.materials().peek(e.materialPath);
      const kinetics = m !== null && MixinApi.hasKinetic(m) ? m.getKinetics() : null;
      const changes = kinetics?.advancePart(e.changes, trajectory, ceilingK) ?? e.changes;
      if (changes === e.changes) return e;
      moved = true;
      return { ...e, changes };
    });
    return moved ? next : entries;
  }

  // ---------- spoilage: the microbial load's model (sweep-2 D14) ----------
  //
  // ⭐ These were `Freshness`'s statics, an `@internal` class the author
  // surface never showed. The load is a property of the MATERIAL (its
  // activation energy, its water activity), so its model answers here, off
  // class as the physics core below is; the gauge that holds a load (the
  // mixin, a slot's payload) stays in `lib/material/Freshness.ts`.

  /** See {@link MaterialApi.spoilageGrowthRate}. */
  @CallSecurity(MaterialApiCallers)
  public spoilageGrowthRate(material: Material | null, tempK: number, water: WaterState | null, ph?: number): number {
    return spoilageGrowthRate(material, tempK, water, ph);
  }

  /** See {@link MaterialApi.acidTerm}. */
  @CallSecurity(MaterialApiCallers)
  public acidTerm(ph: number): number {
    return acidTerm(ph);
  }

  /** See {@link MaterialApi.killTemperatureK}. */
  @CallSecurity(MaterialApiCallers)
  public killTemperatureK(): number {
    return killTemperatureK();
  }

  /** See {@link MaterialApi.killOver}. */
  @CallSecurity(MaterialApiCallers)
  public killOver(load: number, holdS: number, tempK: number): number {
    return killOver(load, holdS, tempK);
  }

  /** See {@link MaterialApi.spoilageInoculum}. */
  @CallSecurity(MaterialApiCallers)
  public spoilageInoculum(): number {
    return spoilageInoculum();
  }

  /** See {@link MaterialApi.advanceSpoilage}. */
  @CallSecurity(MaterialApiCallers)
  public advanceSpoilage(
    load: number,
    elapsedS: number,
    material: Material | null,
    tempK: number,
    water: WaterState | null,
    extraRatePerHour: number,
    ph?: number,
  ): number {
    return advanceSpoilage(load, elapsedS, material, tempK, water, extraRatePerHour, ph);
  }

  /** See {@link MaterialApi.freshnessBandFor}. */
  @CallSecurity(MaterialApiCallers)
  public freshnessBandFor(load: number): FreshnessBand {
    return freshnessBandFor(load);
  }

  /** See {@link MaterialApi.spoilageDoseFor}. */
  @CallSecurity(MaterialApiCallers)
  public spoilageDoseFor(load: number): ToxinTag | null {
    return spoilageDoseFor(load);
  }

  /** See {@link MaterialApi.isPerishable}. */
  @CallSecurity(MaterialApiCallers)
  public isPerishable(material: Material | null): boolean {
    return isPerishable(material);
  }

  /** See {@link MaterialApi.withSpoilageDose}. */
  @CallSecurity(MaterialApiCallers)
  public withSpoilageDose(payload: BulkPayload | null, material: Material | null, load: number): BulkPayload | null {
    return withSpoilageDose(payload, material, load);
  }

  /** See {@link MaterialApi.blendSpoilageLoads}. */
  @CallSecurity(MaterialApiCallers)
  public blendSpoilageLoads(loadA: number, amountA: number, loadB: number, amountB: number): number {
    return blendSpoilageLoads(loadA, amountA, loadB, amountB);
  }

  /** See {@link MaterialApi.hostTemperatureK}. */
  @CallSecurity(MaterialApiCallers)
  public hostTemperatureK(host: Stuff | null): number {
    return hostTemperatureK(host);
  }
}

// ---------- spoilage: the microbial load's model (module-private) ----------
//
// ⭐ The rate law is real microbiology, not a decay timer (see
// `lib/material/Freshness.ts`'s header and docs/subsystems/spoilage.md):
// `μ = μ_max · f_T(T) · f_aw(a_w) · f_pH(pH)`, logistic growth from an inoculum,
// exponential death above the kill temperature.

const SPOILAGE = {
  SECONDS_PER_HOUR: 3600,
  /** The universal gas constant (J/(mol·K)) — a physical constant, not a dial. */
  GAS_CONSTANT: 8.314,
  /** Ambient a materialless / non-Thermal host reads (K). */
  AMBIENT_K: 293,
  /** μ_max (per game-hour) at the reference temperature. */
  MU_MAX_PER_HOUR: 0.35,
  /** The Arrhenius reference temperature (K) — 30 °C, where `f_T = 1`. */
  REFERENCE_K: 303,
  /** Below this (K) the water is ice and growth stops. */
  FREEZING_K: 273,
  /** At/above this (K) the flora dies instead of growing. */
  KILL_K: 333,
  /** Exponential death rate (per game-hour) AT the kill temperature. */
  KILL_RATE_PER_HOUR: 6,
  /**
   * Activation energy (J/mol) of the DEATH curve — what makes the kill a
   * rate rather than a threshold. Steep, and real thermal-death curves
   * are: 60 °C held for minutes and 100 °C held for a moment do the same
   * work, and a lazy warm-through does neither.
   */
  KILL_ACTIVATION_ENERGY: 200000,
  /** Water activity below which nothing grows (the shelf-stable floor). */
  AW_FLOOR: 0.6,
  /** The a_w a perishable Material that tabulates none is assumed to have. */
  AW_DEFAULT: 0.97,
  /** Acid: the pH floor, the pH above which it slows nothing, and the molds' share. */
  PH_FLOOR: 4.2,
  PH_FULL: 6,
  MOLD_SHARE: 0.05,
  /** The seed population a perishable host starts from (fraction of K). */
  INOCULUM: 0.002,
  /** Band thresholds on the load. */
  BAND_TAINTED_AT: 0.25,
  BAND_SPOILED_AT: 0.6,
  BAND_ROTTEN_AT: 0.85,
  /** Load at/below which an ingest carries no ptomaine at all. */
  DOSE_ONSET_LOAD: 0.3,
  /** Ptomaine dose (mg) a fully rotten serving carries. */
  DOSE_SCALE_MG: 900,
} as const;

const SPOILAGE_TOXIN = 'ptomaine';

/** The kill model's three dials — see {@link killTuning}. */
interface KillTuning {
  /** The temperature at which the population starts dying, in K. */
  killK: number;
  /** The kill rate at exactly `killK`, per hour. */
  ratePerHour: number;
  /** The Arrhenius activation energy steepening the kill above `killK`. */
  activationEnergy: number;
}

/**
 * How fast a plant's own winter stores rot, beside a leaf of the same wetness. In a
 * room: a head of garlic or an onion keeps a season, a potato two months, a carrot
 * about a week; and each much longer in the cold.
 */
const WINTER_STORES: Readonly<Record<string, number>> = { bulb: 0.01, tuber: 0.017, root: 0.13 };

/** ⭐ The share of the growth its own skin and life leave to `material`: all of it, but for a raw winter store. */
function storeShare(material: Material): number {
  if (!MixinApi.hasTissue(material) || !material.hasTag('raw')) return 1;
  return WINTER_STORES[material.getBiologicalSource()?.tissueType ?? ''] ?? 1;
}

/**
 * The specific growth rate (per game-hour) at a temperature, for a
 * material. Returns `0` for an inert material (no tabulated activation
 * energy), for a frozen one, and for one below the water-activity
 * floor. Returns a NEGATIVE rate above the kill temperature — the
 * population is dying, and the caller integrates that as decay.
 */
function spoilageGrowthRate(
  material: Material | null,
  tempK: number,
  water: WaterState | null = null,
  /** How acid the food is; the material's own when nobody mixed it. */
  ph: number = new BlendLabel(null, material).ph(),
): number {
  if (!material) return 0;
  if (!MixinApi.hasPerishability(material)) return 0;
  const ea = material.getSpoilActivationEnergy().rawValue();
  if (!(ea > 0)) return 0; // inert: nothing tabulated, nothing rots

  // ⭐ One read of the kill model, used for both the threshold and the
  // rate — `killOver` takes the same bundle, for the same reason.
  const kill = killTuning();
  if (tempK >= kill.killK) {
    return -killRatePerHourAt(tempK, kill);
  }
  if (
    tempK <= dial(AppSettingKeys.freshnessFreezingK, SPOILAGE.FREEZING_K)
  ) {
    return 0; // the water is ice — a pause, not a reset
  }

  const aw = material.waterActivityOf(water);
  const floor = dial(AppSettingKeys.freshnessAwFloor, SPOILAGE.AW_FLOOR);
  if (aw <= floor) return 0; // salt, sugar, honey, spirits
  // A linear ramp above the floor: full rate at a_w = 1, nothing at the
  // floor. (Real predictive models use a Gibson-type square-root term;
  // the ramp keeps the same monotone shape without pretending to a
  // precision the tabulated a_w values do not have.)
  const fAw = clamp01((aw - floor) / (1 - floor));

  const refK = dial(AppSettingKeys.freshnessReferenceK, SPOILAGE.REFERENCE_K);
  const fT = Math.exp(
    (-ea / SPOILAGE.GAS_CONSTANT) * (1 / tempK - 1 / refK),
  );
  const muMax = dial(
    AppSettingKeys.freshnessMuMaxPerHour,
    SPOILAGE.MU_MAX_PER_HOUR,
  );
  const mold = dial(AppSettingKeys.freshnessMoldShare, SPOILAGE.MOLD_SHARE);
  return muMax * fT * fAw * Math.max(mold, acidTerm(ph)) * storeShare(material);
}

/**
 * ⭐ What acid leaves of a bacterium's growth, `[0, 1]`: all of it at pH 6 and
 * above, none at the floor (4.2) and below. One read, for the flora that
 * spoils food and the pathogens that say nothing (`Contamination`).
 */
function acidTerm(
  ph: number,
  floor = dial(AppSettingKeys.freshnessPhFloor, SPOILAGE.PH_FLOOR),
  full = dial(AppSettingKeys.freshnessPhFull, SPOILAGE.PH_FULL),
): number {
  return full > floor ? clamp01((ph - floor) / (full - floor)) : 1;
}

/**
 * The temperature (K) at/above which the flora dies rather than grows —
 * the pasteurization floor, and the number a working has to reach for a
 * cook to have *killed* anything. Read by the crafting output step as
 * well as by the gauge, so "hot enough to cook" is one fact.
 *
 * ⚠ **Not parameterised, and that is the finding.** This does not READ a
 * dial on its way to an answer — it IS the dial read. Giving it a
 * `value = dial(…)` parameter would produce `(x) => x`. A settings
 * accessor is a different thing from a formula that answers to a
 * setting, and only the second one was the problem.
 */
function killTemperatureK(): number {
  return dial(AppSettingKeys.freshnessKillK, SPOILAGE.KILL_K);
}

/**
 * ⭐⭐ **The death rate (per game-hour) at a temperature — because "hot
 * enough" is a RATE, not a line you cross.**
 *
 * Arrhenius over the kill temperature: at exactly `killK` it is the
 * tabulated base rate, and it climbs steeply from there. A long hold at
 * a lower heat and a brief moment at a higher one achieve the same kill;
 * a warm-through barely over the line achieves neither, however long you
 * leave it, which is what makes a simmer, a sear and a lazy reheat three
 * genuinely different acts.
 *
 * ⚠ It used to be a flat dial, so every temperature above 60 °C killed
 * at exactly the same speed and boiling was no better than warming.
 */
/**
 * ⭐⭐ **The kill model's three dials, read once.**
 *
 * ⚠ They travel together because **purity is transitive**:
 * {@link killOver} reads `killK` directly and then calls
 * {@link killRatePerHourAt}, which reads all three. Parameterising only
 * the direct read would have produced a signature that LOOKS complete
 * and is not — worse than saying nothing, because a reader would trust
 * it.
 *
 */
function killTuning(): KillTuning {
  return {
    killK: dial(AppSettingKeys.freshnessKillK, SPOILAGE.KILL_K),
    ratePerHour: dial(
      AppSettingKeys.freshnessKillRatePerHour,
      SPOILAGE.KILL_RATE_PER_HOUR,
    ),
    activationEnergy: dial(
      AppSettingKeys.freshnessKillActivationEnergy,
      SPOILAGE.KILL_ACTIVATION_ENERGY,
    ),
  };
}

/**
 * `k(T) = k₀ · e^(Eₐ/R · (1/T_kill − 1/T))` above the kill temperature,
 * and `k₀` at or below it — the Arrhenius kill rate.
 */
function killRatePerHourAt(tempK: number, t: KillTuning): number {
  if (tempK <= t.killK) return t.ratePerHour;
  return (
    t.ratePerHour *
    Math.exp(
      (t.activationEnergy / SPOILAGE.GAS_CONSTANT) *
        (1 / t.killK - 1 / tempK),
    )
  );
}

/**
 * What survives a working that held the food at `tempK` for `holdS`
 * game-seconds. The **craft's** half of the kill — the same arithmetic
 * `advance` runs on the passive reconcile, called with a recipe's hold
 * instead of elapsed game-time.
 *
 * ⭐ One function, two callers, deliberately: two kill curves that drift
 * apart is the bug this avoids.
 */
function killOver(
  load: number,
  holdS: number,
  tempK: number,
  /**
   * ⭐ The kill model, **as a parameter defaulting to the dials.** All
   * three travel together — see {@link killTuning} for why splitting
   * them would be dishonest.
   */
  t: KillTuning = killTuning(),
): number {
  const l0 = clamp01(load);
  if (l0 <= 0 || !(holdS > 0)) return l0;
  if (tempK < t.killK) return l0;
  const hours = holdS / SPOILAGE.SECONDS_PER_HOUR;
  const survived =
    l0 * Math.exp(-killRatePerHourAt(tempK, t) * hours);
  return survived < 1e-6 ? 0 : survived;
}

/**
 * The seed population a perishable starts from (fraction of capacity).
 *
 * ⚠ **Not parameterised, and that is the finding.** This does not READ a
 * dial on its way to an answer — it IS the dial read. Giving it a
 * `value = dial(…)` parameter would produce `(x) => x`. A settings
 * accessor is a different thing from a formula that answers to a
 * setting, and only the second one was the problem.
 */
function spoilageInoculum(): number {
  return dial(AppSettingKeys.freshnessInoculum, SPOILAGE.INOCULUM);
}

/**
 * Integrate a load forward over `elapsedS` game-seconds at the material's
 * rate for `tempK`. Closed-form, so a week-long gap costs the same as a
 * minute — logistic growth while the rate is positive, exponential death
 * while it is negative.
 */
function advanceSpoilage(
  load: number,
  elapsedS: number,
  material: Material | null,
  tempK: number,
  water: WaterState | null = null,
  /**
   * ⭐ A photochemical term added to a NON-NEGATIVE microbial rate —
   * light-strike (D8). It drives spoilage even when the microbial rate
   * is zero (a material with no `spoilActivationEnergy`, like beer), so
   * it is not multiplicative; it is a second rate on the same gauge.
   * The thermal-death curve (μ < 0) is photochemically untouched.
   */
  extraRatePerHour: number = 0,
  /** How acid the food is; the material's own when nobody mixed it. */
  ph: number = new BlendLabel(null, material).ph(),
): number {
  if (!(elapsedS > 0)) return clamp01(load);
  const mu0 = spoilageGrowthRate(material, tempK, water, ph);
  const mu = mu0 >= 0 ? mu0 + Math.max(0, extraRatePerHour) : mu0;
  if (mu === 0) return clamp01(load);
  const hours = elapsedS / SPOILAGE.SECONDS_PER_HOUR;

  if (mu < 0) {
    // Thermal death: N(t) = N₀·e^(−k·t), floored to nothing.
    const killed = clamp01(load) * Math.exp(mu * hours);
    return killed < 1e-6 ? 0 : killed;
  }

  // Logistic from the seed: L(t) = L₀e^(μt) / (1 − L₀ + L₀e^(μt)).
  const l0 = Math.max(clamp01(load), spoilageInoculum());
  if (l0 >= 1) return 1;
  const g = Math.exp(mu * hours);
  if (!Number.isFinite(g)) return 1;
  return clamp01((l0 * g) / (1 - l0 + l0 * g));
}

/** Band a load for presentation. */
function freshnessBandFor(
  load: number,
  /** ⭐ The three band edges, as one parameter defaulting to the dials. */
  bands: { rottenAt: number; spoiledAt: number; taintedAt: number } = {
    rottenAt: dial(
      AppSettingKeys.freshnessBandRottenAt,
      SPOILAGE.BAND_ROTTEN_AT,
    ),
    spoiledAt: dial(
      AppSettingKeys.freshnessBandSpoiledAt,
      SPOILAGE.BAND_SPOILED_AT,
    ),
    taintedAt: dial(
      AppSettingKeys.freshnessBandTaintedAt,
      SPOILAGE.BAND_TAINTED_AT,
    ),
  },
): FreshnessBand {
  const l = clamp01(load);
  if (l >= bands.rottenAt) return 'rotten';
  if (l >= bands.spoiledAt) return 'spoiled';
  if (l >= bands.taintedAt) return 'tainted';
  return 'fresh';
}

/**
 * The ptomaine dose one serving at this load carries — a **curve, not a
 * step**: nothing at all below the onset, then rising superlinearly, so
 * a slightly-off ration is a bad afternoon and a rotten one is a real
 * poisoning. `null` when the load carries no dose at all.
 *
 * The toxin `type` is the shipped `ptomaine` `Condition`; the per-body
 * absorption / clearance / severity bands live on that seed, never here
 * (the same amount-vs-rate split as every other {@link ToxinTag}).
 */
function spoilageDoseFor(
  load: number,
  /** ⭐ The load the dose starts at — the dial, as a parameter. */
  onset = dial(
    AppSettingKeys.freshnessDoseOnsetLoad,
    SPOILAGE.DOSE_ONSET_LOAD,
  ),
  /** ⭐ Its milligram scale — likewise. */
  scale = dial(
    AppSettingKeys.freshnessDoseScaleMg,
    SPOILAGE.DOSE_SCALE_MG,
  ),
): ToxinTag | null {
  const l = clamp01(load);
  if (l <= onset || onset >= 1) return null;
  const t = (l - onset) / (1 - onset);
  const amount = scale * t * t;
  if (amount <= 0) return null;
  return { type: SPOILAGE_TOXIN, amount };
}

/** Whether a material's own constants let it spoil at all. */
function isPerishable(material: Material | null): boolean {
  return !!material && MixinApi.hasPerishability(material) && material.getSpoilActivationEnergy().rawValue() > 0;
}

/**
 * The payload an ingest of this matter should actually carry: the one
 * it already had, plus the spoilage dose its microbial load has earned.
 *
 * ⭐ The dose is folded HERE, at the read, and never stored — the food
 * does not "contain" ptomaine the way a nightshade contains its alkaloid,
 * it contains a population, and the dose is what that population has
 * produced by the moment you swallow it. Storing it would let a
 * refrigerated pot keep a dose it no longer deserves.
 *
 * When the matter has no payload of its own (a discrete ration, an
 * unblended material) a shadow is synthesized from the Material, because
 * metabolism reads `payload?.toxicity ?? material.getToxicity()` — a
 * payload carrying only the ptomaine would silently drop the food's real
 * nutrition. Returns the payload unchanged (possibly `null`) when the
 * load has earned no dose at all.
 */
function withSpoilageDose(
  payload: BulkPayload | null,
  material: Material | null,
  load: number,
): BulkPayload | null {
  const dose = spoilageDoseFor(load);
  if (!dose) return payload;
  // ⭐ A payload with nothing of its own reads as the material (every
  // reader falls back to it); the formed toxin is all it carries.
  const base: BulkPayload = payload ?? {};
  // ⭐ A FORMED toxin: the population produced it, no ingredient brought
  // it, and nothing in the composition implies it — so it is carried,
  // not derived. And it rides past the heat filter by construction,
  // because heat stops the growth without un-poisoning what the growth
  // already made.
  const formedToxins = (base.formedToxins ?? []).map((t) => ({ ...t }));
  const existing = formedToxins.find((t) => t.type === dose.type);
  if (existing) existing.amount += dose.amount;
  else formedToxins.push({ ...dose });
  return { ...base, formedToxins };
}

/**
 * Blend two loads by mass — the pour rule. Half a spoiled pot into a
 * full fresh one raises the fresh one; it does not launder the spoiled
 * one. (Volume stands in for mass: both sides of a legal transfer are
 * the same material by the time this runs.)
 */
function blendSpoilageLoads(
  loadA: number,
  amountA: number,
  loadB: number,
  amountB: number,
): number {
  const total = amountA + amountB;
  if (!(total > 0)) return clamp01(loadA);
  return clamp01((clamp01(loadA) * amountA + clamp01(loadB) * amountB) / total);
}

/**
 * The temperature a gauge on this host reads: its own Thermal
 * temperature when it has one, else the neutral ambient. A food class
 * composes `ThermalMixin` precisely so the fridge, the fire and the
 * cellar are all one answer.
 */
function hostTemperatureK(host: Stuff | null): number {
  if (host !== null && MixinApi.isThermal(host)) {
    try {
      return host.getTemperature().rawValue();
    } catch {
      /* fall through to ambient */
    }
  }
  return dial(AppSettingKeys.freshnessAmbientK, SPOILAGE.AMBIENT_K);
}

// ---------- the makeup expansion (module-private) ----------

/** The smallest fraction of a makeup worth keeping. */
const MAKEUP_EPSILON = 1e-6;

/** Below this (K) no food changes in flavor by heat, however long you wait: hot to the hand. */
const FLAVOR_FLOOR_K = 323;

/**
 * The one expansion behind {@link MaterialApi.makeupOf}: the record, else
 * the kind, else the whole — then the remainder is the material itself
 * (and an over-full record is scaled to 1).
 */
function makeupOfImpl(
  material: Material | null,
  own?: readonly CompositionEntry[],
): CompositionEntry[] {
  const recorded = (own ?? []).filter((e) => e.materialPath && e.fraction > MAKEUP_EPSILON);
  const entries =
    recorded.length > 0
      ? recorded.map((e) => ({ ...e }))
      : (material && MixinApi.hasMixture(material) ? material.getComposition() : [])
          .filter((e) => e.materialPath && e.fraction > MAKEUP_EPSILON)
          .map((e) => ({ ...e }));
  const sum = entries.reduce((a, e) => a + e.fraction, 0);
  if (sum > 1) return entries.map((e) => ({ ...e, fraction: e.fraction / sum }));
  const self = material?.getTemplatePath() ?? '';
  const rest = 1 - sum;
  if (self === '' || !(rest > MAKEUP_EPSILON)) return entries;
  const mine = entries.find((e) => e.materialPath === self);
  if (mine) {
    // The rest of it is the same matter, and no heat has been recorded on it.
    const fold = new MakeupFold();
    fold.add(mine, 1);
    fold.add({ materialPath: self, fraction: rest }, 1);
    Object.assign(mine, { changes: undefined }, fold.entries()[0]);
    if (mine.changes === undefined) delete mine.changes;
  }
  else entries.push({ materialPath: self, fraction: rest });
  return entries;
}

// ---------- response-function internals (module-private free functions) ----------
//
// The physics core. Pure + isolated (no persistence, no world clock). The
// SHAPE (which token, which property dominates a channel) is code; every
// MAGNITUDE is an AppSetting read with a fallback to the seeded literal so a
// pre-warm / test read is safe. Off-class so there are no intra-singleton
// `this.x()` self-calls to trip the gate.

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function clamp01(n: number): number {
  return clamp(n, 0, 1);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

/** One serving of `material`, kg — the authored row, else the dial at its density. */
/** Numeric AppSetting read, falling back to the seeded literal. */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * `dial`'s sibling for a setting whose value is a WORD rather than a
 * number — today only `response.corrosion.previewCorrosiveTo`, a material
 * tag. Same shape and the same swallow-and-default behaviour; kept
 * separate rather than making `dial` generic, because a numeric dial
 * returning a string silently would be the worse failure.
 */
function textDial(key: string, fallback: string): string {
  try {
    const raw = AppApi.setting(key);
    return raw === '' || raw == null ? fallback : String(raw);
  } catch {
    return fallback;
  }
}

/** Per-token base attenuation fraction (the magnitude the qualitative shape
 * token resolves to). */
function baseAttenuationFor(token: ResistToken): number {
  const K = AppSettingKeys;
  switch (token) {
    case 'deflect':
      return dial(K.responseAttenuationDeflect, 0.98);
    case 'resist':
      return dial(K.responseAttenuationResist, 0.7);
    case 'absorb':
      return dial(K.responseAttenuationAbsorb, 0.75);
    case 'moderate':
      return dial(K.responseAttenuationModerate, 0.5);
    case 'poor':
      return dial(K.responseAttenuationPoor, 0.2);
    case 'transmit':
      return dial(K.responseAttenuationTransmit, 0.1);
    case 'fail':
      return dial(K.responseAttenuationFail, 0);
  }
}

/**
 * How far a material scales the response on a channel — the normalized
 * ratio vs the reference (steel) magnitudes, per-channel weighted.
 * `edge` is hardness-driven (a hard surface turns a cut); `blunt` is
 * toughness-driven with a structural floor (a construction's blunt response
 * is largely give/loft, so a soft absorber still works); `point` mixes both
 * (resist the tip AND resist punch-through). Unauthored material (zero
 * props) scales the cutting channels to nothing.
 *
 * ⚠ **It scales; it never reshapes.** Which channels a thing is good
 * against is the CONSTRUCTION's (`responseFor` — mail resists a cut and
 * a mace goes straight through it). What the material and the quality
 * do is move the whole profile up or down together, so a masterwork
 * hauberk is still hauberk-shaped. That is the shape-vs-magnitude split,
 * and it is why this returns one scalar per channel rather than a
 * profile.
 *
 * ⚠ It was called `materialHeight` until 2026-09-16 — the "height" of
 * the response CURVE, which is a real and useful picture in prose and a
 * bad identifier in a file where `Tangible` has a `mass` and `Weapon`
 * has a `length`. It read as a third physical dimension. Its own ceiling
 * dial had said `scaleMax` all along.
 *
 * ⭐⭐ **Both ends of a blow read this now.** It always priced what a blow
 * lands ON (the covering stack's attenuation); since the metallurgy
 * build it also prices what the blow is DELIVERED WITH
 * (`instrumentDeliveryScale`), which is the same physics asked from the
 * other side and was previously analyze-only. Steel is the reference, so
 * a steel weapon scales by exactly 1.0 on every channel and nothing
 * shipped moved; iron ~0.83 on an edge, bronze ~0.77, copper ~0.70.
 *
 * ⚠ And a `null` material scales to **zero**, which is right on the
 * covering side (no covering protects nothing) and is guarded on the
 * delivery side (see `instrumentDeliveryScale`).
 */
/**
 * One candidate part's resistance on a channel, on ONE scale — the fold's
 * own attenuation (`base(token) × materialScale`) at unit grade and wear:
 *
 * - a part with a COVERING form answers with that form's token on the
 *   channel (a hide face, a mail facing) — exactly what the fold reads;
 * - any other part (a board, a haft) is a SLAB, which resists `moderate`ly
 *   on every channel — grain, recorded (assembly D7) — times its stock
 *   form's integrity (riven against sawn).
 *
 * The material scales; the form shapes; nothing composite is computed.
 * Thermal and corrosion channels are not routed (the fold reads the host
 * for those), so they score by material alone.
 */
function resistanceOf(channel: Channel, c: ResistanceCandidate): number {
  const k = c.construction;
  const scale = materialScale(c.material, channel);
  const mechanical = Channels.isMechanicalChannel(channel);
  let r: number;
  if (k && k.isCovering() && mechanical) {
    r = baseAttenuationFor(k.responseFor(channel)) * scale;
  } else if (mechanical || channel === 'shock') {
    r = baseAttenuationFor('moderate') * scale;
  } else {
    r = scale;
  }
  if (k) r *= k.integrityFor(channel);
  return r;
}

function materialScale(material: Material | null, channel: Channel): number {
  const scaleMax = dial(AppSettingKeys.responseMaterialScaleMax, 1.5);
  if (!material) return 0;
  const hardnessRef = dial(AppSettingKeys.responseMaterialHardnessRef, 600);
  const toughnessRef = dial(AppSettingKeys.responseMaterialToughnessRef, 200);
  const solid = MixinApi.hasSolidity(material);
  const hn = clamp(
    (solid ? material.getHardness().rawValue() : 0) / hardnessRef,
    0,
    scaleMax,
  );
  const tn = clamp(
    (solid ? material.getToughness().rawValue() : 0) / toughnessRef,
    0,
    scaleMax,
  );
  // The channel picks which property dominates (SHAPE, code); the floor and
  // refs are magnitudes (AppSettings). edge → hardness (a hard surface turns
  // a cut), blunt → toughness (energy absorbed before failure), point → both.
  let ratio: number;
  switch (channel) {
    case 'edge':
      ratio = hn;
      break;
    case 'point':
      ratio = 0.5 * (hn + tn);
      break;
    case 'blunt':
      ratio = tn;
      break;
    case 'shock':
      // ⭐ Reached since the assembly build: a blow that JARS a thing — the
      // sledge's ring up a haft — is resisted by what absorbs energy before
      // it fails, which is toughness. The covering fold still never sees
      // shock (it resolves by circuit upstream); the use-wear route does,
      // and asks which part of an assembly gives first (assembly D7).
      ratio = tn;
      break;
    default:
      // Non-mechanical channels (heat, cold, corrosion) — nothing
      // mechanical to scale. Never reached: those fold elsewhere.
      ratio = 0;
      break;
  }
  const floor = dial(AppSettingKeys.responseMaterialScaleFloor, 0.6);
  return clamp(floor + (1 - floor) * ratio, 0, scaleMax);
}

/**
 * The `grade × condition` scalar (Settled-4: quality scales the response,
 * never shape). Grade lerps within [min, max] across the five bands;
 * condition lerps within [conditionMin, 1]. Tuned so a masterwork at ~50%
 * condition lands in the same band as a common (fair) piece at 100%.
 */
function gradeConditionScale(grade?: Grade, condition?: number): number {
  const gmin = dial(AppSettingKeys.responseGradeMin, 0.85);
  const gmax = dial(AppSettingKeys.responseGradeMax, 1.15);
  const ord = grade ? grade.getOrdinal() : 1; // default 'fair'
  const gradeFactor = lerp(gmin, gmax, ord / 4);
  const condMin = dial(AppSettingKeys.responseConditionMin, 0.5);
  const cond = condition === undefined ? 1 : clamp01(condition);
  const conditionFactor = lerp(condMin, 1, cond);
  return gradeFactor * conditionFactor;
}

/**
 * ⭐⭐ **The thermal block one covering layer contributes — read off the
 * layer's REAL insulation, not a heuristic about its material.**
 *
 * A garment's `getClo()` is already the honest number: `thickness / k_eff`
 * over the actual mass, density, covered area, loft and wetness — an
 * R-value, which is what "clo" means. This used to ignore all of that and
 * score a layer by `refCond / (refCond + conductivity)` times an ordinal
 * "layer depth", so leather scored the same whether it was a glove or a
 * coat and a soaked cloak insulated exactly like a dry one. Two insulation
 * models for one physical fact, computed from different inputs, and
 * nothing asserted they agreed (thermal-slate § Open questions 7).
 *
 * ⭐ **The reconciliation is the INPUT, not the formula.** Thermoregulation
 * and this fold now read the same `clo` per garment — so a parka that
 * halves how fast you shed work-heat is, by that same number, a parka that
 * stops most of a frost bolt. What each does with it is its own physics:
 * shedding is steady-state loss, a resistance in series with the body's
 * own (`SHED_BODY_CLO`); a blow is a **pulse** hitting a layer, and a thin
 * layer stops a flash disproportionately — which is why firefighters wear
 * layers. That is `1 − exp(−clo / ref)`: a t-shirt (0.1 clo) stops about
 * two-thirds of a firebolt, a hide jerkin nine-tenths, a wool coat all of
 * it, plate almost none — and a **soaked** wool coat, its loft flooded
 * with water at 23× the conductivity of air, back to about half. Nothing
 * here is a special case for wetness; it fell out of reading the real
 * number.
 *
 * ⚠ `layerClo` is `null` for a layer that has no derived clo — a held
 * shield (Wieldable, not Wearable) or a preview from material alone — and
 * `0` for a Wearable a term was missing from (no mass, no density). Both
 * fall back to a **slab estimate**: a sheet of the material at
 * `response.heat.referenceThicknessM`, `R = t / k`. Honest rather than a
 * guess — "we do not know how thick, assume a typical slab" — and it keeps
 * a wooden shield opaque to fire and a steel one transparent, the ordering
 * everything downstream relies on.
 *
 * Grade and condition scale the block exactly as they scale the mechanical
 * fold: a worn-through coat insulates less.
 */
function thermalBlockFraction(
  layerClo: number | null,
  material: Material | null,
  grade?: Grade,
  condition?: number,
): number {
  const clo =
    layerClo !== null && layerClo > 0 ? layerClo : slabClo(material);
  if (!(clo > 0)) return 0;
  const ref = dial(AppSettingKeys.responseHeatReferenceClo, 0.1);
  const block = 1 - Math.exp(-clo / Math.max(1e-6, ref));
  return clamp01(block * gradeConditionScale(grade, condition));
}

/**
 * A layer's insulation when nothing derived it: a slab of its material at
 * the reference thickness. `0` for no material — an unmodelled covering
 * insulates nothing, which is honest rather than a guess.
 */
function slabClo(material: Material | null): number {
  if (!material) return 0;
  const k = material.getThermalConductivity().rawValue();
  if (!(k > 0)) return 0;
  const t = dial(AppSettingKeys.responseHeatReferenceThicknessM, 0.005);
  return t / k / M2K_PER_W_PER_CLO;
}

/**
 * The fraction of a corrosive contact one covering layer blocks. See the
 * three-outcome ladder in {@link attenuateImpl}. `agent` is the attacking
 * material's `corrosiveTo` list; an empty one attacks nothing, so every
 * layer sheds.
 */
function corrosionAttenuationFraction(
  material: Material | null,
  agent: readonly string[],
): number {
  // A materialless covering has nothing to be eaten and nothing to wick.
  if (!material) return dial(AppSettingKeys.responseCorrosionShedAttenuation, 0.95);
  const tags = material.getTags();
  if (agent.some((t) => tags.includes(t))) {
    // Consumed — it is being eaten, so it stops nothing.
    return 0;
  }
  const absorption = MixinApi.hasPorosity(material)
    ? material.getWaterAbsorptionCapacity().rawValue()
    : 0;
  const shedMax = dial(AppSettingKeys.responseCorrosionShedAbsorptionMax, 5);
  if (absorption > shedMax) {
    // Wicks it through — worse than a shed, better than being eaten.
    return dial(AppSettingKeys.responseCorrosionWickAttenuation, 0.3);
  }
  return dial(AppSettingKeys.responseCorrosionShedAttenuation, 0.95);
}

function attenuateImpl(
  channel: Channel,
  energy: number,
  material: Material | null,
  construction: Construction,
  grade?: Grade,
  condition?: number,
  agent: readonly string[] = [],
  penetration = 1,
  layerClo: number | null = null,
): AttenuationResult {
  const e = Math.max(0, energy);
  // A non-armor (weapon) construction attenuates nothing — energy passes.
  if (!construction.isCovering()) {
    return { residualEnergy: e, channel };
  }
  // The thermal channel (heat) folds through the covering stack by
  // *insulation*, not the hardness/toughness mechanical fold.
  if (Channels.isThermalChannel(channel)) {
    const blocked = thermalBlockFraction(layerClo, material, grade, condition);
    return { residualEnergy: e * (1 - blocked), channel };
  }
  // ⭐⭐ **Corrosion — the fold where THICKNESS is irrelevant and the
  // right material is everything.** Three outcomes, decided by two reads
  // of the layer and nothing else:
  //
  //   - **consumed** — the layer's tags intersect the agent's
  //     `corrosiveTo`. It is being eaten, so it stops nothing: the full
  //     energy passes, and the layer WEARS for having taken it.
  //   - **wicks** — the layer is not attacked but is absorbent, so it
  //     carries the agent through to the skin. A linen shirt is worse
  //     than nothing.
  //   - **sheds** — not attacked, not absorbent. It runs off.
  //
  // ⚠ No hardness anywhere, and that is the claim: a steel breastplate
  // sheds lye and is EATEN by an acid whose row says `corrosiveTo:
  // [metal]`, and no amount of steel changes either answer. The one
  // channel where the armour question is *what is it made of* rather
  // than *how much of it is there*.
  if (channel === 'corrosion') {
    return {
      residualEnergy: e * (1 - corrosionAttenuationFraction(material, agent)),
      channel,
    };
  }
  // A remaining non-mechanical channel (shock) doesn't fold through the
  // covering stack — it resolves by circuit upstream. Passes through untouched.
  if (!Channels.isMechanicalChannel(channel)) {
    return { residualEnergy: e, channel };
  }
  const token = construction.responseFor(channel);
  const base = baseAttenuationFor(token);
  const height = materialScale(material, channel);
  const scale = gradeConditionScale(grade, condition);
  // ⭐⭐ **Penetration divides the attenuation**, and that one line is the
  // whole of what makes a firearm different from a sword in this engine.
  //
  // Armour answers PRESSURE, not energy: the same joules arriving over a
  // tenth the area go through. So mail that turns a thrust fails against
  // a round, and plate that turns a round fails against a bigger one —
  // with no "armour-piercing" flag anywhere, and with a sword's
  // penetration of 1 leaving every shipped blow byte-identical.
  const atten = clamp01((base * height * scale) / Math.max(1, penetration));
  return { residualEnergy: e * (1 - atten), channel };
}

function resolveTraumaImpl(
  channel: Channel,
  energy: number,
  _tissueMaterial: Material | null,
  partHasBone: boolean,
): TraumaResolution | null {
  const e = Math.max(0, energy);
  // The thermal channel (heat): residual heat that survived the insulation
  // stack meets tissue as a `burn`, severity linear in the residual (the
  // same residual→severity tail the mechanical channels use). Below the
  // no-wound floor the heat was fully insulated → no burn.
  if (Channels.isThermalChannel(channel)) {
    if (e < dial(AppSettingKeys.responseNoWoundThreshold, 0.25)) return null;
    // ⭐ One fold, two wounds. The insulation arithmetic above is
    // identical for heat and cold — what a garment does is resist a
    // temperature DIFFERENCE — and the direction of flow is read exactly
    // once, here, to name the wound.
    return {
      type: channel === 'cold' ? 'frostbite' : 'burn',
      severity:
        e *
        (channel === 'cold'
          ? dial(AppSettingKeys.responseColdSeverityPerResidual, 1)
          : dial(AppSettingKeys.responseSeverityPerResidual, 1)),
    };
  }
  // Corrosion that survived the covering reaches skin still active.
  if (channel === 'corrosion') {
    if (e < dial(AppSettingKeys.responseNoWoundThreshold, 0.25)) return null;
    return {
      type: 'caustic',
      severity: e * dial(AppSettingKeys.responseSeverityPerResidual, 1),
    };
  }
  // A remaining non-mechanical channel (shock) has no mechanical-fold trauma —
  // its trauma is resolved by the circuit path (`resolveShock`), not here.
  if (!Channels.isMechanicalChannel(channel)) return null;
  if (e < dial(AppSettingKeys.responseNoWoundThreshold, 0.25)) {
    return null; // turned — no meaningful wound reached tissue
  }
  const severity = e * dial(AppSettingKeys.responseSeverityPerResidual, 1);
  let type: TraumaType;
  switch (channel) {
    case 'edge': {
      // ⭐⭐ **The edge ladder** — the blunt channel's fracture rung, given
      // to the edge channel. A cut that keeps going stops being a cut: past
      // the threshold the tissue tears away rather than parting, which is
      // an `avulsion`. Before this, `avulsion` was reachable only from the
      // `'tearing'` passthrough, which nothing in the game produced — a
      // trauma type with no deliverer.
      //
      // ⚠ No bone gate, unlike the blunt rung: what stops a blade taking
      // your hand off is armour and the arm behind it, both of which the
      // fold has already priced into this residual. Bone resists a break;
      // it does not resist being cut through by 3× the energy that opened
      // the skin.
      const avulsion = dial(AppSettingKeys.responseEdgeAvulsionThreshold, 3);
      type = e >= avulsion ? 'avulsion' : 'laceration';
      break;
    }
    case 'point':
      type = 'puncture';
      break;
    case 'blunt': {
      const fracture = dial(AppSettingKeys.responseBluntFractureThreshold, 1.5);
      type = e >= fracture && partHasBone ? 'fracture' : 'contusion';
      break;
    }
  }
  return { type, severity };
}

function severityToBand(severity: number | null): OutcomeBand {
  if (severity === null || severity <= 0) return 'turned';
  if (severity < dial(AppSettingKeys.responseBandGrazeMax, 0.5)) return 'grazes';
  if (severity < dial(AppSettingKeys.responseBandBiteMax, 1.5)) return 'bites';
  return 'bites-deep';
}

function previewBandImpl(
  channel: Channel,
  material: Material | null,
  construction: Construction,
  grade?: Grade,
  condition?: number,
  layerClo: number | null = null,
): OutcomeBand {
  const refEnergy = dial(AppSettingKeys.responsePreviewReferenceEnergy, 2);
  if (construction.isCovering()) {
    // ⭐ **A corrosion preview has to assume an AGENT.** Corrosion is the
    // one channel whose answer is not a property of the covering alone —
    // the same plate sheds lye and is eaten by acid — so "how does this
    // garment do against corrosion" is not a well-formed question without
    // saying against WHAT. The preview names a reference agent
    // (`response.corrosion.previewCorrosiveTo`, seeded `once-living` —
    // what lime attacks, the commonest caustic there is; rubber build:
    // no longer the coarse `organic`) and says so in the readout's own words.
    const agent =
      channel === 'corrosion'
        ? [
            textDial(
              AppSettingKeys.responseCorrosionPreviewCorrosiveTo,
              'once-living',
            ),
          ]
        : [];
    const { residualEnergy } = attenuateImpl(
      channel,
      refEnergy,
      material,
      construction,
      grade,
      condition,
      agent,
      1,
      layerClo,
    );
    const trauma = resolveTraumaImpl(channel, residualEnergy, null, false);
    return severityToBand(trauma ? trauma.severity : null);
  }
  // ⚠ Weapon-delivery is the MECHANICAL shape table and `deliveryFor`
  // throws on anything else. A sword has no thermal or corrosive delivery
  // profile — it is not cold and it does not dissolve you — so a
  // non-mechanical channel on a weapon is honestly `turned`.
  if (!Channels.isMechanicalChannel(channel)) return 'turned';
  // A stock form (riven, sawn) delivers nothing — it is not a weapon.
  if (!construction.isWeapon()) return 'turned';
  const token = construction.deliveryFor(channel);
  if (token === 'none') return 'turned';
  const factor =
    token === 'primary'
      ? 1
      : dial(AppSettingKeys.responseDeliverySecondaryFactor, 0.6);
  const eff =
    refEnergy *
    factor *
    materialScale(material, channel) *
    gradeConditionScale(grade, condition);
  const trauma = resolveTraumaImpl(channel, eff, null, false);
  return severityToBand(trauma ? trauma.severity : null);
}

/**
 * Recursively expand `material`'s composition. `direct` is one level;
 * `flat` aggregates leaf-element weight fractions. Pure elements with a
 * `chemistry.symbol` contribute their full mass to their own symbol (so
 * iron returns `{ Fe: 1 }`); mixtures recursively expand.
 *
 * Cycle-guarded: a composition reference back to an ancestor truncates
 * the walk at that node (defensive — well-formed content shouldn't
 * produce cycles).
 */
function computeComposition(material: Material): MaterialComposition {
  const direct = MixinApi.hasMixture(material) ? material.getComposition() : [];
  const flat: Record<string, number> = {};
  const visited = new Set<string>();
  expandInto(material, 1, flat, visited);
  return {
    material,
    direct: direct.map((e) => ({ ...e })),
    flat,
  };
}

/**
 * Does `material` contain `elementSymbol` anywhere in its recursive
 * composition? Walks the same expansion as {@link computeComposition}
 * and consults the leaf elements' `chemistry.symbol`.
 */
function containsElementOf(material: Material, elementSymbol: string): boolean {
  const flat = computeComposition(material).flat;
  return (flat[elementSymbol] ?? 0) > 0;
}


function isMaterial(stuff: Stuff): stuff is Material {
  // Every kind extends the base, so the base is the test (no duck
  // typing — material decomposition P4).
  return stuff instanceof Material;
}

// ---------- electricity: circuit internals (module-private free functions) ----------
//
// The honest, scale-invariant Ohm's-law core. `I = V/R` and `P = I²R` hold
// at every scale — the shock, the baton, and the deferred substation are one
// formula set. The SHAPE (which property inverts to resistance, the covering
// stack as a series sum) is code; every MAGNITUDE (geometry, floors/ceilings,
// the current bands) is an `electricity.*` dial with a seeded-literal
// fallback. No graph here — that is `ElectricityLogic`; these are the
// per-element primitives it composes.

/** `I = V/R` — current through a path, R floored to dodge divide-by-zero. */
function ohmsCurrentImpl(
  voltage: Quantity<'V'>,
  resistance: Quantity<'Ω'>,
): Quantity<'A'> {
  const floor = dial(AppSettingKeys.electricityResistanceFloorOhms, 1);
  const r = Math.max(resistance.rawValue(), floor);
  return Quantity.of(voltage.rawValue() / r, 'A');
}

/** `P = I²R` — the Joule loss term (seeds the deferred Joule→fire coupling;
 * the honest formula ships now, unused for harm in v1). */
function jouleHeatImpl(
  current: Quantity<'A'>,
  resistance: Quantity<'Ω'>,
): Quantity<'W'> {
  const i = current.rawValue();
  return Quantity.of(i * i * resistance.rawValue(), 'W');
}

/**
 * A body's contact-to-contact resistance. Reads flesh conductivity through
 * a nominal internal-path geometry (`R = (L/A)/σ`) so the material axis is
 * honest; falls back to the dry-skin dial when a body carries no
 * conductivity material. A `wet` body divides by the wet-skin factor (the
 * real reason water is deadly). Floored.
 */
function bodyResistanceImpl(
  material: Material | null,
  wet: boolean,
): Quantity<'Ω'> {
  const floor = dial(AppSettingKeys.electricityResistanceFloorOhms, 1);
  const sigma = material
    ? material.getElectricalConductivity().rawValue()
    : 0;
  let r: number;
  if (sigma > 0) {
    const geo = dial(AppSettingKeys.electricityBodyGeometryFactor, 20000);
    r = geo / sigma;
  } else {
    r = dial(AppSettingKeys.electricityBodyDryResistanceOhms, 100000);
  }
  if (wet) {
    r /= Math.max(1, dial(AppSettingKeys.electricityBodyWetFactor, 100));
  }
  return Quantity.of(Math.max(r, floor), 'Ω');
}

/**
 * The series resistance one material contributes to a path at a contact /
 * covering node — `R = (L/A)/σ`. A conductor (copper) resolves to ~0; an
 * insulator (rubber) resolves to a large-but-finite ceiling (an open break).
 * A null/unknown material reads as an insulator. This is the engine of the
 * armor inversion: metal adds ~0, rubber adds orders of magnitude.
 */
function contactResistanceImpl(
  material: Material | null,
  wet?: ContactWetness,
): Quantity<'Ω'> {
  const maxOhms = dial(AppSettingKeys.electricityContactMaxOhms, 1e12);
  const dry = material ? material.getElectricalConductivity().rawValue() : 0;
  // ⭐ (rubber build) A CALLER of the wet law — owned by storage-and-ice.
  const sigma =
    material && wet && MixinApi.hasPorosity(material)
      ? material.wetProperty(dry, wet.fluidSigma, wet.saturation) : dry;
  if (sigma <= 0) return Quantity.of(maxOhms, 'Ω');
  const geo = dial(AppSettingKeys.electricityContactGeometryFactor, 0.01);
  return Quantity.of(clamp(geo / sigma, 0, maxOhms), 'Ω');
}

/**
 * The covering stack's total series resistance — the sum of each layer's
 * `contactResistance`. NOT the mechanical attenuate fold: shock adds
 * resistances, it doesn't subtract energy. Steel layers barely raise the
 * sum; a rubber/leather layer collapses the current. The armor inversion,
 * emergent from conductivity alone (no `isElectrical` narrowing).
 */
function seriesResistanceOfCoveringStackImpl(
  materials: ReadonlyArray<Material | null>,
): Quantity<'Ω'> {
  let total = 0;
  for (const m of materials) {
    total += contactResistanceImpl(m).rawValue();
  }
  return Quantity.of(total, 'Ω');
}

/**
 * Map a current through a body to the local contact trauma — a `burn` whose
 * severity scales with the current above the burn threshold. Below the
 * threshold there's no burn (perception / tingle only) → `null`. The
 * whole-body outcomes (let-go / tetany / fibrillation → arrest) are the
 * vitals coupling's job, not this local wound.
 */
function resolveShockImpl(current: Quantity<'A'>): TraumaResolution | null {
  const i = Math.max(0, current.rawValue());
  const threshold = dial(AppSettingKeys.electricityBurnThresholdAmps, 0.02);
  if (i < threshold) return null;
  const perAmp = dial(AppSettingKeys.electricityBurnSeverityPerAmp, 10);
  return { type: 'burn', severity: (i - threshold) * perAmp };
}

function expandInto(
  material: Material,
  weight: number,
  acc: Record<string, number>,
  visited: Set<string>
): void {
  const path = material.getTemplatePath();
  if (path && visited.has(path)) return;
  if (path) visited.add(path);

  const direct = MixinApi.hasMixture(material) ? material.getComposition() : [];
  if (direct.length === 0) {
    // Leaf material — credit its own element symbol if it has one.
    const symbol =
      MixinApi.hasElement(material) || MixinApi.hasCompound(material)
        ? material.getChemistry()?.symbol
        : undefined;
    if (symbol) acc[symbol] = (acc[symbol] ?? 0) + weight;
    return;
  }

  for (const entry of direct) {
    const child = MaterialApi.materials().peek(entry.materialPath);
    if (!child) continue;
    expandInto(child, weight * entry.fraction, acc, visited);
  }
}

