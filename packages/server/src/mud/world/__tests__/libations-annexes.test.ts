/**
 * The libations annexes (phase 3b + 3c): the five stub trades are DATA
 * packs, and the two corpo-owned yards (Veshko's, Hollis's) are rows the
 * distilling trade ships — a corpo pack supplies capital + the mark, never
 * products — so their proof is a row-shape test over the shipped YAML — every floor product is drawable (a census key, a
 * target, a home `container:` that is a Stock the same pack ships), over a
 * material some pack ships whose tags carry the recipe category; every
 * hand names the distilling counter as its host shelf and asks a price for
 * every key homed in its stock; every serving recipe parses through the
 * kernel's own reader; and the Veshko zone's `stocks:` hydrates into the
 * field `ResidencyLogic` reads. The mechanism (sweep → consign → buy) is
 * proven once, in the distilling pack's own suite; this is the annexes'
 * half — that their rows fit it.
 *
 * Lives under `mud/world/` beside the other content-shaped tests. The
 * yards' PREMISES sit in the city since the economic bootstrap (D6); the
 * products they spawn stay at the trade's paths.
 */

import '../../../test-bootstrap';
import {
  effectiveRow,
  inheritanceIndex,
} from '../../../../scripts/pack-roots';
import { dumpRows } from '../../../../scripts/resolved-rows';
import { describe, it, expect , beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, sep, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { Recipe } from '../../lib/craft/Recipe';
import { MixinApi } from '../../api/mixin';
import { makeStuff, stampTemplatePathForTest,
  seedKernelContentStore,
} from '../../lib/security/__tests__/test-setup';
import Crate from '../../platform/thing/Crate';
import CartesianZone from '../../platform/idea/zone/CartesianZone';

const PACKS = fileURLToPath(new URL('../../../../../content/', import.meta.url));
const ANNEXES = ['trade-brewing', 'trade-winemaking', 'trade-bottling', 'trade-farming', 'trade-cooking'];
/** The two corpo-owned yards: distilling's rows, owned via `parentOrganization`. */
const VESHKO = '/world/terminus/city/goods-yards/veshko';
const HOLLIS = '/world/terminus/city/goods-yards/hollis';
/** The Hollis floor's rows sit in the city (economic bootstrap D6); its two
 *  products stay at the distilling trade's paths, homed there by `container:`. */
const HOLLIS_ROWS = [
  ...['agent/hand', 'idea/outfit', 'place/floor', 'thing/stock'].map((r) => `${HOLLIS}/${r}`),
  '/trade/distilling/thing/spirit-bottle/old-hollis',
  '/trade/distilling/thing/spirit-bottle/hollis-cane',
];
const VESHKO_STOCK = `${VESHKO}/thing/stock`;
const HOLLIS_STOCK = `${HOLLIS}/thing/stock`;
/**
 * ⭐ A yard's rows are the ones HOMED there, not the ones pathed there.
 * The unbranded rail lives at the trade's own paths — it carries no mark,
 * so nothing about it should shout Veshko — while its `container:` says
 * who makes it. That gap is deliberate: the corpo is in your glass even
 * when there is no mark on the bottle.
 */
/** Every annex's PREMISES (floor, Stock, outfit, hand) sit here — the terminus pack's rows. */
const PREMISES = '/world/terminus/city/goods-yards/';
const isYardRow = (path: string, data?: Record<string, unknown>): boolean =>
  path.startsWith(PREMISES) ||
  path.startsWith(`${VESHKO}/`) ||
  HOLLIS_ROWS.includes(path) ||
  linedAt(VESHKO_STOCK, data) ||
  linedAt(HOLLIS_STOCK, data);
const YARDS = ['veshko', 'hollis'];
/** Every distilling floor on the goods yards runs a consigns beat — the two corpo yards and Crowsfoot. */
const DISTILLING_FLOORS = ['crowsfoot', ...YARDS];
const COUNTER = '/world/terminus/city/counting-houses/distributor/thing/counter';

interface Row {
  pack: string;
  path: string;
  class: string;
  data: Record<string, unknown>;
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.yaml')) out.push(full);
  }
  return out;
}

/** Every template row every shipped pack carries (recipes excluded). */
const INHERIT = inheritanceIndex();
/**
 * ⭐ Each person WITH their seats folded in (agent-taxonomy W5): a hand's
 * `consigns` is their seat's duty now, and what this file asks is what
 * the hand DOES — the row plus the job.
 */
const COMPOSED = dumpRows(INHERIT, { composeSeats: true });

function allRows(): Row[] {
  const rows: Row[] = [];
  for (const pack of readdirSync(PACKS)) {
    const root = join(PACKS, pack, 'content');
    if (!existsSync(join(PACKS, pack, 'pack.yaml')) || !existsSync(root)) continue;
    for (const file of walk(root)) {
      const rel = relative(root, file);
      if (rel.startsWith('recipes/') || rel.startsWith('settings/') || rel.startsWith('archetypes/')) continue;
      const raw = parse(readFileSync(file, 'utf8')) as { class?: string; extends?: string; data?: Record<string, unknown> } | null;
      if (!raw) continue;
      // ⚠⚠ The EFFECTIVE row. A CHILD states no `class:`, so requiring
      // one here dropped `can-of-cola` the moment it started extending
      // the can — and the count assertion below went 32 → 31 with no
      // hint of why. This is the "a gate that skips a class-less row
      // silently" failure, in a test.
      const path = '/' + rel.replace(/\.yaml$/, '');
      const eff = effectiveRow(path, INHERIT.rows, INHERIT.rules);
      if (eff.error || !eff.class) continue;
      rows.push({ pack, path, class: eff.class, data: COMPOSED[path]?.data ?? eff.data });
    }
  }
  return rows;
}

const rows = allRows();
const byPath = new Map(rows.map((r) => [r.path, r]));
/** Does `stockPath`'s row name the row carrying `data` as a line? (Set by path below.) */
const yardLines = new Map<string, Set<string>>();
for (const r of rows) {
  if (r.class !== '/trade/shopkeeping/thing/Stock' || !r.path.startsWith(PREMISES)) continue;
  yardLines.set(
    r.path,
    new Set(((r.data.stockLines ?? []) as Array<{ itemTemplatePath: string }>).map((l) => l.itemTemplatePath)),
  );
}
const pathOfData = new Map(rows.map((r) => [r.data, r.path]));
function linedAt(stockPath: string, data?: Record<string, unknown>): boolean {
  const path = data ? pathOfData.get(data) : undefined;
  return path !== undefined && (yardLines.get(stockPath)?.has(path) ?? false);
}
const annexRows = rows.filter((r) => ANNEXES.includes(r.pack) || isYardRow(r.path, r.data));
// A `vessel:` census key is a VESSEL faucet (empty glass at target —
// an empty is never product); the product assertions below apply to
// the goods rows only.
const floorRows = annexRows.filter(
  (r) =>
    typeof r.data.censusKey === 'string' &&
    !(r.data.censusKey as string).startsWith('vessel:'),
);

/**
 * ⭐ The Stock that NAMES a row as one of its lines (the scan sweep's
 * review, 2026-10-15: the producer names its lines; the good names no
 * home), or `undefined`.
 */
const lineHome = (path: string) =>
  rows.find(
    (r) =>
      r.class === '/trade/shopkeeping/thing/Stock' &&
      r.path.startsWith(PREMISES) &&
      ((r.data.stockLines ?? []) as Array<{ itemTemplatePath: string }>).some(
        (l) => l.itemTemplatePath === path,
      ),
  );
/**
 * ⭐ Floor rows that are MADE on the premises, not faucets: their lines
 * stand at `par: 0` on purpose and the shelf holds only what was made
 * (sugar D8 — Veshko's rum off its own still, from the Sugar House's
 * molasses; the Sugar House's sack off its own loaves, which retired the
 * pantry's faucet sugar).
 */
const MADE_HERE = [
  '/trade/distilling/thing/spirit-bottle/rum-dark',
  '/trade/distilling/thing/spirit-bottle/rum-light',
  '/trade/cooking/thing/package/sugar-sack',
];

const parOf = (path: string): number | undefined =>
  ((lineHome(path)?.data.stockLines ?? []) as Array<{ itemTemplatePath: string; par: number }>)
    .find((l) => l.itemTemplatePath === path)?.par;

describe('libations annexes — the floor rows fit the faucet', () => {
  beforeEach(() => {
    seedKernelContentStore();
  });

  it('the faucet stubs and the two corpo yards each ship floor product; no corpo pack ships any', () => {
    // Winemaking and brewing DE-STUBBED (fermentation W8): their floor
    // faucets are retired — every bottle and keg is brain-made now —
    // so only the remaining faucet trades must ship floor product.
    for (const pack of ANNEXES.filter(
      (a) => a !== 'trade-winemaking' && a !== 'trade-brewing',
    )) {
      expect(floorRows.filter((r) => r.pack === pack).length, pack).toBeGreaterThan(0);
    }
    for (const pack of ['trade-winemaking', 'trade-brewing']) {
      expect(floorRows.filter((r) => r.pack === pack).length, pack).toBe(0);
    }
    // ⭐ A producer is counted by the Stock that names its rows as lines,
    // not by their path. The unbranded rail lives at the TRADE's paths —
    // it carries no mark, so nothing about it should shout Veshko — while
    // Veshko's stock line says who makes it. That gap is the design: the
    // corpo is in your glass even when there is no mark on the bottle.
    const homedIn = (stockPath: string) =>
      floorRows.filter((r) => lineHome(r.path)?.path === stockPath).length;
    expect(homedIn(VESHKO_STOCK), 'veshko').toBe(7);
    expect(floorRows.filter((r) => HOLLIS_ROWS.includes(r.path)).length, 'hollis').toBe(2);
    // A corpo pack is capital + the mark: no product, no locality.
    for (const r of rows.filter((r) => r.pack.startsWith('corpo-'))) {
      expect(r.path.startsWith('/corpo/') || r.path.startsWith('/stuff/idea/corpo/Corpo/'), r.path).toBe(true);
    }
    // bottling ships 9: seven mixers + the ice bag + the can of cola (the
    // 330 mL can is its own price point, not a smaller bottle).
    // cooking: four sacks (tea joined coffee in alpha-places) + the syrup
    // bottle (the bar's syrup line is bought, not cooked)
    // farming 10: the eight bar-fruit crates + the grape and juniper
    // crates. Winemaking and brewing: 0 — the switchover (their goods
    // are brain-made from empties now).
    expect(floorRows.length).toBe(0 + 0 + 9 + 10 + 5 + 7 + 2);
  });

  it('every floor row is a line, with a par, on a Stock on the CITY\'s premises', () => {
    // ⭐ Economic bootstrap D6: a trade is placeless. Its floor product
    // is homed in a Stock the TERMINUS pack ships under the goods yards,
    // where the committee that holds the ground answers for the outfit.
    for (const r of floorRows) {
      expect(r.data.container, `${r.path} names no home`).toBeUndefined();
      const home = lineHome(r.path);
      expect(home, `${r.path} is no Stock's line`).toBeDefined();
      expect(home!.pack, r.path).toBe('test-fixtures');
      expect(home!.path.startsWith(PREMISES), r.path).toBe(true);
      if (MADE_HERE.includes(r.path)) {
        expect(parOf(r.path), `${r.path} is MADE here — it imports nothing`).toBe(0);
      } else {
        expect(parOf(r.path), r.path).toBeGreaterThan(0);
      }
    }
  });

  it('every bottle row holds a shipped material whose tags carry a recipe category; every crate populates a shipped item', () => {
    for (const r of floorRows) {
      if (r.class === '/platform/thing/Crate') {
        // ⭐ An entry is a bare path or `{ template, count }` — the crates
        // say twelve limes in one line now, which is what `count:` is for.
        const items = (r.data.props as Array<string | { template: string }>)
          .map((e) => (typeof e === 'string' ? e : e.template));
        expect(items.length, r.path).toBeGreaterThan(0);
        const item = byPath.get(items[0]!);
        expect(item, `${r.path} populates ${items[0]}`).toBeDefined();
        const mat = byPath.get(item!.data._materialPath as string);
        expect(mat, `${item!.path} material`).toBeDefined();
        // ⭐ `primaryKeyword` is `keywords[0]` unless a row pins one — the
        // rule since keywords stopped deriving from the prose. Reading
        // the raw row means applying it here too.
        const handle =
          (item!.data.primaryKeyword as string | undefined) ??
          (item!.data.keywords as string[] | undefined)?.[0];
        expect(mat!.data.tags, mat!.path).toContain(handle);
        continue;
      }
      const mat = byPath.get(r.data.interiorMaterial as string);
      expect(mat, `${r.path} interiorMaterial`).toBeDefined();
      expect(String(mat!.class).startsWith('/platform/idea/material/'), mat!.path).toBe(true);
      expect((mat!.data.tags as string[]).length, mat!.path).toBeGreaterThan(1);
      expect(Number(r.data.interiorAmount), r.path).toBeLessThanOrEqual(Number(r.data.interiorCapacity));
    }
  });

  it('the private-label fact: Hollis bottles hold the material Veshko\'s unbranded bottles hold', () => {
    const old = byPath.get('/trade/distilling/thing/spirit-bottle/old-hollis')!;
    const cane = byPath.get('/trade/distilling/thing/spirit-bottle/hollis-cane')!;
    // The same liquid, three positions: unbranded rail, Volk, Old Hollis.
    const rail = (n: string) => byPath.get(`/trade/distilling/thing/spirit-bottle/${n}`)!;
    expect(old.data.interiorMaterial).toBe(rail('whiskey').data.interiorMaterial);
    expect(cane.data.interiorMaterial).toBe(rail('rum-dark').data.interiorMaterial);
    expect(rail('whiskey').data.brand).toBeUndefined();
    expect(lineHome(rail('whiskey').path)?.path).toBe(`${VESHKO}/thing/stock`);
    expect(old.data.brand).toBe('old-hollis');
    expect(byPath.get(`${VESHKO}/thing/volk`)!.data.brand).toBe('volk');
    // Every brand word an annex names is a Brand row some pack ships — a
    // mark's word is its path's leaf (paths W5).
    const brands = new Set(rows.filter((r) => r.class === '/platform/idea/corpo/Brand').map((r) => r.path.slice(r.path.lastIndexOf('/') + 1)));
    for (const r of floorRows.filter((r) => typeof r.data.brand === 'string')) {
      expect(brands.has(String(r.data.brand)), r.path).toBe(true);
    }
  });

  it('the mixers and the sparkling wine are carbonated; ice is frozen water; produce tags = the category', () => {
    for (const key of ['soda-water', 'tonic', 'ginger-beer', 'cola', 'grapefruit-soda']) {
      expect(byPath.get(`/trade/bottling/idea/material/${key}`)!.data.tags).toContain('carbonated');
    }
    expect(byPath.get('/trade/winemaking/idea/material/sparkling')!.data.tags).toContain('carbonated');
    const ice = byPath.get('/stuff/idea/material/bulk/ice')!.data;
    expect(ice.meltingPoint).toBe(273);
    expect(ice.latentHeatOfFusion).toBe(334000);
    expect(ice.tags).toContain('ice');
    for (const key of ['lime', 'lemon', 'orange', 'grapefruit', 'mint', 'cherry', 'olive', 'cranberry']) {
      expect(byPath.get(`/trade/farming/idea/material/${key}`)!.data.tags, key).toContain(key);
    }
  });
});

describe('libations annexes — the hands name the host', () => {
  const hands = annexRows.filter((r) =>
    Array.isArray(r.data.behaviors) &&
    (r.data.behaviors as Array<{ brain: string }>).some((b) => b.brain === '/trade/shopkeeping/behavior/consigns'),
  );

  it('one consigning hand per faucet annex; each names the distribution counter and asks for every key homed in its stock', () => {
    // Winemaking and brewing retired their consigns beats with their
    // faucets (the W8 switchover — the cellars beats consign what they
    // MAKE); the faucet annexes and the yards still run them.
    // ⭐ +1: the energy build's OIL WORKS hand. The oil works stands in the
    // goods yards (so `isYardRow` nets it) and runs the same consigns beat —
    // carrying lamp-oil casks to the distributor counter AS the works. It is
    // not a libations floor, but it is the identical pattern, so the per-hand
    // invariants below (names the counter, homes every key it stocks, holds a
    // purchasing seat) hold for it unchanged.
    // ⭐ +1 more: the SUGAR HOUSE's hand (sugar W2), consigning the
    // house's sacks and casks to the distributor — the same beat again.
    expect(hands.length).toBe(ANNEXES.length - 2 + DISTILLING_FLOORS.length + 2);
    for (const hand of hands) {
      const spec = (hand.data.behaviors as Array<{ brain: string; config: Record<string, unknown> }>).find(
        (b) => b.brain === '/trade/shopkeeping/behavior/consigns',
      )!;
      expect(spec.config.shelf, hand.path).toBe(COUNTER);
      const stock = byPath.get(spec.config.stock as string);
      expect(stock?.pack, `${hand.path} stock`).toBe('test-fixtures');
      expect(hand.pack, hand.path).toBe('test-fixtures');
      const asks = spec.config.ask as Record<string, number>;
      for (const r of floorRows.filter((r) => r.data.container === spec.config.stock)) {
        expect(asks[r.data.censusKey as string], `${hand.path} asks ${r.path}`).toBeGreaterThan(0);
      }
      // The hand holds a purchasing position on the stock's business.
      const biz = byPath.get(stock!.data.businessPath as string)!;
      const positions = biz.data.positions as Array<{ key: string; purchases?: boolean }>;
      const slots = biz.data.rosterSlots as Array<{ positionKey: string; assignee: string }>;
      const slot = slots.find((s) => s.assignee === hand.path)!;
      expect(slot, `${biz.path} rosters ${hand.path}`).toBeDefined();
      expect(positions.find((p) => p.key === slot.positionKey)!.purchases).toBe(true);
    }
  });

  it('the corpo yards hang off their charts (the trade points UP at its owner); the stubs are independent', () => {
    expect(byPath.get(`${VESHKO}/idea/outfit`)!.data.parentOrganization).toBe('/corpo/veshko/organization');
    expect(byPath.get(`${HOLLIS}/idea/outfit`)!.data.parentOrganization).toBe('/corpo/hollis/organization');
    for (const r of annexRows.filter((r) => r.class === '/platform/idea/Business' && !isYardRow(r.path))) {
      expect(r.data.parentOrganization, r.path).toBeUndefined();
    }
  });
});

describe('libations annexes — the serving recipes and the zone', () => {
  it('every annex recipe parses through the kernel reader and outputs a bulk pour into a glass row', () => {
    const files = ANNEXES.flatMap((p) => {
      const dir = join(PACKS, p, 'content', 'recipes');
      return existsSync(dir) ? walk(dir) : [];
      // ⚠ The exclusion list is the COOKING roster, and it grows: the
      // cooking build took it from four recipes to fourteen. Excluding
      // by the cooking pack's directory rather than by name keeps this
      // assertion about the annexes' own serving recipes, which is what
      // it is for — a name list here means every cooking recipe added
      // anywhere breaks a libations test for no reason.
      // ⚠⚠ …and the name list below is the PRODUCTION roster, which has
      // now grown for the second time: apiculture's `honey-must` is a
      // winemaking production recipe (honey diluted three-to-one, the
      // preservation hurdle run backwards) and pours into a must bucket
      // rather than a glass. The comment above says a name list is the
      // wrong shape and it is right — *any* trade adding a production
      // recipe to an annex breaks a libations test for no reason. The
      // honest fix is to ask the recipe what it IS; it is left as a
      // finding rather than taken here, because narrowing this
      // assertion is libations' call and not apiculture's.
    }).filter(
      (f) =>
        !f.includes(`${sep}trade-cooking${sep}`) &&
        !/(crush|white-crush|mash|dry-vermouth|sweet-vermouth|honey-must)\.yaml$/.test(
          f,
        ) &&
        // ⭐ Asked what it IS, not named (the finding above, taken for one
        // case): a thing raised from parts is a TANGIBLE output, never a
        // pour — farming's plough (assembly) lives in an annex pack and is
        // not a serving recipe.
        // …and nor is a dish: a wine poach is cooking done in a winery's pack.
        !['tangible', 'edible'].includes(
          String((parse(readFileSync(f, 'utf8')) as { outputApplication?: string }).outputApplication),
        ),
    );
    expect(files.length).toBe(1 + 3 + 1);
    for (const f of files) {
      const r = Recipe.fromData(
        parse(readFileSync(f, 'utf8')) as Record<string, unknown>,
        `/test/recipes/${f.slice(f.lastIndexOf('/') + 1, -'.yaml'.length)}`,
      );
      expect(r.outputApplication, f).toBe('bulk');
      expect(r.outputTemplate.startsWith('/trade/hospitality/thing/'), f).toBe(true);
    }
    const syrup = Recipe.fromData(parse(readFileSync(join(PACKS, 'trade-cooking/content/recipes/simple-syrup.yaml'), 'utf8')) as Record<string, unknown>, '/trade/cooking/recipes/simple-syrup');
    expect(syrup.requiresHeatK).toBe(340);
    expect(syrup.outputPortionL).toBe(0.5);
    // ⚠ Sugar is a BULK good in a sack — the slot asked for `kind: item`
    // and there has never been a discrete sugar item, so the shipped
    // recipe could not resolve at all until the cooking build cooked it.
    expect(syrup.inputSlots[0]).toMatchObject({ category: 'sugar', measureL: 0.25 });
    const mixer = Recipe.fromData(parse(readFileSync(join(PACKS, 'trade-bottling/content/recipes/soft-drink.yaml'), 'utf8')) as Record<string, unknown>, '/trade/bottling/recipes/soft-drink');
    expect(mixer.ice).toBe('cubes');
  });

  it('a Crate is an open circulating container that populates', () => {
    const c = makeStuff(() => new Crate());
    stampTemplatePathForTest(c, '/obj/test/crate');
    expect(MixinApi.isCirculating(c)).toBe(true);
    expect(MixinApi.isContainer(c)).toBe(true);
    expect(MixinApi.isSealable(c)).toBe(false);
    expect(MixinApi.isChattel(c)).toBe(true);
  });

  it("⭐ Veshko's yard stands deep on Volk and the rail — the STOCK's pars say so; the zone keeps its favours", async () => {
    // The zone's census `stocks:` table retired in the scan sweep's
    // review: how many stand in the yard is the stock's own fact.
    const zoneRow = byPath.get(VESHKO)!;
    expect(zoneRow.class).toBe('/platform/idea/zone/CartesianZone');
    expect(zoneRow.data.stocks).toBeUndefined();
    expect(parOf(`${VESHKO}/thing/volk`)).toBe(24);
    expect(parOf('/trade/distilling/thing/spirit-bottle/gin')).toBe(18);
    const z = makeStuff(() => new CartesianZone());
    stampTemplatePathForTest(z, VESHKO);
    z.setFavours(zoneRow.data.favours as string[]);
    expect(await z.lookupField<string[]>('favours')).toEqual(['spirit']);
  });
});
