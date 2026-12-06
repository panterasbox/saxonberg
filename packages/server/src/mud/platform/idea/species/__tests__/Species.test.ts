import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Species from '../Species';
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
      '/stuff/idea/species/BodyPlan/biped'
    );
    const animalia = withTemplatePath(
      makeStuff(() => new Clade()),
      '/stuff/idea/species/animalia'
    );
    const flesh = withTemplatePath(
      makeStuff(() => new Material()),
      '/stuff/idea/material/tissue/flesh'
    );

    const sapiens = makeStuff(() => new Species());
    sapiens.setBodyPlan(biped);
    sapiens.setKingdom('/stuff/idea/species/animalia');
    sapiens.setDefaultMaterial(flesh);
    expect(sapiens._bodyPlanPath).toBe('/stuff/idea/species/BodyPlan/biped');
    expect(sapiens.getKingdomPath()).toBe('/stuff/idea/species/animalia');
    expect(sapiens._defaultMaterialPath).toBe('/stuff/idea/material/tissue/flesh');
    expect(sapiens.getBodyPlan()).toBe(biped);
    expect(sapiens.getKingdom()).toBe(animalia);
    expect(sapiens.getDefaultMaterial()).toBe(flesh);
  });

  it('cross-reference setters accept null', () => {
    const sapiens = makeStuff(() => new Species());
    sapiens.setBodyPlan(null);
    expect(sapiens.getBodyPlan()).toBeNull();
  });

  it('visionProfile round-trips as a flat 3-scalar object', () => {
    const s = makeStuff(() => new Species());
    s.setVisionProfile({
      scotopicMin: 'pitch-black',
      photopicMax: 'blinding',
      bandShift: -1,
    });
    expect(s.getVisionProfile()).toEqual({
      scotopicMin: 'pitch-black',
      photopicMax: 'blinding',
      bandShift: -1,
    });
  });

  describe('olfactoryProfile (senses build)', () => {
    it('round-trips a valid profile', () => {
      const s = makeStuff(() => new Species());
      s.setOlfactoryProfile({ acuity: 'keen' });
      expect(s.getOlfactoryProfile()).toEqual({ acuity: 'keen' });
    });

    it('round-trips null', () => {
      const s = makeStuff(() => new Species());
      s.setOlfactoryProfile({ acuity: 'normal' });
      s.setOlfactoryProfile(null);
      expect(s.getOlfactoryProfile()).toBeNull();
    });

    it('defaults to null on construction', () => {
      const s = makeStuff(() => new Species());
      expect(s.getOlfactoryProfile()).toBeNull();
    });

    it('observable presence vs absence', () => {
      const dog = makeStuff(() => new Species());
      dog.setOlfactoryProfile({ acuity: 'keen' });
      const rock = makeStuff(() => new Species());
      // null indicates "no smell" for a species (a rock); a non-null
      // value indicates the species has a smell sense.
      expect(dog.getOlfactoryProfile()).not.toBeNull();
      expect(rock.getOlfactoryProfile()).toBeNull();
    });

    it('rejects unknown acuity value; per-field invariant', () => {
      const s = makeStuff(() => new Species());
      expect(() =>
        s.setOlfactoryProfile({
          // @ts-expect-error deliberately invalid value
          acuity: 'bionic',
        }),
      ).toThrow(/acuity must be one of/);
    });

    it('rejects non-object profile', () => {
      const s = makeStuff(() => new Species());
      expect(() =>
        // @ts-expect-error deliberately invalid value
        s.setOlfactoryProfile('keen'),
      ).toThrow(/must be null or a profile object/);
    });
  });

  // ────────────────────────────────────────────────────────────
  // R2.4 cleanup on destruct (OPEN-4 resolution).

  it('⭐ a path that names no Clade is no kingdom (a typed check, not a probe)', () => {
    const plan = withTemplatePath(
      makeStuff(() => new BodyPlan()),
      '/stuff/idea/species/BodyPlan/_not-a-clade'
    );
    const s = makeStuff(() => new Species());
    s.setKingdom(plan.getTemplatePath());
    expect(s.getKingdom()).toBeNull();
    s.setKingdom('');
    expect(s.getKingdomPath()).toBeNull();
  });
});

describe('Species — vision profile (underwater browser walk)', () => {
  it('⭐ a profile that authors no bandShift shifts by nothing, never by undefined', () => {
    const s = makeStuff(() => new Species());
    s.setVisionProfile({ scotopicMin: 'very-dim', photopicMax: 'bright' } as never);
    expect(s.getVisionProfile()?.bandShift).toBe(0);
    s.setVisionProfile({ scotopicMin: 'very-dim', photopicMax: 'bright', bandShift: 1 });
    expect(s.getVisionProfile()?.bandShift).toBe(1);
  });
});

describe('Species — a sleep a body can live (organism-sleep finalize)', () => {
  afterEach(() => StuffApi.clearAll());

  it('⭐ a row whose bout outruns its need is refused at the read — it does not sleep, and nothing throws', async () => {
    // `sleepNeed: 1.5` over an inherited bout (the class default 8): each
    // setter is satisfied, and only the pair is wrong.
    const bad = await StuffApi.create(() => {
      const s = new Species();
      s.setSleepNeed(1.5);
      return s;
    });
    expect(() => bad.getSleepHabit()).not.toThrow();
    expect(bad.getSleepHabit()).toBeNull();
  });

  it('a row whose bout fits stands; so does a kind that does not sleep at all', async () => {
    const ok = await StuffApi.create(() => {
      const s = new Species();
      s.setSleepNeed(3);
      s.setSleepBout(0.25);
      return s;
    });
    expect(ok.getSleepHabit()?.boutH).toBe(0.25);
    const shade = await StuffApi.create(() => {
      const s = new Species();
      s.setSleepNeed(1.5);
      s.setSleeps(false);
      return s;
    });
    expect(shade.getSleepHabit()).toBeNull();
  });
});

describe('Species — a mind (mind D2)', () => {
  afterEach(() => StuffApi.clearAll());

  it('no mind by default; a list, [] and none round-trip; an unknown feed throws', () => {
    const s = makeStuff(() => new Species());
    expect(s.hasMind()).toBe(false);
    s.setMind(['hunger', 'pain']);
    expect(s.hasMind()).toBe(true);
    expect(s.getMindFeeds()).toEqual(['hunger', 'pain']);
    s.setMind([]);
    expect(s.hasMind()).toBe(true);
    expect(s.getMindFeeds()).toEqual([]);
    s.setMind('none');
    expect(s.hasMind()).toBe(false);
    expect(() => s.setMind(['dread'])).toThrow(/unknown feed 'dread'/);
  });
});
