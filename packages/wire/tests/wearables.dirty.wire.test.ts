/**
 * ⭐⭐ **Wearables, driven end to end** — clothes and shoes that fit one
 * body, the ground under them, and the things a wrist wears, against the
 * real socket. Everything stands in the testbed.
 *
 * ⚠ Every checkpoint asserts a STATE or a line read back off the world,
 * never only that a verb was not refused.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { Session, advanceToHour, declareFile, uniqueHandle, expectOk, fundedAccount, hand, measure, plain, restartWorld, type Measured } from '../src/harness';

export const DIRTY_REASON = 'buys shoes, hands clothes and a watch into the world, states players\' sizes, sets the hour, and restarts the world';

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

const COBBLER = '/world/testbed/cobbler/place/shop';

// ───────────────────────── sizes ─────────────────────────

const SHOES = '/stuff/thing/clothes/canvas-shoes';
const BOOTS = '/stuff/thing/armor/leather-boots';
const SOCKS = '/stuff/thing/clothes/wool-socks';
/** An average human's height and foot, metres: a size M and a 3. */
const AVERAGE = [1.75, 0.266] as const;

/** Put something on, or take it off, and everything that was said of it. */
async function dressing(s: Session, text: string): Promise<string> {
  const r = await s.cmd(text);
  expectOk(r);
  const step = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (step?.engagementId) await s.awaitActivity(step.engagementId);
  return squash(await s.listen(400, { sinceDrain: true }));
}
/** A garment cut to a size of the player's own people, in their hands: its id. */
async function made(s: Session, row: string, size: string): Promise<string> {
  const said = plain(await s.prose(`testharness garment ${row} ${size}`)).replace(/&quot;/g, '"');
  const id = /"id":"([^"]+)"/.exec(said)?.[1];
  if (!id) throw new Error(`testharness garment said ${said}`);
  return id;
}
/** What a look at something says of it, less the notes under the rule (whose it is, what is in it). */
// A good fit is said by saying nothing after the size — the checks below read what follows it.
const seen = async (s: Session, what: string): Promise<string> => squash(await s.prose(`look ${what}`)).split(' ── ')[0]!;
/** What the player has on their feet, by id. */
const onFeet = async (s: Session): Promise<string[]> => (await s.query('me:i:shoes:worn', { fields: 'ref' })).map((r) => String((r as { stuffId: string }).stuffId));

// ───────────────────────── a body of its own size ─────────────────────────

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
    await advanceToHour(10); // Ottilie is at her last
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

    // 25: the sizes, and a pair too small for the one who has them on.
    await dressing(two, 'remove me:i:shoes:worn');
    const tight = await made(two, SHOES, '2');
    expect(await dressing(two, `wear #${tight}`)).toMatch(/They pinch\./);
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
    const [on] = await onFeet(twoAgain);
    expect(on, 'still on').toBeTruthy();
    expect(await seen(twoAgain, `#${on}`)).toMatch(/They are a size 2\. They pinch\./);
  }, 1_500_000);
});

/** The shop as a customer sees it: lit, and the counter in it. */
async function litShop(who: Session): Promise<void> {
  const look = squash(await who.prose('look'));
  expect(look).toMatch(/smells of leather and wax and feet/);
  expect(look).toMatch(/counter/);
}

// ───────────────────────── sizes, off the shelf ─────────────────────────

suite('⭐ step 1 (the tape), 3 (the shelves), 4, 5 — sizes, off the shelf', () => {
  const buyerName = uniqueHandle('wear-buyer');
  let s: Session;

  it('1: `measure figure` names the sizes you take, somebody else\'s, and nobody\'s', async () => {
    await advanceToHour(10);
    await fundedAccount(buyerName, 60, 'shoes');
    s = await Session.open(buyerName, { startLocation: COBBLER });
    open.push(s);
    const other = await player('wear-other', COBBLER);

    // As they were born, whatever that is: a size of each, by the tape.
    for (const who of [s, other]) {
      const m = await measure(who, 'me');
      const said = squash(await who.prose('measure figure'));
      console.log(`1: ${JSON.stringify(m)} → ${said}`);
      expect(said).toMatch(/You run the tape over yourself and write it in\. You take a size (S|M|L) in coats and shirts, and a [1-5] in shoes\./);
    }
    await measure(s, 'me', ...AVERAGE);
    expect(squash(await s.prose('measure figure'))).toMatch(/You take a size M in coats and shirts, and a 3 in shoes\./);
    await measure(other, 'me', 1.92, 0.285);
    expect(squash(await other.prose('measure figure'))).toMatch(/You take a size L in coats and shirts, and a 4 in shoes\./);
    expectOk(await other.cmd('introduce'));
    expect(squash(await s.prose(`measure figure "${other.handle}"`))).toMatch(/takes a size L in coats and shirts, and a 4 in shoes\./);
    // Past every size there is.
    await measure(other, 'me', 2.4, 0.4);
    expect(squash(await other.prose('measure figure'))).toMatch(/Nothing off the shelf will fit you; have it made\./);
  }, 600_000);

  it('3: the shop is lit, and the shelves say their sizes', async () => {
    await litShop(s);
    expect(await seen(s, 'counter')).toMatch(/On the shelves: canvas-shoes \(1–5\) \(3\), leather-boots \(1–5\) \(8\), wool-socks \(1\)\./);
  }, 120_000);

  it('4, 5: your own size, unasked; a size asked for; two pairs; a size there is none of, and none left of', async () => {
    const bare = squash(await s.prose('buy canvas-shoes'));
    expect(bare).toMatch(/You buy a pair of canvas shoes \(3\) for 3 zorkmids\./);
    const [own] = (await s.query('me:i:shoes:carried', { fields: 'ref' })) as Array<{ stuffId: string }>;
    const look = await seen(s, `#${own!.stuffId}`);
    expect(look).toMatch(/They are a size 3\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);

    // 5: off come the ones they arrived in, on go these: nothing to say.
    expect(await dressing(s, 'remove me:i:shoes:worn')).toMatch(/You take off a pair of canvas shoes\./);
    expect(await dressing(s, `wear #${own!.stuffId}`)).toMatch(/You put on a pair of canvas shoes\.(?! They)/);
    expect(await seen(s, `#${own!.stuffId}`), 'on them').toMatch(/They are a size 3\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);
    await dressing(s, `remove #${own!.stuffId}`);
    const setDown = async (): Promise<void> => {
      for (const pair of (await s.query('me:i:shoes:carried', { fields: 'ref' })) as Array<{ stuffId: string }>) expectOk(await s.cmd(`drop #${pair.stuffId}`));
    };
    await setDown();

    // A size too small, seen and then worn.
    expect(squash(await s.prose('buy canvas-shoes --size 2'))).toMatch(/You buy a pair of canvas shoes \(2\) for/);
    await setDown();
    const small = await made(s, SHOES, '2');
    expect(await seen(s, `#${small}`)).toMatch(/They are a size 2\. They would pinch you\./);
    expect(await dressing(s, `wear #${small}`)).toMatch(/You put on a pair of canvas shoes\. They pinch\./);
    expect(await seen(s, `#${small}`)).toMatch(/They are a size 2\. They pinch\./);
    await dressing(s, `remove #${small}`);
    await setDown();

    expect(squash(await s.prose('buy canvas-shoes 2 --size 5')), 'the count is still a count').toMatch(/You buy 2 pairs of canvas shoes \(5\) for 6 zorkmids\./);
    // Buy the size out, however many the shelf holds.
    let bareShelf = await s.cmd('buy canvas-shoes --size 5');
    for (let i = 0; i < 10 && bareShelf.status === 'ok'; i++) {
      await setDown();
      bareShelf = await s.cmd('buy canvas-shoes --size 5');
    }
    expect(squash(await bareShelf.said())).toMatch(
      /The shelf is bare of "canvas-shoes" in a 5\. It is sold here — there is just none of it today\./,
    );
    expect(bareShelf.status).not.toBe('ok');
    expect(squash(await s.prose('buy canvas-shoes --size 9'))).toMatch(/There is no size 9 in canvas shoes\. They come in 1 to 5\./);
    expect(squash(await s.prose('buy wool-socks')), 'an unsized good names no size').toMatch(/You buy a pair of wool socks for 1 zorkmid\./);
  }, 600_000);

  it('a garment says its size and its fit the same way', async () => {
    for (const pair of (await s.query('me:i:shoes:carried', { fields: 'ref' })) as Array<{ stuffId: string }>) expectOk(await s.cmd(`drop #${pair.stuffId}`));
    for (const pair of (await s.query('me:i:socks:carried', { fields: 'ref' })) as Array<{ stuffId: string }>) expectOk(await s.cmd(`drop #${pair.stuffId}`));
    const jumper = await made(s, '/stuff/thing/clothes/jumper', 'M');
    expect(await seen(s, `#${jumper}`)).toMatch(/It is a size M\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);
    expectOk(await s.cmd(`drop #${jumper}`));
    const small = await made(s, '/stuff/thing/clothes/tweed-jacket', 'S');
    expect(await seen(s, `#${small}`)).toMatch(/It is a size S\. It would be tight on you\./);
    expect(await dressing(s, `wear #${small}`)).toMatch(/You put on .*\. It is tight on you\./);
  }, 300_000);
});

suite('⭐ step 6 — a pair a size too big, and the socks that fill it', () => {
  it('loose bare, snug over wool', async () => {
    const s = await player('wear-socks', COBBLER);
    await measure(s, 'me', ...AVERAGE);
    await dressing(s, 'remove me:i:shoes:worn');
    const boots = await made(s, BOOTS, '4');
    expect(await dressing(s, `wear #${boots}`)).toMatch(/You put on a pair of stout leather boots\. They are loose on you\./);
    // Boots off; the shoes they arrived in go down, to free a hand for the socks.
    await dressing(s, `remove #${boots}`);
    expectOk(await s.cmd('drop shoes'));
    const socks = await hand(s, SOCKS);
    expect(await dressing(s, `wear #${socks}`)).toMatch(/You put on a pair of wool socks\.(?! They)/);
    expect(await dressing(s, `wear #${boots}`)).toMatch(/You put on a pair of stout leather boots\. They sit snug over the socks\./);
  }, 300_000);
});

suite('⭐ steps 4a, 4b — sizes are of a people, and everybody arrives in clothes that fit', () => {
  it('a halfling and a troll arrive dressed to their size, and each takes the shoes off and puts them back; the halfling\'s shop has none for a troll', async () => {
    const fresh: Record<string, Session> = {};
    for (const [species, name] of [['halfling', 'Pipwick'], ['troll', 'Grumbold']] as const) {
      const handle = uniqueHandle(`wear-${species}`);
      const door = await Session.embody(handle, { species, name });
      door.close();
      const s = await Session.open(handle, { startLocation: COBBLER });
      open.push(s);
      await s.drainProse();
      fresh[species] = s;
      const m = await measure(s, 'me');
      console.log(`4b ${species}: ${JSON.stringify(m)}`);
      // Every piece they were issued says its size and nothing of its fit.
      const worn = (await s.query('me:i:worn', { fields: 'ref' })) as Array<{ stuffId: string }>;
      expect(worn.length, `${species} is dressed`).toBeGreaterThanOrEqual(3);
      for (const w of worn) {
        expect(await seen(s, `#${w.stuffId}`), `${species}'s issue`).toMatch(/(They are|It is) a size (\d|S|M|L)\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);
      }
      const [shoes] = await onFeet(s);
      expect(await dressing(s, `remove #${shoes}`)).toMatch(/You take off a pair of canvas shoes\./);
      expect(await dressing(s, `wear #${shoes}`)).toMatch(/You put on a pair of canvas shoes\.(?! They)/);
      expect(await onFeet(s)).toEqual([shoes]);
    }
    const { halfling, troll } = fresh as { halfling: Session; troll: Session };
    await measure(halfling, 'me', 1.05, 1.05 * 0.152);
    expect(squash(await halfling.prose('buy leather-boots'))).toMatch(/You buy a pair of stout leather boots \(3\) for/);
    expect(squash(await troll.prose('buy leather-boots'))).toMatch(/Nothing here is cut for a troll\./);

    // The halfling's own, as a human sees them.
    const human = await player('wear-human', COBBLER);
    const [boots] = (await halfling.query('me:i:boots', { fields: 'ref' })) as Array<{ stuffId: string }>;
    expect(await seen(halfling, `#${boots!.stuffId}`)).toMatch(/They are a size 3\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);
    expectOk(await halfling.cmd(`drop #${boots!.stuffId}`));
    expect(await seen(human, `#${boots!.stuffId}`)).toMatch(/They are a halfling's size 3\. They would pinch you\./);
  }, 600_000);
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

// Last: nothing after it needs the day back, and a jump of most of a day is minutes of settling.
suite('⭐ step 3 — the shop at night', () => {
  it('is lit', async () => {
    await advanceToHour(23);
    await litShop(await player('wear-late', COBBLER));
  }, 600_000);
});
