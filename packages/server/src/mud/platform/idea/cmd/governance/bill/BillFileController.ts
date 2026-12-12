/**
 * BillFileController — `bill file <draft>` — its author files a draft: its text frozen, seeking a second (or, for a draft made by `bill amend`, the bill's next version).
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by
 * its row either way. Who may, and what happens, are the legislature's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  draft?: string;
  /** `--in <body>`: optional; the draft names its body, and this must agree. */
  in?: string;
}

export default class BillFileController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const answer = await FloorApi.file(model.draft ?? '', model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
