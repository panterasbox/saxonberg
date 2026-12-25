import { test, expect as baseExpect } from '@playwright/test';
import type { Browser, Locator, Page } from '@playwright/test';
import { mintSession, enterWorld, reenterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The forums walk — Chat (Discord) and Post (Reddit), what a person SEES
 * of what the wire drive (`packages/wire/tests/forums.wire.test.ts`) proves:
 * a real Chromium on the real client. The requirements' blocking drive
 * (the forums requirements' § The drive, retired at the sweep — read it with
 * `git show e8969598d3:docs/requirements/forums-requirements.md`; what ships is
 * docs/subsystems/forums.md) names these screen halves:
 *
 *   1  Post mode from the rail; Bo's empty Home; every commons board under
 *      /forum — Bo opens /forum/general, which has no posts (drive 3)
 *   2  Create post: the document editor — title, a flair, a heading and a law
 *      link in the body, the preview, Post; the Reddit row with its flair
 *      (drives 6, 21)
 *   3  Ava opens her thread (the read mark), goes back to the board
 *   4  Bo follows the board (the header's Follow), finds it on Home, opens
 *      the thread, replies with quote, reacts on the post (drives 7, 18)
 *   5  Ava's row shows "● n new"; opening the thread clears it (drive 19)
 *   6  Chat mode: Bo speaks plainly (an introduction); Ava sends a line naming
 *      @Bo from the inline composer — Bo sees the toast and the channel's
 *      mention badge, and `inbox` lists it (drives 10, 20)
 *   7  Ava edits and deletes her own line from the hover menu — *(edited)*,
 *      then *retracted by its author* (drive 17)
 *   8  Ava (the holder) pins a line — the pin mark and the pins strip
 *   9  Cy, an account under an hour old, sends a link: refused, the line kept
 *      in the composer with "Your line is kept in the composer." (drive 14)
 *  10  a `[[Votes Act]]` reference in a chat line: clicking it opens the
 *      law's board in Post mode, never a command the writer chose (drive 8)
 *  11  Govern: a bill whose provision carries `[[law:votes-act]]` and `@Bo`
 *      renders the law link and the mention on its page (drive 24)
 *
 * W11 (the screen pass) adds: the dock under the page (1), Browse and its
 * search (1), Follow from Browse putting a board on the list (4), the
 * tooltip on an unlabeled control (▲) and the person tooltip on a byline (4).
 *
 * Run: a test-world server and vite pointed at it (as the floor walk).
 *
 *   PORT=2112 CLIENT_URL=http://localhost:<vite> AUTH_MODE=test SAXONBERG_TEST_WORLD=1 \
 *     FOUNDER_GOOGLE_EMAIL=founder@e2e.local pnpm --filter @saxonberg/server dev
 *   VITE_SERVER_URL=http://localhost:2112 VITE_WS_URL=ws://localhost:2112 pnpm -C packages/client exec vite --port <vite>
 *   E2E_SERVER_URL=http://localhost:2112 E2E_CLIENT_URL=http://localhost:<vite> \
 *     pnpm --filter @saxonberg/e2e exec playwright test forums-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const expect = baseExpect.configure({ timeout: 30_000 });
const PLAZA = '/world/testbed/place/plaza';
const tag = Date.now().toString(36);
const BOARD = `walk${tag}`;
const PATH = `/forum/${BOARD}`;
const DESKTOP = { viewport: { width: 1440, height: 900 } };
/** Old enough that the automod's first-hour window lets them post links. */
const DAY_S = 86_400;

interface Who {
  page: Page;
  handle: string;
  close: () => Promise<void>;
}

async function enterAs(browser: Browser, prefix: string, accountAgeS?: number): Promise<Who> {
  const handle = uniqueHandle(prefix);
  const { state } = await mintSession({
    handle,
    withCharacter: true,
    startLocation: PLAZA,
    ...(accountAgeS !== undefined ? { accountAgeS } : {}),
  });
  const { context, page } = await enterWorld(browser, state, DESKTOP);
  return { page, handle, close: () => context.close() };
}

async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

async function waitFor(page: Page, re: RegExp, timeout = 60_000): Promise<RegExpExecArray> {
  await expect.poll(() => transcript(page), { timeout }).toMatch(re);
  return re.exec(await transcript(page))!;
}

/** Type into a TipTap surface inside `scope` (the composer or the document editor). */
async function typeInto(page: Page, scope: Locator, text: string): Promise<void> {
  const box = scope.locator('.ProseMirror').first();
  await box.click();
  await page.keyboard.type(text);
}

/** The mode rail's word for `mode` — a real `cockpit mode <m>`. */
async function toMode(page: Page, mode: 'chat' | 'post' | 'govern'): Promise<void> {
  await page.getByTestId(`rail-mode-${mode}`).click();
}

/** Read and write a document the way its author does: the CMS, with the page's own session. */
async function editDraft(page: Page, path: string, edit: (data: Record<string, unknown>) => void): Promise<void> {
  const api = page.context().request;
  const read = await api.get(`${SERVER_URL}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`);
  expect(read.ok(), await read.text()).toBe(true);
  const body = (await read.json()) as { content?: string; body?: string };
  const data = JSON.parse(body.content ?? body.body ?? '{}') as Record<string, unknown>;
  edit(data);
  const { token } = (await (await api.get(`${SERVER_URL}/api/cms/csrf`)).json()) as { token: string };
  // A write names the version it read (paths.dirty's `write`).
  const { version } = (await (
    await api.get(`${SERVER_URL}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`)
  ).json()) as { version?: string };
  const res = await api.post(`${SERVER_URL}/api/cms/write`, {
    headers: { 'X-CMS-CSRF': token },
    data: { backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new' },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test.describe('forums — Chat and Post', () => {
  test.setTimeout(900_000);
  // An action that cannot happen fails at its line, not at the test's timeout.
  test.use({ actionTimeout: 30_000 });

  test('Post mode, the editor, quote and react, follow and Home, unread; Chat: a mention, edit, delete, pin, a kept refusal, a law link; Govern’s bill line', async ({
    browser,
  }) => {
    const ava = await enterAs(browser, 'fw-ava', DAY_S);
    const bo = await enterAs(browser, 'fw-bo', DAY_S);
    const title = `Sundays ${tag}?`;
    try {
      // Staged by the verbs (their own wire steps prove them): the board and a flair.
      await runCommand(ava.page, `subject make ${PATH}`);
      await waitFor(ava.page, new RegExp(`You start ${PATH}\\.`));
      await runCommand(ava.page, `forum flairs ${BOARD} add proposal`);
      await waitFor(ava.page, /You add the flair "proposal"/);

      // ── 1 · Post mode; the lists show only what you follow, Browse finds the rest (W11) ──
      for (const who of [ava, bo]) {
        await toMode(who.page, 'post');
        await expect(who.page.getByTestId('post-stage')).toBeVisible();
        // ⭐ The page takes the window; the terminal is a slim dock under it.
        await expect(who.page.getByTestId('terminal-column')).toHaveAttribute('data-dock', 'true');
      }
      // Bo follows nothing yet: Home says so (owner, after the walk).
      // The subjects list arrives first (~20 s on a loaded box): Home says nothing until it has.
      await expect(bo.page.getByTestId('feed-empty')).toHaveText('You follow no boards yet.', { timeout: 90_000 });
      // ⭐ Browse lists every board you may read, by group, with a search box (W11).
      for (const who of [ava, bo]) {
        await who.page.getByTestId('board-list').locator('[data-place="browse"]').click();
        await expect(who.page.getByTestId('browse').locator(`[data-browse="${PATH}"]`)).toBeVisible();
      }
      await bo.page.getByTestId('browse-search').fill('general');
      await expect(bo.page.getByTestId('browse').locator('[data-browse]')).toHaveCount(1);
      await bo.page.getByTestId('browse').locator('[data-browse="/forum/general"]').getByRole('button', { name: 'general' }).click();
      await expect(bo.page.getByTestId('post-page')).toHaveAttribute('data-place', '/forum/general');
      await expect(bo.page.getByTestId('feed-empty')).toContainText('No posts yet.');
      await expect(bo.page.getByTestId('follow-board')).toHaveText('Follow');
      await ava.page.getByTestId('browse').locator(`[data-browse="${PATH}"]`).getByRole('button', { name: BOARD }).click();
      await expect(ava.page.getByTestId('feed-empty')).toContainText('No posts yet.');

      // ── 2 · Create post: title, flair, a heading and a law link; the preview; Post ──
      await ava.page.getByTestId('create-post').click();
      const editor = ava.page.getByRole('dialog');
      await editor.locator('input').first().fill(title);
      await editor.locator('select').first().selectOption('proposal');
      await typeInto(ava.page, editor, '## Weekly sittings');
      await ava.page.keyboard.press('Enter');
      await ava.page.keyboard.type('Under [[Votes Act]] ');
      // (no Escape here: in the full editor, Escape with no list open goes Back)
      await editor.getByRole('button', { name: 'preview', exact: true }).click();
      const preview = editor.locator('[aria-live="polite"]');
      await expect(preview).toContainText('Weekly sittings');
      await expect(preview.locator('[data-ref-kind="law"]')).toContainText('Votes Act');
      await editor.getByRole('button', { name: 'Post', exact: true }).click();
      await expect(editor).toHaveCount(0);
      const row = ava.page.getByTestId('post-feed').locator('[data-thread]').filter({ hasText: title });
      await expect(row).toBeVisible();
      await expect(row).toContainText('proposal');
      await expect(row).toContainText(/0 comments/);

      // ── 3 · Ava opens her thread (the read mark), then goes back ──
      await row.getByRole('button', { name: title }).click();
      const avaThread = ava.page.getByTestId('post-thread');
      await expect(avaThread).toContainText('Weekly sittings');
      await expect(avaThread.locator('[data-ref-kind="law"]')).toBeVisible();
      await ava.page.getByTestId('thread-board').click();
      await expect(row).toBeVisible();

      // ── 4 · Bo: Follow from Browse puts the board on his list; Home; the thread; reply with quote; react ──
      await bo.page.getByTestId('board-list').locator('[data-place="browse"]').click();
      const browseRow = bo.page.getByTestId('browse').locator(`[data-browse="${PATH}"]`);
      await expect(browseRow.getByTestId('browse-follow')).toHaveText('Follow');
      await browseRow.getByTestId('browse-follow').click();
      await expect(browseRow.getByTestId('browse-follow')).toHaveAttribute('data-followed', 'true');
      await expect(bo.page.getByTestId('board-list').locator(`[data-board="${PATH}"]`)).toBeVisible();
      await bo.page.getByTestId('board-list').locator('[data-place="home"]').click();
      const boRow = bo.page.getByTestId('post-feed').locator('[data-thread]').filter({ hasText: title });
      await expect(boRow).toBeVisible();
      await boRow.getByRole('button', { name: title }).click();
      const thread = bo.page.getByTestId('post-thread');
      // ⭐ W11: an unlabeled control says what it does — ▲ is "Upvote" and its command.
      await thread.locator('[data-vote="up"]').first().hover();
      const tip = bo.page.locator('[data-tip-panel]');
      await expect(tip).toContainText('Upvote');
      await expect(tip).toContainText('forum vote');
      await bo.page.mouse.move(0, 0);
      await expect(tip).toHaveCount(0, { timeout: 5_000 });
      // ⭐ W11: a name says who it is — Ava's byline, a stranger to Bo.
      await thread.locator('[data-person]').first().hover();
      await expect(tip).toContainText(/A stranger|Introduced|In your contacts as/);
      await bo.page.mouse.move(0, 0);
      await expect(tip).toHaveCount(0, { timeout: 5_000 });
      await thread.locator('[data-control="quote"]').first().click();
      const quoting = thread.locator('[data-entry]').first();
      await typeInto(bo.page, quoting, `Yes — agreed fw${tag}`);
      await quoting.getByRole('button', { name: 'Post', exact: true }).last().click();
      const reply = thread.locator('[data-entry]').filter({ hasText: `agreed fw${tag}` }).last();
      await expect(reply).toBeVisible();
      await expect(reply.locator('blockquote')).toContainText('Weekly sittings');
      await thread.locator('[data-control="react"]').first().click();
      await bo.page.getByTestId('emote-picker').locator('[data-emote="smile"]').click();
      // The picker opens at the post page's lower edge: scroll it in and let it
      // settle first — a click during the scroll lands on the panel.
      const sendReact = bo.page.getByTestId('emote-picker').getByRole('button', { name: /send/ });
      await sendReact.scrollIntoViewIfNeeded();
      // Point at it the way a person does: its tooltip opens first (and the
      // picker settles under it), then the click.
      await sendReact.hover();
      await expect(bo.page.locator('[data-tip-panel]')).toBeVisible();
      await sendReact.click();
      await expect(thread.locator('[data-chip]').first()).toContainText('1');

      // ── 5 · Ava's row: new since she read; opening the thread clears it ──
      await expect(row.getByTestId('new-count')).toContainText('1 new');
      await row.getByRole('button', { name: title }).click();
      await expect(avaThread.locator('[data-entry]').filter({ hasText: `agreed fw${tag}` }).last()).toBeVisible();
      await ava.page.getByTestId('thread-board').click();
      await expect(row.getByTestId('new-count')).toHaveCount(0);

      // ── 6 · Chat: a mention from the inline composer; Bo's toast, badge and inbox ──
      await runCommand(bo.page, `chat join ${BOARD}`);
      await runCommand(ava.page, `chat join ${BOARD}`);
      // A plain line introduces Bo to the channel's readers — Ava may name him after it.
      await runCommand(bo.page, `chat ${BOARD} hello from bo fw${tag}`);
      for (const who of [ava, bo]) await toMode(who.page, 'chat');
      await expect(bo.page.getByTestId('chat-pick')).toBeVisible();
      // ⚠ The subjects list can take ~20 s on a loaded box (measured at load 19, W12b).
      await ava.page.getByTestId('channel-list').locator(`[data-place="${PATH}"]`).click({ timeout: 90_000 });
      const avaChat = ava.page.getByTestId('chat-page');
      await expect(avaChat).toHaveAttribute('data-place', PATH);
      await expect(avaChat.getByTestId('chat-line').filter({ hasText: `hello from bo fw${tag}` })).toBeVisible();
      await typeInto(ava.page, avaChat, `agreed @${bo.handle} `);
      await ava.page.keyboard.press('Escape'); // close the `@` list
      await ava.page.keyboard.type(`weekly fw1${tag}`);
      await ava.page.keyboard.press('Enter');
      const mine = avaChat.getByTestId('chat-line').filter({ hasText: `fw1${tag}` });
      await expect(mine).toHaveAttribute('data-own', 'true');
      await expect(mine.locator('[data-mention]')).toBeVisible();
      await expect(bo.page.getByTestId('toast')).toContainText(`mentioned you in`);
      await expect(
        bo.page.getByTestId('channel-list').locator(`[data-place="${PATH}"]`).getByTestId('mention-badge'),
      ).toHaveText('@1');
      // A command typed answers in the dock whatever its view (Chat mode's is Chat).
      await runCommand(bo.page, 'inbox');
      await waitFor(bo.page, new RegExp(`1 ● .* mentioned you in #?${BOARD}`, 'i'));

      // ── 7 · edit and delete her own line from the hover menu ──
      // Five controls on her own line: the rarer ones sit behind ⋯ (W12b).
      await mine.hover();
      await mine.locator('[data-control="more"]').click();
      await mine.locator('[data-control="Edit"]').click();
      const editing = mine.locator('.ProseMirror');
      await editing.click();
      await ava.page.keyboard.press('ControlOrMeta+a');
      await ava.page.keyboard.type(`agreed, edited fw1${tag}`);
      await ava.page.keyboard.press('Enter');
      await expect(mine).toContainText('(edited)');
      await expect(bo.page.getByText(`agreed, edited fw1${tag}`).first()).toBeVisible();
      await mine.hover();
      await mine.locator('[data-control="more"]').click();
      await mine.locator('[data-control="Delete"]').click();
      await expect(avaChat.getByTestId('chat-line').filter({ hasText: 'retracted by its author' })).toBeVisible();

      // ── 8 · the holder pins a line ──
      await typeInto(ava.page, avaChat, `we sit weekly fw2${tag}`);
      await ava.page.keyboard.press('Enter');
      const pinnable = avaChat.getByTestId('chat-line').filter({ hasText: `fw2${tag}` });
      await pinnable.hover();
      await pinnable.locator('[data-control="more"]').click();
      await pinnable.locator('[data-control="Pin"]').click();
      await expect(pinnable).toContainText('📌');
      await expect(avaChat.getByTestId('pins-strip')).toBeVisible();

      // ── 8b · a reload is not an empty room: the channel opens on its recent lines (W12b) ──
      await ava.page.reload();
      await reenterWorld(ava.page);
      await toMode(ava.page, 'chat');
      await ava.page.getByTestId('channel-list').locator(`[data-place="${PATH}"]`).click({ timeout: 90_000 });
      await expect(avaChat.getByTestId('chat-line').filter({ hasText: `hello from bo fw${tag}` })).toBeVisible();
      const fromHistory = avaChat.getByTestId('chat-line').filter({ hasText: `fw2${tag}` });
      await expect(fromHistory).toBeVisible();
      // ⭐ A history line is hers by identity and keeps every control (W12c): Edit and
      // Delete ride this screen's number for the line's act, not only Reply.
      await expect(fromHistory).toHaveAttribute('data-own', 'true');
      await fromHistory.hover();
      await expect(fromHistory.locator('[data-control="React"]')).toBeVisible();
      await fromHistory.locator('[data-control="more"]').click();
      await expect(fromHistory.locator('[data-control="Edit"]')).toBeVisible();
      await expect(fromHistory.locator('[data-control="Unpin"]')).toBeVisible();
      await ava.page.keyboard.press('Escape');
      // …and the dock under it leaves that channel's lines out — the stream shows them.
      await expect(ava.page.getByTestId('terminal-column').getByText(`hello from bo fw${tag}`)).toHaveCount(0);

      // ── 9 · a first-hour account's link: refused, kept in the composer ──
      const cy = await enterAs(browser, 'fw-cy');
      try {
        await runCommand(cy.page, `chat join ${BOARD}`);
        await toMode(cy.page, 'chat');
        await cy.page.getByTestId('channel-list').locator(`[data-place="${PATH}"]`).click({ timeout: 90_000 });
        const cyChat = cy.page.getByTestId('chat-page');
        await typeInto(cy.page, cyChat, `source https://example.com fw3${tag}`);
        await cy.page.keyboard.press('Enter');
        await expect(cyChat.getByRole('alert')).toContainText('Your line is kept in the composer.');
        await expect(cyChat.locator('.ProseMirror')).toContainText(`fw3${tag}`);
        await expect(avaChat.getByTestId('chat-line').filter({ hasText: `fw3${tag}` })).toHaveCount(0);
      } finally {
        await cy.close();
      }

      // ── 10 · a law link opens the law's board, never a command the writer chose ──
      await typeInto(ava.page, avaChat, 'see [[Votes Act]] ');
      await ava.page.keyboard.press('Escape');
      await ava.page.keyboard.type(`fw4${tag}`);
      await ava.page.keyboard.press('Enter');
      const cited = avaChat.getByTestId('chat-line').filter({ hasText: `fw4${tag}` });
      const law = cited.locator('[data-ref-kind="law"]');
      await expect(law).toContainText('Votes Act');
      // ⭐ In Chat mode it opens in Post mode, on the law's board (owner, after the walk).
      await law.click();
      await expect(ava.page.getByTestId('post-stage')).toBeVisible();
      await expect(ava.page.getByTestId('post-page')).toHaveAttribute('data-place', '/compact/legislature/floor/votes-act');

      // ── 11 · Govern: a bill line carrying a law link and a mention ──
      await runCommand(ava.page, `bill draft "Walk ${tag}" --amends votes-act`);
      const drafted = await waitFor(ava.page, /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./);
      await editDraft(ava.page, drafted[1]!, (data) => {
        const articles = data.articles as Array<{ provisions?: Array<{ id: string; text?: string }> }>;
        const provision = articles.flatMap((a) => a.provisions ?? []).find((p) => p.id === '4.2')!;
        provision.text = `Under [[law:votes-act]], @${bo.handle} chairs. fw5${tag}`;
      });
      await runCommand(ava.page, `bill file ${drafted[2]}`);
      await waitFor(ava.page, /Filed bill (\d+)/);
      await toMode(ava.page, 'govern');
      const seeking = ava.page.getByTestId('docket-seeking').locator('[data-bill]').filter({ hasText: `Walk ${tag}` });
      await expect(seeking).toBeVisible({ timeout: 90_000 });
      await seeking.getByText(`Walk ${tag}`).click();
      const text = ava.page.getByTestId('bill-panel').getByTestId('bill-text');
      const line = text.locator(':scope *').filter({ hasText: `fw5${tag}` }).last();
      await expect(line.locator('[data-ref-kind="law"]')).toBeVisible({ timeout: 90_000 });
      await expect(line.locator('[data-mention]')).toContainText(`@${bo.handle}`);
    } finally {
      await ava.close();
      await bo.close();
    }
  });
});
