import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐ The money-sweep browser walk (review question B3) — a person, in the
 * client, reads the money this build changed, once through:
 *
 *   1  the Buttonwood: `order coffee` with coin in hand — the barista pours,
 *      the price is said, and `i` reads the purse by its value (⊙18.00);
 *   2  the testbed hall: `job apply for host`, `clock on`, two game-hours,
 *      `clock off` with no bank account — *Your wage, ⊙8, is paid to you in
 *      coin.*, and the coin is in the purse;
 *   3  the Governor's seat (the Prime Minister holds it while it is vacant):
 *      `reserve supply` — *In balance.*
 *
 * The wire drive (`money-sweep.dirty.wire`) proves the races, the restarts
 * and the audit; this proves a person can read the lines. Staging rides the
 * test-only routes: coin in hand (`/auth/test-hand`, issued by the reserve)
 * and the clock (`/auth/test-clock`).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;
const BUTTONWOOD = '/world/saxonberg/buttonwood/place/buttonwood';
const HALL = '/world/testbed/building/place/hall';
const VENUE = '/world/testbed/idea/venue';
const DAY = 86_400;

async function route(path: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const headers: Record<string, string> = TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {};
    const res = await ctx.post(path, { data, headers });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    expect(res.ok(), `${path}: ${JSON.stringify(body)}`).toBe(true);
    return body;
  } finally {
    await ctx.dispose();
  }
}

/** To the next `fromH`–`toH` window, in jumps of at most four hours. */
async function toHour(fromH: number, toH: number): Promise<void> {
  const now = Number((await route('/auth/test-clock', {})).now);
  const tod = ((now % DAY) + DAY) % DAY;
  if (tod >= fromH * 3600 && tod < toH * 3600) return;
  let left = (((fromH * 3600 - tod) % DAY) + DAY) % DAY + 120;
  for (; left > 0; left -= 4 * 3600) {
    await route('/auth/test-clock', { advance: `${Math.min(left, 4 * 3600)} seconds` });
  }
}

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

test.setTimeout(900_000);

test('money: a coffee in coin, the purse by value, a wage in coin, the reserve in balance', async ({ browser }) => {
  // 1 · The Buttonwood, with ⊙20 in coin (2000 pieces at the hundredth).
  const cafe = await openWorldAs(browser, 'money-walk-cafe', { startLocation: BUTTONWOOD });
  try {
    await route('/auth/test-hand', { handle: cafe.handle, template: '/platform/thing/issued/Coin', data: { quantity: 2000 } });
    await sayAwaiting(cafe.page, 'i', /a purse of coin \(⊙20\.00\)/);
    await sayAwaiting(cafe.page, 'order coffee', /pours you a coffee\. That's (?:⊙2(?:\.00)?|2 zorkmids)\./);
    await sayAwaiting(cafe.page, 'i', /a purse of coin \(⊙18\.00\)/);
  } finally {
    await cafe.close();
  }

  // 2 · The hall: a shift with no bank account, paid in coin.
  await toHour(9, 18);
  // Staged (money-sweep W10, owner 2026-12-16): no house but Dave's Bar is
  // lent an opening advance, so the hall opens on nothing — the Treasury's
  // recorded appropriation gives it a wage to pay (supply unchanged), as the
  // drive's step 4 does.
  const treasurer = await openWorldAsFounder(browser, { startLocation: HALL });
  try {
    await sayAwaiting(treasurer.page, `treasury appropriate 50 to ${VENUE}`, /The Treasury appropriates 50 zorkmids/);
  } finally {
    await treasurer.close();
  }
  const host = await openWorldAs(browser, 'money-walk-host', { startLocation: HALL });
  try {
    await sayAwaiting(host.page, 'job apply for host', /You are taken on as host at the testbed hall\./);
    await sayAwaiting(host.page, 'clock on', /You clock on at the testbed hall\./);
    await route('/auth/test-clock', { advance: '7200 seconds' });
    const off = await sayAwaiting(host.page, 'clock off', /Your wage, ⊙[\d.]+, is paid to you in coin\./);
    const wage = /Your wage, ⊙([\d.]+), is paid/.exec(off)?.[1];
    expect(wage).toBeTruthy();
    await sayAwaiting(host.page, 'i', new RegExp(`a purse of coin \\(⊙${Number(wage).toFixed(2).replace('.', '\\.')}\\)`));
  } finally {
    await host.close();
  }

  // 3 · The reserve, read by the Prime Minister in the vacant Governor's seat.
  const pm = await openWorldAsFounder(browser, { startLocation: HALL });
  try {
    await sayAwaiting(pm.page, 'reserve supply', /In balance\./);
  } finally {
    await pm.close();
  }
});
