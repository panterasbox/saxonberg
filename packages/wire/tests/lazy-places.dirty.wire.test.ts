/**
 * ⭐⭐ **Lazy places — the blocking drive** (requirements § The drive, steps
 * 1–15, numbered the same).
 *
 * One thing is asked fifteen ways: a place comes into memory when somebody's
 * act reaches for it, and nobody playing can tell. So each step reads two
 * things: what the player reads, and which places stand ({@link standing}).
 *
 * The scaffold is stood in wherever a step does not need the launch world.
 * Steps 2, 3, 5 and 15 are ABOUT the launch world: its start, its Post, its
 * lit streets, and a walk from one end of it to the other. Step 8's ferry is the
 * one the game ships.
 *
 * ⚠ `.dirty.`: it wants a world just started, with nobody in it yet (steps 1 and
 * 2 read what a START made), and it restarts the world. From the repo root:
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/lazy-places.dirty.wire.test.ts
 *
 * ⏳ Steps 13 and 14 wait for the unchanged install (wave W-B4): they are
 * written, and skipped until {@link UNCHANGED_INSTALL} says it is there.
 */

import { afterAll, afterEach, beforeAll, describe as suite, expect, it } from 'vitest';
import {
  APPROACH,
  BANK,
  CAT,
  CELLAR_DOOR,
  EXITS,
  GATE,
  HALL,
  HUT,
  LIBRARY,
  LOT,
  NOTEBOOK,
  PLAZA,
  SERVER_URL,
  SHOP,
  Session,
  TESTBED,
  TPA,
  WORKS,
  YARD,
  advanceWorldClock,
  declareFile,
  evict,
  expectOk,
  fundedAccount,
  hand,
  isOwnedTestWorld,
  plain,
  pinWeather,
  unpinWeather,
  restartWorld,
  serverLog,
  stage,
  uniqueHandle,
  worldClockNow,
} from '../src/harness';

export const DIRTY_REASON =
  'reads what a fresh start made with nobody in it, lets places go, writes a ' +
  'row with a way to nowhere into the testbed, and restarts the world';

declareFile({
  file: 'lazy-places.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'panterasbox-lounge', 'saxonberg', 'eternal-city', 'tpa', 'transport', 'trade-painting'],
  dirtyReason: DIRTY_REASON,
});

/** ⏳ W-B4: a start where nothing changed installs nothing. Turned on by the wave that builds it. */
const UNCHANGED_INSTALL = false;

/* ─────────────────────────── the places ─────────────────────────── */

const LOUNGE = '/world/lounge';
const BAR = `${LOUNGE}/place/bar`;
const OFFICE = `${LOUNGE}/place/office`;
const KITCHEN = `${LOUNGE}/place/kitchen`;
const RESTROOM = `${LOUNGE}/place/restroom`;
const DAVE = `${LOUNGE}/agent/dave`;
/** What the lounge's row stages, and so what a start of the launch world makes. */
const STAGED = [BAR, KITCHEN, OFFICE];

const CAPITAL = '/world/saxonberg';
const SQUARE = `${CAPITAL}/place/square`;
const POST = `${CAPITAL}/post/place/post`;
const POST_BACK = `${CAPITAL}/post/place/post-back-room`;
const STUDIO = `${CAPITAL}/studio/place/set`;
const B_STREET = `${CAPITAL}/place/b-street`;
const GREEN_ROOM = `${CAPITAL}/studio/place/green-room`;
const BUTTONWOOD = `${CAPITAL}/buttonwood/place/buttonwood`;
const MARKET = '/world/eternal-city';
const CORNER = `${MARKET}/place/corner`;
/** The shops the bar buys from: two its opening orders are placed with, two more its keeper asks a price of on a first round. */
const SUPPLIERS = ['greengrocer', 'grocer', 'merchant', 'restaurant-supply'].map((shop) => `${MARKET}/${shop}/place/${shop}`);

/** Every place of the launch world. */
const LAUNCH: readonly string[] = [
  ...STAGED,
  RESTROOM,
  `${LOUNGE}/place/lounge`,
  ...['square', 'embassy-row', 'fenced-lot', 'b-street', 'chamber-row', 'court-street', 'residence-gate', 'mall-pool', 'mall-south'].map(
    (street) => `${CAPITAL}/place/${street}`,
  ),
  ...['buttonwood', 'central-bank', 'prime-ministers-office', 'courthouse', 'guild-hall', 'archive', 'post', 'watch-house'].map(
    (hall) => `${CAPITAL}/${hall}/place/${hall}`,
  ),
  POST_BACK,
  STUDIO,
  GREEN_ROOM,
  `${CAPITAL}/watch-house/place/constables-room`,
  `${CAPITAL}/guild-hall/place/members-room`,
  ...['corner', 'middle', 'far-end', 'alley'].map((street) => `${MARKET}/place/${street}`),
  ...['greengrocer', 'grocer', 'goodkin', 'merchant', 'restaurant-supply', 'trade-court'].map((shop) => `${MARKET}/${shop}/place/${shop}`),
];

/** Every place of the scaffold a step here could bring by mistake. */
const SCAFFOLD: readonly string[] = [
  ...['plaza', 'approach', 'yard', 'hut', 'works', 'cellar', 'passage', 'shaft-head', 'shaft-foot', 'lane', 'market', 'pigpen', 'bare-field'].map(
    (leaf) => `${TESTBED}/place/${leaf}`,
  ),
  ...['bank', 'library', 'stacks', 'hall', 'shop'].map((leaf) => `${TESTBED}/building/place/${leaf}`),
  LOT,
];

/** A place with four ways out, one of them through a door two places share, and its zones up to the root. */
const WORKS_FLOOR = '/world/terminus/city/goods-yards/rubber-works/place/ground/works/floor';
const RUBBER_WORKS = WORKS_FLOOR.slice(0, WORKS_FLOOR.indexOf('/place/'));
/** What its doorway gives onto. */
const WORKS_YARD = '/world/terminus/city/goods-yards/yard';
const ZONES_ABOVE = [RUBBER_WORKS, '/world/terminus/city/goods-yards', '/world/terminus'];

const SQUARE_CONSOLE = `${CAPITAL}/thing/console`;
const STRAY = `${TESTBED}/agent/stray`;
/** A place the testbed's own row stages. */
const KEPT_LANE = `${TESTBED}/place/lane`;

const TOWPATH = '/world/terminus/coast/estuary/lower-towpath';
const LANDING = '/world/terminus/coast/nesbit-ferry/landing';
const BANK_HALL = '/world/terminus/city/counting-houses/banking-hall';

/** The strongest thing to smell that a hand can carry. */
const TURPENTINE = '/trade/painting/thing/turpentine-jar';

/* ─────────────────────────── the reads ─────────────────────────── */

const squash = (t: string): string =>
  plain(t)
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ ([,)])/g, '$1')
    .trim();

const record: string[] = [];
const note = (line: string): void => void record.push(line);
/** Who is in the world for the step that is running. */
const open: Session[] = [];
/** They all sign out: a place somebody is in, or has only dropped out of, is not let go. */
async function everybodyOut(): Promise<void> {
  for (const s of open.splice(0)) await (s.isOpen() ? s.signOut() : Promise.resolve()).catch(() => s.close());
}

async function person(prefix: string, at: string, opts: Parameters<typeof Session.open>[1] = {}): Promise<Session> {
  const s = await Session.open(uniqueHandle(prefix), { startLocation: at, ...opts });
  open.push(s);
  await s.drainProse();
  return s;
}

async function say(s: Session, line: string): Promise<{ ok: boolean; said: string }> {
  await s.drainProse();
  const r = await s.cmd(line);
  const details = (r.notes as Array<{ detail?: string }>).map((n) => n.detail ?? '').join(' ');
  const said = `${squash(await r.said())} ${details}`.trim();
  const entry = `${s.handle.replace(/^wire-/, '')}> ${line} → ${r.status} · ${said.slice(0, 220)}`;
  // (A step that waits for something asks the same twice over: once is enough to read.)
  if (!record.slice(-2).includes(entry)) note(entry);
  return { ok: r.status === 'ok', said };
}

/** The obvious-exits line of `look`. */
async function ways(s: Session): Promise<string> {
  for (let i = 0; i < 3; i++) {
    const line = /Obvious exits: (.*?)\.(?:\s|$)/.exec((await say(s, 'look here')).said)?.[1];
    if (line !== undefined) return line;
  }
  throw new Error('no exits line in three looks');
}

let founder: Session | null = null;
/**
 * The founder reads `expr` in the land at `parcel` (an eval's value, JSON-shaped; a
 * promise is awaited). He stands in the library, which has
 * a lamp of its own and leads to the bank the testbed stages: by night a look in
 * the annex would stand the plaza for its light.
 */
async function ev<T>(expr: string, parcel: string = TESTBED): Promise<T> {
  if (founder === null || !founder.isOpen()) founder = await Session.open('founder', { startLocation: LIBRARY, wizard: true, committees: [TESTBED, LOUNGE, '/world/terminus'] });
  const r = await founder.cmd(`eval --parcel ${parcel} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`);
  let said = (await r.said()).trim();
  const VALUE = /: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 15 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) said += `\n${await founder.listen(1_000)}`;
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

/** Which of `paths` stand in memory now, sorted. */
const standing = async (paths: readonly string[]): Promise<string[]> =>
  (await ev<string[]>(`${JSON.stringify(paths)}.filter((p) => StuffApi.findAllByTemplatePath(p).length > 0)`)).sort();

/** Let every one of `paths` that stands go; what would not, by the veto that kept it. */
async function whatWouldNotGo(paths: readonly string[]): Promise<string[]> {
  const held: string[] = [];
  for (const path of await standing(paths)) {
    const { held: why } = await evict(path);
    if (why !== null) held.push(why);
  }
  return held;
}
/** They all go, or the step says what is keeping them. ⚠ A place with somebody cast in it never does: an NPC is not culled. */
async function letGo(paths: readonly string[]): Promise<void> {
  let held = await whatWouldNotGo(paths);
  const wanderers = [CAT, STRAY].filter((animal) => held.some((why) => why.startsWith(animal)));
  if (wanderers.length > 0) {
    // The testbed's animals wander, and wherever one is, is kept. They are put back.
    for (const animal of wanderers) await founder!.cmd(`goto ${PLAZA} --subject ${animal}`);
    held = await whatWouldNotGo(paths);
  }
  expect(held.join(' · '), 'nothing keeps them').toBe('');
}

/** How many of a room's sides are open to the weather. */
const openSides = (path: string): Promise<number> => ev<number>(`StuffApi.findByTemplatePath('${path}').exposure().openSides`);

/** Where one of the lounge's people is. */
const whereIs = (path: string): Promise<string | null> => ev<string | null>(`StuffApi.findByTemplatePath('${path}')?.getEnclosingPlace()?.getTemplatePath() ?? null`, LOUNGE);

async function until<T>(what: string, ask: () => Promise<T>, good: (v: T) => boolean, ms = 60_000): Promise<T> {
  const deadline = Date.now() + ms;
  for (;;) {
    const v = await ask();
    if (good(v)) return v;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 1_000));
  }
}

/** Content rows over the CMS's own routes, as `s`. */
function cms(s: Session): { read(path: string): Promise<{ body: string; version: string }>; write(path: string, body: string, version: string): Promise<void> } {
  const headers = { cookie: s.cookie };
  return {
    async read(path) {
      const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=content&path=${encodeURIComponent(path)}`, { headers });
      expect(res.status, `reading ${path}`).toBe(200);
      return (await res.json()) as { body: string; version: string };
    },
    async write(path, body, version) {
      const { token } = (await (await fetch(`${SERVER_URL()}/api/cms/csrf`, { headers })).json()) as { token: string };
      const res = await fetch(`${SERVER_URL()}/api/cms/write`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
        body: JSON.stringify({ backend: 'content', path, body, version }),
      });
      expect(res.status, `writing ${path}: ${await res.text()}`).toBe(200);
    },
  };
}

const HOUR = 3_600;
/** The clock on to `hour` of the day, unless it is within `slack` hours of it already. */
async function toHour(hour: number, slack = 3): Promise<void> {
  const into = (await worldClockNow()) % 86_400;
  if (Math.abs(into - hour * HOUR) <= slack * HOUR) return;
  await advanceWorldClock(`${Math.ceil(((hour * HOUR - into + 86_400) % 86_400) / 60)} minutes`);
}

const RUNGS = ['pitch dark', 'barely enough to move by', 'enough to work by', 'good working light', 'bright', 'glaring'];
/** The rung `analyze light` puts the room on, by its words. */
async function rung(s: Session): Promise<number> {
  const { said } = await say(s, 'analyze light');
  const at = RUNGS.findIndex((r) => said.toLowerCase().includes(r));
  expect(at, `analyze light named no rung: ${said}`).toBeGreaterThanOrEqual(0);
  return at;
}

interface Front {
  play?: { goods?: unknown[]; gigs?: unknown[] };
}
/** The front page, with nobody signed in. */
async function frontPage(): Promise<string> {
  const res = await fetch(`${SERVER_URL()}/api/front`);
  expect(res.ok, `the front page answered ${res.status}`).toBe(true);
  return JSON.stringify((await res.json()) as Front);
}

/* ─────────────────────────── the steps ─────────────────────────── */

suite.skipIf(!isOwnedTestWorld())('lazy places — the blocking drive', () => {
  /** The front page as it was before anybody signed in. */
  let atFirst = '';
  /** How many sides of the bank stood open before the plaza outside did (step 12). */
  let bankAlone = -1;
  /** What stood of the launch world then: the founder who reads it stands in the library. */
  let started: string[] = [];

  beforeAll(async () => {
    // Nobody is in yet: the page a stranger reads, and only then the founder.
    atFirst = await until('the bar’s orders on the front page', frontPage, (page) => /Dave's Bar/.test(page), 120_000);
    started = await standing(LAUNCH);
    note(`at the start: ${started.join(', ')}`);
  }, 900_000);

  afterEach(everybodyOut, 120_000);

  afterAll(async () => {
    await unpinWeather(APPROACH).catch(() => undefined);
    founder?.close();
    // eslint-disable-next-line no-console -- the drive's own record
    console.log(`\n[lazy places] record:\n${record.map((l) => `  · ${l}`).join('\n')}`);
  }, 120_000);

  it('1 · [instant · staged] one place, its zones to the root, and no other — four ways out and three zones deep; a shared door; a console', async () => {
    const beside = ['ground/stove-house', 'ground/wing/store', 'loft/loft'].map((l) => `${RUBBER_WORKS}/place/${l}`);
    await letGo([WORKS_FLOOR, ...beside, WORKS_YARD]);
    const launch = (await standing(LAUNCH)).filter((p) => !SUPPLIERS.includes(p));
    await stage(WORKS_FLOOR);
    expect(await ev<number>(`StuffApi.findByTemplatePath('${WORKS_FLOOR}').getExits().size`, '/world/terminus')).toBe(4);
    expect(await standing([WORKS_FLOOR, ...beside, WORKS_YARD])).toEqual([WORKS_FLOOR]);
    expect(await standing([PLAZA])).toEqual([]);
    bankAlone = await openSides(BANK);
    expect(await standing([`${RUBBER_WORKS}/thing/glass-door`]), 'the door standing in the way does not wait').toHaveLength(1);
    expect(await standing(ZONES_ABOVE)).toEqual([...ZONES_ABOVE].sort());
    // (The bar's keeper is about his first day's orders meanwhile: step 2.)
    expect((await standing(LAUNCH)).filter((p) => !SUPPLIERS.includes(p))).toEqual(launch);

    // A console: the capital's Square, whose board has the lounge and Market Street on it.
    expect(await standing([SQUARE])).toEqual([]);
    await stage(SQUARE);
    await until('the Square’s console', () => standing([SQUARE_CONSOLE]), (up) => up.length === 1);
    expect((await standing(LAUNCH)).filter((p) => !SUPPLIERS.includes(p))).toEqual([...launch, SQUARE].sort());

    // A shared door: the shop and the yard name one gate. The gate stands, and making the shop made no yard.
    const yard = await standing([YARD]);
    await stage(SHOP);
    expect(await standing([GATE, YARD, CELLAR_DOOR])).toEqual([CELLAR_DOOR, GATE, ...yard].sort());
  }, 300_000);

  it('2 · [staged] a start with nobody signed in: the bar with its staff on shift and its orders on the front page; no Post, no studio, no Market Street', async () => {
    expect(atFirst).toMatch(/Ale, a keg/);
    // ⚠ The first day the bar ever trades it orders its stock, and an order names a
    // far place: its suppliers' shops. A later start orders nothing afresh (step 15).
    expect(started.filter((p) => !SUPPLIERS.includes(p))).toEqual([...STAGED].sort());
    const behind = await ev<number>(`StuffApi.findByTemplatePath('${BAR}').getContents().filter((o) => o.isAgent()).length`, LOUNGE);
    expect(behind, 'somebody is behind the bar').toBeGreaterThan(0);

    // ⭐ Walk into the Post: it stands because somebody went there. By day, when a
    // street is its own light and a look in it fetches none of the halls'.
    await toHour(12);
    const visitor = await person('lp-post', SQUARE);
    expect(await standing([SQUARE, POST, POST_BACK, STUDIO])).toEqual([SQUARE]);
    expect((await say(visitor, 'go northeast')).ok).toBe(true);
    expect((await say(visitor, 'look here')).said).toMatch(/Saxonberg Post/);
    expect(await standing([POST, POST_BACK])).toEqual([POST]);
    // Its seats are all to be filled by people, and its house is there to say so.
    expect(await standing([`${CAPITAL}/post/idea/saxonberg-post`])).toHaveLength(1);
    // By day Dave is on shift in his office, which nobody has opened the door of.
    await until('Dave at his books', () => whereIs(DAVE), (at) => at === OFFICE);
    // A workplace with a roster: whoever is due is there when it is opened.
    // (Saxonberg has one: every seat on Market Street is for a player to fill.)
    expect(await standing([BUTTONWOOD])).toEqual([]);
    const thirsty = await person('lp-cup', BUTTONWOOD);
    await until('the barista due on shift', async () => (await say(thirsty, 'look here')).said, (said) => /Here: [^.]*barista, behind the counter/i.test(said), 30_000);
  }, 600_000);

  it('3 · [instant · player] the ways out read as before, a locked door as locked, and none is open “as far as you know”', async () => {
    const reader = await person('lp-ways', POST);
    expect(await ways(reader)).toBe('southwest and east (the brass-plated door, locked)');
    const shopper = await person('lp-doors', SHOP);
    await stage(CELLAR_DOOR, 'setOpen', false);
    await stage(CELLAR_DOOR, 'setLocked', true);
    expect(await ways(shopper)).toBe('west, south (the yard gate, locked), and down (the cellar door, locked)');
    expect((await say(shopper, `look ${EXITS.shop.cellar}`)).said).not.toMatch(/as far as you know/i);
    for (const line of [`go ${EXITS.shop.cellar}`, `go ${EXITS.shop.yard}`]) {
      const tried = await say(shopper, line);
      expect(tried.ok).toBe(false);
      expect(tried.said).toMatch(/\block/i);
    }
  }, 300_000);

  it('4 · [instant · player] a room with no lamp, lit from its street: by day it is bright, whoever wakes in it', async () => {
    await toHour(12);
    await stage(APPROACH);
    await pinWeather('clear', APPROACH);
    await letGo([HUT, APPROACH]);
    const sleeper = await person('lp-hut', HUT);
    const { said } = await say(sleeper, 'look here');
    expect(said).toMatch(/small timber hut/i);
    expect(said).not.toMatch(/pitch dark|shapes and edges/i);
    expect(await rung(sleeper)).toBeGreaterThanOrEqual(RUNGS.indexOf('enough to work by'));
    // One way out: the lane its light comes in from, and nothing the lane leads to.
    expect(await standing([APPROACH, WORKS, YARD])).toEqual([APPROACH]);
  }, 300_000);

  it('5 · [short · player] after dark, its street’s lamps burning, a room reads as it did', async () => {
    await toHour(22, 1);
    // The capital's street burns its own lamps, with every hall off it let go, and
    // though nobody had been there when the town lit them at dusk.
    await whatWouldNotGo([B_STREET, STUDIO, GREEN_ROOM]);
    const late = await person('lp-night', B_STREET);
    expect(await rung(late)).toBeGreaterThanOrEqual(RUNGS.indexOf('enough to work by'));
    await say(late, 'look here');
    expect(await standing([STUDIO, GREEN_ROOM]), 'its own light is enough').toEqual([]);
    // The hut has no lamp. What comes in to it at night is what came in with
    // everything around it standing, for somebody who wakes there with nothing.
    await stage(APPROACH);
    await stage(PLAZA);
    const awake = await person('lp-dark', HUT);
    const asEver = { light: await rung(awake), look: (await say(awake, 'look here')).said };
    await everybodyOut();
    await letGo([HUT, APPROACH]);
    const woken = await person('lp-woke', HUT);
    const look = (await say(woken, 'look here')).said;
    expect({ light: await rung(woken), look }).toEqual(asEver);
  }, 300_000);

  it('6 · [instant · player] a shout is heard two places off, from the right direction, and not three', async () => {
    await toHour(12);
    // The lot, the plaza, then the lane two off and, past the bank, the library
    // three. The plaza carries it because the plaza stands; nothing is stood to.
    await stage(PLAZA);
    const near = await person('lp-near', LOT);
    const two = await person('lp-two', APPROACH);
    const three = await person('lp-three', LIBRARY);
    for (const s of [two, three]) await s.drainProse();
    expect((await say(near, 'shout Fire drill!')).ok).toBe(true);
    const heard = squash(await two.listen(2_000, { sinceDrain: true }));
    note(`two off heard: ${heard}`);
    expect(heard, 'heard').toMatch(/From the \w+, a distant shout\./);
    // The lot lies past the plaza, and the plaza is north of the lane.
    expect.soft(heard, 'from the right direction').toMatch(/From the north\b/);
    expect(squash(await three.listen(500, { sinceDrain: true }))).not.toMatch(/shout/i);
  }, 300_000);

  it('7 · [instant · player] a smell from next door reaches you; from a place nobody has stood, nothing', async () => {
    const nose = await person('lp-nose', APPROACH);
    // (An untrained nose calls turpentine wood.)
    const YARD_AIR = /The air smells .*\b(turpentine|wood|animal)/i;
    expect((await say(nose, 'smell')).said).not.toMatch(YARD_AIR);
    expect(await standing([YARD]), 'a sniff stands nothing').toEqual([]);
    // Somebody takes turpentine into the yard, which is strong enough to carry next door.
    const painter = await person('lp-yard', YARD);
    for (let i = 0; i < 3; i++) expect((await say(painter, `drop #${await hand(painter, TURPENTINE)}`)).ok).toBe(true);
    expect((await say(painter, 'smell')).said).toMatch(YARD_AIR);
    expect((await say(nose, 'smell')).said, 'the yard reaches the lane').toMatch(YARD_AIR);
  }, 300_000);

  it('8 · [instant · player] through each kind of way: an open one, a door, a one-way, a console, a ferry', async () => {
    await toHour(12);
    // The window in the shop sells when somebody is on shift in its seat, and the
    // scaffold's is for a drive to fill.
    const clerk = await person('lp-clerk', SHOP);
    expect((await say(clerk, 'job apply for ticket-clerk')).ok).toBe(true);
    expect((await say(clerk, 'clock on')).ok).toBe(true);
    const fare = uniqueHandle('lp-walk');
    await fundedAccount(fare, 60);
    founder?.close();
    founder = null;
    const walker = await Session.open(fare, { startLocation: APPROACH });
    open.push(walker);
    expect((await say(walker, `go ${EXITS.approach.plaza}`)).ok).toBe(true);
    expect((await say(walker, `go ${EXITS.plaza.hall}`)).ok).toBe(true);
    expect((await say(walker, 'look here')).said).toMatch(/testbed hall/i);
    expect((await say(walker, `go ${EXITS.hall.plaza}`)).ok).toBe(true);

    // ⭐ The console: its board names three stops and stands none of them. A ticket
    // from the window in the shop names the stop it is for, and stands it neither.
    expect((await say(walker, `go ${EXITS.plaza.shop}`)).ok).toBe(true);
    const worksBefore = await standing([WORKS, TPA.works]);
    const sold = await say(walker, 'tpa ticket works');
    expect(sold.ok, sold.said).toBe(true);
    expect((await say(walker, `go ${EXITS.shop.plaza}`)).ok).toBe(true);
    const board = (await say(walker, 'tpa')).said;
    for (const stop of ['The Works', 'The Hall', 'The Yard']) expect(board).toContain(stop);
    expect(await standing([WORKS, TPA.works]), 'neither the ticket nor the board stands its stop').toEqual(worksBefore);
    const rode = await say(walker, 'teleport works');
    expect(rode.ok, rode.said).toBe(true);
    expect((await say(walker, 'look here')).said).toMatch(/testbed works/i);
    expect(await standing([WORKS, TPA.works])).toEqual([TPA.works, WORKS].sort());

    // Nor does a launch console's board stand what is on it.
    expect(await standing([CORNER])).toEqual([]);
    const reader = await person('lp-board', SQUARE);
    expect((await say(reader, 'go booth')).ok).toBe(true);
    const routes = (await say(reader, 'tpa')).said;
    for (const stop of ['The Lounge', 'Market Street']) expect(routes).toContain(stop);
    expect(await standing([CORNER])).toEqual([]);

    // A way that leads one way only: out of the glasshouse by its vent, and not back in.
    const diver = await person('lp-one', `${RUBBER_WORKS}/place/ground/stove-house`);
    expect(await ways(diver)).toMatch(/\beast \(the vent door/);
    expect((await say(diver, 'open vent')).ok).toBe(true);
    const out = await say(diver, 'go east');
    expect(out.ok, out.said).toBe(true);
    expect(await standing([WORKS_YARD])).toEqual([WORKS_YARD]);
    expect(await ways(diver)).not.toMatch(/vent/);

    // The ferry: the landing across stands before the fare is taken.
    await letGo([LANDING]);
    const rider = uniqueHandle('lp-ferry');
    const teller = await Session.open(rider, { startLocation: BANK_HALL });
    expectOk(await teller.cmd('bank open'));
    const gov = await Session.open('founder', { startLocation: BANK_HALL });
    expectOk(await gov.cmd(`reserve override 20 to ${rider} "wire: ferry fare"`));
    teller.close();
    gov.close();
    founder = null;
    const s = await Session.open(rider, { startLocation: TOWPATH });
    open.push(s);
    const crossed = await say(s, 'go across');
    expect(crossed.ok, crossed.said).toBe(true);
    await until('the landing', () => s.query('~here', { fields: 'ref' }) as Promise<Array<{ displayName?: string }>>, (r) => /Nesbit's landing/i.test(r[0]?.displayName ?? ''), 90_000);
  }, 600_000);

  it('9 · [instant · player] a way to a place not built yet refuses as before, and its author is told', async () => {
    const field = `${TESTBED}/place/bare-field`;
    const nowhere = `${TESTBED}/place/lazy-places-nowhere`;
    await letGo([field]);
    await ev('1');
    const rows = cms(founder!);
    const shipped = await rows.read(field);
    const data = JSON.parse(shipped.body) as { exits: Record<string, unknown> };
    try {
      await rows.write(field, JSON.stringify({ ...data, exits: { ...data.exits, east: { destination: nowhere } } }, null, 2), shipped.version);
      const author = await person('lp-stub', field);
      expect(await ways(author)).toMatch(/\beast\b/);
      const tried = await say(author, 'go east');
      expect(tried.ok).toBe(false);
      expect(tried.said).toContain('Nothing lies that way yet.');
      // `errors` answers its keeper on the diagnostics topic, not as prose.
      await (await founder!.cmd('errors')).said();
      expect(squash(founder!.diagnostics())).toContain(`exit east names ${nowhere}, which does not exist`);
    } finally {
      await rows.write(field, shipped.body, (await rows.read(field)).version);
    }
  }, 300_000);

  it('10 · [instant · player] the map and a route across town answer, and make no place', async () => {
    const walker = await person('lp-map', APPROACH);
    for (const way of [EXITS.approach.plaza, EXITS.plaza.bank]) expect((await say(walker, `go ${way}`)).ok).toBe(true);
    await say(walker, 'look here');
    expect((await say(walker, `go ${EXITS.bank.plaza}`)).ok).toBe(true);
    await whatWouldNotGo(SCAFFOLD);
    const before = await standing([...SCAFFOLD, ...LAUNCH]);
    expect((await say(walker, 'map testbed')).said).toMatch(/Your map of testbed/i);
    const route = await say(walker, 'route to the testbed bank');
    expect(route.ok, route.said).toBe(true);
    expect(await standing([...SCAFFOLD, ...LAUNCH])).toEqual(before);
  }, 300_000);

  it('11 · [staged] a neighbor is let go: look, light and sound still answer; what a zone stages is not let go', async () => {
    await toHour(12);
    const stayer = await person('lp-stay', HUT);
    const before = { ways: await ways(stayer), light: await rung(stayer) };
    await letGo([APPROACH]);
    expect({ ways: await ways(stayer), light: await rung(stayer) }).toEqual(before);
    const caller = await person('lp-call', APPROACH);
    await stayer.drainProse();
    expect((await say(caller, 'shout Anybody home?')).ok).toBe(true);
    expect(squash(await stayer.listen(2_000, { sinceDrain: true }))).toMatch(/From the \w+, (someone shouts, "Anybody home\?"|a (faint|distant) shout\.)/);
    // The testbed stands, so the lane its zone stages does, with nobody in it.
    const { held } = await evict(KEPT_LANE);
    expect(held, 'its zone keeps it').toMatch(/its zone keeps it standing/);
    expect(await standing([KEPT_LANE])).toEqual([KEPT_LANE]);
    expect(await standing(STAGED)).toEqual([...STAGED].sort());
  }, 300_000);

  it('12 · [short · staged] weather and a draft cross an open way; fire spreads through one', async () => {
    // The bank's doorway onto the plaza lets the weather in whether or not the plaza
    // stands: its building says which rooms are its own.
    expect(bankAlone, 'step 1 read it').toBeGreaterThan(0);
    await stage(PLAZA);
    expect(await openSides(BANK)).toBe(bankAlone);
    // The weather of the lane is the weather at the hut's open door.
    const inside = await person('lp-wet', HUT);
    await pinWeather('clear', APPROACH);
    const calm = (await say(inside, 'analyze weather')).said;
    await pinWeather('storm', APPROACH);
    const wild = (await say(inside, 'analyze weather')).said;
    expect(wild).not.toBe(calm);
    expect(wild).toMatch(/storm|wind|rain|thunder/i);
    await unpinWeather(APPROACH);

    // A book burning in the works sets light to one lying in the lane outside.
    const lane = await person('lp-lane', APPROACH);
    const smith = await person('lp-smith', WORKS);
    for (const s of [lane, smith]) {
      const book = await hand(s, NOTEBOOK);
      expect((await say(s, `drop #${book}`)).ok).toBe(true);
    }
    expect((await say(smith, 'stoke charcoal into forge')).ok).toBe(true);
    expect((await say(smith, 'light forge')).ok).toBe(true);
    await smith.listen(3_000);
    // (Nothing in a look says a thing is alight. Only a thing alight can be put out.)
    expect((await say(lane, 'douse notebook')).ok).toBe(false);
    expect((await say(smith, 'light notebook')).ok).toBe(true);
    await smith.listen(3_000);
    await advanceWorldClock('3 minutes');
    await until('the fire in the lane', () => say(lane, 'douse notebook'), (tried) => tried.ok, 60_000);
  }, 600_000);

  it.skipIf(!UNCHANGED_INSTALL)('13 · [staged] ⏳ W-B4 — a restart with nothing changed: bodies, goods and doors as they were left, the same stock, nothing made to be destroyed', async () => {
    const count = (): Promise<number> => ev<number>(`StuffApi.findByTemplatePath('${BAR}').getDeepContents().length`);
    const keeper = await person('lp-left', SHOP);
    await stage(CELLAR_DOOR, 'setLocked', false);
    await stage(CELLAR_DOOR, 'setOpen', true);
    await say(keeper, 'get notebook');
    const before = { stock: await count(), ways: await ways(keeper) };
    const handle = keeper.handle;
    await everybodyOut();
    founder?.close();
    founder = null;
    await restartWorld();
    expect(serverLog()).toMatch(/unchanged/i);
    const back = await Session.open(handle);
    open.push(back);
    expect({ stock: await count(), ways: await ways(back) }).toEqual(before);
    expect((await say(back, 'inventory')).said).toMatch(/notebook/i);
  }, 1_800_000);

  it.skipIf(!UNCHANGED_INSTALL)('14 · [staged] ⏳ W-B4 — a restart with one row changed installs that change and no more; a class misspelled is named at the start', () => {
    // Written when the install keeps a fingerprint: it edits one shipped row on
    // disk, restarts, reads the log's one changed pack, then misspells a `class:`
    // and reads the refusal that names it, and puts both files back.
    throw new Error('W-B4 writes the two edits beside the fingerprint it reads');
  });

  it('15 · [instant · player] straight after a restart, the launch world end to end: every step answers, and the slowest is recorded', async () => {
    founder?.close();
    founder = null;
    await restartWorld();
    await until('the front page', frontPage, (page) => /Dave's Bar/.test(page), 300_000);
    // ⭐ A later start orders nothing afresh: the lounge's own stand, and no other
    // place but one a hand at work has sent to since (by day the head bartender
    // restocks, and asks a supplier's counter its price).
    const again = await standing(LAUNCH);
    note(`at the second start: ${again.join(', ')}`);
    expect(again.filter((p) => !p.startsWith(`${MARKET}/`))).toEqual([...STAGED].sort());
    expect(await whereIs(DAVE)).toBe(OFFICE);

    const steps: Array<{ line: string; ms: number }> = [];
    // Every step answers, however long it takes: how long is the record, not the verdict.
    const walk = async (walker: Session, town: string, line: string): Promise<void> => {
      await walker.drainProse();
      // (The box's wall clock steps; this one does not.)
      const at = performance.now();
      const r = await walker.cmd(line, { timeoutMs: 300_000 }).catch((e: unknown) => {
        note(`unanswered: ${line} (${town}), after ${steps.slice(-8).map((s) => `${s.line} ${s.ms} ms`).join(', ')}`);
        throw e;
      });
      steps.push({ line: `${line} (${town})`, ms: Math.round(performance.now() - at) });
      expect(r.status, `${steps.slice(-6).map((s) => s.line).join(', ')}: ${squash(await r.said())}`).toBe('ok');
    };
    // (The office behind the bar is a way a stranger has to find, so it is not on the walk.)
    const tours: ReadonlyArray<{ from: string; lines: readonly string[] }> = [
      { from: `${LOUNGE}/idea/warren`, lines: ['look', 'down', 'look', 'up', 'north', 'look', 'east', 'west', 'south', 'tpa'] },
      { from: CORNER, lines: ['look', 'north', 'south', 'east', 'north', 'south', 'south', 'north', 'east', 'north', 'south', 'northeast', 'southwest', 'south', 'south', 'north'] },
      {
        from: SQUARE,
        lines: ['look', 'northwest', 'southeast', 'northeast', 'southwest', 'east', 'west', 'southeast', 'southwest', 'northeast', 'south', 'north', 'southeast', 'northwest', 'east', 'west', 'northwest',
          'south', 'north', 'west', 'east', 'north', 'north', 'north', 'north', 'south', 'south', 'east', 'north', 'south', 'east', 'west'],
      },
    ];
    for (const { from, lines } of tours) {
      // A walker for each town: the consoles between them ask a fare, and it is the walk that is timed.
      const walker = await person('lp-tour', from);
      for (const line of lines) await walk(walker, from.split('/')[2]!, line);
    }
    steps.sort((a, b) => b.ms - a.ms);
    note(`${steps.length} steps; slowest ${steps.slice(0, 6).map((s) => `${s.line} ${s.ms} ms`).join(', ')}; median ${steps[steps.length >> 1]!.ms} ms`);
    expect(steps.length).toBeGreaterThan(50);
  }, 2_400_000);
});
