/**
 * BooksFindController — `books find <words>`: the published texts those words
 * find, a line to each.
 */

import { BooksControllerBase } from './BooksControllerBase';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { StuffApi } from '../../../../../api/stuff';
import TextCatalogue from '../../../catalogue/TextCatalogue';

/** What serves the texts. */
const TEXT_CATALOGUE = '/platform/idea/catalogue/TextCatalogue';

interface BooksFindModel extends CommandModel {
  /** What to search for, as typed. */
  words: string;
}

export default class BooksFindController extends BooksControllerBase<BooksFindModel> {
  async execute(model: BooksFindModel, context: CommandContext): Promise<void> {
    const texts = StuffApi.singletonSync(TEXT_CATALOGUE, () => new TextCatalogue());
    const { typed, found, more } = await texts.search(model.words);
    if (found.length === 0) return this.sayRows(context, [{ reason: 'no-books-found', facts: { words: typed } }]);
    return this.sayRows(context, [
      ...found.map(({ title, genre, pages }) => ({
        reason: 'book-found',
        facts: { title, genre, pages: `${pages.toLocaleString('en-US')} ${pages === 1 ? 'page' : 'pages'}` },
      })),
      ...(more === null ? [] : [{ reason: 'and-more', facts: { count: more } }]),
    ]);
  }
}
