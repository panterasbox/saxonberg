import { test, expect } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The sleep build's browser walk** — what a person sees (requirements
 * § Blocking drive, the player-facing steps; the system is proved by the
 * wire drive, `packages/wire/tests/sleep.dirty.wire.test.ts`, in the
 * testbed).
 *
 * This is where the CONTENT consumers are met as a player meets them:
 *  - the general store sells a bedroll and a nightshirt beside its bed;
 *  - lie down, `sleep`: the BODY row says *asleep*, and the room goes quiet;
 *  - a friend's DM reaches a sleeper through a worn headset;
 *  - `wake`;
 *  - sign out lying down, eight hours pass, and come back to the told line.
 */

const STORE = '/world/terminus/general-store/shop-floor';
const HEADSET = '/stuff/thing/gear/headset';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const NIGHT = process.env.SLEEP_NIGHT !== '0';

/** Put a template in a character's hands (the test-world hand seam). */
async function hand(handle: string, template: string): Promise<void> {
  const res = await fetch(`${SERVER_URL}/auth/test-hand`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(process.env.TEST_AUTH_TOKEN ? { 'x-test-auth': process.env.TEST_AUTH_TOKEN } : {}),
    },
    body: JSON.stringify({ handle, template }),
  });
  expect(res.ok, `hand ${template}: ${res.status} ${await res.text()}`).toBe(true);
}

test.describe('sleep — what a person sees', () => {
  test('the store sells the goods; asleep the row says so and the room is quiet; a DM reaches you; wake', async ({ browser }) => {
    test.setTimeout(600_000);
    const me = await openWorldAs(browser, 'sleepwalk', { startLocation: STORE });
    const friend = await openWorldAs(browser, 'sleepwalkfr', { startLocation: STORE });
    try {
      const transcript = me.page.getByTestId('terminal');
      const body = me.page.locator('[aria-label^="BODY:"]').first();
      await expect(body).toBeVisible({ timeout: 30_000 });

      // The goods, beside the bed.
      await runCommand(me.page, 'look counter');
      await expect(transcript).toContainText(/bedroll/i, { timeout: 20_000 });
      await runCommand(me.page, 'buy bedroll');
      await expect(transcript).toContainText(/bedroll/i, { timeout: 20_000 });
      await runCommand(me.page, 'buy nightshirt');
      await expect(transcript).toContainText(/nightshirt/i, { timeout: 20_000 });

      // A headset, so the mind stays open.
      await hand(me.handle, HEADSET);
      await runCommand(me.page, 'wear headset');
      await runCommand(me.page, 'introduce');
      await runCommand(friend.page, 'introduce');

      // Lie down, sleep: the BODY row leads with asleep.
      await runCommand(me.page, 'lie');
      await runCommand(me.page, 'sleep');
      await expect(transcript).toContainText('You fall asleep.', { timeout: 20_000 });
      await expect(body).toHaveAttribute('aria-label', /asleep/, { timeout: 30_000 });

      // The room is quiet; the body is taken.
      await runCommand(friend.page, 'say nobody hears this');
      await runCommand(me.page, 'look');
      await expect(transcript).toContainText('You are asleep.', { timeout: 20_000 });
      await expect(transcript).not.toContainText('nobody hears this');

      // A DM over the headset arrives.
      await runCommand(friend.page, `dm ${me.handle} are you awake`);
      await expect(transcript).toContainText(/are you awake/, { timeout: 30_000 });

      // Wake.
      await runCommand(me.page, 'wake');
      await expect(transcript).toContainText('You wake.', { timeout: 20_000 });
      await expect(body).not.toHaveAttribute('aria-label', /asleep/, { timeout: 30_000 });
    } finally {
      await friend.close();
      await me.close();
    }
  });

  test('sign out lying down and come back to how the night went', async ({ browser }) => {
    test.skip(!NIGHT, 'SLEEP_NIGHT=0 skips the night');
    test.setTimeout(600_000);
    const first = await openWorldAs(browser, 'sleepwalkn', { startLocation: STORE });
    const handle = first.handle;
    await runCommand(first.page, 'lie');
    await expect(first.page.getByTestId('terminal')).toContainText('You lie down', { timeout: 20_000 });
    await first.close();
    // Eight game hours pass (the founder's staging clock).
    const founder = await openWorldAs(browser, 'sleepwalkwiz', { startLocation: STORE, wizard: true });
    try {
      await runCommand(founder.page, 'testharness clock-advance 8h');
      await expect(founder.page.getByTestId('terminal')).toContainText(/clock moved/i, { timeout: 60_000 });
    } finally {
      await founder.close();
    }
    const back = await openWorldAs(browser, 'sleepwalkn', { handle });
    try {
      await expect(back.page.getByTestId('terminal')).toContainText(/You slept badly — on the ground/, { timeout: 60_000 });
    } finally {
      await back.close();
    }
  });
});
