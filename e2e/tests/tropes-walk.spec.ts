import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'fs';
import { openWorldAs, runCommand, sendUntil } from './helpers';

/**
 * ⭐⭐ **The tropes build's live walk** — what a person sees when the roster
 * reads what they did, typed into the real client.
 *
 * The wire drive asserts the chronicle line; this walk asserts a person gets
 * there with the ordinary words and the choice wheel, and that `chronicle`,
 * `traits` and `standing` read as prose with no number in them and nothing
 * saying *"Something went wrong"*. Stations: give blood at the infirmary;
 * Tootie's three kinds of answer (a courtesy, a slight, a confession); a good
 * given to a stranger; petting a cat that trusts you.
 *
 * Run against a FRESH world: `E2E_SERVER_URL` / `E2E_CLIENT_URL` at a server
 * started with `AUTH_MODE=test SAXONBERG_TEST_WORLD=1` and its Vite client.
 * Each reply goes to `TROPES_WALK_OUT/transcript.txt`; each station is
 * screenshotted.
 */

const OUT = process.env.TROPES_WALK_OUT ?? 'test-results/tropes-walk';
const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const WARD = '/world/terminus/city/infirmary/ward';
const GARDEN = '/world/terminus/city/infirmary/garden';
// ⚠ Tootie's shift puts her on the Wharfside embankment, not her office (a
// pre-existing roster defect the tropes drive found; see its content file).
const TOOTIE_ON_SHIFT = '/world/terminus/city/wharfside/bank';
const LANE = '/world/terminus/hills/hinkley-hills/place/lane';
const LANE_CAT = '/stuff/agent/cat';
const BROKEN = /Something went wrong|is not resident|undefined|\[object Object\]/;

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

let shot = 0;
async function snap(page: Page, name: string): Promise<void> {
  shot += 1;
  await page.screenshot({ path: `${OUT}/${String(shot).padStart(2, '0')}-${name}.png`, fullPage: true });
}

/**
 * The first command after entering the world can be dropped while the socket
 * settles (helpers' `sendUntil`): resend a `look` until it lands, before
 * anything a station counts on.
 */
async function settle(page: Page): Promise<void> {
  await sendUntil(page, 'look', page.getByText(/Obvious exits/).first());
}

/** Type `cmd`; wait for a reply matching `reply` (or just settle); log and return what it added. */
async function say(page: Page, cmd: string, reply?: RegExp, timeout = 45_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  if (reply) {
    await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout }).toMatch(reply);
  } else {
    await page.waitForTimeout(2_500);
  }
  const added = (await transcript(page)).slice(before.length).trim();
  appendFileSync(`${OUT}/transcript.txt`, `\n>>> ${cmd}\n${added}\n`);
  expect(added, `'${cmd}' broke`).not.toMatch(BROKEN);
  return added;
}

/** Tap the choice chip whose line matches `line`, and wait for what follows. */
async function tap(page: Page, line: RegExp, then?: RegExp): Promise<void> {
  const before = await transcript(page);
  const chip = page.getByText(new RegExp(`^\\d+\\. ${line.source}`, line.flags)).first();
  await chip.click({ timeout: 30_000 });
  if (then) await expect.poll(async () => (await transcript(page)).slice(before.length), { timeout: 30_000 }).toMatch(then);
  else await page.waitForTimeout(2_000);
  appendFileSync(`${OUT}/transcript.txt`, `\n[tap] ${line.source}\n${(await transcript(page)).slice(before.length).trim()}\n`);
}

async function testRoute(path: string, data: unknown): Promise<unknown> {
  const ctx = await request.newContext({ baseURL: SERVER_URL });
  try {
    const res = await ctx.post(path, { data });
    const body = (await res.json()) as { error?: string };
    expect(res.ok(), `${path}: ${JSON.stringify(body)}`).toBe(true);
    return body;
  } finally {
    await ctx.dispose();
  }
}

/**
 * Read the chronicle until `told` is in it. The roster's matcher runs off the
 * act's path, so the telling lands a beat after the act: one read straight
 * after can miss it (the walk's first gift was told, and read too soon).
 */
async function chronicle(page: Page, told: RegExp): Promise<string> {
  let said = '';
  for (let i = 0; i < 6; i++) {
    said = await say(page, 'chronicle', /Deeds/i);
    if (told.test(said)) return said;
    await page.waitForTimeout(1_500);
  }
  expect(said, 'the chronicle tells it').toMatch(told);
  return said;
}

/** This person's object id, read off their own inspection card. */
async function myId(page: Page): Promise<string> {
  // Wait for the reply: read before it renders, the last "a human" is
  // somebody else in the room (the walk gave a lamp to its own giver so).
  await say(page, 'look me', /Wearing|nothing special/i);
  // `look me` opens with your own name — to yourself as to a stranger,
  // "a human" — and the name carries your id. It is the LAST such name on the
  // page (the room's list of humans came before it).
  const title = page.getByTestId('terminal').locator('[data-stuff-id]', { hasText: /^a human$/ }).last();
  await expect(title).toBeVisible({ timeout: 30_000 });
  const id = await title.getAttribute('data-stuff-id');
  expect(id, 'the card names its subject').toBeTruthy();
  return id!;
}

/** No figure in a reading meant for a person: bands and prose, never a number. */
function noNumbers(said: string, what: string): void {
  expect(said, `${what} shows a number`).not.toMatch(/\b\d+\.\d+\b|\b\d+%/);
}

test.describe.serial('tropes, in a browser', () => {
  test.beforeAll(() => {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(`${OUT}/transcript.txt`, `tropes walk ${new Date().toISOString()}\n`);
  });

  test('⭐ giving blood is told in your chronicle, your traits and your standing', async ({ browser }) => {
    test.setTimeout(400_000);
    const { page, close, handle } = await openWorldAs(browser, 'tw-donor', { startLocation: WARD });
    try {
      await settle(page);
      await snap(page, 'ward');
      // Staged: the donor brings their own kit. The ward's few syringes are not
      // a walk's to race for (a run that stops mid-way walks off with them).
      await testRoute('/auth/test-hand', { handle, template: '/trade/medicine/thing/syringe' });
      await testRoute('/auth/test-hand', { handle, template: '/trade/medicine/thing/blood-bag' });
      await say(page, 'bleed into bag', /begin|drawing|steady/i);
      await testRoute('/auth/test-clock', { advance: '5 minutes' });
      await say(page, 'donate bag', /You give your blood to the window/i);
      const told = await chronicle(page, /gave blood/i);
      expect(told).toMatch(/asked nothing for it/i);
      await snap(page, 'chronicle-blood');
      // One gift is below the axis's pronounced floor: the readout is prose, no number.
      const traits = await say(page, 'traits', /Traits/i);
      noNumbers(traits, 'traits');
      const standing = await say(page, 'standing');
      noNumbers(standing, 'standing');
      await snap(page, 'traits-standing');
    } finally {
      await close();
    }
  });

  test('⭐ Tootie: a courtesy, a slight and a confession, each by its chip', async ({ browser }) => {
    test.setTimeout(300_000);
    const { page, close } = await openWorldAs(browser, 'tw-clerk', { startLocation: TOOTIE_ON_SHIFT });
    try {
      await settle(page);
      await say(page, 'talk tootie', /Ticket window|you again/i);
      await snap(page, 'tootie');
      await tap(page, /I've lost my travel card\./, /./);
      await tap(page, /I didn't lose it, if I'm honest/, /./);
      await tap(page, /Fair\. Thanks, Tootie\./);
      expect(await chronicle(page, /owned up to/i)).toMatch(/Tootie/i);
      await snap(page, 'chronicle-confession');
      await say(page, 'talk tootie', /Ticket window|you again/i);
      await tap(page, /Just stamp whatever it is/);
      await snap(page, 'slight');
      expect(await transcript(page)).not.toMatch(BROKEN);
    } finally {
      await close();
    }
  });

  test('⭐ a good given to a stranger is a gift; the giver is told so', async ({ browser }) => {
    test.setTimeout(300_000);
    const taker = await openWorldAs(browser, 'tw-taker', { startLocation: GARDEN });
    await settle(taker.page);
    const id = await myId(taker.page);
    const giver = await openWorldAs(browser, 'tw-giver', { startLocation: GARDEN });
    try {
      await settle(giver.page);
      // Staged: the giver has a book of their own to give.
      await testRoute('/auth/test-hand', { handle: giver.handle, template: '/world/testbed/thing/lamp' });
      await say(giver.page, `give lamp to #${id}`, /You give/i);
      expect(await chronicle(giver.page, /asked nothing back/i)).not.toMatch(BROKEN);
      await snap(giver.page, 'chronicle-gift');
    } finally {
      await giver.close();
      await taker.close();
    }
  });

  test('⭐ a cat that trusts you can be petted; the kindness is told once', async ({ browser }) => {
    test.setTimeout(300_000);
    const { page, close } = await openWorldAs(browser, 'tw-pet', { startLocation: LANE });
    try {
      await settle(page);
      const id = await myId(page);
      // Staged: the lane cat already trusts this person (regard × handling).
      await testRoute('/auth/test-stage', { path: LANE_CAT, method: 'setHandling', args: [1] });
      await testRoute('/auth/test-stage', { path: LANE_CAT, method: 'setRegard', args: [{ $stuff: id }, 90] });
      for (let i = 0; i < 3; i++) await say(page, 'pet cat', /cat/i);
      await snap(page, 'pet');
      const told = await chronicle(page, /was kind to/i);
      expect(told.match(/was kind to/gi) ?? []).toHaveLength(1);
    } finally {
      await close();
    }
  });
});
