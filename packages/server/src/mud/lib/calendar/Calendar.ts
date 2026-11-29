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
import { SecurityApi } from '../../api/security';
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
  /** (Re)book the one-shot ping at the next unfired game entry. Idempotent. */
  rescheduleCalendarPing(): void;
}

const TOPIC = 'session.notice';

export function CalendarMixin<TBase extends MixinConstructor<Stuff>>(
  Base: TBase,
) {
  class CalendarMixin extends Base implements CalendarKeeping {
    static _mixinName = 'CalendarMixin';

    static fieldMeta: FieldMeta = {
      calendarEntries: { persistent: true, runtimeState: true },
    };

    /** The dated entries. Persisted; rides the Avatar snapshot. */
    public calendarEntries: CalendarEntryStored[] = [];

    /** The live one-shot ping handle — transient, re-armed in onCreate. */
    private calendarPingHandle: ClockHandle | null = null;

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
      this.calendarPingHandle?.cancel();
      this.calendarPingHandle = null;
      // ⚠ Game entries only: a wall entry never pings (W8 C2 — there is no
      // wall-clock scheduler, and an organization has nobody to ping).
      const pending = this.calendarEntries
        .filter((e) => e.firedAtS === undefined)
        .map((e) => new CalendarEntry(e).getWhenGameS())
        .filter((when): when is number => when !== null)
        .sort((a, b) => a - b);
      const next = pending[0];
      if (next === undefined) return;
      const self = this as unknown as Stuff;
      this.calendarPingHandle = WorldClockApi.at(
        Quantity.of(next, 's'),
        () => this.onCalendarPing(),
        { host: self },
      );
    }

    /** The ping fired (or a re-arm found overdue entries): stamp and tell. */
    private onCalendarPing(): void {
      const self = this as unknown as Stuff;
      const nowS = WorldClockApi.getNow().rawValue();
      for (const e of this.dueCalendarEntries(nowS)) {
        e.firedAtS = nowS;
        MessageApi.scene(self)
          .topic(TOPIC)
          .toSelf(Mml.fromMarkup(`Your calendar: ${Mml.escape(e.label)}.`))
          .send();
      }
      this.rescheduleCalendarPing();
    }
  }
  return CalendarMixin;
}
