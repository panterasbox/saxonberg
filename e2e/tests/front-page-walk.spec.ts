import { test, expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { answerAge, commandInput, enterWorld, mintSession, openWorldAs, routeSignIn, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ The front-page walk — the requirements' browser steps (front-page plan
 * W8): a real Chromium on the real client. The wire drive
 * (`front-page.dirty.wire.test.ts`) proves the facts; this proves what a
 * visitor SEES of them. Run on a FRESH world (`reset:db`): the first test
 * needs nobody connected.
 *
 *   1   the launch page: the masthead *Acting Prime Minister*, *What is
 *       Saxonberg?*, Make / Fund / Play under their houses, Coming up, the
 *       footer's **Terms of use** and **Privacy**; no hiring hall, no
 *       offline tile, no *capital · members* line
 *   2   nobody connected: *Next broadcast Sat, … 10 a.m. PST*; a second
 *       browser signs in: *1 person inside right now*
 *   3   Terms of use and Privacy: each renders, the terms with the alpha
 *       sentence; *Back* returns
 *   4   *Look around as a guest* → the age question in place
 *   5   twelve: the refusal, no way back; no request left the page and the
 *       count did not move; a reload: the refusal again
 *   6   born this month 13 years ago: refused; last month: proceeds
 *   7   *Continue with Google*, 13+: the provider in a popup, the page never
 *       leaves; the account is marked; signed out and in again: no question
 *   14  *Apply inside*, signed out: the panel; after sign-in and arrival the
 *       guild's ad
 *   20  no notices: the block absent and Coming up full width; the Office
 *       posts one: its headline heads the block and opens its own page,
 *       signed out
 *   21  Coming up: the broadcast's Saturday 10 a.m. row and *To be set ·
 *       Elections for the Speakers of all three houses. Every seat is vacant.*
 *   26  the Govern screen's vote date in the READER's zone (New York vs Tokyo)
 *   31  phone width, offline: masthead → sign-in → Make / Fund / Play → the
 *       news and Coming up; live: the player, then sign-in; desktop: the
 *       panel stays in view while the houses scroll past
 *   32  the drawn states, captured (`FRONT_WALK_SHOTS=<dir>`): launch,
 *       quiet, busy, phone launch, phone busy
 *
 * Elsewhere: 8 (the older account) is the wire drive's step C — the browser
 * half is `StartScreen.front.test.tsx`'s age-question states; 22 (the popup
 * while the broadcast plays) is `stream-arrival-walk` step 5, its server
 * half the wire drive's step G.
 *
 * Run: a test-world server on this worktree's port and vite pointed at it —
 *
 *   AUTH_MODE=test SAXONBERG_TEST_WORLD=1 … server on :<port>
 *   VITE_SERVER_URL=http://localhost:<port> VITE_WS_URL=ws://localhost:<port> vite --port <client>
 *   E2E_SERVER_URL=… E2E_CLIENT_URL=… pnpm --filter @saxonberg/e2e exec playwright test front-page-walk --workers 1
 */

const CLIENT_URL = process.env.E2E_CLIENT_URL ?? 'http://localhost:5173';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const SHOTS = process.env.FRONT_WALK_SHOTS ?? '';
const EXECUTIVE = '/compact/executive/organization/prime-minister';
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1440, height: 900 } };
const tag = Date.now().toString(36);

/** A signed-out visitor's page, Google reading as configured (its real button is the one clicked). */
async function visitor(browser: Browser, opts: Parameters<Browser['newContext']>[0] = {}): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, timezoneId: 'America/Los_Angeles', ...DESK, ...opts });
  await ctx.route('**/auth/status', async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as Record<string, unknown>;
    const providers = Array.isArray(body.providers) ? (body.providers as string[]) : [];
    await route.fulfill({ response: res, json: { ...body, providers: [...new Set([...providers, 'google'])] } });
  });
  const page = await ctx.newPage();
  await page.goto(`${CLIENT_URL}/`);
  await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
  return { ctx, page };
}

type FrontPage = {
  inside?: number;
  events?: Array<{ headline: string }>;
  play?: {
    goods: Array<{ words: string; buyer: string; pay: number }>;
    gigs: Array<{ words: string; house: string; pay: string }>;
    total: number;
  };
};

async function front(): Promise<FrontPage> {
  return (await (await fetch(`${SERVER_URL}/auth/test-front?now=${Date.now()}`)).json()) as { inside?: number };
}

const y = async (page: Page, id: string): Promise<number> => (await page.getByTestId(id).first().boundingBox())?.y ?? -1;

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** The year and month that make a visitor `years` old this month (`back` months earlier). */
function born(years: number, back = 0): { year: number; month: number } {
  const now = new Date();
  const d = new Date(now.getFullYear() - years, now.getMonth() - back, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

async function giveAge(page: Page, b: { year: number; month: number }): Promise<void> {
  await expect(page.getByTestId('age-question')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('age-year').selectOption(String(b.year));
  await page.getByTestId('age-month').selectOption(String(b.month));
  await page.getByTestId('age-continue').click();
}

test.describe.configure({ mode: 'serial' });

test.describe('the front page — the walk', () => {
  test('1, 2, 3, 20, 21, 31, 32 — the launch page, signed out, offline', async ({ browser }) => {
    test.setTimeout(600_000);
    // The founder's account and character exist (no socket): the seat's default holder has a face.
    await mintSession({ handle: 'founder', withCharacter: true });
    const { ctx, page } = await visitor(browser);
    try {
      // 1 — the launch state.
      await expect(page.getByTestId('masthead-seat')).toHaveText('Acting Prime Minister', { timeout: 30_000 });
      await expect(page.getByRole('heading', { name: 'What is Saxonberg?' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Three ways to contribute' })).toBeVisible();
      for (const id of ['house-make', 'house-fund', 'house-play']) await expect(page.getByTestId(id)).toBeVisible();
      await expect(page.getByTestId('house-make')).toContainText('The Labor House');
      await expect(page.getByTestId('house-fund')).toContainText('The Capital House');
      await expect(page.getByTestId('house-play')).toContainText('The Consumer House');
      // R1 (D81) — Play is goods and gigs, any house: two plain lists, each
      // row naming its house, no one-house heading and no run's line; the
      // link always.
      const play = await front();
      await expect(page.getByTestId('order-inside')).toHaveText('Take an order inside');
      await expect(page.getByTestId('house-play')).not.toContainText('is buying supplies');
      await expect(page.getByTestId('house-play')).not.toContainText('Pick them up on Market Street');
      await expect(page.getByTestId('play-good')).toHaveCount(play.play?.goods.length ?? 0);
      for (const [i, g] of (play.play?.goods ?? []).entries()) {
        await expect(page.getByTestId('play-good').nth(i)).toHaveText(`${g.words} ${g.buyer}${g.pay}z`);
      }
      await expect(page.getByTestId('play-gig')).toHaveCount(play.play?.gigs.length ?? 0);
      // D82: the bar's seats are all held — no bartender or cleaner gig.
      await expect(page.getByTestId('play-gig').filter({ hasText: /Bartender.*Dave's Bar|Cleaner.*Dave's Bar/ })).toHaveCount(0);
      // ⭐ D83: while the bar has goods to fetch, its ONE courier run leads the
      // gigs, as posted — never one line per good.
      if ((play.play?.goods ?? []).some((g) => g.buyer === "Dave's Bar")) {
        await expect(page.getByTestId('play-gig').first()).toHaveText(
          "Courier: whatever needs stocking, from Market Street Dave's Bar3z",
        );
        await expect(page.getByTestId('play-gig').filter({ hasText: /^Courier:/ })).toHaveCount(1);
      }
      for (const [i, g] of (play.play?.gigs ?? []).entries()) {
        await expect(page.getByTestId('play-gig').nth(i)).toHaveText(`${g.words} ${g.house}${g.pay}`);
      }
      if ((play.play?.goods.length ?? 0) > 0) await expect(page.getByTestId('play-unit')).toHaveText('Pays (zorkmids)');
      // 13 — each role's duty, the seat's own authored phrase (the owner, 2026-12-24).
      const roles = page.getByTestId('make-role');
      await expect(roles).toHaveCount(3);
      await expect(roles.nth(0)).toContainText('Constable keeps the peace, for the Constabulary');
      await expect(roles.nth(1)).toContainText('Moderator keeps the channels, for the Saxonberg Post');
      await expect(roles.nth(2)).toContainText('Floor deputy keeps order on the floor, for the Sergeant at Arms');
      // 16 — nothing booked: the current month's estimate. The shipped journal
      // estimates December 2026 alone, so another month shows no costs row.
      const now = new Date();
      if (now.getUTCFullYear() === 2026 && now.getUTCMonth() === 11) {
        await expect(page.getByTestId('fund-costs')).toContainText("December's running costs");
        await expect(page.getByTestId('fund-costs')).toContainText('estimated');
        await expect(page.getByTestId('fund-costs')).toContainText('$0 of about $244');
      } else {
        await expect(page.getByTestId('fund-costs')).toHaveCount(0);
      }
      await expect(page.getByTestId('coming-up')).toBeVisible();
      await expect(page.getByTestId('footer-terms')).toHaveText('Terms of use');
      await expect(page.getByTestId('footer-privacy')).toHaveText('Privacy');
      for (const gone of ['hiring', 'show-band', 'show-tile', 'show-offline', 'chambers']) await expect(page.getByTestId(gone)).toHaveCount(0);
      const text = await page.locator('main').innerText();
      expect(text).not.toMatch(/capital · \d+ members|the world is yours to wander|are kept|Ratification|\b1\.0\b|unpaid/);

      // 2 — nobody connected: the next broadcast in the count's place.
      expect((await front()).inside).toBe(0);
      await expect(page.getByTestId('next-broadcast')).toHaveText(/^Next broadcast Sat, [A-Z][a-z]{2} \d{1,2}, 10 a\.m\. P[SD]T$/);
      // 20 — no notices: the block is absent and Coming up takes the full width.
      await expect(page.getByTestId('latest')).toHaveCount(0);
      // 21 — Coming up: the broadcast's Saturday, and the Speakers' undated row.
      const rows = page.getByTestId('coming-up-row');
      await expect(rows.filter({ hasText: 'The weekly broadcast from the Acting PM' })).toHaveCount(1);
      await expect(rows.filter({ hasText: 'The weekly broadcast from the Acting PM' })).toContainText(/Sat, [A-Z][a-z]{2} \d{1,2}/);
      await expect(rows.filter({ hasText: 'The weekly broadcast from the Acting PM' })).toContainText('10 a.m. PST');
      await expect(rows.last()).toContainText('To be set');
      await expect(rows.last()).toContainText('Elections for the Speakers of all three houses. Every seat is vacant.');
      await shot(page, 'launch');
      await shot(page, 'quiet');

      // 31 — desktop: the sign-in panel stays in view while the houses scroll past.
      await page.getByTestId('house-play').scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 600);
      await expect(page.getByTestId('sign-in-panel')).toBeInViewport();

      // 2 — a second browser signs in: within the refresh, *1 person inside right now*.
      const other = await openWorldAs(browser, 'fp-walk-one');
      try {
        await expect(page.getByTestId('people-inside')).toHaveText('1 person inside right now', { timeout: 90_000 });
        await shot(page, 'busy');
      } finally {
        await other.close();
      }

      // 3 — the two policies, and back.
      await page.getByTestId('footer-terms').click();
      await expect(page.getByTestId('policy-terms')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('policy-body')).toContainText('Nothing in alpha is promised to carry over to beta.');
      await page.getByTestId('policy-back').click();
      await expect(page.getByTestId('house-make')).toBeVisible({ timeout: 30_000 });
      await page.getByTestId('footer-privacy').click();
      await expect(page.getByTestId('policy-privacy')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('policy-body')).not.toBeEmpty();
      await page.getByTestId('policy-back').click();
      await expect(page.getByTestId('house-make')).toBeVisible({ timeout: 30_000 });
    } finally {
      await ctx.close();
    }

    // 31 — phone width, offline: masthead, sign-in, the houses, then the news and Coming up.
    const phone = await visitor(browser, PHONE);
    try {
      const p = phone.page;
      await expect(p.getByTestId('house-play')).toBeVisible({ timeout: 30_000 });
      const order = ['masthead', 'sign-in-panel', 'house-make', 'house-fund', 'house-play', 'coming-up'];
      const ys = [];
      for (const id of order) ys.push(await y(p, id));
      expect(ys, order.join(' < ')).toEqual([...ys].sort((a, b) => a - b));
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(p, 'phone-launch');
    } finally {
      await phone.ctx.close();
    }
  });

  test('4, 5, 6 — the age question in place; under 13 refused for good; this month 13 years ago refused', async ({ browser }) => {
    test.setTimeout(300_000);
    // 4 — a guest press: the panel becomes the age question in place.
    const { ctx, page } = await visitor(browser);
    try {
      const before = (await front()).inside;
      const sent: string[] = [];
      page.on('request', (r) => {
        if (r.url().startsWith(SERVER_URL) && !/\/api\/front|\/auth\/status|\/api\/press/.test(r.url())) sent.push(r.url());
      });
      await page.getByTestId('guest-button').click();
      await expect(page.getByTestId('sign-in-panel').getByTestId('age-question')).toBeVisible();
      await expect(page.getByTestId('age-question')).toContainText('What year were you born?');
      await expect(page.getByTestId('age-question')).toContainText('We keep only whether you are 13 or older.');
      // 5 — twelve: the refusal, and no way back.
      await giveAge(page, born(12));
      await expect(page.getByTestId('age-refusal')).toHaveText('Sorry — you need to be 13 or older to play Saxonberg.');
      await expect(page.getByTestId('age-question')).toHaveCount(0);
      await expect(page.getByTestId('guest-button')).toHaveCount(0);
      // ⭐ B2: no request left the page and the count did not move.
      await page.waitForTimeout(2_000);
      expect(sent, sent.join('\n')).toEqual([]);
      expect((await front()).inside).toBe(before);
      // A reload: the refusal again.
      await page.reload();
      await expect(page.getByTestId('age-refusal')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('guest-button')).toHaveCount(0);
      // ⭐ A shared computer (D86): the sign-in stays under the refusal. A new
      // person is refused unasked; an account that has answered goes in.
      const parent = uniqueHandle('fp-walk-parent');
      await mintSession({ handle: parent });
      await routeSignIn(ctx, 'google', uniqueHandle('fp-walk-child'), SERVER_URL);
      const refused = page.waitForEvent('popup');
      await page.getByTestId('provider-google').click();
      await (await refused).waitForEvent('close', { timeout: 60_000 });
      await page.waitForTimeout(1_000);
      await expect(page.getByTestId('age-refusal')).toBeVisible();
      await expect(page.getByTestId('age-question')).toHaveCount(0);
      await ctx.unrouteAll();
      await routeSignIn(ctx, 'google', parent, SERVER_URL);
      const enters = page.waitForEvent('popup');
      await page.getByTestId('provider-google').click();
      await (await enters).waitForEvent('close', { timeout: 60_000 });
      await expect(page.getByTestId('chargen-stage').or(page.getByTestId('roster-screen')).first()).toBeVisible({ timeout: 60_000 });
    } finally {
      await ctx.close();
    }
    // 6 — born this month 13 years ago: refused (until the month ends).
    const thisMonth = await visitor(browser);
    try {
      await thisMonth.page.getByTestId('guest-button').click();
      await giveAge(thisMonth.page, born(13));
      await expect(thisMonth.page.getByTestId('age-refusal')).toBeVisible();
    } finally {
      await thisMonth.ctx.close();
    }
    // …born last month 13 years ago: proceeds (a guest enters).
    const lastMonth = await visitor(browser);
    try {
      await lastMonth.page.getByTestId('guest-button').click();
      await giveAge(lastMonth.page, born(13, 1));
      await expect(lastMonth.page.getByTestId('age-refusal')).toHaveCount(0);
      await expect(lastMonth.page.getByTestId('start-screen')).toHaveCount(0, { timeout: 60_000 });
    } finally {
      await lastMonth.ctx.close();
    }
  });

  test('7 — Continue with Google signs in first; a new person is asked once; the account marked; no question again, on any device', async ({ browser }) => {
    test.setTimeout(300_000);
    const { ctx, page } = await visitor(browser);
    try {
      const handle = uniqueHandle('fp-walk-new');
      await routeSignIn(ctx, 'google', handle, SERVER_URL);
      const leftAt = page.url();
      // Sign in first (D85): the popup comes back with no account made…
      const first = page.waitForEvent('popup');
      await page.getByTestId('provider-google').click();
      await expect(page.getByTestId('age-question')).toHaveCount(0);
      await (await first).waitForEvent('close', { timeout: 60_000 });
      // …the question, once, and the sign-in runs again and makes it.
      const popup = page.waitForEvent('popup');
      await answerAge(page);
      await (await popup).waitForEvent('close', { timeout: 60_000 });
      // The page never left: the new account creates a character in place.
      expect(page.url().split('?')[0]).toBe(leftAt.split('?')[0]);
      await expect(page.getByTestId('chargen-stage').or(page.getByTestId('roster-screen')).first()).toBeVisible({ timeout: 60_000 });
      const status = (await (await page.request.get(`${SERVER_URL}/auth/status`)).json()) as { ageAsked?: boolean };
      expect(status.ageAsked, 'the new account is marked 13 or older').toBe(true);
      // Signed out and in again: no question.
      await page.request.post(`${SERVER_URL}/auth/logout`);
      await page.goto(`${CLIENT_URL}/`);
      await expect(page.getByTestId('start-screen')).toBeVisible({ timeout: 30_000 });
      const again = page.waitForEvent('popup');
      await page.getByTestId('provider-google').click();
      await expect(page.getByTestId('age-question')).toHaveCount(0);
      await (await again).waitForEvent('close', { timeout: 60_000 });
      await expect(page.getByTestId('chargen-stage').or(page.getByTestId('roster-screen')).first()).toBeVisible({ timeout: 60_000 });
      // ⭐ Another device: this browser has never answered, and the account has.
      const other = await visitor(browser);
      try {
        await routeSignIn(other.ctx, 'google', handle, SERVER_URL);
        const there = other.page.waitForEvent('popup');
        await other.page.getByTestId('provider-google').click();
        await (await there).waitForEvent('close', { timeout: 60_000 });
        await expect(other.page.getByTestId('chargen-stage').or(other.page.getByTestId('roster-screen')).first()).toBeVisible({ timeout: 60_000 });
        await expect(other.page.getByTestId('age-question')).toHaveCount(0);
      } finally {
        await other.ctx.close();
      }
    } finally {
      await ctx.close();
    }
  });

  test('14 — Apply inside, signed out: the sign-in panel; after sign-in and arrival, the guild\'s ad', async ({ browser }) => {
    test.setTimeout(300_000);
    const handle = uniqueHandle('fp-walk-apply');
    await mintSession({ handle, withCharacter: true });
    const { ctx, page } = await visitor(browser);
    try {
      await routeSignIn(ctx, 'google', handle, SERVER_URL);
      await page.getByTestId('apply-inside').click();
      await expect(page.getByTestId('sign-in-panel')).toBeInViewport();
      const popup = page.waitForEvent('popup');
      // An account that has answered: straight in, never asked (D85).
      await page.getByTestId('provider-google').click();
      await (await popup).waitForEvent('close', { timeout: 60_000 });
      await expect(async () => {
        if (await commandInput(page).isVisible().catch(() => false)) return;
        await page.getByRole('button', { name: /^Enter as / }).first().click().catch(() => {});
        await expect(commandInput(page)).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 60_000 });
      await expect(page.getByTestId('terminal')).toContainText("Moderators' Guild — posted by the Moderators' Guild", { timeout: 30_000 });
    } finally {
      await ctx.close();
    }
  });

  test('20 — the Office posts a notice: it heads the block and opens its own page, signed out', async ({ browser }) => {
    test.setTimeout(300_000);
    const headline = `Walk notes ${tag}`;
    const body = 'What changed this week, in full.';
    // An established account: automod slows a first-hour account's posts.
    const penSession = await mintSession({ handle: uniqueHandle('fp-walk-pen'), withCharacter: true, offices: ['prime-minister'], accountAgeS: 30 * 86_400 });
    const pen = await enterWorld(browser, penSession.state);
    try {
      await runCommand(pen.page, `house appoint me to communications-director at ${EXECUTIVE}`);
      await runCommand(pen.page, `press post "${headline}" --body "${body}" --kind changelog --as ${EXECUTIVE}`);
      await expect
        .poll(async () => ((await (await fetch(`${SERVER_URL}/api/press/releases?limit=6`)).json()) as Array<{ headline: string }>).map((r) => r.headline), {
          timeout: 30_000,
          message: 'the notice reached the press room',
        })
        .toContain(headline);
    } finally {
      await pen.context.close();
    }
    const { ctx, page } = await visitor(browser);
    try {
      const latest = page.getByTestId('latest');
      await expect(latest).toContainText('From the Office of the Prime Minister', { timeout: 30_000 });
      await expect(latest.getByTestId('notice').first()).toContainText(headline);
      await latest.getByTestId('notice-link').first().click();
      await expect(page.getByTestId('notice-page-headline')).toHaveText(headline, { timeout: 30_000 });
      await expect(page.getByTestId('notice-page')).toContainText('From the Office of the Prime Minister');
      await expect(page.getByTestId('notice-page-body')).toContainText(body);
      await expect(page.getByTestId('notice-back')).toHaveText('Every notice');
    } finally {
      await ctx.close();
    }
  });

  test('26 — the Govern screen dates a vote in the reader\'s own zone', async ({ browser }) => {
    test.setTimeout(600_000);
    const post = (path: string, data: Record<string, unknown>) =>
      fetch(`${SERVER_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const pm = await openWorldAs(browser, 'fp-walk-pm', { offices: ['prime-minister'] });
    const voters: Array<{ page: Page; close: () => Promise<void>; handle: string }> = [];
    try {
      // A world an earlier run of this walk left with the vote open is staged already.
      await expect(async () => {
        await runCommand(pm.page, 'election capital');
        await expect(pm.page.getByTestId('terminal')).toContainText('Capital House', { timeout: 5_000 });
      }).toPass({ timeout: 60_000 });
      if (!(await pm.page.getByTestId('terminal').innerText()).includes('The vote is open until')) {
        for (const line of ['testharness setting conviction.buildPeriodSeconds 3600', 'testharness setting legislature.certifyWindowSeconds 3600']) {
          await runCommand(pm.page, line);
        }
        for (const [prefix, weight] of [['fp-walk-w', 660], ['fp-walk-a', 900], ['fp-walk-b', 300], ['fp-walk-c', 640]] as const) {
          const handle = uniqueHandle(prefix);
          const v = await openWorldAs(browser, prefix, { handle });
          voters.push(v);
          await post('/auth/test-standing', { handle, stock: 'capital', scalar: weight });
        }
        const [w, a, b, c] = voters as [typeof voters[0], typeof voters[0], typeof voters[0], typeof voters[0]];
        const said = async (p: Page, line: string, reply: string): Promise<void> => {
          await runCommand(p, line);
          await expect(p.getByTestId('terminal')).toContainText(reply, { timeout: 30_000 });
        };
        await said(w.page, 'election stand capital "Every count."', 'You stand for Speaker');
        await said(a.page, 'election stand capital "Steady."', 'You stand for Speaker');
        for (const v of [a, b, c]) await said(v.page, 'election close capital', 'You support closing nominations');
        await post('/auth/test-clock', { wall: 40 * 60 });
        await runCommand(pm.page, 'election capital');
        await post('/auth/test-clock', { wall: 60 * 60 });
        await runCommand(pm.page, 'election capital');
        await expect(pm.page.getByTestId('terminal')).toContainText('The vote is open until', { timeout: 30_000 });
      }
      const read = async (timezoneId: string): Promise<string> => {
        const r = await openWorldAs(browser, `fp-walk-${timezoneId.split('/')[1]!.toLowerCase()}`, { contextOptions: { timezoneId } });
        try {
          await runCommand(r.page, 'cockpit mode govern');
          const head = r.page.getByTestId('docket-speakers');
          await expect(head).toContainText('vote open until', { timeout: 90_000 });
          return /vote open until ([^:]+?\d{1,2}:\d\d (AM|PM))/.exec(await head.innerText())?.[1] ?? '';
        } finally {
          await r.close();
        }
      };
      const ny = await read('America/New_York');
      const tokyo = await read('Asia/Tokyo');
      expect(ny).toMatch(/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d (AM|PM)$/);
      expect(tokyo).toMatch(/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d (AM|PM)$/);
      expect(tokyo, 'one instant, two readers, two local times').not.toBe(ny);
    } finally {
      for (const v of voters) await v.close();
      await pm.close();
    }
  });

  test('31 (live) — phone width, on air: the player, then sign-in', async ({ browser }) => {
    test.setTimeout(300_000);
    const program = `fpwalk-${tag}`;
    const caster = await openWorldAs(browser, 'fp-walk-caster', { linked: { twitch: `fpwalk${tag}` } });
    const pm = await openWorldAs(browser, 'fp-walk-pm2', { offices: ['prime-minister'] });
    try {
      for (const line of ['apps install rodney', `program create ${program}`, `program channel ${program} twitch`, `program run ${program}`, 'rodney start', 'rodney live']) {
        await runCommand(caster.page, line);
        await caster.page.waitForTimeout(600);
      }
      await runCommand(pm.page, `config stream.featuredProgram ${program}`);
      await expect
        .poll(async () => ((await (await fetch(`${SERVER_URL}/api/front`)).json()) as { show?: { live: boolean } }).show?.live, { timeout: 60_000 })
        .toBe(true);
      const phone = await visitor(browser, PHONE);
      try {
        await phone.ctx.route(/player\.twitch\.tv|player\.kick\.com|youtube\.com\/embed/, (route) =>
          route.fulfill({ contentType: 'text/html', body: '<html><body>stub</body></html>' }),
        );
        const p = phone.page;
        await expect(p.getByTestId('live-section')).toBeVisible({ timeout: 60_000 });
        await expect(p.getByTestId('live-section')).toContainText('Live now');
        expect(await y(p, 'masthead')).toBeLessThan(await y(p, 'live-section'));
        expect(await y(p, 'live-section')).toBeLessThan(await y(p, 'sign-in-panel'));
        await shot(p, 'phone-busy');
      } finally {
        await phone.ctx.close();
      }
    } finally {
      await runCommand(pm.page, 'config stream.featuredProgram weekly-broadcast').catch(() => undefined);
      await runCommand(caster.page, 'rodney end').catch(() => undefined);
      await caster.close();
      await pm.close();
    }
  });
});
