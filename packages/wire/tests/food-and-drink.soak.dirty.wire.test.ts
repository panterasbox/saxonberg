/**
 * ⛔ **A SOAK file** (span steps, `pnpm wire:soak food-and-drink`, run by the
 * soak lane after merge, never in a blocking run). The five span steps of the
 * food and drink build (its requirements § Soak drive), on three clocks, because
 * a game day costs a minute or two of the lane's time:
 *
 * - **The fortnight** (testbed). **S4** · kimchi and sauerkraut in the pickling
 *   crock, bitters on the root and a wort pitched with barm, all left alone at
 *   293 K. Staged twins: blocking steps 2, 14 and 15.
 * - **The month** (the lounge). **S1** · somebody is in the lounge every day,
 *   somebody drinks at the bar, a carrier fills every order on its board, and Stew
 *   bakes. Read off the month: pizza kept coming; the restroom stayed kept; the
 *   kitchen's shelf lines cost less than the bar took; what stands empty in the
 *   kitchen did not pile up; the baker still sells bread, and a hungry hand still
 *   buys it. **S5** · an eater raised in Terminus on one diet all that month: the
 *   cheese grows on them, the chili burns less, and what they were raised on has
 *   hardly faded. Staged twins: 32, and 17, 21, 22.
 * - **The season** (the testbed's pigpen, the air held at 296 K from the spring
 *   on). **S2** · every new crop that ripens inside a season, from its packet to a
 *   mouth, and the slower ones still growing. **S3** · a weaned pig to its full
 *   weight, killed, jointed, salted and smoked. Staged twins: 2, and 6.
 *
 * ⚠ **A brain does not think during a jump** (sanitation's soak), and a hungry
 * authored person has died across one. So what a person decides is asked for by
 * its beat, once the clock has stopped, and the bar's people are fed each day.
 *
 * ⚠ **A session does not outlive a long jump unharmed.** Nobody but the founder
 * stays signed in across one; everybody else is opened, does their part and leaves.
 *
 * ⚠ The month's reads are collected once and judged one at a time, so one of them
 * failing never hides the others.
 *
 * ⚠ It names the lounge, Market Street's goods and Terminus' market: the kitchen,
 * the house's par sheet and the bakery are the subject, and the scaffold has no copy
 * of them (`lint:wire-content`).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  engagementIdOf,
  isOwnedTestWorld,
  advanceLiving,
  advanceWorldClock,
  advanceToHour,
  toSeasonDay,
  fundedAccount,
  hand,
  nourish,
  nourishCast,
  stage,
  BANK,
  HALL,
  SHOP,
  TESTBED,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "fills a month of the bar's orders on its account, spends its stock, soils the restroom, buys the baker's bread, " +
  'grows and lifts a season of crops in the testbed pigpen, slaughters a sow of its herd, and leaves crocks and jars in the testbed shop';

declareFile({
  file: 'food-and-drink.soak.dirty.wire.test.ts',
  packs: [
    'cuisine',
    'platform',
    'base-library',
    'generic-objects',
    'species',
    'cultures',
    'arcana',
    'water',
    'panterasbox-lounge',
    'eternal-city',
    'test-fixtures',
    'trade-hospitality',
    'trade-farming',
    'trade-ranching',
    'trade-cooking',
    'trade-baking',
    'trade-brewing',
    'trade-dairying',
    'trade-distilling',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where and what ───────────────────────────────────────────────────────────

const LOUNGE = '/world/lounge';
const BAR = '/world/lounge/place/bar';
const KITCHEN = '/world/lounge/place/kitchen';
const RESTROOM = '/world/lounge/place/restroom';
const WARREN = '/world/lounge/idea/warren';
const HOUSE = '/world/lounge/idea/business';
const STEW = '/world/lounge/agent/stew';
const KEEPERS = ['tolla', 'bev', 'dave'].map((n) => `/world/lounge/agent/${n}`);
const BAR_PEOPLE = ['tolla', 'bev', 'dave', 'ambrose', 'wren', 'jory'].map((n) => `/world/lounge/agent/${n}`);

const TERMINUS = '/world/terminus';
const BAKERY = '/world/terminus/city/market/bakery';
const BAKER = '/world/terminus/city/market/agent/baker';
const BAKERY_HOUSE = '/world/terminus/city/market/idea/bakery-business';
/** Hands of the city who eat, and pay for it. */
const HANDS = [
  '/world/terminus/city/market/agent/fishmonger',
  '/world/terminus/city/general-store/agent/clerk',
  '/world/terminus/city/market/bathhouse/agent/attendant',
  '/world/terminus/city/goods-yards/brewing/agent/hand',
  '/world/terminus/city/goods-yards/bottling/agent/hand',
];
const COOKHOUSE = '/world/terminus/city/hearthworks/place/cookhouse';

const GOVERNOR = 'central-bank-governor';
const PEN = '/world/testbed/place/pigpen';

const COOK_POT = '/trade/cooking/thing/cook-pot';
const PAIL = '/stuff/thing/vessel/pail';
const CROCK = '/trade/cooking/thing/pickling-crock';
const JAR = '/trade/distilling/thing/infusing-jar';
const BARM = '/trade/brewing/thing/jar-of-barm';
const POT = '/trade/farming/thing/pot/large';
const SICKLE = '/trade/farming/thing/sickle';
const SALT = '/goods/cuisine/thing/larder/kitchen-salt';
const KNIFE = '/trade/ranching/thing/stock-knife';
const SAW = '/trade/cooking/thing/meat-saw';
const CHEESE = '/world/eternal-city/grocer/thing/cheese';
const CHILI = '/goods/cuisine/thing/produce/spice/chili';

const SALTED_CABBAGE = '/trade/cooking/idea/material/salted-cabbage';
const WORT = '/trade/brewing/idea/material/wort';
const STEEPING = '/trade/distilling/idea/material/spirit/infusing-bitters';
const BITTERS = '/trade/distilling/idea/material/spirit/bitters';
const POTTING_SOIL = '/stuff/idea/material/bulk/potting-soil';

/** The lines of the par sheet that are the kitchen's (the rest are the bar's own). */
const KITCHEN_LINES = new Set(['flour', 'levain', 'salt', 'olive-oil', 'cheese', 'tomato', 'basil', 'garlic', 'oregano']);

/** Drinks a month of custom asks for: two with alcohol in them, then one without. */
const ROUND = ['pint', 'gin-tonic', 'coffee', 'glass-of-red', 'soft-drink', 'paloma'];
/** ⚠ How busy a month this is. The bar's wages alone come to about two zorkmids an hour. */
const DRINKS_A_SITTING = 3;

/** The spans. ⚠ The dials are for proving the file in a short world, never for the lane: a step read off a short span is no read of it. */
const MONTH_DAYS = Number(process.env.FOOD_SOAK_MONTH_DAYS ?? 30);
const SEASON_DAYS = Number(process.env.FOOD_SOAK_SEASON_DAYS ?? 132);

/** Every crop of the build whose row is ripe inside a season, by the packet it comes in. */
const SEASON_CROPS = [
  ...['chickpea', 'common-bean', 'lentil', 'maize', 'oats', 'rice', 'soybean'].map((c) => `field-seed/${c}`),
  ...['basil', 'cabbage', 'chili', 'cucumber', 'cumin', 'hops', 'lettuce', 'mushroom', 'mustard', 'onion', 'oregano'].map((c) => `garden-seed/${c}`),
  ...['parsley', 'potato', 'sesame', 'squash', 'sweet-pepper', 'thyme', 'tomato'].map((c) => `garden-seed/${c}`),
];
/** …and those that take a year and more: a season finds them growing. */
const SLOW_CROPS = ['agave', 'black-pepper', 'garlic', 'gentian', 'ginger', 'vanilla'].map((c) => `garden-seed/${c}`);

// ── reading ──────────────────────────────────────────────────────────────────

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const log = (label: string, text: string): void => console.info(`[food soak] ${label}: ${text.slice(0, 1200)}`);
const errorOf = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 300);

let founder: Session;

/** The founder stands at `place` (a founder already resident elsewhere is not moved by signing in). */
async function founderAt(place: string): Promise<void> {
  await say(founder, `goto ${place}`, 300);
}

/** Type it, wait out what it starts, and answer with everything it said. The clock is nudged on for an act that takes hours. */
async function say(s: Session, line: string, ms = 500): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  // ⚠ An order waits for the keeper, who may be at the board with sixty lines to read.
  const r = await s.cmd(line, { timeoutMs: 120_000 });
  let text = await r.said();
  if (r.notes.some((n) => n.kind === 'engagement-started')) {
    const id = engagementIdOf(r);
    for (let hours = 0; ; hours++) {
      try {
        await s.awaitActivity(id, 45_000);
        break;
      } catch (err) {
        if (hours >= 8) throw err;
        await advanceWorldClock('1 hour');
      }
    }
  }
  text = squash(`${text}\n${await s.listen(ms).catch(() => '')}`);
  log(`${s.handle} > ${line} (${r.status})`, text);
  return { r, text };
}

/** The founder's `eval` in `parcel`, its value JSON-shaped (a promise is awaited). */
async function ev<T = unknown>(expr: string, parcel = LOUNGE): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await founder.cmd(`eval --parcel ${parcel} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`);
      let said = (await r.said()).trim();
      const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
      for (let i = 0; i < 10 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
        said += `\n${await founder.listen(1_000)}`;
      }
      expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
      const m = VALUE.exec(said);
      expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
      return JSON.parse(JSON.parse(m![1]!) as string) as T;
    } catch (err) {
      // A world settling a long jump answers late: one dispatch that times out is retried.
      if (attempt >= 2 || !/no dispatch-response/.test(String(err))) throw err;
    }
  }
}
const byId = (id: string): string => `StuffApi.findById('${id}')`;
const at = (path: string): string => `StuffApi.findByTemplatePath('${path}')`;

/** What a session carries, by id. */
async function carried(s: Session): Promise<string[]> {
  return (await s.query('me:I', { fields: 'ref' })).flatMap((r) => (typeof r.stuffId === 'string' ? [r.stuffId] : []));
}

/** Do it, and answer with the ids of what came into their hands by it. */
async function getting(s: Session, line: string): Promise<{ ids: string[]; r: CommandResult; text: string }> {
  const before = new Set(await carried(s));
  const done = await say(s, line);
  return { ...done, ids: (await carried(s)).filter((id) => !before.has(id)) };
}

/** Somebody for one errand, fed, at `place`; whoever opens them closes them. */
async function visitor(name: string, place: string): Promise<Session> {
  const s = await Session.open(name, { startLocation: place, committees: [TESTBED] });
  await s.drainProse();
  await nourish(s);
  return s;
}

/** Staged: they have made this by hand once, so the one-shot is theirs (the hand route is the blocking drive's). */
async function hasMade(s: Session, dish: string): Promise<void> {
  const id = String((await s.queryOne('me', 'ref'))?.stuffId);
  await ev(`${byId(id)}.recordChronicleOnce('recipe-made:${dish}', { kind: 'deed', text: 'Learned to make ${dish}.', tags: ['recipe'] })`, TESTBED);
}

/** One deliberation of an authored person, asked for and not waited on: a bake is longer than an eval. */
async function think(path: string, brain: string, parcel = LOUNGE): Promise<void> {
  await ev(`(${at(path)}?.fireBeat('/lib/behavior/${brain}').catch(() => null), true)`, parcel).catch((err: unknown) => log(`think ${path}`, errorOf(err)));
}

/** How strongly a mouthful is said to be `taste`, 0 for not at all. */
const BANDS = ['barely', 'faintly', 'clearly', 'strongly', 'overpoweringly'];
const strengthOf = (said: string, taste: string): number =>
  1 + BANDS.indexOf(new RegExp(`(${BANDS.join('|')}) ${taste}`, 'i').exec(said)?.[1]?.toLowerCase() ?? '');

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: HALL, wizard: true, committees: [LOUNGE, TERMINUS, TESTBED] });
  await founder.drainProse();
  await founder.cmd('settings set eval.timeoutMs 60000');
}, 600_000);

afterAll(async () => {
  if (!founder?.isOpen()) return;
  await founder.cmd(`goto ${HALL}`).catch(() => undefined);
  await founder.cmd('testharness air-unpin').catch(() => undefined);
  founder.close();
});

// ── the fortnight ────────────────────────────────────────────────────────────

suite.skipIf(!isOwnedTestWorld())('the fortnight: what works on its own (S4)', () => {
  const tub: Record<'kimchi' | 'sauerkraut' | 'bitters' | 'ale', string> = { kimchi: '', sauerkraut: '', bitters: '', ale: '' };
  const sour: Record<string, number[]> = { kimchi: [], sauerkraut: [] };
  const holds = (id: string): Promise<string> => ev(`${byId(id)}.getBulkMaterial('interior')?.getTemplatePath() ?? ''`, TESTBED);

  /** Lift the lid, take a mouthful, put it back: what it tastes of. */
  async function mouthful(s: Session, id: string): Promise<string> {
    await say(s, `open #${id}`, 100);
    const { text } = await say(s, `taste #${id}`);
    await say(s, `close #${id}`, 100);
    return text;
  }

  it('S4 [setup] · a cook puts up kimchi and sauerkraut; bitters and a wort are laid down beside them', async () => {
    await founderAt(HALL);
    expectOk((await say(founder, 'testharness air-pin 293')).r);
    const cook = uniqueHandle('food-soak-cook');
    const s = await visitor(cook, SHOP);
    expectOk((await say(founder, `testharness competence ${cook} cooking proficient`)).r);
    const made: Array<[string, string[]]> = [
      ['kimchi', [CHILI, CHILI, CHILI, '/goods/cuisine/thing/crop/garlic', '/goods/cuisine/thing/crop/ginger']],
      ['sauerkraut', ['/goods/cuisine/thing/produce/juniper-berries']],
    ];
    const pails: string[] = [];
    // A pot is what lets anybody cook, and each dish wants a clean pail to come out in.
    for (const path of [COOK_POT, PAIL, PAIL]) await say(s, `drop #${await hand(s, path)}`, 100);
    for (const [dish, rest] of made) {
      for (const [path, data] of [[PAIL, { interiorMaterial: SALTED_CABBAGE, interiorAmount: 1.4 }], ...rest.map((p) => [p])] as Array<[string, Record<string, unknown>?]>) {
        await say(s, `drop #${await hand(s, path, data)}`, 100);
      }
      await hasMade(s, dish);
      const done = await getting(s, `cook ${dish}`);
      expectOk(done.r);
      const pail = done.ids[0];
      expect(pail, `no pail of ${dish} came to hand: ${done.text}`).toBeTruthy();
      pails.push(pail!);
      await say(s, `drop #${pail}`, 100);
    }
    // Into the crocks, where they are left.
    for (const [i, dish] of (['kimchi', 'sauerkraut'] as const).entries()) {
      tub[dish] = await hand(s, CROCK);
      await say(s, `drop #${tub[dish]}`, 100);
      expectOk((await say(s, `pour #${pails[i]} into #${tub[dish]}`)).r);
    }
    // Laid down by hand: the steeping and the mash are the blocking drive's.
    tub.bitters = await hand(s, JAR, { interiorMaterial: STEEPING, interiorAmount: 2 });
    await say(s, `close #${tub.bitters}`);
    await say(s, `drop #${tub.bitters}`, 100);
    tub.ale = await hand(s, CROCK, { interiorMaterial: WORT, interiorAmount: 5 });
    await say(s, `drop #${tub.ale}`, 100);
    const barm = await hand(s, BARM);
    expectOk((await say(s, `pour #${barm} into #${tub.ale} --amount 0.05L`)).r);
    for (const dish of ['kimchi', 'sauerkraut'] as const) {
      const first = await mouthful(s, tub[dish]);
      sour[dish]!.push(strengthOf(first, 'sour'));
      // It is only salted cabbage yet.
      expect(sour[dish]![0], first).toBeLessThan(2);
    }
    expect(await holds(tub.bitters)).toBe(STEEPING);
    s.close();
  }, 1_800_000);

  it('S4 [span] · kimchi and sauerkraut sour by the day, and are sound at a fortnight', async () => {
    expect(tub.sauerkraut, 'nothing was put up').not.toBe('');
    let last = '';
    for (const days of [2, 4, 9]) {
      await advanceLiving(`${days} days`, []);
      const s = await visitor(uniqueHandle('food-soak-taster'), SHOP);
      for (const dish of ['kimchi', 'sauerkraut'] as const) {
        last = await mouthful(s, tub[dish]);
        sour[dish]!.push(strengthOf(last, 'sour'));
        // Nothing went off in there: the acid is what keeps it.
        expect(last, dish).not.toMatch(/\brot|\bmold|spoiled|revolting/i);
      }
      s.close();
    }
    log('S4 how sour, day 0 · 2 · 6 · 15', JSON.stringify(sour));
    for (const [dish, read] of Object.entries(sour)) {
      expect(read[1]!, `${dish}, two days`).toBeGreaterThan(0);
      expect(read[2]!, `${dish}, six days, sourer than two`).toBeGreaterThan(read[1]!);
      expect(read[3]!, `${dish}, a fortnight`).toBeGreaterThanOrEqual(read[2]!);
    }
  }, 3 * 3_600_000);

  it('S4 [span] · the wort is ale and the bitters are bitters', async () => {
    expect(tub.ale, 'nothing was laid down').not.toBe('');
    await advanceLiving('2 days', []);
    const s = await visitor(uniqueHandle('food-soak-taster'), SHOP);
    const ale = await mouthful(s, tub.ale);
    const bitters = await mouthful(s, tub.bitters);
    s.close();
    // ⚠ Its strength and not its keeping: an ale left past its work may turn.
    expect(ale).toMatch(/alcohol|vinegar|sour/i);
    expect(await holds(tub.ale), ale).not.toBe(WORT);
    expect(await holds(tub.bitters), bitters).toBe(BITTERS);
    expect(strengthOf(bitters, 'bitter'), bitters).toBeGreaterThanOrEqual(4);
  }, 3_600_000);
});

// ── the month ────────────────────────────────────────────────────────────────

interface Day {
  day: number;
  pie: boolean;
  restroomSoiled: number;
  /** The house's balance, zorkmids. */
  balance: number;
  taken: number;
  kitchenPaid: number;
  barPaid: number;
  /** Each order the keeper had on the board, with what it paid: `cheese 12`. */
  ordered: string[];
  unfilled: string[];
  /** What the patron asked for and did not get, in the bar's words. */
  refused: string[];
  /** The bar's highballs, on the rack or standing about: clean, dirty, and with something in them. */
  highballs: { clean: number; dirty: number; full: number };
  /** What stands in the lounge, and what is good of each thing a pie is made of: in the kitchen, then behind the bar. */
  pies: string[];
  larder: Record<string, string>;
  /** Vessels standing empty in the kitchen, and everything in it. */
  empties: number;
  kitchenThings: number;
  /** Loaves on the baker's counter, and what the bakery has taken since the month began. */
  loaves: number;
  breadTaken: number;
}

suite.skipIf(!isOwnedTestWorld())('the month: the lounge, and one diet (S1, S5)', () => {
  const month: Day[] = [];
  let ran = false;
  const patron = uniqueHandle('food-soak-patron');
  const carrier = uniqueHandle('food-soak-carrier');
  const eater = uniqueHandle('food-soak-eater');
  const eaterName = 'Perrin' + String(Date.now()).slice(-3).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!);

  /** What the par sheet names, each with the piece that fills it. */
  let pieces: Record<string, string> = {};
  const accountOf = (house: string): string => `BankingApi.accountIdsOf('${house}')`;
  const balance = (): Promise<number> =>
    ev(`${accountOf(HOUSE)}.then((ids) => ids.reduce((n, id) => n + BankingApi.balanceOf(id).minor, 0) / BankingApi.money(1).minor)`);
  /**
   * What the baker's house has taken. ⚠ Its books are read by nobody who does not keep them, so this is every rise in its
   * balance between one read and the next: bread is all it sells, and a wage paid out never counts against it.
   */
  const bread = { held: 0, taken: 0 };
  const breadSales = async (): Promise<number> => {
    const held = await ev<number>(
      `${accountOf(BAKERY_HOUSE)}.then((ids) => ids.reduce((n, id) => n + BankingApi.balanceOf(id).minor, 0) / BankingApi.money(1).minor)`,
      TERMINUS,
    );
    bread.taken += Math.max(0, held - bread.held);
    bread.held = held;
    return bread.taken;
  };
  const pies = (): Promise<number> =>
    ev(
      `${at(WARREN)}.getMembers().flatMap((r) => r.getContents())` +
        `.filter((t) => /-pizza$/.test(t.getTemplatePath() ?? '') && t.getPortionsLeft() > 0).length`,
    );

  const piesNow = (): Promise<string[]> =>
    ev(`${at(WARREN)}.getMembers().flatMap((r) => r.getContents()).filter((t) => /-pizza$/.test(t.getTemplatePath() ?? '')).map((t) => t.getPresentation() + ' ' + t.getPortionsLeft())`);
  /** Litres or pieces of each line that have not turned, `kitchen/rail`. */
  const larder = (): Promise<Record<string, string>> =>
    ev(
      `((has) => Object.fromEntries(${JSON.stringify([...KITCHEN_LINES, 'olive'])}.map((k) => [k, has(${at(KITCHEN)}, k) + '/' + has(${at(BAR)}, k)])))` +
        `((room, k) => Number(room.getContents().filter((t) => !t.isAgent()).flatMap((t) => [t, ...(MixinApi.isContainer(t) ? t.getContents() : [])]).reduce((n, t) => n + (` +
        `MixinApi.isBulkable(t) && t.hasInteriorBulk() ? (t.getBulkMaterial('interior')?.hasTag(k) ? t.getBulkAmount('interior').rawValue() : 0) : ` +
        `MixinApi.isTangible(t) && t.getMaterial()?.hasTag(k) && !(MixinApi.isFresh(t) && t.getFreshnessBand() !== 'fresh') ? 1 : 0), 0).toFixed(2)))`,
    );

  const highballs = (): Promise<Day['highballs']> =>
    ev(
      `((all) => ({ clean: all.filter((g) => !g.isSoiled() && g.isBulkEmpty('interior')).length, dirty: all.filter((g) => g.isSoiled() && g.isBulkEmpty('interior')).length, ` +
        `full: all.filter((g) => !g.isBulkEmpty('interior')).length }))` +
        `(${at(BAR)}.getContents().flatMap((t) => [t, ...(MixinApi.isContainer(t) ? t.getContents() : [])]).filter((t) => /\\/highball$/.test(t.getTemplatePath() ?? '')))`,
    );

  /** Three drinks at the bar, had and set down; what they cost. */
  async function sitting(n: number, refused: string[]): Promise<number> {
    const s = await visitor(patron, BAR);
    let paid = 0;
    for (let i = 0; i < DRINKS_A_SITTING; i++) {
      const drink = ROUND[(n * DRINKS_A_SITTING + i) % ROUND.length]!;
      const got = await getting(s, `order ${drink}`);
      paid += Number(/\((\d+) zorkmids?\)/.exec(got.text)?.[1] ?? 0);
      const glass = got.ids[0];
      if (!glass) {
        refused.push(`${drink}: ${got.text.slice(0, 160)}`);
        continue;
      }
      await say(s, `drink #${glass}`, 100);
      await say(s, `put #${glass} on bar`, 100);
    }
    await s.signOut();
    return paid;
  }

  /** Every order on the board filled: the piece fronted, set on the bench and paid for. */
  async function fillTheBoard(): Promise<Pick<Day, 'kitchenPaid' | 'barPaid' | 'ordered' | 'unfilled'>> {
    for (const keeper of KEEPERS) await think(keeper, 'restocks');
    let s = await visitor(carrier, BAR);
    // Up to sixty lines are read and posted: let the keeper finish before the board is read.
    await s.listen(30_000).catch(() => '');
    const out: Pick<Day, 'kitchenPaid' | 'barPaid' | 'ordered' | 'unfilled'> = { kitchenPaid: 0, barPaid: 0, ordered: [], unfilled: [] };
    const listed = plain(await (await s.cmd('job')).said());
    for (const [, n, category, pay] of listed.matchAll(/\[(\d+)\]\s+deliver (\S+) to the receiving bench — (\d+) zorkmids?/g)) {
      out.ordered.push(`${category!} ${pay!}`);
      const piece = pieces[category!];
      let done = false;
      for (let i = 0; piece && i < 12 && !done; i++) {
        await say(s, `put #${await hand(s, piece)} on bench`, 100);
        try {
          done = (await s.cmd(`job complete ${n}`)).status === 'ok';
        } catch (err) {
          // The board is slow on a busy box, and a line that never answered leaves the session behind it. ⚠ The order may be paid all the same.
          log(`S1 job complete ${n} (${category})`, errorOf(err));
          await s.signOut();
          s = await visitor(carrier, BAR);
          done = !plain(await (await s.cmd('job')).said()).includes(`[${n}]`);
        }
      }
      if (!done) out.unfilled.push(category!);
      else if (KITCHEN_LINES.has(category!)) out.kitchenPaid += Number(pay);
      else out.barPaid += Number(pay);
    }
    await s.signOut();
    for (const keeper of KEEPERS) await think(keeper, 'restocks');
    return out;
  }

  /** Somebody sits in the lounge until a pie is there, and has a slice of it. A pie takes Stew one to four minutes. */
  async function waitForPie(): Promise<boolean> {
    const s = await visitor(uniqueHandle('food-soak-guest'), BAR);
    try {
      expectOk((await say(s, 'south')).r);
      for (let i = 0; i < 16; i++) {
        if ((await pies()) > 0) {
          await say(s, 'eat pizza --quick');
          return true;
        }
        if (i % 4 === 0) await think(STEW, 'caters');
        await s.listen(20_000).catch(() => '');
      }
      return false;
    } finally {
      s.close();
    }
  }

  /** Somebody uses the restroom, and Stew goes round after them: how many surfaces are left worse than marked. */
  async function restroom(): Promise<number> {
    const s = await visitor(uniqueHandle('food-soak-guest'), RESTROOM);
    await say(s, 'go stall');
    const me = (await s.queryOne('me', 'ref'))?.stuffId;
    await stage(`#${String(me)}`, 'setBladderL', 0.3);
    await say(s, 'relieve');
    await say(s, 'out');
    s.close();
    for (let i = 0; i < 4; i++) {
      await think(STEW, 'tidies');
      await advanceWorldClock('11 minutes');
    }
    return ev(
      `(async () => { const Commons = await StuffApi.resolveExport('/lib/cleanliness/Commons', 'Commons'); ` +
        `return (await new Commons(${at(RESTROOM)}).surfaces()).filter((t) => ['soiled', 'filthy'].includes(t.soilBand())).length; })()`,
    );
  }

  // S5: what the eater makes of the two things on their plate, and of what they were raised on.
  const expects = (b: string, dish: string): string => `${b}.expectedLiking(${dish})`;
  const raisedOn = async (id: string): Promise<Record<string, number>> =>
    ev(
      `((b) => Object.fromEntries(Object.keys(b.getChildhood()).filter((k) => k.startsWith('dish:')).slice(0, 5)` +
        `.map((k) => [k.slice(5), ${expects('b', 'k.slice(5)')}])))(${byId(id)})`,
      TESTBED,
    );
  const plate: { heat: number[]; cheese: number[]; raised: Array<Record<string, number>>; said: string[] } = { heat: [], cheese: [], raised: [], said: [] };
  /** The words for a chili's heat, mildest first. */
  const HEAT = [/barely spicy/, /faintly spicy/, /clearly spicy/, /hot enough to make your eyes water/];

  async function dinner(day: number): Promise<void> {
    const s = await Session.open(eater, { startLocation: HALL });
    // Staging finds a character by its name, and an embodied one's is not its account's.
    s.handle = eaterName;
    await s.drainProse();
    await nourish(s);
    const me = String((await s.queryOne('me', 'ref'))?.stuffId);
    const cheese = await hand(s, CHEESE);
    // ⚠ One each time: a chili is gone at a taste.
    const chilies = [await hand(s, CHILI), await hand(s, CHILI), await hand(s, CHILI)];
    await say(s, `taste #${cheese}`);
    const said = (await say(s, `taste #${chilies.shift()}`)).text;
    if (day % 7 === 1 || day === MONTH_DAYS) {
      // ⚠ A read of the body's own state is refused to a founder standing under somebody else's title.
      await founderAt(HALL);
      plate.said.push(said);
      plate.heat.push(HEAT.findIndex((w) => w.test(said)));
      plate.cheese.push(await ev<number>(`((b, f) => ${expects('b', 'b.dishOf(f)')})(${byId(me)}, ${byId(cheese)})`, TESTBED));
      plate.raised.push(await raisedOn(me));
    }
    // Twice more that day, an hour apart: a taste teaches once an hour, and never palls.
    for (let i = 0; i < 2; i++) {
      await advanceWorldClock('65 minutes');
      for (const id of [cheese, chilies.shift()]) await say(s, `taste #${id}`, 100);
    }
    await say(s, `drop #${cheese}`, 100);
    s.close();
  }

  it('S1, S5 [setup] · the patron can pay, the par sheet is read, and the eater was raised in Terminus', async () => {
    await fundedAccount(patron, 1_500, 'food soak: a month at the bar');
    await fundedAccount(carrier, 1, 'food soak: the carrier');
    // ⚠ Only somebody who came in by the door was raised anywhere (`embody`).
    await (await Session.embody(eater, { name: eaterName })).signOut();
    // ⚠ Staged: no house of this world but the bar opens on any money, so no hand of the city is paid.
    const reserve = await Session.open(uniqueHandle('food-soak-gov'), { startLocation: BANK, offices: [GOVERNOR] });
    for (const who of HANDS) log(`wages for ${who}`, squash(await (await reserve.cmd(`reserve override 40 to ${who} "food soak: a week's wages"`)).said()));
    reserve.close();
    await say(founder, `office vacate ${GOVERNOR}`);
    pieces = Object.fromEntries((await ev<Array<{ category: string; exemplar: string }>>(`${at(HOUSE)}.getParLines()`)).map((l) => [l.category, l.exemplar]));
    log('S1 the par sheet', `${Object.keys(pieces).length} lines; the house holds ${await balance()} z`);
    for (const line of KITCHEN_LINES) expect(pieces[line], `the kitchen's ${line}`).toBeTruthy();
    expect(await breadSales()).toBeGreaterThanOrEqual(0);
  }, 1_800_000);

  it('S1, S5 [span] · a game month, lived a day at a time', async () => {
    expect(Object.keys(pieces).length, 'the par sheet was never read').toBeGreaterThan(0);
    const breadAt = await breadSales();
    for (let day = 1; day <= MONTH_DAYS; day++) {
      await advanceToHour(9);
      for (const who of [...BAR_PEOPLE, BAKER, ...HANDS]) await nourishCast(who).catch((err: unknown) => log(`feeding ${who}`, errorOf(err)));
      const filled = await fillTheBoard();
      const refused: string[] = [];
      let taken = await sitting(day * 2, refused);
      const pie = await waitForPie();
      const restroomSoiled = await restroom();
      await dinner(day);
      // A hand gone hungry looks for something to eat of its own accord, and pays for it.
      const hungry = HANDS[day % HANDS.length]!;
      const [id, where] = await ev<string[]>(`((b) => [b?.stuffId ?? '', b?.getContainer()?.getTemplatePath() ?? ''])(${at(hungry)})`, TERMINUS);
      if (id && where) {
        await founderAt(where);
        await say(founder, `testharness pool #${id} satiation 25`, 200);
        await think(hungry, 'fends', TERMINUS);
        await founder.listen(20_000).catch(() => '');
        await think(hungry, 'fends', TERMINUS);
        await founder.listen(20_000).catch(() => '');
        await breadSales();
      }
      await advanceWorldClock('6 hours');
      taken += await sitting(day * 2 + 1, refused);
      await founderAt(BAR);
      const read: Day = {
        day,
        pie,
        restroomSoiled,
        taken,
        ...filled,
        refused,
        highballs: await highballs(),
        pies: await piesNow(),
        larder: await larder(),
        balance: await balance(),
        ...(await ev<{ empties: number; kitchenThings: number }>(
          `((all) => ({ kitchenThings: all.length, empties: all.filter((t) => MixinApi.isBulkable(t) && !t.isFixedInPlace() && t.getBulkMaterialPath('interior') === null).length }))` +
            `(${at(KITCHEN)}.getContents())`,
        )),
        loaves: await ev<number>(`${at(BAKERY)}.getContents().flatMap((t) => MixinApi.isContainer(t) ? t.getContents() : []).filter((t) => /-loaf$/.test(t.getTemplatePath() ?? '')).length`, TERMINUS),
        breadTaken: (await breadSales()) - breadAt,
      };
      month.push(read);
      log(`S1 day ${day}`, JSON.stringify(read));
    }
    log('S5 the plate', JSON.stringify(plate));
    ran = true;
  }, 14 * 3_600_000);

  const lived = (): void => expect(ran, 'the month did not run to its end').toBe(true);

  it('S1 · pizza kept coming: never two days running without one', () => {
    lived();
    const none = month.filter((d) => !d.pie).map((d) => d.day);
    log('S1 days with no pie', JSON.stringify(none));
    expect(none.filter((d) => none.includes(d + 1)), JSON.stringify(none)).toEqual([]);
  });

  it('S1 · the restroom stayed kept: the pies did not come first', () => {
    lived();
    const past = month.filter((d) => d.restroomSoiled > 0).map((d) => d.day);
    expect(past.filter((d) => past.includes(d + 1)), JSON.stringify(past)).toEqual([]);
  });

  it('S1 · the stock keeps up, and the bar does not go broke on flour', () => {
    lived();
    const sum = (f: (d: Day) => number): number => month.reduce((n, d) => n + f(d), 0);
    const [taken, kitchen, bar] = [sum((d) => d.taken), sum((d) => d.kitchenPaid), sum((d) => d.barPaid)];
    log('S1 the month’s money', JSON.stringify({ taken, kitchen, bar, balance: month.map((d) => d.balance) }));
    // The kitchen is on the par sheet at all: what Stew uses is ordered again.
    expect(kitchen, 'nobody ordered anything for the kitchen all month').toBeGreaterThan(0);
    // What the free pizza costs the house is less than what its customers left on the bar.
    expect(kitchen, JSON.stringify({ taken, kitchen, bar })).toBeLessThan(taken);
    // It could still pay for its orders in the last week, and still posted them.
    const last = month.slice(-7);
    expect(last.reduce((n, d) => n + d.kitchenPaid + d.barPaid, 0), 'no order was filled in the last week').toBeGreaterThan(0);
    expect(month.at(-1)!.balance).toBeGreaterThan(0);
  });

  it('S1 · empty bottles and crocks do not pile up in the kitchen', () => {
    lived();
    const [first, last] = [month[0]!, month.at(-1)!];
    log('S1 empties', JSON.stringify(month.map((d) => [d.empties, d.kitchenThings])));
    // ⚠ The bin takes no bottle (caters), so a few stand about; a dozen more than it opened with is a heap.
    expect(last.empties - first.empties, `${first.empties} → ${last.empties}`).toBeLessThanOrEqual(12);
  });

  it('S1 · the baker still sells bread, and a hungry hand still buys it', async () => {
    lived();
    log('S1 bread', JSON.stringify(month.map((d) => [d.loaves, d.breadTaken])));
    // ⚠ Before the player below buys one: all of this was the city's own.
    expect(month.at(-1)!.breadTaken, 'nobody in the city bought any bread in a month').toBeGreaterThan(0);
    await advanceToHour(10);
    const s = await visitor(patron, BAKERY);
    const bought = await say(s, 'buy loaf');
    s.close();
    expectOk(bought.r);
  }, 900_000);

  it('S5 · the cheese grew on them, the chili burns less, and what they were raised on hardly faded', () => {
    lived();
    const [heat, cheese, raised] = [plate.heat, plate.cheese, plate.raised];
    expect(heat[0], plate.said[0]).toBeGreaterThanOrEqual(0);
    expect(heat.at(-1)!, plate.said.join('\n')).toBeLessThan(heat[0]!);
    expect(cheese.at(-1)!, JSON.stringify(cheese)).toBeGreaterThan(cheese[0]!);
    // Half in a year of three hundred and sixty days, so a month takes a little and never a tenth.
    const dishes = Object.keys(raised[0]!);
    expect(dishes.length, 'raised on nothing').toBeGreaterThan(0);
    for (const dish of dishes) {
      const [then, now] = [raised[0]![dish]!, raised.at(-1)![dish]!];
      expect(now, dish).toBeLessThanOrEqual(then + 1e-9);
      expect(then - now, dish).toBeLessThan(0.1);
    }
  });
});

// ── the season ───────────────────────────────────────────────────────────────

suite.skipIf(!isOwnedTestWorld())('the season: the larder and the pig (S2, S3)', () => {
  const farmer = uniqueHandle('food-soak-farmer');
  const beds: Array<{ crop: string; pot: string; slow: boolean }> = [];
  let pig = '';
  const kg: number[] = [];
  let ran = false;
  let leg = '';

  const plantIn = (pot: string): Promise<{ stage: string; band: string; ripe: boolean } | null> =>
    ev(
      `((p) => p ? { stage: p.getGrowthStage(), band: p.getConditionBand(), ripe: p.isHarvestable() } : null)(${byId(pot)}.getOccupant('plant'))`,
      TESTBED,
    );
  const weighs = (id: string): Promise<number> => ev(`${byId(id)}.getMass().rawValue()`, TESTBED);

  it('S2, S3 [setup] · every packet is sown in the spring, and a weaned pig is drafted', async () => {
    await toSeasonDay(0, 80);
    await advanceToHour(9);
    await founderAt(PEN);
    expectOk((await say(founder, 'testharness air-pin 296')).r);
    const s = await visitor(farmer, PEN);
    for (const seed of [...SEASON_CROPS, ...SLOW_CROPS]) {
      // A half-barrel of soil: a pot's three liters stop a squash where it stands.
      const pot = await hand(s, POT, {
        interiorCapacity: 12,
        interiorMaterial: POTTING_SOIL,
        interiorAmount: 12,
        reserves: { moisture: { capacityValue: 5, currentValue: 5, unit: 'L', theme: 'cultivation', floorEffect: 'wilting' } },
      });
      await say(s, `drop #${pot}`, 100);
      const packet = await hand(s, `/goods/cuisine/thing/seed/${seed}`);
      expectOk((await say(s, `plant #${packet} in #${pot}`)).r);
      beds.push({ crop: seed.split('/')[1]!, pot, slow: SLOW_CROPS.includes(seed) });
    }
    expect((await say(s, 'draft 1')).r.status).toBe('ok');
    s.close();
    pig = await ev<string>(`${at(PEN)}.getContents().find((t) => MixinApi.isOrganism(t) && /suidae/.test(t.getSpecies()?.getTemplatePath() ?? ''))?.stuffId ?? ''`, TESTBED);
    expect(pig, 'no sow was drafted').not.toBe('');
    // ⚠ The book holds grown sows and nothing farrows yet, so this one is made a weaner: three weeks old today.
    await stage(`#${pig}`, 'setAge', 21);
    kg.push(await weighs(pig));
    log('S3 the weaner', `${kg[0]} kg`);
    expect(kg[0]!).toBeLessThan(60);
    expect((await plantIn(beds[0]!.pot))?.stage).toBe('seedling');
  }, 3_600_000);

  it('S2, S3 [span] · a season: watered every third day, the pig fed and watered every day', async () => {
    expect(pig, 'nothing was sown').not.toBe('');
    for (let day = 0; day < SEASON_DAYS; day++) {
      if (day % 3 === 0) for (const { pot } of beds) expectOk(await founder.cmd(`testharness soil-moisture #${pot} 1`));
      for (const stock of ['satiation', 'hydration']) expectOk(await founder.cmd(`testharness pool #${pig} ${stock} 100`));
      await advanceLiving('1 days', []);
      if (day % 30 !== 29) continue;
      kg.push(await weighs(pig));
      log(`day ${day + 1}`, `the pig ${kg.at(-1)} kg`);
      for (const { crop, pot } of beds) log(`day ${day + 1} ${crop}`, JSON.stringify(await plantIn(pot)));
    }
    ran = true;
  }, 12 * 3_600_000);

  it('S2 · each crop of the season is ripe, picked and tasted; the slow ones are alive and further on', async () => {
    expect(ran, 'the season did not run to its end').toBe(true);
    await advanceToHour(9);
    const s = await visitor(farmer, PEN);
    await hand(s, SICKLE);
    const failed: string[] = [];
    for (const { crop, pot, slow } of beds) {
      const plant = await plantIn(pot);
      if (slow) {
        if (plant === null || plant.band === 'dead' || plant.stage === 'seedling') failed.push(`${crop}: ${JSON.stringify(plant)}`);
        continue;
      }
      const picked = await getting(s, `harvest #${pot}`);
      const good = picked.ids[0];
      if (picked.r.status !== 'ok' || !good) {
        failed.push(`${crop}: ${JSON.stringify(plant)} — ${picked.text.slice(0, 160)}`);
        continue;
      }
      const tasted = (await say(s, `taste #${good}`)).text;
      if (!/tastes|smells/i.test(tasted)) failed.push(`${crop} tastes of nothing: ${tasted.slice(0, 160)}`);
      for (const id of picked.ids) await say(s, `drop #${id}`, 50);
    }
    s.close();
    expect(failed, failed.join('\n')).toEqual([]);
  }, 3 * 3_600_000);

  it('S3 · the pig is grown, killed and jointed: a hind leg off it', async () => {
    expect(ran, 'the season did not run to its end').toBe(true);
    kg.push(await weighs(pig));
    log('S3 its weight', JSON.stringify(kg));
    for (let i = 1; i < kg.length; i++) expect(kg[i]!, JSON.stringify(kg)).toBeGreaterThanOrEqual(kg[i - 1]!);
    expect(kg.at(-1)!, JSON.stringify(kg)).toBeGreaterThan(kg[0]! * 2);

    const s = await visitor(farmer, PEN);
    for (const [skill, band] of [['butchery', 'proficient'], ['cooking', 'proficient']]) {
      expectOk((await say(founder, `testharness competence ${farmer} ${skill} ${band}`)).r);
    }
    const knife = await hand(s, KNIFE);
    const saw = await hand(s, SAW);
    expectOk((await say(s, `slaughter #${pig}`)).r);
    const body = await ev<string>(`${at(PEN)}.getContents().find((t) => /Corpse$/i.test(t.getTemplatePath() ?? ''))?.stuffId ?? ''`, TESTBED);
    expect(body, 'no carcass stands in the pen').not.toBe('');
    const LEG = `[...${at(PEN)}.getContents(), ...${byId(String((await s.queryOne('me', 'ref'))?.stuffId))}.getContents()]` +
      `.find((t) => MixinApi.isTangible(t) && t.getMaterial()?.hasTag('pork-leg'))?.stuffId ?? ''`;
    for (let i = 0; i < 6 && leg === ''; i++) {
      await say(s, `butcher #${body}`);
      leg = await ev<string>(LEG, TESTBED);
    }
    expect(leg, 'no hind leg came off it').not.toBe('');
    for (const tool of [knife, saw]) await say(s, `drop #${tool}`, 100);
    await say(s, `get #${leg}`);
    expect(await carried(s)).toContain(leg);
    s.close();
  }, 3_600_000);

  it('S3 · salted and smoked over a banked fire, it is a ham', async () => {
    expect(leg, 'there is no leg to salt').not.toBe('');
    await advanceToHour(9);
    const s = await visitor(farmer, COOKHOUSE);
    const oven = String((await s.query('~here:i:[keyword.oven]', { fields: 'ref' }))[0]?.stuffId ?? '');
    expect(oven, 'no oven in the cookhouse').not.toBe('');
    // ⚠ A fire left burning in the shut cookhouse takes the air out of it (W13a).
    await say(s, 'open window');
    await say(s, `stoke log into #${oven}`);
    await say(s, `light #${oven}`);
    await say(s, `draught #${oven} banked`);
    await advanceWorldClock('40 minutes');
    await hand(s, SALT);
    await hasMade(s, 'ham');
    const cured = await getting(s, 'cook ham');
    expectOk(cured.r);
    const ham = cured.ids[0];
    expect(ham, cured.text).toBeTruthy();
    const tasted = (await say(s, `taste #${ham}`)).text;
    s.close();
    expect(tasted).toMatch(/salty/i);
    expect(tasted).toMatch(/smoke/i);
    expect(tasted).not.toMatch(/revolting|\brot/i);
  }, 3_600_000);
});
