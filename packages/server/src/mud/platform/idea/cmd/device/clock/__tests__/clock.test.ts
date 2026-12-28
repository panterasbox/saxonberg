/**
 * `timer`, `stopwatch`, `alarm`: which timekeeper answers, and what is said —
 * by the rows, in the words they ship.
 */

import '../../../../../../../test-bootstrap';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { Liquid } from 'liquidjs';
import TimerController from '../TimerController';
import TimerCancelController from '../TimerCancelController';
import AlarmController from '../AlarmController';
import AlarmCancelController from '../AlarmCancelController';
import StopwatchController from '../stopwatch/StopwatchController';
import StopwatchStartController from '../stopwatch/StopwatchStartController';
import StopwatchStopController from '../stopwatch/StopwatchStopController';
import StopwatchLapController from '../stopwatch/StopwatchLapController';
import Hourglass from '../../../../../thing/Hourglass';
import StopwatchThing from '../../../../../thing/Stopwatch';
import AlarmClock from '../../../../../thing/AlarmClock';
import { Character } from '../../../../../../lib/character/Character';
import { SchedulerApi } from '../../../../../../api/scheduler';
import { EventApi } from '../../../../../../api/event';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { ContainmentApi } from '../../../../../../api/containment';
import { MixinApi } from '../../../../../../api/mixin';
import { StuffApi } from '../../../../../../api/stuff';
import Location from '../../../../../../lib/place/Location';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { CommandContext } from '../../../../../../api/command';
import type { ReasonLine } from '../../../../../../lib/command/CommandController';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';

const ROWS = fileURLToPath(new URL('../../../../../../../../../content/platform/content/reasons/clock/', import.meta.url));
const words = Object.fromEntries(
  readdirSync(ROWS).map((f) => [f.replace('.yaml', ''), (parse(readFileSync(ROWS + f, 'utf8')) as { says: string }).says]),
);
const liquid = new Liquid();

class Somebody extends Character {}

let said: string[];
let reach: Stuff[];
let nowMs = 0;
let ctx: CommandContext;

/** Everything there is to keep time with lies where they stand. */
const lay = (things: Stuff[]): void => {
  const me = ctx.commandGiver as unknown as Somebody;
  for (const it of things) if (MixinApi.isContainable(it)) ContainmentApi.move(it, me.getContainer()!);
};

/** Run one controller with what is in reach, and what it said. */
async function run<M>(Controller: new () => { execute(m: M, c: CommandContext): Promise<void> }, model: M): Promise<string[]> {
  said = [];
  lay(reach);
  const c = makeStuff(() => new Controller() as never) as unknown as InstanceType<typeof Controller>;
  vi.spyOn(c as never, 'reachableMarks').mockImplementation((() => reach) as never);
  vi.spyOn(c as never, 'sayRows').mockImplementation((async (_c: unknown, lines: ReasonLine[]) => {
    for (const l of lines) said.push(liquid.parseAndRenderSync(words[l.reason]!, l.facts));
  }) as never);
  await TestHarnessApi.actAs(ctx.commandGiver as never, () => c.execute(model, ctx));
  return said;
}

beforeEach(() => {
  nowMs = 1_000_000;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => nowMs);
  reach = [];
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  ctx = {
    commandGiver: makeStuff(() => new Somebody()),
    note: () => {},
    refuse: (r: { reason: string; facts?: object }) => said.push(liquid.parseAndRenderSync(words[r.reason] ?? r.reason, r.facts ?? {})),
  } as unknown as CommandContext;
});
beforeEach(() => {
  ContainmentApi.move(ctx.commandGiver as unknown as Somebody, makeStuff(() => new Location()));
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const glass = (): Hourglass => {
  const g = makeStuff(() => new Hourglass());
  g.setIntervalS(240);
  return g;
};

describe('`timer`', () => {
  it('sets, lists, cancels, and says there are none', async () => {
    reach = [glass()];
    expect(await run(TimerController, { span: 240, label: 'tea' } as never)).toEqual(['Timer set: tea, 4 minutes.']);
    nowMs += 120_000;
    expect(await run(TimerController, {} as never)).toEqual(['tea: 2 minutes left.']);
    expect(await run(TimerCancelController, { label: 'tea' } as never)).toEqual(['Timer cancelled: tea.']);
    expect(await run(TimerController, {} as never)).toEqual(['No timers running.']);
    expect(await run(TimerController, { span: 240 } as never)).toEqual(['Timer set: 4 minutes.']);
    expect(await run(TimerCancelController, {} as never)).toEqual(['Timer cancelled: 4 minutes.']);
  });

  it('a glass answers for its own span; asked for another, bare, you count; named, it runs what it has', async () => {
    const g = glass();
    reach = [g];
    vi.spyOn(ctx.commandGiver as unknown as Somebody, 'competenceBandFor').mockResolvedValue('untrained');
    const started = vi.spyOn(SchedulerApi, 'start').mockReturnValue({ ok: true, status: 'completed-sync', engagement: null as never });
    expect(await run(TimerController, { span: 600 } as never)).toEqual(['You start counting.']);
    expect(started).toHaveBeenCalledTimes(1);
    expect(await run(TimerController, { span: 600, timekeeper: { stuff: g, raw: 'glass' } } as never)).toEqual(['Timer set: 4 minutes.']);
    started.mockReturnValue({ ok: false, reason: 'engagement-conflict', conflicts: [] });
    expect(await run(TimerController, { span: 600 } as never)).toEqual(["You can't manage that just now."]);
  });
});

describe('`stopwatch`', () => {
  it('starts, laps, reads, stops; with none there is nothing to keep time with', async () => {
    expect(await run(StopwatchStartController, {} as never)).toEqual(['You have nothing to keep time with.']);
    reach = [makeStuff(() => new StopwatchThing())];
    expect(await run(StopwatchController, {} as never)).toEqual(['The stopwatch is stopped at zero.']);
    expect(await run(StopwatchStartController, {} as never)).toEqual(['The stopwatch is running.']);
    nowMs += 72_000;
    expect(await run(StopwatchLapController, {} as never)).toEqual(['Lap: 1 minute 12 seconds.']);
    expect(await run(StopwatchStartController, {} as never), 'running, it runs on').toEqual(['The stopwatch is running.']);
    expect(await run(StopwatchController, {} as never)).toEqual(['Running: 1 minute 12 seconds.']);
    nowMs += 148_000;
    expect(await run(StopwatchStopController, {} as never)).toEqual(['Stopped at 3 minutes 40 seconds.']);
    expect(await run(StopwatchLapController, {} as never)).toEqual(['Stopped at 3 minutes 40 seconds.']);
  });
});

describe('`alarm`', () => {
  it('sets, lists, cancels, and refuses an hour it is not set for', async () => {
    expect(await run(AlarmController, { time: '07:00' } as never)).toEqual(['You have nothing to keep time with.']);
    reach = [makeStuff(() => new AlarmClock())];
    expect(await run(AlarmController, {} as never)).toEqual(['No alarms set.']);
    expect(await run(AlarmController, { time: '7:00', every: 'day' } as never)).toEqual(['Alarm set for 07:00, every day.']);
    expect(await run(AlarmController, {} as never)).toEqual(['Alarm set for 07:00, every day.']);
    expect(await run(AlarmCancelController, { which: '08:00' } as never)).toEqual(['You have no alarm at 08:00.']);
    expect(await run(AlarmCancelController, { which: '07:00' } as never)).toEqual(['Alarm cancelled: 07:00.']);
    expect(await run(AlarmController, { time: '25:00' } as never)).toEqual(['bad-time']);
  });

  it('of two clocks, the truer is asked first', async () => {
    const [bad, good] = [makeStuff(() => new AlarmClock()), makeStuff(() => new AlarmClock())];
    bad.beatError = 600;
    reach = [bad, good];
    await run(AlarmController, { time: '07:00' } as never);
    expect([bad.reminders('hour').length, good.reminders('hour').length]).toEqual([0, 1]);
  });
});

describe('counting in your head', () => {
  it('is out by up to a fifth, less the more you notice, and always by the same for the same start', async () => {
    const spans: number[] = [];
    vi.spyOn(SchedulerApi, 'start').mockImplementation((e) => {
      spans.push(WorldClockApi.toRealSeconds((e as unknown as { duration: number }).duration / 1000));
      return { ok: true, status: 'completed-sync', engagement: e };
    });
    const me = ctx.commandGiver as unknown as Somebody;
    vi.spyOn(me, 'bornKey').mockReturnValue('somebody');
    const out = async (band: string): Promise<number> => {
      vi.spyOn(me, 'competenceBandFor').mockResolvedValue(band as never);
      await me.countOff(600);
      return spans.at(-1)! - 600;
    };
    const first = await out('untrained');
    expect(first).not.toBe(0);
    expect(Math.abs(first)).toBeLessThanOrEqual(120);
    expect(await out('untrained')).toBe(first);
    expect((await out('expert')) / first).toBeCloseTo(0.15, 5);
    nowMs += 60_000;
    expect(await out('untrained'), 'another start is out by another').not.toBe(first);
  });
});
