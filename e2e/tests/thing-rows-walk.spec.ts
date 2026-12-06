import { test, expect, request } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openWorldAs, runCommand } from './helpers';

/**
 * ⭐ Thing rows, WALKED — the player-facing half of
 * `packages/wire/tests/thing-rows.dirty.wire.test.ts` in a real browser,
 * once, at code-complete (the plan's *Test & gate strategy*, "The walk").
 * The build moved hundreds of thing rows onto classes named for what they
 * are; a person walking the world must find them doing what those names say.
 *
 *   1. the lounge bar: `sit stool`, `stand`, a cup set on the stool, and the
 *      stool's card;
 *   2. at night, walk into the Hollow Mere warming shanty and the wharfside
 *      ropewalk and `look`: each is lit by its lantern (the ropewalk is not —
 *      see 2b, an expected failure that predates the build). A lantern found out is
 *      refilled and lit — that is G2 (a lantern burns oil and goes dark), and
 *      the walk's world may be more than a night old;
 *   3. the diving shop, by its lantern;
 *   4. the terminal hall: `get noticeboard` is refused, *fixed in place*;
 *   5. the inspection card on a lantern (it holds oil) and on a flour sack
 *      (sealed).
 *
 * Staging is the test seams only where a player cannot reach the state: the
 * clock (`/auth/test-clock`) and goods handed (`/auth/test-hand`: a mug, a pail of lamp oil, a sack).
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';

const T = '/world/terminus';
const BAR = '/world/lounge/place/bar';
const SHORE = `${T}/hills/hollow-mere/place/shore`;
const TOWPATH = `${T}/country/valley-road/towpath`;
const QUAY = `${T}/city/wharfside/bank`;
const TERMINAL = `${T}/city/terminal/place/hall`;

const MUG = '/trade/hospitality/thing/serving-vessel/mug';
const PAIL = '/stuff/thing/vessel/pail';
const FLOUR_SACK = '/trade/milling/thing/flour-sack';
const LAMP_OIL = '/stuff/idea/material/bulk/lamp-oil';

/** `analyze light`'s words for a place too dark to work in. */
const DARK = /pitch dark|barely enough to move by/;
/** The lantern's own card (the room's card mentions its lantern too). */
const LANTERN_CARD = /^\s*(a|the) storm lantern/i;

/** Wide enough that the right column is a card grid, not a glance strip. */
const WIDE = { contextOptions: { viewport: { width: 1920, height: 1200 } } };

const NOT_UNDERSTOOD = /don't understand|known command shape|too many arguments|unknown command/i;

async function transcript(page: Page): Promise<string> {
  return page.getByTestId('terminal').innerText();
}

/** Run `cmd`, wait for a reply matching `reply`; return what it added. */
async function sayAwaiting(page: Page, cmd: string, reply: RegExp, timeout = 60_000): Promise<string> {
  const before = await transcript(page);
  await runCommand(page, cmd);
  // The echo (`> cmd`) is not the reply.
  const reply_ = async () =>
    (await transcript(page))
      .slice(before.length)
      .split('\n')
      .filter((l) => !l.startsWith('> '))
      .join('\n');
  await expect.poll(reply_, { timeout }).toMatch(reply);
  return reply_();
}

/** The inspection cards' bodies, newest last. */
async function cards(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('h3')].map((h) => {
      const box = h.closest('article,section,div[class*=card],div[class*=Card]') ?? h.parentElement;
      return box ? (box as HTMLElement).innerText : '';
    }),
  );
}

/** `look <thing>` until its inspection card matches; return that card's text. */
async function lookFor(page: Page, what: string, matching: RegExp, timeout = 45_000): Promise<string> {
  let body = '';
  await expect
    .poll(
      async () => {
        await runCommand(page, `look ${what}`);
        body = (await cards(page)).reverse().find((c) => matching.test(c)) ?? '';
        return body;
      },
      { timeout, intervals: [1000, 2000, 3000] },
    )
    .toMatch(matching);
  return body;
}

async function seam<R = unknown>(path: string, data: Record<string, unknown>): Promise<R> {
  const ctx = await request.newContext({ baseURL: SERVER_URL, timeout: 600_000 });
  try {
    const res = await ctx.post(path, { data });
    expect(res.ok(), `${path}: ${await res.text()}`).toBe(true);
    return (await res.json()) as R;
  } finally {
    await ctx.dispose();
  }
}

const hand = async (handle: string, template: string, data?: Record<string, unknown>): Promise<string> =>
  (await seam<{ id: string }>('/auth/test-hand', data ? { handle, template, data } : { handle, template })).id;

/** Bring the clock to about 23:00 — night — in steps the seam allows. */
async function night(): Promise<void> {
  const now = (await seam<{ now: number }>('/auth/test-clock', {})).now;
  const t = now % 86_400;
  if (t >= 22 * 3600 || t < 3 * 3600) return;
  let hours = Math.ceil((23 * 3600 - t) / 3600);
  for (; hours > 0; hours -= 5) {
    await seam('/auth/test-clock', { advance: `${Math.min(5, hours)} hours` });
  }
}

/**
 * Walk in through `exit`, `look`, and read the light. If the lantern is out
 * (the world may be more than a night old), fill it from a pail of lamp oil
 * and light it — G2 walked — and read again. Returns the lantern's card.
 */
async function walkInLit(page: Page, handle: string, exit: string, place: RegExp): Promise<string> {
  // In the dark a room's `look` names nothing but its ways out.
  const seen = new RegExp(`${place.source}|pitch dark`, 'i');
  // The first command after entering can be dropped while the session
  // settles: a `look` answered first means the next one lands.
  await sayAwaiting(page, 'look', /Obvious exits/);
  const went = await sayAwaiting(page, `go ${exit}`, seen);
  expect(went, went).not.toMatch(NOT_UNDERSTOOD);
  // A room's `look` renders to the transcript; a thing's to its card.
  await sayAwaiting(page, 'look', seen);
  let light = await sayAwaiting(page, 'analyze light', /Light at|dark|cannot see/i);
  console.log(`walk: ${exit} → ${DARK.test(light) ? 'DARK' : 'lit'}: ${light.trim().slice(0, 160)}`);
  let lantern = await lookFor(page, 'lantern', LANTERN_CARD);
  console.log(`walk: ${exit} lantern card: ${lantern.replace(/\s+/g, ' ').slice(0, 400)}`);
  if (DARK.test(light) || !/is burning/i.test(lantern)) {
    const pail = await hand(handle, PAIL, { interiorMaterial: LAMP_OIL, interiorAmount: 1 });
    const filled = await sayAwaiting(page, `fill lantern from #${pail}`, /fill|pour|oil|lantern|full/i);
    expect(filled, filled).not.toMatch(NOT_UNDERSTOOD);
    console.log(`walk: ${exit} fill: ${filled.trim().slice(0, 200)}`);
    const lit = await sayAwaiting(page, 'light lantern', /light|lit|flame|catch|burning/i);
    expect(lit, lit).not.toMatch(NOT_UNDERSTOOD);
    console.log(`walk: ${exit} light: ${lit.trim().slice(0, 200)}`);
    await sayAwaiting(page, `drop #${pail}`, /drop|set down|put down/i);
    light = await sayAwaiting(page, 'analyze light', /Light at|dark|cannot see/i);
    console.log(`walk: ${exit} after refill: ${light.trim().slice(0, 160)}`);
    lantern = await lookFor(page, 'lantern', LANTERN_CARD);
  }
  // The read names the place it was taken in: proof the walk is inside.
  expect(light, light).toMatch(new RegExp(`Light at (a |the )?${place.source}`, 'i'));
  expect(light, light).not.toMatch(DARK);
  expect(lantern, lantern).toMatch(/is burning/i);
  return lantern;
}

test.describe('thing rows — walked', () => {
  test.describe.configure({ timeout: 900_000 });

  test('⭐ 1 — at the lounge bar a stool seats you and takes a cup', async ({ browser }) => {
    const w = await openWorldAs(browser, 'thing-walk-bar', { startLocation: BAR, ...WIDE });
    const { page, handle } = w;
    try {
      await sayAwaiting(page, 'look', /Dave's Bar/);
      await sayAwaiting(page, 'sit stool', /sit|stool/i);
      await sayAwaiting(page, 'stand', /stand|get up|rise/i);
      // The handed mug by id: the bar's own shelf mug shares the keyword.
      const mug = await hand(handle, MUG);
      const put = await sayAwaiting(page, `put #${mug} on stool`, /mug|stool/i);
      expect(put, put).not.toMatch(/can't|cannot|nowhere|won't/i);
      // Six stools answer to `stool`: open the card of the one the reply
      // names, by its link.
      await page.getByTestId('terminal').getByText('a bar stool', { exact: true }).last().click();
      let stool = '';
      await expect
        .poll(async () => (stool = (await cards(page)).reverse().find((c) => /stool/i.test(c)) ?? ''), { timeout: 30_000 })
        .toMatch(/stool[\s\S]*mug/i);
      expect(stool).toMatch(/mug/i);
    } finally {
      await w.close();
    }
  });

  // No weather pin in 2–3: at night the only light in these rooms is the
  // lantern's, and cloud does not dim a lantern (the seam also refuses a
  // place no Locality covers — these are on the global field).

  test('⭐ 2a — by night the warming shanty is lit by its lantern', async ({ browser }) => {
    await night();
    const hut = await openWorldAs(browser, 'thing-walk-hut', { startLocation: SHORE, ...WIDE });
    try {
      await walkInLit(hut.page, hut.handle, 'west', /warming shanty/i);
    } finally {
      await hut.close();
    }
  });

  // ⚠ FINDING, not this build's: the ropewalk is open to the sky and 300 m
  // long (cordage D28), and a room's light is spread over its extent, so its
  // one lantern — burning, half a litre in it — leaves the walk pitch dark
  // at night ("a ropewalk was worked by daylight", walk.yaml). It read dark
  // before the build too (a 400-intensity sconce; it is 667 now). The plan
  // listed it among the lantern-lit rooms; it is not one. Marked an expected
  // failure so the day it is lit, this says so.
  test('⚠ 2b — by night the ropewalk is lit by its lantern (expected to fail: open walk, 300 m)', async ({ browser }) => {
    test.fail(true, 'the ropewalk is 300 m of open walk; one lantern cannot light it (cordage D28) — predates thing-rows');
    await night();
    const rope = await openWorldAs(browser, 'thing-walk-rope', { startLocation: TOWPATH, ...WIDE });
    try {
      await walkInLit(rope.page, rope.handle, 'ropewalk', /ropewalk/i);
    } finally {
      await rope.close();
    }
  });

  test('⭐ 3 + 5a — by night the dive shop is lit by its lantern, whose card says it holds oil', async ({ browser }) => {
    await night();
    const dive = await openWorldAs(browser, 'thing-walk-dive', { startLocation: QUAY, ...WIDE });
    try {
      const card = await walkInLit(dive.page, dive.handle, 'divers', /dive shop/i);
      expect(card, card).toMatch(/holds [^.]*oil/i);
    } finally {
      await dive.close();
    }
  });

  test('⭐ 4–5 — the terminal noticeboard is fixed in place; a flour sack reads sealed', async ({ browser }) => {
    const w = await openWorldAs(browser, 'thing-walk-hall', { startLocation: TERMINAL, ...WIDE });
    const { page, handle } = w;
    try {
      const got = await sayAwaiting(page, 'get noticeboard', /fixed in place|pick up|you take|you get/i);
      expect(got, got).toMatch(/fixed in place/i);
      await expect(page.getByTestId('terminal')).not.toContainText(/You pick up .*noticeboard/i);

      // Five liters of flour in it (as the drive hands it): a sack is a package.
      const id = await hand(handle, FLOUR_SACK, { interiorAmount: 5 });
      const sack = await lookFor(page, `#${id}`, /sack[\s\S]*sealed/i);
      expect(sack).toMatch(/sealed/i);
    } finally {
      await w.close();
    }
  });
});
