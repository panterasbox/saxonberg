import { test, expect } from '@playwright/test';
import { mintSession, commandInput } from './helpers';

/**
 * ⭐⭐ The front-page-sources walk — character select moves the Compact
 * character, and the front page's masthead follows it (front-page-sources
 * step 8).
 *
 * ⚠ Steps 1–7 (the old page: the show band and its host line, the masthead
 * *never Acting*, the notices, Coming up in two zones, the footer's Discord,
 * the phone order) retired with that page (front-page W7/W8): the page they
 * read is gone, and `front-page-walk.spec.ts` walks the one that replaced it
 * (the masthead *Acting Prime Minister*, the notice's own page, Coming up,
 * the phone order and the reader's zone).
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';

async function mastheadName(): Promise<string | undefined> {
  const res = await fetch(`${SERVER_URL}/auth/test-front?now=${Date.now()}`);
  return ((await res.json()) as { masthead?: { name: string } }).masthead?.name;
}

test.describe('front-page sources, in a browser', () => {
  test('character select: *Play as my Compact character* moves the Compact character, and the masthead with it', async ({ browser }) => {
    test.setTimeout(300_000);
    // The founder holds the Prime Minister's seat by default: the masthead is
    // their Compact character's — the first, until they choose.
    // ⚠ An earlier walk may have seated a test character as Prime Minister: back to the founder by rule.
    const sel = await mintSession({ handle: 'founder', withCharacter: true, characters: 2, vacate: ['prime-minister'] });
    const selCtx = await browser.newContext({ storageState: sel.state, viewport: { width: 1440, height: 1000 } });
    try {
      const s = await selCtx.newPage();
      await s.goto(`${CLIENT_URL}/`);
      await expect(s.getByTestId('roster-screen')).toBeVisible({ timeout: 30_000 });
      const cards = s.locator('[data-testid^="roster-card-"]');
      await expect(cards).toHaveCount(2, { timeout: 30_000 });
      const firstId = (await cards.nth(0).getAttribute('data-testid'))!.replace('roster-card-', '');
      const secondId = (await cards.nth(1).getAttribute('data-testid'))!.replace('roster-card-', '');
      const compactNow = (await s.getByTestId(`roster-compact-flag-${firstId}`).count()) > 0 ? firstId : secondId;
      const other = compactNow === firstId ? 1 : 0;
      const otherId = compactNow === firstId ? secondId : firstId;
      const before = await mastheadName();
      await cards.nth(other).click();
      await expect(s.getByTestId('compact-elsewhere')).toBeVisible();
      const compactButton = s.getByTestId(`roster-compact-${otherId}`);
      await expect(compactButton).toHaveText('Play as my Compact character');
      await compactButton.click();
      // It enters the world as that character (D3b): the cockpit's input.
      await expect(commandInput(s)).toBeVisible({ timeout: 30_000 });
      await expect.poll(mastheadName, { timeout: 30_000 }).not.toBe(before);
      // The page a visitor sees names the new one.
      const vctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      try {
        const v = await vctx.newPage();
        const now = (await mastheadName())!;
        // The page's read is memoized for 15 s: reload until it names the new one.
        await expect(async () => {
          await v.goto(`${CLIENT_URL}/`);
          await expect(v.getByTestId('masthead-name')).toHaveText(now, { timeout: 5_000 });
        }).toPass({ timeout: 60_000 });
      } finally {
        await vctx.close();
      }
      // Put it back: the founder's Compact character is the one it was (other walks act as it).
      await s.goto(`${CLIENT_URL}/`);
      await expect(s.getByTestId('roster-screen')).toBeVisible({ timeout: 30_000 });
      await cards.nth(other === 1 ? 0 : 1).click();
      await s.getByTestId(`roster-compact-${compactNow}`).click();
      await expect(commandInput(s)).toBeVisible({ timeout: 30_000 });
      await expect.poll(mastheadName, { timeout: 30_000 }).toBe(before);
    } finally {
      await selCtx.close();
    }
  });
});
