import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle, commandInput } from './helpers';

/**
 * ⭐⭐ The hiring walk — what a stranger and a player SEE of the facts the
 * wire drive (`hiring.dirty.wire.test.ts`) proves: a real Chromium on the
 * real client.
 *
 *   1  signed out, desktop: Make's block — the Moderators' Guild's box, its
 *      members and *membership is unpaid*, the Constabulary, the Saxonberg
 *      Post and the Sergeant at Arms hanging off it with *filled of total*
 *      and pay (the show's paid seat was deleted — standing W4, D42; a paid
 *      seat's line is the client's `FrontBlocks` test),
 *      *Shop hands* under ALSO HIRING; no participant's name
 *   2  signed out, phone width: the block stacks (guild, employers, ALSO
 *      HIRING) with no horizontal scroll
 *   3  *apply to join →* → sign-in (a REAL navigation away and back through
 *      the test seam `/auth/test-return`) → creation → the guild's ad in
 *      the transcript (`job ad <path>`, sent once)
 *   4  signed in, the same link goes straight there
 *   5  `job ads` → `job apply <#>`, every question answered in the prompt
 *      strip — the optional one skipped with an EMPTY Enter (the W6 fix)
 *   6  the founder's `house applications` → `house appoint … to member` →
 *      `house roster at` the guild names the applicant
 *
 * ⚠ Written, NOT run in W6 (no world boots in the build phase).
 *
 * Run: a test-world server on its own port and vite pointed at it —
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 SAXONBERG_PACKS=…,saxonberg,test-fixtures … server on :2019
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 vite --port 5179
 *   E2E_SERVER_URL=http://localhost:2019 E2E_CLIENT_URL=http://localhost:5179 \
 *     pnpm --filter @saxonberg/e2e exec playwright test hiring-walk
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const MARKET = '/world/testbed/place/market';
const GUILD = '/guild/moderators';
const GUILD_AD = '/world/saxonberg/ads/moderators-guild';
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const AD_HEADLINE = "Moderators' Guild — posted by the Moderators' Guild";

/** A signed-out visitor's front page. */
async function visitor(browser: Browser, opts: Parameters<Browser['newContext']>[0] = {}): Promise<Page> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, ...opts });
  const page = await ctx.newPage();
  await page.goto(`${CLIENT_URL}/`);
  await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
  return page;
}

/**
 * Wait for the hiring block, reloading as the page's own poll would: a
 * slice over its budget is ABSENT by design, and a cold world overruns it.
 */
async function hiringBlock(page: Page): Promise<void> {
  for (let i = 0; i < 6; i++) {
    if (await page.getByTestId('hiring').waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) return;
    await page.reload();
  }
  await expect(page.getByTestId('hiring')).toBeVisible();
}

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

  test("the front page's hiring hall, its link through sign-in, and an application answered in the prompt strip", async ({ browser }) => {
    // ── 1: signed out, desktop ──
    const desk = await visitor(browser);
    await hiringBlock(desk);
    await expect(desk.getByTestId('hiring-guild-name')).toHaveText("the Moderators' Guild");
    await expect(desk.getByTestId('hiring-guild-meta')).toContainText(/a private guild · \d+ members? · membership is unpaid/);
    const employers = await desk.getByTestId('hiring-employer').allInnerTexts();
    expect(employers.join('\n')).toMatch(/The Constabulary[\s\S]*constable · \d+ of 5 seats filled[\s\S]*unpaid/);
    expect(employers.join('\n')).toMatch(/the Saxonberg Post[\s\S]*moderator · \d+ of 2 seats filled[\s\S]*unpaid/i);
    expect(employers.join('\n')).toMatch(/the Sergeant at Arms[\s\S]*floor-deputy · \d+ of 3 seats filled[\s\S]*unpaid/i);
    expect(employers.join('\n')).not.toContain("Pantera's Box Studios");
    await expect(desk.getByTestId('hiring-also')).toContainText('Shop hands · the testbed chandlery');
    // The block sits in Make's chamber, and nothing in it is a person.
    await expect(desk.getByTestId('chambers').locator('li', { hasText: 'Make' }).getByTestId('hiring')).toBeVisible();
    expect(await desk.getByTestId('hiring').locator('[title]').count()).toBe(0);

    // ── 2: signed out, phone width — stacked, no horizontal scroll ──
    const phone = await visitor(browser, PHONE);
    await hiringBlock(phone);
    const y = async (id: string): Promise<number> => (await phone.getByTestId(id).first().boundingBox())!.y;
    expect(await y('hiring-guild')).toBeLessThan(await y('hiring-employer'));
    expect(await y('hiring-employer')).toBeLessThan(await y('hiring-also'));
    expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await phone.context().close();

    // ── 3: apply to join → sign-in → creation → the ad ──
    const newcomer = uniqueHandle('hire-walk-new');
    await desk.route('**/auth/google', (route) =>
      route.fulfill({
        status: 302,
        headers: { location: `${SERVER_URL}/auth/test-return?handle=${newcomer}&provider=google` },
      }),
    );
    await desk.getByTestId('hiring-apply').click();
    await expect(desk).toHaveURL(/#fp-signin$/);
    // The link names the ad by path; the page kept it and took it out of the bar.
    await expect(desk).not.toHaveURL(/[?&]ad=/); // retried: the reloaded page strips it after mount
    await desk.getByTestId('provider-google').click();
    const confirm = desk.getByTestId('chargen-confirm');
    await expect(confirm).toBeVisible({ timeout: 60_000 });
    for (const label of ['Human', 'Female', 'they/them', 'use this name']) {
      const el = desk.getByRole('button', { name: label, exact: true });
      if (await el.isVisible().catch(() => false)) {
        await el.click();
        await desk.waitForTimeout(500);
      }
    }
    await expect(confirm).toBeEnabled({ timeout: 30_000 });
    await confirm.click();
    await expect(commandInput(desk)).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => transcript(desk), { timeout: 30_000 }).toContain(AD_HEADLINE);
    await desk.context().close();

    // ── 4: signed in, straight there ──
    const iffyHandle = uniqueHandle('hire-walk-iffy');
    const { state } = await mintSession({ handle: iffyHandle, withCharacter: true, startLocation: MARKET });
    const iffyCtx = await browser.newContext({ storageState: state });
    const iffy = await iffyCtx.newPage();
    await iffy.goto(`${CLIENT_URL}/?ad=${encodeURIComponent(GUILD_AD)}`);
    await expect(async () => {
      if (await commandInput(iffy).isVisible().catch(() => false)) return;
      const enter = iffy.getByRole('button', { name: /^Enter as / }).first();
      if (await enter.isVisible().catch(() => false)) await enter.click().catch(() => {});
      await expect(commandInput(iffy)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect.poll(() => transcript(iffy), { timeout: 30_000 }).toContain(AD_HEADLINE);
    // Once: a reload asks nothing more.
    const asked = (await transcript(iffy)).split(AD_HEADLINE).length - 1;
    expect(asked).toBe(1);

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
    await expect.poll(() => transcript(iffy), { timeout: 15_000 }).toContain("Applied to join the Moderators' Guild");

    // ── 6: the founder decides; the roster names her ──
    const founderSession = await mintSession({ handle: 'founder', withCharacter: true, startLocation: MARKET });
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
