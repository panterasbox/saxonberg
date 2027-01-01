/**
 * ⭐ idea-rows D9 — `adultMass` absorbed the species' `baseMass`, and no
 * people's body weighs a gram more or less for it. Each people's seeded
 * mass is pinned, read off the SHIPPED rows through their kinds: ten
 * peoples stated `baseMass` at the idea-rows build (now `adultMass`), and
 * the six that stated neither gained a size of their own at species W2
 * (troll, ghoul, kobold, ogre, satyr, the attuned-born) — so the table is
 * W0's except those six and the W2 renames and retirements (the half
 * species retired; elf, dwarf and halfling renamed for the body).
 */
import "../../../../test-bootstrap";
import { describe, it, expect, afterEach } from 'vitest';
import { Creature } from '../Creature';
import Species from '../../species/Species';
import BodyPlan from '../../../platform/idea/species/BodyPlan';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { effectiveRow, inheritanceIndex } from '../../../../../scripts/pack-roots';

const HOMO = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/';
/** Each people's `getBaseMass()`: W0's table, with species W2's six sizes. */
const W0_KG: Record<string, number> = {
  [HOMO + 'draconicus']: 125, [HOMO + 'longaevus']: 64, [HOMO + 'ghulius']: 62,
  [HOMO + 'gnomus']: 30, [HOMO + 'infernalis']: 73, [HOMO + 'robustus']: 68,
  [HOMO + 'koboldus']: 18, [HOMO + 'ogrus']: 240, [HOMO + 'orcus']: 100,
  [HOMO + 'parvus']: 38, [HOMO + 'sapiens']: 70, [HOMO + 'satyrus']: 63,
  [HOMO + 'sensitivus']: 68,
  [HOMO + 'trollius']: 145, '/nature/idea/species/shade': 70,
  // species W2's four new peoples
  '/nature/idea/species/animalia/chordata/reptilia/squamata/sauridae/saurus/apricus': 85,
  '/nature/idea/species/animalia/chordata/mammalia/carnivora/felidae/felis/nyctops': 58,
  '/nature/idea/species/animalia/chordata/mammalia/perissodactyla/equidae/hippanthropus': 520,
  '/nature/idea/species/constructa/constructa/sapiens': 95,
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
