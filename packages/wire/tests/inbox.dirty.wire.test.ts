/**
 * ⭐⭐ **How the game reaches you — the blocking drive** (the inbox build),
 * against the real socket. What it proves is docs/subsystems/social-graph.md
 * § The inbox and aether-devices.md § The phone's list.
 *
 * The numbered steps are the ones the build agreed to prove; a letter after a
 * number is a check the build added beside it.
 * The browser half of steps 2, 5, 6, 10, 13, 14, 17, 19, 22, 24 and 29 is
 * `e2e/tests/inbox-walk.spec.ts`'s.
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused".
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2033 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/inbox.dirty.wire.test.ts`.
 */

import { afterAll, beforeAll, describe as suite, expect, it } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  advanceWallClock,
  advanceWorldClock,
  declareFile,
  expectOk,
  forceDocument,
  fundedAccount,
  hand,
  plain,
  restartWorld,
  stageStanding,
  uniqueHandle,
  wallClockNow,
  arrive,
  APPROACH,
  NOTEBOOK,
  PLAZA,
  SERVER_URL,
} from '../src/harness';
import type { CapturedFrame, CommandResult } from '../src/harness';
import type { AppScreen, NotificationsAnswer } from '@saxonberg/types';

declareFile({
  file: 'inbox.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'clothing', 'furniture', 'nature', 'compact-law', 'saxonberg'],
  dirtyReason:
    'files bills, cases and hires, credits and reverses a gift, publishes releases to every ' +
    "account's sign-in screen, and moves the wall and game clocks",
});

/** The testbed's street, where its chandlery stands, and that house. */
const MARKET = '/world/testbed/place/market';
const CHANDLERY = '/world/testbed/idea/chandlery';
/** A bedroom, stood up alone; its wardrobe is the way into a circle (`circle.dirty`'s staging). */
const BEDROOM = '/goods/furniture/place/room/bedroom';
/** Where the phone rows are kept. */
const GEAR = '/goods/tools/thing/gear';
/** The office whose releases may reach the sign-in screen, and a masthead that is none of the executive's. */
const EXECUTIVE = '/compact/executive/organization/prime-minister';
const OUTSIDE = '/world/testbed/idea/gazette-office';
/** A run-unique suffix for staged outside logins. */
const RUN = String(Date.now() % 1_000_000);
/** A member long enough to sit in the jury pool. */
const JUROR_AGE_S = 10 * 365 * 86_400;

/** Old enough that the automod's new-account window lets them speak. */
const DAY_S = 86_400;

let a: Session;
let b: Session;
/** The founder: Prime Minister, High Constable and juror, on a wizard's account. */
let founder: Session | undefined;
let spokesman = false;
/** The streamer support is given to, and the overlay whose read opens the channel. */
let host: Session | undefined;
let overlay: WebSocket | undefined;
/** Members with capital standing, who carry A's bill. */
const voters: Session[] = [];
/** B holds the testbed, its chandlery with it, wherever B signs in. */
const B_SEAT = { accountAgeS: DAY_S, committees: ['/world/testbed:owner'] };

beforeAll(async () => {
  a = await Session.open(uniqueHandle('inbox-a'), { startLocation: PLAZA, accountAgeS: DAY_S });
  // B holds the ground they stand on, so B may `broadcast` over it.
  b = await Session.open(uniqueHandle('inbox-b'), {
    startLocation: PLAZA,
    accountAgeS: DAY_S,
    committees: ['/world/testbed:owner'],
  });
  // People `dm` whom they have met, and keep.
  for (const s of [a, b]) expectOk(await s.cmd('introduce'));
  expectOk(await a.cmd(`contacts add ${b.handle} friends`));
  expectOk(await b.cmd(`contacts add ${a.handle} friends`));
  for (const s of [a, b]) expectOk(await s.cmd('chat join help'));
  // A plain line introduces each to the channel, so `@name` finds them there.
  expectOk(await a.cmd('chat help hello from a'));
  expectOk(await b.cmd('chat help hello from b'));
});

afterAll(async () => {
  for (const v of voters) await stageStanding(v.handle, 'capital', null).catch(() => undefined);
  overlay?.close();
  for (const s of [a, b, founder, host, ...voters]) if (s?.isOpen()) s.close();
}, 120_000);

/** A name opening a line: its first letter capitalized. */
const opening = (s: Session): string => `${s.handle.charAt(0).toUpperCase()}${s.handle.slice(1)}`;

/** Flattened, entities read back, spaces folded: a line as a player reads it. */
const decoded = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ');

/** `s` types `line`: the result, and everything it was told. */
async function run(s: Session, line: string): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  return { r, text: decoded(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

/** The first frame `s` receives that says `words`; the step fails when none does. */
async function frameSaying(s: Session, words: string, ms = 4_000): Promise<CapturedFrame> {
  const end = Date.now() + ms;
  for (;;) {
    const hit = s.allFrames().find((f) => decoded(String(f.body ?? '')).includes(words));
    if (hit) return hit;
    if (Date.now() > end) {
      throw new Error(`no frame says ${words}; received:\n${s.allFrames().map((f) => `${f.topic}: ${decoded(String(f.body ?? ''))}`).join('\n')}`);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
}

/** Nothing `s` receives over `ms` says `words`. */
async function neverSays(s: Session, words: string, ms = 1_500): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  const hit = s.allFrames().find((f) => decoded(String(f.body ?? '')).includes(words));
  expect(hit, `a frame says ${words}: ${hit?.topic}`).toBeUndefined();
}

/** `s` empties both lists of anything unread, so a count below is this step's own. */
async function clearLists(s: Session): Promise<void> {
  expectOk(await s.cmd('inbox read all'));
  expectOk(await s.cmd('notifications read all'));
}

/** The bell's counts, as the inbox subscription answers them now. */
async function counts(s: Session): Promise<Record<string, number>> {
  const answer = await s.subscribe('/platform/idea/source/InboxSource', {});
  if (answer.type !== 'subscription-result') throw new Error(`the inbox subscription was refused: ${JSON.stringify(answer)}`);
  return answer.snapshot as Record<string, number>;
}

/** The sign-in screen's own words. */
const SCREEN = 'While you were away';

/**
 * Somebody signs in, every frame watched from before they enter: what they
 * are told comes as they enter, ahead of any command of theirs.
 */
async function signIn(handle: string, at = PLAZA, who: { characters?: number; character?: number } = {}): Promise<{ s: Session; screens: string[]; told: string }> {
  const door = await Session.openAtRoster(handle, { startLocation: at, accountAgeS: DAY_S, ...who });
  const frames: string[] = [];
  door.session.observe((f) => {
    const said = f as { topic?: string; body?: string };
    if (typeof said.body === 'string') frames.push(decoded(said.body));
  });
  door.session.playerId = door.playerId;
  await door.session.play(door.playerId);
  // The screen is the last thing an arrival says.
  await new Promise((r) => setTimeout(r, 2_500));
  return { s: door.session, screens: frames.filter((f) => f.includes(SCREEN)), told: frames.join('\n') };
}

/** Out of the world: a deliberate leave, never a dropped line, waited for (#190). */
async function signOut(s: Session): Promise<void> {
  await s.signOut();
}

/** The founder, signed in once. */
async function theFounder(): Promise<Session> {
  founder ??= await Session.open('founder', { startLocation: PLAZA, accountAgeS: JUROR_AGE_S, wizard: true });
  return founder;
}

/** The founder, who fills the Prime Minister's office, seated to speak for it. */
async function theSpokesman(): Promise<Session> {
  const f = await theFounder();
  if (!spokesman) expectOk(await f.cmd(`house appoint me to communications-director at ${EXECUTIVE}`));
  spokesman = true;
  return f;
}

/** `s` puts a release out for `publisher`; what was said, and the release's id. */
async function release(s: Session, words: string, publisher = EXECUTIVE): Promise<{ text: string; id: string }> {
  const { text } = await run(s, `press post ${words} --as ${publisher}`);
  return { text, id: /Published release '([^']+)'/.exec(text)?.[1] ?? '' };
}

async function auth(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/auth/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${route} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

/** The staged Twitch id `test-login` gives a handle's linked account. */
const twitchId = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase()}`;

/** A streamer on the air on a Twitch channel whose support counts, under posted terms (`capital-faucet.dirty`'s staging). */
async function onTheAir(): Promise<string> {
  const login = `inboxhost${RUN}`;
  if (host !== undefined) return login;
  const f = await theFounder();
  await auth('test-twitch', { op: 'install' });
  host = await Session.open(uniqueHandle('inbox-host'), { startLocation: PLAZA, linked: { twitch: login } });
  for (const line of ['apps install rodney', `program create inboxshow${RUN}`, `program channel inboxshow${RUN} twitch`, `program run inboxshow${RUN}`]) {
    expectOk(await host.cmd(line));
  }
  const token = plain(await (await host.cmd('rodney token')).said()).split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  overlay = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token ?? '')}`);
  await new Promise<void>((resolve, reject) => {
    overlay!.once('open', () => resolve());
    overlay!.once('error', reject);
  });
  const end = Date.now() + 60_000;
  while (!((await auth('test-twitch', { op: 'state' })).subscriptions as string[]).includes('channel.chat.message')) {
    if (Date.now() > end) throw new Error('the host channel is not read');
    await new Promise((r) => setTimeout(r, 500));
  }
  await forceDocument('/compact/executive/organization/capital/splits/twitch', 'capital-split', {
    service: 'twitch',
    channel: login,
    effective: [{ from: '2026-01-01', products: { sub: { prices: { '1000': 4.99, '2000': 9.99, '3000': 24.99 }, kept: 0.5, label: 'sub (tier {{ tierWord }})', words: 'paid {{ paid }} on Twitch' } } }],
  });
  expect((await run(f, 'standing post fund')).text).toMatch(/Posted: the alpha capital terms, version \d+/);
  expectOk(await host.cmd('rodney start in 1m'));
  return login;
}

/** Somebody's Twitch account gives a sub to the show. */
async function givesASub(channel: string, handle: string, tier = '1000'): Promise<void> {
  const login = `t${twitchId(handle).slice(4)}`;
  await auth('test-twitch', { op: 'support', channel, notice: 'sub', chatter: { id: twitchId(handle), login, name: login }, tier });
}

/** `handle` links their Twitch, as the link page does; whoever is playing goes on playing. */
const linksTwitch = (handle: string): Promise<unknown> =>
  auth('test-login', { handle, withCharacter: true, linked: { twitch: `t${twitchId(handle).slice(4)}` } });

/** Everything a program signed in with an access token hears as it comes in, and for a while after. */
async function programHears(secret: string): Promise<string> {
  const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/`, { headers: { authorization: `Bearer ${secret}` } });
  const heard: string[] = [];
  ws.on('message', (data) => heard.push(decoded(String(data))));
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
    ws.once('unexpected-response', (_req, res) => reject(new Error(`refused ${res.statusCode}`)));
  });
  await new Promise((r) => setTimeout(r, 6_000));
  ws.close();
  await new Promise((r) => setTimeout(r, 2_500));
  return heard.join('\n');
}

/** The Fund line's figure on `standing`. */
async function fund(s: Session): Promise<number> {
  const out = (await run(s, 'standing')).text.replace(/\s+/g, ' ');
  const m = /\bFund +\w+ +(\d+(?:\.\d+)?)/.exec(out);
  if (!m) throw new Error(`no Fund line in: ${out}`);
  return Number(m[1]);
}

/** The floor's windows, shortened: an hour stands for each. */
async function shortFloor(): Promise<void> {
  const f = await theFounder();
  for (const [key, value] of [
    ['conviction.buildPeriodSeconds', 3600],
    ['legislature.certifyWindowSeconds', 3600],
    ['legislature.vetoWindowSeconds', 7200],
    ['legislature.secondLapseSeconds', 7200],
  ] as const) {
    expectOk(await f.cmd(`testharness setting ${key} ${value}`));
  }
}

/** Three members whose support carries the Capital House. */
async function capitalVoters(): Promise<Session[]> {
  while (voters.length < 3) {
    const v = await Session.open(uniqueHandle(`inbox-v${voters.length}`), { startLocation: PLAZA });
    voters.push(v);
    await stageStanding(v.handle, 'capital', 900);
  }
  return voters;
}

/** `s` drafts, writes and files a bill, in the Compact's legislature or in the body `inBody` names; its number. */
async function fileBill(s: Session, title: string, inBody?: { word: string; path: string }): Promise<string> {
  const where = inBody === undefined ? '' : ` --in ${inBody.word}`;
  const drafted = await run(s, `bill draft "${title}"${where}`);
  const m = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
  if (m === null) throw new Error(`no draft: ${drafted.text}`);
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=document&path=${encodeURIComponent(m[1]!)}`, { headers })
  ).json()) as { version?: string };
  const text = {
    title,
    instrument: 'directive',
    status: 'draft',
    version: 'v0',
    ...(inBody !== undefined ? { body: inBody.path } : {}),
    enactment: { process: 'enacted', body: 'the legislature', when: '' },
    articles: [{ id: '1', title: 'News', provisions: [{ id: '1.1', text: 'What happened is told.' }] }],
  };
  const wrote = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend: 'document', path: m[1], body: JSON.stringify(text), version: version ?? 'new' }),
  });
  expect(wrote.status, await wrote.clone().text()).toBe(200);
  const filed = await run(s, `bill file ${m[2]!}${where}`);
  const n = /Filed bill (\d+)/.exec(filed.text)?.[1];
  if (n === undefined) throw new Error(`not filed: ${filed.text}`);
  return n;
}

/** `s` applies through one of the chandlery's ads, answering what it asks; the chandlery's number for it. */
async function applyToChandlery(s: Session, ad: string, answers: readonly string[]): Promise<string> {
  const ads = (await run(s, 'job ads')).text;
  const n = new RegExp(`(\\d+) ${ad} — by the testbed chandlery`).exec(ads)?.[1];
  if (n === undefined) throw new Error(`no ad: ${ads}`);
  const pending = s.cmd(`job apply ${n}`);
  for (const answer of answers) {
    let prompt = await s.awaitPrompt(20_000);
    while (JSON.stringify(prompt).includes('prompt-dismissed')) prompt = await s.awaitPrompt(20_000);
    s.answerPrompt(prompt.promptId, answer);
  }
  expectOk(await pending);
  const mine = (await run(s, 'job application')).text;
  const app = new RegExp(`(\\d+) ${ad} — \\w+ at the testbed chandlery: waiting`).exec(mine)?.[1];
  if (app === undefined) throw new Error(`no application: ${mine}`);
  return app;
}

/** What steps 3 and 5 share: A's bill, and how A is told of B's reply. */
const out = { bill: '', reminder: '', headline: '', room: '' };

suite('the inbox — the blocking drive (31 steps)', () => {
  it('1 · A, new, signs in: no arrival block, no number on the bell', async () => {
    const handle = uniqueHandle('inbox-new');
    // The first entry makes the character; its first sign-in after is as new.
    const made = await Session.open(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    expect(made.allFrames().map((f) => decoded(String(f.body ?? ''))).join('\n')).not.toContain(SCREEN);
    expect(await counts(made)).toEqual({ unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 });
    await signOut(made);
    const again = await signIn(handle);
    expect(again.told, again.told).not.toContain(SCREEN);
    expect(await counts(again.s)).toEqual({ unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 });
    again.s.close();
  });

  it('2 · B mentions A in a channel while A plays: a line, a toast, the number rises', async () => {
    const before = await counts(a);
    await a.drainProse();
    a.clearCaptures();
    expectOk(await b.cmd(`chat help agreed @${a.handle} w1two`));
    const told = await frameSaying(a, `${opening(b)} mentioned you in #help.`);
    expect(told.topic).toBe('session.inbox');
    expect(told.tags ?? []).toContain('attention:toast');
    expect(await counts(a)).toEqual({
      ...before,
      unread: before.unread! + 1,
      mentions: before.mentions! + 1,
      total: before.total! + 1,
    });

    const listed = (await run(a, 'inbox')).text;
    expect(listed, listed).toMatch(/Inbox — \d+ unread/);
    expect(listed, listed).toContain(`1 ● ${opening(b)} mentioned you in #help · 0m`);
    const missing = await run(a, 'inbox read 40');
    expect(missing.text, missing.text).toContain('There is no entry 40 in your inbox.');
    expect((await run(a, 'inbox read 1')).text).toContain('You mark 1 entry read.');
    expect(await counts(a)).toEqual(before);
  });

  it('5a · told on the window that arrived, once: a second window hears only what is new, and the first nothing', async () => {
    await clearLists(a);
    await signOut(a);
    expectOk(await b.cmd(`chat help while you were out @${a.handle} w4away`));
    const back = await signIn(a.handle);
    a = back.s;
    expect(back.screens, back.told).toHaveLength(1);
    const [screen] = back.screens;
    expect(screen, screen).toContain('1 mention. (`inbox`)');
    // A count is not a reading.
    expect(await counts(a)).toMatchObject({ unread: 1, total: 1 });

    a.clearCaptures();
    const second = await signIn(a.handle);
    expect(second.screens, second.told).toEqual([]);
    second.s.close();
    // Kept quiet, a mention prints nowhere: it is what the next window has not been told.
    expectOk(await a.cmd('notify level mentions quiet'));
    expectOk(await b.cmd(`chat help and once more @${a.handle} w4second`));
    a.clearCaptures();
    const third = await signIn(a.handle);
    expect(third.screens, third.told).toHaveLength(1);
    expect(third.screens[0]).toContain('1 mention. (`inbox`)');
    await neverSays(a, SCREEN, 500);
    third.s.close();
    expectOk(await a.cmd('notify level mentions toast'));
    await clearLists(a);
  });

  it('5b · a program signed in by an access token is told no screen, and what it passed over is still unread', async () => {
    await clearLists(a);
    const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec((await run(a, 'token issue w8reader --scope read,run')).text)?.[1];
    expect(secret).toBeDefined();
    await signOut(a);
    expectOk(await b.cmd(`chat help the program is in @${a.handle} w8token`));
    const heard = await programHears(secret!);
    expect(heard, 'it did sign in').toContain('"topic":"session.link"');
    expect(heard).not.toContain(SCREEN);
    const back = await signIn(a.handle);
    a = back.s;
    expect(back.screens[0] ?? back.told).toContain('1 mention. (`inbox`)');
    expectOk(await a.cmd('token revoke w8reader'));
    await clearLists(a);
  }, 90_000);

  it('3 · [staged] A is out: a reply, a decline and an acceptance, a carried bill, a lapsed run, a reminder', async () => {
    const f = await theFounder();
    await shortFloor();
    // Both are paid through an account; opening one takes them to the bank and back.
    for (const s of [a, b]) {
      await signOut(s);
      await fundedAccount(s.handle, 100, 'inbox drive: the run');
    }
    a = await Session.open(a.handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    b = await Session.open(b.handle, { startLocation: PLAZA, ...B_SEAT });
    // Before A goes: a post, a bill on the floor, a claimed run, a reminder, an application.
    const board = `w5b${Date.now().toString(36)}`;
    for (const line of [`subject make ${board}`, `forum on ${board}`, `title readers /home/${a.playerId}/${board} public`]) {
      expectOk(await a.cmd(line));
    }
    const thread = /#([0-9a-f]{4,24})…/.exec((await run(a, `forum post ${board} --title "News?" should it be told w5post`)).text)?.[1] ?? '';
    expect(thread).not.toBe('');

    out.bill = await fileBill(a, 'News for the absent');
    const members = await capitalVoters();
    expect((await run(members[0]!, `bill second ${out.bill}`)).text).toContain(`Seconded bill ${out.bill}.`);
    for (const v of members) expect((await run(v, `bill support ${out.bill}`)).text).toContain(`You support bill ${out.bill}.`);

    expectOk(await f.cmd('testharness setting contract.claimExpiryGameHours 1'));
    const book = await hand(b, NOTEBOOK);
    expectOk(await b.cmd(`job post deliver #${book} to ${APPROACH} for 3`));
    const gig = [...(await run(b, 'job')).text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])).sort((x, y) => y - x)[0]!;
    expectOk(await a.cmd(`job claim ${gig}`));

    // Later than the bill takes: A is out when it comes.
    const start = new Date(Math.ceil(((await wallClockNow()) + 90 * 60_000) / 60_000) * 60_000).toISOString();
    out.reminder = start.slice(11, 16);
    expect((await run(a, `calendar add ${start.slice(0, 10)} ${out.reminder} The weekly broadcast --zone UTC --remind 10m`)).text).toContain(
      'Added: The weekly broadcast',
    );

    await signOut(a);
    a = (await signIn(a.handle, MARKET)).s;
    await signOut(b);
    b = await Session.open(b.handle, { startLocation: MARKET, ...B_SEAT });
    const app = await applyToChandlery(a, 'Shop hands', ['hand, porter', 'I know my way round rope.', '', 'yes']);
    await clearLists(a);

    // ⭐ A's line drops: the body stands there with nobody in it, and an
    // employer takes on somebody standing in front of them.
    a.drop();
    await new Promise((r) => setTimeout(r, 2_000));
    expect((await run(b, `forum reply ${thread} yes w5reply`)).r.status).toBe('ok');
    expect((await run(b, `house decline ${app} at chandlery --for porter`)).text).toMatch(/Declined .+ for porter at the testbed chandlery\./i);
    expect((await run(b, `house appoint ${a.handle} to hand at ${CHANDLERY}`)).text).toMatch(/ is now hand at the testbed chandlery\./i);
    // The run's deadline passes, and nobody reads that board.
    await advanceWorldClock('2 hours');
    expectOk(await f.cmd('testharness setting contract.claimExpiryGameHours 48'));
    // The bill crosses, its window ends, and the reminder comes, all while A is out.
    await advanceWallClock('40 minutes');
    expect((await run(members[1]!, 'chamber capital')).text).toMatch(new RegExp(`Waiting certification: .*bill ${out.bill} `));
    await advanceWallClock('1 hour');
    expect((await run(members[1]!, `bill ${out.bill}`)).text).toContain('Capital House: carried — certified');
    out.headline = (await release(await theSpokesman(), '"Week 52: what changed" --at-sign-in')).id;
  }, 900_000);

  it("4 · [staged] a gift on A's unlinked Twitch identity is credited while A is out", async () => {
    const f = await theFounder();
    await givesASub(await onTheAir(), a.handle);
    // Its amount and platform are on the ledger, and nobody answers for it yet.
    const giver = `twitch:t${twitchId(a.handle).slice(4)}`;
    const end = Date.now() + 30_000;
    let lines = '';
    while (!lines.includes('sub (tier 1)') && Date.now() < end) lines = (await run(f, `standing lines ${giver}`)).text;
    expect(lines, lines).toContain('sub (tier 1)');
  }, 240_000);

  it('5 · A signs in: one block, in order, with "Messages 3, Calendar 1"', async () => {
    const back = await signIn(a.handle, MARKET);
    a = back.s;
    expect(back.screens, back.told).toHaveLength(1);
    const screen = back.screens[0]!;
    const at = (words: string): number => {
      expect(screen, screen).toContain(words);
      expect(screen.split(words).length - 1, words).toBe(1);
      return screen.indexOf(words);
    };
    const order = [
      at(SCREEN),
      at('News'),
      at(`The Capital House carried your bill ${out.bill}.`),
      at('1 reply. (`inbox`)'),
      at('4 new notifications on your phone: Messages 3, Calendar 1. (`notifications`)'),
      at('Headlines'),
      at('Week 52: what changed (`press`)'),
    ];
    expect(order, screen).toEqual([...order].sort((x, y) => x - y));
    expect(screen, 'an empty part is left out').not.toContain('Waiting on you');
    // The gift is nobody's until A links the account it came from.
    expect(back.told, back.told).not.toContain('capital standing');
    // Said there and nowhere else, whatever filed it.
    expect(back.told.split('carried your bill').length - 1, back.told).toBe(1);
    expect(back.told, back.told).not.toMatch(/The run for \S+ lapsed|You've been appointed|You missed a reminder/);
    // Told in full, the bill is read; what was only counted is not.
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toContain('Inbox — 1 unread');
    expect(inbox, inbox).toContain(`● ${opening(b)} replied to your post in `);
    expect(inbox, inbox).toMatch(new RegExp(`\\d The Capital House carried your bill ${out.bill}\\. · `));
    // Another window: nothing is new.
    const second = await signIn(a.handle, MARKET);
    expect(second.screens, second.told).toEqual([]);
    second.s.close();
    expectOk(await (await theSpokesman()).cmd(`press retract ${out.headline}`));
  }, 180_000);

  it('6 · notifications, then messages: the acceptance, the rejection, the lapsed run (#410), unread; read once', async () => {
    const all = (await run(a, 'notifications')).text;
    expect(all, all).toContain('Notifications — 4 unread');
    expect(all, all).toMatch(new RegExp(`● Calendar · \\dm You missed a reminder: The weekly broadcast, ${out.reminder}\\.`));
    const mine = (await run(a, 'messages')).text;
    expect(mine, mine).toContain('Messages — 3 unread');
    expect(mine, mine).toMatch(/● The testbed chandlery · \dm You've been appointed hand at the testbed chandlery\./);
    expect(mine, mine).toMatch(/● The testbed chandlery · \dm Your application through Shop hands was declined for porter at the testbed chandlery\./);
    // ⭐ #410: from whoever posted it, though nobody ever read that board.
    const lapsed = new RegExp(`(\\d) ● (\\S+) · \\dm The run for ${b.handle} lapsed; the escrow went back to \\w+\\. No harm done\\.`, 'i').exec(mine);
    expect(lapsed, mine).not.toBeNull();
    expect(lapsed![2]!.toLowerCase(), 'its sender').toBe(b.handle.toLowerCase());
    // One thing in two lists: read in one, read in both.
    expect((await run(a, `messages read ${lapsed![1]!}`)).text).toContain('lapsed; the escrow went back');
    expect((await run(a, 'notifications')).text).toContain('Notifications — 3 unread');
    expect((await run(a, 'messages')).text).toContain('Messages — 2 unread');
    await clearLists(a);
  });

  it('7 · A links Twitch: the standing line at once, and `standing` agrees', async () => {
    const line = 'You have 2.49 capital standing from the $4.99 you gave on Twitch. (`standing`)';
    expect(await fund(a)).toBe(0);
    a.clearCaptures();
    await linksTwitch(a.handle);
    const told = await frameSaying(a, line, 10_000);
    expect(told.topic).toBe('session.inbox');
    expect(told.tags ?? []).toContain('attention:toast');
    // ⭐ B9: the frame holds the line and nothing of the gift beside it.
    expect(JSON.stringify(told)).not.toMatch(/e2e:|twitch:|inboxhost|tier|2\.50/);
    expect(await fund(a)).toBe(2.49);
    // Told in full, it is read, and it is told once: linking again says nothing.
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toMatch(/\d You have 2\.49 capital standing from the \$4\.99 you gave on Twitch\. \(`standing`\) · /);
    a.clearCaptures();
    await linksTwitch(a.handle);
    await neverSays(a, 'capital standing from');
    // A gift that comes while A is out, now that the account is linked, is on the next screen.
    await signOut(a);
    await givesASub(await onTheAir(), a.handle, '2000');
    await new Promise((r) => setTimeout(r, 4_000));
    const back = await signIn(a.handle, MARKET);
    a = back.s;
    expect(back.screens[0] ?? back.told).toMatch(/You have 4\.99 capital standing from the \$9\.99 you gave on Twitch\. \(`standing`\)/);
    expect(await fund(a)).toBe(7.48);
  }, 180_000);

  it('8 · [staged] the gift is reversed: the reversal line', async () => {
    const f = await theFounder();
    const lines = (await run(f, `standing lines twitch:t${twitchId(a.handle).slice(4)}`)).text;
    const gift = /#(f-\d{4}) [^#]*sub \(tier 1\)/.exec(lines)?.[1];
    expect(gift, lines).toBeDefined();
    a.clearCaptures();
    b.clearCaptures();
    expect((await run(f, `standing reverse ${gift!} TW-REF-9 refunded by Twitch`)).text).toContain('Reversed: −2.49 units');
    const told = await frameSaying(a, 'A $4.99 gift was reversed: you have 2.49 less capital standing. (`standing`)');
    expect(JSON.stringify(told)).not.toContain('TW-REF-9');
    expect(await fund(a)).toBe(4.99);
    await neverSays(b, 'gift was reversed', 300);
  }, 60_000);

  it('6a · a message is one thing in notifications and messages, read once; the words of an empty list and a wrong number', async () => {
    await clearLists(a);
    expect((await run(a, 'notifications read')).text).toContain('You have no unread notifications.');
    expect((await run(a, 'messages read')).text).toContain('You have no unread messages.');
    // Shown in full as it came, it is filed read.
    await a.drainProse();
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} you coming tonight w2seen`));
    const dm = await frameSaying(a, 'you coming tonight w2seen');
    expect(dm.tags ?? []).toContain('attention:toast');
    const listed = (await run(a, 'notifications')).text;
    expect(listed, listed).toContain('Notifications — 0 unread');
    expect(listed, listed).toMatch(new RegExp(`1 Messages · 0m ${opening(b)}: you coming tonight w2seen`));
    // Kept quiet, it waits unread in both lists, and reading it in one reads it in the other.
    expect((await run(a, 'notify level messages quiet')).text).toContain('messages waits in your notifications now.');
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} thanks for the limes w2quiet`));
    await neverSays(a, 'w2quiet');
    expect((await run(a, 'notifications')).text).toContain('Notifications — 1 unread');
    const mine = (await run(a, 'messages')).text;
    expect(mine, mine).toContain('Messages — 1 unread');
    expect(mine, mine).toMatch(new RegExp(`1 ● ${opening(b)} · 0m thanks for the limes w2quiet`));
    expect((await run(a, 'messages read 1')).text).toContain(`${opening(b)}, 0m ago: thanks for the limes w2quiet`);
    expect((await run(a, 'notifications')).text).toContain('Notifications — 0 unread');
    expect((await run(a, 'notifications read 40')).text).toContain('There is no notification 40.');
    expect((await run(a, 'messages read 40')).text).toContain('There is no message 40.');
    expect((await run(a, 'notify level messages toast')).text).toContain('messages prints a line and pops up now.');
    // Nobody sent B anything: B's lists are B's own.
    expect((await run(b, 'notifications')).text).toContain('You have no notifications.');
    expect((await run(b, 'messages')).text).toContain('You have no messages.');
  });

  it("9 · A's phone is off: B's dm waits, notifications refuses with the fix; on again: \"1 notification waited for you.\"", async () => {
    await clearLists(a);
    expect((await run(a, 'switch phone off')).text).toMatch(/You switch .*phone off/i);
    a.clearCaptures();
    expectOk(await b.cmd(`dm ${a.handle} are you there w2dead`));
    const refused = /can't reach your line: your .+ is off/;
    expect((await run(a, 'notifications')).text).toMatch(new RegExp(`Notifications ${refused.source}`));
    expect((await run(a, 'messages')).text).toMatch(new RegExp(`Messages ${refused.source}`));
    await neverSays(a, 'w2dead');
    const on = await run(a, 'switch phone on');
    const waited = decoded(on.text).includes('1 notification waited for you.')
      ? on.text
      : decoded(String((await frameSaying(a, 'waited for you.')).body));
    expect(waited, waited).toContain('1 notification waited for you. (`notifications`)');
    // Not replayed: it is in the list.
    await neverSays(a, 'w2dead', 800);
    expect((await run(a, 'notifications')).text).toContain(`${opening(b)}: are you there w2dead`);

    // ⭐ A broadcast missed while the phone is off is among the messages; a
    // channel's line is in the channel's history, and neither is replayed.
    // (A far emote is dropped too: `Comms.held.test`. The wire cannot say one
    // by a contact's name today, panterasbox/saxonberg#181.)
    await clearLists(a);
    expectOk(await a.cmd('switch phone off'));
    a.clearCaptures();
    expectOk(await b.cmd('broadcast --at /world/testbed the gates close at ten w2cast'));
    expectOk(await b.cmd('chat help while it was off w2chan'));
    await neverSays(a, 'w2c');
    expectOk(await a.cmd('switch phone on'));
    await new Promise((r) => setTimeout(r, 1_500));
    const kept = (await run(a, 'messages')).text;
    expect(kept, kept).toContain('Messages — 1 unread');
    expect(kept, kept).toMatch(new RegExp(`1 ● ${opening(b)} · 0m the gates close at ten w2cast`));
    expect(kept, kept).not.toContain('w2chan');
    expect((await run(a, 'chat history help')).text).toContain('w2chan');
    // One they can be shown is not kept.
    expectOk(await a.cmd('messages read all'));
    a.clearCaptures();
    expectOk(await b.cmd('broadcast --at /world/testbed and open at six w2shown'));
    await frameSaying(a, 'w2shown');
    expect((await run(a, 'messages')).text).not.toContain('w2shown');
  });

  it('10 · notify forward messages on: the next dm is in both lists, read once; then off', async () => {
    await clearLists(a);
    // Quiet, so that it is unread in both until it is read in one.
    expectOk(await a.cmd('notify level messages quiet'));
    expectOk(await b.cmd(`dm ${a.handle} before forwarding w3before`));
    expect((await run(a, 'notify forward messages on')).text).toContain('messages also goes to your inbox now.');
    expectOk(await b.cmd(`dm ${a.handle} in both lists w3both`));
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toContain(`1 ● Messages, from your phone: ${opening(b)}: in both lists w3both · 0m`);
    expect(inbox, inbox).not.toContain('w3before');
    expect(await counts(a)).toMatchObject({ unread: 1, phone: 2, total: 2 });
    expect((await run(a, 'inbox read 1')).text).toContain('You mark 1 entry read.');
    const phone = (await run(a, 'notifications')).text;
    expect(phone, phone).toContain('Notifications — 1 unread');
    expect(phone, phone).toMatch(new RegExp(`2 ● Messages · \\dm ${opening(b)}: before forwarding w3before`));
    expect((await run(a, 'notify forward messages off')).text).toContain('messages no longer goes to your inbox.');
    expectOk(await b.cmd(`dm ${a.handle} phone only w3only`));
    const after = (await run(a, 'inbox')).text;
    expect(after, after).not.toContain('w3only');
    expect(after, after).not.toContain('w3both');
    expect((await run(a, 'notifications')).text).toContain('w3only');
    expectOk(await a.cmd('notify level messages toast'));
  });

  it("6b · [staged] a wage the house can't pay is told to whoever runs it, who is no single proprietor (Commerce Act 2.2)", async () => {
    // The newsroom is the Prime Minister's to staff, and has never had a cent.
    const NEWSROOM = '/world/testbed/idea/newsroom';
    // Step 3 funds an account, which stands the founder in the bank.
    if (founder) await signOut(founder);
    founder = undefined;
    const pm = await theFounder();
    const hand = await Session.open(uniqueHandle('inbox-crier'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await hand.cmd('introduce'));
    expectOk(await pm.cmd(`house appoint ${hand.handle} to member at /world/testbed/idea/criers-guild`));
    expectOk(await pm.cmd(`house appoint ${hand.handle} to crier at ${NEWSROOM}`));
    expectOk(await hand.cmd('clock on at newsroom'));
    await advanceWorldClock('2 hours');
    pm.clearCaptures();
    await hand.cmd('clock off at newsroom');
    const told = await frameSaying(pm, 'Message from', 10_000);
    const words = new RegExp(`The testbed newsroom could not pay ${hand.handle}'s wage: [\\d.]+ \\w+ is owed\\.`, 'i');
    expect(decoded(String(told.body))).toMatch(words);
    expect((await run(pm, 'messages')).text).toMatch(words);
    // Nobody else hears of it; the hand's own line is the payroll's.
    expect((await run(b, 'messages')).text).not.toMatch(words);
    hand.close();
  }, 120_000);

  it('6c · [staged] a long absence loses a seat, and the message is waiting', async () => {
    // Step 3 funds an account, which stands the founder in the bank.
    if (founder) await signOut(founder);
    founder = undefined;
    const f = await theFounder();
    const gone = await Session.open(uniqueHandle('inbox-gone'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await gone.cmd('introduce'));
    expectOk(await f.cmd(`house appoint ${gone.handle} to member at /world/testbed/idea/criers-guild`));
    expectOk(await f.cmd(`house appoint ${gone.handle} to crier at /world/testbed/idea/newsroom`));
    await clearLists(gone);
    // The vacancy period is two weeks of real days; five seconds stand for them.
    expectOk(await f.cmd(`testharness setting employment.absenceVacatesAfterDays ${String(5 / 86_400)}`));
    try {
      await signOut(gone);
      await new Promise((r) => setTimeout(r, 8_000));
      const back = await signIn(gone.handle);
      const vacated = /your seat at the testbed newsroom was vacated — the chart could not wait\./i;
      expect(back.screens, back.told).toHaveLength(1);
      expect(back.screens[0]).toContain('1 new notification on your phone: Messages 1. (`notifications`)');
      expect(back.told, 'only the count is told at the door').not.toMatch(vacated);
      const listed = (await run(back.s, 'messages')).text;
      expect(listed, listed).toMatch(/Messages — \d+ unread\s+1 ● The testbed newsroom/i);
      expect(listed, listed).toMatch(vacated);
      expect((await run(f, 'house roster at /world/testbed/idea/newsroom')).text).not.toMatch(new RegExp(gone.handle, 'i'));
      back.s.close();
    } finally {
      expectOk(await f.cmd('testharness setting employment.absenceVacatesAfterDays 14'));
    }
  }, 120_000);

  it('10a · a dm to a contact who is signed out waits for them, and they answer it; a stranger is not found; a block says nothing', async () => {
    const ghost = await Session.open(uniqueHandle('inbox-ghost'), { startLocation: PLAZA, accountAgeS: DAY_S });
    await signOut(ghost);
    const nobody = await run(b, 'dm nobodyatall w8nobody');
    expect(nobody.r.status, nobody.text).toBe('declined');
    expect(nobody.text).toContain('`dm` needs at least 1, and that is 0.');
    // Signed out, and no contact of B's: exactly as somebody who does not exist.
    const stranger = await run(b, `dm ${ghost.handle} w8stranger`);
    expect(stranger.text).toBe(nobody.text);

    await clearLists(a);
    await signOut(a);
    const sent = await run(b, `dm ${a.handle} are you still up w8away`);
    expect(sent.r.status, sent.text).toBe('ok');
    expect(sent.text, sent.text).toMatch(new RegExp(` → ${a.handle}: are you still up w8away`, 'i'));
    const back = await signIn(a.handle);
    a = back.s;
    expect(back.told, back.told).toContain('1 new notification on your phone: Messages 1. (`notifications`)');
    expect(back.told, 'only the count is told at the door').not.toContain('w8away');
    const listed = (await run(a, 'messages')).text;
    expect(listed, listed).toMatch(new RegExp(`Messages — 1 unread\\s+1 ● ${opening(b)} · \\dm are you still up w8away`));
    b.clearCaptures();
    const answered = await run(a, 'reply just got in w8reply');
    expect(answered.r.status, answered.text).toBe('ok');
    await frameSaying(b, 'just got in w8reply');

    // A blocks B: signed out or here, B reads the words above, and A is sent nothing.
    expectOk(await a.cmd('messages read all'));
    expectOk(await a.cmd(`contacts block ${b.handle}`));
    a.clearCaptures();
    const here = await run(b, `dm ${a.handle} can you hear me w8blocked`);
    await neverSays(a, 'w8blocked');
    await signOut(a);
    const gone = await run(b, `dm ${a.handle} can you hear me w8blocked`);
    expect(gone.r.status).toBe('ok');
    expect(gone.text, 'a block reads as somebody signed out').toBe(here.text);
    a = (await signIn(a.handle)).s;
    expect((await run(a, 'messages')).text).not.toContain('w8blocked');
    expectOk(await a.cmd(`contacts block ${b.handle} --lift`));
  }, 180_000);

  it('11 · A holds applications for a house: told at two sign-ins, decides them, not told at the next', async () => {
    // Somebody else applies; B, who holds the chandlery, is the one it waits on.
    const c = await Session.open(uniqueHandle('inbox-c'), { startLocation: MARKET, accountAgeS: DAY_S });
    await signOut(b);
    // The hand's job is A's since step 3: this one is for the runner's.
    const app = await applyToChandlery(c, 'Market Street hands', ['runner', 'Tuesdays']);
    const waits = '1 application is waiting for you. (`house applications`)';
    for (const visit of ['the first', 'the second']) {
      const back = await signIn(b.handle, MARKET);
      b = back.s;
      expect(back.screens, `${visit}: ${back.told}`).toHaveLength(1);
      const screen = back.screens[0]!;
      expect(screen, screen).toContain('Waiting on you');
      expect(screen, screen).toContain(waits);
      if (visit === 'the first') await signOut(b);
    }
    const inbox = (await run(b, 'inbox')).text;
    expect(inbox, inbox).toContain(waits);
    expect(inbox.indexOf('Waiting on you'), inbox).toBeLessThan(inbox.indexOf('is waiting for you'));
    // Not on the phone: no dead battery hides a duty.
    expect((await run(b, 'notifications')).text).not.toContain('waiting for you');

    expect((await run(b, `house decline ${app} at chandlery`)).text).toMatch(/Declined .+ for runner at the testbed chandlery\./i);
    expect((await run(b, 'inbox')).text).not.toContain('waiting for you');
    await signOut(b);
    const done = await signIn(b.handle, MARKET);
    b = done.s;
    expect(done.told, done.told).not.toContain('waiting for you');
    c.close();
  }, 240_000);

  it('12 · [staged] a contested case shows for a jury-pool member at each sign-in until it is decided', async () => {
    const f = await theFounder();
    const muted = await Session.open(uniqueHandle('inbox-m'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await muted.cmd('introduce'));
    await muted.cmd('chat join help');
    await f.cmd('chat join help');
    const act = await run(f, `mod mute ${muted.handle} --in help --for 3d --rule 1 --propose 30d`);
    const n = /Asked the court for 30 days: case (\d+)\./.exec(act.text)?.[1];
    expect(n, act.text).toBeTruthy();
    // It waits on the accused until they act, in their inbox too.
    const mine = (await run(muted, 'inbox')).text;
    expect(mine, mine).toContain(`A moderator asked the court to make your hold a sentence: case ${n!} — muted in`);
    expect((await run(muted, `court contest ${n!} it was a quote`)).text).toContain('Contested.');
    expect((await run(muted, 'inbox')).text).not.toContain('A moderator asked the court');

    const waits = `Case ${n!} is contested and awaits the court: \`court case ${n!}\`.`;
    const enter = async (): Promise<string> => {
      await signOut(founder!);
      founder = undefined;
      const s = await theFounder();
      await s.listen(1_500, { sinceDrain: true }).catch(() => '');
      return decoded(`${s.arrival()} ${s.allFrames().map((x) => String(x.body ?? '')).join(' ')}`);
    };
    for (const visit of ['the first', 'the second']) {
      const told = await enter();
      expect(told, `${visit}: ${told}`).toContain(waits);
    }
    expect((await run(founder!, `court decide ${n!} lift`)).text).toContain(`Case ${n!} decided`);
    expect(await enter()).not.toContain(`Case ${n!} is contested`);
    // The verdict is news to the one it was about.
    expect((await run(muted, 'inbox')).text).toContain(`The court decided case ${n!}: your mute in Help is lifted.`);
    muted.close();
  }, 300_000);

  it('13 · notify: five groups; toast, line and quiet on a kind, an app and a feed; every refusal', async () => {
    const said = async (line: string): Promise<string> => (await run(a, line)).text;
    // Two feeds ship with the test world, and one shares its word with an app.
    expect(await said('notify level calendar quiet')).toContain(
      'calendar could be the app or the channel /world/testbed/feeds/calendar. Name the channel by its path.',
    );
    expect(await said('notify level /world/testbed/feeds/calendar line')).toContain('calendar prints a line now.');
    expectOk(await a.cmd('chat leave feeds/calendar'));

    const all = await said('notify');
    expect(all, all).toMatch(/People Your notify rules \(top = highest precedence\):/);
    expect(all, all).toContain('Game mentions toast · replies toast · followed quiet · court toast · bills toast');
    expect(all, all).toContain('standing toast · headlines line · security toast (always)');
    expect(all, all).toContain('Apps messages toast · calendar line');
    expect(all, all).toContain('Feeds testbed-gazette line');
    expect(all, all).toContain('Log warn and above');

    expect(await said('notify level bills quiet')).toContain('bills waits in your inbox now.');
    expect(await said('notify level bills line')).toContain('bills prints a line now.');
    expect(await said('notify level bills toast')).toContain('bills prints a line and pops up now.');
    expect(await said('notify level calendar quiet')).toContain('calendar waits in your notifications now.');
    expect(await said('notify level testbed-gazette quiet')).toContain('testbed-gazette stays in its channel now.');
    expect(await said('notify level log error')).toContain('Your log prints error and above now. `log` still shows the rest.');
    expect(await said('notify level security quiet')).toContain('Security alerts always reach you.');
    expect(await said('notify level weather quiet')).toContain('Nothing called weather reaches you. `notify` lists what does.');
    expect(await said('notify level bills loud')).toContain('Pick toast, line or quiet.');
    expect(await said('notify level bills')).toContain('Pick toast, line or quiet.');
    expect(await said('notify level log loud')).toContain('Pick a log level: trace, debug, info, warn, error or fatal.');
    expect(await said('notify forward testbed-gazette on')).toContain('testbed-gazette also goes to your inbox now.');
    expect(await said('notify forward bills on')).toContain('bills is in your inbox already.');
    expect(await said('notify forward log on')).toContain('The log stays in the log. `log save <name>` keeps a copy.');
    const after = await said('notify');
    expect(after, after).toContain('Apps messages toast · calendar quiet');
    expect(after, after).toContain('Feeds testbed-gazette quiet, also to your inbox');
    expect(after, after).toContain('Log error and above');

    // ⭐ A feed's line at quiet is its channel's alone, and at toast pops up.
    a.clearCaptures();
    expectOk(await b.cmd('chat testbed-gazette the works are open w3feed'));
    expect((await frameSaying(a, 'w3feed')).tags ?? []).toContain('attention:quiet');
    expectOk(await a.cmd('notify level testbed-gazette toast'));
    a.clearCaptures();
    expectOk(await b.cmd('chat testbed-gazette and closed w3pop'));
    expect((await frameSaying(a, 'w3pop')).tags ?? []).toContain('attention:toast');

    // ⭐ A kind at quiet prints nothing live and waits in the inbox (step 14's rule, on a kind that files today).
    expectOk(await a.cmd('inbox read all'));
    expect(await said('notify level mentions quiet')).toContain('mentions waits in your inbox now.');
    a.clearCaptures();
    expectOk(await b.cmd(`chat help hush now @${a.handle} w3hush`));
    await neverSays(a, 'mentioned you in #help');
    expect(await said('inbox')).toContain(`1 ● ${opening(b)} mentioned you in #help`);
    expectOk(await a.cmd('notify level mentions toast'));
    expectOk(await a.cmd('notify level log warn'));

    // A word left out is answered with what the line needs.
    expect(await said('notify level')).toContain('Level of what? notify level <name> toast|line|quiet');
    expect(await said('notify forward')).toContain('Forward what? notify forward <app or feed> on|off');
    expect(await said('notify forward messages')).toContain('Forward what? notify forward <app or feed> on|off');
    expect(await said('notify forward messages perhaps')).toContain("'perhaps' is not one of on, off");
  });

  it('14 · a bill made quiet prints nothing live and is in inbox', async () => {
    const [seconder] = await capitalVoters();
    await clearLists(a);
    expect((await run(a, 'notify level bills quiet')).text).toContain('bills waits in your inbox now.');
    const quiet = await fileBill(a, 'A quiet bill');
    a.clearCaptures();
    expect((await run(seconder!, `bill second ${quiet}`)).text).toContain(`Seconded bill ${quiet}.`);
    await neverSays(a, `Your bill ${quiet}`);
    expect((await run(a, 'inbox')).text).toMatch(new RegExp(`1 ● Your bill ${quiet} was seconded by \\S+ · 0m`));
    // At toast it is said at once, pops up, and is read: it was shown in full.
    expect((await run(a, 'notify level bills toast')).text).toContain('bills prints a line and pops up now.');
    const loud = await fileBill(a, 'A loud bill');
    a.clearCaptures();
    expect((await run(seconder!, `bill second ${loud}`)).text).toContain(`Seconded bill ${loud}.`);
    const told = await frameSaying(a, `Your bill ${loud} was seconded by`);
    expect(told.tags ?? []).toContain('attention:toast');
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toMatch(new RegExp(`1 Your bill ${loud} was seconded by`));
    expect(inbox, inbox).toContain('Inbox — 1 unread');
  }, 180_000);

  it("14a · [staged] a private guild's bill: its author, away, is told its number and what happened to it, and nothing else", async () => {
    const f = await theFounder();
    const GUILD = { word: 'moderators', path: '/guild/moderators' };
    const people: Session[] = [];
    for (const who of ['author', 'second']) {
      const s = await Session.open(uniqueHandle(`inbox-g${who}`), { startLocation: PLAZA, accountAgeS: DAY_S });
      expectOk(await s.cmd('introduce'));
      expectOk(await f.cmd(`house appoint ${s.handle} to member at ${GUILD.path}`));
      people.push(s);
    }
    const [author, second] = people as [Session, Session];
    const n = await fileBill(author, 'Publish every tally w8guild', GUILD);
    await clearLists(author);
    await signOut(author);
    expect((await run(second, `bill second ${n} --in moderators`)).text).toContain(`Seconded bill ${n}.`);
    const back = await signIn(author.handle);
    expect(back.screens, back.told).toHaveLength(1);
    expect(back.screens[0]).toContain(`Your bill ${n} was seconded.`);
    // ⭐ B9: neither the title nor who seconded it came with the line.
    expect(back.screens[0]).not.toMatch(new RegExp(`w8guild|${second.handle}`, 'i'));
    expect((await run(back.s, 'inbox')).text).not.toMatch(new RegExp(`w8guild|${second.handle}`, 'i'));
    back.s.close();
    second.close();
  }, 120_000);

  it("15 · an author's test app, content only, notifies A who has it and not B; A uninstalls it and its entries go", async () => {
    expect((await run(a, 'apps install testbed-nudge')).text).toMatch(/You install Nudge/);
    a.clearCaptures();
    b.clearCaptures();
    expectOk(await a.cmd('score'));
    expectOk(await b.cmd('score'));
    const told = await frameSaying(a, 'Nudge: You looked yourself over.');
    // Its row asks to pop up; a pack's app is held to a line until A says more.
    expect(told.tags ?? []).not.toContain('attention:toast');
    await neverSays(b, 'You looked yourself over.');
    expect((await run(a, 'notifications')).text).toContain('Nudge · 0m You looked yourself over.');
    expect((await run(a, 'notify')).text).toContain('nudge line');
    expect((await run(b, 'notifications')).text).not.toContain('Nudge');
    expect((await run(a, 'notify level nudge quiet')).text).toContain('nudge waits in your notifications now.');
    expect((await run(a, 'apps uninstall nudge')).text).toMatch(/You uninstall Nudge/);
    const left = (await run(a, 'notifications')).text;
    expect(left, left).not.toContain('You looked yourself over.');
    // The messages stayed: they are another app's.
    expect(left, left).toContain('Messages ·');
    a.clearCaptures();
    expectOk(await a.cmd('score'));
    await neverSays(a, 'You looked yourself over.');
    expect((await run(a, 'notify level nudge line')).text).toContain('Nothing called nudge reaches you.');
  });

  it('16 · the Prime Minister posts --at-sign-in: A sees it once, on one character and not on a second', async () => {
    const pm = await theSpokesman();
    const two = uniqueHandle('inbox-two');
    const first = { characters: 2, character: 0 };
    await signOut((await signIn(two, PLAZA, first)).s);
    const up = await release(pm, '"Week 1: the inbox" --body "What is **new**." --kind changelog --at-sign-in');
    expect(up.text, up.text).toMatch(/Published release '[^']+'\.\s+Everyone sees the headline once when they next sign in\./);
    // Whoever is playing hears it as it goes out.
    await frameSaying(b, 'Week 1: the inbox (`press`)');
    const one = await signIn(two, PLAZA, first);
    expect(one.screens, one.told).toHaveLength(1);
    expect(one.screens[0]).toMatch(/Headlines\s+Week 1: the inbox \(`press`\)/);
    // It is no entry, and nobody's count.
    expect((await run(one.s, 'inbox')).text).toContain('Your inbox is empty.');
    expect(await counts(one.s)).toMatchObject({ unread: 0, total: 0 });
    await signOut(one.s);
    for (const character of [1, 0]) {
      const again = await signIn(two, PLAZA, { characters: 2, character });
      expect(again.told, `character ${character}: ${again.told}`).not.toContain('Week 1: the inbox');
      await signOut(again.s);
    }
    // ⭐ A newcomer is told nothing older than their account.
    const fresh = await Session.embody(uniqueHandle('inbox-fresh'));
    await fresh.listen(1_500).catch(() => '');
    expect(decoded(fresh.allFrames().map((x) => String(x.body ?? '')).join(' '))).not.toContain('Week 1: the inbox');
    fresh.close();
    expectOk(await pm.cmd(`press retract ${up.id}`));
  }, 180_000);

  it('17 · a security alert: two sign-ins, survives inbox read all, goes after inbox read <#> on every character', async () => {
    const pm = await theSpokesman();
    const two = uniqueHandle('inbox-alert');
    const play = (character: number): ReturnType<typeof signIn> => signIn(two, PLAZA, { characters: 2, character });
    await signOut((await play(0)).s);
    b.clearCaptures();
    const up = await release(pm, '"Change your Twitch password if you reused it here." --body "It was used **elsewhere**." --kind security');
    expect(up.text, up.text).toContain("A security alert: it stays on each player's sign-in screen until they read it.");
    // Whoever is playing is told at once, and their number rises.
    const live = await frameSaying(b, 'Security: Change your Twitch password if you reused it here.');
    expect(live.tags ?? []).toContain('attention:toast');
    expect(await counts(b)).toMatchObject({ alerts: 1 });
    const line = '! Security: Change your Twitch password if you reused it here. (`inbox read 1`)';
    for (const visit of ['the first', 'the second']) {
      const back = await play(0);
      expect(back.screens[0] ?? '', `${visit}: ${back.told}`).toContain(line);
      if (visit === 'the first') {
        await signOut(back.s);
        continue;
      }
      const inbox = (await run(back.s, 'inbox')).text;
      expect(inbox, inbox).toContain('Inbox — 1 unread');
      expect(inbox, inbox).toMatch(/1 ● Security: Change your Twitch password if you reused it here\. · \dm/);
      const all = (await run(back.s, 'inbox read all')).text;
      expect(all, all).toContain('1 security alert is still unread. Read it by its number.');
      expect(all, all).not.toContain('You mark');
      const read = (await run(back.s, 'inbox read 1')).text;
      expect(read, read).toMatch(/Security: Change your Twitch password if you reused it here\.\s+It was used .*elsewhere.*You mark 1 entry read\./s);
      expect((await run(back.s, 'inbox')).text).toContain('Your inbox is empty.');
      expect(await counts(back.s)).toMatchObject({ alerts: 0, total: 0 });
      await signOut(back.s);
    }
    for (const character of [1, 0]) {
      const after = await play(character);
      expect(after.told, `character ${character}: ${after.told}`).not.toContain('Security:');
      await signOut(after.s);
    }
    // B has not read it, and `retract` takes it off the screen for everybody.
    expect((await run(b, 'inbox')).text).toContain('1 ● Security:');
    expectOk(await pm.cmd(`press retract ${up.id}`));
    expect((await run(b, 'inbox')).text).not.toContain('Security:');
    expect(await counts(b)).toMatchObject({ alerts: 0 });

    // ⭐ Two at once: each one's own line opens it, whatever came after, and the listed numbers hold while they are read.
    b.clearCaptures();
    const first = await release(pm, '"The first." --body "About the first." --kind security');
    const told = await frameSaying(b, 'Security: The first.');
    const second = await release(pm, '"The second." --body "About the second." --kind security');
    await frameSaying(b, 'Security: The second.');
    const { runs } = (told.payload as { opens: { runs: string } }).opens;
    expect((await run(b, runs)).text).toContain('About the first.');
    const third = await release(pm, '"The third." --body "About the third." --kind security');
    await frameSaying(b, 'Security: The third.');
    expect((await run(b, 'inbox')).text).toMatch(/1 ● Security: The third\.[\s\S]*2 ● Security: The second\./);
    expect((await run(b, 'inbox read 1')).text).toContain('About the third.');
    expect((await run(b, 'inbox read 2')).text).toContain('About the second.');
    expect(await counts(b)).toMatchObject({ alerts: 0 });
    for (const one of [first, second, third]) expectOk(await pm.cmd(`press retract ${one.id}`));
  }, 240_000);

  it('18 · a publisher outside the executive is refused both', async () => {
    // B holds the testbed, and so fills its gazette's seat, and holds it.
    expectOk(await b.cmd(`house appoint me to editor at ${OUTSIDE}`));
    const plainly = await release(b, '"The works are open"', OUTSIDE);
    expect(plainly.id, plainly.text).not.toBe('');
    const headline = "Only the Prime Minister's office and the press office can put a headline on the sign-in screen.";
    const alert = "Only the Prime Minister's office and the press office can send a security alert.";
    expect((await release(b, '"Look here" --at-sign-in', OUTSIDE)).text).toContain(headline);
    expect((await release(b, '"Look here" --kind security', OUTSIDE)).text).toContain(alert);
    // Nor by editing one that is out.
    expect((await run(b, `press edit ${plainly.id} --at-sign-in`)).text).toContain(headline);
    expect((await run(b, `press edit ${plainly.id} --kind security`)).text).toContain(alert);
    a.clearCaptures();
    await neverSays(a, 'Look here', 300);
  }, 60_000);

  it('19 · A joins verdicts and is refused when posting; a verdict arrives; B, who did not join, sees nothing', async () => {
    const f = await theFounder();
    // Nobody hears a feed until they join it.
    expect((await run(a, 'notify')).text).not.toContain('verdicts');
    expect((await run(a, 'chat join verdicts')).text).toContain('Tuned in to /compact/court/verdicts.');
    expect((await run(a, 'notify')).text).toContain('verdicts line');
    expect((await run(a, 'chat list')).text).toContain('/compact/court/verdicts [public, read-only]');
    a.clearCaptures();
    expect((await run(a, 'chat verdicts nice one w8nice')).text).toContain('verdicts is read-only: only its holder posts there.');
    await neverSays(a, 'w8nice', 300);

    const muted = await Session.open(uniqueHandle('inbox-v'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await muted.cmd('introduce'));
    await muted.cmd('chat join help');
    await f.cmd('chat join help');
    const act = await run(f, `mod mute ${muted.handle} --in help --for 3d --rule 1 --propose 30d`);
    const n = /Asked the court for 30 days: case (\d+)\./.exec(act.text)?.[1];
    expect(n, act.text).toBeTruthy();
    expect((await run(muted, `court contest ${n!} it was a quote w8private`)).text).toContain('Contested.');
    // Notifications made of it so far are the court's and the accused's: the feed has nothing yet.
    await neverSays(a, `case ${n!}`, 500);
    a.clearCaptures();
    b.clearCaptures();
    expect((await run(f, `court decide ${n!} lift`)).text).toContain(`Case ${n!} decided`);
    const told = await frameSaying(a, `COURT · case ${n!} · `);
    expect(told.topic).toBe('speech.channel');
    const line = new RegExp(`\\[Verdicts\\] The Compact's court: COURT · case ${n!} · ${muted.handle} · mute in Help lifted`, 'i');
    expect(decoded(String(told.body))).toMatch(line);
    // ⭐ B9: the office speaks. Who decided it, and what was pleaded, are nowhere in the frame.
    expect(JSON.stringify(told)).not.toMatch(new RegExp(`${f.playerId}|speaker|commandId|w8private|statement`, 'i'));
    await neverSays(b, `COURT · case ${n!}`, 500);
    expect((await run(a, 'chat history verdicts')).text).toMatch(line);
    muted.close();
  }, 180_000);

  it("20 · a floor result reaches floor-results; forwarded, it is in A's inbox too", async () => {
    await shortFloor();
    const members = await capitalVoters();
    expect((await run(a, 'chat join floor-results')).text).toContain('Tuned in to /compact/legislature/floor-results.');
    expect((await run(a, 'notify forward floor-results on')).text).toContain('floor-results also goes to your inbox now.');
    expect((await run(a, 'notify')).text).toContain('floor-results line, also to your inbox');
    const n = await fileBill(a, 'A public result');
    expect((await run(members[0]!, `bill second ${n}`)).text).toContain(`Seconded bill ${n}.`);
    for (const v of members) expect((await run(v, `bill support ${n}`)).text).toContain(`You support bill ${n}.`);
    await advanceWallClock('40 minutes');
    expect((await run(members[1]!, 'chamber capital')).text).toMatch(new RegExp(`Waiting certification: .*bill ${n} `));
    await advanceWallClock('1 hour');
    a.clearCaptures();
    b.clearCaptures();
    expect((await run(members[1]!, `bill ${n}`)).text).toContain('Capital House: carried — certified');
    const said = `The Capital House's count on bill ${n} certified itself: carried`;
    const told = await frameSaying(a, said);
    expect(decoded(String(told.body))).toContain(`[Floor results] The legislature: ${said}`);
    expect(JSON.stringify(told)).not.toContain('speaker');
    await neverSays(b, said, 300);
    const inbox = (await run(a, 'inbox')).text;
    expect(inbox, inbox).toContain(`#floor-results: ${said}`);
    // Shown in full as it came, it is read; kept quiet, or away, it waits.
    expect(inbox, inbox).not.toMatch(new RegExp(`● #floor-results: The Capital House's count on bill ${n} `));

    const away = await fileBill(a, 'A result for the absent');
    expect((await run(members[0]!, `bill second ${away}`)).text).toContain(`Seconded bill ${away}.`);
    for (const v of members) expect((await run(v, `bill support ${away}`)).text).toContain(`You support bill ${away}.`);
    await clearLists(a);
    await signOut(a);
    await advanceWallClock('40 minutes');
    await run(members[1]!, 'chamber capital');
    await advanceWallClock('1 hour');
    expect((await run(members[1]!, `bill ${away}`)).text).toContain('Capital House: carried — certified');
    const back = await signIn(a.handle);
    a = back.s;
    // The sign-in screen has the bill's own news, and nothing of a feed.
    expect(back.told, back.told).not.toMatch(/floor-results|certified itself/);
    const kept = (await run(a, 'inbox')).text;
    expect(kept, kept).toContain(`● #floor-results: The Capital House's count on bill ${away} certified itself: carried`);
    expect((await run(a, 'notify forward floor-results off')).text).toContain('floor-results no longer goes to your inbox.');
  }, 600_000);

  it('21 · a holder sets a channel to holder and back to open: a reader is refused, then posts', async () => {
    const room = `w8room${RUN}`;
    for (const line of [`subject make ${room}`, `chat on ${room}`, `title readers /home/${a.playerId}/${room} public`]) {
      expectOk(await a.cmd(line));
    }
    b.clearCaptures();
    expectOk(await b.cmd(`chat ${room} before w8before`));
    const gutter = (await frameSaying(b, 'w8before')).meta?.frameId;
    expect((await run(a, `chat posting ${room} holder`)).text).toContain(`Only whoever holds ${room} can post there now.`);
    b.clearCaptures();
    expect((await run(b, `chat ${room} nice one w8refused`)).text).toContain(`${room} is read-only: only its holder posts there.`);
    // A line of theirs from before stays as it was.
    expect((await run(b, `chat edit ${String(gutter)} after w8edited`)).text).toContain(`${room} is read-only: only its holder posts there.`);
    // ⭐ Whoever heard the channel goes on hearing it (owner, 2026-12-28): B never joined it.
    b.clearCaptures();
    expectOk(await a.cmd(`chat ${room} news of the day w8holder`));
    await frameSaying(b, 'w8holder');
    expect((await run(b, 'notify')).text).toContain(`${room} line`);
    expect((await run(b, `chat posting ${room} open`)).text).toContain(`You do not hold the pen at /home/${a.playerId}/${room}.`);
    expect((await run(a, `chat posting ${room} open`)).text).toContain(`Anyone who reads ${room} can post there now.`);
    a.clearCaptures();
    expectOk(await b.cmd(`chat ${room} thank you w8open`));
    await frameSaying(a, 'w8open');
    out.room = room;
  }, 60_000);

  it('22 · [staged] a command is made to break: the shipped sentence, a reference, the same reference in log', async () => {
    // A recipe on B's ground, forced past the check a save makes, that anybody may name.
    const word = `inbox-sprocket-${RUN}`;
    await forceDocument(`/world/testbed/recipes/${word}`, 'recipe', {
      inputSlots: [{ type: 'iron', minGrade: 'legendary' }],
      outputTemplate: '/goods/test/thing/knife',
      baseGradeBand: 'shoddy',
    });
    const broke = `Something is wrong with the ${word} recipe\\. Whoever keeps it has been told\\.`;
    const breaks = async (s: Session): Promise<{ ref: string; log: string }> => {
      // ⭐ Said whatever their level, and once.
      expectOk(await s.cmd('notify level log fatal'));
      const { r, text } = await run(s, `fit ${word}`);
      expect(r.status, text).toBe('error');
      const said = [...text.matchAll(new RegExp(`${broke} Reference ([2-9A-Z]{4})\\. \\(\`log\`\\)`, 'g'))];
      expect(said, text).toHaveLength(1);
      const ref = said[0]![1];
      expect(s.diagnostics(), 'and nothing of it beside').not.toContain(ref);
      expectOk(await s.cmd('notify level log warn'));
      return { ref: ref!, log: (await run(s, 'log')).text };
    };
    // ⭐ A keeps nothing there: the reference alone, and nothing they were sent says more.
    const frames: string[] = [];
    a.observe((f) => frames.push(JSON.stringify(f)));
    const mine = await breaks(a);
    expect(mine.log, mine.log).toMatch(new RegExp(`Your log this session\\n[\\s\\S]*\\d\\d:\\d\\d error command: ${broke} Reference ${mine.ref}\\.`));
    expect(mine.log).not.toMatch(/shoddy|legendary|grade band/);
    expect(frames.join('\n'), 'the whole frames').toContain(`Reference ${mine.ref}`);
    expect(frames.join('\n')).not.toMatch(/shoddy|legendary|grade band/);
    // B holds the ground: what went wrong stands under the line.
    const theirs = await breaks(b);
    expect(theirs.ref).not.toBe(mine.ref);
    expect(theirs.log, theirs.log).toMatch(new RegExp(`error command: ${broke} Reference ${theirs.ref}\\. \\(\`log\`\\)\\s+.*'shoddy' is not a grade band`));
    // ⭐ And A's break had already told B, whose row it is: the diagnostics line, in B's log and in nobody else's.
    expect(theirs.log, theirs.log).toMatch(/error diagnostic\.content-error: ⚠ content-error: .*'shoddy' is not a grade band/);
    expect(theirs.log, 'a log is one person\'s').not.toContain(mine.ref);
  }, 60_000);

  it('23 · notify level log error silences a warning on screen; log still shows it', async () => {
    await run(a, 'say $w9seen');
    expect(a.diagnostics(), 'printed as it happens').toContain('unknown variable: $w9seen');
    expect((await run(a, 'notify level log error')).text).toContain('Your log prints error and above now. `log` still shows the rest.');
    const marked: string[] = [];
    a.observe((f) => {
      const { body, tags } = f as { body?: unknown; tags?: string[] };
      if (String(body).includes('unknown variable') && tags?.includes('attention:quiet')) marked.push(String(body));
    });
    const hushed = await run(a, 'say $w9hushed');
    expect(hushed.r.status).toBe('ok');
    expect(a.diagnostics(), 'the echo of the line, and no warning').toContain('say $w9hushed');
    expect(a.diagnostics()).not.toContain('unknown variable');
    expect(marked, 'delivered, and marked not to print').toHaveLength(1);
    const log = (await run(a, 'log')).text;
    expect(log, log).toMatch(/\d\d:\d\d warn shell: unknown variable: \$w9seen/);
    expect(log, log).toMatch(/\d\d:\d\d warn shell: unknown variable: \$w9hushed/);
    expectOk(await a.cmd('notify level log warn'));
  });

  it("24 · log save, the copy read back from A's home; B cannot read it; a guest is refused", async () => {
    expect((await run(a, 'log save wear-broke')).text).toContain('Saved your log to ~/logs/wear-broke.');
    expect((await run(a, 'log save wear-broke')).text).toContain('You already have a log called wear-broke. Pick another name.');
    const copy = (await run(a, 'cat ~/logs/wear-broke')).text;
    expect(copy, copy).toContain('unknown variable: $w9hushed');
    expect(copy, copy).toMatch(/error command: Something is wrong with the .* recipe\. Whoever keeps it has been told\. Reference [2-9A-Z]{4}\./);
    const peeked = await run(b, `cat /home/${a.playerId}/logs/wear-broke`);
    expect(peeked.r.status, peeked.text).not.toBe('ok');
    expect(peeked.text, peeked.text).not.toContain('w9hushed');
    const guest = await Session.guest();
    expect((await run(guest, 'log')).text).toContain('A guest has no log.');
    expect((await run(guest, 'log save x')).text).toContain('A guest has no home to keep a log in.');
    guest.close();
    const fresh = await Session.open(uniqueHandle('inbox-log'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expect((await run(fresh, 'log save x')).text).toContain('Your log is empty; there is nothing to save.');
    fresh.close();
  }, 60_000);

  it('24a · [staged] a death and the way back: one session, one log', async () => {
    const f = await theFounder();
    const mortal = await Session.open(uniqueHandle('inbox-mortal'), { startLocation: PLAZA, accountAgeS: DAY_S });
    await run(mortal, 'say $w9alive');
    await run(f, `testharness body-kill ${mortal.handle}`);
    await new Promise((r) => setTimeout(r, 3_000));
    const dead = (await run(mortal, 'log')).text;
    expect(dead, dead).toContain('unknown variable: $w9alive');
    await run(mortal, 'say $w9dead');
    // The body that asked is gone before its answer: the way back is read off what follows.
    await mortal.cmd('passage', { timeoutMs: 15_000 }).catch(() => null);
    const back = await run(mortal, 'log');
    expect(back.text, back.text).toMatch(/\$w9alive[\s\S]*\$w9dead/);
    expect((await run(mortal, 'look')).r.status).toBe('ok');
    mortal.close();
  }, 60_000);

  it('25 · [staged] a barred account at the door: its ban and its court notice, nothing else; a guest sees no news', async () => {
    const f = await theFounder();
    const barred = await Session.open(uniqueHandle('inbox-d'), { startLocation: PLAZA, accountAgeS: DAY_S });
    expectOk(await barred.cmd('introduce'));
    await barred.cmd('chat join help');
    // News of theirs that is no court's, for the door to leave unsaid.
    expectOk(await barred.cmd('chat help hello from d'));
    expectOk(await barred.cmd('notify level mentions quiet'));
    expectOk(await a.cmd(`chat help hey @${barred.handle} w5door`));
    await f.drainProse();
    f.clearCaptures();
    const pending = f.cmd(`mod ban ${barred.handle} --account --for 3d --rule 2`);
    const prompt = await f.awaitPrompt(20_000);
    f.answerPrompt(prompt.promptId, 'yes');
    const done = await pending;
    expectOk(done);
    const entry = /entry (\d+)/i.exec(decoded(`${await done.said()} ${await f.listen(600).catch(() => '')}`))?.[1];
    expect(entry).toBeTruthy();
    await new Promise((r) => setTimeout(r, 2_500));
    const atTheDoor = async (then?: (door: Session) => Promise<void>): Promise<string[]> => {
      const door = await Session.openAtDoor(barred.handle);
      await door.listen(2_000).catch(() => '');
      const said = door.allFrames().map((x) => decoded(String(x.body ?? ''))).filter((t) => t.trim() !== '');
      await then?.(door);
      door.close();
      await new Promise((r) => setTimeout(r, 1_500));
      return said;
    };
    let n = '';
    const first = await atTheDoor(async (door) => {
      n = /case (\d+)\. Your statement is on the record/.exec((await run(door, `court contest --entry ${entry!} it was my brother`)).text)?.[1] ?? '';
    });
    expect(first, first.join(' | ')).toHaveLength(1);
    expect(first[0]).toMatch(/You are banned from Saxonberg/);
    expect(n, 'the case').not.toBe('');
    expect((await run(f, `court decide ${n} vary 2d`)).text).toContain(`Case ${n} decided`);
    // ⭐ The verdict came while nobody of theirs could be told: it is said here, once.
    const second = await atTheDoor();
    expect(second, second.join(' | ')).toHaveLength(2);
    expect(second[0]).toMatch(/You are banned from Saxonberg/);
    expect(second[1]).toMatch(new RegExp(`The court decided case ${n}: your ban from .+ is varied to 2 days\\.`));
    const third = await atTheDoor();
    expect(third, third.join(' | ')).toHaveLength(1);
    const guest = await Session.guest();
    await guest.listen(2_000).catch(() => '');
    const heard = decoded(`${guest.arrival()} ${guest.allFrames().map((x) => String(x.body ?? '')).join(' ')}`);
    expect(heard, heard).not.toContain(SCREEN);
    expect((await run(guest, 'inbox')).text).toContain('Your inbox is empty.');
    guest.close();
  }, 240_000);

  it("26 · [staged] on air: nothing private of A's block, toast, bell, card or log on the overlay", async () => {
    // The streamer is somebody whose own lists fill while the overlay watches.
    const login = await onTheAir();
    expect(login).toContain('inboxhost');
    const heard: string[] = [];
    overlay!.on('message', (data) => heard.push(String(data)));
    // The two stand together to keep each other, wherever the steps before left B.
    await signOut(b);
    b = await Session.open(b.handle, { startLocation: PLAZA, ...B_SEAT });
    for (const s of [host!, b]) expectOk(await s.cmd('introduce'));
    expectOk(await host!.cmd(`contacts add ${b.handle} friends`));
    expectOk(await b.cmd(`contacts add ${host!.handle} friends`));
    const handle = host!.handle;
    await signOut(host!);
    expectOk(await b.cmd(`dm ${handle} the vault opens at nine w10air`));

    const back = await signIn(handle);
    host = back.s;
    expect(back.screens, back.told).toHaveLength(1);
    expect(back.screens[0]).toContain('Messages 1');
    host.clearCaptures();
    // A line and a pop-up as it comes, the two lists on their card, and the log on its own.
    expectOk(await b.cmd(`dm ${handle} and bring the ledger w10air`));
    const popped = await frameSaying(host, 'and bring the ledger');
    expect(popped.tags ?? []).toEqual(expect.arrayContaining(['attention:toast', 'privacy:private']));
    await run(host, 'say $w10air');
    for (const line of ['notifications', 'messages', 'inbox', 'log']) {
      const { text } = await run(host, line);
      const said = host.allFrames().filter((f) => f.topic === 'shell.result');
      expect(said.length, `${line} answered: ${text}`).toBeGreaterThan(0);
      // The stamp is what the streamer's own screen hides by.
      for (const f of said) expect(f.tags ?? [], `${line}: ${String(f.body)}`).toContain('privacy:private');
      const cards = [...host.envelopesOf('card-opened'), ...host.envelopesOf('card-touched')] as { cardId?: string; private?: boolean }[];
      for (const c of cards.filter((x) => x.cardId === 'notifications' || x.cardId === 'log')) expect(c.private, line).toBe(true);
    }
    // The overlay is listening, and was told of none of it.
    expectOk(await host.cmd('rodney segment w10public'));
    const until = Date.now() + 15_000;
    while (!heard.some((h) => h.includes('w10public'))) {
      if (Date.now() > until) throw new Error(`the overlay heard nothing of the segment: ${heard.length} frames`);
      await new Promise((r) => setTimeout(r, 250));
    }
    // (Which verb the streamer last typed is the overlay's to know, as it always was: never a word of the answer.)
    const leaked = heard.filter((h) => /w10air|vault|ledger|were away|unread/i.test(h));
    expect(leaked, leaked.join('\n')).toEqual([]);
  }, 240_000);

  it('27 · restart the world: lists, reads, levels, forwarding, feeds and the saved log as they were; the log empty', async () => {
    // Something read, something not, in each list; a level of each kind, a forward, a feed.
    await clearLists(a);
    await run(a, 'say $w9before');
    expect((await run(a, 'log save before-the-restart')).text).toContain('Saved your log to ~/logs/before-the-restart.');
    for (const line of ['notify level messages quiet', 'notify forward messages on', 'notify level bills quiet', 'notify level mentions quiet', 'notify level log info']) {
      expectOk(await a.cmd(line));
    }
    expectOk(await b.cmd(`chat help before the restart @${a.handle} w9mention`));
    expectOk(await b.cmd(`dm ${a.handle} still here w9dm`));
    const reads = async (): Promise<string[]> => {
      const out: string[] = [];
      // Ages move on, so they are left out of the comparison.
      for (const line of ['inbox', 'notifications', 'messages', 'notify', 'cat ~/logs/before-the-restart']) {
        out.push((await run(a, line)).text.replace(/ · \d+[mhd]/g, ''));
      }
      return out;
    };
    const before = await reads();
    expect(before[0], before[0]).toMatch(/Inbox — 2 unread/);
    expect(before[1], before[1]).toMatch(/Notifications — 1 unread/);
    expect(before[3], before[3]).toMatch(/Log info and above/);
    expect(before[3], before[3]).toMatch(/also to your inbox/);
    expect(before[4], before[4]).toContain('$w9before');
    expect((await run(a, 'log')).text).toContain('Your log this session');
    for (const s of [a, b, founder, host, ...voters]) if (s?.isOpen()) s.close();
    overlay?.close();
    await new Promise((r) => setTimeout(r, 2_500));
    await restartWorld();
    // Nobody signed in before it is any longer: whoever needs them opens them again.
    founder = undefined;
    host = undefined;
    a = (await signIn(a.handle)).s;
    b = await Session.open(b.handle, { startLocation: PLAZA, ...B_SEAT });
    await run(a, 'wake'); // slept through the restart
    // The sign-in screen read nothing for them: both kinds are counted, or quiet.
    const after = await reads();
    after.forEach((text, i) => expect(text, `${String(i)}: ${text}`).toBe(before[i]));
    expect((await run(a, 'log')).text).toContain(
      'Your log is empty. It keeps what the game told you about its own workings since you signed in.',
    );
    for (const line of ['notify level messages toast', 'notify forward messages off', 'notify level bills toast', 'notify level mentions toast', 'notify level log warn']) {
      expectOk(await a.cmd(line));
    }
  }, 2_400_000);

  it('28 · a default follower of an ordinary channel gets its lines and @here after signing in (#399)', async () => {
    // A's channel is live already: its last line was B's.
    const c = await Session.open(uniqueHandle('inbox-late'), { startLocation: MARKET, accountAgeS: DAY_S });
    // Before any line since: a person tip knows they share the channel. B stands elsewhere.
    const b1 = await b.queryOne('me', 'ref');
    expect((await c.personTip(`#${b1?.stuffId ?? ''}`)).tip, 'a tip about somebody on a channel they share').not.toBeNull();
    c.clearCaptures();
    expectOk(await a.cmd(`chat ${out.room} hello the late w8late`));
    await frameSaying(c, 'w8late');
    expectOk(await a.cmd(`chat ${out.room} @here now w8here`));
    await frameSaying(c, 'w8here');
    await frameSaying(c, `mentioned you in #${out.room}`);
    // Told at once only: `@here` files nothing.
    expect((await run(c, 'inbox')).text).toContain('Your inbox is empty.');
    c.close();
  }, 60_000);

  it("29 · the phone's home screen: every app has a tile; the test app's appears and goes; phone off shows the fix", async () => {
    /** The card's phone tab, as the next envelope that carries it says it. */
    const screenAfter = async (line: string): Promise<AppScreen> => {
      expectOk(await a.cmd(line));
      type Carries = { payload?: { kind: string; answer: NotificationsAnswer } };
      const until = Date.now() + 10_000;
      for (;;) {
        const all = [...a.envelopesOf<Carries>('card-opened'), ...a.envelopesOf<Carries>('card-touched')].filter((e) => e.payload?.kind === 'notifications');
        const last = all[all.length - 1]?.payload?.answer;
        if (last !== undefined) return last.phone;
        if (Date.now() > until) throw new Error(`${line} opened no notifications card`);
        await new Promise((r) => setTimeout(r, 200));
      }
    };
    /** What the open card is sent next, with nothing typed for it. */
    const pushed = async (holds: (screen: AppScreen) => boolean, what: string): Promise<AppScreen> => {
      type Delta = { changes: { key: string; fields: NotificationsAnswer }[] };
      const until = Date.now() + 15_000;
      for (;;) {
        for (const e of a.envelopesOf<Delta>('subscription-delta')) {
          for (const c of e.changes) if (c.key === 'answer' && c.fields.phone !== undefined && holds(c.fields.phone)) return c.fields.phone;
        }
        if (Date.now() > until) throw new Error(`the open card was never sent ${what}`);
        await new Promise((r) => setTimeout(r, 200));
      }
    };

    const screen = await screenAfter('notifications');
    const listed = /Installed: ([^.]+)\./.exec((await run(a, 'apps')).text)?.[1]?.split(', ') ?? [];
    expect(listed.length).toBeGreaterThan(3);
    expect(screen.apps.map((t) => t.name)).toEqual(listed);
    expect(screen.heading, 'the carrier by its own name').toMatch(/\w/);
    expect(screen.more).toBe('apps');
    const tile = (s: AppScreen, name: string): AppScreen['apps'][number] | undefined => s.apps.find((t) => t.name === name);
    expect(tile(screen, 'Calendar')?.opens).toBe('calendar');
    expect(tile(screen, 'Messages')?.opens).toBe('messages');
    // The Clock names no one command, so it offers what it gives to type.
    expect(tile(screen, 'Clock')?.opens).toBeUndefined();
    expect(tile(screen, 'Clock')?.commands.map((c) => c.verb)).toEqual(['timer', 'stopwatch', 'alarm']);

    // ⭐ The card is open: an app installed, its word, and its going each reach it.
    a.clearCaptures();
    expect((await run(a, 'apps install testbed-nudge')).text).toMatch(/You install Nudge/);
    await pushed((s) => tile(s, 'Nudge') !== undefined, 'the new tile');
    expectOk(await a.cmd('notify level nudge quiet'));
    a.clearCaptures();
    expectOk(await a.cmd('score'));
    const told = await pushed((s) => (tile(s, 'Nudge')?.unread ?? 0) > 0, "the app's unread");
    expect(told.entries[0]).toMatchObject({ app: 'Nudge', unread: true, reads: 'notifications read 1', opens: { runs: 'score' } });
    expectOk(await a.cmd('apps uninstall nudge'));
    await pushed((s) => tile(s, 'Nudge') === undefined, 'the tile going');

    // Off: the reason and the fix, and nothing else.
    a.clearCaptures();
    expectOk(await a.cmd('switch phone off'));
    const off = await pushed((s) => s.refusal !== undefined, 'the refusal');
    expect(decoded(off.refusal ?? '')).toMatch(/^Notifications can't reach your line: your .+ is off — `switch .+ on`/);
    expect([off.apps, off.entries, off.heading]).toEqual([[], [], undefined]);
    a.clearCaptures();
    expectOk(await a.cmd('switch phone on'));
    expect((await pushed((s) => s.refusal === undefined, 'the screen again')).apps.map((t) => t.name)).toEqual(listed);
  }, 120_000);

  it('30 · with somebody inside a circle: an alert reaches everybody, what is sent them is kept, and what they send comes out', async () => {
    const pm = await theSpokesman();
    // They and B meet, and keep each other. Then they ask for a job: its answer is a house's message, and comes while they are inside.
    const handle = uniqueHandle('inbox-in');
    let c = await Session.open(handle, { startLocation: PLAZA, accountAgeS: DAY_S });
    for (const s of [b, c]) expectOk(await s.cmd('introduce'));
    expectOk(await c.cmd(`contacts add ${b.handle} friends`));
    expectOk(await b.cmd(`contacts add ${handle} friends`));
    await signOut(c);
    c = await Session.open(handle, { startLocation: MARKET, accountAgeS: DAY_S });
    const app = await applyToChandlery(c, 'Market Street hands', ['runner', 'Tuesdays']);
    await signOut(c);
    // Holding the phone rows, they may stand one up in there: their own phone stays with the body they leave.
    c = await Session.open(handle, { startLocation: BEDROOM, accountAgeS: DAY_S, parcels: [GEAR] });
    await arrive(c);
    expectOk(await c.cmd('chat join help'));
    expectOk(await c.cmd('chat help hello from the wardrobe'));
    for (const s of [b, c]) await clearLists(s);
    const crossed = await run(c, 'go wardrobe');
    expect(crossed.r.status, crossed.text).toBe('ok');
    expect((await run(c, 'look')).text).toMatch(/bare circle floor/i);

    // ⭐ One person in a circle, and everybody is still told: them too.
    for (const s of [b, c]) s.clearCaptures();
    await release(pm, '"Check who can read your mail." --body "Look at your own settings." --kind security');
    for (const s of [b, c]) await frameSaying(s, 'Security: Check who can read your mail.');

    // To them, from outside: each is said in there as it comes.
    const dm = await run(b, `dm ${handle} the kettle is on w30dm`);
    expect(dm.r.status, dm.text).toBe('ok');
    await frameSaying(c, 'the kettle is on w30dm');
    expectOk(await b.cmd(`chat help @${handle} look here w30mention`));
    await frameSaying(c, 'mentioned you in #help');
    expect((await run(b, `house decline ${app} at chandlery`)).text).toMatch(/Declined .+ for runner at the testbed chandlery\./i);
    await frameSaying(c, "Message from");

    // From them, out: an answer, and a message that names its reader. With no phone in there, the line does not reach them.
    expect((await run(c, `dm ${b.handle} anybody w30none`)).text).toMatch(/reaches your line/);
    expectOk(await c.cmd(`clone ${GEAR}/hollis-pal`));
    await c.cmd('get phone');
    b.clearCaptures();
    const answered = await run(c, 'reply on my way w30reply');
    expect(answered.r.status, answered.text).toBe('ok');
    await frameSaying(b, 'on my way w30reply');
    const said = await run(c, `dm ${b.handle} @${b.handle} from in here w30out`);
    expect(said.r.status, said.text).toBe('ok');
    await frameSaying(b, 'from in here w30out');
    await frameSaying(b, 'mentioned you in a direct message');
    const kept = (await run(b, 'messages')).text;
    expect(kept, kept).toContain('on my way w30reply');
    expect(kept, kept).toContain('from in here w30out');
    expect((await run(b, 'inbox')).text).toContain('mentioned you in a direct message');

    // Out again, all of it is on their lists, read as it was shown.
    const left = await run(c, 'go out');
    expect(left.r.status, left.text).toBe('ok');
    const messages = (await run(c, 'messages')).text;
    expect(messages, messages).toContain('the kettle is on w30dm');
    expect(messages, messages).toMatch(/testbed chandlery/i);
    expect((await run(c, 'inbox')).text).toContain('mentioned you in #help');
    // ⭐ And a word of theirs still answers whoever wrote.
    b.clearCaptures();
    expectOk(await c.cmd('reply out now w30again'));
    await frameSaying(b, 'out now w30again');
    c.close();
  }, 300_000);

  it('31 · somebody hooded writes: the line, the list, the card, the document and `reply` name nobody, hood on or off', async () => {
    const hooded = await Session.open(uniqueHandle('inbox-hood'), { startLocation: PLAZA, accountAgeS: DAY_S });
    const reader = await Session.open(uniqueHandle('inbox-read'), { startLocation: PLAZA, accountAgeS: DAY_S });
    // They know each other, and keep each other: a name is there to be let slip.
    for (const s of [hooded, reader]) expectOk(await s.cmd('introduce'));
    expectOk(await reader.cmd(`contacts add ${hooded.handle} friends`));
    expectOk(await hooded.cmd(`contacts add ${reader.handle} friends`));
    const names = [hooded.handle, String(hooded.playerId)];
    expect(names[1], 'who they are is known to the drive').toMatch(/\w{6}/);
    /** Nothing in `what` says who it was. */
    const namesNobody = (where: string, what: unknown): void => {
      const text = (typeof what === 'string' ? what : JSON.stringify(what)).toLowerCase();
      for (const name of names) expect(text.includes(name.toLowerCase()), `${where} names ${name}: ${text}`).toBe(false);
    };
    await hand(hooded, '/goods/clothing/thing/hood');
    expectOk(await hooded.cmd('wear hood'));
    await expect.poll(async () => (await run(hooded, 'inventory')).text, { timeout: 60_000, interval: 1_000 }).toMatch(/Worn:[^.]*hood/i);

    reader.clearCaptures();
    const sent = await run(hooded, `dm ${reader.handle} @${reader.handle} you were seen w31`);
    expect(sent.r.status, sent.text).toBe('ok');
    const live = await frameSaying(reader, 'you were seen w31');
    expect(decoded(String(live.body))).toMatch(/hooded figure .*→ you:/i);
    await frameSaying(reader, 'mentioned you in a direct message');
    namesNobody('what they were sent', reader.allFrames());

    /** Every way in to what was kept. */
    const looksThroughIt = async (when: string): Promise<void> => {
      const seen: unknown[] = [];
      type Carries = { payload?: { kind: string } };
      let cards = 0;
      const asks = async (line: string): Promise<string> => {
        const { text } = await run(reader, line);
        const opened = [...reader.envelopesOf<Carries>('card-opened'), ...reader.envelopesOf<Carries>('card-touched')];
        cards += opened.filter((e) => e.payload?.kind === 'notifications').length;
        seen.push(text, reader.allFrames(), opened, reader.envelopesOf('subscription-delta'));
        return text;
      };
      const listed = await asks('messages');
      expect(listed, listed).toMatch(/A hooded figure · .*you were seen w31/);
      expect(await asks('messages read 1')).toContain('A hooded figure');
      const inbox = await asks('inbox');
      expect(inbox, inbox).toContain('A hooded figure mentioned you in a direct message');
      expect(await asks('notifications')).toContain('A hooded figure');
      expect(cards, 'the card came with what it shows').toBeGreaterThan(0);
      namesNobody(`${when}: a list or its card`, seen);
      // The documents themselves, which are the reader's own to read.
      for (const list of ['phone', 'inbox']) {
        const kept = (await run(reader, `cat ~/${list}/1`)).text;
        expect(kept, kept).toMatch(/kind:\s+notice/);
        expect(kept, kept).toContain('A hooded figure');
        namesNobody(`${when}: cat ~/${list}/1`, kept);
      }
    };
    await looksThroughIt('hood on');
    // Answered while they are what they look like.
    hooded.clearCaptures();
    const back = await run(reader, 'reply who are you w31who');
    expect(back.r.status, back.text).toBe('ok');
    expect(back.text, back.text).toMatch(/→ .*hooded figure.*who are you w31who/i);
    namesNobody('the reply', back.text);
    await frameSaying(hooded, 'who are you w31who');

    // Off comes the hood, in front of them: nothing kept says whose it was, and nobody is answered.
    expectOk(await hooded.cmd('remove hood'));
    // ⚠ Put down as well: one held in the hand still reads as worn.
    expectOk(await hooded.cmd('drop hood'));
    expect((await run(reader, `look ${hooded.handle}`)).r.status, 'they stand there as themselves').toBe('ok');
    await looksThroughIt('hood off');
    hooded.clearCaptures();
    const none = await run(reader, 'reply it was you w31late');
    expect(none.text, none.text).toContain("You haven't received any DMs to reply to.");
    namesNobody('the refusal', none.text);
    // Nor after a sign-in, from what is kept.
    await signOut(reader);
    const again = (await signIn(reader.handle)).s;
    const later = await run(again, 'reply it was you w31later');
    expect(later.text, later.text).toContain("You haven't received any DMs to reply to.");
    await neverSays(hooded, 'it was you', 1_000);
    for (const s of [hooded, again]) s.close();
  }, 240_000);
});
