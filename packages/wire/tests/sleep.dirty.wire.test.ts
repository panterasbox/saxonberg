/**
 * ⭐⭐ The sleep drive — the exit criterion for the sleep build
 * (the sleep build's blocking drive, 20 steps; the design is docs/subsystems/sleep.md).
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
  packs: ['platform', 'test-fixtures', 'arms', 'clothing', 'tools', 'nature'],
  dirtyReason: DIRTY_REASON,
});

/** The night itself (W7): steps 11, 12, 15, 16 and the second half of 17.
 * On since cast-in-winter merged; `SLEEP_NIGHT=0` skips them. */
const NIGHT = process.env.SLEEP_NIGHT !== '0';

const HEADSET = '/goods/tools/thing/gear/headset';
const MAIL = '/goods/arms/thing/armor/mail-hauberk';
const BEDROLL = '/goods/tools/thing/gear/bedroll';
const NIGHTSHIRT = '/goods/clothing/thing/nightshirt';
const CONSTRUCT = '/nature/idea/species/constructa/constructa/sapiens';

let wiz: Session;
const opened: Session[] = [];
const log = (label: string, text: string): void => console.info(`[sleep drive] ${label}: ${text.slice(0, 900)}`);

/** A person in `where`. A wire character's name IS its handle: what the
 * harness tools resolve, and what another says aloud to wake it. */
async function person(tag: string, where: string): Promise<{ s: Session; name: string; handle: string }> {
  const handle = uniqueHandle(tag);
  const s = await Session.open(handle, { startLocation: where });
  opened.push(s);
  await s.drainProse();
  return { s, name: handle, handle };
}

/** What a return was told: the arrival's prose and the frames after it
 * (the night's line is said as the session starts). */
async function told(s: Session): Promise<string> {
  await new Promise((r) => setTimeout(r, 1500));
  return `${s.arrival()}\n${frames(s)}`;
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

/** What reached `s` as frames since its last clear — a cue booked by
 * someone else's act arrives as a frame, not as a command's prose. */
function frames(s: Session): string {
  return s.allFrames().map((f) => plain(String(f.body ?? ''))).join('\n');
}

/** Wait until `s` has received a frame matching `re` (or time out). */
async function awaitFrame(s: Session, re: RegExp, ms = 3000): Promise<string> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (re.test(frames(s))) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return frames(s);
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

/** Advance the world `hours` in three-hour jumps, bringing each body
 * current after each (`nourish` reads it, and feeds it). ⚠ Until W7 the
 * player's far-past guard drops any gap over four hours, and a sleeper's own
 * verbs refuse before they read anything, so a night nobody reads would be
 * dropped whole. */
async function hours(n: number, ...readers: Session[]): Promise<void> {
  let left = n;
  while (left > 0) {
    const step = Math.min(3, left);
    await advanceWorldClock(`${step} hours`);
    for (const r of readers) {
      await nourish(r);
      const b = plain(await (await wiz.cmd(`testharness body ${r.handle}`)).said()).replace(/&quot;/g, '"');
      log(`+${step}h ${r.handle.slice(5, 12)}`, (b.match(/"rest".*/) ?? [''])[0]);
    }
    left -= step;
  }
}

/** Moderation's first-hour bucket (burst 3, 4 a minute) would gate a
 * drive's fresh characters talking; this drive is about sleep, so it is
 * widened for the run and put back after. The law sets these dials, so
 * `config` refuses them (`set-by-law`); the test world stages them with
 * `testharness setting`. */
const AUTOMOD: Array<[string, string, string]> = [
  ['moderation.automod.newAccount.burst', '100', '3'],
  ['moderation.automod.newAccount.perMinute', '100', '4'],
];

beforeAll(async () => {
  wiz = await Session.open('founder', { startLocation: HALL, wizard: true });
  opened.push(wiz);
  await wiz.drainProse();
  for (const [key, wide] of AUTOMOD) expectOk(await wiz.cmd(`testharness setting ${key} ${wide}`));
}, 300_000);

afterAll(async () => {
  for (const [key, , seed] of AUTOMOD) await wiz.cmd(`testharness setting ${key} ${seed}`).catch(() => undefined);
  await unpinWeather(YARD).catch(() => undefined);
  for (const s of opened) s.close();
});

suite('sleep — the body is taken, the mind is not, the body asks for it', () => {
  let ada: { s: Session; name: string; handle: string };
  let sleepyCy: Session | null = null;
  let bo: { s: Session; name: string; handle: string };

  beforeAll(async () => {
    // The hall's bed and floor keep last run's dirt in the worktree's
    // database, and a bed rests by both.
    log('clean bed', await say(wiz, 'testharness soil bed all 0'));
    log('clean floor', await say(wiz, 'testharness soil floor all 0'));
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
    // People `dm` whom they have met, by the name embody wrote: two
    // embodied, introduced characters (a wire handle is nobody's name).
    const nh = uniqueHandle('sleep-nia');
    const oh = uniqueHandle('sleep-oto');
    // A name is letters (embody keeps no digits): a random tail keeps reruns apart.
    const tail = (): string => Array.from({ length: 5 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
    const niaName = `Nia${tail()}`;
    const otoName = `Oto${tail()}`;
    (await Session.embody(nh, { name: niaName })).close();
    (await Session.embody(oh, { name: otoName })).close();
    const nia = await Session.open(nh, { startLocation: HALL });
    const oto = await Session.open(oh, { startLocation: HALL });
    opened.push(nia, oto);
    await say(nia, 'introduce');
    await say(oto, 'introduce');
    // Asleep, the room is unseen (`~here` names nobody), so a sleeper
    // answers with `reply`, or reaches the people in its contacts (B14).
    // ⚠ By id: in the testbed hall `dm <name>` binds nobody even awake (a
    // binder finding, not sleep's — recorded in the plan); `#id` binds.
    const niaId = await ref(nia);
    const first = await say(oto, `dm ${niaId} are you there`);
    log('3 first dm', first);
    expect(await awaitFrame(nia, /are you there/)).toMatch(/are you there/);
    // A headset set down in the hall (a named character is not a handle the
    // hand seam resolves), picked up and worn.
    expectOk(await wiz.cmd(`clone ${HEADSET} --here`));
    expectOk(await nia.cmd('get headset'));
    expectOk(await nia.cmd('wear headset'));
    expectOk(await nia.cmd('lie'));
    expectOk(await nia.cmd('sleep'));
    expect((await row(nia)).asleep).toBe(true);
    oto.clearCaptures();
    const sent = await say(nia, 'reply talking in my sleep');
    log('3 headset send', sent);
    expect(sent).not.toMatch(/asleep/);
    expect(await awaitFrame(oto, /talking in my sleep/)).toMatch(/talking in my sleep/);
    nia.clearCaptures();
    await say(oto, `dm ${niaId} can you hear me`);
    expect(await awaitFrame(nia, /can you hear me/)).toMatch(/can you hear me/);

    // Oto, with only the phone everyone starts with, asleep: held, told why.
    expectOk(await oto.cmd('lie'));
    expectOk(await oto.cmd('sleep'));
    expect((await row(oto)).asleep).toBe(true);
    const held = await say(oto, 'reply from a phone in my sleep');
    log('3 phone send', held);
    // The carrier names itself (the Exchange build's carriers): a screen needs eyes.
    expect(held).toMatch(/needs your eyes, and you are asleep/i);
    expect(held).toMatch(/Held/);
    oto.clearCaptures();
    await say(oto, 'wake');
    expect(await awaitFrame(oto, /Sending what you held/)).toMatch(/Sending what you held/);
  }, 300_000);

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
    expect(frames(ada.s)).not.toMatch(/kettle/);
  });

  it('6 · your name does', async () => {
    expect((await row(ada.s)).asleep).toBe(true);
    ada.s.clearCaptures();
    await say(bo.s, `say ${ada.name}, it is morning`);
    const heard = await awaitFrame(ada.s, /you wake/);
    log('6', heard);
    expect(heard).toMatch(/Someone says your name, and you wake\./);
    expect((await row(ada.s)).asleep).toBeFalsy();
  });

  it('7 · shaken; and yourself', async () => {
    expectOk(await ada.s.cmd('sleep'));
    expect((await row(ada.s)).asleep).toBe(true);
    ada.s.clearCaptures();
    expectOk(await bo.s.cmd(`wake ${await ref(ada.s)}`));
    expect(await awaitFrame(ada.s, /shakes you awake/)).toMatch(/shakes you awake/);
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
    expect(await awaitFrame(ada.s, /You wake, hurt/)).toMatch(/You wake, hurt\./);
    expect((await row(ada.s)).asleep).toBeFalsy();
    await say(ada.s, 'stand'); // the hall's bed is the next sleeper's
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
    sleepyCy = cy.s;
  }, 600_000);

  it('10 · a night in a good bed', async () => {
    const cy = sleepyCy!;
    expect((await row(cy)).sleepiness).toBe('exhausted');
    expect(await say(wiz, 'testharness soil bed all 0')).toMatch(/clean/);
    expect(await say(wiz, 'testharness soil floor all 0')).toMatch(/clean/);
    // ⭐ And a warm one: the hall's own air runs 3–12 °C, which took a fifth off
    // the bed and left whether 8 hours made up a sleepless day to the weather
    // (48 % and 62 % of the 70 a rested body has). At step 11's 20 °C this
    // sleeper, in day clothes, still rests `cold` and makes 70 by a hair.
    expectOk(await wiz.cmd(`testharness air-pin 298 --at ${HALL}`));
    // ⚠ The hall takes the new air at its next reading, and a sleeper in it at
    // the one after: a jump of three hours can fall before either, and two of
    // them did. The night starts once the warm air has reached Cy.
    await expect
      .poll(
        async () => {
          await advanceWorldClock('5 minutes');
          const b = plain(await (await wiz.cmd(`testharness body ${cy.handle}`)).said()).replace(/&quot;/g, '"');
          return Number(b.match(/"airK":([\d.]+)/)?.[1] ?? 0);
        },
        { timeout: 120_000, interval: 2_000 },
      )
      .toBeGreaterThan(295);
    expectOk(await cy.cmd('lie bed'));
    expectOk(await cy.cmd('sleep'));
    try {
      cy.clearCaptures();
      await hours(8, cy);
      // ⚠ Read the night's cues BEFORE the next command: `cmd` clears them.
      const heard = frames(cy);
      await say(cy, 'wake');
      log('10', heard);
      expect((await row(cy)).sleepiness).toBeUndefined();
      expect(heard).toMatch(/You feel rested\./);
    } finally {
      await say(cy, 'wake');
      await say(cy, 'stand');
      await say(wiz, `testharness air-unpin --at ${HALL}`);
    }
  }, 600_000);

  it.skipIf(!NIGHT)('11 · logout is a night', async () => {
    await say(wiz, 'testharness soil bed all 0');
    await say(wiz, 'testharness soil floor all 0');
    // ⭐ A good night is a warm one: the testbed's own air runs 5–12 °C,
    // cold enough to spoil a night even in the bed (step 10 reads `cold`),
    // so the room is held at a mild 20 °C for this night (found by the
    // finalize drive). Step 12 is the cold night.
    expectOk(await wiz.cmd(`testharness air-pin 293 --at ${HALL}`));
    try {
      const dee = await person('dee', HALL);
      await nourish(dee.s);
      await hours(15, dee.s);
      expectOk(await dee.s.cmd('lie bed'));
      await dee.s.signOut();
      await advanceWorldClock('8 hours');
      const back = await reopen(dee.handle);
      const said = await told(back);
      log('11', said);
      expect(said).toMatch(/You slept well\./);
      expect((await row(back)).sleepiness).toBeUndefined();
      expect(await say(back, 'look')).toMatch(/bed/);
      // Up and out of the bed: the next steps lie in it.
      await say(back, 'stand');
    } finally {
      await wiz.cmd(`testharness air-unpin --at ${HALL}`).catch(() => undefined);
    }
  }, 600_000);

  it.skipIf(!NIGHT)('12 · a bad night — on the ground, in your armor, cold', async () => {
    await pinWeather('snow', YARD);
    const eve = await person('eve', YARD);
    await nourish(eve.s);
    await hand(eve.s, MAIL);
    expectOk(await eve.s.cmd('wear hauberk'));
    // ⚠ Dressing takes time (an engagement): the command answers at once and
    // the mail goes on after. Lying down first interrupts it, and the night
    // is slept holding the hauberk (found by the finalize drive).
    expect(await awaitFrame(eve.s, /You put on .*hauberk/, 60_000)).toMatch(/You put on .*hauberk/);
    expectOk(await eve.s.cmd('lie'));
    await eve.s.signOut();
    await advanceWorldClock('8 hours');
    const back = await reopen(eve.handle);
    const said = await told(back);
    log('12', said);
    expect(await say(back, 'inventory')).toMatch(/Worn:.*hauberk/s);
    expect(said).toMatch(/You slept badly/);
    expect(said).toMatch(/on the ground/);
    expect(said).toMatch(/in your armor/);
    expect(said).toMatch(/cold/);
    await unpinWeather(YARD);
  }, 600_000);

  it("13 · the night's traces — a shirt slept in, a nightshirt", async () => {
    const fay = await person('fay', HALL);
    await nourish(fay.s);
    expect(await say(fay.s, 'look shirt')).not.toMatch(/sweat/i);
    expectOk(await fay.s.cmd('lie bed'));
    try {
      expectOk(await fay.s.cmd('sleep'));
      await hours(8, fay.s);
      await say(fay.s, 'wake');
      const shirt = await say(fay.s, 'analyze cleanliness shirt');
      log('13 shirt', shirt);
      expect(shirt).toMatch(/sweat/i);
      const bed = await say(fay.s, 'analyze cleanliness bed');
      log('13 bed', bed);
      expect(bed).toMatch(/sweat/i);
    } finally {
      await say(fay.s, 'wake');
      await say(fay.s, 'stand');
    }
  }, 600_000);

  it('14 · a soiled bed rests worse', async () => {
    const out = await say(wiz, 'testharness soil bed sweat 1');
    log('14 soil', out);
    expect(out).toMatch(/filthy/);
    const gil = await person('gil', HALL);
    await nourish(gil.s);
    await hours(24, gil.s);
    expect((await row(gil.s)).sleepiness).toBe('exhausted');
    expectOk(await gil.s.cmd('lie bed'));
    expectOk(await gil.s.cmd('sleep'));
    expect((await row(gil.s)).asleep).toBe(true);
    await hours(8, gil.s);
    await say(gil.s, 'wake');
    await say(gil.s, 'stand');
    // The clean bed refilled step 10's exhausted sleeper to no word; a
    // filthy one (×0.6) leaves one.
    const r = await row(gil.s);
    log('14 row', JSON.stringify(r));
    expect(r.sleepiness).toBeDefined();
  }, 900_000);

  it.skipIf(!NIGHT)('15 · the floor of a long absence', async () => {
    const hal = await person('hal', HALL);
    await nourish(hal.s);
    await hal.s.signOut();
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
    await ivy.s.signOut();
    await advanceWorldClock('8 hours');
    const back = await reopen(ivy.handle);
    const a = (await say(back, 'assess')).toLowerCase();
    log('16', a);
    expect(a).not.toMatch(/unconscious|dying/);
  }, 600_000);

  it('17 · a dropped connection is held, then signs out', async () => {
    // ⭐ Two graces, each on its own side of the box's speed (#379): the return
    // has minutes, so a loaded box cannot run it out, and the leaving has five
    // seconds, waited for and never timed. One grace of 15 s had to be both.
    expectOk(await wiz.cmd('config connection.dropGraceMs 180000'));
    try {
      const jo = await person('jo', HALL);
      const id = await ref(jo.s);
      jo.s.drop();
      await new Promise((r) => setTimeout(r, 1500));
      expect(await say(bo.s, `look ${id}`)).toMatch(/Now: .*away/);
      const back = await reopen(jo.handle);
      expect(await ref(back)).toBe(id); // the same body, found
      expectOk(await wiz.cmd('config connection.dropGraceMs 5000'));
      back.drop();
      let seen = '';
      for (let i = 0; i < 30 && !/don't see/i.test(seen); i++) {
        await new Promise((r) => setTimeout(r, 3_000));
        seen = await say(bo.s, `look ${id}`);
      }
      expect(seen).toMatch(/don't see/i);
      if (NIGHT) {
        await advanceWorldClock('6 hours');
        const after = await reopen(jo.handle);
        expect(await told(after)).toMatch(/You slept/);
      }
    } finally {
      await wiz.cmd('config connection.dropGraceMs 7200000').catch(() => undefined);
    }
  }, 300_000);

  it("18 · a body that doesn't sleep", async () => {
    const kit = await person('kit', HALL);
    const sp = await say(wiz, `testharness species ${kit.handle} ${CONSTRUCT}`);
    log('18', sp);
    expect(sp).toMatch(/constructa|constructed|tutor/i);
    await hours(18, kit.s);
    expect((await row(kit.s)).sleepiness).toBeUndefined();
    expect(await say(kit.s, 'sleep')).toMatch(/You do not sleep\./);
  }, 600_000);

  it('19 · restart — asleep stays asleep, weary stays weary', async () => {
    const mo = await person('mo', HALL);
    await nourish(mo.s);
    await hours(16, mo.s);
    // ⚠ Lu comes in after the day has gone by: sixteen hours on her feet and she
    // needs a restroom, which wakes a sleeper (sanitation D5), restart or none.
    const lu = await person('lu', HALL);
    const weary = (await row(mo.s)).sleepiness;
    expect(weary).toBeDefined();
    expectOk(await lu.s.cmd('lie'));
    expectOk(await lu.s.cmd('sleep'));
    await restartWorld();
    const lu2 = await reopen(lu.handle);
    const mo2 = await reopen(mo.handle);
    expect((await row(lu2)).asleep).toBe(true);
    expect((await row(mo2)).sleepiness).toBe(weary);
  }, 2_400_000);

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
