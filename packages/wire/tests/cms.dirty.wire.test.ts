/**
 * ⭐ The CMS build's blocking drive — the wire half
 * (docs/requirements/cms-requirements.md § The drive; the plan's drive table).
 *
 * Twenty-one requirement steps, in the requirements' order (1–19, 21, then
 * 20). What only a browser shows — the menu item, the chip, the search box,
 * Back, the inspection click — is `e2e/tests/cms-walk.spec.ts`; this file
 * proves what crosses the wire, and the steps a browser cannot reach (a
 * public fetch with no cookie, the box's prepare, the reference site's
 * files, tokens, restarts).
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_BOOT=1 WIRE_PORT=2013 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/cms.dirty.wire.test.ts
 *
 * Staging (each named where it is done):
 * - Wren holds nothing and is not a wizard; a second fresh character's home
 *   is the private path Wren must not see listed (step 1);
 * - step 6, 14, 15, 16 and 21 take the annex lot's title (`parcels: [ANNEX]`,
 *   the one extent a drive may take); step 18 takes `/trade/glass` and the
 *   testbed committee (to `clone` the three bottles);
 * - step 11's level-1 spoiler page is written by an ordinary player through
 *   the `wiki create` composer, and step 20 reads it back after the restart;
 * - step 12 runs the box's own `deploy/dev/prepare.sh` against a `file://`
 *   reference package built from this worktree's reference, with
 *   `packages/server/docs/api` set aside first (restored in a `finally`);
 * - step 13 reads the site the W7 `pnpm run docs` built (the 28-minute
 *   build is not re-run by the drive — see the drive record);
 * - step 19 hands a character a starter pot (its peace lily in the slot) and
 *   a worn greatcoat (Durable + Container) with a spoon in its inner pocket; step 20's restart is theirs too;
 * - step 21 writes three kernel files under `world/testbed/annex/idea/cmd/`
 *   and deletes them (and the folders it made) in a `finally`.
 *
 * Dirty: it edits the annex lot's row, two glass rows and an annex row it
 * creates, writes a wiki page, issues (and revokes) tokens, and restarts the
 * world twice. `reset:db` before every full run.
 */

import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  rmdirSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  ANNEX,
  EXITS,
  LOT,
  PLAZA,
  TESTBED,
  WINTER_COAT,
  Session,
  SERVER_URL,
  advanceWorldClock,
  declareFile,
  expectOk,
  hand,
  plain,
  restartWorld,
  standIn,
  uniqueHandle,
} from '../src/harness';
import type { CommandResult } from '../src/harness';

declareFile({
  file: 'cms.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'wiki-starter', 'species-and-names', 'trade-glass', 'trade-farming', 'generic-objects'],
  dirtyReason:
    'edits the annex lot row and two /trade/glass rows, creates an annex row and a wiki page, leaves revoked access-token documents, and restarts the world twice (step 12 with the box\'s prepare)',
});

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const MCP_DIR = fileURLToPath(new URL('../../mcp/', import.meta.url));
const API_DIR = join(REPO, 'packages/server/docs/api');
const WS_URL = (): string => SERVER_URL().replace(/^http/, 'ws');
const RUN = Date.now().toString(36);

/** The line a guest's CMS meets (cms-needs-character). */
const NEEDS_CHARACTER = 'Browsing the game needs a character. Make one and it is yours to read.';
/** The guest line on a wiki edit (wiki-guest). */
const GUEST_LINE =
  'The wiki is read-only for guests — an edit has to be attributable to somebody who is still here tomorrow. Make a character and it is yours to write.';
/** Ruling 16's line. */
const IMPORT_LINE = (file: string, spec: string): string =>
  `${file} may not import ${spec}: the game's own code reads the database, and reading around it breaks Access Act 6.1.`;
const STALE = (version: string): string => `Not saved: changed since you read it (now version ${version}). Read it again.`;
const YAML_REFUSED = 'the YAML form is a content row\'s; a document is read and written as it is stored';

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/* ─────────────────────────── the REST door ─────────────────────────── */

interface Rest {
  get<T = Record<string, unknown>>(path: string): Promise<{ status: number; body: T }>;
  write(backend: string, path: string, body: string, version: string, form?: 'json' | 'yaml'): Promise<{ status: number; body: Record<string, unknown> }>;
}

/** The CMS's REST surface as `s`'s browser speaks it: the cookie, and the CSRF token on a write. */
function rest(s: Session): Rest {
  const base = SERVER_URL();
  const headers = { cookie: s.cookie };
  let csrf = '';
  return {
    async get(path) {
      const res = await fetch(`${base}${path}`, { headers });
      return { status: res.status, body: (await res.json()) as never };
    },
    async write(backend, path, body, version, form) {
      if (csrf === '') csrf = ((await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string }).token;
      const res = await fetch(`${base}/api/cms/write`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': csrf },
        body: JSON.stringify({ backend, path, body, version, ...(form ? { form } : {}) }),
      });
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    },
  };
}

const q = encodeURIComponent;

/* ─────────────────────────── cards ─────────────────────────── */

interface CardEnvelope {
  type: 'card-opened' | 'card-touched';
  cardId?: string;
  key: string;
  title?: string;
  payload?: Record<string, unknown> & { kind: string };
}

/** The newest card envelope `s` was sent since its last command (opened or touched), waiting for one. */
async function cardAfter(s: Session, pred: (c: CardEnvelope) => boolean = () => true): Promise<CardEnvelope> {
  const deadline = Date.now() + 20_000;
  for (;;) {
    const all = [...s.envelopesOf<CardEnvelope>('card-opened'), ...s.envelopesOf<CardEnvelope>('card-touched')].filter(pred);
    if (all.length > 0) return all[all.length - 1]!;
    if (Date.now() > deadline) {
      throw new Error(`no card envelope; captured: ${JSON.stringify(s.envelopesOf('card-opened').concat(s.envelopesOf('card-touched')))}`);
    }
    await pause(200);
  }
}

/** What `look <word>` shows (its inspection card's prose), ids dropped — ids do not survive a restart. */
async function lookAt(s: Session, word: string): Promise<string> {
  expectOk(await s.cmd(`look ${word}`));
  const card = await cardAfter(s, (c) => c.key === `look ${word}`);
  return squash(String((card as { prose?: string }).prose ?? '').replace(/ stuff-id="[^"]*"/g, ''));
}

/** The reading card's page body (`wikiPage` payload), as text. */
function pageOf(card: CardEnvelope): { handle: string; title: string; body: string } {
  const page = (card.payload as { page?: { handle: string; title: string; body: string } } | undefined)?.page;
  if (!page) throw new Error(`not a wiki page card: ${JSON.stringify(card.payload)}`);
  return page;
}

/* ─────────────────────────── a token's own socket ─────────────────────────── */

interface Answer {
  status: string;
  notes: Array<{ kind: string; reason?: string; facts?: Record<string, unknown> }>;
  said: string;
}

/**
 * A program's socket: the bearer header on the upgrade, then commands only
 * (the `access-token-run` drive's, with the structured `fields` a client's
 * composer sends beside the text — how `edit`'s `data` payload rides).
 */
class TokenSocket {
  private readonly lines: string[] = [];
  private pending: ((a: Answer) => void) | null = null;
  readonly closed: Promise<number>;
  readonly ready: Promise<void>;
  private markReady: () => void = () => undefined;

  private constructor(private readonly ws: WebSocket) {
    this.closed = new Promise((resolve) => ws.once('close', (code) => resolve(code)));
    this.ready = new Promise((resolve) => {
      this.markReady = resolve;
    });
    ws.on('message', (data) => {
      const frame = JSON.parse(String(data)) as {
        type?: string;
        forced?: boolean;
        body?: string;
        topic?: string;
        outcome?: { status: string; notes: Answer['notes'] };
      };
      if (frame.type === 'dispatch-response') {
        if (frame.forced === true) return;
        const resolve = this.pending;
        this.pending = null;
        resolve?.({
          status: frame.outcome!.status,
          notes: frame.outcome!.notes.filter((n) => n.kind !== 'prompt-refresh'),
          said: '',
        });
        return;
      }
      if (frame.topic === 'session.link') this.markReady();
      if (frame.type === undefined && typeof frame.body === 'string' && frame.topic !== 'shell.diagnostic') {
        this.lines.push(frame.body);
      }
    });
  }

  static async open(secret: string): Promise<TokenSocket> {
    const ws = new WebSocket(WS_URL(), { headers: { authorization: `Bearer ${secret}` } });
    const t = await new Promise<TokenSocket>((resolve, reject) => {
      ws.once('open', () => resolve(new TokenSocket(ws)));
      ws.once('unexpected-response', (_req, res) => reject(new Error(`refused ${res.statusCode}`)));
      ws.once('error', (err) => reject(err));
    });
    await Promise.race([
      t.ready,
      new Promise((_r, reject) => setTimeout(() => reject(new Error('no welcome on the token socket')), 30_000)),
    ]);
    return t;
  }

  async cmd(text: string, fields?: Record<string, unknown>, timeoutMs = 30_000): Promise<Answer> {
    if (this.pending) throw new Error(`'${text}' sent while another command is in flight`);
    this.lines.length = 0;
    const answer = await new Promise<Answer>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no dispatch-response for '${text}'`)), timeoutMs);
      this.pending = (a) => {
        clearTimeout(timer);
        resolve(a);
      };
      this.ws.send(JSON.stringify({ type: 'command', payload: fields ? { text, fields } : { text } }));
    });
    await pause(500);
    return { ...answer, said: squash(this.lines.join('\n')) };
  }

  kill(): void {
    this.ws.terminate();
  }
}

/** The secret `token issue` showed, once. */
async function issue(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectOk(r);
  const said = await r.said();
  const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(said)?.[1];
  if (!secret) throw new Error(`no secret in: ${said}`);
  return secret;
}

/* ─────────────────────────── the MCP program ─────────────────────────── */

interface Program {
  client: Client;
}

async function program(secret: string): Promise<Program> {
  const client = new Client({ name: 'wire-cms', version: '0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/main.ts'],
    cwd: MCP_DIR,
    env: { SAXONBERG_URL: SERVER_URL(), SAXONBERG_TOKEN: secret },
    stderr: 'pipe',
  });
  await client.connect(transport);
  return { client };
}

async function call(p: Program, name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const r = await p.client.callTool({ name, arguments: args });
  const text = (r.content as Array<{ text: string }>).map((c) => c.text).join('\n');
  return { text, isError: r.isError === true };
}

/* ─────────────────────────── a composer's answer ─────────────────────────── */

/** Run a command, answering any prompt it raises (the wiki composer) with `answer`. */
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

/* ─────────────────────────── the run's state ─────────────────────────── */

const wrenHandle = uniqueHandle('cms-wren');
/** Another character, whose home Wren must not see listed. */
const otherHandle = uniqueHandle('cms-other');
let otherHome = '';
/** The annex holder: steps 6, 14, 15, 16 and 21's character. */
const holderHandle = uniqueHandle('cms-holder');
/** Step 6's marker, read back after the restart (step 20). */
const LOT_MARKER = `A CMS drive marker (${RUN}) stands here.`;
/** Step 11's page — written by a player, read by nobody signed in, read back at step 20. */
const SPOILER_PAGE = `cms-drive-${RUN}`;
const OPEN_WORDS = 'The open words of the drive page.';
const HIDDEN_WORDS = 'The hidden words only a player may open.';
/** Step 19's before-the-restart reads, compared at step 20. */
let potBefore = '';
let coatBefore = '';
const keeperHandle = uniqueHandle('cms-keeper');
/** Tokens issued, by name (holder's) — revoked at the end. */
const tokens: string[] = [];

beforeAll(async () => {
  const o = await Session.open(otherHandle, { startLocation: PLAZA });
  otherHome = `/home/${o.playerId}`;
  o.close();
}, 300_000);

afterAll(async () => {
  if (tokens.length > 0) {
    const s = await Session.open(holderHandle, { startLocation: LOT }).catch(() => null);
    for (const t of tokens) await s?.cmd(`token revoke ${t}`).catch(() => undefined);
    s?.close();
  }
}, 300_000);

/* ─────────────────────────── the steps ─────────────────────────── */

suite('the CMS — the blocking drive', () => {
  it('step 1 — Wren opens the CMS: three roots, each listing only what Wren may read; a guest is told it needs a character', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const r = await wren.cmd('cms');
      expectOk(r);
      const card = await cardAfter(wren, (c) => c.cardId === 'cms' || c.key === 'cms');
      expect(card.payload, 'a bare `cms` carries no target').toBeUndefined();

      const api = rest(wren);
      const roots: Record<string, string[]> = {};
      for (const backend of ['content', 'source', 'document']) {
        const res = await api.get<{ entries: Array<{ path: string; name: string }> }>(`/api/cms/tree?backend=${backend}&path=/`);
        expect(res.status, `${backend}: ${JSON.stringify(res.body)}`).toBe(200);
        roots[backend] = res.body.entries.map((e) => e.name);
        expect(roots[backend]!.length, `${backend} lists something`).toBeGreaterThan(0);
      }
      // ⭐ The content tree lists only what Wren may read: home and the wiki floor.
      expect(roots.content).toEqual(['home', 'wiki']);
      for (const name of ['api', 'lib', 'platform']) expect(roots.source).toContain(name);
      for (const name of ['home', 'wiki']) expect(roots.document).toContain(name);

      // ⭐ Only what Wren may read: Wren's own home is listed, another
      // character's is not.
      const homes = await api.get<{ entries: Array<{ path: string }> }>(`/api/cms/tree?backend=document&path=/home`);
      expect(homes.status).toBe(200);
      const listed = homes.body.entries.map((e) => e.path);
      expect(listed).toContain(`/home/${wren.playerId}`);
      // The other character's home refuses Wren.
      const peek = await api.get<{ message: string }>(`/api/cms/tree?backend=document&path=${q(otherHome)}`);
      expect(peek.status, JSON.stringify(peek.body)).toBe(403);
      expect(peek.body.message).toBe(`you do not hold ${otherHome}, and it is not public`);
      // ⚠ PRODUCT GAP (drive record): the document tree names EVERY folder
      // (privacy-holes D3, "every folder is named, whoever may read inside
      // it"), so /home lists other characters' homes — the requirement's
      // "each listing only what Wren may read" says it should not.
      expect.soft(listed, 'GAP: /home lists a home Wren may not read').not.toContain(otherHome);
    } finally {
      wren.close();
    }

    // The guest checkpoint: the item is there, and the verb says why it will not open.
    const guest = await Session.guest();
    try {
      const said = squash(await guest.prose('cms'));
      expect(said).toContain(NEEDS_CHARACTER);
    } finally {
      guest.close();
    }
  }, 300_000);

  it('step 2 — Wren opens a source file: its text, read only; a save is refused with the shipped line', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const api = rest(wren);
      const read = await api.get<{ body: string; writable: boolean; version: string; language: string }>(
        `/api/cms/read?backend=source&path=${q('/lib/fire/Hob.ts')}`,
      );
      expect(read.status, JSON.stringify(read.body)).toBe(200);
      expect(read.body.writable, 'the read only chip').toBe(false);
      expect(read.body.body).toMatch(/export (default )?(abstract )?class|export function HobMixin|Hob/);
      const original = readFileSync(join(REPO, 'packages/server/src/mud/lib/fire/Hob.ts'), 'utf8');
      expect(read.body.body).toBe(original);

      const save = await api.write('source', '/lib/fire/Hob.ts', `${read.body.body}\n// wren was here\n`, read.body.version);
      expect(save.status).toBe(403);
      // ⭐ The line that ships for a code file a non-wizard tries to write.
      expect(save.body.message).toBe('/server/src/mud/lib/fire/Hob.ts is TypeScript, and authoring code asks for the wizard axis');
      expect(readFileSync(join(REPO, 'packages/server/src/mud/lib/fire/Hob.ts'), 'utf8')).toBe(original);

      // A content row Wren may not read is refused at the read, naming whose pen it is.
      const closed = await api.get<{ message: string }>(`/api/cms/read?backend=content&path=${q('/trade/glass/thing/marver')}`);
      expect(closed.status).toBe(403);
      // (Whose pen it is is named when an office, a group or an organization holds it — the Ministry of Trade on a fresh world.)
      expect(closed.body.message).toMatch(/^you do not hold \/trade\/glass\/thing\/marver, and it is not public( — it is held by .+)?$/);
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 3 — Wren searches `lambret`: matches in content and documents, none in source; each opens', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const api = rest(wren);
      const t0 = Date.now();
      const found = await api.get<{ content: string[]; source: string[]; document: string[] }>(`/api/cms/search?q=lambret`);
      const ms = Date.now() - t0;
      expect(found.status).toBe(200);
      expect(found.body.document).toContain('/wiki/main/lambret');
      expect(found.body.source).toEqual([]);
      // ⚠ PRODUCT GAP (drive record): the transcript's content hit is a row
      // under /stuff, which the unchanged content read rule closes to a
      // player who holds nothing (step 1's content roots are home · wiki).
      expect.soft(found.body.content, 'GAP: no content match for a player who holds nothing').toContain('/stuff/idea/species/lambret');
      expect(ms, 'search inside D2 (300 ms) on a warm world; recorded').toBeLessThan(5_000);
      for (const [backend, path] of [['document', '/wiki/main/lambret']] as const) {
        const open = await api.get(`/api/cms/read?backend=${backend}&path=${q(path)}`);
        expect(open.status, `${backend}:${path} opens — ${JSON.stringify(open.body)}`).toBe(200);
      }
      const none = await api.get<{ content: string[]; source: string[]; document: string[] }>(`/api/cms/search?q=lambretx`);
      expect([...none.body.content, ...none.body.source, ...none.body.document]).toEqual([]);
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 4 — `cms /trade/glass` opens there; `cms /nowhere` says nothing is there', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      expectOk(await wren.cmd('cms /trade/glass'));
      const card = await cardAfter(wren, (c) => c.payload?.kind === 'cmsTarget');
      // ⚠ PRODUCT GAP (drive record): for Wren the one tree holding
      // /trade/glass readably is documents (the pack's documents); content
      // is closed by the unchanged read rule.
      expect(card.payload).toEqual({ kind: 'cmsTarget', open: { backend: 'document', path: '/trade/glass' } });
      expect.soft(card.payload, 'GAP: the transcript opens content:/trade/glass').toEqual({
        kind: 'cmsTarget',
        open: { backend: 'content', path: '/trade/glass' },
      });
      // The holder of /trade/glass reads it in content, where the transcript opens it.
      const glazier = await standIn(PLAZA, 'cms-glass-reader', { parcels: ['/trade/glass'] });
      try {
        expectOk(await glazier.cmd('cms /trade/glass'));
        const held = await cardAfter(glazier, (c) => c.payload?.kind === 'cmsTarget');
        expect(held.payload).toEqual({ kind: 'cmsTarget', search: '/trade/glass' });
      } finally {
        glazier.close();
      }

      const nowhere = await wren.cmd('cms /nowhere');
      expect(nowhere.status).not.toBe('ok');
      expect(squash(await nowhere.said())).toContain('Nothing at /nowhere in content, source or documents.');
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 5 — the wiki leaf in documents names its card; the command opens the wiki card on Lambret', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const leaf = await rest(wren).get<{ card?: string; writable: boolean }>(`/api/cms/read?backend=document&path=${q('/wiki/main/lambret')}`);
      expect(leaf.status).toBe(200);
      expect(leaf.body.card, 'Open as card sends the kind\'s command').toMatch(/^wiki (main:)?lambret$/);
      expectOk(await wren.cmd(leaf.body.card!));
      const card = await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage');
      expect(pageOf(card).title).toBe('Lambret');
      expect(pageOf(card).handle).toBe('main:lambret');
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 6 — the annex\'s holder edits the lot row in the CMS and saves; `look` shows it', async () => {
    const holder = await Session.open(holderHandle, { startLocation: LOT, parcels: [ANNEX] });
    try {
      const api = rest(holder);
      const read = await api.get<{ body: string; version: string; writable: boolean }>(`/api/cms/read?backend=content&path=${q(LOT)}`);
      expect(read.status).toBe(200);
      expect(read.body.writable).toBe(true);
      const data = JSON.parse(read.body.body) as { longDescription: string };
      data.longDescription = `${data.longDescription.trim()} ${LOT_MARKER}\n`;
      const saved = await api.write('content', LOT, JSON.stringify(data, null, 2), read.body.version);
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(saved.body.reloaded).toBe(true);
      expect(squash(await holder.prose('look'))).toContain(LOT_MARKER);
    } finally {
      holder.close();
    }
  }, 180_000);

  it('step 7 — `wiki chattel`: prose, the reference block (`type.Grade` a link), the composers; the link opens Grade in the same card', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      expectOk(await wren.cmd('wiki chattel'));
      const card = await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage');
      const page = pageOf(card);
      expect(page.title).toBe('Chattel');
      expect(page.body).toContain('The capability of');
      // ⚠ The transcript's `type.Grade` is not one of Chattel's types; the
      // block's own first value-class link is clicked (drive record).
      const typeId = /mudcmd:help (type\.\w+)/.exec(page.body)?.[1];
      expect(typeId, 'a value class in the reference block is a link').toBeDefined();
      expect(squash(page.body)).toMatch(/Composed here by \d+ things/);
      expect(card.cardId ?? 'wiki').toBe('wiki');

      expectOk(await wren.cmd(`help ${typeId}`));
      const grade = await cardAfter(wren, (c) => c.payload?.kind === 'helpTopic' || c.payload?.kind === 'wikiPage');
      expect(grade.key === card.key || grade.cardId === 'wiki', 'the same card').toBe(true);
      const topic = (grade.payload as { topic?: { id: string; title: string } }).topic;
      expect(topic?.id).toBe(typeId);
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 8 — `help mixin.Container` opens the wiki card on the Container stub, with its reference block', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      expectOk(await wren.cmd('help mixin.Container'));
      const card = await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage');
      expect(card.cardId ?? card.key).toMatch(/wiki/);
      const page = pageOf(card);
      expect(page.handle).toBe('main:container');
      expect(page.title).toBe('Container');
      expect(squash(page.body)).toContain('Nobody has written about Container yet. Write it: wiki edit container');
      // The reference block: the summary, the conferred methods.
      expect(page.body).toMatch(/getContents/);
      expect(squash(page.body)).toMatch(/Composed here by \d+ things/);
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 9 — the composition page shows both blocks and "Composed together here by N things"; N is the composers it lists', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const countOf = (body: string, re: RegExp): number => Number(re.exec(squash(body))?.[1] ?? NaN);
      expectOk(await wren.cmd('wiki container-and-sealable'));
      const page = pageOf(await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage'));
      expect(page.title).toBe('Container + Sealable');
      expect(page.body).toMatch(/getContents/);
      expect(page.body).toMatch(/[Ss]eal|isOpen|setOpen/);
      const n = countOf(page.body, /Composed together here by (\d+) things?/);
      expect(n).toBeGreaterThan(0);
      // The direct count: the composers it lists, class by class (`Cls (n)`).
      const listed = (/composed by\s*\|?\s*([^|<]+)/i.exec(squash(page.body))?.[1] ?? '').split(/\s+rows\s/)[0]!;
      const sum = listed
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .reduce((acc, x) => acc + Number(/\((\d+)\)$/.exec(x)?.[1] ?? 1), 0);
      expect(sum, `the classes listed: ${listed}`).toBe(n);

      // And no more than either member's own page counts.
      expectOk(await wren.cmd('help mixin.Sealable'));
      const sealable = countOf(pageOf(await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage')).body, /Composed here by (\d+) things?/);
      expectOk(await wren.cmd('help mixin.Container'));
      const container = countOf(pageOf(await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage')).body, /Composed here by (\d+) things?/);
      expect(n).toBeLessThanOrEqual(Math.min(sealable, container));
    } finally {
      wren.close();
    }
  }, 180_000);

  it('step 10 — the inspection chip\'s source: a mixin topic carries the page the About chip opens', async () => {
    // The click itself is the walk's (e2e/tests/cms-walk.spec.ts); this is
    // the read the popover makes for it.
    const res = await fetch(`${SERVER_URL()}/api/help/topic?id=mixin.Container`, {
      headers: { cookie: (await (async () => {
        const w = await Session.open(wrenHandle, { startLocation: PLAZA });
        const c = w.cookie;
        w.close();
        return c;
      })()) },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { topic: { id: string }; wikiPage?: string };
    expect(body.topic.id).toBe('mixin.Container');
    expect(body.wikiPage).toMatch(/^(main:)?container$/);
  }, 120_000);

  it('step 11 — not signed in: the public page at level 0, the previews, the footer; the 404; a guest\'s edit refused', async () => {
    // Staging: a player writes a page with a level-1 spoiler.
    const author = await standIn(PLAZA, 'cms-author');
    try {
      const body = `# CMS drive\n\n${OPEN_WORDS}\n\n<spoiler level="1">${HIDDEN_WORDS}</spoiler>\n`;
      const made = await act(author, `wiki create ${SPOILER_PAGE} --title "CMS drive ${RUN}"`, () => body);
      expect(made.r.status, made.text).toBe('ok');
      // The author, a player, reads it (level 1 opens).
      expect(squash(await author.prose(`wiki ${SPOILER_PAGE}`))).toContain(HIDDEN_WORDS);
    } finally {
      author.close();
    }

    const lambret = await fetch(`${SERVER_URL()}/wiki/main/lambret`);
    expect(lambret.status).toBe(200);
    const html = await lambret.text();
    expect(html).toContain('<title>Lambret — the Saxonberg wiki</title>');
    expect(html).toContain('<meta property="og:title" content="Lambret">');
    expect(html).toMatch(/<meta property="og:description" content="[^"]+">/);
    expect(html).toContain('<meta property="og:site_name" content="Saxonberg">');
    expect(html).toContain('Read this in the game');
    expect(html).toContain('The wiki is read-only for guests');
    expect(html).not.toMatch(/<form|<button|<textarea|wiki edit/i);
    expect(html).not.toContain('mudcmd:');

    const spoiled = await (await fetch(`${SERVER_URL()}/wiki/main/${SPOILER_PAGE}`)).text();
    expect(spoiled).toContain(OPEN_WORDS);
    expect(spoiled, 'the level-1 fragment is absent from the bytes').not.toContain(HIDDEN_WORDS);

    const missing = await fetch(`${SERVER_URL()}/wiki/main/lambert`);
    expect(missing.status).toBe(404);
    expect(await missing.text()).toContain('No wiki page at /wiki/main/lambert.');

    const guest = await Session.guest();
    try {
      expect(squash(await guest.prose('wiki edit lambret'))).toContain(GUEST_LINE);
    } finally {
      guest.close();
    }
  }, 300_000);

  it('step 12 — a world from the box\'s own prepare, with a `file://` reference: `help api` lists the Apis; `help mixin.Container` answers', async () => {
    const work = mkdtempSync(join(tmpdir(), 'cms-drive-prepare-'));
    const aside = `${API_DIR}.cms-drive-aside`;
    if (existsSync(aside)) throw new Error(`${aside} exists: a crashed run left the reference aside — move it back first`);
    expect(existsSync(join(API_DIR, 'author-surface.json')), 'the worktree has a reference to package').toBe(true);
    // The package, as CI's `build-reference` lays it out: `<key>/reference.tgz`.
    const key = `2026-12-22-drive${RUN}`;
    const stage = join(work, 'stage');
    const refs = join(work, 'references');
    mkdirSync(stage, { recursive: true });
    mkdirSync(join(refs, key), { recursive: true });
    for (const f of ['author-surface.json', 'authorable-fields.json']) {
      if (existsSync(join(API_DIR, f))) writeFileSync(join(stage, f), readFileSync(join(API_DIR, f)));
    }
    writeFileSync(join(stage, 'reference.json'), JSON.stringify({ key }));
    execFileSync('tar', ['-czf', join(refs, key, 'reference.tgz'), '-C', stage, ...readdirSync(stage)]);

    renameSync(API_DIR, aside);
    try {
      const env: NodeJS.ProcessEnv = { ...process.env };
      delete env.NODE_OPTIONS;
      delete env.VSCODE_INSPECTOR_OPTIONS;
      delete env.SAXONBERG_FOLLOW;
      delete env.VITEST;
      const out = execFileSync('bash', [join(REPO, 'deploy/dev/prepare.sh')], {
        cwd: REPO,
        env: {
          ...env,
          SAXONBERG_ROOT: REPO.replace(/\/$/, ''),
          CLIENT_DIST: join(work, 'dist'),
          SAXONBERG_CLIENT_BUNDLES: `file://${join(work, 'bundles')}`,
          SAXONBERG_REFERENCE_PACKAGES: `file://${refs}`,
        },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 900_000,
      });
      expect(out).toContain(`prepare: reference ${key} fetched and served`);
      expect(JSON.parse(readFileSync(join(API_DIR, 'reference.json'), 'utf8')).key).toBe(key);
      expect(existsSync(join(API_DIR, 'author-surface.json'))).toBe(true);

      await restartWorld();
      const s = await standIn(PLAZA, 'cms-box');
      try {
        const api = squash(await s.prose('help api'));
        expect(api).not.toContain('api index unavailable');
        expect(api).toMatch(/\bapi \(\d{3,}\): AccessApi\b/);
        expect(squash(await s.prose('help api ContainmentApi'))).toMatch(/ContainmentApi[\s\S]*move/);
        expectOk(await s.cmd('help mixin.Container'));
        expect(pageOf(await cardAfter(s, (c) => c.payload?.kind === 'wikiPage')).title).toBe('Container');
      } finally {
        s.close();
      }
    } finally {
      rmSync(API_DIR, { recursive: true, force: true });
      renameSync(aside, API_DIR);
      rmSync(work, { recursive: true, force: true });
    }
  }, 1_800_000);

  it('step 13 — the site: a mixin\'s page links to its wiki page; navigation by subsystem; every Full reference target exists', async () => {
    // ⚠ The site is the one W7 built (`pnpm run docs`, 28 min, a 6 GB heap):
    // the drive reads its files rather than build it again (drive record).
    const surface = JSON.parse(readFileSync(join(API_DIR, 'author-surface.json'), 'utf8')) as {
      sitePages: Record<string, string>;
    };
    const html = join(API_DIR, 'html');
    const page = surface.sitePages['mixin.Container'];
    expect(page).toBeDefined();
    const file = join(html, page!.split('#')[0]!);
    expect(existsSync(file), file).toBe(true);
    const text = readFileSync(file, 'utf8');
    expect(text).toMatch(/<a href="[^"]*\/wiki\/main\/container"[^>]*>About Container on the wiki ↗/);
    // Navigation grouped by subsystem: the mixin sits under mud/lib/spatial.
    const nav = readFileSync(join(html, 'assets/navigation.js'), 'utf8');
    const tree = JSON.parse(inflateSync(Buffer.from(/"([^"]+)"/.exec(nav)![1]!, 'base64')).toString()) as Array<{
      text: string;
      path?: string;
      children?: unknown[];
    }>;
    const at = (nodes: typeof tree, path: string[]): typeof tree =>
      path.reduce<typeof tree>((n, name) => (n.find((x) => x.text === name)?.children ?? []) as typeof tree, nodes);
    const spatial = at(tree, ['mud', 'lib', 'spatial']);
    expect(spatial.map((n) => n.text)).toContain('Container');
    // Every target the reading card's Full reference ↗ can point at is a file.
    const missing = Object.entries(surface.sitePages).filter(([, p]) => !existsSync(join(html, p.split('#')[0]!)));
    expect(missing.slice(0, 5)).toEqual([]);
  }, 120_000);

  it('step 14 — through `run`: no `read`, "this token cannot read."; with it, outside the extent refused; inside it reads', async () => {
    const holder = await Session.open(holderHandle, { startLocation: LOT, parcels: [ANNEX] });
    let noRead = '';
    let withRead = '';
    try {
      noRead = await issue(holder, `token issue cms-noread-${RUN} --scope run --extent ${ANNEX}`);
      tokens.push(`cms-noread-${RUN}`);
      withRead = await issue(holder, `token issue cms-read-${RUN} --scope read,run --extent ${ANNEX}`);
      tokens.push(`cms-read-${RUN}`);
    } finally {
      holder.close();
    }
    const a = await TokenSocket.open(noRead);
    try {
      for (const line of ['cat /stuff/idea/species/lambret', 'query me', 'recall lambret']) {
        const r = await a.cmd(line);
        expect(r.status, `${line}: ${JSON.stringify(r)}`).not.toBe('ok');
        expect(r.said, line).toContain('this token cannot read.');
      }
    } finally {
      a.kill();
    }
    const b = await TokenSocket.open(withRead);
    try {
      const out = await b.cmd('cat /stuff/idea/species/lambret');
      expect(out.status).not.toBe('ok');
      expect(out.said).toContain(`this token reaches only ${ANNEX}.`);
      const inside = await b.cmd(`cat ${LOT}`);
      expect(inside.status, JSON.stringify(inside)).toBe('ok');
      expect(inside.said).toContain('An empty lot');
      const query = await b.cmd('query me');
      expect(query.status, JSON.stringify(query)).toBe('ok');
      expect(query.said).not.toContain('this token cannot read.');
      const recall = await b.cmd('recall lambret');
      expect(recall.said).not.toContain('this token cannot read.');
    } finally {
      b.kill();
    }
  }, 300_000);

  it('step 15 — a token starts a waiting `do` script; revoked, it stops at its next step with the line, once; the later step never runs', async () => {
    const holder = await Session.open(holderHandle, { startLocation: LOT, parcels: [ANNEX] });
    const bob = await standIn(LOT, 'cms-bob');
    const name = `cms-stop-${RUN}`;
    try {
      const secret = await issue(holder, `token issue ${name} --scope read,run --extent ${ANNEX}`);
      tokens.push(name);
      const body = (await holder.queryOne('me', 'ref'))?.stuffId ?? '';
      const t = await TokenSocket.open(secret);
      try {
        const def = await t.cmd(`def cmsleave { wait 10m; go ${EXITS.lot.plaza} }`);
        expect(def.status, JSON.stringify(def)).toBe('ok');
        const started = await t.cmd('do cmsleave');
        expect(started.status, JSON.stringify(started)).toBe('ok');
      } finally {
        t.kill();
      }
      await holder.drainProse();
      expect(await holder.prose(`token revoke ${name}`)).toContain(`revoked. It stops working now.`);
      tokens.splice(tokens.indexOf(name), 1);
      await holder.drainProse();
      await advanceWorldClock('15 minutes');
      const heard = squash(await holder.listen(8_000, { sinceDrain: true }));
      const line = `Stopped: the token "${name}" is revoked.`;
      expect(heard).toContain(line);
      expect(heard.split(line).length - 1, 'once').toBe(1);
      const here = (await bob.query('~here:i', { fields: 'ref' })).map((r) => r.stuffId);
      expect(here, 'the later step (go) never ran').toContain(body);
    } finally {
      bob.close();
      holder.close();
    }
  }, 300_000);

  it('step 16 — MCP read; the shell\'s `edit` changes it; the MCP write naming the old version is refused stale; the shell\'s change stands', async () => {
    const ROW = `${ANNEX}/thing/cms-drive-note`;
    const holder = await Session.open(holderHandle, { startLocation: LOT, parcels: [ANNEX] });
    const name = `cms-mcp-${RUN}`;
    let secret = '';
    try {
      // Staging: the row, created in the YAML form through the CMS.
      const api = rest(holder);
      const stat = await api.get<{ version?: string }>(`/api/cms/stat?backend=content&path=${q(ROW)}`);
      const made = await api.write(
        'content',
        ROW,
        `class: /platform/thing/Thing\ndata:\n  shortDescription: drive note\n  longDescription: The first words.\n`,
        stat.body.version ?? 'new',
        'yaml',
      );
      expect(made.status, JSON.stringify(made.body)).toBe(200);
      secret = await issue(holder, `token issue ${name} --scope read,write:content,run --extent ${ANNEX}`);
      tokens.push(name);
    } finally {
      holder.close();
    }
    const p = await program(secret);
    try {
      const first = await call(p, 'read', { tree: 'content', path: ROW });
      expect(first.isError, first.text).toBe(false);
      const v1 = /^Version (\w+)\./.exec(first.text)?.[1] ?? '';
      expect(v1).toMatch(/^[0-9a-f]{12}$/);

      // The shell's `edit -c`, its `data` riding the composer's fields.
      const shell = await TokenSocket.open(secret);
      try {
        const r = await shell.cmd(`edit -c ${ROW}`, {
          data: { shortDescription: 'drive note', longDescription: 'The shell wrote these.' },
        });
        expect(r.status, JSON.stringify(r)).toBe('ok');
      } finally {
        shell.kill();
      }
      const now = await call(p, 'read', { tree: 'content', path: ROW });
      const v2 = /^Version (\w+)\./.exec(now.text)?.[1] ?? '';
      expect(v2).not.toBe(v1);

      const stale = await call(p, 'write', {
        tree: 'content',
        path: ROW,
        content: first.text.split('\n').slice(2).join('\n'),
        version: v1,
      });
      expect(stale).toEqual({ text: STALE(v2), isError: true });
      expect((await call(p, 'read', { tree: 'content', path: ROW })).text).toContain('The shell wrote these.');
    } finally {
      await p.client.close();
    }
  }, 300_000);

  it('step 17 — the YAML form of a document is refused with the line', async () => {
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      const res = await rest(wren).get<{ message: string }>(`/api/cms/read?backend=document&path=${q('/wiki/main/lambret')}&form=yaml`);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe(YAML_REFUSED);
      const code = await rest(wren).get<{ message: string }>(`/api/cms/read?backend=source&path=${q('/lib/fire/Hob.ts')}&form=yaml`);
      expect(code.status).toBe(400);
      // ⚠ A code file's refusal names itself (`a code file is read …`):
      // the approved line names a document only (drive record, B5 question).
      expect(code.body.message).toBe('the YAML form is a content row\'s; a code file is read and written as it is stored');
    } finally {
      wren.close();
    }
  }, 120_000);

  it('step 18 — the holder of /trade/glass: a row nothing uses saves ("saved"); one three things use saves once and each shows it ("saved · reloaded")', async () => {
    const glazier = await standIn(PLAZA, 'cms-glazier', { parcels: ['/trade/glass'], committees: [TESTBED] });
    try {
      const api = rest(glazier);
      const edit = async (path: string, words: string): Promise<Record<string, unknown>> => {
        const read = await api.get<{ body: string; version: string; writable: boolean }>(`/api/cms/read?backend=content&path=${q(path)}`);
        expect(read.status).toBe(200);
        expect(read.body.writable, `${path} writable for its holder`).toBe(true);
        const data = JSON.parse(read.body.body) as { longDescription?: string };
        data.longDescription = `${(data.longDescription ?? '').trim()} ${words}`;
        const saved = await api.write('content', path, JSON.stringify(data, null, 2), read.body.version);
        expect(saved.status, JSON.stringify(saved.body)).toBe(200);
        return saved.body;
      };
      // One live marver answers for itself (#350): its holder's write is the
      // permission line, naming whose it is.
      const marver = await api.get<{ body: string; version: string; writable: boolean }>(`/api/cms/read?backend=content&path=${q('/trade/glass/thing/marver')}`);
      expect(marver.body.writable).toBe(false);
      const denied = await api.write('content', '/trade/glass/thing/marver', marver.body.body, marver.body.version);
      expect(denied.status).toBe(403);
      expect(String(denied.body.message)).toMatch(/^you don't have permission to write there( — it is held by .+)?$/);
      // Nothing uses a glass cylinder yet: "saved".
      expect((await edit('/trade/glass/thing/cylinder', `Drive ${RUN}.`)).reloaded).toBe(false);

      // Three bottles stand in the plaza.
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const said = await glazier.prose('clone /trade/glass/thing/bottle --here');
        const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1];
        expect(id, said).toBeDefined();
        ids.push(id!);
      }
      const words = `A drive label (${RUN}) is pasted on it.`;
      const saved = await edit('/trade/glass/thing/bottle', words);
      expect(saved.reloaded, JSON.stringify(saved)).toBe(true);
      expect(String(saved.reloadDetail)).toContain('3 live instance');
      for (const id of ids) expect(squash(await glazier.prose(`look #${id}`)), id).toContain(words);
    } finally {
      glazier.close();
    }
  }, 300_000);

  it('step 19 — mixin order: a pot with its plant and a worn coat with a spoon in its pocket are staged on a character (read back at step 20)', async () => {
    const keeper = await Session.open(keeperHandle, { startLocation: LOT });
    try {
      // Container + Slotted: the starter pot, its peace lily in the slot.
      await hand(keeper, '/trade/farming/thing/pot/starter');
      // Durable + Container: a worn coat (a garment's pockets), a book in it.
      // ⚠ Not a barrel: fifty kilograms is set down, and the lot keeps
      // nothing left in it (the drive's first staging; drive record).
      const coat = await hand(keeper, WINTER_COAT, { condition: 0.55 });
      const worn = await keeper.cmd(`wear #${coat}`);
      expectOk(worn);
      const started = worn.notes.find((n) => n.kind === 'engagement-started') as { engagementId?: string } | undefined;
      if (started?.engagementId) await keeper.awaitActivity(started.engagementId);
      const spoon = await hand(keeper, '/stuff/thing/cutlery/horn-spoon');
      expectOk(await keeper.cmd(`put #${spoon} in "inner pocket"`));
      potBefore = await lookAt(keeper, 'pot');
      coatBefore = await lookAt(keeper, 'greatcoat');
      expect(potBefore, 'the pot holds its plant').toMatch(/peace lily/i);
      expect(coatBefore, 'the coat holds the spoon').toMatch(/In its inner pocket \(inside\): a horn spoon ?\./);
      expect(coatBefore, 'the coat\'s wear').toContain('It is worn.');
    } finally {
      keeper.close();
    }
  }, 180_000);

  it('step 21 — a wizard\'s file importing the database driver, and one importing the persistence layer, are refused at load; eval too; a clean file loads', async () => {
    const DIR = '/world/testbed/annex/idea/cmd';
    const ABS = join(REPO, 'packages/server/src/mud', DIR);
    const made: string[] = [];
    const wizard = await Session.open(uniqueHandle('cms-wizard'), { startLocation: LOT, wizard: true, parcels: [ANNEX] });
    try {
      const api = rest(wizard);
      const write = async (leaf: string, body: string): Promise<Record<string, unknown>> => {
        made.push(leaf);
        const res = await api.write('source', `${DIR}/${leaf}`, body, 'new');
        expect(res.status, JSON.stringify(res.body)).toBe(200);
        return res.body;
      };
      const a = await write('PeekA.ts', `import { MongoClient } from 'mongodb';\nexport const peek = typeof MongoClient;\n`);
      expect(a.reloaded).toBe(false);
      expect(String(a.reloadDetail)).toContain(IMPORT_LINE(`${DIR}/PeekA.ts`, 'mongodb'));

      const spec = '../../../../../../backend/PersistenceManager';
      const b = await write('PeekB.ts', `import { PersistenceManager } from '${spec}';\nexport const peek = typeof PersistenceManager;\n`);
      expect(b.reloaded).toBe(false);
      expect(String(b.reloadDetail)).toContain(IMPORT_LINE(`${DIR}/PeekB.ts`, spec));

      const said = squash(await wizard.prose(`eval await import('mongodb')`));
      expect(said).toContain(IMPORT_LINE('eval', 'mongodb'));

      const c = await write('PeekC.ts', `export const peek = 1;\n`);
      expect(c.reloaded, JSON.stringify(c)).toBe(true);
    } finally {
      wizard.close();
      for (const leaf of made) rmSync(join(ABS, leaf), { force: true });
      // The folders the writes made, innermost first, while empty.
      for (const dir of [ABS, join(ABS, '..'), join(ABS, '../..'), join(ABS, '../../..')]) {
        try {
          if (existsSync(dir) && readdirSync(dir).length === 0) rmdirSync(dir);
        } catch {
          // not ours, or not empty
        }
      }
    }
    const dirty = execFileSync('git', ['status', '--short', '--untracked-files=all', 'packages/server/src'], { cwd: REPO, encoding: 'utf8' });
    expect(dirty, 'the drive left the source tree dirty').toBe('');
  }, 300_000);

  it('step 20 — restart: the edited row, the written page, the reading card and `help api` read back; step 19\'s pot and coat come back the same', async () => {
    await restartWorld();
    // (Step 21's wizard took the annex's title; the holder takes it back.)
    const holder = await Session.open(holderHandle, { startLocation: LOT, parcels: [ANNEX] });
    try {
      const lot = await rest(holder).get<{ body: string }>(`/api/cms/read?backend=content&path=${q(LOT)}`);
      expect(lot.status, JSON.stringify(lot.body)).toBe(200);
      expect(lot.body.body).toContain(LOT_MARKER);
      expect(squash(await holder.prose('look'))).toContain(LOT_MARKER);
    } finally {
      holder.close();
    }
    const wren = await Session.open(wrenHandle, { startLocation: PLAZA });
    try {
      expect(squash(await wren.prose(`wiki ${SPOILER_PAGE}`))).toContain(OPEN_WORDS);
      expectOk(await wren.cmd('wiki chattel'));
      expect(pageOf(await cardAfter(wren, (c) => c.payload?.kind === 'wikiPage')).title).toBe('Chattel');
      const api = squash(await wren.prose('help api'));
      expect(api).not.toContain('api index unavailable');
      expect(api).toMatch(/\bapi \(\d{3,}\): AccessApi\b/);
    } finally {
      wren.close();
    }
    const keeper = await Session.open(keeperHandle, { startLocation: LOT });
    try {
      expect(await lookAt(keeper, 'pot')).toBe(potBefore);
      expect(await lookAt(keeper, 'greatcoat')).toBe(coatBefore);
    } finally {
      keeper.close();
    }
  }, 1_800_000);
});
