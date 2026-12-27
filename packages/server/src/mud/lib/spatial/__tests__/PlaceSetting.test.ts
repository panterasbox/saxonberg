/** A `place-setting` row read, or refused where its author wrote it (food-and-drink D62). What laying one does is `ArrangeController.test`. */
import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { ContainmentApi } from '../../../api/containment';

const parse = (data: Record<string, unknown>) => ContainmentApi.placeSettings().parse(data, '/test/place-settings/altar');

describe('a place setting', () => {
  it('goes by the last word of its path, and stands last unless it says where', () => {
    const s = parse({ perPlace: [{ piece: 'plate' }] });
    expect([s.word(), s.getOrder(), s.getPath()]).toEqual(['altar', Infinity, '/test/place-settings/altar']);
  });

  it.each([
    [{}, /made of no pieces/],
    [{ perPlace: [{ piece: 'cup' }], pieces: 1 }, /has no 'pieces'/],
    [{ perPlace: [{ piece: 'cup', kind: 'mug' }] }, /a piece has no 'kind'/],
    [{ perPlace: [{ kinds: ['mug'] }] }, /names its piece/],
    [{ perPlace: [{ piece: 'cup', kinds: [] }] }, /kinds of thing that will do/],
    [{ shared: [{ piece: 'cup', where: 'on' }] }, /a placement's path/],
    [{ shared: 'platter' }, /a list of pieces/],
    [{ perPlace: [{ piece: 'cup' }], occasion: 4 }, /occasion is a word/],
    [{ perPlace: [{ piece: 'cup' }], order: 'first' }, /order is a number/],
  ])('refuses %j', (data, why) => {
    expect(() => parse(data)).toThrow(why);
  });
});
