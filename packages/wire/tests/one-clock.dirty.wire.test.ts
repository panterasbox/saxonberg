/**
 * ⭐⭐ The one-clock drive — the exit criterion for the one-clock build
 * (the one-clock build's 13-step blocking drive, MR !881 — plan retired, see git history;
 * the requirements' § The drive).
 *
 * Tests build state; this USES it. The world runs at 4.25× and is the one
 * clock for the world and for bodies: an honest body hungers and thirsts per
 * game hour, a crisis has an honest window that one command from somebody
 * nearby stops (`treat`, `warm`), a nap ends itself (`sleep --for`), the
 * phone's clock app speaks the day ahead in REAL minutes (bare `calendar`),
 * a pot left dry is stressed within a game day, and the rate survives a
 * restart.
 *
 * ⭐ Every crisis is staged at its DRIVER's own lethal threshold
 * (`testharness body-dying`), never as a bare dying record, so the rescue
 * answers the driver the way it would in play. Every checkpoint reads state
 * the step changed (the dying record, a reserve, the lifecycle, the line
 * said) and most check it before the act as well, so none passes for the
 * wrong reason.
 *
 * It stands in the scaffold only (`/world/testbed`): the SHOP (its hearth,
 * and the venue's hours), the HALL (the venue too), the cot at the shaft
 * foot. Patients are fresh stand-ins cloned for the step.
 *
 * ⚠ `.dirty.`: it kills a stand-in (step 5), leaves rescued stand-ins and a
 * cloned starter pot behind, and lights the shop's hearth. Reset the world
 * between runs (`pnpm --filter @saxonberg/server reset:db`).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  hand,
  dress,
  nourish,
  storedRows,
  restartWorld,
  advanceWorldClock,
  advanceToHour,
  worldClockNow,
  realMsFor,
  standIn,
  TESTBED,
  HALL,
  SHOP,
  SHAFT_FOOT,
  STAND_IN,
  SLEEP,
} from '../src/harness';

export const DIRTY_REASON =
  'kills a cloned stand-in (step 5) and leaves the rescued ones and their wounds behind, clones a starter ' +
  "pot and dries it, lights the shop's hearth and adds a calendar entry; a re-run clones its own";

declareFile({
  file: 'one-clock.dirty.wire.test.ts',
  packs: ['cuisine', 'platform', 'test-fixtures', 'generic-objects', 'species-and-names', 'trade-farming', 'compact-law'],
  dirtyReason: DIRTY_REASON,
});

/** The scale the law states (provision 1.2) and `analyze time` prints. */
const SCALE = 4.25;
const THERMOS = '/stuff/thing/vessel/thermos';
const RATIONS = '/goods/cuisine/thing/larder/ration-stock';
const WATER = '/stuff/idea/material/bulk/water';
const STARTER_POT = '/trade/farming/thing/pot/starter';
/** The venue's authored hours (test-fixtures `venue.yaml`): 08:00–22:00 every day. */
const VENUE_CLOSES_H = 22;

let wiz: Session;
const opened: Session[] = [];
const log = (label: string, text: string): void => console.info(`[one-clock drive] ${label}: ${text.slice(0, 900)}`);

async function say(s: Session, text: string, timeoutMs?: number): Promise<string> {
  return plain(await (await s.cmd(text, timeoutMs ? { timeoutMs } : {})).said());
}

/** A game day's jump can leave the world draining its backlog for minutes (drive record). */
const AFTER_A_DAY_MS = 300_000;

/** A fresh player standing at `where`. A wire character's name is its handle. */
async function person(tag: string, where: string): Promise<Session> {
  const s = await standIn(where, `oc-${tag}`);
  opened.push(s);
  await s.drainProse();
  return s;
}

/** A wizard eval on the testbed, its value JSON-shaped (the organism-sleep drive's `ev`). */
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
const byId = (id: string): string => `StuffApi.findById('${id}')`;

/** Is the body dying, and of what (the record's own cause)? */
async function dying(id: string): Promise<{ dying: boolean; cause: string | null; state: string; left: number | null }> {
  return ev(
    `(() => { const b = ${byId(id)}; if (!b) return { dying: false, cause: null, state: 'gone', left: null }; ` +
      `return { dying: b.isDying(), cause: b.getDyingCause(), state: b.getLifecycleState(), left: b.getDyingRemainingSec() }; })()`,
  );
}

/** Clone a fresh stand-in where the wizard stands; its runtime id. */
async function patient(): Promise<string> {
  const said = await (await wiz.cmd(`clone ${STAND_IN} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
  expect(id, said).not.toBe('');
  return id;
}

/** Clone `path` where the wizard stands; its runtime id. */
async function cloneHere(path: string): Promise<string> {
  const said = await (await wiz.cmd(`clone ${path} --here`)).said();
  const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1] ?? '';
  expect(id, said).not.toBe('');
  return id;
}

/** Stage a crisis through its driver; the game seconds left in the window it opened. */
async function stageDying(id: string, cause: string, expectCause = cause): Promise<number> {
  const said = await say(wiz, `testharness body-dying #${id} ${cause}`);
  log(`stage ${cause}`, said);
  const m = /is dying of (\S+) — (\d+)s left\./.exec(said);
  expect(m, `no window opened: ${said}`).toBeTruthy();
  expect(m![1]).toBe(expectCause);
  return Number(m![2]);
}

/** What reached `s` as frames since its last clear. */
function frames(s: Session): string {
  return s.allFrames().map((f) => plain(String(f.body ?? ''))).join('\n');
}

/** Wait until `s` has received a frame matching `re` (or time out). */
async function awaitFrame(s: Session, re: RegExp, ms = 5_000): Promise<string> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (re.test(frames(s))) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return frames(s);
}

interface BodyRow { asleep?: boolean; hunger?: string; thirst?: string }
async function bodyRow(s: Session): Promise<BodyRow> {
  const rows = await s.query('me', { fields: ['bodyState'] });
  return ((rows[0] as { bodyState?: BodyRow } | undefined)?.bodyState ?? {}) as BodyRow;
}

/** `testharness body <handle>`'s report, parsed. */
async function bodyReport(handle: string): Promise<Record<string, unknown>> {
  const said = (await say(wiz, `testharness body ${handle}`)).replace(/&quot;/g, '"');
  const json = /: (\{.*\})\s*$/s.exec(said)?.[1];
  expect(json, said).toBeTruthy();
  return JSON.parse(json!) as Record<string, unknown>;
}

/** A clock-app span (`about 1 hour 25 minutes`, `under a minute`) in seconds. */
function spanSeconds(words: string): number {
  if (/under a minute/.test(words)) return 30;
  const m = /about (\d+) (minute|hour|day)s?(?: (\d+) minutes?)?/.exec(words);
  expect(m, `not a span: ${words}`).toBeTruthy();
  const per = { minute: 60, hour: 3600, day: 86_400 }[m![2] as 'minute' | 'hour' | 'day'];
  return Number(m![1]) * per + Number(m![3] ?? 0) * 60;
}

/**
 * The clock app's rounding, as a half-step in seconds (GrammarApi.aboutSpan:
 * the nearest five minutes under three hours, the nearest hour under two
 * days, whole days past that).
 */
function halfStep(realS: number): number {
  if (realS < 5 * 60) return 30;
  if (realS < 3 * 3600) return 150;
  if (realS < 48 * 3600) return 1800;
  return 43_200;
}

/** `actual` agrees with `expected` (real seconds) within 5 % plus the app's own rounding. */
function expectSpan(label: string, actual: number, expected: number): void {
  const tol = 0.05 * expected + halfStep(expected);
  expect(Math.abs(actual - expected), `${label}: read ${actual}s, expected ${Math.round(expected)}s ± ${Math.round(tol)}`)
    .toBeLessThanOrEqual(tol);
}

/** `analyze time` → its game-seconds and scale. */
async function analyzeTime(s: Session): Promise<{ gameS: number; scale: string; text: string }> {
  const text = await say(s, 'analyze time', AFTER_A_DAY_MS);
  const m = /game-time: (\d+)s · scale: (\S+)x/.exec(text);
  expect(m, text).toBeTruthy();
  return { gameS: Number(m![1]), scale: m![2]!, text };
}

let calendarEntryId = '';
let keeper: Session | null = null;
let keeperHandle = '';

beforeAll(async () => {
  wiz = await Session.open('founder', { startLocation: SHOP, wizard: true, committees: [TESTBED] });
  opened.push(wiz);
  await wiz.drainProse();
  // ⭐ The founder stands in the unheated shop across the file's jumps too
  // (D66, sanitation W10): dressed, or a game day's jump leaves it too cold to act.
  await dress(wiz);
}, 300_000);

afterAll(async () => {
  if (keeper?.isOpen() && calendarEntryId) await keeper.cmd(`calendar delete ${calendarEntryId}`).catch(() => undefined);
  for (const s of opened) if (s.isOpen()) s.close();
});

suite('the one clock — 4.25×, honest bodies, a quick act, a nap, the day ahead', () => {
  let medic: Session;

  beforeAll(async () => {
    medic = await person('medic', SHOP);
    // ⭐ The medic stands in the unheated shop across every jump of the file
    // (D66, sanitation W10): dressed for the 268 K plaza its doors open on,
    // and fed and watered before each rescue — a body that shivers through
    // eleven game hours undressed is honestly not conscious by step 7a.
    await dress(medic);
  }, 120_000);

  /** The medic eats and drinks between checkpoints (setup, not the act). */
  const keepMedic = (): Promise<void> => nourish(medic);

  it('1 · the rate: `analyze time` reads 4.25×, and the law says so', async () => {
    const t = await analyzeTime(medic);
    log('1', t.text);
    expect(t.scale).toBe('4.25');
    // ⚠ A STAGED read: no player verb reads the Compact's law text today
    // (found writing this drive), so the installed provision is read where
    // the law pack put it.
    const law = JSON.stringify(storedRows('documents', { path: '/compact/law/rules/world-clock' }));
    expect(law).toMatch(/World time runs four and a quarter times faster than real time/);
    expect(law).not.toMatch(/twelve times/);
  });

  it('2 · one clock, measured: ~255 game seconds per real minute (± 5 %)', async () => {
    const g0 = await worldClockNow();
    const r0 = Date.now();
    await new Promise((r) => setTimeout(r, 60_000));
    const g1 = await worldClockNow();
    const realS = (Date.now() - r0) / 1000;
    const rate = (g1 - g0) / realS;
    log('2', `${(g1 - g0).toFixed(1)} game s in ${realS.toFixed(1)} real s → ${rate.toFixed(3)}×`);
    expect(Math.abs(rate - SCALE) / SCALE).toBeLessThanOrEqual(0.05);
    // The harness's own conversion reads the same scale off the route.
    expect(Math.abs((await realMsFor(255)) - 60_000)).toBeLessThanOrEqual(3_000);
  }, 120_000);

  it('3 · an honest body: eight game hours cost a meal and most of a day\'s water', async () => {
    // ⭐ D8 (lens 1): the step measures the body's own RATE, so it stands
    // where nothing else moves the rate. The testbed's air (~269–282 K)
    // chills a wire body and the core's Q10 slows the basal drain, and a lit
    // hearth does not warm the air a body reads (W7c probe: 269.5 K by the
    // fire). So the air is held at a room's 293 K for the step — staged, and
    // released after; nothing about the body or its rates is staged.
    expect(await say(wiz, 'testharness air-pin 293')).toMatch(/held at 293 K/);
    try {
      // The hall's air follows the pinned outside before the body arrives.
      await advanceWorldClock('2 hours');
      const p = await person('body', HALL);
      expectOk(await wiz.cmd(`testharness pool ${p.handle} satiation 50`));
      expectOk(await wiz.cmd(`testharness pool ${p.handle} hydration 100`));
      const before = await bodyRow(p);
      expect(before.hunger).toBe('fed');
      expect(before.thirst).toBe('fine');
      const me = ((await p.query('me', { fields: 'ref' }))[0] as { stuffId?: string } | undefined)?.stuffId ?? '';
      expect(me).not.toBe('');
      await advanceWorldClock('8 hours');
      // ⭐ Nothing reads the body first: the BODY row brings your own body
      // current on its own (W7d — it read `fed` over a reserve at 23.6 in W7c).
      const after = await bodyRow(p);
      // Diagnostics, never checks: the core and the air the body reads, and the reserves.
      const report = await bodyReport(p.handle);
      const budget = report.budget as { airK?: number; regime?: string } | undefined;
      // ⚠ Best effort: a diagnostic read must not fail the step.
      const reserves = await ev<string[]>(
        `['satiation','hydration'].map((k) => ${byId(me)}.getReserve(k).current.rawValue().toFixed(1))`,
      ).catch(() => ['?', '?']);
      log('3 after 8h', `${JSON.stringify(after)} core ${String(report.coreK)} K, air ${budget?.airK?.toFixed(1)} K (${budget?.regime}); satiation ${reserves[0]} (from 50), hydration ${reserves[1]} (from 100)`);
      // At the old rates eight hours cost 9.6 satiation and 14.4 hydration:
      // `fed` and `fine` — this is what moved.
      expect(after.hunger).toBe('hungry');
      expect(after.thirst).toBe('thirsty');
      const ration = await hand(p, RATIONS);
      const flask = await hand(p, THERMOS, { interiorMaterial: WATER, interiorAmount: 0.5 });
      await say(p, `open #${flask}`);
      expectOk(await p.cmd(`eat #${ration}`));
      expectOk(await p.cmd(`drink #${flask}`));
      // Intake is absorbed over game minutes (the digestion buffer), not at the swallow.
      await advanceWorldClock('1 hour');
      const fed = await bodyRow(p);
      log('3 after a meal', JSON.stringify(fed));
      expect(fed.hunger).not.toMatch(/hungry|starving/);
      expect(fed.thirst).toBe('fine');
    } finally {
      await say(wiz, 'testharness air-unpin');
    }
  }, 420_000);

  it('4 · a bleed, saved: `treat` stops the dying clock, and the wound remains', async () => {
    await keepMedic();
    const b = await patient();
    expect((await dying(b)).dying).toBe(false);
    expect(await say(medic, `assess #${b}`)).not.toMatch(/is dying/);
    const left = await stageDying(b, 'exsanguination');
    // The honest window is 300 game seconds (it was 120).
    expect(left).toBeGreaterThan(240);
    expect(left).toBeLessThanOrEqual(300);
    expect(await say(medic, `assess #${b}`)).toMatch(/is dying/);
    wiz.clearCaptures();
    const treated = await say(medic, `treat #${b}`);
    log('4 treat', treated);
    const done = /You press both hands hard over (.+)'s wound\. The bleeding slows to a seep\./.exec(treated);
    expect(done, treated).toBeTruthy();
    // ⚠ `plain` turns the name's tag into a space ("a stand-in 's"): trim it.
    // The line opens with the patient, so its name is capitalized (D10, #307).
    const named = done![1]!.trim();
    expect(treated).toContain(`${named[0]!.toUpperCase()}${named.slice(1)} is no longer dying. The wound still needs stitching.`);
    expect(await awaitFrame(wiz, /presses both hands over .+'s wound\./)).toMatch(/presses both hands over .+'s wound\./);
    expect((await dying(b)).dying).toBe(false);
    await advanceWorldClock('10 minutes');
    const later = await dying(b);
    expect(later).toMatchObject({ dying: false, state: 'alive' });
    const seen = await say(medic, `assess #${b}`);
    log('4 after 10m', seen);
    expect(seen).not.toMatch(/is dying/);
    // The staged wound is the driver's own (an avulsion at this severity).
    expect(seen).toMatch(/\b(laceration|avulsion)\b/);
    expect(seen).not.toMatch(/bleeding (laceration|avulsion)/);
  }, 180_000);

  it('5 · a bleed, alone: dying at three game minutes, dead by six', async () => {
    const b = await patient();
    await stageDying(b, 'exsanguination');
    // ⚠ Three minutes, not four: the clock runs on in real time between the
    // staging and the read (a minute of game time at four was too little
    // slack on a loaded box — drive record).
    await advanceWorldClock('3 minutes');
    await say(medic, `assess #${b}`);
    // At the old 120-second window this body was dead a minute ago.
    const at3 = await dying(b);
    log('5 after 3m', JSON.stringify(at3));
    expect(at3).toMatchObject({ dying: true, cause: 'exsanguination' });
    await advanceWorldClock('3 minutes');
    // ⚠ A person reads the body first: a death reconciled inside the
    // wizard's sandboxed `eval` cannot make its corpse (drive record).
    await say(medic, `assess #${b}`);
    const after = await dying(b);
    log('5 after 6m', JSON.stringify(after));
    expect(after.dying).toBe(false);
    expect(['dead', 'gone']).toContain(after.state);
  }, 180_000);

  it('6 · self-aid: a conscious player presses their own bleed before it is a dying clock', async () => {
    const c = await person('self', SHOP);
    // ⚠ A small cut: at `edge 4` the wound is an avulsion, not a laceration.
    await say(wiz, `testharness body-wound ${c.handle} body.arm.left edge 1`);
    const before = await say(c, 'assess me');
    log('6 before', before);
    expect(before).toMatch(/bleeding laceration/);
    expect(before).not.toMatch(/dying/);
    const treated = await say(c, 'treat me');
    log('6 treat', treated);
    expect(treated).toContain('You clamp a hand over your own wound and hold it. The bleeding slows.');
    const after = await say(c, 'assess me');
    expect(after).toMatch(/laceration/);
    expect(after).not.toMatch(/bleeding laceration/);
    expect(after).not.toMatch(/dying/);
  }, 120_000);

  it('7a · breath: a body pulled out not breathing is saved by `treat`', async () => {
    await keepMedic();
    const b = await patient();
    await stageDying(b, 'asphyxiation');
    wiz.clearCaptures();
    const treated = await say(medic, `treat #${b}`);
    log('7a treat', treated);
    expect(treated).toMatch(/You tilt .+'s head back and breathe into \w+\. \w+ coughs?, and breathes?\./);
    expect(await awaitFrame(wiz, /breathes into .+'s mouth\./)).toMatch(/breathes into .+'s mouth\./);
    expect((await dying(b)).dying).toBe(false);
    await advanceWorldClock('10 minutes');
    expect(await dying(b)).toMatchObject({ dying: false, state: 'alive' });
  }, 180_000);

  it('7b · heart: a body in arrest after a shock is saved by `treat`', async () => {
    await keepMedic();
    const b = await patient();
    await stageDying(b, 'electrocution');
    wiz.clearCaptures();
    const treated = await say(medic, `treat #${b}`);
    log('7b treat', treated);
    expect(treated).toMatch(/You press hard and fast on .+'s chest\. \w+ heart catches\./);
    expect(await awaitFrame(wiz, /presses hard on .+'s chest, again and again\./)).toMatch(/again and again/);
    expect((await dying(b)).dying).toBe(false);
    await advanceWorldClock('10 minutes');
    expect(await dying(b)).toMatchObject({ dying: false, state: 'alive' });
  }, 180_000);

  it('8 · cold: `warm` by the hearth stops the clock, and nothing else is needed', async () => {
    await keepMedic();
    const lit = await say(medic, 'light hearth');
    log('8 light', lit);
    expect(lit).not.toMatch(/no fuel|sodden|can'?t/i);
    const b = await patient();
    const left = await stageDying(b, 'hypothermia');
    // The thermal window is thirty game minutes (it was five).
    expect(left).toBeGreaterThan(1500);
    const warmed = await say(medic, `warm #${b}`);
    log('8 warm', warmed);
    expect(warmed).toMatch(/You wrap .+ close by the fire\. \w+ stops? shivering toward the end\./);
    expect((await dying(b)).dying).toBe(false);
    await advanceWorldClock('30 minutes');
    expect(await dying(b)).toMatchObject({ dying: false, state: 'alive' });
  }, 180_000);

  it('9 · thirst: water into a body dying of thirst stops its dying', async () => {
    await keepMedic();
    const b = await patient();
    const left = await stageDying(b, 'thirst', 'dehydration');
    // An hour (it was ten minutes).
    expect(left).toBeGreaterThan(3000);
    const flask = await hand(medic, THERMOS, { interiorMaterial: WATER, interiorAmount: 0.5 });
    await say(medic, `open #${flask}`);
    const poured = await medic.cmd(`treat #${b} --with #${flask}`);
    const pouredSaid = plain(await poured.said());
    log('9 treat', pouredSaid);
    expectOk(poured);
    // The water is the rescue whoever pours it: the fluid path's own words,
    // never "can't hold" (D9).
    expect(pouredSaid).toMatch(/You drag .+ back from the edge\./);
    expect(pouredSaid).not.toMatch(/can't hold/);
    // The water is DRUNK (the shipped ingest path): it is absorbed over game
    // minutes, and the thirst cascade takes the body out of its window as the
    // reserve rises (D2) — well inside the hour (out by seven game minutes
    // when probed).
    await advanceWorldClock('10 minutes');
    // The medic looks: no longer dying (a read of the conditions brings the
    // metabolism current first — fixed by this drive).
    const looked = await say(medic, `assess #${b}`);
    log('9 after 10m', looked);
    expect(looked).not.toMatch(/is dying/);
    expect((await dying(b)).dying).toBe(false);
    const hyd = await ev<number>(`${byId(b)}.getReserve('hydration').current.rawValue()`);
    expect(hyd).toBeGreaterThan(0);
  }, 180_000);

  it('10 · a nap: `sleep --for 20m` wakes the sleeper on its own, less tired', async () => {
    await advanceToHour(13); // the cot's keeper sleeps on it at night
    const n = await person('nap', SHAFT_FOOT);
    expectOk(await wiz.cmd(`testharness pool ${n.handle} sleep 40`));
    expectOk(await n.cmd(`lie ${SLEEP.cot.split('/').pop()}`));
    const began = await say(n, 'sleep --for 20m');
    log('10 sleep', began);
    expect(began).toContain('You lie down and close your eyes for twenty minutes.');
    expect((await bodyRow(n)).asleep).toBe(true);
    n.clearCaptures();
    await advanceWorldClock('21 minutes');
    const woke = await awaitFrame(n, /You wake after twenty minutes, a little less tired\./);
    log('10 wake', woke);
    expect(woke).toMatch(/You wake after twenty minutes, a little less tired\./);
    expect((await bodyRow(n)).asleep).toBeFalsy();
    const r = await bodyReport(n.handle);
    expect(r.sleepPct as number).toBeGreaterThan(40);
  }, 180_000);

  it('11 · the clock app: bare `calendar` speaks the day ahead in real minutes', async () => {
    await advanceToHour(14); // inside the venue's 08:00–22:00
    keeper = await person('clock', HALL);
    keeperHandle = keeper.handle;
    // A real-world entry two and a half hours from now, in UTC.
    const at = new Date(Date.now() + 150 * 60_000);
    const day = at.toISOString().slice(0, 10);
    const hhmm = at.toISOString().slice(11, 16);
    const entryMs = Date.parse(`${day}T${hhmm}:00Z`);
    const added = await keeper.cmd(`calendar add ${day} ${hhmm} stitches out --zone UTC`);
    log('11 add', plain(await added.said()));
    expectOk(added);

    const gameNow = await worldClockNow();
    const text = await say(keeper, 'calendar');
    const readAt = Date.now();
    log('11 calendar', text);
    expect(text).toMatch(/^Now: \d\d:\d\d, .+\.$/m);

    // The venue closes at 22:00 game time: the span is the game seconds to
    // it over the scale.
    const into = ((gameNow % 86_400) + 86_400) % 86_400;
    const closesIn = /^\s*The testbed hall closes in (.+)\.$/m.exec(text);
    expect(closesIn, text).toBeTruthy();
    expectSpan('closes', spanSeconds(closesIn![1]!), (VENUE_CLOSES_H * 3600 - into) / SCALE);

    // The entry: a real-world date, so its span is real already.
    const entry = /stitches out \[([^\]]+)\]\s+\(in (.+?)\)/.exec(text);
    expect(entry, text).toBeTruthy();
    calendarEntryId = entry![1]!;
    expectSpan('entry', spanSeconds(entry![2]!), (entryMs - readAt) / 1000);

    // The sun: the line names the next change; jump the GAME clock to just
    // before it (the span × the scale) and it still names it, a little past
    // and it names the other — so the span was the game span over 4.25.
    const sun = /^\s*(Sunset|Sunrise) in (.+)\.$/m.exec(text);
    expect(sun, text).toBeTruthy();
    const which = sun![1]!;
    let realLeft = spanSeconds(sun![2]!);
    // Coarse (hour-rounded) spans are walked down first.
    while (realLeft > 2.5 * 3600) {
      await advanceWorldClock(`${Math.round(realLeft * SCALE - 3 * 3600)} seconds`);
      const again = /^\s*(Sunset|Sunrise) in (.+)\.$/m.exec(await say(keeper, 'calendar'));
      expect(again?.[1]).toBe(which);
      realLeft = spanSeconds(again![2]!);
    }
    const nearGame = Math.max(0, Math.round(realLeft * SCALE - 15 * 60));
    if (nearGame > 0) await advanceWorldClock(`${nearGame} seconds`);
    const near = await say(keeper, 'calendar');
    log('11 near', near);
    expect(near).toMatch(new RegExp(`^\\s*${which} in (about \\d+ minutes?|under a minute)\\.$`, 'm'));
    await advanceWorldClock('30 minutes');
    const past = await say(keeper, 'calendar');
    log('11 past', past);
    expect(past).toMatch(new RegExp(`^\\s*${which === 'Sunset' ? 'Sunrise' : 'Sunset'} in `, 'm'));
  }, 300_000);

  it('12 · what you own: a pot left dry is stressed within a game day', async () => {
    const pot = await cloneHere(STARTER_POT);
    const before = await say(wiz, 'look lily');
    log('12 before', before);
    expect(before).toMatch(/It is thriving\.|It looks healthy\./);
    const dried = await say(wiz, `testharness soil-moisture #${pot} 0`);
    expect(dried).toMatch(/soil moisture — 0%\./);
    await advanceWorldClock('1 day');
    const after = await say(wiz, 'look lily', AFTER_A_DAY_MS);
    log('12 after a day', after);
    // At the old two-month vigor constant a day dry moved nothing.
    expect(after).toMatch(/It looks stressed\./);
    expect(after).toMatch(/The soil is dry\./);
  }, 900_000); // a game day's jump settled in 20 s to 4 min on this box (drive record)

  it('13 · restart: still 4.25×, the clock resumed where it stopped, the calendar answers', async () => {
    // A game day on its feet (step 12): it eats, drinks and goes (setup).
    await nourish(wiz);
    const t0 = await analyzeTime(wiz);
    const r0 = Date.now();
    for (const s of opened) if (s.isOpen()) s.close();
    await restartWorld();
    wiz = await Session.open('founder', { startLocation: SHOP, wizard: true, committees: [TESTBED] });
    opened.push(wiz);
    const t1 = await analyzeTime(wiz);
    const realS = (Date.now() - r0) / 1000;
    log('13', `${t0.gameS} → ${t1.gameS} over ${realS.toFixed(0)} real s`);
    expect(t1.scale).toBe('4.25');
    // Never backwards, and never more than the clock could have run.
    expect(t1.gameS).toBeGreaterThanOrEqual(t0.gameS);
    expect(t1.gameS - t0.gameS).toBeLessThanOrEqual(realS * SCALE * 1.05 + 30);
    keeper = await Session.open(keeperHandle);
    opened.push(keeper);
    const text = await say(keeper, 'calendar');
    log('13 calendar', text);
    expect(text).toMatch(/^Now: \d\d:\d\d, .+\.$/m);
    expect(text).toMatch(/^\s*(Sunset|Sunrise) in (about .+|under a minute)\.$/m);
    expect(text).toContain(`stitches out [${calendarEntryId}]`);
  }, 600_000);
});
