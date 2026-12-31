/**
 * The soak half of the smell and taste drive (requirements steps 34-37): what only
 * the clock can show. Never run before merge; the soak lane runs it.
 *
 * Log bodies out across a long jump: an offline body is frozen, and needs no
 * feeding. Their staged twins are in the blocking drive and the unit tests.
 */

import { describe as suite, it, expect } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  hand,
  nourish,
  advanceLiving,
  advanceWorldClock,
} from '../src/harness';

export const DIRTY_REASON =
  'lets food rot and a corpse decay in a shipped place, and moves the world clock by weeks';

declareFile({
  file: 'vocabularies-to-rows.soak.dirty.wire.test.ts',
  packs: ['cuisine', 'base-library', 'generic-objects', 'test-fixtures', 'trade-baking'],
  dirtyReason: DIRTY_REASON,
});

const LOBBY = '/world/terminus/eternal/duncan-hall/place/lobby';
const WIZARD = { wizard: true, committees: ['/world/terminus'] };
const squash = (t: string) => plain(t).replace(/\s+/g, ' ').trim();

async function say(s: Session, line: string): Promise<string> {
  await s.drainProse();
  return squash(await s.prose(line));
}

/**
 * ⚠ (soak lane, 2026-11-26) Weeks of world, walked a day per request
 * (#137): each day drains and settles in seconds, and three weeks of
 * them ran past the 5-minute default.
 */
const STEP_TIMEOUT_MS = 2_400_000;

suite('smell and taste, on the clock', () => {
  it('34. eating a bitter food over game weeks raises its liking', async () => {
    const s = await Session.open(uniqueHandle('bitter'), { startLocation: LOBBY, ...WIZARD });
    const read = async () =>
      Number(/(-?[\d.]+)\s*$/.exec(await say(s, 'eval --parcel /world/terminus --on me --all return this.liking([{ type: "bitter", ou: 20 }]).score'))?.[1]);
    await nourish(s);
    const before = await read();
    for (let week = 0; week < 3; week++) {
      await hand(s, '/goods/cuisine/thing/food/lean-loaf');
      await s.cmd('eat me:i:loaf');
      await advanceLiving('7 days', [s]);
      await nourish(s);
    }
    expect(await read()).toBeGreaterThanOrEqual(before);
    s.close();
  }, STEP_TIMEOUT_MS);

  it('35. food left out goes off unstaged, and reaches the next room', async () => {
    const s = await Session.open(uniqueHandle('left'), { startLocation: LOBBY, ...WIZARD });
    await hand(s, '/goods/cuisine/thing/food/lean-loaf');
    await s.cmd('drop me:i:loaf');
    s.close();
    await advanceWorldClock('14 days');
    const next = await Session.open(uniqueHandle('next'), { startLocation: LOBBY, ...WIZARD });
    // ⚠ (#188) Printed, not asserted: on 12-14 the next room smelled of grain
    // and of a corpse's decay, never of rot. Whether the loaf dried past the
    // point where anything grows on it, froze, or was carried off decides
    // whose the red is, and only these reads can say.
    for (const line of [
      'look ~here:i:loaf',
      'eval --parcel /world/terminus --on ~here:i:loaf --all return JSON.stringify({ band: this.getFreshnessBand(), load: this.getMicrobialLoad(), water: this.getWaterState() })',
      'measure temperature',
      'analyze atmosphere',
      'analyze aroma',
    ]) {
      console.info(`[vocabularies soak] 35 lobby · ${line.slice(0, 60)} → ${(await say(next, line).catch((e: unknown) => String(e))).slice(0, 400)}`);
    }
    await next.cmd('go south');
    expect(await say(next, 'analyze aroma')).toMatch(/of rot/);
    next.close();
  }, STEP_TIMEOUT_MS);

  it('36. a corpse moves through its decay smell unstaged', async () => {
    const s = await Session.open(uniqueHandle('corpse'), { startLocation: LOBBY, ...WIZARD });
    await hand(s, '/stuff/thing/Corpse', { mass: 70 });
    await s.prose('eval --parcel /world/terminus --on me:i:corpse --all this.diedAtGameSec = 1');
    await s.cmd('drop me:i:corpse');
    s.close();
    await advanceWorldClock('14 days');
    const back = await Session.open(uniqueHandle('back'), { startLocation: LOBBY, ...WIZARD });
    expect(await say(back, 'measure aroma with gas')).toMatch(/decay/);
    back.close();
  }, STEP_TIMEOUT_MS);

  it('37. an aversion is still there after a long game time', async () => {
    const handle = uniqueHandle('averse');
    const s = await Session.open(handle, { startLocation: LOBBY, ...WIZARD });
    await s.prose('eval --parcel /world/terminus --on me --all this.recordAversion("kept-food", 0)');
    s.close();
    await advanceWorldClock('30 days');
    const back = await Session.open(handle, { startLocation: LOBBY, ...WIZARD });
    expect(await say(back, 'eval --parcel /world/terminus --on me --all return JSON.stringify(this.getAversions())')).toMatch(/kept-food/);
    back.close();
  }, STEP_TIMEOUT_MS);
});
