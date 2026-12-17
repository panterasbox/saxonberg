/**
 * BillDelegateController — `bill delegate <who> [<house>…]`: on bills where
 * you hold no position, your position follows theirs, house by house (all
 * of the body's when none is named); your own position always overrides —
 * the Votes Act art. 5 (standing W10, D40). `bill delegate --clear
 * [<house>…]` ends it in those houses (every house you follow someone in,
 * when none is named) — one line per house cleared (owner, 2026-12-17).
 *
 * Input and output only (P5): the houses are the line's words, split as
 * typed (with `--clear` the first word is a house, not a name); one
 * `FloorApi.delegate` or `FloorApi.undelegate` call, its answer worded by
 * its rows either way.
 */

import type { CommandContext, CommandModel } from '../../../../../api/command';
import { FloorApi } from '../../../../../api/floor';
import { CommandController } from '../../../../../lib/command/CommandController';

interface Model extends CommandModel {
  who?: string;
  houses?: string;
  /** `--clear`: end the delegation instead of making one. */
  clear?: boolean;
  /** `--in <body>`: its path or a trailing part of it; absent, the Compact. */
  in?: string;
}

export default class BillDelegateController extends CommandController<Model> {
  async execute(model: Model, context: CommandContext): Promise<void> {
    const words = (text: unknown): string[] =>
      String(text ?? '')
        .split(/\s+/)
        .filter((w) => w !== '');
    if (model.clear === true) {
      const answer = await FloorApi.undelegate([...words(model.who), ...words(model.houses)], model.in);
      if (!answer.ok) return this.refuse(context, answer);
      return this.sayRows(
        context,
        answer.houses.map((house) => ({ reason: 'floor-undelegated', facts: { house } })),
      );
    }
    const answer = await FloorApi.delegate(String(model.who ?? ''), words(model.houses), model.in);
    if (!answer.ok) return this.refuse(context, answer);
    return this.sayRows(context, [answer]);
  }
}
