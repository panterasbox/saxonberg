import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐⭐ **The Exchange build's live walk** (review question B3) — what a person
 * sees, over the blocking drive's player-facing steps 1, 2, 5 and 8:
 *
 *  1. `apps` — their line, through their Hollis Pal, and the store's prices;
 *  2. `which` — the card's app section headed by the carrier, and `which
 *     --verb dm` naming Messages and the phone;
 *  5. buying an app — the price question in the command bar, answered `yes`;
 *  8. a dead phone — the refusal naming the app and the phone, and the
 *     `which` card's app section greyed under *dead — charge it*.
 *
 * Reads the TRANSCRIPT for prose and the `which` CARD (`which-line`) for the
 * section. Stands in the testbed (a funded stand-in at its bank).
 */

const BANK = '/world/testbed/building/place/bank';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect
    .poll(async () => (await transcript(page)).slice(before.length), { timeout })
    .toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

/** The `which` card's line section, as a person reads it — and whether it is greyed. */
async function lineSection(page: Page): Promise<{ text: string; dim: string }> {
  const section = page.getByTestId('which-line').last();
  // Narrower than one card unit, the right column is a strip of chips: a
  // person clicks the `which` chip to open the card beside the terminal.
  if (!(await section.isVisible())) {
    await page.getByTestId('glance-chip').filter({ hasText: /^which$/ }).last().click();
  }
  await expect(section).toBeVisible({ timeout: 30_000 });
  return { text: await section.innerText(), dim: (await section.getAttribute('data-dim')) ?? '' };
}

test.describe('the Exchange build, in a browser', () => {
  test('⭐⭐ your line through your phone, an app bought, a dead phone that names the link', async ({ browser }) => {
    test.setTimeout(300_000);
    const w = await openWorldAs(browser, 'ex-walk', { startLocation: BANK });
    try {
      const A = w.page;

      // ── 1. `apps`: the line, through the Hollis Pal; the store with its prices ──
      const apps = await sayAwaiting(A, 'apps', /Your line, through your Hollis Pal/);
      expect(apps).toMatch(/Installed: Messages, Wallet, Calendar, Clock, Forums/);
      expect(apps).toMatch(/testbed-notes \(10z, yours to keep\)/);

      // ── 2. `which`: Messages, on your line, through your Hollis Pal; the card's section ──
      expect(await sayAwaiting(A, 'which --verb dm', /Messages, on your line/)).toMatch(
        /dm — Messages, on your line, through your Hollis Pal/,
      );
      await sayAwaiting(A, 'which', /Your line, through your Hollis Pal/);
      const lit = await lineSection(A);
      expect(lit.text).toMatch(/Your line, through your Hollis Pal/);
      expect(lit.dim).toBe('no');

      // ── 5. Buying: an account, the reserve's money, the price asked in the bar, `yes` ──
      await sayAwaiting(A, 'bank open', /account/i);
      const f = await openWorldAsFounder(browser, { startLocation: BANK });
      await sayAwaiting(f.page, `reserve override 100 to ${w.handle} "e2e: the Exchange walk"`, /mints 100 zorkmids/);
      await f.close();
      // The price is asked IN THE COMMAND BAR (a prompt with Yes / No), never
      // in the transcript: a person reads it there and clicks Yes.
      const before = await transcript(A);
      await runCommand(A, 'apps install testbed-notes');
      await expect(A.getByText(/Buy (testbed-)?notes for 10z, yours to keep\?/i).first()).toBeVisible({ timeout: 40_000 });
      await A.getByRole('button', { name: 'Yes', exact: true }).click();
      await expect
        .poll(async () => (await transcript(A)).slice(before.length), { timeout: 40_000 })
        .toMatch(/You buy Notes for 10z/);
      expect(await sayAwaiting(A, 'apps', /Notes/)).toMatch(/Installed:.*Notes/);

      // ── 8. A dead phone: the refusal names the link; the card's section greys ──
      await sayAwaiting(A, 'switch phone off', /off/i);
      expect(await sayAwaiting(A, 'calendar', /can't reach your line/)).toMatch(
        /Calendar can't reach your line: your Hollis Pal is off/,
      );
      await sayAwaiting(A, 'which', /Your line, through your Hollis Pal/);
      const greyed = await lineSection(A);
      expect(greyed.dim).toBe('yes');
      expect(greyed.text).toMatch(/off — switch it on/);
      await sayAwaiting(A, 'switch phone on', /on/i);
    } finally {
      await w.close();
    }
  });
});
