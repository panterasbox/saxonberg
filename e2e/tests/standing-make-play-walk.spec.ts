import { test, expect as baseExpect, request } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The standing walk — what a person SEES of Make and Play, in a real
 * Chromium on the real client (the blocking drive,
 * `packages/wire/tests/standing-make-play.dirty.wire.test.ts`, proves the
 * flows over the wire; this proves a person can read them — the
 * requirements' § The screen):
 *
 *   1  the account page's links are ONE list: *Link GitLab* beside the
 *      others, the linked GitLab handle shown, Twitch's beside it
 *   2  `standing` and a Play line opened as a receipt — the receipt CARD
 *      (its heading, its parts, the decay line)
 *   3  a bill's card: the Labor House's rows — the method cited, both tests
 *      ("fails by head"), the recused member with the stake, a delegate and
 *      whom they carry
 *
 * Staged: the members' Make (`/auth/test-standing`, the drive's tool), the
 * conviction window (`testharness setting`, the PM's test-world dial) — both
 * put back at the end.
 *
 * Run: a test-world server and vite pointed at it.
 *
 *   PORT=<p> CLIENT_URL=http://localhost:<vite> AUTH_MODE=test SAXONBERG_TEST_WORLD=1 \
 *     FOUNDER_GOOGLE_EMAIL=founder@e2e.local pnpm --filter @saxonberg/server dev
 *   VITE_SERVER_URL=http://localhost:<p> VITE_WS_URL=ws://localhost:<p> pnpm -C packages/client exec vite --port <vite>
 *   E2E_SERVER_URL=http://localhost:<p> E2E_CLIENT_URL=http://localhost:<vite> \
 *     pnpm --filter @saxonberg/e2e exec playwright test standing-make-play-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const expect = baseExpect.configure({ timeout: 90_000 });
const PLAZA = '/world/testbed/place/plaza';
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const tag = Date.now().toString(36);

async function enterAs(browser: Browser, handle: string, linked?: { twitch?: string; gitlab?: string }) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA, ...(linked ? { linked } : {}) });
  const { context, page } = await enterWorld(browser, state, DESKTOP);
  return { page, close: () => context.close() };
}

async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

async function waitFor(page: Page, re: RegExp, timeout = 90_000): Promise<RegExpExecArray> {
  await expect.poll(() => transcript(page), { timeout }).toMatch(re);
  return re.exec(await transcript(page))!;
}

async function post(path: string, data: unknown): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post(path, { data });
    expect(res.ok(), `${path}: ${res.status()} ${await res.text()}`).toBe(true);
  } finally {
    await ctx.dispose();
  }
}

/** Stage a member's Make (the drive's tool); `null` clears it. */
const stageMake = (handle: string, scalar: number | null) => post('/auth/test-standing', { handle, stock: 'labor', scalar });

async function editDraft(page: Page, path: string, edit: (text: string) => string): Promise<void> {
  const api = page.context().request;
  const read = await api.get(`${SERVER_URL}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`);
  expect(read.ok(), await read.text()).toBe(true);
  const body = (await read.json()) as { content?: string; body?: string };
  // One compact form, so an edit's pattern does not depend on how the store pretty-prints.
  const before = JSON.stringify(JSON.parse(body.content ?? body.body ?? '{}'));
  const after = edit(before);
  expect(after, 'the edit changed the draft').not.toBe(before);
  const { token } = (await (await api.get(`${SERVER_URL}/api/cms/csrf`)).json()) as { token: string };
  // A write names the version it read (mcp D8).
  const { version } = (await (
    await api.get(`${SERVER_URL}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`)
  ).json()) as { version?: string };
  const res = await api.post(`${SERVER_URL}/api/cms/write`, {
    headers: { 'X-CMS-CSRF': token },
    data: { backend: 'document', path, body: after, version: version ?? 'new' },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test.describe('standing — Make and Play: the walk', () => {
  test.setTimeout(1_200_000);

  test('the account links as one list; a receipt card; a bill card\'s Labor House rows', async ({ browser }) => {
    const owner = await enterAs(browser, 'founder', { twitch: `smpw${tag}`, gitlab: `smpw-${tag}@example.com` });
    const bigH = uniqueHandle('smpw-big');
    const nayH = [0, 1, 2].map((i) => uniqueHandle(`smpw-n${i}`));
    const delH = uniqueHandle('smpw-d');
    const big = await enterAs(browser, bigH);
    const nays = [] as Awaited<ReturnType<typeof enterAs>>[];
    for (const h of nayH) nays.push(await enterAs(browser, h));
    const del = await enterAs(browser, delH);
    try {
      // 1 — the account page: one list, Link GitLab with its handle, Twitch beside it.
      await owner.page.getByLabel('Toggle settings card').click();
      const panel = owner.page.locator('aside[aria-label="Settings"]');
      await expect(panel).toBeVisible();
      await expect(panel.getByText('Account links')).toBeVisible();
      await expect(panel.getByTestId('link-gitlab')).toHaveText('Link GitLab');
      await expect(panel.getByTestId('linked-gitlab')).toHaveText(`smpw-${tag}`);
      await expect(panel.getByTestId('link-twitch')).toHaveText('Link Twitch');
      await expect(panel.getByTestId('linked-twitch')).toContainText(`smpw${tag}`);
      await panel.getByLabel('Close settings').click();

      // 2 — a Play line opened: the receipt card.
      await runCommand(big.page, 'standing');
      await waitFor(big.page, /Play +emerging +10 +— you hold 10 by membership\./);
      await runCommand(big.page, 'standing --ledger --chamber play');
      const row = await waitFor(big.page, /(#p-\d+) +\d\d-\d\d +membership +\+10/);
      await runCommand(big.page, `standing receipt ${row[1]}`);
      // The card lands in the right column's feed as a tab; a person opens it.
      await big.page.getByRole('button', { name: 'a receipt' }).last().click();
      const card = big.page.getByTestId('card-receipt').last();
      await expect(card).toBeVisible();
      await expect(card).toContainText(row[1]!);
      await expect(card).toContainText('membership');
      await expect(card).toContainText('Standing Act — first arrival · never fades');

      // 3 — a bill's card: the Labor House rows.
      await runCommand(owner.page, 'testharness setting conviction.buildPeriodSeconds 1');
      await stageMake(bigH, 1000);
      for (const h of nayH) await stageMake(h, 100);
      await stageMake(delH, 50);
      await runCommand(big.page, `bill draft "Walk ${tag}" --amends standing-act`);
      const drafted = await waitFor(big.page, /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./);
      await editDraft(big.page, drafted[1]!, (t) =>
        t.replace(/"key":"standing\.make\.contentRate","value":10/, '"key":"standing.make.contentRate","value":11'),
      );
      await runCommand(big.page, `bill file ${drafted[2]}`);
      const n = (await waitFor(big.page, /Filed bill (\d+), "/))[1]!;
      await runCommand(nays[0]!.page, `bill second ${n}`);
      await waitFor(nays[0]!.page, new RegExp(`Seconded bill ${n}\\.`));
      await runCommand(big.page, `bill support ${n}`);
      for (const s of nays) {
        await runCommand(s.page, `bill oppose ${n}`);
        await waitFor(s.page, new RegExp(`You oppose bill ${n}\\.`));
      }
      await runCommand(owner.page, `bill support ${n}`);
      await runCommand(owner.page, `bill recuse ${n} labor`);
      await waitFor(owner.page, new RegExp(`You recuse yourself from bill ${n} in the Labor House`));
      await runCommand(del.page, 'introduce');
      await runCommand(big.page, 'introduce');
      await runCommand(del.page, `bill delegate ${bigH} labor`);
      await waitFor(del.page, /In the Labor House, bills where you hold no position follow .+'s\./);

      // The card, from the Govern screen's docket.
      await runCommand(big.page, 'cockpit mode govern');
      await expect(big.page.getByTestId('govern-rail')).toBeVisible();
      const onFloor = big.page.getByTestId('docket-floor').locator(`[data-bill="${n}"]`);
      await expect(onFloor).toContainText(`Walk ${tag}`);
      await onFloor.getByText(`Walk ${tag}`).click();
      const bill = big.page.getByTestId('bill-panel');
      const houses = bill.getByTestId('bill-houses');
      await expect(houses).toContainText('Labor House (Votes Act 4.1 — by standing and by head)');
      const rows = (await bill.getByTestId('bill-count').allInnerTexts()).join('\n');
      expect(rows).toMatch(/Labor House \(Votes Act 4\.1 — by standing and by head\)/);
      expect(rows).toMatch(/yea [\d,]+ · nay [\d,]+ by standing · \d+–\d+ by head — fails by head/);
      expect(rows).toMatch(/recused: founder/);
      expect(rows).toMatch(new RegExp(`${bigH} \\(yea\\) carries 1 delegation: ${delH}`, 'i'));
    } finally {
      await runCommand(owner.page, 'testharness setting conviction.buildPeriodSeconds 604800').catch(() => undefined);
      for (const h of [bigH, ...nayH, delH]) await stageMake(h, null).catch(() => undefined);
      for (const s of [owner, big, del, ...nays]) await s.close().catch(() => undefined);
    }
  });
});
