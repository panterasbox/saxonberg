/**
 * ⭐ The list of every address the packs give the game (pack-folders D10):
 * a real `PackApi.install()` of every shipped pack on an in-memory store,
 * written out as JSON. Run before the move and after it, and compared.
 *
 *   PACK_ADDRESSES_OUT=<dir>   where to write; without it this file skips
 *   PACK_ADDRESSES_ON=<dir>    start from that run's store: what the install
 *                              then reports as changed is written, and wants to be nothing
 *
 * Temporary: it goes with `tools/pack-folders/`.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi } from 'vitest';
import { createHash } from 'crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import { join, relative } from 'path';
import { pathToFileURL } from 'url';
import { serialize, deserialize } from 'v8';
import { PackApi } from '../../../../api/pack';
import { PersistApi } from '../../../../api/persist';
import { StuffApi } from '../../../../api/stuff';
import { ModuleApi } from '../../../../api/module';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { TemplatePaths } from '../../../../lib/paths';
import { matchesDocumentQuery } from '../../../../lib/document/__tests__/document-query';
import { store, groups, parcels, stubPersist, quietConsole, type Row } from './pack-harness';

const OUT = process.env.PACK_ADDRESSES_OUT;
const ON = process.env.PACK_ADDRESSES_ON;

interface Page extends Record<string, unknown> {
  namespace: string;
  slug: string;
  body: string;
  rev: number;
}
let pages: Page[] = [];

/** A page as the installer reads one: its fields, each behind its getter. */
const asPage = (p: Page): Page =>
  Object.assign(p, {
    getRev: () => p.rev,
    getBody: () => p.body,
    getTitle: () => p.title,
    getTags: () => p.tags,
    getRelated: () => p.related,
    getSubject: () => p.subject,
    getSpoilerLevel: () => p.spoilerLevel,
  });

const wikiRegistry = {
  async resolve(ref: string) {
    const [namespace, slug] = ref.split(':');
    const page = pages.find((p) => p.namespace === namespace && p.slug === slug);
    return page ? { page: asPage(page), viaAlias: false } : null;
  },
  async createPage(i: Record<string, unknown>) {
    const page = {
      namespace: String(i.namespace ?? 'main'),
      slug: String(i.slug),
      title: i.title ?? i.slug,
      body: String(i.body ?? ''),
      subject: i.subject ?? null,
      tags: i.tags ?? [],
      related: i.related ?? [],
      spoilerLevel: Number(i.spoilerLevel ?? 0),
      rev: 1,
    } as Page;
    pages.push(page);
    return asPage(page);
  },
  async editPage(page: Page, body: string, opts: { fields?: Record<string, unknown> }) {
    Object.assign(page, opts.fields ?? {}, { body, rev: page.rev + 1 });
    return asPage(page);
  },
};

/** What a run stamps with the clock is not an address. */
const CLOCK = new Set(['createdAt', 'updatedAt', 'appliedAt', 'detectedAt']);
const canonical = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canonical)
    : v && typeof v === 'object' && !(v instanceof Date)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k]) => !CLOCK.has(k))
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, canonical(x)]),
        )
      : v;
const hash = (v: unknown): string =>
  createHash('sha1').update(JSON.stringify(canonical(v)) ?? '').digest('hex').slice(0, 16);

/** The harness's store, with a path lookup: eight thousand rows are looked up by path twice each. */
function indexStore(): void {
  const at = new Map<string, Row>();
  const keyOf = (r: Row): string => `${r.__col}\n${r.path}`;
  for (const r of store.rows) if (r.path) at.set(keyOf(r), r);
  const byId = new Map(store.rows.map((r) => [r._id!, r]));
  vi.spyOn(PersistApi, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) => {
    const from =
      typeof query.path === 'string'
        ? [at.get(`${col}\n${query.path}`)].filter((r) => r !== undefined)
        : store.rows.filter((r) => r.__col === col);
    return from.filter((r) => matchesDocumentQuery(r, query)).map((r) => structuredClone(r)) as never;
  });
  vi.spyOn(PersistApi, 'findById').mockImplementation(
    async (_col: string, id: string) => structuredClone(byId.get(id) ?? null) as never,
  );
  vi.spyOn(PersistApi, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    const d = structuredClone(doc) as Row;
    const had = d._id ? byId.get(d._id) : undefined;
    if (had) {
      if (had.path) at.delete(keyOf(had));
      Object.assign(had, d);
      if (had.path) at.set(keyOf(had), had);
      return had._id!;
    }
    const row: Row = { ...d, _id: `id-${store.nextId++}`, __col: col };
    store.rows.push(row);
    byId.set(row._id!, row);
    if (row.path) at.set(keyOf(row), row);
    return row._id!;
  });
  vi.spyOn(PersistApi, 'delete').mockImplementation(async (_col: string, id: string) => {
    const r = byId.get(id);
    if (!r) return;
    byId.delete(id);
    if (r.path) at.delete(keyOf(r));
    store.rows.splice(store.rows.indexOf(r), 1);
  });
}

function* tsFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir)) {
    const f = join(dir, e);
    if (statSync(f).isDirectory()) yield* tsFiles(f);
    else if (/\.tsx?$/.test(e)) yield f;
  }
}

describe.skipIf(!OUT)('every address the packs give the game', () => {
  it('is written down', { timeout: 3_000_000 }, async () => {
    stubPersist();
    const said = quietConsole();
    vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined as never);
    const real = StuffApi.singleton.bind(StuffApi);
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
      path === TemplatePaths.wikiRegistry ? wikiRegistry : real(path)) as never);
    if (ON) {
      const was = deserialize(readFileSync(join(ON, 'store.bin'))) as {
        rows: Row[]; nextId: number; groups: typeof groups; parcels: typeof parcels; pages: Page[];
      };
      store.rows = was.rows;
      store.nextId = was.nextId;
      groups.push(...was.groups);
      parcels.push(...was.parcels);
      pages = was.pages;
    }
    indexStore();
    const results = await PackApi.install();

    mkdirSync(OUT!, { recursive: true });
    const write = (name: string, v: unknown): void =>
      writeFileSync(join(OUT!, `${name}.json`), JSON.stringify(v, null, 1) + '\n');
    const sorted = <T>(rows: T[], by: (r: T) => string): T[] => rows.sort((a, b) => (by(a) < by(b) ? -1 : 1));
    const rowsIn = (c: string): Row[] => store.rows.filter((r) => r.__col === c);

    write('failures', results.filter((r) => r.failure).map((r) => [r.packId, r.failure]));
    write('said', said.error.mock.calls.map((c: unknown[]) => c.map(String).join(' ')));
    write('changed', sorted(results.map((r) => ({
      pack: r.packId, inserted: r.inserted.length, updated: r.updated, deleted: r.deleted, merged: r.merged,
      archived: r.archived, conflicts: r.conflicts, reapplied: r.reapplied, normalized: r.normalized,
    })), (r) => r.pack));
    write('content', sorted(rowsIn('content').map((r) => [
      r.path, r.class ?? null, r.extends ?? null, r.abstract ?? null, r.sourcePack, hash(r.data),
    ]), (r) => String(r[0])));
    write('documents', sorted(rowsIn('documents').map((r) => [
      r.path, r.kind, r.owner, r.sourcePack, hash(r.keys), hash(r.data),
    ]), (r) => String(r[0])));
    write('records', sorted(rowsIn('pack_installs').map((r) => {
      const { _id: _i, __col: _c, appliedAt: _a, codeVersions, ...rest } = r as Row & { codeVersions?: object };
      return { ...(canonical(rest) as object), code: Object.keys(codeVersions ?? {}).sort() } as { packId?: string };
    }), (r) => String(r.packId)));
    write('settings', canonical(rowsIn('app_settings').map(({ _id: _i, ...r }) => r)));
    write('wiki', sorted(pages.map((p) => [
      `${p.namespace}:${p.slug}`, p.title, p.tags, p.related, p.subject, p.spoilerLevel, p.rev, hash(p.body),
    ]), (r) => String(r[0])));
    write('titles', canonical([sorted([...groups], (g) => g.path), sorted([...parcels], (p) => p.extent)]));
    write('results', sorted(results.map((r) => ({
      pack: r.packId, documents: canonical(r.documents), boot: r.boot, rung: r.rung, quantityTables: r.quantityTables,
      classes: sorted(Object.entries(r.classOrigins).map(([c, o]) => [c, String(o) === 'kernel' ? 'kernel' : 'pack']), (x) => x[0]!),
    })), (r) => r.pack));
    write('modules', ModuleApi.packSources()
      .filter((s, i, all) => all.findIndex((x) => x.dir === s.dir) === i)
      .flatMap((s) => [...tsFiles(s.dir)].map((f) => [relative(s.dir, f), ModuleApi.moduleIdOfUrl(pathToFileURL(f).href)]))
      .map((r) => r.join(' → ')).sort());
    write('sources', ModuleApi.packSources().map((s) => s.root).sort());
    write('boot', canonical(await PackApi.bootManifest()));
    writeFileSync(join(OUT!, 'store.bin'), serialize({ rows: store.rows, nextId: store.nextId, groups, parcels, pages: pages.map((p) => JSON.parse(JSON.stringify(p)) as Page) }));
    expect(results.length).toBeGreaterThan(50);
  });
});
