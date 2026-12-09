/**
 * CalendarControllerBase — what the `calendar` controllers share
 * (front-page-sources W8 C3): the one calendar, held by anything.
 *
 * ⭐ Controllers are IO. Each binds its line, calls ONE holder's seam and
 * renders the answer — a refusal passed on to its reason row unworded.
 * Whose calendar it is comes from `--as`, by path:
 *   - none — your own (`CalendarMixin` on the body);
 *   - `/platform/programs/<name>` — a program's (`StreamApi`; the pen);
 *   - any other path — a publishing organization's (`PressApi`; a
 *     publishing position, the `press post --as` rule).
 * The path names the holder; the holder's own logic decides who may write.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';
import { PressApi } from '../../../../../../api/press';
import { StreamApi } from '../../../../../../api/stream';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { Refusal } from '../../../../../../lib/errors';
import { Quantity } from '../../../../../../lib/quantity';
import { DefaultCalendar } from '../../../../../../lib/time/DefaultCalendar';
import { PROGRAMS_BRANCH } from '../../../../../../lib/livestream/Program';
import type { Agenda, CalendarChange } from '../../../../../../lib/calendar/Agenda';
import type { CalendarEntry, CalendarRepeat } from '../../../../../../lib/calendar/CalendarEntry';
import type { CalendarKeeping } from '../../../../../../lib/calendar/Calendar';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';

export interface CalendarModel extends CommandModel {
  /** `--as <path>` — whose calendar; absent for your own. */
  as?: string;
  /** `calendar add`'s date, `YYYY-MM-DD`. */
  date?: string;
  /** `calendar add`'s rest: an optional leading `HH:MM`, then the label. */
  words?: string;
  zone?: string;
  every?: CalendarRepeat;
  /** `calendar delete`'s entry id. */
  id?: string;
}

/** Whose calendar a line names. */
export type CalendarHolder =
  | { kind: 'own'; body: Stuff & CalendarKeeping }
  | { kind: 'program'; name: string; path: string }
  | { kind: 'organization'; path: string };

const TOPIC = 'act.deed';

export abstract class CalendarControllerBase extends CommandController<CalendarModel> {
  /**
   * The holder `--as` names, or your own calendar; throws `no-calendar`
   * when you name none and keep none.
   */
  protected holderOf(model: CalendarModel, context: CommandContext): CalendarHolder {
    const as = (model.as ?? '').trim().replace(/\/+$/, '');
    if (as.length > 0) {
      if (as.startsWith(`${PROGRAMS_BRANCH}/`)) {
        return { kind: 'program', name: as.slice(PROGRAMS_BRANCH.length + 1), path: as };
      }
      return { kind: 'organization', path: as };
    }
    const giver = context.commandGiver;
    if (!MixinApi.isCalendarKeeping(giver)) throw new Refusal('no-calendar', {});
    return { kind: 'own', body: giver };
  }

  /** The holder's calendar as it stands; throws its refusal. */
  protected async calendarOf(holder: CalendarHolder): Promise<Agenda> {
    if (holder.kind === 'own') return holder.body.getCalendar();
    if (holder.kind === 'organization') return PressApi.calendarOf(holder.path);
    const agenda = await StreamApi.programCalendar(holder.name);
    if (!agenda) throw new Refusal('no-such-program', { name: holder.name });
    return agenda;
  }

  /**
   * ⭐ One change to the holder's calendar, through the holder's own seam —
   * the body's mixin, the publisher's `PressApi`, the program's
   * `StreamApi` — each deciding who may; answers the calendar as it now
   * stands, or throws the holder's refusal.
   */
  protected async amend(holder: CalendarHolder, change: CalendarChange): Promise<Agenda> {
    if (holder.kind === 'own') return holder.body.amendCalendar(change);
    if (holder.kind === 'organization') return PressApi.amendCalendar(holder.path, change);
    const answer = await StreamApi.amendProgram(holder.name, { calendar: change });
    if (!answer.ok) throw new Refusal(answer.reason, answer.facts);
    return answer.program.getCalendar();
  }

  /** Whose calendar, in words. */
  protected whose(holder: CalendarHolder): string {
    return holder.kind === 'own' ? 'your calendar' : `${holder.path}'s calendar`;
  }

  /**
   * One entry as a line: a game entry on the world's calendar
   * (`DefaultCalendar.formatDate`, never a raw second count), a wall entry
   * in its own zone; its id in brackets, so `calendar delete` can name it.
   */
  protected entryLine(entry: CalendarEntry, nowMs: number, nowS: number): string {
    const label = Mml.escape(entry.getLabel());
    const id = Mml.escape(entry.getId());
    const when = entry.getWhenGameS();
    if (when !== null) {
      const date = DefaultCalendar.singleton().formatDate(Quantity.of(when, 's'));
      return `${date}: ${label}${entry.isOverdueAt(nowS) ? ' — overdue' : ''} [${id}]`;
    }
    const gone = entry.occurrenceAfter(nowMs) === null ? ' — past' : '';
    return `${Mml.escape(entry.wallInWords())}: ${label}${gone} [${id}]`;
  }

  protected nowMs(): number {
    return Date.now();
  }

  protected nowS(): number {
    return WorldClockApi.getNow().rawValue();
  }

  /** Say `markup` (already escaped) to the giver. */
  protected tell(context: CommandContext, markup: string): void {
    MessageApi.scene(context.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.fromMarkup(markup))
      .send();
  }
}
