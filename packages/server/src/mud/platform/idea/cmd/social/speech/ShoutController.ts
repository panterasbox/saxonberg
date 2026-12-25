/**
 * ShoutController — loud, multi-room acoustic speech.
 *
 * Delegates to `VocalMixin.shout(text, target?)` which fires a Scene at
 * `speech.vocal` with a high `meta.acousticDb` (90) so the sound
 * walk propagates the frame further than `say`. With `--to <target>`,
 * the room still hears, but the target gets a target-frame ("Bobalu
 * shouts to you, ...").
 *
 * `--in <language>` speaks in a language, as `say --in` does (ruling 36):
 * the word is named through `languageNamed`, and the act decides whether
 * the speaker speaks it.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../api/command';
import { CultureApi } from '../../../../../api/culture';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import type { MqlOneResult } from '../../../../../api/mql';
import { Mml } from '../../../../../api/mml';

interface ShoutModel extends CommandModel {
  message: string;
  /** From `shout.yaml`'s `--to <target>` option (type: object). */
  target?: MqlOneResult;
  /** From `shout.yaml`'s `--in <language>` option: a language's handle. */
  language?: string;
}

export default class ShoutController extends CommandController<ShoutModel> {
  async execute(model: ShoutModel, context: CommandContext): Promise<void> {
    const speaker = context.commandGiver;
    if (!MixinApi.isVocal(speaker)) {
      MessageApi.scene(speaker)
        .topic('speech.vocal')
        .toSelf(Mml.compose`You cannot speak.`)
        .send();
      context.note({ kind: 'mixin-missing', mixin: 'VocalMixin' });
      return;
    }
    const language = model.language === undefined
      ? undefined
      : await this.named(context, await CultureApi.languages().languageNamed(model.language), 'language', model.language);
    if (language === null) return;
    const target = model.target?.stuff ?? undefined;
    const out = speaker.shout(model.message, target, language);
    if (out.ok) return;
    if (out.reason === 'language-not-spoken') return this.refuse(context, out);
    return this.refuse(context, 'act.deed', out.line, out.reason);
  }
}
