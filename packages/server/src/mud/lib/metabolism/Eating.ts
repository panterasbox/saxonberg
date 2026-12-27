/**
 * EatingMixin — ⭐ **the act of eating**: one {@link Bite} off a solid food
 * (what is left stays, with the bite mark) or a portion out of a served dish
 * (the dish emptied, kept), the
 * first clean utensil used and dirtied, crumbs on the floor and grease on
 * bare fingers (cleanliness D6). The `eat` verb is contributed here and
 * only words the {@link EatOutcome}.
 *
 * ## ⭐ Why it is its own mixin (controllers-are-io D6)
 *
 * It shipped on `MetabolicMixin`, which is DIGESTION — the buffer, the
 * reconcile, the toxins, `vomit`. Eating is how food gets into that
 * buffer, with its own imports (cutlery, the dish, the soiling); it calls
 * `canIngest` and `BulkableApi.ingestSolid` and nothing else of
 * digestion's. Every creature is honestly both, so this is a co-use split
 * on `Creature`, and `EatController` narrows on `MixinApi.isEating`.
 */

import type { MixinConstructor } from "../mixin";
import type { CommandContributions } from "../../api/command";
import type { Stuff } from "../stuff/Stuff";
import type { Savor } from "../perception/Flavor";
import { MixinApi } from "../../api/mixin";
import { CraftingApi } from "../../api/crafting";
import { BulkableApi } from "../../api/bulk";
import { Freshness } from "../material/Freshness";
import { UTENSIL_KINDS, type UtensilKind } from "../bulk/Cutlery";
import { METABOLIC_DEFAULTS, type Metabolic } from "./Metabolic";
import { Bite } from "./Bite";
import { Helping } from "./Helping";
import type Material from "../material/Material";
import { DirtKinds } from '../cleanliness/DirtKind';
import { GrammarApi } from "../../api/grammar";
import type { EngagementStartedNote } from "@saxonberg/types";

/**
 * What `eat` did — or why not. ⭐ The act is the EATER's (review: a
 * controller does input and output, and an alternate `eat` controller — or
 * a brain feeding an animal — must get the same behaviour); the verb only
 * words this.
 */
export type EatOutcome =
  | { ok: false; reason: 'not-edible' | 'too-full' | 'not-an-eater' }
  /** One thing at a time; `what` is the one they are at. */
  | { ok: false; reason: 'already-eating'; facts: { what: string } }
  /** The body's own words for why nothing goes in by mouth now. */
  | { ok: false; reason: 'airway'; line: string }
  | {
      ok: true;
      /** Out of a dish (which is kept) or off the food itself. */
      fromDish: boolean;
      /** What was eaten, article and all: a blend's own words (`a thick brown
       * stew`), a portion (`a slice of red pizza`), or the food itself. */
      what: string;
      /** The food's presentation, captured before the last of it is gone. */
      foodName: string;
      /** What their mouth made of it; absent on a body with no palate. */
      savor?: Savor;
      /** Whether hunger is what got it down. */
      hungerHelped?: boolean;
      /** The clean utensil used and dirtied, or `null` — the fingers. */
      utensil: UtensilKind | null;
      /** Hot, and hurried: it burned their tongue. Its words, after *the*. */
      burnt?: string;
      /** ⭐ They sat down to it: only the first bite is gone, and this says so. */
      meal?: EngagementStartedNote;
    };

/** How a body goes about eating. */
export interface EatOptions {
  /** On the go: all of it at once, sitting or not (`--quick`). */
  quick?: boolean;
  /** They named what to eat it with, rather than taking whatever is in reach. */
  askedWith?: boolean;
}

/** What somebody is in the middle of eating. */
export interface MealView {
  food: Stuff;
  /** *a slice of red pizza*. */
  named: string;
  /** …and after *the*. */
  noun: string;
}

/** The public surface: the eater's act. */
export interface Eating {
  /**
   * ⭐ Eat a portion of `food`: off a solid, as much as one sitting takes and
   * no more than there is; out of a served dish, a portion of what it holds
   * (the dish is kept). All or nothing: a stomach without room for the portion
   * refuses it, and nothing is lost. The first clean utensil among `utensils` is used and dirtied; eating leaves
   * crumbs on the floor, and grease on bare fingers (cleanliness D6).
   *
   * ⭐ Somebody who sits down to it eats a bite at a time ({@link sitDownTo}),
   * and it asks room for the first bite only: they may fill up partway.
   */
  eat(food: Stuff, utensils?: readonly Stuff[], opts?: EatOptions): Promise<EatOutcome>;
  /** One sitting's share of `food`, and what a sentence calls it; `null` for what is no food. */
  helpingOf(food: Stuff): Helping | null;
  /**
   * Whether this body takes `helping` a bite at a time, and has begun to; `null`
   * for one that eats it at once.
   * @hook A body that acts and can sit does (`DiningMixin`); chain `super`.
   */
  sitDownTo(helping: Helping, opts: EatOptions): EngagementStartedNote | null;
  /** What it is in the middle of eating. @hook As {@link sitDownTo}. */
  currentMeal(): MealView | null;
}

export function EatingMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class EatingMixin extends Base implements Eating {
    static _mixinName: string = "EatingMixin";

    /** `eat` is the eater's verb (vomit stays with digestion). */
    static commandContributions: CommandContributions = {
      self: ["platform/cmd/bulk/eat.yaml", "platform/cmd/crafting/season.yaml"],
    };

    /**
     * The first clean utensil offered — in kind preference order, the
     * caller's order within a kind — used (dirtied) on the way out.
     * ⭐ Cutlery READS, it never gates: none is a perfectly good way to eat.
     */
    protected claimUtensil(offered: readonly Stuff[]): UtensilKind | null {
      for (const kind of UTENSIL_KINDS) {
        for (const candidate of offered) {
          if (!MixinApi.isCutlery(candidate)) continue;
          if (candidate.getUtensilKind() !== kind) continue;
          if (!MixinApi.isServiceable(candidate)) continue;
          if (!candidate.isClaimable()) continue;
          candidate.markUsed();
          return kind;
        }
      }
      return null;
    }

    /** ⭐ (cleanliness D6) Crumbs on the floor; with the fingers, grease too. */
    protected leaveCrumbs(withCutlery: boolean): void {
      const self = this as unknown as Stuff;
      if (!MixinApi.isHygienic(self)) return;
      self.soilFrom(
        withCutlery
          ? [{ kind: DirtKinds.CRUMBS, amount: 0.05, where: 'floor' }]
          : [
              { kind: DirtKinds.CRUMBS, amount: 0.05, where: 'floor' },
              { kind: DirtKinds.GREASE, amount: 0.03, where: 'hands' },
            ],
      );
    }

    public sitDownTo(_helping: Helping, _opts: EatOptions): EngagementStartedNote | null {
      return null;
    }

    public currentMeal(): MealView | null {
      return null;
    }

    public helpingOf(food: Stuff): Helping | null {
      // ⭐ A cooked meal is a bulk blend in a claimed dish: serve from the
      // slot rather than swallowing the crockery, and EMPTY the dish — a
      // bowl you have finished is a bowl to wash.
      if (MixinApi.isBulkable(food) && food.holdsFood()) return this.outOfDish(food);
      const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
      if (!MixinApi.isTangible(food) || !material || !MixinApi.hasEdibility(material)) return null;
      // ⭐ A whole is eaten a portion at a time, cut or not; one bigger than a
      // sitting is a bite off it like any other joint.
      const whole = MixinApi.isPortioned(food) && food.getPortions() > 1 ? food : null;
      const heldKg = food.getMass().rawValue();
      const bite = new Bite(whole?.portionKg() ?? heldKg, material, 'portion');
      const portion = whole !== null && bite.kg >= whole.portionKg() ? whole : null;
      const phrase = portion?.portionPhrase() ?? food.presentationPhrase();
      const stem = phrase.bare();
      // A slice carried off is still *the slice*.
      const cut = MixinApi.isPortioned(food) ? food.getPortionNoun() : '';
      const noun = portion !== null || (cut !== '' && stem.startsWith(`${cut} of `)) ? cut : stem;
      return new Helping({
        food,
        fromDish: false,
        litres: bite.litres,
        kg: bite.kg,
        hostKg: bite.kg,
        named: phrase.indefinite(),
        noun,
        eaten: portion !== null ? phrase.indefinite() : phrase.definite(),
        foodName: portion !== null ? phrase.indefinite() : food.getPresentation(),
        gone: `There's no ${MixinApi.isPortioned(food) && whole !== null ? food.wholeWord() : noun} left.`,
        ofWhole: portion !== null,
        all: bite.kg >= heldKg,
        maker: MixinApi.isCrafted(food) ? food.getMaker() : '',
        dish: this.dishIn(food),
      });
    }

    private outOfDish(dish: Stuff): Helping | null {
      const slot = BulkableApi.slotFor(dish, undefined);
      const material: Material | null = slot?.getMaterial() ?? null;
      if (!slot || material === null) return null;
      const payload = new Freshness(slot).ingestPayload();
      // A small dish says what one sitting of it is (`portionKg`).
      const statedKg = payload?.recipeId
        ? CraftingApi.recipes().getRecipe(payload.recipeId)?.getPortionKg() ?? 0
        : 0;
      const density = material.getDensity().rawValue() || 1000;
      const sitting = statedKg > 0 ? (statedKg / density) * 1000 : METABOLIC_DEFAULTS.EAT_PORTION_LITRES;
      const there = slot.getAmount().rawValue();
      const litres = Math.min(sitting, there);
      const noun = CraftingApi.blendName(payload, material).toLowerCase() || 'food';
      const vessel = dish.presentationPhrase().bare();
      return new Helping({
        food: dish,
        fromDish: true,
        litres,
        kg: (litres * density) / 1000,
        hostKg: slot.getMassKg(),
        named: GrammarApi.phrase(`${vessel} of ${noun}`).indefinite(),
        noun,
        eaten: CraftingApi.blendAppearance(payload, material) || 'it',
        foodName: dish.getPresentation(),
        gone: `The ${vessel} is empty.`,
        ofWhole: false,
        all: litres >= there,
        maker: payload?.maker ?? '',
        dish: this.dishIn(dish),
      });
    }

    /** The dish it is to this mouth; `''` for a body with no palate. */
    private dishIn(food: Stuff): string {
      const self = this as unknown as Stuff;
      return MixinApi.isPalate(self) ? self.dishOf(food) : '';
    }

    public async eat(
      food: Stuff,
      utensils: readonly Stuff[] = [],
      opts: EatOptions = {},
    ): Promise<EatOutcome> {
      const self = this as unknown as Stuff & Metabolic;
      // ⭐ A made body runs on no food, and has no mouth for it.
      if (MixinApi.isOrganism(self) && self.isMadeBody()) return { ok: false, reason: 'not-an-eater' };
      const at = this.currentMeal();
      if (at !== null) return { ok: false, reason: 'already-eating', facts: { what: at.noun } };
      // ⭐ Under the water nothing goes in by mouth but the water (D29).
      const ingest = self.canIngest();
      if (!ingest.ok) return { ok: false, reason: 'airway', line: ingest.line };
      const roomFor = (litres: number): boolean => self.roomFor('solid') >= litres - 1e-9;
      // ⭐ The mouthful is the palate's (mind D14) — the same read `drink`
      // takes, once the body has room for it: a refusal teaches it nothing.
      const palate = MixinApi.isPalate(self) ? self : null;
      await palate?.settleMouthful(food);
      const helping = this.helpingOf(food);
      if (helping === null) return { ok: false, reason: 'not-edible' };
      // Sitting to it takes only room for the first bite; at once, for it all.
      const bites = helping.bites();
      const meal = roomFor(helping.facts.litres / bites) ? this.sitDownTo(helping, opts) : null;
      if (meal === null && !roomFor(helping.facts.litres)) return { ok: false, reason: 'too-full' };
      // The one read of it, whole: how it tastes, and what it teaches.
      const savor = palate?.takeMouthful(food) ?? null;
      // ⭐ What comes in a dish wants a spoon or a fork. Bread, a slice, a cookie
      // or an apple is held, and leaves nothing to wash, unless they ask.
      const utensil = helping.facts.fromDish || opts.askedWith ? this.claimUtensil(utensils) : null;
      // Fingers in the food: what they carry goes in with them, for whoever is next.
      if (utensil === null && MixinApi.isHygienic(self)) self.touchFood(food);
      // Read while it is still in the bowl, and after it has been tasted.
      const burnt = meal === null && palate?.scaldTongue(food) === true;
      const { eaten, foodName, fromDish, noun } = helping.facts;
      await helping.swallow(self, meal === null ? 1 : 1 / bites, meal === null);
      this.leaveCrumbs(utensil !== null);
      return {
        ok: true,
        fromDish,
        what: meal === null ? eaten : helping.facts.named,
        foodName,
        utensil,
        ...(savor && palate ? { savor, hungerHelped: palate.hungerRaises() } : {}),
        ...(burnt ? { burnt: noun } : {}),
        ...(meal === null ? {} : { meal }),
      };
    }
  };
}
