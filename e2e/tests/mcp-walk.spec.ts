import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { enterWorld, recordMintedHandle, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐ The MCP walk — what the client shows of the MCP build (W1's versions,
 * W2's `token` verb), on a real Chromium against a real client. The wire
 * drive (`packages/wire/tests/mcp.dirty.wire.test.ts`) proves the flows;
 * this proves the screen:
 *
 *   1  the `cms` card opens in build mode; a file opens in the editor and
 *      saves (the version the read gave goes with the save)
 *   2  the file changes behind the tab's back — an agent's write, through
 *      the CMS's REST door on an access token; the tab saves again and the
 *      stale refusal is shown INLINE — *Not saved: changed since you read
 *      it …*
 *   3  `token issue walk` shows the secret; `token list` shows the token
 *      and never the secret
 *
 * The file is a script in the character's own home
 * (`/home/<playerId>/scripts/walk`, the document tree), made through the
 * REST door first. Not a content row: the explorer prunes the content tree
 * to what the character may read, a title over a nested parcel (the
 * scaffold's annex) does not show the folders above it, and a row cannot be
 * made in a home — so no content row a test character may write can be
 * reached by browsing (the W6 drive record). Versions are one rule for
 * every tree. The token is revoked; the script stays (no delete door).
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :2012
 *   VITE_SERVER_URL=http://localhost:2012 VITE_WS_URL=ws://localhost:2012 vite --port 5173
 *   E2E_SERVER_URL=http://localhost:2012 E2E_CLIENT_URL=http://localhost:5173 \
 *     pnpm --filter @saxonberg/e2e exec playwright test mcp-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const LOT = '/world/testbed/annex/place/lot';
const SCRIPT = 'look\n';

/** Everything the page's transcript says, on one line per frame. */
async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

/** Click a row of the CMS explorer by its exact name. */
async function openRow(page: Page, name: string): Promise<void> {
  const row = page.getByText(name, { exact: true }).last();
  await expect(row).toBeVisible({ timeout: 20_000 });
  await row.click();
}

/** Make the open editor dirty: one trailing space at the end of the file. */
async function touchEditor(page: Page): Promise<void> {
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30_000 });
  // Focus Monaco's input directly: a click can land on a tooltip left over the card.
  await page.locator('.monaco-editor textarea').first().focus();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ');
}

test.describe('the MCP — the walk', () => {
  test.setTimeout(300_000);

  test('the editor saves, refuses a stale save inline; `token issue` shows the secret once, `token list` never', async ({
    browser,
  }) => {
    // The test-auth seam answers the player id, which names the character's home.
    const handle = uniqueHandle('mcp');
    const login = await request.newContext({ baseURL: SERVER_URL });
    const res = await login.post('/auth/test-login', { data: { handle, withCharacter: true, startLocation: LOT } });
    expect(res.ok(), await res.text()).toBe(true);
    const { playerId } = (await res.json()) as { playerId: string };
    const state = await login.storageState();
    await login.dispose();
    recordMintedHandle(handle);
    const doc = `/home/${playerId}/scripts/walk`;

    const { context, page } = await enterWorld(browser, state, {});
    const api = context.request;
    const csrf = async (): Promise<string> =>
      ((await (await api.get(`${SERVER_URL}/api/cms/csrf`)).json()) as { token: string }).token;
    // ⚠ The tab keeps its own CSRF token and a second fetch rotates it, so
    // the page's cookie writes once — before the tab ever saves — and the
    // write behind its back comes through an access token, as an agent's.
    let bearer = '';
    const auth = (): Record<string, string> => (bearer ? { authorization: `Bearer ${bearer}` } : {});
    const readDoc = async (): Promise<{ body: string; version: string }> =>
      (await (
        await api.get(`${SERVER_URL}/api/cms/read?backend=document&path=${encodeURIComponent(doc)}`, {
          headers: auth(),
        })
      ).json()) as { body: string; version: string };
    const writeDoc = async (body: string, version: string): Promise<number> =>
      (
        await api.post(`${SERVER_URL}/api/cms/write`, {
          headers: bearer ? auth() : { 'X-CMS-CSRF': await csrf() },
          data: { backend: 'document', path: doc, body, version, kind: 'msh' },
        })
      ).status();

    try {
      // The character's own script, made through the REST door.
      expect(await writeDoc(SCRIPT, 'new')).toBe(200);

      // 1 — the card (build mode's feed), the file, a save.
      await page.getByRole('button', { name: 'cockpit mode build' }).click();
      await runCommand(page, 'cms');
      // The card opens as a chip in the feed; the chip brings it up.
      const chip = page.getByRole('button', { name: 'the content editor' });
      await expect(chip).toBeVisible({ timeout: 20_000 });
      if (!(await page.getByText('documents', { exact: true }).isVisible())) await chip.click();
      for (const name of ['documents', 'home', playerId, 'scripts']) await openRow(page, name);
      await openRow(page, 'walk');
      await expect(page.getByText(`document:${doc}`)).toBeVisible({ timeout: 20_000 });
      await touchEditor(page);
      const save = page.getByRole('button', { name: 'Save', exact: true });
      await expect(save).toBeEnabled();
      await save.click();
      await expect(save).toBeDisabled({ timeout: 20_000 });
      await expect(page.getByText('saved · re-resolves on next invocation')).toBeVisible();
      await expect(page.getByRole('alert').filter({ hasText: 'Not saved' })).toHaveCount(0);
      await page.screenshot({ path: 'test-results/mcp-walk-1-saved.png' });

      // 2 — an agent writes behind the tab's back; the tab saves again: refused inline.
      await runCommand(page, 'token issue walk-agent --scope read,write:document');
      await expect.poll(() => transcript(page), { timeout: 20_000 }).toMatch(/Token "walk-agent" issued/);
      bearer = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await transcript(page))?.[1] ?? '';
      expect(bearer).not.toBe('');
      const now = await readDoc();
      expect(await writeDoc('look\nsay somebody else wrote this\n', now.version)).toBe(200);
      const moved = (await readDoc()).version;
      await touchEditor(page);
      await save.click();
      const alert = page.getByRole('alert').filter({ hasText: 'Not saved' });
      await expect(alert).toContainText(
        `Not saved: changed since you read it (now version ${moved}). Read it again.`,
        { timeout: 20_000 },
      );
      await page.screenshot({ path: 'test-results/mcp-walk-2-stale.png' });
      // Nothing was overwritten.
      expect((await readDoc()).body).toContain('somebody else wrote this');

      // 3 — the token verb.
      await runCommand(page, 'token issue walk');
      await expect.poll(() => transcript(page), { timeout: 20_000 }).toMatch(/Token "walk" issued: read, until/);
      const secret = [...(await transcript(page)).matchAll(/\b(sbg_[A-Za-z0-9_-]{43})\b/g)].map((m) => m[1]!).find((x) => x !== bearer) ?? '';
      expect(secret).not.toBe('');
      await expect.poll(() => transcript(page)).toMatch(/shown once; for your own tools — never give it to anyone\./);
      await runCommand(page, 'token list');
      await expect
        .poll(() => transcript(page), { timeout: 20_000 })
        .toMatch(/walk\s+read\s+everywhere\s+until .+never used/);
      const listed = (await transcript(page)).split(/token list/).pop() ?? '';
      expect(listed).not.toContain(secret);
      expect(listed).not.toContain(bearer);
      await page.screenshot({ path: 'test-results/mcp-walk-3-token.png' });
    } finally {
      await runCommand(page, 'token revoke walk').catch(() => undefined);
      await runCommand(page, 'token revoke walk-agent').catch(() => undefined);
      await context.close();
    }
  });
});
