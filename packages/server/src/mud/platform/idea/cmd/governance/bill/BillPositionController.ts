/**
 * BillPositionController — `bill support <n>` · `bill oppose <n>` · `bill
 * drop <n>`: hold or drop your position on a bill on the floor, in every
 * house at once. One class for the three: the subcommand word is the side.
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by its
 * row either way.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  which?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillPositionController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const which = model.which ?? '';
    const side = model.subcommand;
    if (side !== 'support' && side !== 'oppose' && side !== 'drop') {
      throw new Error(`BillPositionController: '${String(side)}' is not support, oppose or drop`);
    }
    const answer = side === 'drop' ? await FloorApi.drop(which, model.in) : await FloorApi.hold(which, side, model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
