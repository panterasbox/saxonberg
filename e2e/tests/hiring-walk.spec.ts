import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle, commandInput } from './helpers';

/**
 * ⭐⭐ The hiring walk — what a player SEES of the facts the wire drive
 * (`hiring.dirty.wire.test.ts`) proves: a real Chromium on the real client.
 *
 *   5  `job ads` → `job apply <#>`, every question answered in the prompt
 *      strip — the optional one skipped with an EMPTY Enter (the W6 fix)
 *   6  the founder's `house applications` → `house appoint … to member` →
 *      `house roster at` the guild names the applicant
 *
 * ⚠ Steps 1–4 (the front page's hiring hall, its phone stacking and its
 * *apply to join* link) retired with the hall (front-page W7/W8): Make's
 * block and *Apply inside* → sign-in → the guild's ad are
 * `front-page-walk.spec.ts` step 14.
 *
 * Run: a test-world server on its own port and vite pointed at it —
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 SAXONBERG_PACKS=…,saxonberg,test-fixtures … server on :2019
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 vite --port 5179
 *   E2E_SERVER_URL=http://localhost:2019 E2E_CLIENT_URL=http://localhost:5179 \
 *     pnpm --filter @saxonberg/e2e exec playwright test hiring-walk
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const MARKET = '/world/testbed/place/market';
const GUILD = '/guild/moderators';

/** Everything the page's transcript says. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

/** Answer the open prompt in the prompt strip — an empty `answer` is a bare Enter. */
async function answer(page: Page, question: string, text: string): Promise<void> {
  // Wait for THIS question in the prompt strip — under load the next prompt
  // lands after a fixed pause, and an early answer meets the last one.
  await expect(page.getByTestId('prompt-question')).toContainText(question, { timeout: 20_000 });
  const input = page.locator('input[placeholder="Type your answer..."], input[placeholder="y / n (or click)"]').first();
  await expect(input).toBeVisible({ timeout: 20_000 });
  if (text !== '') await input.fill(text);
  await input.press('Enter');
}

test.describe('hiring — the walk', () => {
  test.setTimeout(600_000);

  test('an application answered in the prompt strip, and the founder admits it', async ({ browser }) => {
    // Iffy, a player, in the market.
    const iffyHandle = uniqueHandle('hire-walk-iffy');
    const { state } = await mintSession({ handle: iffyHandle, withCharacter: true, startLocation: MARKET });
    const iffyCtx = await browser.newContext({ storageState: state });
    const iffy = await iffyCtx.newPage();
    await iffy.goto(`${CLIENT_URL}/`);
    await expect(async () => {
      if (await commandInput(iffy).isVisible().catch(() => false)) return;
      const enter = iffy.getByRole('button', { name: /^Enter as / }).first();
      if (await enter.isVisible().catch(() => false)) await enter.click().catch(() => {});
      await expect(commandInput(iffy)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    // ── 5: job ads → job apply, answered in the prompt strip ──
    await runCommand(iffy, 'job ads');
    await expect.poll(() => transcript(iffy), { timeout: 15_000 }).toMatch(/\d+\s+Moderators' Guild — by the Moderators' Guild/);
    const n = /(\d+)\s+Moderators' Guild — by the Moderators' Guild/.exec(await transcript(iffy))![1]!;
    await runCommand(iffy, `job apply ${n}`);
    await answer(iffy, "What would you like to do?", 'constable, the Post');
    await answer(iffy, "Have you moderated", 'a walk server, a week');
    await answer(iffy, "Why do you want to?", 'to keep the walk usable');
    await answer(iffy, "Two people are arguing", 'separate them and ask each');
    await answer(iffy, "Anything else", 'no');
    await answer(iffy, "18 or over", 'yes');
    // ⭐ The optional handles question: an EMPTY Enter skips it (W6's fix).
    await answer(iffy, "Off-platform handles", '');
    await expect.poll(() => transcript(iffy), { timeout: 15_000 }).toContain("to the Moderators' Guild is filed");

    // ── 6: the founder decides; the roster names her ──
    // ⚠ Another walk may have seated a test character as Prime Minister: back to the founder by rule.
    const founderSession = await mintSession({ handle: 'founder', withCharacter: true, startLocation: MARKET, vacate: ['prime-minister'] });
    const founder = await enterWorld(browser, founderSession.state);
    try {
      // A person is named once you know them (the shipped reach, kept by the
      // owner): Iffy, in the same market, introduces herself.
      await runCommand(iffy, 'introduce');
      await expect.poll(() => transcript(founder.page), { timeout: 15_000 }).toMatch(new RegExp(`introduces themselves as ${iffyHandle}`, 'i'));
      await runCommand(founder.page, 'house applications');
      await expect.poll(() => transcript(founder.page), { timeout: 15_000 }).toMatch(new RegExp(iffyHandle, 'i'));
      await runCommand(founder.page, `house appoint ${iffyHandle} to member at ${GUILD}`);
      await expect
        .poll(() => transcript(founder.page), { timeout: 15_000 })
        .toMatch(new RegExp(`${iffyHandle} is now a member of the Moderators' Guild`, 'i'));
      await runCommand(founder.page, `house roster at ${GUILD}`);
      await expect
        .poll(() => transcript(founder.page), { timeout: 15_000 })
        .toMatch(new RegExp(`${iffyHandle}\\s+since .+?\\s+wants: constable, the Post`, 'i'));
    } finally {
      await founder.context.close();
      await iffyCtx.close();
    }
  });
});
