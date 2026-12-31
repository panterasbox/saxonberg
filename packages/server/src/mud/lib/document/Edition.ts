/**
 * Edition — the frozen rung of a document.
 *
 * ⭐ **The Document is the source of truth; paper is one way of showing
 * it.** A screen shows a document live; a printed sheet shows what the
 * document said on the day it was run. That day's text is an **edition**:
 * a `kind: 'edition'` document at `<source>/editions/<hash of the pages>`,
 * minted by `DocumentApi.freezeEdition` and read by every sheet bound to
 * it. Five hundred copies are one record; a second run of the same text
 * finds the same edition.
 *
 * This file is the vocabulary the transport and its readers share — the
 * request a printing makes, the pages a document renders to, and what an
 * edition can teach the person who reads it.
 */

import type { FrozenTextHead, TextTurn } from './Text';

/** The directory an edition lives under, inside its source's own branch. */
export const EDITIONS_DIR = 'editions';

/**
 * What reading a page can teach — today, *known-of* a recipe (the
 * menu's rung: reading tells you a thing exists; making it is the deed).
 */
export interface EditionTeaching {
  recipeId: string;
  name: string;
}

/** A document rendered as pages — what a sheet, a book or a screen shows. */
export interface DocumentPages {
  /** A short title: a headline, a recipe's name, a book's label. */
  title: string;
  /** The pages, in order; never empty. */
  pages: string[];
  /** What reading these pages teaches (a recipe's known-of). */
  teaches?: EditionTeaching[];
  /**
   * The language the words are in, by its path; absent for the common tongue.
   * ⭐ Whoever shows `pages` to a person asks whether they know it first.
   */
  language?: string;
}

/** One line of a diff: kept (`' '`), removed (`'-'`) or added (`'+'`). */
export interface DocumentDiffLine {
  op: ' ' | '-' | '+';
  text: string;
}

/**
 * A text read as paper beside the document it would replace
 * (`DocumentApi.diffOf`, floor D9): its own lines, and the line diff from
 * the document's into it. `against` is the replaced document's title, or
 * null when there is none (a new law).
 */
export interface DocumentDiff {
  against: string | null;
  text: string[];
  lines: DocumentDiffLine[];
}

/** What a printing asks `DocumentApi.freezeEdition` to freeze. */
export interface EditionRequest {
  /** The document (or register prefix) this edition was printed from. */
  source: string;
  /** The text AS SET — the forme's set text, misprints and all. */
  pages: string[];
  title?: string;
  teaches?: EditionTeaching[];
  /** The language of the words ({@link DocumentPages.language}). */
  language?: string;
  /** A paper that stops meaning anything after a date (a ticket's day). */
  validUntilS?: number;
  /** A text's own map, one turn per entry of `pages` ({@link TextLayout.frozen}). */
  turns?: TextTurn[];
  head?: FrozenTextHead;
}

/** A frozen edition, as stored. */
export interface EditionData extends DocumentPages {
  source: string;
  hash: string;
  /** When it was printed, in game seconds. */
  frozenAtS: number;
  validUntilS?: number;
  /**
   * What a printed TEXT keeps besides its pages: its turns (each part's place,
   * pages and lines) and its head. An edition of anything else has neither.
   */
  turns?: TextTurn[];
  head?: FrozenTextHead;
}
