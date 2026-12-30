/**
 * AuthorshipProjection — who wrote each pack row, as git says (standing
 * plan D28–D30): the running game's one read of
 * `packages/server/.generated/authorship.json`, which `pnpm
 * gen:authorship` writes at every update and image build (never
 * committed; the box has the history, the game does not run git).
 *
 * ⭐ Read ONCE, on first use (P7): the first `ProvenanceApi.sharesOf` or
 * `bindingsOf` — the week's close — loads the file; a new projection arrives with the
 * restart that follows every update. A row's entry is its identities (a
 * commit author's email, or an in-game `<playerId>@saxonberg.local`) and
 * each one's surviving lines; turning an email into a holder is
 * `ProvenanceLogic`'s (an account link), never this file's.
 *
 * ⚠ Absent or unreadable → no row has shares here, and one diagnostic says
 * so where an author reads (`errors`): a box that skipped the generator
 * pays content by the authoring ledger alone, and says it does.
 *
 * Generated data, read by path — not an Idea with rows (P10): there is one
 * file and nothing writes it in the game.
 *
 * @internal read by ProvenanceLogic only.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { SourceTreeApi } from '../../../api/source-tree';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** One identity's surviving lines in a row (the generator's shape). */
export interface AuthorshipRowShare {
  id: string;
  lines: number;
}

/**
 * One binding of a clause of law, as the generator wrote it (W8): who
 * wrote the bound member (identities and surviving lines) and whether a
 * passing test of its clause ran it at its current code and test.
 */
export interface AuthorshipBinding {
  /** The key the gate notes: `<clause>#<member>`. */
  binding: string;
  /** `<Class>.<member>`. */
  member: string;
  /** How much of the clause it implements beside the clause's other bindings (null: equal). */
  coverage: number | null;
  verified: boolean;
  /** The last commit to touch the binding or its test, when verified. */
  verifiedAt: string | null;
  /** The clause test that verified it. */
  test: string | null;
  shares: AuthorshipRowShare[];
}

/** The file, as `gen-authorship.ts` writes it. */
interface ProjectionFile {
  commit?: unknown;
  rows?: unknown;
  bindings?: unknown;
}

/** The projection, relative to this module: `packages/server/.generated/`. */
const PROJECTION = '../../../../../.generated/authorship.json';

/** This singleton's path — where its diagnostic is filed. */
const SELF = '/platform/idea/catalogue/AuthorshipProjection';

/** An identity's lines, as the file writes them, or null when malformed. */
function shareOf(s: unknown): AuthorshipRowShare | null {
  const x = s as AuthorshipRowShare | null;
  return x && typeof x.id === 'string' && x.id !== '' && typeof x.lines === 'number' && x.lines > 0
    ? { id: x.id.toLowerCase(), lines: x.lines }
    : null;
}

/** The file's `bindings` read whole: a malformed entry is passed over (it earns nothing). */
function bindingsFrom(raw: unknown): Map<string, AuthorshipBinding[]> {
  const out = new Map<string, AuthorshipBinding[]>();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [clause, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const kept: AuthorshipBinding[] = [];
    for (const b of list as Array<Partial<AuthorshipBinding> | null>) {
      if (!b || typeof b.binding !== 'string' || typeof b.member !== 'string' || !Array.isArray(b.shares)) continue;
      kept.push({
        binding: b.binding,
        member: b.member,
        coverage: typeof b.coverage === 'number' && b.coverage > 0 ? b.coverage : null,
        verified: b.verified === true,
        verifiedAt: typeof b.verifiedAt === 'string' ? b.verifiedAt : null,
        test: typeof b.test === 'string' ? b.test : null,
        shares: b.shares.map(shareOf).filter((s): s is AuthorshipRowShare => s !== null),
      });
    }
    if (kept.length > 0) out.set(clause, kept);
  }
  return out;
}

export default class AuthorshipProjection extends Idea {
  /** Who wrote what, read once from a generated file; nothing in the game writes it. */
  static boundaryRole: BoundaryRole = 'commons';

  /** Template path → its identities; null until first read. */
  private rows: Map<string, AuthorshipRowShare[]> | null = null;

  /** Clause citation → the code bound to it (read with the rows). */
  private bindings: Map<string, AuthorshipBinding[]> = new Map();

  /** The commit the projection was read at ('' when there is none). */
  private readAt = '';

  /**
   * A row's identities and their lines, most first — or null when the
   * projection names no row at `path` (unauthored in git, not a pack row,
   * or no projection on this box).
   */
  public rowOf(path: string): AuthorshipRowShare[] | null {
    const rows = this.rows ?? this.load();
    const found = rows.get(path);
    return found ? found.map((s) => ({ ...s })) : null;
  }

  /**
   * ⭐ The code bound to a clause of law (`money-act/2.1`), and who wrote it
   * — every binding the projection carries, verified or not (the reader
   * decides what an unverified one earns: nothing). Empty when the clause
   * is bound nowhere, or this box has no projection.
   */
  public bindingsOf(clause: string): AuthorshipBinding[] {
    if (this.rows === null) this.load();
    return (this.bindings.get(clause) ?? []).map((b) => ({ ...b, shares: b.shares.map((s) => ({ ...s })) }));
  }

  /** The commit the projection was read at, or null when this box has none. */
  public commit(): string | null {
    if (this.rows === null) this.load();
    return this.readAt || null;
  }

  /** Read the file (once). Absent or malformed → no rows, and the diagnostic. */
  private load(): Map<string, AuthorshipRowShare[]> {
    const rows = new Map<string, AuthorshipRowShare[]>();
    this.rows = rows;
    let file: ProjectionFile;
    try {
      file = SourceTreeApi.readJsonResource<ProjectionFile>(import.meta.url, PROJECTION);
    } catch (err) {
      // @quiet not silent: the missing projection is told where an author reads (`errors`)
      this.diagnose(`no authorship projection (${(err as Error).message}) — run \`pnpm gen:authorship\`; until then pack rows are credited by the in-game authoring record alone`);
      return rows;
    }
    if (!file || typeof file.rows !== 'object' || file.rows === null || Array.isArray(file.rows)) {
      this.diagnose('the authorship projection is malformed (no `rows`) — run `pnpm gen:authorship` again');
      return rows;
    }
    this.readAt = typeof file.commit === 'string' ? file.commit : '';
    for (const [path, list] of Object.entries(file.rows as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const shares = list.filter(
        (s): s is AuthorshipRowShare =>
          !!s && typeof (s as AuthorshipRowShare).id === 'string' && (s as AuthorshipRowShare).id !== '' &&
          typeof (s as AuthorshipRowShare).lines === 'number' && (s as AuthorshipRowShare).lines > 0,
      );
      if (shares.length > 0) rows.set(path, shares.map((s) => ({ id: s.id.toLowerCase(), lines: s.lines })));
    }
    this.bindings = bindingsFrom(file.bindings);
    return rows;
  }

  /** One diagnostic, where an author reads them (`errors`); the console when there is no store. */
  private diagnose(message: string): void {
    void import('../../../api/diagnostics')
      .then(({ DiagnosticApi }) => DiagnosticApi.record({ path: SELF, severity: 'warning', message: `AuthorshipProjection: ${message}` }))
      .catch((err: unknown) => console.warn(`AuthorshipProjection: ${message}`, err));
  }
}
