/**
 * ⭐ The food and drink blocking drive: 36 numbered steps, one test each, whose
 * title says what it is. 30 was the `diet` command's and went with it.
 *
 * - An assertion tagged `[player]` reads what a player's own verb said. What the
 *   player had in reach was handed to them (`hand`), and a dish their hands had not
 *   learned was given them as learned (`recipe-made:<dish>`): staging, never proof.
 * - `says(text, line)` is an approved line word for word, `{who}` standing for
 *   whoever the reader takes them for. `never(text, pattern, sample)` is a thing that
 *   must not be said; `sample` is a sentence the pattern must catch, so a pattern that
 *   could catch nothing fails at once.
 * - ⭐ B2: `FOOD_B2=1` appends a mark to every approved line and checks them softly, so
 *   such a run must fail every line of every step. A step that passes one is blind.
 * - Two more stand *beside* a numbered one: the staff's own pie, and Dave covering the bar.
 * - Every step stands alone (`vitest -t '^.*step 11 '`), but 36, which restarts the world
 *   and so comes last. 23 and 32 want a fresh world. How to run it: `docs/testing.md`.
 *
 * ⚠ It names the bar, the lounge and its kitchen, Market Street's grocer, and the
 * testbed's market, cookhouse and bakery: the menu, the free pizza and
 * the cookhouse are the subject, and the scaffold has no copy (`lint:wire-content`).
 */

import { describe as suite, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  engagementIdOf,
  isOwnedTestWorld,
  advanceWorldClock,
  advanceToHour,
  fundedAccount,
  hand,
  nourish,
  nourishCast,
  restartWorld,
  stage,
  HALL,
  SHOP,
  TESTBED,
  YARD,
  worldClockNow,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "drinks the bar's rail down and spends its kitchen's flour, burns the cookhouse's and the bakery's logs and dirties their crockery, " +
  "teaches Tolla's palate, orders a regular's round, and leaves pies on the lounge's table";

declareFile({
  file: 'food-and-drink.dirty.wire.test.ts',
  packs: [
    'cuisine',
    'platform',
    'nature',
    'furniture',
    'tableware',
    'cultures',
    'arcana',
    'water',
    'morality-commons',
    'panterasbox-lounge',
    'eternal-city',
    'test-fixtures',
    'trade-hospitality',
    'trade-farming',
    'trade-ranching',
    'trade-cooking',
    'trade-baking',
    'trade-milling',
    'trade-malting',
    'trade-brewing',
    'trade-dairying',
    'trade-winemaking',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where and what ───────────────────────────────────────────────────────────

const LOUNGE = '/world/lounge';
const BAR = '/world/lounge/place/bar';
const KITCHEN = '/world/lounge/place/kitchen';
const RESTROOM = '/world/lounge/place/restroom';
const WARREN = '/world/lounge/idea/warren';
const STEW = '/world/lounge/agent/stew';
const TOLLA = '/world/lounge/agent/tolla';
const DAVE = '/world/lounge/agent/dave';
const HOUSE = '/world/lounge/idea/business';
const GROCER = '/world/eternal-city/grocer';
const SKIN = '/world/terminus/city/general-store/thing/waterskin';

const TERMINUS = '/world/terminus';
const COOKHOUSE = '/world/terminus/city/hearthworks/place/cookhouse';
const CROWSFOOT = '/world/terminus/city/goods-yards/crowsfoot/place/floor';
const BAKERY = '/world/terminus/city/market/bakery';
const DELIGHT = '/world/terminus/country/hearts-delight';
const CAFE = '/world/terminus/city/market/cafe';
const SQUARE = '/world/terminus/city/market/square';

const FOOD = '/goods/cuisine/thing/';
const FOODSTUFF = '/goods/cuisine/idea/material/';
const COOK = '/trade/cooking/thing/';
const DAIRY = '/trade/dairying/thing/';
const MATTER = '/nature/idea/material/';
const COOKED = '/platform/idea/material/cooked';
const TOMATO = '/goods/cuisine/idea/material/vegetable/tomato';

// ── reading ──────────────────────────────────────────────────────────────────

const B2 = process.env.FOOD_B2 === '1';
const check = B2 ? expect.soft : expect;
/** Whoever a stranger sees: *a human*, *a troll*, or a name they were given. */
const WHO = "(?:[Aa]n? [a-z]+|[A-Z][\\w'-]*(?: [A-Z][\\w'-]*)*(?: \\d+)?)";

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

const log = (label: string, text: string): void => console.info(`[food] ${label}: ${text.slice(0, 1600)}`);

/** An approved line, word for word. */
function says(text: string, line: string): void {
  const pattern = line
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\\{who\\\}/g, WHO);
  check(text, `wants: ${line}`).toMatch(new RegExp(pattern + (B2 ? ' ⟂B2' : '')));
}
/** What must not be said; `sample` proves the pattern can catch it. */
function never(text: string, pattern: RegExp, sample: string): void {
  expect(sample, 'the pattern catches nothing').toMatch(pattern);
  check(B2 ? `${text} ${sample}` : text, `must not say ${pattern}`).not.toMatch(pattern);
}

const opened: Session[] = [];
let founder: Session;
/** Whose ground each of them stands on: a founder's read of a body is made as that ground's holder. */
const groundOf = new Map<Session, string>();

/** Somebody new, dressed and fed, at `place`. */
async function person(name: string, place: string, ...seats: string[]): Promise<Session> {
  const s = await Session.open(uniqueHandle(`food-${name}`), { startLocation: place, committees: [TESTBED, ...seats] });
  opened.push(s);
  groundOf.set(s, [LOUNGE, TERMINUS, TESTBED].find((p) => place.startsWith(p)) ?? TESTBED);
  await s.drainProse();
  // Everything here is read by its name, whatever the hour.
  await s.cmd('testharness light bright');
  return s;
}
async function leaves(...sessions: Session[]): Promise<void> {
  for (const s of sessions) if (s.isOpen()) s.close();
  await new Promise((r) => setTimeout(r, 1_000));
}

/** The clock, forward; ⚠ the founder is a body too, and one that starves over the drive's days can lift nothing. */
async function jump(by: string): Promise<void> {
  await advanceWorldClock(by);
  await nourish(founder);
}
async function untilHour(hour: number): Promise<void> {
  await advanceToHour(hour);
  await nourish(founder);
}

interface Said {
  r: CommandResult;
  text: string;
}
/** Type it, wait out what it starts (a meal aside: `begins`), and answer with all it said. A question is answered `answer`. */
async function say(s: Session, line: string, opts: { ms?: number; begins?: boolean; answer?: unknown; actMs?: number; jump?: string } = {}): Promise<Said> {
  await s.drainProse();
  let done = false;
  const typed = s.cmd(line, { timeoutMs: 120_000 }).finally(() => (done = true));
  typed.catch(() => undefined);
  while (!done) {
    const id = (await s.awaitPrompt(250).catch(() => null))?.promptId;
    if (!id) continue;
    if (opts.answer === undefined) s.cancelPrompt(id);
    else s.answerPrompt(id, opts.answer);
  }
  const r = await typed;
  const began = !opts.begins && r.notes.some((n) => n.kind === 'engagement-started');
  if (began) {
    // Work of ten game minutes, and nothing to see in the middle of it.
    if (opts.jump) await jump(opts.jump);
    await s.awaitActivity(engagementIdOf(r), opts.actMs ?? 120_000);
  }
  // ⚠ All of it since the line was typed: an act that ends during a clock jump says so then.
  const own = await r.said();
  let text = squash(await s.listen(opts.ms ?? 400, { sinceDrain: true })) || squash(own);
  // ⚠ An act's last line comes when its work is written, which is after it is over: only its first has been heard so far.
  if (began && !/declined/.test(r.status)) {
    // Somebody else's business in the room is not it: once anything has been heard, two seconds more for a line of theirs.
    const since = (): string => text.replace(squash(own), '').trim();
    for (let i = 0, quiet = 0; i < 16 && quiet < 4 && !/\bYou [a-z]/.test(since()); i++) {
      if (since()) quiet++;
      text = `${text} ${squash(await s.listen(500, { sinceDrain: true }))}`.trim();
    }
  }
  log(`${s.handle.replace(/^wire-food-/, '')} > ${line} (${r.status})`, text);
  return { r, text };
}
/** What they read of it, unasked, since their last drain. */
async function hears(s: Session, ms = 1_500): Promise<string> {
  const text = squash(await s.listen(ms, { sinceDrain: true }));
  log(`${s.handle.replace(/^wire-food-/, '')} hears`, text);
  return text;
}
/** They do it, and `watcher` reads it: what each was told. */
async function seen(watcher: Session, s: Session, line: string, opts: Parameters<typeof say>[2] = {}): Promise<Said & { peer: string }> {
  await watcher.drainProse();
  const done = await say(s, line, opts);
  return { ...done, peer: await hears(watcher) };
}

/** The founder's `eval` in `parcel`, its value JSON-shaped. */
async function ev<T = unknown>(expr: string, parcel = LOUNGE): Promise<T> {
  await founder.drainProse();
  const r = await founder.cmd(`eval --parcel ${parcel} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`, { timeoutMs: 120_000 });
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  let said = (await r.said()).trim();
  for (let i = 0; i < 20 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) said += `\n${await founder.listen(1_000)}`;
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${expr}\n${said.slice(-600)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}
const byId = (id: string): string => `StuffApi.findById('${id}')`;
const at = (path: string): string => `StuffApi.findByTemplatePath('${path}')`;
/** These places, standing: one nobody has walked to is not in memory until something needs it. */
const standing = (...places: string[]): Promise<unknown> => Promise.all(places.map((place) => stage(place)));
const founderAt = async (place: string): Promise<unknown> => say(founder, `goto ${place}`);
const idOf = async (s: Session): Promise<string> => String((await s.queryOne('me', 'ref'))?.stuffId);

/** What presses one of the cast, and where they stand with it: why somebody asked for a beat did nothing. */
/** One beat of somebody's duty, now, by what they are and never by name. */
const beatOf = (id: string, duty: string): Promise<unknown> => ev(`${byId(id)}.fireBeat('/lib/behavior/${duty}')`);

/** One beat of a duty of Stew's, now. (`testharness beat` names players only, and refuses him.) */
const beatStew = (duty: 'caters'): Promise<unknown> => ev(`${at('/world/lounge/agent/stew')}.fireBeat('/lib/behavior/${duty}')`);

const presses = (id: string): Promise<unknown> =>
  ev(`((b) => ({ at: b.getContainer()?.getTemplatePath() ?? null, worst: b.worstDiscomfort(), shift: b.shiftState(), conscious: b.getConsciousness(), busy: b.getEngagements().map((e) => e.type) }))(${byId(id)})`);

/**
 * What each of the bar's people has to pay with: the accounts their cards draw on, their own account, and what is in it.
 * The house's own is there too, for the one who buys with it. ⚠ Every one is a promise a restart has to keep.
 */
type Purse = [who: string, cards: string[], account: string, minor: number];
const purses = (): Promise<Purse[]> =>
  ev(`Promise.all(['tolla','bev','wren','jory','ambrose','dave'].map((n) => StuffApi.findByTemplatePath('/world/lounge/agent/' + n)).map(async (b) => { const id = await BankingApi.primaryAccountIdOf(b.getIdentityPath()); return [b.getTemplatePath().split('/').pop(), b.getCarriedContents().filter((c) => c.getTemplatePath() === '/platform/thing/issued/PaymentCard').map((c) => [...c.getCredential('payment').getLinkedAccounts()].join('+')).sort(), id, id ? BankingApi.balanceOf(id).minor : 0]; }))`);

/** What they carry, by id. */
const carried = async (s: Session): Promise<string[]> =>
  (await s.query('me:I', { fields: 'ref' })).flatMap((r) => (typeof r.stuffId === 'string' ? [r.stuffId] : []));
/** They do it, and answer with the id of what came to hand by it. */
async function getting(s: Session, line: string, opts: Parameters<typeof say>[2] = {}): Promise<Said & { id: string }> {
  const before = new Set(await carried(s));
  const done = await say(s, line, opts);
  const id = (await carried(s)).find((x) => !before.has(x)) ?? '';
  return { ...done, id };
}

/** Handed over, and set down in reach. */
async function put(s: Session, path: string, data?: Record<string, unknown>): Promise<string> {
  const id = await hand(s, path, data);
  await s.cmd(`drop #${id}`);
  return id;
}
/** So much of a thing that pours, in a pail of its own, set down in reach. */
const pailOf = (s: Session, material: string, liters: number): Promise<string> => put(s, '/trade/coopering/thing/pail', { interiorMaterial: material, interiorAmount: liters });

const STEW_MAKEUP = [
  { materialPath: `${MATTER}bulk/water`, fraction: 0.4 },
  { materialPath: `${FOODSTUFF}vegetable/root-vegetable`, fraction: 0.35, changes: { cooking: 1 } },
  { materialPath: `${MATTER}food/meat/stew-meat`, fraction: 0.25, changes: { cooking: 1 } },
];
/** A bowl of the stew somebody else made, at `kelvin`. */
const stewData = (more: Record<string, unknown> = {}): Record<string, unknown> => ({
    interiorMaterial: COOKED,
    interiorAmount: 0.4,
    interiorPayload: { recipeId: 'hearty-stew', keywords: ['stew', 'hearty-stew'], appearance: 'a thick brown stew of roots and meat', grade: 'fair', makeup: STEW_MAKEUP },
    ...more,
  });
const bowlOfStew = (s: Session, more: Record<string, unknown> = {}): Promise<string> => hand(s, '/goods/tableware/thing/bowl', stewData(more));

/** Staged: so much dirt on their hands; 0 washes them. */
const dirtyHands = async (s: Session, amount: number): Promise<unknown> => founder.cmd(`testharness soil ${s.handle} feces ${amount}`);

/** Staged: a cook's hand, and the dishes it has made once already. */
async function cook(s: Session, dishes: readonly string[], ...disciplines: string[]): Promise<void> {
  for (const d of disciplines.length ? disciplines : ['cooking']) expectOk(await founder.cmd(`testharness competence ${s.handle} ${d} proficient`));
  const id = await idOf(s);
  for (const dish of dishes) {
    await ev(`${byId(id)}.recordChronicleOnce('recipe-made:${dish}', { kind: 'deed', text: 'Learned to make ${dish}.', tags: ['recipe'] })`, groundOf.get(s));
  }
}
/** A fire under the cook's pots: fed, lit, a window open. */
async function lit(s: Session, oven: string): Promise<void> {
  await s.cmd('open window');
  for (let i = 0; i < 2; i++) {
    const log = await hand(s, '/goods/tools/thing/dry-log');
    // A bed that is full already takes no more: it goes on the floor.
    if ((await s.cmd(`stoke #${log} into ${oven}`)).status !== 'ok') await s.cmd(`drop #${log}`);
  }
  await say(s, `light ${oven}`, { ms: 1_000 });
  await say(s, `damper wide at ${oven}`);
  const look = await say(s, `look ${oven}`);
  log('the fire', look.text);
}

const SWEET_CREAM = [
  { materialPath: '/trade/dairying/idea/material/cream', fraction: 0.83 },
  { materialPath: '/trade/sugar/idea/material/sugar', fraction: 0.17 },
];
const BROTH = [
  { materialPath: `${MATTER}bulk/water`, fraction: 0.94 },
  { materialPath: `${MATTER}food/meat/stew-meat`, fraction: 0.05, changes: { cooking: 1 } },
  { materialPath: `${MATTER}mineral/salt`, fraction: 0.01 },
];
const PICKLE = [
  { materialPath: '/goods/cuisine/idea/material/vegetable/cucumber', fraction: 0.6 },
  { materialPath: '/trade/winemaking/idea/material/wine-vinegar', fraction: 0.25 },
  { materialPath: `${MATTER}bulk/water`, fraction: 0.14 },
  { materialPath: `${MATTER}mineral/salt`, fraction: 0.01 },
];
const DOUGH = [
  { materialPath: '/trade/milling/idea/material/food/cereal/wheat-flour', fraction: 0.6 },
  { materialPath: `${MATTER}bulk/water`, fraction: 0.39 },
  { materialPath: `${MATTER}mineral/salt`, fraction: 0.01 },
];
/** A pizza as a hand made one: its parts, so that it has a taste. */
const PIE: Record<string, unknown> = {
  recipe: 'pizza',
  portions: 8,
  portionNoun: 'slice',
  makeup: [
    { materialPath: '/trade/baking/idea/material/food/dough/dough', fraction: 0.55 },
    { materialPath: '/trade/dairying/idea/material/hard-cheese', fraction: 0.25 },
    { materialPath: TOMATO, fraction: 0.2 },
  ],
};
/** What a pizza is made of, for so many pies, and an oven hot enough for one. */
async function pizzeria(s: Session, pies: number, opts: { sauce?: boolean } = {}): Promise<void> {
  await lit(s, '"domed oven"');
  await pailOf(s, '/trade/baking/idea/material/food/dough/dough', 0.45 * pies);
  if (opts.sauce !== false) {
    await put(s, '/goods/tableware/thing/bowl', {
      interiorMaterial: COOKED,
      interiorAmount: 0.2 * pies,
      interiorPayload: {
        recipeId: 'tomato-sauce',
        grade: 'fair',
        makeup: [{ materialPath: TOMATO, fraction: 1 }],
      },
    });
  }
  await put(s, `${DAIRY}wheel`);
  await put(s, `${COOK}oil-bottle`, { interiorMaterial: '/trade/cooking/idea/material/olive-oil', interiorAmount: 0.5 });
  for (let i = 0; i < pies; i++) await put(s, `${FOOD}produce/kitchen-herb/basil`);
}

/** The id of what `name` is, where they stand. */
async function find(s: Session, name: string): Promise<string> {
  const row = (await s.query('~peers', { fields: ['ref', 'displayName'] })).find((r) => new RegExp(name, 'i').test(String((r as { displayName?: string }).displayName ?? '')));
  expect(row, `no ${name} here`).toBeTruthy();
  return String((row as { stuffId?: string }).stuffId);
}
/** Whichever ground it stands on answers. */
async function evOf<T>(expr: string): Promise<T> {
  for (const ground of [TESTBED, TERMINUS]) {
    const got = await ev<T>(expr, ground).catch(() => undefined);
    if (got !== undefined) return got;
  }
  return ev<T>(expr, LOUNGE);
}
/**
 * ⭐ A span, staged: whatever works or spoils in it last looked at the clock `days`
 * ago, so its next read lives them all at the temperature it stands at. The world's
 * clock does not move (a fortnight's jump is a soak step).
 */
const stands = (id: string, days: number): Promise<unknown> =>
  evOf(
    `((x, s) => { if ('maturationClockStamp' in x) x.maturationClockStamp -= s; if ('freshnessClockStamp' in x) x.freshnessClockStamp -= s; ` +
      `const slot = MixinApi.isBulkable(x) && x.hasInteriorBulk() ? x.getBulk('interior') : null; const p = slot?.getPayload(); ` +
      `if (p?.freshness) slot.setPayload({ ...p, freshness: { ...p.freshness, stamp: p.freshness.stamp - s } }); return true; })(${byId(id)}, ${days * 86_400})`,
  );

/** Somebody who came in by the door, so that they were raised somewhere (a wire login has no childhood): they stand in the lounge. */
async function raised(name: string): Promise<Session> {
  const called = name + String(Date.now()).slice(-3).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);
  const s = await Session.embody(uniqueHandle('food-raised'), { name: called });
  // Signed out and in again, so that it answers to its handle like anybody else's.
  await s.signOut();
  const back = await Session.open(s.handle, { startLocation: BAR });
  opened.push(back);
  groundOf.set(back, LOUNGE);
  // Staging finds a character by name, and this one's is not its account's.
  back.handle = called;
  await back.drainProse();
  return back;
}
/** A mouthful or two of a dish they have never had: a meal in seconds. */
const scrapOf = (s: Session, dish: string): Promise<string> =>
  hand(s, '/goods/tableware/thing/bowl', {
    interiorMaterial: COOKED,
    interiorAmount: 0.05,
    interiorPayload: { recipeId: dish, keywords: [dish], appearance: `a little ${dish.replace('-', ' ')}`, grade: 'fair', makeup: STEW_MAKEUP },
  });

/** When the warren opens another lounge room, and when it closes one. */
const rooms = (opts: { budThreshold?: number; mergeWatermark?: number; reapGraceMs?: number }): Promise<unknown> => ev(`(${at(WARREN)}.setThresholds(${JSON.stringify(opts)}), true)`);
/** The things in `rooms` that `which` picks, out of the way: a founder may shift what is theirs or nobody's, and do away with none of it. */
const aside = (rooms: string, which: string, to = RESTROOM, parcel = LOUNGE): Promise<unknown> =>
  ev(`(() => { for (const t of ${rooms}.flatMap((r) => r.getContents()).filter(${which})) ContainmentApi.move(t, ${at(to)}); return true; })()`, parcel);
/** The plates, forks and mugs whoever ate at `place` before left there. */
const clearTables = (place: string, to = SQUARE, parcel = TERMINUS): Promise<unknown> =>
  aside(`[${at(place)}]`, `(x) => ['/cutlery/', '/items/', '/serving-vessel/'].some((k) => (x.getTemplatePath() ?? '').includes(k))`, to, parcel);
/** Every pie in the lounge and the kitchen, gone. */
const clearPies = async (): Promise<unknown> => {
  await standing(KITCHEN);
  return aside(`[...${at(WARREN)}.getMembers(), ${at(KITCHEN)}]`, `(x) => /-pizza$/.test(x.getTemplatePath() ?? '')`);
};

/** What came of a mouthful, by the sentence of liking in it: 0 revolting · 1 disliked · 2 nothing said · 3 liked · 4 delicious. */
const likingOf = (said: string): number =>
  /It is revolting/.test(said) ? 0 : /do(?:es)? not like it|unpleasant|not much to your liking/.test(said) ? 1 : /You like it|It goes down well/.test(said) ? 3 : /It is delicious/.test(said) ? 4 : 2;
/** How many portions `look` says are left. */
const portionsIn = (said: string): string => /[A-Z][a-z]+ (?:ragged )?slices? (?:is|are) left\./.exec(said)?.[0] ?? '';
/** What `assess` calls a gut that has caught something. */
const ILL = /poison|salmonell|infect|sick|cramp|nause|fever|flux|dysent|cholera|typhoid|gut/i;

const BANDS = ['barely', 'faintly', 'clearly', 'strongly', 'overpoweringly'];
/** How strongly a mouthful is said to be `taste`: 0 for not at all, 5 for overpoweringly. */
const strengthOf = (said: string, taste: string): number =>
  1 + BANDS.indexOf(new RegExp(`(${BANDS.join('|')}) ${taste}`, 'i').exec(said)?.[1]?.toLowerCase() ?? '');
/** What the tongue said of it, and nothing else. */
const tongue = (said: string): string => /It tastes [^.]*\./.exec(said)?.[0] ?? '';

// A founder's `eval` reads as the holder of the ground they stand on: every step begins in the hall.
beforeEach(async () => {
  // ⚠ A step stopped at its time limit leaves the founder's last line unanswered, and every step after it would
  // fail at its first word: the answer is waited for, and that one step is red alone.
  for (let i = 0; ; i++) {
    try {
      await founderAt(HALL);
      return;
    } catch (err) {
      if (i >= 60 || !/still in flight/.test(String(err))) throw err;
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
}, 600_000);

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: HALL, wizard: true, committees: [LOUNGE, TERMINUS, TESTBED] });
  await founder.drainProse();
  await founder.cmd('settings set eval.timeoutMs 60000');
}, 600_000);

afterAll(async () => {
  for (const s of opened) if (s.isOpen()) s.close();
  if (founder?.isOpen()) founder.close();
});

suite.skipIf(!isOwnedTestWorld())('food and drink: the blocking drive', () => {
  // ── the bar ────────────────────────────────────────────────────────────────

  it('step 1 [player] · each of five drinks at the bar reads as what went into it', async () => {
    const handle = uniqueHandle('food-patron');
    await fundedAccount(handle, 60, 'food drive: an evening at the bar');
    const s = await Session.open(handle, { startLocation: BAR });
    opened.push(s);
    const drinks: Array<[string, RegExp[], RegExp]> = [
      ['old-fashioned', [/sweet/, /bitter/, /warming|burning on the way down/], /whiske?y|sugar|bitters/i],
      ['pint', [/bitter/], /ale|beer|malt/i],
      ['daiquiri', [/sour/, /sweet/], /lime|rum|syrup/i],
      ['gin-tonic', [/sweet/, /bitter/, /fizzy/], /gin|tonic/i],
      ['glass-of-red', [/sour/, /dry/], /wine|grape/i],
    ];
    const read: string[] = [];
    for (const [drink, tastes] of drinks) {
      const got = await getting(s, `order ${drink}`);
      expectOk(got.r);
      expect(got.id, `no ${drink} came to hand: ${got.text}`).not.toBe('');
      const { text } = await say(s, `taste #${got.id}`);
      for (const taste of tastes) check(tongue(text), `${drink} reads as its ingredients`).toMatch(B2 ? /never/ : taste);
      read.push(tongue(text));
      await say(s, `put #${got.id} on bar`);
    }
    // Five drinks, five different mouthfuls.
    expect(new Set(read).size, read.join('\n')).toBe(drinks.length);
    // Somebody else's card pays for nothing: the patron's, with money behind it, lent to somebody who has none.
    const finder = await person('finder', BAR);
    const card = await hand(s, '/platform/thing/issued/PaymentCard');
    const mine = `BankingApi.primaryAccountIdOf(${byId(await idOf(s))}.getIdentityPath())`;
    expect(await ev(`${mine}.then((id) => { ${byId(card)}.getCredential('payment').linkAccount(id); return ${byId(card)}.getCredential('payment').hasAccount(id); })`)).toBe(true);
    expectOk((await say(s, `give #${card} to #${await idOf(finder)}`)).r);
    expect(await carried(finder)).toContain(card);
    const refused = await getting(finder, 'order pint');
    check(refused.r.status).toBe(B2 ? 'never' : 'declined');
    expect(refused.id, refused.text).toBe('');
    says(refused.text, "That card doesn't draw on an account you can spend from.");
    // …and there was money on it: whose it is buys another.
    expectOk((await say(s, 'order pint')).r);
    await leaves(s, finder);
  }, 900_000);

  it('step 3 [player] · syrup of their own making goes into the daiquiri they mix', async () => {
    const s = await person('syrup', COOKHOUSE);
    await lit(s, 'oven');
    const [sugar, bottle] = [await put(s, '/trade/sugar/thing/sugar-sack'), await put(s, `${COOK}syrup-bottle`)];
    expectOk((await say(s, `pour #${sugar} into pot --amount 0.25L`)).r);
    expectOk((await say(s, 'pour butt into pot --amount 0.25L')).r);
    await say(s, 'heat pot');
    expect((await say(s, `plate pot into #${bottle}`, { ms: 3_000 })).text).toMatch(/You plate up simple syrup/);
    const syrup = (): Promise<number> => ev<number>(`${byId(bottle)}.getBulkAmount('interior').rawValue()`, TERMINUS);
    const had = await syrup();
    // The rest of it, handed over: shaken by hand with their syrup in it.
    const shaker = await put(s, '/trade/hospitality/thing/shaker');
    await put(s, '/trade/hospitality/thing/strainer');
    const coupe = await put(s, '/trade/hospitality/thing/serving-vessel/coupe');
    const rum = await put(s, '/world/eternal-city/merchant/thing/spirit-bottle/light-rum');
    const lime = await put(s, '/trade/hospitality/thing/serving-vessel/juice-bottle', { interiorMaterial: '/trade/hospitality/idea/material/lime-juice', interiorAmount: 0.2 });
    for (const [from, liters] of [[rum, '0.06L'], [lime, '0.025L'], [bottle, '0.015L']] as const) {
      expectOk((await say(s, `pour #${from} into #${shaker} --amount ${liters}`)).r);
    }
    const made = await say(s, `strain #${shaker} into #${coupe}`, { ms: 3_000 });
    expectOk(made.r);
    expect(made.text).toMatch(/Daiquiri/i);
    check((await syrup()) + (B2 ? 9 : 0)).toBeLessThan(had);
    expect(tongue((await say(s, `taste #${coupe}`)).text)).toMatch(/sour[^.]*sweet|sweet[^.]*sour/);
    await leaves(s);
  }, 900_000);

  // ── the cookhouse ──────────────────────────────────────────────────────────

  it('step 4 [player] · a stew with wine, by hand and in one act: the same words', async () => {
    const s = await person('stew', COOKHOUSE);
    await cook(s, []);
    await lit(s, 'oven');
    // `cook` takes whatever will do: no other step's tomatoes. ⚠ The cookhouse's own salt stays: step 13 cooks with it.
    await aside(`[${at(COOKHOUSE)}]`, `(x) => ['produce/', 'food/'].some((k) => (x.getTemplatePath() ?? '').startsWith('${FOOD}' + k))`, SQUARE, TERMINUS);
    const wine = await put(s, '/world/eternal-city/merchant/thing/wine-bottle/red-wine');
    const twice = [];
    for (let i = 0; i < 2; i++) {
      twice.push({ roots: [await put(s, `${FOOD}larder/root-vegetables`), await put(s, `${FOOD}larder/root-vegetables`)], meat: await put(s, '/nature/thing/stew-meat'), bowl: await put(s, '/goods/tableware/thing/bowl') });
    }
    const [mine] = twice;
    await say(s, 'pour butt into pot --amount 0.5L');
    for (const id of [...mine!.roots, mine!.meat]) expectOk((await say(s, `pour #${id} into pot`)).r);
    expectOk((await say(s, `pour #${wine} into pot --amount 0.1L`)).r);
    await say(s, 'heat pot');
    const plated = await say(s, `plate pot into #${mine!.bowl}`);
    expect(plated.text).toMatch(/You've worked out how to cook Hearty Stew/);
    const cooked = await getting(s, 'cook hearty-stew with wine');
    says(cooked.text, 'You cook a hearty stew with red wine.');
    // As cold as the room, both: the first cools while the second cooks, and *scalding* is the fire's word, not the stew's.
    await jump('3 hours');
    const [byHand, inOne] = [await say(s, `taste #${mine!.bowl}`), await say(s, `taste #${cooked.id}`)];
    expect(tongue(byHand.text)).not.toBe('');
    check(tongue(inOne.text) + (B2 ? '⟂' : '')).toBe(tongue(byHand.text));
    await leaves(s);
  }, 900_000);

  it('step 5 [player] · two loaves, one with honey in it: they taste different', async () => {
    const s = await person('loaves', BAKERY);
    await cook(s, ['lean-loaf'], 'baking');
    await lit(s, '"clay oven"');
    await put(s, '/trade/coopering/thing/pail', { interiorMaterial: '/trade/apiculture/idea/material/honey', interiorAmount: 0.3, keywords: ['honey', 'pail'] });
    const dough = { interiorMaterial: '/trade/baking/idea/material/food/dough/proofed-dough', interiorAmount: 1.05, interiorPayload: { recipeId: 'dough', grade: 'fair', makeup: DOUGH } };
    const loaves: string[] = [];
    for (const honey of [0, 4]) {
      const pail = await put(s, '/trade/coopering/thing/pail', dough);
      for (let i = 0; i < honey; i++) expectOk((await say(s, `season #${pail} with honey`, { ms: 100 })).r);
      expectOk((await say(s, 'bake at "clay oven"', { ms: 1_000 })).r);
      const loaf = await getting(s, 'get loaf from "clay oven"');
      expect(loaf.id, loaf.text).not.toBe('');
      loaves.push(tongue((await say(s, `taste #${loaf.id}`)).text));
      await say(s, `drop #${loaf.id}`);
    }
    log('5', JSON.stringify(loaves));
    check(strengthOf(loaves[1]!, 'sweet') - (B2 ? 9 : 0)).toBeGreaterThan(strengthOf(loaves[0]!, 'sweet'));
    await leaves(s);
  }, 900_000);

  it('step 6 [player] · a boiled cut and a seared one: only the seared one is roasted', async () => {
    const s = await person('sear', COOKHOUSE);
    await cook(s, ['seared-cut']);
    await lit(s, 'oven');
    const [boiled, seared] = [await put(s, '/nature/thing/stew-meat'), await put(s, '/nature/thing/stew-meat')];
    const bowl = await put(s, '/goods/tableware/thing/bowl');
    await say(s, 'pour butt into pot --amount 0.5L');
    expectOk((await say(s, `pour #${boiled} into pot`)).r);
    await say(s, 'heat pot');
    await say(s, `plate pot into #${bowl}`);
    const wet = (await say(s, `taste #${bowl}`)).text;
    expectOk((await say(s, `pour #${seared} into skillet`)).r);
    await say(s, 'heat skillet');
    const dish = await put(s, '/goods/tableware/thing/platter');
    await say(s, `plate skillet into #${dish}`);
    const dry = (await say(s, `taste #${dish}`)).text;
    check(dry).toMatch(B2 ? /never/ : /roast/i);
    expect(wet).toMatch(/It tastes|It smells/);
    never(wet, /roast/i, 'It smells clearly of roast meat.');
    await leaves(s);
    // The beast a cut comes off is bled first, into a pail or onto the ground.
    const knacker = await person('knacker', `${DELIGHT}/place/farmstead-yard`, DELIGHT);
    await put(knacker, `${COOK}kitchen-knife`);
    expectOk((await say(knacker, 'draft 3')).r);
    expectOk((await say(knacker, 'slaughter head')).r);
    says((await say(knacker, 'butcher body for liver')).text, 'The blood runs out on the ground: you had nothing to catch it in.');
    await put(knacker, '/trade/coopering/thing/pail');
    expectOk((await say(knacker, 'draft 4')).r);
    expectOk((await say(knacker, 'slaughter head')).r);
    says((await say(knacker, 'butcher last body into pail')).text, 'The blood runs into the pail.');
    await leaves(knacker);
  }, 900_000);

  it('step 7 [player] · a burnt dish, plated, says so to the eye and the tongue', async () => {
    const s = await person('burn', COOKHOUSE);
    await cook(s, ['baked-custard']);
    await lit(s, 'oven');
    for (let i = 0; i < 2; i++) await put(s, '/trade/ranching/thing/egg');
    await pailOf(s, '/trade/ranching/idea/material/food/milk', 0.6);
    await put(s, '/trade/sugar/thing/sugar-sack');
    await put(s, '/goods/tableware/thing/bowl');
    const made = await getting(s, 'cook baked-custard');
    expectOk(made.r);
    const look = (await say(s, `look #${made.id}`)).text;
    const taste = (await say(s, `taste #${made.id}`)).text;
    check(look).toMatch(B2 ? /never/ : /burnt/i);
    check(taste).toMatch(B2 ? /never/ : /burnt/i);
    await leaves(s);
  }, 600_000);

  it('step 8 [player] · onions in butter: sharp after a minute, sweet after an hour', async () => {
    const s = await person('onions', COOKHOUSE);
    await lit(s, 'oven');
    // A low fire: onions sweat for an hour, and burn on a high one.
    await say(s, 'damper banked at oven');
    const onions = await hand(s, `${FOOD}crop/onion`);
    const raw = (await say(s, `taste #${onions}`)).text;
    const pan = await hand(s, `${COOK}cookware/skillet`);
    expectOk((await say(s, `put #${onions} in #${pan}`)).r);
    expectOk((await say(s, `put #${pan} on oven`)).r);
    await jump('2 minutes');
    const brief = (await say(s, `taste #${onions}`)).text;
    await jump('1 hour');
    const long = (await say(s, `taste #${onions}`)).text;
    log('8 raw · brief · an hour', JSON.stringify([tongue(raw), tongue(brief), tongue(long)]));
    check(strengthOf(long, 'sweet') + (B2 ? -9 : 0)).toBeGreaterThan(strengthOf(brief, 'sweet'));
    expect(strengthOf(brief, 'bitter')).toBeGreaterThan(strengthOf(long, 'bitter'));
    await say(s, `get #${pan}`);
    await say(s, `drop #${pan}`);
    await leaves(s);
  }, 900_000);

  it('step 9 [player] · a pizza with toppings, plain, and each thing it will not do', async () => {
    const s = await person('pizza', BAKERY);
    await cook(s, ['pizza', 'baked-custard'], 'baking', 'cooking');
    await pizzeria(s, 5);
    const jar = await put(s, '/world/eternal-city/greengrocer/thing/jar/olives', { open: true });
    for (const f of ['mushroom', 'mushroom', 'mushroom', 'mushroom', 'sweet-pepper', 'apple']) await put(s, `${FOOD}produce/${f}`);
    const with2 = await getting(s, 'cook pizza with olives, mushrooms');
    says(with2.text, 'You cook a red pizza with olives and mushrooms.');
    await say(s, `drop #${with2.id}`);
    // Bare: the plain dish, and nothing optional spent.
    const olives = (): Promise<number> => ev<number>(`${byId(jar)}.getContents().length`, TERMINUS);
    const inJar = await olives();
    const plainPie = await getting(s, 'cook pizza');
    check((await olives()) - (B2 ? 9 : 0)).toBe(inJar);
    says(plainPie.text, 'You cook a red pizza.');
    never(tongue(plainPie.text) + plainPie.text, /with /, 'You cook a red pizza with olives.');
    says((await say(s, 'cook pizza with anchovies')).text, 'There are no anchovies in reach.');
    await put(s, '/goods/tools/thing/dry-log', { shortDescription: 'cobblestone', keywords: ['cobblestone', 'cobblestones'] });
    says((await say(s, 'cook pizza with cobblestones')).text, "A pizza doesn't take cobblestones.");
    says((await say(s, 'cook pizza with olives, mushrooms, pepper, apple')).text, 'A pizza takes up to three toppings.');
    says((await say(s, 'cook baked-custard with olives')).text, "There's nothing to choose in a baked custard.");
    // Which fire, and which pans: the one they name, or nothing.
    says((await say(s, 'cook pizza on "clay oven"')).text, 'Nothing here runs hot enough for that — the forge is cold, or there is no fire at all.');
    says((await say(s, 'cook pizza using basil')).text, "A pizza doesn't take a bunch of basil.");
    says((await say(s, 'cook pizza on "domed oven" with olives and mushrooms')).text, 'You cook a red pizza with olives and mushrooms.');
    // A count is that many: three olives, one topping, the same name.
    const had = await olives();
    says((await say(s, 'cook pizza with 3 olives')).text, 'You cook a red pizza with olives.');
    check(had - (await olives()) + (B2 ? 9 : 0)).toBe(3);
    const short = await say(s, 'cook pizza with 30 olives');
    expect(short.r.status).not.toBe('ok');
    expect(had - (await olives())).toBe(3);
    // A comma parts two names with a space after it or without; and more olives, for the jar is low.
    await put(s, '/world/eternal-city/greengrocer/thing/jar/olives', { open: true });
    says((await say(s, 'cook pizza with olives,mushrooms')).text, 'You cook a red pizza with olives and mushrooms.');
    await leaves(s);
  }, 900_000);

  it('step 10 [player] · cutting: with a knife, without, twice, and a portion carried off', async () => {
    const s = await person('cut', HALL);
    const watcher = await person('cut-eye', HALL);
    const pie = () => put(s, `${FOOD}food/red-pizza`, PIE);
    const [whole, uncut] = [await pie(), await pie()];
    const before = tongue((await say(s, `taste #${whole}`)).text);
    // Without a knife.
    const loaf = await put(s, `${FOOD}food/lean-loaf`);
    const torn = await seen(watcher, s, `cut #${loaf}`);
    says(torn.text, 'You pull the loaf apart into eight ragged slices.');
    says(torn.peer, '{who} pulls the loaf apart.');
    const roast = await put(s, `${FOOD}food/roast-loin`, { portions: 4, portionNoun: 'piece' });
    const rough = await seen(watcher, s, `cut #${roast}`);
    says(rough.text, 'You tear the roast into rough pieces.');
    says(rough.peer, '{who} tears the roast into pieces.');
    // With one.
    await put(s, `${COOK}kitchen-knife`);
    const cut = await seen(watcher, s, `cut #${whole}`);
    says(cut.text, 'You cut the pizza into eight slices.');
    says(cut.peer, '{who} cuts the pizza into slices.');
    says((await say(s, `cut #${whole}`)).text, "It's already in slices.");
    const wheel = await put(s, `${DAIRY}wheel`);
    says((await say(s, `cut #${wheel}`)).text, 'You cut the wheel into eight wedges.');
    // One of them, carried off.
    await watcher.drainProse();
    const slice = await getting(s, `get slice from #${whole}`);
    says(slice.text, 'You take a slice of red pizza.');
    says(await hears(watcher), '{who} takes a slice of red pizza.');
    check(tongue((await say(s, `taste #${slice.id}`)).text) + (B2 ? '⟂' : '')).toBe(before);
    const wedge = await getting(s, `get wedge from #${wheel}`);
    expectOk(wedge.r);
    expect(wedge.id).not.toBe('');
    for (const id of [slice.id, wedge.id]) await say(s, `drop #${id}`);
    says((await say(s, `get slice from #${uncut}`)).text, 'You pull off a ragged slice of red pizza.');
    // Into as many as they say.
    says((await say(s, `cut #${await pie()} into 6`)).text, 'You cut the pizza into six slices.');
    says((await say(s, `cut #${await pie()} into 25`)).text, "You can't cut a red pizza like that.");
    await leaves(s, watcher);
  }, 600_000);

  it('step 11 [player] · salt, a pinch at a time, until it is too much; and each thing you cannot season', async () => {
    const s = await person('salt', HALL);
    const watcher = await person('salt-eye', HALL);
    const bowl = await bowlOfStew(s);
    await say(s, `drop #${bowl}`);
    says((await say(s, `season #${bowl} with salt`)).text, "There's no salt in reach.");
    await put(s, `${FOOD}larder/kitchen-salt`);
    const salty: number[] = [];
    const liked: string[] = [];
    const read = async (): Promise<void> => {
      const { text } = await say(s, `taste #${bowl}`);
      salty.push(strengthOf(text, 'salty'));
      liked.push(text);
    };
    await read();
    for (const pinches of [1, 2, 6, 14]) {
      const done = await seen(watcher, s, `season #${bowl} with salt`, { ms: 100 });
      says(done.text, 'You add a pinch of salt to the stew.');
      says(done.peer, '{who} adds salt to the stew.');
      for (let i = 1; i < pinches; i++) expectOk(await s.cmd(`season #${bowl} with salt`));
      await read();
    }
    // How much is too much is each mouth's own: some bear twice what others do.
    for (let i = 0; i < 6 && !/You do not like it|It is revolting/.test(liked.at(-1)!); i++) {
      for (let k = 0; k < 8; k++) expectOk(await s.cmd(`season #${bowl} with salt`));
      await read();
    }
    log('11 how salty', JSON.stringify(salty));
    for (let i = 1; i < salty.length; i++) expect(salty[i]!, liked[i]).toBeGreaterThanOrEqual(salty[i - 1]!);
    check(salty.at(-1)! - (B2 ? 9 : 0)).toBeGreaterThan(salty[0]! + 1);
    expect(liked[1]).toMatch(/You like it|It is delicious|It goes down well/);
    check(liked.at(-1)!).toMatch(B2 ? /never/ : /You do not like it|It is revolting/);
    says((await say(s, `season #${bowl}`)).text, 'Season it with what?');
    says((await say(s, `season #${bowl} with nutmeg`)).text, "There's no nutmeg in reach.");
    const lantern = await put(s, '/goods/furniture/thing/fixture/storm-lantern');
    says((await say(s, `season #${bowl} with #${lantern}`)).text, "You can't season food with a storm lantern.");
    says((await say(s, 'season chair with salt')).text, "You can't season a wooden chair.");
    // How much, and several at once.
    const plate = await bowlOfStew(s);
    await say(s, `drop #${plate}`);
    await put(s, `${FOOD}produce/spice/black-pepper`);
    says((await say(s, `season #${plate} with 3 salt`)).text, 'You add three pinches of salt to the stew.');
    says((await say(s, `season #${plate} with salt --amount 5g`)).text, 'You add 5 g of salt to the stew.');
    says((await say(s, `season #${plate} with salt and pepper`)).text, 'You add a pinch of salt and a pinch of black pepper to the stew.');
    await leaves(s, watcher);
  }, 900_000);

  it('step 12 [player] · a sauce made earlier is in the pizza: it tastes of what was in the sauce', async () => {
    const s = await person('sauce', BAKERY);
    await cook(s, ['tomato-sauce', 'pizza'], 'cooking', 'baking');
    await pizzeria(s, 1, { sauce: false });
    await put(s, `${COOK}cook-pot`);
    for (let i = 0; i < 6; i++) await put(s, `${FOOD}produce/tomato`);
    await put(s, `${FOOD}crop/garlic`);
    await put(s, '/goods/tableware/thing/bowl');
    const sauce = await getting(s, 'cook tomato-sauce');
    says(sauce.text, 'You cook a tomato sauce.');
    const picked = (await say(s, `taste #${sauce.id}`)).text;
    expect(picked).toMatch(/You pick out [^.]*tomato/);
    await say(s, `drop #${sauce.id}`);
    const pie = await getting(s, 'cook pizza');
    says(pie.text, 'You cook a red pizza.');
    const { text } = await say(s, `taste #${pie.id}`);
    check(text).toMatch(B2 ? /never/ : /You pick out [^.]*tomato/);
    // What was in the sauce, and not *sauce*: it is no ingredient of anything.
    never(text, /tomato sauce/, 'You pick out dough and tomato sauce.');
    await leaves(s);
  }, 900_000);

  it('step 13 [player] · fried potatoes, and the oil is still in its crock', async () => {
    const s = await person('fry', COOKHOUSE);
    await cook(s, ['fried-potatoes']);
    await lit(s, 'oven');
    const crock = await pailOf(s, '/trade/cooking/idea/material/olive-oil', 0.8);
    for (let i = 0; i < 6; i++) await put(s, `${FOOD}crop/potato`);
    for (let i = 0; i < 3; i++) await put(s, '/goods/tableware/thing/plated-dish');
    const oil = async (): Promise<number> => ev<number>(`${byId(crock)}.getBulkAmount('interior').rawValue()`, TERMINUS);
    const before = (await say(s, `look #${crock}`)).text;
    const had = await oil();
    const made = await getting(s, 'cook fried-potatoes');
    expectOk(made.r);
    // A mouth names four things at most, and one tongue in some has richness fourth: the salt is there all the same,
    // and as much of it as the recipe puts in, whatever that tongue makes of it.
    expect((await say(s, `taste #${made.id}`)).text).toMatch(/salty|You pick out [^.]*\bsalt\b/);
    const salt = await ev<number>(`(${byId(made.id)}.getBulkPayload('interior')?.makeup ?? []).filter((e) => /\\/salt$/.test(e.materialPath)).reduce((n, e) => n + e.fraction * 1000, 0)`, TERMINUS);
    log('13 salt, g/kg', String(salt));
    check(salt - (B2 ? 99 : 0)).toBeGreaterThan(5);
    const after = (await say(s, `look #${crock}`)).text;
    log('13 the crock', JSON.stringify([before, had, after, await oil()]));
    check(await oil() - (B2 ? 9 : 0)).toBeGreaterThan(had * 0.9);
    expect(after).toMatch(/It holds/);
    // The fire and the pan they name.
    const pan = await put(s, `${COOK}cookware/skillet`);
    says((await say(s, `cook fried-potatoes on oven using #${pan}`)).text, 'You cook fried potatoes.');
    const bottle = await put(s, `${COOK}oil-bottle`, { interiorMaterial: '/trade/cooking/idea/material/olive-oil', interiorAmount: 0.2 });
    says((await say(s, `cook fried-potatoes using #${bottle}`)).text, "Fried potatoes don't take an oil bottle.");
    await leaves(s);
  }, 600_000);

  // ── what works by itself ───────────────────────────────────────────────────

  it('step 2 [staged] · barley off the field to ale: steeped, malted, ground, mashed and pitched, each wait staged', async () => {
    const s = await person('malt', CROWSFOOT);
    const floor = await find(s, 'malting floor');
    // Whatever an earlier run left on it.
    await ev(`(${byId(floor)}.setBulkMaterial('interior', null), true)`, TERMINUS);
    for (let i = 0; i < 2; i++) {
      const pail = await hand(s, '/trade/coopering/thing/pail', { interiorMaterial: `${MATTER}bulk/water`, interiorAmount: 10.5, interiorCapacity: 12 });
      expectOk((await say(s, `pour #${pail} into #${floor}`)).r);
      await s.cmd(`drop #${pail}`);
    }
    const barley = await put(s, `${FOOD}crop/barley`);
    const steeped = await say(s, `steep #${barley} in #${floor}`, { ms: 2_000, jump: '10 minutes' });
    says(steeped.text, 'You set a sack of barley to steep in the malting floor.');
    // Nobody taught them: the hands learn it by doing it.
    expect(steeped.text).toMatch(/You've worked out how to make Steep barley/);
    expect((await say(s, `look #${floor}`)).text).toMatch(/swollen, water-dark barley/);
    await stands(floor, 8);
    expect((await say(s, `look #${floor}`)).text).toMatch(/a warm, rooty mat of chitted barley/);
    // Dried over a slow fire.
    const pot = await put(s, `${COOK}cook-pot`, { interiorCapacity: 40 });
    expectOk((await say(s, `pour #${floor} into #${pot} --amount 20L`)).r);
    await lit(s, 'kiln');
    expectOk((await say(s, `heat #${pot}`)).r);
    const sack = await put(s, '/trade/malting/thing/malt-sack');
    expect((await say(s, `plate #${pot} into #${sack}`)).text).toMatch(/You plate up malt\./);
    // Ground by hand, as far as one pair of arms goes at a time.
    let ground = 0;
    for (let i = 0; i < 6 && ground < 2; i++) {
      await nourish(s);
      if ((await say(s, `mill #${sack}`, { jump: '1 hour' })).r.status === 'ok') ground++;
      // Worn out: they sit an hour and go back to it.
      else await jump('1 hour');
    }
    expect(ground).toBe(2);
    const grist = await find(s, 'grist sack');
    // Mashed, and into the vat.
    const tun = await put(s, `${COOK}cook-pot`, { interiorCapacity: 40 });
    expectOk((await say(s, `pour #${grist} into #${tun} --amount 4L`)).r);
    for (let i = 0; i < 2; i++) {
      const pail = await hand(s, '/trade/coopering/thing/pail', { interiorMaterial: `${MATTER}bulk/water`, interiorAmount: 9, interiorCapacity: 12 });
      expectOk((await say(s, `pour #${pail} into #${tun} --amount 8L`)).r);
      await s.cmd(`drop #${pail}`);
    }
    await say(s, `stir #${tun}`);
    const bucket = await put(s, '/trade/brewing/thing/wort-bucket');
    await say(s, `plate #${tun} into #${bucket}`, { ms: 4_000 });
    expect((await say(s, `look #${bucket}`)).text).toMatch(/a sweet amber wort/);
    const vat = await hand(s, '/trade/brewing/thing/vat');
    expectOk((await say(s, `pour #${bucket} into #${vat}`)).r);
    expectOk((await say(s, `pour #${await hand(s, '/trade/brewing/thing/jar-of-barm')} into #${vat} --amount 0.1L`)).r);
    await say(s, `look #${vat}`);
    await stands(vat, 5);
    const ale = (await say(s, `look #${vat}`)).text;
    check(ale).toMatch(B2 ? /never/ : /a foamy amber ale/);
    await say(s, `open #${vat}`);
    expect((await say(s, `taste #${vat}`)).text).toMatch(/It smells [^.]*(?:alcohol|beer)/);
    await leaves(s);
  }, 1_200_000);

  it('step 14 [staged] · cucumbers in vinegar for a fortnight, beside fresh ones: the pickles are sound', async () => {
    const s = await person('pickle', HALL);
    await cook(s, ['pickled-cucumbers']);
    await put(s, `${COOK}cook-pot`);
    for (let i = 0; i < 3; i++) await put(s, `${FOOD}produce/cucumber`);
    await pailOf(s, '/trade/winemaking/idea/material/wine-vinegar', 0.5);
    await pailOf(s, `${MATTER}bulk/water`, 0.5);
    for (const x of [`${FOOD}larder/kitchen-salt`, '/trade/sugar/thing/sugar-sack', `${FOOD}crop/garlic`, `${FOOD}produce/spice/mustard`]) await put(s, x);
    // Held: glass set down on a floor is glass broken.
    const jar = await hand(s, `${COOK}preserve-jar`);
    expectOk((await say(s, 'cook pickled-cucumbers')).r);
    const fresh = await put(s, `${FOOD}produce/cucumber`);
    await stands(jar, 14);
    await stands(fresh, 14);
    const pickled = (await say(s, `taste #${jar}`)).text;
    const old = (await say(s, `taste #${fresh}`)).text;
    check(pickled).toMatch(B2 ? /never/ : /sour/);
    never(pickled, /rot|mold|spoiled|revolting/i, 'It smells strongly of rot. It is revolting.');
    check(old).toMatch(B2 ? /never/ : /rot|revolting/i);
    await leaves(s);
  }, 600_000);

  it('step 15 [staged] · kimchi: sharp when it is packed, sour by the week’s end', async () => {
    const s = await person('kimchi', SHOP);
    await cook(s, ['kimchi']);
    expectOk(await s.cmd('testharness air-pin 293'));
    await put(s, `${COOK}cook-pot`);
    for (let i = 0; i < 3; i++) await put(s, `${FOOD}produce/spice/chili`);
    for (const x of [`${FOOD}crop/garlic`, `${FOOD}crop/ginger`, '/trade/coopering/thing/pail']) await put(s, x);
    await pailOf(s, '/trade/cooking/idea/material/salted-cabbage', 1.4);
    const pail = await getting(s, 'cook kimchi');
    expectOk(pail.r);
    const crock = await put(s, `${COOK}pickling-crock`);
    expectOk((await say(s, `pour #${pail.id} into #${crock}`)).r);
    await say(s, `open #${crock}`);
    const packed = (await say(s, `taste #${crock}`)).text;
    await say(s, `close #${crock}`);
    await stands(crock, 3);
    await say(s, `open #${crock}`);
    const third = (await say(s, `taste #${crock}`)).text;
    await say(s, `close #${crock}`);
    await stands(crock, 4);
    await say(s, `open #${crock}`);
    const seventh = (await say(s, `taste #${crock}`)).text;
    log('15 how sour', JSON.stringify([packed, third, seventh].map((t) => strengthOf(t, 'sour'))));
    expect(packed).toMatch(/spicy|water/);
    check(strengthOf(third, 'sour') - (B2 ? 9 : 0)).toBeGreaterThan(strengthOf(packed, 'sour'));
    expect(strengthOf(seventh, 'sour')).toBeGreaterThanOrEqual(strengthOf(third, 'sour'));
    expectOk(await s.cmd('testharness air-unpin'));
    await leaves(s);
  }, 600_000);

  it('step 16 [player] · cream sets in salted ice and not beside plain ice; left out, it melts', async () => {
    const s = await person('cream', HALL);
    await cook(s, ['salted-ice', 'sweet-cream'], 'dairying');
    const cream = { interiorMaterial: '/trade/dairying/idea/material/sweet-cream', interiorAmount: 0.8, interiorPayload: { grade: 'fair', makeup: SWEET_CREAM } };
    await put(s, `${COOK}cook-pot`);
    const jugs = [await hand(s, `${DAIRY}jug`, cream), ''];
    await put(s, `${FOOD}larder/kitchen-salt`, { interiorAmount: 1 });
    await put(s, '/nature/thing/ice-block');
    const salted = await getting(s, 'cook salted-ice');
    expectOk(salted.r);
    const boxes = [await put(s, '/goods/tableware/thing/vessel/cooler'), await put(s, '/goods/tableware/thing/vessel/cooler')];
    for (const [i, box] of boxes.entries()) {
      if (i === 1) jugs[1] = await hand(s, `${DAIRY}jug`, cream);
      await say(s, `open #${box}`);
      const ice = i === 0 ? salted.id : await hand(s, '/nature/thing/ice-block');
      expectOk((await say(s, `put #${ice} in #${box}`)).r);
      expectOk((await say(s, `put #${jugs[i]} in #${box}`)).r);
      expectOk((await say(s, `close #${box}`)).r);
    }
    // A drink sets there too, and thaws as it was.
    const milk = await hand(s, `${DAIRY}jug`, { interiorMaterial: '/trade/ranching/idea/material/food/milk', interiorAmount: 0.3 });
    const fresh = tongue((await say(s, `taste #${milk}`)).text);
    expect(fresh).not.toBe('');
    await say(s, `open #${boxes[0]}`);
    expectOk((await say(s, `put #${milk} in #${boxes[0]}`)).r);
    expectOk((await say(s, `close #${boxes[0]}`)).r);
    await jump('4 hours');
    const reads: string[] = [];
    for (const [i, box] of boxes.entries()) {
      await say(s, `open #${box}`);
      reads.push((await say(s, `look #${jugs[i]}`)).text);
    }
    check(reads[0]!).toMatch(B2 ? /never/ : /ice cream/);
    check(reads[1]!).toMatch(B2 ? /never/ : /It holds thick, pale sweet cream/);
    await say(s, `get #${jugs[0]} from #${boxes[0]}`);
    expect((await say(s, 'taste batch')).text).toMatch(/It tastes [^.]*sweet/);
    await say(s, `drop #${jugs[0]}`);
    await say(s, `get #${milk} from #${boxes[0]}`);
    says((await say(s, `look #${milk}`)).text, 'a block of frozen milk');
    await say(s, `drop #${milk}`);
    // A warm room, for the spring is too cold to thaw anything in an afternoon.
    expectOk(await s.cmd('testharness air-pin 303'));
    await jump('4 hours');
    const thawed = await say(s, `look #${milk}`);
    // Milk as it looks in a jug; its own row's words.
    expect(thawed.text).toMatch(/It holds white milk/);
    never(thawed.text, /frozen/, 'There is a block of frozen milk in it.');
    check(tongue((await say(s, `taste #${milk}`)).text) + (B2 ? '⟂' : '')).toBe(fresh);
    const melted = (await say(s, `look #${jugs[0]}`)).text;
    check(melted).toMatch(B2 ? /never/ : /It holds thick, pale sweet cream/);
    never(melted, /ice cream/, 'There is a batch of ice cream in it.');
    expectOk(await s.cmd('testharness air-unpin'));
    await leaves(s);
  }, 900_000);

  it('step 17 [staged] · chili: it makes your eyes water, and after a month of it, less', async () => {
    const s = await person('chili', HALL);
    // A chili dish: chili into the stew by the pinch, until it says so.
    const bowl = await put(s, '/goods/tableware/thing/bowl', stewData());
    for (let i = 0; i < 4; i++) await put(s, `${FOOD}produce/spice/chili`);
    const HEAT = ['barely spicy', 'faintly spicy', 'clearly spicy', 'hot enough to make your eyes water'];
    const heat = (t: string): number => HEAT.findIndex((w) => t.includes(w));
    let first = '';
    for (let i = 0; i < 20 && heat(first) < 3; i++) {
      expectOk((await say(s, `season #${bowl} with chili`)).r);
      first = (await say(s, `taste #${bowl}`)).text;
    }
    says(first, 'hot enough to make your eyes water');
    expectOk((await say(s, `testharness palate-stage me #${bowl} 60 over 28d`)).r);
    const later = (await say(s, `taste #${bowl}`)).text;
    log('17 how hot', JSON.stringify([heat(first), heat(later)]));
    check(heat(later) + (B2 ? 9 : 0)).toBeLessThan(heat(first));
    await leaves(s);
  }, 300_000);

  it('step 18 [player] · a new cook works out their first loaf by hand, and then bakes one in one go', async () => {
    const s = await person('first-loaf', BAKERY);
    expectOk(await s.cmd('testharness air-pin 299'));
    expectOk(await founder.cmd(`testharness competence ${s.handle} baking competent`));
    await lit(s, '"clay oven"');
    // Nothing they know yet.
    const before = await say(s, 'bake at "clay oven"');
    expect(before.r.status).not.toBe('ok');
    const trough = await put(s, '/trade/baking/thing/dough-trough');
    const [flour, salt] = [await hand(s, '/trade/milling/thing/flour-sack', { interiorAmount: 5 }), await hand(s, `${FOOD}larder/kitchen-salt`)];
    const mix = async (): Promise<string> => {
      expectOk((await say(s, `pour #${flour} into #${trough} --amount 2L`)).r);
      expectOk((await say(s, `pour butt into #${trough} --amount 1.2L`)).r);
      expectOk((await say(s, `pour #${salt} into #${trough} --amount 0.01L`)).r);
      return (await say(s, `knead #${trough}`, { ms: 2_000, jump: '11 minutes' })).text;
    };
    expect(await mix()).toMatch(/It comes together and turns silky under your hands/);
    expectOk((await say(s, `pour crock into #${trough} --amount 0.2L`)).r);
    // Hours, not a day: the shop is warm.
    let risen = '';
    for (let i = 0; i < 6 && !/the work is done/.test(risen); i++) {
      await stands(trough, 0.125);
      risen = (await say(s, `look #${trough}`)).text;
    }
    expect(risen).toMatch(/the work is done/);
    expectOk((await say(s, `pour #${trough} into "baking sheet" --amount 1L`)).r);
    expectOk((await say(s, 'heat "baking sheet"')).r);
    // Hands free for the loaf.
    for (const id of [flour, salt]) await s.cmd(`drop #${id}`);
    const out = await getting(s, 'plate "baking sheet"', { ms: 2_000 });
    expect(out.id, out.text).not.toBe('');
    expect(out.text).toMatch(/You've worked out how to bake/);
    expect((await say(s, `taste #${out.id}`)).text).toMatch(/bread/);
    // …and now in one act.
    expectOk((await say(s, 'bake at "clay oven"', { ms: 1_000 })).r);
    const loaf = await getting(s, 'get loaf from "clay oven"');
    expectOk(loaf.r);
    check((await say(s, `taste #${loaf.id}`)).text).toMatch(B2 ? /never/ : /bread/);
    await leaves(s);
  }, 1_200_000);

  // ── what people like ───────────────────────────────────────────────────────

  it('step 19 [player] · newcomers, a flight of four each: two of them do not agree, and no page tells them so', async () => {
    const read: number[][] = [];
    const pages: string[] = [];
    // ⚠ Four words cannot part every two strangers: a third, or a fifth, is asked when the first two happen to agree.
    const agreed = (): boolean => read.every((x) => JSON.stringify(x) === JSON.stringify(read[0]));
    for (const name of ['flight-a', 'flight-b', 'flight-c', 'flight-d', 'flight-e']) {
      if (read.length >= 2 && !agreed()) break;
      // ⚠ Whoever funds an account stands the founder at the bank.
      await founderAt(BAR);
      // The bar has two boards and eight small glasses, and whoever is served walks off with theirs.
      for (const row of ['flight-board', ...Array<string>(4).fill('serving-vessel/taster')]) {
        await say(founder, `put #${await hand(founder, `/world/eternal-city/restaurant-supply/thing/${row}`)} on back-bar`, { ms: 100 });
      }
      const handle = uniqueHandle(`food-${name}`);
      await fundedAccount(handle, 20, 'food drive: a tasting flight');
      const s = await Session.open(handle, { startLocation: BAR });
      opened.push(s);
      const got = await say(s, 'order "tasting flight"', { ms: 2_000 });
      expect(got.text).toMatch(/\(3 zorkmids\)/);
      says((await say(s, 'look flight')).text, 'Four small glasses on a board: a dark ale, a dry red wine, a daiquiri and a gin and tonic.');
      const liked: number[] = [];
      for (const drink of ['ale', 'wine', 'daiquiri', 'gin-tonic']) {
        const { text } = await say(s, `taste me:i:${drink}`);
        expect(tongue(text), drink).not.toBe('');
        liked.push(likingOf(text));
      }
      read.push(liked);
      for (const page of ['look me', 'assess me', 'inventory', 'chronicle']) pages.push((await say(s, page)).text);
      await leaves(s);
    }
    log('19 what each made of the four', JSON.stringify(read));
    check(agreed() || B2, 'all of them agree about all four').toBe(false);
    for (const page of pages) never(page, /you (?:like|dislike|love|hate|favou?r) |your (?:tastes|favorites|palate)|likes: /i, 'You like ale and dislike wine.');
  }, 900_000);

  it('step 20 [staged] · Tolla expects more of a hard goat cheese than somebody raised in Terminus does, and nothing says why', async () => {
    const s = await raised('Perrin');
    const cheese = await hand(s, `${DAIRY}wheel`, { _materialPath: '/trade/dairying/idea/material/hard-cheese' });
    const me = await idOf(s);
    // ⭐ What a mouth makes of it, and what the same mouth would if it had been raised nowhere: the first over the
    // second is what it was raised on, whatever it was born liking.
    // ⚠ What a body makes of a thing is read as the holder of the ground the reader stands on: the bar's, where they all are.
    const of = (who: string): Promise<[number, number]> =>
      ev<[number, number]>(`((b, f) => { const fl = PerceptionApi.modalityByName('taste').flavorOf(f); const now = b.expectedLiking(b.dishOf(f), fl); const was = b.childhood; b.childhood = {}; const raw = b.expectedLiking(b.dishOf(f), fl); b.childhood = was; return [now, raw]; })(${who}, ${byId(cheese)})`);
    await founderAt(BAR);
    const [hers, theirs] = [await of(at(TOLLA)), await of(byId(me))];
    log('20 Tolla · a Terminus-raised player: of it, and with no childhood', JSON.stringify([hers, theirs]));
    check(hers[0] - hers[1] - (B2 ? 9 : 0)).toBeGreaterThan(0.01);
    expect(theirs[0] - theirs[1]).toBeLessThan(hers[0] - hers[1]);
    const told: string[] = [];
    for (const line of [`taste #${cheese}`, `look #${cheese}`, 'look tolla', 'look me', `offer #${cheese} to tolla`]) told.push((await say(s, line)).text);
    for (const text of told) never(text, /upbring|grew up|childhood|raised in|Ninefold|the Hold\b|where you come from/i, 'It tastes of the Hold, where she grew up.');
    await leaves(s);
  }, 600_000);

  it('step 21 [staged] · a month of it and they like it; a dish finished in company grows on them faster than one finished alone', async () => {
    let s = await person('month', HALL);
    const friend = await person('month-friend', HALL);
    let me = await idOf(s);
    const wheel = await put(s, `${DAIRY}wheel`);
    const expects = (dish: string): Promise<number> => ev<number>(`((b) => b.expectedLiking(${dish}))(${byId(me)})`, TESTBED);
    const cheese = `b.dishOf(${byId(wheel)}), PerceptionApi.modalityByName('taste').flavorOf(${byId(wheel)})`;
    let before = await expects(cheese);
    // Whoever was born adoring it has nowhere to go: somebody else, then.
    for (let i = 0; i < 4 && before > 0.9; i++) {
      await leaves(s);
      s = await person('month', HALL);
      me = await idOf(s);
      before = await expects(cheese);
    }
    expectOk((await say(s, `testharness palate-stage me #${wheel} 60 over 28d`)).r);
    const after = await expects(cheese);
    log('21 the cheese, before and after a month', JSON.stringify([before, after]));
    check(after - (B2 ? 9 : 0)).toBeGreaterThan(before);
    // Two dishes nobody has had, a mouthful or two of each: one alone, one with somebody else eating.
    const known = (dish: string): Promise<number> => ev<number>(`${byId(me)}.getExposures()['dish:${dish}']?.n ?? 0`, TESTBED);
    expectOk((await say(s, 'sit on chair')).r);
    expectOk((await say(friend, 'sit on 2nd chair')).r);
    const alone = await say(s, `eat #${await scrapOf(s, 'lentil-stew')}`, { actMs: 300_000 });
    says(alone.text, 'You finish the');
    const theirs = await say(friend, `eat #${await bowlOfStew(friend)}`, { begins: true });
    expectOk(theirs.r);
    const together = await say(s, `eat #${await scrapOf(s, 'onion-soup')}`, { actMs: 300_000 });
    says(together.text, 'You finish the');
    const learned = [await known('lentil-stew'), await known('onion-soup')];
    log('21 how well each is known: alone, together', JSON.stringify(learned));
    expect(learned[0]!).toBeGreaterThan(0);
    check(learned[1]! - (B2 ? 9 : 0)).toBeGreaterThan(learned[0]!);
    await leaves(s, friend);
  }, 900_000);

  it('step 22 [staged] · the same thing five times running palls, and the next day it is good again', async () => {
    const s = await person('pall', HALL);
    // A day of standing about in the testbed's spring kills: a mild one.
    expectOk(await s.cmd('testharness air-pin 293'));
    const liked: number[] = [];
    const bread = async (): Promise<number> => {
      expectOk(await s.cmd('testharness pool me satiation 80'));
      const { text } = await say(s, `eat #${await hand(s, `${FOOD}food/flatbread`, { mass: 0.06 })}`);
      return likingOf(text);
    };
    for (let i = 0; i < 6; i++) liked.push(await bread());
    for (let i = 0; i < 4; i++) {
      await jump('6 hours');
      await nourish(s);
    }
    const nextDay = await bread();
    log('22 how it went down, and the next day', JSON.stringify([liked, nextDay]));
    check(liked.at(-1)! + (B2 ? 9 : 0)).toBeLessThan(liked[0]!);
    expect(nextDay).toBeGreaterThan(liked.at(-1)!);
    expectOk(await s.cmd('testharness air-unpin'));
    await leaves(s);
  }, 900_000);

  it('step 23 [staged] · an off-shift regular orders what suits them, and leaves the dearer thing they would like better', async () => {
    // An hour before one of them is due: they have one round a visit, and it is watched from the door. ⚠ The house
    // pays by the week, and whoever has nothing in the bank buys nothing: the next evening's regular, then.
    const zorkmid = await ev<number>('BankingApi.money(1).minor');
    let [day, who, them, purse, due] = [0, '', '', 0, 19];
    for (let evening = 0; evening < 4 && purse < 14 * zorkmid; evening++) {
      if (evening > 0) for (let i = 0; i < 2; i++) await jump('6 hours');
      await untilHour(18);
      day = Math.floor((await worldClockNow()) / 86_400) % 7;
      who = ['tolla', 'bev', 'wren', 'tolla', 'jory', 'tolla', 'wren'][day]!;
      due = day === 5 ? 20 : 19;
      them = `/world/lounge/agent/${who}`;
      purse = await ev<number>(`BankingApi.primaryAccountIdOf(${at(them)}.getIdentityPath()).then((id) => (id ? BankingApi.balanceOf(id).minor : 0))`);
      log(`23 ${who}`, `day ${day}, ${purse / zorkmid} z in the bank`);
    }
    const eye = await person('bar-eye', BAR);
    const menu = `/world/lounge/thing/bar-menu`;
    type Fare = [string, number, number];
    const board = (): Promise<Fare[]> => ev<Fare[]>(`${at(menu)}.fare().map((f) => [f.recipeId, f.price, ${at(them)}.expectedLiking(f.recipeId)])`);
    const prices = await ev<Record<string, number>>(`${at(menu)}.prices`);
    // Staged: the drink they would like best is dear tonight.
    const favorite = (await board()).sort((a, b) => b[2] - a[2])[0]![0];
    const price = (to: Record<string, number>): Promise<unknown> => ev(`(${at(menu)}.prices = ${JSON.stringify(to)}, true)`);
    await price({ ...prices, [favorite]: 40 });
    try {
      const could = (await board()).filter(([, price]) => price <= purse / 4).sort((a, b) => b[2] - a[2] || a[1] - b[1]);
      expect(could.length, 'nothing they can afford').toBeGreaterThan(0);
      await eye.drainProse();
      // Rested before they set out, and again once they are here: whoever comes in tired yawns, and heads off home to bed.
      const rested = async (): Promise<void> => expectOk(await founder.cmd(`testharness pool #${await ev<string>(`${at(them)}.stuffId`)} sleep 100`));
      await rested();
      await untilHour(due);
      // Fed and rested: days of jumped clock have worn everybody out, and the tired go home to bed.
      // Whoever is behind the bar too, or nobody can make it.
      for (const hand of ['tolla', 'bev', 'wren', 'jory', 'ambrose'].map((n) => `/world/lounge/agent/${n}`)) {
        await nourishCast(hand).catch((err: unknown) => log('23 not fed', `${hand} ${String(err).slice(0, 120)}`));
      }
      await rested();
      const patron = await ev<string>(`${at(them)}.stuffId`);
      // …and with no call to go: a pressing need comes before a drink, and that one is never said.
      await stage(`#${patron}`, 'setBladderL', 0.05);
      // ⚠ …and awake. Rest wakes nobody: whoever works nights is in bed at seven, was brought to the bar asleep, and
      // sat there through every beat.
      if ((await ev<string>(`${byId(patron)}.getConsciousness()`)) === 'asleep') await ev(`${byId(patron)}.wake('shaken').ok`);
      expect(await ev<string>(`${byId(patron)}.getConsciousness()`)).toBe('conscious');
      let heard = await hears(eye);
      // ⚠ Somebody else may drink from the tap meanwhile: that is nobody's round.
      const DRANK = /drinks from (?!a water tap)/;
      for (let i = 0; i < 8 && !(/is served/.test(heard) && DRANK.test(heard)); i++) {
        await beatOf(patron, 'frequents');
        const more = await hears(eye, 6_000);
        if (!more) log('23 what presses', JSON.stringify(await presses(patron)));
        heard += ` ${more}`;
      }
      expect(heard).toMatch(/is served/);
      expect(heard).toMatch(DRANK);
      // The glass goes on the bar as anybody's does, and nothing is said of it but `put`'s own line.
      for (let i = 0; i < 4 && !/puts [^.]* on /.test(heard); i++) heard += ` ${await hears(eye, 5_000)}`;
      log('23 the whole round', heard);
      check(heard).toMatch(B2 ? /never/ : new RegExp(`${WHO} puts an? [^.]* on the bar\\.`));
      never(heard, /sets an? [^.]* on the bar/, 'Wren sets a wine glass on the bar.');
      const after = await ev<number>(`BankingApi.primaryAccountIdOf(${at(them)}.getIdentityPath()).then((id) => (id ? BankingApi.balanceOf(id).minor : 0))`);
      const had = await ev<string[]>(`Object.entries(${at(them)}.getExposures()).filter(([k, x]) => k.startsWith('dish:') && x.at > ${(await worldClockNow()) - 7_200}).map(([k]) => k.slice(5))`);
      log('23 would like · could have · had · paid', JSON.stringify([favorite, could.slice(0, 3), had, (purse - after) / zorkmid]));
      expect(had).toContain(B2 ? 'nothing' : could[0]![0]);
      expect(had).not.toContain(favorite);
      expect(purse - after).toBe(could[0]![1]);
    } finally {
      await price(prices);
    }
    await leaves(eye);
  }, 1_800_000);

  it('beside step 23 [staged] · nobody behind the bar and the cook in his kitchen: Dave comes out and pours', async () => {
    const handle = uniqueHandle('food-late');
    await fundedAccount(handle, 20, 'food drive: a pint off Dave');
    await founderAt(BAR);
    const s = await Session.open(handle, { startLocation: BAR });
    opened.push(s);
    await s.drainProse();
    const seatOf = (who: string): Promise<string> => ev<string>(`((e) => (e ? e.positionKey + ' ' + e.status : ''))(${at(who)}?.getEmployment('${HOUSE}'))`);
    const slots = await ev<Array<{ positionKey: string; schedule: unknown[] }>>(`${at(HOUSE)}.rosterSlots`);
    const roster = async (to: unknown): Promise<void> => {
      await ev(`(${at(HOUSE)}.rosterSlots = ${JSON.stringify(to)}, true)`);
      // The house looks at its roster every game hour.
      await jump('70 minutes');
      await s.listen(4_000);
    };
    // Staged: no bartender has an hour to work today. Stew's seat is left as it is.
    expect(slots.some((x) => /bartender/.test(x.positionKey) && x.schedule.length > 0), 'the roster is as it ships').toBe(true);
    try {
      await roster(slots.map((x) => (/bartender/.test(x.positionKey) ? { ...x, schedule: [] } : x)));
      const seats = [await seatOf(DAVE), await seatOf(STEW)];
      log('beside 23 Dave · Stew', JSON.stringify(seats));
      expect(seats[0]).toBe(B2 ? 'never' : 'bartender on-shift');
      expect(seats[1]).toMatch(/^(?:cook|cleaner) on-shift$/);
      const pint = await getting(s, 'order pint', { ms: 3_000 });
      expectOk(pint.r);
      expect(pint.id, pint.text).not.toBe('');
      expect(await ev<string>(`${at(DAVE)}.getContainer().getTemplatePath()`)).toBe(BAR);
    } finally {
      await roster(slots);
    }
    expect(await seatOf(DAVE)).not.toMatch(/^bartender/);
    await leaves(s);
  }, 600_000);

  // ── the café ───────────────────────────────────────────────────────────────

  it('step 24 [player] · a bowl of stew sitting down: three to five minutes, talking all the while, and the room told twice', async () => {
    const s = await person('diner', CAFE);
    const watcher = await person('diner-eye', CAFE);
    await dirtyHands(s, 0);
    const bowl = await bowlOfStew(s);
    await say(s, 'sit on chair');
    await watcher.drainProse();
    const began = Date.now();
    const start = await say(s, `eat #${bowl}`, { begins: true });
    says(start.text, 'You settle in with a bowl of hearty stew.');
    expect(tongue(start.text), start.text).not.toBe('');
    const id = engagementIdOf(start.r);
    says((await say(s, `eat #${bowl}`)).text, "You're already eating the hearty stew.");
    const looked = await watcher.cmd('look');
    expectOk(looked);
    const across = await say(watcher, `look #${await idOf(s)}`);
    says(across.text, '{who} is eating a bowl of hearty stew.');
    for (const words of ['It wants salt.', 'No, it is good.', 'Has anybody seen the paper?']) {
      const spoken = await say(s, `say ${words}`);
      expectOk(spoken.r);
      await new Promise((r) => setTimeout(r, 20_000));
    }
    await s.awaitActivity(id, 330_000);
    const tookS = (Date.now() - began) / 1000;
    const end = await hears(s, 1_000);
    const room = await hears(watcher);
    log('24 took', `${tookS} s`);
    says(end, 'You finish the hearty stew.');
    expect(tookS).toBeGreaterThan(170);
    expect(tookS).toBeLessThan(320);
    // The room is told as they finish; the first line and what was said were read in between.
    says(room, '{who} finishes the hearty stew.');
    never(room, /mouthful|bite|takes a/i, 'A human takes a bite of the stew.');
    // Standing up, `cancel`, and in a hurry.
    const second = await bowlOfStew(s);
    const sat = await seen(watcher, s, `eat #${second}`, { begins: true });
    says(sat.peer, '{who} sits down to a bowl of hearty stew.');
    const stopped = await seen(watcher, s, 'cancel');
    says(stopped.text, 'You leave the rest of the hearty stew.');
    says(stopped.peer, '{who} leaves the rest.');
    await say(s, `eat #${second}`, { begins: true });
    says((await say(s, 'stand')).text, 'You leave the rest of the hearty stew.');
    const quick = await say(s, `eat #${second} --quick`);
    says(quick.text, 'You eat a thick brown stew of roots and meat with a');
    expect(quick.r.notes.some((n) => n.kind === 'engagement-started')).toBe(false);
    // How much, and with what: as they say.
    const pie = await put(s, `${FOOD}food/red-pizza`, PIE);
    says((await say(s, `eat 2 slices from #${pie} --quick`)).text, 'You eat two slices of red pizza with your fingers.');
    says((await say(s, `eat #${pie} --amount 100g --quick`)).text, 'You eat the red pizza with your fingers.');
    expect((await say(s, `look #${pie}`)).text).toMatch(/left/);
    says((await say(s, `eat #${await bowlOfStew(s)} with fingers --quick`)).text, 'You eat a thick brown stew of roots and meat with your fingers.');
    const olives: string[] = [];
    for (let i = 0; i < 5; i++) olives.push(await put(s, `${FOOD}produce/olive`));
    says((await say(s, 'eat 3 olives --quick')).text, 'You eat three olives with your fingers.');
    const left = await ev<number>(`[${olives.map(byId).join(', ')}].filter((o) => o).length`, TERMINUS);
    check(left + (B2 ? 9 : 0)).toBe(2);
    await leaves(s, watcher);
  }, 900_000);

  it('step 25 [player] · stew straight off the fire, in a hurry: a burnt tongue, and it tastes of little', async () => {
    const s = await person('scald', CAFE);
    const bowl = await bowlOfStew(s, { stampedTemperatureK: 352, interiorStampedTemperatureK: 352 });
    // What `look` says of its heat: too hot, gone cold, and nothing between.
    const HOT = 'It is too hot to eat in a hurry.';
    const COLD = 'It has gone cold.';
    says((await say(s, `look #${bowl}`)).text, HOT);
    const heatOf = async (kelvin: number): Promise<string> => (await say(s, `look #${await bowlOfStew(s, { stampedTemperatureK: kelvin, interiorStampedTemperatureK: kelvin })}`)).text;
    const [cold, warm] = [await heatOf(275), await heatOf(310)];
    says(cold, COLD);
    never(cold, /too hot/, HOT);
    never(warm, /too hot|gone cold/, COLD);
    await say(s, 'sit on chair');
    const said = await say(s, `eat #${bowl} --quick`);
    says(said.text, 'You hurry a mouthful of the hearty stew, and it burns your tongue.');
    const other = await bowlOfStew(s);
    says((await say(s, `taste #${other}`)).text, 'Your tongue is too sore to taste much.');
    await leaves(s);
  }, 300_000);

  it('step 26 [player] · the same stew as a meal and as bites: equally full', async () => {
    const [slow, quick] = [await person('slow', CAFE), await person('quick', CAFE)];
    for (const s of [slow, quick]) {
      // One weight: a heavier body has more room for the same bowl.
      await ev(`((x) => { x.setMass(x.getMass().constructor.of(70, 'kg')); return true; })(${byId(await idOf(s))})`, groundOf.get(s));
      expectOk(await founder.cmd(`testharness pool ${s.handle} satiation 40`));
      expectOk(await founder.cmd(`testharness pool ${s.handle} hydration 40`));
    }
    await say(slow, 'sit on chair');
    const [a, b] = [await bowlOfStew(slow), await bowlOfStew(quick)];
    const meal = await say(slow, `eat #${a}`, { begins: true });
    await say(quick, `eat #${b} --quick`);
    await slow.awaitActivity(engagementIdOf(meal.r), 330_000);
    const fed = async (s: Session): Promise<number[]> =>
      ev<number[]>(`((x) => ['satiation', 'hydration'].map((k) => x.getReserve(k).current.rawValue()))(${byId(await idOf(s))})`, groundOf.get(s));
    for (const s of [slow, quick]) for (const level of await fed(s)) expect(level).toBeGreaterThan(40);
    // The last bite is minutes behind the first: compared once both stomachs have done with it.
    await jump('3 hours');
    const [x, y] = [await fed(slow), await fed(quick)];
    log('26 fed', JSON.stringify([x, y]));
    for (const i of [0, 1]) check(Math.abs(x[i]! - y[i]!) + (B2 ? 9 : 0)).toBeLessThan(1);
    await leaves(slow, quick);
  }, 600_000);

  it('step 27 [player] · a table laid for four, short, for tea, with the silver; two people eat at it, and the dishes want washing', async () => {
    const pieces = async (to: Session, row: string, n: number, data?: Record<string, unknown>): Promise<string[]> => {
      const out: string[] = [];
      for (let i = 0; i < n; i++) out.push(await put(to, row, data));
      return out;
    };
    const FORK = '/goods/tableware/thing/cutlery/table-fork';
    const MUG = '/trade/hospitality/thing/serving-vessel/mug';
    // For tea, in a room with nothing in it but what they set down: four of all but the cups.
    const tea = await person('tea', HALL);
    await clearTables(HALL, YARD, TESTBED);
    const round = await put(tea, '/world/terminus/city/market/thing/cafe-table');
    await pieces(tea, '/goods/tableware/thing/cutlery/horn-spoon', 4);
    await pieces(tea, '/goods/tableware/thing/vessel/saucer', 4);
    await pieces(tea, MUG, 2);
    says((await say(tea, `arrange #${round} for 4 as tea`)).text, "You lay four places for tea. You're two cups short.");
    await leaves(tea);

    // Bare tables, whoever ate there before.
    const s = await person('host', CAFE);
    await clearTables(CAFE);
    const guest = await person('guest', CAFE);
    // Which pieces: the silver, before the forks that were there already.
    await pieces(s, FORK, 2, { keywords: ['fork', 'silver'], shortDescription: 'silver fork' });
    says((await say(s, 'arrange 3rd table for 2 with silver')).text, 'You lay two places.');
    expect((await say(s, 'look 3rd table')).text).toMatch(/silver fork/);
    // Everything there: nothing said but the places. And again: it is laid.
    await pieces(s, '/goods/tableware/thing/plated-dish', 4);
    await pieces(s, FORK, 4);
    await pieces(s, '/goods/tableware/thing/cutlery/table-knife', 4);
    await pieces(s, MUG, 4);
    const laid = await seen(guest, s, 'arrange table for 4');
    says(laid.text, 'You lay four places.');
    never(laid.text, /short/, "You're a knife short.");
    says(laid.peer, '{who} lays the table.');
    says((await say(s, 'arrange table for 2')).text, 'The table is already laid.');
    says((await say(s, 'arrange 2nd table for 20')).text, "There's room for four.");
    says((await say(s, 'arrange 2nd table as banquet')).text, 'You don\'t know how to lay a table as "banquet". You know plain, bar, shared, hold and tea.');
    says((await say(s, 'arrange chair')).text, "You can't lay places on a bentwood chair.");
    expect((await say(guest, 'look 1st table')).text).toMatch(/On it: [^.]*plated dish[^.]*fork[^.]*knife[^.]*mug/);
    // Two of them eat there.
    for (const x of [s, guest]) {
      const dish = await hand(x, '/goods/tableware/thing/plated-dish', { ...stewData(), keywords: ['supper', 'dish'] });
      expectOk((await say(x, `put #${dish} on 1st table`)).r);
      expectOk((await say(x, x === s ? 'sit on chair' : 'sit on 2nd chair')).r);
      const ate = await say(x, `eat #${dish} --quick`);
      says(ate.text, 'You eat a thick brown stew of roots and meat with a');
    }
    await leaves(s, guest);

    // A clean plate, supper served on it at the fire and eaten off it: and it is to be washed before it is laid again.
    const c = await person('dishes', COOKHOUSE);
    await cook(c, []);
    await lit(c, 'oven');
    const plate = await put(c, '/goods/tableware/thing/plated-dish');
    const layIt = async (): Promise<string> => (await say(c, `arrange table for 1 with #${plate}`)).text;
    expect(await layIt()).toMatch(/You lay one place\./);
    await say(c, 'pour butt into pot --amount 0.5L');
    for (const food of [`${FOOD}larder/root-vegetables`, `${FOOD}larder/root-vegetables`, '/nature/thing/stew-meat']) {
      expectOk((await say(c, `pour #${await put(c, food)} into pot`)).r);
    }
    await say(c, 'heat pot');
    expect((await say(c, `plate pot into #${plate}`)).text).toMatch(/You plate up/);
    expect((await say(c, `eat #${plate} --quick`)).text).toMatch(/You eat/);
    check(await layIt()).toMatch(B2 ? /never/ : /The plated dish isn't clean\./);
    await put(c, '/goods/furniture/thing/fixture/water-butt');
    expectOk((await say(c, `wash #${plate}`, { ms: 2_000 })).r);
    never(await layIt(), /isn't clean/, "The plated dish isn't clean.");
    await leaves(c);
  }, 900_000);

  it('step 29 [player] · food held out: yes, no, silence, a full person, a sleeper, Stew, a cat', async () => {
    const s = await person('wren', CAFE);
    const iffy = await person('iffy', CAFE);
    const eye = await person('offer-eye', CAFE);
    const bowl = await bowlOfStew(s);
    const them = await idOf(iffy);
    const offer = async (answer: boolean | null): Promise<{ s: string; iffy: string; eye: string; asked: string }> => {
      for (const x of [s, iffy, eye]) await x.drainProse();
      const typed = s.cmd(`offer #${bowl} to #${them}`, { timeoutMs: 60_000 });
      // The last one's dismissal comes on the same frame as a question does.
      let prompt = await iffy.awaitPrompt(20_000);
      while (prompt.outcome.notes.some((n) => (n.kind as string) === 'prompt-dismissed')) prompt = await iffy.awaitPrompt(20_000);
      if (answer !== null) iffy.answerPrompt(prompt.promptId, answer ? 'yes' : 'no');
      const r = await typed;
      const mine = squash(`${await r.said()} ${await s.listen(800)}`);
      const out = { s: mine, iffy: await hears(iffy), eye: await hears(eye), asked: squash(JSON.stringify(prompt.outcome)) };
      log(`29 offer ${answer}`, JSON.stringify(out));
      return out;
    };
    const yes = await offer(true);
    says(yes.s, 'You hold out the hearty stew to {who}.');
    says(yes.s, '{who} takes a mouthful.');
    expect(yes.asked).toMatch(new RegExp(`${WHO} holds out a bowl of hearty stew to you\\. Eat it\\?`));
    says(yes.iffy, 'You take a mouthful of the hearty stew.');
    says(yes.eye, '{who} holds out the hearty stew to {who}.');
    says(yes.eye, '{who} takes a mouthful.');
    const no = await offer(false);
    says(no.s, '{who} shakes their head.');
    says(no.eye, '{who} shakes their head.');
    const began = Date.now();
    const silence = await offer(null);
    says(silence.s, "{who} doesn't take it.");
    expect(Date.now() - began).toBeGreaterThan(25_000);
    // Full: they have eaten till they can take no more, a mouthful at the last.
    const more = await bowlOfStew(iffy, { interiorAmount: 2, interiorCapacity: 3 });
    for (const much of ['200g', '40g', '10g', '3g']) {
      let said = '';
      for (let i = 0; i < 12 && !/too full/.test(said); i++) said = (await say(iffy, `eat #${more} --quick --amount ${much}`)).text;
      says(said, "You're too full to eat the hearty stew.");
    }
    says((await say(s, `offer #${bowl} to #${them}`)).text, '{who} is too full.');
    await say(iffy, 'lie');
    await say(iffy, 'sleep');
    says((await say(s, `offer #${bowl} to #${them}`)).text, "{who} can't eat right now.");
    await leaves(s, iffy, eye);
    // Stew has no use for it; a cat's lines are as they were.
    const bar = await person('wren', BAR);
    const loaf = await hand(bar, `${FOOD}food/lean-loaf`);
    const stew = await ev<string>(`${at(STEW)}.getContainer()?.getTemplatePath() ?? ''`);
    await say(bar, 'look');
    log('29 Stew is in', stew);
    const met = await say(bar, `offer #${loaf} to #${await ev<string>(`(async () => { const { ContainmentApi: C } = { ContainmentApi }; await C.move(${at(STEW)}, ${at(BAR)}); return ${at(STEW)}.stuffId; })()`)}`);
    says(met.text, '"I have no use for it," {who} says. "Thank you."');
    await leaves(bar);
    const plaza = await person('wren', '/world/testbed/place/plaza');
    const crust = await hand(plaza, `${FOOD}food/lean-loaf`);
    says((await say(plaza, `offer #${crust} to cat`)).text, 'You set a loaf of bread down. It waits until you step back.');
    await leaves(plaza);
  }, 900_000);

  // 30 was the `diet` command's, and went with it.

  it('step 28 [staged] · three eat off one platter by a fire, one of them with filthy hands: somebody is ill by morning', async () => {
    const eaters = [await person('camp-a', YARD), await person('camp-b', YARD), await person('camp-c', YARD)];
    const [filthy] = eaters;
    const fire = await put(filthy!, '/platform/thing/firebox/Campfire');
    expect((await say(eaters[1]!, `look #${fire}`)).text, 'no campfire in the yard').toMatch(/fire/i);
    const platter = await put(filthy!, `${FOOD}food/shared-platter`, {
      portions: 4,
      makeup: [
        { materialPath: '/trade/baking/idea/material/food/bread', fraction: 0.4 },
        { materialPath: `${FOODSTUFF}pulse/lentil`, fraction: 0.4 },
        { materialPath: TOMATO, fraction: 0.2 },
      ],
    });
    // Filthy as somebody's are who has been at a raw bird: the dirt, and what is in it.
    await ev(
      `(async () => { const Carried = await StuffApi.resolveExport('/lib/cleanliness/CarriedLoads', 'CarriedLoads'); ` +
        `${byId(await idOf(filthy!))}.soilHands('/platform/dirt/feces', 1, null, new Carried({ salmonella: { load: 0.4, from: 'a raw bird' } })); return true; })()`,
      TESTBED,
    );
    for (const s of eaters) {
      expectOk((await say(s, 'sit')).r);
      const ate = await say(s, `eat #${platter} --quick`);
      expectOk(ate.r);
      expect(ate.text).toMatch(/You eat (?:a piece of|the) shared platter/);
    }
    const [, second, third] = await Promise.all(eaters.map(idOf));
    const germs = await ev<Record<string, number>>(`${byId(platter)}.getPathogenLoads()`, TESTBED);
    log('28 on the platter', JSON.stringify(germs));
    check(Object.keys(germs).length - (B2 ? 9 : 0)).toBeGreaterThan(0);
    // By morning at the latest.
    let ill: string[] = [];
    for (let i = 0; i < 4 && !ILL.test(ill.join(' ')); i++) {
      await jump('6 hours');
      ill = [];
      for (const s of eaters.slice(1)) {
        await nourish(s);
        ill.push((await say(s, 'assess me')).text);
      }
    }
    log('28 ill', JSON.stringify([second, third, ill]));
    check(ill.join(' ')).toMatch(B2 ? /never/ : ILL);
    await leaves(...eaters);
  }, 900_000);

  it('step 31 [staged] · foul water makes you ill and boiled does not; salted broth mends a sweated body better than water', async () => {
    // ⚠ The river runs clean in spring, so the skin comes already filled from it in a dry month.
    const [foul, boiled] = [await person('foul', COOKHOUSE), await person('boiled', COOKHOUSE)];
    const FOULED = '/system/water/idea/material/bulk/fouled-water';
    const skin = { interiorMaterial: FOULED, interiorAmount: 1 };
    await lit(boiled, 'oven');
    for (const s of [foul, boiled]) expectOk(await s.cmd('testharness pool me hydration 40'));
    expectOk((await say(foul, `drink #${await hand(foul, SKIN, skin)}`)).r);
    const other = await hand(boiled, SKIN, skin);
    const kettle = await put(boiled, `${COOK}cookware/kettle`);
    expectOk((await say(boiled, `pour #${other} into #${kettle}`)).r);
    await say(boiled, `drop #${other}`);
    expectOk((await say(boiled, `get #${kettle}`)).r);
    expectOk((await say(boiled, `put #${kettle} on oven`)).r);
    await jump('30 minutes');
    await say(boiled, `get #${kettle}`);
    await jump('30 minutes');
    expectOk((await say(boiled, `drink #${kettle}`)).r);
    let sick = '';
    for (let i = 0; i < 4 && !ILL.test(sick); i++) {
      await jump('6 hours');
      for (const s of [foul, boiled]) await nourish(s);
      sick = (await say(foul, 'assess me')).text;
    }
    const well = (await say(boiled, 'assess me')).text;
    check(sick).toMatch(B2 ? /never/ : ILL);
    never(well, ILL, 'You have a gut infection.');
    await leaves(foul, boiled);
    // Two people who have sweated the salt out of themselves.
    const [onWater, onBroth] = [await person('water', CAFE), await person('broth', CAFE)];
    const drinks = [
      await hand(onWater, '/goods/tableware/thing/bowl', { interiorMaterial: `${MATTER}bulk/water`, interiorAmount: 0.4 }),
      await hand(onBroth, '/goods/tableware/thing/bowl', { interiorMaterial: COOKED, interiorAmount: 0.4, interiorPayload: { recipeId: 'clear-broth', keywords: ['broth'], appearance: 'a clear amber broth', makeup: BROTH } }),
    ];
    const mended: number[] = [];
    for (const [i, s] of [onWater, onBroth].entries()) {
      expectOk(await s.cmd('testharness pool me salt 10'));
      expectOk(await s.cmd('testharness pool me hydration 40'));
      expectOk((await say(s, `${i === 0 ? 'drink' : 'eat'} #${drinks[i]}${i === 0 ? '' : ' --quick'}`)).r);
    }
    await jump('1 hour');
    for (const [i, s] of [onWater, onBroth].entries()) {
      mended[i] = await ev<number>(`${byId(await idOf(s))}.getReserve('hydration').current.rawValue()`, TERMINUS);
    }
    log('31 hydration on water · on salted broth', JSON.stringify(mended));
    check(mended[1]! - (B2 ? 99 : 0)).toBeGreaterThan(mended[0]!);
    await leaves(onWater, onBroth);
  }, 1_200_000);

  // ── the lounge ─────────────────────────────────────────────────────────────

  it('step 33 [player] · the kitchen by its own light, by day and by night; its back door is barred', async () => {
    const s = await person('kitchen', BAR);
    await s.cmd('testharness light clear');
    const looks: string[] = [];
    for (const hour of [17, 21]) {
      await untilHour(hour);
      await nourish(s);
      await say(s, 'east');
      looks.push((await say(s, 'look')).text);
      const oven = (await say(s, 'look oven')).text;
      expect(oven).toMatch(/There is no fire in it, only heat\./);
      await say(s, 'west');
    }
    await say(s, 'east');
    for (const look of looks) {
      check(look).toMatch(B2 ? /never/ : /A narrow kitchen, white tile to the shoulder and brown paint above it/);
      never(look, /Shapes and edges|too dark|pitch/i, 'Shapes and edges, no more.');
    }
    // The bin takes food, though it is not refuse yet.
    const crust = await hand(s, `${FOOD}food/lean-loaf`);
    const binned = await say(s, `dispose #${crust} in bin`);
    check(binned.r.status).toBe(B2 ? 'never' : 'ok');
    check(binned.text).toMatch(B2 ? /never/ : /You throw .+ in the bin\./);
    never(binned.text, /rot down/i, 'It will rot down for the field.');
    expect(await carried(s)).not.toContain(crust);
    const door = await say(s, 'open "back door"');
    expect(door.r.status).not.toBe('ok');
    expect((await say(s, 'look "back door"')).text).toMatch(/bar/i);
    await leaves(s);
  }, 900_000);

  it('step 34 [player] · the lounge, by night and by day, in the first room and one opened later: its floor, its table, a page read there, a slice sitting on the cushions', async () => {
    await rooms({ budThreshold: 1, mergeWatermark: 0, reapGraceMs: 3_600_000 });
    try {
      for (const hour of [21, 7]) {
        await untilHour(hour);
        const [first, later] = [await person('lounge-a', WARREN), await person('lounge-b', WARREN)];
        for (const s of [first, later]) await s.cmd('testharness light clear');
        const where: string[] = [];
        for (const s of [first, later]) where.push(await ev<string>(`${byId(await idOf(s))}.getContainer().stuffId`));
        expect(where[0], 'the second of them stands in a room of their own').not.toBe(where[1]);
        for (const [i, s] of [first, later].entries()) {
          const look = (await say(s, 'look')).text;
          says(look, 'A low-ceilinged room with no furniture to speak of, because the floor is the furniture: rugs laid over rugs, sharp geometric patterns beside faded ones, and floor cushions stitched with fans, brought from everywhere by whoever passed through. In the middle stands one low brass table. Someone has taped up a hand-lettered sign that just reads BE NICE.');
          if (i === 0) says(look, "A doorway north opens onto the warm light of Dave's Bar. Stairs lead down to the restroom.");
          says((await say(s, 'look cushions')).text, 'Fans, chevrons and sunbursts, no two from the same place. They are deep enough to sleep on.');
          says((await say(s, 'look table')).text, 'Brass, knee-high and wide enough for a pizza.');
          // Dim, and a page can be read in it, whichever room it is.
          const page = await hand(s, '/world/lounge/thing/book/constitution');
          const read = (await say(s, `read #${page}`)).text;
          check(read).toMatch(B2 ? /never/ : /The Constitution of the Compact · .*page \d+ of \d+/);
          never(read, /cannot make out a word/, 'There is writing on the book, but you cannot make out a word of it in this light.');
          await say(s, `drop #${page}`);
          if (hour === 21) {
            // Laid as its house rules say, for sharing: one platter, and nobody is short of a fork.
            const platter = await put(s, '/goods/tableware/thing/platter');
            const laid = (await say(s, 'arrange table for 4')).text;
            says(laid, 'You lay four places.');
            never(laid, /short/, "You're four forks short.");
            expect((await say(s, 'look table')).text).toMatch(/platter/);
            await say(s, `get #${platter} from table`);
          }
          says((await say(s, 'sit')).text, 'You sit down on the cushions.');
          const pie = await hand(s, `${FOOD}food/red-pizza`, PIE);
          await say(s, `put #${pie} on table`);
          const meal = await say(s, `eat #${pie}`, { actMs: 330_000, begins: hour === 7 || i === 1 });
          says(meal.text, 'You settle in with a slice of red pizza.');
          if (hour === 21 && i === 0) says(meal.text, 'You finish the slice.');
          // Theirs, and gone with them: a room with a pie in it is brought no other.
          await say(s, 'cancel');
          await say(s, `get #${pie}`);
        }
        await leaves(first, later);
      }
    } finally {
      await rooms({ budThreshold: 10, mergeWatermark: 3, reapGraceMs: 60_000 });
    }
  }, 1_800_000);

  it('beside step 32 [staged] · nobody in the lounge: a pie on the kitchen counter for the staff, nobody’s, and a hungry bartender eats off it', async () => {
    const eye = await person('staff-eye', KITCHEN);
    type Pie = { id: string; left: number; on: string; owned: boolean };
    const pies = (): Promise<Pie[]> =>
      ev<Pie[]>(
        `${at(KITCHEN)}.getContents().filter((t) => /-pizza$/.test(t.getTemplatePath() ?? '')).map((t) => ({ id: t.stuffId, left: t.getPortionsLeft(), on: t.getPlacement?.()?.host?.getTemplatePath?.() ?? '', owned: t.stampedOwner() !== null }))`,
      );
    // Whatever he has left there already is what this is about; else one a game day, and his last may be hours old.
    let made = await pies();
    for (let i = 0; i < 40 && made.length === 0; i++) {
      if (i > 0 && i % 6 === 0) await jump('6 hours');
      await beatStew('caters');
      await founder.listen(8_000).catch(() => '');
      made = await pies();
    }
    log('beside 32 the staff pie', JSON.stringify(made));
    check(made.length - (B2 ? 9 : 0), 'a pie for the staff').toBeGreaterThan(0);
    const [pie] = made;
    // A second is not baked beside a good one.
    for (let i = 0; i < 4; i++) {
      await beatStew('caters');
      await founder.listen(3_000).catch(() => '');
    }
    expect((await pies()).map((p) => p.id)).toEqual(made.map((p) => p.id));
    expect(pie!.owned).toBe(false);
    never((await say(eye, `look #${pie!.id}`)).text, /Owned by|belongs to/i, 'Owned by Stew.');
    // Whoever is behind the bar, hungry.
    const hand = await ev<string>(
      `['tolla', 'bev', 'wren', 'jory', 'ambrose'].map((n) => StuffApi.findByTemplatePath('/world/lounge/agent/' + n)).find((b) => b?.getEmployment('${HOUSE}')?.status === 'on-shift')?.stuffId ?? ''`,
    );
    expect(hand, 'nobody on shift').not.toBe('');
    // Days of jumped clock have worn everybody out, and one who has fainted of thirst goes looking for nothing.
    await nourishCast(await ev<string>(`${byId(hand)}.getTemplatePath()`));
    expect(await presses(hand)).toMatchObject({ conscious: 'conscious' });
    expectOk(await founder.cmd(`testharness pool #${hand} satiation 15`));
    // Hungry and nothing worse: whatever presses more comes first.
    await stage(`#${hand}`, 'setBladderL', 0.05);
    expectOk(await founder.cmd(`testharness pool #${hand} hydration 100`));
    expectOk(await founder.cmd(`testharness pool #${hand} sleep 100`));
    await eye.drainProse();
    let heard = '';
    for (let i = 0; i < 12 && !/eats? /.test(heard); i++) {
      await beatOf(hand, 'fends');
      const more = await hears(eye, 6_000);
      if (!more) log('beside 32 what presses', JSON.stringify(await presses(hand)));
      heard += ` ${more}`;
    }
    log('beside 32 the bartender', heard);
    check(heard).toMatch(B2 ? /never/ : /eats a slice of [^.]*pizza/);
    const slices = (of: Pie[]): number => of.reduce((n, p) => n + p.left, 0);
    expect(slices(await pies())).toBeLessThan(slices(made));
    await leaves(eye);
  }, 1_800_000);

  it('step 32 [staged] · two lounge rooms with somebody in them and one with nobody: a pie to each of the two, not the same pie; and none without flour', async () => {
    await clearPies();
    // ⚠ Left to his own beats from here: one of them at a time is how he lives, and a second forced on him mid-errand
    // left him standing. (That the restroom comes first is `caters.test`'s and the sanitation drive's to show.)
    const floorIs = (): Promise<string> => ev<string>(`${at(RESTROOM)}.getFloor().soilBand()`);
    const before = await floorIs();
    await rooms({ budThreshold: 1, mergeWatermark: 0, reapGraceMs: 3_600_000 });
    const [a, b, gone] = [await person('pie-a', WARREN), await person('pie-b', WARREN), await person('pie-gone', WARREN)];
    const roomOf = async (s: Session): Promise<string> => ev<string>(`${byId(await idOf(s))}.getContainer().stuffId`);
    const [roomA, roomB, empty] = [await roomOf(a), await roomOf(b), await roomOf(gone)];
    expect(new Set([roomA, roomB, empty]).size).toBe(3);
    await leaves(gone);
    await rooms({ budThreshold: 10 });
    const piesIn = (room: string): Promise<string[]> => ev<string[]>(`${byId(room)}?.getContents().map((t) => t.getTemplatePath() ?? '').filter((p) => /-pizza$/.test(p)) ?? []`);
    // ⚠ Nothing they have heard is let go: with a pie ready he brings the first of them one while the others sign in.
    const bakes = async (done: () => Promise<boolean>, tries: number): Promise<boolean> => {
      for (let i = 0; i < tries; i++) {
        if (await done()) return true;
        await founder.listen(8_000).catch(() => '');
      }
      return done();
    };
    // The red one wants basil and tomatoes, and neither keeps: a kitchen a week old has none, and he passes that pie over.
    // ⚠ Set out for anybody: of somebody's tomatoes he bakes somebody's pie.
    await say(founder, `goto ${KITCHEN}`);
    for (const fresh of ['kitchen-herb/basil', 'kitchen-herb/basil', ...Array<string>(8).fill('tomato')]) {
      const id = await hand(founder, `/goods/cuisine/thing/produce/${fresh}`);
      expectOk((await say(founder, `drop #${id}`)).r);
      await ev(`${byId(id)}.setOutBy(self)`);
      expect(await ev<boolean>(`${byId(id)}.stampedOwner() === null`), `${fresh} is somebody's`).toBe(true);
    }
    await founderAt(BAR);
    expect(await bakes(async () => (await piesIn(roomA)).length > 0 && (await piesIn(roomB)).length > 0, 60), 'a pie in each room').toBe(true);
    const [heardA, heardB] = [await hears(a), await hears(b)];
    const SET_DOWN = /sets a (red pizza(?: with olives)?|white pizza) down on the low brass table\. "Mind\. It is hot\."/;
    const [pieA, pieB] = [SET_DOWN.exec(heardA)?.[1], SET_DOWN.exec(heardB)?.[1]];
    log('32 pies', JSON.stringify([pieA, pieB, await piesIn(empty)]));
    check(pieA, heardA).toMatch(B2 ? /never/ : /pizza/);
    check(pieB, heardB).toMatch(B2 ? /never/ : /pizza/);
    expect(pieA).not.toBe(pieB);
    expect(await piesIn(empty)).toEqual([]);
    // It is nobody's: the house gives it away.
    const theirs = (await say(a, `look #${await ev<string>(`${byId(roomA)}.getContents().find((t) => /-pizza$/.test(t.getTemplatePath() ?? '')).stuffId`)}`)).text;
    expect(theirs).toMatch(/pizza/i);
    never(theirs, /Owned by|belongs to/i, 'Owned by Stew.');
    // Four people eat from the one, and one of them takes a slice next door.
    const others = [await person('pie-c', WARREN), await person('pie-d', WARREN), await person('pie-e', WARREN)];
    for (const s of [a, ...others]) {
      expectOk((await say(s, 'sit')).r);
      expect((await say(s, 'eat pizza --quick')).text).toMatch(/You (?:eat|hurry) .*pizza/);
    }
    await say(a, 'stand');
    const slice = await getting(a, 'get slice from pizza');
    expectOk(slice.r);
    const out = /Obvious exits: ([^.]*)\./.exec((await say(a, 'look here')).text)?.[1] ?? '';
    for (const way of out.split(/,| and /).map((w) => w.trim()).filter((w) => /^(east|west|south|southeast|southwest)$/.test(w))) {
      await say(a, way);
      if ((await roomOf(a)) === roomB) break;
      const back = { east: 'west', west: 'east', south: 'north', southeast: 'northwest', southwest: 'northeast' }[way]!;
      await say(a, back);
    }
    expect(await roomOf(a)).toBe(roomB);
    expect((await say(a, 'look table')).text).toMatch(/On it: [^.]*pizza/);
    expect(await carried(a)).toContain(slice.id);
    // The restroom has not waited for it.
    check(await floorIs()).toBe(B2 ? 'never' : before);
    // Out of flour: nothing comes, and nobody says a word.
    // ⚠ An `eval` line takes no pipe, so no regex of alternatives and no `or`.
    const FLOUR = `(t) => ['flour', 'dough'].some((w) => ((t.getTemplatePath() ?? '') + (MixinApi.isBulkable(t) && t.hasInteriorBulk() ? t.getBulkMaterialPath('interior') ?? '' : '')).includes(w)) && !(t.getTemplatePath() ?? '').includes('trough')`;
    await standing(KITCHEN, BAR);
    await aside(`[${at(KITCHEN)}, ${at(BAR)}]`, FLOUR);
    await ev(`(() => { for (const t of ${at(KITCHEN)}.getContents().filter((x) => (x.getTemplatePath() ?? '').includes('dough-trough'))) t.setBulkMaterial('interior', null); return true; })()`);
    await clearPies();
    await a.drainProse();
    expect(await bakes(async () => (await piesIn(roomB)).length > 0, 12), 'a pie with no flour').toBe(false);
    never(await hears(a), /flour|out of|no pizza|sorry/i, 'Stew is out of flour.');
    const flour = await hand(founder, `${GROCER}/thing/flour`);
    await say(founder, `goto ${KITCHEN}`);
    await say(founder, `drop #${flour}`);
    await jump('40 minutes');
    await say(founder, `goto ${BAR}`);
    expect(await bakes(async () => (await piesIn(roomB)).length > 0, 60), 'a pie once there is flour').toBe(true);
    await rooms({ budThreshold: 10, mergeWatermark: 3, reapGraceMs: 60_000 });
    await leaves(a, b, ...others);
  }, 2_400_000);

  it('step 35 [staged] · a night away from the lounge: *You slept all right.*; and in a clean bed, *You slept well.*', async () => {
    // A clean bed on a mild night: the testbed's spring is a cold one. (The lounge has no weather to hold.)
    expectOk(await founder.cmd('testharness air-pin 291'));
    await untilHour(21);
    // ⚠ Clean, and the floor it stands on, both as they lie down in it and as they come back: a signed-out body is out
    // of the world, the hall's own staff sleep in that bed meanwhile, and the night is told by how the bed is found.
    const cleanBed = async (): Promise<void> => {
      const both = `[${at('/world/testbed/thing/furniture/bed')}, ${at(HALL)}.getFloor()]`;
      for (const id of await ev<string[]>(`${both}.map((x) => x.stuffId)`, TESTBED)) expectOk(await founder.cmd(`testharness soil #${id} all 0`));
      expect(await ev<string[]>(`${both}.map((x) => x.soilBand())`, TESTBED), 'the bed and the floor').toEqual(['clean', 'clean']);
    };
    await cleanBed();
    const [dozer, abed] = [await person('dozer', WARREN), await person('bed', HALL)];
    for (const [s, down] of [[dozer, 'sit'], [abed, 'lie on bed']] as const) {
      await nourish(s);
      expectOk((await say(s, down)).r);
      await s.signOut();
    }
    for (let i = 0; i < 2; i++) await jump('270 minutes');
    const morning = async (s: Session): Promise<string> => {
      const back = await Session.open(s.handle, {});
      opened.push(back);
      const text = squash(`${back.entered()} ${await back.listen(8_000, { sinceDrain: true })}`);
      log(`35 ${s.handle}`, text);
      await leaves(back);
      return text;
    };
    const cushions = await morning(dozer);
    says(cushions, 'You slept all right.');
    never(cushions, /You slept well|slept badly|poorly/, 'You slept badly.');
    await cleanBed();
    says(await morning(abed), 'You slept well.');
    expectOk(await founder.cmd('testharness air-unpin'));
  }, 1_200_000);

  // ⛔ Two approved lines of step 35 are not built. They are kept, word for word, under
  // what is left in `docs/slates/world/lounge-slate.md`. Unskip with the build that says them.
  it.skip('step 35 [player] · a second player reads *{who} stretches out on the cushions and drifts off.* and then *{who} stirs on the cushions and sits up.*', async () => {
    const [s, eye] = [await person('dozer', WARREN), await person('dozer-eye', WARREN)];
    await eye.drainProse();
    s.close();
    says(await hears(eye, 10_000), '{who} stretches out on the cushions and drifts off.');
    opened.push(await Session.open(s.handle, {}));
    says(await hears(eye, 5_000), '{who} stirs on the cushions and sits up.');
  });

  // ── last, because it takes the world down ──────────────────────────────────

  it('step 36 [player] · restarted: a half-eaten pie, a salted stew, a pickle, tastes and a laid table are as they were, and nobody is mid-meal', async () => {
    const handle = uniqueHandle('food-keeper');
    const s = await Session.open(handle, { startLocation: COOKHOUSE, committees: [TESTBED] });
    opened.push(s);
    groundOf.set(s, TERMINUS);
    await s.cmd('testharness light bright');
    await clearTables(COOKHOUSE);
    // Words of this run's own: whatever is found by them after the restart is what was left here now.
    const own = String(Date.now()).slice(-5).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);
    const pie = await put(s, `${FOOD}food/red-pizza`, { ...PIE, keywords: [`pie${own}`, 'pizza'] });
    await say(s, `eat #${pie} --quick`);
    await say(s, `eat #${pie} --quick`);
    const bowl = await bowlOfStew(s, { keywords: [`bowl${own}`, 'bowl'] });
    await say(s, `drop #${bowl}`);
    await put(s, `${FOOD}larder/kitchen-salt`);
    for (let i = 0; i < 6; i++) await s.cmd(`season #${bowl} with salt`);
    const cheese = await put(s, `${DAIRY}wheel`, { keywords: [`cheese${own}`] });
    expectOk((await say(s, `testharness palate-stage me #${cheese} 60 over 28d`)).r);
    expectOk((await say(s, `testharness palate-stage ${TOLLA} #${cheese} 4 over 7d`)).r);
    for (const row of ['/goods/tableware/thing/plated-dish', '/goods/tableware/thing/cutlery/table-fork', '/goods/tableware/thing/cutlery/table-knife', '/trade/hospitality/thing/serving-vessel/mug']) {
      for (let i = 0; i < 2; i++) await put(s, row);
    }
    says((await say(s, 'arrange table for 2')).text, 'You lay two places.');
    const pickle = await hand(s, `${COOK}preserve-jar`, {
      keywords: [`jar${own}`, 'jar'],
      interiorMaterial: COOKED,
      interiorAmount: 0.6,
      interiorPayload: { recipeId: 'pickled-cucumbers', keywords: ['pickles'], appearance: 'small green cucumbers packed upright in cloudy brine', makeup: PICKLE, freshness: { load: 0.05, stamp: 1 } },
    });
    const read = async (x: Session): Promise<Record<string, string>> => ({
      pie: portionsIn((await say(x, `look pie${own}`)).text),
      stew: tongue((await say(x, `taste bowl${own}`)).text),
      pickle: tongue((await say(x, `taste jar${own}`)).text),
      cheese: tongue((await say(x, `taste cheese${own}`)).text),
      table: (await say(x, 'arrange table for 2')).text,
    });
    const kept = async (x: Session): Promise<unknown> => [
      await ev(`${byId(await idOf(x))}.getExposures()['umami'] ?? null`, TERMINUS),
      // Born, raised and authored: what she learned since is gone with the world.
      await ev(`[${at(TOLLA)}.bornOffset('taste:bitter', 1), Object.keys(${at(TOLLA)}.getChildhood()).sort(), ${at(TOLLA)}.favorites]`),
      await ev(`${byId(String((await x.queryOne(`me:i:jar${own}`, 'ref'))?.stuffId))}.getBulkPayload('interior')?.freshness?.load ?? null`, TERMINUS),
    ];
    const [before, keptBefore] = [await read(s), await kept(s)];
    says(before.table!, 'The table is already laid.');
    expect(before.stew).toMatch(/salty/);
    expect(pickle).toBeTruthy();
    // Mid-meal as the world goes down.
    const supper = await bowlOfStew(s, { keywords: ['supper', 'bowl'] });
    await say(s, 'sit');
    // …with their fingers, for a fork off the laid table would be a dirty one.
    says((await say(s, `eat #${supper} with fingers`, { begins: true })).text, 'You settle in with a bowl of hearty stew.');
    const paidWith = await purses();
    log('36 purses before', JSON.stringify(paidWith));
    // Their own card each, and one more for the two who buy for the house, on the one account the house has.
    // ⚠ Whoever has bought with `wallet use house` has the house's account on their own card too, until a restart.
    const theirCards = ([, on, account]: Purse): string[] => on.map((x) => (x.split('+').includes(account) ? account : x)).sort();
    const cards = paidWith.map((row) => [row[0], theirCards(row).includes(row[2]), theirCards(row).filter((x) => x !== row[2])] as const);
    const houses = new Set(cards.flatMap(([, , others]) => others));
    expect(cards.map(([who, theirs, others]) => [who, theirs, others.length])).toEqual(
      ['tolla', 'bev', 'wren', 'jory', 'ambrose', 'dave'].map((who) => [who, true, ['tolla', 'bev'].includes(who) ? 1 : 0]));
    expect(houses.size, 'the house has one account').toBe(1);
    const stop = await restartWorld();
    expect(stop?.killed ?? false).toBe(false);
    founder = await Session.open('founder', { startLocation: HALL, wizard: true, committees: [LOUNGE, TERMINUS, TESTBED] });
    await founder.drainProse();
    await founder.cmd('settings set eval.timeoutMs 60000');
    const back = await Session.open(handle, {});
    opened.push(back);
    groundOf.set(back, TERMINUS);
    await back.drainProse();
    await back.cmd('testharness light bright');
    never((await say(back, 'look me')).text, /eating/, 'You are eating a bowl of hearty stew.');
    // The house's card is dealt by the roster's hour, so not the moment they stand up.
    const held = (all: Purse[]): unknown => all.map((row) => [row[0], theirCards(row), row[2]]);
    let paysWith = await purses();
    for (let i = 0; i < 30 && JSON.stringify(held(paysWith)) !== JSON.stringify(held(paidWith)); i++) {
      await new Promise((r) => setTimeout(r, 4_000));
      paysWith = await purses();
    }
    log('36 purses after', JSON.stringify(paysWith));
    expect(held(paysWith)).toEqual(held(paidWith));
    // …with their money in it: a round may have been bought meanwhile, or a shift paid, and no more than that.
    const zorkmid = await ev<number>('BankingApi.money(1).minor');
    for (const [i, [who, , , minor]] of paysWith.entries()) expect(minor, who).toBeGreaterThanOrEqual(paidWith[i]![3] - 10 * zorkmid);
    const [after, keptAfter] = [await read(back), await kept(back)];
    log('36 before', JSON.stringify([before, keptBefore]));
    log('36 after', JSON.stringify([after, keptAfter]));
    for (const key of Object.keys(before)) check(after[key], key).toBe(B2 ? 'never' : before[key]);
    const [[mine, tolla, load], [mineNow, tollaNow, loadNow]] = [keptBefore, keptAfter] as [[unknown, unknown, number], [unknown, unknown, number]];
    // Each of them was something before it is asked whether it is still so.
    expect([mine === null, (tolla as [number, string[]])[1].length > 0, typeof load]).toEqual([false, true, 'number']);
    expect(mineNow).toEqual(mine);
    expect(tollaNow).toEqual(tolla);
    expect(loadNow).toBeGreaterThanOrEqual(load);
    // Nobody is stuck at a table that is gone.
    expectOk((await say(back, `eat pie${own} --quick`)).r);
    await leaves(back);
  }, 3_600_000);
});
