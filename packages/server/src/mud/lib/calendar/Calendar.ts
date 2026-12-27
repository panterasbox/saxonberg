/**
 * CalendarMixin — how a BODY holds its calendar (clinical-medicine D12;
 * front-page-sources W8 made it the one calendar).
 *
 * ⭐ The calendar is one thing held by anything — an {@link Agenda} of
 * {@link CalendarEntry} lines, on the game clock or the wall clock. This
 * mixin is the body's hold on one: its entries ride the holder's snapshot.
 * A publishing organization keeps the same Agenda in its `calendar`
 * document and a program inside its own record (W8 C1a) — neither is a
 * Stuff with a runtime store.
 *
 * Dated entries a person keeps and reads on demand — the honest home for
 * *"come back in two weeks"*, which is a clinician's PROGNOSIS communicated
 * to you, not something a wound reveals. Composed on `Avatar` (a played
 * person keeps a calendar; an NPC does not); the aether-implant surface is
 * the `CalendarApp` hosted app (`CalendarAppMixin`), which reads its
 * host's entries through the hosted-app `getOperator` seam.
 *
 * ⚠ **`addCalendarEntry` is the author seam — `@Final @Unshadowable` and
 * UNGATED** (the `creditDeed` precedent). The writer set is every acting
 * controller (medicine now; contract/employment/banking later); who may
 * write is the calendar slate's open question, deferred.
 *
 * ⭐ **Follows** (front-page D9–D11): a body also follows public calendars —
 * an organization's, a program's, a body's — by path. Only the DEVIATIONS
 * are kept (`calendarFollowed`, `calendarUnfollowed`); the effective follows
 * are the defaults the reader passes in, less what was unfollowed, plus what
 * was followed — computed at the read, so a default applies at the first
 * read and a newly stocked default is followed unless unfollowed before.
 * Nothing a followed calendar holds is copied here. The two lists travel to
 * a shade or a wire body by the fork slice (never merged back).
 *
 * ⭐ **What says something when it comes**: a game entry, at its moment, and a
 * wall entry its keeper asked to be reminded of (`calendar add … --remind`),
 * that long before. Nothing else does, and nothing followed ever does. One
 * that comes while nobody is there waits for them.
 *
 * The ping is TIMELINESS, never VALIDITY: `calendar` lists overdue entries
 * regardless of whether the one-shot fired, so correctness never depends on
 * it. A world calendar (`lib/time`) is a different thing — that is the
 * shared game date; this is your own diary.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { Final, Unshadowable } from '../security/decorators';
import { WorldClockApi } from '../../api/worldclock';
import type { ClockHandle } from '../../api/worldclock';
import { ExecutionContextApi } from '../../api/execution-context';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { ScheduleApi, type ScheduleHandle } from '../../api/schedule';
import { SecurityApi } from '../../api/security';
import { Refusal } from '../errors';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { Quantity } from '../quantity';
import { Agenda, type CalendarChange } from './Agenda';
import { CalendarEntry, type CalendarEntryStored } from './CalendarEntry';

export type { CalendarEntryStored } from './CalendarEntry';

export interface CalendarKeeping {
  /** A game-clock entry (medicine's return date) — the author seam. */
  addCalendarEntry(spec: {
    label: string;
    whenGameS: number;
    source: string;
  }): CalendarEntryStored;
  /**
   * ⭐ One change to this calendar (`calendar add` / `remove` — a wall
   * entry from the words a person typed, or an entry by id), judged by the
   * `Agenda`; answers the calendar as it now stands, or throws the
   * {@link Refusal} and changes nothing.
   */
  amendCalendar(change: CalendarChange): Agenda;
  /** The calendar, as the one `Agenda` every holder reads. */
  getCalendar(): Agenda;
  getCalendarEntries(): readonly CalendarEntryStored[];
  /** Remove the entry `id` (code-side); throws `calendar-no-such-entry` when there is none. */
  removeCalendarEntry(id: string): void;
  /** Game entries due at/before `nowS` that have not yet pinged. */
  dueCalendarEntries(nowS: number): CalendarEntryStored[];
  /** (Re)book the one-shot pings: the next unfired game entry, and the next reminder. Idempotent. */
  rescheduleCalendarPing(): void;
  /** Tell the keeper whatever has come due, if they are there to be told. */
  tellDueCalendarEntries(): void;
  /**
   * ⭐ Put off the last reminder: it comes again in `spanS` real seconds.
   * Throws `calendar-nothing-to-snooze` when nothing has reminded them.
   */
  snoozeReminder(spanS: number): void;
  /**
   * ⭐ Follow the public calendar at `path` (front-page D9). `defaults` are
   * the calendars everyone follows unless they unfollow one. Answers false
   * when it is followed already, and changes nothing.
   */
  followCalendar(path: string, defaults: readonly string[]): boolean;
  /** Stop following `path` — a default included. Answers false when it is not followed, and changes nothing. */
  unfollowCalendar(path: string, defaults: readonly string[]): boolean;
  /** The calendars followed: the defaults less the unfollowed, then the followed, in that order. */
  calendarFollows(defaults: readonly string[]): string[];
  /** The follows as a fork carries them (a shade, a wire body — read, never merged back). */
  forkSlice_Calendar(): unknown;
  /** Take a forked body's follows. */
  mergeSlice_Calendar(slice: unknown): void;
}

/** The follows a fork carries. */
interface CalendarFollowSlice {
  followed: string[];
  unfollowed: string[];
}

const TOPIC = 'session.notice';

/** The longest wait a real timer takes at once, ms; a longer one is asked again. */
const LONGEST_WAIT_MS = 2 ** 31 - 1;

export function CalendarMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class CalendarMixin extends Base implements CalendarKeeping {
    static _mixinName = 'CalendarMixin';

    static fieldMeta: FieldMeta = {
      calendarEntries: { persistent: true, runtimeState: true },
      calendarFollowed: { persistent: true, runtimeState: true },
      calendarUnfollowed: { persistent: true, runtimeState: true },
    };

    /** The dated entries. Persisted; rides the Avatar snapshot. */
    public calendarEntries: CalendarEntryStored[] = [];

    /** Calendars followed beyond the defaults, by path. Persisted. */
    public calendarFollowed: string[] = [];

    /** Default calendars unfollowed, by path. Persisted. */
    public calendarUnfollowed: string[] = [];

    @Final
    @Unshadowable
    public followCalendar(path: string, defaults: readonly string[]): boolean {
      if (this.calendarFollows(defaults).includes(path)) return false;
      this.calendarUnfollowed = this.calendarUnfollowed.filter((p) => p !== path);
      if (!defaults.includes(path)) this.calendarFollowed = [...this.calendarFollowed, path];
      return true;
    }

    @Final
    @Unshadowable
    public unfollowCalendar(path: string, defaults: readonly string[]): boolean {
      if (!this.calendarFollows(defaults).includes(path)) return false;
      this.calendarFollowed = this.calendarFollowed.filter((p) => p !== path);
      if (defaults.includes(path)) this.calendarUnfollowed = [...this.calendarUnfollowed, path];
      return true;
    }

    public calendarFollows(defaults: readonly string[]): string[] {
      const out: string[] = [];
      for (const p of defaults) if (!this.calendarUnfollowed.includes(p) && !out.includes(p)) out.push(p);
      for (const p of this.calendarFollowed) if (!out.includes(p)) out.push(p);
      return out;
    }

    public forkSlice_Calendar(): unknown {
      const slice: CalendarFollowSlice = {
        followed: [...this.calendarFollowed],
        unfollowed: [...this.calendarUnfollowed],
      };
      return slice;
    }

    public mergeSlice_Calendar(slice: unknown): void {
      const s = slice as Partial<CalendarFollowSlice> | null;
      if (s === null || typeof s !== 'object') throw new TypeError('mergeSlice_Calendar: not a follow slice');
      const paths = (v: unknown): string[] =>
        Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string') : [];
      this.calendarFollowed = paths(s.followed);
      this.calendarUnfollowed = paths(s.unfollowed);
    }

    /** The live one-shot ping handle — transient, re-armed in onCreate. */
    private calendarPingHandle: ClockHandle | null = null;

    /** The live wait for the next reminder, in real time — transient, as the ping is. */
    private calendarReminderHandle: ScheduleHandle | null = null;

    @Final
    @Unshadowable
    public addCalendarEntry(spec: {
      label: string;
      whenGameS: number;
      source: string;
    }): CalendarEntryStored {
      const entry: CalendarEntryStored = {
        id: SecurityApi.uuid(),
        clock: 'game',
        whenGameS: spec.whenGameS,
        label: spec.label,
        source: spec.source,
        addedAtS: WorldClockApi.getNow().rawValue(),
      };
      this.calendarEntries.push(entry);
      this.rescheduleCalendarPing();
      return entry;
    }

    @Final
    @Unshadowable
    public amendCalendar(change: CalendarChange): Agenda {
      const next = this.getCalendar().applying(change, WorldClockApi.getNow().rawValue());
      this.calendarEntries = next.toData();
      this.rescheduleCalendarPing();
      return next;
    }

    public getCalendar(): Agenda {
      return new Agenda(this.calendarEntries);
    }

    public getCalendarEntries(): readonly CalendarEntryStored[] {
      return this.calendarEntries;
    }

    public removeCalendarEntry(id: string): void {
      this.calendarEntries = this.getCalendar().without(id).toData();
      this.rescheduleCalendarPing();
    }

    public dueCalendarEntries(nowS: number): CalendarEntryStored[] {
      return this.calendarEntries.filter((e) => {
        const when = new CalendarEntry(e).getWhenGameS();
        return e.firedAtS === undefined && when !== null && when <= nowS;
      });
    }

    public rescheduleCalendarPing(): void {
      this.dropCalendarWaits();
      this.bookNextGameEntry();
      this.bookNextReminder();
    }

    static cleanupOnDestruct(host: Stuff): void {
      (host as unknown as { dropCalendarWaits(): void }).dropCalendarWaits();
    }

    private dropCalendarWaits(): void {
      this.calendarPingHandle?.cancel();
      this.calendarPingHandle = null;
      if (this.calendarReminderHandle !== null) ScheduleApi.cancel(this.calendarReminderHandle);
      this.calendarReminderHandle = null;
    }

    private bookNextGameEntry(): void {
      const next = this.calendarEntries
        .filter((e) => e.firedAtS === undefined)
        .map((e) => new CalendarEntry(e).getWhenGameS())
        .filter((when): when is number => when !== null)
        .sort((a, b) => a - b)[0];
      if (next === undefined || (next <= WorldClockApi.getNow().rawValue() && !this.isThereToBeTold())) return;
      const self = this as unknown as Stuff;
      this.calendarPingHandle = WorldClockApi.at(
        Quantity.of(next, 's'),
        () => this.onCalendarWait(),
        { host: self },
      );
    }

    private bookNextReminder(): void {
      const next = this.nextReminders()[0];
      if (next === undefined || (next.dueMs <= WorldClockApi.wallNowMs() && !this.isThereToBeTold())) return;
      // The body's own upkeep, begun by nobody's command.
      this.calendarReminderHandle = ExecutionContextApi.runAsSelf(() =>
        ScheduleApi.schedule(
          Math.min(LONGEST_WAIT_MS, Math.max(0, next.dueMs - WorldClockApi.wallNowMs())),
          () => this.onCalendarWait(),
          { propagateAttribution: false },
        ),
      );
    }

    /** A wait is over: tell what has come, and wait for the next. */
    private onCalendarWait(): void {
      if ((this as unknown as Stuff).isDestroyed()) return;
      this.tellDueCalendarEntries();
      this.rescheduleCalendarPing();
    }

    /** Nobody at the other end of a dropped line: what is owed waits, and is asked for again when they are. */
    private isThereToBeTold(): boolean {
      const self = this as unknown as Stuff;
      return !MixinApi.isHasInteractive(self) || self.isConnected();
    }

    /** The reminders to come or owed, soonest first. */
    private nextReminders(): { entry: CalendarEntry; dueMs: number }[] {
      return this.getCalendar()
        .getEntries()
        .map((entry) => ({ entry, dueMs: entry.nextReminderMs() }))
        .filter((r): r is { entry: CalendarEntry; dueMs: number } => r.dueMs !== null)
        .sort((a, b) => a.dueMs - b.dueMs);
    }

    public tellDueCalendarEntries(): void {
      if (this.calendarEntries.length === 0 || !this.isThereToBeTold()) return;
      const self = this as unknown as Stuff;
      const nowS = WorldClockApi.getNow().rawValue();
      const nowMs = WorldClockApi.wallNowMs();
      const come = this.dueCalendarEntries(nowS).map((e) => new CalendarEntry(e).firedAt(nowS));
      const reminders = this.nextReminders().filter((r) => r.dueMs <= nowMs).map((r) => r.entry);
      if (come.length === 0 && reminders.length === 0) return;
      for (const entry of [...come, ...reminders]) {
        this.calendarEntries = this.calendarEntries.map((e) =>
          e.id === entry.getId() ? entry.remindedAt(nowMs).toData() : e,
        );
        const lead = entry.leadS(nowMs);
        const about =
          lead === null ? entry.getLabel() : `${entry.getLabel()}, in ${GrammarApi.exactSpan(Math.max(60, Math.round(lead / 60) * 60))}`;
        MessageApi.scene(self).topic(TOPIC).toSelf(Mml.compose`Your calendar: ${about}.`).send();
      }
      this.rescheduleCalendarPing();
    }

    public snoozeReminder(spanS: number): void {
      const last = this.getCalendar().lastReminded();
      if (last === null) throw new Refusal('calendar-nothing-to-snooze', {});
      this.calendarEntries = this.getCalendar()
        .with(last.snoozedUntil(WorldClockApi.wallNowMs() + spanS * 1000))
        .toData();
      this.rescheduleCalendarPing();
    }
  }
  return CalendarMixin;
}
