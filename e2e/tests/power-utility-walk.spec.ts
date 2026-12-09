import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  enterWorld,
  openWorldAsFounder,
  recordMintedHandle,
  runCommand,
  uniqueHandle,
  type SessionState,
} from './helpers';

/**
 * ⭐⭐ **The power-utility build's live walk** — the player-facing steps of the
 * blocking drive (`packages/wire/tests/power-utility.dirty.wire.test.ts`), read
 * as a person reads them: in the browser's transcript, through forms typed
 * into the real input.
 *
 * Steps walked (the blocking drive's player-facing steps, MR !773):
 * 1–3 the readings (the infirmary's feeder, the avenue pole, the intertie at
 * the goods yards by day and by night); 4–6 `power` — Terminus Power's app,
 * free on the Exchange, installed first (owner ruling 2026-12-03) — the
 * order, enrolling, six hours on; 7 the statement, and the store's meter read
 * from the banking hall with `--at`; 10 and 13 seen from inside the store
 * (the shop lights go out, the lights come back on); 22 money reads as before.
 *
 * ⚠ ONE seated session that `goto`s the route (one mint; the energy walk's
 * shape). It is granted the general store at login (`parcels`, the test-login
 * seam's own option — the shared `mintSession` does not carry it, so this spec
 * posts the login itself) and seated on the city's committee for `goto`.
 * Staging rides the test-only routes: the clock (`/auth/test-clock`), the flow
 * pin and the intertie's contract (`/auth/test-stage`), the Arrival Note
 * (`/auth/test-arrive`), meals (`/auth/test-nourish`).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const STORE = '/world/terminus/city/general-store/shop-floor';
const STORE_EXTENT = '/world/terminus/city/general-store';
const WARD = '/world/terminus/city/infirmary/ward';
const AVENUE = '/world/terminus/city/counting-houses/avenue-block';
const YARDS = '/world/terminus/city/goods-yards/yard';
const BANKING_HALL = '/world/terminus/city/counting-houses/banking-hall';
const INTERTIE = '/world/terminus/city/goods-yards/thing/intertie';
const WATERCOURSES = '/system/water/idea/WatercourseCatalogue';
const GRID = '/system/energy/idea/GridCatalogue';
const CASCADE = 'cold-fell:cascade';
const DAY = 86_400;

/** POST a test-only route; throws with the server's words. */
async function route(path: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const res = await ctx.post(path, { data });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    expect(res.ok(), `${path}: ${JSON.stringify(body)}`).toBe(true);
    return body;
  } finally {
    await ctx.dispose();
  }
}

const stage = (path: string, method: string, ...args: unknown[]) => route('/auth/test-stage', { path, method, args });

async function secondOfDay(): Promise<number> {
  const now = Number((await route('/auth/test-clock', {})).now);
  return ((now % DAY) + DAY) % DAY;
}

/** To the next `fromH`–`toH` window, in jumps of at most five hours. */
async function toHour(fromH: number, toH: number): Promise<void> {
  const tod = await secondOfDay();
  if (tod >= fromH * 3600 && tod < toH * 3600) return;
  let left = (((fromH * 3600 - tod) % DAY) + DAY) % DAY + 120;
  for (; left > 0; left -= 5 * 3600) {
    await route('/auth/test-clock', { advance: `${Math.min(left, 5 * 3600)} seconds` });
  }
}

/** A test character granted the general store, seated on the city's committee (for `goto`). */
async function mintHolder(): Promise<{ handle: string; state: SessionState }> {
  const handle = uniqueHandle('power-walk');
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    // ⚠ Title FIRST, the seat after: granted the store while already on the
    // city's committee, the holder counts as the city's own holder and the
    // grant is "kept" — the store stays the city's, one pen with the utility,
    // and the meter reads *not billed* (the walk's second run).
    const headers: Record<string, string> = TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {};
    const titled = await ctx.post('/auth/test-login', {
      data: { handle, withCharacter: true, startLocation: STORE, parcels: [STORE_EXTENT] },
      headers,
    });
    expect(titled.ok(), `test-login: ${await titled.text()}`).toBe(true);
    recordMintedHandle(handle);
    const res = await ctx.post('/auth/test-login', {
      data: {
        handle,
        withCharacter: true,
        startLocation: STORE,
        parcels: [STORE_EXTENT],
        committees: ['/world/terminus'],
      },
      headers,
    });
    expect(res.ok(), `test-login: ${await res.text()}`).toBe(true);
    return { handle, state: await ctx.storageState() };
  } finally {
    await ctx.dispose();
  }
}

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/**
 * Run `cmd`, wait for a reply matching `reply`; return what it added.
 * ⚠ The transcript echoes the command (`> apps install terminus-power`), and
 * a reply pattern that the command's own words match returned before the
 * reply arrived (the walk's first run) — the echo is left out of the match.
 */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> =>
    (await transcript(page))
      .slice(before.length)
      .split('\n')
      .filter((line) => line.trim() !== `> ${cmd}`)
      .join('\n');
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** Wait (without typing) until the transcript gains a line matching `line`. */
async function told(page: Page, since: number, line: RegExp, timeout = 30_000): Promise<string> {
  await expect.poll(async () => (await transcript(page)).slice(since), { timeout }).toMatch(line);
  return (await transcript(page)).slice(since);
}

async function goTo(page: Page, path: string, here: RegExp): Promise<void> {
  await sayAwaiting(page, `goto ${path}`, here);
}

test.describe('the power utility, in a browser', () => {
  test('⭐⭐ readings, the meter, the order, the statement, a shed from inside the store, money', async ({ browser }) => {
    test.setTimeout(1_800_000);
    // An ordinary flow and the whole contract: the rate reads 0.15 whatever the month.
    await stage(WATERCOURSES, 'setFlowPin', CASCADE, 1.0);
    await stage(GRID, 'invalidateCache');
    await stage(INTERTIE, 'setContractedW', 250_000);
    await toHour(10, 14);

    const { handle, state } = await mintHolder();
    const { context, page } = await enterWorld(browser, state);
    try {
      // The holder's account, at the Terminus branch.
      await goTo(page, BANKING_HALL, /banking hall|counting/i);
      await sayAwaiting(page, 'bank open', /account/i);
      const founder = await openWorldAsFounder(browser, { startLocation: BANKING_HALL });
      try {
        await sayAwaiting(founder.page, `reserve override 200 to ${handle} "e2e: power walk"`, /mints/i);
      } finally {
        await founder.close();
      }

      // ── 1. the infirmary reads its feeder ──
      await goTo(page, WARD, /ward|infirmary/i);
      const ward = await sayAwaiting(page, 'analyze grid', /The rate now is/);
      expect(ward).toMatch(/This is an electric locality\./);
      expect(ward).toMatch(/The infirmary is an? [a-z]+ premises on terminus-main:avenue, and the line is live\./);
      expect(ward).toMatch(/The feeder is carrying [\d.]+ kW: [\d.]+ from the aqueduct house\./);
      expect(ward).toMatch(/The rate now is 0\.15\./);

      // ── 2. the avenue pole traces both sources ──
      await goTo(page, AVENUE, /avenue|counting/i);
      const pole = await sayAwaiting(page, 'analyze grid pole', /the line:/);
      expect(pole).toMatch(/The line runs clear back to its sources:/);
      expect(pole).toMatch(/the aqueduct house, making [\d.]+ kW \(it supplies first, at 0\.03 zorkmids a kWh\);/);
      expect(pole).toMatch(/the up-country intertie, contracted for 250 kW and carrying none \(0\.08 zorkmids a kWh\)\./);
      expect(pole).toMatch(/The rate now is 0\.15\./);

      // ── 3. the intertie at the goods yards, by day and at night ──
      await goTo(page, YARDS, /goods yards|yard/i);
      const tie = await sayAwaiting(page, 'analyze power intertie', /money leaves the realm/);
      expect(tie).toMatch(/The up-country intertie: contracted for 250 kW, carrying 0 kW now\./);
      expect(tie).toMatch(/Power through it is bought at 0\.08 zorkmids a kWh, and the money leaves the realm\./);
      expect(await sayAwaiting(page, 'look', /goods yards|yards/i)).toMatch(/intertie/i);
      await goTo(page, STORE, /general store/i);
      await route('/auth/test-nourish', { handle });
      await toHour(0, 4);
      await goTo(page, YARDS, /goods yards|yard|dark/i);
      const night = await sayAwaiting(page, 'look', /yards|dark/i);
      if (!/intertie/i.test(night)) expect(night).toMatch(/dark/i);

      // ── 4. the holder's meter: Terminus Power's app, free on the Exchange ──
      await goTo(page, STORE, /general store/i);
      expect(await sayAwaiting(page, 'power', /isn't on your line/)).toMatch(
        /Terminus Power isn't on your line — `apps install terminus-power` puts it there\./,
      );
      expect(await sayAwaiting(page, 'apps install terminus-power', /install/i)).toMatch(
        /You install Terminus Power — free\./,
      );
      const meter = await sayAwaiting(page, 'power', /demand response/);
      expect(meter).toMatch(/The general store · commercial · terminus-main:avenue · the rate now is 0\.15 zorkmids a kWh/);
      expect(meter).toMatch(/Drawing [\d.]+ k?W now; [\d.]+ kWh today, [\d.]+ zorkmids\./);
      expect(meter).toMatch(/the cold room\s+[\d.]+ k?W/);
      expect(meter).toMatch(/the shop lights\s+180 W/);
      expect(meter).toMatch(/the charger\s+\d+ W/);
      expect(meter).toMatch(/No posted order\.\s+Not enrolled in Terminus Power's demand response\./);

      // ── 5. the order, and enrolling ──
      expect(await sayAwaiting(page, 'power order lights 1', /order/)).toMatch(/The shop lights are first in your order\./);
      expect(await sayAwaiting(page, 'power order charger 2', /order/)).toMatch(
        /The charger is second in your order: 1 the shop lights · 2 the charger\./,
      );
      expect(await sayAwaiting(page, 'power order freezer 1', /freezer/)).toMatch(/There's no appliance here called "freezer"\./);
      expect(await sayAwaiting(page, 'power enroll', /demand response/)).toMatch(
        /The general store is enrolled in Terminus Power's demand response\./,
      );

      // ── 6. six hours on: each appliance's kWh and cost ──
      await route('/auth/test-nourish', { handle });
      await route('/auth/test-clock', { advance: '6 hours' });
      const later = await sayAwaiting(page, 'power', /demand response/);
      expect(later).toMatch(/the cold room\s+[\d.]+ k?W\s+[\d.]+ kWh\s+[\d.]+/);
      expect(later).toMatch(/the shop lights\s+180 W\s+[\d.]+ kWh\s+[\d.]+/);
      expect(later).toMatch(/1 the shop lights · 2 the charger\.\s+Enrolled in Terminus Power's demand response\./);

      // ── 7. past midnight: the statement ──
      await route('/auth/test-nourish', { handle });
      const tod = await secondOfDay();
      await route('/auth/test-clock', { advance: `${Math.min(DAY, DAY - tod + 120)} seconds` });
      await goTo(page, BANKING_HALL, /banking hall|counting/i);
      const stmt = await sayAwaiting(page, 'bank statement', /Current balance/, 60_000);
      expect(stmt).toMatch(/-\d+(\.\d\d)? zorkmids\s+Terminus Power: [\d.]+ kWh at the general store\s+\(balance [\d.]+ zorkmids\)/);
      // From anywhere: away from the store, `--at` names it among the city's premises this seat holds.
      const far = await sayAwaiting(page, 'power --at store', /demand response/);
      expect(far).toMatch(/The general store · commercial · terminus-main:avenue · the rate now is [\d.]+ zorkmids a kWh/);
      expect(far).toMatch(/1 the shop lights · 2 the charger\.\s+Enrolled in Terminus Power's demand response\./);

      // ── 10. from inside the store: the shop lights go out ──
      await goTo(page, STORE, /general store/i);
      await stage(WATERCOURSES, 'setFlowPin', CASCADE, 0.06);
      await stage(GRID, 'invalidateCache');
      const grid = await sayAwaiting(page, 'analyze grid', /The rate now is/);
      const tieKW = Number(/([\d.]+) from the up-country intertie/.exec(grid)?.[1] ?? NaN);
      expect(Number.isFinite(tieKW), `the intertie carries the difference: ${grid}`).toBe(true);
      let w = tieKW * 1000 - 100;
      const since = (await transcript(page)).length;
      let shed = false;
      for (let i = 0; i < 8 && !shed; i++) {
        await stage(INTERTIE, 'setContractedW', Math.max(0, Math.round(w)));
        const p = await sayAwaiting(page, 'power', /Terminus Power|demand response/);
        shed = /the shop lights\s+off \(shed by Terminus Power\)/.test(p);
        w -= 60;
      }
      expect(shed, 'the shop lights shed').toBe(true);
      expect(await told(page, since, /The shop lights go out\./)).toMatch(/The shop lights go out\./);

      // ── 13. supply returns: the lights come back on ──
      const before13 = (await transcript(page)).length;
      await stage(INTERTIE, 'setContractedW', 250_000);
      expect(await told(page, before13, /come back on\./)).toMatch(/The (shop )?lights come back on\./);

      // ── 22. money reads as before ──
      await route('/auth/test-arrive', { handle });
      expect(await sayAwaiting(page, 'wallet', /Arrival Note/)).toMatch(/Arrival Note for twenty zorkmids/);
      const bought = await sayAwaiting(page, 'buy soap', /You buy|can't|nothing/i);
      expect(bought).toMatch(/You buy/);
      expect(bought).toMatch(/\b3 zorkmids\b/);
      expect(bought).not.toMatch(/\b3\.00\b/);
    } finally {
      await stage(WATERCOURSES, 'setFlowPin', CASCADE, null).catch(() => undefined);
      await stage(GRID, 'invalidateCache').catch(() => undefined);
      await stage(INTERTIE, 'setContractedW', 250_000).catch(() => undefined);
      await context.close();
    }
  });
});
