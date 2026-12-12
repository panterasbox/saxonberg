/**
 * ⭐⭐ The power-utility drive — the exit criterion for the power-utility build
 * (the requirements' 22 blocking steps plus the tenant step, MR !773; the model
 * is docs/subsystems/energy.md).
 *
 * Tests build state; this USES it. Terminus's grid is one model now: sources
 * that report watts (the aqueduct house, the up-country intertie), a feeder
 * that carries load against supply, Terminus Power's rate that follows the
 * marginal source, a meter per premises (`power` — Terminus Power's app, free
 * on the Exchange, which everyone here installs first and which reads your
 * meter from anywhere: owner ruling 2026-12-03), shedding by consent first,
 * and a bill across a pen at midnight. Steps 1–20 and 22 stand in Terminus,
 * because the city's grid IS the subject (the feeder rows, the utility, the
 * general store's appliances); step 21 stands in the scaffold's power lane
 * (`/world/testbed/place/lane`, the `testbed-line`), which carries the three
 * source kinds Terminus has none of. Both live in one owned test world, so the
 * file is one drive. The D21 step (a tenant's `power` in a Duncan Hall dorm
 * room and a Seznick flat) closes it.
 *
 * ⭐ Figures in the transcript are illustrative; this asserts RELATIONS where
 * they are (0.15 vs 0.20, kWh per line summing to the total, a bill priced
 * between two rates, a credit at the rate in force) and the wording verbatim
 * where it is not.
 *
 * ⚠ Staging (plan D19):
 *  - the flow pin — `WatercourseCatalogue.setFlowPin('cold-fell:cascade', m³/s)`
 *    through the stage route, then the grid's `invalidateCache` (water cannot
 *    import energy): the grid recompiles, re-reads its sources and re-plans. ⭐ Pinned to an ordinary flow FIRST: in game months 9–11
 *    the dam makes ~0 and the intertie carries the city at 0.20, so steps 1–7
 *    would read whatever month the clock is in. Lowered for step 8.
 *  - the intertie — `Intertie.setContractedW(w)` (it tells the grid itself).
 *    ⭐ The shortfalls of steps 10, 11, 15 and 16 are SEARCHED, not computed:
 *    the feeder's carrying line rounds to 0.1 kW and the cold room's duty
 *    moves, so the drive narrows the contract until the outcome the step needs
 *    holds (the store's posted loads shed and nothing whole; the store shed
 *    whole) — the step's assertions then read that outcome.
 *  - a title — `Session.open(handle, {parcels})`; money — a founder's recorded
 *    `reserve override` at the Terminus branch (the account must be at a
 *    branch the holder can read a statement at); emptying an account — `bank
 *    transfer` of its whole zorkmids to a second character.
 *  - the converter — `ManaConverter.setFedTauPerHour` + the grid's
 *    `invalidateCache`; night — the clock; a calm — `pinWeather('fog')`.
 *
 * ⚠ The world is cold since cast-in-winter: a body online through a long jump
 * freezes, so every jump past a few hours signs the drive's people out first
 * (`away`), and since sleep an offline body comes back asleep — each `wake`s.
 *
 * Run: `WIRE_BOOT=1 pnpm -C packages/wire wire power-utility.dirty` (owned
 * world — the clock, the stage route and the restart need it).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  stage,
  advanceWorldClock,
  advanceLiving,
  worldClockNow,
  nourish,
  arrive,
  pinWeather,
  unpinWeather,
  restartWorld,
  isOwnedTestWorld,
  type SessionOptions,
} from '../src/harness';

export const DIRTY_REASON =
  'grants the general store and the realty office (and the testbed cottage and clinic) to test ' +
  'players — a transferred title is a sold parcel, so the terminus pack records a conflict and ' +
  'skips its rows there on every later reconcile (skip-sold); posts power bills, a demand-response ' +
  'credit and arrears to the ledger and to Terminus Power\'s book; leases a Duncan Hall dorm room ' +
  'and a Seznick flat; and moves the clock through about eight game days';

declareFile({
  file: 'power-utility.dirty.wire.test.ts',
  packs: [
    'platform',
    'world-seed',
    'terminus',
    'energy',
    'water',
    'arcana',
    'trade-shopkeeping',
    'eternal-university',
    'residence',
    'test-fixtures',
    'exchange',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where ───────────────────────────────────────────────────────────────────
const STORE = '/world/terminus/city/general-store/shop-floor';
const STORE_EXTENT = '/world/terminus/city/general-store';
const REALTY = '/world/terminus/city/realty/office';
const REALTY_EXTENT = '/world/terminus/city/realty';
const WARD = '/world/terminus/city/infirmary/ward';
const AVENUE = '/world/terminus/city/counting-houses/avenue-block';
const YARDS = '/world/terminus/city/goods-yards/yard';
const CROSSING = '/world/terminus/city/university-avenue/place/crossing';
/** A street on no meter: Delight Road's parcel names no feeder. */
const ROADSIDE = '/world/terminus/country/delight-road/crossroads';
const BANKING_HALL = '/world/terminus/city/counting-houses/banking-hall';
const SEZNICK_LOBBY = '/world/terminus/city/mayfield-row/seznick-house/lobby';
const DORM_LOBBY = '/world/terminus/eternal/duncan-hall/place/lobby';
const CITY = '/world/terminus';
// the test world's power lane (W5)
const LANE = '/world/testbed/place/lane';
const MARKET = '/world/testbed/place/market';
const COTTAGE = '/world/testbed/place/cottage';
const CLINIC = '/world/testbed/place/clinic';
const COTTAGE_CONVERTER = '/world/testbed/thing/mana-converter/cottage-converter';

// ── what is staged ──────────────────────────────────────────────────────────
const INTERTIE = '/world/terminus/city/goods-yards/thing/intertie';
const WATERCOURSES = '/system/water/idea/WatercourseCatalogue';
const GRID = '/system/energy/idea/GridCatalogue';
const CASCADE = 'cold-fell:cascade';
/** The intertie's row: 250 kW. */
const CONTRACT_W = 250_000;
/** m³/s at the cascade — the dam carries the city with room to spare (~0.5 MW). */
const ORDINARY_FLOW = 1.0;
/** m³/s — a dry week: the dam makes a few tens of kW against the city's load. */
const DRY_FLOW = 0.06;

const OWNED = isOwnedTestWorld();
const DAY = 86_400;

// ── the people ──────────────────────────────────────────────────────────────

interface Person {
  handle: string;
  s: Session;
  /** Login options other than where — re-sent on every return (a title kept is kept). */
  opts: Omit<SessionOptions, 'startLocation'>;
}

const cast: Person[] = [];
const log = (label: string, text: string): void =>
  console.info(`[power drive] ${label}: ${text.slice(0, 1200)}`);
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Prose as read: MML stripped, runs of spaces collapsed (`plain`), lines kept. */
const text = (s: string): string => plain(s).replace(/[ \t]+$/gm, '');

async function say(p: Person, cmd: string): Promise<string> {
  return text(await (await p.s.cmd(cmd)).said());
}

/** A command that must be refused: its status, then its words. */
async function refused(p: Person, cmd: string): Promise<string> {
  const r = await p.s.cmd(cmd);
  const said = text(await r.said());
  expect(r.status, `'${cmd}' should be refused: ${said}`).not.toBe('ok');
  return said;
}

async function enter(
  tag: string,
  where: string,
  opts: Omit<SessionOptions, 'startLocation'> = {},
): Promise<Person> {
  const handle = uniqueHandle(`pu-${tag}`);
  const s = await Session.open(handle, { ...opts, startLocation: where });
  await s.drainProse();
  const p = { handle, s, opts };
  cast.push(p);
  return p;
}

/** Come back as a returning player: wherever the body stands, fed, awake. */
async function reopen(p: Person, where?: string): Promise<void> {
  p.s = await Session.open(p.handle, where ? { ...p.opts, startLocation: where } : p.opts);
  await p.s.drainProse();
  await nourish(p.s).catch(() => undefined);
  // ⭐ Since sleep an offline body sleeps through its absence (a no-op awake).
  await p.s.cmd('wake');
  await p.s.drainProse();
}

/** Move a person: sign out, and log back in at `where` (a login re-homes). */
async function rehome(p: Person, where: string): Promise<void> {
  if (p.s.isOpen()) p.s.close();
  await pause(3_000);
  await reopen(p, where);
}

/**
 * ⭐ A long jump with everybody signed out (cast-in-winter: an online body
 * freezes). ⚠ `close()` only sends the frame — wait for the sign-out to land
 * before the jump, or the body leaves after it (the sleep drive's lesson).
 */
async function away(jump: () => Promise<unknown>): Promise<void> {
  const open = cast.filter((p) => p.s.isOpen());
  for (const p of open) p.s.close();
  await pause(8_000);
  await jump();
  for (const p of open) await reopen(p);
}

// ── the clock ───────────────────────────────────────────────────────────────

async function secondOfDay(): Promise<number> {
  const now = await worldClockNow();
  return ((now % DAY) + DAY) % DAY;
}

/** To the next `fromH`–`toH` window (a jump of under a day — lighting, not span). */
async function toHour(fromH: number, toH: number): Promise<void> {
  const tod = await secondOfDay();
  if (tod >= fromH * 3600 && tod < toH * 3600) return;
  const wait = (((fromH * 3600 - tod) % DAY) + DAY) % DAY + 120;
  await advanceWorldClock(`${Math.min(DAY, Math.ceil(wait))} seconds`);
}

/** Just past the next midnight — the settle (a jump of at most a day). */
async function pastMidnight(): Promise<void> {
  const tod = await secondOfDay();
  await advanceWorldClock(`${Math.min(DAY, Math.ceil(DAY - tod + 120))} seconds`);
  // The settle posts on the scheduler as the jump drains; let it land.
  await pause(4_000);
}

// ── staging ─────────────────────────────────────────────────────────────────

async function pinFlow(m3s: number | null): Promise<void> {
  await stage(WATERCOURSES, 'setFlowPin', CASCADE, m3s);
  await stage(GRID, 'invalidateCache');
}

async function contract(w: number): Promise<void> {
  await stage(INTERTIE, 'setContractedW', Math.max(0, Math.round(w)));
  // The tie tells the grid itself (a source event); the dispatch and its
  // lines ride the refresh — give them a beat.
  await pause(2_500);
}

// ── reading ─────────────────────────────────────────────────────────────────

/** *The feeder is carrying 41 kW: 30 from the aqueduct house, 11 from the up-country intertie.* */
function carrying(reading: string): { total: number; dam: number; tie: number } | null {
  const m = /The feeder is carrying ([\d.]+) kW(?:: ([^\n]+?))?\.\s*$/m.exec(reading);
  if (!m) return null;
  const parts = new Map<string, number>();
  for (const part of (m[2] ?? '').split(', ')) {
    const pm = /^([\d.]+) from (.+)$/.exec(part.trim());
    if (pm) parts.set(pm[2]!, Number(pm[1]));
  }
  return {
    total: Number(m[1]),
    dam: parts.get('the aqueduct house') ?? 0,
    tie: parts.get('the up-country intertie') ?? 0,
  };
}

/** The pole's two source lines. */
function sources(reading: string): { damKW: number; tieContractKW: number; tieKW: number } | null {
  const dam = /the aqueduct house, making (?:([\d.]+) kW|nothing) \(it supplies first, at 0\.03 zorkmids a kWh\);/.exec(
    reading,
  );
  const tie = /the up-country intertie, contracted for ([\d.]+) kW and carrying (?:([\d.]+) kW|none) \(0\.08 zorkmids a kWh\)\./.exec(
    reading,
  );
  if (!dam || !tie) return null;
  return { damKW: Number(dam[1] ?? 0), tieContractKW: Number(tie[1]), tieKW: Number(tie[2] ?? 0) };
}

interface MeterLine {
  label: string;
  shed: boolean;
  draw?: string;
  kWh?: number;
  cost?: number;
}
interface Meter {
  raw: string;
  header: string;
  drawing: string | null;
  kWh: number | null;
  cost: number | null;
  lines: MeterLine[];
}

/** `power`, parsed. Every appliance line is indented; the header and the day are not. */
function meter(raw: string): Meter {
  const rows = raw.split('\n').filter((l) => l.trim() !== '');
  const header = rows[0]?.trim() ?? '';
  const day = /Drawing ([\d.]+ k?W|nothing) now; ([\d.]+) kWh today(?:, (?:worth )?([\d.]+) zorkmids)?\./.exec(raw);
  const lines: MeterLine[] = [];
  for (const row of rows) {
    if (!/^\s/.test(row)) continue;
    const shed = /^\s+(.+?)\s+off \(shed(?: by [^)]+)?\)\s*$/.exec(row);
    if (shed) {
      lines.push({ label: shed[1]!, shed: true });
      continue;
    }
    const m = /^\s+(.+?)\s+([\d.]+ k?W)\s+([\d.]+) kWh(?:\s+([\d.]+))?\s*$/.exec(row);
    if (m) lines.push({ label: m[1]!, shed: false, draw: m[2]!, kWh: Number(m[3]), cost: m[4] === undefined ? undefined : Number(m[4]) });
  }
  return {
    raw,
    header,
    drawing: day?.[1] ?? null,
    kWh: day ? Number(day[2]) : null,
    cost: day?.[3] === undefined ? null : Number(day[3]),
    lines,
  };
}

function lineOf(m: Meter, label: string): MeterLine {
  const line = m.lines.find((l) => l.label === label);
  expect(line, `'${label}' on the meter:\n${m.raw}`).toBeDefined();
  return line!;
}

interface StatementLine {
  sign: '+' | '-';
  amount: string;
  memo: string;
}

/**
 * `bank statement`: *  -2.06 zorkmids  Terminus Power: 12.4 kWh at the general store  (balance 117.94 zorkmids)*
 * ⚠ NEWEST FIRST — the latest line is `[0]` (step 9 of the seventh run read step 7's bill as its own).
 */
function statement(raw: string): StatementLine[] {
  const out: StatementLine[] = [];
  for (const m of raw.matchAll(/^\s*([+-])(\d+(?:\.\d+)?) zorkmids\s+(.+?)\s+\(balance -?[\d.]+ zorkmids\)\s*$/gm)) {
    out.push({ sign: m[1] as '+' | '-', amount: m[2]!, memo: m[3]!.trim() });
  }
  return out;
}

const BILL = /^Terminus Power: ([\d.]+) kWh at the general store$/;
const CREDIT = /^Terminus Power: demand response, ([\d.]+) kWh shed at the general store$/;
const ARREARS_PAID = /^Terminus Power: arrears paid for the general store$/;

// ── the cast and the book ───────────────────────────────────────────────────

/** The store's holder — the test player granted the general store. */
let holder: Person;
/** A second player: no title at the store; holds the realty office (nothing runs there). */
let visitor: Person;
/** A member of the city's committee — reads the city-held infirmary's meter and Terminus Power's book. */
let op: Person;

/** How many power bill lines the holder's statement shows now. */
async function statementOf(p: Person): Promise<StatementLine[]> {
  const raw = await say(p, 'bank statement 60');
  log(`${p.handle} statement`, raw.slice(-1500));
  return statement(raw);
}

/** Fund `p`'s account at the Terminus branch (the founder's recorded override). */
async function fund(p: Person, units: number): Promise<void> {
  const gov = await Session.open('founder', { startLocation: BANKING_HALL });
  try {
    const said = text(await (await gov.cmd(`reserve override ${units} to ${p.handle} "wire: power-utility drive"`)).said());
    expect(said, `the override: ${said}`).toMatch(/mints/i);
  } finally {
    gov.close();
  }
}

/**
 * ⭐ STAGED, not played (owner ruling 2026-12-03): empty `p`'s account to
 * the last whole zorkmid by the founder's recorded `reserve retire` — the
 * twin of the override that funds it. These steps check arrears, not how a
 * player spends money. (The seventh run tried a cash withdrawal — the
 * Terminus till could not pay 8 z — and a `bank transfer`, which finds no
 * payee in a banking hall that reads blinding.) What is left is a fraction
 * of a zorkmid, under a day's bill.
 */
async function emptyAccount(p: Person): Promise<void> {
  const bal = /Your balance is (-?[\d.]+) zorkmids?\./.exec(await say(p, 'bank'));
  expect(bal, 'a balance to empty').toBeTruthy();
  const whole = Math.floor(Number(bal![1]));
  if (whole > 0) {
    const gov = await Session.open('founder', { startLocation: BANKING_HALL });
    try {
      const said = text(await (await gov.cmd(`reserve retire ${whole} from ${p.handle} "wire: power-utility drive"`)).said());
      expect(said, `the retirement: ${said}`).toMatch(/retires/i);
    } finally {
      gov.close();
    }
  }
  const left = Number(/Your balance is (-?[\d.]+)/.exec(await say(p, 'bank'))?.[1] ?? NaN);
  expect(left, 'under a zorkmid left').toBeLessThan(1);
}

/** Terminus Power's row — its house is the utility's operating account. */
const UTILITY = '/world/terminus/idea/grid/terminus-power';

/**
 * ⭐ Staged: Terminus Power's operating account funded by the founder's
 * recorded override, so a dry week's import has money to drain (its only
 * billed customer is the store; the city's own premises are one pen).
 */
async function fundUtility(units: number): Promise<void> {
  const gov = await Session.open('founder', { startLocation: BANKING_HALL });
  try {
    const said = text(await (await gov.cmd(`reserve override ${units} to ${UTILITY} "wire: power-utility drive"`)).said());
    expect(said, `the override: ${said}`).toMatch(/mints/i);
  } finally {
    gov.close();
  }
}

/**
 * Terminus Power's book, as the city's committee reads it (`house book`),
 * standing at the up-country intertie — the utility's own fixture, so the
 * house the seat keeps HERE is Terminus Power. ⚠ Read from the infirmary
 * ward, `house book` answers the infirmary's house (its wages in arrears):
 * a house is resolved from the room you stand in (the first drive's
 * finding). The reader goes back to the ward after.
 */
async function utilityBook(): Promise<string> {
  await rehome(op, YARDS);
  const said = await say(op, 'house book');
  log('house book', said);
  await rehome(op, WARD);
  if (/You don't keep any house here/.test(said)) {
    throw new Error(
      "house book: the committee seat over /world/terminus resolves no house at the intertie — " +
        'Terminus Power cannot be read by a player. Staging gap (see the drive header).',
    );
  }
  return said;
}

/**
 * ⭐ `power` is Terminus Power's app (owner ruling 2026-12-03): free on the
 * Exchange, installed like any app — installing is buying, and at 0 it costs
 * nothing. Everyone who reads a meter here installs it first.
 */
async function installPower(p: Person): Promise<void> {
  expect(await say(p, 'apps install terminus-power')).toMatch(/You install Terminus Power — free\./);
}

/** Listen for what the store's occupants are told (the shed lines are said, not answered). */
async function heard(p: Person, ms = 3_000): Promise<string> {
  return text(await p.s.listen(ms, { sinceDrain: true }));
}

// ── setup ───────────────────────────────────────────────────────────────────

beforeAll(async () => {
  if (!OWNED) return;
  // ⭐ An ordinary flow before anything is read: the month must not decide steps 1–7.
  await pinFlow(ORDINARY_FLOW);
  await stage(INTERTIE, 'setContractedW', CONTRACT_W);
  await toHour(10, 14);
  // Accounts at the Terminus branch (the holder reads its statement there).
  holder = await enter('holder', BANKING_HALL);
  visitor = await enter('visitor', BANKING_HALL);
  for (const p of [holder, visitor]) expect(await say(p, 'bank open')).toMatch(/account/i);
  // ⭐ A small purse: the bills are a few zorkmids a day, and emptying it
  // is a cash withdrawal the till must cover (steps 16 and 20).
  await fund(holder, 10);
  await fund(visitor, 5);
  op = await enter('op', WARD, { committees: [CITY] });
  await installPower(op);
}, 900_000);

afterAll(async () => {
  if (OWNED) {
    await stage(WATERCOURSES, 'setFlowPin', CASCADE, null).catch(() => undefined);
    await stage(GRID, 'invalidateCache').catch(() => undefined);
    await stage(INTERTIE, 'setContractedW', CONTRACT_W).catch(() => undefined);
    await unpinWeather(LANE).catch(() => undefined);
  }
  for (const p of cast) p.s.close();
});

// ════════════════════════════════════════════════════════════════════════════

suite.skipIf(!OWNED)('the power utility — the blocking drive (Terminus)', () => {
  /** Step 1's load, read again by step 2. */
  let load1 = 0;

  // instant · player
  it('step 1 — the infirmary reads the feeder: its load, the dam carrying it, the rate 0.15', async () => {
    const grid = await say(op, 'analyze grid');
    log('1 infirmary analyze grid', grid);
    expect(grid).toMatch(/^This is an electric locality\.$/m);
    expect(grid).toMatch(/^The infirmary is an? [a-z]+ premises on terminus-main:avenue, and the line is live\.$/m);
    const c = carrying(grid);
    expect(c, 'the carrying line').not.toBeNull();
    // The dam alone carries it at an ordinary flow: the whole load from it.
    expect(c!.total).toBeGreaterThan(0);
    expect(c!.dam).toBe(c!.total);
    expect(c!.tie).toBe(0);
    expect(grid).toMatch(/^The rate now is 0\.15\.$/m);
    load1 = c!.total;
  });

  // instant · player
  it('step 2 — the avenue pole traces both sources: the dam making real kW at 0.03, the intertie idle at 0.08', async () => {
    await rehome(visitor, AVENUE);
    const pole = await say(visitor, 'analyze grid pole');
    log('2 pole', pole);
    expect(pole).toMatch(/^The line runs clear back to its sources:$/m);
    const src = sources(pole);
    expect(src, 'both source lines').not.toBeNull();
    // Real kW at today's (pinned) flow — and more than the city asks.
    expect(src!.damKW).toBeGreaterThan(load1);
    expect(src!.tieContractKW).toBe(250);
    expect(src!.tieKW).toBe(0);
    expect(pole).toMatch(/the up-country intertie, contracted for 250 kW and carrying none \(0\.08 zorkmids a kWh\)\./);
    expect(pole).toMatch(/^The rate now is 0\.15\.$/m);
    expect(pole).toMatch(/^the line: terminus-main:bank → terminus-main:square → terminus-main:avenue/m);
  });

  // instant · player (+ a jump to night: lighting, not span)
  it('step 3 — the goods yards: the intertie reads its contract and price; the yard by day and at night', async () => {
    await rehome(visitor, YARDS);
    const tie = await say(visitor, 'analyze power intertie');
    log('3 intertie', tie);
    expect(tie).toMatch(/^The up-country intertie: contracted for 250 kW, carrying 0 kW now\.$/m);
    expect(tie).toMatch(/^Power through it is bought at 0\.08 zorkmids a kWh, and the money leaves the realm\.$/m);
    // By day: the fixture is seen in its place.
    const day = await say(visitor, 'look');
    log('3 yard by day', day);
    expect(day).toMatch(/goods yards/i);
    expect(day).toMatch(/intertie/i);
    // At night: lit, or honestly dark — never a fixture seen in the dark.
    await away(() => toHour(0, 4));
    const night = await say(visitor, 'look');
    log('3 yard at night', night);
    if (!/intertie/i.test(night)) expect(night).toMatch(/dark/i);
    else expect(night).not.toMatch(/pitch dark|too dark to see/i);
  }, 600_000);

  // instant · staged
  it("step 4 — granted the general store, its holder installs Terminus Power's app and reads the meter: the rate, the draw, each appliance — from inside and from the street; nobody else can", async () => {
    holder.opts = { parcels: [STORE_EXTENT] };
    await rehome(holder, STORE);
    await rehome(visitor, STORE);
    // ⭐ No app, no verb: the platform's own answer for an app's verb you don't run.
    expect(await refused(holder, 'power')).toMatch(
      /^Terminus Power isn't on your line — `apps install terminus-power` puts it there\.$/m,
    );
    await installPower(holder);
    await installPower(visitor);
    const m = meter(await say(holder, 'power'));
    log('4 power', m.raw);
    expect(m.header).toBe('The general store · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh');
    expect(m.raw).toMatch(/^Drawing [\d.]+ k?W now; [\d.]+ kWh today, [\d.]+ zorkmids\.$/m);
    expect(lineOf(m, 'the cold room').shed).toBe(false);
    // The shop floor's own lights, three fittings' worth at 180 W: one meter line, the lights (W10).
    expect(lineOf(m, 'the lights').draw).toBe('180 W');
    expect(lineOf(m, 'the charger').draw).toMatch(/^\d+ W$/);
    expect(m.raw).toMatch(/^No posted order\.\s+Not enrolled in Terminus Power's demand response\.$/m);
    // Someone who doesn't hold it (and holds no meter of their own).
    expect(await refused(visitor, 'power')).toMatch(/^This isn't your meter\.$/m);
    // Outside any premises on a meter, holding none.
    await rehome(visitor, ROADSIDE);
    expect(await refused(visitor, 'power')).toMatch(/^There's no meter here\.$/m);
    // ⭐ From anywhere: the holder, out in the street, reads the one meter they hold.
    await rehome(holder, ROADSIDE);
    const away = meter(await say(holder, 'power'));
    log('4 power from the street', away.raw);
    expect(away.header).toBe('The general store · commercial · terminus-main:avenue · the rate now is 0.15 zorkmids a kWh');
    expect(lineOf(away, 'the lights').draw).toBe('180 W');
    await rehome(holder, STORE);
  }, 300_000);

  // instant · player
  it('step 5 — the holder posts an order (lights, charger), a bad word is refused by name, and enrolls', async () => {
    expect(await say(holder, 'power order lights 1')).toMatch(/^The lights are first in your order\.$/m);
    expect(await say(holder, 'power order charger 2')).toMatch(
      /^The charger is second in your order: 1 the lights · 2 the charger\.$/m,
    );
    expect(await say(holder, 'power order')).toMatch(/^1 the lights · 2 the charger$/m);
    expect(await refused(holder, 'power order freezer 1')).toMatch(/^There's no appliance here called "freezer"\.$/m);
    expect(await refused(holder, 'power order lights 9')).toMatch(
      /^There are only 2 places in your order; put the lights at 1 to 3\.$/m,
    );
    expect(await refused(holder, 'power order lights first')).toMatch(/^Give a place as a number, or "off"\.$/m);
    expect(await say(holder, 'power enroll')).toMatch(
      /^The general store is enrolled in Terminus Power's demand response\. When the feeder runs short, it may switch off your posted loads, first choices first, and credits each kWh at the rate then in force\.$/m,
    );
    expect(await refused(holder, 'power enroll')).toMatch(/^The general store is already enrolled\.$/m);
    const m = meter(await say(holder, 'power'));
    expect(m.raw).toMatch(/^1 the lights · 2 the charger\.\s+Enrolled in Terminus Power's demand response\.$/m);
  });

  // short · player
  it("step 6 — six hours on: each appliance's kWh and cost sum to the premises' day; a premises with nothing running reads 0", async () => {
    await away(() => advanceWorldClock('6 hours'));
    const m = meter(await say(holder, 'power'));
    log('6 power', m.raw);
    expect(m.kWh).not.toBeNull();
    expect(m.cost).not.toBeNull();
    const priced = m.lines.filter((l) => !l.shed);
    expect(priced.length).toBe(3);
    const kWhSum = priced.reduce((a, l) => a + (l.kWh ?? 0), 0);
    const costSum = priced.reduce((a, l) => a + (l.cost ?? 0), 0);
    expect(m.kWh!).toBeGreaterThan(0);
    // Each line rounds once: the parts sum to the whole within their rounding.
    expect(Math.abs(kWhSum - m.kWh!)).toBeLessThanOrEqual(0.05 * priced.length + 0.05);
    expect(Math.abs(costSum - m.cost!)).toBeLessThanOrEqual(0.01 * priced.length + 0.01);
    // One rate all day so far: each line's cost is its kWh at 0.15.
    for (const l of priced) expect(Math.abs((l.cost ?? 0) - (l.kWh ?? 0) * 0.15)).toBeLessThanOrEqual(0.05 * 0.15 + 0.011);
    // The realty office: a premises on the avenue with nothing running —
    // granted only now, so step 4's visitor held no meter of their own.
    visitor.opts = { parcels: [REALTY_EXTENT] };
    await rehome(visitor, REALTY);
    const empty = await say(visitor, 'power');
    log('6 realty power', empty);
    expect(empty).toMatch(/Drawing (0 W|nothing)\b/);
    expect(empty).toMatch(/\b0(\.0)? kWh today/);
  }, 600_000);

  /** The step-7 bill, for step 9's comparison. */
  let firstBill: { amount: number; kWh: number } | null = null;

  // short · player
  it("step 7 — past midnight: the holder's statement shows the bill in hundredths; the city-held infirmary posts nothing; the book shows the takings", async () => {
    // Before the settle: the infirmary drew today, and is marked not billed.
    const ward = await say(op, 'power');
    log('7 infirmary power', ward);
    expect(ward).toMatch(/^The infirmary · [a-z]+ · terminus-main:avenue · the rate now is 0\.15 zorkmids a kWh \(not billed: one pen with Terminus Power\)$/m);
    expect(ward).toMatch(/^Drawing [\d.]+ k?W now; ([\d.]+) kWh today, worth [\d.]+ zorkmids\.$/m);
    expect(Number(/; ([\d.]+) kWh today/.exec(ward)?.[1] ?? 0)).toBeGreaterThan(0);

    await rehome(holder, BANKING_HALL);
    const before = (await statementOf(holder)).filter((l) => BILL.test(l.memo)).length;
    await away(pastMidnight);
    const lines = await statementOf(holder);
    const bills = lines.filter((l) => BILL.test(l.memo));
    expect(bills.length, 'one new power line').toBe(before + 1);
    const bill = bills[0]!;
    expect(bill.sign).toBe('-');
    // Hundredths: a fraction shows two places, a whole amount none.
    expect(bill.amount).toMatch(/^\d+(\.\d\d)?$/);
    const kWh = Number(BILL.exec(bill.memo)![1]);
    expect(kWh).toBeGreaterThan(0);
    expect(Math.abs(Number(bill.amount) - kWh * 0.15)).toBeLessThanOrEqual(0.05 * 0.15 + 0.011);
    firstBill = { amount: Number(bill.amount), kWh };

    const book = await utilityBook();
    const taking = /^\s*\+\s*([\d.]+)\s+power: ([\d.]+) kWh at the general store$/m.exec(book);
    expect(taking, 'the takings line').toBeTruthy();
    expect(Number(taking![1])).toBe(Number(bill.amount));
    expect(Number(taking![2])).toBe(kWh);
    // One pen: the infirmary drew and nothing posted for it.
    expect(book).not.toMatch(/kWh at the infirmary/);
  }, 600_000);

  // staged (+ six hours at the ordinary flow: the day must hold two rates)
  it('step 8 — a dry week: the dam falls below the load, the intertie carries the difference, the rate is 0.20', async () => {
    // Six hours at 0.15 first, so step 9's day is priced at two rates.
    await away(() => advanceWorldClock('6 hours'));
    await fundUtility(500);
    await pinFlow(DRY_FLOW);
    await rehome(holder, STORE);
    await rehome(visitor, AVENUE);
    const grid = await say(visitor, 'analyze grid');
    log('8 avenue analyze grid', grid);
    const c = carrying(grid);
    expect(c).not.toBeNull();
    expect(c!.tie).toBeGreaterThan(0);
    expect(c!.dam).toBeLessThan(c!.total);
    expect(grid).toMatch(/^The rate now is 0\.20, while the (up-country )?intertie is supplying\.$/m);
    const pole = await say(visitor, 'analyze grid pole');
    log('8 pole', pole);
    const src = sources(pole);
    expect(src).not.toBeNull();
    expect(src!.tieKW).toBeGreaterThan(0);
    expect(src!.damKW).toBeLessThan(c!.total);
    // The tie carries the difference.
    expect(Math.abs(src!.damKW + src!.tieKW - c!.total)).toBeLessThanOrEqual(0.2);
    expect(pole).toMatch(/^The rate now is 0\.20\b/m);
  }, 600_000);

  // short · player
  it("step 9 — after midnight: the bill prices each kWh at the rate when drawn; the book shows the import; the dam was not paid", async () => {
    await rehome(holder, BANKING_HALL);
    const founder = await Session.open('founder', { startLocation: BANKING_HALL });
    const supplyBefore = text(await (await founder.cmd('reserve supply')).said());
    founder.close();
    await away(pastMidnight);
    const bills = (await statementOf(holder)).filter((l) => BILL.test(l.memo));
    const bill = bills[0]!;
    const kWh = Number(BILL.exec(bill.memo)![1]);
    const perKWh = Number(bill.amount) / kWh;
    log('9 bill', `${bill.amount} for ${kWh} kWh = ${perKWh.toFixed(4)} a kWh (step 7: ${JSON.stringify(firstBill)})`);
    // Six hours at 0.15, eighteen at 0.20: strictly between the two.
    expect(perKWh).toBeGreaterThan(0.155);
    expect(perKWh).toBeLessThan(0.198);

    const book = await utilityBook();
    const imported = /^\s*-\s*([\d.]+)\s+power: ([\d.]+) kWh imported through the up-country intertie$/m.exec(book);
    expect(imported, 'the import line').toBeTruthy();
    const importMinor = Math.round(Number(imported![1]) * 100);
    expect(Math.abs(Number(imported![1]) - Number(imported![2]) * 0.08)).toBeLessThanOrEqual(0.011);
    // One pen: nothing moved between the dam and the utility.
    expect(book).not.toMatch(/kWh from the aqueduct house/);

    // The central bank received it: the money left the economy, and the ledger still balances.
    const gov = await Session.open('founder', { startLocation: BANKING_HALL });
    const supplyAfter = text(await (await gov.cmd('reserve supply')).said());
    gov.close();
    log('9 supply', `${supplyBefore}\n---\n${supplyAfter}`);
    // ⭐ The central bank received it: the money supply fell by exactly the
    // import (the drain to the sink). ⚠ Not `reconciliation: balanced` — in
    // a living world the bottom-up count reads OUT OF BALANCE before any
    // import (run 9: accounts 1100 z over supply), which is not this step's.
    const supplyOf = (t: string): number => Math.round(Number(/Money supply \(zorkmids\): ([\d.]+)/.exec(t)?.[1] ?? NaN) * 100);
    expect(supplyOf(supplyBefore) - supplyOf(supplyAfter)).toBe(importMinor);
  }, 600_000);

  /** The contract that left the feeder short by less than the store's posted loads. */
  let shortW = 0;

  // staged (+ two game hours held short, so the credit is a real figure)
  it("step 10 — short by a little: the store's lights are shed by Terminus Power; nothing is shed whole", async () => {
    await rehome(holder, STORE);
    await rehome(visitor, SEZNICK_LOBBY);
    const base = carrying(await say(holder, 'analyze grid'));
    expect(base, 'the feeder reading before the limit').not.toBeNull();
    // Short by ~100 W: less than the lights' 180 W. Search the contract
    // until exactly the posted first choice is off (the reading rounds to 0.1 kW).
    let w = base!.tie * 1000 - 100;
    let told = '';
    let m: Meter | null = null;
    for (let i = 0; i < 10; i++) {
      await holder.s.drainProse();
      await contract(w);
      told += `\n${await heard(holder)}`;
      m = meter(await say(holder, 'power'));
      const lights = m.lines.find((l) => l.label === 'the lights');
      const charger = m.lines.find((l) => l.label === 'the charger');
      const whole = /shed by Terminus Power: the feeder is short/.test(m.header);
      if (lights?.shed && !charger?.shed && !whole) break;
      w += lights?.shed ? 40 : -60;
    }
    shortW = w;
    log('10 power', m!.raw);
    log('10 heard', told);
    expect(told).toMatch(/The lights go out\./);
    expect(m!.header).toMatch(/^The general store · the rate now is 0\.20 · the feeder is short, and your posted loads are being shed:$/);
    expect(m!.raw).toMatch(/^\s+the lights\s+off \(shed by Terminus Power\)$/m);
    expect(lineOf(m!, 'the charger').shed).toBe(false);
    const grid = await say(holder, 'analyze grid');
    expect(grid).toMatch(/^This premises is partly shed: Terminus Power has switched off its posted loads while the feeder is short\.$/m);
    expect(grid).not.toMatch(/^This premises is shed:/m);
    // An unenrolled premises keeps its lights: Seznick House's lobby lights, and the infirmary.
    const lobby = await say(visitor, 'analyze grid');
    expect(lobby).not.toMatch(/This premises is (partly )?shed/);
    expect(lobby).toMatch(/and the line is live\./);
    expect(await say(visitor, 'look light')).toMatch(/The lights are on\./);
    expect(await say(op, 'analyze grid')).not.toMatch(/This premises is (partly )?shed/);
    // Held short two game hours (the holder is indoors and fed): the shed kWh
    // become a real credit at step 14.
    await advanceLiving('2 hours', [holder.s, visitor.s, op.s]);
  }, 900_000);

  // staged
  it('step 11 — short by more than the posted loads: the store is shed whole (dark, and analyze grid says so); the infirmary, named last, stays lit', async () => {
    // ⚠ UNDRIVEN as specified (drive record): the requirements name an
    // UNENROLLED commercial premises shed whole, the biggest draw first.
    // Terminus has one drawing commercial premises besides the infirmary
    // (named last) — the store, enrolled here — and with its lights shed
    // and its cold room idle it asks nothing, so nothing is shed (the
    // seventh run narrowed the tie to nothing). The counting-houses are on
    // no book (no appliance draws there). Proved instead by Dispatch.test
    // (biggest first within a class; the named premises last).
    let w = shortW - 400;
    let told = '';
    let whole = false;
    for (let i = 0; i < 60 && w > 0; i++) {
      await holder.s.drainProse();
      await contract(w);
      told += `\n${await heard(holder)}`;
      whole = /shed by Terminus Power: the feeder is short\. Drawing nothing\./.test(await say(holder, 'power'));
      if (whole) break;
      w -= i < 5 ? 300 : 1_000;
    }
    log('11 heard', told);
    log('11 contract', String(w));
    expect(whole, 'the store shed whole').toBe(true);
    expect(await say(holder, 'power')).toMatch(/^The general store · shed by Terminus Power: the feeder is short\. Drawing nothing\.$/m);
    expect(told).toMatch(/The lights go out\./);
    expect(await say(holder, 'look')).toMatch(/dark/i);
    const grid = await say(holder, 'analyze grid');
    log('11 store grid', grid);
    const shed = /^This premises is shed: the feeder is carrying ([\d.]+) kW against ([\d.]+) kW asked of it\.$/m.exec(grid);
    expect(shed, 'the shed line').toBeTruthy();
    expect(Number(shed![1])).toBeLessThan(Number(shed![2]));
    expect(grid).toMatch(/^It comes back when supply returns\.$/m);
    // Named last: lit while anything else is on.
    const ward = await say(op, 'analyze grid');
    expect(ward).not.toMatch(/This premises is (partly )?shed/);
    expect(ward).toMatch(/and the line is live\./);
  }, 900_000);

  // instant · staged
  it('step 12 — no supply at all: every premises on the feeder is dark, the infirmary included', async () => {
    await stage(WATERCOURSES, 'setFlowPin', CASCADE, 0);
    await stage(GRID, 'invalidateCache');
    await contract(0);
    const ward = await say(op, 'analyze grid');
    const store = await say(holder, 'analyze grid');
    log('12', `${ward}\n---\n${store}`);
    for (const g of [ward, store]) expect(g).toMatch(/and the line is dark\.|This premises is shed:/);
    // Nothing is immune: the infirmary, named last, is shed too. (Its ward's
    // `look` is not the reading — by day its windows light it.)
    expect(await say(op, 'power')).toMatch(/^The infirmary · shed by Terminus Power: the feeder is short\. Drawing nothing\.$/m);
    expect(await say(holder, 'power')).toMatch(/^The general store · shed by Terminus Power: the feeder is short\. Drawing nothing\.$/m);
  }, 300_000);

  // instant · staged
  it('step 13 — supply restored: everything returns, and the store is told its lights come back on', async () => {
    await holder.s.drainProse();
    await pinFlow(DRY_FLOW);
    await contract(CONTRACT_W);
    const told = await heard(holder, 5_000);
    log('13 heard', told);
    expect(told).toMatch(/The lights come back on\./);
    const m = meter(await say(holder, 'power'));
    expect(m.header).toBe('The general store · commercial · terminus-main:avenue · the rate now is 0.20 zorkmids a kWh');
    expect(lineOf(m, 'the lights').draw).toBe('180 W');
    const ward = await say(op, 'analyze grid');
    expect(ward).toMatch(/and the line is live\./);
    expect(ward).not.toMatch(/This premises is (partly )?shed/);
  }, 300_000);

  // short · player
  it("step 14 — after midnight: the statement credits the kWh shed, at the rate then in force", async () => {
    await rehome(holder, BANKING_HALL);
    await away(pastMidnight);
    const lines = await statementOf(holder);
    const credits = lines.filter((l) => CREDIT.test(l.memo));
    expect(credits.length, 'a demand-response credit line').toBeGreaterThan(0);
    const credit = credits[0]!;
    expect(credit.sign).toBe('+');
    const kWh = Number(CREDIT.exec(credit.memo)![1]);
    expect(kWh).toBeGreaterThan(0);
    // Shed while the intertie set the rate: 0.20 a kWh.
    expect(Math.abs(Number(credit.amount) - kWh * 0.2)).toBeLessThanOrEqual(0.05 * 0.2 + 0.011);
  }, 600_000);

  // instant · player + staged
  it("step 15 — withdrawn, the step-10 shortfall leaves the posted loads alone and sheds the store whole in its class", async () => {
    await rehome(holder, STORE);
    expect(await say(holder, 'power withdraw')).toMatch(
      /^The general store has left Terminus Power's demand response\. If the feeder is short, it is shed whole, in Terminus Power's order\.$/m,
    );
    const baseGrid = await say(holder, 'analyze grid');
    log('15 base', baseGrid);
    const base = carrying(baseGrid);
    expect(base).not.toBeNull();
    let w = base!.tie * 1000 - 100;
    let told = '';
    let whole = false;
    let last = '';
    for (let i = 0; i < 20 && w > 0; i++) {
      await holder.s.drainProse();
      await contract(w);
      told += `\n${await heard(holder)}`;
      last = await say(holder, 'power');
      whole = /shed by Terminus Power: the feeder is short/.test(last);
      if (whole) break;
      w -= 150;
    }
    log('15 heard', told);
    log('15 last power', `${w}\n${last}\n${await say(holder, 'analyze grid')}`);
    expect(whole, 'the store shed whole').toBe(true);
    // Shed whole, never line by line first: the premises' one line — and
    // since the shop's own lights are the line *the lights* (W10), the two
    // sentences read alike, so it is heard exactly once.
    expect(told.match(/The lights go out\./g) ?? []).toHaveLength(1);
    await holder.s.drainProse();
    await contract(CONTRACT_W);
    expect(await heard(holder, 5_000)).toMatch(/The lights come back on\./);
  }, 900_000);

  // staged (+ a midnight)
  it('step 16 — an empty account: nothing posts at midnight, power reports the arrears, and the store in arrears sheds first', async () => {
    await rehome(holder, BANKING_HALL);
    await emptyAccount(holder);
    const before = (await statementOf(holder)).length;
    await away(pastMidnight);
    const after = await statementOf(holder);
    expect(after.length, 'nothing posts').toBe(before);
    await rehome(holder, STORE);
    const owed = await say(holder, 'power');
    log('16 power', owed);
    expect(owed).toMatch(
      /^You owe Terminus Power [\d.]+ zorkmids?\. It is collected at the next midnight your account can cover it; until then the general store is shed first when the feeder is short\.$/m,
    );
    const book = await utilityBook();
    expect(book).toMatch(/^Receivables:$/m);
    expect(book).toMatch(/^\s+arrears: the general store, [\d.]+$/m);
    // Short by less than the store's draw: the store, in arrears, goes first and whole.
    const baseGrid = await say(holder, 'analyze grid');
    log('16 base', baseGrid);
    const base = carrying(baseGrid);
    expect(base).not.toBeNull();
    let w = base!.tie * 1000 - 100;
    let whole = false;
    let last = '';
    for (let i = 0; i < 20 && w > 0; i++) {
      await contract(w);
      last = await say(holder, 'power');
      whole = /shed by Terminus Power: the feeder is short/.test(last);
      if (whole) break;
      w -= 150;
    }
    log('16 last power', `${w}\n${last}\n${await say(holder, 'analyze grid')}`);
    expect(whole, 'the store in arrears shed whole').toBe(true);
    await contract(CONTRACT_W);
  }, 900_000);

  // short · staged
  it('step 17 — funded again: the arrears are collected at midnight and the power line says so', async () => {
    await rehome(holder, BANKING_HALL);
    await fund(holder, 5);
    await away(pastMidnight);
    const lines = await statementOf(holder);
    const paid = lines.filter((l) => ARREARS_PAID.test(l.memo));
    expect(paid.length, "'arrears paid' on the statement").toBeGreaterThan(0);
    expect(paid[0]!.sign).toBe('-');
    await rehome(holder, STORE);
    expect(await say(holder, 'power')).not.toMatch(/You owe Terminus Power/);
    // ⚠ "No longer first" has no second commercial premises with a draw on the
    // main to be measured against (the store is Terminus's only one) — the
    // arrears class is gone from `power`, which is the reading that remains.
  }, 600_000);

  // short · player
  it("step 18 — at dusk the street lights burn from the grid, and post nothing (one pen); nothing pays the general store for them", async () => {
    await away(() => toHour(22, 24));
    await rehome(visitor, CROSSING);
    const lamps = await say(visitor, 'look lamps');
    log('18 lamps', lamps);
    expect(lamps).toMatch(/The lamps are burning/);
    expect(lamps).toMatch(/grid/);
    // One pen: the city's streets post no lighting line on the utility's book,
    // and the old money leg no longer pays the general store.
    expect(await utilityBook()).not.toMatch(/power: street lighting/);
    await rehome(holder, BANKING_HALL);
    expect((await statementOf(holder)).some((l) => /light/i.test(l.memo))).toBe(false);
    await rehome(holder, STORE);
  }, 600_000);

  // instant · staged
  it('step 19 — the line severed at the avenue pole: the store draws nothing and its meter stops; spliced, it runs again', async () => {
    await rehome(visitor, AVENUE);
    const sever = await visitor.s.cmd('sever');
    expect(sever.status, text(await sever.said())).toBe('ok');
    const cut = meter(await say(holder, 'power'));
    log('19 cut', cut.raw);
    expect(cut.raw).toMatch(/Drawing (0 W|nothing)\b/);
    await advanceLiving('30 minutes', [holder.s, visitor.s, op.s]);
    const still = meter(await say(holder, 'power'));
    expect(still.kWh).toBe(cut.kWh);
    const splice = await visitor.s.cmd('splice');
    expect(splice.status, text(await splice.said())).toBe('ok');
    await advanceLiving('30 minutes', [holder.s, visitor.s, op.s]);
    const back = meter(await say(holder, 'power'));
    log('19 back', back.raw);
    expect(back.kWh!).toBeGreaterThan(still.kWh!);
    expect(back.raw).not.toMatch(/Drawing (0 W|nothing)\b/);
  }, 600_000);

  // restart
  it("step 20 — restart: the arrears, today's kWh per appliance, the order and enrollment, the intertie's contract and the feeder rows read back the same", async () => {
    // Arrears to read back: empty the account and cross a midnight.
    await rehome(holder, BANKING_HALL);
    await emptyAccount(holder);
    await away(pastMidnight);
    log('20 statement', (await statementOf(holder)).map((l) => `${l.sign}${l.amount} ${l.memo}`).join('\n'));
    await rehome(holder, STORE);
    await rehome(visitor, AVENUE);
    const before = meter(await say(holder, 'power'));
    log('20 power before', before.raw);
    const poleBefore = await say(visitor, 'analyze grid pole');
    const owedBefore = /You owe Terminus Power ([\d.]+) zorkmids?/.exec(before.raw)?.[1];
    expect(owedBefore, 'arrears before the restart').toBeTruthy();
    const footerBefore = /^1 the lights · 2 the charger\.\s+Not enrolled in Terminus Power's demand response\.$/m;
    expect(before.raw).toMatch(footerBefore);
    log('20 before', before.raw);

    for (const p of cast) p.s.close();
    await pause(8_000);
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save ran to completion').toBe(false);
    for (const p of [holder, visitor, op]) await reopen(p);

    const after = meter(await say(holder, 'power'));
    log('20 after', after.raw);
    expect(/You owe Terminus Power ([\d.]+) zorkmids?/.exec(after.raw)?.[1]).toBe(owedBefore);
    expect(after.raw).toMatch(footerBefore);
    for (const l of before.lines.filter((x) => !x.shed)) {
      const a = lineOf(after, l.label);
      // The clock ran on through the boot: never less than before.
      expect(a.kWh ?? 0).toBeGreaterThanOrEqual((l.kWh ?? 0) - 0.05);
    }
    await rehome(visitor, YARDS);
    expect(await say(visitor, 'analyze power intertie')).toMatch(/contracted for 250 kW/);
    await rehome(visitor, AVENUE);
    const poleAfter = await say(visitor, 'analyze grid pole');
    log('20 pole', `${poleBefore}\n---\n${poleAfter}`);
    expect(sources(poleAfter), 'the feeder rows: both sources, under the city').not.toBeNull();
    expect(poleAfter).toMatch(/^the line: terminus-main:bank → terminus-main:square → terminus-main:avenue/m);
    // A restart drops the staged flow (a runtime pin): pin it again for what follows.
    await pinFlow(ORDINARY_FLOW);
  }, 2_400_000);
});

// ════════════════════════════════════════════════════════════════════════════

suite.skipIf(!OWNED)('the power utility — step 21 (the test world)', () => {
  let laner: Person;
  let cottager: Person;
  let clinician: Person;

  beforeAll(async () => {
    await away(() => toHour(0, 4));
    laner = await enter('lane', LANE);
    cottager = await enter('cottage', COTTAGE, { parcels: [COTTAGE] });
    clinician = await enter('clinic', CLINIC, { parcels: [CLINIC] });
    for (const p of [cottager, clinician]) await installPower(p);
  }, 600_000);

  // instant · staged
  it('step 21 — wind, sun and the converter answer from their physics; a premises on its own source sheds its own order; a backup carries a cut line', async () => {
    // ── at night: the sun source makes nothing ──
    expect(await say(laner, 'analyze power panels')).toMatch(/^The panels: no sun, making nothing\.$/m);
    // ── a calm stops the wind source ──
    await pinWeather('fog', LANE);
    expect(await say(laner, 'analyze power windmill')).toMatch(/^The windmill: the air is still here, making nothing\.$/m);
    await unpinWeather(LANE);

    // ── a premises on its own mana converter ──
    const own = await say(cottager, 'power');
    log('21 cottage', own);
    expect(own).toMatch(/^The testbed cottage · on its own source: the mana converter, making 378 W of the 400 W it can$/m);
    expect(await say(cottager, 'power order lamp 1')).toMatch(/^The lights are first in your order\.$/m);
    expect(await refused(cottager, 'power enroll')).toMatch(
      /^The testbed cottage isn't served by a utility; it runs on its own source\.$/m,
    );
    // Its converter limited below its load: its own first choice goes, no utility involved.
    await stage(COTTAGE_CONVERTER, 'setFedTauPerHour', 300);
    await stage(GRID, 'invalidateCache');
    const short = await say(cottager, 'power');
    log('21 cottage short', short);
    expect(short).toMatch(/making 33 W of the 400 W it can/);
    expect(short).toMatch(/^\s+the lights\s+off \(shed\)$/m);
    expect(short).not.toMatch(/Power/);
    await stage(COTTAGE_CONVERTER, 'setFedTauPerHour', 3400);
    await stage(GRID, 'invalidateCache');

    // ── a premises with a backup: cut, carried, spliced ──
    const sever = await laner.s.cmd('sever');
    expect(sever.status, text(await sever.said())).toBe('ok');
    const cut = await say(clinician, 'power');
    log('21 clinic cut', cut);
    expect(cut).toMatch(/^The testbed clinic · testbed-line:lane · the line is cut; running on its backup: the generator, making [\d.]+ k?W of the 2 kW it can$/m);
    const splice = await laner.s.cmd('splice');
    expect(splice.status, text(await splice.said())).toBe('ok');
    const back = await say(clinician, 'power');
    log('21 clinic back', back);
    expect(back).toMatch(/^The testbed clinic · [a-z]+ · testbed-line:lane · the rate now is \d+\.\d\d zorkmids a kWh/m);
    expect(back).not.toMatch(/backup/);

    // ── by day: the sun and the wind, from their physics ──
    await away(() => toHour(11, 14));
    await pinWeather('clear', LANE);
    const sun = await say(laner, 'analyze power panels');
    log('21 panels by day', sun);
    const sm = /^The panels: the sun at (\d+)° and clear sky, making ([\d.]+) (k?W) of the 4 kW they can\.$/m.exec(sun);
    expect(sm, 'the panels make power under a clear sky by day').toBeTruthy();
    const sunW = Number(sm![2]) * (sm![3] === 'kW' ? 1000 : 1);
    expect(Number(sm![1])).toBeGreaterThan(0);
    expect(sunW).toBeGreaterThan(0);
    expect(sunW).toBeLessThanOrEqual(4000);
    await pinWeather('storm', LANE);
    const wind = await say(laner, 'analyze power windmill');
    log('21 windmill in a storm', wind);
    const wm = /^The windmill: wind at (\d+) m\/s here, making ([\d.]+) (k?W) of the 10 kW it can\.$/m.exec(wind);
    expect(wm, 'the windmill turns in a storm').toBeTruthy();
    const v = Number(wm![1]);
    const windW = Number(wm![2]) * (wm![3] === 'kW' ? 1000 : 1);
    // ½·ρ·A·v³·η with A 50 m², η 0.4, ρ ~1.2 (v rounded to the m/s), capped at 10 kW.
    const lo = Math.min(10_000, 0.5 * 1.0 * 50 * Math.max(0, v - 0.5) ** 3 * 0.4);
    const hi = Math.min(10_000, 0.5 * 1.35 * 50 * (v + 0.5) ** 3 * 0.4);
    expect(windW).toBeGreaterThanOrEqual(lo * 0.95);
    expect(windW).toBeLessThanOrEqual(hi * 1.05);
    await unpinWeather(LANE);
    await rehome(laner, MARKET);
    expect(await say(laner, 'analyze power converter')).toMatch(
      /^The mana converter: fed 3\.4 kτ an hour, making 378 W of the 400 W it can\.$/m,
    );
  }, 1_200_000);
});

// ════════════════════════════════════════════════════════════════════════════

suite.skipIf(!OWNED)('the power utility — step 22 and the re-held tenancies', () => {
  // instant · player
  it('step 22 — money reads as before: a 3z receipt says 3 zorkmids, the Arrival Note is twenty, a whole balance is whole', async () => {
    const buyer = await enter('buyer', BANKING_HALL);
    await arrive(buyer.s);
    expect(await say(buyer, 'wallet')).toMatch(/You hold an Arrival Note for twenty zorkmids/);
    // ⚠ Paid by account: the Arrival Note's twenty comes as coin the counter
    // must take EXACTLY (no change is given), and four fives make no 3 — the
    // third run's cash buyer was refused *can't take payment*. A receipt
    // reads the same either way.
    expect(await say(buyer, 'bank open')).toMatch(/account/i);
    await fund(buyer, 10);
    await rehome(buyer, STORE);
    // The general store's soap is 3 zorkmids on its slate.
    const bought = await say(buyer, 'buy soap');
    log('22 buy', bought);
    expect(bought).toMatch(/You buy/);
    expect(bought).toMatch(/\b3 zorkmids\b/);
    expect(bought).not.toMatch(/\b3\.00\b/);
    // A whole balance renders whole.
    const saver = await enter('saver', BANKING_HALL);
    expect(await say(saver, 'bank open')).toMatch(/account/i);
    await fund(saver, 100);
    expect(await say(saver, 'bank')).toMatch(/^Your balance is 100 zorkmids\.$/m);
  }, 300_000);

  /** A choice off the next prompt's wheel matching `want` (the aether drive's helper). */
  async function choose(s: Session, want: RegExp): Promise<void> {
    type Choice = { response?: string };
    type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
    for (let i = 0; i < 5; i++) {
      const p = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
      const body = p.payload?.promptId ? p.payload : p;
      const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
      if (choices.length === 0) continue;
      const pick = choices.find((c) => want.test(JSON.stringify(c)));
      expect(pick, `no choice matching ${want}`).toBeDefined();
      s.answerPrompt(body.promptId!, pick!.response ?? '');
      return;
    }
    throw new Error(`no choice wheel arrived for ${want}`);
  }

  /** Up the stair and through the one door the tenant's key fits; returns that door. */
  async function intoOwnUnit(p: Person, notHere: RegExp): Promise<string> {
    await say(p, 'go up');
    let landing = await say(p, 'look');
    for (let i = 0; i < 8 && !/\bunit-\d+\b/i.test(landing); i++) {
      await pause(2_500);
      landing = await say(p, 'look');
    }
    for (const u of [...landing.matchAll(/\bunit-(\d+)\b/gi)].map((m) => `unit-${m[1]}`)) {
      const r = await p.s.cmd(`go ${u}`);
      await r.said();
      if (r.status === 'ok' && !notHere.test(await say(p, 'look'))) return u;
    }
    throw new Error(`${p.handle}: no unit door let them in — landing: ${landing.slice(0, 600)}`);
  }

  // instant
  it("D21 — a Duncan Hall dorm room from Katie and a Seznick flat from Walter: the tenant reads `This isn't your meter.`", async () => {
    // Katie and Walter keep business hours.
    await away(() => toHour(10, 14));
    const student = await enter('dorm', BANKING_HALL);
    const renter = await enter('flat', BANKING_HALL);
    for (const p of [student, renter]) {
      expect(await say(p, 'bank open')).toMatch(/account/i);
      await fund(p, 2000);
    }
    await rehome(student, DORM_LOBBY);
    let t = await student.s.cmd('talk katie');
    if (t.status !== 'ok') t = await student.s.cmd('talk super');
    expect(t.status, `Katie: ${text(await t.said())}`).toBe('ok');
    await choose(student.s, /need a room/i);
    await choose(student.s, /./);
    await pause(4_000);
    await intoOwnUnit(student, /dorm corridor|Duncan Hall lobby|lobby/i);
    await installPower(student);
    expect(await refused(student, 'power')).toMatch(/^This isn't your meter\.$/m);

    await rehome(renter, SEZNICK_LOBBY);
    // ⭐ Walter keeps the building (`maintains`): he may be up in a unit with
    // his kit. Wait in the lobby for him, as a renter would. (⚠ The lease
    // verb is afforded by Walter, so a committee member cannot let the flat
    // without him either — the seventh run tried.)
    let w = await renter.s.cmd('talk walter');
    for (let i = 0; i < 12 && w.status !== 'ok'; i++) {
      await w.said();
      await advanceLiving('10 minutes', [renter.s]);
      w = await renter.s.cmd('talk walter');
    }
    expect(w.status, `Walter: ${text(await w.said())}`).toBe('ok');
    await choose(renter.s, /rent a flat/i);
    await choose(renter.s, /Thanks/i);
    await pause(4_000);
    await intoOwnUnit(renter, /Seznick House landing|Seznick House lobby/i);
    await installPower(renter);
    expect(await refused(renter, 'power')).toMatch(/^This isn't your meter\.$/m);
  }, 900_000);
});
