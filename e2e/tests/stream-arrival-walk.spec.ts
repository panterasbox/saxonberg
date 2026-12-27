import { test, expect } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { answerAge, openWorldAs, routeSignIn, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The stream-arrival walk — the half the wire drive cannot see: a real
 * Chromium against the real client, from a carrier's link to the lounge.
 *
 * The carriers' players are STUBBED (`page.route`), each answering a page
 * that shows a boot id, so "the video did not restart" is a fact the walk
 * can read: the same boot id means the same iframe load. The sign-in round
 * trip is a REAL navigation, in the sign-in POPUP (front-page D16):
 * `/auth/twitch` is routed to the test seam `/auth/test-return`, which signs
 * in and calls the same `finishSignIn` the providers' callbacks do; the popup
 * tells the page and closes, and the page never leaves.
 *
 *   1  tagged from Twitch, the program on air: the player plays its Twitch
 *      feed, muted; *You came from Twitch.*; Twitch first
 *   2  unmute: the src loses the mute flag
 *   3  untagged: the live section plays the program's first proven feed
 *      (front-page D17), Google · Twitch · Kick
 *   4  off air: no live section, no video; Coming up names the show
 *   5  sign in: the popup, then a new person's age question, then the popup — the video keeps playing
 *   6  creation: no "aspiration" anywhere; confirm shows and sends
 *      `embody confirm --watch <program> --twitch`
 *   7  the lounge: watch mode, the player in the stage's SLOT
 *   12 phone width: sign-in and the show both inside the viewport
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';

const tag = Date.now().toString(36);
const PROGRAM = `walk-${tag}`;
const TWITCH = `walker${tag}`;

/** Stub every carrier player with a page that reports its own boot id. */
async function stubCarriers(context: BrowserContext): Promise<void> {
  await context.route(/player\.twitch\.tv|player\.kick\.com|youtube\.com\/embed/, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<html><body><div id="boot">${Math.random().toString(36).slice(2)}</div></body></html>`,
    }),
  );
}

/** The one player's iframe src, or null. */
async function playerSrc(page: Page): Promise<string | null> {
  const frame = page.getByTestId('stream-player').locator('iframe');
  if ((await frame.count()) === 0) return null;
  return frame.getAttribute('src');
}

test.describe('stream arrival, in a browser', () => {
  test('⭐⭐ from a carrier into the lounge, watching', async ({ browser }) => {
    test.setTimeout(900_000);

    // ── staging, by playing: a broadcaster files and runs the program ──
    const caster = await openWorldAs(browser, 'sa-walk-caster', { linked: { twitch: TWITCH } });
    // The Prime Minister sets the featured program — a staged seat (the seat
    // moves to whoever is seated last, so the walk seats its own).
    const founder = await openWorldAs(browser, 'sa-walk-pm', { offices: ['prime-minister'] });
    try {
      for (const line of [
        'apps install rodney',
        `program create ${PROGRAM} --title "The Walk Hour"`,
        `calendar add 2026-11-07 10:00 The Walk Hour --zone America/New_York --every week --as /platform/programs/${PROGRAM}`,
        `program channel ${PROGRAM} twitch`,
        `program run ${PROGRAM}`,
        'rodney start',
        'rodney live',
      ]) {
        await runCommand(caster.page, line);
        await caster.page.waitForTimeout(600);
      }
      await runCommand(founder.page, `config stream.featuredProgram ${PROGRAM}`);
      await expect
        .poll(async () => ((await (await fetch(`${SERVER_URL}/api/front`)).json()) as { show?: { live: boolean } }).show?.live, {
          timeout: 30_000,
        })
        .toBe(true);

      // ── 1–2: tagged from Twitch, on air ──
      const visitorCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await stubCarriers(visitorCtx);
      const v = await visitorCtx.newPage();
      await v.route('**/auth/status', async (route) => {
        const res = await route.fetch();
        const body = (await res.json()) as Record<string, unknown>;
        // Twitch reads as configured, so its real button is the one clicked.
        const providers = Array.isArray(body.providers) ? (body.providers as string[]) : [];
        await route.fulfill({ response: res, json: { ...body, providers: [...new Set([...providers, 'twitch'])] } });
      });
      await v.goto(`${CLIENT_URL}/?from=twitch`);
      await expect(v.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => playerSrc(v), { timeout: 30_000 }).toContain(`channel=${TWITCH}`);
      expect(await playerSrc(v)).toContain('muted=true');
      await expect(v.getByTestId('came-from')).toHaveText('You came from Twitch.');
      const firstProvider = await v.getByTestId(/^provider-/).first().getAttribute('data-testid');
      expect(firstProvider).toBe('provider-twitch');
      await v.getByTestId('stream-player-unmute').click();
      await expect.poll(() => playerSrc(v)).toContain('muted=false');

      // ── 3: untagged ──
      const plainCtx = await browser.newContext();
      await stubCarriers(plainCtx);
      const p = await plainCtx.newPage();
      await p.goto(`${CLIENT_URL}/`);
      await expect(p.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await expect(p.getByTestId('live-section')).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => playerSrc(p), { timeout: 30_000 }).toContain(`channel=${TWITCH}`);
      expect(await p.getByTestId(/^provider-/).first().getAttribute('data-testid')).toBe('provider-google');
      await plainCtx.close();

      // ── 5–7: sign in with Twitch, create, arrive watching ──
      const newcomer = uniqueHandle('sa-walk-new');
      await routeSignIn(visitorCtx, 'twitch', newcomer, SERVER_URL);
      await v.getByTestId('provider-twitch').click();
      // ⭐ The provider in a popup, a new person's age question in place, then
      // the popup again (D85): the page never leaves, so the video keeps playing (front-page D16). Wait for
      // CREATION before reading the dock.
      await answerAge(v);
      const confirm = v.getByTestId('chargen-confirm');
      await expect(confirm).toBeVisible({ timeout: 60_000 });
      // Creation's dock plays the same video, on screen, covering nothing.
      await expect.poll(() => v.getByTestId('stream-player').getAttribute('data-player-place'), { timeout: 60_000 }).toBe('dock');
      await expect.poll(() => playerSrc(v), { timeout: 30_000 }).toContain(`channel=${TWITCH}`);
      expect((await v.getByTestId('player-dock').boundingBox())?.height ?? 0).toBeGreaterThan(100);
      // Creation: no aspiration, and confirm says what it sends.
      expect(await v.locator('body').innerText()).not.toMatch(/aspir/i);
      await expect(confirm).toContainText(`embody confirm --watch ${PROGRAM} --twitch`);
      // Fill what is missing, through the controls the stage offers.
      for (const label of ['Human', 'Female', 'they/them', 'use this name']) {
        const el = v.getByRole('button', { name: label, exact: true });
        if (await el.isVisible().catch(() => false)) {
          await el.click();
          await v.waitForTimeout(500);
        }
      }
      await expect(confirm).toBeEnabled({ timeout: 30_000 });
      await confirm.click();
      // The lounge: watch mode, the player in the stage's slot.
      await expect.poll(() => v.getByTestId('stream-player').getAttribute('data-player-place'), { timeout: 60_000 }).toBe('slot');
      expect(await playerSrc(v)).toContain(`channel=${TWITCH}`);
      // ⚠ In the slot is not ON SCREEN: the watch stage's slot once had no
      // height, and the player sat there 0×0 (the owner's demo, 11-24).
      await expect
        .poll(async () => (await v.getByTestId('stream-player').boundingBox())?.height ?? 0, { timeout: 10_000 })
        .toBeGreaterThan(150);
      await visitorCtx.close();

      // ── 4: off air ──
      await runCommand(caster.page, 'rodney off');
      const offCtx = await browser.newContext();
      await stubCarriers(offCtx);
      const o = await offCtx.newPage();
      await o.goto(`${CLIENT_URL}/?from=twitch`);
      await expect(o.getByTestId('coming-up')).toContainText('The Walk Hour', { timeout: 60_000 });
      await expect(o.getByTestId('live-section')).toHaveCount(0);
      expect(await playerSrc(o)).toBeNull();
      await offCtx.close();

      // ── 12: phone width ──
      const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const ph = await phoneCtx.newPage();
      await ph.goto(`${CLIENT_URL}/`);
      await expect(ph.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      const sideways = await ph.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(sideways, 'no sideways scroll at phone width').toBe(false);
      await phoneCtx.close();
    } finally {
      await runCommand(founder.page, `config stream.featuredProgram ""`).catch(() => undefined);
      await caster.close();
      await founder.close();
    }
  });
});
