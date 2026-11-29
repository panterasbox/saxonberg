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
 *  - 5 · in the infirmary ward, someone else sees the wince;
 *  - 7 · a painkiller — the row drops to sore and the wince goes.
 */

const VESTIBULE = '/world/newbie-wilds/delve/vestibule';
const WARD = '/world/terminus/infirmary/ward';
const ANALGESIA = '/platform/idea/Condition/metabolism/analgesia';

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
      await expect(transcript).toContainText(/Your (left|right) foot is (sore|hurting|agony)\./, { timeout: 30_000 });
      await expect(body).toHaveAttribute('aria-label', /sore|hurting|in agony/, { timeout: 30_000 });
      await runCommand(me.page, 'look me');
      await expect(transcript).toContainText(/You feel a (stabbing|stinging) pain in your (left|right) foot\./, {
        timeout: 20_000,
      });
    } finally {
      await me.close();
    }
  });

  test('5 · 7 · the wince in the ward, and the painkiller that takes it', async ({ browser }) => {
    test.setTimeout(600_000);
    const patient = await openWorldAs(browser, 'painwalkpt', { startLocation: WARD });
    const onlooker = await openWorldAs(browser, 'painwalksee', { startLocation: WARD });
    const founder = await openWorldAs(browser, 'painwalkwiz', { startLocation: WARD, wizard: true });
    try {
      await runCommand(founder.page, `testharness body-wound ${patient.handle} body.torso.liver blunt 1.4`);
      const pt = patient.page.getByTestId('terminal');
      await expect(pt).toContainText(/Something deep in your torso is (hurting|agony)\./, { timeout: 30_000 });
      const row = patient.page.locator('[aria-label^="BODY:"]').first();
      await expect(row).toHaveAttribute('aria-label', /hurting|in agony/, { timeout: 30_000 });

      const seen = onlooker.page.getByTestId('terminal');
      await runCommand(onlooker.page, `look ${patient.handle}`);
      await expect(seen).toContainText(/They are (wincing|in agony)\./, { timeout: 20_000 });

      await runCommand(founder.page, `testharness afflict ${patient.handle} ${ANALGESIA}`);
      await expect(async () => {
        await runCommand(patient.page, 'assess');
        await expect(pt).toContainText(/The pain is dulled\./, { timeout: 4_000 });
      }).toPass({ timeout: 30_000 });
      await expect(row).toHaveAttribute('aria-label', /sore/, { timeout: 30_000 });
    } finally {
      await founder.close();
      await onlooker.close();
      await patient.close();
    }
  });
});
