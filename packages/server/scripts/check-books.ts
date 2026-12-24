/**
 * check-books — the books' export agrees with the journal (front-page
 * plan D23; requirements drive step 17).
 *
 * WHY: the front page's Fund line reads `packages/server/books.json`, and the
 * books are written ONLY by merging the journal under code review
 * (requirements § Costs and who may). A hand-edited export would put a
 * figure on the page that no reviewed journal line says — so the export
 * is regenerated in memory from `books/saxonberg.beancount` and must be
 * byte-identical. The journal must also parse: a line outside the subset
 * `gen-books` reads fails here, by line number, before it can ship.
 *
 * No Python in CI or on the box: `bean-check` is the owner's local tool
 * (the `books` skill runs it when installed); this is the gate.
 */

import { readFileSync } from 'fs';
import { EXPORT, JOURNAL, emitBooks, parseJournal } from './gen-books';

/** The problems with an export against its journal: empty when they agree. */
export function checkBooks(journal: string, exported: string | null): string[] {
  let expected: string;
  try {
    expected = emitBooks(parseJournal(journal));
  } catch (err) {
    return [(err as Error).message];
  }
  if (exported === null) return ['packages/server/books.json is missing — run `pnpm gen:books`'];
  if (exported !== expected) {
    return ['packages/server/books.json does not match books/saxonberg.beancount — it is generated; edit the journal and run `pnpm gen:books`'];
  }
  return [];
}

function main(): void {
  let exported: string | null = null;
  try {
    exported = readFileSync(EXPORT, 'utf-8');
  } catch {
    exported = null; // reported below as missing
  }
  const problems = checkBooks(readFileSync(JOURNAL, 'utf-8'), exported);
  for (const p of problems) console.error(`lint:books: ${p}`);
  if (problems.length > 0) process.exitCode = 1;
  else console.info('lint:books: ok — the export matches the journal');
}

if (process.argv[1]?.includes('check-books')) main();
