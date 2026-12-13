import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ The one-clock build, WALKED — the player-facing steps of
 * `packages/wire/tests/one-clock.dirty.wire.test.ts` in a browser, once, at
 * code-complete, in the testbed:
 *
 *   1. `analyze time` reads the world's rate, `scale: 4.25x`;
 *   4. a stand-in bleeding out (staged through its own driver with
 *      `testharness body-dying`) is saved by a bystander's `treat`;
 *  10. `sleep --for 20m` on the hall's bed, the clock moved past it, and
 *      the sleeper wakes on their own with the nap's line;
 *  11. bare `calendar` leads with the day ahead in real time.
 *
 * The transcript moments (the rescue, the nap, the calendar) are
 * screenshotted for a person to read: `ONE_CLOCK_WALK_OUT` names the directory.
 */

const OUT = process.env.ONE_CLOCK_WALK_OUT ?? 'test-results/one-clock-walk';

const SHOP = '/world/testbed/building/place/shop';
const HALL = '/world/testbed/building/place/hall';
const STAND_IN = '/world/testbed/agent/stand-in';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

async function snap(page: Page, name: string): Promise<void> {
  // The transcript does not follow a reply that lands below the fold: scroll
  // it to the newest line, or the shot shows the act's question and not its answer.
  await page
    .getByTestId('terminal')
    .evaluate((t) => {
      for (const el of [t, ...Array.from(t.querySelectorAll('*'))]) {
        if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight;
      }
    })
    .catch(() => undefined);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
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

test.describe('the one clock — walked', () => {
  // A first login on a cold world mints the character; the steps share the clock.
  test.describe.configure({ mode: 'serial', timeout: 300_000 });

  test('step 1: `analyze time` reads 4.25×', async ({ browser }) => {
    const { page, close } = await openWorldAs(browser, 'oc-walk-time', { startLocation: HALL });
    try {
      const said = await sayAwaiting(page, 'analyze time', /scale: \S+x/);
      expect(said).toMatch(/scale: 4\.25x/);
    } finally {
      await close();
    }
  });

  test('step 4: a bystander`s `treat` stops a bleed-out', async ({ browser }) => {
    const wiz = await openWorldAs(browser, 'oc-walk-wiz', {
      startLocation: SHOP,
      wizard: true,
      committees: ['/world/testbed'],
    });
    const medic = await openWorldAs(browser, 'oc-walk-medic', { startLocation: SHOP });
    try {
      const cloned = await sayAwaiting(wiz.page, `clone ${STAND_IN} --here`, /→ [^(]*\([^)]+\)/);
      const id = /→ [^(]*\(([^)]+)\)/.exec(cloned)?.[1] ?? '';
      expect(id, cloned).not.toBe('');
      // The awaited words are the reply's: the echoed command reads `body-dying` too.
      const staged = await sayAwaiting(wiz.page, `testharness body-dying #${id} exsanguination`, /is dying of|is not dying|cannot|can't/);
      expect(staged).toMatch(/is dying of exsanguination — \d+s left\./);
      const seen = await sayAwaiting(medic.page, `assess #${id}`, /is dying/);
      expect(seen).toMatch(/is dying/);
      const treated = await sayAwaiting(medic.page, `treat #${id}`, /no longer dying/);
      expect(treated).toMatch(/You press both hands hard over .+'s wound\. The bleeding slows to a seep\./);
      expect(treated).toMatch(/is no longer dying\. The wound still needs stitching\./);
      // The room saw the act.
      await expect(wiz.page.getByTestId('terminal')).toContainText(/presses both hands over .+'s wound\./, { timeout: 20_000 });
      await snap(medic.page, 'step4-treat-rescue');
    } finally {
      await medic.close();
      await wiz.close();
    }
  });

  test('step 10: `sleep --for 20m` wakes the sleeper on their own', async ({ browser }) => {
    const me = await openWorldAs(browser, 'oc-walk-nap', { startLocation: HALL });
    const wiz = await openWorldAs(browser, 'oc-walk-napwiz', { startLocation: HALL, wizard: true });
    try {
      await sayAwaiting(me.page, 'lie bed', /You lie/);
      const began = await sayAwaiting(me.page, 'sleep --for 20m', /close your eyes/);
      expect(began).toContain('You lie down and close your eyes for twenty minutes.');
      await sayAwaiting(wiz.page, 'testharness clock-advance 21m', /clock moved/i, 60_000);
      await expect(me.page.getByTestId('terminal')).toContainText('You wake after twenty minutes, a little less tired.', {
        timeout: 30_000,
      });
      await snap(me.page, 'step10-sleep-for');
    } finally {
      await wiz.close();
      await me.close();
    }
  });

  test('step 11: bare `calendar` leads with the day ahead', async ({ browser }) => {
    const { page, close } = await openWorldAs(browser, 'oc-walk-cal', { startLocation: HALL });
    try {
      const said = await sayAwaiting(page, 'calendar', /Now: \d\d:\d\d/);
      expect(said).toMatch(/Now: \d\d:\d\d, .+\./);
      expect(said).toMatch(/(Sunset|Sunrise) in (about .+|under a minute)\./);
      // The hall is the testbed venue's, open 08:00–22:00: it closes or opens.
      expect(said).toMatch(/The testbed hall (closes|opens) in (about .+|under a minute)\./);
      await snap(page, 'step11-calendar');
    } finally {
      await close();
    }
  });
});
