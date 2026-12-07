/**
 * OfficeCatalogue — the singleton that serves the `office` documents: every
 * seat of the Compact, one row each at `/compact/offices/<key>`, citing the
 * provision that creates it (archive plan D50). What an office IS:
 * `lib/governance/Office.ts`. Reached through `CompactApi.office` /
 * `CompactApi.offices` and by `OfficeRegistry`.
 *
 * ⭐ Loaded on use: a seat is read the first time something asks for it and
 * kept; the roster reads them all. Creating an office is a legislative act,
 * so the rows are the law's — no code table lists the seats.
 */

import { DocumentCatalogue } from '../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../lib/security/BoundaryRole';
import {
  Office,
  OFFICE_BRANCHES,
  OFFICE_ORIGINS,
  type OfficeBranch,
  type OfficeOrigin,
} from '../../lib/governance/Office';

/** The one seat that leads the roster. */
const PRIME_MINISTER = 'prime-minister';

/** Where the office rows live; the leaf is the office's key. */
const OFFICES = '/compact/offices';

/** A key a person may type: a slug, never a path. */
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Every office row is resident (the whole kind was read once; `forget` clears it). */
let whole = false;

export default class OfficeCatalogue extends DocumentCatalogue<Office> {
  /** A reference catalogue everyone reads (the roll of offices is public). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'office';

  /** The path of the office keyed `key`, or null for anything that is not a key. */
  public static pathOf(key: string): string | null {
    const k = (key ?? '').trim();
    return KEY.test(k) ? `${OFFICES}/${k}` : null;
  }

  /** Validate an office row at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): Office {
    const key = path.slice(path.lastIndexOf('/') + 1);
    const { name, branch, origin, appointedBy, createdBy } = data;
    if (typeof name !== 'string' || name.trim() === '') throw new Error(`office '${path}': no name`);
    if (!OFFICE_BRANCHES.includes(branch as OfficeBranch)) {
      throw new Error(`office '${path}': branch '${String(branch)}' is not one of ${OFFICE_BRANCHES.join('|')}`);
    }
    if (!OFFICE_ORIGINS.includes(origin as OfficeOrigin)) {
      throw new Error(`office '${path}': origin '${String(origin)}' is not one of ${OFFICE_ORIGINS.join('|')}`);
    }
    if (appointedBy !== undefined && (typeof appointedBy !== 'string' || !KEY.test(appointedBy))) {
      throw new Error(`office '${path}': appointedBy '${String(appointedBy)}' is not an office key`);
    }
    if (typeof createdBy !== 'string' || !createdBy.includes('/')) {
      throw new Error(`office '${path}': createdBy must cite a provision (<leaf>/<id>)`);
    }
    return new Office(key, name, branch as OfficeBranch, origin as OfficeOrigin, appointedBy ?? null, createdBy);
  }

  /**
   * The office keyed `key`, or null when no row has it. Loaded on first ask
   * and kept; a malformed row throws (the installer refuses one first).
   */
  public async byKey(key: string): Promise<Office | null> {
    const path = OfficeCatalogue.pathOf(key);
    if (path === null) return null;
    const kept = this.peek(path);
    if (kept) return kept;
    const { DocumentApi } = await import('../../api/document');
    const doc = await DocumentApi.read(path);
    if (!doc || doc.getKind() !== this.kind) return null;
    return this.ensure(path);
  }

  /** Every office, ordered as the roster shows them (the whole kind read once, then kept). */
  public async ordered(): Promise<Office[]> {
    if (!whole) {
      await this.all();
      whole = true;
    }
    return [...this.resident()].sort(rosterOrder);
  }

  /** Keep every office row read elsewhere (a fixture, the installer's read) — the whole kind. */
  public rememberWhole(rows: ReadonlyArray<{ path: string; data: Record<string, unknown> }>): void {
    for (const { path, data } of rows) this.remember(path, this.parse(data, path));
    whole = true;
  }

  /** Forget `paths` (every path when omitted) — the go-live of an edit; the whole kind is read again. */
  public override forget(paths?: readonly string[]): void {
    whole = false;
    super.forget(paths);
  }
}

/**
 * The roster's order, derived from the rows: the elected seats first (the
 * Prime Minister leading, then the Speakers), then the appointed seats; by
 * key within each.
 */
function rosterOrder(a: Office, b: Office): number {
  if (a.isElected() !== b.isElected()) return a.isElected() ? -1 : 1;
  if (a.getKey() === PRIME_MINISTER || b.getKey() === PRIME_MINISTER) return a.getKey() === PRIME_MINISTER ? -1 : 1;
  return a.getKey().localeCompare(b.getKey());
}
