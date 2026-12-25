/**
 * WearableMixin — body-side affordance: "this Stuff can be worn on a
 * body-plan slot."
 *
 * Composes on `Stuff & Slottable + Containable` (the wearable lives in
 * inventory before being worn). Per-body-plan claim: a `slotClaims`
 * record maps a body-plan template path to the ordered list of slot
 * names this wearable claims on that body plan. A boots template
 * declares `[foot:left, foot:right]` on biped, `[hoof:fore-left, …]`
 * on quadruped.
 *
 * Multi-slot claims are atomic — `wear` either claims all slots or
 * none (transactional). The atomicity check lives in the `wear`
 * controller / `Slotted.occupyAll`; the substrate's `Slotted.occupy`
 * is single-slot.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Containable } from '../spatial/Containable';
import type { Slottable } from './Slottable';
import type { Slotted } from './Slotted';
import type BodyPlan from '../../platform/idea/species/BodyPlan';
import { SpeciesApi } from '../../api/species';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { Quantity, M2K_PER_W_PER_CLO } from '../quantity';
import type { CommandContributions } from '../../api/command';
import type { ActPlan, ActRefusal } from '../craft/ActPlan';

export interface Wearable extends Slottable {
  getSlotClaim(bodyPlanPath: string): readonly string[];
  setSlotClaim(bodyPlanPath: string, slots: string[]): void;
  getEligibleBodyPlans(): readonly string[];

  // Persistence-shape accessor pair (default applier).
  getSlotClaims(): Readonly<Record<string, readonly string[]>>;
  setSlotClaims(value: Record<string, string[]>): void;

  /**
   * Thermal insulation this garment contributes when worn, in `clo`.
   *
   * ⚠⚠ **DERIVED, never authored.** The persistent field is gone. A
   * wool coat is warm because wool conducts at 0.04 W/mK and the form
   * traps air, not because somebody typed a number — and an authored
   * `clo` would silently override the whole thermal model, which is
   * exactly what it did.
   *
   * ```
   * clo   = (t / k_eff) / R_CLO            R_CLO = 0.155 m²·K/W
   * t     = mass / (density × A_covered)   effective thickness (m)
   * k_eff = k_fibre·(1 − loft) + k_air·loft
   * ```
   *
   * `loft` is the **construction form's**, so *form sets the band* is
   * not merely an ordering rule — it is a real thermal parameter: a
   * knit traps air and a plain weave does not. `A_covered` comes from
   * this garment's own `slotClaims` × the plan's per-part surface
   * fractions, so a garment states its `clo` **with no wearer**, which
   * is what the inspection card needs.
   *
   * ⭐ **Wet cloth is a different object.** Water floods the loft, and
   * the loft is where the insulation lived — so `k_air` is displaced by
   * `k_water` (23× larger) in proportion to how much water the material
   * can hold. Wet wool retains more than wet linen because
   * `waterAbsorptionCapacity` differs (33% vs 20%), not because
   * anything is special-cased.
   */
  getClo(): Quantity<'clo'>;

  /**
   * How well this garment fits `wearer` — the two derived measurements
   * against the stamp `cut` left.
   *
   * ⭐ **On the GARMENT, not the wearer.** The garment carries `cutTo`
   * and is the thing that fits or does not; the wearer is the argument.
   */
  fitOn(wearer: Stuff): FitReading;
  /**
   * ⭐ The garment SHRANK (cleanliness D10) — hot water, or felting. Its cut
   * scales by `factor` (`0.97` hot water, `0.85` felted); a STOCK garment
   * (no stamp) is first stamped with the plan-average body it was cut for,
   * so it shrinks out of fitting somebody it fitted. Fit is two numbers and
   * the act moves them; nothing else does.
   */
  shrinkCut(factor: number): void;

  /** How far this garment gives round the body (a fraction of girth). */
  stretchAllowance(): number;

  /** The measurements this garment was cut to (`''` plan = stock). */
  getCutTo(): FitReading['cut'];
  /** Stamp the measurements — `cut`'s job. */
  setCutTo(bodyPlanPath: string, statureM: number, girthIndex: number): void;

  // Persistence-shape accessor pairs (default applier). ⚠ THREE named
  // scalars rather than one composite object: a fixed-key composite of
  // three scalars is exactly the case the persistent-fields doctrine
  // says decomposes. (`slotClaims` is the contrasting VARIABLE-key case
  // and stays a raw map.)
  getCutToBodyPlan(): string;
  setCutToBodyPlan(value: string): void;
  getCutToStature(): number;
  setCutToStature(value: number): void;
  getCutToGirth(): number;
  setCutToGirth(value: number): void;

  /**
   * How much cloth is folded into the seams — `cut`'s other output and
   * `alter`'s whole budget. Letting a garment out spends it; there is
   * nowhere else for the cloth to come from.
   *
   * ⚠⚠ **It lives here, beside `cutTo`, and not on the pack's
   * `CutPieces`** — because it has to survive `cut` → `sew` → `alter`,
   * and the thing `sew` produces is a kernel `Garment`. It was on
   * `CutPieces` alone, which made `garment.setSeamAllowance?.()` a
   * silent no-op and `alter --let-out` refuse **every garment in the
   * game** with "was cut close" — a sentence that was never true. The
   * two facts are twins: both are what the CUTTING did to this cloth.
   */
  getSeamAllowance(): number;
  setSeamAllowance(value: number): void;

  /**
   * ⭐ `alter <garment> [for <body>]` — re-cut this garment to `subject`
   * (controller-liquidity W11, Appendix A): the fit threshold, letting out
   * vs taking in, and ⚠⚠ CONSERVATION — letting out spends the cloth
   * folded into the seams, and nothing anywhere makes cloth out of
   * nothing. `instrument` paces the work (`mending`).
   */
  alterPlanFor(actor: Stuff, subject: Stuff, instrument: Stuff | null): AlterPlan | AlterRefusal;
}

/** ⭐ Every reason a garment refuses `alter` — the controller words each. */
export type AlterRefusal =
  /** Nobody measurable to fit it to. */
  | ActRefusal<'no-subject'>
  /** It already fits. */
  | ActRefusal<'already-fits'>
  /** Cut close: nothing folded in the seams to let out. */
  | ActRefusal<'no-allowance'>;

/** The alteration's begin and done facts: which way the seams go. */
export interface AlterFacts {
  lettingOut: boolean;
}

/** An alteration. */
export type AlterPlan = ActPlan<AlterFacts, AlterFacts, never>;

/** A garment within this distance of the body already fits. */
export const ALTER_FITS_BELOW = 0.02;
/** Units of seam allowance one act of letting out spends. */
export const ALTER_ALLOWANCE_PER_ACT = 1;

/**
 * A garment measured against a body — two numbers, one distance, and a
 * signed verdict.
 *
 * ⭐ Deliberately **two numbers, not a tailor's chart**: a stature and a
 * ponderal index `girth = √(mass / stature)`. `massKg` is
 * `Creature.getMass()`, which already reflects composition and will
 * reflect lineage variance — **that is the seam, and it is one line.**
 */
export interface FitReading {
  /** The measurements the garment was cut to. */
  cut: {
    /** `''` = stock, and stock resolves to the plan's average body. */
    bodyPlanPath: string;
    statureM: number;
    girthIndex: number;
  };
  /** The wearer's own measurements. */
  body: { statureM: number; girthIndex: number };
  /** Euclidean relative distance between the two. `0` = cut for you. */
  distance: number;
  /** `0..` — how much bigger the garment is than the body. */
  looseness: number;
  /** `0..` — how much smaller the garment is than the body. */
  tightness: number;
  /**
   * ⚠ A different body plan entirely — a HARD refusal independent of
   * distance, and not redundant with `slotClaims`: a halfling and a
   * dragonborn are both `biped`, so slot matching alone would let the
   * coat on.
   */
  wrongBody: boolean;
  /** Whether the measurements resolved at all (a plan-less host). */
  measurable: boolean;
  /**
   * ⭐ The fit refuses this body outright — it will not go on: the wrong
   * body plan, or a distance past `textiles.fit.refuseAbove` (a coat cut
   * for a halfling fails on a NUMBER). The garment obeys the dial; the
   * dressing verbs read this (controller-liquidity W8 — `equip` read the
   * dial itself).
   */
  refused: boolean;
}

/** The neutral reading — a garment nobody can be measured against. */
const UNMEASURABLE: FitReading = Object.freeze({
  cut: { bodyPlanPath: '', statureM: 0, girthIndex: 0 },
  body: { statureM: 0, girthIndex: 0 },
  distance: 0,
  looseness: 0,
  tightness: 0,
  wrongBody: false,
  measurable: false,
  refused: false,
});

/** Thermal conductivity of still air, W/(m·K). (A body's coat uses the same law.) */
export const K_AIR = 0.026;
/** Thermal conductivity of water, W/(m·K) — ~23× air's. */
export const K_WATER = 0.6;
/** One clo, in m²·K/W — the unit's definition, beside the unit. */
const R_CLO = M2K_PER_W_PER_CLO;

/** Clo dials, with seeded-literal fallbacks (pre-warm / test safe). */
const CLO_DEFAULTS = {
  /** Reference whole-body surface area (m²) — a biped-ish adult. */
  REFERENCE_SURFACE_M2: 1.8,
  /** Surface share assumed when a garment claims no resolvable slots. */
  DEFAULT_COVERED_FRACTION: 0.3,
} as const;

/** Validate a non-negative finite measurement, naming the setter. */
function nonNegative(setter: string, value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `Wearable.${setter}: must be a finite, non-negative number, got ${value}`,
    );
  }
  return value;
}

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

// mixin-order: outside SlottableMixin -- fitsSlot: this layer's answer stands over the inner one's
export function WearableMixin<
  TBase extends MixinConstructor<Stuff & Slottable & Containable>
>(Base: TBase) {
  return class WearableMixin extends Base {
    static _mixinName = 'WearableMixin';

    /**
     * ⚠⚠ A wearable in reach affords `wear`/`remove`, and either kind of
     * equippable affords the `equip`/`unequip` orchestrators — the
     * `WieldableMixin` pattern beside it, and the `get`/`drop` pattern on
     * `ContainerMixin` before that.
     *
     * ⭐⭐ Without this the four verbs are UNREACHABLE. `help wear`
     * printed a full entry and `wear <anything>` answered "I don't
     * understand 'wear'" — because `help` reads the catalogue and
     * dispatch needs the verb AFFORDED. Nothing in the tree contributed
     * `wear.yaml`, `remove.yaml`, `equip.yaml` or `unequip.yaml`.
     *
     * ⚠ `wear`/`remove` were dead on master too, not just here — the
     * wardrobe stanza (`wear set`) rode a verb nobody could type. Found
     * by DRIVING; no test catches it, because a controller test skips
     * the binder and an affordance is wiring.
     */
    static commandContributions: CommandContributions = {
      self: [],
      peers: [],
      // ⭐ `inventory` is the load-bearing axis: you put on what you are
      // CARRYING. `environment` too, so a coat on the floor affords the
      // verb you would reach for looking at it.
      inventory: [
        'platform/cmd/inventory/wearing/wear.yaml',
        'platform/cmd/inventory/wearing/remove.yaml',
        'platform/cmd/inventory/wearing/equip.yaml',
        'platform/cmd/inventory/wearing/unequip.yaml',
      ],
      environment: [
        'platform/cmd/inventory/wearing/wear.yaml',
        'platform/cmd/inventory/wearing/remove.yaml',
        'platform/cmd/inventory/wearing/equip.yaml',
        'platform/cmd/inventory/wearing/unequip.yaml',
      ],
    };
    static fieldMeta: FieldMeta = {
      slotClaims: { persistent: true, authorable: true },
      cutToBodyPlan: { persistent: true, authorable: true },
      cutToStature: { persistent: true, authorable: true },
      cutToGirth: { persistent: true, authorable: true },
      seamAllowance: { persistent: true, authorable: true },
    };

    /**
     * Per-body-plan slot claims. `bodyPlanPath` → ordered list of slot
     * names. Empty / absent = ineligible on that body plan.
     */
    public slotClaims: Record<string, string[]> = {};

    /**
     * The body plan this garment was cut for. `''` = **stock**, and
     * that is the load-bearing default: every shipped row carries no
     * stamp and therefore reads as an ill-fitting hand-me-down against
     * the plan's average body, with **no content edit**.
     */
    public cutToBodyPlan = '';
    /** Stature (m) the garment was cut to. */
    public cutToStature = 0;
    /** Ponderal index the garment was cut to. */
    public cutToGirth = 0;

    public getCutToBodyPlan(): string {
      return this.cutToBodyPlan;
    }
    public setCutToBodyPlan(value: string): void {
      if (typeof value !== 'string') {
        throw new TypeError('Wearable.setCutToBodyPlan: must be a string');
      }
      this.cutToBodyPlan = value;
    }
    public getCutToStature(): number {
      return this.cutToStature;
    }
    public setCutToStature(value: number): void {
      this.cutToStature = nonNegative('setCutToStature', value);
    }
    public getCutToGirth(): number {
      return this.cutToGirth;
    }
    public setCutToGirth(value: number): void {
      this.cutToGirth = nonNegative('setCutToGirth', value);
    }

    /** Cloth folded into the seams — see {@link Wearable.getSeamAllowance}. */
    public seamAllowance = 0;
    public getSeamAllowance(): number {
      return this.seamAllowance;
    }
    public setSeamAllowance(value: number): void {
      this.seamAllowance = nonNegative('setSeamAllowance', value);
    }

    public getCutTo(): FitReading['cut'] {
      return {
        bodyPlanPath: this.cutToBodyPlan,
        statureM: this.cutToStature,
        girthIndex: this.cutToGirth,
      };
    }

    public setCutTo(
      bodyPlanPath: string,
      statureM: number,
      girthIndex: number,
    ): void {
      this.setCutToBodyPlan(bodyPlanPath);
      this.setCutToStature(statureM);
      this.setCutToGirth(girthIndex);
    }

    /**
     * Measure this garment against `wearer` — see {@link FitReading}.
     *
     * ⭐ An ABSENT stamp is not an error: it means *stock*, and stock
     * resolves to the wearer's body plan's average. So a shipped row
     * fits a near-average body passably and an unusual one badly, which
     * is exactly what off-the-rack clothing does, and it needs no
     * authored fallback.
     */
    public shrinkCut(factor: number): void {
      if (!(factor > 0) || factor >= 1) return;
      if (this.cutToBodyPlan === '') {
        const planPath = Object.keys(this.slotClaims)[0] ?? '';
        const plan = planPath
          ? StuffApi.findByTemplatePath<BodyPlan>(planPath)
          : null;
        const stature = plan?.getBaseStature() ?? 0;
        const mass = plan?.getBaseMass() ?? 0;
        if (!(stature > 0) || !(mass > 0)) return;
        this.cutToBodyPlan = planPath;
        this.cutToStature = stature;
        this.cutToGirth = Math.sqrt(mass / stature);
      }
      this.cutToStature *= factor;
      this.cutToGirth *= factor;
    }

    public fitOn(wearer: Stuff): FitReading {
      if (!MixinApi.isOrganism(wearer)) return UNMEASURABLE;
      const species = wearer.getSpecies();
      const plan = species?.getBodyPlan();
      if (!species || !plan) return UNMEASURABLE;
      const planPath = plan.getTemplatePath() ?? '';

      const statureM = wearer.bornMeasure('stature') ?? 0;
      const massKg = MixinApi.isTangible(wearer)
        ? wearer.getMass().rawValue()
        : 0;
      if (!(statureM > 0) || !(massKg > 0)) return UNMEASURABLE;
      const girthIndex = Math.sqrt(massKg / statureM);

      // Stock: the plan's average body, which is the honest reading of
      // "cut for nobody in particular".
      const stock = this.cutToBodyPlan === '';
      const cutPlan = stock ? planPath : this.cutToBodyPlan;
      const planMass = plan.getBaseMass();
      const planStature = plan.getBaseStature();
      const cutStature = stock ? planStature : this.cutToStature;
      const cutGirth =
        stock
          ? planStature > 0 && planMass > 0
            ? Math.sqrt(planMass / planStature)
            : 0
          : this.cutToGirth;
      if (!(cutStature > 0) || !(cutGirth > 0)) return UNMEASURABLE;

      const dStature = (statureM - cutStature) / cutStature;
      const rawGirth = (girthIndex - cutGirth) / cutGirth;
      // ⭐ Stretch (rubber build): within the garment's give, being
      // tight costs nothing and being loose is taken up. It is the GIRTH
      // that gives — a waistband goes round you, it does not make the
      // legs longer — so a tall body is still short in the leg.
      const give = this.stretchAllowance();
      const dGirth =
        rawGirth > 0 ? Math.max(0, rawGirth - give) : Math.min(0, rawGirth + give);
      const distance = Math.hypot(dStature, dGirth);
      // Signed: the garment is LOOSE when it was cut for a bigger body.
      const signed = (dStature + dGirth) / 2;

      return {
        cut: {
          bodyPlanPath: cutPlan,
          statureM: cutStature,
          girthIndex: cutGirth,
        },
        body: { statureM, girthIndex },
        distance,
        looseness: signed < 0 ? -signed : 0,
        tightness: signed > 0 ? signed : 0,
        wrongBody: !stock && cutPlan !== planPath,
        measurable: true,
        refused:
          (!stock && cutPlan !== planPath) ||
          distance > dial(AppSettingKeys.textilesFitRefuseAbove, 0.35),
      };
    }

    public alterPlanFor(
      _actor: Stuff,
      subject: Stuff,
      instrument: Stuff | null,
    ): AlterPlan | AlterRefusal {
      const plan = MixinApi.isOrganism(subject) ? subject.getSpecies()?.getBodyPlan() : null;
      const fit = this.fitOn(subject);
      if (!plan || !fit.measurable) return { ok: false, reason: 'no-subject' };
      if (fit.distance < ALTER_FITS_BELOW) return { ok: false, reason: 'already-fits' };
      // ⚠⚠ Letting out needs cloth already folded into the seams; taking
      // in is just cutting and is always available.
      const lettingOut = fit.tightness > 0;
      const allowance = this.seamAllowance;
      if (lettingOut && allowance < ALTER_ALLOWANCE_PER_ACT) {
        return { ok: false, reason: 'no-allowance' };
      }
      const baseMs = dial('tailoring.alter.baseMs', 25 * 60 * 1000);
      const rate =
        instrument && MixinApi.isTool(instrument) && instrument.hasCapability('mending')
          ? instrument.capabilityRate('mending')
          : 1;
      const bodyPlanPath = plan.getTemplatePath() ?? '';
      const { statureM, girthIndex } = fit.body;
      return {
        ok: true,
        durationMs: Math.round(baseMs / rate),
        effortW: 250,
        facts: { lettingOut },
        onComplete: () => {
          this.setCutTo(bodyPlanPath, statureM, girthIndex);
          if (lettingOut) this.setSeamAllowance(allowance - ALTER_ALLOWANCE_PER_ACT);
          return { ok: true, facts: { lettingOut } };
        },
      };
    }

    /**
     * How far this garment gives round the body, as a fraction of its
     * girth: `elasticity × textiles.fit.stretchWornFraction × the form's
     * stretch` (rubber build). ⭐ The material is the `waist`
     * detail's when one is set — an elastic-waisted pair of trousers is a
     * row whose waist names rubber — else the garment's own. A felt gives
     * nothing whatever its fibre; linen next to nothing; rubber a band.
     */
    public stretchAllowance(): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isTangible(self)) return 0;
      const material = self.getMaterial('waist') ?? self.getMaterial();
      if (!material) return 0;
      if (!MixinApi.hasSolidity(material)) return 0;
      const elasticity = material.getElasticity().rawValue() / 100;
      if (!(elasticity > 0)) return 0;
      const form = MixinApi.isConstructed(self)
        ? self.getConstruction()
        : null;
      const formStretch = form?.getFabric()?.stretch ?? 1;
      return (
        elasticity *
        dial(AppSettingKeys.textilesFitStretchWornFraction, 0.04) *
        formStretch
      );
    }

    /**
     * Derive this garment's insulation from physics — see the interface
     * docstring for the arithmetic. Returns `0 clo` whenever a term is
     * missing (no material, no mass, no density): an unmodelled garment
     * insulates nothing, which is honest rather than a guess.
     */
    public getClo(): Quantity<'clo'> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isTangible(self)) return Quantity.of(0, 'clo');
      const material = self.getMaterial();
      if (!material) return Quantity.of(0, 'clo');

      const density = material.getDensity().rawValue();
      if (!(density > 0)) return Quantity.of(0, 'clo');

      // ⚠ `getMass()` is already wetness-aware (Tangible), so a soaked
      // garment is heavier here — thicker, which alone would make it
      // WARMER. The flooded loft below is what actually decides, and it
      // dominates: water conducts 23× better than the air it displaced.
      const massKg = self.getMass().rawValue();
      if (!(massKg > 0)) return Quantity.of(0, 'clo');

      const area = this.coveredAreaM2();
      if (!(area > 0)) return Quantity.of(0, 'clo');

      const thickness = massKg / (density * area);

      const form = MixinApi.isConstructed(self)
        ? self.getConstruction()
        : null;
      const loft = form?.getFabric()?.loft ?? 0;
      const kFibre = material.getThermalConductivity().rawValue();

      // How much of the loft is water rather than air — the ONE wet law
      // on the material (`Material.wetProperty`, storage-and-ice D9).
      const wetness = MixinApi.isWet(self) ? self.getWetness() : 0;
      const kVoid = MixinApi.hasPorosity(material) ? material.wetProperty(K_AIR, K_WATER, wetness) : K_AIR;
      const kEff = kFibre * (1 - loft) + kVoid * loft;
      if (!(kEff > 0)) return Quantity.of(0, 'clo');

      return Quantity.of(thickness / kEff / R_CLO, 'clo');
    }

    /**
     * The body surface this garment covers, in m² — its own
     * `slotClaims` resolved against a body plan's per-part surface
     * fractions.
     *
     * ⭐ Deliberately **wearer-free**: a garment states its insulation
     * on a shop shelf, which is what the inspection card needs. It uses
     * the first body plan it declares a claim for; a garment claiming
     * nothing resolvable falls back to a dialed share.
     */
    protected coveredAreaM2(): number {
      const surface = dial(
        AppSettingKeys.textilesCloReferenceSurfaceM2,
        CLO_DEFAULTS.REFERENCE_SURFACE_M2,
      );
      const fallback =
        surface *
        dial(
          AppSettingKeys.textilesCloDefaultCoveredFraction,
          CLO_DEFAULTS.DEFAULT_COVERED_FRACTION,
        );
      const planPath = Object.keys(this.slotClaims)[0];
      if (!planPath) return fallback;
      const plan = StuffApi.findByTemplatePath<BodyPlan>(planPath);
      if (!plan) return fallback;
      const parts = new Set<string>();
      for (const slotName of this.slotClaims[planPath] ?? []) {
        const spec = plan.getSlots().find((s) => s.name === slotName);
        for (const part of spec?.covers ?? []) parts.add(part);
      }
      let fraction = 0;
      const body = plan.getBody();
      for (const part of parts) fraction += body.getPartSurfaceFraction(part);
      return fraction > 0 ? surface * fraction : fallback;
    }

    public getSlotClaims(): Readonly<Record<string, readonly string[]>> {
      return this.slotClaims;
    }

    public setSlotClaims(value: Record<string, string[]>): void {
      this.slotClaims = value;
    }

    public getSlotClaim(bodyPlanPath: string): readonly string[] {
      return this.slotClaims[bodyPlanPath] ?? [];
    }

    public setSlotClaim(bodyPlanPath: string, slots: string[]): void {
      this.slotClaims[bodyPlanPath] = slots;
    }

    public getEligibleBodyPlans(): readonly string[] {
      return Object.keys(this.slotClaims);
    }

    public fitsSlot(host: Stuff & Slotted, slot: string): boolean {
      const bodyPlanPath = SpeciesApi.tryGetBodyPlanPath(host);
      if (!bodyPlanPath) return false;
      return this.getSlotClaim(bodyPlanPath).includes(slot);
    }
  };
}
