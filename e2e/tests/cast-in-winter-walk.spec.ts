import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ Cast in winter, WALKED (review question B3) — the player-facing steps
 * of `packages/wire/tests/cast-in-winter.dirty.wire.test.ts` in a browser,
 * once, at code-complete:
 *
 *   1. a byre is warm — `analyze rooms` in the Delight byre says what its
 *      herd does for it, in words;
 *
 * ⚠ Step 12 (a newcomer's winter) is not walked: the dorm room is a warren
 * unit minted per resident, with no standing path to start a walk in.
 */

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

test.describe('cast in winter — walked', () => {
  test.describe.configure({ timeout: 180_000 });

  test('⭐ step 1: the byre says its herd warms it', async ({ browser }) => {
    const { page } = await openWorldAs(browser, 'ciw-walk', {
      startLocation: '/world/terminus/country/hearts-delight/dairy/place/byre',
    });
    const said = await sayAwaiting(page, 'analyze rooms', /warmer than it would stand empty|fabric|room/i);
    expect(said).toMatch(/warmer than it would stand empty/i);
  });
});
