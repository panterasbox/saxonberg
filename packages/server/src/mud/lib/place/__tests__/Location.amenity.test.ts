import "../../../../test-bootstrap";
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Location from '../Location';
import Exit from '../../boundary/Exit';
import { Amenities } from '../Amenity';
import { PersistenceManager, Collections } from '../../../../backend/PersistenceManager';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, EXIT_KIND_TEST_ROWS } from '../../security/__tests__/test-setup';

/**
 * ⭐ *Where do you go here* (sanitation D14, pattern 5): a way here that
 * leads to it, the place's own word, the zones above it; a `none` names the
 * first elsewhere above it. Followed upward, never searched.
 */
type Doc = Record<string, unknown> & { _id?: string; path: string; class: string; data: Record<string, unknown> };

function installRows(rows: Doc[]): void {
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...rows].map((d, i) => ({ ...d, _id: String(i + 1) }));
  const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
    if (collection !== Collections.Content) return [];
    if (typeof query.path === 'string') return store.filter((d) => d.path === query.path);
    return store.slice();
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save: vi.fn(async () => 'x'), find }) as unknown as PersistenceManager,
  );
}

const ELSEWHERE = 'The nearest is the public convenience on the market square.';

describe('Location.amenityAnswer (sanitation D14)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    installRows([
      { path: '/town', class: '/platform/idea/zone/CartesianZone', data: { amenities: { restroom: { elsewhere: ELSEWHERE } } } },
      { path: '/town/shop', class: '/platform/place/Location', data: { amenities: { restroom: 'none' } } },
      { path: '/town/hall', class: '/platform/place/Location', data: {} },
      { path: '/town/cafe', class: '/platform/place/Location', data: { amenities: { restroom: { via: 'north' } } } },
      { path: '/wild', class: '/platform/idea/zone/CartesianZone', data: {} },
      { path: '/wild/glade', class: '/platform/place/Location', data: {} },
      { path: '/wild/hut', class: '/platform/place/Location', data: { amenities: { restroom: 'none' } } },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('a place that says nothing inherits its zone\'s elsewhere', async () => {
    const hall = await StuffApi.singleton<Location>('/town/hall');
    expect(await hall.amenityAnswer('restroom')).toEqual({ kind: 'elsewhere', words: ELSEWHERE, at: null });
  });

  it('⭐ none names the first elsewhere above it as the nearest', async () => {
    const shop = await StuffApi.singleton<Location>('/town/shop');
    expect(await shop.amenityAnswer('restroom')).toEqual({ kind: 'none', nearest: ELSEWHERE });
  });

  it('none with nothing above: no nearest; nothing at all: unanswered', async () => {
    const hut = await StuffApi.singleton<Location>('/wild/hut');
    expect(await hut.amenityAnswer('restroom')).toEqual({ kind: 'none', nearest: null });
    const glade = await StuffApi.singleton<Location>('/wild/glade');
    expect(await glade.amenityAnswer('restroom')).toEqual({ kind: 'unanswered' });
  });

  it('⭐ a way the place names answers: door (the place says it, not the way)', async () => {
    const cafe = await StuffApi.singleton<Location>('/town/cafe');
    const hall = await StuffApi.singleton<Location>('/town/hall');
    const door = makeStuff(() => new Exit({ direction: 'north', source: cafe, destination: hall }));
    await cafe.addExit(door);
    expect(await cafe.amenityAnswer('restroom')).toEqual({ kind: 'door', exit: door });
  });

  it('a via whose way is not here says nothing: the zones answer', async () => {
    const cafe = await StuffApi.singleton<Location>('/town/cafe');
    expect(await cafe.amenityAnswer('restroom')).toEqual({ kind: 'elsewhere', words: ELSEWHERE, at: null });
  });

  it('an unknown need or a malformed declaration throws where it is set', () => {
    expect(() => new Amenities({ shower: 'none' })).toThrow(/not one of restroom/);
    expect(() => new Amenities({ restroom: 'nowhere' })).toThrow(/expected 'none'/);
    expect(() => new Amenities({ restroom: { elsewhere: '' } })).toThrow(/expected 'none'/);
    // ⭐ An elsewhere may point at its place (sanitation W9) — a path, nothing else.
    expect(new Amenities({ restroom: { elsewhere: 'Downstairs.', at: '/w/restroom' } }).declarationFor('restroom')).toEqual({
      elsewhere: 'Downstairs.',
      at: '/w/restroom',
    });
    expect(() => new Amenities({ restroom: { elsewhere: 'Downstairs.', at: 'restroom' } })).toThrow(/expected 'none'/);
    // ⭐ A place names its way; a zone has none to name.
    expect(new Amenities({ restroom: { via: 'east' } }).wayFor('restroom')).toBe('east');
    expect(new Amenities({ restroom: { via: 'east' } }).toJSON()).toEqual({ restroom: { via: 'east' } });
    expect(() => new Amenities({ restroom: { via: 'east', elsewhere: 'x' } })).toThrow(/via/);
    expect(() => new Amenities({ restroom: { via: 'east' } }, 'zone')).toThrow(/a zone has no ways/);
  });
});
