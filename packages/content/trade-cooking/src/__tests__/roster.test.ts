/**
 * ⭐ **The cooking roster, every line** (AC12) — fourteen recipes across
 * the whole grid, resolved through the real `CraftingApi.craft` path over
 * the SHIPPED rows, in a kitchen stocked from the trades that actually
 * supply one.
 *
 * The spine the suite exists to prove is the three-media root vegetable:
 * the SAME two roots come out **boiled** (373 K, in water), **roasted**
 * (430 K, dry) and **pan-fried** (440 K, in fat) as three different dishes
 * in three different vessels — and nothing in the engine knows the words
 * "boil", "roast" or "fry". Water stops at its boiling point and a fat
 * stops at its smoke point; that is the whole method vocabulary.
 *
 * And the margin: `crisp-fried-cutlet` wants 470 K, which tallow (478)
 * carries and olive oil (463) does not.
 */

import { type AromaData } from '@saxonberg/server/mud/lib/perception/Aroma';
import '@saxonberg/server/test-bootstrap';
import { chargeHot } from '@saxonberg/server/mud/lib/fire/__tests__/burner-fuel';
import type { Burner } from '@saxonberg/server/mud/lib/fire/Burner';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';
import {
  makeStuff,
  makeStuffAtPath,
} from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installRecordTestDb } from '@saxonberg/server/mud/lib/persistence/__tests__/record-test-db';
import { installSensations } from '@saxonberg/server/mud/lib/perception/__tests__/sensation-fixtures';
import { Collections } from '@saxonberg/server/mud/lib/persistence/Collections';
import { CraftingApi, type CraftRequest } from '@saxonberg/server/mud/api/crafting';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ModuleApi } from '@saxonberg/server/mud/api/module';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { BulkableApi } from '@saxonberg/server/mud/api/bulk';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { TemplatePaths } from '@saxonberg/server/mud/lib/paths';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import Biome from '@saxonberg/server/mud/lib/biome/Biome';
import { Reserve } from '@saxonberg/server/mud/lib/reserve/Reserved';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { StoredDocument } from '@saxonberg/server/mud/lib/document/StoredDocument';
import {
  ContainerMixin,
  type Container,
} from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { ThermalMixin } from '@saxonberg/server/mud/lib/thermal/Thermal';
import { EmployedMixin } from '@saxonberg/server/mud/lib/employment/Employed';
import Material from '@saxonberg/server/mud/lib/material/Material';
import WorldClockRegistry from '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import RecipeCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/RecipeCatalogue';
import Oven from '@saxonberg/server/mud/platform/thing/Oven';
import CookPot from '../thing/CookPot';
import { BlendIdentity } from '@saxonberg/server/mud/lib/craft/BlendIdentity';
import { Freshness } from '@saxonberg/server/mud/lib/material/Freshness';
import { PerceptionApi } from '@saxonberg/server/mud/api/perception';

const ROOT = '/trade/cooking';
const CONTENT = fileURLToPath(new URL('../../../', import.meta.url)); // packages/content/
const COOK_SRC = fileURLToPath(new URL('../', import.meta.url));

/** Every shipped recipe in the trade — the roster this suite must cook. */
const ROSTER = [
  // wet — the medium caps at water's boiling point
  'boiled-roots',
  'root-mash',
  'hearty-stew',
  'stewed-orchard-fruit',
  'clear-broth',
  'simple-syrup',
  // dry — the fire reaches the food, so browning is possible
  'toasted-ration',
  'roasted-roots',
  'hearth-roast',
  'fine-roast',
  // the fat chain: make a fat, then cook in it
  'render-tallow',
  'press-olive-oil',
  'pan-fried-roots',
  'crisp-fried-cutlet',
  // the (heat × hold) pair — the same act at two extremes
  'seared-cut',
  'warmed-through',
];

type Row = {
  path: string;
  class: string;
  data: Record<string, unknown>;
};

function yamlDir(pack: string, dir: string, prefix: string): Row[] {
  const abs = join(CONTENT, pack, 'content', dir);
  if (!existsSync(abs)) return [];
  const out: Row[] = [];
  for (const f of readdirSync(abs).sort()) {
    if (!f.endsWith('.yaml')) continue;
    const raw = YAML.parse(readFileSync(join(abs, f), 'utf8')) as Row;
    out.push({ ...raw, path: `${prefix}/${f.replace(/\.yaml$/, '')}` });
  }
  return out;
}

/** Every row the cuisine pack ships, at the path it ships at. */
function cuisineRows(): Row[] {
  const at = join(CONTENT, 'cuisine', 'content', 'goods');
  return (readdirSync(at, { recursive: true }) as string[])
    .filter((d) => !d.endsWith('.yaml'))
    .flatMap((d) => yamlDir('cuisine', `goods/${d}`, `/goods/${d}`))
    // Bread and dough, which cake and noodles extend, are the baking trade's; sugar, in the syrup, is the sugar trade's.
    .concat(...['food', 'food/dough', 'kind'].map((d) => yamlDir('trade-baking', `stuff/idea/material/${d}`, `/stuff/idea/material/${d}`)))
    .concat(yamlDir('trade-sugar', 'trade/sugar/idea/material', '/trade/sugar/idea/material').filter((r) => r.path.endsWith('/sugar')))
    .concat(yamlDir('trade-sugar', 'trade/sugar/thing', '/trade/sugar/thing').filter((r) => r.path.endsWith('/sugar-sack')));
}

function recipeDocs(): StoredDocument[] {
  return [...recipesOf('trade-cooking', '/trade-cooking'), ...recipesOf('cuisine', '/goods/cuisine')];
}

function recipesOf(pack: string, root: string): StoredDocument[] {
  const abs = join(CONTENT, pack, 'content', 'recipes');
  // Recursive: butchery's recipes sit in their discipline folder (row-folders W3).
  return (readdirSync(abs, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => {
      const data = YAML.parse(readFileSync(join(abs, f), 'utf8')) as Record<
        string,
        unknown
      >;
      return {
        getPath: () => `${root}/recipes/${f.replace(/\.yaml$/, '')}`,
        getData: () => data,
        getKind: () => 'recipe',
      } as unknown as StoredDocument;
    });
}

function contentRows(): Row[] {
  const rows: Row[] = [
    ...cuisineRows(),
    ...yamlDir('platform', 'platform/idea/persistence', '/platform/idea/persistence'),
    // ⚠⚠ The template applier's own row, read EXPLICITLY. It lived in
    // `platform/idea/persistence/` until 2026-10-01 and this list picked
    // it up by globbing that directory; `TemplateApplier` is flat at
    // `platform/idea/` now (the directory holds the two marshallers,
    // which are persistence-shaped — the applier is not). A glob over the
    // old directory silently stopped finding it, and the failure is
    // `Template not found: /platform/idea/TemplateApplier` from inside
    // the first clone — which is to say, every clone in the suite.
    ...yamlDir('platform', 'platform/idea', '/platform/idea').filter(
      (r) => r.path === '/platform/idea/TemplateApplier',
    ),
    ...yamlDir(
      'platform',
      'platform/idea/persistence/QuantityMarshaller',
      '/platform/idea/persistence/QuantityMarshaller',
    ),
    ...yamlDir(
      'platform',
      'platform/idea/persistence/QuantityMarshaller/compound',
      '/platform/idea/persistence/QuantityMarshaller/compound',
    ),
    ...yamlDir('platform', 'platform/idea/material', '/platform/idea/material'),
    ...yamlDir('base-library', 'stuff/idea/material/bulk', '/stuff/idea/material/bulk'),
    ...yamlDir('base-library', 'stuff/idea/material/food', '/stuff/idea/material/food'),
    ...yamlDir('base-library', 'stuff/idea/material/food/meat', '/stuff/idea/material/food/meat'),
    // The salt and the two ashes left food/ and organic/ for mineral/ (row-folders W9); only they —
    // mineral/'s potash rows would want the potash pack's cleanser documents.
    ...yamlDir('base-library', 'stuff/idea/material/mineral', '/stuff/idea/material/mineral').filter((r) =>
      ['salt', 'ash', 'spent-ash'].some((leaf) => r.path.endsWith(`/${leaf}`)),
    ),
    ...yamlDir('base-library', 'stuff/idea/material/gas', '/stuff/idea/material/gas'),
    ...yamlDir('base-library', 'stuff/idea/material/rock', '/stuff/idea/material/rock'),
    ...yamlDir('base-library', 'stuff/idea/material/rock/kind', '/stuff/idea/material/rock/kind'),
    ...yamlDir('base-library', 'stuff/idea/material/ceramic', '/stuff/idea/material/ceramic'),
    ...yamlDir('base-library', 'stuff/idea/material/glass', '/stuff/idea/material/glass'),
    ...yamlDir('base-library', 'stuff/idea/material/element', '/stuff/idea/material/element'),
    ...yamlDir('base-library', 'stuff/idea/material/alloy', '/stuff/idea/material/alloy'),
    ...yamlDir('base-library', 'stuff/idea/material/organic', '/stuff/idea/material/organic'),
    ...yamlDir('base-library', 'stuff/idea/material/wood', '/stuff/idea/material/wood'),
    // ⭐ The material kinds those rows extend (idea-rows W4: the water, the
    // cereal, the dairy, the animal fat, the wood …) — a row's chain loads
    // from the same store, so the store carries every kind.
    ...yamlDir('base-library', 'stuff/idea/material/kind', '/stuff/idea/material/kind'),
    // The sacks' jute — a constituent, loaded with the sack from the
    // content store (load-on-use door a), so the store carries the row.
    ...yamlDir('base-library', 'stuff/idea/material/textile', '/stuff/idea/material/textile'),
    // ⭐ The `sack` kind every pantry sack extends (thing-rows W4), and the
    // `glazed-ware` kind the bowls, dishes and crocks extend (W9).
    ...yamlDir('generic-objects', 'stuff/thing/kind', '/stuff/thing/kind').filter(
      (r) => r.path === '/stuff/thing/kind/sack' || r.path === '/stuff/thing/kind/glazed-ware',
    ),
    ...yamlDir('generic-objects', 'stuff/thing/items', '/stuff/thing/items'),
    ...yamlDir('generic-objects', 'stuff/thing/cutlery', '/stuff/thing/cutlery'),
    ...yamlDir('generic-objects', 'stuff/thing/fixture', '/stuff/thing/fixture'),
    // The fixtures' family folders (row-folders W4).
    ...['fitting', 'furniture', 'water-fixture'].flatMap((f) =>
      yamlDir('generic-objects', `stuff/thing/fixture/${f}`, `/stuff/thing/fixture/${f}`),
    ),
    ...yamlDir('trade-farming', 'trade/farming/idea/material', '/trade/farming/idea/material'),
    ...yamlDir('trade-farming', 'trade/farming/idea/material/kind', '/trade/farming/idea/material/kind'),
    ...yamlDir('trade-farming', 'trade/farming/thing', '/trade/farming/thing'),
    ...['provision', 'crate'].flatMap((f) =>
      yamlDir('trade-farming', `trade/farming/thing/${f}`, `/trade/farming/thing/${f}`),
    ),
    // ⭐ The ranching rows the fat chain starts from. `render-tallow`
    // takes SUET now (carcass chain D3) — it used to take `category: meat`
    // and render tallow out of the stew meat, which is the one thing on a
    // carcass you actually want to eat.
    ...yamlDir('trade-ranching', 'trade/ranching/thing', '/trade/ranching/thing'),
    ...yamlDir('trade-ranching', 'stuff/idea/material/food', '/stuff/idea/material/food'),
    // The ranching fats sit in organic/ (row-folders W9: a fat is a Lipid, not a Food).
    ...yamlDir(
      'trade-ranching',
      'stuff/idea/material/organic',
      '/stuff/idea/material/organic',
    ),
    ...yamlDir('trade-cooking', 'trade/cooking/idea/material', `${ROOT}/idea/material`),
    ...yamlDir('trade-cooking', 'trade/cooking/thing', `${ROOT}/thing`),
    ...['cut', 'provision', 'package', 'cookware', 'kind'].flatMap((f) =>
      yamlDir('trade-cooking', `trade/cooking/thing/${f}`, `${ROOT}/thing/${f}`),
    ),
  ];
  // Placed by hand here, never by the sweep.
  for (const r of rows) {
    if (r.data && 'container' in r.data) delete r.data.container;
  }
  return rows;
}

class TestKitchen extends ContainerMixin(Idea) {
  static _mixinName = 'TestKitchenRoster';
}
class TestCook extends EmployedMixin(
  ThermalMixin(ContainerMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'TestCookRoster';
}

let kitchen: Stuff & Container;
let cook: TestCook;
const now = 1000;

const slot = (o: Stuff) => BulkableApi.slotFor(o, undefined)!;
const litres = (o: Stuff) => slot(o).getAmount().rawValue();

async function craftAs(principal: Stuff, req: CraftRequest) {
  return ExecutionContextApi.runRoot(null, 'roster.test', () => {
    ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>;
}

async function stock(path: string): Promise<Stuff> {
  const s = await StuffApi.clone<Stuff>(path);
  if (MixinApi.isContainable(s) && s.getContainer() !== kitchen) {
    ContainmentApi.move(s as never, kitchen as never);
  }
  return s;
}

async function fill(
  path: string,
  materialPath: string,
  amountL: number,
): Promise<Stuff> {
  const v = await stock(path);
  const m = await StuffApi.singleton<Material>(materialPath);
  slot(v).setMaterial(m);
  slot(v).setAmount(Quantity.of(amountL, 'L'));
  return v;
}

/** A hearth that can reach any heat the roster asks for. */
function hearth(): Oven {
  return makeStuff(() => {
    const o = new Oven();
    o.setBurnTemperatureK(900);
    // ⭐ A charge in the bed, not a percentage of nothing.
    chargeHot(o as unknown as Stuff & Burner, 40);
    o._setLit(true);
    return o;
  });
}

beforeAll(async () => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  ModuleApi.registerPackSource(COOK_SRC, ROOT);
  installRecordTestDb().seed(Collections.Content, contentRows());
  // The aromas the materials name, read from the shipped documents by the path
  // each is stored at (base-library has no `root:`, so `/base-library`): a
  // material's setter loads each one, and this test has no document store.
  const aromaDir = join(CONTENT, 'base-library', 'content', 'aromas');
  const pending = (readdirSync(aromaDir, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => ({
      word: `/base-library/aromas/${f.replace(/\.yaml$/, '').split(/[\\/]/).join('/')}`,
      data: YAML.parse(readFileSync(join(aromaDir, f), 'utf8')) as AromaData,
    }));
  while (pending.length > 0) {
    const i = pending.findIndex((p) => !p.data.parent || PerceptionApi.aromas().resolveKnown(p.data.parent));
    const [next] = pending.splice(i, 1);
    PerceptionApi.aromas().remember(next!.word, next!.data, next!.data.parent ? PerceptionApi.aromas().resolveKnown(next!.data.parent) : null);
  }
  installSensations();
  vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async (kind: string) =>
    kind === 'recipe' ? recipeDocs() : [],
  );

  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => now);
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(
      () => new WorldClockRegistry(),
      TemplatePaths.worldClockRegistry,
    );
  }
  await makeStuffAtPath(
    () => new RecipeCatalogue(),
    '/platform/idea/catalogue/RecipeCatalogue',
  ).warm();
  // What the MaterialCatalogue warm does live: every material row resident.
  // (A kind is never stood up — the catalogue skips abstract rows.)
  for (const r of contentRows().filter((r) => r.path.includes('/idea/material/') && !(r as { abstract?: boolean }).abstract)) {
    await StuffApi.singleton(r.path);
  }

  // ⭐ The root biome, as every live world has it. Since the assembly build
  // the craft mint LANDS its output in the cook's hands, so a cured cut is
  // in a container from the moment it exists — and its water clock reads
  // the room's humidity, which walks to the root. Before, the output was
  // unplaced and the read never happened.
  makeStuffAtPath(() => {
    const b = new Biome();
    b.setDefaultTemperature(Quantity.of(295, 'K'));
    b.setDefaultPressure(Quantity.of(101_325, 'Pa'));
    b.setDefaultHumidity(Quantity.of(50, '%'));
    b.setDefaultGravity(Quantity.of(9.81, 'm/s²'));
    b.setDefaultWind(Quantity.of(0, 'm/s'));
    b.setDefaultAtmosphere('air');
    return b;
  }, '/stuff/idea/biome/universe');

  kitchen = makeStuff(() => new TestKitchen()) as unknown as Stuff & Container;
  cook = makeStuff(() => new TestCook());
  ContainmentApi.move(cook as never, kitchen as never);
  ContainmentApi.move(hearth() as never, kitchen as never);
}, 120_000);

afterAll(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Stock a kitchen able to cook the whole roster, from the shipped rows. */
async function stockKitchen(): Promise<void> {
  await stock(`${ROOT}/thing/cook-pot`);
  // The cookware by what it does (D27): a pan to fry in, a sheet, a spit.
  for (const kit of ['cookware/skillet', 'cookware/baking-sheet', 'spit']) await stock(`${ROOT}/thing/${kit}`);
  await stock(`${ROOT}/thing/kitchen-sieve`);
  await stock(`${ROOT}/thing/fruit-press`);
  await stock('/stuff/thing/fixture/water-butt'); // the wet medium
  // Stock: roots, meat, rations, orchard fruit, olives.
  for (let i = 0; i < 12; i++) await stock('/goods/cuisine/thing/larder/root-vegetables');
  for (let i = 0; i < 11; i++) await stock('/stuff/thing/items/stew-meat');
  // ⭐ SUET, and it is a different thing from meat (carcass chain D3).
  // `render-tallow` used to take `category: meat` — so you rendered your
  // tallow out of the stew meat, which is the one thing on a carcass you
  // actually want to eat. A carcass gives suet; suet is what renders.
  for (let i = 0; i < 3; i++) await stock('/trade/ranching/thing/suet');
  await stock('/stuff/thing/items/prime-cut');
  await stock('/goods/cuisine/thing/larder/ration-stock');
  for (let i = 0; i < 3; i++) await stock('/goods/cuisine/thing/produce/cherry');
  for (let i = 0; i < 2; i++) await stock('/goods/cuisine/thing/produce/orange');
  for (let i = 0; i < 4; i++) await stock('/goods/cuisine/thing/produce/olive');
  await stock(`/trade/sugar/thing/sugar-sack`);
  // Crockery: one of each kind the roster's output rows name, plus the
  // vessels the fat chain fills.
  for (let i = 0; i < 5; i++) await stock('/stuff/thing/items/bowl');
  for (let i = 0; i < 3; i++) await stock('/stuff/thing/items/plated-dish');
  for (let i = 0; i < 5; i++) await stock('/stuff/thing/items/platter');
  await stock(`${ROOT}/thing/tallow-crock`);
  await stock(`${ROOT}/thing/oil-bottle`);
  await stock(`${ROOT}/thing/syrup-bottle`);
}

describe('trade-cooking — the class', () => {
  it('⭐ CookPot is a CraftVessel: a pot is a member of the dish pool', () => {
    const p = makeStuff(() => new CookPot());
    expect(MixinApi.isBulkable(p)).toBe(true); // it holds the stew
    expect(MixinApi.isContainer(p)).toBe(true); // …and what you dropped in
    expect(MixinApi.isThermal(p)).toBe(true); // …and has a temperature
    expect(MixinApi.isCrafted(p)).toBe(true);
    expect(MixinApi.isTool(p)).toBe(true);
    expect(MixinApi.isDurable(p)).toBe(true);
    expect(MixinApi.isBuildVessel(p)).toBe(true);
    expect(p.getCapabilities()).toEqual(['pot']);
    expect(ModuleApi.lookup(CookPot)).toBe(`${ROOT}/thing/CookPot`);
  });
});

describe('trade-cooking — the roster resolves (AC12)', () => {
  it('the catalogue knows every shipped recipe', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    for (const id of ROSTER) expect(cat.knows(id), id).toBe(true);
    expect(ROSTER.length).toBe(16);
  });

  it('⭐ every line cooks — sixteen recipes, one kitchen, the real resolve', async () => {
    await stockKitchen();
    // The fat chain first: nothing can be fried until a fat exists.
    for (const id of ['render-tallow', 'press-olive-oil']) {
      const out = await craftAs(cook, { recipeRef: id, makerMode: 'self' });
      expect(out.ok, `${id}: ${JSON.stringify(out)}`).toBe(true);
      if (!out.ok) return;
      expect(litres(out.output), id).toBeGreaterThan(0);
    }
    for (const id of ROSTER) {
      if (id === 'render-tallow' || id === 'press-olive-oil') continue;
      const out = await craftAs(cook, { recipeRef: id, makerMode: 'self' });
      expect(out.ok, `${id}: ${JSON.stringify(out)}`).toBe(true);
      if (!out.ok) return;
      expect(litres(out.output), id).toBeGreaterThan(0);
      // ⭐ It comes to the table as hot as it was cooked, and warms the dish
      // without cracking it (food-and-drink W5).
      const dish = out.output;
      if (!CraftingApi.recipes().getRecipe(id)!.isServedHot()) continue;
      if (!MixinApi.isThermal(dish) || !MixinApi.isFlawed(dish)) continue;
      const kelvin = dish.getTemperature().rawValue();
      if (id === 'warmed-through') expect(kelvin, id).toBeLessThan(330);
      else expect(kelvin, id).toBeGreaterThan(330);
      expect(dish.getFlaws(), id).toEqual([]);
    }
  }, 120_000);
});

describe('⭐⭐ a dish by hand is the dish in one go (food-and-drink R14)', () => {
  /** What the `pour` verb does, without the seconds it takes. */
  async function pour(into: CookPot, source: Stuff, amount?: string): Promise<void> {
    const answer = await into.receivePour({ by: cook, source, ...(amount ? { amount } : {}) });
    expect(answer.ok).toBe(true);
    if (answer.ok) expect((await answer.onComplete()).ok).toBe(true);
  }

  it('a stew of butt water, by both routes: one record, one heat, one word', async () => {
    const butt = await stock('/stuff/thing/fixture/water-butt');
    const roots = [];
    for (let i = 0; i < 4; i++) roots.push(await stock('/goods/cuisine/thing/larder/root-vegetables'));
    const meat = await stock('/stuff/thing/items/stew-meat');
    await stock('/stuff/thing/items/stew-meat');
    await stock('/stuff/thing/items/bowl');
    const bowl = await stock('/stuff/thing/items/bowl');
    const pot = (await stock(`${ROOT}/thing/cook-pot`)) as CookPot;

    // ⭐ Water into an empty pot is a pot of water; it is the stew's from the
    // moment the first root goes in.
    await pour(pot, butt, '0.5L');
    expect(pot.isBuildEmpty()).toBe(true);
    expect(litres(pot)).toBeCloseTo(0.5, 6);
    await pour(pot, roots[0]!);
    expect(litres(pot)).toBe(0);
    await pour(pot, roots[1]!);
    await pour(pot, meat);
    expect(pot.getContributions().map((c) => c.kind ?? 'bulk')).toEqual(['bulk', 'item', 'item', 'item']);
    expect(pot.getContributions()[0]!.gradeBand).toBe('fair');
    pot.takeHeat(cook.reachableHeatK());
    const byHand = await (ExecutionContextApi.runRoot(null, 'roster.test', () => {
      ExecutionContextApi.tagActingAuthor(cook);
      return CraftingApi.mintFromBuild({
        vessel: bowl, contributions: [...pot.getContributions()], heats: pot.getHeats(), heatedToK: pot.getHeatedToK(),
      });
    }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.mintFromBuild>);
    expect(byHand).toMatchObject({ ok: true, recipeId: 'hearty-stew' });
    const inOne = await craftAs(cook, { recipeRef: 'hearty-stew', makerMode: 'self' });
    expect(inOne.ok, JSON.stringify(inOne)).toBe(true);
    if (!inOne.ok) return;

    const [a, b] = [slot(bowl).getPayload()!, slot(inOne.output).getPayload()!];
    expect(a.cookedAtK).toBe(b.cookedAtK);
    expect(a.recipeId).toBe(b.recipeId);
    expect(a.makeup!.map((e) => e.materialPath).sort()).toEqual(b.makeup!.map((e) => e.materialPath).sort());
    for (const e of a.makeup!) {
      const twin = b.makeup!.find((x) => x.materialPath === e.materialPath)!;
      expect(e.fraction).toBeCloseTo(twin.fraction, 6);
      for (const [k, v] of Object.entries(e.changes ?? {})) expect(v, k).toBeCloseTo(twin.changes![k]!, 6);
    }
    expect(a.freshness?.load ?? 0).toBeCloseTo(b.freshness?.load ?? 0, 9);
  }, 120_000);
});

describe('⭐⭐ requirement 19 — the unauthored hold, and what the grain chain changed about it', () => {
  it('all but ONE of the pre-hold recipes still author no hold', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    const preExisting = ROSTER.filter(
      (id) => id !== 'seared-cut' && id !== 'warmed-through',
    );
    expect(preExisting.length).toBe(14);
    for (const id of preExisting) {
      const r = cat.allRecipes().find((x) => x.getRecipeId() === id)!;
      // ⭐⭐ **`hearty-stew` AUTHORS a hold now, and the butchery build is
      // why.** The cooking law reads `medium: water` plus a long hold as
      // a BRAISE — the thing that rewards a working muscle — and a
      // recipe riding the universe default was claiming to be a quick
      // simmer. A braise has to say it is a braise, or a shoulder stewed
      // in it would be graded no better than a shoulder seared.
      //
      // ⚠ This test's older claim ("nothing about what these recipes
      // CLAIM has changed") was a characterisation of history, and it is
      // deliberately no longer true of this one row.
      if (id === 'hearty-stew') {
        expect(r.getAuthoredHoldS(), id).toBe(7200);
        continue;
      }
      expect(r.getAuthoredHoldS(), id).toBe(0);
    }
  });

  it('⭐⭐ …but an unauthored hold is now the DIAL, not zero (grain-chain D3)', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    // ⚠⚠ **This test's old claim was retired deliberately.** It asserted
    // `getHoldS() === 0` and called that "behaves as it always did" — but
    // what it was actually pinning was a short-circuit: a zero hold sent
    // the microbial kill straight to a flat sterile, so a recipe that
    // merely forgot to mention a hold sterilised perfectly, and a sear and
    // a lazy warm-through came out identical.
    //
    // `holdS: 0` means *the author did not say*, never *instantaneously*.
    // It now reads the dial, and the kill is integrated as a rate over a
    // real time. Below the flora's kill temperature nothing changes at all
    // (`killOver` returns the load untouched), and above ~345 K the result
    // is still indistinguishable from sterile — so the visible change is
    // confined to the lazy band, which is the point.
    const preExisting = ROSTER.filter(
      (id) => id !== 'seared-cut' && id !== 'warmed-through',
    );
    for (const id of preExisting) {
      const r = cat.allRecipes().find((x) => x.getRecipeId() === id)!;
      expect(r.getHoldS(), id).toBeGreaterThan(0);
    }
  });

  it('⭐ …and the two that DO author a hold author the pair `(heat, hold)`', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    const sear = cat.allRecipes().find((r) => r.getRecipeId() === 'seared-cut')!;
    const warm = cat
      .allRecipes()
      .find((r) => r.getRecipeId() === 'warmed-through')!;
    expect(sear.getRequiresHeatK()).toBeGreaterThan(warm.getRequiresHeatK());
    expect(sear.getHoldS()).toBeLessThan(warm.getHoldS());

    // ⭐⭐ The point of the pair: the brief moment at high heat kills, and
    // the long hold barely over the line does not. Two rows, no engine
    // word for "sear" or "reheat" anywhere.
    const seared = Freshness.killOver(1, sear.getHoldS(), sear.getRequiresHeatK());
    const warmed = Freshness.killOver(1, warm.getHoldS(), warm.getRequiresHeatK());
    expect(seared).toBe(0);
    expect(warmed).toBeGreaterThan(0.4);
  });
});

describe('⭐ the three-media root spine', () => {
  beforeAll(async () => {
    // A kitchen of its own so the roster run above cannot have eaten it.
    kitchen = makeStuff(() => new TestKitchen()) as unknown as Stuff & Container;
    cook = makeStuff(() => new TestCook());
    ContainmentApi.move(cook as never, kitchen as never);
    ContainmentApi.move(hearth() as never, kitchen as never);
    await stock(`${ROOT}/thing/cook-pot`);
    for (const kit of ['skillet', 'baking-sheet']) await stock(`${ROOT}/thing/cookware/${kit}`);
    await stock('/stuff/thing/fixture/water-butt');
    for (let i = 0; i < 6; i++) await stock('/goods/cuisine/thing/larder/root-vegetables');
    for (let i = 0; i < 2; i++) await stock('/stuff/thing/items/bowl');
    for (let i = 0; i < 2; i++) await stock('/stuff/thing/items/platter');
    for (let i = 0; i < 2; i++) await stock('/stuff/thing/items/plated-dish');
    await fill(
      `${ROOT}/thing/tallow-crock`,
      `${ROOT}/idea/material/tallow`,
      0.5,
    );
  }, 60_000);

  it('the same two roots become three different dishes in three different vessels', async () => {
    const boiled = await craftAs(cook, {
      recipeRef: 'boiled-roots',
      makerMode: 'self',
    });
    const roasted = await craftAs(cook, {
      recipeRef: 'roasted-roots',
      makerMode: 'self',
    });
    const fried = await craftAs(cook, {
      recipeRef: 'pan-fried-roots',
      makerMode: 'self',
    });
    for (const [id, out] of [
      ['boiled', boiled],
      ['roasted', roasted],
      ['fried', fried],
    ] as const) {
      expect(out.ok, `${id}: ${JSON.stringify(out)}`).toBe(true);
    }
    if (!boiled.ok || !roasted.ok || !fried.ok) return;

    // ⭐ Three vessel KINDS, because the output rows name three different
    // dinnerware kinds — the method shows up on the table.
    const kindOf = (s: Stuff) =>
      MixinApi.isVesselKind(s) ? s.getCategory() : '';
    expect(kindOf(boiled.output)).toBe('bowl');
    expect(kindOf(roasted.output)).toBe('platter');
    expect(kindOf(fried.output)).toBe('plate');

    // …and three different dishes, by the blend's own derived identity.
    const nameOf = (s: Stuff) =>
      BlendIdentity.nameOf(slot(s).getPayload(), slot(s).getMaterial());
    const names = new Set([
      nameOf(boiled.output),
      nameOf(roasted.output),
      nameOf(fried.output),
    ]);
    expect(names.size).toBe(3);
  }, 60_000);
});

describe('⭐ the preserving acts — over the shipped rows, through the real resolve', () => {
  beforeAll(async () => {
    kitchen = makeStuff(() => new TestKitchen()) as unknown as Stuff & Container;
    cook = makeStuff(() => new TestCook());
    ContainmentApi.move(cook as never, kitchen as never);
    ContainmentApi.move(hearth() as never, kitchen as never);
    await stock(`${ROOT}/thing/cook-pot`);
    for (const kit of ['skillet', 'baking-sheet']) await stock(`${ROOT}/thing/cookware/${kit}`);
    for (let i = 0; i < 8; i++) await stock('/stuff/thing/items/stew-meat');
    // ⭐ Salt moved to the COMMONS with the extraction build: a quarry wins
    // rock salt, pans make it out of the sea and a brine hearth boils it, so
    // salt exists whether or not anybody cooks. The kitchen is a CUSTOMER of
    // it now, which is the rule fishing stated for a trout.
    await fill(`/goods/cuisine/thing/larder/salt-sack`, '/stuff/idea/material/mineral/salt', 4);
  }, 60_000);

  const cureOf = (s: Stuff) =>
    MixinApi.isMoist(s) ? s.getWaterState() : null;

  it('the catalogue knows the two preserving rows — and NOT `air-dry`', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    for (const id of ['salt-cure', 'smoke-cure']) {
      expect(cat.knows(id), id).toBe(true);
    }
    // ⭐⭐ **Drying stopped being a recipe**, and the absence is the
    // assertion. `air-dry`'s whole content was `cure: { moisture: 0.35 }` —
    // an instant constant with no time, no air and no weather, so a ham
    // dried the same in an August wind and a steamy cellar. Drying is now a
    // RATE on the cut's own clock against the air (`MoistureMixin` +
    // `BiomeApi.airFor`), and `dry` is the act that puts it where the air
    // can reach it. Salting and smoking keep their recipes because they
    // genuinely are treatments: salt goes IN, and a fire's heat is a
    // number the recipe denominates.
    expect(cat.knows('air-dry')).toBe(false);
  });

  it('⭐ curing raises the solute, and CONSUMES the salt (criterion 5)', async () => {
    const sack = kitchen
      .getContents()
      .find((s) => s.getTemplatePath() === `/goods/cuisine/thing/larder/salt-sack`)!;
    const before = litres(sack);
    const out = await craftAs(cook, { recipeRef: 'salt-cure', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    if (!out.ok) return;
    expect(cureOf(out.output)?.solute).toBeGreaterThan(0.5);
    expect(litres(sack)).toBeLessThan(before);
  }, 60_000);

  // ⚠ The old `drying lowers the moisture` case is gone with the recipe.
  // What it asserted — that water leaves — is now the kernel's, pinned as
  // the six exposure cases in `lib/material/__tests__/Moisture.test.ts`, and
  // what the ACT does is pinned in `Dry.test.ts` beside this file.

  it('⭐⭐ the hurdles STACK — a salted cut hung up keeps its salt (criterion 2)', async () => {
    // The stacking arithmetic itself (`a_w = a_w(material) · moisture ·
    // (1 − solute)`) is the kernel's and is pinned there. What this pins is
    // the part that used to be a second recipe and is now two different
    // KINDS of act: salting is a treatment that goes in and stays in, and
    // hanging it up starts a clock. ⚠ The salt must survive being hung.
    const salted = await craftAs(cook, {
      recipeRef: 'salt-cure',
      makerMode: 'self',
    });
    expect(salted.ok).toBe(true);
    if (!salted.ok) return;
    ContainmentApi.move(salted.output as never, kitchen as never);
    const before = cureOf(salted.output)!;
    expect(before.solute).toBeGreaterThan(0.5);
    // A read after the move re-reconciles; the solute has no passive arm.
    expect(cureOf(salted.output)!.solute).toBeCloseTo(before.solute, 6);
  }, 60_000);

  it('⭐⭐ a served dish REMEMBERS WHO MADE IT, on the payload (D8)', async () => {
    // ⚠ Not on the vessel — on the PAYLOAD. A dish reaches a body as
    // `(material, litres, payload)` and the eater never sees the bowl, so
    // the vessel's own `CraftedMixin` stamp cannot answer for harm from
    // the meal. This is the field that makes "the record names the cook"
    // possible at all.
    await stock('/stuff/thing/items/plated-dish');
    await stock('/goods/cuisine/thing/larder/root-vegetables');
    await stock('/goods/cuisine/thing/larder/root-vegetables');
    // A cook with a durable identity path — the maker's mark IS a path.
    const odo = makeStuffAtPath(
      () => new TestCook(),
      '/trade/cooking/agent/_test/odo',
    );
    ContainmentApi.move(odo as never, kitchen as never);
    const out = await craftAs(odo, { recipeRef: 'roasted-roots', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    if (!out.ok) return;
    const payload = slot(out.output).getPayload();
    expect(payload?.maker).toBe('/trade/cooking/agent/_test/odo');
  }, 60_000);

  it('⚠ smoking preserves WITHOUT sterilising — its fire is under the kill', async () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>(
      '/platform/idea/catalogue/RecipeCatalogue',
    )!;
    const smoke = cat.allRecipes().find((r) => r.getRecipeId() === 'smoke-cure')!;
    expect(smoke.getRequiresHeatK()).toBeLessThan(Freshness.killTemperatureK());
    const out = await craftAs(cook, { recipeRef: 'smoke-cure', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    if (!out.ok) return;
    expect(cureOf(out.output)?.moisture).toBeLessThan(0.6);
  }, 60_000);
});

describe('⚠ the smoke-point margin decides the dish', () => {
  beforeAll(async () => {
    kitchen = makeStuff(() => new TestKitchen()) as unknown as Stuff & Container;
    cook = makeStuff(() => new TestCook());
    ContainmentApi.move(cook as never, kitchen as never);
    ContainmentApi.move(hearth() as never, kitchen as never);
    await stock(`${ROOT}/thing/cook-pot`);
    for (const kit of ['skillet', 'baking-sheet']) await stock(`${ROOT}/thing/cookware/${kit}`);
    for (let i = 0; i < 3; i++) await stock('/stuff/thing/items/stew-meat');
    for (let i = 0; i < 3; i++) await stock('/stuff/thing/items/plated-dish');
  }, 60_000);

  it('⭐ 470 K in OLIVE OIL declines — the fire is willing, the oil is not', async () => {
    await fill(
      `${ROOT}/thing/oil-bottle`,
      `${ROOT}/idea/material/olive-oil`,
      0.5,
    );
    const out = await craftAs(cook, {
      recipeRef: 'crisp-fried-cutlet',
      makerMode: 'self',
    });
    expect(out).toMatchObject({ ok: false, reason: 'insufficient-heat' });
  }, 60_000);

  it('…and the same cutlet in TALLOW is simply fried', async () => {
    await fill(
      `${ROOT}/thing/tallow-crock`,
      `${ROOT}/idea/material/tallow`,
      0.5,
    );
    const out = await craftAs(cook, {
      recipeRef: 'crisp-fried-cutlet',
      makerMode: 'self',
    });
    expect(out.ok, JSON.stringify(out)).toBe(true);
  }, 60_000);
});
