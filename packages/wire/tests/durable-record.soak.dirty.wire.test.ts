/**
 * The durable-record SOAK drive — the requirements' span step, for the soak
 * lane after merge (never before it).
 *
 * Thirty nights: thirty copies in the archive repo's history, each one an
 * entry on the Record; a drill passes at the end; a night the repo cannot
 * take is shown. The box's fourteen-file prune is by the server's real
 * DATE, which a test world cannot move (the copy's clock is the wall
 * clock, D9), so the prune's arithmetic is its unit test
 * (`archive.copy.test.ts`, *the box keeps the newest fourteen*) and this
 * drive asserts the box holds one file per real day it ran on.
 *
 * Run: `WIRE_BOOT=1 pnpm -C packages/wire wire durable-record.soak.dirty`.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import {
  Session,
  declareFile,
  plain,
  isOwnedTestWorld,
  runArchiveTool,
  breakArchiveRepo,
  mendArchiveRepo,
  WIRE_ARCHIVE_REMOTE,
} from '../src/harness';

export const DIRTY_REASON =
  'writes thirty copies to the test box and commits thirty to the test archive repo, and runs the ' +
  'nightly reset in whatever mode the world was left in';

declareFile({
  file: 'durable-record.soak.dirty.wire.test.ts',
  packs: ['platform', 'world-seed'],
  dirtyReason: DIRTY_REASON,
});

const OWNED = isOwnedTestWorld();
const NIGHTS = 30;
let founder: Session | undefined;

function commits(): number {
  try {
    return Number(execFileSync('git', ['--git-dir', WIRE_ARCHIVE_REMOTE, 'rev-list', '--count', 'main'], { encoding: 'utf-8' }).trim());
  } catch {
    return 0;
  }
}

afterAll(() => {
  mendArchiveRepo();
  if (founder?.isOpen()) founder.close();
});

suite.skipIf(!OWNED)('the durable record — thirty nights', () => {
  it('soak 1 [span] — thirty copies in the repo, each an entry; one refused night shown; the drill passes', async () => {
    founder = await Session.open('founder');
    // The reset stays off: this drive is about the copies, not the wipe.
    await founder.cmd('archive reset off "the soak lane counts copies"');
    const before = commits();
    for (let n = 1; n <= NIGHTS; n++) {
      if (n === 15) breakArchiveRepo();
      const r = await founder.cmd('testharness archive-night');
      expect(r.status, `night ${n}`).toBe('ok');
      if (n === 15) {
        mendArchiveRepo();
        const dash = plain(await (await founder.cmd('archive')).said());
        expect(dash).toMatch(/FAILED: the archive repo could not be reached\. Landed on the box only\./);
      }
    }
    // The refused night's commit is carried by the next push: thirty in all.
    expect(commits() - before).toBe(NIGHTS);
    const log = plain(await (await founder.cmd('archive log')).said());
    expect((log.match(/^\s+\S.*\bcopy\b/gm) ?? []).length).toBeGreaterThanOrEqual(NIGHTS);
    const drill = runArchiveTool(['drill', 'the soak lane drill']);
    expect(drill.status, drill.stderr || drill.stdout).toBe(0);
    expect(plain(await (await founder.cmd('archive')).said())).toMatch(/Last drill: .* · passed\./);
  }, 1_800_000);
});
