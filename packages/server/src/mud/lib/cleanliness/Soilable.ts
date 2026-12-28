/**
 * SoilableMixin — ⭐ **dirt by kind, on the layer an act reached**
 * (cleanliness D1).
 *
 * A thing that can get dirty carries DEPOSITS: an amount of a row-declared
 * dirt kind (`blood`, `grease`, `mud`… — `DirtKind` rows, any pack) at a
 * SITE. A body's sites are its part keys (`body.arm.left.hand`); a
 * garment, a floor, a pot or a pane has one site, `''`. The amount is a
 * dimensionless load: `0.1` marks a thing, `0.4` soils it, `1` is filthy
 * (the `cleanliness.band.*` dials).
 *
 * ⭐⭐ **Nothing here has a clock.** Dirt arrives only because an act put
 * it there — {@link Soilable.soil} is the ONE writer, and every producer
 * (butchering, walking a mire, stoking a fire, milking) calls it at the
 * moment of the act, on the layer the act reached. A shirt in a wardrobe
 * for a year is exactly as clean as the day it went in. This replaces the
 * retired hands clock (`HygieneMixin`, a six-hour linear decay that made
 * clean hands go dirty by themselves), and it is `textiles.md § The
 * soiling seam`'s rule: *a local interaction is a call, not a broadcast*.
 *
 * Bands are WORDS (`clean · marked · soiled · filthy`); the presentation
 * reads the kinds as adjectives off their rows (*bloodied and greasy*).
 *
 * ⭐ **Blood is a sample.** A `blood` deposit made by a bleeding body keeps
 * a {@link StainRecord} — the bleeder's TRUE type and system, the way a
 * drawn `BloodUnit` does — so `analyze blood <shirt>` can read whose it
 * was.
 *
 * ⭐⭐ **The dirt remembers who left it** (sanitation D17, requirements
 * pattern 1): every deposit made `by` somebody keeps their name beside it
 * (`leftBy`, per site and kind — the last to leave it there, and whether
 * it was an accident: a body's blood always is, the limit is), saved with
 * the deposits, gone with the dirt. Ordinary wear (no `by`) names nobody.
 * Two beats are read off it, by this mixin and nobody else — `soil` when
 * the next body in finds somebody else's dirt past what the place expects
 * ({@link Soilable.noteFoundBy}), `tidy` when somebody cleans dirt that was
 * not theirs (any removal `by` a cleaner that takes it). Nothing is written
 * per use; only a trope that fires writes anything lasting.
 *
 * What WASHING does (`wash(spec)`, the chemistry) and the clean TIERS the
 * kitchen and the clinic read are on this mixin too — the mixin is the
 * authority, every verb a dumb caller.
 *
 * ⛔ Never a `Map` (no BSON shape); never an event; never the word
 * "condition" (it means three things already).
 */

import { Aroma } from '../perception/Aroma';
import type { SmellNote } from '../perception/Smell';
import { Mixins, type NestingConstructor, type FieldMeta } from '../mixin';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies, type SecurityPolicy } from '../security/SecurityPolicies';
import type { Stuff } from '../stuff/Stuff';
import type { Employed } from '../employment/Employed';
import type { AugmentOpts, MarkupAugmenter } from '../../api/mml';
import { AppApi } from '../../api/app';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { WorldClockApi } from '../../api/worldclock';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePaths } from '../paths';
import { Contamination } from '../material/Contaminable';
import { BrushableMixin, type BrushRefusal, type BrushResult } from './Brushable';
import type { BrushOffer } from '../material/DecayMark';
import { WashableMixin } from './Washable';
import { CarriedLoads, type CarriedRecord } from './CarriedLoads';
import { Commons } from './Commons';
import { NormSubject } from '../governance/NormSubject';
import { DirtKinds, type DirtKindDescriptor } from './DirtKind';
import type { CleanserAction, CleanserDescriptor } from './Cleanser';
import { MaterialApi } from '../../api/material';
import { NarrativeApi } from '../../api/narrative';
import { PerceptionApi } from '../../api/perception';
import { ExecutionContextApi } from '../../api/execution-context';
import type { BeatParam } from '../narrative/Beat';

/** The four soil bands, cleanest first — words, ordinal. */
export const SOIL_BANDS = ['clean', 'marked', 'soiled', 'filthy'] as const;
export type SoilBand = (typeof SOIL_BANDS)[number];

/** What a house rule says of dirt: the worst band a person may leave the place in. */
export const UPKEEP = new NormSubject<SoilBand | null>('upkeep', {
  unstated: null,
  legal: `is one of ${SOIL_BANDS.join(' · ')}`,
  read: (stated) => SOIL_BANDS.find((b) => b === stated),
});

/**
 * ⭐ The clean tiers (cleanliness D14), lowest first — a DERIVED word,
 * never stored: what was done to a thing since its last deposit. Washing
 * removes (`clean`), hot water with a soap or an alkali sanitises, a boil
 * held long enough disinfects, a dry heat or a flame past 433 K sterilises.
 * `dirty` is below presentable: the thing shows its soil or a film.
 */
export const CLEAN_TIERS = [
  'dirty',
  'presentable',
  'clean',
  'sanitised',
  'disinfected',
  'sterile',
] as const;
export type CleanTier = (typeof CLEAN_TIERS)[number];

/** The whole-thing site — a garment, a floor, a pot, a pane. */
export const WHOLE_SITE = '';

/** Default dials (`cleanliness.band.*` overrides). */
export const SOIL_DEFAULTS = {
  MARKED_AT: 0.1,
  SOILED_AT: 0.4,
  FILTHY_AT: 1,
  /** A load never reads above this — piling more on adds nothing. */
  MAX_LOAD: 2,
  /** A kind below this share of the marked threshold is not worth a word. */
  WORDLESS_BELOW: 0.25,
} as const;

/**
 * A blood deposit's sample — the bleeder's TRUE values, the drawn-unit
 * rule. Flat scalars so it round-trips with no marshaller.
 */
export interface StainRecord {
  site: string;
  kind: string;
  /** Washed hot enough to set (D8): then only an oxidiser lifts it. */
  set: boolean;
  /** The ABO phenotype. */
  type: string;
  /** The blood system the type belongs to. */
  system: string;
  speciesPath: string;
  /** Whose blood — a durable person key. ⚠ a spoiler (level 2). */
  donorIdentityPath: string;
}

/** The last wash a site had — what the clean tiers read (D14). */
export interface WashStamp {
  atS: number;
  cleanserKey: string | null;
  action: CleanserAction | null;
  waterK: number;
  hardnessDgh: number;
}

/** The last sterilising heat since the last deposit (D14). */
export interface HeatStamp {
  peakK: number;
  heldS: number;
  atS: number;
}

/**
 * ⭐ A thing's own clock in a bath (controllers-are-io D8c): when it went
 * in, how far its time at the bath's heat has been credited, and how long
 * it has been held there since it went in. The vessel's reconcile credits
 * it ({@link Soilable.holdAtHeatFor}); the bath's own boil clock is the
 * LIQUID's and says nothing about when a bandage was dropped into it.
 */
export interface BathHold {
  enteredAtS: number;
  creditedToS: number;
  heldS: number;
}

/** The bath a thing is held in — a vessel whose temperature has a history. */
export interface HeatBath {
  temperatureTrajectory(fromS: number, toS: number): { secondsAtOrAbove(k: number): number };
}

/**
 * One cleanser in a wash: its row, and the material it is made of (whose
 * `corrosiveTo` is what a lye or a vitriol BURNS — derived, never
 * authored on the cleanser).
 */
export interface WashCleanser {
  row: CleanserDescriptor;
  materialPath: string | null;
  /** The thing it came from (a bar, a flask) — what a wash spends. */
  source?: Stuff;
}

/**
 * ⭐ What a wash brings to a thing (cleanliness D10) — the three
 * contributions and the water's own read. Built by the verb from what is
 * in reach; the chemistry is the thing's.
 */
export interface WashSpec {
  /** The water's temperature, K — read from what holds it. */
  waterK: number;
  /** The water's hardness, °dH — the source's, carried by the water. */
  hardnessDgh: number;
  /** Zero or more cleansers (soap, and soda to soften the water). */
  cleansers: readonly WashCleanser[];
  /** Effort: `1` a plain wash, `3` a scrub. Time is the third contribution. */
  effort: number;
  /** Other things in the same water (the bleed of an unfast dye). */
  coWashed?: readonly Stuff[];
  /**
   * ⭐ Who is washing (sanitation D17) — the dirt a wash takes was theirs
   * or somebody else's; `null`/absent is a wash by nobody in particular.
   */
  by?: Stuff | null;
}

/**
 * ⭐ Who left a deposit (sanitation D17): an identity path, whether it was
 * an accident (fortune, not choice), and whether it has been found and told
 * (P32, finalize audit — saved with the dirt, so a restart never tells it
 * twice). Plain, so it rides the snapshot.
 */
export interface LeftBy {
  by: string;
  accident?: true;
  told?: true;
}

/** One remembered deposit, as a reader sees it. */
export interface LeftByEntry {
  site: string;
  kind: string;
  by: string;
  accident: boolean;
  /** Already found and told — saved with the dirt, so ten arrivals (or a restart) tell it once. */
  told: boolean;
}

/** What lifts one dirt kind at one site (`Soilable.liftedBy`). */
export interface DirtLift {
  set: boolean;
  /** Plain water takes most of it (the row's `waterLifts` ≥ ½, unset). */
  waterAlone: boolean;
  /** The cleanser mechanisms that answer it now. */
  actions: readonly CleanserAction[];
}

/** What a wash did — the verb renders this and nothing else. */
export interface WashOutcome {
  /** Kind → load removed. */
  removed: Record<string, number>;
  /** Kinds that SET in this wash (blood in hot water). */
  setNow: string[];
  /** What the wash did to the thing itself: `felted` · `shrunk` ·
   * `rotted` · `burnt` · `scratched` · `faded` · `bled-onto`. */
  damage: string[];
  /** The band after. */
  band: SoilBand;
}

export interface Soilable {
  /**
   * ⭐ THE writer. Deposit `amount` of dirt `kind` at `site` (`''` = the
   * whole thing). `by` is the source — kept only for blood (the sample).
   * Clears the heat stamp: a sterile thing touched is no longer sterile.
   * ⭐ `carrying` — a live pathogen load the deposit carries and whose it
   * was (sanitation D19): an infected body's waste, a hand that touched it.
   */
  soil(
    kind: string,
    amount: number,
    by?: Stuff | null,
    site?: string,
    carrying?: CarriedLoads | null,
    accident?: boolean,
  ): void;
  /** ⭐ Does any deposit here remember who left it (cheap; the commons' first ask)? */
  hasLeftBy(): boolean;
  /** Who left the dirt at `site` (`''` the whole thing), kind by kind. */
  leftByAt(site?: string): LeftByEntry[];
  /** Mark one remembered deposit found and told (the runtime mark). */
  markLeftByTold(site: string, kind: string): void;
  /**
   * ⭐⭐ `finder` came in and found this (sanitation D17): the `soil` beat
   * (what: place), when this thing's band is past what the place it is
   * found in expects (its house rules, D146), the dirt at fault was left by
   * somebody other than the finder, not by accident, and nobody has been
   * told of it yet. Asked by the crossing (the floor) or the stall the
   * finder entered; the place's rules are read only when such dirt is here.
   */
  noteFoundBy(finder: Stuff): Promise<void>;
  /**
   * ⭐ What the dirt at `site` carries, with its source (sanitation F4) —
   * empty where no infected waste or hand has touched it.
   */
  carriedLoadsAt(site?: string): CarriedLoads;
  /** Total load at `site`; with no site, the worst site. */
  soilAt(site?: string): number;
  /** One kind's load at `site`. */
  soilLoad(kind: string, site?: string): number;
  /** The band at `site`; with no site, the worst site. */
  soilBand(site?: string): SoilBand;
  /** Kinds present at `site`, heaviest first; with no site, at any site. */
  soilKinds(site?: string): string[];
  /** Every site carrying anything. */
  soilSites(): string[];
  /**
   * Remove `fraction` of one kind at `site`; returns the amount removed.
   * ⭐ `by` — who cleaned it (sanitation D17): a removal by somebody that
   * takes the deposit (all of it, or at least half) takes its name with
   * it, and when the name was somebody else's it is a `tidy`.
   */
  removeSoil(kind: string, fraction: number, site?: string, by?: Stuff | null): number;
  /** Whether `kind` at `site` has SET (a hot-washed blood stain). */
  isSoilSet(kind: string, site?: string): boolean;
  /** Mark `kind` at `site` set (or not). */
  setSoilSet(kind: string, site: string, set: boolean): void;
  /** The kinds as words — *bloodied and greasy* — or `''` when clean. */
  describeSoil(site?: string): string;
  /** The band and kinds as a sentence fragment — *soiled, bloodied and
   * greasy* — or `''` when clean. */
  soilPhrase(site?: string): string;
  /**
   * ⭐ @hook The `look` line for this thing's soil, or `''`. The default
   * speaks for the whole-thing site — *It is soiled, bloodied and greasy.*
   * A host words its own: a body says it per part (the Attired
   * impression), a floor names its boards and its strewing.
   */
  soilLookLine(viewer?: Stuff | null): string;
  /** Every blood sample on this thing (optionally one kind). */
  stainsOf(kind?: string): StainRecord[];
  /** Stamp a sterilising heat the act reached (boil, flame, oven hold). */
  recordHeat(peakK: number, heldS: number): void;
  /**
   * ⭐ HOLD it at a heat (cleanliness D14) — the whole act a boil or a flame
   * performs on a thing: the heat stamp the tiers read, and on a
   * Contaminable host the kill law at that heat for that long — a WET heat
   * (a boil, water activity ≈ 1) or a DRY one (a flame, ≈ 0.3), which is
   * why spores survive one and not the other.
   */
  holdAtHeat(tempK: number, holdS: number, opts: { wet: boolean }): void;
  /** ⭐ It went into a bath at `atS` — its bath clock starts. */
  enterBath(atS: number): void;
  /** It came out of the bath — its bath clock stops. */
  leaveBath(): void;
  /** Its clock in the bath it is in, or `null`. */
  getBathHold(): BathHold | null;
  /**
   * ⭐ HELD in `bath` at `tempK` since it went in (D8c) — called by the
   * vessel's own reconcile while it boils. Credits only the seconds since
   * the last credit (the bath's trajectory at or above `tempK`), kills
   * ONCE over that increment, and stamps the heat with the whole time held
   * since entry — so a bandage in a pot on the boil is disinfected by the
   * pot, read after read, with no act of anybody's.
   */
  holdAtHeatFor(tempK: number, bath: HeatBath): void;
  /**
   * ⭐ Brush it — or beat it — dry (cleanliness, review B46): each kind
   * gives up its `brushLifts` share, scaled by the effort (a beater on a
   * rug, a clothes brush on a coat). What is loose comes out; a film or a
   * stain stays for the wash. Returns what came off, by kind.
   */
  brushOff(effort: number, site?: string): Record<string, number>;
  /**
   * ⭐ How clean, in the tiers a kitchen, a clinic and a surgery read
   * (cleanliness D14) — derived on read from the band, the last wash and
   * the last heat since the last deposit.
   */
  cleanTier(site?: string): CleanTier;
  getHeatStamp(): HeatStamp | null;
  /** The last wash at `site`, or null. */
  getWashStamp(site?: string): WashStamp | null;
  /** Record a wash at `site` (the wash itself, and the laundress's). */
  recordWash(site: string, stamp: WashStamp): void;
  /**
   * ⭐⭐ THE wash (cleanliness D10): remove dirt at `site` by chemistry —
   * each kind by whether a cleanser's action is one it answers to, scaled
   * by the water's heat, the effort and the water's hardness; blood SETS
   * in hot water and then answers only to a bleach. Records the wash for
   * the tiers. A host adds what washing does to IT by override (a garment
   * felts, shrinks, rots, bleeds; a vessel tips its dregs).
   */
  washSite(spec: WashSpec, site?: string): WashOutcome;
  /**
   * @hook Settle what has been happening to this thing since it was last
   * read — a garment hung in the sun or the fumes (cleanliness D21). A
   * no-op by default; an async read point (`look`, `wash`) awaits it.
   */
  reconcileAiring(): Promise<void>;
  /**
   * @hook Why this thing is NOT washed in water — in words — or `null` when
   * it is. A floor kept by strewing is swept, not scrubbed (cleanliness
   * D15). The verb renders the refusal; the thing decides it.
   */
  washRefusal(): string | null;
  /**
   * @hook Whether a stain can SET in this thing (blood washed hot). Cloth,
   * a rug, a board's grain hold a set stain; skin does not — hot water on
   * bloodied hands washes them. Default `true`.
   */
  holdsSetStains(): boolean;
  /**
   * ⭐ How much of this thing a wash of `site` puts in the water, `0..1`
   * (B56): the whole of a shirt, a hand's surface share of a body. A wash
   * leaves what it washed that wet — washing is water.
   */
  washedShare(site: string): number;
  /**
   * ⭐ What will lift this dirt here — read off the dirt's own row, so a
   * competent eye's advice is derivable, never a table (the `cleanliness`
   * reading, B57): whether it has SET, whether plain water takes most of
   * it, and the cleanser mechanisms that answer it now.
   */
  liftedBy(kind: string, site?: string): DirtLift;
  /**
   * ⭐ What this smells of, from its dirt (B57): each kind's row `odour` ×
   * its load, summed; the identity is the strongest kind's. `null` when
   * nothing it carries smells. A body adds what it wears. The smell walk
   * reads it beside a `SmellSource`'s stored emission.
   */
  /** What its dirt gives a nose: one note per word, in OU. */
  soilOdor(): SmellNote[];

  // Public so the applier and the persistence spine can reflect into them.
  deposits: Record<string, number>;
  leftBy: Record<string, LeftBy>;
  fixedDeposits: string[];
  stains: StainRecord[];
  washes: Record<string, WashStamp>;
  heat: HeatStamp | null;
}

// mixin-order: outside ThermalMixin -- rebaseClocks: the wash clocks rebase over the thermal log
// mixin-order: outside VitalsMixin -- rebaseClocks: this layer wraps the inner one's
// mixin-order: outside DurableMixin -- brushRefusal, brushDown: this layer wraps the inner one's
export function SoilableMixin<TBase extends NestingConstructor<Stuff>>(
  Base: TBase,
) {
  // ⭐ A soilable thing is washed (`WashableMixin`, controller-liquidity W7c):
  // `wash` asks it the plan, and the default washes the load by `washSite`.
  // …and brushed (`BrushableMixin`, decomposition D9): the loose dirt out.
  class SoilableMixin extends WashableMixin(BrushableMixin(Base)) implements Soilable {
    static _mixinName: string = 'SoilableMixin';

    static fieldMeta: FieldMeta = {
      deposits: { persistent: true, runtimeState: true },
      fixedDeposits: { persistent: true, runtimeState: true },
      // ⚠ The bleeder's true type and who they were — what `analyze
      // blood` is for. A spoiler wherever it surfaces.
      stains: { persistent: true, runtimeState: true, spoiler: 2 },
      washes: { persistent: true, runtimeState: true },
      heat: { persistent: true, runtimeState: true },
      bath: { persistent: true, runtimeState: true },
      // ⭐ Site → what its dirt carries and whose it was (sanitation F4):
      // saved with the deposits, in whatever keeps this thing; empty on every
      // thing no infected waste or hand has touched.
      carried: { persistent: true, runtimeState: true, spoiler: 2 },
      // ⭐ `site|kind` → who left it (sanitation D17): saved with the
      // deposits in whatever keeps this thing; empty wherever only wear
      // (no `by`) has touched it, which is nearly everywhere.
      leftBy: { persistent: true, runtimeState: true },
    };

    static markupAugmenters: MarkupAugmenter[] = [soilAugmenter];

    /** `${site}|${kind}` → load. `{}` = clean. */
    public deposits: Record<string, number> = {};
    /** Deposit keys whose dirt has SET (a hot-washed blood stain). */
    public fixedDeposits: string[] = [];
    public stains: StainRecord[] = [];
    /** Site → the live load its dirt carries, with its source (F4). `{}` = none. */
    public carried: Record<string, CarriedRecord> = {};
    /** `${site}|${kind}` → who left it (D17). `{}` = nobody's. */
    public leftBy: Record<string, LeftBy> = {};
    /**
     * The tidies one cleaning is taking, by leaver, until it ends — a wash
     * takes urine and feces in one go, and that is one `tidy`, not two.
     * Runtime only; emptied as the beats are handed over.
     */
    private pendingTidy: Map<string, { cleaner: Stuff; cleanerId: string; accident: boolean }> | null = null;
    /** Site → the last wash there. */
    /** ⭐ The wash, heat and bath stamps move by the time away (cast-in-winter D7). */
    public rebaseClocks(deltaS: number): void {
      const sup = (Base.prototype as { rebaseClocks?: (d: number) => void }).rebaseClocks;
      if (typeof sup === 'function') sup.call(this, deltaS);
      for (const w of Object.values(this.washes)) if (w.atS > 0) w.atS += deltaS;
      if (this.heat && this.heat.atS > 0) this.heat.atS += deltaS;
      const bath = this.bath as { atS?: number } | null;
      if (bath && typeof bath.atS === 'number' && bath.atS > 0) bath.atS += deltaS;
    }

    public washes: Record<string, WashStamp> = {};
    public heat: HeatStamp | null = null;
    /** Its clock in the bath it is in (D8c), or `null` out of one. */
    public bath: BathHold | null = null;


    /** The restore door for the deposits: every dirt kind they name loads with them. */
    public async setDeposits(value: Record<string, number>): Promise<void> {
      const deposits = value ?? {};
      for (const key of Object.keys(deposits)) await MaterialApi.dirtKinds().ensure(splitKey(key)[1]);
      this.deposits = { ...deposits };
    }

    /** The restore door for the stains: every dirt kind they name loads with them. */
    public async setStains(value: StainRecord[]): Promise<void> {
      const stains = Array.isArray(value) ? value : [];
      for (const s of stains) await MaterialApi.dirtKinds().ensure(s.kind);
      this.stains = stains.map((s) => ({ ...s }));
    }

    /** The restore door for what the dirt carries: plain records, re-checked. */
    public setCarried(value: Record<string, CarriedRecord>): void {
      const out: Record<string, CarriedRecord> = {};
      for (const [site, rec] of Object.entries(value ?? {})) {
        const c = new CarriedLoads(rec);
        if (!c.isEmpty()) out[site] = c.record();
      }
      this.carried = out;
    }

    public carriedLoadsAt(site: string = WHOLE_SITE): CarriedLoads {
      return new CarriedLoads(this.carried[site]);
    }

    /** The restore door for who left the dirt: plain records, re-checked. */
    public setLeftBy(value: Record<string, LeftBy>): void {
      const out: Record<string, LeftBy> = {};
      for (const [key, rec] of Object.entries(value ?? {})) {
        if (!rec || typeof rec.by !== 'string' || rec.by === '') continue;
        out[key] = {
          by: rec.by,
          ...(rec.accident === true ? { accident: true as const } : {}),
          ...(rec.told === true ? { told: true as const } : {}),
        };
      }
      this.leftBy = out;
    }

    public hasLeftBy(): boolean {
      return Object.keys(this.leftBy).length > 0;
    }

    public leftByAt(site: string = WHOLE_SITE): LeftByEntry[] {
      const out: LeftByEntry[] = [];
      for (const [key, rec] of Object.entries(this.leftBy)) {
        const [s, kind] = splitKey(key);
        if (s !== site || !((this.deposits[key] ?? 0) > 0)) continue;
        out.push({ site: s, kind, by: rec.by, accident: rec.accident === true, told: rec.told === true });
      }
      return out;
    }

    /**
     * ⭐ Only the leaver's own body marks its dirt told (finalize audit): the
     * hands walked out unwashed are the ones the beat names.
     */
    @CallSecurity(
      SecurityPolicies.FromMixin(Mixins.Hygiene, {
        where: (caller, target, _m, args) => {
          const me = (caller as Stuff).getIdentityPath();
          const [site, kind] = args as [string, string];
          return !!me && (target as Stuff & Soilable).leftByAt(site).some((e) => e.kind === kind && e.by === me);
        },
      }),
    )
    public markLeftByTold(site: string, kind: string): void {
      const key = depositKey(site, kind);
      const rec = this.leftBy[key];
      if (rec && rec.told !== true) this.leftBy = { ...this.leftBy, [key]: { ...rec, told: true } };
    }

    public async noteFoundBy(finder: Stuff): Promise<void> {
      const finderId = finder.getIdentityPath();
      if (!finderId) return;
      // Somebody else's untold dirt first — a place's rules are read only for it.
      const untold = (): Array<[string, LeftBy]> =>
        Object.entries(this.leftBy).filter(
          ([key, rec]) =>
            rec.accident !== true && rec.by !== finderId && rec.told !== true && (this.deposits[key] ?? 0) > 0,
        );
      if (untold().length === 0) return;
      // ⚠ Imported on use: the place sits above the dirt in the import graph.
      const { default: Location } = await import('../place/Location');
      const place = this.commonsPlace();
      if (!(place instanceof Location)) return;
      const norm = await new Commons(place).upkeep();
      if (norm === null) return;
      let worst: { site: string; rec: LeftBy; load: number } | null = null;
      for (const [key, rec] of untold()) {
        const load = this.deposits[key] ?? 0;
        const [site] = splitKey(key);
        if (SOIL_BANDS.indexOf(this.soilBand(site)) <= SOIL_BANDS.indexOf(norm)) continue;
        if (worst === null || load > worst.load) worst = { site, rec, load };
      }
      if (worst === null) return;
      // Told once: every deposit of theirs here is found with it.
      const leaver = worst.rec.by;
      this.leftBy = Object.fromEntries(
        Object.entries(this.leftBy).map(([key, rec]) => [key, rec.by === leaver ? { ...rec, told: true as const } : rec]),
      );
      this.raiseCommonsBeat({
        beat: 'soil',
        roles: { soiler: leaver, affected: finderId },
        params: { what: 'place', norm, band: this.soilBand(worst.site), place: place.getPresentation() },
        witnesses: PerceptionApi.witnessesOf(finder, { exclude: [leaver] }),
        where: placePathOf(place),
      });
    }

    // ---------- the writer ----------

    /**
     * ⭐ `by` names who LEFT it (finalize audit — forged attribution): nobody,
     * the thing's own code (a toilet's bowl, named for its user), the caller
     * itself, the person acting, or a body's own deposits on what it wears
     * and stands on (Hygiene's doors, gated alike).
     */
    @CallSecurity(SecurityPolicies.AnyOf(namesItsDoer(2), SecurityPolicies.FromMixin(Mixins.Hygiene)))
    public soil(
      kind: string,
      amount: number,
      by: Stuff | null = null,
      site: string = WHOLE_SITE,
      carrying: CarriedLoads | null = null,
      accident: boolean = false,
    ): void {
      if (!kind || !(amount > 0)) return;
      if (carrying && !carrying.isEmpty()) {
        this.carried = { ...this.carried, [site]: this.carriedLoadsAt(site).merge(carrying).record() };
      }
      // ⭐ The act that makes a deposit loads its kind's row (by path),
      // so every later read of it is resident.
      this.dirtKind(kind);
      const key = depositKey(site, kind);
      const prior = this.deposits[key] ?? 0;
      const next = Math.min(SOIL_DEFAULTS.MAX_LOAD, prior + amount);
      this.deposits = { ...this.deposits, [key]: round(next) };
      this.heat = null;
      if (by && kind === DirtKinds.BLOOD) this.keepSample(site, kind, by);
      // ⭐ Who left it (D17): the last to leave dirt of this kind here. A
      // body's blood is never left by choice — a bleed, a kill, a carcass —
      // so it is always an accident; the limit says so itself.
      const leaver = by ? (by.getIdentityPath() ?? '') : '';
      if (leaver !== '') {
        const accidental = accident || kind === DirtKinds.BLOOD;
        // Fresh dirt is untold, whoever's it was before.
        this.leftBy = { ...this.leftBy, [key]: accidental ? { by: leaver, accident: true } : { by: leaver } };
      }
      const self = this as unknown as Stuff;
      if (MixinApi.isContaminable(self)) {
        const row = this.dirtKind(kind);
        for (const [pathogen, severity] of Object.entries(row?.contaminates ?? {})) {
          self.contaminate(pathogen, Math.min(1, severity * amount));
        }
        // …and what the deposit carried, on a surface that keeps a load (D19).
        for (const [pathogen, load] of Object.entries(carrying?.loads() ?? {})) {
          self.contaminate(pathogen, Math.min(1, load));
        }
      }
    }

    // ---------- reads ----------

    public soilAt(site?: string): number {
      if (site === undefined) {
        let worst = 0;
        for (const s of this.soilSites()) worst = Math.max(worst, this.siteTotal(s));
        return worst;
      }
      return this.siteTotal(site);
    }

    public soilLoad(kind: string, site: string = WHOLE_SITE): number {
      return this.deposits[depositKey(site, kind)] ?? 0;
    }

    public soilBand(site?: string): SoilBand {
      return bandOf(this.soilAt(site));
    }

    public soilKinds(site?: string): string[] {
      const byKind = new Map<string, number>();
      for (const [key, load] of Object.entries(this.deposits)) {
        if (!(load > 0)) continue;
        const [s, kind] = splitKey(key);
        if (site !== undefined && s !== site) continue;
        byKind.set(kind, Math.max(byKind.get(kind) ?? 0, load));
      }
      return [...byKind.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([k]) => k);
    }

    public soilSites(): string[] {
      const sites = new Set<string>();
      for (const [key, load] of Object.entries(this.deposits)) {
        if (load > 0) sites.add(splitKey(key)[0]);
      }
      return [...sites].sort();
    }

    public isSoilSet(kind: string, site: string = WHOLE_SITE): boolean {
      return this.fixedDeposits.includes(depositKey(site, kind));
    }

    public setSoilSet(kind: string, site: string, set: boolean): void {
      const key = depositKey(site, kind);
      const has = this.fixedDeposits.includes(key);
      if (set && !has && (this.deposits[key] ?? 0) > 0) {
        this.fixedDeposits = [...this.fixedDeposits, key];
      } else if (!set && has) {
        this.fixedDeposits = this.fixedDeposits.filter((k) => k !== key);
      }
      if (kind === DirtKinds.BLOOD) {
        this.stains = this.stains.map((s) =>
          s.site === site && s.kind === kind ? { ...s, set } : s,
        );
      }
    }

    /** ⭐ `by` names who CLEANED it — the same contract as {@link soil}'s leaver (finalize audit). */
    @CallSecurity(namesItsDoer(3))
    public removeSoil(
      kind: string,
      fraction: number,
      site: string = WHOLE_SITE,
      by: Stuff | null = null,
    ): number {
      const key = depositKey(site, kind);
      const prior = this.deposits[key] ?? 0;
      if (!(prior > 0) || !(fraction > 0)) return 0;
      // ⭐ A hand on shift cleaning a place: what it read as they took it
      // goes on their shift's tally (sanitation D17).
      const keeper = by && MixinApi.isEmployed(by) && by.isOnShift() ? by : null;
      const bandBefore = keeper ? this.soilBand(site) : null;
      const f = Math.min(1, fraction);
      const left = round(prior * (1 - f));
      const siteBefore = this.siteTotal(site);
      const next = { ...this.deposits };
      if (left < 0.005) {
        delete next[key];
        this.fixedDeposits = this.fixedDeposits.filter((k) => k !== key);
        // The deposit is gone, and its sample with it.
        this.stains = this.stains.filter(
          (s) => !(s.site === site && s.kind === kind),
        );
      } else {
        next[key] = left;
      }
      this.deposits = next;
      // ⭐ What the site's dirt carried goes with it, by the share taken (F4).
      if (this.carried[site]) {
        const siteAfter = this.siteTotal(site);
        const kept = siteBefore > 0 ? siteAfter / siteBefore : 0;
        const c = this.carriedLoadsAt(site).scaled(kept);
        const rest = { ...this.carried };
        // ⭐ A site that comes up clean carries nothing (sanitation W10): the
        // film a soap wash leaves kept a share of the organism riding it, so
        // hands scrubbed clean still put salmonella in the drink.
        if (siteAfter < 0.005 || c.isEmpty() || this.soilBand(site) === 'clean') delete rest[site];
        else rest[site] = c.record();
        this.carried = rest;
      }
      const removed = prior - (next[key] ?? 0);
      this.takeLeftBy(key, prior, removed, by);
      if (keeper && bandBefore !== null && removed > 0) this.noteKeeperCleaned(keeper, bandBefore);
      return removed;
    }

    /** The place's own surfaces only — a floor, a fixture — never a body or what it wears. */
    private noteKeeperCleaned(keeper: Stuff & Employed, band: SoilBand): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isAdornment(self) && !(MixinApi.isContainable(self) && self.isFixedInPlace())) return;
      const path = this.commonsPlace()?.getTemplatePath();
      if (path) keeper.noteShiftCleaning(path, band);
    }

    /**
     * ⭐ A removal took (some of) a remembered deposit (D17): gone, or at
     * least half of it taken by somebody, and its name goes with it — and
     * when the name was somebody else's, the cleaner tidied up after them.
     */
    private takeLeftBy(key: string, prior: number, removed: number, by: Stuff | null): void {
      const rec = this.leftBy[key];
      if (!rec) return;
      const gone = !((this.deposits[key] ?? 0) > 0);
      const cleaner = by ? (by.getIdentityPath() ?? '') : '';
      if (!gone && !(cleaner !== '' && removed >= prior / 2)) return;
      const rest = { ...this.leftBy };
      delete rest[key];
      this.leftBy = rest;
      if (by && cleaner !== '' && cleaner !== rec.by) this.noteTidiedBy(by, cleaner, rec);
    }

    /**
     * ⭐ `tidy` (D17): `cleaner` took dirt somebody else left. Everything one
     * cleaning takes (every kind, every site) is gathered and handed over as
     * one beat per leaver once the cleaning is done — the gathering ends at
     * the first await. Raised only where the place expects something
     * (decision 28): a norm resolves for it. `onShift` is whether the cleaner
     * is on shift in a seat that `keeps` this place (W7); `accident` the
     * dirt's own mark (any of it, for that leaver).
     */
    private noteTidiedBy(cleaner: Stuff, cleanerId: string, rec: LeftBy): void {
      const accident = rec.accident === true;
      if (this.pendingTidy !== null) {
        const had = this.pendingTidy.get(rec.by);
        this.pendingTidy.set(rec.by, { cleaner, cleanerId, accident: accident || (had?.accident ?? false) });
        return;
      }
      const pending = new Map([[rec.by, { cleaner, cleanerId, accident }]]);
      this.pendingTidy = pending;
      const act = ExecutionContextApi.getCurrentAct();
      void (async () => {
        // ⚠ Imported on use: the place sits above the dirt in the import graph.
        const { default: Location } = await import('../place/Location');
        this.pendingTidy = null;
        const place = this.commonsPlace();
        if (!(place instanceof Location)) return;
        const norm = await new Commons(place).upkeep();
        if (norm === null) return;
        const where = placePathOf(place);
        const here = [place.getTemplatePath(), place.premisesPath(), where];
        for (const [leaver, t] of pending) {
          const onShift =
            MixinApi.isEmployed(t.cleaner) && t.cleaner.keepsOnShift().some((p) => here.includes(p));
          this.raiseCommonsBeat(
            {
              beat: 'tidy',
              roles: { tidier: t.cleanerId, for: leaver },
              params: { accident: t.accident, onShift, norm, place: place.getPresentation() },
              witnesses: PerceptionApi.witnessesOf(t.cleaner, { exclude: [leaver] }),
              where,
            },
            act,
          );
        }
      })().catch((err: unknown) => {
        this.pendingTidy = null;
        console.error('commons: a tidy was not read', err);
      });
    }

    /** The place this thing is found in: a floor's room, else where it stands (a stall's toilet: the restroom). */
    private commonsPlace(): Stuff | null {
      const self = this as unknown as Stuff;
      if (MixinApi.isAdornment(self)) return self.getAdornedTo();
      return MixinApi.isContainable(self) ? self.getEnclosingPlace() : null;
    }

    /**
     * Whom each party saw as the beat was raised (finalize audit): a leaver
     * long gone is seen by nobody, so the finder's telling reads *someone*.
     */
    private perceivedAmong(ids: readonly string[]): Readonly<Record<string, readonly string[]>> {
      const out: Record<string, readonly string[]> = {};
      for (const viewer of ids) {
        const body = StuffApi.findByIdentityPath(viewer)[0];
        out[viewer] = Object.freeze(
          ids.filter((id) => {
            const other = id === viewer ? undefined : StuffApi.findByIdentityPath(id)[0];
            return body !== undefined && other !== undefined && PerceptionApi.perceives(body, other);
          }),
        );
      }
      return Object.freeze(out);
    }

    /** Hand the matcher one commons beat — non-durable (D18): a trope may only close on it. */
    private raiseCommonsBeat(
      b: {
        beat: 'soil' | 'tidy';
        roles: Record<string, string>;
        params: Record<string, BeatParam>;
        witnesses: readonly string[];
        where: string | null;
      },
      act = ExecutionContextApi.getCurrentAct(),
    ): void {
      NarrativeApi.occurred(
        Object.freeze({
          beat: b.beat,
          roles: Object.freeze({ ...b.roles }),
          params: Object.freeze({ ...b.params }),
          witnesses: Object.freeze([...b.witnesses]),
          perceived: this.perceivedAmong(Object.values(b.roles)),
          actId: act?.actId ?? '',
          causeId: act?.causeId ?? null,
          at: nowS(),
          where: b.where,
          durable: false,
        }),
      ).catch((err: unknown) => console.error(`narrative: a ${b.beat} was not read`, err));
    }

    public describeSoil(site?: string): string {
      const marked = dialOf(
        AppSettingKeys.cleanlinessBandMarkedAt,
        SOIL_DEFAULTS.MARKED_AT,
      );
      const floor = marked * SOIL_DEFAULTS.WORDLESS_BELOW;
      const words: string[] = [];
      for (const kind of this.soilKinds(site)) {
        if (this.kindLoad(kind, site) < floor) continue;
        const word = this.dirtKind(kind).adjective;
        if (!words.includes(word)) words.push(word);
        if (words.length === 3) break;
      }
      return joinWords(words);
    }

    public soilPhrase(site?: string): string {
      const band = this.soilBand(site);
      if (band === 'clean') return '';
      const kinds = this.describeSoil(site);
      if (!kinds) return band;
      if (band === 'marked') return `a little ${kinds}`;
      return `${band}, ${kinds}`;
    }

    public soilLookLine(_viewer: Stuff | null = null): string {
      const phrase = this.soilPhrase(WHOLE_SITE);
      return phrase ? `It is ${phrase}.` : '';
    }

    public stainsOf(kind?: string): StainRecord[] {
      return this.stains
        .filter((s) => kind === undefined || s.kind === kind)
        .map((s) => ({ ...s }));
    }

    public cleanTier(site: string = WHOLE_SITE): CleanTier {
      const band = this.soilBand(site);
      const filmed = this.soilKinds(site).some(
        (k) => this.soilLoad(k, site) > 0 && this.dirtKind(k).form === 'film',
      );
      if (band !== 'clean') {
        return band === 'marked' && !filmed ? 'presentable' : 'dirty';
      }
      const heat = this.heat;
      const wash = this.washes[site] ?? null;
      // ⭐ Raw — clean to look at, never washed or heated since it was made
      // or last touched — is only presentable: nobody has made it clean.
      if (heat === null && wash === null) return 'presentable';
      const boiled = heat !== null && heat.peakK >= 373 && heat.heldS >= 300;
      const self = this as unknown as Stuff;
      const germFree =
        !MixinApi.isContaminable(self) ||
        Contamination.isClean(self.getPathogenLoads());
      if (boiled && germFree) {
        return heat.peakK >= 433 && heat.heldS >= 60 ? 'sterile' : 'disinfected';
      }
      // A dry heat or a flame past 433 K for a minute sterilises too, with
      // no boil held first (the kit in the flame).
      if (heat !== null && heat.peakK >= 433 && heat.heldS >= 60 && germFree) {
        return 'sterile';
      }
      if (
        wash !== null &&
        wash.waterK >= 333 &&
        (wash.action === 'surfactant' ||
          wash.action === 'alkali-mild' ||
          wash.action === 'alkali-strong')
      ) {
        return 'sanitised';
      }
      return 'clean';
    }

    /**
     * ⭐ `brush`'s dirt half (decomposition D9): a soilable thing can give up
     * loose dirt, which is only known by brushing it — so it never refuses
     * ahead of the work, except that a floor is swept, not brushed.
     *
     * @nothing `null`: a brush may go over it.
     */
    public override brushRefusal(offer: BrushOffer): BrushRefusal | null {
      if (MixinApi.isFloor(this as unknown as Stuff)) return { ok: false, reason: 'sweep-it', facts: {} };
      return this.strongerRefusal(null, super.brushRefusal(offer));
    }

    /** `brush`'s dirt half: the loose dirt out, added to what the rest of the thing gave up. */
    public override brushDown(offer: BrushOffer, effort: number): BrushResult {
      const out = super.brushDown(offer, effort);
      if (MixinApi.isFloor(this as unknown as Stuff)) return out;
      return { ...out, dirt: { ...out.dirt, ...this.brushOff(effort) } };
    }

    public brushOff(effort: number, site: string = WHOLE_SITE): Record<string, number> {
      const removed: Record<string, number> = {};
      const fEffort = Math.min(1.6, 0.7 + 0.3 * Math.max(0, effort));
      for (const kind of this.soilKinds(site)) {
        if (this.isSoilSet(kind, site)) continue;
        const lifts = this.dirtKind(kind).brushLifts;
        if (!(lifts > 0)) continue;
        const got = this.removeSoil(kind, clamp01(lifts * fEffort), site);
        if (got > 0) removed[kind] = got;
      }
      return removed;
    }

    /**
     * The dirt document at `kind` (a path), synchronously — `look` cannot
     * wait. ⭐ Resident by construction (documents D7): the kernel's kinds
     * load with the host, restored deposits through their setters, and a
     * pack soiling with its own kind loads it in that act — so a miss throws.
     */
    protected dirtKind(kind: string): DirtKindDescriptor {
      return MaterialApi.dirtKinds().need(kind);
    }

    public holdAtHeat(tempK: number, holdS: number, opts: { wet: boolean }): void {
      this.recordHeat(tempK, holdS);
      // A thing boiled in water comes out of it wet (B56).
      if (opts.wet) this.wetBy(1);
      const self = this as unknown as Stuff;
      if (MixinApi.isContaminable(self)) {
        self.setPathogenLoads(
          Contamination.killOver(self.getPathogenLoads(), tempK, holdS, opts.wet ? 0.99 : 0.3),
        );
      }
    }

    public enterBath(atS: number): void {
      this.bath = { enteredAtS: atS, creditedToS: atS, heldS: 0 };
    }

    public leaveBath(): void {
      this.bath = null;
    }

    public getBathHold(): BathHold | null {
      return this.bath ? { ...this.bath } : null;
    }

    public holdAtHeatFor(tempK: number, bath: HeatBath): void {
      const now = nowS();
      const hold = this.bath;
      // ⚠ In a bath with no entry on record (restored into it): the clock
      // starts now — never credited with time nobody saw it spend there.
      if (hold === null) {
        this.enterBath(now);
        return;
      }
      if (!(now > hold.creditedToS)) return;
      // ⚠ Half a kelvin of slack, as the liquid's own boil clock: the
      // plateau clamps the contents AT the boiling point.
      const secs = bath.temperatureTrajectory(hold.creditedToS, now).secondsAtOrAbove(tempK - 0.5);
      const heldS = hold.heldS + Math.max(0, secs);
      this.bath = { ...hold, creditedToS: now, heldS };
      if (!(secs > 0)) return;
      // A thing boiled in water comes out of it wet (B56).
      this.wetBy(1);
      // ⭐ The stamp is the WHOLE hold since entry — `recordHeat` keeps the
      // longest at a heat, so it grows read by read and is never summed.
      this.recordHeat(tempK, heldS);
      // ⭐ The kill runs ONCE, over the increment only — a hold re-killed
      // from zero every read would count the same minute many times.
      const self = this as unknown as Stuff;
      if (MixinApi.isContaminable(self)) {
        self.setPathogenLoads(Contamination.killOver(self.getPathogenLoads(), tempK, secs, 0.99));
      }
    }

    public recordHeat(peakK: number, heldS: number): void {
      if (!(peakK > 0) || !(heldS > 0)) return;
      const prior = this.heat;
      // ⭐ The stamp keeps the hottest hold since the last deposit; a
      // longer hold at the same heat lengthens it.
      if (
        !prior ||
        peakK > prior.peakK + 1 ||
        (Math.abs(peakK - prior.peakK) <= 1 && heldS > prior.heldS)
      ) {
        this.heat = { peakK, heldS, atS: nowS() };
      }
    }

    public getHeatStamp(): HeatStamp | null {
      return this.heat ? { ...this.heat } : null;
    }

    public getWashStamp(site: string = WHOLE_SITE): WashStamp | null {
      const w = this.washes[site];
      return w ? { ...w } : null;
    }

    public recordWash(site: string, stamp: WashStamp): void {
      this.washes = { ...this.washes, [site]: { ...stamp } };
    }

    public reconcileAiring(): Promise<void> {
      return Promise.resolve();
    }

    public washRefusal(): string | null {
      return null;
    }

    public holdsSetStains(): boolean {
      return true;
    }

    public washedShare(_site: string): number {
      return 1;
    }

    public soilOdor(): SmellNote[] {
      const byAroma = new Map<string, number>();
      for (const [key, load] of Object.entries(this.deposits)) {
        const odor = this.dirtKind(splitKey(key)[1]).odor;
        if (!odor || !(load > 0)) continue;
        byAroma.set(odor.aroma, (byAroma.get(odor.aroma) ?? 0) + load * odor.ouPerLoad);
      }
      return [...byAroma.entries()].map(([aroma, ou]) => ({ aroma, ou }));
    }

    public liftedBy(kind: string, site: string = WHOLE_SITE): DirtLift {
      const row = this.dirtKind(kind);
      const set = this.isSoilSet(kind, site);
      return {
        set,
        waterAlone: !set && (row?.waterLifts ?? 0.3) >= 0.5,
        actions: (set ? row?.setAnswersTo : row?.answersTo) ?? [],
      };
    }

    /** ⭐ Water leaves what it touched at least `share` wet (B56). */
    private wetBy(share: number): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isWet(self)) return;
      const want = clamp01(share);
      const now = self.getWetness();
      if (want > now) self.wet(want - now);
    }

    public washSite(spec: WashSpec, site: string = WHOLE_SITE): WashOutcome {
      const removed: Record<string, number> = {};
      const setNow: string[] = [];
      const actions = spec.cleansers.map((c) => c.row.action);
      // ⭐ Soda in the same water softens it (`using` twice is two
      // cleansers); soap in hard water scums.
      const softened = spec.cleansers.some((c) => c.row.softens);
      const dgh = softened ? Math.min(spec.hardnessDgh, 2) : spec.hardnessDgh;
      const scums = spec.cleansers.some((c) => c.row.hardWaterPenalty);
      const fHard = scums ? 1 - 0.6 * clamp01((dgh - 6) / 12) : 1;
      // Heat: cold water does most of what warm does; hot water more.
      const fT = 0.8 + 0.4 * clamp01((spec.waterK - 283) / 60);
      // Effort: a scrub (3) does more than a dip (1); never a full clean
      // on time alone.
      const fEffort = Math.min(1.6, 0.7 + 0.3 * Math.max(0, spec.effort));
      // ⭐ (ceramics M6) A crazed coat or a bare porous body holds what it
      // was soiled with — and a fat (`absorbedBy`) soaks INTO a porous
      // face, so a wash lifts less of it. A sound glaze wipes clean.
      const host = this as unknown as Stuff;
      const resist = MixinApi.isFaced(host) ? Math.max(1, host.cleansAs()) : 1;
      for (const kind of this.soilKinds(site)) {
        const row = this.dirtKind(kind);
        const setsAt = row?.setsAboveK ?? null;
        // ⭐ Hot water SETS blood before it can lift it (D8).
        if (
          setsAt !== null &&
          spec.waterK >= setsAt &&
          this.holdsSetStains() &&
          !this.isSoilSet(kind, site)
        ) {
          this.setSoilSet(kind, site, true);
          setNow.push(kind);
        }
        const set = this.isSoilSet(kind, site);
        const answers = set ? (row?.setAnswersTo ?? []) : (row?.answersTo ?? []);
        const water = set ? 0.02 : (row?.waterLifts ?? 0.3);
        const helped = actions.some((a) => answers.includes(a));
        const base = helped ? Math.max(water, 0.9) : water;
        const soaked = row?.absorbedBy === true && resist > 1 ? 2 : 1;
        const fraction = clamp01(
          (base * fT * fEffort * (helped ? fHard : 1)) / (resist * soaked),
        );
        const got = this.removeSoil(kind, fraction, site, spec.by ?? null);
        if (got > 0) removed[kind] = got;
      }
      // ⭐ Washing REMOVES microbes from a surface (the shipped rule): a
      // knife, a board, a kit — anything that carries them. Heat is what
      // KILLS them (D14).
      const self = this as unknown as Stuff;
      if (site === WHOLE_SITE && MixinApi.isContaminable(self)) {
        self.clearContamination();
      }
      // ⭐ Washing a vessel also spends what its wall has SOAKED UP — the
      // crock's old cream, the cask's whiskey (matter-model-overlaps D11) —
      // by the wash's own strength (heat, effort, a cleanser), never more
      // than `faces.washClears` a wash. The wall's own give is untouched.
      if (
        site === WHOLE_SITE &&
        MixinApi.isFaced(self) &&
        self.faces().some((f) => self.absorbedAromas(f).length > 0)
      ) {
        self.washAbsorbed(clamp01(0.35 * fT * fEffort * (spec.cleansers.length > 0 ? 1.3 : 1)));
      }
      const first = spec.cleansers[0]?.row ?? null;
      this.recordWash(site, {
        atS: nowS(),
        cleanserKey: first?.key ?? null,
        action: first?.action ?? null,
        waterK: spec.waterK,
        hardnessDgh: dgh,
      });
      // ⭐ A wash is water: a mopped floor is wet (and slick) until it
      // dries, a washed rug wet through, a washed hand a hand's share of
      // the body (B56).
      this.wetBy(this.washedShare(site));
      return { removed, setNow, damage: [], band: this.soilBand(site) };
    }

    // ---------- internals ----------

    private siteTotal(site: string): number {
      let total = 0;
      for (const [key, load] of Object.entries(this.deposits)) {
        if (splitKey(key)[0] === site) total += load;
      }
      return total;
    }

    private kindLoad(kind: string, site?: string): number {
      if (site !== undefined) return this.soilLoad(kind, site);
      let worst = 0;
      for (const [key, load] of Object.entries(this.deposits)) {
        if (splitKey(key)[1] === kind) worst = Math.max(worst, load);
      }
      return worst;
    }

    private keepSample(site: string, kind: string, by: Stuff): void {
      if (!MixinApi.isVitals(by)) return;
      const type = by.bloodType();
      if (type === null) return;
      const donor = by.getIdentityPath() ?? by.getTemplatePath() ?? '';
      if (
        this.stains.some(
          (s) => s.site === site && s.kind === kind && s.donorIdentityPath === donor,
        )
      ) {
        return;
      }
      const species = MixinApi.isOrganism(by)
        ? (by.getSpecies()?.getTemplatePath() ?? '')
        : '';
      this.stains = [
        ...this.stains,
        {
          site,
          kind,
          set: false,
          type,
          system: by.bloodSystemOf(),
          speciesPath: species,
          donorIdentityPath: donor,
        },
      ];
    }
  }
  return SoilableMixin;
}

// ---------- module-private helpers ----------

/** A place's path for a beat's `where`. */
/**
 * ⭐ Who may name the doer at `args[i]` (finalize audit): nobody named, the
 * thing's own code, the caller naming itself, or the person acting.
 */
function namesItsDoer(i: number): SecurityPolicy {
  return SecurityPolicies.AnyOf(
    SecurityPolicies.Custom((_c, _t, _m, args) => (args ?? [])[i] == null, `NamesNobody(${i})`),
    SecurityPolicies.SelfOnly,
    SecurityPolicies.SelfSubject(i),
    SecurityPolicies.ActorSubject(i),
  );
}

function placePathOf(place: Stuff): string | null {
  return place.getIdentityPath() ?? place.getTemplatePath();
}

function depositKey(site: string, kind: string): string {
  return `${site}|${kind}`;
}

function splitKey(key: string): [string, string] {
  const at = key.lastIndexOf('|');
  return at < 0 ? [WHOLE_SITE, key] : [key.slice(0, at), key.slice(at + 1)];
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function round(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function nowS(): number {
  try {
    return WorldClockApi.getNow().rawValue();
  } catch {
    return 0;
  }
}

function dialOf(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    if (raw === '' || raw == null) return fallback;
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

function bandOf(load: number): SoilBand {
  if (load >= dialOf(AppSettingKeys.cleanlinessBandFilthyAt, SOIL_DEFAULTS.FILTHY_AT)) {
    return 'filthy';
  }
  if (load >= dialOf(AppSettingKeys.cleanlinessBandSoiledAt, SOIL_DEFAULTS.SOILED_AT)) {
    return 'soiled';
  }
  if (load >= dialOf(AppSettingKeys.cleanlinessBandMarkedAt, SOIL_DEFAULTS.MARKED_AT)) {
    return 'marked';
  }
  return 'clean';
}

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * ⭐ The look line, worded by the host's {@link Soilable.soilLookLine} —
 * the whole-thing sentence by default, per part on a body, the boards and
 * the strewing on a floor. Too dim to make out marks, nothing is said.
 */
function soilAugmenter(
  text: string,
  host: Stuff,
  viewer: Stuff,
  opts?: AugmentOpts,
): string {
  if (!MixinApi.isSoilable(host)) return text;
  // The marks are sight's. A nose reads dirt as a source (`soilOdor`), so
  // `smell shirt` reads *stale sweat* and never *greasy*.
  if (opts?.filter && !opts.filter.includes('vision')) return text;
  const line = host.soilLookLine(viewer);
  if (!line) return text;
  // ⚠ Found by the drive: this was gated on `canMakeOutMarks` — the light
  // to read FINE PRINT — so a bloodied apron in a dim cookhouse (≈4 lux at
  // noon) read clean. Dirt is seen wherever the thing is; the description
  // pipeline already masks what the viewer cannot see at all.
  return `${text}\n\n${line}`;
}
