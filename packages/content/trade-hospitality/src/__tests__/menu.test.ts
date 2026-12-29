/**
 * The hospitality pack's own suite (libations 3e): the venue is built
 * from the `hospitality` ARCHETYPE (`Archetype.materialize()`), stocked
 * from the trades' own shipped rows (one floor bottle per spirit, kegs,
 * wine, the mixers, bagged ice, a crate of each fruit, the pantry sacks,
 * the glass rack), and every line of the menu is ordered through the
 * real resolve path (`CraftingApi.craft` as the maker) — the 21 recipes
 * here plus the pint (brewing), the three wines (winemaking) and the
 * mixer (bottling) = the slate's 24 lines; the four presses feed the
 * sours. Each order consumes real matter; a garnish is a thing IN the
 * glass; an iced drink carries ice; the technique is stamped from the
 * tool; the coupe pool bounds service and a washed glass serves again.
 *
 * The rows are the shipped YAML, read from disk into an in-memory
 * `content` store (the lounge fixtures' shape); the two pack classes
 * resolve through `ModuleApi.registerPackSource`. `container:` is
 * stripped from the stocked rows — here they are placed by hand, not by
 * the sweep.
 */

import { type AromaData } from '@saxonberg/server/mud/lib/perception/Aroma';
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { join } from 'path';
import YAML from 'yaml';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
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
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { StoredDocument } from '@saxonberg/server/mud/lib/document/StoredDocument';
import { ContainerMixin, type Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { EmployedMixin } from '@saxonberg/server/mud/lib/employment/Employed';
import Material from '@saxonberg/server/mud/lib/material/Material';
import WorldClockRegistry from '@saxonberg/server/mud/platform/idea/registry/WorldClockRegistry';
import RecipeCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/RecipeCatalogue';
import ArchetypeCatalogue from '@saxonberg/server/mud/platform/idea/catalogue/ArchetypeCatalogue';
import CraftVessel from '@saxonberg/server/mud/platform/thing/CraftVessel';
import IceBin from '../thing/IceBin';
import Tap from '../thing/Tap';
import { BlendLabel } from '@saxonberg/server/mud/lib/metabolism/BlendLabel';
import { PerceptionApi } from '@saxonberg/server/mud/api/perception';
import StockBase from '@saxonberg/server/mud/lib/retail/Stock';
import Extra from '@saxonberg/server/mud/platform/agent/Extra';
import Business from '@saxonberg/server/mud/platform/idea/Business';
import { rememberDisciplines } from '@saxonberg/server/mud/lib/advancement/__tests__/discipline-fixtures';

/** A counter in the room — the kernel `Stock`, as the shopkeeping twin is. */
class StockCounter extends StockBase {}

const ROOT = '/trade/hospitality';
const CONTENT = fileURLToPath(new URL('../../../', import.meta.url)); // packages/content/
const HOSP_SRC = fileURLToPath(new URL('../', import.meta.url));
const DIST_SRC = join(CONTENT, 'trade-distilling', 'src');

/** The slate's 24 lines: 21 here, the pint, the three wines, the mixer. */
const MENU = [
  'martini', 'gin-tonic', 'negroni', 'tom-collins', 'gimlet', 'vodka-soda',
  'moscow-mule', 'cosmopolitan', 'screwdriver', 'old-fashioned', 'whiskey-sour',
  'manhattan', 'whiskey-ginger', 'daiquiri', 'mojito', 'dark-and-stormy',
  'cuba-libre', 'margarita', 'paloma', 'aperol-spritz', 'coffee',
  'pint', 'glass-of-red', 'glass-of-white', 'glass-of-sparkling', 'soft-drink',
];
const PRESSES = ['press-lime', 'press-lemon', 'press-orange', 'press-grapefruit'];

/** A pack whose root is not its own name's. */
const ROOTS: Record<string, string> = { 'panterasbox-lounge': '/world/lounge', cuisine: '/goods/cuisine' };

type Row = { path: string; class: string; data: Record<string, unknown> };

/** The rows of `dir`'s named family folders. */
function sub(pack: string, dir: string, prefix: string, folders: string[]): Row[] {
  return folders.flatMap((f) => yamlDir(pack, `${dir}/${f}`, `${prefix}/${f}`));
}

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

function docsOf(pack: string, dir: string): StoredDocument[] {
  const abs = join(CONTENT, pack, 'content', dir);
  if (!existsSync(abs)) return [];
  // Recursive: a pack may group its recipes in folders (row-folders W3).
  return (readdirSync(abs, { recursive: true }) as string[])
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => {
      const data = YAML.parse(readFileSync(join(abs, f), 'utf8')) as Record<string, unknown>;
      const kind = dir === 'recipes' ? 'recipe' : 'archetype';
      return {
        getPath: () => `${ROOTS[pack] ?? `/${pack.replace(/^trade-/, 'trade/')}`}/${dir}/${f.replace(/\.yaml$/, '')}`,
        getData: () => data,
        getKind: () => kind,
      } as unknown as StoredDocument;
    });
}

/** Every template row the venue and its stock clone from — the shipped YAML. */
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
    ...yamlDir('platform', 'platform/idea/persistence/QuantityMarshaller', '/platform/idea/persistence/QuantityMarshaller'),
    ...yamlDir('platform', 'platform/idea/persistence/QuantityMarshaller/compound', '/platform/idea/persistence/QuantityMarshaller/compound'),
    ...yamlDir('platform', 'platform/idea/material', '/platform/idea/material'),
    ...yamlDir('platform', 'platform/place', '/platform/place'),
    ...yamlDir('base-library', 'stuff/idea/material/wood', '/stuff/idea/material/wood'),
    // ⭐ The material kinds these rows extend (idea-rows W4): a row's chain
    // loads from the same store.
    ...yamlDir('base-library', 'stuff/idea/material/kind', '/stuff/idea/material/kind'),
    ...yamlDir('base-library', 'stuff/idea/material/bulk', '/stuff/idea/material/bulk'),
    ...yamlDir('base-library', 'stuff/idea/material/glass', '/stuff/idea/material/glass'),
    ...yamlDir('base-library', 'stuff/idea/material/element', '/stuff/idea/material/element'),
    // What the kit is made of — a steel jigger, a jute sack — constituents
    // loaded with their holders from the content store (load-on-use door a).
    ...yamlDir('base-library', 'stuff/idea/material/alloy', '/stuff/idea/material/alloy'),
    ...yamlDir('base-library', 'stuff/idea/material/textile', '/stuff/idea/material/textile'),
    // The mug's earthenware (size and carrying W6 gave it a material).
    ...yamlDir('base-library', 'stuff/idea/material/ceramic', '/stuff/idea/material/ceramic'),
    ...yamlDir('generic-objects', 'stuff/thing/fixture', '/stuff/thing/fixture'),
    // The family folders a row moved into (row-folders W4).
    ...sub('generic-objects', 'stuff/thing/fixture', '/stuff/thing/fixture', ['fitting', 'furniture', 'water-fixture']),
    // The range joined the fireboxes (row-folders W4).
    ...yamlDir('generic-objects', 'stuff/thing/firebox', '/stuff/thing/firebox').filter((r) => r.path === '/stuff/thing/firebox/range'),
    // ⭐ The kinds the rows extend: `sack` and `culture-jar` (thing-rows W4),
    // `seat` and `bed` (W7 — the stool, the fixture bed).
    ...yamlDir('generic-objects', 'stuff/thing/kind', '/stuff/thing/kind').filter((r) =>
      ['/stuff/thing/kind/sack', '/stuff/thing/kind/culture-jar', '/stuff/thing/kind/seat', '/stuff/thing/kind/bed'].includes(r.path),
    ),
    ...yamlDir('trade-hospitality', 'trade/hospitality/thing', `${ROOT}/thing`),
    ...sub('trade-hospitality', 'trade/hospitality/thing', `${ROOT}/thing`, ['serving-vessel']),
    ...yamlDir('trade-hospitality', 'trade/hospitality/idea/material', `${ROOT}/idea/material`),
    ...yamlDir('trade-hospitality', 'trade/hospitality/idea/material/kind', `${ROOT}/idea/material/kind`),
    ...yamlDir('trade-distilling', 'trade/distilling/idea/material', '/trade/distilling/idea/material'),
    ...yamlDir('trade-distilling', 'trade/distilling/idea/material/kind', '/trade/distilling/idea/material/kind'),
    ...sub('trade-distilling', 'trade/distilling/idea/material', '/trade/distilling/idea/material', ['spirit']),
    ...yamlDir('trade-distilling', 'trade/distilling/thing', '/trade/distilling/thing'),
    ...sub('trade-distilling', 'trade/distilling/thing', '/trade/distilling/thing', ['kind', 'spirit-bottle']),
    ...yamlDir('trade-brewing', 'trade/brewing/idea/material', '/trade/brewing/idea/material'),
    ...yamlDir('trade-brewing', 'trade/brewing/idea/material/kind', '/trade/brewing/idea/material/kind'),
    ...yamlDir('trade-brewing', 'trade/brewing/thing', '/trade/brewing/thing'),
    ...yamlDir('trade-winemaking', 'trade/winemaking/idea/material', '/trade/winemaking/idea/material'),
    ...yamlDir('trade-winemaking', 'trade/winemaking/idea/material/kind', '/trade/winemaking/idea/material/kind'),
    ...yamlDir('trade-winemaking', 'trade/winemaking/thing', '/trade/winemaking/thing'),
    ...yamlDir('trade-bottling', 'trade/bottling/idea/material', '/trade/bottling/idea/material'),
    ...yamlDir('trade-bottling', 'trade/bottling/idea/material/kind', '/trade/bottling/idea/material/kind'),
    ...yamlDir('trade-bottling', 'trade/bottling/thing', '/trade/bottling/thing'),
    ...yamlDir('trade-bottling', 'trade/bottling/thing/kind', '/trade/bottling/thing/kind'),
    ...yamlDir('trade-farming', 'trade/farming/idea/material', '/trade/farming/idea/material'),
    ...yamlDir('trade-farming', 'trade/farming/idea/material/kind', '/trade/farming/idea/material/kind'),
    ...yamlDir('trade-farming', 'trade/farming/idea/material/kitchen-herb', '/trade/farming/idea/material/kitchen-herb'),
    ...yamlDir('trade-farming', 'trade/farming/thing', '/trade/farming/thing'),
    ...sub('trade-farming', 'trade/farming/thing', '/trade/farming/thing', ['provision', 'crate']),
    ...yamlDir('trade-cooking', 'trade/cooking/idea/material', '/trade/cooking/idea/material'),
    ...yamlDir('trade-cooking', 'trade/cooking/thing', '/trade/cooking/thing'),
    ...sub('trade-cooking', 'trade/cooking/thing', '/trade/cooking/thing', ['cut', 'provision', 'package']),
  ];
  // Placed by hand here, never by the sweep.
  for (const r of rows) {
    if (r.data && 'container' in r.data) delete r.data.container;
  }
  return rows;
}

class TestBartender extends EmployedMixin(
  ContainerMixin(ContainableMixin(Idea)),
) {
  // ⭐ Stands in for an on-shift holder of a `fulfills` seat; the real
  // three-condition read is a truth table in
  // `lib/employment/__tests__/conferral.test.ts`.
  isFulfilling(): boolean {
    return true;
  }
}

let venue: Stuff & Container;
let maker: TestBartender;
let now = 1000;
/** Real milliseconds that pass at every look at the clock, as they do in a world. */
let tickMs = 0;

const slot = (o: Stuff) => BulkableApi.slotFor(o, undefined)!;
const litres = (o: Stuff) => slot(o).getAmount().rawValue();

async function craftAs(principal: Stuff, req: CraftRequest) {
  return ExecutionContextApi.runRoot(null, 'menu.test', () => {
    ExecutionContextApi.tagActingAuthor(principal);
    return CraftingApi.craft(req);
  }, { acting: { boundary: 'test' } }) as ReturnType<typeof CraftingApi.craft>;
}

async function stock(path: string): Promise<Stuff> {
  const s = await StuffApi.clone<Stuff>(path);
  if (MixinApi.isContainable(s) && s.getContainer() !== venue) {
    ContainmentApi.move(s as never, venue as never);
  }
  return s;
}

/** A house-made bottle filled by hand (the syrup — cooking's recipe wants a lit range). */
async function fill(path: string, materialPath: string, amountL: number): Promise<Stuff> {
  const b = await stock(path);
  const m = await StuffApi.singleton<Material>(materialPath);
  slot(b).setMaterial(m);
  slot(b).setAmount(Quantity.of(amountL, 'L'));
  return b;
}

beforeAll(async () => {
  installV1QuantityMarshallers();
  StuffApi.clearAll();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  ModuleApi.registerPackSource(HOSP_SRC, ROOT);
  ModuleApi.registerPackSource(DIST_SRC, '/trade/distilling');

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
    kind === 'archetype'
      ? docsOf('trade-hospitality', 'archetypes')
      : [
          ...docsOf('cuisine', 'recipes'),
          ...docsOf('trade-hospitality', 'recipes'),
          ...docsOf('trade-brewing', 'recipes'),
          ...docsOf('trade-winemaking', 'recipes'),
          ...docsOf('trade-bottling', 'recipes'),
          ...docsOf('trade-cooking', 'recipes'),
          ...docsOf('trade-distilling', 'recipes'),
          ...docsOf('panterasbox-lounge', 'recipes'),
        ],
  );

  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => (now += tickMs));
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }
  await makeStuffAtPath(() => new ArchetypeCatalogue(), '/platform/idea/catalogue/ArchetypeCatalogue').warm();
  await makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue').warm();

  // What the MaterialCatalogue warm does live: every material row resident, so a
  // Provision's `getMaterial()` (a sync read) resolves its singleton.
  // (A kind is never stood up — the catalogue skips abstract rows.)
  for (const r of contentRows().filter((r) => r.path.includes('/idea/material/') && !(r as { abstract?: boolean }).abstract)) {
    await StuffApi.singleton(r.path);
  }
  venue = await StuffApi.findByTemplatePath<ArchetypeCatalogue>(
    '/platform/idea/catalogue/ArchetypeCatalogue',
  )!.getArchetype('hospitality')!.materialize();
  maker = makeStuff(() => new TestBartender());
  ContainmentApi.move(maker as never, venue as never);

  // The rail: one floor bottle per spirit material, the kegs, the wines,
  // the mixers, bagged ice, a crate of each fruit, the pantry, the syrup.
  for (const p of [
    'gin', 'vodka', 'whiskey', 'rum-light', 'rum-dark', 'tequila',
    'orange-liqueur', 'bitter-liqueur', 'aperitivo', 'bitters',
  ]) await stock(`/goods/cuisine/thing/drink/spirit-bottle/${p}`);
  await stock('/goods/cuisine/thing/drink/spirit-bottle/gin'); // the well's second gin
  /*
   * ⚠⚠ **Filled vessels, not product rows.** Fermentation's W8 retired
   * `keg-ale`, `keg-lager` and the five wine rows: a wine is now a
   * MATERIAL that a generic `wine-bottle` carries, made by the trade
   * rather than shipped as a stub. This test still named the retired
   * rows and failed with `Template not found` — the downstream half of
   * that switchover, missed because `trade-hospitality` was never
   * touched by the commit that deleted them.
   *
   * ⭐ Substituting the EMPTY vessels is not enough and the failure says
   * so precisely (`insufficient-input: dry-vermouth`): a bottle with no
   * wine in it is not wine. The file's own `fill` helper is the answer.
   */
  await fill('/trade/brewing/thing/keg', '/trade/brewing/idea/material/ale', 30);
  for (const p of ['red', 'white', 'sparkling', 'dry-vermouth', 'sweet-vermouth']) {
    await fill(
      '/trade/winemaking/thing/wine-bottle',
      `/trade/winemaking/idea/material/${p}`,
      0.75,
    );
  }
  for (const p of ['soda-water', 'tonic', 'ginger-beer', 'cola', 'grapefruit-soda', 'cranberry-juice', 'orange-juice']) {
    await stock(`/goods/cuisine/thing/drink/mixer-bottle/${p}`);
  }
  await stock('/trade/bottling/thing/ice-bag');
  for (const p of ['limes', 'lemons', 'oranges', 'grapefruits', 'mint', 'cherries', 'olives', 'cranberries']) {
    await stock(`/goods/cuisine/thing/crate/crate-of-${p}`);
  }
  await stock('/trade/sugar/thing/sugar-sack');
  await stock('/goods/cuisine/thing/larder/coffee-sack');
  await fill('/trade/cooking/thing/syrup-bottle', '/goods/cuisine/idea/material/simple-syrup', 0.5);
  await stock(`${ROOT}/thing/glass-rack`);
}, 120_000);

afterAll(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('trade-hospitality — the classes', () => {
  it('IceBin is an insulated, sealable ice holder; Tap is a Placing fixture that is a `tap` tool', () => {
    const bin = makeStuff(() => new IceBin());
    expect(MixinApi.isThermal(bin)).toBe(true);
    expect(MixinApi.isSealable(bin)).toBe(true);
    expect(MixinApi.isBulkable(bin)).toBe(true);
    expect(bin.getBarrier()).toBe('vacuum');
    const tap = makeStuff(() => new Tap());
    expect(MixinApi.isTool(tap)).toBe(true);
    expect(MixinApi.isPlacing(tap)).toBe(true);
    expect(tap.getCapabilities()).toEqual(['tap']);
    expect(ModuleApi.lookup(IceBin)).toBe(`${ROOT}/thing/IceBin`);
    expect(ModuleApi.lookup(Tap)).toBe(`${ROOT}/thing/Tap`);
  });
});

describe('trade-hospitality — the venue from the archetype', () => {
  it('materialize stands every authored default up, and the effective floor derives the recipes\' tools', () => {
    // Every authored slot that HAS a default is standing in the venue.
    const a = StuffApi.findByTemplatePath<ArchetypeCatalogue>(
      '/platform/idea/catalogue/ArchetypeCatalogue',
    )!.getArchetype('hospitality')!;
    const defaults = a.getCapabilities().filter((c) => c.default).length;
    expect(venue.getContents().length).toBeGreaterThanOrEqual(defaults);

    // The tool rows the recipes DERIVE are on the effective floor too.
    const keys = a.describe().rows.map((r) => JSON.stringify(r.needs));
    for (const cap of ['shaker', 'mixing-glass', 'muddler', 'bar-spoon', 'juicer', 'tap']) {
      expect(keys, cap).toContain(JSON.stringify({ tool: cap }));
    }
  });

  it('the catalogue knows every menu line and every press', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>('/platform/idea/catalogue/RecipeCatalogue')!;
    for (const id of [...MENU, ...PRESSES]) expect(cat.knows(id), id).toBe(true);
    expect(MENU.length).toBe(26);
  });
});

describe('trade-hospitality — the tasting flight (food-and-drink D70)', () => {
  const on = (board: Stuff): Stuff[] => (MixinApi.isPlacing(board) ? [...board.getPlaced()] : []);
  const read = (board: Stuff): string => (MixinApi.isVisible(board) ? board.getLong() : '');

  it('is refused whole, with nothing spent, while a glass or the board is wanting', async () => {
    const rum = venue.getContents().find((c) => c.getTemplatePath() === '/goods/cuisine/thing/drink/spirit-bottle/rum-light')!;
    const before = litres(rum);
    expect(await craftAs(maker, { recipeRef: 'tasting-flight', makerMode: 'self' })).toMatchObject({
      ok: false,
      reason: 'missing-tool',
      detail: 'tasting board',
    });
    await stock(`${ROOT}/thing/flight-board`);
    for (let i = 0; i < 3; i++) await stock(`${ROOT}/thing/serving-vessel/taster`);
    expect(await craftAs(maker, { recipeRef: 'tasting-flight', makerMode: 'self' })).toMatchObject({ ok: false, reason: 'no-glass' });
    expect(litres(rum)).toBe(before);
  });

  it('⭐ is four small glasses on a board, each its own drink, and the board says so word for word', async () => {
    await stock(`${ROOT}/thing/serving-vessel/taster`);
    await stock('/goods/cuisine/thing/crate/crate-of-limes');
    const lime = await craftAs(maker, { recipeRef: 'press-lime', makerMode: 'self' });
    expect(lime.ok).toBe(true);
    const out = await craftAs(maker, { recipeRef: 'tasting-flight', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    const board = (out as { output: Stuff }).output;
    expect(read(board)).toBe('Four small glasses on a board: a dark ale, a dry red wine, a daiquiri and a gin and tonic.');
    const glasses = on(board);
    expect(glasses.map((g) => slot(g).getPayload()?.recipeId)).toEqual(['pint', 'glass-of-red', 'daiquiri', 'gin-tonic']);
    expect(glasses.map((g) => slot(g).getPayload()?.maker ?? '')).toEqual(glasses.map(() => maker.getIdentityPath() ?? ''));
    // Three centiliters of each; the shaken one has its share of the shaker's ice in it, and no more.
    for (const [i, g] of glasses.entries()) {
      expect(litres(g), String(i)).toBeGreaterThanOrEqual(0.03 - 1e-9);
      expect(litres(g), String(i)).toBeLessThan(0.04);
    }
    // The ale, never the lager: `of` says which beer.
    expect(slot(glasses[0]!).getPayload()?.makeup?.map((e) => e.materialPath)).toEqual(['/trade/brewing/idea/material/ale']);
    // The same daiquiri, small: its proportions are the whole one's.
    expect((await craftAs(maker, { recipeRef: 'press-lime', makerMode: 'self' })).ok).toBe(true);
    const whole = await craftAs(maker, { recipeRef: 'daiquiri', makerMode: 'self' });
    expect(whole.ok, JSON.stringify(whole)).toBe(true);
    const shares = (g: Stuff) =>
      Object.fromEntries((slot(g).getPayload()?.makeup ?? []).map((e) => [e.materialPath, Number(e.fraction.toFixed(4))]));
    expect(shares(glasses[2]!)).toEqual(shares((whole as { output: Stuff }).output));
    ((whole as { output: Stuff }).output as CraftVessel).wash();

    // It is carried, and the glasses go with it.
    ContainmentApi.move(board as never, maker as never);
    expect(on(board)).toHaveLength(4);
    for (const g of glasses) expect(MixinApi.isContainable(g) && g.getContainer()).toBe(maker);

    // A glass drunk off is not on the list.
    slot(glasses[2]!).setAmount(Quantity.of(0, 'L'));
    expect(read(board)).toBe('Three small glasses on a board: a dark ale, a dry red wine and a gin and tonic.');
    for (const g of glasses) slot(g).setAmount(Quantity.of(0, 'L'));
    expect(read(board)).toMatch(/^A paddle of dark wood/);
  });

  it('takes no choices, and nothing it does not know', async () => {
    const out = await craftAs(maker, { recipeRef: 'tasting-flight', makerMode: 'self', chosen: [{ word: 'olives', stuff: [] }] });
    expect(out).toMatchObject({ ok: false, reason: 'nothing-to-choose' });
  });
});

describe('trade-hospitality — the menu, every line', () => {
  const pressed: Record<string, Stuff> = {};

  it('the presses yield real juice into pool bottles that the sours then draw from', async () => {
    for (const id of PRESSES) {
      const out = await craftAs(maker, { recipeRef: id, makerMode: 'self' });
      expect(out.ok, `${id}: ${JSON.stringify(out)}`).toBe(true);
      const bottle = (out as { output: Stuff }).output;
      expect(litres(bottle)).toBeGreaterThan(0);
      pressed[id] = bottle;
    }
    // The lime sours want ~0.1 L between them, the lemon ones 0.06 L:
    // more presses TOP UP the day's bottle (one juice bottle, not one per lime).
    const limeBefore = litres(pressed['press-lime']!);
    for (let i = 0; i < 4; i++) {
      const out = await craftAs(maker, { recipeRef: 'press-lime', makerMode: 'self' });
      expect(out.ok, `press-lime ${i}: ${JSON.stringify(out)}`).toBe(true);
    }
    expect(litres(pressed['press-lime']!)).toBeCloseTo(limeBefore + 4 * 0.03, 6);
    const out = await craftAs(maker, { recipeRef: 'press-lemon', makerMode: 'self' });
    expect(out.ok).toBe(true);
    expect((out as { output: Stuff }).output).toBe(pressed['press-lemon']);
  });

  it('every one of the 24 lines is orderable and consumes real matter', async () => {
    const gin = (venue as unknown as { getContents(): Stuff[] })
      .getContents()
      .find((c) => c.getTemplatePath() === '/goods/cuisine/thing/drink/spirit-bottle/gin')!;
    const ginBefore = litres(gin);
    const served: Record<string, CraftVessel> = {};
    for (const id of MENU) {
      const out = await craftAs(maker, { recipeRef: id, makerMode: 'self' });
      expect(out.ok, `${id}: ${JSON.stringify(out)}`).toBe(true);
      const drink = (out as { output: Stuff }).output as CraftVessel;
      expect(drink).toBeInstanceOf(CraftVessel);
      expect(litres(drink)).toBeGreaterThan(0);
      expect(drink.isSoiled()).toBe(true);
      served[id] = drink;
      // Move the served glass out of the pool's way (the patron takes it).
      ContainmentApi.move(drink as never, maker as never);
    }
    // Real matter: the gin bottle fell by the gin lines' draws.
    expect(litres(gin)).toBeLessThan(ginBefore - 0.2);

    // A garnish is a thing IN the glass.
    for (const id of ['martini', 'gin-tonic', 'negroni', 'manhattan', 'aperol-spritz']) {
      const g = served[id]!;
      expect(g.getContents().length, `${id} garnish`).toBeGreaterThan(0);
    }
    // Ice on the iced ones, none on the neat ones.
    for (const id of ['gin-tonic', 'moscow-mule', 'mojito', 'old-fashioned', 'soft-drink']) {
      expect(served[id]!.getIceKg(), `${id} ice`).toBeGreaterThan(0);
    }
    for (const id of ['martini', 'daiquiri', 'gimlet', 'coffee', 'glass-of-red']) {
      expect(served[id]!.getIceKg(), `${id} no ice`).toBe(0);
    }
    // The technique is the tool's.
    expect(served['martini']!.getTechnique()).toBe('stirred');
    expect(served['daiquiri']!.getTechnique()).toBe('shaken');
    expect(served['mojito']!.getTechnique()).toBe('muddled');
    expect(served['gin-tonic']!.getTechnique()).toBe('built');
    // Carbonation rides the payload; the glass is the recipe's.
    expect(
      new BlendLabel(slot(served['aperol-spritz']!).getPayload(), slot(served['aperol-spritz']!).getMaterial()).tags(),
    ).toContain('carbonated');
    expect(served['pint']!.getTemplatePath()).toBe(`${ROOT}/thing/serving-vessel/pint`);
    expect(served['glass-of-sparkling']!.getTemplatePath()).toBe(`${ROOT}/thing/serving-vessel/flute`);
    expect(served['moscow-mule']!.getTemplatePath()).toBe(`${ROOT}/thing/serving-vessel/copper-mug`);
  });

  it('⚠ an iced drink is read to an end while the clock runs (it emptied the stack, and the drinker could do nothing more)', async () => {
    const out = await craftAs(maker, { recipeRef: 'gin-tonic', makerMode: 'self' });
    expect(out.ok, JSON.stringify(out)).toBe(true);
    const glass = (out as { output: Stuff }).output as CraftVessel;
    tickMs = 5;
    try {
      expect(glass.getBulkAmount('interior').rawValue()).toBeGreaterThan(0.19);
      expect(glass.getTemperature().rawValue()).toBeLessThan(295);
    } finally {
      tickMs = 0;
    }
    glass.wash();
  });

  it('⭐ every word that names a line of the menu names it still, with the makers of its bottles in the same book', () => {
    const cat = StuffApi.findByTemplatePath<RecipeCatalogue>('/platform/idea/catalogue/RecipeCatalogue')!;
    for (const id of MENU) {
      const recipe = cat.getRecipe(id)!;
      expect(cat.findByKeyword(recipe.getName())?.getRecipeId(), recipe.getName()).toBe(id);
    }
    for (const [word, id] of [['cola', 'soft-drink'], ['tonic', 'soft-drink'], ['coffee', 'coffee'], ['wine', null], ['gin and tonic', null], ['flight', 'tasting-flight'], ['tasting flight', 'tasting-flight'], ['red', 'glass-of-red'], ['white', 'glass-of-white'], ['beer', 'pint'], ['ale', 'pint']] as const) {
      expect([word, cat.findByKeyword(word)?.getRecipeId() ?? null]).toEqual([word, id]);
    }
  });

  it('the coupe pool bounds service: the rack runs dry, a washed coupe serves again', async () => {
    let made = 0;
    let decline: unknown = null;
    for (let i = 0; i < 20; i++) {
      const out = await craftAs(maker, { recipeRef: 'martini', makerMode: 'self' });
      if (!out.ok) {
        decline = out;
        break;
      }
      made++;
      ContainmentApi.move((out as { output: Stuff }).output as never, maker as never);
    }
    expect(decline).toMatchObject({ ok: false, reason: 'no-glass', detail: `${ROOT}/thing/serving-vessel/coupe` });
    // Twelve coupes racked, six already served above.
    expect(made).toBe(6);

    // Bus one, wash it at the basin, rack it: it serves again.
    const dirty = (maker.getContents() as Stuff[]).find(
      (c) => c.getTemplatePath() === `${ROOT}/thing/serving-vessel/coupe`,
    )!;
    ContainmentApi.move(dirty as never, venue as never);
    (dirty as CraftVessel).wash();
    expect((dirty as CraftVessel).isClaimable()).toBe(true);
    const again = await craftAs(maker, { recipeRef: 'martini', makerMode: 'self' });
    expect(again.ok, JSON.stringify(again)).toBe(true);
    expect((again as { output: Stuff }).output).toBe(dirty);
  });
});

/**
 * ⭐ alpha-places W0 checks 4 and 5 — asked of the shipped substrate before
 * the Buttonwood was authored (plan D17, D18).
 */
describe('alpha-places W0 — a counter behind the bar, and a role behind it', () => {
  it('⚠ check 4 (D18): an order\'s craft does NOT reach goods standing on a Stock counter — by design', async () => {
    // `gatherMatter` descends one level into open room containers, but never
    // a PricedOffer: *goods for sale are the shop's until they are bought*.
    // So an unpriced back counter of import lines cannot feed the barista —
    // the Buttonwood's supplies must stand where the bar's do (on the floor
    // of the room, or in a plain open container), not on a `Stock` row.
    const sack = venue
      .getContents()
      .find((c) => c.getTemplatePath() === '/goods/cuisine/thing/larder/coffee-sack')!;
    expect(sack).toBeDefined();
    const counter = makeStuff(() => new StockCounter());
    ContainmentApi.move(counter as never, venue as never);
    ContainmentApi.move(sack as never, counter as never);
    try {
      const out = await craftAs(maker, { recipeRef: 'coffee', makerMode: 'self' });
      expect(out).toMatchObject({ ok: false, reason: 'insufficient-input' });
    } finally {
      ContainmentApi.move(sack as never, venue as never);
    }
    // The positive control: the same sack on the floor feeds it.
    const back = await craftAs(maker, { recipeRef: 'coffee', makerMode: 'self' });
    expect(back.ok, JSON.stringify(back)).toBe(true);
    ContainmentApi.move((back as { output: Stuff }).output as never, maker as never);
  });

  it('⭐ check 5 (D17): an Extra on shift in a `fulfills` seat makes the order — its post is its competence', async () => {
    // Found first as a FAILURE: `canMakeImpl` read `seededBandFor` — the
    // `competence:` claims only a `Cast` row can author — so *a* barista
    // (an Extra, no dossier) read the floor and refused coffee
    // `not-learned`. Fixed at the reader: a role keeps no competence of its
    // own (`Extra.holdsCompetence()`), and is as able as its seat HERE.
    await rememberDisciplines();
    const BIZ = '/world/test/buttonwood/idea/business';
    const biz = makeStuffAtPath(() => new Business(), BIZ);
    biz.positions = [{ key: 'barista', label: 'at the counter', wageRate: 0, fulfills: ['bartending'] }];
    biz.setOperatingLocations([venue.getTemplatePath()!]);
    biz.setCall('rota');
    const barista = makeStuff(() => new Extra());
    ContainmentApi.move(barista as never, venue as never);
    const canMake = (who: Stuff) =>
      ExecutionContextApi.runRoot(null, 'menu.test', () => {
        ExecutionContextApi.tagActingAuthor(who);
        return CraftingApi.canMake('coffee');
      }, { acting: { boundary: 'test' } });

    // Off the post, a role is no more able than the street.
    expect(await canMake(barista)).toBe(false);

    (barista as unknown as { employments: unknown[] }).employments = [
      { organizationPath: BIZ, positionKey: 'barista', status: 'on-shift', hiredAt: 0, onShiftSince: now },
    ];
    expect(barista.isFulfilling('bartending')).toBe(true);
    expect(await canMake(barista)).toBe(true);

    // ⭐ And `order`'s maker: a patron asks, the house calls the barista.
    const patron = makeStuff(() => new TestBartender());
    ContainmentApi.move(patron as never, venue as never);
    ContainmentApi.move(maker as never, patron as never); // the test's own bartender steps out of the room
    try {
      const out = await craftAs(patron, { recipeRef: 'coffee', makerMode: 'fulfilling-bartender' });
      expect(out.ok, JSON.stringify(out)).toBe(true);
      // ⭐ The craft names the hand that made it, and the shipped coffee row
      // authors its serving words: *The barista pours you a coffee.*
      const made = out as { maker?: Stuff };
      expect(made.maker).toBe(barista);
      barista.setShortDescription('barista');
      expect(CraftingApi.recipes().getRecipe('coffee')!.getServedLine(made.maker!, '⊙2')).toBe(
        "The barista pours you a coffee. That's ⊙2.",
      );
      // A cocktail authors none: the bar's shipped line stands.
      expect(CraftingApi.recipes().getRecipe('martini')!.getServedLine(made.maker!, '⊙2')).toBeNull();
    } finally {
      ContainmentApi.move(maker as never, venue as never);
    }
  });
});
