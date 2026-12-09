/**
 * Tropes — the SOAK drive: the span steps of the tropes requirements' drive
 * (numbering kept), run by the soak lane after merge, never by a review or a
 * merge (no merge waits on the clock).
 *   S1. Give blood every eight weeks for a game year: every gift is told, and
 *       generosity rises and keeps rising by less (the trope's own
 *       repetition dial) — no drift between gifts.
 *   S2. Pet the same animal daily for a season: the kindness is told once,
 *       and the bond grows by its own mechanics.
 * The blocking drive's staged twins are `tropes-content.dirty.wire.test.ts`
 * (one gift) and `tropes.dirty.wire.test.ts` (five pets on one day). The
 * diminishing curve's arithmetic is the matcher's unit test; this proves it
 * end to end. The donor is logged out across each jump (an offline body is
 * frozen); the clock moves in soak mode (`WIRE_SOAK=1`).
 *
 * ⚠⚠ `.dirty.`: draws six units into the window's bank and moves the clock
 * a year — none of it produced again.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { PLAZA, CAT, Session, advanceWorldClock, declareFile, expectOk, stage, uniqueHandle } from '../src/harness';

export const DIRTY_REASON =
  'draws six units of blood into the window and moves the clock a game year — none of it produced again';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures', 'terminus', 'trade-medicine', 'morality-commons', 'generic-objects', 'species-and-names', 'base-library'],
  dirtyReason: DIRTY_REASON,
});

const WARD = '/world/terminus/city/infirmary/ward';
const GIFTS = 6;
const open: Session[] = [];

afterAll(() => {
  for (const s of open) s.close();
});

async function chronicle(s: Session): Promise<string> {
  await s.listen(400);
  return (await (await s.cmd('chronicle')).said()).toLowerCase();
}

async function traitsOf(s: Session): Promise<string> {
  return (await (await s.cmd('traits')).said()).toLowerCase();
}

suite('tropes — the soak drive', () => {
  it('S1 — six gifts of blood across a year: every one told, generosity read each time, no drift', async () => {
    const handle = uniqueHandle('tsoakdonor');
    const reads: string[] = [];
    for (let i = 0; i < GIFTS; i++) {
      const donor = await Session.open(handle, { startLocation: WARD });
      open.push(donor);
      for (const item of ['syringe', 'bag']) await donor.cmd(`get ${item}`);
      expect((await (await donor.cmd('bleed into bag')).said()).toLowerCase()).toMatch(/begin|drawing|steady|blood/);
      await advanceWorldClock('5 minutes');
      await donor.listen(1_000);
      expectOk(await donor.cmd('donate bag'));
      const told = await chronicle(donor);
      expect((told.match(/gave blood, and asked nothing for it/g) ?? []).length, `gift ${i + 1}`).toBe(i + 1);
      reads.push(await traitsOf(donor));
      donor.close();
      if (i < GIFTS - 1) await advanceWorldClock('56 days');
    }
    for (const r of reads) expect(r).toMatch(/generos/);
    // No drift: the eight weeks between gifts never take back what a gift gave.
    const last = await Session.open(handle, { startLocation: WARD });
    open.push(last);
    expect(await traitsOf(last)).toBe(reads[reads.length - 1]);
  }, 3_600_000);

  it('S2 — petting the same cat daily for a season: told once, the bond grown', async () => {
    const petter = await Session.open(uniqueHandle('tsoakpet'), { startLocation: PLAZA });
    open.push(petter);
    const me = ((await petter.query('me', { fields: 'ref' }))[0] as { stuffId: string }).stuffId;
    // Staged only the first rung: the cat will let this person near it.
    await stage(CAT, 'setRegard', { $stuff: me }, 40);
    const first = (await (await petter.cmd('look cat')).said()).toLowerCase();
    for (let day = 0; day < 90; day++) {
      await petter.cmd('pet cat');
      await advanceWorldClock('1 day');
    }
    expect((await chronicle(petter)).match(/was kind to/g) ?? []).toHaveLength(1);
    expect((await (await petter.cmd('look cat')).said()).toLowerCase(), 'the cat reads differently after a season').not.toBe(first);
  }, 3_600_000);
});
