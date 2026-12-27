/**
 * ⭐⭐ **Moderation go-live — the blocking drive** (the moderation-go-live
 * build; docs/requirements/moderation-go-live-requirements.md § The drive),
 * against the real socket.
 *
 * Built a wave at a time: each wave adds the steps it makes true, and W10
 * completes the file (the restart, B2). Landed so far:
 *
 * - **W1** — step 9 less the report (the report is W5's way in, so the mute
 *   here is by name, `--in help`), step 10 (by gutter number, uncited, then
 *   cited; a second act left uncited), step 11 (the sanction clock moved
 *   past the end frees the line with nothing written; `--extend` and
 *   `--lift` each append).
 * - **W2** — step 12 (a realm-wide `--emote-only` hold: catalog emotes and a
 *   manner from the vocabulary pass; an outside manner, `say`, `dm`, a
 *   free-form `emote` and a forum post are refused; Bea's manners stay
 *   free).
 * - **W3** — step 13 (the founder `mod delete`s one of Iffy's lines by gutter
 *   number: Bea and Cal, who saw it, get the retraction live; Cal signs out
 *   and back in and the record's backfill carries the replacement; the log
 *   records it).
 * - **W4** — steps 14–17: an eject out of the testbed building to the plaza
 *   (not the lounge) and back in; a place ban that puts Iffy out and refuses
 *   the walk in; an account ban confirmed on the evidence, which ends Iffy's
 *   session and holds the account at the door; a second seat refused a
 *   sentence and its three-week mute cut to the backstop; a network ban on
 *   the signed-out Iffy (found by stored name) that refuses a new account
 *   from Iffy's address and lets Cal, already in good standing there, in —
 *   the address on no seat's screen, and on the operator's script.
 *
 * - **W5** — step 1 (the conduct code and the public log on the web,
 *   anonymous, and `conduct` in the game — `help conduct` until W11), step 8 (Bea reports Iffy's
 *   line in Help by gutter number: filed, and nothing more; the founder's
 *   `mod entry <#>` carries the line; Iffy hears nothing), step 9 now FROM
 *   the report (`mod mute --report <#>`), step 18 (Iffy contests the account
 *   ban from the sign-in screen — `court contest --entry`, since the court
 *   build retired the appeal into the court: a case, contested, on the
 *   founder's docket; step 24 reads it back after the restart).
 *
 * - **W6** — steps 4–7 (the host's filter over the fixture of INVENTED
 *   tokens — `zorp`, with `Scunzorpe` the Scunthorpe case — in Help, spaced
 *   and look-alike, as a character's name and a list's, and exempt in a 1:1
 *   DM; three refusals flag; a flood slowed, ending itself, its held line
 *   released and the slowdown marked a false positive — both in the log —
 *   and the first-hour dials tuned for the rest of the drive; a first-hour
 *   link refused while Bea's, an older account's, is delivered) and step 22
 *   (a spike of lines, then of first-hour accounts, drops Help into slow
 *   mode and then emote-only, each flagged, each ended by the founder).
 *   ⚠ Written, NOT run in W6 (no world boots in this phase).
 *
 * - **W7** — step 19 (Cal first keeps Bea — `contacts add <bea> friends`;
 *   Bea ignores Cal: his `say` beside her never reaches her, his own echo is
 *   unchanged and Dee still hears him; Bea blocks Cal: a `dm`, an emote
 *   from elsewhere and a group DM each read, word for word, as the same act
 *   at a name nobody in the world has — and none reaches Bea).
 *   ⚠ Written, NOT run in W7 (no world boots in this phase).
 *
 * - **W8** — steps 20, 21, 23 over the STAGED Twitch (`/auth/test-twitch`:
 *   the running relay's `TwitchClient` talks to a fake Twitch over its
 *   injected transport): a linked chatter's line relays to Bea and to the
 *   host's overlay; Twitch's delete retracts it from both; Twitch's ban of
 *   the chatter retracts their lines; an unlinked chatter's filtered word
 *   reaches neither, and once muted by `twitch:<login>` their next line
 *   reaches nobody; the founder — linked, staged as one of the host's Twitch
 *   mods — is asked *also on Twitch* and the timeout is recorded, while Dee
 *   (not a Twitch mod) is not asked; the muted linked player's `tune` post
 *   is refused.
 *   ⚠ Written, NOT run in W8 (no world boots in this phase).
 *
 * - **W9** — step 3 (`chat list` shows Help and neither Global nor Chat;
 *   neither answers `chat join`). That they stay gone after a second boot
 *   is step 24's restart (W10).
 *   ⚠ Written, NOT run in W9 (no world boots in this phase).
 *
 * - **W11** — the verbs folded under nouns (the owner): a seat's acts are
 *   `mod mute|eject|ban|delete`, its queue `mod` / `mod entry <#>` /
 *   `mod dismiss` / `mod dial`; anyone's `conduct` (the code),
 *   `conduct report|log|mine` (`appeal` retired into `court contest`, the
 *   court build); `contacts ignore|block`. Step 18 also
 *   proves the door refuses `conduct report`.
 *   ⚠ Rewritten, NOT run in W11 (no world boots in this phase).
 *
 * People: the founder (operator, Prime Minister, the jury pool's founding
 * pool of one and — ex officio — High Constable, by default), Iffy (the
 * offender), Bea (an ordinary player).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=840000 npx vitest run
 * tests/moderation-go-live.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { Session, declareFile, uniqueHandle, plain, expectOk, restartWorld, PLAZA, EXITS, SERVER_URL } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  'writes moderation record rows — the record is append-only and a nightly ' +
  'reset keeps it — and moves the sanction clock';

/**
 * ⭐ The jury is account tenure (archive D14): with `court.juryTenure` unset,
 * only the oldest account sits. The founder's account is aged to the
 * harness's limit (ten years) so it is the oldest whatever else the test
 * world holds.
 */
const JUROR_AGE_S = 10 * 365 * 86_400;

declareFile({
  file: 'moderation-go-live.dirty.wire.test.ts',
  // `saxonberg` ships the Moderators' Guild a constable is hired from (hiring W4; alpha-places D23).
  packs: ['platform', 'test-fixtures', 'generic-objects', 'saxonberg'],
  dirtyReason: DIRTY_REASON,
});

const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

/** The refusal reason a dispatch carried, if any. */
function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (
      n.kind === 'refused' ||
      n.kind === 'command-rejected' ||
      n.kind === 'controller-rejected' ||
      n.kind === 'validator-failed'
    ) {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** Run a line and return everything it said. */
async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Every frame body `s` has received on `topic` since its last clear. */
function bodies(s: Session, topic: string): string {
  return squash(s.framesOf(topic).map((f) => String(f.body ?? '')).join(' '));
}

/** The entry number an act's answer gives (`Entry 12: …`). */
function entryOf(text: string): number {
  const n = /Entry (\d+):/.exec(text)?.[1];
  if (!n) throw new Error(`no entry number in: ${text}`);
  return Number(n);
}

/**
 * A person as MQL names them by identity (`#<stuffId>`): to a stranger a
 * person is "a human", and a test handle is no keyword a binder matches —
 * the tropes drive's convention.
 */
async function idOf(s: Session): Promise<string> {
  const me = await s.query('me', { fields: 'ref' });
  return `#${String((me[0] as { stuffId?: unknown } | undefined)?.stuffId ?? '')}`;
}

/** An identity nobody in the world has: the stranger every block must read as. */
const nobodyId = (): string => `#nobody${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** The server package, where the operator's address script runs (with the world's own `.env`). */
const SERVER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'server');
/** The testbed's building — the bank, the hall and the shop (scaffold.ts). */
const BUILDING_EXTENT = '/world/testbed/building';
/**
 * ⭐ Iffy's network address: a TEST-NET-3 address of this run's own, never the
 * machine's — every test account signs up from localhost, and a network ban
 * on that would refuse every account the rest of the world makes.
 */
const IFFY_ADDR = `203.0.113.${(Date.now() % 250) + 1}`;

let founder: Session;
let iffy: Session;
let bea: Session;
let cal: Session;
let dee: Session | undefined;
let iffyName = '';
let beaName = '';
let calName = '';
let beaId = '';
const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
};

/* ─── the staged Twitch (W8) ─── */

/** A run-unique suffix for staged Twitch logins and message ids. */
const RUN = String(Date.now() % 1_000_000);

/** Drive Twitch's side of the wire (`TestHooks.stageTwitch`). */
async function twitch(op: string, spec: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const res = await fetch(`${SERVER_URL()}/auth/test-twitch`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op, ...spec }),
  });
  const out = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`test-twitch ${op} failed (${res.status}): ${JSON.stringify(out)}`);
  return out;
}

/** The Twitch user id `test-login` gives a handle's linked account. */
const twitchIdOf = (handle: string): string => `e2e:${handle.replace(/[^a-z0-9_-]/gi, '').toLowerCase()}`;

/** Poll until `ok` answers true, or fail after `ms`. */
async function until(what: string, ok: () => Promise<boolean>, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** An envelope off the overlay socket. */
type OverlayEnvelope = { type?: string; relayId?: string; text?: string; body?: string };

/** The host's overlay — the broadcast socket opened with their own token, as OBS opens it. */
class Overlay {
  readonly heard: OverlayEnvelope[] = [];
  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => this.heard.push(JSON.parse(String(data)) as OverlayEnvelope));
  }

  static async open(token: string): Promise<Overlay> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    return new Overlay(ws);
  }

  async await(what: string, match: (e: OverlayEnvelope) => boolean, ms = 15_000): Promise<OverlayEnvelope> {
    let hit: OverlayEnvelope | undefined;
    await until(`the overlay to hear ${what}`, async () => (hit = this.heard.find(match)) !== undefined, ms);
    return hit!;
  }

  close(): void {
    this.ws.close();
  }
}

let host: Session | undefined;
let tess: Session | undefined;
let overlay: Overlay | undefined;
let hostLogin = '';
let tessLogin = '';
let tessHandle = '';

/** Entries this run must end: lifted in afterAll so a rerun starts clean. */
const live: number[] = [];
/** Automod dials this run tuned (handed back in afterAll). */
const tuned: string[] = [];
/** Settings this run configured, and the shipped value each goes back to. */
const configured = new Map<string, string>();

suite('moderation go-live — the gate, mute, emote-only, delete, eject, ban, report and contest (W1–W5)', () => {
  beforeAll(async () => {
    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
    iffyName = uniqueHandle('mgl-iffy');
    iffy = await Session.open(iffyName, { startLocation: PLAZA, forwardedFor: IFFY_ADDR });
    beaName = uniqueHandle('mgl-bea');
    // Bea and Cal are established accounts (a day old); Iffy is in their
    // first hour — automod's first-hour limits are step 7's (W6).
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    calName = uniqueHandle('mgl-cal');
    cal = await Session.open(calName, { startLocation: PLAZA, accountAgeS: 86_400 });
    for (const s of [founder, iffy, bea]) await s.cmd('chat join help');
    // They meet in the plaza: a `dm` or `contacts add` by name finds only a
    // person you know (identity.md) — a stranger is "not found".
    for (const s of [iffy, bea, cal]) expectOk(await s.cmd('introduce'));
    beaId = await idOf(bea);
    await founder.cmd('testharness sanction-clock clear');
  }, 300_000);

  afterAll(async () => {
    for (const n of live) await founder?.cmd(`mod mute --entry ${n} --lift`).catch(() => undefined);
    // The dials this run tuned or configured go back (W6).
    for (const dial of tuned) await founder?.cmd(`mod dial ${dial} --to setting`).catch(() => undefined);
    for (const [key, value] of configured) await founder?.cmd(`testharness setting ${key} ${value}`).catch(() => undefined);
    await founder?.cmd('testharness sanction-clock clear').catch(() => undefined);
    overlay?.close();
    for (const s of [founder, iffy, bea, cal, dee, host, tess]) if (s?.isOpen()) s.close();
    console.log(`\n── moderation-go-live drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 1 [instant · player] — signed out, the conduct code and the public log read on the web; `conduct` reads the same code in the game (W11)', async () => {
    const code = await fetch(`${SERVER_URL()}/api/conduct`, { credentials: 'omit' });
    expect(code.status).toBe(200);
    expect(code.headers.get('set-cookie')).toBeNull();
    const body = (await code.json()) as { title: string; rules: Array<{ number: number; title: string }> };
    expect(body.title).toBe('Saxonberg Conduct Code');
    expect(body.rules.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const log = await fetch(`${SERVER_URL()}/api/moderation/log`, { credentials: 'omit' });
    expect(log.status).toBe(200);
    const rows = (await log.json()) as Array<Record<string, unknown>>;
    expect(Array.isArray(rows)).toBe(true);
    // A fresh world's log is empty; a reused one carries earlier runs' acts
    // — either way, no row carries a person.
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(['act', 'at', 'class', 'court', 'entry', 'lifted', 'line', 'rule', 'seat', 'until', 'where']);

    const help = await say(founder, 'conduct', 1_000);
    expect(help.text, help.text).toMatch(/Go after ideas, not people/);
    expect(help.text, help.text).toMatch(/Play your own character/);
    note(`1 green: 8 rules on the web and in \`conduct\`; the log read anonymously (${rows.length} row(s))`);
  }, 60_000);


  it('step 2 [instant · player] — the founder looks up the office: the High Constable, vacant with its duties with the Prime Minister, owning the Constabulary, reaching the realm', async () => {
    const roster = await say(founder, 'office list');
    expectOk(roster.r);
    expect(roster.text, roster.text).toMatch(/High Constable/);
    expect(roster.text, roster.text).toMatch(/High Constable \[executive\/established\] — vacant · duties with the Prime Minister/);
    // The seat reaches the realm: the realm queue answers (bare `mod`), and a realm act is in reach.
    const queue = await say(founder, 'mod');
    expect(reasonOf(queue.r), JSON.stringify(queue.r.notes)).toBeNull();
    note('2 green: `office list` shows the High Constable vacant, duties with the Prime Minister; the realm queue answers the seat');
  }, 60_000);

  it('step 3 [instant · player] — `chat list`: Help is there; Global and Chat are gone', async () => {
    await founder.drainProse();
    const text = plain(await (await founder.cmd('chat list')).said());
    const listed = text
      .split('\n')
      .map((l) => /^\s*(\S.*?)\s+\[/.exec(l)?.[1]?.toLowerCase())
      .filter((n): n is string => !!n);
    // ⭐ A channel is listed by its subject's path (floor W2, D19) — Help's
    // is the Post's since standing W4 (D41), under its channels extent.
    expect(listed.some((n) => n.endsWith('/post/channels/help')), text).toBe(true);
    expect(listed.some((n) => /\/(global|chat)$/.test(n)), text).toBe(false);
    // Neither retired name answers a join.
    for (const gone of ['global', 'chat']) {
      const join = await say(founder, `chat join ${gone}`, 300);
      expect(join.text, join.text).toMatch(new RegExp(`There is no subject called ${gone}`, 'i'));
    }
    note('3 green: `chat list` shows Help; Global and Chat are gone and refuse a join (the restart is step 24)');
  }, 60_000);

  /* ───────────── W6 — the host's filter and automod (steps 4–7) ───────────── */

  it('step 4 [instant · player] — the host\'s word in Help is refused with the plain reason and nobody receives it; spaced and look-alike too; Scunzorpe passes; refused as a name and a list name; a 1:1 DM is exempt', async () => {
    const plainReason = /That word isn't allowed in shared spaces on this server\./;
    for (const line of ['chat help you zorp', 'chat help z o r p', 'chat help you zоrp']) {
      bea.clearCaptures();
      const refused = await say(iffy, line);
      expect(reasonOf(refused.r), `${line}: ${JSON.stringify(refused.r.notes)}`).toBe('host-filter');
      expect(refused.text, refused.text).toMatch(plainReason);
      await bea.listen(600).catch(() => '');
      expect(bodies(bea, 'speech.channel'), 'nobody receives it').not.toMatch(/z\s?.?\s?r\s?p\b/i);
    }
    bea.clearCaptures();
    expectOk(await iffy.cmd('chat help the road to Scunzorpe is long'));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.channel'), 'a word that contains it passes').toContain('Scunzorpe');

    const listName = await say(iffy, `contacts add ${beaId} zorp`);
    expect(reasonOf(listName.r), JSON.stringify(listName.r.notes)).toBe('host-filter');
    await expect(
      Session.embody(uniqueHandle('mgl-zorp'), { name: 'Zorp' }),
      'a new character named with the word',
    ).rejects.toThrow(/isn't allowed in shared spaces/);

    bea.clearCaptures();
    expectOk(await iffy.cmd(`dm ${beaId} zorp, between us`));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.comms'), 'a one-to-one DM is exempt').toContain('zorp, between us');
    note('4 green: refused in Help plain, spaced and look-alike; Scunzorpe delivered; refused as a name and a list name; the 1:1 DM delivered');
  }, 120_000);

  it('step 5 [instant · player] — three tries at the host\'s word inside a minute: a flag in the founder\'s `mod` queue', async () => {
    for (let i = 0; i < 3; i++) {
      const r = await say(iffy, 'say zorp');
      expect(reasonOf(r.r), JSON.stringify(r.r.notes)).toBe('host-filter');
    }
    const queue = await say(founder, 'mod queue');
    const flag = new RegExp(`#(\\d+) · [^#]*? · flag · about [^#]*? · in `).exec(queue.text);
    expect(flag, queue.text).not.toBeNull();
    const one = await say(founder, `mod entry ${flag![1]}`);
    expect(one.text, one.text).toMatch(/the host's filter refused 3 of their lines/);
    expect(one.text, '⛔ the flag never keeps the word').not.toMatch(/\bzorp\b/i);
    // Leave the queue as the steps after it expect: this flag is looked at.
    expectOk((await say(founder, `mod dismiss ${flag![1]}`)).r);
    note(`5 green: flag ${flag![1]} after three refusals; the word not kept`);
  }, 120_000);

  it('step 6 [instant · player] — a burst in Help is slowed and told why; seconds later Iffy speaks; the held line released and the slowdown marked a false positive, both in the log', async () => {
    bea.clearCaptures();
    let slowed: { r: CommandResult; text: string } | null = null;
    let tripped = '';
    for (let i = 0; i < 8 && slowed === null; i++) {
      const line = `chat help flood line ${i}`;
      const r = await say(iffy, line, 200);
      if (reasonOf(r.r) === 'automod-slow') {
        slowed = r;
        tripped = line;
      }
    }
    expect(slowed, 'a first-hour burst is slowed inside eight lines').not.toBeNull();
    expect(slowed!.text, slowed!.text).toMatch(/Automod has slowed you in Help: you were sending lines too fast\. You can speak there again in \d+ seconds/);
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.channel'), 'the line that tripped it reached nobody').not.toContain(tripped.slice('chat help '.length));

    const queue = await say(founder, 'mod queue');
    const flagNo = Number(new RegExp(`#(\\d+) · [^#]*? · flag · about [^#]*? · in Help`).exec(queue.text)?.[1] ?? 0);
    expect(flagNo, queue.text).toBeGreaterThan(0);
    const detail = await say(founder, `mod entry ${flagNo}`);
    expect(detail.text, detail.text).toContain(`Held line: ${tripped}`);
    const holdNo = Number(/automod slowed them .+ — entry (\d+)/.exec(detail.text)?.[1] ?? 0);
    expect(holdNo, detail.text).toBeGreaterThan(0);

    // It ends itself: the clock past the hold (and the bucket refilled), Iffy speaks.
    expectOk(await founder.cmd('testharness sanction-clock 2m'));
    bea.clearCaptures();
    expectOk(await iffy.cmd('chat help back again'));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.channel')).toContain('back again');

    // The founder releases the held line: it runs again, as Iffy.
    bea.clearCaptures();
    const released = await say(founder, `mod entry ${flagNo} --release`);
    expectOk(released.r);
    expect(released.text, released.text).toMatch(new RegExp(`Released the line held under entry ${flagNo}: it ran again as its speaker`));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.channel'), bodies(bea, 'speech.channel')).toContain(tripped.slice('chat help '.length));
    const fp = await say(founder, `mod dismiss ${flagNo} --false-positive`);
    expectOk(fp.r);
    expect(fp.text, fp.text).toMatch(new RegExp(`Entry ${flagNo} is marked a false positive`));
    // The hold is lifted before the clock goes back (it would stand again on
    // the real clock), and the first-hour dials are tuned for the rest of the drive.
    expectOk((await say(founder, `mod mute --entry ${holdNo} --lift`)).r);
    expectOk(await founder.cmd('testharness sanction-clock clear'));
    for (const [dial, to] of [['newAccount.burst', '20'], ['newAccount.perMinute', '60']] as const) {
      const t = await say(founder, `mod dial ${dial} --to ${to}`);
      expectOk(t.r);
      expect(t.text, t.text).toMatch(new RegExp(`Automod's ${dial.replace('.', '\\.')} is tuned from \\d+ to ${to}`));
      tuned.push(dial);
    }
    const tooFar = await say(founder, 'mod dial newAccount.burst --to 500');
    expect(reasonOf(tooFar.r), JSON.stringify(tooFar.r.notes)).toBe('moderation-tune-out-of-bounds');

    const log = await say(founder, 'conduct log');
    expect(log.text, log.text).toMatch(/the High Constable released a line automod held in Help/);
    expect(log.text, log.text).toMatch(/the High Constable marked an automod slowdown in Help a false positive/);
    expect(log.text, log.text).toMatch(/the High Constable tuned automod's newAccount\.burst from \d+ to 20/);
    expect(log.text, '⛔ the log names nobody').not.toContain(iffyName);
    note(`6 green: slowed at "${tripped}" (flag ${flagNo}, hold ${holdNo}); spoke again on the moved clock; released, marked a false positive, the hold lifted, two dials tuned — all in the log`);
  }, 180_000);

  it('step 7 [instant · player] — Iffy, in their first hour, posts a link: refused; Bea, an older account, posts one: delivered', async () => {
    const refused = await say(iffy, 'chat help look at https://example.com/free');
    expect(reasonOf(refused.r), JSON.stringify(refused.r.notes)).toBe('automod-new-account-link');
    expect(refused.text, refused.text).toMatch(/New accounts can't post links for their first 1 hour/);
    iffy.clearCaptures();
    expectOk(await bea.cmd('chat help the schedule is at https://example.com/schedule'));
    await iffy.listen(1_000).catch(() => '');
    expect(bodies(iffy, 'speech.channel')).toContain('https://example.com/schedule');
    note('7 green: the first-hour link refused; the day-old account\'s delivered');
  }, 120_000);

  let report = 0;

  it('step 8 [instant · player] — Bea reports Iffy\'s line in Help: filed, and nothing more; the founder\'s queue carries the delivered line; Iffy is told nothing', async () => {
    for (const s of [iffy, bea]) s.clearCaptures();
    expectOk(await iffy.cmd('chat help you are a clown and everyone knows it'));
    await bea.listen(1_000).catch(() => '');
    const seen = bea
      .framesOf('speech.channel')
      .find((f) => String(f.body ?? '').includes('you are a clown'));
    const gutter = seen?.meta?.frameId;
    expect(gutter, "the line has a gutter number on Bea's screen").toBeTypeOf('number');

    const filed = await say(bea, `conduct report --msg ${gutter} --rule 2 --note "not the first time"`);
    expectOk(filed.r);
    expect(filed.text, filed.text).toMatch(/Your report is filed \(entry (\d+)\)\. Thank you\./);
    report = Number(/entry (\d+)/.exec(filed.text)![1]);

    const queue = await say(founder, 'mod queue');
    expect(queue.text, queue.text).toMatch(new RegExp(`#${report} · [^#]*? · report · about [^#]*? · in Help · rule 2`));
    const one = await say(founder, `mod entry ${report}`);
    expect(one.text, one.text).toMatch(/Delivered to the reporter:/);
    expect(one.text, one.text).toMatch(/you are a clown and everyone knows it/);
    expect(one.text, one.text).toMatch(/Note: not the first time/);
    expect(one.text, '⛔ the queue never names who reported').not.toContain(beaName);

    await iffy.listen(800).catch(() => '');
    const iffyHeard = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(iffyHeard, iffyHeard).not.toMatch(/report/i);
    expect(iffyHeard).not.toContain(beaName);
    note(`8 green: report ${report} filed by gutter number; the founder's queue carries the line; Iffy told nothing`);
  }, 120_000);

  let helpMute = 0;

  it('step 9 [instant · player] — from the report: a 10-minute mute in Help refuses Iffy there with the notice; a room stays free; the line names nobody', async () => {
    iffy.clearCaptures();
    const act = await say(founder, `mod mute --report ${report} --for 10m --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable muted someone in Help under rule 2 for 10 minutes/);
    // ⛔ The public line never names the offender (only the seat's own head does).
    expect(act.text.split('Entry ')[1] ?? '', act.text).not.toContain(iffyName);
    helpMute = entryOf(act.text);

    // At once: the notice, before Iffy types anything.
    await iffy.listen(1_000).catch(() => '');
    const told = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(told, told).toMatch(/You are muted in Help by the High Constable \(rule 2\)/);

    const refused = await say(iffy, 'chat help hello there');
    expect(reasonOf(refused.r), JSON.stringify(refused.r.notes)).toBe('moderation-muted');
    expect(refused.text, refused.text).toMatch(new RegExp(`To contest, type .?court contest --entry ${helpMute} `));
    expect(refused.text).toMatch(/for 10 minutes more|for 9 minutes more/);
    // Nobody received it.
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.channel')).not.toContain('hello there');

    bea.clearCaptures();
    expectOk(await iffy.cmd('say the room still hears me'));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.vocal'), bodies(bea, 'speech.vocal')).toContain('the room still hears me');
    // The report is answered: it has left the queue.
    const queue = await say(founder, 'mod queue');
    expect(queue.text, queue.text).not.toMatch(new RegExp(`#${report} · `));
    note(`9 green (from report ${report}): entry ${helpMute}; refused in Help with the notice; the plaza heard Iffy`);
  }, 120_000);

  let byLine = 0;
  let uncited = 0;

  it('step 10 [instant · player] — by gutter number, uncited, then cited; a second act left uncited reads uncited', async () => {
    founder.clearCaptures();
    expectOk(await iffy.cmd('say a line to point at'));
    await founder.listen(1_000).catch(() => '');
    const frame = founder
      .framesOf('speech.vocal')
      .find((f) => String(f.body ?? '').includes('a line to point at'));
    const gutter = frame?.meta?.frameId;
    expect(gutter, 'the line has a gutter number on the founder\'s screen').toBeTypeOf('number');

    const act = await say(founder, `mod mute --msg ${gutter} --for 1h`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable muted someone in .+ uncited for 1 hour/);
    byLine = entryOf(act.text);
    live.push(byLine);

    const cite = await say(founder, `mod mute --entry ${byLine} --rule 6`);
    expectOk(cite.r);
    expect(cite.text, cite.text).toMatch(/under rule 6 for 1 hour/);

    const refused = await say(iffy, 'say now?');
    expect(reasonOf(refused.r)).toBe('moderation-muted');
    expect(refused.text, refused.text).toMatch(/\(rule 6\)/);

    const second = await say(founder, `mod mute ${iffyName} --at /world/testbed --for 2h`);
    expectOk(second.r);
    expect(second.text, second.text).toMatch(/ uncited for 2 hours/);
    uncited = entryOf(second.text);
    live.push(uncited);
    note(`10 green: by line → entry ${byLine}, cited rule 6; a second (${uncited}) left uncited`);
  }, 120_000);

  it('step 11 [instant · staged] — the clock past the end frees Help with nothing written; --extend and --lift each append', async () => {
    const moved = await say(founder, 'testharness sanction-clock 11m');
    expect(moved.text, moved.text).toMatch(/runs 11m ahead/);

    bea.clearCaptures();
    const back = await iffy.cmd('chat help I am back');
    expectOk(back);
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.channel'), bodies(bea, 'speech.channel')).toContain('I am back');

    // The 1h and 2h acts still hold in the plaza and the testbed.
    const extend = await say(founder, `mod mute --entry ${byLine} --extend 30m`);
    expectOk(extend.r);
    const lift = await say(founder, `mod mute --entry ${uncited} --lift`);
    expectOk(lift.r);
    expect(lift.text, lift.text).toMatch(/\(lifted\)/);
    // ⭐ Nothing was written when the Help mute lapsed: the two amendments
    // follow the last act directly, and the originals keep their numbers.
    expect(entryOf(extend.text)).toBe(uncited + 1);
    expect(entryOf(lift.text)).toBe(uncited + 2);
    expect(extend.text, extend.text).toMatch(/for 1 hour 30 minutes|for 90 minutes|under rule 6 for/);
    note(`11 green: Help free after the clock moved; extend ${entryOf(extend.text)}, lift ${entryOf(lift.text)}`);
  }, 120_000);

  it('step 12 [instant · player] — realm-wide emote-only for an hour: emotes and listed manners pass; every typed byte is refused; Bea is free', async () => {
    // Step 10's plaza mute still holds; end it, so what refuses below is the
    // emote-only hold alone.
    expectOk(await founder.cmd(`mod mute --entry ${byLine} --lift`));
    live.splice(live.indexOf(byLine), 1);
    const board = `mglb${Date.now().toString(36)}`;
    expectOk(await iffy.cmd(`subject make ${board}`));
    expectOk(await iffy.cmd(`forum on ${board}`));

    const act = await say(founder, `mod mute ${iffyName} --realm --emote-only --for 1h`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable held someone to emotes in the realm uncited for 1 hour/);
    live.push(entryOf(act.text));

    const wave = await say(iffy, ';wave'); // a catalog emote wears its sigil (species)
    expectOk(wave.r);
    expect(wave.text, wave.text).toMatch(/You wave/);
    const happily = await say(iffy, ';dance happily');
    expectOk(happily.r);
    expect(happily.text, happily.text).toMatch(/You dance happily/);

    const refusedLines = [
      ';dance like nobody is watching',
      'say can you hear me',
      `dm ${beaId} psst`,
      'emote waves wildly',
      `forum post ${board} a post nobody should read`,
    ];
    for (const line of refusedLines) {
      const r = await say(iffy, line);
      expect(reasonOf(r.r), `${line}: ${JSON.stringify(r.r.notes)}`).toBe('moderation-emote-only');
      expect(r.text, r.text).toMatch(/You are held to emotes in the realm by the High Constable/);
    }
    await bea.listen(800).catch(() => '');
    const heard = squash(bea.allFrames().map((f) => String(f.body ?? '')).join(' '));
    for (const leak of ['nobody is watching', 'can you hear me', 'psst', 'waves wildly']) {
      expect(heard, heard).not.toContain(leak);
    }

    const beaDance = await say(bea, ';dance like nobody is watching');
    expectOk(beaDance.r);
    expect(beaDance.text, beaDance.text).toMatch(/You dance like nobody is watching/);
    note('12 green: wave + dance happily passed; outside manner, say, dm, emote, forum post refused; Bea free');
  }, 180_000);

  it('step 13 [instant · player] — a line deleted by gutter number reads *removed by a moderator* for Bea and Cal, live and after a reconnect; the log records it', async () => {
    // Step 12's realm hold still stands; end it so Iffy can speak.
    const hold = live.pop();
    if (hold !== undefined) expectOk(await founder.cmd(`mod mute --entry ${hold} --lift`));

    for (const s of [founder, bea, cal]) s.clearCaptures();
    expectOk(await iffy.cmd('say a line that has to go'));
    await founder.listen(1_000).catch(() => '');
    const seen = founder
      .framesOf('speech.vocal')
      .find((f) => String(f.body ?? '').includes('a line that has to go'));
    const gutter = seen?.meta?.frameId;
    const commandId = seen?.meta?.commandId;
    expect(gutter, "the line has a gutter number on the founder's screen").toBeTypeOf('number');
    expect(commandId, 'the line carries its command').toBeTypeOf('string');
    for (const w of [bea, cal]) {
      await w.listen(800).catch(() => '');
      expect(bodies(w, 'speech.vocal'), bodies(w, 'speech.vocal')).toContain('a line that has to go');
    }

    const act = await say(founder, `mod delete ${gutter} --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/You remove the line for everyone who saw it/);
    expect(act.text, act.text).toMatch(/the High Constable removed a line in .+, under rule 2/);
    expect(act.text.split('Entry ')[1] ?? '', act.text).not.toContain(iffyName);
    const entry = entryOf(act.text);

    // Live: each witness is told which line, and what it reads now.
    for (const w of [bea, cal]) {
      const env = await w.awaitEnvelope<{ commandId?: string; body: string }>(
        'line-retracted',
        (e) => e.commandId === commandId,
      );
      expect(plain(env.body).trim()).toBe('removed by a moderator');
    }

    // After a reconnect: the record's backfill already carries the replacement.
    cal.close();
    cal = await Session.open(calName, { startLocation: PLAZA });
    const back = cal.connectionBackfill().filter((f) => f.commandId === commandId);
    expect(back.length, JSON.stringify(cal.connectionBackfill().slice(-5))).toBeGreaterThan(0);
    for (const f of back) expect(plain(f.body).trim()).toBe('removed by a moderator');
    expect(
      cal.connectionBackfill().some((f) => f.body.includes('a line that has to go')),
      'no copy of the words survives in the record',
    ).toBe(false);

    // The log: the entry's public line above (seat, rule, no person); the
    // `conduct log` read is W5's, and step 1 reads it there.
    note(`13 green: entry ${entry}; Bea and Cal told live; Cal's backfill replaced`);
  }, 180_000);

  it('step 14 [instant · player] — ejected from the building, Iffy is on the plaza (not the lounge) and walks back; banned for an hour, Iffy is put out and the walk in is refused, saying so', async () => {
    expectOk(await iffy.cmd(EXITS.plaza.hall));
    iffy.clearCaptures();
    const act = await say(founder, `mod eject ${iffyName} --at ${BUILDING_EXTENT} --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable ejected someone in .+, under rule 2/);
    await iffy.listen(1_200).catch(() => '');
    const told = squash(iffy.allFrames().map((f) => String(f.body ?? '')).join(' '));
    expect(told, told).toMatch(/the High Constable has put you out of .+ \(rule 2\)/);
    const where = await say(iffy, 'look');
    expect(where.text, where.text).toMatch(/plaza/i);
    expect(where.text).not.toMatch(/lounge/i);
    // An eject is not a ban: they walk straight back in.
    expectOk(await iffy.cmd(EXITS.plaza.hall));

    iffy.clearCaptures();
    const ban = await say(founder, `mod ban ${iffyName} --at ${BUILDING_EXTENT} --for 1h --rule 2`);
    expectOk(ban.r);
    expect(ban.text, ban.text).toMatch(/the High Constable banned someone in .+ under rule 2 for 1 hour/);
    expect(ban.text, ban.text).toMatch(/Evidence — /);
    live.push(entryOf(ban.text));
    await iffy.listen(1_200).catch(() => '');
    const back = await say(iffy, 'look');
    expect(back.text, back.text).toMatch(/plaza/i);
    const refused = await say(iffy, EXITS.plaza.hall);
    expect(refused.text, refused.text).toMatch(/You are banned from .+ by the High Constable \(rule 2\)/);
    expect(refused.text).toMatch(new RegExp(`court contest --entry ${entryOf(ban.text)} `));
    note(`14 green: ejected to the plaza and walked back; ban ${entryOf(ban.text)} put Iffy out and refused the hall`);
  }, 180_000);

  let accountBan = 0;

  it('step 15 [instant · player] — an account ban for 3 days is confirmed on the evidence, recorded a sentence, ends Iffy\'s session, and holds the account at the door', async () => {
    // The place ban from step 14 is not the subject here.
    const placeBan = live.pop();
    if (placeBan !== undefined) expectOk(await founder.cmd(`mod ban --entry ${placeBan} --lift`));

    await founder.drainProse();
    founder.clearCaptures();
    const pending = founder.cmd(`mod ban ${iffyName} --account --for 3d --rule 2`);
    const prompt = await founder.awaitPrompt(20_000);
    const asked = squash(JSON.stringify(prompt));
    expect(asked, asked).toMatch(/Evidence — /);
    expect(asked, asked).toMatch(/account made .+ ago/);
    expect(asked, asked).toMatch(/character (made .+ ago|age not on record)/);
    expect(asked, asked).not.toContain(IFFY_ADDR);
    founder.answerPrompt(prompt.promptId, 'yes');
    const r = await pending;
    expectOk(r);
    const text = squash(await r.said());
    expect(text, text).toMatch(/the High Constable banned someone in the realm under rule 2 for 3 days/);
    expect(text, text).toMatch(/Recorded as a sentence\.(?! —)/);
    live.push(entryOf(text));
    accountBan = entryOf(text);

    // The session ends (a moment after the notice).
    await new Promise((res) => setTimeout(res, 2_000));
    expect(iffy.isOpen(), 'Iffy\'s socket is closed').toBe(false);

    // Signing in again: the notice, and no roster — whichever character.
    const door = await Session.openAtDoor(iffyName, { forwardedFor: IFFY_ADDR });
    const said = squash(`${await door.listen(2_000).catch(() => '')} ${door.allFrames().map((f) => String(f.body ?? '')).join(' ')}`);
    expect(said, said).toMatch(/You are banned from Saxonberg by the High Constable \(rule 2\)/);
    expect(door.rosterCharacters()).toEqual([]);
    door.close();
    note(`15 green: entry ${entryOf(text)} a sentence; session ended; the door shows the notice and no roster`);
  }, 180_000);

  it('step 16 [instant · staged] — a second seat (not in the jury pool) is refused an account ban; its three-week mute is cut to the two-week backstop', async () => {
    const deeName = uniqueHandle('mgl-dee');
    dee = await Session.open(deeName, { startLocation: PLAZA });
    expectOk(await dee.cmd('introduce'));
    // ⭐ A constable is hired from the Moderators' Guild (hiring W4): admit
    // Dee as a member first — the founder, as Prime Minister, carries the vacant Clerk of the Courts' duties as the guild's caretaker (archive D52).
    expectOk(await founder.cmd(`house appoint ${deeName} to member at /guild/moderators`));
    expectOk(await founder.cmd(`house appoint ${deeName} to constable at /compact/executive/organization/constabulary`));

    const sentence = await say(dee, `mod ban ${beaName} --account --for 3d --yes`);
    expect(reasonOf(sentence.r), JSON.stringify(sentence.r.notes)).toBe('moderation-needs-judge');
    expect(sentence.text, sentence.text).toMatch(/Only a jury may enter an account ban/);

    const hold = await say(dee, `mod mute ${beaName} --realm --for 3w`);
    expectOk(hold.r);
    expect(hold.text, hold.text).toMatch(/a constable muted someone in the realm uncited for 2 weeks/);
    expect(hold.text, hold.text).toMatch(/Cut to the two-week backstop/);
    expectOk(await founder.cmd(`mod mute --entry ${entryOf(hold.text)} --lift`));
    note(`16 green: a constable refused a sentence; mute ${entryOf(hold.text)} clamped to 2 weeks (lifted after)`);
  }, 180_000);

  it('step 17 [instant · staged] — a network ban (7 days by default) refuses a new account from Iffy\'s address; Cal, already in good standing there, logs in; only the operator\'s script shows the address', async () => {
    // Iffy is signed out: the name resolves off the stored record.
    const act = await say(founder, `mod ban ${iffyName} --network --yes`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/the High Constable banned someone in the realm uncited for (7 days|1 week)/);
    expect(act.text, act.text).toMatch(/Recorded as a sentence/);
    expect(act.text, '⛔ no seat sees an address').not.toContain(IFFY_ADDR);
    live.push(entryOf(act.text));

    await expect(
      Session.open(uniqueHandle('mgl-alt'), { startLocation: PLAZA, forwardedFor: IFFY_ADDR }),
    ).rejects.toThrow(/test-login refused: moderation-signup-refused/);

    // Cal — an account that already exists — signs in from the same address.
    cal.close();
    cal = await Session.open(calName, { startLocation: PLAZA, forwardedFor: IFFY_ADDR });
    expect(cal.isOpen()).toBe(true);

    // The operator's own read: the script, on the box, with the credentials.
    const read = spawnSync('npx', ['tsx', 'scripts/moderation-addresses.ts', iffyName], { cwd: SERVER, encoding: 'utf8' });
    expect(read.status, read.stderr).toBe(0);
    expect(read.stdout, read.stdout).toContain(IFFY_ADDR);
    expect(read.stdout, read.stdout).toMatch(new RegExp(`ban: ${IFFY_ADDR.replace(/\./g, '\\.')} .+held by entry ${entryOf(act.text)}`));
    note(`17 green: entry ${entryOf(act.text)}; a new account refused at signup; Cal in; the script alone shows the address`);
  }, 240_000);

  /** Step 18's case — the account ban contested from the door; step 24 reads it back. */
  let doorCase = 0;

  it('step 18 [instant · player] — Iffy contests the account ban from the sign-in screen (the appeal retired into the court): a case, contested, on the founder\'s docket', async () => {
    expect(accountBan, 'step 15 recorded the account ban').toBeGreaterThan(0);
    const door = await Session.openAtDoor(iffyName, { forwardedFor: IFFY_ADDR });
    await door.listen(2_000).catch(() => '');
    const filed = await say(door, `court contest --entry ${accountBan} it was a quote`, 1_000);
    expectOk(filed.r);
    const contested = new RegExp(`Contested your hold \\(entry ${accountBan}\\): case (\\d+)\\. Your statement is on the record\\.`);
    expect(filed.text, filed.text).toMatch(contested);
    doorCase = Number(contested.exec(filed.text)![1]);
    // ⭐ `conduct appeal` is gone (court C2): no subcommand answers it.
    const gone = await say(door, `conduct appeal ${accountBan}`, 1_000);
    expect(gone.text, gone.text).not.toMatch(/appeal of entry|awaiting a second reviewer/);
    // ⭐ The court is the door's; `conduct report` carries `requiresAvatar`,
    // which a Login is not — refused, saying so (B2).
    const notHere = await say(door, `conduct report ${beaName} --rule 2`, 1_000);
    expect(notHere.text, notHere.text).toMatch(/not a player character/);
    expect(notHere.text, notHere.text).not.toMatch(/Your report is filed/);
    door.close();

    // On the docket, contested — contesting is public, so the docket names Iffy.
    const docket = await say(founder, 'court');
    expect(docket.text, docket.text).toMatch(new RegExp(`\\b${doorCase} ${iffyName} banned from .+, rule 2 +contested`));
    const queue = await say(founder, 'mod queue');
    expect(queue.text, '⭐ the queue holds no appeal').not.toMatch(/ · appeal · /);
    note(`18 green: the account ban (entry ${accountBan}) contested at the door as case ${doorCase}; on the docket; no appeal anywhere`);
  }, 120_000);

  it('step 19 [instant · player] — Bea ignores Cal: his say never reaches her, he sees nothing different, Dee still hears him; Bea blocks Cal: his dm reads exactly as a stranger\'s, his emote from elsewhere and his group DM reach everyone but her', async () => {
    expect(dee, 'step 16 opened Dee').toBeDefined();
    const d = dee!;
    const escape = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // A name nobody in the world answers to: the stranger every block must read as.
    const nobody = nobodyId();
    // Cal keeps Bea — so a dm by name finds her from anywhere.
    expectOk((await say(cal, `contacts add ${beaId} friends`)).r);

    // Control: beside her, Bea hears Cal.
    for (const s of [bea, cal, d]) s.clearCaptures();
    const before = await say(cal, 'say heard by everyone here');
    expectOk(before.r);
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.vocal'), 'Bea and Cal stand together').toContain('heard by everyone here');

    // Ignore: nothing he says reaches her; he is not told; Dee still hears him.
    const ignored = await say(bea, `contacts ignore ${calName}`);
    expectOk(ignored.r);
    expect(ignored.text, ignored.text).toMatch(
      new RegExp(`You ignore ${escape(calName)}\\. Nothing they say reaches you now, and they are not told\\.`, 'i'),
    );
    for (const s of [bea, cal, d]) s.clearCaptures();
    const after = await say(cal, 'say heard by only some here');
    expectOk(after.r);
    expect(reasonOf(after.r)).toBeNull();
    expect(
      after.text.replace('only some', 'everyone'),
      'Cal sees nothing different',
    ).toBe(before.text);
    await bea.listen(800).catch(() => '');
    await d.listen(800).catch(() => '');
    expect(bodies(d, 'speech.vocal'), 'Dee still hears Cal').toContain('heard by only some here');
    expect(bodies(bea, 'speech.vocal'), 'Bea never receives it').not.toContain('heard by only some here');
    expect(bea.framesOf('speech.vocal').length + bea.framesOf('act.emote').length, 'not even a trace').toBe(0);
    expectOk((await say(bea, `contacts ignore ${calName} --lift`)).r);

    // Control from elsewhere: Cal's emote reaches Bea across the world.
    expectOk(await cal.cmd(EXITS.plaza.approach));
    bea.clearCaptures();
    expectOk(await cal.cmd(`;hug ${beaId}`));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'act.emote'), 'a remote hug arrives before any block').toMatch(/hugs you/);

    // Block.
    const blocked = await say(bea, `contacts block ${calName}`);
    expectOk(blocked.r);
    expect(blocked.text, blocked.text).toMatch(new RegExp(`You block ${escape(calName)}\\.`, 'i'));

    // A remote emote: exactly what an emote at nobody does; nothing reaches her.
    bea.clearCaptures();
    const hugNobody = await say(cal, `;hug ${nobody}`);
    const hugBea = await say(cal, `;hug ${beaId}`);
    expect(hugBea.text, 'the emote at Bea reads as one at nobody').toBe(hugNobody.text);
    expect(JSON.stringify(hugBea.r.notes)).toBe(JSON.stringify(hugNobody.r.notes));
    await bea.listen(1_000).catch(() => '');
    expect(bea.framesOf('act.emote').length, 'no emote from Cal reaches Bea').toBe(0);
    expectOk(await cal.cmd(EXITS.approach.plaza));

    // A dm: the binder's stranger outcome, word for word.
    bea.clearCaptures();
    const dmNobody = await say(cal, `dm ${nobody} are you there`);
    const dmBea = await say(cal, `dm ${beaId} are you there`);
    expect(reasonOf(dmNobody.r), JSON.stringify(dmNobody.r.notes)).toBe('validator-failed');
    expect(JSON.stringify(dmBea.r.notes), 'the same notes').toBe(JSON.stringify(dmNobody.r.notes));
    expect(dmBea.text, 'the same words').toBe(dmNobody.text);

    // A group DM: it goes on without her, read as though she were not there.
    for (const s of [bea, d]) s.clearCaptures();
    const deeId = await idOf(d);
    const groupNobody = await say(cal, `dm ${nobody},${deeId} hello all`);
    const groupBea = await say(cal, `dm ${beaId},${deeId} hello all`);
    expectOk(groupBea.r);
    expect(groupBea.text, 'the same as a group with someone not in the world').toBe(groupNobody.text);
    await d.listen(1_000).catch(() => '');
    await bea.listen(1_000).catch(() => '');
    expect(d.framesOf('speech.comms').length, 'Dee gets both').toBe(2);
    expect(bea.framesOf('speech.comms').length, 'no DM from Cal reaches Bea').toBe(0);

    expectOk((await say(bea, `contacts block ${calName} --lift`)).r);
    note('19 green: ignore drops Cal\'s say for Bea only (Dee hears; Cal\'s echo unchanged); block reads as a stranger — dm, remote hug and group dm byte-identical to one at nobody');
  }, 180_000);

  it('step 20 [instant · staged] — Twitch: a linked chatter\'s line reaches the game and the overlay; Twitch\'s delete retracts it from both; Twitch\'s ban of the chatter retracts their lines; an unlinked chatter\'s filtered word reaches neither; muted by login, their next line reaches nobody', async () => {
    await twitch('install');
    // A rerun in the same process must not find the founder already a staged mod.
    await twitch('mods', { twitchUserId: 'e2e:founder', channels: [] });
    hostLogin = `mglhost${RUN}`;
    const hostHandle = uniqueHandle('mgl-host');
    host = await Session.open(hostHandle, { startLocation: PLAZA, linked: { twitch: hostLogin } });
    // The host's program, its Twitch feed proven by the linked account, on air, and its overlay open.
    const show = `mglshow${RUN}`;
    expectOk(await host.cmd('apps install rodney'));
    expectOk(await host.cmd(`program create ${show}`));
    expectOk(await host.cmd(`program channel ${show} twitch`));
    expectOk(await host.cmd(`program run ${show}`));
    const issued = plain(await (await host.cmd('rodney token')).said());
    const token = issued.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
    expect(token, issued).toBeDefined();
    overlay = await Overlay.open(token!);

    tessLogin = `mgltess${RUN}`;
    tessHandle = uniqueHandle('mgl-tess');
    tess = await Session.open(tessHandle, { startLocation: PLAZA, linked: { twitch: tessLogin }, accountAgeS: 86_400 });
    const tessId = twitchIdOf(tessHandle);
    expectOk(await bea.cmd(`tune ${hostLogin} --twitch`));
    // The reader subscribes a line, a delete and a cleared chatter (D10).
    await until('the three chat subscriptions', async () => {
      const subs = (await twitch('state')).subscriptions as string[];
      return ['channel.chat.message', 'channel.chat.message_delete', 'channel.chat.clear_user_messages'].every((t) => subs.includes(t));
    });

    const sayOnTwitch = (chatter: { id: string; login: string }, text: string, id: string) =>
      twitch('say', { channel: hostLogin, chatter: { ...chatter, name: chatter.login }, text, messageId: id });
    const tessChatter = { id: tessId, login: tessLogin };

    // A linked chatter's line: in the game and on the overlay.
    bea.clearCaptures();
    await sayOnTwitch(tessChatter, 'hello from twitch', `m${RUN}-1`);
    const first = `twitch:m${RUN}-1`;
    await overlay.await('the line', (e) => e.type === 'relay-chat' && e.relayId === first);
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.relay'), bodies(bea, 'speech.relay')).toContain('hello from twitch');

    // Twitch deletes it: replaced in the game and on the overlay.
    await twitch('delete', { channel: hostLogin, messageId: `m${RUN}-1`, chatterId: tessId });
    const gone = await bea.awaitEnvelope<{ relayId?: string; body: string }>('line-retracted', (e) => e.relayId === first);
    expect(plain(gone.body).trim()).toBe('removed by a moderator');
    await overlay.await('the retraction', (e) => e.type === 'line-retracted' && e.relayId === first);

    // Twitch bans the chatter: every line of theirs in the chat is retracted.
    await sayOnTwitch(tessChatter, 'second line', `m${RUN}-2`);
    await sayOnTwitch(tessChatter, 'third line', `m${RUN}-3`);
    await overlay.await('the third line', (e) => e.type === 'relay-chat' && e.relayId === `twitch:m${RUN}-3`);
    await twitch('clear', { channel: hostLogin, chatterId: tessId });
    for (const id of [`twitch:m${RUN}-2`, `twitch:m${RUN}-3`]) {
      await bea.awaitEnvelope<{ relayId?: string }>('line-retracted', (e) => e.relayId === id);
      await overlay.await(`the retraction of ${id}`, (e) => e.type === 'line-retracted' && e.relayId === id);
    }

    // An unlinked chatter's filtered word reaches neither the game nor the overlay.
    const anon = { id: `anon${RUN}`, login: `mglanon${RUN}` };
    bea.clearCaptures();
    await sayOnTwitch(anon, 'you are a zorp', `m${RUN}-4`);
    await sayOnTwitch(anon, 'a clean marker line', `m${RUN}-5`);
    await overlay.await('the marker', (e) => e.type === 'relay-chat' && e.relayId === `twitch:m${RUN}-5`);
    expect(overlay.heard.some((e) => e.relayId === `twitch:m${RUN}-4`), 'the filtered line never reaches the overlay').toBe(false);
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.relay')).not.toContain('zorp');

    // Muted by their Twitch login, in that chat: their next line reaches nobody.
    const act = await say(founder, `mod mute twitch:${anon.login} --in twitch:${hostLogin} --for 10m --rule 2`);
    expectOk(act.r);
    expect(act.text, act.text).toMatch(/You mute twitch:mglanon\d+\. Entry \d+: the High Constable muted someone in .+ under rule 2 for 10 minutes/);
    live.push(entryOf(act.text));
    bea.clearCaptures();
    await sayOnTwitch(anon, 'can anyone hear me', `m${RUN}-6`);
    await sayOnTwitch(tessChatter, 'a later marker', `m${RUN}-7`);
    await overlay.await('the later marker', (e) => e.type === 'relay-chat' && e.relayId === `twitch:m${RUN}-7`);
    expect(overlay.heard.some((e) => e.relayId === `twitch:m${RUN}-6`), 'the muted chatter never reaches the overlay').toBe(false);
    await bea.listen(800).catch(() => '');
    expect(bodies(bea, 'speech.relay')).not.toContain('can anyone hear me');
    note(`20 green: relay in, Twitch delete and clear retracted in game + overlay; filter and a login mute (entry ${entryOf(act.text)}) held`);
  }, 240_000);

  it('step 21 [instant · staged] — the founder, a staged Twitch mod of the channel, mutes the linked chatter: *also on Twitch* is asked and the timeout recorded; Dee, not a Twitch mod, is not asked', async () => {
    expect(host, 'step 20 staged the host').toBeDefined();
    // The founder signs in again with a linked Twitch account, staged as one of the host's mods.
    founder.close();
    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA, linked: { twitch: 'founder_mod' } });
    await twitch('mods', { twitchUserId: 'e2e:founder', channels: [hostLogin] });
    // ⚠ The seat's mod status is remembered `moderation.twitch.modCacheS`
    // (300 s): step 20's mute already asked Twitch about the founder — not
    // yet a staged mod — and remembered *no*. The Prime Minister drops the
    // memory for this step; afterAll hands the shipped value back.
    configured.set('moderation.twitch.modCacheS', '300');
    expectOk(await founder.cmd('config moderation.twitch.modCacheS 0'));

    const asked = founder.awaitPrompt(20_000);
    const pending = founder.cmd(`mod mute twitch:${tessLogin} --in twitch:${hostLogin} --for 10m --rule 2`);
    const prompt = await asked;
    expect(JSON.stringify(prompt), JSON.stringify(prompt)).toContain(`Also on Twitch — time them out in #${hostLogin}?`);
    founder.answerPrompt(prompt.promptId, 'yes');
    const done = await pending;
    expectOk(done);
    const text = squash(await done.said());
    expect(text, text).toMatch(/Also on Twitch: entered in Twitch chat, under your own Twitch name/);
    live.push(entryOf(text));
    const bans = (await twitch('calls', { kind: 'ban' })).calls as Array<{ fields: Record<string, unknown> }>;
    expect(bans.map((b) => b.fields), JSON.stringify(bans)).toContainEqual(
      expect.objectContaining({ moderatorId: 'e2e:founder', userId: twitchIdOf(tessHandle), duration: 600, ok: true }),
    );

    // Dee holds a constable's seat and no Twitch: the act lands, nothing is asked.
    expect(dee, 'step 16 opened Dee').toBeDefined();
    const before = bans.length;
    const plainMute = await dee!.cmdOrPrompt(`mod mute twitch:${tessLogin} --in twitch:${hostLogin} --for 5m`);
    expect(plainMute.prompt, 'Dee is not asked').toBeNull();
    expectOk(plainMute.result);
    const deeText = squash(await plainMute.result.said());
    expect(deeText, deeText).not.toMatch(/Also on Twitch/);
    live.push(entryOf(deeText));
    expect(((await twitch('calls', { kind: 'ban' })).calls as unknown[]).length).toBe(before);
    // `--twitch` from a seat it is not offered to is refused, never guessed.
    const forced = await say(dee!, `mod mute twitch:${tessLogin} --in twitch:${hostLogin} --for 5m --twitch`);
    expect(reasonOf(forced.r), JSON.stringify(forced.r.notes)).toBe('moderation-not-twitch-mod');
    note(`21 green: founder asked and Twitch timed Tess out (entry ${entryOf(text)}); Dee not asked; --twitch refused for Dee`);
  }, 180_000);

  it('step 22 [instant · staged] — a spike of lines drops Help into slow mode, and a spike of first-hour accounts (configured so) into emote-only; each flagged; the founder ends each, logged', async () => {
    const shipped = [
      ['moderation.automod.breaker.nodePerMinute', '60'],
      ['moderation.automod.breaker.newAccountsPerMinute', '20'],
      ['moderation.automod.breaker.mode', 'slow'],
    ] as const;
    for (const [key, value] of shipped) configured.set(key, value);
    // The line rate the breaker trips on, lowered — a dial the Moderation
    // Act sets, so `config` refuses it; the test world stages it.
    expectOk(await founder.cmd('testharness setting moderation.automod.breaker.nodePerMinute 5'));
    const crowd: Session[] = [];
    try {
      for (let i = 0; i < 6; i++) {
        const s = await Session.open(uniqueHandle(`mgl-spike${i}`), { startLocation: PLAZA, accountAgeS: 86_400 });
        await s.cmd('chat join help');
        crowd.push(s);
      }
      for (const [i, s] of crowd.entries()) await s.cmd(`chat help spike line ${i}`);
      await crowd[0]!.listen(1_000).catch(() => '');
      const queue = await say(founder, 'mod queue');
      const flagNo = Number(/#(\d+) · [^#]*? · flag · about someone · in Help/.exec(queue.text)?.[1] ?? 0);
      expect(flagNo, queue.text).toBeGreaterThan(0);
      const detail = await say(founder, `mod entry ${flagNo}`);
      expect(detail.text, detail.text).toMatch(/the circuit breaker: \d+ lines inside 1 minute — the node is in slow mode/);
      const modeNo = Number(/entry (\d+); end it with/.exec(detail.text)?.[1] ?? 0);
      expect(modeNo, detail.text).toBeGreaterThan(0);
      // Everyone there now waits between lines.
      expectOk(await bea.cmd('chat help one'));
      const waits = await say(bea, 'chat help two');
      expect(reasonOf(waits.r), JSON.stringify(waits.r.notes)).toBe('moderation-node-slow');
      expect(waits.text, waits.text).toMatch(/Help is in slow mode\. You can speak again in \d+ seconds/);
      const ended = await say(founder, `mod mute --entry ${modeNo} --lift`);
      expectOk(ended.r);
      expectOk((await say(founder, `mod dismiss ${flagNo}`)).r);

      // Configured so: emote-only, tripped by first-hour accounts arriving.
      expectOk(await founder.cmd('testharness setting moderation.automod.breaker.nodePerMinute 60'));
      expectOk(await founder.cmd('testharness setting moderation.automod.breaker.newAccountsPerMinute 2'));
      expectOk(await founder.cmd('testharness setting moderation.automod.breaker.mode emote-only'));
      for (let i = 0; i < 3; i++) {
        const s = await Session.open(uniqueHandle(`mgl-raid${i}`), { startLocation: PLAZA });
        await s.cmd('chat join help');
        crowd.push(s);
        await s.cmd(`chat help hello from raid ${i}`);
      }
      await bea.listen(1_000).catch(() => '');
      const held = await say(bea, 'chat help words');
      expect(reasonOf(held.r), JSON.stringify(held.r.notes)).toBe('moderation-node-emote-only');
      const q2 = await say(founder, 'mod queue');
      const flag2 = Number(/#(\d+) · [^#]*? · flag · about someone · in Help/.exec(q2.text)?.[1] ?? 0);
      const d2 = await say(founder, `mod entry ${flag2}`);
      expect(d2.text, d2.text).toMatch(/the circuit breaker: \d+ first-hour accounts inside 1 minute — the node is in emote-only/);
      const mode2 = Number(/entry (\d+); end it with/.exec(d2.text)?.[1] ?? 0);
      expectOk((await say(founder, `mod mute --entry ${mode2} --lift`)).r);
      expectOk((await say(founder, `mod dismiss ${flag2}`)).r);
      expectOk(await bea.cmd('chat help words again'));

      const log = await say(founder, 'conduct log');
      expect(log.text, log.text).toMatch(/automod slowed Help to one line each per \d+ seconds? uncited for 2 weeks \(lifted\)/);
      expect(log.text, log.text).toMatch(/automod put Help in emote-only uncited for 2 weeks \(lifted\)/);
      note(`22 green: slow mode ${modeNo} (flag ${flagNo}) and emote-only ${mode2} (flag ${flag2}) tripped and ended, both in the log`);
    } finally {
      for (const s of crowd) if (s.isOpen()) s.close();
      for (const [key, value] of shipped) await founder.cmd(`testharness setting ${key} ${value}`).catch(() => undefined);
    }
  }, 240_000);
  it('step 23 [instant · staged] — a game mute on the linked Twitch user: their `tune` post is refused', async () => {
    expect(tess, 'step 20 opened Tess').toBeDefined();
    // Step 21's mute holds Tess's account in the host's Twitch chat.
    expectOk(await tess!.cmd(`tune ${hostLogin} --twitch`));
    const post = await say(tess!, `tune ${hostLogin} --twitch hello from the game`);
    expect(reasonOf(post.r), JSON.stringify(post.r.notes)).toBe('moderation-muted');
    expect(post.text, post.text).toMatch(/muted/i);
    const sent = ((await twitch('calls', { kind: 'chat' })).calls as Array<{ fields: { message?: string } }>);
    expect(sent.some((c) => c.fields.message === 'hello from the game'), 'nothing left for Twitch').toBe(false);
    note('23 green: the muted linked player\'s tune post refused before anything left for Twitch');
  }, 120_000);

  /* ───────────── W10 — the restart (step 24) ───────────── */

  it('step 24 [staged] — restart the world: live acts, the record, the public log, the open queue and the contested case, Bea\'s ignore and block, and the network ban read back; the lapsed mute stays lapsed', async () => {
    expect(accountBan, 'step 15 recorded the account ban').toBeGreaterThan(0);
    // Bea ignores and blocks Cal again (step 19 lifted both), to be read back.
    expectOk((await say(bea, `contacts ignore ${calName}`)).r);
    expectOk((await say(bea, `contacts block ${calName}`)).r);
    // A report left open, to be read back in the queue.
    const open = await say(cal, `conduct report ${beaName} --rule 2 --note "left open across the restart"`);
    expectOk(open.r);
    const openReport = Number(/entry (\d+)/.exec(open.text)?.[1] ?? 0);
    expect(openReport, open.text).toBeGreaterThan(0);

    await cal.cmd('chat join help');
    // A mute that has LAPSED on the moved clock: Cal, 5 minutes in Help, then the clock 6 minutes on.
    expect((await say(founder, 'testharness sanction-clock clear')).text).toMatch(/wall clock again/);
    const short = await say(founder, `mod mute ${calName} --in help --for 5m`);
    expectOk(short.r);
    const shortMute = entryOf(short.text);
    expect(reasonOf((await say(cal, 'chat help still muted')).r)).toBe('moderation-muted');
    const moved = await say(founder, 'testharness sanction-clock 6m');
    expect(moved.text, moved.text).toMatch(/runs 6m ahead \(kept across a restart\)/);
    expectOk(await cal.cmd('chat help free again'));

    const beforeQueue = (await say(founder, 'mod queue')).text;
    const beforeLog = (await (await fetch(`${SERVER_URL()}/api/moderation/log`)).json()) as Array<{ entry: number }>;
    expect(doorCase, 'step 18 contested the account ban').toBeGreaterThan(0);
    const beforeCase = (await say(founder, `court case ${doorCase}`)).text;
    expect(beforeCase, beforeCase).toContain('Statement');

    for (const s of [founder, iffy, bea, cal, dee, host, tess]) if (s?.isOpen()) s.close();
    overlay?.close();
    overlay = undefined;
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the shutdown save was not cut short').toBe(false);

    founder = await Session.open('founder', { accountAgeS: JUROR_AGE_S, startLocation: PLAZA });
    bea = await Session.open(beaName, { startLocation: PLAZA, accountAgeS: 86_400 });
    cal = await Session.open(calName, { startLocation: PLAZA, accountAgeS: 86_400 });
    for (const s of [founder, bea, cal]) await s.cmd('chat join help');
    beaId = await idOf(bea);

    // The record and the public log read back.
    const afterLog = (await (await fetch(`${SERVER_URL()}/api/moderation/log`)).json()) as Array<{ entry: number }>;
    expect(afterLog.map((r) => r.entry)).toEqual(beforeLog.map((r) => r.entry));
    const afterQueue = await say(founder, 'mod queue');
    expect(afterQueue.text, afterQueue.text).toMatch(new RegExp(`#${openReport} · `));
    // The contested case reads back as it was: contested, its statement on the record.
    const afterCase = await say(founder, `court case ${doorCase}`);
    expect(afterCase.text, afterCase.text).toMatch(new RegExp(`Case ${doorCase} at .+ — .+\\. Contested\\.`));
    expect(afterCase.text, afterCase.text).toContain('"it was a quote"');

    // Global and Chat stay retired across a second boot.
    const list = plain(await (await founder.cmd('chat list')).said()).toLowerCase();
    expect(list, list).toMatch(/help/);
    expect(list, list).not.toMatch(/^\s*(global|chat)\s+\[/m);

    // The account ban still holds the door; the network ban still refuses a new account.
    const door = await Session.openAtDoor(iffyName, { forwardedFor: IFFY_ADDR });
    const said = squash(`${await door.listen(2_000).catch(() => '')} ${door.allFrames().map((f) => String(f.body ?? '')).join(' ')}`);
    expect(said, said).toMatch(/You are banned from Saxonberg by the High Constable/);
    expect(door.rosterCharacters()).toEqual([]);
    door.close();
    await expect(
      Session.open(uniqueHandle('mgl-alt2'), { startLocation: PLAZA, forwardedFor: IFFY_ADDR }),
    ).rejects.toThrow(/test-login refused: moderation-signup-refused/);

    // The lapsed mute stays lapsed: the clock offset was kept, so Cal speaks in Help.
    const free = await say(cal, 'chat help lapsed across the restart');
    expect(reasonOf(free.r), `entry ${shortMute}: ${JSON.stringify(free.r.notes)}`).toBeNull();

    // Bea's ignore and block read back: Cal's say never reaches her; his dm reads as a stranger's.
    bea.clearCaptures();
    expectOk(await cal.cmd('say after the restart'));
    await bea.listen(1_000).catch(() => '');
    expect(bodies(bea, 'speech.vocal'), 'the ignore held').not.toContain('after the restart');
    const nobody = nobodyId();
    const dmNobody = await say(cal, `dm ${nobody} still there`);
    const dmBea = await say(cal, `dm ${beaId} still there`);
    expect(dmBea.text, 'the block held').toBe(dmNobody.text);
    expectOk((await say(bea, `contacts ignore ${calName} --lift`)).r);
    expectOk((await say(bea, `contacts block ${calName} --lift`)).r);
    expectOk((await say(founder, `mod dismiss ${openReport}`)).r);
    note(`24 green: after the restart the log (${afterLog.length} rows), the open report ${openReport}, case ${doorCase}, the account and network bans, Bea's ignore and block all read back; Global and Chat stay gone`);
  }, 1_500_000);
});
