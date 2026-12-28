/**
 * DietaryMixin — ⭐ **what a person says they don't eat** (food-and-drink D61):
 * meat, milk, or any one ingredient, said by them and read by whoever is in
 * the room with them, because the cook may be a friend.
 *
 * It is a statement, never a rule. The engine blocks no mouth, nothing harms
 * anybody for it, and eating the thing anyway says nothing. A cook reads it by
 * asking; an `NPC` reads its own when it chooses ({@link Dietary.wouldDecline}).
 * An animal's diet is its species' and has nothing to do with this.
 *
 * ## ⭐⭐ Who may read it
 *
 * {@link Dietary.declaredTo} answers the declarer, or a person in the same
 * place asking for themself, and refuses everybody else: never an empty
 * answer, which would say *nothing declared* of somebody who has. The one road
 * to it is the asker's own {@link Dietary.dietOf}. Nobody is told they were
 * looked up.
 *
 * ## What a word means
 *
 * One of seven kinds, each a set of material tags, or a food by its name, the
 * last word of it (*olives*, *hard cheese*, *cheese*) or what a recipe asks for it as
 * (*fruit*). The word is kept as it was typed, and compared with what is in a dish
 * when somebody reads the dish. A kind is true of a
 * dish by what went INTO it: a stew with a bone in it is meat, a cake of egg
 * and flour is eggs and wheat, and a rice loaf is not wheat.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { Mixins } from '../mixin';
import type { CommandContributions } from '../../api/command';
import Material from '../material/Material';
import type { Stuff } from '../stuff/Stuff';
import type { ActRefusal } from '../craft/ActPlan';
import type { Palate } from './Palate';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { AccessApi } from '../../api/access';
import { CraftingApi } from '../../api/crafting';
import { GrammarApi } from '../../api/grammar';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';

/**
 * The kinds a person may name, by the tags that make a substance one of them.
 * ⚠ The fat, the blood and the bones of an animal are meat to whoever eats none,
 * and what the water gives is fish and not meat. A baked thing whose making
 * nobody recorded is wheat: a record speaks for itself (`BlendLabel.parts`).
 */
const KINDS: Readonly<Record<string, { word: string; tags: readonly string[]; but?: string }>> = {
  meat: { word: 'meat', tags: ['meat', 'offal', 'animal', 'blood', 'rendered', 'suet'], but: 'fish' },
  fish: { word: 'fish', tags: ['fish', 'crab'] },
  milk: { word: 'milk', tags: ['milk', 'dairy'] },
  eggs: { word: 'egg', tags: ['egg'] },
  nuts: { word: 'nut', tags: ['nut'] },
  wheat: {
    word: 'wheat',
    tags: ['wheat', 'wheat-flour', 'bread', 'dough', 'pastry', 'cake', 'cookie', 'hardtack', 'pizza', 'sandwich'],
  },
  alcohol: { word: 'alcohol', tags: ['alcoholic'] },
};

/** A recipe slot that asks for another recipe's making. */
const RECIPE_PREFIX = 'recipe:';

/** How many foods one person may name. */
const MOST_NAMED = 16;

/** What came of saying so, or of taking it back. `what` is each of the words, as it is kept. */
export type DietAnswer =
  | { ok: true; what: readonly string[] }
  | ActRefusal<'diet-full'>
  | ActRefusal<'no-such-food' | 'diet-already-said' | 'diet-never-said', { what: string }>;

/** What somebody has said, or that they are not here to be asked. `null` for nothing said. */
export type DietReading =
  | { ok: true; declines: readonly string[] | null }
  | ActRefusal<'diet-not-here', { who: string }>;

export interface Dietary {
  /**
   * ⭐ They don't eat `words`, and say so: one food, or a list of them (`meat, milk
   * and eggs`). All of them or none, for a word no food answers to; one said
   * before is no matter when another is new.
   */
  declare(words: readonly string[]): DietAnswer;
  /** They eat `words` again. */
  withdraw(words: readonly string[]): DietAnswer;
  /**
   * ⭐⭐ What they have said, to whoever may hear it: themself, or `asker`,
   * asking for themself, in the same place. `null` for nothing said. Anybody
   * else is refused.
   */
  declaredTo(asker: Stuff): readonly string[] | null;
  /**
   * What `person` has said, as this person may ask it: here, and in the same
   * place. ⚠ `null` for somebody nobody here answers to; `called` is then the
   * word they were asked for by, and is all the refusal says.
   */
  dietOf(person: Stuff | null, called: string): DietReading;
  /** Whether this food is something they have said they don't eat. Their own to ask. */
  wouldDecline(food: Stuff): Promise<boolean>;
  /** The same of a dish nobody has made yet: what the plain one is made of. */
  wouldDeclineDish(recipeId: string): boolean;
}

/** One food as it was said: the word it is kept as, and where it stands already. */
interface SaidFood {
  what: string;
  at: number | null;
}

function placeOf(body: unknown): string | null {
  const stuff = body as Stuff;
  return MixinApi.isContainable(stuff) ? (stuff.getContainer()?.stuffId ?? null) : null;
}

/** ⭐ The reader is a person asking for themself, in the same place as whoever is asked. */
const InTheRoom = SecurityPolicies.FromMixin(Mixins.Dietary, {
  where: (caller, target, _method, args) => {
    const asker = args[0] as Stuff | undefined;
    const here = placeOf(target);
    return asker?.stuffId === (caller as Stuff).stuffId && here !== null && placeOf(caller) === here;
  },
});

/** The kind `word` names (*egg*, *eggs*), or `null`. */
function kindOf(word: string): string | null {
  const named = GrammarApi.nameAmong(
    `"${word}"`,
    Object.entries(KINDS).map(([kind, k]) => ({ value: kind, keywords: [k.word], title: kind })),
  );
  return named.kind === 'one' ? named.one : null;
}

/** ⭐ The nouns a food goes by: its name, the last word of that, and a keyword its row files it under. */
function nounsOf(food: Material): string[] {
  const name = food.getName().toLowerCase();
  const filed = food.getKeywords().filter((k) => food.hasTag(k));
  return [name, name.split(' ').at(-1)!, ...filed];
}

/** Whether `food` goes by `word`. */
function isCalled(food: Material, word: string): boolean {
  return GrammarApi.nameAmong(`"${word}"`, [{ value: food, keywords: nounsOf(food), title: '' }]).kind === 'one';
}

/** Whether `food` is what `declared` says: a kind, its own name, or what a recipe asks for it as (a lemon is a *fruit*). */
function isWhat(food: Material, declared: string): boolean {
  const kind = KINDS[declared];
  if (kind) {
    return kind.tags.some((t) => food.hasTag(t)) && (kind.but === undefined || !isWhat(food, kind.but));
  }
  return isCalled(food, declared) || food.getTags().some((t) => isSameWord(declared, t.replaceAll('-', ' ')));
}

/** Whether what a recipe asks for is, by its own word, what `declared` says. */
function asksFor(category: string, declared: string): boolean {
  const kind = KINDS[declared];
  return kind ? kind.tags.includes(category) : isSameWord(category.replaceAll('-', ' '), declared);
}

/** Whether two words are one food: *an olive* is *olives*. */
function isSameWord(a: string, b: string): boolean {
  const names = (word: string, by: string): boolean =>
    GrammarApi.nameAmong(`"${word}"`, [{ value: by, keywords: [by], title: '' }]).kind === 'one';
  return names(a, b) || names(b, a);
}

/** The foods the world has met: every one that is loaded. ⛔ Never a search of what is not. */
function foodsMet(): Material[] {
  return StuffApi.findByPathGlob<Material>('/**/idea/material/**').filter((m) => m instanceof Material && MixinApi.hasEdibility(m));
}

/** What the recipes for things to eat and drink ask for, as a person says it: *olive oil*. */
function foodsCookedWith(): string[] {
  const words = new Set<string>();
  for (const recipe of CraftingApi.recipes().allRecipes()) {
    const makes = MaterialApi.materials().peek(recipe.getOutputMaterial());
    if (recipe.getOutputApplication() === 'tangible' && (makes === null || !MixinApi.hasEdibility(makes))) continue;
    for (const asked of recipe.getInputSlots().flatMap((slot) => slot.asks)) {
      if (!asked.startsWith(RECIPE_PREFIX)) words.add(asked.replaceAll('-', ' '));
    }
  }
  return [...words];
}

/**
 * ⭐ Whether anything in the game's own memory says `word` is a food. ⛔ It loads
 * nothing and searches no store (the owner, 2026-12-28), so a food no recipe asks for
 * and nobody has met since the server started is not known here.
 */
function isKnownFood(word: string): boolean {
  return foodsMet().some((m) => isCalled(m, word)) || foodsCookedWith().some((known) => isSameWord(word, known));
}

export function DietaryMixin<TBase extends MixinConstructor<Stuff & Palate>>(Base: TBase) {
  class DietaryMixin extends Base implements Dietary {
    static _mixinName = 'DietaryMixin';

    static commandContributions: CommandContributions = { self: ['platform/cmd/social/people/diet.yaml'] };

    static fieldMeta: FieldMeta = {
      // Nobody reads it off a page either: neither what, nor that there is any.
      declines: { persistent: true, authorable: true, spoiler: 2, spoilerName: 2 },
    };

    /** The words, in the order they were said: an authored person's from their row, a player's own. */
    public declines: string[] = [];

    /** A kind is kept as this file spells it; whatever else is kept as it is written. */
    public setDeclines(value: unknown): void {
      if (!Array.isArray(value) || value.some((w) => typeof w !== 'string' || w.trim() === '')) {
        throw new TypeError(`declines: expected a list of foods, got ${JSON.stringify(value)}`);
      }
      if (value.length > MOST_NAMED) throw new RangeError(`declines: at most ${MOST_NAMED} foods, got ${value.length}`);
      this.declines = (value as string[]).map((w) => kindOf(w) ?? w);
    }

    public declare(words: readonly string[]): DietAnswer {
      AccessApi.requireActor(this as unknown as Stuff);
      const said = this.saidAsList(words);
      if (!said.ok) return said;
      const what = said.foods.map((f) => f.what);
      const fresh = said.foods.filter((f) => f.at === null).map((f) => f.what);
      if (fresh.length === 0) return { ok: false, reason: 'diet-already-said', facts: { what: what[0]! } };
      if (this.declines.length + fresh.length > MOST_NAMED) return { ok: false, reason: 'diet-full' };
      this.declines = [...this.declines, ...fresh];
      return { ok: true, what };
    }

    public withdraw(words: readonly string[]): DietAnswer {
      AccessApi.requireActor(this as unknown as Stuff);
      const said = this.saidAsList(words);
      if (!said.ok) return said;
      const held = said.foods.filter((f) => f.at !== null);
      if (held.length === 0) return { ok: false, reason: 'diet-never-said', facts: { what: said.foods[0]!.what } };
      this.declines = this.declines.filter((_, i) => !held.some((f) => f.at === i));
      return { ok: true, what: held.map((f) => f.what) };
    }

    /** Each food they named, once, however many ways they named it; or the first word that is none. */
    private saidAsList(words: readonly string[]): { ok: true; foods: SaidFood[] } | (DietAnswer & { ok: false }) {
      const foods: SaidFood[] = [];
      for (const word of words) {
        const said = this.saidAs(word);
        if (!said.ok) return said;
        if (!foods.some((f) => isSameWord(f.what, said.what))) foods.push(said);
      }
      return foods.length > 0 ? { ok: true, foods } : { ok: false, reason: 'no-such-food', facts: { what: words.join(', ') } };
    }

    /** What a word is kept as, and where in the list the same food already stands: *an olive* is *olives*. */
    private saidAs(word: string): ({ ok: true } & SaidFood) | (DietAnswer & { ok: false }) {
      const typed = GrammarApi.withoutArticle(word.trim()).toLowerCase();
      const kind = kindOf(typed);
      const at = this.declines.findIndex((d) => (kind === null ? isSameWord(typed, d) : d === kind));
      if (kind === null && at < 0 && !isKnownFood(typed)) return { ok: false, reason: 'no-such-food', facts: { what: typed } };
      return { ok: true, what: kind ?? typed, at: at < 0 ? null : at };
    }

    @CallSecurity(SecurityPolicies.AnyOf(SecurityPolicies.SelfOnly, InTheRoom))
    public declaredTo(_asker: Stuff): readonly string[] | null {
      return this.declines.length > 0 ? [...this.declines] : null;
    }

    public dietOf(person: Stuff | null, called: string): DietReading {
      // ⚠ In their own name only: no other code asks through somebody's body.
      AccessApi.requireActor(this as unknown as Stuff);
      if (person === null || !MixinApi.isDietary(person) || placeOf(person) !== placeOf(this)) {
        return { ok: false, reason: 'diet-not-here', facts: { who: called } };
      }
      return { ok: true, declines: person.declaredTo(this as unknown as Stuff) };
    }

    @CallSecurity(SecurityPolicies.SelfOnly)
    public async wouldDecline(food: Stuff): Promise<boolean> {
      if (this.declines.length === 0) return false;
      // What went into it is loaded by whoever tastes it, and nobody has yet.
      const mouth = this as unknown as Palate;
      await mouth.settleMouthful(food);
      return mouth.partsOf(food).some(({ material }) => this.declines.some((d) => isWhat(material, d)));
    }

    /** ⚠ A guess, and a careful one: a slot that any flour fills may be filled with wheat. */
    @CallSecurity(SecurityPolicies.SelfOnly)
    public wouldDeclineDish(recipeId: string): boolean {
      if (this.declines.length === 0) return false;
      const met = foodsMet();
      const asked = [recipeId];
      for (let i = 0; i < asked.length; i++) {
        for (const slot of CraftingApi.recipes().getRecipe(asked[i]!)?.getInputSlots() ?? []) {
          if (slot.isOptional()) continue;
          const wants = slot.category;
          if (wants.startsWith(RECIPE_PREFIX)) {
            const making = wants.slice(RECIPE_PREFIX.length);
            if (!asked.includes(making)) asked.push(making);
            continue;
          }
          if (this.declines.some((d) => asksFor(wants, d) || met.some((m) => m.hasTag(wants) && isWhat(m, d)))) return true;
        }
      }
      return false;
    }
  }
  return DietaryMixin;
}
