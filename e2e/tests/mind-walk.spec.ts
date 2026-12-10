import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The mind build's browser walk** — what a person sees of their own
 * equanimity (the system is proved by the wire drive,
 * `packages/wire/tests/mind.dirty.wire.test.ts`; this is the world's content,
 * met as a player meets it, on a freshly booted world).
 *
 * 1. **The Sunken Delve.** From the treeline, north into the delve's mouth —
 *    its dark doorway gives a start (`frightens: start` on the place). North
 *    again, the step-dart in the first corridor springs: *Your heart is
 *    hammering.*, and the BODY row on the shelf says *unsettled*. Back out
 *    and in again the same day: the mouth says nothing (once a game day).
 * 2. **Dave's Bar.** Frayed (staged — the only wizard act), talk with Dave (he answers —
 *    company is a two-way exchange) and sit an hour: the word lifts.
 */

const TREELINE = '/world/newbie-wilds/crossroads/treeline';
const BAR = '/world/lounge/place/bar';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`; what it added to the transcript after `ms`. */
async function sayThen(page: Page, cmd: string, ms = 2_500): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await page.waitForTimeout(ms);
  return (await transcript(page)).slice(before.length);
}

/** The shelf's BODY row as the player reads it — its value line, not the whole shelf. */
async function bodyRow(page: Page): Promise<string> {
  const lines = (await page.getByTestId('shelf').innerText()).split('\n').map((l) => l.trim());
  const at = lines.indexOf('BODY');
  return at >= 0 ? (lines[at + 1] ?? '') : '';
}

test.describe('mind — the word, felt', () => {
  test.setTimeout(300_000);

  test('the Delve frightens once a day; the BODY row says so', async ({ browser }) => {
    const { page, close } = await openWorldAs(browser, 'mind-delve', { startLocation: TREELINE });
    try {
      const mouth = await sayThen(page, 'go north');
      expect(mouth).toMatch(/You start\./);
      const corridor = await sayThen(page, 'go north', 4_000);
      expect(corridor).toMatch(/Your heart is hammering\./);
      expect(corridor).toMatch(/You feel unsettled\.|Your nerves are fraying\./);
      await expect.poll(() => bodyRow(page), { timeout: 15_000 }).toMatch(/unsettled|frayed/);
      expect(await bodyRow(page)).not.toMatch(/\d+\s*%/);
      await sayThen(page, 'go south');
      await sayThen(page, 'go south');
      const again = await sayThen(page, 'go north');
      expect(again).not.toMatch(/You start\./);
    } finally {
      await close();
    }
  });

  test("company at Dave's Bar lifts the word", async ({ browser }) => {
    const { page, close, handle } = await openWorldAs(browser, 'mind-bar', { startLocation: BAR, wizard: true, committees: ['/world/lounge'] });
    try {
      const me = (await sayThen(page, `testharness mind ${handle} frayed`)).match(/mind — (\w+)/)?.[1];
      expect(me).toBe('frayed');
      await expect.poll(() => bodyRow(page), { timeout: 15_000 }).toMatch(/frayed/);
      await sayThen(page, 'sit');
      await sayThen(page, 'say Long day, Dave.');
      // A two-way exchange (mind review 11): Dave answers.
      await sayThen(page, 'force dave say They all are.');
      await sayThen(page, 'testharness clock-advance 1h', 5_000);
      await sayThen(page, 'look', 2_000);
      await expect.poll(() => bodyRow(page), { timeout: 20_000 }).not.toMatch(/frayed/);
    } finally {
      await close();
    }
  });
});
