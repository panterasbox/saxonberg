/**
 * Where the archive's copies are read and landed (archive plan D9, D10):
 * every collection read raw, the box keeps the newest fourteen, and the
 * off-box stand-in never overwrites a copy and drops one only once it is
 * past its days.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Db } from 'mongodb';
import { ArchiveStore, KEEP_ON_BOX } from '../ArchiveStore';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 6, 4, 0);

function fakeDb(collections: Record<string, Array<Record<string, unknown>>>): Db {
  return {
    listCollections: () => ({
      toArray: async () => Object.keys(collections).map((name) => ({ name })),
    }),
    collection: (name: string) => ({
      find: () => ({ toArray: async () => collections[name] ?? [] }),
    }),
  } as unknown as Db;
}

let box: string;
let off: string;
let store: ArchiveStore;

beforeEach(() => {
  box = mkdtempSync(join(tmpdir(), 'archive-box-'));
  off = mkdtempSync(join(tmpdir(), 'archive-off-'));
  store = new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(off).href, offBoxDays: 30 });
});

describe('reading', () => {
  it('reads every collection, including one no schema doc names, and skips system.*', async () => {
    const all = await ArchiveStore.readAll(
      fakeDb({
        users: [{ _id: 1 }],
        some_collection_added_next_month: [{ _id: 'x' }, { _id: 'y' }],
        'system.views': [{ _id: 'v' }],
      }),
    );
    expect(Object.keys(all).sort()).toEqual(['some_collection_added_next_month', 'users']);
    expect(all.some_collection_added_next_month).toHaveLength(2);
  });
});

describe('names', () => {
  it('names a copy by its UTC minute and reads the time back', () => {
    const name = ArchiveStore.nameFor(T0 + 12_345);
    expect(name).toBe('archive-2026-12-06T0400Z.age');
    expect(ArchiveStore.timeOf(name)).toBe(T0);
    expect(ArchiveStore.timeOf('notes.txt')).toBeNull();
  });
});

describe('landing', () => {
  it('lands on the box and off it', async () => {
    const landing = await store.land(new Uint8Array([1, 2, 3]), T0);
    expect(landing).toEqual({ name: 'archive-2026-12-06T0400Z.age', box: true, offBox: true });
    expect(store.boxCopies()).toEqual([landing.name]);
    expect(readdirSync(off)).toEqual([landing.name]);
  });

  it('the box keeps the newest fourteen', async () => {
    for (let d = 0; d < KEEP_ON_BOX + 3; d++) await store.land(new Uint8Array([d]), T0 + d * DAY);
    const kept = store.boxCopies();
    expect(kept).toHaveLength(KEEP_ON_BOX);
    expect(kept[0]).toBe(ArchiveStore.nameFor(T0 + (KEEP_ON_BOX + 2) * DAY));
    expect(kept).not.toContain(ArchiveStore.nameFor(T0));
  });

  it('⭐ the stand-in refuses to overwrite a copy; the box still keeps it', async () => {
    writeFileSync(join(off, ArchiveStore.nameFor(T0)), 'already here');
    const landing = await store.land(new Uint8Array([9]), T0);
    expect(landing).toMatchObject({ box: true, offBox: false, failure: 'off-box-refused' });
    expect(store.boxCopies()).toHaveLength(1);
  });

  it('an unreachable off-box store is an answer, not a throw', async () => {
    const lost = new ArchiveStore({ dir: box, offBoxUrl: pathToFileURL(join(off, 'gone')).href });
    expect(await lost.land(new Uint8Array([1]), T0)).toMatchObject({
      box: true,
      offBox: false,
      failure: 'off-box-unreachable',
    });
  });

  it('a box that will not take the file says so', async () => {
    const file = join(box, 'not-a-dir');
    writeFileSync(file, 'x');
    const broken = new ArchiveStore({ dir: file, offBoxUrl: pathToFileURL(off).href });
    expect(await broken.land(new Uint8Array([1]), T0)).toMatchObject({ box: false, failure: 'box-write' });
  });

  it('the stand-in drops a copy only once it is more than its days old', async () => {
    for (let d = 0; d <= 31; d++) await store.land(new Uint8Array([d]), T0 + d * DAY);
    // On night 31 the first night's copy is 31 days old and leaves; night 1's (30 days) stays.
    expect(existsSync(join(off, ArchiveStore.nameFor(T0)))).toBe(false);
    expect(existsSync(join(off, ArchiveStore.nameFor(T0 + DAY)))).toBe(true);
    expect(readdirSync(off)).toHaveLength(31);
  });
});
