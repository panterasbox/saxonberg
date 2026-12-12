import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ The first-hour browser walk (review question B3) — a person, in the
 * client, in the shipped places: `score` and the shelf's BODY row say the
 * same words; at Gate A in Terminus, `tpa` reads the board (a free stop, the
 * Crossroads with its fare's parts, Hinkley Hills not yet on the pass) and
 * `look terminal` shows the same; bare `teleport` asks where; up at the
 * ticket office Tootie sells a ticket to Hinkley Hills; back at Gate A the
 * board says *✓ ticket*, and the ride takes it and records the stop.
 *
 * The two stations the wire drive stands in for on the testbed (D15): the
 * board at Gate A and the ticket office. Staging rides the test-only routes:
 * the clock (`/auth/test-clock`, to Tootie's shift) and coin in hand
 * (`/auth/test-hand`) — a fresh character has no money.
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;
const GATE_A = '/world/terminus/city/terminal/place/departure-gate-a';
/** The floor this walk reads the board against: Terminus's arrival gate, the lounge, the crossroads. */
const BORN_WITH = '/world/terminus/city/terminal/thing/arrival-terminal,/world/lounge/thing/terminal,/world/newbie-wilds/crossroads/terminal';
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

test.setTimeout(900_000);

test('the first hour: score, the board at Gate A, a ticket from Tootie, the ride it buys', async ({ browser }) => {
  // ⭐ The born-with floor is the platform's since alpha-places D22 (the
  // lounge and the alpha's two booths); this walk reads a board where the
  // crossroads is already on the pass, so it sets that floor itself, as the
  // Prime Minister, before the traveler is minted.
  const pm = await openWorldAs(browser, 'first-hour-pm', { offices: ['prime-minister'] });
  try {
    await sayAwaiting(pm.page, `config fasttravel.bornWithNodes ${BORN_WITH}`, /fasttravel\.bornWithNodes set to/);
  } finally {
    await pm.close();
  }
  const { page, handle, close } = await openWorldAs(browser, 'first-hour', { startLocation: GATE_A });
  try {
    // 1 · `score`: the header and the glance; Body is the shelf's BODY row.
    const sheet = await sayAwaiting(page, 'score', /Your standing/);
    expect(sheet).toMatch(/your Compact character/);
    const bodyLine = /Body\s+([^\n]+)/.exec(sheet)?.[1]?.trim() ?? '';
    expect(bodyLine).not.toBe('');
    const shelf = await page.locator('[aria-label^="BODY:"]').first().getAttribute('aria-label');
    expect(shelf?.replace(/^BODY:\s*/, '').trim()).toBe(bodyLine.replace(/\s+/g, ' '));
    expect(sheet).toMatch(/Carrying\s+\S/);
    expect(sheet).toMatch(/Money\s+\S/);
    expect(sheet).toMatch(/Work\s+none yet/);

    // 2 · The board at Gate A: a free stop, a priced stop and its parts, Hinkley not yet —
    // read with coin in hand (whole zorkmids in ones: coin pays a fare exactly).
    await route('/auth/test-hand', { handle, template: '/stuff/thing/Coin', data: { currency: 'zorkmid', denomination: 1, quantity: 40 } });
    const board = await sayAwaiting(page, 'tpa', /Ride with `teleport <stop>`\./);
    expect(board).toMatch(/The Pantera's Box Lounge\s+free\s+✓/);
    expect(board).toMatch(/The Last Counted Mile\s+⊙[\d.]+\s+✓/);
    expect(board).toMatch(/Hinkley Hills\s+⊙[\d.]+\s+✗ not yet — reach it once on foot, or ride on a ticket/);
    expect(board).toMatch(/\(The Last Counted Mile ⊙[\d.]+: gate [\d.]+ · network [\d.]+ · arrival [\d.]+ · mana [\d.]+/);
    // `look terminal` reads the same board.
    await sayAwaiting(page, 'look terminal', /Hinkley Hills\s+⊙[\d.]+\s+✗ not yet/);
    // Bare `teleport` only asks where, and names the board's verb.
    await sayAwaiting(page, 'teleport', /Teleport where\? Name a stop — at a terminal, `tpa` reads the board\./);

    // 3 · Up to the ticket office, on Tootie's shift.
    await toHour(7, 20);
    await sayAwaiting(page, 'go west', /concourse|hall/i);
    await sayAwaiting(page, 'go up', /ticket office/i);
    // A person looks before asking: the clerk is in the room.
    await sayAwaiting(page, 'look', /Tootie/);
    const sold = await sayAwaiting(page, 'tpa ticket hinkley', /prints you a ticket|Nobody's selling|can't cover/);
    expect(sold).toMatch(/Tootie prints you a ticket to Hinkley Hills from Gate A for ⊙[\d.]+\./);
    await sayAwaiting(page, 'i', /TPA ticket \(Gate A → Hinkley Hills\)/);

    // 4 · Back at Gate A: the board says ✓ ticket; the ride takes it and records the stop.
    await sayAwaiting(page, 'go down', /concourse|hall/i);
    await sayAwaiting(page, 'go east', /Gate A|departure/i);
    await sayAwaiting(page, 'tpa', /Hinkley Hills\s+⊙[\d.]+\s+✓ ticket/);
    const rode = await sayAwaiting(page, 'teleport hinkley', /Your pass records Hinkley Hills\./, 120_000);
    expect(rode).toMatch(/You hand over your ticket\./);
    expect(rode.indexOf('You hand over')).toBeLessThan(rode.indexOf('Your pass records'));
  } finally {
    await close();
  }
});
