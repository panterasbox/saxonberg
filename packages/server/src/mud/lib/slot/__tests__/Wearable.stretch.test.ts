/**
 * ⭐ Stretch — within a garment's give, being tight costs nothing and being
 * loose is taken up (rubber build).
 *
 * The give is `elasticity × the worn fraction × the form's stretch`, read
 * off the WAIST detail's material when one is set. A broad body (92 kg,
 * 1.88 m) on the human plan average (70 kg, 1.75 m) is tight in a plain
 * stock pair and not tight in an elastic one; the drive's body is an orc
 * (100 kg, 1.92 m — species W2 retired the half species).
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WearableMixin } from '../Wearable';
import { SlottableMixin } from '../Slottable';
import { ConstructedMixin } from '../../material/Constructed';
import { ContainableMixin } from '../../spatial/Containable';
import Good from '../../stuff/Good';
import Material from '../../material/Material';
import Polymer from '../../../platform/idea/material/Polymer';
import { Construction } from '../../material/Construction';
import { Creature } from '../../creature/Creature';
import Species from '../../species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { rememberFabric, forgetFabrics, fabricPath } from '../../material/__tests__/fabrics';
import { standMaterials, TEST_TISSUES } from '../../material/__tests__/materials';
import { setFlatParts } from '../../species/__tests__/flat-body';

class TestGarment extends WearableMixin(
  SlottableMixin(ContainableMixin(ConstructedMixin(Good))),
) {}

let seq = 0;
let planPath = '';
let plan: BodyPlan;

function material(name: string, elasticityPct: number): Material {
  const m = makeStuff(() => new Polymer());
  m.setName(name);
  m.setDensity(Quantity.of(1200, 'kg/m³'));
  m.setThermalConductivity(Quantity.of(0.05, 'W/(m·K)'));
  m.setElasticity(Quantity.of(elasticityPct, '%'));
  stampTemplatePathForTest(m, `/nature/idea/material/test/stretch-${name}-${seq++}`);
  return m;
}

function wearer(massKg: number, statureM: number): Creature {
  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  species.setAdultMass(massKg);
  species.setStature(statureM);
  stampTemplatePathForTest(species, `/nature/idea/species/test/stretch-${seq++}`);
  const c = makeStuff(() => new Creature());
  c.setSpecies(species);
  return c;
}

function trousers(cloth: Material, form = fabricPath('woven'), waist?: Material): TestGarment {
  const g = makeStuff(() => new TestGarment());
  g.setMaterial(cloth);
  if (waist) g.setMaterial(waist, 'waist');
  g.setMass(Quantity.of(0.5, 'kg'));
  g.setConstructionForm(form);
  g.setSlotClaim(planPath, ['torso']);
  return g;
}

beforeEach(() => {
  installV1QuantityMarshallers();
  for (const [key, loft, stretch] of [
    [fabricPath('woven'), 0.1, undefined],
    [fabricPath('knit'), 0.45, 1.45],
    [fabricPath('felted'), 0.6, 0],
  ] as const) {
    rememberFabric({ key, layerBand: 0, loft, weaveDensity: 0.5, drape: 0.5, stretch });
  }
  plan = makeStuff(() => new BodyPlan());
  plan.setName(`stretch-biped-${seq}`);
  plan.setBaseMass(70);
  plan.setBaseStature(1.75);
  plan.setSlots([{ name: 'torso', accepts: 'WearableMixin', capacity: 4, covers: ['body.torso'] }]);
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [{ tissuePath: '/nature/idea/material/tissue/flesh', share: 1 }] },
  ]);
  planPath = `/nature/idea/species/BodyPlan/stretch-${seq++}`;
  stampTemplatePathForTest(plan, planPath);
  standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
});
afterEach(() => {
  forgetFabrics();
  StuffApi.clearAll();
});

describe('⭐ stretch takes up a misfit', () => {
  it('a broad body is tight in plain stock linen and not in an elastic waist', () => {
    const broad = wearer(92, 1.88);
    const linen = material('linen', 3);
    const rubber = material('rubber', 500);
    const plain = trousers(linen).fitOn(broad);
    const elastic = trousers(linen, fabricPath('woven'), rubber).fitOn(broad);
    expect(plain.tightness).toBeGreaterThan(0.05);
    expect(elastic.tightness).toBeLessThan(0.05);
    expect(elastic.distance).toBeLessThan(plain.distance);
  });

  it("the drive's body, an orc, is tight in plain stock linen and not in an elastic waist", () => {
    const orc = wearer(100, 1.92);
    const linen = material('linen', 3);
    const plain = trousers(linen).fitOn(orc);
    const elastic = trousers(linen, fabricPath('woven'), material('rubber', 500)).fitOn(orc);
    expect(plain.tightness).toBeGreaterThan(0.05);
    expect(elastic.tightness).toBeLessThan(0.05);
  });

  it('⚠ the give is round the body, not along it: a tall thin body is still short in the leg', () => {
    const tall = wearer(76, 2.05);
    const rubber = material('rubber', 500);
    const fit = trousers(material('linen', 3), fabricPath('woven'), rubber).fitOn(tall);
    // Stature alone is 17 % over the cut; the band does nothing for it.
    expect(fit.tightness).toBeGreaterThan(0.05);
  });

  it('an elastic waist takes up looseness too: a gnome-thin body is held, not swamped', () => {
    const slight = wearer(55, 1.75);
    const linen = material('linen', 3);
    const plain = trousers(linen).fitOn(slight);
    const elastic = trousers(linen, fabricPath('woven'), material('rubber', 500)).fitOn(slight);
    expect(plain.looseness).toBeGreaterThan(0.05);
    expect(elastic.looseness).toBe(0);
  });

  it('the form decides how far the fiber gives: knit more than woven, felt nothing', () => {
    const wool = material('wool', 30);
    const knit = trousers(wool, fabricPath('knit')).stretchAllowance();
    const woven = trousers(wool, fabricPath('woven')).stretchAllowance();
    const felt = trousers(wool, fabricPath('felted')).stretchAllowance();
    expect(knit).toBeGreaterThan(woven);
    expect(woven).toBeCloseTo(0.3 * 0.04, 6);
    expect(felt).toBe(0);
  });

  it('a rigid garment gives nothing: no elasticity, no allowance', () => {
    expect(trousers(material('plate', 0)).stretchAllowance()).toBe(0);
  });
});
