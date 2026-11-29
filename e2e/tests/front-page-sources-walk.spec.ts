import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { openWorldAs, runCommand, uniqueHandle, mintSession, commandInput } from './helpers';

/**
 * ⭐⭐ The front-page-sources walk — what a stranger SEES of the facts the
 * wire drive proves: a real Chromium on the real client, signed out.
 *
 *   1  the page paints sign-in with `/api/front` blocked, and again with it
 *      answering
 *   2  the masthead at the top (the seat holder, Acting while the founder's);
 *      the show's host line: the host's Compact character, no seat
 *   3  *From the Office of the Prime Minister*: date + headline, the repost
 *      line, the archive link → the archive → back
 *   4  *Coming up* in two time zones: one event, two labelled times
 *   5  (the Play block left with demand, D21r — asserted absent)
 *   6  the footer: Discord and Privacy set, the public record not
 *   7  phone width: no horizontal scroll; sign-in, the show, the chambers
 *      then the notices and the calendar
 *   8  character select: the figures on the Compact card; *Play as my
 *      Compact character* enters as that one and makes it the Compact
 *      character (`play <id> --compact`); the front page names the new one
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const SHOTS = process.env.FPS_WALK_SHOTS ?? '';

const tag = Date.now().toString(36);
const EXECUTIVE = '/compact/executive';
const NOTICE = `Walk notice ${tag}`;
const EVENT = `Walk town meeting ${tag}`;
const REPOST = `Walk repost ${tag}`;

/** Next Tuesday's civil date (at least one day out). */
function nextTuesday(): string {
  const now = new Date();
  const ahead = ((2 - now.getUTCDay() + 7) % 7) || 7;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ahead)).toISOString().slice(0, 10);
}

/** The program a test handle's broadcaster runs — `TestHooks.programNameFor`. */
function programOf(handle: string): string {
  return handle.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
}

async function frontBody(): Promise<{ masthead?: { name: string; seat?: string; acting?: boolean }; show?: { host?: { name: string } } }> {
  const res = await fetch(`${SERVER_URL}/auth/test-front?now=${Date.now()}`);
  return (await res.json()) as { masthead?: { name: string; seat?: string; acting?: boolean }; show?: { host?: { name: string } } };
}

/** A signed-out visitor's page. */
async function visitor(browser: Browser, opts: Parameters<Browser['newContext']>[0] = {}): Promise<Page> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, ...opts });
  const page = await ctx.newPage();
  await page.goto(`${CLIENT_URL}/`);
  await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
  return page;
}

/**
 * Wait for the show's host line, reloading as the page's own 60 s poll
 * would: a slice over its 4000 ms budget is ABSENT by design (D28, D28b), and a
 * busy world overruns it now and then.
 */
async function hostLine(page: Page): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const host = page.getByTestId('show-host');
    if (await host.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)) return host.innerText();
    await page.reload();
    await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
  }
  return '';
}

async function send(page: Page, line: string): Promise<void> {
  await runCommand(page, line);
  await page.waitForTimeout(700);
}

test.describe('front-page sources, in a browser', () => {
  test('⭐⭐ a stranger reads who runs it, what was said, what is coming and what is needed', async ({ browser }) => {
    test.setTimeout(900_000);

    // ── staging, by playing ──
    // The host: two characters, the program run by the first. The pen: the
    // Prime Minister's seat, a communications appointment, the settings.
    const hostHandle = uniqueHandle('fps-walk-host');
    await mintSession({ handle: hostHandle, withCharacter: true, characters: 2, streamer: true });
    const pen = await openWorldAs(browser, 'fps-walk-pen', { offices: ['prime-minister'] });
    const program = programOf(hostHandle);
    try {
      for (const line of [
        `config stream.featuredProgram ${program}`,
        'config front.discordUrl https://discord.gg/panterasbox',
        'config front.privacyUrl https://example.org/privacy',
        'config front.publicRecordUrl ""',
        `house appoint me to communications-director at ${EXECUTIVE}`,
        // Quoted on purpose: the quotes are syntax, never the headline (review 11-28).
        `press post "${NOTICE}" --as ${EXECUTIVE} --kind notice`,
        // ⭐ W8: an event's date is an entry on the Office's calendar.
        `calendar add ${nextTuesday()} 19:00 ${EVENT} --zone America/Los_Angeles --as ${EXECUTIVE}`,
        `press post ${REPOST} --as ${EXECUTIVE} --kind repost --source "the Terminus Gazette"`,
      ]) {
        await send(pen.page, line);
      }
      // The host's program airs Saturdays — weekly on its calendar, from a
      // past Saturday; staged by its own runner.
      const host = await mintSession({ handle: hostHandle, withCharacter: true, characters: 2 });
      const hostCtx = await browser.newContext({ storageState: host.state });
      const hp = await hostCtx.newPage();
      await hp.goto(`${CLIENT_URL}/`);
      await expect(hp.getByTestId('roster-screen')).toBeVisible({ timeout: 30_000 });
      // Two characters: the list opens on no detail — pick the first card.
      await expect(async () => {
        await hp.locator('[data-testid^="roster-card-"]').first().click();
        await hp.getByRole('button', { name: /^Enter as / }).first().click();
        await expect(hp.getByPlaceholder('Enter command...')).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 30_000 });
      await send(
        hp,
        `calendar add 2026-11-07 10:00 The walk show ${tag} --zone America/Los_Angeles --every week --as /platform/programs/${program}`,
      );
      await hostCtx.close();
      await expect.poll(async () => (await frontBody()).show?.host?.name, { timeout: 30_000 }).toBe(hostHandle);

      // The real read memoizes its non-show slices 15 s: let the staging land.
      await new Promise((r) => setTimeout(r, 16_000));

      // ── 1: sign-in paints with the read blocked ──
      const blockedCtx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      await blockedCtx.route('**/api/front**', (route) => route.abort());
      const blocked = await blockedCtx.newPage();
      await blocked.goto(`${CLIENT_URL}/`);
      await expect(blocked.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await expect(blocked.getByTestId('provider-google')).toBeVisible();
      await expect(blocked.getByTestId('guest-button')).toBeVisible();
      await expect(blocked.getByTestId('show-band')).toHaveCount(0);
      await expect(blocked.getByTestId('world-needs')).toHaveCount(0);
      await blockedCtx.close();

      // ── 2–6: the page, answering ──
      const v = await visitor(browser, { viewport: { width: 1440, height: 1000 }, timezoneId: 'America/New_York' });
      expect(await hostLine(v)).toBe(hostHandle);
      await expect(v.getByTestId('show-seat')).toHaveCount(0);
      // ⭐ The masthead (owner review 11-29): the Prime Minister's seat holder at
      // the TOP of the page, in the identity band beside the wordmark — what the
      // read says, word for word.
      const mast = (await frontBody()).masthead;
      expect(mast, 'the read names the seat holder').toBeTruthy();
      const masthead = v.getByTestId('masthead');
      await expect(masthead).toBeVisible();
      await expect(v.getByTestId('masthead-name')).toHaveText(mast!.name);
      await expect(v.getByTestId('masthead-seat')).toHaveText(
        new RegExp(`^${mast!.acting ? 'Acting ' : ''}Prime Minister$`, 'i'),
      );
      const top = await masthead.boundingBox();
      expect(top && top.y, 'at the top of the page').toBeLessThan(200);
      const html = await v.content();
      expect(html).not.toContain('e2e.local');

      const latest = v.getByTestId('latest');
      await expect(latest).toContainText('From the Office of the Prime Minister');
      await expect(latest.getByTestId('notice').filter({ hasText: NOTICE })).toHaveCount(1);
      // The newest three, then the archive; the headline without its quotes.
      expect(await latest.getByTestId('notice').count()).toBeLessThanOrEqual(3);
      await expect(latest.getByTestId('notice').filter({ hasText: `"${NOTICE}"` })).toHaveCount(0);
      // ⭐ D14b: a wall date in the visitor's words (*Nov 28*), never the game calendar.
      await expect(latest.getByTestId('notice').filter({ hasText: NOTICE }).getByTestId('notice-date')).toHaveText(
        /^[A-Z][a-z]{2} \d{1,2}(, \d{4})?$/,
      );
      await expect(latest.getByTestId('notice').filter({ hasText: REPOST }).getByTestId('notice-source')).toHaveText(
        /— from the Terminus Gazette/,
      );

      const cal = v.getByTestId('coming-up');
      await expect(cal.getByTestId('coming-up-row').filter({ hasText: EVENT })).toHaveCount(1);
      const eastern = await cal.getByTestId('coming-up-row').filter({ hasText: EVENT }).innerText();
      expect(eastern).toMatch(/10 p\.m\.|10:00 PM|EST|EDT/);
      expect(await cal.getByTestId('coming-up-row').count()).toBeGreaterThanOrEqual(2);

      // The Play block left with demand (D21r): it is never on the page.
      await expect(v.getByTestId('world-needs')).toHaveCount(0);

      await expect(v.getByTestId('footer-discord')).toHaveAttribute('href', 'https://discord.gg/panterasbox');
      await expect(v.getByTestId('footer-privacy')).toHaveAttribute('href', 'https://example.org/privacy');
      await expect(v.getByTestId('footer-public-record')).toHaveCount(0);
      if (SHOTS) await v.screenshot({ path: `${SHOTS}/front-desktop.png`, fullPage: true });

      // The archive and back.
      await v.getByTestId('archive-link').click();
      await expect(v.getByTestId('archive')).toBeVisible({ timeout: 30_000 });
      for (const h of [NOTICE, REPOST]) {
        await expect(v.getByTestId('archive-notice').filter({ hasText: h })).toHaveCount(1);
      }
      await v.getByTestId('archive-back').click();
      await expect(v.getByTestId('latest')).toBeVisible({ timeout: 30_000 });

      // ── 4: one event, another zone, another labelled time ──
      const t = await visitor(browser, { timezoneId: 'Asia/Tokyo' });
      await hostLine(t);
      const tokyo = await t.getByTestId('coming-up').getByTestId('coming-up-row').filter({ hasText: EVENT }).innerText({ timeout: 70_000 });
      expect(tokyo).not.toBe(eastern);
      expect(tokyo).toMatch(/GMT\+9|JST|12 p\.m\.|noon/i);

      // ── 7: phone width ──
      const phone = await visitor(browser, { viewport: { width: 360, height: 780 }, timezoneId: 'America/New_York' });
      expect(await hostLine(phone)).toBe(hostHandle);
      const wide = await phone.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, 'no horizontal scroll at 360 px').toBeLessThanOrEqual(360);
      const y = async (id: string): Promise<number> => (await phone.getByTestId(id).boundingBox())?.y ?? -1;
      const signIn = await y('provider-google');
      const show = await y('show-band');
      const chambers = await y('chambers');
      const notices = await y('latest');
      const calendar = await y('coming-up');
      expect(signIn).toBeLessThan(chambers);
      expect(show).toBeLessThan(chambers);
      expect(chambers).toBeLessThan(notices);
      expect(chambers).toBeLessThan(calendar);
      if (SHOTS) await phone.screenshot({ path: `${SHOTS}/front-phone.png`, fullPage: true });

      // ── 8: character select moves the Compact character ──
      const sel = await mintSession({ handle: hostHandle, withCharacter: true, characters: 2 });
      const selCtx = await browser.newContext({ storageState: sel.state, viewport: { width: 1440, height: 1000 } });
      const s = await selCtx.newPage();
      await s.goto(`${CLIENT_URL}/`);
      await expect(s.getByTestId('roster-screen')).toBeVisible({ timeout: 30_000 });
      const cards = s.locator('[data-testid^="roster-card-"]');
      await expect(cards).toHaveCount(2, { timeout: 30_000 });
      const firstId = (await cards.nth(0).getAttribute('data-testid'))!.replace('roster-card-', '');
      const secondId = (await cards.nth(1).getAttribute('data-testid'))!.replace('roster-card-', '');
      await expect(s.getByTestId(`roster-compact-flag-${firstId}`)).toBeVisible();
      await cards.nth(1).click();
      await expect(s.getByTestId('compact-elsewhere')).toBeVisible();
      const compactButton = s.getByTestId(`roster-compact-${secondId}`);
      await expect(compactButton).toHaveText('Play as my Compact character');
      await compactButton.click();
      // It enters the world as that character (D3b): the cockpit's input.
      await expect(commandInput(s)).toBeVisible({ timeout: 30_000 });
      await selCtx.close();
      await expect.poll(async () => (await frontBody()).show?.host?.name, { timeout: 30_000 }).toBe(`${hostHandle} Second`);
      const again = await visitor(browser);
      expect(await hostLine(again)).toBe(`${hostHandle} Second`);
    } finally {
      for (const line of ['config stream.featuredProgram ""', 'config front.discordUrl ""', 'config front.privacyUrl ""']) {
        await send(pen.page, line).catch(() => undefined);
      }
      await pen.close();
    }
  });
});
