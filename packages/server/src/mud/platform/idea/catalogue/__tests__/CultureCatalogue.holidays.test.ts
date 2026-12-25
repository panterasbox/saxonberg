/**
 * CultureCatalogue's holiday index (culture-language D6, D-P36, P29): built
 * once from one read of the kind, dropped only by a go-live, never holding a
 * home or a studio — and fenced to the canonical tree and published
 * localities at the read, so publication moves it either way.
 */
import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CultureApi } from '../../../../api/culture';
import { DocumentApi } from '../../../../api/document';
import { ParcelApi } from '../../../../api/parcel';
import { DefaultCalendar } from '../../../../lib/time/DefaultCalendar';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';

const cal = DefaultCalendar.singleton();
const at = (text: string): number => cal.parseDate(text).rawValue();

const HOLD = '/culture/ninefold-hold/cultures/ninefold-hold';
const HOME = '/home/iris/cultures/iris-folk';
const TOWN = '/world/testbed/gullwater/cultures/gullwater';

const ROWS: Record<string, Record<string, unknown>> = {
  [HOLD]: { name: 'Ninefold Hold', holidays: [{ name: 'First Cut', month: 'Ingot', day: 1 }] },
  [HOME]: { name: 'Iris Folk', holidays: [{ name: 'Iris Day', month: 'Brendarn', day: 20 }] },
  [TOWN]: { name: 'Gullwater', holidays: [{ name: 'Tide Fair', month: 'Ingot', day: 1 }, { name: 'Net Day', month: 'Alystos', day: 3 }] },
  '/culture/terminus/cultures/terminus': { name: 'Terminus' },
};

const docs = (): StoredDocument[] =>
  Object.entries(ROWS).map(
    ([path, data]) => ({ getPath: () => path, getKind: () => 'culture', getData: () => data }) as unknown as StoredDocument,
  );

let published: Set<string>;

beforeEach(() => {
  CultureApi.cultures().forget();
  published = new Set([TOWN]);
  vi.spyOn(ParcelApi, 'isPathPublished').mockImplementation((p: string) => published.has(p));
});
afterEach(() => vi.restoreAllMocks());

describe('CultureCatalogue holidays', () => {
  it('reads the next holiday in game days, and builds the index once', async () => {
    const list = vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    published.clear();
    const first = await CultureApi.cultures().nextHoliday(at('14 Brendarn 3 09:12'));
    expect(first.today).toEqual([]);
    expect(first.next.map((h) => h.label())).toEqual(['First Cut (Ninefold Hold)']);
    expect(first.inDays).toBe(17);
    await CultureApi.cultures().nextHoliday(at('15 Brendarn 3 09:12'));
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith('culture');
  });

  it('never lists a holiday from a home', async () => {
    vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    const all = await CultureApi.cultures().holidays();
    expect(all.map((h) => h.label())).not.toContain('Iris Day (Iris Folk)');
    // 20 Brendarn is Iris Day's — and nothing is on it.
    expect((await CultureApi.cultures().nextHoliday(at('20 Brendarn 3 10:00'))).today).toEqual([]);
  });

  it('prints every holiday on one day, a line each', async () => {
    vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    const day = await CultureApi.cultures().nextHoliday(at('1 Ingot 3 07:00'));
    expect(day.today.map((h) => h.label())).toEqual(['First Cut (Ninefold Hold)', 'Tide Fair (Gullwater)']);
    expect(day.next.map((h) => h.label())).toEqual(['Net Day (Gullwater)']);
    expect(day.inDays).toBe(32);
  });

  it('fences again at the read: a locality taken offline drops its days with no rebuild', async () => {
    const list = vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    expect((await CultureApi.cultures().holidays()).map((h) => h.name)).toContain('Tide Fair');
    published.clear();
    expect((await CultureApi.cultures().holidays()).map((h) => h.name)).toEqual(['First Cut']);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('a locality published after the index was built adds its days with no rebuild', async () => {
    const list = vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    published.clear();
    expect((await CultureApi.cultures().holidays()).map((h) => h.name)).toEqual(['First Cut']);
    published.add(TOWN);
    expect((await CultureApi.cultures().holidays()).map((h) => h.name)).toContain('Tide Fair');
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('rebuilds after a culture row goes live (the forget)', async () => {
    const list = vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue(docs());
    await CultureApi.cultures().holidays();
    CultureApi.cultures().forget([HOLD]);
    await CultureApi.cultures().holidays();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('has no line when no culture keeps a holiday', async () => {
    vi.spyOn(DocumentApi, 'listOfKind').mockResolvedValue([]);
    expect(await CultureApi.cultures().nextHoliday(at('1 Ingot 3 07:00'))).toEqual({ today: [], next: [], inDays: 0 });
  });
});
