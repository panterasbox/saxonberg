import { test, expect } from '@playwright/test';
import { openWorldAs } from './helpers';

/**
 * Modes and views (client-surface W3/W5): the rail's mode buttons are real
 * `cockpit mode <m>` commands, previewed in the status bar; the views above
 * the terminal are filters on the PRIMARY terminal card (`cockpit terminal
 * <view>`), and "⋯" edits the view it shows. Each assertion waits on the
 * server round trip, never a local toggle.
 */
test('the rail switches modes explore ↔ chat, and previews the command it sends', async ({
  browser,
}) => {
  const { page, close } = await openWorldAs(browser, 'views', {
    contextOptions: { viewport: { width: 1440, height: 790 } },
  });
  try {
    const chat = page.getByTestId('rail-mode-chat');
    await chat.hover();
    await expect(page.getByTestId('ghost-line')).toContainText('cockpit mode chat');
    await chat.click();
    await expect(chat).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('rail-mode-explore').click();
    await expect(page.getByTestId('rail-mode-explore')).toHaveAttribute('aria-current', 'page');
  } finally {
    await close();
  }
});

test('the view chooser retargets the primary terminal; ⋯ opens the view editor', async ({
  browser,
}) => {
  const { page, close } = await openWorldAs(browser, 'views-chooser', {
    contextOptions: { viewport: { width: 1440, height: 790 } },
  });
  try {
    const chooser = page.getByTestId('view-chooser');
    await expect(chooser).toBeVisible();
    await page.getByTestId('view-Chat').click();
    await expect(page.getByTestId('view-Chat')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('view-All').click();
    await expect(page.getByTestId('view-All')).toHaveAttribute('aria-pressed', 'true');
    await chooser.getByRole('button', { name: 'edit this view' }).click();
    await expect(page.getByTestId('filter-drawer')).toBeVisible();
  } finally {
    await close();
  }
});

/**
 * The chat mode's rail is the subject TREE (the floor build, D18, W3): the
 * subjects a viewer may read, by path — Help at `/world/saxonberg/post/channels/help`, and each
 * law's subject under the floor. A law's subject opens its board over the
 * terminal; Help points the primary terminal at its chat.
 */
test('the chat mode shows Help and a law’s board, by path', async ({ browser }) => {
  const { page, close } = await openWorldAs(browser, 'views-subjects', {
    contextOptions: { viewport: { width: 1440, height: 790 } },
  });
  try {
    await page.getByTestId('rail-mode-chat').click();
    await expect(page.getByTestId('rail-mode-chat')).toHaveAttribute('aria-current', 'page');
    const rail = page.getByTestId('subject-rail');
    await expect(rail).toBeVisible();

    const law = rail.locator('[data-subject="/compact/legislature/floor/standing-act"]');
    await expect(law).toBeVisible({ timeout: 20_000 });
    await expect(law).toContainText('The Standing Act');
    await law.click();
    await expect(page.getByTestId('subject-path')).toContainText('/compact/legislature/floor/standing-act');
    await expect(page.getByTestId('focal-slot')).toContainText(/No threads yet|No proposal yet/);

    const help = rail.locator('[data-subject="/world/saxonberg/post/channels/help"]');
    await expect(help).toBeVisible();
    await help.click();
    // The primary terminal now shows Help's channel: the view chooser names it
    // by path (the reply itself is filtered out of a channel view).
    await expect(page.getByTestId('view-chooser').getByRole('button', { name: '#/world/saxonberg/post/channels/help' })).toBeVisible({ timeout: 20_000 });
  } finally {
    await close();
  }
});
