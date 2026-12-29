import { test, expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { mintSession, enterWorld, runCommand, uniqueHandle } from './helpers';

/**
 * ⭐⭐ **The food and drink walk** — what a person sees of the build, in a real
 * Chromium on the real client (the flows are proved over the wire by
 * `packages/wire/tests/food-and-drink.dirty.wire.test.ts`).
 *
 *   a  at the bar: a drink and the tasting flight, looked at and tasted
 *   b  in the lounge: the floor, the cushions, Stew's pizza, a slice eaten as a
 *      meal while they talk, stopped, and one carried out
 *   c  the second window: what somebody else in the room reads of each, and food
 *      held out to them, answered in the prompt
 *   d  the cookhouse: a stew by hand and in one act, salted by the pinch, eaten
 *      with fingers; one refusal of each kind
 *   e  a table laid, and what a person says they don't eat, read across the room
 *   f  the card of a pizza, a stew and a loaf half eaten
 *   g  out by the account menu and in again, on the lounge's cushions
 *
 * Staged, as the drive stages it: the hour, coin in hand, what is handed over, the
 * cook's skill, and Stew's next round of the kitchen. Everything read is read off
 * the screen.
 *
 * Run: a FRESH test world (`reset:db`: a second walk finds the first one's glasses still on the bar) on its
 * own port and vite pointed at it —
 *
 *   PORT=2013 AUTH_MODE=test SAXONBERG_TEST_WORLD=1 FOUNDER_GOOGLE_EMAIL=founder@e2e.local \
 *     CLIENT_URL=http://localhost:5183 node --import tsx src/preload.js
 *   VITE_SERVER_URL=http://localhost:2013 VITE_WS_URL=ws://localhost:2013 vite --port 5183
 *   (wait for http://localhost:2013/healthz: a walk begun sooner starts a second server on the same database)
 *   E2E_SERVER_URL=http://localhost:2013 E2E_CLIENT_URL=http://localhost:5183 \
 *     pnpm --filter @saxonberg/e2e exec playwright test food-and-drink-walk --retries=0 --workers=1
 *
 * `FOOD_SHOTS=<dir>` also saves each state at a wide window, a laptop and a phone.
 */

const SERVER_URL = process.env.E2E_SERVER_URL ?? 'http://localhost:2010';
const TOKEN = process.env.TEST_AUTH_TOKEN;

const BAR = '/world/lounge/place/bar';
const LOUNGE = '/world/lounge/idea/warren';
const COOKHOUSE = '/world/terminus/city/hearthworks/place/cookhouse';
const CAFE = '/world/terminus/city/market/cafe';
const COMMITTEES = ['/world/lounge', '/world/terminus', '/world/testbed'];

const ITEMS = '/stuff/thing/items/';
const MATTER = '/stuff/idea/material/';
/** A pizza as a hand made one: its parts, so that it has a taste. */
const PIE = {
  recipe: 'pizza',
  portions: 8,
  portionNoun: 'slice',
  makeup: [
    { materialPath: `${MATTER}food/dough/dough`, fraction: 0.55 },
    { materialPath: '/trade/dairying/idea/material/hard-cheese', fraction: 0.25 },
    { materialPath: '/goods/cuisine/idea/material/vegetable/tomato', fraction: 0.2 },
  ],
};
/** A bowl of stew somebody else made. */
const STEW = {
  interiorMaterial: '/platform/idea/material/cooked',
  interiorAmount: 0.4,
  interiorPayload: {
    recipeId: 'hearty-stew',
    keywords: ['stew', 'hearty-stew'],
    appearance: 'a thick brown stew of roots and meat',
    grade: 'fair',
    makeup: [
      { materialPath: `${MATTER}bulk/water`, fraction: 0.4 },
      { materialPath: `${MATTER}food/root-vegetable`, fraction: 0.35, changes: { cooking: 1 } },
      { materialPath: `${MATTER}food/meat/stew-meat`, fraction: 0.25, changes: { cooking: 1 } },
    ],
  },
};
/** Whoever a stranger sees, or the name they were given. */
const WHO = "(?:[Aa]n? [a-z]+|[A-Z][\\w'-]*(?: [A-Z][\\w'-]*)*)";

// ── the harness's own doors ──────────────────────────────────────────────────

async function stage<T>(route: string, body: unknown): Promise<T> {
  const res = await fetch(`${SERVER_URL}/auth/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(TOKEN ? { 'x-test-auth': TOKEN } : {}) },
    body: JSON.stringify(body),
  });
  const said = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(`${route} ${JSON.stringify(body).slice(0, 120)}: ${said.error ?? res.status}`);
  return said;
}

// ── a person at their screen ─────────────────────────────────────────────────

interface Person {
  /** What the world calls them, and staging finds them by. */
  name: string;
  handle: string;
  page: Page;
  context: BrowserContext;
}
const opened: BrowserContext[] = [];

const SYLLABLES = ['na', 'mo', 'ri', 'la', 've', 'ko', 'tu', 'sa', 'ne', 'lo'];
/** `called`, and a syllable or two: a world walked twice never has two of a name, and staging finds people by theirs. */
const nameFrom = (called: string): string => called + [0, 1].map(() => SYLLABLES[Math.floor(Math.random() * SYLLABLES.length)]).join('');

async function person(browser: Browser, called: string, startLocation: string): Promise<Person> {
  const founder = called === 'founder';
  const name = founder ? called : nameFrom(called);
  const handle = founder ? name : uniqueHandle(`food-${name.toLowerCase()}`);
  const { state } = await mintSession({ handle, withCharacter: true, startLocation, wizard: founder, committees: COMMITTEES, ...(founder ? {} : { name }) });
  const { context, page } = await enterWorld(browser, state, { viewport: { width: 1600, height: 1000 } });
  opened.push(context);
  // The first line after entering can be dropped while the socket settles: re-send.
  await expect(async () => {
    await type(page, 'testharness light bright', /light/i, 5_000);
  }).toPass({ timeout: 60_000 });
  return { name, handle, page, context };
}

const transcript = async (page: Page): Promise<string> =>
  (await page.getByTestId('terminal').innerText()).replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1');

/** Type it, and read what the screen adds until it says `reply`; all it added. */
async function type(page: Page, line: string, reply: RegExp | string, timeout = 60_000): Promise<string> {
  const before = (await transcript(page)).length;
  await runCommand(page, line);
  return reads(page, reply, before, timeout);
}
/** What the screen has said since it was `from` long, once that says `reply`. */
async function reads(page: Page, reply: RegExp | string, from: number, timeout = 60_000): Promise<string> {
  const pattern = typeof reply === 'string' ? new RegExp(reply.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{who\\\}/g, WHO)) : reply;
  const added = async (): Promise<string> => (await transcript(page)).slice(from);
  await expect.poll(added, { timeout, message: `the screen never said ${pattern}` }).toMatch(pattern);
  // The rest of the same answer.
  await page.waitForTimeout(400);
  const said = await added();
  console.log(`[walk] ${said.slice(0, 900)}`);
  return said;
}
const mark = async (p: Person): Promise<number> => (await transcript(p.page)).length;

/** Handed over, and set down in reach. */
async function put(p: Person, template: string, data?: Record<string, unknown>): Promise<string> {
  const { id } = await stage<{ id: string }>('test-hand', { handle: p.name, template, ...(data ? { data } : {}) });
  await type(p.page, `drop #${id}`, /drop|set|put|down/i);
  return id;
}

const SIZES = [
  ['wide', 1600, 1000],
  ['laptop', 1280, 720],
  ['phone', 390, 844],
] as const;
/** The state as it stands, at each size, and back to the wide one. */
async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.FOOD_SHOTS;
  if (!dir) return;
  for (const [size, width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    // Loaded at this size, it would stand at its newest line.
    await page.getByTestId('terminal').evaluate((el) => el.scrollTo(0, el.scrollHeight)).catch(() => undefined);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${dir}/${name}-${size}.png` });
  }
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.waitForTimeout(300);
}

test.describe('food and drink — walked', () => {
  test.describe.configure({ mode: 'serial', timeout: 1_500_000 });

  test.afterEach(async () => {
    for (const context of opened.splice(0)) await context.close();
  });

  test('a · a drink at the bar, and four small ones on a board', async ({ browser }) => {
    const wren = await person(browser, 'Linnet', BAR);
    await stage('test-arrive', { handle: wren.name });
    await type(wren.page, 'menu', /tasting flight/i);
    await shot(wren.page, 'a1-menu');
    await type(wren.page, 'order daiquiri', /is set down in front of you\. \(3 zorkmids\)/, 120_000);
    await type(wren.page, 'look daiquiri', /It holds [^.]*daiquiri/);
    await type(wren.page, 'taste daiquiri', /It tastes [^.]*sour/);
    await shot(wren.page, 'a2-daiquiri');
    await type(wren.page, 'order "tasting flight"', '(3 zorkmids)', 120_000);
    await type(wren.page, 'look flight', 'Four small glasses on a board: a dark ale, a dry red wine, a daiquiri and a gin and tonic.');
    await shot(wren.page, 'a3-flight');
    // The one line on the menu that takes Tolla, and she is off shift at midnight.
    await type(wren.page, 'order mojito', /Nobody here knows how to make that|is set down in front of you/);
    await shot(wren.page, 'a4-mojito');
  });

  test('bc · the lounge: a pizza from the kitchen, a slice of it sitting on the cushions, and what the other one reads', async ({ browser }) => {
    const wren = await person(browser, 'Wren', LOUNGE);
    const iffy = await person(browser, 'Iffy', LOUNGE);
    const founder = await person(browser, 'founder', BAR);
    await type(iffy.page, 'introduce', /introduce/i);
    await type(wren.page, 'introduce', /introduce/i);
    await type(wren.page, 'look', 'floor cushions stitched with fans');
    await shot(wren.page, 'b1-lounge');
    await type(wren.page, 'look cushions', 'Fans, chevrons and sunbursts, no two from the same place. They are deep enough to sleep on.');

    // Stew has been already, for whoever was here before: that one goes next door.
    if (/On it: [^.]*pizza/.test(await type(iffy.page, 'look table', /Brass, knee-high/))) {
      await type(iffy.page, 'get pizza from table', /You (?:get|take|pick)/);
      await type(iffy.page, 'north', "Dave's Bar");
      await type(iffy.page, 'put pizza on bar', /pizza/);
      await type(iffy.page, 'south', /Lounge/);
    }

    // Stew's round, asked for until there is a pie; nobody ordered it.
    const waiting = [await mark(wren), await mark(iffy)] as const;
    const SET_DOWN = /sets a [a-z ]*pizza[a-z ]* down on the low brass table\. "Mind\. It is hot\."/;
    await expect(async () => {
      await runCommand(founder.page, 'testharness beat stew caters');
      await expect.poll(async () => (await transcript(wren.page)).slice(waiting[0]), { timeout: 15_000 }).toMatch(SET_DOWN);
    }).toPass({ timeout: 1_200_000 });
    await reads(iffy.page, SET_DOWN, waiting[1]);
    await shot(wren.page, 'b2-stew-brings-it');
    await type(wren.page, 'look table', /On it: [^.]*pizza/);
    await type(wren.page, 'look pizza', /pizza/);
    await shot(wren.page, 'b3-pizza-card');

    await put(wren, '/trade/cooking/thing/kitchen-knife');
    let from = await mark(iffy);
    await type(wren.page, 'cut pizza', 'You cut the pizza into eight slices.');
    await reads(iffy.page, '{who} cuts the pizza into slices.', from);
    await type(wren.page, 'sit', 'You sit down on the cushions.');
    from = await mark(iffy);
    await type(wren.page, 'eat pizza', /You settle in with a slice of [a-z ]*pizza[a-z ]*\./);
    await reads(iffy.page, /sits down to a slice of [a-z ]*pizza/, from);
    await type(wren.page, 'say It wants more salt.', 'It wants more salt.');
    await wren.page.waitForTimeout(20_000);
    await shot(wren.page, 'b4-eating');
    await type(iffy.page, `look ${wren.name}`, /is eating a slice of [a-z ]*pizza/);
    await shot(iffy.page, 'c1-watching');
    from = await mark(iffy);
    expect(await type(wren.page, 'cancel', /You leave the rest of the /)).not.toMatch(/You cancel what/);
    await reads(iffy.page, '{who} leaves the rest.', from);
    await shot(wren.page, 'b5-left-it');

    // Held out, and answered in the prompt: yes, and then no.
    for (const [yes, mine, theirs] of [
      [true, '{who} takes a mouthful.', 'You take a mouthful of the '],
      [false, '{who} shakes their head.', '{who} holds out'],
    ] as const) {
      const [a, b] = [await mark(wren), await mark(iffy)];
      await runCommand(wren.page, `offer pizza to ${iffy.name}`);
      await expect(iffy.page.getByTestId('prompt-question')).toContainText('Eat it?', { timeout: 20_000 });
      if (yes) {
        await shot(iffy.page, 'c2-offered');
        // On a phone the answer's button is all on the screen.
        await iffy.page.setViewportSize({ width: 390, height: 844 });
        const button = await iffy.page.getByRole('button', { name: 'Respond' }).boundingBox();
        expect(button!.x + button!.width).toBeLessThanOrEqual(390);
        await iffy.page.setViewportSize({ width: 1600, height: 1000 });
      }
      const input = iffy.page.locator('input[placeholder="y / n (or click)"], input[placeholder="Type your answer..."]').first();
      await input.fill(yes ? 'y' : 'n');
      await input.press('Enter');
      await reads(wren.page, mine, a);
      await reads(iffy.page, theirs, b);
    }

    from = await mark(iffy);
    await type(wren.page, 'stand', /stand/i);
    await type(wren.page, 'get slice from pizza', /You take a slice of [a-z ]*pizza[a-z ]*\./);
    await reads(iffy.page, /takes a slice of [a-z ]*pizza/, from);
    await type(wren.page, 'north', /Dave's Bar/);
    await type(wren.page, 'inventory', /slice/i);
    await shot(wren.page, 'b6-away-with-a-slice');
  });

  test('d · the cookhouse: a stew by hand and in one go, salted, and eaten with fingers', async ({ browser }) => {
    const cook = await person(browser, 'Marrin', COOKHOUSE);
    const founder = await person(browser, 'founder', COOKHOUSE);
    await type(founder.page, `testharness competence ${cook.name} cooking proficient`, /proficient|competence/i);
    const { page } = cook;
    await runCommand(page, 'open window');
    for (let i = 0; i < 2; i++) {
      const { id } = await stage<{ id: string }>('test-hand', { handle: cook.name, template: `${ITEMS}dry-log` });
      await type(page, `stoke #${id} into oven`, /log|no room/i);
    }
    await type(page, 'light oven', /alight|lit|burn|going/i);
    await type(page, 'draught wide at oven', /draught|wide|air/i);
    const wine = await put(cook, '/world/eternal-city/merchant/thing/wine-bottle/red-wine');
    const lots: { roots: string[]; meat: string; bowl: string }[] = [];
    for (let i = 0; i < 2; i++) {
      lots.push({
        roots: [await put(cook, `${ITEMS}root-vegetables`), await put(cook, `${ITEMS}root-vegetables`)],
        meat: await put(cook, `${ITEMS}stew-meat`),
        bowl: await put(cook, `${ITEMS}bowl`),
      });
    }
    const [mine] = lots;
    await type(page, 'pour butt into pot --amount 0.5L', /You (?:add|pour|fill) .*\./);
    for (const id of [...mine!.roots, mine!.meat]) await type(page, `pour #${id} into pot`, /You add .* to /);
    await type(page, `pour #${wine} into pot --amount 0.1L`, /You (?:add|pour) .*wine/);
    await type(page, 'look pot', /It holds [^.]*water[^.]*\./);
    await shot(page, 'd1-pot-being-filled');
    await type(page, 'heat pot', /pot/, 120_000);
    await page.waitForTimeout(8_000);
    await type(page, `plate pot into #${mine!.bowl}`, /You've worked out how to cook Hearty Stew/);
    await type(page, 'cook hearty-stew with wine on oven using pot', 'You cook a hearty stew with red wine.', 120_000);
    await shot(page, 'd2-cooked');

    await put(cook, '/goods/cuisine/thing/larder/kitchen-salt');
    // Two bowls of it now, so which is said: a person clicks it in the question.
    const stew = mine!.bowl;
    await type(page, `taste #${stew}`, /It tastes /);
    await type(page, `season #${stew} with 3 pinches of salt`, 'You add three pinches of salt to the stew.');
    await type(page, `taste #${stew}`, /It tastes [^.]*salty/);
    await shot(page, 'd3-seasoned');

    // Each thing it will not do, in words that say why.
    for (const [line, reply] of [
      ['cook hearty-stew with anchovies', 'There are no anchovies in reach.'],
      ['cook hearty-stew with salt', /A hearty stew doesn't take [^.]*salt\./],
      ['cook hearty-stew using salt', /A hearty stew doesn't take [^.]*salt\./],
      [`season #${stew}`, 'Season it with what?'],
      [`season #${stew} with nutmeg`, "There's no nutmeg in reach."],
      [`season #${stew} with #${lots[1]!.meat}`, /You can't season food with a [a-z ]*meat\./],
      ['season pot with salt', /You can't season a [a-z ]*pot\./],
      [`season #${stew} with salt --amount florb`, '"florb" is not an amount'],
    ] as [string, string | RegExp][]) {
      await type(page, line, reply);
    }
    await shot(page, 'd4-refusals');
    await type(page, `eat #${stew} with fingers --quick`, /You eat .* with your fingers\./);
    await shot(page, 'd5-with-fingers');
  });

  test("e · a table laid, and what somebody doesn't eat, read across the room", async ({ browser }) => {
    const wren = await person(browser, 'Corin', CAFE);
    const iffy = await person(browser, 'Tamsin', CAFE);
    for (let i = 0; i < 2; i++) {
      for (const piece of [`${ITEMS}plated-dish`, '/stuff/thing/cutlery/table-fork', '/stuff/thing/cutlery/table-knife', '/trade/hospitality/thing/serving-vessel/mug']) await put(wren, piece);
    }
    let from = await mark(iffy);
    await type(wren.page, 'arrange table for 2', 'You lay two places.');
    await reads(iffy.page, '{who} lays the table.', from);
    await type(iffy.page, 'look 1st table', /On it: [^.]*(?:dish|fork|mug)/);
    await shot(iffy.page, 'e1-laid');
    await type(wren.page, 'arrange table for 2', 'The table is already laid.');
    await type(wren.page, 'arrange 2nd table as banquet', 'You don\'t know how to lay a table as "banquet". You know plain, bar, shared, hold and tea.');
    await type(wren.page, 'diet', "You haven't said there's anything you don't eat.");
    await type(wren.page, 'diet add meat', "You don't eat meat. Anyone with you can see that.");
    await type(wren.page, 'diet add milk and eggs', /You don't eat [^.]*milk or eggs\. Anyone with you can see that\./);
    await type(wren.page, 'introduce', /introduce/i);
    from = await mark(wren);
    await type(iffy.page, `diet ${wren.name}`, /doesn't eat meat, milk or eggs\./);
    await shot(iffy.page, 'e2-diet');
    await wren.page.waitForTimeout(2_000);
    expect((await transcript(wren.page)).slice(from)).not.toMatch(/diet|looks/i);
  });

  test('f · the card of a pizza, a stew and a loaf half eaten', async ({ browser }) => {
    const wren = await person(browser, 'Odile', CAFE);
    const card = (name: RegExp) => wren.page.getByTestId('inspection-body').filter({ hasText: name }).first();
    const pie = await put(wren, '/goods/cuisine/thing/food/red-pizza', PIE);
    await type(wren.page, `eat 2 slices from #${pie} --quick`, 'You eat two slices of red pizza with your fingers.');
    await type(wren.page, `look #${pie}`, /Six (?:ragged )?slices are left\./);
    await expect(card(/Six (?:ragged )?slices are left\./)).toBeVisible();
    await shot(wren.page, 'f1-pizza');
    const bowl = await put(wren, `${ITEMS}bowl`, STEW);
    await type(wren.page, `look #${bowl}`, 'a thick brown stew of roots and meat');
    await expect(card(/a thick brown stew of roots and meat/)).toBeVisible();
    await shot(wren.page, 'f2-stew');
    // Four slices of bread are somebody else's dinner: she has had her pizza.
    const bram = await person(browser, 'Bram', CAFE);
    const loaf = await put(bram, '/goods/cuisine/thing/food/lean-loaf');
    await type(bram.page, `eat 4 slices from #${loaf} --quick`, /You eat four slices of [a-z ]+ with your fingers\./);
    await type(wren.page, `look #${loaf}`, /Four (?:ragged )?slices are left\./);
    await expect(card(/Four (?:ragged )?slices are left\./)).toBeVisible();
    await shot(wren.page, 'f3-loaf');
  });

  test('g · out by the account menu, and in again on the cushions', async ({ browser }) => {
    const wren = await person(browser, 'Perrin', LOUNGE);
    await type(wren.page, 'sit', 'You sit down on the cushions.');
    await wren.page.locator('button', { hasText: wren.name }).first().click();
    await wren.page.getByText('Sign out', { exact: true }).click();
    await expect(wren.page.getByPlaceholder('Enter command...')).toBeHidden({ timeout: 20_000 });
    await shot(wren.page, 'g1-signed-out');
    await wren.page.waitForTimeout(8_000);
    const { state } = await mintSession({ handle: wren.handle, withCharacter: true });
    const { context, page } = await enterWorld(browser, state, { viewport: { width: 1600, height: 1000 } });
    opened.push(context);
    await page.waitForTimeout(3_000);
    await shot(page, 'g2-back');
    await reads(page, /./, 0);
    await type(page, 'look here', 'floor cushions stitched with fans');
  });
});
