import { test, expect } from '@playwright/test';
import type { Browser, Page, Locator } from '@playwright/test';
import { answerAge, commandInput, enterWorld, mintSession, runCommand, sendAndSee, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The CMS walk — what a person SEES of the CMS build, in a real
 * Chromium on the real client (the wire drive,
 * `packages/wire/tests/cms.dirty.wire.test.ts`, proves the flows; this
 * proves a person can use them). Requirements § The drive, the steps the
 * plan puts in a browser:
 *
 *   1  Wren (holds nothing, no wizard) opens the account menu: **CMS**; the
 *      card's three roots — content · source · documents. Extra checkpoint:
 *      a guest's menu shows CMS too, and `cms` answers the needs-character line
 *   2  a source file opens with its text and the **read only** chip; Save is
 *      refused inline with the server's line; the header reads whole (the
 *      card opens two columns wide)
 *   3  the search box: `lambret` → the documents hit (no content row is Wren's
 *      to read); a click opens it
 *   4  `cms /trade/glass` opens the tree there, expanded; `cms /nowhere` says so
 *   5  the wiki leaf's **Open as card** opens the reading card on Lambret; a
 *      law leaf's opens it as a reference entry (extra checkpoint, ruling 13)
 *   7  `wiki chattel`; a reference link (`type.Grade`) shows Grade in place;
 *      **‹ Back** returns to Chattel
 *   8  `help mixin.Container` — the stub's sentence in the same card
 *  10  `look`; a solid stripe (whatever interface it names); **About <Mixin>**;
 *      the reading card on its page
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2013
 *   VITE_SERVER_URL=http://localhost:2013 VITE_WS_URL=ws://localhost:2013 vite --port 5183
 *   E2E_SERVER_URL=http://localhost:2013 E2E_CLIENT_URL=http://localhost:5183 \
 *     pnpm --filter @saxonberg/e2e exec playwright test cms-walk
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const PLAZA = '/world/testbed/place/plaza';
const NEEDS_CHARACTER = 'Browsing the game needs a character. Make one and it is yours to read.';
/** Wide enough for the card column beside the terminal. */
const WIDE = { viewport: { width: 1600, height: 1000 } };

/** Everything the page's transcript says, one line per frame. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

const reading = (page: Page): Locator => page.getByTestId('card-wiki').last();
const node = (page: Page, backend: string, path: string): Locator => page.getByTestId(`cms-node-${backend}:${path}`);

async function enter(browser: Browser, prefix: string) {
  const { state, handle } = await mintSession({ handle: uniqueHandle(prefix), withCharacter: true, startLocation: PLAZA });
  const { context, page } = await enterWorld(browser, state, WIDE);
  return { page, handle, close: () => context.close() };
}

/**
 * ⭐ The reader's header reads whole (owner, cms /finalize: the CMS card
 * opens two columns wide): the path is not cut short by its ellipsis, and
 * the **read only** chip, when there is one, sits clear of the buttons.
 */
async function headerReadsWhole(page: Page, chip: boolean): Promise<void> {
  const fit = await page.getByTestId('cms-editor-where').evaluate((where) => {
    const path = where.querySelector('[data-testid="cms-editor-path"]') as HTMLElement | null;
    const readOnly = where.querySelector('[data-testid="cms-read-only"]') as HTMLElement | null;
    const actions = where.nextElementSibling as HTMLElement | null;
    // Two boxes overlap when they share area — the buttons may sit on the
    // next line, and then nothing is under them.
    const overlap = (a: HTMLElement, b: HTMLElement | null): boolean => {
      if (b === null) return false;
      const r = a.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      return r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1;
    };
    return {
      path: path?.textContent ?? '',
      pathClipped: path === null || path.scrollWidth > path.clientWidth + 1,
      chip: readOnly !== null,
      chipClipped:
        readOnly !== null && (readOnly.scrollWidth > readOnly.clientWidth + 1 || overlap(readOnly, actions)),
      pathUnderButtons: path !== null && overlap(path, actions),
    };
  });
  expect(fit.pathClipped, `the path header "${fit.path}" reads whole`).toBe(false);
  expect(fit.pathUnderButtons, 'the path is clear of the buttons').toBe(false);
  expect(fit.chip, 'the read only chip').toBe(chip);
  expect(fit.chipClipped, 'the read only chip is clear of the buttons').toBe(false);
}

/** Bring the CMS card up (build mode's feed), whether or not its chip is folded. */
async function cmsCard(page: Page): Promise<void> {
  await expect(node(page, 'document', '/')).toBeVisible({ timeout: 30_000 });
}

test.describe('the CMS — the walk', () => {
  test.setTimeout(600_000);

  test('a guest sees the CMS item; opening it says browsing needs a character', async ({ browser }) => {
    const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] }, ...WIDE });
    const page = await visitor.newPage();
    try {
      await page.goto(`${CLIENT_URL}/`);
      await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      await page.getByRole('button', { name: 'Look around as a guest' }).click();
      await answerAge(page);
      await expect(commandInput(page)).toBeVisible({ timeout: 25_000 });
      await sendAndSee(page, 'look', page.getByText(/Obvious exits/i).first());
      await page.locator('[aria-haspopup="menu"]').first().click();
      await expect(page.getByRole('menuitem', { name: 'CMS' })).toBeVisible();
      await page.keyboard.press('Escape');
      await runCommand(page, 'cms');
      await expect.poll(() => transcript(page), { timeout: 20_000 }).toContain(NEEDS_CHARACTER);
      await page.screenshot({ path: 'test-results/cms-walk-0-guest.png' });
    } finally {
      await visitor.close();
    }
  });

  test('Wren browses, searches, reads; the reading card follows links and goes back; the inspection chip opens a mixin page', async ({ browser }) => {
    const wren = await enter(browser, 'cms-wren');
    const { page } = wren;
    try {
      // 1 — the menu item, then the card's three roots.
      await page.locator('[aria-haspopup="menu"]').first().click();
      const item = page.getByRole('menuitem', { name: 'CMS' });
      await expect(item).toBeVisible();
      await item.click();
      await runCommand(page, 'cms');
      await cmsCard(page);
      for (const [backend, name] of [['content', 'content'], ['source', 'source'], ['document', 'documents']] as const) {
        await expect(node(page, backend, '/')).toContainText(name);
      }
      await expect(page.getByText('Select a leaf in the explorer to read it.')).toBeVisible();
      await page.screenshot({ path: 'test-results/cms-walk-1-roots.png' });

      // 2 — a source file: its text, read only; Save refused with the server's line.
      await runCommand(page, 'cms /lib/fire/Hob.ts');
      const where = page.getByTestId('cms-editor-where');
      await expect(where).toContainText('source:/lib/fire/Hob.ts', { timeout: 30_000 });
      await expect(where).toContainText('read only');
      await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30_000 });
      await headerReadsWhole(page, true);
      await page.locator('.monaco-editor textarea').first().focus();
      await page.keyboard.press('Control+End');
      await page.keyboard.type(' ');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByTestId('client-body-cms').getByRole('alert').first()).toContainText(
        '/server/src/mud/lib/fire/Hob.ts is TypeScript, and authoring code asks for the wizard axis',
        { timeout: 20_000 },
      );
      await page.screenshot({ path: 'test-results/cms-walk-2-read-only.png' });
      await page.getByRole('button', { name: 'Dismiss error' }).first().click().catch(() => undefined);

      // 3 — the search box.
      const box = page.getByRole('searchbox', { name: 'Search the CMS' });
      await expect(box).toHaveAttribute('placeholder', 'Search names and paths…');
      await box.fill('lambret');
      const results = page.getByTestId('cms-search-results');
      await expect(results).toContainText('/wiki/main/lambret', { timeout: 20_000 });
      // ⭐ The content read rule stands (owner, 2026-12-22): a player who
      // holds nothing reads no content row under /stuff — no content hit.
      await expect(results).not.toContainText('/nature/idea/species/lambret');
      await expect(results).toContainText('source');
      await page.screenshot({ path: 'test-results/cms-walk-3-search.png' });
      await results.getByRole('button', { name: '/wiki/main/lambret' }).click();
      await expect(where).toContainText('documents:/wiki/main/lambret', { timeout: 20_000 });
      await box.fill('lambretx');
      await expect(results).toContainText('Nothing named or pathed like "lambretx".', { timeout: 20_000 });
      await box.fill('');

      // 5 — Open as card: the reading card on Lambret.
      await box.fill('lambret');
      await results.getByRole('button', { name: '/wiki/main/lambret' }).click();
      await expect(where).toContainText('documents:/wiki/main/lambret', { timeout: 20_000 });
      // The wiki leaf reads in the CMS read only (`wiki edit` writes it).
      await headerReadsWhole(page, true);
      await page.getByRole('button', { name: 'Open as card' }).click();
      await expect(reading(page)).toContainText('Lambret', { timeout: 20_000 });
      await page.screenshot({ path: 'test-results/cms-walk-5-open-as-card.png' });
      //   … and a law leaf opens as a reference entry in the same card.
      await box.fill('access-act');
      await expect(results.getByRole('button').filter({ hasText: 'access-act' }).first()).toBeVisible({ timeout: 20_000 });
      await results.getByRole('button').filter({ hasText: 'access-act' }).first().click();
      await expect(where).toContainText('access-act', { timeout: 20_000 });
      await page.getByRole('button', { name: 'Open as card' }).click();
      await expect(reading(page)).toContainText('Access Act', { timeout: 20_000 });
      await expect(reading(page)).toContainText(/Being a wizard is a trust, not a permission\./);
      await page.screenshot({ path: 'test-results/cms-walk-5-law.png' });
      await box.fill('');

      // 4 — a path: the tree opens there; nowhere says so.
      await runCommand(page, 'cms /trade/glass');
      // For Wren the one tree that holds /trade/glass readably is documents
      // (the pack's documents): the tree opens there, expanded.
      await expect(node(page, 'document', '/trade/glass')).toBeVisible({ timeout: 30_000 });
      await expect(node(page, 'document', '/trade/glass/forms')).toBeVisible({ timeout: 30_000 });
      // ⭐ The content read rule stands (owner, 2026-12-22): content does not
      // hold /trade/glass for Wren.
      await expect(node(page, 'content', '/trade/glass')).toHaveCount(0);
      await page.screenshot({ path: 'test-results/cms-walk-4-path.png' });
      await runCommand(page, 'cms /nowhere');
      await expect
        .poll(() => transcript(page), { timeout: 20_000 })
        .toContain('Nothing at /nowhere in content, source or documents.');

      // 7 — the reading card follows a link in place; Back returns.
      // ⚠ The panel's first read after a boot can overrun its 5 s and say so on
      // the page (filed); a reader opens it again, and so does this.
      await expect(async () => {
        await runCommand(page, 'wiki chattel');
        await expect(reading(page)).toContainText('Composed here by', { timeout: 15_000 });
      }).toPass({ timeout: 90_000 });
      await expect(reading(page)).toContainText('The capability of');
      // ⚠ Chattel's block names no `type.Grade` (the transcript's example):
      // its first value class, ChattelOwner, is the link clicked (drive record).
      const grade = reading(page).getByText('ChattelOwner', { exact: true }).first();
      await expect(grade).toBeVisible();
      // As a person does: the pointer arrives, then clicks (a click in the
      // same instant the pointer enters is lost — drive record).
      await grade.hover();
      await page.waitForTimeout(400);
      await grade.click();
      await expect(reading(page)).toContainText('Defined in mud/lib/chattel/ChattelRecord', { timeout: 20_000 });
      await expect(reading(page)).not.toContainText('The capability of');
      await expect(reading(page).getByTestId('card-back')).toBeVisible();
      await page.screenshot({ path: 'test-results/cms-walk-7-grade.png' });
      await reading(page).getByTestId('card-back').click();
      await expect(reading(page)).toContainText('The capability of', { timeout: 20_000 });

      // 8 — help opens the same card on the Container stub.
      await runCommand(page, 'help mixin.Container');
      await expect(reading(page)).toContainText('Nobody has written about Container yet.', { timeout: 20_000 });
      await expect(reading(page)).toContainText('Write it: wiki edit container');
      await expect(page.getByTestId('card-wiki')).toHaveCount(1);
      await page.screenshot({ path: 'test-results/cms-walk-8-stub.png' });

      // 10 — the inspection click: a solid stripe's About chip opens its page.
      // The hall's lockers: a container, the nearest thing to a chest here.
      await runCommand(page, 'north');
      await expect.poll(() => transcript(page), { timeout: 20_000 }).toMatch(/hall/i);
      await runCommand(page, 'look lockers');
      const stripes = page.locator('[data-card-key="look lockers"] [data-testid="segment-stripe"][data-stripe-kind="solid"]');
      await expect(stripes.first()).toBeVisible({ timeout: 30_000 });
      const sources = await stripes.evaluateAll((els) => els.map((e) => e.getAttribute('data-source') ?? ''));
      // ⭐ Whatever interface stripe a look line carries (orchestrator,
      // 2026-12-22): the first capability's.
      const pick = sources.findIndex((s) => !s.startsWith('look'));
      expect(pick, `a capability's line on the lockers (stripes: ${sources.join(', ')})`).toBeGreaterThanOrEqual(0);
      const name = sources[pick]!;
      console.log(`cms-walk: stripes ${sources.join(', ')} — clicking ${name}`);
      await stripes.nth(pick).scrollIntoViewIfNeeded();
      await stripes.nth(pick).hover();
      await page.waitForTimeout(400);
      await stripes.nth(pick).click();
      const about = page.getByTestId('source-about');
      await expect(about).toHaveText(`About ${name}`, { timeout: 20_000 });
      await about.hover();
      await page.waitForTimeout(400);
      await about.click();
      await expect(reading(page)).toContainText(name, { timeout: 20_000 });
      await expect(reading(page)).toContainText(/Composed here by|Nothing here composes|Nobody has written about/);
      await page.screenshot({ path: 'test-results/cms-walk-10-about.png' });
    } finally {
      await wren.close();
    }
  });
});
