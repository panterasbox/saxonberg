/**
 * ⭐ Issued clothes fit: whoever dresses a body by a list of rows — a
 * newcomer's outfit, a costume, a seat's kit — the garment is cut to the
 * wearer's nearest size before it goes on, unless its row states its cut.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Character } from '../Character';
import type Fauna from '../../species/Fauna';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { PEOPLES, PLAN, shirt, shoes, standPeoples, type People, type Piece } from '../../slot/__tests__/sized-people';

class Somebody extends Character {}
const ROWS: Record<string, () => Piece> = {
  '/test/shoes': shoes,
  '/test/shirt': shirt,
  '/test/hers': () => {
    const g = shoes();
    g.setCutTo(PLAN, 0, 0, 0.2);
    g.setCutForSpecies(PEOPLES.dwarf);
    return g;
  },
};
let peoples: Record<People, Fauna>;

beforeEach(() => {
  installV1QuantityMarshallers();
  peoples = standPeoples();
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const g = ROWS[path]!();
    stampTemplatePathForTest(g, path);
    return g;
  }) as unknown as typeof StuffApi.clone);
});
afterEach(() => {
  vi.restoreAllMocks();
  forgetFabrics();
  StuffApi.clearAll();
});

function somebody(people: People, share = 1): Somebody {
  const who = makeStuff(() => new Somebody());
  who.setSpecies(peoples[people]);
  who.setBornStature(peoples[people].getStature() * share);
  who.setBornFoot(peoples[people].getFootMean() * share);
  return who;
}

describe('wearGarments', () => {
  it('every people starts in clothes with nothing to say of their fit', async () => {
    for (const people of Object.keys(PEOPLES) as People[]) {
      for (const share of [0.88, 1, 1.12]) {
        const who = somebody(people, share);
        const worn = (await who.wearGarments(['/test/shirt', '/test/shoes'])) as Piece[];
        expect(worn, `${people} is dressed`).toHaveLength(2);
        expect(worn.map((g) => g.getCutForSpecies())).toEqual([PEOPLES[people], PEOPLES[people]]);
        expect(worn.map((g) => who.wears(g) && g.fitPhrase(who, 'worn')), `${people} ${share}`).toEqual(['', '']);
      }
    }
  });

  it('⭐ a pair made for one foot stays made for it', async () => {
    const [boots] = (await somebody('dwarf').wearGarments(['/test/hers'])) as Piece[];
    expect(boots!.getCutToFoot()).toBe(0.2);
    expect(boots!.sizeLabel()).toBeNull();
  });
});
