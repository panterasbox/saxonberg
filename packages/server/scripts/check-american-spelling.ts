/**
 * check-american-spelling — ⭐ **the repository is written in American
 * English**, names and paths included (owner: *"we speak american here"*).
 *
 * The sweep of 2026-12-31 renamed about 17,000 British spellings. This keeps
 * them out: it reads every tracked text file and every path for the left
 * column of `tools/american-spelling/words.txt`, the same list the sweep's
 * `rename.py` reads. A word is one word of an identifier, a path or a
 * sentence, in any case: `mouldKind` and `MOULD_KIND` are caught and
 * `Greywater` is not.
 *
 * ## What is not in the list, on purpose (owner, 2026-12-31)
 *
 *   - `catalogue`; and `programme`, the row a home is stamped from, spelled
 *     apart from the stream's `program`;
 *   - spellings Americans use too: aether, marshaller, cancelled, ochre,
 *     omelette, burnt, towards, backwards;
 *   - `draught`, which one swap cannot settle: a potion is a draught, moving
 *     air is a draft and a fire's control is its damper. (`storey` is refused,
 *     but `rename.py` leaves it to a person: `level` in code, "two-story" in
 *     prose.)
 *
 * The title of somebody else's work keeps its own spelling: the quoted lines
 * at the foot of the list.
 *
 * ⚠ What it cannot see: a British spelling nobody listed. Add the pair to
 * the list; that is the whole fix.
 *
 * Self-enrolls: `lint:family` derives its roster from package.json.
 */

import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const LIST = 'tools/american-spelling/words.txt';

/** The files that hold the British words as data. */
const HOLDS_THE_LIST = /^(tools\/american-spelling\/|packages\/server\/scripts\/(__tests__\/)?check-american-spelling\.)/;
/** Other people's text: a lockfile's package names, a license. */
const NOT_OURS = /(^|\/)(pnpm-lock\.yaml|LICENSE[^/]*)$/;
/** Proper nouns that share a spelling with a listed word. */
const PROPER = new Set(['Tyre', 'Louvre']);
const WORD = /[A-Z]?[a-z]+|[A-Z]+(?![a-z])/g;

/** The list's pairs, British → American. */
export class Spelling {
  static pairsIn(text: string): Map<string, string> {
    const pairs = new Map<string, string>();
    for (const line of text.split('\n')) {
      const m = /^([a-z]+) ([a-z]+)$/.exec(line.trim());
      if (m) pairs.set(m[1]!, m[2]!);
    }
    return pairs;
  }

  /** The titles of other people's works, one quoted line each. */
  static titlesIn(text: string): string[] {
    return [...text.matchAll(/^"(.+)"$/gm)].map((m) => m[1]!);
  }

  /** The listed words in a line, as written, each with its American form. */
  static britishIn(
    line: string,
    pairs: ReadonlyMap<string, string>,
    titles: readonly string[] = [],
  ): Array<{ word: string; say: string }> {
    const found: Array<{ word: string; say: string }> = [];
    const ours = titles.reduce((rest, title) => rest.replaceAll(title, ' '), line);
    for (const [word] of ours.matchAll(WORD)) {
      const say = pairs.get(word.toLowerCase());
      if (say !== undefined && !PROPER.has(word)) found.push({ word, say });
    }
    return found;
  }

  static ours(path: string): boolean {
    return !HOLDS_THE_LIST.test(path) && !NOT_OURS.test(path);
  }
}

function git(args: string[], input?: string): string {
  try {
    return execFileSync('git', args, { cwd: REPO_ROOT, input, encoding: 'utf8', maxBuffer: 1 << 28 });
  } catch (err) {
    // `git grep` answers 1 when nothing matches; anything else is a gate that read nothing.
    if ((err as { status?: number }).status === 1) return '';
    throw err;
  }
}

function main(): void {
  const list = readFileSync(join(REPO_ROOT, LIST), 'utf8');
  const pairs = Spelling.pairsIn(list);
  const titles = Spelling.titlesIn(list);
  const paths = git(['ls-files']).split('\n').filter(Boolean);
  if (pairs.size === 0 || paths.length === 0) {
    console.error(`check-american-spelling: read ${pairs.size} pair(s) and ${paths.length} path(s) — a gate that reads nothing fails`);
    process.exit(1);
  }
  const problems: string[] = [];
  for (const path of paths.filter((p) => Spelling.ours(p))) {
    for (const { word, say } of Spelling.britishIn(path, pairs)) problems.push(`${path}: the path says '${word}' — ${say}`);
  }
  // git finds the lines; the word rule decides.
  const hits = git(['grep', '-nIiF', '-f', '-'], [...pairs.keys()].join('\n') + '\n');
  // The list itself always matches, so no hit at all means nothing was read.
  if (hits === '') {
    console.error('check-american-spelling: git grep read nothing — a gate that reads nothing fails');
    process.exit(1);
  }
  for (const hit of hits.split('\n')) {
    const m = /^(.+?):(\d+):(.*)$/.exec(hit);
    if (!m || !Spelling.ours(m[1]!)) continue;
    for (const { word, say } of Spelling.britishIn(m[3]!, pairs, titles)) problems.push(`${m[1]}:${m[2]}: '${word}' — ${say}`);
  }
  if (problems.length === 0) {
    console.log(`check-american-spelling: ${paths.length} files, none of ${pairs.size} British spellings ✔`);
    process.exit(0);
  }
  console.error(`check-american-spelling: ${problems.length} British spelling(s):\n`);
  for (const p of problems.slice(0, 60)) console.error(`  ${p}`);
  if (problems.length > 60) console.error(`  … and ${problems.length - 60} more`);
  console.error('\nWrite the American form. `python3 tools/american-spelling/rename.py` fixes a whole branch.');
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
