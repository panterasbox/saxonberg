import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The decomposition build's live walk** — the half the wire drive
 * cannot see (review question B3; plan D17).
 *
 * The wire tier (`packages/wire/tests/decomposition*.wire.test.ts`) asserts
 * the state. This is a real Chromium against the real client: the forms a
 * person types parse at the binder (`analyze soundness "old pick" with
 * knife`, `brush "pinch bar" with "wire brush"`, `fit "pick haft" to "old
 * pick"`), and the card and the terminal say the decay in words — at the
 * claims office's rack, and in the turf bank by day.
 */

const CLAIMS = '/world/terminus/hills/rejection/place/claims-office';
const TURF = '/world/moor/turf-bank';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect
    .poll(async () => (await transcript(page)).slice(before.length), { timeout })
    .toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

/**
 * Look until what it adds to the terminal matches. ⚠ The terminal, not the
 * card feed: this client prints a `look` there (the cards' `h3` held only
 * the side list).
 */
async function lookFor(page: Page, what: string, matching: RegExp, timeout = 30_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        const before = await transcript(page);
        await runCommand(page, `look ${what}`);
        await page.waitForTimeout(800);
        body = (await transcript(page)).slice(before.length);
        return body;
      },
      { timeout, intervals: [500, 1000, 2000] },
    )
    .toMatch(matching);
  return body;
}

async function hand(handle: string, template: string): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post('/auth/test-hand', { data: { handle, template } });
    expect(res.ok(), `hand ${template}: ${await res.text()}`).toBe(true);
  } finally {
    await ctx.dispose();
  }
}

/**
 * Move the world clock on to ten in the morning (the test-only clock
 * route the wire harness uses). ⚠ The world boots at midnight, and no
 * carried light in the shipped kit lights a place well enough to read a
 * thing by (the decomposition drive record) — so the walk is by day.
 */
async function toMorning(): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const now = await ctx.post('/auth/test-clock', { data: {} });
    const { now: t } = (await now.json()) as { now: number };
    const tod = ((t % 86_400) + 86_400) % 86_400;
    const wait = (10 * 3600 - tod + 86_400) % 86_400;
    if (wait > 0) {
      const res = await ctx.post('/auth/test-clock', { data: { advance: `${Math.ceil(wait / 60)} minutes` } });
      expect(res.ok(), `clock: ${await res.text()}`).toBe(true);
    }
  } finally {
    await ctx.dispose();
  }
}

const NOT_UNDERSTOOD = /don't understand|known command shape|too many arguments|unknown command/i;

test.describe('the decomposition build, in a browser', () => {
  test('⭐⭐ the claims rack: a punky haft, a blade that tells, a wire brush that scours, a new haft fitted', async ({ browser }) => {
    test.setTimeout(600_000);
    await toMorning();
    const w = await openWorldAs(browser, 'decay-walk', { startLocation: CLAIMS });
    const { page, handle } = w;
    try {
      // No light carried: the walk runs by day (`toMorning`), and two
      // hands are all the stories below have.

      // ── The rack ──
      // The room renders in the terminal, not a card.
      await sayAwaiting(page, 'look', /rack of hire tools/i);
      // ⚠ `me:i:` throughout: the rack holds its own old pick, pinch bar
      // and wire brush. ⚠ HANDED, not taken off the rack: the rack restages
      // only at a boot, and the drive (`decomposition-content.dirty.wire`)
      // proves the rack. The rows are minted through the same applier,
      // decay and all. Two hands: one story at a time.

      // ── The wire brush: unnamed, it binds nothing; named, it scours ──
      await hand(handle, '/world/terminus/hills/rejection/thing/hire-pinch-bar');
      await hand(handle, '/goods/tools/thing/gear/wire-brush');
      expect(await sayAwaiting(page, 'brush me:i:bar', /wire brush/i)).toMatch(/wire brush/i);
      expect(await sayAwaiting(page, 'brush me:i:bar with me:i:brush', /set about|brush|pits/i, 90_000)).not.toMatch(NOT_UNDERSTOOD);
      expect(await lookFor(page, 'me:i:bar', /brushed out of it/, 60_000)).toMatch(/pitted, the rust brushed out of it/);
      await page.screenshot({ path: 'test-results/decomposition-walk/02-scoured.png', fullPage: true });
      await sayAwaiting(page, 'drop me:i:bar', /drop/i);
      await sayAwaiting(page, 'drop me:i:brush', /drop/i);

      // ── The hire pick: the eye reads only "gone soft" ──
      await hand(handle, '/world/terminus/hills/rejection/thing/hire-pick');
      const pick = await lookFor(page, 'me:i:pick', /haft/);
      expect(pick).toMatch(/The haft has gone soft\./);
      expect(pick).not.toMatch(/punky/);

      // ── The blade tells: a knife pressed into the haft ──
      await hand(handle, '/trade/cordage/thing/rigging-knife');
      expect(await sayAwaiting(page, 'analyze soundness me:i:pick with me:i:knife', /The haft is/i)).toMatch(/The haft is (soft|punky)/);
      await page.screenshot({ path: 'test-results/decomposition-walk/03-soundness.png', fullPage: true });
      await sayAwaiting(page, 'drop me:i:knife', /drop/i);

      // ── Rot is cut out: a new haft fitted ──
      await hand(handle, '/trade/carpentry/thing/timber/pick-haft');
      expect(await sayAwaiting(page, 'fit me:i:haft to me:i:pick', /fit|haft|cannot|refus/i, 90_000)).not.toMatch(NOT_UNDERSTOOD);
      // `old`: the haft the fit handed back is a "pick haft" too.
      const refit = await lookFor(page, 'me:i:old', /made of/);
      expect(refit).not.toMatch(/gone soft/);
      await page.screenshot({ path: 'test-results/decomposition-walk/04-refit.png', fullPage: true });
    } finally {
      await w.close();
    }
  });

  test('⭐ the turf bank: a sword out of the peat, whole and wet', async ({ browser }) => {
    test.setTimeout(300_000);
    await toMorning();
    const w = await openWorldAs(browser, 'decay-walk-bog', { startLocation: TURF });
    const { page, handle } = w;
    try {
      // ⚠ The bank KEEPS: once taken (an earlier run), the sword is not laid
      // again. Take it when it is there; otherwise hand one, minted from the
      // same row and its fifty years of peat.
      const room = await sayAwaiting(page, 'look', /You also see|Obvious exits/i);
      if (/peat-dark sword/.test(room)) {
        await sayAwaiting(page, 'get sword', /You (get|take|pick up)/i);
      } else {
        await hand(handle, '/world/moor/thing/bog-sword');
      }
      const sword = await lookFor(page, 'sword', /peat/);
      expect(sword).not.toMatch(/rust|rotted|gone soft/);
      await page.screenshot({ path: 'test-results/decomposition-walk/05-bog-sword.png', fullPage: true });
    } finally {
      await w.close();
    }
  });
});
