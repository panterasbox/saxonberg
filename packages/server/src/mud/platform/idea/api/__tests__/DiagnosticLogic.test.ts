/**
 * DiagnosticLogic (via DiagnosticApi) — the store write/read paths.
 * Covers record (channel + author derivation), the compile supersede
 * (a recheck replaces a file's rows; empty batch clears), list filters +
 * the non-wizard compile redaction, and the clear author/wizard gate.
 *
 * Mongo is faked with a minimal in-memory collection supporting the query
 * operators the logic uses ($in / $gte / $ne / $regex). The
 * execution-context actor, access predicates, and provenance author are
 * spied.
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { PersistApi } from '../../../../api/persist';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { AccessApi } from '../../../../api/access';
import { PackApi } from '../../../../api/pack';
import { GroupApi } from '../../../../api/group';
import { ProvenanceApi } from '../../../../api/provenance';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { asModule } from '../../../../lib/security/__tests__/test-setup';
import { writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

type Row = Record<string, unknown>;

function matchesQuery(doc: Row, query: Row): boolean {
  return Object.entries(query).every(([k, cond]) => {
    const v = doc[k];
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      const c = cond as Record<string, unknown>;
      if ('$in' in c) return (c.$in as unknown[]).includes(v);
      if ('$ne' in c) return v !== c.$ne;
      if ('$gte' in c) return (v as number) >= (c.$gte as number);
      if ('$regex' in c)
        return new RegExp(c.$regex as string).test(String(v ?? ''));
      return false;
    }
    return v === cond;
  });
}

function makeFakeCollection(store: Row[]) {
  let idc = 0;
  return {
    async insertOne(doc: Row) {
      store.push({ ...doc, _id: `id${idc++}` });
      return { insertedId: `id${idc}` };
    },
    async deleteMany(query: Row) {
      const before = store.length;
      for (let i = store.length - 1; i >= 0; i--) {
        if (matchesQuery(store[i] as Row, query)) store.splice(i, 1);
      }
      return { deletedCount: before - store.length };
    },
    find(query: Row) {
      let rows = store.filter((d) => matchesQuery(d, query));
      const cursor = {
        sort(spec: Record<string, 1 | -1>) {
          const entry = Object.entries(spec)[0];
          if (entry) {
            const [key, dir] = entry;
            rows = [...rows].sort(
              (a, b) => ((a[key] as number) - (b[key] as number)) * dir
            );
          }
          return cursor;
        },
        limit(n: number) {
          rows = rows.slice(0, n);
          return cursor;
        },
        async toArray() {
          return rows;
        },
      };
      return cursor;
    },
  };
}

let store: Row[];
const actor = {
  getTemplatePath: () => '/platform/agent/Avatar/alice',
  getIdentityPath: () => '/platform/agent/Avatar/alice',
} as unknown as Stuff;

beforeEach(() => {
  store = [];
  vi.spyOn(PersistApi, 'isConnected').mockReturnValue(true);
  vi.spyOn(PersistenceManager.get(), 'getCollection').mockReturnValue(
    makeFakeCollection(store) as never
  );
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(actor);
  // The actor holds /mud (the fixture rows' extent); what you see is what you hold.
  vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/mud']);
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
  vi.spyOn(ProvenanceApi, 'authorOf').mockResolvedValue('/platform/agent/Avatar/alice');
});

afterEach(() => vi.restoreAllMocks());

describe('DiagnosticApi.record', () => {
  it('derives channel + author and writes a runtime row', async () => {
    await DiagnosticApi.record({
      path: '/mud/lib/lounge/Bar.ts',
      message: 'brain threw',
      stack: 'at Bar.ts:12',
    });
    expect(store).toHaveLength(1);
    const row = store[0]!;
    expect(row.source).toBe('runtime');
    expect(row.severity).toBe('error');
    expect(row.channel).toBe('zone.lounge');
    expect(row.author).toBe('/platform/agent/Avatar/alice');
    expect(row.message).toBe('brain threw');
  });

  it('is a no-op when disconnected', async () => {
    vi.spyOn(PersistApi, 'isConnected').mockReturnValue(false);
    await DiagnosticApi.record({ path: null, message: 'x' });
    expect(store).toHaveLength(0);
  });
});

describe('DiagnosticApi.recordDiagnostics (compile supersede)', () => {
  it('replaces a file rows on recheck and clears on an empty batch', async () => {
    await DiagnosticApi.recordDiagnostics(
      '/mud/lib/spatial/Container.ts',
      'v1',
      [
        { severity: 'error', line: 3, code: 2304, message: 'Cannot find X' },
        { severity: 'warning', line: 9, message: 'unused' },
      ],
      { live: false }
    );
    expect(store).toHaveLength(2);
    expect(store.every((r) => r.channel === 'lib.spatial')).toBe(true);

    // Recheck: one remaining error.
    await DiagnosticApi.recordDiagnostics(
      '/mud/lib/spatial/Container.ts',
      'v2',
      [{ severity: 'error', line: 3, code: 2304, message: 'Cannot find X' }],
      { live: true }
    );
    expect(store).toHaveLength(1);
    expect(store[0]!.versionId).toBe('v2');

    // Fixed: empty batch clears the file.
    await DiagnosticApi.recordDiagnostics(
      '/mud/lib/spatial/Container.ts',
      'v3',
      [],
      { live: true }
    );
    expect(store).toHaveLength(0);
  });
});

describe('DiagnosticApi.typecheck (one file, out of process)', () => {
  // A scratch source file inside the kernel tree, which is what the check
  // accepts. Its name keeps it out of every glob the suite collects.
  const scratch = fileURLToPath(
    new URL('./__typecheck_scratch.ts', import.meta.url)
  );
  afterEach(() => rmSync(scratch, { force: true }));

  it('reports and records a type error, then clears when it is fixed', async () => {
    writeFileSync(scratch, 'export const n: number = "seven";\n');
    const broken = await DiagnosticApi.typecheck(scratch, { live: false });
    expect(broken.errors).toBe(1);
    expect(broken.diagnostics[0]).toMatchObject({ line: 1, code: 2322 });
    expect(store.filter((r) => r.source === 'compile' && r.path === scratch))
      .toHaveLength(1);

    writeFileSync(scratch, 'export const n: number = 7;\n');
    const fixed = await DiagnosticApi.typecheck(scratch, { live: false });
    expect(fixed).toMatchObject({ errors: 0, warnings: 0, diagnostics: [] });
    expect(store.filter((r) => r.path === scratch)).toHaveLength(0);
  }, 60_000);

  it("⭐ takes a real pack's code for what it is, and a pack file in no source tree for none", async () => {
    const pack = fileURLToPath(new URL('../../../../../../../content/trade-glass/', import.meta.url));
    // Past the question of where it lies: the one thing wrong with it is that it is not there.
    await expect(DiagnosticApi.typecheck(`${pack}source/thing/NoSuchThing.ts`, { live: false })).rejects.toThrow(/no such file/);
    await expect(DiagnosticApi.typecheck(`${pack}src/thing/NoSuchThing.ts`, { live: false })).rejects.toThrow(/outside the server and pack sources/);
  });

  it('refuses a file outside the server and pack sources, and a non-.ts file', async () => {
    await expect(
      DiagnosticApi.typecheck('/etc/hosts.ts', { live: false })
    ).rejects.toThrow(/outside the server and pack sources/);
    await expect(
      DiagnosticApi.typecheck(fileURLToPath(import.meta.url).replace(/\.ts$/, '.yaml'), { live: false })
    ).rejects.toThrow(/not a TypeScript source file/);
  });
});

describe('DiagnosticApi.list', () => {
  beforeEach(async () => {
    await DiagnosticApi.record({ path: '/mud/lib/lounge/Bar.ts', message: 'a' });
    await DiagnosticApi.recordDiagnostics(
      '/mud/lib/spatial/Container.ts',
      'v1',
      [{ severity: 'error', message: 'type err' }],
      { live: false }
    );
  });

  it('a nobody (holding nothing) sees only the compile rows — reading source is open (wizard-axis D14)', async () => {
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([]);
    expect((await DiagnosticApi.list({})).map((r) => r.source)).toEqual(['compile']);
  });

  it('a holder sees the runtime rows under the extents they hold', async () => {
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/mud/lib/lounge']);
    const rows = await DiagnosticApi.list({ source: 'runtime' });
    expect(rows.map((r) => r.path)).toEqual(['/mud/lib/lounge/Bar.ts']);
  });

  it('the wizard axis changes nothing a reader sees', async () => {
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([]);
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    expect((await DiagnosticApi.list({})).map((r) => r.source)).toEqual(['compile']);
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/mud']);
    expect(await DiagnosticApi.list({})).toHaveLength(2); // runtime + compile
  });

  it('a pack channel\'s rows go to the pack\'s maintainers', async () => {
    await DiagnosticApi.record({ path: null, channel: 'pack.lounge', message: 'conflict' });
    vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue([]);
    vi.spyOn(PackApi, 'maintainersOf').mockResolvedValue({
      maintainers: { group: '/test/groups/lounge' },
      staffed: true,
      fallback: { organization: '/compact/executive/organization/prime-minister' },
    });
    const member = vi.spyOn(GroupApi, 'isMember').mockResolvedValue(true);
    expect((await DiagnosticApi.list({ source: 'runtime' })).map((r) => r.channel)).toEqual(['pack.lounge']);
    expect(member).toHaveBeenCalledWith('/platform/agent/Avatar/alice', '/test/groups/lounge');
    member.mockResolvedValue(false);
    expect(await DiagnosticApi.list({ source: 'runtime' })).toEqual([]);
  });

  it('a non-wizard sees compile rows (no redaction — wizard-axis D14)', async () => {
    const rows = await DiagnosticApi.list({});
    expect(rows).toHaveLength(2);
    expect(await DiagnosticApi.list({ source: 'compile' })).toHaveLength(1);
  });

  it('filters by channel', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    const rows = await DiagnosticApi.list({ channels: ['zone.lounge'] });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.channel).toBe('zone.lounge');
  });
});

describe('DiagnosticApi.withReference', () => {
  /** As the log asks it: nobody else may. */
  const asLog = (refs: string[]) => asModule('/platform/idea/api/RecordLogic#RecordLogic', () => DiagnosticApi.withReference(refs));

  it('is the log’s alone', () => {
    expect(() => asModule('/test/x#X', () => DiagnosticApi.withReference(['7QF2']))).toThrow(/denied/i);
  });

  it('⭐ finds the row a person was given the reference of, by the listing’s own rule, whatever the case typed', async () => {
    await DiagnosticApi.record({ path: '/mud/lib/lounge/Bar.ts', message: 'theirs', ref: '7QF2' });
    await DiagnosticApi.record({ path: '/mud/lib/lounge/Bar.ts', message: 'another', ref: 'K3M9' });
    const held = vi.spyOn(AccessApi, 'heldExtents').mockResolvedValue(['/mud/lib/lounge']);
    const mine = (await DiagnosticApi.list({})).filter((r) => r.source === 'runtime');
    expect(mine.length).toBeGreaterThan(0);
    expect((await asLog(['7qf2'])).map((r) => r.message)).toEqual(['theirs']);
    expect(await asLog([])).toEqual([]);
    held.mockResolvedValue([]);
    expect(await asLog(['7QF2'])).toEqual([]);
  });
});

describe('DiagnosticApi.clear', () => {
  beforeEach(async () => {
    await DiagnosticApi.record({ path: '/mud/lib/lounge/Bar.ts', message: 'a' });
  });

  it('lets the author of the path clear it', async () => {
    // authorOf returns '/platform/agent/Avatar/alice' === actor templatePath.
    const n = await DiagnosticApi.clear('/mud/lib/lounge/Bar.ts');
    expect(n).toBe(1);
    expect(store).toHaveLength(0);
  });

  it('denies a non-author non-wizard (returns -1)', async () => {
    vi.spyOn(ProvenanceApi, 'authorOf').mockResolvedValue('/platform/agent/Avatar/bob');
    const n = await DiagnosticApi.clear('/mud/lib/lounge/Bar.ts');
    expect(n).toBe(-1);
    expect(store).toHaveLength(1);
  });

  it('lets a title holder over the path clear it', async () => {
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    vi.spyOn(ProvenanceApi, 'authorOf').mockResolvedValue('/platform/agent/Avatar/bob');
    const n = await DiagnosticApi.clear('/mud/lib/lounge/Bar.ts');
    expect(n).toBe(1);
  });

  it('⭐ refuses a wizard who neither holds the path nor authored it (wizard-axis D14)', async () => {
    vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(true);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(false);
    vi.spyOn(ProvenanceApi, 'authorOf').mockResolvedValue('/platform/agent/Avatar/bob');
    expect(await DiagnosticApi.clear('/mud/lib/lounge/Bar.ts')).toBe(-1);
  });
});
