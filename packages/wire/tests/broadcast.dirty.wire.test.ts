/**
 * ⭐⭐ **The broadcast — the blocking drive** (the broadcast build;
 * docs/requirements/broadcast-requirements.md § The drive), against the
 * real socket.
 *
 * Built a wave at a time and RUN ONCE, at code-complete (a cold boot costs
 * 30+ minutes, so each wave writes its steps and W6 runs the whole file).
 * Landed so far:
 *
 * - **W1** — step 1 (`rodney start in 1m`, then `rodney live`: the log opens
 *   with *Starting Soon* and chapter 1 is named for the first agenda item),
 *   step 2 (`rodney mark` names the stream time, the recording time and the
 *   window), step 3 (a labelled mark and a cut, both in `rodney log` with
 *   their windows and recording times), step 4 (OBS not recording: stream
 *   time only, and why — and, D3's other case, Rodney not reporting at all),
 *   step 5 (`rodney agenda glass, paper` then `rodney next`: glass ticked,
 *   chapter *paper*; the next `next` says the agenda is done), step 6 (a
 *   chat burst on the staged Twitch, then a reaction spike from players in
 *   the room: a `signal: chat` and a `signal: reactions` mark in the log),
 *   the log half of step 15 (after a restart `rodney log` still holds every
 *   entry), and step 16 (`rodney end`: the log closes, `rodney log` off air
 *   points at `--last`, `--last` reads it, and the clip tooling's read —
 *   `GET /api/stream/log` with the control token — answers it; an overlay
 *   token is refused).
 *   ⚠ Written, NOT run in W1.
 *
 * ⭐ The drive stands in for Rodney on a REAL overlay socket: it sends the
 * `obs-status` reports Rodney's `ObsLink` would (D3, D4), so the recording
 * times are the ones it chose.
 *
 * Paces: steps 1–3 and 5 instant; 4 staged (`obs-status` not recording) and
 * short (31 s with no report — a report older than 30 s is no report);
 * 6 staged (`stream.signalWindowMs` 10 s, `stream.signalGapMs` 15 s,
 * `stream.signalFloor` 3 by `config`; the chat through `test-twitch say`;
 * `react` from three stand-ins); 15 a restart; 16 short (`stream.outroMs`
 * 5 s).
 *
 * ⚠ Every checkpoint asserts the SENTENCE, never only "not refused" (B2).
 *
 * Run: `WIRE_BOOT=1 WIRE_PORT=2019 WIRE_BOOT_TIMEOUT=2400000 npx vitest run
 * tests/broadcast.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import WebSocket from 'ws';
import {
  Session,
  declareFile,
  uniqueHandle,
  plain,
  expectOk,
  expectRefused,
  restartWorld,
  standIn,
  PLAZA,
  SERVER_URL,
  type CapturedEnvelope,
} from '../src/harness';

export const DIRTY_REASON =
  'files a broadcast log (a `documents` row a nightly reset keeps), a program, ' +
  'stream tokens, and tunes the signal and outro settings';

declareFile({
  file: 'broadcast.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

/** A run-unique suffix for staged Twitch logins and message ids. */
const RUN = String(Date.now() % 1_000_000);

/** `h:mm:ss`, as the log tells a time. */
const T = String.raw`\d+:\d\d:\d\d`;

/** Plain, one-spaced text, as a player reads it (entities decoded, `&amp;` last). */
const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .trim();

/** Seconds in an `h:mm:ss`. */
function secs(clock: string): number {
  const [h, m, s] = clock.split(':').map(Number);
  return (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
}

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

/** Poll until `ok` answers true, or fail after `ms`. */
async function until(what: string, ok: () => Promise<boolean>, ms = 15_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A token socket (`?broadcast=` or `?control=`), recording what it hears. */
class TokenSocket {
  readonly heard: CapturedEnvelope[] = [];
  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data) => this.heard.push(JSON.parse(String(data)) as CapturedEnvelope));
  }

  static async open(door: 'broadcast' | 'control', token: string): Promise<TokenSocket> {
    const ws = new WebSocket(`${SERVER_URL().replace(/^http/, 'ws')}/?${door}=${encodeURIComponent(token)}`);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
      ws.once('unexpected-response', (_req, res) => reject(new Error(`${door} upgrade: ${res.statusCode}`)));
    });
    return new TokenSocket(ws);
  }

  /** Stand in for Rodney's `ObsLink` (D3): one `obs-status` report. */
  obs(status: { recording: boolean; recordMs: number | null; streaming: boolean; streamMs: number | null }): void {
    this.ws.send(JSON.stringify({ type: 'obs-status', ...status }));
  }

  /** Wait until a `stream-state` show of this phase is heard after `since`. */
  async phase(phase: string, since = 0, ms = 15_000): Promise<void> {
    await until(`the overlay to hear ${phase}`, async () =>
      this.heard.slice(since).some((e) => e.type === 'stream-state' && (e.state as { phase?: string }).phase === phase), ms);
  }

  close(): void {
    this.ws.close();
  }
}

/** The raw token a `rodney token` line printed (shown once). */
async function issueToken(s: Session, control = false): Promise<string> {
  const r = await s.cmd(control ? 'rodney token --control' : 'rodney token');
  expectOk(r);
  const said = plain(await r.said());
  const token = said.split(/\s+/).find((w) => /^[A-Za-z0-9_-]{40,}$/.test(w));
  expect(token, `no token in: ${said}`).toBeDefined();
  return token!;
}

/** Run a line and read its answer as a player reads it. */
async function said(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectOk(r);
  return squash(await r.said());
}

/** Run a line the game refuses and read the refusal. */
async function refused(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectRefused(r);
  return squash(await r.said());
}

/** Fetch the clip tooling's read of the log. */
async function logOverRest(token: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${SERVER_URL()}/api/stream/log`, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

let founder: Session;
let host: Session;
let hostHandle = '';
let hostLogin = '';
let feed: TokenSocket;
let overlayToken = '';
let controlToken = '';
const crowd: Session[] = [];
/** The settings this run tuned, and the shipped value each goes back to. */
const configured = new Map<string, string>();
/** Every log line the run expects to survive the restart and the close. */
const expected: RegExp[] = [];
/** When OBS's stream "started", in the drive's own clock (the reports derive from it). */
let obsStreamStart = 0;
/** When OBS's recording "started" — 65 s after the stream, as a real night might. */
let obsRecordStart = 0;

/** Report OBS as recording and streaming, from the two starts. */
function reportRecording(): void {
  const now = Date.now();
  feed.obs({ recording: true, recordMs: now - obsRecordStart, streaming: true, streamMs: now - obsStreamStart });
}

async function tune(key: string, value: string, shipped: string): Promise<void> {
  if (!configured.has(key)) configured.set(key, shipped);
  expectOk(await founder.cmd(`config ${key} ${value}`));
}

beforeAll(async () => {
  founder = await Session.open('founder', { startLocation: PLAZA });
  await twitch('install');
  hostLogin = `bchost${RUN}`;
  hostHandle = uniqueHandle('bc-host');
  host = await Session.open(hostHandle, { startLocation: PLAZA, linked: { twitch: hostLogin } });
  const show = `bcshow${RUN}`;
  expectOk(await host.cmd('apps install broadcast'));
  expectOk(await host.cmd(`program create ${show}`));
  expectOk(await host.cmd(`program channel ${show} twitch`));
  expectOk(await host.cmd(`program run ${show}`));
  overlayToken = await issueToken(host);
  controlToken = await issueToken(host, true);
  feed = await TokenSocket.open('broadcast', overlayToken);
  // The overlay's read opens the host's own channel subscriptions.
  await until('the host channel subscription', async () =>
    ((await twitch('state')).subscriptions as string[]).includes('channel.chat.message'), 30_000);
  // ⭐ Step 6's tuning, set BEFORE the broadcast opens (the watches read it then).
  await tune('stream.signalWindowMs', '10000', '60000');
  await tune('stream.signalGapMs', '15000', '120000');
  await tune('stream.signalFloor', '3', '5');
  await tune('stream.outroMs', '5000', '60000');
  for (const n of ['a', 'b', 'c', 'd']) crowd.push(await standIn(PLAZA, `bc-${n}`));
}, 300_000);

afterAll(async () => {
  for (const [key, value] of configured) await founder?.cmd(`config ${key} ${value}`).catch(() => undefined);
  feed?.close();
  for (const s of crowd) s.close();
  host?.close();
  founder?.close();
});

suite('broadcast — the blocking drive (W1: the log)', () => {
  it('step 1 — `rodney start in 1m`, then `rodney live`: Starting Soon, then chapter 1 named for the first item', async () => {
    expectOk(await host.cmd('rodney agenda the week, glass, paper'));
    expectOk(await host.cmd('rodney segment the glass trade'));
    const mark = feed.heard.length;
    expectOk(await host.cmd('rodney start in 1m'));
    await feed.phase('starting', mark);
    // OBS started streaming 4m30s ago and recording 65 s after it.
    obsStreamStart = Date.now() - 270_000;
    obsRecordStart = obsStreamStart + 65_000;
    reportRecording();
    // One baseline chat line, so step 6's burst has a running rate to beat.
    await twitch('say', { channel: hostLogin, chatter: { id: `e2e:bcbase${RUN}`, login: `bcbase${RUN}`, name: `bcbase${RUN}` }, text: 'hello', messageId: `bc${RUN}-0` });
    await sleep(500);

    const live = await said(host, 'rodney live');
    const m = new RegExp(`^Live\\. Chapter 1 at (${T}) — "the week"\\.$`).exec(live);
    expect(m, live).not.toBeNull();
    // The stream epoch is OBS's own stream start (D2): about 4:30 in.
    expect(secs(m![1]!)).toBeGreaterThanOrEqual(270);
    expect(secs(m![1]!)).toBeLessThan(300);

    const log = await said(host, 'rodney log');
    expect(log, log).toMatch(/^Tonight's broadcast — .+, started \d\d:\d\d, live \d+:\d\d:\d\d so far/);
    expected.push(new RegExp(`${T} ${T} chapter Starting Soon`), new RegExp(`${T} ${T} chapter 1 · the week`));
    for (const line of expected) expect(log, log).toMatch(line);
    // `rodney back` from Away records no second chapter 1.
    expectOk(await host.cmd('rodney away bathroom'));
    const back = await said(host, 'rodney back');
    expect(back).toBe('live — the desktop is on air');
  }, 120_000);

  it('step 2 — `rodney mark` names the stream time, the recording time and the window', async () => {
    reportRecording();
    await sleep(300);
    const line = await said(host, 'rodney mark');
    const m = new RegExp(`^Marked (${T}) \\(recording (${T})\\) — the window (${T}) to (${T}), in "the glass trade"\\.$`).exec(line);
    expect(m, line).not.toBeNull();
    const at = secs(m![1]!);
    const rec = secs(m![2]!);
    const from = secs(m![3]!);
    const to = secs(m![4]!);
    expect(at - rec, 'the recording started 65 s after the stream').toBeGreaterThanOrEqual(64);
    expect(at - rec).toBeLessThanOrEqual(66);
    expect(at - from).toBe(60);
    expect(to - at).toBe(15);
  }, 30_000);

  it('step 3 — a labelled mark and a cut: both in the log with their windows and recording times', async () => {
    reportRecording();
    await sleep(300);
    const marked = await said(host, 'rodney mark the kiln cracks');
    expect(marked, marked).toMatch(new RegExp(`^Marked ${T} "the kiln cracks" — ${T} to ${T}, in "the glass trade"\\.$`));
    const cut = await said(host, 'rodney cut');
    expect(cut, cut).toMatch(new RegExp(`^Cut ${T} — ${T} to ${T} comes out of the VOD\\.$`));

    const log = await said(host, 'rodney log');
    // Each row: the stream time, the recording time, the kind, the label, the window.
    expected.push(
      new RegExp(`${T} ${T} mark ${T}–${T}`),
      new RegExp(`${T} ${T} mark the kiln cracks ${T}–${T}`),
      new RegExp(`${T} ${T} cut ${T}–${T}`),
    );
    for (const line of expected) expect(log, log).toMatch(line);
  }, 30_000);

  it('step 4 (staged) — OBS not recording: stream time only, and why; with no report at all, the other why', async () => {
    feed.obs({ recording: false, recordMs: null, streaming: true, streamMs: Date.now() - obsStreamStart });
    await sleep(300);
    const line = await said(host, 'rodney mark');
    expect(line, line).toMatch(new RegExp(`^Marked ${T} — the window ${T} to ${T}, in "the glass trade"\\.`));
    expect(line).toContain(
      "OBS isn't recording, so this mark has no recording time — the clip will have to come from the stream's own VOD.",
    );
    expect(line).not.toContain('recording 0:');

    // D3: a report older than 30 s is no report — Rodney isn't connected.
    await sleep(31_000);
    const silent = await said(host, 'rodney mark');
    expect(silent).toContain(
      "Rodney isn't connected to OBS, so this mark has no recording time — the clip will have to come from the stream's own VOD.",
    );
    // In the log, a mark with no recording time has a blank recording column.
    const log = await said(host, 'rodney log');
    expect(log, log).toMatch(new RegExp(`\\n ?${T} mark ${T}–${T}`));
    reportRecording();
  }, 60_000);

  it('step 5 — `rodney agenda glass, paper` then `rodney next`: glass ticked, a chapter "paper"; then the agenda is done', async () => {
    expectOk(await host.cmd('rodney agenda glass, paper'));
    reportRecording();
    const next = await said(host, 'rodney next');
    expect(next, next).toMatch(new RegExp(`^✓ glass\\. Chapter 2 at ${T} — "paper"\\.$`));
    const last = await said(host, 'rodney next');
    expect(last).toBe('✓ paper. That was the last item — the agenda is done.');
    const log = await said(host, 'rodney log');
    expected.push(new RegExp(`${T} ${T} chapter 2 · paper`));
    for (const line of expected) expect(log, log).toMatch(line);
    expect(log.match(/chapter 3/g), 'the last `next` records no chapter').toBeNull();
  }, 30_000);

  it('step 6 (staged) — a chat burst, then a reaction spike: a `signal: chat` and a `signal: reactions` mark', async () => {
    // Clear of the last human mark's gap (15 s here).
    await sleep(16_000);
    reportRecording();
    for (let i = 1; i <= 6; i++) {
      const login = `bcchat${i}${RUN}`;
      await twitch('say', { channel: hostLogin, chatter: { id: `e2e:${login}`, login, name: login }, text: `that is amazing ${i}`, messageId: `bc${RUN}-${i}` });
    }
    let log = '';
    await until('a chat signal in the log', async () => {
      log = await said(host, 'rodney log');
      return /\(signal: chat ×\d+\)/.test(log);
    }, 20_000);
    expected.push(new RegExp(`${T} ${T} mark \\(signal: chat ×\\d+\\) ${T}–${T}`));
    expect(log, log).toMatch(expected[expected.length - 1]!);

    // Clear of the chat signal's gap, then three players laugh at a fourth.
    await sleep(16_000);
    reportRecording();
    const [speaker, ...laughers] = crowd;
    expectOk(await speaker!.cmd('say the kiln is cracking'));
    await sleep(500);
    for (const s of laughers) expectOk(await s.cmd('react ;laugh'));
    await until('a reaction signal in the log', async () => {
      log = await said(host, 'rodney log');
      return /\(signal: reactions — 3 laughs\)/.test(log);
    }, 20_000);
    expected.push(new RegExp(`${T} ${T} mark \\(signal: reactions — 3 laughs\\) ${T}–${T}`));
  }, 120_000);

  it('step 15, the log half (staged) — after a restart `rodney log` still holds every entry', async () => {
    feed.close();
    host.close();
    const stop = await restartWorld();
    expect(stop, 'the world restarts (an owned world)').not.toBeNull();
    founder = await Session.open('founder', { startLocation: PLAZA });
    host = await Session.open(hostHandle, { startLocation: PLAZA, linked: { twitch: hostLogin } });
    feed = await TokenSocket.open('broadcast', overlayToken);
    const log = await said(host, 'rodney log');
    expect(log, log).toMatch(/^Tonight's broadcast — /);
    for (const line of expected) expect(log, log).toMatch(line);
    // …and a mark after the restart lands in the same log.
    const after = await said(host, 'rodney mark after the restart');
    expect(after, after).toMatch(new RegExp(`^Marked ${T} "after the restart"`));
    expected.push(new RegExp(`mark after the restart ${T}–${T}`));
  }, 2_400_000);

  it('step 16 (short) — `rodney end`: the log closes; `rodney log --last` reads it, and so does the clip tooling', async () => {
    const mark = feed.heard.length;
    expectOk(await host.cmd('rodney end'));
    await feed.phase('offline', mark, 30_000);

    expect(await refused(host, 'rodney log')).toBe("You aren't on air. `rodney log --last` reads your last broadcast.");
    expect(await refused(host, 'rodney mark')).toBe("You aren't on air — there's nothing to mark.");
    expect(await refused(host, 'rodney cut')).toBe("You aren't on air — there's nothing to mark.");

    const last = await said(host, 'rodney log --last');
    expect(last, last).toMatch(new RegExp(`^Your last broadcast — .+, started \\d\\d:\\d\\d, ran ${T}`));
    for (const line of expected) expect(last, last).toMatch(line);

    // The clip tooling's read: the control token's own log, closed; never the overlay token.
    const rest = await logOverRest(controlToken);
    expect(rest.status).toBe(200);
    expect(typeof rest.body.endedAt).toBe('number');
    const entries = rest.body.entries as Array<{ kind: string; label: string | null; rec: number | null }>;
    expect(entries.filter((e) => e.kind === 'chapter').map((e) => e.label)).toEqual(['Starting Soon', 'the week', 'paper']);
    expect(entries.some((e) => e.kind === 'cut')).toBe(true);
    expect(entries.filter((e) => e.kind === 'signal')).toHaveLength(2);
    expect(entries.find((e) => e.label === 'the kiln cracks')?.rec).toEqual(expect.any(Number));
    expect((await logOverRest(overlayToken)).status).toBe(401);
    expect((await logOverRest('not-a-real-token-at-all-0000')).status).toBe(401);

    // A streamer who never broadcast has no log.
    const fresh = await Session.open(uniqueHandle('bc-fresh'), { startLocation: PLAZA });
    try {
      expectOk(await fresh.cmd('apps install broadcast'));
      expectOk(await fresh.cmd(`program create bcfresh${RUN}`));
      expectOk(await fresh.cmd(`program run bcfresh${RUN}`));
      expect(await refused(fresh, 'rodney log --last')).toBe("You haven't broadcast yet — there's no log.");
    } finally {
      fresh.close();
    }
  }, 120_000);
});
