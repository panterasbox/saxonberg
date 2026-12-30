/**
 * CalendarMixin — *a calendar somebody keeps*: its dated entries, the public
 * calendars followed on it, and what it says when something on it comes.
 *
 * ⭐ The calendar is one thing held by anything — an {@link Agenda} of
 * {@link CalendarEntry} lines, on the game clock or the wall clock. This
 * mixin is a Stuff's hold on one, kept with the host's own record. A
 * publishing organization keeps the same Agenda in its `calendar` document
 * and a program inside its own record — neither is a Stuff with a runtime
 * store.
 *
 * It is the honest home for *"come back in two weeks"*, which is a
 * clinician's PROGNOSIS communicated to you, not something a wound reveals.
 *
 * ⭐ It does not know what it is kept in: the host says who it tells
 * ({@link CalendarKeeping.calendarKeeper}). Composed on `CalendarApp`, the
 * Calendar on a person's line, so an NPC keeps none and uninstalling the app
 * forgets it; a diary, or somebody who minds their own, could compose it as
 * it is.
 *
 * ⭐ **Who writes on it**: the keeper, acting. One thing more: whoever has the
 * keeper to hand may add a date (`addCalendarEntry`), which is how a clinician
 * writes *remove stitches* on the calendar of the person they stitched.
 *
 * ⭐ **Follows**: a calendar also follows public ones —
 * an organization's, a program's, a floor body's — by path. Only the DEVIATIONS
 * are kept (`calendarFollowed`, `calendarUnfollowed`); the effective follows
 * are the defaults the reader passes in, less what was unfollowed, plus what
 * was followed — computed at the read, so a default applies at the first
 * read and a newly stocked default is followed unless unfollowed before.
 * Nothing a followed calendar holds is copied here. The two lists travel to
 * the same calendar on another body (a shade, a wire body) by the fork slice
 * (never merged back).
 *
 * ⭐ **What says something when it comes**: a game entry, at its moment, and a
 * wall entry its keeper asked to be reminded of (`calendar add … --remind`),
 * that long before. Nothing else does, and nothing followed ever does. One
 * that comes while nobody can be shown it is the host's to keep
 * ({@link CalendarKeeping.missedCalendarEntry}), and else waits for them.
 *
 * The ping is TIMELINESS, never VALIDITY: `calendar` lists overdue entries
 * regardless of whether the one-shot fired, so correctness never depends on
 * it. A world calendar (`lib/time`) is a different thing — that is the
 * shared game date; this is your own diary.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import { CallSecurity, Final, Unshadowable } from '../security/decorators';
import { SecurityPolicies, type SecurityPolicy } from '../security/SecurityPolicies';
import { ExecutionContextApi } from '../../api/execution-context';
import { PerceptionApi } from '../../api/perception';
import { WorldClockApi } from '../../api/worldclock';
import { GrammarApi } from '../../api/grammar';
import { MixinApi } from '../../api/mixin';
import { SecurityApi } from '../../api/security';
import { Refusal } from '../errors';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';
import { Waits } from '../time/Waits';
import { Agenda, type CalendarChange } from './Agenda';
import { CalendarEntry, type CalendarEntryStored } from './CalendarEntry';

export type { CalendarEntryStored } from './CalendarEntry';

/** Who is acting, when it is this calendar's own keeper, or when `also` lets them write on somebody's. */
const written = (also: (actor: Stuff, keeper: Stuff) => boolean, name: string): SecurityPolicy =>
  SecurityPolicies.AnyOf(
    SecurityPolicies.SelfOnly,
    SecurityPolicies.NobodyActing,
    SecurityPolicies.Custom((_caller, target) => {
      const actor = ExecutionContextApi.getActor() as Stuff | null;
      const keeper = (target as CalendarKeeping).calendarKeeper();
      return actor !== null && keeper !== null && (actor.stuffId === keeper.stuffId || also(actor, keeper));
    }, name),
  );
const ByItsKeeper = written(() => false, 'ByItsKeeper');
const ByWhoeverHasThemToHand = written((actor, keeper) => PerceptionApi.canReach(actor, keeper), 'ByWhoeverHasThemToHand');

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
  /**
   * Whose calendar it is: who is told when something on it comes. `null` when
   * it is nobody's now, and what comes then waits.
   *
   * @hook Default: the host itself.
   */
  calendarKeeper(): Stuff | null;
  /**
   * Can `keeper` be shown a line of this calendar now?
   *
   * @hook Default: they are there, and not at the other end of a dropped line.
   */
  canShowCalendar(keeper: Stuff): boolean;
  /**
   * ⭐ `entry` came and nobody could be shown it. Answers whether the host
   * has kept it for them: it is then done with, and never told late.
   *
   * @hook Default `false`: it waits, and is told when they next can be.
   */
  missedCalendarEntry(entry: CalendarEntry): boolean;
  /**
   * Tell the keeper whatever has come due, if they are there to be told. What
   * came more than a few minutes ago came while they were not, and was missed;
   * except `asItComes`, on the calendar's own call at the moment, which has
   * been waiting beside them all along.
   */
  tellDueCalendarEntries(asItComes?: boolean): void;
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

/** Found within five minutes of when it came, an entry is still told: each on the clock it is kept by. */
const ON_TIME_GAME_S = 5 * 60;
const ON_TIME_REAL_MS = 5 * 60_000;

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

    /** The dated entries. Persisted, with the host. */
    public calendarEntries: CalendarEntryStored[] = [];

    /** Calendars followed beyond the defaults, by path. Persisted. */
    public calendarFollowed: string[] = [];

    /** Default calendars unfollowed, by path. Persisted. */
    public calendarUnfollowed: string[] = [];

    @CallSecurity(ByItsKeeper)
    @Final
    @Unshadowable
    public followCalendar(path: string, defaults: readonly string[]): boolean {
      if (this.calendarFollows(defaults).includes(path)) return false;
      this.calendarUnfollowed = this.calendarUnfollowed.filter((p) => p !== path);
      if (!defaults.includes(path)) this.calendarFollowed = [...this.calendarFollowed, path];
      return true;
    }

    @CallSecurity(ByItsKeeper)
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

    @CallSecurity(SecurityPolicies.SelfOnly)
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

    /** The waits for the next game entry and the next reminder. Runtime: asked for again when the host is back. */
    private _calendarWaits = new Waits();

    @CallSecurity(ByWhoeverHasThemToHand)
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

    @CallSecurity(ByItsKeeper)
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

    @CallSecurity(ByItsKeeper)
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
      const game = this.calendarEntries
        .filter((e) => e.firedAtS === undefined)
        .map((e) => new CalendarEntry(e).getWhenGameS())
        .filter((when): when is number => when !== null)
        .sort((a, b) => a - b)[0];
      const real = this.nextReminders()[0]?.dueMs;
      // What has come and can be told to nobody waits for them, not for the clock.
      const keeper = this.calendarKeeper();
      const owed = keeper === null || !this.canShowCalendar(keeper);
      this._calendarWaits.until(
        this as unknown as Stuff,
        {
          gameS: game === undefined || (owed && game <= WorldClockApi.getNow().rawValue()) ? null : game,
          realMs: real === undefined || (owed && real <= WorldClockApi.wallNowMs()) ? null : real,
        },
        () => {
          this.tellDueCalendarEntries(true);
          this.rescheduleCalendarPing();
        },
      );
    }

    static cleanupOnDestruct(host: Stuff): void {
      (host as unknown as { _calendarWaits: Waits })._calendarWaits.drop();
    }

    public calendarKeeper(): Stuff | null {
      return this as unknown as Stuff;
    }

    public canShowCalendar(keeper: Stuff): boolean {
      return !MixinApi.isHasInteractive(keeper) || keeper.isConnected();
    }

    public missedCalendarEntry(_entry: CalendarEntry): boolean {
      return false;
    }

    /** The reminders to come or owed, soonest first. */
    private nextReminders(): { entry: CalendarEntry; dueMs: number }[] {
      return this.getCalendar()
        .getEntries()
        .map((entry) => ({ entry, dueMs: entry.nextReminderMs() }))
        .filter((r): r is { entry: CalendarEntry; dueMs: number } => r.dueMs !== null)
        .sort((a, b) => a.dueMs - b.dueMs);
    }

    public tellDueCalendarEntries(asItComes = false): void {
      const keeper = this.calendarEntries.length === 0 ? null : this.calendarKeeper();
      if (keeper === null) return;
      const nowS = WorldClockApi.getNow().rawValue();
      const nowMs = WorldClockApi.wallNowMs();
      const come = this.dueCalendarEntries(nowS)
        .map((e) => new CalendarEntry(e))
        .map((e) => ({ entry: e.firedAt(nowS), prompt: nowS - (e.getWhenGameS() ?? nowS) <= ON_TIME_GAME_S }));
      const reminders = this.nextReminders()
        .filter((r) => r.dueMs <= nowMs)
        .map((r) => ({ entry: r.entry, prompt: nowMs - r.dueMs <= ON_TIME_REAL_MS }));
      if (come.length === 0 && reminders.length === 0) return;
      const here = this.canShowCalendar(keeper);
      for (const { entry, prompt } of [...come, ...reminders]) {
        const onTime = here && (asItComes || prompt);
        const kept = !onTime && this.missedCalendarEntry(entry);
        // Nobody to show it to, and nobody kept it: it is owed.
        if (!here && !kept) continue;
        this.calendarEntries = this.calendarEntries.map((e) =>
          e.id === entry.getId() ? entry.remindedAt(nowMs).toData() : e,
        );
        if (kept) continue;
        const lead = entry.leadS(nowMs);
        const about =
          lead === null ? entry.getLabel() : `${entry.getLabel()}, in ${GrammarApi.exactSpan(Math.max(60, Math.round(lead / 60) * 60))}`;
        MessageApi.scene(keeper).topic(TOPIC).toSelf(Mml.compose`Your calendar: ${about}.`).send();
      }
      this.rescheduleCalendarPing();
    }

    @CallSecurity(ByItsKeeper)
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
