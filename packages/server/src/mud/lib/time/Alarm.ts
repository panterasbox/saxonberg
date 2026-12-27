/**
 * AlarmMixin — goes off at an hour: *wake me at seven*. An alarm is an hour of
 * the GAME day, once or every day, told by the host's own clock: exact on a
 * phone, and by its own hands, wrong or not, on a clock with a bell in it.
 *
 * Each entry keeps the moment it is due on that clock. Nothing scheduled
 * outlives a restart, so the host arms it again ({@link Alarm.armAlarms}) when
 * it is back; one whose moment went by meanwhile goes off then, once, however
 * many days it missed. How it goes off is the host's ({@link Alarm.goOff}),
 * and one that could reach nobody is still owed.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { ClockHandle } from '../../api/worldclock';
import { WorldClockApi } from '../../api/worldclock';
import { Quantity } from '../quantity';
import { Time } from './Time';

/** One hour it is set for. */
export interface AlarmEntry {
  readonly at: Time;
  /** What it is for, `''` for nothing said. */
  readonly label: string;
  /** Every day, or once. */
  readonly daily: boolean;
}

/** What asking for an alarm in words comes to: it is set, or that is no hour. */
export type AlarmAsked =
  | { ok: true; alarm: AlarmEntry }
  | { ok: false; reason: 'bad-time'; facts: { value: string } };

/** An alarm as it is kept. */
interface StoredAlarm {
  minute: number;
  label: string;
  daily: boolean;
  /** The moment it is next due, seconds on the host's own clock. */
  dueS: number;
}

const DAY_S = 86_400;

export interface Alarm {
  /** The hours it is set for, earliest in the day first. */
  alarms(): readonly AlarmEntry[];
  /** *Wake me at seven*: set one for the hour as it was said (`07:00`), or answer that it is none. */
  wakeAt(hour: string, label: string, daily: boolean): AlarmAsked;
  /** Set one. A second at the same hour replaces the first. */
  setAlarm(at: Time, label: string, daily: boolean): AlarmEntry;
  /** Take one off by its hour (`07:00`) or its label; the one taken off, or `null`. */
  cancelAlarm(hourOrLabel: string): AlarmEntry | null;
  /** Let whatever is due go off, and wait for the next. Idempotent. */
  armAlarms(): void;
  /** Stop waiting: the host is going. */
  disarmAlarms(): void;
  /**
   * What the host's own clock says, in seconds: one count of the days, with
   * midnight at a whole number of them.
   *
   * @hook Default: the world's clock. A clock with hands of its own answers
   *   by them.
   */
  alarmClockS(): number;
  /**
   * Game seconds until the host's clock reaches `dueS`, or `null` when, as it
   * stands, it never will.
   *
   * @hook Default: the difference. A clock that runs fast, or runs down,
   *   answers for itself.
   */
  gameSecondsUntil(dueS: number): number | null;
  /**
   * It goes off. Whether that reached anybody: `false` leaves it owed, to be
   * tried at the next {@link Alarm.armAlarms}.
   *
   * @hook Override to say how. Default: nothing hears it, and it is done.
   */
  goOff(entry: AlarmEntry): boolean;
}

export function AlarmMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class AlarmMixin extends Base implements Alarm {
    static _mixinName = 'AlarmMixin';

    static fieldMeta: FieldMeta = {
      alarmEntries: { persistent: true, runtimeState: true },
    };

    /** The hours it is set for. */
    public alarmEntries: StoredAlarm[] = [];

    /** The one wait there is, for the next of them. Runtime. */
    private _alarmHandle: ClockHandle | null = null;

    alarms(): readonly AlarmEntry[] {
      return [...this.alarmEntries].sort((a, b) => a.minute - b.minute).map(entryOf);
    }

    wakeAt(hour: string, label: string, daily: boolean): AlarmAsked {
      let at: Time;
      try {
        at = Time.parse(hour);
      } catch {
        // Not an hour: the reason's row says how one is written.
        return { ok: false, reason: 'bad-time', facts: { value: hour } };
      }
      return { ok: true, alarm: this.setAlarm(at, label.trim(), daily) };
    }

    setAlarm(at: Time, label: string, daily: boolean): AlarmEntry {
      const stored: StoredAlarm = { minute: at.minutes, label, daily, dueS: nextAt(at.minutes, this.alarmClockS()) };
      this.alarmEntries = [...this.alarmEntries.filter((a) => a.minute !== at.minutes), stored];
      this.armAlarms();
      return { at, label, daily };
    }

    cancelAlarm(hourOrLabel: string): AlarmEntry | null {
      const entry = this.alarms().find((a) => a.at.format() === hourOrLabel || a.label === hourOrLabel) ?? null;
      if (entry !== null) this.alarmEntries = this.alarmEntries.filter((a) => a.minute !== entry.at.minutes);
      this.armAlarms();
      return entry;
    }

    armAlarms(): void {
      this.disarmAlarms();
      if (this.alarmEntries.length === 0) return;
      const now = this.alarmClockS();
      for (const due of this.alarmEntries.filter((a) => a.dueS <= now)) {
        // Once is over; daily is tomorrow's, past every day that was missed.
        // Settled BEFORE it goes off: whoever it wakes may come straight back here.
        const others = this.alarmEntries.filter((a) => a.minute !== due.minute);
        this.alarmEntries = due.daily ? [...others, { ...due, dueS: nextAt(due.minute, now) }] : others;
        if (this.goOff(entryOf(due))) continue;
        this.alarmEntries = [...this.alarmEntries.filter((a) => a.minute !== due.minute), due];
      }
      this.disarmAlarms();
      const waits = this.alarmEntries
        .filter((a) => a.dueS > now)
        .map((a) => this.gameSecondsUntil(a.dueS))
        .filter((s): s is number => s !== null);
      if (waits.length === 0) return;
      this._alarmHandle = WorldClockApi.at(
        Quantity.of(WorldClockApi.getNow().rawValue() + Math.max(1, Math.min(...waits)), 's'),
        () => this.armAlarms(),
        { host: this as unknown as Stuff },
      );
    }

    disarmAlarms(): void {
      this._alarmHandle?.cancel();
      this._alarmHandle = null;
    }

    /** Every alarm set again from the hour the clock shows now: its hands were moved. */
    protected resetAlarms(): void {
      const now = this.alarmClockS();
      this.alarmEntries = this.alarmEntries.map((a) => ({ ...a, dueS: nextAt(a.minute, now) }));
      this.armAlarms();
    }

    alarmClockS(): number {
      return WorldClockApi.getNow().rawValue();
    }

    gameSecondsUntil(dueS: number): number | null {
      return dueS - this.alarmClockS();
    }

    goOff(_entry: AlarmEntry): boolean {
      return true;
    }
  };
}

function entryOf(a: StoredAlarm): AlarmEntry {
  return { at: Time.ofMinutes(a.minute), label: a.label, daily: a.daily };
}

/** The next time a clock at `nowS` comes to `minute`, never now. */
function nextAt(minute: number, nowS: number): number {
  const today = Math.floor(nowS / DAY_S) * DAY_S + minute * 60;
  return today > nowS ? today : today + DAY_S;
}
