/**
 * ⭐ `run` — a token's game connection (the MCP build, W4: D6, D7, D16).
 *
 * A program signs in with `Authorization: Bearer <secret>` on the socket's
 * upgrade and plays the token's one character: an absent body is stood up
 * and the room sees it arrive; a body a browser already holds gains a
 * second connection. Every command is admitted again (`run`, then the
 * extent, by where the body STANDS); the connection takes commands only;
 * its close is always a deliberate leave; revoking the token, or ending
 * the account's sessions, closes it; a banned account is refused at the
 * door. And a command whose view refuses agents is refused through it.
 *
 * A raw `ws` socket with the header (the program itself, W5, is
 * `mcp.dirty.wire.test.ts`). Fresh characters every run, so it runs twice
 * on one world. Dirty: it bans an account (and lifts the ban after).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  ANNEX,
  EXITS,
  LOT,
  Session,
  SERVER_URL,
  declareFile,
  expectOk,
  plain,
  standIn,
  uniqueHandle,
} from '../src/harness';

declareFile({
  file: 'access-token-run.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
  dirtyReason:
    'bans an account (lifted after) — moderation record rows are append-only — and leaves access-token documents for its fresh character',
});

const WS_URL = (): string => SERVER_URL().replace(/^http/, 'ws');

interface Answer {
  status: string;
  notes: Array<{ kind: string; reason?: string; facts?: Record<string, unknown> }>;
  said: string;
}

/**
 * A program's socket: the bearer header on the upgrade, then commands only.
 * One command in flight at a time, correlated by order — as the harness's
 * `Session` and the MCP's own connection do.
 */
class TokenSocket {
  private readonly lines: string[] = [];
  private readonly errors: string[] = [];
  private pending: ((a: Answer) => void) | null = null;
  readonly closed: Promise<number>;
  /**
   * The body's welcome (`session.link`) has come: the connection is its
   * body's now. A command sent before it finds no connection to run on —
   * a program waits for it, as a browser waits for its roster.
   */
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
        payload?: { message?: string };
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
      if (frame.type === 'error') {
        this.errors.push(String(frame.payload?.message ?? ''));
        return;
      }
      if (frame.topic === 'session.link') this.markReady();
      if (frame.type === undefined && typeof frame.body === 'string' && frame.topic !== 'shell.diagnostic') {
        this.lines.push(frame.body);
      }
    });
  }

  /**
   * Open a socket on `secret`: resolves when its body has welcomed it,
   * rejects with the refusal's status.
   */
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

  /** Send a line and wait for its dispatch-response; the lines it produced come after a short settle. */
  async cmd(text: string, timeoutMs = 30_000): Promise<Answer> {
    if (this.pending) throw new Error(`'${text}' sent while another command is in flight`);
    this.lines.length = 0;
    const answer = await new Promise<Answer>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no dispatch-response for '${text}'`)), timeoutMs);
      this.pending = (a) => {
        clearTimeout(timer);
        resolve(a);
      };
      this.ws.send(JSON.stringify({ type: 'command', payload: { text } }));
    });
    await new Promise((r) => setTimeout(r, 400));
    return { ...answer, said: plain(this.lines.join('\n')) };
  }

  /** Send any other message type, as a browser would. */
  send(type: string, payload: unknown): void {
    this.ws.send(JSON.stringify({ type, payload }));
  }

  errorsSeen(): string[] {
    return [...this.errors];
  }

  isOpen(): boolean {
    return this.ws.readyState === WebSocket.OPEN;
  }

  /** The program killed: no close frame, no 4000 — the TCP connection just goes. */
  kill(): void {
    this.ws.terminate();
  }
}

/** The secret `token issue` showed, once. */
async function issue(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectOk(r);
  const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await r.said())?.[1];
  if (!secret) throw new Error(`no secret in: ${await r.said()}`);
  return secret;
}

/** The bodies standing where `witness` is, by id (a stranger reads as "a human"). */
async function bodiesHere(witness: Session): Promise<Set<string>> {
  return new Set((await witness.query('~here:i', { fields: 'ref' })).map((r) => r.stuffId));
}

/** Poll `read` until `done` holds (30 s); its last value, or throw saying what was waited for. */
async function until<T>(what: string, read: () => Promise<T>, done: (v: T) => boolean): Promise<T> {
  const end = Date.now() + 30_000;
  for (;;) {
    const v = await read();
    if (done(v)) return v;
    if (Date.now() > end) throw new Error(`waited 30s for ${what}`);
    await new Promise((r) => setTimeout(r, 1_000));
  }
}

/** Wait until a body not in `before` stands here; its id. */
async function newBody(witness: Session, before: Set<string>): Promise<string> {
  return until(
    'a new body here',
    async () => [...(await bodiesHere(witness))].find((id) => !before.has(id)) ?? '',
    (id) => id !== '',
  );
}

const gone = async (witness: Session, id: string): Promise<void> => {
  await until(`body ${id} to leave`, () => bodiesHere(witness), (here) => !here.has(id));
};

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

let anaName = '';
let bob: Session;
/** `read,run`, within the annex. */
let runner = '';
/** `read` only. */
let reader = '';
/** `read,run`, revoked mid-connection. */
let doomed = '';

beforeAll(async () => {
  bob = await standIn(LOT, 'tr-bob');
  anaName = uniqueHandle('tr-ana');
  const ana = await Session.open(anaName, { startLocation: LOT });
  runner = await issue(ana, `token issue runner --scope read,run --extent ${ANNEX}`);
  reader = await issue(ana, 'token issue reader');
  doomed = await issue(ana, 'token issue doomed --scope read,run');
  const body = (await ana.queryOne('me', 'ref'))?.stuffId ?? '';
  ana.close();
  await gone(bob, body);
}, 300_000);

afterAll(() => {
  bob?.close();
});

suite('run — a token signs in as its character', () => {
  it('with no body in the world, the token stands it up; the room sees it arrive; `look` answers', async () => {
    const before = await bodiesHere(bob);
    const t = await TokenSocket.open(runner);
    const body = await newBody(bob, before);
    expect(body).not.toBe('');
    const r = await t.cmd('look');
    expect(r.status, JSON.stringify(r.notes)).toBe('ok');
    expect(r.said).toMatch(/\S/);

    // ⭐ A token connection's close is always a leave (D7): killed, not
    // signed out, and the body still goes — nothing waits for a program.
    t.kill();
    await gone(bob, body);
  }, 120_000);

  it('beside a browser on the same body, the token closing leaves the body standing', async () => {
    const ana = await Session.open(anaName, { startLocation: LOT });
    const body = (await ana.queryOne('me', 'ref'))?.stuffId ?? '';
    const t = await TokenSocket.open(runner);
    expect((await t.cmd('look')).status).toBe('ok');
    expect(await bodiesHere(bob)).toContain(body);
    t.kill();
    await pause(5_000);
    expect(await bodiesHere(bob), 'the tab still holds it').toContain(body);
    expectOk(await ana.cmd('look'));
    ana.close();
    await gone(bob, body);
  }, 120_000);

  it('a token without `run` signs in; its first command is refused `token-scope-run`, and it stays open', async () => {
    const t = await TokenSocket.open(reader);
    const r = await t.cmd('look');
    expect(r.status).toBe('declined');
    expect(r.notes).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'token-scope-run' }));
    expect(r.said).toMatch(/this token cannot run commands\./);
    await pause(1_000);
    expect(t.isOpen()).toBe(true);
    t.kill();
    await t.closed;
  }, 120_000);

  it('takes commands only: a query on a token connection is refused', async () => {
    const t = await TokenSocket.open(runner);
    t.send('mql-query', { queryId: 'q1', query: 'me' });
    await until('the refusal', async () => t.errorsSeen().join(' '), (e) => /takes commands only/.test(e));
    expect((await t.cmd('look')).status).toBe('ok');
    t.kill();
    await t.closed;
  }, 120_000);

  it('held to its extent by where the body stands: walked out of the annex, the next command is refused', async () => {
    const t = await TokenSocket.open(runner);
    expect((await t.cmd('look')).status).toBe('ok');
    // The way out starts inside the extent, so it runs.
    expect((await t.cmd(`go ${EXITS.lot.plaza}`)).status).toBe('ok');
    const r = await t.cmd('look');
    expect(r.notes).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'token-extent', facts: { extent: ANNEX } }),
    );
    expect(r.said).toContain(`this token runs only within ${ANNEX}.`);
    t.kill();
    await t.closed;
  }, 120_000);

  it('⭐ a command whose view refuses agents is refused through the token; typed in a tab it runs', async () => {
    // The last test left the body at the plaza: a tab brings it home first
    // (a sign-in re-homes it), and the token joins that body.
    const ana = await Session.open(anaName, { startLocation: LOT });
    const t = await TokenSocket.open(runner);
    const r = await t.cmd('say hello');
    expect(r.notes).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'agent-refused', facts: { verb: 'say' } }),
    );
    expect(r.said).toContain("`say` can't be run through an agent.");
    expect((await t.cmd('token list')).notes).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'agent-refused', facts: { verb: 'token' } }),
    );
    expectOk(await ana.cmd('say hello'));
    t.kill();
    await t.closed;
    ana.close();
  }, 120_000);

  it('revoked mid-connection, the socket closes; signing in again is refused', async () => {
    const t = await TokenSocket.open(doomed);
    expect((await t.cmd('look')).status).toBe('ok');
    const ana = await Session.open(anaName, { startLocation: LOT });
    expectOk(await ana.cmd('token revoke doomed'));
    await t.closed;
    await expect(TokenSocket.open(doomed)).rejects.toThrow(/refused 401/);
    ana.close();
  }, 120_000);

  it('the account banned: its sessions end, the token connection with them, and the door refuses it', async () => {
    const t = await TokenSocket.open(runner);
    expect((await t.cmd('look')).status).toBe('ok');
    // An account ban is a sentence, entered by the jury pool: the founder
    // signs in as an account old enough to sit in it (the moderation drive's way).
    const founder = await Session.open('founder', { startLocation: LOT, accountAgeS: 10 * 365 * 86_400 });
    try {
      const r = await founder.cmd(`mod ban ${anaName} --account --for 1h --yes`);
      expectOk(r);
      const entry = /Entry (\d+):/.exec(plain(await r.said()))?.[1];
      await t.closed;
      await expect(TokenSocket.open(runner)).rejects.toThrow(/refused 401/);
      if (entry) expectOk(await founder.cmd(`mod ban --entry ${entry} --lift`));
    } finally {
      founder.close();
    }
  }, 180_000);
});

suite('a refusal carries its reason', () => {
  it('an unknown secret is refused at the door', async () => {
    await expect(TokenSocket.open(`sbg_${'A'.repeat(43)}`)).rejects.toThrow(/refused 401/);
  });
});
