/**
 * ⭐⭐ **The alpha's two places — the blocking drive** (alpha-places W8; the
 * requirements' § The drive, 16 blocking steps), against the real socket.
 * One `it` per step, named `step N — …`, so the record counts steps.
 *
 * It stands where the build put things — Market Street
 * (`/world/eternal-city`), Saxonberg (`/world/saxonberg`), the lounge and Dave's
 * Bar — because those rows ARE the subject: the booth on its corner, the four
 * trade counters, the keyed doors, the flag and the bell. Nothing here can
 * stand in the testbed (`lint:wire-content` counts this file; a test-only rise,
 * named on the MR).
 *
 * People:
 * - **ana** — a new player from the lounge: steps 1, 2, 5, 6, 7, then the bar's
 *   runner (8), then Saxonberg's walk and the Buttonwood (9, 10).
 * - **sasha** — a second traveler: steps 3 and 4 (the one the booth lists).
 * - **wil** — a bystander on Market Street's corner (3, 4).
 * - **zed** — the arrival that displaces sasha (4).
 * - **tia** — a stranger in Saxonberg: refused at every keyed door; tips; rings.
 * - **mo** — joins the guild (11), holds the Post's moderator seat (11), a
 *   constable's seat (12) and the studio's crew seat (13).
 * - **gil** — joins the guild and leaves it (12).
 * - **host** — a broadcaster on the set (13).
 * - **founder** — the Prime Minister (by default the holder of every office a
 *   step names: the guild master, the High Constable, the Post's and the
 *   Buttonwood's appointing authority) and the studio's owner (its Twitch).
 *
 * ⚠ Every checkpoint asserts the SENTENCE (B2) — the booth's, the counters',
 * the doors' plates, the flag's, the bell's — never only "not refused".
 *
 * Staged, and only these (the rest is played): the world clock (the booth's
 * ask and show-out, the list's term, Mara's restock beat, a pay tick, night),
 * a backpack in the runner's hand (a body carries two things), the runner's
 * account funded by the reserve's override (the purchase is the runner's own),
 * the studio funded by the Treasury's appropriation, and `restartWorld()`.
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
  hand,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON = 'appoints seats, moves money and stock, lists a traveler, and restarts the world';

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

const MS = '/world/eternal-city/market-street';
const CORNER = `${MS}/place/corner`;
const MIDDLE = `${MS}/place/middle`;
const FAR_END = `${MS}/place/far-end`;
const GOODKINS = `${MS}/place/goodkins`;
const GREENGROCER = `${MS}/place/greengrocer`;
const GROCER = `${MS}/place/grocer`;
const WINE_MERCHANT = `${MS}/place/wine-merchant`;
const TRADE_COURT = `${MS}/place/trade-court`;
const RESTAURANT_SUPPLY = `${MS}/place/restaurant-supply`;
const ALLEY = `${MS}/place/alley`;

const SX = '/world/saxonberg/place';
const SQUARE = `${SX}/square`;
const BUTTONWOOD = `${SX}/buttonwood`;
const POST = `${SX}/post`;
const POST_BACK = `${SX}/post-back-room`;
const CENTRAL_BANK = `${SX}/central-bank`;
const COURT_STREET = `${SX}/court-street`;
const COURTHOUSE = `${SX}/courthouse`;
const WATCH_HOUSE = `${SX}/watch-house`;
const CONSTABLES_ROOM = `${SX}/constables-room`;
const ARCHIVE = `${SX}/archive`;
const FENCED_LOT = `${SX}/fenced-lot`;
const CHAMBER_ROW = `${SX}/chamber-row`;
const EMBASSY_ROW = `${SX}/embassy-row`;
const MALL_SOUTH = `${SX}/mall-south`;
const MALL_POOL = `${SX}/mall-pool`;
const B_STREET = `${SX}/b-street`;
const GUILD_HALL = `${SX}/guild-hall`;
const MEMBERS_ROOM = `${SX}/members-room`;
const SET = `${SX}/set`;
const GREEN_ROOM = `${SX}/green-room`;
const RESIDENCE_GATE = `${SX}/residence-gate`;
const PM_OFFICE = `${SX}/prime-ministers-office`;

const BAR = '/world/lounge/place/bar';

/** The houses a step appoints into. */
const POST_HOUSE = '/world/saxonberg/idea/saxonberg-post';
const STUDIO = '/world/saxonberg/idea/panteras-box-studios';
const GUILD = '/world/saxonberg/idea/the-moderators-guild';
const BAR_HOUSE = '/world/lounge/idea/business';
const CONSTABULARY = '/compact/constabulary';
/** The studio is headed by its owner's account, named by his Twitch login (archive D52). */
const SHOW_OWNER_TWITCH = 'Bobalu_Smallberries';
const GOVERNOR = 'central-bank-governor';
const BACKPACK = '/stuff/thing/gear/backpack';

/**
 * ⭐ Each room by a phrase of its own long description — what `look` reads
 * when the room can be seen, and what a dark room cannot show (step 15).
 */
const MARKET_ROOMS: ReadonlyArray<readonly [string, string]> = [
  [CORNER, 'Gray slabs run between green iron lampposts'],
  [MIDDLE, 'Halfway up the street the shopfronts turn their faces to each other'],
  [FAR_END, 'The street stops dead at a high blank wall'],
  [GOODKINS, 'like stepping into a held breath of summer'],
  [GREENGROCER, 'A long, narrow hall, cool as a cellar'],
  [GROCER, 'One long aisle runs back from the window'],
  [WINE_MERCHANT, 'A low room of dark oak, close and dim'],
  [TRADE_COURT, 'A narrow court of worn cobbles'],
  [RESTAURANT_SUPPLY, 'A showroom with the hush of a museum'],
  [ALLEY, 'A passage barely wide enough for your shoulders'],
];
/** The booth's inside — the eleventh room (its kind's long description). */
const BOOTH_INSIDE = 'A narrow booth of brass riveted to green enamel';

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
const ASK = 'The console chimes twice: please step out.';
// ⭐ W9: the one shown out never reads this — the street's look says it.
const SHOWN_OUT = 'The console chimes twice and the door folds open.';
const OCCUPIED = 'The booth is occupied.';
const LISTED =
  "The booth's door stays shut. The console's tube is dark to you for a while — you have kept the booth too long too often.";
const TRADE_ONLY = 'TRADE ONLY. These doors open for the trade.';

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

/** ⭐ Everything said to a session as it signed in (hiring's `atTheDoor`). */
async function atTheDoor(s: Session): Promise<string> {
  const later = await s.listen(1_500, { sinceDrain: true });
  return squash(`${s.arrival()} ${s.allFrames().map((f) => String(f.body ?? '')).join(' ')} ${later}`);
}

const named = (s: Session): string => `(?:${esc(s.handle)})`;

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

/** A new player in the lounge — the world's default landing (no start location). */
async function newcomer(prefix: string): Promise<Session> {
  const handle = uniqueHandle(prefix);
  const s = await Session.open(handle);
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/** The founder, re-homed to `place` — the Prime Minister and the studio's owner. */
async function founderAt(place: string, extra: Record<string, unknown> = {}): Promise<Session> {
  return at('founder', place, { linked: { twitch: SHOW_OWNER_TWITCH }, ...extra });
}

/**
 * The founder signs in on the Square — WITHOUT draining, so what the world
 * told them at the door is still there for {@link atTheDoor} to read.
 */
async function signIn(): Promise<Session> {
  open.get('founder')?.close();
  const s = await Session.open('founder', { startLocation: SQUARE, linked: { twitch: SHOW_OWNER_TWITCH } });
  open.set('founder', s);
  return s;
}

/** Sign out and wait for the leaving to land (hiring's `signOut`). */
async function signOut(s: Session): Promise<void> {
  s.close();
  open.delete(s.handle);
  await new Promise((r) => setTimeout(r, 3_000));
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

/**
 * ⭐ Fund `handle`'s own account with `units` (the reserve's recorded
 * override, by a session seated as the governor; the founder vacates the
 * seat after — `fundedAccount`'s shape, at Goodkin's). The account must be
 * open already.
 */
async function mint(handle: string, units: number): Promise<void> {
  const gov = await Session.open(uniqueHandle('ap-gov'), { startLocation: GOODKINS, offices: [GOVERNOR] });
  try {
    const minted = squash(await (await gov.cmd(`reserve override ${units} to ${handle} "alpha-places drive"`)).said());
    expect(minted, minted).toMatch(/^The reserve mints .+ into .+'s account on your override/);
  } finally {
    gov.close();
    const founder = open.get('founder');
    if (founder?.isOpen()) await founder.cmd(`office vacate ${GOVERNOR}`);
    else await (await founderAt(SQUARE)).cmd(`office vacate ${GOVERNOR}`);
  }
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
  const admitted = await say(founder, `house appoint ${s.handle} to member at the-moderators-guild`);
  expectOk(admitted.r);
  expect(admitted.text, admitted.text).toMatch(new RegExp(`${named(s)} is now a member of the Moderators' Guild\\.`, 'i'));
}

/** The founder appoints `s` (standing with them) to `seat` at `house`. */
async function appoint(s: Session, seat: string, house: string, where: string, said: RegExp): Promise<void> {
  const founder = await founderAt(where);
  expectOk(await s.cmd('introduce'));
  const appointed = await say(founder, `house appoint ${s.handle} to ${seat} at ${house}`);
  expectOk(appointed.r);
  expect(appointed.text, appointed.text).toMatch(said);
}

/** `look flagstaff`, twice: the staff asks who holds the office behind each read (D20), so the first may be stale. */
async function flagRead(s: Session): Promise<string> {
  await say(s, 'look flagstaff');
  await new Promise((r) => setTimeout(r, 1_500));
  return (await say(s, 'look flagstaff')).text;
}

/** A `house stock` line's on-hand and shortfall for a par category, in its unit. */
function stockOf(sheet: string, category: string): { onHand: number; short: number } {
  const m = new RegExp(`(?:^|\\s)${esc(category)}: ([\\d.]+) / ([\\d.]+) (?:L|kg|count)(?: — short ([\\d.]+))?`).exec(sheet);
  expect(m, `no ${category} line on the sheet: ${sheet}`).toBeTruthy();
  return { onHand: Number(m![1]), short: m![3] ? Number(m![3]) : 0 };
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
  const m = /running balance: (-?[\d.]+) zorkmids?/.exec(said);
  expect(m, said).toBeTruthy();
  return Number(m![1]);
}

// ── the cast ───────────────────────────────────────────────────────────────

let ana: Session;
let sasha: Session;
let wil: Session;
let tia: Session;
let mo: Session;
let host: Session;
/** What step 8 restocked, for step 16 to read back. */
const restocked: { category: string; onHand: number }[] = [];
/** The Buttonwood's running balance before the restart (step 16). */
let buttonwoodBefore = Number.NaN;

beforeAll(async () => {
  // ⭐ The founder holds the Prime Minister's seat: `vacate` hands it back
  // by rule, whoever a dirty world's earlier drive left in it (archive D36).
  await founderAt(SQUARE, { vacate: ['prime-minister'] });
}, 300_000);

afterAll(async () => {
  // Every seat this run filled is handed back, so a rerun's seats have room
  // (the runner's two places, the Post's two moderators, the studio's three).
  for (const [s, house] of [
    [ana, BAR_HOUSE],
    [mo, POST_HOUSE],
    [mo, STUDIO],
    [mo, CONSTABULARY],
    [mo, GUILD],
  ] as const) {
    if (s?.isOpen()) await s.cmd(`job quit ${house}`).catch(() => undefined);
  }
  await host?.cmd('rodney off').catch(() => undefined);
  for (const s of open.values()) if (s.isOpen()) s.close();
  console.log(`\n── alpha-places drive record ──\n${record.join('\n')}\n`);
}, 300_000);

suite('alpha places — the booth and the jump', () => {
  it('step 1 [instant · player] — a new character in the lounge reads `tpa`: Market Street and Saxonberg are on the board', async () => {
    ana = await newcomer('ap-ana');
    const board = (await say(ana, 'tpa')).text;
    note(`step 1: ${board.slice(0, 400)}`);
    expect(board, board).toMatch(/Departures — /);
    // Born registered at both (D22): each stop is ✓ on a newcomer's pass.
    expect(board, board).toMatch(/Market Street (?:free|⊙[\d.]+) ✓/);
    expect(board, board).toMatch(/Saxonberg (?:free|⊙[\d.]+) ✓/);
    expect(board, board).toContain('Ride with `teleport <stop>`.');
  }, 180_000);

  it('step 2 [instant · player] — `teleport market`: the first-jump line, inside the booth; `go out` to the corner; the next jump says nothing of itself', async () => {
    const rode = (await say(ana, 'teleport market', 1_200)).text;
    note(`step 2 ride: ${rode.slice(0, 300)}`);
    expect(rode, rode).toContain(FIRST_JUMP);
    expect(rode, rode).not.toContain(CHIME);
    // ⚠ Product gap (W2, left): the inside reads the booth's own name, not
    // *Inside the TPA booth* — a vessel has one name. Its words are the kind's.
    expect(await looks(ana)).toContain(BOOTH_INSIDE);
    // Out promptly — the booth asks an arrival to step out after two game minutes.
    await walk(ana, 'out');
    const corner = await looks(ana);
    expect(corner, corner).toContain('Market Street, the corner');
    expect(corner, corner).toContain(phraseOf(CORNER));
    expect(corner, corner).toMatch(/TPA booth/);
    expect(corner, corner).toMatch(/Goodkin's/);
    // The second jump: nothing about the jump (W9), and never the first-jump line again.
    await walk(ana, 'booth');
    const again = (await say(ana, 'teleport lounge', 1_200)).text;
    note(`step 2 second ride: ${again.slice(0, 200)}`);
    expect(again, again).not.toContain(CHIME);
    expect(again, again).not.toContain('You pull the lever');
  }, 180_000);

  it('step 3 [instant · player] — a bystander on the corner sees the arrival step out, and the departure step in and chime', async () => {
    wil = await at(uniqueHandle('ap-wil'), CORNER);
    sasha = await newcomer('ap-sasha');
    await wil.drainProse();
    expect((await say(sasha, 'teleport market', 1_200)).text).toContain(FIRST_JUMP);
    await walk(sasha, 'out');
    const arrival = await heard(wil);
    note(`step 3 arrival: ${arrival}`);
    expect(arrival, arrival).toMatch(/The console in the TPA booth chimes, and .+ steps out\./);
    await wil.drainProse();
    await walk(sasha, 'booth');
    expect((await say(sasha, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    const departure = await heard(wil);
    note(`step 3 departure: ${departure}`);
    const m = /(\S.*?) steps into the TPA booth\.(.*)/.exec(departure);
    expect(m, departure).toBeTruthy();
    // Two moments, in that order: the step in, then the chime.
    expect(m![2], departure).toContain(CHIME);
  }, 180_000);

  it('step 4 [short · staged] — one at a time: the ask, the show-out, the occupied door, an arrival never refused, three counted show-outs list, the term lifts it', async () => {
    /** Sasha rides in from the lounge and is inside the booth. */
    const rideIn = async (): Promise<void> => {
      expect((await say(sasha, 'teleport market', 1_200)).text).not.toContain(CHIME);
      expect(await looks(sasha)).toContain(BOOTH_INSIDE);
    };
    /** Sasha, on the corner, walks in and rides home. */
    const rideHome = async (): Promise<void> => {
      await walk(sasha, 'booth');
      expect((await say(sasha, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    };
    /** Stays inside past the ask, then past the show-out: the ask, then the corner's look. */
    const keptTooLong = async (): Promise<void> => {
      await sasha.drainProse();
      await advanceWorldClock('3 minutes');
      const asked = await heard(sasha);
      expect(asked, asked).toContain(ASK);
      await sasha.drainProse();
      await advanceWorldClock('4 minutes');
      const out = await heard(sasha);
      expect(out, out).not.toContain(SHOWN_OUT);
      expect(await looks(sasha)).toContain(phraseOf(CORNER));
    };

    // 1 — counted: asked, then shown out.
    await rideIn();
    await keptTooLong();
    note('step 4: show-out 1 (counted)');
    // 2 — counted.
    await rideHome();
    await rideIn();
    await keptTooLong();
    note('step 4: show-out 2 (counted)');

    // 3 — sasha arrives and stays past the ask; the bystander is refused
    // while she sits inside; an arrival shows her out — never counted.
    // ⚠ zed signs in first: a sign-in costs real seconds, and at the world's
    // pace those are game minutes the booth would count against sasha.
    const zed = await newcomer('ap-zed');
    await rideHome();
    await rideIn();
    await sasha.drainProse();
    await advanceWorldClock('3 minutes');
    expect(await heard(sasha)).toContain(ASK);
    const occupied = await say(wil, 'go booth');
    expectRefused(occupied.r);
    expect(occupied.text, occupied.text).toContain(OCCUPIED);
    await sasha.drainProse();
    await wil.drainProse();
    const zRode = await say(zed, 'teleport market', 1_200);
    expectOk(zRode.r);
    expect(await looks(zed)).toContain(BOOTH_INSIDE);
    const displaced = await heard(sasha);
    expect(displaced, displaced).not.toContain(SHOWN_OUT);
    expect(await looks(sasha)).toContain(phraseOf(CORNER));
    const street = await heard(wil, 300);
    expect(street, street).toMatch(/The console in the TPA booth chimes twice, and .+ steps out\./);
    await walk(zed, 'out');
    // ⭐ Not counted: two counted show-outs and this one would be three, and
    // three list — she walks straight in.
    const notListed = await say(sasha, 'go booth');
    expectOk(notListed.r);
    expect(await looks(sasha)).toContain(BOOTH_INSIDE);
    await walk(sasha, 'out');
    note('step 4: displaced by an arrival — not counted, still walks in');

    // 4 — the third counted show-out lists her.
    await rideHome();
    await rideIn();
    await keptTooLong();
    // The list is written behind the show-out.
    await new Promise((r) => setTimeout(r, 2_000));
    const listed = await say(sasha, 'go booth');
    expectRefused(listed.r);
    expect(listed.text, listed.text).toContain(LISTED);
    note('step 4: show-out 3 (counted) — listed');

    // The term is a game day: past it, she gets in again (two jumps, each under a day).
    await advanceWorldClock('13 hours');
    await advanceWorldClock('13 hours');
    const lifted = await say(sasha, 'go booth');
    expectOk(lifted.r);
    expect(await looks(sasha)).toContain(BOOTH_INSIDE);
    await walk(sasha, 'out');
    note('step 4: the term passed — let in again');
  }, 900_000);
});

suite('alpha places — Market Street', () => {
  it('step 5 [instant · player] — walk the street, look in every one of the eleven rooms by day, and read the intertie', async () => {
    await advanceToHour(12);
    expect((await say(ana, 'teleport market', 1_200)).text).not.toContain(CHIME);
    expect(await looks(ana)).toContain(BOOTH_INSIDE); // the eleventh room
    await walk(ana, 'out');
    expect(await looks(ana)).toContain(phraseOf(CORNER));
    await walkAndLook(ana, 'west', GOODKINS);
    await walkAndLook(ana, 'east', CORNER);
    await walkAndLook(ana, 'north', MIDDLE);
    await walkAndLook(ana, 'west', GREENGROCER);
    await walkAndLook(ana, 'east', MIDDLE);
    await walkAndLook(ana, 'east', GROCER);
    await walkAndLook(ana, 'west', MIDDLE);
    await walkAndLook(ana, 'north', FAR_END);
    await walkAndLook(ana, 'west', WINE_MERCHANT);
    await walkAndLook(ana, 'east', FAR_END);
    await walkAndLook(ana, 'east', TRADE_COURT);
    await walkAndLook(ana, 'east', RESTAURANT_SUPPLY);
    await walkAndLook(ana, 'west', TRADE_COURT);
    await walkAndLook(ana, 'west', FAR_END);
    await walkAndLook(ana, 'northwest', ALLEY);
    const meter = (await say(ana, 'measure intertie')).text;
    note(`step 5 meter: ${meter}`);
    expect(meter, meter).toMatch(/Market Street intertie/i);
    expect(meter, meter).toMatch(/contracted for 20 kW/);
    await walk(ana, 'southeast', 'south', 'south');
    expect(await looks(ana)).toContain(phraseOf(CORNER));
  }, 300_000);

  it("step 6 [instant · player] — Goodkin's: deposit, withdraw 5 — *Hello, neighbor.* / *There you go, neighbor.* — and the balance moves", async () => {
    await walk(ana, 'west');
    const opened = (await say(ana, 'bank open')).text;
    note(`step 6 open: ${opened}`);
    const before = await balance(ana);
    // ⚠ The transcript types `bank deposit 20`; the shipped argument is a coin
    // stack (`bank deposit coins`), so the drive deposits what the newcomer
    // carries — the Arrival Note's coin, less any ride.
    const deposited = await say(ana, 'bank deposit coins');
    expectOk(deposited.r);
    expect(deposited.text, deposited.text).toMatch(/Hello, neighbor\. You deposit .+\. There you go, neighbor\./);
    const afterDeposit = await balance(ana);
    expect(afterDeposit, `${before} → ${afterDeposit}`).toBeGreaterThan(before);
    const withdrew = await say(ana, 'bank withdraw 5');
    expectOk(withdrew.r);
    expect(withdrew.text, withdrew.text).toMatch(/Hello, neighbor\. You withdraw 5 zorkmids in cash\. There you go, neighbor\./);
    expect(await balance(ana)).toBe(afterDeposit - 5);
    note(`step 6: balance ${before} → ${afterDeposit} → ${afterDeposit - 5}`);
  }, 180_000);

  it('step 7 [instant · player] — at the greengrocer, a person not buying for a business: TRADE ONLY', async () => {
    await walk(ana, 'east', 'north', 'west');
    expect(await looks(ana)).toContain(phraseOf(GREENGROCER));
    // ⭐ Refused before the item is matched (W3): the shelf has no apples.
    const refused = await say(ana, 'buy apples');
    expectRefused(refused.r);
    expect(refused.text, refused.text).toContain(TRADE_ONLY);
    // The same refusal for a good the shelf DOES hold — it is the buyer, not the word.
    const limes = await say(ana, 'buy limes');
    expectRefused(limes.r);
    expect(limes.text, limes.text).toContain(TRADE_ONLY);
  }, 120_000);

  it("step 8 [short · player] — the bar restocks from Market Street: the runner's seat, Mara's bounty, the register and the dumbwaiter, the bench, the bar's stock", async () => {
    // Home, and the runner's seat (D27): `job apply` at the bar, on the spot.
    await walk(ana, 'east', 'south');
    await walk(ana, 'booth');
    expect((await say(ana, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    await walk(ana, 'north');
    const hired = await say(ana, 'job apply for runner');
    expectOk(hired.r);
    expect(hired.text, hired.text).toMatch(/You are taken on as runner at Dave's Bar\. `clock on` when you're ready to start/);

    // ⭐ Mara's beat, staged by the clock: she reads the sheet and posts a
    // carriage bounty for every short line. The drive needs one at the
    // grocer and one at the wine merchant whose shortfall the shelf can fill.
    type Line = { category: string; words: string; kw: string; litres: number };
    const GROCER_LINES: Line[] = [
      { category: 'vinegar', words: 'vinegar', kw: 'vinegar', litres: 0.5 },
      { category: 'syrup', words: 'syrup', kw: 'syrup', litres: 0.5 },
      { category: 'coffee', words: 'coffee', kw: 'coffee', litres: 0.5 },
    ];
    const WINE_LINES: Line[] = [
      { category: 'red', words: 'red', kw: 'red', litres: 0.75 },
      { category: 'white', words: 'white', kw: 'white', litres: 0.75 },
      { category: 'sparkling', words: 'sparkling', kw: 'sparkling', litres: 0.75 },
      { category: 'dry-vermouth', words: 'dry vermouth', kw: 'dry', litres: 0.75 },
      { category: 'sweet-vermouth', words: 'sweet vermouth', kw: 'sweet', litres: 0.75 },
    ];
    type Pick = Line & { id: string; reward: string; n: number; onHand: number };
    const pickFrom = (lines: Line[], board: string, sheet: string): Pick | null => {
      for (const line of lines) {
        const m = new RegExp(`\\[([^\\]]+)\\] deliver ${esc(line.words)} to the receiving bench — (.+?) \\(open bounty`).exec(board);
        if (!m) continue;
        const { onHand, short } = stockOf(sheet, line.category);
        const n = Math.ceil(short / line.litres - 1e-9);
        if (n >= 1 && n <= 4) return { ...line, id: m[1]!, reward: m[2]!, n, onHand };
      }
      return null;
    };
    let grocerPick: Pick | null = null;
    let winePick: Pick | null = null;
    for (let hour = 0; hour < 48 && !(grocerPick && winePick); hour++) {
      const board = (await say(ana, 'job')).text;
      const sheet = (await say(ana, 'house stock')).text;
      grocerPick = pickFrom(GROCER_LINES, board, sheet);
      winePick = pickFrom(WINE_LINES, board, sheet);
      if (grocerPick && winePick) break;
      await advanceWorldClock('1 hour');
    }
    expect(grocerPick, 'a grocer bounty the shelf can fill').not.toBeNull();
    expect(winePick, 'a wine merchant bounty the shelf can fill').not.toBeNull();
    note(`step 8: bounties [${grocerPick!.id}] ${grocerPick!.words} ×${grocerPick!.n}, [${winePick!.id}] ${winePick!.words} ×${winePick!.n}`);

    // The runner's own money (never `wallet use house` — the bounty already
    // reimburses goods plus carriage; the house would pay twice), and a bag.
    await mint(ana.handle, 60);
    await hand(ana, BACKPACK);
    await say(ana, 'wear backpack');

    // The ride, and the two counters. The seat is what passes trade-only
    // (step 7 refused this same body before it held it).
    await walk(ana, 'south');
    expect((await say(ana, 'teleport market', 1_200)).text).not.toContain(CHIME);
    await walk(ana, 'out', 'north', 'east');
    const register = await say(ana, `buy ${grocerPick!.kw} ${grocerPick!.n}`);
    note(`step 8 grocer: ${register.text}`);
    expectOk(register.r);
    expect(register.text, register.text).toMatch(/The register rings\. You buy .+ for .+\./);
    expect(register.text, register.text).not.toContain('charged to');
    expect(register.text, register.text).not.toContain(TRADE_ONLY);
    await walk(ana, 'west', 'north', 'west');
    const tube = await say(ana, `buy ${winePick!.kw} ${winePick!.n}`);
    note(`step 8 wine merchant: ${tube.text}`);
    expectOk(tube.r);
    expect(tube.text, tube.text).toMatch(/The whistle shrills down the tube\. The dumbwaiter rises\. You buy .+ for .+\./);
    expect(tube.text, tube.text).not.toContain('charged to');

    // Home, to the bench; the board pays out each bounty, from escrow.
    await walk(ana, 'east', 'south', 'south', 'booth');
    expect((await say(ana, 'teleport lounge', 1_200)).text).not.toContain(CHIME);
    await walk(ana, 'north');
    for (const pick of [grocerPick!, winePick!]) {
      for (let i = 0; i < pick.n; i++) expectOk((await say(ana, `put ${pick.kw} on bench`, 200)).r);
      // The sealed record first: the bench is emptied onto the rail at the next beat.
      expectOk((await say(ana, `job fulfill ${pick.id}`)).r);
      const paid = await say(ana, `job complete ${pick.id}`);
      expectOk(paid.r);
      expect(paid.text, paid.text).toContain(
        `The board verifies the work and pays out — ${pick.reward}, released from escrow to your account.`,
      );
    }

    // The bench is landed on the rail at the keeper's next beat: the bar's stock rises.
    let rose = false;
    for (let hour = 0; hour < 24 && !rose; hour++) {
      const sheet = (await say(ana, 'house stock')).text;
      const g = stockOf(sheet, grocerPick!.category).onHand;
      const w = stockOf(sheet, winePick!.category).onHand;
      rose = g > grocerPick!.onHand && w > winePick!.onHand;
      if (rose) {
        restocked.push({ category: grocerPick!.category, onHand: g }, { category: winePick!.category, onHand: w });
        note(`step 8: the rail — ${grocerPick!.category} ${grocerPick!.onHand} → ${g}, ${winePick!.category} ${winePick!.onHand} → ${w}`);
      } else await advanceWorldClock('1 hour');
    }
    expect(rose, "the bar's stock rose for both lines").toBe(true);
  }, 2_400_000);
});

suite('alpha places — Saxonberg', () => {
  it('step 9 [instant · player] — `teleport saxonberg`: the Square (the plinth, the booth, Chamber Row), then every room', async () => {
    await advanceToHour(12);
    await walk(ana, 'south');
    expect((await say(ana, 'teleport saxonberg', 1_200)).text).not.toContain(CHIME);
    expect(await looks(ana)).toContain(BOOTH_INSIDE);
    await walk(ana, 'out');
    const square = await looks(ana);
    expect(square, square).toContain(phraseOf(SQUARE));
    expect(square, square).toContain('Chamber Row stands under scaffolding hung with pale canvas');
    expect(square, square).toMatch(/TPA booth/);
    expect(square, square).toContain("the city's pen is the Prime Minister's office");
    // Every room a stranger may walk into (the four keyed rooms are steps 11–13).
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
    note('step 9: the Square and eighteen rooms walked and read by day');
  }, 600_000);

  it('step 10 [instant · player] — the Buttonwood: `menu`, `order coffee`; the barista serves and the price is paid', async () => {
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
    note(`step 10: ${ordered.text}`);
    expectOk(ordered.r);
    // The transcript's line: the recipe row authors its serving words
    // (owner ruling 2026-12-12), the maker is the barista at its post.
    expect(ordered.text, ordered.text).toMatch(/The barista pours you a coffee\. That's (?:⊙2|2 zorkmids)\./);
    const after = await runningBalance(founder);
    expect(after - before, `${before} → ${after}`).toBeGreaterThan(0);
    expect(after - before, `${before} → ${after}`).toBeLessThanOrEqual(2);
  }, 180_000);

  it("step 11 [instant · staged] — the Post: `tip 5` into the tips box; `go back` refused a stranger, opened for a moderator", async () => {
    tia = await at(uniqueHandle('ap-tia'), POST);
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

  it('step 12 [instant · staged] — the constables’ room: a stranger refused, a constable admitted; the guild: joined by its ad, the members’ room opens, leaving closes it', async () => {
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
    const gil = await at(uniqueHandle('ap-gil'), GUILD_HALL);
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
    const quit = await say(gil, `job quit ${GUILD}`);
    expectOk(quit.r);
    expect(quit.text, quit.text).toContain("You quit the Moderators' Guild.");
    const after = await say(gil, 'go back');
    expectRefused(after.r);
    expect(after.text, after.text).toMatch(/door is locked\. MEMBERS\b/);
  }, 300_000);

  it("step 13 [instant · staged] — the studio: the green room opens for the crew's seat only; ON AIR lit while live, in the set and over the green room's door; the payroll pays its crew", async () => {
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
    mo = await at(mo.handle, GOODKINS);
    await say(mo, 'bank open');
    const paidBefore = await balance(mo);
    mo = await at(mo.handle, SET);
    expectOk((await say(mo, 'go back')).r);
    expect(await looks(mo)).toContain(phraseOf(GREEN_ROOM));
    const on = await say(mo, 'clock on');
    expectOk(on.r);
    expect(on.text, on.text).toContain("You clock on at Pantera's Box Studios. 1 zorkmid a game-hour.");

    // Off air: both lamps dark.
    expect((await say(tia, 'look sign')).text).toContain("It is dark — nobody in here is on the air.");
    expect((await say(mo, 'look lamp')).text).toContain('It is dark — nobody in the set is on the air.');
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
    expect((await say(mo, 'look lamp')).text).toContain('It is LIT — somebody in the set is on the air.');
    expectOk(await host.cmd('rodney off'));
    expect((await say(mo, 'look lamp')).text).toContain('It is dark — nobody in the set is on the air.');

    // The pay tick: two game-hours on shift, connected throughout.
    await advanceWorldClock('2 hours');
    const off = await say(mo, 'clock off');
    expectOk(off.r);
    expect(off.text, off.text).toContain("You clock off at Pantera's Box Studios. The wage settles to your account");
    mo = await at(mo.handle, GOODKINS);
    const paidAfter = await balance(mo);
    expect(paidAfter - paidBefore, `${paidBefore} → ${paidAfter}`).toBeGreaterThanOrEqual(2);
    expect(paidAfter - paidBefore, `${paidBefore} → ${paidAfter}`).toBeLessThanOrEqual(3);
    note(`step 13: the crew paid ${paidAfter - paidBefore}z for two game-hours`);
  }, 600_000);

  it('step 14 [instant · staged] — the flag flies while the PM is in the office and is bare after; the bell reaches the PM elsewhere, and at sign-in when away — once', async () => {
    // ⭐ A handover: the seat is handed back to the founder (`vacate`), who
    // stands in the office. The staff keeps the holder it last asked, so
    // the first read after a handover may be stale (D20) — each read twice.
    await founderAt(PM_OFFICE, { vacate: ['prime-minister'] });
    tia = await at(tia.handle, MALL_POOL);
    expect(await flagRead(tia)).toContain('The flag flies over the Residence.');
    tia = await at(tia.handle, RESIDENCE_GATE);
    expect(await flagRead(tia)).toContain('The flag flies over the Residence.');
    // The PM leaves: struck.
    await founderAt(SQUARE);
    expect(await flagRead(tia)).toContain('The flagstaff over the Residence is bare.');
    tia = await at(tia.handle, MALL_POOL);
    expect(await flagRead(tia)).toContain('The flagstaff over the Residence is bare.');

    // The bell, with the PM signed in on the Square.
    const pm = open.get('founder')!;
    tia = await at(tia.handle, PM_OFFICE);
    await pm.drainProse();
    const rung = await say(tia, 'ring bell');
    expectOk(rung.r);
    expect(rung.text, rung.text).toContain('You strike the bell.');
    const told = await heard(pm, 2_000);
    note(`step 14 bell: ${told}`);
    expect(told, told).toMatch(new RegExp(`Someone rang at your office — ${named(tia)}, at \\d{1,2}:\\d\\d\\.`, 'i'));

    // Rung while the PM is signed out: told at the next sign-in, once.
    await signOut(pm);
    expectOk((await say(tia, 'ring bell')).r);
    const back = await signIn();
    const door = await atTheDoor(back);
    expect(door, door).toMatch(new RegExp(`Someone rang at your office — ${named(tia)}, at \\d{1,2}:\\d\\d\\.`, 'i'));
    await signOut(back);
    const again = await signIn();
    const second = await atTheDoor(again);
    expect(second, second).not.toContain('Someone rang at your office');
  }, 300_000);

  it('step 15 [short · staged] — at night, every street room of both places and each premises reads — none dark', async () => {
    await advanceToHour(22);
    const night = uniqueHandle('ap-night');
    for (const [place, phrase] of [...MARKET_ROOMS, ...SAXONBERG_ROOMS]) {
      const s = await at(night, place);
      const seen = await looks(s);
      expect(seen, `${place} at night: ${seen}`).toContain(phrase);
      expect(seen, `${place} at night: ${seen}`).not.toMatch(/pitch dark|too dark to see/i);
    }
    // The eleventh Market Street room: inside the booth, lit by its tube.
    const s = await at(night, CORNER);
    await walk(s, 'booth');
    const inside = await looks(s);
    expect(inside, inside).toContain(BOOTH_INSIDE);
    expect(inside, inside).not.toMatch(/pitch dark|too dark to see/i);
    await walk(s, 'out');
    note(`step 15: ${MARKET_ROOMS.length + 1 + SAXONBERG_ROOMS.length} rooms read at night`);
  }, 900_000);
});

suite('alpha places — a restart', () => {
  it("step 16 [staged] — after a restart: both booths on their stops and on the board, a keyed door for its seat's holder and not a stranger, the guild's member, the bar's stock, the Buttonwood's money", async () => {
    expect(restocked.length, 'step 8 records what it restocked').toBe(2);
    // Morning, so the restart's few game hours cross no midnight bill.
    await advanceToHour(8);
    buttonwoodBefore = await runningBalance(await founderAt(BUTTONWOOD));
    for (const s of open.values()) if (s.isOpen()) s.close();
    open.clear();

    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save ran to the end').toBe(false);

    // Both booths stand, and each board names the other stop.
    const viewer = uniqueHandle('ap-after');
    let s = await at(viewer, CORNER);
    expect(await looks(s)).toMatch(/TPA booth/);
    await walk(s, 'booth');
    const fromMarket = (await say(s, 'tpa')).text;
    expect(fromMarket, fromMarket).toMatch(/Saxonberg (?:free|⊙[\d.]+)/);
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

    // The bar's restocked stock is on the rail.
    ana = await at(ana.handle, BAR);
    const sheet = (await say(ana, 'house stock')).text;
    for (const { category, onHand } of restocked) {
      expect(stockOf(sheet, category).onHand, `${category} after the restart: ${sheet}`).toBeGreaterThanOrEqual(onHand);
    }
    // The Buttonwood's money is where it was.
    const after = await runningBalance(await founderAt(BUTTONWOOD));
    expect(after).toBe(buttonwoodBefore);
    note(`step 16: after the restart — both booths, the constable's door, the guild's member, the rail, the Buttonwood's ${after}`);
  }, 2_400_000);
});
