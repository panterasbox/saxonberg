/**
 * What a batch was made of, once time has worked on it (food-and-drink D5):
 * a ferment turns its parts into its product, a leavening does not.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Vat from '../../../platform/thing/Vat';
import Food from '../../../platform/idea/material/Food';
import MaturationProfile from '../MaturationProfile';
import type Material from '../../material/Material';
import { WorldClockApi } from '../../../api/worldclock';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../quantity';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import '../../../platform/idea/registry/WorldClockRegistry';
import { rememberProfile } from './profiles';

const DAY = 86_400;
const BASE = 20_000_000;
let now = BASE;

const ROOT = '/stuff/idea/_test/parts/idea/material';
const HONEY = `${ROOT}/honey`;
const WATER = `${ROOT}/water`;
const MUST = `${ROOT}/parts-must`;
const MEAD = `${ROOT}/parts-mead`;
const DOUGH = `${ROOT}/parts-dough`;
const RISEN = `${ROOT}/parts-risen`;

function food(path: string, tags: string[]): void {
  makeStuffAtPath(() => {
    const m = new Food();
    m.setName(path.split('/').pop()!);
    m.setTags(tags);
    return m;
  }, path);
}

function profile(key: string, product: string): void {
  rememberProfile(() => {
    const p = new MaturationProfile();
    p.setKey(key);
    p.setInputCategory(key);
    p.setStallBelowK(283);
    p.setHappyK(295);
    p.setDamageAboveK(305);
    p.setRatePerDay(0.5);
    p.setProductMaterial(product);
    return p;
  }, `/stuff/idea/_test/parts/idea/maturation/${key}`);
}

let stood = false;
beforeEach(() => {
  WorldClockApi._resetForTesting();
  now = BASE;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
  if (stood) return;
  stood = true;
  food(HONEY, ['honey']);
  food(WATER, ['water']);
  food(MUST, ['parts-must']);
  food(MEAD, ['mead']);
  food(DOUGH, ['parts-dough']);
  food(RISEN, ['parts-dough', 'parts-risen']);
  profile('parts-must', MEAD);
  profile('parts-dough', RISEN);
});
afterEach(() => WorldClockApi._resetForTesting());

/** A vat of `material` made of honey and water, left until it has turned. */
function leave(material: string): Vat {
  const v = makeStuff(() => new Vat());
  v.setOpen(true);
  v.lastAmbientK = 295;
  v.stampedTemperatureK = 295;
  v.setBulkMaterial('interior', StuffApi.findByTemplatePath<Material>(material)! as unknown as Material);
  v.setBulkAmount('interior', Quantity.of(20, 'L'));
  v.setBulkPayload('interior', {
    maker: '/test/brewer',
    makeup: [
      { materialPath: HONEY, fraction: 0.3 },
      { materialPath: WATER, fraction: 0.7 },
    ],
  });
  void v.getMaturationPhase();
  now = BASE + 3 * DAY;
  expect(v.getMaturationPhase()).toBe('finished');
  return v;
}

describe('a batch that becomes something else', () => {
  it('⭐ mead is mead: not honey and water, and still its maker’s', () => {
    const v = leave(MUST);
    expect(v.getBulkMaterialPath('interior')).toBe(MEAD);
    expect(v.getBulkPayload('interior')?.makeup).toBeUndefined();
    expect(v.getBulkPayload('interior')?.maker).toBe('/test/brewer');
  });

  it('⭐ and risen dough is still the dough it was, honey and all', () => {
    const v = leave(DOUGH);
    expect(v.getBulkMaterialPath('interior')).toBe(RISEN);
    expect(v.getBulkPayload('interior')?.makeup).toHaveLength(2);
  });
});
