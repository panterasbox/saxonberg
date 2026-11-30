/**
 * ⭐ A housed herd warms the room its book is kept in (cast-in-winter W2,
 * D6): the byre is warmer with the cattle in, and turning them out stops it.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Herdbook from '../thing/Herdbook';
import Species from '@saxonberg/server/mud/platform/idea/species/Species';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { makeStuff, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '@saxonberg/server/mud/lib/persistence/__tests__/quantity-marshaller-test-helpers';

const COW = '/stuff/idea/species/_rh/cow';

function book(housed: boolean, tally = 6): Herdbook {
  return makeStuff(() => {
    const b = new Herdbook();
    b.setSpeciesPath(COW);
    (b as unknown as { tally: number }).tally = tally;
    b.setHoused(housed);
    return b;
  }) as unknown as Herdbook;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  makeStuffAtPath(() => {
    const s = new Species();
    (s as unknown as { adultMass: number }).adultMass = 600;
    return s;
  }, COW);
});
afterEach(() => StuffApi.clearAll());

describe('⭐ a housed herd warms its byre (D6)', () => {
  it('six housed cows push several kilowatts into the room; out at grass, nothing', () => {
    const inside = book(true).roomHeatExchange();
    // 3.4 · 600^0.75 · 2 · 0.85 ≈ 700 W a head.
    expect(inside.fixedW / 6).toBeGreaterThan(500);
    expect(inside.fixedW / 6).toBeLessThan(1000);
    expect(inside.conductanceWperK).toBe(0);
    const out = book(true);
    out.setHoused(false);
    expect(out.roomHeatExchange().fixedW).toBe(0);
  });

  it('an empty book warms nothing', () => {
    expect(book(true, 0).roomHeatExchange().fixedW).toBe(0);
  });
});
