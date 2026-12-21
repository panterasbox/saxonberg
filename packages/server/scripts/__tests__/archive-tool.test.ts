/**
 * The archive's box tool (archive plan W6), over an in-memory database: the
 * six acts, every opening with both shares, a restore that only adds, and
 * a log that never holds a share.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { MongoClient } from 'mongodb';
import { generateX25519Identity, identityToRecipient } from 'age-encryption';
import { run, restoreInto, type ToolContext } from '../archive';
import { RecordCopy } from '../../src/backend/RecordCopy';
import { ArchiveStore } from '../../src/backend/ArchiveStore';
import { KeyShares } from '../../src/backend/KeyShares';

type Row = Record<string, unknown>;
type Store = Map<string, Map<string, Row[]>>;
let nextId = 0;

function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([k, v]) => JSON.stringify(row[k]) === JSON.stringify(v));
}

/** Just enough of the driver for the tool. */
function fakeClient(store: Store): MongoClient {
  const dbOf = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const cols = store.get(name)!;
    const col = (c: string) => {
      if (!cols.has(c)) cols.set(c, []);
      const rows = () => cols.get(c)!;
      const cursor = (filter: Row) => {
        let out = rows().filter((r) => matches(r, filter));
        const api = {
          sort: (spec: Record<string, number>) => {
            const [[k, dir]] = Object.entries(spec) as [[string, number]];
            out = [...out].sort((a, b) => ((a[k] as number) - (b[k] as number)) * dir);
            return api;
          },
          limit: (n: number) => {
            out = out.slice(0, n);
            return api;
          },
          toArray: async () => out.map((r) => ({ ...r })),
        };
        return api;
      };
      return {
        findOne: async (filter: Row) => rows().find((r) => matches(r, filter)) ?? null,
        insertOne: async (doc: Row) => {
          // As the driver does: a row with no `_id` is given one.
          rows().push({ _id: `id-${(nextId += 1)}`, ...doc });
          return { acknowledged: true };
        },
        insertMany: async (docs: Row[]) => {
          for (const doc of docs) rows().push({ _id: `id-${(nextId += 1)}`, ...doc });
          return { acknowledged: true };
        },
        find: (filter: Row = {}) => cursor(filter),
      };
    };
    return {
      collection: col,
      listCollections: () => ({ toArray: async () => [...cols.keys()].map((n) => ({ name: n })) }),
      dropDatabase: async () => {
        store.delete(name);
        return true;
      },
      admin: () => ({
        listDatabases: async () => ({ databases: [...store.keys()].map((n) => ({ name: n })) }),
      }),
    };
  };
  return { db: dbOf, close: async () => undefined } as unknown as MongoClient;
}

let store: Store;
let cwd: string;
let box: string;
let off: string;
let lines: string[];
let ctx: ToolContext;

function events(kind?: string): Row[] {
  const rows = store.get('world')?.get('archive_events') ?? [];
  return kind ? rows.filter((r) => r.kind === kind) : rows;
}

async function tool(...argv: string[]): Promise<number> {
  lines = [];
  return run(argv, ctx);
}

beforeEach(() => {
  store = new Map();
  store.set('world', new Map([
    ['users', [{ _id: 'u1', name: 'P' }, { _id: 'u2', name: 'W' }]],
    ['office_holders', []],
  ]));
  cwd = mkdtempSync(join(tmpdir(), 'archive-tool-'));
  box = mkdtempSync(join(tmpdir(), 'archive-tool-box-'));
  off = mkdtempSync(join(tmpdir(), 'archive-tool-off-'));
  lines = [];
  ctx = {
    env: {
      MONGODB_DATABASE: 'world',
      ARCHIVE_DIR: box,
      ARCHIVE_OFFBOX_URL: pathToFileURL(off).href,
      PORT: '1',
      DEPLOY_ENV: 'dev',
    },
    cwd,
    out: (l) => lines.push(l),
    connect: async () => fakeClient(store),
  };
  // Nothing answers on port 1: the world is down.
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('refused'));
});

/** keygen, then one copy sealed as the server seals it, on the box. */
async function keyedWithCopy(): Promise<string> {
  expect(await tool('keygen')).toBe(0);
  const recipient = /ARCHIVE_RECIPIENT=(\S+)/.exec(readFileSync(join(cwd, '.env'), 'utf-8'))![1]!;
  const store = new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(off).href });
  const all = await ArchiveStore.readAll(fakeClient(storeRef()).db('world'));
  const at = Date.UTC(2026, 11, 6, 4, 0);
  await store.land((await RecordCopy.seal(all, recipient, at)).bytes, at);
  return recipient;
}
const storeRef = () => store;

describe('keygen', () => {
  it('writes two 0600 shares, the env line and a re-key; prints the transcript and the SSM line', async () => {
    expect(await tool('keygen')).toBe(0);
    expect(lines[0]).toBe('Made the archive key and split it in two.');
    expect(lines[1]).toBe("  Prime Minister's share:  written to ./pm.share — keep it on your USB key and in your password manager");
    expect(lines[2]).toBe("  Archivist's share:       written to ./archivist.share — the Archivist's seat is vacant, so this is the Prime Minister's to keep");
    expect(lines[3]).toBe("The public key is in the box's config. Logged: re-key.");
    expect(lines[4]).toMatch(/aws ssm put-parameter --name \/saxonberg\/dev\/ARCHIVE_RECIPIENT .* --value age1/);
    for (const f of ['pm.share', 'archivist.share']) expect(statSync(join(cwd, f)).mode & 0o777).toBe(0o600);
    const env = readFileSync(join(cwd, '.env'), 'utf-8');
    const recipient = /ARCHIVE_RECIPIENT=(\S+)/.exec(env)![1]!;
    const [rekey] = events('re-key');
    expect(rekey).toMatchObject({ outcome: 'ok', facts: { recipient, key: KeyShares.keyOf(recipient), archivist: null } });
  });

  it('⭐ #282 the SSM path is the tree the box\'s env file was rendered from, never a production guess', async () => {
    delete ctx.env.DEPLOY_ENV;
    writeFileSync(join(cwd, '.env'), 'MONGODB_DATABASE=world\nDEPLOY_ENV=dev\n');
    expect(await tool('keygen')).toBe(0);
    expect(lines[4]).toMatch(/--name \/saxonberg\/dev\/ARCHIVE_RECIPIENT /);
  });

  it('⭐ #282 with no DEPLOY_ENV anywhere the line names no tree at all', async () => {
    delete ctx.env.DEPLOY_ENV;
    expect(await tool('keygen')).toBe(0);
    expect(lines[4]).not.toContain('/saxonberg/production/');
    expect(lines[4]).toContain('/saxonberg/<env>/ARCHIVE_RECIPIENT');
    expect(lines[4]).toContain('names no DEPLOY_ENV');
  });

  it('twice is refused', async () => {
    await tool('keygen');
    expect(await tool('keygen')).toBe(1);
    expect(lines[0]).toMatch(/already has a key/);
  });

  it('names the Archivist when the seat is filled', async () => {
    store.get('world')!.set('office_holders', [{ path: '/compact/offices/archivist', holderId: 'p-wren' }]);
    store.get('world')!.set('holder_snapshots', [
      { scope: '/platform/agent/Avatar/p-wren', state: { NamedMixin: { fields: { name: 'Wren' } } } },
    ]);
    await tool('keygen');
    expect(lines[2]).toMatch(/— hand it to Wren$/);
    expect(events('re-key')[0]).toMatchObject({ facts: { archivist: 'p-wren', archivistName: 'Wren' } });
  });
});

describe('drill', () => {
  it('passes with both shares, drops the scratch, and logs', async () => {
    await keyedWithCopy();
    expect(await tool('drill', '--shares', 'pm.share', 'archivist.share')).toBe(0);
    expect(lines).toEqual([
      expect.stringMatching(/^Opened \d+ Dec \d\d:\d\d's copy into a scratch database · \d+ collections · digest matches · scratch dropped\.$/),
      'Drill passed. Logged.',
    ]);
    expect(store.has('world_drill')).toBe(false);
    expect(events('drill')[0]).toMatchObject({ outcome: 'ok', facts: { passed: true, archivist: null } });
  });

  it('with one share is refused, and opens nothing', async () => {
    await keyedWithCopy();
    expect(await tool('drill', '--shares', 'pm.share')).toBe(1);
    expect(lines).toEqual(['Opening a copy takes both shares.']);
    expect(await tool('drill', '--shares', 'pm.share', 'pm.share')).toBe(1);
    expect(lines).toEqual(['Opening a copy takes both shares.']);
    expect(events('drill')).toHaveLength(0);
  });
});

describe('restore', () => {
  it('refuses while the world answers', async () => {
    await keyedWithCopy();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('ok'));
    expect(await tool('restore', 'the outage', '--shares', 'pm.share', 'archivist.share')).toBe(1);
    expect(lines).toEqual(['The world must be stopped first.']);
  });

  it('⭐ adds only what is missing and overwrites nothing; logs the cause last', async () => {
    await keyedWithCopy();
    const users = store.get('world')!.get('users')!;
    users.splice(1, 1); // u2 is lost
    users[0]!.name = 'P, renamed since the copy'; // u1 changed since: must survive
    expect(await tool('restore', 'the 6 Dec outage lost the ledger', '--shares', 'pm.share', 'archivist.share')).toBe(0);
    expect(lines[0]).toMatch(/^Restored from \d+ Dec \d\d:\d\d's copy: 1 rows added, 0 overwritten\. Logged\.$/);
    const back = store.get('world')!.get('users')!;
    expect(back.map((u) => u._id).sort()).toEqual(['u1', 'u2']);
    expect(back.find((u) => u._id === 'u1')!.name).toBe('P, renamed since the copy');
    const log = events();
    expect(log[log.length - 1]).toMatchObject({ kind: 'restore', reason: 'the 6 Dec outage lost the ledger', facts: { added: 1 } });
  });

  it('⭐ a restore over a seat now held by B never seats A beside B (the unique office key)', async () => {
    store.get('world')!.set('office_holders', [{ _id: 'h-a', path: '/compact/offices/archivist', holderId: 'p-a' }]);
    await keyedWithCopy();
    // Since the copy: A was dismissed and B seated (a new row, a new _id).
    store.get('world')!.set('office_holders', [{ _id: 'h-b', path: '/compact/offices/archivist', holderId: 'p-b' }]);
    expect(await tool('restore', 'the outage', '--shares', 'pm.share', 'archivist.share')).toBe(0);
    expect(store.get('world')!.get('office_holders')).toEqual([{ _id: 'h-b', path: '/compact/offices/archivist', holderId: 'p-b' }]);
  });

  it('restoreInto skips a row present by a unique key', async () => {
    const s: Store = new Map([['w', new Map([['users', [{ _id: 'a', email: 'x@y' }]]])]]);
    const db = fakeClient(s).db('w');
    const r = await restoreInto(db, { users: [{ _id: 'b', email: 'x@y' }] }, { users: [['email']] });
    expect(r).toMatchObject({ added: 0, skipped: 1 });
  });
});

describe('resplit', () => {
  it('refuses to re-split a pair that is not the current key', async () => {
    await keyedWithCopy();
    const { renameSync } = await import('node:fs');
    renameSync(join(cwd, 'pm.share'), join(cwd, 'old-pm.share'));
    renameSync(join(cwd, 'archivist.share'), join(cwd, 'old-archivist.share'));
    expect(await tool('rekey', 'a lost share')).toBe(0);
    expect(await tool('resplit', '--shares', 'old-pm.share', 'old-archivist.share')).toBe(1);
    expect(lines).toEqual(["These shares are not the archive's current key."]);
    expect(events('re-split')).toHaveLength(0);
  });

  it('splits the same key afresh; the old pair no longer combines with the new', async () => {
    const recipient = await keyedWithCopy();
    const oldPm = readFileSync(join(cwd, 'pm.share'), 'utf-8');
    expect(await tool('resplit', '--shares', 'pm.share', 'archivist.share')).toBe(0);
    expect(lines[0]).toMatch(/^Split the key afresh\. The Archivist's new share: \.\/archivist\.share — the Archivist's seat is vacant/);
    const pm = KeyShares.read(readFileSync(join(cwd, 'pm.share'), 'utf-8'));
    const ar = KeyShares.read(readFileSync(join(cwd, 'archivist.share'), 'utf-8'));
    expect(await identityToRecipient(await KeyShares.combine(pm, ar))).toBe(recipient);
    await expect(KeyShares.combine(KeyShares.read(oldPm), ar)).rejects.toThrow();
    expect(existsSync(join(cwd, 'pm.share.new'))).toBe(false);
    expect(events('re-split')).toHaveLength(1);
  });
});

describe('rekey', () => {
  it('refuses to replace the old shares (older copies still need them)', async () => {
    await tool('keygen');
    expect(await tool('rekey', "Wren's share was lost")).toBe(1);
    expect(lines[0]).toMatch(/already exists here; move the old shares away first/);
  });

  it('makes a new key, a copy under it at once, and old copies still open with old shares', async () => {
    await keyedWithCopy();
    const oldPm = KeyShares.read(readFileSync(join(cwd, 'pm.share'), 'utf-8'));
    const oldAr = KeyShares.read(readFileSync(join(cwd, 'archivist.share'), 'utf-8'));
    const { renameSync } = await import('node:fs');
    renameSync(join(cwd, 'pm.share'), join(cwd, 'old-pm.share'));
    renameSync(join(cwd, 'archivist.share'), join(cwd, 'old-archivist.share'));
    expect(await tool('rekey', "Wren's share was lost")).toBe(0);
    expect(lines[0]).toBe('Made a new key and split it in two. Copies from tonight use it; older copies keep the old key.');
    // ⭐ rekey's copy line, byte for byte, now that its body is the shared copyNow.
    expect(lines[lines.length - 1]).toBe("Made a copy under the new key. Restart the server so tonight's copy uses it.");
    const rekeys = events('re-key');
    expect(rekeys).toHaveLength(2);
    expect(rekeys[1]).toMatchObject({ reason: "Wren's share was lost" });
    const copies = events('copy');
    expect(copies).toHaveLength(1);
    expect((copies[0]!.facts as Row).key).toBe((rekeys[1]!.facts as Row).key);
    const oldest = new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(off).href }).boxCopies().slice(-1)[0]!;
    const opened = await RecordCopy.open(readFileSync(join(box, 'copies', oldest)), await KeyShares.combine(oldPm, oldAr));
    expect(opened.collections.users).toHaveLength(2);
  });
});

describe('copy (data-capacity D10)', () => {
  /** keygen, with the public key it wrote put in the tool's env. */
  async function keyed(): Promise<string> {
    expect(await tool('keygen')).toBe(0);
    const recipient = /ARCHIVE_RECIPIENT=(\S+)/.exec(readFileSync(join(cwd, '.env'), 'utf-8'))![1]!;
    ctx.env.ARCHIVE_RECIPIENT = recipient;
    return recipient;
  }

  it('lands a copy on the box and off it, logs it, and takes no share', async () => {
    const recipient = await keyed();
    expect(await tool('copy')).toBe(0);
    expect(lines).toEqual([
      expect.stringMatching(/^copy \d{4}-\d\d-\d\d \d\d:\d\d · \d+ collections · [\d.]+ (B|KB|MB|GB) · on the box and off it · logged$/),
    ]);
    const boxed = new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(off).href }).boxCopies();
    expect(boxed).toHaveLength(1);
    expect(existsSync(join(off, boxed[0]!))).toBe(true);
    const [row] = events('copy');
    expect(row).toMatchObject({
      outcome: 'ok',
      facts: { key: KeyShares.keyOf(recipient), box: true, offBox: true },
    });
    expect((row!.facts as Row).failure).toBeUndefined();
    expect(typeof (row!.facts as Row).fingerprint).toBe('string');
    expect((row!.facts as Row).bytes).toBeGreaterThan(0);
    expect((row!.facts as Row).collections).toBeGreaterThan(0);
  });

  it('refuses when copies are not configured, naming what is missing', async () => {
    await keyed();
    delete ctx.env.ARCHIVE_OFFBOX_URL;
    expect(await tool('copy')).toBe(1);
    expect(lines).toEqual(['ARCHIVE_OFFBOX_URL must be set: a copy seals to the public key and lands on the box and off it.']);
    delete ctx.env.ARCHIVE_RECIPIENT;
    expect(await tool('copy')).toBe(1);
    expect(lines[0]).toMatch(/^ARCHIVE_RECIPIENT, ARCHIVE_OFFBOX_URL must be set/);
    expect(events('copy')).toHaveLength(0);
  });

  it('refuses with no key in the log', async () => {
    ctx.env.ARCHIVE_RECIPIENT = await identityToRecipient(await generateX25519Identity());
    expect(await tool('copy')).toBe(1);
    expect(lines).toEqual(['The archive has no key yet; make one with `archive keygen`.']);
    expect(events('copy')).toHaveLength(0);
  });

  it("refuses a public key that is not the log's newest re-key, and writes nothing", async () => {
    const recipient = await keyed();
    ctx.env.ARCHIVE_RECIPIENT = await identityToRecipient(await generateX25519Identity());
    expect(await tool('copy')).toBe(1);
    expect(lines).toEqual([
      `ARCHIVE_RECIPIENT is not the archive's newest key; set it to the newest re-key's public key, ${recipient}.`,
    ]);
    expect(events('copy')).toHaveLength(0);
    expect(new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(off).href }).boxCopies()).toHaveLength(0);
  });

  it('a failed landing is a logged failed copy, a line saying so, and exit 1', async () => {
    await keyed();
    ctx.env.ARCHIVE_OFFBOX_URL = pathToFileURL(join(off, 'nowhere')).href;
    expect(await tool('copy')).toBe(1);
    expect(lines).toEqual([
      expect.stringMatching(/^copy \d{4}-\d\d-\d\d \d\d:\d\d · \d+ collections · .+ · FAILED \(off-box-unreachable\) · logged$/),
    ]);
    expect(events('copy')[0]).toMatchObject({
      outcome: 'failed',
      facts: { box: true, offBox: false, failure: 'off-box-unreachable' },
    });
  });
});

describe('the log', () => {
  it('never contains a share or a private key', async () => {
    await keyedWithCopy();
    await tool('drill', '--shares', 'pm.share', 'archivist.share');
    await tool('resplit', '--shares', 'pm.share', 'archivist.share');
    const shares = ['pm.share', 'archivist.share'].map((f) => KeyShares.read(readFileSync(join(cwd, f), 'utf-8')).hex);
    const text = JSON.stringify(events());
    for (const hex of shares) expect(text).not.toContain(hex);
    expect(text).not.toMatch(/AGE-SECRET-KEY/);
  });
});

describe('generateX25519Identity is the key', () => {
  it('a hand-written share file reads', async () => {
    const { pm } = await KeyShares.split(await generateX25519Identity());
    writeFileSync(join(cwd, 'x.share'), KeyShares.write(pm));
    expect(KeyShares.read(readFileSync(join(cwd, 'x.share'), 'utf-8')).seat).toBe('prime-minister');
  });
});
