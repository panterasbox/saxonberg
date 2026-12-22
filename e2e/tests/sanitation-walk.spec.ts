import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The sanitation walk** — what a person sees of the build, in a real
 * Chromium on the real client (the blocking drive,
 * `packages/wire/tests/sanitation.dirty.wire.test.ts`, proves the flows over
 * the wire; this proves a person can read them).
 *
 * 1. **The lounge.** The stairs in the room's look; a need staged (the
 *    walk's one wizard act, as the drive stages it) and the BODY row says
 *    *restroom*; `relieve` → the restroom is downstairs; `down`, the
 *    restroom in its own words; `relieve` → use a stall; `go stall`, `lock
 *    stall`, `relieve` → the flush and *That's better.*; `out`; `wash` with
 *    soap. The BODY row lets go of *restroom*.
 * 2. **A Terminus café.** The door in the room's look; `relieve` → through
 *    that door; `go restroom`, the room of one; `relieve`; `out`.
 * 3. **The general store.** `relieve` → no restroom here, the nearest named,
 *    and the backticked commands that go anyway, as a person sees them.
 *
 * Every line checked is an approved transcript line, word for word.
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const LOUNGE = '/world/lounge/idea/warren';
const CAFE = '/world/terminus/city/market/cafe';
const SHOP_FLOOR = '/world/terminus/city/general-store/shop-floor';

async function transcript(page: Page): Promise<string> {
  return (await page.getByTestId('terminal').innerText()).replace(/[ \t]+/g, ' ');
}

/** Run `cmd`, wait for `reply` in what it added; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp | string, timeout = 30_000): Promise<string> {
  const before = (await transcript(page)).length;
  await runCommand(page, cmd);
  const added = async (): Promise<string> => (await transcript(page)).slice(before);
  if (typeof reply === 'string') await expect.poll(added, { timeout }).toContain(reply);
  else await expect.poll(added, { timeout }).toMatch(reply);
  return added();
}

/** The shelf's BODY row as the player reads it — its value line. */
async function bodyRow(page: Page): Promise<string> {
  const lines = (await page.getByTestId('shelf').innerText()).split('\n').map((l) => l.trim());
  const at = lines.indexOf('BODY');
  return at >= 0 ? (lines[at + 1] ?? '') : '';
}

/** Stage a body's own field through the test seam (the drive's `stage`). */
async function stage(path: string, method: string, ...args: unknown[]): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post('/auth/test-stage', { data: { path, method, args } });
    expect(res.ok(), `stage ${method}: ${await res.text()}`).toBe(true);
  } finally {
    await ctx.dispose();
  }
}

/** The walker's body id, read off `testharness body` (they are a wizard for this one read). */
async function bodyId(page: Page, handle: string): Promise<string> {
  const said = await sayAwaiting(page, `testharness body ${handle}`, /"id":"[^"]+"/);
  return /"id":"([^"]+)"/.exec(said)![1]!;
}

/** A need staged: a bladder near *need to go*, nothing in the bowel. */
async function aNeed(page: Page, handle: string): Promise<void> {
  const id = await bodyId(page, handle);
  await stage(`#${id}`, 'setBladderL', 0.4);
  await stage(`#${id}`, 'setBowelKg', 0);
}

test.describe('sanitation — the walk', () => {
  test.setTimeout(420_000);

  test('the lounge restroom: the stairs, the BODY row, the stall, the flush, the wash', async ({ browser }) => {
    const { page, handle, close } = await openWorldAs(browser, 'san-walk-lounge', {
      startLocation: LOUNGE,
      wizard: true,
      committees: ['/world/lounge'],
    });
    try {
      // The rulebook says how, before anyone needs it.
      await sayAwaiting(page, 'help relieve', /Relieve yourself\.\s+Bare\s+`?relieve`?\s+goes at a toilet in reach/);
      await sayAwaiting(page, 'look', 'Stairs lead down to the restroom.');
      await sayAwaiting(page, 'relieve', "You don't need to go.");
      await aNeed(page, handle);
      // The BODY row carries the word once the body is read again.
      await sayAwaiting(page, 'look me', /\S/);
      await expect.poll(() => bodyRow(page), { timeout: 20_000 }).toMatch(/restroom/);
      await sayAwaiting(page, 'relieve', "There's no restroom here. The restroom is downstairs.");
      await sayAwaiting(
        page,
        'down',
        'The restroom. Three stalls along one wall, two basins under a long mirror, and at the end a squat brass reclaimer humming to itself.',
      );
      await sayAwaiting(page, 'relieve', 'Use a stall.');
      await sayAwaiting(page, 'go stall', 'You step into the stall and close the door.');
      await sayAwaiting(page, 'lock stall', 'You lock the stall.');
      const went = await sayAwaiting(page, 'relieve', "That's better.");
      expect(went).toMatch(/You use the toilet, and flush\. Your urine is (pale|yellow|dark)\./);
      await sayAwaiting(page, 'out', 'You unlock the stall and step out.');
      await sayAwaiting(page, 'wash', 'You step to a washbasin to wash your hands, with soap.');
      await expect.poll(() => bodyRow(page), { timeout: 20_000 }).not.toMatch(/restroom/);
    } finally {
      await close();
    }
  });

  test("a Terminus café's drop-in door: through it, the room of one, out again", async ({ browser }) => {
    const { page, handle, close } = await openWorldAs(browser, 'san-walk-cafe', {
      startLocation: CAFE,
      wizard: true,
      committees: ['/world/terminus'],
    });
    try {
      await sayAwaiting(page, 'look', 'A door marked RESTROOM stands at the back.');
      await aNeed(page, handle);
      await sayAwaiting(page, 'relieve', "The restroom's through that door.");
      // The move's line, then the room's own look (the client looks on arrival).
      const inside = await sayAwaiting(
        page,
        'go restroom',
        'A small, clean restroom: a toilet, a basin under a mirror, a light. The only way is out.',
      );
      expect(inside).toContain('You go into the restroom.');
      await sayAwaiting(page, 'relieve', /You use the toilet, and flush\./);
      await sayAwaiting(page, 'out', 'You come out of the restroom.');
    } finally {
      await close();
    }
  });

  test("the general store: there's no restroom here, the nearest named, and how to go anyway", async ({ browser }) => {
    const { page, handle, close } = await openWorldAs(browser, 'san-walk-store', {
      startLocation: SHOP_FLOOR,
      wizard: true,
      committees: ['/world/terminus'],
    });
    try {
      await aNeed(page, handle);
      const said = await sayAwaiting(
        page,
        'relieve',
        "There's no restroom here. The nearest is the public convenience on the market square.",
      );
      // The way to go anyway, as the approved line gives it (backticks are how every refusal names a command; the
      // client shows them as written).
      await expect
        .poll(async () => (await transcript(page)).slice(-600), { timeout: 10_000 })
        .toContain('`relieve in <vessel>` or `relieve here` goes anyway.');
      expect(said).toContain("There's no restroom here. The nearest is the public convenience on the market square.");
    } finally {
      await close();
    }
  });
});
