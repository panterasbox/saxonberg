/**
 * Package — the stock vessel every floor product is a row over
 * (libations 1f): the presets a row departs from, the capabilities it
 * composes, and the census key that derives from what it holds.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach } from 'vitest';
import { MixinApi } from '../../api/mixin';
import { makeStuff, stampTemplatePathForTest } from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import Package from '../thing/Package';
import GradedReceptacle from '../thing/GradedReceptacle';
import Water from '../idea/material/Water';
import { Quantity } from '../../lib/quantity';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

let seq = 0;

/** Fill a bottle with a freshly-registered bulk material. */
function fill(bottle: Package, name: string, amountL = 0.5): void {
  const material = makeStuffAtPath(() => {
    const m = new Water();
    m.setName(name);
    m.setKeywords([name]);
    m.setTags(['liquid']);
    return m;
  }, `/nature/idea/material/bulk/${name}-${seq++}`) as unknown as Water;
  bottle.setBulkMaterial('interior', material as never);
  bottle.setBulkAmount('interior', Quantity.of(amountL, 'L'));
}

describe('Package', () => {
  beforeEach(() => installV1QuantityMarshallers());

  it('composes chattel, circulating, sealable, graded and bulkable', () => {
    const b = makeStuff(() => new Package());
    stampTemplatePathForTest(b, '/obj/test/bottle-1');
    expect(MixinApi.isChattel(b)).toBe(true);
    expect(MixinApi.isCirculating(b)).toBe(true);
    expect(MixinApi.isSealable(b)).toBe(true);
    expect(MixinApi.isBulkable(b)).toBe(true);
    expect(MixinApi.isGraded(b)).toBe(true);
    expect(typeof b.getBrandKey).toBe('function');
  });

  it('the preset: a 0.75 L liquid-tight glass bottle', () => {
    const b = makeStuff(() => new Package());
    stampTemplatePathForTest(b, '/obj/test/bottle-2');
    expect(b.getInteriorCapacity()?.value).toBe(0.75);
    expect(b.getClosure()).toBe('liquidTight');
    expect(b.getPrimaryKeyword()).toBe('bottle');
  });

  it('an unauthored census key derives from what it holds; an authored one wins', () => {
    const b = makeStuff(() => new Package());
    stampTemplatePathForTest(b, '/obj/test/bottle-3');
    fill(b, 'gin');
    expect(b.getCensusKey()).toBe('material:gin');
    b.setCensusKey('spirit:gin');
    expect(b.getCensusKey()).toBe('spirit:gin');
  });

  // ⭐ The census counts PRODUCT. An emptied bottle is not a bottle of
  // gin — it is a bottle. Before this, an empty kept its authored key
  // for ever, so a world drunk dry read as *at target* while the shelf
  // stood bare and the sweep never restocked.
  describe('the census counts product, not vessels', () => {
    it('an empty vessel reports vessel:<keyword>, whatever its row authored', () => {
      const b = makeStuff(() => new Package());
      stampTemplatePathForTest(b, '/obj/test/bottle-4');
      b.setCensusKey('spirit:gin');
      expect(b.getCensusKey()).toBe('vessel:bottle');
    });

    it('filling makes it product and draining makes it a vessel again', () => {
      const b = makeStuff(() => new Package());
      stampTemplatePathForTest(b, '/obj/test/bottle-5');
      b.setCensusKey('spirit:gin');
      expect(b.getCensusKey()).toBe('vessel:bottle');

      fill(b, 'gin');
      expect(b.getCensusKey()).toBe('spirit:gin');

      b.setBulkAmount('interior', Quantity.of(0, 'L'));
      expect(b.getCensusKey()).toBe('vessel:bottle');
    });

    it("the empty's key is derived, never authored — so nothing can target it and the sweep never mints empties", () => {
      const b = makeStuff(() => new Package());
      stampTemplatePathForTest(b, '/obj/test/bottle-6');
      b.setCategory('can');
      expect(b.getCensusKey()).toBe('vessel:can');
    });

    // ⭐ The vessel kind IS the relationship between `can.yaml` (the
    // empty) and `can-of-cola.yaml` (that vessel, filled). Template
    // inheritance does not exist, so the shared `category` string is
    // the only tie there is — and it has to be enough for the census,
    // or a drained can of cola counts as `vessel:cola` and never joins
    // the empty cans a returns market would collect.
    it('a drained product and a factory-fresh empty are the SAME thing to the census', () => {
      const factory = makeStuff(() => new Package());
      stampTemplatePathForTest(factory, '/obj/test/can');
      factory.setCategory('can');
      factory.setKeywords(['can', 'tin']);
      factory.setPrimaryKeyword('can');

      const product = makeStuff(() => new Package());
      stampTemplatePathForTest(product, '/obj/test/can-of-cola');
      product.setCategory('can');
      product.setKeywords(['cola', 'can']);
      product.setPrimaryKeyword('cola');
      product.setCensusKey('mixer:cola-can');
      fill(product, 'cola', 0.33);

      // Full, it is product; the two are different things.
      expect(product.getCensusKey()).toBe('mixer:cola-can');
      expect(factory.getCensusKey()).toBe('vessel:can');

      // Drunk, it is a can — the same can the fill line draws from.
      product.setBulkAmount('interior', Quantity.of(0, 'L'));
      expect(product.getCensusKey()).toBe('vessel:can');
      expect(product.getCensusKey()).toBe(factory.getCensusKey());
    });

    it('the kind beats the keyword — without it a drained product hides under its own name', () => {
      const b = makeStuff(() => new Package());
      stampTemplatePathForTest(b, '/obj/test/bottle-7');
      b.setKeywords(['cola', 'can']);
      b.setPrimaryKeyword('cola');
      expect(b.getCensusKey()).toBe('vessel:cola');
      b.setCategory('can');
      expect(b.getCensusKey()).toBe('vessel:can');
    });
  });

  // ⭐ A sack is a package (thing-rows W4, D6): the milling, malting and
  // compost sacks were a `Sack` class or a plain `Receptacle`. As a
  // package a sack starts shut, counts in the census and carries the
  // miller's grade on the holder. ⚠ Shut does not stop a pour (G1): closed
  // keeps its shipped meaning — sealed to look at, smell and gas.
  describe('a sack is a package', () => {
    /** A sack as the milling rows author it: the kind, the size, the shape. */
    function sack(): Package {
      const s = makeStuff(() => new Package());
      stampTemplatePathForTest(s, `/obj/test/sack-${seq++}`);
      s.setCategory('sack');
      s.setKeywords(['flour', 'sack', 'meal']);
      s.setPrimaryKeyword('flour');
      s.setInteriorCapacity(Quantity.of(25, 'L'));
      return s;
    }

    it('starts shut', () => {
      const s = sack();
      expect(MixinApi.isSealable(s)).toBe(true);
      expect(s.isOpen()).toBe(false);
    });

    it('is counted: by what it holds when full, as a sack when empty', () => {
      const s = sack();
      expect(MixinApi.isCirculating(s)).toBe(true);
      expect(s.getCensusKey()).toBe('vessel:sack');
      fill(s, 'flour', 20);
      expect(s.getCensusKey()).toBe('material:flour');
    });

    it("carries a grade and a maker's mark — on the holder, never the payload", () => {
      const s = sack();
      fill(s, 'flour', 20);
      expect(MixinApi.isCrafted(s)).toBe(true);
      s.setGradeBand('fine');
      s.setMaker('/platform/agent/Avatar/miller');
      expect(s.getGradeBand()).toBe('fine');
      expect(s.getMaker()).toBe('/platform/agent/Avatar/miller');
    });

    it('has a temperature: a sack in a cold barn keeps better than one by the oven', () => {
      const s = sack();
      expect(MixinApi.isThermal(s)).toBe(true);
      expect(s.getTemperature().rawValue()).toBeGreaterThan(0);
    });

    it('⚠ VesselKind is composed once — on Package, not on GradedReceptacle', () => {
      expect(MixinApi.hasMixin(sack(), 'VesselKindMixin')).toBe(true);
      expect(MixinApi.hasMixin(makeStuff(() => new GradedReceptacle()), 'VesselKindMixin')).toBe(false);
    });
  });
});
