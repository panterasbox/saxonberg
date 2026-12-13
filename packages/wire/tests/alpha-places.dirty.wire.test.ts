/**
 * ⭐⭐ **The alpha's two places — the blocking drive** (alpha-places W8; the
 * requirements' § The drive, 12 blocking steps), against the real socket.
 * One `it` per step, named `step N — …`, so the record counts steps.
 *
 * It stands where the build put things — Saxonberg (`/world/saxonberg`), the
 * lounge and Dave's Bar, and Market Street (`/world/eternal-city`, the
 * eternal-city pack's, !861) for what this build lays over it: the movement
 * lines on its booth (W9), Goodkin's voice on its bank counter, its rooms'
 * light at night (W10). Market Street's own drive — the corner booth's
 * house rule, the trade-only counters, the bar's restock — is
 * `eternal-city.dirty.wire` (the !861 merge dropped this file's steps for
 * it). Nothing here can stand in the testbed (`lint:wire-content` counts
 * this file; a test-only rise, named on the MR).
 *
 * ⭐ The born-with floor is the lounge alone (fast-travel-slate § Ticket
 * agencies item 5), and nothing here stages a stop: a newcomer reaches
 * Market Street on Dave's ticket (he takes them on as a runner) and
 * Saxonberg on the guild's — the Teleport Authority hands every new member
 * a ticket on joining (alpha-places W11). The first ride registers the stop
 * for good; a member who leaves keeps the paper.
 *
 * People:
 * - **ana** — a new player from the lounge: Dave's ticket and Market Street
 *   (2–4), the guild and its ticket (5), then Saxonberg's walk and the
 *   Buttonwood (6, 7), and her pass after the restart (12).
 * - **wil** — a bystander on Market Street's corner (4).
 * - **tia** — a newcomer, not a member: the board refuses her Saxonberg (5);
 *   a stranger in Saxonberg, refused at every keyed door; tips from the
 *   Arrival Note's coin.
 * - **mo** — joins the guild (8), holds the Post's moderator seat (8), a
 *   constable's seat (9) and the studio's crew seat (10).
 * - **gil** — joins the guild and leaves it, and still rides on its ticket (9).
 * - **host** — a broadcaster on the set (10).
 * - **founder** — the Prime Minister (by default the holder of every office a
 *   step names: the guild master, the High Constable, the Post's and the
 *   Buttonwood's appointing authority) and the studio's owner (its Twitch).
 *
 * ⚠ Every checkpoint asserts the SENTENCE (B2) — the booth's, the counters',
 * the doors' plates — never only "not refused".
 *
 * Staged, and only these (the rest is played): the world clock (Dave's hours,
 * a pay tick, night) and the rest a long jump of it owes a body, a re-homed
 * connection, the studio funded by the Treasury's appropriation, and
 * `restartWorld()`.
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/alpha-places.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  advanceWorldClock,
  advanceToHour,
  restartWorld,
  tire,
  nourishCast,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON = 'appoints seats, lists a runner, moves money, and restarts the world';

declareFile({
  file: 'alpha-places.dirty.wire.test.ts',
  packs: [
    'platform',
    'saxonberg-lounge',
    'eternal-city',
    'saxonberg',
    'tpa',
    'arcana',
    'energy',
    'trade-shopkeeping',
    'trade-haulage',
    'trade-hospitality',
    'generic-objects',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where ──────────────────────────────────────────────────────────────────

const EC = '/world/eternal-city';
const CORNER = `${EC}/place/corner`;
const MIDDLE = `${EC}/place/middle`;
const FAR_END = `${EC}/place/far-end`;
const ALLEY = `${EC}/place/alley`;
const GOODKIN = `${EC}/goodkin/place/goodkin`;
const GREENGROCER = `${EC}/greengrocer/place/greengrocer`;
const GROCER = `${EC}/grocer/place/grocer`;
const MERCHANT = `${EC}/merchant/place/merchant`;
const TRADE_COURT = `${EC}/trade-court/place/trade-court`;
const RESTAURANT_SUPPLY = `${EC}/restaurant-supply/place/restaurant-supply`;

const SX = '/world/saxonberg/place';
const SQUARE = `${SX}/square`;
const BUTTONWOOD = '/world/saxonberg/buttonwood/place/buttonwood';
const POST = '/world/saxonberg/post/place/post';
const POST_BACK = '/world/saxonberg/post/place/post-back-room';
const CENTRAL_BANK = '/world/saxonberg/central-bank/place/central-bank';
const COURT_STREET = `${SX}/court-street`;
const COURTHOUSE = '/world/saxonberg/courthouse/place/courthouse';
const WATCH_HOUSE = '/world/saxonberg/watch-house/place/watch-house';
const CONSTABLES_ROOM = '/world/saxonberg/watch-house/place/constables-room';
const ARCHIVE = '/world/saxonberg/archive/place/archive';
const FENCED_LOT = `${SX}/fenced-lot`;
const CHAMBER_ROW = `${SX}/chamber-row`;
const EMBASSY_ROW = `${SX}/embassy-row`;
const MALL_SOUTH = `${SX}/mall-south`;
const MALL_POOL = `${SX}/mall-pool`;
const B_STREET = `${SX}/b-street`;
const GUILD_HALL = '/world/saxonberg/guild-hall/place/guild-hall';
const MEMBERS_ROOM = '/world/saxonberg/guild-hall/place/members-room';
const SET = '/world/saxonberg/studio/place/set';
const GREEN_ROOM = '/world/saxonberg/studio/place/green-room';
const RESIDENCE_GATE = `${SX}/residence-gate`;
const PM_OFFICE = '/world/saxonberg/prime-ministers-office/place/prime-ministers-office';

const BAR = '/world/lounge/place/bar';

/** The houses a step appoints into. */
const POST_HOUSE = '/world/saxonberg/post/idea/saxonberg-post';
const STUDIO = '/world/saxonberg/studio/idea/panteras-box-studios';
const GUILD = '/world/saxonberg/guild-hall/idea/the-moderators-guild';
const CONSTABULARY = '/compact/constabulary';
/** The studio is headed by its owner's account, named by his Twitch login (archive D52). */
const SHOW_OWNER_TWITCH = 'Bobalu_Smallberries';

/**
 * ⭐ Each room by a phrase of its own long description — what `look` reads
 * when the room can be seen, and what a dark room cannot show (step 11).
 */
const MARKET_ROOMS: ReadonlyArray<readonly [string, string]> = [
  [CORNER, 'Market Street begins here'],
  [MIDDLE, 'Midway along Market Street'],
  [FAR_END, 'Market Street stops here at a high blank wall'],
  [GOODKIN, 'the one warm room on a cool street'],
  [GREENGROCER, 'A cool, narrow hall walled on three sides'],
  [GROCER, 'One long aisle runs back from the door'],
  [MERCHANT, 'A low room of dim oak'],
  [TRADE_COURT, 'A narrow court of worn cobbles'],
  [RESTAURANT_SUPPLY, 'A catalog showroom, clean and quiet'],
  [ALLEY, 'A shoulder-wide alley runs back'],
];
/** The booth's inside — the TPA kind's long description. */
const BOOTH_INSIDE = 'A small booth of brass and green enamel';

const SAXONBERG_ROOMS: ReadonlyArray<readonly [string, string]> = [
  [SQUARE, 'an empty plinth of polished black stone'],
  [BUTTONWOOD, 'A long room paneled in walnut'],
  [POST, 'A high front room of cream plaster and black terrazzo'],
  [POST_BACK, 'A small square room behind the front'],
  [CENTRAL_BANK, 'A severe white hall with nothing in it to sit on'],
  [COURT_STREET, 'A short block of herringbone brick'],
  [COURTHOUSE, 'One great room, cold and very quiet'],
  [WATCH_HOUSE, 'A plain front room of red brick and green tile'],
  [CONSTABLES_ROOM, 'A narrow back room in the same red brick'],
  [ARCHIVE, 'A round hall of gray granite under a shallow dome'],
  [FENCED_LOT, 'A broad lot of leveled earth behind steel mesh'],
  [CHAMBER_ROW, 'Three great halls stand along the south side of the row as scaffolding'],
  [EMBASSY_ROW, 'A broad, quiet street of plots'],
  [MALL_SOUTH, 'A long green lawn, close-cut and very level'],
  [MALL_POOL, 'The elms open out around a long reflecting pool'],
  [B_STREET, 'The one street in the capital that looks as though it expects to make money'],
  [GUILD_HALL, 'A long plain room of pale oak'],
  [MEMBERS_ROOM, 'A small quiet room at the back of the hall'],
  [SET, 'A black room built to be lit only where it matters'],
  [GREEN_ROOM, "Not green; nobody's ever is."],
  [RESIDENCE_GATE, 'Tall iron gates hung between stone piers'],
  [PM_OFFICE, 'A half circle, not an oval'],
];
const phraseOf = (place: string): string =>
  [...MARKET_ROOMS, ...SAXONBERG_ROOMS].find(([p]) => p === place)?.[1] ?? '';

// ── the words the build ships ──────────────────────────────────────────────

const FIRST_JUMP =
  'You pull the lever. Something in the cabinet hisses, the glass tube flares white, a chime rings out, and for a heartbeat nothing moves.';
// ⭐ W9: the RIDER never reads the chime (the booth's look says where they
// are); the street still hears the booth chime as somebody rides away.
const CHIME = 'The console chimes.';

/** The guild's ticket, told after the admission (G-W11a). */
const GUILD_TICKET = 'A TPA ticket to Saxonberg comes with your membership.';
/** The board's word for a stop the pass does not have (G-W11d, shipped). */
const NOT_YET = '✗ not yet — reach it once on foot, or ride on a ticket';

/** The guild's ad's questions are answered once each (hiring's § 25c order: six, plus one optional). */
const GUILD_ANSWERS = ['constable, the Post', 'a forum, a year', 'to keep it usable', 'ask each what happened', 'no', 'yes', ''] as const;

// ── reading ────────────────────────────────────────────────────────────────

const esc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Plain, one-spaced text, as a person reads it. ⚠ MML's escapes are decoded
 * (the client decodes them; `plain` does not), and a tag stripped before a
 * full stop leaves a space the reader never sees (`<thing>the box</thing>.`).
 */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?)])/g, '$1')
    .trim();

/** Run a line and return everything it said (and a moment after). */
async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** What `look` says here. */
async function looks(s: Session): Promise<string> {
  return (await say(s, 'look')).text;
}

/** Whatever reached `s` unasked since its last drain, plus `ms` more. */
async function heard(s: Session, ms = 1_500): Promise<string> {
  return squash(await s.listen(ms, { sinceDrain: true }));
}

/**
 * ⭐ The name a person goes by: a newcomer made through char-gen is the name
 * it chose (letters only — `embody name`), anyone else its handle.
 */
const names = new Map<string, string>();
const nameOf = (s: Session): string => names.get(s.handle) ?? s.handle;
const named = (s: Session): string => `(?:${esc(nameOf(s))})`;
/**
 * A house as `job quit` names it — by its own word, the path's leaf (the
 * matcher reads a house's name and key, never its path; drive run 4).
 */
const houseWord = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

// ── who and where ──────────────────────────────────────────────────────────

const open = new Map<string, Session>();
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[alpha-places drive] ${line}`);
};

/** Open (or re-open, which re-homes) `handle` at `place`. */
async function at(handle: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  open.get(handle)?.close();
  const s = await Session.open(handle, { startLocation: place, ...opts });
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/**
 * A new player in the lounge — the world's default landing — through
 * char-gen itself (`embody … confirm`), so they carry what a newcomer
 * carries: the Arrival Note's coin (drive run 3: a bare `Session.open`
 * body has none, and `bank deposit coins` / `tip 5` had nothing to give).
 */
async function newcomer(prefix: string): Promise<Session> {
  const handle = uniqueHandle(prefix);
  // A name of letters, unique to this run — what `introduce` teaches and
  // `house appoint` / `testharness body` resolve.
  const name = `${prefix.replace(/[^a-z]/gi, '').slice(-3)}${Date.now().toString(36).replace(/[^a-z]/g, '').slice(-3)}${String.fromCharCode(97 + Math.floor(Math.random() * 26), 97 + Math.floor(Math.random() * 26), 97 + Math.floor(Math.random() * 26))}`;
  const proper = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  names.set(handle, proper);
  const s = await Session.embody(handle, { name: proper });
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/** The founder, re-homed to `place` — the Prime Minister and the studio's owner. */
async function founderAt(place: string, extra: Record<string, unknown> = {}): Promise<Session> {
  return at('founder', place, { linked: { twitch: SHOW_OWNER_TWITCH }, ...extra });
}

/** Walk: each word one `go`, every one of them succeeds. */
async function walk(s: Session, ...ways: string[]): Promise<void> {
  for (const way of ways) {
    const { r, text } = await say(s, `go ${way}`, 300);
    expect(r.status, `go ${way}: ${text}`).toBe('ok');
  }
}

/** Walk one way and read the room: its own phrase must show. */
async function walkAndLook(s: Session, way: string, place: string): Promise<string> {
  await walk(s, way);
  const seen = await looks(s);
  expect(seen, `${place}: ${seen}`).toContain(phraseOf(place));
  return seen;
}

/** Run a guild application, answering each question in turn (hiring's `applyWith`). */
async function applyWith(s: Session, line: string, answers: readonly string[]): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(line);
  const promptNote = (p: unknown): string =>
    ((p as { outcome?: { notes?: Array<{ kind?: string }> } }).outcome?.notes ?? []).find((n) => n.kind?.startsWith('prompt-'))?.kind ?? '';
  for (const answer of answers) {
    let prompt = await s.awaitPrompt(20_000);
    while (promptNote(prompt) === 'prompt-dismissed') prompt = await s.awaitPrompt(20_000);
    if (promptNote(prompt) === 'prompt-validation-failed') {
      s.cancelPrompt(prompt.promptId);
      await pending.catch(() => undefined);
      throw new Error(`'${line}': an answer was refused`);
    }
    s.answerPrompt(prompt.promptId, answer);
  }
  const r = await pending;
  return { r, text: squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

/** The number `job ads` gives the guild's ad. */
async function guildAd(s: Session): Promise<string> {
  const ads = (await say(s, 'job ads')).text;
  const n = /(\d+) Moderators' Guild — by the Moderators' Guild/.exec(ads)?.[1];
  expect(n, ads).toBeDefined();
  return n!;
}

/**
 * ⭐ Join the guild through its ad, and the guild master (the founder,
 * standing with them — `house appoint` names somebody you know) admits them.
 */
async function joinGuild(s: Session, where: string): Promise<void> {
  const applied = await applyWith(s, `job apply ${await guildAd(s)}`, GUILD_ANSWERS);
  expectOk(applied.r);
  expect(applied.text, applied.text).toContain("Applied to join the Moderators' Guild.");
  const founder = await founderAt(where);
  expectOk(await s.cmd('introduce'));
  const admitted = await say(founder, `house appoint ${nameOf(s)} to member at the-moderators-guild`);
  expect(admitted.r.status, `house appoint ${nameOf(s)}: ${admitted.text}`).toBe('ok');
  expect(admitted.text, admitted.text).toMatch(new RegExp(`${named(s)} is now a member of the Moderators' Guild\\.`, 'i'));
}

/** Answer the dialogue wheel with the first line matching `want` (eternal-city's drive). */
async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { label?: string; response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const p = (await s.awaitPrompt(15_000)) as unknown as Body & { payload?: Body };
    const body = p.payload?.promptId ? p.payload : p;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(c.label ?? ''));
    expect(pick, `no choice matching ${want} among ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`choose: no choice wheel arrived for ${want}`);
}

/** The last word a stranger's look gives the person behind the bar. */
function bartenderWord(look: string): string {
  const here = /Here: (.*?)(?:── |$)/.exec(look)?.[1] ?? '';
  const m = /(?:^|, |and )(?:an? )?([^,]*?), behind the bar/.exec(here);
  const words = (m?.[1] ?? '').trim().split(/\s+/);
  const word = words[words.length - 1] ?? '';
  expect(word, `a bartender is behind the bar: ${here}`).not.toBe('');
  return word;
}

/** A jump of the clock leaves a body tired and hungry; rest and feed it (organism-sleep's harness). */
async function rested(...who: Session[]): Promise<void> {
  for (const s of who) {
    // By the name it goes by: a char-gen newcomer's is not its handle.
    await tire(nameOf(s), 0);
    await nourishCast(nameOf(s));
  }
}

/**
 * ⭐ Dave takes `s` on as a runner and hands them his house's ticket to
 * Market Street (eternal-city D13 under the ticket agency): asked of the
 * bartender, Dave comes out of the back; asked of Dave, the ticket. Inside
 * his hours — the caller has the clock there.
 */
async function davesTicket(s: Session): Promise<void> {
  const before = await looks(s);
  expect((await say(s, `talk ${bartenderWord(before)}`)).r.status).toBe('ok');
  await choose(s, /Looking for work\?/);
  const fetched = squash(await s.listen(8_000));
  expect(fetched, fetched).toMatch(/Dave comes out from the back\./);
  expect((await say(s, 'talk dave')).r.status).toBe('ok');
  await choose(s, /Looking for work\?/);
  const handed = squash(await s.listen(6_000));
  note(`dave: ${handed.slice(0, 200)}`);
  expect(handed, handed).toContain("On the house. Don't get lost.");
  const inv = (await say(s, 'inventory')).text;
  expect(inv, inv).toMatch(/TPA ticket \(The Pantera's Box Lounge → Market Street\)/);
}

/** The founder appoints `s` (standing with them) to `seat` at `house`. */
async function appoint(s: Session, seat: string, house: string, where: string, said: RegExp): Promise<void> {
  const founder = await founderAt(where);
  expectOk(await s.cmd('introduce'));
  const appointed = await say(founder, `house appoint ${nameOf(s)} to ${seat} at ${house}`);
  expectOk(appointed.r);
  expect(appointed.text, appointed.text).toMatch(said);
}

/** `Your balance is N zorkmids` — at a bank counter. */
async function balance(s: Session): Promise<number> {
  const said = (await say(s, 'bank')).text;
  const held = /Your balance is ([\d.]+) zorkmids?/.exec(said)?.[1];
  expect(held, said).toBeDefined();
  return Number(held);
}

/** `house pnl`'s running balance. */
async function runningBalance(s: Session): Promise<number> {
  const said = (await say(s, 'house pnl')).text;
  // A house that has not sold yet has no account (it opens at the first
  // settlement): nothing earned — a fresh world's Buttonwood (drive run 5).
  if (said.includes("There's no house account here to report on.")) return 0;
  const m = /running balance: (-?[\d.]+) zorkmids?/.exec(said);
  expect(m, said).toBeTruthy();
  return Number(m![1]);
}

// ── the cast ───────────────────────────────────────────────────────────────

let ana: Session;
let wil: Session;
let tia: Session;
let mo: Session;
let host: Session;
/** The Buttonwood's running balance before the restart (step 12). */
let buttonwoodBefore = Number.NaN;

beforeAll(async () => {
  // ⭐ The founder holds the Prime Minister's seat: `vacate` hands it back
  // by rule, whoever a dirty world's earlier drive left in it (archive D36).
  // Indoors: step 2's jump to Dave's hours is most of a day, and a body left
  // standing on the open Square through it is too cold to act by step 5.
  await founderAt(BAR, { vacate: ['prime-minister'] });
}, 300_000);

afterAll(async () => {
  // Every seat this run filled is handed back, so a rerun's seats have room
  // (the Post's two moderators, the studio's three).
  for (const [s, house] of [
    [mo, POST_HOUSE],
    [mo, STUDIO],
    [mo, CONSTABULARY],
    [mo, GUILD],
  ] as const) {
    if (s?.isOpen()) await s.cmd(`job quit ${houseWord(house)}`).catch(() => undefined);
  }
  await host?.cmd('rodney off').catch(() => undefined);
  for (const s of open.values()) if (s.isOpen()) s.close();
  console.log(`\n── alpha-places drive record ──\n${record.join('\n')}\n`);
}, 300_000);

suite('alpha places — the booth and the jump', () => {
  it('step 1 [instant · player] — a new character in the lounge reads `tpa`: Market Street and Saxonberg are on the board, neither yet on their pass', async () => {
    ana = await newcomer('ap-ana');
    const board = (await say(ana, 'tpa')).text;
    note(`step 1: ${board.slice(0, 400)}`);
    expect(board, board).toMatch(/Departures — /);
    // Born with the lounge alone: both stops listed, neither reachable yet.
    expect(board, board).toMatch(new RegExp(`Market Street (?:free|⊙[\\d.]+) ${esc(NOT_YET)}`));
    expect(board, board).toMatch(new RegExp(`Saxonberg (?:free|⊙[\\d.]+) ${esc(NOT_YET)}`));
    expect(board, board).toContain('Ride with `teleport <stop>`.');
  }, 180_000);

  it("step 2 [instant · player] — Dave's ticket; `teleport market`: the first-jump line, inside the corner booth; `go out` to the corner", async () => {
    // Inside Dave's hours (from noon), and the jump's rest owed.
    await advanceToHour(15);
    await rested(ana);
    // The founder too — the Prime Minister appoints at step 5.
    await tire('founder', 0);
    await nourishCast('founder');
    await walk(ana, 'north');
    await davesTicket(ana);
    await walk(ana, 'south');
    const board = (await say(ana, 'tpa')).text;
    expect(board, board).toMatch(/Market Street free ✓ ticket/);
    const rode = (await say(ana, 'teleport market', 1_200)).text;
    note(`step 2 ride: ${rode.slice(0, 300)}`);
    expect(rode, rode).toContain(FIRST_JUMP);
    expect(rode, rode).toContain('Your pass records Market Street.');
    expect(rode, rode).not.toContain(CHIME);
    expect(await looks(ana)).toContain(BOOTH_INSIDE);
    expect((await say(ana, 'inventory')).text).not.toMatch(/TPA ticket/);
    // Out promptly — the booth asks an arrival to step out after a game minute.
    await walk(ana, 'out');
    const corner = await looks(ana);
    expect(corner, corner).toContain(phraseOf(CORNER));
    expect(corner, corner).toMatch(/TPA booth/);
  }, 300_000);

  it("step 3 [instant · player] — Goodkin's: deposit, withdraw 5 — *Hello, neighbor.* / *There you go, neighbor.* — and the balance moves", async () => {
    // ⚠ Before any paid ride: the way home costs ⊙1, and a newcomer's
    // Arrival Note coin cannot make change for it (#312, parked for the
    // owner) — an account at Goodkin's pays the fare by card.
    await walk(ana, 'north');
    expect(await looks(ana)).toContain(phraseOf(GOODKIN));
    const opened = (await say(ana, 'bank open')).text;
    note(`step 3 open: ${opened}`);
    const before = await balance(ana);
    // ⚠ The transcript types `bank deposit 20`; the shipped argument is a coin
    // stack (`bank deposit coins`), so the drive deposits what the newcomer
    // carries — the Arrival Note's coin.
    const deposited = await say(ana, 'bank deposit coins');
    expectOk(deposited.r);
    expect(deposited.text, deposited.text).toMatch(/Hello, neighbor\. You deposit .+\. There you go, neighbor\./);
    const afterDeposit = await balance(ana);
    expect(afterDeposit, `${before} → ${afterDeposit}`).toBeGreaterThan(before);
    const withdrew = await say(ana, 'bank withdraw 5');
    expectOk(withdrew.r);
    expect(withdrew.text, withdrew.text).toMatch(/Hello, neighbor\. You withdraw 5 zorkmids in cash\. There you go, neighbor\./);
    expect(await balance(ana)).toBe(afterDeposit - 5);
    note(`step 3: balance ${before} → ${afterDeposit} → ${afterDeposit - 5}`);
    await walk(ana, 'south');
  }, 180_000);

  it('step 4 [instant · player] — a bystander on the corner sees the departure step in and chime, and the arrival step out; the second jump says nothing of itself', async () => {
    wil = await at(uniqueHandle('ap-wil'), CORNER);
    await wil.drainProse();
    await walk(ana, 'booth');
    const home = await say(ana, 'teleport lounge', 1_200);
    note(`step 4 ride home: ${home.text.slice(0, 200)}`);
    expectOk(home.r);
    // The second jump: nothing about the jump (W9), never the first-jump line again.
    expect(home.text, home.text).not.toContain(CHIME);
    expect(home.text, home.text).not.toContain('You pull the lever');
    const departure = await heard(wil);
    note(`step 4 departure: ${departure}`);
    const m = /(\S.*?) steps into the TPA booth\.(.*)/.exec(departure);
    expect(m, departure).toBeTruthy();
    // Two moments, in that order: the step in, then the chime.
    expect(m![2], departure).toContain(CHIME);
    await wil.drainProse();
    // Back out on her pass (Market Street since step 2).
    expect((await say(ana, 'teleport market', 1_200)).text).not.toContain(CHIME);
    await walk(ana, 'out');
    const arrival = await heard(wil);
    note(`step 4 arrival: ${arrival}`);
    expect(arrival, arrival).toMatch(/The console in the TPA booth chimes, and .+ steps out\./);
  }, 180_000);

  it("step 5 [instant · staged] — the guild: `job apply` to its ad, the Prime Minister admits — and the new member holds a ticket to Saxonberg, told after the admission; a non-member's board has no way there", async () => {
    // Home from the corner on her own pass (the card pays), and into the bar.
    await walk(ana, 'booth');
    expectOk((await say(ana, 'teleport lounge', 1_200)).r);
    await walk(ana, 'north');
    await joinGuild(ana, BAR);
    const told = await heard(ana);
    note(`step 5 told: ${told}`);
    const admitted = told.indexOf("You've been admitted to the Moderators' Guild.");
    expect(admitted, told).toBeGreaterThanOrEqual(0);
    expect(told.indexOf(GUILD_TICKET), told).toBeGreaterThan(admitted);
    const inv = (await say(ana, 'inventory')).text;
    expect(inv, inv).toMatch(/TPA ticket \(The Pantera's Box Lounge → Saxonberg\)/);
    await walk(ana, 'south');
    const board = (await say(ana, 'tpa')).text;
    expect(board, board).toMatch(/Saxonberg free ✓ ticket/);
    // A non-member — a newcomer of her own — has no way there yet.
    tia = await newcomer('ap-tia');
    const hers = (await say(tia, 'tpa')).text;
    expect(hers, hers).toMatch(new RegExp(`Saxonberg (?:free|⊙[\\d.]+) ${esc(NOT_YET)}`));
    const refused = await say(tia, 'teleport saxonberg');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toContain("that stop isn't on your pass yet");
  }, 300_000);
});

suite('alpha places — Saxonberg', () => {
  it('step 6 [instant · player] — `teleport saxonberg` on the guild\'s ticket: the pass records it; the Square (the plinth, the booth, Chamber Row), then every room', async () => {
    const rode = (await say(ana, 'teleport saxonberg', 1_200)).text;
    note(`step 6 ride: ${rode.slice(0, 200)}`);
    expect(rode, rode).not.toContain(CHIME);
    expect(rode, rode).toContain('Your pass records Saxonberg.');
    expect((await say(ana, 'inventory')).text).not.toMatch(/TPA ticket/);
    expect(await looks(ana)).toContain(BOOTH_INSIDE);
    await walk(ana, 'out');
    const square = await looks(ana);
    expect(square, square).toContain(phraseOf(SQUARE));
    expect(square, square).toContain('Chamber Row stands under scaffolding hung with pale canvas');
    expect(square, square).toMatch(/TPA booth/);
    expect(square, square).toContain("the city's pen is the Prime Minister's office");
    // Every room a stranger may walk into (the four keyed rooms are steps 8–10).
    await walkAndLook(ana, 'northwest', BUTTONWOOD);
    await walkAndLook(ana, 'southeast', SQUARE);
    await walkAndLook(ana, 'northeast', POST);
    await walkAndLook(ana, 'southwest', SQUARE);
    await walkAndLook(ana, 'east', CENTRAL_BANK);
    await walkAndLook(ana, 'west', SQUARE);
    await walkAndLook(ana, 'southeast', COURT_STREET);
    await walkAndLook(ana, 'southwest', COURTHOUSE);
    await walkAndLook(ana, 'northeast', COURT_STREET);
    await walkAndLook(ana, 'south', WATCH_HOUSE);
    await walkAndLook(ana, 'north', COURT_STREET);
    await walkAndLook(ana, 'southeast', ARCHIVE);
    await walkAndLook(ana, 'northwest', COURT_STREET);
    await walkAndLook(ana, 'east', FENCED_LOT);
    await walkAndLook(ana, 'west', COURT_STREET);
    await walkAndLook(ana, 'northwest', SQUARE);
    await walkAndLook(ana, 'south', CHAMBER_ROW);
    await walkAndLook(ana, 'north', SQUARE);
    await walkAndLook(ana, 'west', EMBASSY_ROW);
    await walkAndLook(ana, 'east', SQUARE);
    await walkAndLook(ana, 'north', MALL_SOUTH);
    await walkAndLook(ana, 'north', MALL_POOL);
    await walkAndLook(ana, 'east', B_STREET);
    await walkAndLook(ana, 'north', GUILD_HALL);
    await walkAndLook(ana, 'south', B_STREET);
    await walkAndLook(ana, 'east', SET);
    await walkAndLook(ana, 'west', B_STREET);
    await walkAndLook(ana, 'west', MALL_POOL);
    await walkAndLook(ana, 'north', RESIDENCE_GATE);
    await walkAndLook(ana, 'north', PM_OFFICE);
    note('step 6: the Square and eighteen rooms walked and read by day');
  }, 600_000);

  it('step 7 [instant · player] — the Buttonwood: `menu`, `order coffee`; the barista serves and the price is paid', async () => {
    await walk(ana, 'south', 'south', 'south', 'south');
    await walkAndLook(ana, 'northwest', BUTTONWOOD);
    const founder = await founderAt(BUTTONWOOD);
    const before = await runningBalance(founder);
    // ⚠ The shipped menu format (*On the menu:* and a line per recipe), not
    // the transcript's one line — a product gap W6 left.
    const menu = (await say(ana, 'menu')).text;
    expect(menu, menu).toMatch(/On the menu: .*\bcoffee\b/i);
    expect(menu, menu).toMatch(/\btea\b/i);
    const ordered = await say(ana, 'order coffee', 1_200);
    note(`step 7: ${ordered.text}`);
    expectOk(ordered.r);
    // The transcript's line: the recipe row authors its serving words
    // (owner ruling 2026-12-12), the maker is the barista at its post.
    expect(ordered.text, ordered.text).toMatch(/The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./);
    let from = before;
    let after = await runningBalance(founder);
    // ⚠ A fresh house's FIRST sale opens its account, and an account opens
    // with the treasury's opening advance in it (credit.md § the standing
    // facility) — so a fresh world's first coffee moves the balance by the
    // advance as well. The price is measured on the next one.
    if (before === 0) {
      const again = await say(ana, 'order coffee', 1_200);
      expect(again.text, again.text).toMatch(/The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./);
      from = after;
      after = await runningBalance(founder);
    }
    expect(after - from, `${before} → ${from} → ${after}`).toBeGreaterThan(0);
    expect(after - from, `${before} → ${from} → ${after}`).toBeLessThanOrEqual(2);
  }, 180_000);

  it("step 8 [instant · staged] — the Post: `tip 5` into the tips box; `go back` refused a stranger, opened for a moderator", async () => {
    // A newcomer (step 5), so she carries the Arrival Note's coin to tip with.
    tia = await at(tia.handle, POST);
    const tipped = await say(tia, 'tip 5');
    expectOk(tipped.r);
    expect(tipped.text, tipped.text).toContain("You drop 5 zorkmids into the Post's tips box.");
    const refused = await say(tia, 'go back');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toMatch(/\b(?:The|A) [\w -]*door is locked\. MODERATORS ONLY\./);

    // A seat staged: mo joins the guild, and the Prime Minister appoints her
    // one of the Post's two moderators (G8: the Editor in Chief is vacant).
    mo = await at(uniqueHandle('ap-mo'), POST);
    await joinGuild(mo, POST);
    await appoint(mo, 'moderator', POST_HOUSE, POST, new RegExp(`${named(mo)} is now moderator at the Saxonberg Post\\.`, 'i'));
    const through = await say(mo, 'go back');
    expectOk(through.r);
    expect(await looks(mo)).toContain(phraseOf(POST_BACK));
    await walk(mo, 'front');
    expect(await looks(mo)).toContain(phraseOf(POST));
  }, 300_000);

  it('step 9 [instant · staged] — the constables’ room: a stranger refused, a constable admitted; the guild: joined by its ad, the members’ room opens, leaving closes it', async () => {
    tia = await at(tia.handle, WATCH_HOUSE);
    const refused = await say(tia, 'go back');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toMatch(/\b(?:The|A) [\w -]*door is locked\. CONSTABLES ONLY\./);
    mo = await at(mo.handle, WATCH_HOUSE);
    await appoint(mo, 'constable', CONSTABULARY, WATCH_HOUSE, new RegExp(`${named(mo)} is now constable at the Constabulary\\.`, 'i'));
    expectOk((await say(mo, 'go back')).r);
    expect(await looks(mo)).toContain(phraseOf(CONSTABLES_ROOM));
    await walk(mo, 'front');

    // The guild: gil applies through its ad and is admitted.
    let gil = await at(uniqueHandle('ap-gil'), GUILD_HALL);
    const before = await say(gil, 'go back');
    expectRefused(before.r);
    expect(before.text, before.text).toMatch(/\b(?:The|A) [\w -]*door is locked\. MEMBERS\b/);
    await joinGuild(gil, GUILD_HALL);
    expectOk((await say(gil, 'go back')).r);
    expect(await looks(gil)).toContain(phraseOf(MEMBERS_ROOM));
    await walk(gil, 'front');
    // A non-member is still refused.
    tia = await at(tia.handle, GUILD_HALL);
    const stranger = await say(tia, 'go back');
    expectRefused(stranger.r);
    expect(stranger.text, stranger.text).toMatch(/door is locked\. MEMBERS\b/);
    // ⭐ Leaving the guild closes the door to them, in the same tick.
    const quit = await say(gil, `job quit ${houseWord(GUILD)}`);
    expectOk(quit.r);
    expect(quit.text, quit.text).toContain("You quit the Moderators' Guild.");
    const after = await say(gil, 'go back');
    expectRefused(after.r);
    expect(after.text, after.text).toMatch(/door is locked\. MEMBERS\b/);
    // ⭐ A former member keeps the guild's ticket (G-W11b) and still rides on it.
    gil = await at(gil.handle, BAR);
    await walk(gil, 'south');
    const board = (await say(gil, 'tpa')).text;
    expect(board, board).toMatch(/Saxonberg free ✓ ticket/);
    const rode = await say(gil, 'teleport saxonberg', 1_200);
    expectOk(rode.r);
    expect(await looks(gil)).toContain(BOOTH_INSIDE);
    expect((await say(gil, 'inventory')).text).not.toMatch(/TPA ticket/);
    note(`step 9: a former member rode on the guild's ticket — ${rode.text.slice(0, 160)}`);
  }, 300_000);

  it("step 10 [instant · staged] — the studio: the green room opens for the crew's seat only; the set's ON AIR sign lit while live; the payroll pays its crew", async () => {
    // The crew's seat, and the studio's account (the Treasury appropriates).
    mo = await at(mo.handle, SET);
    await appoint(mo, 'show-moderator', STUDIO, SET, new RegExp(`${named(mo)} is now show-moderator at Pantera's Box Studios\\.`, 'i'));
    const founder = await founderAt(SET);
    const funded = await say(founder, `treasury appropriate 20 to ${STUDIO}`);
    expectOk(funded.r);
    expect(funded.text, funded.text).toContain("The Treasury appropriates 20 zorkmids to Pantera's Box Studios.");

    // The stranger is refused; the crew passes.
    tia = await at(tia.handle, SET);
    const refused = await say(tia, 'go back');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toMatch(/\b(?:The|A) [\w -]*door is locked\. CREW ONLY\./);

    // mo's balance before the shift, at Goodkin's (a wage settles to the worker's own account).
    mo = await at(mo.handle, GOODKIN);
    await say(mo, 'bank open');
    const paidBefore = await balance(mo);
    mo = await at(mo.handle, SET);
    expectOk((await say(mo, 'go back')).r);
    expect(await looks(mo)).toContain(phraseOf(GREEN_ROOM));
    const on = await say(mo, 'clock on');
    expectOk(on.r);
    expect(on.text, on.text).toContain("You clock on at Pantera's Box Studios. 1 zorkmid a game-hour.");

    // Off air: the set's sign is dark.
    expect((await say(tia, 'look sign')).text).toContain("It is dark — nobody in here is on the air.");
    // A broadcaster on the set goes on air.
    const tag = String(Date.now() % 1_000_000);
    host = await at(uniqueHandle('ap-host'), SET, { linked: { twitch: `aphost${tag}` } });
    const show = `apshow${tag}`;
    expectOk(await host.cmd('apps install rodney'));
    expectOk(await host.cmd(`program create ${show}`));
    expectOk(await host.cmd(`program channel ${show} twitch`));
    expectOk(await host.cmd(`program run ${show}`));
    expectOk(await host.cmd('rodney start'));
    expect((await say(tia, 'look sign')).text).toContain('It is LIT — somebody in here is on the air.');
    expectOk(await host.cmd('rodney off'));
    expect((await say(tia, 'look sign')).text).toContain('It is dark — nobody in here is on the air.');

    // The pay tick: two game-hours on shift, connected throughout.
    await advanceWorldClock('2 hours');
    const off = await say(mo, 'clock off');
    expectOk(off.r);
    expect(off.text, off.text).toContain("You clock off at Pantera's Box Studios. The wage settles to your account");
    mo = await at(mo.handle, GOODKIN);
    const paidAfter = await balance(mo);
    expect(paidAfter - paidBefore, `${paidBefore} → ${paidAfter}`).toBeGreaterThanOrEqual(2);
    expect(paidAfter - paidBefore, `${paidBefore} → ${paidAfter}`).toBeLessThanOrEqual(3);
    note(`step 10: the crew paid ${paidAfter - paidBefore}z for two game-hours`);
  }, 600_000);

  it('step 11 [short · staged] — at night, every street room of both places and each premises reads — none dark', async () => {
    await advanceToHour(22);
    const night = uniqueHandle('ap-night');
    for (const [place, phrase] of [...MARKET_ROOMS, ...SAXONBERG_ROOMS]) {
      const s = await at(night, place);
      const seen = await looks(s);
      expect(seen, `${place} at night: ${seen}`).toContain(phrase);
      expect(seen, `${place} at night: ${seen}`).not.toMatch(/pitch dark|too dark to see/i);
    }
    // Inside the corner booth, lit by its own light (a shut vessel keeps
    // the street's out).
    const s = await at(night, CORNER);
    await walk(s, 'booth');
    const inside = await looks(s);
    expect(inside, inside).toContain(BOOTH_INSIDE);
    expect(inside, inside).not.toMatch(/pitch dark|too dark to see/i);
    await walk(s, 'out');
    note(`step 11: ${MARKET_ROOMS.length + 1 + SAXONBERG_ROOMS.length} rooms read at night`);
  }, 900_000);
});

suite('alpha places — a restart', () => {
  it("step 12 [staged] — after a restart: both booths on their stops and on the board, a keyed door for its seat's holder and not a stranger, the guild's member, the Buttonwood's money, Saxonberg still on the member's pass", async () => {
    // Morning, so the restart's few game hours cross no midnight bill.
    await advanceToHour(8);
    buttonwoodBefore = await runningBalance(await founderAt(BUTTONWOOD));
    for (const s of open.values()) if (s.isOpen()) s.close();
    open.clear();

    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save ran to the end').toBe(false);

    // Both booths stand: Market Street's board names the lounge (its one
    // route), Saxonberg's names Market Street.
    const viewer = uniqueHandle('ap-after');
    let s = await at(viewer, CORNER);
    expect(await looks(s)).toMatch(/TPA booth/);
    await walk(s, 'booth');
    const fromMarket = (await say(s, 'tpa')).text;
    expect(fromMarket, fromMarket).toMatch(/Pantera's Box Lounge|lounge/i);
    await walk(s, 'out');
    s = await at(viewer, SQUARE);
    expect(await looks(s)).toMatch(/TPA booth/);
    await walk(s, 'booth');
    const fromSaxonberg = (await say(s, 'tpa')).text;
    expect(fromSaxonberg, fromSaxonberg).toMatch(/Market Street (?:free|⊙[\d.]+)/);
    await walk(s, 'out');

    // A keyed door: open for the constable, shut to a stranger.
    mo = await at(mo.handle, WATCH_HOUSE);
    expectOk((await say(mo, 'go back')).r);
    expect(await looks(mo)).toContain(phraseOf(CONSTABLES_ROOM));
    tia = await at(tia.handle, WATCH_HOUSE);
    const refused = await say(tia, 'go back');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toMatch(/door is locked\. CONSTABLES ONLY\./);
    // The guild's member is still a member: the members' room opens for her.
    mo = await at(mo.handle, GUILD_HALL);
    expectOk((await say(mo, 'go back')).r);
    expect(await looks(mo)).toContain(phraseOf(MEMBERS_ROOM));

    // The Buttonwood's money is where it was.
    const after = await runningBalance(await founderAt(BUTTONWOOD));
    expect(after).toBe(buttonwoodBefore);

    // ⭐ The guild's ticket registered Saxonberg for good: ana's pass still has
    // it — no ticket, and the lounge's board shows the stop as hers.
    ana = await at(ana.handle, BAR);
    await walk(ana, 'south');
    const home = (await say(ana, 'tpa')).text;
    expect(home, home).toMatch(/Saxonberg free ✓(?! ticket)/);
    note(`step 12: after the restart — both booths, the constable's door, the guild's member, the Buttonwood's ${after}, Saxonberg on ana's pass`);
  }, 2_400_000);
});
