/**
 * EquanimityMixin — **how steady this mind is** (mind D1–D17): the one
 * meter every mind carries, the mental twin of endurance.
 *
 * - **The stock** is the `equanimity` reserve (0–100 %), read STORED, felt
 *   as a word (`steady · unsettled · frayed · ragged`) and never a number.
 * - **What spends it** is {@link jolt} — fear in three sizes, scaled by
 *   boldness, coalesced inside one game second. Producers narrow and call it:
 *   a wound (this mixin's `afflict`), a trap, an ambush, a death seen, a
 *   companion's death, an authored sight ({@link behold}), and acting
 *   against your own lean (only where a moral pack writes traits).
 * - **What restores it** is the body's recovery chain (one more coupled
 *   consumer, with a throttle of its own for hunger, pain, cold, heat and filth),
 *   sleep through that chain's rest read (doubled asleep), company — a
 *   two-way exchange ({@link noteUtterance}),
 *   a liked mouthful's afterglow, and a drink's relief.
 * - **What reads it** is {@link equanimityFactor} (a fight's edge, magic's
 *   composure, mana's recovery) and {@link longActStretch} (how much longer a
 *   long act takes, begun rattled).
 * - **The bottom** is the break: a shock on a mind already ragged — a faint
 *   of under a minute, never lethal, never while dying, never in deep water.
 *
 * ⭐ The sibling of {@link SleepRegulationMixin} (P21): a concern with its own
 * state, clock and rules. Composed on exactly the classes whose instances are
 * a mind (D1): `Avatar`, inside `CastMixin`, `Mercenary`, `Beast` and
 * `KeptAnimal` — never `Creature` (corpses, silkworms, ranched stock) and
 * never `NPC` (every `Extra`). Whether a body HAS a mind is its species'
 * answer (`Species.mind`); the person half — the word, the break, the stretch,
 * the traits — is gated on the species being sentient, so an animal carries
 * the body half and is read only by its edge in a fight.
 *
 * Operational reference: `docs/subsystems/mind.md`.
 */

import type { FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { Container } from '../spatial/Container';
import type { Vitals, WakeCause, SleepAnswer } from '../vitals/Vitals';
import type { Reserved } from '../reserve/Reserved';
import type { Posed } from '../character/Posed';
import type { Attended } from '../creature/Attended';
import type { Organism } from '../species/Organism';
import type { Slotted } from '../slot/Slotted';
import type { Attired } from '../slot/Attired';
import type { Exerting, BodyState } from '../exertion/Exerting';
import type { ThermalRegulation } from '../thermal/ThermalRegulation';
import type { Respiration } from '../respiration/Respiration';
import type { Combatant } from '../combat/Combatant';
import type { Engaged } from '../activity/Engaged';
import { OPERATION_HOLD_TYPE } from '../vitals/OperationEngagement';
import { CombatApi } from '../../api/combat';
import { PerceptionApi } from '../../api/perception';
import { BiomeApi } from '../../api/biome';
import type { CombatHookContext } from '../combat/CombatHookContext';
import type { Hygiene } from '../cleanliness/Hygiene';
import type { Palate } from '../metabolism/Palate';
import type { Savor } from '../perception/Flavor';
import type { MetabolicMixin, CoupledConsumer } from '../metabolism/Metabolic';
import type { BulkPayload } from '../bulk/Bulkable';
import type Material from '../material/Material';
import { HARM_DEFAULTS, type ActiveCondition } from '../../platform/idea/Condition';
import type Species from '../species/Species';
import { Reserve } from '../reserve/Reserved';
import { FeltLadder } from '../creature/FeltLadder';
import { EQUANIMITY_BANDS, JOLTS, type EquanimityBand, type Jolt } from './MindFeed';
import { Postures } from '../slot/Postured';
import { Quantity } from '../quantity';
import { AppSettingKeys } from '../config/AppSettings';
import { MixinApi } from '../../api/mixin';
import { AppApi } from '../../api/app';
import { StuffApi } from '../../api/stuff';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { GrammarApi } from '../../api/grammar';
import { ConditionApi } from '../../api/condition';
import { PersistableApi } from '../../api/persistable';
import { DiagnosticApi } from '../../api/diagnostics';
import { ExecutionContextApi } from '../../api/execution-context';
import { WorldClockApi, type ClockHandle } from '../../api/worldclock';

/** The reserve key (D3). */
export const EQUANIMITY_RESERVE_KEY = 'equanimity';

/** The break's condition row (D10). */
export const FAINT_CONDITION_PATH = '/platform/idea/Condition/mind/faint';

/** What caused a jolt — for the record and the tests; never shown. */
export type JoltCause =
  | 'wound'
  | 'trap'
  | 'ambush'
  | 'death-seen'
  | 'companion-death'
  | 'sight'
  | 'against-the-grain'
  | 'staged';

/**
 * How used to a frightening sight a mind is (content review 6): `steps` sizes
 * taken off its authored fright, and the game second it was last met.
 */
export interface FrightSeen {
  steps: number;
  at: number;
}

/** Which reader asks {@link Equanimity.equanimityFactor} (D15). */
export type EquanimityReader = 'sharpness' | 'composure' | 'mana';

/** Numeric AppSetting read, falling back to the seeded literal (sleep's `dial`). */
function dial(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    // @quiet a world with no AppSettings singleton (a bare test) reads the seed.
    return fallback;
  }
}

/** The worsening cue for the band reached (requirements § the transcript). */
const WORSE_CUE: Partial<Record<EquanimityBand, string>> = {
  unsettled: 'You feel unsettled.',
  frayed: 'Your nerves are fraying.',
  ragged: 'You are ragged, worn down to the last of yourself.',
};
/** The recovery cue for the band reached on the way back up. */
const BETTER_CUE: Partial<Record<EquanimityBand, string>> = {
  unsettled: 'You feel less on edge.',
  frayed: 'You feel a little more yourself.',
};
const STEADY_AGAIN = 'You feel steady again.';

/** The line each size of fright says as it lands (D9). */
const JOLT_LINE: Record<Jolt, string> = {
  start: 'You start.',
  fright: 'Your heart is hammering.',
  shock: 'A cold shock goes through you.',
};

/** One size smaller — a start becomes nothing (the content review's surprise rule). */
function smaller(size: Jolt): Jolt | null {
  const i = JOLTS.indexOf(size);
  return i <= 0 ? null : JOLTS[i - 1]!;
}

/** One game day (D9a). */
const DAY_S = 86_400;

/** The metabolism layer as a class — its protected clock and intake router. */
type MetabolicBody = InstanceType<ReturnType<typeof MetabolicMixin>>;

/** What equanimity composes over: an acting body (inner → its base constraint). */
export type EquanimityHost = Stuff &
  Respiration &
  Combatant &
  Engaged & { onRestored(): Promise<void> } &
  MetabolicBody &
  Vitals &
  Reserved &
  Posed &
  Attended &
  Organism &
  Slotted &
  Attired &
  Exerting &
  Hygiene &
  Palate &
  ThermalRegulation;

/** The meter's public surface (mind D1–D17). */
export interface Equanimity {
  /** The game second the meter was last brought current (`0` unseeded). */
  equanimityStampS: number;
  /** While fainted, the game second the mind comes round (`0` otherwise). */
  faintUntilS: number;
  /** Sights met, by identity: how used to each this mind is (review 6). */
  frightSeen: Record<string, FrightSeen>;
  /** Does this body have a mind at all (its species says)? */
  hasMind(): boolean;
  /** Install the `equanimity` reserve, full, if this kind has a mind and it is absent. */
  installEquanimityReserve(): void;
  /** The level, %, as stored — `null` without a mind. Never shown. */
  equanimityLevelPct(): number | null;
  /** The felt word, brought current. A body with no mind is `steady`. */
  equanimityBand(): EquanimityBand;
  /** Bring company, afterglow and a bodiless mind's recovery current (D6, D13, D14). */
  reconcileEquanimity(): void;
  /** ⭐ The one spend (D9). */
  jolt(size: Jolt, cause: JoltCause, opts?: { silent?: boolean }): Promise<void>;
  /** The spend, fired from a synchronous seam — caught and reported, never thrown. */
  joltSoon(size: Jolt, cause: JoltCause): void;
  /** An authored sight, at most once a game day (D9a). */
  behold(sight: Stuff): Promise<void>;
  /** The bite, by word (D15): 1 at steady and for a body with no mind. */
  equanimityFactor(reader: EquanimityReader): number;
  /** How much longer a long act takes, begun now — `1` steady or unsettled (review 16). */
  longActStretch(): number;
  /** Someone (this mind included) spoke or emoted in its place (review 11). */
  noteUtterance(speaker: Stuff): void;
  /** A liked mouthful (D14): an afterglow of the liking's strength. */
  noteRelish(score: number, needed: boolean): void;
  /** Is the break holding this mind under? */
  isFainted(): boolean;
  /** Stage the level directly (the test harness). */
  setEquanimityPct(pct: number): void;
  /** The level carried into a fork (a shade, a circle body). */
  forkSlice_Equanimity(): unknown;
  /** The level a fork carries in. */
  mergeSlice_Equanimity(slice: unknown): void;
  /** ⭐ A shade's meter goes home to its person's stored body (D4). */
  handMindBack(): Promise<void>;
}

/**
 * The constraint: ONE construct signature (so `override` works — see
 * `NestingConstructor`), but abstract-capable, because two of the five hosts
 * compose it over an abstract class (`ShelledCharacter` under `Avatar`, and
 * `NPC` under `Cast`/`Mercenary`). The class it returns is therefore
 * `abstract` too; it declares no abstract member.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MindBase<T> = abstract new (...args: any[]) => T;

// mixin-order: outside BehavedMixin -- comeIntoView: this layer wraps the inner one's
export function EquanimityMixin<TBase extends MindBase<EquanimityHost>>(Base: TBase) {
  abstract class EquanimityMixin extends Base implements Equanimity {
    static _mixinName = 'EquanimityMixin';

    /**
     * `equanimityStampS` and `faintUntilS` are game seconds (`clock: 's'`) so
     * a night of absence moves them with the body's other clocks.
     * `frightSeen` is persisted, not runtime (D9a): an Avatar is destructed
     * at sign-out, and *once a game day* must survive it.
     */
    static fieldMeta: FieldMeta = {
      equanimityStampS: { persistent: true, runtimeState: true, clock: 's' },
      faintUntilS: { persistent: true, runtimeState: true, clock: 's' },
      frightSeen: { persistent: true, runtimeState: true },
    };

    public equanimityStampS = 0;
    public faintUntilS = 0;
    public frightSeen: Record<string, FrightSeen> = {};

    /** Who this mind heard speak while here, by stuffId, with the game second (runtime, review 11). */
    private _mindHeard = new Map<string, number>();
    /** Who was here when this mind spoke, by stuffId, with the game second (runtime, review 11). */
    private _mindSpokeAmong = new Map<string, number>();
    /** The first relieving swallow of this bout has been told (review 12, runtime). */
    private _mindReliefTold = false;
    /** A liked mouthful's afterglow: until when, and how strong (runtime). */
    private _afterglowUntilS = 0;
    private _afterglowStrength = 0;
    /** The trait weights, refreshed from the trait ledger (runtime; 1 with no traits). */
    private _boldWeight = 1;
    private _companyWeight = 1;
    /** Asleep drunk tonight — the wake says so once (D8, runtime). */
    private _sleptDrunk = false;
    /** The felt word's cue (D16, runtime). */
    private _mindLadder = new FeltLadder(EQUANIMITY_BANDS, 'unsettled', { everyStep: true });
    /** The word last computed, for hysteresis (D3, runtime). */
    private _mindBand: EquanimityBand | null = null;
    /** The armed alarm: the faint's end, or the next word while watched (runtime). */
    private _mindAlarm: ClockHandle | null = null;
    /** The last jolt, for coalescing inside one game second (D9, runtime). */
    private _mindLastJolt: { atS: number; amount: number } | null = null;
    /** Inside our own reconcile (runtime reentry guard). */
    private _mindSettling = false;
    /** When the trait weights were last read (game s). */
    private _mindTemperAtS = -Infinity;
    /** A world with an event bus, once seen (a unit world has none). */
    private _mindBusSeen = false;

    // ───────── what this mind is ─────────

    private mindSpecies(): Species | null {
      return this.getSpecies();
    }

    /** Does this body's kind have a mind — does its species compose `Mind`? */
    public hasMind(): boolean {
      return MixinApi.hasMind(this.mindSpecies());
    }

    /**
     * The person half (D2): a PERSON's mind feels the word, can break and
     * has its long acts stretched — a mind, and a body that is a person
     * (species D9).
     */
    private isPersonMind(): boolean {
      const self = this as unknown as Stuff;
      return this.hasMind() && MixinApi.isOrganism(self) && self.isPerson();
    }

    public installEquanimityReserve(): void {
      if (!this.hasMind() || this.hasReserve(EQUANIMITY_RESERVE_KEY)) return;
      this.setReserve(
        new Reserve(EQUANIMITY_RESERVE_KEY, Quantity.of(100, '%'), Quantity.of(100, '%'), 'mind', null),
      );
    }

    /**
     * @hook A restored body: its species stands up and the reserve is
     * installed (a record from before this build gains it). Chains `super`.
     */
    public override async onRestored(): Promise<void> {
      await super.onRestored();
      this.installEquanimityReserve();
      this.armMindAlarm();
    }

    private mindNowS(): number {
      return WorldClockApi.getNow().rawValue();
    }

    public equanimityLevelPct(): number | null {
      this.installEquanimityReserve();
      const r = this.reserves[EQUANIMITY_RESERVE_KEY];
      if (!r) return null;
      const cap = r.capacityValue;
      return cap > 0 ? (r.currentValue / cap) * 100 : 0;
    }

    public setEquanimityPct(pct: number): void {
      this.installEquanimityReserve();
      if (!this.hasReserve(EQUANIMITY_RESERVE_KEY)) return;
      this.seedMindLadder();
      const level = this.equanimityLevelPct() ?? 100;
      const target = Math.max(0, Math.min(100, pct));
      this.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(target - level, '%'));
      this.equanimityStampS = this.mindNowS();
      this._mindBand = null;
      this.noteBodyState();
      this.armMindAlarm();
    }

    /** The band a level reads as, before hysteresis. */
    private mindRawBand(pct: number): EquanimityBand {
      if (pct < dial(AppSettingKeys.mindRaggedPct, 25)) return 'ragged';
      if (pct < dial(AppSettingKeys.mindFrayedPct, 50)) return 'frayed';
      if (pct < dial(AppSettingKeys.mindUnsettledPct, 75)) return 'unsettled';
      return 'steady';
    }

    /** The line a band is left upward at (its upper line). */
    private mindUpperLine(band: EquanimityBand): number {
      switch (band) {
        case 'ragged': return dial(AppSettingKeys.mindRaggedPct, 25);
        case 'frayed': return dial(AppSettingKeys.mindFrayedPct, 50);
        case 'unsettled': return dial(AppSettingKeys.mindUnsettledPct, 75);
        default: return Infinity;
      }
    }

    /**
     * ⭐ The word (D3): a band is left upward only `mind.bandHysteresisPct`
     * past its line, so a level resting on a line does not speak twice.
     */
    private mindBandOf(pct: number): EquanimityBand {
      const raw = this.mindRawBand(pct);
      const was = this._mindBand;
      if (was !== null) {
        const iRaw = EQUANIMITY_BANDS.indexOf(raw);
        const iWas = EQUANIMITY_BANDS.indexOf(was);
        if (iRaw < iWas) {
          // Climbing: step up one band at a time, each past its line + the margin.
          const margin = dial(AppSettingKeys.mindBandHysteresisPct, 2);
          let i = iWas;
          while (i > iRaw && pct >= this.mindUpperLine(EQUANIMITY_BANDS[i]!) + margin) i -= 1;
          this._mindBand = EQUANIMITY_BANDS[i]!;
          return this._mindBand;
        }
      }
      this._mindBand = raw;
      return raw;
    }

    /**
     * The word as it stands: company, afterglow and a bodiless mind's
     * recovery brought current; the chain's share is whatever the body's
     * last metabolism read left (the `sleepinessBand` shape — a word read
     * never reconciles the metabolism, which calls back into it).
     */
    public equanimityBand(): EquanimityBand {
      if (!this.hasMind()) return 'steady';
      this.reconcileEquanimity();
      const pct = this.equanimityLevelPct();
      return pct === null ? 'steady' : this.mindBandOf(pct);
    }

    /** The word with the body brought current first — what a reader asks (D15, D11). */
    private mindFreshBand(): EquanimityBand {
      if (!this.hasMind()) return 'steady';
      if (this.isLivingBody()) this.reconcileMetabolism();
      return this.equanimityBand();
    }

    // ───────── recovery (D6, D7, D8, D13, D14) ─────────

    /**
     * ⭐ Equanimity is one more coupled consumer (D6): the chain supplies
     * posture, the rest read, thirst and tiredness; the mind's own throttle
     * (hunger, pain, cold, filth, a drunken sleep) rides as `throttle`. It
     * costs no satiation or hydration (C5): starving halves it, never stops it.
     */
    public override coupledConsumers(): readonly CoupledConsumer[] {
      const base = super.coupledConsumers();
      this.installEquanimityReserve();
      if (!this.hasReserve(EQUANIMITY_RESERVE_KEY)) return base;
      // Per game-minute at full rest: the seeded rate is the SEATED one at
      // rest quality 1, so divide out the sit base.
      const sit = 0.6;
      return [
        ...base,
        {
          key: EQUANIMITY_RESERVE_KEY,
          unit: '%',
          // ⭐ Asleep, the mind recovers at `mind.sleepFactor` the waking rate (review 9).
          maxPerMin: (dial(AppSettingKeys.mindRecoveryPctPerH, 9.4) / 60 / sit) *
            (this.isSleeping() ? dial(AppSettingKeys.mindSleepFactor, 2) : 1),
          satiationCost: 0,
          hydrationCost: 0,
          throttle: this.mindThrottle(),
        },
      ];
    }

    /**
     * The mind's own throttles (D7), multiplied, for each feed the species
     * lists; `thirst` and `tiredness` are the chain's own. Asleep drunk, the
     * night restores the mind at the drunk rate (D8).
     */
    private mindThrottle(): number {
      const species = this.mindSpecies();
      const feeds = MixinApi.hasMind(species) ? species.getMindFeeds() : [];
      let t = 1;
      if (feeds.includes('hunger')) {
        const sat = this.reserves['satiation'];
        const pct = sat && sat.capacityValue > 0 ? (sat.currentValue / sat.capacityValue) * 100 : 100;
        if (pct <= 0) t *= dial(AppSettingKeys.mindStarvingRecovery, 0.5);
        else if (pct < 25) t *= dial(AppSettingKeys.mindHungryRecovery, 0.75);
      }
      if (feeds.includes('pain')) {
        const band = this.feltPain().band;
        if (band === 'agony') t *= dial(AppSettingKeys.mindAgonyRecovery, 0.5);
        else if (band === 'hurting') t *= dial(AppSettingKeys.mindHurtingRecovery, 0.75);
        else if (band === 'sore') t *= dial(AppSettingKeys.mindSoreRecovery, 0.9);
      }
      if (feeds.includes('cold') && this.isShivering()) t *= dial(AppSettingKeys.mindShiverRecovery, 0.75);
      if (feeds.includes('heat') && this.mindOverheating()) {
        t *= dial(AppSettingKeys.mindOverheatRecovery, 0.75);
      }
      // ⭐ A pressing need slows recovery (sanitation, the `relief` feed): a
      // drag from *need to go*, more at *need to go now* — never a spend. Read
      // off the stocks as they stand, inside the slice (no reconcile).
      if (feeds.includes('relief') && MixinApi.isElimination(this) && this.producesWaste()) {
        const urge = this.urgeBand();
        if (urge === 'now') t *= dial(AppSettingKeys.mindUrgeNowRecovery, 0.75);
        else if (urge === 'need') t *= dial(AppSettingKeys.mindUrgeNeedRecovery, 0.9);
      }
      if (feeds.includes('filth') && this.isFilthy()) t *= dial(AppSettingKeys.mindFilthRecovery, 0.9);
      if (this.isSleeping() && this.mindIsDrunk()) {
        t *= dial(AppSettingKeys.mindDrunkRecovery, 0.5);
        this._sleptDrunk = true;
      }
      return t;
    }

    /** Sober again: the next bout's first relieving swallow may say so (review 12). */
    private mindSoberCheck(): void {
      if (this._mindReliefTold && this.getBAC().rawValue() < dial(AppSettingKeys.mindDrunkBac, 0.03)) {
        this._mindReliefTold = false;
      }
    }

    private mindIsDrunk(): boolean {
      return this.getBAC().rawValue() >= dial(AppSettingKeys.mindDrunkBac, 0.03);
    }

    /**
     * ⭐ Overheating, read ONCE for a reconcile (#357/#211): the throttle is
     * asked every slice, and a heat budget is a full solve of the body's
     * air, clothes and their wetness — up to 720 of them for one gap, in
     * every sleeping body a jump woke, which held the event loop for
     * minutes. The chain already holds the rest read for the same reason
     * (`holdRest`); the body's heat is the thermal clock's, which a
     * metabolic slice does not advance, so the read is the same one.
     */
    private mindOverheating(): boolean {
      if (this._mindHeatHeld !== null) return this._mindHeatHeld;
      const over = this.heatBudget().regime === 'overheating';
      if (this._mindHeatHolding) this._mindHeatHeld = over;
      return over;
    }
    /** Inside a reconcile that holds the heat read (runtime). */
    private _mindHeatHolding = false;
    /** The held read, once taken (runtime). */
    private _mindHeatHeld: boolean | null = null;

    /** Equanimity is brought current before the chain runs (D6). */
    public override reconcileMetabolism(): void {
      this.reconcileEquanimity();
      const outer = !this._mindHeatHolding;
      if (outer) this._mindHeatHolding = true;
      try {
        super.reconcileMetabolism();
      } finally {
        if (outer) {
          this._mindHeatHolding = false;
          this._mindHeatHeld = null;
        }
      }
      this.mindSoberCheck();
    }

    public reconcileEquanimity(): void {
      if (this._mindSettling) return;
      if (!this.hasMind()) return;
      if (ExecutionContextApi.worldHeldStill) return;
      if (MixinApi.isContainable(this) && this.awayFromStorySinceS() > 0) return;
      this.installEquanimityReserve();
      if (!this.hasReserve(EQUANIMITY_RESERVE_KEY)) return;
      const now = this.mindNowS();
      const from = this.equanimityStampS;
      if (from === 0 || now < from) {
        this.equanimityStampS = now;
        return;
      }
      if (now - from < 1) {
        if (this.faintUntilS > 0 && now >= this.faintUntilS) this.mindComeRound();
        return;
      }
      this._mindSettling = true;
      try {
        this.equanimityStampS = now;
        // A faint whose end has passed comes round at the first read (a
        // restart mid-faint) — inside the guard, after the stamp, so the
        // read its line triggers credits nothing twice.
        if (this.faintUntilS > 0 && now >= this.faintUntilS) this.mindComeRound();
        let gainPct = 0;
        // A bodiless mind (the shade) recovers on its own, unthrottled (D6).
        if (!this.isLivingBody()) gainPct += dial(AppSettingKeys.mindRecoveryPctPerH, 9.4) * ((now - from) / 3600);
        gainPct += dial(AppSettingKeys.mindCompanyPctPerH, 12) * this._companyWeight * (this.companySecondsIn(from, now) / 3600);
        const glowEnd = Math.min(now, this._afterglowUntilS);
        if (glowEnd > from) {
          gainPct += dial(AppSettingKeys.mindAfterglowPctPerH, 12) * this._afterglowStrength * ((glowEnd - from) / 3600);
        }
        if (gainPct > 0) this.gainEquanimity(gainPct);
      } finally {
        this._mindSettling = false;
      }
    }

    /**
     * ⭐ Seed the word's ladder from the level as it stands, BEFORE a change
     * (pain's `seedPainBeforeChange` shape): a ladder's first note is silent,
     * so a fright that is the session's first change would otherwise seed
     * `unsettled` and never say it.
     */
    private seedMindLadder(): void {
      if (this._mindLadder.last() !== null || !this.isPersonMind()) return;
      // The body's whole state note seeds too — its first note only seeds, so
      // a change that was the session's first would never reach the BODY row
      // (found by the browser walk).
      this.noteBodyState();
      const pct = this.equanimityLevelPct();
      if (this._mindLadder.last() === null && pct !== null) this._mindLadder.note(this.mindBandOf(pct));
    }

    private gainEquanimity(pct: number): void {
      this.seedMindLadder();
      const level = this.equanimityLevelPct();
      if (level === null) return;
      const room = 100 - level;
      if (room <= 0) return;
      this.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(Math.min(room, pct), '%'));
    }

    /**
     * The part of `[from, to]` in which some companion kept this mind
     * company (D13): within `mind.companySec` of the exchange, and still here
     * and conscious now. The union of those spans, never their sum.
     */
    private companySecondsIn(from: number, to: number): number {
      if (this._mindHeard.size === 0) return 0;
      const window = dial(AppSettingKeys.mindCompanySec, 1800);
      const spans: Array<[number, number]> = [];
      const animal = !this.isPersonMind();
      for (const [id, heardAt] of [...this._mindHeard]) {
        const other = StuffApi.findById(id);
        if (!other || other.isDestroyed() || !this.mindSharesPlace(other) || !this.isAwakeMind(other)) {
          this._mindHeard.delete(id);
          this._mindSpokeAmong.delete(id);
          continue;
        }
        // ⭐ A two-way exchange (review 11): each has spoken or emoted while
        // the other was here. An animal's company is its keeper speaking.
        const spokeAt = animal ? heardAt : this._mindSpokeAmong.get(id);
        if (spokeAt === undefined) continue;
        const at = Math.min(heardAt, spokeAt);
        const a = Math.max(from, Math.max(heardAt, spokeAt));
        const b = Math.min(to, at + window);
        if (b > a) spans.push([a, b]);
        if (at + window <= to) {
          this._mindHeard.delete(id);
          this._mindSpokeAmong.delete(id);
        }
      }
      spans.sort((x, y) => x[0] - y[0]);
      let total = 0;
      let end = -Infinity;
      for (const [a, b] of spans) {
        if (b <= end) continue;
        total += b - Math.max(a, end);
        end = b;
      }
      return total;
    }

    private mindSharesPlace(other: Stuff): boolean {
      if (!MixinApi.isContainable(this) || !MixinApi.isContainable(other)) return false;
      const here = this.getContainer();
      return here !== null && here === other.getContainer();
    }

    private isAwakeMind(other: Stuff): boolean {
      return MixinApi.isVitals(other) && other.getConsciousness() === 'conscious';
    }

    /**
     * ⭐ Someone spoke or emoted in this mind's place (review 11) — called on
     * every mind there by the speaking verbs, whoever spoke: a player, a
     * Cast member, an Extra with no meter of its own. Speaking yourself marks
     * who was here to hear it; hearing marks who spoke — unless you hold the
     * speaker in negative regard (an argument does not comfort). An animal
     * hears only the keeper it chose.
     */
    public noteUtterance(speaker: Stuff): void {
      if (!this.hasMind() || this.getConsciousness() !== 'conscious') return;
      const self = this as unknown as Stuff;
      this.reconcileEquanimity();
      const now = this.mindNowS();
      if (speaker === self) {
        if (!MixinApi.isContainable(self)) return;
        const here = self.getContainer();
        if (!here || !MixinApi.isContainer(here)) return;
        for (const other of here.getContents()) {
          if (other !== self && this.isAwakeMind(other)) this._mindSpokeAmong.set(other.stuffId, now);
        }
      } else {
        if (!this.isPersonMind()) {
          if (!(MixinApi.isBonded(self) && self.hasChosen(speaker))) return;
        } else if (MixinApi.isBeliefStore(self) && self.regardFor(speaker) < 0) {
          return;
        }
        this._mindHeard.set(speaker.stuffId, now);
      }
      // A lean moves slowly: read it at most once a game hour per mind, not per line.
      if (now - this._mindTemperAtS >= 3600) {
        void this.refreshMindTemper().catch((err: unknown) => this.reportMindError('temper', err));
      }
      if (this._mindAlarm === null) this.armMindAlarm();
    }

    public noteRelish(score: number, needed: boolean): void {
      if (!this.hasMind() || !(score > 0)) return;
      this.reconcileEquanimity();
      const now = this.mindNowS();
      const strength = Math.min(1, score) * (needed ? 1.5 : 1);
      // Never stacked: the stronger of the two, for the longer of the two.
      this._afterglowStrength = now < this._afterglowUntilS ? Math.max(this._afterglowStrength, strength) : strength;
      this._afterglowUntilS = Math.max(this._afterglowUntilS, now + dial(AppSettingKeys.mindAfterglowSec, 1800));
      this.armMindAlarm();
    }

    /** A liked mouthful glows (D14): the liking and the need, read where it is taken. */
    public override takeMouthful(food: Stuff, opts?: { helping?: boolean; at?: number }): Savor | null {
      const savor = super.takeMouthful(food, opts);
      if (savor && savor.liking.score > 0) this.noteRelish(savor.liking.score, this.hungerRaises());
      return savor;
    }

    /**
     * ⭐ Moving clears company (D13) — whoever kept you company is not here —
     * and arriving in a place is seeing it (D9a). Chains `super`.
     */
    public override onMoved(from: (Stuff & Container) | null, to: (Stuff & Container) | null): void {
      super.onMoved(from, to);
      if (!this.hasMind()) return;
      this.reconcileEquanimity();
      this._mindHeard.clear();
      this._mindSpokeAmong.clear();
      if (to) void this.behold(to).catch((err: unknown) => this.reportMindError('behold', err));
    }

    /**
     * ⭐ A drink's relief (D8): each swallow of ethanol credits
     * `mind.reliefPerGram` a gram, shrinking as tolerance grows, and says so.
     */
    protected override routeIntake(material: Material, liters: number, payload: BulkPayload | null = null, hostKg?: number, share?: number): void {
      const before = this.digestionPools['alcohol'] ?? 0;
      super.routeIntake(material, liters, payload, hostKg, share);
      const grams = (this.digestionPools['alcohol'] ?? 0) - before;
      if (!(grams > 0) || !this.isPersonMind()) return;
      const tol = this.reserves['alcohol-tolerance'];
      const tolerance = tol && tol.capacityValue > 0 ? Math.min(1, tol.currentValue / tol.capacityValue) : 0;
      // ⭐ The relief tapers with blood alcohol (review 12): full sober, none
      // by `mind.reliefNoneBac` — a drink or two helps; a bottle is just drunk.
      // Integrated over THIS dose, from the blood alcohol already coming (in
      // the blood and still in the gut), so one big swallow tapers too.
      const relief = dial(AppSettingKeys.mindReliefPerGram, 0.5) * this.reliefGrams(before, grams) * (1 - tolerance);
      if (!(relief > 0)) return;
      this.reconcileEquanimity();
      const level = this.equanimityLevelPct();
      if (level === null || level >= 100) return;
      this.gainEquanimity(relief);
      const tell = !this._mindReliefTold;
      this._mindReliefTold = true;
      const what = material.getPresentation() || 'drink';
      // Said after the act's own line (`You drink the gin.`), which the verb
      // sends in the same synchronous block as this swallow — once a bout.
      queueMicrotask(() => {
        if ((this as unknown as Stuff).isDestroyed()) return;
        if (tell) this.mindTell(`The ${what} takes the edge off.`);
        this.noteBodyState();
      });
    }

    /**
     * The grams of a dose that bring relief: each gram counts by the taper at
     * the blood alcohol it brings the body to (Widmark, r = 0.68 — the
     * population mean), `1 − bac / none`, so the dose's share past `none`
     * brings nothing. Closed form of that linear taper's integral.
     */
    private reliefGrams(pendingGrams: number, grams: number): number {
      const none = dial(AppSettingKeys.mindReliefNoneBac, 0.08);
      if (!(none > 0)) return 0;
      const self = this as unknown as Stuff;
      const kg = (MixinApi.isTangible(self) ? self.getMass().rawValue() : 0) || 70;
      const perGram = 1 / (0.68 * kg * 10); // g/dL each gram brings
      const b0 = this.getBAC().rawValue() + pendingGrams * perGram;
      const g = Math.max(0, Math.min(grams, (none - b0) / perGram));
      return g * (1 - b0 / none) - (perGram * g * g) / (2 * none);
    }

    /** A night slept drunk says so once, at the waking (D8). */
    public override wake(cause: WakeCause, by?: Stuff): SleepAnswer {
      const answer = super.wake(cause, by);
      if (this._sleptDrunk && !this.isSleeping()) {
        this._sleptDrunk = false;
        if (this.isPersonMind()) this.mindTell('You wake, but the sleep did you less good than it should have.');
      }
      return answer;
    }

    // ───────── fear and the break (D9, D9a, D10) ─────────

    /**
     * ⭐ A wound jolts by its severity (D9) — at the one door every harm
     * driver uses. `afflict` is synchronous and the jolt reads traits, so it
     * is fired and caught (R3): its line lands a tick after the wound's.
     */
    public override afflict(condition: ActiveCondition): boolean {
      const ok = super.afflict(condition);
      if (ok && condition.kind === 'trauma' && this.hasMind()) {
        // On the harm scale's own lines: a wound that clots by itself is a
        // start, a real wound a fright, a severe one (avulsion's floor) a shock.
        const sev = condition.severity;
        const bySeverity: Jolt = sev < HARM_DEFAULTS.CLOT_SEVERITY ? 'start'
          : sev < HARM_DEFAULTS.AVULSION_SEVERITY_FLOOR ? 'fright' : 'shock';
        // ⭐ Sized by surprise as well as severity (review 1).
        const surprise = this.woundSurprise();
        const size = surprise === 'none' ? null : surprise === 'smaller' ? smaller(bySeverity) : bySeverity;
        if (size) this.joltSoon(size, 'wound');
      }
      return ok;
    }

    /**
     * How much a wound landing now surprises this mind (review 1): `none` for
     * harm it consented to — held for an operation, or a non-lethal bout it
     * opened itself; `smaller` inside any other fight it is in; `full`
     * otherwise, and for a defender caught unawares.
     */
    private woundSurprise(): 'none' | 'smaller' | 'full' {
      const self = this as unknown as Stuff;
      if (this.getEngagementBySlot('body')?.type === OPERATION_HOLD_TYPE) return 'none';
      const session = CombatApi.sessionFor(self);
      if (!session) return 'full';
      if (session.getState(self)?.flags.has('ambushed')) return 'full';
      const terms = session.getTerms();
      if (terms.consented && terms.lethality === 'non-lethal' && terms.initiator === self.getIdentityPath()) return 'none';
      return 'smaller';
    }

    /**
     * Fire a jolt from a synchronous seam (a wound, a trap, a death seen):
     * caught and reported, never thrown into the producer (R3).
     */
    public joltSoon(size: Jolt, cause: JoltCause): void {
      void this.jolt(size, cause).catch((err: unknown) => this.reportMindError('jolt', err));
    }

    private reportMindError(what: string, err: unknown): void {
      const self = this as unknown as Stuff;
      void DiagnosticApi.record({
        path: self.getTemplatePath() ?? self.stuffId,
        channel: 'mind',
        severity: 'error',
        message: `equanimity ${what} failed for ${self.getIdentityPath() ?? self.stuffId}: ${err instanceof Error ? err.message : String(err)}`,
      }).catch(() => {
        // @quiet the report is best-effort; the mind goes on
      });
    }

    /**
     * `silent` spends without the size's line — for a jolt whose line is
     * somebody else's (against the grain: the trope's telling is the line).
     */
    public async jolt(size: Jolt, cause: JoltCause, opts: { silent?: boolean } = {}): Promise<void> {
      void cause;
      if (!(JOLTS as readonly string[]).includes(size)) throw new Error(`jolt: unknown size '${String(size)}'`);
      if (!this.hasMind()) return;
      await this.refreshMindTemper();
      if (this.getConsciousness() !== 'conscious') return;
      const self = this as unknown as Stuff;
      if (self.isDestroyed()) return;
      this.reconcileEquanimity();
      const level = this.equanimityLevelPct();
      if (level === null) return;
      const seed = size === 'start' ? dial(AppSettingKeys.mindJoltStartPct, 10)
        : size === 'fright' ? dial(AppSettingKeys.mindJoltFrightPct, 30)
        : dial(AppSettingKeys.mindJoltShockPct, 60);
      const amount = seed * this._boldWeight;
      const now = this.mindNowS();
      // ⭐ Coalesce (D9): a second jolt in the same game second spends only
      // its excess, and says nothing more (a dart is a trap AND a wound).
      // `now` is fractional game seconds, so the test is a one-second window.
      if (this._mindLastJolt && Math.abs(now - this._mindLastJolt.atS) < 1) {
        const extra = amount - this._mindLastJolt.amount;
        if (extra > 0) {
          this._mindLastJolt.amount = amount;
          this.spendEquanimity(extra);
          this.noteBodyState();
        }
        return;
      }
      this._mindLastJolt = { atS: now, amount };
      const wasRagged = this.mindFreshBand() === 'ragged';
      this.spendEquanimity(amount);
      if (size === 'shock' && wasRagged && this.isPersonMind() && !this.isDying() && this.faintUntilS === 0 && this.maySafelyFaint()) {
        this.mindBreak();
        return;
      }
      if (!opts.silent) this.mindTell(JOLT_LINE[size]);
      this.noteBodyState();
    }

    /**
     * ⭐ Never where going down would itself kill (review 17): immersed past
     * the surface. (A climb is a crossing, not a held state, so no body is
     * mid-climb when a shock lands.) In a fight the faint is honest.
     */
    private maySafelyFaint(): boolean {
      const medium = BiomeApi.mediumFor(this as unknown as Stuff);
      return !(medium.immersed && !medium.atSurface);
    }

    private spendEquanimity(pct: number): void {
      this.seedMindLadder();
      const level = this.equanimityLevelPct();
      if (level === null) return;
      this.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(-Math.min(level, pct), '%'));
    }

    public async behold(sight: Stuff): Promise<void> {
      if (!this.hasMind() || !MixinApi.isVisible(sight)) return;
      const size = sight.getFrightens();
      if (!size) return;
      const key = sight.getIdentityPath() ?? sight.getTemplatePath() ?? sight.stuffId;
      const now = this.mindNowS();
      const seen = this.frightSeen[key];
      // A meeting counts at most once a game day — the grain of exposure.
      if (seen !== undefined && now - seen.at < DAY_S) return;
      // ⭐ Used to it (review 6): each day's meeting takes a size off; a week
      // away (`mind.habituationRecoverySec`) gives one back.
      const week = dial(AppSettingKeys.mindHabituationRecoverySec, 7 * DAY_S);
      const recovered = seen === undefined ? 0 : Math.floor((now - seen.at) / (week > 0 ? week : 7 * DAY_S));
      const steps = Math.max(0, (seen?.steps ?? 0) - recovered);
      let felt: Jolt | null = size;
      for (let i = 0; i < steps && felt; i++) felt = smaller(felt);
      // Pruned at each write: a sight forgotten entirely needs no record.
      const next: Record<string, FrightSeen> = {};
      for (const [k, v] of Object.entries(this.frightSeen)) {
        if (now - v.at < (week > 0 ? week : 7 * DAY_S) * (JOLTS.length + 1)) next[k] = v;
      }
      // Capped where the sight reaches nothing, so a week away gives back exactly one size.
      next[key] = { steps: Math.min(JOLTS.indexOf(size) + 1, steps + 1), at: now };
      this.frightSeen = next;
      if (felt) await this.jolt(felt, 'sight');
    }

    public isFainted(): boolean {
      return this.faintUntilS > 0;
    }

    /** ⭐ The break (D10): a faint, seen by the room, never lethal. */
    private mindBreak(): void {
      const self = this as unknown as Stuff;
      const now = this.mindNowS();
      this.faintUntilS = now + dial(AppSettingKeys.mindFaintSec, 45);
      this.mindTell('Your nerve goes. The room tips, and the floor comes up to meet you.');
      this.mindToRoom((who, subj) =>
        Mml.compose`${who}'s eyes roll back and ${subj} ${subj === 'they' ? 'drop' : 'drops'} to the floor.`,
      );
      void ConditionApi.conditions()
        .ensure(FAINT_CONDITION_PATH)
        .then(() => {
          if (self.isDestroyed() || this.faintUntilS === 0) return;
          this.afflict({ kind: 'affliction', templatePath: FAINT_CONDITION_PATH, stage: 1, elapsed: 0 });
          if (this.getPosture() !== Postures.Lie) this.setPosture(Postures.Lie);
          this.noteBodyState();
        })
        .catch((err: unknown) => this.reportMindError('faint', err));
      this.armMindAlarm();
    }

    private mindComeRound(): void {
      if (this.faintUntilS === 0) return;
      this.faintUntilS = 0;
      for (const c of [...this.getConditions()]) {
        if (c.kind === 'affliction' && c.templatePath === FAINT_CONDITION_PATH) this.relieve(c);
      }
      this.mindTell('You come round on the floor, shaking.');
      this.mindToRoom((who) => Mml.compose`${who} comes round, shaking.`);
      this.noteBodyState();
      this.armMindAlarm();
    }

    /** One line to this mind on `self.body`. */
    private mindTell(line: string): void {
      try {
        MessageApi.scene(this as unknown as Stuff)
          .topic('self.body')
          .toSelf(Mml.compose`${line}`)
          .send();
      } catch {
        // @quiet a bare body (no Sensor) has no cue surface; the meter still moves
      }
    }

    /** One line to the others in the place (the break only — P17). */
    private mindToRoom(body: (who: Mml, subj: string) => Mml): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isContainable(self)) return;
      try {
        MessageApi.scene(self)
          .topic('act.deed')
          .toPeers(body(Mml.actor(self), GrammarApi.pronoun(self, 'subj')))
          .send();
      } catch {
        // @quiet nobody to see it
      }
    }

    /** Refresh the trait weights from the ledger (D9, D13): 1 with no traits. */
    private async refreshMindTemper(): Promise<void> {
      this._mindTemperAtS = this.mindNowS();
      const self = this as unknown as Stuff;
      if (!this.isPersonMind() || !MixinApi.isDispositioned(self)) {
        this._boldWeight = 1;
        this._companyWeight = 1;
        return;
      }
      const clamp = 100;
      const [bold, social] = await Promise.all([self.traitPosition('boldness'), self.traitPosition('sociability')]);
      const b = Math.max(-1, Math.min(1, bold.position / clamp));
      const s = Math.max(-1, Math.min(1, social.position / clamp));
      this._boldWeight = Math.max(0, 1 - b * dial(AppSettingKeys.mindBoldSpread, 0.4));
      this._companyWeight = Math.max(0, 1 + s * dial(AppSettingKeys.mindSociabilitySpread, 0.5));
    }

    // ───────── readers (D11, D15) ─────────

    public equanimityFactor(reader: EquanimityReader): number {
      if (!this.hasMind()) return 1;
      // Mana's factor is read INSIDE the chain (its consumer's throttle), so
      // it reads the word as it stands; the fight and the working bring the
      // body current first.
      const band = reader === 'mana' ? this.equanimityBand() : this.mindFreshBand();
      if (band === 'steady') return 1;
      if (reader === 'mana') {
        return band === 'ragged' ? dial(AppSettingKeys.mindManaRagged, 0.5)
          : band === 'frayed' ? dial(AppSettingKeys.mindManaFrayed, 0.75)
          : dial(AppSettingKeys.mindManaUnsettled, 0.9);
      }
      return band === 'ragged' ? dial(AppSettingKeys.mindEdgeRagged, 0.7)
        : band === 'frayed' ? dial(AppSettingKeys.mindEdgeFrayed, 0.85)
        : dial(AppSettingKeys.mindEdgeUnsettled, 0.95);
    }

    public longActStretch(): number {
      if (!this.isPersonMind()) return 1;
      const band = this.mindFreshBand();
      if (band === 'ragged') return dial(AppSettingKeys.mindStretchRagged, 2);
      if (band === 'frayed') return dial(AppSettingKeys.mindStretchFrayed, 1.5);
      return 1;
    }

    /** The fight's edge is the mind's (D15). Chains `super`. */
    public override fightComposure(): number {
      return super.fightComposure() * this.equanimityFactor('sharpness');
    }

    /** Caught unawares at the opening is a fright (D9). Chains `super`. */
    public override onSessionEntered(ctx: CombatHookContext): void {
      super.onSessionEntered(ctx);
      if (!ctx.actorState?.flags.has('ambushed')) return;
      this.joltSoon('fright', 'ambush');
      // ⭐ The place startles too (review 3): a start for each mind here that
      // did not see the attacker coming.
      const self = this as unknown as Stuff;
      const attacker = ctx.target;
      if (!attacker || !MixinApi.isContainable(self)) return;
      const here = self.getContainer();
      if (!here || !MixinApi.isContainer(here)) return;
      for (const other of here.getContents()) {
        if (other === self || other === attacker || !MixinApi.isEquanimity(other)) continue;
        if (!PerceptionApi.perceives(other, attacker)) other.joltSoon('start', 'ambush');
      }
    }

    // ───────── the word (D16) ─────────

    /** The body's words gain the mind's — only below steady, only for a person. */
    public override bodyState(): BodyState {
      const state = super.bodyState();
      if (!this.isPersonMind()) return state;
      const band = this.equanimityBand();
      return band === 'steady' ? state : { ...state, mind: band };
    }

    /** The word speaks by its own ladder (D16); a shade's change goes home (D4). */
    public override noteBodyState(): void {
      super.noteBodyState();
      const self = this as unknown as Stuff;
      if (self.isDestroyed() || !this.isPersonMind()) return;
      const band = this.equanimityBand();
      const said = this._mindLadder.note(band);
      if (said === 'worse' && WORSE_CUE[band]) this.mindTell(WORSE_CUE[band]!);
      else if (said === 'better' && BETTER_CUE[band]) this.mindTell(BETTER_CUE[band]!);
      else if (said === 'recovered') this.mindTell(STEADY_AGAIN);
      if ((said === 'worse' || said === 'better' || said === 'recovered') && MixinApi.isIncorporeal(self)) {
        void this.handMindBack().catch((err: unknown) => this.reportMindError('handback', err));
      }
    }

    /** Somebody arrived: bring the mind current and arm its alarm. Chains `super`. */
    public override comeIntoView(): void {
      this.reconcileEquanimity();
      this.armMindAlarm();
      super.comeIntoView();
    }

    /**
     * The alarm (D10, D16): a faint's end, else — while watched and below
     * steady — a read inside the hour, so an idle person hears the word lift.
     */
    private armMindAlarm(): void {
      this._mindAlarm?.cancel();
      this._mindAlarm = null;
      if (!this.hasMind()) return;
      // A world with no event bus (a unit world) cannot hold a host-bound alarm.
      if (!this._mindBusSeen) {
        if (StuffApi.findAllByTemplatePath('/platform/idea/registry/EventRegistry').length === 0) return;
        this._mindBusSeen = true;
      }
      const now = this.mindNowS();
      let at = 0;
      if (this.faintUntilS > 0) at = Math.max(now + 1, this.faintUntilS);
      else if (this.isPersonMind() && this.isWatched()) {
        const pct = this.reserves[EQUANIMITY_RESERVE_KEY]?.currentValue ?? 100;
        if (pct >= 100) return;
        at = now + 600; // inside the hour: an idle person hears the word lift
      }
      if (at === 0) return;
      this._mindAlarm = WorldClockApi.at(Quantity.of(at, 's'), () => this.mindAlarm(), {
        host: this as unknown as Stuff,
        tag: 'mind',
      });
    }

    private mindAlarm(): void {
      this._mindAlarm = null;
      const self = this as unknown as Stuff;
      if (self.isDestroyed()) return;
      if (this.faintUntilS > 0 && this.mindNowS() >= this.faintUntilS) this.mindComeRound();
      // The metabolism's read speaks the word when it lands (noteBodyState).
      if (this.isLivingBody()) this.reconcileMetabolism();
      else this.noteBodyState();
      if (this._mindAlarm === null) this.armMindAlarm();
    }

    // ───────── one meter per person (D4) ─────────

    public forkSlice_Equanimity(): unknown {
      const pct = this.equanimityLevelPct();
      return pct === null ? null : { pct };
    }

    public mergeSlice_Equanimity(slice: unknown): void {
      if (slice === null || typeof slice !== 'object') return;
      const pct = (slice as { pct?: unknown }).pct;
      if (typeof pct !== 'number' || !Number.isFinite(pct)) return;
      this.installEquanimityReserve();
      if (!this.hasReserve(EQUANIMITY_RESERVE_KEY)) return;
      const level = this.equanimityLevelPct() ?? 100;
      this.adjustReserve(EQUANIMITY_RESERVE_KEY, Quantity.of(Math.max(0, Math.min(100, pct)) - level, '%'));
      this.equanimityStampS = this.mindNowS();
      this._mindBand = null;
    }

    public async handMindBack(): Promise<void> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isIncorporeal(self) || !MixinApi.isCitizen(self)) return;
      const pct = this.equanimityLevelPct();
      if (pct === null) return;
      await PersistableApi.storeReserveLevel(`/platform/agent/Avatar/${self.getPlayerId()}`, EQUANIMITY_RESERVE_KEY, pct)
        .catch((err: unknown) => this.reportMindError('handback', err));
    }
  }
  return EquanimityMixin;
}
