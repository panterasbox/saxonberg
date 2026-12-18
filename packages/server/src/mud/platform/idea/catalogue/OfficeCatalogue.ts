/**
 * OfficeCatalogue — the singleton that serves the `office` documents: every
 * office under any body, one row each at `<body>/offices/<key>` — the
 * Compact's at `/compact/offices/<key>` (paths D10) — citing the provision
 * that creates it (archive plan D50). What an office IS:
 * `lib/governance/Office.ts`.
 *
 * ⭐ WHAT SEATS EXIST — and nothing else. Who holds them, the vacancy walk
 * and the roster's order are `OfficeRegistry`'s, which is this catalogue's
 * only reader (every other office read goes through `CompactApi` to the
 * registry). Loaded on use, through the base class's `ensure` / `all`.
 * Creating an office is a legislative act, so the rows are the law's — no
 * code table lists the seats.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import {
  Office,
  OFFICE_BRANCHES,
  OFFICE_ORIGINS,
  type OfficeBranch,
  type OfficeOrigin,
} from '../../../lib/governance/Office';

/** Where the Compact's office rows live; the leaf is the office's key. */
const OFFICES = '/compact/offices';

/** The folder every body's office rows sit in (`<body>/offices/<key>`). */
const OFFICES_FOLDER = 'offices';

/** A key a person may type: a slug, never a path. */
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Is `path` where an office row may lie — a key under some body's `offices/` folder? */
function isOfficePath(path: string): boolean {
  const parts = path.split('/');
  return parts.length >= 3 && parts[parts.length - 2] === OFFICES_FOLDER && KEY.test(parts[parts.length - 1] ?? '');
}

export default class OfficeCatalogue extends DocumentCatalogue<Office> {
  /** A reference catalogue everyone reads (the roll of offices is public). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'office';

  /**
   * The path an office reference names, or null for anything that is
   * neither: a path (`/guild/moderators/offices/clerk`) as it stands, a key
   * the Compact's (`archivist` → `/compact/offices/archivist`) — so every
   * caller that names a Compact office by its key keeps doing so.
   */
  public static pathOf(ref: string): string | null {
    const k = (ref ?? '').trim();
    if (k.startsWith('/')) return isOfficePath(k) ? k : null;
    return KEY.test(k) ? `${OFFICES}/${k}` : null;
  }

  /** Validate an office row at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Office {
    const key = path.slice(path.lastIndexOf('/') + 1);
    if (!isOfficePath(path)) throw new Error(`office '${path}': an office lies at <body>/offices/<key>`);
    const { name, branch, origin, appointedBy, createdBy, keeps, electedIn } = data;
    if (typeof name !== 'string' || name.trim() === '') throw new Error(`office '${path}': no name`);
    if (!OFFICE_BRANCHES.includes(branch as OfficeBranch)) {
      throw new Error(`office '${path}': branch '${String(branch)}' is not one of ${OFFICE_BRANCHES.join('|')}`);
    }
    if (!OFFICE_ORIGINS.includes(origin as OfficeOrigin)) {
      throw new Error(`office '${path}': origin '${String(origin)}' is not one of ${OFFICE_ORIGINS.join('|')}`);
    }
    // An office key, or a list of them — any one of whose holders seats it
    // (the Sergeant at Arms, seated by the Speakers: standing plan R-G1).
    // ⭐ Each names an office WITHIN THE SAME BODY (`<body>/offices/<key>`)
    // or a seat the body keeps, by its house key (paths D10): no body's
    // office is seated from another body.
    const appointers = appointedBy === undefined ? [] : Array.isArray(appointedBy) ? appointedBy : [appointedBy];
    if (appointedBy !== undefined && (appointers.length === 0 || !appointers.every((k) => typeof k === 'string' && KEY.test(k)))) {
      throw new Error(`office '${path}': appointedBy '${String(appointedBy)}' is not an office key or a list of them`);
    }
    if (typeof createdBy !== 'string' || !createdBy.includes('/')) {
      throw new Error(`office '${path}': createdBy must cite a provision (<leaf>/<id>)`);
    }
    if (keeps !== undefined && (!Array.isArray(keeps) || !keeps.every((k) => k === 'fund' || k === 'make' || k === 'play'))) {
      throw new Error(`office '${path}': keeps must list chambers (fund · make · play)`);
    }
    // ⭐ D213: the body whose vote seats it — an absolute path, and only on an elected seat.
    if (electedIn !== undefined) {
      if (typeof electedIn !== 'string' || !electedIn.startsWith('/') || electedIn.length < 2) {
        throw new Error(`office '${path}': electedIn must name the path of the body that elects it`);
      }
      if (appointedBy !== undefined) throw new Error(`office '${path}': an appointed office is elected in no body`);
    }
    return new Office(
      key,
      name,
      branch as OfficeBranch,
      origin as OfficeOrigin,
      appointers as string[],
      createdBy,
      (keeps as string[] | undefined) ?? [],
      (electedIn as string | undefined)?.replace(/\/+$/, '') ?? null,
      path,
    );
  }
}
