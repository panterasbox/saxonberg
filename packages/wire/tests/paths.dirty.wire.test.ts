/**
 * Paths — the blocking drive (the paths requirements (retired at merge, !905; in git history) § The
 * drive), driven over the real socket. Stage 1: steps 1–21 (waves W0–W5);
 * Stage 2 appends steps 22+ after the standing build merges.
 *
 * - **W0, steps 1–5** — `cd` lands home; `var HOME` and `cd ~/scripts`; a
 *   subject and a bill draft listed under `~`; the CMS lists a large source
 *   folder promptly and refuses `form=yaml` on the document tree; a document
 *   Alice writes names HER on the authorship record (#247).
 * - **W1, steps 6–7** — a wand reads with its bank's descriptor; the bank is a
 *   document at the arcana pack's path; the Studio lists its blueprints.
 * - **W3, steps 8–13** — a home group used as a subject's audience; a second
 *   `stargazers` at Bob's home; the guild's roll changed only by its pen.
 * - **W2, steps 14–17** — an application numbered by the guild; the same
 *   application fired twice at one instant from two sockets files once (#195);
 *   the hire's path read only by its two people; admission puts Bob on the roll.
 * - **W4, steps 18–20** — a word two packs list names both paths; an archetype
 *   clash refused at install; `fit felling-axe` (#207).
 * - **W5, step 21** — the Volk neon reads as before; the mark at
 *   `/corpo/veshko/brands/volk`, refused to a stranger's pen.
 * - **W6, steps 22–25a** — the guild's offices (`office … --in moderators`):
 *   the Guild Master seats a Guild Clerk, any character of hers; the Compact
 *   refuses a character that is not its account's Compact one; a member who
 *   is not the Guild Master is refused; a Speaker elected to her seat shows
 *   in `office list` and `chamber`; the Ministry of Engineering holds `/lib`
 *   and the maintainer roll, the Prime Minister carrying its duties until
 *   she seats a Minister (who is no archwizard).
 * - **W7, steps 26–30a** — a case at /compact/court/cases/1, private to the
 *   court's holder and the accused; its jury poll 1 under it, cast with
 *   `--in cases/1`, and no ballot anywhere in the tree; a bill's vote under
 *   the bill; the show's poll 1 under /compact/executive/show, listed with
 *   its owner; `--in nowhere` refused; the show held by the Office.
 * - **W8, steps 31–34** — the members' board seen in the members' room by
 *   day and at night; Alice posts `watch the members room for 2 hours for
 *   10` and it binds as gig 1 at …/members-board/gigs/1 (#221); Carol, not
 *   a member, is told what the board is for and nothing more; Bob, a
 *   member, claims gig 1 and the reward is held; a posting fee (staged)
 *   goes to the board's holder, and a board whose holder cannot be paid
 *   refuses the post.
 * - **W9, steps 35–36** — Pat, carrying the vacant Minister of Finance's
 *   seat, sets Market Street's sales tax to 5% (`treasury set … --at
 *   market-street`); 0.20 is refused citing the range; `config … --at` is
 *   refused naming who sets it. Alice (staged as Dave's Bar's buyer — every
 *   Market Street counter is trade only) buys six coffees at the grocer and
 *   the sale's tax leg is 5%; `government` on Market Street prints the
 *   local-law line, in Saxonberg Square none.
 * - **W10, steps 37–38** — `wiki /wiki/main/oak` and `wiki oak` read one
 *   page; after `wiki move oak oak-tree` the old name reads it, marked as a
 *   redirect (37a, D18: a species page answers at its path). Alice (on the
 *   roll since step 11) saves revision 2 of the guild's handbook; Carol, not
 *   a member, is refused naming the guild; anyone reads it by path and in the
 *   CMS, which refuses a write to it (G8).
 * - **W11, steps 38a–38c** — `office list` shows the Surveyor General,
 *   vacant; Pat seats Dana (also the Minister of Engineering since 25a). Dana
 *   adds `/address/saxonberg/b-street` in the CMS; Pat sets B Street's own
 *   rate and the guild hall's `government` names it (D61); Alice is refused
 *   the edit, naming the Surveyor General. At night the Market Street
 *   lampposts burn, the locality settling its lighting from
 *   `/address/market-street`.
 * - **Everything, back — steps 39–40** — the CMS browses every new path,
 *   each shown to its readers (a stranger's read refused where it is
 *   private); then the world restarts and everything reads back, the boot
 *   log's dropped stale indexes recorded.
 *
 * Cast: Alice, Bob and Carol (new players); Wren STAGED AS THE GUILD MASTER
 * (since W6: a wizard tool, `forceDocument`, files the seating on the guild
 * house's election record — every body seat is that record, paths D9), with
 * a second character, Wren-alt; Pat, the Prime Minister (`offices:`); Dana,
 * a wizard with no seat until Pat seats her (Minister of Engineering at 25a,
 * Surveyor General at 38a). One world, one cast, in step order: each step
 * moves whoever it needs to where it needs them (`reopen`).
 *
 * ⚠ Steps 18–19 need the fixture packs (`packages/wire/fixtures/packs/`)
 * booted beside the shipped ones. Step 18 substitutes the Calendar's word for
 * the requirements' `clock` (no shipped app is called `clock`; the one-clock
 * app is the Calendar):
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash \
 *   WIRE_BOOT=1 WIRE_PORT=2023 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/paths.dirty.wire.test.ts
 *
 * Without them steps 18–19 fail naming the variable; the rest still run.
 * Step 40 restarts the world, so it needs a world this run owns
 * (`WIRE_BOOT=1`); attached to another, it fails saying so.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  hand,
  storedRows,
  installedPacks,
  serverLog,
  PLAZA,
  SERVER_URL,
  forceDocument,
  stageStanding,
  advanceWallClock,
  advanceToHour,
  stage,
  fundedAccount,
  restartWorld,
  isOwnedTestWorld,
  nourish,
  dress,
} from '../src/harness';
import type { CapturedEnvelope, CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "makes groups and subjects at players' homes, files and admits an application to the Moderators' Guild " +
  "(hires are kept across resets) and adds members to the guild's roll; seats offices (the Guild Clerk, a " +
  "Capital House Speaker, the Minister of Engineering, the Surveyor General), files a court case, a bill and " +
  "the show's poll, posts and claims gigs on the members' board; sets Market Street's and B Street's sales tax " +
  "on the record (local-law documents and the Minister's deeds) and buys at Market Street's grocer on Dave's " +
  "Bar's house account; renames the starter wiki's oak page and revises the guild's handbook; adds a B Street " +
  "locality to the locality tree (a content row); and restarts the world";

declareFile({
  file: 'paths.dirty.wire.test.ts',
  // `saxonberg` ships the guild, its roll, ad and hall; `compact-law` the bill
  // kind; `arcana` + `arcane-library` the wand and its bank; the trade packs
  // the felling axe's parts and recipe; the lounge the Volk neon and Dave's
  // Bar's house; `veshko` its mark; `eternal-city` Market Street, its grocer,
  // its 5% and its lampposts (with `energy`, `corpo-goodkin`, `trade-haulage`
  // beneath them); `wiki-starter` the oak page; `species` the dwarf's.
  packs: [
    'platform',
    'test-fixtures',
    'saxonberg',
    'compact-law',
    'tpa',
    'generic-objects',
    'arcana',
    'arcane-library',
    'trade-forestry',
    'trade-smithing',
    'trade-carpentry',
    'trade-hospitality',
    'panterasbox-lounge',
    'corpo-veshko',
    'eternal-city',
    'energy',
    'corpo-goodkin',
    'trade-haulage',
    'wiki-starter',
    'species',
  ],
  dirtyReason: DIRTY_REASON,
});

const GUILD = '/guild/moderators';
const ROLL = '/guild/moderators/members';
const GUILD_HALL = '/world/saxonberg/guild-hall/place/guild-hall';
const BAR = '/world/lounge/place/bar';
const CORNER = '/world/eternal-city/place/corner';
const GROCER = '/world/eternal-city/grocer/place/grocer';
const SQUARE = '/world/saxonberg/place/square';
const BAR_HOUSE = '/world/lounge/idea/business';
const HANDBOOK = 'moderators-guild:handbook';
const B_STREET = '/address/saxonberg/b-street';
const B_STREET_ROW = 'extends: /system/energy/idea/kind/grid-lit\ndata:\n  name: B Street\n';
const AVATAR = '/platform/agent/Avatar/';
/** The ad's questions, answered by their words (so two interleaved filings each find theirs). */
const ANSWERS: ReadonlyArray<[RegExp, string]> = [
  [/What would you like to do/, 'the floor'],
  [/moderated anywhere before/, 'never'],
  [/Why do you want to/, 'to help'],
  [/arguing in a public channel/, 'separate them and ask each what happened'],
  [/Anything else we should know/, 'no'],
  [/18 or over/, 'yes'],
  [/Off-platform handles/, ''],
];
const LAST_QUESTION = /Off-platform handles/;

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    // A tag becomes a space in `plain` (the harness's rule), so a sentence
    // that ends on a named thing reads "felling axe ." — the client shows
    // no space; neither does this.
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** A CMS GET as this player: the status, the raw text, and the JSON when there is one. */
async function cmsGet(s: Session, route: string, query: Record<string, string>): Promise<{ status: number; text: string; json: unknown; ms: number }> {
  const url = `${SERVER_URL()}${route}?${new URLSearchParams(query).toString()}`;
  const t0 = Date.now();
  const res = await fetch(url, { headers: { cookie: s.cookie } }).catch(() => fetch(url, { headers: { cookie: s.cookie } }));
  const text = await res.text();
  const ms = Date.now() - t0;
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, text, json, ms };
}

/** The CMS's read of one path: the status, the message, and the stored data. */
async function read(s: Session, backend: 'document' | 'content', path: string): Promise<{ status: number; text: string; data: Record<string, unknown> }> {
  const got = await cmsGet(s, '/api/cms/read', { backend, path });
  const body = (got.json ?? {}) as { content?: string; body?: string };
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(body.content ?? body.body ?? '{}') as Record<string, unknown>;
  } catch {
    data = {};
  }
  return { status: got.status, text: got.text, data };
}

/** The CMS's write (a person's own write): `backend` and a JSON body, and a new document's `kind`. */
async function write(s: Session, backend: 'document' | 'content', path: string, data: Record<string, unknown>, kind?: 'msh'): Promise<{ status: number; text: string }> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=${backend}&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend, path, body: JSON.stringify(data), version: version ?? 'new', ...(kind ? { kind } : {}) }),
  });
  return { status: res.status, text: await res.text() };
}

/** The words a prompt asks (its note's `label`). */
function labelOf(prompt: unknown): string {
  const m = /"label":"((?:[^"\\]|\\.)*)"/.exec(JSON.stringify(prompt));
  return m ? (JSON.parse(`"${m[1]!}"`) as string) : '';
}

/** The `prompt-*` note a prompt frame carries. */
function promptNote(prompt: unknown): { kind: string; message?: string } {
  const notes = (prompt as { outcome?: { notes?: Array<{ kind?: string; message?: string }> } }).outcome?.notes ?? [];
  const n = notes.find((x) => x.kind?.startsWith('prompt-'));
  return { kind: n?.kind ?? '', ...(n?.message !== undefined ? { message: n.message } : {}) };
}

/** The answer to one of the ad's questions, by its words. */
function answerFor(label: string): string {
  const hit = ANSWERS.find(([re]) => re.test(label));
  if (!hit) throw new Error(`the ad asked a question the drive does not know: "${label}"`);
  return hit[1];
}

/** Run an application, answering each question by its words (the hiring drive's helper, keyed by label). */
async function applyWith(s: Session, line: string): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(line);
  for (;;) {
    const next = await Promise.race([s.awaitPrompt(20_000).catch(() => null), pending.then(() => null)]);
    if (next === null) break;
    const note = promptNote(next);
    if (note.kind === 'prompt-dismissed') continue;
    if (note.kind === 'prompt-validation-failed') {
      s.cancelPrompt(next.promptId);
      await pending.catch(() => undefined);
      throw new Error(`'${line}': an answer was refused — ${note.message ?? '(no message)'} (${labelOf(next)})`);
    }
    s.answerPrompt(next.promptId, answerFor(labelOf(next)));
  }
  const r = await pending;
  return { r, text: squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

/** A player's home — where `cd $HOME` lands them (`$HOME` is the shell's built-in variable). */
async function homeOf(s: Session): Promise<string> {
  const said = (await say(s, 'cd $HOME')).text;
  const m = /You are in (\/home\/[^\s/]+)\/ \(your home\)\./.exec(said);
  expect(m, said).not.toBeNull();
  return m![1]!;
}

/** A host's overlay — the broadcast socket opened with their own token, as OBS opens it (the archive drive's). */
class Overlay {
  readonly heard: CapturedEnvelope[] = [];
  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => this.heard.push(JSON.parse(String(data)) as CapturedEnvelope));
  }
  static async open(token: string): Promise<Overlay> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?broadcast=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    return new Overlay(ws);
  }
  /** Ask for crawl passes, as Rodney does, until one carries an office line matching `line`. Returns it. */
  async officeLine(line: RegExp, ms = 20_000): Promise<string> {
    const deadline = Date.now() + ms;
    const seen: string[] = [];
    for (;;) {
      const since = this.heard.length;
      this.ws.send(JSON.stringify({ type: 'crawl-next' }));
      const passDeadline = Date.now() + 5_000;
      while (Date.now() < passDeadline && !this.heard.slice(since).some((e) => e.type === 'stream-event' && e.kind === 'crawl')) {
        await new Promise((r) => setTimeout(r, 100));
      }
      const pass = this.heard.slice(since).find((e) => e.type === 'stream-event' && e.kind === 'crawl');
      const lines = (pass?.lines ?? []) as Array<{ source: string; text: string }>;
      seen.push(...lines.map((l) => `${l.source}: ${l.text}`));
      const hit = lines.find((l) => l.source === 'office' && line.test(l.text));
      if (hit) return hit.text;
      if (Date.now() > deadline) throw new Error(`the crawl never carried ${line}; passes carried ${JSON.stringify(seen.slice(-12))}`);
      await new Promise((r) => setTimeout(r, 1_000));
    }
  }
  close(): void {
    this.ws.close();
  }
}

/** Pat hosts a show and opens its overlay — the livestream crawl every office line goes to (archive D37). */
async function openOverlay(host: Session): Promise<Overlay> {
  await host.cmd('apps install rodney');
  const program = `paths-${Date.now().toString(36)}`;
  expectOk(await host.cmd(`program create ${program}`));
  expectOk(await host.cmd(`program run ${program}`));
  expectOk(await host.cmd('rodney start'));
  const issued = plain(await (await host.cmd('rodney token')).said());
  const token = issued.split(/\s+/).find((t) => /^[A-Za-z0-9_-]{40,}$/.test(t));
  expect(token, issued).toBeDefined();
  return Overlay.open(token!);
}

/**
 * A CMS write of a file's raw text, as a person's own save: a source file, a
 * content row in its YAML form (`form: 'yaml'` — a create at a path with no
 * row, else an edit), or a document's source.
 */
async function writeText(
  s: Session,
  backend: 'source' | 'content' | 'document',
  path: string,
  body: string,
  form?: 'yaml',
): Promise<{ status: number; text: string }> {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
  const { version } = (await (
    await fetch(`${base}/api/cms/stat?backend=${backend}&path=${encodeURIComponent(path)}`, { headers })
  ).json()) as { version?: string };
  const res = await fetch(`${base}/api/cms/write`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
    body: JSON.stringify({ backend, path, body, ...(form ? { form } : {}), version: version ?? 'new' }),
  });
  return { status: res.status, text: await res.text() };
}

/** Run a command, answering any prompt it raises (the wiki edit's composer) with `answer`. */
async function act(s: Session, line: string, answer: () => unknown): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(line);
  let done = false;
  const settled = pending.then(
    (r) => {
      done = true;
      return r;
    },
    (e: unknown) => {
      done = true;
      throw e;
    },
  );
  while (!done) {
    const p = await s.awaitPrompt(250).catch(() => null);
    if (p === null) continue;
    const id = (p as { promptId?: string }).promptId;
    const asks = (p.outcome?.notes ?? []).some((n) => /^prompt-/.test(n.kind) && !/dismissed|validation-failed/.test(n.kind));
    if (id && asks) s.answerPrompt(id, answer());
  }
  const r = await settled;
  return { r, text: squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`) };
}

/**
 * Sign `handle` back in at `at` (a login elsewhere re-homes a character) and
 * wake them — a character signed in at night may be asleep (step 31's lesson).
 */
async function reopen(s: Session | undefined, handle: string, at: string, opts: { characters?: number; character?: number } = {}): Promise<Session> {
  if (s?.isOpen()) s.close();
  const back = await Session.open(handle, { startLocation: at, ...opts });
  await say(back, 'wake');
  return back;
}

let alice: Session;
let bob: Session;
let carol: Session;
let wren: Session;
let wrenAlt: Session;
let pat: Session;
let dana: Session;
let overlay: Overlay | undefined;
const handles: Record<string, string> = {};
const homes: Record<string, string> = {};
const record: string[] = [];
let bobApplication = '';

/** The members count `chamber --in moderators` prints. */
async function guildCount(s: Session): Promise<number> {
  const said = (await say(s, 'chamber --in moderators')).text;
  const m = /members (\d+)/.exec(said);
  expect(m, said).not.toBeNull();
  return Number(m![1]);
}

suite('paths — the blocking drive (steps 1–40)', () => {
  beforeAll(async () => {
    for (const who of ['alice', 'bob', 'carol', 'wren', 'pat', 'dana']) handles[who] = uniqueHandle(`paths-${who}`);
    alice = await Session.open(handles.alice!, { startLocation: PLAZA });
    bob = await Session.open(handles.bob!, { startLocation: PLAZA });
    carol = await Session.open(handles.carol!, { startLocation: PLAZA });
    // Wren and her second character (Wren-alt — not the account's Compact one).
    wren = await Session.open(handles.wren!, { startLocation: PLAZA, characters: 2, character: 0 });
    wrenAlt = await Session.open(handles.wren!, { startLocation: PLAZA, characters: 2, character: 1 });
    pat = await Session.open(handles.pat!, { startLocation: PLAZA, offices: ['prime-minister'] });
    dana = await Session.open(handles.dana!, { startLocation: PLAZA, wizard: true });
    for (const s of [alice, bob, carol, wren, wrenAlt, pat, dana]) expectOk(await s.cmd('introduce'));
    // ⚠ Staging (the full drive's lesson): one world runs three game days of
    // clock advances (25, 31, 38a, 38c) with its cast standing where the last
    // step left them — the plaza, Market Street — and a body in its default
    // loadout is on the hypothermia line by night (run 5 lost Carol to it, and
    // Bob was found "not conscious" by morning). Dress them as a newcomer
    // dresses from the dorm footlocker; fed again before each long advance.
    // (Wren's two characters are named apart from her handle, which the
    // harness's hand finds by; she waits out 31's nights in the guild hall.)
    for (const s of [alice, bob, carol, pat, dana]) await dress(s);
    // ⭐ Wren, the Guild Master — staged by a wizard tool (paths W6): the
    // guild house's seating, filed on its election record as a won election
    // files it. Every body seat IS that record (paths D9).
    await forceDocument(`${GUILD}/elections/members/1`, 'election', {
      house: 'members',
      n: 1,
      events: [{ kind: 'seated', subject: `${AVATAR}${wren.playerId}`, atS: 0, vote: 0 }],
      wipedWithAccounts: true,
    });
  }, 600_000);

  afterAll(async () => {
    overlay?.close();
    for (const s of [alice, bob, carol, wren, wrenAlt, pat, dana]) if (s?.isOpen()) s.close();
    console.log(`\n── paths drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  // ── W0 — home ────────────────────────────────────────────────────────────

  it('step 1 [instant · player] — Alice: `cd`, then `pwd` — she is in her own home, not `/`', async () => {
    const cd = await say(alice, 'cd');
    expectOk(cd.r);
    const m = /You are in (\/home\/[^\s/]+)\/ \(your home\)\./.exec(cd.text);
    expect(m, cd.text).not.toBeNull();
    homes.alice = m![1]!;
    const pwd = await say(alice, 'pwd');
    expect(pwd.text, pwd.text).toContain(homes.alice);
    expect(pwd.text.trim(), pwd.text).not.toBe('/');
    record.push(`1 green: "${cd.text}" · pwd "${pwd.text}"`);
  }, 120_000);

  it('step 2 [instant · player] — `var HOME` and `cd ~/scripts` resolve to her home and its scripts folder', async () => {
    // ⚠ The transcript's `var HOME` is no form the verb has (`var` lists, sets and unsets
    // what YOU named; HOME is a built-in, read as `$HOME`): the step reads `$HOME`.
    const asked = await say(alice, 'var HOME');
    expect(await homeOf(alice)).toBe(homes.alice);
    // A fresh player has no scripts folder until she saves a script (the transcript's
    // player has some): she saves one in the CMS, which makes the folder.
    const saved = await write(alice, 'document', `${homes.alice}/scripts/hello`, { source: 'say hello' }, 'msh');
    expect(saved.status, saved.text).toBe(200);
    const cd = await say(alice, 'cd ~/scripts');
    expectOk(cd.r);
    expect(cd.text, cd.text).toContain(`You are in ${homes.alice}/scripts/.`);
    expectOk((await say(alice, 'cd ~')).r);
    record.push(`2 green: cd $HOME → ${homes.alice}; "${cd.text}" (transcript's \`var HOME\` answers: "${asked.text}")`);
  }, 120_000);

  let draftPath = '';
  it('step 3 [instant · player] — `subject make diary` and `bill draft "A test"`; `ls ~` lists both under her home', async () => {
    const subject = await say(alice, 'subject make diary');
    expect(subject.text, subject.text).toContain('You made the subject ~/diary. It is private, like your home.');
    const draft = await say(alice, 'bill draft "A test"');
    const dm = /Drafted (\/home\/\S+\/bills\/[a-z0-9-]+)\./.exec(draft.text);
    expect(dm, draft.text).not.toBeNull();
    draftPath = dm![1]!;
    expect(draftPath.startsWith(`${homes.alice}/bills/`), draftPath).toBe(true);
    const ls = await say(alice, 'ls ~');
    expectOk(ls.r);
    expect(ls.text, ls.text).toContain(`${homes.alice}/diary`);
    // A folder prints with its trailing `/` (the W0 transcript; W3c).
    expect(ls.text, ls.text).toContain(`${homes.alice}/bills/`);
    record.push(`3 green: ~/diary and ${draftPath}; ls ~ → "${ls.text}"`);
  }, 120_000);

  it('step 4 [instant · player] — the CMS lists a large source folder promptly; `form=yaml` on the document tree is refused with a message', async () => {
    const tree = await cmsGet(alice, '/api/cms/tree', { backend: 'source', path: '/lib' });
    expect(tree.status, tree.text.slice(0, 400)).toBe(200);
    const entries = JSON.stringify(tree.json);
    expect(entries.length, 'the listing names entries').toBeGreaterThan(200);
    expect(tree.ms, `listing /lib took ${tree.ms} ms`).toBeLessThan(5_000);
    const yaml = await cmsGet(alice, '/api/cms/read', { backend: 'document', path: draftPath, form: 'yaml' });
    expect(yaml.status, yaml.text).toBe(400);
    expect(yaml.text, yaml.text).toContain("the YAML form is a content row's");
    record.push(`4 green: /lib listed in ${tree.ms} ms; form=yaml on a document → ${yaml.status} ${yaml.text}`);
  }, 120_000);

  it('step 5 [instant · player] — a document Alice writes in her home names Alice on the authorship record (#247)', async () => {
    const before = await read(alice, 'document', draftPath);
    expect(before.status, before.text).toBe(200);
    const wrote = await write(alice, 'document', draftPath, {
      ...before.data,
      title: 'A test',
      articles: [{ id: '1', title: 'Homes', provisions: [{ id: '1.1', text: 'A person has a home.' }] }],
    });
    expect(wrote.status, wrote.text).toBe(200);
    const leaf = homes.alice!.slice('/home/'.length);
    const rows = storedRows('authoring_events', { path: draftPath });
    const authors = [...new Set(rows.map((r) => String(r.author)))];
    expect(authors, JSON.stringify(rows)).toContain(`${AVATAR}${leaf}`);
    expect(authors, 'no row names the lineage every player shares').not.toContain('/platform/agent/Avatar');
    expect(authors, 'no row names the body row').not.toContain('/platform/agent/PrimaryAvatar');
    record.push(`5 green: ${rows.length} authoring row(s) on ${draftPath}, author(s) ${authors.join(', ')}`);
  }, 120_000);

  // ── W1 — kept-apart data ──────────────────────────────────────────────────

  it("step 6 [instant · player] — a wand reads with its bank's descriptor; the bank is a document at the arcana pack's path", async () => {
    await hand(alice, '/stuff/thing/magic/wand-of-firebolt');
    const look = await say(alice, 'look at wand');
    expectOk(look.r);
    expect(look.text, look.text).toMatch(
      /(runed|banded|spiked|forked|knotted|twisted|notched|fluted|whorled|lobed|beaded|scalloped)|(long|short|slender|stubby|tapered|crooked|straight|heavy|wispy|curved) rod/i,
    );
    expect(look.text, look.text).toContain("rod, about a hand's length");
    const bank = await read(alice, 'document', '/system/arcana/descriptor-banks/wand');
    expect(bank.status, bank.text.slice(0, 300)).toBe(200);
    expect(bank.data.primaryAxis).toBe('ornament');
    expect(bank.data.secondaryAxis).toBe('proportion');
    expectOk(await alice.cmd('drop wand'));
    record.push(`6 green: "${look.text.slice(0, 160)}"; the bank at /system/arcana/descriptor-banks/wand (ornament × proportion)`);
  }, 120_000);

  it("step 7 [instant · player] — the Studio's catalogue lists its blueprints", async () => {
    const got = await cmsGet(alice, '/api/studio/blueprints', {});
    expect(got.status, got.text.slice(0, 300)).toBe(200);
    const list = Array.isArray(got.json) ? got.json : ((got.json as { blueprints?: unknown[] })?.blueprints ?? []);
    expect(list.length, got.text.slice(0, 300)).toBeGreaterThan(0);
    record.push(`7 green: the Studio lists ${list.length} blueprint(s)`);
  }, 120_000);

  // ── W3 — groups ────────────────────────────────────────────────────────────

  it('step 8 [instant · player] — Alice makes ~/groups/stargazers, adds Bob, makes ~/stargazers and lets the group read it', async () => {
    const made = await say(alice, 'group make stargazers');
    expect(made.text, made.text).toContain('You made the group ~/groups/stargazers. You hold it.');
    const added = await say(alice, `group add stargazers ${handles.bob}`);
    expect(added.text.toLowerCase(), added.text).toContain(`${handles.bob!.toLowerCase()} is now a member of stargazers.`);
    const subject = await say(alice, 'subject make stargazers');
    expect(subject.text, subject.text).toContain('You made the subject ~/stargazers. It is private, like your home.');
    const readers = await say(alice, 'title readers ~/stargazers --allow stargazers');
    expect(readers.text, readers.text).toContain('~/stargazers can now be read by: you, the group ~/groups/stargazers.');
    record.push(`8 green: "${made.text}" · "${added.text}" · "${subject.text}" · "${readers.text}"`);
  }, 120_000);

  it('step 9 [instant · player] — Bob reads `forum stargazers`; Carol gets "There is no subject called stargazers."', async () => {
    // The subject's board, lit by its holder (a fresh subject has no surface to read).
    const lit = await say(alice, 'forum on stargazers');
    expect(reasonOf(lit.r), lit.text).toBeNull();
    const bobs = await say(bob, 'forum stargazers');
    expect(reasonOf(bobs.r), bobs.text).toBeNull();
    expect(bobs.text, bobs.text).toMatch(/stargazers/i);
    const carols = await say(carol, 'forum stargazers');
    expect(carols.text, carols.text).toContain('There is no subject called stargazers.');
    record.push(`9 green: Bob reads "${bobs.text.slice(0, 120)}"; Carol: "${carols.text}"`);
  }, 120_000);

  it("step 10 [instant · player] — Bob makes his own stargazers at his home; `group list` shows each their own by path", async () => {
    homes.bob = await homeOf(bob);
    const made = await say(bob, 'group make stargazers');
    expect(made.text, made.text).toContain('You made the group ~/groups/stargazers. You hold it.');
    const bobs = await say(bob, 'group list');
    expect(bobs.text, bobs.text).toContain('Your groups:');
    // Each by path — one's own home read as `~` (the transcript's own form), another's whole.
    expect(bobs.text, bobs.text).toContain('~/groups/stargazers — you hold it');
    expect(bobs.text, bobs.text).toContain(`${homes.alice}/groups/stargazers — a member`);
    const alices = await say(alice, 'group list');
    expect(alices.text, alices.text).toContain('~/groups/stargazers — you hold it');
    expect(alices.text, alices.text).not.toContain(`${homes.bob}/groups/stargazers`);
    record.push(`10 green: Bob's "${bobs.text}" · Alice's "${alices.text}"`);
  }, 120_000);

  it("step 11 [staged] — Wren, staged as the Guild Master: `group add /guild/moderators/members alice`; `chamber --in moderators` counts her", async () => {
    const before = await guildCount(alice);
    const added = await say(wren, `group add ${ROLL} ${handles.alice}`);
    expect(added.text.toLowerCase(), added.text).toContain(`${handles.alice!.toLowerCase()} is now a member of the moderators' guild.`);
    expect(await guildCount(alice)).toBe(before + 1);
    record.push(`11 green: "${added.text}"; the house counts ${before} → ${before + 1}`);
  }, 120_000);

  it('step 12 [instant · player] — Alice may not add to the roll (the pen), nor make anyone its owner (the path holds it)', async () => {
    const add = await say(alice, `group add moderators/members ${handles.bob}`);
    expect(add.text, add.text).toContain(`You do not hold the pen at ${ROLL}.`);
    expect(reasonOf(add.r)).toBe('group-no-pen');
    const role = await say(alice, `group role ${ROLL} ${handles.alice} owner`);
    expect(role.text, role.text).toContain(`A group has no owner role: it is held by whoever holds ${ROLL}.`);
    expect(reasonOf(role.r)).toBe('group-no-owner-role');
    record.push(`12 green: "${add.text}" · "${role.text}"`);
  }, 120_000);

  it("step 13 [instant · player] — Carol is refused the guild's roll (private); Alice reads it", async () => {
    const carols = await say(carol, `group show ${ROLL}`);
    expect(carols.text, carols.text).toContain(`The roll at ${ROLL} is private to its readers and its members.`);
    const alices = await say(alice, `group show ${ROLL}`);
    expect(reasonOf(alices.r), alices.text).toBeNull();
    expect(alices.text.toLowerCase(), alices.text).toContain(handles.alice!.toLowerCase());
    expect(alices.text, alices.text).toContain(`(${ROLL})`);
    record.push(`13 green: Carol "${carols.text}"; Alice "${alices.text}"`);
  }, 120_000);

  // ── W2 — hires ─────────────────────────────────────────────────────────────

  let adNumber = '';
  it("step 14 [instant · player] — Bob: `job ads`, `job apply` to the guild's ad; told the guild's own number", async () => {
    const ads = await say(bob, 'job ads');
    const n = /(\d+)\.? (?:The )?Moderators' Guild/.exec(ads.text)?.[1];
    expect(n, ads.text).toBeTruthy();
    adNumber = n!;
    const applied = await applyWith(bob, `job apply ${adNumber}`);
    const m = /Your application (\d+) to the Moderators' Guild is filed\./.exec(applied.text);
    expect(m, applied.text).not.toBeNull();
    bobApplication = m![1]!;
    record.push(`14 green: ad ${adNumber}; "${applied.text}"`);
  }, 300_000);

  it('step 15 [staged] — the same application, fired twice at one instant from two connections, files once (#195)', async () => {
    // Bob takes back step 14's, so the race is between two first filings.
    const withdrawn = await say(bob, `job withdraw ${bobApplication}`);
    expect(reasonOf(withdrawn.r), withdrawn.text).toBeNull();
    const second = await Session.open(handles.bob!, { startLocation: PLAZA });
    try {
      await second.drainProse();
      await bob.drainProse();
      bob.clearCaptures();
      second.clearCaptures();
      // A long budget: when the person's questions come one filing at a time, the second
      // filing's envelope waits out the first's whole interview.
      const pendings = [
        bob.cmd(`job apply ${adNumber}`, { timeoutMs: 240_000 }),
        second.cmd(`job apply ${adNumber}`, { timeoutMs: 240_000 }),
      ];
      const done = [false, false];
      void pendings[0]!.then(() => (done[0] = true), () => (done[0] = true));
      void pendings[1]!.then(() => (done[1] = true), () => (done[1] = true));
      // Answer every question as it comes, on whichever socket shows it — but
      // hold each filing's LAST answer until both filings are at it, then send
      // both back to back: the two filings land at the same instant.
      const answered = new Set<string>();
      const held: Array<{ s: Session; id: string }> = [];
      let heldAt = 0;
      let serialized = false;
      const deadline = Date.now() + 240_000;
      while (!(done[0] && done[1]) && Date.now() < deadline) {
        let progressed = false;
        for (const s of [bob, second]) {
          const p = s.takePrompt();
          if (!p) continue;
          progressed = true;
          if (answered.has(p.promptId)) continue;
          const note = promptNote(p);
          if (note.kind === 'prompt-dismissed' || note.kind === 'prompt-validation-failed') continue;
          answered.add(p.promptId);
          const label = labelOf(p);
          // Every frame reaches both sockets; the answer goes back on the first (a
          // probe found an answer on the second socket left both filings waiting).
          if (LAST_QUESTION.test(label)) held.push({ s: bob, id: p.promptId });
          else bob.answerPrompt(p.promptId, answerFor(label));
        }
        if (held.length === 2) {
          for (const h of held.splice(0)) h.s.answerPrompt(h.id, '');
        } else if (held.length === 1 && (done[0] || done[1] || Date.now() - heldAt > 5_000)) {
          // The other filing ended early, or is not asking until this one ends (a
          // person answers one question at a time): send the one held.
          serialized ||= !(done[0] || done[1]);
          held.splice(0).forEach((h) => h.s.answerPrompt(h.id, ''));
        }
        if (held.length === 1 && heldAt === 0) heldAt = Date.now();
        if (held.length === 0) heldAt = 0;
        if (!progressed) await new Promise((r) => setTimeout(r, 100));
      }
      const results = await Promise.all(pendings);
      const heard = squash(`${await results[0]!.said()} ${await results[1]!.said()} ${await bob.listen(1_500).catch(() => '')}`);
      const filed = [...heard.matchAll(/Your application (\d+) to the Moderators' Guild is filed\./g)].map((x) => x[1]!);
      expect(new Set(filed).size, heard).toBe(1);
      bobApplication = filed[0]!;
      const list = await say(wren, 'house applications at moderators');
      const mine = list.text.match(new RegExp(`\\d+\\. ${handles.bob} — member — waiting`, 'gi')) ?? [];
      expect(mine.length, list.text).toBe(1);
      record.push(
        `15 green: two filings from two sockets → one filed (application ${bobApplication})` +
          (serialized ? ' — one interview answered both (the questions came one at a time; each final answer sent as it was asked)' : ' — both final answers sent back to back') +
          `; the other answered ${results.map((r) => reasonOf(r) ?? r.status).join(' / ')}; heard "${heard.slice(0, 400)}"`,
      );
    } finally {
      second.close();
    }
  }, 300_000);

  it("step 16 [instant · player] — Wren lists Bob's application; Carol is refused the hire's path in the CMS; Bob reads his own", async () => {
    const list = await say(wren, 'house applications at moderators');
    expect(list.text, list.text).toMatch(new RegExp(` ${bobApplication}\\. ${handles.bob} — member — waiting`, 'i'));
    const hire = `${GUILD}/hires/${bobApplication}`;
    const carols = await read(carol, 'document', hire);
    expect(carols.status, carols.text).not.toBe(200);
    // ⚠ The CMS's denial is the store's own line ("you do not hold <path>, and it is not
    // public"), not the transcript's "You may not read <path>." — recorded as a wording gap.
    expect(carols.text, carols.text).toContain(hire);
    const bobs = await read(bob, 'document', hire);
    expect(bobs.status, bobs.text).toBe(200);
    record.push(`16 green: "${list.text}"; Carol ${carols.status} ${carols.text}; Bob reads ${hire} (Wren's read: ${(await read(wren, 'document', hire)).status})`);
  }, 120_000);

  it("step 17 [instant · player] — Wren admits Bob through the ad; Bob is on /guild/moderators/members, the one roll", async () => {
    const before = await guildCount(alice);
    const admitted = await say(wren, `house appoint ${handles.bob} to member at ${GUILD}`);
    expectOk(admitted.r);
    expect(admitted.text, admitted.text).toMatch(/is now a member of the Moderators' Guild/);
    const roll = await say(alice, `group show ${ROLL}`);
    expect(roll.text.toLowerCase(), roll.text).toContain(handles.bob!.toLowerCase());
    expect(await guildCount(alice)).toBe(before + 1);
    const list = await say(wren, 'house applications at moderators');
    expect(list.text, list.text).not.toMatch(new RegExp(`${handles.bob} — member — waiting`, 'i'));
    record.push(`17 green: "${admitted.text}"; the roll "${roll.text}"; the house ${before} → ${before + 1}`);
  }, 120_000);

  // ── W3c — one guild list: the roll is the membership ───────────────────

  it("step 17a [instant · player] — Alice, put on the roll by `group add` alone (no hire), is a member everywhere: the roster lists her, the members' door opens", async () => {
    const roster = await say(wren, `house roster at ${GUILD}`);
    expect(roster.text, roster.text).toMatch(/The Moderators' Guild — \d+ members/);
    expect(roster.text.toLowerCase(), roster.text).toContain(handles.alice!.toLowerCase());
    expect(roster.text.toLowerCase(), roster.text).toContain(handles.bob!.toLowerCase());
    alice.close();
    alice = await Session.open(handles.alice!, { startLocation: GUILD_HALL });
    const through = await say(alice, 'go back');
    expectOk(through.r);
    carol.close();
    carol = await Session.open(handles.carol!, { startLocation: GUILD_HALL });
    const refused = await say(carol, 'go back');
    expect(refused.text, refused.text).toMatch(/door is locked\. MEMBERS\b/);
    record.push(`17a green: roster "${roster.text.slice(0, 300)}"; Alice through the members' door; Carol refused`);
  }, 120_000);

  it("step 17b [instant · player] — Bob quits the guild: off the roll, off the roster, off the body's count", async () => {
    const before = await guildCount(alice);
    const quit = await say(bob, 'job quit moderators');
    expectOk(quit.r);
    expect(quit.text, quit.text).toContain("You quit the Moderators' Guild.");
    const roll = await say(alice, `group show ${ROLL}`);
    expect(roll.text.toLowerCase(), roll.text).not.toContain(handles.bob!.toLowerCase());
    const roster = await say(wren, `house roster at ${GUILD}`);
    expect(roster.text.toLowerCase(), roster.text).not.toContain(handles.bob!.toLowerCase());
    expect(await guildCount(alice)).toBe(before - 1);
    record.push(`17b green: "${quit.text}"; the house ${before} → ${before - 1}; roster "${roster.text.slice(0, 200)}"`);
  }, 120_000);

  // ── W4 — words packs ship ────────────────────────────────────────────────

  it("step 18 [staged] — a word two packs list names both paths; the path installs the named one (substitution: `calendar` for `clock`)", async () => {
    expect(
      installedPacks().packs.has('paths-second-listing'),
      'boot with WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash (packages/wire/fixtures/packs)',
    ).toBe(true);
    // A unique word still installs by itself.
    const unique = await say(alice, 'apps install rodney --yes');
    expect(reasonOf(unique.r), unique.text).toBeNull();
    const tie = await say(alice, 'apps install calendar --yes');
    expect(tie.text, tie.text).toContain(
      'calendar names more than one app: /platform/apps/calendar, /world/paths-fixture/apps/calendar. Give the path.',
    );
    const named = await say(alice, 'apps install /world/paths-fixture/apps/calendar --yes');
    expect(reasonOf(named.r), named.text).toBeNull();
    const apps = await say(alice, 'apps');
    expect(apps.text, apps.text).toMatch(/Almanac/);
    record.push(`18 green: rodney installed; "${tie.text}"; the path installed "${named.text}"; apps: "${apps.text.slice(0, 200)}"`);
  }, 120_000);

  it('step 19 [staged] — a pack shipping an archetype named like trade-hospitality\'s is refused at install, naming both packs', async () => {
    const log = serverLog();
    expect(log.length, 'an owned or kept world, booted with WIRE_EXTRA_PACKS').toBeGreaterThan(0);
    const line = 'paths-archetype-clash: archetype "hospitality" is already shipped by trade-hospitality — refused.';
    expect(log.includes(line), `the install log carries: ${line}`).toBe(true);
    expect(log).toMatch(/PackApi: pack 'paths-archetype-clash' FAILED at step 'flat-key' — booting without it/);
    expect(installedPacks().packs.has('paths-archetype-clash')).toBe(false);
    expect(installedPacks().packs.has('trade-hospitality')).toBe(true);
    record.push(`19 green: "${line}" — the world booted without the pack`);
  }, 60_000);

  it('step 20 [instant · player] — with a felling axe\'s parts in hand, `fit felling-axe` succeeds (#207)', async () => {
    await hand(alice, '/trade/smithing/thing/part/axe-head', { gradeBand: 'fine' });
    await hand(alice, '/trade/carpentry/thing/timber/axe-haft');
    const fit = await say(alice, 'fit felling-axe');
    expect(reasonOf(fit.r), fit.text).toBeNull();
    expect(fit.r.status, fit.text).toBe('ok');
    expect(fit.text, fit.text).toContain('You fit the parts together into a felling axe.');
    const inv = await say(alice, 'i');
    expect(inv.text, inv.text).toMatch(/felling axe/i);
    record.push(`20 green: "${fit.text.slice(0, 200)}"`);
  }, 120_000);

  // ── W5 — marks ─────────────────────────────────────────────────────────────

  it("step 21 [instant · player] — the Volk neon reads as before; the mark is at /corpo/veshko/brands/volk; a stranger's edit is refused", async () => {
    alice.close();
    alice = await Session.open(handles.alice!, { startLocation: BAR });
    const look = await say(alice, 'look at volk');
    expectOk(look.r);
    expect(look.text, look.text).toContain('the word VOLK stamped out in hard amber capitals');
    // Veshko's own reader — a seat on the firm's committee (staged) — finds the mark there.
    const vera = await Session.open(uniqueHandle('paths-vera'), { startLocation: PLAZA, committees: ['/corpo/veshko'] });
    try {
      const mark = await read(vera, 'content', '/corpo/veshko/brands/volk');
      expect(mark.status, mark.text.slice(0, 300)).toBe(200);
      expect(mark.data.name).toBe('Volk');
      // ⭐ Marks are public to read (ruling 7, W3c); Alice holds no pen there, so her edit is refused.
      const seen = await read(alice, 'content', '/corpo/veshko/brands/volk');
      expect(seen.status, seen.text.slice(0, 300)).toBe(200);
      expect(seen.data.name).toBe('Volk');
      const edit = await write(alice, 'content', '/corpo/veshko/brands/volk', { ...mark.data, descriptor: 'renamed by a stranger' });
      expect(edit.status, edit.text).not.toBe(200);
      expect((await read(vera, 'content', '/corpo/veshko/brands/volk')).data.descriptor).toBe(mark.data.descriptor);
      record.push(
        `21 green: "${look.text.slice(0, 160)}"; the mark reads for Veshko's committee and for Alice (${seen.status}); her edit refused ${edit.status} ${edit.text.slice(0, 160)}`,
      );
    } finally {
      vera.close();
    }
  }, 120_000);

  // Stage 2: steps 22+ appended after the standing merge
  // ── W6 — offices ───────────────────────────────────────────────────────────

  it("step 22 [instant · player] — Wren: `office list --in moderators` (Guild Master, a vacant Guild Clerk); seats Alice as Guild Clerk; the crawl carries it", async () => {
    overlay = await openOverlay(pat);
    const list = await say(wren, 'office list --in moderators');
    expect(list.text, list.text).toContain("The Moderators' Guild");
    expect(list.text, list.text).toMatch(/Guild Master \(elected\) — \S+/);
    expect(list.text, list.text).toContain('Guild Clerk (appointed by the Guild Master) — vacant');
    const seated = await say(wren, `office assign @${alice.playerId} clerk --in moderators`);
    expect(reasonOf(seated.r), seated.text).toBeNull();
    expect(seated.text, seated.text).toMatch(/\S+ is now the Guild Clerk of the Moderators' Guild\./);
    const line = await overlay.officeLine(/^The Guild Master appointed .+ as Guild Clerk\.$/);
    const after = await say(wren, 'office list --in moderators');
    expect(after.text, after.text).not.toContain('Guild Clerk (appointed by the Guild Master) — vacant');
    record.push(`22 green: "${list.text}" · "${seated.text}" · crawl "${line}"`);
  }, 180_000);

  it("step 23 [instant · player] — Wren seats Wren-alt as Guild Clerk (any character); Pat may not seat Wren-alt as Archivist (not a Compact character)", async () => {
    const guild = await say(wren, `office assign @${wrenAlt.playerId} clerk --in moderators`);
    expect(reasonOf(guild.r), guild.text).toBeNull();
    expect(guild.text, guild.text).toMatch(/is now the Guild Clerk of the Moderators' Guild\./);
    // The seat is the second character's: the crawl names her by the name on her record (`<handle> Second`).
    const line = await overlay!.officeLine(/^The Guild Master appointed .+ Second as Guild Clerk\.$/);
    const compact = await say(pat, `office assign @${wrenAlt.playerId} archivist`);
    expect(reasonOf(compact.r), compact.text).toBe('office-needs-compact-character');
    expect(compact.text, compact.text).toMatch(/\S+ is not their account's Compact character\. Only a Compact character may hold an office of the Compact\./);
    record.push(`23 green: "${guild.text}" · crawl "${line}" · "${compact.text}"`);
  }, 120_000);

  it('step 24 [instant · player] — Bob, not the Guild Master, may not seat the Guild Clerk', async () => {
    const r = await say(bob, `office assign @${bob.playerId} clerk --in moderators`);
    expect(reasonOf(r.r), r.text).toBe('office-not-appointer');
    expect(r.text, r.text).toContain('Only the Guild Master seats that office.');
    record.push(`24 green: "${r.text}"`);
  }, 120_000);

  it("step 25 [staged] — a Capital House Speaker elected to her seating: `office list` and `chamber` show the Speaker; the crawl carries the elected line", async () => {
    // ⭐ The floor's windows, shortened for the drive (an hour stands for each), as the
    // floor drive's SHORT list does. Standing ramps each holder's weight over
    // `conviction.buildPeriodSeconds` (Standing Act S.4: 7 days) — left at the law's
    // value, the closing count stays at 1%. A law-set dial: `config` refuses it.
    for (const [key, value] of [
      ['conviction.buildPeriodSeconds', 3600],
      ['legislature.certifyWindowSeconds', 3600],
      ['legislature.speakerVoteSeconds', 3600],
    ] as const) expectOk(await pat.cmd(`testharness setting ${key} ${value}`));
    await stageStanding(handles.alice!, 'capital', 900);
    await stageStanding(handles.carol!, 'capital', 600);
    try {
      const stood = await say(alice, 'election stand capital "Steady hands."');
      expect(stood.text, stood.text).toContain('You stand for Speaker of the Capital House.');
      for (const s of [alice, carol]) {
        const r = await say(s, 'election close capital');
        expect(r.text, r.text).toContain('You support closing nominations for Speaker of the Capital House.');
      }
      // The floor's windows are wall time (front-page D1): the wall clock moves.
      await advanceWallClock('40 minutes');
      await advanceWallClock('1 hour');
      const open = await say(carol, 'election capital');
      expect(open.text, open.text).toMatch(/Speaker of the Capital House — nominations closed [A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d\d [AP]M ?\. The vote is open until/);
      for (const s of [alice, carol]) expect((await say(s, `election vote capital ${handles.alice}`)).text).toContain('Your ballot: 1.');
      await advanceWallClock('70 minutes');
      const elected = await say(carol, 'election capital');
      expect(elected.text.toLowerCase(), elected.text).toMatch(new RegExp(`speaker of the capital house — ${handles.alice!.toLowerCase()}, seated`));
      const offices = await say(carol, 'office list');
      expect(offices.text.toLowerCase(), offices.text).toMatch(new RegExp(`speaker of the capital house \\[legislative/constituted\\] — ${handles.alice!.toLowerCase()}`));
      const chamber = await say(carol, 'chamber');
      expect(chamber.text.toLowerCase(), chamber.text).toMatch(new RegExp(`the capital house — speaker: ${handles.alice!.toLowerCase()}`));
      const line = await overlay!.officeLine(/elected .+ as its Speaker\.$/);
      record.push(`25 green (elected): "${elected.text.slice(0, 160)}" · office "${offices.text.slice(0, 160)}" · chamber "${chamber.text.slice(0, 120)}" · crawl "${line}"`);
    } finally {
      for (const h of [handles.alice!, handles.carol!]) await stageStanding(h, 'capital', null).catch(() => undefined);
    }
  }, 600_000);

  it("step 25a [instant · player] — the Ministry of Engineering: vacant, the PM's to seat; it holds /lib and the maintainer roll; Dana's edit refused, Pat's saved; seated, Dana saves — and is no archwizard", async () => {
    const offices = await say(carol, 'office list');
    expect(offices.text, offices.text).toContain('Minister of Engineering [executive/established] — vacant · duties with the Prime Minister');
    // A /lib file that is not code (title alone decides — the wizard bar is a separate gate), saved as it stands.
    const FILE = '/lib/command/command.schema.json';
    const got = await cmsGet(pat, '/api/cms/read', { backend: 'source', path: FILE });
    expect(got.status, got.text.slice(0, 300)).toBe(200);
    const body = ((got.json ?? {}) as { content?: string; body?: string }).content ?? ((got.json ?? {}) as { body?: string }).body ?? '';
    expect(body.length, got.text.slice(0, 300)).toBeGreaterThan(0);
    const refused = await writeText(dana, 'source', FILE, body);
    expect(refused.status, refused.text).not.toBe(200);
    expect(refused.text, refused.text).toContain('the Ministry of Engineering');
    const pats = await writeText(pat, 'source', FILE, body);
    expect(pats.status, pats.text).toBe(200);
    // The maintainer roll reads in the CMS, held by the Ministry (the Prime Minister reads it for the vacant seat).
    const roll = await read(pat, 'document', '/ops/maintainers');
    expect(roll.status, roll.text.slice(0, 300)).toBe(200);
    expect(roll.data.roll, JSON.stringify(roll.data)).toEqual(['/compact/executive/organization/engineering']);
    const seated = await say(pat, `office assign @${dana.playerId} minister-of-engineering`);
    expect(seated.text, seated.text).toMatch(/is now the Minister of Engineering, appointed by the Prime Minister\./);
    const danas = await writeText(dana, 'source', FILE, body);
    expect(danas.status, danas.text).toBe(200);
    // ⛔ Not an archwizard while seated (executive-slate Part 9, ruling 4): the conferral verb refuses her.
    const grant = await say(dana, `wizard grant ${handles.bob}`);
    expect(reasonOf(grant.r), grant.text).not.toBeNull();
    record.push(
      `25a green: "${offices.text.slice(0, 120)}…" · Dana refused ${refused.status} "${refused.text.slice(0, 200)}" · Pat saved · roll ${JSON.stringify(roll.data.roll)} · "${seated.text}" · Dana saved · wizard grant refused "${grant.text}"`,
    );
  }, 180_000);

  // ── W6b — the executive's organizations ────────────────────────────────────

  it("step 25b [instant · player] — the six executive organizations answer under /compact/executive/organization/, nothing at the old flat paths; an appropriation, a release and a mute still work", async () => {
    // ⚠ No verb shows a path's holder (W6): the row is read where it now is, and the flat path reads nothing.
    const SIX: ReadonlyArray<[string, string]> = [
      ['trade', 'the Ministry of Trade'],
      ['treasury', 'the Treasury'],
      ['capital', 'the Receivership'],
      ['archive', 'the Archive'],
      ['press', 'the Compact'],
      ['constabulary', 'the Constabulary'],
    ];
    const ORG = '/compact/executive/organization';
    const seen: string[] = [];
    for (const [key, name] of SIX) {
      const row = await read(pat, 'content', `${ORG}/${key}`);
      expect(row.status, `${key}: ${row.text.slice(0, 300)}`).toBe(200);
      expect(row.text, row.text.slice(0, 300)).toContain(name);
      const flat = await read(pat, 'content', `/compact/${key}`);
      expect(flat.status, `/compact/${key}: ${flat.text.slice(0, 300)}`).not.toBe(200);
      seen.push(`${key} ${row.status}/${flat.status}`);
    }
    // The Treasury appropriates (the Prime Minister carries the vacant Minister of Finance's duties).
    const appropriated = await say(pat, 'treasury appropriate 10 to /world/lounge/idea/business');
    expect(reasonOf(appropriated.r), appropriated.text).toBeNull();
    expect(appropriated.text, appropriated.text).toMatch(/The Treasury appropriates 10 zorkmids/);
    // The press office releases (named by its path: a path stands the organization up; a word finds a resident one).
    const appointed = await say(pat, `house appoint me to communications-director at ${ORG}/press`);
    expect(reasonOf(appointed.r), appointed.text).toBeNull();
    const released = await say(pat, `press post "The paths drive, 25b" --as ${ORG}/press --kind notice`);
    expect(reasonOf(released.r), released.text).toBeNull();
    // A constable (Alice, on the guild's roll since 17a) mutes Carol. `house appoint` reaches somebody
    // standing in front of you: Alice and Carol come back to the plaza, where Pat is.
    for (const who of ['alice', 'carol'] as const) {
      const s = who === 'alice' ? alice : carol;
      s.close();
      const back = await Session.open(handles[who]!, { startLocation: PLAZA });
      if (who === 'alice') alice = back;
      else carol = back;
    }
    const sworn = await say(pat, `house appoint ${handles.alice} to constable at ${ORG}/constabulary`);
    expect(reasonOf(sworn.r), sworn.text).toBeNull();
    const muted = await say(alice, `mod mute ${handles.carol} --in help --for 1h --rule 2`, 1_000);
    expect(reasonOf(muted.r), muted.text).toBeNull();
    expect(muted.text, muted.text).toMatch(/muted/);
    // ⭐ D24: an organization's word is the shortest trailing part of its address — a firm's is its folder.
    await say(pat, 'house applications at /corpo/veshko/organization'); // stands the firm up (load on use)
    const words: string[] = [];
    for (const word of ['veshko', 'veshko/organization', 'executive/organization/press', 'constabulary']) {
      const r = await say(pat, `house applications at ${word}`);
      expect(r.text, `${word}: ${r.text}`).not.toContain('There is no house called');
      words.push(`${word} → "${r.text.slice(0, 60)}"`);
    }
    record.push(
      `25b green: ${seen.join(' · ')} · "${appropriated.text.slice(0, 120)}" · "${released.text.slice(0, 120)}" · "${muted.text.slice(0, 160)}" · ${words.join(' · ')}`,
    );
  }, 300_000);


  // ── W7 — the court and its cases at paths; votes under their parents; the show ──

  let caseN = 0;
  it("step 26 [instant · player] — a Constabulary seat mutes Carol with --propose 7d; Carol contests case 1; `court` lists it; it is /compact/court/cases/1, refused to a stranger's cat and CMS read", async () => {
    const act = await say(alice, `mod mute ${handles.carol} --realm --for 3d --rule 2 --propose 7d`, 1_000);
    expect(reasonOf(act.r), act.text).toBeNull();
    const m = /Asked the court for [^:]+: case (\d+)\./.exec(act.text);
    expect(m, act.text).not.toBeNull();
    caseN = Number(m![1]);
    // ⭐ Numbered per court — the Compact's court's first case on a fresh world.
    expect(caseN, act.text).toBe(1);
    const contested = await say(carol, `court contest ${caseN} it was a quote, read the line before it`);
    expect(reasonOf(contested.r), contested.text).toBeNull();
    expect(contested.text, contested.text).toContain(`the court will decide case ${caseN}.`);
    const docket = await say(bob, 'court');
    expect(docket.text, docket.text).toMatch(/The court — \d+ open cases?/);
    expect(docket.text, docket.text).toMatch(new RegExp(`\\b${caseN} ${handles.carol} muted in .+, rule 2 · proposed 7 days contested`, 'i'));
    const CASE = `/compact/court/cases/${caseN}`;
    // The court's holder reads it (Pat, for the Office of the Prime Minister); the accused reads her own.
    const pats = await read(pat, 'document', CASE);
    expect(pats.status, pats.text.slice(0, 300)).toBe(200);
    expect(pats.data.state, JSON.stringify(pats.data).slice(0, 300)).toBe('contested');
    const carols = await read(carol, 'document', CASE);
    expect(carols.status, carols.text.slice(0, 300)).toBe(200);
    // ⭐ A stranger: refused by `cat` and by the CMS read — the court's projection is the only public read.
    const bobsCms = await read(bob, 'document', CASE);
    expect(bobsCms.status, bobsCms.text).not.toBe(200);
    const bobsCat = await say(bob, `cat ${CASE}`);
    expect(bobsCat.text, bobsCat.text).not.toContain('it was a quote');
    expect(bobsCat.text, bobsCat.text).not.toContain('respondentKey');
    record.push(
      `26 green: "${act.text.slice(0, 160)}" · "${contested.text}" · docket "${docket.text.slice(0, 200)}" · Pat ${pats.status}, Carol ${carols.status}, Bob CMS ${bobsCms.status} "${bobsCms.text.slice(0, 120)}", Bob cat "${bobsCat.text.slice(0, 120)}"`,
    );
  }, 180_000);

  it("step 27 [instant · player] — `court case 1` names the jury as poll 1 under the case; `poll vote 1 1 --in cases/1` casts; the jury is …/cases/1/jury in the CMS and no ballot is anywhere in the tree", async () => {
    const CASE = `/compact/court/cases/${caseN}`;
    const view = await say(bob, `court case ${caseN}`);
    expect(view.text, view.text).toContain(`Case ${caseN} at the Compact's court (${CASE}) — ${handles.carol}`);
    expect(view.text, view.text).toContain(
      `The advisory jury: poll 1 under this case — \`poll vote 1 <answer> --in cases/${caseN}\`.`,
    );
    const voted = await say(bob, `poll vote 1 1 --in cases/${caseN}`);
    expect(reasonOf(voted.r), voted.text).toBeNull();
    expect(voted.text, voted.text).toContain(`You voted for "uphold" in case ${caseN} at the court's poll 1.`);
    const voted2 = await say(alice, `poll vote 1 2 --in cases/${caseN}`);
    expect(reasonOf(voted2.r), voted2.text).toBeNull();
    const JURY = `${CASE}/jury`;
    const jury = await read(pat, 'document', JURY);
    expect(jury.status, jury.text.slice(0, 300)).toBe(200);
    expect(jury.data.question, JSON.stringify(jury.data)).toBe(`Case ${caseN} — uphold, lift, or vary?`);
    // ⭐⭐ No ballot is anywhere: the case's subtree holds the case and its jury — nothing a voter wrote —
    // by the CMS tree (DocumentApi.list), by `ls`, and by the MQL path seed (`find`).
    const NEEDLES = ['ballot', 'slip', 'voter', 'account:'];
    const tree = await cmsGet(pat, '/api/cms/tree', { backend: 'document', path: CASE });
    expect(tree.status, tree.text.slice(0, 300)).toBe(200);
    expect(tree.text, tree.text.slice(0, 600)).toContain(JURY);
    for (const n of NEEDLES) expect(tree.text.toLowerCase(), `tree: ${n}`).not.toContain(n);
    const juryTree = await cmsGet(pat, '/api/cms/tree', { backend: 'document', path: JURY });
    for (const n of NEEDLES) expect(juryTree.text.toLowerCase(), `jury tree: ${n}`).not.toContain(n);
    for (const n of NEEDLES) expect(JSON.stringify(jury.data).toLowerCase(), `jury doc: ${n}`).not.toContain(n);
    const ls = await say(pat, `ls ${CASE}`);
    for (const n of NEEDLES) expect(ls.text.toLowerCase(), `ls: ${n} — ${ls.text}`).not.toContain(n);
    const lsJury = await say(pat, `ls ${JURY}`);
    for (const n of NEEDLES) expect(lsJury.text.toLowerCase(), `ls jury: ${n} — ${lsJury.text}`).not.toContain(n);
    const found = await say(pat, `find ${JURY}/**`);
    for (const n of NEEDLES) expect(found.text.toLowerCase(), `find: ${n} — ${found.text}`).not.toContain(n);
    const docs = await read(pat, 'document', `${JURY}/ballots`);
    expect(docs.status, docs.text.slice(0, 200)).not.toBe(200);
    record.push(
      `27 green: "${view.text.slice(0, 260)}" · "${voted.text}" · jury ${jury.status} "${String(jury.data.question)}" · tree ${tree.status} (${tree.text.length} bytes, no ballot) · ls "${ls.text.slice(0, 160)}" · ls jury "${lsJury.text.slice(0, 120)}" · find "${found.text.slice(0, 120)}"`,
    );
  }, 180_000);

  it("step 28 [instant · player] — a bill filed and seconded: its vote is kept under the bill, /compact/legislature/bills/<n>/votes/1 (G4)", async () => {
    await stageStanding(handles.pat!, 'capital', 500);
    const drafted = await say(alice, 'bill draft "The paths bill"');
    const dm = /Drafted (\/home\/\S+\/bills\/([a-z0-9-]+))\./.exec(drafted.text);
    expect(dm, drafted.text).not.toBeNull();
    const wrote = await write(alice, 'document', dm![1]!, {
      title: 'The paths bill',
      instrument: 'directive',
      status: 'draft',
      version: 'v0',
      enactment: { process: 'enacted', body: 'the legislature', when: '' },
      articles: [{ id: '1', title: 'Votes', provisions: [{ id: '1.1', text: 'A vote is kept under what asked it.' }] }],
    });
    expect(wrote.status, wrote.text).toBe(200);
    const filed = await say(alice, `bill file ${dm![2]}`);
    const n = /Filed bill (\d+)/.exec(filed.text)?.[1];
    expect(n, filed.text).toBeTruthy();
    const seconded = await say(pat, `bill second ${n}`);
    expect(seconded.text, seconded.text).toContain(`Seconded bill ${n}.`);
    const VOTE = `/compact/legislature/bills/${n}/votes/1`;
    const vote = await read(pat, 'document', VOTE);
    expect(vote.status, vote.text.slice(0, 300)).toBe(200);
    expect(vote.data, JSON.stringify(vote.data).slice(0, 300)).toMatchObject({ parent: `/compact/legislature/bills/${n}`, n: 1, counting: 'standing' });
    record.push(`28 green: "${filed.text.slice(0, 120)}" · "${seconded.text.slice(0, 120)}" · ${VOTE} ${vote.status} ${JSON.stringify(vote.data).slice(0, 200)}`);
  }, 180_000);

  it("step 29 [instant · player] — Pat asks the show's poll 1 at /compact/executive/show/polls/1; Alice: `poll vote 1 2`; `poll` lists the show's poll and the jury, each with its owner", async () => {
    const asked = await say(pat, 'poll ask "What should we build next week?" harbor mill bridge');
    expect(reasonOf(asked.r), asked.text).toBeNull();
    expect(asked.text, asked.text).toContain('Poll 1 is open: What should we build next week? — 1 harbor · 2 mill · 3 bridge.');
    const POLL = '/compact/executive/show/polls/1';
    const doc = await read(pat, 'document', POLL);
    expect(doc.status, doc.text.slice(0, 300)).toBe(200);
    expect(doc.data, JSON.stringify(doc.data).slice(0, 300)).toMatchObject({ parent: '/compact/executive/show', n: 1, question: 'What should we build next week?' });
    const voted = await say(alice, 'poll vote 1 2');
    expect(voted.text, voted.text).toContain(`You voted for "mill" in the show's poll 1.`);
    const listed = await say(bob, 'poll');
    expect(listed.text, listed.text).toContain('The show — poll 1: "What should we build next week?" harbor 0 · mill 1 · bridge 0');
    expect(listed.text, listed.text).toContain(`Case ${caseN} at the court — poll 1 (advisory jury): tallies hidden until close`);
    record.push(`29 green: "${asked.text}" · ${POLL} ${doc.status} · "${voted.text}" · poll "${listed.text}"`);
  }, 120_000);

  it("step 30 [instant · player] — `court case 1 --in nowhere`: There is no court called nowhere.", async () => {
    const r = await say(bob, `court case ${caseN} --in nowhere`);
    expect(reasonOf(r.r), r.text).toBe('court-no-such-court');
    expect(r.text, r.text).toContain('There is no court called nowhere.');
    const named = await say(bob, `court case ${caseN} --in /compact/court`);
    expect(named.text, named.text).toContain(`Case ${caseN} at the Compact's court`);
    record.push(`30 green: "${r.text}" · --in /compact/court "${named.text.slice(0, 80)}"`);
  }, 60_000);

  it("step 30a [instant · player] — what still applies after standing (D42): the show is a subject at /compact/executive/show, titled The Show, held by the Office of the PM — the PM asks its polls, a stranger may not", async () => {
    const show = await read(pat, 'document', '/compact/executive/show');
    expect(show.status, show.text.slice(0, 300)).toBe(200);
    expect(show.data.title, JSON.stringify(show.data).slice(0, 300)).toBe('The Show');
    // The pen is the Office's (through /compact, the platform's maintainers): Pat asked in step 29; Carol may not.
    const refused = await say(carol, 'poll ask "Who?" me you');
    expect(reasonOf(refused.r), refused.text).toBe('poll-not-host');
    expect(refused.text, refused.text).toContain('Only the host of a show asks a poll.');
    const elsewhere = await say(pat, 'poll ask "Where?" here there --in cases/1');
    expect(reasonOf(elsewhere.r), elsewhere.text).toBe('poll-asked-under-show');
    // ⚠ Superseded or unbuilt (recorded in the plan, W7): the three show-moderator seats (standing D42 —
    // the stream is the constables'), the lease of the set and green room to the Office (no shipped lease
    // grants an organization), the crew jar settling to the Office (the Office keeps no premises), and the
    // appropriation repeal (the studio has no appropriation in law).
    record.push(`30a green (what applies): show ${show.status} "${String(show.data.title)}" · Carol "${refused.text}" · --in "${elsewhere.text}"`);
  }, 60_000);

  // ── W8 — gigs under their board ───────────────────────────────────────

  const MEMBERS_ROOM = '/world/saxonberg/guild-hall/place/members-room';
  const MEMBERS_BOARD = '/world/saxonberg/guild-hall/thing/members-board';
  const TESTBED_BOARD = '/world/testbed/thing/job-board';
  const MEMBERS_ONLY = "The members' board is for members of the Moderators' Guild.";

  it("step 31 [instant · player] — Alice in the members' room by day and at night: the members' board is seen in the room's light", async () => {
    // Money for her posting first (a login elsewhere re-homes her).
    await fundedAccount(handles.alice!, 40, 'paths drive step 32');
    for (const s of [alice, bob, carol, pat, dana]) await nourish(s);
    // ⚠ Staging (the full drive's lesson): Bob has stood on the open plaza since
    // step 25b, and the advance to noon can run a whole night — a body left out
    // in it is not conscious by morning ("not conscious enough", the `go back`
    // validator). He and Wren wait out the night indoors, at the guild hall —
    // and so do Pat and Dana, who stood there too and seat each other at 38a
    // (left out through 31's two nights, neither was re-homed by a login and
    // Pat could not find Dana: `no-target`).
    pat = await reopen(pat, handles.pat!, GUILD_HALL);
    dana = await reopen(dana, handles.dana!, GUILD_HALL);
    // Carol too: she alone was left out, and step 36 found her where no
    // government reaches (sweep-2 W12).
    carol = await reopen(carol, handles.carol!, GUILD_HALL);
    wren.close();
    wren = await Session.open(handles.wren!, { startLocation: GUILD_HALL, characters: 2, character: 0 });
    bob.close();
    bob = await Session.open(handles.bob!, { startLocation: GUILD_HALL });
    const seen: string[] = [];
    for (const hour of [12, 22]) {
      // Fed before EACH night's jump: once a body is dying of thirst a
      // later meal does not save it (run 8 lost Carol at the end of 38c).
      for (const s of [alice, bob, carol, pat, dana]) await nourish(s);
      const t0 = Date.now();
      await advanceToHour(hour);
      seen.push(`(advance to ${hour}:00 took ${Math.round((Date.now() - t0) / 1000)} s)`);
      if (hour === 12) {
        // Staging for step 33, by DAY (a person is named by sight: at night
        // the plaza hides him): Bob quit the guild at 17b; the Guild Master,
        // standing with him, puts him back on the roll.
        // (They spent the night at the guild hall — above.) A night's jump
        // outruns a body's meals as it does a player's.
        await nourish(bob);
        await say(wren, 'wake');
        const woke = await say(bob, 'wake');
        const where = await say(bob, 'look');
        const body = await say(bob, 'assess me');
        expectOk((await say(wren, `group add ${ROLL} ${handles.bob}`)).r);
        // A member again, he walks through the members' door (17a's way in).
        const went = await say(bob, 'go back');
        expect(went.r.status, `wake "${woke.text}" · look "${where.text.slice(0, 200)}" · go back "${went.text}" · assess "${body.text.slice(0, 300)}"`).toBe('ok');
      }
      alice.close();
      alice = await Session.open(handles.alice!, { startLocation: MEMBERS_ROOM });
      const look = await say(alice, 'look');
      expect(look.text, `at ${hour}:00 — ${look.text}`).toMatch(/members' board/i);
      expect(look.text, `at ${hour}:00 — ${look.text}`).not.toMatch(/pitch dark|too dark to see/i);
      seen.push(`${hour}:00 "${look.text.slice(0, 160)}"`);
    }
    record.push(`31 green: ${seen.join(' · ')}`);
    // ⚠ Two clock advances (up to a game day each) settle the whole world:
    // 283 s on a quiet box, over 300 s under the soak lane's load.
  }, 900_000);

  it("step 32 [instant · player] — Alice: `job post watch the members room for 2 hours for 10` binds as gig 1 on the members' board (#221)", async () => {
    const posted = await say(alice, 'job post watch the members room for 2 hours for 10');
    expectOk(posted.r);
    expect(posted.text, posted.text).toContain(
      "Posted gig 1 on the members' board: watch the members room for 2 hours, for 10 zorkmids (held in escrow once it is claimed).",
    );
    const paper = storedRows('documents', { path: `${MEMBERS_BOARD}/gigs/1` });
    expect(paper, JSON.stringify(paper).slice(0, 300)).toHaveLength(1);
    const data = (paper[0]!.data ?? {}) as Record<string, unknown>;
    expect(paper[0]!.kind).toBe('gig');
    expect(data.state).toBe('open');
    const row = storedRows('contracts', { boardPath: MEMBERS_BOARD, n: 1 });
    expect(row, JSON.stringify(row).slice(0, 300)).toHaveLength(1);
    expect(row[0]!.path).toBe(`${MEMBERS_BOARD}/gigs/1`);
    expect((row[0]!.clause as { condition?: { gameHours?: number } }).condition?.gameHours).toBe(2);
    record.push(`32 green: "${posted.text}" · paper ${String(paper[0]!.path)} (${String(data.state)})`);
  }, 120_000);

  it("step 33 [instant · player] — Carol, not a member, in the room: `job` and `job claim 1` refused (what the board is for); Bob, a member: `job claim 1` succeeds and the reward is held", async () => {
    carol.close();
    carol = await Session.open(handles.carol!, { startLocation: MEMBERS_ROOM });
    const browse = await say(carol, 'job');
    expect(reasonOf(browse.r), browse.text).toBe('job-board-members-only');
    expect(browse.text, browse.text).toContain(MEMBERS_ONLY);
    expect(browse.text, browse.text).not.toMatch(/watch the members room/);
    const claim = await say(carol, 'job claim 1');
    expect(reasonOf(claim.r), claim.text).toBe('job-board-members-only');
    expect(claim.text, claim.text).toContain(MEMBERS_ONLY);
    // Bob walked in at step 31 (a member again); awake, if the night took him.
    await say(bob, 'wake');
    const bobSees = await say(bob, 'look');
    const listed = await say(bob, 'job');
    expect(listed.text, `${listed.text} — Bob sees "${bobSees.text.slice(0, 200)}"`).toMatch(/\[1\] watch/);
    const taken = await say(bob, 'job claim 1');
    expectOk(taken.r);
    const row = storedRows('contracts', { boardPath: MEMBERS_BOARD, n: 1 });
    expect(row[0]!.state).toBe('claimed');
    expect(String(row[0]!.claimant)).toBe(`${AVATAR}${bob.playerId}`);
    const held = storedRows('contract_events', { contractId: row[0]!.contractId, event: 'claimed' });
    expect(String(held[0]?.txId ?? ''), JSON.stringify(held)).not.toBe('');
    const paper = storedRows('documents', { path: `${MEMBERS_BOARD}/gigs/1` });
    expect(((paper[0]!.data ?? {}) as Record<string, unknown>).state).toBe('claimed');
    record.push(`33 green: Carol "${browse.text}" · "${claim.text}" · Bob "${taken.text}" (escrow tx ${String(held[0]?.txId)})`);
  }, 180_000);

  it("step 34 [staged · staged] — a board whose rules set a posting fee charges it to the board's holder; a board whose holder cannot be paid refuses the post", async () => {
    // The members' board with a fee (staged): the guild holds the room it stands in.
    await stage(MEMBERS_BOARD, 'setPostingFee', 2);
    try {
      const posted = await say(alice, 'job post watch the members room for 1 hours for 3');
      expectOk(posted.r);
      expect(posted.text, posted.text).toContain('Posted gig 2 on the members\' board');
      expect(posted.text, posted.text).toContain('The board took its posting fee, 2 zorkmids.');
      const row = storedRows('contracts', { boardPath: MEMBERS_BOARD, n: 2 });
      const guild = storedRows('bank_accounts', { owner: GUILD });
      expect(guild, JSON.stringify(guild).slice(0, 300)).toHaveLength(1);
      const legs = storedRows('bank_ledger', {
        fromAccount: `escrow:contract:${String(row[0]!.contractId)}`,
        toAccount: guild[0]!.accountId,
      });
      expect(legs.map((l) => l.amount), JSON.stringify(legs).slice(0, 300)).toEqual([200]);
      record.push(`34 green (fee): "${posted.text}" · ${legs.length} leg ${String(legs[0]?.amount)} to ${String(guild[0]!.accountId)}`);
    } finally {
      await stage(MEMBERS_BOARD, 'setPostingFee', 0);
    }
    // The testbed's board with a fee (staged): its place is a group's, which keeps no account.
    await stage(TESTBED_BOARD, 'setPostingFee', 1);
    try {
      alice.close();
      alice = await Session.open(handles.alice!, { startLocation: PLAZA });
      const refused = await say(alice, 'job post watch here for 1 hours for 1');
      expect(reasonOf(refused.r), refused.text).toBe('job-fee-no-payee');
      record.push(`34 green (no payee): "${refused.text}"`);
    } finally {
      await stage(TESTBED_BOARD, 'setPostingFee', 0);
    }
  }, 180_000);

  // ── W9 — local law ─────────────────────────────────────────────────────

  it("step 35 [instant · player] — Pat sets Market Street's sales tax; 0.20 is refused citing the range; `config … --at` names who sets it", async () => {
    pat = await reopen(pat, handles.pat!, CORNER);
    const set = await say(pat, 'treasury set banking.salesTaxRate 0.05 --at market-street');
    expectOk(set.r);
    expect(set.text, set.text).toContain(
      "Market Street's sales tax is now 5% (the realm's is 8%; the Compact allows 0–15%). On the record.",
    );
    const over = await say(pat, 'treasury set banking.salesTaxRate 0.20 --at market-street');
    expect(over.r.status, over.text).not.toBe('ok');
    expect(over.text, over.text).toContain('The Compact allows a sales tax between 0% and 15%.');
    const config = await say(pat, 'config banking.salesTaxRate 0.05 --at market-street');
    expect(config.r.status, config.text).not.toBe('ok');
    expect(config.text, config.text).toContain(
      'The sales tax is set by the Minister of Finance (Treasury and Credit Act, S.1): `treasury set`.',
    );
    // The value is a document at Market Street's path, and the realm's row is untouched.
    const kept = storedRows('documents', { kind: 'local-law' });
    expect(kept.map((d) => [d.path, (d.data as { value?: string }).value]), JSON.stringify(kept)).toContainEqual([
      '/address/market-street/banking.salesTaxRate',
      '0.05',
    ]);
    const realm = await say(pat, 'config banking.salesTaxRate');
    expect(realm.text, realm.text).toContain('0.08');
    record.push(`35 green: "${set.text}" · "${over.text}" · "${config.text}"`);
  }, 180_000);

  it('step 36 [instant · player] — a Market Street sale is taxed at 5%; `government` there prints the local-law line, in Saxonberg Square none', async () => {
    // Every Market Street counter is trade only: Alice buys as Dave's Bar's
    // buyer (the eternal-city drive's staging), on the house's account.
    alice = await reopen(alice, handles.alice!, GROCER);
    carol = await reopen(carol, handles.carol!, CORNER);
    await stage(BAR_HOUSE, 'appoint', { $character: alice.handle }, 'head-bartender');
    // ⚠ Staging (the full drive's lesson): the bar's house account pays its
    // wages through every clock advance before this step (31 runs two), and
    // once came up short of six coffees. The Treasury tops it up first — the
    // appropriation 25b proved (Pat carries the vacant Minister of Finance's seat).
    const topped = await say(pat, `treasury appropriate 60 to ${BAR_HOUSE}`);
    expect(reasonOf(topped.r), topped.text).toBeNull();
    expect((await say(alice, 'wallet use house')).text).toMatch(/house account of Dave's Bar/);
    const buy = await say(alice, 'buy coffee 6');
    expect(buy.r.status, buy.text).toBe('ok');
    expect(buy.text, buy.text).toMatch(/The register rings\./);
    // The sale's own posting: its sales and its tax legs, one transaction (money-sweep W4).
    const mine = storedRows('bank_ledger', { actor: `${AVATAR}${alice.playerId}`, category: 'sales' });
    const sale = mine.sort((a, b) => Number(b.realAt ?? 0) - Number(a.realAt ?? 0))[0];
    expect(sale, JSON.stringify(mine)).toBeDefined();
    const legs = storedRows('bank_ledger', { txId: sale!.txId });
    const taxable = legs.filter((l) => l.category === 'sales').reduce((n, l) => n + Number(l.amount), 0);
    const tax = legs.filter((l) => l.category === 'tax').reduce((n, l) => n + Number(l.amount), 0);
    // Ledger amounts are in the ledger's minor unit (36 zorkmids = 3600).
    expect(taxable, JSON.stringify(legs)).toBeGreaterThan(0);
    expect(tax, JSON.stringify(legs)).toBe(Math.floor(taxable * 0.05));
    expect(Math.floor(taxable * 0.08), 'the realm rate would differ').not.toBe(tax);

    const here = await say(carol, 'government');
    // Where she stands and how she is, said with a failure: this read is the place's.
    const at = here.text.includes('Local law here') ? '' : ` · look "${(await say(carol, 'look')).text.slice(0, 300)}" · assess "${(await say(carol, 'assess me')).text.slice(0, 300)}"`;
    expect(here.text, here.text + at).toContain("Local law here: sales tax 5% (Market Street) — the realm's is 8%.");
    const square = await Session.open(uniqueHandle('paths-dora'), { startLocation: SQUARE });
    try {
      expectOk(await square.cmd('introduce'));
      const there = await say(square, 'government');
      expect(there.text, there.text).not.toContain('Local law here');
      record.push(`36 green: tax ${tax} on ${taxable} (legs ${legs.length}) · Market Street "${here.text}" · the square "${there.text}"`);
    } finally {
      square.close();
    }
  }, 300_000);

  // ── W10 — the wiki by path; the guild's handbook ───────────────────────

  it('step 37 [instant · player] — `wiki /wiki/main/oak` and `wiki oak` read one page; after `wiki move oak oak-tree`, `wiki oak` reads it, marked as a redirect', async () => {
    const byPath = await say(carol, 'wiki /wiki/main/oak');
    expectOk(byPath.r);
    const byName = await say(carol, 'wiki oak');
    expectOk(byName.r);
    const head = /Oak \(main:oak, rev (\d+)\)/;
    expect(byPath.text, byPath.text).toMatch(head);
    expect(byName.text, byName.text).toMatch(head);
    expect(head.exec(byPath.text)![1]).toBe(head.exec(byName.text)![1]);

    const moved = await say(carol, 'wiki move oak oak-tree');
    expectOk(moved.r);
    expect(moved.text, moved.text).toContain("Renamed 'oak' to 'oak-tree'. The old name still resolves.");
    const old = await say(carol, 'wiki oak');
    expectOk(old.r);
    expect(old.text, old.text).toMatch(/Oak \(main:oak-tree, rev \d+ — redirected from 'oak'\)/);
    const now = await say(carol, 'wiki /wiki/main/oak-tree');
    expect(now.text, now.text).toMatch(/Oak \(main:oak-tree, rev \d+\)/);
    expect(now.text, now.text).not.toContain('redirected');

    // 37a (paths D18) — a species page answers at its path.
    const dwarf = await say(carol, 'wiki /wiki/main/dwarf');
    expectOk(dwarf.r);
    expect(dwarf.text, dwarf.text).toMatch(/Dwarf \(main:dwarf, rev \d+\)/);
    record.push(
      `37 green: "${byPath.text.slice(0, 60)}" = "${byName.text.slice(0, 60)}" · "${moved.text}" · "${old.text.slice(0, 80)}" · 37a "${dwarf.text.slice(0, 50)}"`,
    );
  }, 180_000);

  it('step 38 [instant · player] — Alice (a member) saves revision 2 of the handbook; Carol is refused naming the guild; anyone reads it, by its path and in the CMS', async () => {
    // Alice has been on the guild's roll since step 11 (Wren's `group add`).
    const saved = await act(alice, `wiki edit ${HANDBOOK} --summary "the watch rota"`, () =>
      "# The Moderators' Handbook\n\n## The watch rota {#the-watch-rota}\n\nTwo members on the floor at every Court Day.\n",
    );
    expectOk(saved.r);
    expect(saved.text, saved.text).toContain(`Saved revision 2 of ${HANDBOOK}.`);

    const refused = await say(carol, `wiki edit ${HANDBOOK}`);
    expect(refused.r.status, refused.text).not.toBe('ok');
    expect(reasonOf(refused.r), refused.text).toBe('wiki-denied');
    expect(refused.text, refused.text).toContain(`Only members of the Moderators' Guild may edit ${HANDBOOK}.`);

    const readIt = await say(carol, 'wiki /wiki/moderators-guild/handbook');
    expectOk(readIt.r);
    expect(readIt.text, readIt.text).toContain(`The Moderators' Handbook (${HANDBOOK}, rev 2)`);
    expect(readIt.text, readIt.text).toContain('Two members on the floor at every Court Day.');

    // The CMS's document tree, by path — read-only (G8).
    const tree = await cmsGet(carol, '/api/cms/tree', { backend: 'document', path: '/wiki/moderators-guild' });
    expect(tree.status, tree.text).toBe(200);
    expect(tree.text, tree.text).toContain('/wiki/moderators-guild/handbook');
    const source = await cmsGet(carol, '/api/cms/read', { backend: 'document', path: '/wiki/moderators-guild/handbook' });
    expect(source.status, source.text).toBe(200);
    expect(source.text, source.text).toContain('The watch rota');
    const vandal = await writeText(alice, 'document', '/wiki/moderators-guild/handbook', 'vandal');
    expect(vandal.status, vandal.text).not.toBe(200);
    expect(vandal.text, vandal.text).toContain('read-only here');
    record.push(
      `38 green: "${saved.text}" · "${refused.text}" · "${readIt.text.slice(0, 70)}" · CMS tree ${tree.status}, read ${source.status}, write ${vandal.status} "${vandal.text.slice(0, 120)}"`,
    );
  }, 180_000);

  // ── W11 — the locality tree under /address ─────────────────────────────

  it('step 38a [instant · player] — `office list` shows the Surveyor General, appointed by the Prime Minister; the PM seats Dana', async () => {
    // ⚠ Staging (the full drive's lesson): step 31 left the clock at 22:00, and
    // `office assign` names a person standing with you — the appointment
    // happens by day.
    // Carol has stood on Market Street's corner since 36: she waits out the
    // day and the night (38c) indoors — runs 7, 8 and 10 found her dead of
    // thirst on the corner at the end of 38c's jump, fed or not.
    carol = await reopen(carol, handles.carol!, GUILD_HALL);
    for (const s of [alice, bob, carol, pat, dana]) await nourish(s);
    await advanceToHour(12);
    pat = await reopen(pat, handles.pat!, GUILD_HALL);
    dana = await reopen(dana, handles.dana!, GUILD_HALL);
    alice = await reopen(alice, handles.alice!, GUILD_HALL);
    const offices = await say(carol, 'office list');
    expectOk(offices.r);
    expect(offices.text, offices.text).toContain('Surveyor General [executive/established] — vacant · duties with the Prime Minister');
    // Dana holds the Minister of Engineering's seat since 25a; a second office is no bar.
    const seated = await say(pat, `office assign @${dana.playerId} surveyor-general`);
    if (seated.r.status !== 'ok') {
      const patSees = (await say(pat, 'look')).text;
      const danaSees = (await say(dana, 'look')).text;
      const danaBody = (await say(dana, 'assess me')).text;
      throw new Error(`"${seated.text}" — Pat sees "${patSees.slice(0, 300)}" · Dana sees "${danaSees.slice(0, 300)}" · Dana "${danaBody.slice(0, 300)}"`);
    }
    expect(seated.text, seated.text).toMatch(/is now the Surveyor General, appointed by the Prime Minister\./);
    const after = await say(carol, 'office list');
    expect(after.text, after.text).toMatch(new RegExp(`Surveyor General \\[executive/established\\] — ${handles.dana!}`, 'i'));
    expect(after.text, after.text).toMatch(new RegExp(`Minister of Engineering \\[executive/established\\] — ${handles.dana!}`, 'i'));
    record.push(`38a green: "${offices.text.slice(0, 140)}…" · "${seated.text}" · "${after.text.slice(0, 140)}…"`);
  }, 900_000); // the day's advance: up to 300 s of real time under load

  it('step 38b [instant · player] — Dana adds /address/saxonberg/b-street in the CMS; `government` in the guild hall names it; Alice is refused naming the Surveyor General', async () => {
    // Before: the guild hall's address (`saxonberg/b-street`) is Saxonberg's — no local law, nothing named.
    const before = await say(alice, 'government');
    expect(before.text, before.text).not.toContain('B Street');

    // The CMS shows the tree as a tree: /address, then Saxonberg beneath it.
    const root = await cmsGet(dana, '/api/cms/tree', { backend: 'content', path: '/address' });
    expect(root.status, root.text.slice(0, 300)).toBe(200);
    expect(root.text, root.text.slice(0, 600)).toContain('/address/saxonberg');
    expect(root.text, root.text.slice(0, 600)).toContain('/address/market-street');

    const added = await writeText(dana, 'content', B_STREET, B_STREET_ROW, 'yaml');
    expect(added.status, added.text).toBe(200);
    const under = await cmsGet(dana, '/api/cms/tree', { backend: 'content', path: '/address/saxonberg' });
    expect(under.status, under.text.slice(0, 300)).toBe(200);
    expect(under.text, under.text.slice(0, 600)).toContain(B_STREET);

    // ⚠ `government` names a locality on its Local law line alone (D61): B Street's own rate.
    const set = await say(pat, 'treasury set banking.salesTaxRate 0.06 --at saxonberg/b-street');
    expect(set.text, `${set.text} ${JSON.stringify(set.r.notes).slice(0, 600)}`).toContain(
      "B Street's sales tax is now 6% (the realm's is 8%; the Compact allows 0–15%). On the record.",
    );
    expectOk(set.r);
    const named = await say(alice, 'government');
    expect(named.text, named.text).toContain("Local law here: sales tax 6% (B Street) — the realm's is 8%.");

    // Alice holds no seat over the tree: the same edit is refused, naming the seat that holds it.
    const refused = await writeText(alice, 'content', B_STREET, `${B_STREET_ROW}  _radiusM: 400\n`, 'yaml');
    expect(refused.status, refused.text).toBe(403);
    expect(refused.text, refused.text).toContain('the Surveyor General');
    record.push(
      `38b green: tree /address ${root.status} · Dana added ${added.status} · "${set.text}" · government "${named.text.slice(0, 200)}" · Alice ${refused.status} "${refused.text.slice(0, 200)}"`,
    );
  }, 180_000);

  it('step 38c [short · player] — at night on Market Street the lampposts read burning: the locality settles its lighting from /address/market-street', async () => {
    const t0 = Date.now();
    for (const s of [alice, bob, carol, pat, dana]) await nourish(s); // fed before the night (run 7: Carol, dehydration)
    await advanceToHour(22);
    const took = Math.round((Date.now() - t0) / 1000);
    // ⚠ Staging (the full drive's lesson): from here on the stranger is a
    // FRESH one. Carol, fed before every jump and indoors since 38a, was found
    // dead of thirst at the end of this jump in four runs out of four (runs
    // 7, 8, 10, 11 — the guild hall in run 11), and the steps after this one
    // only need somebody who is no member of anything. Reported, not fixed:
    // it is the body's model under three game days of jumped clock, not paths.
    if (carol.isOpen()) carol.close();
    handles.carol = uniqueHandle('paths-erin');
    carol = await Session.open(handles.carol, { startLocation: CORNER });
    expectOk(await carol.cmd('introduce'));
    const look = await say(carol, 'look');
    expect(look.text, look.text).not.toMatch(/pitch dark|too dark to see/i);
    const lamps = await say(carol, 'look lampposts');
    expectOk(lamps.r);
    expect(lamps.text, lamps.text).toContain('The lamps are burning');
    record.push(`38c green (advance to 22:00 took ${took} s): "…${lamps.text.slice(-90)}"`);
  }, 900_000);

  // ── Everything, back ───────────────────────────────────────────────────

  it("step 39 [instant · player] — the CMS browses every new path: each shown to its readers, a stranger's read refused where it is private", async () => {
    const CASE = `/compact/court/cases/${caseN}`;
    const HIRE = `${GUILD}/hires/${bobApplication}`;
    // [what, reader, backend, the path browsed, a child it must show]
    const BROWSE: ReadonlyArray<[string, Session, 'document' | 'content', string, string]> = [
      ['~/groups', alice, 'document', `${homes.alice}/groups`, `${homes.alice}/groups/stargazers`],
      ['the guild', wren, 'document', GUILD, ROLL],
      ['the court', pat, 'document', '/compact/court', CASE],
      ['the show', pat, 'document', '/compact/executive/show', '/compact/executive/show/polls/1'],
      ["Veshko's marks", alice, 'content', '/corpo/veshko/brands', '/corpo/veshko/brands/volk'],
      ["the members' board's gigs", bob, 'document', `${MEMBERS_BOARD}/gigs`, `${MEMBERS_BOARD}/gigs/1`],
      ["Market Street's local value", pat, 'document', '/address/market-street', '/address/market-street/banking.salesTaxRate'],
      ["the guild's wiki", carol, 'document', '/wiki/moderators-guild', '/wiki/moderators-guild/handbook'],
    ];
    const seen: string[] = [];
    for (const [what, reader, backend, path, child] of BROWSE) {
      // The tree lists one level: browse down from the path to the child's
      // folder, each level listing the next (the court's case is a folder down).
      let tree = await cmsGet(reader, '/api/cms/tree', { backend, path });
      for (let at = path; ; ) {
        expect(tree.status, `${what} at ${at}: ${tree.text.slice(0, 300)}`).toBe(200);
        const next = child.slice(0, child.indexOf('/', at.length + 1) === -1 ? child.length : child.indexOf('/', at.length + 1));
        expect(tree.text, `${what} at ${at}: ${tree.text.slice(0, 600)}`).toContain(next);
        if (next === child) break;
        at = next;
        tree = await cmsGet(reader, '/api/cms/tree', { backend, path: at });
      }
      // A stranger's browse of the same path, recorded (a folder's name is never private; its documents may be).
      const stranger = reader === carol ? dana : carol;
      const theirs = await cmsGet(stranger, '/api/cms/tree', { backend, path });
      seen.push(`${what} ${tree.status} (a stranger ${theirs.status}, ${theirs.text.includes(child) ? 'listed' : 'not listed'})`);
    }
    // The private ones, refused to a stranger's read (steps 16 and 26 proved each first).
    const hire = await read(carol, 'document', HIRE);
    expect(hire.status, hire.text).not.toBe(200);
    const theCase = await read(bob, 'document', CASE);
    expect(theCase.status, theCase.text).not.toBe(200);
    const home = await read(carol, 'document', `${homes.alice}/groups/stargazers`);
    expect(home.status, home.text).not.toBe(200);
    record.push(`39 green: ${seen.join(' · ')} · refused: hire ${hire.status}, case ${theCase.status}, Alice's group ${home.status}`);
  }, 300_000);

  it('step 40 [short · player] — the world restarts; everything reads back, and the boot log shows any dropped stale indexes', async () => {
    expect(isOwnedTestWorld(), 'step 40 restarts the world: boot it with WIRE_BOOT=1').toBe(true);
    const CASE = `/compact/court/cases/${caseN}`;
    const HIRE = `${GUILD}/hires/${bobApplication}`;
    // The reads that must come back word for word.
    const SAME: ReadonlyArray<[() => Session, string]> = [
      [() => alice, 'group list'],
      [() => bob, 'group list'],
      [() => alice, `group show ${ROLL}`],
      [() => wren, 'office list --in moderators'],
      [() => bob, 'office list'],
    ];
    const before = new Map<string, string>();
    for (const [who, line] of SAME) before.set(`${who().handle}: ${line}`, (await say(who(), line)).text);
    const caseBefore = await read(pat, 'document', CASE);
    const juryBefore = await read(pat, 'document', `${CASE}/jury`);
    const hireBefore = await read(bob, 'document', HIRE);

    overlay?.close();
    overlay = undefined;
    for (const s of [alice, bob, carol, wren, wrenAlt, pat, dana]) if (s?.isOpen()) s.close();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the world saved before it stopped').toBe(false);

    alice = await reopen(undefined, handles.alice!, PLAZA);
    bob = await reopen(undefined, handles.bob!, PLAZA);
    carol = await reopen(undefined, handles.carol!, CORNER);
    wren = await reopen(undefined, handles.wren!, PLAZA, { characters: 2, character: 0 });
    pat = await reopen(undefined, handles.pat!, PLAZA);
    dana = await reopen(undefined, handles.dana!, GUILD_HALL);

    // `cd` lands home.
    const cd = await say(alice, 'cd');
    expect(cd.text, cd.text).toContain(`You are in ${homes.alice}/ (your home).`);
    // The two stargazers groups, the roll with Alice and Bob, the Guild Clerk, the Speaker and the Surveyor General.
    for (const [who, line] of SAME) {
      const key = `${who().handle}: ${line}`;
      const after = (await say(who(), line)).text;
      expect(after, `\`${key}\` after the restart\n  before: ${before.get(key)}\n  after:  ${after}`).toBe(before.get(key));
    }
    const roll = before.get(`${alice.handle}: group show ${ROLL}`)!.toLowerCase();
    expect(roll, roll).toContain(handles.alice!.toLowerCase());
    expect(roll, roll).toContain(handles.bob!.toLowerCase());
    const offices = before.get(`${bob.handle}: office list`)!;
    expect(offices.toLowerCase(), offices).toMatch(new RegExp(`speaker of the capital house \\[legislative/constituted\\] — ${handles.alice!.toLowerCase()}`));
    expect(offices, offices).toMatch(new RegExp(`Surveyor General \\[executive/established\\] — ${handles.dana!}`, 'i'));
    expect(before.get(`${wren.handle}: office list --in moderators`)!, 'the Guild Clerk').not.toContain('Guild Clerk (appointed by the Guild Master) — vacant');
    // The subject's readers: Bob (the group) reads it; Carol is told there is none.
    const bobs = await say(bob, 'forum stargazers');
    expect(reasonOf(bobs.r), bobs.text).toBeNull();
    expect((await say(carol, 'forum stargazers')).text).toContain('There is no subject called stargazers.');
    // Bob's hire, case 1 and its jury.
    const hire = await read(bob, 'document', HIRE);
    expect(hire.status, hire.text.slice(0, 300)).toBe(200);
    expect(hire.data).toEqual(hireBefore.data);
    const theCase = await read(pat, 'document', CASE);
    expect(theCase.status, theCase.text.slice(0, 300)).toBe(200);
    expect(theCase.data.state).toBe(caseBefore.data.state);
    const jury = await read(pat, 'document', `${CASE}/jury`);
    expect(jury.data.question, JSON.stringify(jury.data).slice(0, 300)).toBe(juryBefore.data.question);
    // The show poll's totals.
    const polls = await say(bob, 'poll');
    expect(polls.text, polls.text).toContain('The show — poll 1: "What should we build next week?" harbor 0 · mill 1 · bridge 0');
    // Gig 1, claimed by Bob.
    const gig = storedRows('contracts', { boardPath: MEMBERS_BOARD, n: 1 });
    expect(gig[0]?.state, JSON.stringify(gig).slice(0, 300)).toBe('claimed');
    expect(String(gig[0]!.claimant)).toBe(`${AVATAR}${bob.playerId}`);
    // Market Street's 5%; B Street's locality and its 6%.
    expect((await say(carol, 'government')).text).toContain("Local law here: sales tax 5% (Market Street) — the realm's is 8%.");
    const bStreet = await say(dana, 'government');
    expect(bStreet.text, bStreet.text).toContain("Local law here: sales tax 6% (B Street) — the realm's is 8%.");
    const under = await cmsGet(dana, '/api/cms/tree', { backend: 'content', path: '/address/saxonberg' });
    expect(under.text, under.text.slice(0, 600)).toContain(B_STREET);
    // The handbook's revision.
    const handbook = await say(carol, 'wiki /wiki/moderators-guild/handbook');
    expect(handbook.text, handbook.text).toContain(`The Moderators' Handbook (${HANDBOOK}, rev 2)`);
    // The boot log: every stale index the schema no longer declares, dropped and said so — none failed.
    const log = serverLog();
    expect(log.length, 'the restarted world has a log').toBeGreaterThan(0);
    const dropped = log.split('\n').filter((l) => /PersistenceManager: dropped index/.test(l));
    expect(log, 'a stale index the boot could not drop').not.toMatch(/PersistenceManager: could not drop index/);
    record.push(
      `40 green: stopped in ${stop ? Math.round(stop.exitedMs / 1000) : '?'} s · ${SAME.length} reads the same · hire, case ${String(theCase.data.state)}, jury, poll, gig 1, 5% and 6%, B Street, rev 2 · the boot dropped ${dropped.length} stale index(es)${dropped.length ? `: ${dropped.join(' | ')}` : ''}`,
    );
  }, 2_400_000);
});
