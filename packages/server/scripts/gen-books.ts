/**
 * gen-books — the Compact's books, projected into what the game reads
 * (front-page plan D22–D24).
 *
 * Reads the authored journal `books/saxonberg.beancount` (repo root) and
 * writes `packages/server/books.json`, which is **never** edited by hand. The
 * running game reads the JSON once (`BooksProjection`); a merged journal
 * reaches it by the restart every root-level change is (`DeployNeed`'s
 * fail-closed row).
 *
 * ## Why TypeScript and not beancount
 *
 * The journal is real beancount — `bean-check` and Fava read it on the
 * owner's machine — but neither CI nor the box carries Python. So this
 * parses the SUBSET the journal uses and refuses anything else by line
 * number, rather than guessing at it:
 *
 *   - blank lines and `;` comments;
 *   - `YYYY-MM-DD open <Account> [USD]`;
 *   - a transaction `YYYY-MM-DD * ["payee"] "narration"` with two or more
 *     postings, each `  <Account>  <amount> USD` — every amount explicit,
 *     at most two decimals, the postings summing to zero;
 *   - `YYYY-MM-DD custom "estimate" "YYYY-MM" <amount> USD` — a month's
 *     estimated running costs, until it is booked;
 *   - `YYYY-MM-DD custom "booked" "YYYY-MM"` — the month is closed: its
 *     booked expenses are its running costs.
 *
 * An account is used only on or after the date it was opened. A month has
 * at most one estimate and at most one booking.
 *
 * ## What it writes, per month
 *
 *   - `costsCents`   — Σ `Expenses:*` (whoever paid);
 *   - `supportCents` — −Σ `Income:Support:*` (money from other people;
 *                      `Equity:Founder` is never support);
 *   - `estimateCents` — the month's estimate, or null;
 *   - `booked`       — whether the month is closed.
 *
 * Usage:
 *   pnpm gen:books            # write packages/server/books.json
 *   pnpm lint:books           # exit non-zero if it would change (check-books)
 */

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');

/** The authored journal. */
export const JOURNAL = join(repoRoot, 'books', 'saxonberg.beancount');
/**
 * The generated export the game reads — inside `packages/`, because that is
 * the root the game's resource reader is sandboxed to (D45); beside
 * `src/` and `dist/` alike, so both builds reach it by one relative path.
 */
export const EXPORT = join(repoRoot, 'packages', 'server', 'books.json');

/** The export's do-not-edit banner (a key, since JSON has no comments). */
export const BANNER =
  'GENERATED FILE — DO NOT EDIT. `pnpm gen:books` writes it from books/saxonberg.beancount; `pnpm lint:books` fails when they disagree.';

/** One month of the books, as the export writes it. */
export interface BooksMonthEntry {
  costsCents: number;
  supportCents: number;
  estimateCents: number | null;
  booked: boolean;
}

/** The export's shape. */
export interface BooksExport {
  _generated: string;
  months: Record<string, BooksMonthEntry>;
}

/** A journal line the subset refuses: the line number and why. */
export class BooksJournalError extends Error {
  constructor(
    public readonly line: number,
    reason: string,
  ) {
    super(`books/saxonberg.beancount:${line}: ${reason}`);
    this.name = 'BooksJournalError';
  }
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ACCOUNT = /^(Assets|Liabilities|Equity|Income|Expenses)(:[A-Z][A-Za-z0-9-]*)+$/;
const AMOUNT = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

/** A valid calendar date, else the refusal. */
function dateOf(text: string, line: number): string {
  const m = DATE.exec(text);
  if (!m) throw new BooksJournalError(line, `"${text}" is not a date (YYYY-MM-DD)`);
  const d = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text) {
    throw new BooksJournalError(line, `"${text}" is not a calendar date`);
  }
  return text;
}

/** An amount in whole cents, else the refusal. */
function centsOf(amount: string, currency: string | undefined, line: number): number {
  const m = AMOUNT.exec(amount);
  if (!m) throw new BooksJournalError(line, `"${amount}" is not an amount (at most two decimals)`);
  if (currency !== 'USD') throw new BooksJournalError(line, `the books are kept in USD, not "${currency ?? ''}"`);
  const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
  return m[1] === '-' ? -cents : cents;
}

/**
 * Split a line into tokens: bare words and "quoted strings" (quotes kept).
 * A `;` outside a string ends the line (beancount's trailing comment).
 */
function tokens(text: string, line: number): string[] {
  const out: string[] = [];
  const re = /"([^"\\]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[2] !== undefined && m[2].startsWith(';')) break;
    if (m[2] !== undefined && m[2].includes('"')) throw new BooksJournalError(line, 'an unclosed quote');
    out.push(m[0]);
  }
  return out;
}

const quoted = (t: string | undefined): t is string => !!t && t.length >= 2 && t.startsWith('"') && t.endsWith('"');
const unquote = (t: string): string => t.slice(1, -1);

function entry(months: Map<string, BooksMonthEntry>, month: string): BooksMonthEntry {
  let e = months.get(month);
  if (!e) {
    e = { costsCents: 0, supportCents: 0, estimateCents: null, booked: false };
    months.set(month, e);
  }
  return e;
}

/**
 * ⭐ Parse the journal into the export's months. Throws
 * {@link BooksJournalError} at the first line outside the subset.
 */
export function parseJournal(text: string): BooksExport {
  const lines = text.split('\n');
  const opened = new Map<string, string>();
  const months = new Map<string, BooksMonthEntry>();
  const estimated = new Set<string>();
  const booked = new Set<string>();

  let i = 0;
  while (i < lines.length) {
    const n = i + 1;
    const raw = lines[i]!.replace(/\r$/, '');
    i += 1;
    const body = raw.trim();
    if (body === '' || body.startsWith(';')) continue;
    if (/^\s/.test(raw)) throw new BooksJournalError(n, 'an indented line outside a transaction');

    const t = tokens(body, n);
    const date = dateOf(t[0]!, n);
    const kind = t[1];

    if (kind === 'open') {
      const account = t[2];
      if (!account || !ACCOUNT.test(account)) throw new BooksJournalError(n, `"${account ?? ''}" is not an account name`);
      if (t.length > 4 || (t[3] !== undefined && t[3] !== 'USD')) {
        throw new BooksJournalError(n, 'an account opens in USD alone');
      }
      if (opened.has(account)) throw new BooksJournalError(n, `${account} is already open`);
      opened.set(account, date);
      continue;
    }

    if (kind === 'custom') {
      const what = t[2];
      if (!quoted(what)) throw new BooksJournalError(n, 'a custom line names "estimate" or "booked"');
      const month = t[3];
      if (!quoted(month) || !MONTH.test(unquote(month))) {
        throw new BooksJournalError(n, 'a custom line names its month as "YYYY-MM"');
      }
      const m = unquote(month);
      if (unquote(what) === 'estimate') {
        if (t.length !== 6) throw new BooksJournalError(n, 'an estimate is `custom "estimate" "YYYY-MM" <amount> USD`');
        if (estimated.has(m)) throw new BooksJournalError(n, `${m} already has an estimate — change that line`);
        const cents = centsOf(t[4]!, t[5], n);
        if (cents <= 0) throw new BooksJournalError(n, 'an estimate is more than nothing');
        estimated.add(m);
        entry(months, m).estimateCents = cents;
        continue;
      }
      if (unquote(what) === 'booked') {
        if (t.length !== 4) throw new BooksJournalError(n, 'a booking is `custom "booked" "YYYY-MM"`');
        if (booked.has(m)) throw new BooksJournalError(n, `${m} is already booked`);
        if (date.slice(0, 7) < m) throw new BooksJournalError(n, `${m} cannot be booked before it begins`);
        booked.add(m);
        entry(months, m).booked = true;
        continue;
      }
      throw new BooksJournalError(n, `custom ${what} is not a directive the books read ("estimate" or "booked")`);
    }

    if (kind === '*') {
      const rest = t.slice(2);
      if (rest.length < 1 || rest.length > 2 || !rest.every(quoted)) {
        throw new BooksJournalError(n, 'a transaction is `YYYY-MM-DD * ["payee"] "narration"` — no tags, links or flags but *');
      }
      const month = date.slice(0, 7);
      let sum = 0;
      let postings = 0;
      while (i < lines.length && /^\s+\S/.test(lines[i]!) && !lines[i]!.trim().startsWith(';')) {
        const pn = i + 1;
        const p = tokens(lines[i]!.trim(), pn);
        i += 1;
        const account = p[0]!;
        if (!ACCOUNT.test(account)) throw new BooksJournalError(pn, `"${account}" is not a posting (metadata is not read)`);
        const since = opened.get(account);
        if (since === undefined) throw new BooksJournalError(pn, `${account} is not open`);
        if (since > date) throw new BooksJournalError(pn, `${account} opens ${since}, after this transaction`);
        if (p.length !== 3) throw new BooksJournalError(pn, 'every posting states its amount: `<Account> <amount> USD`');
        const cents = centsOf(p[1]!, p[2], pn);
        sum += cents;
        postings += 1;
        const e = entry(months, month);
        if (account.startsWith('Expenses:')) e.costsCents += cents;
        if (account.startsWith('Income:Support:')) e.supportCents -= cents;
      }
      if (postings < 2) throw new BooksJournalError(n, 'a transaction has two postings or more');
      if (sum !== 0) throw new BooksJournalError(n, `the postings do not balance (off by ${(sum / 100).toFixed(2)} USD)`);
      continue;
    }

    throw new BooksJournalError(n, `"${kind ?? ''}" is not a line the books read (open, *, custom)`);
  }

  const sorted: Record<string, BooksMonthEntry> = {};
  for (const m of [...months.keys()].sort()) sorted[m] = months.get(m)!;
  return { _generated: BANNER, months: sorted };
}

/** The export's exact text (stable key order, trailing newline). */
export function emitBooks(books: BooksExport): string {
  return `${JSON.stringify(books, null, 2)}\n`;
}

function main(): void {
  const out = emitBooks(parseJournal(readFileSync(JOURNAL, 'utf-8')));
  let current: string | null = null;
  try {
    current = readFileSync(EXPORT, 'utf-8');
  } catch {
    current = null; // no export yet: this run writes the first
  }
  if (current === out) {
    console.info('gen-books: ok — packages/server/books.json is current');
    return;
  }
  writeFileSync(EXPORT, out, 'utf-8');
  console.info('gen-books: wrote packages/server/books.json');
}

if (process.argv[1]?.includes('gen-books')) main();
