/**
 * Batch — ⭐⭐⭐ **the record of one making** (food-and-drink D4): what went in,
 * how spoiled it was, what the heat did to it, who made it and how well. The
 * one writer of that record, on every route: the one-shot craft and the
 * by-hand mint, a pool and a piece.
 *
 * It is used in the order a thing is made. Tell it what goes in ({@link
 * Batch.pour}, {@link Batch.put}, {@link Batch.bank}); say what it comes to
 * ({@link Batch.asPool}, {@link Batch.asPiece}); write it down ({@link
 * Batch.intoPool}, {@link Batch.intoPiece}). ⚠ What goes in is READ as it goes
 * in, so a bottle may be drained and an onion gone by the time it is written.
 *
 * It does not choose, match, spend or mint anything: that is the craft's
 * (`CraftingLogic`).
 */

import type { BulkPayload, BulkSlot } from '../bulk/Bulkable';
import type { CarriedLoad, CarriedLoads, CarriedRecord } from '../cleanliness/CarriedLoads';
import type { AromaTag } from '../metabolism/DissolvedAromatics';
import type { ToxinTag } from '../metabolism/Metabolic';
import type Material from '../material/Material';
import type { CompositionEntry } from '../material/Mixture';
import type { Stuff } from '../stuff/Stuff';
import type { BuildContribution } from './ManualBuild';
import type { Recipe, WorkedStage } from './Recipe';
import { Concentration, type Concentrate } from '../bulk/Concentration';
import { Contamination, type PathogenLoads } from '../material/Contaminable';
import { Freshness, type ImpartedMatter } from '../material/Freshness';
import { BLACKENING, ThermalDose } from '../thermal/ThermalDose';
import { Piecewise } from '../Trajectory';
import { Grade } from './Grade';
import { BulkableApi } from '../../api/bulk';
import { CraftingApi } from '../../api/crafting';
import { ExecutionContextApi } from '../../api/execution-context';
import { BlendLabel } from '../metabolism/BlendLabel';
import { MaterialApi, type MakeupPart } from '../../api/material';
import { MixinApi } from '../../api/mixin';
import { WorldClockApi } from '../../api/worldclock';

/** What food keeps of the fire: the water in it boils, and holds it there. */
const FOOD_HOTTEST_K = 373;

/** The share of a dish's own flavor the fat it was fried in keeps. */
const LEFT_IN_THE_FAT = 0.02;

/** How a batch was made, known before anything goes in it. */
export interface Making {
  /** `null` for a pot of nobody's recipe. */
  readonly recipe: Recipe | null;
  /** What the setup put on it, stretch by stretch: what browns it, and what scorches it. */
  readonly worked: readonly WorkedStage[];
  /** The fire under a pot of nobody's recipe, K; the recipe's stages say it otherwise. */
  readonly fireK?: number;
  /** What the cook chose to put in it, in words ({@link Recipe.choicesAmong}). */
  readonly choices: readonly string[];
  /** What the FUEL adds to its aroma; what the act adds is the recipe's to say. */
  readonly fireImparts: readonly AromaTag[];
  readonly grade: Grade;
  /** The maker's identity path. */
  readonly maker: string;
  /** What the maker's hands carried from somebody's gut. */
  readonly hands: CarriedLoads | null;
  /** What the kitchen itself put in: a dirty pot, a dirty hand. */
  readonly inoculum?: PathogenLoads;
}

/**
 * What a working did to the spoilage its inputs brought: the load the
 * output starts from, and the formed toxin the killed population left.
 */
export interface SpoilageOutcome {
  load: number;
  /**
   * ⭐ The poison in it that AROSE rather than arriving in an ingredient, mg a
   * portion: what the populations the heat killed had already made, and what
   * the inputs already carried. ⚠ Past the heat filter by design: the kill
   * stops the growth, it does not un-poison what the growth had produced.
   */
  formed: ToxinTag[];
  /** ⚠ The SECOND population — silent, event-seeded, its own kill curve. */
  pathogens: PathogenLoads;
}

/** One thing that went in, as it was when it did. */
interface WentIn {
  readonly kind: 'bulk' | 'item';
  readonly material: Material | null;
  /** What of it stays in the made thing, kg. */
  readonly kg: number;
  readonly makeup: readonly CompositionEntry[] | undefined;
  /** What was dissolved in it, and the liters that is spread through. */
  readonly payload: BulkPayload | null;
  readonly litres: number;
  /** What lived in it, and what that had made, by the weight it counts for. */
  readonly lived: { kg: number; load: number; pathogens: PathogenLoads; formed: readonly ToxinTag[] | undefined };
}

export class Batch {
  private readonly went: WentIn[] = [];
  private grade: Grade;
  private maker: string;
  /** The heat the food was held at, K — what a heat-labile dose answers to. */
  private cookedAtK: number;
  /** The substance it comes to; `null` until {@link asPool} or {@link asPiece}. */
  private material: Material | null = null;
  /** What is not food keeps everything put in it, a medium that only carried heat too. */
  private food = true;
  /** What went in, by its shares, before the heat. */
  private makeup: readonly CompositionEntry[] = [];
  /** What the inputs brought and the heat left; `null` for a pool that is not food. */
  private spoilage: SpoilageOutcome | null = null;
  /** What the matter already carries: the concentrations, or a topped-up bottle's payload. */
  private base: BulkPayload = {};
  /** Whether this working's heat and its smoke are in {@link makeup} and {@link base} already. */
  private worked = false;

  public constructor(private readonly making: Making) {
    this.grade = making.grade;
    this.maker = making.maker;
    this.cookedAtK = Math.max(0, ...this.held().map((h) => h.heatK));
  }

  // ---------- what goes in ----------

  /** `litres` out of a vessel. */
  public pour(slot: BulkSlot, material: Material | null, litres: number): void {
    this.settleHeat(slot.getHolder());
    const kg = material?.kilogramsIn(litres) ?? 0;
    const payload = slot.getPayload();
    this.went.push({
      kind: 'bulk',
      material,
      kg,
      makeup: payload?.makeup,
      payload: payload ?? null,
      litres,
      lived: {
        kg: this.loadKg(kg, litres),
        load: new Freshness(slot).load(),
        pathogens: new Contamination(slot).loads(),
        formed: payload?.formedToxins,
      },
    });
  }

  /** `kg` of a thing you carry. */
  public put(thing: Stuff, material: Material, kg: number): void {
    this.settleHeat(thing);
    const imparted = MixinApi.isFresh(thing) ? thing.getImparted() : undefined;
    this.went.push({
      kind: 'item',
      material,
      kg,
      makeup: this.brought(thing),
      ...this.steeped(imparted, material, kg),
      lived: {
        kg,
        load: MixinApi.isFresh(thing) ? thing.getMicrobialLoad() : 0,
        // ⭐ The contamination it brought: a carcass cut with a dirty knife
        // makes a contaminated stew.
        pathogens: MixinApi.isContaminable(thing) ? thing.getPathogenLoads() : {},
        formed: imparted?.formedToxins,
      },
    });
  }

  /**
   * What a build vessel banked of something, `keptL` of its pour staying in the
   * dish. ⭐ An item weighs the mass banked with it (ceramics re-plan R1-D7);
   * one banked with none is `count` servings, and counts a tenth of a kilogram
   * a unit toward the load. What lived in a frying fat is counted over all of
   * it, the part going back too: the dish was in all of it.
   */
  public bank(c: BuildContribution, material: Material | null, keptL: number): void {
    const item = c.kind === 'item';
    const count = c.count ?? 1;
    const lived = { load: c.freshnessLoad ?? 0, pathogens: c.pathogenLoads ?? {}, formed: c.imparted?.formedToxins };
    this.went.push(
      item
        ? {
            kind: 'item',
            material,
            kg: c.massKg ?? (material ? Math.max(0, count) * material.servingKgOf() : 0),
            makeup: c.makeup,
            ...this.steeped(c.imparted, material, c.massKg ?? 0),
            lived: { ...lived, kg: c.massKg ?? 0.1 * count },
          }
        : {
            kind: 'bulk',
            material,
            kg: material?.kilogramsIn(keptL) ?? 0,
            // The banked pour remembers what its source was made of (D25).
            makeup: c.makeup,
            payload: c.imparted ?? null,
            litres: keptL,
            lived: { ...lived, kg: this.loadKg(material?.kilogramsIn(c.measureL) ?? 0, c.measureL) },
          },
    );
  }

  /** Its heat first: a crock by the hob has gone on cooking since anybody looked, and that is in its record. */
  private settleHeat(holder: Stuff): void {
    if (MixinApi.isThermal(holder)) holder.getTemperature();
  }

  /** A pour nobody can weigh counts as water, so no load is dropped for want of a number. */
  private loadKg(kg: number, litres: number): number {
    return kg > 0 ? kg : Math.max(0, litres);
  }

  /** What a carried thing is made of. ⭐ Cooked into a dish, a cured cut brings its salt ({@link Moist.withSaltTakenUp}). */
  private brought(thing: Stuff): readonly CompositionEntry[] | undefined {
    const makeup = MixinApi.isComposition(thing) ? thing.effectiveMakeup() : undefined;
    // A cure keeps the piece, and its water state goes with it.
    const cured = (this.making.recipe?.getCure() ?? null) !== null;
    return makeup && !cured && MixinApi.isMoist(thing) ? thing.withSaltTakenUp(makeup) : makeup;
  }

  /** An item's own concentrations and the room it takes; nothing for one that carries none, which is nearly every one. */
  private steeped(
    imparted: Readonly<ImpartedMatter> | undefined,
    material: Material | null,
    kg: number,
  ): Pick<WentIn, 'payload' | 'litres'> {
    if (!imparted?.dissolvedToxins && !imparted?.dissolvedAromatics) return { payload: null, litres: 0 };
    return { payload: imparted, litres: material?.litresIn(kg) ?? kg };
  }

  // ---------- what it comes to ----------

  /**
   * It comes to a pool of `material`. ⚠ Paint, lye and lamp oil come through
   * here too: what is not food keeps what was dissolved in it, its look and its
   * maker, and no record of parts or of rot; its row is the whole of what it is.
   */
  public asPool(material: Material): void {
    const { recipe } = this.making;
    this.material = material;
    this.food = !this.isAuthored() || MixinApi.hasEdibility(material);
    this.makeup = this.food ? this.record() : [];
    this.spoilage = this.food ? this.spoiled() : null;
    this.base = {
      ...this.dissolved(this.went),
      // ⚠ No recipe: the working has a material and no recipe, so it answers
      // to the base's own words, exactly as water in a butt does.
      ...(recipe === null ? { keywords: [...material.getKeywords()] } : {}),
    };
  }

  /** It comes to a thing you can hold, made of `material`. `food` is whether its inputs are weighed as a food's are. */
  public asPiece(material: Material | null, food: boolean): void {
    this.material = material;
    this.food = food;
    this.makeup = this.record();
    this.spoilage = this.spoiled();
    this.base = this.dissolved(this.went);
  }

  /**
   * ⭐ It is still the matter its vessel held, and keeps what was dissolved in
   * it; only what it IS is the vessel's to say. Nothing about it was cooked.
   */
  public keepsStateOf(held: BulkPayload | null): void {
    const { recipeId: _r, appearance: _a, keywords: _k, ...kept } = held ?? {};
    this.base = { ...kept, ...this.dissolved(this.went) };
    this.cookedAtK = 0;
  }

  /**
   * ⭐ Topping up a vessel that already holds this material ADDS to it, and the
   * record has to agree with the volume: everything folds with what is there.
   * ⚠ The new part is cooked and smoked FIRST. What stood in the bottle was never
   * over this fire, and cooked again at every topping it was charcoal by the tenth.
   */
  public topUp(slot: BulkSlot, madeL: number): void {
    const held = slot.getPayload() ?? {};
    this.makeup = this.cooked();
    const aromas = this.aromas();
    if (aromas.length > 0) this.base = { ...this.base, dissolvedAromatics: this.added(this.base.dissolvedAromatics, aromas) };
    this.worked = true;
    const heldL = slot.getAmount().rawValue();
    if (this.spoilage) {
      this.spoilage = {
        load: MaterialApi.blendSpoilageLoads(this.spoilage.load, madeL, new Freshness(slot).load(), heldL),
        pathogens: Contamination.blend(this.spoilage.pathogens, madeL, new Contamination(slot).loads(), heldL),
        formed: Concentration.blend(this.spoilage.formed, madeL, held.formedToxins, heldL),
      };
      if (this.material !== null && (this.makeup.length > 0 || (held.makeup?.length ?? 0) > 0)) {
        this.makeup = MaterialApi.foldMakeup([
          { material: this.material, kg: madeL, makeup: this.makeup },
          { material: this.material, kg: heldL, makeup: held.makeup },
        ]);
      }
    } else if (held.makeup) this.makeup = held.makeup;
    // The mark of what is in it now, by the pour's rule (`BulkableLogic`): the
    // poorer grade of the two, and the maker of the larger share.
    if (held.grade) this.grade = this.grade.min(Grade.of(held.grade));
    if (held.maker && heldL > madeL) this.maker = held.maker;
    const { dissolvedToxins: _t, dissolvedAromatics: _a, formedToxins: _f, ...rest } = held;
    this.base = {
      ...rest,
      ...this.dissolved([
        { payload: held, litres: heldL },
        { payload: this.base, litres: madeL },
      ]),
    };
  }

  // ---------- what it says of itself ----------

  /** What went in and stays in, kg. */
  public kilograms(): number {
    return this.joined().reduce((sum, p) => sum + p.kg, 0);
  }

  /** What it is made of, before the heat. */
  public getMakeup(): readonly CompositionEntry[] {
    return this.makeup;
  }

  /** What lives in it, and the poison that arose in it; `null` for a pool that is not food. */
  public getSpoilage(): Readonly<SpoilageOutcome> | null {
    return this.spoilage;
  }

  /**
   * ⭐ What `litres` of the fat it was fried in tastes of afterward (D24): a
   * little of everything fried. Onions in it, and next week's potatoes know.
   */
  public flavorLeftIn(fat: Material, litres: number, makeup: readonly CompositionEntry[] | undefined): readonly CompositionEntry[] {
    const food = this.joined()
      .filter((p) => p.material !== fat)
      .map((p) => ({ ...p, kg: p.kg * LEFT_IN_THE_FAT }));
    return this.throughStages(MaterialApi.foldMakeup([{ material: fat, kg: fat.kilogramsIn(litres), makeup }, ...food]));
  }

  // ---------- where it lands ----------

  /**
   * ⭐ A dish comes to the table as hot as it was cooked (food-and-drink W5): the
   * food goes into the bowl at the heat it came off at, never over what its own
   * water boils at, and warms the bowl a spoonful at a time. ⚠ Before the food
   * lands, as every calorimetric pour. Without it a stew straight off the fire
   * was the temperature of the room, and in a cold kitchen it was stone cold.
   */
  public warm(dish: Stuff, litres: number): void {
    const offAtK = this.held().at(-1)?.heatK ?? 0;
    if (this.material === null || !(offAtK > 0) || !MixinApi.isThermal(dish)) return;
    dish.mixPour(litres, this.material, Math.min(offAtK, FOOD_HOTTEST_K), 'ladled');
  }

  /**
   * ⭐⭐ Write it onto the pool it came to, which already holds its material and
   * amount; returns the grade it was left at.
   *
   * ⭐ In this order, because each step reads the one before: the record, the
   * spoilage (it stamps onto the record), the doneness, the mark, and LAST the
   * ruin: a working too fierce writes the grade down, so the grade must already
   * be there to write.
   */
  public intoPool(slot: BulkSlot): Grade {
    const { recipe, choices } = this.making;
    const { spoilage } = this;
    const makeup = this.cooked();
    const payload: BulkPayload = { ...this.base };
    // A substance the recipe names keeps its own name and words; a mixture with
    // none is called what its recipe calls it. Off-spec, the base material's.
    if (!this.isAuthored()) {
      if (recipe?.getRecipeId()) payload.recipeId = recipe.getRecipeId();
      const keywords = recipe?.getKeywords() ?? [];
      if (keywords.length > 0) payload.keywords = [...keywords];
    }
    if (recipe) {
      const words = recipe.getOutputAppearance();
      if (words) payload.appearance = recipe.calledWith(words, choices);
      else delete payload.appearance;
      if (choices.length > 0) payload.choices = [...choices];
      else delete payload.choices;
    }
    if (spoilage && this.cookedAtK > 0) payload.cookedAtK = this.cookedAtK;
    // ⭐ Additive, not volume-weighted: `imparts` is authored as the
    // concentration in the OUTPUT, so 30 mg/L of smoke reads 30 however much
    // of it you made.
    const aromas = this.aromas();
    if (aromas.length > 0) payload.dissolvedAromatics = this.added(payload.dissolvedAromatics, aromas);
    if (makeup.length > 0) payload.makeup = makeup.map((e) => ({ ...e }));
    else delete payload.makeup;
    // ⭐ Who made it. A dish reaches a body as `(material, litres, payload)`;
    // the eater never sees the bowl, so the vessel's own stamp cannot answer.
    if (this.maker) payload.maker = this.maker;
    payload.grade = this.grade.getBand();
    payload.craftedAt = WorldClockApi.getNow().rawValue();
    slot.setPayload(payload);
    if (spoilage) {
      new Freshness(slot).stampLoad(spoilage.load);
      // ⚠⚠ The silent half, and it must ride the SAME stamp. A dish that
      // carried the flora through and dropped the pathogens would be a build
      // whose unit tests all pass and whose contaminated stew is harmless.
      new Contamination(slot).stampLoads(spoilage.pathogens);
      const stamped = slot.getPayload();
      if (stamped && spoilage.formed.length > 0) {
        slot.setPayload({ ...stamped, formedToxins: this.added(stamped.formedToxins, spoilage.formed) });
      }
      const carried = this.handCarriedInto(slot.getPayload()?.pathogens ?? {});
      if (carried) slot.setPayload({ ...(slot.getPayload() ?? {}), handCarried: carried });
      if (recipe) {
        const { doseS, scorchS } = this.doneness(recipe);
        if (doseS > 0 || scorchS > 0) new ThermalDose(slot).stampDose(doseS, scorchS);
        new ThermalDose(slot).writeDownIfRuined(recipe);
      }
    }
    return Grade.of(slot.getPayload()?.grade ?? this.grade.getBand());
  }

  /**
   * ⭐⭐ Write it onto the piece it came to, which already has its material and
   * weight. The mark is the caller's `stamp` (a piece composes Crafted), and the
   * ruin the piece's own reconcile, which reads the mark.
   */
  public intoPiece(piece: Stuff): void {
    const { recipe, choices } = this.making;
    const { spoilage } = this;
    const makeup = this.cooked();
    if (MixinApi.isComposition(piece) && makeup.length > 0) piece.setMakeup(makeup);
    if (MixinApi.isFresh(piece)) piece.setImparted(this.impartedTo(piece));
    if (recipe && choices.length > 0 && MixinApi.isVisible(piece)) {
      piece.setShortDescription(recipe.calledWith(piece.presentationPhrase().bare(), choices));
    }
    const portions = recipe?.getPortions() ?? null;
    if (recipe && portions !== null) {
      if (!MixinApi.isPortioned(piece)) {
        throw new Error(
          `Batch: '${recipe.getRecipeId()}' makes ${portions.count} portions, and its output ` +
            `'${recipe.getOutputTemplate()}' is not a food that divides`,
        );
      }
      piece.setPortions(portions.count);
      piece.setPortionNoun(portions.noun);
    }
    // ⚠ The silent half rides the discrete transform too, or curing a
    // contaminated cut would quietly clean it.
    if (spoilage && MixinApi.isFresh(piece)) {
      piece.setMicrobialLoad(spoilage.load);
      if (MixinApi.isContaminable(piece)) piece.setPathogenLoads(spoilage.pathogens);
    }
    if (recipe && MixinApi.isDosed(piece)) {
      const { doseS, scorchS } = this.doneness(recipe);
      if (doseS > 0 || scorchS > 0) piece.stampThermalDose(doseS, scorchS);
    }
    // ⭐ One its recipe serves hot comes off the fire hot, as a dish does.
    if (recipe?.isServedHot() === true && MixinApi.isThermal(piece)) {
      piece.setContentsTemperature(Math.min(recipe.getRequiresHeatK(), FOOD_HOTTEST_K));
    }
  }

  // ---------- what went in ----------

  /** Whether the recipe names a substance of its own. */
  private isAuthored(): boolean {
    return (this.making.recipe?.getOutputMaterial() ?? '') !== '';
  }

  /**
   * ⭐⭐ What went in and stayed, by mass, each with its own record. For FOOD two
   * things are left out: a medium that is not food, which only carried the heat
   * (the sand a root roasts in is shaken off, and a plate that counted it would
   * be four kilos of sand with two roots in it; the water a stew simmered in is
   * food, and joins), and the salt a cure is packed in, which is brushed off
   * again: what the cut took up is its water state's to say.
   */
  private joined(): MakeupPart[] {
    const { recipe } = this.making;
    const media = (recipe?.getStages() ?? []).map((s) => s.medium).filter((m) => m !== '');
    // A cure that salts, as against one that dries: a biscuit baked bone dry keeps its flour and water.
    const packed = this.food && recipe?.getCure()?.solute !== undefined;
    return this.went.flatMap(({ kind, material, kg, makeup }) => {
      if (material === null || (packed && kind === 'bulk')) return [];
      const carriedHeat = this.food && !MixinApi.hasEdibility(material) && media.some((m) => material.hasTag(m));
      return carriedHeat ? [] : [{ material, kg, makeup }];
    });
  }

  /**
   * ⭐⭐ **What the made matter remembers of its parts** (D4, D5): their folded
   * shares, by path and by mass. Everything read off a food (what it tastes and
   * smells of, its label, its toxins) is a function of this.
   *
   * ⭐ An AUTHORED food keeps them only when it is a mixture. Two things are
   * not, and the substance's own row speaks for them: matter DRAWN OUT of what
   * went in, leaving a residue behind (a wort is not grist and water), and one
   * thing TURNED into another (juice from a lemon, malt from green malt, a loaf
   * from dough nobody recorded). Recording "lemon, 100 %" there would make the
   * juice a small lemon and the ricotta a small bowl of whey. ⭐ What is still the
   * same matter (roasted beans through a quern) was not turned into anything, and
   * keeps what the fire did to it.
   */
  private record(): readonly CompositionEntry[] {
    const { recipe } = this.making;
    const { material } = this;
    const parts = this.joined();
    const makeup = MaterialApi.foldMakeup(parts);
    if (!recipe || !this.isAuthored() || material === null || !MixinApi.hasEdibility(material)) return makeup;
    if (recipe.getOutputResidue() !== null) return [];
    const went = parts.filter((p) => p.kg > 0);
    const kinds = new Set(went.map((p) => p.material.getTemplatePath() ?? ''));
    const mixture = kinds.size > 1 || went.some((p) => (p.makeup?.length ?? 0) > 1);
    const unturned = kinds.size === 1 && kinds.has(material.getTemplatePath() ?? '');
    return mixture || unturned ? makeup : [];
  }

  /**
   * The concentrations it brings, folded by volume: what a pour does ({@link
   * BulkableApi.blendPayloads}). ⚠ Without it a recipe is the one way matter
   * moves without its dose moving with it: two badly-cut bottles vatted into
   * one would come out reading clean.
   */
  private dissolved(
    inputs: readonly Pick<WentIn, 'payload' | 'litres'>[],
  ): Pick<BulkPayload, 'dissolvedToxins' | 'dissolvedAromatics'> {
    let folded: BulkPayload | null = null;
    let litres = 0;
    for (const i of inputs) {
      if (!(i.litres > 0)) continue;
      folded = BulkableApi.blendPayloads(i.payload, i.litres, folded, litres);
      litres += i.litres;
    }
    return {
      ...(folded?.dissolvedToxins ? { dissolvedToxins: folded.dissolvedToxins } : {}),
      ...(folded?.dissolvedAromatics ? { dissolvedAromatics: folded.dissolvedAromatics } : {}),
    };
  }

  /**
   * ⭐ What a PIECE keeps that its makeup cannot say (D14): the smoke of the fire
   * it was cured over, what was dissolved in the dough it was baked of, and the
   * poison the dough had made. The concentrations are per liter and a loaf is
   * four times the size of its dough, so they are spread over what it came out
   * at; `imparts` is authored as the output's own and goes on as written.
   */
  private impartedTo(piece: Stuff): ImpartedMatter {
    const { spoilage, base } = this;
    if (spoilage === null) return {};
    const wentL = this.went.reduce((sum, w) => sum + w.litres, 0);
    const density = MixinApi.isTangible(piece) ? (piece.getMaterial()?.getDensity().rawValue() ?? 0) : 0;
    const litres = MixinApi.isTangible(piece) && density > 0 ? (piece.getMass().rawValue() / density) * 1000 : wentL;
    const spread = <T extends Concentrate>(tags: readonly T[] | undefined): T[] =>
      (tags ?? []).map((t) => ({ ...t, amount: litres > 0 ? (t.amount * wentL) / litres : t.amount }));
    return {
      formedToxins: spoilage.formed,
      dissolvedToxins: spread(base.dissolvedToxins),
      dissolvedAromatics: this.added(spread(base.dissolvedAromatics), this.aromas()),
      cookedAtK: this.cookedAtK,
    };
  }

  /**
   * What the act and the fire add to its aroma. ⚠ Two sources, and they are
   * different claims: `imparts` is what the ACT adds (authored per recipe) and
   * the fire's is what the FUEL adds (authored per material).
   */
  private aromas(): AromaTag[] {
    if (this.worked) return [];
    return [...(this.making.recipe?.getImparts() ?? []), ...this.making.fireImparts];
  }

  /**
   * Two concentration sets summed per type — NOT a volume-weighted blend.
   *
   * ⚠ The distinction is the whole of `imparts`. Blending answers *two bodies of
   * matter met*; this answers *a process added something to this matter*, where
   * there is no second volume to weigh against. A kiln that imparts 30 mg/L of
   * smoke means the malt reads 30, whether you kilned one liter or twenty.
   */
  private added<T extends Concentrate>(base: readonly T[] | undefined, extra: readonly T[]): T[] {
    const byType = new Map<string, T>();
    for (const tag of base ?? []) if (tag.amount > 0) byType.set(tag.type, { ...tag });
    for (const tag of extra) {
      if (!(tag.amount > 0)) continue;
      const existing = byType.get(tag.type);
      if (existing) existing.amount += tag.amount;
      else byType.set(tag.type, { ...tag });
    }
    return [...byType.values()];
  }

  // ---------- how spoiled it is ----------

  /**
   * ⭐ **What the working did to the spoilage the inputs brought with them.**
   *
   * Two different facts, and keeping them apart is the point:
   *
   *   - **the load** — the inputs' loads blended by mass, less what the heat
   *     killed: a lazy warm-through launders nothing;
   *   - **the rate afterward** — NOT set here at all. It comes from the
   *     OUTPUT material's own constants, and `/platform/idea/material/cooked`
   *     tabulates the fastest rate in the library. A cooked dish starts
   *     sterile and goes off faster than the raw stock it was made from,
   *     which is exactly what leftovers do.
   */
  private spoiled(): SpoilageOutcome {
    let weighted = 0;
    let total = 0;
    // ⭐ The formed poison the inputs already carried, by mass: a loaf baked of
    // bad dough and toasted under cheese is still the bad loaf. Cooking a thing
    // twice was the one way to clean it.
    let formed: ToxinTag[] = [];
    const lived = this.went.map((w) => w.lived).filter((l) => l.kg > 0);
    for (const l of lived) {
      weighted += l.load * l.kg;
      formed = Concentration.blend(l.formed, l.kg, formed, total);
      total += l.kg;
    }
    const pathogens = Contamination.blendAll(lived.map((l) => ({ loads: l.pathogens, weight: l.kg })));
    // The kitchen's share adds, it does not average: contact.
    for (const [organism, load] of Object.entries(this.making.inoculum ?? {})) {
      pathogens[organism] = Math.min(1, (pathogens[organism] ?? 0) + load);
    }
    // Seared, then simmered: what the sear left alive is what the simmer meets.
    return this.held().reduce<SpoilageOutcome>(
      (was, { heatK, holdS }) => this.spoilageAfter(heatK, holdS, was),
      { load: total > 0 ? weighted / total : 0, pathogens, formed },
    );
  }

  /**
   * ⭐⭐ **What one stretch at one heat actually leaves behind.**
   *
   * Heat destroys the population; it does NOT destroy what the population
   * already made. So a working that reaches the kill temperature takes the
   * load down — the dish starts sterile and ages from there at its own
   * material's rate — and *deposits the dose that load had already earned*
   * into the output as a real, formed toxin, authoring no `labileAtK` so
   * nothing later destroys it either.
   *
   * ⚠ Without this half, cooking rotten meat produced a clean dinner: the
   * load reset, the derived dose went with it, and "cooking spoiled food
   * does not make it safe" was true only of the hand-authored doses. A
   * live drive is what found it.
   */
  private spoilageAfter(heatK: number, holdS: number, was: SpoilageOutcome): SpoilageOutcome {
    // ⭐ Each population answers to its OWN kill temperature and its own
    // survival floor, so this runs whatever the flora did — a working under
    // the flora's kill can still be over some organism's, and a working
    // over both still leaves a spore-former's floor alive. (The kill does not
    // read the water activity, only growth does, so it is handed 1.)
    const survivors = Contamination.killOver(was.pathogens, heatK, holdS, 1);
    // ⭐⭐ **The kill is a rate held for a time, and the hold is never
    // zero** (`getHoldS()` reads the dial for an unauthored one). `killOver` is
    // the ONE place the threshold lives: it returns the load untouched below it.
    const load = MaterialApi.killOver(was.load, holdS, heatK);
    // ⚠ And what the killed population already MADE stays in the dish,
    // derived from the load that was there before the heat touched it.
    // Only a working that actually reached the kill forms anything.
    let formed = [...was.formed];
    if (heatK >= MaterialApi.killTemperatureK()) {
      const dose = MaterialApi.spoilageDoseFor(was.load);
      if (dose) formed = this.added(formed, [dose]);
    }
    // ⭐ The silent populations too: an organism that poisons the FOOD made its
    // toxin before the pot was hot, and only what is still alive goes on
    // answering for its own share at the mouth (`Contamination.withLoads`).
    const alive = Contamination.formedToxins(survivors);
    for (const made of Contamination.formedToxins(was.pathogens)) {
      const left = made.amount - (alive.find((t) => t.type === made.type)?.amount ?? 0);
      if (left > 0) formed = this.added(formed, [{ ...made, amount: left }]);
    }
    return { load, formed, pathogens: survivors };
  }

  /**
   * ⭐ What the maker's hands carried that is still alive in the batch
   * (sanitation D19), re-sourced to the maker — the hands that put it there.
   * `null` when nothing they carried survived the making (or they carried
   * nothing).
   */
  private handCarriedInto(pathogens: PathogenLoads): CarriedRecord | null {
    const { hands } = this.making;
    if (hands === null || hands.isEmpty() || this.maker === '') return null;
    const act = ExecutionContextApi.getCurrentAct();
    const out: Record<string, CarriedLoad> = {};
    for (const organism of hands.organisms()) {
      const load = pathogens[organism] ?? 0;
      if (load > 0) out[organism] = { load, from: this.maker, actId: act?.actId ?? null };
    }
    return Object.keys(out).length > 0 ? out : null;
  }

  // ---------- what the heat did ----------

  /**
   * ⭐ What the FOOD was held at, stretch by stretch, as against what the room
   * could deliver: a stew simmered beside a roaring forge was simmered, not
   * forged. A recipe's is its own; a pot of nobody's is held at the fire's.
   */
  private held(): { heatK: number; holdS: number }[] {
    const { recipe, fireK = 0 } = this.making;
    return recipe
      ? recipe.getStages().map((s) => ({ heatK: s.requiresHeatK, holdS: s.holdS }))
      : [{ heatK: fireK, holdS: CraftingApi.defaultHoldS() }];
  }

  /**
   * ⭐⭐ **What the working itself put on the doneness gauge.**
   *
   * A one-shot working "was as long as it needed": the mint stamps exactly
   * the dose the recipe asked for, so every dish comes out of its own
   * working **done**, and only physics after the mint takes it past. That is
   * what keeps the gauge from re-litigating a craft that already succeeded,
   * while still letting the loaf you forgot in the oven burn.
   *
   * ⚠ And the ceiling breach is stamped here, not declined at the gate: a
   * fire too fierce for the working still produces the thing, it produces a
   * **scorched** one. The breach is read off what the setup DELIVERED, medium
   * cap included, never off {@link held}, which is the recipe's own demand and
   * could never be over its own ceiling.
   */
  private doneness(recipe: Recipe): { doseS: number; scorchS: number } {
    const requires = recipe.getRequiresHeatK();
    // A working that asks for no heat cooks nothing — a shaken cocktail is
    // not underdone, it is a cocktail.
    if (requires <= 0) return { doseS: 0, scorchS: 0 };
    const scorched = this.making.worked.some(({ stage, deliveredK }) => stage.maxHeatK > 0 && deliveredK > stage.maxHeatK);
    return {
      doseS: CraftingApi.wantedDoseS(requires, recipe.getHoldS()),
      scorchS: scorched ? CraftingApi.scorchedAtS() : 0,
    };
  }

  /**
   * ⭐⭐ **What the working's heat did to the flavor of each part** (D13): the
   * heat the setup delivered, for as long as the recipe holds it, stretch by
   * stretch. The one-shot and the hand build both come through here with the
   * same figures, so the same onions over the same fire are the same onions. A
   * working too fierce for its recipe blackened them as well ({@link BLACKENING}).
   *
   * ⭐ Nothing here says boiled food cannot brown. The water in the pot already
   * capped the heat ({@link Material.heatCeilingK}), and nothing browns at that
   * heat; what a cook throws in a pot with no recipe is held by the liquid in it
   * the same.
   */
  private cooked(): readonly CompositionEntry[] {
    const { recipe, fireK = 0 } = this.making;
    const { makeup } = this;
    if (this.worked || makeup.length === 0) return makeup;
    if (recipe === null) {
      const boils = makeup
        .map((e) => MaterialApi.materials().peek(e.materialPath)?.heatCeilingK() ?? 0)
        .filter((k) => k > 0);
      return this.heldAt(makeup, Math.min(fireK, ...boils), CraftingApi.defaultHoldS());
    }
    const cooked = this.throughStages(makeup);
    return this.doneness(recipe).scorchS > 0 ? new BlendLabel({ makeup: [...cooked] }, null).partsAfter(BLACKENING) : cooked;
  }

  /** A makeup held at one heat for a while. */
  private heldAt(makeup: readonly CompositionEntry[], heatK: number, holdS: number): readonly CompositionEntry[] {
    if (!(heatK > 0)) return makeup;
    return new BlendLabel({ makeup: [...makeup] }, null).partsAfter(
      new Piecewise([{ fromS: 0, toS: holdS, startValue: heatK, target: heatK, tau: 0 }]),
    );
  }

  /**
   * ⭐ Each stretch in its turn, under its own medium's boil (D25). What a later
   * stretch is worked in was not in the pot for the ones before it: the wine a
   * braise simmers in never met the sear.
   */
  private throughStages(makeup: readonly CompositionEntry[]): readonly CompositionEntry[] {
    const { worked } = this.making;
    return worked.reduce<readonly CompositionEntry[]>((entries, { stage, deliveredK }, i) => {
      if (stage.requiresHeatK <= 0) return entries;
      const poured = new Set(worked.slice(0, i + 1).map((w) => w.stage.medium));
      const later = worked.slice(i + 1).map((w) => w.stage.medium).filter((m) => m !== '' && !poured.has(m));
      const waits = (e: CompositionEntry): boolean =>
        later.some((m) => MaterialApi.materials().peek(e.materialPath)?.hasTag(m) === true);
      return entries.flatMap((e) => (waits(e) ? [e] : this.heldAt([e], deliveredK, stage.holdS)));
    }, makeup);
  }
}
