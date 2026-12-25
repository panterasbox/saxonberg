import { test, expect as baseExpect, request } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The floor walk — the Govern screen (floor S19), what a person SEES of
 * what the wire drive (`packages/wire/tests/floor.dirty.wire.test.ts`)
 * proves: a real Chromium on the real client.
 *
 *   1  the Govern mode opens without the fallback notice: the rail, the docket
 *   2  A drafts a bill amending the Votes Act, writes a change, files it; B's
 *      docket lists it and B's `second` button sends `bill second <n>`
 *   3  A's docket moves it onto the floor (the floor source's push); its card
 *      shows text, diff, houses, positions; `support` sends `bill support <n>`
 *      and A's name joins the positions
 *   4  a house's page
 *   5  the election page: A stands with a statement (on the record, on the
 *      page), the house closes nominations, the vote opens, and A's ballot
 *      is cast from the screen
 *   6  a law's board and the room, from the rail (the room's chat is the
 *      terminal's)
 *   7  `subject make` then `forum on` from the chat mode
 *   8  the front page's Fund row
 *   9  the phone: the stage alone, the rail as a menu, a bill full screen
 *  10  the rail lists your bodies (bodies W13, D157): A, admitted to the
 *      Moderators' Guild by its caretaker, sees the Compact and the guild by
 *      name; opening the guild shows its seat's title; B, on no other roll,
 *      sees the Compact's rail as it was
 *
 * The Prime Minister (the founder — `FOUNDER_GOOGLE_EMAIL=founder@e2e.local`)
 * shortens the floor's windows with `config`, as the drive does (D81), and
 * puts them back at the end. Standing is staged (`/auth/test-standing`,
 * the drive's tool) and cleared.
 *
 * Run: a test-world server and vite pointed at it.
 *
 *   PORT=2112 CLIENT_URL=http://localhost:<vite> AUTH_MODE=test SAXONBERG_TEST_WORLD=1 \
 *     FOUNDER_GOOGLE_EMAIL=founder@e2e.local pnpm --filter @saxonberg/server dev
 *   VITE_SERVER_URL=http://localhost:2112 VITE_WS_URL=ws://localhost:2112 pnpm -C packages/client exec vite --port <vite>
 *   E2E_SERVER_URL=http://localhost:2112 E2E_CLIENT_URL=http://localhost:<vite> \
 *     pnpm --filter @saxonberg/e2e exec playwright test floor-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
/** Every floor read reconciles the whole floor first (D11, D95): on a world with many bills a page answers in tens of seconds. */
const expect = baseExpect.configure({ timeout: 90_000 });
const PLAZA = '/world/testbed/place/plaza';
const tag = Date.now().toString(36);
const DESKTOP = { viewport: { width: 1440, height: 900 } };

/** The floor's windows shortened for the walk (the drive's), and the shipped values they return to. */
const SHORT: ReadonlyArray<[string, number, number]> = [
  ['conviction.buildPeriodSeconds', 3600, 604800],
  ['legislature.certifyWindowSeconds', 3600, 259200],
  ['legislature.speakerVoteSeconds', 3600, 604800],
];

async function enterAs(browser: Browser, handle: string, opts: Parameters<Browser['newContext']>[0] = DESKTOP) {
  const { state } = await mintSession({ handle, withCharacter: true, startLocation: PLAZA });
  const { context, page } = await enterWorld(browser, state, opts);
  return { page, context, state, close: () => context.close() };
}

async function transcript(page: Page): Promise<string> {
  return (await page.locator('[data-frame-id]').allInnerTexts()).join('\n');
}

async function waitFor(page: Page, re: RegExp, timeout = 90_000): Promise<RegExpExecArray> {
  await expect.poll(() => transcript(page), { timeout }).toMatch(re);
  return re.exec(await transcript(page))!;
}

async function post(path: string, data: unknown): Promise<unknown> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post(path, { data });
    expect(res.ok(), `${path}: ${res.status()} ${await res.text()}`).toBe(true);
    return await res.json().catch(() => null);
  } finally {
    await ctx.dispose();
  }
}

const stage = (handle: string, stock: 'capital' | 'labor' | 'consumer', scalar: number | null) =>
  post('/auth/test-standing', { handle, stock, scalar });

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

test.describe('the floor — the Govern screen', () => {
  test.setTimeout(1_200_000);

  test('docket, a bill’s card, a house, an election, a law and a room, a subject made, the Fund row, the phone', async ({ browser }) => {
    const aHandle = uniqueHandle('fw-a');
    const bHandle = uniqueHandle('fw-b');
    const founder = await enterAs(browser, 'founder');
    const a = await enterAs(browser, aHandle);
    const b = await enterAs(browser, bHandle);
    try {
      for (const [key, value] of SHORT) await runCommand(founder.page, `config ${key} ${value}`);

      // 1 — the Govern mode opens without the fallback notice.
      for (const p of [a.page, b.page]) {
        await runCommand(p, 'cockpit mode govern');
        await expect(p.getByTestId('govern-rail')).toBeVisible({ timeout: 90_000 });
        await expect(p.getByTestId('mode-fallback-notice')).toHaveCount(0);
        // The first read reconciles the whole floor; give it the boot's patience.
        await expect(p.getByTestId('govern-docket')).toContainText('The floor', { timeout: 90_000 });
      }

      // 2 — A drafts, writes a change, files; B seconds from B's docket.
      const title = `Walk ${tag}`;
      await runCommand(a.page, `bill draft "${title}" --amends votes-act`);
      const drafted = await waitFor(a.page, /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./);
      await editDraft(a.page, drafted[1]!, (data) => {
        const articles = data.articles as Array<{ provisions?: Array<{ text?: string }> }>;
        const first = articles.find((x) => (x.provisions ?? []).length > 0)!.provisions![0]!;
        first.text = `${first.text ?? ''} (walk ${tag})`;
      });
      await runCommand(a.page, `bill file ${drafted[2]}`);
      const filed = await waitFor(a.page, /Filed bill (\d+), "/);
      const n = Number(filed[1]);
      const seeking = b.page.getByTestId('docket-seeking').locator(`[data-bill="${n}"]`);
      await expect(seeking).toContainText(title, { timeout: 90_000 });
      await seeking.getByRole('button', { name: 'second' }).click();
      await waitFor(b.page, new RegExp(`Seconded bill ${n}\\. It is on the floor\\.`));

      // 3 — A's docket moves it onto the floor; its card; `support`.
      const onFloor = a.page.getByTestId('docket-floor').locator(`[data-bill="${n}"]`);
      await expect(onFloor).toContainText(title, { timeout: 90_000 });
      await expect(onFloor).toContainText(/Capital: |Labor: |Consumer: /);
      await onFloor.getByText(title).click();
      const card = a.page.getByTestId('bill-panel');
      await expect(card.getByTestId('bill-head')).toContainText(title, { timeout: 90_000 });
      await expect(card.getByTestId('bill-head')).toContainText(new RegExp(`— version 1, filed by ${aHandle}, seconded by ${bHandle}`, 'i'));
      await expect(card.getByTestId('bill-text')).toContainText(`(walk ${tag})`);
      await expect(card.getByTestId('bill-diff')).toContainText('Diff against');
      await expect(card.getByTestId('bill-diff')).toContainText(`+ `);
      await expect(card.getByTestId('bill-houses')).toContainText('Capital House');
      await card.getByRole('button', { name: 'support' }).click();
      await waitFor(a.page, new RegExp(`You support bill ${n}\\. Your support grows the longer you hold it\\.`));
      await expect(card.getByTestId('bill-positions')).toContainText(new RegExp(`Supporting: .*${aHandle}`, 'i'), { timeout: 90_000 });

      // 4 — a house's page.
      await a.page.getByTestId('govern-rail').locator('[data-govern="house-Capital"]').click();
      await expect(a.page.getByTestId('govern-house')).toContainText('The Capital House — Speaker:');
      await expect(a.page.getByTestId('govern-house')).toContainText(/Members: [\d,]+ · quorum [\d,]+ of [\d,]+/);

      // 5 — the election: A stands with a statement in a house whose
      // nominations are open with nobody standing (a world keeps earlier
      // walks' elections), the house closes them, the vote opens, A's
      // ballot from the screen. A and B carry that house's whole weight.
      await a.page.getByTestId('govern-rail').locator('[data-govern="elections"]').click();
      await expect(a.page.getByTestId('election-Consumer')).toContainText('Consumer House', { timeout: 90_000 });
      const houses = [
        { word: 'Labor', stock: 'labor' },
        { word: 'Capital', stock: 'capital' },
        { word: 'Consumer', stock: 'consumer' },
      ] as const;
      let chosen: (typeof houses)[number] | null = null;
      for (const h of houses) {
        const text = (await a.page.getByTestId(`election-${h.word}`).innerText()).toLowerCase();
        if (text.includes('nominations open: nobody standing')) {
          chosen = h;
          break;
        }
      }
      expect(chosen, 'a house with open nominations and nobody standing').not.toBeNull();
      const { word, stock } = chosen!;
      const arg = word.toLowerCase();
      for (const h of [aHandle, bHandle]) await stage(h, stock, 1_000_000);
      const section = a.page.getByTestId(`election-${word}`);
      const statement = `Every count, the day it is certified ${tag}`;
      await section.getByLabel('statement').fill(statement);
      await section.getByRole('button', { name: 'stand' }).click();
      await waitFor(a.page, new RegExp(`You stand for Speaker of the ${word} House\\. Your statement is on the record\\.`));
      await expect(section).toContainText(`${aHandle}: “${statement}”`, { ignoreCase: true });
      await runCommand(b.page, `election stand ${arg} "Steady hands."`);
      await waitFor(b.page, new RegExp(`You stand for Speaker of the ${word} House\\.`));
      await section.getByRole('button', { name: 'close' }).click();
      await waitFor(a.page, new RegExp(`You support closing nominations for Speaker of the ${word} House\\.`));
      await runCommand(b.page, `election close ${arg}`);
      await waitFor(b.page, new RegExp(`You support closing nominations for Speaker of the ${word} House\\.`));
      await post('/auth/test-clock', { advance: '40 minutes' });
      await post('/auth/test-clock', { advance: '1 hour' });
      // A read reconciles: the vote opens, and the screen is told.
      await runCommand(a.page, `election ${arg}`);
      const ballot = a.page.getByTestId(`ballot-${word}`);
      await expect(ballot).toBeVisible();
      await ballot.locator('[data-candidate]').first().click();
      await ballot.getByRole('button', { name: 'vote' }).click();
      await waitFor(a.page, /Your ballot: 1\. \S+/);
      // ⭐ W8b: the screen reads the ballot back to its voter alone (owner, 2026-12-11).
      await expect(a.page.getByTestId(`your-ballot-${word}`)).toHaveText(/^Your ballot: 1\. \S+/, { timeout: 30_000 });
      for (const h of [aHandle, bHandle]) await stage(h, stock, null);

      // 6 — a law's board and the room, from the rail.
      const rail = a.page.getByTestId('govern-rail');
      await rail.locator('[data-govern="/compact/legislature/floor/votes-act"]').click();
      await expect(a.page.getByTestId('govern-subject')).toHaveAttribute('data-subject', '/compact/legislature/floor/votes-act');
      await expect(a.page.getByTestId('subject-header')).toContainText('The Votes Act');
      await rail.locator('[data-govern="/compact/legislature/capital"]').click();
      await expect(a.page.getByTestId('govern-subject')).toHaveAttribute('data-subject', '/compact/legislature/capital');
      await expect(a.page.getByTestId('view-chooser').getByRole('button', { name: '#/compact/legislature/capital' })).toBeVisible({ timeout: 90_000 });

      // 7 — `subject make` then `forum on`, from the chat mode.
      await runCommand(a.page, 'cockpit mode chat');
      await expect(a.page.getByTestId('subject-rail')).toBeVisible({ timeout: 90_000 });
      // The terminal still shows the room's channel (step 6); a reply shows in the whole view.
      await a.page.getByTestId('view-All').click();
      await runCommand(a.page, `subject make walk-${tag}`);
      const made = await waitFor(a.page, new RegExp(`Made (/home/\\S+/walk-${tag})`));
      await runCommand(a.page, `forum on ${made[1]}`);
      await expect(a.page.getByTestId('subject-rail').locator(`[data-subject="${made[1]}"]`)).toBeVisible({ timeout: 90_000 });
      await runCommand(a.page, 'cockpit mode govern');

      // 8 — the front page's Fund row: the Capital House's capital and members.
      await stage(aHandle, 'capital', 1000);
      const visitor = await browser.newContext({ ...DESKTOP, storageState: { cookies: [], origins: [] } });
      try {
        const front = await visitor.newPage();
        await front.goto('/');
        await expect(front.getByText(/The Capital House — [\d,]+ capital · [\d,]+ members?/)).toBeVisible({ timeout: 90_000 });
      } finally {
        await visitor.close();
      }

      // 9 — the phone: the stage alone, the rail as a menu, a bill full screen.
      const phone = await enterWorld(browser, a.state, {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      try {
        const p = phone.page;
        await expect(p.getByTestId('phone-shell')).toHaveAttribute('data-phone-mode', 'govern', { timeout: 90_000 });
        await expect(p.getByTestId('mode-tab-govern')).toHaveAttribute('aria-current', 'page');
        await p.getByTestId('govern-menu').click();
        await p.getByTestId('govern-rail').locator('[data-govern="docket"]').click();
        await expect(p.getByTestId('govern-rail')).toHaveCount(0);
        const row = p.getByTestId('docket-floor').locator(`[data-bill="${n}"]`);
        await expect(row).toContainText(title, { timeout: 90_000 });
        await row.getByText(title).click();
        const sheet = p.getByTestId('bill-sheet');
        await expect(sheet.getByTestId('bill-head')).toContainText(title, { timeout: 90_000 });
        const box = await sheet.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(389);
        await sheet.getByTestId('bill-panel-close').click();
        await expect(p.getByTestId('bill-sheet')).toHaveCount(0);
      } finally {
        await phone.context.close();
      }

      // 10 — the rail lists your bodies (bodies W13). The Clerk of the
      // Courts, the guild's caretaker until its first election, admits A.
      const clerk = await mintSession({ handle: uniqueHandle('fw-k'), withCharacter: true, startLocation: PLAZA, offices: ['clerk-of-the-courts'] });
      const k = await enterWorld(browser, clerk.state, DESKTOP);
      try {
        // `house appoint` reaches whoever is nearby and introduced (hiring's lesson): A introduces first.
        await runCommand(a.page, 'introduce');
        await runCommand(k.page, `house appoint ${aHandle} to member at /guild/moderators`);
        await waitFor(k.page, /is now a member of the Moderators' Guild/);
      } finally {
        await k.context.close();
      }
      // The list is current at a re-opened page (D157's caveat): leave Govern and come back.
      await runCommand(a.page, 'cockpit mode chat');
      await expect(a.page.getByTestId('govern-rail')).toHaveCount(0, { timeout: 90_000 });
      await runCommand(a.page, 'cockpit mode govern');
      const aRail = a.page.getByTestId('govern-rail');
      const bodies = aRail.locator('[data-govern="body"]');
      await expect(bodies).toHaveCount(2, { timeout: 90_000 });
      await expect(bodies.nth(0)).toHaveAttribute('data-body', '/compact/legislature');
      await expect(bodies.nth(1)).toHaveAttribute('data-body', '/guild/moderators');
      await expect(bodies.nth(1)).toContainText("Moderators' Guild");
      // The Compact's seats are Speakers; the guild's, its own title.
      await expect(aRail.locator('[data-govern="elections"]')).toContainText('Speakers', { timeout: 90_000 });
      await bodies.nth(1).click();
      await expect(aRail.locator('[data-govern="elections"]')).toContainText('Guild Master', { timeout: 90_000 });
      await expect(aRail.locator('[data-govern="docket"]')).toContainText('bill --in /guild/moderators');
      await expect(a.page.getByTestId('govern-docket')).toContainText('Seeking a second', { timeout: 90_000 });
      await expect(a.page.getByTestId('govern-docket')).not.toContainText('Awaiting the');
      await aRail.locator('[data-govern="elections"]').click();
      await expect(a.page.getByTestId('govern-elections')).toContainText("Guild Master of the Moderators' Guild", { timeout: 90_000 });
      // B is on no other body's roll: the Compact's rail as it was.
      await runCommand(b.page, 'cockpit mode chat');
      await expect(b.page.getByTestId('govern-rail')).toHaveCount(0, { timeout: 90_000 });
      await runCommand(b.page, 'cockpit mode govern');
      await expect(b.page.getByTestId('govern-rail').locator('[data-govern="elections"]')).toContainText('Speakers', { timeout: 90_000 });
      await expect(b.page.getByTestId('govern-rail').locator('[data-govern="body"]')).toHaveCount(0);
    } finally {
      for (const [key, , shipped] of SHORT) await runCommand(founder.page, `config ${key} ${shipped}`).catch(() => undefined);
      for (const h of [aHandle, bHandle]) {
        for (const stock of ['capital', 'labor', 'consumer'] as const) await stage(h, stock, null).catch(() => undefined);
      }
      for (const s of [a, b, founder]) await s.close().catch(() => undefined);
    }
  });
});
