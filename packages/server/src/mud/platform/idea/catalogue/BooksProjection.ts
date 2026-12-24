/**
 * BooksProjection — the Compact's books, as the running game reads them
 * (front-page plan D22–D24, D45): the one read of `packages/server/books.json`,
 * which `pnpm gen:books` writes from the authored journal at the repository
 * root, `books/saxonberg.beancount`, and `pnpm lint:books` holds to it. The
 * export sits inside `packages/` because that is the root the resource
 * reader is sandboxed to.
 *
 * ⭐ Read ONCE, on first use (P7): the first `AppApi.books` loads the file;
 * a merged journal arrives with the restart every root-level change is
 * (`DeployNeed`'s fail-closed row), so nothing here watches the file.
 *
 * ⚠ Absent or malformed → no month answers, and one diagnostic says so where
 * an author reads (`errors`): Fund's costs row is then absent, never a
 * guessed figure.
 *
 * Generated data, read by path — not an Idea with rows (P10): one file,
 * nothing in the game writes it. The `AuthorshipProjection` precedent.
 *
 * @internal read by AppLogic only.
 */

import type { FrontFundCosts } from '@saxonberg/types';
import { Idea } from '../../../lib/stuff/Idea';
import { SourceTreeApi } from '../../../api/source-tree';

/** One month as `gen-books` writes it. */
interface BooksMonth {
  costsCents: number;
  supportCents: number;
  estimateCents: number | null;
  booked: boolean;
}

/** The export, relative to this module: `packages/server/` (from `src/` and `dist/` alike). */
const EXPORT = '../../../../../books.json';

/** This singleton's path — where its diagnostic is filed. */
const SELF = '/platform/idea/catalogue/BooksProjection';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const cents = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** A month entry as the file writes it, or null when malformed. */
function monthOf(raw: unknown): BooksMonth | null {
  const m = raw as Partial<BooksMonth> | null;
  if (!m || typeof m !== 'object') return null;
  if (!cents(m.costsCents) || !cents(m.supportCents) || typeof m.booked !== 'boolean') return null;
  if (m.estimateCents !== null && !cents(m.estimateCents)) return null;
  return { costsCents: m.costsCents, supportCents: m.supportCents, estimateCents: m.estimateCents, booked: m.booked };
}

export default class BooksProjection extends Idea {
  /** `YYYY-MM` → the month; null until first read. */
  private months: Map<string, BooksMonth> | null = null;

  /**
   * ⭐ Fund's running costs at `nowMs` (D24): the last complete calendar
   * month (UTC) — booked → its booked expenses; else estimated → the
   * estimate, marked `estimated`; else null (the row is absent). Support is
   * that month's `Income:Support:*`, booked or not.
   */
  public costsAt(nowMs: number): FrontFundCosts | null {
    const now = new Date(nowMs);
    const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const month = `${last.getUTCFullYear()}-${String(last.getUTCMonth() + 1).padStart(2, '0')}`;
    const m = (this.months ?? this.load()).get(month);
    if (!m) return null;
    if (m.booked) return { month, costsCents: m.costsCents, supportCents: m.supportCents, estimated: false };
    if (m.estimateCents !== null) {
      return { month, costsCents: m.estimateCents, supportCents: m.supportCents, estimated: true };
    }
    return null;
  }

  /** Read the file (once). Absent or malformed → no months, and the diagnostic. */
  private load(): Map<string, BooksMonth> {
    const months = new Map<string, BooksMonth>();
    this.months = months;
    let file: { months?: unknown };
    try {
      file = SourceTreeApi.readJsonResource<{ months?: unknown }>(import.meta.url, EXPORT);
    } catch (err) {
      // @quiet not silent: the missing export is told where an author reads (`errors`)
      this.diagnose(`no books export (${(err as Error).message}) — run \`pnpm gen:books\`; until then Fund shows no running costs`);
      return months;
    }
    if (!file || typeof file.months !== 'object' || file.months === null || Array.isArray(file.months)) {
      this.diagnose('the books export is malformed (no `months`) — run `pnpm gen:books` again');
      return months;
    }
    for (const [key, raw] of Object.entries(file.months as Record<string, unknown>)) {
      const m = MONTH.test(key) ? monthOf(raw) : null;
      if (m) months.set(key, m);
      else this.diagnose(`the books export's month "${key}" is malformed and was not read — run \`pnpm gen:books\` again`);
    }
    return months;
  }

  /** One diagnostic, where an author reads them (`errors`); the console when there is no store. */
  private diagnose(message: string): void {
    void import('../../../api/diagnostics')
      .then(({ DiagnosticApi }) => DiagnosticApi.record({ path: SELF, severity: 'warning', message: `BooksProjection: ${message}` }))
      .catch((err: unknown) => console.warn(`BooksProjection: ${message}`, err));
  }
}
