/**
 * BillDraftController — `bill draft "<title>" [--amends <law>]` — a private draft in your home, a copy of the law it amends or a new law, for you to write.
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by
 * its row either way. Who may, and what happens, are the legislature's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  title?: string;
  amends?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillDraftController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const answer = await FloorApi.draft(model.title ?? '', model.amends, model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
