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
 * through the one naming rule (`languageNamed`), refusing a word no row
 * answers to with the roster, and `say` decides whether the speaker
 * speaks it.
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
import { Refusal } from '../../../../../lib/errors';
import type { Language } from '../../../../../lib/culture/Language';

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
    let language: Language | undefined;
    if (model.language !== undefined) {
      const answer = await CultureApi.languages().languageNamed(model.language);
      if (answer.kind === 'none') {
        return this.refuse(context, new Refusal('no-such-language', {
          word: model.language.trim(),
          roster: answer.offered.join(', '),
        }));
      }
      const named = await this.named(context, answer, 'language', model.language);
      if (named === null) return;
      language = named;
    }
    const target = model.target?.stuff ?? undefined;
    const out = speaker.say(model.message, target, language);
    if (out.ok) return;
    if (out.reason === 'language-not-spoken') return this.refuse(context, out);
    return this.refuse(context, 'act.deed', out.line, out.reason);
  }
}
