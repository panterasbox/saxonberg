/**
 * ⭐⭐ **Wearables, driven end to end** — clothes and shoes that fit one
 * body, the ground under them, and the things a wrist wears, against the
 * real socket. Everything stands in the testbed.
 *
 * ⚠ Every checkpoint asserts a STATE or a line read back off the world,
 * never only that a verb was not refused.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { Session, advanceLiving, advanceToHour, advanceWallClock, advanceWorldClock, declareFile, dress, uniqueHandle, expectOk, fundedAccount, hand, measure, plain, restartWorld, storedRows, wallClockNow, worldClockNow, type Measured } from '../src/harness';

export const DIRTY_REASON = 'moves the real clock, buys and orders shoes, hands clothes and a watch into the world, states players\' sizes, sets the hour, the weather, the air and the light, stages a species, breaks a bottle, and restarts the world';

declareFile({
  file: 'wearables.dirty.wire.test.ts',
  packs: ['test-fixtures', 'trade-tailoring', 'trade-tanning', 'trade-shopkeeping', 'trade-smithing', 'trade-medicine', 'trade-cordage', 'transport'],
  dirtyReason: DIRTY_REASON,
});

const MARKET = '/world/testbed/place/market';
const WATCH = '/world/testbed/thing/timepiece/pocket-watch';

/** One line, with the space a stripped name tag leaves before punctuation closed. */
const squash = (s: string): string => plain(s).replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1').trim();
const open: Session[] = [];

async function player(tag: string, where: string): Promise<Session> {
  const s = await Session.open(uniqueHandle(tag), { startLocation: where });
  open.push(s);
  await s.drainProse();
  return s;
}

/** Everybody goes home. A place with nobody in it costs a jump of the clock nothing; one with a lamp and forty goods, a great deal. */
const homeward = (): void => {
  for (const s of open.splice(0)) s.close();
};
afterAll(homeward);

const TESTBED = '/world/testbed';
const COBBLER = '/world/testbed/cobbler/place/shop';
/** By her row, wherever she is: off shift she is not in the shop. */
const OTTILIE = '/world/testbed/cobbler/agent/cobbler';
const RACK = '/world/testbed/cobbler/thing/rack';
const CUSTOMER = '/world/testbed/cobbler/agent/customer';

// ───────────────────────── sizes ─────────────────────────

const SHOES = '/goods/clothing/thing/canvas-shoes';
const BOOTS = '/goods/arms/thing/armor/leather-boots';
const SOCKS = '/goods/clothing/thing/wool-socks';
/** An average human's height and foot, meters: a size M and a 3. */
const AVERAGE = [1.75, 0.266] as const;

/** Put something on, or take it off, and everything that was said of it. */
async function dressing(s: Session, text: string): Promise<string> {
  const r = await s.cmd(text);
  expectOk(r);
  const step = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (step?.engagementId) await s.awaitActivity(step.engagementId);
  return squash(await s.listen(400, { sinceDrain: true }));
}
/** A working hour at the cobbler's and the farrier's, with the afternoon still to come; the next morning, if it is not one now. */
async function workday(): Promise<void> {
  const hour = ((await worldClockNow()) % 86_400) / 3600;
  if (hour >= 8.5 && hour < 15) return;
  const s = await player('wear-early', COBBLER);
  await dress(s);
  await livingToHour(9, [s]);
  s.close();
}
/**
 * ⭐ What a restart has to keep. A step leaves its own check here, and the last
 * suite restarts the world ONCE and runs them all: a restart is some ten
 * minutes, and seven of them were most of this drive. `stage` runs just before
 * the stop, for a state that a day would wear away.
 */
const kept = new Map<string, { stage?: () => Promise<void>; check: () => Promise<void> }>();
/** On to an hour of the day by jumps a body lives through, so the world keeps up with each. */
async function livingToHour(hour: number, living: readonly Session[]): Promise<void> {
  const into = (await worldClockNow()) % 86_400;
  if (into >= hour * 3600 && into < hour * 3600 + 3000) return;
  await advanceLiving(`${Math.round((hour * 3600 - into + 86_400) % 86_400)} seconds`, living);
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
/** Everybody of one row, wherever they have got to (one who waits goes off to eat), measured. */
async function sizesOf(wiz: Session, row: string): Promise<Measured[]> {
  const ids = await ev<string[]>(wiz, `StuffApi.findAllByTemplatePath('${row}').map((b) => b.stuffId)`);
  const out: Measured[] = [];
  for (const id of ids) out.push(await measure(wiz, `#${id}`));
  return out.sort((a, b) => a.statureM - b.statureM);
}

suite('⭐ step 1 (the look), 2, and the sizes of 25 — a body is its own size', () => {
  afterAll(homeward);
  it('two people are two heights, each says so to the other; a Cast is as stated; two of a role are two', async () => {
    // Clear from the start, so the ground is dry by the time anybody walks on it.
    const sky = await player('wear-sky', COBBLER);
    expectOk(await sky.cmd('testharness weather-pin clear'));
    sky.close();
    await workday(); // Ottilie is at her last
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
    const ottilie = await measure(one, OTTILIE);
    expect(ottilie).toMatchObject({ statureM: 1.62, footM: 0.24 });
    expect(squash(await one.prose('look apron'))).toMatch(/Short for a human, and /);
    const wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(wiz);
    const waiting = await sizesOf(wiz, CUSTOMER);
    console.log(`2: ${JSON.stringify(waiting)}`);
    expect(waiting).toHaveLength(2);
    expect(waiting[0]!.statureM, 'two copies of one role are two people').not.toBe(waiting[1]!.statureM);

    // 25: the sizes, and a pair too small for the one who has them on.
    await dressing(two, 'remove me:i:shoes:worn');
    const tight = await made(two, SHOES, '2');
    expect(await dressing(two, `wear #${tight}`)).toMatch(/They pinch\./);
    for (const x of [one, two, wiz]) x.close();
    kept.set('sizes, and the shoes on your feet', { check: async () => {
    const wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(wiz);
    const [oneAgain, twoAgain] = [
      await Session.open(one.handle, { startLocation: COBBLER }),
      await Session.open(two.handle, { startLocation: COBBLER }),
    ];
    open.push(oneAgain, twoAgain);
    const size = (m: Measured): number[] => [m.statureM, m.footM];
    expect(size(await measure(oneAgain, 'me'))).toEqual(size(a));
    expect(size(await measure(twoAgain, 'me'))).toEqual(size(tall));
    expect(size(await measure(oneAgain, OTTILIE))).toEqual(size(ottilie));
    expect((await sizesOf(wiz, CUSTOMER)).map(size)).toEqual(waiting.map(size));
    const [on] = await onFeet(twoAgain);
    expect(on, 'still on').toBeTruthy();
    expect(await seen(twoAgain, `#${on}`)).toMatch(/They are a size 2\. They pinch\./);
    } });
  }, 900_000);
});

/** The shop as a customer sees it: lit, and the counter in it. */
async function litShop(who: Session): Promise<void> {
  const look = squash(await who.prose('look'));
  expect(look).toMatch(/smells of leather and wax and feet/);
  expect(look).toMatch(/counter/);
}

// ───────────────────────── sizes, off the shelf ─────────────────────────

suite('⭐ step 1 (the tape), 3 (the shelves), 4, 5 — sizes, off the shelf', () => {
  afterAll(homeward);
  const buyerName = uniqueHandle('wear-buyer');
  let s: Session;

  it('1: `measure figure` names the sizes you take, somebody else\'s, and nobody\'s', async () => {
    await workday();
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

  it('3: the shop is lit, Ottilie is in it, and the shelves and the slate say what there is', async () => {
    await litShop(s);
    expect(squash(await s.prose('look here')), 'the cobbler').toMatch(/Ottilie Marrow|apron/);
    expect(squash(await s.prose('menu'))).toMatch(/^Boots, made to your foot — 20 zorkmids, the next day\. Shoes, /);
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

    // A foot a size up, whose shelf nobody has bought from: the bare count, in your size.
    await measure(s, 'me', 1.75, 0.285);
    expect(squash(await s.prose('buy canvas-shoes 2')), 'two pairs, both your size').toMatch(/You buy 2 pairs of canvas shoes \(4\) for 6 zorkmids\./);
    await setDown();
    await measure(s, 'me', ...AVERAGE);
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
    const jumper = await made(s, '/goods/clothing/thing/jumper', 'M');
    expect(await seen(s, `#${jumper}`)).toMatch(/It is a size M\.(?! (They|It) (would|pinch|are loose|sit|is tight|hangs))/);
    expectOk(await s.cmd(`drop #${jumper}`));
    const small = await made(s, '/goods/clothing/thing/tweed-jacket', 'S');
    expect(await seen(s, `#${small}`)).toMatch(/It is a size S\. It would be tight on you\./);
    expect(await dressing(s, `wear #${small}`)).toMatch(/You put on .*\. It is tight on you\./);
  }, 300_000);
});

suite('⭐ step 6 — a pair a size too big, and the socks that fill it', () => {
  afterAll(homeward);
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
  afterAll(homeward);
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
  afterAll(homeward);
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
  afterAll(homeward);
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

// ───────────────────────── the step, the fall, and who left it ─────────────────────────

const SETTS = '/world/testbed/place/setts';
const STORE = '/world/testbed/place/bottle-store';
const BOTTLE = '/goods/tableware/thing/vessel/bottle';
/** A cup in the hand, to see where it goes. */
const CUP = '/goods/tableware/thing/vessel/cup';

/** Walk, or run, one way; what the walker read of it. */
async function crossing(s: Session, text: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(text);
  expectOk(r);
  return squash(`${await r.said()} ${await s.listen(1_500, { sinceDrain: true })}`);
}
/** A pair of boots of one of the human sizes, on the feet, in place of what is there. */
async function inBoots(s: Session, size: string): Promise<void> {
  await measure(s, 'me', ...AVERAGE);
  await dressing(s, 'remove me:i:shoes:worn');
  expectOk(await s.cmd('drop shoes'));
  await dressing(s, `wear #${await made(s, BOOTS, size)}`);
}

/**
 * The kind of weather held where this one stands. A pin is what the sky has been
 * doing all along, the winter just gone included, and what lies on the ground
 * follows it when the weather next turns, inside six hours.
 */
async function groundAfter(s: Session, sky: 'clear' | 'rain', lies: RegExp): Promise<string> {
  expectOk(await s.cmd(`testharness weather-pin ${sky}`));
  let floor = squash(await s.prose('look floor'));
  const waited = !lies.test(floor);
  if (waited) await mareWatered();
  for (let i = 0; i < 4 && !lies.test(floor); i++) {
    await advanceWorldClock('2h');
    floor = squash(await s.prose('look floor'));
  }
  if (waited) await mareWatered();
  expect(floor).toMatch(lies);
  return floor;
}

suite('⭐ steps 11, 12 — a loose cobble, dry, by day', () => {
  afterAll(homeward);
  let watcher: Session;
  let fit: Session;

  it('12 (its reading half): the cobble is there to be read, and the wet only while it is wet', async () => {
    // The light is pinned below, so the hour is nobody's business here.
    watcher = await player('wear-watcher', SETTS);
    expectOk(await watcher.cmd('testharness weather-pin clear'));
    expectOk(await watcher.cmd('testharness light lit'));
    for (let i = 0; i < 8 && /Water stands in a film/.test(squash(await watcher.prose('look floor'))); i++) await advanceWorldClock('1h');
    expect(squash(await watcher.prose('look floor')), 'dry').not.toMatch(/Water stands in a film/);
    // `look` alone goes back to what was last looked at, which is the floor.
    expect(squash(await watcher.prose('look here'))).toMatch(/You also see: .*a loose cobble/);
    expect(squash(await watcher.prose('look floor'))).toMatch(/One cobble sits loose and proud of the rest/);
  }, 600_000);

  it('11: walked by day, in boots that fit, it is a yard', async () => {
    fit = await player('wear-fit', MARKET);
    await inBoots(fit, '3');
    const said = await crossing(fit, 'walk south');
    expect(said).toMatch(/testbed cobbled yard/i);
    expect(said).not.toMatch(/sprawling|out from under/);
    expect(squash(await fit.prose('look me'))).not.toMatch(/ankle/);
    for (const s of [fit, watcher]) s.close();
  }, 300_000);
});

// ───────────────────────── hooves ─────────────────────────

const SHED = '/world/testbed/place/shoeing-shed';
const MARE = '/world/testbed/agent/draft-animal/mare';
const FARRIER = '/world/testbed/agent/unseated/farrier';
const HALTER = '/trade/tanning/thing/garment/halter';
const ROPE = '/trade/cordage/thing/rope';
const SMITHS = '/trade/smithing/thing';
const HIPPANTHROPUS = '/nature/idea/species/animalia/chordata/mammalia/perissodactyla/equidae/hippanthropus';
const SATYRUS = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/satyrus';
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;
const byId = (id: string): string => `StuffApi.findById('${id}')`;
const NEAR_FORE = 'body.leg.frontLeft.hoof';

/** One expression, evaluated in the testbed by a wizard seated on it. */
async function ev<T = unknown>(wiz: Session, expr: string): Promise<T> {
  const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) said += `\n${await wiz.listen(1_000)}`;
  const m = VALUE.exec(said);
  if (!m) throw new Error(`eval ${expr}: ${said.slice(-400)}`);
  return JSON.parse(JSON.parse(m[1]!) as string) as T;
}
/** A player's own body, by id. */
const idOf = async (s: Session): Promise<string> => String(((await s.query('me', { fields: 'ref' })) as Array<{ stuffId: string }>)[0]!.stuffId);
/** How fast the shoe on one hoof of a body sits, set. `0.00001`: the next hard yard throws it. */
const seat = (wiz: Session, body: string, hoof: string, to: number): Promise<unknown> => ev(wiz, `(${body}.outermostAt('${hoof}').setSeat(${to}), 1)`);
/** How whole the worst-off thing about a body is, `0..1`: a lame leg is less than one. */
const soundness = (wiz: Session, body: string): Promise<number> => ev<number>(wiz, `${body}.minCapacityScalar()`);
/**
 * Somebody the testbed stands: fed, watered, rested and relieved. It has no restroom and nothing
 * to eat, so a body that has lived through a night's jump there sees to itself and not to its work.
 */
async function cared(wiz: Session, ...rows: string[]): Promise<void> {
  for (const row of rows) {
    const id = await ev<string>(wiz, `${byPath(row)}.stuffId`);
    for (const need of ['satiation', 'hydration', 'sleep']) expectOk(await wiz.cmd(`testharness pool #${id} ${need} 100`));
    await ev(wiz, `(${byId(id)}.emptyUnseen(), 1)`);
  }
}
/**
 * The mare is fed and drinks before the hours go by: what is left on her hoof is looked at after the
 * restart, at the other end of the file, and her water is gone in some six hours and she with it by the
 * twelfth.
 */
async function mareWatered(): Promise<void> {
  const wiz = await Session.open(uniqueHandle('wear-trough'), { startLocation: SHED, wizard: true, committees: [TESTBED] });
  if (await ev<boolean>(wiz, `StuffApi.findAllByTemplatePath('${MARE}').some((m) => m.isAlive())`)) {
    // One past saving is for the step that looks at her hoof to say, not for this one.
    await cared(wiz, MARE).catch((err: unknown) => console.log(`the mare: ${String(err)}`));
  }
  wiz.close();
}
/** The words of `look`, without what is under the rule. */
const shape = async (s: Session, what: string): Promise<string> => {
  const said = await seen(s, what);
  console.log(`17, look ${what}: ${said}`);
  return said;
};

/** The mare on a rope whose end is in `s`'s hand; a halter first, when she has none. */
async function lead(s: Session): Promise<void> {
  await hand(s, ROPE);
  if ((await s.cmd('tie rope to mare')).status === 'ok') return;
  await hand(s, HALTER);
  expectOk(await s.cmd('put halter on mare'));
  expectOk(await s.cmd('tie rope to mare'));
}

suite('⭐⭐ steps 17a, 17b, 17c, and the hooves of 25 — a shod mare, and people who stand on hooves', () => {
  afterAll(homeward);
  let wiz: Session;
  let groom: Session;
  let hooved: Session;
  let onLooker: Session;
  const hoovedName = uniqueHandle('wear-hooved');

  it('the yard is bare and light, the farrier is at his fire', async () => {
    const name = uniqueHandle('wear-groom');
    await fundedAccount(name, 60, 'shoeing');
    await fundedAccount(hoovedName, 60, 'shoeing');
    wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: SHED, wizard: true, committees: [TESTBED] });
    open.push(wiz);
    onLooker = await player('wear-yard', SETTS);
    expectOk(await onLooker.cmd('testharness light lit'));
    await groundAfter(onLooker, 'clear', /set as paving\.(?!.*(Snow|ice))/);
    // A mare a longer run has lost to thirst has another of the row stand in.
    if (!(await ev<boolean>(wiz, `StuffApi.findAllByTemplatePath('${MARE}').some((m) => m.isAlive())`))) expectOk(await wiz.cmd(`clone ${MARE} --here`));
    // Before the jump, so they live through it, and after it, so he is about his work.
    await cared(wiz, MARE, FARRIER);
    await workday();
    await cared(wiz, MARE, FARRIER);
    if (await ev<boolean>(wiz, `${byPath(FARRIER)}.isSleeping()`)) await wiz.cmd('wake farrier');
    groom = await Session.open(name, { startLocation: SHED });
    open.push(groom);
    // A world behind its clock answers late: the first word waits for it.
    for (let i = 0; i < 6; i++) {
      const up = await groom.cmd('look here').then(() => true, () => false);
      if (up) break;
    }
    await groom.drainProse();
    expect(squash(await groom.prose('look here'))).toMatch(/black with smoke to the rafters/);
    const forge = byPath('/world/testbed/thing/firebox/farriers-forge');
    // Back from wherever the night sent him, then to his fire: a beat for each.
    for (let i = 0; i < 12 && !(await ev<boolean>(wiz, `${forge}.isLit()`)); i++) {
      await ev(wiz, `(${byPath(FARRIER)}.fireBeat('/lib/behavior/stokes'), 1)`);
      await new Promise((r) => setTimeout(r, 4_000));
    }
    expect(await ev<boolean>(wiz, `${forge}.isLit()`), 'he lit it').toBe(true);
    expect(squash(await groom.prose('menu'))).toBe('Shoeing, all round — 4 zorkmids.');
  }, 900_000);

  it('17a: a loose shoe is thrown on the cobbles, led and ridden; she goes lame, and Garrick puts it right', async () => {
    const mare = byPath(MARE);
    // Born shod. In a world this has run in before, she is as it left her.
    if (/don't see any/.test(await shape(groom, 'mare'))) {
      expectOk(await groom.cmd('walk west'));
      await lead(groom);
      expectOk(await groom.cmd('walk east'));
      expectOk(await groom.cmd('untie rope'));
    }
    if (/loose|thrown/.test(await shape(groom, 'mare'))) await groom.cmd('order shoeing for mare');
    expect(await shape(groom, 'mare')).toMatch(/She is shod all round\./);
    await seat(wiz, mare, NEAR_FORE, 0.3);
    expect(await shape(groom, 'mare')).toMatch(/She is shod\. Her near fore shoe is loose\./);

    // Led: the leader reads it, and so does whoever stands in the yard.
    await lead(groom);
    expect(await soundness(wiz, mare)).toBe(1);
    await seat(wiz, mare, NEAR_FORE, 0.00001);
    await onLooker.drainProse();
    const led = await crossing(groom, 'walk west');
    console.log(`17a, led: ${led}`);
    expect(led).toMatch(/The mare throws a shoe\. She goes lame on the near fore\./);
    expect(squash(await onLooker.listen(500, { sinceDrain: true }))).toMatch(/The mare throws a shoe\. She goes lame on the near fore\./);
    expect(led, 'dry').not.toMatch(/slips/);
    expect(led, 'nobody else threw one').not.toMatch(/You throw/);
    expect(await soundness(wiz, mare), 'lame').toBeLessThan(1);
    expect(await shape(groom, 'mare')).toMatch(/She has thrown a shoe\./);
    expect(squash(await groom.prose('look here')), 'the shoe lies where it came off').toMatch(/horseshoe/);

    // Led lame to the forge.
    await crossing(groom, 'walk east');
    const order = squash(await groom.prose('order shoeing for mare'));
    console.log(`17a: ${order}`);
    expect(order).toMatch(/Garrick lifts the mare's foot, trims the hoof and fits a hot shoe; the smoke smells of burnt horn\. You pay Garrick 4 zorkmids\./);
    expect(await shape(groom, 'mare')).toMatch(/She is shod all round\./);
    expect(await soundness(wiz, mare), 'sound').toBe(1);

    // Ridden: the rider reads it, and it is hers, not the rider's.
    expectOk(await groom.cmd('untie rope'));
    expectOk(await groom.cmd('mount mare'));
    await seat(wiz, mare, NEAR_FORE, 0.00001);
    await onLooker.drainProse();
    const ridden = await crossing(groom, 'ride west');
    console.log(`17a, ridden: ${ridden}`);
    expect(ridden).toMatch(/The mare throws a shoe\. She goes lame on the near fore\./);
    expect(ridden).not.toMatch(/You throw/);
    expect(squash(await onLooker.listen(500, { sinceDrain: true }))).toMatch(/The mare throws a shoe\./);
    await crossing(groom, 'ride east');
    expectOk(await groom.cmd('dismount'));
  }, 600_000);

  it('17b: by hand — a shoe forged at the anvil and nailed on', async () => {
    const plainHand = await groom.cmd('forge horseshoe');
    expect(plainHand.status, 'a hand that never made one').not.toBe('ok');
    // One who has made one at the anvil before.
    await ev(wiz, `(${byId(await idOf(groom))}.recordChronicleOnce('recipe-made:horseshoe', { kind: 'deed', text: 'Made a horseshoe.', tags: ['recipe'] }), 1)`);
    const forged = squash(await groom.prose('forge horseshoe'));
    console.log(`17b: ${forged}`);
    expect(forged).toMatch(/You forge a horseshoe\./);
    if ((await carried(groom, 'horseshoe')).length === 0) expectOk(await groom.cmd('get horseshoe'));
    expect(squash(await (await groom.cmd('wear horseshoe')).said()), 'nobody wears one').not.toMatch(/You put on/);
    const fitted = squash(await groom.prose('fit horseshoe to mare'));
    console.log(`17b: ${fitted}`);
    expect(fitted).toMatch(/You fit the horseshoe to the mare's near fore and nail it home\./);
    expect(await shape(groom, 'mare')).toMatch(/She is shod all round\./);
    // Nobody shoes a person's foot.
    await hand(groom, `${SMITHS}/horseshoe/horseshoe`);
    expect((await groom.cmd('fit horseshoe to me')).status).not.toBe('ok');
    expect((await groom.cmd('fit horseshoe to mare')).status, 'four are on').not.toBe('ok');
    expectOk(await groom.cmd('drop horseshoe'));
    expect((await groom.cmd('order shoeing for me')).status, 'nor would Garrick').not.toBe('ok');
  }, 600_000);

  it('17c: a satyr and a centaur — no shoe for a foot goes on; Garrick shoes them; a thrown one lames them', async () => {
    hooved = await Session.open(hoovedName, { startLocation: SHED });
    open.push(hooved);
    expectOk(await wiz.cmd(`testharness species ${hooved.handle} ${SATYRUS}`));
    // By their own word: a horseshoe lies here too, and answers to `shoes`.
    expectOk(await hooved.cmd('get canvas'));
    const wearing = squash(await (await hooved.cmd('wear canvas')).said());
    console.log(`17c: ${wearing}`);
    expect(wearing).toMatch(/canvas shoes was not cut for a body like yours — it will not go on\./);
    expectOk(await hooved.cmd('drop canvas'));
    await hand(hooved, '/trade/tailoring/thing/measure-book');
    const tape = squash(await hooved.prose('measure figure'));
    console.log(`17c, the tape: ${tape}`);
    expect(tape).toMatch(/write it in/);
    expect(tape, 'no size of shoe').not.toMatch(/in shoes/);
    expectOk(await hooved.cmd('drop book'));

    const order = squash(await hooved.prose('order shoeing for me'));
    console.log(`17c: ${order}`);
    expect(order).toMatch(/Garrick fits a two-piece shoe to each of your cloven hooves\. You pay Garrick 4 zorkmids\./);
    expect(await shape(hooved, 'me')).toMatch(/You are shod\.(?! Your near)/);
    const me = await idOf(hooved);
    const near = 'body.leg.left.foot.hoof';
    await seat(wiz, byId(me), near, 0.3);
    expect(await shape(hooved, 'me')).toMatch(/You are shod\. Your near shoe is loose\./);
    await seat(wiz, byId(me), near, 0.00001);
    await onLooker.drainProse();
    const thrown = await crossing(hooved, 'walk west');
    console.log(`17c: ${thrown}`);
    expect(thrown).toMatch(/You throw a shoe, and the hoof bruises\./);
    expect(squash(await onLooker.listen(500, { sinceDrain: true }))).toMatch(/throws a shoe\. \w+ go(es)? lame on the near hoof\./);
    expect(await soundness(wiz, byId(me)), 'lame').toBeLessThan(1);
    await crossing(hooved, 'walk east');
    expect(squash(await hooved.prose('order shoeing for me'))).toMatch(/to each of your cloven hooves/);
    expect(await soundness(wiz, byId(me)), 'sound').toBe(1);

    // A centaur: one round hoof each side, and the shoe is in one piece.
    expectOk(await wiz.cmd(`testharness species ${groom.handle} ${HIPPANTHROPUS}`));
    const whole = squash(await groom.prose('order shoeing for me'));
    console.log(`17c: ${whole}`);
    expect(whole).toMatch(/Garrick lifts your hoof onto his knee, trims it and fits a hot shoe\. You pay Garrick 4 zorkmids\./);
    expect(await shape(groom, 'me')).toMatch(/You are shod\./);
  }, 900_000);

  it('17c: hooves worn short say so; whoever stands waiting is not another\'s to have shod', async () => {
    const mare = byPath(MARE);
    // Bare again, over the setts once, and there is a hoof to be short of.
    const bare = await player('wear-bare-hoof', SHED);
    expectOk(await wiz.cmd(`testharness species ${bare.handle} ${HIPPANTHROPUS}`));
    await crossing(bare, 'walk west');
    expect(await shape(bare, 'me')).not.toMatch(/worn short|shod/);
    expectOk(await bare.cmd('testharness pool me horn 15'));
    expect(await shape(bare, 'me')).toMatch(/Your hooves are worn short\./);
    await crossing(bare, 'walk east');
    expect(await crossing(bare, 'walk west')).toMatch(/Your hooves are worn short\./);

    // …and the two who stand waiting are people: nobody else has them shod, by a farrier or by hand.
    await hand(hooved, `${SMITHS}/horseshoe/horseshoe`);
    for (const kind of ['satyr', 'centaur']) {
      // One who has gone off for a meal has another of the row stand in; by id, since half a name is another's.
      const row = `/world/testbed/agent/stand-in/${kind}`;
      const waiting = (): Promise<string | null> =>
        ev<string | null>(wiz, `((w) => (w ? w.stuffId : null))(StuffApi.findAllByTemplatePath('${row}').find((b) => b.isAlive() && b.getContainer() && b.getContainer().getTemplatePath() === '${SHED}'))`);
      if ((await waiting()) === null) expectOk(await wiz.cmd(`clone ${row} --here`));
      const who = `#${await waiting()}`;
      for (const line of [`order shoeing for ${who}`, `fit horseshoe to ${who}`]) {
        const refused = squash(await (await hooved.cmd(line)).said());
        console.log(`17c, ${line}: ${refused}`);
        expect(refused).toMatch(/^They'd have to order it themselves\.$/);
      }
      expect(await shape(hooved, who)).not.toMatch(/shod\./);
    }
    expectOk(await hooved.cmd('drop horseshoe'));
    expect(await shape(bare, 'me'), 'nor a player').not.toMatch(/shod/);
    expect(squash(await (await hooved.cmd(`order shoeing for #${await idOf(bare)}`)).said())).not.toMatch(/You pay/);
    const names = [hooved.handle, bare.handle];
    for (const s of [hooved, bare, groom, wiz, onLooker]) s.close();
    kept.set('what is on a hoof, and how much hoof there is', { stage: async () => {
      const smith = await Session.open(uniqueHandle('wear-wiz'), { startLocation: SHED, wizard: true, committees: [TESTBED] });
      const [shod, unshod] = [await Session.open(names[0]!, { startLocation: SHED }), await Session.open(names[1]!, { startLocation: SHED })];
      open.push(smith, shod, unshod);
      await cared(smith, MARE);
      await seat(smith, byId(await idOf(shod)), 'body.leg.left.foot.hoof', 0.3);
      await seat(smith, mare, NEAR_FORE, 0.3);
      expectOk(await unshod.cmd('testharness pool me horn 15'));
    }, check: async () => {
    const [shodAgain, bareAgain] = [await Session.open(names[0]!, { startLocation: SHED }), await Session.open(names[1]!, { startLocation: SHED })];
    open.push(shodAgain, bareAgain);
    expect(await shape(shodAgain, 'me')).toMatch(/You are shod\. Your near shoe is loose\./);
    expect(await shape(shodAgain, 'mare')).toMatch(/She is shod\. Her near fore shoe is loose\./);
    expect(await shape(bareAgain, 'me')).toMatch(/Your hooves are worn short\./);
    } });
  }, 600_000);
});

// ───────────────────────── a shoe made to a foot ─────────────────────────

/** Work that takes hours, done by the clock: start it, let the hours pass, and what was said at the end. */
async function working(s: Session, text: string, hours: string): Promise<string> {
  const r = await s.cmd(text);
  expectOk(r);
  const step = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (!step?.engagementId) throw new Error(`${text}: nothing was started — ${squash(await r.said())}`);
  await advanceWorldClock(hours);
  await s.awaitActivity(step.engagementId, 60_000);
  return squash(await s.listen(400, { sinceDrain: true }));
}
/** The pairs in somebody's hands or bags a word names, by id. */
const carried = async (s: Session, word: string): Promise<string[]> =>
  ((await s.query(`me:i:${word}:carried`, { fields: 'ref' })) as Array<{ stuffId: string }>).map((r) => r.stuffId);

suite('⭐ step 9 — shoes made by your own hand, to your own foot', () => {
  afterAll(homeward);
  it('the pattern is in the kit; the pair fits who it was cut for and nobody else as well', async () => {
    await workday();
    const s = await player('wear-maker', COBBLER);
    const other = await player('wear-guest', COBBLER);
    await measure(s, 'me', 1.86, 0.291);
    await measure(other, 'me', 1.6, 0.236);
    expect(squash(await s.prose('measure figure'))).toMatch(/You run the tape over yourself and write it in\./);

    expect(await working(s, 'cut hide --for me with shears', '1h')).toMatch(/of allowance at the seams/);
    const none = await s.cmd('sew pieces --pattern sandals');
    expect(none.status).not.toBe('ok');
    expect(squash(await none.said())).toMatch(/There is no pattern for 'sandals'\. There are .*\bshoes\b.*\bboots\b/);
    // Cut leather is no shirt.
    expect(squash(await (await s.cmd('sew pieces --pattern shirt')).said())).toMatch(/There isn't enough textile to make that\./);
    // The shop's floor has other people's shoes on it.
    const lying = async (): Promise<string[]> => ((await s.query('~here:i:shoes', { fields: 'ref' })) as Array<{ stuffId: string }>).map((r) => r.stuffId);
    const theirs = await lying();
    expect(await working(s, 'sew pieces --pattern shoes', '2h')).toMatch(/You finish a pair of leather shoes\./);

    // With the pieces in one hand and the offcuts in the other, the pair is set down at your feet.
    const down = (await lying()).find((id) => !theirs.includes(id));
    const pair = down ?? (await carried(s, 'shoes'))[0];
    expect(pair, 'the pair').toBeTruthy();
    if (down) expectOk(await s.cmd(`get #${pair}`));
    expect(await seen(s, `#${pair}`), 'made to a foot: no size, and nothing said of the fit').not.toMatch(/size|pinch|loose on you/);
    await dressing(s, 'remove me:i:shoes:worn');
    expect(await dressing(s, `wear #${pair}`)).toMatch(/You put on a pair of leather shoes\.(?! They)/);
    await dressing(s, `remove #${pair}`);
    expectOk(await s.cmd(`drop #${pair}`));
    expect(await seen(other, `#${pair}`)).toMatch(/They would be loose on you\./);
  }, 900_000);
});

// ───────────────────────── the wrist ─────────────────────────

const WRISTWATCH = '/world/testbed/thing/timepiece/wristwatch';
const SMARTWATCH = '/world/testbed/thing/timepiece/smartwatch';
const NOTHING_READS = /It wants a watch that reads the body\./;

/** The hour the world's own clock is at, in minutes past midnight. */
const trueMinute = async (): Promise<number> => ((await worldClockNow()) % 86_400) / 60;
const hhmm = (minute: number): string => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
/** Minutes from `b` to `a`, the short way round the dial. */
const apart = (a: number, b: number): number => ((((a - b) % 1440) + 2160) % 1440) - 720;
/** What a look at a thing says it reads, minutes past midnight. */
async function dial(s: Session, what: string): Promise<number> {
  const said = await seen(s, what);
  const m = /(?:The dial reads|Its screen shows) (\d\d):(\d\d)\./.exec(said);
  if (!m) throw new Error(`no hour in: ${said}`);
  return Number(m[1]) * 60 + Number(m[2]);
}
const wornId = async (s: Session, word: string): Promise<string> =>
  String(((await s.query(`me:i:${word}:worn`, { fields: 'ref' })) as Array<{ stuffId: string }>)[0]?.stuffId ?? '');

suite('⭐⭐ steps 8, 23, 24, and 3 at night — a game day: boots to your foot, and what a wrist wears', () => {
  afterAll(homeward);
  let s: Session;
  let other: Session;
  let wiz: Session;
  /** Who ordered, and when. */
  let buyer: Session;
  let orderedAt = 0;
  /** Whose order it is, and the pairs the rack keeps for them, each by its own id, with whether it is really there. */
  let customer = '';
  const keptFor = async (keeper: Session): Promise<Array<{ id: string; there: number }>> =>
    ev(
      keeper,
      `((rack) => rack.holdingsOf('${customer}').map((h) => ({ id: h.itemChattelId, there: rack.getContents().filter((t) => t.getChattelId() === h.itemChattelId).length })))(${byPath(RACK)})`,
    );
  const keeperAt = async (): Promise<Session> => {
    const keeper = await Session.open(uniqueHandle('wear-keeper'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(keeper);
    return keeper;
  };
  let boots = '';
  /** Other people's boots, waiting on the rack before anything was ordered here. */
  let others = 0;
  /** How many pairs of a make are on the rack, as anybody looking sees them. */
  const onRack = async (who: Session, make = /leather boots/g): Promise<number> => {
    const look = squash(await who.prose('look in rack'));
    console.log(`8, the rack: ${look}`);
    return (look.match(make) ?? []).length;
  };

  it('8: ordered and paid for; not yet, however you ask', async () => {
    const name = uniqueHandle('wear-order');
    await fundedAccount(name, 60, 'boots');
    buyer = await Session.open(name, { startLocation: COBBLER });
    open.push(buyer);
    await measure(buyer, 'me', 1.86, 0.291);
    expect(squash(await buyer.prose('menu'))).toBe(
      'Boots, made to your foot — 20 zorkmids, the next day. Shoes, made to your foot — 12 zorkmids, the next day. Resoling — 3 zorkmids.',
    );

    others = await onRack(buyer);
    // Before the day goes by: hungry she goes off to eat.
    const keeper = await keeperAt();
    await cared(keeper, OTTILIE);
    // Back from wherever it had sent her.
    for (let i = 0; i < 12 && (await ev<string>(keeper, `${byPath(OTTILIE)}.getContainer().getTemplatePath()`)) !== COBBLER; i++) {
      await advanceWorldClock('2 minutes');
      await new Promise((r) => setTimeout(r, 2_000));
    }
    const poor = await player('wear-poor', COBBLER);
    const broke = await poor.cmd('order boots');
    expect(broke.status).not.toBe('ok');
    expect(squash(await broke.said())).toMatch(/haven't the money|no account linked/);
    expect(await onRack(buyer), 'nothing was made for nothing').toBe(others);

    const said = squash(await buyer.prose('order boots'));
    orderedAt = await worldClockNow();
    console.log(`8: ${said}`);
    expect(said).toMatch(
      /Ottilie Marrow takes your foot on a sheet of paper\. "Boots to your foot\. Come back tomorrow\." You pay Ottilie Marrow 20 zorkmids\./,
    );
    expect(await onRack(buyer), 'on the rack').toBe(others + 1);
    expect(await carried(buyer, 'boots')).toEqual([]);
    customer = await ev<string>(keeper, `${byId(await idOf(buyer))}.getIdentityPath()`);
    const [made, more] = await keptFor(keeper);
    expect(made?.there, 'their pair, and it is there').toBe(1);
    expect(more, 'one order, one pair').toBeUndefined();
    boots = made!.id;
    keeper.close();

    // Too soon: asked for again, reached for, and walked in on.
    expect(squash(await (await buyer.cmd('order boots')).said())).toMatch(/"Not yet\. Tomorrow\."/);
    expect((await buyer.cmd('rack reclaim boots')).status, 'not off the rack').not.toBe('ok');
    expect((await buyer.cmd('get boots from rack')).status).not.toBe('ok');
    expectOk(await buyer.cmd('go market'));
    await buyer.drainProse();
    expectOk(await buyer.cmd('go cobbler'));
    expect(squash(await buyer.listen(4_000, { sinceDrain: true }))).toMatch(/"?Not yet\. Tomorrow\."?/);
    poor.close();
  }, 600_000);

  it('23: it goes on the left wrist, reads, winds and sets; a glance at it is seen; a pair of shoes has no left', async () => {
    s = await player('wear-wrist', COBBLER);
    other = await player('wear-seer', COBBLER);
    wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(wiz);
    expectOk(await s.cmd('testharness light lit'));
    // Somebody big: a watch does up on its strap, and nothing is said of how it fits.
    await measure(s, 'me', 1.95, 0.29);
    // Hours pass, some of them winter's; both are dressed for it.
    await dress(s);
    await dress(other);
    await hand(s, WRISTWATCH);
    await hand(s, SHOES);
    const pair = await s.cmd('wear canvas --left');
    expect(squash(await pair.said())).toMatch(/^That doesn't go on one side\.$/);
    expect(await dressing(s, 'wear watch')).toMatch(/^You put on a wristwatch, on your left wrist\.$/);
    await other.drainProse();
    const looked = await seen(s, 'watch');
    console.log(`23: ${looked}`);
    expect(looked).toMatch(/A steel wristwatch on a leather strap\. The dial reads \d\d:\d\d\.$/);
    expect(squash(await other.listen(400, { sinceDrain: true }))).toMatch(/glances at (her|his|their|its) wrist\.$/);
    expect(squash(await s.prose('wind watch'))).toMatch(/^You wind (a|the) wristwatch; the mainspring tightens with a soft ratchet\.$/);
    expect(squash(await s.prose('adjust watch 14:05'))).toMatch(/^You thumb the crown and set (a|the) wristwatch to 14:05\.$/);
    expect(Math.abs(apart(await dial(s, 'watch'), 14 * 60 + 5))).toBeLessThanOrEqual(1);
  }, 300_000);

  it('3, 23: a day goes by, warm; the shop is lit at night; the watch has drifted by what its movement gained, and so has the other kind, by minutes', async () => {
    await hand(s, WATCH);
    expectOk(await s.cmd('open pocketwatch'));
    for (const w of ['wristwatch', 'pocketwatch']) {
      expectOk(await s.cmd(`wind ${w}`));
      expectOk(await s.cmd(`adjust ${w} ${hhmm(await trueMinute())}`));
    }
    // Out in the market, where the air is what the drive says it is: an hour of it cool, and the rest of the day warm.
    const watchId = await wornId(s, 'wristwatch');
    const secondsADay = async (): Promise<number> => (await ev<number>(wiz, `${byId(watchId)}.rateNow() - 1`)) * 86_400;
    for (const who of [s, other, buyer]) expectOk(await who.cmd('go market'));
    expectOk(await s.cmd('testharness air-pin 283'));
    await advanceLiving('1 hour', [s, other, buyer]);
    const cool = await secondsADay();
    expectOk(await s.cmd('testharness air-pin 297'));
    await livingToHour(23, [s, other, buyer]);
    await litShop(await player('wear-late', COBBLER));
    await advanceLiving(`${Math.max(1, Math.ceil(orderedAt + 86_400 + 60 - (await worldClockNow())))} seconds`, [s, other, buyer]);
    const warm = await secondsADay();
    expectOk(await s.cmd('testharness air-unpin'));
    for (const who of [s, other]) expectOk(await who.cmd('go cobbler'));
    const idOfThing = async (word: string): Promise<string> =>
      String(((await s.query(`me:i:${word}`, { fields: 'ref' })) as Array<{ stuffId: string }>)[0]!.stuffId);
    const gained = async (word: string): Promise<{ dial: number; off: number; gainedS: number }> => {
      const at = await dial(s, word);
      const off = apart(at, await trueMinute());
      return { dial: at, off, gainedS: await ev<number>(wiz, `${byId(await idOfThing(word))}.gainedSeconds`) };
    };
    const [lever, verge] = [await gained('wristwatch'), await gained('pocketwatch')];
    console.log(`23: after a day: lever ${JSON.stringify(lever)}, verge ${JSON.stringify(verge)}`);
    console.log(`23: it runs ${cool.toFixed(1)} s a day out in the cool, ${warm.toFixed(1)} in the warm`);
    expect(cool - warm, 'a steel spring runs slower warm').toBeGreaterThan(40);
    for (const w of [lever, verge]) {
      expect(w.gainedS, 'it does not keep true time').not.toBe(0);
      expect(Math.abs(w.off - w.gainedS / 60), 'the dial is out by what the movement gained').toBeLessThanOrEqual(1.5);
    }
    expect(Math.max(Math.abs(verge.off), Math.abs(lever.off)), 'and by enough to read').toBeGreaterThanOrEqual(1);

    await dressing(s, 'remove wristwatch');
    expect(await dressing(s, 'wear wristwatch --right')).toMatch(/^You put on a wristwatch, on your right wrist\.$/);
    const names = s.handle;
    let before = lever;
    kept.set('a watch as late as it was, on the wrist it was on', { stage: async () => {
      s = await Session.open(names, { startLocation: COBBLER });
      wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
      open.push(s, wiz);
      before = await gained('wristwatch');
    }, check: async () => {
    s = await Session.open(names, { startLocation: COBBLER });
    wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(s, wiz);
    const id = await wornId(s, 'wristwatch');
    expect(id, 'still worn').not.toBe('');
    expect(await ev(wiz, `${byId(id)}.sideWorn()`)).toEqual({ part: 'wrist', side: 'right' });
    const after = await gained('wristwatch');
    console.log(`25: after the restart ${JSON.stringify(after)}`);
    expect(Math.abs(after.gainedS - before.gainedS), 'out by what it was, and a minute or so more').toBeLessThan(30);
    expect(Math.abs(after.off - before.off)).toBeLessThanOrEqual(1);
    } });
  }, 900_000);

  it('8: the next day they are handed over, once', async () => {
    await buyer.drainProse();
    expectOk(await buyer.cmd('go cobbler'));
    const back = squash(await buyer.listen(6_000, { sinceDrain: true }));
    console.log(`8: ${back}`);
    expect(back).toMatch(/Ottilie Marrow hands you a pair of stout leather boots made to your foot\./);
    const [pair, second] = await carried(buyer, 'boots');
    expect(pair).toBeTruthy();
    expect(second, 'one pair').toBeUndefined();
    const keeper = await keeperAt();
    expect(await ev<string>(keeper, `${byId(pair!)}.getChattelId()`), 'the pair that was ordered').toBe(boots);
    expect(await keptFor(keeper), 'and nothing of theirs is kept').toEqual([]);
    expect(await onRack(buyer)).toBe(others);
    expect(await seen(buyer, `#${pair}`)).not.toMatch(/size|pinch|loose on you/);
    await dressing(buyer, 'remove me:i:shoes:worn');
    expect(await dressing(buyer, `wear #${pair}`)).toMatch(/You put on a pair of stout leather boots\.(?! They)/);

    // Come back again: there is nothing more to give.
    expectOk(await buyer.cmd('go market'));
    await buyer.drainProse();
    expectOk(await buyer.cmd('go cobbler'));
    expect(squash(await buyer.listen(4_000, { sinceDrain: true }))).not.toMatch(/hands you|Not yet/);
    // Another pair, which the shop is to keep through a restart.
    expect(squash(await buyer.prose('order shoes'))).toMatch(/"Shoes to your foot\. Come back tomorrow\." You pay Ottilie Marrow 12 zorkmids\./);
    expect(await onRack(buyer, /leather shoes/g)).toBeGreaterThanOrEqual(1);
    const waiting = await keptFor(keeper);
    expect(waiting.map((k) => k.there)).toEqual([1]);
    expect(waiting[0]!.id).not.toBe(boots);
    kept.set('a pair paid for, on the rack', { check: async () => {
      expect(await keptFor(await keeperAt()), 'the same pair, once').toEqual(waiting);
    } });
  }, 300_000);

  it('23: run down, it shows the hour it stopped, until it is wound', async () => {
    const id = await wornId(s, 'wristwatch');
    await ev(wiz, `((w) => { w.adjustReserve('winding', w.getReserve('winding').current.scale(-0.9999)); return 1; })(${byId(id)})`);
    await advanceLiving('1 hour', [s]);
    const stopped = await dial(s, 'wristwatch');
    await advanceLiving('1 hour', [s]);
    expect(await dial(s, 'wristwatch'), 'stopped').toBe(stopped);
    expectOk(await s.cmd('wind wristwatch'));
    await advanceLiving('1 hour', [s]);
    expect(Math.abs(apart(await dial(s, 'wristwatch'), stopped + 60)), 'wound, it goes on from there').toBeLessThanOrEqual(2);
    expect(Math.abs(apart(await dial(s, 'wristwatch'), await trueMinute())), 'and is as late as it stood').toBeGreaterThan(60);
  }, 600_000);

  it('24: a smartwatch tells its wearer their body, on the wrist and nowhere else', async () => {
    other = await player('wear-seer', COBBLER);
    expectOk(await s.cmd('testharness light lit'));
    expect(squash(await s.prose('measure body')), 'none').toMatch(NOTHING_READS);
    await hand(s, SMARTWATCH);
    expect(squash(await s.prose('measure body')), 'in the hand').toMatch(NOTHING_READS);
    expect(await dressing(s, 'wear smartwatch')).toMatch(/^You put on a smartwatch, on your left wrist\.$/);
    expect(await seen(s, 'smartwatch')).toMatch(/Its screen shows \d\d:\d\d\./);
    // Between the minute before the look and the minute after it.
    const [from, shows, to] = [Math.floor(await trueMinute()), await dial(s, 'smartwatch'), await trueMinute()];
    expect(apart(shows, from), 'the hour, exactly').toBeGreaterThanOrEqual(0);
    expect(apart(shows, to), 'the hour, exactly').toBeLessThanOrEqual(0);
    const BODY =
      /^Pulse (\d+)\. Temperature 3\d\.\d°\. Blood alcohol 0\.\d\d%\. Calm (\d+)\. Asleep (\d+) h of the last day(; you are short \d+ h)?\. Walked \d+\.\d km today\.$/;
    const fresh = squash(await s.prose('measure body'));
    console.log(`24: ${fresh}`);
    expect(fresh).toMatch(BODY);
    const sleptBefore = Number(BODY.exec(fresh)![3]);
    const id = await wornId(s, 'smartwatch');
    const charge = (): Promise<number> => ev<number>(wiz, `${byId(id)}.chargeFraction(WorldClockApi.getNow().value)`);
    const chargeBefore = await charge();
    expectOk(await s.cmd('lie'));
    expectOk(await s.cmd('sleep'));
    await advanceLiving('3 hours', [s, other]);
    await s.cmd('wake');
    await s.cmd('stand');
    const rested = squash(await s.prose('measure body'));
    console.log(`24: ${rested}`);
    expect(Number(BODY.exec(rested)?.[3]), 'three hours more').toBe(sleptBefore + 3);
    expect(await charge(), 'and the battery ran down').toBeLessThan(chargeBefore - 0.01);

    const pulse = async (): Promise<number> => {
      const m = /^Pulse (\d+)\.$/.exec(squash(await s.prose('measure pulse')));
      if (!m) throw new Error('no pulse');
      return Number(m[1]);
    };
    const resting = await pulse();
    await s.cmd('run market');
    const running = await pulse();
    await s.cmd('walk cobbler');
    console.log(`24: pulse ${resting} at rest, ${running} after a run`);
    expect(running).toBeGreaterThan(resting + 15);
  }, 900_000);

  it('24: another\'s pulse is two fingers on a wrist; another\'s calm is nobody\'s; a look at their watch says the hour', async () => {
    expectOk(await other.cmd('introduce'));
    await hand(other, SMARTWATCH);
    await dressing(other, 'wear smartwatch');
    const them = `"${other.handle}"`;
    await other.cmd('run market');
    await other.cmd('run cobbler');
    await other.drainProse();
    const felt = squash(await s.prose(`analyze pulse ${them}`));
    console.log(`24: ${felt}`);
    expect(felt).toMatch(/'s pulse is (quick|racing) — somewhere over (fifty|a hundred( and fifty)?)\.$/);
    expect(squash(await other.listen(400, { sinceDrain: true }))).toMatch(/puts two fingers on your wrist\.$/);
    for (const channel of ['calm', 'pulse', 'body']) {
      expect(squash(await s.prose(`measure ${channel} ${them}`)), channel).toMatch(/^Its readings are its wearer's\.$/);
    }
    expect(squash(await s.prose(`analyze calm ${them}`))).not.toMatch(/\d/);

    const theirs = await wornId(other, 'smartwatch');
    const looked = await s.cmd(`look ${them}:i:watch`);
    const said = squash(await looked.said());
    console.log(`24: ${said}`);
    expect(said).toMatch(/Its screen shows \d\d:\d\d\./);
    expect(said, 'theirs, and not your own').toMatch(new RegExp(`Owned by ${other.handle}`));
    // The whole of what arrived, cards and all — not only the words.
    const cards = ['card-opened', 'card-touched', 'subscription-result', 'subscription-delta'].flatMap((k) => s.envelopesOf(k));
    const everything = JSON.stringify([s.allFrames(), cards]);
    expect(everything.length).toBeGreaterThan(200);
    expect(everything).not.toMatch(/pulse|calm|heart|equanimity|asleep|walked|blood/i);

    await ev(wiz, `(${byId(theirs)}.setChargeFraction(0), 1)`);
    const dead = squash(await other.prose('look smartwatch'));
    console.log(`24: ${dead}`);
    expect(dead).toMatch(/Its screen is dark\./);
    expect(dead).not.toMatch(/Its screen shows/);
    expect(squash(await other.prose('measure body')), 'a bare wrist').toMatch(NOTHING_READS);
    expectOk(await s.cmd('testharness light clear'));
  }, 300_000);
});

suite('⭐ steps 10, 11 — a loose cobble, wet and dark', () => {
  afterAll(homeward);
  let watcher: Session;
  let loose: Session;

  it('11: …and wet, the same walk by day is still a yard', async () => {
    // Rain stands where somebody is by: in the yard, and in the lane and the market the bare feet go to next.
    watcher = await player('wear-watcher', SETTS);
    expectOk(await watcher.cmd('testharness light lit'));
    for (const place of [LANE, MARKET]) await player('wear-by', place);
    const fit = await player('wear-fit', MARKET);
    await inBoots(fit, '3');
    await groundAfter(watcher, 'rain', /Water stands in a film over the stone/);
    const said = await crossing(fit, 'walk south');
    console.log(`11, wet: ${said}`);
    expect(said).toMatch(/testbed cobbled yard/i);
    expect(said).not.toMatch(/sprawling|out from under/);
    expect(squash(await fit.prose('look me'))).not.toMatch(/ankle|lying down/);

    // Run in canvas, it goes from under you, and the room sees the feet go.
    const canvas = await player('wear-canvas', MARKET);
    expectOk(await canvas.cmd('introduce'));
    await watcher.drainProse();
    expect(await crossing(canvas, 'run south')).toMatch(/Your feet go out from under you on the wet stone\. You are lying down\./);
    expect(squash(await watcher.listen(1_000, { sinceDrain: true }))).toMatch(/'s feet go out from under (her|him|them|it) on the wet stone\./);
  }, 600_000);

  it('10: run across at night, wet, in boots a size too big — down you go, and the cup with you', async () => {
    loose = await player('wear-loose', MARKET);
    await inBoots(loose, '4');
    const cup = await hand(loose, CUP);
    await groundAfter(watcher, 'rain', /Water stands in a film over the stone/);
    expectOk(await watcher.cmd('testharness light very-dim'));
    expectOk(await loose.cmd('introduce'));
    await watcher.drainProse();

    const said = await crossing(loose, 'run south');
    console.log(`10: ${said}`);
    expect(said).toMatch(/You catch your foot on a loose cobble and go sprawling\. Your [\w ]*cup goes flying\. You are lying down\./);
    const seenByRoom = squash(await watcher.listen(1_000, { sinceDrain: true }));
    console.log(`10, the room: ${seenByRoom}`);
    expect(seenByRoom).toMatch(/catches a foot on a loose cobble and goes sprawling\. (Her|His|Their|Its) [\w ]*cup goes flying\./i);
    expect(await loose.query(`~here:i:#${cup}`, { fields: 'ref' }), 'the cup is on the ground').toHaveLength(1);
    expect(squash(await loose.prose('look me'))).toMatch(/Your left ankle is turned\./);

    // The same body, on the same ground, the same way: the same.
    expectOk(await loose.cmd('stand'));
    expectOk(await loose.cmd('go north'));
    expect(await crossing(loose, 'run south')).toMatch(/You catch your foot on a loose cobble and go sprawling\. You are lying down\./);
    // A swimmer or no, nobody trips by standing about: moving in the place is not a step.
    expectOk(await loose.cmd('stand'));
    expect(squash(await loose.prose('look'))).not.toMatch(/sprawling/);
    expectOk(await watcher.cmd('testharness light clear'));
  }, 600_000);
});

suite('⭐ step 17a — flat iron on wet setts', () => {
  afterAll(homeward);
  let wiz: Session;
  let groom: Session;
  let onLooker: Session;

  it('17a: on wet setts flat iron goes from under her, and studs hold', async () => {
    wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: SHED, wizard: true, committees: [TESTBED] });
    groom = await player('wear-groom', SHED);
    onLooker = await player('wear-yard', SETTS);
    open.push(wiz);
    expectOk(await onLooker.cmd('testharness light lit'));
    const mare = byPath(MARE);
    const her = await ev<string>(wiz, `${mare}.stuffId`);
    for (const need of ['satiation', 'hydration']) expectOk(await wiz.cmd(`testharness pool #${her} ${need} 100`));
    await lead(groom);
    await groundAfter(onLooker, 'rain', /Water stands in a film over the stone/);
    await onLooker.drainProse();
    const wet = await crossing(groom, 'walk west');
    console.log(`17a, wet: ${wet}`);
    expect(wet).toMatch(/The mare slips on the wet stone and scrambles up\./);
    expect(wet, 'and the one who leads her does not').not.toMatch(/out from under you/);
    expect(squash(await onLooker.listen(500, { sinceDrain: true }))).toMatch(/The mare slips on the wet stone and scrambles up\./);
    await crossing(groom, 'walk east');

    for (const hoof of [NEAR_FORE, 'body.leg.frontRight.hoof', 'body.leg.rearLeft.hoof', 'body.leg.rearRight.hoof']) {
      const on = await ev<string>(wiz, `${mare}.outermostAt('${hoof}').stuffId`);
      expectOk(await wiz.cmd(`testharness vanish #${on}`));
    }
    for (let i = 0; i < 4; i++) {
      await hand(wiz, `${SMITHS}/horseshoe/studded-horseshoe`);
      expect(squash(await wiz.prose('fit horseshoe to mare'))).toMatch(/You fit the studded horseshoe to the mare's (near|off) (fore|hind) and nail it home\./);
    }
    expect(await crossing(groom, 'walk west'), 'studs').not.toMatch(/slips/);
    await crossing(groom, 'walk east');
    expectOk(await onLooker.cmd('testharness light clear'));
  }, 900_000);
});

// ───────────────────────── the ground on the foot ─────────────────────────

const LANE = '/world/testbed/place/lane';
const HUT = '/world/testbed/place/hut';
const DRIVE = '/world/testbed/place/gravel-drive';
const DRACONICUS = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/draconicus';
const RAW = /The soles of your feet are rubbed raw\./;

/**
 * Up and down between two places, `laps` crossings of 4 m; how many it took
 * for something said to match, or `null`, and all that was said.
 */
async function pace(s: Session, there: string, back: string, laps: number, until: RegExp): Promise<{ at: number | null; said: string }> {
  await s.drainProse();
  let all = '';
  for (let i = 0; i < laps; i++) {
    const r = await s.cmd(`walk ${i % 2 === 0 ? there : back}`);
    expectOk(r);
    all += ` ${squash(await r.said())}`;
    if ((i + 1) % 4 === 0) all += ` ${squash(await s.listen(250, { sinceDrain: true }))}`;
    if (until.test(all)) return { at: i + 1, said: all };
  }
  all += ` ${squash(await s.listen(1_000, { sinceDrain: true }))}`;
  return { at: until.test(all) ? laps : null, said: all };
}
async function barefoot(tag: string, where: string): Promise<Session> {
  const s = await player(tag, where);
  await measure(s, 'me', ...AVERAGE);
  await dressing(s, 'remove me:i:shoes:worn');
  return s;
}

suite('⭐ steps 14, 15, 16, and the soles of 25 — barefoot', () => {
  afterAll(homeward);
  it('14: boards ask nothing of a bare foot; a mire fouls it; ice aches, and says so once', async () => {
    const watcher = await player('wear-ground', LANE);
    expectOk(await watcher.cmd('testharness light lit'));
    const bare = await barefoot('wear-bare', HUT);
    const shod = await player('wear-bare-shod', HUT);
    expectOk(await bare.cmd('testharness light lit'));
    expect(squash(await bare.prose('look floor'))).toMatch(/laid as boards/);
    expect(squash(await bare.prose('look me'))).toMatch(/You are barefoot\.(?! Your feet)/);
    expectOk(await bare.cmd('introduce'));
    expect(squash(await shod.prose(`look "${bare.handle}"`))).toMatch(/They are barefoot\./);
    expect(squash(await shod.prose('look me'))).not.toMatch(/barefoot/);

    // Rain stands where somebody is by: one in the lane, one in the market. Then
    // the sky clears, and what is left is water on earth.
    expectOk(await shod.cmd('walk west'));
    expectOk(await shod.cmd('testharness light lit'));
    expectOk(await watcher.cmd('testharness air-pin 285'));
    await groundAfter(watcher, 'rain', /A puddle of/);
    await groundAfter(watcher, 'clear', /waterlogged to mire/);
    expect(squash(await shod.prose('look floor'))).toMatch(/waterlogged to mire/);
    await crossing(bare, 'walk west');
    const muddy = squash(await bare.prose('look me'));
    console.log(`14: ${muddy}`);
    expect(muddy).toMatch(/You are barefoot\. Your feet are filthy, /);

    expectOk(await watcher.cmd('testharness air-pin 265'));
    const onIce = await crossing(bare, 'walk west');
    console.log(`14, the ice: ${onIce}`);
    expect(onIce).toMatch(/Your bare feet ache with the cold\./);
    expect(await crossing(bare, 'walk east'), 'once, not at every step').not.toMatch(/ache with the cold/);
    expect(await crossing(shod, 'walk west'), 'a shoe stands between').not.toMatch(/ache with/);
    expectOk(await watcher.cmd('testharness air-unpin'));
  }, 900_000);

  it('15, 16: gravel takes a soft sole raw, and a hard one and a dragonborn\'s not at all', async () => {
    const soft = await barefoot('wear-soft', DRIVE);
    const hard = await barefoot('wear-hard', DRIVE);
    expectOk(await hard.cmd('testharness light lit'));
    await groundAfter(hard, 'clear', /, loose underfoot\.(?! Snow)/);
    const scaled = await barefoot('wear-scaled', DRIVE);
    expectOk(await scaled.cmd(`testharness species ${scaled.handle} ${DRACONICUS}`));
    // A bare step, and there is a sole to harden.
    expectOk(await hard.cmd('walk west'));
    expectOk(await hard.cmd('walk east'));
    expect(squash(await hard.prose('look me'))).not.toMatch(/hard as leather/);
    expectOk(await hard.cmd('testharness pool me callus 80'));
    expect(squash(await hard.prose('look me'))).toMatch(/The soles of your feet are hard as leather\./);

    const paced = await Promise.all([pace(soft, 'west', 'east', 50, RAW), pace(hard, 'west', 'east', 50, RAW), pace(scaled, 'west', 'east', 50, RAW)]);
    const [raw] = paced;
    console.log(`15: a soft sole is raw after ${raw.at} crossings of gravel`);
    expect(raw.at, 'some 150 m').toBeGreaterThan(30);
    expect(squash(await soft.prose('look me'))).toMatch(RAW);
    for (const [who, s] of [['hard', hard], ['scaled', scaled]] as const) {
      expect(who === 'hard' ? paced[1].at : paced[2].at, who).toBeNull();
      expect(squash(await s.prose('look me')), who).toMatch(/You are barefoot\./);
      expect(squash(await s.prose('look me')), who).not.toMatch(/rubbed raw|blister/);
    }
    expect(squash(await scaled.prose('look me')), 'born so, not grown').not.toMatch(/hard as leather/);

    for (const s of [soft, hard, scaled]) s.close();
    kept.set('calluses', { check: async () => {
    const again = await Session.open(hard.handle, { startLocation: DRIVE });
    open.push(again);
    expect(squash(await again.prose('look me')), 'calluses kept').toMatch(/The soles of your feet are hard as leather\./);
    } });
  }, 600_000);
});

suite('⭐ steps 4b (the walk), 7 — a long walk in the shoes you were given, and in a pair a size too small', () => {
  afterAll(homeward);
  // The hour is nobody's business here: each place walked is held as light as day.
  const daylight = async (tag: string, ...places: string[]): Promise<void> => {
    for (const [i, place] of places.entries()) {
      const s = await player(`${tag}-${i}`, place);
      expectOk(await s.cmd('testharness light lit'));
      // …and clear of ice, which every people slips on.
      if (place === SETTS) await groundAfter(s, 'clear', /set as paving\.(?!.*(Snow|ice))/);
      s.close();
    }
  };

  it('4b: a halfling, a gnome and a troll walk far in what they were issued, over the setts, and nothing comes of it', async () => {
    await daylight('wear-day', LANE, MARKET, SETTS);
    // Each made in turn; then they walk side by side.
    const folk: Array<[string, Session]> = [];
    for (const [species, name] of [['halfling', 'Tansy'], ['gnome', 'Wimble'], ['troll', 'Hodge']] as const) {
      const handle = uniqueHandle(`wear-far-${species}`);
      (await Session.embody(handle, { species, name })).close();
      const s = await Session.open(handle, { startLocation: LANE });
      folk.push([species, s]);
    }
    await Promise.all(folk.map(async ([species, s]) => {
      // As far as a pair a size too small takes to blister, and a little over.
      const { said } = await pace(s, 'east', 'west', 72, /rubbing raw/);
      expectOk(await s.cmd('walk east'));
      const setts = await pace(s, 'south', 'north', 10, /sprawling|out from under/);
      expect(`${said} ${setts.said}`, species).not.toMatch(/rubb|sprawling|out from under/);
      expect(squash(await s.prose('look me')), species).not.toMatch(/blister|rubbed raw|ankle is turned/);
      s.close();
    }));
  }, 900_000);

  it('7: a size too small is a blister in a long walk, and not in a short one', async () => {
    const s = await player('wear-tight', LANE);
    await measure(s, 'me', ...AVERAGE);
    // As anybody types it first: two words are one name, and the line to type is offered.
    expect(squash(await (await s.cmd('remove canvas shoes')).said())).toMatch(/quote a name with a space in it: remove "canvas shoes"/);
    expect(await dressing(s, 'remove "canvas shoes"')).toMatch(/You take off a pair of canvas shoes\./);
    expect(squash(await (await s.cmd('remove "leather hats"')).said())).toMatch(/You aren't wearing leather hats\./);
    expect(await dressing(s, `wear #${await made(s, SHOES, '2')}`)).toMatch(/They pinch\./);
    const { at, said } = await pace(s, 'east', 'west', 90, /rubbing raw/);
    console.log(`7: a blister after ${at} crossings`);
    expect(said).toMatch(/Your heels are rubbing raw in a pair of canvas shoes\./);
    expect(at, 'some 270 m').toBeGreaterThan(55);
    expect(squash(await s.prose('look me'))).toMatch(/Your heels are blistered\./);
    // Said once: the next stretch says nothing more.
    expect((await pace(s, 'east', 'west', 8, /rubbing raw/)).at).toBeNull();
  }, 600_000);
});

suite('⭐ step 13, and the glass of 25 — glass one person leaves cuts another', () => {
  afterAll(homeward);
  it('the cut, the line, the record of who left it; a sole turns it', async () => {
    const host = await player('wear-host', STORE);
    const guest = await player('wear-guest-bare', SETTS);
    const shod = await player('wear-shod', SETTS);
    await measure(shod, 'me', ...AVERAGE);
    // What was there already is authored, and says so.
    expect(squash(await host.prose('look'))).toMatch(/A broken bottle lies in pieces on the floor\./);
    expect(squash(await host.prose('look floor'))).toMatch(/A broken bottle lies in pieces on the floor\./);
    // Take it up, so what is on the floor is what the host drops.
    const old = (await host.query('~here:i:glass', { fields: 'ref' })) as Array<{ stuffId: string }>;
    for (const g of old) expectOk(await host.cmd(`testharness vanish #${g.stuffId}`));
    expect(squash(await host.prose('look'))).not.toMatch(/lies in pieces/);

    const blamed = (): Array<Record<string, unknown>> => storedRows('accountability_events').filter((r) => String(r.sessionId).startsWith('left:'));
    const had = blamed().length;
    await hand(host, BOTTLE);
    expect(await crossing(host, 'drop bottle')).toMatch(/It hits the floor and breaks\./);
    expect(squash(await host.prose('look'))).toMatch(/A broken bottle lies in pieces on the floor\./);

    expect(await crossing(shod, 'walk south'), 'a sole turns it').not.toMatch(/step on broken glass/);
    await dressing(guest, 'remove me:i:shoes:worn');
    await host.drainProse();
    const said = await crossing(guest, 'walk south');
    console.log(`13: ${said}`);
    expect(said).toMatch(/You step on broken glass\. It opens the sole of your foot\./);
    const room = squash(await host.listen(1_000, { sinceDrain: true }));
    console.log(`13, the room: ${room}`);
    expect(room).toMatch(/steps on broken glass and pulls up short\./);

    // Who the host is, as a record names them: a curb laid in their name, and taken up again.
    const laid = plain(await host.prose('testharness hazard /platform/thing/footing/curb here by me')).replace(/&quot;/g, '"');
    const [hostIs, curb] = [/"leftBy":"([^"]+)"/.exec(laid)?.[1], /"id":"([^"]+)"/.exec(laid)?.[1]];
    expect(hostIs).toBeTruthy();
    expectOk(await host.cmd(`testharness vanish #${curb}`));
    const rows = blamed().slice(had);
    console.log(`13, the record: ${JSON.stringify(rows)}`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'harm', consented: false, leftOn: 'unkept', killer: hostIs });

    // Somebody else takes it up and throws it down again: what it does now is theirs.
    const [lay] = (await shod.query('~here:i:glass', { fields: 'ref' })) as Array<{ stuffId: string }>;
    expectOk(await shod.cmd(`get #${lay!.stuffId}`));
    expect(squash(await shod.prose(`throw #${lay!.stuffId}`))).toMatch(/You hurl .* away\./);
    const next = await player('wear-next-bare', SETTS);
    await dressing(next, 'remove me:i:shoes:worn');
    expect(await crossing(next, 'walk south')).toMatch(/You step on broken glass\./);
    const [, second] = blamed().slice(had);
    console.log(`13, thrown by another: ${JSON.stringify(second)}`);
    expect(second!.killer, 'not whoever broke it').toBeTruthy();
    expect(second!.killer, 'not whoever broke it').not.toBe(hostIs);
    next.close();
    // The host has it back on the floor, for the restart.
    expectOk(await host.cmd(`get #${lay!.stuffId}`));
    expectOk(await host.cmd(`drop #${lay!.stuffId}`));

    for (const s of [guest, shod]) s.close();
    host.close();
    kept.set('glass on a floor, and whose it is', { check: async () => {
    const after = await player('wear-after', SETTS);
    await dressing(after, 'remove me:i:shoes:worn');
    const again = await crossing(after, 'walk south');
    expect(again, 'still on the floor').toMatch(/You step on broken glass\. It opens the sole of your foot\./);
    expect(squash(await after.prose('look'))).toMatch(/A broken bottle lies in pieces on the floor\./);
    const later = blamed().slice(had);
    expect(later.map((r) => r.killer), 'and still theirs').toEqual([hostIs, second!.killer, hostIs]);
    } });
  }, 600_000);
});

// ───────────────────────── the Clock and the calendar ─────────────────────────

suite('⭐⭐ steps 19, 20, 21, 22, and the timers and alarms of 25 — the Clock', () => {
  afterAll(homeward);
  let s: Session;
  let other: Session;
  let wiz: Session;
  const HOURGLASS = '/world/testbed/thing/timepiece/hourglass';
  const ALARM_CLOCK = '/world/testbed/thing/timepiece/alarm-clock';
  const MECHANICAL = '/world/testbed/thing/timepiece/stopwatch';

  const say = async (who: Session, line: string): Promise<string> => squash(await who.prose(line));
  /** Real time goes by, they do something, and everything they were told. */
  const after = async (who: Session, span: string): Promise<string> => {
    await who.drainProse();
    await advanceWallClock(span);
    expectOk(await who.cmd('look me'));
    return squash(await who.listen(500, { sinceDrain: true }));
  };
  const asleep = async (who: Session): Promise<boolean> => ev<boolean>(wiz, `${byId(await idOf(who))}.isSleeping()`);

  it('19: a timer is told when it runs out, by itself and to nobody else; it is listed and cancelled; with nothing to time by, you count', async () => {
    s = await player('wear-timer', COBBLER);
    other = await player('wear-beside', COBBLER);
    wiz = await Session.open(uniqueHandle('wear-wiz'), { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
    open.push(wiz);
    expectOk(await s.cmd('testharness light lit'));
    await dress(s);
    await dress(other);

    expect(await say(s, 'timer')).toBe('No timers running.');
    expect(await say(s, 'timer 4m tea')).toBe('Timer set: tea, 4 minutes.');
    await advanceWallClock('2 minutes');
    expect(await say(s, 'timer')).toMatch(/^tea: (2 minutes|1 minute \d+ seconds?) left\.$/);
    expect(await say(s, 'timer cancel tea')).toBe('Timer cancelled: tea.');
    expect(await say(s, 'timer')).toBe('No timers running.');

    await say(s, 'timer 4m tea');
    await other.drainProse();
    const told = await after(s, '4 minutes');
    console.log(`19: ${told}`);
    expect(told).toMatch(/Your phone chimes: tea\./);
    expect(squash(await other.listen(300, { sinceDrain: true })), 'nobody else').not.toMatch(/phone|chimes|tea/);
    expect(await say(s, 'timer')).toBe('No timers running.');
    expect(await after(s, '10 minutes'), 'once').not.toMatch(/chimes/);

    // …and by itself, with nobody lifting a finger.
    expect(await say(s, 'timer 3s egg')).toBe('Timer set: egg, 3 seconds.');
    await s.drainProse();
    expect(squash(await s.listen(6_000))).toMatch(/^Your phone chimes: egg\.$/);

    const glass = await hand(s, HOURGLASS);
    expect(await say(s, 'timer 4m tea with hourglass'), 'it has one length in it').toBe('Timer set: tea, 10 minutes.');
    expect(await seen(s, 'hourglass')).toMatch(/The sand is running\.$/);
    expect(await after(s, '10 minutes'), 'sand makes no sound').not.toMatch(/tea/);
    expect(await seen(s, 'hourglass')).not.toMatch(/The sand is running/);
    // Out of the hand, and not dropped: it is glass.
    expectOk(await s.cmd(`testharness vanish #${glass}`));

    // Nothing that shows the Clock, and nothing that times: those two are the
    // app's, which says why it can't; the count is the person's own.
    expectOk(await s.cmd('switch phone off'));
    expect(await say(s, 'alarm 07:00')).toMatch(/^Clock can't reach your line: your .+ is off/);
    expect(await say(s, 'stopwatch start')).toMatch(/^Clock can't reach your line: your .+ is off/);
    expect(await say(s, 'timer 10m')).toBe('You start counting.');
    await s.drainProse();
    // Ten real minutes is 42.5 of the game's; a count is out by a fifth at most.
    await advanceWorldClock('33 minutes');
    expect(squash(await s.listen(500, { sinceDrain: true }))).not.toMatch(/you reckon/);
    await advanceWorldClock('19 minutes');
    const reckoned = squash(await s.listen(1_000, { sinceDrain: true }));
    console.log(`19: ${reckoned}`);
    expect(reckoned).toMatch(/About ten minutes have gone by, you reckon\./);
    expectOk(await s.cmd('switch phone on'));
  }, 600_000);

  it('19, 21: nobody sets, reads or stops another\'s Clock, nor a clock in another room', async () => {
    expect(await say(other, 'alarm 05:00 mine')).toBe('Alarm set for 05:00: mine.');
    expect(await say(other, 'timer 2h bread')).toBe('Timer set: bread, 2 hours.');
    const [theirs, clock] = [await idOf(other), await ev<string>(wiz, `${byId(await idOf(other))}.getHostedApp((a) => MixinApi.isReminding(a)).stuffId`)];
    await other.drainProse();
    for (const named of [`@${other.handle}:~apps`, `#${theirs}:~apps`, `#${clock}`]) {
      for (const line of ['alarm', 'alarm 03:00 boo', 'alarm cancel 05:00', 'timer', 'timer 1s boo', 'timer cancel bread', 'stopwatch start']) {
        const said = squash(await (await s.cmd(`${line} with ${named}`)).said());
        expect(said, `${line} with ${named}`).not.toMatch(/05:00|bread|Alarm set|Timer set|cancelled|stopwatch is running/);
      }
    }
    expect(squash(await other.listen(2_500, { sinceDrain: true })), 'and their phone is quiet').not.toMatch(/phone|boo/);
    expect(await say(other, 'alarm')).toBe('Alarm set for 05:00: mine.');
    expect(await say(other, 'timer')).toMatch(/^bread: /);
    expect(await say(other, 'alarm cancel 05:00')).toBe('Alarm cancelled: 05:00.');
    expect(await say(other, 'timer cancel bread')).toBe('Timer cancelled: bread.');

    const away = await player('wear-away', MARKET);
    const bell = await hand(away, ALARM_CLOCK);
    expectOk(await away.cmd(`drop #${bell}`));
    // A watch of their own in hand, which is what gives them `wind` and `adjust`.
    const own = await hand(s, WATCH);
    for (const line of [`alarm 03:00 with #${bell}`, `wind #${bell}`, `adjust #${bell} 04:00`]) {
      expect(squash(await (await s.cmd(line)).said()), line).toMatch(/can't reach/);
    }
    expect(await seen(away, `#${bell}`)).not.toMatch(/It is set for/);
    expectOk(await away.cmd(`testharness vanish #${bell}`));
    expectOk(await s.cmd(`testharness vanish #${own}`));
    away.close();
  }, 300_000);

  it('20: a stopwatch, on the phone and in the hand', async () => {
    expect(await say(s, 'stopwatch')).toBe('The stopwatch is stopped at zero.');
    expect(await say(s, 'stopwatch start')).toBe('The stopwatch is running.');
    await advanceWallClock('70 seconds');
    expect(await say(s, 'stopwatch lap')).toMatch(/^Lap: 1 minute 1\d seconds\.$/);
    expect(await say(s, 'stopwatch')).toMatch(/^Running: 1 minute [12]\d seconds\.$/);
    await advanceWallClock('140 seconds');
    const stopped = await say(s, 'stopwatch stop');
    expect(stopped).toMatch(/^Stopped at 3 minutes [34]\d seconds\.$/);
    await advanceWallClock('1 hour');
    expect(await say(s, 'stopwatch')).toBe(stopped);
    await hand(s, MECHANICAL);
    expect(await say(s, 'stopwatch start with stopwatch')).toBe('The stopwatch is running.');
    expect(await say(s, 'stopwatch stop with phone'), 'the phone\'s is another').toBe(stopped);
    expect(await say(s, 'stopwatch stop')).toMatch(/^Stopped at \d+ seconds?\.$/);
  }, 300_000);

  it('22: a reminder, half an hour before; snoozed, again; an entry with none says nothing', async () => {
    // The next whole minute at least 40 minutes off, in the world's real time.
    const start = new Date(Math.ceil(((await wallClockNow()) + 40 * 60_000) / 60_000) * 60_000);
    const iso = start.toISOString();
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(start);
    const month = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(start);
    const added = await say(s, `calendar add ${iso.slice(0, 10)} ${iso.slice(11, 16)} The show --zone UTC --remind 30m`);
    console.log(`22: ${added}`);
    expect(added).toMatch(new RegExp(`^Added: The show, ${day} the \\d+(st|nd|rd|th) of ${month} at ${iso.slice(11, 16)} — reminder 30 minutes before\\.$`));
    expect(await say(s, 'calendar snooze'), 'nothing yet').not.toMatch(/Reminded again/);
    expect(await say(s, `calendar add ${iso.slice(0, 10)} ${iso.slice(11, 16)} A quiet one --zone UTC`)).toMatch(/^Added to your calendar: /);
    expect(await after(s, '5 minutes'), 'not yet').not.toMatch(/Your calendar:/);
    const told = await after(s, '7 minutes');
    console.log(`22: ${told}`);
    expect(told).toMatch(/Your calendar: The show, in (28|29|30) minutes\./);
    expect(told).not.toMatch(/quiet/);
    expect(await say(s, 'calendar snooze')).toBe('Reminded again in 10 minutes.');
    expect(await after(s, '5 minutes')).not.toMatch(/Your calendar:/);
    const again = await after(s, '5 minutes');
    console.log(`22: ${again}`);
    expect(again).toMatch(/Your calendar: The show, in (18|19|20) minutes\./);
    const past = await after(s, '1 hour');
    expect(past, 'and that is all').not.toMatch(/Your calendar:/);

    // A clinician's date, on the game's clock, still says so when it comes, and can be put off too.
    for (let i = 0; i < 8; i++) expectOk(await wiz.cmd('practice medicine hard success'));
    await hand(wiz, '/trade/medicine/thing/suture-kit');
    expectOk(await wiz.cmd(`testharness body-wound ${s.handle} body.arm.right edge 4`));
    const sewn = squash(await wiz.prose(`suture #${await idOf(s)}`));
    console.log(`22: ${sewn}`);
    expect(sewn).toMatch(/You stitch the .+ closed\. The return date is on their calendar\./);
    expect(await say(s, 'calendar')).toMatch(/Remove stitches/);
    await s.drainProse();
    await advanceWorldClock('11 minutes');
    expect(squash(await s.listen(500, { sinceDrain: true }))).toMatch(/Your calendar: Remove stitches\./);
    expect(await say(s, 'calendar snooze 1m')).toBe('Reminded again in 1 minute.');
    expect(await after(s, '1 minute')).toMatch(/Your calendar: Remove stitches\./);
  }, 300_000);

  it('21: an alarm rings and wakes the room; set to vibrate, or tapped by a watch, it wakes one', async () => {
    /** Both turn in; an hour on, an alarm of `s`'s has gone off. */
    const night = async (): Promise<{ hour: string; mine: string; theirs: string }> => {
      const hour = hhmm((await trueMinute()) + 40);
      const line = await say(s, `alarm ${hour}`);
      expect(line).toBe(`Alarm set for ${hour}.`);
      for (const who of [s, other]) {
        await who.cmd('lie');
        expectOk(await who.cmd('sleep'));
        await who.drainProse();
      }
      expect([await asleep(s), await asleep(other)]).toEqual([true, true]);
      await advanceWorldClock('42 minutes');
      const [mine, theirs] = [squash(await s.listen(1_000, { sinceDrain: true })), squash(await other.listen(300, { sinceDrain: true }))];
      console.log(`21, ${hour}: «${mine}» «${theirs}»`);
      return { hour, mine, theirs };
    };
    const up = async (): Promise<void> => {
      for (const who of [s, other]) {
        await who.cmd('wake');
        await who.cmd('stand');
      }
    };
    await mareWatered();
    await up();
    const aloud = await night();
    expect(aloud.mine).toMatch(new RegExp(`Your phone rings: ${aloud.hour}\\. You wake\\.`));
    expect(aloud.theirs).toMatch(/A phone rings\./);
    expect([await asleep(s), await asleep(other)], 'the room').toEqual([false, false]);
    expect(await say(s, 'alarm'), 'once').toBe('No alarms set.');
    await up();

    expectOk(await s.cmd('settings set phone.alerts vibrate'));
    const felt = await night();
    expect(felt.mine).toMatch(new RegExp(`Your phone buzzes against you: ${felt.hour}\\. You wake\\.`));
    expect(felt.mine).not.toMatch(/rings/);
    expect(felt.theirs).not.toMatch(/phone|rings|buzz/);
    expect([await asleep(s), await asleep(other)], 'only them').toEqual([false, true]);
    await up();
    expectOk(await s.cmd('settings set phone.alerts aloud'));

    await hand(s, SMARTWATCH);
    expect(await dressing(s, 'wear smartwatch')).toMatch(/on your left wrist\.$/);
    const tapped = await night();
    expect(tapped.mine).toMatch(new RegExp(`Your watch taps at your wrist: ${tapped.hour}\\. You wake\\.`));
    expect(tapped.theirs, 'nothing').not.toMatch(/phone|watch|taps|rings/);
    expect([await asleep(s), await asleep(other)], 'only them').toEqual([false, true]);
    await up();
    expectOk(await s.cmd('remove smartwatch'));
    await s.listen(300);

    // The bell on a clock of its own, by its own hands.
    const bell = `#${await hand(s, ALARM_CLOCK)}`;
    expectOk(await s.cmd(`wind ${bell}`));
    expectOk(await s.cmd(`adjust ${bell} 06:30`));
    expect(await say(s, `alarm 07:00 with ${bell}`)).toBe('Alarm set for 07:00.');
    expect(await seen(s, bell)).toMatch(/It is set for 07:00\.$/);
    expectOk(await s.cmd(`drop ${bell}`));
    await other.cmd('lie');
    expectOk(await other.cmd('sleep'));
    await other.drainProse();
    await s.drainProse();
    await advanceWorldClock('32 minutes');
    const rang = [squash(await s.listen(500, { sinceDrain: true })), squash(await other.listen(300, { sinceDrain: true }))];
    console.log(`21, the bell: ${JSON.stringify(rang)}`);
    for (const heard of rang) expect(heard).toMatch(/An alarm clock clangs\./);
    expect(await asleep(other)).toBe(false);
    expectOk(await s.cmd(`testharness vanish ${bell}`));
    await up();
  }, 900_000);

  it('25 (what is to be kept): an alarm every day, and two timers', async () => {
    const name = s.handle;
    kept.set('timers and alarms, and what came meanwhile told once', { stage: async () => {
    s = await Session.open(name, { startLocation: COBBLER });
    open.push(s);
    await s.drainProse();
    expect(await say(s, 'alarm 07:00 --every day')).toBe('Alarm set for 07:00, every day.');
    expect(await say(s, 'alarm cancel 08:00')).toBe('You have no alarm at 08:00.');
    expect(await say(s, 'timer 90s toast')).toBe('Timer set: toast, 1 minute 30 seconds.');
    expect(await say(s, 'timer 5h bread')).toBe('Timer set: bread, 5 hours.');
    }, check: async () => {
    await advanceWallClock('2 minutes');
    s = await Session.open(name, { startLocation: COBBLER });
    open.push(s);
    const told = squash(`${s.entered()} ${await s.listen(3_000, { sinceDrain: true })}`);
    console.log(`25: ${told.slice(-300)}`);
    expect(told.match(/Your phone chimes: toast\./g), 'once').toHaveLength(1);
    expect(await say(s, 'timer')).toMatch(/^bread: 4 hours \d+ minutes( \d+ seconds?)? left\.$/);
    expect(await say(s, 'alarm')).toBe('Alarm set for 07:00, every day.');
    await s.drainProse();
    expectOk(await s.cmd('look me'));
    expect(squash(await s.listen(500, { sinceDrain: true })), 'and not again').not.toMatch(/toast/);

    expect(await say(s, 'alarm cancel 07:00')).toBe('Alarm cancelled: 07:00.');
    expect(await say(s, 'alarm')).toBe('No alarms set.');
    // Off the line, it takes what was set with it.
    expectOk(await s.cmd('apps uninstall clock'));
    expect(await say(s, 'alarm')).toMatch(/^Clock isn't on your line/);
    expectOk(await s.cmd('apps install clock'));
    expect(await say(s, 'timer')).toBe('No timers running.');
    } });
    expect(await say(s, 'alarm')).toBe('No alarms set.');
  });
});

// ───────────────────────── the restart ─────────────────────────

suite('⭐⭐ step 25 — the restart: what every step above left is as it was', () => {
  it('the world stops and comes back', async () => {
    for (const [what, { stage }] of kept) {
      // One that cannot be staged is its own failure, and nobody else's.
      await stage?.().catch((err: unknown) => {
        kept.set(what, { check: () => Promise.reject(err) });
      });
    }
    homeward();
    await restartWorld();
  }, 1_500_000);

  it.each([
    'sizes, and the shoes on your feet',
    'a pair paid for, on the rack',
    'glass on a floor, and whose it is',
    'calluses',
    'what is on a hoof, and how much hoof there is',
    'a watch as late as it was, on the wrist it was on',
    'timers and alarms, and what came meanwhile told once',
  ])('%s', async (what) => {
    const left = kept.get(what);
    if (left === undefined) throw new Error(`nothing was left to check: the step that leaves '${what}' did not get that far`);
    await left.check();
  }, 600_000);

  it('the weather and the lights are given back', async () => {
    for (const place of [SETTS, LANE, MARKET, HUT, DRIVE, COBBLER]) {
      const s = await player('wear-last', place);
      expectOk(await s.cmd('testharness light clear'));
      if (place === SETTS) expectOk(await s.cmd('testharness weather-unpin'));
      s.close();
    }
  }, 300_000);
});
