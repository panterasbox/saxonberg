/**
 * `Species.resolvedTissues()` — the plan's topology as proportions of a
 * whole body, which is what a cut's mass and texture are weighted by.
 *
 * ⭐⭐ **The body plan owns the topology.** A sheep and a cow genuinely
 * share which muscles they have and where; this read is how butchery asks
 * for them without caring which animal it is.
 *
 * ⚠ **A per-SPECIES share override is deferred**, and the reason is worth
 * keeping: it was written, tested and then taken back out, because
 * `lint:unconsumed-seams` refused an authored field whose only reader was
 * a derived method in its own file. It lands with the butcher's cut
 * masses — the wave where a pig being a third fat changes something a
 * player can see. The deferred test is kept in the scratchpad for that
 * wave.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import Species from '../../../../lib/species/Species';
import BodyPlan from '../BodyPlan';
import { StuffApi } from '../../../../api/stuff';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';

afterEach(() => StuffApi.clearAll());

const FAT = '/trade/ranching/idea/material/organic/animal-fat';
const LOIN = '/nature/idea/material/tissue/muscles/loin';
const BONE = '/nature/idea/material/tissue/bone';

function speciesWithPlan(): Species {
  const plan = makeStuffAtPath(
    () => new BodyPlan(),
    '/nature/idea/species/BodyPlan/test-quad',
  );
  plan.setName('test-quad');
  setFlatParts(plan, [
    {
      key: 'body.torso',
      parent: null,
      tissues: [
        { tissuePath: BONE, share: 0.14 },
        { tissuePath: LOIN, share: 0.3 },
        { tissuePath: FAT, share: 0.06 },
      ],
    },
    {
      key: 'body.leg.left',
      parent: 'body.torso',
      tissues: [{ tissuePath: LOIN, share: 0.5 }],
    },
  ]);
  const sp = makeStuff(() => new Species());
  sp._bodyPlanPath = '/nature/idea/species/BodyPlan/test-quad';
  return sp;
}

describe('Species.resolvedTissues', () => {
  it('⭐ resolves the plan as proportions summing to 1', () => {
    const sp = speciesWithPlan();
    const sum = sp.bodyFor()!.resolvedTissues().reduce((a, t) => a + t.share, 0);
    expect(sum).toBeCloseTo(1, 9);
    expect(sp.bodyFor()!.tissueShareOf(FAT)).toBeCloseTo(0.06, 9);
    // ⭐ A muscle on two parts sums across both — the shoulder comes off
    // both forelegs at once, and so does the loin here.
    expect(sp.bodyFor()!.tissueShareOf(LOIN)).toBeCloseTo(0.8, 9);
  });

  it('⚠ NORMALIZES a partial plan, so a test fixture stays honest', () => {
    // Shipped rows sum to 1 (`lint:anatomy` clause (a)) and the division
    // is identity there; a one-part fixture is still read as proportions
    // rather than as a body that is mostly missing.
    const plan = makeStuffAtPath(
      () => new BodyPlan(),
      '/nature/idea/species/BodyPlan/test-partial',
    );
    plan.setName('test-partial');
    setFlatParts(plan, [
      { key: 'body.torso', parent: null, tissues: [{ tissuePath: LOIN, share: 0.3 }] },
    ]);
    const sp = makeStuff(() => new Species());
    sp._bodyPlanPath = '/nature/idea/species/BodyPlan/test-partial';
    expect(sp.bodyFor()!.tissueShareOf(LOIN)).toBeCloseTo(1, 9);
  });

  it('names the parts carrying a tissue', () => {
    const sp = speciesWithPlan();
    expect(sp.bodyFor()!.partsCarrying(LOIN)).toEqual(['body.torso', 'body.leg.left']);
    expect(sp.bodyFor()!.partsCarrying(FAT)).toEqual(['body.torso']);
    expect(sp.bodyFor()!.partsCarrying('/nope')).toEqual([]);
  });

  it('a species with no plan resolves to nothing rather than throwing', () => {
    const sp = makeStuff(() => new Species());
    // W1: a species with no plan has no body at all — `null`, not an empty one.
    expect(sp.bodyFor()).toBeNull();
  });
});
