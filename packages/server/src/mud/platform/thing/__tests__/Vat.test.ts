/**
 * ⭐ A vat has a top (thing-rows W4). `Vat` composes `PlacingMixin`
 * outermost, so anything can be set ON one — a sugar cone point-down on a
 * curing pot, a salt pan on its bittern tub. Both were `PlacingMixin(Vat)`
 * pack classes for that alone, and are rows on `Vat` now.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Vat from '../Vat';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { Placements } from '../../../lib/spatial/Placement';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes, thing, place, Item } from '../../../lib/spatial/__tests__/size-fixture';

describe('a vat takes a thing on its top', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('a cone set on a pot sits on it, beside it in the room, and the pot answers it', () => {
    const room = place(4, 'ceiling', 'walled');
    const pot = thing(() => new Vat(), { kg: 5, box: { width: 0.4, depth: 0.4, height: 0.4 } });
    ContainmentApi.move(pot, room);
    expect(MixinApi.isPlacing(pot)).toBe(true);

    const cone = thing(() => new Item(), { kg: 1, box: { width: 0.2, depth: 0.2, height: 0.3 } });
    ContainmentApi.move(cone, pot, Placements.ON);

    // ⭐ A top supports; it does not enclose: the cone stands in the room.
    expect(cone.getContainer()).toBe(room);
    expect(cone.getPlacement()?.host).toBe(pot);
    expect(pot.getPlaced(Placements.ON)).toEqual([cone]);
  });

  it('what is on the top is not in the vat — its interior is still its own', () => {
    const room = place(4, 'ceiling', 'walled');
    const pot = thing(() => new Vat(), { kg: 5, box: { width: 0.4, depth: 0.4, height: 0.4 } });
    ContainmentApi.move(pot, room);
    const cone = thing(() => new Item(), { kg: 1, box: { width: 0.2, depth: 0.2, height: 0.3 } });
    ContainmentApi.move(cone, pot, Placements.ON);
    expect(pot.isBulkEmpty('interior')).toBe(true);
    expect(MixinApi.isContainer(pot)).toBe(false);
  });
});
