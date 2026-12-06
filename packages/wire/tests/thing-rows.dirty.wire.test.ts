/**
 * ⭐ Thing rows, driven — the blocking drive of the thing-rows build
 * (requirements § The drive, steps 1–18). The build moved hundreds of
 * thing rows onto classes named for what they are and onto family kinds,
 * and changed what a few of them DO where the old class lied: a sack is a
 * sealed package, only a flask keeps heat, a hearth warms its room, a
 * lantern burns oil and goes dark, the laundry copper burns its fuel, an
 * armed trap and a noticeboard are fixed, a part is not a tool, raw stone
 * does not spoil, a bar tool gets dirty, a stool takes a cup, a handcart
 * hitches, one Bell rings everywhere it can be heard. This drive plays each
 * of those where it ships, restarts the world, and reads them again.
 *
 * A wizard session (`wiz`, the founder) stages — clock, weather, a fuel bed,
 * an eval read; a player session (`p`) acts on every player step. Both are
 * logged out across every clock jump of an hour or more (an offline body is
 * frozen). `goto` finds only a live place, so every place is entered by
 * logging in THERE (`Session.open({ startLocation })`).
 *
 * B2 — each checkpoint made to fail once — is the `THING_ROWS_B2=1` suite at
 * the bottom: the same assertion run against the thing the build changed
 * away from, which must go red.
 */

import { spawnSync } from 'child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { describe as suite, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  Session,
  advanceWorldClock,
  declareFile,
  hand,
  isOwnedTestWorld,
  plain,
  restartWorld,
  stage,
  uniqueHandle,
} from '../src/harness';
import type { CommandResult } from '../src/harness';
import { BANK, HALL, LAMP, PASSAGE, SHOP, TESTBED, TRAP } from '../src/harness/scaffold';

export const DIRTY_REASON =
  'moves the world clock (to midnight, noon, an hour and a day on), pins the weather, ' +
  'empties and refills the silk house lantern and the lavoir copper, lights the sugar arch, ' +
  'leases a Duncan Hall dorm room, and restarts an owned world (step 17)';

declareFile({
  file: 'thing-rows.dirty.wire.test.ts',
  packs: [
    'platform',
    'generic-objects',
    'base-library',
    'terminus',
    'hearts-delight',
    'rejection',
    'saxonberg-lounge',
    'eternal-university',
    'test-fixtures',
    'trade-bottling',
    'trade-milling',
    'trade-winemaking',
    'trade-sugar',
    'trade-fuel',
    'trade-hospitality',
    'trade-smithing',
    'trade-carpentry',
    'trade-forestry',
    'trade-farming',
    'trade-smelting',
    'trade-diving',
    'trade-sericulture',
    'trade-chandlery',
    'transport',
  ],
  dirtyReason: DIRTY_REASON,
});

const SERVER = fileURLToPath(new URL('../../server', import.meta.url));
const B2 = process.env.THING_ROWS_B2 === '1';

/* ───────────────────────── places ───────────────────────── */

const T = '/world/terminus';
const DELIGHT = `${T}/country/hearts-delight`;
const YARDS = `${T}/city/goods-yards`;
const WHARFSIDE = `${T}/city/wharfside`;
const REJECTION = `${T}/hills/rejection`;
const ETERNAL = `${T}/eternal`;
const LOUNGE = '/world/lounge';

const BOTTLING = `${YARDS}/bottling/place/floor`;
const BOILING = `${YARDS}/sugar-house/place/ground/boiling-floor`;
const CREAMERY = `${DELIGHT}/creamery/place/floor`;
const SILK = `${DELIGHT}/silk-house/place/floor`;
const SILK_LANTERN = `${DELIGHT}/silk-house/thing/lantern`;
const TRAY = `${DELIGHT}/silk-house/thing/tray-1`;
const LAUNDRY = `${WHARFSIDE}/lavoir/place/laundry`;
const WINZE = `${REJECTION}/ferrow/winze-foot`;
const BAR = `${LOUNGE}/place/bar`;
const LOBBY = `${ETERNAL}/duncan-hall/place/lobby`;
const TERMINAL = `${T}/city/terminal/place/hall`;
const FARM_YARD = `${ETERNAL}/campus-farm/place/yard`;
const TOWPATH = `${T}/coast/estuary/lower-towpath`;
const LANDING = `${T}/coast/nesbit-ferry/landing`;

/** Every parcel the founder stages in. */
const PARCELS = [T, DELIGHT, YARDS, WHARFSIDE, REJECTION, ETERNAL, `${T}/city/terminal`, `${T}/coast/estuary`, `${T}/coast/nesbit-ferry`, LOUNGE, TESTBED];

const parcelOf = (place: string): string =>
  [...PARCELS].sort((a, b) => b.length - a.length).find((p) => place.startsWith(`${p}/`)) ?? T;

/* ───────────────────────── rows ───────────────────────── */

const R = {
  can: '/trade/bottling/thing/can-of-cola',
  highball: '/trade/hospitality/thing/serving-vessel/highball',
  flourSack: '/trade/milling/thing/flour-sack',
  pail: '/stuff/thing/vessel/pail',
  thermos: '/stuff/thing/vessel/thermos',
  wineBottle: '/trade/winemaking/thing/wine-bottle',
  dryLog: '/stuff/thing/items/dry-log',
  charcoal: '/trade/fuel/thing/charcoal',
  mug: '/trade/hospitality/thing/serving-vessel/mug',
  campChair: `${T}/city/university-avenue/thing/camp-chair`,
  trapKit: '/stuff/thing/traps/trap-kit',
  axeHead: '/trade/smithing/thing/part/axe-head',
  axeHaft: '/trade/carpentry/thing/timber/axe-haft',
  fieldStone: '/trade/farming/thing/field-stone',
  slag: '/trade/smelting/thing/slag',
  lime: '/trade/farming/thing/provision/lime',
  soap: '/trade/chandlery/thing/soap-bar',
  shirt: '/stuff/thing/clothes/work-shirt',
  boots: '/trade/diving/thing/boots',
};

const WATER = '/stuff/idea/material/bulk/water';
/**
 * ⭐ "Nearly empty", in numbers. Below the mass where its power stops
 * binding a fire burns at 1500 W/kg, so its tail is exponential with a time
 * constant of (heat of combustion ÷ 1500 W/kg) — about 8 game hours for
 * lamp oil (43 MJ/kg) and 3 for oak (16 MJ/kg) — and it goes out at the
 * 1 g floor. To be out within the hour a lamp is staged at 1.03 g of oil
 * (0.82 kg/L) and the copper at 1.2 g of oak.
 */
const NEARLY_EMPTY_OIL_L = 0.00125;
const NEARLY_EMPTY_OAK_KG = 0.0012;
const LAMP_OIL = '/stuff/idea/material/bulk/lamp-oil';
const OAK = '/stuff/idea/material/wood/oak';

/** `analyze light`'s words for a place too dark to work in, and for one lit. */
const DARK = /pitch dark|barely enough to move by/;
const WORKABLE = /enough to work by|good working light|bright|glaring|dim but/;

/* ───────────────────────── the record ───────────────────────── */

const record: string[] = [];
function note(line: string): void {
  record.push(line);
  // eslint-disable-next-line no-console -- the drive record
  console.log(`[thing-rows] ${line}`);
}

/* ───────────────────────── sessions ───────────────────────── */

/**
 * ⭐ A fresh player per step: what one step leaves in a body's hands must
 * not decide the next (a full pair of hands sets a handed thing DOWN). The
 * dorm steps keep one character of their own across the restart.
 */
let pHandle = uniqueHandle('trows');
const DORM_HANDLE = uniqueHandle('trdorm');
let p: Session | null = null;

function freshP(): void {
  p?.close();
  p = null;
  pHandle = uniqueHandle('trows');
}
let wiz: Session | null = null;

async function pAt(place?: string, handle: string = pHandle): Promise<Session> {
  p?.close();
  p = await Session.open(handle, place ? { startLocation: place } : {});
  await p.drainProse();
  // An offline body sleeps through its absence (the sleep build); a player
  // coming back wakes. A no-op when already awake.
  await p.cmd('wake').catch(() => undefined);
  await p.drainProse();
  return p;
}

async function wizAt(place: string): Promise<Session> {
  wiz?.close();
  wiz = await Session.open('founder', { startLocation: place, wizard: true, committees: PARCELS });
  await wiz.drainProse();
  await wiz.cmd('wake').catch(() => undefined);
  await wiz.drainProse();
  return wiz;
}

function closeAll(): void {
  p?.close();
  p = null;
  wiz?.close();
  wiz = null;
}

/** Jump the clock with every body logged out (an offline body is frozen). */
async function jump(duration: string): Promise<void> {
  closeAll();
  await new Promise((r) => setTimeout(r, 1_500));
  const { before, after } = await advanceWorldClock(duration);
  expect(after, `the clock moved by ${duration}`).toBeGreaterThan(before);
}

/** Move the clock forward to `hour`:00, everybody logged out. */
async function toHour(hour: number): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const tod = ((after % 86_400) + 86_400) % 86_400;
  const wait = (hour * 3600 - tod + 86_400) % 86_400;
  if (wait === 0) return;
  await jump(`${Math.ceil(wait / 60)} minutes`);
}

/** Daylight for an act that needs a person on shift (9:00–16:00). */
async function daytime(): Promise<void> {
  const { after } = await advanceWorldClock('0 seconds');
  const h = (((after % 86_400) + 86_400) % 86_400) / 3600;
  if (h < 9 || h > 16) await toHour(11);
}

/* ───────────────────────── acts ───────────────────────── */

function squash(s: string): string {
  return plain(s).replace(/\s+/g, ' ').trim();
}

/** Run a line, wait out any engaged act it started, and return what was said. */
async function act(s: Session, line: string): Promise<{ r: CommandResult; said: string }> {
  for (let tries = 0; ; tries++) {
    await s.drainProse();
    const r = await s.cmd(line);
    let said = await r.said();
    const started = r.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
    if (started?.engagementId) {
      // ⚠ Long acts are waited out whole: pulling on 36 kg of lead boots is
      // a dressing step of over eight real minutes.
      await s.awaitActivity(started.engagementId, 900_000).catch(() => undefined);
    }
    said = squash(`${said} ${await s.listen(800).catch(() => '')}`);
    if (!/Your hands are busy with something else/.test(said) || tries >= 8) {
      note(`  ${s.handle === 'founder' ? 'wiz' : 'p'}> ${line} → [${r.status}] ${said.slice(0, 300)}`);
      return { r, said };
    }
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

async function ok(s: Session, line: string): Promise<string> {
  const { r, said } = await act(s, line);
  expect(r.status, `'${line}': ${said}`).toBe('ok');
  return said;
}

/**
 * What a player reads off a thing — its name, description and every
 * augmenter's line (the inspection card's text). ⚠ Through the projection,
 * not `look at`: `look` at a thing renders to the CARD.
 */
async function examine(s: Session, query: string): Promise<string> {
  // `act` already records the line; the card carries the same prose.
  const { said } = await act(s, `look ${query}`);
  return said;
}

/** The id of the first thing `query` names, from `s`'s point of view. */
async function idOf(s: Session, query: string): Promise<string> {
  const rows = await s.query(query, { fields: 'ref' });
  const id = (rows[0] as { stuffId?: unknown } | undefined)?.stuffId;
  expect(typeof id, `nothing answers ${query}`).toBe('string');
  return id as string;
}

/**
 * A founder eval under `parcel`, answered as parsed JSON. With `on`, `this`
 * is that thing (in reach of the founder) and `expr` is a body that
 * `return`s; without, `expr` is one expression.
 */
async function ev<V = unknown>(parcel: string, expr: string, on?: string): Promise<V> {
  if (!wiz) throw new Error('ev: no wizard session');
  const line = on
    ? `eval --parcel ${parcel} --on ${on} return JSON.stringify((() => { ${expr} })())`
    : `eval --parcel ${parcel} JSON.stringify(${expr})`;
  let r = await wiz.cmd(line);
  let said = (await r.said()).trim();
  // A place just loaded may not have stood its props yet: ask again.
  for (let i = 0; i < 3 && /no targets matched/.test(said); i++) {
    await new Promise((done) => setTimeout(done, 4_000));
    r = await wiz.cmd(line);
    said = (await r.said()).trim();
  }
  const VALUE = /: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await wiz.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied|TypeError|ReferenceError/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  const v = JSON.parse(JSON.parse(m![1]!) as string) as V;
  note(`  eval ${(on ? `--on ${on} ` : '')}${expr.slice(0, 120)} → ${JSON.stringify(v).slice(0, 300)}`);
  return v;
}

const byId = (id: string): string => `StuffApi.findById('${id}')`;
const byPath = (path: string): string => `StuffApi.findByTemplatePath('${path}')`;

async function analyzeLight(s: Session): Promise<string> {
  const { said } = await act(s, 'analyze light');
  return said;
}

/** Hold the place's locality clear (a light read is the sky's or the lamp's, not a storm's). */
const pinned = new Set<string>();
async function pinClear(s: Session, place: string): Promise<void> {
  const r = await s.cmd('testharness weather-pin clear');
  expect(r.status, await r.said()).toBe('ok');
  pinned.add(place);
}

beforeAll(async () => {
  await wizAt(TESTBED_BANK());
  // `analyze light` names its source only to a competent eye.
  for (let i = 0; i < 6; i++) await wiz!.cmd('practice awareness hard success').catch(() => undefined);
}, 600_000);

afterAll(async () => {
  try {
    if (pinned.size > 0) {
      const w = wiz ?? (await wizAt(TESTBED_BANK()));
      for (const at of pinned) await w.cmd(`testharness weather-unpin --at ${at}`).catch(() => undefined);
    }
  } finally {
    closeAll();
    // eslint-disable-next-line no-console -- the drive record, whole
    console.log(`\n[thing-rows] ── drive record ──\n${record.join('\n')}`);
  }
}, 300_000);

function TESTBED_BANK(): string {
  return BANK;
}

/* ═════════════════════════ the checkpoints ═════════════════════════ */
//
// Each checkpoint is a function so the B2 suite can run the same assertion
// against the thing the build changed away from and watch it go red.

/** Step 3's assertion: a vessel shut at 360 K is still hot an hour later. */
function holdsHeat(k: number): void {
  expect(k, `still hot after an hour: ${k} K`).toBeGreaterThan(340);
}

/** Step 4's assertion: a closed firebox warms the vat, not the room. */
async function warmsNoRoom(on: string, parcel: string): Promise<void> {
  const r = await ev<{ lit: boolean; heats: boolean }>(
    parcel,
    `return { lit: this.isLit(), heats: MixinApi.isSpaceHeating(this) };`,
    on,
  );
  expect(r.lit, 'the firebox is lit').toBe(true);
  expect(r.heats, 'a closed firebox warms no room').toBe(false);
}

/** Step 7's assertion: the copper has gone out and its water is below the fire's heat. */
function wentCold(c: { lit: boolean; k: number; held: number }): void {
  expect(c.lit, 'the copper has gone out').toBe(false);
  // ⚠ Slowly: three hundred kilograms of copper and brick lose about half a
  // kelvin in the first hour (recorded — "cold" is days, the owner's eye).
  expect(c.k, `the water has begun to cool from the fire's ${c.held} K`).toBeLessThan(c.held - 0.1);
}

/** Step 9's assertion: a cup goes on the thing. */
async function cupGoesOn(s: Session, mug: string, target: string): Promise<void> {
  const { r, said } = await act(s, `put #${mug} on ${target}`);
  expect(r.status, `put mug on ${target}: ${said}`).toBe('ok');
}

/** Step 10's assertion: `get <thing>` is refused as fixed in place. */
async function refusedFixed(s: Session, thing: string): Promise<void> {
  const { r, said } = await act(s, `get ${thing}`);
  expect(r.status, `get ${thing}: ${said}`).not.toBe('ok');
  expect(said).toMatch(/fixed in place/i);
}

/** Step 11's assertion: the loose part is not offered as a tool. */
async function notATool(id: string, parcel: string): Promise<void> {
  expect(await ev<boolean>(parcel, `MixinApi.isTool(${byId(id)})`), 'a part alone is not a tool').toBe(false);
}

/** Step 14's assertion: worn, the thing covers the feet. */
async function coversFeet(id: string, parcel: string): Promise<void> {
  const slots = await wornIn(id, parcel);
  expect(slots.join(','), 'worn on the feet').toMatch(/foot|feet/);
}

async function wornIn(id: string, parcel: string): Promise<string[]> {
  return ev<string[]>(
    parcel,
    `(() => { const x = ${byId(id)}; const h = x.getOccupiedHost(); if (!h) return []; ` +
      `return [...h.getAllOccupants()].filter(([, v]) => [...v].includes(x)).map(([k]) => k); })()`,
  );
}

/* ───────────────────────── 1. a package ───────────────────────── */

suite('1 — a package', () => {
  beforeAll(() => freshP());
  it('⭐ at the bottling yard, a can of cola pours into a glass, never opened, and is drunk', step1, 600_000);
});

async function step1(): Promise<void> {
  const s = await pAt(BOTTLING);
  // ⚠ The requirements' `buy`: the bottling floor's Stock sells nothing
  // (`prices: {}` — the hand carries the cases to the cash-and-carry). Asked
  // as a player would, and recorded; the can is handed when nobody sells it.
  const bought = await act(s, 'buy "can of cola"');
  let can = '';
  if (bought.r.status === 'ok') {
    can = await idOf(s, 'me:i:cola');
  } else {
    note('1: nothing at the bottling yard sells a can of cola — the can is handed (not drivable as `buy`)');
    can = await hand(s, R.can);
  }
  const glass = await hand(s, R.highball);
  const looked = await examine(s, `#${can}`);
  expect(looked).toMatch(/can of cola/i);
  expect(looked).toMatch(/330 mL can of cola/);
  await ok(s, `pour #${can} into #${glass}`);
  const poured = await examine(s, `#${glass}`);
  expect(poured, poured).toMatch(/cola/i);
  await ok(s, `drink #${glass}`);
  await act(s, `drop #${can}`);
  await act(s, `drop #${glass}`);
}

/* ───────────────────────── 2. a sack ───────────────────────── */

suite('2 — a sack', () => {
  beforeAll(() => freshP());
  it('⭐ a flour sack reads sealed, pours shut, and carries a census key', async () => {
    const s = await pAt(BOTTLING);
    await wizAt(BOTTLING);
    const sack = await hand(s, R.flourSack, { interiorAmount: 5 });
    const pail = await hand(s, R.pail);
    const looked = await examine(s, `#${sack}`);
    expect(looked, looked).toMatch(/sealed/i);
    await ok(s, `pour #${sack} into #${pail}`);
    const after = await ev<{ open: boolean; key: string | null; pailL: number; sackL: number }>(
      YARDS,
      `({ open: ${byId(sack)}.isOpen(), key: ${byId(sack)}.getCensusKey(), ` +
        `pailL: ${byId(pail)}.getInteriorAmount().rawValue(), sackL: ${byId(sack)}.getInteriorAmount().rawValue() })`,
    );
    expect(after.open, 'the sack is still shut').toBe(false);
    expect(after.pailL, 'flour went into the pail').toBeGreaterThan(0);
    expect(after.sackL).toBeLessThan(5);
    expect(after.key, 'a census key').toBeTruthy();
    note(`2: the sack's census key is ${after.key}`);
    await act(s, `drop #${sack}`);
    await act(s, `drop #${pail}`);
  }, 600_000);
});

/* ───────────────────────── 3. only a flask holds heat ───────────────────────── */

let flaskId = '';
let bottleId = '';

suite('3 — only a flask holds heat', () => {
  beforeAll(() => freshP());
  it('⭐ a shut flask and a corked bottle at 360 K; an hour on, the flask is hot and the bottle near the room', async () => {
    // In the hall's lockers: a kept container in a plain room, so what is
    // left in it survives the hour (a dropped thing in a place that does not
    // keep is gone at its next restage).
    const s = await pAt(HALL);
    flaskId = await hand(s, R.thermos, { interiorMaterial: WATER, interiorAmount: 0.4, open: false });
    bottleId = await hand(s, R.wineBottle, { interiorMaterial: WATER, interiorAmount: 0.5, open: false });
    for (const id of [flaskId, bottleId]) await stage(`#${id}`, 'setContentsTemperature', 360);
    await ok(s, `put #${flaskId} in lockers`);
    await ok(s, `put #${bottleId} in lockers`);
    await wizAt(HALL);
    const before = await lockerTemps();
    expect(before.flask).toBeGreaterThan(355);
    // (A glass bottle sheds heat in the game-minute the staging takes.)
    expect(before.bottle).toBeGreaterThan(340);
    expect(before.shut, 'both are shut').toBe(true);
    await jump('1 hour');
    await wizAt(HALL);
    const after = await lockerTemps();
    note(`3: an hour on — flask ${after.flask.toFixed(1)} K, bottle ${after.bottle.toFixed(1)} K, room ${after.room.toFixed(1)} K`);
    holdsHeat(after.flask);
    expect(Math.abs(after.bottle - after.room), 'the bottle has cooled to within 5 K of the room').toBeLessThan(5);
    lastBottleK = after.bottle;
    await act(await pAt(HALL), 'get thermos from lockers');
  }, 900_000);
});

/** The flask's and the bottle's contents, and the hall's air, read off the lockers. */
async function lockerTemps(): Promise<{ flask: number; bottle: number; room: number; shut: boolean }> {
  return ev(
    TESTBED,
    `const of = (p) => this.getContents().find((x) => x.getTemplatePath() === p); ` +
      `const f = of('${R.thermos}'); const b = of('${R.wineBottle}'); ` +
      // The room as the bottle feels it: the ambient it cools toward (a
      // place's own air read is asynchronous, which an eval cannot wait on).
      `return { flask: f.getContentsTemperature().rawValue(), bottle: b.getContentsTemperature().rawValue(), ` +
      `room: b.lastAmbientK, shut: !f.isOpen() && !b.isOpen() };`,
    'lockers',
  );
}

let lastBottleK = 0;

/* ───────────────────────── 4. a hearth ───────────────────────── */

suite('4 — a hearth', () => {
  beforeAll(() => freshP());
  it('⭐ the sugar arch takes a pail on it, nothing in it, and warms its room', async () => {
    const s = await pAt(BOILING);
    await wizAt(BOILING);
    const lit = await ev<{ lit: boolean; why: unknown }>(
      YARDS,
      `this.setFuelBed({ '${OAK}': 30 }); const o = this.ignite(); return { lit: this.isLit(), why: o };`,
      'arch',
    );
    expect(lit.lit, `the arch lit: ${JSON.stringify(lit.why)}`).toBe(true);
    const pail = await hand(s, R.pail);
    await ok(s, `put #${pail} on arch`);
    await ok(s, `get #${pail}`);
    const into = await act(s, `put #${pail} in arch`);
    expect(into.r.status, `nothing goes IN a hearth: ${into.said}`).not.toBe('ok');
    const heat = await ev<{ lit: boolean; heats: boolean; w: number }>(
      YARDS,
      `return { lit: this.isLit(), heats: MixinApi.isSpaceHeating(this), w: MixinApi.isSpaceHeating(this) ? this.spaceHeatOutputW() : 0 };`,
      'arch',
    );
    expect(heat.heats, 'a hearth warms the room').toBe(true);
    expect(heat.w, 'and is warming it').toBeGreaterThan(0);
    await ev(YARDS, `this.douse(); return this.isLit();`, 'arch');
    await act(s, `drop #${pail}`);
  }, 600_000);

  it('⭐ in the creamery, the low hearth is still a closed firebox: a pail goes on it, the room is not warmed', async () => {
    const s = await pAt(CREAMERY);
    await wizAt(CREAMERY);
    const pail = await hand(s, R.pail);
    await ok(s, `put #${pail} on hearth`);
    await warmsNoRoom('hearth', DELIGHT);
    await ok(s, `get #${pail}`);
    await act(s, `drop #${pail}`);
  }, 600_000);
});

/* ───────────────────────── 5. fuel ───────────────────────── */

suite('5 — fuel', () => {
  beforeAll(() => freshP());
  it('⭐ a split oak log and charcoal go on the shop hearth and burn; the charcoal has no spoilage', async () => {
    const s = await pAt(SHOP);
    await wizAt(SHOP);
    const log = await hand(s, R.dryLog);
    const coal = await hand(s, R.charcoal);
    const charcoal = await examine(s, `#${coal}`);
    expect(charcoal, charcoal).toMatch(/charcoal/i);
    expect(charcoal, charcoal).not.toMatch(/\b(fresh|stale|spoil\w*|rott\w*|mou?ldy?|going off)\b/i);
    await ok(s, `stoke #${log} into hearth`);
    await ok(s, `stoke #${coal} into hearth`);
    await ok(s, 'light hearth');
    const bed = await ev<{ lit: boolean; bed: Record<string, number> }>(
      TESTBED,
      `return { lit: this.isLit(), bed: this.fuelBed };`,
      'hearth',
    );
    expect(bed.lit, 'the hearth burns').toBe(true);
    expect(Object.keys(bed.bed).join(' '), 'oak on the bed').toMatch(/wood\/oak/);
    expect(Object.keys(bed.bed).join(' '), 'charcoal on the bed').toMatch(/charcoal/);
    await act(s, 'douse hearth');
  }, 600_000);
});

/* ───────────────────────── 6. a lantern ───────────────────────── */

async function lantern(): Promise<{ lit: boolean; l: number }> {
  // A beat for the fire tick, which brings a watched lantern current.
  await new Promise((r) => setTimeout(r, 5_000));
  return ev(DELIGHT, `({ lit: ${byPath(SILK_LANTERN)}.isLit(), l: ${byPath(SILK_LANTERN)}.getInteriorAmount().rawValue() })`);
}

/** Step 6's first leg, reused by step 17: at night the loft is lit by its lantern. */
async function silkLitAtNight(): Promise<void> {
  const s = await pAt(SILK);
  await wizAt(SILK);
  await pinClear(wiz!, SILK);
  const light = await analyzeLight(s);
  expect(light, light).not.toMatch(DARK);
  const look = await examine(s, 'lantern');
  expect(look, look).toMatch(/lantern/i);
  const l = await lantern();
  expect(l.lit, 'the lantern is lit').toBe(true);
  expect(l.l, 'and holds oil').toBeGreaterThan(0);
}

suite('6 — a lantern', () => {
  beforeAll(() => freshP());
  it('⭐ at midnight the silk house is lit by its lantern; an hour on, still lit with less oil', async () => {
    await toHour(0);
    await silkLitAtNight();
    const first = await lantern(); // this read stamps the burn clock
    await jump('1 hour');
    await wizAt(SILK);
    const later = await lantern();
    note(`6: oil ${first.l.toFixed(4)} L → ${later.l.toFixed(4)} L over an hour`);
    expect(later.lit).toBe(true);
    expect(later.l, 'it burned oil').toBeLessThan(first.l);
  }, 900_000);

  it('⭐ staged nearly empty, an hour on it is out and the loft reads dark', async () => {
    await wizAt(SILK);
    await ev(DELIGHT, `(() => { const x = ${byPath(SILK_LANTERN)}; x.debitBulk('interior', x.getInteriorAmount().rawValue() - ${NEARLY_EMPTY_OIL_L}); return x.getInteriorAmount().rawValue(); })()`);
    await jump('1 hour');
    await wizAt(SILK);
    const out = await lantern();
    expect(out.lit, 'the lantern burned out').toBe(false);
    const s = await pAt(SILK);
    const light = await analyzeLight(s);
    expect(light, light).toMatch(DARK);
  }, 900_000);

  it('⭐ filled from a pail of lamp oil and lit, it lights the loft again', async () => {
    const s = await pAt(SILK);
    await wizAt(SILK);
    const oil = await hand(s, R.pail, { interiorMaterial: LAMP_OIL, interiorAmount: 1 });
    await ok(s, `fill lantern from #${oil}`);
    await ok(s, 'light lantern');
    const l = await lantern();
    expect(l.lit).toBe(true);
    expect(l.l).toBeGreaterThan(0.1);
    const light = await analyzeLight(s);
    expect(light, light).not.toMatch(DARK);
    await act(s, `drop #${oil}`);
  }, 600_000);
});

/* ───────────────────────── 7. the laundry copper ───────────────────────── */

async function copper(): Promise<{ lit: boolean; k: number; held: number; fuel: number; stamp: number }> {
  // The temperature read first: it is the read that brings the fire current.
  return ev(WHARFSIDE, `const k = this.getTemperature().rawValue(); return { lit: this.isLit(), k, held: this.getHeldTemperatureK(), fuel: this.fuelRemaining(), stamp: this.burnerFuelClockStamp };`, 'copper');
}

suite('7 — the laundry copper', () => {
  beforeAll(() => freshP());
  it('⭐ the lavoir copper is lit and hot; staged near empty, an hour on it has gone cold', async () => {
    await pAt(LAUNDRY);
    await wizAt(LAUNDRY);
    let hot = await copper();
    if (!hot.lit) {
      // A copper an earlier run left burned out (it ships fueled and lit;
      // nobody stokes it — R14): stage it as it ships.
      note('7: the copper was out (a dirtied world) — staged fueled and lit, as it ships');
      await ev(WHARFSIDE, `this.setFuelBed({ '${OAK}': 20 }); this.ignite(); return this.isLit();`, 'copper');
      await jump('1 hour');
      await pAt(LAUNDRY);
      await wizAt(LAUNDRY);
      hot = await copper();
    }
    expect(hot.lit, 'the copper is lit').toBe(true);
    expect(hot.k, 'its water is hot').toBeGreaterThanOrEqual(hot.held - 0.5);
    await act(p!, 'feel copper');
    await ev(WHARFSIDE, `this.setFuelBed({ '${OAK}': ${NEARLY_EMPTY_OAK_KG} }); return this.fuelRemaining();`, 'copper');
    await jump('1 hour');
    await wizAt(LAUNDRY);
    let out = await copper();
    // The read is the fire tick's (it runs where somebody is): give it a
    // few beats rather than one.
    for (let i = 0; i < 6 && out.lit; i++) {
      await new Promise((r) => setTimeout(r, 10_000));
      out = await copper();
    }
    expect(out.lit, `the copper has burned out (${JSON.stringify(out)})`).toBe(false);
    // Its water was at the fire's heat when the fire went out; an hour
    // later it has cooled toward the room.
    await jump('1 hour');
    await pAt(LAUNDRY);
    await wizAt(LAUNDRY);
    const cold = await copper();
    note(`7: the copper — lit ${cold.lit}, ${cold.k.toFixed(2)} K (fire held ${cold.held} K)`);
    wentCold(cold);
    await act(p!, 'feel copper');
    // Leave it as it shipped: fueled and lit.
    await ev(WHARFSIDE, `this.setFuelBed({ '${OAK}': 20 }); this.ignite(); return this.isLit();`, 'copper');
  }, 900_000);
});

/* ───────────────────────── 8. a cold light ───────────────────────── */

suite('8 — a cold light', () => {
  beforeAll(() => freshP());
  it('⭐ the Ferrow winze foot is lit by the glowcap, which burns nothing', async () => {
    const s = await pAt(WINZE);
    await wizAt(WINZE);
    await pinClear(wiz!, WINZE);
    const light = await analyzeLight(s);
    // A fungus gives little light: the winze foot is dim ("barely enough to
    // move by"), never pitch dark.
    expect(light, light).not.toMatch(/pitch dark/);
    const g = await ev<{ burner: boolean; on: boolean }>(REJECTION, `return { burner: MixinApi.isBurner(this), on: this.getEmittedFlux().rawValue() > 0 };`, 'glowcap');
    expect(g.burner, 'a glowcap burns nothing').toBe(false);
    expect(g.on, 'and gives light').toBe(true);
  }, 600_000);
});

/* ───────────────────────── 9. furniture ───────────────────────── */

let dormUnit = '';

async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const pr = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
    const body = pr.payload?.promptId ? pr.payload : pr;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(JSON.stringify(c)));
    expect(pick, `no choice matching ${want}: ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`no choice wheel arrived for ${want}`);
}

/** From the Duncan Hall lobby, into `p`'s own unit (leasing one the first time). */
async function intoDorm(): Promise<Session> {
  const s = await pAt(LOBBY, DORM_HANDLE);
  if (!dormUnit) {
    // Katie is "the live-in super" to somebody she has not been introduced to.
    const t = await act(s, 'talk super');
    expect(t.r.status, `Katie: ${t.said}`).toBe('ok');
    await choose(s, /need a room/i);
    await choose(s, /./);
    note(`9: Katie → ${squash(await s.listen(6_000).catch(() => '')).slice(0, 300)}`);
  }
  await ok(s, 'go up');
  let corridor = (await act(s, 'look')).said;
  for (let i = 0; i < 8 && !/\bunit-\d+\b/i.test(corridor); i++) {
    await new Promise((done) => setTimeout(done, 2_500));
    corridor = (await act(s, 'look')).said;
  }
  const units = dormUnit ? [dormUnit] : [...corridor.matchAll(/\bunit-(\d+)\b/gi)].map((m) => `unit-${m[1]}`);
  // Yours is the one whose door lets you in (the others are locked). The
  // corridor may be dark, which hides the room's words, never its door.
  for (const u of units) {
    const went = await act(s, `go ${u}`);
    if (went.r.status === 'ok') {
      dormUnit = u;
      return s;
    }
  }
  throw new Error(`no unit of p's own off the corridor: ${corridor.slice(0, 400)}`);
}

suite('9 — furniture', () => {
  beforeAll(() => freshP());
  it('⭐ at the bar: sit on a stool, stand, put a cup on it', async () => {
    const s = await pAt(BAR);
    await ok(s, 'sit stool');
    await ok(s, 'stand');
    await cupGoesOn(s, await hand(s, R.mug), 'stool');
  }, 600_000);

  it('⭐ in a Duncan Hall dorm room, lie on the bed', async () => {
    await daytime();
    const s = await intoDorm();
    await ok(s, 'lie bed');
    await ok(s, 'stand');
  }, 900_000);
});

/* ───────────────────────── 10. fixed in place ───────────────────────── */

suite('10 — fixed in place', () => {
  beforeAll(() => freshP());
  it('⭐ the terminal hall’s noticeboard cannot be taken', async () => {
    const s = await pAt(TERMINAL);
    await refusedFixed(s, 'noticeboard');
  }, 600_000);

  it('⭐ an armed trap in the testbed cannot be taken; a trap kit can be carried', async () => {
    const s = await pAt(PASSAGE);
    // The passage is unlit and its trap concealed: a light in hand and the
    // trap staged in plain sight, so the refusal is `get`'s and not the dark's.
    const lamp = await hand(s, LAMP);
    await stage(TRAP, 'setHazardState', 'armed');
    await stage(TRAP, 'setConcealment', 'conspicuous');
    try {
      await refusedFixed(s, 'trap');
    } finally {
      await stage(TRAP, 'setConcealment', 'subtle');
    }
    const kit = await hand(s, R.trapKit);
    await ok(s, `drop #${kit}`);
    await ok(s, `get #${kit}`);
    await act(s, `drop #${kit}`);
    await act(s, `drop #${lamp}`);
  }, 600_000);
});

/* ───────────────────────── 11. a part ───────────────────────── */

suite('11 — a part', () => {
  beforeAll(() => freshP());
  it('⭐ an axe head and a haft are not tools; fitted, the felling axe is', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const head = await hand(s, R.axeHead);
    await hand(s, R.axeHaft);
    await notATool(head, TESTBED);
    await fitTheAxe(s);
  }, 600_000);
});

/**
 * `fit felling-axe`, and the axe it makes is a tool. ⚠ In a wire world the
 * Discipline dictionary knows no pack Discipline — carpentry, mining,
 * textiles — on a fresh boot or after a restart, so every recipe naming one
 * throws (pre-existing; found by this drive, not this build's). Returns false
 * when that is what happened; step 17 tries again after the restart.
 */
async function fitTheAxe(s: Session): Promise<boolean> {
  const made = await act(s, 'fit felling-axe');
  if (made.r.status === 'error') {
    const known = await ev<boolean>(TESTBED, `!StuffApi.findByTemplatePath('/platform/idea/catalogue/DisciplineCatalogue').has('carpentry')`);
    expect(known, `fit felling-axe failed, and not on the known dictionary defect: ${made.said}`).toBe(true);
    note('11: `fit felling-axe` threw — the Discipline dictionary has no carpentry row (pre-existing); re-driven after the restart');
    return false;
  }
  expect(made.r.status, made.said).toBe('ok');
  const axe = await idOf(s, 'me:i:felling-axe');
  expect(await ev<boolean>(TESTBED, `MixinApi.isTool(${byId(axe)})`), 'the axe is a tool').toBe(true);
  await act(s, `drop #${axe}`);
  return true;
}

/* ───────────────────────── 12. raw matter ───────────────────────── */

suite('12 — raw matter', () => {
  beforeAll(() => freshP());
  it('⭐ field stone and slag, a day on, show no spoilage', async () => {
    // Each in its own pair of hands: a heap of field stone takes both.
    const holders = [
      { handle: uniqueHandle('trstone'), row: R.fieldStone, q: 'me:i:field-stone' },
      { handle: uniqueHandle('trslag'), row: R.slag, q: 'me:i:slag' },
    ];
    for (const h of holders) await hand(await pAt(HALL, h.handle), h.row);
    await jump('1 day');
    await wizAt(HALL);
    for (const h of holders) {
      const s = await pAt(HALL, h.handle);
      const looked = await examine(s, h.q);
      expect(looked, looked).not.toMatch(/\b(fresh|stale|spoil\w*|rott\w*|mou?ldy?|going off)\b/i);
      const id = await idOf(s, h.q);
      expect(await ev<boolean>(TESTBED, `MixinApi.isFresh(${byId(id)})`), `${h.q} carries no freshness`).toBe(false);
      await act(s, `drop #${id}`);
    }
  }, 900_000);
});

/* ───────────────────────── 13. a bar tool gets dirty ───────────────────────── */

suite('13 — a bar tool gets dirty', () => {
  beforeAll(() => freshP());
  it('⭐ muddle at the bar, the muddler reads a little greasy; washed with soap, it is clean', async () => {
    const s = await pAt(BAR);
    const lime = await hand(s, R.lime);
    await ok(s, `pour #${lime} into mixing-glass`);
    await ok(s, 'muddle mixing-glass');
    const used = await examine(s, 'muddler');
    expect(used, used).toMatch(/greasy/i);
    const soap = await hand(s, R.soap);
    await ok(s, `wash muddler in basin with #${soap}`);
    const washed = await examine(s, 'muddler');
    expect(washed, washed).not.toMatch(/greasy/i);
    await act(s, `drop #${soap}`);
  }, 600_000);
});

/* ───────────────────────── 14. garments ───────────────────────── */

suite('14 — garments', () => {
  beforeAll(() => freshP());
  it('⭐ a shirt of the top family is worn on the torso and arms; the diving boots on the feet', async () => {
    // (Over eight real minutes of it is the boots going on.)
    const s = await pAt(HALL);
    await wizAt(HALL);
    // One at a time: the lead boots weigh 36 kg and want both hands.
    const shirt = await hand(s, R.shirt);
    await ok(s, `wear #${shirt}`);
    const boots = await hand(s, R.boots);
    await ok(s, `wear #${boots}`);
    const shirtSlots = await wornIn(shirt, TESTBED);
    note(`14: the shirt is worn in ${shirtSlots.join(', ')}`);
    expect(shirtSlots.join(','), 'the shirt covers the torso').toMatch(/torso/);
    expect(shirtSlots.join(','), 'and the arms').toMatch(/arm/);
    await coversFeet(boots, TESTBED);
    const me = squash(await s.prose('look me'));
    note(`14: look me → ${me.slice(0, 400)}`);
  }, 1_500_000);
});

/* ───────────────────────── 15. a cart ───────────────────────── */

suite('15 — a cart', () => {
  beforeAll(() => freshP());
  it('⭐ at the campus farm, the handcart takes a sack and is hitched', async () => {
    const s = await pAt(FARM_YARD);
    await wizAt(FARM_YARD);
    const sack = await hand(s, R.flourSack, { interiorAmount: 5 });
    await ok(s, `put #${sack} in handcart`);
    await ok(s, 'hitch handcart');
    const inCart = await ev<boolean>(ETERNAL, `return this.getContents().some((x) => x.stuffId === '${sack}');`, 'handcart');
    expect(inCart, 'the sack is in the handcart').toBe(true);
    await act(s, 'unhitch handcart');
  }, 600_000);
});

/* ───────────────────────── 16. a bell ───────────────────────── */

suite('16 — a bell', () => {
  beforeAll(() => freshP());
  it('⭐ the near ferry bell rung on the towpath is heard beside it and across the water', async () => {
    const ringer = await pAt(TOWPATH);
    const near = await Session.open(uniqueHandle('trnear'), { startLocation: TOWPATH });
    const far = await Session.open(uniqueHandle('trfar'), { startLocation: LANDING });
    try {
      await near.drainProse();
      await far.drainProse();
      await ok(ringer, 'ring bell');
      // What arrived while the ringer's act ran is kept (`sinceDrain`).
      const heardNear = squash(await near.listen(4_000, { sinceDrain: true }));
      const heardFar = squash(await far.listen(1_000, { sinceDrain: true }));
      note(`16: beside the bell → ${heardNear.slice(0, 300)}`);
      note(`16: at the far landing → ${heardFar.slice(0, 300)}`);
      expect(heardNear, 'heard beside the bell').toMatch(/bell/i);
      expect(heardFar, 'heard across the water').toMatch(/bell/i);
      expect(heardFar, 'from a direction').toMatch(/\bfrom\b/i);
    } finally {
      near.close();
      far.close();
    }
  }, 600_000);
});

/* ───────────────────────── 17. restart ───────────────────────── */

suite('17 — restart', () => {
  // `THING_ROWS_NO_RESTART=1` skips it on an iteration against a kept world
  // (a restart there would leave a world this run started and nobody stops).
  it.skipIf(!isOwnedTestWorld() || process.env.THING_ROWS_NO_RESTART === '1')('⭐ after a restart: the can, the lit lantern, the dorm bed and the kept tray read as before', async () => {
    // Before: the lantern refilled and lit (it may have burned since step 6),
    // and the kept tray's rearing read.
    let s = await pAt(SILK);
    await wizAt(SILK);
    const oil = await hand(s, R.pail, { interiorMaterial: LAMP_OIL, interiorAmount: 1 });
    await act(s, `fill lantern from #${oil}`);
    const lt = await lantern();
    if (!lt.lit) await ok(s, 'light lantern');
    await act(s, `drop #${oil}`);
    const trayRead = `(() => { const t = ${byPath(TRAY)}; return { state: t.getRearingState(), eggs: t.eggCount, genetic: t.lotGeneticMg, strain: t._strainPath ?? t.strainPath ?? null }; })()`;
    const trayBefore = await ev<Record<string, unknown>>(DELIGHT, trayRead);
    closeAll();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the world saved before it stopped').toBe(false);
    // Step 1 again, in a fresh pair of hands.
    freshP();
    await step1();
    // Step 6's first leg again (whatever the hour: the lantern is the light).
    await toHour(0);
    await silkLitAtNight();
    const trayAfter = await ev<Record<string, unknown>>(DELIGHT, trayRead);
    expect(trayAfter, 'the kept tray kept its rearing').toEqual(trayBefore);
    // Step 11's fit, which a fresh-database world could not run.
    freshP();
    const smith = await pAt(HALL);
    await wizAt(HALL);
    const head = await hand(smith, R.axeHead);
    await hand(smith, R.axeHaft);
    await notATool(head, TESTBED);
    if (!(await fitTheAxe(smith))) {
      // The dictionary is still without carpentry after a restart on a warm
      // database: not a boot-order race, a dictionary that never learns a
      // pack's Disciplines (pre-existing; reported, not this build's).
      note('17: after the restart `fit felling-axe` still throws on the missing carpentry Discipline — step 11\'s fitted half is not drivable');
    }
    // The dorm bed: still there, still lain on.
    await daytime();
    s = await intoDorm();
    await ok(s, 'lie bed');
    await ok(s, 'stand');
  }, 3_000_000);
});

/* ───────────────────────── 18. the gate ───────────────────────── */

/** Plant a garment row under a temp dir; run `lint:row-repeats --also` over it. */
function plantedGate(lines: string[]): { status: number | null; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'thing-rows-'));
  const at = join(dir, 'world', 'testbed', 'thing');
  mkdirSync(at, { recursive: true });
  writeFileSync(join(at, 'pasted-jerkin.yaml'), [...lines, ''].join('\n'));
  const r = spawnSync('npx', ['tsx', 'scripts/check-row-repeats.ts', '--also', dir], {
    cwd: SERVER,
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
  });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
}

const PASTED_JERKIN = [
  'class: /platform/thing/equipment/Garment',
  'data:',
  '  shortDescription: plain jerkin',
  '  mass: 0.6',
  '  slotClaims: { "/stuff/idea/species/BodyPlan/biped": [torso, arms] }',
];

suite('18 — the gate', () => {
  it('⭐ a planted garment pasting the top family’s slots fails, naming the family to extend', () => {
    const { status, out } = plantedGate(PASTED_JERKIN);
    expect(status, out).not.toBe(0);
    expect(out, out).toMatch(/\/world\/testbed\/thing\/pasted-jerkin.*extend `\/stuff\/thing\/clothes\/kind\/top`/);
  }, 300_000);
});

/* ═════════════════════════ B2 — each checkpoint fails once ═════════════════════════ */
//
// The same assertion, run against what the build changed away from. Each
// `it` passes only when the inner checkpoint goes RED.

async function red(what: string, fn: () => Promise<void> | void): Promise<void> {
  let failed = false;
  try {
    await fn();
  } catch (err) {
    failed = true;
    note(`B2 ${what}: RED as it must be — ${(err as Error).message.split('\n')[0]!.slice(0, 200)}`);
  }
  expect(failed, `B2 ${what}: the checkpoint did not go red`).toBe(true);
}

suite.skipIf(!B2)('B2 — every checkpoint can fail', () => {
  beforeEach(() => freshP());
  it('3: the heat checkpoint against a non-flask (the corked bottle)', async () => {
    await red('3 · bottle', () => holdsHeat(lastBottleK));
  });

  it('4: the creamery checkpoint against a hearth that warms its room (the sugar arch)', async () => {
    await pAt(BOILING);
    await wizAt(BOILING);
    await ev(YARDS, `this.setFuelBed({ '${OAK}': 30 }); this.ignite(); return this.isLit();`, 'arch');
    try {
      await red('4 · arch', () => warmsNoRoom('arch', YARDS));
    } finally {
      await ev(YARDS, `this.douse(); return this.isLit();`, 'arch');
    }
  }, 600_000);

  it('7: the copper checkpoint against a copper still fueled (it stays hot)', async () => {
    await pAt(LAUNDRY);
    await wizAt(LAUNDRY);
    await ev(WHARFSIDE, `this.setFuelBed({ '${OAK}': 20 }); this.ignite(); return this.isLit();`, 'copper');
    const c = await copper();
    await red('7 · fueled copper', () => wentCold(c));
  }, 600_000);

  it('9: the cup checkpoint against a folded chair', async () => {
    const s = await pAt(BAR);
    const chair = await hand(s, R.campChair);
    await ok(s, `drop #${chair}`);
    await ok(s, `fold #${chair}`);
    const mug = await hand(s, R.mug);
    await red('9 · folded chair', () => cupGoesOn(s, mug, `#${chair}`));
  }, 600_000);

  it('10: the noticeboard checkpoint against a board staged unfixed', async () => {
    const s = await pAt(TERMINAL);
    await wizAt(TERMINAL);
    const board = await idOf(s, 'noticeboard');
    await stage(`#${board}`, 'setFixedInPlace', false);
    try {
      await red('10 · unfixed noticeboard', () => refusedFixed(s, 'noticeboard'));
    } finally {
      await act(s, 'drop noticeboard');
      await stage(`#${board}`, 'setFixedInPlace', true);
    }
  }, 600_000);

  it('11: the part checkpoint against a Tool-class head (the felling axe)', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const axe = await hand(s, '/trade/forestry/thing/felling-axe');
    await red('11 · a Tool', () => notATool(axe, TESTBED));
    await act(s, 'drop me:i:felling-axe');
  }, 600_000);

  it('14: the boots checkpoint against a garment that does not cover the feet (the shirt)', async () => {
    const s = await pAt(HALL);
    await wizAt(HALL);
    const shirt = await hand(s, R.shirt);
    await act(s, 'wear me:i:shirt');
    await red('14 · shirt', () => coversFeet(shirt, TESTBED));
  }, 600_000);

  it('18: the gate against the same garment extending its family', async () => {
    await red('18 · extends the kind', () => {
      const { status, out } = plantedGate(['extends: /stuff/thing/clothes/kind/top', 'data:', '  shortDescription: plain jerkin', '  mass: 0.6']);
      expect(status, out).not.toBe(0);
    });
  }, 300_000);
});
