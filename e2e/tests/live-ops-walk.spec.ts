import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { mintSession, enterWorld, runCommand, uniqueHandle, tipText } from './helpers';

/**
 * ⭐⭐ The live-ops walk — what a person SEES of live ops, in a real
 * Chromium on the real client (the blocking drive proves the flows over the
 * wire; this proves a person can read them), through ONE real restart.
 *
 *   1  signed out: the front page's footer names the version, and the kept
 *      notice says *Your characters and what they own are kept.*
 *   2  the status bar's right end reads the version, and its tooltip the
 *      build and its day
 *   3  the phone: the pull-down's version line, the same version
 *   4  the news card shows a changelog the Office of the PM posted, and the
 *      front page carries it (ruling 13)
 *   5  `reboot in 1m`: the status bar counts, the phone shows the banner
 *      across the top
 *   6  through the zero and a real restart: the reboot line while it is
 *      down, the page refreshes ITSELF onto the newer client the box now
 *      serves, and the new page says *The world is back.*
 *
 * ⚠ Needs a server that comes back by itself (the box's `Restart=always`)
 * and a client build to differ: run the server in a loop with a
 * `CLIENT_DIST` whose `build.json` the walk rewrites, and the client with
 * `VITE_BUILD_SHA` equal to that file's first sha —
 *
 *   E2E_CLIENT_DIST=<dir> E2E_BUNDLE_SHA=<sha> E2E_SERVER_URL=… E2E_CLIENT_URL=…
 *
 * (the recipe is in the plan's drive record). Without them it skips.
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const DIST = process.env.E2E_CLIENT_DIST ?? '';
const BUNDLE = process.env.E2E_BUNDLE_SHA ?? '';
const HALL = '/world/testbed/building/place/hall';
const PHONE_CONTEXT = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

async function enterAs(browser: Browser, handle: string, contextOptions = {}) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: HALL });
  const { context, page } = await enterWorld(browser, state, contextOptions);
  return { page, close: () => context.close() };
}

/** Everything the page's transcript says, one line per frame. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

async function waitFor(page: Page, text: string | RegExp, timeout = 20_000): Promise<void> {
  if (typeof text === 'string') await expect.poll(() => transcript(page), { timeout }).toContain(text);
  else await expect.poll(() => transcript(page), { timeout }).toMatch(text);
}

test.describe('live ops — the walk', () => {
  test.skip(!DIST || !BUNDLE, 'E2E_CLIENT_DIST and E2E_BUNDLE_SHA name the served client (see the header)');
  test.setTimeout(2_700_000);

  test('the version everywhere, a changelog in the news, a countdown, and a real reboot the page comes back from by itself', async ({ browser }) => {
    writeFileSync(join(DIST, 'build.json'), JSON.stringify({ sha: BUNDLE }));

    // 1 — signed out: the footer's version and the alpha line (front-page W7).
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const front = await visitor.newPage();
    await front.goto(`${CLIENT_URL}/`);
    await expect(front.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
    const footer = front.getByTestId('footer-version');
    await expect(footer).toHaveText(/^Saxonberg \d{4}\.\d{2} · alpha$/, { timeout: 15_000 });
    const version = ((await footer.textContent()) ?? '').replace(/^Saxonberg /, '');
    await expect(front.getByTestId('alpha-line')).toHaveText(
      'Saxonberg is in alpha. Your characters and what they own may not carry over to beta.',
    );
    await expect(front.getByTestId('reset-notice')).toHaveCount(0);

    const pm = await enterAs(browser, 'founder');
    const phone = await enterAs(browser, uniqueHandle('low-ph'), PHONE_CONTEXT);
    try {
      // 2 — the status bar's right end and its tooltip.
      const spot = pm.page.getByTestId('status-version');
      await expect(spot).toHaveText(version, { timeout: 20_000 });
      expect(await tipText(pm.page, spot)).toMatch(
        new RegExp(`^Saxonberg ${version.replace('.', '\\.')} — build [0-9a-f]{7}, \\d{1,2} [A-Z][a-z]{2}\\.$`),
      );
      // The help's first line names the same version.
      await runCommand(pm.page, 'help');
      await waitFor(pm.page, `Saxonberg ${version}`);

      // 3 — the phone's pull-down.
      await phone.page.getByTestId('shelf-grab').click();
      await expect(phone.page.getByTestId('pulldown-version')).toHaveText(`Saxonberg ${version}`, { timeout: 15_000 });
      await phone.page.getByTestId('shelf-grab').click();

      // 4 — a changelog from the Office: the news card, and the front page.
      const headline = `The week's changes, walked ${Date.now().toString(36)}`;
      await runCommand(pm.page, 'house appoint me to communications-director at /compact/executive/organization/prime-minister');
      await waitFor(pm.page, /is now communications-director at the Office of the Prime Minister\./);
      await runCommand(
        pm.page,
        `press post "${headline}" --body "The box follows master; a reboot says it is a reboot." --kind changelog --as /compact/executive/organization/prime-minister`,
      );
      // Published first: the phone reads the wire as it stands when it asks.
      await waitFor(pm.page, /Published release/);
      await runCommand(phone.page, 'press');
      const releases = phone.page.getByTestId('card-releases').last();
      await expect(releases).toContainText(headline, { timeout: 20_000 });
      // The headline opens its body (the card keeps nothing else to click).
      await expect(async () => {
        await releases.getByRole('button', { name: headline }).click();
        await expect(releases).toContainText('The box follows master; a reboot says it is a reboot.', { timeout: 2_000 });
      }).toPass({ timeout: 20_000 });
      await front.reload();
      await expect(front.getByTestId('start-screen')).toContainText(headline, { timeout: 30_000 });
      await visitor.close();

      // 5 — a countdown on screen: the status bar and the phone's banner.
      await runCommand(pm.page, 'reboot in 1m --reason "the walk"');
      await expect(spot).toHaveText(/^Reboot in 1 min$/, { timeout: 20_000 });
      await expect(phone.page.getByTestId('reboot-banner')).toHaveText(/^Reboot in 1 min$/, { timeout: 20_000 });

      // 6 — the box now serves a newer client; the zero; the reboot line; back by itself.
      writeFileSync(join(DIST, 'build.json'), JSON.stringify({ sha: `${BUNDLE}-newer` }));
      for (const p of [pm.page, phone.page]) await p.evaluate(() => ((window as unknown as { __walk: number }).__walk = 1));
      await expect(pm.page.getByTestId('reboot-line')).toContainText(/^Rebooting/, { timeout: 120_000 });
      for (const p of [pm.page, phone.page]) {
        // The page reloaded itself (the marker is gone) and the new one says the world is back.
        await expect
          .poll(() => p.evaluate(() => (window as unknown as { __walk?: number }).__walk ?? 0).catch(() => 1), { timeout: 2_100_000, intervals: [3_000] })
          .toBe(0);
        await expect(p.getByPlaceholder('Enter command...')).toBeVisible({ timeout: 120_000 });
        await waitFor(p, `The world is back. Saxonberg ${version}.`, 60_000);
      }
      // Still the old bundle (a dev server), so the newer client is offered — once — and nothing reloads again.
      await waitFor(pm.page, 'A newer Saxonberg is ready — refresh when convenient.', 30_000);
      await pm.page.evaluate(() => ((window as unknown as { __walk: number }).__walk = 2));
      await runCommand(pm.page, 'update');
      await waitFor(pm.page, /live since/);
      expect(await pm.page.evaluate(() => (window as unknown as { __walk?: number }).__walk)).toBe(2);
    } finally {
      writeFileSync(join(DIST, 'build.json'), JSON.stringify({ sha: BUNDLE }));
      for (const s of [pm, phone]) await s.close().catch(() => undefined);
    }
  });
});
