/**
 * RemindingMixin — *tell me when.* It keeps what it was asked to be told of,
 * waits, and goes off when it comes due.
 *
 * Two kinds of thing can be asked for. A **span** runs down in REAL seconds,
 * off the wall clock. An **hour** is one of the GAME day, once or every day,
 * told by the host's own clock: the world's, or its own hands, wrong or not
 * ({@link Reminding.reminderClockS}).
 *
 * ⭐ Each entry keeps the moment it is due, so one that came and went while the
 * host was out of the world goes off when it is back, once, however many days
 * it missed. One that could reach nobody ({@link Reminding.goOff} answers
 * `false`) is still owed, and is tried again at the next
 * {@link Reminding.settleReminders}: the host calls that whenever somebody may
 * be there to be told, and when it is back after a restart.
 *
 * ⭐ It knows nothing of who is told, or by what. A host says what it can keep
 * and how it goes off; everything else is here.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { PerceptionApi } from '../../api/perception';
import { WorldClockApi } from '../../api/worldclock';
import { CallSecurity } from '../security/decorators';
import { SecurityPolicies } from '../security/SecurityPolicies';
import { Time } from './Time';
import { Waits } from './Waits';

/** What can be asked for, and what it comes to: a span to run down, an hour to come round. */
interface Reminders {
  readonly span: {
    /** What it is for, `''` for nothing said. */
    readonly label: string;
    /** How long it was set for, real seconds. */
    readonly spanS: number;
    /** Whole real seconds to go. */
    readonly leftS: number;
  };
  readonly hour: {
    readonly label: string;
    readonly at: Time;
    /** Every day, or once. */
    readonly daily: boolean;
  };
}

export type ReminderKind = keyof Reminders;

/** One of them, as it is told. */
export type Reminder<K extends ReminderKind = ReminderKind> = Reminders[K] & { readonly kind: K };

/** What going off is told of: either kind. */
export type AnyReminder = Reminder<'span'> | Reminder<'hour'>;

/** What asking for an hour in words comes to: it is set, or that is no hour. */
export type HourAsked =
  | { ok: true; reminder: Reminder<'hour'> }
  | { ok: false; reason: 'bad-time'; facts: { value: string } };

/** An entry as it is kept. */
interface StoredReminder {
  kind: ReminderKind;
  label: string;
  /** How long it was set for, real seconds; or the minute of the day. */
  of: number;
  daily: boolean;
  /** When it is due: wall-clock milliseconds; or seconds on the host's own clock. */
  due: number;
}

const DAY_S = 86_400;

/** Who may set it and take one off: whoever is acting, when it says they may. */
const WhoeverMaySetIt = SecurityPolicies.AnyOf(
  SecurityPolicies.SelfOnly,
  SecurityPolicies.NobodyActing,
  SecurityPolicies.Custom((_caller, target) => {
    const actor = ExecutionContextApi.getActor() as Stuff | null;
    return actor !== null && (target as Reminding).mayBeSetBy(actor);
  }, 'WhoeverMaySetIt'),
);

export interface Reminding {
  /**
   * May `actor` set it, and take off what is set?
   *
   * @hook Default: whoever has it to hand. A person's own answers them alone.
   */
  mayBeSetBy(actor: Stuff): boolean;
  /**
   * Whether it can keep one of `kind` at all; given a span, whether it can
   * keep that one.
   *
   * @hook Default: anything. Sand has one length in it; a bell has an hour.
   */
  canKeep(kind: ReminderKind, spanS?: number): boolean;
  /**
   * Whether setting it again moves the one it has.
   *
   * @hook Default: no; it keeps as many as it is asked for.
   */
  keepsOnlyOne(): boolean;
  /** Tell me when `spanS` real seconds have gone by. A second under the same label replaces the first. */
  remindIn(spanS: number, label: string): Reminder<'span'>;
  /** *Tell me at seven*: the hour as it was said (`07:00`), or the answer that it is none. A second at the same hour replaces the first. */
  remindAt(hour: string, label: string, daily: boolean): HourAsked;
  /** What it is keeping of one kind: the spans still running, soonest first; the hours, earliest in the day first. */
  reminders<K extends ReminderKind>(kind: K): readonly Reminder<K>[];
  /** Take one off by its label, or an hour by itself (`07:00`); the one taken off, or `null`. */
  cancelReminder<K extends ReminderKind>(kind: K, which: string): Reminder<K> | null;
  /** Let whatever is due go off, and wait for the next. Idempotent. */
  settleReminders(): void;
  /**
   * What the host's own clock says, in seconds: one count of the days, with
   * midnight at a whole number of them.
   *
   * @hook Default: the world's clock. A clock with hands of its own answers
   *   by them.
   */
  reminderClockS(): number;
  /**
   * Game seconds until the host's clock reaches `dueS`, or `null` when, as it
   * stands, it never will.
   *
   * @hook Default: the difference. A clock that runs fast, or runs down,
   *   answers for itself.
   */
  gameSecondsUntil(dueS: number): number | null;
  /**
   * It goes off. Whether that reached anybody: `false` leaves it owed.
   *
   * @hook Override to say how. Default: nothing hears it, and it is done.
   */
  goOff(reminder: AnyReminder): boolean;
}

export function RemindingMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class RemindingMixin extends Base implements Reminding {
    static _mixinName = 'RemindingMixin';

    static fieldMeta: FieldMeta = {
      reminderEntries: { persistent: true, runtimeState: true },
    };

    /** Everything it was asked for and is not yet done with. */
    public reminderEntries: StoredReminder[] = [];

    /** The wait for the next of them. Runtime. */
    private _reminderWaits = new Waits();
    /** Telling somebody something may bring them straight back here. Runtime. */
    private _goingOff = false;

    canKeep(_kind: ReminderKind, _spanS?: number): boolean {
      return true;
    }

    keepsOnlyOne(): boolean {
      return false;
    }

    mayBeSetBy(actor: Stuff): boolean {
      return PerceptionApi.canReach(actor, this as unknown as Stuff);
    }

    @CallSecurity(WhoeverMaySetIt)
    remindIn(spanS: number, label: string): Reminder<'span'> {
      if (!Number.isFinite(spanS) || spanS <= 0) {
        throw new RangeError(`Reminding.remindIn: it takes some time, got ${spanS}`);
      }
      this.keep({ kind: 'span', label, of: spanS, daily: false, due: WorldClockApi.wallNowMs() + spanS * 1000 });
      return { kind: 'span', label, spanS, leftS: spanS };
    }

    @CallSecurity(WhoeverMaySetIt)
    remindAt(hour: string, label: string, daily: boolean): HourAsked {
      let at: Time;
      try {
        at = Time.parse(hour);
      } catch {
        // Not an hour: the reason's row says how one is written.
        return { ok: false, reason: 'bad-time', facts: { value: hour } };
      }
      const said = label.trim();
      this.keep({ kind: 'hour', label: said, of: at.minutes, daily, due: nextAt(at.minutes, this.reminderClockS()) });
      return { ok: true, reminder: { kind: 'hour', label: said, at, daily } };
    }

    /** Keep one more, in place of the one it replaces. */
    private keep(entry: StoredReminder): void {
      if (!this.canKeep(entry.kind)) throw new Error(`Reminding: this keeps no ${entry.kind}`);
      this.reminderEntries = [...(this.keepsOnlyOne() ? [] : this.reminderEntries.filter((e) => !isSame(e, entry))), entry];
      this.settleReminders();
    }

    reminders<K extends ReminderKind>(kind: K): readonly Reminder<K>[] {
      const now = WorldClockApi.wallNowMs();
      return this.keeping(kind).map((e) => TOLD[kind](e, now));
    }

    @CallSecurity(WhoeverMaySetIt)
    cancelReminder<K extends ReminderKind>(kind: K, which: string): Reminder<K> | null {
      const named = (e: StoredReminder): boolean =>
        e.label === which || (kind === 'hour' && Time.ofMinutes(e.of).format() === which);
      const gone = this.keeping(kind).find(named) ?? null;
      if (gone === null) return null;
      this.reminderEntries = this.reminderEntries.filter((e) => e !== gone);
      this.settleReminders();
      return TOLD[kind](gone, WorldClockApi.wallNowMs());
    }

    /** The entries {@link reminders} tells of, in its order. An hour that is owed is still set. */
    private keeping(kind: ReminderKind): StoredReminder[] {
      return kind === 'span'
        ? this.toCome(kind).sort((a, b) => a.due - b.due)
        : this.reminderEntries.filter((e) => e.kind === kind).sort((a, b) => a.of - b.of);
    }

    settleReminders(): void {
      if (this._goingOff) return;
      this._reminderWaits.drop();
      if (this.reminderEntries.length === 0) return;
      this._goingOff = true;
      try {
        for (const due of this.dueReminders()) {
          if (!this.reminderEntries.includes(due)) continue;
          // Settled BEFORE it goes off: whoever it wakes may change what is kept.
          // Once is over; daily is tomorrow's, past every day that was missed.
          const next = due.daily ? [{ ...due, due: nextAt(due.of, this.reminderClockS()) }] : [];
          this.reminderEntries = [...this.reminderEntries.filter((e) => e !== due), ...next];
          if (this.goOff(TOLD[due.kind](due, due.due))) continue;
          this.reminderEntries = [...this.reminderEntries.filter((e) => !isSame(e, due)), due];
        }
      } finally {
        this._goingOff = false;
      }
      const hours = this.toCome('hour').map((e) => this.gameSecondsUntil(e.due)).filter((s): s is number => s !== null);
      const spans = this.toCome('span').map((e) => e.due);
      this._reminderWaits.until(
        this as unknown as Stuff,
        {
          realMs: spans.length === 0 ? null : Math.min(...spans),
          gameS: hours.length === 0 ? null : WorldClockApi.getNow().rawValue() + Math.max(1, Math.min(...hours)),
        },
        () => this.settleReminders(),
      );
    }

    static cleanupOnDestruct(host: Stuff): void {
      (host as unknown as { _reminderWaits: Waits })._reminderWaits.drop();
    }

    /** What the clock of `kind` says: what an entry's `due` is told by. */
    private nowFor(kind: ReminderKind): number {
      return kind === 'span' ? WorldClockApi.wallNowMs() : this.reminderClockS();
    }

    /** What has come and is owed, the first to come first. */
    private dueReminders(): StoredReminder[] {
      return (['span', 'hour'] as const).flatMap((kind) => {
        const now = this.nowFor(kind);
        return this.reminderEntries.filter((e) => e.kind === kind && e.due <= now).sort((a, b) => a.due - b.due);
      });
    }

    private toCome(kind: ReminderKind): StoredReminder[] {
      const now = this.nowFor(kind);
      return this.reminderEntries.filter((e) => e.kind === kind && e.due > now);
    }

    /** Every hour set again from what the clock shows now: its hands were moved. */
    protected resetHours(): void {
      const now = this.reminderClockS();
      this.reminderEntries = this.reminderEntries.map((e) => (e.kind === 'hour' ? { ...e, due: nextAt(e.of, now) } : e));
      this.settleReminders();
    }

    reminderClockS(): number {
      return WorldClockApi.getNow().rawValue();
    }

    gameSecondsUntil(dueS: number): number | null {
      return dueS - this.reminderClockS();
    }

    goOff(_reminder: AnyReminder): boolean {
      return true;
    }
  }
  return RemindingMixin;
}

/** Is it the same one, set again: the hour itself, or a span's label? */
function isSame(a: StoredReminder, b: StoredReminder): boolean {
  return a.kind === b.kind && (a.kind === 'hour' ? a.of === b.of : a.label === b.label);
}

/** An entry as it is told, at `nowMs` real. */
const TOLD: { readonly [K in ReminderKind]: (e: StoredReminder, nowMs: number) => Reminder<K> } = {
  span: (e, nowMs) => ({ kind: 'span', label: e.label, spanS: e.of, leftS: Math.ceil((e.due - nowMs) / 1000) }),
  hour: (e) => ({ kind: 'hour', label: e.label, at: Time.ofMinutes(e.of), daily: e.daily }),
};

/** The next time a clock at `nowS` comes to `minute`, never now. */
function nextAt(minute: number, nowS: number): number {
  const today = Math.floor(nowS / DAY_S) * DAY_S + minute * 60;
  return today > nowS ? today : today + DAY_S;
}
