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
import { DirtKinds } from '../cleanliness/DirtKind';


/**
 * What `eat` did — or why not. ⭐ The act is the EATER's (review: a
 * controller does input and output, and an alternate `eat` controller — or
 * a brain feeding an animal — must get the same behaviour); the verb only
 * words this.
 */
export type EatOutcome =
  | { ok: false; reason: 'not-edible' | 'too-full' }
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
    };

/** The public surface: the eater's act. */
export interface Eating {
  /**
   * ⭐ Eat a portion of `food`: off a solid, as much as one sitting takes and
   * no more than there is; out of a served dish, a portion of what it holds
   * (the dish is kept). All or nothing: a stomach without room for the portion
   * refuses it, and nothing is lost. The first clean utensil among `utensils` is used and dirtied; eating leaves
   * crumbs on the floor, and grease on bare fingers (cleanliness D6).
   */
  eat(food: Stuff, utensils?: readonly Stuff[]): Promise<EatOutcome>;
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

    public async eat(food: Stuff, utensils: readonly Stuff[] = []): Promise<EatOutcome> {
      const self = this as unknown as Stuff;
      // ⭐ Under the water nothing goes in by mouth but the water (D29).
      const body = this as unknown as Metabolic;
      const ingest = body.canIngest();
      if (!ingest.ok) return { ok: false, reason: 'airway', line: ingest.line };
      const roomFor = (litres: number): boolean => body.roomFor('solid') >= litres - 1e-9;
      // ⭐ The mouthful is the palate's (mind D14) — the same read `drink`
      // takes, once the body has room for it: a refusal teaches it nothing.
      const palate = MixinApi.isPalate(self) ? self : null;
      await palate?.settleMouthful(food);
      const mouthful = (): Pick<Extract<EatOutcome, { ok: true }>, 'savor' | 'hungerHelped'> => {
        const savor = palate?.takeMouthful(food) ?? null;
        return savor && palate ? { savor, hungerHelped: palate.hungerRaises() } : {};
      };
      // ⭐ A cooked meal is a bulk blend in a claimed dish: serve from the
      // slot rather than swallowing the crockery, and EMPTY the dish — a
      // bowl you have finished is a bowl to wash.
      if (MixinApi.isBulkable(food) && food.holdsFood()) {
        const slot = BulkableApi.slotFor(food, undefined);
        if (!slot) return { ok: false, reason: 'not-edible' };
        const material = slot.getMaterial();
        const payload = new Freshness(slot).ingestPayload();
        const what = CraftingApi.blendAppearance(payload, material) || 'it';
        // A small dish says what one sitting of it is (`portionKg`).
        const statedKg = payload?.recipeId
          ? CraftingApi.recipes().getRecipe(payload.recipeId)?.getPortionKg() ?? 0
          : 0;
        const density = material?.getDensity().rawValue() || 1000;
        const sitting = statedKg > 0 ? (statedKg / density) * 1000 : METABOLIC_DEFAULTS.EAT_PORTION_LITRES;
        const portion = Math.min(sitting, slot.getAmount().rawValue());
        if (!roomFor(portion)) return { ok: false, reason: 'too-full' };
        const wentDown = mouthful();
        BulkableApi.ingestSolid(self, material, portion, payload, slot.getMassKg());
        const utensil = this.claimUtensil(utensils);
        BulkableApi.transfer(slot, null, { kind: 'measure', litres: portion, mode: 'lenient' });
        this.leaveCrumbs(utensil !== null);
        return { ok: true, fromDish: true, what, foodName: food.getPresentation(), utensil, ...wentDown };
      }
      const material = MixinApi.isTangible(food) ? food.getMaterial() : null;
      if (!MixinApi.isTangible(food) || !material || !MixinApi.hasEdibility(material)) {
        return { ok: false, reason: 'not-edible' };
      }
      // ⭐ A whole is eaten a portion at a time, cut or not; one bigger than a
      // sitting is a bite off it like any other joint.
      const whole = MixinApi.isPortioned(food) && food.getPortions() > 1 ? food : null;
      const bite = new Bite(whole?.portionKg() ?? food.getMass().rawValue(), material, 'portion');
      if (!roomFor(bite.litres)) return { ok: false, reason: 'too-full' };
      const wentDown = mouthful();
      // The food synthesizes its own payload (`Fresh.ingestPayload`) — the
      // same answer for every mouth. ⭐ The bite is its own host: what it
      // poisons with is its share, so the loaf's whole dose is met once,
      // however many bites it takes.
      const payload = MixinApi.isFresh(food) ? food.ingestPayload() : null;
      BulkableApi.ingestSolid(self, material, bite.litres, payload, bite.kg);
      const utensil = this.claimUtensil(utensils);
      this.leaveCrumbs(utensil !== null);
      const portion = whole !== null && bite.kg >= whole.portionKg() ? whole.portionPhrase().indefinite() : null;
      const what = portion ?? food.presentationPhrase().definite();
      const foodName = portion ?? food.getPresentation();
      await food.takeBite(bite.kg);
      return { ok: true, fromDish: false, what, foodName, utensil, ...wentDown };
    }
  };
}
