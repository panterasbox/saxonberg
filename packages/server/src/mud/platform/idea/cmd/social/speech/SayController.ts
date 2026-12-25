/**
 * SayController — broadcast a message to everyone in the actor's
 * current location.
 *
 * Delegates to VocalMixin.say which fires a Scene at
 * `speech.vocal`. With the `--to <target>` option, the message is
 * publicly directed — the room still hears, but the target is marked
 * with a target-frame ("Bobalu says to you, ...").
 *
 * ⭐ `--in <language>` (culture-language D4) names a language by its
 * handle (`hold`): this controller binds the word to the `language` row
 * through the one naming rule (`languageNamed`, which refuses a word no
 * row answers to with the roster), and `say` decides whether the speaker
 * speaks it. `whisper` and `shout` take it the same way (ruling 36).
 *
 * Composition-narrowing + outcome reporting; prose lives in the mixin sugar.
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

interface SayModel extends CommandModel {
  message: string;
  /** From `say.yaml`'s `--to <target>` option (type: object). */
  target?: MqlOneResult;
  /** From `say.yaml`'s `--in <language>` option: a language's handle. */
  language?: string;
}

export default class SayController extends CommandController<SayModel> {
  async execute(model: SayModel, context: CommandContext): Promise<void> {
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
    const out = speaker.say(model.message, target, language);
    if (out.ok) return;
    if (out.reason === 'language-not-spoken') return this.refuse(context, out);
    return this.refuse(context, 'act.deed', out.line, out.reason);
  }
}
