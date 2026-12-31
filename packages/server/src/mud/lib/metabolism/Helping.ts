/**
 * Helping — ⭐ **one sitting's share of a food, whichever carries it**
 * (food-and-drink D46, D48): a portion off a solid, or a portion out of a
 * served dish; how much it is, what a sentence calls it, and how it goes down.
 *
 * ⭐⭐ Eaten at once or a bite at a time, it is the same helping. The bites of a
 * meal take the same weight off the food, feed the same and poison the same as
 * the one swallow of somebody on their feet, to the gram: every share is a
 * share of THIS, and the last takes whatever is left of it.
 *
 * It decides nothing. Whether there is room, and whether it is a meal, is the
 * eater's (`EatingMixin`, `DiningMixin`). ⚠ Transient: it holds the food, and
 * lasts as long as the eating does.
 */

import type { Stuff } from '../stuff/Stuff';
import type { Metabolic } from './Metabolic';
import { BulkableApi } from '../../api/bulk';
import { MixinApi } from '../../api/mixin';
import { Contamination } from '../material/Contaminable';
import { Freshness } from '../material/Freshness';
import { Quantity, type Unit } from '../quantity';

/** What one bite of a meal weighs, kg, as near as a helping divides. */
const BITE_KG = 0.04;
const FEWEST_BITES = 3;
const MOST_BITES = 12;
/** A film of this much left in a dish goes with the last mouthful, L. */
const DREGS_L = 1e-6;

/** How much of it somebody said, when they did: so many of its portions, or a measure of it. */
export type HelpingAsked =
  | { kind: 'portions'; count: number }
  | { kind: 'measure'; measure: Quantity<Unit> }
  /** So many whole ones (`eat 3 olives`): the one named, and others like it to hand. `said` is the count as they said it. */
  | { kind: 'several'; count: number; said: string };

/** The words, the weight and the record of one, taken as it is served. */
export interface HelpingFacts {
  food: Stuff;
  /** Out of a dish (which is kept) or off the food itself. */
  fromDish: boolean;
  /** The room it takes in a stomach. */
  litres: number;
  kg: number;
  /** The mass its poisons are read against: the dish's contents, or its own. */
  hostKg: number;
  /** *a slice of red pizza*, *a bowl of hearty stew*. */
  named: string;
  /** …and after *the*: *slice*, *hearty stew*. */
  noun: string;
  /** What `eat` says of one eaten at once. */
  eaten: string;
  foodName: string;
  /** What says there is no more: *The bowl is empty.* */
  gone: string;
  /** Whether it is a portion of a whole made to be divided. */
  ofWhole: boolean;
  /** Whether it is all there is. */
  all: boolean;
  /** Who made it, by identity; `''` for nobody. */
  maker: string;
  /** What the eater's palate remembers it as (`Palate.dishOf`); `''` for nothing. */
  dish: string;
}

export class Helping {
  private litresDown = 0;
  private begun = false;
  private served: HelpingFacts;

  /**
   * `pieces`: three olives are one helping of three, eaten one after another, and
   * the last of them is the `food` the helping is known by: it is there until
   * the helping is done.
   */
  constructor(
    facts: HelpingFacts,
    private readonly pieces: readonly Helping[] = [],
  ) {
    this.served = facts;
  }

  /** ⚠ `food` is the one off the heap from its first bite on ({@link offSolid}). */
  public get facts(): HelpingFacts {
    return this.served;
  }

  /** How many bites somebody sitting down takes over it. */
  public bites(): number {
    return Math.max(FEWEST_BITES, Math.min(MOST_BITES, Math.round(this.facts.kg / BITE_KG)));
  }

  /** Whether there is still any of it. */
  public isThere(): boolean {
    const { food, fromDish } = this.facts;
    return !food.isDestroyed() && (!fromDish || (MixinApi.isBulkable(food) && food.holdsFood()));
  }

  /** Whether the plate is clean: nothing left, or a whole's portion eaten. */
  public isCleared(): boolean {
    if (this.pieces.length > 0) return this.pieces.every((p) => p.litresDown > 0 || !p.isThere());
    return this.facts.ofWhole || !this.isThere();
  }

  /**
   * ⭐ `share` of it goes down `eater`, and comes off the food. `last` takes
   * the rest of the helping, whatever rounding or drying left it at.
   */
  public async swallow(eater: Stuff & Metabolic, share: number, last: boolean): Promise<void> {
    if (this.pieces.length > 0) return this.oneByOne(eater, share, last);
    return this.facts.fromDish ? this.outOfDish(eater, share, last) : this.offSolid(eater, share, last);
  }

  /**
   * ⭐ `toucher`'s hands are in it (food-and-drink R8): what they carry, the food
   * catches, for whoever eats from it next. Clean hands leave nothing.
   */
  public touchedBy(toucher: Stuff): void {
    const hands = MixinApi.isHygienic(toucher) ? toucher.handInoculum() : null;
    if (hands === null || hands.isEmpty()) return;
    const { food, fromDish } = this.facts;
    const slot = fromDish ? BulkableApi.slotFor(food, undefined) : null;
    if (slot) new Contamination(slot).catchFromHands(hands, toucher.getIdentityPath() ?? '');
    else if (MixinApi.isContaminable(food)) food.catchFromHands(hands);
  }

  /** Left unfinished: a portion of a whole has been bitten, and shows it. */
  public async leave(): Promise<void> {
    const { food, ofWhole } = this.facts;
    if (ofWhole && !food.isDestroyed() && MixinApi.isTangible(food)) await food.takeBite(0);
  }

  /** So many litres off each in turn; one somebody else has had since is passed over. */
  private async oneByOne(eater: Stuff & Metabolic, share: number, last: boolean): Promise<void> {
    let wanted = this.facts.litres * share;
    for (const piece of this.pieces) {
      const { litres } = piece.facts;
      const left = litres - piece.litresDown;
      if (left <= DREGS_L || !piece.isThere()) continue;
      if (last || wanted >= left - DREGS_L) await piece.swallow(eater, left / litres, true);
      else if (wanted > DREGS_L) await piece.swallow(eater, wanted / litres, false);
      else return;
      wanted -= left;
    }
  }

  private async outOfDish(eater: Stuff & Metabolic, share: number, last: boolean): Promise<void> {
    const { food, litres, hostKg } = this.facts;
    const slot = BulkableApi.slotFor(food, undefined);
    const material = slot?.getMaterial() ?? null;
    if (!slot || material === null) return;
    const there = slot.getAmount().rawValue();
    const wanted = Math.min(there, last ? litres - this.litresDown : litres * share);
    const taken = there - wanted <= DREGS_L ? there : wanted;
    if (!(taken > 0)) return;
    this.litresDown += taken;
    const payload = new Freshness(slot).ingestPayload();
    eater.ingest(material, Quantity.of(taken, 'L'), 'solid', payload, hostKg, Math.min(1, taken / litres));
    BulkableApi.transfer(slot, null, { kind: 'measure', litres: taken, mode: 'lenient' });
  }

  private async offSolid(eater: Stuff & Metabolic, share: number, last: boolean): Promise<void> {
    const { food, litres, kg, hostKg, ofWhole, all } = this.facts;
    const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
    if (!MixinApi.isTangible(food) || material === null) return;
    const perLitre = kg / litres;
    const there = food.getMass().rawValue();
    const taken = last && all ? there : Math.min(there, last ? kg - this.litresDown * perLitre : kg * share);
    if (!(taken > 0)) return;
    this.litresDown += taken / perLitre;
    // The food synthesizes its own payload (`Fresh.ingestPayload`) — the same
    // answer for every mouth. ⭐ The helping is its own host: what it poisons
    // with is its share, so the loaf's whole dose is met once, however many
    // bites it takes.
    const payload = MixinApi.isFresh(food) ? food.ingestPayload() : null;
    eater.ingest(material, Quantity.of(taken / perLitre, 'L'), 'solid', payload, hostKg, Math.min(1, taken / kg));
    if (MixinApi.isStackable(food) && food.getQuantity() > 1) {
      if (taken >= there) {
        food.setQuantity(food.getQuantity() - 1);
        return;
      }
      // ⭐ One off the heap as its first bite goes, and it is a thing of its own from
      // then on: whoever stops there leaves a bitten one, not nothing.
      const one = await food.split(1);
      if (!MixinApi.isTangible(one)) return;
      one.setMass(Quantity.of(there, 'kg'));
      this.served = { ...this.facts, food: one, all: kg >= there };
      await one.takeBite(taken);
      return;
    }
    if (ofWhole && share < 1 && MixinApi.isPortioned(food)) {
      // One slice, however many bites it goes down in: no bite out of the rest.
      if (!this.begun) food.beginPortion();
      this.begun = true;
      await food.lighten(taken);
      return;
    }
    await food.takeBite(taken);
  }
}
