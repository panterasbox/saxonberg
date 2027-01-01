/**
 * Test-only: the slice of Mongo query semantics the document store issues
 * — equality on dotted paths, the inclusive/exclusive ranges a path
 * subtree and a catalogue-card key use, `$exists`, `$in`, `$nin`, `$regex` (with `$options`), `$type`, `$or` — plus the
 * `sort`/`limit` options `findByKey` passes. An in-memory store fake
 * filters with {@link matchesDocumentQuery} and orders with
 * {@link applyFindOptions}, so a fake answers the store's real queries
 * rather than only bare equality.
 *
 * Lives under `__tests__/`, which the export-discipline lint exempts.
 */

import { StoredDocument } from '../StoredDocument';
import { DocumentApi } from '../../../api/document';

function valueAt(row: Record<string, unknown>, dotted: string): unknown {
  let cur: unknown = row;
  for (const part of dotted.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function isOperatorObject(v: unknown): v is Record<string, unknown> {
  return (
    v !== null &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.keys(v).length > 0 &&
    Object.keys(v).every((k) => k.startsWith('$'))
  );
}

function cmp(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function matchOne(have: unknown, want: unknown): boolean {
  if (!isOperatorObject(want)) {
    if (Array.isArray(have) && !Array.isArray(want)) return have.includes(want);
    if (want === null) return have === null || have === undefined; // a field never written is null to Mongo
    return have === want;
  }
  for (const [op, arg] of Object.entries(want)) {
    switch (op) {
      case '$exists':
        if ((have !== undefined) !== Boolean(arg)) return false;
        break;
      case '$gte':
        if (have === undefined || cmp(have, arg) < 0) return false;
        break;
      case '$gt':
        if (have === undefined || cmp(have, arg) <= 0) return false;
        break;
      case '$lte':
        if (have === undefined || cmp(have, arg) > 0) return false;
        break;
      case '$lt':
        if (have === undefined || cmp(have, arg) >= 0) return false;
        break;
      case '$in':
        if (!(arg as unknown[]).some((x) => matchOne(have, x))) return false;
        break;
      case '$ne':
        if (have === arg) return false;
        break;
      case '$nin':
        if ((arg as unknown[]).some((x) => matchOne(have, x))) return false;
        break;
      case '$regex':
        if (typeof have !== 'string' || !new RegExp(String(arg), String(want.$options ?? '')).test(have)) return false;
        break;
      case '$type':
        if (typeof have !== arg) return false; // `'string'`, the one the reads use
        break;
      case '$options':
        break; // read with `$regex`
      default:
        throw new Error(`document-query: unsupported operator ${op}`);
    }
  }
  return true;
}

/** Whether `row` satisfies `query` (the store's query subset). */
export function matchesDocumentQuery(
  row: Record<string, unknown>,
  query: Record<string, unknown>,
): boolean {
  for (const [k, v] of Object.entries(query)) {
    if (k === '$or') {
      if (!(v as Array<Record<string, unknown>>).some((q) => matchesDocumentQuery(row, q))) {
        return false;
      }
      continue;
    }
    if (k === '$and') {
      if (!(v as Array<Record<string, unknown>>).every((q) => matchesDocumentQuery(row, q))) return false;
      continue;
    }
    if (!matchOne(valueAt(row, k), v)) return false;
  }
  return true;
}

/** Apply `{sort, limit}` the way the driver would. */
export function applyFindOptions<T extends Record<string, unknown>>(
  rows: T[],
  options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number },
): T[] {
  let out = [...rows];
  if (options?.sort) {
    const entries = Object.entries(options.sort);
    out.sort((a, b) => {
      for (const [k, dir] of entries) {
        const c = cmp(valueAt(a, k), valueAt(b, k));
        if (c !== 0) return c * dir;
      }
      return 0;
    });
  }
  if (options?.skip) out = out.slice(options.skip);
  if (options?.limit !== undefined) out = out.slice(0, options.limit);
  return out;
}

/**
 * A store fake's whole `find`: the rows that match, each carrying the
 * catalogue card its kind derives (a fixture row inserted by hand has
 * none — the real writers always stamp it), ordered and capped by the
 * options. Never mutates the rows it is given.
 */
export function findDocuments(
  rows: Iterable<Record<string, unknown>>,
  query: Record<string, unknown>,
  options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number },
): Record<string, unknown>[] {
  const carded = [...rows].map((r) =>
    r.keys === undefined && typeof r.kind === 'string' && typeof r.path === 'string' && r.path
      ? {
          ...r,
          keys: DocumentApi.kinds().byName(r.kind)?.cardOf(r.path, (r.data ?? {}) as Record<string, unknown>) ?? {},
        }
      : r,
  );
  return applyFindOptions(
    carded.filter((r) => matchesDocumentQuery(r, query)),
    options,
  );
}
