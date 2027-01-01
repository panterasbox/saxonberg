import { test, expect } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The sleep build's browser walk** — what a person sees (the drive's
 * player-facing steps; the system is proved by the wire drive,
 * `packages/wire/tests/sleep.dirty.wire.test.ts`, in the testbed).
 *
 * This is where the CONTENT consumers are met as a player meets them:
 *  - the general store sells a bedroll and a nightshirt beside its bed;
 *  - lie down, `sleep`: the BODY row says *asleep*, and the room goes quiet;
 *  - a friend's DM reaches a sleeper through a worn headset;
 *  - `wake`;
 *  - sign out lying down, eight hours pass, and come back to the told line.
 */

const STORE = '/world/terminus/city/general-store/shop-floor';
const HEADSET = '/goods/tools/thing/gear/headset';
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
  // ⚠ One at a time (found by the finalize walk): the night's clock jump
  // lands on the other station's sleeper mid-test when they run in
  // parallel (the config is fullyParallel), and eight hours flattened its
  // headset before the DM.
  test.describe.configure({ mode: 'serial' });

  // Moderation's first-hour bucket (burst 3, 4 a minute) gates a fresh
  // character's third line in a minute — the friend's DM here (found by the
  // finalize walk). This walk is about sleep: widened for it, put back after,
  // as the wire drive does.
  const AUTOMOD: Array<[string, string, string]> = [
    ['moderation.automod.newAccount.burst', '100', '3'],
    ['moderation.automod.newAccount.perMinute', '100', '4'],
  ];
  async function dials(browser: import('@playwright/test').Browser, which: 1 | 2): Promise<void> {
    const wiz = await openWorldAs(browser, 'sleepwalkcfg', { startLocation: STORE, wizard: true });
    try {
      for (const row of AUTOMOD) {
        await runCommand(wiz.page, `config ${row[0]} ${row[which]}`);
        await expect(wiz.page.getByTestId('terminal')).toContainText(row[0], { timeout: 20_000 });
      }
    } finally {
      await wiz.close();
    }
  }
  test.beforeAll(async ({ browser }) => dials(browser, 1));
  test.afterAll(async ({ browser }) => dials(browser, 2));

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
      // ⚠ By id, read off the name's link: `dm <name>` binds nobody for
      // these test handles, awake or asleep (a binder finding, not sleep's;
      // the wire drive's step 3 does the same).
      const meId = await friend.page
        .locator('[data-stuff-id]', { hasText: me.handle })
        .first()
        .getAttribute('data-stuff-id');
      expect(meId, 'the friend sees my name as a link').toBeTruthy();
      await runCommand(friend.page, `dm #${meId} are you awake`);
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
    // ⚠ Sign out as a player does (found by the finalize walk): closing the
    // page is a DROPPED connection, which the body waits out for two hours
    // (sleep D13), so the return reconnected to it and there was no night.
    await first.page.locator('[aria-haspopup="menu"]', { hasText: handle }).first().click();
    await first.page.getByRole('menuitem', { name: 'Sign out' }).click();
    await first.page.waitForTimeout(8_000); // the sign-out's save lands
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
