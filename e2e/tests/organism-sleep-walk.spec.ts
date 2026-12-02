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
 */

const BARN = '/world/terminus/hearts-delight/place/barn';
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

/** Re-look until the newest card matching `about` also matches `matching`. */
async function lookFor(page: Page, what: string, about: RegExp, matching: RegExp, timeout = 30_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        await runCommand(page, what ? `look ${what}` : 'look');
        await page.waitForTimeout(800);
        body = (await cards(page)).reverse().find((c) => about.test(c)) ?? '';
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
  test('sneak into the farmyard at night; Moss is asleep in the straw; wake moss; she is awake', async ({ browser }) => {
    test.setTimeout(600_000);
    await midnight();
    const me = await openWorldAs(browser, 'oslwalk', { startLocation: BARN });
    try {
      const { page } = me;
      await expect(page.getByTestId('terminal')).toBeVisible({ timeout: 30_000 });

      // Quietly: a walk would wake a light sleeper.
      await sayAwaiting(page, 'sneak south', /farmstead|yard/i);

      // The yard: Moss among those here, asleep.
      const yard = await lookFor(page, '', /yard/i, /Moss[^\n]*asleep|asleep[^\n]*Moss/i);
      console.info(`[organism-sleep walk] yard: ${yard.slice(0, 600)}`);
      const moss = await lookFor(page, 'moss', /Moss|collie/i, /asleep|dozing/i);
      console.info(`[organism-sleep walk] moss: ${moss.slice(0, 400)}`);

      // Wake her.
      const woke = await sayAwaiting(page, 'wake moss', /wakes|awake/i);
      console.info(`[organism-sleep walk] wake: ${woke.slice(0, 400)}`);

      // Awake now.
      const after = await lookFor(page, 'moss', /Moss|collie/i, /^(?![\s\S]*\b(asleep|dozing)\b)[\s\S]+$/i);
      console.info(`[organism-sleep walk] after: ${after.slice(0, 400)}`);
    } finally {
      await me.close();
    }
  });
});
