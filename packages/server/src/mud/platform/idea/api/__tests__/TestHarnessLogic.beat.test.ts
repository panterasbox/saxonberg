/**
 * `TestHarnessApi.fireBehavior` (culture-language W9a) — `testharness beat
 * <npc> <behavior>`, the staged twin of waiting for a cadence beat (drive
 * step 6: a pool of five idles cannot be waited on).
 *
 * ⭐ What is pinned: the word names ONE entry — by its brain's last segment,
 * its brain's path or its `as` — and the beat runs through the host's own
 * `fireBeat` (the timer's path, gates and all), never a brain called
 * directly. An ambiguous word, an unknown one, a wiring that is not running
 * and a body with no behaviors are each refused in their own words.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Idea } from '../../../../lib/stuff/Idea';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { EngagedMixin } from '../../../../lib/activity/Engaged';
import { BehavedMixin } from '../../../../lib/behavior/Behaved';
import { StuffApi } from '../../../../api/stuff';
import { TestHarnessApi } from '../../../../api/test-harness';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';

class TestNPC extends BehavedMixin(EngagedMixin(SensorMixin(ContainableMixin(Idea)))) {}
class Inert extends ContainableMixin(Idea) {}

const IDLES = '/lib/behavior/idles';
const CELLARS = '/trade/brewing/behavior/cellars';

function npcWith(behaviors: { brain: string; trigger: string; as?: string }[]) {
  const npc = makeStuff(() => new TestNPC());
  (npc as unknown as { behaviors: unknown[] }).behaviors = behaviors;
  vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) =>
    (id === npc.stuffId ? npc : undefined) as never,
  );
  const fire = vi.spyOn(npc, 'fireBeat').mockResolvedValue(true);
  return { npc, fire };
}

describe('testharness beat — one beat of a named behavior', () => {
  afterEach(() => vi.restoreAllMocks());

  it('⭐ a brain’s last segment names its entry; the beat runs through fireBeat', async () => {
    const { npc, fire } = npcWith([
      { brain: '/lib/behavior/greets', trigger: 'arrival' },
      { brain: IDLES, trigger: 'cadence:60s' },
    ]);
    const r = await TestHarnessApi.fireBehavior(`#${npc.stuffId}`, 'idles');
    expect(fire).toHaveBeenCalledWith(IDLES);
    expect(r.behavior).toBe(IDLES);
  });

  it('the full path and an entry’s `as` name it too', async () => {
    const { npc, fire } = npcWith([
      { brain: CELLARS, trigger: 'candidate', as: 'brewhouse' },
      { brain: CELLARS, trigger: 'candidate', as: 'cold-store' },
      { brain: IDLES, trigger: 'cadence:60s' },
    ]);
    await TestHarnessApi.fireBehavior(`#${npc.stuffId}`, IDLES);
    expect(fire).toHaveBeenLastCalledWith(IDLES);
    await TestHarnessApi.fireBehavior(`#${npc.stuffId}`, 'cold-store');
    expect(fire).toHaveBeenLastCalledWith('cold-store');
  });

  it('⛔ a word two entries share is refused, naming both', async () => {
    const { npc, fire } = npcWith([
      { brain: CELLARS, trigger: 'candidate', as: 'brewhouse' },
      { brain: CELLARS, trigger: 'candidate', as: 'cold-store' },
    ]);
    await expect(TestHarnessApi.fireBehavior(`#${npc.stuffId}`, 'cellars')).rejects.toThrow(
      /'cellars' names brewhouse and cold-store — name one/,
    );
    expect(fire).not.toHaveBeenCalled();
  });

  it('⛔ an unknown word is refused, listing what the NPC has', async () => {
    const { npc, fire } = npcWith([
      { brain: IDLES, trigger: 'cadence:60s' },
      { brain: CELLARS, trigger: 'candidate', as: 'brewhouse' },
    ]);
    await expect(TestHarnessApi.fireBehavior(`#${npc.stuffId}`, 'observes')).rejects.toThrow(
      /has no behavior 'observes' — idles, brewhouse \(cellars\)/,
    );
    expect(fire).not.toHaveBeenCalled();
  });

  it('⛔ an entry whose wiring is not running is refused', async () => {
    const { npc, fire } = npcWith([{ brain: IDLES, trigger: 'cadence:60s' }]);
    fire.mockResolvedValue(false);
    await expect(TestHarnessApi.fireBehavior(`#${npc.stuffId}`, 'idles')).rejects.toThrow(
      /\/lib\/behavior\/idles is not running/,
    );
  });

  it('⛔ a body with no behaviors is refused', async () => {
    const inert = makeStuff(() => new Inert());
    vi.spyOn(StuffApi, 'findById').mockImplementation((id: string) =>
      (id === inert.stuffId ? inert : undefined) as never,
    );
    await expect(TestHarnessApi.fireBehavior(`#${inert.stuffId}`, 'idles')).rejects.toThrow(
      /has no behaviors/,
    );
  });
});
