import { test, expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The paths walk — what a player SEES of the facts the paths blocking
 * drive (`packages/wire/tests/paths.dirty.wire.test.ts`) proves: a real
 * Chromium on the real client, typing into the command input.
 *
 *   1  home: `cd` lands in `/home/<k>/ (your home)`, `ls` lists it, and the
 *      Files card's tree shows `~/groups` under that home
 *   2  a group: `group make stargazers`, the subject made and read by the
 *      group; a stranger's `forum stargazers` — *There is no subject called
 *      stargazers.*
 *   3  hiring: `job apply` to the guild's ad, answered in the prompt strip;
 *      the Prime Minister's `house applications at moderators` lists it, and
 *      he admits the applicant (and swears him in as a constable — the seat is
 *      for the guild's members)
 *   4  the court: a constable's `--propose 7d` mute, contested; `court case 1`
 *      names `/compact/court/cases/1` and its jury
 *   5  the show's poll: the Prime Minister asks it, a player votes, `poll`
 *      lists it with its owner
 *   6  the wiki: `wiki /wiki/moderators-guild/handbook` reads the guild's page
 *   7  local law: the Prime Minister sets Market Street's tax; `government`
 *      on Market Street prints the local-law line
 *
 * Cast: Alice and Bob (new players), Carol (a stranger), Pat (seated as the
 * Prime Minister — `offices`), Dee (a player who arrives on Market Street).
 * Everyone but Dee starts on the testbed plaza, together (`house appoint`
 * reaches whoever stands in front of you).
 *
 * Run: a FRESH test-world server on its own port and vite pointed at it.
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   (cd packages/server && PORT=<p> CLIENT_URL=http://localhost:<vite> AUTH_MODE=test SAXONBERG_TEST_WORLD=1 \
 *     FOUNDER_GOOGLE_EMAIL=founder@e2e.local pnpm exec tsx src/preload.js)
 *   VITE_SERVER_URL=http://localhost:<p> VITE_WS_URL=ws://localhost:<p> pnpm -C packages/client exec vite --port <vite>
 *   E2E_SERVER_URL=http://localhost:<p> E2E_CLIENT_URL=http://localhost:<vite> \
 *     pnpm --filter @saxonberg/e2e exec playwright test paths-walk
 */

const PLAZA = '/world/testbed/place/plaza';
const CORNER = '/world/eternal-city/place/corner';
const DESKTOP = { viewport: { width: 1440, height: 900 } };

/** Everything the page shows — the transcript and the cards. */
async function seen(page: Page): Promise<string> {
  return (await page.locator('body').innerText()).replace(/\s+/g, ' ');
}

/** Everything the transcript says. */
async function transcript(page: Page): Promise<string> {
  return (await page.getByTestId('terminal').innerText()).replace(/\s+/g, ' ');
}

/** Run `cmd`, wait for the transcript to add a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp | string, timeout = 60_000): Promise<string> {
  const before = (await transcript(page)).length;
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(Math.max(0, before - 20));
  if (typeof reply === 'string') await expect.poll(added, { timeout }).toContain(reply);
  else await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** Answer the open prompt in the prompt strip — an empty `answer` is a bare Enter (hiring-walk's). */
async function answer(page: Page, question: string, text: string): Promise<void> {
  await expect(page.getByTestId('prompt-question')).toContainText(question, { timeout: 20_000 });
  const input = page.locator('input[placeholder="Type your answer..."], input[placeholder="y / n (or click)"]').first();
  await expect(input).toBeVisible({ timeout: 20_000 });
  if (text !== '') await input.fill(text);
  await input.press('Enter');
}

async function enterAs(browser: Browser, handle: string, startLocation: string, offices?: string[]) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation, ...(offices ? { offices } : {}) });
  const { context, page } = await enterWorld(browser, state, DESKTOP);
  return { page, handle, close: () => context.close() };
}

test.setTimeout(900_000);

test('paths: a home, a group, an application, a case, the show\'s poll, the guild\'s wiki page and a street\'s local law', async ({ browser }) => {
  const tag = Date.now().toString(36).slice(-5);
  const alice = await enterAs(browser, uniqueHandle(`pw-alice-${tag}`), PLAZA);
  const bob = await enterAs(browser, uniqueHandle(`pw-bob-${tag}`), PLAZA);
  const carol = await enterAs(browser, uniqueHandle(`pw-carol-${tag}`), PLAZA);
  const pat = await enterAs(browser, uniqueHandle(`pw-pat-${tag}`), PLAZA, ['prime-minister']);
  const pages = [alice, bob, carol, pat];
  try {
    for (const p of pages) await sayAwaiting(p.page, 'introduce', /introduce/i);

    // ── 1: home — `cd`, `ls`, and the tree ──
    const cd = await sayAwaiting(alice.page, 'cd', /You are in \/home\/[^\s/]+\/ \(your home\)\./);
    const home = /You are in (\/home\/[^\s/]+)\/ \(your home\)\./.exec(cd)![1]!;
    const key = home.slice('/home/'.length);
    await sayAwaiting(alice.page, 'group make stargazers', 'You made the group ~/groups/stargazers. You hold it.');
    await sayAwaiting(alice.page, 'ls', `${home}/groups/`);
    await sayAwaiting(alice.page, 'cms', 'content editor open');
    // The card lands in the right column's feed as a tab; open it.
    await alice.page.getByRole('button', { name: 'the content editor' }).click();
    const explorer = alice.page.getByText('Explorer', { exact: true }).locator('..');
    await expect(explorer).toBeVisible({ timeout: 30_000 });
    await explorer.getByText('documents', { exact: true }).click();
    await explorer.getByText('home', { exact: true }).click();
    await explorer.getByText(key, { exact: true }).click();
    await expect(explorer.getByText('groups', { exact: true })).toBeVisible({ timeout: 30_000 });
    await explorer.getByText('groups', { exact: true }).click();
    await expect(explorer.getByText('stargazers', { exact: true }).first()).toBeVisible({ timeout: 30_000 });

    // ── 2: a group read by its members, and a stranger refused ──
    await sayAwaiting(alice.page, `group add stargazers ${bob.handle}`, /is now a member of stargazers\./);
    await sayAwaiting(alice.page, 'subject make stargazers', 'You made the subject ~/stargazers. It is private, like your home.');
    await sayAwaiting(alice.page, 'title readers ~/stargazers --allow stargazers', '~/stargazers can now be read by: you, the group ~/groups/stargazers.');
    await sayAwaiting(alice.page, 'forum on stargazers', /stargazers/i);
    await sayAwaiting(bob.page, 'forum stargazers', /stargazers/i);
    await sayAwaiting(carol.page, 'forum stargazers', 'There is no subject called stargazers.');

    // ── 3: an application, answered in the prompt strip; the Prime Minister lists it ──
    const ads = await sayAwaiting(bob.page, 'job ads', /\d+\.? (?:The )?Moderators' Guild/);
    const ad = /(\d+)\.? (?:The )?Moderators' Guild/.exec(ads)![1]!;
    await runCommand(bob.page, `job apply ${ad}`);
    await answer(bob.page, 'What would you like to do?', 'the floor');
    await answer(bob.page, 'Have you moderated', 'never');
    await answer(bob.page, 'Why do you want to?', 'to help');
    await answer(bob.page, 'Two people are arguing', 'ask each what happened');
    await answer(bob.page, 'Anything else', 'no');
    await answer(bob.page, '18 or over', 'yes');
    await answer(bob.page, 'Off-platform handles', '');
    await expect.poll(() => transcript(bob.page), { timeout: 30_000 }).toMatch(/Your application (\d+) to the Moderators' Guild is filed\./);
    const appN = /Your application (\d+) to the Moderators' Guild is filed\./.exec(await transcript(bob.page))![1]!;
    await sayAwaiting(pat.page, 'house applications at moderators', new RegExp(`${appN}\\. ${bob.handle} — member — waiting`, 'i'));

    // ── 4: a case at the Compact's court ──
    // A constable's seat is for the guild's members: the Prime Minister admits
    // Bob through the ad he answered, then swears him in.
    await sayAwaiting(pat.page, `house appoint ${bob.handle} to member at /guild/moderators`, /is now a member of the Moderators' Guild/);
    await sayAwaiting(pat.page, `house appoint ${bob.handle} to constable at /compact/executive/organization/constabulary`, new RegExp(`${bob.handle} is now (?:an? )?constable`, 'i'));
    await sayAwaiting(bob.page, `mod mute ${carol.handle} --realm --for 3d --rule 2 --propose 7d`, /Asked the court for [^:]+: case 1\./);
    await sayAwaiting(carol.page, 'court contest 1 it was a quote, read the line before it', 'the court will decide case 1.');
    await sayAwaiting(alice.page, 'court case 1', `Case 1 at the Compact's court (/compact/court/cases/1) — ${carol.handle}`);
    await expect.poll(() => transcript(alice.page)).toContain('The advisory jury: poll 1 under this case');

    // ── 5: the show's poll ──
    await sayAwaiting(pat.page, 'poll ask "What should we build next week?" harbor mill bridge', 'Poll 1 is open: What should we build next week? — 1 harbor · 2 mill · 3 bridge.');
    await sayAwaiting(alice.page, 'poll vote 1 2', `You voted for "mill" in the show's poll 1.`);
    await sayAwaiting(bob.page, 'poll', 'The show — poll 1: "What should we build next week?" harbor 0 · mill 1 · bridge 0');

    // ── 6: the guild's wiki page, read by anyone ──
    await runCommand(carol.page, 'wiki /wiki/moderators-guild/handbook');
    await expect.poll(() => seen(carol.page), { timeout: 60_000 }).toContain("The Moderators' Handbook (moderators-guild:handbook, rev 1)");

    // ── 7: Market Street's local law ──
    await sayAwaiting(pat.page, 'treasury set banking.salesTaxRate 0.05 --at market-street', "Market Street's sales tax is now 5%");
    const dee = await enterAs(browser, uniqueHandle(`pw-dee-${tag}`), CORNER);
    pages.push(dee);
    await sayAwaiting(dee.page, 'government', "Local law here: sales tax 5% (Market Street) — the realm's is 8%.");
  } finally {
    for (const p of pages) await p.close().catch(() => undefined);
  }
});
