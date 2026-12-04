import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐⭐ **The organism-sleep build's browser walk** — what a person sees of a
 * world whose animals sleep (the system is proved by the wire drive,
 * `packages/wire/tests/organism-sleep.dirty.wire.test.ts`, in the testbed;
 * this is the WORLD's content, met as a player meets it).
 *
 * At night, at Hearts Delight: come down from the barn into the farmyard
 * QUIETLY (`sneak` — Moss is a dog, a light sleeper, and footsteps at a
 * walk would wake her), find Moss asleep in the yard's straw, `wake moss`,
 * and `look` again to see her awake.
 *
 * Nothing is staged on the dog: the night is the clock's, and Moss sleeps
 * because a dog sleeps at night.
 *
 * ⚠ A farmyard at midnight is DARK (no lamp in the yard, the sky's light
 * through whatever weather the clock has), and a sleeper in no light is
 * unseen, as the room says for anything unseen (requirements check 18). So
 * the walker carries a light, as a person crossing a yard at night would:
 * the general store's torch, cloned and lit in the barn (a staged prop, as
 * the navigation walk stages it for the Delve; a seat over Terminus is the
 * row's title). Light does not wake a sleeper — only a pace does.
 */

const BARN = '/world/terminus/hearts-delight/place/barn';
const TORCH = '/world/terminus/general-store/thing/torch';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for what it adds to match `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  return (await transcript(page)).slice(before.length);
}

/** The inspection cards' bodies, newest last (`look` renders to the card). */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h3')].map((h) => {
      const box = h.closest('article,section,div[class*=card],div[class*=Card]') ?? h.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

/**
 * One `look`: what it said — the newest inspection card matching `about`
 * when it renders to a card, else what it added to the transcript (a `look`
 * in a dim place, or at something, prints there).
 */
async function lookOnce(page: Page, what: string, about: RegExp): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, what ? `look ${what}` : 'look');
  await page.waitForTimeout(1500);
  const said = (await transcript(page)).slice(before.length);
  const card = (await cards(page)).reverse().find((c) => about.test(c));
  return about.test(said) || !card ? said : card;
}

/** Re-look until what it says also matches `matching`, or the time runs out; the last look. */
async function lookUntil(page: Page, what: string, about: RegExp, matching: RegExp, timeout = 30_000): Promise<string> {
  const end = Date.now() + timeout;
  let body = '';
  do body = await lookOnce(page, what, about);
  while (!matching.test(body) && Date.now() < end);
  return body;
}

/** Re-look until what it says matches `matching`. */
async function lookFor(page: Page, what: string, about: RegExp, matching: RegExp, timeout = 30_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        body = await lookOnce(page, what, about);
        return body;
      },
      { timeout, intervals: [500, 1000, 2000] },
    )
    .toMatch(matching);
  return body;
}

/** Bring the world clock to the middle of the night (a dog's rest), by the staging clock route. */
async function midnight(): Promise<void> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 300_000 });
  try {
    const now = ((await (await ctx.post('/auth/test-clock', { data: {} })).json()) as { now: number }).now;
    const t = ((now % 86_400) + 86_400) % 86_400;
    if (t >= 23 * 3600 || t <= 3 * 3600) return;
    let hours = Math.ceil(((24 * 3600 - t) % 86_400) / 3600);
    for (; hours > 0; hours -= 5) {
      await ctx.post('/auth/test-clock', { data: { advance: `${Math.min(5, hours)} hours` } });
    }
  } finally {
    await ctx.dispose();
  }
}

test.describe('organism sleep — the farm dog asleep at night', () => {
  test('sneak into the farmyard at night; Moss is asleep in the straw; wake moss; she is awake', async ({ browser }, info) => {
    test.setTimeout(600_000);
    await midnight();
    const me = await openWorldAs(browser, 'oslwalk', { startLocation: BARN, committees: ['/world/terminus'] });
    const shot = async (name: string): Promise<void> => {
      await me.page.screenshot({ path: info.outputPath(`${name}.png`) });
    };
    try {
      const { page } = me;
      await expect(page.getByTestId('terminal')).toBeVisible({ timeout: 30_000 });

      // A light to cross the yard by.
      await sayAwaiting(page, `clone ${TORCH}`, /torch/i);
      await sayAwaiting(page, 'light me:i:torch', /torch/i);

      // 1 · Quietly into the yard (a walk would wake a light sleeper). In the
      // dark the arrival does not name the place; the map card does.
      await sayAwaiting(page, 'sneak south', /You arrive from the north/i);
      await expect(page.getByText('the farmstead yard').first()).toBeVisible({ timeout: 30_000 });
      await shot('1-yard-arrival');

      // 2 · The yard: Moss among those here, asleep. ⚠ Soft, so the stations
      // after it still run and report: at midnight the yard reads `very-dim`
      // (the torch's light spread over the yard's 400 m²), and a very-dim
      // room lists nobody — see the plan's Walk record.
      const yard = await lookUntil(page, '', /yard|Shapes and edges/i, /Moss[^\n]*asleep|asleep[^\n]*Moss/i);
      console.info(`[organism-sleep walk] yard: ${yard.slice(0, 600)}`);
      await shot('2-yard-look');
      expect.soft(yard, 'station 2 — the yard lists Moss asleep').toMatch(/Moss[^\n]*asleep|asleep[^\n]*Moss/i);

      // 3 · Moss herself: asleep, in the straw — and not "watching the stock".
      const moss = await lookFor(page, 'moss', /Moss|collie/i, /asleep[^\n]*straw|dozing/i);
      console.info(`[organism-sleep walk] moss: ${moss.slice(0, 400)}`);
      expect(moss).not.toMatch(/watching the stock/i);
      await shot('3-moss-asleep');

      // 4 · Wake her.
      const woke = await sayAwaiting(page, 'wake moss', /wakes|awake/i);
      console.info(`[organism-sleep walk] wake: ${woke.slice(0, 400)}`);
      await shot('4-wake-moss');

      // 5 · Awake now.
      const after = await lookFor(page, 'moss', /Moss|collie/i, /^(?![\s\S]*\b(asleep|dozing)\b)[\s\S]+$/i);
      console.info(`[organism-sleep walk] after: ${after.slice(0, 400)}`);
      await shot('5-moss-awake');
    } finally {
      await me.close();
    }
  });
});
