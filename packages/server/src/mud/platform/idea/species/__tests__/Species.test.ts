import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Species from '../../../../lib/species/Species';
import Fauna from '../../../../lib/species/Fauna';
import Insect from '../Insect';
import Animal from '../Animal';
import Domesticate from '../Domesticate';
import AquaticAnimal from '../AquaticAnimal';
import Person from '../Person';
import ConstructedPerson from '../ConstructedPerson';
import Spirit from '../Spirit';
import Plant from '../Plant';
import Fungus from '../Fungus';
import BodyPlan from '../BodyPlan';
import Clade from '../Clade';
import Material from '../../../../lib/material/Material';
import { Idea } from '../../../../lib/stuff/Idea';
import { MixinApi } from '../../../../api/mixin';
import { Mixins } from '../../../../lib/mixin';
import { StuffApi } from '../../../../api/stuff';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../lib/stuff/Stuff';

function withTemplatePath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

describe('Species', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    StuffApi.clearAll();
  });

  it('extends Idea via SingletonMixin', () => {
    const s = makeStuff(() => new Species());
    expect(s).toBeInstanceOf(Idea);
    expect(MixinApi.hasMixin(s, Mixins.Singleton)).toBe(true);
  });

  it('round-trips scalar fields', () => {
    const s = makeStuff(() => new Species());
    s.setBinomial('Homo sapiens');
    s.setCommonNames(['human', 'man']);
    s.setLifecycleStates(['alive', 'dead', 'undead']);
    s.setSexDeterminationSystem('xy');
    s.setReproductiveMode('sexual');
    s.setLifespanMin(0);
    s.setLifespanMax(120);
    s.setCircadianBand('diurnal');
    s.setDiet('omnivore');
    expect(s.getBinomial()).toBe('Homo sapiens');
    expect(s.getCommonNames()).toEqual(['human', 'man']);
    expect(s.getLifecycleStates()).toEqual(['alive', 'dead', 'undead']);
    expect(s.getSexDeterminationSystem()).toBe('xy');
    expect(s.getReproductiveMode()).toBe('sexual');
    expect(s.getLifespanMin()).toBe(0);
    expect(s.getLifespanMax()).toBe(120);
    expect(s.getCircadianBand()).toBe('diurnal');
    expect(s.getDiet()).toBe('omnivore');
  });

  it('cross-references resolve lazily via templatePath', () => {
    const biped = withTemplatePath(
      makeStuff(() => new BodyPlan()),
      '/nature/idea/species/BodyPlan/biped'
    );
    const animalia = withTemplatePath(
      makeStuff(() => new Clade()),
      '/nature/idea/species/animalia'
    );
    const flesh = withTemplatePath(
      makeStuff(() => new Material()),
      '/nature/idea/material/tissue/flesh'
    );

    const sapiens = makeStuff(() => new Species());
    sapiens.setBodyPlan(biped);
    sapiens.setClade('/nature/idea/species/animalia');
    sapiens.setDefaultMaterial(flesh);
    expect(sapiens._bodyPlanPath).toBe('/nature/idea/species/BodyPlan/biped');
    expect(sapiens.getKingdomPath()).toBe('/nature/idea/species/animalia');
    expect(sapiens._defaultMaterialPath).toBe('/nature/idea/material/tissue/flesh');
    expect(sapiens.getBodyPlan()).toBe(biped);
    expect(sapiens.getKingdom()).toBe(animalia);
    expect(sapiens.getDefaultMaterial()).toBe(flesh);
  });

  it('cross-reference setters accept null', () => {
    const sapiens = makeStuff(() => new Species());
    sapiens.setBodyPlan(null);
    expect(sapiens.getBodyPlan()).toBeNull();
  });

  describe('senses (one capability, a profile per channel — species D8)', () => {
    it('a vision profile round-trips through the map', () => {
      const s = makeStuff(() => new Fauna());
      s.setSenses({ vision: { scotopicMin: 'pitch-black', photopicMax: 'blinding', bandShift: -1 } });
      expect(s.senseProfile('vision')).toEqual({
        scotopicMin: 'pitch-black',
        photopicMax: 'blinding',
        bandShift: -1,
      });
    });

    it('a channel is present by being a key; an empty profile reads the default (null)', () => {
      const s = makeStuff(() => new Fauna());
      s.setSenses({ smell: { acuity: 'keen' }, hearing: {} });
      expect(s.hasSense('smell')).toBe(true);
      expect(s.senseProfile('smell')).toEqual({ acuity: 'keen' });
      expect(s.hasSense('hearing')).toBe(true);
      expect(s.senseProfile('hearing')).toBeNull();
      expect(s.hasSense('vision')).toBe(false);
      expect(s.senseProfile('vision')).toBeNull();
    });

    it('no senses on construction', () => {
      const s = makeStuff(() => new Fauna());
      expect(s.getSenses()).toEqual({});
    });

    it('a kind with no Senses capability has none (a plant)', () => {
      const s = makeStuff(() => new Plant());
      expect(MixinApi.hasSenses(s)).toBe(false);
    });

    it('rejects an unknown acuity, an unknown channel and a not-applicable channel (P3)', () => {
      const s = makeStuff(() => new Fauna());
      expect(() => s.setSenses({ smell: { acuity: 'bionic' as never } })).toThrow(/smell acuity must be one of/);
      expect(() => s.setSenses({ smell: { acuity: 'none' as never } })).toThrow(/smell acuity must be one of/);
      expect(() => s.setSenses({ echolocation: {} } as never)).toThrow(/not a sense channel/);
      expect(() => s.setSenses({ taste: null } as never)).toThrow(/must be a profile object/);
    });
  });

  // ────────────────────────────────────────────────────────────
  // R2.4 cleanup on destruct (OPEN-4 resolution).

  it('⭐ a path that names no Clade is no kingdom (a typed check, not a probe)', () => {
    const plan = withTemplatePath(
      makeStuff(() => new BodyPlan()),
      '/nature/idea/species/BodyPlan/_not-a-clade'
    );
    const s = makeStuff(() => new Species());
    s.setClade(plan.getTemplatePath());
    expect(s.getKingdom()).toBeNull();
    s.setClade('');
    expect(s.getKingdomPath()).toBeNull();
  });
});

describe('Species — vision profile (underwater browser walk)', () => {
  it('⭐ a profile that authors no bandShift shifts by nothing, never by undefined', () => {
    const s = makeStuff(() => new Fauna());
    s.setSenses({ vision: { scotopicMin: 'very-dim', photopicMax: 'bright' } as never });
    expect(s.senseProfile('vision')?.bandShift).toBe(0);
    s.setSenses({ vision: { scotopicMin: 'very-dim', photopicMax: 'bright', bandShift: 1 } });
    expect(s.senseProfile('vision')?.bandShift).toBe(1);
  });
});

describe('Species — a sleep a body can live (organism-sleep finalize)', () => {
  afterEach(() => StuffApi.clearAll());

  it('⭐ a row whose bout outruns its need is refused at the read — it does not sleep, and nothing throws', async () => {
    // `sleepNeed: 1.5` over an inherited bout (the class default 8): each
    // setter is satisfied, and only the pair is wrong.
    const bad = await StuffApi.create(() => {
      const s = new Fauna();
      s.setSleepNeed(1.5);
      return s;
    });
    expect(() => bad.getSleepHabit()).not.toThrow();
    expect(bad.getSleepHabit()).toBeNull();
  });

  it('a row whose bout fits stands; a kind that does not sleep composes no Sleep', async () => {
    const ok = await StuffApi.create(() => {
      const s = new Fauna();
      s.setSleepNeed(3);
      s.setSleepBout(0.25);
      return s;
    });
    expect(ok.getSleepHabit()?.boutH).toBe(0.25);
    const shade = await StuffApi.create(() => new Spirit());
    expect(MixinApi.hasSleep(shade)).toBe(false);
  });
});

describe('Species — a mind (mind D2)', () => {
  afterEach(() => StuffApi.clearAll());

  it('no mind without the capability; an animal\'s six by default; a list and [] round-trip; an unknown feed throws', () => {
    expect(MixinApi.hasMind(makeStuff(() => new Insect()))).toBe(false);
    const s = makeStuff(() => new Animal());
    expect(MixinApi.hasMind(s)).toBe(true);
    expect(s.getMindFeeds()).toEqual(['hunger', 'thirst', 'tiredness', 'pain', 'cold', 'heat', 'relief']);
    s.setMind(['hunger', 'pain']);
    expect(s.getMindFeeds()).toEqual(['hunger', 'pain']);
    s.setMind([]);
    expect(MixinApi.hasMind(s)).toBe(true);
    expect(s.getMindFeeds()).toEqual([]);
    expect(makeStuff(() => new ConstructedPerson()).getMindFeeds()).toEqual([]);
    expect(() => s.setMind(['dread'])).toThrow(/unknown feed 'dread'/);
  });
});

describe('Species — the classes compose the capabilities (species D3)', () => {
  it('each class has exactly its capabilities', () => {
    const caps = (sp: Stuff): string[] =>
      (['Personhood', 'Sentience', 'Mind', 'Senses', 'Sleep', 'Tractability', 'Habitat', 'Physiology', 'Phenology', 'NaturalWeapons'] as const)
        .filter((c) => MixinApi.hasMixin(sp, Mixins[c]));
    const fauna = ['Senses', 'Sleep', 'Physiology', 'Phenology', 'NaturalWeapons'];
    expect(caps(makeStuff(() => new Plant()))).toEqual([]);
    expect(caps(makeStuff(() => new Fungus()))).toEqual([]);
    expect(caps(makeStuff(() => new Insect())).sort()).toEqual([...fauna, 'Tractability'].sort());
    expect(caps(makeStuff(() => new Animal())).sort()).toEqual([...fauna, 'Mind', 'Sentience'].sort());
    expect(caps(makeStuff(() => new Domesticate())).sort()).toEqual([...fauna, 'Mind', 'Sentience', 'Tractability'].sort());
    expect(caps(makeStuff(() => new AquaticAnimal())).sort()).toEqual([...fauna, 'Mind', 'Sentience', 'Tractability', 'Habitat'].sort());
    expect(caps(makeStuff(() => new Person())).sort()).toEqual([...fauna, 'Mind', 'Sentience', 'Personhood'].sort());
    expect(caps(makeStuff(() => new ConstructedPerson())).sort()).toEqual(['Personhood', 'Sentience', 'Mind', 'Senses'].sort());
    expect(caps(makeStuff(() => new Spirit())).sort()).toEqual(['Personhood', 'Sentience', 'Mind', 'Senses'].sort());
  });
});
