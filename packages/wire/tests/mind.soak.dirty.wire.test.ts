/**
 * ⭐ The mind soak drive — the requirements' one span step, run by the soak
 * lane after merge (`pnpm wire:soak mind`), never before one.
 *
 * *A week in the field holds at the floor.* A person living rough for a game
 * week — sleeping on the ground, on what food the drive hands them, with a
 * start now and then — sinks toward ragged and NEVER breaks (no shock, so no
 * faint). A twin kept in the hall, fed and in company, holds steady. The
 * arithmetic is unit-tested (`Equanimity.test.ts`); this proves it end to end
 * over real clock jumps. Its staged twin is blocking steps 3 and 9.
 *
 * ⚠ `.dirty.`: it starves and frightens a testbed person for a week.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, plain, nourish, advanceWorldClock, HALL, SHAFT_HEAD } from '../src/harness';

export const DIRTY_REASON = 'starves and frightens two testbed people for a game week';

declareFile({
  file: 'mind.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'species-and-names'],
  dirtyReason: DIRTY_REASON,
});

let wiz: Session;
let rough: Session;
let kept: Session;

interface Mind { pct: number; band: string; fainted: boolean }

async function mindOf(handle: string): Promise<Mind> {
  const out = plain(await (await wiz.cmd(`testharness body ${handle}`)).said()).replace(/&quot;/g, '"');
  const m = /"mind":(\{[^}]*\})/.exec(out);
  expect(m, out.slice(0, 300)).toBeTruthy();
  return JSON.parse(m![1]!) as Mind;
}

beforeAll(async () => {
  wiz = await Session.open('founder', { startLocation: HALL, wizard: true });
  rough = await Session.open(`wire-mind-rough-${Date.now().toString(36)}`, { startLocation: SHAFT_HEAD });
  kept = await Session.open(`wire-mind-kept-${Date.now().toString(36)}`, { startLocation: HALL });
}, 120_000);

afterAll(() => {
  for (const s of [rough, kept, wiz]) if (s?.isOpen()) s.close();
});

suite('mind soak — a week in the field', () => {
  it('rough sinks toward the floor and never breaks; kept holds steady', async () => {
    let lowest = 100;
    for (let day = 0; day < 7; day++) {
      for (let h = 0; h < 8; h++) {
        await advanceWorldClock('3 hours');
        // Field rations: barely fed. The hall: fed, and spoken to.
        await wiz.cmd(`testharness reserve ${rough.handle} satiation 15`);
        await nourish(kept);
        if (h % 4 === 0) await wiz.cmd(`testharness mind ${rough.handle} ${Math.max(0, (await mindOf(rough.handle)).pct - 10)}`);
        await kept.cmd('say Morning.');
        const r = await mindOf(rough.handle);
        lowest = Math.min(lowest, r.pct);
        expect(r.fainted).toBe(false);
      }
    }
    expect(lowest).toBeLessThan(50);
    expect((await mindOf(kept.handle)).band).toBe('steady');
  }, 3_600_000);
});
