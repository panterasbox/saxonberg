/**
 * The Clock on a line: what it owes is told by the line, once, however it came
 * to be late; what cannot be told is owed still; uninstalled, it lets go.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ClockApp from '../ClockApp';
import { Time } from '../../../lib/time/Time';
import { HasLineMixin } from '../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../lib/credential/CredentialWallet';
import { AetherMixin } from '../../../lib/message/Aether';
import { CommandGiverMixin } from '../../../lib/command/CommandGiver';
import { Body } from '../../../lib/slot/__tests__/carrying-fixture';
import { EventApi } from '../../../api/event';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';
import type { LineNotice } from '../../../lib/augmentation/LineCarrier';

class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(CommandGiverMixin(Body))))) {
  there = true;
  told: string[] = [];
  onTold: () => void = () => {};
  override alert(notice: LineNotice): boolean {
    if (!this.there) return false;
    this.told.push(`${notice.kind}: ${notice.about}`);
    this.onTold();
    return true;
  }
}

let nowMs = 0;
let me: Person;
let clock: ClockApp;

function onLine(): ClockApp {
  const app = makeStuff(() => new ClockApp());
  app.setHost(me);
  return app;
}

beforeEach(() => {
  vi.useFakeTimers();
  nowMs = 1_000_000;
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => nowMs);
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  me = makeStuff(() => new Person());
  clock = onLine();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Real time goes by, on both clocks there are. */
function wait(s: number): void {
  nowMs += s * 1000;
  vi.advanceTimersByTime(s * 1000);
}

describe('a timer on the Clock', () => {
  it('is told when it runs out, by its label or by its length, and then it is gone', () => {
    clock.remindIn(240, 'tea');
    clock.remindIn(60, '');
    wait(59);
    expect(me.told).toEqual([]);
    wait(1);
    expect(me.told).toEqual(['timer: 1 minute']);
    wait(180);
    expect(me.told).toEqual(['timer: 1 minute', 'timer: tea']);
    expect(clock.reminders('span')).toEqual([]);
    expect(clock.reminderEntries).toEqual([]);
  });

  it('kept over a restart it still runs; one that ran out meanwhile is told once, when there is somebody to tell', () => {
    clock.remindIn(240, 'tea');
    clock.remindIn(3_600, 'bread');
    const kept = JSON.parse(JSON.stringify(clock.reminderEntries)) as typeof clock.reminderEntries;
    StuffApi.destruct(clock);
    nowMs += 1_000_000;
    me.there = false;
    const again = onLine();
    again.reminderEntries = kept;
    again.onRestored();
    expect(me.told, 'nobody there').toEqual([]);
    me.there = true;
    again.onReached();
    again.onReached();
    again.onRestored();
    expect(me.told).toEqual(['timer: tea']);
    expect(again.reminders('span').map((t) => t.label)).toEqual(['bread']);
    wait(2_600);
    expect(me.told).toEqual(['timer: tea', 'timer: bread']);
  });

  it('a second under the same label replaces it; cancelled, it says nothing', () => {
    clock.remindIn(60, 'tea');
    clock.remindIn(120, 'tea');
    wait(61);
    expect(me.told).toEqual([]);
    expect(clock.cancelReminder('span', 'tea')?.spanS).toBe(120);
    wait(120);
    expect(me.told).toEqual([]);
  });

  it('telling it may bring the person straight back to the app, and it is still told once', () => {
    me.onTold = () => clock.onReached();
    clock.remindIn(60, 'tea');
    wait(60);
    expect(me.told).toEqual(['timer: tea']);
  });

  it('uninstalled, nothing is left waiting', () => {
    clock.remindIn(60, 'tea');
    StuffApi.destruct(clock);
    wait(120);
    expect(me.told).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('an alarm on the Clock', () => {
  /** Game hours go by on the world's clock. */
  const gameHours = (h: number): void => {
    nowMs += WorldClockApi.toRealSeconds(h * 3_600) * 1000;
  };
  const inAnHour = (): Time => Time.ofMinutes(Math.floor((WorldClockApi.getNow().rawValue() % 86_400) / 60) + 61);

  it('goes off at its hour, with what it is for; missed for days, one set for every day is told once', () => {
    const at = inAnHour();
    clock.remindAt(at.format(), 'work', true);
    gameHours(1.1);
    clock.onReached();
    expect(me.told).toEqual([`alarm: ${at.format()}, work`]);
    me.there = false;
    for (let day = 0; day < 6; day++) {
      gameHours(24);
      clock.onRestored();
    }
    me.there = true;
    clock.onReached();
    clock.onReached();
    expect(me.told).toHaveLength(2);
    expect(clock.reminders('hour')).toHaveLength(1);
    gameHours(24);
    clock.onReached();
    expect(me.told).toHaveLength(3);
  });

  it('one set once is gone once told, and owed until then', () => {
    const at = inAnHour();
    clock.remindAt(at.format(), '', false);
    me.there = false;
    gameHours(2);
    clock.onRestored();
    expect(clock.reminders('hour')).toHaveLength(1);
    me.there = true;
    clock.onReached();
    expect(me.told).toEqual([`alarm: ${at.format()}`]);
    expect(clock.reminders('hour')).toEqual([]);
  });
});
