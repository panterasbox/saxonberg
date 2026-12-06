/**
 * ⭐ idea-rows D9 — `adultMass` absorbed the species' `baseMass`, and no
 * people's body weighs a gram more or less for it. Each people's seeded
 * mass is pinned at its pre-build (W0) value, read off the SHIPPED rows
 * through their kinds: ten peoples stated `baseMass` (now `adultMass`),
 * six state neither and take the biped plan's 70 kg, and the shade
 * inherits the human's.
 */
import "../../../../test-bootstrap";
import { describe, it, expect, afterEach } from 'vitest';
import { Creature } from '../Creature';
import Species from '../../../platform/idea/species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { effectiveRow, inheritanceIndex } from '../../../../../scripts/pack-roots';

const HOMO = '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/';
/** The W0 table (`species-table-w0`): each people's `getBaseMass()` before the build. */
const W0_KG: Record<string, number> = {
  [HOMO + 'draconicus']: 125, [HOMO + 'eldarinus']: 64, [HOMO + 'ghulius']: 70,
  [HOMO + 'gnomus']: 30, [HOMO + 'infernalis']: 73, [HOMO + 'khazadicus']: 68,
  [HOMO + 'koboldus']: 70, [HOMO + 'ogrus']: 70, [HOMO + 'orcus']: 100,
  [HOMO + 'periannath']: 38, [HOMO + 'sapiens']: 70, [HOMO + 'satyrus']: 70,
  [HOMO + 'semieldarinus']: 67, [HOMO + 'semiorcus']: 92, [HOMO + 'sensitivus']: 70,
  [HOMO + 'trollius']: 70, '/stuff/idea/species/shade': 70,
};

describe("a people's seeded mass is unchanged by adultMass (idea-rows D9)", () => {
  afterEach(() => StuffApi.clearAll());
  const idx = inheritanceIndex();
  const data = (p: string): Record<string, unknown> =>
    effectiveRow(p, idx.rows, idx.rules).data as Record<string, unknown>;

  for (const [path, kg] of Object.entries(W0_KG)) {
    it(`${path.split('/').pop()} weighs ${kg} kg`, () => {
      const d = data(path);
      expect(d.baseMass, 'the species field is retired').toBeUndefined();
      const planPath = d._bodyPlanPath as string;
      const plan = makeStuff(() => new BodyPlan());
      plan.setBaseMass((data(planPath).baseMass as number | undefined) ?? 0);
      stampTemplatePathForTest(plan, planPath);
      const species = makeStuff(() => new Species());
      species.setBodyPlan(plan);
      species.setAdultMass((d.adultMass as number | undefined) ?? 0);
      stampTemplatePathForTest(species, path);
      const creature = makeStuff(() => new Creature());
      creature.setSpecies(species);
      expect(species.getBaseMass()).toBe(kg);
      expect(creature.getMass().rawValue()).toBe(kg);
    });
  }
});
