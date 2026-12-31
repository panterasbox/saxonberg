import { test, expect, request } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ Row folders, WALKED — the player-facing half of
 * `packages/wire/tests/row-folders.dirty.wire.test.ts` in a real browser,
 * once, at /finalize (MR !802; row-composition-slate § *What the folder pass left*):
 *
 *   1. `help social` lists the category's verbs, now that its controllers
 *      and views sit in sub-area folders (`speech/`, `people/`, `gathering/`);
 *   2. a refusal reads its reason row's words from a moved reason folder;
 *   3. enrollment offers intersex, takes it, and the draft reads it back;
 *   4. `look` at a thing whose row moved into a family folder.
 *
 * The build moved files, so the walk's question is only "does a person
 * still read the same game" — no line here should be garbled or missing.
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TEST_AUTH_TOKEN = process.env.TEST_AUTH_TOKEN;

const SQUARE = '/world/terminus/city/market/square';
const STORE = '/world/terminus/city/general-store/shop-floor';
/** A row from a W4 family folder (trade-distilling `spirit-bottle/`). */
const MOVED_THING_FOLDER = '/goods/cuisine/thing/drink/spirit-bottle/';
const SHOTS = 'test-results/row-folders-walk';
const WIDE = { contextOptions: { viewport: { width: 1600, height: 1000 } } };

/** Words a person should never have to read. */
const GARBLED = /undefined|\[object Object\]|\bNaN\b|went wrong/i;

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

async function hand(handle: string, template: string): Promise<string> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post('/auth/test-hand', { data: { handle, template } });
    const text = await res.text();
    expect(res.ok(), `hand ${template}: ${text}`).toBe(true);
    return (JSON.parse(text) as { id: string }).id;
  } finally {
    await ctx.dispose();
  }
}

test.describe('row folders — walked', () => {
  test.describe.configure({ timeout: 600_000 });

  test('⭐ 1 · help social lists its verbs from the sub-area folders', async ({ browser }) => {
    const w = await openWorldAs(browser, 'rf-walk-help', { startLocation: SQUARE, ...WIDE });
    const { page } = w;
    try {
      // One verb from each sub-area: speech/, people/, gathering/.
      const said = await sayAwaiting(page, 'help social', /\bsay\b/);
      for (const verb of ['say', 'whisper', 'who', 'contacts', 'party', 'forum']) {
        expect(said, `help social lists ${verb}`).toMatch(new RegExp(`(^|[^a-z-])${verb}([^a-z-]|$)`));
      }
      expect(said).not.toMatch(GARBLED);
      await page.screenshot({ path: `${SHOTS}/01-help-social.png`, fullPage: true });
      // A verb from a moved controller folder still runs.
      await sayAwaiting(page, 'say the folders moved and nothing else', /the folders moved and nothing else/);
    } finally {
      await w.close();
    }
  });

  test('⭐ 2 · a refusal reads its reason row from a moved folder', async ({ browser }) => {
    const w = await openWorldAs(browser, 'rf-walk-refuse', { startLocation: SQUARE, ...WIDE });
    const { page } = w;
    try {
      // `job apply` on no such ad: refused from `reasons/hiring/apply/`.
      const said = await sayAwaiting(page, 'job apply no-such-ad-zz', /./);
      expect(said, 'refused, in words').toMatch(/[a-z]{3,}/i);
      expect(said).not.toMatch(GARBLED);
      expect(said, 'not an unknown verb').not.toMatch(/don't understand|unknown command/i);
      await page.screenshot({ path: `${SHOTS}/02-refusal.png`, fullPage: true });
    } finally {
      await w.close();
    }
  });

  test('⭐ 3 · enrollment offers intersex, takes it, and reads it back', async ({ browser }) => {
    const ctx = await request.newContext({ baseURL: SERVER_URL });
    const res = await ctx.post('/auth/test-login', {
      data: { handle: `e2e-rf-sex-${Date.now()}-${Math.floor(Math.random() * 1e6)}` },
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
      const stage = page.getByTestId('chargen-stage');
      await expect(stage).toBeVisible({ timeout: 30_000 });

      const human = page.getByTestId('chargen-option-human');
      await human.click();
      await expect(human).toHaveAttribute('aria-pressed', 'true');

      // The sex step offers what the body accepts — one table now.
      for (const sex of ['male', 'female', 'intersex']) {
        await expect(page.getByTestId(`chargen-option-${sex}`), `offers ${sex}`).toBeVisible();
      }
      const intersex = page.getByTestId('chargen-option-intersex');
      await intersex.click();
      await expect(intersex).toHaveAttribute('aria-pressed', 'true');
      const they = page.getByTestId('chargen-option-they');
      await they.click();
      await expect(they).toHaveAttribute('aria-pressed', 'true');
      // The draft reads the choice back.
      await expect(stage).toContainText(/intersex/i);
      await page.screenshot({ path: `${SHOTS}/03-intersex.png`, fullPage: true });

      await page.getByTestId('chargen-given-input').fill('Ostrava');
      await page.getByTestId('chargen-surname-input').fill('Fold');
      // The articles are one page now (fill in any order): the name is set
      // by its own button, not a next step.
      await page.getByTestId('chargen-name-set').click();
      await expect(page.getByTestId('chargen-confirm')).toBeVisible();
      await page.getByTestId('chargen-confirm').click();

      // The body spawns; `look me` reads without a garbled line.
      const input = page.getByPlaceholder('Enter command...');
      await expect(input).toBeVisible({ timeout: 30_000 });
      await expect(async () => {
        await input.fill('look me');
        await input.press('Enter');
        await expect(page.getByText(/Ostrava/).first()).toBeVisible({ timeout: 3_000 });
      }).toPass({ timeout: 30_000 });
      expect(await transcript(page)).not.toMatch(GARBLED);
      await page.screenshot({ path: `${SHOTS}/03-body.png`, fullPage: true });
    } finally {
      await context?.close();
    }
  });

  test('⭐ 4 · look at a thing from a moved family folder', async ({ browser }) => {
    const handleBase = 'rf-walk-look';
    const w = await openWorldAs(browser, handleBase, { startLocation: STORE, ...WIDE });
    const { page } = w;
    try {
      const row = `${MOVED_THING_FOLDER}gin`;
      const id = await hand(w.handle, row);
      let body = '';
      await expect
        .poll(
          async () => {
            await runCommand(page, `look #${id}`);
            body = (await cards(page)).reverse().find((c) => c.length > 10) ?? '';
            return body;
          },
          { timeout: 45_000, intervals: [1000, 2000, 3000] },
        )
        .toMatch(/[a-z]{3,}/i);
      expect(body).not.toMatch(GARBLED);
      await page.screenshot({ path: `${SHOTS}/04-look.png`, fullPage: true });
    } finally {
      await w.close();
    }
  });
});
