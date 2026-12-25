/**
 * WhisperController — quiet, short-reach acoustic speech.
 *
 * Delegates to `VocalMixin.whisper(text, target?)` which fires a Scene
 * at `speech.quiet` with a low `meta.acousticDb` (30) so the
 * sound walk drops the frame after a short reach. Whisper is implicitly
 * directed — `target` is required by `whisper.yaml`.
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

interface WhisperModel extends CommandModel {
  message: string;
  /** From `whisper.yaml`'s required `target` (type: object). */
  target: MqlOneResult;
  /** From `whisper.yaml`'s `--in <language>` option: a language's handle. */
  language?: string;
}

export default class WhisperController extends CommandController<WhisperModel> {
  async execute(model: WhisperModel, context: CommandContext): Promise<void> {
    const speaker = context.commandGiver;
    if (!MixinApi.isVocal(speaker)) {
      MessageApi.scene(speaker)
        .topic('speech.quiet')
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
    const out = speaker.whisper(model.message, target, language);
    if (out.ok) return;
    if (out.reason === 'language-not-spoken') return this.refuse(context, out);
    return this.refuse(context, 'act.deed', out.line, out.reason);
  }
}
