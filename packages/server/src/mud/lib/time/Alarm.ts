/**
 * AlarmMixin — goes off at an hour: *wake me at seven*. An alarm is an hour of
 * the GAME day, once or every day. The mixin keeps the hours; when one comes,
 * and how it is told, is the host's: a clock on the wall rings by its own
 * hands, wrong or not.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import { Time } from './Time';

/** One hour it is set for. */
export interface AlarmEntry {
  readonly at: Time;
  /** What it is for, `''` for nothing said. */
  readonly label: string;
  /** Every day, or once. */
  readonly daily: boolean;
}

/** An alarm as it is kept. */
interface StoredAlarm {
  minute: number;
  label: string;
  daily: boolean;
}

export interface Alarm {
  /** The hours it is set for, earliest in the day first. */
  alarms(): readonly AlarmEntry[];
  /** Set one. A second at the same hour replaces the first. */
  setAlarm(at: Time, label: string, daily: boolean): AlarmEntry;
  /** Take one off by its hour (`07:00`) or its label; the one taken off, or `null`. */
  cancelAlarm(hourOrLabel: string): AlarmEntry | null;
}

export function AlarmMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class AlarmMixin extends Base implements Alarm {
    static _mixinName = 'AlarmMixin';

    static fieldMeta: FieldMeta = {
      alarmEntries: { persistent: true, runtimeState: true },
    };

    /** The hours it is set for. */
    public alarmEntries: StoredAlarm[] = [];

    alarms(): readonly AlarmEntry[] {
      return [...this.alarmEntries]
        .sort((a, b) => a.minute - b.minute)
        .map((a) => ({ at: Time.ofMinutes(a.minute), label: a.label, daily: a.daily }));
    }

    setAlarm(at: Time, label: string, daily: boolean): AlarmEntry {
      this.alarmEntries = [...this.alarmEntries.filter((a) => a.minute !== at.minutes), { minute: at.minutes, label, daily }];
      return { at, label, daily };
    }

    cancelAlarm(hourOrLabel: string): AlarmEntry | null {
      const entry = this.alarms().find((a) => a.at.format() === hourOrLabel || a.label === hourOrLabel) ?? null;
      if (entry !== null) this.alarmEntries = this.alarmEntries.filter((a) => a.minute !== entry.at.minutes);
      return entry;
    }
  };
}
