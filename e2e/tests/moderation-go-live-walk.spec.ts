import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The moderation go-live walk — what a player SEES of the facts the wire
 * drive (`moderation-go-live.dirty.wire.test.ts`) proves: a real Chromium on
 * the real client.
 *
 *   1  on a phone, Bea long-presses Iffy's line → **Report**: the rule picker
 *      (from `/api/conduct`), rule 2, a note, Send; the command sheet names
 *      `conduct report --msg <#> …` and waits for Send — *filed*, and nothing more
 *   2  on a phone, the founder (the High Constable by default) long-presses
 *      Iffy's line → **Moderate**: the input is seeded `mod mute --msg <#> `; the
 *      founder finishes it and the act lands
 *   3  Iffy's next `say` is refused ON SCREEN with the notice
 *   4  signed out: the footer's conduct link → eight rules → the public log,
 *      which carries the act and never Iffy's name
 *
 * Run (drive steps 1, 8, 9 — the player-facing ones): a test-world server on
 * its own port and vite pointed at it —
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2019
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 vite --port 5179
 *   E2E_SERVER_URL=http://localhost:2019 E2E_CLIENT_URL=http://localhost:5179 \
 *     pnpm --filter @saxonberg/e2e exec playwright test moderation-go-live-walk
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const PLAZA = '/world/testbed/place/plaza';
const PHONE_CONTEXT = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const tag = Date.now().toString(36);

/** Hold a finger on the transcript line that says `text` (the 450 ms long press). */
async function longPress(page: Page, text: string): Promise<void> {
  const row = page.locator('[data-frame-id]', { hasText: text }).last();
  await expect(row).toBeVisible({ timeout: 15_000 });
  const box = (await row.boundingBox())!;
  const at = { pointerType: 'touch', isPrimary: true, clientX: box.x + 20, clientY: box.y + box.height / 2 };
  await row.dispatchEvent('pointerdown', at);
  await page.waitForTimeout(700);
  await row.dispatchEvent('pointerup', at);
}

async function enterAs(browser: Browser, handle: string, phone: boolean) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA });
  const { context, page } = await enterWorld(browser, state, phone ? PHONE_CONTEXT : {});
  return { page, close: () => context.close() };
}

/** Everything the page's transcript says. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

test.describe('moderation go-live — the walk', () => {
  test.setTimeout(240_000);

  test('report and moderate from the line, a mute refusal on screen, the code and the log signed out', async ({ browser }) => {
    const iffyHandle = uniqueHandle('mglw-iffy');
    const iffy = await enterAs(browser, iffyHandle, false);
    const bea = await enterAs(browser, uniqueHandle('mglw-bea'), true);
    const founder = await enterAs(browser, 'founder', true);
    let entry = 0;
    try {
      const line = `walk line ${tag}`;
      await runCommand(iffy.page, `say ${line}`);

      // 1 — Bea: long press → Report → rule 2, a note → Send → filed.
      await longPress(bea.page, line);
      await expect(bea.page.getByTestId('line-menu')).toBeVisible();
      await bea.page.getByTestId('line-report').click();
      await expect(bea.page.getByTestId('report-form')).toBeVisible();
      await expect(bea.page.getByTestId('report-rule-2')).toBeVisible({ timeout: 10_000 });
      await bea.page.getByTestId('report-rule-2').click();
      await bea.page.getByTestId('report-note').fill('said in the walk');
      await bea.page.getByTestId('report-send').click();
      // The touch rule: a tapped command names itself and waits for Send.
      await expect(bea.page.getByTestId('command-sheet-command')).toHaveText(
        /^conduct report --msg \d+ --rule 2 --note "said in the walk"$/,
      );
      await bea.page.getByTestId('command-sheet-send').click();
      await expect
        .poll(() => transcript(bea.page), { timeout: 15_000 })
        .toMatch(/Your report is filed \(entry \d+\)\. Thank you\./);

      // 2 — the founder: long press → Moderate seeds `mod mute --msg <#> `; finish it and send.
      await longPress(founder.page, line);
      await expect(founder.page.getByTestId('line-moderate')).toBeVisible();
      await founder.page.getByTestId('line-moderate').click();
      const input = founder.page.getByPlaceholder('Enter command...');
      await expect(input).toHaveValue(/^mod mute --msg \d+ $/);
      const seeded = await input.inputValue();
      await input.fill(`${seeded}--for 10m --rule 2`);
      await input.press('Enter');
      await expect
        .poll(() => transcript(founder.page), { timeout: 15_000 })
        .toMatch(/the High Constable muted someone in .+ under rule 2 for 10 minutes/);
      entry = Number(/Entry (\d+):/.exec(await transcript(founder.page))?.[1] ?? 0);

      // 3 — Iffy's next line is refused on screen, with the notice.
      await runCommand(iffy.page, 'say am I heard');
      await expect
        .poll(() => transcript(iffy.page), { timeout: 15_000 })
        .toMatch(/You are muted in .+ by the High Constable \(rule 2\)/);
      await expect(iffy.page.getByText(/court contest --entry \d+/).last()).toBeVisible();

      // 4 — signed out: the footer → the code → the public log.
      const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const visitor = await ctx.newPage();
      await visitor.goto(`${CLIENT_URL}/`);
      await expect(visitor.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await visitor.getByTestId('footer-conduct').click();
      await expect(visitor.getByTestId('conduct')).toBeVisible({ timeout: 15_000 });
      await expect(visitor.getByTestId('conduct-rule')).toHaveCount(8);
      await expect(visitor.getByText('Go after ideas, not people')).toBeVisible();
      await visitor.getByTestId('conduct-to-log').click();
      await expect(visitor.getByTestId('moderation-log')).toBeVisible({ timeout: 15_000 });
      const rows = visitor.getByTestId('moderation-entry');
      await expect(rows.first()).toBeVisible();
      const log = (await rows.allInnerTexts()).join('\n');
      expect(log).toMatch(/the High Constable muted someone/);
      expect(log.toLowerCase(), '⛔ the log never names the offender').not.toContain(iffyHandle.toLowerCase());
      // And from the front page's footer directly.
      await visitor.goto(`${CLIENT_URL}/`);
      await visitor.getByTestId('footer-moderation-log').click();
      await expect(visitor.getByTestId('moderation-log')).toBeVisible({ timeout: 15_000 });
      await ctx.close();
    } finally {
      if (entry > 0) await runCommand(founder.page, `mod mute --entry ${entry} --lift`).catch(() => undefined);
      await founder.page.waitForTimeout(500).catch(() => undefined);
      for (const p of [iffy, bea, founder]) await p.close().catch(() => undefined);
    }
  });
});
