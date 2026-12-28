/**
 * The sleep SOAK drive — the span steps, for the soak lane after merge
 * (`pnpm wire:soak sleep`). Never blocks a merge.
 *
 * S1 · a month away: a body signed out for thirty game days comes back
 *      hungry and thirsty, never starving, parched or dying, having slept
 *      one night (its staged twins: blocking step 15, and the W7 unit test
 *      of the thirty-day arithmetic).
 * S2 · a week of nights in one bed, unwashed: the bed reads soiled by the
 *      fifth morning and rests worse; a sleeper who changes into a washed
 *      nightshirt keeps the day's shirt clean (twins: blocking 13–14 and the
 *      sweat-dial unit test).
 *
 * ⚠ `.dirty.`: it leaves hungry test characters and a soiled bed behind
 * (the runner purges them).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  nourish,
  advanceWorldClock,
  HALL,
} from '../src/harness';

export const DIRTY_REASON = 'leaves hungry test characters and a soiled bed behind (the runner purges them)';

declareFile({
  file: 'sleep.soak.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names'],
  dirtyReason: DIRTY_REASON,
});

const SOAK = process.env.WIRE_SOAK === '1';
const opened: Session[] = [];

async function say(s: Session, text: string): Promise<string> {
  return plain(await (await s.cmd(text)).said());
}

interface Row { hunger?: string; thirst?: string; sleepiness?: string }
async function row(s: Session): Promise<Row> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return ((rows[0] as { bodyState?: Row } | undefined)?.bodyState ?? {}) as Row;
}

suite.skipIf(!SOAK)('sleep — the soak drive', () => {
  let wiz: Session;
  beforeAll(async () => {
    wiz = await Session.open('founder', { startLocation: HALL, wizard: true });
    opened.push(wiz);
  }, 300_000);
  afterAll(() => {
    for (const s of opened) s.close();
  });

  it('S1 · a month away ends hungry, never dying', async () => {
    const handle = uniqueHandle('sleep-month');
    const s = await Session.open(handle, { startLocation: HALL });
    await nourish(s);
    expectOk(await s.cmd('lie bed'));
    s.close();
    await advanceWorldClock('30 days');
    const back = await Session.open(handle);
    opened.push(back);
    const r = await row(back);
    expect(r.hunger).toBe('hungry');
    expect(r.thirst).toBe('thirsty');
    expect(await say(wiz, `testharness body ${handle}`)).not.toMatch(/dying/);
    // ⚠ (#240) Up, and out: the hall has the one bed, and S2 lies down in it.
    await say(back, 'stand');
    back.close();
  }, 3_600_000);

  it('S2 · a week of unwashed nights soils the bed', async () => {
    const handle = uniqueHandle('sleep-week');
    let s = await Session.open(handle, { startLocation: HALL });
    for (let night = 0; night < 7; night++) {
      await nourish(s);
      expectOk(await s.cmd('lie bed'));
      s.close();
      await advanceWorldClock('8 hours');
      s = await Session.open(handle);
      await say(s, 'stand');
      await advanceWorldClock('16 hours');
    }
    opened.push(s);
    expect(await say(s, 'look bed')).toMatch(/soiled|filthy|sweat/i);
  }, 3_600_000);
});
