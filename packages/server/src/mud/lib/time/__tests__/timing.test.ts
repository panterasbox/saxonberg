/**
 * The things that time: a span that runs down, one that counts up, an hour it
 * is set for — each on the thing that has only that to offer, and what a look
 * at it says.
 */

import '../../../../test-bootstrap';
import { beforeEach, describe, expect, it } from 'vitest';
import Hourglass from '../../../platform/thing/Hourglass';
import StopwatchThing from '../../../platform/thing/Stopwatch';
import AlarmClock from '../../../platform/thing/AlarmClock';
import { Time } from '../Time';
import { MixinApi } from '../../../api/mixin';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff } from '../../security/__tests__/test-setup';

/** The real instant, as the world's clock reads it. */
let nowMs = 0;
beforeEach(() => {
  nowMs = 1_000_000;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => nowMs);
});

describe('an hourglass', () => {
  const glass = (): Hourglass => {
    const g = makeStuff(() => new Hourglass());
    g.setLongDescription('Sand.');
    g.setIntervalS(600);
    return g;
  };

  it('runs its own span whatever it is asked, and says so while it runs', () => {
    const g = glass();
    expect(g.getLong()).toBe('Sand.');
    expect(g.startTimer(60, 'tea')).toEqual({ label: 'tea', spanS: 600, dueMs: 1_600_000 });
    expect(g.getLong()).toBe('Sand. The sand is running.');
    nowMs = 1_599_999;
    expect(g.timers()).toHaveLength(1);
    nowMs = 1_600_000;
    expect(g.timers()).toEqual([]);
    expect(g.getLong()).toBe('Sand.');
  });

  it('turned again, it starts afresh; stopped, it is still', () => {
    const g = glass();
    g.startTimer(0, 'one');
    nowMs = 1_300_000;
    g.startTimer(0, 'two');
    expect(g.timers().map((t) => [t.label, t.dueMs])).toEqual([['two', 1_900_000]]);
    expect(g.cancelTimer('one')).toBeNull();
    expect(g.cancelTimer('two')?.label).toBe('two');
    expect(g.timers()).toEqual([]);
  });

  it('refuses to take no time at all', () => {
    expect(() => glass().setIntervalS(0)).toThrow(RangeError);
  });
});

describe('a stopwatch', () => {
  it('counts from its start, marks laps, holds where it was stopped, and starts again from nothing', () => {
    const s = makeStuff(() => new StopwatchThing());
    expect([s.isStopwatchRunning(), s.stopwatchSeconds(), s.lapStopwatch(), s.stopStopwatch()]).toEqual([false, 0, null, null]);
    s.startStopwatch();
    nowMs = 1_072_000;
    expect(s.lapStopwatch()).toBe(72);
    nowMs = 1_220_000;
    expect(s.stopStopwatch()).toBe(220);
    nowMs = 9_000_000;
    expect([s.stopwatchSeconds(), s.laps()]).toEqual([220, [72]]);
    s.startStopwatch();
    expect([s.stopwatchSeconds(), s.laps()]).toEqual([0, []]);
  });
});

describe('an alarm clock', () => {
  it('has one hour, moved by setting it again, and says what it is set for', () => {
    const c = makeStuff(() => new AlarmClock());
    c.setLongDescription('Brass.');
    c.setTime(847);
    expect(c.getLong()).toBe('Brass. The dial reads 14:07.');
    c.setAlarm(Time.parse('06:00'), '', false);
    c.setAlarm(Time.parse('07:00'), 'up', true);
    expect(c.alarms().map((a) => [a.at.format(), a.label, a.daily])).toEqual([['07:00', 'up', true]]);
    expect(c.getLong()).toBe('Brass. The dial reads 14:07. It is set for 07:00.');
    expect(c.cancelAlarm('08:00')).toBeNull();
    expect(c.cancelAlarm('up')?.at.format()).toBe('07:00');
    expect(c.alarms()).toEqual([]);
  });

  it('each thing answers the one question it can', () => {
    const [g, s, c] = [makeStuff(() => new Hourglass()), makeStuff(() => new StopwatchThing()), makeStuff(() => new AlarmClock())];
    expect([g, s, c].map((t) => [MixinApi.isTimer(t), MixinApi.isStopwatch(t), MixinApi.isAlarm(t), MixinApi.isTimekeeping(t)])).toEqual([
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, true],
    ]);
  });
});
