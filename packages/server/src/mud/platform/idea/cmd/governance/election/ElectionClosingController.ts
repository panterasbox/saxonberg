/**
 * ElectionClosingController — `election close <house>` · `election keep
 * <house>` · `election drop <house>`: support closing the house's
 * nominations, oppose it, or drop your position — counted as a bill (E1).
 * One class for the three: the subcommand word is the side.
 *
 * Input and output only (P5): one `FloorApi` call, its answer worded by its
 * row either way.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  house?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class ElectionClosingController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const side = model.subcommand;
    if (side !== 'close' && side !== 'keep' && side !== 'drop') {
      throw new Error(`ElectionClosingController: '${String(side)}' is not close, keep or drop`);
    }
    const answer = await FloorApi.closing([model.house ?? ''], side, model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
