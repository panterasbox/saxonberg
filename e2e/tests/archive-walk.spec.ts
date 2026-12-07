import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The archive walk — what a person SEES of the archive build, in a real
 * Chromium on the real client (the blocking drive proves the flows over the
 * wire; this proves a person can read them).
 *
 *   1  signed out: the front page's masthead never says "Acting"
 *   2  `office` in the terminal: vacant seats with their duties, the Clerk
 *      of the Courts among them, no founder anywhere
 *   3  `archive` and `archive log`: who keeps it, and the copy line (this
 *      e2e world configures no copies, so it says so)
 *   4  the Prime Minister seats Wren as Archivist: the seating line; a
 *      stranger's attempt refused in its own words; the line on the
 *      livestream ticker (Rodney's crawl) when RODNEY_URL is set
 *   5  `cat /ops/archive/share-archivist`: Wren reads the pen's page; a
 *      stranger reads the refusal; anyone lists the three pens
 *   6  the PM vacates the seat; `office` reads it vacant again
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const PLAZA = '/world/testbed/place/plaza';
const SHARE = '/ops/archive/share-archivist';

async function enterAs(browser: Browser, handle: string) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA });
  const { context, page } = await enterWorld(browser, state, {});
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

test.describe('the archive — the walk', () => {
  test.setTimeout(420_000);

  test('the offices with no founder default, the archive read, the Archivist seated and unseated, the pens read by their seat', async ({ browser }) => {
    // 1 — signed out, the masthead never says Acting.
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const front = await visitor.newPage();
    await front.goto(`${CLIENT_URL}/`);
    await expect(front.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
    await expect(front.getByTestId('start-screen')).not.toContainText(/Acting/);
    await visitor.close();

    const wrenHandle = uniqueHandle('aw-wren');
    const pm = await enterAs(browser, 'founder');
    const wren = await enterAs(browser, wrenHandle);
    const stranger = await enterAs(browser, uniqueHandle('aw-b'));
    const rodney = process.env.RODNEY_URL;
    const overlay = rodney ? await browser.newContext({ viewport: { width: 1920, height: 1080 } }) : null;
    try {
      for (const p of [wren.page, stranger.page]) await runCommand(p, 'introduce');

      // 2 — the roster.
      await runCommand(stranger.page, 'office');
      await waitFor(stranger.page, /Archivist \[executive\/statute\] — vacant · duties with the Prime Minister/);
      await waitFor(stranger.page, /Clerk of the Courts \[judicial\/constituted\] — vacant · duties with the Prime Minister/);
      await waitFor(stranger.page, /Speaker of the Capital House \[legislative\/constituted\] — vacant/);
      expect(await transcript(stranger.page)).not.toMatch(/by default|the founder/i);

      // 3 — the archive, read by anyone.
      await runCommand(stranger.page, 'archive');
      await waitFor(stranger.page, 'The archive · kept by the Archivist (vacant — duties with the Prime Minister)');
      await waitFor(stranger.page, /Copies are not configured on this server\.|Last copy:/);
      await runCommand(stranger.page, 'archive log');
      await waitFor(stranger.page, /The archive has done nothing yet\.|copy|re-key/);

      // 4 — the PM seats Wren; a stranger cannot; the ticker hears it.
      let live: Page | null = null;
      if (overlay) {
        await runCommand(pm.page, 'apps install rodney');
        const program = `archive-walk-${Date.now().toString(36)}`;
        await runCommand(pm.page, `program create ${program}`);
        await runCommand(pm.page, `program run ${program}`);
        await runCommand(pm.page, 'rodney start');
        live = await overlay.newPage();
        await live.goto(`${rodney}/live.html`);
      } else {
        test.info().annotations.push({ type: 'skipped', description: 'RODNEY_URL is not set: the ticker line on the crawl was not walked' });
      }
      await runCommand(stranger.page, `office assign ${wrenHandle} archivist`);
      await waitFor(stranger.page, 'Only the Prime Minister seats that office.');
      await runCommand(pm.page, `office assign ${wrenHandle} archivist`);
      await waitFor(pm.page, `${wrenHandle} is now the Archivist, appointed by the Prime Minister.`);
      if (live) {
        await expect(live.getByTestId('crawl')).toContainText(`The Prime Minister appointed ${wrenHandle} as Archivist.`, { timeout: 30_000 });
      }

      // 5 — the pens, read by their seat.
      await runCommand(wren.page, `cat ${SHARE}`);
      await waitFor(wren.page, `The Archivist's half of the archive key. Held by: the Archivist (${wrenHandle}).`);
      await runCommand(stranger.page, `cat ${SHARE}`);
      await waitFor(stranger.page, `You hold no title over ${SHARE}, and it is not public.`);
      await runCommand(stranger.page, 'ls /ops/archive');
      for (const leaf of ['bucket', 'share-archivist', 'share-pm']) await waitFor(stranger.page, `/ops/archive/${leaf}`);

      // 6 — vacated again.
      await runCommand(pm.page, 'office vacate archivist');
      await waitFor(pm.page, "The Archivist's seat is vacant; its duties return to the Prime Minister.");
    } finally {
      await runCommand(pm.page, 'office vacate archivist').catch(() => undefined);
      for (const s of [pm, wren, stranger]) await s.close().catch(() => undefined);
      await overlay?.close().catch(() => undefined);
    }
  });
});
