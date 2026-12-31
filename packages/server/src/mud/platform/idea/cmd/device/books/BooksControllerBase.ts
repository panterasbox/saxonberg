/**
 * BooksControllerBase — what the `books` verb's subcommands share: the Books app
 * on the asker's own line, and the one way an act on its list is said. The app
 * keeps the list and decides every act; each line is its reason's row, told to
 * the asker and nobody else.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { MixinApi } from '../../../../../api/mixin';
import { GrammarApi } from '../../../../../api/grammar';
import type { AetherHosted } from '../../../../../lib/augmentation/AetherHosted';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import BooksApp, { type BooksAnswer } from '../../../BooksApp';

export interface BooksModel extends CommandModel {
  /** The text an act is done to, as typed. */
  title?: string;
}

export abstract class BooksControllerBase<M extends CommandModel = BooksModel> extends CommandController<M> {
  /** The asker's Books, or null once they have been told how to get it back. */
  protected booksFor(context: CommandContext): BooksApp | null {
    const giver = context.commandGiver;
    const app = MixinApi.isHasLine(giver)
      ? giver.getHostedApp((a): a is Stuff & AetherHosted & BooksApp => a instanceof BooksApp)
      : null;
    if (app === null) this.refuse(context, { ok: false, reason: 'no-books-app' });
    return app;
  }

  /** What was done, in its row's words, or why not. */
  protected async done(context: CommandContext, answer: BooksAnswer, reason: string): Promise<void> {
    if (!answer.ok) return this.refuse(context, answer);
    const { title } = answer;
    return this.sayRows(context, [{ reason, facts: { title, named: GrammarApi.midSentence(title) } }]);
  }
}
