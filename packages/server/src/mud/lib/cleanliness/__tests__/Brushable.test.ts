/**
 * BrushableMixin — `brush` as ONE protocol each host answers for itself
 * (decomposition D9, review). Soilable gives up its loose dirt, Durable its
 * rust and mold, each passing on to `super`; a thing that is both is
 * brushed of both by composition, in EITHER composition order — the
 * protocol is composed twice there, and its default hands on to the layer
 * beneath rather than cutting the chain.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Good from '../../../platform/thing/Good';
import Metal from '../../../platform/idea/material/Metal';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { SoilableMixin } from '../Soilable';
import { DurableMixin } from '../../material/Durable';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import type { Stuff } from '../../stuff/Stuff';

const IRON = '/stuff/idea/material/_test/bz-iron';

/** Soilable inside, Durable outside — and the other way round. */
class DurableOverSoilable extends DurableMixin(SoilableMixin(Good)) {}
class SoilableOverDurable extends SoilableMixin(DurableMixin(Good)) {}
/** Each host alone. */
class OnlySoilable extends SoilableMixin(Good) {}
class OnlyDurable extends DurableMixin(Good) {}

const WIRE = { brushing: false, scouring: true };
const SOFT = { brushing: true, scouring: false };

type Both = Stuff & {
  brushRefusal(o: typeof WIRE): { reason: string } | null;
  brushDown(o: typeof WIRE, e: number): { dirt: Record<string, number>; cleared: unknown[]; wantsWireBrush: boolean };
  brushOff(e: number): Record<string, number>;
  setMaterial(m: unknown): void;
  getDecayMarks(): unknown[];
};

async function rusty<T extends Stuff>(make: () => T, path: string, band = 'bloom'): Promise<T & Both> {
  const t = makeStuffAtPath(make, path) as T & Both;
  t.setMaterial(StuffApi.findByTemplatePath(IRON));
  await makeStuff(() => new TemplateApplier()).apply(t, { decay: { whole: { corrosion: band } } }, { mode: 'mint' });
  return t;
}

beforeEach(() => {
  StuffApi.clearAll();
  vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue();
  makeStuffAtPath(() => {
    const m = new Metal();
    m.setName('iron');
    m.setDegradation({ corrosion: { perYear: 0.04, product: 'rust' } });
    return m;
  }, IRON);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('BrushableMixin — each host answers, by composition', () => {
  for (const [name, make] of [
    ['Durable over Soilable', () => new DurableOverSoilable()],
    ['Soilable over Durable', () => new SoilableOverDurable()],
  ] as const) {
    it(`⭐ ${name}: one brushing takes the dust AND the rust`, async () => {
      const t = await rusty(make as () => Stuff, `/x/thing/bz-${name.replace(/ /g, '-')}`);
      expect(MixinApi.isBrushable(t)).toBe(true);
      const dusted = vi.spyOn(t, 'brushOff').mockReturnValue({ dust: 0.4 });
      const out = t.brushDown(WIRE, 3);
      expect(dusted).toHaveBeenCalledTimes(1);
      expect(out.dirt).toEqual({ dust: 0.4 });
      expect(out.cleared).toEqual([expect.objectContaining({ mechanism: 'corrosion', band: 'bloom' })]);
      expect(t.getDecayMarks()).toEqual([]);
    });

    it(`${name}: a soft brush takes the dust, says the rust wants a wire brush, and is not refused`, async () => {
      const t = await rusty(make as () => Stuff, `/x/thing/bz-soft-${name.replace(/ /g, '-')}`);
      vi.spyOn(t, 'brushOff').mockReturnValue({ dust: 0.4 });
      // A soilable thing may always be brushed: what dirt it gives up is
      // only known by brushing it.
      expect(t.brushRefusal(SOFT)).toBeNull();
      const out = t.brushDown(SOFT, 2);
      expect(out.dirt).toEqual({ dust: 0.4 });
      expect(out.cleared).toEqual([]);
      expect(out.wantsWireBrush).toBe(true);
    });
  }

  it('Durable alone: rust and no wire brush refuses ahead of the work, naming it', async () => {
    const t = await rusty(() => new OnlyDurable(), '/x/thing/bz-durable', 'flaking');
    expect(t.brushRefusal(SOFT)).toMatchObject({ reason: 'needs-wire-brush' });
    expect(t.brushRefusal(WIRE)).toBeNull();
  });

  it('Durable alone with nothing on it: nothing to brush', async () => {
    const t = makeStuffAtPath(() => new OnlyDurable(), '/x/thing/bz-clean') as OnlyDurable & Both;
    t.setMaterial(StuffApi.findByTemplatePath(IRON));
    expect(t.brushRefusal(WIRE)).toMatchObject({ reason: 'nothing-to-brush' });
  });

  it('Soilable alone: never refused ahead; the dirt is its whole answer', () => {
    const t = makeStuff(() => new OnlySoilable()) as OnlySoilable & Both;
    vi.spyOn(t, 'brushOff').mockReturnValue({ ash: 0.2 });
    expect(t.brushRefusal(SOFT)).toBeNull();
    expect(t.brushDown(SOFT, 2)).toEqual({ dirt: { ash: 0.2 }, cleared: [], scoured: [], wantsWireBrush: false });
  });
});
