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
import {
  PLAZA,
  CAT,
  Session,
  SEASON_STAGE_TIMEOUT_MS,
  advanceWorldClock,
  declareFile,
  dress,
  expectOk,
  hand,
  nourishCast,
  stage,
  stageSeason,
  storedRows,
  uniqueHandle,
} from '../src/harness';

export const DIRTY_REASON =
  'draws six units of blood into the window and moves the clock a game year — none of it produced again';

declareFile({
  file: import.meta.url,
  packs: ['platform', 'test-fixtures', 'trade-medicine', 'morality-commons', 'generic-objects', 'species-and-names', 'base-library'],
  dirtyReason: DIRTY_REASON,
});

const WARD = '/world/terminus/city/infirmary/ward';
const SYRINGE = '/trade/medicine/thing/syringe';
const BAG = '/trade/medicine/thing/blood-bag';
const GIFTS = 6;
/** The Gift of Blood's own dial (`tropes/the-gift-blood.yaml`): the write, and what each repeat keeps of it. */
const WRITE = 2;
const FALLOFF = 0.85;
const open: Session[] = [];

afterAll(() => {
  for (const s of open) s.close();
});

async function chronicle(s: Session): Promise<string> {
  await s.listen(400);
  return (await (await s.cmd('chronicle')).said()).toLowerCase();
}

/** How many gifts the chronicle tells, once it tells `n` (the telling follows the act by a beat). */
async function toldGifts(s: Session, n: number): Promise<number> {
  let count = 0;
  for (let i = 0; i < 20; i++) {
    count = ((await chronicle(s)).match(/gave blood, and asked nothing for it/g) ?? []).length;
    if (count >= n) break;
    await s.listen(500);
  }
  return count;
}

/**
 * ⭐ What each gift wrote of generosity, oldest first — the evidence rows
 * themselves (trait.md: a position is only ever read off them). ⚠ Not the
 * `traits` verb, which this read until #237: it names an axis past the
 * pronounced threshold, 25, and six gifts at the trope's dial come to about
 * eight. The blocking twin asserts that silence.
 */
function generosityOf(playerId: string): number[] {
  return storedRows('disposition_events', { trope: 'the-gift-blood', disposition: 'generosity' })
    .filter((row) => String(row.owner ?? '').endsWith(playerId))
    .sort((a, b) => Number(a.when ?? 0) - Number(b.when ?? 0))
    .map((row) => Number(row.valence));
}

suite('tropes — the soak drive', () => {
  it('S1 — six gifts of blood across a year: every one told, generosity read each time, no drift', async () => {
    const handle = uniqueHandle('tsoakdonor');
    let reads: number[] = [];
    for (let i = 0; i < GIFTS; i++) {
      const donor = await Session.open(handle, { startLocation: WARD });
      open.push(donor);
      // ⭐ Their own kit each time, as the blocking twin's donors bring it: the
      // ward's stock is two blood bags and a bag of saline, and by the third
      // gift `get bag` had lifted the saline, which the window rightly
      // refuses (#237). By id, for the same reason.
      if (i === 0) await hand(donor, SYRINGE);
      const bag = await hand(donor, BAG);
      expect((await (await donor.cmd(`bleed into #${bag}`)).said()).toLowerCase()).toMatch(/begin|drawing|steady|blood/);
      await advanceWorldClock('5 minutes');
      await donor.listen(1_000);
      expectOk(await donor.cmd(`donate #${bag}`));
      expect(await toldGifts(donor, i + 1), `gift ${i + 1}`).toBe(i + 1);
      // No drift: the eight weeks since the last gift took back nothing it gave.
      const now = generosityOf(donor.playerId);
      expect(now.slice(0, i), `gift ${i + 1}: the earlier gifts stand as they were`).toEqual(reads);
      expect(now, `gift ${i + 1}: one more line of generosity`).toHaveLength(i + 1);
      reads = now;
      donor.close();
      if (i < GIFTS - 1) await advanceWorldClock('56 days');
    }
    console.info(`[tropes soak] S1 generosity by gift: ${reads.join(' · ')}`);
    // Rising, and by less each time: the trope's dial, to the gift.
    reads.forEach((v, i) => expect(v, `gift ${i + 1}`).toBeCloseTo(WRITE * FALLOFF ** i, 2));
    // 280 game days between the first gift and the last, four jumps a day.
  }, 10_800_000);

  it('S2 — petting the same cat daily for a season: told once, the bond grown', async () => {
    // ⭐ Late spring, staged: S1 leaves the year in deep winter, and this is a
    // season spent standing in an open square.
    for (const s of open) s.close();
    await stageSeason(60, 100);
    const petter = await Session.open(uniqueHandle('tsoakpet'), { startLocation: PLAZA });
    open.push(petter);
    await dress(petter);
    const me = ((await petter.query('me', { fields: 'ref' }))[0] as { stuffId: string }).stuffId;
    // Staged only the first rung: the cat will let this person near it.
    await stage(CAT, 'setRegard', { $stuff: me }, 40);
    const first = (await (await petter.cmd('look cat')).said()).toLowerCase();
    let days = 0;
    for (let day = 0; day < 90; day++) {
      // The cat eats too: unfed, it is a corpse within the week (#237).
      await nourishCast(CAT);
      const petted = await petter.cmd('pet cat');
      if (petted.status === 'ok') days++;
      else console.info(`[tropes soak] S2 day ${day}: no petting — ${(await petted.said()).trim().slice(0, 200)}`);
      for (let q = 0; q < 4; q++) {
        await advanceWorldClock('6 hours');
        await nourishCast(CAT);
      }
    }
    // A cat keeps its own hours and may be off somewhere; most days it is not.
    // Until #237 nothing here noticed that no pet had ever landed.
    expect(days, 'days the cat was petted').toBeGreaterThan(60);
    expect((await chronicle(petter)).match(/was kind to/g) ?? []).toHaveLength(1);
    expect((await (await petter.cmd('look cat')).said()).toLowerCase(), 'the cat reads differently after a season').not.toBe(first);
  }, 10_800_000 + SEASON_STAGE_TIMEOUT_MS);
});
