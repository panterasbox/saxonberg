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
import type { FabricSpec } from '../material/Construction';
import type { Containable } from '../spatial/Containable';
import type { Slottable } from './Slottable';
import type { Slotted } from './Slotted';
import type BodyPlan from '../../platform/idea/species/BodyPlan';
import type Species from '../species/Species';
import type { Body, SlotCover } from '../species/Body';
import { FOOT_SHARE } from '../species/Inheritance';
import { FIT_SAYS_NOTHING_BELOW, type Measures, type SizeChart, type SizedKind } from './SizeChart';
import type { MarkupAugmenter } from '../../api/mml';
import { GrammarApi } from '../../api/grammar';
import { SpeciesApi } from '../../api/species';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { Quantity, M2K_PER_W_PER_CLO } from '../quantity';
import type { CommandContributions } from '../../api/command';
import type { ActDone, ActPlan, ActRefusal } from '../craft/ActPlan';
import { ExecutionContextApi } from '../../api/execution-context';
import { PerceptionApi } from '../../api/perception';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';

/** One side of a body. */
export type BodySide = 'left' | 'right';

/** A slot on one side of a pair: `wrist:left`. */
const SIDED = /^([a-z-]+):(left|right)$/;

/** The side and the part of a claim on one side of the body, or `null`. */
function sideOf(slots: readonly string[]): { side: BodySide; part: string } | null {
  const m = slots.length === 1 ? SIDED.exec(slots[0]!) : null;
  return m ? { part: m[1]!, side: m[2] as BodySide } : null;
}

export interface Wearable extends Slottable {
  getSlotClaim(bodyPlanPath: string): readonly string[];
  setSlotClaim(bodyPlanPath: string, slots: string[]): void;
  getEligibleBodyPlans(): readonly string[];
  /**
   * ⭐ The slots it goes on a body of this plan, on `side` when one is asked
   * for. A piece claiming one side of a pair (`wrist:left`) goes on either;
   * asked for a side, anything else refuses.
   */
  claimsFor(bodyPlanPath: string, side?: BodySide): { ok: true; slots: readonly string[] } | ActRefusal<'not-sided'>;
  /** The side it is worn on, and of what (`left`, `wrist`), or `null`: worn on no one side, or not worn. */
  sideWorn(): { side: BodySide; part: string } | null;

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
   * k_eff = k_fiber·(1 − loft) + k_air·loft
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
   * `over` is everything on the wearer's foot, outermost first, for a caller
   * that has the stack in hand (a shoe is measured over what is inside it).
   */
  fitOn(wearer: Stuff, over?: readonly Stuff[]): FitReading;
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
  /** Stamp the measurements — `cut`'s job. A shoe is cut to the foot. */
  setCutTo(bodyPlanPath: string, statureM: number, girthIndex: number, footM?: number): void;
  /**
   * ⭐ Cut this piece to a stock size — `size` of the people at `people` (a
   * species path), or of the people its body plan's unsized stock is cut for.
   * Throws a RangeError for a size that people's chart does not make.
   */
  cutToBand(people: string | null, size: string): Promise<void>;
  /**
   * ⭐ Issue this piece to `wearer`: a piece whose row states no cut of its
   * own is cut to the size nearest them. One that states its cut keeps it.
   */
  cutToWearer(wearer: Stuff): Promise<void>;
  /**
   * ⭐ Cut this piece to one body: `wearer`'s own height and girth, or their
   * foot when it is a shoe. False, and nothing cut, when it is worn nowhere
   * on such a body or they cannot be measured.
   */
  cutToBody(wearer: Stuff): boolean;
  /** `made to your foot`, `made to your measure` — `''` unless it was cut to `wearer`'s own body. */
  madeToPhrase(wearer: Stuff): string;
  /** The size this piece is, or `null` for one cut to one body. */
  sizeLabel(): string | null;
  /** The people whose sizes this piece is in: a species path, `''` when nothing sizes it. */
  cutForPeople(): string;
  /** The chart this piece's sizes come from, or `null`. */
  sizeChart(): SizeChart | null;
  /**
   * How this piece sits on `wearer`, in words — said as it goes on (`worn`),
   * or of a piece not on them yet (`would`). `''` for a good fit, and for what
   * covers no part of a body: a ring, a belt, a watch on its strap.
   */
  fitPhrase(wearer: Stuff, when: 'worn' | 'would'): string;
  /** Its size in words, naming the people when they are not `viewer`'s; `''` for none. */
  sizePhrase(viewer: Stuff): string;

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
  getCutToFoot(): number;
  setCutToFoot(value: number): void;
  getCutForSpecies(): string;
  setCutForSpecies(path: string): void;

  /** Does it cover any part of the body it was made for? A ring and a belt do not. */
  coversBody(): boolean;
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
  /**
   * What hobnails, studs or a cut sole do to the grip of a shoe — a multiple
   * of its material's own. `1` for a plain sole.
   */
  getTread(): number;
  setTread(value: number): void;
  /**
   * ⭐ Walked on under `wearer`'s `foot`, over `roughM` meters of the roughest
   * ground (smoother ground counts for less). The sole pays for it: meters
   * against how hard the sole is.
   */
  treadOn(wearer: Stuff, foot: string, roughM: number): void;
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
export type AlterPlan = ActPlan<AlterFacts, AlterFacts, AlterRefusal>;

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
  } & Measures;
  /** The wearer's own measurements; the foot only for a shoe and the girth only for anything else, `0` otherwise. */
  body: Measures;
  /**
   * How much the socks under a shoe add to the foot in it, a share of the
   * foot. `0` for a piece not measured by the foot, and over a bare one.
   */
  takenUp: number;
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
  cut: { bodyPlanPath: '', statureM: 0, girthIndex: 0, footM: 0 },
  body: { statureM: 0, girthIndex: 0, footM: 0 },
  takenUp: 0,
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

/** How each fit is said: as it goes on, and of a piece not on you yet. */
const FIT_WORDS: Readonly<Record<SizedKind, Readonly<Record<'tight' | 'loose' | 'snug', Readonly<Record<'worn' | 'would', string>>>>>> = {
  garments: {
    tight: { worn: 'It is tight on you.', would: 'It would be tight on you.' },
    loose: { worn: 'It hangs loose on you.', would: 'It would hang loose on you.' },
    snug: { worn: '', would: '' },
  },
  shoes: {
    tight: { worn: 'They pinch.', would: 'They would pinch you.' },
    loose: { worn: 'They are loose on you.', would: 'They would be loose on you.' },
    snug: { worn: 'They sit snug over the socks.', would: 'They would sit snug over the socks.' },
  },
};

/**
 * Its size and how it sits on whoever is looking, appended to `look`. Sync,
 * off the piece's own cut and the viewer's own body.
 */
function sizeAugmenter(text: string, host: Stuff, viewer: Stuff): string {
  if (!MixinApi.isWearable(host)) return text;
  const size = host.sizePhrase(viewer);
  const on = MixinApi.isAttired(viewer) && viewer.wears(host);
  // A pair made to one foot has no size, and still fits or does not.
  const fit = host.fitPhrase(viewer, on ? 'worn' : 'would');
  const line = [size, fit].filter((l) => l !== '').join(' ');
  if (line === '') return text;
  return text && text.length > 0 ? `${text}\n\n${line}` : line;
}

/**
 * Who may say what a piece is cut to: whoever is making it, before it is put
 * anywhere (only its maker holds it yet); the piece itself (an alteration, a
 * hot wash); its row and its record.
 */
const WhoeverIsMakingIt = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.NobodyActing,
  SecurityPolicies.FromModule('/platform/idea/TemplateApplier', { includeSubclasses: true }),
  SecurityPolicies.FromTemplate('/platform/idea/TemplateApplier'),
  SecurityPolicies.Custom(
    (_caller, piece) => MixinApi.isContainable(piece as Stuff) && (piece as Stuff & Containable).getContainer() === null,
    'NotPutAnywhereYet',
  ),
);

/** Whoever is acting, on a piece they can lay hands on. */
const WhoeverHasItToHand = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.NobodyActing,
  SecurityPolicies.Custom((_caller, piece) => {
    const actor = ExecutionContextApi.getActor() as Stuff | null;
    return actor !== null && PerceptionApi.canReach(actor, piece as Stuff);
  }, 'WhoeverHasItToHand'),
);

/** The feet that stand in it. */
const WhoeverStandsInIt = SecurityPolicies.AnyOf(
  SecurityPolicies.NobodyActing,
  SecurityPolicies.SelfOnly,
  SecurityPolicies.AllOf(SecurityPolicies.FromMixin('FootingMixin'), SecurityPolicies.SelfSubject(0)),
);

// mixin-order: outside SlottableMixin -- fitsSlot: this layer's answer stands over the inner one's
export function WearableMixin<
  TBase extends MixinConstructor<Stuff & Slottable & Containable>
>(Base: TBase) {
  class WearableMixin extends Base {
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
        'platform/cmd/inventory/wearing/remove-carefully.yaml',
        'platform/cmd/inventory/wearing/remove.yaml',
        'platform/cmd/inventory/wearing/equip.yaml',
        'platform/cmd/inventory/wearing/unequip.yaml',
      ],
      environment: [
        'platform/cmd/inventory/wearing/wear.yaml',
        'platform/cmd/inventory/wearing/remove-carefully.yaml',
        'platform/cmd/inventory/wearing/remove.yaml',
        'platform/cmd/inventory/wearing/equip.yaml',
        'platform/cmd/inventory/wearing/unequip.yaml',
      ],
    };
    /** The size line on `look` — see {@link sizeAugmenter}. */
    static markupAugmenters: MarkupAugmenter[] = [sizeAugmenter];

    static fieldMeta: FieldMeta = {
      slotClaims: { persistent: true, authorable: true },
      cutToBodyPlan: { persistent: true, authorable: true },
      cutToStature: { persistent: true, authorable: true },
      cutToGirth: { persistent: true, authorable: true },
      cutToFoot: { persistent: true, authorable: true },
      cutForSpecies: { persistent: true, authorable: true, authorPicker: 'Species', ref: 'identity:constituent' },
      seamAllowance: { persistent: true, authorable: true },
      tread: { persistent: true, authorable: true },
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
    /** Foot length (m) a shoe was cut to; `0` for anything but a shoe. */
    public cutToFoot = 0;
    /**
     * The people whose sizes it was cut in, a species path — a size is a
     * share of a people's average, so a band cannot be read back without
     * them. `''`: the people the body plan's unsized stock is cut for.
     */
    public cutForSpecies = '';

    public getCutToBodyPlan(): string {
      return this.cutToBodyPlan;
    }
    @CallSecurity(WhoeverIsMakingIt)
    public setCutToBodyPlan(value: string): void {
      if (typeof value !== 'string') {
        throw new TypeError('Wearable.setCutToBodyPlan: must be a string');
      }
      this.cutToBodyPlan = value;
    }
    public getCutToStature(): number {
      return this.cutToStature;
    }
    @CallSecurity(WhoeverIsMakingIt)
    public setCutToStature(value: number): void {
      this.cutToStature = nonNegative('setCutToStature', value);
    }
    public getCutToGirth(): number {
      return this.cutToGirth;
    }
    @CallSecurity(WhoeverIsMakingIt)
    public setCutToGirth(value: number): void {
      this.cutToGirth = nonNegative('setCutToGirth', value);
    }

    public getCutToFoot(): number {
      return this.cutToFoot;
    }
    @CallSecurity(WhoeverIsMakingIt)
    public setCutToFoot(value: number): void {
      this.cutToFoot = nonNegative('setCutToFoot', value);
    }
    public getCutForSpecies(): string {
      return this.cutForSpecies;
    }
    @CallSecurity(WhoeverIsMakingIt)
    public setCutForSpecies(path: string): void {
      this.cutForSpecies = path;
    }

    /** See {@link Wearable.getTread}. */
    public tread = 1;
    public getTread(): number {
      return this.tread;
    }
    public setTread(value: number): void {
      this.tread = nonNegative('setTread', value);
    }

    @CallSecurity(WhoeverStandsInIt)
    public treadOn(_wearer: Stuff, _foot: string, roughM: number): void {
      const self = this as unknown as Stuff;
      if (!(roughM > 0) || !MixinApi.isDurable(self)) return;
      const sole = MixinApi.isTangible(self) ? self.getMaterial() : null;
      const hardness = sole !== null && MixinApi.hasSolidity(sole) ? sole.getHardness().rawValue() : 0;
      self.wear(roughM / (Math.max(1, hardness) * dial(AppSettingKeys.footingSoleLifeM, 3000)));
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
        footM: this.cutToFoot,
      };
    }

    @CallSecurity(WhoeverIsMakingIt)
    public setCutTo(
      bodyPlanPath: string,
      statureM: number,
      girthIndex: number,
      footM = 0,
    ): void {
      this.setCutToBodyPlan(bodyPlanPath);
      this.setCutToStature(statureM);
      this.setCutToGirth(girthIndex);
      this.setCutToFoot(footM);
    }

    @CallSecurity(WhoeverIsMakingIt)
    public async cutToBand(people: string | null, size: string): Promise<void> {
      const plan = await StuffApi.singleton<BodyPlan>(this.getEligibleBodyPlans()[0] ?? '');
      const path = people ?? plan.getSizeChart()?.stockPeople() ?? '';
      const species = path === '' ? null : await StuffApi.singleton<Species>(path);
      const cut = species?.getBodyPlan()?.getSizeChart()?.cutFor(this.sizedKind(plan), size, species) ?? null;
      if (cut === null) {
        throw new RangeError(`Wearable.cutToBand: no size '${size}' is made for '${path}' (${(this as unknown as Stuff).getTemplatePath()})`);
      }
      this.setCutTo(species!.getBodyPlanPath() ?? '', cut.statureM, cut.girthIndex, cut.footM);
      this.setCutForSpecies(path);
    }

    @CallSecurity(WhoeverIsMakingIt)
    public async cutToWearer(wearer: Stuff): Promise<void> {
      if (this.cutToBodyPlan !== '' || !MixinApi.isOrganism(wearer)) return;
      const species = wearer.getSpecies();
      const plan = species?.getBodyPlan();
      const chart = plan?.getSizeChart();
      const people = wearer.getSpeciesPath();
      const body = this.fitOn(wearer).body;
      // Nobody makes sizes for this shape of body, or it cannot be measured.
      if (!species || !plan || !chart || !people || !(body.statureM > 0)) return;
      await this.cutToBand(people, chart.takes(this.sizedKind(plan), body, species).size);
    }

    @CallSecurity(WhoeverIsMakingIt)
    public cutToBody(wearer: Stuff): boolean {
      const plan = MixinApi.isOrganism(wearer) ? wearer.getSpecies()?.getBodyPlan() : null;
      const path = plan?.getTemplatePath() ?? '';
      const { measurable, body } = this.fitOn(wearer);
      if (!plan || !measurable || this.getSlotClaim(path).length === 0) return false;
      this.setCutTo(path, body.statureM, body.girthIndex, body.footM);
      return true;
    }

    public madeToPhrase(wearer: Stuff): string {
      const plan = MixinApi.isOrganism(wearer) ? wearer.getSpecies()?.getBodyPlan() : null;
      if (!plan || this.cutToBodyPlan !== (plan.getTemplatePath() ?? '')) return '';
      const { body, cut } = this.fitOn(wearer);
      const shoe = this.sizedKind(plan) === 'shoes';
      const theirs = shoe
        ? cut.footM === body.footM
        : cut.statureM === body.statureM && cut.girthIndex === body.girthIndex;
      if (!theirs) return '';
      return shoe ? 'made to your foot' : 'made to your measure';
    }

    /**
     * ⭐ Is this a shoe? Everything it covers on such a body is what the body
     * stands on. Read off its slot claims; nothing says it twice.
     */
    private sizedKind(plan: BodyPlan): SizedKind {
      return this.coverOn(plan).stoodOn === 'all' ? 'shoes' : 'garments';
    }

    /** What this piece goes over on such a body — nothing, for a ring or a belt. */
    private coverOn(plan: BodyPlan): SlotCover {
      return plan.getBody().coverOf(this.getSlotClaim(plan.getTemplatePath() ?? ''));
    }

    public coversBody(): boolean {
      const plan = this.planCutFor();
      return plan !== null && this.coverOn(plan).parts.length > 0;
    }

    /** The body plan this piece was made for, as it stands now. */
    private planCutFor(): BodyPlan | null {
      const path = this.cutToBodyPlan || (this.getEligibleBodyPlans()[0] ?? '');
      return path ? (StuffApi.findByTemplatePath<BodyPlan>(path) ?? null) : null;
    }

    public sizeChart(): SizeChart | null {
      return this.planCutFor()?.getSizeChart() ?? null;
    }

    public cutForPeople(): string {
      return this.cutForSpecies || (this.sizeChart()?.stockPeople() ?? '');
    }

    public sizeLabel(): string | null {
      const plan = this.planCutFor();
      const chart = plan?.getSizeChart();
      // A ring or a belt covers nothing, and comes in no size.
      if (!plan || !chart || this.coverOn(plan).parts.length === 0) return null;
      const kind = this.sizedKind(plan);
      if (this.cutToBodyPlan === '') return chart.stockSize(kind);
      const species = StuffApi.findByTemplatePath<Species>(this.cutForPeople());
      return species ? chart.sizeOf(kind, this.getCutTo(), species) : null;
    }

    public sizePhrase(viewer: Stuff): string {
      const size = this.sizeLabel();
      const plan = this.planCutFor();
      if (size === null || plan === null) return '';
      const people = this.cutForPeople();
      const foreign = MixinApi.isOrganism(viewer) && viewer.getSpeciesPath() !== people;
      const name = foreign ? StuffApi.findByTemplatePath<Species>(people)?.getCommonNames()[0] : undefined;
      const whose = name ? GrammarApi.phrase(name, 'indefinite').possessive() : 'a';
      return `${this.sizedKind(plan) === 'shoes' ? 'They are' : 'It is'} ${whose} size ${size}.`;
    }

    public fitPhrase(wearer: Stuff, when: 'worn' | 'would'): string {
      if (!this.coversBody()) return '';
      const fit = this.fitOn(wearer);
      const plan = MixinApi.isOrganism(wearer) ? wearer.getSpecies()?.getBodyPlan() : null;
      if (!fit.measurable || !plan) return '';
      const words = FIT_WORDS[this.sizedKind(plan)];
      if (fit.tightness > FIT_SAYS_NOTHING_BELOW) return words.tight[when];
      if (fit.looseness > FIT_SAYS_NOTHING_BELOW) return words.loose[when];
      // Loose over the bare foot, and the socks fill it.
      const bare = fit.body.footM > 0 && fit.cut.footM > 0 ? 1 - fit.body.footM / fit.cut.footM : 0;
      return fit.takenUp > 0 && bare > FIT_SAYS_NOTHING_BELOW ? words.snug[when] : '';
    }

    /**
     * How much the layers inside this shoe add to the foot, a share of the
     * foot. On the foot already, everything under it; not on yet, the knits
     * there now — socks stay on when shoes are changed, and shoes do not.
     */
    private takenUpUnder(wearer: Stuff, planBody: Body, over: readonly Stuff[] | undefined): number {
      if (!MixinApi.isAttired(wearer)) return 0;
      const id = (this as unknown as Stuff).stuffId;
      let layers = over;
      if (layers === undefined) {
        const foot = planBody.standingParts()[0]!;
        // Nothing else on it, which is asked first: a stack is sorted to be read.
        if (!planBody.getSlotsCovering(foot).some((s) => [...wearer.getOccupants(s.name)].some((o) => o.stuffId !== id))) return 0;
        layers = wearer.coveringAt(foot) as readonly Stuff[];
      }
      const at = layers.findIndex((l) => l.stuffId === id);
      const under =
        at >= 0
          ? layers.slice(at + 1)
          : layers.filter((l) => MixinApi.isConstructed(l) && (l.getConstruction()?.getFabric()?.stretch ?? 1) > 1);
      const kg = under.reduce((sum, l) => sum + (MixinApi.isTangible(l) ? l.getMass().rawValue() : 0), 0);
      return kg * dial(AppSettingKeys.textilesFitSockTakeUpPerKg, 0.35);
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
    @CallSecurity(WhoeverIsMakingIt)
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
        this.cutToFoot = stature * FOOT_SHARE;
      }
      this.cutToStature *= factor;
      this.cutToGirth *= factor;
      this.cutToFoot *= factor;
    }

    public fitOn(wearer: Stuff, over?: readonly Stuff[]): FitReading {
      if (!MixinApi.isOrganism(wearer)) return UNMEASURABLE;
      const species = wearer.getSpecies();
      const plan = species?.getBodyPlan();
      if (!species || !plan) return UNMEASURABLE;
      const planPath = plan.getTemplatePath() ?? '';

      const claims = this.slotClaims[planPath] ?? [];
      const planBody = plan.getBody();
      const { stoodOn } = planBody.coverOf(claims);
      // It goes where others of this shape have a slot and this body has none
      // (a shoe, over a hoof): only what a body stands on is ever closed.
      let own: Body | null = null;
      if (stoodOn !== 'none') {
        own = species.shapesBodies() ? wearer.getBody() : planBody;
        if (own?.closes(claims)) return { ...UNMEASURABLE, wrongBody: true, refused: true };
      }

      const statureM = wearer.bornMeasure('stature') ?? 0;
      if (!(statureM > 0)) return UNMEASURABLE;

      // Stock: the plan's average body, which is the honest reading of
      // "cut for nobody in particular".
      const stock = this.cutToBodyPlan === '';
      const cutPlan = stock ? planPath : this.cutToBodyPlan;
      const planStature = stock ? plan.getBaseStature() : 0;
      // ⭐ A shoe is measured by the foot, and by nothing else.
      if (stoodOn === 'all') {
        const footM = wearer.bornMeasure('foot', own) ?? 0;
        const cutFoot = stock ? planStature * FOOT_SHARE : this.cutToFoot || this.cutToStature * FOOT_SHARE;
        if (!(footM > 0) || !(cutFoot > 0)) return UNMEASURABLE;
        const takenUp = this.takenUpUnder(wearer, planBody, over);
        const raw = (footM * (1 + takenUp)) / cutFoot - 1;
        const give = this.stretchAllowance();
        const off = raw > 0 ? Math.max(0, raw - give) : Math.min(0, raw + give);
        return {
          cut: { bodyPlanPath: cutPlan, statureM: this.cutToStature, girthIndex: this.cutToGirth, footM: cutFoot },
          body: { statureM, girthIndex: 0, footM },
          takenUp,
          distance: Math.abs(off),
          looseness: Math.max(0, -off),
          tightness: Math.max(0, off),
          wrongBody: !stock && cutPlan !== planPath,
          measurable: true,
          refused:
            (!stock && cutPlan !== planPath) ||
            Math.abs(off) > dial(AppSettingKeys.textilesFitRefuseAbove, 0.35),
        };
      }
      const massKg = MixinApi.isTangible(wearer) ? wearer.getMass().rawValue() : 0;
      if (!(massKg > 0)) return UNMEASURABLE;
      const girthIndex = Math.sqrt(massKg / statureM);
      const planMass = stock ? plan.getBaseMass() : 0;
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
          footM: 0,
        },
        body: { statureM, girthIndex, footM: 0 },
        takenUp: 0,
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

    /** Cut it again to another body, as an alteration does, whose hands it is in. */
    @CallSecurity(WhoeverHasItToHand)
    private recut(bodyPlanPath: string, statureM: number, girthIndex: number, footM: number, people: string): void {
      this.setCutTo(bodyPlanPath, statureM, girthIndex, footM);
      this.setCutForSpecies(people);
    }

    public alterPlanFor(
      actor: Stuff,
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
      const { statureM, girthIndex, footM } = fit.body;
      const people = MixinApi.isOrganism(subject) ? (subject.getSpeciesPath() ?? '') : '';
      return {
        ok: true,
        durationMs: Math.round(baseMs / rate),
        effortW: 250,
        facts: { lettingOut },
        onComplete: (): ActDone<AlterFacts, AlterRefusal> => {
          // Taken away before it was done.
          if (!PerceptionApi.canReach(actor, this as unknown as Stuff)) return { ok: false, reason: 'no-subject' };
          this.recut(bodyPlanPath, statureM, girthIndex, footM, people);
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
     * nothing whatever its fiber; linen next to nothing; rubber a band.
     */
    public stretchAllowance(): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isTangible(self)) return 0;
      const material = self.getMaterial('waist') ?? self.getMaterial();
      if (!material) return 0;
      if (!MixinApi.hasSolidity(material)) return 0;
      const elasticity = material.getElasticity().rawValue() / 100;
      if (!(elasticity > 0)) return 0;
      const formStretch = this.fabric()?.stretch ?? 1;
      return (
        elasticity *
        dial(AppSettingKeys.textilesFitStretchWornFraction, 0.04) *
        formStretch
      );
    }

    /** The cloth it is made up in, or null: a ring is made up in none. */
    private fabric(): FabricSpec | null {
      const self = this as unknown as Stuff;
      return MixinApi.isConstructed(self) ? (self.getConstruction()?.getFabric() ?? null) : null;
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

      const loft = this.fabric()?.loft ?? 0;
      const kFiber = material.getThermalConductivity().rawValue();

      // How much of the loft is water rather than air — the ONE wet law
      // on the material (`Material.wetProperty`, storage-and-ice D9).
      const wetness = MixinApi.isWet(self) ? self.getWetness() : 0;
      const kVoid = MixinApi.hasPorosity(material) ? material.wetProperty(K_AIR, K_WATER, wetness) : K_AIR;
      const kEff = kFiber * (1 - loft) + kVoid * loft;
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
      const claim = this.getSlotClaim(bodyPlanPath);
      return claim.includes(slot) || (sideOf(claim) !== null && sideOf([slot])?.part === sideOf(claim)?.part);
    }

    public claimsFor(bodyPlanPath: string, side?: BodySide): { ok: true; slots: readonly string[] } | ActRefusal<'not-sided'> {
      const claim = this.getSlotClaim(bodyPlanPath);
      if (side === undefined) return { ok: true, slots: claim };
      const one = sideOf(claim);
      return one === null ? { ok: false, reason: 'not-sided' } : { ok: true, slots: [`${one.part}:${side}`] };
    }

    public sideWorn(): { side: BodySide; part: string } | null {
      const self = this as unknown as Stuff & Slottable;
      const host = self.getOccupiedHost();
      if (host === null || !MixinApi.isAttired(host) || !host.wears(self)) return null;
      return sideOf(self.occupiedSlots().get(host) ?? []);
    }
  }
  return WearableMixin;
}
