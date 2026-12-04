/**
 * Raw matter is a `Lump`; a made good is on the class that is true of it
 * (thing-rows W6).
 *
 *  - **`Lump` rows carry no freshness.** Slag, marl, field stone and bone
 *    were `Provision` (a spoilage clock, a maker's mark); moulding sand and
 *    a lump of pulp were bare `Thing`. As `Lump` none of them spoils, and
 *    none is `Crafted` — which is what makes them recipe stock.
 *  - **A beeswax cake melts.** It was bare `Thing`, with no temperature at
 *    all; as a `Casting` it banks heat and, at its material's melting point,
 *    flows.
 *  - **The commons firebrick has a grade and a green state.** It was a
 *    `Scrap`; as a `Brick` it is graded and greenware like the pottery's
 *    made firebrick, which extends it.
 *
 * Each row's class is read from its own YAML (the `extends:` chain
 * resolved), so a row moved back off its class fails here.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { ContainmentApi } from '../../../api/containment';
import Lump from '../Lump';
import Casting from '../Casting';
import Brick from '../Brick';
import Floor from '../Floor';
import Place from '../../../lib/stuff/Place';
import FatOilWax from '../../idea/material/FatOilWax';
import type Material from '../../../lib/material/Material';
import { Quantity } from '../../../lib/quantity';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));

interface Row {
  class?: string;
  extends?: string;
  data?: Record<string, unknown>;
}

function row(path: string): Row {
  for (const pack of readdirSync(CONTENT)) {
    const file = join(CONTENT, pack, 'content', `${path.slice(1)}.yaml`);
    if (existsSync(file)) return YAML.parse(readFileSync(file, 'utf8')) as Row;
  }
  throw new Error(`no shipped row at ${path}`);
}

function classOf(path: string): string | undefined {
  const r = row(path);
  return r.class ?? (r.extends ? classOf(r.extends) : undefined);
}

class TestRoom extends Place {}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => installV1QuantityMarshallers());
afterEach(async () => {
  for (let i = 0; i < 6; i++) await flush();
  StuffApi.clearAll();
});

describe('raw matter is a Lump, and a Lump carries no freshness', () => {
  const LUMPS = [
    '/trade/smelting/thing/slag',
    '/trade/farming/thing/marl',
    '/trade/farming/thing/field-stone',
    '/trade/ranching/thing/bone',
    '/trade/smelting/thing/moulding-sand',
    '/stuff/thing/pulp',
  ];
  for (const path of LUMPS) {
    it(`${path} is a Lump`, () => {
      expect(classOf(path)).toBe('/platform/thing/Lump');
    });
  }

  it('a lump does not spoil and is not a made good', () => {
    const lump = makeStuff(() => new Lump());
    expect(MixinApi.isFresh(lump)).toBe(false);
    expect(MixinApi.isCrafted(lump)).toBe(false);
    expect(MixinApi.isThermal(lump)).toBe(true);
  });
});

describe('a beeswax cake is a Casting, and melts', () => {
  it('the row is a Casting', () => {
    expect(classOf('/trade/apiculture/thing/beeswax-cake')).toBe('/platform/thing/Casting');
    expect(classOf('/trade/rubber/thing/rubber-sheet')).toBe('/platform/thing/Casting');
  });

  it('⭐ held at the melting point and heated, the cake flows onto the floor', () => {
    const wax = makeStuffAtPath(() => {
      const m = new FatOilWax();
      m.setName('beeswax');
      m.setDensity(Quantity.of(960, 'kg/m³'));
      m.setSpecificHeat(Quantity.of(3400, 'J/(kg·K)'));
      m.setMeltingPoint(Quantity.of(335, 'K'));
      m.setLatentHeatOfFusion(Quantity.of(176000, 'J/kg'));
      return m;
    }, '/stuff/idea/material/_test/rm-beeswax') as unknown as Material;
    const room = makeStuff(() => new TestRoom());
    const floor = makeStuff(() => new Floor());
    floor.surfaceBulk = true;
    floor.setSurfaceCapacity(Quantity.of(100, 'L'));
    ContainmentApi.move(floor, room);

    const cake = makeStuff(() => new Casting());
    cake.setMass(Quantity.of(0.15, 'kg'));
    cake.setMaterial(wax);
    ContainmentApi.move(cake, room);
    cake.setStampedTemperatureK(335);
    cake.setLastAmbientK(335);
    expect(MixinApi.isMeltable(cake)).toBe(true);

    let melted = false;
    for (let i = 0; i < 20 && !melted; i++) {
      cake.depositHeat(5000);
      cake.reconcilePhase();
      melted = cake.isDestroyed();
    }
    expect(melted).toBe(true);
    expect(floor.getBulkMaterial('surface')?.getName()).toBe('beeswax');
  });
});

describe('the commons firebrick is a Brick', () => {
  it('the row is a Brick, and the pottery\'s firebrick inherits it', () => {
    expect(classOf('/stuff/thing/firebrick')).toBe('/platform/thing/Brick');
    expect(classOf('/trade/ceramics/thing/firebrick')).toBe('/platform/thing/Brick');
  });

  it('⭐ a brick has a grade and a green state', () => {
    const brick = makeStuff(() => new Brick());
    if (!MixinApi.isGraded(brick)) throw new Error('a brick is graded');
    expect(brick.getGrade().getBand()).toBeTruthy();
    expect(MixinApi.isGreenware(brick)).toBe(true);
    expect(typeof brick.isGreen()).toBe('boolean');
  });
});
