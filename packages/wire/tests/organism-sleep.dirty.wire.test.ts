/**
 * ⭐⭐ The organism-sleep drive — the exit criterion for the organism-sleep
 * build (its blocking drive, 18 steps; the plan is
 * docs/plans/organism-sleep-plan.md § Test & gate strategy).
 *
 * Sleep shipped for people only (!756). This build gives the pressure to
 * every body whose species sleeps, on its species' rhythm: an animal beds
 * down by its body's own rule (in its kind's cover if there is some in its
 * place, else where it stands; a horse dozes on its feet), wakes as its
 * kind does (a light sleeper to footsteps, a deep one only as a person
 * does), and a person on stage answers tiredness through `fends` — off
 * stage, to a bed their routine names, or where they stand, visibly.
 *
 * ⭐ Staged, never waited for: `tire(body, pct)` sets a body's sleep level
 * and brings it current (D19); `advanceToHour(h)` stages the hour. No step
 * is a span. ⚠ Every *stays awake* / *sleeps on* checkpoint also asserts
 * the positive state it depends on (the level IS under the line; the body
 * IS asleep), so none passes for the wrong reason.
 *
 * It stands in the testbed: the PLAZA's cat and straw, the YARD's horse,
 * ox, cart and straw; at the SHAFT HEAD a wolf in bracken, a bullfrog and
 * three people with no seat (the keeper with a night routine to the cot at
 * the SHAFT FOOT, the porter with nothing, the watchman on a 12–18 watch);
 * the venue's day clerk; the dark CELLAR beside the lit HALL. The whale is
 * the fishing pack's, cloned in. The world's animals are the walk's
 * (`e2e/tests/organism-sleep-walk.spec.ts`).
 *
 * ⚠ Harness rules from !756: wait after `close()` before a clock jump; DM
 * by `#id`; a drive's bed and floor keep their dirt (`testharness soil`);
 * `nourish` people after each clock hop.
 *
 * ⚠ `.dirty.`: it names the testbed cat (which keeps it), tires the
 * testbed's animals and people, leaves a diagnostic on the porter's row and
 * clones a whale it vanishes again.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  plain,
  expectOk,
  standIn,
  nourish,
  nourishCast,
  tire,
  advanceToHour,
  advanceWorldClock,
  restartWorld,
  PLAZA,
  APPROACH,
  YARD,
  SHOP,
  HALL,
  CELLAR,
  SHAFT_HEAD,
  SHAFT_FOOT,
  TESTBED,
  CAT,
  CLERK,
  SLEEP,
} from '../src/harness';

export const DIRTY_REASON =
  'names and keeps the testbed cat, tires the testbed animals and people, ' +
  "leaves a rough-sleeper diagnostic on the porter's row; a re-run finds them as it left them";

declareFile({
  file: 'organism-sleep.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'generic-objects', 'species-and-names', 'trade-fishing', 'transport', 'trade-ranching'],
  dirtyReason: DIRTY_REASON,
});

const CONSTRUCT = '/stuff/idea/species/constructa/metallica/tutor-bot/mk-iv';
const WHALE = '/trade/fishing/agent/sperm-whale';
/** A mild night (the testbed's own air runs 5–12 °C): nobody here goes for the fire. */
const MILD_K = 293;

/** The founder-tier wizard who stages: `eval`, `testharness`, `clone --here` — stands at the shaft head. */
let wiz: Session;
const opened: Session[] = [];
const log = (label: string, text: string): void =>
  console.info(`[organism-sleep drive] ${label}: ${text.slice(0, 900)}`);
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** A wizard eval on the testbed, its value JSON-shaped (the cast-in-winter drive's `ev`). */
async function ev<T = unknown>(expr: string): Promise<T> {
  const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await wiz.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}
const byPath = (p: string): string => `StuffApi.findByTemplatePath('${p}')`;

/** Is the body at `path` asleep? */
const asleep = (path: string): Promise<boolean> => ev<boolean>(`${byPath(path)}.isSleeping()`);
/** Its posture word (`stand`, `lie`, …). */
const posture = (path: string): Promise<string> => ev<string>(`${byPath(path)}.getPosture()`);
/** Its stored sleep level, brought current. */
const level = (path: string): Promise<number> => ev<number>(`${byPath(path)}.sleepLevelPct()`);
/** The template path of the place it is in. */
const placeOf = (path: string): Promise<string> =>
  ev<string>(`${byPath(path)}.getContainer()?.getTemplatePath() ?? ''`);
/** Its runtime id, as `#<id>`. */
const idOf = async (path: string): Promise<string> => `#${await ev<string>(`${byPath(path)}.stuffId`)}`;

/**
 * A diagnostic read that never fails the step: what the world holds for a
 * body (alive, where, asleep, its water) and whether a place is standing.
 */
async function diag(label: string, expr: string): Promise<void> {
  const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify((() => { try { return JSON.stringify(${expr}); } catch (e) { return 'threw: ' + e.message; } })())`);
  let said = (await r.said()).trim();
  for (let i = 0; i < 4 && !/^\S+: "/m.test(said); i++) said += `\n${await wiz.listen(1_000)}`;
  log(`diag ${label}`, said);
}
/** The diagnostic shape of one body. */
const bodyDiag = (p: string): string =>
  `(b => b ? { at: b.getContainer()?.getTemplatePath() ?? null, alive: b.isAlive(), asleep: b.isSleeping(), ` +
  `water: b.reserves?.['hydration']?.currentValue ?? null, sleep: b.reserves?.['sleep']?.currentValue ?? null } : 'not live')(${byPath(p)})`;
/** Is the place at `p` standing? */
const liveDiag = (p: string): string => `!!${byPath(p)}`;

/** Wait until `probe` answers true (a beat is 20 s watched; the ceiling is a few). */
async function until(probe: () => Promise<boolean>, ms = 90_000, every = 3_000): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await probe()) return true;
    if (Date.now() > end) return false;
    await pause(every);
  }
}

/** A fresh player standing at `where`. */
async function person(tag: string, where: string): Promise<Session> {
  const s = await standIn(where, `osl-${tag}`);
  opened.push(s);
  await s.drainProse();
  return s;
}

async function say(s: Session, text: string): Promise<string> {
  return plain(await (await s.cmd(text)).said());
}

/** What reached `s` as frames since its last clear. */
function frames(s: Session): string {
  return s.allFrames().map((f) => plain(String(f.body ?? ''))).join('\n');
}

/**
 * Feed every player still open and the testbed people the drive watches —
 * a clock hop integrates their whole gap, faster than anyone eats (the
 * first run's people died of thirst over a fortnight of jumps).
 */
async function feed(): Promise<void> {
  for (const s of opened) await nourish(s).catch(() => undefined);
  for (const p of [SLEEP.keeper, SLEEP.porter, SLEEP.watchman]) await nourishCast(p).catch(() => undefined);
}

/** Stage the hour, then feed (a clock hop integrates the whole gap). */
async function toHour(h: number): Promise<void> {
  await advanceToHour(h);
  await feed();
}

/**
 * Wake a body as it wakes itself (between staged checkpoints — never the act
 * under test). ⚠ Brought current FIRST: a body unread across a clock jump is
 * placed on its rhythm at its next read (D6, silently, where it stands), and
 * a `tire` that did that read would find the body already asleep.
 */
async function rouse(path: string): Promise<void> {
  await level(path);
  if (await asleep(path)) await ev(`${byPath(path)}.wake('self')`);
}

/**
 * The realm's dials the drive widens for its run, and restores: `[key, wide, seed]`.
 * Moderation's first-hour bucket would gate a fresh character's shout (the
 * sleep drive's precedent). ⭐ And the unpaid stand (found by run 17): the
 * testbed venue pays four hands round the clock out of an account nobody
 * fills, so a fortnight of clock jumps leaves their wages on the book, and
 * after three game days unpaid the clerk walks off the job — her record is
 * `quit` and the roster never puts her back. This drive is not about wages.
 */
const DIALS: Array<[string, string, string]> = [
  ['moderation.automod.newAccount.burst', '100', '3'],
  ['moderation.automod.newAccount.perMinute', '100', '4'],
  ['employment.unpaidStandGameDays', '365', '3'],
];

beforeAll(async () => {
  wiz = await standIn(SHAFT_HEAD, 'osl-wiz', { wizard: true, committees: [TESTBED] });
  opened.push(wiz);
  await wiz.drainProse();
  const founder = await Session.open('founder', { startLocation: HALL, wizard: true });
  try {
    for (const [key, wide] of DIALS) expectOk(await founder.cmd(`config ${key} ${wide}`));
  } finally {
    founder.close();
  }
  expectOk(await wiz.cmd(`testharness air-pin ${MILD_K} --at ${SHAFT_HEAD}`));
  // An eval that brings a body unread for a day current integrates the gap.
  expectOk(await wiz.cmd('settings set eval.timeoutMs 60000'));
}, 300_000);

afterAll(async () => {
  await wiz?.cmd(`testharness air-unpin --at ${SHAFT_HEAD}`).catch(() => undefined);
  const founder = await Session.open('founder', { startLocation: HALL, wizard: true }).catch(() => null);
  if (founder) {
    for (const [key, , seed] of DIALS) await founder.cmd(`config ${key} ${seed}`).catch(() => undefined);
    founder.close();
  }
  for (const s of opened) s.close();
});

suite('organism sleep — every body that sleeps, on its kind’s rhythm', () => {
  /** The plaza's watcher: the cat is watched while it stands here. */
  let plaza: Session;
  /** The yard's watcher: the horse and the ox. */
  let yard: Session;
  /** The shaft foot's watcher: the keeper's night bed. */
  let foot: Session;

  beforeAll(async () => {
    plaza = await person('plaza', PLAZA);
    yard = await person('yard', YARD);
    foot = await person('foot', SHAFT_FOOT);
  }, 600_000);

  it('1 · a tired cat sleeps — within a beat, seen by the room', async () => {
    await toHour(12); // a crepuscular cat's rest
    await rouse(CAT);
    plaza.clearCaptures();
    const t = await tire(CAT, 50);
    log('1 tire', JSON.stringify(t));
    expect(await until(() => asleep(CAT))).toBe(true);
    // Read what the room heard BEFORE the look: a `cmd()` clears captures.
    const heard = frames(plaza);
    const seen = await say(plaza, 'look cat');
    log('1 look', seen);
    expect(seen).toMatch(/asleep|dozing/i);
    expect(heard).toMatch(/falls asleep/i);
  }, 600_000);

  it('2 · cover when it has it — the bracken; with none, where it stands', async () => {
    await toHour(12); // the wolf's rest (crepuscular)
    await rouse(SLEEP.wolf);
    await tire(SLEEP.wolf, 50);
    expect(await until(() => asleep(SLEEP.wolf))).toBe(true);
    const inCover = await say(wiz, 'look wolf');
    log('2 cover', inCover);
    expect(inCover).toMatch(/bracken/i);
    await rouse(SLEEP.wolf);
    const bracken = await idOf(SLEEP.bracken);
    expectOk(await wiz.cmd(`testharness vanish ${bracken}`));
    try {
      await tire(SLEEP.wolf, 50);
      expect(await until(() => asleep(SLEEP.wolf))).toBe(true);
      const bare = await say(wiz, 'look wolf');
      log('2 bare', bare);
      expect(bare).not.toMatch(/bracken/i);
      expect(await posture(SLEEP.wolf)).toBe('lie');
    } finally {
      await rouse(SLEEP.wolf);
      expectOk(await wiz.cmd(`clone ${SLEEP.bracken} --here`));
    }
  }, 600_000);

  it('3 · its rhythm decides — a nocturnal frog sleeps at noon, stays up at midnight until exhausted', async () => {
    await toHour(12);
    await rouse(SLEEP.frog);
    await tire(SLEEP.frog, 50);
    expect(await until(() => asleep(SLEEP.frog))).toBe(true);
    await rouse(SLEEP.frog);
    await toHour(0);
    await rouse(SLEEP.frog);
    const t = await tire(SLEEP.frog, 50);
    log('3 midnight', JSON.stringify(t));
    await pause(25_000); // a watched beat
    expect(await level(SLEEP.frog)).toBeLessThan(70); // drowsy, and…
    expect(await asleep(SLEEP.frog)).toBe(false); // …up: its active phase
    await tire(SLEEP.frog, 5);
    expect(await until(() => asleep(SLEEP.frog))).toBe(true);
    await rouse(SLEEP.frog);
  }, 600_000);

  it('4 · a light sleeper hears you — a walk wakes the cat; a sneak does not', async () => {
    await toHour(12);
    const walker = await person('walker', APPROACH);
    await rouse(CAT);
    await tire(CAT, 50);
    expect(await until(() => asleep(CAT))).toBe(true);
    expectOk(await walker.cmd('go north')); // into the plaza, at a walk
    expect(await until(() => asleep(CAT).then((a) => !a), 15_000, 1_000)).toBe(true);
    expectOk(await walker.cmd('go south'));
    await tire(CAT, 50);
    expect(await until(() => asleep(CAT))).toBe(true);
    expectOk(await walker.cmd('sneak north'));
    await pause(3_000);
    expect(await asleep(CAT)).toBe(true);
    await say(walker, 'say here, puss');
    await pause(2_000);
    expect(await asleep(CAT)).toBe(true); // the room's events do not reach it
    expectOk(await walker.cmd('go south'));
  }, 600_000);

  it('5 · a deep sleeper does not — the wolf sleeps through a walk; a shout, a shake, harm wake it', async () => {
    await toHour(12);
    const walker = await person('wolfwalk', YARD);
    const put = async (): Promise<void> => {
      await rouse(SLEEP.wolf);
      await tire(SLEEP.wolf, 50);
      expect(await until(() => asleep(SLEEP.wolf))).toBe(true);
    };
    await put();
    expectOk(await walker.cmd('go east')); // in beside it, at a walk
    await pause(3_000);
    expect(await asleep(SLEEP.wolf)).toBe(true);
    // A shout.
    await say(walker, 'shout hey');
    expect(await until(() => asleep(SLEEP.wolf).then((a) => !a), 15_000, 1_000)).toBe(true);
    // A shake.
    await put();
    expectOk(await walker.cmd('wake wolf'));
    expect(await until(() => asleep(SLEEP.wolf).then((a) => !a), 15_000, 1_000)).toBe(true);
    // Harm.
    await put();
    log('5 wound', await say(wiz, `testharness body-wound ${await idOf(SLEEP.wolf)} body.head blunt 1`));
    expect(await until(() => asleep(SLEEP.wolf).then((a) => !a), 15_000, 1_000)).toBe(true);
    expectOk(await walker.cmd('go west'));
  }, 600_000);

  let catName = '';

  it('6 · woken by name — a pet asleep wakes when its keeper says its name', async () => {
    await toHour(12);
    const keeper = await person('keeper', PLAZA);
    const kh = keeper.handle;
    // ⭐ The bond is staged (pets.md § naming: a cat is named by one it has followed).
    await ev(
      `(c => (me => (c.handling = 0.7, c.adjustRegard(me, 100), c.rememberFollowed(me), 1))(c.getContainer().getContents().find(x => x.getName && x.getName() === '${kh}')))(${byPath(CAT)})`,
    );
    // A re-run finds the cat as the last run left it (the file is dirty):
    // named already, it keeps its name and this keeper says it.
    catName = await ev<string>(`${byPath(CAT)}.getName()`);
    if (!catName) {
      catName = `Mouse${Array.from({ length: 4 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('')}`;
      expectOk(await keeper.cmd(`name cat ${catName}`));
    }
    await rouse(CAT);
    await tire(CAT, 50);
    expect(await until(() => asleep(CAT))).toBe(true);
    await say(keeper, `say ${catName}, breakfast`);
    expect(await until(() => asleep(CAT).then((a) => !a), 15_000, 1_000)).toBe(true);
  }, 600_000);

  it('7 · its own amount, in bouts — the cat naps; a person sleeps once', async () => {
    // The day starts at 14:00 (the fourth run started it at 06:00: rested
    // at six, she was drowsy by evening, slept rough before her night
    // window opened, then went to her cot at four — two blocks, honestly).
    await toHour(14);
    await rouse(CAT);
    // ⭐ The person is the keeper, who has a bed: the porter has none, and on
    // the ground a night's bout rests him by half, so he honestly sleeps
    // twice (the third run: one 8 h block, up three hours, down again).
    await rouse(SLEEP.keeper);
    await tire(SLEEP.keeper, 100); // a staged day: she starts it rested
    await tire(CAT, 100);
    const satBefore = await ev<number>(`${byPath(CAT)}.reserves['satiation']?.currentValue ?? -1`);
    const cat: boolean[] = [];
    const person: boolean[] = [];
    for (let h = 0; h < 24; h++) {
      // 22:00: weary, if her own day has not already sent her to bed.
      if (h === 8 && !(await asleep(SLEEP.keeper))) await tire(SLEEP.keeper, 35);
      await advanceWorldClock('1 hour');
      await feed();
      cat.push(await asleep(CAT));
      person.push(await asleep(SLEEP.keeper));
    }
    const bouts = (xs: boolean[]): number => xs.filter((a, i) => a && !xs[i - 1]).length;
    const asleepH = cat.filter(Boolean).length;
    log('7 cat', `${cat.map((a) => (a ? 'z' : '.')).join('')} — ${asleepH} h in ${bouts(cat)} bouts`);
    log('7 keeper', person.map((a) => (a ? 'z' : '.')).join(''));
    expect(asleepH).toBeGreaterThanOrEqual(10);
    expect(asleepH).toBeLessThanOrEqual(18);
    expect(bouts(cat)).toBeGreaterThanOrEqual(3);
    // The stray's metabolism is never read (pets.md § the guard): a day of sleep did not starve it.
    const satAfter = await ev<number>(`${byPath(CAT)}.reserves['satiation']?.currentValue ?? -1`);
    expect(satAfter).toBeGreaterThanOrEqual(satBefore - 1);
    // The person: over the staged day, one block of about eight hours
    // (requirements step 7) — whenever her own day sent her to bed.
    expect(bouts(person)).toBe(1);
    const block = person.filter(Boolean).length;
    expect(block).toBeGreaterThanOrEqual(7);
    expect(block).toBeLessThanOrEqual(9);
  }, 1_800_000);

  it('8 · the clock and the pressure — drowsy at 14:00 stays; at 22:00 goes; exhausted at noon sleeps', async () => {
    const who = SLEEP.porter;
    await toHour(14);
    await rouse(who);
    await tire(who, 60);
    await pause(45_000); // two watched beats
    expect(await level(who)).toBeLessThan(70);
    expect(await asleep(who)).toBe(false);
    await toHour(22);
    await tire(who, 60);
    expect(await until(() => asleep(who))).toBe(true);
    await rouse(who);
    await toHour(12);
    await rouse(who);
    await tire(who, 5);
    expect(await until(() => asleep(who))).toBe(true);
    await rouse(who);
  }, 1_200_000);

  it('9 · a kept animal in its bedding — on the straw; tired before, none after', async () => {
    // ⚠ Staged at the START of the cat's rest window, a little under the
    // drowsy line (found by probing run 13): its straw in the cold plaza
    // rests it about 2 % an hour, and a crepuscular cat's rest ends at
    // 16:00 — from 12:00 at 50 % it woke at dusk, by its rule, still
    // drowsy at 59. From 08:00 at 64 % its bouts carry it past the line
    // inside the window, and it wakes of itself, rested.
    await toHour(8);
    await rouse(CAT);
    await tire(CAT, 64);
    expect(await until(() => asleep(CAT))).toBe(true);
    const seen = await say(plaza, `look ${catName}`);
    log('9 look', seen);
    expect(seen).toMatch(/straw/i);
    const before = await say(plaza, `assess ${catName}`);
    log('9 before', before);
    expect(before).toMatch(/drowsy|weary/i);
    // ⭐ "After" is the moment it wakes OF ITSELF — a bout ends and the rule
    // is no longer due (D4) — so the clock is moved to each bout's end in
    // turn (the first run jumped six hours to 18:00 and read a cat that had
    // woken rested, then drained awake back under the drowsy line).
    let woke = false;
    for (let i = 0; i < 12 && !woke; i++) {
      const left = await ev<number>(`${byPath(CAT)}.sleepNextAtS - WorldClockApi.getNow().rawValue()`);
      await advanceWorldClock(`${Math.max(60, Math.ceil(left) + 30)} seconds`);
      await feed();
      await level(CAT);
      woke = !(await asleep(CAT));
    }
    expect(woke).toBe(true);
    const after = await say(plaza, `assess ${catName}`);
    log('9 after', after);
    expect(await level(CAT)).toBeGreaterThanOrEqual(70);
    expect(after).not.toMatch(/drowsy|weary|exhausted/i);
  }, 600_000);

  it('10 · standing in the shafts — the horse dozes; the ox stays up until unhitched', async () => {
    await toHour(22); // a diurnal kind's rest
    await rouse(SLEEP.horse);
    await rouse(SLEEP.ox);
    expectOk(await yard.cmd('hitch cart to horse'));
    try {
      await tire(SLEEP.horse, 30);
      expect(await until(() => asleep(SLEEP.horse))).toBe(true);
      expect(await posture(SLEEP.horse)).toBe('stand');
      const seen = await say(yard, 'look horse');
      log('10 horse', seen);
      expect(seen).toMatch(/dozing/i);
    } finally {
      await rouse(SLEEP.horse);
      await say(yard, 'unhitch cart');
    }
    expectOk(await yard.cmd('hitch cart to ox'));
    let unhitched = false;
    try {
      await tire(SLEEP.ox, 30);
      await pause(25_000);
      expect(await level(SLEEP.ox)).toBeLessThan(40); // weary, and…
      expect(await asleep(SLEEP.ox)).toBe(false); // …awake in the shafts
      expectOk(await yard.cmd('unhitch cart'));
      unhitched = true;
      await tire(SLEEP.ox, 30);
      expect(await until(() => asleep(SLEEP.ox))).toBe(true);
      expect(await posture(SLEEP.ox)).toBe('lie');
    } finally {
      if (!unhitched) await say(yard, 'unhitch cart');
      await rouse(SLEEP.ox);
    }
  }, 600_000);

  it('11 · a person with a bed — says so, goes, lies on the cot, sleeps, wakes rested, comes back', async () => {
    const who = SLEEP.keeper;
    // ⭐ Staged rested BEFORE her window (the fourth run jumped straight to
    // 22:00, and tired from the days before she had already gone down to
    // her cot by herself before the step looked).
    await toHour(21);
    await rouse(who);
    await tire(who, 100);
    expect(await until(async () => (await placeOf(who)) === SHAFT_HEAD, 120_000)).toBe(true);
    await toHour(22); // her routine's window is open
    // A watcher who types nothing: the wizard's every `ev` clears its captures.
    const eye = await person('headeye', SHAFT_HEAD);
    eye.clearCaptures();
    await tire(who, 35);
    expect(await until(() => asleep(who))).toBe(true);
    log('11 told', frames(eye));
    expect(frames(eye)).toMatch(/heads off home|goes to bed/);
    expect(await placeOf(who)).toBe(SHAFT_FOOT);
    expect(await say(foot, 'look keeper')).toMatch(/asleep/i);
    await advanceWorldClock('9 hours');
    await feed();
    expect(await until(() => asleep(who).then((a) => !a), 60_000)).toBe(true);
    expect(await level(who)).toBeGreaterThanOrEqual(70);
    expect(await until(async () => (await placeOf(who)) === SHAFT_HEAD, 120_000)).toBe(true);
  }, 900_000);

  it('12 · a person with nothing — sleeps where he stands, in view; the diagnostics name the row once', async () => {
    const who = SLEEP.porter;
    await toHour(12);
    await rouse(who);
    const passer = await person('passer', SHAFT_HEAD);
    await tire(who, 5);
    expect(await until(() => asleep(who))).toBe(true);
    expect(await placeOf(who)).toBe(SHAFT_HEAD);
    const seen = await say(passer, 'look porter');
    log('12 look', seen);
    expect(seen).toMatch(/asleep/i);
    const count = async (): Promise<number> => {
      const r = await wiz.cmd('errors');
      const said = `${await r.said()}\n${wiz.diagnostics()}`;
      return (said.match(/\/world\/testbed\/agent\/porter/g) ?? []).length;
    };
    const first = await count();
    log('12 errors', String(first));
    expect(first).toBeGreaterThanOrEqual(1);
    // A second sleep the same game day says nothing new.
    await rouse(who);
    await tire(who, 5);
    expect(await until(() => asleep(who))).toBe(true);
    expect(await count()).toBe(first);
    await rouse(who);
  }, 600_000);

  it('13 · a watch — exhausted on watch stays at the post; after it, sleeps', async () => {
    const who = SLEEP.watchman;
    await toHour(13);
    await rouse(who);
    await tire(who, 5);
    await pause(45_000);
    expect(await asleep(who)).toBe(false);
    expect(await placeOf(who)).toBe(SHAFT_HEAD);
    const seen = await say(wiz, 'look watchman');
    log('13 look', seen);
    expect(seen).toMatch(/exhausted/i);
    await toHour(18);
    await tire(who, 5);
    expect(await until(() => asleep(who))).toBe(true);
    await rouse(who);
  }, 600_000);

  it('14 · off stage still counts — the clerk leaves at the shift end and comes back rested', async () => {
    const onStage = async (): Promise<boolean> => (await placeOf(CLERK)) !== '';
    await diag('14 start clerk', bodyDiag(CLERK));
    await diag('14 start shop live', liveDiag(SHOP));
    await diag('14 start attendant', bodyDiag('/world/testbed/agent/attendant'));
    // The roster's hourly pass merges every hour a jump skips into one pass
    // at the latest; coming from step 13's 18:00 that is a 23-hour jump. Land
    // at 16:00 first, then hop one hour so the 17:00 pass runs on its own.
    const empDiag = `${byPath(CLERK)}?.getEmployment('/world/testbed/idea/venue') ?? null`;
    await diag('14 start employment', empDiag);
    await toHour(16);
    await diag('14 at 16:00 clerk', bodyDiag(CLERK));
    await diag('14 at 16:00 employment', empDiag);
    await toHour(17);
    await diag('14 at 17:00 clerk', bodyDiag(CLERK));
    // On shift at 17:00 — the roster's pass puts her at the counter.
    const on17 = await until(onStage, 300_000, 10_000);
    if (!on17) {
      await diag('14 missed clerk', bodyDiag(CLERK));
      await diag('14 missed shop live', liveDiag(SHOP));
      await diag('14 missed employment', empDiag);
    }
    expect(on17).toBe(true);
    await rouse(CLERK);
    await tire(CLERK, 40);
    // ⚠ The shift END is staged on its own (found by probing run 13's
    // failure): the roster's hourly pass COALESCES a jump's missed hours
    // into one pass at the latest, so a jump straight from 17:00 to 10:00
    // never ran the 18:00 end — she stayed on stage at the counter all
    // night, and the step could pass or fail without her ever leaving.
    await toHour(19);
    expect(await until(async () => !(await onStage()), 120_000, 5_000)).toBe(true);
    await toHour(10); // through the night, off stage, and back on shift
    // Back on stage is the roster's pass after the jump — wait for her at
    // the counter.
    const on10 = await until(onStage, 300_000, 10_000);
    if (!on10) await diag('14 missed at 10:00 clerk', bodyDiag(CLERK));
    expect(on10).toBe(true);
    const l = await level(CLERK);
    log('14 clerk', String(l));
    expect(l).toBeGreaterThanOrEqual(70);
  }, 1_200_000);

  it('15 · thirst still wins — parched and drowsy, the first act is the drink', async () => {
    const who = SLEEP.porter;
    await toHour(22);
    await rouse(who);
    const cap = await ev<number>(`${byPath(who)}.getReserve('hydration').capacity.rawValue()`);
    await ev(
      `(b => (r => (b.adjustReserve('hydration', r.capacity.scale(0.15).subtract(r.current)), 1))(b.getReserve('hydration')))(${byPath(who)})`,
    );
    const before = await ev<number>(`${byPath(who)}.reserves['hydration'].currentValue`);
    log('15 hydration', `${before} of ${cap}`);
    await tire(who, 60);
    // Drowsy (wanted) against parched (pressing): he goes for the cistern first.
    // ⚠ An unwatched NPC deliberates about once every two real minutes, so the
    // wait spans two of his turns — 120 s could close before his first.
    expect(
      await until(async () => (await ev<number>(`${byPath(who)}.reserves['hydration'].currentValue`)) > before + 1, 300_000),
    ).toBe(true);
    expect(await asleep(who)).toBe(false);
  }, 600_000);

  it('16 · the switch off — the construct and the shade never sleep; the whale does', async () => {
    const kit = await person('kit', HALL);
    log('16 construct', await say(wiz, `testharness species ${kit.handle} ${CONSTRUCT}`));
    await tire(kit.handle, 5);
    const r = (await kit.query('me', { fields: ['bodyState'] }))[0] as { bodyState?: { sleepiness?: string } } | undefined;
    expect(r?.bodyState?.sleepiness).toBeUndefined();
    expect(await say(kit, 'sleep')).toMatch(/You do not sleep\./);

    const lux = await person('lux', SHAFT_HEAD);
    log('16 kill', await say(wiz, `testharness body-kill ${lux.handle}`));
    await pause(3_000);
    const shade = await tire(lux.handle, 5).catch((e: Error) => ({ error: e.message }));
    log('16 shade', JSON.stringify(shade));
    const sr = (await lux.query('me', { fields: ['bodyState'] }))[0] as { bodyState?: { sleepiness?: string } } | undefined;
    expect(sr?.bodyState?.sleepiness).toBeUndefined();

    // ⭐ `clone` is gated on the SOURCE's extent (found by the runs: the
    // testbed wizard, and the founder, hold no seat over the fishing
    // trade), so a hand seated on that committee clones it in.
    const fisher = await standIn(SHAFT_HEAD, 'osl-fisher', { committees: ['/trade/fishing', TESTBED] });
    try {
      expectOk(await fisher.cmd(`clone ${WHALE} --here`));
    } finally {
      fisher.close();
    }
    try {
      for (const h of [3, 12]) {
        await toHour(h);
        await rouse(WHALE);
        await tire(WHALE, 50);
        expect(await until(() => asleep(WHALE)), `the whale at ${h}:00`).toBe(true);
      }
    } finally {
      await rouse(WHALE);
      await wiz.cmd(`testharness vanish ${await idOf(WHALE)}`).catch(() => undefined);
    }
  }, 600_000);

  it('17 · restart — the cat and a person asleep stay asleep where they lay; a weary horse stays weary', async () => {
    await toHour(12); // the cat's rest; the horse's day (it stays up, weary)
    await rouse(CAT);
    await tire(CAT, 50);
    expect(await until(() => asleep(CAT))).toBe(true);
    // ⭐ The person is a PLAYER (found by run 13): a Cast keeps no record
    // (P6 — no class newly persists), so the porter is re-minted from the
    // shaft head's `cast:` at boot, standing and fresh — there is no "where
    // he lay" for the world to keep. The body the world keeps is a played
    // one, left signed in across the stop as the shipped sleep drive's step
    // 19 does.
    const who = await standIn(SHAFT_HEAD, 'osl-restsleeper');
    await who.drainProse();
    expectOk(await who.cmd('lie'));
    expectOk(await who.cmd('sleep'));
    const meAsleep = async (s: Session): Promise<boolean> => {
      const r = (await s.query('me', { fields: ['bodyState'] }))[0] as { bodyState?: { asleep?: boolean } } | undefined;
      return r?.bodyState?.asleep === true;
    };
    const where = async (s: Session): Promise<string> =>
      String((await s.query('~here', { fields: ['displayName'] }))[0]?.displayName ?? '');
    expect(await meAsleep(who)).toBe(true);
    await rouse(SLEEP.horse);
    await tire(SLEEP.horse, 35);
    expect(await asleep(SLEEP.horse)).toBe(false);
    const catAt = await placeOf(CAT);
    const whoAt = await where(who);
    expect(whoAt).not.toBe('');
    for (const s of opened) s.close();
    opened.length = 0;
    await pause(8_000); // the sign-outs land before the stop
    await restartWorld();
    wiz = await standIn(SHAFT_HEAD, 'osl-wiz2', { wizard: true, committees: [TESTBED] });
    opened.push(wiz);
    expectOk(await wiz.cmd('settings set eval.timeoutMs 60000'));
    expect(await asleep(CAT)).toBe(true);
    expect(await placeOf(CAT)).toBe(catAt);
    opened.push(who); // its socket died with the world; closed at the end
    const back = await Session.open(who.handle);
    opened.push(back);
    expect(await meAsleep(back)).toBe(true);
    expect(await where(back)).toBe(whoAt);
    await diag('17 yard live', liveDiag(YARD));
    await diag('17 horse', bodyDiag(SLEEP.horse));
    // ⭐ Somebody stands in the yard: a horse is the yard's `cast:`, minted
    // when the yard stands — load on use — and after the restart nothing
    // this step does walks into it (runs 13 and 15 found no horse at all).
    // The pinned cat stands up by itself; a draft animal is not pinned and
    // waits for its yard.
    await person('yard2', YARD);
    await diag('17 horse after yard', bodyDiag(SLEEP.horse));
    const l = await level(SLEEP.horse);
    log('17 horse', String(l));
    expect(l).toBeLessThan(40);
    await rouse(CAT);
    await back.cmd('wake').catch(() => undefined);
  }, 2_400_000);

  it('18 · light — the lit hall lists a sleeper asleep; the dark cellar does not show one', async () => {
    const lit = await person('litsleeper', HALL);
    expectOk(await lit.cmd('lie'));
    expectOk(await lit.cmd('sleep'));
    const hallEye = await person('halleye', HALL);
    const seenLit = await say(hallEye, 'look');
    log('18 hall', seenLit);
    expect(seenLit).toMatch(/asleep/i);
    const dark = await person('darksleeper', CELLAR);
    expectOk(await dark.cmd('lie'));
    expectOk(await dark.cmd('sleep'));
    const cellarEye = await person('cellareye', CELLAR);
    const seenDark = await say(cellarEye, 'look');
    log('18 cellar', seenDark);
    expect(seenDark).not.toMatch(/asleep/i);
    expect(seenDark).not.toContain(dark.handle);
  }, 600_000);
});
