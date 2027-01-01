/**
 * ⭐⭐ The front page — the blocking drive's steps that have no browser
 * (front-page plan W8; requirements § The drive). One world, in order: the
 * first test reads the world before anybody has signed in, so this file
 * needs a fresh world (`reset:db`) for every full run.
 *
 * ## Every requirements step, and where it is driven
 *
 * | step | where |
 * |---|---|
 * | 1 | walk (`e2e/tests/front-page-walk.spec.ts`); its data half here, step A (the masthead *Acting*) |
 * | 2 | walk; the count here, step A (`inside` 0 with nobody connected) and step C (one signed in) |
 * | 3 | walk; the two policy reads here, step A (the terms' alpha sentence; any other name a 404) |
 * | 4–6 | walk (the age question is the browser's; nothing reaches the server) |
 * | 7 | walk (the popup); the account's mark here, step C |
 * | 8 | here, step C — an unmarked account is asked once; under 13 closes it |
 * | 9 | `aether-devices.dirty` (a new player arrives with a bound phone; `chat` from it) |
 * | 10 | here, step A (nobody visits: Play's three staged orders) and step D (walk in, a drink served) |
 * | 10a | here, step I (a restart: the rail by a poured bottle's level, the orders by count) |
 * | 11 | here, step E — a player DELIVERS the top order (G2: a bounty is never claimed); it stays on the bench, the house's, through the cleaner's beats (W8b) |
 * | 12 | here, step E — every order delivered: Play is absent |
 * | 13 | `hiring.dirty` steps 1, 5, 7, 18, 19 (the guild, an appointment's filled count, a closed ad's box absent); the open counts' shape here, step A |
 * | 14 | walk (*Apply inside* → sign-in → the guild's ad) |
 * | 15 | `hiring.dirty` steps 1 and 4 (the ad's and the application's pay clause), step 7 (the appointment notice) |
 * | 16 | here, step A (December, estimated, the shipped journal) and steps H + I (a fixture journal through `gen:books` and a restart) |
 * | 17 | here, step H — the export stale against the journal: `lint:books` fails |
 * | 18 | here, step G — an unlinked Twitch gift rises the unclaimed total; linking moves it to the account |
 * | 19 | here, step A — unclaimed 0 |
 * | 20 | here, step F (the post, its public page, six notices sent for five shown, none before); the block in the walk |
 * | 21 | here, step A (the broadcast row and the undated Speakers' row); the words in the walk |
 * | 22 | here, step G (live: the show, the following Saturday); the popup in the walk |
 * | 23 | `public-calendar.dirty` step 1 |
 * | 24 | `public-calendar.dirty` step 3 |
 * | 25 | `public-calendar.dirty` step 1 (*nominations open*); the page's undated row unchanged by a stand, here, step B |
 * | 26 | `public-calendar.dirty` step 2 (the body's and the follower's calendars); the page's dated row, the undated row naming the other two houses, and `election capital`'s *until*, here, step B |
 * | 27 | `floor.dirty` step 16 (a game jump leaves the vote open; the wall jump closes and seats) |
 * | 28 | `floor.dirty` step 6 (the PM's window a real date) and step 8 (silence enacts on the wall) |
 * | 29 | `public-calendar.dirty` step 2 (`calendar add --as` refused); the Guild Master's election on the guild's calendar and never on the page, here, step B |
 * | 30 | here, step I — follows, an unfollow, the open vote's closing, the age mark, the orders, the unclaimed total and Fund read back after a restart (`public-calendar.dirty` step 4 and `floor.dirty` step 18 also restart) |
 * | 31, 32 | walk |
 *
 * ## B2 — how each checkpoint can fail (W8)
 *
 * Every checkpoint carries its own control, read in the same step, so a
 * helper blind to the failure cannot pass it:
 *
 * - A (10): the orders are compared WORD FOR WORD with the three staged ones —
 *   the keeper's own first beat orders other lines and amounts (the W0 probe:
 *   gin 6 L, vodka, soda water), so a lucky shift reads red.
 * - B (26): the dated row must sit within two hours of seven real days out,
 *   and the undated row must CHANGE from step A's (*all three houses*).
 * - C (8): the closed account's link is read present (one row) before the
 *   answer and absent after; the user row by the link's own id.
 * - E (11/12): seen red while the drive was written — a lime order whose bags
 *   rested on the bench stayed on the board (*the delivery isn't done*), which
 *   found the defect `Condition.holdsFor` now fixes (its unit test was made
 *   red by reverting the fix).
 * - G (18): the total is read rising by the gift AND falling by the link.
 * - H (17): `lint:books` is asserted failing on the stale export and passing
 *   after `gen:books`, in the same step.
 * - I (10a): the rail's gin levels after the restart are compared with the
 *   poured levels from before it (one bottle at 0.7 L); a restaged rail reads
 *   six full bottles.
 *
 * Run: `pnpm --filter @saxonberg/server reset:db`, then
 * `WIRE_BOOT=1 WIRE_PORT=<this worktree's> WIRE_BOOT_TIMEOUT=1800000 npx
 * vitest run tests/front-page.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { spawnSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import type { FrontResponse, PublicReleaseRow } from '@saxonberg/types';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  SERVER_URL,
  expectOk,
  stageStanding,
  advanceWallClock,
  advanceToHour,
  advanceWorldClock,
  wallClockNow,
  arrive,
  hand,
  forceDocument,
  restartWorld,
  storedRows,
  PLAZA,
  BANK,
} from '../src/harness';

export const DIRTY_REASON =
  "reads the bar's opening orders before anybody has signed in (only a fresh world has them unvisited), " +
  'delivers them, opens a Speaker election, posts six notices as the Office, closes an account and rewrites ' +
  'the books export for one restart (restored after)';

declareFile({
  file: 'front-page.dirty.wire.test.ts',
  // `saxonberg` ships the weekly broadcast, the Moderators' Guild and the
  // Compact's body; `compact-law` the laws the floor reads;
  // `panterasbox-lounge` Dave's Bar, its staged rail and its opening orders;
  // `eternal-city` Market Street, whose goods the orders name.
  packs: ['platform', 'test-fixtures', 'saxonberg', 'compact-law', 'panterasbox-lounge', 'eternal-city'],
  dirtyReason: DIRTY_REASON,
});

/* ─────────────────────────── the world's names ─────────────────────────── */

const BAR = '/world/lounge/place/bar';
const STEW = '/world/lounge/agent/stew';
const BENCH = '/world/lounge/thing/receiving-bench';
const LOST_AND_FOUND = '/world/lounge/thing/lost-and-found';
const HOUSE = '/world/lounge/idea/business';
const LOUNGE = '/world/lounge';
const GUILD = '/guild/moderators';
const EXECUTIVE = '/compact/executive/organization/prime-minister';
const SHOW = 'The weekly broadcast from the Acting PM';
const ALL_VACANT = 'Elections for the Speakers of all three houses. Every seat is vacant.';
const TWO_VACANT = 'Elections for the Speakers of the Labor and Consumer Houses.';
const CAPITAL_ROW = 'Speaker of the Capital House — the vote closes';
/** What the bar's three opening orders read on Play's Goods — the goods alone (business.yaml `openingOrders`; D48, D60, D81, D83). */
const OPENING = [
  { words: 'Ale, a keg', buyer: "Dave's Bar", pay: 30 },
  { words: 'Gin, two bottles', buyer: "Dave's Bar", pay: 20 },
  { words: 'Limes, two bags', buyer: "Dave's Bar", pay: 4 },
];
/** ⭐ The bar's ONE courier run while it has goods to fetch, as posted (D83): its title, the house, the carriage. */
const RUN = { words: "Courier: whatever needs stocking, from Market Street", house: "Dave's Bar", pay: '3z' };
/** The run's carriage, whole zorkmids (the head bartender's `restocks` duty's `reward`). */
const CARRIAGE = 3;
/** Each order's good, by its first word: what one piece of it is (business.yaml's exemplars). */
const PIECE: Record<string, { template: string; word: string; category: string }> = {
  Ale: { template: '/world/eternal-city/merchant/thing/keg/ale-keg', word: 'keg', category: 'ale' },
  Gin: { template: '/world/eternal-city/merchant/thing/spirit-bottle/gin', word: 'gin', category: 'gin' },
  Limes: { template: '/world/eternal-city/greengrocer/thing/produce-bag/limes', word: 'limes', category: 'lime' },
  Tonic: { template: '/world/eternal-city/grocer/thing/mixer-bottle/tonic', word: 'tonic', category: 'tonic' },
};
/** The floor's windows the drive shortens (the law-set dials' test seam, as the floor drives do). */
const SHORT: ReadonlyArray<[string, number]> = [
  ['conviction.buildPeriodSeconds', 3600],
  ['legislature.certifyWindowSeconds', 3600],
];
const DAY_MS = 86_400_000;

/* ─────────────────────────── the books ─────────────────────────── */

const REPO = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');
const JOURNAL = join(REPO, 'books', 'saxonberg.beancount');
const EXPORT = join(REPO, 'packages', 'server', 'books.json');
/**
 * ⭐ The fixture months (step 16), appended to the shipped journal so its
 * December reads the same: January estimated with a Twitch support line;
 * February the same plus a founder line (an expense the founder paid —
 * never support, so it changes nothing while the month is estimated);
 * March booked (its booked expenses ARE its running costs), and April
 * estimated — which Fund does NOT show: once a month is booked, the latest
 * booked month is the one shown (the owner, 2026-12-24).
 */
const FIXTURE = `
; ── the drive's fixture months (front-page.dirty step 16; restored after) ──
2027-01-01 custom "estimate" "2027-01" 244.00 USD
2027-01-15 * "Twitch" "January's support"
  Income:Support:Twitch   -30.00 USD
  Equity:Founder           30.00 USD
2027-02-01 custom "estimate" "2027-02" 244.00 USD
2027-02-15 * "Twitch" "February's support"
  Income:Support:Twitch   -30.00 USD
  Equity:Founder           30.00 USD
2027-02-20 * "Anthropic" "the founder paid for Claude"
  Expenses:Making:Claude   100.00 USD
  Equity:Founder          -100.00 USD
2027-03-01 custom "estimate" "2027-03" 244.00 USD
2027-03-10 * "AWS" "hosting"
  Expenses:Infrastructure:Hosting   250.00 USD
  Equity:Founder                   -250.00 USD
2027-04-01 custom "booked" "2027-03"
2027-04-01 custom "estimate" "2027-04" 244.00 USD
`;
let journalShipped = '';
let exportShipped = '';

/** Run one of the server's books scripts; its exit status and output. */
function books(script: 'gen:books' | 'lint:books'): { status: number; out: string } {
  const run = spawnSync('pnpm', ['-s', '-C', join(REPO, 'packages', 'server'), script], {
    encoding: 'utf-8',
    env: { ...process.env, NODE_OPTIONS: '', VSCODE_INSPECTOR_OPTIONS: '' },
  });
  return { status: run.status ?? -1, out: `${run.stdout}${run.stderr}` };
}

/** Put the shipped journal and export back exactly as they were. */
function restoreBooks(): void {
  if (journalShipped) writeFileSync(JOURNAL, journalShipped);
  if (exportShipped) writeFileSync(EXPORT, exportShipped);
}

/* ─────────────────────────── reads ─────────────────────────── */

const testAuth = (): Record<string, string> =>
  process.env.TEST_AUTH_TOKEN ? { 'x-test-auth': process.env.TEST_AUTH_TOKEN } : {};

/** The anonymous front body at `nowMs` — the real route's fan-out, unmemoized (`/auth/test-front`). */
async function front(nowMs = Date.now()): Promise<FrontResponse> {
  const res = await fetch(`${SERVER_URL()}/auth/test-front?now=${nowMs}`, { headers: testAuth() });
  expect(res.ok, `test-front answered ${res.status}`).toBe(true);
  return (await res.json()) as FrontResponse;
}

/** An anonymous GET: its status and body, and no cookie set. */
async function anonymous(path: string): Promise<{ status: number; body: string }> {
  const res = await fetch(`${SERVER_URL()}${path}`);
  expect(res.headers.get('set-cookie'), `${path} sets no cookie`).toBeNull();
  return { status: res.status, body: await res.text() };
}

/** A POST to a test route (`/auth/test-twitch`). */
async function post(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...testAuth() },
    body: JSON.stringify(body),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${route} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}
const twitch = (op: string, spec: Record<string, unknown> = {}) => post('/auth/test-twitch', { op, ...spec });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Poll until `ok` answers true, or fail after `ms`, naming what never came. */
async function until(what: string, ok: () => Promise<boolean>, ms = 30_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(1_000);
  }
}

/** What a command answered, as one plain line. */
async function say(s: Session, line: string): Promise<string> {
  return plain(await (await s.cmd(line)).said()).replace(/\s+/g, ' ').trim();
}

/** The staged twitch user id test-login gives a handle's linked Twitch account. */
const linkedId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'default'}`;

/** A test-login by hand: its cookie (a drive that must not open a socket through `Session`). */
async function signIn(handle: string, extra: Record<string, unknown> = {}): Promise<string> {
  const res = await fetch(`${SERVER_URL()}/auth/test-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...testAuth() },
    body: JSON.stringify({ handle, withCharacter: true, startLocation: PLAZA, ...extra }),
  });
  expect(res.ok, `test-login answered ${res.status}`).toBe(true);
  return (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
}

/** `/auth/status` as the cookie's account. */
async function status(cookie: string): Promise<{ isAuthenticated: boolean; ageAsked?: boolean; user?: { id: string } }> {
  const res = await fetch(`${SERVER_URL()}/auth/status`, { headers: { cookie } });
  return (await res.json()) as { isAuthenticated: boolean; ageAsked?: boolean; user?: { id: string } };
}

/** The Pacific civil date and hour of an instant. */
function pacific(atMs: number): { date: string; weekday: string; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(atMs);
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, weekday: get('weekday'), hour: Number(get('hour')), minute: Number(get('minute')) };
}

/** The next Saturday at 10:30 Pacific, after `fromMs` — inside the broadcast's hour. */
function saturdayHalfPastTen(fromMs: number): number {
  for (let t = fromMs - (fromMs % 3_600_000) + 3_600_000; ; t += 3_600_000) {
    const p = pacific(t);
    if (p.weekday === 'Sat' && p.hour === 10) return t + 30 * 60_000;
  }
}

/* ─────────────────────────── the cast ─────────────────────────── */

let founder: Session; // the Prime Minister's seat by default; on the lounge committee for `eval`
let reader: Session; // a follower
let readerHandle = '';
let olderHandle = ''; // an account from before the build, marked in step C
const voters: Session[] = [];
const voterHandles: string[] = [];
const record: string[] = [];

/** The bar's gin bottles' levels, liters, sorted (eval as the founder on the lounge committee). */
async function ginLevels(): Promise<number[]> {
  const said = await say(
    await theFounder(),
    `eval --parcel ${LOUNGE} return JSON.stringify(StuffApi.findAllByTemplatePath('${BAR}')[0].getContents()` +
      `.filter((t) => String(t.getTemplatePath()).endsWith('/spirit-bottle/gin')).map((t) => t.getInteriorAmount().value))`,
  );
  const m = /(\[[^\]]*\])/.exec(said.replace(/\\"/g, '"'));
  expect(m, `eval answered no list: ${said.slice(-300)}`).toBeTruthy();
  return (JSON.parse(m![1]!) as number[]).map((v) => Math.round(v * 1000) / 1000).sort();
}

/** The open gigs on the bar's board, as `job` lists them: ` [2] deliver gin to the receiving bench — 23 zorkmids …`. */
async function gigs(s: Session): Promise<Array<{ n: string; category: string; line: string }>> {
  const listed = plain(await (await s.cmd('job')).said());
  return listed
    .split('\n')
    .map((l) => /^\s*\[(\d+)\]\s+(deliver (\S+) .*)$/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ n: m[1]!, category: m[3]!, line: m[2]! }));
}

/**
 * ⭐ Deliver one open order whose words start `first` (G2: a bounty is never
 * claimed — the goods are set on the bench and `job complete` turns them in
 * at the board, which checks the bench then). The goods are handed to the
 * carrier a piece at a time (`hand`): buying them on Market Street is the
 * economy's, not the front page's.
 */
async function deliver(s: Session, first: string): Promise<string> {
  const piece = PIECE[first];
  expect(piece, `no piece known for an order of ${first}`).toBeDefined();
  const open = await gigs(s);
  const gig = open.find((g) => g.category === piece!.category);
  expect(gig, `no gig for ${first} on the board:\n${open.map((g) => `${g.n} ${g.line}`).join('\n')}`).toBeDefined();
  let said = '';
  for (let i = 0; i < 12; i++) {
    await hand(s, piece!.template);
    expectOk(await s.cmd(`put ${piece!.word} on bench`));
    const done = await s.cmd(`job complete ${gig!.n}`);
    said = plain(await done.said()).trim();
    if (done.status === 'ok') return `[${gig!.n}] ${gig!.line} — ${i + 1} piece(s): ${said}`;
  }
  throw new Error(`the ${first} order was never complete: ${said}`);
}

/** A carrier with a bank account (a bounty pays into one), standing in the bar. */
async function carrierAtBar(): Promise<Session> {
  const h = uniqueHandle('fp-carrier');
  const atBank = await Session.open(h, { startLocation: BANK });
  expectOk(await atBank.cmd('bank open'));
  atBank.close();
  return Session.open(h, { startLocation: BAR });
}

/** The founder's `eval` in the lounge, its value JSON-shaped (a promise is awaited). */
async function ev<T = unknown>(expr: string): Promise<T> {
  const f = await theFounder();
  const r = await f.cmd(`eval --parcel ${LOUNGE} Promise.resolve(${expr}).then((v) => JSON.stringify(v ?? null))`);
  let said = (await r.said()).trim();
  const VALUE = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 10 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await f.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  return JSON.parse(JSON.parse(m![1]!) as string) as T;
}

/** What rests on the bar's receiving bench and is in its lost-and-found box: template paths, and each good's titled owner kind. */
async function benchAndBox(): Promise<{ bench: Array<{ path: string; owner: string }>; box: string[] }> {
  return ev(
    `(() => { const one = (p) => StuffApi.findByTemplatePath(p);` +
      ` const titled = (t) => { const o = MixinApi.isChattel(t) ? t.stampedOwner() : null; return { path: String(t.getTemplatePath()), owner: o ? o.kind + ':' + (o.templatePath ?? o.path ?? o.office ?? '') : 'none' }; };` +
      ` return { bench: one('${BENCH}').getPlaced().map(titled), box: one('${LOST_AND_FOUND}').getContents().map((t) => String(t.getTemplatePath())) }; })()`,
  );
}

/**
 * ⭐ Stew's beat in the bar (the cleaner's round, sanitation's shipped seam
 * `fireBeat`): his round is driven until he stands in the bar — a beat, and
 * past his ten-minute dwell when a beat moved nothing — then `beats` more
 * there. Answers how many beats he took in the bar.
 */
async function stewBeatsInBar(beats: number): Promise<number> {
  // He is one of the bar's people: the bar stands, and he with it.
  await ev(`StuffApi.singleton('${BAR}').then(() => true)`);
  const where = (): Promise<string> => ev<string>(`StuffApi.findByTemplatePath('${STEW}')?.getEnclosingPlace()?.getTemplatePath() ?? ''`);
  for (let i = 0; i < 20 && (await where()) !== BAR; i++) {
    await ev(`StuffApi.findByTemplatePath('${STEW}')?.fireBeat('/lib/behavior/tidies')`);
    if ((await where()) !== BAR) await advanceWorldClock('11 minutes');
  }
  expect(await where(), 'Stew reaches the bar on his round').toBe(BAR);
  let inBar = 0;
  for (let i = 0; i < beats; i++) {
    expect(await ev<boolean>(`StuffApi.findByTemplatePath('${STEW}')?.fireBeat('/lib/behavior/tidies')`)).toBe(true);
    if ((await where()) === BAR) inBar++;
  }
  return inBar;
}

/** The founder, open (a step run alone has none yet). */
async function theFounder(): Promise<Session> {
  if (!founder?.isOpen()) founder = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [LOUNGE] });
  return founder;
}

suite('the front page — the drive', () => {
  beforeAll(() => {
    journalShipped = readFileSync(JOURNAL, 'utf8');
    exportShipped = readFileSync(EXPORT, 'utf8');
  });

  afterAll(async () => {
    restoreBooks();
    for (const h of voterHandles) await stageStanding(h, 'capital', null).catch(() => undefined);
    for (const s of [founder, reader, ...voters]) if (s?.isOpen()) s.close();
    console.log(`\n── front page record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step A [staged · nobody signed in] — 10, 2, 19, 21, 16, 20, 3, 13: the page of a fresh world', async () => {
    // ⭐ Nobody has signed in since the reset: the bar's room is unloaded and
    // its keeper has run no beat — yet the house's stand-up (the roster's
    // first pass) has lent the advance and posted the staged orders.
    let page = await front();
    const t0 = Date.now();
    while (!page.play?.goods.length && Date.now() - t0 < 300_000) {
      await sleep(5_000);
      page = await front();
    }
    expect(page.inside, 'nobody is connected').toBe(0);
    // 10 — the three staged orders, highest pay first, at once. ⭐ B2: EXACTLY
    // these words and pays — the keeper's own beat orders other amounts (the
    // W0 probe: gin 6 L, vodka, soda water), so a lucky shift cannot pass it.
    expect(page.play?.goods, JSON.stringify(page)).toEqual(OPENING);
    // ⭐ R1 (D81): goods and gigs, any house — no one-house framing. ⭐ D83:
    // the bar's ONE courier run leads the gigs, as posted (never a line per
    // good); every other gig is a seat in words, the house hiring and the
    // seat's own pay phrase, and none is a seat a guild fills (Make lists those).
    const gigs = page.play?.gigs ?? [];
    expect(Object.keys(page.play ?? {}).sort()).toEqual(['gigs', 'goods', 'total']);
    expect(gigs[0], JSON.stringify(gigs)).toEqual(RUN);
    expect(gigs.filter((g) => g.words.startsWith('Courier:')), JSON.stringify(gigs)).toHaveLength(1);
    for (const g of gigs.slice(1)) {
      expect(Object.keys(g).sort(), JSON.stringify(g)).toEqual(['house', 'pay', 'words']);
      expect(g.pay, JSON.stringify(g)).toMatch(/a game-hour|a piece|share|agreed when you're hired/);
      expect(g.words, JSON.stringify(g)).not.toMatch(/Constable|Moderator|Floor deputy/);
    }
    expect(page.play?.total).toBeGreaterThanOrEqual(OPENING.length + gigs.length);
    // ⭐ D82 (the owner, 2026-12-25): the bar's seats are all held — no
    // bartender or cleaner opening is a gig.
    expect(gigs.filter((g) => g.house === "Dave's Bar" && /bartender|cleaner/i.test(g.words)), JSON.stringify(gigs)).toEqual([]);
    // 1 — no account holds the Prime Minister's seat yet (accounts wipe with
    // the reset, the founder's included): the masthead's right side is absent.
    expect(page.masthead).toBeUndefined();
    // 19 — no gifts: unclaimed 0, shown.
    expect(page.fund?.unclaimed).toBe(0);
    // 16 — nothing booked: the CURRENT month's estimate (the owner,
    // 2026-12-24). In December, the shipped estimate: estimated, nothing from
    // others; before the books begin, and in a month with no estimate, no
    // costs row (G11).
    const december = await front(Date.UTC(2026, 11, 24, 20));
    expect(december.fund?.costs).toEqual({ month: '2026-12', costsCents: 24_400, supportCents: 0, estimated: true });
    expect((await front(Date.UTC(2026, 10, 10, 20))).fund?.costs).toBeUndefined();
    expect((await front(Date.UTC(2027, 0, 10, 20))).fund?.costs).toBeUndefined();
    // 21 — the broadcast's row: a Saturday, 10 a.m. Pacific; the Speakers'
    // undated row last, every seat vacant.
    const events = page.events ?? [];
    const show = events.find((e) => e.headline === SHOW);
    expect(show, JSON.stringify(events)).toBeDefined();
    const at = pacific(show!.atMs!);
    expect([at.weekday, at.hour, at.minute, at.date]).toEqual(['Sat', 10, 0, show!.date]);
    expect(events.at(-1)).toEqual({ headline: ALL_VACANT, date: '', undated: true });
    // 20 — no notices yet: the press room is empty (the block is absent).
    expect(JSON.parse((await anonymous('/api/press/releases?limit=6')).body)).toEqual([]);
    // 3 — the two policy pages read signed out; the terms carry the alpha sentence; no other name.
    const terms = await anonymous('/api/front/policy/terms');
    expect(terms.status).toBe(200);
    expect(plain(JSON.parse(terms.body).body as string)).toContain('Nothing in alpha is promised to carry over to beta.');
    expect((await anonymous('/api/front/policy/privacy')).status).toBe(200);
    expect((await anonymous('/api/front/policy/..%2F..%2Fpackage.json')).status).toBe(404);
    // 13 — Make: the guild's three roles, each paid (a rate agreed on hire), each with its open count.
    const guild = page.hiring?.guilds.find((g) => g.name === "the Moderators' Guild");
    expect(guild, JSON.stringify(page.hiring)).toBeDefined();
    const seats = Object.fromEntries(guild!.employers.map((e) => [e.seat, e]));
    // Each role's duty is the seat's authored summary (the owner, 2026-12-24).
    expect(seats.constable).toMatchObject({ name: 'the Constabulary', of: 5, filled: 0, paid: true, line: 'keeps the peace' });
    expect(seats.moderator).toMatchObject({ name: 'the Saxonberg Post', of: 2, paid: true, line: 'keeps the channels' });
    expect(seats['floor-deputy']).toMatchObject({ name: 'the Sergeant at Arms', of: 3, paid: true, line: 'keeps order on the floor' });
    record.push(
      `A green (${Math.round((Date.now() - t0) / 1000)} s after the first read): ${page.play!.goods.map((o) => `${o.words} · ${o.buyer} · ${o.pay}z`).join(' · ')}; gigs: ${(page.play!.gigs.map((g) => `${g.words} · ${g.house} · ${g.pay}`).join(' · ') || 'none')}; ` +
        `inside 0; unclaimed 0; ${show!.date} 10:00 PT broadcast; "${ALL_VACANT}"`,
    );
  }, 420_000);

  it('step B [staged] — 25, 26, 29: a Capital vote dated on Coming up; the undated row names the other two; the guild\'s election never on the page', async () => {
    founder = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [LOUNGE] });
    // 1 — the masthead: the founder's character, *Acting Prime Minister* on the founder default (D69).
    const mast = (await front()).masthead;
    expect(mast, 'the founder holds the seat by default').toMatchObject({ name: 'founder', seat: 'Prime Minister', acting: true });
    readerHandle = uniqueHandle('fp-reader');
    reader = await Session.open(readerHandle, { startLocation: PLAZA });
    for (const [prefix, weight] of [['fp-w', 660], ['fp-a', 900], ['fp-b', 300], ['fp-c', 640]] as const) {
      const h = uniqueHandle(prefix);
      voterHandles.push(h);
      voters.push(await Session.open(h, { startLocation: PLAZA }));
      await stageStanding(h, 'capital', weight);
    }
    // ⚠ The hour and forty minutes the vote jumps are seven of the world's, and
    // Stew's round in step E may ask for one more: a winter's plaza kills
    // whoever stands on it that long, so this one is mild.
    expectOk(await founder.cmd(`testharness air-pin 295 --at ${PLAZA}`));
    for (const [key, value] of SHORT) expectOk(await founder.cmd(`testharness setting ${key} ${value}`));
    const [w, a, b, c] = voters as [Session, Session, Session, Session];
    expect(await say(w, `election stand capital "Every count, the day it's certified."`)).toContain('You stand for Speaker');
    expect(await say(a, 'election stand capital "Steady hands."')).toContain('You stand for Speaker');
    // 25 — a stand dates nothing: the page's undated row is unchanged.
    expect((await front()).events?.at(-1)).toEqual({ headline: ALL_VACANT, date: '', undated: true });
    for (const s of [a, b, c]) expect(await say(s, 'election close capital')).toContain('You support closing nominations');
    await advanceWallClock('40 minutes');
    await reader.cmd('election capital');
    await advanceWallClock('1 hour');
    const election = await say(reader, 'election capital');
    const until = /The vote is open until ([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M)/.exec(election);
    expect(until, election).not.toBeNull();

    // 26 — the page: the vote's own dated row, 7 real days out, and the undated row naming the other two houses.
    const wallNow = await wallClockNow();
    const page = await front(wallNow);
    const events = page.events ?? [];
    const vote = events.find((e) => e.headline === CAPITAL_ROW);
    expect(vote, JSON.stringify(events)).toBeDefined();
    expect(Math.abs(vote!.atMs! - (wallNow + 7 * DAY_MS)), 'closes 7 real days out').toBeLessThan(2 * 3_600_000);
    expect(vote!.date).toBe(pacific(vote!.atMs!).date);
    expect(events.at(-1)).toEqual({ headline: TWO_VACANT, date: '', undated: true });
    // …and `election capital`'s *until* names the same instant (the civic form, Pacific).
    const p = pacific(vote!.atMs!);
    const hour12 = ((p.hour + 11) % 12) + 1;
    expect(until![1]).toContain(`${hour12}:${String(p.minute).padStart(2, '0')} ${p.hour < 12 ? 'AM' : 'PM'}`);
    expect(until![1]).toMatch(new RegExp(` ${Number(p.date.slice(8))}, `));

    // 29 — the Guild Master's election: on the guild's calendar for a follower, never on the page.
    expect(await say(reader, `calendar follow ${GUILD}`)).toBe("You follow the Moderators' Guild's calendar.");
    const guildCal = await say(reader, `calendar --as ${GUILD}`);
    expect(guildCal, guildCal).toContain("Guild Master of the Moderators' Guild — nominations open");
    expect(JSON.stringify(page.events ?? []), 'no other office reaches the page').not.toMatch(/Guild Master/);
    record.push(`B green: "${CAPITAL_ROW}" ${vote!.date} (${new Date(vote!.atMs!).toISOString()}); undated "${TWO_VACANT}"; until ${until![1]}`);
  }, 600_000);

  it('step C [staged] — 2, 7, 8: people inside; a new account marked; an older one asked once, closed under 13', async () => {
    // 2 — signed-in people are counted (every live connection).
    const one = await Session.open(uniqueHandle('fp-inside'), { startLocation: PLAZA });
    expect((await front()).inside ?? 0).toBeGreaterThanOrEqual(1);
    one.close();
    // 7 — a new account is marked 13 or older: never asked.
    const fresh = await signIn(uniqueHandle('fp-new'));
    expect((await status(fresh)).ageAsked).toBe(true);

    // 8 — an account from before the build (staged unmarked): asked once, before character select.
    const underHandle = uniqueHandle('fp-old-under');
    const under = await signIn(underHandle, { over13: false });
    const asked = await status(under);
    expect(asked.ageAsked, JSON.stringify(asked)).toBe(false);
    // Its socket is refused before character select, with the row's words.
    const heard = await new Promise<string>((done) => {
      const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/`, { headers: { cookie: under } });
      const said: string[] = [];
      const timer = setTimeout(() => {
        ws.terminate();
        done(`(still open) ${said.join(' ')}`);
      }, 15_000);
      ws.on('message', (d) => said.push(String(d)));
      ws.on('close', () => {
        clearTimeout(timer);
        done(said.join(' '));
      });
      ws.on('error', () => undefined);
    });
    expect(heard).not.toMatch(/^\(still open\)/);
    expect(plain(heard)).toContain('Answer the age question on the front page before you come in.');
    const link = storedRows('account_links', { externalId: linkedId(underHandle) });
    expect(link.length, 'the staged account has its sign-in link').toBe(1);
    const userId = String(link[0]!.userId);
    // Under 13 there: the account is closed and nothing is kept.
    const closed = await fetch(`${SERVER_URL()}/auth/age`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: under },
      body: JSON.stringify({ under: true }),
    });
    expect(await closed.json()).toEqual({ closed: true });
    expect((await status(under)).isAuthenticated).toBe(false);
    expect(storedRows('account_links', { externalId: linkedId(underHandle) })).toEqual([]);
    expect(storedRows('users', {}).some((u) => String(u._id) === userId), 'the user row is gone').toBe(false);
    // 13 or older there: marked, and asked no more.
    olderHandle = uniqueHandle('fp-old');
    const older = await signIn(olderHandle, { over13: false });
    expect((await status(older)).ageAsked).toBe(false);
    const marked = await fetch(`${SERVER_URL()}/auth/age`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: older },
      body: '{}',
    });
    expect(await marked.json()).toEqual({ ageAsked: true });
    expect((await status(older)).ageAsked).toBe(true);
    record.push(`C green: a new account marked; ${underHandle} closed (no link, no user row); ${olderHandle} marked`);
  }, 180_000);

  it('step D [staged] — 10: a player walks into the bar and orders a drink — the staged rail serves it', async () => {
    // Somebody is on shift to serve (Dave every afternoon): the clock is
    // moved only now, after Play was read with no shift needed (step A).
    await advanceToHour(15);
    const patron = await Session.open(uniqueHandle('fp-patron'), { startLocation: BAR });
    try {
      await arrive(patron);
      const before = await ginLevels();
      expect(before.length, 'the staged gin bottles').toBeGreaterThanOrEqual(6);
      const ordered = await patron.cmd('order gin-tonic');
      const said = plain(await ordered.said());
      expectOk(ordered);
      expect(said, said).not.toMatch(/no one on hand|isn't enough/i);
      await until('the drink in hand', async () => /gin|highball|glass|drink/i.test(await say(patron, 'inventory')), 60_000);
      const after = await ginLevels();
      expect(after, 'a bottle was poured from').not.toEqual(before);
      record.push(`D green: order gin-tonic served — "${said.replace(/\s+/g, ' ').slice(0, 120)}"; gin ${JSON.stringify(after)}`);
    } finally {
      patron.close();
    }
  }, 300_000);

  it('step E [player] — 11, 12: a player delivers the top order; it leaves Play and the next moves up; it stays on the bench through the cleaner\'s beat; all delivered, Play\'s Goods are absent', async () => {
    const carrier = await carrierAtBar();
    try {
      const before = (await front()).play;
      expect(before?.goods.length, 'Play has goods').toBeGreaterThan(0);
      const top = before!.goods[0]!;
      const done = await deliver(carrier, top.words.split(',')[0]!);
      const after = (await front()).play;
      // ⭐ D83: the goods came from the supplier (Market Street's own rows),
      // so the order paid the goods and the bar's run paid the carriage —
      // one turn-in, one sum.
      expect(done, done).toContain(`pays out — ${top.pay + CARRIAGE} zorkmids`);
      // 11 — the top order left; the next moved up; the run goes on while
      // something still needs stocking.
      expect(after?.goods.map((o) => o.words) ?? []).not.toContain(top.words);
      expect(after?.goods[0], JSON.stringify(after)).toEqual(before!.goods[1]);
      expect(after?.gigs[0], JSON.stringify(after)).toEqual(RUN);
      expect(after?.total).toBe(before!.total - 1);
      record.push(`E 11 green: delivered ${done}`);
      // ⭐ The W8 defect: Stew carried a delivered keg from the bench to the
      // lost-and-found. A settled order is the house's (W8b: the sale passes
      // the title), so it stays on the bench until the keeper takes it in —
      // the carrier gone, the cleaner's beats in the bar change nothing.
      // (Step D left the clock in the afternoon: Tolla, the bench's keeper, is
      // off until 06:00, and Dave's cover orders from his office.)
      const piece = PIECE[top.words.split(',')[0]!]!;
      expectOk(await carrier.cmd('south'));
      const landed = await benchAndBox();
      const delivered = landed.bench.filter((t) => t.path === piece.template);
      expect(delivered.length, JSON.stringify(landed)).toBeGreaterThan(0);
      expect(delivered.every((t) => t.owner === `organization:${HOUSE}`), JSON.stringify(delivered)).toBe(true);
      const beats = await stewBeatsInBar(3);
      expect(beats, 'Stew beat in the bar').toBeGreaterThan(0);
      const kept = await benchAndBox();
      expect(kept.bench.filter((t) => t.path === piece.template).length, JSON.stringify(kept)).toBe(delivered.length);
      expect(kept.box, JSON.stringify(kept)).not.toContain(piece.template);
      expectOk(await carrier.cmd('north'));
      record.push(`E green: ${delivered.length} delivered ${piece.word}(s) on the bench, the house's, through ${beats} cleaner beat(s) in the bar`);
      // 12 — every other order delivered: Play's Goods list is gone (R1, D81);
      // with no paid seat open anywhere either, the whole slice is absent.
      for (let left = (await front()).play; left && left.goods.length > 0; left = (await front()).play) {
        record.push(`E 12: delivered ${await deliver(carrier, left.goods[0]!.words.split(',')[0]!)}`);
      }
      const empty = await front();
      expect(empty.play?.goods ?? [], JSON.stringify(empty.play)).toEqual([]);
      // ⭐ D83: nothing to stock — the bar's run is gone until something is.
      expect((empty.play?.gigs ?? []).filter((g) => g.words.startsWith('Courier:')), JSON.stringify(empty.play)).toEqual([]);
      expect((empty.play?.gigs ?? []).filter((g) => g.house === "Dave's Bar" && /bartender|cleaner/i.test(g.words)), JSON.stringify(empty.play)).toEqual([]);
      if ((empty.play?.gigs ?? []).length === 0) expect(empty.play, JSON.stringify(empty.play)).toBeUndefined();
      record.push(`E 12 green: no open orders — no Goods; gigs ${JSON.stringify(empty.play?.gigs ?? [])}`);
    } finally {
      carrier.close();
    }
  }, 600_000);

  it('step F [player] — 20: the Office posts the week\'s notes; each notice has its public page; six are sent for five shown', async () => {
    // An established account: automod slows a first-hour account's burst of posts.
    const writer = await Session.open(uniqueHandle('fp-pen'), { startLocation: PLAZA, offices: ['prime-minister'], accountAgeS: 30 * 86_400 });
    try {
      expectOk(await writer.cmd(`house appoint me to communications-director at ${EXECUTIVE}`));
      const headline = `Week 52 notes ${Date.now().toString(36)}`;
      const body = 'The front page is the design. The floor runs on real time. Dave buys from Market Street.';
      expectOk(await writer.cmd(`press post "${headline}" --body "${body}" --kind changelog --as ${EXECUTIVE}`));
      const room = JSON.parse((await anonymous('/api/press/releases?limit=6')).body) as PublicReleaseRow[];
      expect(room[0]?.headline).toBe(headline);
      expect(room[0]?.publisher).toBe(EXECUTIVE);
      expect(room[0]?.kind).toBe('changelog');
      // Its own page, signed out: the full notes.
      const page = await anonymous(`/api/press/release/${encodeURIComponent(room[0]!.releaseId)}`);
      expect(page.status).toBe(200);
      expect(plain((JSON.parse(page.body) as PublicReleaseRow).body)).toContain(body);
      expect((await anonymous('/api/press/release/no-such-notice')).status).toBe(404);
      // Five more at once is a flood to automod; the burst is widened for the staging (a dial, the test seam).
      expectOk(await writer.cmd('testharness setting moderation.automod.flood.burst 50'));
      for (let i = 2; i <= 6; i++) expectOk(await writer.cmd(`press post "Notice ${i} ${headline}" --kind notice --as ${EXECUTIVE}`));
      // Six sent when six exist: the page shows five and *Every notice*.
      const six = JSON.parse((await anonymous('/api/press/releases?limit=6')).body) as PublicReleaseRow[];
      expect(six.length).toBe(6);
      expect(six[0]?.headline).toBe(`Notice 6 ${headline}`);
      record.push(`F green: "${headline}" at /api/press/release/${room[0]!.releaseId}; six notices sent`);
    } finally {
      // Back to its holder by rule (`vacate:`, archive D36).
      writer.close();
      (await Session.open(uniqueHandle('fp-back'), { startLocation: PLAZA, vacate: ['prime-minister'] })).close();
    }
  }, 300_000);

  it('step G [staged] — 22, 18: the weekly broadcast goes live; an unlinked Twitch gift rises Unclaimed; linking moves it to the account', async () => {
    const login = `fphost${Date.now().toString(36)}`;
    await twitch('install');
    founder.close();
    const host = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [LOUNGE], linked: { twitch: login } });
    founder = host;
    const overlay: { ws?: WebSocket } = {};
    try {
      expectOk(await host.cmd('apps install rodney'));
      expectOk(await host.cmd('program channel weekly-broadcast twitch'));
      expectOk(await host.cmd('program run weekly-broadcast'));
      const tokenSaid = plain(await (await host.cmd('rodney token')).said());
      const token = tokenSaid.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
      expect(token, tokenSaid).toBeDefined();
      overlay.ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token!)}`);
      await new Promise<void>((ok, fail) => {
        overlay.ws!.once('open', () => ok());
        overlay.ws!.once('error', fail);
      });
      await until('the host channel reads', async () => ((await twitch('state')).subscriptions as string[]).includes('channel.chat.message'), 60_000);
      // The receiving channel (capital-faucet F4): the Receiver-General names the host's.
      await forceDocument('/compact/executive/organization/capital/splits/twitch', 'capital-split', {
        service: 'twitch',
        channel: login,
        effective: [
          {
            from: '2026-01-01',
            products: {
              bits: { netEach: 0.01, label: '{{ count }} bits', held: '{{ count }} bits on Twitch', words: '{{ net }} reached the project (Twitch pays a cent a bit)' },
            },
          },
        ],
      });
      expect(await say(host, 'standing post fund')).toMatch(/^Posted: the alpha capital terms/);
      expectOk(await host.cmd('rodney start in 1m'));

      // 22 — live: the show on the page; at the broadcast's own hour, Coming up reads the following Saturday.
      const live = await front();
      expect(live.show?.name).toBe('weekly-broadcast');
      expect(live.show?.live).toBe(true);
      const sat = saturdayHalfPastTen(Date.now());
      const onAir = (await front(sat)).events?.find((e) => e.headline === SHOW);
      const before = (await front(sat - 3_600_000)).events?.find((e) => e.headline === SHOW);
      expect(pacific(before!.atMs!).date, 'an hour before, that Saturday').toBe(pacific(sat).date);
      expect(onAir!.atMs! - before!.atMs!, 'while on air, the following Saturday').toBe(7 * DAY_MS);

      // 18 — a gift from a Twitch identity nobody has linked: Unclaimed rises by its units.
      const giver = uniqueHandle('fp-giver');
      const giverLogin = `fpgiver${Date.now().toString(36)}`;
      const was = (await front()).fund?.unclaimed ?? 0;
      await twitch('support', { channel: login, notice: 'cheer', chatter: { id: linkedId(giver), login: giverLogin, name: giverLogin }, bits: 300 });
      await until('the unclaimed total to rise', async () => (await front()).fund?.unclaimed === was + 3, 60_000);
      // The account that links that identity: the total falls by the same; that account's standing rises.
      const linked = await Session.embody(giver, { name: 'Fenwick' }, { linked: { twitch: giverLogin } });
      try {
        await until('the unclaimed total to fall', async () => (await front()).fund?.unclaimed === was, 60_000);
        const standing = await say(linked, 'standing');
        expect(standing, standing).toMatch(/\bFund +\w+ +3(\.0+)?\b/);
      } finally {
        linked.close();
      }
      record.push(`G green: live (${live.show?.name}); on air the row reads ${pacific(onAir!.atMs!).date}; unclaimed ${was} → ${was + 3} → ${was}`);
    } finally {
      await host.cmd('rodney end').catch(() => undefined);
      overlay.ws?.close();
    }
  }, 600_000);

  it('step H [staged] — 16, 17: a fixture journal through `gen:books`; an export stale against the journal fails the books\' check', async () => {
    writeFileSync(JOURNAL, `${journalShipped}${FIXTURE}`);
    // 17 — the journal changed and the export did not: the check fails.
    const stale = books('lint:books');
    expect(stale.status, stale.out).not.toBe(0);
    const gen = books('gen:books');
    expect(gen.status, gen.out).toBe(0);
    const fresh = books('lint:books');
    expect(fresh.status, fresh.out).toBe(0);
    // The game reads the export once: the restart (step I) brings it in.
    record.push('H green: lint:books failed on the stale export, passed after gen:books');
  }, 180_000);

  it('step I [staged] — 30, 10a, 16: a restart — every fact reads back the same; the fixture months read as written', async () => {
    // Somebody follows and unfollows; the vote is open; the account is marked.
    expect(await say(reader, `calendar unfollow ${EXECUTIVE}`)).toBe("You no longer follow the Office of the Prime Minister's calendar.");
    const followsBefore = (await say(reader, 'calendar')).replace(/^.*(You follow:.*)$/, '$1');
    const pageBefore = await front(await wallClockNow());
    const gin = await ginLevels();
    const markBefore = storedRows('account_links', { externalId: linkedId(olderHandle) });
    expect(markBefore.length).toBe(1);
    for (const s of [founder, reader, ...voters]) if (s?.isOpen()) s.close();
    await restartWorld();
    founder = await Session.open('founder', { startLocation: PLAZA, wizard: true, committees: [LOUNGE] });
    reader = await Session.open(readerHandle, { startLocation: PLAZA });
    // Staged standing is memory only (floor D31) and nothing after this reads a count: not restaged.

    // 30 — follows and the unfollow.
    expect((await say(reader, 'calendar')).replace(/^.*(You follow:.*)$/, '$1')).toBe(followsBefore);
    // 30 — the open vote's real closing, the orders (none open), unclaimed and Fund.
    const pageAfter = await front(await wallClockNow());
    expect(pageAfter.events?.find((e) => e.headline === CAPITAL_ROW)).toEqual(pageBefore.events?.find((e) => e.headline === CAPITAL_ROW));
    expect(pageAfter.play).toEqual(pageBefore.play);
    expect(pageAfter.fund?.unclaimed).toBe(pageBefore.fund?.unclaimed);
    // 10a — the rail is the one that was poured from, not restaged: the
    // levels match bottle for bottle (a restaged rail reads six full ones).
    expect(await ginLevels()).toEqual(gin);
    // 30 — the age mark: the older account is still marked.
    const older = await signIn(olderHandle);
    expect((await status(older)).ageAsked).toBe(true);
    // 16 — the fixture's months, read by the restarted world.
    expect((await front(Date.UTC(2026, 11, 24, 20))).fund?.costs).toEqual({ month: '2026-12', costsCents: 24_400, supportCents: 0, estimated: true });
    // January: a Twitch support line — the bar fills by that share.
    expect((await front(Date.UTC(2027, 0, 20, 20))).fund?.costs).toEqual({ month: '2027-01', costsCents: 24_400, supportCents: 3_000, estimated: true });
    // February: the same plus a founder line — nothing changes.
    expect((await front(Date.UTC(2027, 1, 20, 20))).fund?.costs).toEqual({ month: '2027-02', costsCents: 24_400, supportCents: 3_000, estimated: true });
    // April: March is booked — *estimated* goes, the booked expenses are the
    // costs, and April's own estimate is not shown.
    const booked = { month: '2027-03', costsCents: 25_000, supportCents: 0, estimated: false };
    expect((await front(Date.UTC(2027, 3, 10, 20))).fund?.costs).toEqual(booked);
    // May, nothing new booked: still the booked March.
    expect((await front(Date.UTC(2027, 4, 10, 20))).fund?.costs).toEqual(booked);
    restoreBooks();
    expect(books('lint:books').status, 'the shipped books are back').toBe(0);
    record.push(`I green: ${followsBefore}; the vote, orders, unclaimed, gin ${JSON.stringify(gin)} and the mark read back; five fixture months`);
  }, 1_800_000);
});
