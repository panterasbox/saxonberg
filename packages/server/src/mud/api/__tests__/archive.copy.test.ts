/**
 * The nightly copy (durable-record W2, D9–D11) end to end over real files
 * and a real bare repository: sealed, kept on the box, pushed, recorded —
 * and a failed push said, with the box copy standing. Fired as the test
 * world fires it (`testharness archive-night` → the warden's night).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { ObjectId } from 'mongodb';
import ArchiveWarden from '../../platform/idea/ArchiveWarden';
import { TestHarnessApi } from '../test-harness';
import { ArchiveApi } from '../archive';
import { AppApi } from '../app';
import { StuffApi } from '../stuff';
import { ScheduleApi } from '../schedule';
import { CompactApi } from '../compact';
import { Collections } from '../../lib/persistence/Collections';
import { RecordCopy } from '../../../backend/RecordCopy';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';

let db: RecordTestDb;
let dir: string;
let remote: string;
let identity: string;
let warden: ArchiveWarden;

beforeEach(async () => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  db.reset();
  dir = mkdtempSync(join(tmpdir(), 'archive-'));
  remote = join(dir, 'remote.git');
  execFileSync('git', ['init', '--bare', '--initial-branch=main', remote], { stdio: 'ignore' });
  identity = await generateX25519Identity();
  process.env.ARCHIVE_RECIPIENT = await identityToRecipient(identity);
  process.env.ARCHIVE_DIR = join(dir, 'box');
  process.env.ARCHIVE_REPO_URL = remote;
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(CompactApi, 'officeHolderOf').mockResolvedValue({ kind: 'founder', officeKey: 'archivist', holderPlayerId: null });
  vi.spyOn(ScheduleApi, 'schedule').mockReturnValue({ id: 1 } as never);
  vi.spyOn(ScheduleApi, 'cancel').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  warden = makeStuff(() => new ArchiveWarden());
  const find = StuffApi.findByTemplatePath.bind(StuffApi);
  vi.spyOn(StuffApi, 'findByTemplatePath').mockImplementation(((p: string) =>
    p === '/platform/idea/ArchiveWarden' ? warden : find(p)) as never);
  db.seed(Collections.Users, [
    { _id: '64b0000000000000000000aa', playerIds: ['p-1'], compactPlayerId: 'p-1' },
    { playerIds: ['p-2'] },
  ]);
  db.seed(Collections.RenownEvents, [{ subject: '/platform/agent/Avatar/p-1', weight: 2 }]);
  db.seed(Collections.HolderSnapshots, [
    { scope: '/platform/agent/Avatar/p-1', owner: '/platform/agent/Avatar/p-1', writtenAt: 9,
      state: { NamedMixin: { fields: { name: 'Wren' } }, ContainerMixin: { contents: [{ templatePath: '/coin' }] } } },
    { scope: '/test/a/room', owner: '/test/a/room', state: {} },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  delete process.env.ARCHIVE_RECIPIENT;
  delete process.env.ARCHIVE_DIR;
  delete process.env.ARCHIVE_REPO_URL;
});

describe('the nightly copy', () => {
  it('lands on the box and in the archive repo, encrypted, with its entry', async () => {
    await TestHarnessApi.stageArchiveNight();

    const [row] = db.all(Collections.ArchiveEvents);
    expect(row).toMatchObject({ kind: 'copy', outcome: 'ok', facts: { identities: 2, standing: 1, box: true, repo: true } });
    expect(row).not.toHaveProperty('by');
    const files = readdirSync(join(dir, 'box', 'copies'));
    expect(files).toHaveLength(1);
    const bytes = readFileSync(join(dir, 'box', 'copies', files[0]!));
    expect((row!.facts as { fingerprint: string }).fingerprint).toBe(RecordCopy.sha256(bytes));
    // In the repo's history: one commit, the same file.
    const log = execFileSync('git', ['--git-dir', remote, 'log', '--oneline', 'main'], { encoding: 'utf-8' });
    expect(log.trim().split('\n')).toHaveLength(1);
    const pushed = execFileSync('git', ['--git-dir', remote, 'show', 'main:record.age']);
    expect(RecordCopy.sha256(pushed)).toBe(RecordCopy.sha256(bytes));
    // ⭐ Not readable without the key; opened with it, it holds no goods.
    expect(bytes.toString('utf-8')).not.toContain('Wren');
    const opened = await RecordCopy.open(bytes, identity);
    const records = opened.collections[Collections.HolderSnapshots]!;
    expect(records).toHaveLength(1);
    expect(records[0]!.state).toEqual({ NamedMixin: { fields: { name: 'Wren' } } });
    expect(opened.collections).toHaveProperty(Collections.ArchiveEvents);
    // ⭐ The stored _id type, not the string `PersistApi.find` hands back.
    const ids = opened.collections[Collections.Users]!.map((u) => u._id);
    expect(ids.some((id) => id instanceof ObjectId && id.toHexString() === '64b0000000000000000000aa')).toBe(true);
  });

  it('a push the repo cannot take is said; the box copy stands', async () => {
    renameSync(remote, `${remote}.away`);
    await TestHarnessApi.stageArchiveNight();
    const [row] = db.all(Collections.ArchiveEvents);
    expect(row).toMatchObject({ kind: 'copy', outcome: 'failed', facts: { box: true, repo: false, failure: 'repo-unreachable' } });
    expect(readdirSync(join(dir, 'box', 'copies'))).toHaveLength(1);
    const d = await ArchiveApi.dashboard();
    expect(d.lastCopy!.outcome).toBe('failed');
  });

  it('the box keeps the newest fourteen', async () => {
    const copies = join(dir, 'box', 'copies');
    execFileSync('mkdir', ['-p', copies]);
    for (let i = 1; i <= 20; i++) writeFileSync(join(copies, `record-2026-01-${String(i).padStart(2, '0')}.age`), 'x');
    await TestHarnessApi.stageArchiveNight();
    const left = readdirSync(copies).sort();
    expect(left).toHaveLength(14);
    expect(left[0]).toBe('record-2026-01-08.age');
    expect(existsSync(join(copies, 'record-2026-01-07.age'))).toBe(false);
  });

  it('⭐ a server that copied before and missed a night copies it late at boot; a fresh one does not', async () => {
    await warden.onCreate();
    expect(db.all(Collections.ArchiveEvents)).toHaveLength(0);
    db.seed(Collections.ArchiveEvents, [{ at: Date.now() - 3 * 86_400_000, kind: 'copy', outcome: 'ok', facts: {} }]);
    await warden.onCreate();
    const late = db.all(Collections.ArchiveEvents).find((r) => (r.facts as { late?: boolean }).late);
    expect(late).toMatchObject({ kind: 'copy', facts: { late: true } });
  });
});
