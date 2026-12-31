/**
 * BooksKeepController — `books keep <title>`: put a published text on your phone.
 */

import { BooksControllerBase, type BooksModel } from './BooksControllerBase';
import type { CommandContext } from '../../../../../api/command';

export default class BooksKeepController extends BooksControllerBase {
  async execute(model: BooksModel, context: CommandContext): Promise<void> {
    const app = this.booksFor(context);
    if (app === null) return;
    return this.done(context, await app.keep(model.title ?? ''), 'book-kept');
  }
}
