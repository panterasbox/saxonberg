import { test, expect, request } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { commandInput, enterWorld, mintSession, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐ Three folders in every pack, walked (requirements § The drive, steps 4 and
 * 5 in a browser): every pack file moved and no address did, so the lounge, the
 * bar and Market Street are as they were, and the editor asks for what is not a
 * document's body — its folder, its name and its kind — and lets a person write
 * the rest. The wire half is `packages/wire/tests/pack-folders.dirty.wire.test.ts`.
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2031
 *   VITE_SERVER_URL=http://localhost:2031 VITE_WS_URL=ws://localhost:2031 vite --port 5191
 *   E2E_SERVER_URL=http://localhost:2031 E2E_CLIENT_URL=http://localhost:5191 \
 *     pnpm --filter @saxonberg/e2e exec playwright test pack-folders-walk
 */

const WIDE = { viewport: { width: 1600, height: 1000 } };
const TESTBED = '/world/testbed';
const opened: BrowserContext[] = [];

/** One of the test world's staging routes. */
async function stage(route: string, data: object): Promise<Record<string, unknown>> {
  const token = process.env.TEST_AUTH_TOKEN;
  const ctx = await request.newContext({ baseURL: process.env.E2E_SERVER_URL ?? 'http://localhost:2010' });
  try {
    const res = await ctx.post(`/auth/${route}`, { data, headers: token ? { 'x-test-auth': token } : {}, timeout: 120_000 });
    const body = (await res.json()) as Record<string, unknown>;
    expect(res.ok(), `${route}: ${JSON.stringify(body)}`).toBe(true);
    return body;
  } finally {
    await ctx.dispose();
  }
}

/** On to the afternoon, when somebody is behind the bar. */
async function toAfternoon(): Promise<void> {
  const day = 24 * 3600;
  const now = Number((await stage('test-clock', {})).now);
  const left = (((15 * 3600 - (now % day)) % day) + day) % day + 120;
  for (let to = left; to > 0; to -= 5 * 3600) await stage('test-clock', { advance: `${Math.min(to, 5 * 3600)} seconds` });
}

async function person(browser: Browser, called: string, startLocation: string): Promise<Page> {
  const { state } = await mintSession({
    handle: called, withCharacter: true, startLocation, committees: [TESTBED],
  });
  const { context, page } = await enterWorld(browser, state, WIDE);
  opened.push(context);
  await expect(commandInput(page)).toBeVisible({ timeout: 30_000 });
  return page;
}

const transcript = async (page: Page): Promise<string> =>
  (await page.locator('[data-frame-id]').allInnerTexts()).join(' ').replace(/\s+/g, ' ');

/** Type it, and wait until the screen has said `reply` since. */
async function type(page: Page, line: string, reply: RegExp, timeout = 60_000): Promise<void> {
  await expect(async () => {
    const from = (await transcript(page)).length;
    await runCommand(page, line);
    await expect.poll(async () => (await transcript(page)).slice(from), { timeout: 20_000 }).toMatch(reply);
  }).toPass({ timeout });
}

test.describe('three folders in every pack — walked', () => {
  test.describe.configure({ mode: 'serial', timeout: 900_000 });
  test.afterEach(async () => {
    for (const c of opened.splice(0)) await c.close();
  });

  test('the bar, the lounge and Market Street are as they were', async ({ browser }) => {
    await toAfternoon();
    const opener = uniqueHandle('pf-bar');
    const bar = await person(browser, opener, '/world/lounge/place/bar');
    await type(bar, 'look', /Dave's Bar/i);
    await type(bar, 'menu', /daiquiri/i);
    await bar.screenshot({ path: 'test-results/pack-folders-1-bar.png' });
    // Coin in hand, as a newcomer has it.
    await stage('test-arrive', { handle: opener });
    await type(bar, 'order gin-tonic', /is set down in front of you/, 120_000);
    await type(bar, ';smile', /You smile/i);
    await type(bar, 'help order', /order/i);
    await runCommand(bar, 'wiki guide:being-asked');
    await expect(bar.getByTestId('card-wiki').last()).toBeVisible({ timeout: 30_000 });
    await bar.screenshot({ path: 'test-results/pack-folders-2-wiki.png' });

    const street = await person(browser, uniqueHandle('pf-street'), '/world/eternal-city/place/middle');
    await type(street, 'look', /Market Street/i);
    await street.screenshot({ path: 'test-results/pack-folders-3-street.png' });
  });

  test('a new document says its folder, its name and its kind, and only its body is written', async ({ browser }) => {
    const page = await person(browser, uniqueHandle('pf-hester'), '/world/testbed/place/plaza');
    await runCommand(page, 'cms');
    // Down the documents tree, as a person goes: each folder opens the next.
    for (const path of ['/', '/world', TESTBED]) {
      const folder = page.getByTestId(`cms-node-document:${path}`);
      await expect(folder).toBeVisible({ timeout: 30_000 });
      await folder.scrollIntoViewIfNeeded();
      await folder.click();
    }
    await page.getByTestId(`cms-new-document-${TESTBED}`).click({ timeout: 30_000 });
    const form = page.getByRole('form', { name: 'New document' });
    const make = form.getByRole('button', { name: 'New document' });
    await expect(make).toBeInViewport();
    await expect(make).toBeDisabled();
    const name = `Hester's Notes ${Date.now().toString(36)}`;
    await form.getByLabel('Folder').fill(`${TESTBED}/winter`);
    await form.getByLabel('Name').fill(name);
    await expect(make, 'no kind picked').toBeDisabled();
    await page.screenshot({ path: 'test-results/pack-folders-4-form.png' });
    await form.getByLabel('Kind').selectOption({ label: 'Text' });
    await expect(make).toBeEnabled();
    await make.click();

    const leaf = name.toLowerCase().replace("'", '').replace(/ /g, '-');
    const where = page.getByTestId('cms-editor-where');
    await expect(where).toContainText(`documents:${TESTBED}/winter/${leaf}`, { timeout: 20_000 });
    await expect(page.getByTestId('cms-editor-facts')).toContainText(/Kind\s*Text/);
    await expect(page.getByTestId('cms-editor-facts')).toContainText(/Owner\s*\S/);
    await page.screenshot({ path: 'test-results/pack-folders-5-new.png' });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(where, 'saved, in the folder asked for').toContainText(`${TESTBED}/winter/${leaf}`, { timeout: 20_000 });
    await expect(page.getByTestId('client-body-cms').getByRole('alert')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/pack-folders-6-saved.png' });

    // The narrow window and the phone: the form is read there too.
    for (const [width, height, at] of [[1100, 760, 'laptop'], [400, 820, 'phone']] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      await page.screenshot({ path: `test-results/pack-folders-7-${at}.png` });
    }
  });
});
