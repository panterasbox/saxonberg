/**
 * BooksListController — bare `books`: what is on your phone and your place in
 * each, on one line, and a line for each that nobody publishes any more.
 */

import { BooksControllerBase, type BooksModel } from './BooksControllerBase';
import type { CommandContext } from '../../../../../api/command';
import { GrammarApi } from '../../../../../api/grammar';

export default class BooksListController extends BooksControllerBase {
  async execute(_model: BooksModel, context: CommandContext): Promise<void> {
    const kept = await this.booksFor(context)?.kept();
    if (kept === undefined) return;
    if (kept.length === 0) return this.sayRows(context, [{ reason: 'no-books', facts: {} }]);
    const here = kept.filter((k) => !k.gone);
    const books = here.map((k) => `${GrammarApi.midSentence(k.title)}, ${k.place === null ? 'not started' : `at ${k.place}`}`);
    return this.sayRows(context, [
      ...(here.length > 0 ? [{ reason: 'books-kept', facts: { books: books.join(' · ') } }] : []),
      ...kept.filter((k) => k.gone).map((k) => ({ reason: 'text-gone', facts: { title: k.title } })),
    ]);
  }
}
