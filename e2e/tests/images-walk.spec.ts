import { test, expect, request } from '@playwright/test';
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { openWorldAs, openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐⭐ **The images build's browser walk** — the blocking drive's
 * player-facing half as a person meets it on the screen (the system is
 * proved by `packages/wire/tests/images.dirty.wire.test.ts`; images plan
 * § Test & gate strategy, *The walk*):
 *
 * 1. the commission and approval from the card's own buttons — the
 *    lineage strip, the form, the drafts grid, before/after, in context;
 * 2. an image's tooltip line, and its click opening the illustration card;
 * 3. the set grid, a tile opening its card;
 * 4. a wiki species page's image — its line, and a click to its label;
 * 5. the char-gen picker's plates, each with its line (no click — G7).
 *
 * Placeholders only (no provider key on a test box, D7). Staged: Pilot is
 * cloned into Dave's Bar by the founder (G4); the PM is seated (`offices`).
 * The real commission — Pilot from the lambret plate, with the provider key —
 * is the owner's, once, on a box holding the credentials.
 *
 * Run against a test world on the worktree's own port: the server with
 * `AUTH_MODE=test SAXONBERG_TEST_WORLD=1`, vite with `VITE_SERVER_URL` /
 * `VITE_WS_URL`, and `E2E_SERVER_URL` / `E2E_CLIENT_URL` pointing at both.
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const LOUNGE = '/world/lounge';
const BAR = '/world/lounge/place/bar';
const PILOT = '/world/lounge/agent/pilot';
const WIDE = { contextOptions: { viewport: { width: 2048, height: 1200 } } };

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`; wait for what it adds to the transcript to match `reply`; return it. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(before.length);
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** Wait until the transcript (from now) matches `reply` — a line the world sent on its own. */
async function hears(page: Page, since: string, reply: RegExp, timeout = 60_000): Promise<void> {
  await expect.poll(async () => (await transcript(page)).slice(since.length), { timeout }).toMatch(reply);
}

/** The newest illustration card whose text matches `title`. */
function card(page: Page, title: RegExp): Locator {
  return page.getByTestId('illustration-body').filter({ hasText: title }).last();
}

/** Bring a target to the middle of its scroller, the pointer parked first. */
async function center(target: Locator): Promise<void> {
  await target.page().mouse.move(0, 0);
  await target.evaluate((e) => e.scrollIntoView({ block: 'center' }));
}

const stations: string[] = [];
const walked = (station: string): void => {
  stations.push(station);
  console.log(`walk ✔ ${station}`);
};

test.describe('images — walked', () => {
  test.describe.configure({ mode: 'serial', timeout: 900_000 });

  test.afterAll(() => {
    console.log(`\nimages walk: ${stations.length} stations walked\n${stations.map((s) => `  ✔ ${s}`).join('\n')}\n`);
  });

  test('⭐ the PM commissions and approves Pilot from the card; a player sees the line, clicks it, reads the set and the wiki', async ({
    browser,
  }) => {
    const wiz = await openWorldAsFounder(browser, { startLocation: BAR, committees: [LOUNGE] });
    const pm = await openWorldAs(browser, 'im-walk-pm', { startLocation: BAR, offices: ['prime-minister'], ...WIDE });
    const me = await openWorldAs(browser, 'im-walk-new', { startLocation: BAR, ...WIDE });
    try {
      await sayAwaiting(wiz.page, `clone ${PILOT} --here`, /cloned/i);

      // ── the card: the lineage strip, the commission form ──
      await sayAwaiting(pm.page, 'illustrate pilot', /Pilot/);
      let pilot = card(pm.page, /Pilot/);
      await expect(pilot).toBeVisible({ timeout: 30_000 });
      const strip = pilot.getByTestId('illustration-lineage');
      await expect(strip).toBeVisible();
      await expect(strip.getByTestId('lineage-link').first()).toHaveText(/the lambret plate/);
      walked('lineage strip — the lambret plate ▸ Pilot');
      const form = pilot.getByTestId('illustration-commission');
      await expect(form).toBeVisible();
      await expect(form.getByTestId('commission-pen')).toHaveValue('poster');
      await form.getByTestId('commission-count').fill('2');
      await form.getByTestId('commission-why').fill("The bar's own animal, in the bar's own hand.");
      const sent = await transcript(pm.page);
      await form.getByTestId('commission-send').click();
      await hears(pm.page, sent, /Commissioned 2 drafts of Pilot — school of Art Deco \(poster\), from the lambret plate/);
      await hears(pm.page, sent, /Drafts 1 and 2 of Pilot are ready\./);
      walked('commission from the card — two drafts, ready');

      // ── the drafts grid, before/after, in context, approve from the card ──
      await sayAwaiting(pm.page, 'illustrate pilot', /Drafts:/);
      // The card this read opened (an earlier read's card may still stand beside it).
      pilot = pm.page
        .getByTestId('illustration-body')
        .filter({ hasText: /Pilot/, has: pm.page.getByTestId('illustration-drafts') })
        .first();
      const grid = pilot.getByTestId('illustration-drafts');
      await expect(grid.getByTestId('illustration-draft-1')).toBeVisible({ timeout: 30_000 });
      await expect(grid.getByTestId('illustration-draft-2')).toBeVisible();
      walked('drafts grid — drafts 1 and 2');
      await grid.getByTestId('illustration-draft-2').click();
      const pair = pilot.getByTestId('illustration-before-after');
      await expect(pair).toBeVisible();
      await expect(pair).toContainText('draft 2');
      walked('before/after — the live chip beside draft 2');
      const context = pilot.getByTestId('illustration-in-context');
      await expect(context).toBeVisible();
      await context.getByRole('button', { name: /card/ }).first().click();
      await expect(pilot.getByTestId('illustration-context-card')).toBeVisible();
      const place = context.getByRole('button', { name: /Dave's Bar/ });
      if ((await place.count()) > 0) {
        await place.first().click();
        await expect(pilot.getByTestId('illustration-context-place')).toBeVisible();
      }
      walked('in context — as his card, in the bar');
      const approving = await transcript(pm.page);
      await pilot.getByTestId('approve-send').click();
      await hears(pm.page, approving, /Pilot's image is now draft 2\./);
      walked('approve from the card — draft 2 hung');

      // ── a player: the tooltip's line, and its click ──
      await expect(async () => {
        await runCommand(me.page, 'look');
        const link = me.page.getByTestId('terminal').locator('[data-tip-link][data-stuff-id]', { hasText: /Pilot/ }).last();
        await expect(link).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 60_000 });
      const link = me.page.getByTestId('terminal').locator('[data-tip-link][data-stuff-id]', { hasText: /Pilot/ }).last();
      const tip = me.page.getByTestId('tooltip').last();
      await expect(async () => {
        await center(link);
        await link.hover();
        await expect(tip.getByTestId('doc-image')).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 60_000 });
      await expect(tip.getByTestId('illustration-line')).toHaveText(/school of Art Deco · placeholder/, { timeout: 15_000 });
      walked(`the tooltip's line — "${(await tip.getByTestId('illustration-line').innerText()).trim()}"`);
      await me.page.keyboard.press('Shift');
      await expect(tip).toHaveAttribute('data-locked', 'true');
      const clicked = await transcript(me.page);
      await tip.getByTestId('illustration-link').click();
      await hears(me.page, clicked, /History: draft 2 hung/);
      await expect(card(me.page, /Pilot/)).toBeVisible({ timeout: 30_000 });
      await me.page.keyboard.press('Escape');
      walked('the click — the tooltip picture opens Pilot\'s illustration card');

      // ── the set ──
      await sayAwaiting(me.page, 'illustrate --set /nature/idea/species', /The set: \/nature\/idea\/species/);
      const set = me.page.getByTestId('illustration-set-body').last();
      await expect(set).toBeVisible({ timeout: 30_000 });
      expect(await set.getByTestId('set-entry').count()).toBeGreaterThan(10);
      const lambret = set.locator('[data-testid="set-entry"][data-path="/nature/idea/species/lambret"]');
      await expect(lambret).toContainText(/after John James Audubon/);
      const tiled = await transcript(me.page);
      await lambret.click();
      await hears(me.page, tiled, /^lambret$/m);
      await expect(card(me.page, /lambret/)).toBeVisible({ timeout: 30_000 });
      walked('the set grid — every species captioned; a tile opens the lambret card');

      // ── a wiki species page's image ──
      await sayAwaiting(me.page, 'wiki troll', /Troll/);
      // The page's own plate (`<composition>`'s subject portrait), above its
      // table. ⚠ The troll's: the three renamed plates (elf, dwarf, halfling)
      // 404 until the bucket copy (plan R8), and a figure that cannot load hides.
      const figure = me.page.locator('[data-testid="illustration"][data-key*="trollius"]').last();
      await expect(figure).toBeAttached({ timeout: 30_000 });
      await figure.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await expect(figure.getByTestId('illustration-line')).toHaveText(/school of Art Deco/, { timeout: 15_000 });
      const plate = figure.getByTestId('illustration-link');
      await expect(plate, 'the wiki plate is a command link').toBeVisible({ timeout: 15_000 });
      const before = await transcript(me.page);
      await plate.click({ timeout: 15_000 });
      await hears(me.page, before, /Exhibited at: .*its wiki page/);
      walked('a wiki species page — the plate, its line, and a click to its label');
    } finally {
      await me.close();
      await pm.close();
      await wiz.close();
    }
  });

  test("⭐ char-gen's picker: the peoples' plates, each with its line (no click — G7)", async ({ browser }) => {
    const ctx = await request.newContext({ baseURL: SERVER_URL });
    const res = await ctx.post('/auth/test-login', {
      data: { handle: `e2e-images-${Date.now()}-${Math.floor(Math.random() * 1e6)}` },
      headers: TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {},
    });
    expect(res.ok()).toBe(true);
    const state = await ctx.storageState();
    await ctx.dispose();
    let context: BrowserContext | undefined;
    try {
      context = await browser.newContext({ storageState: state, viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.getByTestId('chargen-stage')).toBeVisible({ timeout: 30_000 });
      const lines: string[] = [];
      for (const people of ['human', 'orc', 'troll']) {
        // (Not the elf, dwarf or halfling: their renamed plates 404 until the bucket copy — plan R8.)
        await page.getByTestId(`chargen-option-${people}`).click();
        const plate = page.getByTestId('chargen-detail-image');
        await expect(plate.getByTestId('illustration-line')).toHaveText(/school of Art Deco/, { timeout: 15_000 });
        await expect(plate.getByTestId('illustration-link')).toHaveCount(0);
        lines.push(`${people}: ${(await plate.getByTestId('illustration-line').innerText()).trim()}`);
      }
      walked(`the char-gen picker's plates — ${lines.join(' · ')}`);
    } finally {
      await context?.close();
    }
  });
});
