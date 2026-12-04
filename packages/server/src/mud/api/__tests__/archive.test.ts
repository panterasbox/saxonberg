/**
 * The Record (durable-record W1) — `ArchiveApi`: the Archivist's one act,
 * its refusals, and the dashboard's states, over an in-memory store.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ArchiveApi } from '../archive';
import { AppApi } from '../app';
import { CompactApi } from '../compact';
import { PlayerApi } from '../player';
import { StuffApi } from '../stuff';
import { ExecutionContextApi } from '../execution-context';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { Collections } from '../../lib/persistence/Collections';
import ArchiveEvent from '../../lib/archive/ArchiveEvent';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';

let db: RecordTestDb;
let settings: Record<string, string>;
let seated: boolean;
const rearm = vi.fn();

const ARCHIVIST = { getIdentityPath: () => '/platform/agent/Avatar/p-arch' };

beforeEach(() => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  db.reset();
  settings = {};
  seated = true;
  rearm.mockReset();
  vi.spyOn(AppApi, 'setting').mockImplementation((k: string) => settings[k] ?? '');
  vi.spyOn(AppApi, 'setSetting').mockImplementation(async (k: string, v: string, seat?: string) => {
    if (seat !== 'archivist' || !seated) return { ok: false, reason: 'not-seated', tier: 'C:archivist', whoSets: 'archivist' };
    settings[k] = v;
    return { ok: true, before: '' };
  });
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (_s, key) => seated && key === 'archivist');
  vi.spyOn(CompactApi, 'officeHolderOf').mockResolvedValue({ kind: 'founder', officeKey: 'archivist', holderPlayerId: null });
  vi.spyOn(PlayerApi, 'storedNameOf').mockResolvedValue('Wren');
  vi.spyOn(ExecutionContextApi, 'getActingAuthor').mockReturnValue(ARCHIVIST as never);
  vi.spyOn(StuffApi, 'findByTemplatePath').mockImplementation(((p: string) =>
    p === '/platform/idea/ArchiveWarden' ? { rearm, nextRunAt: () => null } : undefined) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.ARCHIVE_RECIPIENT;
  delete process.env.ARCHIVE_DIR;
});

describe('archive reset — the Archivist\'s one act', () => {
  it('refuses anyone who is not the Archivist, and writes nothing', async () => {
    seated = false;
    const a = await ArchiveApi.setReset('enforce', 'x');
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.refusal.reason).toBe('archive-not-archivist');
    expect(settings).toEqual({});
    expect(db.all(Collections.ArchiveEvents)).toHaveLength(0);
  });

  it('requires a reason, naming the mode', async () => {
    const a = await ArchiveApi.setReset('enforce', '  ');
    expect(a.ok).toBe(false);
    if (!a.ok) {
      expect(a.refusal.reason).toBe('archive-reason-required');
      expect(a.refusal.facts).toEqual({ mode: 'enforce' });
    }
  });

  it('refuses an hour that is not a whole hour of the day', async () => {
    for (const bad of ['25', '4:30', 'dawn', '-1']) {
      const a = await ArchiveApi.setReset('enforce', 'x', bad);
      expect(a.ok, bad).toBe(false);
      if (!a.ok) expect(a.refusal.reason).toBe('archive-bad-hour');
    }
  });

  it('sets the mode, the reason as the notice and the hour; re-arms; records who and why', async () => {
    const a = await ArchiveApi.setReset('enforce', '"the demo world resets nightly"', '05:00');
    expect(a).toMatchObject({ ok: true, mode: 'enforce', hour: 5 });
    expect(settings[AppSettingKeys.worldResetMode]).toBe('enforce');
    expect(settings[AppSettingKeys.worldResetPolicy]).toBe('the demo world resets nightly');
    expect(settings[AppSettingKeys.worldResetHour]).toBe('5');
    // ⭐ No restart: the run is re-armed at once.
    expect(rearm).toHaveBeenCalledTimes(1);
    const [row] = db.all(Collections.ArchiveEvents);
    expect(row).toMatchObject({
      kind: 'reset',
      outcome: 'ok',
      by: '/platform/agent/Avatar/p-arch',
      byDefault: true,
      reason: 'the demo world resets nightly',
      facts: { mode: 'enforce', hour: 5 },
    });
  });

  it('`4` and `04:00` are the same hour, and the default is 04:00', async () => {
    expect(await ArchiveApi.setReset('dry-run', 'x', '4')).toMatchObject({ hour: 4 });
    settings = {};
    expect(await ArchiveApi.setReset('off', 'x')).toMatchObject({ hour: 4 });
  });
});

describe('archive — the dashboard\'s states', () => {
  it('a server with nothing configured and nothing done', async () => {
    const d = await ArchiveApi.dashboard();
    expect(d.keeper).toEqual({ name: null, byDefault: true });
    expect(d.copiesConfigured).toBe(false);
    expect(d.lastCopy).toBeNull();
    expect(d.lastDrill).toBeNull();
    expect(d.reset).toMatchObject({ mode: 'off', hour: 4, next: '04:00' });
  });

  it('copies are configured by the key and the place, together', async () => {
    process.env.ARCHIVE_RECIPIENT = 'age1test';
    expect(ArchiveApi.copiesConfigured()).toBe(false);
    process.env.ARCHIVE_DIR = '/tmp/x';
    expect(ArchiveApi.copiesConfigured()).toBe(true);
  });

  it('a named Archivist, the last copy with its words, a failed drill, newest first', async () => {
    vi.mocked(CompactApi.officeHolderOf).mockResolvedValue({ kind: 'explicit', officeKey: 'archivist', holderPlayerId: 'p-arch' });
    const now = Date.now();
    await ArchiveEvent.of({
      at: now - 60_000, kind: 'copy', outcome: 'ok',
      facts: { identities: 412, standing: 1240, bytes: 1_887_437, fingerprint: '9f3c00000000a71e', box: true, repo: true },
    }).save();
    await ArchiveEvent.of({
      at: now - 5 * 86_400_000, kind: 'drill', outcome: 'failed', by: '/platform/agent/Avatar/p-arch', byDefault: false,
      reason: 'the monthly drill', facts: { fingerprint: 'ff', passed: false, failure: 'digest-mismatch' },
    }).save();
    const d = await ArchiveApi.dashboard();
    expect(d.keeper).toEqual({ name: 'Wren', byDefault: false });
    expect(d.lastCopy!.words).toMatchObject({
      counts: '412 identities, 1,240 standing entries',
      size: '1.8 MB',
      fingerprint: '9f3c…a71e',
      who: '',
    });
    expect(d.lastCopy!.words.when).toMatch(/today|yesterday/);
    expect(d.lastDrill!.words.ago).toBe(' (5 days ago)');
    expect(d.lastDrill!.words.who).toBe('Wren');
    expect(d.lastPassedDrillAt).toBeNull();
    expect(d.recent.map((a) => a.kind)).toEqual(['copy', 'drill']);
  });

  it('a row the box tool wrote reads back through the same class (D7)', async () => {
    // The tool writes with the driver: a plain object, no class.
    db.seed(Collections.ArchiveEvents, [
      { at: 5, kind: 'restore', outcome: 'ok', by: 'founder', byDefault: true, reason: 'the cluster was lost',
        facts: { fingerprint: 'ab', restored: { users: 3, renown_events: 0 }, skipped: 1 } },
    ]);
    const [act] = await ArchiveApi.log();
    expect(act).toMatchObject({ kind: 'restore', reason: 'the cluster was lost' });
    expect(act!.words).toMatchObject({ who: 'the founder', restored: '3 users' });
  });
});
