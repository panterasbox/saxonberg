/**
 * ⭐ A long act runs its mind's span (mind D11): a work engagement begun
 * frayed or ragged ends at the span with `lost-the-thread` — never refused,
 * never cut when short, never cut at steady, and never cut when it is not
 * work at all (a fight, a conversation). The span is set at the start.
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
import EventRegistry from '../../../platform/idea/EventRegistry';
import { Stuff } from '../../stuff/Stuff';

let span: number | null = null;

class Worker extends SensorMixin(EngagedMixin(Idea)) {
  protected override handleEnvelope(): void {}
  public longActSpanS(): number | null {
    return span;
  }
}

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/EventRegistry');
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

describe('SchedulerRegistry — losing the thread', () => {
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

  it('⭐ frayed, a two-hour work act stops at the hour, with the line, and nothing completes', () => {
    span = 3600;
    const c = carve(2 * HOUR_MS);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(HOUR_MS - 1);
    expect((c.step as unknown as Engagement).endedBy).toBeUndefined();
    WorldClockApi._advanceForTesting(1);
    expect((c.step as unknown as Engagement).endedBy).toBe('lost-the-thread');
    expect(c.done()).toBe(false);
    expect(lines).toContain('You lose the thread and stop.');
  });

  it('starting it again starts it again — the whole act', () => {
    span = 3600;
    const first = carve(2 * HOUR_MS);
    SchedulerApi.start(first.step);
    WorldClockApi._advanceForTesting(HOUR_MS);
    span = null;
    const again = carve(2 * HOUR_MS);
    SchedulerApi.start(again.step);
    WorldClockApi._advanceForTesting(2 * HOUR_MS);
    expect(again.done()).toBe(true);
  });

  it('a short work act is never cut, even ragged', () => {
    span = 900;
    const c = carve(4 * 60_000);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(4 * 60_000);
    expect(c.done()).toBe(true);
  });

  it('an act shorter than the span runs to its end', () => {
    span = 3600;
    const c = carve(HOUR_MS / 2);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(HOUR_MS / 2);
    expect(c.done()).toBe(true);
  });

  it('at steady there is no limit', () => {
    span = null;
    const c = carve(2 * HOUR_MS);
    SchedulerApi.start(c.step);
    WorldClockApi._advanceForTesting(2 * HOUR_MS);
    expect(c.done()).toBe(true);
  });

  it('what is not work is never cut', () => {
    span = 900;
    const w = new Watching(actor as never);
    SchedulerApi.start(w);
    WorldClockApi._advanceForTesting(2 * HOUR_MS);
    expect(w.endedBy).toBe('completed');
  });
});
