/**
 * ModDialController — `mod dial <dial> --to <n|setting>` — move one of
 * automod's numeric dials inside its bounds, everywhere (moderation-go-live
 * W6; under the `mod` noun since W11).
 *
 * ⚠ `dial`, not `tune`: `tune` is the stream's flat verb, and `mod tune`
 * would be another different-act pair over `lint:subcommand-words`'
 * ceiling.
 *
 * Input and output only: one `ModerationApi` call, laid out. Which dials
 * exist, their bounds, and that only a seat reaching the realm may move one
 * are the record's.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ModerationApi } from '../../../../../api/moderation';
import { Refusal } from '../../../../../lib/errors';

interface DialModel extends CommandModel {
  tune?: string;
  to?: string;
}

export default class ModDialController extends CommandController<DialModel> {
  async execute(model: DialModel, context: CommandContext): Promise<void> {
    const tuned = await ModerationApi.tune(model.tune ?? '', model.to ?? '');
    if (tuned instanceof Refusal) return this.refuse(context, tuned);
    const now = tuned.toSetting ? `back to its setting (${tuned.to})` : `to ${tuned.to}`;
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.text(`\nAutomod's ${tuned.key} is tuned from ${tuned.from} ${now} (entry ${tuned.entry}).\n`))
      .send();
  }
}
