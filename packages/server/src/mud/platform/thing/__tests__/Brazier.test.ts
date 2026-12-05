/**
 * ⭐ A brazier has no seat (thing-rows D7). A brazier is the flueless fire
 * that warms the room and takes a pot; a campfire is a brazier you sit
 * round — the log seats (`Postured` + `Slotted`) are the only thing that
 * tells them apart. The practicum's banked brazier was a `Campfire` row and
 * offered seats nobody had written; it is a `Brazier` row now.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import Brazier from '../Brazier';
import Campfire from '../Campfire';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';

afterEach(() => StuffApi.clearAll());

describe('a brazier has no seat', () => {
  it('a brazier warms the room and takes a pot, and seats nobody', () => {
    const b = makeStuff(() => new Brazier());
    expect(MixinApi.isSpaceHeating(b)).toBe(true);
    expect(MixinApi.isPlacing(b)).toBe(true);
    expect(MixinApi.isFlued(b)).toBe(false);
    expect(MixinApi.isPostured(b)).toBe(false);
    expect(MixinApi.isSlotted(b)).toBe(false);
    expect(b.isLit()).toBe(false); // ships cold
  });

  it('a campfire is a brazier you sit round, and ships alight', () => {
    const c = makeStuff(() => new Campfire());
    expect(c).toBeInstanceOf(Brazier);
    expect(MixinApi.isPostured(c)).toBe(true);
    expect(MixinApi.isSlotted(c)).toBe(true);
    expect(c.isLit()).toBe(true);
  });
});
