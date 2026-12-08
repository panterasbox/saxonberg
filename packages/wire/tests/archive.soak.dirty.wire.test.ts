/**
 * The archive — **the soak drive** (archive requirements § Soak drive): thirty
 * nights of copies. The 31st-oldest leaves off-box storage when its retention
 * ends, the box keeps the newest 14, and no copy is ever altered.
 *
 * Staged here with `testharness archive-night <days-ahead>` against the
 * harness's off-box stand-in. In the soak lane the real bucket's lifecycle
 * rule is checked against its own listing as well.
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> npx vitest run
 * tests/archive.soak.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  Session,
  declareFile,
  expectOk,
  restartWorld,
  stopWorld,
  resetArchiveFixture,
  runArchiveTool,
  archiveCopies,
  offBoxPath,
  BANK,
} from '../src/harness';

export const DIRTY_REASON = 'writes thirty-two copy rows and a re-key to archive_events, which a reset never takes';

declareFile({
  file: 'archive.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

let p: Session;

const digest = (name: string): string => createHash('sha256').update(readFileSync(offBoxPath(name))).digest('hex');

suite('the archive — the soak drive', () => {
  beforeAll(async () => {
    await stopWorld();
    resetArchiveFixture();
    expect(runArchiveTool(['keygen']).status).toBe(0);
    await restartWorld();
    p = await Session.open('founder', { startLocation: BANK });
  }, 2_400_000);

  afterAll(() => {
    if (p?.isOpen()) p.close();
  });

  it('[span, staged] thirty nights: the 31st-oldest leaves off-box storage, the box keeps 14, no copy is altered', async () => {
    const seen = new Map<string, string>();
    for (let night = 0; night <= 31; night++) {
      expectOk(await p.cmd(`testharness archive-night ${night}`));
      const { offBox } = archiveCopies();
      for (const name of offBox) {
        const d = digest(name);
        const was = seen.get(name);
        if (was !== undefined) expect(d, `${name} was altered`).toBe(was);
        seen.set(name, d);
      }
    }
    const { box, offBox } = archiveCopies();
    expect(box).toHaveLength(14);
    // Night 0's copy is 31 days older than night 31's and has left; night 1's (30 days) stays.
    expect(offBox).toHaveLength(31);
    const first = [...seen.keys()].sort()[0]!;
    expect(offBox).not.toContain(first);
  }, 1_800_000);
});
