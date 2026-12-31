/**
 * ⭐ The wheel (dairy D9, D10): it ripens by its own temperature, it is cut
 * into wedges as every whole food is (`PortionedMixin`), a wedge is the wheel
 * smaller, and the taste names the milk it was made from.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Wheel from '../thing/Wheel';
import PortionedFood from '@saxonberg/server/mud/platform/thing/PortionedFood';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { Idea } from '@saxonberg/server/mud/lib/stuff/Idea';
import { ContainerMixin } from '@saxonberg/server/mud/lib/spatial/Container';
import { ToolMixin } from '@saxonberg/server/mud/lib/craft/Tool';
import { ContainableMixin } from '@saxonberg/server/mud/lib/spatial/Containable';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { Grade } from '@saxonberg/server/mud/lib/craft/Grade';
import { Quantity } from '@saxonberg/server/mud/lib/quantity';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import type Material from '@saxonberg/server/mud/lib/material/Material';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Tooled } from '@saxonberg/server/mud/lib/craft/Tool';
import { MAT } from './rows';
import { standUp, tearDown, at, DAY } from './world';

class TestRoom extends ContainerMixin(Idea) {
  static _mixinName = 'DairyWheelTestRoom';
}
class Shelf extends ContainerMixin(ContainableMixin(Idea)) {}
class TestTool extends ToolMixin(Good) {}

const mat = (p: string): Material => StuffApi.findByTemplatePath<Material>(p)!;

function knife(): Stuff & Tooled {
  const t = makeStuff(() => new TestTool());
  t.setCapabilities(['cutting']);
  return t as unknown as Stuff & Tooled;
}

function wheel(materialPath: string): { wheel: Wheel; room: TestRoom } {
  const room = makeStuff(() => new TestRoom());
  const w = makeStuff(() => new Wheel());
  w.setGrade(Grade.of('fine')); // the band the hoop stamped, while idle
  w.setMaterial(mat(materialPath));
  w.setMass(Quantity.of(4, 'kg'));
  void w.setMadeFrom(MAT.eweMilk);
  w.setShortDescription('wheel of cheese');
  w.setKeywords(['wheel', 'cheese']);
  w.setStampedTemperatureK(284);
  w.setLastAmbientK(284);
  ContainmentApi.move(w, room);
  return { wheel: w, room };
}

describe('the wheel', () => {
  beforeEach(async () => {
    await standUp();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async () =>
      makeStuff(() => new PortionedFood())) as unknown as typeof StuffApi.clone);
  });
  afterEach(tearDown);

  it('⭐ a wheel ripens — and is held — from the moment it is a cheese, read or not (dairy, found by the drive)', () => {
    at(0);
    const { wheel: w } = wheel(MAT.hardCheese);
    // Nothing reads it until three weeks on — and the phase as STORED is
    // what the spoilage hold asks, so it must already be ripening.
    expect((w as unknown as { ripeningPhase: string }).ripeningPhase).toBe('active');
    expect(w.holdsSpoilage()).toBe(true);
    at(21 * DAY);
    expect(w.getMicrobialLoad()).toBeLessThan(0.25);
    expect(w.ripenessLine()).toMatch(/coming on/);
  });

  it('a hard wheel ripens over a season, young first', () => {
    at(0);
    const { wheel: w } = wheel(MAT.hardCheese);
    expect(w.getRipeningPhase()).toBe('active');
    expect(w.getRipeningProfile()?.getKey()).toBe('hard-cheese');
    at(5 * DAY);
    expect(w.ripenessLine()).toMatch(/young/);
    at(40 * DAY);
    const mid = w.getRipeness();
    expect(mid).toBeGreaterThan(0.3);
    expect(w.ripenessLine()).toMatch(/coming on/);
    at(70 * DAY);
    expect(w.getRipeningPhase()).toBe('finished');
    expect(w.holdsSpoilage()).toBe(false);
  });

  it('⭐ it is cut into eight wedges where it stands, with a knife or without', async () => {
    at(0);
    const { wheel: w, room } = wheel(MAT.hardCheese);
    const plan = await w.cutPlan({ actor: room, tools: [knife()], part: null, length: null, into: null, options: {} });
    if (!plan.ok) throw new Error(plan.reason);
    expect(await plan.onComplete()).toMatchObject({ ok: true, facts: { what: 'wheel', count: 8, noun: 'wedge', ragged: false } });
    expect(room.getContents()).toEqual([w]);
    expect(w.getMass().rawValue()).toBeCloseTo(4, 6);
    const { wheel: bare } = wheel(MAT.hardCheese);
    const torn = await bare.cutPlan({ actor: room, tools: [], part: null, length: null, into: null, options: {} });
    if (!torn.ok) throw new Error(torn.reason);
    expect(await torn.onComplete()).toMatchObject({ facts: { ragged: true } });
    expect(bare.getGradeBand()).toBe('fair');
  });

  it('⭐ a wedge taken away is the wheel, smaller, and it does not ripen', async () => {
    at(0);
    const { wheel: w, room } = wheel(MAT.hardCheese);
    const shelf = makeStuff(() => new Shelf());
    ContainmentApi.move(shelf, room);
    w.setDivision('neat');
    at(40 * DAY);
    w.getRipeness();
    const out = await w.takeAway(shelf);
    if (!out.ok) throw new Error(out.reason);
    const wedge = out.portion as unknown as PortionedFood;
    expect(wedge.getPresentation()).toBe('a wedge of cheese');
    expect(wedge.getMaterial()?.getTemplatePath()).toBe(MAT.hardCheese);
    expect(wedge.getMass().rawValue()).toBeCloseTo(0.5, 6);
    expect(wedge.getGradeBand()).toBe(w.getGradeBand());
    expect(wedge.getMadeFrom()).toBe(MAT.eweMilk);
    expect(wedge.getMicrobialLoad()).toBeCloseTo(w.getMicrobialLoad(), 6);
    expect(MixinApi.isRipening(wedge)).toBe(false);
    // The rest ripens on.
    expect(w.getPortionsLeft()).toBe(7);
    expect(w.getMass().rawValue()).toBeCloseTo(3.5, 6);
    expect(w.ripenessLine()).toMatch(/coming on/);
  });

  it('the taste names the milk; a look does not', () => {
    at(0);
    const { wheel: w } = wheel(MAT.hardCheese);
    const aug = (Wheel as unknown as {
      markupAugmenters: Array<(t: string, h: Stuff, v: Stuff, o?: { filter?: string[] }) => string>;
    }).markupAugmenters[0]!;
    expect(aug('', w, w, { filter: ['taste'] })).toMatch(/made from ewe's milk/);
    expect(aug('', w, w)).toBe('');
    expect(aug('', w, w, { filter: ['smell'] })).toBe('');
  });
});
