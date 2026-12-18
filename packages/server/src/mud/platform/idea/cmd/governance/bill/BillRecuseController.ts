/**
 * BillRecuseController — `bill recuse <n> [<house>…]`: stand aside on a
 * bill in those houses (all of the body's when none is named) — the Votes
 * Act 4.3 (standing W10, D38). Counted toward neither test, shown as
 * recused with your stake; `bill drop <n>` ends it.
 *
 * Input and output only (P5): the houses are the line's words, split as
 * typed; one `FloorApi.recuse` call, its answer worded by its row either
 * way.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  which?: string;
  houses?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillRecuseController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const houses = String(model.houses ?? '')
      .split(/\s+/)
      .filter((w) => w !== '');
    const answer = await FloorApi.recuse(model.which ?? '', houses, model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
