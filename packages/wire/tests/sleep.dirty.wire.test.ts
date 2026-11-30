/**
 * ⭐⭐ The sleep drive — the exit criterion for the sleep build
 * (requirements § Blocking drive, 20 steps).
 *
 * Tests build state; this USES it. Asleep is a state of consciousness: the
 * body is taken (its verbs refuse) and the room unseen, the mind's channel
 * open through a tuner that needs no eyes, woken by a shake, your name or
 * harm. The body asks for sleep in words (drowsy · weary · exhausted) and a
 * night in a good bed answers it. Logout is a night, billed at the return
 * (W7). A dropped connection is held, then signs out from the drop.
 *
 * ⚠ Every *not woken* and *no word* checkpoint also asserts the positive
 * state it depends on (the body IS asleep; the species IS the construct),
 * so none passes for the wrong reason.
 *
 * ⭐ It stands in the scaffold (`/world/testbed`): the HALL's bed, the lit
 * HALL, the dark CELLAR, the outdoor YARD. The content consumers (the
 * general store's bedroll and nightshirt, the dorm bed) are the browser
 * walk's (`e2e/tests/sleep-walk.spec.ts`).
 *
 * ⚠ `.dirty.`: it sweats into the hall's bed and leaves sleepy, hungry test
 * characters behind (the runner purges them).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  hand,
  nourish,
  pinWeather,
  unpinWeather,
  restartWorld,
  advanceWorldClock,
  HALL,
  YARD,
  CELLAR,
} from '../src/harness';

export const DIRTY_REASON =
  "sweats into the hall's bed and leaves sleepy, hungry test characters " +
  'behind (the runner purges them); a re-run soils its own bed again';

declareFile({
  file: 'sleep.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names'],
  dirtyReason: DIRTY_REASON,
});

/**
 * ⚠ The night itself (W7) rides cast-in-winter's clock walk. Until it has
 * merged, the steps that bill a sign-out as a night are skipped, never
 * passed: steps 11, 12, 15, 16 and the second half of 17.
 */
const NIGHT = process.env.SLEEP_NIGHT === '1';

const HEADSET = '/stuff/thing/gear/headset';
const MAIL = '/stuff/thing/armor/mail-hauberk';
const BEDROLL = '/stuff/thing/gear/bedroll';
const NIGHTSHIRT = '/stuff/thing/clothes/nightshirt';
const CONSTRUCT = '/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv';

let wiz: Session;
const opened: Session[] = [];
const log = (label: string, text: string): void => console.info(`[sleep drive] ${label}: ${text.slice(0, 900)}`);

/** A named person in `where` (a name others can say — embody writes it). */
async function person(tag: string, where: string): Promise<{ s: Session; name: string; handle: string }> {
  const handle = uniqueHandle(tag);
  const name = `${tag[0]!.toUpperCase()}${tag.slice(1)}${Math.floor(Math.random() * 900 + 100)}`;
  const first = await Session.embody(handle, { name });
  first.close();
  const s = await Session.open(handle, { startLocation: where });
  opened.push(s);
  await s.drainProse();
  return { s, name, handle };
}

/** Reopen `handle` where its body is (never re-homed). */
async function reopen(handle: string): Promise<Session> {
  const s = await Session.open(handle);
  opened.push(s);
  return s;
}

async function say(s: Session, text: string): Promise<string> {
  return plain(await (await s.cmd(text)).said());
}

/** A command's prose plus what the body said just after it. */
async function doAndHear(s: Session, text: string, ms = 1500): Promise<string> {
  const pending = await s.listen(ms, { sinceDrain: true });
  const said = await say(s, text);
  const after = await s.listen(ms, { sinceDrain: true });
  return `${pending}\n${said}\n${after}`;
}

interface Row { asleep?: boolean; sleepiness?: string; breath?: string; hunger?: string; thirst?: string }
async function row(s: Session): Promise<Row> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return ((rows[0] as { bodyState?: Row } | undefined)?.bodyState ?? {}) as Row;
}

async function ref(s: Session): Promise<string> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return `#${String((rows[0] as { stuffId?: string } | undefined)?.stuffId ?? '')}`;
}

/** Advance the world `hours` in three-hour jumps (the standing-world guard
 * drops a gap over four hours until W7), reading `s` after each. */
async function hours(n: number, ...readers: Session[]): Promise<void> {
  let left = n;
  while (left > 0) {
    const step = Math.min(3, left);
    await advanceWorldClock(`${step} hours`);
    for (const r of readers) await say(r, 'assess');
    left -= step;
  }
}

beforeAll(async () => {
  wiz = await Session.open('founder', { startLocation: HALL, wizard: true });
  opened.push(wiz);
  await wiz.drainProse();
}, 300_000);

afterAll(async () => {
  await unpinWeather(YARD).catch(() => undefined);
  for (const s of opened) s.close();
});

suite('sleep — the body is taken, the mind is not, the body asks for it', () => {
  let ada: { s: Session; name: string; handle: string };
  let bo: { s: Session; name: string; handle: string };

  beforeAll(async () => {
    ada = await person('ada', HALL);
    bo = await person('bo', HALL);
    await say(ada.s, 'introduce');
    await say(bo.s, 'introduce');
  }, 300_000);

  it('1 · asleep in a bed', async () => {
    expectOk(await ada.s.cmd('lie bed'));
    const said = await doAndHear(ada.s, 'sleep');
    log('1', said);
    expect(said).toMatch(/You fall asleep\./);
    expect((await row(ada.s)).asleep).toBe(true);
  });

  it('2 · the body is taken', async () => {
    for (const verb of ['look', 'say hello', 'go south', 'stand']) {
      const said = await say(ada.s, verb);
      expect(said, verb).toMatch(/You are asleep\./);
    }
    expect((await row(ada.s)).asleep).toBe(true);
    // The mind's verbs are not the body's.
    expect(await say(ada.s, 'help sleep')).toMatch(/Fall asleep/i);
  });

  it('3 · the mind is not: a worn headset sends and receives; a phone alone holds', async () => {
    // Ada wakes to put the headset on, then sleeps again.
    await say(ada.s, 'wake');
    await hand(ada.s, HEADSET);
    expectOk(await ada.s.cmd('wear headset'));
    expectOk(await ada.s.cmd('sleep'));
    expect((await row(ada.s)).asleep).toBe(true);
    const sent = await say(ada.s, `dm ${bo.name} talking in my sleep`);
    log('3 headset send', sent);
    expect(sent).not.toMatch(/asleep/);
    expect(await doAndHear(bo.s, 'assess', 2000)).toMatch(/talking in my sleep/);
    ada.s.clearCaptures();
    await say(bo.s, `dm ${ada.name} can you hear me`);
    expect(await ada.s.listen(2500)).toMatch(/can you hear me/);

    // Bo, with only the phone everyone starts with, asleep: held, told why.
    expectOk(await bo.s.cmd('lie'));
    expectOk(await bo.s.cmd('sleep'));
    expect((await row(bo.s)).asleep).toBe(true);
    const held = await say(bo.s, `dm ${ada.name} from a phone in my sleep`);
    log('3 phone send', held);
    expect(held).toMatch(/phone is in your hand, and you are asleep/i);
    expect(held).toMatch(/Held/);
    // Waking, it goes.
    bo.s.clearCaptures();
    await say(bo.s, 'wake');
    expect(await bo.s.listen(3000)).toMatch(/Sending what you held/);
    await say(bo.s, 'stand');
  });

  it('4 · seen asleep', async () => {
    expect((await row(ada.s)).asleep).toBe(true);
    const seen = await say(bo.s, `look ${await ref(ada.s)}`);
    log('4', seen);
    expect(seen).toMatch(/asleep/i);
  });

  it("5 · quiet doesn't wake", async () => {
    ada.s.clearCaptures();
    await say(bo.s, 'say the kettle is on');
    await say(bo.s, 'smile');
    expect((await row(ada.s)).asleep).toBe(true);
    expect(await ada.s.listen(1500)).not.toMatch(/kettle/);
  });

  it('6 · your name does', async () => {
    expect((await row(ada.s)).asleep).toBe(true);
    ada.s.clearCaptures();
    await say(bo.s, `say ${ada.name}, it is morning`);
    const heard = await ada.s.listen(2000);
    log('6', heard);
    expect(heard).toMatch(/Someone says your name, and you wake\./);
    expect((await row(ada.s)).asleep).toBeFalsy();
  });

  it('7 · shaken; and yourself', async () => {
    expectOk(await ada.s.cmd('sleep'));
    expect((await row(ada.s)).asleep).toBe(true);
    ada.s.clearCaptures();
    expectOk(await bo.s.cmd(`wake ${await ref(ada.s)}`));
    expect(await ada.s.listen(1500)).toMatch(/shakes you awake/);
    expect((await row(ada.s)).asleep).toBeFalsy();
    expectOk(await ada.s.cmd('sleep'));
    expect(await say(ada.s, 'wake')).toMatch(/You wake\./);
    expect((await row(ada.s)).asleep).toBeFalsy();
  });

  it('8 · harm wakes', async () => {
    expectOk(await ada.s.cmd('sleep'));
    expect((await row(ada.s)).asleep).toBe(true);
    ada.s.clearCaptures();
    await say(wiz, `testharness body-wound ${ada.handle} body.arm.left point 1`);
    expect(await ada.s.listen(2000)).toMatch(/You wake, hurt\./);
    expect((await row(ada.s)).asleep).toBeFalsy();
  });

  it('9 · the body asks for sleep — and nothing else is refused', async () => {
    const cy = await person('cy', HALL);
    await nourish(cy.s);
    expect((await row(cy.s)).sleepiness).toBeUndefined();
    cy.s.clearCaptures();
    await hours(16, cy.s);
    await nourish(cy.s);
    const r16 = await row(cy.s);
    log('9 row@16', JSON.stringify(r16));
    expect(['drowsy', 'weary']).toContain(r16.sleepiness);
    await hours(8, cy.s);
    await nourish(cy.s);
    expect((await row(cy.s)).sleepiness).toBe('exhausted');
    const cues = await cy.s.listen(1500, { sinceDrain: false });
    log('9 cues', cues);
    for (const verb of ['say still standing', 'go east', 'go west', 'stand']) {
      expect(await say(cy.s, verb), verb).not.toMatch(/asleep|too tired/i);
    }
    (globalThis as { __sleepyCy?: string }).__sleepyCy = cy.handle;
  }, 600_000);

  it('10 · a night in a good bed', async () => {
    const handle = (globalThis as { __sleepyCy?: string }).__sleepyCy!;
    const cy = await reopen(handle);
    await cy.drainProse();
    expect((await row(cy)).sleepiness).toBe('exhausted');
    expectOk(await cy.cmd('lie bed'));
    expectOk(await cy.cmd('sleep'));
    cy.clearCaptures();
    await hours(8, cy);
    const heard = await doAndHear(cy, 'assess');
    log('10', heard);
    expect((await row(cy)).sleepiness).toBeUndefined();
    expect(heard + (await cy.listen(500))).toMatch(/You feel rested\./);
    await say(cy, 'wake');
    await say(cy, 'stand');
  }, 600_000);

  it.skipIf(!NIGHT)('11 · logout is a night', async () => {
    const dee = await person('dee', HALL);
    await nourish(dee.s);
    await hours(15, dee.s);
    expectOk(await dee.s.cmd('lie bed'));
    dee.s.close();
    await advanceWorldClock('8 hours');
    const back = await reopen(dee.handle);
    const told = await back.listen(3000);
    log('11', told);
    expect(told).toMatch(/You slept well\./);
    expect((await row(back)).sleepiness).toBeUndefined();
    expect(await say(back, 'look')).toMatch(/bed/);
  }, 600_000);

  it.skipIf(!NIGHT)('12 · a bad night — on the ground, in your armor, cold', async () => {
    await pinWeather('snow', YARD);
    const eve = await person('eve', YARD);
    await nourish(eve.s);
    await hand(eve.s, MAIL);
    expectOk(await eve.s.cmd('wear hauberk'));
    expectOk(await eve.s.cmd('lie'));
    eve.s.close();
    await advanceWorldClock('8 hours');
    const back = await reopen(eve.handle);
    const told = await back.listen(3000);
    log('12', told);
    expect(told).toMatch(/You slept badly/);
    expect(told).toMatch(/on the ground/);
    expect(told).toMatch(/in your armor/);
    expect(told).toMatch(/cold/);
    await unpinWeather(YARD);
  }, 600_000);

  it("13 · the night's traces — a shirt slept in, a nightshirt", async () => {
    const fay = await person('fay', HALL);
    await nourish(fay.s);
    expect(await say(fay.s, 'look shirt')).not.toMatch(/sweat/i);
    expectOk(await fay.s.cmd('lie bed'));
    expectOk(await fay.s.cmd('sleep'));
    await hours(8, fay.s);
    await say(fay.s, 'wake');
    const shirt = await say(fay.s, 'look shirt');
    log('13 shirt', shirt);
    expect(shirt).toMatch(/sweat/i);
    const bed = await say(fay.s, 'look bed');
    log('13 bed', bed);
    expect(bed).toMatch(/sweat/i);
  }, 600_000);

  it('14 · a soiled bed rests worse', async () => {
    const out = await say(wiz, 'testharness soil bed sweat 0.5');
    log('14 soil', out);
    expect(out).toMatch(/soiled|filthy/);
    const gil = await person('gil', HALL);
    await nourish(gil.s);
    await hours(16, gil.s);
    expectOk(await gil.s.cmd('lie bed'));
    expectOk(await gil.s.cmd('sleep'));
    await hours(8, gil.s);
    // The good bed refilled step 10's sleeper; a soiled one leaves a word.
    const r = await row(gil.s);
    log('14 row', JSON.stringify(r));
    expect(r.asleep).toBe(true);
    expect(r.sleepiness).toBeDefined();
  }, 900_000);

  it.skipIf(!NIGHT)('15 · the floor of a long absence', async () => {
    const hal = await person('hal', HALL);
    await nourish(hal.s);
    hal.s.close();
    for (let d = 0; d < 3; d++) await advanceWorldClock('1 day');
    const back = await reopen(hal.handle);
    const r = await row(back);
    log('15', JSON.stringify(r));
    expect(r.hunger).toBe('hungry');
    expect(r.thirst).toBe('thirsty');
    expect(await say(wiz, `testharness body ${hal.handle}`)).not.toMatch(/dying/);
  }, 600_000);

  it.skipIf(!NIGHT)('16 · a night never kills', async () => {
    const ivy = await person('ivy', HALL);
    await nourish(ivy.s);
    await say(wiz, `testharness body-wound ${ivy.handle} body.arm.left edge 4`);
    expectOk(await ivy.s.cmd('lie'));
    ivy.s.close();
    await advanceWorldClock('8 hours');
    const back = await reopen(ivy.handle);
    const a = (await say(back, 'assess')).toLowerCase();
    log('16', a);
    expect(a).not.toMatch(/unconscious|dying/);
  }, 600_000);

  it('17 · a dropped connection is held, then signs out', async () => {
    expectOk(await wiz.cmd('config connection.dropGraceMs 15000'));
    try {
      const jo = await person('jo', HALL);
      const id = await ref(jo.s);
      jo.s.drop();
      await new Promise((r) => setTimeout(r, 1500));
      expect(await say(bo.s, `look ${id}`)).not.toMatch(/nothing|don't see/i);
      const back = await reopen(jo.handle);
      expect(await ref(back)).toBe(id); // the same body, found
      back.drop();
      await new Promise((r) => setTimeout(r, 20_000));
      expect(await say(bo.s, `look ${id}`)).toMatch(/nothing|don't see|no such|cannot/i);
      if (NIGHT) {
        await advanceWorldClock('6 hours');
        const after = await reopen(jo.handle);
        expect(await after.listen(3000)).toMatch(/You slept/);
      }
    } finally {
      await wiz.cmd('config connection.dropGraceMs 7200000');
    }
  }, 300_000);

  it("18 · a body that doesn't sleep", async () => {
    const kit = await person('kit', HALL);
    const sp = await say(wiz, `testharness species ${kit.handle} ${CONSTRUCT}`);
    log('18', sp);
    expect(sp).toMatch(/mk-iv|tutor/i);
    await hours(18, kit.s);
    expect((await row(kit.s)).sleepiness).toBeUndefined();
    expectOk(await kit.s.cmd('lie'));
    expect(await say(kit.s, 'sleep')).toMatch(/You do not sleep\./);
  }, 600_000);

  it('19 · restart — asleep stays asleep, weary stays weary', async () => {
    const lu = await person('lu', HALL);
    const mo = await person('mo', HALL);
    await nourish(mo.s);
    await hours(16, mo.s);
    const weary = (await row(mo.s)).sleepiness;
    expect(weary).toBeDefined();
    expectOk(await lu.s.cmd('lie bed'));
    expectOk(await lu.s.cmd('sleep'));
    await restartWorld();
    const lu2 = await reopen(lu.handle);
    const mo2 = await reopen(mo.handle);
    expect((await row(lu2)).asleep).toBe(true);
    expect((await row(mo2)).sleepiness).toBe(weary);
  }, 900_000);

  it('20 · light — the goods are seen, and a sleeper in the dark has a BODY row', async () => {
    const ned = await person('ned', HALL);
    await hand(ned.s, BEDROLL);
    await hand(ned.s, NIGHTSHIRT);
    expect(await say(ned.s, 'look bedroll')).toMatch(/blanket rolled tight/i);
    expect(await say(ned.s, 'look nightshirt')).toMatch(/loose shirt of soft linen/i);
    const ola = await person('ola', CELLAR);
    expectOk(await ola.s.cmd('lie'));
    expectOk(await ola.s.cmd('sleep'));
    const r = await row(ola.s);
    expect(r.asleep).toBe(true);
    expect(r.breath).toBeDefined();
  }, 300_000);
});
