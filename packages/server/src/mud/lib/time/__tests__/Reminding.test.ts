/**
 * ⭐ Being told when, on somebody with no phone, no app and no line: a porter
 * who is asked to say when, keeps it in his own head, and says it aloud.
 * Nobody in the game does this yet; that he could is what is shown here.
 */

import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Extra from '../../../platform/agent/Extra';
import { RemindingMixin, type AnyReminder } from '../Reminding';
import { EventApi } from '../../../api/event';
import { StuffApi } from '../../../api/stuff';
import { WorldClockApi } from '../../../api/worldclock';
import { makeStuff } from '../../security/__tests__/test-setup';

class Porter extends RemindingMixin(Extra) {
  said: string[] = [];
  /** Who asked him is in the room. */
  heard = true;
  onSaid: () => void = () => {};
  override goOff(due: AnyReminder): boolean {
    if (!this.heard) return false;
    this.said.push(due.kind === 'hour' ? `It's ${due.at.format()}, sir.` : `That's your ${due.label}, sir.`);
    this.onSaid();
    return true;
  }
}

let porter: Porter;

beforeEach(() => {
  vi.useFakeTimers();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => 1_000_000);
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  porter = makeStuff(() => new Porter());
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

/** Real time goes by, on every clock there is. */
function wait(s: number): void {
  WorldClockApi._advanceForTesting(s * 1000);
  vi.advanceTimersByTime(s * 1000);
}
/** An hour of his day, `h` from now. */
const hourFrom = (h: number): string => {
  const minute = Math.floor((WorldClockApi.getNow().rawValue() % 86_400) / 60 + h * 60) % 1440;
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
};
const realS = (h: number): number => WorldClockApi.toRealSeconds(h * 3_600);
/** The same man, back after a restart with what his record kept. */
const back = (): Porter => {
  const kept = JSON.parse(JSON.stringify(porter.reminderEntries)) as typeof porter.reminderEntries;
  StuffApi.destruct(porter);
  const again = makeStuff(() => new Porter());
  again.reminderEntries = kept;
  return again;
};

describe('a porter asked to say when', () => {
  it('says each at its moment, a span and an hour, and has done with it', () => {
    const seven = hourFrom(2);
    porter.remindIn(240, 'four minutes');
    expect(porter.remindAt(seven, '', false)).toMatchObject({ ok: true });
    expect(porter.remindAt('noonish', '', false)).toEqual({ ok: false, reason: 'bad-time', facts: { value: 'noonish' } });
    wait(239);
    expect(porter.said).toEqual([]);
    wait(1);
    expect(porter.said).toEqual(["That's your four minutes, sir."]);
    wait(realS(2));
    expect(porter.said).toEqual(["That's your four minutes, sir.", `It's ${seven}, sir.`]);
    expect(porter.reminderEntries).toEqual([]);
    expect(vi.getTimerCount(), 'nothing left waiting').toBe(0);
  });

  it('every day is every day; told not to bother, he does not', () => {
    const at = hourFrom(1);
    porter.remindAt(at, 'rise', true);
    wait(realS(24));
    wait(realS(24));
    expect(porter.said).toEqual([`It's ${at}, sir.`, `It's ${at}, sir.`]);
    porter.remindIn(60, 'egg');
    expect(porter.cancelReminder('span', 'egg')?.spanS).toBe(60);
    expect(porter.cancelReminder('span', 'egg')).toBeNull();
    expect(porter.cancelReminder('hour', 'rise')?.at.format()).toBe(at);
    wait(realS(48));
    expect(porter.said).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('over a restart he says what came due meanwhile once, however long it was, and the rest in its time', () => {
    porter.remindIn(60, 'egg');
    porter.remindIn(100_000, 'bread');
    porter.remindAt(hourFrom(1), '', true);
    const again = back();
    WorldClockApi._advanceForTesting(90_000_000);
    again.settleReminders();
    again.settleReminders();
    expect(again.said).toHaveLength(2);
    expect(again.reminders('hour')).toHaveLength(1);
    wait(10_000);
    expect(again.said).toContain("That's your bread, sir.");
  });

  it('with nobody there he keeps it, and says it when they are back; what they then ask of him is kept too', () => {
    porter.heard = false;
    porter.remindIn(60, 'egg');
    wait(60);
    expect(porter.said).toEqual([]);
    porter.heard = true;
    porter.onSaid = () => {
      porter.onSaid = () => {};
      porter.settleReminders();
      porter.remindIn(60, 'toast');
    };
    porter.settleReminders();
    expect(porter.said).toEqual(["That's your egg, sir."]);
    wait(60);
    expect(porter.said).toEqual(["That's your egg, sir.", "That's your toast, sir."]);
  });
});
