/**
 * ⭐⭐ What a person says they don't eat (food-and-drink D61): every approved
 * line; what a word covers in a dish somebody made; and who may read it. ⛔ The
 * declarer, or a person in the same place asking for themself. Anybody else is
 * refused and never answered empty, the refusal says only what was typed, and
 * whoever is looked up hears nothing of it.
 */
import '../../../../test-bootstrap';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import YAML from 'yaml';
import type { MessageFrame } from '@saxonberg/types';
import { Character } from '../../character/Character';
import DietController from '../../../platform/idea/cmd/social/people/diet/DietController';
import DietAddController from '../../../platform/idea/cmd/social/people/diet/DietAddController';
import DietRemoveController from '../../../platform/idea/cmd/social/people/diet/DietRemoveController';
import Provision from '../../../platform/thing/Provision';
import SolidFood from '../../../platform/idea/material/SolidFood';
import ElementalMetal from '../../../platform/idea/material/ElementalMetal';
import Location from '../../place/Location';
import { Recipe } from '../../craft/Recipe';
import { Template } from '../../stuff/Template';
import type Material from '../../material/Material';
import type { Stuff } from '../../stuff/Stuff';
import { CommandApi, type CommandContext, type CommandModel } from '../../../api/command';
import { ContainmentApi } from '../../../api/containment';
import { CraftingApi } from '../../../api/crafting';
import { MaterialApi } from '../../../api/material';
import { MqlApi } from '../../../api/mql';
import { NarrativeApi } from '../../../api/narrative';
import { StuffApi } from '../../../api/stuff';
import { TestHarnessApi } from '../../../api/test-harness';
import { typed } from '../../command/__tests__/typed-line';
import { CommandDefinition } from '../../command/CommandDefinition';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { installFoodReasons } from '../../craft/__tests__/place-setting-fixtures';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';

class Person extends Character {
  public heard: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.heard.push(frame as MessageFrame);
  }
}

let seq = 0;
let searched: { mock: { calls: unknown[] } };
let kitchen: Location;
let yard: Location;
let me: Person;
let iffy: Person;

function food(name: string, tags: string[], keywords: string[] = [name]): Material {
  return makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName(name);
    m.setTags(['food', ...tags]);
    m.setKeywords(keywords);
    return m;
  }, `/test/diet/idea/material/${name.replaceAll(' ', '-')}`) as unknown as Material;
}
function person(name: string, where: Location): Person {
  const p = makeStuffAtPath(() => new Person(), `/test/diet/agent/${name}-${seq++}`) as Person;
  vi.spyOn(p, 'describeFor').mockReturnValue(name);
  ContainmentApi.move(p as never, where as never);
  return p;
}
async function run(
  who: Person,
  C: new () => DietController | DietAddController | DietRemoveController,
  model: Record<string, unknown> = {},
): Promise<string> {
  who.heard = [];
  const c: CommandContext = CommandApi.createCommandContext({
    commandGiver: who as never, location: null as never, commandText: 'diet', executionId: 't', commandId: 't', verb: 'diet',
    command: CommandDefinition.fromYaml('verbs: [diet]\ncontroller: x\ndescription: d\n', '<test>'),
  });
  await TestHarnessApi.actAs(who, () => makeStuff(() => new C()).execute(model as CommandModel as never, c));
  const no = c.getNotes().find((n) => n.kind === 'refused') as { reason: string; facts?: Record<string, unknown> } | undefined;
  if (no) {
    refusal = no;
    return plain((await CommandApi.wordReason(no.reason, no.facts ?? {}))!.line.toString());
  }
  expect(who.heard).toHaveLength(1);
  return plain(String(who.heard[0]!.body));
}
let refusal: unknown;
const plain = (body: string): string =>
  body.replace(/<[^>]+>/g, '').replaceAll('&quot;', '"').replaceAll('&apos;', "'").trim();
/** What the shipped view binds of the line. */
async function bound(line: string, who: Person): Promise<Record<string, unknown>> {
  const got = await typed(line, 'platform/content/platform/cmd/social/people/diet.yaml', who, kitchen);
  if (!got.ok) throw new Error(got.why);
  return got.model;
}
const add = async (what: string, who = me): Promise<string> => run(who, DietAddController, await bound(`diet add ${what}`, who));
const remove = async (what: string, who = me): Promise<string> => run(who, DietRemoveController, await bound(`diet remove ${what}`, who));
const diet = (of?: Stuff | null, raw = ''): Promise<string> =>
  run(me, DietController, of === undefined ? {} : { person: { stuff: of, raw } });
const as = <T,>(who: Person, fn: () => T): T => TestHarnessApi.actAs(who, fn);

beforeEach(() => {
  StuffApi.clearAll();
  installV1QuantityMarshallers();
  installFoodReasons();
  food('stew meat', ['meat', 'raw'], ['stew', 'meat', 'cuts']);
  food('fish flesh', ['meat', 'fish', 'raw'], ['fish', 'fillet']);
  food('lard', ['fat', 'rendered'], ['lard', 'fat']);
  food('egg', ['egg']);
  food('wheat flour', ['flour', 'wheat-flour'], ['flour', 'wheat', 'meal']);
  food('rice flour', ['flour', 'rice-flour'], ['flour', 'rice']);
  food('olive', ['produce', 'olive']);
  food('pork loin', ['meat', 'pork'], ['loin', 'pork']);
  food('hard cheese', ['dairy', 'cheese', 'hard-cheese'], ['cheese', 'hard cheese']);
  food('soft cheese', ['dairy', 'cheese', 'soft-cheese'], ['cheese', 'soft cheese']);
  food('bread', ['bread', 'baking'], ['bread', 'loaf']);
  makeStuffAtPath(() => {
    const m = new ElementalMetal();
    m.setName('iron');
    m.setKeywords(['iron']);
    return m;
  }, '/test/diet/idea/material/iron');
  // The one cookbook: a pickle asks for a thing nobody here has met.
  makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  const cooked = (id: string, category: string, outputApplication: string): Recipe =>
    Recipe.fromData({ outputTemplate: '/x', outputApplication, inputSlots: [{ slot: 'in', category, kind: 'item' }] } as never, `/test/diet/recipes/${id}`);
  vi.spyOn(RecipeCatalogue.prototype, 'allRecipes').mockReturnValue([cooked('pickle', 'brined-cucumber', 'edible'), cooked('nail', 'iron-bar', 'tangible')]);
  // ⛔ Nothing a person types is ever a question to the store.
  searched = vi.spyOn(Template, 'findByPathInfix').mockResolvedValue([]);
  kitchen = makeStuffAtPath(() => new Location(), '/test/diet/place/kitchen');
  yard = makeStuffAtPath(() => new Location(), '/test/diet/place/yard');
  me = person('Wren', kitchen);
  iffy = person('Iffy', kitchen);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the lines', () => {
  it('⭐ said, read back, and taken back', async () => {
    expect(await diet()).toBe("You haven't said there's anything you don't eat.");
    expect(await add('meat')).toBe("You don't eat meat. Anyone with you can see that.");
    expect(await add('milk')).toBe("You don't eat milk. Anyone with you can see that.");
    expect(await diet()).toBe("You don't eat meat or milk.");
    await add('olives');
    expect(await diet()).toBe("You don't eat meat, milk or olives.");
    expect(await add('meat')).toBe("You've already said so.");
    expect(await remove('meat')).toBe('You eat meat again.');
    expect(await remove('meat')).toBe("You never said you didn't eat meat.");
    expect(await add('florb')).toBe('There\'s no food called "florb".');
    expect(await add('iron')).toBe('There\'s no food called "iron".');
  });

  it('⭐⭐ several at once (R24): commas, *and*, or both', async () => {
    expect(await add('meat, milk and eggs')).toBe("You don't eat meat, milk or eggs. Anyone with you can see that.");
    // One said already is no matter while another is new; all of them is the shipped line.
    expect(await add('meat and nuts')).toBe("You don't eat meat or nuts. Anyone with you can see that.");
    expect(await add('meat and milk')).toBe("You've already said so.");
    expect(await add('fish, florb and wheat')).toBe('There\'s no food called "florb".');
    expect(me.declines).toEqual(['meat', 'milk', 'eggs', 'nuts']);
    expect(await remove('meat, fish and nuts')).toBe('You eat meat and nuts again.');
    expect(await add('"hard cheese", olives')).toBe("You don't eat hard cheese or olives. Anyone with you can see that.");
    expect(await remove('olives and "hard cheese"')).toBe('You eat olives and hard cheese again.');
    expect(await remove('milk and florb')).toBe('There\'s no food called "florb".');
    expect(await remove('fish and wheat')).toBe("You never said you didn't eat fish.");
    expect(me.declines).toEqual(['milk', 'eggs']);
  });

  it('⭐ sixteen, and a list that would pass it adds none', async () => {
    me.declines = Array.from({ length: 15 }, (_, i) => `food ${i}`);
    expect(await add('meat and milk')).toBe("You've named sixteen already. Take one off first.");
    expect(me.declines).toHaveLength(15);
    await add('meat');
    expect(await add('milk')).toBe("You've named sixteen already. Take one off first.");
    expect(await add('meat')).toBe("You've already said so.");
    expect(() => me.setDeclines(Array(17).fill('x'))).toThrow(RangeError);
  });

  it('one food is one food, however it is said', async () => {
    await add('an egg');
    expect(await diet()).toBe("You don't eat eggs.");
    expect(await add('Eggs')).toBe("You've already said so.");
    await add('olive');
    expect(await add('olives')).toBe("You've already said so.");
    expect(await remove('olives')).toBe('You eat olives again.');
  });

  it('⭐ a word is known by what is in memory, and the store is never asked', async () => {
    expect(await add('"brined cucumbers"')).toBe("You don't eat brined cucumbers. Anyone with you can see that.");
    expect(await add('"iron bar"')).toBe('There\'s no food called "iron bar".');
    // A tag is no food's name, though a dish is read by it once it is said.
    expect(await add('raw')).toBe('There\'s no food called "raw".');
    expect(searched.mock.calls).toEqual([]);
  });

  it('another person’s', async () => {
    expect(await diet(iffy, 'iffy')).toBe("Iffy hasn't said.");
    await add('meat', iffy);
    expect(await diet(iffy, 'iffy')).toBe("Iffy doesn't eat meat.");
    expect(await diet(me, 'me')).toBe("You haven't said there's anything you don't eat.");
    expect(await diet(null, 'iffy')).toBe("Iffy isn't here.");
  });
});

describe('⭐⭐ who may read it', () => {
  beforeEach(async () => {
    await add('meat', iffy);
    await add('olives', iffy);
    ContainmentApi.move(iffy as never, yard as never);
    iffy.heard = [];
  });

  it('⛔ from another room it is refused, and the refusal says what was typed and nothing of theirs', async () => {
    expect(await diet(iffy, 'iffy')).toBe("Iffy isn't here.");
    const said = JSON.stringify([refusal, me.heard]);
    for (const hidden of [iffy.stuffId, iffy.getIdentityPath()!, 'meat', 'olives']) expect(said).not.toContain(hidden);
  });

  it('⛔ the read itself refuses: from another room, for somebody else, or by no person at all; never empty', () => {
    expect(() => as(me, () => iffy.declaredTo(me))).toThrow(/declaredTo/);
    expect(() => iffy.declaredTo(me)).toThrow(/declaredTo/);
    ContainmentApi.move(iffy as never, kitchen as never);
    // Beside them, and still not through somebody else's mouth.
    expect(() => iffy.declaredTo(me)).toThrow(/declaredTo/);
    expect(() => as(me, () => iffy.dietOf(iffy, ''))).toThrow();
    expect(as(me, () => me.dietOf(iffy, ''))).toEqual({ ok: true, declines: ['meat', 'olives'] });
  });

  it('⛔ whether they would decline a food is theirs to ask, or it could be read a food at a time', async () => {
    const ham = makeStuff(() => new Provision());
    expect(() => iffy.wouldDecline(ham)).toThrow(/wouldDecline/);
    expect(() => iffy.wouldDeclineDish('stew')).toThrow(/wouldDeclineDish/);
  });

  it('⛔ nobody else may say it for them', () => {
    expect(() => as(me, () => iffy.declare(['milk']))).toThrow();
    expect(() => as(me, () => iffy.withdraw(['meat']))).toThrow();
  });

  it('nobody is told: not them, not the room, and no beat', async () => {
    ContainmentApi.move(iffy as never, kitchen as never);
    const other = person('Bev', kitchen);
    const beats = vi.spyOn(NarrativeApi, 'occurred');
    await diet(iffy, 'iffy');
    await add('milk');
    expect([iffy.heard, other.heard]).toEqual([[], []]);
    expect(beats).not.toHaveBeenCalled();
    expect(JSON.stringify(me.heard)).not.toContain('olives');
  });

  it('a query cannot ask it', () => {
    ContainmentApi.move(iffy as never, kitchen as never);
    for (const q of ['~peers:[prop.declines]', '~peers:[has prop.declines]', '~peers:[declines = "meat"]']) {
      let found: Stuff[] = [];
      try {
        found = MqlApi.resolveMany(q, { commandGiver: me as never, scope: '~peers' }).stuff;
      } catch {
        // Not a question it takes at all: as good.
      }
      expect(found, q).toEqual([]);
    }
  });

  it('nor a page: the field is a spoiler, name and all', () => {
    let found: { spoiler?: number; spoilerName?: number } | undefined;
    for (let c: unknown = Character; typeof c === 'function' && !found; c = Object.getPrototypeOf(c)) {
      found = (Object.hasOwn(c, 'fieldMeta') ? (c as unknown as { fieldMeta: Record<string, never> }).fieldMeta : {})['declines'];
    }
    expect(found).toMatchObject({ persistent: true, spoiler: 2, spoilerName: 2 });
  });
});

describe('⭐ a kind is true of a dish by what went into it', () => {
  const M = '/test/diet/idea/material/';
  async function declines(word: string, substance: string, ...parts: string[]): Promise<boolean> {
    const p = person('Ash', kitchen);
    await as(p, () => p.declare([word]));
    const dish = makeStuff(() => new Provision());
    dish.setMaterial(StuffApi.findByTemplatePath<Material>(M + substance)!);
    dish.setMakeup(parts.map((x) => ({ materialPath: M + x, fraction: 1 / parts.length })));
    // Their own to ask, so asked as they ask it.
    return as(p, () => (p as unknown as { asks(f: Stuff): Promise<boolean> }).asks(dish));
  }
  beforeEach(() => {
    (Person.prototype as unknown as { asks(f: Stuff): Promise<boolean> }).asks = function (this: Person, f: Stuff) {
      return this.wouldDecline(f);
    };
  });

  it.each([
    ['meat', 'bread', ['wheat-flour', 'stew-meat'], true],
    ['meat', 'bread', ['wheat-flour', 'lard'], true],
    ['meat', 'bread', ['wheat-flour', 'egg'], false],
    ['meat', 'fish-flesh', [], false],
    ['fish', 'fish-flesh', [], true],
    ['eggs', 'bread', ['wheat-flour', 'egg'], true],
    ['wheat', 'bread', ['wheat-flour', 'egg'], true],
    ['wheat', 'bread', ['rice-flour', 'egg'], false],
    ['wheat', 'bread', [], true],
    ['milk', 'bread', ['wheat-flour', 'hard-cheese'], true],
    ['cheese', 'soft-cheese', [], true],
    ['pork', 'bread', ['pork-loin'], true],
    ['pork', 'bread', ['stew-meat'], false],
    ['olives', 'bread', ['olive', 'wheat-flour'], true],
  ])('%s · a %s of %j: %s', async (word, substance, parts, is) => {
    expect(await declines(word, substance, ...parts)).toBe(is);
  });

  it('a dish nobody has made yet, by what the plain one asks for, and what its sauce does', async () => {
    const recipes = makeStuff(() => new RecipeCatalogue());
    const row = (recipeId: string, inputSlots: unknown[]): Recipe =>
      Recipe.fromData({ recipeId, name: recipeId, keywords: [recipeId], outputTemplate: '/x', inputSlots } as never, `/test/diet/recipes/${recipeId}`);
    const all: Record<string, Recipe> = {
      pie: row('pie', [{ slot: 'filling', category: 'recipe:gravy', minGrade: 'poor', kind: 'bulk', measureL: 0.1 }, { slot: 'topping', category: 'cheese', minGrade: 'poor', kind: 'item', optional: true }]),
      gravy: row('gravy', [{ slot: 'fat', category: 'rendered', minGrade: 'poor', kind: 'item' }]),
    };
    vi.spyOn(CraftingApi, 'recipes').mockReturnValue(recipes);
    vi.spyOn(recipes, 'getRecipe').mockImplementation((id) => all[id] ?? null);
    (Person.prototype as unknown as { asksOf(d: string): boolean }).asksOf = function (this: Person, d: string) {
      return this.wouldDeclineDish(d);
    };
    const asks = (): boolean => as(me, () => (me as unknown as { asksOf(d: string): boolean }).asksOf('pie'));
    expect(await asks()).toBe(false);
    await add('cheese');
    expect(await asks()).toBe(false);
    await add('meat');
    expect(await asks()).toBe(true);
  });
});

describe('⭐ the shipped larder', () => {
  interface Row { extends?: string; abstract?: boolean; data?: { name?: string; tags?: string[]; keywords?: string[] } }
  const rows = new Map<string, Row>();
  const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));
  for (const pack of readdirSync(CONTENT)) {
    const root = `${CONTENT}${pack}/content/`;
    if (!existsSync(root)) continue;
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!file.includes('/idea/material/') || !file.endsWith('.yaml')) continue;
      rows.set(`/${file.slice(0, -'.yaml'.length)}`, YAML.parse(readFileSync(root + file, 'utf8')) as Row);
    }
  }
  const whole = (path: string): NonNullable<Row['data']> => {
    const row = rows.get(path);
    return row ? { ...(row.extends ? whole(row.extends) : {}), ...row.data } : {};
  };

  it.each([
    ['meat', ['lard', 'tallow', 'sausage', 'pork loin', 'black pudding', 'blood', 'whale meat', 'casing'], ['egg', 'fish', 'fish flesh', 'crab meat', 'butter', 'olive oil', 'mushroom', 'honey']],
    ['fish', ['fish', 'fish flesh', 'crab meat'], ['whale meat', 'loin']],
    ['milk', ['milk', "goat's milk", 'butter', 'hard cheese', 'whey'], ['egg', 'bread', 'olive oil']],
    ['eggs', ['egg'], ['chicken breast']],
    ['nuts', ['almonds', 'hazelnuts'], ['sesame seed']],
    ['wheat', ['wheat flour', 'wheat grain', 'bread', 'dough'], ['rice flour', 'cornmeal', 'oatmeal']],
    ['alcohol', ['red wine', 'ale', 'house gin'], ['ginger beer', 'grapefruit juice']],
  ])('%s', async (kind, are, not) => {
    const said = person('Ash', kitchen);
    await as(said, () => said.declare([kind]));
    const byName = new Map([...rows].filter(([, r]) => !r.abstract).map(([path]) => [whole(path).name, whole(path)] as const));
    const asks = async (name: string): Promise<boolean> => {
      const row = byName.get(name);
      expect(row, `no material is called ${name}`).toBeDefined();
      const material = makeStuff(() => {
        const m = new SolidFood();
        m.setName(name);
        m.setTags(row!.tags ?? []);
        return m;
      }) as unknown as Material;
      vi.spyOn(said, 'partsOf').mockReturnValue([{ material, fraction: 1 }]);
      const dish = makeStuff(() => new Provision());
      return as(said, () => (said as unknown as { asks(f: Stuff): Promise<boolean> }).asks(dish));
    };
    (Person.prototype as unknown as { asks(f: Stuff): Promise<boolean> }).asks = function (this: Person, f: Stuff) {
      return this.wouldDecline(f);
    };
    for (const name of are) expect(await asks(name), `${name} is ${kind}`).toBe(true);
    for (const name of not) expect(await asks(name), `${name} is no ${kind}`).toBe(false);
  });
});

describe('a row', () => {
  it('states words, and a kind however it is spelled', () => {
    me.setDeclines(['egg', 'olives']);
    expect(me.declines).toEqual(['eggs', 'olives']);
    expect(() => me.setDeclines('meat')).toThrow(/a list of foods/);
  });
});
