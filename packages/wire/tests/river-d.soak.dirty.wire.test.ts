/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak`, run by the soak lane
 * after merge, never in a blocking run). Moved whole from
 * `river-d.dirty.wire.test.ts` by the soak-harness census (2026-10-30):
 * one voyage of one ship that must float — the season is walked until the water rises.
 *
 * River, stage D — ⭐⭐ **a ship on the river**, driven over the wire.
 *
 * The river requirements' drive, steps 25, 26 and 28–31, numbering kept:
 * the *Ostrander* boarded at the city quay and under way upstream; wooding
 * up at the woodyard landing; over her side into the river where she is;
 * a sounding; a course past the falls refused; and down to the mouth and
 * out over the bar onto the sea — and back in.
 *
 * Steps run elsewhere, and why:
 *  - 27 (a canoe swamped by her wake): a canoe in the channel within hail
 *    of her as she passes is a meeting the drive cannot arrange in the
 *    clock it has; the wake's arithmetic is unit-tested on the warren.
 *  - 29's grounding in a dry August below Hob's Bend: the month a drive
 *    finds the world in decides it; the ground, lightening and the kedge
 *    are unit-tested (`Voyaging.line.test.ts`, `RiverRead.test.ts`).
 *
 * ⭐ Every checkpoint asserts the verb was UNDERSTOOD and a state change or
 * the words that prove one.
 *
 * ⚠⚠ `.dirty.`: it moves the Ostrander off her berth, burns her wood and
 * moves the clock. None of it is produced again.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  advanceWorldClock,
  worldClockNow,
  stageShip,
} from '../src/harness';

export const DIRTY_REASON =
  'takes the Ostrander off her berth, burns her cordwood, puts her out on ' +
  'the sea and moves the clock — none of it produced again';

declareFile({
  file: 'river-d.soak.dirty.wire.test.ts',
  packs: ['test-fixtures', 'water', 'transport', 'trade-forestry', 'generic-objects'],
  dirtyReason: DIRTY_REASON,
});

const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';
const QUAY = '/world/terminus/city/wharfside/bank';
const DECK = '/world/terminus/ships/ostrander/deck';

const squash = (t: string) => plain(t).replace(/\s+/g, ' ').trim();
const open: Session[] = [];

async function session(handle: string, at: string): Promise<Session> {
  const s = await Session.open(handle, { startLocation: at });
  open.push(s);
  return s;
}

async function say(s: Session, text: string): Promise<string> {
  await s.drainProse();
  const r = await s.cmd(text);
  return squash(await r.said());
}

async function look(s: Session): Promise<string> {
  await s.drainProse();
  return squash(await s.prose('look here'));
}

async function morning(): Promise<void> {
  // ⭐ Late spring (days 60–100 of the 360-day year): the snowmelt is in the
  // river and the pools are open — the drive swims and steams in it.
  // ⚠ Few, large jumps to the season's first morning (soak run cc6de0972):
  // climbed in 5-day steps, a fresh world took 10–38 s to settle each, the
  // step overran its budget and the abandoned climb kept jumping into the
  // steps after it. A jump past a game day is a span — this is a soak file, and
  // the harness sends the soak flag under `pnpm wire:soak`. The drive's
  // first call comes before any drive body is made, so nobody lives
  // through the gap unfed.
  const DAY = 86_400;
  const now = await worldClockNow();
  const day = Math.floor(now / DAY) % 360;
  if (day < 60 || day > 100) {
    const toDay = (60 - day + 360) % 360;
    // ⚠ In fortnights, not one jump: a jump of a month or more blocks the
    // world's event loop and never returns (#137); a fortnight did.
    let left = Math.ceil(toDay * DAY + 8 * 3600 - (now % DAY));
    while (left > 0) {
      const step = Math.min(left, 14 * DAY);
      await advanceWorldClock(`${step} seconds`);
      left -= step;
    }
    return;
  }
  const t = now % DAY;
  if (t >= 8 * 3600 && t <= 13 * 3600) return;
  const hours = Math.ceil(((8 * 3600 - t + DAY) % DAY) / 3600);
  for (let h = hours; h > 0; h -= 5) await advanceWorldClock(`${Math.min(5, h)} hours`);
}

/** The km the readout gives: `She is 8.8 km above the mouth`. */
function kmOf(readout: string): number | null {
  const m = readout.match(/(\d+(?:\.\d+)?) km above the mouth/);
  if (m) return Number(m[1]);
  const meters = readout.match(/(\d+) meters above the mouth/);
  return meters ? Number(meters[1]) / 1000 : null;
}

/** Wait until the readout says she is not under way, moving the clock. */
async function lies(s: Session, tries = 12): Promise<string> {
  let said = '';
  for (let i = 0; i < tries; i++) {
    await advanceWorldClock('30 minutes');
    await s.listen(3_000);
    said = await say(s, 'course');
    if (/not under way/.test(said)) return said;
  }
  return said;
}

/**
 * Set a course; if the river has her aground, let the season turn (the
 * water rises, and the next course finds her floating) and try again.
 */
async function steam(s: Session, course: string): Promise<string> {
  let said = '';
  let asked = course;
  for (let i = 0; i < 24; i++) {
    said = await say(s, asked);
    const then = squash(await s.listen(8_000));
    console.log(`steam ${asked} [${i}]: ${said.slice(0, 200)} | then: ${then.slice(0, 300)}`);
    // Among snags, or stopped at their edge: the master takes her through slow.
    if (/snags|Snags ahead/.test(said + ' ' + then) && !/ slow$/.test(asked)) {
      asked = `${course} slow`;
      continue;
    }
    if (!/hard aground/.test(said)) return said;
    await advanceWorldClock('5 days');
    await advanceWorldClock('5 days');
  }
  return said;
}

let master: Session;
const MASTER = uniqueHandle('rdm');

afterAll(() => {
  for (const s of open) s.close();
});

suite('stage D — a ship on the river', () => {
  it('25. aboard the Ostrander at the city quay; under way upstream, she makes ground against the current', async () => {
    // The season first: nobody of the drive's is made until it has turned.
    await morning();
    master = await session(MASTER, QUAY);
    // ⭐ Only her master takes the helm. Her company is the City's (its
    // cap table: /world/terminus/idea/budget), and the City appoints through the
    // committee over /world/terminus/city/terminal — so the founder, SEATED on
    // that committee (the founder sits on none by default since the
    // wizard-axis build, D18), puts this player in command.
    // ⚠ (soak run cc6de0972) By what the founder KNOWS them as: a stranger
    // is "a human" — they meet on the quay first.
    const me = await master.query('me', { fields: ['displayName'] });
    const self = String((me[0] as { displayName?: unknown } | undefined)?.displayName ?? '');
    const gov = await Session.open('founder', {
      startLocation: QUAY,
      committees: ['/world/terminus/city/terminal'],
    });
    try {
      await gov.drainProse();
      expectOk(await master.cmd('introduce'));
      const met = squash(await gov.listen(4_000));
      // The line follows the body's pronouns ("herself", "himself",
      // "themselves"): matching only "themselves" fell back to the stranger
      // form, and `house appoint "a human"` resolved to the founder himself.
      const name = met.match(/introduces (?:\w+self|themselves) as ([^.]+)\./)?.[1]?.trim() ?? self;
      expect(name, `the founder never heard the introduction: ${met}`).not.toMatch(/^an? /);
      const appointed = await gov.cmd(`house appoint "${name}" to master at /world/terminus/ships/ostrander/idea/outfit`);
      expectOk(appointed);
      expect(squash(await appointed.said()), 'the founder appointed himself').not.toMatch(/founder is now/i);
    } finally {
      gov.close();
    }
    const aboard = await master.cmd('go ostrander');
    expect(aboard.status, squash(await aboard.said())).toBe('ok');
    const deck = await look(master);
    expect(deck, deck).toMatch(/wheelhouse|stack|wheel/i);

    const before = kmOf(await say(master, 'course'));
    expect(before, 'the readout gave no km').not.toBeNull();
    const steam1 = await steam(master, 'course upstream');
    expect(steam1, steam1).toMatch(/under way upstream/);
    await advanceWorldClock('20 minutes');
    await master.listen(3_000);
    const after = kmOf(await say(master, 'course'));
    expect(after!, 'she did not move up the river').toBeGreaterThan(before!);
  }, 2_400_000); // the season climb (morning) runs in this step

  it('26. course for the woodyard: she comes alongside; ashore, buy cordwood, and feed her bin', async () => {
    let set = await steam(master, 'course woodyard');
    expect(set, set).toMatch(/for the woodyard|woodyard landing/i);
    let at = await lies(master);
    // Stopped short — at the edge of snags — she goes on, slow.
    for (let i = 0; i < 4 && !/woodyard/i.test(at); i++) {
      set = await steam(master, 'course woodyard slow');
      at = await lies(master);
    }
    expect(at, at).toMatch(/woodyard/i);
    // Ashore at the woodyard, and back aboard with a length of wood.
    const s = await Session.open(uniqueHandle('rdw'), { startLocation: BANK_HALL });
    expectOk(await s.cmd('bank open'));
    const gov = await Session.open('founder', { startLocation: BANK_HALL });
    try {
      expectOk(await gov.cmd(`reserve override 50 to ${s.handle} "wire: river funding"`));
    } finally {
      gov.close();
    }
    s.close();
    const ashore = await master.cmd('go ashore');
    expect(ashore.status, squash(await ashore.said())).toBe('ok');
    expect(await look(master)).toMatch(/woodyard|rick|cordwood/i);
    // The master has no money; the hand who does buys and carries.
    const hand = await session(s.handle, '/world/terminus/country/woodyard/landing');
    expectOk(await hand.cmd('buy "length of cordwood"'));
    const aboard = await hand.cmd('go ostrander');
    expect(aboard.status, squash(await aboard.said())).toBe('ok');
    const fed = await say(hand, 'put cordwood in bin');
    expect(fed, fed).toMatch(/put|bin/i);
    expectOk(await master.cmd('go ostrander'));
  }, 900_000);

  it('30. a course for a landing above the falls is refused before she moves', async () => {
    const r = await master.cmd('course put-in');
    const said = squash(await r.said());
    expect(said, said).toMatch(/Nothing goes past the falls/);
  }, 120_000);

  it('29. a sounding: the lead finds the bottom under her', async () => {
    const r = await master.cmd('measure depth');
    const said = squash(await r.said());
    expect(said, said).toMatch(/lead finds bottom at/);
  }, 120_000);

  it('28. over her side under way: you are in the river where she is; her course waits for you unless she leaves you', async () => {
    const steam2 = await steam(master, 'course downstream slow');
    expect(steam2, steam2).toMatch(/under way downstream/);
    // ⭐ Her rooms are a copy she stands (zone-instancing D12): stand her up
    // before opening a session in one by its row.
    await stageShip('/world/terminus/ships/ostrander/structure', {});
    const swimmer = await session(uniqueHandle('rds'), DECK);
    const over = await swimmer.cmd('go side');
    expect(over.status, squash(await over.said())).toBe('ok');
    const wet = await look(swimmer);
    expect(wet, wet).toMatch(/In the river|In the Kestrel|water/i);
    const still = await say(master, 'course');
    expect(still, still).toMatch(/Your course: downstream/);
    // Her course waits for her people in the water — unless she leaves them.
    const waits = await say(master, 'course downstream slow');
    expect(waits, waits).toMatch(/people in the water/);
    const leaves = await say(master, 'course downstream slow --leaving-them');
    expect(leaves, leaves).toMatch(/You leave .* in the water/);
  }, 300_000);

  it('31. down to the mouth and out over the bar: she is on the sea; at the bar, the river’s name takes her back in', async () => {
    const out = await steam(master, 'course bar');
    expect(out, out).toMatch(/under way downstream/);
    // ⭐ Everything heard on the way down, not only the last watch's (the
    // drive lost a grounding that was told on the first).
    let sea = '';
    for (let i = 0; i < 16; i++) {
      await advanceWorldClock('30 minutes');
      sea += ' ' + squash(await master.listen(3_000));
      if (/out over the bar/.test(sea)) break;
      // ⭐ Her stop is found by her next WATCH (ten game minutes on a river —
      // under a minute of real time at 12×), and a clock jump does not run
      // one: at the mouth, stay for it (the browser walk saw her go out over
      // the bar a watch after she reached it; this loop never waited).
      const where = await say(master, 'course');
      // ⚠ (soak repair, 2026-11-17) 31 undetermined: each half-hour's
      // readout, so the next run shows where she stopped going down.
      console.log(`down [${i}] course: ${where.slice(0, 200)} | heard: ${sea.slice(-200)}`);
      if (/at the mouth|0 meters above the mouth/.test(where)) {
        sea += ' ' + squash(await master.listen(70_000));
        break;
      }
    }
    console.log(`down to the bar: ${sea.slice(0, 1500)}`);
    expect(sea, 'she never came out over the bar').toMatch(/out over the bar/);
    const readout = await say(master, 'course');
    expect(readout, readout).toMatch(/by reckoning/);
    const back = await say(master, 'course kestrel');
    expect(back, back).toMatch(/in over the bar/);
    const onRiver = await say(master, 'course');
    expect(onRiver, onRiver).toMatch(/above the mouth/);
  }, 900_000);
});
