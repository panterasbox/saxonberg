import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { openWorldAs, openWorldAsFounder, runCommand } from './helpers';

/**
 * ⭐⭐ **Wearables, walked in a browser** — a person buys shoes in a size,
 * wears them, looks at themselves and at somebody else, orders boots, goes
 * down on a wet yard, times their tea, sets an alarm, reads the Clock and the
 * Calendar on their phone and puts a watch on. The rules are proved by
 * `packages/wire/tests/wearables.dirty.wire.test.ts`; this proves a person can
 * type it and read it.
 *
 * Every station leaves a screenshot in `WEARABLES_WALK_OUT` for a person to
 * judge. Checks are soft: one walk sees every station.
 */

const OUT = process.env.WEARABLES_WALK_OUT ?? 'test-results/wearables-walk';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const BANK = '/world/testbed/building/place/bank';
const COBBLER = '/world/testbed/cobbler/place/shop';
const SETTS = '/world/testbed/place/setts';
const WRISTWATCH = '/world/testbed/thing/timepiece/wristwatch';

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/ ([;,.])/g, '$1');
const transcript = async (page: Page): Promise<string> => page.getByTestId('terminal').innerText();

/** Everything on the page a person can read: the transcript, the cards, the shelf. */
const screen = async (page: Page): Promise<string> => tidy(await page.locator('body').innerText());

let shot = 0;
async function snap(page: Page, name: string): Promise<void> {
  await page.getByTestId('terminal').evaluate((t) => {
    for (const el of [t, ...Array.from(t.querySelectorAll('*'))]) {
      if (el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight;
    }
  });
  await page.screenshot({ path: `${OUT}/${String(++shot).padStart(2, '0')}-${name}.png` });
}

/**
 * Wait until the arrival has finished printing. A line typed in the same
 * instant the command bar appears is lost: no echo and no answer.
 */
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

/** Type a line; what the transcript gained by the time it says `reply`, or by the time we stop waiting. */
async function say(page: Page, cmd: string, reply: RegExp, timeout = 40_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  return gained(page, before, reply, timeout, cmd);
}
async function gained(page: Page, before: string, reply: RegExp, timeout: number, what: string): Promise<string> {
  let said = '';
  const until = Date.now() + timeout;
  do {
    said = tidy((await transcript(page)).slice(before.length));
    if (reply.test(said)) break;
    await page.waitForTimeout(300);
  } while (Date.now() < until);
  console.log(`» ${what} → ${said.slice(0, 600)}`);
  expect.soft(said, what).toMatch(reply);
  return said;
}
/** Put something on: told that their hands are busy, a person waits a moment and says it again. */
async function wear(page: Page, what: string, reply: RegExp): Promise<void> {
  const BUSY = /hands are busy/;
  for (let i = 0; i < 6; i++) {
    const before = await transcript(page);
    await runCommand(page, `wear ${what}`);
    let said = '';
    for (let j = 0; j < 40 && !BUSY.test(said) && !reply.test(said); j++) {
      await page.waitForTimeout(300);
      said = tidy((await transcript(page)).slice(before.length));
    }
    console.log(`» wear ${what} → ${said.slice(0, 300)}`);
    if (reply.test(said)) return;
    await page.waitForTimeout(3_000);
  }
  expect.soft(false, `wear ${what} never said ${String(reply)}`).toBe(true);
}
/** A look, which answers on a card. */
async function look(page: Page, what: string, reads: RegExp, timeout = 40_000): Promise<void> {
  await runCommand(page, `look ${what}`);
  let body = '';
  const until = Date.now() + timeout;
  do {
    body = await screen(page);
    if (reads.test(body)) break;
    await page.waitForTimeout(300);
  } while (Date.now() < until);
  console.log(`» look ${what} → ${reads.exec(body)?.[0] ?? `NOT READ: ${body.slice(-900)}`}`);
  expect.soft(reads.test(body), `look ${what} reads ${String(reads)}`).toBe(true);
}

async function post(path: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const res = await ctx.post(path, { data });
    if (!res.ok()) throw new Error(`${path}: ${await res.text()}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    await ctx.dispose();
  }
}
const minuteNow = async (): Promise<number> => ((Number((await post('/auth/test-clock', {})).now) % 86_400) / 60);

/** Between ten and two, when the cobbler is at her last and the yard is light. */
async function daytime(): Promise<void> {
  const m = await minuteNow();
  if (m >= 510 && m <= 840) return;
  for (let left = (605 - m + 1440) % 1440; left > 0; left -= 240) {
    await post('/auth/test-clock', { advance: `${Math.ceil(Math.min(240, left))} minutes` });
  }
  // A world catching up answers a sign-in late, and one asked twice makes two people of one name.
  for (let quick = 0; quick < 5; ) {
    const asked = Date.now();
    await minuteNow();
    quick = Date.now() - asked < 300 ? quick + 1 : 0;
    await new Promise((done) => setTimeout(done, 1_000));
  }
}

test.describe('wearables, in a browser', () => {
  test('⭐⭐ a size, a fit, a look, an order, a fall, a timer, an alarm, a watch', async ({ browser }) => {
    test.setTimeout(1_800_000);
    mkdirSync(OUT, { recursive: true });
    await daytime();

    // Sixty zorkmids, and an ordinary body: a size 3.
    const purse = await openWorldAs(browser, 'wear-walk', { startLocation: BANK });
    await settled(purse.page);
    await say(purse.page, 'bank open', /account/i);
    await say(purse.page, 'testharness body-measure me 1.75 0.266', /statureM/);
    const pm = await openWorldAsFounder(browser, { startLocation: BANK });
    await settled(pm.page);
    await say(pm.page, `reserve override 60 to ${purse.handle} "e2e: shoes"`, /mints 60 zorkmids/);
    await pm.close();
    await purse.close();

    const me = await openWorldAs(browser, 'wear-walk', { handle: purse.handle, startLocation: COBBLER });
    const friend = await openWorldAs(browser, 'wear-friend', { startLocation: COBBLER });
    const A = me.page;
    await settled(A);
    await settled(friend.page);
    const B = friend.page;
    try {
      // ── The shop, its shelves, its slate ──
      await look(A, 'here', /smells of leather and wax and feet/);
      await snap(A, 'the-shop');
      await look(A, 'counter', /On the shelves: .*canvas-shoes.{0,3}\(1–5\)/);
      await snap(A, 'the-shelves');
      await say(A, 'menu', /Boots, made to your foot — 20 zorkmids, the next day\./);
      await say(A, 'measure figure', /You take a size M in coats and shirts, and a 3 in shoes\./);
      await snap(A, 'the-slate-and-the-tape');

      // ── Off with the old, and a size too small ──
      // As anybody would type it first: each offers the line to type.
      await say(A, 'remove canvas shoes', /quote a name with a space in it: remove "canvas shoes"/);
      await say(A, 'drop canvas shoes', /quote a name with a space in it: drop "canvas shoes"/);
      await snap(A, 'two-words-unquoted');
      await say(A, 'remove "canvas shoes"', /You take off a pair of canvas shoes\./);
      await say(A, 'drop "canvas shoes"', /You drop a pair of canvas shoes/);
      await say(A, 'buy canvas-shoes --size 9', /There is no size 9 in canvas shoes\. They come in 1 to 5\./);
      await say(A, 'buy canvas-shoes --size 1', /You buy a pair of canvas shoes \(1\) for 3 zorkmids\./);
      await look(A, 'me:i:shoes', /They are a size 1\. They would pinch you\./);
      await snap(A, 'a-size-too-small-looked-at');
      await wear(A, '"canvas shoes"', /You put on a pair of canvas shoes\. They pinch\./);
      await snap(A, 'they-pinch');
      await say(A, 'remove "canvas shoes"', /You take off a pair of canvas shoes\./);
      await look(A, 'me', /You are barefoot\./);
      await snap(A, 'barefoot-in-the-mirror');
      await say(A, 'drop "canvas shoes"', /You drop a pair of canvas shoes/);

      // ── Boots a size too big, which is what the yard is for ──
      await say(A, 'buy leather-boots --size 4', /You buy a pair of stout leather boots \(4\) for 8 zorkmids\./);
      await wear(A, 'boots', /You put on a pair of stout leather boots\. They are loose on you\./);
      await snap(A, 'loose-boots');

      // ── Somebody else, and what they say of their size ──
      await say(B, 'testharness body-measure me 1.92 0.285', /statureM/);
      await say(A, 'introduce', /introduce/i);
      const told = await transcript(A);
      await say(B, 'introduce', /You introduce yourself as/);
      await gained(A, told, /introduces themselves as/, 20_000, '(the introduction)');
      await look(A, `"${friend.handle}"`, /Very tall for a human|Tall for a human/);
      await snap(A, 'somebody-tall');
      await look(B, 'me', /You are (very )?tall for a human/);
      await snap(B, 'tall-in-the-mirror');

      // ── Boots to order ──
      await say(A, 'order boots', /takes your foot on a sheet of paper\. "Boots to your foot\. Come back tomorrow\." You pay .* 20 zorkmids\./);
      await say(A, 'order boots', /"Not yet\. Tomorrow\."/);
      await snap(A, 'boots-to-order');

      // ── A timer, a stopwatch ──
      await say(A, 'timer 10s tea', /Timer set: tea, 10 seconds\./);
      const waiting = await transcript(A);
      await gained(A, waiting, /Your phone chimes: tea\./, 30_000, '(ten seconds)');
      await say(A, 'timer', /No timers running\./);
      await say(A, 'stopwatch start', /The stopwatch is running\./);
      await say(A, 'stopwatch lap', /Lap: \d+ seconds?\./);
      await say(A, 'stopwatch stop', /Stopped at \d+ seconds?\./);
      await snap(A, 'the-timer-and-the-stopwatch');

      // ── An alarm, a quarter of an hour off ──
      const at = Math.ceil(await minuteNow()) + 15;
      const hour = `${String(Math.floor(at / 60) % 24).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
      await say(A, `alarm ${hour}`, new RegExp(`Alarm set for ${hour}\\.`));
      const before = await transcript(A);
      const heard = await transcript(B);
      await post('/auth/test-clock', { advance: '16 minutes' });
      await gained(A, before, new RegExp(`Your phone rings: ${hour}\\.`), 40_000, '(the alarm)');
      await gained(B, heard, /A phone rings\./, 20_000, '(the alarm, beside)');
      await say(A, 'alarm', /No alarms set\./);
      await snap(A, 'the-alarm');
      await snap(B, 'the-alarm-beside');

      // ── The Clock and the Calendar, on the phone ──
      await say(A, 'apps', /Installed: .*Calendar, Clock/);
      await say(A, 'calendar add 2027-01-02 10:00 The show --zone UTC --remind 30m', /Added: The show, .* — reminder 30 minutes before\./);
      await say(A, 'calendar', /The show/);
      await snap(A, 'the-apps-and-the-calendar');
      // The calendar is the app's: off the line, what was written in it goes with it.
      await say(A, 'apps uninstall calendar', /uninstall/i);
      await say(A, 'calendar', /Calendar isn't on your line|You have no calendar/);
      await snap(A, 'without-the-calendar');
      await say(A, 'apps install calendar', /install/i);
      const empty = await say(A, 'calendar', /You follow:/);
      expect.soft(empty, 'nothing is left of the old one').not.toMatch(/The show/);
      await look(A, 'phone', /Hollis Pal/);
      await snap(A, 'the-phone');
      await say(A, 'help timer', /timer/i);
      await snap(A, 'help-timer');

      // ── A watch on the wrist ──
      await post('/auth/test-hand', { handle: me.handle, template: WRISTWATCH });
      await wear(A, 'watch', /You put on a wristwatch, on your left wrist\./);
      const beside = await transcript(B);
      await look(A, 'watch', /A steel wristwatch on a leather strap\. The dial reads \d\d:\d\d\./);
      await gained(B, beside, /glances at (her|his|their|its) wrist\./, 20_000, '(the glance, beside)');
      await snap(A, 'the-watch');
      await say(A, 'wind watch', /You wind .*wristwatch; the mainspring tightens with a soft ratchet\./);
      await say(A, 'adjust watch 14:05', /You thumb the crown and set .*wristwatch to 14:05\./);
      await snap(A, 'wound-and-set');
    } finally {
      await friend.close();
    }

    // ── The yard, wet and dark, at a run ──
    const stage = await openWorldAs(browser, 'wear-stage', { startLocation: SETTS });
    const S = stage.page;
    try {
      await say(A, 'go market', /market/i);
      await say(S, 'testharness weather-pin rain', /rain/);
      await say(S, 'testharness light lit', /light|lit/i);
      for (let i = 0; i < 4; i++) {
        await runCommand(S, 'look floor');
        await S.waitForTimeout(2_000);
        if (/Water stands in a film/.test(await screen(S))) break;
        await post('/auth/test-clock', { advance: '2 hours' });
      }
      await look(S, 'floor', /One cobble sits loose and proud of the rest/);
      await snap(S, 'the-floor-before');
      await say(S, 'testharness light very-dim', /dim/i);
      const watching = await transcript(S);
      await say(A, 'run south', /You catch your foot on a loose cobble and go sprawling\.|Your feet go out from under you on the wet stone\./);
      await gained(S, watching, /goes sprawling|feet go out from under/, 20_000, '(the fall, beside)');
      await snap(A, 'the-fall');
      await snap(S, 'the-fall-beside');
      await look(A, 'me', /Your left ankle is turned\./);
      await snap(A, 'after-the-fall');
      await say(A, 'stand', /stand/i);
    } finally {
      await say(S, 'testharness light clear', /light|clear/i).catch(() => undefined);
      await say(S, 'testharness weather-unpin', /pin|weather/i).catch(() => undefined);
      await stage.close();
      await me.close();
    }
  });
});
