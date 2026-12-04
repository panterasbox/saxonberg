import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { enterWorld, mintSession, openWorldAsFounder, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐ The durable-record walk (review question B3): what a person can SEE of
 * the Record, in a browser — the dashboard and the log, the Archivist
 * arming the reset, a refusal for someone who is not the Archivist, and the
 * front door's new sentence with the Archivist's reason.
 *
 * Recipe: the server on the worktree's port with `AUTH_MODE=test` and
 * `SAXONBERG_TEST_WORLD=1`, vite with `VITE_SERVER_URL` and `VITE_WS_URL`
 * (e2e/README.md).
 */

const REASON = 'the walk arms the reset';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Send `cmd` and wait for the lines after it to match `reply`. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  const added = async (): Promise<string> =>
    (await transcript(page))
      .slice(before.length)
      .split('\n')
      .filter((line) => line.trim() !== `> ${cmd}`)
      .join('\n');
  await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

test.describe('the Record', () => {
  test.setTimeout(300_000);

  test('⭐ archive, archive log, the Archivist arms the reset, a refusal, and the front door says what is kept', async ({ browser }) => {
    const founder = await openWorldAsFounder(browser);
    try {
      // The dashboard, the same for everyone.
      await sayAwaiting(founder.page, 'archive', /The Record · kept by the Archivist/);
      await sayAwaiting(founder.page, 'archive log', /The Record's log, newest first:/);
      // The Archivist (the founder, by default) arms the reset with a reason.
      await sayAwaiting(
        founder.page,
        `archive reset enforce "${REASON}"`,
        /The nightly reset: armed \(enforce\) · next at \d\d:00 · never touches identities or standing\./,
      );
      await sayAwaiting(founder.page, 'archive log', new RegExp(`armed \\(enforce\\) · the founder · "${REASON}"`));

      // Someone who is not the Archivist is refused, in the row's words.
      const { state } = await mintSession({ handle: uniqueHandle('archive-walk'), withCharacter: true });
      const other = await enterWorld(browser, state);
      try {
        await sayAwaiting(other.page, 'archive reset off "testing"', /Only the Archivist may arm or disarm the nightly reset\./);
        await sayAwaiting(other.page, 'archive', /The nightly reset: armed \(enforce\)/);
      } finally {
        await other.context.close();
      }

      // The front door, signed out: what is kept, then the Archivist's reason.
      const door = await browser.newContext();
      try {
        const page = await door.newPage();
        await page.goto('/');
        const notice = page.getByTestId('reset-notice');
        await expect(notice).toBeVisible({ timeout: 30_000 });
        await expect(notice).toContainText(
          'Your characters and their standing are kept; everything else — what you carried, what you built — starts over.',
        );
        await expect(page.getByTestId('reset-reason')).toHaveText(REASON);
      } finally {
        await door.close();
      }
    } finally {
      // Leave the test world as it was: the reset off, said why.
      await runCommand(founder.page, 'archive reset off "the walk is done"').catch(() => undefined);
      await founder.close();
    }
  });
});
