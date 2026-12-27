/**
 * The things that time: a span that runs down, one that counts up, an hour it
 * is set for — each on the thing that has only that to offer, and what a look
 * at it says.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Hourglass from '../../../platform/thing/Hourglass';
import StopwatchThing from '../../../platform/thing/Stopwatch';
import AlarmClock from '../../../platform/thing/AlarmClock';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { CountingActivity } from '../CountingActivity';
import { EventApi } from '../../../api/event';
import { WorldClockApi } from '../../../api/worldclock';
import { Quantity } from '../../quantity';
import type { Reserved } from '../../reserve/Reserved';
import { makeStuff } from '../../security/__tests__/test-setup';

/** The real instant, as the world's clock reads it. */
let nowMs = 0;
beforeEach(() => {
  nowMs = 1_000_000;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => nowMs);
  // A wait on the world's clock watches for its host going; nothing here does.
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
});
afterEach(() => vi.restoreAllMocks());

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
    expect(g.remindIn(60, 'tea')).toEqual({ kind: 'span', label: 'tea', spanS: 600, leftS: 600 });
    expect(g.getLong()).toBe('Sand. The sand is running.');
    nowMs = 1_599_999;
    expect(g.reminders('span')).toHaveLength(1);
    nowMs = 1_600_000;
    expect(g.reminders('span')).toEqual([]);
    expect(g.getLong()).toBe('Sand.');
  });

  it('turned again, it starts afresh; stopped, it is still', () => {
    const g = glass();
    g.remindIn(0, 'one');
    nowMs = 1_300_000;
    g.remindIn(0, 'two');
    expect(g.reminders('span').map((t) => [t.label, t.leftS])).toEqual([['two', 600]]);
    expect(g.cancelReminder('span', 'one')).toBeNull();
    expect(g.cancelReminder('span', 'two')?.label).toBe('two');
    expect(g.reminders('span')).toEqual([]);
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
    c.remindAt('06:00', '', false);
    c.remindAt('07:00', 'up', true);
    expect(c.reminders('hour').map((a) => [a.at.format(), a.label, a.daily])).toEqual([['07:00', 'up', true]]);
    expect(c.getLong()).toBe('Brass. The dial reads 14:07. It is set for 07:00.');
    expect(c.cancelReminder('hour', '08:00')).toBeNull();
    expect(c.cancelReminder('hour', 'up')?.at.format()).toBe('07:00');
    expect(c.reminders('hour')).toEqual([]);
    // Asked in words: it is set by the clock's own rule, or that is no hour and nothing is.
    expect(c.remindAt('6:30', ' tea ', true)).toMatchObject({ ok: true, reminder: { label: 'tea', daily: true } });
    expect(c.remindAt('25:00', '', false)).toEqual({ ok: false, reason: 'bad-time', facts: { value: '25:00' } });
    expect(c.reminders('hour').map((a) => a.at.format())).toEqual(['06:30']);
  });

  it('each thing answers the one question it can', () => {
    const [g, s, c] = [makeStuff(() => new Hourglass()), makeStuff(() => new StopwatchThing()), makeStuff(() => new AlarmClock())];
    expect([g, s, c].map((t) => [
      MixinApi.isReminding(t) && t.canKeep('span'),
      MixinApi.isStopwatch(t),
      MixinApi.isReminding(t) && t.canKeep('hour'),
      MixinApi.isTimekeeping(t),
    ])).toEqual([
      [true, false, false, false],
      [false, true, false, false],
      [false, false, true, true],
    ]);
  });
});

describe('an alarm clock goes off by its own hands', () => {
  /** Real ms to a game second of the world's clock. */
  const gameS = (s: number): number => WorldClockApi.toRealSeconds(s) * 1000;
  let rung: string[];
  const clock = (): AlarmClock => {
    const c = makeStuff(() => new AlarmClock());
    c.setShortDescription('alarm clock');
    c.beatSign = 1;
    c.setTime(6 * 60);
    vi.spyOn(c, 'emit').mockImplementation((o) => void rung.push(`${o.description} (${o.db})`));
    return c;
  };
  beforeEach(() => {
    rung = [];
  });

  it('once is once; every day is every day; and it says so to whoever hears', () => {
    const c = clock();
    c.remindAt('07:00', '', false);
    c.settleReminders();
    expect(rung, 'not yet').toEqual([]);
    nowMs += gameS(3_601);
    c.settleReminders();
    expect(rung).toEqual(['an alarm clock clangs (95)']);
    expect(c.reminders('hour')).toEqual([]);
    c.remindAt('08:00', '', true);
    nowMs += gameS(3_600);
    c.settleReminders();
    c.settleReminders();
    expect(rung).toHaveLength(2);
    expect(c.reminders('hour')).toHaveLength(1);
  });

  it('kept over days nobody came by, one set for every day goes off once, not once a day', () => {
    const c = clock();
    c.remindAt('07:00', '', true);
    const kept = JSON.parse(JSON.stringify(c.reminderEntries)) as typeof c.reminderEntries;
    const again = clock();
    again.reminderEntries = kept;
    nowMs += gameS(40 * 3_600);
    again.settleReminders();
    again.settleReminders();
    expect(rung).toHaveLength(1);
    expect(again.reminders('hour').map((a) => a.at.format())).toEqual(['07:00']);
  });

  it('one that runs fast comes to its hour early, and one that will run down first never does', () => {
    const c = clock();
    const true7 = 25 * 3_600;
    expect(c.gameSecondsUntil(6 * 3_600 + true7)).toBeCloseTo(true7, 0);
    c.beatError = 3_600;
    expect(c.gameSecondsUntil(6 * 3_600 + true7)!).toBeLessThan(true7 - 600);
    (c as unknown as Reserved).adjustReserve('mainspring', Quantity.of(-150_000, 's'));
    expect(c.gameSecondsUntil(6 * 3_600 + true7)).toBeNull();
    c.wind();
    expect(c.gameSecondsUntil(6 * 3_600 + true7)).not.toBeNull();
  });

  it('its hands moved past the hour, the bell waits for the next time they come round', () => {
    const c = clock();
    c.remindAt('07:00', '', false);
    c.setTime(8 * 60);
    nowMs += gameS(3_600);
    c.settleReminders();
    expect(rung).toEqual([]);
    c.setTime(6 * 60 + 59);
    nowMs += gameS(61);
    c.settleReminders();
    expect(rung).toHaveLength(1);
  });
});

describe('a span counted off in your head', () => {
  it('is told as one minute, one hour, or so many', () => {
    const told: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (l: unknown) => (told.push(String(l).replace(/<[^>]+>/g, '')), b);
      b.send = () => {};
      return b;
    }) as never);
    for (const s of [30, 60, 600, 3600, 5400, 7500]) new CountingActivity({} as never, s, 0).onComplete();
    expect(told).toEqual([
      'About thirty seconds have gone by, you reckon.',
      'About a minute has gone by, you reckon.',
      'About ten minutes have gone by, you reckon.',
      'About an hour has gone by, you reckon.',
      'About an hour and a half have gone by, you reckon.',
      'About two hours and five minutes have gone by, you reckon.',
    ]);
  });
});
