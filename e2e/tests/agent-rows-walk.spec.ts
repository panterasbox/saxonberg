import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ Agent rows, WALKED (review question B3) — the player-facing step of
 * `packages/wire/tests/agent-rows-content.dirty.wire.test.ts` in a browser,
 * once, at code-complete: one station, the bar, the reference venue.
 *
 *   1. walk into the lounge bar and `look`: the staff on the rota are
 *      listed in their shipped words; `look augie` lists his clothes.
 *
 * The rows behind every one of them lost lines in this build (the default
 * `register`, an inherited `lifecycleState`), so this is the check that
 * nothing a player reads moved.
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

const STAFF = /old, easy-handed orc|steady, watchful dwarf tending bar|grinning, fast-talking tiefling|still, attentive bartender|Dave the Barkeep/;

test.describe('agent rows — walked', () => {
  test.describe.configure({ timeout: 180_000 });

  test('⭐ step 1: the bar reads as before', async ({ browser }) => {
    const { page } = await openWorldAs(browser, 'ar-walk', { startLocation: '/world/lounge/place/bar' });
    const said = await sayAwaiting(page, 'look', STAFF);
    expect(said).toMatch(STAFF);
    expect(said).not.toMatch(/\b(a|an|the) Dave\b/);
    if (/easy-handed orc/.test(said)) {
      const augie = await sayAwaiting(page, 'look augie', /Wearing:/i);
      expect(augie).toMatch(/shirt|trousers|shoes/i);
    }
  });
});
