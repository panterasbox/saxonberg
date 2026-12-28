/**
 * PalateMixin — the mouth of a person: the tongue, what it likes, and tasting.
 *
 * Liking is one read for all three kinds of bad. Universally gross is the
 * built-in curve (strong bitter and rot repel everyone). Personally gross is
 * your own offset on it (a born sensitivity, what you have grown used to).
 * Badly made is the same curve past its peak (too salty reads badly to nearly
 * everyone, with no quality score on the food). The food stores nothing and the
 * machine never judges the dish: two people can honestly disagree about a soup.
 *
 * What a body was born with is derived from who it is and who its parents were,
 * and stored nowhere, the blood-type precedent, so it survives everything. It is
 * inherited as a height is ({@link Inheritance}): two parents who love a thing
 * have children who mostly do, though none the copy of either.
 *
 * ⭐ What it was raised on and what it has eaten since are two memories of the
 * same kind, and one read: how used it is to a taste, a smell, a sensation or a
 * dish. Both fade, the childhood much more slowly, so a grown person can come to
 * like anything and drifts back toward home when they stop. ⛔ A childhood is what
 * was eaten: nothing here knows or says where that was.
 *
 * All of it is state on the spine for a body that keeps a record. An authored
 * character has none, so what it learns is kept for it ({@link PalateRecord}).
 *
 * ⚠ `liking` stops at a read: nothing imposes on it yet. It is the signed input
 * the mind build will consume.
 */

import { MixinApi } from '../../api/mixin';
import { BulkableApi } from '../../api/bulk';
import { CraftingApi } from '../../api/crafting';
import { PerceptionApi } from '../../api/perception';
import { StuffApi } from '../../api/stuff';
import { Quantity } from '../quantity';
import { Inheritance } from '../species/Inheritance';
import { COMPETENCE_BANDS, CompetenceBand, type CompetenceBandName } from '../advancement/CompetenceBand';
import type Material from '../material/Material';
import type { BulkPayload } from '../bulk/Bulkable';
import { Freshness } from '../material/Freshness';
import { type HedonicCurve } from '../perception/Aroma';
import { WorldClockApi } from '../../api/worldclock';
import { Scent } from '../perception/Smell';
import { KernelSensations, SENSATION_PATH_SHAPE } from '../perception/Sensation';
import PalateRecord from './PalateRecord';
import { Savor, TASTE_HEDONICS, type FeltNote, type Flavor, type Liking, type PalateDetails, type TasteNote } from '../perception/Flavor';
import type { TasteModality } from '../../platform/idea/modalities/TasteModality';
import { Mixins, type FieldMeta, type MixinConstructor } from '../mixin';
import type { AnyConstructor } from '../../api/mixin';
import type { HydrateOutcome, HydrationSource } from '../persistence/PersistenceSlice';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../stuff/Stuff';
import { MaterialApi } from '../../api/material';
import { ConditionApi } from '../../api/condition';
import { PersistApi } from '../../api/persist';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePaths } from '../paths';
import { Bite } from './Bite';
import { BlendLabel, type FoodPart } from './BlendLabel';

/** How far a born sensitivity moves a taste, in steps of its own ladder: one standard deviation. */
const BORN_TASTE_DEVIATION = 0.29;
/** How far a born liking moves a word: one standard deviation. */
const BORN_LIKING_DEVIATION = 0.173;
/** The share of it parents account for, where the kind does not say. */
const BORN_HERITABILITY = 0.5;
/** A step on the taste ladder, as a multiple. */
const TASTE_STEP = Math.sqrt(10);
/** Repeated exposure raises liking, up to this. */
const EXPOSURE_RATE = 0.03;
const EXPOSURE_CAP = 0.3;
/** One thing is learned at most once in this long: a meal is one meal, however many bites. */
const EXPOSURE_EVERY_S = 3600;
/** How long until half of what was learned has faded, game seconds: 28 days. */
const EXPOSURE_HALF_LIFE_S = 28 * 86_400;
/** …and half of what a childhood left: a game year. */
const CHILDHOOD_HALF_LIFE_S = 360 * 86_400;
/** The meals a childhood has to give, shared out among the foods it was fed on. */
const CHILDHOOD_MEALS = 50;
/** A dish a person's own row says they love. */
const FAVORITE = 0.3;
/** Each helping past the second, one after another, takes this off the dish… */
const PALLING_RATE = 0.15;
const PALLING_FREE = 2;
const PALLING_CAP = 0.45;
/** …and the mouth forgets half of a run of them in this long, game seconds. */
const PALLING_HALF_LIFE_S = 8 * 3600;
/**
 * ⭐ How much there has to be to a mouthful before it gives all the pleasure it
 * can: the strengths of its notes, added up. A loaf and a broth have it; dry
 * hardtack has about half and plain rice a third. Under it a food is bland:
 * nothing wrong with it, and little to like.
 */
const FULL_FLAVOR = 4;
/** What anybody expects of a dish they have never had: a hopeful guess, before what is their own. */
const HUNCH = 0.4;
/** How much starving raises liking. */
const HUNGER_WEIGHT = 0.6;
/** Everyone agrees about a rotten one: the cap on a repellent note past this. */
const REPELLENT_OU = 300;
const REPELLENT_CAP = -0.6;
/** What food poisoning leaves behind. */
const AVERSION_CAP = -0.6;
const MAX_EXPOSURES = 64;
const MAX_CHILDHOOD = 48;
/** Under this many times its threshold a smell is a trace, and teaches nobody anything. */
const LESSON_OU = 3;
const MAX_AVERSIONS = 32;
const DEFAULT_AROMA_CURVE: HedonicCurve = { peak: 1.5, width: 2, valence: 1 };
/** How long a burnt tongue is sore where no settings are read, game seconds. */
const SORE_TONGUE_S = 1800;
/** A cold mouthful loads its ingredients, then what they name: two rounds, and one to spare. */
const SETTLE_ROUNDS = 3;

/** What came of a taste. A reason, or the facts; the controller words it. */
export type TasteOutcome =
  | { ok: false; reason: 'airway'; line: string }
  | { ok: false; reason: 'nothing-left' }
  | { ok: false; reason: 'closed' }
  | {
      ok: true;
      /** The size of it: a bite off the thing, a sip out of it, or a lick. */
      mouthful: 'bite' | 'sip' | 'lick';
      /** Its presentation, captured before a last bite takes it. */
      foodName: string;
      savor: Savor;
      /** The corrosive leg landed. */
      burned: boolean;
    };

/** Where the taste modality stands (it loads with the senses). */
const TASTE_MODALITY_PATH = '/platform/idea/modalities/taste';

/** How used a mouth is to one thing: a taste, a smell, a sensation or a dish. */
export interface Exposure {
  /** Times, as they stood at `at`; they fade from there. */
  n: number;
  /** When it last counted, game seconds. */
  at: number;
  /** A dish: helpings on end, as they stood at `at`. */
  run?: number;
  /** A dish: what they made of it last time, before habit, hunger or having had too much of it. */
  liked?: number;
}

/** What a mouthful taught, beyond its notes. */
export interface Lesson {
  /** The dish it was of ({@link Palate.dishOf}). */
  dish?: string;
  /** What they made of it, as {@link Exposure.liked}. */
  liked?: number;
  /** How much of a helping it was, 0 to 1: a sip or a taste is none. */
  helping?: number;
  /** When, game seconds; now, unless a drive is staging a month. */
  at?: number;
}

/** A species' reach over its people's palates (`Species.palate`). */
export interface PalateProfile {
  /** Multiplies how far apart its people are born. */
  spread?: number;
  /** The share of that their parents account for, 0 to 1: a half, unless it says. */
  heritability?: number;
  /** A word's curve for this kind of body. */
  curves?: Record<string, HedonicCurve>;
}

export interface Palate {
  /** What this mouth makes of a flavor. */
  tongue(flavor: Flavor, opts?: { foodKey?: string; food?: Stuff }): Savor;
  /**
   * ⭐ A mouthful of `food` (mind D14): how it reads before it is gone, and
   * what swallowing it teaches the palate. `eat` and `drink` both take one;
   * `null` where no taste modality is loaded. A mind reads the liking.
   * ⚠ `helping: false` for less than a helping (a sip), which nobody tires of;
   * `at` is a drive's, staging a month that did not happen.
   */
  takeMouthful(food: Stuff, opts?: { helping?: boolean; at?: number }): Savor | null;
  /**
   * Wait for whatever `food` names that nothing has read yet (an ingredient, a
   * smell, a sensation), so that the first mouthful after a restart is as good
   * as the second. Every act that tastes awaits it first.
   */
  settleMouthful(food: Stuff): Promise<void>;
  /**
   * Take `food` too fast: hot enough, it burns the tongue, which then tastes
   * nothing for a while. Answers whether it did.
   */
  scaldTongue(food: Stuff): boolean;
  /** Whether the tongue is still too sore to taste with. */
  isTongueSore(): boolean;
  /** How this person takes to these notes, right now. */
  liking(
    notes: readonly TasteNote[],
    opts?: { foodKey?: string },
  ): Liking;
  /** Put something to the tongue: a real mouthful, with whatever it holds. */
  taste(food: Stuff): Promise<TasteOutcome>;
  /**
   * Eating or tasting it taught this body something: each note, and the dish it
   * was. ⭐ One thing counts once a game hour, so ten bites are one lesson.
   */
  recordExposure(notes: readonly TasteNote[], lesson?: Lesson): void;
  /** The dish `food` is, as a palate remembers one; `''` for what is no food. */
  dishOf(food: Stuff): string;
  /** What is in `food`, by weight: the record of what went in, and the substance for the rest. */
  partsOf(food: Stuff): readonly FoodPart[];
  /**
   * ⭐ They ate it in good company: once more on top of the meal itself, so a
   * dish shared grows on them faster, and fades like any other.
   */
  rememberFondly(dish: string): void;
  /**
   * ⭐⭐ How much this person expects to like a dish before a mouthful: what they
   * made of it last time, else what it is like where that can be told (a loaf on
   * a counter), else a hunch of their own. ⛔ A ranking for the one choosing;
   * nobody is ever told it, and past `1` it is still a ranking.
   */
  expectedLiking(dish: string, flavor?: Flavor): number;
  /**
   * ⭐ What they ate as a child, once in a life: the foods by path (a material's
   * or a recipe's). A palate that has a childhood keeps the one it has.
   */
  seedChildhood(foods: readonly string[]): Promise<void>;
  /** It made them ill: reads once symptoms arrive. */
  recordAversion(foodKey: string, symptomsAt: number): void;
  /** What this body has grown used to, per note and per dish (`dish:…`). */
  getExposures(): Readonly<Record<string, Exposure>>;
  /** What it was raised on, the same way. */
  getChildhood(): Readonly<Record<string, Exposure>>;
  /** What it will not forgive, per food: when symptoms arrived. */
  getAversions(): Readonly<Record<string, number>>;
  /**
   * ⭐ How far to one side of its kind this body was born on the note `locus`
   * keys (`taste:sweet`, `liking:<a dish>`, `nose:<an aroma>`): its parents'
   * and its own luck, the same for life. `deviation` is what one body in three
   * is past, in an ordinary kind.
   */
  bornOffset(locus: string, deviation: number): number;
  /** How far apart this body's kind is born, as a multiple. */
  palateSpread(): number;
  /** Hunger is doing real work on what this person reads as good. */
  hungerRaises(): boolean;
}

export function PalateMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  return class PalateMixin extends Base implements Palate {
    static _mixinName = 'PalateMixin';

    static commandContributions: CommandContributions = {
      self: ['platform/cmd/perception/taste.yaml'],
    };

    static fieldMeta: FieldMeta = {
      exposures: { persistent: true, runtimeState: true },
      aversions: { persistent: true, runtimeState: true },
      childhood: { persistent: true, runtimeState: true },
      favorites: { persistent: true, authorable: true },
    };

    public exposures: Record<string, Exposure> = {};
    public aversions: Record<string, number> = {};
    public childhood: Record<string, Exposure> = {};
    /** Dishes a person's row says they love, by path (a material's or a recipe's). */
    public favorites: string[] = [];

    /** The record this palate is kept in, once it has been read or written. */
    private _palateRecord: PalateRecord | null = null;
    /** Its record has been read, so writing it loses nothing. */
    private _palateRead = false;
    /** When it was last written, game seconds. */
    private _palateWrittenAt = Number.NEGATIVE_INFINITY;
    private _palateWaiting = false;
    /** The writes, one behind another. */
    private _palateWriting: Promise<void> = Promise.resolve();

    /**
     * ⭐ Where a palate is kept for a body that keeps no record of its own (the
     * belief store's precedent, and its reason): an authored character is made
     * again at every restart, and would have learned nothing.
     */
    static hydrationSource: HydrationSource = { name: 'palates', required: false };

    static async hydrateFromSource(host: Stuff): Promise<HydrateOutcome> {
      const owner = palateOwner(host);
      if (owner === null) return { status: 'skipped', reason: 'its own record, or memory only' };
      if (!PersistApi.isConnected()) return { status: 'unreachable', reason: 'persistence not connected' };
      const [record] = await PalateRecord.find({ owner });
      const self = host as unknown as PalateMixin;
      self._palateRead = true;
      if (record) {
        self._palateRecord = record;
        self.exposures = record.exposures;
        self.aversions = record.aversions;
        // The row's own seeding ran before this: the childhood it had first is
        // the one it keeps.
        self.childhood = record.childhood;
      } else if (Object.keys(self.childhood).length > 0) {
        self.palateChanged();
      }
      return { status: 'hydrated' };
    }

    public setFavorites(value: unknown): void {
      if (!Array.isArray(value) || value.some((p) => typeof p !== 'string' || !p.startsWith('/'))) {
        throw new Error(`favorites: expected a list of food paths, got ${JSON.stringify(value)}`);
      }
      this.favorites = [...(value as string[])];
    }

    /** Whatever was learned since it was last kept. @hook chains `super.onDestruct()`. */
    public onDestruct(): void {
      if (this._palateWaiting) this.writePalate();
      super.onDestruct();
    }

    /** Something was learned: kept at once, and at most once a game hour after. */
    private palateChanged(): void {
      if (!this._palateRead || this._palateWaiting) return;
      const self = this as unknown as Stuff;
      const since = WorldClockApi.getNow().rawValue() - this._palateWrittenAt;
      if (since >= EXPOSURE_EVERY_S) {
        this.writePalate();
        return;
      }
      this._palateWaiting = true;
      WorldClockApi.after(Quantity.of(EXPOSURE_EVERY_S - Math.max(0, since), 's'), () => this.writePalate(), { host: self });
    }

    private writePalate(): void {
      this._palateWaiting = false;
      const owner = palateOwner(this as unknown as Stuff);
      if (owner === null || !this._palateRead || !PersistApi.isConnected()) return;
      this._palateWrittenAt = WorldClockApi.getNow().rawValue();
      const record = (this._palateRecord ??= new PalateRecord());
      record.owner = owner;
      record.exposures = this.exposures;
      record.aversions = this.aversions;
      record.childhood = this.childhood;
      this._palateWriting = this._palateWriting
        .then(() => record.save())
        .then(() => undefined, (err: unknown) => console.warn(`Palate: what '${owner}' has learned was not kept:`, err));
    }

    public palateSpread(): number {
      return this.speciesPalate()?.spread ?? 1;
    }

    public hungerRaises(): boolean {
      return HUNGER_WEIGHT * (1 - this.satiationShare()) ** 2 >= 0.2;
    }

    public getExposures(): Readonly<Record<string, Exposure>> {
      return this.exposures;
    }

    public getChildhood(): Readonly<Record<string, Exposure>> {
      return this.childhood;
    }

    public getAversions(): Readonly<Record<string, number>> {
      return this.aversions;
    }

    public recordExposure(notes: readonly TasteNote[], lesson: Lesson = {}): void {
      const at = lesson.at ?? WorldClockApi.getNow().rawValue();
      const next = { ...this.exposures };
      // Read forward to the later of the two, so a lesson may arrive late.
      const count = (key: string): void => {
        const had = next[key];
        if (had && Math.abs(at - had.at) < EXPOSURE_EVERY_S) return;
        const when = Math.max(at, had?.at ?? at);
        const n = faded(had, when, EXPOSURE_HALF_LIFE_S) + faded({ n: 1, at }, when, EXPOSURE_HALF_LIFE_S);
        next[key] = { ...had, n, at: when };
      };
      for (const note of notes) count(this.memoryKeyOf(note.type));
      if (lesson.dish) {
        const key = dishKey(lesson.dish);
        const when = Math.max(at, next[key]?.at ?? at);
        const run = fadedRun(next[key], when) + fadedRun({ n: 0, at, run: lesson.helping ?? 0 }, when);
        count(key);
        next[key] = { ...next[key]!, run, ...(lesson.liked === undefined ? {} : { liked: lesson.liked }) };
      }
      this.exposures = capped(next, MAX_EXPOSURES);
      this.palateChanged();
    }

    public rememberFondly(dish: string): void {
      const now = WorldClockApi.getNow().rawValue();
      const key = dishKey(dish);
      const had = this.exposures[key];
      this.exposures = capped(
        { ...this.exposures, [key]: { ...had, n: faded(had, now, EXPOSURE_HALF_LIFE_S) + 1, at: now, run: fadedRun(had, now) } },
        MAX_EXPOSURES,
      );
      this.palateChanged();
    }

    public async seedChildhood(foods: readonly string[]): Promise<void> {
      if (foods.length === 0 || Object.keys(this.childhood).length > 0) return;
      // Stood up here if it must be: at a boot people are made before anybody has
      // tasted anything.
      const modality = await StuffApi.singleton<TasteModality>(TASTE_MODALITY_PATH).catch((err: unknown) => {
        console.warn('Palate: no sense of taste to raise anybody with:', err instanceof Error ? err.message : err);
        return null;
      });
      if (!modality) return;
      const at = WorldClockApi.getNow().rawValue();
      const meals = CHILDHOOD_MEALS / foods.length;
      const dishes: Record<string, Exposure> = {};
      const notes: Record<string, Exposure> = {};
      for (const path of foods) {
        const food = await modality.flavorOfFood(path).catch((err: unknown) => {
          // Skipped, and said: a food whose pack this realm does not run.
          console.warn(`Palate: nobody here was raised on '${path}':`, err instanceof Error ? err.message : err);
          return null;
        });
        if (food === null) continue;
        dishes[dishKey(food.dish)] = { n: meals, at };
        for (const note of this.lessonsOf(food.flavor)) {
          const key = this.memoryKeyOf(note.type);
          notes[key] = { n: (notes[key]?.n ?? 0) + meals, at };
        }
      }
      // The dishes first, then whatever was in the most of them.
      const learned = [
        ...Object.entries(dishes),
        ...Object.entries(notes).sort((a, b) => b[1].n - a[1].n),
      ];
      this.childhood = Object.fromEntries(learned.slice(0, MAX_CHILDHOOD));
      this.palateChanged();
    }

    public recordAversion(foodKey: string, symptomsAt: number): void {
      const next = { ...this.aversions, [foodKey]: symptomsAt };
      const keys = Object.keys(next);
      if (keys.length > MAX_AVERSIONS) {
        keys
          .sort((a, b) => next[a]! - next[b]!)
          .slice(0, keys.length - MAX_AVERSIONS)
          .forEach((k) => delete next[k]);
      }
      this.aversions = next;
      this.palateChanged();
    }

    public dishOf(food: Stuff): string {
      const material = matterOf(food);
      return material ? this.foodKeyOf(recordAt(food)?.recipeId, material) : '';
    }

    public partsOf(food: Stuff): readonly FoodPart[] {
      return new BlendLabel(recordAt(food), matterOf(food)).parts();
    }

    public takeMouthful(food: Stuff, opts: { helping?: boolean; at?: number } = {}): Savor | null {
      // Degrades where no modality is loaded (a unit fixture).
      const modality = StuffApi.findByTemplatePath<TasteModality>(TASTE_MODALITY_PATH);
      if (!modality) return null;
      const flavor = modality.flavorOf(food);
      const foodKey = this.dishOf(food) || undefined;
      const pool = MixinApi.isBulkable(food) && food.hasInteriorBulk();
      // A dish somebody made has a mouth at it now, so no cook takes it for
      // stock (`Ingredient.isOpenTo`). A taste of the sauce is not that.
      const held = pool ? food.getBulkPayload('interior') : null;
      if (pool && held?.maker) food.setBulkPayload('interior', { ...held, startedOn: true });
      const savor = this.tongue(flavor, { foodKey });
      this.learnFrom(savor, flavor, foodKey, opts.helping !== false, opts.at);
      return savor;
    }

    public async settleMouthful(food: Stuff): Promise<void> {
      const modality = StuffApi.findByTemplatePath<TasteModality>(TASTE_MODALITY_PATH);
      if (!modality) return;
      for (let round = 0; round < SETTLE_ROUNDS; round++) {
        for (const note of modality.flavorOf(food).aromas.notes) PerceptionApi.aromas().resolve(note.aroma);
        const settling = PerceptionApi.aromas().settling();
        if (!settling) return;
        await settling;
      }
    }

    public scaldTongue(food: Stuff): boolean {
      const self = this as unknown as Stuff;
      const modality = StuffApi.findByTemplatePath<TasteModality>(TASTE_MODALITY_PATH);
      if (!modality?.scalds(food) || !MixinApi.isVitals(self)) return false;
      const templatePath = TemplatePaths.metabolismBurntTongue;
      // The row says how fast it fades; the stage is what takes that long.
      const perSec = ConditionApi.conditions().need(templatePath).getProgression()?.decayPerSec ?? 0;
      const sore = self.getConditions().find((c) => c.kind === 'affliction' && c.templatePath === templatePath);
      if (sore) self.relieve(sore);
      // Stamped now, or the half hour would start at the next look at the body.
      const tickedAt = WorldClockApi.getNow().rawValue();
      return self.afflict({ kind: 'affliction', templatePath, stage: soreTongueS() * perSec, elapsed: 0, tickedAt });
    }

    public isTongueSore(): boolean {
      const self = this as unknown as Stuff;
      return MixinApi.isVitals(self) &&
        self.getConditions().some(
          (c) => c.kind === 'affliction' && c.templatePath === TemplatePaths.metabolismBurntTongue,
        );
    }

    public tongue(flavor: Flavor, opts: { foodKey?: string; food?: Stuff } = {}): Savor {
      const self = this as unknown as Stuff;
      // ⭐ A sore tongue reads nothing, the bad with the good: no relish, no
      // lesson, and no warning either.
      if (this.isTongueSore()) {
        return new Savor([], Scent.EMPTY, { score: 0, word: 'indifferent' }, undefined, [], true);
      }
      const { tastes, felt, scent, notes } = this.inTheMouth(flavor);
      const liking = this.liking(notes, opts);
      return new Savor(
        tastes,
        scent ?? Scent.EMPTY,
        liking,
        opts.food ? this.detailsOf(opts.food) : undefined,
        felt,
      );
    }

    /** What this mouth and nose find in a flavor, and every note that liking reads. */
    private inTheMouth(flavor: Flavor): { tastes: TasteNote[]; felt: FeltNote[]; scent: Scent | null; notes: TasteNote[] } {
      const self = this as unknown as Stuff;
      const now = WorldClockApi.getNow().rawValue();
      const tastes: TasteNote[] = [];
      for (const note of flavor.tastes) {
        const ou = note.ou * TASTE_STEP ** this.bornOffset(`taste:${note.type}`, BORN_TASTE_DEVIATION);
        if (ou >= 1) tastes.push({ type: note.type, ou });
      }
      const felt: FeltNote[] = [];
      for (const note of flavor.sensations) {
        const row = PerceptionApi.sensations().resolve(note.type);
        if (!row) continue;
        const key = row.memoryKey();
        const born = note.ou * TASTE_STEP ** this.bornOffset(`taste:${key}`, BORN_TASTE_DEVIATION);
        const helpings = faded(this.exposures[key], now, EXPOSURE_HALF_LIFE_S) +
          faded(this.childhood[key], now, CHILDHOOD_HALF_LIFE_S);
        const ou = row.feltAfter(born, helpings);
        if (ou >= 1) felt.push({ type: note.type, ou, phrase: row.phraseAt(ou) });
      }
      const scent = MixinApi.isOlfactory(self)
        ? self.nose(flavor.aromas, { close: true })
        : null;
      // ⭐ Liking reads the mouthful's own strength. A nose that has stopped
      // noticing rot still has rot in its mouth, and everyone agrees about that.
      const notes: TasteNote[] = [
        ...tastes,
        ...felt,
        ...(scent && !scent.isEmpty()
          ? flavor.aromas.notes.map((n) => ({ type: n.aroma, ou: n.ou }))
          : []),
      ];
      return { tastes, felt, scent, notes };
    }

    public liking(notes: readonly TasteNote[], opts: { foodKey?: string } = {}): Liking {
      const plain = this.takeOf(notes);
      const dish = this.dishTerms(opts.foodKey);
      const score = plain.score + dish.fondness + this.bornFondness(opts.foodKey, plain.body) + HUNGER_WEIGHT * (1 - this.satiationShare()) ** 2;
      const settled = Math.max(-1, Math.min(plain.cap, dish.cap, Math.min(1, score) - dish.palling));
      return { score: settled, word: likingWord(settled) };
    }

    public expectedLiking(dish: string, flavor?: Flavor): number {
      const terms = this.dishTerms(dish);
      const remembered = this.exposures[dishKey(dish)]?.liked;
      let expected = remembered;
      let body = 1;
      if (expected === undefined && flavor) {
        const taken = this.takeOf(this.inTheMouth(flavor).notes);
        expected = Math.min(taken.cap, taken.score);
        body = taken.body;
      }
      expected ??= HUNCH;
      return Math.min(terms.cap, Math.min(1, expected + terms.fondness + this.bornFondness(dish, body)) - terms.palling);
    }

    /**
     * ⭐ They like this dish, or they don't, and there is no saying why: a taste is
     * made of several notes and what a mouth was born to make of each averages out,
     * so that by the notes alone any two strangers like the same drinks. By how much
     * there is to it: nobody has feelings about water.
     */
    private bornFondness(dish: string | undefined, body: number): number {
      return dish ? body * this.bornOffset(`liking:${dishKey(dish)}`, BORN_LIKING_DEVIATION) : 0;
    }

    /**
     * What this person makes of the notes themselves: before which dish it is, and
     * before hunger. `cap` is what nothing else in the food makes up for;
     * `body` is how much there is to it, 0 to 1.
     */
    private takeOf(notes: readonly TasteNote[]): { score: number; cap: number; body: number } {
      const now = WorldClockApi.getNow().rawValue();
      let weighted = 0;
      let weight = 0;
      let flavor = 0;
      let cap = 1;
      for (const note of notes) {
        const strength = Math.log10(Math.max(1, note.ou));
        const curve = this.curveFor(note.type);
        const key = this.memoryKeyOf(note.type);
        const w = strength + 0.1;
        const by = hedonic(curve, strength);
        const own = by + this.bornOffset(`liking:${key}`, BORN_LIKING_DEVIATION) + this.habit(key, now);
        weighted += w * own;
        weight += w;
        // Hot or cold is how it came to the table, not something in it.
        if (note.type !== KernelSensations.SCALDING && note.type !== KernelSensations.STONE_COLD) flavor += strength;
        if (curve.valence < 0 && note.ou >= REPELLENT_OU) cap = Math.min(cap, REPELLENT_CAP);
        // ⭐ Too much salt is not made up for by the rest of the dish, nor by a
        // hungry mouth, as too much lime is by sugar.
        if (curve.spoils && strength > curve.peak) cap = Math.min(cap, by);
      }
      const score = weight > 0 ? weighted / weight : 0;
      const body = Math.min(1, flavor / FULL_FLAVOR);
      // ⭐ Blandness: a little of something nice is a little nice. It is a want,
      // not a fault, so it takes nothing off a food that is bad.
      return { score: score > 0 ? score * body : score, cap, body };
    }

    /** What a mouth is used to it likes better: what it has eaten since, and what it was raised on. */
    private habit(key: string, now: number): number {
      return (
        Math.min(EXPOSURE_CAP, EXPOSURE_RATE * faded(this.exposures[key], now, EXPOSURE_HALF_LIFE_S)) +
        Math.min(EXPOSURE_CAP, EXPOSURE_RATE * faded(this.childhood[key], now, CHILDHOOD_HALF_LIFE_S))
      );
    }

    /**
     * What it is worth to be this dish: habit and a row's favorite, and `palling`,
     * having just had too much of it. ⭐ Palling comes off what they make of it at
     * the MOST: nothing is better than delicious, so whoever was born adoring a dish
     * tires of the sixth helping like anybody else.
     */
    private dishTerms(dish: string | undefined): { fondness: number; palling: number; cap: number } {
      if (!dish) return { fondness: 0, palling: 0, cap: 1 };
      const now = WorldClockApi.getNow().rawValue();
      const key = dishKey(dish);
      const helpings = fadedRun(this.exposures[key], now) + 1;
      const palling = Math.min(PALLING_CAP, PALLING_RATE * Math.max(0, helpings - PALLING_FREE));
      const favorite = this.favorites.some((path) => dishAt(path) === dish) ? FAVORITE : 0;
      const aversionAt = this.aversions[dish];
      return {
        fondness: this.habit(key, now) + favorite,
        palling,
        cap: aversionAt !== undefined && aversionAt <= now ? AVERSION_CAP : 1,
      };
    }

    /**
     * What a mouthful teaches: its notes, and the dish. A sore tongue learns
     * nothing, and nobody grows fond of water: there is nothing in it to be fond of.
     */
    private learnFrom(savor: Savor, flavor: Flavor, dish: string | undefined, helping: boolean, at?: number): void {
      if (savor.sore) return;
      const { score, cap, body } = this.takeOf(this.inTheMouth(flavor).notes);
      if (body === 0) return;
      this.recordExposure(
        [
          ...savor.detected(),
          ...savor.scent.notes.filter((n) => n.ou >= LESSON_OU).map((n) => ({ type: n.leaf, ou: n.ou })),
        ],
        { at, ...(dish ? { dish, liked: Math.min(cap, score), helping: helping ? body : 0 } : {}) },
      );
    }

    /** What a flavor nobody has in their mouth would teach. */
    private lessonsOf(flavor: Flavor): TasteNote[] {
      return [
        ...flavor.tastes.filter((n) => n.ou >= 1),
        ...flavor.sensations.filter((n) => n.ou >= 1),
        ...flavor.aromas.notes.filter((n) => n.ou >= LESSON_OU).map((n) => ({ type: n.aroma, ou: n.ou })),
      ];
    }

    public async taste(food: Stuff): Promise<TasteOutcome> {
      const self = this as unknown as Stuff;
      if (!MixinApi.isMetabolic(self)) return { ok: false, reason: 'nothing-left' };
      const gate = self.canIngest();
      if (!gate.ok) return { ok: false, reason: 'airway', line: gate.line };
      // Nothing gets out of a sealed bottle, a tongue's way or a nose's.
      if (MixinApi.isSealable(food) && !food.isOpen()) return { ok: false, reason: 'closed' };
      const modality = PerceptionApi.modalityByName('taste') as TasteModality;
      const foodName = food.getPresentation();
      await this.settleMouthful(food);

      // ── a sip: whatever a vessel holds ──
      if (MixinApi.isBulkable(food) && food.hasInteriorBulk() && !food.isBulkEmpty('interior')) {
        const slot = BulkableApi.slotFor(food, undefined);
        if (!slot || slot.isEmpty()) return { ok: false, reason: 'nothing-left' };
        const material = slot.getMaterial();
        if (!material) return { ok: false, reason: 'nothing-left' };
        const payload = new Freshness(slot).ingestPayload();
        const foodKey = this.foodKeyOf(payload?.recipeId, material);
        const flavor = modality.flavorOf(food);
        const savor = this.tongue(flavor, { foodKey, food });
        const result = BulkableApi.transfer(slot, null, {
          kind: 'measure',
          litres: new Bite(slot.getMassKg(), material, 'taste').litres,
          mode: 'lenient',
        });
        if (result.applied <= 0) return { ok: false, reason: 'nothing-left' };
        const kg = (result.applied * material.getDensity().rawValue()) / 1000;
        BulkableApi.ingest(self, material, result.applied, payload, kg);
        this.learnFrom(savor, flavor, foodKey, false);
        return {
          ok: true,
          mouthful: 'sip',
          foodName,
          savor,
          burned: self.corrosivesIn(material, payload).length > 0,
        };
      }

      if (!MixinApi.isTangible(food)) return { ok: false, reason: 'nothing-left' };
      const material = food.getMaterial();
      if (!material) return { ok: false, reason: 'nothing-left' };
      const payload = MixinApi.isFresh(food) ? food.ingestPayload() : null;
      const foodKey = this.foodKeyOf(payload?.recipeId, material);
      const flavor = modality.flavorOf(food);
      const savor = this.tongue(flavor, { foodKey, food });

      // ── a bite off edible matter, or a lick of what would do something ──
      const edible = food.isEdible();
      const bite = new Bite(food.getMass().rawValue(), material, 'taste');
      self.ingest(material, Quantity.of(bite.litres, 'L'), 'solid', payload, bite.kg);
      if (edible) await food.takeBite(bite.kg);
      this.learnFrom(savor, flavor, foodKey, false);
      return {
        ok: true,
        mouthful: edible ? 'bite' : 'lick',
        foodName,
        savor,
        burned: self.corrosivesIn(material, payload).length > 0,
      };
    }

    private foodKeyOf(recipeId: string | undefined, material: Material): string {
      return recipeId ?? material.getTemplatePath() ?? '';
    }

    /** What a trained palate can tell about the making. */
    private detailsOf(food: Stuff): PalateDetails {
      const payload = recordAt(food);
      // A thing nobody made to a recipe has no making to tell of; a batch in
      // a vessel may still be graded (a still's cut, below).
      const pool = MixinApi.isBulkable(food) && food.hasInteriorBulk();
      if (!payload || (!pool && !payload.recipeId)) {
        return { parts: [], gradeBand: null, maturedDays: 0 };
      }
      const discipline = CraftingApi.blendDiscipline(payload);
      const band = this.bandIn(discipline);
      const parts = CompetenceBand.atOrAbove(band, 'competent')
        ? [
            ...new Set(
              (payload?.makeup ?? [])
                .map((p) => MaterialApi.materials().peek(p.materialPath)?.getName())
                .filter((n): n is string => !!n),
            ),
          ]
        : [];
      const proficient = CompetenceBand.atOrAbove(band, 'proficient');
      return {
        parts,
        // The batch's grade (its payload's, D2) — not the bowl's making.
        // ⭐ A batch made by no recipe (a still's cut, a cask's maturing)
        // names no discipline to be proficient in, so the palate reads the
        // grade the eye already reads off it (the batch verdict on `look`):
        // a mouth never knows less than a glance (found by the drive — a
        // distiller's whiskey could never be tasted for its making).
        gradeBand: proficient || discipline === '' ? (payload?.grade ?? null) : null,
        maturedDays: proficient ? (payload?.maturedDays ?? 0) : 0,
      };
    }

    private bandIn(discipline: string): CompetenceBandName {
      const self = this as unknown as Stuff;
      if (!discipline || !MixinApi.isAdvancing(self)) return COMPETENCE_BANDS[0]!;
      return (
        self.competenceDigestCached()?.find((d) => d.discipline === discipline)?.band ??
        COMPETENCE_BANDS[0]!
      );
    }

    private speciesPalate(): PalateProfile | null {
      const self = this as unknown as Stuff;
      const species = MixinApi.isOrganism(self) ? self.getSpecies() : null;
      return MixinApi.hasSenses(species) ? species.senseProfile('taste') : null;
    }

    /** What a note is remembered by: a taste's word, an aroma's path, `sensation:heat`. */
    private memoryKeyOf(type: string): string {
      return SENSATION_PATH_SHAPE.test(type)
        ? (PerceptionApi.sensations().resolve(type)?.memoryKey() ?? type)
        : type;
    }

    /** The species' curve for a taste, an aroma or a sensation (a path), else the note's own. */
    private curveFor(key: string): HedonicCurve {
      const species = this.speciesPalate()?.curves?.[key];
      if (species) return species;
      if (SENSATION_PATH_SHAPE.test(key)) {
        return PerceptionApi.sensations().resolve(key)?.getLiking() ?? DEFAULT_AROMA_CURVE;
      }
      return (
        TASTE_HEDONICS[key] ?? PerceptionApi.aromas().resolve(key)?.getLiking() ?? DEFAULT_AROMA_CURVE
      );
    }

    public bornOffset(locus: string, deviation: number): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isOrganism(self)) return 0;
      const known = self.bodyHeritage()?.offsets(locus) ?? null;
      return new Inheritance<string>(
        locus,
        { deviation: deviation * this.palateSpread(), heritability: this.speciesPalate()?.heritability ?? BORN_HERITABILITY },
        self.bornKey(),
        known && { parents: [{ [locus]: known[0] }, { [locus]: known[1] }] },
      ).value();
    }

    /** How full, 0 to 1; a body with no such reserve reads as full. */
    private satiationShare(): number {
      const self = this as unknown as Stuff;
      if (!MixinApi.isReserved(self)) return 1;
      const reserve = self.getReserve('satiation');
      if (!reserve) return 1;
      const max = reserve.capacity.rawValue();
      return max > 0 ? Math.max(0, Math.min(1, reserve.current.rawValue() / max)) : 1;
    }
  };
}

/** What a dish is remembered under, apart from what it tastes of. */
function dishKey(dish: string): string {
  return `dish:${dish}`;
}

/** The dish a food's path names: a recipe by its word, as the food itself says it, a material by its path. */
function dishAt(path: string): string {
  return /\/recipes\//.test(path) ? path.slice(path.lastIndexOf('/') + 1) : path;
}

/** The substance of `food`: what a vessel holds, or what a solid is. */
function matterOf(food: Stuff): Material | null {
  if (MixinApi.isBulkable(food) && food.hasInteriorBulk()) return food.getBulkMaterial('interior');
  return MixinApi.isTangible(food) ? food.getMaterial() : null;
}

/** How much of an exposure is left. */
function faded(had: Exposure | undefined, now: number, halfLifeS: number): number {
  return had ? had.n * 0.5 ** (Math.max(0, now - had.at) / halfLifeS) : 0;
}

/** How many helpings on end it still feels like. */
function fadedRun(had: Exposure | undefined, now: number): number {
  return (had?.run ?? 0) * 0.5 ** (Math.max(0, now - (had?.at ?? now)) / PALLING_HALF_LIFE_S);
}

/** The `max` most recent, by when they last counted. */
function capped(all: Record<string, Exposure>, max: number): Record<string, Exposure> {
  const entries = Object.entries(all);
  if (entries.length <= max) return all;
  return Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, max));
}

/**
 * Whose record a palate is kept in: a singleton with a durable identity and no
 * record of its own. `null` for everybody else: a player and a kept animal ride
 * their own record, and an `Extra` is one of many from one row.
 */
function palateOwner(host: Stuff): string | null {
  if (MixinApi.isPersistable(host)) return null;
  if (!MixinApi.hasMixin((host as unknown as { constructor: AnyConstructor }).constructor, Mixins.Singleton)) return null;
  return host.getIdentityPath() || null;
}

/** How long a burnt tongue stays sore, game seconds. */
function soreTongueS(): number {
  try {
    const n = Number.parseFloat(AppApi.setting(AppSettingKeys.eatingSoreTongueS));
    return n > 0 ? n : SORE_TONGUE_S;
  } catch {
    // @quiet no settings store (a unit fixture): the seeded literal stands
    return SORE_TONGUE_S;
  }
}

/**
 * The record of what `food` is: a pool's, or the one a solid answers for
 * itself (`Fresh.ingestPayload`); `null` for neither.
 */
function recordAt(food: Stuff): BulkPayload | null {
  if (MixinApi.isBulkable(food) && food.hasInteriorBulk()) {
    return food.isBulkEmpty('interior') ? null : food.getBulkPayload('interior');
  }
  return MixinApi.isFresh(food) ? food.ingestPayload() : null;
}

/**
 * ⭐ A pleasant smell is a hump: liking rises to a peak and falls past it, which
 * is what too salty IS. A repellent one has no peak: it only gets worse.
 */
function hedonic(curve: HedonicCurve, strength: number): number {
  if (curve.valence < 0) {
    return Math.max(-1, -strength / curve.width);
  }
  const off = (strength - curve.peak) / curve.width;
  return Math.max(-1, Math.min(1, curve.valence * (1 - off * off)));
}

function likingWord(score: number): Liking['word'] {
  if (score <= -0.6) return 'revolting';
  if (score < -0.2) return 'unpleasant';
  if (score <= 0.2) return 'indifferent';
  if (score < 0.6) return 'good';
  return 'delicious';
}
