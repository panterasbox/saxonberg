/**
 * SingletonBook — ⭐ **a house's one copy of a book, that puts itself on a shelf
 * somebody else built.**
 *
 * The books a shelf is stocked with are its `props:`, laid out by the row that
 * stands the shelf. A book that comes from anywhere else — a faith's scripture,
 * on the shelf of an inn that has never heard of the faith — cannot be named
 * there: the shelf's pack would then need the book's. So the book names the
 * shelf (`seatIn:`), as a terminal names its room, and is loaded with the place
 * the shelf stands in.
 *
 * `SingletonMixin(FixtureMixin(Book))`:
 * - **`Book`** — any printed book: nothing about reading it changes.
 * - **`FixtureMixin`** — it seats itself.
 * - **`SingletonMixin`** — one row is one copy, so the shelf's record giving it
 *   back and the place loading what belongs to it mean the same book.
 *
 * It keeps no record of its own: a thing rides its container, and the shelf
 * keeps it open where its readers left it.
 */

import Book from './Book';
import { SingletonMixin } from '../../lib/stuff/Singleton';
import { FixtureMixin } from '../../lib/stuff/Fixture';
import type { FieldMeta } from '../../lib/mixin';

export default class SingletonBook extends SingletonMixin(FixtureMixin(Book)) {
  static fieldMeta: FieldMeta = {};
}
