import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, reenterWorld, runCommand } from './helpers';

/**
 * ⭐ Audience-shaped writes, WALKED (review question B3) — the player-facing
 * steps of `packages/wire/tests/audience-writes.dirty.wire.test.ts` in a
 * browser, once, at code-complete. There is no new screen; this proves the
 * client still renders what the leaner store returns:
 *
 *   1. a player says a line and sees it; `recall` finds it by part of a word
 *      and by every word, and a word it lacks finds nothing (G2);
 *   2. `standing` reads its one sentence;
 *   3. a reload: the scrollback still carries the line.
 *
 * It stands in the testbed's works room (the scaffold), not the lounge.
 */

const WORKS = '/world/testbed/place/works';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

test.describe('audience-shaped writes — walked', () => {
  test.describe.configure({ timeout: 240_000 });

  test('⭐ a line said, recalled by part and by every word, standing read, still there after a reload', async ({ browser }) => {
    const { page, close } = await openWorldAs(browser, 'aw-walk', { startLocation: WORKS });
    try {
      await sayAwaiting(page, 'say Bring the lantern down to the cellar.', /lantern down to the cellar/);
      // One flush (a second): a search reads what is stored.
      await page.waitForTimeout(2_000);
      const part = await sayAwaiting(page, 'recall lant', /in frames for "lant"/);
      expect(part).toMatch(/lantern/i);
      await sayAwaiting(page, 'recall bring lantern', /in frames for "bring lantern"/);
      await sayAwaiting(page, 'recall lantern zebra', /Nothing in frames matches/);

      await sayAwaiting(page, 'standing', /The Compact (regards you (well|poorly)|has yet to form a view of you)\./);

      await page.reload();
      await reenterWorld(page);
      await expect.poll(async () => transcript(page), { timeout: 30_000 }).toMatch(/lantern down to the cellar/);
    } finally {
      await close();
    }
  });
});
