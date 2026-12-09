import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐ Place rows, WALKED (review question B3) — the player-facing steps of
 * `packages/wire/tests/place-rows.dirty.wire.test.ts` in a browser, once, at
 * code-complete. The sugar house's rooms now inherit their walls, roof and
 * window from the building's premises row, which extends a construction
 * kind; a person walking them must read exactly what they read before, and
 * the parent rows must be nowhere a person can see.
 *
 *   1. stand on the boiling floor, `look`; walk north into the curing house,
 *      `look` and `analyze light`; walk back south;
 *   2. open the Explore card: the rooms are on the map, and no premises is.
 *
 * Read by day: the walk sets the clock to noon first (`testharness`, the
 * founder's in a test world) — at night a window-lit room with no lamp is
 * pitch dark, correctly, and there is nothing to read. The light's band is
 * the wire drive's; the walk asserts `analyze light` answers for the place.
 */

const BOILING = '/world/terminus/city/goods-yards/sugar-house/place/ground/boiling-floor';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

test.describe('place rows — walked', () => {
  test.describe.configure({ timeout: 300_000 });

  test('⭐ the sugar house reads as before, and no parent row is anywhere to see', async ({ browser }) => {
    const { page, close } = await openWorldAsFounder(browser, { startLocation: BOILING });
    try {
      // ── noon, so there is daylight to read the rooms by ──
      const clock = await sayAwaiting(page, 'testharness clock', /\d\d:\d\d/);
      const hour = Number(/(\d\d):\d\d/.exec(clock)![1]);
      const by = (12 - hour + 24) % 24;
      if (by > 0) await sayAwaiting(page, `testharness clock-advance ${by}h`, /\d\d:\d\d|advanced|moved/i);

      // ── 1. the rooms, as a person walks them ──
      await sayAwaiting(page, 'look', /boiling floor/i);
      await sayAwaiting(page, 'north', /curing house/i);
      await sayAwaiting(page, 'look', /racked from end to end with stands/);
      await sayAwaiting(page, 'analyze light', /Light at .*curing house/i);
      await sayAwaiting(page, 'south', /boiling floor/i);

      // ── 2. the map: rooms yes, a premises never ──
      await runCommand(page, 'map');
      const card = page.getByTestId('nav-card');
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(card).toContainText(/boiling floor/i, { timeout: 30_000 });
      await expect(card).not.toContainText(/premises/i);
      expect(await transcript(page)).not.toMatch(/premises/i);
    } finally {
      await close();
    }
  });
});
