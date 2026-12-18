/**
 * EmoteController — free-form `emote <text>` ONLY (and `:text`, which the
 * parser reads as `emote text`). Catalog emotes (`;wave iffy`, `emote
 * ;wave iffy`) dispatch from `CommandGiver._runCatalogEmote` by their
 * sigil, before any verb is matched — they have no controller, no YAML,
 * and no synthesized model. A bare word is never an emote.
 *
 * Calls `speaker.emoteFree(text)`; SoulMixin handles rendering +
 * Scene composition + send. Same in-room shape as `VocalMixin.say`.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';

interface EmoteModel extends CommandModel {
  body: string;
}

export default class EmoteController extends CommandController<EmoteModel> {
  execute(model: EmoteModel, context: CommandContext): void {
    const speaker = context.commandGiver;
    if (!MixinApi.isSoul(speaker)) {
      MessageApi.scene(speaker)
        .topic('act.emote')
        .toSelf(Mml.compose`You cannot express that.`)
        .send();
      context.note({ kind: 'mixin-missing', mixin: 'SoulMixin' });
      return;
    }
    speaker.emoteFree(model.body);
  }
}
