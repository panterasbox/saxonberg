/**
 * ⭐ A long act begun rattled takes longer (mind content review 16): a work
 * engagement longer than `mind.longActSec`, begun frayed or ragged, runs its
 * actor's stretch — set at the start, never refused, never cut, nothing lost.
 * A short act, an act at steady, and what is not work are never stretched.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SchedulerApi, type Engagement, type DurativeActivity } from '../../../api/scheduler';
import { WorldClockApi } from '../../../api/worldclock';
import { AppApi } from '../../../api/app';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { EngagedMixin, type EngagementSlot } from '../Engaged';
import { SensorMixin } from '../../message/Sensor';
import { Idea } from '../../stuff/Idea';
import { ManualBuildStep } from '../../craft/ManualBuildStep';
import { makeStuff } from '../../security/__tests__/test-setup';
import { EventApi } from '../../../api/event';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { Stuff } from '../../stuff/Stuff';

let stretch = 1;

class Worker extends SensorMixin(EngagedMixin(Idea)) {
  protected override handleEnvelope(): void {}
  public longActStretch(): number {
    return stretch;
  }
}

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

/** A durative engagement that is NOT work — no `exercise` declared. */
class Watching implements DurativeActivity {
  engagementId = '';
  type = 'test-watching';
  startedAt = 0;
  cancelable = true;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>(['attention']);
  readonly replaceableBy: readonly string[] = [];
  readonly interruptibleBy: ReadonlySet<never> = new Set<never>();
  readonly duration = 7_200_000;
  endedBy?: Engagement['endedBy'];
  constructor(public readonly actor: Engagement['actor']) {}
  onStart(): void {}
  onComplete(): void { this.endedBy = 'completed'; }
  onAbort(): void {}
}

const HOUR_MS = 3_600_000;

describe('SchedulerRegistry — a long act begun rattled', () => {
  let actor: Worker;
  let lines: string[];
  beforeEach(async () => {
    WorldClockApi._resetForTesting();
    WorldClockApi.setScale(1);
    SchedulerApi._clearAllForTesting();
    StuffApi.clearAll();
    await makeRegistry();
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    actor = makeStuff(() => new Worker());
    const real = MixinApi.isEquanimity.bind(MixinApi);
    vi.spyOn(MixinApi, 'isEquanimity').mockImplementation(((o: Stuff) => o === (actor as unknown as Stuff) || real(o)) as never);
    lines = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const chain = { topic: () => chain, toSelf: (m: unknown) => { lines.push(String(m)); return chain; }, send: () => undefined };
      return chain as never;
    });
  });
  afterEach(() => {
    SchedulerApi._clearAllForTesting();
    WorldClockApi._resetForTesting();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  const carve = (durationMs: number) => {
    let done = false;
    const step = new ManualBuildStep({ actor, slots: ['hands'], durationMs, onComplete: () => { done = true; } });
    return { step, done: () => done };
  };

  it('⭐ frayed, a two-hour work act takes three, says so at the start, and completes', () => {
    stretch = 1.5;
    const c = carve(2 * HOUR_MS);
    SchedulerApi.start(c.step);
    expect(lines).toContain("You can't settle to it; this will take longer.");
    WorldClockApi._advanceForTesting(3 * HOUR_MS - 1);
    expect(c.done()).toBe(false);
    WorldClockApi._advanceForTesting(1);
    expect(c.done()).toBe(true);
  });

  it('ragged, twice as long', () => {
    stretch = 2;
    const c = carve(HOUR_MS);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(2 * HOUR_MS - 1);
    expect(c.done()).toBe(false);
    WorldClockApi._advanceForTesting(1);
    expect(c.done()).toBe(true);
  });

  it('a short work act is never stretched, even ragged', () => {
    stretch = 2;
    const c = carve(4 * 60_000);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(4 * 60_000);
    expect(c.done()).toBe(true);
    expect(lines).toEqual([]);
  });

  it('at steady it takes its own time', () => {
    stretch = 1;
    const c = carve(2 * HOUR_MS);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(2 * HOUR_MS);
    expect(c.done()).toBe(true);
  });

  it('what is not work is never stretched', () => {
    stretch = 2;
    const w = new Watching(actor as never);
    SchedulerApi.start(w);
    WorldClockApi._advanceForTesting(2 * HOUR_MS);
    expect(w.endedBy).toBe('completed');
  });
});
