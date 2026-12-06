import { test, expect, request } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ Idea rows, WALKED — the player-facing half of
 * `packages/wire/tests/idea-rows.dirty.wire.test.ts` in a real browser, once,
 * at code-complete (the plan's *Test & gate strategy*, "The walk"):
 *
 *   1. char-gen: every people's card shows a classification, and its sex
 *      step offers male, female and intersex;
 *   2. a shade (a wizard character, killed through its own body's method)
 *      speaks and walks through the testbed hall's open doors;
 *   3. a lantern of orange liqueur is lit in the hall, and a second
 *      character standing there sees it lit;
 *   4. at Dave's Bar, the whiskey's and the gin's cards.
 *
 * Staging is the test seams only where a player cannot reach the state:
 * goods handed (`/auth/test-hand`) and the kill (the eval receiver).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const TESTBED = '/world/testbed';
const PLAZA = '/world/testbed/place/plaza';
const HALL = '/world/testbed/building/place/hall';
const BAR = '/world/lounge/place/bar';

const LANTERN = '/world/terminus/city/general-store/thing/lantern';
const ORANGE_LIQUEUR = '/trade/distilling/idea/material/spirit/orange-liqueur';

const PEOPLES = ['human', 'elf', 'dwarf', 'halfling', 'half-orc', 'tiefling', 'dragonborn', 'gnome', 'half-elf', 'orc'];

const WIDE = { contextOptions: { viewport: { width: 1920, height: 1200 } } };
const NOT_UNDERSTOOD = /don't understand|known command shape|too many arguments|unknown command/i;
const INANIMATE = /not currently animate|not animate|inanimate/i;

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async () =>
    (await transcript(page))
      .slice(before.length)
      .split('\n')
      .filter((l) => !l.startsWith('> '))
      .join('\n');
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** The inspection cards' bodies, newest last. */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h3')].map((h) => {
      const box = h.closest('article,section,div[class*=card],div[class*=Card]') ?? h.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

async function lookFor(page: Page, what: string, matching: RegExp, timeout = 45_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        await runCommand(page, `look ${what}`);
        body = (await cards(page)).reverse().find((c) => matching.test(c)) ?? '';
        return body;
      },
      { timeout, intervals: [1000, 2000, 3000] },
    )
    .toMatch(matching);
  return body;
}

async function seam<R = unknown>(path: string, data: Record<string, unknown>): Promise<R> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const res = await ctx.post(path, { data });
    expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
    return (await res.json()) as R;
  } finally {
    await ctx.dispose();
  }
}

const hand = async (handle: string, template: string, data?: Record<string, unknown>): Promise<string> =>
  (await seam<{ id: string }>('/auth/test-hand', data ? { handle, template, data } : { handle, template })).id;

test.describe('idea rows — walked', () => {
  test.describe.configure({ timeout: 900_000 });

  test('⭐ 1 — every people shows a classification and offers male, female and intersex', async ({ browser }) => {
    const ctx = await request.newContext({ baseURL: SERVER_URL });
    const res = await ctx.post('/auth/test-login', {
      data: { handle: `e2e-idea-rows-${Date.now()}-${Math.floor(Math.random() * 1e6)}` },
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
      for (const people of PEOPLES) {
        const option = page.getByTestId(`chargen-option-${people}`);
        await expect(option, people).toBeVisible();
        await option.hover();
        const dossier = page.getByTestId('chargen-detail-dossier');
        await expect(dossier, `${people}'s dossier`).toContainText('Animalia');
        await option.click();
        await page.getByTestId('chargen-next').click();
        for (const sex of ['male', 'female', 'intersex']) {
          await expect(page.getByTestId(`chargen-option-${sex}`), `${people} offers ${sex}`).toBeVisible();
        }
        console.log(`walk: ${people} — Animalia, male · female · intersex`);
        await page.getByTestId('chargen-back').click();
        await expect(page.getByTestId('chargen-step')).toHaveText(/choose your species/i);
      }
    } finally {
      await context?.close();
    }
  });

  test('⭐ 2 — a shade speaks and walks through the hall doors', async ({ browser }) => {
    const w = await openWorldAs(browser, 'idea-walk-shade', { startLocation: PLAZA, wizard: true, committees: [TESTBED], ...WIDE });
    const { page } = w;
    try {
      await sayAwaiting(page, 'look', /Obvious exits|plaza/i);
      await runCommand(page, `eval --parcel ${TESTBED} this.beginDying("exsanguination", 1)`);
      await expect(async () => {
        await runCommand(page, 'assess');
        expect(await transcript(page)).toMatch(/shade|ghost|undead|passage/i);
      }).toPass({ timeout: 120_000 });
      const said = await sayAwaiting(page, 'say I am still here', /You say|still here|refus|cannot|can't/i);
      expect(said, said).not.toMatch(INANIMATE);
      expect(said, said).toMatch(/still here/i);
      const went = await sayAwaiting(page, 'go north', /hall|refus|cannot|can't/i);
      expect(went, went).not.toMatch(INANIMATE);
      expect(went, went).not.toMatch(NOT_UNDERSTOOD);
      expect(went, went).toMatch(/hall/i);
    } finally {
      await w.close();
    }
  });

  test('⭐ 3 — a lantern of orange liqueur, lit, and seen lit by a second character', async ({ browser }) => {
    const a = await openWorldAs(browser, 'idea-walk-lighter', { startLocation: HALL, ...WIDE });
    const b = await openWorldAs(browser, 'idea-walk-watcher', { startLocation: HALL, ...WIDE });
    try {
      await sayAwaiting(a.page, 'look', /hall/i);
      await sayAwaiting(b.page, 'look', /hall/i);
      const id = await hand(a.handle, LANTERN, { interiorMaterial: ORANGE_LIQUEUR, interiorAmount: 0.2 });
      const lit = await sayAwaiting(a.page, `light #${id}`, /light|lit|flame|catch|burning|refus|can't|cannot/i);
      console.log(`walk: light → ${lit.trim().slice(0, 200)}`);
      expect(lit, lit).not.toMatch(NOT_UNDERSTOOD);
      expect(lit, lit).not.toMatch(/won't burn|does not burn|nothing to burn|can't light|cannot light/i);
      await sayAwaiting(a.page, `drop #${id}`, /drop|set down|put down/i);
      const seen = await lookFor(b.page, 'lantern', /lantern[\s\S]*(burning|lit|flame)/i);
      console.log(`walk: the watcher's card → ${seen.replace(/\s+/g, ' ').slice(0, 300)}`);
      expect(seen).toMatch(/burning|lit|flame/i);
    } finally {
      await a.close();
      await b.close();
    }
  });

  test('⭐ 4 — at Dave’s Bar, the whiskey’s and the gin’s cards', async ({ browser }) => {
    const w = await openWorldAs(browser, 'idea-walk-bar', { startLocation: BAR, ...WIDE });
    const { page } = w;
    try {
      await sayAwaiting(page, 'look', /Dave's Bar/);
      const whiskey = await lookFor(page, 'whiskey', /whiske?y/i);
      const gin = await lookFor(page, 'gin', /\bgin\b/i);
      console.log(`walk: whiskey card → ${whiskey.replace(/\s+/g, ' ').slice(0, 300)}`);
      console.log(`walk: gin card → ${gin.replace(/\s+/g, ' ').slice(0, 300)}`);
      expect(whiskey).toMatch(/whiske?y/i);
      expect(gin).toMatch(/\bgin\b/i);
    } finally {
      await w.close();
    }
  });
});
