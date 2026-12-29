import { test, expect } from '@playwright/test';
import type { Browser, Locator, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openWorldAs, runCommand, tipText } from './helpers';

/**
 * ⭐⭐ **The reading page, walked in a browser** (religion W4). Somebody who has
 * never seen the game goes from a shelf to a named chapter by clicks alone,
 * reads on, comes back by the contents, and then does the same with the copy on
 * their phone, where they can also search. The rules of a text are proved by
 * `packages/wire/tests/religion.dirty.wire.test.ts`; this proves a person can
 * find the buttons and that each does what it says.
 *
 * ⚠ **The light on the shelf is staged.** Print wants a bright light, and the
 * lounge is not lit to one (the religion plan's W9 note): a wizard holds the room
 * bright for the walk. A phone needs none.
 */
const BOOK = {
  place: '/world/lounge/idea/warren',
  shelf: 'a small bookshelf',
  copy: 'a copy of the Book of Jeruel',
  title: 'The Book of Jeruel',
  /** The word `books keep` and `read` know it by. */
  word: 'jeruel',
  /** A book of books lists its chapters by number, each called in full. */
  chapter: { row: /^The Kings, chapter 14, page/, heading: 'The Kings · chapter 14' },
  after: 'The Kings · chapter 15',
  search: 'coat',
};

const OUT = process.env.RELIGION_WALK_OUT ?? 'test-results/religion-walk';

let shot = 0;
const snap = (page: Page, name: string): Promise<Buffer> =>
  page.screenshot({ path: `${OUT}/${String(++shot).padStart(2, '0')}-${name}.png` });

/** The page that is open: on a phone, the one on the sheet. */
const book = (page: Page): Locator => page.getByTestId('reading-page').last();
const part = (page: Page, id: string): Locator => book(page).getByTestId(`book-${id}`);

/** Which page it says it is. */
async function pageNow(page: Page): Promise<number> {
  const said = /page ([\d,]+) of/.exec(await part(page, 'folio').innerText());
  return Number(said![1]!.replace(/,/g, ''));
}

/** Click it — on a phone, tap it and then Send, since a tap names its command first. */
async function press(page: Page, what: Locator): Promise<void> {
  await what.click();
  if ((page.viewportSize()?.width ?? 0) < 760) await page.getByTestId('command-sheet-send').click();
}

/** Click, and the page that comes of it has `heading`. */
async function open(page: Page, what: Locator, heading: string): Promise<void> {
  await press(page, what);
  await expect(part(page, 'heading')).toHaveText(heading, { timeout: 30_000 });
}

/** What the page is headed, its spaces plain ones. */
const headed = async (page: Page): Promise<string> => (await part(page, 'heading').innerText()).replace(/\u00a0/g, ' ');

/** Turn on until the page is headed `heading`; the page number goes up by one each time. */
async function readOnTo(page: Page, heading: string): Promise<void> {
  for (let turned = 0; turned < 12; turned++) {
    if ((await headed(page)) === heading) return;
    const from = await pageNow(page);
    await press(page, part(page, 'next'));
    await expect.poll(() => pageNow(page), { timeout: 30_000 }).toBe(from + 1);
  }
  expect(await headed(page)).toBe(heading);
}

/** From wherever the book is open to the chapter named, by its contents. */
async function toChapter(page: Page): Promise<void> {
  await open(page, part(page, 'contents'), 'Contents');
  await open(page, part(page, 'words').getByRole('button', { name: BOOK.chapter.row }), BOOK.chapter.heading);
}

/**
 * Wait until it has stopped moving: a room's card is laid out again in its first
 * seconds, as its picture comes. ⚠ A dev client also draws the whole page again
 * in another font the first time it opens a tooltip, which leaves that one lying
 * over the name it is for, so the first is opened on something nobody clicks.
 */
async function settled(what: Locator): Promise<void> {
  let was = '';
  await expect.poll(async () => {
    const now = JSON.stringify(await what.boundingBox());
    const still = now === was;
    was = now;
    return still;
  }, { timeout: 30_000, intervals: [2_500] }).toBe(true);
}

/** Hold the room with the shelf in it bright. Answers how to stop. */
async function lightTheShelf(browser: Browser): Promise<() => Promise<void>> {
  const { page, close } = await openWorldAs(browser, 'lamp', { startLocation: BOOK.place, wizard: true });
  await expect(page.getByTestId('terminal').first()).toContainText(BOOK.shelf, { timeout: 60_000 });
  await runCommand(page, 'testharness light bright');
  return async () => {
    await runCommand(page, 'testharness light clear');
    await close();
  };
}

test.describe('the reading page, in a browser', () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
  });

  test('⭐⭐ from the shelf to a chapter by clicks alone, and on', async ({ browser }) => {
    test.setTimeout(300_000);
    const dark = await lightTheShelf(browser);
    const { page, close } = await openWorldAs(browser, 'book-walk', {
      startLocation: BOOK.place,
      contextOptions: { viewport: { width: 1920, height: 1080 } },
    });
    try {
      // The room's card names the shelf; the shelf's names the book; the book says it can be read.
      const card = (title: string): Locator => page.locator('article[data-card-kind="subject"]').filter({ has: page.getByRole('heading', { name: title }) }).last();
      const room = page.locator('article[data-card-kind="subject"]').last();
      await expect(room).toBeVisible({ timeout: 60_000 });
      await room.getByRole('button', { name: 'look weapons-check' }).hover();
      await expect(page.getByTestId('tooltip')).toBeVisible();
      await page.mouse.move(0, 0);
      await settled(room.getByText(BOOK.shelf, { exact: true }).first());
      await snap(page, 'the-room');
      await room.getByText(BOOK.shelf, { exact: true }).first().click();
      await expect(card(BOOK.shelf)).toBeVisible({ timeout: 30_000 });
      await card(BOOK.shelf).getByText(BOOK.copy, { exact: true }).first().click();
      await expect(card(BOOK.copy)).toBeVisible({ timeout: 30_000 });
      await snap(page, 'the-book-on-the-shelf');
      await card(BOOK.copy).getByText('read', { exact: true }).first().click();
      // *Read what?* — the answer is any of its names on the screen; here, the first of the choices under the terminal.
      await expect(page.getByText('Read what?').first()).toBeVisible({ timeout: 30_000 });
      await page.getByRole('button', { name: BOOK.copy, exact: true }).last().click();

      // The shelf's copy lies open where its last reader left it.
      await expect(book(page)).toBeVisible({ timeout: 30_000 });
      await expect(part(page, 'age')).toHaveText(/^printed \d+ [A-Z][a-z]+$/);
      // Paper is not searched.
      await expect(part(page, 'search')).toHaveCount(0);
      // ⭐ The whole page, its age under the buttons, with the shelf's card and the book's own above it.
      await expect(part(page, 'age')).toBeInViewport({ ratio: 1, timeout: 10_000 });
      await snap(page, 'opened');

      await toChapter(page);
      await snap(page, 'the-chapter');
      expect(await tipText(page, part(page, 'next'))).toContain('--next');
      await readOnTo(page, BOOK.after);

      // …and back, with the keyboard alone.
      const at = await pageNow(page);
      await part(page, 'words').focus();
      await page.keyboard.press('ArrowLeft');
      await expect(part(page, 'heading')).toHaveText(BOOK.chapter.heading, { timeout: 30_000 });
      await expect.poll(() => pageNow(page)).toBe(at - 1);
      expect(await page.locator('[title]').filter({ has: page.getByTestId('reading-page') }).count(), 'no native tooltips').toBe(0);
    } finally {
      await close();
      await dark();
    }
  });

  test('⭐ in a window with no room for cards, the page opens over the terminal, its buttons in view', async ({ browser }) => {
    test.setTimeout(180_000);
    const { page, close } = await openWorldAs(browser, 'laptop-walk', {
      startLocation: BOOK.place,
      contextOptions: { viewport: { width: 1366, height: 768 } },
    });
    try {
      await expect(page.getByTestId('terminal').first()).toContainText(BOOK.shelf, { timeout: 60_000 });
      await runCommand(page, `books keep ${BOOK.word}`);
      await runCommand(page, `read ${BOOK.word} --phone`);
      await expect(page.getByTestId('medium-slot').getByTestId('reading-page')).toBeVisible({ timeout: 30_000 });
      await toChapter(page);
      await expect(part(page, 'next')).toBeInViewport({ ratio: 1 });
      await expect(page.getByPlaceholder('Enter command...')).toBeInViewport({ ratio: 1 });
      await snap(page, 'laptop-the-chapter');
    } finally {
      await close();
    }
  });

  test('⭐⭐ the same on a phone, where it can be searched', async ({ browser }) => {
    test.setTimeout(300_000);
    const { page, close } = await openWorldAs(browser, 'phone-walk', {
      startLocation: BOOK.place,
      contextOptions: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    });
    try {
      await expect(page.getByTestId('terminal').first()).toBeVisible({ timeout: 60_000 });
      await runCommand(page, `books keep ${BOOK.word}`);
      await expect(page.getByText(`${BOOK.title} is on your phone.`).last()).toBeVisible({ timeout: 30_000 });
      await runCommand(page, `read ${BOOK.word} --phone`);
      // It opens to be read, without another tap.
      await expect(page.getByTestId('card-sheet')).toBeVisible({ timeout: 30_000 });
      await expect(part(page, 'age')).toHaveText('always current');
      await toChapter(page);
      await snap(page, 'phone-the-chapter');
      await readOnTo(page, BOOK.after);

      const left = await pageNow(page);
      await part(page, 'search').click();
      await part(page, 'search-words').fill(BOOK.search);
      await page.keyboard.press('Enter');
      await page.getByTestId('command-sheet-send').click();
      const found = part(page, 'words').getByRole('button');
      await expect(part(page, 'words')).toContainText(`"${BOOK.search}" is in`, { timeout: 30_000 });
      await snap(page, 'phone-found');
      const cite = /[Pp]age ([\d,]+)/.exec(await found.first().innerText())?.[1];
      await press(page, found.first());
      await expect(part(page, 'words')).toContainText(new RegExp(BOOK.search, 'i'), { timeout: 30_000 });
      await expect(part(page, 'folio')).toBeVisible();
      if (cite !== undefined) expect(await pageNow(page)).toBe(Number(cite));

      // The phone keeps the place; typing works with the page put away.
      await page.getByText('done', { exact: true }).click();
      await expect(page.getByTestId('card-sheet')).toHaveCount(0);
      await runCommand(page, `read ${BOOK.word} page ${left} --phone`);
      await expect(part(page, 'heading')).toHaveText(BOOK.after, { timeout: 30_000 });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(wide, 'nothing is wider than the phone').toBeLessThanOrEqual(0);
    } finally {
      await close();
    }
  });

  test('⭐⭐ a story in the wiki: folded, one fold opened alone, and from it to the chapter that tells it', async ({ browser }) => {
    test.setTimeout(180_000);
    const { page, close } = await openWorldAs(browser, 'wiki-walk', {
      startLocation: BOOK.place,
      contextOptions: { viewport: { width: 1920, height: 1080 } },
    });
    try {
      await expect(page.getByTestId('terminal').first()).toContainText(BOOK.shelf, { timeout: 60_000 });
      await runCommand(page, `books keep ${BOOK.word}`);
      await runCommand(page, 'wiki the promise');
      const article = page.locator('article[data-card-kind]').filter({ has: page.getByRole('heading', { name: 'The Promise' }) }).last();
      await expect(article).toContainText('Somebody gives their word', { timeout: 30_000 });
      await expect(article).not.toContainText('own up');
      await expect(article).not.toContainText(BOOK.title);
      await settled(article);
      await snap(page, 'wiki-folded');
      await article.getByRole('button', { name: 'Spoiler: where it is told' }).click();
      await expect(article).toContainText('Judges 7, in the Book of Jeruel');
      await expect(article).not.toContainText('own up');
      await snap(page, 'wiki-one-open');
      await article.getByText('Judges 7', { exact: true }).click();
      await expect(part(page, 'heading')).toHaveText('The Judges · chapter 7', { timeout: 30_000 });
      // …and a page about a book of it covers its links with the rest.
      await runCommand(page, 'wiki the judges');
      const cover = page.locator('article[data-card-kind] [data-spoiler-level][data-open="false"]').last();
      await expect(cover).toBeVisible({ timeout: 30_000 });
      await expect(cover.getByText('Typhoid Mary')).toHaveCSS('pointer-events', 'none');
      await snap(page, 'wiki-covered');
    } finally {
      await close();
    }
  });
});
