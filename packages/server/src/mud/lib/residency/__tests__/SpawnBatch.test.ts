/**
 * **One sweep stands a region at target** (libations 1f).
 *
 * The shipped sweep drew ONE item per region per sweep — a trickle that
 * could never stand a producer's floor at target on a fresh boot. This
 * covers the two changes that make it a faucet: the per-region
 * draw-until-decline loop (capped by `residency.spawn.perRegionCap`),
 * and the TEMPLATE-derived candidate set — a row with an authored
 * `censusKey` + home `container:` is drawable before any instance of it
 * exists, and is drawn only for the region its container lives in.
 *
 * Drives the real `ResidencyApi.spawnNow()` with the world's edges
 * stubbed: the mode + cap dials, the template query, the clone, the
 * class-composition check and the zone lookup.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ResidencyApi } from '../../../api/residency';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import { AppApi } from '../../../api/app';
import { ZoneApi } from '../../../api/zone';
import { ContainmentApi } from '../../../api/containment';
import { PersistApi } from '../../../api/persist';
import { AppSettingKeys } from '../../config/AppSettings';
import { Template } from '../../stuff/Template';
import { CirculatingMixin } from '../Circulating';
import Good from '../../stuff/Good';
import Locale from '../../../platform/place/Locale';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class TestGood extends CirculatingMixin(Good) {}

const REGION = '/test/spawn/spawn-batch-zone';
const STOCK = '/test/spawn/spawn-batch-zone/thing/stock';

let room: Locale;
let settings: Record<string, string>;

/**
 * A row that says it appears from nothing: authored key and target, no
 * live instance. (A row no longer names a home — `container:` is
 * runtime-only since the scan sweep's review.)
 */
function row(path: string, censusKey: string, regionTarget: number) {
  return {
    path,
    class: '/platform/thing/TestGood',
    data: { censusKey, regionTarget },
    isAbstract: () => false,
  } as unknown as Template;
}

describe('the spawn sweep — draw until the region declines', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    settings = {
      [AppSettingKeys.residencySpawnMode]: 'enforce',
      [AppSettingKeys.residencySpawnPerRegionCap]: '64',
    };
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) => settings[key] ?? '');
    // The "stock counter" the rows name — a live room the mints land in,
    // so the census counts them in the row's own region.
    room = makeStuff(() => new Locale());
    stampTemplatePathForTest(room, STOCK);
    vi.spyOn(ZoneApi, 'resolveZoneForPath').mockResolvedValue({
      getTemplatePath: () => REGION,
      lookupField: async () => undefined,
    } as never);
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(TestGood);
    // The region exists because something circulates in it: the census
    // is taken over live stock, and a region nothing stands in is never
    // drawn for. One seed good, its own target already met.
    const seed = makeStuff(() => new TestGood());
    stampTemplatePathForTest(seed, '/test/spawn/thing/seed');
    seed.setCensusKey('seed');
    seed.regionTarget = 0;
    ContainmentApi.move(seed as never, room as never);
    vi.spyOn(Template, 'findWhereDataHas').mockResolvedValue([
      row('/test/spawn/thing/ale', 'keg:ale', 2),
      row('/test/spawn/thing/gin', 'spirit:gin', 3),
      row('/test/spawn/thing/volk', 'spirit:vodka', 4),
    ]);
    vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
      const g = makeStuff(() => new TestGood());
      stampTemplatePathForTest(g, path);
      const key =
        { ale: 'keg:ale', gin: 'spirit:gin', volk: 'spirit:vodka', stray: 'stray' }[
          path.split('/').pop()!
        ] ?? path;
      g.setCensusKey(key);
      g.regionTarget = 99;
      // Placed by the test, so the census counts it in the region: the
      // sweep itself places nothing.
      ContainmentApi.move(g as never, room as never);
      return g as unknown as Stuff;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  function countOf(key: string): number {
    return (room.getContents() as Stuff[]).filter(
      (s) => (s as TestGood).getCensusKey() === key,
    ).length;
  }

  it('a fresh world reaches every row’s target in ONE sweep, and places nothing on the next', async () => {
    const first = await ResidencyApi.spawnNow();
    expect(first.placed).toBe(2 + 3 + 4);
    expect(countOf('keg:ale')).toBe(2);
    expect(countOf('spirit:gin')).toBe(3);
    expect(countOf('spirit:vodka')).toBe(4);
    // The region declined exactly once — at the end of its loop.
    expect(first.declined).toBe(1);

    const second = await ResidencyApi.spawnNow();
    expect(second.placed).toBe(0);
    expect(second.declined).toBe(1);
  });

  it('a mint that stands nowhere counts where its row is, and a second sweep mints nothing', async () => {
    // As in the world: the real clone places nothing, so the mint's region is its
    // own template path's, which is not the zone the live stock stands in.
    vi.spyOn(ZoneApi, 'resolveZoneForPath').mockImplementation((async (path: string) =>
      path.startsWith('/test/spawn/thing/')
        ? null
        : { getTemplatePath: () => REGION, lookupField: async () => undefined }) as never);
    vi.mocked(StuffApi.clone).mockImplementation((async (path: string) => {
      const g = makeStuff(() => new TestGood());
      stampTemplatePathForTest(g, path);
      g.setCensusKey({ ale: 'keg:ale', gin: 'spirit:gin', volk: 'spirit:vodka' }[path.split('/').pop()!] ?? path);
      g.regionTarget = 99;
      return g as unknown as Stuff;
    }) as never);
    expect((await ResidencyApi.spawnNow()).placed).toBe(2 + 3 + 4);
    expect((await ResidencyApi.spawnNow()).placed).toBe(0);
    expect((await ResidencyApi.spawnNow()).placed).toBe(0);
  });

  it('the per-region cap holds', async () => {
    settings[AppSettingKeys.residencySpawnPerRegionCap] = '5';
    const report = await ResidencyApi.spawnNow();
    expect(report.placed).toBe(5);
    // Capped, not declined: the region still wants more.
    expect(report.declined).toBe(0);
  });

  it('observe mode reports and places nothing', async () => {
    settings[AppSettingKeys.residencySpawnMode] = 'observe';
    const report = await ResidencyApi.spawnNow();
    expect(report.placed).toBe(0);
    expect(room.getContents().length).toBe(1); // the seed alone
  });
});

/**
 * **A kind draws through its children, never itself** (thing-rows audit).
 *
 * The wand kind is `abstract` and states `censusKey` + `regionTarget`;
 * its rows inherit both. The real `Template.findWhereDataHas` runs here
 * over a stubbed store, so the inheritance-aware query returns the kind
 * AND its children — and the sweep must clone only the children. (Before
 * the fix it drew the kind, `clone` refused `abstract-row`, and the catch
 * stopped the region's loop.) A child stating its own `regionTarget: 0`
 * (the cursed wand) is never drawn.
 */
describe('the spawn sweep — a kind with a census key', () => {
  const KIND = '/test/spawn/thing/wand';
  const FIRE = '/test/spawn/thing/magic/wand-of-fire';
  const STONE = '/test/spawn/thing/magic/wand-of-stone';
  const CURSED = '/test/spawn/thing/magic/wand-of-fire-cursed';
  const docs: Record<string, unknown>[] = [
    {
      path: KIND,
      abstract: true,
      class: '/platform/thing/TestGood',
      data: { censusKey: 'wand', regionTarget: 2 },
    },
    { path: FIRE, extends: KIND, data: { shortDescription: 'a fire wand' } },
    { path: STONE, extends: KIND, data: { shortDescription: 'a stone wand' } },
    { path: CURSED, extends: FIRE, data: { regionTarget: 0 } },
  ];

  beforeEach(() => {
    installV1QuantityMarshallers();
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    vi.spyOn(AppApi, 'setting').mockImplementation(
      (key: string) =>
        ({
          [AppSettingKeys.residencySpawnMode]: 'enforce',
          [AppSettingKeys.residencySpawnPerRegionCap]: '64',
        })[key] ?? '',
    );
    room = makeStuff(() => new Locale());
    stampTemplatePathForTest(room, STOCK);
    vi.spyOn(ZoneApi, 'resolveZoneForPath').mockResolvedValue({
      getTemplatePath: () => REGION,
      lookupField: async () => undefined,
    } as never);
    vi.spyOn(ZoneApi, 'isFolderClass').mockResolvedValue(false);
    vi.spyOn(StuffApi, 'loadClassByPath').mockResolvedValue(TestGood);
    const seed = makeStuff(() => new TestGood());
    stampTemplatePathForTest(seed, '/test/spawn/thing/seed');
    seed.setCensusKey('seed');
    seed.regionTarget = 0;
    ContainmentApi.move(seed as never, room as never);
    // The three query shapes the template reads speak: a data key, the
    // rows naming a parent, and one row by path.
    vi.spyOn(PersistApi, 'find').mockImplementation((async (
      _collection: string,
      query: Record<string, unknown>,
    ) => {
      if ('data.censusKey' in query) {
        return docs.filter((d) => 'censusKey' in (d.data as object));
      }
      if ('extends' in query) return docs.filter((d) => typeof d.extends === 'string');
      if (typeof query.path === 'string') return docs.filter((d) => d.path === query.path);
      return [];
    }) as never);
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === KIND) throw new Error('abstract-row');
      const g = makeStuff(() => new TestGood());
      stampTemplatePathForTest(g, path);
      g.setCensusKey('wand');
      ContainmentApi.move(g as never, room as never);
      return g as unknown as Stuff;
    }) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it('the query yields the kind and its children; the sweep draws only the concrete ones', async () => {
    const rows = await Template.findWhereDataHas('censusKey');
    expect(rows.map((t) => t.path).sort()).toEqual([CURSED, KIND, FIRE, STONE].sort());

    // Every draw takes the FIRST eligible candidate — the kind, which the
    // raw query returns first — so a sweep that kept it would draw it.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const report = await ResidencyApi.spawnNow();
    const drawn = vi.mocked(StuffApi.clone).mock.calls.map((c) => c[0]);
    expect(drawn).not.toContain(KIND);
    expect(drawn).not.toContain(CURSED);
    expect(drawn.length).toBeGreaterThan(0);
    expect(new Set(drawn)).toEqual(new Set(drawn.filter((p) => p === FIRE || p === STONE)));
    expect(report.placed).toBe(drawn.length);
    // The loop ended by the region declining, not by a refused clone.
    expect(report.declined).toBe(1);
  });
});
