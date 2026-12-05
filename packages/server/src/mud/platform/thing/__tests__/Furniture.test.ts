/**
 * ⭐ Furniture takes a cup (thing-rows W7). `Furniture` composes
 * `PlacingMixin` beneath its slots, so a stool, a chair, a bed and a cot
 * each offer a surface — `put cup on stool` — beside the slot a body
 * takes. A folding chair, folded, is a flat bundle and offers nothing.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Furniture from '../Furniture';
import FoldingFurniture from '../FoldingFurniture';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../../lib/mixin';
import { Placements } from '../../../lib/spatial/Placement';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installShapes, thing, place, Item } from '../../../lib/spatial/__tests__/size-fixture';

const SEAT = [{ name: 'sit:1', accepts: 'SlottableMixin', capacity: 1, postures: ['sit'] }];

describe('furniture takes a cup', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installShapes();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('every seat and bed is a surface as well as a seat', () => {
    expect(MixinApi.hasMixin(Furniture, Mixins.Placing)).toBe(true);
    expect(MixinApi.hasMixin(Furniture, Mixins.Postured)).toBe(true);
  });

  it('⭐ a cup goes on a stool: it sits on it, in the room, and the stool answers it', () => {
    const room = place(4, 'ceiling', 'walled');
    const stool = thing(() => new Furniture(), { kg: 6, box: { width: 0.4, depth: 0.4, height: 0.75 } });
    stool.setStaticSlots(SEAT);
    ContainmentApi.move(stool, room);
    const cup = thing(() => new Item(), { kg: 0.3, box: { width: 0.08, depth: 0.08, height: 0.1 } });

    ContainmentApi.move(cup, stool, Placements.ON);

    expect(cup.getContainer()).toBe(room);
    expect(cup.getPlacement()?.host).toBe(stool);
    expect(stool.getPlaced(Placements.ON)).toEqual([cup]);
    // …and the seat is still a seat: the cup is ON it, not in its slot.
    expect(stool.getSlotSpec('sit:1')).not.toBeNull();
  });

  it('⭐ a folded chair takes nothing; unfolded, it takes the cup', () => {
    const room = place(4, 'ceiling', 'walled');
    const chair = thing(() => new FoldingFurniture(), { kg: 3, box: { width: 0.5, depth: 0.5, height: 0.8 } });
    chair.setStaticSlots(SEAT);
    ContainmentApi.move(chair, room);
    const cup = thing(() => new Item(), { kg: 0.3, box: { width: 0.08, depth: 0.08, height: 0.1 } });

    chair.fold();
    expect(chair.getPlacements()).toEqual([]);
    expect(chair.canPlace(cup, Placements.ON).ok).toBe(false);
    expect(() => ContainmentApi.move(cup, chair, Placements.ON)).toThrow();

    chair.unfold();
    expect(chair.getPlacements()).toContain(Placements.ON);
    ContainmentApi.move(cup, chair, Placements.ON);
    expect(cup.getPlacement()?.host).toBe(chair);
  });
});
