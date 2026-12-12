/**
 * ChamberHoldController — `chamber hold <n> "<reason>"` — the house's Speaker holds its count from certifying itself, with a public reason.
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by
 * its row either way. Who may, and what happens, are the legislature's.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  which?: string;
  reason?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ChamberHoldController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const answer = await FloorApi.holdCount(model.which ?? '', model.reason ?? '', model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
