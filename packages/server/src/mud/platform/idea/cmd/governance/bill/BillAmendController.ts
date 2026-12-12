/**
 * BillAmendController — `bill amend <n>` — a new draft from the version on the floor, to be filed beside it as its next version.
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by
 * its row either way. Who may, and what happens, are the legislature's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  which?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillAmendController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const answer = await FloorApi.amend(model.which ?? '', model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
