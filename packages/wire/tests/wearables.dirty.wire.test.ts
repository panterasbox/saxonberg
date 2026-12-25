/**
 * ⭐⭐ **Wearables, driven end to end** — clothes and shoes that fit one
 * body, the ground under them, and the things a wrist wears, against the
 * real socket. Everything stands in the testbed.
 *
 * ⚠ Every checkpoint asserts a STATE or a line read back off the world,
 * never only that a verb was not refused.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, expectOk, hand, measure, plain, restartWorld, type Measured } from '../src/harness';

export const DIRTY_REASON = 'hands a watch into the world, states a player\'s size, and restarts the world';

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

// ───────────────────────── a body of its own size ─────────────────────────

const COBBLER = '/world/testbed/cobbler/place/shop';
/** What a height is called beside a human's 1.75 m, a standard deviation being 4 % of it. */
function heightWord(statureM: number): string | null {
  const z = (statureM / 1.75 - 1) / 0.04;
  if (Math.abs(z) < 1) return null;
  return z < 0 ? (z <= -2 ? 'very short' : 'short') : z >= 2 ? 'very tall' : 'tall';
}
/** The body line a look ends with, as this person's size makes it. */
function bodyLine(m: Measured, own: boolean): RegExp {
  const word = heightWord(m.statureM);
  if (word === null) return /In good flesh\./;
  return own
    ? new RegExp(`You are ${word} for a human, and in good flesh\\.`)
    : new RegExp(`${word[0]!.toUpperCase()}${word.slice(1)} for a human, and in good flesh\\.`);
}
/** Everyone in reach a word names, by id, measured. */
async function sizesOf(s: Session, words: string): Promise<Measured[]> {
  const rows = await s.query(words, { fields: 'ref' });
  const out: Measured[] = [];
  for (const r of rows) out.push(await measure(s, `#${String((r as { stuffId: string }).stuffId)}`));
  return out.sort((a, b) => a.statureM - b.statureM);
}

suite('⭐ step 1 (the look), 2, and the sizes of 25 — a body is its own size', () => {
  it('two people are two heights, each says so to the other; a Cast is as stated; two of a role are two; a restart keeps them all', async () => {
    const one = await player('wear-one', COBBLER);
    const two = await player('wear-two', COBBLER);
    const [a, b] = [await measure(one, 'me'), await measure(two, 'me')];
    console.log(`1: ${JSON.stringify(a)} ${JSON.stringify(b)}`);
    expect(a.statureM, 'two fresh players are two heights').not.toBe(b.statureM);
    expect(a.footM).not.toBe(b.footM);
    // The mass follows the height, so neither reads fat or thin for it.
    expect(a.massKg / a.statureM ** 2).toBeCloseTo(b.massKg / b.statureM ** 2, 3);

    expectOk(await one.cmd('introduce'));
    expectOk(await two.cmd('introduce'));
    expect(squash(await one.prose(`look "${two.handle}"`))).toMatch(bodyLine(b, false));
    expect(squash(await two.prose(`look "${one.handle}"`))).toMatch(bodyLine(a, false));
    expect(squash(await one.prose('look me'))).toMatch(bodyLine(a, true));

    // A tall one, whatever the draw was.
    const tall = await measure(two, 'me', 1.86, 0.29);
    expect(tall).toMatchObject({ statureM: 1.86, footM: 0.29 });
    expect(squash(await one.prose(`look "${two.handle}"`))).toMatch(/Tall for a human, and in good flesh\./);
    expect(squash(await two.prose('look me'))).toMatch(/You are tall for a human, and in good flesh\./);

    // 2: the cobbler's row states her; the two who wait are one row.
    const ottilie = await measure(one, 'apron');
    expect(ottilie).toMatchObject({ statureM: 1.62, footM: 0.24 });
    expect(squash(await one.prose('look apron'))).toMatch(/Short for a human, and /);
    const waiting = await sizesOf(one, 'customer');
    console.log(`2: ${JSON.stringify(waiting)}`);
    expect(waiting).toHaveLength(2);
    expect(waiting[0]!.statureM, 'two copies of one role are two people').not.toBe(waiting[1]!.statureM);

    // 25: the sizes.
    one.close();
    two.close();
    await restartWorld();
    const [oneAgain, twoAgain] = [
      await Session.open(one.handle, { startLocation: COBBLER }),
      await Session.open(two.handle, { startLocation: COBBLER }),
    ];
    open.push(oneAgain, twoAgain);
    const size = (m: Measured): number[] => [m.statureM, m.footM];
    expect(size(await measure(oneAgain, 'me'))).toEqual(size(a));
    expect(size(await measure(twoAgain, 'me'))).toEqual(size(tall));
    expect(size(await measure(oneAgain, 'apron'))).toEqual(size(ottilie));
    expect((await sizesOf(oneAgain, 'customer')).map(size)).toEqual(waiting.map(size));
  }, 1_500_000);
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
