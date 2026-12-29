import { test, expect, request } from '@playwright/test';
import type { Browser, Locator, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { enterWorld, mintSession, openWorldAs, openWorldAsFounder, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ **How the game reaches you, walked in a browser** — the bell, the card's
 * two tabs, the settings panel, a read-only channel, a toast, the log card and
 * the phone's home screen, by clicks. The rules are proved by
 * `packages/wire/tests/inbox.dirty.wire.test.ts`; this proves a person can find
 * and read them. Each station names the requirement step it walks.
 *
 * Every station leaves a screenshot in `INBOX_WALK_OUT` for a person to judge.
 * Checks are soft: one walk sees every station.
 */

const OUT = process.env.INBOX_WALK_OUT ?? 'test-results/inbox-walk';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const PLAZA = '/world/testbed/place/plaza';
const EXECUTIVE = '/compact/executive/organization/prime-minister';
const RUN = String(Date.now() % 1_000_000);

let shot = 0;
async function snap(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${OUT}/${String(++shot).padStart(2, '0')}-${name}.png` });
}

const tidy = (s: string): string => s.replace(/\s+/g, ' ');
const transcript = async (page: Page): Promise<string> => tidy(await page.getByTestId('terminal').first().innerText());

/** Type a line and wait for the transcript to gain `reply`. */
async function say(page: Page, line: string, reply: RegExp, timeout = 30_000): Promise<string> {
  const before = (await transcript(page)).length;
  await runCommand(page, line);
  let said = '';
  const until = Date.now() + timeout;
  do {
    said = (await transcript(page)).slice(Math.max(0, before - 200));
    if (reply.test(said)) return said;
    await page.waitForTimeout(250);
  } while (Date.now() < until);
  console.log(`» ${line} → ${said.slice(-500)}`);
  expect.soft(said, line).toMatch(reply);
  return said;
}

async function post(path: string, data: Record<string, unknown>, tries = 3): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const res = await ctx.post(path, { data });
    if (!res.ok()) throw new Error(`${path}: ${await res.text()}`);
  } catch (err) {
    // A connection the server was closing as the request went: nothing was asked, so it is asked again.
    if (tries <= 1 || !/ECONNRESET/.test(String(err))) throw err;
    await post(path, data, tries - 1);
  } finally {
    await ctx.dispose();
  }
}

const bell = (page: Page): Locator => page.getByTestId('bell');
const card = (page: Page): Locator => page.getByTestId('notifications-body').last();
const rows = (page: Page): Locator => card(page).getByTestId('notice-row');
const tab = (page: Page, which: 'inbox' | 'phone'): Locator => card(page).getByTestId(`notifications-tab-${which}`);
const tile = (page: Page, app: string): Locator => card(page).locator(`[data-testid="app-tile"][data-app="${app}"]`);

/** Wide enough for a card column; the on-air walk's window is not, so there the card hangs from the bell. */
const DESK = { viewport: { width: 1920, height: 1080 } };

/** The number on the bell, `''` for none. */
const count = async (page: Page): Promise<string> =>
  (await page.getByTestId('bell-count').count()) === 0 ? '' : ((await page.getByTestId('bell-count').textContent()) ?? '');

/** A bill of `page`'s, filed: its number. */
async function fileBill(page: Page, title: string): Promise<string> {
  const drafted = await say(page, `bill draft "${title}"`, /Drafted \/home\/\S+\./);
  const at = [...drafted.matchAll(/Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./g)].pop()!;
  const api = `${SERVER_URL}/api/cms`;
  const { token } = (await (await page.request.get(`${api}/csrf`)).json()) as { token: string };
  const stat = (await (await page.request.get(`${api}/stat?backend=document&path=${encodeURIComponent(at[1]!)}`)).json()) as { version?: string };
  const wrote = await page.request.post(`${api}/write`, {
    headers: { 'X-CMS-CSRF': token },
    data: {
      backend: 'document',
      path: at[1],
      version: stat.version ?? 'new',
      body: JSON.stringify({
        title, instrument: 'directive', status: 'draft', version: 'v0',
        enactment: { process: 'enacted', body: 'the legislature', when: '' },
        articles: [{ id: '1', title: 'News', provisions: [{ id: '1.1', text: 'What happened is told.' }] }],
      }),
    },
  });
  expect(wrote.ok(), await wrote.text()).toBe(true);
  return /Filed bill (\d+)/.exec(await say(page, `bill file ${at[2]!}`, /Filed bill \d+/))![1]!;
}

async function person(browser: Browser, prefix: string, over: Parameters<typeof mintSession>[0] = {}, contextOptions = {}): ReturnType<typeof enterPerson> {
  return enterPerson(browser, uniqueHandle(prefix), over, contextOptions);
}
async function enterPerson(
  browser: Browser,
  handle: string,
  over: Parameters<typeof mintSession>[0] = {},
  contextOptions = {},
): Promise<{ page: Page; handle: string; close: () => Promise<void> }> {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA, accountAgeS: 86_400, ...over });
  const { context, page } = await enterWorld(browser, state, contextOptions);
  await settled(page);
  return { page, handle, close: () => context.close() };
}

/** Wait until the arrival has finished printing: a line sent in the instant the command bar appears is lost. */
async function settled(page: Page): Promise<void> {
  let last = '';
  await expect
    .poll(
      async () => {
        const now = await transcript(page);
        const still = now !== '' && now === last;
        last = now;
        return still;
      },
      { timeout: 40_000, intervals: [2_000] },
    )
    .toBe(true);
}

test.describe('how the game reaches you, in a browser', () => {
  test('⭐⭐ the bell, the card, the panel, a feed, a toast, the log and the phone', async ({ browser }) => {
    test.setTimeout(1_200_000);
    mkdirSync(OUT, { recursive: true });
    const pm = await openWorldAsFounder(browser, { startLocation: PLAZA });
    await settled(pm.page);
    let a = await person(browser, 'inbox-a', {}, DESK);
    const b = await person(browser, 'inbox-b', { committees: ['/world/testbed:owner'] });
    try {
      // 1 — nobody has told A anything: a bell and no number.
      await expect(bell(a.page)).toBeVisible();
      expect.soft(await count(a.page)).toBe('');
      for (const p of [a, b]) {
        await runCommand(p.page, 'introduce');
        await say(p.page, 'chat join help', /Tuned in|already/i);
      }
      await say(a.page, `contacts add ${b.handle} friends`, /friends/);
      await say(b.page, `contacts add ${a.handle} friends`, /friends/);
      await say(a.page, 'chat help hello from a', /hello from a/);
      await say(b.page, 'chat help hello from b', /hello from b/);
      await snap(a.page, '01-nothing-yet');

      // 2 — a mention while A plays: a line, a toast, the number; the toast opens the channel.
      await say(b.page, `chat help agreed @${a.handle} we sit weekly`, /we sit weekly/);
      await expect.soft(a.page.getByTestId('toast')).toBeVisible({ timeout: 10_000 });
      await expect.soft(a.page.getByTestId('bell-count')).toHaveText('1');
      await snap(a.page, '02-mentioned');
      await a.page.getByTestId('toast').click();
      await expect.soft(a.page.getByTestId('chat-page')).toHaveAttribute('data-place', /\/help$/, { timeout: 15_000 });
      await snap(a.page, '02-toast-opened-the-channel');
      await runCommand(a.page, 'cockpit mode explore');

      // 5, 6 — A is out; two messages come; A is told, and reads them on the phone's tab.
      await a.close();
      await b.page.waitForTimeout(3_000);
      await say(b.page, `dm ${a.handle} you coming tonight?`, /you coming tonight/);
      await say(b.page, `dm ${a.handle} bring the limes`, /bring the limes/);
      a = await enterPerson(browser, a.handle, {}, DESK);
      await expect.soft(a.page.getByTestId('terminal').first()).toContainText('While you were away', { timeout: 20_000 });
      await expect.soft(a.page.getByTestId('bell-count')).toHaveText('3');
      await snap(a.page, '05-while-you-were-away');
      await bell(a.page).click();
      await expect(card(a.page)).toBeVisible({ timeout: 15_000 });
      await expect.soft(rows(a.page).first()).toContainText('mentioned you in #help');
      await snap(a.page, '05-the-bell-opens-the-inbox');
      await tab(a.page, 'phone').click();
      await expect.soft(rows(a.page)).toHaveCount(2);
      await expect.soft(card(a.page).getByTestId('app-screen-heading')).not.toBeEmpty();
      await snap(a.page, '06-the-phone');
      await rows(a.page).filter({ hasText: 'bring the limes' }).click();
      await expect.soft(a.page.getByTestId('terminal').first()).toContainText('ago: bring the limes');
      // Said once: its list is not run after it.
      await expect.soft(a.page.getByTestId('terminal').first()).not.toContainText('Messages — ');
      await expect.soft(tile(a.page, 'Messages').getByTestId('app-unread')).toHaveText('1');
      await expect.soft(a.page.getByTestId('bell-count')).toHaveText('2');

      // 10, 13 — the gear: each thing's own control, and forwarding.
      await a.page.getByTestId('notifications-settings').click();
      const panel = a.page.getByTestId('social-card');
      await expect.soft(panel.getByTestId('reach-Game')).toBeVisible({ timeout: 15_000 });
      await snap(a.page, '13-settings');
      await panel.getByTestId('notify level messages quiet').click();
      await panel.getByTestId('notify forward messages on').click();
      await panel.getByTestId('notify level bills quiet').click();
      await panel.getByTestId('notify level log error').click();
      for (const said of ['messages waits in your notifications now.', 'messages also goes to your inbox now.', 'bills waits in your inbox now.', 'Your log prints error and above now.']) {
        await expect.soft(a.page.getByTestId('terminal').first()).toContainText(said);
      }
      await panel.getByTestId('notify level log warn').click();
      await panel.getByLabel('Close').click();
      await say(b.page, `dm ${a.handle} in both lists`, /in both lists/);
      await expect.soft(rows(a.page).filter({ hasText: 'in both lists' })).toBeVisible({ timeout: 10_000 });
      await tab(a.page, 'inbox').click();
      const both = rows(a.page).filter({ hasText: 'in both lists' });
      await expect.soft(both).toHaveAttribute('data-unread', 'true');
      await snap(a.page, '10-in-both-lists');
      await both.click();
      await expect.soft(both).toHaveAttribute('data-unread', 'false', { timeout: 10_000 });
      await tab(a.page, 'phone').click();
      await expect.soft(rows(a.page).filter({ hasText: 'in both lists' })).toHaveAttribute('data-unread', 'false');

      // 14 — a quiet bill says nothing and is in the open inbox.
      await tab(a.page, 'inbox').click();
      await post('/auth/test-standing', { handle: b.handle, stock: 'capital', scalar: 900 });
      const bill = await fileBill(a.page, `News for the absent ${RUN}`);
      await say(b.page, `bill second ${bill}`, new RegExp(`Seconded bill ${bill}`));
      await expect.soft(rows(a.page).filter({ hasText: `Your bill ${bill} was seconded` })).toBeVisible({ timeout: 10_000 });
      await expect.soft(a.page.getByTestId('toast')).toHaveCount(0);
      await snap(a.page, '14-a-quiet-bill');
      await post('/auth/test-standing', { handle: b.handle, stock: 'capital', scalar: null });

      // 17 — a security alert heads the list, outlives Read all, and goes once it is read.
      await say(pm.page, `house appoint me to communications-director at ${EXECUTIVE}`, /communications.director/i);
      const alert = await say(pm.page, `press post "Change your Twitch password if you reused it here." --body "Somebody used it elsewhere." --kind security --as ${EXECUTIVE}`, /A security alert/);
      await expect.soft(rows(a.page).first()).toContainText('Security: Change your Twitch password', { timeout: 10_000 });
      await snap(a.page, '17-an-alert');
      await card(a.page).getByTestId('read-all').click();
      await expect.soft(a.page.getByTestId('terminal').first()).toContainText('1 security alert is still unread.');
      await expect.soft(a.page.getByTestId('bell-count')).toHaveText('2', { timeout: 10_000 });
      await rows(a.page).first().click();
      await expect.soft(a.page.getByTestId('terminal').first()).toContainText('Somebody used it elsewhere.');
      await expect.soft(rows(a.page).filter({ hasText: 'Security:' })).toHaveCount(0, { timeout: 10_000 });
      // Off everybody else's screen, so another walk of this world starts clean.
      const id = [...alert.matchAll(/Published release '([^']+)'/g)].pop()?.[1] ?? '';
      await say(pm.page, `press retract ${id}`, /etracted/);

      // 19 — a feed: marked, with no box to write in.
      await say(a.page, 'chat join verdicts', /Tuned in to/);
      await runCommand(a.page, 'cockpit mode chat');
      const feed = a.page.locator('[data-place="/compact/court/verdicts"]').first();
      await expect.soft(feed.getByTestId('read-only')).toHaveText('read-only', { timeout: 15_000 });
      await feed.click();
      await expect.soft(a.page.getByTestId('chat-page')).toHaveAttribute('data-place', '/compact/court/verdicts');
      await expect.soft(a.page.getByTestId('chat-page').locator('[contenteditable="true"]')).toHaveCount(0);
      await snap(a.page, '19-a-read-only-channel');

      // …and a conversation with somebody who has signed out still reaches them.
      await a.page.locator('[data-place^="dm:"]').first().click();
      // A browser that is only shut leaves the body standing there: B signs out.
      await b.page.getByRole('button', { name: new RegExp(b.handle, 'i') }).first().click();
      await b.page.getByRole('menuitem', { name: 'Sign out' }).click();
      await b.page.waitForTimeout(3_000);
      await b.close();
      const box = a.page.getByTestId('chat-page').locator('[contenteditable="true"]');
      await box.fill('see you tomorrow');
      await box.press('Enter');
      await expect.soft(a.page.getByTestId('chat-stream')).toContainText('see you tomorrow', { timeout: 15_000 });
      await snap(a.page, '10a-written-to-somebody-away');
      const again = await enterPerson(browser, b.handle, { committees: ['/world/testbed:owner'] });
      await expect.soft(again.page.getByTestId('bell-count')).toBeVisible({ timeout: 15_000 });
      await bell(again.page).click();
      await tab(again.page, 'phone').click();
      await expect.soft(rows(again.page).filter({ hasText: 'see you tomorrow' })).toBeVisible();
      await again.close();
      await runCommand(a.page, 'cockpit mode explore');

      // 22, 24 — a command breaks: a reference, the log card with it, and a copy kept.
      const word = `walk-sprocket-${RUN}`;
      await post('/auth/test-force-document', {
        path: `/world/testbed/recipes/${word}`,
        kind: 'recipe',
        data: { inputSlots: [{ type: 'iron', minGrade: 'legendary' }], outputTemplate: '/generic-objects/thing/knife', baseGradeBand: 'shoddy' },
      });
      await say(a.page, 'say $nowhere', /unknown variable: \$nowhere/);
      const broke = await say(a.page, `fit ${word}`, /Reference [2-9A-Z]{4}\./);
      const ref = /Reference ([2-9A-Z]{4})\./.exec(broke)?.[1] ?? 'none';
      await say(a.page, 'log', /Your log this session/);
      const log = a.page.getByTestId('log-body');
      await expect.soft(log.getByTestId('log-line').filter({ hasText: ref })).toBeVisible({ timeout: 10_000 });
      await expect.soft(log.getByTestId('log-line').filter({ hasText: '$nowhere' })).toBeVisible();
      await log.getByTestId('log-level-error').click();
      await expect.soft(log.getByTestId('log-line').filter({ hasText: '$nowhere' })).toHaveCount(0);
      await snap(a.page, '22-the-log');
      await say(a.page, 'log save wear-broke', /Saved your log to ~\/logs\/wear-broke\./);

      // 29 — the phone's home screen, with nothing known beforehand.
      await bell(a.page).click();
      await tab(a.page, 'phone').click();
      for (const app of ['Messages', 'Calendar', 'Wallet', 'Clock', 'Forums']) await expect.soft(tile(a.page, app)).toBeVisible();
      await tile(a.page, 'Calendar').click();
      await expect.soft(a.page.getByTestId('terminal').first()).toContainText('> calendar');
      await tile(a.page, 'Clock').click();
      await snap(a.page, '29-a-tile-unfolds');
      await card(a.page).getByTestId('app-command-timer').click();
      await expect.soft(a.page.getByPlaceholder('Enter command...').first()).toHaveValue('timer ');
      await say(a.page, 'apps install testbed-nudge', /You install Nudge/);
      await expect.soft(tile(a.page, 'Nudge')).toBeVisible({ timeout: 10_000 });
      await say(a.page, 'apps uninstall nudge', /You uninstall Nudge/);
      await expect.soft(tile(a.page, 'Nudge')).toHaveCount(0, { timeout: 10_000 });
      await say(a.page, 'switch phone off', /phone off/i);
      await expect.soft(card(a.page).getByTestId('app-screen-refusal')).toContainText("can't reach your line", { timeout: 10_000 });
      await snap(a.page, '29-the-phone-off');
      await say(a.page, 'switch phone on', /phone on/i);
      await expect.soft(tile(a.page, 'Messages')).toBeVisible({ timeout: 10_000 });
    } finally {
      await a.close().catch(() => undefined);
      await pm.close();
    }
  });

  test('⭐ on the air the bell has no number, and the card, a toast and the log say nothing (26)', async ({ browser }) => {
    test.setTimeout(420_000);
    mkdirSync(OUT, { recursive: true });
    const host = await openWorldAs(browser, 'inbox-host', { startLocation: PLAZA, streamer: true });
    await settled(host.page);
    const b = await person(browser, 'inbox-friend');
    try {
      for (const p of [host, b]) await runCommand(p.page, 'introduce');
      await say(b.page, `contacts add ${host.handle} friends`, /friends/);
      await say(host.page, 'notify level messages quiet', /waits in your notifications/);
      await say(b.page, `dm ${host.handle} the vault opens at nine`, /the vault opens at nine/);
      await expect(host.page.getByTestId('bell-count')).toHaveText('1', { timeout: 10_000 });
      await say(host.page, 'notify level messages toast', /pops up now/);
      await runCommand(host.page, 'rodney start in 5m');
      await expect.poll(() => host.page.evaluate(() => document.documentElement.dataset.onAir), { timeout: 20_000 }).toBe('true');
      expect.soft(await count(host.page)).toBe('');
      await say(host.page, 'say $w26', /\$w26/);
      await bell(host.page).click();
      await expect.soft(host.page.getByTestId('card-notifications').getByTestId('private-card-husk')).toBeVisible({ timeout: 15_000 });
      await runCommand(host.page, 'log');
      await host.page.waitForTimeout(1_500);
      await say(b.page, `dm ${host.handle} and bring the ledger`, /and bring the ledger/);
      await host.page.waitForTimeout(1_500);
      await expect.soft(host.page.getByTestId('toast')).toHaveCount(0);
      const screen = await host.page.locator('body').innerText();
      expect.soft(screen).not.toMatch(/vault|ledger|unknown variable/);
      await snap(host.page, '26-on-the-air');
      await runCommand(host.page, 'rodney off');
    } finally {
      await host.close();
      await b.close();
    }
  });

  test('⭐ on a phone the bell ends the top row and opens the card over the screen', async ({ browser }) => {
    test.setTimeout(420_000);
    mkdirSync(OUT, { recursive: true });
    const b = await person(browser, 'inbox-sender');
    const phone = await person(browser, 'inbox-phone', {}, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      for (const p of [phone, b]) await runCommand(p.page, 'introduce');
      await b.page.waitForTimeout(1_500);
      await say(b.page, `contacts add ${phone.handle} friends`, /friends/);
      await runCommand(phone.page, 'notify level messages quiet');
      await phone.page.waitForTimeout(1_000);
      await say(b.page, `dm ${phone.handle} you coming tonight?`, /you coming tonight/);
      const row = phone.page.getByTestId('mobile-facts-row');
      await expect(row.getByTestId('bell-count')).toHaveText('1', { timeout: 10_000 });
      await snap(phone.page, 'phone-the-bell');
      await row.getByTestId('bell').tap();
      const sheet = phone.page.getByTestId('card-sheet');
      await expect(sheet.getByTestId('notifications-body')).toBeVisible({ timeout: 15_000 });
      await sheet.getByTestId('notifications-tab-phone').tap();
      await expect.soft(sheet.getByTestId('notice-row')).toContainText('you coming tonight?');
      const box = await sheet.boundingBox();
      expect.soft(box!.width).toBeLessThanOrEqual(391);
      await snap(phone.page, 'phone-the-card');
    } finally {
      await phone.close();
      await b.close();
    }
  });
});
