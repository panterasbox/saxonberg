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
import { Helping, type HelpingAsked, type HelpingFacts } from "./Helping";
import type Material from "../material/Material";
import { DirtKinds } from '../cleanliness/DirtKind';
import { GrammarApi } from "../../api/grammar";
import { PerceptionApi } from "../../api/perception";
import type { EngagementStartedNote } from "@saxonberg/types";

/**
 * What `eat` did — or why not. ⭐ The act is the EATER's (review: a
 * controller does input and output, and an alternate `eat` controller — or
 * a brain feeding an animal — must get the same behaviour); the verb only
 * words this.
 */
export type EatOutcome =
  | { ok: false; reason: 'not-edible' | 'not-an-eater' }
  /** `food` is what a sentence calls it: *the soup*, never the bowl. */
  | { ok: false; reason: 'too-full'; facts: { food: string } }
  /** One thing at a time; `what` is the one they are at (`DiningMixin`). */
  | { ok: false; reason: 'already-eating'; facts: { what: string } }
  /** *Three stews* are no amount of what is in a bowl; `what` is the count they said. */
  | { ok: false; reason: 'not-a-measure'; facts: { what: string } }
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
      /** ⭐ They sat down to it (`DiningMixin`): only the first bite is gone, and this says so. */
      meal?: EngagementStartedNote;
    };

/** Why nothing of it was eaten. */
export type NotEaten = Extract<EatOutcome, { ok: false }>;

/** How a body goes about eating. */
export interface EatOptions {
  /** On the go: all of it at once, sitting or not (`--quick`). */
  quick?: boolean;
  /** They named what to eat it with, rather than taking whatever is in reach: it is used, clean or not, whatever the food. */
  askedWith?: boolean;
  /** ⭐ They said how much, and it is that or nothing: a sitting's share otherwise. */
  much?: HelpingAsked;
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
   * ⭐ All of it, at once: this is the plain act, and an animal's. A person who
   * sits down to it takes it a bite at a time (`DiningMixin`).
   */
  eat(food: Stuff, utensils?: readonly Stuff[], opts?: EatOptions): Promise<EatOutcome>;
  /** One sitting's share of `food`, or as `much` as they said and there is, and what a sentence calls it; `null` for what is no food. */
  helpingOf(food: Stuff, much?: HelpingAsked): Helping | null;
  /**
   * What they would be eating of `food`, or why nothing of it goes in: the first
   * half of {@link eat}. `much` comes back when it says how much: one of a thing
   * is that thing, eaten as anybody eats one.
   */
  askFor(food: Stuff, much?: HelpingAsked): Promise<{ ok: true; helping: Helping; much?: HelpingAsked } | NotEaten>;
  /**
   * The other half: eat of it, all of it `atOnce` or the first bite of a meal.
   * Tasted once, whole, and touched, spilled and dirtied for either way.
   */
  partake(helping: Helping, utensils: readonly Stuff[], opts: EatOptions, atOnce: boolean): Promise<EatOutcome>;
}

/** What they asked for, and the room it takes: a measure of it, or what `portionsKg` weighs, and never more than there is. */
function kilosAsked(much: Exclude<HelpingAsked, { kind: 'several' }>, portionsKg: number, heldKg: number, material: Material): { kg: number; litres: number } {
  const density = material.getDensity().rawValue() || 1000;
  const weighs = much.kind === 'portions'
    ? portionsKg
    : much.measure.unit === 'g' || much.measure.unit === 'kg'
      ? much.measure.to('kg').rawValue()
      : (much.measure.to('L').rawValue() * density) / 1000;
  const kg = Math.min(weighs, heldKg);
  return { kg, litres: (kg / density) * 1000 };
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
     * One they `named` is what they eat with, a used one if no clean one
     * answers to it.
     */
    protected claimUtensil(offered: readonly Stuff[], named = false): UtensilKind | null {
      for (const settling of named ? [false, true] : [false]) {
        for (const kind of UTENSIL_KINDS) {
          for (const candidate of offered) {
            if (!MixinApi.isCutlery(candidate)) continue;
            if (candidate.getUtensilKind() !== kind) continue;
            if (!MixinApi.isServiceable(candidate)) continue;
            if (!settling && !candidate.isClaimable()) continue;
            candidate.markUsed();
            return kind;
          }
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

    /** ⭐ So many whole ones of a kind, as one helping: *three olives*. No more than there are. */
    private severalOf(food: Stuff, asked: Extract<HelpingAsked, { kind: 'several' }>): Helping | null {
      const alike = (x: Stuff): boolean =>
        x !== food &&
        x.presentationPhrase().bare() === food.presentationPhrase().bare() &&
        MixinApi.isTangible(x) && MixinApi.isTangible(food) && x.getMaterial() === food.getMaterial();
      // The one they named goes last: it is what the meal is known by.
      const self = this as unknown as Stuff;
      const kinds = [food, ...PerceptionApi.reachableAmong(self, PerceptionApi.reach(self).map((r) => r.stuff).filter(alike))];
      const units = kinds.flatMap((x) =>
        Array<Stuff>(Math.min(asked.count, MixinApi.isStackable(x) ? x.getQuantity() : 1)).fill(x));
      const pieces = units.slice(0, asked.count).reverse().flatMap((x) => {
        const mass = MixinApi.isTangible(x) ? x.getMass() : null;
        const one = mass && this.helpingOf(x, { kind: 'measure', measure: mass });
        return one ? [one] : [];
      });
      const named = this.helpingOf(food);
      if (named === null || pieces.length < 2) return named;
      const sum = (of: (f: HelpingFacts) => number): number => pieces.reduce((n, p) => n + of(p.facts), 0);
      const noun = GrammarApi.pluralize(food, food.presentationPhrase().bare());
      const said = `${GrammarApi.inWords(pieces.length)} ${noun}`;
      return new Helping(
        {
          ...named.facts,
          litres: sum((f) => f.litres),
          kg: sum((f) => f.kg),
          hostKg: sum((f) => f.hostKg),
          named: said,
          noun,
          eaten: said,
          foodName: said,
          gone: `There are no ${noun} left.`,
          ofWhole: false,
          all: true,
        },
        pieces,
      );
    }

    public helpingOf(food: Stuff, much?: HelpingAsked): Helping | null {
      if (much?.kind === 'several') return this.severalOf(food, much);
      // ⭐ A cooked meal is a bulk blend in a claimed dish: serve from the
      // slot rather than swallowing the crockery, and EMPTY the dish — a
      // bowl you have finished is a bowl to wash.
      if (MixinApi.isBulkable(food) && food.holdsFood()) return this.outOfDish(food, much);
      const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
      if (!MixinApi.isTangible(food) || !material || !MixinApi.hasEdibility(material)) return null;
      // ⭐ A whole is eaten a portion at a time, cut or not; one bigger than a
      // sitting is a bite off it like any other joint.
      const whole = MixinApi.isPortioned(food) && food.getPortions() > 1 ? food : null;
      const heldKg = food.getMass().rawValue();
      const count = much?.kind === 'portions' ? Math.min(much.count, whole?.getPortionsLeft() ?? 1) : 1;
      const bite = much
        ? kilosAsked(much, Math.min(heldKg, whole?.portionKg(count) ?? heldKg), heldKg, material)
        : new Bite(whole?.portionKg() ?? heldKg, material, 'portion');
      const measured = much?.kind === 'measure';
      const portion = whole !== null && !measured && bite.kg >= whole.portionKg(count) ? whole : null;
      const phrase = portion?.portionPhrase() ?? food.presentationPhrase();
      const stem = phrase.bare();
      const said = portion?.portionsPhrase(count) ?? phrase.indefinite();
      // A slice carried off is still *the slice*.
      const cut = MixinApi.isPortioned(food) ? food.getPortionNoun() : '';
      const one = portion !== null || (cut !== '' && stem.startsWith(`${cut} of `)) ? cut : stem;
      const noun = count > 1 ? GrammarApi.pluralize(food, one) : one;
      return new Helping({
        food,
        fromDish: false,
        litres: bite.litres,
        kg: bite.kg,
        hostKg: bite.kg,
        named: said,
        noun,
        eaten: portion !== null ? said : phrase.definite(),
        foodName: portion !== null ? said : food.getPresentation(),
        gone: `There's no ${MixinApi.isPortioned(food) && whole !== null ? food.wholeWord() : noun} left.`,
        ofWhole: portion !== null,
        all: bite.kg >= heldKg,
        maker: MixinApi.isCrafted(food) ? food.getMaker() : '',
        dish: this.dishIn(food),
      });
    }

    private outOfDish(dish: Stuff, much?: HelpingAsked): Helping | null {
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
      const litres =
        much?.kind === 'measure'
          ? (kilosAsked(much, 0, (there * density) / 1000, material).kg / density) * 1000
          : Math.min(sitting, there);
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
      const asked = await this.askFor(food, opts.much);
      return asked.ok ? this.partake(asked.helping, utensils, opts, true) : asked;
    }

    public async askFor(food: Stuff, said?: HelpingAsked): Promise<{ ok: true; helping: Helping; much?: HelpingAsked } | NotEaten> {
      const much = said?.kind === 'several' && said.count === 1 ? undefined : said;
      const self = this as unknown as Stuff & Metabolic;
      // ⭐ A made body runs on no food, and has no mouth for it.
      if (MixinApi.isOrganism(self) && self.isMadeBody()) return { ok: false, reason: 'not-an-eater' };
      // ⭐ Under the water nothing goes in by mouth but the water (D29).
      const ingest = self.canIngest();
      if (!ingest.ok) return { ok: false, reason: 'airway', line: ingest.line };
      if (much?.kind === 'several' && MixinApi.isBulkable(food) && food.holdsFood()) {
        return { ok: false, reason: 'not-a-measure', facts: { what: much.said } };
      }
      // ⭐ The mouthful is the palate's (mind D14) — the same read `drink`
      // takes, once the body has room for it: a refusal teaches it nothing.
      if (MixinApi.isPalate(self)) await self.settleMouthful(food);
      const helping = this.helpingOf(food, much);
      return helping === null ? { ok: false, reason: 'not-edible' } : { ok: true, helping, ...(much ? { much } : {}) };
    }

    public async partake(
      helping: Helping,
      utensils: readonly Stuff[],
      opts: EatOptions,
      atOnce: boolean,
    ): Promise<EatOutcome> {
      const self = this as unknown as Stuff & Metabolic;
      const share = atOnce ? 1 : 1 / helping.bites();
      const { eaten, food, foodName, fromDish, litres, named, noun } = helping.facts;
      if (self.roomFor('solid') < litres * share - 1e-9) return { ok: false, reason: 'too-full', facts: { food: `the ${noun}` } };
      // The one read of it, whole: how it tastes, and what it teaches.
      const palate = MixinApi.isPalate(self) ? self : null;
      const savor = palate?.takeMouthful(food) ?? null;
      // ⭐ What comes in a dish wants a spoon or a fork. Bread, a slice, a cookie
      // or an apple is held, and leaves nothing to wash, unless they ask.
      const utensil = fromDish || opts.askedWith ? this.claimUtensil(utensils, opts.askedWith) : null;
      // Fingers in the food: what they carry goes in with them, for whoever is next.
      if (utensil === null && MixinApi.isHygienic(self)) self.touchFood(food);
      // Read while it is still in the bowl, and after it has been tasted.
      const burnt = atOnce && palate?.scaldTongue(food) === true;
      await helping.swallow(self, share, atOnce);
      this.leaveCrumbs(utensil !== null);
      return {
        ok: true,
        fromDish,
        what: atOnce ? eaten : named,
        foodName,
        utensil,
        ...(savor && palate ? { savor, hungerHelped: palate.hungerRaises() } : {}),
        ...(burnt ? { burnt: noun } : {}),
      };
    }
  };
}
