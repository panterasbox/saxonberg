/**
 * ⭐ The power-utility SOAK drive — the three span steps
 * (the requirements' soak drive, MR !773; see docs/subsystems/energy.md). The soak
 * lane runs it after merge (`pnpm wire:soak power-utility`, `WIRE_SOAK=1`);
 * `pnpm wire` / `wire:dirty` exclude `*.soak.*` in `vitest.config.ts`. Their
 * arithmetic is unit-tested in the build (a season of flow, thirty settles, a
 * sun source over a season's day lengths); this lives them.
 *
 *  S1 · span — a season of river flow, read weekly at the avenue pole: the
 *       dam's output follows the season, and whenever it falls below the
 *       city's load the intertie carries the difference and the rate is 0.20.
 *  S2 · span — a month of bills: one power line a day for the granted store,
 *       none for the empty realty office or for the city-held infirmary,
 *       credits on the days it was shed, and the store never disconnected.
 *  S3 · span — a sun source over a season: the hours the panels make power,
 *       and their day's watt-hours, follow the day length.
 *
 * ⚠ No flow pin in S1 — the season IS the subject. S2 pins a dry flow only on
 * its shed days (a shortfall needs the intertie to be marginal).
 *
 * ⚠ Long jumps with nobody online (cast-in-winter); every return `wake`s.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  stage,
  advanceWorldClock,
  worldClockNow,
  nourish,
  pinWeather,
  unpinWeather,
  isOwnedTestWorld,
  type SessionOptions,
} from '../src/harness';

export const DIRTY_REASON =
  'grants the general store and the realty office to a test player (sold parcels: the terminus ' +
  'pack skips its rows there afterwards), posts a month of power bills and credits to the ledger ' +
  "and Terminus Power's book, and moves the clock through two seasons";

declareFile({
  file: 'power-utility.soak.dirty.wire.test.ts',
  packs: ['platform', 'world-seed', 'terminus', 'energy', 'water', 'arcana', 'test-fixtures', 'exchange'],
  dirtyReason: DIRTY_REASON,
});

const STORE = '/world/terminus/city/general-store/shop-floor';
const STORE_EXTENT = '/world/terminus/city/general-store';
const REALTY_EXTENT = '/world/terminus/city/realty';
const AVENUE = '/world/terminus/city/counting-houses/avenue-block';
const BANKING_HALL = '/world/terminus/city/counting-houses/banking-hall';
const LANE = '/world/testbed/place/lane';
const INTERTIE = '/world/terminus/city/goods-yards/thing/intertie';
const WATERCOURSES = '/system/water/idea/WatercourseCatalogue';
const GRID = '/system/energy/idea/GridCatalogue';
const CASCADE = 'cold-fell:cascade';
const CONTRACT_W = 250_000;
const DRY_FLOW = 0.06;
const DAY = 86_400;
const SOAK = process.env.WIRE_SOAK === '1' && isOwnedTestWorld();

const log = (label: string, t: string): void => console.info(`[power soak] ${label}: ${t.slice(0, 1200)}`);
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const text = (s: string): string => plain(s).replace(/[ \t]+$/gm, '');

interface Person {
  handle: string;
  s: Session | null;
  opts: Omit<SessionOptions, 'startLocation'>;
}

/** Log in (at `where`, or where the body stands), fed and awake; do `fn`; sign out. */
async function visit<T>(p: Person, where: string | null, fn: (s: Session) => Promise<T>): Promise<T> {
  const s = await Session.open(p.handle, where ? { ...p.opts, startLocation: where } : p.opts);
  try {
    await s.drainProse();
    await nourish(s).catch(() => undefined);
    await s.cmd('wake');
    await s.drainProse();
    return await fn(s);
  } finally {
    s.close();
    // The sign-out must land before the next jump (the sleep drive's lesson).
    await pause(8_000);
  }
}

async function say(s: Session, cmd: string): Promise<string> {
  return text(await (await s.cmd(cmd)).said());
}

async function secondOfDay(): Promise<number> {
  const now = await worldClockNow();
  return ((now % DAY) + DAY) % DAY;
}

async function pastMidnight(): Promise<void> {
  const tod = await secondOfDay();
  await advanceWorldClock(`${Math.min(DAY, Math.ceil(DAY - tod + 120))} seconds`);
  await pause(4_000);
}

async function toHour(h: number): Promise<void> {
  const tod = await secondOfDay();
  const wait = (((h * 3600 - tod) % DAY) + DAY) % DAY;
  if (wait > 0) await advanceWorldClock(`${Math.ceil(wait)} seconds`);
}

afterAll(async () => {
  if (!SOAK) return;
  await stage(WATERCOURSES, 'setFlowPin', CASCADE, null).catch(() => undefined);
  await stage(GRID, 'invalidateCache').catch(() => undefined);
  await stage(INTERTIE, 'setContractedW', CONTRACT_W).catch(() => undefined);
  await unpinWeather(LANE).catch(() => undefined);
});

suite.skipIf(!SOAK)('the power utility — soak', () => {
  const reader: Person = { handle: uniqueHandle('pus-reader'), s: null, opts: {} };

  // span
  it("S1 — a season of river flow: the dam follows it, and the intertie's share rises when it falls short", async () => {
    await stage(WATERCOURSES, 'setFlowPin', CASCADE, null);
    await stage(GRID, 'invalidateCache');
    await stage(INTERTIE, 'setContractedW', CONTRACT_W);
    const samples: Array<{ day: number; dam: number; tie: number; load: number; rate: string }> = [];
    for (let week = 0; week < 13; week++) {
      await toHour(12);
      const row = await visit(reader, AVENUE, async (s) => {
        const grid = await say(s, 'analyze grid');
        const pole = await say(s, 'analyze grid pole');
        return { grid, pole };
      });
      const load = Number(/The feeder is carrying ([\d.]+) kW/.exec(row.grid)?.[1] ?? NaN);
      const dam = Number(/the aqueduct house, making (?:([\d.]+) kW|nothing)/.exec(row.pole)?.[1] ?? 0);
      const tie = Number(/the up-country intertie, contracted for [\d.]+ kW and carrying (?:([\d.]+) kW|none)/.exec(row.pole)?.[1] ?? 0);
      const rate = /The rate now is (\d+\.\d\d)/.exec(row.grid)?.[1] ?? '?';
      const day = Math.floor((await worldClockNow()) / DAY) % 360;
      samples.push({ day, dam, tie, load, rate });
      log(`S1 week ${week}`, JSON.stringify(samples[samples.length - 1]));
      expect(Number.isFinite(load), row.grid).toBe(true);
      // Dispatch, every week: the dam first; the tie only for what it cannot make.
      if (dam >= load) {
        expect(tie).toBe(0);
        expect(rate).toBe('0.15');
      } else {
        expect(Math.abs(dam + tie - load)).toBeLessThanOrEqual(0.2);
        expect(rate).toBe('0.20');
      }
      await advanceWorldClock('7 days');
    }
    // The dam's output moved with the season.
    const dams = samples.map((x) => x.dam);
    expect(Math.max(...dams)).toBeGreaterThan(Math.min(...dams));
  }, 6 * 3_600_000);

  // span
  it('S2 — a month of bills: one line a day for the store, none for an empty premises or a city-held one, credits on shed days, never disconnected', async () => {
    const holder: Person = {
      handle: uniqueHandle('pus-holder'),
      s: null,
      opts: { parcels: [STORE_EXTENT, REALTY_EXTENT] },
    };
    await visit(holder, BANKING_HALL, async (s) => {
      expect(await say(s, 'bank open')).toMatch(/account/i);
      const gov = await Session.open('founder', { startLocation: BANKING_HALL });
      try {
        expect(await say(gov, `reserve override 3000 to ${holder.handle} "wire: power soak"`)).toMatch(/mints/i);
      } finally {
        gov.close();
      }
    });
    await visit(holder, STORE, async (s) => {
      // `power` is Terminus Power's app, free on the Exchange (owner ruling 2026-12-03).
      expect(await say(s, 'apps install terminus-power')).toMatch(/You install Terminus Power — free\./);
      expect(await say(s, 'power order lights 1')).toMatch(/first in your order/);
      expect(await say(s, 'power enroll')).toMatch(/is enrolled in Terminus Power's demand response/);
    });
    const SHED_DAYS = new Set([9, 10, 11]);
    let bills = 0;
    let credits = 0;
    for (let d = 0; d < 30; d++) {
      if (SHED_DAYS.has(d)) {
        // A dry day short by a little: the store's posted lights go.
        await stage(WATERCOURSES, 'setFlowPin', CASCADE, DRY_FLOW);
        await stage(GRID, 'invalidateCache');
        const tieKW = await visit(holder, STORE, async (s) =>
          Number(/([\d.]+) from the up-country intertie/.exec(await say(s, 'analyze grid'))?.[1] ?? 0),
        );
        await stage(INTERTIE, 'setContractedW', Math.max(0, tieKW * 1000 - 100));
      } else if (SHED_DAYS.has(d - 1)) {
        await stage(WATERCOURSES, 'setFlowPin', CASCADE, null);
        await stage(GRID, 'invalidateCache');
        await stage(INTERTIE, 'setContractedW', CONTRACT_W);
      }
      await pastMidnight();
      const day = await visit(holder, BANKING_HALL, async (s) => say(s, 'bank statement 3'));
      const newBills = (day.match(/Terminus Power: [\d.]+ kWh at the general store/g) ?? []).length;
      const newCredits = (day.match(/Terminus Power: demand response, [\d.]+ kWh shed/g) ?? []).length;
      log(`S2 day ${d}`, day);
      // The newest line of the day is its bill (the store always draws).
      expect(newBills, `a bill on day ${d}`).toBeGreaterThanOrEqual(1);
      expect(day).not.toMatch(/at the realty office|at the infirmary/);
      bills++;
      if (SHED_DAYS.has(d - 1) || SHED_DAYS.has(d)) credits += newCredits;
      const meter = await visit(holder, STORE, async (s) => say(s, 'power'));
      expect(meter).toMatch(/^The general store · /m);
      expect(meter).not.toMatch(/disconnect/i);
    }
    expect(bills).toBe(30);
    expect(credits, 'credits on the shed days').toBeGreaterThan(0);
  }, 8 * 3_600_000);

  // span
  it("S3 — a sun source over a season: the panels' hours and day's watt-hours follow the day length", async () => {
    await pinWeather('clear', LANE);
    const days: Array<{ day: number; hours: number; wh: number }> = [];
    for (let week = 0; week < 13; week++) {
      await toHour(0);
      let hours = 0;
      let wh = 0;
      for (let h = 0; h < 24; h++) {
        const said = await visit(reader, LANE, async (s) => say(s, 'analyze power panels'));
        const m = /making ([\d.]+) (k?W) of the 4 kW they can/.exec(said);
        if (m) {
          hours++;
          wh += Number(m[1]) * (m[2] === 'kW' ? 1000 : 1);
        } else {
          expect(said).toMatch(/^The panels: (no sun, making nothing|the sun at \d+° and clear sky, making nothing)\.$/m);
        }
        await advanceWorldClock('1 hour');
      }
      const day = Math.floor((await worldClockNow()) / DAY) % 360;
      days.push({ day, hours, wh });
      log(`S3 week ${week}`, JSON.stringify(days[days.length - 1]));
      expect(hours).toBeGreaterThan(0);
      expect(hours).toBeLessThan(24);
      await advanceWorldClock('6 days');
    }
    // The day length moved across the season, and the energy with it.
    const hrs = days.map((x) => x.hours);
    expect(Math.max(...hrs)).toBeGreaterThan(Math.min(...hrs));
    const longest = days.reduce((a, b) => (b.hours > a.hours ? b : a));
    const shortest = days.reduce((a, b) => (b.hours < a.hours ? b : a));
    expect(longest.wh).toBeGreaterThan(shortest.wh);
  }, 8 * 3_600_000);
});
