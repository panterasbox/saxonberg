/**
 * BooksDropController — `books drop <title>`: take one off your phone, and forget the place.
 */

import { BooksControllerBase, type BooksModel } from './BooksControllerBase';
import type { CommandContext } from '../../../../../api/command';

export default class BooksDropController extends BooksControllerBase {
  async execute(model: BooksModel, context: CommandContext): Promise<void> {
    const app = this.booksFor(context);
    if (app === null) return;
    return this.done(context, await app.drop(model.title ?? ''), 'book-dropped');
  }
}
