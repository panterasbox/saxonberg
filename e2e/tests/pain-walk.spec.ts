import { test, expect } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The pain build's browser walk** — what a person sees (requirements
 * § Blocking drive, the player-facing steps; the system is proved by the wire
 * drive, `packages/wire/tests/pain.dirty.wire.test.ts`, in the testbed).
 *
 * This is where the CONTENT consumers are met as a player meets them:
 *  - 1 · the Delve's step-dart hurts a bare foot — the BODY row on the shelf
 *    shows the word, and the cue in the transcript names the foot;
 *  - 3 · `look me` lists the hurt, how it hurts and where;
 *  - 4 · in the infirmary ward, a bruised liver hurts deep in the torso;
 *  - 7 · a painkiller — the pain is dulled and the row drops to sore.
 *
 * The wince another player sees is the wire drive's step 5: a stranger has
 * no name another can type, so the drive names the body by id.
 */

const VESTIBULE = '/world/newbie-wilds/delve/vestibule';
const WARD = '/world/terminus/city/infirmary/ward';
const ANALGESIA = '/platform/idea/Condition/metabolism/analgesia';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const STEP_DART = '/goods/arms/thing/traps/step-dart';

/** Re-arm the Delve's one-shot dart, however the last walk left it (the
 * test-world `test-stage` seam, as the wire drives re-arm theirs). */
async function armDart(): Promise<void> {
  const res = await fetch(`${SERVER_URL}/auth/test-stage`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(process.env.TEST_AUTH_TOKEN ? { 'x-test-auth': process.env.TEST_AUTH_TOKEN } : {}),
    },
    body: JSON.stringify({ path: STEP_DART, method: 'setHazardState', args: ['armed'] }),
  });
  expect(res.ok, `re-arming the dart: ${res.status} ${await res.text()}`).toBe(true);
}

test.describe('pain — what a person sees', () => {
  test('1 · 3 · the Delve dart: the BODY row, the cue, and look me', async ({ browser }) => {
    test.setTimeout(600_000);
    const me = await openWorldAs(browser, 'painwalk', { startLocation: VESTIBULE });
    try {
      const transcript = me.page.getByTestId('terminal');
      const body = me.page.locator('[aria-label^="BODY:"]').first();
      await expect(body).toBeVisible({ timeout: 30_000 });
      await expect(body).not.toHaveAttribute('aria-label', /sore|hurting|agony/);
      await runCommand(me.page, 'remove boots');
      await runCommand(me.page, 'go north');
      // A one-shot dart an earlier walk sprang: back out, re-arm it (its row
      // is loaded now the corridor is), and walk in again.
      const cue = /Your (left|right) foot is (sore|hurting|agony)\./;
      const fired = await expect(transcript).toContainText(cue, { timeout: 10_000 }).then(() => true, () => false);
      if (!fired) {
        await runCommand(me.page, 'go south');
        await armDart();
        await runCommand(me.page, 'go north');
      }
      await expect(transcript).toContainText(cue, { timeout: 30_000 });
      await expect(body).toHaveAttribute('aria-label', /sore|hurting|in agony/, { timeout: 30_000 });
      await runCommand(me.page, 'look me');
      await expect(transcript).toContainText(/You feel a (stabbing|stinging) pain in your (left|right) foot\./, {
        timeout: 20_000,
      });
    } finally {
      await me.close();
    }
  });

  test('4 · 7 · a hurt inside, in the ward, and the painkiller that dulls it', async ({ browser }) => {
    test.setTimeout(600_000);
    const patient = await openWorldAs(browser, 'painwalkpt', { startLocation: WARD });
    const founder = await openWorldAs(browser, 'painwalkwiz', { startLocation: WARD, wizard: true });
    try {
      await runCommand(founder.page, `testharness body-wound ${patient.handle} body.torso.liver blunt 3`);
      const pt = patient.page.getByTestId('terminal');
      await expect(pt).toContainText(/Something deep in your torso is (hurting|agony)\./, { timeout: 30_000 });
      const row = patient.page.locator('[aria-label^="BODY:"]').first();
      await expect(row).toHaveAttribute('aria-label', /hurting|in agony/, { timeout: 30_000 });

      await runCommand(founder.page, `testharness afflict ${patient.handle} ${ANALGESIA}`);
      await expect(async () => {
        await runCommand(patient.page, 'assess');
        await expect(pt).toContainText(/The pain is dulled\./, { timeout: 4_000 });
      }).toPass({ timeout: 30_000 });
      await expect(row).toHaveAttribute('aria-label', /sore/, { timeout: 30_000 });
    } finally {
      await founder.close();
      await patient.close();
    }
  });
});
