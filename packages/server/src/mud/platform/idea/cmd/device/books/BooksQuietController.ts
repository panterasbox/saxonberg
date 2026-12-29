/**
 * BooksQuietController — `books quiet <title> [--off]`: keep one, but stop its
 * references in your chronicle, or let them start again.
 */

import { BooksControllerBase, type BooksModel } from './BooksControllerBase';
import type { CommandContext } from '../../../../../api/command';

interface BooksQuietModel extends BooksModel {
  /** `--off`: it is quiet no longer. */
  off?: boolean;
}

export default class BooksQuietController extends BooksControllerBase<BooksQuietModel> {
  async execute(model: BooksQuietModel, context: CommandContext): Promise<void> {
    const app = this.booksFor(context);
    if (app === null) return;
    const on = model.off === true;
    return this.done(context, await app.quiet(model.title ?? '', on), on ? 'book-heard' : 'book-quieted');
  }
}
