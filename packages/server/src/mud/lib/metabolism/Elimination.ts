/**
 * EliminationMixin — ⭐⭐ **what a digesting body puts out** (sanitation N1).
 *
 * Metabolism had no output: water and food went in, reserves rose and fell,
 * and nothing left but by `vomit`. This is the other end. A body whose kind
 * produces waste (`WasteMixin` on its species, D4) keeps two stocks in
 * physical units — the **bladder** in litres and the **bowel** in kg — and
 * fills them on metabolism's own slice, so every freeze metabolism already
 * honours (linkdead, out of the story, the night's slices, a world held
 * still) is honoured here for free. There is no second clock.
 *
 * ⭐ **Stocks, not reserves** (D1). A reserve would appear in every reserve
 * reader and inherit the floor-effect cascades; a bladder is not a pool the
 * body draws on. What it holds scales with the body's mass: 0.5 L and
 * 0.4 kg at 70 kg (`body.relief.bladderL` · `body.relief.bowelKg`).
 *
 * ⭐ **The fill** (D2), per slice, in the overrides below:
 * - the kidney's share of the basal water drain (`basalDrain`), falling
 *   under the 30 % thirst line and halved asleep;
 * - the water absorbed that a full hydration reserve could not hold — drink
 *   more and you go more (`absorbDigestion`, measured around the shipped one);
 * - a diuretic's draw: alcohol grams and caffeine points absorbed, each × a
 *   dial, taken OUT of hydration — alcohol and coffee make you go sooner.
 * Sweat lowers hydration elsewhere, so a sweating body spills less.
 *
 * ⭐ **Fiber is derived** (D3): what a food's row does not account for as
 * water, carb, sugar, fat or protein is the residue that waits in the gut
 * (`gutTransitKg`) and moves to the bowel as the stomach empties.
 *
 * ⭐ **The urge** is a band over the fuller of the two (D5): `could` 40 %,
 * `need` 70 %, `now` 90 %; a cramping gut (`bowelWaterL`) reads `now`. The
 * body tells it in words (`ExertingMixin`'s ladder) and the mind feels it
 * (`EquanimityMixin`'s `relief` feed). A body that holds it accrues
 * `urgentDwellS` while awake at `now` — the long hold toward the limit.
 *
 * Composed by `Creature`, directly outer of `MetabolicMixin` (it overrides
 * that layer's slice, intake and vomit, each chaining `super`). ⚠ Metabolism's
 * reconcile brings the heat budget current FIRST, inside its reentry guard
 * (#317, D32); nothing here re-solves the regulation or reconciles — the
 * reads below are of stored state only.
 */

import type { FieldMeta, NestingConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Reserved } from '../reserve/Reserved';
import type { Vitals } from '../vitals/Vitals';
import type { Organism } from '../species/Organism';
import type { Tangible } from '../material/Tangible';
import type Material from '../material/Material';
import type { BulkPayload } from '../bulk/Bulkable';
import type { ActPlan, ActRefusal } from '../craft/ActPlan';
import type { CommandContributions } from '../../api/command';
import type { VitalEffect } from '../../platform/idea/Condition';
import { METABOLIC_DEFAULTS, type MetabolicMixin } from './Metabolic';
import { Quantity } from '../quantity';
import { CarriedLoads, type CarriedLoad } from '../cleanliness/CarriedLoads';
import type { Soilable } from '../cleanliness/Soilable';
import { MixinApi } from '../../api/mixin';
import { MaterialApi } from '../../api/material';
import Toilet, { type ToiletUse } from '../../platform/thing/Toilet';
import Booth from '../../platform/thing/Booth';
import Location from '../place/Location';
import { WasteLoad } from '../supply/WasteSink';
import { ConditionApi } from '../../api/condition';
import { ParcelApi } from '../../api/parcel';
import { AccountabilityApi } from '../../api/accountability';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { StuffApi } from '../../api/stuff';
import { PerceptionApi } from '../../api/perception';
import { ExecutionContextApi } from '../../api/execution-context';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePathPrefixes } from '../paths';
import { DirtKinds } from '../cleanliness/DirtKind';

/** The urge's bands, emptiest first — a closed, ordinal vocabulary (D5). */
export const URGE_BANDS = ['none', 'could', 'need', 'now'] as const;
export type UrgeBand = (typeof URGE_BANDS)[number];

/** The nutrient tags a food's row accounts its digested mass by (D3). */
const DIGESTED_TAGS = ['water', 'carb', 'sugar', 'fat', 'protein'] as const;

/** A row's `nutrientAmounts` unit: mg, read per kg of the material (D33). */
const MG_PER_KG = 1_000_000;

/** The reference body the capacities are quoted for (metabolism's own). */
const REFERENCE_MASS_KG = 70;

/**
 * A stock is DUE once it holds this share of what it holds full (D6): a body
 * that has just gone has nothing to go with, and one past a tenth can.
 */
const DUE_SHARE = 0.1;

/** What a body's output is, by the rows W1 shipped (D37). */
const URINE_PATH = '/stuff/idea/material/bulk/urine';
const WASTE_PATH = '/stuff/idea/material/organic/waste';

/** The dirt kinds a body's output leaves where it lands. */
const URINE_DIRT = DirtKinds.URINE;
const FECES_DIRT = DirtKinds.FECES;

/** Dirt per litre of urine on a floor, and per kg of the bowel (D6): a
 * bladder's worth reads *urine-stained*, a bowel's *fouled*. */
const URINE_LOAD_PER_L = 0.6;
const FECES_LOAD_PER_KG = 1.5;

/** What going leaves on each hand (D7): a little of the bladder's; of the
 * bowel's, a little with paper and a good deal more without. */
const HAND_URINE = 0.1;
const HAND_FECES_PAPER = 0.12;
const HAND_FECES_BARE = 0.5;

/** Sheets of paper a bowel movement spends (D7). */
const SHEETS_PER_USE = 4;

/** The tag a paper material carries when it is the kind you wipe with (D25). */
const TOILET_PAPER_TAG = 'toilet-paper';

/** Waste's density, kg/L — its row's 1050 kg/m³ (the bowel into a vessel). */
const WASTE_KG_PER_L = 1.05;

/** What you go with: the bladder, the bowel, or whichever is due (D6). */
export type ExcretionOnly = 'bladder' | 'bowel';

/**
 * ⭐ `relieve`, asked of the body (D6): where — a vessel, `here` (the floor
 * or the ground), or `null` (a toilet in reach; the place's answer) — and
 * optionally only one of the two.
 */
export interface ExcretionRequest {
  where: 'here' | Stuff | null;
  only?: ExcretionOnly | null;
}

/** Why a body did not go — each a reason row (`reasons/relief/`). */
export type ExcretionReason =
  | 'relief-does-not'
  | 'relief-not-due'
  | 'relief-none-here'
  | 'relief-elsewhere'
  | 'relief-through-door'
  | 'relief-use-stall'
  | 'relief-wont-do'
  | 'relief-not-empty'
  | 'relief-vessel-full';

/** The facts a refusal's row words: the vessel's name, its article. */
export type ExcretionRefusal = ActRefusal<ExcretionReason, Readonly<Record<string, string>>>;

/** How hydrated the body was, by the colour of what it passed (D7). */
export type UrineRead = 'pale' | 'yellow' | 'dark';

/** What going did — the controller words this and nothing else. */
export interface ExcretionDone {
  /** Where it went. */
  sink: 'here' | 'vessel' | 'toilet';
  /**
   * At a toilet: it `flushed`, the bowl `kept` it (it won't flush), or the
   * bowl was `full` and nothing went; `null` elsewhere.
   */
  toilet: ToiletUse | null;
  /** The vessel's bare noun (`cup`, `chamber pot`), when there was one. */
  vessel: string | null;
  /** A vessel smaller than a pot, filled (*You fill the cup.*). */
  filled: boolean;
  bladder: boolean;
  bowel: boolean;
  /** For a bowel: paper was to hand (`null` when the bowel did not go). */
  paper: boolean | null;
  /** Set only when the bladder emptied — the body's own water read. */
  urine: UrineRead | null;
  /**
   * At a toilet in a shut enclosure (a stall): the enclosure, whose place
   * hears the flush and never the use (sanitation, what others see).
   */
  enclosure?: Booth;
}

/** The plan `relieve` engages. */
export type ExcretionPlan = ActPlan<undefined, ExcretionDone, ExcretionRefusal>;

/** Numeric AppSetting read, falling back to the seeded literal (the `Metabolic.ts` shape). */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet no settings bag stands (a unit world): the seeded literal is the dial
    return fallback;
  }
}

/** The one switch (D4): `on` unless a game set it `off`. */
function reliefOn(): boolean {
  try {
    return AppApi.setting(AppSettingKeys.bodyReliefMode) !== 'off';
  } catch {
    // @quiet no settings bag stands (a unit world): the shipped default is on
    return true;
  }
}

function assertFiniteNonNeg(value: number, what: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${what}: expected a finite number >= 0, got ${String(value)}`);
  }
}

/** The metabolism layer as a class — its protected slice, intake and stomach. */
type MetabolicBody = InstanceType<ReturnType<typeof MetabolicMixin>>;

/** What elimination composes over: a digesting body. */
export type EliminationHost = Stuff & Reserved & Vitals & Organism & Tangible & MetabolicBody;

/** The public surface (sanitation N1). */
export interface Elimination {
  /** Does this body make waste now — its kind's capability, living, the switch on? */
  producesWaste(): boolean;
  /** The urge, from stored state (never reconciles): `none` · `could` · `need` · `now`. */
  urgeBand(): UrgeBand;
  /** ⭐ Gone unseen: the stocks to zero, nothing deposited anywhere — an
   * off-stage return, a role's fresh body, a staged feed. */
  emptyUnseen(): void;
  /** What the bladder holds, litres. */
  getBladderL(): number;
  /** What the bowel holds, kg. */
  getBowelKg(): number;
  /** The water a gut infection drains by the bowel, litres. */
  getBowelWaterL(): number;
  /** The residue still in the gut, on its way to the bowel, kg. */
  getGutTransitKg(): number;
  /** Game seconds held, awake, at `now`. */
  getUrgentDwellS(): number;
  setBladderL(value: number): void;
  setBowelKg(value: number): void;
  setBowelWaterL(value: number): void;
  setGutTransitKg(value: number): void;
  setUrgentDwellS(value: number): void;
  /** A gut infection's water is in the bowel — the urge is a cramp. */
  isCramping(): boolean;
  /**
   * ⭐ `relieve` (D6): what is due and where it can go — an instant plan, or
   * a refusal by its reason row. The decision is the body's; the verb only
   * words it.
   */
  excretionPlanFor(req: ExcretionRequest): Promise<ExcretionPlan | ExcretionRefusal>;
  /**
   * ⭐ The limit (D5): held at *need to go now* past the long hold, the body
   * goes where it stands — its underlayer and the floor under it soiled —
   * and the need is gone. Once, plainly.
   */
  loseControl(): void;
}

// mixin-order: outside MetabolicMixin -- integrateSlice, absorbDigestion, basalDrain, routeIntake, onMetabolismReconciled, vomit: this layer wraps the inner one's
export function EliminationMixin<TBase extends NestingConstructor<EliminationHost>>(Base: TBase) {
  return class EliminationMixin extends Base implements Elimination {
    static _mixinName = 'EliminationMixin';

    /** ⭐ `relieve` is innate, as `vomit` is: every body that fills has it. */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/bulk/relieve.yaml'],
    };

    /** The body's own snapshot carries them (`holder_snapshots`); a body that
     * makes no waste reads zero in every one. */
    static fieldMeta: FieldMeta = {
      bladderL: { persistent: true, runtimeState: true },
      bowelKg: { persistent: true, runtimeState: true },
      bowelWaterL: { persistent: true, runtimeState: true },
      gutTransitKg: { persistent: true, runtimeState: true },
      urgentDwellS: { persistent: true, runtimeState: true },
    };

    public bladderL = 0;
    public bowelKg = 0;
    public bowelWaterL = 0;
    public gutTransitKg = 0;
    public urgentDwellS = 0;

    // ---------- restore doors (invariants on the setter) ----------

    public setBladderL(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBladderL');
      this.bladderL = value;
    }
    public setBowelKg(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBowelKg');
      this.bowelKg = value;
    }
    public setBowelWaterL(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setBowelWaterL');
      this.bowelWaterL = value;
    }
    public setGutTransitKg(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setGutTransitKg');
      this.gutTransitKg = value;
    }
    public setUrgentDwellS(value: number): void {
      assertFiniteNonNeg(value, 'EliminationMixin.setUrgentDwellS');
      this.urgentDwellS = value;
    }

    public getBladderL(): number { return this.bladderL; }
    public getBowelKg(): number { return this.bowelKg; }
    public getBowelWaterL(): number { return this.bowelWaterL; }
    public getGutTransitKg(): number { return this.gutTransitKg; }
    public getUrgentDwellS(): number { return this.urgentDwellS; }

    // ---------- who, and how full ----------

    public producesWaste(): boolean {
      const self = this as unknown as EliminationHost;
      if (!self.isLivingBody()) return false;
      // ⭐ A kind declares it by composing `Waste` (D4); a body citing no
      // species has declared nothing, and makes nothing.
      if (!MixinApi.hasWaste(self.getSpecies())) return false;
      return reliefOn();
    }

    /**
     * @hook Does this body HOLD it until it chooses to go (and so meet the
     * limit if it never does)? `false` — an animal goes where it stands when
     * it is due. `Character` answers `true`; `KeptAnimal` its `housetrained`.
     */
    protected holdsIt(): boolean {
      return false;
    }

    /** The mass factor every capacity scales by (D1). */
    private massFactor(): number {
      const kg = (this as unknown as EliminationHost).getMass().rawValue();
      return kg > 0 ? kg / REFERENCE_MASS_KG : 1;
    }

    private bladderCapL(): number {
      return dial(AppSettingKeys.bodyReliefBladderL, 0.5) * this.massFactor();
    }

    private bowelCapKg(): number {
      return dial(AppSettingKeys.bodyReliefBowelKg, 0.4) * this.massFactor();
    }

    public urgeBand(): UrgeBand {
      // ⭐ A cramping gut is `now` whatever the fill (D8's water by the bowel).
      if (this.bowelWaterL > 1e-9) return 'now';
      const bladder = this.bladderL / this.bladderCapL();
      const bowel = this.bowelKg / this.bowelCapKg();
      const pct = Math.max(bladder, bowel) * 100;
      if (pct >= dial(AppSettingKeys.bodyReliefNowPct, 90)) return 'now';
      if (pct >= dial(AppSettingKeys.bodyReliefNeedPct, 70)) return 'need';
      if (pct >= dial(AppSettingKeys.bodyReliefCouldPct, 40)) return 'could';
      return 'none';
    }

    public emptyUnseen(): void {
      this.bladderL = 0;
      this.bowelKg = 0;
      this.bowelWaterL = 0;
      this.urgentDwellS = 0;
    }

    // ---------- the fill, on metabolism's slice ----------

    /** Litres into the bladder, held to what it holds. */
    private fillBladder(litres: number): void {
      if (!(litres > 0)) return;
      this.bladderL = Math.min(this.bladderCapL(), this.bladderL + litres);
    }

    /** Hydration's level, % of capacity, off storage (no reconcile). */
    private hydrationPct(): number {
      const r = (this as unknown as Reserved).reserves['hydration'];
      return r && r.capacityValue > 0 ? (r.currentValue / r.capacityValue) * 100 : 0;
    }

    /** Hydration's points as stored (the unit `routeIntake` yields in). */
    private hydrationPoints(): number {
      return (this as unknown as Reserved).reserves['hydration']?.currentValue ?? 0;
    }

    /** Litres per hydration point — the water route's own yield. */
    private litresPerPoint(): number {
      const yieldPerLitre = this.routeTag('water')?.yieldPerLitre ?? 0;
      return yieldPerLitre > 0 ? 1 / yieldPerLitre : 0;
    }

    /**
     * The slice, then the hold (D5): a body that holds it accrues the dwell
     * while awake at `now`, and starts again once it is under `now`. Asleep it
     * neither accrues nor restarts — so a night (the absence's slices) never
     * brings the limit nearer.
     */
    protected override integrateSlice(sliceSec: number): void {
      super.integrateSlice(sliceSec);
      if (!this.producesWaste()) return;
      if (this.urgeBand() !== 'now') {
        this.urgentDwellS = 0;
        return;
      }
      const self = this as unknown as EliminationHost;
      if (this.holdsIt() && !self.isSleeping()) this.urgentDwellS += sliceSec;
    }

    /**
     * ⭐ Around the shipped absorption (D2, D3): the water the full reserve
     * could not take spills to the bladder; the diuretics absorbed draw water
     * out of hydration into it; the share of the stomach that emptied carries
     * the same share of the gut's residue on to the bowel.
     */
    protected override absorbDigestion(stepMin: number): void {
      if (!this.producesWaste()) {
        super.absorbDigestion(stepMin);
        return;
      }
      const pools = this.digestionPools;
      const waterBefore = pools['water'] ?? 0;
      const alcoholBefore = pools['alcohol'] ?? 0;
      const caffeineBefore = pools['caffeine'] ?? 0;
      const hydBefore = this.hydrationPoints();
      const volBefore = this.solidVolume + this.liquidVolume;
      super.absorbDigestion(stepMin);
      const perPoint = this.litresPerPoint();
      // Drink more and you go more: what the reserve could not hold.
      const waterIn = Math.max(0, waterBefore - (pools['water'] ?? 0));
      const held = Math.max(0, this.hydrationPoints() - hydBefore);
      this.fillBladder(Math.max(0, waterIn - held) * perPoint);
      // Breaking the seal: a diuretic draws water out of hydration.
      const alcohol = Math.max(0, alcoholBefore - (pools['alcohol'] ?? 0));
      const caffeine = Math.max(0, caffeineBefore - (pools['caffeine'] ?? 0));
      const drawL =
        alcohol * dial(AppSettingKeys.bodyReliefAlcoholLPerGram, 0.01) +
        caffeine * dial(AppSettingKeys.bodyReliefCaffeineLPerPoint, 0.004);
      if (drawL > 0 && perPoint > 0) {
        const points = Math.min(drawL / perPoint, this.hydrationPoints());
        if (points > 0) {
          (this as unknown as EliminationHost).adjustReserve('hydration', Quantity.of(-points, '%'));
          this.fillBladder(points * perPoint);
        }
      }
      // The residue moves on as the stomach empties (D3).
      if (this.gutTransitKg > 0) {
        const volAfter = this.solidVolume + this.liquidVolume;
        const share = volBefore > 1e-9 ? Math.max(0, 1 - volAfter / volBefore) : 1;
        const room = Math.max(0, this.bowelCapKg() - this.bowelKg);
        const move = Math.min(this.gutTransitKg * share, room);
        if (move > 0) {
          this.gutTransitKg -= move;
          this.bowelKg += move;
        }
      }
    }

    /**
     * ⭐ The kidney's share of the basal water drain fills the bladder (D2):
     * it falls under the 30 % line (a dry body keeps its water) and halves
     * asleep. Measured around the shipped drain, so the cold's Q10 and the
     * body's mass are already in it.
     */
    protected override basalDrain(stepMin: number): void {
      if (!this.producesWaste()) {
        super.basalDrain(stepMin);
        return;
      }
      const before = this.hydrationPoints();
      super.basalDrain(stepMin);
      const drained = Math.max(0, before - this.hydrationPoints());
      if (drained <= 0) return;
      let share = dial(AppSettingKeys.bodyReliefKidneyShare, 0.7);
      const pct = this.hydrationPct();
      const line = METABOLIC_DEFAULTS.RECOVERY_HYDRATION_THROTTLE_PCT;
      if (pct < line) share *= Math.max(0, pct) / line;
      if ((this as unknown as EliminationHost).isSleeping()) share *= dial(AppSettingKeys.bodyReliefAsleepFactor, 0.5);
      this.fillBladder(drained * share * this.litresPerPoint());
    }

    /**
     * ⭐ Fiber is what you don't digest (D3): of what went down, the mass the
     * food's row does not account for as water, carb, sugar, fat or protein
     * waits in the gut. A row with no amounts yields none (a skip): water,
     * a drink that lists only its tags.
     */
    protected override routeIntake(
      material: Material,
      litres: number,
      payload: BulkPayload | null = null,
      hostKg?: number,
    ): void {
      super.routeIntake(material, litres, payload, hostKg);
      if (!this.producesWaste()) return;
      const kg = (litres * material.getDensity().rawValue()) / 1000;
      if (!(kg > 0)) return;
      this.gutTransitKg += kg * this.residueShareOf(material, payload);
    }

    /** The residue share of a mouthful: its parts' by mass, or its material's. */
    private residueShareOf(material: Material, payload: BulkPayload | null): number {
      const makeup = payload?.makeup ?? [];
      if (makeup.length === 0) return this.residueShare(material);
      let share = 0;
      for (const part of makeup) {
        const m = MaterialApi.materials().peek(part.materialPath);
        if (m) share += part.fraction * this.residueShare(m);
      }
      return Math.max(0, Math.min(1, share));
    }

    /**
     * One material's residue share (D3, D33): `1 − Σ digested mg / 1e6`, the
     * row's amounts read per kg — what the shipped rows author (bread 585 g,
     * milk 985 g). A row with no amounts is a skip (0).
     */
    private residueShare(material: Material): number {
      if (!MixinApi.hasEdibility(material)) return 0;
      const amounts = material.getNutrientAmounts();
      if (Object.keys(amounts).length === 0) return 0;
      let digested = 0;
      for (const tag of DIGESTED_TAGS) digested += amounts[tag] ?? 0;
      return Math.max(0, Math.min(1, 1 - digested / MG_PER_KG));
    }

    // ---------- the act: `relieve` (D6–D8) ----------

    public isCramping(): boolean {
      return this.bowelWaterL > 1e-9;
    }

    /** The share of what the body holds full at which you can go (D6). */
    private bladderDue(): boolean {
      return this.bladderL >= DUE_SHARE * this.bladderCapL();
    }

    private bowelDue(): boolean {
      return this.isCramping() || this.bowelKg >= DUE_SHARE * this.bowelCapKg();
    }

    /** The smallest vessel a bowel goes into, litres (`body.relief.potLitres`). */
    private potLitres(): number {
      return dial(AppSettingKeys.bodyReliefPotLitres, 1.5);
    }

    public async excretionPlanFor(req: ExcretionRequest): Promise<ExcretionPlan | ExcretionRefusal> {
      if (!this.producesWaste()) return { ok: false, reason: 'relief-does-not', facts: {} };
      const only = req.only ?? null;
      const bladder = only !== 'bowel' && this.bladderDue();
      let bowel = only !== 'bladder' && this.bowelDue();
      if (!bladder && !bowel) return { ok: false, reason: 'relief-not-due', facts: {} };
      const where = req.where;
      // ⭐ Bare: a toilet in reach — the one you stand at (D6, D9). None, and
      // nowhere named: say so, and how to go anyway (surface decision 3).
      // A stall's toilet is the stall's: outside the stalls, use one (D6).
      // Else the place answers where you go (D14, W5).
      if (where === null) {
        const toilet = this.toiletInReach();
        if (toilet !== null) return this.instantPlan(() => this.excreteAtToilet(toilet, bladder, bowel));
        // The stall's word rides the refusal (W9): a hand on an errand goes in by it.
        const stall = this.stallInReach();
        if (stall !== null) return { ok: false, reason: 'relief-use-stall', facts: stall === '' ? {} : { stall } };
        return this.noToiletHere();
      }
      if (where === 'here') {
        return this.instantPlan(() => this.excreteHere(bladder, bowel));
      }
      const vessel = where;
      const noun = vessel.presentationPhrase();
      const named = { vessel: noun.bare(), article: noun.article() };
      if (!MixinApi.isBulkable(vessel) || !vessel.hasInteriorBulk()) {
        return { ok: false, reason: 'relief-wont-do', facts: named };
      }
      const capL = vessel.getBulkCapacity('interior')?.rawValue() ?? 0;
      const open = !MixinApi.isSealable(vessel) || vessel.isOpen();
      const potSized = open && capL >= this.potLitres();
      // ⭐ A cup takes the bladder only (the sheet): asked for the bowel, or
      // with nothing else due, it won't do; with both due, the bowel stays.
      if (bowel && !potSized) {
        if (!bladder) return { ok: false, reason: 'relief-wont-do', facts: named };
        bowel = false;
      }
      const heldL = vessel.getBulkAmount('interior').rawValue();
      if (heldL > 1e-9) {
        const path = vessel.getBulkMaterialPath('interior');
        const ownKind = path === URINE_PATH || path === WASTE_PATH;
        // Something else in it, or a cup already used: not empty.
        if (!ownKind || !potSized) return { ok: false, reason: 'relief-not-empty', facts: named };
        if (capL - heldL < 0.05) return { ok: false, reason: 'relief-vessel-full', facts: named };
      }
      return this.instantPlan(() => this.excreteInto(vessel, named.vessel, potSized, bladder, bowel));
    }

    /**
     * ⭐ No toilet in reach (D6, D14): the premises' answer, worded — a way
     * here that leads to a restroom (*The restroom's through that door.*),
     * an elsewhere's words, or none (naming the nearest elsewhere above it,
     * and how to go anyway). The answer is the premises' claim
     * (`ParcelApi.amenityOf`, review R1d); the way it names is this place's
     * to resolve, and one gone or unbuilt falls through to what stands
     * without it. A place nothing answers for, or no place at all, words as
     * none with no nearest.
     */
    private async noToiletHere(): Promise<ExcretionRefusal> {
      const self = this as unknown as EliminationHost;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!(room instanceof Location)) return { ok: false, reason: 'relief-none-here', facts: {} };
      const premises = room.premisesPath();
      const place = room.getTemplatePath();
      const { via, answer } =
        premises !== null ? ParcelApi.amenityOf(premises, 'restroom', place ?? undefined) : { via: null, answer: null };
      const exit = via === null ? undefined : room.getExit(via);
      // ⭐ The way and the place ride the refusal as facts (W9): the row
      // words what a person reads; a hand on an errand (`fends`) goes by them.
      if (exit !== undefined && !exit.isUnbuilt()) {
        return { ok: false, reason: 'relief-through-door', facts: { way: exit.getDirection() } };
      }
      switch (answer?.kind) {
        case 'elsewhere':
          return {
            ok: false,
            reason: 'relief-elsewhere',
            facts: answer.at !== null ? { words: answer.words, at: answer.at } : { words: answer.words },
          };
        case 'none':
          return { ok: false, reason: 'relief-none-here', facts: answer.nearest !== null ? { nearest: answer.nearest } : {} };
        default:
          return { ok: false, reason: 'relief-none-here', facts: {} };
      }
    }

    /** An instant act: the body goes now, inside the command (no begin line). */
    private instantPlan(run: () => Promise<ExcretionDone>): ExcretionPlan {
      return {
        ok: true,
        durationMs: 0,
        effortW: 0,
        facts: undefined,
        onComplete: async () => ({ ok: true, facts: await run() }),
      };
    }

    /**
     * ⭐ What the waste carries (D8): each live `infect` affliction whose row
     * drains by the bowel, at its full load, from this body, in this act.
     */
    private wasteCarrying(): CarriedLoads {
      const self = this as unknown as EliminationHost;
      const from = self.getIdentityPath() ?? self.getTemplatePath() ?? '';
      const actId = ExecutionContextApi.getCurrentAct()?.actId ?? null;
      const out: Record<string, CarriedLoad> = {};
      for (const c of self.getConditions()) {
        if (c.kind !== 'affliction' || !c.templatePath.startsWith(TemplatePathPrefixes.pathogenCondition)) continue;
        if (!((c.pathogenLoad ?? 0) > 0)) continue;
        const row = ConditionApi.conditions().peek(c.templatePath);
        if (row?.getPathogenBehavior()?.reach !== 'infect') continue;
        if (!row.getSignature().some((e) => e.kind === 'reserve' && e.via === 'bowel')) continue;
        out[c.templatePath.slice(TemplatePathPrefixes.pathogenCondition.length)] = { load: 1, from, actId };
      }
      return new CarriedLoads(out);
    }

    /** The body's own water, as the colour of what it passed (D7). */
    private urineRead(): UrineRead {
      const pct = this.hydrationPct();
      return pct > 60 ? 'pale' : pct >= 30 ? 'yellow' : 'dark';
    }

    /** The floor the body stands on, or what it stands in when that takes dirt. */
    private groundUnder(): (Stuff & Soilable) | null {
      const self = this as unknown as EliminationHost;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!room) return null;
      const floor = MixinApi.isAdornable(room) ? (room.getFloor() as unknown as Stuff | null) : null;
      if (floor && MixinApi.isSoilable(floor)) return floor;
      return MixinApi.isSoilable(room) ? room : null;
    }

    /**
     * ⭐ **An animal goes where it stands** (sanitation D28): what is due, onto
     * the floor indoors or the ground out — urine as urine, the bowel as
     * MANURE, the dirt a byre and a field already know (sweep it, and the
     * dung goes to the field). Nobody's (`by` null): an animal is not
     * judged by the commons. No line — nobody watches a dog for this.
     */
    private goWhereItStands(): void {
      const ground = this.groundUnder();
      const bladder = this.bladderL > 1e-9;
      const bowel = this.bowelKg > 1e-9 || this.bowelWaterL > 1e-9;
      if (ground) {
        if (bladder) ground.soil(URINE_DIRT, this.bladderL * URINE_LOAD_PER_L, null, '');
        if (bowel) {
          const carrying = this.wasteCarrying();
          ground.soil(DirtKinds.MANURE, (this.bowelKg + this.bowelWaterL) * FECES_LOAD_PER_KG, null, '', carrying);
        }
      }
      this.emptied(bladder, bowel);
    }

    /** `relieve here` (D6): onto the floor or the ground, where it shows and smells. */
    private async excreteHere(bladder: boolean, bowel: boolean): Promise<ExcretionDone> {
      const self = this as unknown as EliminationHost;
      const ground = this.groundUnder();
      const carrying = bowel ? this.wasteCarrying() : null;
      const urine = bladder ? this.urineRead() : null;
      if (ground) {
        if (bladder) ground.soil(URINE_DIRT, this.bladderL * URINE_LOAD_PER_L, self, '');
        if (bowel) ground.soil(FECES_DIRT, (this.bowelKg + this.bowelWaterL) * FECES_LOAD_PER_KG, self, '', carrying);
      }
      await this.noteFouling();
      const paper = bowel ? await this.wipe(carrying) : null;
      if (!bowel && bladder) this.soilOwnHands(URINE_DIRT, HAND_URINE, null);
      this.emptied(bladder, bowel);
      return { sink: 'here', toilet: null, vessel: null, filled: false, bladder, bowel, paper, urine };
    }

    /**
     * ⭐ Fouling (sanitation D20): `relieve here` in a place a PLAYER other
     * than this body holds title to is harm on the shipped record — a home
     * fouled, not consented to. A place a group, an organization or an
     * office holds records nothing here: a public street waits for a
     * locality's public-indecency law.
     */
    private async noteFouling(): Promise<void> {
      const self = this as unknown as EliminationHost;
      const me = self.getIdentityPath();
      const place = MixinApi.isContainable(self) ? self.getContainer() : null;
      const path = place instanceof Location ? place.premisesPath() : null;
      if (!me || path === null) return;
      const owner = await ParcelApi.ownerOf(path);
      if (owner?.kind !== 'player' || owner.templatePath === me) return;
      const act = ExecutionContextApi.getCurrentAct();
      AccountabilityApi.record({
        kind: 'harm',
        sessionId: `foul:${path}:${act?.actId || String(Date.now())}`,
        initiator: me,
        opponent: owner.templatePath,
        victim: owner.templatePath,
        killer: me,
        consented: false,
        person: true,
      });
    }

    /** `relieve in <vessel>` (D6): into it, as urine or waste, to what it holds. */
    private async excreteInto(
      vessel: Stuff,
      noun: string,
      potSized: boolean,
      bladder: boolean,
      bowel: boolean,
    ): Promise<ExcretionDone> {
      if (!MixinApi.isBulkable(vessel)) throw new Error('EliminationMixin.excreteInto: the vessel holds no bulk');
      const carrying = bowel ? this.wasteCarrying() : null;
      const urine = bladder ? this.urineRead() : null;
      const capL = vessel.getBulkCapacity('interior')?.rawValue() ?? 0;
      const heldL = vessel.getBulkAmount('interior').rawValue();
      let room = Math.max(0, capL - heldL);
      const urineL = bladder ? Math.min(this.bladderL, room) : 0;
      room -= urineL;
      const bowelL = bowel ? this.bowelKg / WASTE_KG_PER_L + this.bowelWaterL : 0;
      const wasteL = Math.min(bowelL, room);
      const wasHeld = heldL > 1e-9 ? vessel.getBulkMaterialPath('interior') : null;
      const asWaste = wasteL > 0 || wasHeld === WASTE_PATH;
      const material = await MaterialApi.materials().ensure(asWaste ? WASTE_PATH : URINE_PATH);
      vessel.setBulkMaterial('interior', material);
      vessel.setBulkAmount('interior', Quantity.of(heldL + urineL + wasteL, 'L'));
      // What would not fit stays in the body.
      if (bladder) this.bladderL = Math.max(0, this.bladderL - urineL);
      const paper = bowel ? await this.wipe(carrying) : null;
      if (!bowel && bladder) this.soilOwnHands(URINE_DIRT, HAND_URINE, null);
      if (bowel) {
        const share = bowelL > 0 ? wasteL / bowelL : 1;
        this.bowelKg = Math.max(0, this.bowelKg * (1 - share));
        this.bowelWaterL = Math.max(0, this.bowelWaterL * (1 - share));
      }
      this.emptied(false, false);
      return { sink: 'vessel', toilet: null, vessel: noun, filled: !potSized, bladder, bowel, paper, urine };
    }

    /** A toilet in the body's own container — the one it stands at — or `null`. */
    private toiletInReach(): Toilet | null {
      const self = this as unknown as EliminationHost;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!room || !MixinApi.isContainer(room)) return null;
      for (const thing of room.getContents()) {
        if (thing instanceof Toilet && !thing.isDestroyed()) return thing;
      }
      return null;
    }

    /** Does the place hold a stall with a toilet in it — a booth you go in to use (D6)? */
    /** A stall with a toilet in it, here — its word (`''` when it has none), else `null`. */
    private stallInReach(): string | null {
      const self = this as unknown as EliminationHost;
      const room = MixinApi.isContainable(self) ? self.getContainer() : null;
      if (!room || !MixinApi.isContainer(room)) return null;
      const stall = room
        .getContents()
        .find((thing) => thing instanceof Booth && thing.getContents().some((t) => t instanceof Toilet));
      if (stall === undefined) return null;
      return (MixinApi.isPerceptible(stall) ? stall.getPrimaryKeyword() : undefined) ?? '';
    }

    /**
     * ⭐ At a toilet (D9): the body hands it one load — what is due, carrying
     * what it carries — and the toilet flushes it or keeps it in the bowl.
     * Paper and the hands as anywhere; the urine is read only when the
     * bladder went.
     */
    private async excreteAtToilet(toilet: Toilet, bladder: boolean, bowel: boolean): Promise<ExcretionDone> {
      const carrying = bowel ? this.wasteCarrying() : null;
      const urine = bladder ? this.urineRead() : null;
      const load = new WasteLoad({
        urineL: bladder ? this.bladderL : 0,
        solidsKg: bowel ? this.bowelKg : 0,
        waterL: bowel ? this.bowelWaterL : 0,
        carrying,
      });
      const use = await toilet.take(load, this as unknown as Stuff);
      // ⭐ A full bowl that won't flush takes nothing: nothing went.
      if (use === 'full') {
        return { sink: 'toilet', toilet: use, vessel: null, filled: false, bladder: false, bowel: false, paper: null, urine: null };
      }
      const paper = bowel ? await this.wipe(carrying) : null;
      if (!bowel && bladder) this.soilOwnHands(URINE_DIRT, HAND_URINE, null);
      this.emptied(bladder, bowel);
      const at = toilet.getContainer();
      return {
        sink: 'toilet', toilet: use, vessel: null, filled: false, bladder, bowel, paper, urine,
        ...(at instanceof Booth ? { enclosure: at } : {}),
      };
    }

    /**
     * ⭐ Paper (D7): a bowel movement spends a few sheets of a paper stack in
     * reach — in hand, or in the place (a holder's roll is placed in the
     * room); none, and the hands take far more. Either way they carry what
     * the waste carried. Returns whether there was paper.
     */
    private async wipe(carrying: CarriedLoads | null): Promise<boolean> {
      const roll = this.paperInReach();
      if (roll && MixinApi.isStackable(roll)) {
        const left = roll.getQuantity() - SHEETS_PER_USE;
        if (left >= 1) roll.setQuantity(left);
        else await StuffApi.destruct(roll);
        this.soilOwnHands(FECES_DIRT, HAND_FECES_PAPER, carrying);
        return true;
      }
      this.soilOwnHands(FECES_DIRT, HAND_FECES_BARE, carrying);
      return false;
    }

    /**
     * A stack of toilet paper to hand, or `null` — what the body carries,
     * and what stands where it is, one level into open things there: the
     * roll in a holder beside the toilet (sanitation W8, D93). One reach,
     * `PerceptionApi.reach`'s.
     */
    private paperInReach(): Stuff | null {
      const self = this as unknown as EliminationHost;
      for (const { stuff: thing } of PerceptionApi.reach(self, { pools: ['inventory', 'peers'] })) {
        if (thing === (self as unknown as Stuff) || thing.isDestroyed()) continue;
        if (!MixinApi.isStackable(thing) || !MixinApi.isTangible(thing)) continue;
        if (thing.getMaterial()?.hasTag(TOILET_PAPER_TAG) === true) return thing;
      }
      return null;
    }

    /** Both hands, the layer the act reaches, by this body itself. */
    private soilOwnHands(kind: string, amount: number, carrying: CarriedLoads | null): void {
      const self = this as unknown as EliminationHost;
      if (MixinApi.isHygienic(self)) self.soilHands(kind, amount, self, carrying);
    }

    /**
     * The stocks went (`bladder` · `bowel` emptied whole), the hold with
     * them, and the body notes its state at once — so a cramp that returns
     * is news again (D8).
     */
    private emptied(bladder: boolean, bowel: boolean): void {
      if (bladder) this.bladderL = 0;
      if (bowel) {
        this.bowelKg = 0;
        this.bowelWaterL = 0;
      }
      if (this.urgeBand() !== 'now') this.urgentDwellS = 0;
      const self = this as unknown as EliminationHost;
      if (MixinApi.isExerting(self)) self.noteBodyState();
    }

    public loseControl(): void {
      const self = this as unknown as EliminationHost;
      const bladder = this.bladderL > 1e-9;
      const bowel = this.bowelKg > 1e-9 || this.isCramping();
      if (!bladder && !bowel) return;
      const carrying = bowel ? this.wasteCarrying() : null;
      // Your underlayer first: the part the waist slot covers, else the trunk.
      if (MixinApi.isHygienic(self)) {
        const part = this.underlayerPart();
        if (part) {
          // ⭐ Fortune, not choice (D17): the dirt is marked an accident.
          if (bladder) self.soilBodyPart(part, URINE_DIRT, this.bladderL * URINE_LOAD_PER_L * 2, self, 'inner', null, true);
          if (bowel) {
            const kg = this.bowelKg + this.bowelWaterL;
            self.soilBodyPart(part, FECES_DIRT, kg * FECES_LOAD_PER_KG * 2, self, 'inner', carrying, true);
          }
        }
      }
      // …and the floor under you.
      const ground = this.groundUnder();
      if (ground) {
        if (bladder) ground.soil(URINE_DIRT, this.bladderL * URINE_LOAD_PER_L, self, '', null, true);
        if (bowel) ground.soil(FECES_DIRT, (this.bowelKg + this.bowelWaterL) * FECES_LOAD_PER_KG, self, '', carrying, true);
      }
      this.emptied(true, true);
      this.urgentDwellS = 0;
      try {
        MessageApi.scene(self as unknown as Stuff)
          .topic('self.body')
          .toSelf(Mml.compose`You can't hold it any longer.`)
          .toPeers(Mml.compose`${Mml.actor(self as unknown as Stuff)} can't hold it any longer.`)
          .send();
      } catch {
        // @quiet a bare body (no Sensor) is not told; the room still is not, and the state stands
      }
    }

    /**
     * The body part an underlayer covers: the waist slot's; else the first
     * limb the body walks on — what legwear covers (sanitation W10: a biped's
     * waist is a carry slot with no part, and the trunk's root part is worn
     * by nothing, so the limit soiled bare skin under the trousers); else the
     * trunk.
     */
    private underlayerPart(): string | null {
      const self = this as unknown as EliminationHost;
      const waist = self.getSpecies()?.getBodyPlan()?.getSlots().find((s) => s.name === 'waist');
      if (waist?.bodyPart) return waist.bodyPart;
      // The organism's own body (a variant's or a stage's parts), as the walks read it.
      const leg = MixinApi.isOrganism(self)
        ? self.getBody()?.getParts().find((p) => (p.serves ?? []).includes('locomotion'))
        : undefined;
      if (leg) return leg.key;
      return MixinApi.isHygienic(self) ? self.trunkSite() : null;
    }

    /**
     * ⭐ After the reconcile (D5, D28): a body that holds it and has held it at
     * *need to go now* past the long hold meets the limit; a sleeper that
     * holds it wakes at *need to go now* — the first need that wakes one.
     * Outside metabolism's reentry guard, so the wake and the limit may move
     * what they need to.
     */
    protected override onMetabolismReconciled(): void {
      super.onMetabolismReconciled();
      if (!this.producesWaste()) return;
      if (!this.holdsIt()) {
        // ⭐ An animal goes where it stands once it needs to (D28).
        const band = this.urgeBand();
        if (band === 'need' || band === 'now') this.goWhereItStands();
        return;
      }
      const self = this as unknown as EliminationHost;
      if (this.urgeBand() !== 'now') return;
      if (self.isSleeping()) {
        if (self.wake('need').ok && MixinApi.isExerting(self)) self.noteUrgeSaid('now');
        return;
      }
      if (this.urgentDwellS >= dial(AppSettingKeys.bodyReliefHoldH, 18) * 3600) this.loseControl();
    }

    /**
     * ⭐ A gut infection's water leaves by the bowel (D8): what a `via: bowel`
     * effect drains from hydration is the bowel's water, which reads *need
     * to go now* — a cramp.
     */
    public override drainReserveByEffect(
      effect: Extract<VitalEffect, { kind: 'reserve' }>,
      pct: number,
    ): void {
      const before = this.hydrationPoints();
      super.drainReserveByEffect(effect, pct);
      if (effect.via !== 'bowel' || effect.reserve !== 'hydration' || !this.producesWaste()) return;
      const drained = Math.max(0, before - this.hydrationPoints());
      if (drained > 0) this.bowelWaterL += drained * this.litresPerPoint();
    }

    /** ⭐ Vomit clears what had not yet gone through (D3). */
    public override vomit(): void {
      super.vomit();
      this.gutTransitKg = 0;
    }
  };
}
