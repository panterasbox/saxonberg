/**
 * Ingredient — ⭐ **what a thing is to a recipe**: poured or carried, the tags
 * it answers to, the recipe that made it, how good it is, and the word a
 * dish's name uses for it.
 *
 * One read, so the cook who reaches for a thing and the hands that tip it into
 * the pot agree about it (food-and-drink D22, D23). A slot decides what it
 * takes ({@link RecipeSlot.takes}); this says what is offered.
 *
 * ⭐ A made BATCH with no substance of its own (a sauce, a broth, a stew) is an
 * ingredient of whatever names its recipe (`recipe:tomato-sauce`) and answers to
 * no tag at all: a stew is not water because water went into it, and a poured
 * mug of coffee is not coffee for the next one.
 */

import type { BulkSlot } from '../bulk/Bulkable';
import type { ChattelOwner } from '../chattel/ChattelRecord';
import type Material from '../material/Material';
import type { CompositionEntry } from '../material/Mixture';
import type { Stuff } from '../stuff/Stuff';
import { TemplatePaths } from '../paths';
import { Grade } from './Grade';
import type { BuildContribution } from './ManualBuild';
import { Pinch, type AmountAsked } from './Pinch';
import type { PinchMeasure } from '../material/PinchMeasure';
import { Freshness } from '../material/Freshness';
import { Contamination } from '../material/Contaminable';
import { CraftingApi } from '../../api/crafting';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';

declare module '../bulk/Bulkable' {
  interface BulkPayload {
    /**
     * Somebody has eaten or drunk from this. No recipe reaches for it by itself
     * after that ({@link Ingredient.isOpenTo}); a piece keeps it with what
     * else was put in it (`Fresh.getImparted`).
     */
    startedOn?: true;
  }
}

/** What a slot asks about: the shape it comes in, and what it answers to. */
export interface SlotMatter {
  readonly kind: 'bulk' | 'item';
  /** The tags it answers to. */
  readonly tags: readonly string[];
  /** The recipes it is the making of, by word. */
  readonly madeBy: readonly string[];
  readonly grade: Grade;
}

export class Ingredient implements SlotMatter {
  public readonly kind: 'bulk' | 'item';
  public readonly tags: readonly string[];
  public readonly madeBy: readonly string[];
  public readonly grade: Grade;
  /** True for a batch no substance names: its recipe is the whole of what it is. */
  public readonly blended: boolean;

  /**
   * `slot` is where a poured thing is drawn from; `null` for one you carry.
   * `making` is the recipes its substance is the making of
   * (`RecipeCatalogue.wordsMaking`), for a thing that keeps no record of its own
   * making. ⚠ One that does is what that record says: a lean loaf and a
   * flatbread are both bread, and neither is the other.
   */
  public constructor(
    public readonly stuff: Stuff,
    public readonly material: Material,
    public readonly slot: BulkSlot | null = null,
    making: readonly string[] = [],
  ) {
    const payload = slot?.getPayload() ?? null;
    const path = material.getTemplatePath() ?? '';
    this.kind = slot ? 'bulk' : 'item';
    this.blended =
      slot !== null && (path === TemplatePaths.genericBlend || path === TemplatePaths.genericCooked);
    this.tags = this.blended ? [] : material.getTags();
    const own = slot ? payload?.recipeId : MixinApi.isCrafted(stuff) ? stuff.getRecipe() : '';
    this.madeBy = own ? [own] : making;
    this.grade = Grade.of(
      (slot ? payload?.grade : MixinApi.isGraded(stuff) ? stuff.getGradeBand() : undefined) ?? 'fair',
    );
  }

  /**
   * ⭐⭐ **May a recipe reach for this by itself?** Somebody's supper is food too,
   * and a recipe that names a dish would otherwise tip the nearest bowl of it
   * into the pot. So a made batch answers only to whoever it belongs to (its
   * title, else its maker) or whoever is carrying it, and never once somebody
   * has eaten or drunk from it; a bitten loaf only to its own baker or owner. A
   * cook who NAMES it has said so, and this is not asked.
   */
  public isOpenTo(cook: Stuff, carried: boolean): boolean {
    if (this.slot !== null) {
      if (!this.blended) return true;
      return this.slot.getPayload()?.startedOn !== true && (carried || this.belongsTo(cook));
    }
    return !MixinApi.isFresh(this.stuff) || this.stuff.getImparted().startedOn !== true || this.belongsTo(cook);
  }

  /**
   * Its title's owner, else whoever made it, else nobody's and so anybody's. ⭐ What
   * is poured and has no owner of its own is the person's whose jar it stands in: a
   * sauce you bought is yours, whoever cooked it. A HOUSE's bowl says nothing of whose
   * supper is in it, so there the cook who made it answers.
   */
  private belongsTo(cook: Stuff): boolean {
    const payload = this.slot?.getPayload() ?? null;
    const titled = MixinApi.isChattel(this.stuff) ? this.stuff.stampedOwner() ?? undefined : undefined;
    const owner: ChattelOwner | null | undefined = !this.slot
      ? titled
      : payload?.contentsOwner !== undefined
        ? payload.contentsOwner
        : titled?.kind === 'player' ? titled : undefined;
    if (owner === null) return false;
    const whose =
      owner === undefined
        ? this.slot
          ? payload?.maker
          : MixinApi.isCrafted(this.stuff) ? this.stuff.getMaker() : ''
        : owner.kind === 'player' ? owner.templatePath : '-';
    return !whose || whose === cook.getIdentityPath();
  }

  /**
   * ⭐ How much it comes to as a pour, L, when it is a food that SET out of one:
   * lard gone hard in a cold pantry, butter in any room. `0` for anything
   * else. A recipe that asks for a measure of fat takes a knob off it.
   */
  public setLitres(): number {
    const { stuff, material } = this;
    if (this.slot !== null || !MixinApi.isMeltable(stuff) || !MixinApi.isTangible(stuff)) return 0;
    if (!MixinApi.hasEdibility(material) || !MixinApi.hasFusion(material)) return 0;
    const density = material.getDensity().rawValue();
    return density > 0 ? (stuff.getMass().rawValue() * 1000) / density : 0;
  }

  /**
   * ⭐ The record a build keeps of it: all of a thing you carry, or `litres` of
   * a pour. Read while it is still there, before the bottle is drained or the
   * onion is gone: how far gone it is, what lives in it, what it was made of.
   */
  public banked(litres = 0): BuildContribution {
    const said = {
      // The material's authored tags are the vocabulary a recipe slot
      // matches on, never a keyword or the display name.
      tags: [...this.tags],
      madeBy: this.madeBy,
      word: this.word(),
      gradeBand: this.grade.getBand(),
      materialPath: this.material.getTemplatePath() ?? undefined,
    };
    const { slot, stuff } = this;
    if (slot !== null) {
      const payload = slot.getPayload();
      const { dissolvedToxins, dissolvedAromatics, formedToxins } = payload ?? {};
      return {
        ...said,
        measureL: litres,
        from: slot,
        freshnessLoad: new Freshness(slot).load(),
        pathogenLoads: new Contamination(slot).loads(),
        makeup: payload?.makeup,
        ...(dissolvedToxins || dissolvedAromatics || formedToxins
          ? { imparted: { dissolvedToxins, dissolvedAromatics, formedToxins } }
          : {}),
      };
    }
    const count = MixinApi.isStackable(stuff) ? stuff.getQuantity() : 1;
    return {
      ...said,
      measureL: 0,
      kind: 'item',
      count,
      // Every unit's mass: `getMass()` is one unit's.
      massKg: MixinApi.isTangible(stuff) ? stuff.getMass().rawValue() * count : 0,
      ...(this.setLitres() > 0 ? { setL: this.setLitres() } : {}),
      freshnessLoad: MixinApi.isFresh(stuff) ? stuff.getMicrobialLoad() : 0,
      pathogenLoads: MixinApi.isContaminable(stuff) ? stuff.getPathogenLoads() : {},
      ...(MixinApi.isFresh(stuff) ? { imparted: stuff.getImparted() } : {}),
      // A loaf dropped in the pot is still flour and salt.
      makeup: this.brings(),
    };
  }

  /**
   * ⭐ One seasoning's worth of it: `null` when nobody seasons with it, `'empty'`
   * when there is none left to take. A hand takes the measure, or as many of them
   * or as much as was `asked`, or the last of it.
   */
  public pinch(asked: AmountAsked = { kind: 'count', n: 1 }): Pinch | 'empty' | null {
    const measure = this.pinchMeasure();
    if (measure === null) return null;
    const { slot, stuff, material } = this;
    const units = MixinApi.isStackable(stuff) ? stuff.getQuantity() : 1;
    const there = slot !== null
      ? material.kilogramsIn(slot.available()) || slot.available()
      : MixinApi.isTangible(stuff) ? stuff.getMass().rawValue() * units : 0;
    const wants = asked.kind === 'count'
      ? asked.n * measure.kilograms()
      : asked.measure.unit === 'g' || asked.measure.unit === 'kg'
        ? asked.measure.to('kg').rawValue()
        : material.kilogramsIn(asked.measure.to('L').rawValue());
    const kg = Math.min(wants, there);
    if (!(kg > 0)) return 'empty';
    return new Pinch(this, measure, kg, this.banked(slot !== null ? material.litresIn(kg) : 0), asked);
  }

  /** ⭐ A material says its own pinch; a sauce has no material and its recipe says it. */
  private pinchMeasure(): PinchMeasure | null {
    if (this.blended) {
      return CraftingApi.recipes().getRecipe(this.slot?.getPayload()?.recipeId ?? '')?.getPinch() ?? null;
    }
    return MixinApi.hasEdibility(this.material) ? this.material.getPinch() : null;
  }

  /** What a thing you carry is made of, the salt it was cured in with it. */
  private brings(): readonly CompositionEntry[] | undefined {
    const { stuff } = this;
    if (!MixinApi.isComposition(stuff)) return undefined;
    const makeup = stuff.effectiveMakeup();
    return MixinApi.isMoist(stuff) ? stuff.withSaltTakenUp(makeup) : makeup;
  }

  /**
   * ⭐ The word a dish's name uses: *olives*, *red wine*, *tomato sauce*. Matter
   * you pour is one word; a thing you count is its plural; and a measure of
   * something (*a sprig of mint*) is the something.
   */
  public word(): string {
    if (this.slot) {
      return CraftingApi.blendName(this.slot.getPayload(), this.material).toLowerCase();
    }
    const stem = this.stuff.presentationPhrase().stem;
    const measure = / of (.+)$/.exec(stem);
    if (measure) return measure[1]!;
    // Some things are many already: *worn yard cobbles*.
    return /[^s]s$/i.test(stem) ? stem : GrammarApi.pluralize(this.stuff, stem);
  }

  /** Whether {@link word} counts (*there are no olives*) or pours (*there is no wine*). */
  public isCounted(): boolean {
    return this.slot === null && !/ of /.test(this.stuff.presentationPhrase().stem);
  }
}
