/**
 * ⭐⭐ **Standing — Make and Play — the blocking drive** (standing-make-play
 * requirements § The drive, 22 blocking steps), against the real socket. One
 * `it` per step, named `step N [pace · tag] — …`, so the record counts steps.
 *
 * Make pays who built what is played (draw by the bucket, moderation pay,
 * the PM's merit award — each pledged before it is minted); Play pays fair
 * dealing (membership, milestones, Schedule C) and records a debt for a broken
 * word. The floor's Labor House counts heads as well as standing, with
 * recusal and delegation.
 *
 * Cast (the requirements' letters):
 * - **A** — a newcomer through char-gen: the lounge, Dave's Bar, Market
 *   Street (on Dave's ticket), the board's runs, the floor.
 * - **B** — a second account (a funded account at the testbed bank): posts
 *   the runs; **B2** — an alt on B's own account, which completes one.
 * - **P** — the Post's moderator (a private seat: Play, never Make).
 * - **C** — a constable of the Constabulary (a B.1 seat: Make, pledged).
 * - **X** — the person reported; **R** — the reporter.
 * - **O** — the owner's Compact character: the founder (the Prime Minister),
 *   linked to Twitch and to GitLab by the git author email of the lounge's
 *   rows (`test-login linked.gitlab` — the OAuth staged, W6-12).
 * - **U** — an account linking a git email nobody had linked (step 13).
 * - the floor's members — staged Make (`stageStanding`), steps 16–19.
 *
 * ⚠ **Deviations from the requirements' wording, recorded:**
 * - *"Dave's run"* (steps 4–7) is a run B posts on the testbed's board: the
 *   bar's own restock gig is posted by an NPC keeper and the merchant's
 *   purchase rides it (eternal-city's step 10) — Schedule C's rule is the
 *   same (two accounts), and the drive needs B2 on the poster's account.
 * - `config set labor.bucketSeconds 300` is the transcript's; the shipped
 *   verb is `config <key> <value>` (`config set …` is a shape error).
 *
 * Staged, and only these: the world clock (Dave's hours; a claim's expiry
 * dial, `testharness setting`), the moderation clock (`testharness
 * sanction-clock`), the week's close (`testharness bucket-roll`,
 * `close-week`), one path's git shares (`POST /auth/test-shares`), the
 * floor's roll (`stageStanding`) and its conviction window, the bar's stock
 * (a keg and a bag of coffee, handed to the PM and set on the back-bar), and
 * `restartWorld()`.
 *
 * ⚠ Every checkpoint asserts the SENTENCE (B2), never only "not refused".
 * ⚠ `.dirty.`: the week closes ONCE per database (a `close` line is never
 * written twice) — `reset:db` before every full run.
 *
 * Run: `pnpm --filter @saxonberg/server reset:db`, then
 * `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/standing-make-play.dirty.wire.test.ts` (from packages/wire).
 */

import { existsSync } from 'node:fs';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  advanceToHour,
  advanceWorldClock,
  restartWorld,
  tire,
  nourishCast,
  hand,
  fundedAccount,
  stageStanding,
  APPROACH,
  EXITS,
  NOTEBOOK,
  BANK,
  PLAZA,
  SERVER_URL,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'closes the standing week (once per database), writes standing lines, pledges and delegations, appoints seats, ' +
  'files a bill, moves the moderation clock, and restarts the world';

declareFile({
  file: 'standing-make-play.dirty.wire.test.ts',
  packs: [
    'platform',
    'compact-law',
    'morality-commons',
    'panterasbox-lounge',
    'eternal-city',
    'saxonberg',
    'tpa',
    'test-fixtures',
    'trade-hospitality',
    'trade-brewing',
  ],
  dirtyReason: DIRTY_REASON,
});

// ── where ──────────────────────────────────────────────────────────────────

const BAR = '/world/lounge/place/bar';
const POST = '/world/saxonberg/post/place/post';
const WATCH_HOUSE = '/world/saxonberg/watch-house/place/watch-house';
const POST_HOUSE = '/world/saxonberg/post/idea/saxonberg-post';
const CONSTABULARY = '/compact/executive/organization/constabulary';
/** The owner's Twitch login (the studio's), so the one list holds Twitch beside GitLab. */
const OWNER_TWITCH = 'Bobalu_Smallberries';
/** The git author email of the lounge's rows (`git log --format=%ae`). */
const OWNER_GIT_EMAIL = 'bobalu@panterasbox.com';

const RUN = String(Date.now() % 1_000_000);
/** A git identity nobody has linked (step 13). */
const UNLINKED_EMAIL = `unlinked-${RUN}@example.com`;

// ── reading ────────────────────────────────────────────────────────────────

const esc = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Plain, one-spaced text, as a person reads it (MML escapes decoded). */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,;:!?)])/g, '$1')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');

/** One line, all whitespace folded. */
const flat = (t: string): string => t.replace(/\s+/g, ' ').trim();

/** Run a line and return everything it said (and a moment after). */
async function say(s: Session, line: string, ms = 700): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()}\n${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Whatever reached `s` unasked since its last drain, plus `ms` more. */
async function heard(s: Session, ms = 1_500): Promise<string> {
  return squash(await s.listen(ms, { sinceDrain: true }));
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** The entry number an act's answer gives (`Entry 12: …`). */
function entryOf(text: string): number {
  const n = /Entry (\d+):/.exec(text)?.[1];
  if (!n) throw new Error(`no entry number in: ${text}`);
  return Number(n);
}

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[standing drive] ${line}`);
};

/** The Play figure on bare `standing`. */
function playUnits(standing: string): number {
  const m = /^Play +\w+ +(\d+(?:\.\d+)?)/m.exec(standing);
  if (!m) throw new Error(`no Play line in: ${standing}`);
  return Number(m[1]);
}
/** The debt on bare `standing`'s Play line (0 when none). */
function debtOf(standing: string): number {
  return Number(/^Play .*debt (\d+(?:\.\d+)?)/m.exec(standing)?.[1] ?? '0');
}
/** What step 6 left owing. */
let debtAfter6 = 0;
/** The Make figure on bare `standing`. */
function makeUnits(standing: string): number {
  const m = /^Make +\w+ +([\d,]+(?:\.\d+)?)/m.exec(standing);
  if (!m) throw new Error(`no Make line in: ${standing}`);
  return Number(m[1]!.replace(/,/g, ''));
}

/** `standing pledges`' outstanding figure for one body. */
function pledged(book: string, body: 'moderation' | 'executive'): number {
  const m = new RegExp(`^\\s*${body} +([\\d,]+)`, 'm').exec(book);
  if (!m) throw new Error(`no ${body} row in: ${book}`);
  return Number(m[1]!.replace(/,/g, ''));
}

// ── who ────────────────────────────────────────────────────────────────────

const open = new Map<string, Session>();
/** A character's name (letters): a newcomer's chosen name, else its handle. */
const names = new Map<string, string>();
const nameOf = (s: Session): string => names.get(s.handle) ?? s.handle;

/** Open (or re-open, which re-homes) `handle` at `place`. */
async function at(handle: string, place: string, opts: Record<string, unknown> = {}): Promise<Session> {
  open.get(handle)?.close();
  const s = await Session.open(handle, { startLocation: place, ...opts });
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/** A name of letters unique to this run. */
function freshName(prefix: string): string {
  const letters = (n: number): string => Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join('');
  const raw = `${prefix}${letters(5)}`;
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

/** A new player through char-gen, landing in the lounge (the world's default). */
async function newcomer(prefix: string): Promise<Session> {
  const handle = uniqueHandle(prefix);
  const name = freshName(prefix.replace(/[^a-z]/gi, '').slice(0, 3));
  names.set(handle, name);
  const s = await Session.embody(handle, { name });
  open.set(handle, s);
  await s.drainProse();
  return s;
}

/** The founder — the Prime Minister and O, linked to Twitch and GitLab — re-homed to `place`. */
async function founderAt(place: string, extra: Record<string, unknown> = {}): Promise<Session> {
  return at('founder', place, {
    linked: { twitch: OWNER_TWITCH, gitlab: OWNER_GIT_EMAIL },
    wizard: true,
    committees: ['/world/lounge', '/world/testbed'],
    // Ten years a member: the jury pool is account tenure (step 10 decides a case).
    accountAgeS: 10 * 365 * 86_400,
    ...extra,
  });
}

async function walk(s: Session, ...ways: string[]): Promise<void> {
  for (const way of ways) {
    const { r, text } = await say(s, `go ${way}`, 300);
    expect(r.status, `go ${way}: ${text}`).toBe('ok');
  }
}

async function rested(...who: string[]): Promise<void> {
  for (const n of who) {
    await tire(n, 0);
    await nourishCast(n);
  }
}

/** Answer the dialogue wheel with the first line matching `want`. */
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
  const here = /Here: (.*?)(?:── |$)/s.exec(flat(look))?.[1] ?? '';
  const m = /(?:^|, |and )(?:an? )?([^,]*?), behind the bar/.exec(here);
  const words = (m?.[1] ?? '').trim().split(/\s+/);
  return words[words.length - 1] ?? '';
}

/** Dave takes `s` on as a runner and hands them his house's ticket to Market Street. */
async function davesTicket(s: Session): Promise<void> {
  const before = (await say(s, 'look')).text;
  const word = bartenderWord(before);
  expect(word, `a bartender is behind the bar: ${before}`).not.toBe('');
  expect((await say(s, `talk ${word}`)).r.status).toBe('ok');
  await choose(s, /Looking for work\?/);
  // Dave takes his time coming out of the back: listen until he does (≤ 40 s).
  let fetched = '';
  for (let i = 0; i < 10 && !/Dave comes out from the back\./.test(fetched); i++) fetched += `\n${squash(await s.listen(4_000))}`;
  expect(fetched, fetched).toMatch(/Dave comes out from the back\./);
  expect((await say(s, 'talk dave')).r.status).toBe('ok');
  await choose(s, /Looking for work\?/);
  // His answer too comes when he gets to it: listen until he hands it over (≤ 60 s).
  let handed = '';
  for (let i = 0; i < 15 && !handed.includes("On the house. Don't get lost."); i++) {
    handed += ` ${squash(await s.listen(4_000, { sinceDrain: true }))}`;
  }
  expect(handed, handed).toContain("On the house. Don't get lost.");
}

/** The guild's ad's answers (hiring's § 25c order). */
const GUILD_ANSWERS = ['constable, the Post', 'a forum, a year', 'to keep it usable', 'ask each what happened', 'no', 'yes', ''] as const;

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

/** Join the Moderators' Guild through its ad; the founder (the guild master) admits them where they stand. */
async function joinGuild(s: Session, where: string): Promise<void> {
  const ads = (await say(s, 'job ads')).text;
  const n = /(\d+) Moderators' Guild — by the Moderators' Guild/.exec(ads)?.[1];
  expect(n, ads).toBeDefined();
  const applied = await applyWith(s, `job apply ${n}`, GUILD_ANSWERS);
  expect(applied.text, applied.text).toMatch(/Your application \d+ to the Moderators' Guild is filed\./);
  const founder = await founderAt(where);
  expectOk(await s.cmd('introduce'));
  const admitted = await say(founder, `house appoint ${nameOf(s)} to member at moderators`);
  expect(admitted.text, admitted.text).toMatch(new RegExp(`${esc(nameOf(s))} is now a member of the Moderators' Guild\\.`, 'i'));
}

/** The founder appoints `s` (standing with them) to `seat` at `house`. */
async function appoint(s: Session, seat: string, house: string, where: string, said: RegExp): Promise<void> {
  const founder = await founderAt(where);
  expectOk(await s.cmd('introduce'));
  const appointed = await say(founder, `house appoint ${nameOf(s)} to ${seat} at ${house}`);
  expect(appointed.text, appointed.text).toMatch(said);
}

/** The gig ids on the board where `s` stands. */
async function boardIds(s: Session): Promise<Set<string>> {
  return new Set([...(await s.prose('job')).matchAll(/\[(\d+)\]/g)].map((m) => m[1]!));
}

/** B posts a run on the testbed's board: deliver THIS notebook to the approach, for 3. */
async function postRun(poster: Session): Promise<{ id: string; book: string }> {
  const book = await hand(poster, NOTEBOOK);
  const before = await boardIds(poster);
  const posted = await say(poster, `job post deliver #${book} to ${APPROACH} for 3`);
  expectOk(posted.r);
  const mine = [...(await boardIds(poster))].filter((id) => !before.has(id));
  expect(mine.length, `exactly one new gig: ${posted.text}`).toBe(1);
  expectOk(await poster.cmd(`drop #${book}`));
  return { id: mine[0]!, book };
}

/** `s` claims run `id`, carries the notebook to the approach and back, and completes it. */
async function runIt(s: Session, run: { id: string; book: string }): Promise<string> {
  expectOk(await s.cmd(`job claim ${run.id}`));
  expectOk(await s.cmd(`get #${run.book}`));
  expectOk(await s.cmd(EXITS.plaza.approach));
  expectOk(await s.cmd(`drop #${run.book}`));
  expectOk(await s.cmd('job fulfill'));
  expectOk(await s.cmd(EXITS.approach.plaza));
  const done = await say(s, `job complete ${run.id}`, 1_500);
  expectOk(done.r);
  return done.text;
}

/** The ledger's Play lines, newest first. */
async function playLedger(s: Session): Promise<string> {
  // The matcher reads off the act's path: give it a beat.
  await s.listen(600).catch(() => '');
  return (await say(s, 'standing --ledger --chamber play')).text;
}

/** POST a test-only route; the body's JSON. */
async function post(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${route} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

/** Write a document the way a person does (the CMS's document write). */
async function writeDocument(s: Session, path: string, data: Record<string, unknown>): Promise<void> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=document&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path, body: JSON.stringify(data), version: version ?? 'new' }),
  });
  expect(res.status, `write ${path}: ${await res.clone().text()}`).toBe(200);
}

/** The CMS's read of a document: its JSON body. */
async function readDocument(s: Session, path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/api/cms/read?backend=document&path=${encodeURIComponent(path)}`, {
    headers: { cookie: s.cookie },
  });
  const read = (await res.json()) as { content?: string; body?: string };
  return JSON.parse(read.content ?? read.body ?? '{}') as Record<string, unknown>;
}

/** A Help line `speaker` says, and the gutter number it carries on `reader`'s screen. */
async function helpLine(speaker: Session, reader: Session, words: string): Promise<number> {
  reader.clearCaptures();
  expectOk(await speaker.cmd(`chat help ${words}`));
  await reader.listen(1_200).catch(() => '');
  const seen = reader.framesOf('speech.channel').find((f) => String(f.body ?? '').includes(words));
  const gutter = seen?.meta?.frameId;
  expect(gutter, `the line has a gutter number on ${reader.handle}'s screen`).toBeTypeOf('number');
  return gutter as number;
}

/** R reports the line: its report number. */
async function report(reporter: Session, gutter: number): Promise<number> {
  const filed = await say(reporter, `conduct report --msg ${gutter} --rule 2 --note "standing drive"`);
  expect(filed.text, filed.text).toMatch(/Your report is filed \(entry (\d+)\)\. Thank you\./);
  return Number(/entry (\d+)/.exec(filed.text)![1]);
}

// ── the cast ───────────────────────────────────────────────────────────────

let a: Session;
let b: Session;
let p: Session;
let c: Session;
let x: Session;
let rr: Session;
let o: Session;
let u: Session;
const bHandle = uniqueHandle('smp-b');
const uHandle = uniqueHandle('smp-u');
/** A's Play line refs (step 20 reads one from B). */
let aPlayRef = '';
/** Step 9/10's acts. */
let liftedEntry = 0;
/** The bill steps 16–19 count. */
let bill = '';
/** Step 19's count block. */
let lastCount = '';
/** What steps 1–21 left, for step 22. */
const before: Record<string, string> = {};

beforeAll(async () => {
  // Make's draw credits git authors from a generated, uncommitted file; with
  // none, steps 12, 14 and 17 find an author with no Make at all.
  expect(
    existsSync(new URL('../../server/.generated/authorship.json', import.meta.url)),
    'this worktree has no authorship projection — run `pnpm gen:authorship` first (about six minutes)',
  ).toBe(true);
  // The PM's seat back with its holder, whoever a dirty world left in it.
  o = await founderAt(BAR, { vacate: ['prime-minister'] });
  await o.cmd('testharness sanction-clock clear');
}, 300_000);

afterAll(async () => {
  for (const [s, house] of [
    [p, 'saxonberg-post'],
    [c, 'constabulary'],
    [p, 'moderators'],
    [c, 'moderators'],
  ] as const) {
    if (s?.isOpen()) await s.cmd(`job quit ${house}`).catch(() => undefined);
  }
  const f = open.get('founder');
  if (f?.isOpen()) {
    await f.cmd('testharness sanction-clock clear').catch(() => undefined);
    await f.cmd('testharness setting contract.claimExpiryGameHours 48').catch(() => undefined);
    await f.cmd('testharness setting conviction.buildPeriodSeconds 604800').catch(() => undefined);
  }
  for (const s of open.values()) if (s.isOpen()) s.close();
  console.log(`\n── standing-make-play drive record ──\n${record.join('\n')}\n`);
}, 300_000);

suite('standing — Make and Play: the blocking drive', () => {
  it('step 1 [instant · player] — A arrives: `look` reads The Pantera\'s Box Lounge (lit); `standing` shows Play 10 by membership, on A\'s Compact character', async () => {
    a = await newcomer('smp-a');
    const look = (await say(a, 'look')).text;
    note(`1 look: ${flat(look).slice(0, 120)}`);
    // The name as the requirements give it: no article (AC 12).
    expect(look, look).toMatch(/^The Pantera's Box Lounge$/m);
    expect(look, look).not.toMatch(/the The|The The/);
    expect(look, 'the lounge is lit').not.toMatch(/too dark|pitch black|can't see/i);
    const standing = (await say(a, 'standing')).text;
    note(`1 standing: ${flat(standing)}`);
    expect(standing, standing).toMatch(/^Play +emerging +10 +— you hold 10 by membership\.$/m);
    expect(standing, standing).toMatch(/^Make +dormant +0$/m);
    expect(standing, standing).toMatch(/^Fund +dormant +0$/m);
    expect(standing, standing).toContain(`These are shown on ${nameOf(a)}, your Compact character.`);
  }, 300_000);

  it("step 2 [instant · player] — A walks into Dave's Bar: *You've found Dave's Bar.* once; out and in again — nothing", async () => {
    const first = await say(a, 'go north', 1_200);
    note(`2 first walk: ${flat(first.text).slice(-160)}`);
    expectOk(first.r);
    expect(first.text, 'the bar is lit').toMatch(/^Dave's Bar$/m);
    expect((first.text.match(/You've found Dave's Bar\./g) ?? []).length, first.text).toBe(1);
    const standing = (await say(a, 'standing')).text;
    expect(standing, standing).toMatch(/^Play +emerging +12 +— you hold 10 by membership, and 2 from where you've been\.$/m);
    await walk(a, 'south');
    const again = await say(a, 'go north', 1_200);
    expectOk(again.r);
    expect(again.text, again.text).not.toMatch(/You've found/);
    expect(playUnits((await say(a, 'standing')).text)).toBe(12);
  }, 180_000);

  it('step 3 [instant · player] — A reaches Market Street on Dave\'s ticket: its milestone; `standing --ledger --chamber play` shows three lines', async () => {
    await advanceToHour(15);
    await rested(nameOf(a), 'founder');
    await davesTicket(a);
    await walk(a, 'south');
    const rode = await say(a, 'teleport market', 1_200);
    expectOk(rode.r);
    const out = await say(a, 'go out', 1_200);
    expectOk(out.r);
    const told = `${rode.text}\n${out.text}`;
    note(`3 arrival: ${flat(told).slice(-200)}`);
    expect((told.match(/You've found Market Street\./g) ?? []).length, told).toBe(1);
    const ledger = await playLedger(a);
    note(`3 ledger: ${flat(ledger)}`);
    const rows = ledger.split('\n').filter((l) => /^#p-\d+/.test(l.trim()));
    expect(rows.length, ledger).toBe(3);
    expect(rows[0], ledger).toMatch(/^#p-\d+ +\d\d-\d\d +Market Street found +\+3 +Standing Act — first walked into Market Street$/);
    expect(rows[1], ledger).toMatch(/^#p-\d+ +\d\d-\d\d +Dave's Bar found +\+2 +Standing Act — first walked into Dave's Bar$/);
    expect(rows[2], ledger).toMatch(/^#p-\d+ +\d\d-\d\d +membership +\+10 +Standing Act — first arrival · never fades$/);
    aPlayRef = /^(#p-\d+)/.exec(rows[1]!.trim())![1]!;
    expect(playUnits((await say(a, 'standing')).text)).toBe(15);
  }, 600_000);

  it('step 4 [short · player] — A claims and completes a run B posted: a *the Word Kept* line, nothing announced', async () => {
    await fundedAccount(bHandle, 100, 'standing drive: the runs');
    b = await at(bHandle, PLAZA, { characters: 2, character: 0 });
    // A runner is paid into an account: A opens one at the testbed bank, as a player does.
    a = await at(a.handle, BANK);
    expect((await say(a, 'bank open')).text).toMatch(/account/i);
    a = await at(a.handle, PLAZA);
    const run = await postRun(b);
    const done = await runIt(a, run);
    note(`4 complete: ${flat(done)}`);
    // ⭐ Nothing announced (AC 10): no standing word in what completing said.
    expect(done, done).not.toMatch(/standing|Play|Word Kept|kept your word/i);
    const ledger = await playLedger(a);
    note(`4 ledger: ${flat(ledger)}`);
    expect(ledger, ledger).toMatch(/^#p-\d+ +week of \d\d-\d\d +the Word Kept +\+3 +Schedule C\.3 · 1 match$/m);
    expect(playUnits((await say(a, 'standing')).text)).toBe(18);
  }, 300_000);

  it('step 5 [short · player] — B2, an alt on B\'s account, completes a run B posted: it pays nothing (one account)', async () => {
    const run = await postRun(b);
    b.close();
    let b2 = await at(bHandle, BANK, { characters: 2, character: 1 });
    expect((await say(b2, 'bank open')).text).toMatch(/account/i);
    b2 = await at(bHandle, PLAZA, { characters: 2, character: 1 });
    // Standing is the account's, shown on its Compact character (B), never on an alt.
    const alt = (await say(b2, 'standing')).text;
    expect(alt, alt).toContain(`These are shown on ${bHandle}, your Compact character.`);
    expect(alt, alt).not.toMatch(/^Play /m);
    const done = await runIt(b2, run);
    note(`5 complete: ${flat(done)}`);
    b2.close();
    b = await at(bHandle, PLAZA, { characters: 2, character: 0 });
    const ledger = await playLedger(b);
    note(`5 B's play: ${flat(ledger)}`);
    expect(ledger, ledger).not.toMatch(/the Word Kept/);
    expect(playUnits((await say(b, 'standing')).text)).toBe(10);
  }, 300_000);

  it('step 6 [short · player] — A abandons a claimed run: the debt said once; A keeps another word — the debt is paid first', async () => {
    const run = await postRun(b);
    expectOk(await a.cmd(`job claim ${run.id}`));
    const abandoned = await say(a, `job abandon ${run.id}`, 1_500);
    expectOk(abandoned.r);
    const said = `${abandoned.text}\n${await heard(a, 1_500)}`;
    note(`6 abandon: ${flat(said)}`);
    const debtLine = new RegExp(`You broke your word to ${esc(nameOf(b))}\\. Your Play standing carries a debt of 3; what you earn next pays it first\\.`);
    expect(said, said).toMatch(debtLine);
    expect((said.match(/You broke your word/g) ?? []).length, said).toBe(1);
    const standing = (await say(a, 'standing')).text;
    note(`6 standing: ${flat(standing)}`);
    expect(standing, standing).toMatch(/^Play +\w+ +18 +debt 3 — clears as you earn, or fades on its own\.$/m);
    // Said once: the next reads say nothing of it.
    expect(await heard(a, 800)).not.toMatch(/broke your word/);
    // Another kept word: what it earns pays the debt first — Play does not rise
    // while the debt shrinks. (A second word kept to the same poster in the week
    // earns the trope's repetition factor, not the full 3 — D18's `amount × factor`.)
    const kept = await postRun(b);
    const done = await runIt(a, kept);
    expect(done, done).not.toMatch(/broke your word|debt/i);
    const after = (await say(a, 'standing')).text;
    note(`6 after: ${flat(after)}`);
    expect(playUnits(after), after).toBe(18);
    debtAfter6 = debtOf(after);
    expect(debtAfter6, after).toBeLessThan(3);
    expect(debtAfter6, after).toBeLessThan(debtOf(standing));
  }, 300_000);

  it('step 7 [short · staged] — A\'s next claim runs past its deadline: it lapses — no breach, no debt; a message from who posted it, counted at the next sign-in', async () => {
    const run = await postRun(b);
    const f = open.get('founder')!;
    expectOk(await f.cmd('testharness setting contract.claimExpiryGameHours 1'));
    expectOk(await a.cmd(`job claim ${run.id}`));
    const handle = a.handle;
    a.close();
    await advanceWorldClock('2 hours');
    // The lapse is found on a touch (`expireStale`): the poster reads the board.
    // ⚠ After a jump the world is busy bringing places current: a long reply window.
    // B is rested first (a body asleep reads no board), and the read must have worked.
    await rested(nameOf(b));
    const read = await b.cmd('job', { timeoutMs: 240_000 });
    const board = squash(await read.said());
    note(`7 board (A's claim was [${run.id}]): ${read.status} · ${flat(board).slice(0, 240)}`);
    expect(read.status, board).toBe('ok');
    // The claim lapsed: A's own run is back on the board, unclaimed.
    expect(board, `[${run.id}] is open again: ${board}`).toMatch(new RegExp(`\\[${run.id}\\][^\\[]*unclaimed`));
    expectOk(await f.cmd('testharness setting contract.claimExpiryGameHours 48'));
    a = await Session.open(handle, { startLocation: PLAZA });
    open.set(handle, a);
    const lapsed = new RegExp(`The run for ${esc(nameOf(b))} lapsed while you were away; the escrow went back to (?:them|him|her)\\. No harm done\\.`);
    const counted = /\d+ new notifications? on your (?:phone|line): .*Messages \d+/;
    // ⚠ The screen is the last thing an entry says, behind several reads, and
    // the world is busy after the jump: `arrival()` keeps only what came
    // before the socket's first quiet, so this reads the whole entry, then listens.
    let arrival = squash(a.entered());
    for (let i = 0; i < 30 && !counted.test(arrival); i++) {
      arrival = squash(`${arrival} ${await a.listen(2_000, { sinceDrain: true })}`);
    }
    note(`7 sign-in: ${flat(arrival).slice(-240)}`);
    expect(arrival, arrival).toMatch(counted);
    const inbox = (await say(a, 'messages')).text;
    expect(inbox, inbox).toMatch(lapsed);
    const standing = (await say(a, 'standing')).text;
    // No new debt: what step 6 left (fading), never more.
    expect(debtOf(standing), standing).toBeLessThanOrEqual(debtAfter6);
    expect(playUnits(standing), standing).toBe(18);
    expect(arrival, 'no broken word told').not.toMatch(/broke your word/i);
  }, 300_000);

  it('step 8 [instant · staged] — P resolves a Help report from the Post\'s seat: a *Keeping the Peace* line; no Make, no pledge', async () => {
    p = await newcomer('smp-p');
    p = await at(p.handle, POST);
    await joinGuild(p, POST);
    await appoint(p, 'moderator', POST_HOUSE, POST, new RegExp(`${esc(nameOf(p))} is now moderator at the Saxonberg Post\\.`, 'i'));
    x = await at(uniqueHandle('smp-x'), PLAZA, { accountAgeS: 86_400 });
    rr = await at(uniqueHandle('smp-r'), PLAZA, { accountAgeS: 86_400 });
    for (const s of [x, rr, p]) await s.cmd('chat join help');
    const f = open.get('founder')!;
    const book0 = (await say(f, 'standing pledges')).text;
    const gutter = await helpLine(x, rr, `a rude line for the post ${RUN}`);
    const n = await report(rr, gutter);
    const dismissed = await say(p, `mod dismiss ${n}`, 1_200);
    note(`8 dismiss: ${flat(dismissed.text)}`);
    expectOk(dismissed.r);
    const ledger = await playLedger(p);
    note(`8 P's play: ${flat(ledger)}`);
    expect(ledger, ledger).toMatch(/^#p-\d+ +week of \d\d-\d\d +Keeping the Peace +\+3 +Schedule C\.7 · 1 match$/m);
    const standing = (await say(p, 'standing')).text;
    expect(standing, standing).toMatch(/^Make +dormant +0$/m);
    const book1 = (await say(f, 'standing pledges')).text;
    expect(pledged(book1, 'moderation'), `${book0}\n→\n${book1}`).toBe(pledged(book0, 'moderation'));
  }, 600_000);

  it('step 9 [staged] — C resolves a report with a hold: a pledge in `standing pledges`; the hold ends unchallenged — minted, on the award log', async () => {
    c = await newcomer('smp-c');
    c = await at(c.handle, WATCH_HOUSE);
    await joinGuild(c, WATCH_HOUSE);
    await appoint(c, 'constable', CONSTABULARY, WATCH_HOUSE, new RegExp(`${esc(nameOf(c))} is now constable at the Constabulary\\.`, 'i'));
    await c.cmd('chat join help');
    const f = open.get('founder')!;
    const book0 = (await say(f, 'standing pledges')).text;
    const gutter = await helpLine(x, rr, `another rude line ${RUN}`);
    const n = await report(rr, gutter);
    const held = await say(c, `mod mute --report ${n} --for 10m --rule 2`, 1_000);
    note(`9 hold: ${flat(held.text)}`);
    expectOk(held.r);
    const book1 = (await say(c, 'standing pledges')).text;
    note(`9 book: ${flat(book1)}`);
    expect(pledged(book1, 'moderation'), book1).toBe(pledged(book0, 'moderation') + 20);
    expect(book1, book1).toMatch(/^\s*moderation +[\d,]+ +\d+ resolutions? awaiting (?:their cases or holds|its case or hold)$/m);
    expect(makeUnits((await say(c, 'standing')).text)).toBe(0);
    // The hold ends unchallenged (the moderation clock past its end).
    expect((await say(f, 'testharness sanction-clock 11m')).text).toMatch(/runs 11m ahead/);
    const book2 = (await say(c, 'standing pledges')).text;
    expect(pledged(book2, 'moderation'), book2).toBe(pledged(book0, 'moderation'));
    const ledger = (await say(c, 'standing --ledger --chamber make')).text;
    note(`9 C's make: ${flat(ledger)}`);
    expect(ledger, ledger).toMatch(/^#m-\d+ +week of \d\d-\d\d +moderation pay +\+20 +Standing Act Sched\. B\.1 · 1 report resolved and standing$/m);
    const log = (await say(rr, 'standing awards')).text;
    note(`9 award log: ${flat(log)}`);
    expect(log, log).toMatch(new RegExp(`^\\s*moderation pay +${esc(nameOf(c))} +20 +1 report · Standing Act Sched\\. B\\.1$`, 'm'));
  }, 600_000);

  it('step 10 [staged] — C\'s next hold is contested and lifted: its pledge is released, nothing minted', async () => {
    const book0 = (await say(c, 'standing pledges')).text;
    const make0 = makeUnits((await say(c, 'standing')).text);
    const gutter = await helpLine(x, rr, `a third rude line ${RUN}`);
    const n = await report(rr, gutter);
    const held = await say(c, `mod mute --report ${n} --for 1h --rule 2`, 1_000);
    expectOk(held.r);
    liftedEntry = entryOf(held.text);
    expect(pledged((await say(c, 'standing pledges')).text, 'moderation')).toBe(pledged(book0, 'moderation') + 20);
    const contested = await say(x, `court contest --entry ${liftedEntry} it was a joke between friends`);
    note(`10 contest: ${flat(contested.text)}`);
    expectOk(contested.r);
    const caseN = /case (\d+)/i.exec(contested.text)?.[1];
    expect(caseN, contested.text).toBeDefined();
    // Contested, it is the court's: the jury pool lifts it (no seat decides a challenge to its own act).
    const f = await founderAt(PLAZA);
    const lifted = await say(f, `court decide ${caseN} lift`, 1_200);
    note(`10 lift: ${flat(lifted.text)}`);
    expectOk(lifted.r);
    expect(lifted.text, lifted.text).toMatch(new RegExp(`case ${caseN}`, 'i'));
    expect(lifted.text, lifted.text).toMatch(/lift/i);
    const book1 = (await say(c, 'standing pledges')).text;
    note(`10 book: ${flat(book1)}`);
    expect(pledged(book1, 'moderation'), book1).toBe(pledged(book0, 'moderation'));
    expect(makeUnits((await say(c, 'standing')).text)).toBe(make0);
    const ledger = (await say(c, 'standing --ledger --chamber make')).text;
    expect((ledger.match(/moderation pay/g) ?? []).length, ledger).toBe(1);
  }, 300_000);

  it('step 11 [instant · player] — the PM awards A 50 — pledged; an award past the ceiling is refused with what is left', async () => {
    const f = await founderAt(BAR);
    expectOk(await a.cmd('introduce'));
    const book0 = (await say(f, 'standing pledges')).text;
    const out0 = pledged(book0, 'executive');
    const awarded = await say(f, `standing award make ${nameOf(a)} 50 surveyed the harbor`);
    note(`11 award: ${flat(awarded.text)}`);
    expect(awarded.text, awarded.text).toMatch(new RegExp(`Awarded: 50\\.00 units of Make standing to ${esc(nameOf(a))} \\(#m-\\d+\\) — surveyed the harbor\\.`));
    const book1 = (await say(f, 'standing pledges')).text;
    note(`11 book: ${flat(book1)}`);
    expect(pledged(book1, 'executive')).toBe(out0 + 50);
    expect(book1, book1).toMatch(new RegExp(`^\\s*executive +${(out0 + 50).toLocaleString('en-US')} +of a 2,000 ceiling — \\d+ merit awards? vesting at the week's close$`, 'm'));
    // Pledged, not minted: A's Make is still 0.
    expect(makeUnits((await say(a, 'standing')).text)).toBe(0);
    const left = 2000 - (out0 + 50);
    const refused = await say(f, `standing award make ${nameOf(a)} 2000 the survey`);
    note(`11 refused: ${flat(refused.text)}`);
    expectRefused(refused.r);
    expect(refused.text, refused.text).toContain(
      `That would take the executive's pledges past its ceiling (2,000; ${(out0 + 50).toLocaleString('en-US')} outstanding). Award ${left.toLocaleString('en-US')} or less.`,
    );
  }, 180_000);

  it('step 12 [staged] — players spend buckets in the bar and lounge; a wizard closes the week: O\'s two draw lines; the merit award mints; the receipts split content by path and code by clause, provisional, no player named', async () => {
    const f = open.get('founder')!;
    // Step 13's stage first: one path the players touch, authored by a git identity nobody has linked.
    await post('/auth/test-shares', { path: PLAZA, shares: [{ holder: `git:${UNLINKED_EMAIL}`, weight: 1 }] });
    // The bar's stock, set on the back-bar by the PM (a staged delivery).
    await hand(f, '/world/eternal-city/merchant/thing/keg/ale-keg');
    await hand(f, '/world/eternal-city/grocer/thing/coffee');
    expectOk(await f.cmd('put keg on back-bar'));
    expectOk(await f.cmd('put coffee on back-bar'));
    // A and B play in the bar and the lounge; a sale runs the Money Act's bound clause.
    a = await at(a.handle, BAR);
    b = await at(bHandle, BAR, { characters: 2, character: 0 });
    for (const s of [a, b]) {
      for (const line of ['look', 'menu', 'go south', 'look', 'go north']) await s.cmd(line);
    }
    expectOk(await b.cmd('order coffee'));
    a = await at(a.handle, PLAZA);
    await a.cmd('look');
    expect((await say(f, 'testharness bucket-roll')).r.status).toBe('ok');
    const closed = await say(f, 'testharness close-week', 1_500);
    note(`12 close: ${flat(closed.text)}`);
    expectOk(closed.r);
    // O's two draw lines.
    const ledger = (await say(f, 'standing --ledger --chamber make')).text;
    note(`12 O's make: ${flat(ledger)}`);
    const content = /^(#m-\d+) +week of \d\d-\d\d +draw as content author +\+[\d.]+ +Standing Act Sched\. A\.2$/m.exec(ledger);
    const code = /^(#m-\d+) +week of \d\d-\d\d +draw as developer +\+[\d.]+ +Standing Act Sched\. A\.3$/m.exec(ledger);
    expect(content, ledger).not.toBeNull();
    expect(code, ledger).not.toBeNull();
    // The merit award minted at the close.
    const aMake = (await say(a, 'standing --ledger --chamber make')).text;
    note(`12 A's make: ${flat(aMake)}`);
    expect(makeUnits((await say(a, 'standing')).text)).toBe(50);
    const log = (await say(a, 'standing awards')).text;
    note(`12 award log: ${flat(log)}`);
    expect(log, log).toMatch(new RegExp(`merit award +${esc(nameOf(a))} +50 +"surveyed the harbor" · the Prime Minister(?: \\(\\S+\\))? · Standing Act Sched\\. B\\.3`));
    // The content receipt: by path, provisional, credited from git, no player named.
    const rc = (await say(f, `standing receipt ${content![1]}`)).text;
    note(`12 content receipt: ${flat(rc)}`);
    expect(rc, rc).toMatch(/Draw as content author, week of \d\d-\d\d · provisional \(alpha meter\)/);
    // `=` when count × rate is the line, else `→` (a bucket's rate shared among its authors, W9-5).
    expect(rc, rc).toMatch(/[\d,]+ player-buckets? touched your content × 10 (?:=|→) [\d,.]+/);
    expect(rc, rc).toMatch(/^\s*Dave's Bar +[\d,]+/m);
    // A place standing now is named by itself — the lounge by the game's name (review, owner 12-17).
    expect(rc, rc).toMatch(/^\s*The Pantera's Box Lounge +[\d,]+/m);
    expect(rc, rc).toMatch(/Credited to \S+ as the author of record — from git/);
    expect(rc, rc).toMatch(/Decay: minted [\d,.]+ · worth [\d,.]+ now \(half-life 14 days\)\./);
    // The developer receipt: by clause, verified.
    const rd = (await say(f, `standing receipt ${code![1]}`)).text;
    note(`12 developer receipt: ${flat(rd)}`);
    expect(rd, rd).toMatch(/Draw as developer, week of \d\d-\d\d · provisional \(alpha meter\)/);
    expect(rd, rd).toMatch(/[\d,]+ player-buckets? ran a bound clause × 3 (?:=|→) [\d,.]+/);
    expect(rd, rd).toMatch(/Money Act 2\.1 .*verified/);
    for (const s of [a, b]) {
      expect(rc, `the receipt names no player (${nameOf(s)})`).not.toContain(nameOf(s));
      expect(rd, `the receipt names no player (${nameOf(s)})`).not.toContain(nameOf(s));
    }
  }, 600_000);

  it('step 13 [staged] — a path authored by an unlinked git identity: held for an unlinked author; `standing --held` shows it once that email links', async () => {
    u = await at(uHandle, PLAZA, { linked: { gitlab: UNLINKED_EMAIL } });
    const held = (await say(u, 'standing --held')).text;
    note(`13 held: ${flat(held)}`);
    expect(held, held).toMatch(/^#m-\d+ +week of \d\d-\d\d +draw as content author +held for an unlinked author$/m);
    await post('/auth/test-shares', { path: PLAZA, shares: [] });
  }, 180_000);

  it('step 14 [instant · staged] — O\'s GitLab link (the OAuth staged) shows beside Twitch in one list; O\'s git authorship credits O', async () => {
    const f = open.get('founder')!;
    const res = await fetch(`${SERVER_URL()}/auth/status`, { headers: { cookie: f.cookie } });
    const status = (await res.json()) as { links?: Array<{ provider?: string; handle?: string }> };
    note(`14 links: ${JSON.stringify(status.links)}`);
    const providers = (status.links ?? []).map((l) => l.provider);
    expect(providers, JSON.stringify(status)).toEqual(expect.arrayContaining(['gitlab', 'twitch']));
    expect((status.links ?? []).find((l) => l.provider === 'gitlab')?.handle).toBe(OWNER_GIT_EMAIL.split('@')[0]);
    // Credited: O's draw (step 12) names O as the author of record.
    const ledger = (await say(f, 'standing --ledger --chamber make')).text;
    const ref = /^(#m-\d+) +week of \d\d-\d\d +draw as content author/m.exec(ledger)![1]!;
    const rc = (await say(f, `standing receipt ${ref}`)).text;
    expect(rc, rc).toMatch(/Credited to founder as the author of record — from git/);
  }, 120_000);

  it('step 15 [instant · player] — `config labor.bucketSeconds 300` is refused, citing the provision; `standing terms play` shows Schedule C', async () => {
    const f = open.get('founder')!;
    const refused = await say(f, 'config labor.bucketSeconds 300');
    expect(reasonOf(refused.r), refused.text).toBe('set-by-law');
    expect(refused.text, refused.text).toContain('labor.bucketSeconds is set by law — the Standing Act, S.1. Amend the law to change it.');
    const terms = (await say(a, 'standing terms play')).text;
    expect(terms, terms).toContain('The Word Kept pays its promiser 3 each match, at most 15 a week. (Standing Act C.3)');
    expect(terms, terms).toContain('Keeping the Peace pays its resolver 3 each match, at most 15 a week. (Standing Act C.7)');
    expect(terms, terms).toContain('The Broken Promise records a debt of 3 against its promiser. (Standing Act C.8)');
  }, 120_000);

  // ── the floor ──────────────────────────────────────────────────────────
  /** Members staged for the Labor House roll: one with much standing, several at the head floor. */
  const big = uniqueHandle('smp-big');
  const smalls = [0, 1, 2].map((i) => uniqueHandle(`smp-h${i}`));
  const followers = [0, 1, 2, 3].map((i) => uniqueHandle(`smp-f${i}`));
  const members = new Map<string, Session>();

  /** The Labor House's count block on `bill <n>`. */
  async function laborBlock(s: Session): Promise<string> {
    // The command's own answer only — never the room's chatter heard meanwhile.
    await s.drainProse();
    const t = squash(await (await s.cmd(`bill ${bill}`)).said());
    const at = t.indexOf('Labor House (');
    return at < 0 ? t : t.slice(at);
  }

  it('step 16 [staged] — a Labor House vote: yea by standing, nay by head — fails, and says which', async () => {
    const f = open.get('founder')!;
    expectOk(await f.cmd('testharness setting conviction.buildPeriodSeconds 1'));
    for (const h of [big, ...smalls, ...followers]) members.set(h, await at(h, PLAZA));
    await stageStanding(big, 'labor', 1000);
    for (const h of smalls) await stageStanding(h, 'labor', 100);
    // The bill amends the Standing Act (A.2's rate), so a stake can be measured (step 17).
    const drafter = members.get(big)!;
    const drafted = await say(drafter, `bill draft "Content draw at twelve" --amends standing-act`);
    const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))/.exec(drafted.text);
    expect(m, drafted.text).not.toBeNull();
    const draft = await readDocument(drafter, m![1]!);
    const text = JSON.stringify(draft).replace(/"key":"standing\.make\.contentRate","value":10/, '"key":"standing.make.contentRate","value":12');
    expect(text, 'the draft carries A.2').not.toBe(JSON.stringify(draft));
    await writeDocument(drafter, m![1]!, JSON.parse(text) as Record<string, unknown>);
    const filed = await say(drafter, `bill file ${m![2]}`);
    bill = /Filed bill (\d+)/.exec(filed.text)?.[1] ?? '';
    expect(bill, filed.text).not.toBe('');
    expect((await say(members.get(smalls[0]!)!, `bill second ${bill}`)).text).toContain(`Seconded bill ${bill}.`);
    expect((await say(drafter, `bill support ${bill}`)).text).toContain(`You support bill ${bill}.`);
    for (const h of smalls) expect((await say(members.get(h)!, `bill oppose ${bill}`)).text).toContain(`You oppose bill ${bill}.`);
    const block = await laborBlock(drafter);
    note(`16 count: ${flat(block)}`);
    expect(block, block).toMatch(/Labor House \(Votes Act 4\.1 — by standing and by head\)/);
    const tests = /yea ([\d,.]+) · nay ([\d,.]+) by standing · (\d+)–(\d+) by head — fails by head/.exec(block);
    expect(tests, block).not.toBeNull();
    expect(Number(tests![1]!.replace(/,/g, ''))).toBeGreaterThan(Number(tests![2]!.replace(/,/g, '')));
    expect(Number(tests![3])).toBeLessThan(Number(tests![4]));
  }, 600_000);

  it('step 17 [instant · player] — O recuses in Labor: counted toward neither test, the stake shown', async () => {
    const f = open.get('founder')!;
    const drafter = members.get(big)!;
    const pre = flat(await laborBlock(drafter));
    expect((await say(f, `bill support ${bill}`)).text).toContain(`You support bill ${bill}.`);
    const withO = flat(await laborBlock(drafter));
    note(`17 with O: ${withO}`);
    const recused = await say(f, `bill recuse ${bill} labor`);
    note(`17 recuse: ${flat(recused.text)}`);
    expect(recused.text, recused.text).toMatch(
      new RegExp(`You recuse yourself from bill ${bill} in the Labor House \\(your measured stake: [1-9]\\d*%\\)\\.\\s*You keep your position in the Capital and Consumer Houses\\.`),
    );
    const block = flat(await laborBlock(drafter));
    note(`17 count: ${block}`);
    expect(block, block).toMatch(/recused: founder \(stake [1-9]\d*%\)/);
    // Counted toward neither test: O's support moved the count, the recusal took it back out.
    const tests = (t: string): string => /yea [\d,.]+ · nay [\d,.]+ by standing · \d+–\d+ by head/.exec(t)?.[0] ?? t;
    expect(tests(withO), `${pre}\n${withO}`).not.toBe(tests(pre));
    expect(tests(block), `${pre}\n${withO}\n${block}`).toBe(tests(pre));
  }, 180_000);

  it('step 18 [instant · player] — A delegates Labor to B: B supports, A\'s ballot follows; A opposes, A\'s own counts', async () => {
    await stageStanding(bHandle, 'labor', 150);
    expectOk(await a.cmd('introduce'));
    b = await at(bHandle, PLAZA, { characters: 2, character: 0 });
    expectOk(await b.cmd('introduce'));
    const delegated = await say(a, `bill delegate ${nameOf(b)} labor`);
    note(`18 delegate: ${flat(delegated.text)}`);
    expect(delegated.text, delegated.text).toContain(`In the Labor House, bills where you hold no position follow ${nameOf(b)}'s.`);
    expect((await say(b, `bill support ${bill}`)).text).toContain(`You support bill ${bill}.`);
    const follows = flat(await laborBlock(b));
    note(`18 follows: ${follows}`);
    expect(follows, follows).toMatch(new RegExp(`${esc(nameOf(b))} \\(yea\\) carries 1 delegation: ${esc(nameOf(a))}`));
    expect((await say(a, `bill oppose ${bill}`)).text).toContain(`You oppose bill ${bill}.`);
    const own = flat(await laborBlock(b));
    note(`18 own: ${own}`);
    expect(own, own).not.toMatch(new RegExp(`carries \\d+ delegations?: [^·]*${esc(nameOf(a))}`));
    expectOk(await a.cmd(`bill drop ${bill}`));
  }, 180_000);

  it('step 19 [staged] — a delegate past the 10% cap: every delegation scaled down evenly (the count; 19b, the line that says it)', async () => {
    // Four followers with standing enough that B would carry far past 10% of the house.
    for (const h of followers) await stageStanding(h, 'labor', 400);
    for (const h of followers) {
      const s = members.get(h)!;
      expectOk(await s.cmd('introduce'));
      expectOk(await b.cmd('introduce'));
      const r = await say(s, `bill delegate ${nameOf(b)} labor`);
      expect(r.text, r.text).toContain(`follow ${nameOf(b)}'s.`);
    }
    const block = flat(await laborBlock(b));
    note(`19 count: ${block}`);
    expect(block, block).toMatch(new RegExp(`${esc(nameOf(b))} \\(yea\\) carries ${followers.length + 1} delegations`));
    // Scaled: what B carries (A's 50 + four × 400) is cut to the house's 10%, so the yea
    // side is far short of the unscaled sum (1,000 + B's 150 + 1,650).
    const yea = Number(/yea ([\d,]+) · nay/.exec(block)![1]!.replace(/,/g, ''));
    expect(yea, block).toBeLessThan(1000 + 150 + 50 + followers.length * 400);
    expect(yea, block).toBeGreaterThan(1000 + 150);
    lastCount = block;
  }, 300_000);

  /**
   * The count line SAYS the cap (owner's words, 2026-12-17): *<B> carries
   * more than 10% of the house's standing, so each delegation <B> carries
   * counts at N%.* — the 10% is the law's cap, N the computed scale. Then
   * the delegation's own reads: `bill delegates` from both ends, an unknown
   * name refused, and `bill delegate --clear` (re-delegated after, so step
   * 22's count is unchanged).
   */
  it('step 19b [instant · player] — the count line says the cap; `bill delegates`, `--clear`, an unknown name', async () => {
    const capped = new RegExp(
      `${esc(nameOf(b))} carries more than 10% of the house's standing, so each delegation ${esc(nameOf(b))} carries counts at (\\d+)%\\.`,
    );
    const m = capped.exec(lastCount);
    expect(m, lastCount).not.toBeNull();
    const counts = Number(m![1]);
    expect(counts, lastCount).toBeGreaterThan(0);
    expect(counts, lastCount).toBeLessThan(100);
    // Each house line agrees with its count line: a test the count fails is said there too, never "not yet carried".
    const t = squash(await (await b.cmd(`bill ${bill}`)).said());
    const whole = flat(t);
    let saidFailed = 0;
    for (const house of ['Capital', 'Labor', 'Consumer']) {
      const houseLine = new RegExp(`^${house} House: [^\\n]*$`, 'm').exec(t)?.[0] ?? '';
      const block = new RegExp(`${house} House \\([^)]*\\) (.*?)(?= (?:Capital|Labor|Consumer) House \\(| Supporting:| Opposing:| Discussion:|$)`).exec(whole)?.[1] ?? '';
      const failed = / — fails by (standing|head)/.exec(block)?.[1];
      note(`19b ${house}: ${houseLine} | ${failed ?? 'passes'}`);
      if (failed !== undefined && /quorum met/.test(houseLine)) {
        expect(houseLine, t).toMatch(new RegExp(` · fails by ${failed}$`));
        saidFailed += 1;
      } else expect(houseLine, t).not.toMatch(/fails by/);
    }
    // ⚠ Not vacuous: this world has one house whose count fails a test (the Consumer House, by standing).
    expect(saidFailed, t).toBeGreaterThan(0);

    const f0 = members.get(followers[0]!)!;
    const mine = await say(f0, 'bill delegates');
    note(`19b f0 delegates: ${flat(mine.text)}`);
    expect(mine.text, mine.text).toContain(`You follow: ${nameOf(b)} (Labor House).`);
    const theirs = await say(b, 'bill delegates');
    note(`19b b delegates: ${flat(theirs.text)}`);
    expect(theirs.text, theirs.text).toMatch(new RegExp(`Following you: [^\\n]*${esc(nameOf(f0))}[^\\n]*\\(Labor House\\)\\.`));

    const nobody = await say(f0, 'bill delegate nobody-by-that-name labor');
    expectRefused(nobody.r);
    expect(nobody.text, nobody.text).toContain("No member called 'nobody-by-that-name' sits in the Labor House.");

    const cleared = await say(f0, 'bill delegate --clear labor');
    note(`19b clear: ${flat(cleared.text)}`);
    expect(cleared.text, cleared.text).toContain('You no longer follow anyone in the Labor House.');
    const none = await say(f0, 'bill delegates');
    expect(none.text, none.text).not.toContain('You follow:');
    // Back as it was, for step 22's restart.
    expectOk(await f0.cmd('introduce'));
    const again = await say(f0, `bill delegate ${nameOf(b)} labor`);
    expect(again.text, again.text).toContain(`follow ${nameOf(b)}'s.`);
    const back = flat(await laborBlock(b));
    expect(back, back).toMatch(new RegExp(`${esc(nameOf(b))} \\(yea\\) carries ${followers.length + 1} delegations`));
  }, 300_000);

  it('step 20 [instant · player] — B tries `standing receipt` on A\'s Play line: refused', async () => {
    const r = await say(b, `standing receipt ${aPlayRef}`);
    note(`20: ${flat(r.text)}`);
    expectRefused(r.r);
    expect(r.text, r.text).toContain("That line isn't yours, and Play lines are private.");
    // A opens it.
    const mine = (await say(a, `standing receipt ${aPlayRef}`)).text;
    expect(mine, mine).toMatch(/Dave's Bar found +\+2/);
  }, 120_000);

  it('step 21 [short · player] — prices: a pint at the bar is 3z, a coffee 1z; the bar offers a player no seat', async () => {
    b = await at(bHandle, BAR, { characters: 2, character: 0 });
    const look = (await say(b, 'look')).text;
    // No player seats at the bar (front-page D82; owner, 2026-12-25).
    expect(look, look).not.toContain('HELP WANTED — bartender');
    const pint = await say(b, 'order pint', 1_200);
    note(`21 pint: ${flat(pint.text)}`);
    expectOk(pint.r);
    expect(pint.text, pint.text).toMatch(/\(3 zorkmids\)|That's 3 zorkmids\./);
    const coffee = await say(b, 'order coffee', 1_200);
    note(`21 coffee: ${flat(coffee.text)}`);
    expectOk(coffee.r);
    expect(coffee.text, coffee.text).toMatch(/That's 1 zorkmid\.|\(1 zorkmid\)/);
    const ads = (await say(b, 'job ads')).text;
    expect(ads, ads).not.toMatch(/bartender — Dave's Bar/);
  }, 180_000);

  /** What a command answered, and nothing the room said meanwhile (an NPC's chatter). */
  async function reply(s: Session, line: string): Promise<string> {
    await s.drainProse();
    return squash(await (await s.cmd(line)).said());
  }

  it('step 22 [short · staged] — restart: every line, pledge, debt, delegation, milestone\'s once-ness and held credit come back; nothing re-announces', async () => {
    const f = open.get('founder')!;
    before.a = await reply(a, 'standing');
    before.aLedger = await reply(a, 'standing --ledger');
    before.cLedger = await reply(c, 'standing --ledger --chamber make');
    before.oLedger = await reply(f, 'standing --ledger --chamber make');
    before.pledges = await reply(f, 'standing pledges');
    before.held = await reply(u, 'standing --held');
    before.count = flat(await laborBlock(b));
    const aHandle = a.handle;
    for (const s of open.values()) if (s.isOpen()) s.close();
    open.clear();
    await restartWorld();
    a = await at(aHandle, BAR);
    const arrival = squash(a.arrival());
    expect(arrival, arrival).not.toMatch(/lapsed while you were away|You've found/);
    const o2 = await founderAt(BAR);
    // A boot projects the law's value back: the drive's short conviction window again.
    expectOk(await o2.cmd('testharness setting conviction.buildPeriodSeconds 1'));
    for (const h of [big, ...smalls, ...followers]) members.set(h, await at(h, PLAZA));
    c = await at(c.handle, PLAZA);
    u = await at(uHandle, PLAZA);
    b = await at(bHandle, PLAZA, { characters: 2, character: 0 });
    // The floor's staged roll is memory only: restage it (the delegation is the ledger's).
    await stageStanding(big, 'labor', 1000);
    for (const h of smalls) await stageStanding(h, 'labor', 100);
    for (const h of followers) await stageStanding(h, 'labor', 400);
    await stageStanding(bHandle, 'labor', 150);
    expect(await reply(a, 'standing')).toBe(before.a);
    expect(await reply(a, 'standing --ledger')).toBe(before.aLedger);
    expect(await reply(c, 'standing --ledger --chamber make')).toBe(before.cLedger);
    expect(await reply(o2, 'standing --ledger --chamber make')).toBe(before.oLedger);
    expect(await reply(o2, 'standing pledges')).toBe(before.pledges);
    expect(await reply(u, 'standing --held')).toBe(before.held);
    expect(flat(await laborBlock(b))).toBe(before.count);
    // A milestone's once-ness: out and back into the bar says nothing.
    await walk(a, 'south');
    const again = await say(a, 'go north', 1_200);
    expect(again.text, again.text).not.toMatch(/You've found/);
  }, 1_800_000);
});
