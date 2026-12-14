import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ The launch world's browser walk (review question B3) — the launch-world
 * fold and Market Street (eternal-city), a person in the client, in a LIVE
 * world with no placeholder content:
 *
 *   the lounge → Dave's Bar (the menu, an order) → a bartender fetches Dave,
 *   who takes the newcomer on and hands the ticket → the lounge terminal's
 *   `tpa` lists Market Street → the ride → out of the booth and along the
 *   street → a shop counter's prices and the trade-only refusal → Goodkin's
 *   `bank open` and a deposit → back into the booth and home on the fare.
 *
 * Every answer is honest — never an error line or a raw path.
 *
 * ⚠ Run it against a server booted with the live pack set (the recipe in
 * `packages/wire/tests/launch-world-fold-live.dirty.wire.test.ts`), with
 * `AUTH_MODE=test`; a full test world would have the placeholder content
 * this walk asserts is gone. Staging rides the test-only routes: the clock
 * (to Dave's hours), rest (a clock jump tires a fresh body) and coin in hand
 * (a fresh character has no money).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;
const BAR = '/world/lounge/place/bar';
const DAY = 86_400;
const RAW_PATH = /\/(world|stuff|platform|trade|system)\/[a-z]/;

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

/** To the next `fromH`–`toH` window, in jumps of at most five hours. */
async function toHour(fromH: number, toH: number): Promise<void> {
  const now = Number((await route('/auth/test-clock', {})).now);
  const tod = ((now % DAY) + DAY) % DAY;
  if (tod >= fromH * 3600 && tod < toH * 3600) return;
  let left = (((fromH * 3600 - tod) % DAY) + DAY) % DAY + 120;
  for (; left > 0; left -= 5 * 3600) {
    await route('/auth/test-clock', { advance: `${Math.min(left, 5 * 3600)} seconds` });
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

/** Tap a choice chip on the dialogue wheel; return what the transcript gained after it. */
async function pick(page: Page, line: RegExp, reply: RegExp): Promise<string> {
  const before = await transcript(page);
  await page.getByText(line).first().click({ timeout: 30_000 });
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout: 30_000 }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

function honest(said: string, cmd: string): void {
  expect(said, cmd).not.toMatch(RAW_PATH);
  expect(said, cmd).not.toMatch(/went wrong|internal error|undefined/i);
}

test.setTimeout(900_000);

test('the launch world: lounge, the bar, Dave\'s ticket, Market Street and home again', async ({ browser }) => {
  const { page, handle, close } = await openWorldAs(browser, 'launch-world', { startLocation: BAR });
  try {
    // Dave keeps the office from 10 on every roster day: inside his hours.
    // ⚠ After login (fix round): a jump before it can leave Dave unstationed
    // when the bartender calls. Then one game hour more, so the hourly
    // roster tick runs inside his window and stations him.
    await toHour(14, 17);
    await route('/auth/test-clock', { advance: '3660 seconds' });
    await page.waitForTimeout(5_000);
    await route('/auth/test-tire', { body: handle, pct: 0 });

    // The fold · the bar, its menu, an order; the lounge, and back.
    honest(await sayAwaiting(page, 'look', /Dave's Bar/i), 'look');
    honest(await sayAwaiting(page, 'menu', /\S/), 'menu');
    honest(await sayAwaiting(page, 'order soft-drink', /\S/), 'order soft-drink');
    honest(await sayAwaiting(page, 'go south', /Pantera's Box Lounge/), 'go south');
    const board = await sayAwaiting(page, 'tpa', /Ride with `teleport <stop>`\./);
    honest(board, 'tpa');
    expect(board, 'the lounge terminal lists Market Street').toMatch(/Market Street/);
    honest(await sayAwaiting(page, 'go north', /Dave's Bar/i), 'go north');

    // A bartender fetches Dave; Dave takes the newcomer on and hands the ticket.
    const room = await sayAwaiting(page, 'look', /behind the bar/);
    const who = /(?:Here: |, |and )(?:an? )?([^,\n]*?), behind the bar/.exec(room)?.[1]?.trim().split(/\s+/).pop() ?? 'bartender';
    await sayAwaiting(page, `talk ${who}`, /says to you/);
    honest(await pick(page, /^\d+\. Looking for work\?$/, /Dave comes out from the back\./), 'a bartender');
    await sayAwaiting(page, 'talk dave', /Dave/);
    honest(await pick(page, /^\d+\. Looking for work\?$/, /On the house\. Don't get lost\./), 'dave');
    await sayAwaiting(page, 'inventory', /TPA ticket \(The Pantera's Box Lounge → Market Street\)/);

    // The lounge terminal lists Market Street on the ticket; the ride.
    honest(await sayAwaiting(page, 'go south', /Pantera's Box Lounge/), 'go south');
    await sayAwaiting(page, 'tpa', /Market Street\s+free\s+✓ ticket/);
    const rode = await sayAwaiting(page, 'teleport market', /Your pass records Market Street\./);
    honest(rode, 'teleport market');
    // The rider reads no line about the ride (alpha-places W9).
    expect(rode).not.toMatch(/You hand over your ticket\./);

    // Out of the booth and along the street.
    honest(await sayAwaiting(page, 'go out', /Market Street begins here/), 'go out');
    honest(await sayAwaiting(page, 'go east', /Midway along Market Street/), 'go east');
    honest(await sayAwaiting(page, 'go south', /One long aisle/), 'go south (the Grocer)');
    const prices = await sayAwaiting(page, 'look register', /On the shelves:/);
    honest(prices, 'look register');
    expect(prices).toMatch(/tonic \(2\)/);
    // TRADE ONLY is the refusal's card (below), not the look's: the look
    // says a card stands in the window and nothing more (fix round).
    honest(
      await sayAwaiting(page, 'buy tonic', /The register stays silent\. A card in its window reads: TRADE ONLY\./),
      'buy tonic',
    );
    honest(await sayAwaiting(page, 'go north', /Midway along Market Street/), 'go north');
    honest(await sayAwaiting(page, 'go west', /Market Street begins here/), 'go west');

    // Goodkin's: an account, and a deposit of coin.
    honest(await sayAwaiting(page, 'go north', /\S/), 'go north (Goodkin\'s)');
    honest(await sayAwaiting(page, 'apps install goodkin', /install Goodkin/i), 'apps install goodkin');
    honest(await sayAwaiting(page, 'bank open', /open an account with Goodkin/i), 'bank open');
    await route('/auth/test-hand', { handle, template: '/stuff/thing/Coin', data: { currency: 'zorkmid', denomination: 1, quantity: 5 } });
    honest(await sayAwaiting(page, 'bank deposit coins', /deposit/i), 'bank deposit coins');
    honest(await sayAwaiting(page, 'bank balance', /balance is 5 zorkmids/i), 'bank balance');

    // Back into the booth, and home on the posted fare.
    honest(await sayAwaiting(page, 'go south', /Market Street begins here/), 'go south');
    honest(await sayAwaiting(page, 'go booth', /TPA booth|Market Street/), 'go booth');
    await sayAwaiting(page, 'tpa', /The Pantera's Box Lounge\s+⊙1\s+✓/);
    honest(await sayAwaiting(page, 'teleport lounge', /Pantera's Box Lounge/), 'teleport lounge');
    honest(await sayAwaiting(page, 'bank balance', /balance is 4 zorkmids/i), 'the fare was paid');
  } finally {
    await close();
  }
});
