import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SpeciesApi } from '../species';
import { SpeciesLogic } from '../../platform/idea/api/SpeciesLogic';
import { SecurityError } from '../../lib/security/errors';
import { StuffApi } from '../stuff';
import Species from '../../lib/species/Species';
import Person from '../../platform/idea/species/Person';
import Clade from '../../platform/idea/species/Clade';
import { OrganismMixin } from '../../lib/species/Organism';
import Good from '../../lib/stuff/Good';
import { Idea } from '../../lib/stuff/Idea';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';

const OrganismThingBase = OrganismMixin(Good);
class OrganismThing extends OrganismThingBase {}

function withTemplatePath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

function setupAnimaliaOrganism(): {
  organism: InstanceType<typeof OrganismThing>;
  animalia: Clade;
} {
  const animalia = withTemplatePath(
    makeStuff(() => new Clade()),
    '/stuff/idea/species/animalia'
  );
  animalia.setName('Animalia');
  animalia.setRank('kingdom');

  const sapiens = withTemplatePath(
    makeStuff(() => new Person()),
    '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens'
  );
  sapiens.setKingdom('/stuff/idea/species/animalia');
  // ⭐ Its kind's five channels, each the human default (kind/animal, species D8).
  sapiens.setSenses({ vision: {}, hearing: {}, smell: {}, touch: {}, taste: {} });

  const organism = makeStuff(() => new OrganismThing());
  organism.setSpecies(sapiens);
  return { organism, animalia };
}

function setupConstructaOrganism(): InstanceType<typeof OrganismThing> {
  const constructa = withTemplatePath(
    makeStuff(() => new Clade()),
    '/stuff/idea/species/constructa'
  );
  constructa.setName('Constructa');
  constructa.setRank('kingdom');

  const robot = withTemplatePath(
    makeStuff(() => new Species()),
    '/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv'
  );
  robot.setKingdom('/stuff/idea/species/constructa');

  const organism = makeStuff(() => new OrganismThing());
  organism.setSpecies(robot);
  return organism;
}

describe('SpeciesApi', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    StuffApi.clearAll();
  });

  describe('getKingdom', () => {
    it("reads the species' kingdom — the Clade its kind names (idea-rows D8)", () => {
      const { organism, animalia } = setupAnimaliaOrganism();
      expect(SpeciesApi.getKingdom(organism)).toBe(animalia);
      expect(SpeciesApi.getKingdom(organism)?.getName()).toBe('Animalia');
    });

    it('returns null when species is unset', () => {
      const organism = makeStuff(() => new OrganismThing());
      expect(SpeciesApi.getKingdom(organism)).toBeNull();
    });
  });

  describe('lifecycle predicates (object-owned on OrganismMixin)', () => {
    it('isAlive / isDead / isUndead', () => {
      const organism = makeStuff(() => new OrganismThing());
      organism.setLifecycleState('alive');
      expect(organism.isAlive()).toBe(true);
      expect(organism.isDead()).toBe(false);

      organism.setLifecycleState('dead');
      expect(organism.isAlive()).toBe(false);
      expect(organism.isDead()).toBe(true);

      organism.setLifecycleState('undead');
      expect(organism.isUndead()).toBe(true);
    });

    it('isPowered / destroyed-state read', () => {
      const organism = makeStuff(() => new OrganismThing());
      organism.setLifecycleState('powered');
      expect(organism.isPowered()).toBe(true);
      organism.setLifecycleState('destroyed');
      expect(organism.getLifecycleState()).toBe('destroyed');
    });
  });

  describe('isAnimate dispatch table', () => {
    it('Animalia: alive → true, dead → false, undead → true', () => {
      const { organism } = setupAnimaliaOrganism();
      organism.setLifecycleState('alive');
      expect(SpeciesApi.isAnimate(organism)).toBe(true);
      organism.setLifecycleState('dead');
      expect(SpeciesApi.isAnimate(organism)).toBe(false);
      organism.setLifecycleState('undead');
      expect(SpeciesApi.isAnimate(organism)).toBe(true);
    });

    it('Constructa: powered → true, unpowered → false, destroyed → false', () => {
      const organism = setupConstructaOrganism();
      organism.setLifecycleState('powered');
      expect(SpeciesApi.isAnimate(organism)).toBe(true);
      organism.setLifecycleState('unpowered');
      expect(SpeciesApi.isAnimate(organism)).toBe(false);
      organism.setLifecycleState('destroyed');
      expect(SpeciesApi.isAnimate(organism)).toBe(false);
    });

    it('Plantae: never animate (no Agent surface in v1)', () => {
      const plantae = withTemplatePath(
        makeStuff(() => new Clade()),
        '/stuff/idea/species/plantae'
      );
      plantae.setName('Plantae');
      plantae.setRank('kingdom');
      const peace = withTemplatePath(
        makeStuff(() => new Species()),
        '/stuff/idea/species/plantae/.../wallisii'
      );
      peace.setKingdom('/stuff/idea/species/plantae');
      const plant = makeStuff(() => new OrganismThing());
      plant.setSpecies(peace);
      plant.setLifecycleState('alive');
      expect(SpeciesApi.isAnimate(plant)).toBe(false);
    });

    it('non-Organism: never animate', () => {
      const idea = makeStuff(() => new Idea());
      expect(SpeciesApi.isAnimate(idea)).toBe(false);
    });

    it('Organism with no species: never animate', () => {
      const organism = makeStuff(() => new OrganismThing());
      organism.setLifecycleState('alive');
      expect(SpeciesApi.isAnimate(organism)).toBe(false);
    });
  });

  // deriveSensorium was retired in favor of PerceptionApi.sensorium —
  // see `api/__tests__/perception.test.ts` for the new coverage.
});

describe('SpeciesLogic singleton encapsulation', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('lives at /platform/idea/api/species once the facade has materialized it', () => {
    // A facade call lazily creates the logic singleton. A non-Organism
    // Stuff returns false without touching the taxonomy walk.
    SpeciesApi.isAnimate(makeStuff(() => new Idea()));
    const logic = StuffApi.findByTemplatePath('/platform/idea/api/species');
    expect(logic).toBeDefined();
    expect(StuffApi.findByPathGlob('/platform/idea/api/*')).toContain(logic);
  });

  it('denies a direct logic-method call from a non-SpeciesApi caller', () => {
    const idea = makeStuff(() => new Idea());
    SpeciesApi.isAnimate(idea);
    const logic = StuffApi.findByTemplatePath<SpeciesLogic>(
      '/platform/idea/api/species'
    );
    expect(logic).toBeDefined();
    // The test module is not `mud/api/species#SpeciesApi`, so the
    // FromModule gate on the logic's own methods denies the call.
    expect(() => logic!.isAnimate(idea)).toThrow(SecurityError);
  });
});

describe('the dossier shows the effective sense (idea-rows W6)', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => StuffApi.clearAll());

  /**
   * ⭐ Homo sapiens' row stated the modality's default eye until W5
   * deleted it as a dead line; its dossier read
   * `Vision: baseline (pitch-black–blinding)` before and must still.
   */
  it('an animal that authors no eye or nose reads the default ones', async () => {
    setupAnimaliaOrganism();
    const sapiens = StuffApi.findByTemplatePath<Person>(
      '/stuff/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens'
    )!;
    expect(sapiens.senseProfile('vision')).toBeNull();
    const dossier = await SpeciesApi.buildDossier(sapiens, sapiens.getTemplatePath()!);
    const rows = dossier.sections.flatMap((s) => s.rows);
    expect(rows).toContainEqual({ label: 'Vision', value: 'baseline (pitch-black–blinding)' });
    expect(rows).toContainEqual({ label: 'Smell', value: 'normal acuity' });
  });

  it('a species outside the animals claims no eye it lacks', async () => {
    setupConstructaOrganism();
    const robot = StuffApi.findByTemplatePath<Species>(
      '/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv'
    )!;
    const dossier = await SpeciesApi.buildDossier(robot, robot.getTemplatePath()!);
    const labels = dossier.sections.flatMap((s) => s.rows).map((r) => r.label);
    expect(labels).not.toContain('Vision');
    expect(labels).not.toContain('Smell');
  });
});
