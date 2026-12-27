/**
 * DietController — `diet` and `diet <person>`: what you have said you don't eat,
 * or what somebody here has (food-and-drink D61).
 *
 * ⛔ Told to the asker alone: no line to the room, none to whoever was looked
 * up, and nothing in the frame but what they said. Whether they may be asked is
 * theirs to answer (`Dietary.dietOf`), not this file's.
 */

import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../api/mql';
import { GrammarApi } from '../../../../../../api/grammar';
import { MessageApi } from '../../../../../../api/message';
import { MixinApi } from '../../../../../../api/mixin';
import { Mml } from '../../../../../../api/mml';

interface DietModel extends CommandModel {
  person?: MqlOneResult;
}

export default class DietController extends CommandController<DietModel> {
  async execute(model: DietModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isDietary(giver)) return;
    const person = model.person ? model.person.stuff : giver;
    const read = giver.dietOf(person, model.person?.raw ?? '');
    if (!read.ok) return this.refuse(context, read);
    const foods = GrammarApi.joinList(read.declines ?? [], { word: 'or', serial: false });
    const own = person === null || person.stuffId === giver.stuffId;
    const line = own
      ? foods ? `You don't eat ${foods}.` : "You haven't said there's anything you don't eat."
      : foods ? Mml.compose`${Mml.actor(person)} doesn't eat ${foods}.` : Mml.compose`${Mml.actor(person)} hasn't said.`;
    MessageApi.scene(giver).topic('shell.result').toSelf(Mml.compose`${line}`).send();
  }
}
