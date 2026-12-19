/**
 * The schema-doc loader and the index plan it drives.
 *
 * Three properties, and the first two are the reason the loader throws
 * rather than defaulting: a collection nobody described is exactly the
 * state the schema docs exist to end, so the boot has to say so.
 *
 * The plan is asserted rather than the driver, because the plan is the
 * part with a decision in it — `createIndexes()` is a loop that issues
 * what the plan says and catches per index.
 */

import '../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, readdirSync, copyFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { PersistenceManager, Collections } from '../PersistenceManager';
import { COLLECTION_POLICIES } from '../../mud/lib/persistence/CollectionPolicy';

const SCHEMA_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../schema'
);

const temps: string[] = [];

/** A copy of the real schema directory, minus/plus whatever a test says. */
function schemaDirWith(opts: {
  omit?: string[];
  extra?: Record<string, string>;
}): string {
  const dir = mkdtempSync(join(tmpdir(), 'schema-'));
  temps.push(dir);
  for (const file of readdirSync(SCHEMA_DIR)) {
    if (!file.endsWith('.yaml')) continue;
    if (opts.omit?.includes(file)) continue;
    copyFileSync(join(SCHEMA_DIR, file), join(dir, file));
  }
  for (const [file, body] of Object.entries(opts.extra ?? {})) {
    writeFileSync(join(dir, file), body, 'utf-8');
  }
  return dir;
}

afterEach(() => {
  // Restore the real docs so a later test in this file sees the world.
  PersistenceManager.get().loadSchemaDocs(SCHEMA_DIR);
  while (temps.length > 0) {
    rmSync(temps.pop()!, { recursive: true, force: true });
  }
});

describe('loadSchemaDocs', () => {
  it('loads one doc per collection in the vocabulary', () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const docs = pm.allSchemaDocs();
    expect(docs).toHaveLength(Object.values(Collections).length);
    expect(new Set(docs.map((d) => d.collection))).toEqual(
      new Set(Object.values(Collections))
    );
  });

  it('⚠ a known collection with no doc THROWS, naming it', () => {
    const dir = schemaDirWith({ omit: ['bank_ledger.yaml'] });
    expect(() => PersistenceManager.get().loadSchemaDocs(dir)).toThrow(
      /no schema doc for bank_ledger/
    );
  });

  it('names every undescribed collection, not just the first', () => {
    const dir = schemaDirWith({ omit: ['wiki.yaml', 'chattel.yaml'] });
    expect(() => PersistenceManager.get().loadSchemaDocs(dir)).toThrow(
      /chattel, wiki/
    );
  });

  it('⚠ a doc naming a collection that does not exist THROWS', () => {
    const dir = schemaDirWith({
      extra: {
        'sprockets.yaml': [
          'collection: sprockets',
          'owner: none',
          'subsystem: persistence.md',
          'summary: A collection nobody declared.',
          'purpose: |',
          '  Nothing writes here, because it is not in the vocabulary.',
          'sandbox: refuse',
          'reset: wipe',
          'indexes: []',
          '',
        ].join('\n'),
      },
    });
    expect(() => PersistenceManager.get().loadSchemaDocs(dir)).toThrow(
      /sprockets.*name no collection in the vocabulary/s
    );
  });

  it('throws when the filename and the declared collection disagree', () => {
    const dir = schemaDirWith({
      extra: {
        'widgets.yaml': [
          'collection: wiki',
          'owner: none',
          'subsystem: wiki.md',
          'summary: Mislabelled.',
          'purpose: |',
          '  The stem must be the collection name.',
          'sandbox: pass',
          'reset: wipe',
          'indexes: []',
          '',
        ].join('\n'),
      },
    });
    expect(() => PersistenceManager.get().loadSchemaDocs(dir)).toThrow(
      /the filename must be the collection name/
    );
  });

  it('surfaces a malformed doc through SchemaDocError, naming the file', () => {
    const dir = schemaDirWith({
      omit: ['chattel.yaml'],
      extra: { 'chattel.yaml': 'collection: chattel\nowner: none\n' },
    });
    expect(() => PersistenceManager.get().loadSchemaDocs(dir)).toThrow(
      /SchemaDoc\(chattel\.yaml\)/
    );
  });
});

describe('plannedIndexes', () => {
  const pm = PersistenceManager.get();

  it('issues exactly the indexes the docs declare, with their options', () => {
    pm.loadSchemaDocs(SCHEMA_DIR);
    const plan = pm.plannedIndexes();

    const ledger = plan.filter(
      (i) => i.collection === Collections.BankLedger && i.source === 'authored'
    );
    expect(ledger.map((i) => i.keys)).toEqual([
      { fromAccount: 1 },
      { toAccount: 1 },
      { kind: 1 },
      { at: 1 },
    ]);

    const ttl = plan.find(
      (i) =>
        i.collection === Collections.Diagnostics &&
        i.options.expireAfterSeconds !== undefined
    );
    expect(ttl?.keys).toEqual({ expiresAt: 1 });
    expect(ttl?.options.expireAfterSeconds).toBe(0);

  });

  it('routes a `text: true` index through the text path, not createIndex', () => {
    pm.loadSchemaDocs(SCHEMA_DIR);
    const text = pm.plannedIndexes().filter((i) => i.text);
    // ⭐ Not `player_frames` (audience-writes D9): recall over your own
    // lines scans your window, and the text index was ~40 % of its bytes.
    expect(text.map((i) => i.collection).sort()).toEqual([
      Collections.ForumEntries,
      Collections.Wiki,
    ]);
  });

  it('⭐ derives the circleScope partial from the sandbox policy, not a list', () => {
    pm.loadSchemaDocs(SCHEMA_DIR);
    const derived = pm.plannedIndexes().filter((i) => i.source === 'derived');
    const stamped = Object.entries(COLLECTION_POLICIES)
      .filter(([, policy]) => policy.verb === 'stamp')
      .map(([collection]) => collection)
      .sort();
    expect(derived.map((i) => i.collection).sort()).toEqual(stamped);
    for (const index of derived) {
      expect(index.keys).toEqual({ circleScope: 1 });
      expect(index.options.partialFilterExpression).toEqual({
        circleScope: { $exists: true },
      });
    }
  });

  it('carries every authored `why` into the plan', () => {
    pm.loadSchemaDocs(SCHEMA_DIR);
    for (const index of pm.plannedIndexes()) {
      expect(index.why.length).toBeGreaterThan(0);
    }
  });

  it('a doc with no indexes contributes none', () => {
    pm.loadSchemaDocs(SCHEMA_DIR);
    const plan = pm.plannedIndexes();
    // ⚠ The example was `chattel` until 2026-09-16, when `place` gained
    // the index it had always needed — it is a read axis for both
    // `placedIn` and `evictToStorage`. The PROPERTY under test is
    // unchanged; only the collection that illustrates it moved.
    expect(
      plan.filter((i) => i.collection === Collections.AppSettings),
    ).toEqual([]);
  });

  it('⭐ and a doc that DOES declare one contributes it', () => {
    // The other half, which the file did not assert: the pairing is what
    // makes the first test mean something.
    pm.loadSchemaDocs(SCHEMA_DIR);
    const plan = pm.plannedIndexes();
    // (`chattel`'s `place` index went with the estate, persistence-model D9;
    // the residency pin's index is on `holder_snapshots` now.)
    const snaps = plan.filter((i) => i.collection === Collections.HolderSnapshots);
    expect(snaps.map((i) => i.keys)).toContainEqual({ pinned: 1 });
  });
});

describe('⭐ index replacement (privacy-holes N14)', () => {
  /** A fake collection holding `existing` indexes; `createIndex` conflicts while a same-key index of another shape stands. */
  function fakeCollection(existing: Array<{ name: string; key: Record<string, unknown>; partialFilterExpression?: unknown }>) {
    const created: unknown[] = [];
    const dropped: string[] = [];
    const coll = {
      createIndex: vi.fn(async (keys: Record<string, unknown>, options?: { partialFilterExpression?: unknown }) => {
        const clash = existing.find(
          (i) => JSON.stringify(i.key) === JSON.stringify(keys) && JSON.stringify(i.partialFilterExpression) !== JSON.stringify(options?.partialFilterExpression),
        );
        if (clash) throw Object.assign(new Error('An existing index has the same name but different options'), { code: 85 });
        created.push({ keys, options });
        return 'made';
      }),
      indexes: vi.fn(async () => [{ name: '_id_', key: { _id: 1 } }, ...existing]),
      dropIndex: vi.fn(async (name: string) => {
        dropped.push(name);
        existing.splice(existing.findIndex((i) => i.name === name), 1);
      }),
    };
    return { coll, created, dropped };
  }

  afterEach(() => vi.restoreAllMocks());

  it('⭐ a stale non-partial (vote, voter) index is dropped, logged, and the planned partial one built', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const planned = pm.plannedIndexes().find((i) => i.collection === 'ballots' && 'voter' in i.keys);
    expect(planned?.options.partialFilterExpression).toEqual({ voter: { $type: 'string' } });
    const { coll, created, dropped } = fakeCollection([
      { name: 'vote_1_voter_1', key: { vote: 1, voter: 1 } },
      { name: 'vote_1_slip_1', key: { vote: 1, slip: 1 } , partialFilterExpression: { slip: { $type: 'string' } } },
    ]);
    vi.spyOn(pm, 'getCollection').mockReturnValue(coll as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await (pm as unknown as { ensureIndex: (i: unknown) => Promise<void> }).ensureIndex(planned);
    // Only the same-key predecessor: never its sibling, never `_id_`.
    expect(dropped).toEqual(['vote_1_voter_1']);
    expect(created).toEqual([{ keys: { vote: 1, voter: 1 }, options: planned!.options }]);
    expect(warn.mock.calls.join(' ')).toContain("replacing index 'vote_1_voter_1' on ballots");
  });

  it('a conflict with nothing of the planned shape to replace is thrown, not swallowed', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const planned = pm.plannedIndexes().find((i) => i.collection === 'ballots' && 'voter' in i.keys)!;
    const coll = {
      createIndex: vi.fn(async () => {
        throw Object.assign(new Error('options conflict elsewhere'), { code: 85 });
      }),
      indexes: vi.fn(async () => [{ name: '_id_', key: { _id: 1 } }]),
      dropIndex: vi.fn(),
    };
    vi.spyOn(pm, 'getCollection').mockReturnValue(coll as never);
    await expect((pm as unknown as { ensureIndex: (i: unknown) => Promise<void> }).ensureIndex(planned)).rejects.toThrow(
      'options conflict elsewhere',
    );
    expect(coll.dropIndex).not.toHaveBeenCalled();
  });
});

describe('⭐ dropUndeclaredIndexes (live-ops D8, #281)', () => {
  type Found = Record<string, unknown> & { name: string; key: Record<string, unknown> };

  /** How the server would describe a planned index: its name, key and options; a text index as weights. */
  function describedAs(p: ReturnType<PersistenceManager['plannedIndexes']>[number], name: string): Found {
    if (p.text) {
      return { name, key: { _fts: 'text', _ftsx: 1 }, weights: Object.fromEntries(Object.keys(p.keys).map((k) => [k, 1])) };
    }
    const o = p.options;
    return {
      name,
      key: { ...p.keys },
      ...(o.unique ? { unique: true } : {}),
      ...(o.expireAfterSeconds !== undefined ? { expireAfterSeconds: o.expireAfterSeconds } : {}),
      ...(o.partialFilterExpression ? { partialFilterExpression: o.partialFilterExpression } : {}),
      // The server fills a collation's defaults in.
      ...(o.collation ? { collation: { caseLevel: false, version: '57.1', ...o.collation } } : {}),
      v: 2,
    };
  }

  /** A fake database: every schema collection lists its declared indexes plus `extra[collection]`. */
  function fakeDb(pm: PersistenceManager, extra: Record<string, Found[]> = {}, missing: string[] = []) {
    const dropped: string[] = [];
    const walked: string[] = [];
    const plan = pm.plannedIndexes();
    vi.spyOn(pm, 'getCollection').mockImplementation((name: string) => {
      walked.push(name);
      const own = plan.filter((p) => p.collection === name).map((p, i) => describedAs(p, `declared_${i}`));
      return {
        indexes: vi.fn(async () => {
          if (missing.includes(name)) throw Object.assign(new Error('ns does not exist'), { code: 26 });
          return [{ name: '_id_', key: { _id: 1 } }, ...own, ...(extra[name] ?? [])];
        }),
        dropIndex: vi.fn(async (n: string) => {
          dropped.push(`${name}.${n}`);
        }),
      } as never;
    });
    return { dropped, walked };
  }

  it('a database holding exactly what the docs declare drops nothing — e2e\'s second boot is a no-op', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const { dropped, walked } = fakeDb(pm);
    expect(await pm.dropUndeclaredIndexes()).toEqual([]);
    expect(dropped).toEqual([]);
    expect(walked.sort()).toEqual(pm.allSchemaDocs().map((d) => d.collection).sort());
  });

  it('⭐ the stale partial-unique recipe index that took the live world down is dropped and named; `_id_` never', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { dropped } = fakeDb(pm, {
      documents: [
        {
          name: 'kind_1_data.recipeId_1',
          key: { kind: 1, 'data.recipeId': 1 },
          unique: true,
          partialFilterExpression: { kind: 'recipe' },
        },
      ],
    });
    expect(await pm.dropUndeclaredIndexes()).toEqual([{ collection: 'documents', name: 'kind_1_data.recipeId_1' }]);
    expect(dropped).toEqual(['documents.kind_1_data.recipeId_1']);
    expect(warn.mock.calls.join(' ')).toContain("dropped index 'kind_1_data.recipeId_1' on documents");
  });

  it('a declared key pattern with options the docs do not state is undeclared: unique, sparse, a TTL, a different filter or collation', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const plain = pm.plannedIndexes().find((p) => !p.text && !p.options.unique && !p.options.partialFilterExpression && !p.options.collation && p.options.expireAfterSeconds === undefined)!;
    const partial = pm.plannedIndexes().find((p) => p.options.partialFilterExpression !== undefined)!;
    const base = describedAs(plain, 'x');
    const { dropped } = fakeDb(pm, {
      [plain.collection]: [
        { ...base, name: 'as_unique', unique: true },
        { ...base, name: 'as_sparse', sparse: true },
        { ...base, name: 'as_ttl', expireAfterSeconds: 60 },
        { ...base, name: 'as_collated', collation: { locale: 'en', strength: 2 } },
        { ...base, name: 'reordered', key: Object.fromEntries(Object.entries(plain.keys).reverse()) },
      ],
      [partial.collection]: [{ ...describedAs(partial, 'other_filter'), partialFilterExpression: { elsewhere: { $exists: true } } }],
    });
    await pm.dropUndeclaredIndexes();
    const expected = [
      `${plain.collection}.as_unique`,
      `${plain.collection}.as_sparse`,
      `${plain.collection}.as_ttl`,
      `${plain.collection}.as_collated`,
      `${partial.collection}.other_filter`,
    ];
    // A reversed key pattern is a different index only when it has two or more fields.
    if (Object.keys(plain.keys).length > 1) expected.push(`${plain.collection}.reordered`);
    expect(dropped.sort()).toEqual(expected.sort());
  });

  it('a partial filter is compared by value, not by key order', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const multi = pm.plannedIndexes().find(
      (p) => p.options.partialFilterExpression && Object.keys(p.options.partialFilterExpression).length > 1,
    );
    const target = multi ?? pm.plannedIndexes().find((p) => p.options.partialFilterExpression)!;
    const reversed = Object.fromEntries(Object.entries(target.options.partialFilterExpression!).reverse());
    const { dropped } = fakeDb(pm, {
      [target.collection]: [{ ...describedAs(target, 'same_reordered'), partialFilterExpression: reversed }],
    });
    await pm.dropUndeclaredIndexes();
    expect(dropped).toEqual([]);
  });

  it('a collection nothing has written yet has no index to drop; one the docs do not name is never walked', async () => {
    const pm = PersistenceManager.get();
    pm.loadSchemaDocs(SCHEMA_DIR);
    const { walked, dropped } = fakeDb(pm, {}, ['update_events']);
    await expect(pm.dropUndeclaredIndexes()).resolves.toEqual([]);
    expect(dropped).toEqual([]);
    expect(walked).not.toContain('system.profile');
  });
});
