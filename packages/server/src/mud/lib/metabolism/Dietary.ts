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
 * One of seven kinds, each a set of material tags, or a food by its name or
 * the last word of it (*olives*, *hard cheese*, *cheese*). A kind is true of a
 * dish by what went INTO it: a stew with a bone in it is meat, a cake of egg
 * and flour is eggs and wheat, and a rice loaf is not wheat.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { Mixins } from '../mixin';
import type { CommandContributions } from '../../api/command';
import type Material from '../material/Material';
import type { Stuff } from '../stuff/Stuff';
import type { ActRefusal } from '../craft/ActPlan';
import type { Palate } from './Palate';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { AccessApi } from '../../api/access';
import { CommandLineApi } from '../../api/command-line';
import { CraftingApi } from '../../api/crafting';
import { GrammarApi } from '../../api/grammar';
import { MaterialApi } from '../../api/material';
import { MixinApi } from '../../api/mixin';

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
  declare(words: string): Promise<DietAnswer>;
  /** They eat `words` again. */
  withdraw(words: string): Promise<DietAnswer>;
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
  wouldDeclineDish(recipeId: string): Promise<boolean>;
}

/** One food as it was said: the word it is kept as, what says two words are one food, and where it stands already. */
interface SaidFood {
  what: string;
  key: string;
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

/** Whether `food` is what `declared` says. */
function isWhat(food: Material, declared: string): boolean {
  const kind = KINDS[declared];
  if (kind) {
    return kind.tags.some((t) => food.hasTag(t)) && (kind.but === undefined || !isWhat(food, kind.but));
  }
  return GrammarApi.nameAmong(`"${declared}"`, [{ value: food, keywords: nounsOf(food), title: '' }]).kind === 'one';
}

/** The foods `word` names, by path; none for a word no food answers to. */
async function foodsNamed(word: string): Promise<string[]> {
  const named = await MaterialApi.materials().called(word);
  return named.flatMap((m) => (MixinApi.hasEdibility(m) && isWhat(m, word) ? [m.getTemplatePath()!] : [])).sort();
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

    public async declare(words: string): Promise<DietAnswer> {
      AccessApi.requireActor(this as unknown as Stuff);
      const said = await this.saidAsList(words);
      if (!said.ok) return said;
      const what = said.foods.map((f) => f.what);
      const fresh = said.foods.filter((f) => f.at === null).map((f) => f.what);
      if (fresh.length === 0) return { ok: false, reason: 'diet-already-said', facts: { what: what[0]! } };
      if (this.declines.length + fresh.length > MOST_NAMED) return { ok: false, reason: 'diet-full' };
      this.declines = [...this.declines, ...fresh];
      return { ok: true, what };
    }

    public async withdraw(words: string): Promise<DietAnswer> {
      AccessApi.requireActor(this as unknown as Stuff);
      const said = await this.saidAsList(words);
      if (!said.ok) return said;
      const held = said.foods.filter((f) => f.at !== null);
      if (held.length === 0) return { ok: false, reason: 'diet-never-said', facts: { what: said.foods[0]!.what } };
      this.declines = this.declines.filter((_, i) => !held.some((f) => f.at === i));
      return { ok: true, what: held.map((f) => f.what) };
    }

    /** Each food in a list somebody typed, once, however many ways they named it; or the first word that is none. */
    private async saidAsList(words: string): Promise<{ ok: true; foods: SaidFood[] } | (DietAnswer & { ok: false })> {
      const named = await CommandLineApi.namesIn(words, async (word) => {
        const said = await this.saidAs(word);
        return { said, whole: said.ok };
      });
      const foods: SaidFood[] = [];
      for (const { answer } of named) {
        if (!answer.said.ok) return answer.said;
        const { said } = answer;
        if (!foods.some((f) => f.key === said.key)) foods.push(said);
      }
      return foods.length > 0 ? { ok: true, foods } : { ok: false, reason: 'no-such-food', facts: { what: words.trim() } };
    }

    /** What a word is kept as, and where in the list the same food already stands: *an olive* is *olives*. */
    private async saidAs(word: string): Promise<({ ok: true } & SaidFood) | (DietAnswer & { ok: false })> {
      const typed = GrammarApi.withoutArticle(word.replaceAll('"', '').trim()).toLowerCase();
      const kind = kindOf(typed);
      const at = (i: number): number | null => (i < 0 ? null : i);
      if (kind !== null) return { ok: true, what: kind, key: kind, at: at(this.declines.indexOf(kind)) };
      const foods = (await foodsNamed(typed)).join();
      if (foods === '') return { ok: false, reason: 'no-such-food', facts: { what: typed } };
      for (const [i, declared] of this.declines.entries()) {
        if ((await foodsNamed(declared)).join() === foods) return { ok: true, what: typed, key: foods, at: i };
      }
      return { ok: true, what: typed, key: foods, at: null };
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
    public async wouldDeclineDish(recipeId: string): Promise<boolean> {
      if (this.declines.length === 0) return false;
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
          const fillers = await MaterialApi.findByTag(wants);
          if (fillers.some((m) => this.declines.some((d) => isWhat(m, d)))) return true;
        }
      }
      return false;
    }
  }
  return DietaryMixin;
}
