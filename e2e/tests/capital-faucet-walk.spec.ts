import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The capital faucet walk — what a person SEES of one standing, in a real
 * Chromium on the real client (the blocking drive proves the gift flows over
 * the wire, with the staged platforms; this proves a person can read them).
 *
 *   1  signed out: the front page's footer opens the terms — the draft,
 *      not in effect
 *   2  a citizen reads `standing terms`; `standing post fund` is refused
 *      in its own words
 *   3  the Receiver-General's duties (vacant — the Prime Minister's) post
 *      the terms; the web page now says version 1
 *   4  `standing` shows the Fund line; `--ledger` and `--held` say so
 *      when there is nothing
 *   5  the Prime Minister awards Make standing; it is on the person's
 *      ledger; it is reversed
 *   6  the terms are withdrawn; the web page says withdrawn
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const PLAZA = '/world/testbed/place/plaza';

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

/** The terms page, signed out, as a visitor reads it. */
async function termsPage(browser: Browser): Promise<{ heading: string; close: () => Promise<void> }> {
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await visitor.newPage();
  await page.goto(`${CLIENT_URL}/?terms`);
  const heading = page.getByTestId('terms-heading');
  await expect(heading).toBeVisible({ timeout: 30_000 });
  return { heading: (await heading.innerText()).trim(), close: () => visitor.close() };
}

test.describe('the capital faucet — the walk', () => {
  test.setTimeout(420_000);

  test('the terms on the web and in game, posted and withdrawn; the Fund line; a merit award and its reversal', async ({ browser }) => {
    // 1 — signed out: the footer's link, then the draft.
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const front = await visitor.newPage();
    await front.goto(`${CLIENT_URL}/`);
    await expect(front.getByTestId('footer-terms')).toBeVisible({ timeout: 30_000 });
    await front.getByTestId('footer-terms').click();
    await expect(front.getByTestId('terms-heading')).toContainText('DRAFT, not in effect', { timeout: 30_000 });
    await expect(front.getByTestId('terms')).toContainText('Alpha standing is not property.');
    await visitor.close();

    const wrenHandle = uniqueHandle('cw-wren');
    const pm = await enterAs(browser, 'founder');
    const wren = await enterAs(browser, wrenHandle);
    try {
      // 2 — a citizen reads the terms; posting is not theirs.
      await runCommand(wren.page, 'standing terms');
      await waitFor(wren.page, /Alpha capital terms — DRAFT, not in effect\./);
      await runCommand(wren.page, 'standing post fund');
      await waitFor(wren.page, "Posting the terms is the Receiver-General's act.");

      // 3 — the vacant seat's duties post them; the web reads version 1.
      await runCommand(pm.page, 'standing post fund');
      await waitFor(pm.page, /Posted: the alpha capital terms, version \d+, in effect from \d\d:\d\d/);
      const posted = await termsPage(browser);
      expect(posted.heading).toMatch(/version \d+, in effect since/);
      await posted.close();

      // 4 — the Fund line; nothing yet on the ledger, nothing held.
      await runCommand(wren.page, 'standing');
      await waitFor(wren.page, /Fund \(capital\): [▮▯]{5} alpha — \d+\.\d\d units/);
      await runCommand(wren.page, 'standing --held');
      await waitFor(wren.page, "Nothing held — your linked accounts' support is all counted.");

      // 5 — a merit award, read on the person's ledger, then reversed.
      await runCommand(pm.page, `standing award make ${wrenHandle} 5 built the harbor survey`);
      await waitFor(pm.page, /Awarded: 5\.00 units of Make standing to .+ \(#(\d{4})\) — built the harbor survey\./);
      const id = /\(#(\d{4})\) — built the harbor survey/.exec(await transcript(pm.page))![1]!;
      await runCommand(wren.page, 'standing --ledger');
      await waitFor(wren.page, /awarded by .+: built the harbor survey \(Make\) → 5\.00 units/);
      await runCommand(wren.page, `standing award make ${wrenHandle} 5 me`);
      await waitFor(wren.page, 'Awarding make standing is the act of the office that keeps it.');
      await runCommand(pm.page, `standing reverse ${id} appeal-1 not hers`);
      await waitFor(pm.page, new RegExp(`Reversed: −5\\.00 units from .+'s line #${id} of`));

      // 6 — withdrawn, in game and on the web.
      await runCommand(pm.page, 'standing withdraw fund');
      await waitFor(pm.page, /Withdrawn: the alpha capital terms, from \d\d:\d\d\./);
      const withdrawn = await termsPage(browser);
      expect(withdrawn.heading).toMatch(/withdrawn/);
      await withdrawn.close();
    } finally {
      await runCommand(pm.page, 'standing withdraw fund').catch(() => undefined);
      for (const s of [pm, wren]) await s.close().catch(() => undefined);
    }
  });
});
