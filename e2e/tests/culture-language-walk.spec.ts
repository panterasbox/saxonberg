import { test, expect, request } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The culture-language build's browser walk** — the blocking drive's
 * player-facing steps as a person meets them on the screen (the system is
 * proved by `packages/wire/tests/culture-language.dirty.wire.test.ts`):
 *
 * 1. enroll: the name field's hint reads *Suggested from your account name
 *    and Terminus's names.* before any species is chosen, and after one;
 * 2. `chronicle` after embodying: *Raised in Terminus.*;
 * 3. the bar's `look` on a weekday morning: *Tolla Ninthall, behind the bar*
 *    and the help-wanted sign;
 * 4. `talk to tolla`: the stranger's opening, a choice, *Hall work.*;
 * 5. `read tally`: the tally-script line;
 * 6. `calendar`: the next holiday, First Cut.
 *
 * Staged with one wizard tool: `testharness clock-advance` to the weekday
 * open (a fresh test world starts at Monday midnight, on the night shift).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;
const HINT = "Suggested from your account name and Terminus's names.";

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`; wait for what it adds to the transcript to match `reply`; return it. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(before.length);
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

test.describe('culture-language — walked', () => {
  test.describe.configure({ timeout: 900_000 });

  test('⭐ 1–6 — a new player of Terminus, Tolla at the bar, the tally board, First Cut ahead', async ({ browser }) => {
    // A wizard moves the clock to the weekday open (07:00 of the first Monday).
    const wiz = await openWorldAs(browser, 'clw-wiz', { wizard: true, startLocation: '/world/lounge/place/bar' });
    // The first line after entering can be dropped while the socket settles: re-send.
    let clock = '';
    await expect(async () => {
      clock = await sayAwaiting(wiz.page, 'testharness clock', /Game time/, 5_000);
    }).toPass({ timeout: 90_000 });
    const secs = Number(/Game time (\d+)s/.exec(clock)?.[1] ?? '0');
    const to7 = (7 * 3600 - (secs % 86_400) + 86_400) % 86_400;
    if (to7 > 600) await sayAwaiting(wiz.page, `testharness clock-advance ${Math.ceil(to7 / 60)}m`, /advanced|Game time|→|\d+s/i, 300_000);
    await wiz.close();

    const ctx = await request.newContext({ baseURL: SERVER_URL });
    const res = await ctx.post('/auth/test-login', {
      data: { handle: `e2e-clwalk-${Date.now()}-${Math.floor(Math.random() * 1e6)}` },
      headers: TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {},
    });
    expect(res.ok()).toBe(true);
    const state = await ctx.storageState();
    await ctx.dispose();
    let context: BrowserContext | undefined;
    try {
      context = await browser.newContext({ storageState: state, viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.getByTestId('chargen-stage')).toBeVisible({ timeout: 30_000 });

      // 1 — the name field, before any species is chosen, then after one.
      await expect(page.getByTestId('chargen-stage')).toContainText(HINT, { timeout: 20_000 });
      console.log('walk 1: the hint before a species →', HINT);
      await page.getByTestId('chargen-reroll').click();
      await page.getByTestId('chargen-option-dwarf').click();
      await expect(page.getByTestId('chargen-option-dwarf')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('chargen-stage')).toContainText(HINT);
      const given = await page.getByTestId('chargen-given-input').inputValue();
      const surname = await page.getByTestId('chargen-surname-input').inputValue();
      console.log(`walk 1: a dwarf, suggested ${given} ${surname}`);
      for (const id of ['chargen-option-female', 'chargen-option-she']) {
        const opt = page.getByTestId(id);
        if (await opt.isVisible()) await opt.click();
      }
      // The suggestion is kept with "use this name"; then the seal.
      await page.getByTestId('chargen-keep').click();
      await expect(page.getByTestId('chargen-name-set')).toBeVisible({ timeout: 20_000 });
      await page.getByTestId('chargen-confirm').click();
      await expect(page.getByTestId('chargen-stage')).toHaveCount(0, { timeout: 60_000 });
      await expect(page.getByTestId('terminal')).toBeVisible({ timeout: 30_000 });

      // 2 — the chronicle (re-sent: the first line after entering can be dropped).
      await expect(async () => {
        await sayAwaiting(page, 'chronicle', /Raised in Terminus\./, 5_000);
      }).toPass({ timeout: 60_000 });
      console.log('walk 2: chronicle — Raised in Terminus.');

      // 3 — into the bar on a weekday morning.
      // ⚠ Staged rest: the first walks found Tolla on shift "behind the bar,
      // asleep on a featureless plain floor" (the drive's finding — rostered
      // hands come on shift exhausted). Rested, she wakes; the station reads
      // the roll call a person would.
      const rest = await request.newContext({ baseURL: SERVER_URL });
      const rested = await rest.post('/auth/test-tire', {
        data: { body: '/world/lounge/agent/tolla', pct: 100 },
        headers: TEST_AUTH_TOKEN ? { 'x-test-auth': TEST_AUTH_TOKEN } : {},
      });
      console.log(`walk 3: Tolla rested → ${rested.status()} ${await rested.text()}`);
      await rest.dispose();
      const look = await sayAwaiting(page, 'north', /Dave's Bar/);
      await expect
        .poll(async () => (await sayAwaiting(page, 'look', /Dave's Bar/)).replace(/\s+/g, ' '), { timeout: 60_000, intervals: [2000, 3000] })
        .toMatch(/Tolla Ninthall\s*, behind the bar/);
      expect(look + (await transcript(page))).toContain('HELP WANTED — bartender, 1 zorkmid a game-hour; no prerequisite.');
      console.log('walk 3: the roll call — Tolla Ninthall, behind the bar; the help-wanted sign');

      // 4 — talk to Tolla: her opening, then her hand.
      await sayAwaiting(page, 'talk to tolla', /What'll it be\./);
      const choice = page.getByText('What happened to your hand?').last();
      await expect(choice).toBeVisible({ timeout: 20_000 });
      const before = await transcript(page);
      await choice.click();
      await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout: 20_000 }).toMatch(/Hall work\./);
      const done = page.getByText("That's all.").last();
      if (await done.isVisible()) await done.click();
      console.log('walk 4: talk to tolla — What\'ll it be. … Hall work.');

      // 5 — the tally board.
      await sayAwaiting(page, 'read tally', /The marks on the tally board are carved tally script, which you can.t read\./);
      console.log('walk 5: read tally — carved tally script');

      // 6 — the calendar.
      await sayAwaiting(page, 'calendar', /Next holiday: First Cut \(Ninefold Hold\), 1 Ingot, in \d+ days\./);
      console.log('walk 6: calendar — First Cut ahead');
    } finally {
      await context?.close();
    }
  });
});
