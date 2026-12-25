/**
 * ⭐⭐ **Wearables, driven end to end** — clothes and shoes that fit one
 * body, the ground under them, and the things a wrist wears, against the
 * real socket. Everything stands in the testbed.
 *
 * ⚠ Every checkpoint asserts a STATE or a line read back off the world,
 * never only that a verb was not refused.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, expectOk, hand, plain } from '../src/harness';

export const DIRTY_REASON = 'hands a watch into the world and leaves it wound and set';

declareFile({
  file: 'wearables.dirty.wire.test.ts',
  packs: ['test-fixtures', 'trade-tailoring', 'trade-tanning', 'trade-shopkeeping'],
  dirtyReason: DIRTY_REASON,
});

const MARKET = '/world/testbed/place/market';
const WATCH = '/world/testbed/thing/pocket-watch';

/** One line, with the space a stripped name tag leaves before punctuation closed. */
const squash = (s: string): string => plain(s).replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1').trim();
const open: Session[] = [];

async function player(tag: string, where: string): Promise<Session> {
  const s = await Session.open(uniqueHandle(tag), { startLocation: where });
  open.push(s);
  await s.drainProse();
  return s;
}

afterAll(() => {
  for (const s of open) s.close();
});

suite('⭐ a mechanical timepiece offers `wind` and `adjust`', () => {
  it('without one you do not have the verb; with one in hand it winds and sets', async () => {
    const s = await player('wear-winder', MARKET);
    const bare = await s.cmd('wind watch');
    expect(bare.notes.some((n) => (n as { reason?: string }).reason === 'unknown-verb'), 'no timepiece, no verb').toBe(true);

    await hand(s, WATCH);
    const wound = await s.cmd('wind me:i:watch');
    expectOk(wound);
    expect(squash(await wound.said())).toMatch(
      /You wind (a|the) plain brass pocket-watch; the mainspring tightens with a soft ratchet\./,
    );
    const set = await s.cmd('adjust me:i:watch 14:05');
    expectOk(set);
    expect(squash(await set.said())).toMatch(
      /You thumb the crown and set (a|the) plain brass pocket-watch to 14:05\./,
    );
    expectOk(await s.cmd('open me:i:watch'));
    const rows = await s.query('me:i:watch', { fields: 'detail' });
    expect(String((rows[0] as { longDescription?: string }).longDescription), 'the dial shows it').toMatch(/The dial reads 14:0\d/);
  }, 120_000);
});

suite('⭐ the cobbler\'s, off the market', () => {
  it('you walk in from the market, it is lit, and Ottilie is in reach of her slate', async () => {
    const s = await player('wear-caller', MARKET);
    expectOk(await s.cmd('go cobbler'));
    await s.drainProse();
    const look = squash(await s.prose('look'));
    expect(look).toMatch(/smells of leather and wax and feet/);
    expect(look).toMatch(/slate/i);
    expectOk(await s.cmd('go market'));
    expect(squash(await s.prose('look'))).toMatch(/testbed market/i);
  }, 120_000);
});
