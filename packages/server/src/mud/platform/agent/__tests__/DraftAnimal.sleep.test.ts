/**
 * ⭐ Made to go, a draft animal wakes first (organism-sleep finalize). It
 * dozes on its feet in the shafts (D11, requirements drive step 10), but
 * nothing pulls a cart asleep: driven on, it wakes, then goes, and the cart
 * comes with it.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import DraftAnimal from '../DraftAnimal';
import Species from '../../../lib/species/Species';
import Fauna from '../../../lib/species/Fauna';
import Condition from '../../idea/Condition';
import CartesianZone from '../../idea/zone/CartesianZone';
import Location from '../../../lib/place/Location';
import Exit from '../../../lib/boundary/Exit';
import { StuffApi } from '../../../api/stuff';
import { ContainmentApi } from '../../../api/containment';
import { TemplatePaths } from '../../../lib/paths';
import { Quantity } from '../../../lib/quantity';
import { Postures } from '../../../lib/slot/Postured';
import { buildAllModes } from '../../../lib/locomotion/__tests__/test-helpers';
import { cart } from '../../../lib/slot/__tests__/haulage-fixtures';
import { makeStuff, stampTemplatePathForTest } from '../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { standMaterials, TEST_TISSUES } from '../../../lib/material/__tests__/materials';
import { LocomotionApi } from '../../../api/locomotion';

function seedAsleepRow(): void {
  if (StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) return;
  const c = makeStuff(() => new Condition());
  c.setSignature([{ kind: 'sleep' }] as never);
  stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
}

describe('a dozing draft animal, driven on', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    standMaterials(TEST_TISSUES);
    buildAllModes();
    seedAsleepRow();
  });
  afterEach(() => StuffApi.clearAll());

  it('wakes when the cart is driven, then pulls it through', async () => {
    const zone = makeStuff(() => new CartesianZone());
    const yard = makeStuff(() => new Location());
    const lane = makeStuff(() => new Location());
    zone.addLocation(yard, 0, 0, 0);
    zone.addLocation(lane, 0, 1, 0);
    const north = makeStuff(
      () => new Exit({ direction: 'north', source: yard, destination: lane, media: ['ground'] }),
    );

    const species = makeStuff(() => new Fauna());
    species.setSleepNeed(3);
    species.setSleepBout(0.25);
    species.setSleepsStanding(true);
    stampTemplatePathForTest(species, '/nature/idea/species/test/draft-horse');
    const horse = makeStuff(() => new DraftAnimal());
    horse.setSpecies(species);
    horse.setMass(Quantity.of(600, 'kg'));
    ContainmentApi.move(horse, yard);
    const c = cart();
    ContainmentApi.move(c, yard);
    horse.hitch(c);

    // Dozing in the shafts, on its feet.
    horse.setPosture(Postures.Stand);
    expect(horse.fallAsleep().ok).toBe(true);
    expect(horse.getConsciousness()).toBe('asleep');

    const crossed = await LocomotionApi.go(horse, north, 'walk');

    expect(horse.getConsciousness()).toBe('conscious');
    expect(crossed.ok).toBe(true);
    expect(horse.getContainer()).toBe(lane);
    expect(c.getContainer()).toBe(lane);
  });
});
