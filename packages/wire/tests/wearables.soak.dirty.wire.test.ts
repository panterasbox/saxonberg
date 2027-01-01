/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak wearables`, run by the soak
 * lane after merge, never in a blocking run). The span twin of
 * `wearables.dirty.wire.test.ts`: the requirements' five soak steps, all in the
 * testbed. Each outcome is held by arithmetic in a unit test too; what is seen
 * here is that a world left to run for months agrees with it.
 *
 * - **S2 · a season of weather on the cobbled yard** — 90 days, a look a day:
 *   the loose cobble is always there, the wet and the ice come and go with what
 *   the floor is.
 * - **One month, walked by three people at once**, a day at a time:
 *   - **S1** barefoot on earth, a kilometer a day: soles grow as hard as leather;
 *   - **S4** a pair of boots nine tenths gone, over gravel to the end of the sole, and a new one fitted at the cobbler's;
 *   - **S5** a barefooted centaur leads the shod mare up and down the gravel:
 *     her shoes work loose and none is thrown, and hooves with nothing under them
 *     wear down by the distance, less what grows back in the hours a body lives;
 *   - **S3** beside them, somebody indoors winds a wristwatch and a pocket watch
 *     every morning and sets neither.
 * - **S1's other half** — a month in shoes, and the soles are soft again.
 *
 * ⭐ **What is walked and what is staged.** Every meter is gone over by a real
 * `walk`, through the crossing's own `Footing.tread`; nothing writes a callus,
 * a sole or a hoof. What is staged is how LONG the ground is: the lane and the
 * market beyond it are stretched from their 4 m cell to 45 m, the gravel drive
 * and its turning circle to 34 m (`Location.setExtent`, which the crossing
 * reads its meters from), so a day is 24, 7 and 20 crossings and not 270, 60
 * and 170: 1,080 m barefoot, 238 m in the boots, 680 m of leading. The body's own count of
 * the day (`walkedTodayM`) is held to the barefoot kilometer. Not claimed, so:
 * what a kilometer of 4 m crossings costs in EFFORT, which is by the crossing.
 * Also staged: the boots start with 0.15 of a sole left, whoever fits the new
 * one is a novice at tailoring, and the walkers, the mare and the cobbler are
 * given food and water.
 *
 * ⚠ Whoever walks is opened for the day's walk and closed before the night's
 * jump; only the one who wears the watches lives through it. The air and the
 * sky are pinned mild and clear after S2, so nobody freezes and no ice throws
 * anybody.
 *
 * ⚠ `.dirty.`: it passes some five months, pins the weather, wears the mare's
 * shoes and has a new sole on a pair of boots.
 */

import { describe as suite, it, expect, afterAll, vi } from 'vitest';
import {
  Session,
  advanceToHour,
  advanceWorldClock,
  declareFile,
  dress,
  expectOk,
  hand,
  measure,
  nourish,
  nourishCast,
  worldClockNow,
  plain,
  uniqueHandle,
} from '../src/harness';

/**
 * ⚠ The world is still working off a night when the first of the day signs in (#406, #421: a jump of six hours took
 * over a minute to settle on a busy box), so an answer is waited for as long as three minutes and not thirty seconds.
 * How long an answer takes is not this file's claim. Hoisted: the harness reads it as it loads.
 */
vi.hoisted(() => {
  process.env.WIRE_FRAME_TIMEOUT ??= '180000';
});

export const DIRTY_REASON =
  "passes five months, pins the testbed's weather, wears out a pair of boots and the mare's shoes, and stages a species and a hand at tailoring";

declareFile({
  file: 'wearables.soak.dirty.wire.test.ts',
  packs: ['test-fixtures', 'trade-tailoring', 'trade-tanning', 'trade-shopkeeping', 'trade-smithing', 'trade-cordage', 'transport'],
  dirtyReason: DIRTY_REASON,
});

const TESTBED = '/world/testbed';
const LANE = `${TESTBED}/place/lane`;
const MARKET = `${TESTBED}/place/market`;
const SETTS = `${TESTBED}/place/setts`;
const DRIVE = `${TESTBED}/place/gravel-drive`;
const TURN = `${TESTBED}/place/gravel-turn`;
const SHED = `${TESTBED}/place/shoeing-shed`;
const COBBLER = `${TESTBED}/cobbler/place/shop`;
const MARE = `${TESTBED}/agent/draft-animal/mare`;
const SHOEMAKER = `${TESTBED}/cobbler/agent/cobbler`;
const BOOTS = '/goods/arms/thing/armor/leather-boots';
const SOLE = '/trade/tanning/thing/sole';
const SHOES = '/goods/clothing/thing/canvas-shoes';
const WRISTWATCH = `${TESTBED}/thing/timepiece/wristwatch`;
const POCKET_WATCH = `${TESTBED}/thing/timepiece/pocket-watch`;
const HALTER = '/trade/tanning/thing/garment/halter';
const ROPE = '/trade/cordage/thing/rope';
const HIPPANTHROPUS = '/nature/idea/species/animalia/chordata/mammalia/perissodactyla/equidae/hippanthropus';

/** A month and a season, game days. */
const MONTH = 30;
const SEASON = 90;

const squash = (s: string): string => plain(s).replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1').trim();
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;
const byId = (id: string): string => `StuffApi.findById('${id}')`;

const open: Session[] = [];
afterAll(() => {
  for (const s of open) s.close();
});

/** Somebody at a place, for as long as `act` takes: nobody it opens lives through a jump. */
async function at<T>(handle: string, where: string, act: (s: Session) => Promise<T>): Promise<T> {
  const s = await Session.open(handle, { startLocation: where });
  try {
    await s.drainProse();
    return await act(s);
  } finally {
    s.close();
  }
}
/** One expression, evaluated in the testbed by a wizard seated on it. */
let lastRead: Promise<unknown> = Promise.resolve();
function ev<T = unknown>(expr: string): Promise<T> {
  // ⚠ One at a time: two at once share the wizard, and each hears the other's answer.
  const mine = lastRead.then(() => read<T>(expr));
  lastRead = mine.catch(() => undefined);
  return mine;
}
async function read<T>(expr: string): Promise<T> {
  const wiz = await Session.open(wizard, { startLocation: COBBLER, wizard: true, committees: [TESTBED] });
  try {
    const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify(${expr})`);
    let said = (await r.said()).trim();
    const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
    for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) said += `\n${await wiz.listen(1_000)}`;
    const m = VALUE.exec(said);
    if (!m) throw new Error(`eval ${expr}: ${said.slice(-400)}`);
    return JSON.parse(JSON.parse(m[1]!) as string) as T;
  } finally {
    wiz.close();
  }
}
const wizard = uniqueHandle('wearsoak-wiz');

async function dressing(s: Session, text: string): Promise<string> {
  const r = await s.cmd(text);
  expectOk(r);
  const step = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
  if (step?.engagementId) await s.awaitActivity(step.engagementId);
  return squash(await s.listen(400, { sinceDrain: true }));
}
/** A pair of a human size, on the feet, in place of what is there: its id. */
async function shod(s: Session, row: string, size: string): Promise<string> {
  // A body just signed in may still be hearing its welcome: read on to the garment's own line.
  const ID = /"id":"([^"]+)"/;
  let said = plain(await s.prose(`testharness garment ${row} ${size}`)).replace(/&quot;/g, '"');
  for (let i = 0; i < 5 && !ID.test(said); i++) said += plain(await s.listen(1_000).catch(() => '')).replace(/&quot;/g, '"');
  const id = ID.exec(said)?.[1];
  if (!id) throw new Error(`testharness garment said ${said}`);
  // Taking a pair off takes the hands a while: wait it out, or `wear` meets a busy pair of them.
  if ((await s.query('me:i:shoes:worn', { fields: ['displayName'] }).catch(() => [])).length > 0) await dressing(s, 'remove me:i:shoes:worn');
  await dressing(s, `wear #${id}`);
  return id;
}
/** This walker's boots, by the id they have today: a night signed out gives everything a new one. */
async function bootsOn(s: Session): Promise<string> {
  const [on] = (await s.query('me:i:boots', { fields: 'ref' })) as Array<{ stuffId: string }>;
  if (!on) throw new Error(`${s.handle} has no boots`);
  return byId(on.stuffId);
}
/** A coil in hand, whatever the last leading left there. */
async function coil(s: Session): Promise<void> {
  if ((await s.query('me:i:coil', { fields: ['displayName'] }).catch(() => [])).length === 0) await hand(s, ROPE);
}
/** ⚠ #438: `untie rope` leaves the rope on the beast, and with no coil in hand there is no `untie` to say. */
async function unrope(s: Session): Promise<void> {
  await coil(s);
  expectOk(await s.cmd('untie mare:i:rope'));
  // The held end and the spare coil stay in the hands, and tying wants one free: tomorrow's rope is a fresh one.
  for (let i = 0; i < 4 && (await s.query('me:i:rope', { fields: ['displayName'] }).catch(() => [])).length > 0; i++) await s.cmd('drop rope');
}
/** Two places made `meters` across, for as long as they stay loaded: a crossing goes that far. */
async function stretch(there: string, back: string, meters: number): Promise<void> {
  for (const place of [there, back]) {
    expect(await ev<number | null>(`((p) => p ? (p.setExtent(${meters}), p.getLinearExtent()) : null)(${byPath(place)})`), `${place} is loaded`).toBe(meters);
  }
}
/**
 * On to the next nine in the morning, a quarter-day at a time, the cobbler fed before each and the mare once, there.
 * ⚠ A person's water lasts some eleven hours, and the first minutes with none are the last (the dehydration note at
 * `DRINK_EVERY`). The mare's lasts seventy minutes, whatever she is fed, and it is each READ of a dry body that adds to
 * its thirst: fed four times a night she died on the second (run 12), and fed in the morning alone she does not.
 */
async function tillMorning(): Promise<void> {
  const into = (await worldClockNow()) % 86_400;
  for (let left = (9 * 3_600 - into + 86_400) % 86_400; left > 0; left -= 21_600) {
    // One who died all the same is replaced by the world in a day or so; S4 needs somebody there at the end.
    await nourishCast(SHOEMAKER).catch((e: Error) => {
      if (!/no resident character/.test(e.message)) throw e;
      console.log('the cobbler is not there to feed');
    });
    await advanceWorldClock(`${Math.ceil(Math.min(left, 21_600))} seconds`);
  }
  await nourishCast(MARE);
}
/** Up and down between two places, `laps` crossings. What was said comes back. */
async function walk(s: Session, there: string, back: string, laps: number): Promise<string> {
  await s.drainProse();
  for (let i = 0; i < laps; i++) {
    const way = i % 2 === 0 ? there : back;
    const r = await s.cmd(`walk ${way}`);
    if (r.status !== 'ok') throw new Error(`${s.handle}, crossing ${i + 1} of ${laps}, walk ${way}: ${squash(await r.said())} ${JSON.stringify(r.notes)}`);
  }
  return squash(await s.listen(500, { sinceDrain: true }));
}
/** The ground, and how many crossings of it are a day: 1,080 m of earth, 238 m and 680 m of gravel. */
const LANE_M = 45;
const DRIVE_M = 34;
const BARE_DAY = 24;
const BOOT_DAY = 7;
const LEAD_DAY = 20;
/**
 * How far the centaur walks between drinks, in crossings. A body of half a tonne empties the same water bar a person
 * has some eight times as fast, in under an hour and a half.
 * ⚠ And a thirst kills in minutes, not in its 61 hours: `Vitals.progressAffliction` counts the dehydration record's
 * `elapsed` in milliseconds and `Metabolic.reconcileCascade` reads it as seconds. Nobody here is meant to be thirsty.
 */
const DRINK_EVERY = 10;
const reserve = (body: string, key: string): Promise<number> => ev<number>(`((b) => b.hasReserve('${key}') ? b.getReserve('${key}').current.rawValue() : null)(${body})`);
const itself = async (s: Session): Promise<string> => String(((await s.query('me', { fields: 'ref' })) as Array<{ stuffId: string }>)[0]!.stuffId);

// S2 · span: 90 game days, a day a jump, one look each.
suite('⭐⭐ S2 — a season of weather on the cobbled yard', () => {
  it('the cobble is always there; the wet and the ice are there when the floor is wet and when it is frozen, and not otherwise', async () => {
    const looker = uniqueHandle('wearsoak-looker');
    const seen = { dry: 0, wet: 0, ice: 0 };
    for (let day = 0; day < SEASON; day++) {
      await advanceToHour(12);
      const floor = await at(looker, SETTS, async (s) => {
        expectOk(await s.cmd('testharness light lit'));
        return squash(await s.prose('look floor'));
      });
      // ⚠ No `||`: the command line reads a pipe in it, `eval` or not.
      const is = await ev<{ wet: boolean; frozen: boolean }>(
        `((f) => ({ wet: f.hasStandingWater() ? true : f.getWetness() >= 0.15, frozen: f.isFrozenOver() ? true : f.getSnowDepthM() > 0 }))(${byPath(SETTS)}.getFloor())`,
      );
      const says = { wet: /Water stands in a film over the stone/.test(floor), ice: /A sheet of ice lies over the ground/.test(floor) };
      expect(floor, `day ${day}`).toMatch(/One cobble sits loose and proud of the rest/);
      expect(says.ice, `day ${day}: ${floor}`).toBe(is.frozen);
      expect(says.wet, `day ${day}: ${floor}`).toBe(is.wet);
      if (says.ice) seen.ice++;
      else if (says.wet) seen.wet++;
      else seen.dry++;
      await advanceWorldClock('20 hours');
    }
    console.log(`S2: of ${SEASON} days ${JSON.stringify(seen)}`);
    expect(seen.dry, 'some days there is nothing but the cobble').toBeGreaterThan(0);
    expect(seen.wet + seen.ice, 'and some days there is more').toBeGreaterThan(0);
  }, 10_800_000);
});

suite('⭐⭐ S1, S3, S4, S5 — a month on the feet and on the wrist', () => {
  const bare = uniqueHandle('wearsoak-bare');
  const booted = uniqueHandle('wearsoak-boots');
  const centaur = uniqueHandle('wearsoak-centaur');
  const wrist = uniqueHandle('wearsoak-wrist');
  let keeper: Session;
  const watches: Record<string, { id: string; reckoned: number }> = {};
  const month: { hardOn: number | null; brokenOn: number | null; horn: number[]; thrown: string } = { hardOn: null, brokenOn: null, horn: [], thrown: '' };

  it('everybody is ready, and the sky is held mild', async () => {
    await advanceToHour(10);
    for (const where of [LANE, SETTS, DRIVE]) {
      await at(uniqueHandle('wearsoak-sky'), where, async (s) => {
        expectOk(await s.cmd('testharness light lit'));
        expectOk(await s.cmd('testharness air-pin 288'));
        expectOk(await s.cmd('testharness weather-pin clear'));
      });
    }
    await advanceWorldClock('6 hours');
    await at(bare, LANE, async (s) => {
      await measure(s, 'me', 1.75, 0.266);
      await dressing(s, 'remove me:i:shoes:worn');
    });
    // Staged: a little more than a tenth of the sole left, so the month's six kilometers of gravel
    // are the end of it. The whole sixty are `Footing.tread.test.ts`'s.
    await at(booted, DRIVE, async (s) => {
      await measure(s, 'me', 1.75, 0.266);
      const boots = await shod(s, BOOTS, '3');
      // ⚠ Short of the broken line (0.1): at it one sole of the two goes, and the line reads whole again for the other.
      const left = await ev<number>(`((b) => { b.ensureParts(); b.wearLine('sole', 0.85); return b.getLine('sole').condition; })(${byId(boots)})`);
      expect(left).toBeCloseTo(0.15, 2);
    });
    await at(centaur, DRIVE, async (s) => {
      expectOk(await s.cmd(`testharness species ${s.handle} ${HIPPANTHROPUS}`));
      await hand(s, ROPE);
      await hand(s, HALTER);
    });
    // Out of her shed and on to the gravel, where she spends the month.
    await at(centaur, SHED, async (s) => {
      if ((await s.cmd('tie rope to mare')).status !== 'ok') {
        expectOk(await s.cmd('put halter on mare'));
        expectOk(await s.cmd('tie rope to mare'));
      }
      expect(squash(await s.prose('look mare'))).toMatch(/She is shod all round\./);
      for (const way of ['west', 'west', 'west']) expectOk(await s.cmd(`walk ${way}`));
      await unrope(s);
    });
    keeper = await Session.open(wrist, { startLocation: COBBLER });
    open.push(keeper);
    await dress(keeper);
    await hand(keeper, WRISTWATCH);
    await hand(keeper, POCKET_WATCH);
    await dressing(keeper, 'wear wristwatch');
    for (const word of ['wristwatch', 'pocketwatch']) {
      const [it] = (await keeper.query(`me:i:${word}`, { fields: 'ref' })) as Array<{ stuffId: string }>;
      expectOk(await keeper.cmd(`wind ${word}`));
      await ev(`(${byId(it!.stuffId)}.setTime(720), 1)`);
      watches[word] = { id: it!.stuffId, reckoned: 0 };
    }
  }, 1_800_000);

  // span: 30 game days, 51 crossings a day between the three of them.
  it('thirty days of it', async () => {
    for (let day = 1; day <= MONTH; day++) {
      const began = Date.now();
      await tillMorning();
      await keeper.cmd('wake');
      await keeper.cmd('stand');
      for (const [word, w] of Object.entries(watches)) {
        expectOk(await keeper.cmd(`wind ${word}`));
        w.reckoned += ((await ev<number>(`((w) => (w.dialS(), w.rateNow()))(${byId(w.id)})`)) - 1) * 86_400;
      }
      await at(uniqueHandle('wearsoak-road'), DRIVE, async (s) => {
        await walk(s, 'west', 'east', 2);
        await stretch(DRIVE, TURN, DRIVE_M);
      });
      const slept = (Date.now() - began) / 1000;
      const [, , said] = await Promise.all([
        at(bare, LANE, async (s) => {
          // Breakfast: a night signed out leaves a body at 15 % of its food and water (`sleep.nightFloorPct`).
          await nourish(s);
          // The first there and back loads the market, at the 4 m it is authored; the day's own are stretched.
          await walk(s, 'east', 'west', 2);
          await stretch(LANE, MARKET, LANE_M);
          const heard = await walk(s, 'east', 'west', BARE_DAY);
          const gone = await ev<number>(`${byId(await itself(s))}.walkedTodayM()`);
          expect(gone, `day ${day}, meters on bare feet`).toBeGreaterThanOrEqual(LANE_M * BARE_DAY);
          expect(gone, `day ${day}, meters on bare feet`).toBeLessThanOrEqual(LANE_M * (BARE_DAY + 2));
          return heard;
        }),
        at(booted, DRIVE, async (s) => {
          await nourish(s);
          return walk(s, 'west', 'east', BOOT_DAY);
        }),
        at(centaur, DRIVE, async (s) => {
          await s.cmd('stand');
          await coil(s);
          expectOk(await s.cmd('tie coil to mare'));
          let heard = '';
          for (let gone = 0; gone < LEAD_DAY; gone += DRINK_EVERY) {
            await nourish(s);
            heard += ` ${await walk(s, 'west', 'east', Math.min(DRINK_EVERY, LEAD_DAY - gone))}`;
          }
          await unrope(s);
          return heard;
        }),
      ]);
      if (/throws? a shoe/.test(said)) month.thrown += ` day ${day}: ${said}`;
      const hard = await at(bare, LANE, async (s) => /hard as leather/.test(squash(await s.prose('look me'))));
      if (hard) month.hardOn ??= day;
      // The first of the pair to wear through is the end of the sole.
      const sole = await at(booted, DRIVE, async (s) => ev<number>(`((l) => l.failed > 0 ? 0 : l.condition)(${await bootsOn(s)}.getLine('sole'))`));
      const horn = await at(centaur, DRIVE, async (s) => reserve(byId(await itself(s)), 'horn'));
      if (sole <= 0) month.brokenOn ??= day;
      month.horn.push(horn);
      console.log(`day ${day}: hard since ${month.hardOn}, sole ${sole.toFixed(3)}, horn ${horn.toFixed(1)} (${((Date.now() - began) / 1000).toFixed(0)} s, ${slept.toFixed(0)} of it the night)`);
    }
  }, 25_200_000);

  it('S1: thirty kilometers of earth leave a sole as hard as leather, and half as many do not', () => {
    console.log(`S1: hard on day ${month.hardOn}`);
    expect(month.hardOn).not.toBeNull();
    expect(month.hardOn!).toBeGreaterThan(MONTH / 2);
  });

  it('S3: each watch is out by what its movement gained, day upon day, and the plainer one by far more', async () => {
    const gained: Record<string, number> = {};
    for (const [word, w] of Object.entries(watches)) {
      // ⚠ The dial read first: a watch counts what it has gained when somebody looks, and not before.
      gained[word] = await ev<number>(`((w) => (w.dialS(), w.gainedSeconds))(${byId(w.id)})`);
      console.log(`S3: ${word} gained ${gained[word]!.toFixed(0)} s; by its rate each morning, ${w.reckoned.toFixed(0)} s`);
      // A morning's rate is the day's to within the room's swing.
      expect(Math.abs(gained[word]! - w.reckoned)).toBeLessThan(Math.max(300, Math.abs(w.reckoned) * 0.35));
    }
    expect(Math.abs(gained.pocketwatch!)).toBeGreaterThan(Math.abs(gained.wristwatch!) * 3);
    keeper.close();
  }, 120_000);

  // ⚠ The requirement's words are *worn through; resoled at the cobbler*. What ships: `order resole` mends a sole that
  // is worn, and one gone right through is a new one FITTED (the cobbler's own slate says so), by a hand that knows
  // stitching. So that is what is held: she says what it wants, and a sole fitted at her bench makes the pair whole.
  it('S4: the sole goes through, the cobbler says it wants a new one, and one fitted at her bench makes the pair whole', async () => {
    console.log(`S4: through on day ${month.brokenOn}`);
    expect(month.brokenOn).not.toBeNull();
    await advanceToHour(11);
    await at(booted, COBBLER, async (s) => {
      const [pair] = (await s.query('me:i:boots', { fields: 'ref' })) as Array<{ stuffId: string }>;
      const boots = `#${pair!.stuffId}`;
      expect(squash(await s.prose(`look ${boots}`))).toMatch(/worn through/);
      const said = squash(await (await s.cmd(`order resole for ${boots}`)).said());
      console.log(`S4: ${said}`);
      expect(said).toMatch(/looks it over\..*wants a new one fitted/);
      expectOk(await s.cmd('testharness competence me tailoring novice'));
      await hand(s, SOLE);
      const fitted = await dressing(s, `fit sole to ${boots} with last`);
      console.log(`S4: ${fitted}`);
      expect(fitted).toMatch(/You fit a new sole/);
      expect(squash(await s.prose(`look ${boots}`))).not.toMatch(/worn through/);
      expect(await ev<number>(`((b) => b.getLine('sole').failed)(${await bootsOn(s)})`)).toBe(0);
    });
  }, 600_000);

  it('S5: her shoes work loose and none is thrown; bare hooves wear by what they walk, less what grows back', async () => {
    const mare = await at(centaur, DRIVE, async (s) => squash(await s.prose('look mare')));
    console.log(`S5: ${mare} — horn by day ${month.horn.map((h) => h.toFixed(0)).join(' ')}`);
    expect(month.thrown, 'twenty kilometers is short of the least any shoe holds').toBe('');
    expect(mare).toMatch(/She is shod\..* shoe is loose\./);
    // 100 % in forty kilometers of gravel, and half of what is gone back in ten days (`footing.hornM`,
    // `footing.hornHalfLifeDays`) of the time a body lives: signed out, eight hours a night (`sleep.nightSec`).
    const aDay = (100 * LEAD_DAY * DRIVE_M) / 40_000;
    const kept = 0.5 ** (8 / 24 / 10);
    let gone = 0;
    for (const [i, horn] of month.horn.entries()) {
      gone = gone * kept + aDay;
      expect(Math.abs(horn - (100 - gone)), `day ${i + 1}: ${horn.toFixed(1)}, reckoned ${(100 - gone).toFixed(1)}`).toBeLessThan(1.5);
    }
    expect(month.horn.at(-1)!, 'worn, and a long way from worn short').toBeLessThan(90);
    expect(month.horn.at(-1)!, 'worn, and a long way from worn short').toBeGreaterThan(20);
  }, 120_000);

  // span: 30 game days, nobody walking.
  it('S1: a month in shoes, and they are soft again', async () => {
    await at(bare, LANE, (s) => shod(s, SHOES, '3'));
    const before = await at(bare, LANE, async (s) => reserve(byId(await itself(s)), 'callus'));
    // Time off the feet is lived by whoever is in the world.
    const s = await Session.open(bare, { startLocation: COBBLER });
    open.push(s);
    // A day a jump, and a line for each: thirty at once say nothing for as long as they take (#406, #421).
    for (let day = 1; day <= MONTH; day++) {
      const began = Date.now();
      await advanceWorldClock('1 day');
      console.log(`S1: day ${day} off the feet (${((Date.now() - began) / 1000).toFixed(0)} s)`);
    }
    await s.cmd('wake');
    const after = await reserve(byId(await itself(s)), 'callus');
    console.log(`S1: callus ${before.toFixed(0)} → ${after.toFixed(0)}`);
    // Half in twenty days: 0.35 of it in thirty.
    expect(after / before).toBeGreaterThan(0.25);
    expect(after / before).toBeLessThan(0.45);
    expect(squash(await s.prose('look me'))).not.toMatch(/hard as leather/);
    for (const place of [LANE, MARKET, DRIVE, TURN]) await ev(`((p) => p ? (p.setExtent(null), 1) : 0)(${byPath(place)})`);
    for (const where of [LANE, SETTS, DRIVE]) {
      await at(uniqueHandle('wearsoak-sky'), where, async (x) => {
        await x.cmd('testharness light clear');
        await x.cmd('testharness air-unpin');
        await x.cmd('testharness weather-unpin');
      });
    }
  }, 10_800_000);
});
