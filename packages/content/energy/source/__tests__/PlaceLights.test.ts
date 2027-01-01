/**
 * A place's own lights on the grid (alpha-places W10) — ⭐ **a fixed light is
 * a property of the place, and it draws on its premises' meter as one line,
 * the lights.**
 *
 * The claims:
 *  - posting a lit place books its lights as ONE line, *the lights*, at the
 *    spec's `drawW`, capped by the premises' posture as any appliance is;
 *  - a street's lamps are the town's: they post at dusk on the town's book
 *    (S14), never on a premises' meter;
 *  - the keeper's `lightsLiveAt` reads the grid's one gate for the lights
 *    line, and books the place the first time it is asked — once;
 *  - the grid's gate (`lineLiveSync`) is the appliance's: off the grid no,
 *    an energized feeder yes unless the line or the premises is shed, and a
 *    premises on its own source while that source makes anything.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
import Location from '@saxonberg/server/mud/lib/place/Location';
import Street from '@saxonberg/server/mud/platform/place/Street';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import PowerLedger, { LIGHTS_LINE, POWER_LEDGER_PATH } from '../idea/PowerLedger';
import GridCatalogue from '../idea/GridCatalogue';

/** The ledger's raw target — its book-keeping admits only the grid and itself. */
function trusted<T>(proxy: unknown): T {
  return (proxy as Record<symbol, T>)[ProxyApi.RAW_TARGET]!;
}

const SHOP = '/world/t/store/shop';
const LANE = '/world/t/store/lane';

/** The document store, in memory. */
const store = new Map<string, Record<string, unknown>>();

function ledger(): PowerLedger {
  const l = trusted<PowerLedger>(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
  l.setRegisterPrefix('/system/energy/ledger');
  l.setRegisterOwner('/system/energy');
  l.setRegisterKind('power-ledger');
  return l;
}

beforeEach(() => {
  StuffApi.clearAll();
  store.clear();
  vi.spyOn(WorldClockApi, 'cron').mockReturnValue({} as never);
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.energyBandCommercialW ? '150' : '',
  );
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const data = store.get(path);
    return data === undefined ? null : { getData: () => structuredClone(data) };
  }) as never);
  vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (
    _reg: unknown,
    path: string,
    data: Record<string, unknown>,
  ) => {
    store.set(path, structuredClone(data));
  }) as never);
  vi.spyOn(ParcelApi, 'powerOf').mockImplementation((path: string) =>
    path.startsWith('/world/t/store')
      ? { band: 'commercial', feeder: 'main:avenue', source: null, parcel: null, premises: '/world/t/store' }
      : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Let a fire-and-forget booking land. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('a lit place posts its lights as one line', () => {
  it('⭐ the lights, at the spec’s draw — capped by the posture as any appliance is', async () => {
    const l = ledger();
    const shop = makeStuffAtPath(() => new Location(), SHOP);
    shop.setLighting({ flux: 2400, drawW: 180, detail: 'lights' });
    expect(await l.postPlace(SHOP, 1_000)).toBe('main:avenue');
    const book = l.bookOf('/world/t/store')!;
    // The commercial posture is dialed to 150 W here: the lights ask 180.
    expect(book.entries()).toEqual([
      { place: SHOP, line: LIGHTS_LINE, label: 'the lights', count: 1, drawW: 150 },
    ]);
    expect(book.ceilingW()).toBe(150);
    expect(book.labelOf(LIGHTS_LINE)).toBe('the lights');
  });

  it('a place with no lights posts nothing', async () => {
    const l = ledger();
    makeStuffAtPath(() => new Location(), SHOP);
    expect(await l.postPlace(SHOP, 1_000)).toBeNull();
  });

  it('⚠ a street’s lamps are the town’s — never a line on a premises’ meter', async () => {
    const l = ledger();
    const lane = makeStuffAtPath(() => new Street(), LANE);
    lane.setLighting({ flux: 400, drawW: 100, detail: 'lamps', seniority: 1 });
    expect(await l.postPlace(LANE, 1_000)).toBeNull();
  });
});

describe('the keeper answers whether a place’s lights are live', () => {
  it('⭐ reads the grid’s one gate for the lights line, and books the place once', async () => {
    const l = ledger();
    const grid = { lineLiveSync: vi.fn(() => true), postPlace: vi.fn() };
    l.attachGrid(grid as never);
    expect(l.lightsLiveAt(SHOP)).toBe(true);
    expect(grid.lineLiveSync).toHaveBeenCalledWith(
      expect.objectContaining({ premises: '/world/t/store', feeder: 'main:avenue' }),
      LIGHTS_LINE,
    );
    await settle();
    expect(l.lightsLiveAt(SHOP)).toBe(true);
    await settle();
    expect(grid.postPlace).toHaveBeenCalledTimes(1);
    expect(grid.postPlace).toHaveBeenCalledWith(SHOP);
  });

  it('no grid stands → no supply → dark', async () => {
    const l = ledger();
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue(null as never);
    expect(l.lightsLiveAt(SHOP)).toBe(false);
    await settle();
    expect(l.lightsLiveAt(SHOP)).toBe(false);
  });
});

describe('the grid’s one gate — an appliance’s isPowered and a place’s lights', () => {
  function grid(): GridCatalogue {
    return makeStuff(() => new GridCatalogue());
  }
  const AT = { band: 'commercial', feeder: 'main:avenue', premises: '/world/t/store' };

  it('off the grid, never', () => {
    const g = grid();
    vi.spyOn(g, 'energizedAtSync').mockReturnValue(true);
    expect(g.lineLiveSync({ ...AT, band: 'off-grid' }, LIGHTS_LINE)).toBe(false);
  });

  it('⭐ an energized feeder carries it, unless the line or the premises is shed', () => {
    const g = grid();
    vi.spyOn(g, 'energizedAtSync').mockReturnValue(true);
    const shed = vi.spyOn(g, 'isShedSync').mockReturnValue(false);
    expect(g.lineLiveSync(AT, LIGHTS_LINE)).toBe(true);
    shed.mockReturnValue(true);
    expect(g.lineLiveSync(AT, LIGHTS_LINE)).toBe(false);
    expect(shed).toHaveBeenCalledWith('/world/t/store', LIGHTS_LINE);
  });

  it('a cut (the node dark) or no feeder at all → dark', () => {
    const g = grid();
    vi.spyOn(g, 'energizedAtSync').mockReturnValue(false);
    expect(g.lineLiveSync(AT, LIGHTS_LINE)).toBe(false);
    expect(g.lineLiveSync({ ...AT, feeder: '' }, LIGHTS_LINE)).toBe(false);
  });

  it('a premises on its own source: live while the source makes anything', () => {
    const g = grid();
    vi.spyOn(g, 'isOnOwnSupplySync').mockReturnValue(true);
    const making = vi.spyOn(g, 'ownSupplyLiveSync').mockReturnValue(true);
    vi.spyOn(g, 'isShedSync').mockReturnValue(false);
    expect(g.lineLiveSync({ ...AT, feeder: '' }, LIGHTS_LINE)).toBe(true);
    making.mockReturnValue(false);
    expect(g.lineLiveSync({ ...AT, feeder: '' }, LIGHTS_LINE)).toBe(false);
  });
});
