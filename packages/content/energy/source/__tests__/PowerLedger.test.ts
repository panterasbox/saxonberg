/**
 * PowerLedger (power-utility S8, D8, D9) — ⭐ **an appliance posts, the
 * ledger re-reads its one place, and a book round-trips its document.**
 *
 * The claims:
 *  - posting a place re-reads the grid appliances standing in it and books
 *    them by line on their premises' meter (three lamps of one row are one
 *    line), filing the book and the roll;
 *  - a re-post replaces that place's entries (a lamp switched off);
 *  - ground no premises meters books nothing;
 *  - a fresh ledger opens the roll and reads every book back exactly.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { AppApi } from '@saxonberg/server/mud/api/app';
import { AppSettingKeys } from '@saxonberg/server/mud/lib/config/AppSettings';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import PowerLedger, { POWER_LEDGER_PATH } from '../idea/PowerLedger';
import SwitchedAppliance from './switched-appliance';
import { ProxyApi } from '@saxonberg/server/mud/api/proxy';
/**
 * ⭐ The ledger's book-keeping methods admit only the grid and the ledger
 * itself (the /finalize audit, finding 9); this test drives them as the
 * ledger would, on its raw target (the `RAW_TARGET` seam).
 */
function trustedLedger(proxy: unknown): PowerLedger {
  return (proxy as Record<symbol, PowerLedger>)[ProxyApi.RAW_TARGET]!;
}


const SHOP = '/world/t/store/shop';
const LAMP = '/world/t/store/thing/shop-light';

/** The document store, in memory. */
const store = new Map<string, Record<string, unknown>>();

function ledger(): PowerLedger {
  const l = trustedLedger(makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH));
  l.setRegisterPrefix('/system/energy/ledger');
  l.setRegisterOwner('/system/energy');
  l.setRegisterKind('power-ledger');
  return l;
}

function shopWithLamps(n: number): SwitchedAppliance[] {
  const room = makeStuffAtPath(() => new Place(), SHOP) as Place;
  const lamps: SwitchedAppliance[] = [];
  for (let i = 0; i < n; i++) {
    const l = makeStuffAtPath(() => new SwitchedAppliance(), LAMP) as SwitchedAppliance;
    ContainmentApi.move(l as never, room as never);
    const seam = l as unknown as {
      _resolved: boolean;
      _powerBand: string;
      _powerNodeRef: string | null;
    };
    seam._resolved = true;
    seam._powerBand = 'commercial';
    seam._powerNodeRef = 'main:avenue';
    l.setDrawW(60);
    l.setOn(true);
    lamps.push(l);
  }
  return lamps;
}

beforeEach(() => {
  StuffApi.clearAll();
  store.clear();
  // The midnight settle's cron is armed on the first load; no clock here.
  vi.spyOn(WorldClockApi, 'cron').mockReturnValue({} as never);
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
    k === AppSettingKeys.energyBandCommercialW ? '12000' : '',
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
      ? {
          band: 'commercial',
          feeder: 'main:avenue',
          source: null,
          parcel: null,
          premises: '/world/t/store',
        }
      : { band: 'off-grid', feeder: '', source: null, parcel: null, premises: null },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Let the single-flight writes land. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('PowerLedger — an appliance posts', () => {
  it('⭐ a place is re-read and booked by line on its premises’ meter', async () => {
    const l = ledger();
    shopWithLamps(3);
    expect(await l.postPlace(SHOP, 1_000)).toBe('main:avenue');
    const book = l.bookOf('/world/t/store')!;
    expect(book.entries()).toEqual([
      { place: SHOP, line: LAMP, label: expect.any(String), count: 3, drawW: 180 },
    ]);
    expect(book.loadW()).toBe(180);
    expect(book.ceilingW()).toBe(12_000);
    expect(l.premisesLoads()).toEqual([
      {
        extent: '/world/t/store',
        feeder: 'main:avenue',
        loadW: 180,
        lines: [{ line: LAMP, drawW: 180 }],
        ceilingW: 12_000,
        source: '', // no source of its own (S11)
        band: 'commercial',
        arrears: false,
        enrolled: false,
        order: [],
        seniority: null,
      },
    ]);
    await settle();
    expect(store.get('/system/energy/ledger/roll')).toEqual({
      extents: ['/world/t/store'],
      trunks: [],
      settledThrough: expect.any(Number),
    });
    expect(store.has('/system/energy/ledger/premises/world/t/store')).toBe(true);
  });

  it('a re-post replaces the place’s entries — a lamp switched off', async () => {
    const l = ledger();
    const [first] = shopWithLamps(2);
    await l.postPlace(SHOP, 1_000);
    first!.setOn(false);
    await l.postPlace(SHOP, 2_000);
    expect(l.bookOf('/world/t/store')!.loadW()).toBe(60);
  });

  it('⚠ ground no premises meters books nothing', async () => {
    const l = ledger();
    makeStuffAtPath(() => new Place(), '/world/elsewhere');
    expect(await l.postPlace('/world/elsewhere', 1_000)).toBeNull();
    expect(l.premisesLoads()).toEqual([]);
  });

  it('⭐ a fresh ledger opens the roll and reads every book back', async () => {
    const l = ledger();
    shopWithLamps(3);
    await l.postPlace(SHOP, 1_000);
    l.price('/world/t/store', true, 0.15, 1_000);
    l.price('/world/t/store', true, 0.15, 1_000 + 3_600);
    l.fileAll();
    await settle();
    const before = l.bookOf('/world/t/store')!.toData();

    StuffApi.clearAll();
    const fresh = ledger();
    await fresh.open();
    expect(fresh.bookOf('/world/t/store')!.toData()).toEqual(before);
    expect(fresh.bookOf('/world/t/store')!.lineToday(LAMP).kWh).toBeCloseTo(0.18, 6);
  });
});

describe('⚠ the books are the grid\'s and the ledger\'s (the /finalize audit, finding 9)', () => {
  it('a stranger cannot read a live book, serve, price or settle', () => {
    const proxy = makeStuffAtPath(() => new PowerLedger(), POWER_LEDGER_PATH) as PowerLedger;
    expect(() => proxy.bookOf('/world/t/store')).toThrow(/denied/);
    expect(() => proxy.serve('/world/t/store', { utility: '', shedLines: [], whole: true }, 1)).toThrow(/denied/);
    expect(() => proxy.price('/world/t/store', false, null, 1)).toThrow(/denied/);
    expect(() => proxy.premisesLoads()).toThrow(/denied/);
    expect(() => proxy.settleIfDue(1)).toThrow(/denied/);
  });
});
