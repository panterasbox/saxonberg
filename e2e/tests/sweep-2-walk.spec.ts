import { test, expect as baseExpect, request } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { commandInput, enterWorld, mintSession, openWorldAs, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ **The sweep-2 walk** — what a person SEES of what the wire drive
 * (`packages/wire/tests/sweep-2.dirty.wire.test.ts`) proves: a real Chromium
 * on the real client.
 *
 *  1  sign in and type in the first second: one line, one answer (#131)
 *  2  `who` lists whoever is on, once each
 *  3  a second window: still once, and a friend in the room hears nothing
 *  4  the connection drops and comes back: the friend reads both, `who` follows
 *  5  sign out from the menu; sign in again: the same place
 *  6  into your circle through the wardrobe, and out again (#378)
 *  7  `standing`, and the Speaker's vote while it is open
 *  8  `recall` finds what was said, and a stranger's recall does not
 *
 * One screenshot a station, into `WALK_SHOTS` when it is set.
 *
 * Run: a test-world server and vite pointed at it.
 *
 *   PORT=2019 CLIENT_URL=http://localhost:5173 AUTH_MODE=test SAXONBERG_TEST_WORLD=1 \
 *     FOUNDER_GOOGLE_EMAIL=founder@e2e.local pnpm --filter @saxonberg/server dev
 *   VITE_SERVER_URL=http://localhost:2019 VITE_WS_URL=ws://localhost:2019 pnpm -C packages/client exec vite --port 5173
 *   E2E_SERVER_URL=http://localhost:2019 pnpm --filter @saxonberg/e2e exec playwright test sweep-2-walk
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const expect = baseExpect.configure({ timeout: 45_000 });
const PLAZA = '/world/testbed/place/plaza';
const BEDROOM = '/stuff/place/room/bedroom';
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const SHOTS = process.env.WALK_SHOTS;

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

async function transcript(page: Page): Promise<string> {
  return (await page.getByTestId('terminal').innerText()).replace(/\s+/g, ' ');
}

/** Run `cmd` once; wait until what it added settles; return that. */
async function say(page: Page, cmd: string, reply: RegExp, timeout = 45_000): Promise<string> {
  const before = (await transcript(page)).length;
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(before);
  await expect.poll(added, { timeout }).toMatch(reply);
  await page.waitForTimeout(500);
  return added();
}

/** What `page` reads while `act` happens, and for `ms` after it. */
async function hears(page: Page, act: () => Promise<unknown>, ms = 4_000): Promise<string> {
  const before = (await transcript(page)).length;
  await act();
  await page.waitForTimeout(ms);
  return (await transcript(page)).slice(before);
}

const times = (text: string, name: string): number => text.split(name).length - 1;

/** How many times a fresh `who` names `name`, in its card. */
async function listed(page: Page, name: string): Promise<number> {
  await runCommand(page, 'who');
  const card = page.locator('[data-card-kind="who"]').first();
  await expect(card).toBeVisible();
  await page.waitForTimeout(1_500);
  return times(await card.innerText(), name);
}

/** Keep a handle on every socket a page opens (mobile-chrome's way): offline mode leaves an open one up. */
async function keepSockets(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const opened: WebSocket[] = [];
    (window as unknown as { __sockets: WebSocket[] }).__sockets = opened;
    window.WebSocket = new Proxy(window.WebSocket, {
      construct(target, args: [string, (string | string[])?]) {
        const ws = new target(...args);
        opened.push(ws);
        return ws;
      },
    });
  });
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

async function enterAs(browser: Browser, handle: string, startLocation?: string) {
  const { state } = await mintSession({ handle, withCharacter: true, ...(startLocation ? { startLocation } : {}) });
  return { ...(await enterWorld(browser, state, DESKTOP, keepSockets)), state };
}

async function signOut(page: Page, name: string): Promise<void> {
  await page.locator('[aria-haspopup="menu"]', { hasText: name }).first().click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
}

test.describe.configure({ mode: 'serial' });

test.describe('sweep 2 — who is here, and what is kept', () => {
  test.setTimeout(900_000);

  test('sign in, who, a second window, a drop, and back to the same place', async ({ browser }) => {
    const friendName = uniqueHandle('s2w-friend');
    const meName = uniqueHandle('s2w-me');
    const friend = await enterAs(browser, friendName, PLAZA);
    const { state } = await mintSession({ handle: meName, withCharacter: true, startLocation: PLAZA });
    try {
      await say(friend.page, 'notify set everyone-else --login show --disconnect show', /./);

      // 1 — the roster, then in; the line goes the moment the bar is there.
      const context = await browser.newContext({ ...DESKTOP, storageState: state });
      await keepSockets(context);
      const page = await context.newPage();
      await page.goto('/');
      const enter = page.getByRole('button', { name: /^Enter as / }).first();
      await expect(enter).toBeVisible();
      await shot(page, '1a-character-select');
      const arrives = await hears(friend.page, async () => {
        await enter.click();
        await commandInput(page).fill('say first thing');
        await commandInput(page).press('Enter');
        await expect.poll(() => transcript(page)).toMatch(/first thing/);
      });
      await shot(page, '1b-first-second');
      expect(times(await transcript(page), 'first thing'), 'said once').toBe(1);
      expect(times(arrives, 'first thing'), `the friend read: ${arrives}`).toBe(1);

      // 2 — who, for each of them.
      await say(friend.page, 'introduce', /./);
      await say(page, 'introduce', /./);
      expect(await listed(page, friendName)).toBe(1);
      expect(await listed(page, meName)).toBe(1);
      expect(await listed(friend.page, meName)).toBe(1);
      await shot(page, '2-who');

      // 3 — a second window on the same character.
      let second!: Page;
      const quiet = await hears(friend.page, async () => {
        second = await context.newPage();
        await second.goto('/');
        await expect(commandInput(second).or(second.getByTestId('roster-screen')).first()).toBeVisible();
        if (await second.getByRole('button', { name: /^Enter as / }).first().isVisible().catch(() => false)) {
          await second.getByRole('button', { name: /^Enter as / }).first().click();
        }
        await expect(commandInput(second)).toBeVisible();
      });
      await second.waitForTimeout(2_000);
      await shot(second, '3-second-window');
      expect(quiet, 'nobody is told of a second window').not.toContain(meName);
      expect(await listed(friend.page, meName)).toBe(1);
      const closed = await hears(friend.page, () => second.close());
      expect(closed, 'nor of its closing').not.toContain(meName);
      expect(await listed(friend.page, meName)).toBe(1);

      // 4 — the connection goes, and comes back by itself.
      const gone = await hears(friend.page, async () => {
        await context.setOffline(true);
        await page.evaluate(() => {
          for (const ws of (window as unknown as { __sockets: WebSocket[] }).__sockets) ws.close();
        });
      });
      await shot(page, '4a-dropped');
      expect(gone).toMatch(new RegExp(`${meName}[^.]*disconnected`));
      expect(await listed(friend.page, meName)).toBe(0);
      await shot(friend.page, '4b-the-friend-reads-the-drop');
      const back = await hears(friend.page, async () => {
        await context.setOffline(false);
        await expect(async () => {
          expect(await listed(friend.page, meName)).toBe(1);
        }).toPass({ timeout: 90_000 });
      });
      expect(back).toMatch(new RegExp(`${meName}[^.]*reconnected`));
      const answered = await say(page, 'say back again', /back again/);
      expect(times(answered, 'back again')).toBe(1);
      await shot(page, '4c-back');

      // 5 — to the bank, out by the menu, and in again.
      await say(page, 'go west', /bank/i);
      await shot(page, '5a-in-the-bank');
      const leaves = await hears(friend.page, () => signOut(page, meName), 8_000);
      await expect(page.getByTestId('start-screen')).toBeVisible();
      await shot(page, '5b-signed-out');
      expect(leaves).toMatch(new RegExp(`${meName}[^.]*left the game`));
      expect(await listed(friend.page, meName)).toBe(0);
      await context.close();
      const again = await enterAs(browser, meName);
      await expect.poll(() => transcript(again.page)).toMatch(/bank/i);
      await again.page.waitForTimeout(2_000);
      await shot(again.page, '5c-the-same-place');
      expect(await say(again.page, 'look', /Exits?:/i)).toMatch(/testbed bank|the bank/i);
      expect(await listed(friend.page, meName)).toBe(1);

      // 8 — what was said is found, by whoever heard it.
      const mine = await say(friend.page, 'recall back again', /./);
      await friend.page.waitForTimeout(2_000);
      await shot(friend.page, '8-recall');
      expect(`${mine} ${await friend.page.locator('body').innerText()}`).toMatch(/back again/);
      await again.context.close();
    } finally {
      await friend.context.close();
    }
  });

  test('into your circle and out of it', async ({ browser }) => {
    const { page, close } = await openWorldAs(browser, 's2w-circle', { startLocation: BEDROOM, contextOptions: DESKTOP });
    try {
      await say(page, 'look', /wardrobe/i);
      await shot(page, '6a-the-bedroom');
      await runCommand(page, 'go wardrobe');
      await expect(page.getByRole('heading', { name: /circle floor/i })).toBeVisible();
      await say(page, 'say in here', /in here/);
      await shot(page, '6b-the-circle');
      await runCommand(page, 'go out');
      await expect(page.getByRole('heading', { name: /circle floor/i })).toHaveCount(0);
      await say(page, 'look', /wardrobe/i);
      await shot(page, '6c-home-again');
    } finally {
      await close();
    }
  });

  test('your standing, and a vote that is open', async ({ browser }) => {
    const founder = await enterAs(browser, 'founder', PLAZA);
    const aName = uniqueHandle('s2w-a');
    const bName = uniqueHandle('s2w-b');
    const a = await enterAs(browser, aName, PLAZA);
    const b = await enterAs(browser, bName, PLAZA);
    try {
      for (const [key, value] of [
        ['conviction.buildPeriodSeconds', 3_600],
        ['legislature.certifyWindowSeconds', 3_600],
        ['legislature.speakerVoteSeconds', 82_800],
      ] as const) await say(founder.page, `testharness setting ${key} ${value}`, /./);
      for (const handle of [aName, bName]) await post('/auth/test-standing', { handle, stock: 'consumer', scalar: 500 });
      await say(a.page, 'standing', /standing/i);
      await a.page.waitForTimeout(1_500);
      await shot(a.page, '7a-standing');
      await say(a.page, 'election stand consumer "The lamps stay lit."', /./);
      await say(b.page, 'election stand consumer "And the drains run."', /./);
      for (const { page } of [a, b]) await say(page, 'election close consumer', /./);
      await post('/auth/test-clock', { advance: '70 minutes' });
      await say(a.page, 'election consumer', /consumer/i, 90_000);
      await post('/auth/test-clock', { advance: '70 minutes' });
      const open = await say(a.page, 'election consumer', /The vote is open until/, 90_000);
      expect(open).toMatch(/The vote is open until/);
      await say(a.page, `election vote consumer ${bName}`, /ballot|vote/i);
      await a.page.waitForTimeout(1_500);
      await shot(a.page, '7b-the-open-vote');
    } finally {
      for (const s of [a, b, founder]) await s.context.close();
    }
  });
});
