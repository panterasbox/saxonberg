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
 * What a body was born with is derived from who it is and stored nowhere, the
 * blood-type precedent, so it survives everything. What it has learned
 * (exposure, aversion) is state and is on the spine. {@link Palate.heritage} is
 * the seam for parents, who do not exist yet.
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
import { Seeded } from '../Seeded';
import { COMPETENCE_BANDS, CompetenceBand, type CompetenceBandName } from '../advancement/CompetenceBand';
import { TASTE_HEDONICS } from '../material/Material';
import type Material from '../material/Material';
import type { BulkPayload } from '../bulk/Bulkable';
import { Freshness } from '../material/Freshness';
import { type HedonicCurve } from '../perception/Aroma';
import { WorldClockApi } from '../../api/worldclock';
import { Scent } from '../perception/Smell';
import { SENSATION_PATH_SHAPE } from '../perception/Sensation';
import { Savor, type FeltNote, type Flavor, type Liking, type PalateDetails, type TasteNote } from '../perception/Flavor';
import type { TasteModality } from '../../platform/idea/modalities/TasteModality';
import type { FieldMeta, MixinConstructor } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type { Stuff } from '../stuff/Stuff';
import { MaterialApi } from '../../api/material';
import { ConditionApi } from '../../api/condition';
import { AppApi } from '../../api/app';
import { AppSettingKeys } from '../config/AppSettings';
import { TemplatePaths } from '../paths';
import { Bite } from './Bite';

/** The widest a born sensitivity moves a taste, in steps of its own ladder. */
const BORN_TASTE_SPREAD = 0.5;
/** The widest a born liking moves a word. */
const BORN_LIKING_SPREAD = 0.3;
/** A step on the taste ladder, as a multiple. */
const TASTE_STEP = Math.sqrt(10);
/** Repeated exposure raises liking, up to this. */
const EXPOSURE_RATE = 0.03;
const EXPOSURE_CAP = 0.3;
/** How much starving raises liking. */
const HUNGER_WEIGHT = 0.6;
/** Everyone agrees about a rotten one: the cap on a repellent note past this. */
const REPELLENT_OU = 300;
const REPELLENT_CAP = -0.6;
/** What food poisoning leaves behind. */
const AVERSION_CAP = -0.6;
const MAX_EXPOSURES = 64;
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

/** A species' reach over its people's palates (`Species.palate`). */
export interface PalateProfile {
  /** Multiplies how far apart its people are born. */
  spread?: number;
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
   */
  takeMouthful(food: Stuff): Savor | null;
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
  /** Eating or tasting it taught this body something. */
  recordExposure(notes: readonly TasteNote[]): void;
  /** It made them ill: reads once symptoms arrive. */
  recordAversion(foodKey: string, symptomsAt: number): void;
  /** What this body has grown used to, per word. */
  getExposures(): Readonly<Record<string, { times: number; lastAt: number }>>;
  /** What it will not forgive, per food: when symptoms arrived. */
  getAversions(): Readonly<Record<string, number>>;
  /** Where a body's born offsets center. No parents exist yet. */
  heritage(): { offsets: Record<string, number> } | null;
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
    };

    public exposures: Record<string, { times: number; lastAt: number }> = {};
    public aversions: Record<string, number> = {};

    public heritage(): { offsets: Record<string, number> } | null {
      return null;
    }

    public palateSpread(): number {
      return this.speciesPalate()?.spread ?? 1;
    }

    public hungerRaises(): boolean {
      return HUNGER_WEIGHT * (1 - this.satiationShare()) ** 2 >= 0.2;
    }

    public getExposures(): Readonly<Record<string, { times: number; lastAt: number }>> {
      return this.exposures;
    }

    public getAversions(): Readonly<Record<string, number>> {
      return this.aversions;
    }

    public recordExposure(notes: readonly TasteNote[]): void {
      const now = WorldClockApi.getNow().rawValue();
      const next = { ...this.exposures };
      for (const note of notes) {
        const key = this.memoryKeyOf(note.type);
        next[key] = { times: (next[key]?.times ?? 0) + 1, lastAt: now };
      }
      const keys = Object.keys(next);
      if (keys.length > MAX_EXPOSURES) {
        keys
          .sort((a, b) => next[a]!.lastAt - next[b]!.lastAt)
          .slice(0, keys.length - MAX_EXPOSURES)
          .forEach((k) => delete next[k]);
      }
      this.exposures = next;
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
    }

    public takeMouthful(food: Stuff): Savor | null {
      // Degrades where no modality is loaded (a unit fixture).
      const modality = StuffApi.findByTemplatePath<TasteModality>(TASTE_MODALITY_PATH);
      if (!modality) return null;
      const flavor = modality.flavorOf(food);
      const pool = MixinApi.isBulkable(food) && food.hasInteriorBulk();
      const material = pool
        ? food.getBulkMaterial('interior')
        : MixinApi.isTangible(food) ? food.getMaterial() : null;
      const foodKey = material ? this.foodKeyOf(recordAt(food)?.recipeId, material) : undefined;
      // A dish somebody made has a mouth at it now, so no cook takes it for
      // stock (`Ingredient.isOpenTo`). A taste of the sauce is not that.
      const held = pool ? food.getBulkPayload('interior') : null;
      if (pool && held?.maker) food.setBulkPayload('interior', { ...held, startedOn: true });
      const savor = this.tongue(flavor, { foodKey });
      this.recordExposure(savor.detected());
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
      const tastes: TasteNote[] = [];
      for (const note of flavor.tastes) {
        const ou = note.ou * TASTE_STEP ** this.bornDraw(`taste:${note.type}`, BORN_TASTE_SPREAD);
        if (ou >= 1) tastes.push({ type: note.type, ou });
      }
      const felt: FeltNote[] = [];
      for (const note of flavor.sensations) {
        const row = PerceptionApi.sensations().resolve(note.type);
        if (!row) continue;
        const key = row.memoryKey();
        const born = note.ou * TASTE_STEP ** this.bornDraw(`taste:${key}`, BORN_TASTE_SPREAD);
        const ou = row.feltAfter(born, this.exposures[key]?.times ?? 0);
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
      const liking = this.liking(notes, opts);
      return new Savor(
        tastes,
        scent ?? Scent.EMPTY,
        liking,
        opts.food ? this.detailsOf(opts.food) : undefined,
        felt,
      );
    }

    public liking(notes: readonly TasteNote[], opts: { foodKey?: string } = {}): Liking {
      let weighted = 0;
      let weight = 0;
      let cap = 1;
      for (const note of notes) {
        const strength = Math.log10(Math.max(1, note.ou));
        const curve = this.curveFor(note.type);
        const key = this.memoryKeyOf(note.type);
        const w = strength + 0.1;
        const by = hedonic(curve, strength);
        const own =
          by +
          this.bornDraw(`liking:${key}`, BORN_LIKING_SPREAD) +
          Math.min(EXPOSURE_CAP, EXPOSURE_RATE * (this.exposures[key]?.times ?? 0));
        weighted += w * own;
        weight += w;
        if (curve.valence < 0 && note.ou >= REPELLENT_OU) cap = Math.min(cap, REPELLENT_CAP);
        // ⭐ Too much salt is not made up for by the rest of the dish, nor by a
        // hungry mouth, as too much lime is by sugar.
        if (curve.spoils && strength > curve.peak) cap = Math.min(cap, by);
      }
      let score = weight > 0 ? weighted / weight : 0;
      score += HUNGER_WEIGHT * (1 - this.satiationShare()) ** 2;
      const key = opts.foodKey;
      const aversionAt = key ? this.aversions[key] : undefined;
      if (aversionAt !== undefined && aversionAt <= WorldClockApi.getNow().rawValue()) {
        cap = Math.min(cap, AVERSION_CAP);
      }
      score = Math.max(-1, Math.min(cap, score));
      return { score, word: likingWord(score) };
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
        this.recordExposure(savor.detected());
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
      const savor = this.tongue(modality.flavorOf(food), { foodKey, food });

      // ── a bite off edible matter, or a lick of what would do something ──
      const edible = food.isEdible();
      const bite = new Bite(food.getMass().rawValue(), material, 'taste');
      self.ingest(material, Quantity.of(bite.litres, 'L'), 'solid', payload, bite.kg);
      if (edible) await food.takeBite(bite.kg);
      this.recordExposure(savor.detected());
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

    /** A signed draw from who this body is, scaled by its species' spread. */
    private bornDraw(salt: string, width: number): number {
      const self = this as unknown as Stuff;
      const seed = Seeded.ofString(self.getIdentityPath() ?? '');
      const draw = Seeded.unit(seed, Seeded.ofString(salt));
      const center = this.heritage()?.offsets[salt] ?? 0;
      return center + (draw * 2 - 1) * width * this.palateSpread();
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
