/**
 * BillDelegateController — `bill delegate <who> [<house>…]`: on bills where
 * you hold no position, your position follows theirs, house by house (all
 * of the body's when none is named); your own position always overrides —
 * the Votes Act art. 5 (standing W10, D40).
 *
 * Input and output only (P5): the houses are the line's words, split as
 * typed; one `FloorApi.delegate` call, its answer worded by its row either
 * way.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  who?: string;
  houses?: string;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillDelegateController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const houses = String(model.houses ?? '')
      .split(/\s+/)
      .filter((w) => w !== '');
    const answer = await FloorApi.delegate(model.who ?? '', houses, model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
