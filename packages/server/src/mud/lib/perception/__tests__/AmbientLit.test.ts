import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AppApi } from '../../../api/app';
import { AmbientLitMixin } from '../AmbientLit';
import { Idea } from '../../stuff/Idea';
import { MixinApi } from '../../../api/mixin';
import { ProxyApi } from '../../../api/proxy';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { Mixins } from '../../mixin';
import { Quantity } from '../../quantity';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

class TestAmbient extends AmbientLitMixin(Idea) {}

describe('AmbientLitMixin', () => {
  beforeEach(() => {
    installV1QuantityTagTables();
  });
  it('defaults to zero flux and null color', () => {
    const t = makeStuff(() => new TestAmbient());
    expect(t.getAmbientFlux().rawValue()).toBe(0);
    expect(t.getAmbientColorTemperature()).toBeNull();
  });

  it('setAmbientFlux accepts a Quantity<lumen>', () => {
    const t = makeStuff(() => new TestAmbient());
    t.setAmbientFlux(Quantity.of(10, 'lumen'));
    expect(t.getAmbientFlux().rawValue()).toBe(10);
  });

  it('setAmbientFlux accepts a numeric (lumen-canonical)', () => {
    const t = makeStuff(() => new TestAmbient());
    t.setAmbientFlux(15);
    expect(t.getAmbientFlux().rawValue()).toBe(15);
  });

  it('setAmbientColorTemperature accepts a tag string and resolves to Quantity<K>', () => {
    const t = makeStuff(() => new TestAmbient());
    t.setAmbientColorTemperature('warm');
    const c = t.getAmbientColorTemperature();
    expect(c).not.toBeNull();
    expect(c!.unit).toBe('K');
    expect(c!.rawValue()).toBe(2700);
  });

  it('setAmbientFlux rejects non-finite values', () => {
    const t = makeStuff(() => new TestAmbient());
    expect(() => t.setAmbientFlux(Number.NaN)).toThrow();
  });

  it('MixinApi.isAmbientLit narrows correctly', () => {
    const t = makeStuff(() => new TestAmbient());
    expect(MixinApi.isAmbientLit(t)).toBe(true);
    expect(MixinApi.hasMixin(TestAmbient, Mixins.AmbientLit)).toBe(true);
  });

  describe('persistence round-trip — scalar fields', () => {
    it('hydrates ambientIntensity + ambientColorTemperature as scalars (string color resolves via tag)', async () => {
      const t = makeStuff(() => new TestAmbient());
      await makeStuff(() => new TemplateApplier()).apply(t, {
        ambientIntensity: 40,
        ambientColorTemperature: 'warm',
      }, { mode: 'mint' });
      expect(t.getAmbientFlux().rawValue()).toBe(40);
      const c = t.getAmbientColorTemperature();
      expect(c).not.toBeNull();
      expect(c!.rawValue()).toBe(2700);
    });

    it('toDocument-shape bracket-read returns the stored scalars', async () => {
      const t = makeStuff(() => new TestAmbient());
      await makeStuff(() => new TemplateApplier()).apply(t, {
        ambientIntensity: 40,
        ambientColorTemperature: 'warm',
      }, { mode: 'mint' });
      const raw = ProxyApi.unwrap(t) as unknown as {
        ambientIntensity: number;
        ambientColorTemperature: number | null;
      };
      expect(raw.ambientIntensity).toBe(40);
      // Color storage is canonical Kelvin numeric.
      expect(raw.ambientColorTemperature).toBe(2700);
    });

    it('round-trips through the runtime API', () => {
      const t = makeStuff(() => new TestAmbient());
      t.setAmbientFlux(25);
      t.setAmbientColorTemperature('cool');
      expect(t.getAmbientFlux().rawValue()).toBe(25);
      expect(t.getAmbientColorTemperature()!.rawValue()).toBe(5000);
    });

    it('default scalars round-trip back to zero', () => {
      const t = makeStuff(() => new TestAmbient());
      expect(t.getAmbientFlux().rawValue()).toBe(0);
      expect(t.getAmbientColorTemperature()).toBeNull();
    });

    it('hydrating a malformed intensity throws TypeError via the setter', async () => {
      const t = makeStuff(() => new TestAmbient());
      await expect(
        makeStuff(() => new TemplateApplier()).apply(t, {
          ambientIntensity: 'lots' as unknown as number,
        }, { mode: 'mint' })
      ).rejects.toThrow(TypeError);
    });

    it('hydrating a negative intensity throws TypeError via the setter', async () => {
      const t = makeStuff(() => new TestAmbient());
      await expect(
        makeStuff(() => new TemplateApplier()).apply(t, {
          ambientIntensity: -1,
        }, { mode: 'mint' })
      ).rejects.toThrow(TypeError);
    });
  });

  describe('⭐ the sky owns daylight\'s color (place-rows D2)', () => {
    afterEach(() => vi.restoreAllMocks());
    const hydrate = async (data: Record<string, unknown>) => {
      const t = makeStuff(() => new TestAmbient());
      await makeStuff(() => new TemplateApplier()).apply(t, data, { mode: 'mint' });
      return t;
    };

    it('a declared sky-lit scope answers the setting, whatever it stored', async () => {
      const real = AppApi.setting.bind(AppApi);
      vi.spyOn(AppApi, 'setting').mockImplementation((k: string) =>
        k === 'light.sky.colorK' ? '6100' : real(k)
      );
      const t = await hydrate({ ambientSource: 'sky', ambientOpening: 'window', ambientColorTemperature: 2700 });
      expect(t.isSkyLit()).toBe(true);
      expect(t.getAmbientColorTemperature()!.rawValue()).toBe(6100);
    });

    it('falls back to 5800 when the setting is absent or unreadable', async () => {
      vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
      const t = await hydrate({ ambientSource: 'sky', ambientOpening: 'window' });
      expect(t.getAmbientColorTemperature()!.rawValue()).toBe(5800);
    });

    it('an inherent glow keeps its own stored color', async () => {
      const t = await hydrate({ ambientSource: 'glow', ambientColorTemperature: 5000 });
      expect(t.isSkyLit()).toBe(false);
      expect(t.getAmbientColorTemperature()!.rawValue()).toBe(5000);
    });

    it('an unsourced scope the sky does not reach keeps its stored color (or none)', async () => {
      const t = await hydrate({ ambientColorTemperature: 3000 });
      expect(t.isSkyLit()).toBe(false);
      expect(t.getAmbientColorTemperature()!.rawValue()).toBe(3000);
      expect((await hydrate({})).getAmbientColorTemperature()).toBeNull();
    });

    it('the stored scalar is still what persistence reads', async () => {
      const t = await hydrate({ ambientSource: 'sky', ambientOpening: 'window', ambientColorTemperature: 4000 });
      const raw = t as unknown as { ambientColorTemperature: number | null };
      expect(raw.ambientColorTemperature).toBe(4000);
    });
  });
});
