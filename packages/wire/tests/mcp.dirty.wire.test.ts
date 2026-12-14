/**
 * ⭐ The blocking drive through the MCP (the MCP build, D13) — the
 * requirements' thirteen steps and 7b, each asserting what the person (or
 * the agent) sees.
 *
 * The program is spawned with the SDK's stdio client against this run's
 * own world and called as an agent calls it; the `token` lines are typed in
 * a game tab (a `Session`), as a person types them. A bystander stands in
 * the annex lot to see the character arrive, act and leave.
 *
 *   WIRE_BOOT=1 WIRE_PORT=2013 pnpm -C packages/wire exec vitest run tests/mcp.dirty.wire.test.ts
 *
 * ⚠ The SDK's stdio child inherits only HOME LOGNAME PATH SHELL TERM USER,
 * so the world's address and the token are passed explicitly; `--import
 * tsx` resolves from the cwd, so the program runs from `packages/mcp`.
 *
 * Staging (the plan, W0.11 and W6):
 * - step 3 edits the annex lot, the one title a drive may take
 *   (`parcels: [ANNEX]`); every row it edits is written back;
 * - steps 6 and 10 write a KERNEL code file, `/world/lounge/place/Bar.ts`,
 *   as a wizard staged with the lounge's title (`parcels: ['/world/lounge']`)
 *   — the annex has no code, and a content row has no diagnostics an
 *   extent-held token can read (the W6 drive record). The file is written
 *   back with its own bytes, and `afterAll` asserts the source tree clean;
 * - step 9's document is written at the same path every run (read for its
 *   version first), so a second run finds and rewrites it;
 * - step 13 restarts the world.
 *
 * Fresh characters every run, and every token it issues is revoked, so it
 * runs twice on one world.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  ANNEX,
  EXITS,
  LOT,
  Session,
  SERVER_URL,
  declareFile,
  expectOk,
  fundedAccount,
  restartWorld,
  standIn,
  storedRows,
  uniqueHandle,
} from '../src/harness';

declareFile({
  file: 'mcp.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'saxonberg-lounge'],
  dirtyReason:
    'moves the annex and lounge titles to fresh characters, leaves revoked access-token documents and one script document in the annex, and restarts the world',
});

const MCP_DIR = fileURLToPath(new URL('../../mcp/', import.meta.url));
const REPO = fileURLToPath(new URL('../../../', import.meta.url));

/** The kernel code file steps 6 and 10 write (CMS code path), and its title. */
const CODE = '/world/lounge/place/Bar.ts';
const CODE_DISPLAY = `/server/src/mud${CODE}`;
const CODE_FILE = `${REPO}packages/server/src/mud${CODE}`;
const CODE_TITLE = '/world/lounge';
/** A kernel code file under a title the source character does NOT hold. */
const UNTITLED_CODE = '/world/substation/FloodedCell.ts';
/** Step 9's document, inside the annex. */
const DOC = `${ANNEX}/mcp-drive-note`;
const DOC_BODY = 'look\n';

/** A real date as the game tells it: UTC, day and month (*12 January*). */
const told = (ms: number): string =>
  new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DAY_MS = 86_400_000;

/* ─────────────────────────── the program ─────────────────────────── */

interface Program {
  client: Client;
  /** What the program wrote to stderr (a refused start says why there). */
  stderr: () => string;
}

/** Spawn the MCP program on `secret` and connect to it; it signs the character in. */
async function program(secret: string): Promise<Program> {
  const client = new Client({ name: 'wire-mcp', version: '0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/main.ts'],
    cwd: MCP_DIR,
    env: { SAXONBERG_URL: SERVER_URL(), SAXONBERG_TOKEN: secret },
    stderr: 'pipe',
  });
  let err = '';
  transport.stderr?.on('data', (d) => (err += String(d)));
  await client.connect(transport);
  return { client, stderr: () => err };
}

/** A program the game refuses at start: the line it exits with. */
async function refusedStart(secret: string): Promise<string> {
  const client = new Client({ name: 'wire-mcp', version: '0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/main.ts'],
    cwd: MCP_DIR,
    env: { SAXONBERG_URL: SERVER_URL(), SAXONBERG_TOKEN: secret },
    stderr: 'pipe',
  });
  let err = '';
  transport.stderr?.on('data', (d) => (err += String(d)));
  await expect(client.connect(transport)).rejects.toThrow();
  return err.trim();
}

interface Answer {
  text: string;
  isError: boolean;
}

async function call(p: Program, name: string, args: Record<string, unknown> = {}): Promise<Answer> {
  const r = await p.client.callTool({ name, arguments: args });
  const text = (r.content as Array<{ text: string }>).map((c) => c.text).join('\n');
  return { text, isError: r.isError === true };
}

/** A `read` answer's version and body (`Version ….`, a blank line, the file). */
function parsed(read: Answer): { version: string; body: string } {
  const version = /^Version (\w+)\./.exec(read.text)?.[1] ?? '';
  return { version, body: read.text.split('\n').slice(2).join('\n') };
}

const versionOf = (saved: Answer): string => /Now version (\w+)\.$/.exec(saved.text)?.[1] ?? '';

/* ─────────────────────────── the world ─────────────────────────── */

/** The secret `token issue` showed, once — and the first line it said. */
async function issue(s: Session, line: string): Promise<{ secret: string; said: string }> {
  const r = await s.cmd(line);
  expectOk(r);
  const said = await r.said();
  const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(said)?.[1];
  if (!secret) throw new Error(`no secret in: ${said}`);
  return { secret, said };
}

/** The bodies standing where `witness` is, by id. */
async function bodiesHere(witness: Session): Promise<Set<string>> {
  return new Set((await witness.query('~here:i', { fields: 'ref' })).map((r) => r.stuffId));
}

/** Poll `read` until `done` holds (`ms`); its last value, or throw saying what was waited for. */
async function until<T>(what: string, read: () => Promise<T>, done: (v: T) => boolean, ms = 30_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await read();
    if (done(v)) return v;
    if (Date.now() > end) throw new Error(`waited ${ms / 1000}s for ${what}`);
    await new Promise((r) => setTimeout(r, 1_000));
  }
}

const arrived = (witness: Session, before: Set<string>): Promise<string> =>
  until(
    'a body to arrive',
    async () => [...(await bodiesHere(witness))].find((id) => !before.has(id)) ?? '',
    (id) => id !== '',
  );

const left = async (witness: Session, id: string): Promise<void> => {
  await until(`body ${id} to leave`, () => bodiesHere(witness), (here) => !here.has(id));
};

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/* ─────────────────────────── the run's state ─────────────────────────── */

const RUN_START = Date.now();
const me = uniqueHandle('mcp');
const coder = uniqueHandle('mcp-src');
/** The bystander in the lot. */
let bob: Session;
/** The `drive` token: read, write:content, run, within the annex. */
let drive = '';
/** The program on `drive` that steps 2–7 and 7b–12 hold. */
let agent: Program | null = null;
/** The body the program stood up at step 2. */
let agentBody = '';
/** The source character's program (`write:source`, no extent). */
let coding: Program | null = null;
/** The lot's row as step 2 read it, and its version. */
let original = '';
let v1 = '';
/** The version step 3's write left. */
let v2 = '';
/** The code file's bytes as the run found them. */
const codeBytes = readFileSync(CODE_FILE, 'utf8');
/** Tokens issued, by handle — revoked in `afterAll`. */
const issued: Array<{ handle: string; name: string }> = [];

beforeAll(async () => {
  // Staging for D15's question (step 7b): the character can pay for an app,
  // so installing one ASKS before it charges, rather than refusing.
  await fundedAccount(me, 20);
  bob = await standIn(LOT, 'mcp-bob');
}, 300_000);

afterAll(async () => {
  for (const p of [agent, coding]) await p?.client.close().catch(() => undefined);
  // Every token this run issued, revoked (a revoked one is gone from the list).
  for (const handle of new Set(issued.map((t) => t.handle))) {
    const s = await Session.open(handle, { startLocation: LOT });
    for (const t of issued.filter((x) => x.handle === handle)) await s.cmd(`token revoke ${t.name}`);
    expect(await s.prose('token list')).toContain('You have no tokens.');
    s.close();
  }
  bob?.close();
  // ⚠ The code file is the kernel's: written back with its own bytes, the
  // tree is clean. A step that died between its broken write and its fix
  // would leave it broken — put it back, then say so.
  if (readFileSync(CODE_FILE, 'utf8') !== codeBytes) writeFileSync(CODE_FILE, codeBytes);
  const dirty = execFileSync('git', ['status', '--short', 'packages/server/src'], { cwd: REPO, encoding: 'utf8' });
  expect(dirty, 'the drive left the source tree dirty').toBe('');
}, 600_000);

/* ─────────────────────────── the steps ─────────────────────────── */

suite('the MCP — the blocking drive', () => {
  it('step 1 — issue: the secret prints once; `token list` shows the token without it', async () => {
    const s = await Session.open(me, { startLocation: LOT, parcels: [ANNEX] });
    const r = await issue(s, `token issue drive --scope read,write:content,run --extent ${ANNEX}`);
    drive = r.secret;
    issued.push({ handle: me, name: 'drive' });
    const lines = r.said.replace(/&quot;/g, '"').split('\n').map((l) => l.trim()).filter(Boolean);
    expect(lines[0]).toBe(
      `Token "drive" issued: read, write:content, run, within ${ANNEX}, until ${told(Date.now() + 30 * DAY_MS)}.`,
    );
    expect(lines[1]).toBe(`${drive} ← shown once; for your own tools — never give it to anyone.`);

    const list = await s.prose('token list');
    expect(list).toMatch(
      new RegExp(`drive +read, write:content, run +${ANNEX} +until ${told(Date.now() + 30 * DAY_MS)} +never used`),
    );
    expect(list).not.toContain(drive);
    expect(list).not.toMatch(/sbg_/);

    // `token issue` with a name you hold is refused.
    expect(await s.prose('token issue drive')).toContain('You already have a token called drive. Revoke it first.');

    // The tab closes: the character leaves.
    const body = (await s.queryOne('me', 'ref'))?.stuffId ?? '';
    s.close();
    await left(bob, body);
  }, 180_000);

  it('step 2 — read: the program logs the character in (the room sees it arrive); `tree` and `read` answer with a version', async () => {
    const before = await bodiesHere(bob);
    agent = await program(drive);
    agentBody = await arrived(bob, before);

    const names = (await agent.client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(['diagnostics', 'read', 'run', 'tree', 'write']);

    const tree = await call(agent, 'tree', { tree: 'content', path: `${ANNEX}/place` });
    expect(tree.isError).toBe(false);
    expect(tree.text).toMatch(/^lot {2}\(version [0-9a-f]{12}\)$/m);

    const read = await call(agent, 'read', { tree: 'content', path: LOT });
    expect(read.isError).toBe(false);
    ({ version: v1, body: original } = parsed(read));
    expect(v1).toMatch(/^[0-9a-f]{12}$/);
    expect(original).toMatch(/^class: \/platform\/place\/Locale$/m);
    expect(original).toContain('An empty lot, staked out at its corners.');
  }, 180_000);

  it('step 3 — write: saved and live; `look` in the game shows the change', async () => {
    const changed = original.replace('staked out at its corners.', 'staked out at its corners. A drive marker stands here.');
    const saved = await call(agent!, 'write', { tree: 'content', path: LOT, content: changed, version: v1 });
    expect(saved.text).toMatch(/^Saved; live\. Now version [0-9a-f]{12}\.$/);
    v2 = versionOf(saved);
    expect(v2).not.toBe(v1);
    expect(await bob.prose('look')).toContain('A drive marker stands here.');
  }, 120_000);

  it('step 4 — a stale write is refused: changed since you read it', async () => {
    const stale = await call(agent!, 'write', { tree: 'content', path: LOT, content: original, version: v1 });
    expect(stale).toEqual({
      text: `Not saved: changed since you read it (now version ${v2}). Read it again.`,
      isError: true,
    });
    expect(await bob.prose('look')).toContain('A drive marker stands here.');
  }, 120_000);

  it('step 5 — the CMS and the agent: a browser save with the old version is refused the same way', async () => {
    // A game tab on the same body (the program still holds it), and its CMS.
    const tab = await Session.open(me, { startLocation: LOT });
    const base = SERVER_URL();
    const headers = { cookie: tab.cookie };
    const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
    const post = (body: string, version: string): Promise<Response> =>
      fetch(`${base}/api/cms/write`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
        body: JSON.stringify({ backend: 'content', path: LOT, body, version }),
      });
    // The editor's form: the row's `data` as JSON.
    const current = (await (
      await fetch(`${base}/api/cms/read?backend=content&path=${encodeURIComponent(LOT)}`, { headers })
    ).json()) as { body: string; version: string };
    expect(current.version).toBe(v2);

    const stale = await post(current.body, v1);
    expect(stale.status).toBe(409);
    const refusal = (await stale.json()) as { message?: string; version?: string };
    expect(refusal.message).toBe(`Not saved: changed since you read it (now version ${v2}). Read it again.`);

    // The browser, reading first, puts the lot back — a hand's save (step 11).
    const restored = current.body.replace(' A drive marker stands here.', '');
    const ok = await post(restored, v2);
    expect(ok.status, await ok.clone().text()).toBe(200);
    expect(((await ok.json()) as { version: string }).version).toBe(v1);
    expect(await bob.prose('look')).not.toContain('A drive marker stands here.');
    tab.close();
  }, 180_000);

  it('step 6 — diagnostics: a broken row is refused with what broke; broken code shows in `diagnostics`; both fixed', async () => {
    // A row naming a class that does not exist would go live as a place
    // nobody can enter: refused at the door, nothing saved.
    const broken = original.replace(/^class: .*$/m, 'class: /platform/place/NoSuchClass');
    const refused = await call(agent!, 'write', { tree: 'content', path: LOT, content: broken, version: v1 });
    expect(refused).toEqual({ text: 'Not saved: there is no class /platform/place/NoSuchClass.', isError: true });
    expect((await call(agent!, 'diagnostics')).text).toBe('No diagnostics.');
    expect(parsed(await call(agent!, 'read', { tree: 'content', path: LOT })).version).toBe(v1);

    // Code: a wizard staged with the lounge's title (W6's staging), its own token.
    const s = await Session.open(coder, { startLocation: LOT, wizard: true, parcels: [CODE_TITLE] });
    const { secret } = await issue(s, 'token issue src --scope read,write:source');
    issued.push({ handle: coder, name: 'src' });
    s.close();
    coding = await program(secret);
    const read = parsed(await call(coding, 'read', { tree: 'code', path: CODE }));
    expect(read.body).toBe(codeBytes);

    const bad = await call(coding, 'write', {
      tree: 'code',
      path: CODE,
      content: `${codeBytes}\nexport const driveMarker: number = ;\n`,
      version: read.version,
    });
    expect(bad.text).toMatch(/^Saved, but not live: [\s\S]+Unexpected[\s\S]+\. Now version [0-9a-f]{12}\.$/);
    const shown = await until(
      'the broken file in diagnostics',
      async () => (await call(coding!, 'diagnostics')).text,
      (t) => t.includes('Bar.ts'),
      120_000,
    );
    expect(shown).toMatch(/^error .*Bar\.ts:\d+ +.+$/m);

    const fixed = await call(coding, 'write', { tree: 'code', path: CODE, content: codeBytes, version: versionOf(bad) });
    expect(fixed.text).toBe(`Saved; live. Now version ${read.version}.`);
    expect(readFileSync(CODE_FILE, 'utf8')).toBe(codeBytes);
    await until(
      'the fixed file to leave diagnostics',
      async () => (await call(coding!, 'diagnostics')).text,
      (t) => !t.includes('Bar.ts'),
      120_000,
    );
  }, 420_000);

  it('step 7 — run: with no game tab open, `look` returns the room; the program exits and the character leaves', async () => {
    const look = await call(agent!, 'run', { command: 'look' });
    expect(look.isError).toBe(false);
    expect(look.text).toContain('An empty lot, staked out at its corners. The plaza is back to the southeast.');
    expect(look.text).toMatch(/Obvious exits: southeast/);

    expect(await bodiesHere(bob)).toContain(agentBody);
    await agent!.client.close();
    agent = null;
    await left(bob, agentBody);
  }, 180_000);

  it('step 7b — refused through an agent: `say` through `run` is refused and nobody hears it; typed in a tab it works', async () => {
    const before = await bodiesHere(bob);
    agent = await program(drive);
    await arrived(bob, before);
    await bob.drainProse();

    const say = await call(agent, 'run', { command: 'say hello' });
    expect(say).toEqual({ text: "Refused: `say` can't be run through an agent.", isError: true });
    expect(await bob.listen(1_500, { sinceDrain: true })).not.toContain('hello');

    const tab = await Session.open(me, { startLocation: LOT });
    await bob.drainProse();
    expect(await tab.prose('say hello')).toContain('You say, "hello"');
    expect(await bob.listen(1_500, { sinceDrain: true })).toMatch(/says, "hello"/);
    tab.close();

    // ⭐ D15: a command that asks a question returns the question; the next
    // `run` is the answer, the same as typing it. Installing a paid app asks
    // before anything is charged; "no" declines it.
    const asked = await call(agent, 'run', { command: 'apps install testbed-notes' });
    expect(asked.isError, asked.text).toBe(false);
    expect(asked.text).toMatch(/Buy .+ for 10z, yours to keep\?$/);
    const answered = await call(agent, 'run', { command: 'no' });
    expect(answered).toEqual({ text: "You don't buy notes. Nothing was charged.", isError: true });
    expect((await call(agent, 'run', { command: 'apps' })).text).toMatch(/The store has: .*testbed-notes \(10z, yours to keep\)/);
  }, 180_000);

  it('step 8 — extent: walked out of the lot, the next command is refused', async () => {
    const out = await call(agent!, 'run', { command: `go ${EXITS.lot.plaza}` });
    expect(out.isError).toBe(false);
    const look = await call(agent!, 'run', { command: 'look' });
    expect(look).toEqual({ text: `Refused: this token runs only within ${ANNEX}.`, isError: true });
    // A path outside the extent is refused to every tool, too.
    expect(await call(agent!, 'read', { tree: 'content', path: '/world/testbed/place/plaza' })).toEqual({
      text: `Refused: this token reaches only ${ANNEX}.`,
      isError: true,
    });
  }, 120_000);

  it('step 9 — documents: without `write:document` a save is refused; a token with it saves under the title', async () => {
    const without = await call(agent!, 'write', { tree: 'documents', path: DOC, content: DOC_BODY, version: 'new' });
    expect(without).toEqual({ text: 'Not saved: this token cannot write documents.', isError: true });

    // A tab brings the body home and issues the second token.
    const tab = await Session.open(me, { startLocation: LOT });
    const { secret } = await issue(tab, `token issue drive-docs --scope read,write:document --extent ${ANNEX}`);
    issued.push({ handle: me, name: 'drive-docs' });
    const docs = await program(secret);
    try {
      const read = await call(docs, 'read', { tree: 'documents', path: DOC });
      const version = read.isError ? 'new' : parsed(read).version;
      if (read.isError) expect(read.text).toBe(`Refused: no document at ${DOC}.`);
      const saved = await call(docs, 'write', { tree: 'documents', path: DOC, content: DOC_BODY, version });
      expect(saved.text).toMatch(/^Saved; live\. Now version [0-9a-f]{12}\.$/);
      expect(parsed(await call(docs, 'read', { tree: 'documents', path: DOC })).body).toBe(DOC_BODY);
    } finally {
      await docs.client.close();
      tab.close();
    }
  }, 180_000);

  it('step 10 — source: no title over a code path, refused; with title and the wizard flag, it passes', async () => {
    const other = parsed(await call(coding!, 'read', { tree: 'code', path: UNTITLED_CODE }));
    const refused = await call(coding!, 'write', {
      tree: 'code',
      path: UNTITLED_CODE,
      content: other.body,
      version: other.version,
    });
    expect(refused).toEqual({
      text: `Not saved: you hold no title over /server/src/mud${UNTITLED_CODE}.`,
      isError: true,
    });
    // The drive token cannot write code at all.
    const noScope = await call(agent!, 'write', { tree: 'code', path: CODE, content: codeBytes, version: 'x' });
    expect(noScope).toEqual({ text: 'Not saved: this token cannot write code.', isError: true });

    // With the lounge's title (staged at step 6) and the wizard flag: the
    // file rewritten with its own bytes passes, and the tree stays clean.
    const read = parsed(await call(coding!, 'read', { tree: 'code', path: CODE }));
    const saved = await call(coding!, 'write', { tree: 'code', path: CODE, content: read.body, version: read.version });
    expect(saved.text).toBe(`Saved; live. Now version ${read.version}.`);
    expect(readFileSync(CODE_FILE, 'utf8')).toBe(codeBytes);
  }, 180_000);

  it('step 11 — the record: the writes are the character\'s, marked with the token; the browser\'s is not', async () => {
    type Row = { author: string; agent?: { token: string; id: string } | null };
    // Read until both rows are there (a B2 pass once read none at all, 70 s
    // after they were written — unexplained; the wait costs nothing green).
    const rows = await until(
      'the lot\'s authoring rows',
      async () => storedRows('authoring_events', { path: LOT, realAt: { $gte: RUN_START } }) as Row[],
      (r) => r.some((x) => x.agent?.token === 'drive') && r.some((x) => x.agent == null),
    ).catch(() => storedRows('authoring_events', { path: LOT, realAt: { $gte: RUN_START } }) as Row[]);
    const marked = rows.filter((r) => r.agent?.token === 'drive');
    // A hand's row carries no mark (stored as `null`).
    const unmarked = rows.filter((r) => r.agent == null);
    expect(marked.length, JSON.stringify(rows)).toBeGreaterThanOrEqual(1);
    expect(unmarked.length, JSON.stringify(rows)).toBeGreaterThanOrEqual(1);
    const author = marked[0]!.author;
    expect(author).toMatch(/^\/platform\/agent\/Avatar\/\w+$/);
    expect(new Set(rows.map((r) => r.author))).toEqual(new Set([author]));
    // The id is the hash, never the secret.
    expect(JSON.stringify(rows)).not.toContain(drive);

    const code = storedRows('authoring_events', { path: CODE_DISPLAY, realAt: { $gte: RUN_START } }) as Array<{
      agent?: { token: string };
    }>;
    expect(code.length).toBeGreaterThanOrEqual(1);
    expect(code.every((r) => r.agent?.token === 'src')).toBe(true);
  });

  it('step 12 — revoke: `token revoke drive`; every tool refuses, revoked', async () => {
    const tab = await Session.open(me, { startLocation: LOT });
    expect(await tab.prose('token revoke drive')).toContain('Token &quot;drive&quot; revoked. It stops working now.');
    issued.splice(issued.findIndex((t) => t.name === 'drive'), 1);
    const revoked = { text: 'Refused: the token "drive" is revoked.', isError: true };
    expect(await call(agent!, 'tree', { tree: 'content', path: ANNEX })).toEqual(revoked);
    expect(await call(agent!, 'read', { tree: 'content', path: LOT })).toEqual(revoked);
    expect(await call(agent!, 'write', { tree: 'content', path: LOT, content: original, version: v1 })).toEqual(revoked);
    expect(await call(agent!, 'diagnostics')).toEqual(revoked);
    expect(await call(agent!, 'run', { command: 'look' })).toEqual(revoked);
    expect(await refusedStart(drive)).toBe('Refused: the token "drive" is revoked.');
    expect(await tab.prose('token list')).not.toMatch(/\bdrive +read/);
    tab.close();
    await agent!.client.close();
    agent = null;
  }, 180_000);

  it('step 13 — restart: a token issued before still signs in and reads; an expired one is refused', async () => {
    const tab = await Session.open(me, { startLocation: LOT });
    const kept = await issue(tab, `token issue drive-restart --extent ${ANNEX}`);
    issued.push({ handle: me, name: 'drive-restart' });
    const brief = await issue(tab, 'token issue drive-brief --expires 2s');
    issued.push({ handle: me, name: 'drive-brief' });
    tab.close();
    await coding?.client.close();
    coding = null;
    bob.close();
    await pause(2_500);

    await restartWorld();
    bob = await standIn(LOT, 'mcp-bob');

    const after = await program(kept.secret);
    try {
      const read = await call(after, 'read', { tree: 'content', path: LOT });
      expect(read.isError).toBe(false);
      expect(parsed(read).version).toBe(v1);
    } finally {
      await after.client.close();
    }
    expect(await refusedStart(brief.secret)).toBe(`Refused: the token "drive-brief" expired on ${told(Date.now())}.`);
    const again = await Session.open(me, { startLocation: LOT });
    expect(await again.prose('token list')).toMatch(
      new RegExp(`drive-brief +read +everywhere +expired ${told(Date.now())}`),
    );
    again.close();
  }, 1_500_000);
});
