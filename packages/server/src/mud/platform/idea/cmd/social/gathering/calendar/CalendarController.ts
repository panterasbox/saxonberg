/**
 * CalendarController — `calendar [--as <holder>]`: read a calendar
 * (clinical-medicine D12; front-page-sources W8 C3).
 *
 * Your own by default — the dated reminders a clinician wrote to your
 * implant and the wall-clock entries you added — overdue first; with
 * `--as`, an organization's or a program's. IO only: the holder answers,
 * this renders (`CalendarControllerBase`).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Refusal } from '../../../../../../lib/errors';
import { CalendarControllerBase, type CalendarModel } from './CalendarControllerBase';

export default class CalendarController extends CalendarControllerBase {
  async execute(model: CalendarModel, context: CommandContext): Promise<void> {
    try {
      const holder = this.holderOf(model, context);
      const agenda = await this.calendarOf(holder);
      const nowMs = this.nowMs();
      const nowS = this.nowS();
      const entries = agenda.inReadingOrder(nowMs, nowS);
      if (entries.length === 0) {
        return this.tell(context, holder.kind === 'own' ? 'Nothing on your calendar.' : `Nothing on ${this.whose(holder)}.`);
      }
      const head = holder.kind === 'own' ? 'Your calendar:' : `${this.whose(holder)}:`;
      const lines = entries.map((e) => this.entryLine(e, nowMs, nowS));
      return this.tell(context, `${head}\n${lines.join('\n')}`);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
  }
}
