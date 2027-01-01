/**
 * The archive (archive plan W5) — `ArchiveApi`'s copy and the words of
 * `archive` and `archive log`, over an in-memory store: every row of D16's
 * key table, a server not configured, a key that is not the log's newest,
 * a copy off-box storage refused, a late copy, and the log's lines.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { ArchiveApi } from '../archive';
import { AppApi } from '../app';
import { CompactApi } from '../compact';
import { PlayerApi } from '../player';
import { ParcelApi } from '../parcel';
import { StuffApi } from '../stuff';
import { MixinApi } from '../mixin';
import { CommandApi } from '../command';
import { Mml } from '../mml';
import { RecordApi } from '../record';
import { TestHarnessApi } from '../test-harness';
import { Collections } from '../../lib/persistence/Collections';
import ArchiveEvent, { type ArchiveEventFields } from '../../lib/archive/ArchiveEvent';
import { ArchiveStore } from '../../../backend/ArchiveStore';
import { KeyShares } from '../../../backend/KeyShares';
import { asModule } from '../../lib/security/__tests__/test-setup';
import { installRecordTestDb, type RecordTestDb } from '../../lib/persistence/__tests__/record-test-db';

let db: RecordTestDb;
let seat: string | null;
let recipient: string;
let box: string;
let off: string;

const NAMES: Record<string, string> = { 'p-wren': 'Wren', 'p-ash': 'Ash' };
const WORDS: Record<string, string> = {
  'archive-copy-off-box-refused': 'off-box storage refused it; kept on the box',
  'archive-copy-key-mismatch': "this server's key is not the archive's newest; no copy was made",
  'archive-drill-digest-mismatch': 'what was read back does not match the copy',
  'archive-copy-read-failed': 'the database could not be read; no copy was made',
};

/** A copy, through the gate's real caller: the harness night. */
async function night(): Promise<unknown> {
  return TestHarnessApi.stageArchiveNight(0);
}

async function key(fields: Partial<ArchiveEventFields> & { kind: 're-key' | 're-split'; archivist: string | null }): Promise<void> {
  await new ArchiveEvent({
    at: fields.at ?? Date.now() - 60_000,
    kind: fields.kind,
    outcome: 'ok',
    facts: {
      key: KeyShares.keyOf(recipient),
      ...(fields.kind === 're-key' ? { recipient } : {}),
      archivist: fields.archivist,
      archivistName: fields.archivist ? (NAMES[fields.archivist] ?? null) : null,
    } as never,
  }).save();
}

function configure(): void {
  process.env.ARCHIVE_RECIPIENT = recipient;
  process.env.ARCHIVE_DIR = box;
  process.env.ARCHIVE_OFFBOX_URL = pathToFileURL(off).href;
}

beforeEach(async () => {
  vi.restoreAllMocks();
  db = installRecordTestDb();
  db.reset();
  seat = null;
  recipient = await identityToRecipient(await generateX25519Identity());
  box = mkdtempSync(join(tmpdir(), 'archive-box-'));
  off = mkdtempSync(join(tmpdir(), 'archive-off-'));
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(CompactApi, 'seatWords').mockImplementation(async () =>
    seat ? `the Archivist (${NAMES[seat]})` : 'the Archivist (vacant — duties with the Prime Minister)',
  );
  vi.spyOn(CompactApi, 'officeHolderOf').mockImplementation((async (office: string) =>
    seat
      ? { kind: 'seated', office, holderPlayerId: seat }
      : { kind: 'vacant', office, dutiesWith: '/compact/offices/prime-minister' }) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'organization', templatePath: '/compact/executive/organization/archive' });
  vi.spyOn(StuffApi, 'singleton').mockResolvedValue({ getAppointingAuthority: () => ({ kind: 'office', office: 'archivist' }) } as never);
  vi.spyOn(MixinApi, 'isOrganization').mockReturnValue(true);
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => NAMES[id] ?? null);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string) =>
    WORDS[code] ? { line: Mml.text(WORDS[code]!), topic: 'shell.error' } : null) as never);
  vi.spyOn(ArchiveStore, 'readWorld').mockResolvedValue({
    users: [{ _id: 'u1' }],
    renown_events: [{ _id: 'r1' }, { _id: 'r2' }],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.ARCHIVE_RECIPIENT;
  delete process.env.ARCHIVE_DIR;
  delete process.env.ARCHIVE_OFFBOX_URL;
});

describe('a server with no key', () => {
  it('says copies are not configured and makes none', async () => {
    const d = await ArchiveApi.dashboard();
    expect(d.keptBy).toBe('The archive · kept by the Archivist (vacant — duties with the Prime Minister)');
    expect(d.key).toBeNull();
    expect(d.copy).toBe('Copies are not configured on this server.');
    expect(await night()).toBeNull();
    expect(db.all(Collections.ArchiveEvents)).toHaveLength(0);
  });

  it('the env alone is not enough: with no key on the log, no copy', async () => {
    configure();
    expect(await night()).toBeNull();
    expect(readdirSync(box)).toHaveLength(0);
  });
});

describe('the key line (D16)', () => {
  it('nobody took the share, seat vacant: the Prime Minister holds both', async () => {
    await key({ kind: 're-key', archivist: null });
    expect((await ArchiveApi.dashboard()).key).toBe(
      "Key: split in two · the Prime Minister holds both shares while the Archivist's seat is vacant",
    );
  });

  it('nobody took the share, seat filled: the gap', async () => {
    await key({ kind: 're-key', archivist: null });
    seat = 'p-wren';
    expect((await ArchiveApi.dashboard()).key).toBe(
      "Key: split in two · the Archivist's share is Wren's by title, but the key has not been re-split since Wren was appointed — the Prime Minister still holds both",
    );
  });

  it('the holder took it and still holds the seat: each holds one', async () => {
    await key({ kind: 're-key', archivist: null });
    await key({ kind: 're-split', archivist: 'p-wren', at: Date.now() - 1000 });
    seat = 'p-wren';
    expect((await ArchiveApi.dashboard()).key).toBe(
      'Key: split in two · the Prime Minister and the Archivist (Wren) each hold one',
    );
  });

  it('the holder took it and left: dismissed, not yet re-keyed', async () => {
    await key({ kind: 're-key', archivist: null, at: Date.now() - 120_000 });
    await key({ kind: 're-split', archivist: 'p-wren' });
    expect((await ArchiveApi.dashboard()).key).toBe(
      "Key: split in two · the Archivist's seat is vacant, but the key has not been re-keyed since Wren left it — Wren still holds a share",
    );
  });

  it('the holder took it and was replaced', async () => {
    await key({ kind: 're-key', archivist: null, at: Date.now() - 120_000 });
    await key({ kind: 're-split', archivist: 'p-wren' });
    seat = 'p-ash';
    expect((await ArchiveApi.dashboard()).key).toBe(
      "Key: split in two · the Archivist's share is Ash's by title, but the key has not been re-split since Ash was appointed — Wren still holds a share",
    );
  });
});

describe('the key in force', () => {
  it('a re-split of an OLD key does not count: the key line reads the current key\'s re-key', async () => {
    // The old key was re-split to Wren; then the key was re-made while the seat was vacant.
    await new ArchiveEvent({ at: Date.now() - 5000, kind: 're-split', outcome: 'ok', facts: { key: 'old-key', archivist: 'p-wren', archivistName: 'Wren' } }).save();
    await key({ kind: 're-key', archivist: null, at: Date.now() - 4000 });
    await new ArchiveEvent({ at: Date.now() - 3000, kind: 're-split', outcome: 'ok', facts: { key: 'old-key', archivist: 'p-wren', archivistName: 'Wren' } }).save();
    seat = 'p-wren';
    expect((await ArchiveApi.dashboard()).key).toBe(
      "Key: split in two · the Archivist's share is Wren's by title, but the key has not been re-split since Wren was appointed — the Prime Minister still holds both",
    );
  });

  it('never prints a player id where a name is missing', async () => {
    await key({ kind: 're-key', archivist: null, at: Date.now() - 4000 });
    await new ArchiveEvent({ at: Date.now() - 3000, kind: 're-split', outcome: 'ok', facts: { key: KeyShares.keyOf(recipient), archivist: 'p-gone', archivistName: null } }).save();
    seat = null;
    const d = await ArchiveApi.dashboard();
    expect(d.key).toBe(
      "Key: split in two · the Archivist's seat is vacant, but the key has not been re-keyed since the former Archivist left it — the former Archivist still holds a share",
    );
    const log = (await ArchiveApi.log()).map((a) => a.detail).join(' | ');
    expect(log).toContain('the Archivist took their share');
    expect(`${d.key} ${log}`).not.toContain('p-gone');
  });
});

describe('the copy', () => {
  it('lands on the box and off it and reads as the transcript', async () => {
    await key({ kind: 're-key', archivist: null });
    configure();
    const act = (await night()) as { kind: string } | null;
    expect(act?.kind).toBe('copy');
    expect(readdirSync(join(box, 'copies'))).toHaveLength(1);
    expect(readdirSync(off)).toHaveLength(1);
    const d = await ArchiveApi.dashboard();
    expect(d.copy).toMatch(/^Last copy: \d\d:\d\d today · 2 collections · \d+ B · fingerprint [0-9a-f]{4}…[0-9a-f]{4} · on the box and in off-box storage$/);
    expect(d.kept).toBe('Kept: the newest 14 on the box, 30 days off the box');
    expect(d.drill).toBe('Last drill: never');
    expect(d.restore).toBe('Last restore: never');
    const [line] = await ArchiveApi.log();
    expect(line?.day).toBe('today');
    expect(line?.detail).toMatch(/^2 collections · \d+ B · [0-9a-f]{4}…[0-9a-f]{4} · box \+ off-box$/);
  });

  it('a copy off-box storage refuses is FAILED and kept on the box', async () => {
    await key({ kind: 're-key', archivist: null });
    configure();
    const { writeFileSync } = await import('node:fs');
    // Tonight's name already taken off the box (every second of the next ten, so the clock turning over cannot dodge it).
    for (let s = 0; s < 10; s++) writeFileSync(join(off, ArchiveStore.nameFor(Date.now() + s * 1000)), 'already');
    await night();
    expect((await ArchiveApi.dashboard()).copy).toMatch(
      /^Last copy: FAILED at \d\d:\d\d today — off-box storage refused it; kept on the box$/,
    );
    expect(readdirSync(join(box, 'copies'))).toHaveLength(1);
  });

  it('⭐ a key that is not the log\'s newest records a failed copy and writes nothing', async () => {
    await key({ kind: 're-key', archivist: null });
    configure();
    process.env.ARCHIVE_RECIPIENT = await identityToRecipient(await generateX25519Identity());
    await night();
    expect(readdirSync(box)).toHaveLength(0);
    expect(readdirSync(off)).toHaveLength(0);
    expect((await ArchiveApi.dashboard()).copy).toMatch(
      /FAILED at .* — this server's key is not the archive's newest; no copy was made$/,
    );
  });

  it('a late copy says so', async () => {
    await key({ kind: 're-key', archivist: null });
    configure();
    await new ArchiveEvent({
      at: Date.now() - 1000, kind: 'copy', outcome: 'ok',
      facts: { collections: 58, bytes: 14_890_000, fingerprint: '9f3c0000000000a71e', key: 'k', box: true, offBox: true, late: true },
    }).save();
    expect((await ArchiveApi.dashboard()).copy).toMatch(/today \(late: the server was down at the hour\) · 58 collections · 14\.2 MB · fingerprint 9f3c…a71e · /);
    expect((await ArchiveApi.log())[0]?.detail).toMatch(/ · late$/);
  });

  it('⭐ a night that could not read the database is a failed copy on the log, not silence', async () => {
    await key({ kind: 're-key', archivist: null });
    configure();
    vi.spyOn(ArchiveStore, 'readWorld').mockRejectedValue(new Error('the cluster is away'));
    await night();
    expect((await ArchiveApi.dashboard()).copy).toMatch(/^Last copy: FAILED at \d\d:\d\d today — the database could not be read; no copy was made$/);
    expect(readdirSync(box)).toHaveLength(0);
  });

  it('the late copy reads the newest copy that LANDED, not a night that landed nowhere', async () => {
    // The last copy that landed is long gone; a failed one is from just now.
    // Read as the newest copy, the failed one would say the night was kept.
    await key({ kind: 're-key', archivist: null, at: 500 });
    configure();
    await new ArchiveEvent({ at: 1000, kind: 'copy', outcome: 'ok', facts: { collections: 1, bytes: 1, fingerprint: 'f', key: 'k', box: true, offBox: true } }).save();
    await new ArchiveEvent({ at: Date.now() - 1000, kind: 'copy', outcome: 'failed', facts: { collections: 0, bytes: 0, fingerprint: '', key: 'k', box: false, offBox: false, failure: 'key-mismatch' } }).save();
    await asModule('/platform/idea/registry/WorldClockRegistry', () => ArchiveApi.copyIfMissed());
    expect((await ArchiveApi.log())[0]?.detail).toMatch(/ · late$/);
  });

  it('never calls the nightly wipe', async () => {
    const wipe = vi.spyOn(RecordApi, 'wipe');
    await key({ kind: 're-key', archivist: null });
    configure();
    await night();
    expect(wipe).not.toHaveBeenCalled();
  });
});

describe('the log', () => {
  it('words a drill, a restore, a re-key and a re-split', async () => {
    const copyAt = new Date(2026, 11, 2, 4, 0).getTime();
    // The log adds the year to a day in another one: hold the clock in the copy's.
    vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 11, 6, 12, 0).getTime());
    await new ArchiveEvent({ at: copyAt + 1000, kind: 're-key', outcome: 'ok', facts: { key: 'k', recipient: 'age1x', archivist: null, archivistName: null }, reason: "Wren's share was lost" }).save();
    await new ArchiveEvent({ at: copyAt + 2000, kind: 'drill', outcome: 'ok', facts: { fingerprint: 'f', copyAt, passed: true, archivist: null, archivistName: null } }).save();
    await new ArchiveEvent({ at: copyAt + 3000, kind: 're-split', outcome: 'ok', facts: { key: 'k', archivist: 'p-wren', archivistName: 'Wren' } }).save();
    await new ArchiveEvent({ at: copyAt + 4000, kind: 'restore', outcome: 'ok', facts: { fingerprint: 'f', copyAt, added: 1204, perCollection: { users: 1204 }, skipped: 3, archivist: 'p-wren', archivistName: 'Wren' }, reason: 'the 6 Dec outage lost the ledger' }).save();
    const log = await ArchiveApi.log();
    expect(log.map((a) => a.kind)).toEqual(['restore', 're-split', 'drill', 're-key']);
    expect(log[0]!.detail).toBe('1,204 rows added, 0 overwritten · from 2 Dec 04:00\'s copy · "the 6 Dec outage lost the ledger"');
    expect(log[1]!.detail).toBe("Wren took the Archivist's share");
    expect(log[2]!.detail).toBe("passed · opened 2 Dec 04:00's copy · the Prime Minister and the Archivist's share (vacant)");
    expect(log[3]!.detail).toBe('the key was made and split · the Prime Minister, the Archivist\'s share (vacant) · "Wren\'s share was lost"');
    const d = await ArchiveApi.dashboard();
    expect(d.drill).toBe("Last drill: 2 Dec · passed · both shares (Prime Minister, Archivist's share held by the Prime Minister)");
    expect(d.restore).toBe('Last restore: 2 Dec · 1,204 rows added, 0 overwritten · "the 6 Dec outage lost the ledger"');
  });

  it('never holds a share or a private key', async () => {
    await key({ kind: 're-key', archivist: null });
    for (const row of db.all(Collections.ArchiveEvents)) {
      expect(JSON.stringify(row)).not.toMatch(/AGE-SECRET-KEY|SAXONBERG-ARCHIVE-SHARE/);
    }
  });
});
