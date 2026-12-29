/**
 * Pinch — ⭐ **one seasoning's worth, in the hand**: how much of what, and
 * everything it brings to the food it goes in (food-and-drink D32). A thing
 * says what a pinch of it is ({@link Ingredient.pinch}); the food takes it in
 * (`Freshness.steepIn`, `Contamination.catchFrom`, {@link Pinch.stirInto},
 * `Builds.takePinch`), and its source gives it up ({@link Pinch.leaveSource}).
 *
 * By weight, both ways: what leaves the sack is what the food gains.
 */

import type { Ingredient } from './Ingredient';
import type { BuildContribution } from './ManualBuild';
import type { PathogenLoads } from '../material/Contaminable';
import type { ImpartedMatter } from '../material/Freshness';
import type Material from '../material/Material';
import type { CompositionEntry } from '../material/Mixture';
import type { PinchMeasure } from '../material/PinchMeasure';
import type { ToxinTag } from '../metabolism/Metabolic';
import { Concentration, type Concentrate } from '../bulk/Concentration';
import type { BulkSlot } from '../bulk/Bulkable';
import { Quantity, type Unit } from '../quantity';
import { MakeupFold } from '../material/MakeupFold';
import { TemplatePaths } from '../paths';
import { BulkableApi } from '../../api/bulk';
import { GrammarApi } from '../../api/grammar';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';

/** How much of a thing somebody said, when they did: so many of it (`Infinity` ⇒ all there is), or a weight or a volume. */
export type AmountAsked = { kind: 'count'; n: number } | { kind: 'measure'; measure: Quantity<Unit> };

/** What is in a food that no ingredient names, as a pinch changes it. */
type Steeped = Pick<ImpartedMatter, 'formedToxins' | 'dissolvedToxins' | 'dissolvedAromatics'>;

export class Pinch {
  /** `brings` is the record of it as it left its source: its own parts, its load, what is dissolved in it. */
  public constructor(
    private readonly source: Ingredient,
    public readonly measure: PinchMeasure,
    /** What the hand takes, kg: the measure, or the last of it. */
    public readonly kg: number,
    private readonly brings: BuildContribution,
    private readonly asked: AmountAsked = { kind: 'count', n: 1 },
  ) {}

  /** ⭐ How much went in, as a sentence says it: *a pinch*, *three pinches*, *5 g*. The last of a sack is as much as there was. */
  public howMuch(): string {
    if (this.asked.kind === 'measure') {
      const { unit } = this.asked.measure;
      const weighed = unit === 'g' || unit === 'kg';
      const n = weighed
        ? this.kg * (unit === 'g' ? 1000 : 1)
        : (this.source.material.litresIn(this.kg) / this.asked.measure.to('L').rawValue()) * this.asked.measure.rawValue();
      const said = Math.round(n * 100) / 100;
      return `${said} ${unit === 'cup' && said !== 1 ? 'cups' : unit}`;
    }
    const n = Math.max(1, Math.ceil(this.kg / this.measure.kilograms() - 1e-6));
    return n === 1 ? `a ${this.measure.word}` : `${GrammarApi.inWords(n)} ${GrammarApi.pluralWord(this.measure.word)}`;
  }

  /** *salt*, *wine vinegar*. */
  public name(): string {
    return this.source.slot !== null ? this.source.word() : this.source.material.getName().toLowerCase();
  }

  /** One unit's part of it, over a stack. */
  public sharedOver(units: number): Pinch {
    return new Pinch(this.source, this.measure, this.kg / units, this.brings, this.asked);
  }

  /** What it is made of, itself included. */
  public makeup(): readonly CompositionEntry[] {
    return MaterialApi.makeupOf(this.source.material, this.brings.makeup);
  }

  /** How far gone it is. */
  public load(): number {
    return this.brings.freshnessLoad ?? 0;
  }

  /** What lives in it. */
  public pathogens(): PathogenLoads {
    return this.brings.pathogenLoads ?? {};
  }

  /**
   * What `kg` of a food, `litres` of it, is steeped in once the pinch is. ⭐ A dose
   * the seasoning brought is its maker's and what was there is the `cook`'s, so
   * each is signed before they meet (D6): poison in the salt names whoever made
   * the salt.
   */
  public steeped(held: Steeped, litres: number, kg: number, cook: string): Steeped {
    const comes = this.brings.imparted ?? {};
    const poisoned = (comes.dissolvedToxins?.length ?? 0) + (comes.formedToxins?.length ?? 0) > 0;
    const signed = (tags: readonly ToxinTag[] | undefined, by: string): ToxinTag[] =>
      (tags ?? []).map((t) => (poisoned ? { ...t, maker: t.maker ?? by } : t));
    // By weight, so both sides are counted in the food's own liters: what was in
    // a gram of salt is in the gram it adds to the bowl.
    const grows = litres * (this.kg / kg);
    const packed = this.source.material.litresIn(this.kg) / grows;
    const spread = <T extends Concentrate>(tags: readonly T[] | undefined): T[] =>
      (tags ?? []).map((t) => ({ ...t, amount: t.amount * packed }));
    const out: Steeped = {};
    const formed = Concentration.blend(
      signed(comes.formedToxins, this.maker()), grows, signed(held.formedToxins, cook), litres);
    const toxins = Concentration.blend(
      spread(signed(comes.dissolvedToxins, this.maker())), grows, signed(held.dissolvedToxins, cook), litres);
    const aromas = Concentration.blend(spread(comes.dissolvedAromatics), grows, held.dissolvedAromatics, litres);
    if (formed.length > 0) out.formedToxins = formed;
    if (toxins.length > 0) out.dissolvedToxins = toxins;
    if (aromas.length > 0) out.dissolvedAromatics = aromas;
    return out;
  }

  /**
   * The makeup of `kg` of a pour with the pinch in it. ⚠ What nothing covers
   * stays uncovered: the ice water in a drink is no part of its record, and
   * naming it would make a salted martini a little more *blend*.
   */
  public recordIn(
    material: Material | null,
    makeup: readonly CompositionEntry[] | undefined,
    kg: number,
  ): CompositionEntry[] {
    const path = material?.getTemplatePath() ?? '';
    const generic = path === TemplatePaths.genericBlend || path === TemplatePaths.genericCooked;
    const fold = new MakeupFold();
    for (const e of generic ? makeup ?? [] : MaterialApi.makeupOf(material, makeup)) fold.add(e, kg);
    for (const e of this.makeup()) fold.add(e, this.kg);
    return fold.entries(kg + this.kg);
  }

  /**
   * ⭐ Stirred into the `kg` a vessel holds: its makeup and its weight, at the
   * density of what is in the bowl. A bowl full to the brim loses a drop over the side.
   */
  public stirInto(slot: BulkSlot, kg: number): void {
    const held = slot.getPayload() ?? {};
    const litres = slot.getAmount().rawValue();
    slot.setPayload({ ...held, makeup: this.recordIn(slot.getMaterial(), held.makeup, kg) });
    slot.setAmount(Quantity.of(litres + Math.min(litres * (this.kg / kg), slot.remaining()), 'L'));
  }

  /** ⭐ It comes out of the sack, the bottle or the stack it was taken from. */
  public async leaveSource(): Promise<void> {
    const { slot, stuff, material } = this.source;
    if (slot !== null) {
      BulkableApi.transfer(slot, null, { kind: 'measure', litres: material.litresIn(this.kg), mode: 'lenient' });
    } else if (MixinApi.isTangible(stuff)) {
      await stuff.lighten(this.kg / (MixinApi.isStackable(stuff) ? stuff.getQuantity() : 1));
    }
  }

  /** Who made it, by identity path; `''` when nobody is known to have. */
  private maker(): string {
    const { slot, stuff } = this.source;
    return (slot !== null ? slot.getPayload()?.maker : MixinApi.isCrafted(stuff) ? stuff.getMaker() : '') ?? '';
  }
}
