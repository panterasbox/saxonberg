/**
 * Crossing content classes — composition smoke test. Confirms each thin
 * KERNEL class carries the capabilities its verbs and seeds rely on. (The
 * University Avenue Whistle has the same smoke beside its content.)
 */

import "../../../test-bootstrap";
import { describe, it, expect, afterEach } from 'vitest';
import HandSign from '../thing/HandSign';
import Flask from '../thing/Flask';
import Beacon from '../thing/Beacon';
import FoldingFurniture from '../thing/FoldingFurniture';
import { MixinApi } from '../../api/mixin';
import { Mixins } from '../../lib/mixin';
import { StuffApi } from '../../api/stuff';
import { makeStuff } from '../../lib/security/__tests__/test-setup';

describe('crossing content classes (composition)', () => {
  afterEach(() => StuffApi.clearAll());

  it('HandSign is Wieldable + Detailed with no carried verb', () => {
    const p = makeStuff(() => new HandSign());
    expect(MixinApi.isWieldable(p as never)).toBe(true);
    expect(MixinApi.hasMixin(p as never, Mixins.Detailed)).toBe(true);
  });

  it('the thermos row\'s Flask is Detailed + Thermal + Sealable + Bulkable', () => {
    const t = makeStuff(() => new Flask());
    expect(MixinApi.hasMixin(t as never, Mixins.Detailed)).toBe(true);
    expect(MixinApi.isSealable(t as never)).toBe(true);
    expect(MixinApi.hasMixin(t as never, Mixins.Bulkable)).toBe(true);
    expect(MixinApi.hasMixin(t as never, Mixins.Thermal)).toBe(true);
  });

  it('Beacon is Switchable + Propertied + Detailed', () => {
    const b = makeStuff(() => new Beacon());
    expect(MixinApi.isSwitchable(b as never)).toBe(true);
    expect(MixinApi.hasMixin(b as never, Mixins.Propertied)).toBe(true);
    expect(MixinApi.hasMixin(b as never, Mixins.Detailed)).toBe(true);
  });

  it("FoldingFurniture (the relief's camp chair) is Foldable + Postured", () => {
    const chair = makeStuff(() => new FoldingFurniture());
    expect(MixinApi.isFoldable(chair as never)).toBe(true);
    expect(MixinApi.isPostured(chair as never)).toBe(true);
  });
});
