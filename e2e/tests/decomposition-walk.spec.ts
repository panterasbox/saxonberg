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

const CLAIMS = '/world/terminus/rejection/place/claims-office';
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

/** The inspection cards' bodies, newest last. */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h3')].map((h) => {
      const box = h.closest('article,section,div[class*=card],div[class*=Card]') ?? h.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

/** Re-look until a card matches. */
async function lookFor(page: Page, what: string, matching: RegExp, timeout = 30_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        await runCommand(page, `look ${what}`);
        body = (await cards(page)).reverse().find((c) => matching.test(c)) ?? '';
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

const NOT_UNDERSTOOD = /don't understand|known command shape|too many arguments|unknown command/i;

test.describe('the decomposition build, in a browser', () => {
  test('⭐⭐ the claims rack: a punky haft, a blade that tells, a wire brush that scours, a new haft fitted', async ({ browser }) => {
    test.setTimeout(600_000);
    const w = await openWorldAs(browser, 'decay-walk', { startLocation: CLAIMS });
    const { page, handle } = w;
    try {
      // A light: the world boots at midnight.
      await hand(handle, '/world/terminus/rejection/thing/glowcap-jar');

      // ── The rack ──
      expect(await lookFor(page, '', /claims office/i)).toMatch(/rack of hire tools/i);
      await page.screenshot({ path: 'test-results/decomposition-walk/01-rack.png', fullPage: true });

      // ── The hire pick: the eye reads only "gone soft" ──
      expect(await sayAwaiting(page, 'get "old pick"', /You (get|take|pick up)|don't see/i)).not.toMatch(NOT_UNDERSTOOD);
      const pick = await lookFor(page, '"old pick"', /haft/);
      expect(pick).toMatch(/The haft has gone soft\./);
      expect(pick).not.toMatch(/punky/);

      // ── The blade: no knife, the route is named; with one, it tells ──
      expect(await sayAwaiting(page, 'analyze soundness "old pick"', /blade|knife/i)).toMatch(/Press a blade into it/);
      await hand(handle, '/trade/cordage/thing/rigging-knife');
      expect(await sayAwaiting(page, 'analyze soundness "old pick" with knife', /The haft is/i)).toMatch(/The haft is (soft|punky)/);
      await page.screenshot({ path: 'test-results/decomposition-walk/02-soundness.png', fullPage: true });

      // ── The wire brush: unnamed, it binds nothing; named, it scours ──
      expect(await sayAwaiting(page, 'get "pinch bar"', /You (get|take|pick up)|don't see/i)).not.toMatch(NOT_UNDERSTOOD);
      expect(await sayAwaiting(page, 'get "wire brush"', /You (get|take|pick up)|don't see/i)).not.toMatch(NOT_UNDERSTOOD);
      expect(await sayAwaiting(page, 'brush "pinch bar"', /wire brush/i)).toMatch(/wire brush/i);
      expect(await sayAwaiting(page, 'brush "pinch bar" with "wire brush"', /set about|brush|pits/i, 90_000)).not.toMatch(NOT_UNDERSTOOD);
      expect(await lookFor(page, '"pinch bar"', /brushed out of it/, 60_000)).toMatch(/pitted, the rust brushed out of it/);
      await page.screenshot({ path: 'test-results/decomposition-walk/03-scoured.png', fullPage: true });

      // ── Rot is cut out: a new haft fitted ──
      await hand(handle, '/trade/carpentry/thing/pick-haft');
      expect(await sayAwaiting(page, 'fit "pick haft" to "old pick"', /fit|haft|cannot|refus/i, 90_000)).not.toMatch(NOT_UNDERSTOOD);
      const refit = await lookFor(page, '"old pick"', /made of/);
      expect(refit).not.toMatch(/gone soft/);
      await page.screenshot({ path: 'test-results/decomposition-walk/04-refit.png', fullPage: true });
    } finally {
      await w.close();
    }
  });

  test('⭐ the turf bank: a sword out of the peat, whole and wet', async ({ browser }) => {
    test.setTimeout(300_000);
    const w = await openWorldAs(browser, 'decay-walk-bog', { startLocation: TURF });
    const { page, handle } = w;
    try {
      await hand(handle, '/world/terminus/rejection/thing/glowcap-jar');
      expect(await lookFor(page, '', /turf bank/i)).toMatch(/sword/i);
      expect(await sayAwaiting(page, 'get sword', /You (get|take|pick up)|don't see/i)).not.toMatch(NOT_UNDERSTOOD);
      const sword = await lookFor(page, 'sword', /peat/);
      expect(sword).not.toMatch(/rust|rotted|gone soft/);
      await page.screenshot({ path: 'test-results/decomposition-walk/05-bog-sword.png', fullPage: true });
    } finally {
      await w.close();
    }
  });
});
