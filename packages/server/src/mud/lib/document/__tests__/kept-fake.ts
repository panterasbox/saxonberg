/**
 * `installKeptFake()` — an in-memory stand-in for the kept transport
 * (`DocumentApi.fileKept`/`readKept`/`deleteKept`/`listKept`/`findKept`, paths D3) and
 * the readers a keeper files with a record (`AccessApi.setReadersFor`), for
 * the suites that drive a keeper (the hiring suites) without a store. The
 * transport itself — the sequencer, the path, the gate — is proven against
 * the real logic in `DocumentLogic.kept.test.ts`; this fake keeps its
 * semantics: a numbered record carries its number, `n: 'next'` is the
 * highest under its folder plus one, a card key matches a value or a list
 * holding it.
 *
 * `rows()` flattens the hires into the shape a `hires` row had (one per
 * seat, the hire's fields beside the seat's, `organization` the path the
 * hire is kept under) so a suite asserts what it asserted before.
 */

import { vi } from 'vitest';
import { DocumentApi } from '../../../api/document';
import { AccessApi } from '../../../api/access';
import { SerialQueue } from '../../SerialQueue';
import type { StoredDocument } from '../StoredDocument';

type Data = Record<string, unknown>;

export interface KeptFake {
  /** Every kept record, by path. */
  docs: Map<string, { kind: string; data: Data }>;
  /** The readers each record was filed with, by path. */
  readers: Map<string, { mode?: string; allow?: string }>;
  /** The hires, flattened one per seat (the old `hires` row's shape). */
  rows(): Data[];
  /** File a hire directly (a suite's fixture), numbered as given. */
  putHire(organization: string, data: Data): string;
}

function docOf(path: string, kind: string, data: Data): StoredDocument {
  return { getPath: () => path, getKind: () => kind, getData: () => data } as unknown as StoredDocument;
}

export function installKeptFake(): KeptFake {
  const docs = new Map<string, { kind: string; data: Data }>();
  const readers = new Map<string, { mode?: string; allow?: string }>();
  const copy = (d: Data): Data => JSON.parse(JSON.stringify(d)) as Data;
  // ⭐ The two real lines, so a suite hangs where the game would: a keeper's
  // turn outside, a filing's or a deletion's turn at its path inside it.
  const turns = new SerialQueue();
  const writes = new SerialQueue();
  vi.spyOn(DocumentApi, 'fileKept').mockImplementation(async (kind, parentPath, data, where) => {
    // The readers are filed WITH the record (finalize #5) — kept as the record's.
    const fileReaders = (path: string): void => {
      if (where.readers !== undefined) readers.set(path, { mode: where.readers.mode, allow: where.readers.allow });
    };
    if (where.leaf !== undefined) {
      const path = `${parentPath}/${where.leaf}`;
      return writes.run(path, () => {
        fileReaders(path);
        docs.set(path, { kind, data: copy(data) });
        return { path, n: null };
      });
    }
    const folder = [parentPath, where.folder ?? `${kind}s`, ...(where.house ? [where.house] : [])].join('/');
    return writes.run(folder, () => {
      let n = where.n;
      if (n === 'next') {
        n = 0;
        for (const path of docs.keys()) {
          const leaf = path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : '';
          if (/^\d+$/.test(leaf)) n = Math.max(n, Number(leaf));
        }
        n += 1;
      }
      const path = `${folder}/${String(n)}`;
      fileReaders(path);
      docs.set(path, { kind, data: { ...copy(data), n } });
      return { path, n: n ?? null };
    });
  });
  vi.spyOn(DocumentApi, 'readKept').mockImplementation(async (kind, path) => {
    const d = docs.get(path);
    return d && d.kind === kind ? docOf(path, kind, copy(d.data)) : null;
  });
  vi.spyOn(DocumentApi, 'deleteKept').mockImplementation(async (kind, path) => {
    return writes.run(path, () => docs.get(path)?.kind === kind && docs.delete(path));
  });
  vi.spyOn(DocumentApi, 'keptTurns').mockImplementation(() => turns);
  vi.spyOn(DocumentApi, 'listKept').mockImplementation(async (kind, parentPath) =>
    [...docs]
      .filter(([path, d]) => d.kind === kind && path.startsWith(`${parentPath}/`))
      .map(([path, d]) => docOf(path, kind, copy(d.data))),
  );
  vi.spyOn(DocumentApi, 'findKept').mockImplementation(async (kind, key, q) =>
    [...docs]
      .filter(([path, d]) => {
        if (d.kind !== kind) return false;
        if (q.prefix !== undefined && !path.startsWith(`${q.prefix}/`)) return false;
        const v = d.data[key];
        if (q.eq !== undefined) return Array.isArray(v) ? v.includes(q.eq) : v === q.eq;
        return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null;
      })
      .map(([path, d]) => docOf(path, kind, copy(d.data))),
  );
  vi.spyOn(AccessApi, 'setReadersFor').mockImplementation(async (path, change) => {
    readers.set(path, { mode: change.mode, allow: change.allow });
  });
  return {
    docs,
    readers,
    rows(): Data[] {
      const out: Data[] = [];
      for (const [path, d] of docs) {
        if (d.kind !== 'hire') continue;
        const organization = path.replace(/\/hires\/\d+$/, '');
        const { seats, ...hire } = d.data as Data & { seats: Data[] };
        for (const seat of seats) out.push({ ...hire, ad: hire.ad ?? null, organization, ...seat });
      }
      return out;
    },
    putHire(organization: string, data: Data): string {
      const path = `${organization}/hires/${String(data.n)}`;
      const seats = (data.seats ?? []) as Data[];
      const awaiting = [...new Set(seats.filter((s) => s.state === 'waiting').map((s) => String(s.authorityKey ?? '')))];
      const appointed = [...new Set(seats.filter((s) => s.state === 'appointed').map((s) => `${organization}#${String(s.position ?? '')}`))];
      docs.set(path, { kind: 'hire', data: { answers: [], toldAuthority: [], awaiting, appointed, ...copy(data) } });
      return path;
    },
  };
}
