import { test, expect, request } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { openWorldAs, openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐⭐ **The species build's browser walk** — the blocking drive's
 * player-facing steps as a person meets them on the screen (the system is
 * proved by `packages/wire/tests/species.dirty.wire.test.ts`):
 *
 * 1. char-gen's picker shows the eight peoples and no half species;
 * 2–3. a player in Dave's Bar reads its people (`look me`), and the dwarf's
 *    page says *Homo robustus*;
 * 4. an everyday animal (a cat, staged) is named outright;
 * 6b. Pilot the lambret reads *something like a cat* to a newcomer until a
 *    player who knows points it out (`point pilot`); a juniper labelled *rose*
 *    reads *rose*;
 * 10b. a plain channel post names its poster to a reader who never met them;
 * 15. the porter's card shows no picture and a **troll** chip, and the chip
 *    opens the troll page with its portrait.
 *
 * Staged with the wizard tools the drive uses: `clone` (the cat, Pilot, the
 * juniper) and `testharness competence` (the teller who knows a lambret).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const LOUNGE = '/world/lounge';
const BAR = '/world/lounge/place/bar';
const TESTBED = '/world/testbed';
const SHAFT_HEAD = '/world/testbed/place/shaft-head';

const PEOPLES = ['human', 'elf', 'dwarf', 'halfling', 'gnome', 'orc', 'tiefling', 'troll'];
const WIDE = { contextOptions: { viewport: { width: 1920, height: 1200 } } };

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`; wait for what it adds to the transcript to match `reply`; return it. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> =>
    (await transcript(page))
      .slice(before.length)
      .split('\n')
      .filter((l) => !l.startsWith('> '))
      .join('\n');
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** Wait until the transcript (from now) matches `reply` — a line someone else caused. */
async function hears(page: Page, reply: RegExp, timeout = 30_000): Promise<void> {
  await expect.poll(async () => transcript(page), { timeout }).toMatch(reply);
}

/** The inspection cards' text, newest last. */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="inspection-body"]')].map((b) => {
      const box = b.closest('article,section,div[class*=card],div[class*=Card]') ?? b.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

/** `look <what>` until a card or the transcript matches `matching`; what matched. */
async function lookFor(page: Page, what: string, matching: RegExp, timeout = 45_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        const before = await transcript(page);
        await runCommand(page, what ? `look ${what}` : 'look');
        await page.waitForTimeout(1_200);
        const said = (await transcript(page)).slice(before.length);
        body = matching.test(said) ? said : ((await cards(page)).reverse().find((c) => matching.test(c)) ?? said);
        return body;
      },
      { timeout, intervals: [1000, 2000, 3000] },
    )
    .toMatch(matching);
  return body;
}

test.describe('species — walked', () => {
  test.describe.configure({ timeout: 900_000 });

  test('⭐ 1 — char-gen offers the eight peoples, and no half species', async ({ browser }) => {
    const ctx = await request.newContext({ baseURL: SERVER_URL });
    const res = await ctx.post('/auth/test-login', {
      data: { handle: `e2e-species-${Date.now()}-${Math.floor(Math.random() * 1e6)}` },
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
      for (const people of PEOPLES) await expect(page.getByTestId(`chargen-option-${people}`), people).toBeVisible();
      for (const gone of ['half-elf', 'half-orc', 'dragonborn']) {
        await expect(page.getByTestId(`chargen-option-${gone}`), gone).toHaveCount(0);
      }
      console.log(`walk 1: the picker offers ${PEOPLES.join(', ')}`);
    } finally {
      await context?.close();
    }
  });

  test('⭐ 2–4 · 6b — the bar: a people, an everyday cat, Pilot told, a label', async ({ browser }) => {
    // The founder stages (a kind under any root clones by the realm's titles).
    const wiz = await openWorldAsFounder(browser, { startLocation: BAR, committees: [LOUNGE] });
    const me = await openWorldAs(browser, 'sp-walk-new', { startLocation: BAR, ...WIDE });
    try {
      // 2–3: who you are, and the dwarf's page.
      const self = await lookFor(me.page, 'me', /\bhuman\b/i);
      console.log(`walk 2: look me → ${self.replace(/\s+/g, ' ').slice(0, 160)}`);
      // Tolla (a dwarf) and Ambrose (a troll), whichever of the bar's cast is on.
      const bar = await lookFor(me.page, '', /Dave's Bar/);
      for (const [who, people] of [['tolla', 'dwarf'], ['ambrose', 'troll']] as const) {
        if (!new RegExp(`\\b${people}\\b|${who}`, 'i').test(bar)) continue;
        const seen = await lookFor(me.page, who, new RegExp(`\\b${people}\\b`, 'i'));
        console.log(`walk 3: look ${who} → ${seen.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
      const dwarf = await sayAwaiting(me.page, 'wiki dwarf', /Homo robustus/);
      console.log(`walk 3: wiki dwarf → ${dwarf.replace(/\s+/g, ' ').slice(0, 160)}`);
      // 4: an everyday animal, named outright.
      await sayAwaiting(wiz.page, 'clone /stuff/agent/cat --here', /cloned/);
      const room = await lookFor(me.page, '', /(?<!like )\b(a|an) (\w+ )?cat\b/i);
      expect(room).not.toMatch(/something like a cat/);
      console.log('walk 4: the room names a cat outright');
      // 6b: Pilot, unknown to the newcomer, until somebody who knows tells them.
      await sayAwaiting(wiz.page, 'clone /world/lounge/agent/pilot --here', /cloned/);
      await lookFor(me.page, 'pilot', /Pilot, something like a cat/);
      await sayAwaiting(wiz.page, 'testharness competence me natural-history competent', /natural-history/);
      const told = await sayAwaiting(wiz.page, 'point pilot', /That's Pilot — he's a lambret\./);
      console.log(`walk 6b: the teller → ${told.trim().slice(0, 160)}`);
      await hears(me.page, /That's Pilot — he's a lambret\./);
      const now = await lookFor(me.page, 'pilot', /Pilot, a lambret/);
      console.log(`walk 6b: told, the newcomer's look → ${now.replace(/\s+/g, ' ').slice(0, 160)}`);
      // The label.
      await sayAwaiting(wiz.page, 'clone /trade/farming/thing/plant/juniper --here', /cloned/);
      await sayAwaiting(me.page, 'label bush rose', /rose/);
      const rose = await lookFor(wiz.page, 'rose', /\brose\b/);
      console.log(`walk 6b: the label → ${rose.replace(/\s+/g, ' ').slice(0, 120)}`);
    } finally {
      await me.close();
      await wiz.close();
    }
  });

  test('⭐ 10b — a plain channel post names its poster to a reader who never met them', async ({ browser }) => {
    const ch = `spw${Date.now().toString(36).slice(-6)}`;
    const poster = await openWorldAs(browser, 'sp-walk-post', { startLocation: SHAFT_HEAD, ...WIDE });
    const reader = await openWorldAs(browser, 'sp-walk-read', { startLocation: BAR, ...WIDE });
    try {
      const made = await sayAwaiting(poster.page, `subject make ${ch}`, /Made \/home\/\S+/);
      const path = /Made (\/home\/\S+)/.exec(made)![1]!.replace(/[.,—]+$/, '');
      await sayAwaiting(poster.page, `title readers ${path} public`, /./);
      await sayAwaiting(poster.page, `chat on ${path}`, /./);
      await sayAwaiting(poster.page, `chat anonymity ${path} permit`, /./);
      await sayAwaiting(reader.page, `chat join ${path}`, /./);
      await runCommand(poster.page, `chat ${path} Is the bar open?`);
      const name = poster.handle;
      await hears(reader.page, new RegExp(`${name}\\s*: Is the bar open\\?`, 'i'));
      console.log(`walk 10b: the reader saw "${name}: Is the bar open?"`);
    } finally {
      await poster.close();
      await reader.close();
    }
  });

  test('⭐ 15 — the porter’s card: no picture, a troll chip, and the chip opens the troll page', async ({ browser }) => {
    const me = await openWorldAs(browser, 'sp-walk-card', { startLocation: SHAFT_HEAD, wizard: true, committees: [TESTBED], ...WIDE });
    try {
      const { page } = me;
      // The porter keeps no seat and wanders the testbed; he is usually here.
      await lookFor(page, 'porter', /Hobb|porter|troll/i);
      const chip = page.getByTestId('species-chip').last();
      await expect(chip).toBeVisible({ timeout: 20_000 });
      await expect(chip).toHaveText(/troll/);
      const body = chip.locator('xpath=ancestor::*[@data-testid="inspection-body"][1]');
      await expect(body.getByTestId('illustration-plate')).toHaveCount(0);
      console.log('walk 15: the porter’s card — no picture, a troll chip');
      const before = await transcript(page);
      await chip.click();
      await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout: 30_000 }).toMatch(/Troll/);
      // The page opens with the people's portrait.
      await expect
        .poll(async () => page.locator('img[src*="trollius"]').count(), { timeout: 30_000 })
        .toBeGreaterThan(0);
      console.log('walk 15: the chip opened the troll page with its portrait');
    } finally {
      await me.close();
    }
  });
});
